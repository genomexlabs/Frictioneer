export interface FrictioneerCredentialsDTO {
  tinkerApiKey: string
  tinkerBaseUrl: string
  useTinkerKey?: boolean
  openRouterApiKey: string
  useOpenRouterKey?: boolean
  nvidiaApiKey?: string
  useNvidiaKey?: boolean
  openAiApiKey: string
  useOpenAiKey?: boolean
  overrideOpenAiBaseUrl?: boolean
  openAiBaseUrl?: string
  anthropicApiKey: string
  useAnthropicKey?: boolean
  geminiApiKey: string
  useGeminiKey?: boolean
  cloudflareApiToken?: string
  cloudflareAccountId?: string
  useCloudflareKey?: boolean
  groqApiKey?: string
  useGroqKey?: boolean
  cohereApiKey?: string
  useCohereKey?: boolean
  requestyApiKey?: string
  useRequestyKey?: boolean
  routewayApiKey?: string
  useRoutewayKey?: boolean
  tokenHarborApiKey?: string
  useTokenHarborKey?: boolean
  useAzureOpenAi?: boolean
  azureBaseUrl?: string
  azureDeploymentName?: string
  azureApiKey?: string
  useAwsBedrock?: boolean
  awsAccessKeyId?: string
  awsSecretAccessKey?: string
  awsRegion?: string
  awsTestModel?: string
  useCustomEndpoint?: boolean
  customEndpointName?: string
  customEndpointUrl?: string
  customEndpointApiKey?: string
  customEndpointModel?: string
  tripoApiKey: string
  meshyApiKey: string
  elevenLabsApiKey: string
  unityMcpUrl: string
  unityViewportStreamUrl: string
  defaultProjectsRoot: string
  blenderBridgeEnabled: boolean
  blenderCloudUrl?: string
}

export interface FrictioneerAPI {
  notify?: (title: string, body: string) => Promise<boolean>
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
    selectAttachments: (
      kind?: 'image' | '3d' | 'code' | 'audio' | 'any'
    ) => Promise<
      Array<{
        name: string
        fullPath: string
        ext: string
        category: 'image' | '3d-model' | 'blend-scene' | 'code' | 'audio' | 'file'
        sizeKB: number
        textPreview?: string
        imageDataUrl?: string
      }>
    >
    openInExplorer: (folderPath: string) => Promise<void>
    listFiles: (targetRoot?: string) => Promise<string[]>
    saveFile: (
      targetRoot: string,
      relativePath: string,
      content: string
    ) => Promise<{ fullPath: string }>
    readProjectFile: (
      targetRoot: string,
      relativePath: string
    ) => Promise<{ ok: boolean; fullPath?: string; content?: string }>
  }
  creds: {
    get: () => Promise<{ credentials: FrictioneerCredentialsDTO; filePath: string }>
    save: (patch: Partial<FrictioneerCredentialsDTO>) => Promise<FrictioneerCredentialsDTO>
  }
  agent: {
    chat: (input: {
      runId?: string
      provider:
        | 'Tinker'
        | 'OpenRouter'
        | 'NVIDIA'
        | 'Cloudflare'
        | 'Groq'
        | 'Cohere'
        | 'Requesty'
        | 'Routeway'
        | 'TokenHarbor'
        | 'Anthropic'
        | 'OpenAI'
        | 'Google'
        | 'Meta'
        | 'Amazon'
        | 'Local'
        | 'Custom'
      modelId: string
      reasoningLevel: 'Low' | 'Medium' | 'High' | 'Max'
      heavyPhysicsMode: boolean
      projectPath: string | null
      projectName: string | null
      messages: Array<{
        role: 'user' | 'assistant'
        content: string
        images?: Array<{ name: string; dataUrl: string }>
      }>
      permissions?: {
        mode: 'full-auto' | 'balanced' | 'read-only'
        allowShell: boolean
        allowBlender: boolean
        allowWebAndRepos: boolean
      }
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
    steer: (runId: string | undefined, message: string, author?: string) => Promise<boolean>
    replyPermission: (requestId: string, decision: 'allow-once' | 'allow-always' | 'deny') => Promise<boolean>
    onPermissionPrompt: (
      cb: (req: {
        requestId: string
        runId: string
        toolName: string
        command: string
        cwd: string
        reason: string
      }) => void
    ) => () => void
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
    ) => Promise<{ installedFiles: string[]; updatedManifest: boolean; scaffoldedProject?: boolean }>
    detect: () => Promise<{ found: boolean; executablePath: string | null; version: string | null }>
    launch: (projectRoot?: string) => Promise<{
      ok: boolean
      projectPath: string
      unityVersion?: string | null
      executablePath?: string | null
      scaffolded?: boolean
      error?: string
    }>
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
    searchFree: (
      query: string,
      kind?: 'model' | 'texture' | 'hdri'
    ) => Promise<
      Array<{
        id: string
        name: string
        source: 'Poly Haven' | 'AmbientCG'
        kind: 'model' | 'texture' | 'hdri'
        categories: string[]
        thumbnailUrl: string
        assetPageUrl: string
      }>
    >
    downloadModel: (
      assetId: string,
      customFolder?: string,
      askFolder?: boolean
    ) => Promise<{
      ok: boolean
      relativePath?: string
      fullPath?: string
      folderPath?: string
      sizeKB?: number
      cancelled?: boolean
      error?: string
    }>
  }
  blender: {
    detect: () => Promise<{
      found: boolean
      executablePath: string | null
      version: string | null
    }>
    install: () => Promise<{
      ok: boolean
      executablePath: string | null
      version: string | null
      error?: string
    }>
    onInstallProgress: (cb: (status: string) => void) => () => void
  }
  sculta: {
    status: () => Promise<{
      ok: boolean
      version: string
      runtime: 'wasm'
      wasmSizeKB?: number
      error?: string
    }>
    eval: (input: {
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
    }) => Promise<{
      ok: boolean
      elapsedMs: number
      diff: string
      text: string
      warnings: string[]
      partNames: string[]
      lintClean?: boolean
      lintSummary?: string
      exports: Array<{
        relativePath: string
        fullPath: string
        format: string
        sizeKB: number
        previewDataUrl?: string
      }>
      previewDataUrl?: string
      booleanApproximate?: boolean
      error?: string
    }>
    inspect: (input: {
      projectRoot?: string
      part?: string
      lint?: boolean
      topic?: string
    }) => Promise<{ ok: boolean; text: string; error?: string }>
    tx: (input: {
      projectRoot?: string
      action: 'checkpoint' | 'rollback' | 'undo' | 'reset'
      tag?: string
    }) => Promise<{ ok: boolean; text: string; error?: string }>
    export: (input: {
      projectRoot?: string
      paths: string[]
      part?: string
      scene?: boolean
      size?: number
      view?: string
    }) => Promise<{
      ok: boolean
      exports: Array<{
        relativePath: string
        fullPath: string
        format: string
        sizeKB: number
        previewDataUrl?: string
      }>
      error?: string
    }>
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
