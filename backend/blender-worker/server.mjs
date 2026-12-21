import http from 'node:http'
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { tmpdir } from 'node:os'

const PORT = Number(process.env.PORT || 8095)
const WORKER_KEY = (process.env.FRICTIONEER_WORKER_KEY || '').trim()
const MAX_CONCURRENT_JOBS = Math.max(1, Number(process.env.MAX_CONCURRENT_JOBS || 2))
const JOB_TIMEOUT_MS = Math.max(15_000, Number(process.env.JOB_TIMEOUT_MS || 120_000))

let blenderVersion = 'unknown'
try {
  const out = execFileSync('blender', ['--version'], { stdio: 'pipe', timeout: 5000 }).toString()
  const m = out.match(/Blender\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/i)
  if (m) blenderVersion = m[1]
} catch {
  // will report on health
}

// Lightweight concurrency queue so 2+ jobs on a small Oracle VM never OOM
let activeJobs = 0
const waitQueue = []

function acquireSlot() {
  if (activeJobs < MAX_CONCURRENT_JOBS) {
    activeJobs++
    return Promise.resolve()
  }
  return new Promise((resolve) => waitQueue.push(resolve))
}

function releaseSlot() {
  const next = waitQueue.shift()
  if (next) {
    next()
  } else {
    activeJobs = Math.max(0, activeJobs - 1)
  }
}

function buildPreamble(modelsDir, scenesDir, previewsDir, saveBlendPath) {
  return `# Frictioneer Cloud Headless Blender Worker Preamble
import bpy, bmesh, os, math, json
from mathutils import Vector, Euler

FRICTIONEER_PROJECT_ROOT = r"${modelsDir}"
FRICTIONEER_MODELS_DIR = r"${modelsDir}"
FRICTIONEER_SCENES_DIR = r"${scenesDir}"
FRICTIONEER_PREVIEWS_DIR = r"${previewsDir}"
FRICTIONEER_AUTO_SAVE_BLEND = ${saveBlendPath ? `r"${saveBlendPath}"` : 'None'}

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def ensure_collection(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col

def link_to_collection(obj, col_name):
    col = ensure_collection(col_name)
    if obj.name not in col.objects:
        col.objects.link(obj)
    for c in list(obj.users_collection):
        if c != col:
            c.objects.unlink(obj)
    return obj

def save_scene(filename=None):
    target = FRICTIONEER_AUTO_SAVE_BLEND
    if filename:
        if not filename.lower().endswith('.blend'):
            filename += '.blend'
        target = os.path.join(FRICTIONEER_SCENES_DIR, os.path.basename(filename))
    if not target:
        target = os.path.join(FRICTIONEER_SCENES_DIR, 'scene.blend')
    bpy.ops.wm.save_as_mainfile(filepath=target)
    return target

def make_pbr_material(name, base_color=(0.5, 0.5, 0.5, 1.0), metallic=0.0, roughness=0.5, emission_color=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) or mat.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
    rgba = base_color if len(base_color) == 4 else (base_color[0], base_color[1], base_color[2], 1.0)
    bsdf.inputs['Base Color'].default_value = rgba
    if 'Metallic' in bsdf.inputs: bsdf.inputs['Metallic'].default_value = float(metallic)
    if 'Roughness' in bsdf.inputs: bsdf.inputs['Roughness'].default_value = float(roughness)
    if emission_color is not None:
        ec = emission_color if len(emission_color) == 4 else (emission_color[0], emission_color[1], emission_color[2], 1.0)
        if 'Emission Color' in bsdf.inputs: bsdf.inputs['Emission Color'].default_value = ec
        elif 'Emission' in bsdf.inputs: bsdf.inputs['Emission'].default_value = ec
        if 'Emission Strength' in bsdf.inputs: bsdf.inputs['Emission Strength'].default_value = float(emission_strength)
    return mat

def add_keyframe_action(obj, action_name, frames_dict, push_to_nla=True, loop=True):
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
    if push_to_nla:
        track = obj.animation_data.nla_tracks.new()
        track.name = action_name
        strip = track.strips.new(action_name, int(frames[0] if frames else 1), action)
        strip.name = action_name
        obj.animation_data.action = None
    return action

def export_unity_fbx(filename, selected_only=False, bake_anim=True):
    if not filename.lower().endswith('.fbx'): filename += '.fbx'
    out_path = os.path.join(FRICTIONEER_MODELS_DIR, os.path.basename(filename))
    bpy.ops.export_scene.fbx(
        filepath=out_path, use_selection=bool(selected_only),
        apply_scale_options='FBX_SCALE_ALL', axis_forward='-Z', axis_up='Y',
        bake_space_transform=True, bake_anim=bool(bake_anim),
        bake_anim_use_all_actions=True, bake_anim_use_nla_strips=True,
        add_leaf_bones=False, path_mode='COPY', embed_textures=True
    )
    return out_path

def export_unity_glb(filename, selected_only=False, export_animations=True):
    if not filename.lower().endswith('.glb'): filename += '.glb'
    out_path = os.path.join(FRICTIONEER_MODELS_DIR, os.path.basename(filename))
    bpy.ops.export_scene.gltf(
        filepath=out_path, export_format='GLB', use_selection=bool(selected_only),
        export_yup=True, export_animations=bool(export_animations),
        export_nla_strips=True, export_apply=True
    )
    return out_path

def render_preview_png(filename='preview.png', camera_loc=(45, -45, 32), look_at=(0, 0, 8), res=(960, 540), samples=8):
    # Software Workbench preview on headless CPU VM
    if not filename.lower().endswith('.png'): filename += '.png'
    out_path = os.path.join(FRICTIONEER_PREVIEWS_DIR, os.path.basename(filename))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = max(4, min(16, int(samples)))
    scene.render.resolution_x = min(960, int(res[0]))
    scene.render.resolution_y = min(540, int(res[1]))
    cam_data = bpy.data.cameras.new('Frictioneer_PreviewCam')
    cam_obj = bpy.data.objects.new('Frictioneer_PreviewCam', cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(camera_loc)
    cam_obj.rotation_euler = (Vector(look_at) - cam_obj.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    return out_path

def print_scene_summary():
    summary = {
        'blender_version': bpy.app.version_string,
        'object_count': len(bpy.data.objects),
        'collections': [c.name for c in bpy.data.collections],
        'materials': [m.name for m in bpy.data.materials[:40]],
        'actions': [a.name for a in bpy.data.actions[:40]]
    }
    print("[FRICTIONEER_SUMMARY_START]" + json.dumps(summary) + "[FRICTIONEER_SUMMARY_END]")
`
}

function readJsonBody(req, maxBytes = 35 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > maxBytes) {
        reject(new Error('Payload too large'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, obj) {
  const payload = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload)
  })
  res.end(payload)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, {
      ok: true,
      blenderVersion,
      activeJobs,
      queuedJobs: waitQueue.length,
      maxConcurrentJobs: MAX_CONCURRENT_JOBS
    })
  }

  if (req.method === 'POST' && req.url === '/api/v1/blender/run') {
    if (WORKER_KEY) {
      const provided = req.headers['x-frictioneer-worker-key']
      if (provided !== WORKER_KEY) {
        return sendJson(res, 401, { ok: false, error: 'Unauthorized worker key' })
      }
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: `Invalid JSON: ${err.message}` })
    }

    const pythonCode = String(body.pythonCode || '')
    if (!pythonCode.trim()) {
      return sendJson(res, 400, { ok: false, error: 'pythonCode is required' })
    }

    await acquireSlot()
    const jobDir = mkdtempSync(join(tmpdir(), 'frictioneer-job-'))
    const modelsDir = join(jobDir, 'models')
    const scenesDir = join(jobDir, 'scenes')
    const previewsDir = join(jobDir, 'previews')
    mkdirSync(modelsDir, { recursive: true })
    mkdirSync(scenesDir, { recursive: true })
    mkdirSync(previewsDir, { recursive: true })

    try {
      let openBlendPath = null
      if (body.blendBase64) {
        openBlendPath = join(scenesDir, 'input.blend')
        writeFileSync(openBlendPath, Buffer.from(String(body.blendBase64), 'base64'))
      }
      const saveBlendPath = body.saveBlendName
        ? join(scenesDir, basename(String(body.saveBlendName)))
        : openBlendPath

      const scriptPath = join(jobDir, 'job.py')
      const fullScript =
        buildPreamble(modelsDir, scenesDir, previewsDir, saveBlendPath) +
        '\n' +
        pythonCode +
        '\nif FRICTIONEER_AUTO_SAVE_BLEND:\n    save_scene(FRICTIONEER_AUTO_SAVE_BLEND)\nprint_scene_summary()\n'
      writeFileSync(scriptPath, fullScript, 'utf-8')

      const args = ['--background']
      if (openBlendPath && existsSync(openBlendPath)) args.push(openBlendPath)
      args.push('--python-exit-code', '1', '--python', scriptPath)

      const result = await new Promise((resolveRun) => {
        const child = spawn('blender', args, { stdio: ['ignore', 'pipe', 'pipe'] })
        let out = ''
        let err = ''
        const timer = setTimeout(() => {
          child.kill('SIGTERM')
          resolveRun({ code: 124, out, err: 'Cloud Blender job timed out.' })
        }, JOB_TIMEOUT_MS)

        child.stdout.on('data', (d) => (out += d.toString()))
        child.stderr.on('data', (d) => (err += d.toString()))
        child.on('close', (code) => {
          clearTimeout(timer)
          resolveRun({ code, out, err })
        })
      })

      if (result.code !== 0) {
        return sendJson(res, 422, {
          ok: false,
          blenderVersion,
          stdout: result.out.slice(-2000),
          error: (result.err || result.out || `Exit code ${result.code}`).slice(-2000)
        })
      }

      const exportedFiles = readdirSync(modelsDir)
        .filter((f) => /\.(fbx|glb|gltf|obj)$/i.test(f))
        .map((f) => ({
          name: f,
          base64: readFileSync(join(modelsDir, f)).toString('base64')
        }))

      const previewImages = readdirSync(previewsDir)
        .filter((f) => /\.(png|jpg|jpeg)$/i.test(f))
        .map((f) => ({
          name: f,
          base64: readFileSync(join(previewsDir, f)).toString('base64')
        }))

      let sceneSummary
      const m = result.out.match(/\[FRICTIONEER_SUMMARY_START\]([\s\S]*?)\[FRICTIONEER_SUMMARY_END\]/)
      if (m) {
        try {
          sceneSummary = JSON.parse(m[1])
        } catch {
          // ignore
        }
      }

      const blendBase64 =
        saveBlendPath && existsSync(saveBlendPath)
          ? readFileSync(saveBlendPath).toString('base64')
          : undefined

      return sendJson(res, 200, {
        ok: true,
        blenderVersion,
        exportedFiles,
        previewImages,
        blendBase64,
        sceneSummary,
        stdout: result.out
          .replace(/\[FRICTIONEER_SUMMARY_START\][\s\S]*?\[FRICTIONEER_SUMMARY_END\]/g, '')
          .slice(-3000)
      })
    } finally {
      releaseSlot()
      try {
        rmSync(jobDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
    }
  }

  sendJson(res, 404, { ok: false, error: 'Not found' })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Frictioneer Cloud Blender Worker] listening on :${PORT} (Blender ${blenderVersion}, concurrency=${MAX_CONCURRENT_JOBS})`)
})
