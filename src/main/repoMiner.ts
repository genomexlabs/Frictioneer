import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'fs'
import { basename, join, resolve } from 'path'
import { spawn } from 'child_process'

export interface OpenSourceGameRef {
  key: string
  name: string
  repoUrl: string
  genre: string
  highlights: string[]
}

export const OPENSOURCE_GAME_REPOS: OpenSourceGameRef[] = [
  {
    key: 'chop-chop',
    name: 'Unity Open Project #1: Chop Chop',
    repoUrl: 'https://github.com/UnityTechnologies/open-project-1.git',
    genre: '3D Action-Adventure',
    highlights: [
      'ScriptableObject EventChannels & InputReaderSO',
      'Additive SceneLoader (Initialization + PersistentManagers + Locations)',
      'Modular StateMachine for character movement & combat'
    ]
  },
  {
    key: 'boss-room',
    name: 'Unity Boss Room (Netcode Co-op)',
    repoUrl: 'https://github.com/UnityTechnologies/com.unity.multiplayer.samples.coop.git',
    genre: '3D Co-op Multiplayer RPG',
    highlights: [
      'Netcode for GameObjects client-server architecture',
      'Network Object Pooling & ClientNetworkTransform',
      'Lobby/SessionManager & latency-hiding action prediction'
    ]
  },
  {
    key: 'fps-sample',
    name: 'Unity FPS Sample',
    repoUrl: 'https://github.com/UnityTechnologies/FPSSample.git',
    genre: '3D Multiplayer FPS',
    highlights: [
      'Modular weapon framework (data, recoil, projectiles)',
      'Server-authoritative hit validation & movement',
      'HDRP performance profiling & hybrid ECS patterns'
    ]
  },
  {
    key: 'open-kcc',
    name: 'OpenKCC (Kinematic Character Controller)',
    repoUrl: 'https://github.com/nickmaltbie/OpenKCC.git',
    genre: 'Character Physics / Platformer',
    highlights: [
      'Collide-and-slide kinematic movement for Unity 6',
      'Stairs, slopes, moving platforms, and ground snapping'
    ]
  },
  {
    key: 'quizu',
    name: 'Unity QuizU (Clean UI MVP)',
    repoUrl: 'https://github.com/UnityTechnologies/QuizU.git',
    genre: 'UI Architecture / Game Flow',
    highlights: [
      'UI Toolkit Model-View-Presenter (MVP) architecture',
      'Clean menu screen stack & event-driven audio/settings'
    ]
  },
  {
    key: 'ecs-samples',
    name: 'Unity DOTS / ECS Samples',
    repoUrl: 'https://github.com/UnityTechnologies/EntityComponentSystemSamples.git',
    genre: 'High-Density Simulation / Crowds',
    highlights: [
      'Burst-compiled IJobEntity crowd & traffic simulation',
      'Physics.Entities & zero-GC baking pipelines'
    ]
  },
  // Photoreal 3D Ecosystem (20 Gold-Standard Open-Source Repos)
  {
    key: 'blender-mcp',
    name: 'Blender MCP',
    repoUrl: 'https://github.com/ahujasid/blender-mcp.git',
    genre: '3D Worlds / Blender MCP',
    highlights: ['Build whole 3D scenes inside Blender via MCP']
  },
  {
    key: 'three-gpu-pathtracer',
    name: 'three-gpu-pathtracer',
    repoUrl: 'https://github.com/gkjohnson/three-gpu-pathtracer.git',
    genre: 'Real-Time Path Tracing (Three.js)',
    highlights: ['Physically-based bounced global illumination in WebGL/Three.js']
  },
  {
    key: 'oidn',
    name: 'Intel Open Image Denoise',
    repoUrl: 'https://github.com/RenderKit/oidn.git',
    genre: 'Render Denoising',
    highlights: ['High-quality denoising for grainy path-traced renders']
  },
  {
    key: 'trellis2',
    name: 'Microsoft TRELLIS (Image-to-3D)',
    repoUrl: 'https://github.com/microsoft/TRELLIS.git',
    genre: 'Image-to-3D Generation',
    highlights: ['Single photo in, textured 3D mesh out']
  },
  {
    key: 'partcrafter',
    name: 'PartCrafter',
    repoUrl: 'https://github.com/wgsxm/PartCrafter.git',
    genre: 'Part-Aware Image-to-3D',
    highlights: ['Splits one photo into separate composable 3D parts']
  },
  {
    key: 'cadquery',
    name: 'CadQuery',
    repoUrl: 'https://github.com/CadQuery/cadquery.git',
    genre: 'Scripted Parametric CAD',
    highlights: ['Precise B-Rep mechanical parts from short Python scripts']
  },
  {
    key: 'mpfb2',
    name: 'MPFB2 (MakeHuman for Blender)',
    repoUrl: 'https://github.com/makehumancommunity/mpfb2.git',
    genre: 'Rigged Humans / Characters',
    highlights: ['Free human characters for Blender with production rigging']
  },
  {
    key: 'material-maker',
    name: 'Material Maker',
    repoUrl: 'https://github.com/RodZill4/material-maker.git',
    genre: 'Procedural PBR Textures',
    highlights: ['Build rust, stone, concrete, and metal PBR textures']
  },
  {
    key: 'materialx',
    name: 'MaterialX',
    repoUrl: 'https://github.com/AcademySoftwareFoundation/MaterialX.git',
    genre: 'Film-Grade PBR Materials',
    highlights: ['Open standard physically-based shading graphs']
  },
  {
    key: 'colmap',
    name: 'COLMAP',
    repoUrl: 'https://github.com/colmap/colmap.git',
    genre: 'Photogrammetry / 3D Reconstruction',
    highlights: ['Turn photos into real 3D environments']
  },
  {
    key: 'brush',
    name: 'Brush (Gaussian Splatting)',
    repoUrl: 'https://github.com/ArthurBrussee/brush.git',
    genre: '3D Scans / Splats',
    highlights: ['Fast cross-platform 3D Gaussian splat training']
  },
  {
    key: 'supersplat',
    name: 'PlayCanvas SuperSplat',
    repoUrl: 'https://github.com/playcanvas/supersplat.git',
    genre: 'Gaussian Splat Editor',
    highlights: ['Clean up and inspect 3D scans in the browser']
  },
  {
    key: 'model-viewer',
    name: 'Google model-viewer',
    repoUrl: 'https://github.com/google/model-viewer.git',
    genre: 'Web 3D Display',
    highlights: ['Spin and inspect GLB/USDZ 3D models on any website']
  }
]

function sanitizeRepoDirName(repoUrlOrKey: string): string {
  const clean = repoUrlOrKey.trim().replace(/\.git$/i, '')
  const tail = clean.split('/').filter(Boolean).pop() || 'ref_repo'
  return tail.replace(/[^a-zA-Z0-9._-]+/g, '_')
}

/**
 * Shallow-clones an open-source reference repo into `<projectRoot>/.frictioneer_refs/<name>`
 * so the agent can inspect, reuse, or adapt proven systems and save tokens.
 */
export async function cloneReferenceRepo(
  projectRoot: string,
  repoUrlOrKey: string,
  signal?: AbortSignal
): Promise<{
  ok: boolean
  refName: string
  repoUrl: string
  localPath: string
  topLevelFiles: string[]
  error?: string
}> {
  const known = OPENSOURCE_GAME_REPOS.find(
    (r) =>
      r.key.toLowerCase() === repoUrlOrKey.trim().toLowerCase() ||
      r.repoUrl.toLowerCase() === repoUrlOrKey.trim().toLowerCase()
  )
  const repoUrl = known ? known.repoUrl : repoUrlOrKey.trim()
  if (!/^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\//i.test(repoUrl)) {
    return {
      ok: false,
      refName: '',
      repoUrl,
      localPath: '',
      topLevelFiles: [],
      error:
        'Only public HTTPS GitHub/GitLab/Codeberg URLs (or catalog keys: chop-chop, boss-room, fps-sample, open-kcc, quizu, ecs-samples) are allowed.'
    }
  }

  const refName = known ? known.key : sanitizeRepoDirName(repoUrl)
  const refsRoot = join(projectRoot, '.frictioneer_refs')
  mkdirSync(refsRoot, { recursive: true })
  const localPath = resolve(refsRoot, refName)

  if (existsSync(localPath)) {
    const entries = readdirSync(localPath).filter((e) => e !== '.git').slice(0, 40)
    return { ok: true, refName, repoUrl, localPath, topLevelFiles: entries }
  }

  return new Promise((resolvePromise) => {
    const child = spawn(
      'git',
      ['clone', '--depth', '1', '--single-branch', repoUrl, localPath],
      { cwd: refsRoot, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let errBuf = ''
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      resolvePromise({
        ok: false,
        refName,
        repoUrl,
        localPath,
        topLevelFiles: [],
        error: 'git clone timed out after 90s.'
      })
    }, 90_000)

    const onAbort = () => {
      child.kill('SIGTERM')
      clearTimeout(timer)
      resolvePromise({
        ok: false,
        refName,
        repoUrl,
        localPath,
        topLevelFiles: [],
        error: 'git clone aborted by user.'
      })
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })

    child.stderr?.on('data', (d: Buffer) => (errBuf += d.toString()))
    child.on('error', (err) => {
      clearTimeout(timer)
      resolvePromise({
        ok: false,
        refName,
        repoUrl,
        localPath,
        topLevelFiles: [],
        error: `git unavailable: ${err.message}`
      })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onAbort)
      if (code === 0 && existsSync(localPath)) {
        const entries = readdirSync(localPath).filter((e) => e !== '.git').slice(0, 40)
        resolvePromise({ ok: true, refName, repoUrl, localPath, topLevelFiles: entries })
      } else {
        resolvePromise({
          ok: false,
          refName,
          repoUrl,
          localPath,
          topLevelFiles: [],
          error: `git clone failed (code ${code}): ${errBuf.slice(-400)}`
        })
      }
    })
  })
}

/**
 * Copies selected files or folders from `.frictioneer_refs/<refName>` into the active project
 * (e.g. `Assets/Scripts/Imported/<refName>`) so the agent doesn't burn tokens rewriting them.
 */
export function extractFromReferenceRepo(
  projectRoot: string,
  refName: string,
  relativeSources: string[],
  targetSubdir = 'Assets/Scripts/Imported'
): { ok: boolean; copied: string[]; missing: string[]; error?: string } {
  const safeRef = sanitizeRepoDirName(refName)
  const repoDir = resolve(projectRoot, '.frictioneer_refs', safeRef)
  if (!existsSync(repoDir)) {
    return {
      ok: false,
      copied: [],
      missing: relativeSources,
      error: `Reference repo "${safeRef}" not found in .frictioneer_refs/. Clone it first.`
    }
  }

  const destBase = resolve(projectRoot, targetSubdir)
  if (!destBase.toLowerCase().startsWith(resolve(projectRoot).toLowerCase())) {
    return { ok: false, copied: [], missing: relativeSources, error: 'Target subdir escapes project root.' }
  }
  mkdirSync(destBase, { recursive: true })

  const copied: string[] = []
  const missing: string[] = []

  for (const rel of relativeSources) {
    const src = resolve(repoDir, rel)
    if (!src.toLowerCase().startsWith(repoDir.toLowerCase()) || !existsSync(src)) {
      missing.push(rel)
      continue
    }
    const st = statSync(src)
    const dst = join(destBase, basename(src))
    cpSync(src, dst, { recursive: st.isDirectory(), force: true })
    copied.push(`${targetSubdir.replace(/\\/g, '/')}/${basename(src)}`)
  }

  return { ok: copied.length > 0, copied, missing }
}

/**
 * Keeps or deletes a cloned reference repo once required scripts/assets are extracted.
 */
export function cleanupReferenceRepo(
  projectRoot: string,
  refName: string,
  keep = false
): { ok: boolean; action: 'kept' | 'removed'; message: string } {
  const safeRef = sanitizeRepoDirName(refName)
  const repoDir = resolve(projectRoot, '.frictioneer_refs', safeRef)
  if (keep) {
    return {
      ok: true,
      action: 'kept',
      message: `Kept reference repo .frictioneer_refs/${safeRef} for ongoing project iteration.`
    }
  }
  if (existsSync(repoDir)) {
    rmSync(repoDir, { recursive: true, force: true })
  }
  return {
    ok: true,
    action: 'removed',
    message: `Removed temporary reference repo .frictioneer_refs/${safeRef} to keep the workspace clean.`
  }
}
