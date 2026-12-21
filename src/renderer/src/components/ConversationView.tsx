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
  ArrowDown,
  GitCommitHorizontal,
  Brain,
  Maximize2,
  Search,
  ShieldCheck,
  AlertCircle,
  Users,
  Pin,
  Pencil,
  Copy,
  Check,
  ChevronLeft,
  GitFork,
  ThumbsUp,
  ThumbsDown,
  Undo2,
  FileDiff,
  X,
  Download,
  FolderOpen,
  Archive,
  Trash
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
import { FileLangIcon } from './FileLangIcon'

const formatDurationLabel = (sec?: number): string => {
  if (!sec || sec <= 0) return ''
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

const CommandStepBlock: React.FC<{
  step: AgentTimelineStep
  projectName?: string
}> = ({ step, projectName = 'project' }) => {
  const [open, setOpen] = useState(true)
  const [copied, setCopied] = useState(false)
  const isRunning = step.status === 'running'
  const isError = step.status === 'error'
  const rawCmd = (step.argsSummary || step.label || '')
    .replace(/^PS>\s*/i, '')
    .trim()
  const titleText = step.label || rawCmd || 'Command'
  const heading = isRunning
    ? titleText.startsWith('Running')
      ? titleText
      : `Running ${titleText}`
    : isError
    ? `Failed ${titleText}`
    : titleText

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation()
    navigator.clipboard?.writeText(rawCmd).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className="space-y-1.5 py-0.5">
      <button
        type="button"
        disabled={isRunning}
        onClick={() => !isRunning && setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 text-[12.5px] text-[#9A9AA6] transition-colors select-none ${
          isRunning ? 'cursor-default' : 'hover:text-white cursor-pointer'
        }`}
      >
        {isRunning && <Loader2 className="w-3 h-3 animate-spin text-[#5EEAD4]" />}
        <span className={isError ? 'text-[#F87171]' : ''}>{heading}</span>
        {!isRunning &&
          (open ? (
            <ChevronDown className="w-3.5 h-3.5 opacity-65" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 opacity-65" />
          ))}
      </button>

      {open && (
        <div className="rounded-[10px] border border-white/[0.08] bg-[#0B0C0F] overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.45)] max-w-[740px]">
          <div className="px-3 py-1.5 bg-[#16171C] border-b border-white/[0.06] flex items-center justify-between gap-3 font-mono text-[12px]">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="text-[#6E707B] shrink-0">...\{projectName} $</span>
              <span className="text-[#E6E8EF] truncate">{rawCmd}</span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              title={copied ? 'Copied' : 'Copy command'}
              className="p-1 rounded text-[#787886] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          {step.outputPreview && (
            <pre className="px-3.5 py-2.5 font-mono text-[11.5px] text-[#D4D6DE] whitespace-pre-wrap break-words max-h-[210px] overflow-y-auto leading-relaxed">
              {step.outputPreview}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}

const AgentStepRow: React.FC<{
  step: AgentTimelineStep
  onOpenFile: (f: WrittenFileRecord) => void
  projectName?: string
}> = ({ step, onOpenFile, projectName }) => {
  const [expanded, setExpanded] = useState(false)

  if (step.kind === 'thought' && step.text) {
    return (
      <ThoughtAccordion
        reasoning={step.text}
        durationSec={step.durationSec}
        isRunning={step.status === 'running'}
      />
    )
  }

  // Write / Edit file row — shows "Creating / Editing" (non-clickable) while running,
  // then "Created / Edited" + SVG Logo + File + +A -R (clickable) once done.
  if (step.toolName === 'write_file' || step.toolName === 'edit_file') {
    const isRunning = step.status === 'running'
    const rawTarget =
      step.file?.relativePath ||
      (step.argsSummary || '').replace(/^path:\s*/i, '').trim() ||
      step.detail ||
      step.label ||
      'file'
    const fileName = rawTarget.split(/[\\/]/).pop() || rawTarget
    const verb = isRunning
      ? step.toolName === 'edit_file'
        ? 'Editing'
        : 'Creating'
      : step.toolName === 'edit_file'
      ? 'Edited'
      : 'Created'
    const canClick = !isRunning && Boolean(step.file)
    return (
      <button
        type="button"
        disabled={!canClick}
        onClick={() => canClick && step.file && onOpenFile(step.file)}
        className={`w-full py-[2.5px] flex items-center gap-2 text-[12.5px] text-[#8E8E98] group transition-colors text-left ${
          canClick ? 'hover:text-white cursor-pointer' : 'cursor-default'
        }`}
      >
        {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4] shrink-0" />}
        <span className={`shrink-0 ${isRunning ? 'text-[#C8CBD4]' : 'text-[#848490]'}`}>{verb}</span>
        <FileLangIcon fileName={fileName} className="w-[17px] h-[17px]" />
        <span className={`${canClick ? 'text-[#D8D8E2] group-hover:text-white' : 'text-[#D8D8E2]'} truncate`}>
          {fileName}
        </span>
        {!isRunning && step.file && (
          <>
            <span className="font-mono text-[11.5px] text-[#4ADE80] shrink-0">
              +{step.file.addedLines || 0}
            </span>
            <span className="font-mono text-[11.5px] text-[#F87171]/85 shrink-0">
              -{step.file.removedLines || 0}
            </span>
          </>
        )}
      </button>
    )
  }

  // Read file row — shows "Analyzing" (non-clickable) while running,
  // then "Analyzed" + SVG Logo + File + #L1-N (clickable) once done.
  if (step.toolName === 'read_file') {
    const isRunning = step.status === 'running'
    const rawTarget =
      step.file?.relativePath ||
      (step.argsSummary || '').replace(/^path:\s*/i, '').trim() ||
      step.detail ||
      step.label ||
      'file'
    const fileName = rawTarget.split(/[\\/]/).pop() || rawTarget
    const lineTotal = step.file
      ? step.file.addedLines || (step.file.content ? step.file.content.split('\n').length : 0)
      : 0
    const lineSuffix =
      step.detail && step.detail.startsWith('#L')
        ? step.detail
        : lineTotal > 0
        ? `#L1-${lineTotal}`
        : ''
    const canClick = !isRunning && Boolean(step.file)
    return (
      <button
        type="button"
        disabled={!canClick}
        onClick={() => canClick && step.file && onOpenFile(step.file)}
        className={`w-full py-[2.5px] flex items-center gap-2 text-[12.5px] text-[#8E8E98] group transition-colors text-left ${
          canClick ? 'hover:text-white cursor-pointer' : 'cursor-default'
        }`}
      >
        {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4] shrink-0" />}
        <span className={`shrink-0 ${isRunning ? 'text-[#C8CBD4]' : 'text-[#848490]'}`}>
          {isRunning ? 'Analyzing' : 'Analyzed'}
        </span>
        <FileLangIcon fileName={fileName} className="w-[17px] h-[17px]" />
        <span className={`${canClick ? 'text-[#D8D8E2] group-hover:text-white' : 'text-[#D8D8E2]'} truncate`}>
          {fileName}
        </span>
        {!isRunning && lineSuffix && (
          <span className="font-mono text-[12px] text-[#727480] shrink-0">{lineSuffix}</span>
        )}
      </button>
    )
  }

  // Command / shell / blender script step card matching Antigravity terminal card
  if (
    step.toolName === 'run_command' ||
    step.toolName === 'blender_run_script' ||
    step.toolName === 'verify_csharp'
  ) {
    return <CommandStepBlock step={step} projectName={projectName} />
  }

  const isRunning = step.status === 'running'
  const isError = step.status === 'error'
  const hasInspector = !isRunning && Boolean(step.argsSummary || step.outputPreview)

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={!hasInspector}
        onClick={() => hasInspector && setExpanded((v) => !v)}
        className={`flex items-center gap-2 text-[12.5px] text-left transition-colors ${
          hasInspector ? 'hover:text-white cursor-pointer' : 'cursor-default'
        } text-[#84848C]`}
      >
        {isRunning ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4] shrink-0" />
        ) : isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
        ) : step.toolName === 'search_codebase' ? (
          <Search className="w-3.5 h-3.5 text-[#787880] shrink-0" />
        ) : (
          <TerminalIcon className="w-3.5 h-3.5 text-[#787880] shrink-0" />
        )}
        <span className={isError ? 'text-[#F87171]' : 'text-[#B2B4BE]'}>{step.label}</span>
        {step.detail && (
          <span className="font-mono text-[11.5px] text-[#6E707B] truncate max-w-[260px]">
            {step.detail}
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
        <div className="ml-4 rounded-[9px] border border-white/[0.08] bg-[#0C0D10] p-2.5 font-mono text-[11.5px] space-y-1.5 max-w-[700px]">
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

const AntigravityStepsAccordion: React.FC<{
  title: string
  durationSec?: number
  isRunning?: boolean
  steps: AgentTimelineStep[]
  onOpenFile: (f: WrittenFileRecord) => void
  projectName?: string
  defaultOpen?: boolean
}> = ({ title, durationSec, isRunning, steps, onOpenFile, projectName, defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen || Boolean(isRunning))
  const dur = formatDurationLabel(durationSec)

  return (
    <div className="space-y-2 py-0.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 text-[12.5px] text-[#9496A1] hover:text-white transition-colors select-none"
      >
        <span>{title}</span>
        {dur && <span className="text-[#787A84]">{dur}</span>}
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 opacity-70" />
        )}
      </button>

      {open && steps.length > 0 && (
        <div className="pl-2.5 space-y-1.5 border-l border-white/[0.06]">
          {steps.map((st) => (
            <AgentStepRow
              key={st.id}
              step={st}
              onOpenFile={onOpenFile}
              projectName={projectName}
            />
          ))}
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
  projectName?: string
}> = ({ startedAt, liveStatus, steps, onOpenFile, projectName }) => {
  const [sec, setSec] = useState(0)

  useEffect(() => {
    const base = startedAt || Date.now()
    const id = setInterval(() => {
      setSec(Math.max(0, Math.floor((Date.now() - base) / 1000)))
    }, 500)
    return () => clearInterval(id)
  }, [startedAt])

  const hasSteps = Boolean(steps && steps.length > 0)
  const heading = liveStatus || 'Working'

  return (
    <div className="space-y-2 select-none py-1">
      {hasSteps ? (
        <AntigravityStepsAccordion
          title={heading}
          durationSec={sec}
          isRunning
          defaultOpen
          steps={steps!}
          onOpenFile={onOpenFile}
          projectName={projectName}
        />
      ) : (
        <div className="inline-flex items-center gap-2 text-[12.5px] text-[#9496A1]">
          <span>{heading}</span>
          {sec > 0 && <span className="text-[#787A84]">{formatDurationLabel(sec)}</span>}
          <Loader2 className="w-3 h-3 animate-spin text-[#787A84]" />
        </div>
      )}
    </div>
  )
}

const ThoughtAccordion: React.FC<{
  reasoning: string
  durationSec?: number
  isRunning?: boolean
}> = ({ reasoning, durationSec, isRunning = false }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={isRunning}
        onClick={() => !isRunning && setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 text-[12.5px] transition-colors ${
          isRunning
            ? 'text-[#B8BCC6] cursor-default'
            : 'text-[#848492] hover:text-[#D8D8E2] cursor-pointer'
        }`}
      >
        {isRunning ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4]" />
        ) : (
          <Brain className="w-3.5 h-3.5 text-[#787886]" />
        )}
        <span>{isRunning ? 'Thinking…' : `Thought${durationSec ? ` for ${durationSec}s` : ''}`}</span>
        {!isRunning &&
          (open ? (
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 opacity-70" />
          ))}
      </button>

      {!isRunning && open && (
        <div className="pl-3.5 ml-1.5 border-l border-white/[0.1] text-[12.5px] text-[#9A9AA8] leading-relaxed whitespace-pre-wrap">
          {reasoning}
        </div>
      )}
    </div>
  )
}

export const formatMsgAgo = (createdAtMs?: number, nowMs: number = Date.now(), fallback?: string): string => {
  if (!createdAtMs) return fallback || 'now'
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000))
  if (diffSec < 45) return 'now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return `${Math.floor(days / 7)}w ago`
}

const FilesChangedSummaryCard: React.FC<{
  files: WrittenFileRecord[]
  onOpenFile: (file: WrittenFileRecord) => void
}> = ({ files, onOpenFile }) => {
  const [expanded, setExpanded] = useState(false)
  if (!files || files.length === 0) return null

  const totalAdded = files.reduce((acc, f) => acc + (f.addedLines || 0), 0)
  const totalRemoved = files.reduce((acc, f) => acc + (f.removedLines || 0), 0)

  return (
    <div className="mt-2.5 rounded-[11px] border border-white/[0.08] bg-[#131418] shadow-[0_10px_28px_rgba(0,0,0,0.45)] overflow-hidden">
      <div className="px-3.5 py-2 flex items-center justify-between gap-3">
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-[12.5px] text-[#D8D8E0] hover:text-white transition-colors select-none"
        >
          <span className="font-medium">
            {files.length} {files.length === 1 ? 'file' : 'files'} changed
          </span>
          <span className="font-mono text-[12px] text-[#4ADE80]">+{totalAdded}</span>
          <span className="font-mono text-[12px] text-[#F87171]">-{totalRemoved}</span>
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#787884]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#787884]" />
          )}
        </button>

        <button
          onClick={() => {
            setExpanded(true)
            onOpenFile(files[0])
          }}
          className="h-[26px] px-2.5 rounded-[7px] bg-[#1B1C22] hover:bg-[#24262E] border border-white/[0.1] text-[11.5px] font-medium text-[#D8D8E0] hover:text-white flex items-center gap-1.5 transition-colors shrink-0"
        >
          <FileDiff className="w-3.5 h-3.5 text-[#9A9AA6]" />
          <span>Review</span>
        </button>
      </div>

      {expanded && (
        <div className="border-t border-white/[0.06] py-1.5 px-2 space-y-0.5 bg-[#0F1014]/60">
          {files.map((wf, idx) => {
            const normFull = (wf.fullPath || wf.relativePath || '').replace(/\\/g, '/')
            const parts = normFull.split('/')
            const fileName = parts.pop() || wf.relativePath
            const dirPath = parts.length > 0 ? `/${parts.join('/').replace(/^\/+/, '')}` : ''

            return (
              <button
                key={`${wf.relativePath}-${idx}`}
                onClick={() => onOpenFile(wf)}
                className="w-full px-2 py-1.5 rounded-[7px] hover:bg-white/[0.05] flex items-center justify-between gap-3 text-left transition-colors group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileLangIcon fileName={fileName} className="w-[17px] h-[17px]" />
                  <span className="text-[12.5px] font-medium text-[#ECECF1] group-hover:text-white shrink-0">
                    {fileName}
                  </span>
                  {dirPath && (
                    <span className="text-[11.5px] text-[#787884] truncate font-mono">
                      {dirPath}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11.5px] shrink-0">
                  <span className="text-[#4ADE80]">+{wf.addedLines || 0}</span>
                  <span className="text-[#F87171]">-{wf.removedLines || 0}</span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

const BottomQaStepper: React.FC<{
  questions: Array<{ question: string; options: string[] }>
  onSubmitAnswers: (summary: string) => void
  onDismiss: () => void
}> = ({ questions, onSubmitAnswers, onDismiss }) => {
  const [stepIdx, setStepIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [customText, setCustomText] = useState('')

  const total = questions.length
  const current = questions[stepIdx] ?? questions[0]

  const finishWith = (nextAnswers: Record<number, string>) => {
    const lines = questions
      .map((q, idx) => (nextAnswers[idx] ? `- ${q.question}: ${nextAnswers[idx]}` : null))
      .filter(Boolean)
    onSubmitAnswers(
      lines.length > 0
        ? `Here are my choices — build the game now:\n${lines.join('\n')}`
        : 'Use sensible defaults (Unity 6 + playable Three.js preview) and build the full game now.'
    )
    onDismiss()
  }

  const pickAnswer = (value: string) => {
    const next = { ...answers, [stepIdx]: value }
    setAnswers(next)
    setCustomText('')
    if (stepIdx < total - 1) {
      setStepIdx(stepIdx + 1)
    } else {
      finishWith(next)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return
      const n = Number(e.key)
      if (n >= 1 && n <= current.options.length) {
        e.preventDefault()
        pickAnswer(current.options[n - 1])
      } else if (e.key === 'Escape') {
        onDismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stepIdx, current, answers])

  return (
    <div className="w-full max-w-[840px] mx-auto rounded-[16px] border border-white/[0.1] bg-[#18181A] shadow-[0_14px_40px_rgba(0,0,0,0.62)] overflow-hidden select-none">
      {/* Header: Question + < 1 of N > + X */}
      <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-4">
        <div className="text-[14.5px] font-medium text-[#F4F4F6] tracking-[-0.01em] truncate">
          {current.question}
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[12px] text-[#8E8E98]">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => {
              setStepIdx((i) => Math.max(0, i - 1))
              setCustomText('')
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:text-white hover:bg-white/[0.07] disabled:opacity-30 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11.5px] tabular-nums">
            {stepIdx + 1} of {total}
          </span>
          <button
            type="button"
            disabled={stepIdx >= total - 1}
            onClick={() => {
              setStepIdx((i) => Math.min(total - 1, i + 1))
              setCustomText('')
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:text-white hover:bg-white/[0.07] disabled:opacity-30 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            title="Dismiss questions"
            className="w-6 h-6 rounded-md flex items-center justify-center hover:text-white hover:bg-white/[0.08] transition-colors ml-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Numbered Full-Width Option Rows */}
      <div className="px-2 pb-1 divide-y divide-white/[0.06]">
        {current.options.slice(0, 6).map((opt, idx) => {
          const isPicked = answers[stepIdx] === opt
          return (
            <button
              key={opt}
              type="button"
              onClick={() => pickAnswer(opt)}
              className={`w-full px-3 py-2.5 flex items-center gap-3.5 text-left rounded-[8px] transition-colors ${
                isPicked ? 'bg-white/[0.08] text-white' : 'text-[#C8C8D2] hover:bg-white/[0.045] hover:text-white'
              }`}
            >
              <span
                className={`w-[22px] h-[22px] rounded-[6px] text-[11.5px] font-mono flex items-center justify-center shrink-0 border ${
                  isPicked
                    ? 'bg-white/[0.16] border-white/[0.25] text-white'
                    : 'bg-[#25262B] border-white/[0.06] text-[#B8B8C4]'
                }`}
              >
                {idx + 1}
              </span>
              <span className="text-[13px] font-medium truncate">{opt}</span>
            </button>
          )
        })}
      </div>

      {/* Bottom Row: Pencil + Something else + Skip / Send */}
      <div className="px-4 py-3 flex items-center gap-3 border-t border-white/[0.06]">
        <div className="flex-1 flex items-center gap-2.5 min-w-0">
          <span className="w-[22px] h-[22px] rounded-[6px] bg-[#25262B] flex items-center justify-center text-[#9A9AA6] shrink-0">
            <Pencil className="w-3 h-3" />
          </span>
          <input
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && customText.trim()) {
                e.preventDefault()
                pickAnswer(customText.trim())
              }
            }}
            placeholder="Something else"
            className="flex-1 bg-transparent text-[13px] text-[#F1F1F4] placeholder:text-[#6E6E78] outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            if (customText.trim()) {
              pickAnswer(customText.trim())
            } else if (stepIdx < total - 1) {
              setStepIdx(stepIdx + 1)
            } else {
              finishWith(answers)
            }
          }}
          className="h-[30px] px-4 rounded-[8px] bg-[#24252A] hover:bg-[#303239] border border-white/[0.1] text-[12px] font-medium text-[#E4E4EC] hover:text-white transition-colors shrink-0"
        >
          {customText.trim()
            ? stepIdx < total - 1
              ? 'Next'
              : 'Send'
            : stepIdx < total - 1
            ? 'Skip'
            : 'Finish'}
        </button>
      </div>
    </div>
  )
}

export const ConversationView: React.FC = () => {
  const {
    threads,
    activeThreadId,
    activeSubTab,
    setActiveSubTab,
    setShareModalOpen,
    rightPaneOpen,
    toggleRightPane,
    viewportSplitOpen,
    toggleViewportSplit,
    terminalOpen,
    toggleTerminalOpen,
    viewportActive,
    terminalActive,
    inspectedFile,
    openFiles,
    rightPaneWidth,
    setRightPaneWidth,
    openInspectedFile,
    closeInspectedFile,
    sendMessage,
    activeProject,
    defaultProjectsRoot,
    pinThread,
    renameThread,
    forkThread,
    archiveThread,
    deleteThread,
    setMessageFeedback,
    forkFromMessage,
    undoToMessage,
    activeTasks,
    composerJustDropped,
    clearComposerDrop
  } = useStudioStore()

  const [isResizingRight, setIsResizingRight] = useState(false)
  const startRightResize = (e: React.MouseEvent) => {
    e.preventDefault()
    setIsResizingRight(true)
    const onMove = (ev: MouseEvent) => {
      const nextWidth = window.innerWidth - ev.clientX
      setRightPaneWidth(nextWidth)
    }
    const onUp = () => {
      setIsResizingRight(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const [nowTick, setNowTick] = useState<number>(() => Date.now())
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [lightboxImage, setLightboxImage] = useState<{ name: string; dataUrl: string } | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 20000)
    return () => window.clearInterval(id)
  }, [])

  const handleCopyMessage = (msgId: string, content: string) => {
    if (!content) return
    navigator.clipboard?.writeText(content).catch(() => {})
    setCopiedMsgId(msgId)
    window.setTimeout(() => {
      setCopiedMsgId((prev) => (prev === msgId ? null : prev))
    }, 1500)
  }

  const [tasksPopoverOpen, setTasksPopoverOpen] = useState(false)
  const [threadMenuOpen, setThreadMenuOpen] = useState(false)
  const [renamingThread, setRenamingThread] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [hoveredTurnId, setHoveredTurnId] = useState<string | null>(null)
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null)
  const [scrollTurnIdx, setScrollTurnIdx] = useState<number>(-1)
  const [closedSubTabs, setClosedSubTabs] = useState<SubTabKind[]>([])
  const [dismissedQaIds, setDismissedQaIds] = useState<string[]>([])
  const [hasMinimapSpace, setHasMinimapSpace] = useState(false)
  const [showScrollDown, setShowScrollDown] = useState(false)
  const chatPaneRef = useRef<HTMLDivElement | null>(null)
  const chatScrollRef = useRef<HTMLDivElement | null>(null)
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null)
  const autoFollowRef = useRef<boolean>(true)
  const prevLastUserIdRef = useRef<string | null>(null)
  const prevThreadIdRef = useRef<string | null>(null)

  useEffect(() => {
    setClosedSubTabs((prev) => prev.filter((id) => id !== activeSubTab))
  }, [activeSubTab])

  useEffect(() => {
    const el = chatPaneRef.current
    if (!el) return
    const updateWidth = () => {
      // max-w-[840px] + px-6 (48px) needs >= 940px before showing left-edge bars without colliding with chat/previews
      setHasMinimapSpace(el.clientWidth >= 940)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [activeSubTab, rightPaneOpen, viewportSplitOpen, terminalOpen, inspectedFile])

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
  const visibleSubTabs = subTabs.filter((st) => !closedSubTabs.includes(st.id))

  const handleCloseSubTab = (id: SubTabKind) => {
    if (id === 'main') {
      const next = visibleSubTabs.find((s) => s.id !== 'main')
      if (next) {
        setClosedSubTabs((prev) => Array.from(new Set([...prev, 'main'])))
        setActiveSubTab(next.id)
      } else {
        const currentTabId = useStudioStore.getState().activeTopTabId
        useStudioStore.getState().closeTopTab(currentTabId)
      }
      return
    }
    setClosedSubTabs((prev) => Array.from(new Set([...prev, id])))
    if (activeSubTab === id) {
      const fallback = visibleSubTabs.find((s) => s.id !== id)?.id ?? 'main'
      if (fallback === 'main') {
        setClosedSubTabs((prev) => prev.filter((x) => x !== 'main'))
      }
      setActiveSubTab(fallback)
    }
  }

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

  const scrollToBottom = () => {
    autoFollowRef.current = true
    setShowScrollDown(false)
    const el = chatScrollRef.current
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    } else {
      bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }

  const handleChatScroll = () => {
    const container = chatScrollRef.current
    if (!container) return

    // Pause auto-follow if the user scrolled up away from the bottom
    const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
    autoFollowRef.current = distFromBottom < 110
    setShowScrollDown(distFromBottom > 160)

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
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {visibleSubTabs.map((st) => {
            const active = activeSubTab === st.id
            return (
              <div
                key={st.id}
                onClick={() => setActiveSubTab(st.id)}
                className={`group h-[28px] px-3 rounded-full flex items-center gap-1.5 text-[12px] font-medium transition-all shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-[#26272D] text-[#F4F4F6] border-white/[0.11] shadow-[0_2px_8px_rgba(0,0,0,0.35)]'
                    : 'bg-[#191A1F] text-[#9696A2] border-white/[0.05] hover:bg-[#23242A] hover:text-[#EAEAF0] hover:border-white/[0.09]'
                }`}
              >
                {st.icon}
                <span className="max-w-[160px] truncate">{st.label}</span>
                <button
                  type="button"
                  title={`Close ${st.label}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleCloseSubTab(st.id)
                  }}
                  className="opacity-0 group-hover:opacity-100 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[#8C8C98] hover:text-white hover:bg-white/[0.12] transition-all shrink-0"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            )
          })}

          {inspectedFile && (
            <div
              onClick={() => openInspectedFile(inspectedFile)}
              className="group h-[28px] px-3 rounded-full flex items-center gap-1.5 text-[12px] font-medium bg-[#26272D] hover:bg-[#2E3038] text-[#F4F4F6] border border-white/[0.1] shadow-[0_2px_8px_rgba(0,0,0,0.35)] transition-all shrink-0 cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
              <span className="max-w-[150px] truncate">
                {inspectedFile.relativePath.split(/[\\/]/).pop() || 'Open File'}
              </span>
              <button
                type="button"
                title="Close file preview"
                onClick={(e) => {
                  e.stopPropagation()
                  closeInspectedFile()
                }}
                className="opacity-0 group-hover:opacity-100 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[#8C8C98] hover:text-white hover:bg-white/[0.12] transition-all shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          )}

          <Tooltip
            label={closedSubTabs.length > 0 ? 'Restore closed tab or side thread' : 'New side thread'}
            side="bottom"
          >
            <button
              onClick={() => {
                if (closedSubTabs.length > 0) {
                  const firstClosed = closedSubTabs[0]
                  setClosedSubTabs((prev) => prev.filter((x) => x !== firstClosed))
                  setActiveSubTab(firstClosed)
                } else {
                  setActiveSubTab('side')
                }
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#22232A] transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>

        {/* Right Controls: Share, Viewport & Terminal Toggles */}
        <div className="flex items-center gap-1.5 shrink-0">
          {thread && thread.messages.length > 0 && (
            <button
              onClick={() => setShareModalOpen(true)}
              title={
                thread.shareId && thread.shareMode && thread.shareMode !== 'private'
                  ? `Live shared room: ${thread.shareId} (${thread.shareMode})`
                  : 'Share this chat with your team'
              }
              className={`h-[26px] px-2.5 rounded-[7px] text-[11.5px] font-medium flex items-center gap-1.5 border transition-colors ${
                thread.shareId && thread.shareMode && thread.shareMode !== 'private'
                  ? 'bg-[#142A27] hover:bg-[#1A3833] text-[#5EEAD4] border-[#2B948B]/40'
                  : 'bg-[#18181D] hover:bg-[#222229] text-[#C8C8D4] hover:text-white border-white/[0.08]'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>
                {thread.shareId && thread.shareMode && thread.shareMode !== 'private'
                  ? 'Live'
                  : 'Share'}
              </span>
              {thread.shareId && thread.shareMode && thread.shareMode !== 'private' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
              )}
            </button>
          )}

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

          <div className="relative">
            <Tooltip label="Thread options" side="bottom">
              <button
                onClick={() => setThreadMenuOpen((o) => !o)}
                className={`w-7 h-7 rounded-[7px] flex items-center justify-center transition-colors ${
                  threadMenuOpen
                    ? 'bg-[#22222A] text-white'
                    : 'text-[#787884] hover:text-white hover:bg-[#1F1F26]'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </Tooltip>

            {threadMenuOpen && thread && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setThreadMenuOpen(false)} />
                <div
                  className="absolute right-0 top-[calc(100%+6px)] z-50 w-[224px] py-1.5 rounded-[10px] border shadow-2xl text-[12.5px] select-none"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)'
                  }}
                >
                  {renamingThread ? (
                    <div className="px-2.5 py-1.5">
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            renameThread(thread.id, renameDraft)
                            setRenamingThread(false)
                            setThreadMenuOpen(false)
                          } else if (e.key === 'Escape') {
                            setRenamingThread(false)
                          }
                        }}
                        placeholder="Thread title…"
                        className="w-full h-[28px] px-2 rounded bg-[#0E0E12] border border-white/[0.15] text-[12px] text-white outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setThreadMenuOpen(false)
                          setShareModalOpen(true)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Users className="w-3.5 h-3.5 text-[#5EEAD4]" />
                        <span>Share &amp; Team Mode</span>
                      </button>
                      <button
                        onClick={() => {
                          pinThread(thread.id)
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Pin className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>{thread.pinned ? 'Unpin thread' : 'Pin thread'}</span>
                      </button>
                      <button
                        onClick={() => {
                          setRenameDraft(thread.title)
                          setRenamingThread(true)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Rename thread</span>
                      </button>
                      <button
                        onClick={() => {
                          forkThread(thread.id)
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Fork conversation</span>
                      </button>
                      <button
                        onClick={() => {
                          const md = thread.messages
                            .map((m) => `## ${m.role === 'user' ? 'User' : 'Frictioneer'}\n\n${m.content}`)
                            .join('\n\n---\n\n')
                          const blob = new Blob([md], { type: 'text/markdown' })
                          const url = URL.createObjectURL(blob)
                          const a = document.createElement('a')
                          a.href = url
                          a.download = `${thread.title.replace(/[^a-z0-9_-]+/gi, '_')}.md`
                          a.click()
                          URL.revokeObjectURL(url)
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Download className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Export Markdown</span>
                      </button>
                      <button
                        onClick={() => {
                          window.Frictioneer?.project.openInExplorer(
                            activeProject?.path || defaultProjectsRoot
                          )
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Open folder in Explorer</span>
                      </button>
                      <button
                        onClick={() => {
                          setActiveSubTab('viewport')
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Box className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Open 3D Sandbox / Game</span>
                      </button>
                      <div className="my-1 border-t border-white/[0.08]" />
                      <button
                        onClick={() => {
                          archiveThread(thread.id)
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#E4E4EC] hover:bg-white/[0.07]"
                      >
                        <Archive className="w-3.5 h-3.5 text-[#8C8C98]" />
                        <span>Archive thread</span>
                      </button>
                      <button
                        onClick={() => {
                          deleteThread(thread.id)
                          setThreadMenuOpen(false)
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[#EF4444] hover:bg-[#EF4444]/10"
                      >
                        <Trash className="w-3.5 h-3.5" />
                        <span>Delete thread</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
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
            <div ref={chatPaneRef} className="relative flex-1 flex flex-col min-w-0 h-full">
              {/* Left-Edge Floating Chat Turn Minimap — hidden automatically if space is too narrow to avoid overlap */}
              {visibleTurns.length > 0 && hasMinimapSpace && (
                <div
                  className="flex flex-col gap-0 absolute left-3 top-1/2 -translate-y-1/2 z-20 select-none"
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
                  className="flex-1 overflow-y-auto px-6 pt-5 pb-[118px] space-y-5"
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
                            <div className="flex flex-col items-end gap-2 group">
                              {msg.images && msg.images.length > 0 && (
                                <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                                  {msg.images.map((img, i) => (
                                    <button
                                      key={`${img.name}-${i}`}
                                      type="button"
                                      onClick={() => setLightboxImage(img)}
                                      title={img.name}
                                      className="w-[68px] h-[68px] rounded-[12px] overflow-hidden border border-white/[0.1] hover:border-white/[0.28] bg-[#141418] shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-all cursor-pointer"
                                    >
                                      <img
                                        src={img.dataUrl}
                                        alt={img.name}
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              )}
                              {msg.content && (
                                <div className="max-w-[82%] rounded-[18px] px-4 py-2.5 bg-[#1B1C22] border border-white/[0.08] shadow-[0_8px_28px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.04)] text-[13.5px] text-[#F1F1F4] leading-relaxed whitespace-pre-wrap">
                                  {msg.isSteer && (
                                    <span className="inline-block mr-2 px-1.5 py-[1px] rounded text-[10px] font-mono bg-[#142A27] text-[#5EEAD4] border border-[#2B948B]/35 align-middle">
                                      STEER
                                    </span>
                                  )}
                                  {msg.content}
                                </div>
                              )}
                              <div className="flex items-center justify-end gap-2.5 pr-1 text-[#787884] opacity-75 group-hover:opacity-100 transition-opacity">
                                <span className="text-[11px] select-none">
                                  {formatMsgAgo(msg.createdAtMs, nowTick, msg.timestamp)}
                                </span>
                                <Tooltip label={copiedMsgId === msg.id ? 'Copied' : 'Copy'} side="top">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(msg.id, msg.content)}
                                    className="p-1 rounded-[5px] hover:text-white hover:bg-white/[0.06] transition-colors"
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </Tooltip>
                                <Tooltip label="Undo to this point" side="top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      thread &&
                                      undoToMessage(thread.id, msg.id, activeSubTab === 'side')
                                    }
                                    className="p-1 rounded-[5px] hover:text-white hover:bg-white/[0.06] transition-colors"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                          ) : msg.isPending ? (
                            <WorkingIndicator
                              startedAt={msg.startedAt}
                              liveStatus={msg.liveStatus}
                              steps={msg.steps}
                              onOpenFile={openInspectedFile}
                              projectName={activeProject?.name || 'FrictioneerRoot'}
                            />
                          ) : msg.isError ? (
                            <div className="space-y-2">
                              <div className="rounded-[14px] px-3.5 py-2.5 bg-[#191114] border border-[#EF4444]/25 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-[13px] text-[#F87171] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] overflow-hidden max-w-full">
                                {msg.content}
                              </div>
                              <div className="flex items-center gap-2 text-[#787884] pt-0.5">
                                <Tooltip label={copiedMsgId === msg.id ? 'Copied' : 'Copy'} side="top">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(msg.id, msg.content)}
                                    className="p-1 rounded-[5px] hover:text-white hover:bg-white/[0.06] transition-colors"
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </Tooltip>
                                <span className="text-[11.5px] select-none ml-0.5">
                                  {formatMsgAgo(msg.createdAtMs, nowTick, msg.timestamp)}
                                </span>
                              </div>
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
                                    {hasSteps ? (
                                      <AntigravityStepsAccordion
                                        title={msg.liveStatus || 'Worked on your request'}
                                        durationSec={msg.durationSec}
                                        steps={msg.steps!}
                                        onOpenFile={openInspectedFile}
                                        projectName={activeProject?.name || 'FrictioneerRoot'}
                                      />
                                    ) : (
                                      <>
                                        {msg.durationSec && (
                                          <div className="text-[12px] text-[#6E6E78]">
                                            Worked for {formatDurationLabel(msg.durationSec)}
                                          </div>
                                        )}
                                        {msg.reasoning && (
                                          <ThoughtAccordion
                                            reasoning={msg.reasoning}
                                            durationSec={msg.durationSec}
                                          />
                                        )}
                                        {hasFiles && (
                                          <div className="space-y-1 py-0.5 pl-2.5 border-l border-white/[0.06]">
                                            {msg.writtenFiles!.map((wf, idx) => {
                                              const fileName =
                                                wf.relativePath.split(/[\\/]/).pop() ||
                                                wf.relativePath
                                              return (
                                                <button
                                                  key={idx}
                                                  type="button"
                                                  onClick={() => openInspectedFile(wf)}
                                                  className="w-full py-[2px] flex items-center gap-2 text-[12.5px] text-[#8E8E98] hover:text-white group transition-colors text-left"
                                                >
                                                  <span className="text-[#848490] shrink-0">
                                                    Created
                                                  </span>
                                                  <FileLangIcon fileName={fileName} className="w-[17px] h-[17px]" />
                                                  <span className="text-[#D8D8E2] group-hover:text-white truncate">
                                                    {fileName}
                                                  </span>
                                                  <span className="font-mono text-[11.5px] text-[#4ADE80] shrink-0">
                                                    +{wf.addedLines}
                                                  </span>
                                                  <span className="font-mono text-[11.5px] text-[#F87171]/85 shrink-0">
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

                              {/* Collapsible N files changed +A -R > [Review] summary card */}
                              {msg.writtenFiles && msg.writtenFiles.length > 0 && (
                                <FilesChangedSummaryCard
                                  files={msg.writtenFiles}
                                  onOpenFile={openInspectedFile}
                                />
                              )}

                              {/* AI Message Footer: Copy, Fork, ThumbsUp, ThumbsDown, Relative Time */}
                              <div className="flex items-center gap-2 text-[#787884] pt-1">
                                <Tooltip label={copiedMsgId === msg.id ? 'Copied' : 'Copy'} side="top">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyMessage(msg.id, msg.content)}
                                    className="p-1 rounded-[5px] hover:text-white hover:bg-white/[0.06] transition-colors"
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </Tooltip>

                                <Tooltip label="Fork chat from here" side="top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      thread &&
                                      forkFromMessage(thread.id, msg.id, activeSubTab === 'side')
                                    }
                                    className="p-1 rounded-[5px] hover:text-white hover:bg-white/[0.06] transition-colors"
                                  >
                                    <GitFork className="w-3.5 h-3.5" />
                                  </button>
                                </Tooltip>

                                <Tooltip label="Good response" side="top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      thread &&
                                      setMessageFeedback(
                                        thread.id,
                                        msg.id,
                                        msg.feedback === 'up' ? null : 'up',
                                        activeSubTab === 'side'
                                      )
                                    }
                                    className={`p-1 rounded-[5px] transition-colors ${
                                      msg.feedback === 'up'
                                        ? 'text-[#4ADE80] bg-[#4ADE80]/10'
                                        : 'hover:text-white hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <ThumbsUp className="w-3.5 h-3.5" />
                                  </button>
                                </Tooltip>

                                <Tooltip label="Needs improvement" side="top">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      thread &&
                                      setMessageFeedback(
                                        thread.id,
                                        msg.id,
                                        msg.feedback === 'down' ? null : 'down',
                                        activeSubTab === 'side'
                                      )
                                    }
                                    className={`p-1 rounded-[5px] transition-colors ${
                                      msg.feedback === 'down'
                                        ? 'text-[#F87171] bg-[#F87171]/10'
                                        : 'hover:text-white hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <ThumbsDown className="w-3.5 h-3.5" />
                                  </button>
                                </Tooltip>

                                <span className="text-[11.5px] select-none ml-1">
                                  {formatMsgAgo(msg.createdAtMs, nowTick, msg.timestamp)}
                                </span>
                              </div>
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

              {/* Floating Bottom Composer — zero background above textfield, solid canvas backdrop only under textfield */}
              <div className="absolute inset-x-0 bottom-0 px-6 pb-3 pt-0 pointer-events-none z-20">
                {/* Solid backdrop covering only from the textfield downward so scrolled chat hides cleanly under it */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[56px] z-0"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />

                {/* Go Down Button on bottom-right when user has scrolled up */}
                {showScrollDown && messages.length > 0 && (
                  <div className="relative z-10 flex justify-end mb-2.5">
                    <Tooltip label="Scroll to bottom" side="top">
                      <button
                        type="button"
                        onClick={scrollToBottom}
                        aria-label="Scroll to bottom"
                        className="pointer-events-auto w-8 h-8 rounded-full bg-[#1C1D22] hover:bg-[#272830] border border-white/[0.14] text-[#D8D8E4] hover:text-white shadow-[0_8px_24px_rgba(0,0,0,0.65)] flex items-center justify-center transition-all active:scale-95"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  </div>
                )}

                {activeTasks.length > 0 && (
                  <div className="relative z-10 flex justify-center mb-2.5">
                    {tasksPopoverOpen && (
                      <div className="pointer-events-auto absolute bottom-[calc(100%+8px)] w-[300px] rounded-[10px] bg-[#17181D] border border-white/[0.1] shadow-2xl p-2.5 space-y-1.5 z-30">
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
                      className="pointer-events-auto h-[28px] px-3 rounded-[8px] bg-[#17181C] hover:bg-[#1E2026] border border-white/[0.09] shadow-[0_6px_20px_rgba(0,0,0,0.45)] inline-flex items-center gap-2 text-[11.5px] text-[#C8C8D2] transition-colors"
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

                {(() => {
                  const last = messages[messages.length - 1]
                  const qaStep =
                    last && last.role === 'assistant' && !last.isPending
                      ? last.steps?.find(
                          (st) =>
                            st.toolName === 'ask_clarifying_questions' &&
                            st.outputPreview &&
                            !dismissedQaIds.includes(st.id)
                        )
                      : undefined
                  let qaQuestions: Array<{ question: string; options: string[] }> = []
                  if (qaStep?.outputPreview) {
                    try {
                      const parsed = JSON.parse(qaStep.outputPreview) as {
                        questions?: Array<{ question: string; options: string[] }>
                      }
                      if (Array.isArray(parsed.questions)) qaQuestions = parsed.questions
                    } catch {
                      qaQuestions = []
                    }
                  }

                  if (qaStep && qaQuestions.length > 0) {
                    return (
                      <div className="relative z-10 pointer-events-auto">
                        <BottomQaStepper
                          key={qaStep.id}
                          questions={qaQuestions}
                          onSubmitAnswers={(summary) =>
                            sendMessage(summary, activeSubTab === 'side')
                          }
                          onDismiss={() =>
                            setDismissedQaIds((prev) =>
                              prev.includes(qaStep.id) ? prev : [...prev, qaStep.id]
                            )
                          }
                        />
                      </div>
                    )
                  }

                  return (
                    <motion.div
                      className="relative z-10 pointer-events-auto"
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
                  )
                })()}
              </div>
            </div>

            {/* Independent Dynamic Right Sidebar (Draggable Resize Handle, min 320px / max 820px) */}
            {showRightDock && (
              <div
                className="relative h-full border-l shrink-0 flex flex-col overflow-hidden"
                style={{
                  width: `${rightPaneWidth}px`,
                  minWidth: '320px',
                  maxWidth: 'min(820px, 72vw)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <div
                  onMouseDown={startRightResize}
                  title="Drag to resize right panel"
                  className={`absolute top-0 left-0 bottom-0 w-[4px] z-30 cursor-col-resize transition-colors ${
                    isResizingRight ? 'bg-[var(--accent)]/60' : 'hover:bg-[var(--accent)]/40'
                  }`}
                />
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
                          openFiles={openFiles}
                          projectName={activeProject?.name || 'FrictioneerRoot'}
                          onSelectFile={openInspectedFile}
                          onCloseFile={(rel) => closeInspectedFile(rel)}
                          onClose={() => closeInspectedFile()}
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

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-[88vw] max-h-[88vh] rounded-[14px] overflow-hidden border border-white/[0.14] bg-[#141519] shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col"
          >
            <div className="h-[38px] px-3.5 flex items-center justify-between border-b border-white/[0.08] bg-[#18191F] text-[12px] text-[#D8D8E0]">
              <span className="truncate font-mono">{lightboxImage.name}</span>
              <button
                onClick={() => setLightboxImage(null)}
                className="w-6 h-6 rounded flex items-center justify-center text-[#8A8A96] hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <img
              src={lightboxImage.dataUrl}
              alt={lightboxImage.name}
              className="max-w-[85vw] max-h-[80vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  )
}
