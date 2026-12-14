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
  X
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'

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
    appendTerminalLine
  } = useStudioStore()

  // Real-time Unity Editor RenderTexture HTTP frame poller (http://127.0.0.1:8090/frame.jpg)
  const [unityLiveFrame, setUnityLiveFrame] = useState<string | null>(null)
  const [unityStreamLive, setUnityStreamLive] = useState(false)
  const [installingBridge, setInstallingBridge] = useState(false)
  const [bridgeInstalledMsg, setBridgeInstalledMsg] = useState<string | null>(null)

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
    const id = setInterval(poll, 120) // Live polling when Unity Editor plugin is running
    return () => {
      active = false
      clearInterval(id)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [viewportMode])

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
        className="h-[34px] px-2.5 flex items-center justify-between gap-2 border-b shrink-0 bg-[#101014]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1">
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

        <div className="flex items-center gap-1">
          {viewportMode === 'sandbox-3d' ? (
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

              {fractureTriggered ? (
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
          <>
            <Canvas shadows camera={{ position: [5.4, 3.6, 5.8], fov: 40 }} className="w-full h-full">
              <color attach="background" args={['#0B0B0E']} />
              <ambientLight intensity={0.45} />
              <directionalLight position={[6, 10, 5]} intensity={1.35} castShadow />
              <pointLight position={[-4, 4, -3]} intensity={0.7} color="#4F6BFF" />
              <Environment preset="city" />
              <DestructibleBridgeScene
                fractured={fractureTriggered}
                showColliders={showColliders}
                gravityScale={gravityScale}
              />
              <OrbitControls makeDefault enableDamping dampingFactor={0.07} />
            </Canvas>
          </>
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
                Click <strong className="text-white">Install Unity Bridge</strong> above to drop{' '}
                <code className="text-[#C8C8D6]">FrictioneerLiveViewportServer.cs</code> +{' '}
                <code className="text-[#C8C8D6]">IvanMurzak/Unity-MCP</code> directly into your
                Unity project. Once Unity compiles, your real Scene & Play Mode viewport streams
                here automatically!
              </p>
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
