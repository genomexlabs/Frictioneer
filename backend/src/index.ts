import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import admin from 'firebase-admin'
import {
  decryptJSON,
  encryptJSON,
  isMasterKeyConfigured,
  type EncryptedBlob
} from './crypto'
import {
  getAdminDb,
  isFirebaseAdminReady,
  requireFirebaseAuth,
  type AuthedRequest
} from './firebaseAdmin'

export interface StoredCredentials {
  tinkerApiKey?: string
  tinkerBaseUrl?: string
  openRouterApiKey?: string
  tripoApiKey?: string
  meshyApiKey?: string
  defaultProjectsRoot?: string
}

const app = express()
const PORT = Number(process.env.PORT || 10000)

app.use(helmet())
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGINS === '*' || !process.env.ALLOWED_ORIGINS
      ? true
      : process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()),
    credentials: true
  })
)
app.use(express.json({ limit: '4mb' }))

/**
 * Health check endpoint for Render 24/7 monitoring
 */
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'frictioneer-backend',
    uptimeSec: Math.round(process.uptime()),
    firebaseAdminReady: isFirebaseAdminReady(),
    vaultReady: isMasterKeyConfigured(),
    hostedTinker: Boolean(process.env.HOSTED_TINKER_API_KEY),
    hostedOpenRouter: Boolean(process.env.HOSTED_OPENROUTER_API_KEY)
  })
})

/**
 * GET /api/v1/credentials
 * Returns the authenticated user's decrypted credentials from their private Firestore vault.
 */
app.get('/api/v1/credentials', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  try {
    if (!isMasterKeyConfigured()) {
      res.status(503).json({ error: 'Server CREDENTIAL_MASTER_KEY is not configured.' })
      return
    }
    const db = getAdminDb()
    const snap = await db.doc(`users/${req.uid}/private/credentials`).get()
    if (!snap.exists) {
      res.json({ ok: true, hasCredentials: false, credentials: {} })
      return
    }

    const data = snap.data() as { vault?: EncryptedBlob; updatedAtMs?: number } | undefined
    if (!data?.vault) {
      res.json({ ok: true, hasCredentials: false, credentials: {} })
      return
    }

    const credentials = decryptJSON<StoredCredentials>(data.vault)
    res.json({
      ok: true,
      hasCredentials: true,
      updatedAtMs: data.updatedAtMs || null,
      credentials
    })
  } catch (err) {
    console.error('[Vault GET] failed:', err)
    res.status(500).json({ error: 'Failed to load encrypted credentials.' })
  }
})

/**
 * PUT /api/v1/credentials
 * Encrypts the user's credentials with AES-256-GCM and stores only ciphertext in Firestore.
 */
app.put('/api/v1/credentials', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  try {
    if (!isMasterKeyConfigured()) {
      res.status(503).json({ error: 'Server CREDENTIAL_MASTER_KEY is not configured.' })
      return
    }
    const body = (req.body?.credentials || req.body || {}) as StoredCredentials
    const clean: StoredCredentials = {
      tinkerApiKey: typeof body.tinkerApiKey === 'string' ? body.tinkerApiKey.trim() : '',
      tinkerBaseUrl: typeof body.tinkerBaseUrl === 'string' ? body.tinkerBaseUrl.trim() : '',
      openRouterApiKey:
        typeof body.openRouterApiKey === 'string' ? body.openRouterApiKey.trim() : '',
      tripoApiKey: typeof body.tripoApiKey === 'string' ? body.tripoApiKey.trim() : '',
      meshyApiKey: typeof body.meshyApiKey === 'string' ? body.meshyApiKey.trim() : '',
      defaultProjectsRoot:
        typeof body.defaultProjectsRoot === 'string' ? body.defaultProjectsRoot.trim() : ''
    }

    const vault = encryptJSON(clean as Record<string, unknown>)
    const db = getAdminDb()
    const updatedAtMs = Date.now()
    await db.doc(`users/${req.uid}/private/credentials`).set(
      {
        vault,
        updatedAtMs,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      },
      { merge: true }
    )

    res.json({ ok: true, updatedAtMs })
  } catch (err) {
    console.error('[Vault PUT] failed:', err)
    res.status(500).json({ error: 'Failed to save encrypted credentials.' })
  }
})

/**
 * DELETE /api/v1/credentials
 * Permanently removes the user's encrypted credential vault from Firestore.
 */
app.delete('/api/v1/credentials', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  try {
    const db = getAdminDb()
    await db.doc(`users/${req.uid}/private/credentials`).delete()
    res.json({ ok: true })
  } catch (err) {
    console.error('[Vault DELETE] failed:', err)
    res.status(500).json({ error: 'Failed to delete credential vault.' })
  }
})

/**
 * POST /api/v1/llm/chat
 * Authenticated LLM proxy (supports both JSON and SSE streaming).
 * Resolves the user's decrypted vault key first, falling back to hosted server keys if configured.
 */
app.post('/api/v1/llm/chat', requireFirebaseAuth, async (req: AuthedRequest, res) => {
  try {
    const {
      provider = 'OpenRouter',
      modelId,
      messages,
      tools,
      tool_choice,
      max_tokens = 16384,
      reasoning,
      stream = false
    } = req.body || {}

    if (!modelId || !Array.isArray(messages)) {
      res.status(400).json({ error: 'modelId and messages[] are required.' })
      return
    }

    // Load user's decrypted keys if available
    let userCreds: StoredCredentials = {}
    if (isMasterKeyConfigured()) {
      try {
        const snap = await getAdminDb().doc(`users/${req.uid}/private/credentials`).get()
        const vault = (snap.data() as { vault?: EncryptedBlob } | undefined)?.vault
        if (vault) userCreds = decryptJSON<StoredCredentials>(vault)
      } catch {
        // fallback to hosted keys if vault read fails
      }
    }

    const isTinker = String(provider).toLowerCase() === 'tinker'
    const apiKey = isTinker
      ? userCreds.tinkerApiKey || process.env.HOSTED_TINKER_API_KEY || ''
      : userCreds.openRouterApiKey || process.env.HOSTED_OPENROUTER_API_KEY || ''

    if (!apiKey) {
      res.status(400).json({
        error: `No ${provider} API key found in your vault or hosted server environment.`
      })
      return
    }

    const baseUrl = isTinker
      ? (userCreds.tinkerBaseUrl || 'https://api.tinker.ai/v1').replace(/\/+$/, '')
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
      max_tokens,
      stream: Boolean(stream)
    }
    if (tools) upstreamPayload.tools = tools
    if (tool_choice) upstreamPayload.tool_choice = tool_choice
    if (reasoning) upstreamPayload.reasoning = reasoning

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(upstreamPayload)
    })

    if (!upstream.ok) {
      const errText = await upstream.text()
      res.status(upstream.status).json({ error: errText })
      return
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

    const data = await upstream.json()
    res.json(data)
  } catch (err) {
    console.error('[LLM Proxy] failed:', err)
    res.status(500).json({ error: 'Upstream LLM request failed.' })
  }
})

app.listen(PORT, () => {
  console.log(`[frictioneer-backend] listening on port ${PORT}`)
})
