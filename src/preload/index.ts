import { contextBridge, ipcRenderer } from 'electron'

const api = {
  notify: (title: string, body: string) => ipcRenderer.invoke('app:notify', { title, body }),
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChange: (cb: (isMax: boolean) => void) => {
      const listener = (_: Electron.IpcRendererEvent, isMax: boolean) => cb(isMax)
      ipcRenderer.on('window:maximized', listener)
      return () => ipcRenderer.removeListener('window:maximized', listener)
    }
  },
  project: {
    selectFolder: () => ipcRenderer.invoke('project:selectFolder'),
    selectRootFolder: () => ipcRenderer.invoke('project:selectRootFolder'),
    selectReferenceImage: () => ipcRenderer.invoke('project:selectReferenceImage'),
    selectAttachments: (kind?: 'image' | '3d' | 'code' | 'audio' | 'any') =>
      ipcRenderer.invoke('project:selectAttachments', kind || 'any'),
    openInExplorer: (folderPath: string) => ipcRenderer.invoke('project:openInExplorer', folderPath),
    listFiles: (targetRoot?: string) => ipcRenderer.invoke('project:listFiles', targetRoot),
    saveFile: (targetRoot: string, relativePath: string, content: string) =>
      ipcRenderer.invoke('project:saveFile', targetRoot, relativePath, content),
    readProjectFile: (targetRoot: string, relativePath: string) =>
      ipcRenderer.invoke('project:readProjectFile', targetRoot, relativePath)
  },
  creds: {
    get: () => ipcRenderer.invoke('creds:get'),
    save: (patch: Record<string, unknown>) => ipcRenderer.invoke('creds:save', patch)
  },
  agent: {
    chat: (input: Record<string, unknown>) => ipcRenderer.invoke('agent:chat', input),
    abort: (runId?: string) => ipcRenderer.invoke('agent:abort', runId),
    steer: (runId: string | undefined, message: string, author?: string) =>
      ipcRenderer.invoke('agent:steer', runId, message, author),
    replyPermission: (requestId: string, decision: 'allow-once' | 'allow-always' | 'deny') =>
      ipcRenderer.invoke('agent:permissionReply', requestId, decision),
    onPermissionPrompt: (cb: (req: Record<string, unknown>) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: Record<string, unknown>) => cb(payload)
      ipcRenderer.on('agent:permissionPrompt', listener)
      return () => ipcRenderer.removeListener('agent:permissionPrompt', listener)
    },
    onEvent: (cb: (event: Record<string, unknown>) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: Record<string, unknown>) => cb(payload)
      ipcRenderer.on('agent:event', listener)
      return () => ipcRenderer.removeListener('agent:event', listener)
    }
  },
  terminal: {
    run: (command: string, cwd?: string) => ipcRenderer.invoke('terminal:run', command, cwd),
    kill: () => ipcRenderer.invoke('terminal:kill'),
    onOutput: (cb: (event: { type: 'cmd' | 'stdout' | 'stderr' | 'exit'; text: string }) => void) => {
      const listener = (
        _: Electron.IpcRendererEvent,
        payload: { type: 'cmd' | 'stdout' | 'stderr' | 'exit'; text: string }
      ) => cb(payload)
      ipcRenderer.on('terminal:output', listener)
      return () => ipcRenderer.removeListener('terminal:output', listener)
    }
  },
  mcp: {
    getStatus: () => ipcRenderer.invoke('mcp:getStatus'),
    probeUnity: (url?: string) => ipcRenderer.invoke('mcp:probeUnity', url),
    getConfigJson: () => ipcRenderer.invoke('mcp:getConfigJson')
  },
  unity: {
    installBridge: (projectRoot?: string) => ipcRenderer.invoke('unity:installBridge', projectRoot),
    detect: () => ipcRenderer.invoke('unity:detect'),
    launch: (projectRoot?: string) => ipcRenderer.invoke('unity:launch', projectRoot)
  },
  auth: {
    openBrowserLogin: (provider: 'google' | 'github') =>
      ipcRenderer.invoke('auth:openBrowserLogin', provider),
    cancelBrowserLogin: () => ipcRenderer.invoke('auth:cancelBrowserLogin')
  },
  assets: {
    fetchPolyHaven: (type: 'models' | 'textures' | 'hdris', query?: string) =>
      ipcRenderer.invoke('assets:fetchPolyHaven', type, query),
    searchFree: (query: string, kind: 'model' | 'texture' | 'hdri' = 'model') =>
      ipcRenderer.invoke('assets:searchFree', query, kind),
    downloadModel: (assetId: string, customFolder?: string, askFolder?: boolean) =>
      ipcRenderer.invoke('assets:downloadModel', assetId, customFolder, askFolder)
  },
  blender: {
    detect: () => ipcRenderer.invoke('blender:detect'),
    install: () => ipcRenderer.invoke('blender:install'),
    onInstallProgress: (cb: (status: string) => void) => {
      const listener = (_: Electron.IpcRendererEvent, status: string) => cb(status)
      ipcRenderer.on('blender:installProgress', listener)
      return () => ipcRenderer.removeListener('blender:installProgress', listener)
    }
  },
  sculta: {
    status: () => ipcRenderer.invoke('sculta:status'),
    eval: (input: Record<string, unknown>) => ipcRenderer.invoke('sculta:eval', input),
    inspect: (input: Record<string, unknown>) => ipcRenderer.invoke('sculta:inspect', input),
    tx: (input: Record<string, unknown>) => ipcRenderer.invoke('sculta:tx', input),
    export: (input: Record<string, unknown>) => ipcRenderer.invoke('sculta:export', input)
  },
  updater: {
    getVersion: () => ipcRenderer.invoke('updater:getVersion'),
    getStatus: () => ipcRenderer.invoke('updater:getStatus'),
    check: (feedUrl?: string) => ipcRenderer.invoke('updater:check', feedUrl),
    install: (fallbackUrl?: string) => ipcRenderer.invoke('updater:install', fallbackUrl),
    onStatus: (cb: (status: Record<string, unknown>) => void) => {
      const listener = (_: Electron.IpcRendererEvent, payload: Record<string, unknown>) =>
        cb(payload)
      ipcRenderer.on('updater:status', listener)
      return () => ipcRenderer.removeListener('updater:status', listener)
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('Frictioneer', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.Frictioneer = api
}
