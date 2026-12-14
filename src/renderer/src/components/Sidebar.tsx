import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus,
  MoreHorizontal,
  X,
  Circle,
  CheckCircle2,
  Compass,
  Sliders,
  Box,
  Cpu,
  GitBranch,
  Layers,
  Globe,
  Lock,
  Check,
  Archive,
  Pin,
  Pencil,
  Copy,
  FolderOpen,
  Trash2,
  ArrowUpRight,
  Radio
} from 'lucide-react'
import { useStudioStore, ThreadItem } from '../store/useStudioStore'
import { Tooltip } from './Tooltip'

export const Sidebar: React.FC = () => {
  const {
    sidebarOpen,
    sidebarWidth,
    setSidebarOpen,
    setSidebarWidth,
    threads,
    activeThreadId,
    activeTopTabId,
    topTabs,
    selectThread,
    openNewThreadTab,
    openExploreTab,
    setActiveSubTab,
    setupSteps,
    setupDismissed,
    toggleSetupStep,
    dismissSetup,
    setSettingsOpen,
    pinThread,
    renameThread,
    forkThread,
    archiveThread,
    deleteThread,
    activeProject,
    defaultProjectsRoot,
    appendTerminalLine,
    authUser,
    openSettingsTab
  } = useStudioStore()

  const [menuState, setMenuState] = useState<{
    thread: ThreadItem
    x: number
    y: number
  } | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [isResizing, setIsResizing] = useState(false)

  if (!sidebarOpen) return null

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault()
    setIsResizing(true)
    const onMove = (ev: MouseEvent) => {
      if (ev.clientX < 125) {
        setSidebarOpen(false)
        setIsResizing(false)
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        return
      }
      setSidebarWidth(ev.clientX)
    }
    const onUp = () => {
      setIsResizing(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const activeTopTab = topTabs.find((t) => t.id === activeTopTabId)
  const completedCount = setupSteps.filter((s) => s.completed).length

  const visibleThreads = [...threads]
    .filter((t) => !t.archived)
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))

  const openContextMenu = (e: React.MouseEvent, thread: ThreadItem) => {
    e.stopPropagation()
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const y = Math.min(rect.bottom + 6, window.innerHeight - 360)
    const x = Math.min(rect.left - 150, window.innerWidth - 230)
    setMenuState({ thread, x: Math.max(12, x), y: Math.max(48, y) })
  }

  return (
    <aside
      className="relative shrink-0 h-full flex flex-col select-none overflow-hidden"
      style={{
        width: `${sidebarWidth}px`,
        backgroundColor: 'var(--bg-chrome)'
      }}
    >
      {/* Draggable Right Resize Handle (min 196px, max 360px, drag <125px to close) */}
      <div
        onMouseDown={startResize}
        title="Drag to resize sidebar (drag far left to hide)"
        className={`absolute top-0 right-0 bottom-0 w-[5px] z-30 cursor-col-resize transition-colors ${
          isResizing ? 'bg-[var(--accent)]/60' : 'hover:bg-[var(--accent)]/35'
        }`}
      />
      {/* Scrollable Threads / Projects List (Captains removed) */}
      <div className="flex-1 overflow-y-auto px-2.5 pt-2.5 pb-3 space-y-3">
        <div>
          <div className="px-1.5 mb-2 flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#8C8C98] tracking-[-0.01em]">
              Threads
            </span>
            <div className="flex items-center gap-0.5">
              <Tooltip label="New thread" side="bottom">
                <button
                  onClick={openNewThreadTab}
                  className="w-5 h-5 rounded flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.07] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>

          <div className="space-y-1">
            {visibleThreads.map((thread) => {
              const isSelected =
                activeTopTab?.kind === 'conversation' && activeThreadId === thread.id
              const isRenaming = renamingId === thread.id

              return (
                <div
                  key={thread.id}
                  onClick={() => {
                    if (!isRenaming) selectThread(thread.id)
                  }}
                  className={`group relative w-full px-2.5 py-2 rounded-[8px] text-left cursor-pointer transition-all border ${
                    isSelected
                      ? 'bg-[#181819] border-white/[0.07] text-[#F2F2F5]'
                      : 'bg-transparent border-transparent text-[#BDBDC7] hover:bg-[#181819]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    {isRenaming ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => {
                          renameThread(thread.id, renameDraft)
                          setRenamingId(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            renameThread(thread.id, renameDraft)
                            setRenamingId(null)
                          } else if (e.key === 'Escape') {
                            setRenamingId(null)
                          }
                        }}
                        className="flex-1 bg-[#101012] border border-white/[0.15] rounded px-1.5 py-0.5 text-[12px] text-white outline-none"
                      />
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {thread.pinned && (
                          <Pin className="w-3 h-3 shrink-0 text-[#8E8E9B] rotate-45" />
                        )}
                        <span className="text-[12.5px] font-medium truncate">{thread.title}</span>
                      </div>
                    )}

                    {/* Timestamp when idle, Quick Actions (✓, Archive, ...) on hover */}
                    {!isRenaming && (
                      <>
                        <span className="text-[11px] text-[#6A6A76] shrink-0 group-hover:hidden">
                          {thread.updatedAgo}
                        </span>
                        <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                          <Tooltip label="Settle" side="top">
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                archiveThread(thread.id)
                              }}
                              className="w-5 h-5 rounded flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.08]"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </Tooltip>
                          <Tooltip label="Archive" side="top">
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                archiveThread(thread.id)
                              }}
                              className="w-5 h-5 rounded flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.08]"
                            >
                              <Archive className="w-3 h-3" />
                            </button>
                          </Tooltip>
                          <Tooltip label="Project options" side="top">
                            <button
                              onClick={(e) => openContextMenu(e, thread)}
                              className="w-5 h-5 rounded flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.08]"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10.5px] text-[#6B6B76]">
                    <Globe className="w-3 h-3 opacity-60" />
                    <Lock className="w-3 h-3 opacity-60" />
                    <span className="font-mono tracking-tight">{thread.projectTag}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Bottom "Finish setting up" Card */}
      {!setupDismissed && (
        <div className="px-2.5 pb-2.5">
          <div
            className="rounded-[11px] p-3 border"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-medium text-[#E8E8EE]">Finish setting up</span>
              <button
                onClick={dismissSetup}
                className="text-[#6B6B76] hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 h-[3px] rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${(completedCount / setupSteps.length) * 100}%`,
                    backgroundColor: 'var(--accent)'
                  }}
                />
              </div>
              <span className="text-[10.5px] text-[#787884] font-mono">
                {completedCount} of {setupSteps.length}
              </span>
            </div>

            <div className="space-y-1.5 mb-3">
              {setupSteps.map((step) => (
                <button
                  key={step.id}
                  onClick={() => toggleSetupStep(step.id)}
                  className="w-full flex items-center gap-2 text-left text-[11.5px] py-0.5 group"
                >
                  {step.completed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#22C55E]" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 shrink-0 text-[#52525E] group-hover:text-[#9898A6]" />
                  )}
                  <span
                    className={`truncate ${
                      step.completed
                        ? 'text-[#787884] line-through'
                        : 'text-[#D6D6DE] group-hover:text-white'
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setSettingsOpen(true)}
              className="w-full h-[30px] rounded-[7px] text-[12px] font-medium text-[#E8E8EE] bg-[#19191F] hover:bg-[#22222A] border border-white/[0.08] transition-colors"
            >
              Configure Engine &amp; MCP
            </button>
          </div>
        </div>
      )}

      {/* Bottom Utility Icon Dock — fluidly scales inside sidebar at any width (196px–360px) */}
      <div
        className="h-[46px] px-2.5 flex items-center justify-between gap-2 border-t overflow-hidden shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Tooltip label={authUser?.displayName || authUser?.email || 'Account'} side="top">
          <button
            onClick={() => openSettingsTab('general')}
            className="w-[26px] h-[26px] rounded-[7px] overflow-hidden bg-[#1E1F24] border border-white/[0.12] flex items-center justify-center text-[10.5px] font-semibold text-[#EDEDEF] hover:border-white/[0.25] transition-colors shrink-0"
          >
            {authUser?.photoURL ? (
              <img
                src={authUser.photoURL}
                alt={authUser.displayName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span>
                {(authUser?.displayName || authUser?.email || 'FR')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            )}
          </button>
        </Tooltip>

        <div className="flex-1 min-w-0 flex items-center justify-end gap-[1px]">
          <Tooltip label="Live 3D Viewport" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => {
                if (threads[0]) {
                  selectThread(threads[0].id)
                  setActiveSubTab('viewport')
                }
              }}
              className="w-full h-[26px] rounded-[6px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <Box className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>

          <Tooltip label="3D Assets & Free CC0" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => {
                if (threads[0]) {
                  selectThread(threads[0].id)
                  setActiveSubTab('assets')
                }
              }}
              className="w-full h-[26px] rounded-[6px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <Layers className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>

          <Tooltip label="C# Code & AAA Charter" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => {
                if (threads[0]) {
                  selectThread(threads[0].id)
                  setActiveSubTab('code')
                }
              }}
              className="w-full h-[26px] rounded-[6px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <GitBranch className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>

          <Tooltip label="Explore Plugins" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => openExploreTab('plugins')}
              className={`w-full h-[26px] rounded-[6px] flex items-center justify-center transition-colors ${
                activeTopTab?.kind === 'explore'
                  ? 'bg-[#22222A] text-white'
                  : 'text-[#787884] hover:text-white hover:bg-[#1F1F26]'
              }`}
            >
              <Compass className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>

          <Tooltip label="Heavy Physics Skills" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => openExploreTab('skills')}
              className="w-full h-[26px] rounded-[6px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <Cpu className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>

          <Tooltip label="Settings & API Keys" side="top" className="flex-1 min-w-[22px] max-w-[28px]">
            <button
              onClick={() => setSettingsOpen(true)}
              className="w-full h-[26px] rounded-[6px] flex items-center justify-center text-[#787884] hover:text-white hover:bg-[#1F1F26] transition-colors"
            >
              <Sliders className="w-[14px] h-[14px] shrink-0" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Portal-Rendered Project / Thread Context Menu (#202021 matching screenshot) */}
      {menuState &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[9990]" onClick={() => setMenuState(null)} />
            <div
              style={{ left: `${menuState.x}px`, top: `${menuState.y}px` }}
              className="fixed z-[9995] w-[216px] py-1.5 rounded-[10px] bg-[#202021] border border-white/[0.1] shadow-[0_14px_40px_rgba(0,0,0,0.72)] text-[12.5px] select-none"
            >
              <MenuRow
                icon={<ArrowUpRight className="w-3.5 h-3.5" />}
                label="Open in new tab"
                onClick={() => {
                  selectThread(menuState.thread.id)
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Pin className="w-3.5 h-3.5" />}
                label={menuState.thread.pinned ? 'Unpin' : 'Pin'}
                onClick={() => {
                  pinThread(menuState.thread.id)
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Pencil className="w-3.5 h-3.5" />}
                label="Rename"
                onClick={() => {
                  setRenamingId(menuState.thread.id)
                  setRenameDraft(menuState.thread.title)
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Copy className="w-3.5 h-3.5" />}
                label="Fork thread"
                onClick={() => {
                  forkThread(menuState.thread.id)
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<FolderOpen className="w-3.5 h-3.5" />}
                label="Open in Explorer"
                shortcut="Ctrl+O"
                onClick={() => {
                  window.Frictioneer?.project.openInExplorer(
                    activeProject?.path || defaultProjectsRoot
                  )
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Box className="w-3.5 h-3.5" />}
                label="Open Live Viewport"
                onClick={() => {
                  selectThread(menuState.thread.id)
                  setActiveSubTab('viewport')
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Radio className="w-3.5 h-3.5" />}
                label="Install Unity Bridge"
                onClick={async () => {
                  const target = activeProject?.path || `${defaultProjectsRoot}\\FrictioneerGame_01`
                  const res = await window.Frictioneer?.unity.installBridge(target)
                  if (res) {
                    appendTerminalLine(
                      'stdout',
                      `[FrictioneerBridge] Installed Unity Live Viewport into ${target}\n`
                    )
                  }
                  setMenuState(null)
                }}
              />

              <div className="my-1.5 border-t border-white/[0.08]" />

              <MenuRow
                icon={<Archive className="w-3.5 h-3.5" />}
                label="Archive"
                shortcut="A"
                onClick={() => {
                  archiveThread(menuState.thread.id)
                  setMenuState(null)
                }}
              />
              <MenuRow
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label="Delete"
                shortcut="D"
                danger
                onClick={() => {
                  deleteThread(menuState.thread.id)
                  setMenuState(null)
                }}
              />
            </div>
          </>,
          document.body
        )}
    </aside>
  )
}

const MenuRow: React.FC<{
  icon: React.ReactNode
  label: string
  shortcut?: string
  danger?: boolean
  onClick: () => void
}> = ({ icon, label, shortcut, danger, onClick }) => (
  <button
    onClick={onClick}
    className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
      danger
        ? 'text-[#EF4444] hover:bg-[#EF4444]/10'
        : 'text-[#E4E4EC] hover:bg-white/[0.07]'
    }`}
  >
    <span className="flex items-center gap-2.5">
      <span className={danger ? 'text-[#EF4444]' : 'text-[#8C8C98]'}>{icon}</span>
      <span>{label}</span>
    </span>
    {shortcut && <span className="text-[10.5px] font-mono text-[#6E6E7C]">{shortcut}</span>}
  </button>
)
