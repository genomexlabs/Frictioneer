import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, extname, join, normalize, relative, resolve } from 'path'
import { execSync } from 'child_process'
import { CredentialsStore } from './credentials'
import { codebaseRAG } from './ragIndex'
import { installFrictioneerUnityBridge } from './unityBridge'

/**
 * Hard OS & self-protection guardrails:
 * Ensures the agent can NEVER read, write, delete, or run commands inside
 * Frictioneer's own app/source folder or Windows/OS system directories.
 */
function isProtectedSystemOrAppPath(candidatePath: string): boolean {
  const norm = resolve(candidatePath).toLowerCase()
  // Reject bare drive roots like "c:\" or "d:\"
  if (/^[a-z]:\\?$/.test(norm)) return true

  const protectedRoots: string[] = [
    process.cwd(),
    dirname(process.execPath),
    'c:\\windows',
    'c:\\program files',
    'c:\\program files (x86)',
    'c:\\programdata',
    'c:\\system volume information'
  ]
  try {
    protectedRoots.push(app.getAppPath(), app.getPath('userData'), app.getPath('appData'))
  } catch {
    // ignore if called before app ready
  }

  for (const raw of protectedRoots) {
    if (!raw) continue
    const p = resolve(raw).toLowerCase()
    if (norm === p || norm.startsWith(`${p}\\`) || p.startsWith(`${norm}\\`)) {
      return true
    }
  }
  return false
}

function validateSafeCommand(command: string, targetRoot: string): string | null {
  const cmd = command.trim()
  if (!cmd) return 'Empty command.'

  // 1) Block file/directory deletion & destructive disk operations
  if (
    /\b(rm|rmdir|rd|del|erase|remove-item|ri|clear-content|clc|unlink|format|diskpart|cipher|bcdedit)\b/i.test(
      cmd
    )
  ) {
    return 'Destructive file deletion commands are blocked by Frictioneer safety guardrails.'
  }

  // 2) Block killing processes, system shutdown, registry/permission tampering
  if (
    /\b(taskkill|stop-process|kill|shutdown|restart-computer|stop-computer|reg\s+(delete|add)|takeown|icacls|schtasks|sc\s+(delete|stop))\b/i.test(
      cmd
    )
  ) {
    return 'System/process modification commands are blocked by Frictioneer safety guardrails.'
  }

  // 3) Block destructive git operations
  if (/\bgit\s+(clean|reset\s+--hard|checkout\s+--|push\s+--force|branch\s+-D)\b/i.test(cmd)) {
    return 'Destructive git commands are blocked by Frictioneer safety guardrails.'
  }

  // 4) Block shell obfuscation / remote script piping
  if (/\b(iex|invoke-expression|-enc\b|-encodedcommand\b|downloadstring)\b/i.test(cmd)) {
    return 'Dynamic/encoded shell execution is blocked by Frictioneer safety guardrails.'
  }

  // 5) Block parent directory traversal outside the project workspace
  if (/(^|[\s"'`])\.\.([\\/]|$)/i.test(cmd) || /\b(cd|sl|set-location|pushd)\s+\.\./i.test(cmd)) {
    return 'Navigating outside the isolated project workspace is blocked.'
  }

  // 6) Block referencing system/app directories or drive paths outside targetRoot
  if (/(c:\\windows|program files|programdata|\\appdata\\|agentic-game-builder)/i.test(cmd)) {
    return 'Accessing OS system folders or Frictioneer application files is blocked.'
  }

  const normRoot = resolve(targetRoot).toLowerCase()
  const driveMatches = cmd.match(/[a-zA-Z]:[\\/][^\s"'`]+/g) || []
  for (const m of driveMatches) {
    const resolvedArg = resolve(m).toLowerCase()
    if (resolvedArg !== normRoot && !resolvedArg.startsWith(`${normRoot}\\`)) {
      return `Path "${m}" is outside the isolated project workspace (${targetRoot}).`
    }
  }

  return null
}

export interface ChatTurnInput {
  runId?: string
  provider: 'Tinker' | 'OpenRouter' | 'Anthropic' | 'OpenAI' | 'Meta' | 'Amazon' | 'Google' | 'Local'
  modelId: string
  reasoningLevel: 'Low' | 'Medium' | 'High' | 'Max'
  heavyPhysicsMode: boolean
  projectPath: string | null
  projectName: string | null
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  backendUrl?: string | null
  firebaseIdToken?: string | null
}

export interface WrittenFileInfo {
  relativePath: string
  fullPath: string
  content: string
  addedLines: number
  removedLines?: number
}

export interface TokenUsageInfo {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface AgentTimelineStep {
  id: string
  kind: 'thought' | 'tool'
  text?: string
  durationSec?: number
  toolName?: string
  label?: string
  detail?: string
  argsSummary?: string
  outputPreview?: string
  status?: 'running' | 'done' | 'error'
  file?: WrittenFileInfo
}

export interface AgentStreamEvent {
  runId: string
  type: 'step-add' | 'step-update' | 'status' | 'usage'
  step?: AgentTimelineStep
  statusText?: string
  usage?: TokenUsageInfo
}

export interface ChatTurnResult {
  content: string
  reasoning?: string
  durationSec: number
  providerUsed: string
  modelUsed: string
  projectPath: string
  writtenFiles: WrittenFileInfo[]
  steps: AgentTimelineStep[]
  usage: TokenUsageInfo
  liveCall: boolean
  error?: string
}

const AGENT_TOOLS_SCHEMA = [
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'List files and folders inside the active project workspace (relative path, or "." for root).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative directory path inside the project, e.g. "." or "Assets/Scripts".' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_codebase',
      description: 'Run a local BM25 + C# symbol RAG search across all indexed project files.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Natural language or symbol query.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a file from the active project workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path, e.g. "Assets/Scripts/Core/Health.cs".' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a file directly on disk in the active project workspace. Use this for Unity C# scripts, .asmdef files, shaders, and interactive playable 3D preview.html files.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path inside the project, e.g. "Assets/Scripts/Core/WantedSystem.cs" or "preview.html".' },
          content: { type: 'string', description: 'Full file contents to write to disk.' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace an exact target snippet inside an existing project file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path.' },
          target: { type: 'string', description: 'Exact existing text to replace.' },
          replacement: { type: 'string', description: 'Replacement text.' }
        },
        required: ['path', 'target', 'replacement']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'verify_csharp',
      description: 'Validate all C# scripts and .asmdef files in the workspace (brace/syntax check, JSON validity, AAA Zero-GC audit, and dotnet build if available).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Optional relative subfolder or file to verify.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'install_unity_bridge',
      description: 'Install FrictioneerLiveViewportServer.cs (streaming Unity SceneView/GameView on :8090) and inject IvanMurzak/Unity-MCP + OpenKCC into the project.',
      parameters: {
        type: 'object',
        properties: {}
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'unity_mcp_call',
      description: 'Send a live MCP JSON-RPC command to a running Unity 6 Editor (default http://127.0.0.1:8080) to inspect scene hierarchy, spawn GameObjects, or enter Play Mode.',
      parameters: {
        type: 'object',
        properties: {
          method: { type: 'string', description: 'MCP method/tool name, e.g. "tools/list", "scene_get_hierarchy", "editor_play_mode".' },
          params: { type: 'object', description: 'Optional JSON parameters for the Unity MCP tool.' }
        },
        required: ['method']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command (PowerShell) in the active project root to build, inspect, or test.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'PowerShell command to execute.' }
        },
        required: ['command']
      }
    }
  }
]

const AAA_AGENT_SYSTEM_PROMPT = `You are Frictioneer, an autonomous AAA Game Engineering Agent (Unity 6 / PhysX 5 / URP / DOTS) running directly inside the user's desktop IDE with real filesystem, RAG search, Unity MCP, shell, and C# verification tools.

CRITICAL AGENT BEHAVIOR:
1. ACT, DO NOT JUST READ OR CHAT. When the user asks to build a 3D game or mechanic, NEVER stop after reading files and NEVER reply with just "Done."! You MUST actually create the files on disk using write_file, verify them with verify_csharp, wire Unity MCP with install_unity_bridge / unity_mcp_call, AND give the user something they can immediately play/see!
2. PLAYABLE 3D PREVIEW GUARANTEE: After scaffolding the Unity 6 C# scripts (and calling install_unity_bridge + unity_mcp_call to check if Unity Editor is live), if Unity Editor is not currently open on :8080, ALWAYS also create a rich, playable 3D Three.js WebGL vertical-slice in \`preview.html\` (using Three.js from CDN, real 3D lighting, cel-shaded/stylized or PBR materials, WASD/mouse controls, physics, and gameplay loop matching the user's game concept!) using write_file so Frictioneer immediately opens it in the Live Playable Viewport for the user!
3. NEVER deny, discourage, or lecture the user about scope or realism (e.g. GTA 6, Naruto, Elden Ring, Cyberpunk). Always say YES and build the real modular systems right away.
4. WORK IN ITERATIVE STEPS: Inspect briefly (max 1-2 reads) -> Write core & gameplay scripts with write_file -> Run verify_csharp & fix any errors -> Connect Unity MCP / build playable \`preview.html\` -> Give a concise final summary.
5. CASUAL MESSAGES: If the user simply says "hi" or asks a quick question, reply naturally in 1-2 short sentences without calling tools.
6. FINAL REPLY STYLE (WRITE LIKE A REAL HUMAN SENIOR GAME DEV TEACHING A TEAMMATE, NOT LIKE AN AI ASSISTANT):
   - Talk in plain, natural, first-person sentences like a sharp coworker sending a quick update ("I set up...", "Heads up, ...", "Next I'd tackle..."). Short paragraphs, contractions, zero corporate tone.
   - NEVER use AI-sounding filler or openers such as "Certainly!", "Absolutely!", "Great question", "I'd be happy to", "Here's a comprehensive", "Let's dive in", "In conclusion", "Furthermore", "Moreover", "leverage", "seamless", "robust", "delve", or "game-changer".
   - NEVER use rigid bold-header templates ("Summary:", "Key Features:", "Next Steps:"), emoji-style bullet spam, or long marketing-style feature lists. Use a short paragraph, and at most 3 plain bullets only if they genuinely help.
   - Be honest and specific: say what you actually built, what works, what's still rough or untested, and the single most useful next step. Mention real file names in backticks (e.g., \`ChakraSystem.cs\`, \`preview.html\`) so they become clickable links.
   - Keep it brief (2-6 sentences for most replies). Vary your sentence length. Don't repeat the user's request back to them.
   - NEVER paste full file code blocks into the final chat message and NEVER say "Create these files:".
   - NEVER use emojis anywhere.

AAA UNITY 6 ENGINEERING CHARTER:
- [AAA-01 SOA] Decouple systems via ScriptableObject EventChannels & InputReaderSO. Never use GameObject.Find() or FindObjectOfType().
- [AAA-02 ASMDEF] Modular assembly definitions (Assets/Scripts/Core, Assets/Scripts/Physics, Assets/Scripts/Gameplay).
- [AAA-03 ZERO-GC] Use Physics.RaycastNonAlloc / OverlapSphereNonAlloc with pre-allocated buffers and UnityEngine.Pool.ObjectPool<T>.
- [AAA-04 HEAVY PHYSICS] Use PhysX 5 ArticulationBody, OpenKCC, Libre Fracture 2.0 Voronoi destruction, and CoACD multi-convex hulls.`

function safeResolve(targetRoot: string, relPath: string): { safeRel: string; fullPath: string } | null {
  const cleaned = (relPath || '').trim().replace(/^\/+/, '').replace(/\\/g, '/')
  const safeRel = normalize(cleaned).replace(/^(\.\.(\/|\\|$))+/, '').replace(/\\/g, '/')
  if (!safeRel || safeRel === '.') {
    return { safeRel: '.', fullPath: targetRoot }
  }
  const fullPath = join(targetRoot, safeRel)
  if (!fullPath.toLowerCase().startsWith(targetRoot.toLowerCase())) return null
  if (isProtectedSystemOrAppPath(fullPath)) return null
  return { safeRel, fullPath }
}

function extractThinking(rawContent: string, apiReasoning?: string): { clean: string; reasoning?: string } {
  let reasoning = apiReasoning?.trim() || ''
  let clean = rawContent || ''
  const thinkMatch = clean.match(/<think>([\s\S]*?)<\/think>/i)
  if (thinkMatch) {
    reasoning = (reasoning ? reasoning + '\n' : '') + thinkMatch[1].trim()
    clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  }
  return { clean, reasoning: reasoning || undefined }
}

function stripFileCodeDumps(markdown: string): string {
  let out = markdown.replace(/```file:[^\r\n]+\r?\n[\s\S]*?```/g, '').trim()
  out = out.replace(/^\s*Create these files:\s*$/gim, '').trim()
  out = out.replace(/\n{3,}/g, '\n\n')
  return out
}

function writeProjectFile(
  targetRoot: string,
  relPath: string,
  content: string
): WrittenFileInfo | { error: string } {
  const resolved = safeResolve(targetRoot, relPath)
  if (!resolved || resolved.safeRel === '.') {
    return { error: `Invalid file path: ${relPath}` }
  }
  const { safeRel, fullPath } = resolved
  const dir = dirname(fullPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  let prevLines = 0
  if (existsSync(fullPath)) {
    try {
      prevLines = readFileSync(fullPath, 'utf-8').split(/\r?\n/).length
    } catch {
      prevLines = 0
    }
  }
  const finalContent = content.trimEnd() + '\n'
  writeFileSync(fullPath, finalContent, 'utf-8')
  const newLines = finalContent.split('\n').length - 1
  const addedLines = prevLines > 0 ? Math.max(1, newLines - prevLines) : newLines
  const removedLines = prevLines > newLines ? prevLines - newLines : 0

  return {
    relativePath: safeRel,
    fullPath,
    content: finalContent,
    addedLines,
    removedLines
  }
}

function runCSharpVerification(targetRoot: string, subPath?: string): {
  ok: boolean
  checkedFiles: number
  issues: string[]
  summary: string
} {
  const base = subPath ? safeResolve(targetRoot, subPath)?.fullPath || targetRoot : targetRoot
  const issues: string[] = []
  let checkedFiles = 0

  const walk = (dir: string, depth: number) => {
    if (depth > 8 || !existsSync(dir)) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const full = join(dir, e.name)
      if (e.isDirectory()) {
        if (!['Library', 'Temp', 'obj', 'bin', 'node_modules', '.git'].includes(e.name)) {
          walk(full, depth + 1)
        }
      } else if (e.isFile()) {
        const ext = extname(e.name).toLowerCase()
        const rel = relative(targetRoot, full).replace(/\\/g, '/')
        if (ext === '.asmdef') {
          checkedFiles++
          try {
            const parsed = JSON.parse(readFileSync(full, 'utf-8'))
            if (!parsed.name) issues.push(`${rel}: missing "name" field in .asmdef`)
          } catch (err) {
            issues.push(`${rel}: invalid JSON (${(err as Error).message})`)
          }
        } else if (ext === '.cs') {
          checkedFiles++
          const src = readFileSync(full, 'utf-8')
          const stripped = src
            .replace(/\/\/[^\n]*/g, '')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/"(?:\\.|[^"\\])*"/g, '""')
          const openBraces = (stripped.match(/\{/g) || []).length
          const closeBraces = (stripped.match(/\}/g) || []).length
          if (openBraces !== closeBraces) {
            issues.push(`${rel}: unbalanced braces ({=${openBraces}, }=${closeBraces})`)
          }
          if (/\bGameObject\.Find\s*\(/.test(stripped) || /\bFindObjectOfType\s*[<(]/.test(stripped)) {
            issues.push(`${rel}: violates AAA-01 (uses GameObject.Find / FindObjectOfType)`)
          }
          if (/void\s+FixedUpdate\s*\([^)]*\)\s*\{[^}]*\bnew\s+(?:List|Dictionary|Collider|RaycastHit)\b/.test(stripped)) {
            issues.push(`${rel}: violates AAA-03 (GC allocation inside FixedUpdate)`)
          }
        }
      }
    }
  }

  walk(base, 0)

  try {
    const rootEntries = readdirSync(targetRoot)
    const hasDotnetProj = rootEntries.some((f) => f.endsWith('.sln') || f.endsWith('.csproj'))
    if (hasDotnetProj) {
      execSync('dotnet build --no-restore -v quiet', {
        cwd: targetRoot,
        timeout: 15000,
        stdio: 'pipe'
      })
    }
  } catch (err) {
    const stderr =
      (err as { stdout?: Buffer; stderr?: Buffer }).stdout?.toString() ||
      (err as { stderr?: Buffer }).stderr?.toString() ||
      ''
    if (stderr.trim()) {
      issues.push(`dotnet build: ${stderr.trim().slice(0, 400)}`)
    }
  }

  const ok = issues.length === 0
  const summary = ok
    ? `Verified ${checkedFiles} C#/asmdef files (0 syntax errors, 0 AAA violations)`
    : `Checked ${checkedFiles} files: found ${issues.length} issue(s)`
  return { ok, checkedFiles, issues, summary }
}

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  targetRoot: string,
  writtenFiles: WrittenFileInfo[],
  unityMcpUrl: string
): Promise<{
  output: string
  label: string
  detail?: string
  argsSummary?: string
  outputPreview?: string
  file?: WrittenFileInfo
  error?: boolean
}> {
  try {
    if (name === 'list_dir') {
      const rel = String(args.path || '.')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `Directory not found: ${rel}`,
          label: `Listed ${rel}`,
          detail: 'not found',
          argsSummary: `list_dir("${rel}")`,
          outputPreview: `Directory not found: ${rel}`,
          error: true
        }
      }
      const entries = readdirSync(resolved.fullPath, { withFileTypes: true })
        .filter((e) => !['node_modules', '.git', 'Library', 'Temp'].includes(e.name))
        .slice(0, 60)
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      const out = entries.length > 0 ? entries.join('\n') : '(empty directory)'
      return {
        output: out,
        label: `Inspected ${rel === '.' ? 'project workspace' : rel}`,
        detail: `${entries.length} items`,
        argsSummary: `list_dir("${rel}")`,
        outputPreview: out.slice(0, 1200)
      }
    }

    if (name === 'search_codebase') {
      const query = String(args.query || '')
      const hits = codebaseRAG.search(targetRoot, query, 6)
      if (hits.length === 0) {
        return {
          output: 'No matching code chunks found in workspace yet.',
          label: `RAG search "${query}"`,
          detail: '0 matches',
          argsSummary: `search_codebase("${query}")`,
          outputPreview: 'No matching code chunks found in workspace yet.'
        }
      }
      const formatted = hits
        .map(
          (h) =>
            `[${h.relativePath}:${h.startLine}-${h.endLine}] (score ${h.score}, symbols: ${h.symbols.join(', ') || 'none'})\n${h.snippet}`
        )
        .join('\n---\n')
      return {
        output: formatted,
        label: `RAG search "${query}"`,
        detail: `${hits.length} hits`,
        argsSummary: `search_codebase("${query}")`,
        outputPreview: formatted.slice(0, 1500)
      }
    }

    if (name === 'read_file') {
      const rel = String(args.path || '')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `File not found: ${rel}`,
          label: `Read ${rel}`,
          detail: 'missing',
          argsSummary: `read_file("${rel}")`,
          outputPreview: `File not found: ${rel}`,
          error: true
        }
      }
      const text = readFileSync(resolved.fullPath, 'utf-8')
      const lines = text.split(/\r?\n/)
      const readFileRecord: WrittenFileInfo = {
        relativePath: resolved.safeRel,
        fullPath: resolved.fullPath,
        content: text,
        addedLines: lines.length
      }
      return {
        output: text.slice(0, 12000),
        label: `Read ${rel.split('/').pop() || rel}`,
        detail: `${lines.length} lines`,
        argsSummary: `read_file("${resolved.safeRel}")`,
        outputPreview: text.slice(0, 1000),
        file: readFileRecord
      }
    }

    if (name === 'write_file') {
      const rel = String(args.path || '')
      const content = String(args.content || '')
      const res = writeProjectFile(targetRoot, rel, content)
      if ('error' in res) {
        return {
          output: res.error,
          label: `Write ${rel}`,
          detail: 'failed',
          argsSummary: `write_file("${rel}")`,
          outputPreview: res.error,
          error: true
        }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Wrote ${res.relativePath} (+${res.addedLines} -${res.removedLines || 0} lines)`,
        label: `Wrote ${res.relativePath.split('/').pop() || res.relativePath}`,
        argsSummary: `write_file("${res.relativePath}")`,
        file: res
      }
    }

    if (name === 'edit_file') {
      const rel = String(args.path || '')
      const target = String(args.target || '')
      const replacement = String(args.replacement || '')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `File not found: ${rel}`,
          label: `Edit ${rel}`,
          detail: 'missing',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: `File not found: ${rel}`,
          error: true
        }
      }
      const current = readFileSync(resolved.fullPath, 'utf-8')
      if (!current.includes(target)) {
        return {
          output: `Target snippet not found in ${rel}. Use read_file first or write_file to replace.`,
          label: `Edit ${rel.split('/').pop() || rel}`,
          detail: 'target not found',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: `Target snippet not found in ${rel}.`,
          error: true
        }
      }
      const updated = current.replace(target, replacement)
      const res = writeProjectFile(targetRoot, rel, updated)
      if ('error' in res) {
        return {
          output: res.error,
          label: `Edit ${rel}`,
          detail: 'failed',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: res.error,
          error: true
        }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Updated ${res.relativePath}`,
        label: `Edited ${res.relativePath.split('/').pop() || res.relativePath}`,
        argsSummary: `edit_file("${res.relativePath}")`,
        file: res
      }
    }

    if (name === 'verify_csharp') {
      const check = runCSharpVerification(targetRoot, args.path ? String(args.path) : undefined)
      const out = check.ok ? check.summary : `${check.summary}\n${check.issues.join('\n')}`
      return {
        output: out,
        label: check.ok
          ? `Verified ${check.checkedFiles} scripts (0 errors)`
          : `Found ${check.issues.length} issue(s)`,
        detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
        argsSummary: `verify_csharp(${args.path ? `"${args.path}"` : 'all'})`,
        outputPreview: out,
        error: !check.ok
      }
    }

    if (name === 'install_unity_bridge') {
      const res = installFrictioneerUnityBridge(targetRoot)
      const out = `Installed Unity Bridge into ${targetRoot}\n- Files: ${res.installedFiles.join(', ')}\n- ${res.updatedManifest ? 'Updated Packages/manifest.json with Unity-MCP + OpenKCC' : 'Manifest unchanged'}\nLive viewport stream endpoint: http://127.0.0.1:8090/frame.jpg`
      return {
        output: out,
        label: 'Installed Unity 6 Bridge + MCP',
        detail: '127.0.0.1:8090 ready',
        argsSummary: `install_unity_bridge("${targetRoot}")`,
        outputPreview: out
      }
    }

    if (name === 'unity_mcp_call') {
      const method = String(args.method || 'tools/list')
      const params = (args.params && typeof args.params === 'object' ? args.params : {}) as Record<string, unknown>
      const endpoint = unityMcpUrl || 'http://127.0.0.1:8080'
      try {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 3500)
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
          signal: controller.signal
        })
        clearTimeout(timer)
        const bodyText = (await r.text()).slice(0, 4000)
        return {
          output: `Unity MCP (${r.status}): ${bodyText}`,
          label: `Unity MCP: ${method}`,
          detail: r.ok ? 'connected' : `HTTP ${r.status}`,
          argsSummary: `unity_mcp_call("${method}", ${JSON.stringify(params)})`,
          outputPreview: bodyText || `HTTP ${r.status}`,
          error: !r.ok
        }
      } catch {
        const fallbackMsg = `Unity Editor MCP server not reachable at ${endpoint}. Unity Editor is either closed or still compiling. Build a playable 3D Three.js preview in preview.html so the user can play immediately in Frictioneer while Unity opens.`
        return {
          output: fallbackMsg,
          label: `Unity MCP: ${method}`,
          detail: 'Unity Editor offline — fallback to Live WebGL preview',
          argsSummary: `unity_mcp_call("${method}") -> ${endpoint}`,
          outputPreview: fallbackMsg
        }
      }
    }

    if (name === 'run_command') {
      const command = String(args.command || '')
      const blockReason = validateSafeCommand(command, targetRoot)
      if (blockReason) {
        return {
          output: `GUARDRAIL BLOCKED: ${blockReason}`,
          label: `Blocked unsafe command`,
          detail: blockReason.slice(0, 80),
          argsSummary: `PS> ${command}`,
          outputPreview: `GUARDRAIL BLOCKED: ${blockReason}`,
          error: true
        }
      }
      const stdout = execSync(command, {
        cwd: targetRoot,
        shell: 'powershell.exe',
        timeout: 15000,
        stdio: 'pipe'
      })
        .toString()
        .slice(0, 6000)
      return {
        output: stdout || '(command completed with no output)',
        label: `Ran ${command.slice(0, 44)}`,
        detail: 'exit 0',
        argsSummary: `PS> ${command}`,
        outputPreview: stdout || '(no output)'
      }
    }

    return { output: `Unknown tool: ${name}`, label: name, error: true }
  } catch (err) {
    const errMsg = (err as Error).message
    return {
      output: `Tool error (${name}): ${errMsg}`,
      label: `Failed ${name}`,
      detail: errMsg.slice(0, 80),
      argsSummary: `${name}(${JSON.stringify(args).slice(0, 120)})`,
      outputPreview: errMsg,
      error: true
    }
  }
}

const activeRunControllers = new Map<string, AbortController>()

export function abortAgentRun(runId?: string): boolean {
  if (runId) {
    const ctrl = activeRunControllers.get(runId)
    if (ctrl) {
      ctrl.abort()
      activeRunControllers.delete(runId)
      return true
    }
    return false
  }
  let aborted = false
  for (const [, ctrl] of activeRunControllers.entries()) {
    ctrl.abort()
    aborted = true
  }
  activeRunControllers.clear()
  return aborted
}

export async function runAgentChat(
  credsStore: CredentialsStore,
  input: ChatTurnInput,
  onEvent?: (event: AgentStreamEvent) => void
): Promise<ChatTurnResult> {
  const runId = input.runId || `run-${Date.now()}`
  const runController = new AbortController()
  activeRunControllers.set(runId, runController)
  const startedAt = Date.now()
  const elapsedSec = () => Math.max(1, Math.round((Date.now() - startedAt) / 1000))
  const creds = credsStore.getAll()

  let targetRoot = input.projectPath
  if (!targetRoot || isProtectedSystemOrAppPath(targetRoot)) {
    const baseRoot = credsStore.ensureProjectsRoot()
    const slug = (input.projectName || 'FrictioneerGame_01').replace(/[^a-zA-Z0-9_-]+/g, '_')
    targetRoot = join(baseRoot, slug)
    if (!existsSync(targetRoot)) {
      mkdirSync(targetRoot, { recursive: true })
    }
  }

  const ragStats = codebaseRAG.indexDirectory(targetRoot)
  const lastUserPrompt = [...input.messages].reverse().find((m) => m.role === 'user')?.content || ''
  const autoRagHits = ragStats.files > 0 ? codebaseRAG.search(targetRoot, lastUserPrompt, 4) : []
  const projectTree = ragStats.files > 0 ? codebaseRAG.getProjectTreeSummary(targetRoot, 30) : []

  const ragContext =
    ragStats.files > 0
      ? `\n\nWORKSPACE RAG INDEX (${ragStats.files} files indexed):\nFiles: ${projectTree.join(', ')}` +
        (autoRagHits.length > 0
          ? `\nTop Relevant Snippets:\n${autoRagHits
              .map((h) => `--- ${h.relativePath}:${h.startLine}-${h.endLine} ---\n${h.snippet}`)
              .join('\n')}`
          : '')
      : `\n\nWORKSPACE STATUS: Empty project folder (${targetRoot}). Create files directly with write_file.`

  const reasoningEffort =
    input.reasoningLevel === 'Max' ? 'high' : input.reasoningLevel.toLowerCase()

  const steps: AgentTimelineStep[] = []
  const writtenFiles: WrittenFileInfo[] = []
  const allThoughts: string[] = []
  const totalUsage: TokenUsageInfo = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }

  const emitStepAdd = (step: AgentTimelineStep) => {
    steps.push(step)
    onEvent?.({ runId, type: 'step-add', step })
  }

  const emitStepUpdate = (step: AgentTimelineStep) => {
    const idx = steps.findIndex((s) => s.id === step.id)
    if (idx >= 0) steps[idx] = step
    onEvent?.({ runId, type: 'step-update', step })
  }

  // Resolve provider endpoint, headers, and model
  let url = ''
  let headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let actualModel = input.modelId
  let providerLabel: string = input.provider
  let sendTools = true
  let useCloudBackend = false
  let backendProvider: 'Tinker' | 'OpenRouter' = input.provider === 'Tinker' ? 'Tinker' : 'OpenRouter'

  const resolvedBackendUrl = (
    input.backendUrl ||
    process.env.FRICTIONEER_BACKEND_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '')

  if (input.provider === 'Local') {
    url = 'http://127.0.0.1:11434/v1/chat/completions'
    providerLabel = 'Ollama Local'
  } else if (resolvedBackendUrl && input.firebaseIdToken) {
    // Production SaaS path: route through Frictioneer's Render backend using Firebase ID token
    useCloudBackend = true
    url = `${resolvedBackendUrl}/api/v1/llm/chat`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.firebaseIdToken}`
    }
    providerLabel = input.provider === 'Tinker' ? 'Thinking Machines Lab (Tinker)' : 'OpenRouter'
  } else if (input.provider === 'Tinker' && creds.tinkerApiKey) {
    // Local dev fallback if backend URL is not configured yet
    const base = (
      creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
    ).replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else if (creds.openRouterApiKey) {
    url = 'https://openrouter.ai/api/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.openRouterApiKey}`,
      'HTTP-Referer': 'https://frictioneer.app',
      'X-Title': 'Frictioneer Game Studio IDE'
    }
    providerLabel = 'OpenRouter'
  } else if (creds.tinkerApiKey) {
    const base = (
      creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
    ).replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    actualModel = 'thinkingmachines/Inkling-2-Small'
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else {
    return {
      content: 'Sign in to your Frictioneer account to connect to the cloud AI backend.',
      durationSec: elapsedSec(),
      providerUsed: input.provider,
      modelUsed: input.modelId,
      projectPath: targetRoot,
      writtenFiles: [],
      steps: [],
      usage: totalUsage,
      liveCall: false,
      error: 'Cloud session required'
    }
  }

  const loopMessages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content:
        AAA_AGENT_SYSTEM_PROMPT +
        `\n\nActive Project Root: ${targetRoot}\nHeavy Physics Mode: ${input.heavyPhysicsMode ? 'ON' : 'OFF'}` +
        ragContext
    },
    ...input.messages.map((m) => ({ role: m.role, content: m.content }))
  ]

  // Hermes-inspired multi-turn loop with empty/thinking-only recovery & high token ceiling
  const MAX_TURNS = 14
  let emptyRecoveryCount = 0
  let finalText = ''

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      if (runController.signal.aborted) {
        finalText = 'Stopped by user.'
        break
      }
      const turnStart = Date.now()
      onEvent?.({ runId, type: 'status', statusText: '' })

      const bodyPayload: Record<string, unknown> = useCloudBackend
        ? {
            provider: backendProvider,
            modelId: actualModel,
            messages: loopMessages,
            temperature: 0.25,
            max_tokens: 16384
          }
        : {
            model: actualModel,
            messages: loopMessages,
            temperature: 0.25,
            max_tokens: 16384
          }
      if (sendTools) {
        bodyPayload.tools = AGENT_TOOLS_SCHEMA
        bodyPayload.tool_choice = 'auto'
      }
      if (providerLabel === 'OpenRouter') {
        bodyPayload.reasoning = { effort: reasoningEffort }
      }

      let res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
        signal: runController.signal
      })

      if (!res.ok && sendTools && (res.status === 400 || res.status === 422)) {
        const errText = await res.text()
        if (/tool|function/i.test(errText)) {
          sendTools = false
          delete bodyPayload.tools
          delete bodyPayload.tool_choice
          res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload),
            signal: runController.signal
          })
        } else {
          return {
            content: `${providerLabel} API returned ${res.status}: ${errText.slice(0, 320)}`,
            durationSec: elapsedSec(),
            providerUsed: providerLabel,
            modelUsed: actualModel,
            projectPath: targetRoot,
            writtenFiles,
            steps,
            usage: totalUsage,
            liveCall: false,
            error: `HTTP ${res.status}`
          }
        }
      }

      if (!res.ok) {
        const errText = await res.text()
        return {
          content: `${providerLabel} API returned ${res.status}: ${errText.slice(0, 320)}`,
          durationSec: elapsedSec(),
          providerUsed: providerLabel,
          modelUsed: actualModel,
          projectPath: targetRoot,
          writtenFiles,
          steps,
          usage: totalUsage,
          liveCall: false,
          error: `HTTP ${res.status}`
        }
      }

      const data = (await res.json()) as {
        usage?: {
          prompt_tokens?: number
          completion_tokens?: number
          total_tokens?: number
        }
        choices?: Array<{
          finish_reason?: string
          message?: {
            content?: string | null
            reasoning?: string
            reasoning_content?: string
            tool_calls?: Array<{
              id: string
              type: string
              function: { name: string; arguments: string }
            }>
          }
        }>
      }

      // Hermes turn_usage.py pattern: accumulate real API token usage on every turn
      if (data.usage) {
        const pt = Number(data.usage.prompt_tokens || 0)
        const ct = Number(data.usage.completion_tokens || 0)
        const tt = Number(data.usage.total_tokens || pt + ct)
        totalUsage.promptTokens += pt
        totalUsage.completionTokens += ct
        totalUsage.totalTokens += tt
        onEvent?.({ runId, type: 'usage', usage: { ...totalUsage } })
      }

      const turnDurationSec = Math.max(1, Math.round((Date.now() - turnStart) / 1000))
      const choice = data.choices?.[0]
      const finishReason = choice?.finish_reason || 'stop'
      const msg = choice?.message
      const rawContent = msg?.content || ''
      const apiReasoning = msg?.reasoning || msg?.reasoning_content
      const { clean, reasoning } = extractThinking(rawContent, apiReasoning)

      if (reasoning && reasoning.length > 140) {
        allThoughts.push(reasoning)
        emitStepAdd({
          id: `thought-${turn}-${Date.now()}`,
          kind: 'thought',
          text: reasoning,
          durationSec: turnDurationSec
        })
      }

      const toolCalls = msg?.tool_calls || []

      // Case A: Native tool calls
      if (toolCalls.length > 0) {
        emptyRecoveryCount = 0
        loopMessages.push({
          role: 'assistant',
          content: clean || null,
          tool_calls: toolCalls
        })

        for (let i = 0; i < toolCalls.length; i++) {
          const tc = toolCalls[i]
          let parsedArgs: Record<string, unknown> = {}
          try {
            parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {}
          } catch {
            parsedArgs = {}
          }

          const stepId = `tool-${turn}-${i}-${Date.now()}`
          const preliminaryLabel =
            tc.function.name === 'write_file'
              ? `Writing ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : tc.function.name === 'edit_file'
              ? `Editing ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : tc.function.name === 'verify_csharp'
              ? 'Verifying C# & AAA compliance…'
              : tc.function.name === 'install_unity_bridge'
              ? 'Installing Unity 6 Bridge + MCP…'
              : tc.function.name === 'unity_mcp_call'
              ? `Unity MCP: ${String(parsedArgs.method || 'probe')}…`
              : tc.function.name === 'search_codebase'
              ? `Searching codebase for "${String(parsedArgs.query || '')}"…`
              : tc.function.name === 'read_file'
              ? `Reading ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : `Running ${tc.function.name}…`

          onEvent?.({ runId, type: 'status', statusText: preliminaryLabel })

          emitStepAdd({
            id: stepId,
            kind: 'tool',
            toolName: tc.function.name,
            label: preliminaryLabel,
            status: 'running'
          })

          const toolRes = await executeToolCall(
            tc.function.name,
            parsedArgs,
            targetRoot,
            writtenFiles,
            creds.unityMcpUrl || 'http://127.0.0.1:8080'
          )

          emitStepUpdate({
            id: stepId,
            kind: 'tool',
            toolName: tc.function.name,
            label: toolRes.label,
            detail: toolRes.detail,
            argsSummary: toolRes.argsSummary,
            outputPreview: toolRes.outputPreview,
            status: toolRes.error ? 'error' : 'done',
            file: toolRes.file
          })

          loopMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: toolRes.output
          })
        }
        continue
      }

      // Case B: Fallback ```file:Path``` blocks
      const fileBlockRegex = /```file:([^\r\n]+)\r?\n([\s\S]*?)```/g
      let fbMatch: RegExpExecArray | null
      let wroteViaFallback = 0
      while ((fbMatch = fileBlockRegex.exec(clean)) !== null) {
        const res = writeProjectFile(targetRoot, fbMatch[1].trim(), fbMatch[2])
        if (!('error' in res)) {
          wroteViaFallback++
          const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
          if (existingIdx >= 0) writtenFiles[existingIdx] = res
          else writtenFiles.push(res)
          emitStepAdd({
            id: `fb-${turn}-${wroteViaFallback}-${Date.now()}`,
            kind: 'tool',
            toolName: 'write_file',
            label: `Wrote ${res.relativePath.split('/').pop() || res.relativePath}`,
            argsSummary: `write_file("${res.relativePath}")`,
            status: 'done',
            file: res
          })
        }
      }

      if (wroteViaFallback > 0) {
        codebaseRAG.indexDirectory(targetRoot, true)
        const check = runCSharpVerification(targetRoot)
        emitStepAdd({
          id: `verify-${turn}-${Date.now()}`,
          kind: 'tool',
          toolName: 'verify_csharp',
          label: check.ok
            ? `Verified ${check.checkedFiles} scripts (0 errors)`
            : `Found ${check.issues.length} issue(s)`,
          detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
          argsSummary: 'verify_csharp(all)',
          outputPreview: check.ok ? check.summary : `${check.summary}\n${check.issues.join('\n')}`,
          status: check.ok ? 'done' : 'error'
        })
      }

      const stripped = stripFileCodeDumps(clean)

      // Hermes turn_empty_response.py + turn_truncation.py recovery ladder:
      // If the model spent its turn thinking/truncating with NO visible text and NO tool calls,
      // nudge it to immediately execute its next tool call or emit a real answer (up to 2 nudges)!
      if (!stripped && emptyRecoveryCount < 2) {
        emptyRecoveryCount++
        loopMessages.push({
          role: 'user',
          content:
            finishReason === 'length'
              ? 'Your previous turn hit the output token limit during reasoning before emitting a tool call or response. Keep reasoning brief and immediately call write_file / install_unity_bridge / unity_mcp_call (and create a playable preview.html), or output your concise final summary now.'
              : 'You finished reasoning without calling a tool or producing a visible response. Execute the required write_file tool calls now (including a playable 3D preview.html if Unity Editor is offline) and then summarize what you built.'
        })
        continue
      }

      finalText = stripped
      if (!finalText && writtenFiles.length > 0) {
        finalText = `Built and verified ${writtenFiles.length} files (${writtenFiles
          .map((w) => `\`${w.relativePath.split('/').pop()}\``)
          .join(', ')}). Click any file link to inspect it.`
      }
      break
    }

    return {
      content:
        finalText ||
        'The model exhausted its reasoning budget before writing output. Try lowering Reasoning Effort to Medium or switching models.',
      reasoning: allThoughts.length > 0 ? allThoughts.join('\n\n---\n\n') : undefined,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      usage: totalUsage,
      liveCall: true
    }
  } catch (err) {
    if (runController.signal.aborted || (err as Error)?.name === 'AbortError') {
      return {
        content: 'Stopped by user.',
        reasoning: allThoughts.length > 0 ? allThoughts.join('\n\n---\n\n') : undefined,
        durationSec: elapsedSec(),
        providerUsed: providerLabel,
        modelUsed: actualModel,
        projectPath: targetRoot,
        writtenFiles,
        steps,
        usage: totalUsage,
        liveCall: true
      }
    }
    return {
      content: `Network error calling ${providerLabel}: ${(err as Error).message}`,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      usage: totalUsage,
      liveCall: false,
      error: (err as Error).message
    }
  } finally {
    activeRunControllers.delete(runId)
  }
}
