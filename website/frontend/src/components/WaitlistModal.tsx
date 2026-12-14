import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Check, Copy, Sparkles, X } from 'lucide-react'

export type WaitlistRole = 'Solo Dev' | 'Indie Studio' | 'Unity Engineer' | 'Technical Artist'
export type PhysicsTrack = 'Destruction' | 'Vehicles' | 'Fluids & Cloth' | 'Open World'

export interface WaitlistEntry {
  email: string
  role: WaitlistRole
  track: PhysicsTrack
  ticket: string
}

interface WaitlistModalProps {
  open: boolean
  onClose: () => void
  entry: WaitlistEntry | null
  email: string
  role: WaitlistRole
  track: PhysicsTrack
  error: string | null
  onEmailChange: (v: string) => void
  onRoleChange: (r: WaitlistRole) => void
  onTrackChange: (t: PhysicsTrack) => void
  onSubmit: (e: React.FormEvent) => void
  onReset: () => void
}

const ROLES: WaitlistRole[] = ['Solo Dev', 'Indie Studio', 'Unity Engineer', 'Technical Artist']
const TRACKS: PhysicsTrack[] = ['Destruction', 'Vehicles', 'Fluids & Cloth', 'Open World']

export const WaitlistModal: React.FC<WaitlistModalProps> = ({
  open,
  onClose,
  entry,
  email,
  role,
  track,
  error,
  onEmailChange,
  onRoleChange,
  onTrackChange,
  onSubmit,
  onReset
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 })
  const [copiedTicket, setCopiedTicket] = useState(false)

  const handleCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    setTilt({
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 16,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100)
    })
  }

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })

  const previewHandle = (entry?.email || email || 'you@studio.dev').split('@')[0].slice(0, 18)
  const previewRole = entry?.role || role
  const previewTrack = entry?.track || track
  const previewTicket = entry?.ticket || '#1'

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[820px] max-h-[92vh] overflow-y-auto rounded-[16px] sm:rounded-[18px] border border-white/[0.11] bg-[#0D0E10] shadow-[0_40px_120px_rgba(0,0,0,0.9)] grid grid-cols-1 md:grid-cols-12"
          >
            {/* Close Button */}
            <button
              onClick={onClose}
              aria-label="Close waitlist modal"
              className="absolute top-4 right-4 z-20 w-8 h-8 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-[#8E8E9B] hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* LEFT: LIVE 3D-TILTING WAVE 01 STUDIO PASS */}
            <div className="md:col-span-5 relative p-6 sm:p-7 flex flex-col justify-between bg-[#090A0C] border-b md:border-b-0 md:border-r border-white/[0.07] overflow-hidden">
              {/* Ambient emerald radial backdrop */}
              <div
                className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full blur-3xl opacity-30"
                style={{ background: 'radial-gradient(circle, #2B948B 0%, transparent 70%)' }}
              />

              <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#787886]">
                <span className="inline-flex items-center gap-1.5 text-[#5EEAD4]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#5EEAD4] animate-pulse" />
                  LIVE PASS PREVIEW
                </span>
                <span>WAVE 01</span>
              </div>

              {/* 3D Interactive Studio Pass Card */}
              <div className="relative z-10 my-6" style={{ perspective: '900px' }}>
                <div
                  onMouseMove={handleCardMove}
                  onMouseLeave={resetTilt}
                  style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                    transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.45s ease-out' : 'transform 0.08s linear'
                  }}
                  className="relative rounded-[14px] border border-white/[0.14] bg-gradient-to-br from-[#191B20] via-[#111216] to-[#0B0C0E] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden select-none"
                >
                  {/* Specular cursor sheen */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-60 transition-opacity"
                    style={{
                      background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(94,234,212,0.22), transparent 55%)`
                    }}
                  />

                  <div className="relative z-10 space-y-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-cond font-black italic text-[24px] leading-none tracking-[-0.02em] text-white">
                          FRICTIONEER<sup className="text-[9px] not-italic ml-0.5">®</sup>
                        </div>
                        <div className="font-mono text-[10px] text-[#7E8290] mt-1 tracking-[0.08em]">
                          PRIVATE BETA ACCESS
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-[5px] bg-[#2B948B]/20 border border-[#2B948B]/40 font-mono text-[11px] text-[#5EEAD4]">
                        {previewTicket}
                      </span>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-white/[0.08] font-mono text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E6E7B]">BUILDER</span>
                        <span className="text-white truncate max-w-[150px]">{previewHandle}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E6E7B]">ROLE</span>
                        <span className="text-[#D4D4DF]">{previewRole}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E6E7B]">PHYSICS TRACK</span>
                        <span className="text-[#5EEAD4]">{previewTrack}</span>
                      </div>
                    </div>

                    {/* Crisp Mini Barcode */}
                    <div className="pt-2 border-t border-dashed border-white/[0.12] flex items-center justify-between gap-3">
                      <div
                        className="h-[22px] flex-1 opacity-75"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(90deg, #ECECEF 0 2px, transparent 2px 4px, #ECECEF 4px 5px, transparent 5px 8px, #ECECEF 8px 11px, transparent 11px 13px)'
                        }}
                      />
                      <span className="font-mono text-[9.5px] text-[#787886]">
                        {entry ? 'ISSUED' : 'PENDING'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 text-[11.5px] text-[#6E6E7B] leading-relaxed">
                Move cursor across your pass. Desktop builds roll out in private waves with direct
                Unity 6 MCP onboarding.
              </div>
            </div>

            {/* RIGHT: STUDIO WAITLIST FORM / CONFIRMATION */}
            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
              {entry ? (
                <div className="space-y-5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#2B948B]/15 border border-[#2B948B]/40 text-[12px] font-medium text-[#5EEAD4]">
                    <Check className="w-3.5 h-3.5" />
                    <span>Wave 01 Pass Reserved</span>
                  </div>

                  <div>
                    <h3 className="text-[26px] font-semibold tracking-[-0.025em] text-white leading-tight">
                      You&apos;re in the queue, {entry.email.split('@')[0]}.
                    </h3>
                    <p className="text-[14px] text-[#9292A0] leading-relaxed mt-2">
                      We&apos;ve locked in <span className="text-white font-mono">{entry.ticket}</span>{' '}
                      for <span className="text-white">{entry.email}</span> ({entry.role} ·{' '}
                      {entry.track}). You&apos;ll receive your private installer invite when Wave
                      01 opens.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          `Frictioneer Wave 01 Pass ${entry.ticket} — ${entry.email}`
                        )
                        setCopiedTicket(true)
                        setTimeout(() => setCopiedTicket(false), 1800)
                      }}
                      className="h-[38px] px-4 rounded-[8px] bg-[#18191E] hover:bg-[#22242B] border border-white/[0.1] text-[13px] font-medium text-white inline-flex items-center gap-2 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#5EEAD4]" />
                      <span>{copiedTicket ? 'Pass ID Copied' : `Copy Pass ${entry.ticket}`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onReset}
                      className="h-[38px] px-4 rounded-[8px] text-[13px] text-[#8E8E9B] hover:text-white transition-colors"
                    >
                      Register another email
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="space-y-5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 font-cond font-extrabold text-[13px] tracking-[0.08em] text-[#5EEAD4]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>PRIVATE BETA · WAVE 01</span>
                    </div>
                    <h3 className="text-[26px] font-semibold tracking-[-0.025em] text-white mt-1 leading-tight">
                      Claim your Frictioneer studio pass
                    </h3>
                    <p className="text-[13.5px] text-[#8E8E9B] mt-1.5 leading-relaxed">
                      We aren&apos;t releasing public downloads yet. Tell us what you&apos;re
                      building and we&apos;ll reserve your Wave 01 desktop invite.
                    </p>
                  </div>

                  {/* Role Pills */}
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#787886]">
                      Your Role
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {ROLES.map((r) => (
                        <button
                          type="button"
                          key={r}
                          onClick={() => onRoleChange(r)}
                          className={`h-[34px] px-3 rounded-[8px] text-[12.5px] font-medium border text-left transition-all ${
                            role === r
                              ? 'bg-[#2B948B]/18 border-[#2B948B]/65 text-[#5EEAD4] shadow-[0_0_20px_rgba(43,148,139,0.14)]'
                              : 'bg-[#15161A] border-white/[0.08] text-[#9A9AA8] hover:text-white hover:border-white/[0.15]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Physics Track Pills */}
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#787886]">
                      First Thing You Want To Build
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TRACKS.map((t) => (
                        <button
                          type="button"
                          key={t}
                          onClick={() => onTrackChange(t)}
                          className={`h-[30px] px-3 rounded-full text-[12px] border transition-colors ${
                            track === t
                              ? 'bg-white text-[#0A0A0B] border-white font-medium'
                              : 'bg-[#15161A] border-white/[0.08] text-[#9A9AA8] hover:text-white'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Email Input */}
                  <div className="space-y-1.5">
                    <label className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#787886]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      autoFocus
                      value={email}
                      onChange={(e) => onEmailChange(e.target.value)}
                      placeholder="you@studio.dev"
                      className="waitlist-dark-input w-full h-[42px] px-3.5 rounded-[9px] bg-[#15161A] border border-white/[0.1] focus:border-[#2B948B] focus:outline-none text-[13.5px] text-white placeholder:text-[#5E5E6A] transition-colors"
                    />
                    {error && <p className="text-[12px] text-[#F87171]">{error}</p>}
                  </div>

                  <button
                    type="submit"
                    className="w-full h-[42px] rounded-[9px] bg-[#2B948B] hover:bg-[#34A89E] text-[13.5px] font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors shadow-[0_10px_30px_rgba(43,148,139,0.28)]"
                  >
                    <span>Reserve Wave 01 Pass</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
