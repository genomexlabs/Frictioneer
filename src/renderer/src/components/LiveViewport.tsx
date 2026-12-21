import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Grid, ContactShadows, Environment } from '@react-three/drei'
import * as THREE from 'three'
import {
  RotateCcw,
  Box,
  Radio,
  Flame,
  Eye,
  Download,
  CheckCircle2,
  RefreshCw,
  Gamepad2,
  Building2,
  Bot,
  Play,
  X
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'

type SandboxSceneKind = 'game' | 'bridge' | 'city' | 'mech'

interface ChunkSeed {
  pos: [number, number, number]
  vel: [number, number, number]
  rotVel: [number, number, number]
  size: [number, number, number]
}

const DestructibleBridgeScene: React.FC<{
  fractured: boolean
  showColliders: boolean
  gravityScale: number
}> = ({ fractured, showColliders, gravityScale }) => {
  const chunkRefs = useRef<Array<THREE.Mesh | null>>([])
  const roverRef = useRef<THREE.Group | null>(null)
  const simTime = useRef(0)

  const chunks = useMemo<ChunkSeed[]>(() => {
    const list: ChunkSeed[] = []
    for (let x = -2; x <= 2; x++) {
      for (let z = -1; z <= 1; z++) {
        for (let y = 0; y < 2; y++) {
          list.push({
            pos: [x * 0.72, 1.85 + y * 0.34, z * 0.68],
            vel: [
              Math.sin(x * 7 + z * 3) * 1.4,
              1.2 + Math.abs(Math.cos(x * 5 + y * 11)) * 2.2,
              Math.cos(z * 9 + x) * 1.3
            ],
            rotVel: [x * 0.9, y * 1.4 + 0.5, z * 1.1],
            size: [0.66, 0.3, 0.62]
          })
        }
      }
    }
    return list
  }, [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (fractured) {
      simTime.current += dt
      const t = simTime.current
      const g = 9.81 * gravityScale
      chunks.forEach((c, idx) => {
        const mesh = chunkRefs.current[idx]
        if (!mesh) return
        const ny = Math.max(0.16, c.pos[1] + c.vel[1] * t - 0.5 * g * t * t)
        const settled = ny <= 0.165
        const damp = settled ? 0.35 : 1
        mesh.position.set(
          c.pos[0] + c.vel[0] * Math.min(t, 1.35) * damp,
          ny,
          c.pos[2] + c.vel[2] * Math.min(t, 1.35) * damp
        )
        if (!settled) {
          mesh.rotation.x += c.rotVel[0] * dt * 2.2
          mesh.rotation.y += c.rotVel[1] * dt * 2.2
          mesh.rotation.z += c.rotVel[2] * dt * 2.2
        }
      })
      if (roverRef.current) {
        roverRef.current.position.x = THREE.MathUtils.lerp(roverRef.current.position.x, 1.4, dt * 2.4)
        roverRef.current.position.y = Math.max(0.45, 2.38 - 0.5 * g * Math.max(0, t - 0.12) ** 2)
        roverRef.current.rotation.z = THREE.MathUtils.lerp(roverRef.current.rotation.z, -0.18, dt * 3)
      }
    } else {
      simTime.current = 0
      chunks.forEach((c, idx) => {
        const mesh = chunkRefs.current[idx]
        if (!mesh) return
        mesh.position.set(c.pos[0], c.pos[1], c.pos[2])
        mesh.rotation.set(0, 0, 0)
      })
      if (roverRef.current) {
        roverRef.current.position.set(-1.5, 2.42, 0)
        roverRef.current.rotation.set(0, 0, 0)
      }
    }
  })

  return (
    <group>
      {[-2.4, 2.4].map((px, i) => (
        <group key={i} position={[px, 0.95, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.95, 1.9, 2.2]} />
            <meshStandardMaterial color="#2A2D36" roughness={0.75} metalness={0.25} />
          </mesh>
          {showColliders && (
            <mesh>
              <boxGeometry args={[1.01, 1.96, 2.26]} />
              <meshBasicMaterial color="#4F6BFF" wireframe transparent opacity={0.55} />
            </mesh>
          )}
        </group>
      ))}

      {chunks.map((c, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            chunkRefs.current[idx] = el
          }}
          position={c.pos}
          castShadow
          receiveShadow
        >
          <boxGeometry args={c.size} />
          <meshStandardMaterial
            color={idx % 3 === 0 ? '#363A46' : '#2E323D'}
            roughness={0.82}
            metalness={0.18}
          />
          {showColliders && (
            <mesh>
              <boxGeometry args={[c.size[0] + 0.03, c.size[1] + 0.03, c.size[2] + 0.03]} />
              <meshBasicMaterial
                color={fractured ? '#F59E0B' : '#22C55E'}
                wireframe
                transparent
                opacity={0.38}
              />
            </mesh>
          )}
        </mesh>
      ))}

      <group ref={roverRef} position={[-1.5, 2.42, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.35, 0.42, 0.82]} />
          <meshStandardMaterial color="#4F6BFF" roughness={0.35} metalness={0.6} />
        </mesh>
        <mesh position={[0.15, 0.3, 0]} castShadow>
          <boxGeometry args={[0.68, 0.28, 0.64]} />
          <meshStandardMaterial color="#1F2430" roughness={0.3} metalness={0.75} />
        </mesh>
        {[-0.48, 0, 0.48].map((wx, wi) =>
          [-0.45, 0.45].map((wz, zi) => (
            <mesh
              key={`${wi}-${zi}`}
              position={[wx, -0.22, wz]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow
            >
              <cylinderGeometry args={[0.18, 0.18, 0.14, 16]} />
              <meshStandardMaterial color="#14151A" roughness={0.9} metalness={0.1} />
            </mesh>
          ))
        )}
        {showColliders && (
          <mesh>
            <boxGeometry args={[1.45, 0.72, 0.96]} />
            <meshBasicMaterial color="#38BDF8" wireframe transparent opacity={0.6} />
          </mesh>
        )}
      </group>

      <Grid
        position={[0, 0.005, 0]}
        args={[18, 18]}
        cellSize={0.6}
        cellThickness={0.6}
        cellColor="#232530"
        sectionSize={3}
        sectionThickness={1}
        sectionColor="#35384A"
        fadeDistance={16}
        infiniteGrid
      />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={14} blur={2} far={5} />
    </group>
  )
}

const ProceduralCityScene: React.FC<{ showColliders: boolean }> = ({ showColliders }) => {
  const droneRef = useRef<THREE.Group | null>(null)
  const car1Ref = useRef<THREE.Mesh | null>(null)
  const car2Ref = useRef<THREE.Mesh | null>(null)

  const buildings = useMemo(
    () => [
      { pos: [-2.4, 1.4, -2.4] as [number, number, number], size: [1.3, 2.8, 1.3] as [number, number, number], color: '#272B36', accent: '#5EEAD4' },
      { pos: [2.4, 1.9, -2.4] as [number, number, number], size: [1.4, 3.8, 1.4] as [number, number, number], color: '#1F2430', accent: '#60A5FA' },
      { pos: [-2.4, 1.0, 2.4] as [number, number, number], size: [1.5, 2.0, 1.2] as [number, number, number], color: '#2B2D38', accent: '#F59E0B' },
      { pos: [2.4, 1.5, 2.4] as [number, number, number], size: [1.3, 3.0, 1.3] as [number, number, number], color: '#232734', accent: '#5EEAD4' },
      { pos: [-4.4, 0.85, 0] as [number, number, number], size: [1.1, 1.7, 2.1] as [number, number, number], color: '#2E303C', accent: '#C084FC' },
      { pos: [4.4, 1.15, 0] as [number, number, number], size: [1.1, 2.3, 2.1] as [number, number, number], color: '#242938', accent: '#60A5FA' }
    ],
    []
  )

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (droneRef.current) {
      droneRef.current.position.set(Math.cos(t * 0.9) * 2.1, 3.6 + Math.sin(t * 2.4) * 0.2, Math.sin(t * 0.9) * 2.1)
      droneRef.current.rotation.y = -t * 0.9
    }
    if (car1Ref.current) {
      car1Ref.current.position.z = ((t * 2.2 + 5) % 10) - 5
    }
    if (car2Ref.current) {
      car2Ref.current.position.x = 5 - ((t * 2.0 + 3) % 10)
    }
  })

  return (
    <group>
      {/* Asphalt cross-roads */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <boxGeometry args={[2.1, 0.02, 11]} />
        <meshStandardMaterial color="#14151A" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <boxGeometry args={[11, 0.02, 2.1]} />
        <meshStandardMaterial color="#14151A" roughness={0.9} />
      </mesh>

      {buildings.map((b, i) => (
        <group key={i} position={b.pos}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={b.size} />
            <meshStandardMaterial color={b.color} roughness={0.55} metalness={0.35} />
          </mesh>
          <mesh position={[0, b.size[1] * 0.45, 0]}>
            <boxGeometry args={[b.size[0] + 0.04, 0.08, b.size[2] + 0.04]} />
            <meshStandardMaterial color={b.accent} emissive={b.accent} emissiveIntensity={1.6} />
          </mesh>
          {showColliders && (
            <mesh>
              <boxGeometry args={[b.size[0] + 0.08, b.size[1] + 0.08, b.size[2] + 0.08]} />
              <meshBasicMaterial color="#4F6BFF" wireframe transparent opacity={0.45} />
            </mesh>
          )}
        </group>
      ))}

      {/* Moving City Traffic */}
      <mesh ref={car1Ref} position={[0.45, 0.2, 0]} castShadow>
        <boxGeometry args={[0.45, 0.28, 0.85]} />
        <meshStandardMaterial color="#5EEAD4" emissive="#2B948B" emissiveIntensity={0.4} metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh ref={car2Ref} position={[0, 0.2, -0.45]} castShadow>
        <boxGeometry args={[0.85, 0.28, 0.45]} />
        <meshStandardMaterial color="#F59E0B" emissive="#B45309" emissiveIntensity={0.35} metalness={0.6} roughness={0.3} />
      </mesh>

      {/* Animated Patrol Drone */}
      <group ref={droneRef} position={[2, 3.6, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.24, 16, 16]} />
          <meshStandardMaterial color="#E4E4EA" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.22]}>
          <boxGeometry args={[0.16, 0.1, 0.1]} />
          <meshStandardMaterial color="#5EEAD4" emissive="#5EEAD4" emissiveIntensity={2} />
        </mesh>
      </group>

      <Grid position={[0, 0.005, 0]} args={[18, 18]} cellSize={0.6} cellColor="#232530" sectionSize={3} sectionColor="#35384A" infiniteGrid />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.5} scale={14} blur={2} far={5} />
    </group>
  )
}

const ArticulatedMechScene: React.FC<{ showColliders: boolean }> = ({ showColliders }) => {
  const torsoRef = useRef<THREE.Group | null>(null)
  const leftArmRef = useRef<THREE.Mesh | null>(null)
  const rightArmRef = useRef<THREE.Mesh | null>(null)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (torsoRef.current) {
      torsoRef.current.position.y = 1.65 + Math.sin(t * 2.5) * 0.06
      torsoRef.current.rotation.y = Math.sin(t * 0.7) * 0.35
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = Math.sin(t * 2.5) * 0.35
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = -Math.sin(t * 2.5) * 0.35
    }
  })

  return (
    <group>
      {/* Legs */}
      {[-0.42, 0.42].map((lx, idx) => (
        <group key={idx} position={[lx, 0.65, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.36, 1.3, 0.42]} />
            <meshStandardMaterial color="#2D313E" metalness={0.6} roughness={0.35} />
          </mesh>
          {showColliders && (
            <mesh>
              <boxGeometry args={[0.42, 1.36, 0.48]} />
              <meshBasicMaterial color="#22C55E" wireframe transparent opacity={0.5} />
            </mesh>
          )}
        </group>
      ))}

      {/* Articulated Torso + Arms + Visor */}
      <group ref={torsoRef} position={[0, 1.65, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.2, 1.05, 0.78]} />
          <meshStandardMaterial color="#1F2430" metalness={0.7} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.56, 0.42, 0.54]} />
          <meshStandardMaterial color="#2A303E" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.74, 0.28]}>
          <boxGeometry args={[0.42, 0.14, 0.05]} />
          <meshStandardMaterial color="#5EEAD4" emissive="#5EEAD4" emissiveIntensity={2.2} />
        </mesh>
        <mesh ref={leftArmRef} position={[-0.84, -0.05, 0]} castShadow>
          <boxGeometry args={[0.32, 0.95, 0.34]} />
          <meshStandardMaterial color="#4F6BFF" metalness={0.55} roughness={0.35} />
        </mesh>
        <mesh ref={rightArmRef} position={[0.84, -0.05, 0]} castShadow>
          <boxGeometry args={[0.32, 0.95, 0.34]} />
          <meshStandardMaterial color="#4F6BFF" metalness={0.55} roughness={0.35} />
        </mesh>
        {showColliders && (
          <mesh>
            <boxGeometry args={[2.0, 1.9, 0.95]} />
            <meshBasicMaterial color="#38BDF8" wireframe transparent opacity={0.45} />
          </mesh>
        )}
      </group>

      <Grid position={[0, 0.005, 0]} args={[18, 18]} cellSize={0.6} cellColor="#232530" sectionSize={3} sectionColor="#35384A" infiniteGrid />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={12} blur={2} far={4} />
    </group>
  )
}

const DEFAULT_PLAYABLE_THREE_GAME_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    html,body{margin:0;height:100%;overflow:hidden;background:#09090d;color:#eef;font-family:system-ui,sans-serif}
    #hud{position:fixed;top:10px;left:12px;font-size:12px;background:rgba(15,15,20,.72);border:1px solid rgba(255,255,255,.12);padding:6px 10px;border-radius:8px;pointer-events:none}
  </style>
</head>
<body>
  <div id="hud">WASD / Arrows: Move · Space: Jump · Score: <span id="sc">0</span></div>
  <script type="module">
    import * as THREE from 'https://unpkg.com/three@0.170.0/build/three.module.js';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090a10);
    scene.fog = new THREE.FogExp2(0x090a10, 0.032);
    const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x8899bb, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(8, 14, 6);
    sun.castShadow = true;
    scene.add(sun);

    const grid = new THREE.GridHelper(60, 60, 0x2b948b, 0x1d2030);
    scene.add(grid);

    const player = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x134e4a, metalness: 0.4, roughness: 0.25 })
    );
    player.position.set(0, 0.45, 0);
    player.castShadow = true;
    scene.add(player);

    const orbs = [];
    for (let i = 0; i < 10; i++) {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, roughness: 0.2, metalness: 0.7 })
      );
      orb.position.set((Math.random() - 0.5) * 24, 0.85, (Math.random() - 0.5) * 24);
      scene.add(orb);
      orbs.push(orb);
    }

    const keys = {};
    addEventListener('keydown', (e) => { keys[e.code] = true; });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    addEventListener('resize', () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });

    let vy = 0, score = 0;
    const scEl = document.getElementById('sc');
    const clock = new THREE.Clock();
    function loop() {
      requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      const speed = 7.5;
      if (keys['KeyW'] || keys['ArrowUp']) player.position.z -= speed * dt;
      if (keys['KeyS'] || keys['ArrowDown']) player.position.z += speed * dt;
      if (keys['KeyA'] || keys['ArrowLeft']) player.position.x -= speed * dt;
      if (keys['KeyD'] || keys['ArrowRight']) player.position.x += speed * dt;
      if (keys['Space'] && player.position.y <= 0.46) vy = 7.5;
      vy -= 20 * dt;
      player.position.y = Math.max(0.45, player.position.y + vy * dt);
      if (player.position.y <= 0.45) vy = 0;

      orbs.forEach((o) => {
        o.rotation.y += 2.2 * dt;
        if (o.position.distanceTo(player.position) < 1.05) {
          score += 10;
          scEl.textContent = String(score);
          o.position.set((Math.random() - 0.5) * 24, 0.85, (Math.random() - 0.5) * 24);
        }
      });

      camera.position.lerp(new THREE.Vector3(player.position.x, player.position.y + 5.5, player.position.z + 8.5), 0.12);
      camera.lookAt(player.position.x, player.position.y + 0.5, player.position.z);
      renderer.render(scene, camera);
    }
    loop();
  </script>
</body>
</html>`

export const LiveViewport: React.FC<{ compact?: boolean; onClose?: () => void }> = ({
  compact = false,
  onClose
}) => {
  const {
    viewportMode,
    setViewportMode,
    showColliders,
    toggleColliders,
    fractureTriggered,
    triggerFracture,
    resetFracture,
    gravityScale,
    activeProject,
    defaultProjectsRoot,
    appendTerminalLine,
    threads,
    activeThreadId
  } = useStudioStore()

  // Real-time Unity Editor RenderTexture HTTP frame poller (http://127.0.0.1:8090/frame.jpg)
  const [unityLiveFrame, setUnityLiveFrame] = useState<string | null>(null)
  const [unityStreamLive, setUnityStreamLive] = useState(false)
  const [installingBridge, setInstallingBridge] = useState(false)
  const [bridgeInstalledMsg, setBridgeInstalledMsg] = useState<string | null>(null)

  const [sandboxScene, setSandboxScene] = useState<SandboxSceneKind>('game')
  const [diskPreviewHtml, setDiskPreviewHtml] = useState<string | null>(null)

  // Detect any generated Three.js preview.html from the active conversation
  const threadPreviewHtml = useMemo(() => {
    const thread = threads.find((t) => t.id === activeThreadId)
    if (!thread) return null
    for (let i = thread.messages.length - 1; i >= 0; i--) {
      const m = thread.messages[i]
      if (m.inlinePreview?.htmlContent) return m.inlinePreview.htmlContent
      const htmlWf = m.writtenFiles?.find((wf) => /\.html?$/i.test(wf.relativePath))
      if (htmlWf?.content) return htmlWf.content
    }
    return null
  }, [threads, activeThreadId])

  const loadDiskPreview = () => {
    if (!activeProject?.path) return
    window.Frictioneer?.project
      .readProjectFile(activeProject.path, 'preview.html')
      .then((res) => {
        if (res?.ok && res.content) {
          setDiskPreviewHtml(res.content)
        } else {
          setDiskPreviewHtml(null)
        }
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadDiskPreview()
  }, [activeProject?.path, threadPreviewHtml])

  const activeGameHtml = threadPreviewHtml || diskPreviewHtml || DEFAULT_PLAYABLE_THREE_GAME_HTML

  useEffect(() => {
    if (viewportMode !== 'unity-webrtc') return
    let active = true
    let objectUrl: string | null = null

    const poll = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:8090/frame.jpg?t=${Date.now()}`, {
          cache: 'no-store'
        })
        if (res.ok && res.status === 200) {
          const blob = await res.blob()
          if (!active) return
          if (objectUrl) URL.revokeObjectURL(objectUrl)
          objectUrl = URL.createObjectURL(blob)
          setUnityLiveFrame(objectUrl)
          setUnityStreamLive(true)
        } else {
          if (active) setUnityStreamLive(false)
        }
      } catch {
        if (active) setUnityStreamLive(false)
      }
    }

    poll()
    const id = setInterval(poll, 120)
    return () => {
      active = false
      clearInterval(id)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [viewportMode])

  const handleLaunchUnity = async () => {
    setInstallingBridge(true)
    try {
      const target = activeProject?.path || `${defaultProjectsRoot}\\FrictioneerGame_01`
      const res = await window.Frictioneer?.unity.launch(target)
      if (res?.ok) {
        const msg = `Launched Unity ${res.unityVersion || '6'} with ${res.projectPath}`
        setBridgeInstalledMsg(msg)
        appendTerminalLine('stdout', `[Unity] ${msg}\n`)
      } else {
        const err = res?.error || 'Unity Editor not found.'
        setBridgeInstalledMsg(err)
        appendTerminalLine('stderr', `[Unity] ${err}\n`)
      }
    } finally {
      setInstallingBridge(false)
    }
  }

  const handleInstallBridge = async () => {
    setInstallingBridge(true)
    try {
      const target = activeProject?.path || `${defaultProjectsRoot}\\FrictioneerGame_01`
      const res = await window.Frictioneer?.unity.installBridge(target)
      if (res) {
        const msg = `Installed FrictioneerLiveViewportServer.cs into ${target}\\Assets\\FrictioneerBridge\\Editor`
        setBridgeInstalledMsg(msg)
        appendTerminalLine('stdout', `[FrictioneerBridge] ${msg}\n`)
        if (res.updatedManifest) {
          appendTerminalLine(
            'stdout',
            `[FrictioneerBridge] Injected IvanMurzak/Unity-MCP + OpenKCC into Packages/manifest.json\n`
          )
        }
      }
    } finally {
      setInstallingBridge(false)
    }
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#0C0C0F] relative select-none">
      {/* Compact Header Bar */}
      <div
        className="h-[34px] px-2.5 flex items-center justify-between gap-2 border-b shrink-0 bg-[#101014] overflow-x-auto no-scrollbar"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setViewportMode('sandbox-3d')}
            className={`h-[23px] px-2 rounded-[5px] text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
              viewportMode === 'sandbox-3d'
                ? 'bg-white/[0.11] text-white'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>3D Sandbox</span>
          </button>
          <button
            onClick={() => setViewportMode('unity-webrtc')}
            className={`h-[23px] px-2 rounded-[5px] text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
              viewportMode === 'unity-webrtc'
                ? 'bg-white/[0.11] text-white'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            <Radio className={`w-3 h-3 ${unityStreamLive ? 'text-[#22C55E] animate-pulse' : 'text-[#60A5FA]'}`} />
            <span>Unity Real-Time</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {viewportMode === 'sandbox-3d' ? (
            <>
              <div className="flex items-center rounded-[5px] bg-[#17171C] border border-white/[0.07] p-[1px]">
                <button
                  onClick={() => setSandboxScene('game')}
                  title="Playable Three.js 3D Game (uses preview.html when generated)"
                  className={`h-[20px] px-1.5 rounded-[4px] text-[10px] font-medium flex items-center gap-1 transition-colors ${
                    sandboxScene === 'game' ? 'bg-white/[0.12] text-[#5EEAD4]' : 'text-[#848490] hover:text-white'
                  }`}
                >
                  <Gamepad2 className="w-3 h-3" />
                  {!compact && <span>3D Game</span>}
                </button>
                <button
                  onClick={() => setSandboxScene('city')}
                  title="Procedural 3D City Block"
                  className={`h-[20px] px-1.5 rounded-[4px] text-[10px] font-medium flex items-center gap-1 transition-colors ${
                    sandboxScene === 'city' ? 'bg-white/[0.12] text-white' : 'text-[#848490] hover:text-white'
                  }`}
                >
                  <Building2 className="w-3 h-3" />
                  {!compact && <span>City</span>}
                </button>
                <button
                  onClick={() => setSandboxScene('mech')}
                  title="Articulated Combat Mech"
                  className={`h-[20px] px-1.5 rounded-[4px] text-[10px] font-medium flex items-center gap-1 transition-colors ${
                    sandboxScene === 'mech' ? 'bg-white/[0.12] text-white' : 'text-[#848490] hover:text-white'
                  }`}
                >
                  <Bot className="w-3 h-3" />
                  {!compact && <span>Mech</span>}
                </button>
                <button
                  onClick={() => setSandboxScene('bridge')}
                  title="Destructible PhysX Bridge"
                  className={`h-[20px] px-1.5 rounded-[4px] text-[10px] font-medium flex items-center gap-1 transition-colors ${
                    sandboxScene === 'bridge' ? 'bg-white/[0.12] text-white' : 'text-[#848490] hover:text-white'
                  }`}
                >
                  <Flame className="w-3 h-3" />
                  {!compact && <span>Bridge</span>}
                </button>
              </div>

              {sandboxScene === 'game' ? (
                <button
                  onClick={loadDiskPreview}
                  title="Reload preview.html from project folder"
                  className="h-[23px] px-2 rounded-[5px] text-[10.5px] font-medium bg-[#18181D] hover:bg-[#24242D] text-[#D8D8E2] border border-white/[0.08] flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  {!compact && <span>Reload</span>}
                </button>
              ) : (
                <>
                  <button
                    onClick={toggleColliders}
                    title="Toggle CoACD Convex Colliders"
                    className={`h-[23px] px-2 rounded-[5px] text-[10.5px] font-medium flex items-center gap-1 border transition-colors ${
                      showColliders
                        ? 'bg-[#4F6BFF]/15 text-[#93B4FF] border-[#4F6BFF]/35'
                        : 'bg-white/[0.04] text-[#8B8B96] border-white/[0.07] hover:text-white'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    {!compact && <span>CoACD</span>}
                  </button>

                  {sandboxScene === 'bridge' && (
                    fractureTriggered ? (
                      <button
                        onClick={resetFracture}
                        className="h-[23px] px-2 rounded-[5px] text-[10.5px] font-medium bg-[#1E1E26] hover:bg-[#282833] text-[#EDEDEF] border border-white/[0.1] flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    ) : (
                      <button
                        onClick={triggerFracture}
                        className="h-[23px] px-2 rounded-[5px] text-[10.5px] font-medium text-white flex items-center gap-1"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        <Flame className="w-3 h-3" />
                        <span>Impulse</span>
                      </button>
                    )
                  )}
                </>
              )}
            </>
          ) : (
            <button
              onClick={handleInstallBridge}
              disabled={installingBridge}
              className="h-[23px] px-2 rounded-[5px] text-[10.5px] font-medium text-white flex items-center gap-1"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Download className="w-3 h-3" />
              <span>{installingBridge ? 'Installing…' : 'Install Unity Bridge'}</span>
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              title="Close Viewport & Terminal panel"
              className="ml-0.5 w-[23px] h-[23px] rounded-[5px] flex items-center justify-center text-[#787886] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Full-Rectangle Compact Viewport Frame */}
      <div className="flex-1 min-h-0 relative overflow-hidden bg-[#0A0A0D]">
        {viewportMode === 'sandbox-3d' ? (
          sandboxScene === 'game' ? (
            <div className="w-full h-full relative bg-[#09090D]">
              <iframe
                key={activeGameHtml.length}
                title="Frictioneer 3D Game Sandbox"
                sandbox="allow-scripts"
                srcDoc={activeGameHtml}
                className="w-full h-full border-0"
              />
              <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 border border-white/[0.08] text-[10px] font-mono text-[#5EEAD4]">
                {threadPreviewHtml || diskPreviewHtml
                  ? 'Three.js Project preview.html'
                  : 'Interactive Three.js Starter'}
              </div>
            </div>
          ) : (
            <Canvas shadows camera={{ position: [5.4, 3.6, 5.8], fov: 40 }} className="w-full h-full">
              <color attach="background" args={['#0B0B0E']} />
              <ambientLight intensity={0.45} />
              <directionalLight position={[6, 10, 5]} intensity={1.35} castShadow />
              <pointLight position={[-4, 4, -3]} intensity={0.7} color="#4F6BFF" />
              <Environment preset="city" />
              {sandboxScene === 'city' ? (
                <ProceduralCityScene showColliders={showColliders} />
              ) : sandboxScene === 'mech' ? (
                <ArticulatedMechScene showColliders={showColliders} />
              ) : (
                <DestructibleBridgeScene
                  fractured={fractureTriggered}
                  showColliders={showColliders}
                  gravityScale={gravityScale}
                />
              )}
              <OrbitControls makeDefault enableDamping dampingFactor={0.07} />
            </Canvas>
          )
        ) : unityStreamLive && unityLiveFrame ? (
          /* REAL-TIME LIVE UNITY EDITOR VIEWPORT FRAME */
          <div className="w-full h-full relative bg-black flex items-center justify-center">
            <img
              src={unityLiveFrame}
              alt="Live Unity Editor Viewport"
              className="w-full h-full object-contain"
            />
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-[#22C55E]/40 text-[10.5px] font-mono text-[#4ADE80] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
              <span>LIVE UNITY EDITOR · 127.0.0.1:8090</span>
            </div>
          </div>
        ) : (
          /* Ready-to-Connect Unity Live Stream Setup Card (Compact) */
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
            <div className="max-w-[360px] space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#16161C] border border-white/[0.08] text-[11px] font-mono text-[#93B4FF]">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Listening on http://127.0.0.1:8090/frame.jpg</span>
              </div>
              <p className="text-[11.5px] text-[#8C8C9A] leading-relaxed">
                Click <strong className="text-white">Launch Unity 6</strong> to auto-scaffold this
                project, install the live viewport streamer (<code className="text-[#C8C8D6]">:8090</code>),
                MCP control bridge (<code className="text-[#C8C8D6]">:8080</code>), and auto-scene
                builder, then open your scene directly in Unity Editor.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  onClick={handleLaunchUnity}
                  disabled={installingBridge}
                  className="h-[32px] px-4 rounded-[8px] text-[12px] font-medium text-white flex items-center gap-1.5 transition-opacity disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{installingBridge ? 'Launching Unity…' : 'Launch Unity 6'}</span>
                </button>
                <button
                  onClick={handleInstallBridge}
                  disabled={installingBridge}
                  className="h-[32px] px-3 rounded-[8px] bg-[#1C1D24] hover:bg-[#262730] border border-white/[0.1] text-[12px] text-[#E8E8EE] transition-colors disabled:opacity-60"
                >
                  Install Bridge Only
                </button>
              </div>
              {bridgeInstalledMsg && (
                <div className="p-2 rounded-[7px] bg-[#143322] border border-[#22C55E]/30 text-[11px] text-[#86EFAC] flex items-center gap-1.5 text-left">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{bridgeInstalledMsg}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
