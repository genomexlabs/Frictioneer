import crypto from 'crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { extname, join, relative } from 'path'

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'Library',
  'Temp',
  'Logs',
  'obj',
  'bin',
  'Builds',
  '.frictioneer_refs',
  '.frictioneer_logs',
  '__pycache__',
  '.vscode',
  '.idea'
])

const CODE_EXTS = new Set([
  '.cs',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.py',
  '.gd',
  '.hlsl',
  '.glsl',
  '.shader',
  '.asmdef',
  '.html',
  '.json'
])

const SYMBOL_RE =
  /^\s*(?:export\s+)?(?:public\s+|private\s+|internal\s+|protected\s+|abstract\s+|static\s+|sealed\s+|partial\s+)*(?:class|interface|struct|enum|record|class_name|def|function)\s+([A-Za-z_][A-Za-z0-9_]*)/gm

function extractCompactSymbols(content: string): string[] {
  const found: string[] = []
  const seen = new Set<string>()
  SYMBOL_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = SYMBOL_RE.exec(content)) !== null) {
    const sym = m[1]
    if (!sym || seen.has(sym)) continue
    seen.add(sym)
    found.push(sym)
    if (found.length >= 6) break
  }
  return found
}

function tokenizeQuery(query: string): string[] {
  return Array.from(
    new Set(
      (query || '')
        .toLowerCase()
        .split(/[^a-z0-9_]+/)
        .filter((w) => w.length >= 3)
    )
  ).slice(0, 18)
}

/**
 * Aider-inspired Graph/Relevance-Ranked Repo Map with strict ~1,024 token budget.
 * Prioritizes files matching the current task query, C#/TS gameplay scripts, and recently touched files.
 */
export function buildProjectRepoMap(
  targetRoot: string,
  taskQuery = '',
  maxTokenBudget = 1024
): string {
  if (!targetRoot || !existsSync(targetRoot)) return ''
  const queryTerms = tokenizeQuery(taskQuery)
  const candidates: Array<{ line: string; score: number }> = []
  let scanned = 0
  const MAX_SCAN = 180

  const walk = (dir: string, depth: number) => {
    if (depth > 5 || scanned >= MAX_SCAN) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (scanned >= MAX_SCAN) break
      if (SKIP_DIRS.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
        continue
      }
      const ext = extname(entry.name).toLowerCase()
      const rel = relative(targetRoot, full).replace(/\\/g, '/')
      const relLower = rel.toLowerCase()

      if (!CODE_EXTS.has(ext)) {
        if (['.glb', '.gltf', '.fbx', '.unity', '.prefab', '.tscn', '.blend'].includes(ext)) {
          let score = 2
          for (const t of queryTerms) if (relLower.includes(t)) score += 6
          candidates.push({ line: `- ${rel} (asset)`, score })
          scanned++
        }
        continue
      }

      try {
        const raw = readFileSync(full, 'utf8')
        const lineCount = raw.split(/\r?\n/).length
        const syms =
          ext === '.json' || ext === '.html' || ext === '.asmdef'
            ? []
            : extractCompactSymbols(raw)
        const symsLower = syms.join(' ').toLowerCase()
        let score = ext === '.cs' || ext === '.ts' || ext === '.tsx' || ext === '.gd' ? 4 : 2
        if (relLower.includes('agents.md') || relLower.includes('gamemanager')) score += 5
        for (const t of queryTerms) {
          if (relLower.includes(t)) score += 8
          else if (symsLower.includes(t)) score += 5
        }
        const line =
          syms.length > 0
            ? `- ${rel} (${lineCount}L) [${syms.join(', ')}]`
            : `- ${rel} (${lineCount}L)`
        candidates.push({ line, score })
        scanned++
      } catch {
        // ignore unreadable file
      }
    }
  }

  walk(targetRoot, 0)
  if (candidates.length === 0) return ''

  candidates.sort((a, b) => b.score - a.score)
  const charBudget = maxTokenBudget * 3.8
  const picked: string[] = []
  let usedChars = 0
  for (const c of candidates) {
    if (usedChars + c.line.length + 1 > charBudget) break
    picked.push(c.line)
    usedChars += c.line.length + 1
  }
  const omitted = candidates.length - picked.length
  const footer = omitted > 0 ? `\n(+${omitted} more files omitted to fit 1K repo map budget — use search_codebase if needed)` : ''
  return `\n\n## LIVE REPO MAP (${picked.length}/${candidates.length} ranked files · ~${Math.round(usedChars / 3.8)} tok — DO NOT run list_dir just to rediscover these)\n${picked.join('\n')}${footer}`
}

export interface PersistedSessionMemory {
  updatedAt: string
  goal: string
  completed: string[]
  recentGoals: string[]
  touchedFiles: Array<{ path: string; added: number; removed: number }>
  knownErrors: string[]
  decisions: string[]
  pending: string[]
  lastSummary: string
}

const MEMORY_FILE = '.frictioneer_context.json'

/**
 * Cline Focus Chain + OpenCode structured summary block.
 * Keeps the task objective, modified files, decisions, and pending steps crisp across turns.
 */
export function loadPersistedSessionMemory(targetRoot: string): string {
  try {
    const file = join(targetRoot, MEMORY_FILE)
    if (!existsSync(file)) return ''
    const mem = JSON.parse(readFileSync(file, 'utf8')) as Partial<PersistedSessionMemory>
    const focusObj = {
      goal: mem.goal || mem.recentGoals?.[mem.recentGoals.length - 1] || '',
      completed: (mem.completed || []).slice(-6),
      modified_files: (mem.touchedFiles || []).slice(-18).map((f) => f.path),
      known_errors: (mem.knownErrors || []).slice(-4),
      last_outcome: (mem.lastSummary || '').slice(0, 220)
    }
    return `\n\n## FOCUS CHAIN & COMPACTED SESSION MEMORY (use this instead of re-reading from scratch)\n${JSON.stringify(focusObj, null, 2)}`
  } catch {
    return ''
  }
}

export function savePersistedSessionMemory(
  targetRoot: string,
  update: {
    goal: string
    summary: string
    writtenFiles: Array<{ relativePath: string; addedLines: number; removedLines?: number }>
    errors: string[]
    verifiedClean?: boolean
  }
): void {
  try {
    if (!targetRoot || !existsSync(targetRoot)) return
    const file = join(targetRoot, MEMORY_FILE)
    let prev: PersistedSessionMemory = {
      updatedAt: new Date().toISOString(),
      goal: '',
      completed: [],
      recentGoals: [],
      touchedFiles: [],
      knownErrors: [],
      decisions: [],
      pending: [],
      lastSummary: ''
    }
    if (existsSync(file)) {
      try {
        prev = {
          ...prev,
          ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<PersistedSessionMemory>)
        }
      } catch {
        // reset corrupted memory file
      }
    }

    const cleanGoal = update.goal.replace(/\s+/g, ' ').trim().slice(0, 140)
    if (cleanGoal) {
      prev.goal = cleanGoal
      if (!prev.recentGoals.includes(cleanGoal)) {
        prev.recentGoals.push(cleanGoal)
        prev.recentGoals = prev.recentGoals.slice(-6)
      }
    }

    if (update.writtenFiles.length > 0) {
      const doneNote = `Updated ${update.writtenFiles.length} file(s): ${update.writtenFiles
        .slice(0, 4)
        .map((w) => w.relativePath.split('/').pop())
        .join(', ')}${update.verifiedClean ? ' (verified clean)' : ''}`
      if (!prev.completed.includes(doneNote)) {
        prev.completed.push(doneNote)
        prev.completed = prev.completed.slice(-8)
      }
    }

    const fileMap = new Map<string, { path: string; added: number; removed: number }>()
    for (const f of prev.touchedFiles) fileMap.set(f.path, f)
    for (const wf of update.writtenFiles) {
      fileMap.set(wf.relativePath, {
        path: wf.relativePath,
        added: wf.addedLines || 0,
        removed: wf.removedLines || 0
      })
    }
    prev.touchedFiles = Array.from(fileMap.values()).slice(-30)

    for (const err of update.errors) {
      const cleanErr = err.replace(/\s+/g, ' ').trim().slice(0, 130)
      if (cleanErr && !prev.knownErrors.includes(cleanErr)) {
        prev.knownErrors.push(cleanErr)
      }
    }
    prev.knownErrors = prev.knownErrors.slice(-6)
    prev.lastSummary = update.summary.replace(/\s+/g, ' ').trim().slice(0, 260)
    prev.updatedAt = new Date().toISOString()

    writeFileSync(file, JSON.stringify(prev, null, 2), 'utf8')
  } catch {
    // non-fatal
  }
}

/**
 * Cursor-inspired Large Tool Output Externalization:
 * Saves verbose tool/terminal outputs (> maxInlineChars) to .frictioneer_logs/ on disk
 * and returns a concise head+tail preview + file path for optional rehydration.
 */
export function externalizeLargeToolOutput(
  targetRoot: string,
  toolName: string,
  output: string,
  maxInlineChars = 2800
): string {
  if (!output || output.length <= maxInlineChars) return output
  try {
    const logsDir = join(targetRoot, '.frictioneer_logs')
    if (!existsSync(logsDir)) mkdirSync(logsDir, { recursive: true })
    const hash = crypto.createHash('sha1').update(output).digest('hex').slice(0, 8)
    const fileName = `${toolName.replace(/[^a-z0-9_-]/gi, '_')}-${hash}.log`
    const fullPath = join(logsDir, fileName)
    writeFileSync(fullPath, output, 'utf8')
    const head = output.slice(0, 1100)
    const tail = output.slice(-700)
    return `${head}\n\n...[${output.length - 1800} chars externalized to .frictioneer_logs/${fileName} — read specific sections with read_file only if needed]...\n\n${tail}`
  } catch {
    return `${output.slice(0, 1600)}\n...[truncated ${output.length - 1600} chars to save tokens]`
  }
}

/**
 * Cline-inspired Outdated File-Read Removal:
 * Scans loopMessages in reverse order; if the same path was read/written multiple times,
 * replaces every OLDER read_file output with a 1-line stub so only the latest version stays in context.
 */
export function removeStaleFileReads(msgs: Array<Record<string, unknown>>): number {
  const toolCallIdToReadPath = new Map<string, string>()
  for (const m of msgs) {
    if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
      for (const tc of m.tool_calls as Array<{
        id?: string
        function?: { name?: string; arguments?: string }
      }>) {
        if (!tc.id || !tc.function?.arguments) continue
        if (tc.function.name === 'read_file' || tc.function.name === 'write_file' || tc.function.name === 'edit_file') {
          try {
            const parsed = JSON.parse(tc.function.arguments) as { path?: string }
            if (parsed.path) {
              toolCallIdToReadPath.set(tc.id, parsed.path.replace(/\\/g, '/').toLowerCase())
            }
          } catch {
            // ignore
          }
        }
      }
    }
  }

  const seenLatestPaths = new Set<string>()
  let removedCount = 0
  for (let i = msgs.length - 1; i >= 1; i--) {
    const m = msgs[i]
    if (m.role !== 'tool' || typeof m.tool_call_id !== 'string') continue
    const filePath = toolCallIdToReadPath.get(m.tool_call_id)
    if (!filePath) continue
    if (seenLatestPaths.has(filePath)) {
      if (typeof m.content === 'string' && m.content.length > 160 && !m.content.startsWith('[Superseded')) {
        m.content = `[Superseded older version of "${filePath}" — only the latest read/write is kept in context to save tokens.]`
        removedCount++
      }
    } else {
      seenLatestPaths.add(filePath)
    }
  }
  return removedCount
}

export class RunReadDedupCache {
  private readHashes = new Map<string, { hash: string; lines: number }>()
  private listedDirs = new Set<string>()

  hashContent(text: string): string {
    return crypto.createHash('sha1').update(text).digest('hex').slice(0, 12)
  }

  checkAlreadyRead(relPath: string, text: string, lines: number): boolean {
    const key = relPath.replace(/\\/g, '/').toLowerCase()
    const h = this.hashContent(text)
    const prev = this.readHashes.get(key)
    if (prev && prev.hash === h) return true
    this.readHashes.set(key, { hash: h, lines })
    return false
  }

  invalidate(relPath: string): void {
    const key = relPath.replace(/\\/g, '/').toLowerCase()
    this.readHashes.delete(key)
  }

  checkAlreadyListed(relDir: string): boolean {
    const key = (relDir || '.').replace(/\\/g, '/').toLowerCase()
    if (this.listedDirs.has(key)) return true
    this.listedDirs.add(key)
    return false
  }
}
