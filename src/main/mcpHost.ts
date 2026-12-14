import { existsSync } from 'fs'
import { basename, join } from 'path'

export interface ProjectInspection {
  name: string
  path: string
  engine: 'Unity 6' | 'Unity' | 'Godot 4' | 'Unreal Engine' | 'Custom'
  hasUnityMcp: boolean
  hasRenderStreaming: boolean
  hasHeavyPhysics: boolean
}

export interface BridgeStatus {
  unityMcpConnected: boolean
  unityEndpoint: string
  webrtcSignalingUrl: string
  blenderBridgeEnabled: boolean
  activeServers: Array<{ id: string; name: string; status: 'connected' | 'standby' | 'offline'; transport: string }>
}

export interface PolyHavenAsset {
  id: string
  name: string
  type: 'models' | 'textures' | 'hdris'
  categories: string[]
  tags: string[]
  downloadCount: number
  thumbnailUrl: string
  assetUrl: string
}

export class MCPBridgeManager {
  private unityEndpoint = 'http://127.0.0.1:8080'
  private webrtcSignalingUrl = 'ws://127.0.0.1:8090'
  private unityConnected = false

  async fetchPolyHavenAssets(
    type: 'models' | 'textures' | 'hdris' = 'models',
    query = ''
  ): Promise<PolyHavenAsset[]> {
    const endpoint = `https://api.polyhaven.com/assets?t=${type}`
    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'FrictioneerGameBuilder/0.1 (Electron Desktop IDE)'
      }
    })
    if (!res.ok) {
      throw new Error(`Poly Haven API returned ${res.status}`)
    }
    const raw = (await res.json()) as Record<
      string,
      {
        name?: string
        categories?: string[]
        tags?: string[]
        download_count?: number
        thumbnail_url?: string
      }
    >

    const q = query.trim().toLowerCase()
    const list: PolyHavenAsset[] = Object.entries(raw)
      .map(([id, meta]) => ({
        id,
        name: meta.name || id.replace(/_/g, ' '),
        type,
        categories: Array.isArray(meta.categories) ? meta.categories : [],
        tags: Array.isArray(meta.tags) ? meta.tags : [],
        downloadCount: meta.download_count ?? 0,
        thumbnailUrl:
          meta.thumbnail_url ||
          `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256&format=webp`,
        assetUrl: `https://polyhaven.com/a/${id}`
      }))
      .filter((item) => {
        if (!q) return true
        return (
          item.name.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q)) ||
          item.categories.some((c) => c.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => b.downloadCount - a.downloadCount)
      .slice(0, 24)

    return list
  }

  inspectGameProject(folderPath: string): ProjectInspection {
    const name = basename(folderPath)
    const hasAssets = existsSync(join(folderPath, 'Assets'))
    const hasPackages = existsSync(join(folderPath, 'Packages', 'manifest.json'))
    const hasGodot = existsSync(join(folderPath, 'project.godot'))

    let engine: ProjectInspection['engine'] = 'Custom'
    if (hasAssets && hasPackages) {
      engine = 'Unity 6'
    } else if (hasAssets) {
      engine = 'Unity'
    } else if (hasGodot) {
      engine = 'Godot 4'
    }

    return {
      name,
      path: folderPath,
      engine,
      hasUnityMcp: false,
      hasRenderStreaming: false,
      hasHeavyPhysics: false
    }
  }

  async probeUnityEndpoint(url?: string): Promise<{ reachable: boolean; latencyMs: number; endpoint: string }> {
    const target = url || this.unityEndpoint
    this.unityEndpoint = target
    const start = Date.now()
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 1500)
      await fetch(target, { signal: controller.signal })
      clearTimeout(timer)
      this.unityConnected = true
      return { reachable: true, latencyMs: Date.now() - start, endpoint: target }
    } catch {
      this.unityConnected = false
      return { reachable: false, latencyMs: Date.now() - start, endpoint: target }
    }
  }

  getStatus(): BridgeStatus {
    return {
      unityMcpConnected: this.unityConnected,
      unityEndpoint: this.unityEndpoint,
      webrtcSignalingUrl: this.webrtcSignalingUrl,
      blenderBridgeEnabled: false,
      activeServers: [
        {
          id: 'unity-mcp',
          name: 'IvanMurzak / Unity-MCP',
          status: this.unityConnected ? 'connected' : 'standby',
          transport: 'SignalR / Loopback WS'
        },
        {
          id: 'mesh-coacd',
          name: 'glTF-Transform + CoACD Collider Engine',
          status: 'connected',
          transport: 'Native Node Worker'
        },
        {
          id: 'polyhaven',
          name: 'Poly Haven 4K PBR & HDRI',
          status: 'connected',
          transport: 'REST API'
        },
        {
          id: 'blender-mcp',
          name: 'Blender Pro DCC Bridge (Optional)',
          status: 'offline',
          transport: 'TCP :9876'
        }
      ]
    }
  }

  generateMcpConfigJson(): string {
    return JSON.stringify(
      {
        mcpServers: {
          'gamedev-unity': {
            command: 'gamedev-mcp-server',
            args: ['--port', '8080', '--rql', 'true']
          },
          'mesh-collider-pipeline': {
            command: 'npx',
            args: ['@gltf-transform/cli', '--coacd']
          },
          'blender-optional': {
            disabled: true,
            command: 'uvx',
            args: ['mcp-for-blender']
          }
        }
      },
      null,
      2
    )
  }
}
