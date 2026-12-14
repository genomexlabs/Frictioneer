import React, { useEffect, useRef } from 'react'

interface PixelAgent {
  x: number
  y: number
  vx: number
  vy: number
  flock: number
  accent: boolean
  trail: Array<{ x: number; y: number }>
}

interface FlockLeader {
  x: number
  y: number
  angle: number
  turnVel: number
  speed: number
}

const GRID = 6
const PIXEL_SIZE = 3

export const PixelSwarmCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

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

    // 4 autonomous wandering pixel groups (zero mouse influence)
    const leaders: FlockLeader[] = [
      { x: width * 0.22, y: height * 0.28, angle: 0.4, turnVel: 0.012, speed: 1.35 },
      { x: width * 0.78, y: height * 0.24, angle: 2.5, turnVel: -0.015, speed: 1.2 },
      { x: width * 0.26, y: height * 0.76, angle: -0.7, turnVel: 0.014, speed: 1.15 },
      { x: width * 0.74, y: height * 0.72, angle: 3.6, turnVel: -0.011, speed: 1.3 }
    ]

    const pixels: PixelAgent[] = []
    for (let f = 0; f < leaders.length; f++) {
      const count = 11
      for (let i = 0; i < count; i++) {
        const ox = (Math.random() - 0.5) * 90
        const oy = (Math.random() - 0.5) * 70
        pixels.push({
          x: leaders[f].x + ox,
          y: leaders[f].y + oy,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.5) * 1.4,
          flock: f,
          accent: i % 3 !== 0,
          trail: []
        })
      }
    }

    let frame = 0

    const tick = () => {
      frame++
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // Update autonomous group leaders with organic wander + soft wall steering
      for (let f = 0; f < leaders.length; f++) {
        const l = leaders[f]
        if (frame % 45 === f * 10) {
          l.turnVel = (Math.random() - 0.5) * 0.045
        }
        l.angle += l.turnVel
        l.x += Math.cos(l.angle) * l.speed
        l.y += Math.sin(l.angle) * l.speed

        const padX = Math.min(120, width * 0.14)
        const padY = Math.min(90, height * 0.14)
        if (l.x < padX) l.angle = Math.atan2(Math.sin(l.angle), Math.abs(Math.cos(l.angle)) + 0.3)
        if (l.x > width - padX)
          l.angle = Math.atan2(Math.sin(l.angle), -Math.abs(Math.cos(l.angle)) - 0.3)
        if (l.y < padY) l.angle = Math.atan2(Math.abs(Math.sin(l.angle)) + 0.3, Math.cos(l.angle))
        if (l.y > height - padY)
          l.angle = Math.atan2(-Math.abs(Math.sin(l.angle)) - 0.3, Math.cos(l.angle))
      }

      // Read current theme accent RGB from CSS variable
      const accentRgb =
        getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() ||
        '43, 148, 139'

      for (let i = 0; i < pixels.length; i++) {
        const p = pixels[i]
        const leader = leaders[p.flock]

        // Cohesion toward group leader + gentle personal jitter
        const dx = leader.x - p.x
        const dy = leader.y - p.y
        p.vx += dx * 0.0014 + (Math.random() - 0.5) * 0.18
        p.vy += dy * 0.0014 + (Math.random() - 0.5) * 0.18

        // Gentle separation from nearby pixels in same flock
        for (let j = 0; j < pixels.length; j++) {
          if (i === j || pixels[j].flock !== p.flock) continue
          const sx = p.x - pixels[j].x
          const sy = p.y - pixels[j].y
          const d2 = sx * sx + sy * sy
          if (d2 > 0.1 && d2 < 360) {
            p.vx += (sx / Math.sqrt(d2)) * 0.08
            p.vy += (sy / Math.sqrt(d2)) * 0.08
          }
        }

        // Clamp speed
        const spd = Math.hypot(p.vx, p.vy)
        const maxSpd = 2.05
        if (spd > maxSpd) {
          p.vx = (p.vx / spd) * maxSpd
          p.vy = (p.vy / spd) * maxSpd
        }

        p.x += p.vx
        p.y += p.vy

        // Snap to pixel grid for crisp digital aesthetic
        const gx = Math.round(p.x / GRID) * GRID
        const gy = Math.round(p.y / GRID) * GRID

        if (frame % 3 === 0) {
          const last = p.trail[p.trail.length - 1]
          if (!last || last.x !== gx || last.y !== gy) {
            p.trail.push({ x: gx, y: gy })
            if (p.trail.length > 6) p.trail.shift()
          }
        }

        // Draw fading pixel trail
        for (let t = 0; t < p.trail.length; t++) {
          const alpha = ((t + 1) / (p.trail.length + 1)) * (p.accent ? 0.28 : 0.18)
          ctx.fillStyle = p.accent
            ? `rgba(${accentRgb}, ${alpha.toFixed(3)})`
            : `rgba(236, 236, 240, ${alpha.toFixed(3)})`
          ctx.fillRect(p.trail[t].x, p.trail[t].y, PIXEL_SIZE, PIXEL_SIZE)
        }

        // Draw crisp lead pixel
        ctx.fillStyle = p.accent ? `rgba(${accentRgb}, 0.78)` : 'rgba(236, 236, 240, 0.52)'
        ctx.fillRect(gx, gy, PIXEL_SIZE, PIXEL_SIZE)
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
      className="pointer-events-none absolute inset-0 w-full h-full z-0"
    />
  )
}
