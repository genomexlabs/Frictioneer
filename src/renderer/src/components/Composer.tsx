import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Plus,
  SlidersHorizontal,
  ChevronDown,
  Mic,
  ArrowUp,
  Square,
  Folder,
  Monitor,
  Image as ImageIcon,
  X
} from 'lucide-react'
import { MODELS } from '../data/models'
import { useStudioStore } from '../store/useStudioStore'
import { ModelPopover } from './ModelPopover'

interface ComposerProps {
  showContextBar?: boolean
  compact?: boolean
  isSideThread?: boolean
  placeholder?: string
  popoverPlacement?: 'above' | 'below'
}

const MAX_LINES = 11
const LINE_HEIGHT_PX = 20
const MAX_TEXTAREA_HEIGHT = MAX_LINES * LINE_HEIGHT_PX // 220px (exact 11-line cap)

export const Composer: React.FC<ComposerProps> = ({
  showContextBar = false,
  compact = false,
  isSideThread = false,
  placeholder = 'Ask anything, / for commands, @ for context',
  popoverPlacement = 'above'
}) => {
  const {
    activeProject,
    setActiveProject,
    unityConnected,
    selectedModelId,
    reasoningLevel,
    heavyPhysicsMode,
    sendMessage,
    stopActiveRun,
    isSending,
    setSettingsOpen,
    threads,
    activeThreadId
  } = useStudioStore()

  const [text, setText] = useState('')
  const [modelOpen, setModelOpen] = useState(false)
  const [attachedImage, setAttachedImage] = useState<string | null>(null)
  const [isMultiline, setIsMultiline] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const currentModel = MODELS.find((m) => m.id === selectedModelId) ?? MODELS[0]

  // Auto-resize textarea smoothly up to 11 lines (220px), then scroll
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)
    el.style.height = `${Math.max(compact ? 22 : 44, nextHeight)}px`
    setIsMultiline(el.scrollHeight > 32 || text.includes('\n'))
  }, [text, compact])

  // Ctrl+. keyboard shortcut to stop active agent run
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '.' && isSending) {
        e.preventDefault()
        stopActiveRun()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSending, stopActiveRun])

  const handleSubmit = () => {
    if (isSending) return
    if (!text.trim() && !attachedImage) return
    const finalPrompt = attachedImage
      ? `[Reference Image for Image-to-3D: ${attachedImage}] ${text.trim()}`
      : text.trim()
    sendMessage(finalPrompt, isSideThread)
    setText('')
    setAttachedImage(null)
    setIsMultiline(false)
  }

  const handlePickProject = async () => {
    const picked = await window.Frictioneer?.project.selectFolder()
    if (picked) {
      setActiveProject({ name: picked.name, path: picked.path, engine: picked.engine })
    }
  }

  const handleAttachImage = async () => {
    const picked = await window.Frictioneer?.project.selectReferenceImage()
    if (picked) {
      setAttachedImage(picked.split(/[\\/]/).pop() || picked)
    }
  }

  // COMPACT CONVERSATION COMPOSER (Exact match to active thread screenshots: 1-row slim bar -> expands to 11 lines, metadata footer underneath)
  if (compact) {
    const hasContent = Boolean(text.trim() || attachedImage)
    const activeThreadObj = threads.find((t) => t.id === activeThreadId)
    const realTokens = activeThreadObj?.tokensUsed ?? 0
    const tokenLabel =
      realTokens >= 1000000
        ? `${(realTokens / 1000000).toFixed(2)}M`
        : realTokens >= 1000
        ? `${(realTokens / 1000).toFixed(1)}K`
        : `${realTokens}`

    return (
      <div className="w-full max-w-[840px] mx-auto relative">
        <div
          className="rounded-[10px] border transition-colors focus-within:border-white/[0.15] bg-[#161618]"
          style={{
            borderColor: 'var(--border-subtle)'
          }}
        >
          {attachedImage && (
            <div className="px-3.5 pt-2.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] text-[#D8D8E2]">
                <ImageIcon className="w-3 h-3 text-[#60A5FA]" />
                <span>{attachedImage}</span>
                <button
                  onClick={() => setAttachedImage(null)}
                  className="text-[#80808C] hover:text-white ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            </div>
          )}

          {isMultiline ? (
            /* Multi-line expanded mode (up to 11 lines / 220px, then scrollable) */
            <div className="flex flex-col">
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                placeholder={placeholder}
                style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
                className="w-full resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-[13px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-y-auto"
              />
              <div className="px-2.5 pb-2 pt-1 flex items-center justify-end gap-1.5">
                <button
                  onClick={handleAttachImage}
                  title="Attach reference image"
                  className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                {isSending ? (
                  <button
                    onClick={stopActiveRun}
                    title="Stop generation (Ctrl+.)"
                    className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                ) : (
                  <>
                    <button
                      title="Voice input"
                      className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={handleSubmit}
                      title="Send (Enter)"
                      className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center text-white transition-all active:scale-95"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <ArrowUp className="w-4 h-4 stroke-[2.2]" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            /* Ultra-slim 1-line bar (Exact match to Screenshot 1) */
            <div className="min-h-[42px] px-3.5 py-1.5 flex items-center gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                placeholder={placeholder}
                style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
                className="flex-1 resize-none bg-transparent text-[13px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-hidden"
              />
              <button
                onClick={handleAttachImage}
                title="Attach reference image"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
              {isSending ? (
                <button
                  onClick={stopActiveRun}
                  title="Stop generation (Ctrl+.)"
                  className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95 shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  title={hasContent ? 'Send (Enter)' : 'Voice input'}
                  className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center text-white transition-all active:scale-95 shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {hasContent ? (
                    <ArrowUp className="w-4 h-4 stroke-[2.2]" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer Metadata Bar below Composer (Exact match to Screenshots 1 & 2) */}
        <div className="mt-2 px-1 flex items-center justify-between text-[11.5px] text-[#7E7E8B] select-none">
          <div className="flex items-center gap-3.5">
            {/* Model Selector Pill */}
            <div className="relative">
              <button
                onClick={() => setModelOpen((o) => !o)}
                className="flex items-center gap-1.5 hover:text-[#EDEDEF] transition-colors"
              >
                <span className="w-4 h-4 rounded-[3px] flex items-center justify-center overflow-hidden">
                  <img
                    src={currentModel.iconUrl}
                    alt={currentModel.provider}
                    className={
                      currentModel.iconFit === 'cover'
                        ? 'w-full h-full object-cover rounded-[3px]'
                        : 'w-3.5 h-3.5 object-contain'
                    }
                  />
                </span>
                <span className="font-medium text-[#D6D6DF]">{currentModel.name}</span>
                <span className="text-[#787884]">{reasoningLevel}</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>

              <AnimatePresence>
                {modelOpen && (
                  <ModelPopover onClose={() => setModelOpen(false)} placement="above" />
                )}
              </AnimatePresence>
            </div>

            {/* Usage meter commented out for unlimited early access
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#767684]">
              <span className="inline-flex items-end gap-[2px] h-2.5">
                {[1, 1, 1, 1, 1, 0.35, 0.35].map((op, i) => (
                  <span
                    key={i}
                    className="w-[2px] h-2.5 rounded-full bg-[#9A9AA8]"
                    style={{ opacity: op }}
                  />
                ))}
              </span>
              <span>92% left</span>
            </div>
            */}

            {/* Project / Engine Pill */}
            <button
              onClick={handlePickProject}
              className="flex items-center gap-1.5 hover:text-[#EDEDEF] transition-colors"
            >
              <Monitor className="w-3 h-3 text-[#787884]" />
              <span>{activeProject ? activeProject.name : 'FrictioneerRoot'}</span>
              <span
                className={`w-[5.5px] h-[5.5px] rounded-full ${
                  unityConnected ? 'bg-[#22C55E]' : 'bg-[#52525E]'
                }`}
              />
              <ChevronDown className="w-3 h-3 opacity-55" />
            </button>
          </div>

          {/* Right Token Readout */}
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#767684]">
            <span className="w-3 h-3 rounded-full border border-white/[0.18] inline-block" />
            <span>
              <strong className="text-[#C8C8D2] font-medium">{tokenLabel}</strong> tokens
            </span>
          </div>
        </div>
      </div>
    )
  }

  // HERO NEW-THREAD COMPOSER (Matches Initial Landing Screenshot)
  return (
    <div className="w-full max-w-[660px] mx-auto relative">
      {showContextBar && (
        <div className="flex items-center gap-3 px-1 mb-2 text-[12px] text-[#8A8A96]">
          <button
            onClick={handlePickProject}
            className="flex items-center gap-1.5 hover:text-[#EDEDEF] transition-colors"
          >
            <Folder className="w-3.5 h-3.5 text-[#787884]" />
            <span>{activeProject ? activeProject.name : 'No project'}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 hover:text-[#EDEDEF] transition-colors"
          >
            <Monitor className="w-3.5 h-3.5 text-[#787884]" />
            <span>{activeProject?.engine || 'Unity 6'}</span>
            <span
              className={`w-[6px] h-[6px] rounded-full ${
                unityConnected ? 'bg-[#22C55E] shadow-[0_0_6px_#22C55E]' : 'bg-[#64646E]'
              }`}
            />
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {heavyPhysicsMode && (
            <span className="ml-auto text-[10.5px] font-mono px-2 py-[2px] rounded-full bg-white/[0.04] border border-white/[0.07] text-[#9A9AA8]">
              PhysX 5 · CoACD · Roslyn
            </span>
          )}
        </div>
      )}

      <div
        className="rounded-[12px] border transition-colors focus-within:border-white/[0.17]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        {attachedImage && (
          <div className="px-3.5 pt-2.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#D8D8E2]">
              <ImageIcon className="w-3 h-3 text-[#60A5FA]" />
              <span>{attachedImage}</span>
              <button
                onClick={() => setAttachedImage(null)}
                className="text-[#80808C] hover:text-white ml-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSubmit()
            }
          }}
          placeholder={placeholder}
          style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
          className="w-full resize-none bg-transparent px-3.5 pt-3 pb-2 text-[13.5px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-y-auto"
        />

        <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between">
          <div className="flex items-center gap-1 relative">
            <button
              onClick={handleAttachImage}
              title="Attach concept image for Image-to-3D"
              className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              title="Physics & Engine Settings"
              className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <div className="relative">
              <button
                onClick={() => setModelOpen((o) => !o)}
                className="h-7 px-2 rounded-md flex items-center gap-1.5 text-[12px] hover:bg-white/[0.06] transition-colors"
              >
                <span className="w-4 h-4 rounded-[3px] flex items-center justify-center overflow-hidden">
                  <img
                    src={currentModel.iconUrl}
                    alt={currentModel.provider}
                    className={
                      currentModel.iconFit === 'cover'
                        ? 'w-full h-full object-cover rounded-[3px]'
                        : 'w-3.5 h-3.5 object-contain'
                    }
                  />
                </span>
                <span className="font-medium text-[#E5E5EC]">{currentModel.name}</span>
                <span className="text-[#787884]">{reasoningLevel}</span>
                <ChevronDown className="w-3 h-3 text-[#6E6E7A]" />
              </button>

              <AnimatePresence>
                {modelOpen && (
                  <ModelPopover
                    onClose={() => setModelOpen(false)}
                    placement={popoverPlacement}
                  />
                )}
              </AnimatePresence>
            </div>
          </div>

          {isSending ? (
            <button
              onClick={stopActiveRun}
              title="Stop generation (Ctrl+.)"
              className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              title={text.trim() ? 'Send (Enter)' : 'Voice command'}
              className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center text-white transition-all active:scale-95"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {text.trim() || attachedImage ? (
                <ArrowUp className="w-4 h-4 stroke-[2.2]" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
