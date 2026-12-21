import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import {
  Search,
  Gauge,
  Zap,
  ShieldCheck,
  Plus,
  Check,
  Gift,
  RefreshCw
} from 'lucide-react'
import { MODELS, ModelProvider, PROVIDER_ICONS, ReasoningLevel } from '../data/models'
import { useStudioStore } from '../store/useStudioStore'

interface ModelPopoverProps {
  onClose: () => void
  placement?: 'above' | 'below'
}

const REASONING_LEVELS: ReasoningLevel[] = ['Low', 'Medium', 'High', 'Max']

const PROVIDER_ORDER: ModelProvider[] = [
  'NVIDIA',
  'Google',
  'Groq',
  'Cloudflare',
  'Cohere',
  'Requesty',
  'Routeway',
  'TokenHarbor',
  'OpenAI',
  'Anthropic',
  'Meta',
  'Amazon',
  'Tinker',
  'OpenRouter',
  'Local'
]

const PROVIDER_DISPLAY: Record<ModelProvider, string> = {
  NVIDIA: 'NVIDIA NIM',
  Google: 'Google Gemini',
  Groq: 'Groq',
  Cloudflare: 'Cloudflare Workers AI',
  Cohere: 'Cohere',
  Requesty: 'Requesty.ai',
  Routeway: 'Routeway',
  TokenHarbor: 'Token Harbor',
  OpenAI: 'OpenAI',
  Anthropic: 'Anthropic',
  Meta: 'Meta',
  Amazon: 'Amazon',
  Tinker: 'Tinker',
  OpenRouter: 'OpenRouter',
  Local: 'Local (Ollama)'
}

export const ModelPopover: React.FC<ModelPopoverProps> = ({ onClose, placement = 'above' }) => {
  const {
    selectedModelId,
    availableModels,
    modelsLoading,
    refreshFreeModels,
    setSelectedModel,
    reasoningLevel,
    setReasoningLevel,
    fastMode,
    toggleFastMode,
    heavyPhysicsMode,
    toggleHeavyPhysicsMode,
    autoPlaytestQA,
    toggleAutoPlaytestQA,
    favoriteModels,
    toggleFavoriteModel
  } = useStudioStore()

  const [query, setQuery] = useState('')
  const [activeNavProvider, setActiveNavProvider] = useState<ModelProvider>('NVIDIA')
  const [hoveredRail, setHoveredRail] = useState<{
    provider: ModelProvider
    x: number
    y: number
    side: 'left' | 'right'
  } | null>(null)

  const listScrollRef = useRef<HTMLDivElement | null>(null)
  const groupRefs = useRef<Partial<Record<ModelProvider, HTMLDivElement | null>>>({})
  const railItemRefs = useRef<Partial<Record<ModelProvider, HTMLButtonElement | null>>>({})
  const selectedModelRef = useRef<HTMLButtonElement | null>(null)
  const hasAutoScrolledRef = useRef<boolean>(false)
  const suppressScrollSpyUntilRef = useRef<number>(0)

  useEffect(() => {
    refreshFreeModels(false)
  }, [refreshFreeModels])

  const modelList = availableModels.length > 0 ? availableModels : MODELS

  const selectedModel = useMemo(
    () => modelList.find((m) => m.id === selectedModelId) ?? modelList[0],
    [selectedModelId, modelList]
  )

  useEffect(() => {
    if (selectedModel?.provider) {
      setActiveNavProvider(selectedModel.provider)
    }
    if (!hasAutoScrolledRef.current && !query.trim()) {
      hasAutoScrolledRef.current = true
      suppressScrollSpyUntilRef.current = Date.now() + 350
      window.requestAnimationFrame(() => {
        selectedModelRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' })
        if (selectedModel?.provider) {
          railItemRefs.current[selectedModel.provider]?.scrollIntoView({ block: 'nearest' })
        }
      })
    }
  }, [selectedModel?.id, selectedModel?.provider, query])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return modelList
    return modelList.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.apiModelId.toLowerCase().includes(q)
    )
  }, [query, modelList])

  const providers = useMemo(() => {
    return PROVIDER_ORDER.map((p) => ({
      id: p,
      label: PROVIDER_DISPLAY[p],
      items: filtered.filter((m) => m.provider === p)
    })).filter((g) => g.items.length > 0)
  }, [filtered])

  const availableRailProviders = useMemo(
    () => PROVIDER_ORDER.filter((p) => modelList.some((m) => m.provider === p)),
    [modelList]
  )

  useEffect(() => {
    railItemRefs.current[activeNavProvider]?.scrollIntoView({ block: 'nearest' })
  }, [activeNavProvider])

  const handleJumpToProvider = (provider: ModelProvider) => {
    setActiveNavProvider(provider)
    suppressScrollSpyUntilRef.current = Date.now() + 450
    if (query.trim()) setQuery('')
    window.requestAnimationFrame(() => {
      const target = groupRefs.current[provider]
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    })
  }

  const handleListScroll = () => {
    if (Date.now() < suppressScrollSpyUntilRef.current) return
    const container = listScrollRef.current
    if (!container || providers.length === 0) return

    // Always highlight the last visible provider when scrolled to the bottom
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 8) {
      const last = providers[providers.length - 1]
      if (last) setActiveNavProvider(last.id)
      return
    }

    const containerTop = container.getBoundingClientRect().top
    let current = providers[0].id
    for (const g of providers) {
      const el = groupRefs.current[g.id]
      if (el && el.getBoundingClientRect().top - containerTop <= 36) {
        current = g.id
      }
    }
    setActiveNavProvider(current)
  }

  const reasoningIdx = REASONING_LEVELS.indexOf(reasoningLevel)
  const fillPercent = ((reasoningIdx + 1) / REASONING_LEVELS.length) * 100
  const isFav = favoriteModels.includes(selectedModel.id)

  return (
    <>
      {/* Click-outside backdrop */}
      <div className="fixed inset-0 z-40" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, y: placement === 'above' ? 8 : -8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: placement === 'above' ? 6 : -6, scale: 0.985 }}
        transition={{ duration: 0.14, ease: 'easeOut' }}
        className={`fixed sm:absolute left-3 sm:left-0 z-50 flex flex-row items-stretch sm:items-end gap-2 max-w-[calc(100vw-24px)] ${
          placement === 'above'
            ? 'bottom-[74px] sm:bottom-[calc(100%+10px)]'
            : 'top-[80px] sm:top-[calc(100%+10px)] sm:items-start'
        }`}
      >
        {/* Far-Left Company Icon Rail Box — clicking any logo scrolls right to that company */}
        <div
          className="w-[46px] max-h-[min(396px,calc(100vh-140px))] rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] py-2 px-1.5 flex flex-col items-center gap-1 overflow-y-auto no-scrollbar shrink-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
          {availableRailProviders.map((provider) => {
            const active = activeNavProvider === provider
            return (
              <button
                key={provider}
                ref={(el) => {
                  railItemRefs.current[provider] = el
                }}
                type="button"
                onClick={() => {
                  setHoveredRail(null)
                  handleJumpToProvider(provider)
                }}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const side = rect.left > 155 ? 'left' : 'right'
                  setHoveredRail({
                    provider,
                    x: side === 'left' ? rect.left - 8 : rect.right + 8,
                    y: rect.top + rect.height / 2,
                    side
                  })
                }}
                onMouseLeave={() => setHoveredRail(null)}
                className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-all shrink-0 border ${
                  active
                    ? 'bg-white/[0.14] border-white/[0.28] shadow-[0_0_12px_rgba(255,255,255,0.12)] opacity-100'
                    : 'border-transparent hover:bg-white/[0.06] opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={PROVIDER_ICONS[provider]}
                  alt={provider}
                  className="w-4 h-4 object-contain"
                />
              </button>
            )
          })}
          {hoveredRail &&
            createPortal(
              <div
                style={{
                  left: `${hoveredRail.x}px`,
                  top: `${hoveredRail.y}px`,
                  transform:
                    hoveredRail.side === 'left'
                      ? 'translate(-100%, -50%)'
                      : 'translate(0%, -50%)',
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)'
                }}
                className="pointer-events-none fixed z-[9999] px-2.5 py-1.5 rounded-[9px] border shadow-[0_12px_32px_rgba(0,0,0,0.7)] flex items-center gap-2 whitespace-nowrap"
              >
                <img
                  src={PROVIDER_ICONS[hoveredRail.provider]}
                  alt={hoveredRail.provider}
                  className="w-3.5 h-3.5 object-contain shrink-0"
                />
                <span className="text-[12px] font-medium text-[#F4F4F7]">
                  {PROVIDER_DISPLAY[hoveredRail.provider]}
                </span>
              </div>,
              document.body
            )}
        </div>

        {/* Center Pane: Searchable Provider Model List */}
        <div
          className="w-[270px] sm:w-[318px] max-w-[calc(100vw-86px)] max-h-[min(396px,calc(100vh-140px))] rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
          {/* Search Header */}
          <div
            className="h-[40px] px-3 flex items-center gap-2 border-b shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Search className="w-3.5 h-3.5 text-[#6D6D7A]" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models"
              className="flex-1 bg-transparent text-[12.5px] text-[#EDEDEF] placeholder:text-[#646470] outline-none"
            />
            <button
              onClick={() => refreshFreeModels(true)}
              title="Refresh live free models from OpenRouter"
              className="w-6 h-6 rounded flex items-center justify-center text-[#8E8E9B] hover:text-white transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${modelsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Model Groups */}
          <div
            ref={listScrollRef}
            onScroll={handleListScroll}
            className="flex-1 overflow-y-auto py-1.5 relative"
          >
            {providers.map((group) => (
              <div
                key={group.label}
                ref={(el) => {
                  groupRefs.current[group.id] = el
                }}
                className="mb-1.5 scroll-mt-1"
              >
                <div className="px-3 py-1 text-[11px] font-medium text-[#737380]">
                  {group.label}
                </div>
                {group.items.map((m) => {
                  const active = m.id === selectedModel.id
                  const isFreeBadge = m.badgeType === 'free' || m.badge === 'Free'
                  return (
                    <button
                      key={m.id}
                      ref={active ? selectedModelRef : undefined}
                      onClick={() => {
                        setSelectedModel(m.id)
                        setActiveNavProvider(m.provider)
                      }}
                      className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
                        active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.045]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-[4px] shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={m.iconUrl}
                            alt={m.provider}
                            className={
                              m.iconFit === 'cover'
                                ? 'w-full h-full object-cover rounded-[4px]'
                                : 'w-4 h-4 object-contain'
                            }
                          />
                        </span>
                        <span className="text-[12.5px] font-medium text-[#ECECF0] truncate">
                          {m.name}
                        </span>
                        {isFreeBadge && (
                          <span className="px-1.5 py-[1px] rounded-[5px] text-[10px] font-medium bg-[#143322] text-[#4ADE80] border border-[#22C55E]/25 flex items-center gap-1 shrink-0">
                            <Gift className="w-2.5 h-2.5" />
                            Free
                          </span>
                        )}
                      </div>
                      {m.pricing && !isFreeBadge && (
                        <span className="text-[11px] font-mono text-[#767684] shrink-0">
                          {m.pricing}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Right Pane: Model Inspector + Pixel-Dithered Reasoning Slider */}
        <div
          className="relative hidden md:block w-[276px] max-h-[min(420px,calc(100vh-140px))] overflow-y-auto rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
          {/* Dithered Cobalt Blue Top-Right Matrix Glow */}
          <div className="pointer-events-none absolute top-0 right-0 w-[180px] h-[88px] dither-accent-corner" />

          {/* Header */}
          <div className="relative p-3.5 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-[4px] flex items-center justify-center overflow-hidden">
                <img
                  src={selectedModel.iconUrl}
                  alt={selectedModel.provider}
                  className={
                    selectedModel.iconFit === 'cover'
                      ? 'w-full h-full object-cover rounded-[4px]'
                      : 'w-4 h-4 object-contain'
                  }
                />
              </span>
              <span className="text-[13.5px] font-semibold text-[#F4F4F7] tracking-[-0.01em]">
                {selectedModel.name}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[12px]">
              <span className="text-[#8E8E9B]">Context</span>
              <span className="font-mono font-semibold text-[#ECECF0]">
                {selectedModel.contextWindow}
              </span>
            </div>
          </div>

          {/* Reasoning Effort Slider + Game Dev Mode Toggles */}
          <div className="p-3.5 space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-[12px] mb-2">
                <span className="text-[#8E8E9B]">Reasoning</span>
                <span className="font-medium text-[#ECECF0]">{reasoningLevel}</span>
              </div>

              {/* Custom Pixel-Dithered Cobalt Slider */}
              <div className="relative h-[30px] rounded-[7px] bg-[#1F1F26] border border-white/[0.08] p-[3px] flex items-center">
                {/* Dithered active bar */}
                <div
                  className="h-full rounded-[5px] dither-slider-fill transition-all duration-150 relative flex items-center justify-end"
                  style={{ width: `${fillPercent}%` }}
                >
                  <div className="w-[14px] h-[22px] rounded-[4px] bg-[#F4F4F7] shadow-[0_1px_4px_rgba(0,0,0,0.45)] mr-[1px]" />
                </div>

                {/* Clickable detent stops */}
                <div className="absolute inset-0 grid grid-cols-4">
                  {REASONING_LEVELS.map((lvl, idx) => (
                    <button
                      key={lvl}
                      onClick={() => setReasoningLevel(lvl)}
                      title={`Reasoning: ${lvl}`}
                      className="h-full flex items-center justify-center cursor-pointer"
                    >
                      {idx > reasoningIdx && (
                        <span className="w-[1px] h-2 bg-white/[0.18] rounded-full" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2.5 pt-0.5">
              <ToggleRow
                icon={<Gauge className="w-3.5 h-3.5 text-[#8E8E9B]" />}
                label="Fast mode"
                checked={fastMode}
                onChange={toggleFastMode}
              />
              <ToggleRow
                icon={<Zap className="w-3.5 h-3.5 text-[#8E8E9B]" />}
                label="Heavy Physics"
                sublabel="PhysX 5 · CoACD"
                checked={heavyPhysicsMode}
                onChange={toggleHeavyPhysicsMode}
              />
              <ToggleRow
                icon={<ShieldCheck className="w-3.5 h-3.5 text-[#8E8E9B]" />}
                label="Auto-Playtest QA"
                sublabel="Vision loop"
                checked={autoPlaytestQA}
                onChange={toggleAutoPlaytestQA}
              />
            </div>

            <button
              onClick={() => toggleFavoriteModel(selectedModel.id)}
              className="w-full h-[32px] rounded-[7px] bg-[#1D1D23] hover:bg-[#25252D] border border-white/[0.08] flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#E5E5EC] transition-colors"
            >
              {isFav ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                  <span>In favorites</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to favorites</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  )
}

const ToggleRow: React.FC<{
  icon: React.ReactNode
  label: string
  sublabel?: string
  checked: boolean
  onChange: () => void
}> = ({ icon, label, sublabel, checked, onChange }) => (
  <button
    onClick={onChange}
    className="w-full flex items-center justify-between text-left group"
  >
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-[12.5px] text-[#E2E2E9] group-hover:text-white transition-colors">
        {label}
      </span>
    </div>
    <div className="flex items-center gap-2">
      {sublabel && <span className="text-[11px] text-[#6D6D7A]">{sublabel}</span>}
      <div
        className={`w-[30px] h-[17px] rounded-full p-[2px] transition-colors flex items-center ${
          checked ? 'justify-end' : 'justify-start bg-[#2A2A33]'
        }`}
        style={checked ? { backgroundColor: 'var(--accent)' } : undefined}
      >
        <div className="w-[13px] h-[13px] rounded-full bg-white shadow-sm" />
      </div>
    </div>
  </button>
)
