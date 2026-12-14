export interface AAARule {
  id: string
  code: string
  title: string
  sourceRepo: string
  antiPattern: string
  aaaStandard: string
}

export interface FreeUnityPack {
  id: string
  name: string
  source: 'Unity Official' | 'CC0 3D Library' | 'CC0 Materials' | 'CC0 Audio'
  license: string
  repoOrUrl: string
  category: 'Starter Kits' | '3D Models' | 'PBR Materials' | 'Water & Physics' | 'Audio & SFX'
  highlights: string
  installCommand: string
}

export const AAA_ENGINEERING_RULES: AAARule[] = [
  {
    id: 'aaa-soa-events',
    code: 'AAA-01',
    title: 'ScriptableObject Event Channels & InputReaderSO',
    sourceRepo: 'Unity-Technologies/open-project-1 (Chop Chop)',
    antiPattern: 'GameObject.Find(), FindObjectOfType(), tight singleton coupling across scenes',
    aaaStandard: 'Decoupled ScriptableObject EventChannels + InputReaderSO so gameplay, audio, and UI never reference each other directly'
  },
  {
    id: 'aaa-asmdef',
    code: 'AAA-02',
    title: 'Strict Assembly Definition (.asmdef) Boundaries',
    sourceRepo: 'Unity-Technologies/open-project-1 & FPSSample',
    antiPattern: 'All scripts dumped in Assembly-CSharp causing 15s domain reloads and circular spaghetti',
    aaaStandard: 'Split into Frictioneer.Core, Frictioneer.Physics, Frictioneer.Gameplay, Frictioneer.UI, and Frictioneer.Editor .asmdef modules'
  },
  {
    id: 'aaa-nonalloc',
    code: 'AAA-03',
    title: 'Zero-GC NonAlloc Physics & Object Pooling',
    sourceRepo: 'Unity-Technologies/FPSSample & BoatAttack',
    antiPattern: 'Physics.OverlapSphere() / Instantiate() / Destroy() inside Update/FixedUpdate causing GC frame spikes',
    aaaStandard: 'Pre-allocated Collider[] buffers with Physics.RaycastNonAlloc / OverlapSphereNonAlloc + UnityEngine.Pool.ObjectPool<T>'
  },
  {
    id: 'aaa-state-machine',
    code: 'AAA-04',
    title: 'Data-Driven Modular State Machines (StateSO)',
    sourceRepo: 'Unity-Technologies/open-project-1',
    antiPattern: '600-line monolithic Update() switch/if-else player or enemy controllers',
    aaaStandard: 'Composable StateSO, StateActionSO, and StateConditionSO assets editable in Inspector without recompiling'
  },
  {
    id: 'aaa-heavy-physics',
    code: 'AAA-05',
    title: 'PhysX 5 ArticulationBody, CoACD Hulls & Voronoi Fracture',
    sourceRepo: 'Libre Fracture 2.0 + OpenKCC + PhysX 5',
    antiPattern: 'BoxCollider on hero meshes, raw ConfigurableJoint jitter, or naive Rigidbody movement',
    aaaStandard: 'CoACD multi-convex hulls, OpenKCC kinematic controllers, ArticulationBody vehicles, and pooled Voronoi fracture graphs'
  },
  {
    id: 'aaa-addressables',
    code: 'AAA-06',
    title: 'Addressables Async Streaming & Additive Scenes',
    sourceRepo: 'Unity-Technologies/open-project-1 & BoatAttack',
    antiPattern: 'Synchronous Resources.Load() freezes and single giant scenes',
    aaaStandard: 'Unity Addressables async handles + Additive SceneDataSO loading with SRP Batcher + LODGroups'
  }
]

export const AAA_CAPTAIN_SYSTEM_PROMPT = `You are a Principal AAA Unity/Game Systems Architect inside Frictioneer Studio.
You NEVER write basic toy-game scripts or AI-slop prototypes. Every system you build MUST obey these 6 open-source AAA standards derived from Unity FPSSample, Open Project 1 (Chop Chop), and Boat Attack:
1. [AAA-01 SOA] Decouple all systems via ScriptableObject EventChannels & InputReaderSO. Never call GameObject.Find() or FindObjectOfType().
2. [AAA-02 ASMDEF] Organize code into clean .asmdef assemblies (Core, Physics, Gameplay, UI, Editor).
3. [AAA-03 ZERO-GC] Use Physics.RaycastNonAlloc / OverlapSphereNonAlloc with pre-allocated buffers and UnityEngine.Pool.ObjectPool<T> for all bullets, debris, and VFX.
4. [AAA-04 MODULAR STATES] Build data-driven StateSO / StateActionSO machines; never write giant monolithic Update() scripts.
5. [AAA-05 HEAVY PHYSICS] Use CoACD multi-convex colliders, PhysX 5 ArticulationBody for vehicles/mechs, OpenKCC for characters, Libre Fracture 2.0 for destruction, and Burst/DOTS for large debris fields.
6. [AAA-06 ASSETS & PERF] Prefer verified CC0 Poly Haven / ambientCG / Unity Starter Assets first; fall back to Tripo3D/Meshy + glTF-Transform KTX2 + LODGroups for bespoke hero props. Always validate via Roslyn before domain reload.`

export const FREE_UNITY_ASSET_PACKS: FreeUnityPack[] = [
  {
    id: 'unity-starter-assets',
    name: 'Unity Starter Assets (First & Third Person)',
    source: 'Unity Official',
    license: 'Unity Companion License (Free)',
    repoOrUrl: 'github.com/Unity-Technologies/StarterAssets',
    category: 'Starter Kits',
    highlights: 'Production-ready Input System character controllers, Cinemachine rigs, and modular greybox arena',
    installCommand: 'upm add com.unity.starterassets'
  },
  {
    id: 'unity-boat-attack',
    name: 'Unity Boat Attack (URP Water & Buoyancy)',
    source: 'Unity Official',
    license: 'MIT / Unity Companion',
    repoOrUrl: 'github.com/Unity-Technologies/BoatAttack',
    category: 'Water & Physics',
    highlights: 'Gerstner wave water shader, multi-point rigidbody buoyancy physics, island props, and SRP Batcher setup',
    installCommand: 'git clone https://github.com/Unity-Technologies/BoatAttack.git'
  },
  {
    id: 'unity-open-project-1',
    name: 'Unity Open Project #1 (Chop Chop SOA Kit)',
    source: 'Unity Official',
    license: 'Apache-2.0',
    repoOrUrl: 'github.com/Unity-Technologies/open-project-1',
    category: 'Starter Kits',
    highlights: 'Reference ScriptableObject Event Channels, StateSO AI/player machines, Addressables, and stylized nature assets',
    installCommand: 'git clone https://github.com/Unity-Technologies/open-project-1.git'
  },
  {
    id: 'unity-fps-sample',
    name: 'Unity FPS Sample (AAA Netcode & Weapons)',
    source: 'Unity Official',
    license: 'Unity Companion License',
    repoOrUrl: 'github.com/Unity-Technologies/FPSSample',
    category: 'Starter Kits',
    highlights: 'Client-side prediction, lag compensation, modular weapon hit-detection, and Zero-GC NonAlloc physics patterns',
    installCommand: 'git clone https://github.com/Unity-Technologies/FPSSample.git'
  },
  {
    id: 'quaternius-cc0',
    name: 'Quaternius Ultimate Modular 3D Packs',
    source: 'CC0 3D Library',
    license: 'CC0 1.0 Public Domain',
    repoOrUrl: 'quaternius.com',
    category: '3D Models',
    highlights: '2,000+ rigged characters, sci-fi buildings, vehicles, weapons, and animated monsters in clean .glb/.fbx',
    installCommand: 'Frictioneer asset fetch quaternius --coacd'
  },
  {
    id: 'kenney-cc0',
    name: 'Kenney All-in-1 Game Assets',
    source: 'CC0 3D Library',
    license: 'CC0 1.0 Public Domain',
    repoOrUrl: 'kenney.nl/assets',
    category: '3D Models',
    highlights: 'Modular city kits, racing tracks, physics prototypes, UI sprites, and foley SFX',
    installCommand: 'Frictioneer asset fetch kenney --pack=3d-modular'
  },
  {
    id: 'ambientcg-cc0',
    name: 'ambientCG 2,000+ PBR Materials & Decals',
    source: 'CC0 Materials',
    license: 'CC0 1.0 Public Domain',
    repoOrUrl: 'ambientcg.com/api/v2/full_json',
    category: 'PBR Materials',
    highlights: '4K/8K concrete, damaged asphalt, brushed armor, wood, and terrain heightmaps with Unity MaskMap packing',
    installCommand: 'Frictioneer material fetch ambientcg --format=urp-maskmap'
  },
  {
    id: 'sonniss-gdc-audio',
    name: 'Sonniss GDC Free AAA Audio Archives',
    source: 'CC0 Audio',
    license: 'Royalty-Free Commercial',
    repoOrUrl: 'sonniss.com/gameaudiogdc',
    category: 'Audio & SFX',
    highlights: '100+ GB of Hollywood-grade explosions, concrete destruction, vehicle engines, footsteps, and ambience',
    installCommand: 'Frictioneer audio search sonniss --spatial-3d'
  }
]
