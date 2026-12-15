export interface FrictioneerCredentialsDTO {
  tinkerApiKey: string
  tinkerBaseUrl: string
  openRouterApiKey: string
  openAiApiKey: string
  anthropicApiKey: string
  geminiApiKey: string
  tripoApiKey: string
  meshyApiKey: string
  elevenLabsApiKey: string
  unityMcpUrl: string
  unityViewportStreamUrl: string
  defaultProjectsRoot: string
  blenderBridgeEnabled: boolean
}

export interface FrictioneerAPI {
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<boolean>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
    onMaximizedChange: (cb: (isMax: boolean) => void) => () => void
  }
  project: {
    selectFolder: () => Promise<{
      name: string
      path: string
      engine: 'Unity 6' | 'Unity' | 'Godot 4' | 'Unreal Engine' | 'Custom'
      hasUnityMcp: boolean
      hasRenderStreaming: boolean
      hasHeavyPhysics: boolean
    } | null>
    selectRootFolder: () => Promise<string | null>
    selectReferenceImage: () => Promise<string | null>
    openInExplorer: (folderPath: string) => Promise<void>
    saveFile: (
      targetRoot: string,
      relativePath: string,
      content: string
    ) => Promise<{ fullPath: string }>
  }
  creds: {
    get: () => Promise<{ credentials: FrictioneerCredentialsDTO; filePath: string }>
    save: (patch: Partial<FrictioneerCredentialsDTO>) => Promise<FrictioneerCredentialsDTO>
  }
  agent: {
    chat: (input: {
      runId?: string
      provider: 'Tinker' | 'OpenRouter' | 'Anthropic' | 'OpenAI' | 'Meta' | 'Amazon' | 'Google' | 'Local'
      modelId: string
      reasoningLevel: 'Low' | 'Medium' | 'High' | 'Max'
      heavyPhysicsMode: boolean
      projectPath: string | null
      projectName: string | null
      messages: Array<{ role: 'user' | 'assistant'; content: string }>
      backendUrl?: string | null
      firebaseIdToken?: string | null
    }) => Promise<{
      content: string
      reasoning?: string
      durationSec: number
      providerUsed: string
      modelUsed: string
      projectPath: string
      writtenFiles: Array<{
        relativePath: string
        fullPath: string
        content: string
        addedLines: number
        removedLines?: number
      }>
      steps?: Array<{
        id: string
        kind: 'thought' | 'tool'
        text?: string
        durationSec?: number
        toolName?: string
        label?: string
        detail?: string
        argsSummary?: string
        outputPreview?: string
        status?: 'running' | 'done' | 'error'
        file?: {
          relativePath: string
          fullPath: string
          content: string
          addedLines: number
          removedLines?: number
        }
      }>
      usage?: {
        promptTokens: number
        completionTokens: number
        totalTokens: number
      }
      liveCall: boolean
      error?: string
    }>
    abort: (runId?: string) => Promise<boolean>
    onEvent: (
      cb: (event: {
        runId: string
        type: 'step-add' | 'step-update' | 'status' | 'usage'
        step?: {
          id: string
          kind: 'thought' | 'tool'
          text?: string
          durationSec?: number
          toolName?: string
          label?: string
          detail?: string
          argsSummary?: string
          outputPreview?: string
          status?: 'running' | 'done' | 'error'
          file?: {
            relativePath: string
            fullPath: string
            content: string
            addedLines: number
            removedLines?: number
          }
        }
        statusText?: string
        usage?: {
          promptTokens: number
          completionTokens: number
          totalTokens: number
        }
      }) => void
    ) => () => void
  }
  terminal: {
    run: (command: string, cwd?: string) => Promise<{ pid: number | undefined }>
    kill: () => Promise<void>
    onOutput: (
      cb: (event: { type: 'cmd' | 'stdout' | 'stderr' | 'exit'; text: string }) => void
    ) => () => void
  }
  mcp: {
    getStatus: () => Promise<{
      unityMcpConnected: boolean
      unityEndpoint: string
      webrtcSignalingUrl: string
      blenderBridgeEnabled: boolean
      activeServers: Array<{
        id: string
        name: string
        status: 'connected' | 'standby' | 'offline'
        transport: string
      }>
    }>
    probeUnity: (
      url?: string
    ) => Promise<{ reachable: boolean; latencyMs: number; endpoint: string }>
    getConfigJson: () => Promise<string>
  }
  unity: {
    installBridge: (
      projectRoot?: string
    ) => Promise<{ installedFiles: string[]; updatedManifest: boolean }>
  }
  auth: {
    openBrowserLogin: (provider: 'google' | 'github') => Promise<{
      uid: string
      email: string | null
      displayName: string | null
      photoURL: string | null
      provider: string
      oauthIdToken?: string | null
      oauthAccessToken?: string | null
    }>
    cancelBrowserLogin: () => Promise<void>
  }
  assets: {
    fetchPolyHaven: (
      type: 'models' | 'textures' | 'hdris',
      query?: string
    ) => Promise<
      Array<{
        id: string
        name: string
        type: 'models' | 'textures' | 'hdris'
        categories: string[]
        tags: string[]
        downloadCount: number
        thumbnailUrl: string
        assetUrl: string
      }>
    >
  }
  updater: {
    getVersion: () => Promise<string>
    getStatus: () => Promise<{
      phase: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
      currentVersion: string
      latestVersion?: string
      releaseNotes?: string
      downloadUrl?: string
      percent?: number
      error?: string
    }>
    check: (feedUrl?: string) => Promise<{
      phase: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
      currentVersion: string
      latestVersion?: string
      releaseNotes?: string
      downloadUrl?: string
      percent?: number
      error?: string
    }>
    install: (fallbackUrl?: string) => Promise<void>
    onStatus: (
      cb: (status: {
        phase: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
        currentVersion: string
        latestVersion?: string
        releaseNotes?: string
        downloadUrl?: string
        percent?: number
        error?: string
      }) => void
    ) => () => void
  }
}

declare global {
  interface Window {
    Frictioneer?: FrictioneerAPI
  }
}
