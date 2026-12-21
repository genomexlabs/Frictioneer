import { app, shell, BrowserWindow, ipcMain, dialog, Notification } from 'electron'
import { join, resolve } from 'path'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'

// Load .env into Electron main process.env (Vite only exposes VITE_* to renderer)
function loadDotEnvIntoProcess(): void {
  const candidates = [join(process.cwd(), '.env'), join(app.getAppPath(), '.env')]
  for (const envPath of candidates) {
    if (!existsSync(envPath)) continue
    try {
      const raw = readFileSync(envPath, 'utf-8')
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const eqIdx = trimmed.indexOf('=')
        if (eqIdx <= 0) continue
        const key = trimmed.slice(0, eqIdx).trim()
        let val = trimmed.slice(eqIdx + 1).trim()
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1)
        }
        if (key && val && !process.env[key]) {
          process.env[key] = val
        }
      }
    } catch {
      // ignore unreadable .env
    }
  }
}
loadDotEnvIntoProcess()
import { MCPBridgeManager } from './mcpHost'
import { CredentialsStore, FrictioneerCredentials } from './credentials'
import { abortAgentRun, runAgentChat, steerAgentRun, ChatTurnInput } from './llmClient'
import { TerminalManager } from './terminalManager'
import {
  detectUnityEditor,
  installFrictioneerUnityBridge,
  launchUnityEditor
} from './unityBridge'
import { SystemBrowserAuthBridge } from './authBridge'
import { AppUpdaterManager } from './updater'
import { detectBlenderExecutable, installBlenderViaWinget } from './blenderBridge'
import { downloadPolyHavenModel, searchFree3DAssets } from './assetProviders'
import {
  getScultaStatus,
  scultaEval,
  scultaExport,
  scultaInspect,
  scultaTx
} from './scultaBridge'

const mcpBridge = new MCPBridgeManager()
const terminalManager = new TerminalManager()
const authBridge = new SystemBrowserAuthBridge()
const updaterManager = new AppUpdaterManager()

function createWindow(): BrowserWindow {
  const iconPath = join(app.getAppPath(), 'resources/logo.png')
  const mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    frame: false,
    icon: existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0A0A0B',
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('window:maximized', true)
  })

  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('window:maximized', false)
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    const allowedAuthOrigins = [
      'traceguard-ea3cb.firebaseapp.com',
      'accounts.google.com',
      'github.com',
      'api.github.com'
    ]
    if (allowedAuthOrigins.some((host) => details.url.includes(host))) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          backgroundColor: '#0A0A0B'
        }
      }
    }
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('Frictioneer')
  app.setName('Frictioneer')
  const credsStore = new CredentialsStore()

  // Native OS notifications with Frictioneer name & logo (no D:\ path header)
  ipcMain.handle('app:notify', (_, payload: { title?: string; body?: string }) => {
    try {
      if (!Notification.isSupported()) return false
      const iconPath = join(app.getAppPath(), 'resources/logo.png')
      const n = new Notification({
        title: payload?.title || 'Frictioneer',
        body: payload?.body || '',
        icon: existsSync(iconPath) ? iconPath : undefined,
        silent: true
      })
      n.show()
      return true
    } catch {
      return false
    }
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const mainWindow = createWindow()
  updaterManager.init(mainWindow)

  // Auto-Updater IPC
  ipcMain.handle('updater:getVersion', () => updaterManager.getVersion())
  ipcMain.handle('updater:getStatus', () => updaterManager.getStatus())
  ipcMain.handle('updater:check', (_, feedUrl?: string) => updaterManager.checkForUpdates(feedUrl))
  ipcMain.handle('updater:install', (_, fallbackUrl?: string) => updaterManager.installNow(fallbackUrl))

  // Blender Headless Pipeline & Free CC0 3D Asset IPC
  ipcMain.handle('blender:detect', () => detectBlenderExecutable())
  ipcMain.handle('blender:install', async () => {
    return installBlenderViaWinget((status) => {
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.send('blender:installProgress', status)
      }
    })
  })
  ipcMain.handle('assets:searchFree', (_, query: string, kind: 'model' | 'texture' | 'hdri' = 'model') =>
    searchFree3DAssets(query, kind, 24)
  )
  ipcMain.handle(
    'assets:downloadModel',
    async (_, assetId: string, customFolder?: string, askFolder = false) => {
      let targetDir = customFolder && existsSync(customFolder) ? customFolder : ''
      if (askFolder || !targetDir) {
        const picked = await dialog.showOpenDialog(mainWindow, {
          title: 'Select folder to download 3D asset',
          defaultPath: targetDir || credsStore.ensureProjectsRoot(),
          properties: ['openDirectory', 'createDirectory']
        })
        if (picked.canceled || picked.filePaths.length === 0) {
          return { ok: false, cancelled: true }
        }
        targetDir = picked.filePaths[0]
      }
      return downloadPolyHavenModel(targetDir, assetId, true)
    }
  )

  // Window control IPC
  ipcMain.handle('window:minimize', () => mainWindow.minimize())
  ipcMain.handle('window:maximize', () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
      return false
    } else {
      mainWindow.maximize()
      return true
    }
  })
  ipcMain.handle('window:close', () => mainWindow.close())
  ipcMain.handle('window:isMaximized', () => mainWindow.isMaximized())

  // Project folder picker & file dialogs
  ipcMain.handle('project:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select or Create Project Folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return mcpBridge.inspectGameProject(result.filePaths[0])
  })

  ipcMain.handle('project:selectRootFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Default Root Folder for New Frictioneer Game Projects',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const updated = credsStore.update({ defaultProjectsRoot: result.filePaths[0] })
    return updated.defaultProjectsRoot
  })

  ipcMain.handle('project:selectReferenceImage', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Concept Art / Reference Image for Image-to-3D',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle(
    'project:selectAttachments',
    async (_, kind: 'image' | '3d' | 'code' | 'audio' | 'any' = 'any') => {
      const filterMap: Record<string, Electron.FileFilter[]> = {
        image: [{ name: 'Images & Concept Art', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
        '3d': [{ name: '3D Models & Blender Scenes', extensions: ['glb', 'gltf', 'fbx', 'obj', 'blend', 'stl'] }],
        code: [{ name: 'Scripts, Shaders & Docs', extensions: ['cs', 'py', 'shader', 'hlsl', 'json', 'md', 'txt', 'yaml', 'yml', 'ts', 'js'] }],
        audio: [{ name: 'Audio & SFX', extensions: ['wav', 'mp3', 'ogg', 'flac'] }],
        any: [{ name: 'All Supported Files', extensions: ['png', 'jpg', 'jpeg', 'webp', 'glb', 'gltf', 'fbx', 'obj', 'blend', 'cs', 'py', 'shader', 'hlsl', 'json', 'md', 'txt', 'wav', 'mp3', 'ogg', 'pdf'] }]
      }
      const titleMap: Record<string, string> = {
        image: 'Attach Image / Concept Art',
        '3d': 'Attach 3D Model or Blender Scene',
        code: 'Attach Script, Shader, or Document',
        audio: 'Attach Audio / SFX File',
        any: 'Attach Files or Assets'
      }
      const result = await dialog.showOpenDialog(mainWindow, {
        title: titleMap[kind] || 'Attach Files',
        properties: ['openFile', 'multiSelections'],
        filters: filterMap[kind] || filterMap.any
      })
      if (result.canceled || result.filePaths.length === 0) return []

      return result.filePaths.map((fullPath) => {
        const name = fullPath.split(/[\\/]/).pop() || fullPath
        const ext = (name.includes('.') ? name.split('.').pop() || '' : '').toLowerCase()
        let sizeKB = 0
        try {
          sizeKB = Math.max(1, Math.round(statSync(fullPath).size / 1024))
        } catch {
          // ignore
        }

        let category: 'image' | '3d-model' | 'blend-scene' | 'code' | 'audio' | 'file' = 'file'
        if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext)) category = 'image'
        else if (ext === 'blend') category = 'blend-scene'
        else if (['glb', 'gltf', 'fbx', 'obj', 'stl'].includes(ext)) category = '3d-model'
        else if (['cs', 'py', 'shader', 'hlsl', 'json', 'md', 'txt', 'yaml', 'yml', 'ts', 'js'].includes(ext))
          category = 'code'
        else if (['wav', 'mp3', 'ogg', 'flac'].includes(ext)) category = 'audio'

        let textPreview: string | undefined
        if (category === 'code' && sizeKB <= 64) {
          try {
            textPreview = readFileSync(fullPath, 'utf-8').slice(0, 8000)
          } catch {
            // ignore
          }
        }

        let imageDataUrl: string | undefined
        if (category === 'image' && sizeKB <= 4096) {
          try {
            const mime =
              ext === 'jpg' || ext === 'jpeg'
                ? 'image/jpeg'
                : ext === 'webp'
                ? 'image/webp'
                : ext === 'bmp'
                ? 'image/bmp'
                : 'image/png'
            imageDataUrl = `data:${mime};base64,${readFileSync(fullPath).toString('base64')}`
          } catch {
            // ignore
          }
        }

        return { name, fullPath, ext, category, sizeKB, textPreview, imageDataUrl }
      })
    }
  )

  ipcMain.handle('project:openInExplorer', async (_, folderPath: string) => {
    if (folderPath && existsSync(folderPath)) {
      await shell.openPath(folderPath)
    } else {
      await shell.openPath(credsStore.ensureProjectsRoot())
    }
  })

  ipcMain.handle('project:listFiles', async (_, targetRoot?: string) => {
    const root = targetRoot && existsSync(targetRoot) ? targetRoot : credsStore.ensureProjectsRoot()
    const out: string[] = []
    const ignore = new Set(['node_modules', '.git', 'Library', 'Temp', 'Obj', 'Logs', '.frictioneer_refs'])
    const walk = (dir: string, relBase: string, depth: number) => {
      if (depth > 3 || out.length >= 40) return
      try {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (out.length >= 40) break
          if (ignore.has(entry.name)) continue
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name
          if (entry.isDirectory()) {
            walk(join(dir, entry.name), rel, depth + 1)
          } else {
            out.push(rel)
          }
        }
      } catch {
        // ignore
      }
    }
    walk(root, '', 0)
    return out
  })

  ipcMain.handle('project:saveFile', async (_, targetRoot: string, relativePath: string, content: string) => {
    const root = targetRoot || credsStore.ensureProjectsRoot()
    const full = resolve(root, relativePath)
    if (!full.toLowerCase().startsWith(resolve(root).toLowerCase())) {
      throw new Error('Path escapes active project folder.')
    }
    const dir = join(full, '..')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(full, content, 'utf-8')
    return { fullPath: full }
  })

  ipcMain.handle('project:readProjectFile', async (_, targetRoot: string, relativePath: string) => {
    const root = targetRoot && existsSync(targetRoot) ? targetRoot : credsStore.ensureProjectsRoot()
    const full = resolve(root, relativePath)
    if (!full.toLowerCase().startsWith(resolve(root).toLowerCase()) || !existsSync(full)) {
      return { ok: false }
    }
    try {
      return { ok: true, fullPath: full, content: readFileSync(full, 'utf-8') }
    } catch {
      return { ok: false }
    }
  })

  // Credentials IPC
  ipcMain.handle('creds:get', () => ({
    credentials: credsStore.getAll(),
    filePath: credsStore.getFilePath()
  }))

  ipcMain.handle('creds:save', (_, patch: Partial<FrictioneerCredentials>) => {
    return credsStore.update(patch)
  })

  const pendingPermissionResolvers = new Map<
    string,
    (decision: 'allow-once' | 'allow-always' | 'deny') => void
  >()

  ipcMain.handle(
    'agent:permissionReply',
    (_, requestId: string, decision: 'allow-once' | 'allow-always' | 'deny') => {
      const fn = pendingPermissionResolvers.get(requestId)
      if (fn) {
        pendingPermissionResolvers.delete(requestId)
        fn(decision)
        return true
      }
      return false
    }
  )

  // Real Multi-Turn Autonomous Agent IPC (RAG + Tools + C# Verifier + Live Stream)
  ipcMain.handle('agent:chat', async (_, input: ChatTurnInput) => {
    return runAgentChat(
      credsStore,
      input,
      (ev) => {
        if (!mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agent:event', ev)
        }
      },
      async (req) => {
        if (mainWindow.isDestroyed()) return 'deny'
        return new Promise<'allow-once' | 'allow-always' | 'deny'>((resolveDecision) => {
          const timer = setTimeout(() => {
            pendingPermissionResolvers.delete(req.requestId)
            resolveDecision('deny')
          }, 120_000)
          pendingPermissionResolvers.set(req.requestId, (decision) => {
            clearTimeout(timer)
            resolveDecision(decision)
          })
          mainWindow.webContents.send('agent:permissionPrompt', req)
        })
      }
    )
  })

  ipcMain.handle('agent:abort', (_, runId?: string) => {
    return abortAgentRun(runId)
  })

  ipcMain.handle('agent:steer', (_, runId: string | undefined, message: string, author?: string) => {
    return steerAgentRun(runId, message, author)
  })

  // Real Integrated Terminal IPC
  ipcMain.handle('terminal:run', (_, command: string, cwd?: string) => {
    const resolvedCwd = cwd && existsSync(cwd) ? cwd : credsStore.ensureProjectsRoot()
    return terminalManager.runCommand(mainWindow, command, resolvedCwd)
  })

  ipcMain.handle('terminal:kill', () => {
    terminalManager.killActive()
  })

  // Unity Bridge & MCP IPC
  ipcMain.handle('mcp:getStatus', async () => mcpBridge.getStatus())
  ipcMain.handle('mcp:probeUnity', async (_, url?: string) => mcpBridge.probeUnityEndpoint(url))
  ipcMain.handle('mcp:getConfigJson', () => mcpBridge.generateMcpConfigJson())

  ipcMain.handle('unity:installBridge', async (_, projectRoot?: string) => {
    const target = projectRoot || join(credsStore.ensureProjectsRoot(), 'FrictioneerGame_01')
    return installFrictioneerUnityBridge(target)
  })
  ipcMain.handle('unity:detect', () => detectUnityEditor())
  ipcMain.handle('unity:launch', async (_, projectRoot?: string) => {
    const target = projectRoot || join(credsStore.ensureProjectsRoot(), 'FrictioneerGame_01')
    return launchUnityEditor(target)
  })

  // System-Browser OAuth Login (Google / GitHub via default OS browser)
  ipcMain.handle('auth:openBrowserLogin', async (_, provider: 'google' | 'github') => {
    return authBridge.startBrowserSignIn(mainWindow, provider)
  })

  ipcMain.handle('auth:cancelBrowserLogin', () => {
    authBridge.stop()
  })

  // Live Free CC0 Asset Fetcher (Poly Haven REST API)
  ipcMain.handle(
    'assets:fetchPolyHaven',
    async (_, type: 'models' | 'textures' | 'hdris', query?: string) => {
      return mcpBridge.fetchPolyHavenAssets(type, query)
    }
  )

  // Sculta Pure-Rust WASM 3D Modeling Engine IPC
  ipcMain.handle('sculta:status', async () => getScultaStatus())
  ipcMain.handle(
    'sculta:eval',
    async (
      _,
      input: {
        projectRoot?: string
        code: string
        strict?: boolean
        unit?: string
        dialect?: string
        out?: string[]
        scene?: boolean
        size?: number
        view?: string
        renderPreview?: boolean
      }
    ) => {
      const root = input.projectRoot || credsStore.ensureProjectsRoot()
      return scultaEval({ ...input, projectRoot: root })
    }
  )
  ipcMain.handle(
    'sculta:inspect',
    async (_, input: { projectRoot?: string; part?: string; lint?: boolean; topic?: string }) => {
      const root = input.projectRoot || credsStore.ensureProjectsRoot()
      return scultaInspect({ ...input, projectRoot: root })
    }
  )
  ipcMain.handle(
    'sculta:tx',
    async (
      _,
      input: {
        projectRoot?: string
        action: 'checkpoint' | 'rollback' | 'undo' | 'reset'
        tag?: string
      }
    ) => {
      const root = input.projectRoot || credsStore.ensureProjectsRoot()
      return scultaTx({ ...input, projectRoot: root })
    }
  )
  ipcMain.handle(
    'sculta:export',
    async (
      _,
      input: {
        projectRoot?: string
        paths: string[]
        part?: string
        scene?: boolean
        size?: number
        view?: string
      }
    ) => {
      const root = input.projectRoot || credsStore.ensureProjectsRoot()
      return scultaExport({ ...input, projectRoot: root })
    }
  )

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  terminalManager.killActive()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
