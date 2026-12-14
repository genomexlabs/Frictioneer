import { auth } from './firebase'

// Production Render backend URL (override via VITE_BACKEND_URL in .env if needed)
const DEFAULT_PRODUCTION_BACKEND_URL = 'https://frictioneer-backend.onrender.com'

export function getBackendUrl(): string {
  const fromEnv = (import.meta.env.VITE_BACKEND_URL || '').trim()
  return (fromEnv || DEFAULT_PRODUCTION_BACKEND_URL).replace(/\/+$/, '')
}

export async function getFreshFirebaseIdToken(): Promise<string | null> {
  const user = auth.currentUser
  if (!user) return null
  try {
    return await user.getIdToken()
  } catch {
    return null
  }
}

export async function fetchAccountStatus(): Promise<{
  ok: boolean
  plan?: string
  usage?: { totalRequests: number; totalTokens: number }
} | null> {
  const token = await getFreshFirebaseIdToken()
  if (!token) return null
  try {
    const res = await fetch(`${getBackendUrl()}/api/v1/me`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!res.ok) return null
    return (await res.json()) as {
      ok: boolean
      plan?: string
      usage?: { totalRequests: number; totalTokens: number }
    }
  } catch {
    return null
  }
}

export async function checkBackendHealth(): Promise<{
  ok: boolean
  firebaseAdminReady?: boolean
  hostedTinker?: boolean
  hostedOpenRouter?: boolean
}> {
  try {
    const res = await fetch(`${getBackendUrl()}/health`)
    if (!res.ok) return { ok: false }
    return (await res.json()) as {
      ok: boolean
      firebaseAdminReady?: boolean
      hostedTinker?: boolean
      hostedOpenRouter?: boolean
    }
  } catch {
    return { ok: false }
  }
}
