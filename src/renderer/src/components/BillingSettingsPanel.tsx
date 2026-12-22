import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, CreditCard, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { cancelUserBillingPlan, ensureUserBillingPlan, renewUserBillingPlan } from '../lib/firebase'
import { getBackendUrl } from '../lib/backendClient'

const PRICING_URL = import.meta.env.VITE_PRICING_URL || 'https://frictioneer.vercel.app/pricing'

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

function formatDate(ms?: number | null): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

export const BillingSettingsPanel: React.FC = () => {
  const { authUser, billingPlan, threads } = useStudioStore()
  const [canceling, setCanceling] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const refreshPlanStatus = useCallback(
    async (silent = false) => {
      if (!authUser?.uid) {
        if (!silent) setMsg('Sign in first to sync your subscription status.')
        return
      }
      if (!silent) setRefreshing(true)
      try {
        const fresh = await ensureUserBillingPlan(authUser.uid)
        useStudioStore.setState({ billingPlan: fresh })
        if (!silent) {
          const label =
            fresh.plan === 'teams'
              ? 'Enterprise / Teams'
              : fresh.plan === 'pro'
              ? fresh.status === 'trialing'
                ? 'Pro (7-day trial)'
                : fresh.cancelAtPeriodEnd
                ? 'Pro (cancels at cycle end)'
                : 'Pro (Active)'
              : 'Free'
          setMsg(`Synced: ${label}`)
        }
      } catch {
        if (!silent) setMsg('Could not refresh plan right now. Check your connection.')
      } finally {
        if (!silent) setRefreshing(false)
      }
    },
    [authUser?.uid]
  )

  // Auto-sync subscription status whenever user switches back to Frictioneer from browser checkout
  useEffect(() => {
    refreshPlanStatus(true)
    const onFocus = () => {
      refreshPlanStatus(true)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshPlanStatus])

  const plan = billingPlan?.plan || 'free'
  const status = billingPlan?.status || 'active'
  const cap = billingPlan?.monthlyTokenCap || (plan === 'pro' ? 5_000_000 : 100_000_000)

  const totalUsed = useMemo(
    () => threads.reduce((acc, t) => acc + Math.max(0, t.tokensUsed || 0), 0),
    [threads]
  )
  const usagePct = plan === 'teams' ? 12 : Math.min(100, Math.round((totalUsed / cap) * 100))

  const handleOpenPricing = (anchor = '') => {
    window.open(`${PRICING_URL}${anchor}`, '_blank', 'noopener,noreferrer')
  }

  const handleRenewPlan = async () => {
    if (!authUser?.uid || canceling) return
    setCanceling(true)
    setMsg(null)
    try {
      const renewed = await renewUserBillingPlan(authUser.uid)
      useStudioStore.setState({ billingPlan: renewed })
      setMsg(`Subscription renewed! Pro remains active through ${formatDate(renewed.currentPeriodEndMs)}.`)
    } catch {
      setMsg('Could not renew subscription right now. Please try again.')
    } finally {
      setCanceling(false)
    }
  }

  const handleCancelPlan = async () => {
    if (!authUser?.uid || canceling) return
    setCanceling(true)
    setMsg(null)
    try {
      const backend = getBackendUrl()
      if (backend) {
        const token = await (authUser as unknown as { getIdToken?: () => Promise<string> }).getIdToken?.()
        if (token) {
          await fetch(`${backend}/api/v1/billing/cancel`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            }
          }).catch(() => {})
        }
      }
      await cancelUserBillingPlan(authUser.uid)
      setMsg(
        `Cancellation scheduled. You keep Pro access until ${formatDate(
          billingPlan?.currentPeriodEndMs
        )}, then your account returns to Free.`
      )
    } catch {
      setMsg('Could not schedule cancellation right now. Please try again.')
    } finally {
      setCanceling(false)
    }
  }

  const planLabel = plan === 'teams' ? 'Teams / Enterprise' : plan === 'pro' ? 'Pro' : 'Free'
  const badgeColor =
    plan === 'teams'
      ? 'text-[#C084FC] border-[#A855F7]/40 bg-[#A855F7]/10'
      : plan === 'pro'
      ? 'text-[#5EEAD4] border-[#2B948B]/45 bg-[#2B948B]/15'
      : 'text-[#C8CAD2] border-white/[0.14] bg-white/[0.04]'

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-[24px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">Billing</h1>
        <p className="text-[13px] text-[#8A8A96] mt-1.5">
          Manage your Frictioneer plan, token allowance, and billing cycle.
        </p>
      </div>

      {/* Current Plan Overview — boxless, clean hairline dividers */}
      <section className="pb-8 border-b border-white/[0.07] space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-[28px] font-semibold text-[#F4F4F7] tracking-tight">
                {planLabel}
              </span>
              <span
                className={`h-[22px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center capitalize ${badgeColor}`}
              >
                {status === 'trialing'
                  ? '7-day free trial'
                  : status === 'canceling'
                  ? 'Canceling at period end'
                  : 'Active'}
              </span>
            </div>
            <p className="text-[13px] text-[#8E909C]">
              {plan === 'free' &&
                'Allotted automatically to your account. Unlimited BYOK + free-tier providers included.'}
              {plan === 'pro' &&
                (billingPlan?.cancelAtPeriodEnd
                  ? `Pro remains active until ${formatDate(
                      billingPlan?.currentPeriodEndMs
                    )}, then moves cleanly back to Free.`
                  : `$10/month · Renews or ends on ${formatDate(billingPlan?.currentPeriodEndMs)}.`)}
              {plan === 'teams' && 'Custom team seats, shared live rooms, and dedicated SLA.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => refreshPlanStatus(false)}
              className="h-[36px] px-3.5 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-[#E8E9EF] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Checking…' : 'Refresh status'}</span>
            </button>
            {plan === 'free' && (
              <button
                type="button"
                onClick={() => handleOpenPricing('')}
                className="h-[36px] px-4 rounded-full bg-white hover:bg-[#E8E8EE] text-[#0A0A0B] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upgrade to Pro — 7-day free trial</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            {plan === 'pro' && !billingPlan?.cancelAtPeriodEnd && (
              <button
                type="button"
                disabled={canceling}
                onClick={handleCancelPlan}
                className="h-[36px] px-4 rounded-full border border-[#EF4444]/35 hover:bg-[#EF4444]/10 text-[#F87171] text-[12.5px] font-medium transition-colors"
              >
                {canceling ? 'Canceling…' : 'Cancel monthly plan'}
              </button>
            )}
            {plan === 'pro' && billingPlan?.cancelAtPeriodEnd && (
              <button
                type="button"
                disabled={canceling}
                onClick={handleRenewPlan}
                className="h-[36px] px-4 rounded-full bg-[#2B948B] hover:bg-[#35a99f] text-[#071513] text-[12.5px] font-semibold transition-colors"
              >
                {canceling ? 'Renewing…' : 'Renew subscription'}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenPricing('#enterprise')}
              className="h-[36px] px-4 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-[#E8E9EF] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>View all plans</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {msg && (
          <div className="text-[12.5px] text-[#5EEAD4] pt-1">{msg}</div>
        )}

        {/* Sustainable Token Allowance Meter */}
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between text-[12.5px]">
            <span className="text-[#C8CAD2] font-medium">Monthly workspace token activity</span>
            <span className="font-mono text-[#F4F4F7]">
              {formatTokens(totalUsed)} / {plan === 'teams' ? 'Custom' : formatTokens(cap)}
            </span>
          </div>
          <div className="w-full h-[7px] rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${usagePct}%`,
                background:
                  plan === 'pro'
                    ? 'linear-gradient(90deg, #2B948B 0%, #5EEAD4 100%)'
                    : plan === 'teams'
                    ? 'linear-gradient(90deg, #7C3AED 0%, #C084FC 100%)'
                    : '#3B82F6'
              }}
            />
          </div>
          <p className="text-[11.5px] text-[#747682]">
            Context compression + 1K Repo Map + dynamic tool pruning keep every build lean. BYOK keys
            (NVIDIA NIM, Groq, Cloudflare, Gemini, OpenRouter, Cohere) are always unlimited.
          </p>
        </div>
      </section>

      {/* What's Included */}
      <section className="space-y-4 pb-8 border-b border-white/[0.07]">
        <h2 className="text-[14px] font-semibold text-[#E8E9EF]">Included on your plan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] text-[#C8CAD2]">
          {[
            'Unlimited BYOK & free-tier API providers',
            'Built-in Sculta 3D WASM & Unity 6 Bridge',
            'Aider + Cline + Cursor Context Harness',
            'Real-time shared sessions (view / queue / steer)',
            plan === 'free' ? '100M monthly hosted router token cap' : '5M monthly hosted fast-model tokens',
            plan === 'free' ? 'Upgrade anytime with 7-day free trial' : 'Cancel anytime — keeps access until period end'
          ].map((feat) => (
            <div key={feat} className="flex items-center gap-2.5 py-1">
              <Check className="w-4 h-4 text-[#5EEAD4] shrink-0" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Price Comparison */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <div className="text-[12px] font-mono text-[#7E808C] uppercase">Free</div>
          <div className="text-[24px] font-semibold text-[#F4F4F7]">$0</div>
          <p className="text-[12.5px] text-[#8E909C]">
            Built for indie builders. Full IDE, BYOK, free providers, Sculta 3D & Unity 6.
          </p>
        </div>
        <div className="space-y-2">
          <div className="text-[12px] font-mono text-[#5EEAD4] uppercase">Pro · 7-day free trial</div>
          <div className="text-[24px] font-semibold text-[#F4F4F7]">
            $10<span className="text-[13px] text-[#7E808C] font-normal">/mo</span>
          </div>
          <p className="text-[12.5px] text-[#8E909C]">
            5M hosted tokens, priority multi-agent routing, team steer, coupons & Razorpay billing.
          </p>
        </div>
        <div className="space-y-2">
          <div className="text-[12px] font-mono text-[#C084FC] uppercase">Teams / Enterprise</div>
          <div className="text-[24px] font-semibold text-[#F4F4F7]">Custom</div>
          <p className="text-[12.5px] text-[#8E909C]">
            Shared studio seats, custom SLA, higher token pools & LoRA orchestrator support.
          </p>
        </div>
      </section>

      <div className="flex items-center gap-2 text-[11.5px] text-[#6E707C]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#5EEAD4]" />
        <CreditCard className="w-3.5 h-3.5" />
        <span>Payments secured via Razorpay. Cancel anytime with zero lock-in.</span>
      </div>
    </div>
  )
}
