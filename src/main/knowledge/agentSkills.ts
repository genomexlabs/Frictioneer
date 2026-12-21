export interface AgentSkill {
  id: string
  title: string
  summary: string
  tags: string[]
  content: string
}

export const AGENT_SKILLS: AgentSkill[] = [
  {
    id: 'blender-city-architecture',
    title: 'Blender Procedural Cities & Anti-Bottleneck Geometry',
    summary:
      'High-speed bmesh & mesh-instancing city generation (roads, zoning, modular buildings, street props, LODs) with incremental .blend iteration.',
    tags: ['blender', 'city', 'bmesh', 'lod', 'instancing', 'architecture', 'roads'],
    content: `# SKILL: Blender Procedural Cities & Anti-Bottleneck Geometry

## 1. Anti-Bottleneck Golden Rules (10x–50x Faster Headless Runs)
- **NEVER call \`bpy.ops.mesh.primitive_*\` inside large loops** (>20 objects). Every \`bpy.ops\` call triggers a full Blender scene/depsgraph update, causing $O(N^2)$ slowdown.
- **ALWAYS use \`bmesh\` + \`bpy.data.meshes.new()\` + \`bpy.data.objects.new()\`** for procedural geometry, and **share Mesh datablocks (instancing)** for repeated props (streetlamps, trees, benches, cars, window modules):
\`\`\`python
import bpy, bmesh, math

def make_box_mesh(name, sx, sy, sz, mat=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    # Shift pivot to bottom-center (Z >= 0) so Unity placement sits cleanly on ground
    bmesh.ops.translate(bm, vec=(0, 0, sz * 0.5), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    if mat:
        mesh.materials.append(mat)
    return mesh

# Instancing 100 identical streetlamps takes <5ms:
lamp_mesh = make_box_mesh("LampPost_Mesh", 0.25, 0.25, 6.0, metal_mat)
col = ensure_collection("City_Props")
for i, (x, y) in enumerate(lamp_positions):
    obj = bpy.data.objects.new(f"StreetLamp_{i:03d}", lamp_mesh)
    obj.location = (x, y, 0.0)
    col.objects.link(obj)
\`\`\`

## 2. Iterative Workflow (Never Rebuild from Scratch)
- **Pass 1 (Blockout + Roads):** Build roads, sidewalks, and zoned building footprints; save with \`saveBlendAs="city_master.blend"\`, render a quick preview with \`render_preview_png("pass1_blockout.png", ...)\`.
- **Pass 2 (Architecture & Details):** Re-open \`blendFile="city_master.blend"\`, add rooftop HVAC units, balconies, signage, and streetlights into \`City_Details\`.
- **Pass 3 (CC0 Kitbash & Export):** Import downloaded CC0 models with \`import_asset(...)\` into \`City_HeroProps\`, export modular FBX/GLB files (e.g. \`City_Roads.glb\`, \`City_Buildings.glb\`, \`City_Props.glb\`) so Unity can cull/stream them independently.

## 3. Real-World Metric Scale (1 Blender Unit = 1 Meter = 1 Unity Unit)
- Two-lane city road width: \`8.0m\` (3.5m per lane + 0.5m shoulders); 4-lane avenue: \`14.0m\`.
- Sidewalk width: \`2.5m–3.5m\`, curb height: \`0.18m\`.
- Floor-to-floor height: Ground retail \`4.2m\`, standard office/residential \`3.2m\`.
- Streetlamp height: \`6.0m–8.0m\`, spacing \`22m–28m\`.
- Doorway: \`1.0m x 2.2m\`; car footprint: \`4.4m x 1.9m x 1.5m\`.

## 4. Unity-Ready LOD & Collision Naming
- Name LOD meshes \`Building_A_LOD0\`, \`Building_A_LOD1\`, \`Building_A_LOD2\` under the same parent — Unity automatically builds a \`LODGroup\` component on import!
- Keep simplified box colliders in a \`City_Colliders\` collection named \`*_Collider\` so a Unity \`AssetPostprocessor\` can strip their MeshRenderer and attach \`MeshCollider\`/\`BoxCollider\`.

## 5. Clean UV Unwrapping in Headless Mode
- For procedural \`bmesh\` buildings, generate world-space triplanar/box UVs directly in \`bmesh\` (no \`bpy.ops.uv.smart_project\` context errors!):
\`\`\`python
uv_layer = bm.loops.layers.uv.verify()
for face in bm.faces:
    n = face.normal
    ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
    for loop in face.loops:
        co = loop.vert.co
        if az >= ax and az >= ay:
            loop[uv_layer].uv = (co.x * 0.25, co.y * 0.25)
        elif ax >= ay:
            loop[uv_layer].uv = (co.y * 0.25, co.z * 0.25)
        else:
            loop[uv_layer].uv = (co.x * 0.25, co.z * 0.25)
\`\`\`
`
  },
  {
    id: 'blender-rigging-animation',
    title: 'Blender Armatures, Procedural Animation & Unity NLA Export',
    summary:
      'Rigging humanoids/vehicles/props, procedural walk/run/idle/mechanical cycles, NLA multi-clip tracks, and Blender 4.x/5.x animation APIs.',
    tags: ['blender', 'animation', 'rigging', 'armature', 'nla', 'fbx', 'walk', 'humanoid'],
    content: `# SKILL: Blender Armatures, Procedural Animation & Unity NLA Export

## 1. Multi-Clip Animation Export via NLA Tracks (CRITICAL for Unity)
- Unity imports each **NLA Track / Action** as a separate \`AnimationClip\` inside the FBX/GLB.
- Always push every finished Action to its own NLA Track and clear \`obj.animation_data.action = None\` before creating the next clip:
\`\`\`python
# For rigid props / vehicles / doors / cameras:
add_keyframe_action(door_obj, "Door_Open", {
    1:  {'location': (0, 0, 0)},
    30: {'location': (1.4, 0, 0)}
}, push_to_nla=True, loop=False)

add_keyframe_action(door_obj, "Door_Close", {
    1:  {'location': (1.4, 0, 0)},
    30: {'location': (0, 0, 0)}
}, push_to_nla=True, loop=False)
\`\`\`
- For continuous rotation (wheels, fans, radar dishes), set interpolation to \`'LINEAR'\` across 0° -> 120° -> 240° -> 360° so Euler interpolation never reverses direction.

## 2. Unity Humanoid-Compatible Armature Hierarchy
When building a bipedal character rig in Python, use these exact bone names so Unity's Humanoid Avatar auto-maps 100% of bones:
- \`Hips\` (root, Z=0.95m)
  - \`Spine\` -> \`Chest\` -> \`Neck\` -> \`Head\`
  - \`LeftShoulder\` -> \`LeftUpperArm\` -> \`LeftLowerArm\` -> \`LeftHand\`
  - \`RightShoulder\` -> \`RightUpperArm\` -> \`RightLowerArm\` -> \`RightHand\`
  - \`LeftUpperLeg\` -> \`LeftLowerLeg\` -> \`LeftFoot\` -> \`LeftToes\`
  - \`RightUpperLeg\` -> \`RightLowerLeg\` -> \`RightFoot\` -> \`RightToes\`

## 3. Procedural Pose-Bone Walk / Idle / Run Cycles (24 or 30 FPS)
\`\`\`python
def key_pose_bone(arm_obj, bone_name, frame, rot_deg=(0,0,0), loc=None):
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = Euler([math.radians(a) for a in rot_deg], 'XYZ')
    pb.keyframe_insert(data_path='rotation_euler', frame=frame)
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path='location', frame=frame)

# 24-frame looping walk cycle (frames 1..25, frame 25 == frame 1):
for f in range(1, 26):
    t = (f - 1) / 24.0 * 2.0 * math.pi
    swing = math.sin(t) * 32.0
    knee_l = max(0.0, -math.cos(t)) * 45.0
    knee_r = max(0.0,  math.cos(t)) * 45.0
    bob = abs(math.sin(t)) * 0.045
    key_pose_bone(arm, 'Hips', f, (0, 0, math.sin(t)*4.0), (0, 0, bob))
    key_pose_bone(arm, 'LeftUpperLeg', f, (swing, 0, 0))
    key_pose_bone(arm, 'LeftLowerLeg', f, (-knee_l, 0, 0))
    key_pose_bone(arm, 'RightUpperLeg', f, (-swing, 0, 0))
    key_pose_bone(arm, 'RightLowerLeg', f, (-knee_r, 0, 0))
    key_pose_bone(arm, 'LeftUpperArm', f, (-swing * 0.7, 0, 0))
    key_pose_bone(arm, 'RightUpperArm', f, (swing * 0.7, 0, 0))
\`\`\`

## 4. Skinning Without Context Failures
- Prefer explicit vertex group assignment for stylized/modular characters (100% deterministic, zero "Bone Heat Weighting: failed" errors!).
- If using automatic weights on a watertight mesh, ensure object mode, select mesh then armature as active, and call \`bpy.ops.object.parent_set(type='ARMATURE_AUTO')\`.

## 5. Blender 4.x / 5.x Compatibility Notes
- \`armature.layers\` was removed in Blender 4.0 -> use \`armature.collections\`.
- Always set \`add_leaf_bones=False\` in \`export_scene.fbx\` (already set in \`export_unity_fbx()\`) so Unity doesn't get bloated dummy end-bones.
- Set \`bpy.context.scene.render.fps = 30\` before keyframing for consistent game timing.
`
  },
  {
    id: 'blender-materials-lighting',
    title: 'Blender 4.x/5.x PBR Materials, Baking & Fast Previews',
    summary:
      'Principled BSDF node setup, procedural city/metal/glass/neon shaders, texture packing, and 1-second EEVEE/Workbench preview renders.',
    tags: ['blender', 'materials', 'pbr', 'shader', 'lighting', 'render', 'preview', 'textures'],
    content: `# SKILL: Blender 4.x/5.x PBR Materials, Baking & Fast Previews

## 1. Principled BSDF Socket Safety (Blender 3.6 vs 4.x vs 5.x)
- Always use \`make_pbr_material(...)\` from the Frictioneer preamble, or check \`if 'Socket Name' in bsdf.inputs:\`.
- Key Blender 4.x+ renames:
  - \`Specular\` -> \`Specular IOR Level\`
  - \`Emission\` -> \`Emission Color\` (+ \`Emission Strength\`)
  - \`Subsurface\` -> \`Subsurface Weight\`
  - \`Clearcoat\` -> \`Coat Weight\`
  - \`Transmission\` -> \`Transmission Weight\`

## 2. Procedural City Material Recipes (Exports Cleanly via GLB/FBX)
- **Asphalt Road:** Base Color \`(0.08, 0.08, 0.09, 1)\`, Roughness \`0.85\`, Metallic \`0.0\`.
- **Sidewalk Concrete:** Base Color \`(0.45, 0.44, 0.42, 1)\`, Roughness \`0.82\`, Metallic \`0.0\`.
- **Modern Skyscraper Glass:** Base Color \`(0.08, 0.14, 0.22, 1)\`, Metallic \`0.75\`, Roughness \`0.08\`, subtle warm/cool \`Emission Color\` at \`0.15\` strength for interior depth.
- **Emissive Neon Sign / Streetlight Bulb:** Base Color \`(0.1, 0.9, 0.85, 1)\`, \`Emission Color=(0.1, 0.95, 0.9, 1)\`, \`Emission Strength=6.0\` (triggers Unity URP Bloom immediately!).

## 3. Packing External Image Textures Before Export
When wiring downloaded PBR texture maps (Albedo, Normal, Roughness) into a ShaderNodeTexImage:
- Set \`img_node.image.colorspace_settings.name = 'Non-Color'\` for Normal, Roughness, and Metallic maps!
- Call \`bpy.ops.file.pack_all()\` before \`export_unity_fbx()\` or \`export_unity_glb()\` so textures travel inside the exported file.

## 4. Fast Visual Verification Loop
- Call \`render_preview_png("city_angle1.png", camera_loc=(60, -60, 42), look_at=(0, 0, 10), res=(960, 540), samples=12)\` inside your Blender script.
- Previews save to \`BlenderPreviews/\` and render in ~1–2 seconds with EEVEE Next / Workbench, allowing rapid layout verification without waiting for Cycles.
`
  },
  {
    id: 'cc0-asset-kitbashing',
    title: 'Free CC0 3D Asset Search, Download & Blender Kitbashing',
    summary:
      'Combining Poly Haven / AmbientCG CC0 3D models & 4K PBR textures with Blender procedural scenes and Unity prefabs.',
    tags: ['cc0', 'polyhaven', 'ambientcg', 'kitbash', 'assets', 'models', 'textures'],
    content: `# SKILL: Free CC0 3D Asset Search, Download & Blender Kitbashing

## 1. End-to-End Kitbash Pipeline
1. **Search:** Call \`search_3d_assets(query="street lamp", kind="model")\` or \`search_3d_assets(query="asphalt", kind="texture")\` to discover commercial-safe CC0 assets from Poly Haven and AmbientCG.
2. **Download:** Call \`download_3d_asset(assetId="...")\` — saves directly into the active project's \`Assets/Models/\`.
3. **Kitbash in Blender:** Inside \`blender_run_script\`, import the downloaded asset with:
\`\`\`python
prop = import_asset("Assets/Models/street_lamp.glb", name="HeroLamp", location=(10, 4, 0), rotation_deg=(0, 0, 90), scale=(1, 1, 1), collection="City_Props")
\`\`\`
4. **Normalize & Instance:** If scattering a downloaded prop 30 times across a city, duplicate its mesh datablocks (\`obj.data\`) instead of re-calling \`import_asset\` 30 times!
5. **Export:** Export the composed block or scene via \`export_unity_glb("CityBlock_A.glb")\` or \`export_unity_fbx("CityBlock_A.fbx")\`.

## 2. Smart Asset Strategy
- Use **CC0 downloaded models** for hero props that benefit from photogrammetry/sculpted detail (vehicles, streetlamps, benches, barrels, vegetation, furniture, rocks).
- Use **Blender \`bmesh\` procedural generation** for macro layout (road networks, modular skyscrapers, terrain, bridges, animated doors/elevators) so everything aligns to the exact game grid.
`
  },
  {
    id: 'unity-blender-pipeline',
    title: 'Unity 6 + Blender Automated Asset & Physics Pipeline',
    summary:
      'Unity AssetPostprocessor for auto-URP materials, Humanoid/Generic animation clips, LODGroups, NavMesh, and PhysX 5 colliders.',
    tags: ['unity', 'unity6', 'fbx', 'glb', 'urp', 'postprocessor', 'navmesh', 'physx', 'colliders'],
    content: `# SKILL: Unity 6 + Blender Automated Asset & Physics Pipeline

## 1. Automated Unity Import via AssetPostprocessor
Always generate \`Assets/Editor/FrictioneerAssetImporter.cs\` in a Unity project when exporting Blender scenes so Unity configures every exported \`.fbx\`/\`.glb\` automatically with zero manual clicking:
- Extracts/remaps materials to \`Universal Render Pipeline/Lit\`.
- Enables \`generateSecondaryUV = true\` on static environment meshes (roads, buildings) for clean Unity lighting/lightmaps.
- Detects \`_Collider\` child objects, disables their \`MeshRenderer\`, and adds a \`MeshCollider\` (or convex \`MeshCollider\` for dynamic props).
- Sets \`importAnimation = true\` and configures looping on clips named \`Idle\`, \`Walk\`, \`Run\`, \`Drive\`, \`Spin\`.

## 2. FBX vs GLB Choice for Unity 6
- **Use \`.fbx\` (\`export_unity_fbx\`)** as the default for Unity 6 — works out-of-the-box with zero extra Unity packages, preserves NLA animation clips, Humanoid rigs, LODGroups, and embedded PBR textures.
- **Use \`.glb\` (\`export_unity_glb\`)** when the project has Unity's \`com.unity.cloud.gltfast\` package installed or for lightweight web/preview viewing.

## 3. PhysX 5 & Heavy Physics Integration
- Static city geometry (roads, buildings): mark \`GameObject.isStatic = true\`, use simple \`BoxCollider\` or non-convex \`MeshCollider\` for zero runtime physics overhead.
- Dynamic vehicles / articulated robots / destructibles: use Unity 6 \`ArticulationBody\` or \`Rigidbody\` with \`CollisionDetectionMode.ContinuousDynamic\` and convex hull colliders (\`MeshCollider.convex = true\`).
- Traffic & Pedestrian Navigation: attach \`NavMeshSurface\` (from \`Unity.AI.Navigation\`) to the road/sidewalk root and bake at runtime or via Editor menu item.
`
  },
  {
    id: 'unity-gameplay-physics',
    title: 'Unity 6 C# Gameplay, Vehicles, AI & Performance Architecture',
    summary:
      'Unity 6 C# best practices: linearVelocity, New Input System, Cinemachine 3, vehicle/traffic AI, character controllers, and draw-call budgets.',
    tags: ['unity', 'csharp', 'gameplay', 'physics', 'ai', 'vehicle', 'character', 'performance'],
    content: `# SKILL: Unity 6 C# Gameplay, Vehicles, AI & Performance Architecture

## 1. Unity 6 Modern API Rules (Avoid Deprecated Warnings/Errors)
- Use \`rb.linearVelocity\` and \`rb.angularVelocity\` (NOT \`rb.velocity\`, which is obsolete in Unity 6).
- Use \`Object.FindFirstObjectByType<T>()\` / \`FindObjectsByType<T>(FindObjectsSortMode.None)\` (NOT \`FindObjectOfType\`).
- Guard optional packages (like New Input System or Cinemachine) or use \`#if ENABLE_INPUT_SYSTEM\` with \`UnityEngine.Input\` fallback so scripts always compile cleanly in fresh Unity 6 projects!

## 2. City Traffic & Pedestrian AI Pattern
- Export waypoint empties from Blender (e.g. \`WP_RoadA_00\`, \`WP_RoadA_01\`) or build a \`CityWaypointGraph\` MonoBehaviour that links road intersections.
- Drive traffic vehicles with smooth steering + raycast forward obstacle braking (zero NavMesh jitter on roads).
- Drive pedestrians with \`NavMeshAgent\` on sidewalk areas + Animator \`Speed\` parameter mapped to \`Walk\`/\`Idle\` clips exported from Blender.

## 3. Third-Person Character + Camera Setup
- Use \`CharacterController\` for responsive player movement (slope limit 45°, step offset 0.35m for city curbs) + smooth spring-arm follow camera with SphereCast wall collision.
- Wire \`Animator\` parameters (\`Speed\`, \`IsGrounded\`, \`Jump\`) directly to the NLA clips exported from Blender.

## 4. Performance & Draw Call Budgets
- Enable \`material.enableInstancing = true\` on repeated building/prop materials.
- Pool bullets, particles, and traffic vehicles instead of \`Instantiate\`/\`Destroy\` per frame.
- Use \`FixedUpdate()\` exclusively for physics forces; read input in \`Update()\`.
`
  },
  {
    id: 'opensource-game-architecture',
    title: 'Open-Source AAA & Indie Unity Game Architectures (Clone & Mine)',
    summary:
      'Architectural blueprints of Chop Chop, Boss Room, FPS Sample, OpenKCC, QuizU, and ECS Samples + how to clone, extract, and clean up repos to save tokens.',
    tags: ['opensource', 'github', 'chop-chop', 'boss-room', 'fps', 'openkcc', 'clone', 'architecture'],
    content: `# SKILL: Open-Source AAA & Indie Unity Game Architectures

## 1. Proven Open-Source Game Blueprints (Use When Refining or Scaffolding)
- **\`chop-chop\` (\`UnityTechnologies/open-project-1\`)** — 3D Action-Adventure:
  - Additive Scene Architecture (\`Initialization\` -> \`PersistentManagers\` -> \`Location\` scenes).
  - Decoupled \`InputReaderSO\` + \`VoidEventChannelSO\` / \`GameObjectEventChannelSO\`.
  - Clean StateMachine (\`StateActionSO\`, \`StateConditionSO\`) for movement & combat.
- **\`boss-room\` (\`UnityTechnologies/com.unity.multiplayer.samples.coop\`)** — 3D Co-op Multiplayer RPG:
  - Netcode for GameObjects client-server architecture, \`SessionManager\`, \`NetworkObjectPool\`, and latency-hiding client prediction.
- **\`fps-sample\` (\`UnityTechnologies/FPSSample\`)** — 3D Multiplayer FPS:
  - Modular weapon data vs recoil/projectile systems, server-authoritative hitreg, HDRP optimization.
- **\`open-kcc\` (\`nickmaltbie/OpenKCC\`)** — Kinematic Character Controller:
  - Production collide-and-slide character movement with slopes, stairs, and moving platforms.
- **\`quizu\` (\`UnityTechnologies/QuizU\`)** — UI Toolkit MVP screen stack & clean settings/audio flow.
- **\`ecs-samples\` (\`UnityTechnologies/EntityComponentSystemSamples\`)** — DOTS/Burst crowd & traffic simulation.

## 2. Token-Saving Clone -> Extract -> Cleanup Workflow
1. Call \`clone_reference_repo(repo="chop-chop")\` (or any public GitHub HTTPS URL). It shallow-clones (\`--depth 1\`) into \`.frictioneer_refs/<name>\`.
2. Inspect only the needed subfolder using \`list_dir(".frictioneer_refs/<name>/...")\`.
3. Call \`extract_from_ref_repo(refName="...", files=[...], targetSubdir="Assets/Scripts/Core")\` to copy battle-tested scripts directly into the user's project without burning output tokens rewriting them!
4. Adapt namespaces/references for Unity 6 with \`edit_file\`.
5. Call \`cleanup_ref_repo(refName="...", keep=false)\` to remove the temporary clone once done (or \`keep=true\` if the user wants to keep iterating against it).

## 3. Refinement Policy
- If the user specifies how to refine a mechanic/visual/system, follow their exact direction.
- If the user simply says "refine this" or "make it better" without specifics, automatically select the strongest matching pattern from this Knowledge Base or open-source catalog (e.g., Chop Chop's EventChannels, OpenKCC slope handling, or Boss Room pooling) and apply it!
`
  },
  {
    id: 'meshy-ai-3d-mcp',
    title: 'Meshy.ai Remote MCP (Text-to-3D, Image-to-3D, Rigging & Animation)',
    summary:
      'Using Meshy Remote MCP (https://mcp.meshy.ai/mcp) for hero AI 3D models, auto-rigging, and animation clips alongside free CC0 + Blender.',
    tags: ['meshy', 'mcp', '3d', 'text-to-3d', 'rigging', 'animation', 'ai'],
    content: `# SKILL: Meshy.ai Remote MCP Pipeline

## 1. When to Use Meshy vs Free CC0 vs Blender
- **Free CC0 (\`search_3d_assets\` + \`download_3d_asset\`):** Always check first for common props, environments, textures, and HDRIs (unlimited, $0).
- **Blender (\`blender_run_script\`):** Best for cities, modular buildings, road grids, custom mechanical animations, kitbashing, and LODs (unlimited, $0).
- **Meshy Remote MCP (\`meshy_generate_3d\` / \`meshy_mcp_call\`):** Best for bespoke organic hero characters, stylized creatures, or custom concept-art props where photogrammetry/procedural geometry isn't enough.

## 2. Available Meshy Remote MCP Tools
- \`meshy_check_balance\`: Calls \`get_balance\` (0 credits) to verify credits & download allowance before spending credits.
- \`meshy_generate_3d\`: Runs \`text_to_3d_preview\` with \`auto_size: true\`, \`origin_at: "bottom"\`, deterministic UUID \`request_id\`, polls \`get_task\`, and downloads \`.glb\`/\`.fbx\` straight into \`Assets/Models/\`.
- \`meshy_mcp_call\`: Direct access to any Meshy Remote MCP tool: \`text_to_3d_refine\`, \`image_to_3d\`, \`texture_model\`, \`remesh_model\`, \`check_rigging\`, \`rig_model\`, \`animate_model\`, \`list_animations\`, \`text_to_motion\`.
`
  },
  {
    id: 'multi-agent-orchestration',
    title: 'Multi-Agent Collaboration Routing & Token-Cost Optimization',
    summary:
      'Mathematical pipeline routing (Architect, AssetScout, BlenderArtist, UnityCoder, PhysicsQA) maximizing collaboration gain while minimizing token cost and error risk.',
    tags: ['multi-agent', 'routing', 'optimization', 'orchestration', 'tokens', 'scoring'],
    content: `# SKILL: Multi-Agent Collaboration Routing & Optimization

## 1. Scoring Model (ICPC 2026 Problem A Formula)
Frictioneer scores candidate agent execution orders $\\pi = (\\pi_1, \\dots, \\pi_N)$ using:
- Token propagation: $T_k = L_0 + \\sum_{h=1}^{k-1} O_{\\pi_h}$
- Cost: $\\text{Cost} = \\sum_{k=1}^{N} (p_{\\text{in},\\pi_k} T_k + p_{\\text{out},\\pi_k} O_{\\pi_k}) \\le B$
- Score: $\\text{Points} = 100 \\cdot \\frac{Q + G}{U} \\cdot e^{-\\text{Cost}/B} \\cdot e^{-0.002 E}$

## 2. Practical Rules for Maximum Score & Minimum Latency
- Call \`plan_agent_pipeline(taskDescription)\` at the start of large multi-discipline builds (city + models + animations + Unity gameplay) to compute the mathematically optimal stage order.
- Keep early-stage outputs compact (low $O_i$ for Architect & AssetScout) so downstream expensive stages (BlenderArtist, UnityCoder) pay minimal input-token cost $T_k$!
- Run independent tools in parallel (e.g., searching CC0 assets while reading \`AGENTS.md\` or loading skills).
- Always run \`PhysicsQA\` (\`verify_csharp\`) last so it catches syntax/Zero-GC errors after all code edits land.
`
  },
  {
    id: 'complex-3d-gameplay-architecture',
    title: 'Deep Multi-System 3D Game & WebGL Vertical Slice Standard',
    summary:
      'Production blueprint preventing toy/basic games: multi-assembly Unity 6 C# systems, enemy AI FSMs, articulated rigs, procedural PBR textures, post-processing, hit-stop, and WebAudio SFX.',
    tags: ['game', 'threejs', 'unity', 'ai', 'combat', 'shaders', 'audio', 'complex', 'aaa'],
    content: `# SKILL: Deep Multi-System 3D Game Architecture (Anti-Slop Standard)

## 1. Mandatory Unity 6 Multi-Assembly Blueprint (Never 1-2 Scripts)
Every full game request MUST scaffold real decoupled assemblies using parallel \`write_file\` calls:
1. \`Assets/Scripts/Core/\` (\`Frictioneer.Core.asmdef\`): \`GameEventChannelSO\`, \`InputReaderSO\`, \`PoolManager\`, \`ServiceLocator\`.
2. \`Assets/Scripts/Physics/\` (\`Frictioneer.Physics.asmdef\`): NonAlloc casts, \`ArticulationBody\` or kinematic \`OpenKCC\` / slope-handling controller, dash/wallrun/grappling/suspension math.
3. \`Assets/Scripts/AI/\` (\`Frictioneer.AI.asmdef\`): Data-driven \`StateSO\` FSM (\`Patrol -> Alert -> Strafe -> Telegraph -> Attack -> Recover -> Stagger\`), vision cone + memory timer.
4. \`Assets/Scripts/Gameplay/\` (\`Frictioneer.Gameplay.asmdef\`): Combat/Abilities/Weapons/Quest/Inventory/Economy, hitboxes, stamina/cooldowns, combo buffer, damage formulas.
5. \`Assets/Scripts/UI/\` (\`Frictioneer.UI.asmdef\`): Event-driven HUD, lock-on reticle, damage numbers, minimap, wave/objective tracker.

## 2. Rich Three.js WebGL Vertical Slice Standard (\`preview.html\`)
Never ship a bare cube on a flat plane! Build a cohesive playable vertical slice using ESM Three.js (\`https://esm.sh/three@0.170.0\`) with clean internal subsystems:
- **Renderer & Atmosphere**: \`ACESFilmicToneMapping\`, \`PCFSoftShadowMap\`, procedural sky dome shader + fog + \`PMREMGenerator\` environment lighting + subtle bloom/rim highlights.
- **No Flat Primitive Characters**: Build multi-jointed articulated characters/vehicles/buildings using grouped limbs/turrets/wheels/panels + **procedural HTML5 Canvas PBR textures** (\`map\`, \`bumpMap\`/\`roughnessMap\`) or \`GLTFLoader\` loading downloaded CC0 \`.glb\` models from \`Assets/Models/\`.
- **Fixed-Timestep Gameplay Loop**: Decoupled fixed \`dt = 1/60\` physics/collision solver (terrain height / AABB obstacles / sliding collision response), stamina/mana/ammo + cooldown HUD, active enemies with telegraph wind-up glows & AI states.
- **Game Feel ("Juice") & Procedural Audio**: Hit-stop freeze frames (35-60ms), trauma-based damped camera shake, instanced particle bursts & motion trails, and Web Audio API synthesized SFX (footsteps, impacts, engine/wind, UI feedback).
- **Full Loop**: Title overlay with difficulty/loadout selection -> active play -> Pause (\`Esc\`) -> Win/Game Over summary + instant Retry.
`
  },
  {
    id: 'sculta-3d-modeling',
    title: 'Sculta Pure-Rust 3D Modeling (WASM, Zero GPU, ~10ms)',
    summary:
      'Ultra-fast watertight 3D modeling engine (independent alternative to headless Blender) using declarative Sculta-Pipe syntax, booleans, bevels, threads, lofts, studio PNG renders, and GLB/OBJ/STL/STEP export.',
    tags: ['sculta', '3d', 'cad', 'glb', 'step', 'stl', 'modeling', 'boolean', 'bevel', 'procedural'],
    content: `# SKILL: Sculta Pure-Rust 3D Modeling (Zero-Install WASM Engine)

Sculta runs directly inside Frictioneer via pure-Rust WASM (~1.9 MB, zero GPU, zero Blender install, ~5-30ms eval + GLB/PNG export). Prefer Sculta over headless Blender for mechanical parts, buildings, sci-fi props, crates, vehicles, weapons, gears, enclosures, and fast studio previews!

## Core Workflow (4 Tools)
1. \`sculta_eval(code, out=["Assets/Models/part.glb", "Assets/Models/part.png"], scene=true)\` — Build, verify watertightness, render 4-view studio PNG, and export in ONE turn.
2. \`sculta_inspect(part?, lint?, topic?)\` — Read scene invariants, craftsmanship lint + contact graph, or load \`topic="spec"|"deform"|"curves"|"uv"|"remesh"|"scene"\`.
3. \`sculta_tx(action="checkpoint"|"rollback"|"undo"|"reset", tag?)\` — Instant copy-on-write snapshot control.
4. \`sculta_export(paths=["Assets/Models/assembly.glb"], scene=true)\` — Export multi-part scenes to \`.glb\`, \`.obj\`, \`.stl\`, \`.3mf\`, \`.step\`, \`.svg\`, \`.png\`.

## Sculta-Pipe Quick Reference (Z-up, meters by default)
- **Primitives:** \`box(sx, sy, sz, at=, z0=)\`, \`cyl(r, h, segs=32, axis=x|y|z, at=, z0=)\`, \`cone(r0, r1, h)\`, \`sphere(r, segs=32)\`, \`pipe(ro, ri, h)\`, \`torus(R, r)\`, \`gear(teeth, module=1, h=1, bore=0)\`, \`extrude2d([(x,y)...], z0, z1)\`, \`revolve([(r,z)...])\`, \`loft([(z,[(x,y)...])...])\`, \`thread(r0, r1, pitch, turns)\`, \`text3d("TEXT", height=0.3, depth=0.08)\`.
- **Ops:** \`cut(b, at=[...])\`, \`add(b, at=)\`, \`intersect(b)\`, \`bevel(vertical|top_rim|bottom_rim|outer_rim|sharp|all, w, segs=1)\`, \`shell(t, open_top=true)\`, \`subsurf(levels=1, crease=true)\`, \`pattern_linear(n, step=(dx,dy,dz))\`, \`pattern_radial(n, r=, axis=z)\`, \`decimate(ratio=0.5)\`.
- **Placement & Materials:** \`move(x,y,z)\`, \`rot(rx,ry,rz)\`, \`scale(sx,sy,sz)\`, \`on(base)\`, \`align(x|y|z, min|center|max, val)\`, \`mat("steel", color=(r,g,b), metallic=0.9, roughness=0.25, emissive=(r,g,b))\`.
- **Helper Rule:** Prefix temporary cutters with \`_\` (e.g. \`_hole = cyl(0.2, 1)\`). Always pass \`scene=true\` when exporting multiple named parts!
`
  },
  {
    id: 'photoreal-3d-ecosystem-20',
    title: 'Photoreal 3D Ecosystem (20 Gold-Standard Open-Source Repos)',
    summary:
      'Complete 20-repo reference stack for photoreal worlds, single-photo 3D, CAD assemblies, lifelike humans, PBR materials (rust/chrome/skin), and Gaussian splat / web 3D viewers.',
    tags: ['3d', 'photoreal', 'blender', 'trellis', 'partcrafter', 'cad', 'materialx', 'mpfb2', 'supersplat', 'pathtracer', 'model-viewer'],
    content: `# SKILL: Photoreal 3D Ecosystem (20 Gold-Standard Open-Source Repos)

Choose the right open-source tool/repo from this curated stack instead of generating flat primitive geometry. Clone any repo on demand with \`clone_reference_repo(keyOrUrl)\` (keep temporary clones clean with \`cleanup_ref_repo\`).

## 1. Worlds That Look Real (Rendering & Denoising)
- **Blender MCP** (\`ahujasid/mcp-for-blender\`, alias \`blender-mcp\`): Build whole scenes inside Blender via MCP.
- **Blender** (\`blender/blender\`, alias \`blender\`): Free modeling, lighting, sculpting, rigging, and Cycles/EEVEE rendering.
- **three-gpu-pathtracer** (\`gkjohnson/three-gpu-pathtracer\`, alias \`three-gpu-pathtracer\`): Real physically-based bounced global illumination in Three.js WebGL/WebGPU.
- **Open Image Denoise** (\`RenderKit/oidn\`, alias \`oidn\`): Fast ML denoiser for crisp path-traced frames.

## 2. Objects From One Photo (Image-to-3D)
- **TRELLIS.2** (\`microsoft/TRELLIS\`, alias \`trellis2\`): Single photo -> high-quality textured 3D mesh.
- **PartCrafter** (\`wgsxm/PartCrafter\`, alias \`partcrafter\`): Splits a single photo into separate composable 3D parts.
- **SHARP** (\`apple-aiml-research/ml-sharp\`, alias \`sharp\`): Apple's single-photo to 3D model.

## 3. Engines That Come Apart (Precision CAD)
- **Sculta (Built-in WASM)** — Use \`sculta_eval\` FIRST for ~15ms instant zero-GPU watertight CAD/GLB/STEP/STL inside Frictioneer.
- **text-to-cad** (\`earthtojake/text-to-cad\`, alias \`text-to-cad\`): Natural language -> parametric CAD parts.
- **FreeCAD** (\`FreeCAD/FreeCAD\`, alias \`freecad\`): Full parametric CAD for bolts, threads, and assemblies.
- **CadQuery** (\`CadQuery/cadquery\`, alias \`cadquery\`): Python scripting for exact B-Rep mechanical parts.

## 4. Faces & Bodies That Look Alive
- **Humanoit** (\`azakhary/humanoit\`, alias \`humanoit\`): Sculpt faces, comb hair, and fit clothing.
- **SAM 3D Body** (\`facebookresearch/sam-3d-body\`, alias \`sam-3d-body\`): Single photo -> full 3D human body.
- **MPFB2** (\`makehumancommunity/mpfb2\`, alias \`mpfb2\`): Free Blender human generator with production rigging included.

## 5. Rust, Chrome & Skin (Procedural PBR Materials)
- **Material Maker** (\`RodZill4/material-maker\`, alias \`material-maker\`): Node-based rust, stone, concrete, and metal PBR texture generator.
- **ArmorPaint** (\`armory3d/armory\`, alias \`armorpaint\`): Direct 3D texture painting workflows.
- **MaterialX** (\`AcademySoftwareFoundation/MaterialX\`, alias \`materialx\`): Open standard physically-based shading & lookdev graphs.

## 6. Real Places, Any Screen (Scans, Splats & Web Viewer)
- **COLMAP** (\`colmap/colmap\`, alias \`colmap\`): Photogrammetry (photos -> 3D point cloud / mesh).
- **Brush** (\`ArthurBrussee/brush\`, alias \`brush\`): Fast cross-platform Gaussian splat training.
- **SuperSplat** (\`playcanvas/supersplat\`, alias \`supersplat\`): Browser editor for cleaning up 3D Gaussian splats.
- **model-viewer** (\`google/model-viewer\`, alias \`model-viewer\`): Interactive web embed for spinning GLB/USDZ models on any site.
`
  },
  {
    id: 'awesome-gamedev-agent-skills',
    title: 'Awesome GameDev Agent Skills (80+ Engine-Specific Skills)',
    summary:
      'Reference catalog from gamedev-skills/awesome-gamedev-agent-skills covering Unity 6, Godot 4, Bevy, and Three.js with automatic genre/engine routing.',
    tags: ['skills', 'unity', 'godot', 'bevy', 'threejs', 'routing', 'architecture', 'gamedev'],
    content: `# SKILL: Awesome GameDev Agent Skills (gamedev-skills/awesome-gamedev-agent-skills)

Use this routing matrix to apply engine-native best practices automatically without burning tokens:
- **Unity 6 (3D/AAA/Physics):** ScriptableObject Event Channels, Input System (\`InputActionAsset\`), Cinemachine 3, Object Pooling, Addressables, URP/HDRP volumes, \`ArticulationBody\` / PhysX 5 layers, \`com.unity.ai.navigation\`.
- **Godot 4.x (Fast 2D/3D):** Typed GDScript (\`class_name\`, explicit return types), Scene Composition (one responsibility per \`.tscn\`), Signals over \`get_node\` coupling, \`CharacterBody3D\` / \`NavigationServer3D\`, Godot Shaders.
- **Bevy (Rust ECS):** Pure data \`Component\` structs, \`Resource\` singletons, ordered \`SystemSet\` phases, minimal \`Commands\` structural mutations.
- **Three.js (WebGL/WebGPU):** InstancedMesh for repeated props, \`dispose()\` lifecycle cleanup, fixed-timestep physics (\`dt <= 0.05\`), procedural PBR canvas textures, ACES Filmic tone mapping.
- Always confirm engine/platform via Q&A if the user didn't specify one.
`
  },
  {
    id: 'coplay-unity-mcp',
    title: 'CoplayDev Unity 6 MCP Companion (50+ Granular Editor Tools)',
    summary:
      'Integration patterns for CoplayDev/unity-mcp (GameObjects, prefabs, scenes, materials, Test Runner, Play Mode, builds) alongside FrictioneerMcpServer.cs.',
    tags: ['unity', 'mcp', 'coplay', 'editor', 'prefab', 'test-runner', 'build'],
    content: `# SKILL: CoplayDev/unity-mcp (50+ Unity 6 Editor Automation Tools)

Repository: \`https://github.com/CoplayDev/unity-mcp\`
When paired with Frictioneer's built-in \`FrictioneerMcpServer.cs\` (\`:8080\`), CoplayDev's MCP provides deeper Unity Editor coverage:
- **Scene & Hierarchy:** Create/reparent GameObjects, add/configure components, inspect scene trees, batch transform updates.
- **Assets & Prefabs:** Generate materials, assign shaders/textures, save & update prefabs, trigger \`AssetDatabase.Refresh()\`.
- **Verification & Builds:** Read Unity Console errors/warnings directly, run EditMode/PlayMode tests via Unity Test Runner, execute build pipelines.
- **Workflow Rule:** Always verify C# scripts with \`verify_csharp\` before triggering Unity compile/Play Mode so zero compile errors block the Editor.
`
  },
  {
    id: 'godot-mcp',
    title: 'Coding-Solo Godot 4.x MCP Companion',
    summary:
      'Reference workflow for Coding-Solo/godot-mcp to build fast 2D/3D Godot 4.x games (scenes, nodes, scripts, project launch, debug output).',
    tags: ['godot', 'mcp', '2d', '3d', 'gdscript', 'scenes'],
    content: `# SKILL: Coding-Solo/godot-mcp (Godot 4.x Automation)

Repository: \`https://github.com/Coding-Solo/godot-mcp\`
Use this companion when targeting Godot 4.x for lightweight 2D/3D games:
- **Capabilities:** Launch Godot editor, run scenes headless/windowed, capture debug console output, create/modify \`.tscn\` scene trees, attach GDScript files, manage autoload singletons.
- **Best Practices:** Keep node paths injected via \`@export\` or \`%UniqueName\`, use typed GDScript 2.0, put input actions in \`project.godot\`, and never block \`_physics_process\` with heavy allocations.
`
  },
  {
    id: 'ivanmurzak-gamedev-mcp',
    title: 'IvanMurzak Engine-Agnostic GameDev MCP Server',
    summary:
      'ASP.NET Core MCP host pattern (IvanMurzak/GameDev-MCP-Server) spanning Unity, Godot, and Unreal Engine via one unified tool protocol.',
    tags: ['mcp', 'unity', 'godot', 'unreal', 'aspnet', 'cross-engine'],
    content: `# SKILL: IvanMurzak/GameDev-MCP-Server (Multi-Engine ASP.NET Core Host)

Repository: \`https://github.com/IvanMurzak/GameDev-MCP-Server\`
Architectural pattern for unified multi-engine agent control:
- Single ASP.NET Core MCP host exposing consistent scene, asset, script, and playtest tools across **Unity**, **Godot**, and **Unreal Engine**.
- Supports reflection-based tool discovery so engine plugins expose custom gameplay commands automatically without rewriting the IDE bridge.
- Ideal when a studio builds across multiple engines in one Frictioneer workspace.
`
  },
  {
    id: 'recast-navmesh-jolt-physics',
    title: 'Recast NavMesh & Jolt Physics Setup (Zero-Bloat Skill)',
    summary:
      'Exact setup guides for Unity com.unity.ai.navigation / Godot NavigationServer3D (Recast NavMesh) and Jolt collision layer architecture with zero binary bloat.',
    tags: ['navmesh', 'recast', 'jolt', 'physics', 'ai', 'pathfinding', 'unity', 'godot', 'collisions'],
    content: `# SKILL: Recast NavMesh & Jolt Physics (Zero-Bloat Setup)

## 1. Recast NavMesh (Unity \`com.unity.ai.navigation\`)
- Attach \`NavMeshSurface\` to the level root; set \`collectObjects = Children\`, \`useGeometry = PhysicsColliders\`.
- Configure **Agent Radius / Height / Step Height / Max Slope** consistently with your \`CharacterController\` (e.g., radius \`0.4m\`, height \`1.8m\`, step \`0.45m\`, slope \`45°\`).
- Bake at edit-time or call \`surface.BuildNavMesh()\` once after procedural level generation — never re-bake per frame.
- Use \`NavMeshObstacle\` with \`carving = true\` only for slow/static doors and barricades.

## 2. Godot 4.x \`NavigationServer3D\`
- Wrap walkable static geometry in \`NavigationRegion3D\` with a \`NavigationMesh\` resource (cell size \`0.25m\`, cell height \`0.25m\`).
- Wait 1 physics frame (\`await get_tree().physics_frame\`) before querying \`NavigationAgent3D.get_next_path_position()\`.
- Keep dynamic avoidance (\`avoidance_enabled = true\`) on AI agents and assign consistent \`avoidance_layers\`.

## 3. Jolt Physics Collision Layers (32-bit clean matrix)
Define explicit non-overlapping layers from day 1:
- \`0: StaticWorld\` (collides with Player, Enemy, DynamicProp, Projectile)
- \`1: Player\` (collides with StaticWorld, Enemy, DynamicProp, Trigger, EnemyProjectile)
- \`2: Enemy\` (collides with StaticWorld, Player, Enemy, DynamicProp, PlayerProjectile)
- \`3: DynamicProp\` (collides with StaticWorld, Player, Enemy, DynamicProp, Projectile)
- \`4: PlayerProjectile\` / \`5: EnemyProjectile\` (ray/sweep cast fast projectiles to prevent tunneling)
- \`6: SensorTrigger\` (query-only, zero impulse resolution)
- Use **BroadPhase** object layer filters (Static vs Moving) so static-static pairs are skipped in O(1).
- Use **CCD (LinearCast)** on fast projectiles and vehicles; keep solver velocity steps \`>= 6\` and position steps \`>= 2\` for stable stacks and ragdolls.
`
  }
]

export function getSkillCatalogPrompt(): string {
  return AGENT_SKILLS.map((s) => `- \`${s.id}\`: ${s.summary}`).join('\n')
}

export function loadAgentSkill(skillId: string): { ok: boolean; skill?: AgentSkill; error?: string } {
  const clean = skillId.trim().toLowerCase()
  const exact = AGENT_SKILLS.find((s) => s.id.toLowerCase() === clean)
  if (exact) return { ok: true, skill: exact }
  const partial = AGENT_SKILLS.find(
    (s) =>
      s.id.toLowerCase().includes(clean) ||
      s.tags.some((t) => t.toLowerCase().includes(clean)) ||
      s.title.toLowerCase().includes(clean)
  )
  if (partial) return { ok: true, skill: partial }
  return {
    ok: false,
    error: `Unknown skill "${skillId}". Available skills: ${AGENT_SKILLS.map((s) => s.id).join(', ')}`
  }
}
