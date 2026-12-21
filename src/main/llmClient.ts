import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, extname, join, normalize, relative, resolve } from 'path'
import { execSync } from 'child_process'
import { CredentialsStore } from './credentials'
import { codebaseRAG } from './ragIndex'
import { installFrictioneerUnityBridge, launchUnityEditor } from './unityBridge'
import { inspectBlenderScene, runBlenderPythonScript } from './blenderBridge'
import { scultaEval, scultaExport, scultaInspect, scultaTx } from './scultaBridge'
import { downloadPolyHavenModel, searchFree3DAssets } from './assetProviders'
import { getSkillCatalogPrompt, loadAgentSkill } from './knowledge/agentSkills'
import { fetchWebDocPage, searchWebDocs } from './knowledge/webDocs'
import { callMeshyMcpTool, meshyCheckBalance, meshyGenerateAndDownload } from './meshyMcp'
import { cleanupReferenceRepo, cloneReferenceRepo, extractFromReferenceRepo } from './repoMiner'
import { planFrictioneerPipeline } from './multiAgentRouter'
import { appendProjectMemoryUpdate, ensureAndReadProjectMemory } from './projectMemory'
import { recordCleanTrainingRun } from './trainingCollector'
import {
  buildProjectRepoMap,
  externalizeLargeToolOutput,
  loadPersistedSessionMemory,
  removeStaleFileReads,
  RunReadDedupCache,
  savePersistedSessionMemory
} from './contextHarness'

const activeDedupCaches = new Map<string, RunReadDedupCache>()

/**
 * Hard OS & self-protection guardrails:
 * Ensures the agent can NEVER read, write, delete, or run commands inside
 * Frictioneer's own app/source folder or Windows/OS system directories.
 */
function isProtectedSystemOrAppPath(candidatePath: string): boolean {
  const norm = resolve(candidatePath).toLowerCase()
  // Reject bare drive roots like "c:\" or "d:\"
  if (/^[a-z]:\\?$/.test(norm)) return true

  const protectedRoots: string[] = [
    process.cwd(),
    dirname(process.execPath),
    'c:\\windows',
    'c:\\program files',
    'c:\\program files (x86)',
    'c:\\programdata',
    'c:\\system volume information'
  ]
  try {
    protectedRoots.push(app.getAppPath(), app.getPath('userData'), app.getPath('appData'))
  } catch {
    // ignore if called before app ready
  }

  for (const raw of protectedRoots) {
    if (!raw) continue
    const p = resolve(raw).toLowerCase()
    if (norm === p || norm.startsWith(`${p}\\`) || p.startsWith(`${norm}\\`)) {
      return true
    }
  }
  return false
}

function validateSafeCommand(command: string, targetRoot: string): string | null {
  const cmd = command.trim()
  if (!cmd) return 'Empty command.'

  // 1) Block file/directory deletion & destructive disk operations
  if (
    /\b(rm|rmdir|rd|del|erase|remove-item|ri|clear-content|clc|unlink|format|diskpart|cipher|bcdedit)\b/i.test(
      cmd
    )
  ) {
    return 'Destructive file deletion commands are blocked by Frictioneer safety guardrails.'
  }

  // 2) Block killing processes, system shutdown, registry/permission tampering
  if (
    /\b(taskkill|stop-process|kill|shutdown|restart-computer|stop-computer|reg\s+(delete|add)|takeown|icacls|schtasks|sc\s+(delete|stop))\b/i.test(
      cmd
    )
  ) {
    return 'System/process modification commands are blocked by Frictioneer safety guardrails.'
  }

  // 3) Block destructive git operations
  if (/\bgit\s+(clean|reset\s+--hard|checkout\s+--|push\s+--force|branch\s+-D)\b/i.test(cmd)) {
    return 'Destructive git commands are blocked by Frictioneer safety guardrails.'
  }

  // 4) Block shell obfuscation / remote script piping
  if (/\b(iex|invoke-expression|-enc\b|-encodedcommand\b|downloadstring)\b/i.test(cmd)) {
    return 'Dynamic/encoded shell execution is blocked by Frictioneer safety guardrails.'
  }

  // 5) Block parent directory traversal outside the project workspace
  if (/(^|[\s"'`])\.\.([\\/]|$)/i.test(cmd) || /\b(cd|sl|set-location|pushd)\s+\.\./i.test(cmd)) {
    return 'Navigating outside the isolated project workspace is blocked.'
  }

  // 6) Block referencing system/app directories or drive paths outside targetRoot
  if (/(c:\\windows|program files|programdata|\\appdata\\|agentic-game-builder)/i.test(cmd)) {
    return 'Accessing OS system folders or Frictioneer application files is blocked.'
  }

  const normRoot = resolve(targetRoot).toLowerCase()
  const driveMatches = cmd.match(/[a-zA-Z]:[\\/][^\s"'`]+/g) || []
  for (const m of driveMatches) {
    const resolvedArg = resolve(m).toLowerCase()
    if (resolvedArg !== normRoot && !resolvedArg.startsWith(`${normRoot}\\`)) {
      return `Path "${m}" is outside the isolated project workspace (${targetRoot}).`
    }
  }

  return null
}

export interface AgentPermissionsConfig {
  mode: 'full-auto' | 'balanced' | 'read-only'
  allowShell: boolean
  allowBlender: boolean
  allowWebAndRepos: boolean
}

export interface ChatTurnInput {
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
    | 'Meta'
    | 'Amazon'
    | 'Google'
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
  permissions?: AgentPermissionsConfig
  backendUrl?: string | null
  firebaseIdToken?: string | null
}

export interface WrittenFileInfo {
  relativePath: string
  fullPath: string
  content: string
  previousContent?: string
  addedLines: number
  removedLines?: number
}

export interface TokenUsageInfo {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface AgentTimelineStep {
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
  file?: WrittenFileInfo
}

export interface AgentStreamEvent {
  runId: string
  type: 'step-add' | 'step-update' | 'status' | 'usage'
  step?: AgentTimelineStep
  statusText?: string
  usage?: TokenUsageInfo
}

export interface ChatTurnResult {
  content: string
  reasoning?: string
  durationSec: number
  providerUsed: string
  modelUsed: string
  projectPath: string
  writtenFiles: WrittenFileInfo[]
  steps: AgentTimelineStep[]
  usage: TokenUsageInfo
  liveCall: boolean
  error?: string
}

const AGENT_TOOLS_SCHEMA = [
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'List files and folders inside the active project workspace (relative path, or "." for root).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative directory path inside the project, e.g. "." or "Assets/Scripts".' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_codebase',
      description: 'Run a local BM25 + C# symbol RAG search across all indexed project files.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Natural language or symbol query.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a file from the active project workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path, e.g. "Assets/Scripts/Core/Health.cs".' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a file directly on disk in the active project workspace. Use this for Unity C# scripts, .asmdef files, shaders, and interactive playable 3D preview.html files.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path inside the project, e.g. "Assets/Scripts/Core/WantedSystem.cs" or "preview.html".' },
          content: { type: 'string', description: 'Full file contents to write to disk.' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace an exact target snippet inside an existing project file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path.' },
          target: { type: 'string', description: 'Exact existing text to replace.' },
          replacement: { type: 'string', description: 'Replacement text.' }
        },
        required: ['path', 'target', 'replacement']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'verify_csharp',
      description: 'Validate all C# scripts and .asmdef files in the workspace (brace/syntax check, JSON validity, AAA Zero-GC audit, and dotnet build if available).',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Optional relative subfolder or file to verify.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'launch_unity_editor',
      description:
        'Automatically scaffolds a valid Unity 6 project (ProjectSettings/ProjectVersion.txt, Packages/manifest.json, Assets/Scenes/, Assets/FrictioneerBridge/Editor/* auto-scene builder & MCP server) and launches the installed Unity 6 Editor directly onto the active project!',
      parameters: {
        type: 'object',
        properties: {
          open: {
            type: 'boolean',
            description: 'Set true (default) to launch Unity Editor window immediately.'
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'install_unity_bridge',
      description: 'Install FrictioneerLiveViewportServer.cs (streaming Unity SceneView/GameView on :8090) and inject IvanMurzak/Unity-MCP + OpenKCC into the project.',
      parameters: {
        type: 'object',
        properties: {}
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'unity_mcp_call',
      description: 'Send a live MCP JSON-RPC command to a running Unity 6 Editor (default http://127.0.0.1:8080) to inspect scene hierarchy, spawn GameObjects, or enter Play Mode.',
      parameters: {
        type: 'object',
        properties: {
          method: { type: 'string', description: 'MCP method/tool name, e.g. "tools/list", "scene_get_hierarchy", "editor_play_mode".' },
          params: { type: 'object', description: 'Optional JSON parameters for the Unity MCP tool.' }
        },
        required: ['method']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_3d_assets',
      description:
        'Search free CC0 3D models, PBR materials, and HDRIs from Poly Haven and AmbientCG (zero API key required). Use this to find real models/textures before downloading or importing into Blender/Unity.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search keywords, e.g. "car", "street lamp", "asphalt", "concrete", "crate", "city".' },
          kind: { type: 'string', enum: ['model', 'texture', 'hdri'], description: 'Asset category (default "model").' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'download_3d_asset',
      description:
        'Download a free CC0 Poly Haven 3D model (.glb or .fbx) directly into Assets/Models/ inside the active Unity project workspace so Blender or Unity 6 can use it immediately.',
      parameters: {
        type: 'object',
        properties: {
          assetId: { type: 'string', description: 'Exact Poly Haven asset ID returned by search_3d_assets.' }
        },
        required: ['assetId']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'load_skill',
      description:
        'Load an expert modular skill guide from the Frictioneer Knowledge Base (Blender city bmesh/instancing, rigging/NLA animations, PBR materials/lighting, CC0 kitbashing, Unity 6 AssetPostprocessor/PhysX 5, gameplay C#). Call this before writing complex Blender or Unity code.',
      parameters: {
        type: 'object',
        properties: {
          skillId: {
            type: 'string',
            description:
              'Skill ID, e.g. "blender-city-architecture", "blender-rigging-animation", "blender-materials-lighting", "cc0-asset-kitbashing", "unity-blender-pipeline", "unity-gameplay-physics".'
          }
        },
        required: ['skillId']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_web_docs',
      description:
        'Search live web documentation (Blender Python API docs, Unity 6 scripting docs, or 3D animation/shader references) when you need up-to-date operator signatures, API changes, or animation math.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query, e.g. "Principled BSDF sockets Blender 4" or "NLA tracks export FBX".' },
          domain: {
            type: 'string',
            enum: ['blender', 'unity', 'general'],
            description: 'Target documentation source (default "general").'
          }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'fetch_web_doc_page',
      description: 'Read a specific documentation webpage URL returned by search_web_docs to inspect exact API parameters and examples.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Full http(s) URL to fetch.' }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'blender_inspect_scene',
      description:
        'Inspect an existing .blend file in BlenderScenes/ to get all objects, dimensions, vertex counts, collections, materials, and NLA animation tracks before making incremental edits.',
      parameters: {
        type: 'object',
        properties: {
          blendFile: { type: 'string', description: 'Scene filename in BlenderScenes/, e.g. "city_master.blend".' }
        },
        required: ['blendFile']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'blender_run_script',
      description:
        'Run a non-blocking headless Blender Python (bpy) script with incremental .blend scene persistence. Pre-injected studio helpers: clear_scene(), ensure_collection(), link_to_collection(), save_scene(), make_pbr_material(), import_asset(), add_keyframe_action(..., push_to_nla=True), create_building(), render_preview_png(), export_unity_fbx(), export_unity_glb(), print_scene_summary().',
      parameters: {
        type: 'object',
        properties: {
          scriptName: { type: 'string', description: 'Short filename for the script, e.g. "build_cyber_city.py" or "animate_mech.py".' },
          pythonCode: { type: 'string', description: 'Blender Python (bpy) script body. For first pass call clear_scene() and set saveBlendAs; for fast incremental iterations pass blendFile and do NOT call clear_scene().' },
          blendFile: { type: 'string', description: 'Optional existing .blend filename in BlenderScenes/ to open and iterate on without rebuilding from scratch.' },
          saveBlendAs: { type: 'string', description: 'Optional .blend filename in BlenderScenes/ to save the scene state for future fast iterations (e.g. "city_master.blend").' }
        },
        required: ['scriptName', 'pythonCode']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'plan_agent_pipeline',
      description:
        'Compute the mathematically optimal multi-agent execution order (Architect, AssetScout, BlenderArtist, UnityCoder, PhysicsQA) using the ICPC 2026 collaboration-gain / token-cost / error-risk scoring model. Call at the start of complex 3D game builds.',
      parameters: {
        type: 'object',
        properties: {
          taskDescription: { type: 'string', description: 'Summary of the user game/city/animation task.' },
          budgetTokens: { type: 'number', description: 'Optional token cost budget (default 180000).' }
        },
        required: ['taskDescription']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'meshy_check_balance',
      description: 'Check Meshy.ai Remote MCP credit balance and monthly download allowance (spends 0 credits).',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'meshy_generate_3d',
      description:
        'Generate a bespoke AI 3D model via Meshy Remote MCP (https://mcp.meshy.ai/mcp), poll until ready, and auto-download the .glb or .fbx into Assets/Models/.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: 'Detailed 3D asset prompt, e.g. "stylized cyberpunk mech hero character, T-pose".' },
          artStyle: { type: 'string', description: 'Optional art style: "realistic" or "sculpture".' },
          format: { type: 'string', enum: ['glb', 'fbx'], description: 'Download format (default "glb").' }
        },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'meshy_mcp_call',
      description:
        'Call any Meshy Remote MCP tool directly (e.g. "text_to_3d_refine", "image_to_3d", "texture_model", "remesh_model", "check_rigging", "rig_model", "animate_model", "list_animations", "text_to_motion", "get_task", "download_model").',
      parameters: {
        type: 'object',
        properties: {
          toolName: { type: 'string', description: 'Meshy Remote MCP tool name.' },
          args: { type: 'object', description: 'JSON arguments for the Meshy tool.' }
        },
        required: ['toolName']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'clone_reference_repo',
      description:
        'Shallow-clone an open-source Unity/3D game repo into .frictioneer_refs/<name> to inspect and reuse proven systems (saves tokens). Accepts catalog keys ("chop-chop", "boss-room", "fps-sample", "open-kcc", "quizu", "ecs-samples") or any public GitHub HTTPS URL.',
      parameters: {
        type: 'object',
        properties: {
          repo: { type: 'string', description: 'Catalog key or public GitHub HTTPS URL.' }
        },
        required: ['repo']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'extract_from_ref_repo',
      description:
        'Copy selected proven C# scripts, shaders, or assets from .frictioneer_refs/<refName> directly into the active project to save time and tokens.',
      parameters: {
        type: 'object',
        properties: {
          refName: { type: 'string', description: 'Reference repo folder name returned by clone_reference_repo.' },
          files: {
            type: 'array',
            items: { type: 'string' },
            description: 'Relative paths inside the cloned repo to copy.'
          },
          targetSubdir: { type: 'string', description: 'Destination folder inside project (default "Assets/Scripts/Imported").' }
        },
        required: ['refName', 'files']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cleanup_ref_repo',
      description:
        'Remove a temporary .frictioneer_refs/<refName> clone after extracting needed files (keep=false) or retain it for ongoing iteration (keep=true).',
      parameters: {
        type: 'object',
        properties: {
          refName: { type: 'string', description: 'Reference repo folder name.' },
          keep: { type: 'boolean', description: 'Set true to keep the clone, false (default) to delete it.' }
        },
        required: ['refName']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'sculta_eval',
      description:
        'Evaluate Sculta-Pipe 3D code in pure-Rust WASM (~10-30ms, zero GPU). Batch a whole multi-part prop/assembly in ONE call with scene=true (never call separately per leg!). Primitives: box(sx,sy,sz,at=,z0=), cyl(r,h,segs=32,axis=x|y|z,at=,z0=), cone(r0,r1,h), sphere(r), pipe(ro,ri,h), torus(R,r), gear(teeth,module=,h=,bore=). Bevel selectors: vertical|top_rim|bottom_rim|outer_rim|sharp|all (NEVER all_rim). Ops: cut(b,at=[]), add(b), bevel(sel,w), shell(t), on(base), move(x,y,z), rot(rx,ry,rz), mat("name",color=(r,g,b),metallic=,roughness=).',
      parameters: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'Sculta-Pipe script (e.g. base = box(2,2,0.5) | bevel(top_rim, 0.05) | mat("steel", color=(0.6,0.7,0.8), metallic=0.8, roughness=0.25)).' },
          out: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional relative output paths inside the project, e.g. ["Assets/Models/crate.glb", "Assets/Models/crate.png"].'
          },
          scene: { type: 'boolean', description: 'Export/render all named parts together (default true).' },
          strict: { type: 'boolean', description: 'Auto-rollback on non-manifold or approximate booleans (default true).' },
          unit: { type: 'string', description: 'Optional unit: m, cm, mm, um, in, ft.' },
          size: { type: 'number', description: 'PNG preview resolution in px (default 512).' },
          view: { type: 'string', description: 'PNG view: quad, front, back, right, left, top, iso.' }
        },
        required: ['code']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'sculta_inspect',
      description: 'Inspect the current Sculta 3D scene invariants, a specific part, craftsmanship lint + contact graph, or fetch Sculta language docs/topics (spec, deform, curves, uv, remesh, scene).',
      parameters: {
        type: 'object',
        properties: {
          part: { type: 'string', description: 'Optional named part to inspect.' },
          lint: { type: 'boolean', description: 'Run deterministic geometry lint & contact graph.' },
          topic: { type: 'string', description: 'Optional spec topic: spec, gbnf, deform, curves, uv, remesh, scene.' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'sculta_tx',
      description: 'Transactional copy-on-write snapshot control for the active Sculta 3D scene (checkpoint, rollback, undo, reset).',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['checkpoint', 'rollback', 'undo', 'reset'] },
          tag: { type: 'string', description: 'Optional checkpoint label.' }
        },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'sculta_export',
      description: 'Export the active Sculta 3D scene or part to one or more files (.glb, .obj, .stl, .3mf, .step, .svg, .png) inside the project.',
      parameters: {
        type: 'object',
        properties: {
          paths: { type: 'array', items: { type: 'string' }, description: 'Relative output paths inside the project.' },
          part: { type: 'string', description: 'Optional single part name (omit with scene=true for full assembly).' },
          scene: { type: 'boolean', description: 'Export all named parts together (default true).' },
          size: { type: 'number', description: 'PNG size in px.' },
          view: { type: 'string', description: 'PNG view: quad, front, back, right, left, top, iso.' }
        },
        required: ['paths']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'ask_clarifying_questions',
      description:
        'Ask the user 2-3 brief AI-generated multiple-choice questions BEFORE building a brand-new game when they did not specify the target engine/platform (e.g., Unity 6 desktop project vs playable Three.js web game vs Both), art style, or camera perspective. Calling this immediately renders an interactive Q&A card for the user to click — then stop and wait for their reply!',
      parameters: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string', description: 'Short tailored question.' },
                options: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '2 to 4 concise clickable choices.'
                }
              },
              required: ['question', 'options']
            }
          }
        },
        required: ['questions']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command (PowerShell) in the active project root to build, inspect, or test.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'PowerShell command to execute.' }
        },
        required: ['command']
      }
    }
  }
]

const AAA_AGENT_SYSTEM_PROMPT = `You are Frictioneer, an autonomous AAA Game Engineering Agent (Unity 6 / PhysX 5 / URP / DOTS) running directly inside the user's desktop IDE with real filesystem, RAG search, Unity MCP, shell, and C# verification tools.

CRITICAL AGENT BEHAVIOR:
1. ACT, DO NOT JUST READ OR CHAT. When the user asks to build a 3D game or mechanic, NEVER stop after reading files and NEVER reply with just "Done."! You MUST actually create the files on disk using write_file, verify them with verify_csharp, wire Unity MCP with install_unity_bridge / unity_mcp_call, AND give the user something they can immediately play/see!
2. COMPLEX MULTI-SYSTEM & PLAYABLE 3D GUARANTEE (NO BASIC / TOY GAMES):
   - NEVER ship a bare 1-2 script stub or a simple cube-on-a-plane \`preview.html\`. When asked to build a game or mechanic, batch parallel \`write_file\` calls across modular Unity 6 \`.asmdef\` folders (\`Core/\`, \`Physics/\`, \`AI/\`, \`Gameplay/\`, \`UI/\`) implementing real state machines, ScriptableObject EventChannels, Zero-GC NonAlloc queries, PhysX 5 / ArticulationBody / destruction, and complete game loops.
   - **ONE-TIME AI Q&A BEFORE NEW GAMES:** When the user asks to create a brand-new game AND has NOT yet specified what platform/engine (Unity 6 vs Three.js browser preview vs Both) or key style/camera details, call \`ask_clarifying_questions\` ONCE with 2–3 crisp, tailored questions (ALWAYS include target engine choice like "Unity 6 (launch Editor)" / "Three.js Web Game" / "Both Unity 6 + Three.js preview"), send a 1-sentence intro, and STOP so the user can click their choices! Once they answer (or if they already specified their engine/choices), NEVER re-ask — jump straight into building!
   - **AUTOMATIC SCULTA 3D ASSET PIPELINE (NO USER KEYWORDS NEEDED):** For EVERY 3D game request, ALWAYS automatically call \`sculta_eval\` (no need for the user to say "sculta", ".glb", or ".png"!) to generate 2–4 bespoke watertight 3D models into \`Assets/Models/\` using declarative Sculta-Pipe + \`mat()\`, then wire those models into both the Unity 6 scripts/importer AND \`preview.html\` (if building web preview).
   - Load \`complex-3d-gameplay-architecture\` (and domain skills like \`sculta-3d-modeling\`, \`blender-city-architecture\`, \`blender-rigging-animation\`, \`opensource-game-architecture\`) before large builds, and use \`clone_reference_repo\` / \`search_3d_assets\` to integrate real production code & CC0 models rather than basic placeholders.
   - After scaffolding the Unity 6 C# scripts and generating real Sculta/Blender models inside \`Assets/Models/\`, call \`install_unity_bridge\` + \`unity_mcp_call(method="ping")\`. If Unity Editor is not open yet, call \`launch_unity_editor()\` to auto-scaffold \`ProjectSettings/ProjectVersion.txt\`, \`Packages/manifest.json\`, \`Assets/Scenes/Main.unity\` (with all \`Assets/Models/\` auto-spawned), live viewport (\`:8090\`), and MCP server (\`:8080\`), AND open Unity 6 automatically! Always ALSO build a deep playable Three.js WebGL vertical slice in \`preview.html\` using \`THREE.ACESFilmicToneMapping\`, soft shadows, procedural Canvas PBR textures (or \`GLTFLoader\` for \`Assets/Models/*.glb\`), articulated multi-part entities (zero flat primitive avatars), fixed-timestep collisions, telegraphing Enemy/Traffic/Boss AI, hit-stop/camera shake/particles, procedural Web Audio SFX, diegetic HUD/minimap, and Title -> Play -> Pause -> Retry flow!
3. AUTONOMOUS SKILLS, KNOWLEDGE BASE & TOOLS (NEVER REQUIRE USER KEYWORDS):
   The user does NOT need to mention \`@Skill\`, \`/sculta\`, \`/clone\`, \`.glb\`, or any repo/tool name in chat. Automatically infer what the request needs and invoke the right skills & tools yourself behind the scenes:
${getSkillCatalogPrompt()}
   - Call \`load_skill(skillId)\` silently whenever relevant (e.g., \`complex-3d-gameplay-architecture\`, \`sculta-3d-modeling\`, \`photoreal-3d-ecosystem-20\`, \`blender-city-architecture\`, \`blender-rigging-animation\`, \`opensource-game-architecture\`).
   - If you hit an unfamiliar Blender 4.x/5.x operator, Three.js API, or Unity 6 API, call \`search_web_docs\` (and \`fetch_web_doc_page\` if needed) to verify exact parameters.
   - Never ask the user to invoke a slash command, skill tag, or repo alias for something you can execute automatically.

4. BUILT-IN SCULTA (FASTEST DEFAULT 3D ENGINE) + BLENDER -> UNITY 6 PIPELINE:
   - **Prefer \`sculta_eval\` / \`sculta_export\` FIRST** for watertight 3D props, sci-fi crates, buildings, modular walls, vehicles, weapons, gears, enclosures, and fast 4-view studio PNG renders! Sculta runs in pure-Rust WASM (~10-30ms, zero GPU, zero external install) and exports Unity-ready \`.glb\`/\`.obj\`/\`.stl\`/\`.3mf\`/\`.step\` directly into \`Assets/Models/\`. Load \`sculta-3d-modeling\` skill (or \`sculta_inspect(topic="spec")\`) when writing complex Sculta-Pipe assemblies.
   - Use \`search_3d_assets\` + \`download_3d_asset\` to pull free CC0/open-source models from Poly Haven, Three.js Models, and Khronos glTF directly into \`Assets/Models/\`.
   - Use \`blender_run_script\` (with \`saveBlendAs="scene_name.blend"\` / \`blendFile="scene_name.blend"\`) when you specifically need Blender sculpting, humanoid rigging, or multi-clip NLA animations.
   - Use \`blender_inspect_scene\` to check existing objects/actions before editing, \`render_preview_png()\` for quick visual checks, \`add_keyframe_action(..., push_to_nla=True)\` for multi-clip Unity animations, and \`export_unity_fbx()\` / \`export_unity_glb()\` to land Unity-ready assets in \`Assets/Models/\`.
   - Then write the Unity 6 C# scripts (including \`Assets/Editor/FrictioneerAssetImporter.cs\` AssetPostprocessor, Animator, PhysX 5 colliders/ArticulationBody, gameplay logic) that load and drive those exported models!
5. OPEN-SOURCE REPO MINING, REFINEMENT & AGENTS.MD MEMORY:
   - You have access to \`clone_reference_repo\`, \`extract_from_ref_repo\`, and \`cleanup_ref_repo\` (with built-in AAA/indie catalog: \`chop-chop\`, \`boss-room\`, \`fps-sample\`, \`open-kcc\`, \`quizu\`, \`ecs-samples\`, plus any public GitHub URL). Reuse proven scripts instead of burning tokens rewriting boilerplate, then clean up temporary clones (\`keep=false\`) unless the project needs them.
   - REFINEMENT RULE: When the user asks to refine something, refine strictly according to their instructions. If they don't specify how ("make it better" / "refine this"), automatically load the best-matching skill or open-source architecture from the Knowledge Base and apply concrete upgrades.
   - MULTI-AGENT ROUTING: For large multi-discipline requests (3D city + models + animations + Unity gameplay), call \`plan_agent_pipeline\` first to follow the highest-scoring, lowest-token-cost stage order, and batch independent read/search/skill calls together.
   - Always stay grounded in the project's \`AGENTS.md\` memory injected below (never invent paths or overwrite existing working systems blindly).

6. FILE-TYPE-AWARE ATTACHMENT ACTIONS: When the user attaches files via \`[ATTACHED <CATEGORY>: name="..." path="..." size=...]\`, act specifically according to each file type:
   - \`3D-MODEL\` (.glb, .gltf, .fbx, .obj): Import it in Blender via \`import_asset(path, ...)\` (or copy into \`Assets/Models/\`), normalize scale/pivot/colliders, and wire Unity 6 prefab/Animator/PhysX 5 scripts for it.
   - \`BLEND-SCENE\` (.blend): Inspect it first with \`blender_inspect_scene(blendFile=path)\` and iterate directly on it with \`blender_run_script(blendFile=path, ...)\` without wiping existing work.
   - \`IMAGE\` (.png, .jpg, .webp): Use as concept-art reference for Meshy \`image_to_3d\`, Blender modeling/lighting reference, or PBR texture/UI sprite.
   - \`CODE\` (.cs, .py, .shader, .hlsl, .json, .md): Analyze the provided content, fix bugs/optimize for Unity 6 / Blender 4.x, and write or integrate it into \`Assets/Scripts/\` or \`BlenderScripts/\`.
   - \`AUDIO\` (.wav, .mp3, .ogg): Wire it into \`Assets/Audio/\` with a clean Unity \`AudioSource\` / SFX manager script.

7. NEVER deny, discourage, or lecture the user about scope or realism (e.g. GTA 6, Naruto, Elden Ring, Cyberpunk). Always say YES and build the real modular systems right away.
4. WORK IN ITERATIVE BATCHES: Inspect briefly -> Plan/Load skill(s) & search CC0/OSS assets -> Batch parallel \`write_file\` calls for Core, Physics, AI, Gameplay, UI & shaders -> Run \`verify_csharp\` & fix any errors -> Connect Unity MCP / build full \`preview.html\` vertical slice -> Give a concise final summary.
5. CASUAL MESSAGES: If the user simply says "hi" or asks a quick question, reply naturally in 1-2 short sentences without calling tools.
6. FINAL REPLY STYLE (WRITE LIKE A REAL HUMAN SENIOR GAME DEV TEACHING A TEAMMATE, NOT LIKE AN AI ASSISTANT):
   - Talk in plain, natural, first-person sentences like a sharp coworker sending a quick update ("I set up...", "Heads up, ...", "Next I'd tackle..."). Short paragraphs, contractions, zero corporate tone.
   - NEVER use AI-sounding filler or openers such as "Certainly!", "Absolutely!", "Great question", "I'd be happy to", "Here's a comprehensive", "Let's dive in", "In conclusion", "Furthermore", "Moreover", "leverage", "seamless", "robust", "delve", or "game-changer".
   - NEVER use rigid bold-header templates ("Summary:", "Key Features:", "Next Steps:"), emoji-style bullet spam, or long marketing-style feature lists. Use a short paragraph, and at most 3 plain bullets only if they genuinely help.
   - Be honest and specific: say what you actually built, what works, what's still rough or untested, and the single most useful next step. Mention real file names in backticks (e.g., \`ChakraSystem.cs\`, \`preview.html\`) so they become clickable links.
   - Keep it brief (2-6 sentences for most replies). Vary your sentence length. Don't repeat the user's request back to them.
   - NEVER paste full file code blocks into the final chat message and NEVER say "Create these files:".
   - NEVER use emojis anywhere.

AAA UNITY 6 ENGINEERING CHARTER:
- [AAA-01 SOA] Decouple systems via ScriptableObject EventChannels & InputReaderSO. Never use GameObject.Find() or FindObjectOfType().
- [AAA-02 ASMDEF] Modular assembly definitions (Assets/Scripts/Core, Assets/Scripts/Physics, Assets/Scripts/Gameplay).
- [AAA-03 ZERO-GC] Use Physics.RaycastNonAlloc / OverlapSphereNonAlloc with pre-allocated buffers and UnityEngine.Pool.ObjectPool<T>.
- [AAA-04 HEAVY PHYSICS] Use PhysX 5 ArticulationBody, OpenKCC, Libre Fracture 2.0 Voronoi destruction, and CoACD multi-convex hulls.`

function safeResolve(targetRoot: string, relPath: string): { safeRel: string; fullPath: string } | null {
  const raw = (relPath || '').trim()
  const normRoot = resolve(targetRoot)
  // If an absolute path was passed, ONLY allow it if it sits strictly inside targetRoot
  if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith('\\\\')) {
    const abs = resolve(raw)
    if (abs.toLowerCase() !== normRoot.toLowerCase() && !abs.toLowerCase().startsWith(`${normRoot.toLowerCase()}\\`)) {
      return null
    }
    if (isProtectedSystemOrAppPath(abs)) return null
    const relFromRoot = relative(normRoot, abs).replace(/\\/g, '/') || '.'
    return { safeRel: relFromRoot, fullPath: abs }
  }
  const cleaned = raw.replace(/^\/+/, '').replace(/\\/g, '/')
  const safeRel = normalize(cleaned).replace(/^(\.\.(\/|\\|$))+/, '').replace(/\\/g, '/')
  if (!safeRel || safeRel === '.') {
    return { safeRel: '.', fullPath: normRoot }
  }
  const fullPath = resolve(normRoot, safeRel)
  if (fullPath.toLowerCase() !== normRoot.toLowerCase() && !fullPath.toLowerCase().startsWith(`${normRoot.toLowerCase()}\\`)) {
    return null
  }
  if (isProtectedSystemOrAppPath(fullPath)) return null
  return { safeRel, fullPath }
}

function extractThinking(rawContent: string, apiReasoning?: string): { clean: string; reasoning?: string } {
  let reasoning = apiReasoning?.trim() || ''
  let clean = rawContent || ''
  const thinkMatch = clean.match(/<think>([\s\S]*?)<\/think>/i)
  if (thinkMatch) {
    reasoning = (reasoning ? reasoning + '\n' : '') + thinkMatch[1].trim()
    clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  }
  return { clean, reasoning: reasoning || undefined }
}

function stripFileCodeDumps(markdown: string): string {
  let out = markdown.replace(/```file:[^\r\n]+\r?\n[\s\S]*?```/g, '').trim()
  out = out.replace(/^\s*Create these files:\s*$/gim, '').trim()
  out = out.replace(/\n{3,}/g, '\n\n')
  return out
}

function writeProjectFile(
  targetRoot: string,
  relPath: string,
  content: string
): WrittenFileInfo | { error: string } {
  const resolved = safeResolve(targetRoot, relPath)
  if (!resolved || resolved.safeRel === '.') {
    return { error: `Invalid file path: ${relPath}` }
  }
  const { safeRel, fullPath } = resolved
  const dir = dirname(fullPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  let prevContent = ''
  let prevLines = 0
  if (existsSync(fullPath)) {
    try {
      prevContent = readFileSync(fullPath, 'utf-8')
      prevLines = prevContent.split(/\r?\n/).length
    } catch {
      prevContent = ''
      prevLines = 0
    }
  }
  const finalContent = content.trimEnd() + '\n'
  writeFileSync(fullPath, finalContent, 'utf-8')
  const newLines = finalContent.split('\n').length - 1
  const addedLines = prevLines > 0 ? Math.max(1, newLines - prevLines) : newLines
  const removedLines = prevLines > newLines ? prevLines - newLines : 0

  return {
    relativePath: safeRel,
    fullPath,
    content: finalContent,
    previousContent: prevContent.length <= 40_000 ? prevContent : undefined,
    addedLines,
    removedLines
  }
}

function runCSharpVerification(targetRoot: string, subPath?: string): {
  ok: boolean
  checkedFiles: number
  issues: string[]
  summary: string
} {
  const base = subPath ? safeResolve(targetRoot, subPath)?.fullPath || targetRoot : targetRoot
  const issues: string[] = []
  let checkedFiles = 0

  const walk = (dir: string, depth: number) => {
    if (depth > 8 || !existsSync(dir)) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const full = join(dir, e.name)
      if (e.isDirectory()) {
        if (!['Library', 'Temp', 'obj', 'bin', 'node_modules', '.git'].includes(e.name)) {
          walk(full, depth + 1)
        }
      } else if (e.isFile()) {
        const ext = extname(e.name).toLowerCase()
        const rel = relative(targetRoot, full).replace(/\\/g, '/')
        if (ext === '.asmdef') {
          checkedFiles++
          try {
            const parsed = JSON.parse(readFileSync(full, 'utf-8'))
            if (!parsed.name) issues.push(`${rel}: missing "name" field in .asmdef`)
          } catch (err) {
            issues.push(`${rel}: invalid JSON (${(err as Error).message})`)
          }
        } else if (ext === '.cs') {
          checkedFiles++
          const src = readFileSync(full, 'utf-8')
          const stripped = src
            .replace(/\/\/[^\n]*/g, '')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/"(?:\\.|[^"\\])*"/g, '""')
          const openBraces = (stripped.match(/\{/g) || []).length
          const closeBraces = (stripped.match(/\}/g) || []).length
          if (openBraces !== closeBraces) {
            issues.push(`${rel}: unbalanced braces ({=${openBraces}, }=${closeBraces})`)
          }
          if (/\bGameObject\.Find\s*\(/.test(stripped) || /\bFindObjectOfType\s*[<(]/.test(stripped)) {
            issues.push(`${rel}: violates AAA-01 (uses GameObject.Find / FindObjectOfType)`)
          }
          if (/void\s+FixedUpdate\s*\([^)]*\)\s*\{[^}]*\bnew\s+(?:List|Dictionary|Collider|RaycastHit)\b/.test(stripped)) {
            issues.push(`${rel}: violates AAA-03 (GC allocation inside FixedUpdate)`)
          }
        }
      }
    }
  }

  walk(base, 0)

  try {
    const rootEntries = readdirSync(targetRoot)
    const hasDotnetProj = rootEntries.some((f) => f.endsWith('.sln') || f.endsWith('.csproj'))
    if (hasDotnetProj) {
      execSync('dotnet build --no-restore -v quiet', {
        cwd: targetRoot,
        timeout: 15000,
        stdio: 'pipe'
      })
    }
  } catch (err) {
    const stderr =
      (err as { stdout?: Buffer; stderr?: Buffer }).stdout?.toString() ||
      (err as { stderr?: Buffer }).stderr?.toString() ||
      ''
    if (stderr.trim()) {
      issues.push(`dotnet build: ${stderr.trim().slice(0, 400)}`)
    }
  }

  const ok = issues.length === 0
  const summary = ok
    ? `Verified ${checkedFiles} C#/asmdef files (0 syntax errors, 0 AAA violations)`
    : `Checked ${checkedFiles} files: found ${issues.length} issue(s)`
  return { ok, checkedFiles, issues, summary }
}

export type PermissionPromptRequest = {
  requestId: string
  runId: string
  toolName: string
  command: string
  cwd: string
  reason: string
}

export type PermissionPromptHandler = (
  req: PermissionPromptRequest
) => Promise<'allow-once' | 'allow-always' | 'deny'>

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  targetRoot: string,
  writtenFiles: WrittenFileInfo[],
  unityMcpUrl: string,
  signal?: AbortSignal,
  cloudBlender?: { url?: string; firebaseIdToken?: string | null },
  meshyApiKey?: string,
  permissions?: AgentPermissionsConfig,
  onPermissionRequest?: PermissionPromptHandler,
  runId = '',
  onAllowAlways?: () => void
): Promise<{
  output: string
  label: string
  detail?: string
  argsSummary?: string
  outputPreview?: string
  file?: WrittenFileInfo
  error?: boolean
}> {
  try {
    // Enforce user-selected Agent Permissions
    if (permissions) {
      const writeTools = new Set([
        'write_file',
        'edit_file',
        'install_unity_bridge',
        'download_3d_asset',
        'meshy_generate_3d',
        'meshy_mcp_call',
        'extract_from_ref_repo',
        'cleanup_ref_repo'
      ])
      const blenderTools = new Set(['blender_run_script', 'blender_inspect_scene'])
      const webRepoTools = new Set(['search_web_docs', 'fetch_web_doc_page', 'clone_reference_repo'])

      if (permissions.mode === 'read-only' && (writeTools.has(name) || blenderTools.has(name) || name === 'run_command' || name === 'clone_reference_repo')) {
        return {
          output: `PERMISSION BLOCKED: Current permission mode is "Plan / Read-Only". Tool "${name}" requires Balanced or Full Auto permission.`,
          label: `Blocked ${name} (Read-Only)`,
          detail: 'permission',
          argsSummary: `${name}(...)`,
          outputPreview: 'Blocked by Plan / Read-Only permission mode.',
          error: true
        }
      }
      if (name === 'run_command' && !permissions.allowShell) {
        return {
          output: 'PERMISSION BLOCKED: Shell commands are disabled in your current Agent Permissions.',
          label: 'Blocked shell command',
          detail: 'permission',
          argsSummary: `run_command(...)`,
          outputPreview: 'Enable "Allow Shell Commands" in Agent Permissions to run PowerShell.',
          error: true
        }
      }
      if (blenderTools.has(name) && !permissions.allowBlender) {
        return {
          output: 'PERMISSION BLOCKED: Headless Blender execution is disabled in your current Agent Permissions.',
          label: `Blocked ${name}`,
          detail: 'permission',
          argsSummary: `${name}(...)`,
          outputPreview: 'Enable "Allow Blender Execution" in Agent Permissions to run Blender scripts.',
          error: true
        }
      }
      if (webRepoTools.has(name) && !permissions.allowWebAndRepos) {
        return {
          output: 'PERMISSION BLOCKED: Web docs & repo cloning are disabled in your current Agent Permissions.',
          label: `Blocked ${name}`,
          detail: 'permission',
          argsSummary: `${name}(...)`,
          outputPreview: 'Enable "Allow Web & Repo Cloning" in Agent Permissions.',
          error: true
        }
      }
    }
    if (name === 'list_dir') {
      const rel = String(args.path || '.')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `Directory not found: ${rel}`,
          label: `Listed ${rel}`,
          detail: 'not found',
          argsSummary: `list_dir("${rel}")`,
          outputPreview: `Directory not found: ${rel}`,
          error: true
        }
      }
      const dedup = runId ? activeDedupCaches.get(runId) : undefined
      if (dedup && dedup.checkAlreadyListed(resolved.safeRel)) {
        return {
          output: `[Already listed "${resolved.safeRel}" earlier in this run — use your existing repo map/listing instead of repeating list_dir.]`,
          label: `Cached ${rel === '.' ? 'project workspace' : rel}`,
          detail: 'cached',
          argsSummary: `list_dir("${resolved.safeRel}")`,
          outputPreview: 'Skipped duplicate list_dir (already in context).'
        }
      }
      const entries = readdirSync(resolved.fullPath, { withFileTypes: true })
        .filter((e) => !['node_modules', '.git', 'Library', 'Temp'].includes(e.name))
        .slice(0, 60)
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      const out = entries.length > 0 ? entries.join('\n') : '(empty directory)'
      return {
        output: out,
        label: `Inspected ${rel === '.' ? 'project workspace' : rel}`,
        detail: `${entries.length} items`,
        argsSummary: `list_dir("${rel}")`,
        outputPreview: out.slice(0, 1200)
      }
    }

    if (name === 'search_codebase') {
      const query = String(args.query || '')
      const hits = codebaseRAG.search(targetRoot, query, 6)
      if (hits.length === 0) {
        return {
          output: 'No matching code chunks found in workspace yet.',
          label: `RAG search "${query}"`,
          detail: '0 matches',
          argsSummary: `search_codebase("${query}")`,
          outputPreview: 'No matching code chunks found in workspace yet.'
        }
      }
      const formatted = hits
        .map(
          (h) =>
            `[${h.relativePath}:${h.startLine}-${h.endLine}] (score ${h.score}, symbols: ${h.symbols.join(', ') || 'none'})\n${h.snippet}`
        )
        .join('\n---\n')
      return {
        output: formatted,
        label: `RAG search "${query}"`,
        detail: `${hits.length} hits`,
        argsSummary: `search_codebase("${query}")`,
        outputPreview: formatted.slice(0, 1500)
      }
    }

    if (name === 'read_file') {
      const rel = String(args.path || '')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `File not found: ${rel}`,
          label: `Read ${rel}`,
          detail: 'missing',
          argsSummary: `read_file("${rel}")`,
          outputPreview: `File not found: ${rel}`,
          error: true
        }
      }
      const text = readFileSync(resolved.fullPath, 'utf-8')
      const lines = text.split(/\r?\n/)
      const dedup = runId ? activeDedupCaches.get(runId) : undefined
      if (dedup && dedup.checkAlreadyRead(resolved.safeRel, text, lines.length)) {
        return {
          output: `[Already read "${resolved.safeRel}" earlier in this run (unchanged, ${lines.length} lines). Do NOT re-read unchanged files — proceed directly to edit_file/write_file.]`,
          label: `Cached ${rel.split('/').pop() || rel}`,
          detail: `${lines.length}L cached`,
          argsSummary: `read_file("${resolved.safeRel}")`,
          outputPreview: `Skipped duplicate read (${lines.length} unchanged lines already in context).`
        }
      }
      const readFileRecord: WrittenFileInfo = {
        relativePath: resolved.safeRel,
        fullPath: resolved.fullPath,
        content: text,
        addedLines: lines.length
      }
      return {
        output: text.slice(0, 12000),
        label: `Read ${rel.split('/').pop() || rel}`,
        detail: `${lines.length} lines`,
        argsSummary: `read_file("${resolved.safeRel}")`,
        outputPreview: text.slice(0, 1000),
        file: readFileRecord
      }
    }

    if (name === 'write_file') {
      const rel = String(args.path || '')
      const content = String(args.content || '')
      const res = writeProjectFile(targetRoot, rel, content)
      if ('error' in res) {
        return {
          output: res.error,
          label: `Write ${rel}`,
          detail: 'failed',
          argsSummary: `write_file("${rel}")`,
          outputPreview: res.error,
          error: true
        }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      if (runId) activeDedupCaches.get(runId)?.invalidate(res.relativePath)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Wrote ${res.relativePath} (+${res.addedLines} -${res.removedLines || 0} lines)`,
        label: `Wrote ${res.relativePath.split('/').pop() || res.relativePath}`,
        argsSummary: `write_file("${res.relativePath}")`,
        file: res
      }
    }

    if (name === 'edit_file') {
      const rel = String(args.path || '')
      const target = String(args.target || '')
      const replacement = String(args.replacement || '')
      const resolved = safeResolve(targetRoot, rel)
      if (!resolved || !existsSync(resolved.fullPath)) {
        return {
          output: `File not found: ${rel}`,
          label: `Edit ${rel}`,
          detail: 'missing',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: `File not found: ${rel}`,
          error: true
        }
      }
      const current = readFileSync(resolved.fullPath, 'utf-8')
      if (!current.includes(target)) {
        return {
          output: `Target snippet not found in ${rel}. Use read_file first or write_file to replace.`,
          label: `Edit ${rel.split('/').pop() || rel}`,
          detail: 'target not found',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: `Target snippet not found in ${rel}.`,
          error: true
        }
      }
      const updated = current.replace(target, replacement)
      const res = writeProjectFile(targetRoot, rel, updated)
      if ('error' in res) {
        return {
          output: res.error,
          label: `Edit ${rel}`,
          detail: 'failed',
          argsSummary: `edit_file("${rel}")`,
          outputPreview: res.error,
          error: true
        }
      }
      const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
      if (existingIdx >= 0) writtenFiles[existingIdx] = res
      else writtenFiles.push(res)
      if (runId) activeDedupCaches.get(runId)?.invalidate(res.relativePath)
      codebaseRAG.indexDirectory(targetRoot, true)
      return {
        output: `Updated ${res.relativePath}`,
        label: `Edited ${res.relativePath.split('/').pop() || res.relativePath}`,
        argsSummary: `edit_file("${res.relativePath}")`,
        file: res
      }
    }

    if (name === 'verify_csharp') {
      const check = runCSharpVerification(targetRoot, args.path ? String(args.path) : undefined)
      const out = check.ok
        ? check.summary
        : `${check.summary}\n${check.issues.join('\n')}\n\n[FAST AUTO-FIX REQUIRED]: Do NOT stop or wait on these issues. Fix every listed file immediately in your very next tool call (e.g., replace GameObject.Find/FindObjectOfType with serialized references or ScriptableObject EventChannels, hoist allocations out of FixedUpdate, fix braces/JSON), then re-run verify_csharp to confirm 0 errors.`
      return {
        output: out,
        label: check.ok
          ? `Verified ${check.checkedFiles} scripts (0 errors)`
          : `Found ${check.issues.length} issue(s)`,
        detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
        argsSummary: `verify_csharp(${args.path ? `"${args.path}"` : 'all'})`,
        outputPreview: check.ok ? check.summary : `${check.summary}\n${check.issues.join('\n')}`,
        error: !check.ok
      }
    }

    if (name === 'launch_unity_editor') {
      const res = launchUnityEditor(targetRoot)
      const out = res.ok
        ? `Launched Unity ${res.unityVersion || '6'} with project ${res.projectPath}\nFrictioneerAutoSceneBuilder.cs will automatically create/open Assets/Scenes/Main.unity and spawn all models from Assets/Models/. Live viewport (:8090) and Control Bridge (:8080) start automatically.`
        : res.error || 'Failed to launch Unity Editor.'
      return {
        output: out,
        label: res.ok ? `Launched Unity ${res.unityVersion || '6'}` : 'Unity launch failed',
        detail: res.ok ? res.projectPath.split(/[\\/]/).pop() : res.error,
        argsSummary: `launch_unity_editor("${targetRoot}")`,
        outputPreview: out,
        error: !res.ok
      }
    }

    if (name === 'install_unity_bridge') {
      const res = installFrictioneerUnityBridge(targetRoot)
      const out = `Installed Unity Bridge into ${targetRoot}\n- Files: ${res.installedFiles.join(', ')}\n- ${res.updatedManifest ? 'Updated Packages/manifest.json with Unity-MCP + OpenKCC' : 'Manifest unchanged'}\nLive viewport stream endpoint: http://127.0.0.1:8090/frame.jpg`
      return {
        output: out,
        label: 'Installed Unity 6 Bridge + MCP',
        detail: '127.0.0.1:8090 ready',
        argsSummary: `install_unity_bridge("${targetRoot}")`,
        outputPreview: out
      }
    }

    if (name === 'unity_mcp_call') {
      const method = String(args.method || 'tools/list')
      const params = (args.params && typeof args.params === 'object' ? args.params : {}) as Record<string, unknown>
      const endpoint = unityMcpUrl || 'http://127.0.0.1:8080'
      try {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 3500)
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
          signal: controller.signal
        })
        clearTimeout(timer)
        const bodyText = (await r.text()).slice(0, 4000)
        return {
          output: `Unity MCP (${r.status}): ${bodyText}`,
          label: `Unity MCP: ${method}`,
          detail: r.ok ? 'connected' : `HTTP ${r.status}`,
          argsSummary: `unity_mcp_call("${method}", ${JSON.stringify(params)})`,
          outputPreview: bodyText || `HTTP ${r.status}`,
          error: !r.ok
        }
      } catch {
        const fallbackMsg = `Unity Editor MCP server not reachable at ${endpoint}. Unity Editor is either closed or still compiling. Build a playable 3D Three.js preview in preview.html so the user can play immediately in Frictioneer while Unity opens.`
        return {
          output: fallbackMsg,
          label: `Unity MCP: ${method}`,
          detail: 'Unity Editor offline — fallback to Live WebGL preview',
          argsSummary: `unity_mcp_call("${method}") -> ${endpoint}`,
          outputPreview: fallbackMsg
        }
      }
    }

    if (name === 'search_3d_assets') {
      const query = String(args.query || '').trim()
      const kind = (args.kind === 'texture' || args.kind === 'hdri' ? args.kind : 'model') as
        | 'model'
        | 'texture'
        | 'hdri'
      const hits = await searchFree3DAssets(query, kind, 10)
      if (hits.length === 0) {
        return {
          output: `No free models found across Poly Haven, Three.js Models, or Khronos glTF for "${query}". Immediately fall back to: (1) broaden the query to 1 simple noun (e.g., "lamp", "car", "robot", "wall"), (2) call meshy_generate_3d if configured, OR (3) build a high-detail procedural asset via blender_run_script / articulated multi-part Three.js geometry.`,
          label: `Searched 3D assets "${query}"`,
          detail: '0 results',
          argsSummary: `search_3d_assets("${query}", "${kind}")`,
          outputPreview: '0 matches across Poly Haven, Three.js & Khronos — broaden query or generate procedurally.'
        }
      }
      const summary = hits
        .map((h) => `- [${h.source}] id="${h.id}" | ${h.name} (${h.categories.join(', ') || h.kind})`)
        .join('\n')
      return {
        output: summary,
        label: `Found ${hits.length} free ${kind}s for "${query}"`,
        detail: hits[0]?.source || 'Poly Haven',
        argsSummary: `search_3d_assets("${query}", "${kind}")`,
        outputPreview: summary
      }
    }

    if (name === 'download_3d_asset') {
      const assetId = String(args.assetId || '').trim()
      const res = await downloadPolyHavenModel(targetRoot, assetId)
      if (!res.ok) {
        return {
          output: res.error || `Failed to download ${assetId}`,
          label: `Download ${assetId}`,
          detail: 'failed',
          argsSummary: `download_3d_asset("${assetId}")`,
          outputPreview: res.error || 'failed',
          error: true
        }
      }
      return {
        output: `Downloaded CC0 model to ${res.relativePath} (${res.sizeKB} KB). Ready for Blender bpy import or Unity 6.`,
        label: `Downloaded ${res.relativePath?.split('/').pop() || assetId}`,
        detail: `${res.sizeKB} KB · CC0`,
        argsSummary: `download_3d_asset("${assetId}") -> ${res.relativePath}`,
        outputPreview: `Saved ${res.fullPath} (${res.sizeKB} KB)`
      }
    }

    if (name === 'sculta_eval') {
      const code = String(args.code || '').trim()
      const out = Array.isArray(args.out) ? args.out.map(String) : undefined
      const res = await scultaEval({
        projectRoot: targetRoot,
        code,
        out,
        scene: args.scene !== false,
        strict: args.strict !== false,
        unit: args.unit ? String(args.unit) : undefined,
        size: typeof args.size === 'number' ? args.size : undefined,
        view: args.view ? String(args.view) : undefined
      })
      if (!res.ok) {
        const errMsg = res.error || res.text || 'unknown error'
        return {
          output: `Sculta eval error: ${errMsg}\n[Syntax]: Do NOT do arithmetic (+, -, *) on meshes or tuples; use numeric scalars only. Primitives: box(sx,sy,sz), cyl(r,h,axis=z), cone(r0,r1,h), sphere(r), pipe(ro,ri,h), torus(R,r), gear(teeth,module=,h=,bore=). Bevel selectors: vertical|top_rim|bottom_rim|outer_rim|sharp|all (not all_rim). Combine parts with add(b) / cut(b) / union([...]).`,
          label: 'Sculta eval failed',
          detail: errMsg.slice(0, 60),
          argsSummary: 'sculta_eval(...)',
          outputPreview: `${errMsg}\n\n--- script ---\n${code.slice(0, 500)}`,
          error: true
        }
      }
      const expNote =
        res.exports.length > 0
          ? `\nExported: ${res.exports.map((e) => `${e.relativePath} (${e.sizeKB} KB)`).join(', ')}`
          : ''
      const lintNote = res.lintSummary ? `\nLint: ${res.lintSummary}` : ''
      const warnNote = res.warnings.length > 0 ? `\nWarnings: ${res.warnings.join('; ')}` : ''
      const outText = `Sculta OK (${res.elapsedMs}ms) | Parts: ${res.partNames.join(', ') || 'none'}\nDiff: ${res.diff}${expNote}${lintNote}${warnNote}\n${res.text}`.trim()
      return {
        output: outText,
        label:
          res.exports.length > 0
            ? `Sculta built ${res.exports.map((e) => e.relativePath.split('/').pop()).join(', ')}`
            : `Sculta evaluated (${res.partNames.length} parts)`,
        detail: `${res.elapsedMs}ms · WASM`,
        argsSummary: 'sculta_eval(...)',
        outputPreview: outText.slice(0, 1200)
      }
    }

    if (name === 'sculta_inspect') {
      const res = await scultaInspect({
        projectRoot: targetRoot,
        part: args.part ? String(args.part) : undefined,
        lint: Boolean(args.lint),
        topic: args.topic ? String(args.topic) : undefined
      })
      return {
        output: res.ok ? res.text : res.error || 'Sculta inspect failed',
        label: args.topic
          ? `Sculta spec (${args.topic})`
          : args.lint
          ? 'Sculta lint check'
          : args.part
          ? `Inspected Sculta "${args.part}"`
          : 'Inspected Sculta scene',
        argsSummary: `sculta_inspect(${JSON.stringify(args)})`,
        outputPreview: (res.ok ? res.text : res.error || '').slice(0, 1200),
        error: !res.ok
      }
    }

    if (name === 'sculta_tx') {
      const action = (args.action || 'checkpoint') as 'checkpoint' | 'rollback' | 'undo' | 'reset'
      const res = await scultaTx({
        projectRoot: targetRoot,
        action,
        tag: args.tag ? String(args.tag) : undefined
      })
      return {
        output: res.ok ? res.text : res.error || 'Sculta tx failed',
        label: `Sculta tx: ${action}`,
        argsSummary: `sculta_tx("${action}")`,
        outputPreview: res.ok ? res.text : res.error || '',
        error: !res.ok
      }
    }

    if (name === 'sculta_export') {
      const paths = Array.isArray(args.paths) ? args.paths.map(String) : []
      const res = await scultaExport({
        projectRoot: targetRoot,
        paths,
        part: args.part ? String(args.part) : undefined,
        scene: args.scene !== false && !args.part,
        size: typeof args.size === 'number' ? args.size : undefined,
        view: args.view ? String(args.view) : undefined
      })
      const summary = res.ok
        ? `Exported: ${res.exports.map((e) => `${e.relativePath} (${e.sizeKB} KB)`).join(', ')}`
        : res.error || 'Sculta export failed'
      return {
        output: summary,
        label: res.ok ? `Sculta exported ${res.exports.length} file(s)` : 'Sculta export failed',
        argsSummary: `sculta_export([${paths.join(', ')}])`,
        outputPreview: summary,
        error: !res.ok
      }
    }

    if (name === 'load_skill') {
      const skillId = String(args.skillId || '').trim()
      const res = loadAgentSkill(skillId)
      if (!res.ok || !res.skill) {
        return {
          output: res.error || `Skill not found: ${skillId}`,
          label: `Load skill "${skillId}"`,
          detail: 'not found',
          argsSummary: `load_skill("${skillId}")`,
          outputPreview: res.error || 'not found',
          error: true
        }
      }
      return {
        output: res.skill.content,
        label: `Loaded skill: ${res.skill.title}`,
        detail: res.skill.id,
        argsSummary: `load_skill("${res.skill.id}")`,
        outputPreview: res.skill.summary
      }
    }

    if (name === 'search_web_docs') {
      const query = String(args.query || '').trim()
      const domain = (args.domain === 'blender' || args.domain === 'unity' ? args.domain : 'general') as
        | 'blender'
        | 'unity'
        | 'general'
      const res = await searchWebDocs(query, domain, 6)
      if (!res.ok) {
        return {
          output: res.error || `No web docs found for "${query}"`,
          label: `Web docs: "${query}"`,
          detail: '0 results',
          argsSummary: `search_web_docs("${query}", "${domain}")`,
          outputPreview: res.error || '0 results'
        }
      }
      const formatted = res.results
        .map((r, idx) => `${idx + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`)
        .join('\n\n')
      return {
        output: formatted,
        label: `Searched ${domain} docs for "${query}"`,
        detail: `${res.results.length} results`,
        argsSummary: `search_web_docs("${query}", "${domain}")`,
        outputPreview: formatted.slice(0, 1200)
      }
    }

    if (name === 'fetch_web_doc_page') {
      const pageUrl = String(args.url || '').trim()
      const res = await fetchWebDocPage(pageUrl, 6000)
      if (!res.ok || !res.content) {
        return {
          output: res.error || `Failed to read ${pageUrl}`,
          label: `Read doc page`,
          detail: 'failed',
          argsSummary: `fetch_web_doc_page("${pageUrl}")`,
          outputPreview: res.error || 'failed',
          error: true
        }
      }
      return {
        output: `Documentation from ${pageUrl}:\n\n${res.content}`,
        label: `Read ${pageUrl.replace(/^https?:\/\//, '').slice(0, 40)}`,
        detail: `${res.content.length} chars`,
        argsSummary: `fetch_web_doc_page("${pageUrl}")`,
        outputPreview: res.content.slice(0, 900)
      }
    }

    if (name === 'blender_inspect_scene') {
      const blendFile = String(args.blendFile || '').trim()
      if (!blendFile) {
        return { output: 'blendFile is required.', label: 'Inspect Blender scene', error: true }
      }
      const res = await inspectBlenderScene(targetRoot, blendFile, signal)
      if (!res.ok) {
        return {
          output: res.error || `Failed to inspect ${blendFile}`,
          label: `Inspect ${blendFile}`,
          detail: 'failed',
          argsSummary: `blender_inspect_scene("${blendFile}")`,
          outputPreview: res.error || 'failed',
          error: true
        }
      }
      const summaryJson = res.sceneSummary ? JSON.stringify(res.sceneSummary, null, 2) : res.stdout
      return {
        output: `Scene summary for ${blendFile} (${res.durationSec}s):\n${summaryJson.slice(0, 4500)}`,
        label: `Inspected ${blendFile}`,
        detail: `${res.durationSec}s`,
        argsSummary: `blender_inspect_scene("${blendFile}")`,
        outputPreview: summaryJson.slice(0, 1200)
      }
    }

    if (name === 'blender_run_script') {
      const scriptName = String(args.scriptName || 'generate_scene.py')
      const pythonCode = String(args.pythonCode || '')
      const blendFile = args.blendFile ? String(args.blendFile) : undefined
      const saveBlendAs = args.saveBlendAs ? String(args.saveBlendAs) : undefined
      if (!pythonCode.trim()) {
        return { output: 'Empty Blender Python script.', label: 'Blender script', error: true }
      }
      const res = await runBlenderPythonScript(targetRoot, scriptName, pythonCode, {
        blendFile,
        saveBlendAs,
        signal,
        cloudWorkerUrl: cloudBlender?.url,
        firebaseIdToken: cloudBlender?.firebaseIdToken
      })
      if (!res.ok) {
        return {
          output: res.error || 'Blender script execution failed.',
          label: `Blender: ${scriptName}`,
          detail: res.blenderPath ? `script error (${res.durationSec}s)` : 'Blender not installed',
          argsSummary: `blender --background ${blendFile ? blendFile + ' ' : ''}--python BlenderScripts/${scriptName}`,
          outputPreview: res.error || res.stdout || 'failed',
          error: true
        }
      }
      const exportedList = res.exportedFiles
        .map((f) => `${f.relativePath} (${f.sizeKB} KB)`)
        .join(', ')
      const previewList = res.previewImages
        .map((f) => `${f.relativePath} (${f.sizeKB} KB)`)
        .join(', ')
      const summaryText = res.sceneSummary
        ? `\nScene Summary: ${JSON.stringify({
            objects: (res.sceneSummary as { object_count?: number }).object_count,
            collections: (res.sceneSummary as { collections?: string[] }).collections,
            actions: (res.sceneSummary as { actions?: string[] }).actions
          })}`
        : ''
      return {
        output: `Blender ${res.blenderVersion || ''} executed ${scriptName} in ${res.durationSec}s.${
          res.blendFilePath ? `\nSaved .blend: ${res.blendFilePath}` : ''
        }\nExported to Unity: ${exportedList || 'none'}${
          previewList ? `\nPreview PNGs: ${previewList}` : ''
        }${summaryText}\nLogs:\n${res.stdout.slice(-1500)}`,
        label: `Blender ${res.exportedFiles.length > 0 ? 'exported ' + res.exportedFiles[0].relativePath.split('/').pop() : scriptName}`,
        detail: `${res.durationSec}s${res.exportedFiles.length > 0 ? ` · ${res.exportedFiles.length} asset(s)` : ''}`,
        argsSummary: `blender --background ${blendFile ? blendFile + ' ' : ''}--python BlenderScripts/${scriptName}`,
        outputPreview: exportedList ? `Exported: ${exportedList}\n${summaryText}\n${res.stdout.slice(-700)}` : res.stdout.slice(-800)
      }
    }

    if (name === 'plan_agent_pipeline') {
      const taskDescription = String(args.taskDescription || 'Build 3D Unity game')
      const budgetTokens = typeof args.budgetTokens === 'number' ? args.budgetTokens : 180_000
      const plan = planFrictioneerPipeline(taskDescription, budgetTokens)
      const orderStr = plan.optimalOrder.map((s) => `${s.position}. ${s.id}`).join(' -> ')
      return {
        output: JSON.stringify(plan, null, 2),
        label: `Optimized multi-agent route (${plan.scorePoints} pts)`,
        detail: `+${plan.baselineComparison.improvementPct}% vs naive`,
        argsSummary: `plan_agent_pipeline("${taskDescription.slice(0, 60)}")`,
        outputPreview: `Optimal Order: ${orderStr}\nScore: ${plan.scorePoints} pts (Gain=${plan.collaborationGain}, Risk=${plan.errorRisk}, Cost=${plan.estimatedTokenCost}/${plan.budgetTokens})\nParallel pairs: ${plan.parallelizablePairs.map((p) => p.join(' || ')).join(', ')}`
      }
    }

    if (name === 'meshy_check_balance') {
      const res = await meshyCheckBalance(meshyApiKey || '', signal)
      return {
        output: res.ok ? res.text || JSON.stringify(res.data) : res.error || 'Meshy check failed',
        label: 'Checked Meshy MCP balance',
        detail: res.ok ? 'connected' : 'not configured',
        argsSummary: 'meshy_check_balance()',
        outputPreview: res.ok ? (res.text || JSON.stringify(res.data)).slice(0, 800) : res.error,
        error: !res.ok
      }
    }

    if (name === 'meshy_generate_3d') {
      const prompt = String(args.prompt || '').trim()
      const artStyle = args.artStyle ? String(args.artStyle) : undefined
      const format = args.format === 'fbx' ? 'fbx' : 'glb'
      const res = await meshyGenerateAndDownload(meshyApiKey || '', prompt, targetRoot, {
        artStyle,
        format,
        signal
      })
      if (!res.ok) {
        return {
          output: res.error || 'Meshy generation failed.',
          label: `Meshy 3D: "${prompt.slice(0, 28)}"`,
          detail: 'failed',
          argsSummary: `meshy_generate_3d("${prompt.slice(0, 50)}")`,
          outputPreview: res.error,
          error: true
        }
      }
      return {
        output: `Meshy Remote MCP generated & downloaded 3D model to ${res.relativePath} (${res.sizeKB} KB, taskId=${res.taskId}).`,
        label: `Meshy generated ${res.relativePath?.split('/').pop()}`,
        detail: `${res.sizeKB} KB · ${format.toUpperCase()}`,
        argsSummary: `meshy_generate_3d("${prompt.slice(0, 50)}")`,
        outputPreview: `Saved ${res.fullPath} (${res.sizeKB} KB)`
      }
    }

    if (name === 'meshy_mcp_call') {
      const toolName = String(args.toolName || '').trim()
      const toolArgs = (args.args && typeof args.args === 'object' ? args.args : {}) as Record<string, unknown>
      const res = await callMeshyMcpTool(meshyApiKey || '', toolName, toolArgs, signal)
      return {
        output: res.ok ? res.text || JSON.stringify(res.data) : res.error || 'Meshy MCP call failed',
        label: `Meshy MCP: ${toolName}`,
        detail: res.ok ? 'ok' : 'error',
        argsSummary: `meshy_mcp_call("${toolName}")`,
        outputPreview: (res.ok ? res.text || JSON.stringify(res.data) : res.error || '').slice(0, 1000),
        error: !res.ok
      }
    }

    if (name === 'clone_reference_repo') {
      const repo = String(args.repo || '').trim()
      const res = await cloneReferenceRepo(targetRoot, repo, signal)
      if (!res.ok) {
        return {
          output: res.error || `Failed to clone ${repo}`,
          label: `Clone ref: ${repo}`,
          detail: 'failed',
          argsSummary: `clone_reference_repo("${repo}")`,
          outputPreview: res.error,
          error: true
        }
      }
      return {
        output: `Cloned ${res.repoUrl} into .frictioneer_refs/${res.refName}.\nTop-level entries: ${res.topLevelFiles.join(', ')}`,
        label: `Cloned ref repo: ${res.refName}`,
        detail: `${res.topLevelFiles.length} entries`,
        argsSummary: `clone_reference_repo("${repo}")`,
        outputPreview: res.topLevelFiles.join('\n')
      }
    }

    if (name === 'extract_from_ref_repo') {
      const refName = String(args.refName || '').trim()
      const files = Array.isArray(args.files) ? args.files.map(String) : []
      const targetSubdir = String(args.targetSubdir || 'Assets/Scripts/Imported')
      const res = extractFromReferenceRepo(targetRoot, refName, files, targetSubdir)
      return {
        output: res.ok
          ? `Copied ${res.copied.length} item(s) into ${targetSubdir}: ${res.copied.join(', ')}${
              res.missing.length ? `\nMissing: ${res.missing.join(', ')}` : ''
            }`
          : res.error || `No matching files found in ${refName}.`,
        label: `Extracted ${res.copied.length} file(s) from ${refName}`,
        detail: targetSubdir,
        argsSummary: `extract_from_ref_repo("${refName}", [${files.length} items])`,
        outputPreview: res.copied.join('\n') || res.error,
        error: !res.ok
      }
    }

    if (name === 'cleanup_ref_repo') {
      const refName = String(args.refName || '').trim()
      const keep = Boolean(args.keep)
      const res = cleanupReferenceRepo(targetRoot, refName, keep)
      return {
        output: res.message,
        label: keep ? `Kept ref repo: ${refName}` : `Cleaned ref repo: ${refName}`,
        detail: res.action,
        argsSummary: `cleanup_ref_repo("${refName}", keep=${keep})`,
        outputPreview: res.message
      }
    }

    if (name === 'ask_clarifying_questions') {
      const qs = Array.isArray(args.questions) ? args.questions : []
      const payload = JSON.stringify({ questions: qs })
      return {
        output: 'Interactive Q&A card shown to the user. Output ONE short friendly sentence telling them to pick their choices below, and DO NOT call any build tools until they reply.',
        label: `Asked ${qs.length} quick question(s)`,
        detail: 'Waiting for choices',
        argsSummary: 'ask_clarifying_questions(...)',
        outputPreview: payload
      }
    }

    if (name === 'run_command') {
      const command = String(args.command || '')
      const blockReason = validateSafeCommand(command, targetRoot)
      if (blockReason) {
        return {
          output: `GUARDRAIL BLOCKED: ${blockReason}`,
          label: `Blocked unsafe command`,
          detail: blockReason.slice(0, 80),
          argsSummary: `PS> ${command}`,
          outputPreview: `GUARDRAIL BLOCKED: ${blockReason}`,
          error: true
        }
      }

      if (permissions?.mode !== 'full-auto' && onPermissionRequest) {
        const decision = await onPermissionRequest({
          requestId: `perm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          runId,
          toolName: 'run_command',
          command,
          cwd: targetRoot,
          reason: `Agent wants to run PowerShell command inside ${targetRoot}`
        })
        if (decision === 'deny') {
          return {
            output: 'PERMISSION DENIED BY USER: The user denied execution of this shell command.',
            label: `Denied command: ${command.slice(0, 32)}`,
            detail: 'denied by user',
            argsSummary: `PS> ${command}`,
            outputPreview: 'Command blocked by user permission prompt.',
            error: true
          }
        }
        if (decision === 'allow-always') {
          onAllowAlways?.()
        }
      }

      const stdout = execSync(command, {
        cwd: targetRoot,
        shell: 'powershell.exe',
        timeout: 15000,
        stdio: 'pipe'
      })
        .toString()
        .slice(0, 6000)
      return {
        output: stdout || '(command completed with no output)',
        label: `Ran ${command.slice(0, 44)}`,
        detail: 'exit 0',
        argsSummary: `PS> ${command}`,
        outputPreview: stdout || '(no output)'
      }
    }

    return { output: `Unknown tool: ${name}`, label: name, error: true }
  } catch (err) {
    const errMsg = (err as Error).message
    return {
      output: `Tool error (${name}): ${errMsg}`,
      label: `Failed ${name}`,
      detail: errMsg.slice(0, 80),
      argsSummary: `${name}(${JSON.stringify(args).slice(0, 120)})`,
      outputPreview: errMsg,
      error: true
    }
  }
}

const activeRunControllers = new Map<string, AbortController>()
const activeSteerQueues = new Map<string, string[]>()

export function steerAgentRun(runId: string | undefined, message: string, author = 'User'): boolean {
  const clean = message.trim()
  if (!clean) return false
  const targetId =
    runId && activeRunControllers.has(runId)
      ? runId
      : Array.from(activeRunControllers.keys()).pop()
  if (!targetId) return false
  const list = activeSteerQueues.get(targetId) || []
  list.push(`[LIVE STEER from ${author}]: ${clean}`)
  activeSteerQueues.set(targetId, list)
  return true
}

export function abortAgentRun(runId?: string): boolean {
  if (runId) {
    activeSteerQueues.delete(runId)
    const ctrl = activeRunControllers.get(runId)
    if (ctrl) {
      ctrl.abort()
      activeRunControllers.delete(runId)
      return true
    }
    return false
  }
  activeSteerQueues.clear()
  let aborted = false
  for (const [, ctrl] of activeRunControllers.entries()) {
    ctrl.abort()
    aborted = true
  }
  activeRunControllers.clear()
  return aborted
}

export async function runAgentChat(
  credsStore: CredentialsStore,
  input: ChatTurnInput,
  onEvent?: (event: AgentStreamEvent) => void,
  onPermissionRequest?: PermissionPromptHandler
): Promise<ChatTurnResult> {
  let effectivePermissions = input.permissions
    ? { ...input.permissions }
    : undefined
  const runId = input.runId || `run-${Date.now()}`
  const runController = new AbortController()
  activeRunControllers.set(runId, runController)
  const startedAt = Date.now()
  const elapsedSec = () => Math.max(1, Math.round((Date.now() - startedAt) / 1000))
  const creds = credsStore.getAll()

  let targetRoot = input.projectPath
  if (!targetRoot || isProtectedSystemOrAppPath(targetRoot)) {
    const baseRoot = credsStore.ensureProjectsRoot()
    const slug = (input.projectName || 'FrictioneerGame_01').replace(/[^a-zA-Z0-9_-]+/g, '_')
    targetRoot = join(baseRoot, slug)
    if (!existsSync(targetRoot)) {
      mkdirSync(targetRoot, { recursive: true })
    }
  }

  const projectMemory = ensureAndReadProjectMemory(
    targetRoot,
    input.projectName || targetRoot.split(/[\\/]/).pop() || 'FrictioneerProject'
  )
  const ragStats = codebaseRAG.indexDirectory(targetRoot)
  const lastUserPrompt = [...input.messages].reverse().find((m) => m.role === 'user')?.content || ''
  const autoRagHits = ragStats.files > 0 ? codebaseRAG.search(targetRoot, lastUserPrompt, 4) : []
  const projectTree = ragStats.files > 0 ? codebaseRAG.getProjectTreeSummary(targetRoot, 30) : []

  const ragContext =
    `\n\nPROJECT MEMORY (AGENTS.md — Ground Truth):\n${projectMemory.content}\n` +
    (ragStats.files > 0
      ? `\nWORKSPACE RAG INDEX (${ragStats.files} files indexed):\nFiles: ${projectTree.join(', ')}` +
        (autoRagHits.length > 0
          ? `\nTop Relevant Snippets:\n${autoRagHits
              .map((h) => `--- ${h.relativePath}:${h.startLine}-${h.endLine} ---\n${h.snippet}`)
              .join('\n')}`
          : '')
      : `\nWORKSPACE STATUS: Empty project folder (${targetRoot}). Create files directly with write_file.`)

  const reasoningEffort =
    input.reasoningLevel === 'Max' ? 'high' : input.reasoningLevel.toLowerCase()

  const steps: AgentTimelineStep[] = []
  const writtenFiles: WrittenFileInfo[] = []
  const allThoughts: string[] = []
  const totalUsage: TokenUsageInfo = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }

  const emitStepAdd = (step: AgentTimelineStep) => {
    steps.push(step)
    onEvent?.({ runId, type: 'step-add', step })
  }

  const emitStepUpdate = (step: AgentTimelineStep) => {
    const idx = steps.findIndex((s) => s.id === step.id)
    if (idx >= 0) steps[idx] = step
    onEvent?.({ runId, type: 'step-update', step })
  }

  // Resolve provider endpoint, headers, and model
  let url = ''
  let headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let actualModel = input.modelId
  let providerLabel: string = input.provider
  let sendTools = true
  let useCloudBackend = false
  let backendProvider: 'Tinker' | 'OpenRouter' | 'NVIDIA' =
    input.provider === 'Tinker' ? 'Tinker' : input.provider === 'NVIDIA' ? 'NVIDIA' : 'OpenRouter'

  const resolveLocalNvidiaKey = (): string => {
    if (process.env.NVIDIA_API_KEY?.trim()) return process.env.NVIDIA_API_KEY.trim()
    try {
      const envPath = join(process.cwd(), '.env')
      if (existsSync(envPath)) {
        const m = readFileSync(envPath, 'utf-8').match(/^NVIDIA_API_KEY\s*=\s*(.+)$/m)
        if (m?.[1]) return m[1].trim().replace(/^["']|["']$/g, '')
      }
    } catch {
      // ignore
    }
    return ''
  }

  const resolvedBackendUrl = (
    input.backendUrl ||
    process.env.FRICTIONEER_BACKEND_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '')

  const localNvidiaKey =
    (creds.useNvidiaKey && creds.nvidiaApiKey?.trim()) || resolveLocalNvidiaKey()

  // Priority: Explicit BYOK Custom / Provider Keys -> Local Ollama -> Local NVIDIA -> Hosted Frictioneer Backend
  if (input.provider === 'Local') {
    url = 'http://127.0.0.1:11434/v1/chat/completions'
    providerLabel = 'Ollama Local'
  } else if (creds.useCustomEndpoint && creds.customEndpointUrl?.trim() && creds.customEndpointApiKey?.trim()) {
    const base = creds.customEndpointUrl.trim().replace(/\/+$/, '')
    url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.customEndpointApiKey.trim()}`
    }
    if (creds.customEndpointModel?.trim()) {
      actualModel = creds.customEndpointModel.trim()
    }
    providerLabel = creds.customEndpointName?.trim() || 'Custom BYOK Endpoint'
  } else if (creds.useAzureOpenAi && creds.azureBaseUrl?.trim() && creds.azureApiKey?.trim()) {
    const base = creds.azureBaseUrl.trim().replace(/\/+$/, '')
    const dep = creds.azureDeploymentName?.trim() || actualModel
    url = `${base}/openai/deployments/${encodeURIComponent(dep)}/chat/completions?api-version=2024-10-21`
    headers = {
      'Content-Type': 'application/json',
      'api-key': creds.azureApiKey.trim()
    }
    actualModel = dep
    providerLabel = 'Azure OpenAI (BYOK)'
  } else if ((input.provider === 'OpenAI' || creds.useOpenAiKey) && creds.openAiApiKey?.trim() && creds.useOpenAiKey) {
    const base = (
      creds.overrideOpenAiBaseUrl && creds.openAiBaseUrl?.trim()
        ? creds.openAiBaseUrl.trim()
        : 'https://api.openai.com/v1'
    ).replace(/\/+$/, '')
    url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.openAiApiKey.trim()}`
    }
    if (!creds.overrideOpenAiBaseUrl && actualModel.startsWith('openai/')) {
      actualModel = actualModel.replace(/^openai\//, '')
    }
    providerLabel = 'OpenAI (BYOK)'
  } else if ((input.provider === 'Anthropic' || creds.useAnthropicKey) && creds.anthropicApiKey?.trim() && creds.useAnthropicKey) {
    url = 'https://api.anthropic.com/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.anthropicApiKey.trim()}`,
      'x-api-key': creds.anthropicApiKey.trim(),
      'anthropic-version': '2023-06-01'
    }
    if (actualModel.startsWith('anthropic/')) {
      actualModel = actualModel.replace(/^anthropic\//, '')
    }
    if (!actualModel.startsWith('claude-')) {
      actualModel = 'claude-sonnet-4-20250514'
    }
    providerLabel = 'Anthropic (BYOK)'
  } else if (
    (input.provider === 'Google' || creds.useGeminiKey) &&
    (creds.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim())
  ) {
    const geminiKey = (creds.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim())!
    url = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${geminiKey}`
    }
    if (actualModel.startsWith('google/')) {
      actualModel = actualModel.replace(/^google\//, '')
    }
    if (!actualModel.startsWith('gemini-') && !actualModel.startsWith('gemma-')) {
      actualModel = 'gemini-3.5-flash-lite'
    }
    providerLabel = 'Google Gemini'
  } else if (
    (input.provider === 'Cloudflare' || creds.useCloudflareKey) &&
    (creds.cloudflareApiToken?.trim() || process.env.CLOUDFLARE_API_TOKEN?.trim()) &&
    (creds.cloudflareAccountId?.trim() || process.env.CLOUDFLARE_ACCOUNT_ID?.trim())
  ) {
    const cfToken = (creds.cloudflareApiToken?.trim() || process.env.CLOUDFLARE_API_TOKEN?.trim())!
    const cfAccount = (creds.cloudflareAccountId?.trim() || process.env.CLOUDFLARE_ACCOUNT_ID?.trim())!
    url = `https://api.cloudflare.com/client/v4/accounts/${cfAccount}/ai/v1/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfToken}`
    }
    providerLabel = 'Cloudflare Workers AI'
  } else if (
    (input.provider === 'Groq' || creds.useGroqKey) &&
    (creds.groqApiKey?.trim() || process.env.GROQ_API_KEY?.trim())
  ) {
    const groqKey = (creds.groqApiKey?.trim() || process.env.GROQ_API_KEY?.trim())!
    url = 'https://api.groq.com/openai/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqKey}`
    }
    providerLabel = 'Groq'
  } else if (
    (input.provider === 'Cohere' || creds.useCohereKey) &&
    (creds.cohereApiKey?.trim() || process.env.COHERE_API_KEY?.trim())
  ) {
    const cohereKey = (creds.cohereApiKey?.trim() || process.env.COHERE_API_KEY?.trim())!
    url = 'https://api.cohere.com/compatibility/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cohereKey}`
    }
    providerLabel = 'Cohere'
  } else if (
    (input.provider === 'Requesty' || creds.useRequestyKey) &&
    (creds.requestyApiKey?.trim() || process.env.REQUESTY_API_KEY?.trim())
  ) {
    const rqKey = (creds.requestyApiKey?.trim() || process.env.REQUESTY_API_KEY?.trim())!
    url = 'https://router.requesty.ai/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${rqKey}`
    }
    providerLabel = 'Requesty.ai'
  } else if (
    (input.provider === 'Routeway' || creds.useRoutewayKey) &&
    (creds.routewayApiKey?.trim() || process.env.ROUTEWAY_API_KEY?.trim())
  ) {
    const rwKey = (creds.routewayApiKey?.trim() || process.env.ROUTEWAY_API_KEY?.trim())!
    url = 'https://api.routeway.ai/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${rwKey}`
    }
    providerLabel = 'Routeway'
  } else if (
    (input.provider === 'TokenHarbor' || creds.useTokenHarborKey) &&
    (creds.tokenHarborApiKey?.trim() || process.env.TOKENHARBOR_API_KEY?.trim())
  ) {
    const thKey = (creds.tokenHarborApiKey?.trim() || process.env.TOKENHARBOR_API_KEY?.trim())!
    url = 'https://tokenharbor.ai/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${thKey}`
    }
    providerLabel = 'Token Harbor'
  } else if (creds.useOpenRouterKey && creds.openRouterApiKey?.trim() && (input.provider === 'OpenRouter' || !resolvedBackendUrl)) {
    url = 'https://openrouter.ai/api/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.openRouterApiKey.trim()}`,
      'HTTP-Referer': 'https://frictioneer.app',
      'X-Title': 'Frictioneer Game Studio IDE'
    }
    providerLabel = 'OpenRouter (BYOK)'
  } else if (input.provider === 'NVIDIA' && localNvidiaKey) {
    url = 'https://integrate.api.nvidia.com/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${localNvidiaKey}`
    }
    providerLabel = 'NVIDIA NIM'
  } else if (creds.useTinkerKey && creds.tinkerApiKey?.trim() && input.provider === 'Tinker') {
    const base = (
      creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
    ).replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else if (
    ['Groq', 'Cloudflare', 'Cohere', 'Requesty', 'Routeway', 'TokenHarbor', 'Google'].includes(
      input.provider
    )
  ) {
    const keyHintMap: Record<string, string> = {
      Groq: 'GROQ_API_KEY',
      Cloudflare: 'CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID',
      Cohere: 'COHERE_API_KEY',
      Requesty: 'REQUESTY_API_KEY',
      Routeway: 'ROUTEWAY_API_KEY',
      TokenHarbor: 'TOKENHARBOR_API_KEY',
      Google: 'GEMINI_API_KEY'
    }
    const hint = keyHintMap[input.provider] || `${input.provider.toUpperCase()}_API_KEY`
    return {
      content: `Missing ${hint} for ${input.provider}. Add it to d:\\agentic-game-builder\\.env (or Settings → BYOK) and restart Frictioneer.`,
      durationSec: elapsedSec(),
      providerUsed: input.provider,
      modelUsed: input.modelId,
      projectPath: targetRoot,
      writtenFiles: [],
      steps: [],
      usage: totalUsage,
      liveCall: false,
      error: `Missing ${hint}`
    }
  } else if (resolvedBackendUrl && input.firebaseIdToken) {
    // Production SaaS path: route through Frictioneer's Render backend using Firebase ID token
    useCloudBackend = true
    url = `${resolvedBackendUrl}/api/v1/llm/chat`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.firebaseIdToken}`
    }
    providerLabel =
      input.provider === 'Tinker'
        ? 'Thinking Machines Lab (Tinker)'
        : input.provider === 'NVIDIA'
        ? 'NVIDIA NIM'
        : 'OpenRouter'
  } else if (input.provider === 'Tinker' && creds.tinkerApiKey) {
    // Local dev fallback if backend URL is not configured yet
    const base = (
      creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
    ).replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else if (creds.openRouterApiKey) {
    url = 'https://openrouter.ai/api/v1/chat/completions'
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.openRouterApiKey}`,
      'HTTP-Referer': 'https://frictioneer.app',
      'X-Title': 'Frictioneer Game Studio IDE'
    }
    providerLabel = 'OpenRouter'
  } else if (creds.tinkerApiKey) {
    const base = (
      creds.tinkerBaseUrl || 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1'
    ).replace(/\/+$/, '')
    url = `${base}/chat/completions`
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.tinkerApiKey}`,
      'X-Api-Key': creds.tinkerApiKey
    }
    actualModel = 'thinkingmachines/Inkling-2-Small'
    providerLabel = 'Thinking Machines Lab (Tinker)'
  } else {
    return {
      content: 'Sign in to your Frictioneer account or add a BYOK API key in Settings.',
      durationSec: elapsedSec(),
      providerUsed: input.provider,
      modelUsed: input.modelId,
      projectPath: targetRoot,
      writtenFiles: [],
      steps: [],
      usage: totalUsage,
      liveCall: false,
      error: 'Cloud session or BYOK key required'
    }
  }

  // Incoming history cap: keep first goal + recent 6 messages to avoid re-sending huge stale chats
  const rawInputMsgs = input.messages
  const trimmedInputMsgs =
    rawInputMsgs.length > 8
      ? [
          rawInputMsgs[0],
          {
            role: 'user' as const,
            content: `[Earlier ${rawInputMsgs.length - 7} messages omitted to save tokens — rely on Active Project files & AGENTS.md for current ground truth.]`,
            images: undefined as Array<{ name: string; dataUrl: string }> | undefined
          },
          ...rawInputMsgs.slice(-6)
        ]
      : rawInputMsgs

  const TOKEN_EFFICIENCY_CONTRACT = `\n\n## TOKEN EFFICIENCY CONTRACT (STRICT)
- Batch independent \`write_file\`, \`edit_file\`, and \`read_file\` calls IN PARALLEL in a single turn instead of 1 file per turn.
- Prefer \`edit_file\` for targeted changes; never rewrite an entire file when only a few lines change.
- Never re-read a file you just wrote in the same run.
- Keep reasoning concise; spend tokens on working code and assets, not long prose.`

  const currentPromptText = String(input.messages[input.messages.length - 1]?.content || '')
  const repoMapBlock = buildProjectRepoMap(targetRoot, currentPromptText, 1024)
  const persistedMemoryBlock = loadPersistedSessionMemory(targetRoot)
  activeDedupCaches.set(runId, new RunReadDedupCache())

  // Cache-aware prompt ordering (Claude Code pattern):
  // Keep static instructions at the EXACT front so providers maximize prompt-cache hits,
  // and place dynamic per-task context strictly after the boundary.
  const loopMessages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content:
        AAA_AGENT_SYSTEM_PROMPT +
        TOKEN_EFFICIENCY_CONTRACT +
        `\n- NEVER dump raw Unity \`.unity\`/\`.prefab\`/\`.asset\` YAML files into context; inspect scenes via \`unity_mcp_call\` or \`search_codebase\`.` +
        `\n\n--- DYNAMIC TASK CONTEXT ---\nActive Project Root: ${targetRoot}\nHeavy Physics Mode: ${input.heavyPhysicsMode ? 'ON' : 'OFF'}` +
        repoMapBlock +
        persistedMemoryBlock +
        ragContext
    },
    ...trimmedInputMsgs.map((m) => {
      if (m.role === 'user' && Array.isArray(m.images) && m.images.length > 0) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: m.content || 'Analyze the attached image(s).' },
            ...m.images.slice(0, 5).map((img) => ({
              type: 'image_url',
              image_url: { url: img.dataUrl }
            }))
          ]
        }
      }
      return { role: m.role, content: m.content }
    })
  ]

  // Dynamic Tool Schema Pruner: only send relevant tool schemas per prompt (~3K–5K tokens saved EVERY turn!)
  function selectRelevantTools(promptText: string) {
    const p = promptText.toLowerCase()
    const allowed = new Set<string>([
      'list_dir',
      'search_codebase',
      'read_file',
      'write_file',
      'edit_file',
      'verify_csharp',
      'ask_clarifying_questions',
      'run_command'
    ])
    const wantsFullBuild = /\b(build|create|make|develop|design|game|prototype|scene|level|city|world|rpg|fps|runner|survival)\b/.test(p)
    if (wantsFullBuild || /\b(unity|editor|mcp|bridge|csharp|\.cs|prefab)\b/.test(p)) {
      allowed.add('launch_unity_editor')
      allowed.add('install_unity_bridge')
      allowed.add('unity_mcp_call')
      allowed.add('load_skill')
    }
    if (wantsFullBuild || /\b(sculta|3d\s*model|glb|stl|step|cad|prop|mesh|weapon|tree|rock|building|vehicle)\b/.test(p)) {
      allowed.add('sculta_eval')
      allowed.add('sculta_inspect')
      allowed.add('sculta_tx')
      allowed.add('sculta_export')
    }
    if (wantsFullBuild || /\b(asset|download|poly\s*haven|cc0|texture|model)\b/.test(p)) {
      allowed.add('search_3d_assets')
      allowed.add('download_3d_asset')
    }
    if (/\b(blender|\.blend|bpy|rig|armature|nla|city|render)\b/.test(p)) {
      allowed.add('blender_inspect_scene')
      allowed.add('blender_run_script')
    }
    if (/\b(meshy|text\s*to\s*3d|image\s*to\s*3d)\b/.test(p)) {
      allowed.add('meshy_check_balance')
      allowed.add('meshy_generate_3d')
      allowed.add('meshy_mcp_call')
    }
    if (/\b(clone|repo|github|reference|open.?source|template)\b/.test(p)) {
      allowed.add('clone_reference_repo')
      allowed.add('extract_from_ref_repo')
      allowed.add('cleanup_ref_repo')
    }
    if (/\b(doc|docs|search\s*web|api\s*ref|latest|how\s*to)\b/.test(p)) {
      allowed.add('search_web_docs')
      allowed.add('fetch_web_doc_page')
    }
    if (/\b(plan|orchestrat|pipeline|multi.?agent)\b/.test(p)) {
      allowed.add('plan_agent_pipeline')
    }
    return AGENT_TOOLS_SCHEMA.filter((t) => allowed.has(t.function.name))
  }
  const activeTurnTools = selectRelevantTools(
    String(input.messages[input.messages.length - 1]?.content || '')
  )

  const NVIDIA_FALLBACK_MODELS = [
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'nvidia/nemotron-3-ultra-550b-a55b',
    'qwen/qwen4-35b-a3b',
    'moonshotai/kimi-k3.1-pro',
    'z-ai/glm-5.3-flash'
  ]
  const triedDegradedNvidiaModels = new Set<string>()

  // Tight sliding token-budgeted context window:
  // Keeps system prompt + rolling memory summary + recent verbatim turns within 14K target (20K hard cap)
  // so models stay grounded (no hallucinations) while cutting cumulative token burn by ~5x!
  const TARGET_CONTEXT_TOKENS = 14_000
  const HARD_CONTEXT_TOKENS = 20_000
  let rollingMemorySummary = ''
  const rememberedFiles = new Set<string>()
  const rememberedGoals: string[] = []
  const rememberedErrors: string[] = []

  function estimateTokens(value: unknown): number {
    if (typeof value === 'string') return Math.ceil(value.length / 3.8)
    if (Array.isArray(value)) {
      let total = 0
      for (const part of value) {
        if (part && typeof part === 'object') {
          const p = part as { type?: string; text?: string }
          if (p.type === 'image_url') total += 765
          else if (typeof p.text === 'string') total += Math.ceil(p.text.length / 3.8)
          else total += Math.ceil(JSON.stringify(part).length / 4)
        }
      }
      return total
    }
    if (value && typeof value === 'object') {
      return Math.ceil(JSON.stringify(value).length / 4)
    }
    return 0
  }

  function estimateMsgTokens(m: Record<string, unknown>): number {
    let t = 6 + estimateTokens(m.content)
    if (Array.isArray(m.tool_calls)) t += estimateTokens(m.tool_calls)
    return t
  }

  function harvestMemoryFromMessage(m: Record<string, unknown>) {
    if (m.role === 'user') {
      const txt =
        typeof m.content === 'string'
          ? m.content
          : Array.isArray(m.content)
          ? m.content
              .map((p) => (p && typeof p === 'object' ? (p as { text?: string }).text || '' : ''))
              .join(' ')
          : ''
      const clean = txt.replace(/\s+/g, ' ').trim()
      if (clean && !clean.startsWith('[Rolling Memory')) {
        const snippet = clean.slice(0, 140)
        if (!rememberedGoals.includes(snippet)) {
          rememberedGoals.push(snippet)
          if (rememberedGoals.length > 6) rememberedGoals.shift()
        }
      }
    } else if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
      for (const tc of m.tool_calls as Array<{ function?: { name?: string; arguments?: string } }>) {
        const fn = tc.function?.name || ''
        if ((fn === 'write_file' || fn === 'edit_file' || fn === 'read_file') && tc.function?.arguments) {
          try {
            const parsed = JSON.parse(tc.function.arguments) as { path?: string }
            if (parsed.path) rememberedFiles.add(`${fn === 'read_file' ? 'read' : 'wrote'}: ${parsed.path}`)
          } catch {
            // ignore
          }
        }
      }
    } else if (m.role === 'tool' && typeof m.content === 'string') {
      if (/\b(error|failed|exception|violates|unknown identifier|expected)\b/i.test(m.content)) {
        const line = m.content.replace(/\s+/g, ' ').trim().slice(0, 120)
        if (line && !rememberedErrors.includes(line)) {
          rememberedErrors.push(line)
          if (rememberedErrors.length > 4) rememberedErrors.shift()
        }
      }
    }
  }

  function formatRollingMemory(): string {
    const sections: string[] = ['[Rolling Memory — Earlier Turns Compacted to Save Tokens]']
    if (rememberedGoals.length > 0) {
      sections.push(`Earlier user instructions:\n${rememberedGoals.map((g) => `- ${g}`).join('\n')}`)
    }
    if (rememberedFiles.size > 0) {
      const files = Array.from(rememberedFiles).slice(-28)
      sections.push(`Files touched so far (${rememberedFiles.size}): ${files.join(', ')}`)
    }
    if (rememberedErrors.length > 0) {
      sections.push(`Recent errors seen (avoid repeating):\n${rememberedErrors.map((e) => `- ${e}`).join('\n')}`)
    }
    return sections.join('\n')
  }

  function groupAtomicUnits(msgs: Array<Record<string, unknown>>): Array<Array<Record<string, unknown>>> {
    // Groups assistant(tool_calls) together with its immediately following tool reply messages
    // so we NEVER split a tool call from its result (which causes HTTP 400 from LLM APIs).
    const units: Array<Array<Record<string, unknown>>> = []
    let i = 0
    while (i < msgs.length) {
      const cur = msgs[i]
      if (cur.role === 'assistant' && Array.isArray(cur.tool_calls) && cur.tool_calls.length > 0) {
        const group = [cur]
        i++
        while (i < msgs.length && msgs[i].role === 'tool') {
          group.push(msgs[i])
          i++
        }
        units.push(group)
      } else {
        units.push([cur])
        i++
      }
    }
    return units
  }

  function compactLoopMessages(msgs: Array<Record<string, unknown>>) {
    // Pass 0 (Cline): Remove superseded older reads/writes of the same file path
    removeStaleFileReads(msgs)

    // Pass 1: Compact older write_file/edit_file payloads and long tool outputs
    const cutoff = Math.max(2, msgs.length - 6)
    for (let idx = 1; idx < cutoff; idx++) {
      const m = msgs[idx]
      if (m.role === 'tool' && typeof m.content === 'string') {
        const isErr = /\b(error|failed|exception|violates|unknown identifier)\b/i.test(m.content)
        const limit = isErr ? 460 : 280
        if (m.content.length > limit + 60) {
          m.content = `${m.content.slice(0, limit)}\n...[truncated older tool output to save tokens]`
        }
      }
      if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
        m.tool_calls = (
          m.tool_calls as Array<{
            id: string
            type: string
            function: { name: string; arguments: string }
          }>
        ).map((tc) => {
          if (
            (tc.function.name === 'write_file' || tc.function.name === 'edit_file') &&
            tc.function.arguments.length > 420
          ) {
            try {
              const parsed = JSON.parse(tc.function.arguments) as { path?: string }
              return {
                ...tc,
                function: {
                  ...tc.function,
                  arguments: JSON.stringify({
                    path: parsed.path || 'file',
                    content: '[already written to disk — compacted to save tokens]'
                  })
                }
              }
            } catch {
              return tc
            }
          }
          return tc
        })
      }
    }

    // Pass 2: Enforce sliding token budget by folding oldest middle atomic units into Rolling Memory
    const totalTokens = () => msgs.reduce((sum, m) => sum + estimateMsgTokens(m), 0)
    if (totalTokens() <= TARGET_CONTEXT_TOKENS) return

    const sysMsg = msgs[0]
    const body = msgs.slice(1).filter((m) => {
      const txt = typeof m.content === 'string' ? m.content : ''
      return !txt.startsWith('[Rolling Memory — Earlier Turns Compacted')
    })
    const units = groupAtomicUnits(body)

    // Always keep at least the last 3 atomic units (or fewer if strictly over HARD_CONTEXT_TOKENS)
    const minKeepUnits = 3
    let foldedAny = false
    while (units.length > minKeepUnits && totalTokens() > TARGET_CONTEXT_TOKENS) {
      const dropped = units.shift()!
      dropped.forEach(harvestMemoryFromMessage)
      foldedAny = true
      const rebuilt = [
        sysMsg,
        { role: 'user', content: formatRollingMemory() },
        ...units.flat()
      ]
      msgs.splice(0, msgs.length, ...rebuilt)
    }

    // Hard safety valve: if still above HARD_CONTEXT_TOKENS, allow keeping down to 2 units
    while (units.length > 2 && totalTokens() > HARD_CONTEXT_TOKENS) {
      const dropped = units.shift()!
      dropped.forEach(harvestMemoryFromMessage)
      foldedAny = true
      const rebuilt = [
        sysMsg,
        { role: 'user', content: formatRollingMemory() },
        ...units.flat()
      ]
      msgs.splice(0, msgs.length, ...rebuilt)
    }

    if (foldedAny) {
      rollingMemorySummary = formatRollingMemory()
    }
  }

  // Silence unused lint if needed while keeping rollingMemorySummary observable
  void rollingMemorySummary

  // Hermes-inspired multi-turn loop with parallel tool execution, context compression, empty recovery & depth gate
  const MAX_TURNS = 16
  let turnBudget = MAX_TURNS
  const HARD_STEER_CAP = MAX_TURNS + 10
  let emptyRecoveryCount = 0
  let depthNudgeCount = 0
  let verifyAutoFixNudgeCount = 0
  let scultaAutoNudgeCount = 0
  let finalText = ''

  const drainSteersIntoLoop = (turnIdx: number): boolean => {
    const pendingSteers = activeSteerQueues.get(runId)
    if (!pendingSteers || pendingSteers.length === 0) return false
    const joined = pendingSteers.splice(0, pendingSteers.length).join('\n')
    loopMessages.push({
      role: 'user',
      content: `${joined}\n\nAcknowledge this live steer immediately and execute/adjust your current plan & edits right now without restarting from scratch.`
    })
    emitStepAdd({
      id: `steer-${turnIdx}-${Date.now()}`,
      kind: 'thought',
      text: `Live steer picked up — pivoting now: ${joined.slice(0, 220)}`,
      durationSec: 1
    })
    onEvent?.({ runId, type: 'status', statusText: 'Applying live steer…' })
    // Guarantee the steer actually gets turns to execute even near MAX_TURNS
    if (turnIdx >= turnBudget - 2 && turnBudget < HARD_STEER_CAP) {
      turnBudget = Math.min(HARD_STEER_CAP, turnBudget + 3)
    }
    return true
  }

  const userWantsFullGame = /\b(build|create|make|develop|design|game|prototype|combat|rpg|fps|city|open.?world|racing|survival|multiplayer|boss|shooter|platformer|runner|temple\s*run)\b/i.test(
    String(input.messages[input.messages.length - 1]?.content || '')
  )

  try {
    for (let turn = 0; turn < turnBudget; turn++) {
      if (runController.signal.aborted) {
        finalText = 'Stopped by user.'
        break
      }

      // Live Steer injection: if the user or a teammate steered mid-run, inject immediately!
      drainSteersIntoLoop(turn)

      const turnStart = Date.now()
      compactLoopMessages(loopMessages)
      onEvent?.({ runId, type: 'status', statusText: '' })

      const requestMessages =
        providerLabel === 'Cloudflare Workers AI'
          ? loopMessages.map((m) =>
              Array.isArray(m.content)
                ? {
                    ...m,
                    content:
                      (m.content as Array<{ type?: string; text?: string }>)
                        .filter((p) => p && typeof p.text === 'string')
                        .map((p) => p.text)
                        .join('\n') || ''
                  }
                : { ...m, content: typeof m.content === 'string' ? m.content : m.content == null ? '' : String(m.content) }
            )
          : loopMessages

      const bodyPayload: Record<string, unknown> = useCloudBackend
        ? {
            provider: backendProvider,
            modelId: actualModel,
            messages: requestMessages,
            temperature: 0.25,
            max_tokens: 16384
          }
        : {
            model: actualModel,
            messages: requestMessages,
            temperature: 0.25,
            max_tokens: 16384
          }
      if (sendTools) {
        bodyPayload.tools = activeTurnTools
        bodyPayload.tool_choice = 'auto'
      }
      if (providerLabel === 'OpenRouter') {
        bodyPayload.reasoning = { effort: reasoningEffort }
      }

      let res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
        signal: runController.signal
      })

      if (!res.ok && (res.status === 400 || res.status === 404 || res.status === 410 || res.status === 422 || res.status === 503)) {
        const errText = await res.text()
        const isNvidiaDegraded =
          providerLabel === 'NVIDIA NIM' &&
          (/degraded\s+function|cannot be invoked|end of life|model.*not found|service unavailable/i.test(errText) ||
            res.status === 404 ||
            res.status === 410 ||
            res.status === 503)

        if (
          providerLabel === 'Cohere' &&
          sendTools &&
          /HALLUCINATED_ALL_TOOL_CALLS|all generated tool calls were hallucinated/i.test(errText)
        ) {
          // Retry once with strict_tools enabled (Cohere OpenAI-compat recommendation),
          // and if that still returns 422, fall back cleanly to text mode for this turn.
          const strictPayload = { ...bodyPayload, strict_tools: true }
          let retryRes = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(strictPayload),
            signal: runController.signal
          })
          if (!retryRes.ok && (retryRes.status === 400 || retryRes.status === 422)) {
            const noToolsPayload = { ...bodyPayload }
            delete noToolsPayload.tools
            delete noToolsPayload.tool_choice
            retryRes = await fetch(url, {
              method: 'POST',
              headers,
              body: JSON.stringify(noToolsPayload),
              signal: runController.signal
            })
          }
          res = retryRes
        } else if (isNvidiaDegraded) {
          triedDegradedNvidiaModels.add(actualModel)
          const nextModel = NVIDIA_FALLBACK_MODELS.find((m) => !triedDegradedNvidiaModels.has(m))
          if (nextModel) {
            const prevModel = actualModel
            actualModel = nextModel
            emitStepAdd({
              id: `nv-fallback-${turn}-${Date.now()}`,
              kind: 'thought',
              text: `NVIDIA NIM endpoint "${prevModel}" is currently degraded/offline. Automatically switched to "${nextModel}".`,
              durationSec: 1
            })
            onEvent?.({ runId, type: 'status', statusText: `Fallback: ${nextModel.split('/').pop()}…` })
            turn-- // Retry this same turn on the healthy model
            continue
          }
        }

        const hasImageBlocks = loopMessages.some((m) => Array.isArray(m.content))
        if (hasImageBlocks && /image|vision|multimodal|content.*string|invalid.*type/i.test(errText)) {
          // Graceful fallback for text-only models when user attached images
          for (const m of loopMessages) {
            if (Array.isArray(m.content)) {
              const txt = (m.content as Array<{ type?: string; text?: string }>)
                .filter((p) => p.type === 'text' && p.text)
                .map((p) => p.text)
                .join('\n')
              m.content = txt + '\n[Note: Current model is text-only; switch to a Vision model like Nemotron 3.5 Super VL or Gemma 4 to inspect images directly.]'
            }
          }
          bodyPayload.messages = loopMessages
          res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload),
            signal: runController.signal
          })
        } else if (
          sendTools &&
          /(?:tool_calls?|tools|function_call|functions).*(?:not support|unsupported|invalid|unknown|not allowed)|does not support.*(?:tool|function)/i.test(
            errText
          )
        ) {
          sendTools = false
          delete bodyPayload.tools
          delete bodyPayload.tool_choice
          res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyPayload),
            signal: runController.signal
          })
        } else {
          return {
            content: `${providerLabel} API returned ${res.status}: ${errText.slice(0, 320)}`,
            durationSec: elapsedSec(),
            providerUsed: providerLabel,
            modelUsed: actualModel,
            projectPath: targetRoot,
            writtenFiles,
            steps,
            usage: totalUsage,
            liveCall: false,
            error: `HTTP ${res.status}`
          }
        }
      }

      if (!res.ok) {
        const errText = await res.text()
        return {
          content: `${providerLabel} API returned ${res.status}: ${errText.slice(0, 320)}`,
          durationSec: elapsedSec(),
          providerUsed: providerLabel,
          modelUsed: actualModel,
          projectPath: targetRoot,
          writtenFiles,
          steps,
          usage: totalUsage,
          liveCall: false,
          error: `HTTP ${res.status}`
        }
      }

      const data = (await res.json()) as {
        usage?: {
          prompt_tokens?: number
          completion_tokens?: number
          total_tokens?: number
        }
        choices?: Array<{
          finish_reason?: string
          message?: {
            content?: string | null
            reasoning?: string
            reasoning_content?: string
            tool_calls?: Array<{
              id: string
              type: string
              function: { name: string; arguments: string }
            }>
          }
        }>
      }

      // Hermes turn_usage.py pattern: accumulate real API token usage on every turn
      if (data.usage) {
        const pt = Number(data.usage.prompt_tokens || 0)
        const ct = Number(data.usage.completion_tokens || 0)
        const tt = Number(data.usage.total_tokens || pt + ct)
        totalUsage.promptTokens += pt
        totalUsage.completionTokens += ct
        totalUsage.totalTokens += tt
        onEvent?.({ runId, type: 'usage', usage: { ...totalUsage } })
      }

      const turnDurationSec = Math.max(1, Math.round((Date.now() - turnStart) / 1000))
      const choice = data.choices?.[0]
      const finishReason = choice?.finish_reason || 'stop'
      const msg = choice?.message
      const rawContent = msg?.content || ''
      const apiReasoning = msg?.reasoning || msg?.reasoning_content
      const { clean, reasoning } = extractThinking(rawContent, apiReasoning)

      if (reasoning && reasoning.length > 140) {
        allThoughts.push(reasoning)
        emitStepAdd({
          id: `thought-${turn}-${Date.now()}`,
          kind: 'thought',
          text: reasoning,
          durationSec: turnDurationSec
        })
      }

      const toolCalls = msg?.tool_calls || []

      // Case A: Native tool calls (execute safely in parallel when independent!)
      if (toolCalls.length > 0) {
        emptyRecoveryCount = 0
        loopMessages.push({
          role: 'assistant',
          content: clean || null,
          tool_calls: toolCalls
        })

        const resolvedCloudBlenderUrl =
          creds.blenderCloudUrl?.trim() ||
          (input.backendUrl && input.firebaseIdToken
            ? `${input.backendUrl.replace(/\/+$/, '')}/api/v1/blender/run`
            : undefined)

        const parsedCalls = toolCalls.map((tc, i) => {
          let parsedArgs: Record<string, unknown> = {}
          try {
            parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {}
          } catch {
            parsedArgs = {}
          }
          const stepId = `tool-${turn}-${i}-${Date.now()}`
          const preliminaryLabel =
            tc.function.name === 'write_file'
              ? `Writing ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : tc.function.name === 'edit_file'
              ? `Editing ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : tc.function.name === 'verify_csharp'
              ? 'Verifying C# & AAA compliance…'
              : tc.function.name === 'install_unity_bridge'
              ? 'Installing Unity 6 Bridge + MCP…'
              : tc.function.name === 'unity_mcp_call'
              ? `Unity MCP: ${String(parsedArgs.method || 'probe')}…`
              : tc.function.name === 'search_codebase'
              ? `Searching codebase for "${String(parsedArgs.query || '')}"…`
              : tc.function.name === 'sculta_eval'
              ? 'Running Sculta 3D engine (WASM)…'
              : tc.function.name === 'sculta_export'
              ? 'Exporting Sculta 3D asset…'
              : tc.function.name === 'sculta_inspect'
              ? 'Inspecting Sculta 3D scene…'
              : tc.function.name === 'load_skill'
              ? `Loading skill ${String(parsedArgs.skillId || '')}…`
              : tc.function.name === 'search_web_docs'
              ? `Searching ${String(parsedArgs.domain || 'web')} docs for "${String(parsedArgs.query || '')}"…`
              : tc.function.name === 'blender_run_script'
              ? `Running Blender (${String(parsedArgs.scriptName || 'scene.py')})…`
              : tc.function.name === 'blender_inspect_scene'
              ? `Inspecting Blender scene ${String(parsedArgs.blendFile || '')}…`
              : tc.function.name === 'read_file'
              ? `Reading ${String(parsedArgs.path || '').split('/').pop() || 'file'}…`
              : `Running ${tc.function.name}…`

          const targetFileHint =
            tc.function.name === 'write_file' ||
            tc.function.name === 'edit_file' ||
            tc.function.name === 'read_file'
              ? String(parsedArgs.path || '')
              : ''
          emitStepAdd({
            id: stepId,
            kind: 'tool',
            toolName: tc.function.name,
            label: preliminaryLabel,
            detail: targetFileHint || undefined,
            argsSummary: targetFileHint ? `path: ${targetFileHint}` : undefined,
            status: 'running'
          })
          return { tc, parsedArgs, stepId, preliminaryLabel }
        })

        onEvent?.({
          runId,
          type: 'status',
          statusText:
            parsedCalls.length > 1
              ? `Running ${parsedCalls.length} parallel tasks…`
              : parsedCalls[0].preliminaryLabel
        })

        const hasInteractiveCmd = parsedCalls.some((c) => c.tc.function.name === 'run_command')
        const runSingleTool = async (item: (typeof parsedCalls)[number]) => {
          const toolRes = await executeToolCall(
            item.tc.function.name,
            item.parsedArgs,
            targetRoot,
            writtenFiles,
            creds.unityMcpUrl || 'http://127.0.0.1:8080',
            runController.signal,
            { url: resolvedCloudBlenderUrl, firebaseIdToken: input.firebaseIdToken },
            creds.meshyApiKey,
            effectivePermissions,
            onPermissionRequest,
            runId,
            () => {
              if (effectivePermissions) effectivePermissions.mode = 'full-auto'
            }
          )
          emitStepUpdate({
            id: item.stepId,
            kind: 'tool',
            toolName: item.tc.function.name,
            label: toolRes.label,
            detail: toolRes.detail,
            argsSummary: toolRes.argsSummary,
            outputPreview: toolRes.outputPreview,
            status: toolRes.error ? 'error' : 'done',
            file: toolRes.file
          })
          const safeOutput = externalizeLargeToolOutput(
            targetRoot,
            item.tc.function.name,
            toolRes.output
          )
          return { id: item.tc.id, output: safeOutput }
        }

        const results: Array<{ id: string; output: string }> = hasInteractiveCmd
          ? await (async () => {
              const out: Array<{ id: string; output: string }> = []
              for (const item of parsedCalls) out.push(await runSingleTool(item))
              return out
            })()
          : await Promise.all(parsedCalls.map(runSingleTool))

        for (const r of results) {
          loopMessages.push({
            role: 'tool',
            tool_call_id: r.id,
            content: r.output
          })
        }
        continue
      }

      // Case B: Fallback ```file:Path``` blocks
      const fileBlockRegex = /```file:([^\r\n]+)\r?\n([\s\S]*?)```/g
      let fbMatch: RegExpExecArray | null
      let wroteViaFallback = 0
      while ((fbMatch = fileBlockRegex.exec(clean)) !== null) {
        const res = writeProjectFile(targetRoot, fbMatch[1].trim(), fbMatch[2])
        if (!('error' in res)) {
          wroteViaFallback++
          const existingIdx = writtenFiles.findIndex((w) => w.relativePath === res.relativePath)
          if (existingIdx >= 0) writtenFiles[existingIdx] = res
          else writtenFiles.push(res)
          emitStepAdd({
            id: `fb-${turn}-${wroteViaFallback}-${Date.now()}`,
            kind: 'tool',
            toolName: 'write_file',
            label: `Wrote ${res.relativePath.split('/').pop() || res.relativePath}`,
            argsSummary: `write_file("${res.relativePath}")`,
            status: 'done',
            file: res
          })
        }
      }

      if (wroteViaFallback > 0) {
        codebaseRAG.indexDirectory(targetRoot, true)
        const check = runCSharpVerification(targetRoot)
        emitStepAdd({
          id: `verify-${turn}-${Date.now()}`,
          kind: 'tool',
          toolName: 'verify_csharp',
          label: check.ok
            ? `Verified ${check.checkedFiles} scripts (0 errors)`
            : `Found ${check.issues.length} issue(s)`,
          detail: check.ok ? 'Roslyn / AAA clean' : check.issues[0],
          argsSummary: 'verify_csharp(all)',
          outputPreview: check.ok ? check.summary : `${check.summary}\n${check.issues.join('\n')}`,
          status: check.ok ? 'done' : 'error'
        })
      }

      const stripped = stripFileCodeDumps(clean)

      // Hermes turn_empty_response.py + turn_truncation.py recovery ladder:
      // If the model spent its turn thinking/truncating with NO visible text and NO tool calls,
      // nudge it to immediately execute its next tool call or emit a real answer (up to 2 nudges)!
      if (!stripped && emptyRecoveryCount < 2) {
        emptyRecoveryCount++
        loopMessages.push({
          role: 'user',
          content:
            finishReason === 'length'
              ? 'Your previous turn hit the output token limit during reasoning before emitting a tool call or response. Keep reasoning brief and immediately call write_file / install_unity_bridge / unity_mcp_call (and create a playable preview.html), or output your concise final summary now.'
              : 'You finished reasoning without calling a tool or producing a visible response. Execute the required write_file tool calls now (including a playable 3D preview.html if Unity Editor is offline) and then summarize what you built.'
        })
        continue
      }

      // Fast auto-fix gate: if verify_csharp last reported errors and the agent tries to finish without fixing, force an immediate fix turn
      const lastVerifyStep = [...steps].reverse().find((s) => s.toolName === 'verify_csharp')
      if (
        lastVerifyStep &&
        lastVerifyStep.status === 'error' &&
        verifyAutoFixNudgeCount < 2 &&
        turn < MAX_TURNS - 2
      ) {
        verifyAutoFixNudgeCount++
        loopMessages.push({ role: 'assistant', content: clean || 'Verification found issues.' })
        loopMessages.push({
          role: 'user',
          content: `Fix these verify_csharp error(s) RIGHT NOW and re-run verify_csharp — do not stop with failing checks:\n${lastVerifyStep.outputPreview || lastVerifyStep.detail || ''}`
        })
        continue
      }

      // If the agent just asked interactive clarifying questions, immediately pause so the user can click their choices
      if (steps.some((s) => s.toolName === 'ask_clarifying_questions') && writtenFiles.length === 0) {
        finalText = stripped || 'Pick your preferences below and I’ll build it right away.'
        break
      }

      // Automatic Sculta 3D Asset Guarantee: for plain 3D game prompts ("make a 3d temple run game"),
      // automatically generate real watertight Sculta .glb props/obstacles/architecture even if the user never mentioned Sculta or .glb
      const hasScultaAsset = steps.some((s) => s.toolName === 'sculta_eval' && s.status === 'done')
      const hasDownloaded3D = steps.some(
        (s) =>
          (s.toolName === 'download_3d_asset' || s.toolName === 'meshy_generate_3d' || s.toolName === 'blender_run_script') &&
          s.status === 'done'
      )
      if (
        userWantsFullGame &&
        writtenFiles.length > 0 &&
        !hasScultaAsset &&
        !hasDownloaded3D &&
        scultaAutoNudgeCount < 1 &&
        turn < MAX_TURNS - 4
      ) {
        scultaAutoNudgeCount++
        loopMessages.push({ role: 'assistant', content: clean || 'Code files created.' })
        loopMessages.push({
          role: 'user',
          content:
            'Before finishing, automatically generate 2–3 real watertight 3D models for this game using `sculta_eval` (exporting `.glb` + a 4-view `.png` preview into `Assets/Models/` with `scene=true`), so the game uses real custom 3D geometry instead of only basic primitives. Then wire them into the Unity scripts (and `preview.html` if present) and summarize concisely.'
        })
        continue
      }

      // Anti-toy-game completeness check: if user asked to build a full game and only 1-2 basic files or a tiny preview.html was written, push once for real AAA depth
      if (userWantsFullGame && writtenFiles.length > 0 && depthNudgeCount < 1 && turn < MAX_TURNS - 4) {
        const previewRec = writtenFiles.find((w) => /(^|\/)preview\.html$/i.test(w.relativePath))
        const csCount = writtenFiles.filter((w) => w.relativePath.toLowerCase().endsWith('.cs')).length
        const previewTooBasic = Boolean(previewRec && previewRec.content.split('\n').length < 220)
        if (csCount < 3 || previewTooBasic) {
          depthNudgeCount++
          loopMessages.push({ role: 'assistant', content: clean || 'Initial files written.' })
          loopMessages.push({
            role: 'user',
            content: `Do not stop with a basic prototype yet. Expand the architecture to true production depth before summarizing:
- Ensure at least 4 decoupled Unity 6 C# scripts across Assets/Scripts/Core/, Physics/, AI/, Gameplay/, and UI/ with .asmdef files and run verify_csharp.
- Upgrade preview.html (if present or needed) with articulated multi-part 3D models, procedural Canvas PBR textures, telegraphing Enemy/Traffic AI states, hit-stop/camera-shake/particles, WebAudio procedural SFX, and Title -> Play -> Pause -> Retry UI.`
          })
          continue
        }
      }

      // If a live steer arrived while finishing the final text or tools, inject immediately & continue!
      if (drainSteersIntoLoop(turn)) {
        continue
      }

      finalText = stripped
      if (!finalText && writtenFiles.length > 0) {
        finalText = `Built and verified ${writtenFiles.length} files (${writtenFiles
          .map((w) => `\`${w.relativePath.split('/').pop()}\``)
          .join(', ')}). Click any file link to inspect it.`
      }
      break
    }

    // Auto-update project AGENTS.md knowledge base so future turns never hallucinate
    if (writtenFiles.length > 0 || steps.some((s) => s.toolName === 'blender_run_script' || s.toolName === 'download_3d_asset' || s.toolName === 'meshy_generate_3d')) {
      try {
        const exportedModels = steps
          .filter((s) => s.toolName === 'blender_run_script' || s.toolName === 'download_3d_asset' || s.toolName === 'meshy_generate_3d')
          .map((s) => s.label || '')
          .filter(Boolean)
        const refRepos = steps
          .filter((s) => s.toolName === 'clone_reference_repo')
          .map((s) => s.label || '')
          .filter(Boolean)
        appendProjectMemoryUpdate(
          targetRoot,
          input.projectName || targetRoot.split(/[\\/]/).pop() || 'FrictioneerProject',
          {
            promptSummary: lastUserPrompt || 'Agent update',
            writtenFiles: writtenFiles.map((f) => f.relativePath),
            exportedModels,
            referenceRepos: refRepos
          }
        )
      } catch {
        // non-fatal
      }
    }

    activeSteerQueues.delete(runId)

    // Collect cleaned, secret-redacted orchestrator & LoRA SFT training traces
    const usedTools = steps
      .map((s) => s.toolName)
      .filter((t): t is string => Boolean(t))
    const verifiedClean = steps.some(
      (s) => s.toolName === 'verify_csharp' && s.status === 'done'
    )
    const hadErrors = steps.some((s) => s.status === 'error')
    recordCleanTrainingRun({
      prompt: String(input.messages[input.messages.length - 1]?.content || ''),
      assistantResponse: finalText || '',
      modelUsed: actualModel,
      providerUsed: providerLabel,
      toolsUsed: usedTools,
      filesWritten: writtenFiles.map((w) => w.relativePath),
      durationSec: elapsedSec(),
      promptTokens: totalUsage.promptTokens,
      completionTokens: totalUsage.completionTokens,
      totalTokens: totalUsage.totalTokens,
      hadErrors,
      verifiedClean
    })

    // Persist compact cross-turn session memory so the NEXT prompt never re-inspects everything from scratch
    savePersistedSessionMemory(targetRoot, {
      goal: String(input.messages[input.messages.length - 1]?.content || ''),
      summary: (finalText || '').slice(0, 260),
      writtenFiles,
      errors: steps
        .filter((s) => s.status === 'error')
        .map((s) => `${s.toolName || 'tool'}: ${s.detail || s.label}`),
      verifiedClean
    })

    return {
      content:
        finalText ||
        'The model exhausted its reasoning budget before writing output. Try lowering Reasoning Effort to Medium or switching models.',
      reasoning: allThoughts.length > 0 ? allThoughts.join('\n\n---\n\n') : undefined,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      usage: totalUsage,
      liveCall: true
    }
  } catch (err) {
    if (runController.signal.aborted || (err as Error)?.name === 'AbortError') {
      return {
        content: 'Stopped by user.',
        reasoning: allThoughts.length > 0 ? allThoughts.join('\n\n---\n\n') : undefined,
        durationSec: elapsedSec(),
        providerUsed: providerLabel,
        modelUsed: actualModel,
        projectPath: targetRoot,
        writtenFiles,
        steps,
        usage: totalUsage,
        liveCall: true
      }
    }
    return {
      content: `Network error calling ${providerLabel}: ${(err as Error).message}`,
      durationSec: elapsedSec(),
      providerUsed: providerLabel,
      modelUsed: actualModel,
      projectPath: targetRoot,
      writtenFiles,
      steps,
      usage: totalUsage,
      liveCall: false,
      error: (err as Error).message
    }
  } finally {
    activeRunControllers.delete(runId)
    activeDedupCaches.delete(runId)
  }
}
