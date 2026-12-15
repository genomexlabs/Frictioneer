import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ScrollSmoother } from 'gsap/ScrollSmoother'
import {
  ArrowUp,
  Box,
  Layers,
  Radio,
  Terminal,
  Plus,
  GitCommitHorizontal,
  FileCode2,
  Check,
  Monitor,
  Globe,
  Lock,
  Mic,
  ChevronDown,
  Gauge,
  Zap
} from 'lucide-react'
import { useFormspark } from '@formspark/use-formspark'
import HalftoneWordmarkFooter from './components/ui/halftone-wordmark-footer'
import {
  enqueueWaitlistSubmission,
  flushWaitlistQueue,
  getOptimisticPassTicket,
  prefetchWaitlistCount
} from './lib/waitlistQueue'

// Form ID comes from the environment (Vercel: VITE_FORMSPARK_FORM_ID). Never hardcoded.
const FORMSPARK_FORM_ID = import.meta.env.VITE_FORMSPARK_FORM_ID || ''
import {
  type WaitlistEntry,
  type WaitlistRole,
  type PhysicsTrack
} from './components/WaitlistModal'

gsap.registerPlugin(ScrollTrigger, ScrollSmoother)

interface HeroMode {
  idx: string
  id: string
  word: string
  name: string
  color: string
  projectTag: string
  prompt: string
  worked: string
  files: Array<{ name: string; lines: number }>
  summary: string
  chips: Array<{ label: string; meta: string }>
}

const HERO_MODES: HeroMode[] = [
  {
    idx: '01',
    id: 'destroy',
    word: 'FRACTURE',
    name: 'FRACTURE',
    color: '#2B948B',
    projectTag: 'CyberBridge',
    prompt:
      'Build a destructible concrete bridge with Voronoi fracturing, CoACD convex colliders on the pillars, and a 6x6 ArticulationBody rover.',
    worked: '12s',
    files: [
      { name: 'LibreFractureBridge.cs', lines: 48 },
      { name: 'NonAllocBlastScanner.cs', lines: 36 }
    ],
    summary:
      'Wired Libre Fracture 2.0 with a 140-chunk pool, decomposed hero pillars into 14 CoACD convex hulls, and verified 0 GC allocations in FixedUpdate.',
    chips: [
      { label: 'LIBRE FRACTURE 2.0', meta: 'VORONOI · 140 CHUNKS' },
      { label: 'COACD 14 HULLS', meta: 'ZERO BLENDER' },
      { label: 'PHYSX 5 SOLVER', meta: '60.0 FPS' }
    ]
  },
  {
    idx: '02',
    id: 'drive',
    word: 'VEHICLES',
    name: 'VEHICLES',
    color: '#F03700',
    projectTag: 'DuneRig_URP',
    prompt:
      'Create an off-road 6x6 rover using PhysX 5 ArticulationBody suspension, Pacejka tire slip curves, and differential torque vectoring.',
    worked: '15s',
    files: [
      { name: 'ArticulationRoverRig.cs', lines: 64 },
      { name: 'PacejkaSlipSolver.cs', lines: 42 }
    ],
    summary:
      'Configured 8 physics substeps per frame with asymmetric bump/rebound dampers and deterministic anti-roll stabilization across 35-degree slopes.',
    chips: [
      { label: 'ARTICULATION BODY', meta: '8 SUBSTEPS' },
      { label: 'PACEJKA SLIP', meta: 'TACTILE GRIP' },
      { label: 'ZERO-GC FIXEDUPDATE', meta: 'ROSLYN CLEAN' }
    ]
  },
  {
    idx: '03',
    id: 'fluids',
    word: 'FLUIDS',
    name: 'FLUIDS',
    color: '#1F64E0',
    projectTag: 'BoatAttack',
    prompt:
      'Set up GPU XPBD fluid simulation with real-time buoyancy forces on floating cargo crates and cloth sails reacting to wind shear.',
    worked: '18s',
    files: [
      { name: 'GpuXpbdBuoyancy.compute', lines: 72 },
      { name: 'ClothWindCoupler.cs', lines: 38 }
    ],
    summary:
      'Dispatched 256-thread compute kernels for 32K particles, coupled rigidbody buoyancy impulses, and enabled live 127.0.0.1:8090 viewport streaming.',
    chips: [
      { label: 'GPU XPBD 32K', meta: 'COMPUTE SHADER' },
      { label: 'LIVE UNITY STREAM', meta: '127.0.0.1:8090' },
      { label: 'CLOTH + WIND', meta: 'TWO-WAY COUPLED' }
    ]
  },
  {
    idx: '04',
    id: 'worlds',
    word: 'WORLDS',
    name: 'WORLDS',
    color: '#7A35E0',
    projectTag: 'NeonAlley',
    prompt:
      'Assemble a rain-soaked cyberpunk alley using 4K CC0 textures from Poly Haven, OpenKCC character physics, and automated URP post-processing.',
    worked: '11s',
    files: [
      { name: 'OpenKccLocomotion.cs', lines: 54 },
      { name: 'PolyHavenPbrImporter.cs', lines: 29 }
    ],
    summary:
      'Pulled 4K PBR materials and 8K HDRI directly from Poly Haven, generated LOD0-LOD2 automatically, and attached OpenKCC kinematic sweeps.',
    chips: [
      { label: 'POLY HAVEN 4K', meta: 'CC0 PBR + HDRI' },
      { label: 'OPENKCC ENGINE', meta: 'SLOPE + STAIR SWEEP' },
      { label: 'UNITY 6 MCP', meta: 'FULL SCENE SYNC' }
    ]
  }
]

const SAMPLE_CODE = [
  'using UnityEngine;',
  '',
  'namespace Frictioneer.Physics {',
  '    public sealed class NonAllocBlastScanner : MonoBehaviour {',
  '        private readonly Collider[] _hits = new Collider[64];',
  '',
  '        public void Detonate(Vector3 origin, float radius) {',
  '            int count = Physics.OverlapSphereNonAlloc(',
  '                origin, radius, _hits, ~0, QueryTriggerInteraction.Ignore);',
  '            for (int i = 0; i < count; i++) {',
  '                if (_hits[i].TryGetComponent<Rigidbody>(out var rb))',
  '                    rb.AddExplosionForce(850f, origin, radius, 1.2f, ForceMode.Impulse);',
  '            }',
  '        }',
  '    }',
  '}'
]

const REASONING_STOPS = [
  { label: 'Low', budget: '8K tokens', mode: 'Fast prefab & scene sweep' },
  { label: 'Medium', budget: '24K tokens', mode: 'Multi-script gameplay + CoACD' },
  { label: 'High', budget: '64K tokens', mode: 'PhysX 5 Articulation + Voronoi' },
  { label: 'Max', budget: '128K tokens', mode: 'Full GPU XPBD + Roslyn QA loop' }
] as const

const LANDING_PROVIDERS = [
  {
    id: 'tinker',
    name: 'Inkling-2-Small',
    provider: 'Tinker',
    icon: '/providers/tinker.ico',
    bg: 'transparent',
    fit: 'contain' as const
  },
  {
    id: 'openrouter',
    name: 'OR · Claude 4.5',
    provider: 'OpenRouter',
    icon: '/providers/openrouter.svg',
    bg: '#1D1E26',
    fit: 'contain' as const
  },
  {
    id: 'anthropic',
    name: 'Claude Opus 4.6',
    provider: 'Anthropic',
    icon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/anthropic.svg',
    bg: '#23201E',
    fit: 'contain' as const
  },
  {
    id: 'openai',
    name: 'GPT-5.2 Codex',
    provider: 'OpenAI',
    icon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/openai-light.svg',
    bg: '#192236',
    fit: 'contain' as const
  },
  {
    id: 'meta',
    name: 'Llama 4 Maverick',
    provider: 'Meta',
    icon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/meta.svg',
    bg: '#162033',
    fit: 'contain' as const
  },
  {
    id: 'amazon',
    name: 'Amazon Ergo Pro',
    provider: 'Amazon',
    icon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/amazon-light.svg',
    bg: '#1E232B',
    fit: 'contain' as const
  },
  {
    id: 'ollama',
    name: 'Qwen Local',
    provider: 'Ollama',
    icon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/ollama.svg',
    bg: '#F4F4F6',
    fit: 'contain' as const
  }
]

const TICKER_ITEMS = [
  'PHYSX 5 SOLVER',
  'LIBRE FRACTURE 2.0',
  'COACD 14-HULL DECOMPOSITION',
  'GPU XPBD FLUIDS',
  'LIVE UNITY 6 STREAM (:8090)',
  'ZERO-GC FIXEDUPDATE',
  'ROSLYN AST VERIFIED',
  'POLY HAVEN 4K CC0'
]

export const App: React.FC = () => {
  const [modeIdx, setModeIdx] = useState(0)
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  )
  const [mouse, setMouse] = useState({ x: 0, y: 0 })
  const [reasoningIdx, setReasoningIdx] = useState(2)
  const [selectedProviderIdx, setSelectedProviderIdx] = useState(0)
  const [heroRightTab, setHeroRightTab] = useState<'terminal' | 'files' | 'viewport'>('terminal')

  const [waitlistSuccessOpen, setWaitlistSuccessOpen] = useState(false)
  const [waitlistEmail, setWaitlistEmail] = useState('')
  const [waitlistRole] = useState<WaitlistRole>('Solo Dev')
  const [waitlistTrack] = useState<PhysicsTrack>('Destruction')
  const [waitlistError, setWaitlistError] = useState<string | null>(null)
  const waitlistInputRef = useRef<HTMLInputElement | null>(null)
  const [waitlistEntry, setWaitlistEntry] = useState<WaitlistEntry | null>(() => {
    try {
      const saved = localStorage.getItem('frictioneer_waitlist_v2')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  const smootherRef = useRef<ScrollSmoother | null>(null)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)

  const mode = HERO_MODES[modeIdx]

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
    }, 15000)
    return () => clearInterval(id)
  }, [])

  // GSAP ScrollSmoother (desktop) + ScrollTrigger Choreography
  useLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isMobile = window.innerWidth < 768
    const ctx = gsap.context(() => {
      if (!reduced && !isMobile && wrapperRef.current && contentRef.current) {
        smootherRef.current = ScrollSmoother.create({
          wrapper: wrapperRef.current,
          content: contentRef.current,
          smooth: 1.75,
          effects: true,
          smoothTouch: 0.1
        })
      }

      if (reduced) return

      // 1. Feature card glides in cleanly on scroll
      gsap.utils.toArray<HTMLElement>('.feature-reveal').forEach((el) => {
        gsap.fromTo(
          el,
          { y: 48, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 84%',
              once: true
            }
          }
        )
      })

      // 2. Tactile drop-in for the Torn-Paper Wave 01 Pass
      gsap.fromTo(
        '.receipt-reveal',
        { y: 64, rotate: 3.5, opacity: 0 },
        {
          y: 0,
          rotate: 0,
          opacity: 1,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '#waitlist',
            start: 'top 78%',
            once: true
          }
        }
      )
    })

    return () => {
      ctx.revert()
      if (smootherRef.current) {
        smootherRef.current.kill()
        smootherRef.current = null
      }
    }
  }, [])

  const scrollToTarget = (selector: string) => {
    if (smootherRef.current) {
      smootherRef.current.scrollTo(selector, true, 'top top')
    } else {
      document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const scrollToTop = () => {
    if (smootherRef.current) {
      smootherRef.current.scrollTo(0, true)
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const scrollToWaitlistInput = () => {
    if (smootherRef.current) {
      smootherRef.current.scrollTo('#waitlist-input', true, 'center center')
    } else {
      document
        .getElementById('waitlist-input')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    setTimeout(() => {
      waitlistInputRef.current?.focus({ preventScroll: true })
    }, 450)
  }

  // Flush any queued offline waitlist signups on load or when connection returns
  useEffect(() => {
    const syncTicket = (resolvedEmail: string, ticket: string) => {
      setWaitlistEntry((prev) => {
        if (!prev || prev.email.toLowerCase() !== resolvedEmail.toLowerCase()) return prev
        const updated = { ...prev, ticket }
        try {
          localStorage.setItem('frictioneer_waitlist_v2', JSON.stringify(updated))
        } catch {
          // ignore
        }
        return updated
      })
    }

    void prefetchWaitlistCount()
    void flushWaitlistQueue(FORMSPARK_FORM_ID, syncTicket)
    const onOnline = () => void flushWaitlistQueue(FORMSPARK_FORM_ID, syncTicket)
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])

  const handleWaitlistSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = waitlistEmail.trim()
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setWaitlistError('Please enter a valid email address.')
      return
    }
    setWaitlistError(null)

    // Instant UI transition (0ms wait): show the post-waitlist screen immediately
    const optimisticTicket = getOptimisticPassTicket()
    const entry: WaitlistEntry = {
      email: trimmed,
      role: waitlistRole,
      track: waitlistTrack,
      ticket: optimisticTicket
    }
    setWaitlistEntry(entry)
    setWaitlistSuccessOpen(true)
    try {
      localStorage.setItem('frictioneer_waitlist_v2', JSON.stringify(entry))
    } catch {
      // ignore
    }

    // Queue Formspark + Firestore sequential counter delivery in background with auto-retry
    enqueueWaitlistSubmission(
      { email: trimmed, role: waitlistRole, track: waitlistTrack },
      FORMSPARK_FORM_ID,
      (resolvedEmail, realTicket) => {
        setWaitlistEntry((prev) => {
          if (!prev || prev.email.toLowerCase() !== resolvedEmail.toLowerCase()) return prev
          const updated = { ...prev, ticket: realTicket }
          try {
            localStorage.setItem('frictioneer_waitlist_v2', JSON.stringify(updated))
          } catch {
            // ignore
          }
          return updated
        })
      }
    )
  }

  const handleHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    const nx = e.clientX / window.innerWidth - 0.5
    const ny = e.clientY / window.innerHeight - 0.5
    setMouse({ x: nx, y: ny })
  }

  const activeReasoning = REASONING_STOPS[reasoningIdx]
  const activeProvider = LANDING_PROVIDERS[selectedProviderIdx]

  return (
    <>
      <div id="smooth-wrapper" ref={wrapperRef} className="overflow-x-hidden">
        <div id="smooth-content" ref={contentRef} className="min-h-screen bg-[#0A0A0B] text-[#ECECEF] flex flex-col overflow-x-hidden">
          {/* ===================================================================== */}
          {/* SECTION 1: UNOBSTRUCTED KINETIC POSTER HERO + BRIDGING IDE DASHBOARD  */}
          {/* ===================================================================== */}
          <section
            onMouseMove={handleHeroMove}
            className="relative w-full flex flex-col transition-colors duration-700"
            style={{ backgroundColor: mode.color }}
          >
            {/* Clipped Background Layer (Halftone, Vignette, Giant Archivo Word) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute inset-0 dither-overlay opacity-45" />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(10,10,11,0.16) 0%, rgba(10,10,11,0) 38%, rgba(10,10,11,0.58) 100%)'
                }}
              />

              {/* GIANT UNOBSTRUCTED ARCHIVO 900 ITALIC WORD — ZERO TEXT ON TOP OF IT */}
              <div
                className="absolute inset-x-0 top-[62px] sm:top-[54px] flex justify-center select-none z-10"
                style={{
                  transform: `translate3d(${-mouse.x * 24}px, ${-mouse.y * 6}px, 0)`
                }}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={mode.word}
                    className="font-poster text-white uppercase leading-none whitespace-nowrap flex"
                    style={{
                      fontSize: 'clamp(56px, 16.5vw, 240px)',
                      fontStretch: mode.word.length >= 7 ? '78%' : '96%',
                      letterSpacing: '-0.025em',
                      transform: 'skewX(-9deg)'
                    }}
                  >
                    {mode.word.split('').map((ch, i) => (
                      <motion.span
                        key={`${mode.word}-${i}`}
                        initial={{ y: '108%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        exit={{ y: '-108%', opacity: 0 }}
                        transition={{
                          duration: 0.5,
                          delay: i * 0.03,
                          ease: [0.7, 0, 0.2, 1]
                        }}
                        className="inline-block"
                      >
                        {ch}
                      </motion.span>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Top Street-Poster Status Bar (NO GitHub — Proprietary Private Beta) */}
            <header className="relative z-20 h-[56px] sm:h-[62px] px-4 sm:px-8 flex items-center justify-between text-white select-none">
              <div className="hidden sm:flex items-center gap-3.5 font-cond font-bold text-[15px] tracking-[0.04em]">
                <span>{clock}</span>
                <svg width="18" height="11" viewBox="0 0 20 12" fill="none" className="opacity-90">
                  <path d="M2 10L6 2M8 10L12 2M14 10L18 2" stroke="white" strokeWidth="2.2" />
                </svg>
                <span>GAME STUDIO IDE</span>
              </div>

              <button
                onClick={scrollToTop}
                className="inline-flex items-center gap-2 sm:gap-2.5 font-cond font-black italic text-[20px] sm:text-[38px] tracking-[-0.02em] leading-none text-white shrink-0"
              >
                <img
                  src="/logo.png"
                  alt="Frictioneer"
                  className="w-6 h-6 sm:w-9 sm:h-9 rounded-[6px] sm:rounded-[8px] object-cover shadow-md"
                />
                <span>
                  FRICTIONEER<sup className="text-[9px] sm:text-[12px] not-italic ml-0.5 align-super">®</sup>
                </span>
              </button>

              <button
                onClick={scrollToWaitlistInput}
                className="group inline-flex items-center gap-1.5 sm:gap-2.5 text-white shrink-0"
              >
                <span className="font-cond font-black italic text-[14px] sm:text-[28px] leading-none whitespace-nowrap">
                  {waitlistEntry ? 'ON WAITLIST' : 'JOIN WAITLIST'}
                </span>
                <span className="w-[28px] h-[28px] sm:w-[44px] sm:h-[44px] rounded-full bg-[#111] text-white flex items-center justify-center group-hover:rotate-90 group-hover:scale-105 transition-transform duration-300 shadow-xl">
                  {waitlistEntry ? (
                    <Check className="w-3.5 h-3.5 sm:w-5 sm:h-5 stroke-[2.5] text-[#5EEAD4]" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 sm:w-5 sm:h-5 stroke-[2.5]" />
                  )}
                </span>
              </button>
            </header>

            {/* Product description directly under the giant word */}
            <div
              className="relative z-20 max-w-[660px] w-full mx-auto px-5 sm:px-8 text-center"
              style={{ paddingTop: 'calc(clamp(56px, 16.5vw, 240px) * 0.92 + 8px)' }}
            >
              <p className="font-medium text-[14.5px] sm:text-[18px] leading-[1.45] text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.25)]">
                Frictioneer is a desktop IDE where an AI agent builds your 3D game in Unity 6. It writes
                the code, sets up real physics, and shows you the result live.
              </p>
            </div>

            {/* Compact Mode Switcher Strip */}
            <div className="relative z-20 max-w-[1260px] w-full mx-auto px-4 sm:px-8 pt-5 sm:pt-7 pb-4 sm:pb-5 flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3.5 sm:gap-4">
              <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-3 text-white font-cond font-bold text-[14px] sm:text-[15px]">
                <span className="hidden sm:inline">{mode.idx} / 04</span>
                <div className="flex items-center flex-wrap justify-center gap-1.5">
                  {HERO_MODES.map((m, i) => (
                    <button
                      key={m.id}
                      onClick={() => setModeIdx(i)}
                      className={`h-7 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-[12px] font-cond font-extrabold tracking-[0.06em] border transition-colors ${
                        i === modeIdx
                          ? 'bg-white text-[#111] border-white'
                          : 'border-white/50 text-white hover:bg-white/15'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                {mode.chips.map((chip) => (
                  <div
                    key={chip.label}
                    className="h-[38px] sm:h-[44px] px-3 sm:px-4 rounded-full bg-white text-[#111] shadow-[0_6px_22px_rgba(0,0,0,0.2)] flex flex-col justify-center hover:-translate-y-0.5 transition-transform"
                  >
                    <span className="font-cond font-extrabold text-[12px] sm:text-[14px] leading-tight tracking-[0.02em]">
                      {chip.label}
                    </span>
                    <span className="font-cond font-bold text-[10px] sm:text-[11px] text-[#555] leading-tight">
                      {chip.meta}
                    </span>
                  </div>
                ))}
              </div>

            </div>

            {/* Inline Email Waitlist Field (Single email section — all CTAs scroll here) */}
            <div
              id="waitlist-input"
              className="relative z-20 max-w-[620px] w-full mx-auto px-4 sm:px-8 pt-5 sm:pt-8 pb-8 sm:pb-12 scroll-mt-24"
            >
              {waitlistEntry ? (
                <div className="h-[48px] sm:h-[58px] rounded-full bg-white text-[#111] shadow-[0_10px_34px_rgba(0,0,0,0.28)] flex items-center justify-center gap-2 px-4 sm:px-6 font-cond font-extrabold text-[14px] sm:text-[18px] tracking-[0.04em]">
                  <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3] text-[#2B948B] shrink-0" />
                  <span className="truncate">YOU&apos;RE ON THE LIST · PASS {waitlistEntry.ticket}</span>
                </div>
              ) : (
                <form onSubmit={handleWaitlistSubmit} noValidate>
                  <div className="flex items-center h-[48px] sm:h-[58px] rounded-full bg-white shadow-[0_10px_34px_rgba(0,0,0,0.28)] p-1 sm:p-1.5 overflow-hidden">
                    <input
                      ref={waitlistInputRef}
                      type="email"
                      autoComplete="email"
                      value={waitlistEmail}
                      onChange={(e) => {
                        setWaitlistEmail(e.target.value)
                        if (waitlistError) setWaitlistError(null)
                      }}
                      placeholder="Enter your email"
                      aria-label="Email address"
                      className="waitlist-pill-input flex-1 min-w-0 h-full bg-white pl-4 sm:pl-6 pr-2 sm:pr-3 text-[#111] placeholder:text-[#8A8A8A] font-cond font-bold text-[15px] sm:text-[18px] tracking-[0.02em] outline-none border-0"
                    />
                    <button
                      type="submit"
                      className="h-full px-4 sm:px-6 rounded-full bg-[#111] hover:bg-[#2B948B] text-white font-cond font-extrabold text-[12px] sm:text-[15px] tracking-[0.07em] whitespace-nowrap transition-colors shrink-0"
                    >
                      JOIN WAITLIST
                    </button>
                  </div>
                  {waitlistError && (
                    <p className="mt-2.5 text-center font-cond font-bold text-[14px] text-white/95 drop-shadow">
                      {waitlistError}
                    </p>
                  )}
                </form>
              )}
            </div>

            {/* MASSIVE FRICTIONEER IDE DASHBOARD — BRIDGES FROM HERO INTO SECTION 2 */}
            <div
              data-speed="0.96"
              className="relative z-30 max-w-[1260px] w-full mx-auto px-3.5 sm:px-8 -mb-[92px] sm:-mb-[195px]"
            >
              <div
                style={{
                  transform: `translate3d(${-mouse.x * 10}px, ${-mouse.y * 5}px, 0)`
                }}
                className="w-full rounded-[12px] sm:rounded-[14px] border border-white/15 bg-[#0A0A0B] shadow-[0_42px_130px_rgba(0,0,0,0.82)] overflow-hidden transition-transform duration-150 ease-out"
              >
                {/* IDE Frameless Titlebar */}
                <div className="h-[36px] sm:h-[38px] px-3 sm:px-3.5 flex items-center justify-between border-b border-white/[0.06] bg-[#0A0A0B] text-[11.5px] sm:text-[12px] select-none">
                  <div className="flex items-center gap-1.5">
                    <span className="h-[24px] sm:h-[26px] px-2 sm:px-2.5 rounded-[6px] bg-[#181819] border border-white/[0.08] text-[#F1F1F4] font-medium inline-flex items-center gap-1.5">
                      <Monitor className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#9A9AA8]" />
                      <span>{mode.projectTag}</span>
                    </span>
                    <span className="h-[26px] px-2.5 rounded-[6px] text-[#787886] hidden sm:inline-flex items-center">
                      Explore
                    </span>
                    <span className="h-[26px] px-2.5 rounded-[6px] text-[#787886] hidden md:inline-flex items-center">
                      Asset Studio
                    </span>
                    <Plus className="w-3.5 h-3.5 text-[#646470] ml-1 hidden sm:inline" />
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3 text-[#6E6E7B] font-mono">
                    <span
                      className="font-sans text-[10.5px] sm:text-[11px] px-2 sm:px-2.5 py-0.5 rounded-full font-medium inline-flex items-center gap-1.5"
                      style={{ backgroundColor: `${mode.color}24`, color: '#ECECEF' }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: mode.color }}
                      />
                      Unity 6 Bridge
                    </span>
                    <span className="hidden sm:inline">—</span>
                    <span className="hidden sm:inline">□</span>
                    <span className="hidden sm:inline">×</span>
                  </div>
                </div>

                {/* 3-Column IDE Body */}
                <div className="flex flex-col md:flex-row min-h-[380px] sm:min-h-[520px] bg-[#0A0A0B]">
                  {/* Left Sidebar */}
                  <div className="hidden md:flex w-[224px] shrink-0 flex-col justify-between p-3 bg-[#0A0A0B] select-none">
                    <div className="space-y-1">
                      <div className="px-2 pb-1.5 flex items-center justify-between text-[11.5px] font-medium text-[#787886]">
                        <span>Threads</span>
                        <Plus className="w-3.5 h-3.5" />
                      </div>
                      {HERO_MODES.map((m, i) => (
                        <button
                          key={m.id}
                          onClick={() => setModeIdx(i)}
                          className={`w-full text-left px-2.5 py-2 rounded-[7px] border transition-colors ${
                            i === modeIdx
                              ? 'bg-[#181819] border-white/[0.07] text-[#F2F2F5]'
                              : 'border-transparent text-[#8E8E9B] hover:bg-[#141416]'
                          }`}
                        >
                          <div className="text-[12.5px] font-medium truncate">{m.projectTag}</div>
                          <div className="text-[10.5px] text-[#646470] flex items-center justify-between mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Globe className="w-2.5 h-2.5 opacity-60" />
                              <Lock className="w-2.5 h-2.5 opacity-60" />
                              <span>Unity 6</span>
                            </span>
                            <span className="font-mono text-[10px]">{m.worked}</span>
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between px-1">
                      <img
                        src="/logo.png"
                        alt="Frictioneer"
                        className="w-6 h-6 rounded-[6px] object-cover"
                      />
                      <div className="flex items-center gap-2.5 text-[#787886]">
                        <Box className="w-3.5 h-3.5" />
                        <Layers className="w-3.5 h-3.5" />
                        <Terminal className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>

                  {/* Center Agent Conversation Workspace */}
                  <div className="flex-1 bg-[#131314] border-t md:border-l border-white/[0.07] md:rounded-tl-[10px] p-5 sm:p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06] text-[12px] text-[#8E8E9B]">
                        <span className="font-medium text-[#ECECEF]">{mode.projectTag}</span>
                        <span className="font-mono text-[11px] text-[#5EEAD4]">
                          PhysX 5 · Zero-GC Charter
                        </span>
                      </div>

                      <div className="flex justify-end">
                        <div className="max-w-[82%] px-4 py-2.5 rounded-[12px] bg-[#1F1F24] border border-white/[0.08] text-[13px] text-[#ECECEF] leading-relaxed">
                          {mode.prompt}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="text-[11.5px] text-[#6E6E7B]">Worked for {mode.worked}</div>
                        <div className="space-y-1.5 font-mono text-[12px]">
                          {mode.files.map((f) => (
                            <div key={f.name} className="flex items-center gap-2 text-[#8E8E9B]">
                              <GitCommitHorizontal className="w-3.5 h-3.5 text-[#6E6E7C]" />
                              <span>Wrote</span>
                              <span className="text-[#5EEAD4]">{f.name}</span>
                              <span className="text-[#4ADE80]">+{f.lines}</span>
                              <span className="text-[#F87171]/80">-0</span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {mode.files.map((f) => (
                            <button
                              key={f.name}
                              onClick={() => setHeroRightTab('files')}
                              className="px-3 py-2 rounded-[9px] bg-[#18191D] hover:bg-[#1E2026] border border-white/[0.08] inline-flex items-center gap-2.5 text-left transition-colors"
                            >
                              <FileCode2 className="w-4 h-4 text-[#5EEAD4]" />
                              <div>
                                <div className="text-[12px] font-medium text-[#ECECEF] leading-tight">
                                  {f.name}
                                </div>
                                <div className="text-[10.5px] font-mono text-[#787886]">
                                  {(f.lines * 0.28).toFixed(1)} KB · CS
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>

                        <p className="text-[13.5px] text-[#D8D8E2] leading-relaxed">
                          {mode.summary}
                        </p>
                      </div>
                    </div>

                    {/* Wide Slim Bottom Composer */}
                    <div>
                      <div className="h-[42px] px-3.5 rounded-[10px] bg-[#161618] border border-white/[0.09] flex items-center justify-between text-[12.5px] text-[#5E5E6A]">
                        <span>Ask anything, @ to mention, / for commands</span>
                        <div className="flex items-center gap-2">
                          <Plus className="w-3.5 h-3.5 text-[#787886]" />
                          <span
                            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-white"
                            style={{ backgroundColor: mode.color }}
                          >
                            <Mic className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 px-1 flex items-center justify-between text-[11px] text-[#787886]">
                        <span className="inline-flex items-center gap-1.5 text-[#C8C8D4]">
                          <span className="w-4 h-4 rounded-[3px] overflow-hidden inline-flex items-center justify-center">
                            <img
                              src="/providers/tinker.ico"
                              alt="Tinker"
                              className="w-3.5 h-3.5 object-contain"
                            />
                          </span>
                          Inkling-2-Small <span className="text-[#6E6E7B]">Medium</span>
                          <ChevronDown className="w-3 h-3" />
                        </span>
                        <span className="font-mono">14.2K tokens · 0 Roslyn warnings</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Interactive Inspector Pane */}
                  <div className="hidden lg:flex w-[370px] shrink-0 border-t border-l border-white/[0.07] bg-[#0F1012] flex-col justify-between p-4 font-mono text-[11.5px]">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.07]">
                        <div className="flex items-center gap-1 font-sans">
                          {(
                            [
                              { id: 'terminal', label: 'Terminal' },
                              { id: 'files', label: 'Files' },
                              { id: 'viewport', label: 'Unity Stream' }
                            ] as const
                          ).map((t) => (
                            <button
                              key={t.id}
                              onClick={() => setHeroRightTab(t.id)}
                              className={`h-6 px-2.5 rounded-[6px] text-[11px] font-medium transition-colors ${
                                heroRightTab === t.id
                                  ? 'bg-[#1D1E23] text-white'
                                  : 'text-[#787886] hover:text-[#D0D0DC]'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                        <span className="text-[#4ADE80] text-[11px]">60.0 FPS</span>
                      </div>

                      {heroRightTab === 'terminal' && (
                        <div className="space-y-2 leading-relaxed">
                          <div className="text-[#5EEAD4]">
                            PS D:\FrictioneerProjects\{mode.projectTag}&gt;
                          </div>
                          <div className="text-[#C8CDD8]">
                            [mcp] Connected IvanMurzak/Unity-MCP (:8080)
                          </div>
                          <div className="text-[#4ADE80]">
                            [ok] Roslyn AST check passed (0 errors)
                          </div>
                          <div className="text-[#4ADE80]">
                            [ok] CoACD decomposed 14 convex hulls
                          </div>
                          <div className="text-[#4ADE80]">[ok] 0 GC Alloc in FixedUpdate</div>
                          <div className="text-[#9A9AA8]">
                            [stream] Live Unity viewport ready on :8090
                          </div>
                          <div className="text-[#787886] pt-1">
                            [qa] 600-frame headless playtest verified
                          </div>
                        </div>
                      )}

                      {heroRightTab === 'files' && (
                        <div className="space-y-1 text-[11px] leading-[1.6] overflow-x-auto">
                          <div className="text-[#5EEAD4] pb-1">
                            Assets/Scripts/{mode.files[0]?.name}
                          </div>
                          {SAMPLE_CODE.slice(0, 12).map((ln, idx) => (
                            <div key={idx} className="flex">
                              <span className="w-5 text-right pr-2 text-[#52525E] select-none">
                                {idx + 1}
                              </span>
                              <span className="text-[#CFD7E4] whitespace-pre">{ln || ' '}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {heroRightTab === 'viewport' && (
                        <div className="space-y-3 font-sans">
                          <div className="rounded-[9px] border border-white/[0.08] bg-[#14151A] p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between text-[11.5px]">
                              <span className="inline-flex items-center gap-1.5 text-white font-medium">
                                <Radio className="w-3.5 h-3.5 text-[#4ADE80]" />
                                SceneView · Live MJPEG
                              </span>
                              <span className="font-mono text-[10.5px] text-[#5EEAD4]">
                                127.0.0.1:8090
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                              <div className="rounded-[7px] bg-[#0C0D10] border border-white/[0.06] p-2.5">
                                <div className="text-[#787886]">Solver Substeps</div>
                                <div className="font-mono text-[13px] text-white mt-0.5">
                                  8 / frame
                                </div>
                              </div>
                              <div className="rounded-[7px] bg-[#0C0D10] border border-white/[0.06] p-2.5">
                                <div className="text-[#787886]">Active Hulls</div>
                                <div className="font-mono text-[13px] text-[#5EEAD4] mt-0.5">
                                  14 CoACD
                                </div>
                              </div>
                            </div>
                            <div className="text-[11px] text-[#8E8E9B]">
                              Zero-latency RenderTexture stream directly from your local Unity 6
                              Editor.
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[#787886]">
                      <span>PhysX 5 · 8 substeps</span>
                      <span className="text-[#4ADE80]">exit 0</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ===================================================================== */}
          {/* SECTION 2: KINETIC PHYSICS MARQUEE                                    */}
          {/* ===================================================================== */}
          <section className="pt-[126px] sm:pt-[240px] pb-4 sm:pb-6 bg-[#0A0A0B]">
            <div className="py-3.5 sm:py-4 border-y border-white/[0.06] bg-[#0D0E11] overflow-hidden select-none">
              <div className="marquee-track items-center gap-10">
                {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-10 font-cond font-extrabold text-[15px] tracking-[0.12em] text-[#787886] whitespace-nowrap"
                  >
                    <span className="hover:text-[#5EEAD4] transition-colors">{item}</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2B948B]/60" />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ===================================================================== */}
          {/* SECTION 3: INTERACTIVE MODEL CARD + TORN-PAPER WAVE 01 WAITLIST PASS  */}
          {/* ===================================================================== */}
          <section
            id="waitlist"
            className="py-14 sm:py-24 px-4 sm:px-6 bg-[#0A0A0B] border-b border-white/[0.06]"
          >
            <div
              id="features"
              className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-center"
            >
              {/* Wider & Taller Multi-Model & Reasoning Effort Card */}
              <div
                data-speed="1.03"
                className="feature-reveal lg:col-span-7 rounded-[14px] sm:rounded-[16px] border border-white/[0.1] bg-[#141519] p-5 sm:p-9 shadow-[0_30px_90px_rgba(0,0,0,0.65)] space-y-5 sm:space-y-6"
              >
                <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-[4px] overflow-hidden flex items-center justify-center">
                      <img
                        src={activeProvider.icon}
                        alt={activeProvider.provider}
                        className="w-5 h-5 object-contain"
                      />
                    </span>
                    <span className="text-[16px] font-semibold text-white">
                      {activeProvider.name}{' '}
                      <span className="text-[#787886] font-normal">
                        · {activeProvider.provider}
                      </span>
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-[#5EEAD4]">
                    {activeReasoning.budget}
                  </span>
                </div>

                {/* Interactive Real Provider Selector Strip */}
                <div className="flex flex-wrap items-center gap-2">
                  {LANDING_PROVIDERS.map((p, idx) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => setSelectedProviderIdx(idx)}
                      className={`h-8 px-3 rounded-[8px] border inline-flex items-center gap-2 text-[12px] transition-all ${
                        selectedProviderIdx === idx
                          ? 'bg-white/[0.1] border-[#5EEAD4]/55 text-white'
                          : 'bg-[#191A1F] border-white/[0.07] text-[#8E8E9B] hover:text-white'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-[3px] overflow-hidden flex items-center justify-center shrink-0">
                        <img
                          src={p.icon}
                          alt={p.provider}
                          className="w-3.5 h-3.5 object-contain"
                        />
                      </span>
                      <span>{p.provider}</span>
                    </button>
                  ))}
                </div>

                {/* Wider & Taller Pixel-Dithered Reasoning Bar */}
                <div>
                  <div className="flex items-center justify-between text-[13px] mb-2.5">
                    <span className="text-[#8E8E9B]">Reasoning Effort (Click to adjust)</span>
                    <span className="font-semibold text-white">{activeReasoning.label}</span>
                  </div>
                  <div className="relative h-[48px] rounded-[9px] bg-[#1F1F26] border border-white/[0.09] p-[4px] flex items-center">
                    <div
                      className="h-full rounded-[6px] transition-all duration-200 flex items-center justify-end"
                      style={{
                        width: `${((reasoningIdx + 1) / 4) * 100}%`,
                        backgroundColor: '#2B948B',
                        backgroundImage:
                          'radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)',
                        backgroundSize: '3px 3px'
                      }}
                    >
                      <div className="w-[18px] h-[38px] rounded-[5px] bg-white mr-[2px] shadow" />
                    </div>
                    <div className="absolute inset-0 grid grid-cols-4">
                      {REASONING_STOPS.map((stop, idx) => (
                        <button
                          key={stop.label}
                          onClick={() => setReasoningIdx(idx)}
                          title={stop.label}
                          className="h-full"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="mt-2.5 text-[12px] font-mono text-[#7E7E8C]">
                    Active profile: <span className="text-[#D4D4DF]">{activeReasoning.mode}</span>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-white/[0.07] text-[13.5px] text-[#DFDFE6]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5">
                      <Zap className="w-4 h-4 text-[#5EEAD4]" /> Heavy Physics Mode
                    </span>
                    <span className="font-mono text-[12px] text-[#5EEAD4]">PhysX 5 · CoACD</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5">
                      <Gauge className="w-4 h-4 text-[#5EEAD4]" /> Closed-Loop Playtest QA
                    </span>
                    <span className="font-mono text-[12px] text-[#4ADE80]">Roslyn Clean</span>
                  </div>
                </div>
              </div>

              {/* White Torn-Edge Early Access Waitlist Pass */}
              <div className="lg:col-span-5 flex justify-center">
                <aside className="receipt-reveal receipt-torn w-full max-w-[360px] bg-[#F6F6F4] text-[#111] px-6 pt-6 pb-7 shadow-[0_24px_60px_rgba(0,0,0,0.55)] font-cond">
                  <div className="text-center">
                    <div className="font-black italic text-[36px] leading-none tracking-[-0.02em]">
                      FRICTIONEER<sup className="text-[12px] not-italic">®</sup>
                    </div>
                    <div className="text-[12px] font-semibold tracking-[0.08em] text-[#555] mt-1">
                      WAVE 01 · PRIVATE BETA · WAITLIST PASS
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-dashed border-[#999] divide-y divide-dashed divide-[#CCC]">
                    {[
                      { n: '01', item: 'UNITY 6 MCP + VIEWPORT', meta: 'INCLUDED' },
                      { n: '02', item: 'LIBRE FRACTURE + OPENKCC', meta: 'INCLUDED' },
                      { n: '03', item: 'POLY HAVEN 4K CC0 + COACD', meta: 'INCLUDED' },
                      { n: '04', item: 'OPENROUTER + TINKER ROUTER', meta: 'INCLUDED' }
                    ].map((row) => (
                      <div
                        key={row.n}
                        className="py-2 grid grid-cols-[24px_1fr_auto] items-center text-[15px] font-bold"
                      >
                        <span className="text-[#777]">{row.n}</span>
                        <span>{row.item}</span>
                        <span className="text-[12px] text-[#444]">{row.meta}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 pt-3 border-t border-dashed border-[#999] space-y-1 text-[13px] text-[#555]">
                    <div className="flex justify-between">
                      <span>RELEASE STATUS</span>
                      <span>PRIVATE BETA</span>
                    </div>
                    <div className="flex justify-between">
                      <span>PUBLIC DOWNLOAD</span>
                      <span>WAITLIST ONLY</span>
                    </div>
                    <div className="flex justify-between items-baseline pt-1 text-[#111] font-black text-[26px] leading-none">
                      <span>PASS</span>
                      <span>{waitlistEntry ? waitlistEntry.ticket : 'WAVE 01'}</span>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      waitlistEntry ? setWaitlistSuccessOpen(true) : scrollToWaitlistInput()
                    }
                    className="mt-4 w-full h-[42px] bg-[#111] hover:bg-[#2B948B] text-white font-extrabold text-[14px] tracking-[0.08em] flex items-center justify-center transition-colors"
                  >
                    {waitlistEntry ? 'VIEW MY PASS' : 'RESERVE EARLY ACCESS →'}
                  </button>

                  <div className="receipt-barcode mt-4" />
                  <div className="mt-2.5 text-center text-[11px] font-bold tracking-[0.1em] text-[#444]">
                    NO SPAM. ONE INVITE WHEN YOUR WAVE OPENS.
                  </div>
                </aside>
              </div>
            </div>
          </section>

          {/* ===================================================================== */}
          {/* SECTION 4: FRICTIONEER FOOTER + INTERACTIVE HALFTONE WORDMARK         */}
          {/* ===================================================================== */}
          <HalftoneWordmarkFooter
            wordmark="frictioneer"
            palette={{ background: '#0A0A0B', ink: '#E6E6EA', warm: '#2B948B' }}
            dotGap={6}
            radius={96}
            crop={0.18}
            grain={0.4}
            height="620px"
            fontFamily='"Geist", "Inter", system-ui, sans-serif'
            monoFamily='"Geist Mono", ui-monospace, monospace'
          >
            <div className="max-w-[1220px] mx-auto px-5 sm:px-6 pt-12 sm:pt-16 pb-[135px] sm:pb-[290px]">
              <div className="pb-10 sm:pb-12 border-b border-white/[0.08]">
                {/* Footer Link Columns Only */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-[13px]">
                  <div className="space-y-3">
                    <h3 className="text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#6E6E7B]">
                      Product
                    </h3>
                    <ul className="space-y-2 text-[#A4A4B2]">
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Multi-Model Router
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Live Unity Viewport
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Zero-Blender Assets
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={scrollToWaitlistInput}
                          className="hover:text-white transition-colors"
                        >
                          Private Beta
                        </button>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#6E6E7B]">
                      Physics Stack
                    </h3>
                    <ul className="space-y-2 text-[#A4A4B2]">
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          PhysX 5 Solver
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Libre Fracture 2.0
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          CoACD Hulls
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          GPU XPBD Fluids
                        </button>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#6E6E7B]">
                      Architecture
                    </h3>
                    <ul className="space-y-2 text-[#A4A4B2]">
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          AAA C# Charter
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Unity-MCP Bridge
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#features')}
                          className="hover:text-white transition-colors"
                        >
                          Roslyn Verification
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#waitlist')}
                          className="hover:text-white transition-colors"
                        >
                          Wave 01 Pass
                        </button>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#6E6E7B]">
                      Early Access
                    </h3>
                    <ul className="space-y-2 text-[#A4A4B2]">
                      <li>
                        <button
                          onClick={scrollToWaitlistInput}
                          className="hover:text-white transition-colors"
                        >
                          Claim Studio Pass
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={scrollToWaitlistInput}
                          className="hover:text-white transition-colors"
                        >
                          Studio Onboarding
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => scrollToTarget('#waitlist')}
                          className="hover:text-white transition-colors"
                        >
                          Wave Schedule
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Bottom Legal & Back-to-Top Row */}
              <div className="pt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-[#6E6E7B]">
                <div className="flex items-center gap-2 font-mono">
                  <span>© 2026 Frictioneer</span>
                  <span>·</span>
                  <a href="/privacy" className="hover:text-white transition-colors">
                    Privacy
                  </a>
                  <span>·</span>
                  <span>All rights reserved</span>
                </div>
                <button
                  onClick={scrollToTop}
                  className="inline-flex items-center gap-1.5 text-[#9A9AA8] hover:text-white transition-colors font-mono text-[11.5px]"
                >
                  <span>Back to top</span>
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </HalftoneWordmarkFooter>
        </div>
      </div>

      {/* Full-Screen Pitch-Black Post-Waitlist Meme Takeover */}
      <AnimatePresence>
        {waitlistSuccessOpen && waitlistEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[120] bg-black flex flex-col items-center justify-center px-6 text-center select-none"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="max-w-[460px] w-full flex flex-col items-center"
            >
              <img
                src="/meme.jpg"
                alt="Waitlist confirmed"
                className="w-[230px] sm:w-[270px] max-h-[260px] object-contain rounded-[14px] mb-7 shadow-[0_24px_70px_rgba(0,0,0,0.85)]"
              />

              <h2 className="font-poster not-italic text-[40px] sm:text-[54px] font-black leading-[0.98] tracking-[-0.03em] text-white">
                You&apos;re In.
                <br />
                Pass {waitlistEntry.ticket}!
              </h2>

              <p className="mt-4 text-[13.5px] sm:text-[15px] font-medium text-white/85 leading-relaxed max-w-[360px]">
                No more spawning default cubes and calling it a prototype.
                <br />
                Your Wave 01 invite is officially cooking.
              </p>

              <button
                type="button"
                onClick={() => setWaitlistSuccessOpen(false)}
                className="mt-7 h-[42px] px-8 rounded-full bg-white hover:bg-white/90 text-[#0A0A0B] text-[13.5px] font-semibold tracking-[-0.01em] transition-transform active:scale-95"
              >
                Back to Dashboard
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export default App
