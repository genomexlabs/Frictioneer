import React, { useState } from 'react'
import {
  Search,
  Box,
  Radio,
  Terminal as TerminalIcon,
  Layers,
  FileCode2,
  Plus,
  Wrench,
  Compass,
  X
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { Tooltip } from './Tooltip'

interface LauncherOption {
  id: string
  label: string
  hint: string
  icon: React.ReactNode
  action: () => void
}

export const RightPaneLauncher: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    toggleViewportSplit,
    setViewportMode,
    toggleTerminalOpen,
    setActiveSubTab,
    openSettingsTab,
    openExploreTab
  } = useStudioStore()

  const [query, setQuery] = useState('')

  const options: LauncherOption[] = [
    {
      id: 'viewport-3d',
      label: 'Live 3D Viewport',
      hint: 'PhysX 5 sandbox & CoACD hulls',
      icon: <Box className="w-3.5 h-3.5" />,
      action: () => {
        setViewportMode('sandbox-3d')
        toggleViewportSplit()
      }
    },
    {
      id: 'unity-stream',
      label: 'Unity Real-Time Stream',
      hint: 'Live Unity Editor camera (:8090)',
      icon: <Radio className="w-3.5 h-3.5" />,
      action: () => {
        setViewportMode('unity-webrtc')
        toggleViewportSplit()
      }
    },
    {
      id: 'terminal',
      label: 'Terminal',
      hint: 'PowerShell in active project root',
      icon: <TerminalIcon className="w-3.5 h-3.5" />,
      action: () => {
        toggleTerminalOpen()
      }
    },
    {
      id: 'assets-cc0',
      label: '3D Assets & Free CC0',
      hint: 'Poly Haven 4K, Unity Free Kits & Image-to-3D',
      icon: <Layers className="w-3.5 h-3.5" />,
      action: () => {
        setActiveSubTab('assets')
      }
    },
    {
      id: 'code-charter',
      label: 'C# Code & AAA Charter',
      hint: 'Modular .asmdef & Unity scripts',
      icon: <FileCode2 className="w-3.5 h-3.5" />,
      action: () => {
        setActiveSubTab('code')
      }
    },
    {
      id: 'side-thread',
      label: 'New side thread',
      hint: 'Explore a mechanic in isolation',
      icon: <Plus className="w-3.5 h-3.5" />,
      action: () => {
        setActiveSubTab('side')
      }
    },
    {
      id: 'setup-bridge',
      label: 'Setup & Engine Bridge',
      hint: 'Unity MCP, Tinker/OpenRouter keys & root',
      icon: <Wrench className="w-3.5 h-3.5" />,
      action: () => {
        openSettingsTab('projects')
      }
    },
    {
      id: 'explore-all',
      label: 'Explore Plugins & Themes',
      hint: 'Heavy physics packs, skills & palettes',
      icon: <Compass className="w-3.5 h-3.5" />,
      action: () => {
        openExploreTab('plugins')
      }
    }
  ]

  const filtered = options.filter((o) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return o.label.toLowerCase().includes(q) || o.hint.toLowerCase().includes(q)
  })

  return (
    <div
      className="h-full w-full flex flex-col select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top "+ New tab" Header Bar */}
      <div
        className="h-[42px] px-3 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5">
          <span className="h-[26px] px-2.5 rounded-[7px] bg-[#1A1A1C] border border-white/[0.08] inline-flex items-center gap-1.5 text-[12px] font-medium text-[#ECECEF]">
            <Plus className="w-3 h-3 text-[#98989E]" />
            <span>New tab</span>
          </span>
        </div>

        <Tooltip label="Close side panel" side="bottom">
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#78787E] hover:text-white hover:bg-[#1E1E20] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Search Bar with Classic Teal Focus Border */}
      <div className="p-3 pb-2">
        <div
          className="h-[36px] px-3 rounded-[8px] bg-[#161617] border flex items-center gap-2 transition-colors"
          style={{ borderColor: 'rgba(var(--accent-rgb), 0.55)' }}
        >
          <Search className="w-3.5 h-3.5 text-[#78787E] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].action()
              }
            }}
            placeholder="Search viewport, terminal, assets and tools"
            className="flex-1 bg-transparent text-[12.5px] text-[#EDEDEF] placeholder:text-[#64646A] outline-none"
          />
          <kbd className="px-1.5 py-[1px] rounded bg-[#202022] border border-white/[0.08] font-mono text-[10px] text-[#84848A]">
            /
          </kbd>
        </div>
      </div>

      {/* Vertical Tool Launcher List */}
      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {filtered.map((opt) => (
          <button
            key={opt.id}
            onClick={opt.action}
            className="w-full px-2.5 py-2 rounded-[7px] flex items-center justify-between gap-2 text-left hover:bg-[#1B1B1D] transition-colors group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[#84848A] group-hover:text-[#ECECEF] transition-colors shrink-0">
                {opt.icon}
              </span>
              <span className="text-[12.5px] font-medium text-[#E4E4E8] group-hover:text-white truncate">
                {opt.label}
              </span>
            </div>
            <span className="text-[11px] text-[#64646A] truncate max-w-[165px] hidden sm:inline">
              {opt.hint}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
