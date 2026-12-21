import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, extname, join, normalize, resolve } from 'path'
import { pathToFileURL } from 'url'

type ScultaFormat = 'glb' | 'step' | 'stp' | '3mf' | 'stl' | 'obj' | 'svg' | 'png'
type ScultaView = 'quad' | 'front' | 'back' | 'right' | 'left' | 'top' | 'iso'

interface ScultaSessionLike {
  setUnit: (unit: string) => string
  insertAsset: (name: string, bytes: Uint8Array) => string
  eval: (
    code: string,
    opts?: { dialect?: string; strict?: boolean; unit?: string }
  ) => {
    ok: boolean
    boolean_approximate?: boolean
    elapsed_ms: number
    parts: Record<string, unknown>
    diff: string
    warnings: string[]
    text: string
  }
  inspect: () => {
    ok: boolean
    elapsed_ms: number
    parts: Record<string, unknown>
    diff: string
    warnings: string[]
    text: string
  }
  inspectPart: (part: string) => string
  lint: (opts?: { includeRawBox?: boolean }) => {
    clean: boolean
    findings: Array<{ severity: string; code: string; part: string; message: string }>
    contacts: Array<{ a: string; b: string; kind: string; min_distance: number }>
    text: string
    critique: string | null
  }
  tx: (action: 'checkpoint' | 'rollback' | 'undo' | 'reset', tag?: string) => string
  exportBytes: (
    format: ScultaFormat,
    opts?: { part?: string; size?: number; view?: ScultaView | string }
  ) => Uint8Array
  exportSceneBytes: (format?: ScultaFormat) => Uint8Array
  exportViewPngBytes: (opts?: {
    part?: string
    size?: number
    view?: ScultaView | string
    scene?: boolean
    markRendered?: boolean
    transparent?: boolean
    labels?: boolean
  }) => Uint8Array
  exportSceneSvg: () => string
  markRendered: () => void
  free: () => void
}

interface ScultaEngineLike {
  spec: (opts?: { dialect?: string; gbnf?: boolean }) => string
  specTopic: (topic: string) => string
  createSession: () => ScultaSessionLike
}

interface ScultaModuleLike {
  loadSculta: (wasmSource?: Uint8Array | string | URL) => Promise<ScultaEngineLike>
}

export interface ScultaExportFile {
  relativePath: string
  fullPath: string
  format: string
  sizeKB: number
  previewDataUrl?: string
}

export interface ScultaEvalResult {
  ok: boolean
  elapsedMs: number
  diff: string
  text: string
  warnings: string[]
  partNames: string[]
  lintClean?: boolean
  lintSummary?: string
  exports: ScultaExportFile[]
  previewDataUrl?: string
  booleanApproximate?: boolean
  error?: string
}

function resolveScultaDir(): string {
  const candidates = [
    join(process.cwd(), 'resources', 'sculta'),
    join(app?.getAppPath?.() || process.cwd(), 'resources', 'sculta'),
    process.resourcesPath ? join(process.resourcesPath, 'sculta') : '',
    process.resourcesPath ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'sculta') : ''
  ].filter(Boolean)

  for (const dir of candidates) {
    if (existsSync(join(dir, 'lib', 'index.mjs')) && existsSync(join(dir, 'wasm', 'sculta.wasm'))) {
      return dir
    }
  }
  throw new Error('Bundled Sculta WASM runtime not found in resources/sculta.')
}

let cachedEnginePromise: Promise<ScultaEngineLike> | null = null
const projectSessions = new Map<string, ScultaSessionLike>()

// Preserve native ESM import even when TypeScript compiles main process to CommonJS
const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<unknown>

async function getEngine(): Promise<ScultaEngineLike> {
  if (!cachedEnginePromise) {
    cachedEnginePromise = (async () => {
      const dir = resolveScultaDir()
      const entryUrl = pathToFileURL(join(dir, 'lib', 'index.mjs')).href
      const wasmPath = join(dir, 'wasm', 'sculta.wasm')
      const mod = (await dynamicImport(entryUrl)) as ScultaModuleLike
      const wasmBytes = readFileSync(wasmPath)
      return mod.loadSculta(wasmBytes)
    })().catch((err) => {
      cachedEnginePromise = null
      throw err
    })
  }
  return cachedEnginePromise
}

async function getSession(projectRoot: string): Promise<ScultaSessionLike> {
  const key = resolve(projectRoot).toLowerCase()
  const existing = projectSessions.get(key)
  if (existing) return existing
  const eng = await getEngine()
  const session = eng.createSession()
  projectSessions.set(key, session)
  return session
}

function safeOutputPath(projectRoot: string, rawPath: string): { relativePath: string; fullPath: string } {
  const root = resolve(projectRoot)
  const cleaned = rawPath.trim().replace(/^[/\\]+/, '').replace(/\\/g, '/')
  const safeRel = normalize(cleaned).replace(/^(\.\.([/\\]|$))+/, '').replace(/\\/g, '/')
  const fullPath = resolve(root, safeRel || 'Assets/Models/sculta_model.glb')
  if (
    fullPath.toLowerCase() !== root.toLowerCase() &&
    !fullPath.toLowerCase().startsWith(`${root.toLowerCase()}\\`)
  ) {
    const fallbackRel = 'Assets/Models/sculta_model.glb'
    return { relativePath: fallbackRel, fullPath: resolve(root, fallbackRel) }
  }
  return { relativePath: safeRel || 'Assets/Models/sculta_model.glb', fullPath }
}

function preloadReferencedAssets(session: ScultaSessionLike, projectRoot: string, code: string) {
  const loadRe = /\bload\s*\(\s*["']([^"']+)["']\s*\)/g
  let m: RegExpExecArray | null
  while ((m = loadRe.exec(code)) !== null) {
    const rel = m[1].trim()
    const resolved = safeOutputPath(projectRoot, rel)
    if (existsSync(resolved.fullPath)) {
      try {
        session.insertAsset(rel, new Uint8Array(readFileSync(resolved.fullPath)))
      } catch {
        // non-fatal
      }
    }
  }
}

function writeExportFile(
  session: ScultaSessionLike,
  projectRoot: string,
  targetPath: string,
  opts: { part?: string; scene?: boolean; size?: number; view?: ScultaView | string }
): ScultaExportFile {
  const { relativePath, fullPath } = safeOutputPath(projectRoot, targetPath)
  const ext = extname(fullPath).toLowerCase().replace('.', '')
  const format = (ext || 'glb') as ScultaFormat
  const size = Math.min(1024, Math.max(256, opts.size || 512))
  const view = (opts.view || 'quad') as ScultaView
  const useScene = opts.scene !== false && !opts.part

  const dir = dirname(fullPath)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  let bytes: Uint8Array
  let previewDataUrl: string | undefined

  if (format === 'png') {
    bytes = session.exportViewPngBytes({
      part: opts.part,
      scene: useScene,
      size,
      view,
      markRendered: true
    })
    previewDataUrl = `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
  } else if (format === 'svg') {
    const svg = useScene
      ? session.exportSceneSvg()
      : new TextDecoder().decode(session.exportBytes('svg', { part: opts.part }))
    bytes = new TextEncoder().encode(svg)
  } else if (useScene) {
    bytes = session.exportSceneBytes(format)
  } else {
    bytes = session.exportBytes(format, { part: opts.part, size, view })
  }

  writeFileSync(fullPath, bytes)
  return {
    relativePath,
    fullPath,
    format,
    sizeKB: Math.max(1, Math.round(bytes.byteLength / 1024)),
    previewDataUrl
  }
}

export async function getScultaStatus(): Promise<{
  ok: boolean
  version: string
  runtime: 'wasm'
  wasmSizeKB?: number
  error?: string
}> {
  try {
    const dir = resolveScultaDir()
    const wasmBytes = readFileSync(join(dir, 'wasm', 'sculta.wasm'))
    await getEngine()
    return {
      ok: true,
      version: '0.4.8-dev',
      runtime: 'wasm',
      wasmSizeKB: Math.round(wasmBytes.byteLength / 1024)
    }
  } catch (err) {
    return {
      ok: false,
      version: '0.4.8-dev',
      runtime: 'wasm',
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

function normalizeScultaPipe(code: string): string {
  return code
    // Common LLM selector typos -> real Sculta selectors
    .replace(/\ball_rim\b/g, 'all')
    .replace(/\bouter_edges\b/g, 'outer_rim')
    .replace(/\btop_edges\b/g, 'top_rim')
    .replace(/\bbottom_edges\b/g, 'bottom_rim')
    .replace(/\bbevel\(\s*top\s*,/g, 'bevel(top_rim,')
    .replace(/\bbevel\(\s*bottom\s*,/g, 'bevel(bottom_rim,')
    // Common primitive aliases -> real Sculta primitives
    .replace(/\bcylinder\s*\(/g, 'cyl(')
    .replace(/\bcube\s*\(/g, 'box(')
}

export async function scultaEval(input: {
  projectRoot: string
  code: string
  strict?: boolean
  unit?: string
  dialect?: string
  out?: string[]
  scene?: boolean
  size?: number
  view?: ScultaView | string
  renderPreview?: boolean
}): Promise<ScultaEvalResult> {
  try {
    const session = await getSession(input.projectRoot)
    if (input.unit) session.setUnit(input.unit)
    const normalizedCode = normalizeScultaPipe(input.code)
    preloadReferencedAssets(session, input.projectRoot, normalizedCode)

    const obs = session.eval(normalizedCode, {
      strict: input.strict !== false,
      dialect: input.dialect || 'pipe',
      unit: input.unit
    })

    const partNames = Object.keys(obs.parts || {})
    const exports: ScultaExportFile[] = []
    let previewDataUrl: string | undefined

    if (obs.ok && Array.isArray(input.out) && input.out.length > 0) {
      for (const outPath of input.out) {
        if (!outPath?.trim()) continue
        const exp = writeExportFile(session, input.projectRoot, outPath, {
          scene: input.scene !== false,
          size: input.size || 512,
          view: input.view || 'quad'
        })
        exports.push(exp)
        if (exp.previewDataUrl) previewDataUrl = exp.previewDataUrl
      }
    }

    if (obs.ok && input.renderPreview && !previewDataUrl && partNames.length > 0) {
      const png = session.exportViewPngBytes({
        scene: true,
        size: input.size || 512,
        view: (input.view || 'quad') as ScultaView,
        markRendered: true
      })
      previewDataUrl = `data:image/png;base64,${Buffer.from(png).toString('base64')}`
    }

    let lintClean: boolean | undefined
    let lintSummary: string | undefined
    if (obs.ok && partNames.length > 0) {
      try {
        const lint = session.lint()
        lintClean = lint.clean
        lintSummary = lint.clean
          ? 'Clean manifold & contacts'
          : lint.critique || lint.findings.map((f) => `[${f.code}] ${f.part}: ${f.message}`).join('; ')
      } catch {
        // non-fatal
      }
    }

    return {
      ok: obs.ok,
      elapsedMs: Number((obs.elapsed_ms || 0).toFixed(2)),
      diff: obs.diff || '',
      text: obs.text || '',
      warnings: obs.warnings || [],
      partNames,
      lintClean,
      lintSummary,
      exports,
      previewDataUrl,
      booleanApproximate: Boolean(obs.boolean_approximate),
      error: obs.ok ? undefined : obs.text || 'Sculta evaluation failed'
    }
  } catch (err) {
    return {
      ok: false,
      elapsedMs: 0,
      diff: '',
      text: '',
      warnings: [],
      partNames: [],
      exports: [],
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

export async function scultaInspect(input: {
  projectRoot: string
  part?: string
  lint?: boolean
  topic?: string
}): Promise<{ ok: boolean; text: string; error?: string }> {
  try {
    const eng = await getEngine()
    if (input.topic) {
      const text =
        input.topic === 'core' || input.topic === 'spec'
          ? eng.spec({ dialect: 'pipe' })
          : input.topic === 'gbnf'
          ? eng.spec({ gbnf: true })
          : eng.specTopic(input.topic)
      return { ok: true, text }
    }
    const session = await getSession(input.projectRoot)
    if (input.lint) {
      const report = session.lint()
      return { ok: true, text: report.text || (report.clean ? 'Lint clean (0 issues).' : 'Issues found.') }
    }
    if (input.part) {
      return { ok: true, text: session.inspectPart(input.part) }
    }
    const obs = session.inspect()
    return { ok: obs.ok, text: obs.text || obs.diff || 'Scene is empty.' }
  } catch (err) {
    return { ok: false, text: '', error: err instanceof Error ? err.message : String(err) }
  }
}

export async function scultaTx(input: {
  projectRoot: string
  action: 'checkpoint' | 'rollback' | 'undo' | 'reset'
  tag?: string
}): Promise<{ ok: boolean; text: string; error?: string }> {
  try {
    const session = await getSession(input.projectRoot)
    const msg = session.tx(input.action, input.tag)
    return { ok: true, text: msg }
  } catch (err) {
    return { ok: false, text: '', error: err instanceof Error ? err.message : String(err) }
  }
}

export async function scultaExport(input: {
  projectRoot: string
  paths: string[]
  part?: string
  scene?: boolean
  size?: number
  view?: ScultaView | string
}): Promise<{ ok: boolean; exports: ScultaExportFile[]; error?: string }> {
  try {
    const session = await getSession(input.projectRoot)
    const exports: ScultaExportFile[] = []
    for (const p of input.paths) {
      if (!p?.trim()) continue
      exports.push(
        writeExportFile(session, input.projectRoot, p, {
          part: input.part,
          scene: input.scene !== false && !input.part,
          size: input.size || 512,
          view: input.view || 'quad'
        })
      )
    }
    return { ok: true, exports }
  } catch (err) {
    return { ok: false, exports: [], error: err instanceof Error ? err.message : String(err) }
  }
}
