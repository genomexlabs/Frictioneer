import { app, BrowserWindow, shell } from 'electron'
import { autoUpdater } from 'electron-updater'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'up-to-date'
  | 'error'

export interface UpdateStatusPayload {
  phase: UpdatePhase
  currentVersion: string
  latestVersion?: string
  releaseNotes?: string
  downloadUrl?: string
  percent?: number
  error?: string
}

export class AppUpdaterManager {
  private mainWindow: BrowserWindow | null = null
  private initialized = false
  private currentStatus: UpdateStatusPayload = {
    phase: 'idle',
    currentVersion: app.getVersion()
  }

  init(win: BrowserWindow): void {
    this.mainWindow = win
    if (this.initialized) return
    this.initialized = true

    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    const customFeed = (process.env.FRICTIONEER_UPDATE_URL || '').trim()
    if (customFeed) {
      try {
        autoUpdater.setFeedURL({ provider: 'generic', url: customFeed })
      } catch {
        // ignore invalid override
      }
    }

    autoUpdater.on('checking-for-update', () => {
      this.emit({ phase: 'checking', currentVersion: app.getVersion() })
    })

    autoUpdater.on('update-available', (info) => {
      this.emit({
        phase: 'available',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined
      })
    })

    autoUpdater.on('download-progress', (progress) => {
      this.emit({
        ...this.currentStatus,
        phase: 'downloading',
        currentVersion: app.getVersion(),
        percent: Math.round(progress.percent || 0)
      })
    })

    autoUpdater.on('update-downloaded', (info) => {
      this.emit({
        phase: 'downloaded',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        percent: 100
      })
    })

    autoUpdater.on('update-not-available', () => {
      this.emit({ phase: 'up-to-date', currentVersion: app.getVersion() })
    })

    autoUpdater.on('error', (err) => {
      this.emit({
        phase: 'error',
        currentVersion: app.getVersion(),
        error: err instanceof Error ? err.message : String(err)
      })
    })

    // Check automatically on startup + every 30 minutes when packaged
    if (app.isPackaged) {
      setTimeout(() => {
        autoUpdater.checkForUpdates().catch(() => {})
      }, 6_000)

      setInterval(() => {
        autoUpdater.checkForUpdates().catch(() => {})
      }, 30 * 60_000).unref()
    }
  }

  private emit(payload: UpdateStatusPayload): void {
    this.currentStatus = payload
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('updater:status', payload)
    }
  }

  getStatus(): UpdateStatusPayload {
    return this.currentStatus
  }

  getVersion(): string {
    return app.getVersion()
  }

  async checkForUpdates(feedUrlOverride?: string): Promise<UpdateStatusPayload> {
    if (!app.isPackaged) {
      // In dev mode, electron-updater cannot self-replace; return current version cleanly
      this.emit({ phase: 'up-to-date', currentVersion: app.getVersion() })
      return this.currentStatus
    }
    try {
      if (feedUrlOverride && /^https?:\/\//i.test(feedUrlOverride)) {
        autoUpdater.setFeedURL({ provider: 'generic', url: feedUrlOverride })
      }
      await autoUpdater.checkForUpdates()
    } catch (err) {
      this.emit({
        phase: 'error',
        currentVersion: app.getVersion(),
        error: err instanceof Error ? err.message : String(err)
      })
    }
    return this.currentStatus
  }

  installNow(fallbackDownloadUrl?: string): void {
    if (app.isPackaged && this.currentStatus.phase === 'downloaded') {
      autoUpdater.quitAndInstall(false, true)
      return
    }
    if (fallbackDownloadUrl && /^https?:\/\//i.test(fallbackDownloadUrl)) {
      shell.openExternal(fallbackDownloadUrl).catch(() => {})
    }
  }
}
