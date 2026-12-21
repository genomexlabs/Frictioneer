import React, { useMemo, useState } from 'react'
import { BarChart3, ChevronDown } from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { MODELS } from '../data/models'

const MODEL_COLORS = ['#3B82F6', '#10B981', '#A855F7', '#F59E0B', '#EC4899', '#06B6D4']
const MODEL_DARK_SIDES = ['#1D4ED8', '#047857', '#7E22CE', '#B45309', '#BE185D', '#0E7490']

function formatCompactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return `${Math.round(n)}`
}

function toDayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`
}

function formatDayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  })
}

function formatDayFull(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  })
}

function describeArcPath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  const span = Math.min(endAngle - startAngle, Math.PI * 1.9999)
  const end = startAngle + span
  const x1 = cx + r * Math.cos(startAngle)
  const y1 = cy + r * Math.sin(startAngle)
  const x2 = cx + r * Math.cos(end)
  const y2 = cy + r * Math.sin(end)
  const largeArc = span > Math.PI ? 1 : 0
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`
}

interface DayBucket {
  key: string
  label: string
  totalTokens: number
  prompts: number
  byModel: Record<string, number>
}

export const UsageSettingsPanel: React.FC = () => {
  const { threads, availableModels, selectedModelId } = useStudioStore()
  const [metricMode, setMetricMode] = useState<'tokens' | 'dollars'>('tokens')
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null)
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null)
  const [pieTooltipPos, setPieTooltipPos] = useState<{ x: number; y: number } | null>(null)
  const [hoveredCell, setHoveredCell] = useState<{
    key: string
    prompts: number
    tokens: number
    x: number
    y: number
  } | null>(null)

  const activeModelName = useMemo(() => {
    const list = availableModels.length > 0 ? availableModels : MODELS
    return list.find((m) => m.id === selectedModelId)?.apiModelId || selectedModelId || 'frictioneer-agent'
  }, [availableModels, selectedModelId])

  const analytics = useMemo(() => {
    const now = new Date()
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())

    const dayMap = new Map<string, { tokens: number; prompts: number; byModel: Record<string, number> }>()
    let totalTokens = 0
    let totalRuns = 0
    const periodByModel: Record<string, number> = {}

    for (const t of threads) {
      const threadTokens = Math.max(0, t.tokensUsed || 0)
      const assistantMsgs = t.messages.filter((m) => m.role === 'assistant')
      const userMsgs = t.messages.filter((m) => m.role === 'user')
      const perMsgTokens =
        assistantMsgs.length > 0 ? Math.round(threadTokens / assistantMsgs.length) : threadTokens

      totalTokens += threadTokens
      totalRuns += Math.max(userMsgs.length, assistantMsgs.length)

      const modelKey = t.captainId || activeModelName
      if (threadTokens > 0) {
        periodByModel[modelKey] = (periodByModel[modelKey] || 0) + threadTokens
      }

      if (assistantMsgs.length > 0) {
        for (const msg of assistantMsgs) {
          const ts = msg.createdAtMs || t.updatedAtMs || Date.now()
          const dk = toDayKey(ts)
          const cur = dayMap.get(dk) || { tokens: 0, prompts: 0, byModel: {} }
          const add =
            perMsgTokens > 0 ? perMsgTokens : Math.max(20, Math.round((msg.content || '').length / 4))
          cur.tokens += add
          cur.prompts += 1
          cur.byModel[modelKey] = (cur.byModel[modelKey] || 0) + add
          dayMap.set(dk, cur)
        }
      } else if (userMsgs.length > 0) {
        const dk = toDayKey(t.updatedAtMs || Date.now())
        const cur = dayMap.get(dk) || { tokens: 0, prompts: 0, byModel: {} }
        cur.prompts += userMsgs.length
        dayMap.set(dk, cur)
      }
    }

    // 28 days for a wider, cleaner bar chart
    const bars: DayBucket[] = []
    for (let i = 27; i >= 0; i--) {
      const ms = todayUtc - i * 86_400_000
      const key = toDayKey(ms)
      const entry = dayMap.get(key)
      bars.push({
        key,
        label: formatDayShort(key),
        totalTokens: entry?.tokens || 0,
        prompts: entry?.prompts || 0,
        byModel: entry?.byModel || {}
      })
    }

    // Full-width 36-week contribution heatmap with month headers on top
    const totalCols = 36
    const heatmapCols: Array<{
      monthLabel: string
      cells: Array<{ key: string; prompts: number; tokens: number; level: 0 | 1 | 2 | 3 | 4 }>
    }> = []
    const startMs = todayUtc - (totalCols * 7 - 1) * 86_400_000
    let lastMonth = -1
    for (let c = 0; c < totalCols; c++) {
      const firstCellDate = new Date(startMs + c * 7 * 86_400_000)
      const m = firstCellDate.getUTCMonth()
      const monthLabel =
        m !== lastMonth
          ? firstCellDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
          : ''
      lastMonth = m

      const cells: Array<{ key: string; prompts: number; tokens: number; level: 0 | 1 | 2 | 3 | 4 }> = []
      for (let r = 0; r < 7; r++) {
        const ms = startMs + (c * 7 + r) * 86_400_000
        const key = toDayKey(ms)
        const entry = dayMap.get(key)
        const prompts = entry?.prompts || 0
        const tokens = entry?.tokens || 0
        const level: 0 | 1 | 2 | 3 | 4 =
          prompts === 0 && tokens === 0
            ? 0
            : prompts >= 12 || tokens >= 120_000
            ? 4
            : prompts >= 6 || tokens >= 50_000
            ? 3
            : prompts >= 3 || tokens >= 15_000
            ? 2
            : 1
        cells.push({ key, prompts, tokens, level })
      }
      heatmapCols.push({ monthLabel, cells })
    }

    const modelList = Object.entries(periodByModel).sort((a, b) => b[1] - a[1])
    const colorMap: Record<string, string> = {}
    const darkMap: Record<string, string> = {}
    modelList.forEach(([name], idx) => {
      colorMap[name] = MODEL_COLORS[idx % MODEL_COLORS.length]
      darkMap[name] = MODEL_DARK_SIDES[idx % MODEL_DARK_SIDES.length]
    })

    const maxBarTokens = Math.max(1000, ...bars.map((b) => b.totalTokens))
    const rangeStart = formatDayShort(bars[0].key)
    const rangeEnd = formatDayShort(bars[bars.length - 1].key)

    return {
      totalTokens,
      totalRuns,
      bars,
      heatmapCols,
      modelList,
      colorMap,
      darkMap,
      maxBarTokens,
      rangeLabel: `${rangeStart} – ${rangeEnd} · UTC · Today is partial`
    }
  }, [threads, activeModelName])

  const activeDay = hoveredDayIdx !== null ? analytics.bars[hoveredDayIdx] : null
  const displayBreakdown = useMemo(() => {
    if (activeDay) {
      const entries = Object.entries(activeDay.byModel).sort((a, b) => b[1] - a[1])
      const sum = entries.reduce((acc, [, v]) => acc + v, 0)
      return { heading: `${formatDayFull(activeDay.key)} · UTC`, sum, entries }
    }
    const sum = analytics.modelList.reduce((acc, [, v]) => acc + v, 0)
    return { heading: 'This period', sum, entries: analytics.modelList }
  }, [activeDay, analytics.modelList])

  // Build 3D Pie Chart slices
  const pieSlices = useMemo(() => {
    const total = analytics.modelList.reduce((acc, [, v]) => acc + v, 0)
    if (total <= 0) return []
    let angle = -Math.PI / 2
    return analytics.modelList.map(([name, tokens]) => {
      const pct = tokens / total
      const startAngle = angle
      const endAngle = angle + pct * Math.PI * 2
      const midAngle = (startAngle + endAngle) / 2
      angle = endAngle
      return {
        name,
        tokens,
        pct: Math.round(pct * 100),
        startAngle,
        endAngle,
        midAngle,
        color: analytics.colorMap[name] || MODEL_COLORS[0],
        darkColor: analytics.darkMap[name] || MODEL_DARK_SIDES[0]
      }
    })
  }, [analytics.modelList, analytics.colorMap, analytics.darkMap])

  const levelBg = (lvl: 0 | 1 | 2 | 3 | 4) => {
    switch (lvl) {
      case 0:
        return '#1A1C21'
      case 1:
        return '#0E4429'
      case 2:
        return '#006D32'
      case 3:
        return '#26A641'
      case 4:
        return '#39D353'
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-[24px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">Usage</h1>
        <p className="text-[13px] text-[#8A8A96] mt-1.5">
          Local token consumption, model breakdown, and daily build activity across your workspace.
        </p>
      </div>

      {/* Top 3 KPI Metrics — open, boxless, spacious */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 pb-8 border-b border-white/[0.07]">
        <div>
          <div className="text-[34px] font-semibold text-[#F4F4F7] tracking-tight tabular-nums">
            $0.00
          </div>
          <div className="text-[13px] text-[#C8CAD2] font-medium mt-1">Cost so far this period</div>
          <div className="text-[12px] text-[#70727E] mt-1">
            Free / BYOK mode · spend stays at $0.00
          </div>
        </div>
        <div>
          <div className="text-[34px] font-semibold text-[#F4F4F7] tracking-tight tabular-nums">
            {formatCompactTokens(analytics.totalTokens)}
          </div>
          <div className="text-[13px] text-[#C8CAD2] font-medium mt-1">Tokens this period</div>
          <div className="text-[12px] text-[#70727E] mt-1">$0.00 in platform billing</div>
        </div>
        <div>
          <div className="text-[34px] font-semibold text-[#F4F4F7] tracking-tight tabular-nums">
            {analytics.totalRuns}
          </div>
          <div className="text-[13px] text-[#C8CAD2] font-medium mt-1">Agent runs logged</div>
          <div className="text-[12px] text-[#70727E] mt-1">
            Across {threads.length} {threads.length === 1 ? 'conversation' : 'conversations'}
          </div>
        </div>
      </div>

      {/* Full-Width Bar Graph (no box, breakdown placed underneath) */}
      <section className="space-y-5 pb-8 border-b border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#E8E9EF]">
            <BarChart3 className="w-4 h-4 text-[#5EEAD4]" />
            <span>{metricMode === 'dollars' ? 'Dollar spend' : 'Daily token usage'}</span>
          </div>
          <button
            type="button"
            onClick={() => setMetricMode((m) => (m === 'tokens' ? 'dollars' : 'tokens'))}
            className="h-[28px] px-3 rounded-full border border-white/[0.12] hover:bg-white/[0.05] text-[12px] text-[#D0D2DA] flex items-center gap-1.5 transition-colors"
          >
            <span>Show {metricMode === 'tokens' ? 'Tokens' : 'Dollars'}</span>
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>
          <span className="text-[12px] text-[#787A86] ml-auto">
            {activeDay ? `${formatDayFull(activeDay.key)} · UTC` : analytics.rangeLabel}
          </span>
        </div>

        <div className="text-[26px] font-semibold text-[#F4F4F7] tabular-nums">
          {metricMode === 'dollars'
            ? '$0.00'
            : formatCompactTokens(activeDay ? activeDay.totalTokens : analytics.totalTokens)}
        </div>

        <div className="relative h-[260px] pl-14 flex items-end">
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const label =
              metricMode === 'dollars'
                ? '$0.00'
                : formatCompactTokens(Math.round(analytics.maxBarTokens * frac))
            return (
              <div
                key={frac}
                className="absolute left-0 right-0 flex items-center pointer-events-none"
                style={{ bottom: `${frac * 100}%` }}
              >
                <span className="w-11 text-right pr-2.5 text-[11px] font-mono text-[#6E707C]">
                  {label}
                </span>
                <div className="flex-1 border-t border-dashed border-white/[0.08]" />
              </div>
            )
          })}

          <div className="relative z-10 flex-1 h-full flex items-end gap-[6px] pt-2">
            {analytics.bars.map((day, idx) => {
              const isHovered = hoveredDayIdx === idx
              const ratio =
                metricMode === 'dollars'
                  ? 0
                  : day.totalTokens > 0
                  ? Math.max(0.04, day.totalTokens / analytics.maxBarTokens)
                  : 0
              const entries = Object.entries(day.byModel).sort((a, b) => b[1] - a[1])

              return (
                <div
                  key={day.key}
                  onMouseEnter={() => setHoveredDayIdx(idx)}
                  onMouseLeave={() => setHoveredDayIdx(null)}
                  className="relative flex-1 h-full flex flex-col justify-end items-center cursor-crosshair"
                >
                  {isHovered && (
                    <div className="absolute inset-0 -mx-[2px] bg-white/[0.055] pointer-events-none rounded-t-[6px]" />
                  )}

                  {ratio > 0 && (
                    <div
                      className="w-full max-w-[30px] rounded-t-[5px] overflow-hidden flex flex-col-reverse relative z-10 transition-all duration-150 shadow-[0_0_18px_rgba(59,130,246,0.18)]"
                      style={{ height: `${Math.round(ratio * 100)}%` }}
                    >
                      {entries.map(([mName, mTokens]) => {
                        const segPct = day.totalTokens > 0 ? (mTokens / day.totalTokens) * 100 : 100
                        const baseColor = analytics.colorMap[mName] || MODEL_COLORS[0]
                        return (
                          <div
                            key={mName}
                            style={{
                              height: `${segPct}%`,
                              background: `linear-gradient(180deg, ${baseColor} 0%, ${baseColor}CC 100%)`
                            }}
                          />
                        )
                      })}
                    </div>
                  )}

                  {isHovered && (
                    <div
                      className={`pointer-events-none absolute z-30 bottom-[45%] ${
                        idx > analytics.bars.length - 8 ? 'right-full mr-2.5' : 'left-full ml-2.5'
                      } min-w-[230px] rounded-[10px] bg-[#16181E] border border-white/[0.14] shadow-[0_16px_42px_rgba(0,0,0,0.8)] px-3.5 py-3 text-[12px]`}
                    >
                      <div className="text-[#C8CAD2] font-semibold mb-2">
                        {formatDayFull(day.key)} · UTC
                      </div>
                      {entries.length === 0 ? (
                        <div className="text-[#787A86]">No activity</div>
                      ) : (
                        <div className="space-y-1.5">
                          {entries.map(([mName, mTokens]) => (
                            <div key={mName} className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: analytics.colorMap[mName] || MODEL_COLORS[0] }}
                                />
                                <span className="text-[#E4E6EE] truncate max-w-[145px]">{mName}</span>
                              </div>
                              <span className="font-mono text-[#F4F4F7] shrink-0">
                                {metricMode === 'dollars' ? '$0.00' : formatCompactTokens(mTokens)}
                              </span>
                            </div>
                          ))}
                          <div className="pt-1.5 mt-1.5 border-t border-white/[0.08] flex items-center justify-between text-[#8C8E9B]">
                            <span>Runs</span>
                            <span className="font-mono text-[#D4D6DE]">{day.prompts}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="pl-14 flex items-center justify-between text-[11px] font-mono text-[#6E707C]">
          <span>{analytics.bars[0].label}</span>
          <span>{analytics.bars[9].label}</span>
          <span>{analytics.bars[18].label}</span>
          <span>{analytics.bars[analytics.bars.length - 1].label}</span>
        </div>

        {/* Model Breakdown placed cleanly UNDER the bar graph */}
        <div className="pt-4">
          <div className="flex items-center justify-between text-[12px] mb-3">
            <span className="font-semibold text-[#D6D8E0]">By model</span>
            <span className="text-[#787A86]">{displayBreakdown.heading}</span>
          </div>
          {displayBreakdown.entries.length === 0 ? (
            <div className="text-[12.5px] text-[#70727E]">No model usage recorded yet.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2.5">
              {displayBreakdown.entries.map(([mName, mTokens]) => {
                const pct =
                  displayBreakdown.sum > 0 ? Math.round((mTokens / displayBreakdown.sum) * 100) : 0
                return (
                  <div
                    key={mName}
                    className="flex items-center gap-2.5 py-1.5 border-b border-white/[0.05] text-[12.5px]"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: analytics.colorMap[mName] || MODEL_COLORS[0] }}
                    />
                    <span className="text-[#D4D6DE] truncate flex-1">{mName}</span>
                    <span className="text-[#787A86] tabular-nums">{pct}%</span>
                    <span className="font-mono text-[#F4F4F7] tabular-nums w-14 text-right">
                      {metricMode === 'dollars' ? '$0.00' : formatCompactTokens(mTokens)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Interactive 3D Pie Chart — slices lift UP on hover with custom floating tooltip */}
      <section className="space-y-4 pb-8 border-b border-white/[0.07]">
        <div>
          <h2 className="text-[14px] font-semibold text-[#E8E9EF]">Model distribution</h2>
          <p className="text-[12px] text-[#7E808C] mt-0.5">
            Hover any slice to lift it and inspect exact token share.
          </p>
        </div>

        {pieSlices.length === 0 ? (
          <div className="text-[12.5px] text-[#70727E] py-6">
            Start a conversation to populate the 3D model chart.
          </div>
        ) : (
          <div className="flex flex-col md:flex-row items-center gap-10 py-2">
            <div
              className="relative shrink-0"
              style={{ width: 290, height: 220, perspective: '800px' }}
              onMouseMove={(e) => setPieTooltipPos({ x: e.clientX, y: e.clientY })}
              onMouseLeave={() => {
                setHoveredSlice(null)
                setPieTooltipPos(null)
              }}
            >
              <svg
                viewBox="0 0 280 210"
                className="w-full h-full overflow-visible"
                style={{ transform: 'rotateX(48deg)' }}
              >
                {/* Render non-hovered slices first, then hovered slice LAST so its 3D wedge never clips behind neighbors */}
                {[...pieSlices]
                  .sort((a, b) => (a.name === hoveredSlice ? 1 : b.name === hoveredSlice ? -1 : 0))
                  .map((sl) => {
                    const isHov = hoveredSlice === sl.name
                    const liftY = isHov ? -18 : 0
                    const popX = isHov ? Math.cos(sl.midAngle) * 5 : 0
                    const popY = isHov ? Math.sin(sl.midAngle) * 4 : 0
                    return (
                      <g
                        key={sl.name}
                        onMouseEnter={() => setHoveredSlice(sl.name)}
                        className="cursor-pointer"
                        style={{
                          transform: `translate(${popX}px, ${popY + liftY}px)`,
                          filter: isHov
                            ? 'brightness(1.14) drop-shadow(0 16px 20px rgba(0,0,0,0.7))'
                            : 'none',
                          transition:
                            'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), filter 180ms ease'
                        }}
                      >
                        {[18, 15, 12, 9, 6, 3].map((depth) => (
                          <path
                            key={`${sl.name}-d-${depth}`}
                            d={describeArcPath(140, 100 + depth, 92, sl.startAngle, sl.endAngle)}
                            fill={sl.darkColor}
                          />
                        ))}
                        <path
                          d={describeArcPath(140, 100, 92, sl.startAngle, sl.endAngle)}
                          fill={sl.color}
                          stroke="#0B0C0F"
                          strokeWidth="1.5"
                        />
                      </g>
                    )
                  })}
              </svg>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {pieSlices.map((sl) => {
                const isHov = hoveredSlice === sl.name
                return (
                  <div
                    key={sl.name}
                    onMouseEnter={() => setHoveredSlice(sl.name)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className={`flex items-center justify-between gap-4 py-2 border-b border-white/[0.05] cursor-pointer transition-colors ${
                      isHov ? 'text-white' : 'text-[#C8CAD2]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: sl.color }}
                      />
                      <span className="text-[13px] font-medium truncate">{sl.name}</span>
                    </div>
                    <div className="flex items-center gap-4 font-mono text-[12px] shrink-0">
                      <span className="text-[#888A96]">{sl.pct}%</span>
                      <span className="text-[#F4F4F7] w-16 text-right">
                        {formatCompactTokens(sl.tokens)}
                      </span>
                      <span className="text-[#5EEAD4] w-12 text-right">$0.00</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Custom floating hover tooltip for 3D pie slice */}
        {hoveredSlice && pieTooltipPos && (() => {
          const sl = pieSlices.find((s) => s.name === hoveredSlice)
          if (!sl) return null
          return (
            <div
              className="pointer-events-none fixed z-[9999] -translate-x-1/2 -translate-y-full px-3.5 py-2.5 rounded-[10px] bg-[#16181E] border border-white/[0.15] shadow-[0_14px_38px_rgba(0,0,0,0.82)] text-[12px] whitespace-nowrap"
              style={{ left: pieTooltipPos.x, top: pieTooltipPos.y - 16 }}
            >
              <div className="flex items-center gap-2 font-semibold text-[#F4F4F7]">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sl.color }} />
                <span>{sl.name}</span>
              </div>
              <div className="text-[#A4A6B2] font-mono mt-1">
                {formatCompactTokens(sl.tokens)} tokens · {sl.pct}% · $0.00
              </div>
            </div>
          )
        })()}
      </section>

      {/* Full-Width GitHub-Style Contribution Activity Graph (labels on top, no box) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[14px] font-semibold text-[#E8E9EF]">
              Contribution activity (last 36 weeks)
            </h2>
            <p className="text-[12px] text-[#7E808C] mt-0.5">
              Hover any square to see runs and tokens for that day.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#787A86]">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="w-[12px] h-[12px] rounded-[3px]"
                style={{ backgroundColor: levelBg(lvl) }}
              />
            ))}
            <span>More</span>
          </div>
        </div>

        {/* Full-width grid stretching edge-to-edge */}
        <div className="w-full pt-1">
          <div
            className="grid gap-[4px] w-full"
            style={{ gridTemplateColumns: `repeat(${analytics.heatmapCols.length}, minmax(0, 1fr))` }}
          >
            {analytics.heatmapCols.map((col, cIdx) => (
              <div key={cIdx} className="flex flex-col gap-[4px] min-w-0">
                <div className="h-[16px] text-[10px] font-mono text-[#787A86] leading-none truncate">
                  {col.monthLabel}
                </div>
                {col.cells.map((cell) => (
                  <div
                    key={cell.key}
                    onMouseEnter={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect()
                      setHoveredCell({
                        key: cell.key,
                        prompts: cell.prompts,
                        tokens: cell.tokens,
                        x: rect.left + rect.width / 2,
                        y: rect.top - 8
                      })
                    }}
                    onMouseLeave={() => setHoveredCell(null)}
                    className="w-full aspect-square rounded-[3px] transition-transform hover:scale-125 hover:ring-1 hover:ring-white/50 cursor-pointer"
                    style={{ backgroundColor: levelBg(cell.level) }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {hoveredCell && (
          <div
            className="pointer-events-none fixed z-[9999] -translate-x-1/2 -translate-y-full px-3 py-1.5 rounded-[8px] bg-[#16181E] border border-white/[0.15] shadow-[0_12px_32px_rgba(0,0,0,0.8)] text-[11.5px] whitespace-nowrap"
            style={{ left: `${hoveredCell.x}px`, top: `${hoveredCell.y}px` }}
          >
            <span className="font-semibold text-[#F4F4F7]">{formatDayFull(hoveredCell.key)}</span>
            <span className="text-[#9A9CA8] ml-2">
              {hoveredCell.prompts} {hoveredCell.prompts === 1 ? 'run' : 'runs'} ·{' '}
              {formatCompactTokens(hoveredCell.tokens)} tokens
            </span>
          </div>
        )}
      </section>
    </div>
  )
}
