import { mkdirSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { randomUUID } from 'crypto'

const MESHY_MCP_URL = 'https://mcp.meshy.ai/mcp'

export interface MeshyMcpResult {
  ok: boolean
  data?: unknown
  text?: string
  error?: string
}

/**
 * Calls a tool on Meshy's official Remote MCP server (Streamable HTTP transport)
 * using a Bearer API key (`msy_...`). Handles both JSON and SSE `data:` responses.
 */
export async function callMeshyMcpTool(
  apiKey: string,
  toolName: string,
  args: Record<string, unknown> = {},
  signal?: AbortSignal
): Promise<MeshyMcpResult> {
  const key = (apiKey || process.env.MESHY_API_KEY || '').trim()
  if (!key) {
    return {
      ok: false,
      error:
        'Meshy API key not configured. Add MESHY_API_KEY (msy_...) in Settings or environment, or use free CC0 search_3d_assets + Blender instead.'
    }
  }

  try {
    const res = await fetch(MESHY_MCP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: args
        }
      }),
      signal: signal ?? AbortSignal.timeout(60_000)
    })

    const rawText = await res.text()
    if (!res.ok) {
      return {
        ok: false,
        error: `Meshy MCP HTTP ${res.status}: ${rawText.slice(0, 300)}`
      }
    }

    // Streamable HTTP may return JSON directly or SSE `data: {...}` lines
    let parsed: Record<string, unknown> | null = null
    if (rawText.trim().startsWith('{')) {
      parsed = JSON.parse(rawText)
    } else {
      const dataLines = rawText
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .filter(Boolean)
      for (let i = dataLines.length - 1; i >= 0; i--) {
        try {
          parsed = JSON.parse(dataLines[i])
          break
        } catch {
          // keep scanning
        }
      }
    }

    if (!parsed) {
      return { ok: true, text: rawText.slice(0, 2000) }
    }

    const rpcErr = parsed.error as { message?: string } | undefined
    if (rpcErr) {
      return { ok: false, error: rpcErr.message || JSON.stringify(rpcErr) }
    }

    const result = parsed.result as
      | { content?: Array<{ type?: string; text?: string }>; isError?: boolean }
      | undefined
    const joinedText = (result?.content || [])
      .map((c) => c.text || '')
      .filter(Boolean)
      .join('\n')

    if (result?.isError) {
      return { ok: false, error: joinedText || 'Meshy tool returned an error.' }
    }

    let jsonData: unknown = undefined
    try {
      if (joinedText.trim().startsWith('{') || joinedText.trim().startsWith('[')) {
        jsonData = JSON.parse(joinedText)
      }
    } catch {
      // plain text response
    }

    return { ok: true, data: jsonData ?? result, text: joinedText }
  } catch (err) {
    return {
      ok: false,
      error: `Meshy MCP request failed: ${err instanceof Error ? err.message : String(err)}`
    }
  }
}

export async function meshyCheckBalance(apiKey: string, signal?: AbortSignal): Promise<MeshyMcpResult> {
  return callMeshyMcpTool(apiKey, 'get_balance', {}, signal)
}

/**
 * Generates a 3D model via Meshy Remote MCP (`text_to_3d_preview`), polls until complete,
 * fetches the download link via `download_model`, and writes the `.glb` straight into `Assets/Models/`.
 */
export async function meshyGenerateAndDownload(
  apiKey: string,
  prompt: string,
  projectRoot: string,
  options: { artStyle?: string; format?: 'glb' | 'fbx'; signal?: AbortSignal } = {}
): Promise<{
  ok: boolean
  taskId?: string
  relativePath?: string
  fullPath?: string
  sizeKB?: number
  error?: string
}> {
  const requestId = randomUUID()
  const startRes = await callMeshyMcpTool(
    apiKey,
    'text_to_3d_preview',
    {
      prompt,
      art_style: options.artStyle || 'realistic',
      auto_size: true,
      origin_at: 'bottom',
      request_id: requestId
    },
    options.signal
  )

  if (!startRes.ok) {
    return { ok: false, error: startRes.error }
  }

  const text = startRes.text || JSON.stringify(startRes.data || {})
  const taskMatch =
    text.match(/"(?:task_id|id)"\s*:\s*"([^"]+)"/i) || text.match(/([0-9a-f-]{16,})/i)
  const taskId = taskMatch?.[1]
  if (!taskId) {
    return { ok: false, error: `Meshy did not return a task_id. Response: ${text.slice(0, 300)}` }
  }

  // Poll up to 4 times (with wait_seconds=30 each)
  let ready = false
  for (let attempt = 0; attempt < 4; attempt++) {
    const poll = await callMeshyMcpTool(
      apiKey,
      'get_task',
      { task_id: taskId, wait_seconds: 30 },
      options.signal
    )
    if (!poll.ok) return { ok: false, taskId, error: poll.error }
    const pollStr = (poll.text || JSON.stringify(poll.data || {})).toUpperCase()
    if (pollStr.includes('SUCCEEDED') || pollStr.includes('COMPLETED')) {
      ready = true
      break
    }
    if (pollStr.includes('FAILED') || pollStr.includes('EXPIRED')) {
      return { ok: false, taskId, error: `Meshy task failed: ${(poll.text || '').slice(0, 250)}` }
    }
  }

  if (!ready) {
    return {
      ok: false,
      taskId,
      error: `Meshy task ${taskId} is still processing. Call meshy_mcp_call("get_task", { task_id: "${taskId}" }) shortly.`
    }
  }

  const fmt = options.format || 'glb'
  const dlRes = await callMeshyMcpTool(
    apiKey,
    'download_model',
    { task_id: taskId, format: fmt },
    options.signal
  )
  if (!dlRes.ok) return { ok: false, taskId, error: dlRes.error }

  const dlText = dlRes.text || JSON.stringify(dlRes.data || {})
  const urlMatch = dlText.match(/https?:\/\/[^\s"'<>]+/i)
  if (!urlMatch) {
    return { ok: false, taskId, error: `No download URL found in Meshy response: ${dlText.slice(0, 250)}` }
  }

  const binRes = await fetch(urlMatch[0], { signal: options.signal ?? AbortSignal.timeout(60_000) })
  if (!binRes.ok) {
    return { ok: false, taskId, error: `Failed to download Meshy model (HTTP ${binRes.status})` }
  }
  const buf = Buffer.from(await binRes.arrayBuffer())
  const modelsDir = join(projectRoot, 'Assets', 'Models')
  mkdirSync(modelsDir, { recursive: true })

  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32)
  const fileName = `meshy_${slug || 'model'}.${fmt}`
  const fullPath = resolve(modelsDir, fileName)
  writeFileSync(fullPath, buf)

  return {
    ok: true,
    taskId,
    relativePath: `Assets/Models/${fileName}`,
    fullPath,
    sizeKB: Math.max(1, Math.round(buf.length / 1024))
  }
}
