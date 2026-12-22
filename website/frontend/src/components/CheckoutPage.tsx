import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Cpu,
  Gauge,
  GitBranch,
  Headphones,
  LogOut,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  Zap
} from 'lucide-react'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { doc, getFirestore, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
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

const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || 'https://frictioneer.onrender.com'
).replace(/\/+$/, '')

const LOCAL_TEST_COUPONS: Record<string, { percentOff: number; label: string }> = {
  LAUNCH50: { percentOff: 50, label: '50% off launch coupon' },
  FOUNDER20: { percentOff: 20, label: '20% off founder discount' },
  FRICT100: { percentOff: 100, label: '100% off first month' }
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

export const CheckoutPage: React.FC = () => {
  const initialParams = new URLSearchParams(window.location.search)
  const initialCycle = initialParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly'
  const returnedStatus = initialParams.get('status')
  const returnedProvider = initialParams.get('provider')

  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [currentPlan, setCurrentPlan] = useState<'free' | 'pro' | 'teams' | null>(null)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(initialCycle)

  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string
    percentOff: number
    label: string
  } | null>(null)
  const [couponMsg, setCouponMsg] = useState<string | null>(null)
  const [couponBusy, setCouponBusy] = useState(false)

  const [busy, setBusy] = useState(false)
  const [dodoBusy, setDodoBusy] = useState(false)
  const [error, setError] = useState<string | null>(
    returnedStatus === 'failed' || returnedStatus === 'cancelled'
      ? 'Payment was cancelled or did not complete. Your account remains on Free.'
      : null
  )
  const [success, setSuccess] = useState<string | null>(
    returnedStatus === 'succeeded' && returnedProvider === 'dodo'
      ? 'Payment received via Dodo Payments! Your Pro plan is activating and syncing to Frictioneer IDE.'
      : null
  )

  useEffect(() => {
    let unsubPlan: (() => void) | undefined
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u)
      setAuthReady(true)
      if (unsubPlan) {
        unsubPlan()
        unsubPlan = undefined
      }
      if (!u) {
        setCurrentPlan(null)
        const next = encodeURIComponent(window.location.pathname + window.location.search)
        window.location.replace(`/login?next=${next}`)
        return
      }
      unsubPlan = onSnapshot(
        doc(db, 'users', u.uid, 'billing', 'plan'),
        (snap) => {
          if (!snap.exists()) {
            setCurrentPlan('free')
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
        },
        () => setCurrentPlan('free')
      )
    })
    return () => {
      unsubAuth()
      if (unsubPlan) unsubPlan()
    }
  }, [])

  const proBaseUsd = billingCycle === 'yearly' ? 8 : 10
  const proBaseInr = billingCycle === 'yearly' ? 679 : 849
  const discountPct = appliedCoupon?.percentOff || 0
  const finalUsd = Number((proBaseUsd * (1 - discountPct / 100)).toFixed(2))
  const finalInr = Math.round(proBaseInr * (1 - discountPct / 100))

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase()
    if (!code || couponBusy) return
    setCouponBusy(true)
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
    } finally {
      setCouponBusy(false)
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

  const handlePayWithDodo = async () => {
    if (!user || dodoBusy || busy) return
    setDodoBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const idToken = await user.getIdToken()
      const res = await fetch(`${BACKEND_URL}/api/v1/billing/dodo/create-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          billingCycle,
          couponCode: appliedCoupon?.code || undefined,
          email: user.email || undefined,
          name: user.displayName || undefined,
          returnUrl: `${window.location.origin}/checkout?status=succeeded&provider=dodo&cycle=${billingCycle}`
        })
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || 'Could not start Dodo Payments checkout.')
      }
      if (data.bypassedCheckout) {
        setSuccess('100%-off coupon applied! Pro is now active on your account.')
        return
      }
      if (!data.checkoutUrl) {
        throw new Error('Dodo Payments did not return a checkout URL.')
      }
      window.location.href = data.checkoutUrl
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dodo Payments checkout failed.')
    } finally {
      setDodoBusy(false)
    }
  }

  const handlePayWithRazorpay = async () => {
    if (!user || busy) return
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const idToken = await user.getIdToken()
      const orderRes = await fetch(`${BACKEND_URL}/api/v1/billing/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          startTrial: false,
          billingCycle,
          couponCode: appliedCoupon?.code || undefined
        })
      })
      const orderData = await orderRes.json()

      if (!orderRes.ok) {
        throw new Error(orderData?.error || 'Could not start Razorpay checkout.')
      }

      // Only allowed when a valid 100%-off coupon brings the charge to 0
      if (orderData.bypassedCheckout) {
        await setDoc(
          doc(db, 'users', user.uid, 'billing', 'plan'),
          {
            plan: 'pro',
            status: 'active',
            trialEndsAtMs: null,
            currentPeriodEndMs: orderData.currentPeriodEndMs,
            cancelAtPeriodEnd: false,
            couponCode: appliedCoupon?.code || null,
            monthlyTokenCap: 5_000_000,
            updatedAtMs: Date.now(),
            updatedAt: serverTimestamp()
          },
          { merge: true }
        )
        setSuccess('100%-off coupon applied! Pro is now active on your account.')
        return
      }

      const loaded = await loadRazorpayScript()
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout script. Check your network and try again.')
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
              monthlyTokenCap: 100_000_000,
              updatedAtMs: Date.now(),
              updatedAt: serverTimestamp()
            },
            { merge: true }
          )
        } catch {
          // ignore if rules block client write
        }
        setError(reason)
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Frictioneer by Genome Labs',
        description: appliedCoupon
          ? `Pro Plan (${billingCycle} · ${appliedCoupon.code} applied)`
          : `Pro Plan ($${proBaseUsd}/mo · ${billingCycle})`,
        order_id: orderData.orderId,
        prefill: { email: user.email || '', name: user.displayName || '' },
        theme: { color: '#2DB4FF' },
        modal: {
          ondismiss: () => {
            revertToFree('Payment was cancelled before completion. Your account remains on Free.')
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
                vData?.error || 'Payment verification failed — subscription reverted to Free.'
              )
              return
            }
            setSuccess(
              'Payment successful! Pro is now active on your account and synced to Frictioneer IDE.'
            )
          } catch (err) {
            await revertToFree(
              err instanceof Error
                ? `${err.message} — subscription reverted to Free.`
                : 'Verification failed — subscription reverted to Free.'
            )
          }
        }
      }) as {
        open: () => void
        on?: (event: string, cb: (res: { error?: { description?: string } }) => void) => void
      }
      rzp.on?.('payment.failed', (failure) => {
        const desc = failure?.error?.description || 'Payment failed.'
        revertToFree(`${desc} Your account remains on Free.`)
      })
      rzp.open()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.')
    } finally {
      setBusy(false)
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
            {user && (
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#C8CAD2] hidden sm:inline truncate max-w-[180px]">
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
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1060px] w-full mx-auto px-6 pt-8 pb-20">
        <a
          href="/pricing"
          className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E929E] hover:text-white transition-colors mb-8"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to pricing</span>
        </a>

        {!authReady || !user ? (
          <div className="py-24 text-center text-[13.5px] text-[#8E929E]">
            Loading checkout…
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Plan Summary */}
            <div
              className="lg:col-span-6 rounded-[24px] border border-[#2DB4FF]/30 p-8 md:p-9 space-y-7 relative overflow-hidden"
              style={{
                background:
                  'radial-gradient(120% 85% at 50% 115%, rgba(45,180,255,0.22) 0%, rgba(12,62,110,0.28) 38%, #0D0F14 85%)'
              }}
            >
              <div className="space-y-3">
                <div className="text-[11px] font-mono tracking-[0.14em] uppercase text-[#8EA6C2]">
                  // FRICTIONEER <span className="text-white font-semibold">PRO</span>
                </div>
                <h1 className="text-[32px] font-semibold text-white tracking-[-0.02em] leading-tight">
                  Upgrade your studio
                </h1>
                <p className="text-[13.5px] text-[#A2B4C8]">
                  Signed in as <span className="text-white">{user.email}</span>
                </p>
              </div>

              {/* Billing Cycle Toggle */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8EA6C2]">
                  Billing cycle
                </div>
                <div className="inline-flex items-center p-1 rounded-full bg-[#090B0F] border border-white/[0.1]">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`h-[34px] px-5 rounded-full text-[12.5px] font-medium transition-colors ${
                      billingCycle === 'monthly'
                        ? 'bg-[#2C2F36] text-white'
                        : 'text-[#8C909C] hover:text-white'
                    }`}
                  >
                    Monthly · $10
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('yearly')}
                    className={`h-[34px] px-5 rounded-full text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors ${
                      billingCycle === 'yearly'
                        ? 'bg-[#2C2F36] text-white'
                        : 'text-[#8C909C] hover:text-white'
                    }`}
                  >
                    <span>Yearly · $8</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-[#2DB4FF]/20 text-[10px] font-mono text-[#7DD3FC]">
                      -20%
                    </span>
                  </button>
                </div>
              </div>

              <div className="h-px bg-white/[0.08]" />

              <ul className="space-y-3">
                {[
                  { icon: <Gauge className="w-4 h-4" />, label: '5M hosted fast-model tokens / month' },
                  { icon: <Sparkles className="w-4 h-4" />, label: 'Unlimited BYOK API keys + custom endpoints' },
                  { icon: <Users className="w-4 h-4" />, label: 'Live team rooms & real-time steering' },
                  { icon: <Zap className="w-4 h-4" />, label: 'Priority multi-agent routing' },
                  { icon: <Cpu className="w-4 h-4" />, label: 'Full Unity 6 Bridge + Sculta 3D WASM' },
                  { icon: <GitBranch className="w-4 h-4" />, label: 'Cancel anytime — keeps Pro till cycle end' },
                  { icon: <Headphones className="w-4 h-4" />, label: 'Priority support' }
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-2.5 text-[13px] text-[#E4E7EE]">
                    <span className="text-[#4AC8FF] shrink-0">{item.icon}</span>
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right Column: Payment & Coupon */}
            <div className="lg:col-span-6 rounded-[24px] border border-white/[0.1] bg-[#0D0E12] p-8 md:p-9 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-semibold text-white">Order summary</h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#4AC8FF] px-2.5 py-1 rounded-full bg-[#2DB4FF]/10 border border-[#2DB4FF]/25">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Secure Checkout
                </span>
              </div>

              {currentPlan === 'pro' && !success && (
                <div className="p-3.5 rounded-[12px] bg-[#2DB4FF]/10 border border-[#2DB4FF]/25 text-[12.5px] text-[#BAE6FD] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>You are already on Frictioneer Pro.</span>
                </div>
              )}

              {/* Coupon input */}
              <div className="space-y-2">
                <label className="text-[12px] font-medium text-[#C8CAD2] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#4AC8FF]" />
                  <span>Coupon code</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                    placeholder="Try LAUNCH50 or FOUNDER20"
                    className="flex-1 h-[40px] px-3.5 rounded-[10px] bg-[#07080B] border border-white/[0.12] font-mono text-[13px] text-white uppercase outline-none focus:border-[#2DB4FF]"
                  />
                  <button
                    type="button"
                    disabled={couponBusy}
                    onClick={handleApplyCoupon}
                    className="h-[40px] px-5 rounded-[10px] border border-white/[0.14] hover:bg-white/[0.06] text-[12.5px] font-semibold text-white transition-colors disabled:opacity-50"
                  >
                    {couponBusy ? 'Checking…' : 'Apply'}
                  </button>
                </div>
                {couponMsg && (
                  <div className={`text-[12px] ${appliedCoupon ? 'text-[#4AC8FF]' : 'text-[#F87171]'}`}>
                    {couponMsg}
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="space-y-3 pt-4 border-t border-white/[0.08] text-[13.5px]">
                <div className="flex justify-between text-[#A4A6B2]">
                  <span>Frictioneer Pro ({billingCycle})</span>
                  <span className="font-mono text-[#E4E7EE]">
                    ${proBaseUsd}.00 (₹{proBaseInr})
                  </span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between text-[#4AC8FF]">
                    <span>
                      Coupon ({appliedCoupon.code} · {appliedCoupon.percentOff}% off)
                    </span>
                    <span className="font-mono">-${(proBaseUsd - finalUsd).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline text-white font-semibold pt-3 border-t border-white/[0.08]">
                  <span className="text-[15px]">Due today</span>
                  <span className="font-mono text-[22px]">
                    ${finalUsd.toFixed(2)}{' '}
                    <span className="text-[13px] text-[#8E929E] font-normal">(₹{finalInr})</span>
                  </span>
                </div>
              </div>

              {error && (
                <div className="p-3.5 rounded-[11px] bg-[#EF4444]/10 border border-[#EF4444]/30 text-[12.5px] text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {success && (
                <div className="p-3.5 rounded-[11px] bg-[#10B981]/10 border border-[#10B981]/30 text-[12.5px] text-[#6EE7B7] space-y-1.5">
                  <div className="font-medium flex items-center gap-1.5">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{success}</span>
                  </div>
                  <div className="text-[12px] text-[#A7F3D0]/85">
                    You can return to Frictioneer IDE and hit Refresh status in Settings → Billing.
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy || dodoBusy}
                  onClick={handlePayWithDodo}
                  className="w-full h-[46px] rounded-full bg-gradient-to-b from-[#4AC8FF] to-[#1FA0EE] hover:brightness-110 text-white text-[14px] font-semibold shadow-[0_8px_24px_rgba(45,180,255,0.3)] transition-all disabled:opacity-50"
                >
                  {dodoBusy
                    ? 'Redirecting to Dodo Payments…'
                    : finalUsd === 0
                    ? 'Claim Pro ($0.00)'
                    : `Pay $${finalUsd.toFixed(2)} with Dodo Payments`}
                </button>

                <button
                  type="button"
                  disabled={busy || dodoBusy}
                  onClick={handlePayWithRazorpay}
                  className="w-full h-[42px] rounded-full bg-[#16181F] hover:bg-[#1F222C] border border-white/[0.12] text-[#E4E7EE] text-[13px] font-medium transition-colors disabled:opacity-50"
                >
                  {busy
                    ? 'Opening Razorpay…'
                    : finalUsd === 0
                    ? 'Claim Pro with coupon ($0.00)'
                    : `Pay ₹${finalInr} with Razorpay (UPI / India)`}
                </button>
              </div>

              <p className="text-[11.5px] text-[#7E828E] text-center leading-relaxed">
                Processed securely by Dodo Payments (global cards, Apple Pay, Google Pay) or Razorpay (UPI & India). Your plan syncs to Frictioneer IDE automatically after payment.
              </p>
            </div>
          </div>
        )}
      </main>

      <HalftoneWordmarkFooter />
    </div>
  )
}
