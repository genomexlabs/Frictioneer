import React, { useEffect, useState } from 'react'
import {
  Search,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Minus,
  Square,
  Copy,
  Compass,
  SquarePen,
  Monitor,
  ArrowUpCircle,
  Settings
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { Tooltip } from './Tooltip'

export const TitleBar: React.FC = () => {
  const {
    sidebarOpen,
    sidebarWidth,
    toggleSidebar,
    topTabs,
    activeTopTabId,
    setActiveTopTab,
    openNewThreadTab,
    closeTopTab,
    unityConnected,
    setSettingsOpen
  } = useStudioStore()

  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    window.Frictioneer?.window.isMaximized().then(setIsMaximized).catch(() => {})
    const off = window.Frictioneer?.window.onMaximizedChange((v) => setIsMaximized(v))
    return () => {
      off?.()
    }
  }, [])

  return (
    <header
      className="h-[42px] w-full flex items-center select-none shrink-0 app-drag"
      style={{ backgroundColor: 'var(--bg-chrome)' }}
    >
      {/* Left controls aligned over sidebar */}
      <div
        className="shrink-0 px-3 flex items-center justify-end gap-1 app-no-drag transition-[width] duration-75"
        style={{ width: `${sidebarOpen ? sidebarWidth : 132}px` }}
      >
        <Tooltip label="Search plugins" side="bottom">
          <button
            onClick={() => useStudioStore.getState().openExploreTab('plugins')}
            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#787884] hover:text-[#EDEDEF] hover:bg-[#1F1F26] transition-colors"
          >
            <Search className="w-[14px] h-[14px]" />
          </button>
        </Tooltip>
        <Tooltip label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'} side="bottom">
          <button
            onClick={toggleSidebar}
            className={`w-7 h-7 rounded-[7px] flex items-center justify-center transition-colors ${
              sidebarOpen
                ? 'text-[#B5B5C0] hover:text-white hover:bg-[#1F1F26]'
                : 'text-[#64646E] hover:text-white hover:bg-[#1F1F26]'
            }`}
          >
            <PanelLeft className="w-[14px] h-[14px]" />
          </button>
        </Tooltip>
        <Tooltip label="Back" side="bottom">
          <button className="w-6 h-7 rounded-[7px] flex items-center justify-center text-[#52525C] hover:text-[#A0A0AC] hover:bg-[#1F1F26] transition-colors">
            <ChevronLeft className="w-[14px] h-[14px]" />
          </button>
        </Tooltip>
        <Tooltip label="Forward" side="bottom">
          <button className="w-6 h-7 rounded-[7px] flex items-center justify-center text-[#52525C] hover:text-[#A0A0AC] hover:bg-[#1F1F26] transition-colors">
            <ChevronRight className="w-[14px] h-[14px]" />
          </button>
        </Tooltip>
      </div>

      {/* Top-level tab strip */}
      <div className="flex-1 flex items-center gap-1.5 px-1.5 overflow-x-auto no-scrollbar">
        {topTabs.map((tab) => {
          const active = tab.id === activeTopTabId
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTopTab(tab.id)}
              className={`group app-no-drag h-[30px] min-w-[142px] max-w-[208px] px-2.5 rounded-[7px] flex items-center gap-2 text-[12.5px] cursor-pointer transition-all border ${
                active
                  ? 'bg-[#1B1B20] text-[#F1F1F4] border-white/[0.09] shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
                  : 'bg-[#131317]/70 text-[#8B8B96] border-transparent hover:bg-[#18181D] hover:text-[#D4D4DC]'
              }`}
            >
              {tab.kind === 'explore' ? (
                <Compass className="w-[13px] h-[13px] shrink-0 text-[#9B9BA8]" />
              ) : tab.kind === 'settings' ? (
                <Settings className="w-[13px] h-[13px] shrink-0 text-[#9B9BA8]" />
              ) : tab.kind === 'new-thread' ? (
                <SquarePen className="w-[13px] h-[13px] shrink-0 text-[#9B9BA8]" />
              ) : (
                <Monitor className="w-[13px] h-[13px] shrink-0 text-[#9B9BA8]" />
              )}
              <span className="truncate flex-1 font-medium tracking-[-0.01em]">{tab.title}</span>
              {topTabs.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    closeTopTab(tab.id)
                  }}
                  className="opacity-0 group-hover:opacity-100 w-4 h-4 rounded flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.08] transition-all"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        })}

        <button
          onClick={openNewThreadTab}
          title="New thread tab"
          className="app-no-drag w-7 h-7 rounded-md flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
        >
          <Plus className="w-[14px] h-[14px]" />
        </button>
      </div>

      {/* Right Engine Bridge pill + native Windows window controls */}
      <div className="flex items-center gap-1 pr-1.5 app-no-drag shrink-0">
        <button
          onClick={() => setSettingsOpen(true)}
          className="mr-2 h-[24px] px-2.5 rounded-full flex items-center gap-1.5 text-[11.5px] font-medium transition-colors"
          style={{
            color: unityConnected ? '#86A5FF' : '#9898A2',
            backgroundColor: unityConnected ? 'rgba(var(--accent-rgb), 0.13)' : 'rgba(255,255,255,0.05)'
          }}
        >
          <ArrowUpCircle className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>{unityConnected ? 'Unity 6 Bridge' : 'Connect Unity'}</span>
        </button>

        <button
          onClick={() => window.Frictioneer?.window.minimize()}
          className="w-9 h-8 rounded flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
          title="Minimize"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={async () => {
            const max = await window.Frictioneer?.window.maximize()
            if (typeof max === 'boolean') setIsMaximized(max)
          }}
          className="w-9 h-8 rounded flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-white/[0.07] transition-colors"
          title={isMaximized ? 'Restore' : 'Maximize'}
        >
          {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={() => window.Frictioneer?.window.close()}
          className="w-9 h-8 rounded flex items-center justify-center text-[#8B8B96] hover:text-white hover:bg-[#E5484D] transition-colors"
          title="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  )
}
