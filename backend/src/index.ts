import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import crypto from 'crypto'
import admin from 'firebase-admin'
import { Resend } from 'resend'
import DodoPayments from 'dodopayments'
import { Webhook } from 'standardwebhooks'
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

/**
 * POST /api/v1/billing/dodo/webhook
 * Must be registered BEFORE express.json() so Standard Webhooks signature verification
 * runs against the exact raw request body.
 */
const processedDodoWebhookIds = new Set<string>()

app.post(
  '/api/v1/billing/dodo/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const secret = (process.env.DODO_PAYMENTS_WEBHOOK_KEY || '').trim()
    if (!secret) {
      res.status(503).json({ error: 'DODO_PAYMENTS_WEBHOOK_KEY is not configured.' })
      return
    }

    const webhookId = String(req.headers['webhook-id'] || '')
    const webhookSignature = String(req.headers['webhook-signature'] || '')
    const webhookTimestamp = String(req.headers['webhook-timestamp'] || '')
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '')

    let event: {
      type?: string
      data?: {
        payment_id?: string
        subscription_id?: string
        customer?: { email?: string }
        metadata?: Record<string, string | undefined>
        next_billing_date?: string
      }
    }

    try {
      const wh = new Webhook(secret)
      event = wh.verify(rawBody, {
        'webhook-id': webhookId,
        'webhook-signature': webhookSignature,
        'webhook-timestamp': webhookTimestamp
      }) as typeof event
    } catch {
      res.status(401).json({ error: 'Invalid Dodo webhook signature.' })
      return
    }

    // Basic idempotency against duplicate retries
    if (webhookId) {
      if (processedDodoWebhookIds.has(webhookId)) {
        res.status(200).json({ received: true, duplicate: true })
        return
      }
      processedDodoWebhookIds.add(webhookId)
      if (processedDodoWebhookIds.size > 5000) {
        const first = processedDodoWebhookIds.values().next().value
        if (first) processedDodoWebhookIds.delete(first)
      }
    }

    const eventType = String(event.type || '')
    const data = event.data || {}
    const uid = String(data.metadata?.uid || '').trim()
    const billingCycle = data.metadata?.billingCycle === 'yearly' ? 'yearly' : 'monthly'

    if (uid && isFirebaseAdminReady()) {
      const planRef = getAdminDb().doc(`users/${uid}/billing/plan`)
      const now = Date.now()
      const periodEndMs = data.next_billing_date
        ? Date.parse(data.next_billing_date) || now + (billingCycle === 'yearly' ? 365 : 30) * 86_400_000
        : now + (billingCycle === 'yearly' ? 365 : 30) * 86_400_000

      try {
        if (
          eventType === 'payment.succeeded' ||
          eventType === 'subscription.active' ||
          eventType === 'subscription.renewed'
        ) {
          await planRef.set(
            {
              plan: 'pro',
              status: 'active',
              provider: 'dodo',
              billingCycle,
              cancelAtPeriodEnd: false,
              currentPeriodEndMs: periodEndMs,
              trialEndsAtMs: null,
              dodoPaymentId: data.payment_id || null,
              dodoSubscriptionId: data.subscription_id || null,
              couponCode: data.metadata?.couponCode || null,
              monthlyTokenCap: PRO_MONTHLY_HOSTED_TOKENS,
              updatedAtMs: now,
              updatedAt: admin.firestore.FieldValue.serverTimestamp()
            },
            { merge: true }
          )
        } else if (eventType === 'subscription.cancelled') {
          await planRef.set(
            {
              cancelAtPeriodEnd: true,
              status: 'canceling',
              provider: 'dodo',
              updatedAtMs: now,
              updatedAt: admin.firestore.FieldValue.serverTimestamp()
            },
            { merge: true }
          )
        } else if (eventType === 'subscription.expired' || eventType === 'payment.failed') {
          await planRef.set(
            {
              plan: 'free',
              status: 'active',
              provider: 'dodo',
              cancelAtPeriodEnd: false,
              currentPeriodEndMs: null,
              trialEndsAtMs: null,
              monthlyTokenCap: FREE_MONTHLY_HOSTED_TOKENS,
              updatedAtMs: now,
              updatedAt: admin.firestore.FieldValue.serverTimestamp()
            },
            { merge: true }
          )
        }
      } catch (err) {
        console.error('[Dodo Webhook] Firestore update failed:', err)
      }
    }

    res.status(200).json({ received: true })
  }
)

app.use(express.json({ limit: '25mb' }))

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
    hostedOpenRouter: Boolean((process.env.HOSTED_OPENROUTER_API_KEY || '').trim()),
    resendReady: Boolean((process.env.RESEND_API_KEY || '').trim())
  })
})

/**
 * Direct zero-redirect (HTTP 200 OK) release download proxy for Microsoft Store & auto-updater.
 * Follows GitHub Releases' 302 redirect server-side and streams bytes directly to the client.
 * Example: https://frictioneer-backend.onrender.com/downloads/v1.0.0/Frictioneer-Setup-1.0.0.exe
 */
app.all('/downloads/:tag/:file', async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).end()
    return
  }

  const tag = String(req.params.tag || '').trim()
  const file = String(req.params.file || '').trim()

  // Allowlist safe tag & filename characters (no path traversal)
  if (!/^v?[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$/.test(tag) || !/^[a-zA-Z0-9._-]+$/.test(file)) {
    res.status(400).json({ error: 'Invalid release tag or filename.' })
    return
  }

  const githubUrl = `https://github.com/genomexlabs/Frictioneer/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(file)}`

  try {
    const upstream = await fetch(githubUrl, {
      method: req.method,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Frictioneer-Release-Proxy/1.0'
      }
    })

    if (!upstream.ok) {
      res.status(upstream.status).end()
      return
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
    const contentLength = upstream.headers.get('content-length')
    const etag = upstream.headers.get('etag')

    res.status(200)
    res.setHeader('Content-Type', contentType)
    if (contentLength) res.setHeader('Content-Length', contentLength)
    if (etag) res.setHeader('ETag', etag)
    res.setHeader('Content-Disposition', `attachment; filename="${file}"`)
    res.setHeader('Cache-Control', 'public, max-age=3600')

    if (req.method === 'HEAD' || !upstream.body) {
      res.end()
      return
    }

    const reader = upstream.body.getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((r) => res.once('drain', r))
      }
    }
    res.end()
  } catch (err) {
    console.error('[Downloads Proxy] failed:', err)
    if (!res.headersSent) {
      res.status(502).json({ error: 'Failed to stream release asset.' })
    } else {
      res.end()
    }
  }
})

/**
 * POST /api/v1/waitlist/confirm
 * Sends an automated confirmation email (and optional Resend Event) when someone joins the waitlist.
 * Keeps RESEND_API_KEY 100% server-side on Render.
 */
const waitlistIpWindows = new Map<string, number[]>()

function checkWaitlistIpLimit(ip: string): boolean {
  const now = Date.now()
  const cutoff = now - 60_000
  const hits = (waitlistIpWindows.get(ip) || []).filter((ts) => ts > cutoff)
  if (hits.length >= 6) {
    waitlistIpWindows.set(ip, hits)
    return false
  }
  hits.push(now)
  waitlistIpWindows.set(ip, hits)
  return true
}

/**
 * Atomic server-side sequential waitlist counter (#1, #2, #3...) using Firebase Admin.
 * Never blocked by client Firestore security rules.
 */
async function claimServerWaitlistNumber(
  email: string,
  role: string,
  track: string
): Promise<string> {
  if (!isFirebaseAdminReady()) return '#1'
  const db = getAdminDb()
  const normalized = email.trim().toLowerCase()
  const emailDocId = normalized.replace(/[^a-z0-9]/g, '_')
  const counterRef = db.doc('waitlist_meta/counter')
  const entryRef = db.doc(`waitlist_entries/${emailDocId}`)

  const num = await db.runTransaction(async (tx) => {
    const existing = await tx.get(entryRef)
    if (existing.exists) {
      const prev = existing.data()?.number
      if (typeof prev === 'number' && prev > 0) return prev
    }

    const counterSnap = await tx.get(counterRef)
    const current =
      counterSnap.exists && typeof counterSnap.data()?.count === 'number'
        ? (counterSnap.data()!.count as number)
        : 0
    const next = current + 1

    tx.set(counterRef, { count: next, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true })
    tx.set(entryRef, {
      email: normalized,
      role,
      track,
      number: next,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    })
    return next
  })

  return `#${num}`
}

/**
 * GET /api/v1/waitlist/count
 * Returns current global waitlist count so the landing page can show the real next pass # in 0ms.
 */
app.get('/api/v1/waitlist/count', async (_req, res) => {
  try {
    if (!isFirebaseAdminReady()) {
      res.json({ count: 0 })
      return
    }
    const snap = await getAdminDb().doc('waitlist_meta/counter').get()
    const count = snap.exists && typeof snap.data()?.count === 'number' ? snap.data()!.count : 0
    res.json({ count })
  } catch {
    res.json({ count: 0 })
  }
})

app.post('/api/v1/waitlist/confirm', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown'
  if (!checkWaitlistIpLimit(ip)) {
    res.status(429).json({ error: 'Too many waitlist requests. Please try again shortly.' })
    return
  }

  const email = String(req.body?.email || '').trim().toLowerCase()
  const role = String(req.body?.role || 'Game Builder').trim()
  const track = String(req.body?.track || 'Unity 6 Physics').trim()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid email is required.' })
    return
  }

  // Always claim the real global sequential pass number (#1, #2, #3...) on the server
  let passNumber = String(req.body?.passNumber || '#1').trim()
  try {
    passNumber = await claimServerWaitlistNumber(email, role, track)
  } catch (err) {
    console.warn('[Waitlist Counter] Firestore transaction failed:', err)
  }

  const apiKey = (process.env.RESEND_API_KEY || '').trim()
  if (!apiKey) {
    res.json({ ok: true, passNumber, emailSent: false, note: 'RESEND_API_KEY not configured' })
    return
  }

  try {
    const resend = new Resend(apiKey)
    const from = (process.env.RESEND_FROM_EMAIL || 'Frictioneer <admin@houdry.live>').trim()
    const eventName = (process.env.RESEND_WAITLIST_EVENT || 'waitlist_joined').trim()

    // 1) Trigger Resend Event (for Resend Automations if enabled on the account)
    let eventTriggered = false
    const resendWithEvents = resend as unknown as {
      events?: {
        send: (payload: {
          event: string
          email: string
          payload?: Record<string, unknown>
        }) => Promise<{ data?: unknown; error?: unknown }>
      }
    }
    if (resendWithEvents.events?.send && eventName) {
      try {
        const evRes = await resendWithEvents.events.send({
          event: eventName,
          email,
          payload: { passNumber, role, track }
        })
        if (!evRes?.error) eventTriggered = true
      } catch (evErr) {
        console.warn('[Resend Event] skipped:', evErr)
      }
    }

    // 2) Send direct confirmation email to the user
    const { data, error } = await resend.emails.send({
      from,
      to: [email],
      subject: `You're on the Frictioneer Waitlist — Pass ${passNumber}`,
      html: `
        <div style="background:#0A0A0B;color:#F2F2F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:40px 24px;">
          <div style="max-width:520px;margin:0 auto;background:#141416;border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:32px;">
            <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#5EEAD4;font-weight:700;">
              FRICTIONEER · WAVE 01 PRIVATE BETA
            </div>
            <h1 style="margin:14px 0 10px;font-size:26px;line-height:1.2;color:#FFFFFF;">
              You're officially on the list.
            </h1>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#A1A1AA;">
              We reserved <strong style="color:#FFFFFF;">Pass ${passNumber}</strong> for
              <strong style="color:#FFFFFF;">${email}</strong>. You'll receive your private desktop
              download link as soon as your wave opens.
            </p>
            <div style="background:#0D0E10;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:16px;font-family:monospace;font-size:13px;color:#D4D4DC;">
              <div>PASS ID: <span style="color:#5EEAD4;">${passNumber}</span></div>
              <div style="margin-top:6px;">TRACK: ${track}</div>
              <div style="margin-top:6px;">STATUS: RESERVED</div>
            </div>
            <p style="margin:24px 0 0;font-size:12px;color:#71717A;">
              No spam. Just one email when your Frictioneer Wave 01 build is ready.
            </p>
          </div>
        </div>
      `
    })

    if (error) {
      console.error('[Resend Email] error:', error)
      res.status(502).json({ error: error.message || 'Resend email failed', eventTriggered })
      return
    }

    res.json({ ok: true, id: data?.id || null, eventTriggered, passNumber })
  } catch (err) {
    console.error('[Resend] unexpected error:', err)
    res.status(500).json({ error: 'Failed to send confirmation email.' })
  }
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

    const provLower = String(provider).toLowerCase()
    const isTinker = provLower === 'tinker'
    const isNvidia = provLower === 'nvidia'
    const apiKey = isTinker
      ? (process.env.HOSTED_TINKER_API_KEY || '').trim()
      : isNvidia
      ? (process.env.NVIDIA_API_KEY || process.env.HOSTED_NVIDIA_API_KEY || '').trim()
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
      : isNvidia
      ? 'https://integrate.api.nvidia.com/v1'
      : 'https://openrouter.ai/api/v1'

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    }
    if (!isTinker && !isNvidia) {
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

/**
 * POST /api/v1/blender/run
 * Authenticated proxy to the private Cloud Headless Blender Worker (e.g. Oracle VM).
 * Automatically used by Frictioneer IDE when a user doesn't have Blender installed locally.
 */
app.post('/api/v1/blender/run', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid!
  const rl = checkRateLimit(uid)
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec))
    res.status(429).json({ ok: false, error: `Rate limit reached. Wait ${rl.retryAfterSec}s.` })
    return
  }

  const workerUrl = (process.env.BLENDER_WORKER_URL || '').trim()
  if (!workerUrl) {
    res.status(503).json({
      ok: false,
      error:
        'Cloud Blender worker is not configured on this backend yet. Click "Install Blender" in the IDE for local headless Blender.'
    })
    return
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (process.env.BLENDER_WORKER_KEY) {
      headers['X-Frictioneer-Worker-Key'] = process.env.BLENDER_WORKER_KEY.trim()
    }

    const upstream = await fetch(workerUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(req.body || {}),
      signal: AbortSignal.timeout(150_000)
    })

    const text = await upstream.text()
    res.status(upstream.status).type('application/json').send(text)
  } catch (err) {
    console.error('[Blender Proxy] failed:', err)
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Cloud Blender worker request failed.'
    })
  }
})

// =========================================================================
// Billing, Razorpay Checkout & Coupon Engine
// =========================================================================
const BUILTIN_COUPONS: Record<string, { percentOff: number; label: string }> = {
  LAUNCH50: { percentOff: 50, label: '50% off launch coupon' },
  FOUNDER20: { percentOff: 20, label: '20% off founder discount' },
  FRICT100: { percentOff: 100, label: '100% off first month' }
}

const PRO_PRICE_INR_PAISE = 84900 // ~ $10/mo in INR paise (sustainable test & live tier)
const PRO_YEARLY_INR_PAISE = 67900 // ~ $8/mo billed yearly in INR paise
const PRO_MONTHLY_HOSTED_TOKENS = 5_000_000
const FREE_MONTHLY_HOSTED_TOKENS = 100_000_000

async function resolveCoupon(rawCode?: string): Promise<{
  valid: boolean
  code: string
  percentOff: number
  label: string
} | null> {
  const code = (rawCode || '').trim().toUpperCase()
  if (!code) return null
  if (isFirebaseAdminReady()) {
    try {
      const snap = await getAdminDb().doc(`coupons/${code}`).get()
      if (snap.exists) {
        const d = snap.data() || {}
        if (d.active !== false && typeof d.percentOff === 'number' && d.percentOff > 0) {
          return {
            valid: true,
            code,
            percentOff: Math.min(100, Math.max(0, d.percentOff)),
            label: String(d.label || `${d.percentOff}% off`)
          }
        }
      }
    } catch {
      // fall through to built-in coupons
    }
  }
  const preset = BUILTIN_COUPONS[code]
  if (preset) return { valid: true, code, ...preset }
  return null
}

app.post('/api/v1/billing/validate-coupon', async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase()
  if (!code) {
    res.status(400).json({ ok: false, error: 'Enter a coupon code.' })
    return
  }
  const coupon = await resolveCoupon(code)
  if (!coupon) {
    res.status(404).json({ ok: false, error: `Coupon "${code}" is invalid or expired.` })
    return
  }
  const finalAmountPaise = Math.round(PRO_PRICE_INR_PAISE * (1 - coupon.percentOff / 100))
  res.json({
    ok: true,
    code: coupon.code,
    percentOff: coupon.percentOff,
    label: coupon.label,
    finalAmountPaise,
    finalPriceUsd: Number((10 * (1 - coupon.percentOff / 100)).toFixed(2))
  })
})

app.post('/api/v1/billing/create-order', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid
  if (!uid) {
    res.status(401).json({ ok: false, error: 'Authentication required.' })
    return
  }
  const billingCycle = req.body?.billingCycle === 'yearly' ? 'yearly' : 'monthly'
  const basePricePaise = billingCycle === 'yearly' ? PRO_YEARLY_INR_PAISE : PRO_PRICE_INR_PAISE
  const coupon = await resolveCoupon(req.body?.couponCode)
  const discountPct = coupon?.percentOff || 0
  const amountPaise = Math.round(basePricePaise * (1 - discountPct / 100))

  // Only a valid 100%-off coupon activates immediately with zero upfront charge.
  // Regular Pro checkouts always go through Razorpay so no account can bypass payment.
  if (amountPaise <= 0 && coupon) {
    const now = Date.now()
    const currentPeriodEndMs = now + 30 * 86_400_000
    if (isFirebaseAdminReady()) {
      await getAdminDb()
        .doc(`users/${uid}/billing/plan`)
        .set(
          {
            plan: 'pro',
            status: 'active',
            trialEndsAtMs: null,
            currentPeriodEndMs,
            cancelAtPeriodEnd: false,
            couponCode: coupon.code,
            monthlyTokenCap: PRO_MONTHLY_HOSTED_TOKENS,
            updatedAtMs: now,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        )
    }
    res.json({
      ok: true,
      bypassedCheckout: true,
      plan: 'pro',
      status: 'active',
      trialEndsAtMs: null,
      currentPeriodEndMs,
      couponCode: coupon.code
    })
    return
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim()
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim()
  if (!keyId || !keySecret) {
    res.status(503).json({
      ok: false,
      error: 'Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the backend yet.'
    })
    return
  }

  try {
    const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')
    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `frc_${uid.slice(0, 8)}_${Date.now()}`,
        notes: {
          uid,
          plan: 'pro',
          coupon: coupon?.code || ''
        }
      })
    })
    const orderData = (await orderRes.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } }
    if (!orderRes.ok || !orderData.id) {
      res.status(502).json({ ok: false, error: orderData.error?.description || 'Failed to create Razorpay order.' })
      return
    }
    res.json({
      ok: true,
      bypassedCheckout: false,
      keyId,
      orderId: orderData.id,
      amount: orderData.amount,
      currency: orderData.currency || 'INR',
      couponCode: coupon?.code || null
    })
  } catch (err) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Razorpay error' })
  }
})

app.post('/api/v1/billing/verify-payment', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim()
  if (!uid || !keySecret) {
    res.status(400).json({ ok: false, error: 'Missing auth or Razorpay secret.' })
    return
  }
  const orderId = String(req.body?.razorpay_order_id || '')
  const paymentId = String(req.body?.razorpay_payment_id || '')
  const signature = String(req.body?.razorpay_signature || '')
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')

  if (!orderId || !paymentId || signature !== expected) {
    res.status(400).json({ ok: false, error: 'Invalid payment signature.' })
    return
  }

  const now = Date.now()
  const currentPeriodEndMs = now + 30 * 86_400_000
  if (isFirebaseAdminReady()) {
    await getAdminDb()
      .doc(`users/${uid}/billing/plan`)
      .set(
        {
          plan: 'pro',
          status: 'active',
          cancelAtPeriodEnd: false,
          currentPeriodEndMs,
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          monthlyTokenCap: PRO_MONTHLY_HOSTED_TOKENS,
          updatedAtMs: now,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
      )
  }
  res.json({ ok: true, plan: 'pro', status: 'active', currentPeriodEndMs })
})

app.post('/api/v1/billing/cancel', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid
  if (!uid || !isFirebaseAdminReady()) {
    res.status(400).json({ ok: false, error: 'Unable to cancel plan right now.' })
    return
  }
  const ref = getAdminDb().doc(`users/${uid}/billing/plan`)
  const snap = await ref.get()
  const existing = snap.data() || {}
  const periodEnd =
    typeof existing.currentPeriodEndMs === 'number' && existing.currentPeriodEndMs > Date.now()
      ? existing.currentPeriodEndMs
      : Date.now()

  await ref.set(
    {
      cancelAtPeriodEnd: true,
      status: 'canceling',
      currentPeriodEndMs: periodEnd,
      monthlyTokenCap:
        existing.plan === 'pro' ? PRO_MONTHLY_HOSTED_TOKENS : FREE_MONTHLY_HOSTED_TOKENS,
      updatedAtMs: Date.now(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    },
    { merge: true }
  )
  res.json({ ok: true, cancelAtPeriodEnd: true, currentPeriodEndMs: periodEnd })
})

// =========================================================================
// Dodo Payments Checkout Session (global cards / Apple Pay / Google Pay)
// =========================================================================
function getDodoClient(): DodoPayments | null {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || '').trim()
  if (!apiKey) return null
  const env =
    (process.env.DODO_PAYMENTS_ENV || 'test_mode').trim() === 'live_mode'
      ? 'live_mode'
      : 'test_mode'
  return new DodoPayments({
    bearerToken: apiKey,
    environment: env
  })
}

app.post('/api/v1/billing/dodo/create-checkout', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  const uid = req.uid
  if (!uid) {
    res.status(401).json({ ok: false, error: 'Authentication required.' })
    return
  }

  const client = getDodoClient()
  if (!client) {
    res.status(503).json({
      ok: false,
      error: 'Dodo Payments (DODO_PAYMENTS_API_KEY) is not configured on the backend yet.'
    })
    return
  }

  const billingCycle = req.body?.billingCycle === 'yearly' ? 'yearly' : 'monthly'
  const productId = (
    billingCycle === 'yearly'
      ? process.env.DODO_PRO_YEARLY_PRODUCT_ID || process.env.DODO_PRO_PRODUCT_ID
      : process.env.DODO_PRO_MONTHLY_PRODUCT_ID || process.env.DODO_PRO_PRODUCT_ID
  )?.trim()

  if (!productId) {
    res.status(503).json({
      ok: false,
      error:
        'Dodo product ID is not configured (set DODO_PRO_MONTHLY_PRODUCT_ID / DODO_PRO_YEARLY_PRODUCT_ID or DODO_PRO_PRODUCT_ID on Render).'
    })
    return
  }

  const coupon = await resolveCoupon(req.body?.couponCode)
  const customerEmail = String(req.body?.email || '').trim() || undefined
  const customerName = String(req.body?.name || '').trim() || undefined
  const returnUrl = String(
    req.body?.returnUrl || 'https://frictioneer.vercel.app/checkout?status=succeeded&provider=dodo'
  ).trim()

  // Only a valid 100%-off coupon activates immediately with zero upfront charge.
  if (coupon && coupon.percentOff >= 100) {
    const now = Date.now()
    const currentPeriodEndMs = now + (billingCycle === 'yearly' ? 365 : 30) * 86_400_000
    if (isFirebaseAdminReady()) {
      await getAdminDb()
        .doc(`users/${uid}/billing/plan`)
        .set(
          {
            plan: 'pro',
            status: 'active',
            provider: 'dodo',
            billingCycle,
            trialEndsAtMs: null,
            currentPeriodEndMs,
            cancelAtPeriodEnd: false,
            couponCode: coupon.code,
            monthlyTokenCap: PRO_MONTHLY_HOSTED_TOKENS,
            updatedAtMs: now,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
          },
          { merge: true }
        )
    }
    res.json({
      ok: true,
      bypassedCheckout: true,
      plan: 'pro',
      status: 'active',
      currentPeriodEndMs,
      couponCode: coupon.code
    })
    return
  }

  try {
    const session = await client.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: customerEmail ? { email: customerEmail, name: customerName } : undefined,
      return_url: returnUrl,
      metadata: {
        uid,
        plan: 'pro',
        billingCycle,
        couponCode: coupon?.code || ''
      }
    })
    if (!session.checkout_url) {
      res.status(502).json({ ok: false, error: 'Dodo Payments did not return a checkout URL.' })
      return
    }
    res.json({
      ok: true,
      sessionId: session.session_id,
      checkoutUrl: session.checkout_url
    })
  } catch (err) {
    console.error('[Dodo Checkout] failed:', err)
    res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to create Dodo Payments checkout session.'
    })
  }
})

app.listen(PORT, () => {
  console.log(`[frictioneer-backend] listening on port ${PORT}`)
})
