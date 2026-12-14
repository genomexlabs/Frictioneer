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
    const defaultRoot = join(app.getPath('documents'), 'FrictioneerProjects')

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
    const root = this.data.defaultProjectsRoot
    if (root && !existsSync(root)) {
      mkdirSync(root, { recursive: true })
    }
    return root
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
