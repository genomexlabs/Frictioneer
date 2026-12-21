import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { basename, join, resolve } from 'path'
import { execFileSync, execSync, spawn } from 'child_process'

export interface BlenderDetectionResult {
  found: boolean
  executablePath: string | null
  version: string | null
}

export interface BlenderRunOptions {
  /** Existing .blend file (relative to BlenderScenes/ or absolute) to open for fast incremental iteration */
  blendFile?: string
  /** Save the resulting .blend file under BlenderScenes/<saveBlendAs> for future iterations */
  saveBlendAs?: string
  /** Execution timeout in ms (default 180_000) */
  timeoutMs?: number
  /** AbortSignal so the user's Stop button immediately kills Blender */
  signal?: AbortSignal
  /** Optional cloud Blender worker URL (used automatically if local Blender isn't installed) */
  cloudWorkerUrl?: string
  /** Optional Firebase ID token when routing through Frictioneer backend proxy */
  firebaseIdToken?: string | null
}

export interface BlenderRunResult {
  ok: boolean
  executionMode?: 'local' | 'cloud'
  blenderPath: string | null
  blenderVersion: string | null
  scriptPath: string
  blendFilePath?: string
  exportedFiles: Array<{ relativePath: string; fullPath: string; sizeKB: number }>
  previewImages: Array<{ relativePath: string; fullPath: string; sizeKB: number }>
  sceneSummary?: Record<string, unknown>
  durationSec: number
  stdout: string
  error?: string
}

export interface BlenderInstallResult {
  ok: boolean
  executablePath: string | null
  version: string | null
  error?: string
}

let cachedDetection: BlenderDetectionResult | null = null

/**
 * Automatically locates Blender on Windows (Program Files, Steam, or PATH)
 * with in-memory caching so repeated iterative runs have zero detection overhead.
 */
export function detectBlenderExecutable(forceRefresh = false): BlenderDetectionResult {
  if (cachedDetection && !forceRefresh) return cachedDetection

  const candidates: string[] = []

  // 1) Standard Windows Program Files installs (newest version first)
  const pfDirs = [
    'C:\\Program Files\\Blender Foundation',
    'C:\\Program Files (x86)\\Blender Foundation'
  ]
  for (const base of pfDirs) {
    if (existsSync(base)) {
      try {
        const subdirs = readdirSync(base)
          .filter((d) => /^blender/i.test(d))
          .sort()
          .reverse()
        for (const sub of subdirs) {
          candidates.push(join(base, sub, 'blender.exe'))
        }
      } catch {
        // ignore
      }
    }
  }

  // 2) Common Steam install path
  candidates.push('C:\\Program Files (x86)\\Steam\\steamapps\\common\\Blender\\blender.exe')

  // 3) Check PATH via `where blender`
  try {
    const found = execSync('where blender', { stdio: 'pipe', timeout: 3000 })
      .toString()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.toLowerCase().endsWith('blender.exe') && existsSync(l))
    if (found) candidates.unshift(found)
  } catch {
    // not on PATH
  }

  for (const exe of candidates) {
    if (existsSync(exe)) {
      let version: string | null = null
      try {
        const out = execFileSync(exe, ['--version'], { stdio: 'pipe', timeout: 5000 }).toString()
        const m = out.match(/Blender\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i)
        version = m ? m[1] : 'installed'
      } catch {
        version = 'installed'
      }
      cachedDetection = { found: true, executablePath: exe, version }
      return cachedDetection
    }
  }

  cachedDetection = { found: false, executablePath: null, version: null }
  return cachedDetection
}

/**
 * One-click silent Windows Blender installation via Microsoft winget.
 * Refreshes cached detection immediately upon completion.
 */
export function installBlenderViaWinget(
  onProgress?: (status: string) => void
): Promise<BlenderInstallResult> {
  return new Promise((resolvePromise) => {
    const existing = detectBlenderExecutable(true)
    if (existing.found && existing.executablePath) {
      resolvePromise({
        ok: true,
        executablePath: existing.executablePath,
        version: existing.version
      })
      return
    }

    onProgress?.('Starting silent Blender download via winget…')
    const child = spawn(
      'winget',
      [
        'install',
        '--id',
        'BlenderFoundation.Blender',
        '-e',
        '--silent',
        '--accept-package-agreements',
        '--accept-source-agreements'
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
    )

    let combined = ''
    const handleChunk = (chunk: Buffer) => {
      const text = chunk.toString()
      combined += text
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 3 && !/^[-\\|/]+$/.test(l))
      if (lines.length > 0) {
        onProgress?.(lines[lines.length - 1].slice(0, 90))
      }
    }

    child.stdout?.on('data', handleChunk)
    child.stderr?.on('data', handleChunk)

    child.on('error', (err) => {
      resolvePromise({
        ok: false,
        executablePath: null,
        version: null,
        error: `winget unavailable (${err.message}). Install free Blender from blender.org.`
      })
    })

    child.on('close', (code) => {
      const detected = detectBlenderExecutable(true)
      if (detected.found && detected.executablePath) {
        onProgress?.(`Blender ${detected.version || ''} installed and ready.`)
        resolvePromise({
          ok: true,
          executablePath: detected.executablePath,
          version: detected.version
        })
      } else {
        resolvePromise({
          ok: false,
          executablePath: null,
          version: null,
          error: `winget exited with code ${code}. ${combined.slice(-300).trim()}`
        })
      }
    })
  })
}

/**
 * Fallback execution via Cloud Headless Blender Worker (Oracle VM / Docker / Render proxy).
 * Writes returned exported .fbx/.glb, preview PNGs, and updated .blend directly into local project folders.
 */
async function runBlenderViaCloudWorker(
  cloudUrl: string,
  safeName: string,
  pythonCode: string,
  modelsDir: string,
  scenesDir: string,
  previewsDir: string,
  openBlendPath: string | undefined,
  saveBlendPath: string | undefined,
  scriptPath: string,
  t0: number,
  options: BlenderRunOptions
): Promise<BlenderRunResult> {
  try {
    let blendBase64: string | undefined
    if (openBlendPath && existsSync(openBlendPath)) {
      const st = statSync(openBlendPath)
      if (st.size <= 25 * 1024 * 1024) {
        blendBase64 = readFileSync(openBlendPath).toString('base64')
      }
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (options.firebaseIdToken) {
      headers['Authorization'] = `Bearer ${options.firebaseIdToken}`
    }

    const res = await fetch(cloudUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        scriptName: safeName,
        pythonCode,
        blendBase64,
        saveBlendName: saveBlendPath ? basename(saveBlendPath) : undefined
      }),
      signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? 180_000)
    })

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      blenderVersion?: string
      exportedFiles?: Array<{ name: string; base64: string }>
      previewImages?: Array<{ name: string; base64: string }>
      blendBase64?: string
      sceneSummary?: Record<string, unknown>
      stdout?: string
      error?: string
    }

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        executionMode: 'cloud',
        blenderPath: cloudUrl,
        blenderVersion: data.blenderVersion || null,
        scriptPath,
        exportedFiles: [],
        previewImages: [],
        durationSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
        stdout: data.stdout || '',
        error: data.error || `Cloud Blender worker returned HTTP ${res.status}`
      }
    }

    const exportedFiles: Array<{ relativePath: string; fullPath: string; sizeKB: number }> = []
    for (const f of data.exportedFiles || []) {
      const safeFile = basename(f.name)
      const fullPath = resolve(modelsDir, safeFile)
      const buf = Buffer.from(f.base64, 'base64')
      writeFileSync(fullPath, buf)
      exportedFiles.push({
        relativePath: `Assets/Models/${safeFile}`,
        fullPath,
        sizeKB: Math.max(1, Math.round(buf.length / 1024))
      })
    }

    const previewImages: Array<{ relativePath: string; fullPath: string; sizeKB: number }> = []
    for (const p of data.previewImages || []) {
      const safeFile = basename(p.name)
      const fullPath = resolve(previewsDir, safeFile)
      const buf = Buffer.from(p.base64, 'base64')
      writeFileSync(fullPath, buf)
      previewImages.push({
        relativePath: `BlenderPreviews/${safeFile}`,
        fullPath,
        sizeKB: Math.max(1, Math.round(buf.length / 1024))
      })
    }

    let savedBlend: string | undefined
    if (data.blendBase64 && saveBlendPath) {
      writeFileSync(saveBlendPath, Buffer.from(data.blendBase64, 'base64'))
      savedBlend = saveBlendPath
    }

    return {
      ok: true,
      executionMode: 'cloud',
      blenderPath: cloudUrl,
      blenderVersion: data.blenderVersion || 'cloud',
      scriptPath,
      blendFilePath: savedBlend || openBlendPath,
      exportedFiles,
      previewImages,
      sceneSummary: data.sceneSummary,
      durationSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
      stdout: data.stdout || ''
    }
  } catch (err) {
    return {
      ok: false,
      executionMode: 'cloud',
      blenderPath: cloudUrl,
      blenderVersion: null,
      scriptPath,
      exportedFiles: [],
      previewImages: [],
      durationSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
      stdout: '',
      error: `Cloud Blender worker unreachable: ${err instanceof Error ? err.message : String(err)}`
    }
  }
}

function resolveBlendPath(scenesDir: string, nameOrPath: string): string {
  const clean = nameOrPath.trim()
  if (/^[a-zA-Z]:[\\/]/.test(clean)) {
    return clean.toLowerCase().endsWith('.blend') ? clean : `${clean}.blend`
  }
  const safe = clean.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/\.blend$/i, '') + '.blend'
  return join(scenesDir, safe)
}

/**
 * Rich, Blender 3.6 / 4.x / 5.x compatible Python studio helper library
 * automatically injected before every agent Blender script.
 */
function buildBlenderPreamble(
  projectRoot: string,
  modelsDir: string,
  scenesDir: string,
  previewsDir: string,
  autoSaveBlendPath?: string
): string {
  const esc = (p: string) => p.replace(/\\/g, '\\\\')
  const autoSaveLine = autoSaveBlendPath
    ? `FRICTIONEER_AUTO_SAVE_BLEND = r"${esc(autoSaveBlendPath)}"`
    : `FRICTIONEER_AUTO_SAVE_BLEND = None`

  return `# Frictioneer Automated Iterative Blender -> Unity 6 Studio Library
import bpy, bmesh, os, math, json
from mathutils import Vector, Euler

FRICTIONEER_PROJECT_ROOT = r"${esc(projectRoot)}"
FRICTIONEER_MODELS_DIR = r"${esc(modelsDir)}"
FRICTIONEER_SCENES_DIR = r"${esc(scenesDir)}"
FRICTIONEER_PREVIEWS_DIR = r"${esc(previewsDir)}"
${autoSaveLine}

for _d in (FRICTIONEER_MODELS_DIR, FRICTIONEER_SCENES_DIR, FRICTIONEER_PREVIEWS_DIR):
    os.makedirs(_d, exist_ok=True)

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def ensure_collection(col_or_name):
    if isinstance(col_or_name, bpy.types.Collection):
        return col_or_name
    name = str(col_or_name or 'Collection')
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col

def link_to_collection(obj, col_or_name):
    col = ensure_collection(col_or_name)
    if obj.name not in col.objects:
        col.objects.link(obj)
    for c in list(obj.users_collection):
        if c != col:
            c.objects.unlink(obj)
    return obj

def create_object(name, mesh, location=(0, 0, 0), rotation_deg=(0, 0, 0), scale=(1, 1, 1), collection=None):
    obj = bpy.data.objects.new(name, mesh)
    if collection is not None:
        link_to_collection(obj, collection)
    else:
        bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.rotation_euler = Euler([math.radians(a) for a in rotation_deg], 'XYZ')
    obj.scale = Vector(scale)
    return obj

def save_scene(filename=None):
    target = FRICTIONEER_AUTO_SAVE_BLEND
    if filename:
        if not filename.lower().endswith('.blend'):
            filename += '.blend'
        target = os.path.join(FRICTIONEER_SCENES_DIR, os.path.basename(filename))
    if not target:
        target = os.path.join(FRICTIONEER_SCENES_DIR, 'scene.blend')
    os.makedirs(os.path.dirname(target), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=target)
    print(f"[FRICTIONEER_BLEND_SAVED] {target}")
    return target

def make_pbr_material(name, base_color=(0.5, 0.5, 0.5, 1.0), metallic=0.0, roughness=0.5, emission_color=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    rgba = base_color if len(base_color) == 4 else (base_color[0], base_color[1], base_color[2], 1.0)
    bsdf.inputs['Base Color'].default_value = rgba
    if 'Metallic' in bsdf.inputs:
        bsdf.inputs['Metallic'].default_value = float(metallic)
    if 'Roughness' in bsdf.inputs:
        bsdf.inputs['Roughness'].default_value = float(roughness)
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = float(alpha)
    if float(alpha) < 0.999 and hasattr(mat, 'blend_method'):
        try:
            mat.blend_method = 'BLEND'
        except Exception:
            pass
    if emission_color is not None:
        ec = emission_color if len(emission_color) == 4 else (emission_color[0], emission_color[1], emission_color[2], 1.0)
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = ec
        elif 'Emission' in bsdf.inputs:
            bsdf.inputs['Emission'].default_value = ec
        if 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = float(emission_strength)
    return mat

def import_asset(file_path, name=None, location=(0, 0, 0), rotation_deg=(0, 0, 0), scale=(1, 1, 1), collection=None):
    full = file_path if os.path.isabs(file_path) else os.path.join(FRICTIONEER_PROJECT_ROOT, file_path)
    if not os.path.exists(full):
        alt = os.path.join(FRICTIONEER_MODELS_DIR, os.path.basename(file_path))
        if os.path.exists(alt):
            full = alt
        else:
            raise FileNotFoundError(f"Asset not found: {full}")
    before = set(bpy.data.objects)
    ext = os.path.splitext(full)[1].lower()
    if ext in ('.glb', '.gltf'):
        bpy.ops.import_scene.gltf(filepath=full)
    elif ext == '.fbx':
        bpy.ops.import_scene.fbx(filepath=full)
    elif ext == '.obj':
        if hasattr(bpy.ops.wm, 'obj_import'):
            bpy.ops.wm.obj_import(filepath=full)
        else:
            bpy.ops.import_scene.obj(filepath=full)
    else:
        raise ValueError(f"Unsupported asset format: {ext}")
    imported = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in imported if o.parent not in imported]
    holder = bpy.data.objects.new(name or os.path.splitext(os.path.basename(full))[0], None)
    bpy.context.scene.collection.objects.link(holder)
    for r in roots:
        r.parent = holder
    holder.location = Vector(location)
    holder.rotation_euler = Euler([math.radians(a) for a in rotation_deg], 'XYZ')
    holder.scale = Vector(scale)
    if collection:
        link_to_collection(holder, collection)
        for o in imported:
            link_to_collection(o, collection)
    return holder

def add_keyframe_action(obj, action_name, frames_dict, push_to_nla=True, loop=True):
    """
    frames_dict: { frame_int: { 'location': (x,y,z), 'rotation_deg': (rx,ry,rz), 'scale': (sx,sy,sz) } }
    Creates a clean Action and optionally pushes it to an NLA track for Unity multi-clip export.
    """
    if obj.animation_data is None:
        obj.animation_data_create()
    action = bpy.data.actions.get(action_name) or bpy.data.actions.new(name=action_name)
    obj.animation_data.action = action
    frames = sorted(frames_dict.keys())
    for f in frames:
        pose = frames_dict[f]
        if 'location' in pose:
            obj.location = Vector(pose['location'])
            obj.keyframe_insert(data_path='location', frame=f)
        if 'rotation_deg' in pose:
            obj.rotation_euler = Euler([math.radians(a) for a in pose['rotation_deg']], 'XYZ')
            obj.keyframe_insert(data_path='rotation_euler', frame=f)
        if 'scale' in pose:
            obj.scale = Vector(pose['scale'])
            obj.keyframe_insert(data_path='scale', frame=f)
    if loop and hasattr(action, 'fcurves'):
        for fc in action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'
    if push_to_nla:
        track = obj.animation_data.nla_tracks.new()
        track.name = action_name
        start_f = frames[0] if frames else 1
        strip = track.strips.new(action_name, int(start_f), action)
        strip.name = action_name
        obj.animation_data.action = None
    return action

def create_building(name, width=12.0, depth=12.0, height=28.0, floors=7, location=(0, 0, 0), wall_mat=None, glass_mat=None, trim_mat=None, collection='City_Buildings'):
    wall_mat = wall_mat or make_pbr_material('City_Concrete', (0.38, 0.39, 0.41, 1.0), 0.05, 0.78)
    glass_mat = glass_mat or make_pbr_material('City_Glass', (0.12, 0.18, 0.24, 1.0), 0.7, 0.12, (0.8, 0.9, 1.0, 1.0), 0.18)
    trim_mat = trim_mat or make_pbr_material('City_Trim', (0.16, 0.17, 0.19, 1.0), 0.35, 0.45)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(location[0], location[1], location[2] + height * 0.5))
    body = bpy.context.active_object
    body.name = name
    body.scale = (width, depth, height)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    body.data.materials.append(wall_mat)
    link_to_collection(body, collection)

    # Recessed glass window bands per floor (instanced mesh data for speed)
    floor_h = height / max(1, floors)
    band_h = floor_h * 0.52
    for i in range(floors):
        z = location[2] + (i + 0.55) * floor_h
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(location[0], location[1], z))
        band = bpy.context.active_object
        band.name = f"{name}_Win_{i}"
        band.scale = (width + 0.08, depth + 0.08, band_h)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        band.data.materials.append(glass_mat)
        band.parent = body
        band.matrix_parent_inverse = body.matrix_world.inverted()
        link_to_collection(band, collection)

    # Roof parapet trim
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(location[0], location[1], location[2] + height + 0.4))
    roof = bpy.context.active_object
    roof.name = f"{name}_Parapet"
    roof.scale = (width + 0.4, depth + 0.4, 0.8)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    roof.data.materials.append(trim_mat)
    roof.parent = body
    roof.matrix_parent_inverse = body.matrix_world.inverted()
    link_to_collection(roof, collection)
    return body

def render_preview_png(filename='preview.png', camera_loc=(45, -45, 32), look_at=(0, 0, 8), res=(960, 540), samples=16):
    if not filename.lower().endswith('.png'):
        filename += '.png'
    out_path = os.path.join(FRICTIONEER_PREVIEWS_DIR, os.path.basename(filename))
    scene = bpy.context.scene
    # Use Workbench or EEVEE Next for fast headless preview
    for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE', 'BLENDER_WORKBENCH'):
        try:
            scene.render.engine = eng
            break
        except Exception:
            pass
    scene.render.resolution_x = int(res[0])
    scene.render.resolution_y = int(res[1])
    scene.render.image_settings.file_format = 'PNG'
    if hasattr(scene, 'eevee') and hasattr(scene.eevee, 'taa_render_samples'):
        scene.eevee.taa_render_samples = int(samples)
    cam_data = bpy.data.cameras.new('Frictioneer_PreviewCam')
    cam_obj = bpy.data.objects.new('Frictioneer_PreviewCam', cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(camera_loc)
    direction = Vector(look_at) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj
    if not any(o.type == 'LIGHT' for o in bpy.data.objects):
        sun_data = bpy.data.lights.new('Frictioneer_Sun', type='SUN')
        sun_data.energy = 3.0
        sun_obj = bpy.data.objects.new('Frictioneer_Sun', sun_data)
        sun_obj.rotation_euler = Euler((math.radians(45), math.radians(15), math.radians(35)), 'XYZ')
        scene.collection.objects.link(sun_obj)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    print(f"[FRICTIONEER_PREVIEW] {out_path}")
    return out_path

def export_unity_fbx(filename, selected_only=False, bake_anim=True):
    if not filename.lower().endswith('.fbx'):
        filename += '.fbx'
    out_path = os.path.join(FRICTIONEER_MODELS_DIR, os.path.basename(filename))
    bpy.ops.export_scene.fbx(
        filepath=out_path,
        use_selection=bool(selected_only),
        apply_scale_options='FBX_SCALE_ALL',
        axis_forward='-Z',
        axis_up='Y',
        bake_space_transform=True,
        bake_anim=bool(bake_anim),
        bake_anim_use_all_actions=True,
        bake_anim_use_nla_strips=True,
        add_leaf_bones=False,
        path_mode='COPY',
        embed_textures=True
    )
    print(f"[FRICTIONEER_EXPORTED] {out_path}")
    return out_path

def export_unity_glb(filename, selected_only=False, export_animations=True):
    if not filename.lower().endswith('.glb'):
        filename += '.glb'
    out_path = os.path.join(FRICTIONEER_MODELS_DIR, os.path.basename(filename))
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=bool(selected_only),
        export_yup=True,
        export_animations=bool(export_animations),
        export_nla_strips=True,
        export_apply=True
    )
    print(f"[FRICTIONEER_EXPORTED] {out_path}")
    return out_path

def print_scene_summary():
    objs = []
    for o in bpy.data.objects[:120]:
        entry = {
            'name': o.name,
            'type': o.type,
            'loc': [round(v, 2) for v in o.location],
            'dim': [round(v, 2) for v in o.dimensions],
        }
        if o.type == 'MESH' and o.data:
            entry['verts'] = len(o.data.vertices)
            entry['polys'] = len(o.data.polygons)
        if o.animation_data and o.animation_data.nla_tracks:
            entry['nla_tracks'] = [t.name for t in o.animation_data.nla_tracks]
        objs.append(entry)
    summary = {
        'blender_version': bpy.app.version_string,
        'object_count': len(bpy.data.objects),
        'collections': [c.name for c in bpy.data.collections],
        'materials': [m.name for m in bpy.data.materials[:40]],
        'actions': [a.name for a in bpy.data.actions[:40]],
        'objects': objs
    }
    print("[FRICTIONEER_SUMMARY_START]" + json.dumps(summary) + "[FRICTIONEER_SUMMARY_END]")

# --- BEGIN AGENT BLENDER SCRIPT ---
`
}

function buildBlenderEpilogue(autoSaveBlendPath?: string): string {
  return `
# --- END AGENT BLENDER SCRIPT ---
if FRICTIONEER_AUTO_SAVE_BLEND:
    save_scene(FRICTIONEER_AUTO_SAVE_BLEND)
print_scene_summary()
`
}

function snapshotMtimes(dir: string): Map<string, number> {
  const m = new Map<string, number>()
  if (!existsSync(dir)) return m
  try {
    for (const f of readdirSync(dir)) {
      try {
        m.set(f, statSync(join(dir, f)).mtimeMs)
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  return m
}

function collectModifiedFiles(
  dir: string,
  relPrefix: string,
  before: Map<string, number>,
  extRegex: RegExp
): Array<{ relativePath: string; fullPath: string; sizeKB: number }> {
  const out: Array<{ relativePath: string; fullPath: string; sizeKB: number }> = []
  if (!existsSync(dir)) return out
  for (const f of readdirSync(dir)) {
    if (!extRegex.test(f)) continue
    const fp = resolve(dir, f)
    try {
      const st = statSync(fp)
      const prev = before.get(f)
      if (prev === undefined || st.mtimeMs > prev) {
        out.push({
          relativePath: `${relPrefix}/${f}`,
          fullPath: fp,
          sizeKB: Math.max(1, Math.round(st.size / 1024))
        })
      }
    } catch {
      // ignore
    }
  }
  return out
}

/**
 * Non-blocking async headless Blender runner with persistent .blend scene iteration,
 * AbortSignal cancellation, preview PNG capture, and automatic scene summary extraction.
 */
export async function runBlenderPythonScript(
  projectRoot: string,
  scriptName: string,
  pythonCode: string,
  options: BlenderRunOptions = {}
): Promise<BlenderRunResult> {
  const t0 = Date.now()
  const safeName = scriptName.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/\.py$/i, '') + '.py'
  const scriptsDir = join(projectRoot, 'BlenderScripts')
  const scenesDir = join(projectRoot, 'BlenderScenes')
  const modelsDir = join(projectRoot, 'Assets', 'Models')
  const previewsDir = join(projectRoot, 'BlenderPreviews')
  mkdirSync(scriptsDir, { recursive: true })
  mkdirSync(scenesDir, { recursive: true })
  mkdirSync(modelsDir, { recursive: true })
  mkdirSync(previewsDir, { recursive: true })

  const openBlendPath = options.blendFile ? resolveBlendPath(scenesDir, options.blendFile) : undefined
  const saveBlendPath = options.saveBlendAs
    ? resolveBlendPath(scenesDir, options.saveBlendAs)
    : openBlendPath

  // Auto-sanitize common Blender 4.x/5.x enum mistakes before running
  const sanitizedCode = pythonCode
    .replace(/\.blend_method\s*=\s*['"]BLENDED['"]/g, ".blend_method = 'BLEND'")
    .replace(/\.shadow_method\s*=\s*['"]NONE['"]/g, '')

  const scriptPath = join(scriptsDir, safeName)
  const fullCode =
    buildBlenderPreamble(projectRoot, modelsDir, scenesDir, previewsDir, saveBlendPath) +
    '\n' +
    sanitizedCode +
    '\n' +
    buildBlenderEpilogue(saveBlendPath)
  writeFileSync(scriptPath, fullCode, 'utf-8')

  const detected = detectBlenderExecutable()
  if (!detected.found || !detected.executablePath) {
    // Hybrid fallback: automatically route to Cloud Blender Worker if configured
    if (options.cloudWorkerUrl) {
      return runBlenderViaCloudWorker(
        options.cloudWorkerUrl,
        safeName,
        pythonCode,
        modelsDir,
        scenesDir,
        previewsDir,
        openBlendPath,
        saveBlendPath,
        scriptPath,
        t0,
        options
      )
    }
    return {
      ok: false,
      executionMode: 'local',
      blenderPath: null,
      blenderVersion: null,
      scriptPath,
      exportedFiles: [],
      previewImages: [],
      durationSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
      stdout: '',
      error:
        'Blender was not found on this PC (and no Cloud Blender Worker is configured). Script was saved to BlenderScripts/' +
        safeName +
        '. Click "Install Blender" in the top bar for a 1-click silent install, or configure a Cloud Blender Worker URL in Settings.'
    }
  }

  const beforeModels = snapshotMtimes(modelsDir)
  const beforePreviews = snapshotMtimes(previewsDir)

  const args: string[] = ['--background']
  if (openBlendPath && existsSync(openBlendPath)) {
    args.push(openBlendPath)
  }
  args.push('--python-exit-code', '1', '--python', scriptPath)

  const timeoutMs = options.timeoutMs ?? 180_000

  return new Promise<BlenderRunResult>((resolvePromise) => {
    const child = spawn(detected.executablePath!, args, {
      cwd: projectRoot,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let stdoutBuf = ''
    let stderrBuf = ''
    let settled = false

    const finish = (ok: boolean, errorMsg?: string) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (options.signal) options.signal.removeEventListener('abort', onAbort)

      const exportedFiles = collectModifiedFiles(
        modelsDir,
        'Assets/Models',
        beforeModels,
        /\.(fbx|glb|gltf|obj)$/i
      )
      const previewImages = collectModifiedFiles(
        previewsDir,
        'BlenderPreviews',
        beforePreviews,
        /\.(png|jpg|jpeg)$/i
      )

      let sceneSummary: Record<string, unknown> | undefined
      const m = stdoutBuf.match(/\[FRICTIONEER_SUMMARY_START\]([\s\S]*?)\[FRICTIONEER_SUMMARY_END\]/)
      if (m) {
        try {
          sceneSummary = JSON.parse(m[1])
        } catch {
          // ignore
        }
      }

      const cleanStdout = stdoutBuf
        .replace(/\[FRICTIONEER_SUMMARY_START\][\s\S]*?\[FRICTIONEER_SUMMARY_END\]/g, '')
        .trim()
        .slice(-5000)

      resolvePromise({
        ok,
        executionMode: 'local',
        blenderPath: detected.executablePath,
        blenderVersion: detected.version,
        scriptPath,
        blendFilePath: saveBlendPath && existsSync(saveBlendPath) ? saveBlendPath : openBlendPath,
        exportedFiles,
        previewImages,
        sceneSummary,
        durationSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
        stdout: cleanStdout,
        error: errorMsg
      })
    }

    const onAbort = () => {
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
      finish(false, 'Blender run aborted by user.')
    }
    if (options.signal) {
      if (options.signal.aborted) {
        onAbort()
        return
      }
      options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const timer = setTimeout(() => {
      try {
        child.kill('SIGTERM')
      } catch {
        // ignore
      }
      finish(false, `Blender script timed out after ${Math.round(timeoutMs / 1000)}s.`)
    }, timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString()
      if (stdoutBuf.length > 200_000) stdoutBuf = stdoutBuf.slice(-150_000)
    })

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString()
      if (stderrBuf.length > 60_000) stderrBuf = stderrBuf.slice(-40_000)
    })

    child.on('error', (err) => {
      finish(false, `Failed to launch Blender: ${err.message}`)
    })

    child.on('close', (code) => {
      if (code === 0) {
        finish(true)
      } else {
        const detail = (stderrBuf || stdoutBuf || `Blender exited with code ${code}`).slice(-2500)
        finish(false, detail)
      }
    })
  })
}

/**
 * Fast inspection of an existing .blend scene so the agent can iterate intelligently
 * without blindly overwriting objects or animations.
 */
export async function inspectBlenderScene(
  projectRoot: string,
  blendFile: string,
  signal?: AbortSignal
): Promise<BlenderRunResult> {
  return runBlenderPythonScript(
    projectRoot,
    '_inspect_scene.py',
    '# Inspection-only pass; epilogue prints structured scene summary.\npass\n',
    { blendFile, timeoutMs: 30_000, signal }
  )
}
