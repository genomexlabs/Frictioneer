import { contextBridge, ipcRenderer } from 'electron'

const api = {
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
    openInExplorer: (folderPath: string) => ipcRenderer.invoke('project:openInExplorer', folderPath),
    saveFile: (targetRoot: string, relativePath: string, content: string) =>
      ipcRenderer.invoke('project:saveFile', targetRoot, relativePath, content)
  },
  creds: {
    get: () => ipcRenderer.invoke('creds:get'),
    save: (patch: Record<string, unknown>) => ipcRenderer.invoke('creds:save', patch)
  },
  agent: {
    chat: (input: Record<string, unknown>) => ipcRenderer.invoke('agent:chat', input),
    abort: (runId?: string) => ipcRenderer.invoke('agent:abort', runId),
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
    installBridge: (projectRoot?: string) => ipcRenderer.invoke('unity:installBridge', projectRoot)
  },
  auth: {
    openBrowserLogin: (provider: 'google' | 'github') =>
      ipcRenderer.invoke('auth:openBrowserLogin', provider),
    cancelBrowserLogin: () => ipcRenderer.invoke('auth:cancelBrowserLogin')
  },
  assets: {
    fetchPolyHaven: (type: 'models' | 'textures' | 'hdris', query?: string) =>
      ipcRenderer.invoke('assets:fetchPolyHaven', type, query)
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
