import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Terminal as TerminalIcon,
  Plus,
  Trash2,
  Square,
  FolderOpen,
  X,
  Search,
  Copy,
  Check,
  ChevronRight
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { Tooltip } from './Tooltip'

interface ShellSession {
  id: string
  name: string
  lines: Array<{ type: 'cmd' | 'stdout' | 'stderr' | 'exit'; text: string }>
  history: string[]
}

export const TerminalPane: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { activeProject, defaultProjectsRoot, terminalLines, appendTerminalLine, clearTerminal } =
    useStudioStore()

  const cwd = activeProject?.path || defaultProjectsRoot

  // Multi-tab VS Code style shell sessions (Session 1 syncs with store terminalLines)
  const [sessions, setSessions] = useState<ShellSession[]>([
    { id: 'pwsh-1', name: 'pwsh 1', lines: [], history: [] }
  ])
  const [activeSessionId, setActiveSessionId] = useState('pwsh-1')
  const [cmd, setCmd] = useState('')
  const [historyCursor, setHistoryCursor] = useState<number>(-1)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const [running, setRunning] = useState(false)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  )

  const visibleLines = useMemo(() => {
    const raw = activeSessionId === 'pwsh-1' ? terminalLines : activeSession.lines
    const q = searchQuery.trim().toLowerCase()
    if (!q) return raw
    return raw.filter((l) => l.text.toLowerCase().includes(q))
  }, [activeSessionId, terminalLines, activeSession.lines, searchQuery])

  useEffect(() => {
    const off = window.Frictioneer?.terminal.onOutput((ev) => {
      if (ev.type === 'exit') setRunning(false)
      if (activeSessionId === 'pwsh-1') {
        appendTerminalLine(ev.type, ev.text)
      } else {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? { ...s, lines: [...s.lines, { type: ev.type, text: ev.text }] }
              : s
          )
        )
      }
    })
    return () => {
      off?.()
    }
  }, [appendTerminalLine, activeSessionId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [visibleLines])

  const appendToActive = (type: 'cmd' | 'stdout' | 'stderr' | 'exit', text: string) => {
    if (activeSessionId === 'pwsh-1') {
      appendTerminalLine(type, text)
    } else {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, lines: [...s.lines, { type, text }] } : s))
      )
    }
  }

  const clearActive = () => {
    if (activeSessionId === 'pwsh-1') {
      clearTerminal()
    } else {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, lines: [] } : s))
      )
    }
  }

  const execute = (commandStr: string) => {
    const trimmed = commandStr.trim()
    if (!trimmed) return

    if (trimmed === 'clear' || trimmed === 'cls') {
      clearActive()
      return
    }

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? { ...s, history: [trimmed, ...s.history.filter((h) => h !== trimmed)].slice(0, 50) }
          : s
      )
    )
    setHistoryCursor(-1)

    if (window.Frictioneer?.terminal.run) {
      setRunning(true)
      window.Frictioneer.terminal.run(trimmed, cwd)
    } else {
      appendToActive('cmd', `PS ${cwd}> ${trimmed}\n`)
      appendToActive('stdout', `(Native PowerShell executes inside Electron desktop runtime)\n`)
    }
  }

  const addSession = () => {
    const num = sessions.length + 1
    const id = `pwsh-${Date.now()}`
    setSessions((prev) => [
      ...prev,
      {
        id,
        name: `pwsh ${num}`,
        lines: [{ type: 'stdout', text: `PowerShell session started in ${cwd}\n` }],
        history: []
      }
    ])
    setActiveSessionId(id)
    setTimeout(() => inputRef.current?.focus(), 40)
  }

  const removeSession = (id: string) => {
    if (sessions.length <= 1) {
      clearActive()
      return
    }
    const next = sessions.filter((s) => s.id !== id)
    setSessions(next)
    if (activeSessionId === id) {
      setActiveSessionId(next[next.length - 1].id)
    }
  }

  const handleCopyAll = () => {
    const full = visibleLines.map((l) => l.text).join('')
    navigator.clipboard.writeText(full)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div
      className="h-full w-full flex flex-col bg-[#0C0C0D] select-text"
      onClick={() => {
        if (!searchOpen) inputRef.current?.focus()
      }}
    >
      {/* VS Code-style Terminal Tab & Toolbar Header (Pure Neutral Obsidian) */}
      <div
        className="h-[34px] px-2 flex items-center justify-between border-b bg-[#111112] shrink-0 select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Shell Session Tabs + New Shell */}
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
          {sessions.map((s) => {
            const active = s.id === activeSessionId
            return (
              <div
                key={s.id}
                onClick={() => setActiveSessionId(s.id)}
                className={`group h-[24px] px-2 rounded-[5px] flex items-center gap-1.5 text-[11.5px] cursor-pointer transition-colors shrink-0 ${
                  active
                    ? 'bg-[#1D1D1F] text-[#ECECEF] border border-white/[0.08]'
                    : 'text-[#7E7E84] hover:text-[#D4D4D8] hover:bg-white/[0.04]'
                }`}
              >
                <TerminalIcon className="w-3 h-3 text-[#5EEAD4]" />
                <span className="font-mono text-[11px]">{s.name}</span>
                {running && active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2B948B] animate-pulse" />
                )}
                {sessions.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      removeSession(s.id)
                    }}
                    className="opacity-0 group-hover:opacity-100 text-[#78787E] hover:text-white transition-opacity"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )
          })}

          <Tooltip label="New PowerShell terminal" side="bottom">
            <button
              onClick={addSession}
              className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>

        {/* Right: Quick Commands & VS Code Terminal Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => execute('git status -s')}
            className="h-[22px] px-2 rounded-[5px] text-[10.5px] font-mono bg-white/[0.04] hover:bg-white/[0.09] text-[#A4A4AA] hover:text-white transition-colors hidden sm:inline-flex items-center"
          >
            git status
          </button>
          <button
            onClick={() => execute('Get-ChildItem')}
            className="h-[22px] px-2 rounded-[5px] text-[10.5px] font-mono bg-white/[0.04] hover:bg-white/[0.09] text-[#A4A4AA] hover:text-white transition-colors hidden sm:inline-flex items-center"
          >
            ls
          </button>

          <Tooltip label="Search output (Ctrl+F)" side="bottom">
            <button
              onClick={() => setSearchOpen((v) => !v)}
              className={`w-6 h-6 rounded-[5px] flex items-center justify-center transition-colors ${
                searchOpen
                  ? 'bg-white/[0.1] text-white'
                  : 'text-[#78787E] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Search className="w-3 h-3" />
            </button>
          </Tooltip>

          <Tooltip label={copied ? 'Copied output' : 'Copy output'} side="bottom">
            <button
              onClick={handleCopyAll}
              className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-[#4ADE80]" /> : <Copy className="w-3 h-3" />}
            </button>
          </Tooltip>

          <Tooltip label="Open directory in Explorer" side="bottom">
            <button
              onClick={() => window.Frictioneer?.project.openInExplorer(cwd)}
              className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <FolderOpen className="w-3 h-3" />
            </button>
          </Tooltip>

          <Tooltip label="Stop running process (Ctrl+C)" side="bottom">
            <button
              onClick={() => {
                window.Frictioneer?.terminal.kill()
                setRunning(false)
              }}
              className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-[#F87171] hover:bg-white/[0.06] transition-colors"
            >
              <Square className="w-3 h-3" />
            </button>
          </Tooltip>

          <Tooltip label="Clear terminal (Ctrl+L)" side="bottom">
            <button
              onClick={clearActive}
              className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </Tooltip>

          {onClose && (
            <Tooltip label="Close Terminal" side="bottom">
              <button
                onClick={onClose}
                className="w-6 h-6 rounded-[5px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Optional VS Code-style Inline Find Bar */}
      {searchOpen && (
        <div
          className="h-[30px] px-3 flex items-center gap-2 border-b bg-[#141415] shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <Search className="w-3 h-3 text-[#78787E]" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false)
                setSearchQuery('')
              }
            }}
            placeholder="Filter terminal output…"
            className="flex-1 bg-transparent font-mono text-[11px] text-[#EDEDEF] placeholder:text-[#5E5E64] outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[10.5px] font-mono text-[#78787E] hover:text-white"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Live Output Stream */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-2.5 font-mono text-[12px] leading-[1.6] whitespace-pre-wrap break-words"
      >
        {visibleLines.length === 0 ? (
          <div className="text-[#56565C] select-none">
            PS {cwd}&gt; Ready. Use ↑/↓ for history, Ctrl+L to clear.
          </div>
        ) : (
          visibleLines.map((line, i) => (
            <span
              key={i}
              className={
                line.type === 'cmd'
                  ? 'text-[#5EEAD4]'
                  : line.type === 'stderr'
                  ? 'text-[#F87171]'
                  : line.type === 'exit'
                  ? 'text-[#64646A]'
                  : 'text-[#D4D4D8]'
              }
            >
              {line.text}
            </span>
          ))
        )}
      </div>

      {/* Integrated Inline PS Prompt Bar */}
      <div
        className="min-h-[34px] px-3 flex items-center gap-2 border-t bg-[#0F0F10] shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="font-mono text-[11px] text-[#6E6E74] truncate max-w-[160px] hidden sm:inline">
          PS {cwd.split(/[/\\]/).pop() || 'root'}
        </span>
        <ChevronRight className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
        <input
          ref={inputRef}
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              execute(cmd)
              setCmd('')
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              const hist = activeSession.history
              if (hist.length === 0) return
              const nextIdx = Math.min(historyCursor + 1, hist.length - 1)
              setHistoryCursor(nextIdx)
              setCmd(hist[nextIdx])
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              if (historyCursor <= 0) {
                setHistoryCursor(-1)
                setCmd('')
              } else {
                const nextIdx = historyCursor - 1
                setHistoryCursor(nextIdx)
                setCmd(activeSession.history[nextIdx])
              }
            } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
              e.preventDefault()
              clearActive()
            } else if (e.ctrlKey && e.key.toLowerCase() === 'f') {
              e.preventDefault()
              setSearchOpen(true)
            }
          }}
          placeholder="Type PowerShell, git, dotnet, unity-mcp command…"
          className="flex-1 bg-transparent font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#55555C] outline-none"
        />
      </div>
    </div>
  )
}
