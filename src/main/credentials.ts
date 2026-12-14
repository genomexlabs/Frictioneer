import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface FrictioneerCredentials {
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

export class CredentialsStore {
  private filePath: string
  private data: FrictioneerCredentials

  constructor() {
    const userDir = app.getPath('userData')
    this.filePath = join(userDir, 'Frictioneer-credentials.json')
    // Dedicated user-space workspace outside Windows system dirs, AppData, and the IDE app folder
    const defaultRoot = join(app.getPath('home'), 'FrictioneerWorkspace')

    const defaults: FrictioneerCredentials = {
      tinkerApiKey: process.env.TINKER_API_KEY || '',
      tinkerBaseUrl: 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1',
      openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
      openAiApiKey: process.env.OPENAI_API_KEY || '',
      anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      tripoApiKey: process.env.TRIPO_API_KEY || '',
      meshyApiKey: process.env.MESHY_API_KEY || '',
      elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || '',
      unityMcpUrl: 'http://127.0.0.1:8080',
      unityViewportStreamUrl: 'http://127.0.0.1:8090/frame.jpg',
      defaultProjectsRoot: defaultRoot,
      blenderBridgeEnabled: false
    }

    if (existsSync(this.filePath)) {
      try {
        const parsed = JSON.parse(readFileSync(this.filePath, 'utf-8'))
        // Auto-migrate legacy serving.thinkingmachines.dev base URL to the official OAI v1 endpoint
        if (parsed.tinkerBaseUrl === 'https://serving.thinkingmachines.dev') {
          parsed.tinkerBaseUrl = 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
        }
        this.data = { ...defaults, ...parsed }
      } catch {
        this.data = defaults
      }
    } else {
      this.data = defaults
    }

    this.ensureProjectsRoot()
  }

  ensureProjectsRoot(): string {
    const safeDefault = join(app.getPath('home'), 'FrictioneerWorkspace')
    const root = (this.data.defaultProjectsRoot || safeDefault).trim()
    const lower = root.toLowerCase()
    const appPath = app.getAppPath().toLowerCase()
    const cwd = process.cwd().toLowerCase()
    const isUnsafe =
      !root ||
      lower.includes('\\windows') ||
      lower.includes('\\program files') ||
      lower.includes('\\programdata') ||
      lower.includes('\\appdata\\') ||
      lower.startsWith(appPath) ||
      lower.startsWith(cwd)

    const resolvedRoot = isUnsafe ? safeDefault : root
    if (resolvedRoot !== this.data.defaultProjectsRoot) {
      this.data.defaultProjectsRoot = resolvedRoot
    }
    if (!existsSync(resolvedRoot)) {
      mkdirSync(resolvedRoot, { recursive: true })
    }
    return resolvedRoot
  }

  getAll(): FrictioneerCredentials {
    return { ...this.data }
  }

  getFilePath(): string {
    return this.filePath
  }

  update(patch: Partial<FrictioneerCredentials>): FrictioneerCredentials {
    this.data = { ...this.data, ...patch }
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
    this.ensureProjectsRoot()
    return this.getAll()
  }
}
