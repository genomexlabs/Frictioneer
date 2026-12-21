import { app, safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import os from 'os'
import { join } from 'path'

export interface FrictioneerCredentials {
  tinkerApiKey: string
  tinkerBaseUrl: string
  useTinkerKey: boolean
  openRouterApiKey: string
  useOpenRouterKey: boolean
  nvidiaApiKey: string
  useNvidiaKey: boolean
  openAiApiKey: string
  useOpenAiKey: boolean
  overrideOpenAiBaseUrl: boolean
  openAiBaseUrl: string
  anthropicApiKey: string
  useAnthropicKey: boolean
  geminiApiKey: string
  useGeminiKey: boolean
  cloudflareApiToken: string
  cloudflareAccountId: string
  useCloudflareKey: boolean
  groqApiKey: string
  useGroqKey: boolean
  cohereApiKey: string
  useCohereKey: boolean
  requestyApiKey: string
  useRequestyKey: boolean
  routewayApiKey: string
  useRoutewayKey: boolean
  tokenHarborApiKey: string
  useTokenHarborKey: boolean
  useAzureOpenAi: boolean
  azureBaseUrl: string
  azureDeploymentName: string
  azureApiKey: string
  useAwsBedrock: boolean
  awsAccessKeyId: string
  awsSecretAccessKey: string
  awsRegion: string
  awsTestModel: string
  useCustomEndpoint: boolean
  customEndpointName: string
  customEndpointUrl: string
  customEndpointApiKey: string
  customEndpointModel: string
  tripoApiKey: string
  meshyApiKey: string
  elevenLabsApiKey: string
  unityMcpUrl: string
  unityViewportStreamUrl: string
  defaultProjectsRoot: string
  blenderBridgeEnabled: boolean
  blenderCloudUrl: string
}

export class CredentialsStore {
  private legacyFilePath: string
  private vaultFilePath: string
  private data: FrictioneerCredentials

  private deriveMachineKey(): Buffer {
    const fingerprint = `${os.hostname()}|${os.userInfo().username}|frictioneer-local-vault-v2`
    return createHash('sha256').update(fingerprint).digest()
  }

  private encryptPayload(rawJson: string): string {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const encrypted = safeStorage.encryptString(rawJson)
        return JSON.stringify({ v: 2, scheme: 'dpapi', blob: encrypted.toString('base64') })
      }
    } catch {
      // fall through to machine-bound AES-256-GCM
    }
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.deriveMachineKey(), iv)
    const enc = Buffer.concat([cipher.update(rawJson, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return JSON.stringify({
      v: 2,
      scheme: 'aes256gcm',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      blob: enc.toString('base64')
    })
  }

  private decryptPayload(rawFile: string): Record<string, unknown> | null {
    try {
      const env = JSON.parse(rawFile) as Record<string, unknown>
      if (env && env.v === 2 && typeof env.blob === 'string') {
        if (env.scheme === 'dpapi' && safeStorage.isEncryptionAvailable()) {
          const decrypted = safeStorage.decryptString(Buffer.from(env.blob, 'base64'))
          return JSON.parse(decrypted) as Record<string, unknown>
        }
        if (
          env.scheme === 'aes256gcm' &&
          typeof env.iv === 'string' &&
          typeof env.tag === 'string'
        ) {
          const decipher = createDecipheriv(
            'aes-256-gcm',
            this.deriveMachineKey(),
            Buffer.from(env.iv, 'base64')
          )
          decipher.setAuthTag(Buffer.from(env.tag, 'base64'))
          const dec = Buffer.concat([
            decipher.update(Buffer.from(env.blob, 'base64')),
            decipher.final()
          ])
          return JSON.parse(dec.toString('utf8')) as Record<string, unknown>
        }
        return null
      }
      return env
    } catch {
      return null
    }
  }

  private writeVault(): void {
    const encrypted = this.encryptPayload(JSON.stringify(this.data))
    writeFileSync(this.vaultFilePath, encrypted, 'utf-8')
  }

  constructor() {
    const userDir = app.getPath('userData')
    this.legacyFilePath = join(userDir, 'Frictioneer-credentials.json')
    this.vaultFilePath = join(userDir, 'Frictioneer-credentials.vault')
    // Dedicated user-space workspace outside Windows system dirs, AppData, and the IDE app folder
    const defaultRoot = join(app.getPath('home'), 'FrictioneerWorkspace')

    const defaults: FrictioneerCredentials = {
      tinkerApiKey: process.env.TINKER_API_KEY || '',
      tinkerBaseUrl: 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1',
      useTinkerKey: false,
      openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
      useOpenRouterKey: false,
      nvidiaApiKey: process.env.NVIDIA_API_KEY || '',
      useNvidiaKey: false,
      openAiApiKey: process.env.OPENAI_API_KEY || '',
      useOpenAiKey: false,
      overrideOpenAiBaseUrl: false,
      openAiBaseUrl: 'https://api.openai.com/v1',
      anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
      useAnthropicKey: false,
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      useGeminiKey: false,
      cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || '',
      cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || '',
      useCloudflareKey: false,
      groqApiKey: process.env.GROQ_API_KEY || '',
      useGroqKey: false,
      cohereApiKey: process.env.COHERE_API_KEY || '',
      useCohereKey: false,
      requestyApiKey: process.env.REQUESTY_API_KEY || '',
      useRequestyKey: false,
      routewayApiKey: process.env.ROUTEWAY_API_KEY || '',
      useRoutewayKey: false,
      tokenHarborApiKey: process.env.TOKENHARBOR_API_KEY || '',
      useTokenHarborKey: false,
      useAzureOpenAi: false,
      azureBaseUrl: '',
      azureDeploymentName: '',
      azureApiKey: '',
      useAwsBedrock: false,
      awsAccessKeyId: '',
      awsSecretAccessKey: '',
      awsRegion: 'us-east-1',
      awsTestModel: 'us.anthropic.claude-sonnet-4-20250514-v1:0',
      useCustomEndpoint: false,
      customEndpointName: 'Custom Provider',
      customEndpointUrl: '',
      customEndpointApiKey: '',
      customEndpointModel: '',
      tripoApiKey: process.env.TRIPO_API_KEY || '',
      meshyApiKey: process.env.MESHY_API_KEY || '',
      elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || '',
      unityMcpUrl: 'http://127.0.0.1:8080',
      unityViewportStreamUrl: 'http://127.0.0.1:8090/frame.jpg',
      defaultProjectsRoot: defaultRoot,
      blenderBridgeEnabled: false,
      blenderCloudUrl: process.env.BLENDER_CLOUD_URL || ''
    }

    let loaded: Record<string, unknown> | null = null
    if (existsSync(this.vaultFilePath)) {
      loaded = this.decryptPayload(readFileSync(this.vaultFilePath, 'utf-8'))
    } else if (existsSync(this.legacyFilePath)) {
      loaded = this.decryptPayload(readFileSync(this.legacyFilePath, 'utf-8'))
    }

    if (loaded) {
      if (loaded.tinkerBaseUrl === 'https://serving.thinkingmachines.dev') {
        loaded.tinkerBaseUrl = 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
      }
      this.data = { ...defaults, ...(loaded as Partial<FrictioneerCredentials>) }
      // Upgrade plaintext legacy credentials immediately into the OS-encrypted vault
      if (!existsSync(this.vaultFilePath)) {
        try {
          this.writeVault()
          if (existsSync(this.legacyFilePath)) unlinkSync(this.legacyFilePath)
        } catch {
          // ignore cleanup failure
        }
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
    return this.vaultFilePath
  }

  update(patch: Partial<FrictioneerCredentials>): FrictioneerCredentials {
    this.data = { ...this.data, ...patch }
    this.writeVault()
    try {
      if (existsSync(this.legacyFilePath)) unlinkSync(this.legacyFilePath)
    } catch {
      // ignore
    }
    this.ensureProjectsRoot()
    return this.getAll()
  }
}
