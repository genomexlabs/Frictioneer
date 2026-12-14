import React, { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronLeft,
  ChevronDown,
  Check,
  Minus,
  Square,
  X,
  ArrowRight
} from 'lucide-react'
import appLogo from '../assets/logo.png'
import { AuthUserInfo } from '../store/useStudioStore'
import { saveUserOnboardingToFirestore, UserOnboardingProfile } from '../lib/firebase'

interface PostLoginOnboardingProps {
  user: AuthUserInfo
  onComplete: () => void
}

interface CustomDropdownProps {
  label: string
  value: string
  placeholder: string
  options: string[]
  onChange: (val: string) => void
}

const CustomDropdown: React.FC<CustomDropdownProps> = ({
  label,
  value,
  placeholder,
  options,
  onChange
}) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  return (
    <div ref={containerRef} className="space-y-2 relative">
      <label className="block text-[13px] font-medium text-[#E4E4EA]">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full h-[42px] px-3.5 rounded-[9px] bg-[#1C1C20] border text-left flex items-center justify-between transition-colors ${
          open ? 'border-white/40' : 'border-white/[0.1] hover:border-white/[0.22]'
        }`}
      >
        <span className={`text-[13.5px] ${value ? 'text-white' : 'text-[#6C6C78]'}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#8A8A96] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.99 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-[10px] bg-[#1A1A1E] border border-white/[0.12] shadow-[0_18px_40px_rgba(0,0,0,0.65)] py-1.5 max-h-[220px] overflow-y-auto"
          >
            {options.map((opt) => {
              const selected = value === opt
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt)
                    setOpen(false)
                  }}
                  className={`w-full px-3.5 py-2 text-left text-[13px] flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-white/[0.08] text-white font-medium'
                      : 'text-[#B8B8C4] hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <span>{opt}</span>
                  {selected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                </button>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const ROLE_OPTIONS = [
  'Founder / Co-founder',
  'Student',
  'Game Developer / Engineer',
  'Freelancer',
  'Indie Studio',
  'Technical Artist / Designer',
  'Hobbyist / Creator'
]

const FOCUS_PILLS = [
  '3D Action / Open World',
  'Physics & Destruction',
  'Vehicles & Racing',
  'Multiplayer / Co-op',
  'Simulation & Sandbox',
  'Mobile / Casual',
  'VR / XR',
  'AI / Procedural Worlds'
]

const TEAM_SIZES = ['Just me (Solo)', '2-5 people', '6-15 people', '16-50 people', '50+ people']

const ENGINE_OPTIONS = [
  'Unity 6 (URP / HDRP)',
  'Unreal Engine 5',
  'Godot 4',
  'Three.js / WebGL',
  'Custom Engine',
  'Just exploring'
]

const REFERRAL_PILLS = [
  'Search Engine',
  'ChatGPT / AI',
  'Community Posts',
  'YouTube / Video',
  'X / Twitter',
  'Ads',
  'Friend / Colleague',
  'Other'
]

export const PostLoginOnboarding: React.FC<PostLoginOnboardingProps> = ({ user, onComplete }) => {
  const [step, setStep] = useState(0) // 0..4 (5 screens)
  const [saving, setSaving] = useState(false)

  // Step 1: Identity
  const [fullName, setFullName] = useState(user.displayName?.trim() || '')
  const [phone, setPhone] = useState('')

  // Step 2: Role, focus pills & team size
  const [role, setRole] = useState('')
  const [focusAreas, setFocusAreas] = useState<string[]>([])
  const [teamIdx, setTeamIdx] = useState(0)

  // Step 3: Company / College & Engine
  const [organization, setOrganization] = useState('')
  const [primaryEngine, setPrimaryEngine] = useState('Unity 6 (URP / HDRP)')

  // Step 4: Referral (skippable)
  const [referralSource, setReferralSource] = useState('')
  const [referralOther, setReferralOther] = useState('')

  const totalSteps = 5

  const toggleFocus = (item: string) => {
    setFocusAreas((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    )
  }

  const canContinue = () => {
    if (step === 0) return fullName.trim().length > 0
    if (step === 1) return role.trim().length > 0
    return true
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || saving) return
      // Don't hijack Enter when clicking a non-input button directly
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'BUTTON') return
      if (!canContinue()) return

      e.preventDefault()
      if (step < totalSteps - 1) {
        setStep((s) => Math.min(totalSteps - 1, s + 1))
      } else {
        void finishOnboarding(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [step, fullName, role, phone, focusAreas, teamIdx, organization, primaryEngine, referralSource, referralOther, saving])

  const finishOnboarding = async (skippedReferral = false) => {
    setSaving(true)
    const profile: UserOnboardingProfile = {
      fullName: fullName.trim() || user.displayName || 'Builder',
      phone: phone.trim() || undefined,
      role: role || 'Game Developer / Engineer',
      focusAreas,
      teamSize: TEAM_SIZES[teamIdx] || TEAM_SIZES[0],
      organization: organization.trim() || undefined,
      primaryEngine,
      referralSource: skippedReferral ? undefined : referralSource || undefined,
      referralOther:
        !skippedReferral && referralSource === 'Other' && referralOther.trim()
          ? referralOther.trim()
          : undefined,
      completedAtMs: Date.now()
    }

    try {
      await saveUserOnboardingToFirestore(user.uid, profile)
    } catch (err) {
      console.warn('[Onboarding] Firestore save failed (cached locally):', err)
    }

    localStorage.setItem(`frictioneer_profile_onboarded_${user.uid}`, JSON.stringify(profile))
    setSaving(false)
    onComplete()
  }

  return (
    <div className="fixed inset-0 z-[100] bg-[#141416] text-[#F2F2F5] flex flex-col select-none overflow-hidden">
      {/* Frameless Top Window Controls */}
      <div className="h-[40px] flex items-center justify-end px-3 app-drag shrink-0">
        <div className="flex items-center gap-0.5 app-no-drag">
          <button
            onClick={() => window.Frictioneer?.window.minimize()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.Frictioneer?.window.maximize()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.Frictioneer?.window.close()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/60 hover:text-white hover:bg-[#E5484D] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Centered Minimal Onboarding Card */}
      <div className="flex-1 flex items-center justify-center px-6 pb-10">
        <div className="w-full max-w-[540px]">
          {/* Brand Logo + Minimal Progress Dots */}
          <div className="flex items-center justify-between mb-8">
            <img
              src={appLogo}
              alt="Frictioneer"
              className="w-9 h-9 rounded-[8px] object-contain opacity-90"
            />
            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalSteps }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-[3px] rounded-full transition-all duration-300 ${
                    idx === step
                      ? 'w-6 bg-white'
                      : idx < step
                      ? 'w-3 bg-white/45'
                      : 'w-3 bg-white/[0.12]'
                  }`}
                />
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {/* STEP 1: Name (prefilled from Google/GitHub) + Optional Phone */}
            {step === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                    Let&apos;s set up your Frictioneer profile
                  </h1>
                  <p className="text-[13.5px] text-[#7E7E8A] mt-1.5">
                    {user.displayName
                      ? 'We pulled your name from your sign-in account. Feel free to adjust it.'
                      : 'Tell us what to call you inside the studio.'}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-[13px] font-medium text-[#E4E4EA]">
                      Your name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      autoFocus
                      className="w-full h-[42px] px-3.5 rounded-[9px] bg-[#1C1C20] border border-white/[0.1] focus:border-white/40 text-[13.5px] text-white placeholder:text-[#656572] outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13px] font-medium text-[#E4E4EA]">
                        Phone number
                      </label>
                      <span className="text-[11.5px] text-[#6E6E7A]">Optional</span>
                    </div>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 000-0000"
                      className="w-full h-[42px] px-3.5 rounded-[9px] bg-[#1C1C20] border border-white/[0.1] focus:border-white/40 text-[13.5px] text-white placeholder:text-[#656572] outline-none transition-colors"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 2: Role Custom Dropdown + Focus Pill Grid + Team Size Slider */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                    What best describes your role?
                  </h1>
                  <p className="text-[13.5px] text-[#7E7E8A] mt-1.5">
                    We tailor Frictioneer&apos;s physics defaults and agent workflow to how you build.
                  </p>
                </div>

                <CustomDropdown
                  label="Your role"
                  value={role}
                  placeholder="Select your role"
                  options={ROLE_OPTIONS}
                  onChange={setRole}
                />

                <div className="space-y-2.5">
                  <label className="block text-[13px] font-medium text-[#E4E4EA]">
                    What are you building?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {FOCUS_PILLS.map((pill) => {
                      const active = focusAreas.includes(pill)
                      return (
                        <button
                          key={pill}
                          type="button"
                          onClick={() => toggleFocus(pill)}
                          className={`px-3.5 py-2 rounded-[8px] text-[12.5px] font-medium border transition-all ${
                            active
                              ? 'bg-[#222228] border-white text-white'
                              : 'bg-[#1C1C20] border-white/[0.08] text-[#9A9AA6] hover:border-white/[0.22] hover:text-[#E2E2EA]'
                          }`}
                        >
                          {pill}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <label className="block text-[13px] font-medium text-[#E4E4EA]">
                    How large is your team?
                  </label>
                  <div className="text-[17px] font-semibold text-white">
                    {TEAM_SIZES[teamIdx]}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={TEAM_SIZES.length - 1}
                    step={1}
                    value={teamIdx}
                    onChange={(e) => setTeamIdx(Number(e.target.value))}
                    className="w-full max-w-[260px] accent-white cursor-pointer h-1.5 bg-[#2A2A30] rounded-lg"
                  />
                </div>
              </motion.div>
            )}

            {/* STEP 3: Company / College + Primary Engine Custom Dropdown */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                    Can you tell us about your studio or college?
                  </h1>
                  <p className="text-[13.5px] text-[#7E7E8A] mt-1.5">
                    Whether you&apos;re a solo student, indie team, or AAA studio — you&apos;re in good company.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13px] font-medium text-[#E4E4EA]">
                        Company, Studio, or College / University
                      </label>
                      <span className="text-[11.5px] text-[#6E6E7A]">Optional</span>
                    </div>
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="e.g. MIT, Independent Studio, Ubisoft..."
                      autoFocus
                      className="w-full h-[42px] px-3.5 rounded-[9px] bg-[#1C1C20] border border-white/[0.1] focus:border-white/40 text-[13.5px] text-white placeholder:text-[#656572] outline-none transition-colors"
                    />
                  </div>

                  <CustomDropdown
                    label="Primary game engine"
                    value={primaryEngine}
                    placeholder="Choose your engine"
                    options={ENGINE_OPTIONS}
                    onChange={setPrimaryEngine}
                  />
                </div>
              </motion.div>
            )}

            {/* STEP 4: Where did you hear about Frictioneer? (With Skip option) */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                    Where did you hear about Frictioneer?
                  </h1>
                  <p className="text-[13.5px] text-[#7E7E8A] mt-1.5">
                    Helps us know where game builders are finding us. You can skip this anytime.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {REFERRAL_PILLS.map((src) => {
                    const active = referralSource === src
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setReferralSource(active ? '' : src)}
                        className={`px-3.5 py-2 rounded-[8px] text-[12.5px] font-medium border transition-all ${
                          active
                            ? 'bg-[#222228] border-white text-white'
                            : 'bg-[#1C1C20] border-white/[0.08] text-[#9A9AA6] hover:border-white/[0.22] hover:text-[#E2E2EA]'
                        }`}
                      >
                        {src}
                      </button>
                    )
                  })}
                </div>

                {referralSource === 'Other' && (
                  <input
                    type="text"
                    value={referralOther}
                    onChange={(e) => setReferralOther(e.target.value)}
                    placeholder="Tell us where you found Frictioneer..."
                    autoFocus
                    className="w-full h-[40px] px-3.5 rounded-[9px] bg-[#1C1C20] border border-white/[0.1] focus:border-white/40 text-[13px] text-white placeholder:text-[#656572] outline-none transition-colors"
                  />
                )}
              </motion.div>
            )}

            {/* STEP 5: Ready — Unlimited Usage Unlocked */}
            {step === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-white">
                    Welcome aboard, {fullName.trim().split(' ')[0] || 'Builder'}.
                  </h1>
                  <p className="text-[13.5px] text-[#848490] mt-2 leading-relaxed">
                    Your workspace is ready for <span className="text-white">{primaryEngine}</span>.
                  </p>
                </div>

                <div className="rounded-[10px] bg-[#1A1A1E] border border-white/[0.08] p-4 space-y-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7E7E8A]">Role</span>
                    <span className="text-[#ECECF2] font-medium">{role || 'Game Developer'}</span>
                  </div>
                  {organization.trim() && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#7E7E8A]">Studio / College</span>
                      <span className="text-[#ECECF2] font-medium">{organization.trim()}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[#7E7E8A]">Plan</span>
                    <span className="text-[#5EEAD4] font-medium">Early Access · Unlimited</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer Navigation Buttons (exact reference style) */}
          <div className="mt-10 flex items-center justify-between">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="h-[38px] px-4 rounded-[8px] bg-[#1F1F24] hover:bg-[#28282F] border border-white/[0.07] text-[13px] font-medium text-[#B8B8C4] hover:text-white flex items-center gap-1.5 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Go back</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              {step === 3 && (
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="h-[38px] px-4 rounded-[8px] bg-transparent hover:bg-white/[0.06] text-[13px] font-medium text-[#8A8A96] hover:text-white transition-colors"
                >
                  Skip
                </button>
              )}

              {step < totalSteps - 1 ? (
                <button
                  type="button"
                  disabled={!canContinue()}
                  onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                  className="h-[38px] px-5 rounded-[8px] bg-[#28282E] hover:bg-[#34343C] disabled:opacity-40 disabled:cursor-not-allowed border border-white/[0.1] text-[13px] font-medium text-white transition-colors"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => finishOnboarding(false)}
                  className="h-[38px] px-5 rounded-[8px] text-[13px] font-medium text-white flex items-center gap-2 transition-all active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <span>{saving ? 'Entering...' : 'Enter Frictioneer'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
