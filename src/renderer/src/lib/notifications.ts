import doneWav from '../assets/sounds/done.wav'
import errorWav from '../assets/sounds/error.wav'

export interface AppSettingsPrefs {
  // Notifications & Sounds
  notificationsEnabled: boolean
  soundsEnabled: boolean
  soundVolume: number // 0 - 100
  // General / Application (NO remote access!)
  preventSleep: boolean
  keepInTray: boolean
  // Appearance
  conversationSteps: 'default' | 'verbose'
  contrast: 'default' | 'strong'
  fontFamily: string
  fontSize: number // px
  seasonalTouches: boolean
  customBg: string
  customFg: string
  customAccent: string
}

const PREFS_KEY = 'frictioneer_app_prefs_v1'

export const DEFAULT_APP_PREFS: AppSettingsPrefs = {
  notificationsEnabled: true,
  soundsEnabled: true,
  soundVolume: 100,
  preventSleep: false,
  keepInTray: false,
  conversationSteps: 'default',
  contrast: 'default',
  fontFamily: 'Inter',
  fontSize: 14,
  seasonalTouches: false,
  customBg: '#070708',
  customFg: '#FFFFFF',
  customAccent: '#2F71E3'
}

export function loadAppPrefs(): AppSettingsPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return { ...DEFAULT_APP_PREFS }
    const parsed = JSON.parse(raw) as Partial<AppSettingsPrefs>
    return { ...DEFAULT_APP_PREFS, ...parsed }
  } catch {
    return { ...DEFAULT_APP_PREFS }
  }
}

export function saveAppPrefs(patch: Partial<AppSettingsPrefs>): AppSettingsPrefs {
  const next = { ...loadAppPrefs(), ...patch }
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
  return next
}

export function playAgentSound(kind: 'done' | 'error' | 'stopped', volumePct?: number): void {
  try {
    const prefs = loadAppPrefs()
    const vol = Math.max(0, Math.min(100, volumePct ?? prefs.soundVolume)) / 100
    if (vol <= 0) return

    const src = kind === 'done' ? doneWav : errorWav
    const audio = new Audio(src)
    audio.volume = vol
    audio.play().catch(() => {})
  } catch {
    // ignore audio playback errors
  }
}

export function notifyAgentEvent(
  title: string,
  body: string,
  kind: 'done' | 'error' | 'stopped'
): void {
  const prefs = loadAppPrefs()
  if (prefs.soundsEnabled) {
    playAgentSound(kind, prefs.soundVolume)
  }
  if (!prefs.notificationsEnabled) return
  try {
    if (window.Frictioneer?.notify) {
      window.Frictioneer.notify(title, body).catch(() => {})
      return
    }
    if (!('Notification' in window)) return
    if (Notification.permission === 'granted') {
      new Notification(title, { body, silent: true })
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission()
        .then((perm) => {
          if (perm === 'granted') {
            new Notification(title, { body, silent: true })
          }
        })
        .catch(() => {})
    }
  } catch {
    // ignore notification errors
  }
}

export function applyAppearancePrefs(prefs: AppSettingsPrefs): void {
  const root = document.documentElement
  root.style.setProperty('--app-font-size', `${prefs.fontSize}px`)
  root.style.fontFamily =
    prefs.fontFamily === 'JetBrains Mono'
      ? "'JetBrains Mono', ui-monospace, monospace"
      : prefs.fontFamily === 'System UI'
      ? 'system-ui, -apple-system, sans-serif'
      : `'${prefs.fontFamily}', system-ui, sans-serif`
  root.dataset.contrast = prefs.contrast
}
