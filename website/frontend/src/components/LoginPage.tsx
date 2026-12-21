import React, { useEffect, useState } from 'react'
import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged
} from 'firebase/auth'
import { ArrowLeft, Github } from 'lucide-react'

const firebaseConfig = {
  apiKey: 'AIzaSyAv834fADkP-kqIA5EpJ-Y940bpM8hAQtw',
  authDomain: 'traceguard-ea3cb.firebaseapp.com',
  projectId: 'traceguard-ea3cb',
  storageBucket: 'traceguard-ea3cb.firebasestorage.app',
  messagingSenderId: '1007386353965',
  appId: '1:1007386353965:web:00b0e0acd6838583a873a4'
}

const fbApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)
const auth = getAuth(fbApp)

function formatFirebaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (raw.includes('auth/popup-closed-by-user')) return 'Sign-in popup was closed before completing.'
  if (raw.includes('auth/cancelled-popup-request')) return 'Sign-in request was cancelled.'
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password'))
    return 'Invalid email or password.'
  if (raw.includes('auth/user-not-found')) return 'No account found with this email. Switch to Sign up.'
  if (raw.includes('auth/email-already-in-use')) return 'This email is already registered. Switch to Sign in.'
  if (raw.includes('auth/weak-password')) return 'Password must be at least 6 characters.'
  return raw.replace(/^Firebase:\s*/i, '')
}

export const LoginPage: React.FC = () => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const params = new URLSearchParams(window.location.search)
  const nextRaw = params.get('next') || '/pricing'
  const nextUrl = nextRaw.startsWith('/') ? nextRaw : '/pricing'

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (u) {
        window.location.href = nextUrl
      }
    })
  }, [nextUrl])

  const handleOAuth = async (provider: 'google' | 'github') => {
    setErrorMsg(null)
    setBusy(true)
    try {
      const p = provider === 'google' ? new GoogleAuthProvider() : new GithubAuthProvider()
      await signInWithPopup(auth, p)
      window.location.href = nextUrl
    } catch (err) {
      setBusy(false)
      setErrorMsg(formatFirebaseError(err))
    }
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email and password.')
      return
    }
    setErrorMsg(null)
    setBusy(true)
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      } else {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
      }
      window.location.href = nextUrl
    } catch (err) {
      setBusy(false)
      setErrorMsg(formatFirebaseError(err))
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#0A0A0B] flex overflow-hidden select-none relative">
      {/* Back button */}
      <a
        href={nextUrl.split('?')[0] || '/'}
        className="fixed top-5 left-5 z-40 w-8 h-8 rounded-md flex items-center justify-center text-[#8E8E9B] hover:text-white hover:bg-white/[0.08] transition-colors"
        title="Back"
      >
        <ArrowLeft className="w-4 h-4" />
      </a>

      {/* Left Pane — Ditto same as Desktop App OnboardingFlow */}
      <div className="w-full lg:w-[51%] min-h-screen flex flex-col items-center justify-center px-8 relative z-20">
        {busy ? (
          <div className="w-full max-w-[300px] flex flex-col items-center text-center space-y-4">
            <img
              src="/logo.png"
              alt="Frictioneer"
              className="w-[46px] h-[46px] rounded-[11px] object-cover shadow-lg animate-pulse"
            />
            <div className="text-[14px] font-medium text-[#E8E8EE]">Signing you in…</div>
          </div>
        ) : (
          <div className="w-full max-w-[306px] space-y-5">
            <div className="flex flex-col items-center text-center">
              <img
                src="/logo.png"
                alt="Frictioneer"
                className="w-[42px] h-[42px] rounded-[10px] object-cover shadow-lg mb-3.5"
              />
              <h1 className="text-[20px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                {authMode === 'login' ? 'Sign in to Frictioneer' : 'Create your Frictioneer account'}
              </h1>
            </div>

            {/* OAuth Buttons: Google & GitHub */}
            <div className="space-y-2">
              <button
                type="button"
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
                type="button"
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
                    type="button"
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
                    type="button"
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
        )}
      </div>

      {/* Right Pane — Exact same artwork as Desktop App */}
      <div className="hidden lg:block lg:w-[49%] relative overflow-hidden">
        <img
          src="/onboarding-bg.avif"
          alt="Frictioneer artwork"
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, #0A0A0B 0%, rgba(10,10,11,0.22) 28%, rgba(10,10,11,0) 60%)'
          }}
        />
      </div>
    </div>
  )
}
