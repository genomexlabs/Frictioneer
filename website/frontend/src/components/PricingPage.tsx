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
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import {
  ArrowRight,
  Cpu,
  Gauge,
  Headphones,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Shield,
  Sparkles,
  Tag,
  Users,
  Workflow,
  X,
  Zap,
  Box,
  GitBranch,
  Check,
  ChevronDown
} from 'lucide-react'
import HalftoneWordmarkFooter from './ui/halftone-wordmark-footer'
import CountUp from './ui/CountUp'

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

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || 'https://frictioneer.onrender.com').replace(
  /\/+$/,
  ''
)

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

const FeatureRow: React.FC<{ icon: React.ReactNode; label: string }> = ({ icon, label }) => (
  <li className="flex items-center gap-2.5 text-[13px] text-[#E4E7EE]">
    <span className="text-[#CBD5E1]/85 shrink-0">{icon}</span>
    <span>{label}</span>
  </li>
)

export const PricingPage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null)
  const [currentPlan, setCurrentPlan] = useState<'free' | 'pro' | 'teams' | null>(null)
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(false)
  const [downgrading, setDowngrading] = useState(false)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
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
  const [showAllCompare, setShowAllCompare] = useState(false)
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)

  useEffect(() => {
    const wantsCheckout = new URLSearchParams(window.location.search).get('checkout') === 'pro'
    let unsubPlan: (() => void) | undefined
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (unsubPlan) {
        unsubPlan()
        unsubPlan = undefined
      }
      if (!u) {
        setCurrentPlan(null)
        setCancelAtPeriodEnd(false)
        return
      }
      if (wantsCheckout) {
        setCheckoutOpen(true)
        window.history.replaceState({}, '', '/pricing')
      }
      unsubPlan = onSnapshot(
        doc(db, 'users', u.uid, 'billing', 'plan'),
        (snap) => {
          if (!snap.exists()) {
            setCurrentPlan('free')
            setCancelAtPeriodEnd(false)
            return
          }
          const d = snap.data() as {
            plan?: string
            cancelAtPeriodEnd?: boolean
            currentPeriodEndMs?: number | null
          }
          const expired =
            Boolean(d.cancelAtPeriodEnd) &&
            typeof d.currentPeriodEndMs === 'number' &&
            Date.now() > d.currentPeriodEndMs
          const resolved =
            expired ? 'free' : d.plan === 'pro' || d.plan === 'teams' ? d.plan : 'free'
          setCurrentPlan(resolved)
          setCancelAtPeriodEnd(!expired && Boolean(d.cancelAtPeriodEnd))
        },
        () => setCurrentPlan('free')
      )
    })
    return () => {
      unsubAuth()
      if (unsubPlan) unsubPlan()
    }
  }, [])

  const handleDowngrade = async () => {
    if (!user || downgrading) return
    setDowngrading(true)
    try {
      const idToken = await user.getIdToken()
      await fetch(`${BACKEND_URL}/api/v1/billing/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        }
      }).catch(() => {})
      await setDoc(
        doc(db, 'users', user.uid, 'billing', 'plan'),
        {
          cancelAtPeriodEnd: true,
          status: 'canceling',
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      )
      setCancelAtPeriodEnd(true)
    } finally {
      setDowngrading(false)
    }
  }

  const openProCheckout = (withTrial = true) => {
    setStartTrial(withTrial)
    setCheckoutSuccess(null)
    setCheckoutError(null)
    if (!user) {
      window.location.href = '/login?next=/pricing%3Fcheckout%3Dpro'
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
      // fall back to built-in test coupons if backend unreachable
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

  const proBaseUsd = billingCycle === 'yearly' ? 8 : 10
  const proBaseInr = billingCycle === 'yearly' ? 679 : 849
  const discountPct = appliedCoupon?.percentOff || 0
  const finalUsd = Number((proBaseUsd * (1 - discountPct / 100)).toFixed(2))
  const finalInr = Math.round(proBaseInr * (1 - discountPct / 100))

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

      const revertToFree = async (reason: string) => {
        try {
          await setDoc(
            doc(db, 'users', user.uid, 'billing', 'plan'),
            {
              plan: 'free',
              status: 'active',
              cancelAtPeriodEnd: false,
              currentPeriodEndMs: null,
              trialEndsAtMs: null,
              monthlyTokenCap: 1_000_000,
              updatedAtMs: Date.now(),
              updatedAt: serverTimestamp()
            },
            { merge: true }
          )
        } catch {
          // ignore if rules block client write
        }
        setCheckoutError(reason)
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Frictioneer by Genome Labs',
        description: appliedCoupon
          ? `Pro Plan ($${proBaseUsd}/mo · ${appliedCoupon.code} applied)`
          : `Pro Plan ($${proBaseUsd}/month)`,
        order_id: orderData.orderId,
        prefill: { email: user.email || '', name: user.displayName || '' },
        theme: { color: '#2DB4FF' },
        modal: {
          ondismiss: () => {
            revertToFree('Payment was cancelled before completion. Your subscription remains on Free.')
          }
        },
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
              await revertToFree(
                vData?.error || 'Payment verification failed — subscription cancelled and reverted to Free.'
              )
              return
            }
            setCheckoutSuccess(
              'Payment successful! Pro is now active on your account and synced to Frictioneer IDE.'
            )
          } catch (err) {
            await revertToFree(
              err instanceof Error
                ? `${err.message} — subscription cancelled.`
                : 'Verification failed — subscription cancelled.'
            )
          }
        }
      }) as {
        open: () => void
        on?: (event: string, cb: (res: { error?: { description?: string } }) => void) => void
      }
      rzp.on?.('payment.failed', (failure) => {
        const desc = failure?.error?.description || 'Payment failed.'
        revertToFree(`${desc} Subscription cancelled — your account remains on Free.`)
      })
      rzp.open()
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.')
    } finally {
      setCheckoutBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#060709] text-[#ececef] flex flex-col">
      {/* Minimal Header */}
      <header className="sticky top-0 z-40 h-[62px] border-b border-white/[0.06] bg-[#060709]/85 backdrop-blur-md">
        <div className="max-w-[1180px] mx-auto h-full px-5 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5 text-white font-semibold tracking-tight">
            <img src="/logo.png" alt="Frictioneer" className="w-6 h-6 rounded-[6px]" />
            <span>Frictioneer</span>
          </a>

          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2">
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
              <a
                href="/login?next=/pricing"
                className="h-[32px] px-4 rounded-full bg-white text-[#0a0a0b] text-[12px] font-semibold hover:bg-[#e5e5eb] inline-flex items-center transition-colors"
              >
                Sign in
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1260px] w-full mx-auto px-6 py-14 md:py-20 space-y-20">
        {/* Centered Monthly / Yearly Toggle */}
        <div className="flex justify-center">
          <div className="inline-flex items-center p-1 rounded-full bg-[#111318] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`h-[34px] px-6 rounded-full text-[13px] font-medium transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-[#2C2F36] text-white'
                  : 'text-[#8C909C] hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`h-[34px] px-5 rounded-full text-[13px] font-medium inline-flex items-center gap-2 transition-colors ${
                billingCycle === 'yearly'
                  ? 'bg-[#2C2F36] text-white'
                  : 'text-[#8C909C] hover:text-white'
              }`}
            >
              <span>Yearly</span>
              <span className="px-2 py-0.5 rounded-full bg-white/[0.1] text-[10.5px] font-mono text-[#D8DCE6]">
                -20%
              </span>
            </button>
          </div>
        </div>

        {/* 3 Bigger, Spacious Gradient Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Card 1: FREE */}
          <div
            className="rounded-[24px] border border-white/[0.09] p-9 min-h-[540px] flex flex-col gap-7 relative overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 20% 0%, rgba(255,255,255,0.035), transparent 45%), #0D0E12'
            }}
          >
            <div className="space-y-4">
              <div className="text-[11.5px] font-mono tracking-[0.14em] uppercase text-[#7E8391]">
                // FRICTIONEER <span className="text-[#CBD2DE]">FREE</span>
              </div>
              <div className="text-[52px] font-medium text-white tracking-[-0.03em] leading-none">
                Free
              </div>
              <p className="text-[13.5px] text-[#8A8E9B]">
                Auto-allotted to every new account. No card required.
              </p>
            </div>

            {user && currentPlan === 'free' ? (
              <button
                type="button"
                disabled
                className="h-[42px] w-full rounded-full bg-[#1C1E24] border border-white/[0.1] text-[#9EA4B2] text-[13px] font-medium flex items-center justify-center cursor-default"
              >
                Current plan
              </button>
            ) : user && (currentPlan === 'pro' || currentPlan === 'teams') ? (
              <button
                type="button"
                disabled={downgrading || cancelAtPeriodEnd}
                onClick={handleDowngrade}
                className="h-[42px] w-full rounded-full bg-[#24262C] hover:bg-[#322224] border border-white/[0.1] hover:border-[#EF4444]/40 text-[#E4E7EE] hover:text-[#FCA5A5] text-[13px] font-medium flex items-center justify-center transition-colors disabled:opacity-60"
              >
                {cancelAtPeriodEnd
                  ? 'Downgrades at cycle end'
                  : downgrading
                  ? 'Scheduling…'
                  : 'Downgrade'}
              </button>
            ) : (
              <a
                href="/login?next=/pricing"
                className="h-[42px] w-full rounded-full bg-[#24262C] hover:bg-[#2F323B] border border-white/[0.08] text-white text-[13px] font-medium flex items-center justify-center transition-colors"
              >
                Start for free
              </a>
            )}

            <div className="flex items-center gap-3 text-[10px] font-mono tracking-[0.14em] uppercase text-[#7E8391]">
              <span className="flex-1 h-px bg-white/[0.08]" />
              <span>Free, forever:</span>
              <span className="flex-1 h-px bg-white/[0.08]" />
            </div>

            <ul className="space-y-3.5">
              <FeatureRow icon={<Box className="w-4 h-4" />} label="Full IDE + Unity 6 Bridge" />
              <FeatureRow icon={<KeyRound className="w-4 h-4" />} label="Unlimited BYOK API keys" />
              <FeatureRow icon={<Layers className="w-4 h-4" />} label="Built-in Sculta 3D WASM" />
              <FeatureRow icon={<Workflow className="w-4 h-4" />} label="Context Harness (1K Map)" />
              <FeatureRow icon={<Cpu className="w-4 h-4" />} label="1M hosted free-model tokens" />
              <FeatureRow icon={<Headphones className="w-4 h-4" />} label="Community support" />
            </ul>
          </div>

          {/* Card 2: PRO (Rich bottom-up electric blue glow!) */}
          <div
            className="rounded-[24px] border border-[#2DB4FF]/40 p-9 min-h-[540px] flex flex-col gap-7 relative overflow-hidden"
            style={{
              background:
                'radial-gradient(120% 85% at 50% 112%, #3CC4FF 0%, #0C7BD6 32%, #0A2542 62%, #0D0F14 92%)'
            }}
          >
            <div className="space-y-4">
              <div className="text-[11.5px] font-mono tracking-[0.14em] uppercase text-[#8EA6C2]">
                // FRICTIONEER <span className="text-white font-semibold">PRO</span>
              </div>
              <div className="flex items-baseline gap-2 leading-none">
                <CountUp
                  from={0}
                  to={proBaseUsd}
                  mode="roll"
                  easing="spring"
                  prefix="$"
                  duration={0.85}
                  trigger="load"
                  replayOnHover
                  className="text-[52px] font-medium text-white tracking-[-0.03em]"
                />
                <span className="text-[11.5px] font-mono tracking-[0.12em] uppercase text-[#9AA9BC]">
                  // MONTH
                </span>
              </div>
              <p className="text-[13.5px] text-[#A9C2DB]">
                7-day free trial included. Cancel anytime till cycle end.
              </p>
            </div>

            {user && currentPlan === 'pro' ? (
              <button
                type="button"
                disabled
                className="h-[42px] w-full rounded-full bg-white/[0.14] border border-white/[0.25] text-white text-[13px] font-semibold flex items-center justify-center cursor-default"
              >
                {cancelAtPeriodEnd ? 'Current plan (ending)' : 'Current plan'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openProCheckout(true)}
                className="h-[42px] w-full rounded-full bg-gradient-to-b from-[#4AC8FF] to-[#1FA0EE] hover:brightness-110 text-white text-[13px] font-semibold flex items-center justify-center gap-1 shadow-[0_8px_24px_rgba(45,180,255,0.35)] transition-all"
              >
                <span>Start with Pro</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="flex items-center gap-3 text-[10px] font-mono tracking-[0.14em] uppercase text-[#9BB2CA]">
              <span className="flex-1 h-px bg-white/[0.15]" />
              <span>Everything in Free, plus:</span>
              <span className="flex-1 h-px bg-white/[0.15]" />
            </div>

            <ul className="space-y-3.5">
              <FeatureRow icon={<Sparkles className="w-4 h-4" />} label="7-day free trial included" />
              <FeatureRow icon={<Gauge className="w-4 h-4" />} label="5M hosted fast-model tokens" />
              <FeatureRow icon={<Users className="w-4 h-4" />} label="Live team rooms & steering" />
              <FeatureRow icon={<Zap className="w-4 h-4" />} label="Priority multi-agent routing" />
              <FeatureRow icon={<Tag className="w-4 h-4" />} label="Razorpay coupons supported" />
              <FeatureRow icon={<GitBranch className="w-4 h-4" />} label="Cancel anytime till cycle end" />
              <FeatureRow icon={<Headphones className="w-4 h-4" />} label="Priority support" />
            </ul>
          </div>

          {/* Card 3: ENTERPRISE (Rich bottom-up silver/graphite glow!) */}
          <div
            id="enterprise"
            className="rounded-[24px] border border-white/[0.14] p-9 min-h-[540px] flex flex-col gap-7 relative overflow-hidden"
            style={{
              background:
                'radial-gradient(120% 85% at 50% 112%, #6E717A 0%, #31343B 35%, #16181D 68%, #0D0E12 94%)'
            }}
          >
            <div className="space-y-4">
              <div className="text-[11.5px] font-mono tracking-[0.14em] uppercase text-[#8A8E9A]">
                // FRICTIONEER <span className="text-white font-semibold">ENTERPRISE</span>
              </div>
              <div className="text-[52px] font-medium text-white tracking-[-0.03em] leading-none">
                Custom
              </div>
              <p className="text-[13.5px] text-[#A6AAB6]">
                Tailored limits, security, and dedicated pipelines for studios.
              </p>
            </div>

            {user && currentPlan === 'teams' ? (
              <button
                type="button"
                disabled
                className="h-[42px] w-full rounded-full bg-white/[0.14] border border-white/[0.25] text-white text-[13px] font-semibold flex items-center justify-center cursor-default"
              >
                Current plan
              </button>
            ) : (
              <a
                href="mailto:support@frictioneer.app?subject=Frictioneer%20Enterprise"
                className="h-[42px] w-full rounded-full bg-white hover:bg-[#ECEEF2] text-[#0A0B0E] text-[13px] font-semibold flex items-center justify-center gap-1 transition-colors"
              >
                <span>Contact us</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            )}

            <div className="flex items-center gap-3 text-[10px] font-mono tracking-[0.14em] uppercase text-[#9EA2AE]">
              <span className="flex-1 h-px bg-white/[0.15]" />
              <span>Everything in Pro, plus:</span>
              <span className="flex-1 h-px bg-white/[0.15]" />
            </div>

            <ul className="space-y-3.5">
              <FeatureRow icon={<Shield className="w-4 h-4" />} label="Enterprise-grade security" />
              <FeatureRow icon={<Lock className="w-4 h-4" />} label="Zero-retention BYOK controls" />
              <FeatureRow icon={<Workflow className="w-4 h-4" />} label="Custom Unity / Blender pipelines" />
              <FeatureRow icon={<Layers className="w-4 h-4" />} label="Custom LoRA & orchestrator" />
              <FeatureRow icon={<Cpu className="w-4 h-4" />} label="Private VPC deployment" />
              <FeatureRow icon={<Users className="w-4 h-4" />} label="Dedicated success manager" />
              <FeatureRow icon={<Headphones className="w-4 h-4" />} label="SLA & priority support" />
            </ul>
          </div>
        </div>

        {/* Clean Comparison Matrix Table (inspired by modern dark SaaS matrix) */}
        <section className="space-y-6 pt-6">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08]">
                  <th className="py-5 text-[13px] font-medium text-[#7E828E] w-[46%]">Features</th>
                  <th className="py-5 text-center w-[18%]">
                    <div className="text-[14px] font-semibold text-white">Free</div>
                    <div className="text-[12px] text-[#8E929E] font-mono mt-0.5">$0 /month</div>
                  </th>
                  <th className="py-5 text-center w-[18%]">
                    <div className="text-[14px] font-semibold text-white">Pro</div>
                    <div className="text-[12px] text-[#4AC8FF] font-mono mt-0.5">
                      ${proBaseUsd} /month
                    </div>
                  </th>
                  <th className="py-5 text-center w-[18%]">
                    <div className="text-[14px] font-semibold text-white">Enterprise</div>
                    <div className="text-[12px] text-[#8E929E] font-mono mt-0.5">Custom</div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-[13.5px]">
                {[
                  { label: 'Monthly hosted tokens', free: '1M', pro: '5M', ent: 'Custom' },
                  { label: 'Unlimited BYOK API keys', free: true, pro: true, ent: true },
                  { label: 'Sculta 3D WASM modeling engine', free: true, pro: true, ent: true },
                  { label: 'Unity 6 Bridge & Auto-Scene Builder', free: true, pro: true, ent: true },
                  { label: 'Context Harness (1K Repo Map + Pruning)', free: true, pro: true, ent: true },
                  { label: 'Real-time shared sessions (Queue & Steer)', free: 'Limited', pro: true, ent: true },
                  { label: '7-day free trial & coupon codes', free: false, pro: true, ent: true },
                  { label: 'Priority multi-agent routing', free: false, pro: true, ent: true },
                  { label: 'Custom LoRA & orchestrator training', free: false, pro: false, ent: true },
                  { label: 'SSO / SCIM & private VPC deployment', free: false, pro: false, ent: true },
                  { label: 'Dedicated success manager & SLA', free: false, pro: false, ent: true }
                ]
                  .slice(0, showAllCompare ? 11 : 6)
                  .map((row) => (
                    <tr key={row.label} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-4 text-[#D8DCE6]">{row.label}</td>
                      {([row.free, row.pro, row.ent] as Array<boolean | string>).map((val, i) => (
                        <td key={i} className="py-4 text-center">
                          {val === true ? (
                            <Check className="w-4 h-4 text-white mx-auto" />
                          ) : val === false ? (
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-white/[0.2]" />
                          ) : (
                            <span className="text-[12.5px] font-medium text-[#A6AAB6]">{val}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setShowAllCompare((v) => !v)}
              className="h-[36px] px-5 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-[12.5px] font-medium text-[#D8DCE6] transition-colors"
            >
              {showAllCompare ? 'Show fewer rows' : 'Show all 11 rows'}
            </button>
          </div>
        </section>

        {/* Enterprise Hairline Section */}
        <section className="pt-14 border-t border-white/[0.08] space-y-10">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-3 max-w-[600px]">
              <div className="text-[12px] font-mono text-[#7E828E]">Enterprise</div>
              <h2 className="text-[36px] sm:text-[42px] font-medium tracking-[-0.03em] text-white leading-tight">
                Need a custom plan?
              </h2>
              <p className="text-[14.5px] text-[#8E929E] leading-relaxed">
                Talk to our team about custom rate limits, dedicated infrastructure, SSO, compliance
                requirements, and volume pricing for your game studio.
              </p>
            </div>
            <a
              href="mailto:support@frictioneer.app?subject=Frictioneer%20Enterprise"
              className="text-[13.5px] font-medium text-white hover:text-[#4AC8FF] inline-flex items-center gap-1.5 pt-2 transition-colors"
            >
              <span>Contact Sales</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
            {[
              { title: 'Custom rate limits', desc: 'Tailored throughput for your studio builds.' },
              { title: 'Dedicated support', desc: 'Named engineering team and onboarding.' },
              { title: 'SSO & SCIM', desc: 'Bring your studio identity provider.' },
              { title: 'Data residency', desc: 'Control where your project data lives.' },
              { title: 'Volume pricing', desc: 'Custom discounts as your team scales.' }
            ].map((item) => (
              <div key={item.title} className="pt-4 border-t border-white/[0.1] space-y-1.5">
                <div className="text-[14px] font-semibold text-white">{item.title}</div>
                <div className="text-[12.5px] text-[#8A8E9B] leading-relaxed">{item.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Frequently Asked Questions */}
        <section className="pt-14 border-t border-white/[0.08] space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[12px] font-mono text-[#7E828E]">FAQ</div>
              <h2 className="text-[34px] sm:text-[40px] font-medium tracking-[-0.03em] text-white">
                Frequently asked questions.
              </h2>
            </div>
            <a
              href="mailto:support@frictioneer.app"
              className="text-[13px] font-medium text-[#C8CAD2] hover:text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Help center</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08]">
            {[
              {
                q: 'What is the right plan for me?',
                a: 'Start on Free if you want to build with your own BYOK keys or free-tier providers (NVIDIA NIM, Groq, Cloudflare, Gemini, Cohere). Upgrade to Pro ($10/mo) for 5M hosted fast-model tokens, priority routing, and real-time team steering.'
              },
              {
                q: 'How does the 7-day free trial work?',
                a: 'Activate Pro with $0 due today and get full Pro access for 7 days. If you cancel before the period ends, you keep Pro until the cycle closes and return cleanly to Free.'
              },
              {
                q: 'What happens if a Razorpay payment fails or is cancelled?',
                a: 'If a payment fails or you close the checkout window, the subscription is cancelled immediately and your account stays on Free with zero charge.'
              },
              {
                q: 'Do coupon codes work at checkout?',
                a: 'Yes! Apply your coupon code right inside the Pro checkout modal (for example LAUNCH50 or FOUNDER20) and the discount applies before payment.'
              }
            ].map((faq, idx) => {
              const open = openFaqIdx === idx
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(open ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left text-[15px] font-medium text-[#F0F2F6] hover:text-white transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#8E929E] shrink-0 transition-transform duration-200 ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="pb-5 text-[13.5px] text-[#9A9EAA] leading-relaxed max-w-[760px]">
                      {faq.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Clean footer disclaimer */}
        <p className="text-center text-[12px] text-[#7E828E] pt-2">
          No hidden fees. No long-term contracts. Upgrade, scale, or cancel anytime — Pro stays active till the end of your cycle.
        </p>
      </main>

      <HalftoneWordmarkFooter />

      {/* Firebase Auth Modal */}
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
                className="w-full h-[38px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] text-[13px] text-white outline-none focus:border-[#2DB4FF]"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full h-[38px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] text-[13px] text-white outline-none focus:border-[#2DB4FF]"
              />
              {authError && <p className="text-[12px] text-[#F87171]">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-[40px] rounded-full bg-gradient-to-b from-[#4AC8FF] to-[#1FA0EE] text-white text-[13px] font-semibold transition-colors"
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

            <label className="flex items-center justify-between p-3.5 rounded-[11px] bg-[#0a0a0b] border border-white/[0.1] cursor-pointer">
              <div>
                <div className="text-[13px] font-medium text-white">Include 7-day free trial</div>
                <div className="text-[11.5px] text-[#848694]">$0 due today · cancel anytime</div>
              </div>
              <input
                type="checkbox"
                checked={startTrial}
                onChange={(e) => setStartTrial(e.target.checked)}
                className="w-4 h-4 accent-[#2DB4FF]"
              />
            </label>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[#C8CAD2] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#4AC8FF]" />
                <span>Coupon code</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                  placeholder="Try LAUNCH50 or FOUNDER20"
                  className="flex-1 h-[36px] px-3 rounded-[9px] bg-[#0a0a0b] border border-white/[0.12] font-mono text-[12.5px] text-white uppercase outline-none focus:border-[#2DB4FF]"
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
                <div className={`text-[11.5px] ${appliedCoupon ? 'text-[#4AC8FF]' : 'text-[#F87171]'}`}>
                  {couponMsg}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-white/[0.08] text-[13px]">
              <div className="flex justify-between text-[#A4A6B2]">
                <span>Pro ({billingCycle})</span>
                <span className="font-mono">${proBaseUsd}.00 (₹{proBaseInr})</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-[#4AC8FF]">
                  <span>Coupon ({appliedCoupon.code} · {appliedCoupon.percentOff}% off)</span>
                  <span className="font-mono">-${(proBaseUsd - finalUsd).toFixed(2)}</span>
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
            {checkoutSuccess && <p className="text-[12.5px] text-[#4AC8FF]">{checkoutSuccess}</p>}

            <button
              type="button"
              disabled={checkoutBusy}
              onClick={handleCompletePurchase}
              className="w-full h-[44px] rounded-full bg-gradient-to-b from-[#4AC8FF] to-[#1FA0EE] hover:brightness-110 text-white text-[13px] font-semibold transition-all disabled:opacity-50"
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
