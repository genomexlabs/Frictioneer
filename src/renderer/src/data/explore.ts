export interface PluginItem {
  id: string
  name: string
  description: string
  category:
    | 'Featured'
    | 'Game Engines & MCPs'
    | '3D Generation & Assets'
    | 'Heavy Physics Packs'
    | 'Audio, VFX & Shaders'
    | 'Integrations & Cloud'
  iconBg: string
  iconFg: string
  iconLabel: string
  repoOrProvider: string
  installed: boolean
  verified: boolean
  optional?: boolean
  configHint: string
}

export interface SkillItem {
  id: string
  name: string
  description: string
  category: 'Physics' | '3D Pipeline' | 'Gameplay' | 'Rendering' | 'QA' | 'Architecture'
  enabled: boolean
  promptSnippet: string
  stars: string
  author: string
  iconBg: string
  iconLabel: string
}

export interface ThemeItem {
  id: 'obsidian-cobalt' | 'midnight-graphite' | 'amber-forge' | 'emerald-matrix' | 'violet-nebula'
  name: string
  author: string
  group: 'Popular' | 'By Frictioneer'
  description: string
  wallpaperName: string
  effect: string
  version: string
  chromeColor: string
  canvasColor: string
  surfaceColor: string
  accentColor: string
  wallpaperCss: string
  hasDitherOverlay?: boolean
}

export const PLUGINS_CATALOG: PluginItem[] = [
  // Featured & Engines
  {
    id: 'unity-mcp',
    name: 'Unity MCP (IvanMurzak)',
    description: 'RQL scene queries, Play Mode runtime debugging, and custom C# [McpPluginTool] bridge',
    category: 'Game Engines & MCPs',
    iconBg: '#1F242D',
    iconFg: '#FFFFFF',
    iconLabel: 'U6',
    repoOrProvider: 'github.com/IvanMurzak/Unity-MCP',
    installed: true,
    verified: true,
    configHint: 'SignalR loopback ws://127.0.0.1:8080'
  },
  {
    id: 'unity-render-streaming',
    name: 'Unity Render Streaming',
    description: '60fps NVENC WebRTC live Editor & Play Mode viewport stream with mouse/WASD passthrough',
    category: 'Game Engines & MCPs',
    iconBg: '#25356B',
    iconFg: '#93B4FF',
    iconLabel: 'RS',
    repoOrProvider: 'com.unity.renderstreaming',
    installed: true,
    verified: true,
    configHint: 'Signaling ws://127.0.0.1:8090'
  },
  {
    id: 'godot-mcp',
    name: 'Godot 4 MCP',
    description: 'Edit Godot 4.x scenes, GDScript nodes, physics layers, and GdUnit4 test runs',
    category: 'Game Engines & MCPs',
    iconBg: '#1E3A5F',
    iconFg: '#60A5FA',
    iconLabel: 'GD',
    repoOrProvider: 'github.com/Coding-Solo/godot-mcp',
    installed: false,
    verified: true,
    configHint: 'Requires Godot 4.3+ headless or editor bridge'
  },
  {
    id: 'unreal-mcp',
    name: 'Unreal Engine 5 MCP',
    description: 'Control Blueprints, Chaos Destruction, Lumen lighting, and Actor spawning via GameDev-MCP',
    category: 'Game Engines & MCPs',
    iconBg: '#18181F',
    iconFg: '#E2E8F0',
    iconLabel: 'UE',
    repoOrProvider: 'github.com/IvanMurzak/GameDev-MCP-Server',
    installed: false,
    verified: true,
    configHint: 'UE 5.4+ Editor Plugin'
  },
  {
    id: 'blender-mcp',
    name: 'Blender Pro Bridge (Optional)',
    description: 'Opt-in DCC bridge for custom sculpting & Geometry Nodes—not required for core 3D workflows',
    category: 'Game Engines & MCPs',
    iconBg: '#E87D0D',
    iconFg: '#FFFFFF',
    iconLabel: 'BL',
    repoOrProvider: 'github.com/ahujasid/mcp-for-blender',
    installed: false,
    verified: true,
    optional: true,
    configHint: 'TCP port 9876 (only if Blender is installed)'
  },

  // 3D Generation & Assets
  {
    id: 'tripo3d',
    name: 'Tripo3D Enterprise',
    description: 'Ultra-fast Image-to-3D, quad remeshing, smart low-poly reduction, and automatic skeleton rigging',
    category: '3D Generation & Assets',
    iconBg: '#0EA5E9',
    iconFg: '#FFFFFF',
    iconLabel: 'T3',
    repoOrProvider: 'api.tripo3d.ai',
    installed: true,
    verified: true,
    configHint: 'Enterprise API key + webhook ingest'
  },
  {
    id: 'meshy-api',
    name: 'Meshy PBR Studio',
    description: 'Game-ready Image-to-3D with clean UV unwrapping and 4K Albedo/Normal/Roughness/Metallic maps',
    category: '3D Generation & Assets',
    iconBg: '#7C3AED',
    iconFg: '#FFFFFF',
    iconLabel: 'MS',
    repoOrProvider: 'api.meshy.ai',
    installed: true,
    verified: true,
    configHint: 'Pro/Enterprise REST API'
  },
  {
    id: 'hyper3d-rodin',
    name: 'Hyper3D Rodin',
    description: 'High-fidelity hard-surface hero props, vehicles, weapons, and intricate architectural geometry',
    category: '3D Generation & Assets',
    iconBg: '#111827',
    iconFg: '#FACC15',
    iconLabel: 'RD',
    repoOrProvider: 'hyperhuman.deemos.com',
    installed: false,
    verified: true,
    configHint: 'Business tier API key'
  },
  {
    id: 'hunyuan3d',
    name: 'Hunyuan3D 2.0 (Cloud / Local)',
    description: 'Open-weights high-res voxel & mesh synthesis—run on Tencent Cloud or self-host on local GPU',
    category: '3D Generation & Assets',
    iconBg: '#0F766E',
    iconFg: '#CCFBF1',
    iconLabel: 'HY',
    repoOrProvider: 'github.com/Tencent/Hunyuan3D-2',
    installed: false,
    verified: true,
    configHint: 'Pay-as-you-go or Local CUDA Worker'
  },
  {
    id: 'sculta-3d',
    name: 'Sculta 3D Engine (WASM)',
    description: 'Bundled pure-Rust 3D modeling engine (~15ms cold start, zero GPU): declarative Sculta-Pipe, booleans, bevels, lint, studio PNG renders & GLB/OBJ/STL/STEP export',
    category: '3D Generation & Assets',
    iconBg: '#0D9488',
    iconFg: '#FFFFFF',
    iconLabel: 'SC',
    repoOrProvider: 'github.com/garvit-arora/sculta',
    installed: true,
    verified: true,
    configHint: 'Built-in WASM runtime — zero install or API key needed'
  },
  {
    id: 'polyhaven',
    name: 'Poly Haven 4K Library',
    description: 'Instant CC0 4K PBR materials, studio & outdoor HDRI skyboxes, and realistic environment props',
    category: '3D Generation & Assets',
    iconBg: '#EA580C',
    iconFg: '#FFFFFF',
    iconLabel: 'PH',
    repoOrProvider: 'api.polyhaven.com',
    installed: true,
    verified: true,
    configHint: 'Zero API key required — active by default'
  },
  {
    id: 'gltf-coacd',
    name: 'glTF-Transform + CoACD',
    description: 'Native zero-Blender mesh optimization, KTX2 compression, LODs, and multi-convex physics colliders',
    category: '3D Generation & Assets',
    iconBg: '#16A34A',
    iconFg: '#FFFFFF',
    iconLabel: 'GX',
    repoOrProvider: 'github.com/donmccurdy/glTF-Transform',
    installed: true,
    verified: true,
    configHint: 'Bundled native Node worker'
  },

  // Heavy Physics Packs
  {
    id: 'libre-fracture',
    name: 'Libre Fracture 2.0',
    description: 'Real-time Voronoi mesh destruction, structural stress graphs, interior materials, and chunk pooling',
    category: 'Heavy Physics Packs',
    iconBg: '#DC2626',
    iconFg: '#FFFFFF',
    iconLabel: 'LF',
    repoOrProvider: 'github.com/HunterProduction/unity-libre-fracture-2.0',
    installed: true,
    verified: true,
    configHint: 'Auto-installs into Unity Packages/manifest.json'
  },
  {
    id: 'open-kcc',
    name: 'OpenKCC Character Engine',
    description: 'AAA kinematic character controller with steep slopes, moving platforms, climbing, and Netcode sync',
    category: 'Heavy Physics Packs',
    iconBg: '#2563EB',
    iconFg: '#FFFFFF',
    iconLabel: 'KC',
    repoOrProvider: 'github.com/nicholas-maltbie/OpenKCC',
    installed: true,
    verified: true,
    configHint: 'UPM package + input action presets'
  },
  {
    id: 'fusion-gpu-physics',
    name: 'Fusion GPU Fluids & Cloth',
    description: 'Compute-shader XPBD particle fluids, tearable cloth, and pressure soft bodies running on GPU',
    category: 'Heavy Physics Packs',
    iconBg: '#0891B2',
    iconFg: '#FFFFFF',
    iconLabel: 'XP',
    repoOrProvider: 'github.com/Ninjajie/Fusion',
    installed: false,
    verified: true,
    configHint: 'Requires URP/HDRP Compute Shader support'
  },
  {
    id: 'unity-dots-physics',
    name: 'Unity DOTS Physics (Burst)',
    description: 'Multi-threaded Burst-compiled rigidbody engine for 10,000+ simultaneous debris & swarm bodies',
    category: 'Heavy Physics Packs',
    iconBg: '#374151',
    iconFg: '#F9FAFB',
    iconLabel: 'DT',
    repoOrProvider: 'com.unity.physics',
    installed: true,
    verified: true,
    configHint: 'Unity Entities + Burst Compiler'
  },
  {
    id: 'articulation-vehicles',
    name: 'PhysX 5 Articulation Rigs',
    description: 'Zero-jitter ArticulationBody templates for heavy vehicle suspensions, cranes, chains, and mechs',
    category: 'Heavy Physics Packs',
    iconBg: '#4F46E5',
    iconFg: '#FFFFFF',
    iconLabel: 'AB',
    repoOrProvider: 'Frictioneer Native Physics Pack',
    installed: true,
    verified: true,
    configHint: 'Built-in PhysX 5 solver presets'
  },

  // Audio, VFX & Shaders
  {
    id: 'elevenlabs-sfx',
    name: 'ElevenLabs SFX & Voice',
    description: 'Generate spatial explosions, footsteps, ambient soundscapes, and NPC voice lines straight to Assets/',
    category: 'Audio, VFX & Shaders',
    iconBg: '#18181B',
    iconFg: '#FFFFFF',
    iconLabel: 'XI',
    repoOrProvider: 'api.elevenlabs.io',
    installed: false,
    verified: true,
    configHint: 'API key for SFX v2 + Voice'
  },
  {
    id: 'vfx-graph-kit',
    name: 'VFX & Shader Graph Kit',
    description: 'Procedural fire, volumetric smoke, rain splash collisions, and HLSL cel/PBR shader templates',
    category: 'Audio, VFX & Shaders',
    iconBg: '#9333EA',
    iconFg: '#FFFFFF',
    iconLabel: 'VX',
    repoOrProvider: 'com.unity.visualeffectgraph',
    installed: true,
    verified: true,
    configHint: 'URP / HDRP compatible'
  },

  // Integrations & Cloud
  {
    id: 'github-lfs',
    name: 'GitHub + Git LFS',
    description: 'Repositories, pull requests, automated Unity Cloud Build checks, and large 3D binary tracking',
    category: 'Integrations & Cloud',
    iconBg: '#24292F',
    iconFg: '#FFFFFF',
    iconLabel: 'GH',
    repoOrProvider: 'github.com',
    installed: true,
    verified: true,
    configHint: 'OAuth / PAT with LFS enabled'
  },
  {
    id: 'linear-issues',
    name: 'Linear Game Tracker',
    description: 'Bug tickets become QA Playtest threads, and fixed builds automatically update issue states',
    category: 'Integrations & Cloud',
    iconBg: '#5E6AD2',
    iconFg: '#FFFFFF',
    iconLabel: 'LN',
    repoOrProvider: 'linear.app',
    installed: false,
    verified: true,
    configHint: 'Linear OAuth'
  },
  {
    id: 'sentry-game',
    name: 'Sentry Crash & Telemetry',
    description: 'Investigate Unity C# exceptions, frame drops, and physics solver spikes across playtest builds',
    category: 'Integrations & Cloud',
    iconBg: '#362D59',
    iconFg: '#C4B5FD',
    iconLabel: 'SN',
    repoOrProvider: 'sentry.io',
    installed: false,
    verified: true,
    configHint: 'Sentry Unity SDK'
  },
  {
    id: 'steamworks-sdk',
    name: 'Steamworks Build & Depot',
    description: 'Automate Steam depot uploads, achievements, lobby networking, and playtest branch publishing',
    category: 'Integrations & Cloud',
    iconBg: '#1B2838',
    iconFg: '#66C0F4',
    iconLabel: 'ST',
    repoOrProvider: 'partner.steamgames.com',
    installed: false,
    verified: true,
    configHint: 'SteamCMD + AppID'
  }
]

export const SKILLS_CATALOG: SkillItem[] = [
  {
    id: 'skill-voronoi-destruction',
    name: 'Voronoi Structural Destruction',
    description: 'Pre-fractures load-bearing pillars/walls with Libre Fracture 2.0, stress thresholds, and pooled debris chunks',
    category: 'Physics',
    enabled: true,
    promptSnippet: 'Use LibreFracture2 with connectivity graph + 120-chunk object pool + impact impulse > 18N',
    stars: '14.2k',
    author: 'Frictioneer Physics',
    iconBg: '#2A1818',
    iconLabel: 'LF'
  },
  {
    id: 'skill-coacd-colliders',
    name: 'CoACD Auto-Collider Prep',
    description: 'Decomposes generated Image-to-3D meshes into accurate multi-hull convex colliders instead of crude box colliders',
    category: '3D Pipeline',
    enabled: true,
    promptSnippet: 'Run CoACD (threshold=0.05, maxHulls=16) + bottom-center pivot normalization before Unity import',
    stars: '11.8k',
    author: 'Frictioneer 3D',
    iconBg: '#162821',
    iconLabel: 'CD'
  },
  {
    id: 'skill-articulation-vehicles',
    name: 'PhysX 5 Articulation Vehicle Rig',
    description: 'Builds multi-wheel suspension, torque curves, anti-roll bars, and destructible chassis joints using ArticulationBody',
    category: 'Physics',
    enabled: true,
    promptSnippet: 'Configure ArticulationBody drive stiffness/damping, substeps=8, and tire friction curves',
    stars: '9.4k',
    author: 'Frictioneer Physics',
    iconBg: '#1B1F36',
    iconLabel: 'AB'
  },
  {
    id: 'skill-openkcc',
    name: 'AAA Kinematic Character Controller',
    description: 'Wires OpenKCC with coyote time, slope limits, moving platform inertia, and inverse kinematics foot placement',
    category: 'Gameplay',
    enabled: true,
    promptSnippet: 'Attach OpenKCC + InputSystem PlayerInput + Cinemachine 3rd-person orbit rig',
    stars: '8.7k',
    author: 'OpenKCC',
    iconBg: '#17253B',
    iconLabel: 'KC'
  },
  {
    id: 'skill-diagnosing-bugs',
    name: 'Diagnosing Bugs',
    description: 'Debug hard physics and C# bugs by building a tight pass/fail feedback loop, reproducing, and fixing cleanly',
    category: 'QA',
    enabled: true,
    promptSnippet: 'Reproduce with deterministic seed, isolate failing collider/script, verify fix in Play Mode',
    stars: '346.5k',
    author: 'Matt Pocock',
    iconBg: '#22232A',
    iconLabel: 'DB'
  },
  {
    id: 'skill-codebase-design',
    name: 'Codebase Design (SOA & .asmdef)',
    description: 'Design deep Unity modules with ScriptableObject EventChannels, clean interfaces, and strict .asmdef boundaries',
    category: 'Architecture',
    enabled: true,
    promptSnippet: 'Enforce AAA-01 SOA EventChannels and AAA-02 .asmdef assembly boundaries',
    stars: '346.5k',
    author: 'Matt Pocock',
    iconBg: '#22232A',
    iconLabel: 'AD'
  },
  {
    id: 'skill-frontend-design',
    name: 'Game HUD & Frontend Design',
    description: 'Give game menus, HUDs, and WebGL playable prototypes a deliberate visual direction that never looks like template defaults',
    category: 'Rendering',
    enabled: true,
    promptSnippet: 'Craft intentional typography, diegetic HUD feedback, and smooth motion transitions',
    stars: '207.8k',
    author: 'Anthropic',
    iconBg: '#25211E',
    iconLabel: 'UI'
  },
  {
    id: 'skill-dotnet-perf',
    name: '.NET & Unity Performance Anti-Patterns',
    description: 'Scan C# gameplay code for GC allocations, LINQ-in-Update, boxing, and NonAlloc physics violations',
    category: 'QA',
    enabled: true,
    promptSnippet: 'Audit FixedUpdate/Update for zero GC allocs and NonAlloc physics queries',
    stars: '6.6k',
    author: '.NET',
    iconBg: '#241B35',
    iconLabel: 'C#'
  },
  {
    id: 'skill-roslyn-zero-error',
    name: 'Roslyn Zero-Error C# Pipeline',
    description: 'Validates every generated C# script against Unity assemblies before triggering Editor domain reload',
    category: 'QA',
    enabled: true,
    promptSnippet: 'Compile-check C# AST via Roslyn before writing to Assets/Scripts/',
    stars: '5.9k',
    author: 'Frictioneer QA',
    iconBg: '#192924',
    iconLabel: 'RS'
  },
  {
    id: 'skill-playmode-vision-qa',
    name: 'Closed-Loop Play Mode Vision QA',
    description: 'Enters Play Mode, captures live viewport frames + physics telemetry, and self-heals clipping or NaN explosions',
    category: 'QA',
    enabled: true,
    promptSnippet: 'Enter Play Mode for 6s, sample FPS/penetration depth/console logs, auto-patch regressions',
    stars: '4.8k',
    author: 'Frictioneer QA',
    iconBg: '#1A2433',
    iconLabel: 'QA'
  },
  {
    id: 'skill-urp-lighting',
    name: 'Cinematic URP/HDRP Lighting',
    description: 'Fetches Poly Haven 4K HDRIs, sets up volumetric fog, ACES tonemapping, contact shadows, and baked light probes',
    category: 'Rendering',
    enabled: false,
    promptSnippet: 'Apply Poly Haven HDRI + Volume Profile (Bloom, ACES, SSAO, Volumetric Fog)',
    stars: '4.1k',
    author: 'Poly Haven',
    iconBg: '#2E2016',
    iconLabel: 'UR'
  },
  {
    id: 'skill-gpu-fluids',
    name: 'XPBD GPU Fluid & Cloth Sim',
    description: 'Configures Compute Shader particle emitters, SDF collision bounds, and tearable cloth constraints',
    category: 'Physics',
    enabled: false,
    promptSnippet: 'Attach Fusion XPBD solver with 16k particle budget and mesh SDF colliders',
    stars: '3.7k',
    author: 'Fusion GPU',
    iconBg: '#14272E',
    iconLabel: 'XP'
  },
  {
    id: 'skill-photoreal-3d-20',
    name: 'Photoreal 3D Ecosystem (20 Repos)',
    description: 'Curated 20-repo open-source 3D stack: Blender MCP, three-gpu-pathtracer, OIDN, TRELLIS.2, PartCrafter, FreeCAD, CadQuery, MPFB2, Material Maker, MaterialX, COLMAP, SuperSplat & model-viewer',
    category: 'Rendering',
    enabled: true,
    promptSnippet: 'Load @Skill:photoreal-3d-ecosystem-20 and choose the best open-source 3D repo/tool for photoreal lighting, CAD, PBR materials, or rigged characters',
    stars: '230k+',
    author: 'Open Source 3D',
    iconBg: '#142A27',
    iconLabel: '3D'
  }
]

export const THEMES_CATALOG: ThemeItem[] = [
  {
    id: 'obsidian-cobalt',
    name: 'Classic',
    author: 'Frictioneer Studio',
    group: 'Popular',
    description: 'Neutral charcoal dark surfaces (#0A0A0B / #131314) paired with calm teal-emerald accents (#2B948B)',
    wallpaperName: 'Classic Lagoon',
    effect: 'Dither',
    version: '1.2.0, Dec 14',
    chromeColor: '#0A0A0B',
    canvasColor: '#131314',
    surfaceColor: '#18191B',
    accentColor: '#2B948B',
    wallpaperCss:
      'radial-gradient(ellipse 85% 70% at 32% 28%, rgba(43,148,139,0.42) 0%, rgba(16,28,27,0.92) 55%, #0A0A0B 100%)',
    hasDitherOverlay: true
  },
  {
    id: 'midnight-graphite',
    name: 'Alpine Mist',
    author: 'Community',
    group: 'Popular',
    description: 'Crisp glacier-blue horizon with cool slate-graphite studio chrome and sky accents',
    wallpaperName: 'Alpine Peak',
    effect: 'Dither',
    version: '1.1.0, Nov 28',
    chromeColor: '#08090B',
    canvasColor: '#0E1014',
    surfaceColor: '#171C26',
    accentColor: '#38BDF8',
    wallpaperCss:
      'linear-gradient(175deg, #6A97B8 0%, #8CB5CF 44%, #3B556B 72%, #131B26 100%)'
  },
  {
    id: 'emerald-matrix',
    name: 'Lagoon Depth',
    author: 'Community',
    group: 'Popular',
    description: 'Luminous emerald-teal waters paired with dark low-fatigue forest obsidian',
    wallpaperName: 'Emerald Reef',
    effect: 'Glass',
    version: '1.0.4, Dec 02',
    chromeColor: '#070B09',
    canvasColor: '#0D1310',
    surfaceColor: '#15221C',
    accentColor: '#10B981',
    wallpaperCss:
      'radial-gradient(circle at 38% 35%, #5EEAD4 0%, #0F766E 45%, #0B2E29 80%, #071715 100%)'
  },
  {
    id: 'violet-nebula',
    name: 'Akane Dusk',
    author: 'Frictioneer Studio',
    group: 'Popular',
    description: 'Electric twilight violet atmosphere for stylized art direction and VFX',
    wallpaperName: 'Twilight Horizon',
    effect: 'Glow',
    version: '1.3.0, Dec 10',
    chromeColor: '#0A090E',
    canvasColor: '#111018',
    surfaceColor: '#1E1A2D',
    accentColor: '#8B5CF6',
    wallpaperCss:
      'radial-gradient(ellipse 90% 80% at 25% 20%, #7C3AED 0%, #3B1E6E 48%, #161026 82%, #0B0912 100%)'
  },
  {
    id: 'amber-forge',
    name: 'Amber Forge',
    author: 'Frictioneer Studio',
    group: 'By Frictioneer',
    description: 'Warm tungsten-charcoal workstation inspired by AAA DCC engines',
    wallpaperName: 'Forge Sparks',
    effect: 'Dither',
    version: '1.0.8, Dec 05',
    chromeColor: '#0B0A09',
    canvasColor: '#12110F',
    surfaceColor: '#211D17',
    accentColor: '#F59E0B',
    wallpaperCss:
      'radial-gradient(ellipse 80% 75% at 72% 22%, rgba(245,158,11,0.45) 0%, rgba(48,32,14,0.88) 52%, #0D0B09 100%)',
    hasDitherOverlay: true
  }
]
