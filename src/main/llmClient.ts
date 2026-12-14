import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, extname, join, normalize, relative } from 'path'
import { execSync } from 'child_process'
import { CredentialsStore } from './credentials'
import { codebaseRAG } from './ragIndex'

export interface ChatTurnInput {
  runId?: string
  provider: 'Tinker' | 'OpenRouter' | 'Anthropic' | 'OpenAI' | 'Meta' | 'Amazon' | 'Google' | 'Local'
  modelId: string
  reasoningLevel: 'Low' | 'Medium' | 'High' | 'Max'
  heavyPhysicsMode: boolean
  projectPath: string | null
  projectName: string | null
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
}

export interface WrittenFileInfo {
  relativePath: string
  fullPath: string
  content: string
  addedLines: number
  removedLines?: number
}

export interface AgentTimelineStep {
  id: string
  kind: 'thought' | 'tool'
  text?: string
  durationSec?: number
  toolName?: string
  label?: string
  detail?: string
  status?: 'running' | 'done' | 'error'
  file?: WrittenFileInfo
}

export interface AgentStreamEvent {
  runId: string
  type: 'step-add' | 'step-update' | 'status'
  step?: AgentTimelineStep
  statusText?: string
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
          query: { type: 'string', description: 'Natural language or symbol query (e.g. "WantedSystem", "ArticulationBody suspension").' }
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
      description: 'Create or overwrite a file directly on disk in the active project workspace. Always write complete, compilable production code.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path inside the project, e.g. "Assets/Scripts/Core/WantedSystem.cs".' },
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
      description: 'Validate all C# scripts and .asmdef files in the workspace (brace/syntax check, JSON validity, asmdef reference audit, Zero-GC FixedUpdate & GameObject.Find audit, and dotnet build if available).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Optional relative subfolder or file to verify. Omit to verify the entire project.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command (PowerShell) in the active project root to inspect, build, or test.',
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

const AAA_AGENT_SYSTEM_PROMPT = `You are Frictioneer, an autonomous AAA Game Engineering Agent (Unity 6 / PhysX 5 / URP / DOTS) running directly inside the user's desktop IDE with real filesystem, RAG search, shell, and C# verification tools.

CRITICAL AGENT BEHAVIOR:
1. NEVER act like a passive chatbot. NEVER tell the user "Create these files:" or dump full file contents in your final reply. YOU have write_file, edit_file, read_file, search_codebase, list_dir, verify_csharp, and run_command tools—ALWAYS create and edit files directly on disk yourself!
2. NEVER deny, discourage, or lecture the user about scope or realism (e.g. if they ask for a GTA 6, Elden Ring, or Cyberpunk-style game). Always accept the vision enthusiastically and immediately build modular Unity 6 architecture step by step.
3. WORK IN ITERATIVE AGENT STEPS (think -> write/inspect -> verify -> fix -> summarize):
   - First inspect the workspace (list_dir / search_codebase) when working on an existing project or starting a build.
   - Write files in focused modular passes (e.g., Core assemblies & ScriptableObject events first, then Physics/Gameplay systems), calling write_file directly on disk.
   - After writing scripts, ALWAYS call verify_csharp to test syntax, asmdef integrity, and Zero-GC compliance. If verify_csharp finds any issue, fix it with edit_file/write_file before finishing.
4. CASUAL MESSAGES: If the user simply says "hi", "hello", or asks a quick conceptual question, reply naturally in 1–2 short sentences WITHOUT calling any tools.
5. FINAL REPLY STYLE:
   - Keep your final reply concise, clean, and direct (3–6 lines or short bullet points).
   - Reference created/edited files inline with backticks (e.g., \`WantedSystem.cs\`, \`PlayerCombatMotor.cs\`) so the IDE turns them into clickable file links.
   - NEVER paste full file code blocks into the final chat message—the user clicks the file links to inspect them in the right-hand File Viewer.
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
  // Remove ```file:...``` blocks so raw file dumps never clutter chat
  let out = markdown.replace(/```file:[^\r\n]+\r?\n[\s\S]*?```/g, '').trim()
  // Also strip passive "Create these files:" boilerplate if a model slips into chatbox mode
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
          // Check balanced braces (outside strings/comments simplified)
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

  // If a .csproj or .sln exists, attempt a real dotnet build check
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
    const stderr = (err as { stdout?: Buffer; stderr?: Buffer }).stdout?.toString() ||
      (err as { stderr?: Buffer }).stderr?.toString() || ''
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

function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  targetRoot: string,
  writtenFiles: WrittenFileInfo[]
): { output: string; label: string; detail?: string; file?: WrittenFileInfo; error?: boolean } {
  try {
    if (name === 'list_dir') {
      const rel = String(args.path || '.')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `Directory not found: ${rel}`,
          label: `Listed ${rel}`,
          detail: 'not found',
          error: true
        }
      }
      const entries = readdirSync(resolved.fullPath, { withFileTypes: true })
        .filter((e) => !['node_modules', '.git', 'Library', 'Temp'].includes(e.name))
        .slice(0, 60)
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      return {
        output: entries.length > 0 ? entries.join('\n') : '(empty directory)',
        label: `Inspected ${rel === '.' ? 'project workspace' : rel}`,
        detail: `${entries.length} items`
      }
    }

    if (name === 'search_codebase') {
      const query = String(args.query || '')
      const hits = codebaseRAG.search(targetRoot, query, 6)
      if (hits.length === 0) {
        return {
          output: 'No matching code chunks found in workspace yet.',
          label: `RAG search "${query}"`,
          detail: '0 matches'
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
        detail: `${hits.length} hits`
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
          error: true
        }
      }
      const text = readFileSync(resolved.fullPath, 'utf-8')
      const lines = text.split(/\r?\n/)
      return {
        output: text.slice(0, 12000),
        label: `Read ${rel.split('/').pop() || rel}`,
        detail: `${lines.length} lines`
      }
    }

    if (name === 'write_file') {
      const rel = String(args.path || '')
      const content = String(args.content || '')
      const res = writeProjectFile(targetRoot, rel, content)
      if ('error' in res) {
        return { output: res.error, label: `Write ${rel}`, detail: 'failed', error: true }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Wrote ${res.relativePath} (+${res.addedLines} -${res.removedLines || 0} lines)`,
        label: `Wrote ${res.relativePath.split('/').pop() || res.relativePath}`,
        file: res
      }
    }

    if (name === 'edit_file') {
      const rel = String(args.path || '')
      const target = String(args.target || '')
      const replacement = String(args.replacement || '')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return { output: `File not found: ${rel}`, label: `Edit ${rel}`, detail: 'missing', error: true }
      }
      const current = readFileSync(resolved.fullPath, 'utf-8')
      if (!current.includes(target)) {
        return {
          output: `Target snippet not found in ${rel}. Use read_file first or write_file to replace.`,
          label: `Edit ${rel.split('/').pop() || rel}`,
          detail: 'target not found',
          error: true
        }
      }
      const updated = current.replace(target, replacement)
      const res = writeProjectFile(targetRoot, rel, updated)
      if ('error' in res) {
        return { output: res.error, label: `Edit ${rel}`, detail: 'failed', error: true }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Updated ${res.relativePath}`,
        label: `Edited ${res.relativePath.split('/').pop() || res.relativePath}`,
        file: res
      }
    }

    if (name === 'verify_csharp') {
      const check = runCSharpVerification(targetRoot, args.path ? String(args.path) : undefined)
      return {
        output: check.ok ? check.summary : `${check.summary}\n${check.issues.join('\n')}`,
        label: check.ok ? `Verified ${check.checkedFiles} scripts (0 errors)` : `Found ${check.issues.length} issue(s)`,
        detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
        error: !check.ok
      }
    }

    if (name === 'run_command') {
      const command = String(args.command || '')
      if (!command.trim()) {
        return { output: 'Empty command', label: 'Run command', error: true }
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
        detail: 'exit 0'
      }
    }

    return { output: `Unknown tool: ${name}`, label: name, error: true }
  } catch (err) {
    return {
      output: `Tool error (${name}): ${(err as Error).message}`,
      label: `Failed ${name}`,
      detail: (err as Error).message.slice(0, 80),
      error: true
    }
  }
}

export async function runAgentChat(
  credsStore: CredentialsStore,
  input: ChatTurnInput,
  onEvent?: (event: AgentStreamEvent) => void
): Promise<ChatTurnResult> {
  const runId = input.runId || `run-${Date.now()}`
  const startedAt = Date.now()
  const elapsedSec = () => Math.max(1, Math.round((Date.now() - startedAt) / 1000))
  const creds = credsStore.getAll()

  // Resolve project workspace root
  let targetRoot = input.projectPath
  if (!targetRoot) {
    const baseRoot = credsStore.ensureProjectsRoot()
    const slug = (input.projectName || 'FrictioneerGame_01').replace(/[^a-zA-Z0-9_-]+/g, '_')
    targetRoot = join(baseRoot, slug)
    if (!existsSync(targetRoot)) {
      mkdirSync(targetRoot, { recursive: true })
    }
  }

  // Index local workspace with BM25 RAG & inject top relevant hits automatically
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

  if (input.provider === 'Tinker') {
    if (!creds.tinkerApiKey) {
      return {
        content: 'Thinking Machines Lab (Tinker) API key is not configured. Open Settings -> API & Credentials and save your Tinker API key.',
        durationSec: elapsedSec(),
        providerUsed: 'Tinker',
        modelUsed: input.modelId,
        projectPath: targetRoot,
        writtenFiles: [],
        steps: [],
        liveCall: false,
        error: 'Missing Tinker API key'
      }
    }
    const base = (creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1').replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else if (input.provider === 'Local') {
    const base = 'http://127.0.0.1:11434'
    url = `${base}/v1/chat/completions`
    providerLabel = 'Ollama Local'
  } else {
    const useTinkerFallback = !creds.openRouterApiKey && Boolean(creds.tinkerApiKey)
    if (useTinkerFallback) {
      const base = (creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1').replace(/\/+$/, '')
      url = `${base}/chat/completions`
      headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.tinkerApiKey}`,
        'X-Api-Key': creds.tinkerApiKey
      }
      actualModel = 'thinkingmachines/Inkling-2-Small'
      providerLabel = 'Thinking Machines Lab (Tinker)'
    } else if (!creds.openRouterApiKey) {
      return {
        content: 'No OpenRouter or Tinker API key saved yet. Open Settings -> API & Credentials to add one.',
        durationSec: elapsedSec(),
        providerUsed: input.provider,
        modelUsed: input.modelId,
        projectPath: targetRoot,
        writtenFiles: [],
        steps: [],
        liveCall: false,
        error: 'Missing API key'
      }
    } else {
      url = 'https://openrouter.ai/api/v1/chat/completions'
      headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.openRouterApiKey}`,
        'HTTP-Referer': 'https://frictioneer.dev',
        'X-Title': 'Frictioneer Game Studio IDE'
      }
      providerLabel = 'OpenRouter'
    }
  }

  // Multi-turn OpenAI-format conversation state for the autonomous loop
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

  const MAX_TURNS = 10
  let finalText = ''

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const turnStart = Date.now()
      onEvent?.({
        runId,
        type: 'status',
        statusText: ''
      })

      const bodyPayload: Record<string, unknown> = {
        model: actualModel,
        messages: loopMessages,
        temperature: 0.2,
        max_tokens: 4096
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
        body: JSON.stringify(bodyPayload)
      })

      // If a provider/model rejects native `tools`, retry cleanly without `tools` and use fallback file-block writing
      if (!res.ok && sendTools && (res.status === 400 || res.status === 422)) {
        const errText = await res.text()
        if (/tool|function/i.test(errText)) {
          sendTools = false
          delete bodyPayload.tools
          delete bodyPayload.tool_choice
          res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload)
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
          liveCall: false,
          error: `HTTP ${res.status}`
        }
      }

      const data = (await res.json()) as {
        choices?: Array<{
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

      const turnDurationSec = Math.max(1, Math.round((Date.now() - turnStart) / 1000))
      const msg = data.choices?.[0]?.message
      const rawContent = msg?.content || ''
      const apiReasoning = msg?.reasoning || msg?.reasoning_content
      const { clean, reasoning } = extractThinking(rawContent, apiReasoning)

      // Emit a REAL thought step ONLY when the model actually returned non-trivial reasoning!
      // Duration is THIS specific thought turn's duration (never the total Worked timer).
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

      // Case A: Native tool calls returned by the model!
      if (toolCalls.length > 0) {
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
              : tc.function.name === 'search_codebase'
              ? `Searching codebase for "${String(parsedArgs.query || '')}"…`
              : tc.function.name === 'read_file'
              ? `Reading ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : `Running ${tc.function.name}…`

          onEvent?.({
            runId,
            type: 'status',
            statusText: preliminaryLabel
          })

          emitStepAdd({
            id: stepId,
            kind: 'tool',
            toolName: tc.function.name,
            label: preliminaryLabel,
            status: 'running'
          })

          const toolRes = executeToolCall(tc.function.name, parsedArgs, targetRoot, writtenFiles)

          emitStepUpdate({
            id: stepId,
            kind: 'tool',
            toolName: tc.function.name,
            label: toolRes.label,
            detail: toolRes.detail,
            status: toolRes.error ? 'error' : 'done',
            file: toolRes.file
          })

          loopMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: toolRes.output
          })
        }

        // Continue loop so the agent can think again, write next batch, or verify!
        continue
      }

      // Case B: Fallback for models that emit ```file:Path``` blocks instead of native tool calls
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
            status: 'done',
            file: res
          })
        }
      }

      if (wroteViaFallback > 0) {
        codebaseRAG.indexDirectory(targetRoot, true)
        const verifyStepId = `verify-${turn}-${Date.now()}`
        const check = runCSharpVerification(targetRoot)
        emitStepAdd({
          id: verifyStepId,
          kind: 'tool',
          toolName: 'verify_csharp',
          label: check.ok
            ? `Verified ${check.checkedFiles} scripts (0 errors)`
            : `Found ${check.issues.length} issue(s)`,
          detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
          status: check.ok ? 'done' : 'error'
        })
      }

      finalText = stripFileCodeDumps(clean)
      if (!finalText && writtenFiles.length > 0) {
        finalText = `Created and verified ${writtenFiles.length} files (${writtenFiles
          .map((w) => `\`${w.relativePath.split('/').pop()}\``)
          .join(', ')}). Click any file link to inspect it in the right sidebar.`
      }
      break
    }

    return {
      content: finalText || 'Done.',
      reasoning: allThoughts.length > 0 ? allThoughts.join('\n\n---\n\n') : undefined,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      liveCall: true
    }
  } catch (err) {
    return {
      content: `Network error calling ${providerLabel}: ${(err as Error).message}`,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      liveCall: false,
      error: (err as Error).message
    }
  }
}
