import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Minus, Square, X, Github } from 'lucide-react'
import appLogo from '../assets/logo.png'
import onboardingBg from '../assets/onboarding-bg.avif'
import {
  signInWithGoogle,
  signInWithGithub,
  signInWithOAuthCredential,
  signInWithEmail,
  signUpWithEmail
} from '../lib/firebase'
import { useStudioStore } from '../store/useStudioStore'

interface OnboardingFlowProps {
  onComplete: () => void
}

function formatFirebaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (raw.includes('auth/popup-closed-by-user')) return 'Sign-in popup was closed before completing.'
  if (raw.includes('auth/cancelled-popup-request')) return 'Sign-in request was cancelled.'
  if (raw.includes('auth/unauthorized-domain'))
    return 'Add localhost to Firebase Console -> Authentication -> Settings -> Authorized domains.'
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password'))
    return 'Invalid email or password.'
  if (raw.includes('auth/user-not-found')) return 'No account found with this email. Switch to Sign up.'
  if (raw.includes('auth/email-already-in-use')) return 'This email is already registered. Switch to Sign in.'
  if (raw.includes('auth/weak-password')) return 'Password must be at least 6 characters.'
  if (raw.includes('auth/operation-not-allowed'))
    return 'Enable this sign-in provider in Firebase Console -> Authentication -> Sign-in method.'
  return raw.replace(/^Firebase:\s*/i, '')
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const { setAuthUser } = useStudioStore()
  const [step, setStep] = useState<'welcome' | 'signin' | 'signing-in'>('welcome')
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const isSplit = step !== 'welcome'

  const handleOAuth = async (provider: 'google' | 'github') => {
    setErrorMsg(null)
    setStep('signing-in')
    try {
      if (window.Frictioneer?.auth.openBrowserLogin) {
        const user = await window.Frictioneer.auth.openBrowserLogin(provider)
        // Hydrate Electron's real Firebase Auth session so Firestore & Render backend tokens work seamlessly
        await signInWithOAuthCredential(provider, user.oauthIdToken, user.oauthAccessToken).catch(
          () => {}
        )
        const profile = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL
        }
        setAuthUser(profile)
        localStorage.setItem('Frictioneer_auth_user', JSON.stringify(profile))
        localStorage.setItem('Frictioneer_onboarded', '1')
        onComplete()
        return
      }
      if (provider === 'google') {
        await signInWithGoogle()
      } else {
        await signInWithGithub()
      }
      localStorage.setItem('Frictioneer_onboarded', '1')
      onComplete()
    } catch (err) {
      setStep('signin')
      setErrorMsg(formatFirebaseError(err))
    }
  }

  const handleEmailAuth = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email and password.')
      return
    }
    setErrorMsg(null)
    setStep('signing-in')
    try {
      if (authMode === 'login') {
        await signInWithEmail(email.trim(), password)
      } else {
        await signUpWithEmail(email.trim(), password)
      }
      localStorage.setItem('Frictioneer_onboarded', '1')
      onComplete()
    } catch (err) {
      setStep('signin')
      setErrorMsg(formatFirebaseError(err))
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-[#0A0A0B] overflow-hidden select-none">
      {/* Frameless Top Window Controls */}
      <div className="fixed top-0 left-0 right-0 h-[40px] z-40 flex items-center justify-between px-3 app-drag">
        <div className="app-no-drag">
          {isSplit && (
            <button
              onClick={() => {
                setErrorMsg(null)
                setStep('welcome')
              }}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[#8E8E9B] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-0.5 app-no-drag">
          <button
            onClick={() => window.Frictioneer?.window.minimize()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.Frictioneer?.window.maximize()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.1] transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.Frictioneer?.window.close()}
            className="w-9 h-8 rounded flex items-center justify-center text-white/70 hover:text-white hover:bg-[#E5484D] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Blurred F1 Background Image — animates cleanly to right panel on Sign In */}
      <motion.div
        initial={false}
        animate={
          isSplit
            ? {
                left: '51%',
                top: 10,
                right: 10,
                bottom: 10,
                borderRadius: 12
              }
            : {
                left: '0%',
                top: 0,
                right: 0,
                bottom: 0,
                borderRadius: 0
              }
        }
        transition={{ type: 'spring', stiffness: 170, damping: 24, mass: 0.9 }}
        className="fixed z-10 overflow-hidden border border-white/[0.08] bg-[#07080A]"
      >
        <img
          src={onboardingBg}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-[6px] scale-105 brightness-[0.78] select-none pointer-events-none"
        />

        {/* Subtle Dark Gradient Overlay for Crisp Readability */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(10,10,12,0.45) 0%, rgba(10,10,12,0.28) 45%, rgba(10,10,12,0.62) 100%)'
          }}
        />

        {/* Center Dark Radial Vignette (Welcome screen only) */}
        <motion.div
          animate={{ opacity: isSplit ? 0 : 1 }}
          transition={{ duration: 0.35 }}
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(10,10,11,0.78) 0%, rgba(10,10,11,0.45) 32%, rgba(10,10,11,0) 64%)'
          }}
        />
      </motion.div>

      {/* Step 1: Full-Screen Welcome Overlay */}
      <AnimatePresence>
        {step === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-20 flex flex-col items-center justify-center px-6 text-center"
          >
            <img
              src={appLogo}
              alt="Frictioneer"
              className="w-[52px] h-[52px] rounded-[12px] object-cover shadow-2xl mb-5"
            />
            <h1 className="text-[25px] font-medium text-[#F6F6F8] tracking-[-0.03em] leading-[1.22] max-w-[300px]">
              Build 3D worlds with real physics
            </h1>
            <button
              onClick={() => {
                setAuthMode('login')
                setStep('signin')
              }}
              className="mt-6 w-[274px] h-[38px] rounded-[8px] bg-[#F2F2F5] hover:bg-white text-[#0A0A0B] text-[13px] font-medium transition-colors shadow-lg"
            >
              Sign in
            </button>
            <div className="mt-3 text-[12px] text-white/55">
              New to Frictioneer?{' '}
              <button
                onClick={() => {
                  setAuthMode('signup')
                  setStep('signin')
                }}
                className="text-white font-medium hover:underline"
              >
                Create an account
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step 2 & 3: Left-Pane Firebase Auth (Google, GitHub, Email ONLY) */}
      <AnimatePresence mode="wait">
        {step === 'signin' && (
          <motion.div
            key="signin"
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.25, delay: 0.08 }}
            className="fixed left-0 top-0 bottom-0 w-[51%] z-20 flex flex-col items-center justify-center px-8"
          >
            <div className="w-full max-w-[306px] space-y-5">
              <div className="flex flex-col items-center text-center">
                <img
                  src={appLogo}
                  alt="Frictioneer"
                  className="w-[42px] h-[42px] rounded-[10px] object-cover shadow-lg mb-3.5"
                />
                <h2 className="text-[20px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  {authMode === 'login' ? 'Sign in to Frictioneer' : 'Create your Frictioneer account'}
                </h2>
              </div>

              {/* OAuth Buttons: Google & GitHub ONLY */}
              <div className="space-y-2">
                <button
                  onClick={() => handleOAuth('google')}
                  className="w-full h-[38px] rounded-[8px] bg-[#16171A] hover:bg-[#1E2025] border border-white/[0.09] text-[12.5px] font-medium text-[#ECECF0] flex items-center justify-center gap-2.5 transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.55-5.15 3.55-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <button
                  onClick={() => handleOAuth('github')}
                  className="w-full h-[38px] rounded-[8px] bg-[#16171A] hover:bg-[#1E2025] border border-white/[0.09] text-[12.5px] font-medium text-[#ECECF0] flex items-center justify-center gap-2.5 transition-colors"
                >
                  <Github className="w-4 h-4 text-[#E4E4EC]" />
                  <span>Continue with GitHub</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#5C5C68]">
                <div className="flex-1 h-[1px] bg-white/[0.07]" />
                <span>or</span>
                <div className="flex-1 h-[1px] bg-white/[0.07]" />
              </div>

              {/* Email + Password Form */}
              <form onSubmit={handleEmailAuth} className="space-y-2.5">
                <div>
                  <label className="block text-[11.5px] text-[#9A9AA8] mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.dev"
                    className="w-full h-[36px] px-3 rounded-[8px] bg-[#141518] border border-white/[0.09] text-[12.5px] text-[#EDEDEF] placeholder:text-[#555562] outline-none focus:border-white/[0.2]"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] text-[#9A9AA8] mb-1">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-[36px] px-3 rounded-[8px] bg-[#141518] border border-white/[0.09] text-[12.5px] text-[#EDEDEF] placeholder:text-[#555562] outline-none focus:border-white/[0.2]"
                  />
                </div>

                {errorMsg && (
                  <p className="text-[12px] text-[#EF4444] leading-snug pt-0.5">{errorMsg}</p>
                )}

                <div className="pt-2.5">
                  <button
                    type="submit"
                    className="w-full h-[38px] rounded-[8px] bg-[#F2F2F5] hover:bg-white text-[#0A0A0B] text-[13px] font-semibold transition-colors shadow-sm"
                  >
                    {authMode === 'login' ? 'Continue' : 'Create account'}
                  </button>
                </div>
              </form>

              <div className="text-center text-[11.5px] text-[#747482]">
                {authMode === 'login' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      onClick={() => {
                        setErrorMsg(null)
                        setAuthMode('signup')
                      }}
                      className="text-[#E8E8EE] font-medium hover:underline"
                    >
                      Sign up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      onClick={() => {
                        setErrorMsg(null)
                        setAuthMode('login')
                      }}
                      className="text-[#E8E8EE] font-medium hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {step === 'signing-in' && (
          <motion.div
            key="signing-in"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed left-0 top-0 bottom-0 w-[51%] z-20 flex flex-col items-center justify-center px-8"
          >
            <div className="w-full max-w-[300px] flex flex-col items-center text-center">
              <img
                src={appLogo}
                alt="Frictioneer"
                className="w-[42px] h-[42px] rounded-[10px] object-cover shadow-lg mb-4"
              />
              <h2 className="text-[19px] font-semibold text-[#F4F4F7]">Signing you in</h2>
              <div className="mt-2 inline-flex items-center gap-2 text-[12px] text-[#848490]">
                <span className="grid grid-cols-3 gap-[2px] w-[10px] h-[10px]">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <span
                      key={i}
                      className="w-[2px] h-[2px] rounded-[0.5px] bg-[#9A9AA8] animate-pulse"
                      style={{ animationDelay: `${(i % 4) * 120}ms` }}
                    />
                  ))}
                </span>
                <span>Complete sign-in in your browser</span>
              </div>

              <button
                onClick={() => {
                  window.Frictioneer?.auth.cancelBrowserLogin()
                  setStep('signin')
                }}
                className="mt-5 w-full h-[34px] rounded-[8px] bg-[#18191E] hover:bg-[#22232B] border border-white/[0.08] text-[12px] font-medium text-[#DFDFE8] transition-colors"
              >
                Return to sign in
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
