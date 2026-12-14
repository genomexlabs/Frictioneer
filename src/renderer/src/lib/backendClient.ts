import { auth } from './firebase'

const STORAGE_BACKEND_URL_KEY = 'frictioneer_backend_url'

export interface CloudCredentialsPayload {
  tinkerApiKey?: string
  tinkerBaseUrl?: string
  openRouterApiKey?: string
  tripoApiKey?: string
  meshyApiKey?: string
  defaultProjectsRoot?: string
}

export function getBackendUrl(): string {
  const fromStorage = (localStorage.getItem(STORAGE_BACKEND_URL_KEY) || '').trim()
  const fromEnv = (import.meta.env.VITE_BACKEND_URL || '').trim()
  const raw = fromStorage || fromEnv
  return raw ? raw.replace(/\/+$/, '') : ''
}

export function setBackendUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '')
  if (clean) {
    localStorage.setItem(STORAGE_BACKEND_URL_KEY, clean)
  } else {
    localStorage.removeItem(STORAGE_BACKEND_URL_KEY)
  }
}

async function getAuthHeader(): Promise<Record<string, string> | null> {
  const user = auth.currentUser
  if (!user) return null
  try {
    const token = await user.getIdToken()
    return { Authorization: `Bearer ${token}` }
  } catch {
    return null
  }
}

export async function fetchCloudCredentials(): Promise<CloudCredentialsPayload | null> {
  const baseUrl = getBackendUrl()
  if (!baseUrl) return null

  const authHeader = await getAuthHeader()
  if (!authHeader) return null

  try {
    const res = await fetch(`${baseUrl}/api/v1/credentials`, {
      method: 'GET',
      headers: {
        ...authHeader,
        Accept: 'application/json'
      }
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      ok?: boolean
      hasCredentials?: boolean
      credentials?: CloudCredentialsPayload
    }
    if (!data.ok || !data.hasCredentials || !data.credentials) return null
    return data.credentials
  } catch (err) {
    console.warn('[Backend] fetchCloudCredentials failed (offline fallback active):', err)
    return null
  }
}

export async function saveCloudCredentials(
  credentials: CloudCredentialsPayload
): Promise<{ synced: boolean; error?: string }> {
  const baseUrl = getBackendUrl()
  if (!baseUrl) return { synced: false }

  const authHeader = await getAuthHeader()
  if (!authHeader) return { synced: false, error: 'Not signed in with Firebase' }

  try {
    const res = await fetch(`${baseUrl}/api/v1/credentials`, {
      method: 'PUT',
      headers: {
        ...authHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ credentials })
    })
    if (!res.ok) {
      const txt = await res.text()
      return { synced: false, error: txt || `HTTP ${res.status}` }
    }
    return { synced: true }
  } catch (err) {
    return { synced: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function checkBackendHealth(urlOverride?: string): Promise<{
  ok: boolean
  vaultReady?: boolean
  firebaseAdminReady?: boolean
}> {
  const baseUrl = (urlOverride ?? getBackendUrl()).trim().replace(/\/+$/, '')
  if (!baseUrl) return { ok: false }
  try {
    const res = await fetch(`${baseUrl}/health`)
    if (!res.ok) return { ok: false }
    return (await res.json()) as {
      ok: boolean
      vaultReady?: boolean
      firebaseAdminReady?: boolean
    }
  } catch {
    return { ok: false }
  }
}
