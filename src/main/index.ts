import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { MCPBridgeManager } from './mcpHost'
import { CredentialsStore, FrictioneerCredentials } from './credentials'
import { abortAgentRun, runAgentChat, ChatTurnInput } from './llmClient'
import { TerminalManager } from './terminalManager'
import { installFrictioneerUnityBridge } from './unityBridge'
import { SystemBrowserAuthBridge } from './authBridge'
import { AppUpdaterManager } from './updater'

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
  electronApp.setAppUserModelId('com.Frictioneer.gamebuilder')
  const credsStore = new CredentialsStore()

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
      title: 'Select Unity / Godot Game Project Folder',
      properties: ['openDirectory']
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

  ipcMain.handle('project:openInExplorer', async (_, folderPath: string) => {
    if (folderPath && existsSync(folderPath)) {
      await shell.openPath(folderPath)
    } else {
      await shell.openPath(credsStore.ensureProjectsRoot())
    }
  })

  ipcMain.handle('project:saveFile', async (_, targetRoot: string, relativePath: string, content: string) => {
    const root = targetRoot || credsStore.ensureProjectsRoot()
    const full = join(root, relativePath)
    const dir = join(full, '..')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(full, content, 'utf-8')
    return { fullPath: full }
  })

  // Credentials IPC
  ipcMain.handle('creds:get', () => ({
    credentials: credsStore.getAll(),
    filePath: credsStore.getFilePath()
  }))

  ipcMain.handle('creds:save', (_, patch: Partial<FrictioneerCredentials>) => {
    return credsStore.update(patch)
  })

  // Real Multi-Turn Autonomous Agent IPC (RAG + Tools + C# Verifier + Live Stream)
  ipcMain.handle('agent:chat', async (_, input: ChatTurnInput) => {
    return runAgentChat(credsStore, input, (ev) => {
      if (!mainWindow.isDestroyed()) {
        mainWindow.webContents.send('agent:event', ev)
      }
    })
  })

  ipcMain.handle('agent:abort', (_, runId?: string) => {
    return abortAgentRun(runId)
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
