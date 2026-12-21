import React, { useState } from 'react'
import { X, Users, Eye, Clock, Zap, Lock, Copy, Check, ArrowRight } from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import type { TeamShareMode } from '../lib/firebase'

const SHARE_OPTIONS: Array<{
  mode: TeamShareMode
  title: string
  desc: string
  icon: React.FC<{ className?: string }>
}> = [
  {
    mode: 'private',
    title: 'Private (Only you)',
    desc: 'Stop sharing and keep this chat private to your account.',
    icon: Lock
  },
  {
    mode: 'view',
    title: 'View only (Live watch)',
    desc: 'Teammates see every prompt, file edit, and build step update in real time.',
    icon: Eye
  },
  {
    mode: 'queue',
    title: 'Collaborate — Queue prompts',
    desc: 'Teammates watch live and can queue follow-up prompts while the agent works.',
    icon: Clock
  },
  {
    mode: 'steer',
    title: 'Full Co-Pilot — Queue + Live Steer',
    desc: 'Teammates watch live, queue prompts, AND steer active agent runs mid-flight.',
    icon: Zap
  }
]

export const ShareChatModal: React.FC = () => {
  const {
    shareModalOpen,
    setShareModalOpen,
    threads,
    activeThreadId,
    setThreadShareMode,
    joinSharedThread,
    leaveSharedThread
  } = useStudioStore()

  const [tab, setTab] = useState<'share' | 'join'>('share')
  const [saving, setSaving] = useState(false)
  const [shareError, setShareError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)

  if (!shareModalOpen) return null

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0] || null
  const currentMode: TeamShareMode = activeThread?.shareMode || 'private'
  const shareCode = activeThread?.shareId

  const handleSelectMode = async (mode: TeamShareMode) => {
    if (!activeThread || saving) return
    setSaving(true)
    setShareError(null)
    try {
      const res = await setThreadShareMode(activeThread.id, mode)
      if (!res.ok) {
        setShareError(res.error || 'Could not update sharing settings.')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleCopy = () => {
    if (!shareCode) return
    navigator.clipboard.writeText(shareCode).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const handleJoin = async () => {
    if (!joinCode.trim() || joining) return
    setJoining(true)
    setJoinError(null)
    const res = await joinSharedThread(joinCode)
    setJoining(false)
    if (res.ok) {
      setJoinCode('')
      setShareModalOpen(false)
    } else {
      setJoinError(res.error || 'Could not join shared chat.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={() => setShareModalOpen(false)}
    >
      <div
        className="w-full max-w-[560px] rounded-[14px] bg-[#121215] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#5EEAD4]" />
            <h2 className="text-[14px] font-semibold text-[#F4F4F6]">Team Collaboration</h2>
          </div>
          <button
            onClick={() => setShareModalOpen(false)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#80808C] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3 flex items-center gap-1.5">
          <button
            onClick={() => setTab('share')}
            className={`h-[30px] px-3 rounded-[7px] text-[12px] font-medium transition-colors ${
              tab === 'share'
                ? 'bg-[#202026] text-white border border-white/[0.09]'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            Share this chat
          </button>
          <button
            onClick={() => setTab('join')}
            className={`h-[30px] px-3 rounded-[7px] text-[12px] font-medium transition-colors ${
              tab === 'join'
                ? 'bg-[#202026] text-white border border-white/[0.09]'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            Join teammate chat
          </button>
        </div>

        {tab === 'share' ? (
          <div className="p-5 space-y-3">
            {!activeThread ? (
              <p className="text-[12.5px] text-[#8A8A96]">
                Start a conversation first, then choose how you want to share it with your team.
              </p>
            ) : activeThread.isRemoteJoined ? (
              <div className="space-y-3">
                <div className="text-[12.5px] text-[#D4D4DC]">
                  You joined <span className="font-semibold text-white">{activeThread.ownerName || 'Host'}</span>&apos;s live room{' '}
                  <span className="font-mono text-[#5EEAD4]">{activeThread.shareId}</span> ({currentMode} mode).
                </div>
                <button
                  onClick={() => {
                    leaveSharedThread(activeThread.id)
                    setShareModalOpen(false)
                  }}
                  className="h-[34px] px-3.5 rounded-[8px] bg-[#2A1517] hover:bg-[#3A1C1F] border border-[#F87171]/35 text-[#F87171] text-[12px] font-medium transition-colors"
                >
                  Leave shared chat
                </button>
              </div>
            ) : (
              <>
                <p className="text-[12px] text-[#8E8E9A]">
                  Choose what teammates can do in{' '}
                  <span className="text-[#EDEDEF] font-medium">{activeThread.title}</span>:
                </p>

                {shareError && (
                  <div className="px-3 py-2 rounded-[8px] bg-[#2A1517]/80 border border-[#F87171]/35 text-[12px] text-[#FCA5A5]">
                    {shareError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  {SHARE_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const selected = currentMode === opt.mode
                    return (
                      <button
                        key={opt.mode}
                        disabled={saving}
                        onClick={() => handleSelectMode(opt.mode)}
                        className={`min-h-[124px] text-left p-4 rounded-[12px] border transition-all flex flex-col justify-between gap-3 ${
                          selected
                            ? 'bg-[#132926]/80 border-[#2B948B]/60 shadow-[0_0_0_1px_rgba(94,234,212,0.18)]'
                            : 'bg-[#17171B] border-white/[0.08] hover:border-white/[0.18] hover:bg-[#1B1B20]'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div
                            className={`w-8 h-8 rounded-[8px] flex items-center justify-center ${
                              selected
                                ? 'bg-[#1E3F3A] text-[#5EEAD4]'
                                : 'bg-white/[0.05] text-[#9A9AA8]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          {selected && (
                            <span className="w-5 h-5 rounded-full bg-[#2B948B] text-[#071513] flex items-center justify-center">
                              <Check className="w-3 h-3 stroke-[2.8]" />
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="text-[13px] font-semibold text-[#F4F4F6] leading-tight">
                            {opt.title}
                          </div>
                          <div className="text-[11.5px] text-[#8E8E9B] mt-1.5 leading-relaxed">
                            {opt.desc}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>

                {shareCode && currentMode !== 'private' && (
                  <div className="pt-2">
                    <div className="text-[11px] text-[#848490] mb-1.5">
                      Live team room code (real-time sync active):
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#0B0B0D] border border-white/[0.08] font-mono text-[13px] text-[#5EEAD4] flex items-center">
                        {shareCode}
                      </div>
                      <button
                        onClick={handleCopy}
                        className="h-[34px] px-3.5 rounded-[8px] bg-white hover:bg-[#E8E8EE] text-[#0A0A0B] text-[12px] font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="p-5 space-y-3">
            <p className="text-[12px] text-[#8E8E9A]">
              Paste a teammate&apos;s room code (e.g. <span className="font-mono text-[#D4D4DC]">FRC-7K2M9P</span>) to sync messages, queued prompts, and live steer in real time.
            </p>
            <div className="flex items-center gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJoin()
                }}
                placeholder="FRC-XXXXXX"
                className="flex-1 h-[36px] px-3 rounded-[8px] bg-[#0B0B0D] border border-white/[0.1] font-mono text-[13px] text-white placeholder:text-[#5E5E68] outline-none focus:border-[#5EEAD4]/50"
              />
              <button
                onClick={handleJoin}
                disabled={joining || !joinCode.trim()}
                className="h-[36px] px-4 rounded-[8px] bg-white hover:bg-[#E8E8EE] text-[#0A0A0B] text-[12px] font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                <span>{joining ? 'Joining…' : 'Join'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {joinError && <p className="text-[12px] text-[#F87171]">{joinError}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
