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
  Settings,
  ArrowUpCircle,
  Loader2,
  RotateCw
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
    appUpdate,
    setAppUpdate,
    dismissUpdateBanner
  } = useStudioStore()

  const [isMaximized, setIsMaximized] = useState(false)
  const [updatePopoverOpen, setUpdatePopoverOpen] = useState(false)

  const showUpdatePill =
    !appUpdate.dismissed &&
    (appUpdate.phase === 'available' ||
      appUpdate.phase === 'downloading' ||
      appUpdate.phase === 'downloaded')

  const handleTriggerUpdateAction = () => {
    if (appUpdate.isPreview) {
      if (appUpdate.phase === 'available') {
        setUpdatePopoverOpen(false)
        setAppUpdate({ phase: 'downloading', percent: 18 })
        setTimeout(() => setAppUpdate({ phase: 'downloading', percent: 58 }), 650)
        setTimeout(() => setAppUpdate({ phase: 'downloading', percent: 92 }), 1300)
        setTimeout(() => setAppUpdate({ phase: 'downloaded', percent: 100 }), 1850)
      } else if (appUpdate.phase === 'downloaded') {
        dismissUpdateBanner()
      }
      return
    }

    if (appUpdate.phase === 'downloaded') {
      window.Frictioneer?.updater.install(appUpdate.downloadUrl)
    } else if (appUpdate.phase === 'available') {
      setUpdatePopoverOpen(false)
      window.Frictioneer?.updater.check()
    }
  }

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
              className={`group app-no-drag h-[29px] min-w-[138px] max-w-[214px] px-3 rounded-full flex items-center gap-2 text-[12.5px] cursor-pointer transition-all border ${
                active
                  ? 'bg-[#25262C] text-[#F4F4F6] border-white/[0.11] shadow-[0_2px_8px_rgba(0,0,0,0.42)]'
                  : 'bg-[#191A1F] text-[#9A9AA6] border-white/[0.04] hover:bg-[#23242A] hover:text-[#EFEFF4] hover:border-white/[0.08]'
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
              <button
                type="button"
                title="Close tab"
                onClick={(e) => {
                  e.stopPropagation()
                  closeTopTab(tab.id)
                }}
                className="opacity-0 group-hover:opacity-100 w-4 h-4 rounded-full flex items-center justify-center text-[#8A8A96] hover:text-white hover:bg-white/[0.12] transition-all shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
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

      {/* Antigravity-style Update Pill + Native Windows window controls */}
      <div className="flex items-center gap-1 pr-1.5 app-no-drag shrink-0 relative">
        {showUpdatePill && (
          <div className="relative mr-1.5">
            {appUpdate.phase === 'downloaded' ? (
              <button
                onClick={handleTriggerUpdateAction}
                className="h-[25px] px-2.5 rounded-full bg-[#F2F2F5] hover:bg-white text-[#0A0A0B] text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <RotateCw className="w-3 h-3 stroke-[2.4]" />
                <span>Restart to update v{appUpdate.latestVersion}</span>
              </button>
            ) : appUpdate.phase === 'downloading' ? (
              <div className="h-[25px] px-2.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-[#D8D8E2] text-[11.5px] font-medium flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin text-[#5EEAD4]" />
                <span>Updating {appUpdate.percent ?? 0}%</span>
              </div>
            ) : (
              <button
                onClick={() => setUpdatePopoverOpen((o) => !o)}
                className="h-[25px] px-2.5 rounded-full bg-[#2B948B]/18 hover:bg-[#2B948B]/28 border border-[#2B948B]/45 text-[#5EEAD4] text-[11.5px] font-medium flex items-center gap-1.5 transition-colors"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                <span>Update v{appUpdate.latestVersion}</span>
              </button>
            )}

            {updatePopoverOpen && appUpdate.phase === 'available' && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setUpdatePopoverOpen(false)}
                />
                <div className="absolute right-0 top-[calc(100%+8px)] w-[290px] rounded-[11px] bg-[#16171B] border border-white/[0.1] shadow-[0_20px_50px_rgba(0,0,0,0.75)] p-3.5 z-50 text-left space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-semibold text-white">
                        Frictioneer v{appUpdate.latestVersion} available
                      </div>
                      <div className="text-[11px] text-[#7E7E8A] mt-0.5 font-mono">
                        Current: v{appUpdate.currentVersion}
                        {appUpdate.isPreview ? ' · Preview' : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setUpdatePopoverOpen(false)
                        dismissUpdateBanner()
                      }}
                      className="w-5 h-5 rounded flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.08]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  {appUpdate.releaseNotes && (
                    <p className="text-[12px] text-[#A4A4B2] leading-relaxed">
                      {appUpdate.releaseNotes}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => {
                        setUpdatePopoverOpen(false)
                        dismissUpdateBanner()
                      }}
                      className="h-[29px] px-3 rounded-[7px] text-[11.5px] text-[#9A9AA8] hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      Later
                    </button>
                    <button
                      onClick={handleTriggerUpdateAction}
                      className="h-[29px] px-3 rounded-[7px] bg-[#F2F2F5] hover:bg-white text-[#0A0A0B] text-[11.5px] font-semibold transition-colors"
                    >
                      Download &amp; Update
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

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
