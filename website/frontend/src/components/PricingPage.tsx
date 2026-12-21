import React, { useEffect, useState } from 'react'
import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User
} from 'firebase/auth'
import { doc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore'
import { Check, X, Sparkles, Tag, ArrowLeft, LogOut } from 'lucide-react'
import HalftoneWordmarkFooter from './ui/halftone-wordmark-footer'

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
const db = getFirestore(fbApp)

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || 'https://frictioneer.onrender.com').replace(/\/+$/, '')

const LOCAL_TEST_COUPONS: Record<string, { percentOff: number; label: string }> = {
  LAUNCH50: { percentOff: 50, label: '50% off launch coupon' },
  FOUNDER20: { percentOff: 20, label: '20% off founder discount' },
  FRICT100: { percentOff: 100, label: '100% off first month' }
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void }
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true)
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.async = true
    s.onload = () => resolve(true)
    s.onerror = () => resolve(false)
    document.body.appendChild(s)
  })
}

export const PricingPage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSignUp, setIsSignUp] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)

  // Checkout state
  const [startTrial, setStartTrial] = useState(true)
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string
    percentOff: number
    label: string
  } | null>(null)
  const [couponMsg, setCouponMsg] = useState<string | null>(null)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [expandedPlans, setExpandedPlans] = useState<{ free: boolean; pro: boolean; teams: boolean }>({
    free: false,
    pro: false,
    teams: false
  })
  const togglePlanExpand = (key: 'free' | 'pro' | 'teams') =>
    setExpandedPlans((prev) => ({ ...prev, [key]: !prev[key] }))

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (u && authModalOpen) {
        setAuthModalOpen(false)
        setCheckoutOpen(true)
      }
    })
  }, [authModalOpen])

  const openProCheckout = (withTrial = true) => {
    setStartTrial(withTrial)
    setCheckoutSuccess(null)
    setCheckoutError(null)
    if (!user) {
      setAuthModalOpen(true)
    } else {
      setCheckoutOpen(true)
    }
  }

  const handleOAuth = async (kind: 'google' | 'github') => {
    setAuthBusy(true)
    setAuthError(null)
    try {
      const provider = kind === 'google' ? new GoogleAuthProvider() : new GithubAuthProvider()
      await signInWithPopup(auth, provider)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthBusy(true)
    setAuthError(null)
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase()
    if (!code) return
    setCouponMsg(null)
    try {
      const res = await fetch(`${BACKEND_URL}/api/v1/billing/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      })
      if (res.ok) {
        const d = await res.json()
        setAppliedCoupon({ code: d.code, percentOff: d.percentOff, label: d.label })
        setCouponMsg(`Applied ${d.code} — ${d.label}`)
        return
      }
    } catch {
      // fall back to built-in test coupons if backend offline
    }
    const local = LOCAL_TEST_COUPONS[code]
    if (local) {
      setAppliedCoupon({ code, ...local })
      setCouponMsg(`Applied ${code} — ${local.label}`)
    } else {
      setAppliedCoupon(null)
      setCouponMsg(`Coupon "${code}" is invalid or expired.`)
    }
  }

  const discountPct = appliedCoupon?.percentOff || 0
  const finalUsd = Number((10 * (1 - discountPct / 100)).toFixed(2))
  const finalInr = Math.round(849 * (1 - discountPct / 100))

  const handleCompletePurchase = async () => {
    if (!user || checkoutBusy) return
    setCheckoutBusy(true)
    setCheckoutError(null)
    setCheckoutSuccess(null)
    try {
      const idToken = await user.getIdToken()
      const orderRes = await fetch(`${BACKEND_URL}/api/v1/billing/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          startTrial,
          couponCode: appliedCoupon?.code || undefined
        })
      })
      const orderData = await orderRes.json()

      if (!orderRes.ok) {
        throw new Error(orderData?.error || 'Could not start checkout.')
      }

      if (orderData.bypassedCheckout) {
        await setDoc(
          doc(db, 'users', user.uid, 'billing', 'plan'),
          {
            plan: 'pro',
            status: startTrial ? 'trialing' : 'active',
            trialEndsAtMs: orderData.trialEndsAtMs || null,
            currentPeriodEndMs: orderData.currentPeriodEndMs,
            cancelAtPeriodEnd: false,
            couponCode: appliedCoupon?.code || null,
            monthlyTokenCap: 5_000_000,
            updatedAtMs: Date.now(),
            updatedAt: serverTimestamp()
          },
          { merge: true }
        )
        setCheckoutSuccess(
          startTrial
            ? 'Your 7-day Pro free trial is active! Open Frictioneer IDE — your badge updates to Pro instantly.'
            : 'Coupon applied! Pro is now active on your account.'
        )
        return
      }

      const loaded = await loadRazorpayScript()
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout script.')
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Frictioneer by Genome Labs',
        description: appliedCoupon
          ? `Pro Plan ($10/mo · ${appliedCoupon.code} applied)`
          : 'Pro Plan ($10/month)',
        order_id: orderData.orderId,
        prefill: { email: user.email || '', name: user.displayName || '' },
        theme: { color: '#2B948B' },
        handler: async (resp: Record<string, string>) => {
          try {
            const vRes = await fetch(`${BACKEND_URL}/api/v1/billing/verify-payment`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`
              },
              body: JSON.stringify(resp)
            })
            const vData = await vRes.json()
            if (!vRes.ok || !vData.ok) {
              setCheckoutError(vData?.error || 'Payment verification failed.')
              return
            }
            setCheckoutSuccess(
              'Payment verified! Pro is now active on your account and synced to Frictioneer IDE.'
            )
          } catch (err) {
            setCheckoutError(err instanceof Error ? err.message : 'Verification error.')
          }
        }
      })
      rzp.open()
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.')
    } finally {
      setCheckoutBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-[#ececef] flex flex-col">
      {/* Navbar matching landing page */}
      <header className="sticky top-0 z-40 h-[62px] border-b border-white/[0.07] bg-[#0a0a0b]/85 backdrop-blur-md">
        <div className="max-w-[1180px] mx-auto h-full px-5 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5 text-white font-semibold tracking-tight">
            <img src="/logo.png" alt="Frictioneer" className="w-6 h-6 rounded-[6px]" />
            <span>Frictioneer</span>
          </a>

          <div className="flex items-center gap-3">
            <a
              href="/"
              className="text-[12.5px] text-[#9A9AA8] hover:text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to home</span>
            </a>
            {user ? (
              <div className="flex items-center gap-2 pl-3 border-l border-white/[0.1]">
                <span className="text-[12px] text-[#C8CAD2] hidden sm:inline truncate max-w-[150px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="h-[30px] px-2.5 rounded-full border border-white/[0.12] hover:bg-white/[0.06] text-[11.5px] text-[#C8CAD2] inline-flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-[32px] px-4 rounded-full bg-white text-[#0a0a0b] text-[12px] font-semibold hover:bg-[#e5e5eb] transition-colors"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1180px] w-full mx-auto px-5 py-16 md:py-24 space-y-16">
        {/* Punchy Hero + Strikethrough Cards */}
        <section className="text-center max-w-[960px] mx-auto space-y-8">
          <h1 className="text-[40px] sm:text-[56px] font-semibold tracking-[-0.03em] leading-[1.05] text-white">
            Ship 3D games.
            <br />
            <span className="font-poster text-[#5EEAD4]">Not API bills.</span>
          </h1>

          {/* Catchy red strikethrough lines in sleek cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left pt-2">
            <div className="rounded-[14px] bg-[#131314] border border-white/[0.08] p-5 space-y-1.5">
              <div className="text-[13.5px] line-through decoration-[#EF4444] decoration-2 text-[#7E808E]">
                Frontier model &ldquo;extra markup&rdquo; fee
              </div>
              <div className="text-[16px] text-white font-semibold">We&apos;re not those guys.</div>
            </div>
            <div className="rounded-[14px] bg-[#131314] border border-white/[0.08] p-5 space-y-1.5">
              <div className="text-[13.5px] line-through decoration-[#EF4444] decoration-2 text-[#7E808E]">
                Surprise 1M-token invoice overnight
              </div>
              <div className="text-[16px] text-[#5EEAD4] font-semibold">Seriously?</div>
            </div>
            <div className="rounded-[14px] bg-[#131314] border border-white/[0.08] p-5 space-y-1.5">
              <div className="text-[13.5px] line-through decoration-[#EF4444] decoration-2 text-[#7E808E]">
                Painful cancellation mazes
              </div>
              <div className="text-[16px] text-white font-semibold">
                Cancel anytime. Keep Pro till month-end.
              </div>
            </div>
          </div>
        </section>

        {/* 3 Pricing Tiers */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* FREE */}
          {(() => {
            const items = [
              'Full Frictioneer IDE + Unity 6 Bridge',
              'Unlimited BYOK (NVIDIA, Groq, Cloudflare, Gemini, Cohere, OpenRouter)',
              'Built-in Sculta 3D WASM modeling engine',
              'Aider + Cline + Cursor Context Harness',
              '1M monthly hosted free-model tokens',
              'Live viewport preview & C# verifier'
            ]
            const shown = expandedPlans.free ? items : items.slice(0, 3)
            return (
              <div className="rounded-[18px] bg-[#131314] border border-white/[0.09] p-7 flex flex-col justify-between gap-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-mono uppercase tracking-wider text-[#9A9AA8]">
                      Free
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-white/[0.06] text-[#C8CAD2]">
                      Auto-allotted
                    </span>
                  </div>
                  <div>
                    <div className="text-[42px] font-semibold text-white tracking-tight">$0</div>
                    <p className="text-[13px] text-[#8A8A96] mt-1">
                      Generous access forever. Zero credit card required.
                    </p>
                  </div>
                  <div className="space-y-3 pt-2">
                    <ul className="space-y-3 text-[13.5px] text-[#D4D6DE]">
                      {shown.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#5EEAD4] mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => togglePlanExpand('free')}
                      className="text-[12px] font-medium text-[#9A9AA8] hover:text-white transition-colors"
                    >
                      {expandedPlans.free ? 'Show fewer features' : `Show all ${items.length} features`}
                    </button>
                  </div>
                </div>
                <a
                  href="/"
                  className="h-[42px] w-full rounded-full border border-white/[0.15] hover:bg-white/[0.06] text-white text-[13px] font-semibold flex items-center justify-center transition-colors"
                >
                  Start free in IDE
                </a>
              </div>
            )
          })()}

          {/* PRO — $10/mo + 7-day free trial */}
          {(() => {
            const items = [
              'Everything in Free, unlocked at higher limits',
              '5M monthly hosted fast-model tokens',
              'Real-time team sessions (View, Queue & Live Steer)',
              'Unlimited BYOK with zero markup fees',
              'Priority multi-agent routing & prompt caching',
              'Coupon codes supported at Razorpay checkout',
              'Auto-syncs instantly to your desktop IDE badge'
            ]
            const shown = expandedPlans.pro ? items : items.slice(0, 3)
            return (
              <div className="rounded-[18px] bg-[#101c1b] border border-[#2B948B]/70 shadow-[0_0_50px_rgba(43,148,139,0.18)] p-7 flex flex-col justify-between gap-8 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#2B948B] text-[#071513] text-[10.5px] font-bold uppercase tracking-wider">
                  Most Popular · 7-Day Free Trial
                </div>
                <div className="space-y-5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-mono uppercase tracking-wider text-[#5EEAD4]">
                      Pro
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#2B948B]/20 text-[#5EEAD4]">
                      Save with coupons
                    </span>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[42px] font-semibold text-white tracking-tight">$10</span>
                      <span className="text-[14px] text-[#8E9E9C]">/ month</span>
                    </div>
                    <p className="text-[13px] text-[#9AC2BE] mt-1">
                      Try free for 7 days. Cancel anytime — keeps Pro till cycle ends.
                    </p>
                  </div>
                  <div className="space-y-3 pt-2">
                    <ul className="space-y-3 text-[13.5px] text-[#E6F4F2]">
                      {shown.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#5EEAD4] mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => togglePlanExpand('pro')}
                      className="text-[12px] font-medium text-[#5EEAD4] hover:text-white transition-colors"
                    >
                      {expandedPlans.pro ? 'Show fewer features' : `Show all ${items.length} features`}
                    </button>
                  </div>
                </div>
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => openProCheckout(true)}
                    className="h-[44px] w-full rounded-full bg-white hover:bg-[#e5e5eb] text-[#0a0a0b] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Start 7-day free trial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openProCheckout(false)}
                    className="h-[36px] w-full rounded-full text-[#5EEAD4] hover:bg-white/[0.05] text-[12px] font-medium transition-colors"
                  >
                    Or buy Pro now with a coupon
                  </button>
                </div>
              </div>
            )
          })()}

          {/* ENTERPRISE / TEAMS */}
          {(() => {
            const items = [
              'Everything in Pro for your whole studio',
              'Custom hosted token pools & dedicated rate limits',
              'Shared live collaboration workspaces & roles',
              'Custom LoRA & orchestrator fine-tuning pipeline',
              'Private VPC / zero-retention BYOK options',
              'Direct founder & engineering Slack support'
            ]
            const shown = expandedPlans.teams ? items : items.slice(0, 3)
            return (
              <div
                id="enterprise"
                className="rounded-[18px] bg-[#131314] border border-white/[0.09] p-7 flex flex-col justify-between gap-8"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-mono uppercase tracking-wider text-[#C084FC]">
                      Teams / Enterprise
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#A855F7]/15 text-[#D8B4FE]">
                      Studios
                    </span>
                  </div>
                  <div>
                    <div className="text-[42px] font-semibold text-white tracking-tight">Custom</div>
                    <p className="text-[13px] text-[#8A8A96] mt-1">
                      For game studios shipping multiplayer & AAA physics titles.
                    </p>
                  </div>
                  <div className="space-y-3 pt-2">
                    <ul className="space-y-3 text-[13.5px] text-[#D4D6DE]">
                      {shown.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#C084FC] mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => togglePlanExpand('teams')}
                      className="text-[12px] font-medium text-[#C084FC] hover:text-white transition-colors"
                    >
                      {expandedPlans.teams ? 'Show fewer features' : `Show all ${items.length} features`}
                    </button>
                  </div>
                </div>
                <a
                  href="mailto:support@frictioneer.app?subject=Frictioneer%20Enterprise%20%2F%20Teams"
                  className="h-[42px] w-full rounded-full border border-[#A855F7]/40 hover:bg-[#A855F7]/10 text-[#E9D5FF] text-[13px] font-semibold flex items-center justify-center transition-colors"
                >
                  Contact Enterprise
                </a>
              </div>
            )
          })()}
        </section>
      </main>

      <HalftoneWordmarkFooter />

      {/* Firebase Auth Modal (same project as desktop IDE) */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div
            className="w-full max-w-[420px] rounded-[16px] bg-[#131314] border border-white/[0.12] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-white">
                {isSignUp ? 'Create Frictioneer account' : 'Sign in to continue'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#9A9AA8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12.5px] text-[#8A8A96]">
              Use the same account as your Frictioneer desktop IDE so your plan syncs instantly.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => handleOAuth('google')}
                className="h-[38px] rounded-[9px] bg-white hover:bg-[#eaeaf0] text-[#0a0a0b] text-[12.5px] font-semibold transition-colors"
              >
                Google
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => handleOAuth('github')}
                className="h-[38px] rounded-[9px] border border-white/[0.14] hover:bg-white/[0.06] text-white text-[12.5px] font-semibold transition-colors"
              >
                GitHub
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3 pt-2 border-t border-white/[0.07]">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full h-[38px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] text-[13px] text-white outline-none focus:border-[#2B948B]"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full h-[38px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] text-[13px] text-white outline-none focus:border-[#2B948B]"
              />
              {authError && <p className="text-[12px] text-[#F87171]">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-[40px] rounded-full bg-[#2B948B] hover:bg-[#34a89e] text-[#071513] text-[13px] font-semibold transition-colors"
              >
                {authBusy ? 'Please wait…' : isSignUp ? 'Create account & continue' : 'Sign in & continue'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => setIsSignUp((v) => !v)}
              className="w-full text-[12px] text-[#9A9AA8] hover:text-white"
            >
              {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
            </button>
          </div>
        </div>
      )}

      {/* Razorpay Checkout Modal with Working Coupon Codes */}
      {checkoutOpen && user && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-[16px] bg-[#131314] border border-white/[0.12] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[17px] font-semibold text-white">Checkout — Frictioneer Pro</h2>
                <p className="text-[12px] text-[#8A8A96] mt-0.5">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#9A9AA8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Trial Toggle */}
            <label className="flex items-center justify-between p-3.5 rounded-[11px] bg-[#0a0a0b] border border-white/[0.1] cursor-pointer">
              <div>
                <div className="text-[13px] font-medium text-white">Include 7-day free trial</div>
                <div className="text-[11.5px] text-[#848694]">$0 due today · cancel anytime</div>
              </div>
              <input
                type="checkbox"
                checked={startTrial}
                onChange={(e) => setStartTrial(e.target.checked)}
                className="w-4 h-4 accent-[#2B948B]"
              />
            </label>

            {/* Coupon Code Input */}
            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[#C8CAD2] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#5EEAD4]" />
                <span>Coupon code</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                  placeholder="Try LAUNCH50 or FOUNDER20"
                  className="flex-1 h-[36px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] font-mono text-[12.5px] text-white uppercase outline-none focus:border-[#2B948B]"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="h-[36px] px-4 rounded-[9px] border border-white/[0.14] hover:bg-white/[0.06] text-[12px] font-semibold text-white"
                >
                  Apply
                </button>
              </div>
              {couponMsg && (
                <div
                  className={`text-[11.5px] ${
                    appliedCoupon ? 'text-[#5EEAD4]' : 'text-[#F87171]'
                  }`}
                >
                  {couponMsg}
                </div>
              )}
            </div>

            {/* Order Summary */}
            <div className="space-y-2 pt-3 border-t border-white/[0.08] text-[13px]">
              <div className="flex justify-between text-[#A4A6B2]">
                <span>Pro monthly plan</span>
                <span className="font-mono">$10.00 (₹849)</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-[#5EEAD4]">
                  <span>Coupon ({appliedCoupon.code} · {appliedCoupon.percentOff}% off)</span>
                  <span className="font-mono">-${(10 - finalUsd).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-white font-semibold text-[15px] pt-2 border-t border-white/[0.07]">
                <span>Due today</span>
                <span className="font-mono">
                  {startTrial ? '$0.00 (7-day trial)' : `$${finalUsd.toFixed(2)} (₹${finalInr})`}
                </span>
              </div>
            </div>

            {checkoutError && <p className="text-[12px] text-[#F87171]">{checkoutError}</p>}
            {checkoutSuccess && <p className="text-[12.5px] text-[#5EEAD4]">{checkoutSuccess}</p>}

            <button
              type="button"
              disabled={checkoutBusy}
              onClick={handleCompletePurchase}
              className="w-full h-[44px] rounded-full bg-white hover:bg-[#e5e5eb] text-[#0a0a0b] text-[13px] font-semibold transition-colors disabled:opacity-50"
            >
              {checkoutBusy
                ? 'Processing…'
                : startTrial
                ? 'Activate 7-day free trial'
                : finalUsd === 0
                ? 'Claim Pro ($0.00)'
                : `Pay ₹${finalInr} with Razorpay`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
