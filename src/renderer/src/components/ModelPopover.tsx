import React, { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Search,
  Layers,
  Gauge,
  Zap,
  ShieldCheck,
  Plus,
  Check,
  Gift
} from 'lucide-react'
import { MODELS, ReasoningLevel } from '../data/models'
import { useStudioStore } from '../store/useStudioStore'

interface ModelPopoverProps {
  onClose: () => void
  placement?: 'above' | 'below'
}

const REASONING_LEVELS: ReasoningLevel[] = ['Low', 'Medium', 'High', 'Max']

export const ModelPopover: React.FC<ModelPopoverProps> = ({ onClose, placement = 'above' }) => {
  const {
    selectedModelId,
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
  const [groupByProvider, setGroupByProvider] = useState(true)

  const selectedModel = useMemo(
    () => MODELS.find((m) => m.id === selectedModelId) ?? MODELS[0],
    [selectedModelId]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return MODELS
    return MODELS.filter(
      (m) => m.name.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q)
    )
  }, [query])

  const providers = useMemo(() => {
    if (!groupByProvider) return [['All Models', filtered] as const]
    const order: Array<typeof MODELS[number]['provider']> = [
      'OpenRouter',
      'Tinker',
      'Anthropic',
      'OpenAI',
      'Meta',
      'Amazon',
      'Local'
    ]
    return order
      .map((p) => [p, filtered.filter((m) => m.provider === p)] as const)
      .filter(([, list]) => list.length > 0)
  }, [filtered, groupByProvider])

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
        className={`absolute left-0 z-50 flex items-end gap-2.5 ${
          placement === 'above' ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)] items-start'
        }`}
      >
        {/* Left Pane: Searchable Provider Model List */}
        <div
          className="w-[332px] max-h-[396px] rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] flex flex-col overflow-hidden"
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
              onClick={() => setGroupByProvider((v) => !v)}
              className="flex items-center gap-1 text-[11.5px] text-[#8E8E9B] hover:text-white transition-colors"
            >
              <Layers className="w-3 h-3" />
              <span>By provider</span>
            </button>
          </div>

          {/* Model Groups */}
          <div className="flex-1 overflow-y-auto py-1.5">
            {providers.map(([groupName, items]) => (
              <div key={groupName} className="mb-1.5">
                <div className="px-3 py-1 text-[11px] font-medium text-[#737380]">
                  {groupName}
                </div>
                {items.map((m) => {
                  const active = m.id === selectedModel.id
                  return (
                    <button
                      key={m.id}
                      onClick={() => setSelectedModel(m.id)}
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
                        {m.badge && (
                          <span className="px-1.5 py-[1px] rounded-[5px] text-[10px] font-medium bg-[#143322] text-[#4ADE80] border border-[#22C55E]/25 flex items-center gap-1 shrink-0">
                            <Gift className="w-2.5 h-2.5" />
                            {m.badge}
                          </span>
                        )}
                      </div>
                      {m.pricing && (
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

        {/* Right Pane: Model Inspector + Pixel-Dithered Reasoning Slider (Exact Screenshot 2) */}
        <div
          className="relative w-[292px] rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] overflow-hidden"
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
