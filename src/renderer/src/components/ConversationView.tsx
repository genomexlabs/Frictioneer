import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Monitor,
  Plus,
  MoreHorizontal,
  PanelRight,
  Box,
  Layers,
  Code2,
  Compass,
  Loader2,
  Terminal as TerminalIcon,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  GitCommitHorizontal,
  Brain,
  Maximize2,
  Search,
  ShieldCheck,
  AlertCircle
} from 'lucide-react'
import {
  useStudioStore,
  SubTabKind,
  AgentTimelineStep,
  WrittenFileRecord
} from '../store/useStudioStore'
import { Composer } from './Composer'
import { LiveViewport } from './LiveViewport'
import { TerminalPane } from './TerminalPane'
import { FileViewerPane } from './FileViewerPane'
import { RightPaneLauncher } from './RightPaneLauncher'
import { AssetStudio } from './AssetStudio'
import { CodeWorkspace } from './CodeWorkspace'
import { MarkdownText } from './MarkdownText'
import { Tooltip } from './Tooltip'

const AgentStepRow: React.FC<{
  step: AgentTimelineStep
  onOpenFile: (f: WrittenFileRecord) => void
}> = ({ step, onOpenFile }) => {
  const [expanded, setExpanded] = useState(false)

  if (step.kind === 'thought' && step.text) {
    return <ThoughtAccordion reasoning={step.text} durationSec={step.durationSec} />
  }

  // Write / Edit file row — clicking opens the file in right-sidebar FileViewerPane
  if (step.file && (step.toolName === 'write_file' || step.toolName === 'edit_file')) {
    const fileName = step.file.relativePath.split('/').pop() || step.file.relativePath
    return (
      <button
        onClick={() => onOpenFile(step.file!)}
        className="flex items-center gap-2 text-[12.5px] text-[#8E8E96] hover:text-white group transition-colors"
      >
        <GitCommitHorizontal className="w-3.5 h-3.5 text-[#6E6E76] shrink-0" />
        <span>{step.toolName === 'edit_file' ? 'Edited' : 'Wrote'}</span>
        <span className="font-mono text-[#5EEAD4] group-hover:underline">{fileName}</span>
        <span className="font-mono text-[11.5px] text-[#4ADE80]">+{step.file.addedLines}</span>
        <span className="font-mono text-[11.5px] text-[#F87171]/80">
          -{step.file.removedLines || 0}
        </span>
      </button>
    )
  }

  // Read file row — clicking opens the read file right in FileViewerPane!
  if (step.file && step.toolName === 'read_file') {
    const fileName = step.file.relativePath.split('/').pop() || step.file.relativePath
    return (
      <button
        onClick={() => onOpenFile(step.file!)}
        className="flex items-center gap-2 text-[12px] text-[#84848C] hover:text-white group transition-colors"
      >
        <Code2 className="w-3.5 h-3.5 text-[#787880] shrink-0" />
        <span>Read</span>
        <span className="font-mono text-[#5EEAD4] group-hover:underline">{fileName}</span>
        {step.detail && <span className="font-mono text-[11px] text-[#64646C]">· {step.detail}</span>}
      </button>
    )
  }

  const isRunning = step.status === 'running'
  const isError = step.status === 'error'
  const hasInspector = Boolean(step.argsSummary || step.outputPreview)

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => hasInspector && setExpanded((v) => !v)}
        className={`flex items-center gap-2 text-[12px] text-left transition-colors ${
          hasInspector ? 'hover:text-white cursor-pointer' : 'cursor-default'
        } text-[#84848C]`}
      >
        {isRunning ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4] shrink-0" />
        ) : isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
        ) : step.toolName === 'search_codebase' ? (
          <Search className="w-3.5 h-3.5 text-[#787880] shrink-0" />
        ) : step.toolName === 'verify_csharp' ? (
          <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
        ) : (
          <TerminalIcon className="w-3.5 h-3.5 text-[#787880] shrink-0" />
        )}
        <span className={isError ? 'text-[#F87171]' : 'text-[#A4A4AE]'}>{step.label}</span>
        {step.detail && (
          <span className="font-mono text-[11px] text-[#64646C] truncate max-w-[260px]">
            · {step.detail}
          </span>
        )}
        {hasInspector &&
          (expanded ? (
            <ChevronDown className="w-3 h-3 opacity-65 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 opacity-65 shrink-0" />
          ))}
      </button>

      {expanded && hasInspector && (
        <div className="ml-5 rounded-[8px] border border-white/[0.07] bg-[#0D0D0E] p-2.5 font-mono text-[11px] space-y-1.5 max-w-[680px]">
          {step.argsSummary && <div className="text-[#5EEAD4]">{step.argsSummary}</div>}
          {step.outputPreview && (
            <pre className="text-[#A4A4AE] whitespace-pre-wrap break-words max-h-[180px] overflow-y-auto leading-relaxed">
              {step.outputPreview}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}

const WorkingIndicator: React.FC<{
  startedAt?: number
  liveStatus?: string
  steps?: AgentTimelineStep[]
  onOpenFile: (f: WrittenFileRecord) => void
}> = ({ startedAt, liveStatus, steps, onOpenFile }) => {
  const [sec, setSec] = useState(0)

  useEffect(() => {
    const base = startedAt || Date.now()
    const id = setInterval(() => {
      setSec(Math.max(0, Math.floor((Date.now() - base) / 1000)))
    }, 500)
    return () => clearInterval(id)
  }, [startedAt])

  return (
    <div className="space-y-2 select-none py-1">
      <div className="inline-flex items-center gap-2 text-[12.5px] text-[#848490]">
        <span>{sec > 0 ? `Working for ${sec}s` : 'Working'}</span>
        <span className="grid grid-cols-3 gap-[2px] w-[11px] h-[11px]">
          {Array.from({ length: 9 }).map((_, i) => (
            <span
              key={i}
              className="w-[2.5px] h-[2.5px] rounded-[0.5px] bg-[#8E8E9E] animate-pulse"
              style={{ animationDelay: `${(i % 4) * 140}ms` }}
            />
          ))}
        </span>
        {liveStatus && <span className="text-[11.5px] text-[#6E6E78]">· {liveStatus}</span>}
      </div>

      {steps && steps.length > 0 && (
        <div className="space-y-1.5 pt-0.5">
          {steps.map((st) => (
            <AgentStepRow key={st.id} step={st} onOpenFile={onOpenFile} />
          ))}
        </div>
      )}
    </div>
  )
}

const ThoughtAccordion: React.FC<{ reasoning: string; durationSec?: number }> = ({
  reasoning,
  durationSec
}) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[12.5px] text-[#848492] hover:text-[#D8D8E2] transition-colors"
      >
        <Brain className="w-3.5 h-3.5 text-[#787886]" />
        <span>Thought{durationSec ? ` for ${durationSec}s` : ''}</span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
        )}
      </button>

      {open && (
        <div className="pl-3.5 ml-1.5 border-l border-white/[0.1] text-[12.5px] text-[#9A9AA8] leading-relaxed whitespace-pre-wrap">
          {reasoning}
        </div>
      )}
    </div>
  )
}

export const ConversationView: React.FC = () => {
  const {
    threads,
    activeThreadId,
    activeSubTab,
    setActiveSubTab,
    rightPaneOpen,
    toggleRightPane,
    viewportSplitOpen,
    toggleViewportSplit,
    terminalOpen,
    toggleTerminalOpen,
    viewportActive,
    terminalActive,
    inspectedFile,
    openInspectedFile,
    closeInspectedFile,
    activeProject,
    activeTasks,
    composerJustDropped,
    clearComposerDrop
  } = useStudioStore()

  const [tasksPopoverOpen, setTasksPopoverOpen] = useState(false)
  const [hoveredTurnId, setHoveredTurnId] = useState<string | null>(null)
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null)
  const [scrollTurnIdx, setScrollTurnIdx] = useState<number>(-1)
  const chatScrollRef = useRef<HTMLDivElement | null>(null)
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null)
  const autoFollowRef = useRef<boolean>(true)
  const prevLastUserIdRef = useRef<string | null>(null)
  const prevThreadIdRef = useRef<string | null>(null)

  const runningCount = activeTasks.filter((t) => t.status === 'running').length
  const waitingCount = activeTasks.filter((t) => t.status === 'waiting').length
  const taskPillLabel = [
    runningCount > 0 ? `${runningCount} running` : null,
    waitingCount > 0 ? `${waitingCount} waiting` : null
  ]
    .filter(Boolean)
    .join(', ')

  const thread = threads.find((t) => t.id === activeThreadId) ?? threads[0]

  const subTabs: Array<{ id: SubTabKind; label: string; icon?: React.ReactNode }> = [
    { id: 'main', label: thread?.title || 'Thread', icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: 'side', label: 'New side thread' },
    { id: 'viewport', label: 'Live Viewport', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'assets', label: '3D Assets', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'code', label: 'C# Code', icon: <Code2 className="w-3.5 h-3.5" /> }
  ]

  const isChatTab = activeSubTab === 'main' || activeSubTab === 'side'
  const messages = thread ? (activeSubTab === 'side' ? thread.sideMessages : thread.messages) : []
  const hasRightTools = viewportSplitOpen || terminalOpen || Boolean(inspectedFile)

  const turns: Array<{ id: string; prompt: string; reply: string }> = []
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (m.role === 'user') {
      const next = messages[i + 1]
      const replyText =
        next && next.role === 'assistant'
          ? next.isPending
            ? 'Working…'
            : next.content.replace(/[`*_#]/g, '').trim()
          : ''
      turns.push({
        id: m.id,
        prompt: m.content.trim(),
        reply: replyText || 'Waiting for response…'
      })
    }
  }

  const jumpToTurn = (id: string, index: number) => {
    setActiveTurnId(id)
    setScrollTurnIdx(index)
    const el = msgRefs.current[id]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleChatScroll = () => {
    const container = chatScrollRef.current
    if (!container) return

    // Pause auto-follow if the user scrolled up away from the bottom
    const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
    autoFollowRef.current = distFromBottom < 110

    if (turns.length === 0) return
    const containerTop = container.getBoundingClientRect().top
    let bestIdx = 0
    let bestDist = Infinity
    for (let i = 0; i < turns.length; i++) {
      const el = msgRefs.current[turns[i].id]
      if (!el) continue
      const dist = Math.abs(el.getBoundingClientRect().top - containerTop - 60)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = i
      }
    }
    setScrollTurnIdx(bestIdx)
    setActiveTurnId(turns[bestIdx]?.id ?? null)
  }

  // Find index of the latest user prompt so we can give the latest turn full-viewport room
  let lastUserIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      lastUserIdx = i
      break
    }
  }
  const lastUserMsgId = lastUserIdx >= 0 ? messages[lastUserIdx].id : null
  const lastMsg = messages[messages.length - 1]
  const lastMsgSignal = lastMsg
    ? `${lastMsg.id}:${lastMsg.isPending ? 1 : 0}:${lastMsg.steps?.length || 0}:${lastMsg.content.length}:${lastMsg.liveStatus || ''}`
    : ''

  // On thread switch or new user prompt: scroll so newest prompt sits cleanly at top-right
  useEffect(() => {
    if (!isChatTab || !lastUserMsgId || !thread) return
    const threadChanged = prevThreadIdRef.current !== thread.id
    const newPromptArrived = prevLastUserIdRef.current !== lastUserMsgId

    prevThreadIdRef.current = thread.id
    prevLastUserIdRef.current = lastUserMsgId

    if (newPromptArrived || threadChanged) {
      autoFollowRef.current = true
      requestAnimationFrame(() => {
        const el = msgRefs.current[lastUserMsgId]
        if (el) {
          el.scrollIntoView({ behavior: threadChanged ? 'auto' : 'smooth', block: 'start' })
        }
      })
    }
  }, [isChatTab, thread?.id, lastUserMsgId])

  // As AI streams new steps/content: follow the bottom smoothly once content fills the viewport
  useEffect(() => {
    if (!isChatTab || !autoFollowRef.current) return
    const container = chatScrollRef.current
    const anchor = bottomAnchorRef.current
    if (!container || !anchor) return

    requestAnimationFrame(() => {
      const cRect = container.getBoundingClientRect()
      const aRect = anchor.getBoundingClientRect()
      if (aRect.bottom > cRect.bottom - 16) {
        anchor.scrollIntoView({ behavior: 'smooth', block: 'end' })
      }
    })
  }, [isChatTab, lastMsgSignal])

  if (!thread) return null

  // Sliding window of max 10 prompt ticks following the user's scroll position
  const MAX_VISIBLE_TICKS = 10
  const effectiveIdx =
    scrollTurnIdx >= 0 && scrollTurnIdx < turns.length ? scrollTurnIdx : Math.max(0, turns.length - 1)
  let windowStart = 0
  if (turns.length > MAX_VISIBLE_TICKS) {
    windowStart = Math.max(
      0,
      Math.min(turns.length - MAX_VISIBLE_TICKS, effectiveIdx - Math.floor(MAX_VISIBLE_TICKS / 2))
    )
  }
  const visibleTurns = turns
    .slice(windowStart, windowStart + MAX_VISIBLE_TICKS)
    .map((turn, offset) => ({ turn, realIdx: windowStart + offset }))
  const showRightDock = isChatTab && (hasRightTools || rightPaneOpen)

  return (
    <div
      className="flex-1 h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Nested Sub-Tab Bar */}
      <div
        className="h-[42px] px-3 flex items-center justify-between border-b shrink-0 select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {subTabs.map((st) => {
            const active = activeSubTab === st.id
            return (
              <button
                key={st.id}
                onClick={() => setActiveSubTab(st.id)}
                className={`h-[28px] px-2.5 rounded-[7px] flex items-center gap-1.5 text-[12px] font-medium transition-colors shrink-0 ${
                  active
                    ? 'bg-[#202026] text-[#F2F2F5] border border-white/[0.08]'
                    : 'text-[#848490] hover:text-[#D8D8E0] hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                {st.icon}
                <span className="max-w-[160px] truncate">{st.label}</span>
              </button>
            )
          })}

          <Tooltip label="New side thread" side="bottom">
            <button
              onClick={() => setActiveSubTab('side')}
              className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>

        {/* Right Controls: Independent Dynamic Viewport & Terminal Toggles */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isChatTab && viewportActive && !viewportSplitOpen && (
            <button
              onClick={toggleViewportSplit}
              className="h-[25px] px-2 rounded-[6px] bg-[#181820] hover:bg-[#22222D] border border-white/[0.08] flex items-center gap-1.5 text-[11px] text-[#C8D4FF] transition-colors"
            >
              <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>Viewport</span>
            </button>
          )}

          {isChatTab && terminalActive && !terminalOpen && (
            <button
              onClick={toggleTerminalOpen}
              className="h-[25px] px-2 rounded-[6px] bg-[#181820] hover:bg-[#22222D] border border-white/[0.08] flex items-center gap-1.5 text-[11px] text-[#C8D4FF] transition-colors"
            >
              <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>Terminal</span>
            </button>
          )}

          {isChatTab && (
            <Tooltip label={terminalOpen ? 'Close Terminal' : 'Open Terminal'} side="bottom">
              <button
                onClick={toggleTerminalOpen}
                className={`w-7 h-7 rounded-[7px] flex items-center justify-center transition-colors ${
                  terminalOpen
                    ? 'bg-[#22222A] text-white'
                    : 'text-[#787884] hover:text-white hover:bg-[#1F1F26]'
                }`}
              >
                <TerminalIcon className="w-[14px] h-[14px]" />
              </button>
            </Tooltip>
          )}

          <Tooltip label={showRightDock ? 'Close side panel' : 'Open side panel'} side="bottom">
            <button
              onClick={toggleRightPane}
              className={`w-7 h-7 rounded-[7px] flex items-center justify-center transition-colors ${
                showRightDock
                  ? 'bg-[#22222A] text-white'
                  : 'text-[#787884] hover:text-white hover:bg-[#1F1F26]'
              }`}
            >
              <PanelRight className="w-[15px] h-[15px]" />
            </button>
          </Tooltip>

          <Tooltip label="Thread options" side="bottom">
            <button className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {activeSubTab === 'viewport' ? (
          <LiveViewport />
        ) : activeSubTab === 'assets' ? (
          <AssetStudio />
        ) : activeSubTab === 'code' ? (
          <CodeWorkspace />
        ) : (
          <>
            {/* Left Chat / Side Thread Pane */}
            <div className="relative flex-1 flex flex-col min-w-0 h-full">
              {/* Left-Edge Floating Chat Turn Minimap (1 bar per prompt, max 10 sliding with scroll) */}
              {visibleTurns.length > 0 && (
                <div
                  className="hidden md:flex flex-col gap-0 absolute left-3 top-1/2 -translate-y-1/2 z-20 select-none"
                  onMouseLeave={() => setHoveredTurnId(null)}
                >
                  {visibleTurns.map(({ turn, realIdx }) => {
                    const isHovered = hoveredTurnId === turn.id
                    const isActive =
                      activeTurnId === turn.id || (!activeTurnId && realIdx === turns.length - 1)
                    return (
                      <div
                        key={turn.id}
                        className="relative flex items-center"
                        onMouseEnter={() => setHoveredTurnId(turn.id)}
                      >
                        <button
                          type="button"
                          onClick={() => jumpToTurn(turn.id, realIdx)}
                          aria-label={`Jump to prompt ${realIdx + 1}: ${turn.prompt.slice(0, 40)}`}
                          className="py-[3px] pr-3 flex items-center cursor-pointer"
                        >
                          <span
                            className={`block h-[2px] rounded-full transition-all duration-150 ${
                              isHovered
                                ? 'w-[22px] bg-white'
                                : isActive
                                ? 'w-[12px] bg-white/75'
                                : 'w-[12px] bg-white/25'
                            }`}
                          />
                        </button>

                        {isHovered && (
                          <button
                            type="button"
                            onClick={() => jumpToTurn(turn.id, realIdx)}
                            className="absolute left-8 top-1/2 -translate-y-1/2 w-[270px] rounded-[10px] bg-[#1C1C1E] border border-white/[0.11] px-3.5 py-2.5 text-left shadow-[0_14px_38px_rgba(0,0,0,0.68)] hover:border-white/[0.2] transition-colors z-30"
                          >
                            <div className="text-[12.5px] font-semibold text-[#F4F4F6] truncate">
                              {turn.prompt}
                            </div>
                            <div className="text-[12px] text-[#8E8E96] truncate mt-0.5">
                              {turn.reply}
                            </div>
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center px-6 text-center select-none">
                  <div className="w-[54px] h-[54px] rounded-full bg-[#1C1C22] border border-white/[0.07] flex items-center justify-center mb-3.5 text-[#5E5E6B]">
                    <Compass className="w-6 h-6" />
                  </div>
                  <h3 className="text-[13.5px] font-medium text-[#D6D6DF]">
                    Start a side thread
                  </h3>
                  <p className="mt-1 text-[12px] text-[#6E6E7B] max-w-[320px]">
                    Explore a physics mechanic or shader direction without adding it to this
                    conversation
                  </p>
                </div>
              ) : (
                <div
                  ref={chatScrollRef}
                  onScroll={handleChatScroll}
                  className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
                >
                  <div className="max-w-[840px] mx-auto space-y-5">
                    {(() => {
                      const earlierMessages =
                        lastUserIdx > 0 ? messages.slice(0, lastUserIdx) : []
                      const latestTurnMessages =
                        lastUserIdx >= 0 ? messages.slice(lastUserIdx) : messages

                      const renderMessage = (msg: (typeof messages)[number]) => (
                        <div
                          key={msg.id}
                          ref={(el) => {
                            if (msg.role === 'user') msgRefs.current[msg.id] = el
                          }}
                          className="space-y-2 scroll-mt-5"
                        >
                          {msg.role === 'user' ? (
                            <div className="flex justify-end">
                              <div className="max-w-[80%] rounded-[10px] px-3.5 py-2 bg-[#1D1D23] border border-white/[0.07] text-[13.5px] text-[#F1F1F4] leading-relaxed">
                                {msg.content}
                              </div>
                            </div>
                          ) : msg.isPending ? (
                            <WorkingIndicator
                              startedAt={msg.startedAt}
                              liveStatus={msg.liveStatus}
                              steps={msg.steps}
                              onOpenFile={openInspectedFile}
                            />
                          ) : msg.isError ? (
                            <div className="text-[13px] text-[#EF4444] leading-relaxed">
                              {msg.content}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {/* Interleaved Agent Timeline: Thought -> Tool -> Write -> Verify */}
                              {(() => {
                                const hasSteps = Boolean(msg.steps && msg.steps.length > 0)
                                const hasFiles = Boolean(
                                  msg.writtenFiles && msg.writtenFiles.length > 0
                                )
                                const isDeepWork =
                                  hasSteps ||
                                  hasFiles ||
                                  Boolean(msg.inlinePreview) ||
                                  (Boolean(msg.reasoning && msg.reasoning.length > 220) &&
                                    (msg.durationSec ?? 0) >= 5)

                                if (!isDeepWork) return null
                                return (
                                  <div className="space-y-1.5">
                                    {msg.durationSec && (
                                      <div className="text-[12px] text-[#6E6E78]">
                                        Worked for {msg.durationSec}s
                                      </div>
                                    )}

                                    {hasSteps ? (
                                      <div className="space-y-1.5 py-0.5">
                                        {msg.steps!.map((st) => (
                                          <AgentStepRow
                                            key={st.id}
                                            step={st}
                                            onOpenFile={openInspectedFile}
                                          />
                                        ))}
                                      </div>
                                    ) : (
                                      <>
                                        {msg.reasoning && (
                                          <ThoughtAccordion
                                            reasoning={msg.reasoning}
                                            durationSec={msg.durationSec}
                                          />
                                        )}
                                        {hasFiles && (
                                          <div className="space-y-1.5 py-0.5">
                                            {msg.writtenFiles!.map((wf, idx) => {
                                              const fileName =
                                                wf.relativePath.split('/').pop() || wf.relativePath
                                              return (
                                                <button
                                                  key={idx}
                                                  onClick={() => openInspectedFile(wf)}
                                                  className="flex items-center gap-2 text-[12.5px] text-[#8E8E96] hover:text-white group transition-colors"
                                                >
                                                  <GitCommitHorizontal className="w-3.5 h-3.5 text-[#6E6E76]" />
                                                  <span>Wrote</span>
                                                  <span className="font-mono text-[#5EEAD4] group-hover:underline">
                                                    {fileName}
                                                  </span>
                                                  <span className="font-mono text-[11.5px] text-[#4ADE80]">
                                                    +{wf.addedLines}
                                                  </span>
                                                  <span className="font-mono text-[11.5px] text-[#F87171]/80">
                                                    -{wf.removedLines || 0}
                                                  </span>
                                                </button>
                                              )
                                            })}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                )
                              })()}

                              <MarkdownText
                                content={msg.content}
                                writtenFiles={msg.writtenFiles}
                                onOpenFile={openInspectedFile}
                              />

                              {/* Inline Playable HTML Sandbox Preview Card (only when an actual playable HTML artifact is built) */}
                              {msg.inlinePreview && (
                                <div className="mt-3 max-w-[560px] rounded-[11px] overflow-hidden border border-white/[0.1] bg-[#0B0B0D] shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                                  <div className="h-[30px] px-3 flex items-center justify-between bg-[#141416] border-b border-white/[0.06] text-[11px] text-[#9A9AA2] select-none">
                                    <span className="font-mono truncate">
                                      {msg.inlinePreview.title}
                                    </span>
                                    <Tooltip label="Expand in side panel" side="top">
                                      <button
                                        onClick={() => {
                                          if (!viewportSplitOpen) toggleViewportSplit()
                                        }}
                                        className="w-5 h-5 rounded flex items-center justify-center text-[#84848A] hover:text-white hover:bg-white/[0.08]"
                                      >
                                        <Maximize2 className="w-3 h-3" />
                                      </button>
                                    </Tooltip>
                                  </div>

                                  <div className="w-full h-[315px] relative">
                                    {msg.inlinePreview.kind === 'html-sandbox' &&
                                    msg.inlinePreview.htmlContent ? (
                                      <iframe
                                        title={msg.inlinePreview.title}
                                        sandbox="allow-scripts"
                                        srcDoc={msg.inlinePreview.htmlContent}
                                        className="w-full h-full border-0 bg-black"
                                      />
                                    ) : (
                                      <LiveViewport compact />
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )

                      return (
                        <>
                          {earlierMessages.map(renderMessage)}
                          <div className="min-h-[calc(100vh-230px)] space-y-5 flex flex-col">
                            {latestTurnMessages.map(renderMessage)}
                            <div ref={bottomAnchorRef} className="h-2 shrink-0" />
                          </div>
                        </>
                      )
                    })()}
                  </div>
                </div>
              )}

              {/* Bottom Docked Compact Composer + Real Dynamic Running/Waiting Task Pill */}
              <div className="px-6 pb-3 pt-2 shrink-0 relative">
                {activeTasks.length > 0 && (
                  <div className="flex justify-center mb-2.5 relative">
                    {tasksPopoverOpen && (
                      <div className="absolute bottom-[calc(100%+8px)] w-[300px] rounded-[10px] bg-[#17181D] border border-white/[0.1] shadow-2xl p-2.5 space-y-1.5 z-30">
                        {activeTasks.map((tk) => (
                          <div
                            key={tk.id}
                            className="px-2 py-1.5 rounded-[7px] bg-white/[0.04] flex items-center justify-between text-[11.5px]"
                          >
                            <span className="text-[#ECECF0] font-medium truncate pr-2">
                              {tk.label}
                            </span>
                            <span
                              className={`font-mono text-[10.5px] shrink-0 ${
                                tk.status === 'running' ? 'text-[#5EEAD4]' : 'text-[#787886]'
                              }`}
                            >
                              {tk.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      onClick={() => setTasksPopoverOpen((v) => !v)}
                      className="h-[28px] px-3 rounded-[8px] bg-[#17181C] hover:bg-[#1E2026] border border-white/[0.09] shadow-[0_6px_20px_rgba(0,0,0,0.45)] inline-flex items-center gap-2 text-[11.5px] text-[#C8C8D2] transition-colors"
                    >
                      <span className="grid grid-cols-3 gap-[1.5px] w-[10px] h-[10px]">
                        {Array.from({ length: 9 }).map((_, i) => (
                          <span
                            key={i}
                            className="w-[2px] h-[2px] rounded-[0.5px] bg-[#9A9AA8] animate-pulse"
                            style={{ animationDelay: `${(i % 4) * 130}ms` }}
                          />
                        ))}
                      </span>
                      <span>{taskPillLabel}</span>
                      {tasksPopoverOpen ? (
                        <ChevronDown className="w-3 h-3 text-[#787886]" />
                      ) : (
                        <ChevronUp className="w-3 h-3 text-[#787886]" />
                      )}
                    </button>
                  </div>
                )}

                <motion.div
                  initial={composerJustDropped ? { y: -260, opacity: 0.92 } : false}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  onAnimationComplete={() => {
                    if (composerJustDropped) clearComposerDrop()
                  }}
                >
                  <Composer
                    compact
                    isSideThread={activeSubTab === 'side'}
                    popoverPlacement="above"
                    placeholder="Ask anything, @ to mention, / for commands"
                  />
                </motion.div>
              </div>
            </div>

            {/* Independent Dynamic Right Sidebar: Launcher when empty, or File Viewer / Viewport / Terminal */}
            {showRightDock && (
              <div
                className="w-[46%] min-w-[380px] max-w-[680px] h-full border-l shrink-0 flex flex-col overflow-hidden"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {!hasRightTools && rightPaneOpen ? (
                  <RightPaneLauncher onClose={toggleRightPane} />
                ) : (
                  <>
                    {inspectedFile && (
                      <div
                        className={
                          viewportSplitOpen || terminalOpen
                            ? 'flex-1 min-h-[220px] w-full'
                            : 'flex-1 h-full w-full'
                        }
                      >
                        <FileViewerPane
                          file={inspectedFile}
                          projectName={activeProject?.name || 'FrictioneerRoot'}
                          onClose={closeInspectedFile}
                        />
                      </div>
                    )}

                    {viewportSplitOpen && (
                      <div
                        className={
                          terminalOpen || inspectedFile
                            ? 'h-[48%] min-h-[220px] w-full shrink-0 border-t'
                            : 'flex-1 h-full w-full'
                        }
                        style={inspectedFile ? { borderColor: 'var(--border-subtle)' } : undefined}
                      >
                        <LiveViewport compact onClose={toggleViewportSplit} />
                      </div>
                    )}

                    {terminalOpen && (
                      <div
                        className={
                          viewportSplitOpen || inspectedFile
                            ? 'h-[42%] min-h-[170px] w-full shrink-0 border-t'
                            : 'flex-1 h-full w-full'
                        }
                        style={
                          viewportSplitOpen || inspectedFile
                            ? { borderColor: 'var(--border-subtle)' }
                            : undefined
                        }
                      >
                        <TerminalPane onClose={toggleTerminalOpen} />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
