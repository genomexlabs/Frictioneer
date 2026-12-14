import { claimSequentialWaitlistNumber } from './waitlistCounter'

const QUEUE_KEY = 'frictioneer_waitlist_pending_queue_v1'
const LOCAL_SEQ_KEY = 'frictioneer_waitlist_local_seq'
const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || 'https://frictioneer-backend.onrender.com'
).replace(/\/+$/, '')

export interface QueuedWaitlistItem {
  id: string
  email: string
  role: string
  track: string
  ticket?: string
  attempts: number
  createdAt: number
}

function readQueue(): QueuedWaitlistItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeQueue(items: QueuedWaitlistItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items))
  } catch {
    // ignore storage quota errors
  }
}

export function getOptimisticPassTicket(): string {
  try {
    const prev = Number(localStorage.getItem(LOCAL_SEQ_KEY) || '0')
    const next = (Number.isFinite(prev) ? prev : 0) + 1
    return `#${next}`
  } catch {
    return '#1'
  }
}

let flushing = false
let retryTimer: ReturnType<typeof setTimeout> | null = null

export async function flushWaitlistQueue(
  formId: string,
  onTicketResolved?: (email: string, ticket: string) => void
): Promise<void> {
  if (flushing) return
  const queue = readQueue()
  if (queue.length === 0) return

  flushing = true
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }

  const remaining: QueuedWaitlistItem[] = []

  for (const item of queue) {
    try {
      const ticket =
        item.ticket ||
        (await claimSequentialWaitlistNumber(item.email, item.role, item.track))
      item.ticket = ticket
      onTicketResolved?.(item.email, ticket)

      if (formId) {
        const res = await fetch(`https://submit-form.com/${encodeURIComponent(formId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            email: item.email,
            role: item.role,
            track: item.track,
            passNumber: ticket,
            source: 'frictioneer-landing'
          }),
          keepalive: true
        })

        if (!res.ok) {
          throw new Error(`Formspark HTTP ${res.status}`)
        }
      }

      // Trigger automated Resend confirmation email via Render backend (best-effort)
      fetch(`${BACKEND_URL}/api/v1/waitlist/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: item.email,
          passNumber: ticket,
          role: item.role,
          track: item.track
        }),
        keepalive: true
      }).catch(() => {
        // non-blocking
      })
      // Delivered cleanly — drop from queue!
    } catch (err) {
      console.warn('[WaitlistQueue] Delivery deferred, keeping in retry queue:', err)
      if (item.attempts < 8) {
        remaining.push({ ...item, attempts: item.attempts + 1 })
      }
    }
  }

  writeQueue(remaining)
  flushing = false

  if (remaining.length > 0) {
    const maxAttempts = Math.max(...remaining.map((r) => r.attempts))
    const delayMs = Math.min(60_000, 4_000 * Math.pow(2, Math.min(4, maxAttempts - 1)))
    retryTimer = setTimeout(() => {
      flushWaitlistQueue(formId, onTicketResolved)
    }, delayMs)
  }
}

export function enqueueWaitlistSubmission(
  payload: { email: string; role: string; track: string },
  formId: string,
  onTicketResolved?: (email: string, ticket: string) => void
): void {
  const queue = readQueue()
  const alreadyQueued = queue.some(
    (q) => q.email.toLowerCase() === payload.email.toLowerCase()
  )
  if (!alreadyQueued) {
    queue.push({
      id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      email: payload.email,
      role: payload.role,
      track: payload.track,
      attempts: 0,
      createdAt: Date.now()
    })
    writeQueue(queue)
  }

  // Fire-and-forget background flush (never blocks UI)
  void flushWaitlistQueue(formId, onTicketResolved)
}
