import React, { useEffect, useRef } from 'react'

interface FishBodyPoint {
  lx: number
  ly: number
  /** 0 at nose -> 1 at tail tip */
  u: number
  isFin: boolean
  isEye: boolean
  size: number
}

interface FishAgent {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  flipBlend: number
  scale: number
  speed: number
  school: number
  accent: boolean
  swimPhase: number
  swimFreq: number
  wiggleAmp: number
}

interface BubbleSpec {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  accent: boolean
}

/**
 * Samples a sleek, unmistakable fish silhouette (nose, curved body, dorsal fin,
 * ventral fin, forked tail) into local coordinates for smooth tail-flex swimming.
 */
function sampleFishTemplate(): FishBodyPoint[] {
  const W = 96
  const H = 56
  const off = document.createElement('canvas')
  off.width = W
  off.height = H
  const c = off.getContext('2d', { willReadFrequently: true })
  if (!c) return []

  const cx = W * 0.52
  const cy = H * 0.5

  c.clearRect(0, 0, W, H)

  // BLUE: Main streamlined fish body (nose on right +x, tail base on left -x)
  c.fillStyle = 'rgb(0, 0, 255)'
  c.beginPath()
  c.moveTo(cx + 32, cy)
  c.quadraticCurveTo(cx + 14, cy - 15, cx - 8, cy - 10)
  c.quadraticCurveTo(cx - 22, cy - 6, cx - 28, cy - 2)
  c.lineTo(cx - 28, cy + 2)
  c.quadraticCurveTo(cx - 22, cy + 6, cx - 8, cy + 10)
  c.quadraticCurveTo(cx + 14, cy + 15, cx + 32, cy)
  c.closePath()
  c.fill()

  // GREEN: Dorsal fin, ventral fin, and forked tail fin
  c.fillStyle = 'rgb(0, 255, 0)'

  // Dorsal fin
  c.beginPath()
  c.moveTo(cx + 8, cy - 11)
  c.quadraticCurveTo(cx - 4, cy - 24, cx - 14, cy - 20)
  c.quadraticCurveTo(cx - 8, cy - 13, cx - 10, cy - 8)
  c.closePath()
  c.fill()

  // Ventral fin
  c.beginPath()
  c.moveTo(cx + 4, cy + 10)
  c.quadraticCurveTo(cx - 4, cy + 20, cx - 12, cy + 17)
  c.quadraticCurveTo(cx - 7, cy + 12, cx - 8, cy + 8)
  c.closePath()
  c.fill()

  // Forked tail fin
  c.beginPath()
  c.moveTo(cx - 25, cy)
  c.lineTo(cx - 44, cy - 14)
  c.quadraticCurveTo(cx - 36, cy - 3, cx - 35, cy)
  c.quadraticCurveTo(cx - 36, cy + 3, cx - 44, cy + 14)
  c.closePath()
  c.fill()

  // RED: Eye
  c.fillStyle = 'rgb(255, 0, 0)'
  c.beginPath()
  c.arc(cx + 21, cy - 2, 2.2, 0, Math.PI * 2)
  c.fill()

  const img = c.getImageData(0, 0, W, H).data
  const isFilled = (px: number, py: number) => {
    if (px < 0 || px >= W || py < 0 || py >= H) return false
    return img[(py * W + px) * 4 + 3] > 90
  }

  const step = 3
  const pts: FishBodyPoint[] = []

  for (let y = 1; y < H - 1; y += step) {
    for (let x = 1; x < W - 1; x += step) {
      const idx = (y * W + x) * 4
      const r = img[idx]
      const g = img[idx + 1]
      const a = img[idx + 3]
      if (a < 100) continue

      const edge =
        !isFilled(x - step, y) ||
        !isFilled(x + step, y) ||
        !isFilled(x, y - step) ||
        !isFilled(x, y + step)

      // Keep contour + fins + eye + sparse interior so every fish stays crisp and fast
      if (!edge && r < 150 && (x + y) % 6 !== 0) continue

      const lx = x - cx
      const ly = y - cy
      const u = Math.max(0, Math.min(1, (32 - lx) / 76))

      pts.push({
        lx,
        ly,
        u,
        isFin: g > 150,
        isEye: r > 150,
        size: r > 150 ? 2.4 : edge ? 2.0 : 1.5
      })
    }
  }

  return pts
}

function waterCurrentAngle(x: number, y: number, t: number): number {
  const s1 = Math.sin(x * 0.0018 + t * 0.25) * Math.cos(y * 0.0022 - t * 0.18)
  const s2 = Math.sin((x * 0.0012 - y * 0.0015) + t * 0.14)
  return (s1 * 0.7 + s2 * 0.5) * Math.PI
}

interface PixelSwarmCanvasProps {
  exiting?: boolean
  onExitComplete?: () => void
}

export const PixelSwarmCanvas: React.FC<PixelSwarmCanvasProps> = ({
  exiting = false,
  onExitComplete
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const exitingRef = useRef(exiting)
  const onExitCompleteRef = useRef(onExitComplete)

  exitingRef.current = exiting
  onExitCompleteRef.current = onExitComplete

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      if (exitingRef.current) onExitCompleteRef.current?.()
      return
    }

    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }
    resize()

    const template = sampleFishTemplate()
    const bubbles: BubbleSpec[] = []

    // Fill the screen with 28 swimming particle fish across 4 gentle schools
    const FISH_COUNT = 28
    const fishes: FishAgent[] = []
    for (let i = 0; i < FISH_COUNT; i++) {
      const school = i % 4
      const goingRight = school % 2 === 0
      const baseAngle = goingRight
        ? (Math.random() - 0.5) * 0.55
        : Math.PI + (Math.random() - 0.5) * 0.55
      // Mix of small, medium, and a few larger sleek fish
      const tier = i % 7 === 0 ? 1.12 : i % 3 === 0 ? 0.84 : 0.62
      const speed = 0.42 + (1.2 - tier) * 0.34 + Math.random() * 0.16

      fishes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed,
        angle: baseAngle,
        flipBlend: goingRight ? 1 : -1,
        scale: tier,
        speed,
        school,
        accent: i % 3 !== 0,
        swimPhase: Math.random() * Math.PI * 2,
        swimFreq: 0.065 + (1.2 - tier) * 0.035,
        wiggleAmp: 6.5 + tier * 3.5
      })
    }

    // Subtle ambient underwater plankton/bubbles across the screen
    const ambient = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      phase: i * 0.51,
      size: i % 4 === 0 ? 2.0 : 1.4
    }))

    let frame = 0
    let accentRgb =
      getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() ||
      '43, 148, 139'

    const tick = () => {
      frame++
      const t = frame * 0.01

      if (frame % 60 === 0) {
        accentRgb =
          getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() ||
          '43, 148, 139'
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const isExiting = exitingRef.current

      // 1) Ambient floating underwater specks
      for (let i = 0; i < ambient.length; i++) {
        const a = ambient[i]
        if (isExiting) {
          a.y -= 2.4 + (i % 4) * 0.5
        } else {
          a.x += Math.cos(t * 1.4 + a.phase) * 0.14
          a.y -= 0.07 + Math.sin(t * 1.1 + a.phase) * 0.04
          if (a.y < -6) {
            a.y = height + 6
            a.x = Math.random() * width
          }
          if (a.x < -6) a.x = width + 6
          if (a.x > width + 6) a.x = -6
        }

        if (a.y < -8) continue
        const alpha = (0.1 + 0.08 * Math.sin(t * 2.2 + a.phase)) * (isExiting ? 0.65 : 1)
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
            : `rgba(232, 236, 242, ${(alpha * 0.7).toFixed(3)})`
        ctx.fillRect(a.x, a.y, a.size, a.size)
      }

      // 2) Update schooling + water-current swimming physics (or upward exit sweep!)
      let remainingOnScreen = 0

      for (let i = 0; i < fishes.length; i++) {
        const f = fishes[i]

        if (isExiting) {
          // Turn smoothly upward and swim swiftly out the top of the screen
          f.vx *= 0.94
          f.vy = Math.max(-7.6 - f.scale * 2.2, f.vy - (0.16 + f.scale * 0.09))
          f.x += f.vx
          f.y += f.vy

          const targetAngle = Math.atan2(f.vy, f.vx)
          let diff = targetAngle - f.angle
          while (diff > Math.PI) diff -= Math.PI * 2
          while (diff < -Math.PI) diff += Math.PI * 2
          f.angle += diff * 0.16
          f.swimPhase += f.swimFreq * 1.9

          if (f.y > -75) {
            remainingOnScreen++
            if ((frame + i * 3) % 8 === 0 && bubbles.length < 110) {
              bubbles.push({
                x: f.x + (Math.random() - 0.5) * 6,
                y: f.y + 24 * f.scale,
                vx: (Math.random() - 0.5) * 0.35,
                vy: -0.6 - Math.random() * 0.6,
                life: 0,
                maxLife: 40 + Math.random() * 25,
                size: 1.5 + Math.random() * 1.0,
                accent: f.accent
              })
            }
          }
          continue
        }

        // Gentle underwater current steering
        const cur = waterCurrentAngle(f.x, f.y, t + f.school * 1.2)
        f.vx += Math.cos(cur) * 0.008
        f.vy += Math.sin(cur) * 0.006

        // Boids: align & softly cohere with same school, separate from all nearby fish
        let alignX = 0
        let alignY = 0
        let cohX = 0
        let cohY = 0
        let schoolNeighbors = 0

        for (let j = 0; j < fishes.length; j++) {
          if (i === j) continue
          const o = fishes[j]
          const dx = o.x - f.x
          const dy = o.y - f.y
          const d2 = dx * dx + dy * dy

          // Separation so fish don't stack on top of each other
          const minDist = 64 * (f.scale + o.scale) * 0.5
          if (d2 > 0.5 && d2 < minDist * minDist) {
            const d = Math.sqrt(d2)
            const push = (1 - d / minDist) * 0.032
            f.vx -= (dx / d) * push
            f.vy -= (dy / d) * push
          }

          // Schooling alignment & cohesion
          if (o.school === f.school && d2 < 240 * 240) {
            alignX += o.vx
            alignY += o.vy
            cohX += o.x
            cohY += o.y
            schoolNeighbors++
          }
        }

        if (schoolNeighbors > 0) {
          f.vx += (alignX / schoolNeighbors - f.vx) * 0.015
          f.vy += (alignY / schoolNeighbors - f.vy) * 0.015
          f.vx += (cohX / schoolNeighbors - f.x) * 0.00014
          f.vy += (cohY / schoolNeighbors - f.y) * 0.00014
        }

        // Keep vertical pitch gentle so fish swim naturally horizontally
        f.vy *= 0.992

        // Maintain smooth target cruise speed
        const spd = Math.hypot(f.vx, f.vy) || 0.001
        const blendedSpd = spd + (f.speed - spd) * 0.05
        f.vx = (f.vx / spd) * blendedSpd
        f.vy = (f.vy / spd) * blendedSpd

        f.x += f.vx
        f.y += f.vy

        // Seamless wrap around viewport edges
        const margin = 60
        if (f.x < -margin) f.x = width + margin
        if (f.x > width + margin) f.x = -margin
        if (f.y < -margin) f.y = height + margin
        if (f.y > height + margin) f.y = -margin

        // Smooth heading angle + upright dorsal flip
        const targetAngle = Math.atan2(f.vy, f.vx)
        let diff = targetAngle - f.angle
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        f.angle += diff * 0.08

        const targetFlip = Math.cos(f.angle) < 0 ? -1 : 1
        f.flipBlend += (targetFlip - f.flipBlend) * 0.08
        f.swimPhase += f.swimFreq

        // Occasional delicate bubble from tail fin
        if ((frame + i * 7) % 34 === 0 && bubbles.length < 75) {
          const cosA = Math.cos(f.angle)
          const sinA = Math.sin(f.angle)
          const tx = -38 * f.scale
          bubbles.push({
            x: f.x + tx * cosA,
            y: f.y + tx * sinA,
            vx: -f.vx * 0.18 + (Math.random() - 0.5) * 0.12,
            vy: -0.14 - Math.random() * 0.12,
            life: 0,
            maxLife: 65 + Math.random() * 45,
            size: 1.4 + Math.random() * 1.0,
            accent: f.accent
          })
        }
      }

      // 3) Draw fading water bubbles
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]
        b.life++
        if (b.life >= b.maxLife) {
          bubbles.splice(i, 1)
          continue
        }
        b.x += b.vx + Math.sin(t * 2 + i) * 0.06
        b.y += b.vy
        const ratio = 1 - b.life / b.maxLife
        const alpha = ratio * ratio * (b.accent ? 0.28 : 0.18)
        ctx.fillStyle = b.accent
          ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
          : `rgba(232, 236, 242, ${alpha.toFixed(3)})`
        ctx.fillRect(b.x, b.y, b.size, b.size)
      }

      // 4) Render every particle fish with live sinusoidal tail wiggle
      for (let i = 0; i < fishes.length; i++) {
        const f = fishes[i]
        const cosA = Math.cos(f.angle)
        const sinA = Math.sin(f.angle)
        const baseOpacity = 0.24 + f.scale * 0.22

        for (let k = 0; k < template.length; k++) {
          const pt = template[k]
          const flex = Math.sin(f.swimPhase - pt.u * 4.2) * (pt.u * pt.u) * f.wiggleAmp
          const lx = pt.lx * f.scale
          const ly = (pt.ly + flex) * f.flipBlend * f.scale

          const sx = f.x + lx * cosA - ly * sinA
          const sy = f.y + lx * sinA + ly * cosA
          const sz = Math.max(1.3, pt.size * f.scale)

          if (pt.isEye) {
            ctx.fillStyle = f.accent
              ? `rgba(${accentRgb}, ${Math.min(0.9, baseOpacity + 0.35).toFixed(3)})`
              : `rgba(240, 244, 248, ${Math.min(0.85, baseOpacity + 0.3).toFixed(3)})`
          } else if (pt.isFin) {
            ctx.fillStyle = f.accent
              ? `rgba(${accentRgb}, ${(baseOpacity * 1.15).toFixed(3)})`
              : `rgba(232, 236, 242, ${(baseOpacity * 0.9).toFixed(3)})`
          } else {
            ctx.fillStyle = f.accent
              ? `rgba(${accentRgb}, ${(baseOpacity * 0.85).toFixed(3)})`
              : `rgba(232, 236, 242, ${(baseOpacity * 0.65).toFixed(3)})`
          }

          ctx.fillRect(sx, sy, sz, sz)
        }
      }

      if (isExiting && remainingOnScreen === 0 && bubbles.length === 0) {
        onExitCompleteRef.current?.()
        return
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${exiting ? 'z-[25]' : 'z-[5]'}`}
    />
  )
}
