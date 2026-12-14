import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import admin from 'firebase-admin'
import {
  getAdminDb,
  isFirebaseAdminReady,
  requireFirebaseAuth,
  type AuthedRequest
} from './firebaseAdmin'

const app = express()
const PORT = Number(process.env.PORT || 10000)

// Trust Render's reverse proxy for accurate client IP rate-limiting
app.set('trust proxy', 1)

app.use(helmet())
app.use(
  cors({
    origin:
      process.env.ALLOWED_ORIGINS === '*' || !process.env.ALLOWED_ORIGINS
        ? true
        : process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()),
    credentials: true
  })
)
app.use(express.json({ limit: '6mb' }))

/**
 * In-memory per-user sliding-window rate limiter (protects hosted API keys from abuse)
 */
const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQUESTS = Number(process.env.RATE_LIMIT_PER_MIN || 40)
const userWindows = new Map<string, number[]>()

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const timestamps = (userWindows.get(key) || []).filter((ts) => ts > cutoff)
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0]
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000))
    userWindows.set(key, timestamps)
    return { allowed: false, retryAfterSec }
  }
  timestamps.push(now)
  userWindows.set(key, timestamps)
  return { allowed: true, retryAfterSec: 0 }
}

// Periodically prune stale rate-limit buckets
setInterval(() => {
  const cutoff = Date.now() - RATE_WINDOW_MS
  for (const [k, list] of userWindows.entries()) {
    const kept = list.filter((ts) => ts > cutoff)
    if (kept.length === 0) userWindows.delete(k)
    else userWindows.set(k, kept)
  }
}, 5 * 60_000).unref()

/**
 * Record per-user token usage in Firestore (non-blocking)
 */
function recordUserUsage(
  uid: string,
  provider: string,
  modelId: string,
  promptTokens: number,
  completionTokens: number
): void {
  if (!isFirebaseAdminReady()) return
  const totalTokens = promptTokens + completionTokens
  getAdminDb()
    .doc(`users/${uid}/usage/summary`)
    .set(
      {
        totalRequests: admin.firestore.FieldValue.increment(1),
        totalPromptTokens: admin.firestore.FieldValue.increment(promptTokens),
        totalCompletionTokens: admin.firestore.FieldValue.increment(completionTokens),
        totalTokens: admin.firestore.FieldValue.increment(totalTokens),
        lastProvider: provider,
        lastModelId: modelId,
        lastActiveAt: admin.firestore.FieldValue.serverTimestamp(),
        lastActiveMs: Date.now()
      },
      { merge: true }
    )
    .catch((err) => {
      console.warn('[Usage] Failed to record token usage:', err)
    })
}

/**
 * Health check endpoint for Render 24/7 monitoring & uptime pingers
 */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'frictioneer-backend',
    uptimeSec: Math.round(process.uptime()),
    firebaseAdminReady: isFirebaseAdminReady(),
    hostedTinker: Boolean((process.env.HOSTED_TINKER_API_KEY || '').trim()),
    hostedOpenRouter: Boolean((process.env.HOSTED_OPENROUTER_API_KEY || '').trim())
  })
})

/**
 * GET /api/v1/me
 * Returns the authenticated user's profile, plan, and server-tracked token usage.
 */
app.get('/api/v1/me', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  try {
    const usageSnap = await getAdminDb().doc(`users/${req.uid}/usage/summary`).get()
    const usage = usageSnap.exists ? usageSnap.data() : {}
    res.json({
      ok: true,
      uid: req.uid,
      email: req.userEmail || null,
      plan: 'early-access',
      usage: {
        totalRequests: usage?.totalRequests || 0,
        totalTokens: usage?.totalTokens || 0
      }
    })
  } catch (err) {
    console.error('[Me] failed:', err)
    res.status(500).json({ error: 'Failed to load account status.' })
  }
})

/**
 * POST /api/v1/llm/chat
 * Production-grade authenticated LLM gateway.
 * Users never enter API keys; Render holds all provider keys in server env vars.
 */
app.post('/api/v1/llm/chat', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid!
  const rl = checkRateLimit(uid)
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec))
    res.status(429).json({
      error: `Rate limit reached. Please wait ${rl.retryAfterSec}s before sending another request.`
    })
    return
  }

  try {
    const {
      provider = 'OpenRouter',
      modelId,
      messages,
      tools,
      tool_choice,
      max_tokens = 16384,
      temperature = 0.25,
      reasoning,
      stream = false
    } = req.body || {}

    if (!modelId || !Array.isArray(messages)) {
      res.status(400).json({ error: 'modelId and messages[] are required.' })
      return
    }

    const isTinker = String(provider).toLowerCase() === 'tinker'
    const apiKey = isTinker
      ? (process.env.HOSTED_TINKER_API_KEY || '').trim()
      : (process.env.HOSTED_OPENROUTER_API_KEY || '').trim()

    if (!apiKey) {
      res.status(503).json({
        error: `Frictioneer ${provider} model routing is not configured on the server yet.`
      })
      return
    }

    const baseUrl = isTinker
      ? (
          process.env.HOSTED_TINKER_BASE_URL ||
          'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
        ).replace(/\/+$/, '')
      : 'https://openrouter.ai/api/v1'

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    }
    if (!isTinker) {
      headers['HTTP-Referer'] = 'https://frictioneer.app'
      headers['X-Title'] = 'Frictioneer IDE'
    }

    const upstreamPayload: Record<string, unknown> = {
      model: modelId,
      messages,
      max_tokens: Math.min(32768, Math.max(256, Number(max_tokens) || 16384)),
      temperature: typeof temperature === 'number' ? temperature : 0.25,
      stream: Boolean(stream)
    }
    if (Array.isArray(tools) && tools.length > 0) {
      upstreamPayload.tools = tools
      if (tool_choice) upstreamPayload.tool_choice = tool_choice
    }
    if (reasoning) upstreamPayload.reasoning = reasoning

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 180_000)

    let upstream: globalThis.Response
    try {
      upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(upstreamPayload),
        signal: controller.signal
      })
    } finally {
      clearTimeout(timeout)
    }

    if (!upstream.ok) {
      let errText = await upstream.text().catch(() => '')

      // Automatic fallback: if Tinker org doesn't support sampling on Inkling-2-Large/Medium,
      // transparently retry with Inkling-2-Small so the user never hits a 400 error.
      if (
        isTinker &&
        upstream.status === 400 &&
        /Sampling is not supported/i.test(errText) &&
        upstreamPayload.model !== 'thinkingmachines/Inkling-2-Small'
      ) {
        console.warn(
          `[LLM Proxy] Tinker model ${String(upstreamPayload.model)} unsupported for sampling; falling back to Inkling-2-Small`
        )
        upstreamPayload.model = 'thinkingmachines/Inkling-2-Small'
        const retryCtrl = new AbortController()
        const retryTimeout = setTimeout(() => retryCtrl.abort(), 180_000)
        try {
          upstream = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers,
            body: JSON.stringify(upstreamPayload),
            signal: retryCtrl.signal
          })
        } finally {
          clearTimeout(retryTimeout)
        }
        if (!upstream.ok) {
          errText = await upstream.text().catch(() => '')
        }
      }

      if (!upstream.ok) {
        console.error(`[LLM Proxy] ${provider} HTTP ${upstream.status}:`, errText.slice(0, 400))
        res.status(upstream.status).json({
          error: errText || `Upstream ${provider} error (${upstream.status})`
        })
        return
      }
    }

    if (stream && upstream.body) {
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')

      const reader = upstream.body.getReader()
      const decoder = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        res.write(decoder.decode(value, { stream: true }))
      }
      res.end()
      return
    }

    const data = (await upstream.json()) as {
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
    }

    if (data?.usage) {
      recordUserUsage(
        uid,
        String(provider),
        String(modelId),
        data.usage.prompt_tokens || 0,
        data.usage.completion_tokens || 0
      )
    }

    res.json(data)
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError'
    console.error('[LLM Proxy] failed:', err)
    res.status(isAbort ? 504 : 500).json({
      error: isAbort ? 'Upstream model request timed out.' : 'Upstream LLM request failed.'
    })
  }
})

app.listen(PORT, () => {
  console.log(`[frictioneer-backend] listening on port ${PORT}`)
})
