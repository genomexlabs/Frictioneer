import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  Plus,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Mic,
  ArrowUp,
  ArrowRight,
  Pencil,
  Trash2,
  Square,
  Folder,
  Monitor,
  Box,
  Download,
  Loader2,
  Image as ImageIcon,
  FileCode,
  Music,
  FileUp,
  GitBranch,
  Globe,
  Sparkles,
  Terminal,
  BookOpen,
  Shield,
  ShieldCheck,
  Search,
  Check,
  Eye,
  Zap,
  X
} from 'lucide-react'
import { MODELS } from '../data/models'
import { useStudioStore } from '../store/useStudioStore'
import { ModelPopover } from './ModelPopover'

const MAX_IMAGES = 5

interface AttachedFile {
  name: string
  fullPath: string
  ext: string
  category: 'image' | '3d-model' | 'blend-scene' | 'code' | 'audio' | 'file'
  sizeKB: number
  textPreview?: string
  imageDataUrl?: string
}

interface CommandOrMentionOption {
  id: string
  label: string
  description: string
  insertText: string
  badge?: string
  kind: 'slash' | 'skill' | 'system' | 'file'
}

const SLASH_COMMANDS: CommandOrMentionOption[] = [
  {
    id: 'city',
    label: '/city',
    description: 'Build a procedural metric-scale 3D city in Blender + Unity 6 physics',
    insertText: '/city Build a procedural 3D city with road grid, beveled buildings, streetlamps, and Unity 6 vehicle physics ',
    badge: 'Blender',
    kind: 'slash'
  },
  {
    id: 'sculta',
    label: '/sculta',
    description: 'Auto-generate custom 3D game props & models with built-in Sculta (zero GPU)',
    insertText: '/sculta ',
    badge: 'WASM',
    kind: 'slash'
  },
  {
    id: 'blender',
    label: '/blender',
    description: 'Run an iterative headless Blender script (.blend persistence + FBX/GLB export)',
    insertText: '/blender ',
    badge: '3D',
    kind: 'slash'
  },
  {
    id: 'animate',
    label: '/animate',
    description: 'Rig a character or prop and export multi-clip NLA animations (Idle/Walk/Run)',
    insertText: '/animate Rig and export looping NLA animation clips (Idle, Walk, Run) to Unity FBX for ',
    badge: 'NLA',
    kind: 'slash'
  },
  {
    id: 'assets',
    label: '/assets',
    description: 'Search and download free CC0 3D models, 4K PBR textures, and HDRIs',
    insertText: '/assets Search and download free CC0 3D models for ',
    badge: 'CC0',
    kind: 'slash'
  },
  {
    id: 'meshy',
    label: '/meshy',
    description: 'Generate a bespoke hero 3D model via Meshy.ai Remote MCP',
    insertText: '/meshy Generate a hero 3D model via Meshy Remote MCP: ',
    badge: 'MCP',
    kind: 'slash'
  },
  {
    id: 'clone',
    label: '/clone',
    description: 'Clone & mine an open-source Unity game (chop-chop, boss-room, fps-sample, open-kcc)',
    insertText: '/clone Clone open-source reference repo and extract core systems from ',
    badge: 'GitHub',
    kind: 'slash'
  },
  {
    id: 'plan',
    label: '/plan',
    description: 'Score & optimize the multi-agent execution route before building',
    insertText: '/plan Run plan_agent_pipeline and build step by step: ',
    badge: 'Router',
    kind: 'slash'
  },
  {
    id: 'refine',
    label: '/refine',
    description: 'Refine the current build using the Knowledge Base & open-source patterns',
    insertText: '/refine Refine and upgrade the current project using best patterns from the Knowledge Base: ',
    badge: 'KB',
    kind: 'slash'
  },
  {
    id: 'verify',
    label: '/verify',
    description: 'Audit all Unity 6 C# scripts for syntax, Zero-GC, and PhysX 5 compliance',
    insertText: '/verify Run verify_csharp across the project and fix any issues.',
    badge: 'QA',
    kind: 'slash'
  }
]

const STATIC_MENTIONS: CommandOrMentionOption[] = [
  {
    id: 'agents-md',
    label: '@AGENTS.md',
    description: 'Project Knowledge Base & update log',
    insertText: '@AGENTS.md ',
    badge: 'Memory',
    kind: 'system'
  },
  {
    id: 'blender-scene',
    label: '@BlenderScene',
    description: 'Active iterative .blend scene in BlenderScenes/',
    insertText: '@BlenderScene ',
    badge: 'Blender',
    kind: 'system'
  },
  {
    id: 'unity-mcp',
    label: '@UnityMCP',
    description: 'Live Unity 6 Editor MCP hierarchy & Play Mode',
    insertText: '@UnityMCP ',
    badge: 'Unity 6',
    kind: 'system'
  },
  {
    id: 'skill-city',
    label: '@Skill:blender-city-architecture',
    description: 'High-speed bmesh + mesh instancing city generation',
    insertText: '@Skill:blender-city-architecture ',
    badge: 'Skill',
    kind: 'skill'
  },
  {
    id: 'skill-rig',
    label: '@Skill:blender-rigging-animation',
    description: 'Humanoid/vehicle rigging & NLA multi-clip export',
    insertText: '@Skill:blender-rigging-animation ',
    badge: 'Skill',
    kind: 'skill'
  },
  {
    id: 'skill-oss',
    label: '@Skill:opensource-game-architecture',
    description: 'Chop Chop, Boss Room, FPS Sample & OpenKCC patterns',
    insertText: '@Skill:opensource-game-architecture ',
    badge: 'Skill',
    kind: 'skill'
  },
  {
    id: 'skill-unity',
    label: '@Skill:unity-blender-pipeline',
    description: 'AssetPostprocessor, URP materials, LODs & PhysX 5',
    insertText: '@Skill:unity-blender-pipeline ',
    badge: 'Skill',
    kind: 'skill'
  }
]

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
    availableModels,
    reasoningLevel,
    heavyPhysicsMode,
    sendMessage,
    stopActiveRun,
    isSending,
    runningThreadIds,
    topTabs,
    activeTopTabId,
    queuedMessages,
    enqueueMessage,
    removeQueuedMessage,
    steerActiveRun,
    setSettingsOpen,
    setActiveSubTab,
    threads,
    activeThreadId,
    agentPermissions,
    setAgentPermissions
  } = useStudioStore()

  const [text, setText] = useState('')
  const [modelOpen, setModelOpen] = useState(false)
  const [permOpen, setPermOpen] = useState(false)
  const [attachFilter, setAttachFilter] = useState('')
  const [attachNotice, setAttachNotice] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<AttachedFile[]>([])
  const [attachMenuOpen, setAttachMenuOpen] = useState(false)
  const attachMenuRef = useRef<HTMLDivElement | null>(null)
  const [queueCollapsed, setQueueCollapsed] = useState(false)
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([])
  const [menuIndex, setMenuIndex] = useState(0)
  const [menuDismissed, setMenuDismissed] = useState(false)
  const [isMultiline, setIsMultiline] = useState(false)
  const optionItemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [attachAlignRight, setAttachAlignRight] = useState(compact)
  const [permAlignRight, setPermAlignRight] = useState(false)
  const permRef = useRef<HTMLDivElement | null>(null)
  const [blenderStatus, setBlenderStatus] = useState<{
    checked: boolean
    found: boolean
    version: string | null
    installing: boolean
    progress: string
  }>({ checked: false, found: false, version: null, installing: false, progress: '' })
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!showContextBar) return
    let mounted = true
    window.Frictioneer?.blender.detect().then((res) => {
      if (mounted && res) {
        setBlenderStatus((prev) => ({
          ...prev,
          checked: true,
          found: res.found,
          version: res.version
        }))
      }
    })
    const off = window.Frictioneer?.blender.onInstallProgress((msg) => {
      if (mounted) setBlenderStatus((prev) => ({ ...prev, progress: msg }))
    })
    return () => {
      mounted = false
      off?.()
    }
  }, [showContextBar])

  const handleInstallBlender = async () => {
    if (blenderStatus.installing) return
    setBlenderStatus((prev) => ({ ...prev, installing: true, progress: 'Downloading Blender…' }))
    const res = await window.Frictioneer?.blender.install()
    if (res?.ok) {
      setBlenderStatus({
        checked: true,
        found: true,
        version: res.version,
        installing: false,
        progress: ''
      })
    } else {
      setBlenderStatus((prev) => ({
        ...prev,
        installing: false,
        progress: res?.error || 'Install failed'
      }))
    }
  }

  const modelPool = availableModels.length > 0 ? availableModels : MODELS
  const currentModel = modelPool.find((m) => m.id === selectedModelId) ?? modelPool[0]
  const displayModelName = currentModel.name
    .replace(/^NVIDIA\s+NIM\s*[·-]\s*/i, '')
    .replace(/^NVIDIA\s+/i, '')
    .replace(/^Google\s+/i, '')
    .replace(/^Amazon\s+/i, '')
    .replace(/^Meta\s+/i, '')
    .replace(/^OpenAI\s+/i, '')
    .replace(/^Anthropic\s+/i, '')
    .replace(/^Z\.ai\s+/i, '')
    .replace(/\s*\(Tinker\)\s*$/i, '')
    .replace(/\s*\(Ollama Local\)\s*$/i, '')
    .trim()

  // Auto-resize textarea smoothly up to 11 lines (220px), then scroll
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)
    el.style.height = `${Math.max(compact ? 22 : 44, nextHeight)}px`
    setIsMultiline(el.scrollHeight > 32 || text.includes('\n'))
  }, [text, compact])

  const activeTopTab = topTabs.find((t) => t.id === activeTopTabId)
  const isConversationTab = activeTopTab?.kind === 'conversation'
  const activeThreadObj = threads.find((t) => t.id === activeThreadId)
  const isCurrentChatRunning = Boolean(
    isConversationTab &&
      activeThreadObj &&
      (runningThreadIds.includes(activeThreadObj.id) ||
        activeThreadObj.messages.some((m) => m.isPending) ||
        activeThreadObj.sideMessages.some((m) => m.isPending))
  )
  const isViewOnlyRemote = Boolean(
    activeThreadObj?.isRemoteJoined && activeThreadObj?.shareMode === 'view'
  )
  const canSteer =
    !activeThreadObj?.isRemoteJoined || activeThreadObj?.shareMode === 'steer'

  // Ctrl+. keyboard shortcut to stop active agent run
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '.' && isCurrentChatRunning) {
        e.preventDefault()
        stopActiveRun(activeThreadObj?.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isCurrentChatRunning, stopActiveRun, activeThreadObj?.id])

  useEffect(() => {
    const onRestoreDraft = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string; images?: Array<{ name: string; dataUrl: string }> }>).detail
      if (!detail) return
      if (typeof detail.text === 'string') {
        setText(detail.text)
        setIsMultiline(detail.text.includes('\n') || detail.text.length > 70)
      }
      if (Array.isArray(detail.images) && detail.images.length > 0) {
        const restored: AttachedFile[] = detail.images.slice(0, MAX_IMAGES).map((img, i) => ({
          name: img.name || `image-${i + 1}.png`,
          fullPath: `restored://${img.name || i}`,
          ext: img.name?.split('.').pop()?.toLowerCase() || 'png',
          category: 'image',
          sizeKB: Math.max(1, Math.round((img.dataUrl.length * 0.75) / 1024)),
          imageDataUrl: img.dataUrl
        }))
        setAttachments(restored)
      } else {
        setAttachments([])
      }
      setTimeout(() => textareaRef.current?.focus(), 20)
    }
    window.addEventListener('Frictioneer:restore-draft', onRestoreDraft)
    return () => window.removeEventListener('Frictioneer:restore-draft', onRestoreDraft)
  }, [])

  // Auto-calculate horizontal alignment for popups so they never clip outside the resized window
  useEffect(() => {
    if (attachMenuOpen && attachMenuRef.current) {
      const rect = attachMenuRef.current.getBoundingClientRect()
      setAttachAlignRight(rect.left + 324 > window.innerWidth)
    }
  }, [attachMenuOpen])

  useEffect(() => {
    if (permOpen && permRef.current) {
      const rect = permRef.current.getBoundingClientRect()
      setPermAlignRight(rect.left + 316 > window.innerWidth)
    }
  }, [permOpen])

  // Detect active `/` slash command or `@` context mention at end of current text
  const triggerMatch = menuDismissed ? null : text.match(/(?:^|\s)([/@])([^\s]*)$/)
  const activeTrigger = triggerMatch ? (triggerMatch[1] as '/' | '@') : null
  const triggerQuery = triggerMatch ? triggerMatch[2].toLowerCase() : ''

  useEffect(() => {
    setMenuIndex(0)
    if (activeTrigger === '@') {
      window.Frictioneer?.project.listFiles(activeProject?.path).then((files) => {
        if (Array.isArray(files)) setWorkspaceFiles(files)
      })
    }
  }, [activeTrigger, triggerQuery, activeProject?.path])

  // Scroll the highlighted command / mention option into view whenever ArrowUp/ArrowDown moves
  useEffect(() => {
    if (!activeTrigger) return
    const el = optionItemRefs.current[menuIndex]
    if (el) {
      el.scrollIntoView({ block: 'nearest' })
    }
  }, [menuIndex, activeTrigger])

  const matchesCharQuery = (opt: CommandOrMentionOption, q: string): boolean => {
    if (!q) return true
    const labelClean = opt.label.toLowerCase().replace(/^[/@]/, '')
    const haystack = `${labelClean} ${opt.description} ${opt.insertText} ${opt.badge || ''}`.toLowerCase()
    if (haystack.includes(q)) return true
    const targets = [labelClean, opt.description.toLowerCase(), opt.insertText.toLowerCase()]
    return targets.some((target) => {
      let ti = 0
      for (let qi = 0; qi < q.length; qi++) {
        const ch = q[qi]
        while (ti < target.length && target[ti] !== ch) ti++
        if (ti >= target.length) return false
        ti++
      }
      return true
    })
  }

  const triggerOptions: CommandOrMentionOption[] =
    activeTrigger === '/'
      ? SLASH_COMMANDS.filter((c) => matchesCharQuery(c, triggerQuery))
      : activeTrigger === '@'
      ? [
          ...STATIC_MENTIONS,
          ...workspaceFiles.map((f) => ({
            id: `file-${f}`,
            label: `@${f}`,
            description: 'Workspace file',
            insertText: `@${f} `,
            badge: f.split('.').pop()?.toUpperCase() || 'FILE',
            kind: 'file' as const
          }))
        ]
          .filter((m) => matchesCharQuery(m, triggerQuery))
          .slice(0, 14)
      : []

  const applyTriggerOption = (opt: CommandOrMentionOption) => {
    if (!triggerMatch) return
    const replaceLen = triggerMatch[1].length + triggerMatch[2].length
    const nextText = text.slice(0, text.length - replaceLen) + opt.insertText
    setText(nextText)
    setMenuDismissed(false)
    textareaRef.current?.focus()
  }

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (activeTrigger && triggerOptions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setMenuIndex((i) => (i + 1) % triggerOptions.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setMenuIndex((i) => (i - 1 + triggerOptions.length) % triggerOptions.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        applyTriggerOption(triggerOptions[Math.min(menuIndex, triggerOptions.length - 1)])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setMenuDismissed(true)
        return
      }
    }

    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && isSending && canSteer) {
      e.preventDefault()
      handleSubmit('steer')
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const renderCommandMentionPopover = (placement: 'above' | 'below') => {
    if (!activeTrigger || triggerOptions.length === 0) return null
    return (
      <div
        className={`absolute left-0 right-0 z-50 rounded-[11px] bg-[#141418] border border-white/[0.11] shadow-2xl overflow-hidden ${
          placement === 'above' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]'
        }`}
      >
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px] text-[#848490]">
          <span className="font-medium text-[#D4D4DC]">
            {activeTrigger === '/' ? 'Commands' : 'Context & Workspace Mentions'}
          </span>
          <span className="font-mono text-[10px] text-[#666672]">↑↓ Navigate · Enter/Tab Insert</span>
        </div>
        <div className="max-h-[min(240px,42vh)] overflow-y-auto p-1">
          {triggerOptions.map((opt, idx) => {
            const active = idx === menuIndex
            return (
              <button
                key={opt.id}
                ref={(el) => {
                  optionItemRefs.current[idx] = el
                }}
                onMouseEnter={() => setMenuIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  applyTriggerOption(opt)
                }}
                className={`w-full px-2.5 py-2 rounded-[7px] text-left flex items-center justify-between gap-3 border-l-2 transition-all ${
                  active
                    ? 'bg-white/[0.08] text-white border-[#5EEAD4]'
                    : 'text-[#D4D4DC] hover:bg-white/[0.04] border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {opt.kind === 'slash' ? (
                    <Terminal className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                  ) : opt.kind === 'skill' ? (
                    <BookOpen className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                  ) : opt.kind === 'file' ? (
                    <FileCode className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium truncate">{opt.label}</div>
                    <div className="text-[11px] text-[#7E7E8A] truncate">{opt.description}</div>
                  </div>
                </div>
                {opt.badge && (
                  <span className="px-1.5 py-[1px] rounded text-[9.5px] font-mono bg-white/[0.06] text-[#9A9AA8] border border-white/[0.07] shrink-0">
                    {opt.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!attachMenuOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [attachMenuOpen])

  const imageCount = attachments.filter((a) => a.category === 'image').length

  const appendAttachmentsWithLimit = (incoming: AttachedFile[]) => {
    setAttachments((prev) => {
      const seen = new Set(prev.map((p) => p.fullPath))
      let curImgCount = prev.filter((p) => p.category === 'image').length
      const next = [...prev]
      let skippedImg = 0
      for (const item of incoming) {
        if (seen.has(item.fullPath)) continue
        if (item.category === 'image') {
          if (curImgCount >= MAX_IMAGES) {
            skippedImg++
            continue
          }
          curImgCount++
        }
        seen.add(item.fullPath)
        next.push(item)
      }
      if (skippedImg > 0) {
        setAttachNotice(`Maximum ${MAX_IMAGES} images per prompt.`)
        setTimeout(() => setAttachNotice(null), 3000)
      }
      return next
    })
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || [])
    const imgItems = items.filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
    if (imgItems.length === 0) return
    e.preventDefault()

    for (const item of imgItems) {
      const file = item.getAsFile()
      if (!file) continue
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : ''
        if (!dataUrl) return
        const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')
        const name = file.name && file.name !== 'image.png' ? file.name : `pasted-${Date.now()}.${ext}`
        appendAttachmentsWithLimit([
          {
            name,
            fullPath: `clipboard://${name}-${Date.now()}`,
            ext,
            category: 'image',
            sizeKB: Math.max(1, Math.round(file.size / 1024)),
            imageDataUrl: dataUrl
          }
        ])
      }
      reader.readAsDataURL(file)
    }
  }

  const buildAttachmentPromptPrefix = (files: AttachedFile[]): string => {
    // Only include non-image path metadata in prompt text (images travel cleanly as vision payloads)
    const nonImages = files.filter((f) => f.category !== 'image')
    const imagesWithDiskPath = files.filter(
      (f) => f.category === 'image' && !f.fullPath.startsWith('clipboard://')
    )
    const blocks: string[] = []
    for (const f of nonImages) {
      const header = `[ATTACHED ${f.category.toUpperCase()}: name="${f.name}" path="${f.fullPath}" size=${f.sizeKB}KB]`
      if (f.textPreview) {
        blocks.push(`${header}\n\`\`\`${f.ext}\n${f.textPreview}\n\`\`\``)
      } else {
        blocks.push(header)
      }
    }
    if (imagesWithDiskPath.length > 0) {
      blocks.push(
        `[ATTACHED_IMAGES_DISK_PATHS: ${imagesWithDiskPath.map((i) => `${i.name}=${i.fullPath}`).join(', ')}]`
      )
    }
    return blocks.length > 0 ? blocks.join('\n') + '\n\n' : ''
  }

  const handleSubmit = (mode: 'auto' | 'queue' | 'steer' = 'auto') => {
    if (isViewOnlyRemote) return
    if (!text.trim() && attachments.length === 0) return

    const imagePayloads = attachments
      .filter((a) => a.category === 'image' && a.imageDataUrl)
      .slice(0, MAX_IMAGES)
      .map((a) => ({ name: a.name, dataUrl: a.imageDataUrl! }))

    const prefix = buildAttachmentPromptPrefix(attachments)
    const fallbackInstruction =
      !text.trim() && attachments.length > 0
        ? imagePayloads.length > 0 && attachments.every((a) => a.category === 'image')
          ? 'Analyze the attached image(s) carefully and respond or apply changes based on what you see.'
          : `Process the attached ${attachments.map((a) => `${a.category} (${a.name})`).join(', ')} and integrate into the project.`
        : text.trim()
    const finalPrompt = `${prefix}${fallbackInstruction}`

    if (mode === 'steer' && canSteer) {
      steerActiveRun(finalPrompt)
    } else if (mode === 'queue' || isCurrentChatRunning || activeThreadObj?.isRemoteJoined) {
      enqueueMessage(finalPrompt, isSideThread, undefined, imagePayloads)
    } else {
      sendMessage(finalPrompt, isSideThread, imagePayloads)
    }
    setText('')
    setAttachments([])
    setAttachMenuOpen(false)
    setAttachFilter('')
    setIsMultiline(false)
  }

  const handlePickProject = async () => {
    const picked = await window.Frictioneer?.project.selectFolder()
    if (picked) {
      setActiveProject({ name: picked.name, path: picked.path, engine: picked.engine })
    }
  }

  const handleAttachKind = async (kind: 'image' | '3d' | 'code' | 'audio' | 'any') => {
    setAttachMenuOpen(false)
    setAttachFilter('')
    if (window.Frictioneer?.project.selectAttachments) {
      const picked = await window.Frictioneer.project.selectAttachments(kind)
      if (picked && picked.length > 0) {
        appendAttachmentsWithLimit(picked)
      }
    } else if (kind === 'image') {
      const p = await window.Frictioneer?.project.selectReferenceImage()
      if (p) {
        const name = p.split(/[\\/]/).pop() || p
        appendAttachmentsWithLimit([
          { name, fullPath: p, ext: 'png', category: 'image', sizeKB: 1 }
        ])
      }
    }
  }

  const renderAttachmentIcon = (cat: AttachedFile['category']) => {
    if (cat === 'image') return <ImageIcon className="w-3 h-3 text-[#60A5FA]" />
    if (cat === '3d-model' || cat === 'blend-scene') return <Box className="w-3 h-3 text-[#5EEAD4]" />
    if (cat === 'code') return <FileCode className="w-3 h-3 text-[#FBBF24]" />
    if (cat === 'audio') return <Music className="w-3 h-3 text-[#C084FC]" />
    return <FileUp className="w-3 h-3 text-[#A1A1AA]" />
  }

  const renderAttachmentStrip = () => {
    if (attachments.length === 0 && !attachNotice) return null
    const imageAtts = attachments.filter((a) => a.category === 'image')
    const otherAtts = attachments.filter((a) => a.category !== 'image')
    return (
      <div className="px-3.5 pt-2.5 pb-2 border-b border-white/[0.06] space-y-2">
        {imageAtts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {imageAtts.map((att) => (
              <div key={att.fullPath} className="relative group" title={att.name}>
                <div className="w-[54px] h-[54px] rounded-[9px] overflow-hidden border border-white/[0.12] bg-[#0D0D10] flex items-center justify-center">
                  {att.imageDataUrl ? (
                    <img
                      src={att.imageDataUrl}
                      alt={att.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-[#60A5FA]" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((p) => p.fullPath !== att.fullPath))
                  }
                  title={`Remove ${att.name}`}
                  className=" -top-1.5 -right-1.5 absolute w-[18px] h-[18px] rounded-full bg-[#1E1E24] hover:bg-[#2E2E36] border border-white/[0.16] text-[#E4E4EA] hover:text-white flex items-center justify-center shadow-md transition-colors"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
            <span className="text-[10.5px] font-mono text-[#6E6E7A] ml-1">
              {imageAtts.length}/{MAX_IMAGES} images
            </span>
          </div>
        )}

        {otherAtts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {otherAtts.map((att) => (
              <span
                key={att.fullPath}
                title={att.fullPath}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] text-[#D8D8E2]"
              >
                {renderAttachmentIcon(att.category)}
                <span className="max-w-[180px] truncate">{att.name}</span>
                <span className="text-[9.5px] font-mono text-[#787884]">{att.sizeKB}KB</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((p) => p.fullPath !== att.fullPath))
                  }
                  className="text-[#80808C] hover:text-white ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {attachNotice && (
          <div className="text-[11px] text-[#FBBF24] font-medium">{attachNotice}</div>
        )}
      </div>
    )
  }

  const renderAttachmentMenu = (placement: 'above' | 'below') => {
    if (!attachMenuOpen) return null
    const q = attachFilter.trim().toLowerCase()
    const uploadItems = [
      {
        id: 'image',
        title: 'Image / Concept Art',
        sub: 'Vision analysis, UI, Image-to-3D',
        badge: `${imageCount}/${MAX_IMAGES}`,
        icon: <ImageIcon className="w-4 h-4 text-[#60A5FA]" />,
        onClick: () => handleAttachKind('image')
      },
      {
        id: '3d',
        title: '3D Model / .blend Scene',
        sub: 'GLB, FBX, OBJ, Blender file',
        badge: '3D',
        icon: <Box className="w-4 h-4 text-[#5EEAD4]" />,
        onClick: () => handleAttachKind('3d')
      },
      {
        id: 'code',
        title: 'Script, Shader, or Doc',
        sub: 'C#, Python, HLSL, JSON, MD',
        badge: 'Code',
        icon: <FileCode className="w-4 h-4 text-[#FBBF24]" />,
        onClick: () => handleAttachKind('code')
      },
      {
        id: 'audio',
        title: 'Audio / SFX',
        sub: 'WAV, MP3, OGG sound clips',
        badge: 'SFX',
        icon: <Music className="w-4 h-4 text-[#C084FC]" />,
        onClick: () => handleAttachKind('audio')
      },
      {
        id: 'any',
        title: 'Any File…',
        sub: 'PDF, archive, or custom asset',
        badge: 'File',
        icon: <FileUp className="w-4 h-4 text-[#9A9AA8]" />,
        onClick: () => handleAttachKind('any')
      }
    ].filter((it) => !q || it.title.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q))

    const workflowItems = [
      {
        id: 'clone',
        title: 'Clone Open-Source Repo',
        sub: 'Chop Chop, Boss Room, OpenKCC, GitHub',
        badge: 'Git',
        icon: <GitBranch className="w-4 h-4 text-[#9A9AA8]" />,
        onClick: () => {
          setAttachMenuOpen(false)
          setAttachFilter('')
          setText((prev) =>
            prev.trim()
              ? `${prev} (clone reference repo: chop-chop)`
              : 'Clone open-source reference repo (e.g. chop-chop, boss-room, open-kcc, or paste GitHub URL): '
          )
          textareaRef.current?.focus()
        }
      },
      {
        id: 'cc0',
        title: 'Browse Free CC0 3D Assets',
        sub: 'Poly Haven & AmbientCG library',
        badge: 'CC0',
        icon: <Globe className="w-4 h-4 text-[#5EEAD4]" />,
        onClick: () => {
          setAttachMenuOpen(false)
          setAttachFilter('')
          setActiveSubTab('assets')
        }
      }
    ].filter((it) => !q || it.title.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q))

    return (
      <>
        <div className="fixed inset-0 z-40" onClick={() => setAttachMenuOpen(false)} />
        <div
          className={`absolute z-50 w-[316px] max-w-[calc(100vw-24px)] rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] overflow-hidden ${
            attachAlignRight ? 'right-0' : 'left-0'
          } ${placement === 'above' ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)]'}`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
        <div className="pointer-events-none absolute top-0 right-0 w-[160px] h-[72px] dither-accent-corner" />
        {/* Search / Filter Header (Same as ModelPopover) */}
        <div
          className="relative z-10 h-[40px] px-3 flex items-center gap-2 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-3.5 h-3.5 text-[#808090] shrink-0" />
          <input
            autoFocus
            value={attachFilter}
            onChange={(e) => setAttachFilter(e.target.value)}
            placeholder="Attach files & assets…"
            className="flex-1 bg-transparent text-[12.5px] text-[#EDEDEF] placeholder:text-[#7E7E8A] outline-none"
          />
          <span className="px-1.5 py-[2px] rounded-[5px] bg-[#131418]/90 border border-white/[0.1] text-[10.5px] font-mono text-[#D2D2DC] shrink-0">
            Paste Ctrl+V
          </span>
        </div>

        <div className="max-h-[min(340px,calc(100vh-140px))] overflow-y-auto py-1.5">
          {uploadItems.length > 0 && (
            <div className="mb-1">
              <div className="px-3 py-1 text-[11px] font-medium text-[#737380]">
                Files &amp; Media
              </div>
              {uploadItems.map((it) => (
                <button
                  key={it.id}
                  onClick={it.onClick}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-white/[0.055] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-[5px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center shrink-0">
                      {it.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#ECECF0] truncate">
                        {it.title}
                      </div>
                      <div className="text-[11px] text-[#767684] truncate">{it.sub}</div>
                    </div>
                  </div>
                  <span className="px-1.5 py-[1px] rounded-[5px] text-[10px] font-mono bg-white/[0.05] text-[#9A9AA8] border border-white/[0.07] shrink-0">
                    {it.badge}
                  </span>
                </button>
              ))}
            </div>
          )}

          {workflowItems.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-[#737380]">
                External Sources
              </div>
              {workflowItems.map((it) => (
                <button
                  key={it.id}
                  onClick={it.onClick}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-white/[0.055] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-[5px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center shrink-0">
                      {it.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#ECECF0] truncate">
                        {it.title}
                      </div>
                      <div className="text-[11px] text-[#767684] truncate">{it.sub}</div>
                    </div>
                  </div>
                  <span className="px-1.5 py-[1px] rounded-[5px] text-[10px] font-mono bg-white/[0.05] text-[#9A9AA8] border border-white/[0.07] shrink-0">
                    {it.badge}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      </>
    )
  }

  const permLabel =
    agentPermissions.mode === 'full-auto'
      ? 'Full Auto'
      : agentPermissions.mode === 'read-only'
      ? 'Read-Only'
      : 'Balanced'

  const renderPermissionIcon = (className = 'w-3.5 h-3.5') => {
    if (agentPermissions.mode === 'full-auto') {
      return <Zap className={`${className} text-[#FBBF24]`} />
    }
    if (agentPermissions.mode === 'read-only') {
      return <Eye className={`${className} text-[#60A5FA]`} />
    }
    const allCapsEnabled =
      agentPermissions.allowShell &&
      agentPermissions.allowBlender &&
      agentPermissions.allowWebAndRepos
    return allCapsEnabled ? (
      <ShieldCheck className={`${className} text-[#5EEAD4]`} />
    ) : (
      <Shield className={`${className} text-[#F59E0B]`} />
    )
  }

  const permBadgeClasses =
    agentPermissions.mode === 'full-auto'
      ? 'bg-[#2B2212] text-[#FBBF24] border-[#F59E0B]/30'
      : agentPermissions.mode === 'read-only'
      ? 'bg-[#122033] text-[#60A5FA] border-[#3B82F6]/30'
      : 'bg-[#143322] text-[#4ADE80] border-[#22C55E]/25'

  const renderPermissionsPopover = (placement: 'above' | 'below') => {
    if (!permOpen) return null
    const modes: Array<{
      id: 'balanced' | 'full-auto' | 'read-only'
      title: string
      desc: string
      icon: React.ReactNode
    }> = [
      {
        id: 'balanced',
        title: 'Balanced (Recommended)',
        desc: 'Workspace read/write, C# verify & custom tool toggles',
        icon: <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
      },
      {
        id: 'full-auto',
        title: 'Full Auto',
        desc: 'Unrestricted workspace edits, Blender, shell & repo mining',
        icon: <Zap className="w-4 h-4 text-[#FBBF24]" />
      },
      {
        id: 'read-only',
        title: 'Plan / Read-Only',
        desc: 'Inspect files & plan architecture without editing disk',
        icon: <Eye className="w-4 h-4 text-[#60A5FA]" />
      }
    ]

    const toggles = [
      {
        key: 'allowShell' as const,
        label: 'Shell Commands',
        sub: 'PowerShell / dotnet build',
        icon: <Terminal className="w-3.5 h-3.5 text-[#8E8E9B]" />,
        value: agentPermissions.allowShell
      },
      {
        key: 'allowBlender' as const,
        label: 'Headless Blender',
        sub: 'Local / Cloud 3D export',
        icon: <Box className="w-3.5 h-3.5 text-[#8E8E9B]" />,
        value: agentPermissions.allowBlender
      },
      {
        key: 'allowWebAndRepos' as const,
        label: 'Web Docs & GitHub',
        sub: 'Docs lookup & repo clone',
        icon: <Globe className="w-3.5 h-3.5 text-[#8E8E9B]" />,
        value: agentPermissions.allowWebAndRepos
      }
    ]

    return (
      <>
        <div className="fixed inset-0 z-40" onClick={() => setPermOpen(false)} />
        <div
          className={`absolute z-50 w-[308px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-120px)] overflow-y-auto rounded-[12px] border shadow-[0_18px_50px_rgba(0,0,0,0.68)] ${
            permAlignRight ? 'right-0' : 'left-0'
          } ${placement === 'above' ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)]'}`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)'
          }}
        >
          <div className="pointer-events-none absolute top-0 right-0 w-[160px] h-[72px] dither-accent-corner" />
          <div
            className="relative z-10 h-[40px] px-3.5 flex items-center justify-between border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              {renderPermissionIcon('w-3.5 h-3.5')}
              <span className="text-[12.5px] font-semibold text-[#F4F4F7]">Agent Permissions</span>
            </div>
            <span className={`px-1.5 py-[1px] rounded-[5px] text-[10px] font-mono border ${permBadgeClasses}`}>
              {permLabel}
            </span>
          </div>

          <div className="py-1.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="px-3 py-1 text-[11px] font-medium text-[#737380]">Execution Mode</div>
            {modes.map((m) => {
              const active = agentPermissions.mode === m.id
              return (
                <button
                  key={m.id}
                  onClick={() => setAgentPermissions({ mode: m.id })}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                    active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.045]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-[5px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center shrink-0">
                      {m.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[#ECECF0] truncate">
                        {m.title}
                      </div>
                      <div className="text-[11px] text-[#767684] truncate">{m.desc}</div>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />}
                </button>
              )
            })}
          </div>

          <div className="p-3.5 space-y-2.5">
            <div className="text-[11px] font-medium text-[#737380]">Capabilities</div>
            {toggles.map((tg) => {
              const disabled = agentPermissions.mode === 'read-only' && tg.key !== 'allowWebAndRepos'
              return (
                <div
                  key={tg.key}
                  className={`flex items-center justify-between gap-2 ${disabled ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {tg.icon}
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#DCDCE2] leading-tight">
                        {tg.label}
                      </div>
                      <div className="text-[10.5px] text-[#767684]">{tg.sub}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setAgentPermissions({ [tg.key]: !tg.value })}
                    className={`w-[34px] h-[19px] rounded-full p-[2px] transition-colors flex items-center ${
                      tg.value ? 'bg-[#3860E6] justify-end' : 'bg-[#2C2C36] justify-start'
                    }`}
                  >
                    <span className="w-[15px] h-[15px] rounded-full bg-white shadow-sm block" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </>
    )
  }

  // COMPACT CONVERSATION COMPOSER (Exact match to active thread screenshots: 1-row slim bar -> expands to 11 lines, metadata footer underneath)
  if (compact) {
    const hasContent = Boolean(text.trim() || attachments.length > 0)
    const realTokens = activeThreadObj?.tokensUsed ?? 0
    const tokenLabel =
      realTokens >= 1000000
        ? `${(realTokens / 1000000).toFixed(2)}M`
        : realTokens >= 1000
        ? `${(realTokens / 1000).toFixed(1)}K`
        : `${realTokens}`

    return (
      <div className="w-full max-w-[840px] mx-auto relative">
        {renderCommandMentionPopover('above')}

        {/* Antigravity-style Collapsible Queued Messages & Steer Tray */}
        {queuedMessages.length > 0 && (
          <div className="mb-2 rounded-[12px] bg-[#131316] border border-white/[0.09] overflow-hidden shadow-lg">
            <button
              onClick={() => setQueueCollapsed((c) => !c)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[12.5px] font-medium text-[#D8D8E0]">Queued Messages</span>
                <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-white/[0.09] text-[11px] font-mono text-[#E4E4EA] flex items-center justify-center">
                  {queuedMessages.length}
                </span>
                <span className="text-[12px] text-[#7A7A86] truncate">
                  Sends after agent finishes working
                </span>
              </div>
              {queueCollapsed ? (
                <ChevronUp className="w-4 h-4 text-[#80808C] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#80808C] shrink-0" />
              )}
            </button>

            {!queueCollapsed && (
              <div className="px-3.5 pb-2.5 divide-y divide-white/[0.05]">
                {queuedMessages.map((q) => (
                  <div
                    key={q.id}
                    className="py-2 flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-[#EFEFF3] leading-snug line-clamp-2">
                        {q.text}
                      </p>
                      {q.author && activeThreadObj?.shareId && (
                        <span className="text-[10.5px] text-[#6E6E7A] mt-0.5 inline-block">
                          from {q.author}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0 text-[#888894]">
                      {canSteer && (
                        <button
                          onClick={() => {
                            removeQueuedMessage(q.id)
                            steerActiveRun(q.text, q.author)
                          }}
                          title="Send now / Steer running agent immediately"
                          className="w-7 h-7 rounded-md flex items-center justify-center hover:text-white hover:bg-white/[0.08] transition-colors"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          removeQueuedMessage(q.id)
                          setText(q.text)
                          if (q.images && q.images.length > 0) {
                            appendAttachmentsWithLimit(
                              q.images.map((im, idx) => ({
                                name: im.name,
                                fullPath: `queued://${im.name}-${idx}-${Date.now()}`,
                                ext: im.name.split('.').pop() || 'png',
                                category: 'image' as const,
                                sizeKB: 1,
                                imageDataUrl: im.dataUrl
                              }))
                            )
                          }
                          textareaRef.current?.focus()
                        }}
                        title="Edit queued message"
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:text-white hover:bg-white/[0.08] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeQueuedMessage(q.id)}
                        title="Delete queued message"
                        className="w-7 h-7 rounded-md flex items-center justify-center hover:text-[#F87171] hover:bg-white/[0.08] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div
          className="rounded-[10px] border transition-colors focus-within:border-white/[0.15] bg-[#161618]"
          style={{
            borderColor: 'var(--border-subtle)'
          }}
        >
          {renderAttachmentStrip()}

          {isMultiline ? (
            /* Multi-line expanded mode (up to 11 lines / 220px, then scrollable) */
            <div className="flex flex-col">
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                onChange={(e) => {
                  setMenuDismissed(false)
                  setText(e.target.value)
                }}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                disabled={isViewOnlyRemote}
                placeholder={
                  isViewOnlyRemote
                    ? 'View-only shared chat (live updates enabled)'
                    : placeholder
                }
                style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
                className="w-full resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-[13px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-y-auto"
              />
              <div className="px-2.5 pb-2 pt-1 flex items-center justify-end gap-1.5">
                <div className="relative" ref={attachMenuRef}>
                  <button
                    onClick={() => setAttachMenuOpen((o) => !o)}
                    title="Attach files, 3D models, images, scripts, or audio"
                    className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                      attachMenuOpen
                        ? 'text-white bg-white/[0.1]'
                        : 'text-[#8B8B96] hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {renderAttachmentMenu('above')}
                </div>
                {isCurrentChatRunning && !hasContent ? (
                  <button
                    onClick={() => stopActiveRun(activeThreadObj?.id)}
                    title="Stop generation (Ctrl+.)"
                    className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                ) : (
                  <>
                    {!isCurrentChatRunning && (
                      <button
                        title="Voice input"
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
                      >
                        <Mic className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => handleSubmit()}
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
                onChange={(e) => {
                  setMenuDismissed(false)
                  setText(e.target.value)
                }}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                disabled={isViewOnlyRemote}
                placeholder={
                  isViewOnlyRemote
                    ? 'View-only shared chat (live updates enabled)'
                    : placeholder
                }
                style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
                className="flex-1 resize-none bg-transparent text-[13px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-hidden"
              />
              <div className="relative shrink-0" ref={attachMenuRef}>
                <button
                  onClick={() => setAttachMenuOpen((o) => !o)}
                  title="Attach files, 3D models, images, scripts, or audio"
                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                    attachMenuOpen
                      ? 'text-white bg-white/[0.1]'
                      : 'text-[#8B8B96] hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                </button>
                {renderAttachmentMenu('above')}
              </div>
              {isCurrentChatRunning && !hasContent ? (
                <button
                  onClick={() => stopActiveRun(activeThreadObj?.id)}
                  title="Stop generation (Ctrl+.)"
                  className="w-[28px] h-[28px] rounded-[7px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95 shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              ) : (
                <button
                  onClick={() => handleSubmit()}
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

        {/* Footer Metadata Bar below Composer */}
        <div className="mt-2 px-1 flex items-center justify-between gap-2 text-[11.5px] text-[#7E7E8B] select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Agent Permissions Selector Pill */}
            <div className="relative shrink-0" ref={permRef}>
              <button
                onClick={() => setPermOpen((o) => !o)}
                title="Agent Permissions"
                className="h-7 px-2 rounded-md flex items-center gap-1.5 text-[12px] text-[#B8B8C4] hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                {renderPermissionIcon('w-3.5 h-3.5 shrink-0')}
                <span>{permLabel}</span>
                <ChevronDown className="w-3 h-3 text-[#6E6E7A] shrink-0" />
              </button>
              {renderPermissionsPopover('above')}
            </div>

            <div className="relative min-w-0">
              <button
                onClick={() => setModelOpen((o) => !o)}
                className="flex items-center gap-1.5 hover:text-[#EDEDEF] transition-colors whitespace-nowrap min-w-0"
              >
                <span className="w-4 h-4 rounded-[3px] flex items-center justify-center overflow-hidden shrink-0">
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
                <span className="font-medium text-[#D6D6DF] truncate">{displayModelName}</span>
                <span className="text-[#787884] shrink-0">{reasoningLevel}</span>
                <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
              </button>

              <AnimatePresence>
                {modelOpen && (
                  <ModelPopover onClose={() => setModelOpen(false)} placement="above" />
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Token Readout */}
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#767684] whitespace-nowrap shrink-0">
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

          {blenderStatus.checked && (
            blenderStatus.found ? (
              <span
                title={`Local Headless Blender ${blenderStatus.version || ''} Ready`}
                className="flex items-center gap-1.5 text-[#8A8A96] select-none"
              >
                <Box className="w-3.5 h-3.5 text-[#787884]" />
                <span>Blender {blenderStatus.version?.split('.').slice(0, 2).join('.') || ''}</span>
                <span className="w-[6px] h-[6px] rounded-full bg-[#22C55E] shadow-[0_0_6px_#22C55E]" />
              </span>
            ) : (
              <button
                onClick={handleInstallBlender}
                disabled={blenderStatus.installing}
                title={
                  blenderStatus.progress ||
                  'One-click silent install of free Blender for local headless city/3D/animation export (Cloud fallback used if not installed)'
                }
                className="flex items-center gap-1.5 text-[#5EEAD4] hover:text-white transition-colors disabled:opacity-60"
              >
                {blenderStatus.installing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{blenderStatus.installing ? 'Installing Blender…' : 'Install Blender'}</span>
              </button>
            )
          )}

          {heavyPhysicsMode && (
            <span className="ml-auto text-[10.5px] font-mono px-2 py-[2px] rounded-full bg-white/[0.04] border border-white/[0.07] text-[#9A9AA8]">
              PhysX 5 · CoACD · Roslyn
            </span>
          )}
        </div>
      )}

      <div
        className="rounded-[12px] border transition-colors focus-within:border-white/[0.17] relative"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        {renderCommandMentionPopover(popoverPlacement)}
        {renderAttachmentStrip()}

        <textarea
          ref={textareaRef}
          rows={2}
          value={text}
          onChange={(e) => {
            setMenuDismissed(false)
            setText(e.target.value)
          }}
          onKeyDown={handleComposerKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder}
          style={{ lineHeight: `${LINE_HEIGHT_PX}px`, maxHeight: `${MAX_TEXTAREA_HEIGHT}px` }}
          className="w-full resize-none bg-transparent px-3.5 pt-3 pb-2 text-[13.5px] text-[#F1F1F4] placeholder:text-[#5E5E6A] outline-none overflow-y-auto"
        />

        <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between">
          <div className="flex items-center gap-1 relative">
            <div className="relative" ref={attachMenuRef}>
              <button
                onClick={() => setAttachMenuOpen((o) => !o)}
                title="Attach files, 3D models, images, scripts, or audio"
                className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors ${
                  attachMenuOpen
                    ? 'text-white bg-white/[0.1]'
                    : 'text-[#8B8B96] hover:text-white hover:bg-white/[0.07]'
                }`}
              >
                <Plus className="w-4 h-4" />
              </button>
              {renderAttachmentMenu(popoverPlacement)}
            </div>

            <button
              onClick={() => setSettingsOpen(true)}
              title="Physics & Engine Settings"
              className="w-7 h-7 rounded-md flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <div className="relative" ref={permRef}>
              <button
                onClick={() => setPermOpen((o) => !o)}
                title="Agent Permissions"
                className="h-7 px-2 rounded-md flex items-center gap-1.5 text-[12px] text-[#B8B8C4] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {renderPermissionIcon('w-3.5 h-3.5')}
                <span>{permLabel}</span>
                <ChevronDown className="w-3 h-3 text-[#6E6E7A]" />
              </button>
              {renderPermissionsPopover(popoverPlacement)}
            </div>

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
                <span className="font-medium text-[#E5E5EC] whitespace-nowrap">{displayModelName}</span>
                <span className="text-[#787884] whitespace-nowrap">{reasoningLevel}</span>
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

          {isCurrentChatRunning && !(text.trim() || attachments.length > 0) ? (
            <button
              onClick={() => stopActiveRun(activeThreadObj?.id)}
              title="Stop generation (Ctrl+.)"
              className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center bg-[#2A2B32] hover:bg-[#3A3B44] text-white border border-white/[0.12] transition-all active:scale-95"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          ) : (
            <button
              onClick={() => handleSubmit()}
              title={text.trim() ? 'Send (Enter)' : 'Voice command'}
              className="w-[30px] h-[30px] rounded-[8px] flex items-center justify-center text-white transition-all active:scale-95"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {text.trim() || attachments.length > 0 ? (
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
