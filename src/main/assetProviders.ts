import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface Free3DAssetHit {
  id: string
  name: string
  source: 'Poly Haven' | 'AmbientCG' | 'Khronos glTF' | 'Three.js Models'
  kind: 'model' | 'texture' | 'hdri'
  categories: string[]
  thumbnailUrl: string
  assetPageUrl: string
  downloadUrl?: string
}

const THREEJS_GLTF_BASE =
  'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf'
const KHRONOS_GLTF_BASE =
  'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models'

const CURATED_FALLBACK_MODELS: Array<{
  id: string
  name: string
  source: 'Three.js Models' | 'Khronos glTF'
  tags: string[]
  downloadUrl: string
  thumbnailUrl: string
  assetPageUrl: string
}> = [
  {
    id: 'threejs:RobotExpressive/RobotExpressive.glb',
    name: 'Sci-Fi Robot Expressive (Rigged)',
    source: 'Three.js Models',
    tags: ['sci-fi', 'robot', 'enemy', 'mech', 'character', 'animated', 'rigged', 'futuristic'],
    downloadUrl: `${THREEJS_GLTF_BASE}/RobotExpressive/RobotExpressive.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_animation_skinning_morph.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive'
  },
  {
    id: 'threejs:Soldier.glb',
    name: 'Soldier Character (Animated)',
    source: 'Three.js Models',
    tags: ['soldier', 'enemy', 'character', 'human', 'fps', 'animated', 'rigged', 'combat'],
    downloadUrl: `${THREEJS_GLTF_BASE}/Soldier.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_animation_skinning_blending.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:Xbot.glb',
    name: 'Xbot Humanoid Rig',
    source: 'Three.js Models',
    tags: ['robot', 'humanoid', 'sci-fi', 'character', 'rigged', 'futuristic', 'animated'],
    downloadUrl: `${THREEJS_GLTF_BASE}/Xbot.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_animation_skinning_additive_blending.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:space_ship_hallway.glb',
    name: 'Spaceship Hallway (Modular Sci-Fi)',
    source: 'Three.js Models',
    tags: ['sci-fi', 'spaceship', 'hallway', 'corridor', 'futuristic', 'building', 'modular', 'interior', 'neon'],
    downloadUrl: `${THREEJS_GLTF_BASE}/space_ship_hallway.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/ferrari_ao.png',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:LittlestTokyo.glb',
    name: 'Littlest Tokyo City Block (Animated)',
    source: 'Three.js Models',
    tags: ['city', 'building', 'modular', 'street', 'lamp', 'neon', 'sign', 'architecture', 'urban', 'stylized'],
    downloadUrl: `${THREEJS_GLTF_BASE}/LittlestTokyo.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_animation_keyframes.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:PrimaryIonDrive.glb',
    name: 'Primary Ion Drive (Sci-Fi Thruster)',
    source: 'Three.js Models',
    tags: ['sci-fi', 'ion', 'engine', 'neon', 'futuristic', 'prop', 'tech', 'glow'],
    downloadUrl: `${THREEJS_GLTF_BASE}/PrimaryIonDrive.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_postprocessing_unreal_bloom.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:ferrari.glb',
    name: 'Ferrari 458 Vehicle',
    source: 'Three.js Models',
    tags: ['vehicle', 'car', 'sports', 'racing', 'auto', 'sci-fi', 'futuristic'],
    downloadUrl: `${THREEJS_GLTF_BASE}/ferrari.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/webgl_materials_car.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:CarbonFrameBike.glb',
    name: 'Carbon Frame Bike',
    source: 'Three.js Models',
    tags: ['vehicle', 'bike', 'bicycle', 'transport', 'carbon'],
    downloadUrl: `${THREEJS_GLTF_BASE}/CarbonFrameBike.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/ferrari_ao.png',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:dungeon_warkarma.glb',
    name: 'Dungeon Environment Ruins',
    source: 'Three.js Models',
    tags: ['dungeon', 'ruins', 'debris', 'rubble', 'stone', 'building', 'arena', 'environment', 'fantasy'],
    downloadUrl: `${THREEJS_GLTF_BASE}/dungeon_warkarma.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/ferrari_ao.png',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'threejs:collision-world.glb',
    name: 'Collision Arena Level',
    source: 'Three.js Models',
    tags: ['arena', 'level', 'building', 'modular', 'debris', 'rubble', 'collision', 'environment', 'fps'],
    downloadUrl: `${THREEJS_GLTF_BASE}/collision-world.glb`,
    thumbnailUrl: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/screenshots/games_fps.jpg',
    assetPageUrl: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf'
  },
  {
    id: 'khronos:DamagedHelmet',
    name: 'Sci-Fi Damaged Helmet (PBR)',
    source: 'Khronos glTF',
    tags: ['sci-fi', 'helmet', 'armor', 'robot', 'futuristic', 'pbr', 'prop', 'cyberpunk'],
    downloadUrl: `${KHRONOS_GLTF_BASE}/DamagedHelmet/glTF-Binary/DamagedHelmet.glb`,
    thumbnailUrl: `${KHRONOS_GLTF_BASE}/DamagedHelmet/screenshot/screenshot.png`,
    assetPageUrl: `${KHRONOS_GLTF_BASE}/DamagedHelmet`
  },
  {
    id: 'khronos:CarConcept',
    name: 'Futuristic Car Concept (PBR)',
    source: 'Khronos glTF',
    tags: ['vehicle', 'car', 'sci-fi', 'futuristic', 'concept', 'racing', 'cyberpunk'],
    downloadUrl: `${KHRONOS_GLTF_BASE}/CarConcept/glTF-Binary/CarConcept.glb`,
    thumbnailUrl: `${KHRONOS_GLTF_BASE}/CarConcept/screenshot/screenshot.jpg`,
    assetPageUrl: `${KHRONOS_GLTF_BASE}/CarConcept`
  },
  {
    id: 'khronos:BoomBox',
    name: 'BoomBox Retro Prop (PBR)',
    source: 'Khronos glTF',
    tags: ['prop', 'crate', 'box', 'speaker', 'retro', 'sci-fi', 'cyberpunk'],
    downloadUrl: `${KHRONOS_GLTF_BASE}/BoomBox/glTF-Binary/BoomBox.glb`,
    thumbnailUrl: `${KHRONOS_GLTF_BASE}/BoomBox/screenshot/screenshot.png`,
    assetPageUrl: `${KHRONOS_GLTF_BASE}/BoomBox`
  },
  {
    id: 'khronos:AnisotropyBarnLamp',
    name: 'Industrial Barn Lamp',
    source: 'Khronos glTF',
    tags: ['lamp', 'light', 'industrial', 'street', 'neon', 'sign', 'prop'],
    downloadUrl: `${KHRONOS_GLTF_BASE}/AnisotropyBarnLamp/glTF-Binary/AnisotropyBarnLamp.glb`,
    thumbnailUrl: `${KHRONOS_GLTF_BASE}/AnisotropyBarnLamp/screenshot/screenshot.jpg`,
    assetPageUrl: `${KHRONOS_GLTF_BASE}/AnisotropyBarnLamp`
  },
  {
    id: 'khronos:Fox',
    name: 'Fox (Animated Low-Poly)',
    source: 'Khronos glTF',
    tags: ['animal', 'fox', 'animated', 'rigged', 'character', 'forest', 'nature'],
    downloadUrl: `${KHRONOS_GLTF_BASE}/Fox/glTF-Binary/Fox.glb`,
    thumbnailUrl: `${KHRONOS_GLTF_BASE}/Fox/screenshot/screenshot.jpg`,
    assetPageUrl: `${KHRONOS_GLTF_BASE}/Fox`
  }
]

const TERM_SYNONYMS: Record<string, string[]> = {
  'sci-fi': ['scifi', 'industrial', 'metal', 'tech', 'futuristic', 'robot', 'space'],
  futuristic: ['sci-fi', 'metal', 'industrial', 'modern', 'concept'],
  building: ['house', 'wall', 'modular', 'architecture', 'concrete', 'brick', 'city'],
  modular: ['wall', 'pipe', 'metal', 'industrial', 'building', 'crate', 'box'],
  robot: ['mech', 'drone', 'bot', 'soldier', 'industrial', 'metal'],
  enemy: ['soldier', 'robot', 'character', 'monster', 'mech'],
  neon: ['lamp', 'light', 'sign', 'glow', 'lantern', 'sci-fi'],
  sign: ['lamp', 'light', 'board', 'poster', 'label'],
  crate: ['box', 'barrel', 'container', 'chest', 'pallet', 'industrial'],
  vehicle: ['car', 'truck', 'bike', 'cart', 'wheel', 'concept'],
  debris: ['rock', 'rubble', 'stone', 'concrete', 'brick', 'ruins', 'trash'],
  rubble: ['rock', 'debris', 'stone', 'concrete', 'brick', 'ruins']
}

function expandQueryTerms(q: string): string[] {
  const base = q
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
  const expanded = new Set<string>(base)
  for (const t of base) {
    const syns = TERM_SYNONYMS[t]
    if (syns) syns.forEach((s) => expanded.add(s))
  }
  return Array.from(expanded)
}

let cachedKhronosIndex: Array<{
  name: string
  label?: string
  tags?: string[]
  screenshot?: string
  variants?: Record<string, string>
}> | null = null

async function getKhronosIndex() {
  if (cachedKhronosIndex) return cachedKhronosIndex
  try {
    const res = await fetch(`${KHRONOS_GLTF_BASE}/model-index.json`, {
      headers: { 'User-Agent': 'Frictioneer-IDE/1.0' },
      signal: AbortSignal.timeout(8000)
    })
    if (res.ok) {
      cachedKhronosIndex = (await res.json()) as typeof cachedKhronosIndex
    }
  } catch {
    // non-fatal
  }
  return cachedKhronosIndex || []
}

/**
 * Searches free CC0 / open-source 3D models, PBR textures, and HDRIs across:
 * Poly Haven -> AmbientCG -> Three.js Official Models -> Khronos glTF Sample Assets.
 * Automatically falls back with synonym expansion if exact terms return 0 results.
 */
export async function searchFree3DAssets(
  query: string,
  kind: 'model' | 'texture' | 'hdri' = 'model',
  limit = 12
): Promise<Free3DAssetHit[]> {
  const q = query.trim().toLowerCase()
  const baseTerms = q.split(/\s+/).filter(Boolean)
  const expandedTerms = expandQueryTerms(q)
  const results: Free3DAssetHit[] = []
  const seenIds = new Set<string>()
  const pushHit = (hit: Free3DAssetHit) => {
    if (seenIds.has(hit.id)) return
    seenIds.add(hit.id)
    results.push(hit)
  }

  // 1) Poly Haven Official Public API (strict match first, then relaxed synonym fallback)
  try {
    const phType = kind === 'model' ? 'models' : kind === 'texture' ? 'textures' : 'hdris'
    const res = await fetch(`https://api.polyhaven.com/assets?t=${phType}`, {
      headers: { 'User-Agent': 'Frictioneer-IDE/1.0' },
      signal: AbortSignal.timeout(8000)
    })
    if (res.ok) {
      const data = (await res.json()) as Record<
        string,
        {
          name?: string
          categories?: string[]
          tags?: string[]
          download_count?: number
        }
      >
      const entries = Object.entries(data)
      const strictMatches = entries
        .filter(([id, item]) => {
          if (!q) return true
          const hay = [id, item.name || '', ...(item.categories || []), ...(item.tags || [])]
            .join(' ')
            .toLowerCase()
          return baseTerms.every((term) => hay.includes(term))
        })
        .sort((a, b) => (b[1].download_count || 0) - (a[1].download_count || 0))

      const phMatches =
        strictMatches.length > 0
          ? strictMatches
          : entries
              .map(([id, item]) => {
                const hay = [id, item.name || '', ...(item.categories || []), ...(item.tags || [])]
                  .join(' ')
                  .toLowerCase()
                let score = 0
                for (const t of baseTerms) if (hay.includes(t)) score += 3
                for (const t of expandedTerms) if (hay.includes(t)) score += 1
                return { id, item, score }
              })
              .filter((x) => x.score > 0)
              .sort(
                (a, b) =>
                  b.score - a.score || (b.item.download_count || 0) - (a.item.download_count || 0)
              )
              .map((x) => [x.id, x.item] as const)

      for (const [id, item] of phMatches.slice(0, Math.min(limit, 8))) {
        pushHit({
          id,
          name: item.name || id,
          source: 'Poly Haven',
          kind,
          categories: item.categories || [],
          thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=320`,
          assetPageUrl: `https://polyhaven.com/a/${id}`
        })
      }
    }
  } catch {
    // non-fatal
  }

  // 2) For 3D Models: fallback to Curated Three.js + Khronos glTF Sample Assets
  if (kind === 'model' && results.length < limit) {
    const scoredCurated = CURATED_FALLBACK_MODELS.map((m) => {
      const hay = `${m.id} ${m.name} ${m.tags.join(' ')}`.toLowerCase()
      let score = 0
      if (!q) score = 1
      for (const t of baseTerms) if (hay.includes(t)) score += 4
      for (const t of expandedTerms) if (hay.includes(t)) score += 1
      return { m, score }
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)

    for (const { m } of scoredCurated) {
      if (results.length >= limit) break
      pushHit({
        id: m.id,
        name: m.name,
        source: m.source,
        kind: 'model',
        categories: m.tags.slice(0, 3),
        thumbnailUrl: m.thumbnailUrl,
        assetPageUrl: m.assetPageUrl,
        downloadUrl: m.downloadUrl
      })
    }

    // 3) Live Khronos glTF Sample Assets index if still sparse
    if (results.length < limit) {
      const kIndex = await getKhronosIndex()
      const scoredK = kIndex
        .filter((item) => Boolean(item.variants?.['glTF-Binary']))
        .map((item) => {
          const hay = `${item.name} ${item.label || ''} ${(item.tags || []).join(' ')}`.toLowerCase()
          let score = 0
          if (!q) score = 1
          for (const t of baseTerms) if (hay.includes(t)) score += 3
          for (const t of expandedTerms) if (hay.includes(t)) score += 1
          return { item, score }
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)

      for (const { item } of scoredK) {
        if (results.length >= limit) break
        const glbFile = item.variants?.['glTF-Binary']
        if (!glbFile) continue
        pushHit({
          id: `khronos:${item.name}`,
          name: item.label || item.name,
          source: 'Khronos glTF',
          kind: 'model',
          categories: item.tags || ['glb'],
          thumbnailUrl: item.screenshot
            ? `${KHRONOS_GLTF_BASE}/${item.name}/${item.screenshot}`
            : '',
          assetPageUrl: `${KHRONOS_GLTF_BASE}/${item.name}`,
          downloadUrl: `${KHRONOS_GLTF_BASE}/${item.name}/glTF-Binary/${glbFile}`
        })
      }
    }
  }

  // 4) AmbientCG Official Public API (2,000+ CC0 PBR Materials & HDRIs)
  if ((kind === 'texture' || kind === 'hdri') && results.length < limit) {
    try {
      const acgType = kind === 'hdri' ? 'HDRI' : 'Material'
      const params = new URLSearchParams({
        type: acgType,
        limit: String(Math.max(4, limit - results.length)),
        include: 'downloadData,previewData'
      })
      if (q) params.set('q', q)
      const res = await fetch(`https://ambientcg.com/api/v2/full_json?${params.toString()}`, {
        headers: { 'User-Agent': 'Frictioneer-IDE/1.0' },
        signal: AbortSignal.timeout(8000)
      })
      if (res.ok) {
        const json = (await res.json()) as {
          foundAssets?: Array<{
            assetId: string
            displayName?: string
            category?: string
            previewImage?: Record<string, string>
            shortLink?: string
          }>
        }
        for (const a of json.foundAssets || []) {
          const thumb =
            a.previewImage?.['256-PNG'] ||
            a.previewImage?.['512-PNG'] ||
            `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-PNG/${a.assetId}.png`
          pushHit({
            id: a.assetId,
            name: a.displayName || a.assetId,
            source: 'AmbientCG',
            kind,
            categories: a.category ? [a.category] : [],
            thumbnailUrl: thumb,
            assetPageUrl: a.shortLink || `https://ambientcg.com/view?id=${a.assetId}`
          })
        }
      }
    } catch {
      // non-fatal
    }
  }

  return results.slice(0, limit)
}

/**
 * Resolves and downloads a real 3D model (.glb/.fbx), HDRI (.hdr/.exr), or texture
 * from Poly Haven, Three.js Official Models (`threejs:<path>`), or Khronos glTF (`khronos:<name>`).
 */
export async function downloadPolyHavenModel(
  targetDir: string,
  assetId: string,
  directToFolder = false
): Promise<{
  ok: boolean
  relativePath?: string
  fullPath?: string
  folderPath?: string
  sizeKB?: number
  cancelled?: boolean
  error?: string
}> {
  const rawId = assetId.trim()
  if (!rawId) return { ok: false, error: 'Invalid asset ID.' }

  try {
    let downloadUrl = ''
    let fileName = ''

    if (rawId.startsWith('threejs:')) {
      const relPath = rawId.slice('threejs:'.length).replace(/^\/+/, '').replace(/\.\./g, '')
      downloadUrl = `${THREEJS_GLTF_BASE}/${relPath}`
      fileName = relPath.split('/').pop() || 'model.glb'
    } else if (rawId.startsWith('khronos:')) {
      const modelName = rawId.slice('khronos:'.length).replace(/[^a-zA-Z0-9_-]+/g, '')
      const kIndex = await getKhronosIndex()
      const hit = kIndex.find((x) => x.name.toLowerCase() === modelName.toLowerCase())
      const glbFile = hit?.variants?.['glTF-Binary'] || `${modelName}.glb`
      const resolvedName = hit?.name || modelName
      downloadUrl = `${KHRONOS_GLTF_BASE}/${resolvedName}/glTF-Binary/${glbFile}`
      fileName = glbFile
    } else {
      const cleanId = rawId.replace(/[^a-zA-Z0-9_-]+/g, '')
      if (!cleanId) return { ok: false, error: 'Invalid Poly Haven asset ID.' }

      const metaRes = await fetch(`https://api.polyhaven.com/files/${cleanId}`, {
        headers: { 'User-Agent': 'Frictioneer-IDE/1.0' }
      })
      if (!metaRes.ok) {
        return { ok: false, error: `Asset "${cleanId}" not found on Poly Haven (HTTP ${metaRes.status}).` }
      }
      const files = (await metaRes.json()) as {
        gltf?: Record<string, { gltf?: { url?: string }; glb?: { url?: string } }>
        fbx?: Record<string, { fbx?: { url?: string } }>
        hdri?: Record<string, { hdr?: { url?: string }; exr?: { url?: string } }>
        Diffuse?: Record<string, { jpg?: { url?: string }; png?: { url?: string } }>
      }

      const preferredRes = ['2k', '1k', '4k']
      let ext = 'glb'
      for (const r of preferredRes) {
        const glbUrl = files?.gltf?.[r]?.glb?.url
        if (glbUrl) {
          downloadUrl = glbUrl
          ext = 'glb'
          break
        }
        const fbxUrl = files?.fbx?.[r]?.fbx?.url
        if (fbxUrl) {
          downloadUrl = fbxUrl
          ext = 'fbx'
          break
        }
        const gltfUrl = files?.gltf?.[r]?.gltf?.url
        if (gltfUrl) {
          downloadUrl = gltfUrl
          ext = 'gltf'
          break
        }
        const hdrUrl = files?.hdri?.[r]?.hdr?.url
        if (hdrUrl) {
          downloadUrl = hdrUrl
          ext = 'hdr'
          break
        }
        const exrUrl = files?.hdri?.[r]?.exr?.url
        if (exrUrl) {
          downloadUrl = exrUrl
          ext = 'exr'
          break
        }
        const diffUrl = files?.Diffuse?.[r]?.jpg?.url || files?.Diffuse?.[r]?.png?.url
        if (diffUrl) {
          downloadUrl = diffUrl
          ext = files?.Diffuse?.[r]?.png?.url ? 'png' : 'jpg'
          break
        }
      }
      fileName = `${cleanId}.${ext}`
    }

    if (!downloadUrl) {
      return {
        ok: false,
        error: `No downloadable asset file found for "${rawId}".`
      }
    }

    const binRes = await fetch(downloadUrl, {
      headers: { 'User-Agent': 'Frictioneer-IDE/1.0' }
    })
    if (!binRes.ok) {
      return { ok: false, error: `Failed to download ${downloadUrl} (HTTP ${binRes.status}).` }
    }

    const buf = Buffer.from(await binRes.arrayBuffer())
    const outDir = directToFolder ? targetDir : join(targetDir, 'Assets', 'Models')
    if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })

    const fullPath = join(outDir, fileName)
    writeFileSync(fullPath, buf)

    return {
      ok: true,
      relativePath: directToFolder ? fileName : `Assets/Models/${fileName}`,
      fullPath,
      folderPath: outDir,
      sizeKB: Math.max(1, Math.round(buf.length / 1024))
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
