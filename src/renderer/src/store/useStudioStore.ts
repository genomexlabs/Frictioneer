import { create } from 'zustand'
import { MODELS, ReasoningLevel } from '../data/models'
import { PLUGINS_CATALOG, SKILLS_CATALOG, PluginItem, SkillItem, ThemeItem } from '../data/explore'

export type TopTabKind = 'new-thread' | 'conversation' | 'explore' | 'settings'
export type SubTabKind = 'main' | 'side' | 'viewport' | 'assets' | 'code'
export type SettingsSection =
  | 'general'
  | 'appearance'
  | 'models'
  | 'api'
  | 'projects'
  | 'mcp'
  | 'integrations'
  | 'instructions'
  | 'skills'
  | 'shortcuts'
  | 'notifications'
  | 'devices'

export interface TopTab {
  id: string
  kind: TopTabKind
  title: string
  threadId?: string
}

export interface Captain {
  id: string
  name: string
  subtitle: string
  avatarColor: string
  avatarEmoji: string
  crewRoles: string[]
}

export interface AgentToolCall {
  id: string
  server: string
  tool: string
  status: 'running' | 'done'
  detail: string
  durationMs: number
}

export interface WrittenFileRecord {
  relativePath: string
  fullPath: string
  content: string
  addedLines: number
  removedLines?: number
}

export interface AgentTimelineStep {
  id: string
  kind: 'thought' | 'tool'
  text?: string
  durationSec?: number
  toolName?: string
  label?: string
  detail?: string
  status?: 'running' | 'done' | 'error'
  file?: WrittenFileRecord
}

export interface InlinePreviewData {
  kind: 'viewport-3d' | 'html-sandbox'
  title: string
  htmlContent?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  durationSec?: number
  timestamp: string
  captainBadge?: string
  toolCalls?: AgentToolCall[]
  writtenFiles?: WrittenFileRecord[]
  steps?: AgentTimelineStep[]
  liveStatus?: string
  inlinePreview?: InlinePreviewData
  isError?: boolean
  isPending?: boolean
  startedAt?: number
}

export interface ThreadItem {
  id: string
  title: string
  updatedAgo: string
  projectTag: string
  engineTag: string
  captainId?: string
  pinned?: boolean
  archived?: boolean
  messages: ChatMessage[]
  sideMessages: ChatMessage[]
}

export interface SetupStep {
  id: string
  label: string
  completed: boolean
}

export interface GeneratedAsset {
  id: string
  name: string
  provider: 'Tripo3D' | 'Meshy' | 'Rodin' | 'Hunyuan3D' | 'Poly Haven'
  polyCount: string
  convexHulls: number
  pbrMaps: string[]
  status: 'ready' | 'processing'
  geometryType: 'mech' | 'pillar' | 'vehicle' | 'crate'
  accentColor: string
}

export interface TerminalLine {
  type: 'cmd' | 'stdout' | 'stderr' | 'exit'
  text: string
}

export interface ActiveTaskItem {
  id: string
  label: string
  status: 'running' | 'waiting'
}

export interface AuthUserInfo {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
}

interface StudioState {
  // Auth
  authUser: AuthUserInfo | null
  setAuthUser: (user: AuthUserInfo | null) => void

  // Navigation & Tabs
  sidebarOpen: boolean
  sidebarWidth: number
  topTabs: TopTab[]
  activeTopTabId: string
  activeSubTab: SubTabKind
  rightPaneOpen: boolean
  viewportSplitOpen: boolean
  terminalOpen: boolean
  viewportActive: boolean
  terminalActive: boolean
  inspectedFile: WrittenFileRecord | null

  // Project & Engine
  activeProject: { name: string; path: string; engine: string } | null
  defaultProjectsRoot: string
  unityConnected: boolean
  webrtcUrl: string
  blenderBridgeEnabled: boolean

  // Terminal & Live Tasks
  terminalLines: TerminalLine[]
  activeTasks: ActiveTaskItem[]
  isSending: boolean

  // Captains & Threads
  captains: Captain[]
  threads: ThreadItem[]
  activeThreadId: string | null

  // Model & Reasoning
  selectedModelId: string
  reasoningLevel: ReasoningLevel
  fastMode: boolean
  heavyPhysicsMode: boolean
  autoPlaytestQA: boolean
  favoriteModels: string[]

  // Explore (Plugins, Skills, Themes)
  exploreSection: 'plugins' | 'skills' | 'themes'
  plugins: PluginItem[]
  skills: SkillItem[]
  activeTheme: ThemeItem['id']

  // Setup Checklist
  setupDismissed: boolean
  setupSteps: SetupStep[]

  // 3D Viewport & Asset Studio State
  viewportMode: 'sandbox-3d' | 'unity-webrtc'
  showColliders: boolean
  fractureTriggered: boolean
  gravityScale: number
  activeAssetId: string
  assets: GeneratedAsset[]
  agentHudAction: string

  // Modals & Settings Page
  settingsOpen: boolean
  settingsSection: SettingsSection
  captainModalOpen: boolean
  composerJustDropped: boolean
  clearComposerDrop: () => void

  // Actions
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  setSidebarWidth: (width: number) => void
  setActiveTopTab: (id: string) => void
  openExploreTab: (section?: 'plugins' | 'skills' | 'themes') => void
  openSettingsTab: (section?: SettingsSection) => void
  setSettingsSection: (section: SettingsSection) => void
  openNewThreadTab: () => void
  closeTopTab: (id: string) => void
  selectThread: (threadId: string) => void
  pinThread: (threadId: string) => void
  renameThread: (threadId: string, title: string) => void
  forkThread: (threadId: string) => void
  archiveThread: (threadId: string) => void
  deleteThread: (threadId: string) => void
  setActiveSubTab: (sub: SubTabKind) => void
  toggleRightPane: () => void
  toggleViewportSplit: () => void
  toggleTerminalOpen: () => void
  openInspectedFile: (file: WrittenFileRecord) => void
  closeInspectedFile: () => void

  setActiveProject: (proj: { name: string; path: string; engine: string } | null) => void
  setDefaultProjectsRoot: (root: string) => void
  setUnityConnected: (connected: boolean) => void
  setBlenderBridgeEnabled: (enabled: boolean) => void
  appendTerminalLine: (type: TerminalLine['type'], text: string) => void
  clearTerminal: () => void

  setSelectedModel: (id: string) => void
  setReasoningLevel: (lvl: ReasoningLevel) => void
  toggleFastMode: () => void
  toggleHeavyPhysicsMode: () => void
  toggleAutoPlaytestQA: () => void
  toggleFavoriteModel: (id: string) => void

  setExploreSection: (s: 'plugins' | 'skills' | 'themes') => void
  togglePluginInstalled: (id: string) => void
  toggleSkillEnabled: (id: string) => void
  setActiveTheme: (theme: ThemeItem['id']) => void

  toggleSetupStep: (id: string) => void
  dismissSetup: () => void

  setViewportMode: (m: 'sandbox-3d' | 'unity-webrtc') => void
  toggleColliders: () => void
  triggerFracture: () => void
  resetFracture: () => void
  setGravityScale: (g: number) => void
  selectAsset: (id: string) => void
  addGeneratedAsset: (asset: GeneratedAsset) => void

  setSettingsOpen: (open: boolean) => void
  setCaptainModalOpen: (open: boolean) => void
  addCaptain: (captain: Omit<Captain, 'id'>) => void

  sendMessage: (prompt: string, isSideThread?: boolean) => void
}

const initialThreadId = 'thread-cyberpunk-bridge'

export const useStudioStore = create<StudioState>((set, get) => ({
  authUser: null,
  setAuthUser: (user) => set({ authUser: user }),

  sidebarOpen: true,
  sidebarWidth: 238,
  topTabs: [
    { id: 'tab-conv-1', kind: 'conversation', title: 'Destructible Bridge Sim', threadId: initialThreadId },
    { id: 'tab-new', kind: 'new-thread', title: 'New thread' }
  ],
  activeTopTabId: 'tab-new',
  activeSubTab: 'main',
  rightPaneOpen: false,
  viewportSplitOpen: false,
  terminalOpen: false,
  viewportActive: false,
  terminalActive: false,
  inspectedFile: null,

  activeProject: null,
  defaultProjectsRoot: 'C:\\Users\\Documents\\FrictioneerProjects',
  unityConnected: false,
  webrtcUrl: 'http://127.0.0.1:8090/frame.jpg',
  blenderBridgeEnabled: false,
  terminalLines: [
    {
      type: 'stdout',
      text: 'Frictioneer Studio Terminal ready · Default root auto-creates projects when none selected.\n'
    },
    {
      type: 'stdout',
      text: 'Tip: Open Settings (bottom-left sliders) to paste your Tinker or OpenRouter API key.\n'
    }
  ],
  activeTasks: [],
  isSending: false,

  captains: [
    {
      id: 'cap-director',
      name: 'Game Director',
      subtitle: 'Runs a crew of threads for you',
      avatarColor: '#4F6BFF',
      avatarEmoji: 'GD',
      crewRoles: ['Heavy Physics', '3D Asset & CoACD', 'Lighting & URP', 'Play Mode QA']
    },
    {
      id: 'cap-physics',
      name: 'Physics Architect',
      subtitle: 'Fracture, XPBD & Articulation',
      avatarColor: '#DC2626',
      avatarEmoji: 'PX',
      crewRoles: ['LibreFracture 2.0', 'PhysX 5 Solver', 'DOTS Debris']
    }
  ],

  threads: [
    {
      id: initialThreadId,
      title: 'Destructible Bridge Sim',
      updatedAgo: '6m',
      projectTag: 'CyberBridge',
      engineTag: 'Unity 6',
      captainId: 'cap-director',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content:
            'Build a destructible concrete bridge with Voronoi fracturing, CoACD convex colliders on the hero pillars, and an ArticulationBody armored rover that collapses the center span on high-speed impact.',
          timestamp: '21:54'
        },
        {
          id: 'm2',
          role: 'assistant',
          captainBadge: 'Game Director · 3 threads dispatched',
          content:
            'I dispatched **3 specialist threads** to build the scene with production heavy physics (no primitive box colliders):\n\n1. **3D Asset & CoACD Thread** generated `ReinforcedPillar_04.glb` via Tripo3D, ran `glTF-Transform` KTX2 compression, and decomposed it into **14 convex hulls** via CoACD.\n2. **Heavy Physics Thread** installed `Libre Fracture 2.0`, wired a Voronoi connectivity graph (`breakImpulse = 18.5N`, 140-chunk pool), and rigged the 6-wheel rover with `PhysX 5 ArticulationBody` suspension.\n3. **Play Mode QA Thread** ran a 6-second headless collision test—zero NaN explosions, stable 60.0 FPS. You can test the live fracture impulse in the **Live Viewport** on the right.',
          timestamp: '21:55',
          toolCalls: [
            {
              id: 'tc1',
              server: 'Tripo3D + CoACD',
              tool: 'generate_mesh_and_convex_hulls',
              status: 'done',
              detail: 'ReinforcedPillar_04.glb · 12.4k tris → 14 convex hulls',
              durationMs: 1840
            },
            {
              id: 'tc2',
              server: 'Unity-MCP (RQL)',
              tool: 'attach_libre_fracture_graph',
              status: 'done',
              detail: 'Applied Voronoi graph (48 chunks, stress=18.5N) to Bridge_Span_Center',
              durationMs: 420
            },
            {
              id: 'tc3',
              server: 'Unity-MCP (Runtime)',
              tool: 'playmode_telemetry_verify',
              status: 'done',
              detail: '60.0 FPS · 0 Console Errors · Roslyn AST Clean',
              durationMs: 910
            }
          ]
        }
      ],
      sideMessages: []
    }
  ],
  activeThreadId: initialThreadId,

  selectedModelId: 'tinker-inkling-2-small',
  reasoningLevel: 'Medium',
  fastMode: false,
  heavyPhysicsMode: true,
  autoPlaytestQA: true,
  favoriteModels: ['tinker-inkling-2-small', 'or-claude-sonnet-4-5'],

  exploreSection: 'plugins',
  plugins: PLUGINS_CATALOG,
  skills: SKILLS_CATALOG,
  activeTheme: 'obsidian-cobalt',

  setupDismissed: false,
  setupSteps: [
    { id: 'step-unity', label: 'Connect Unity MCP Engine', completed: true },
    { id: 'step-3d', label: 'Add Image-to-3D API Key', completed: false },
    { id: 'step-viewport', label: 'Enable Live Viewport Stream', completed: false },
    { id: 'step-physics', label: 'Install Heavy Physics Pack', completed: false }
  ],

  viewportMode: 'sandbox-3d',
  showColliders: true,
  fractureTriggered: false,
  gravityScale: 1.0,
  activeAssetId: 'asset-pillar',
  assets: [
    {
      id: 'asset-pillar',
      name: 'Reinforced_Bridge_Pillar.glb',
      provider: 'Tripo3D',
      polyCount: '12,480 tris',
      convexHulls: 14,
      pbrMaps: ['Albedo 2K', 'Normal', 'Roughness', 'Metallic'],
      status: 'ready',
      geometryType: 'pillar',
      accentColor: '#4F6BFF'
    },
    {
      id: 'asset-rover',
      name: 'Armored_6x6_Rover.glb',
      provider: 'Rodin',
      polyCount: '28,900 tris',
      convexHulls: 22,
      pbrMaps: ['Albedo 4K', 'Normal', 'Metallic', 'AO'],
      status: 'ready',
      geometryType: 'vehicle',
      accentColor: '#F59E0B'
    },
    {
      id: 'asset-mech',
      name: 'Articulated_Heavy_Mech.glb',
      provider: 'Meshy',
      polyCount: '34,120 tris',
      convexHulls: 28,
      pbrMaps: ['Albedo 4K', 'Normal', 'Roughness', 'Emissive'],
      status: 'ready',
      geometryType: 'mech',
      accentColor: '#10B981'
    }
  ],
  agentHudAction: 'Physics Thread • Bridge_Span_Center ready (14 CoACD hulls)',

  settingsOpen: false,
  settingsSection: 'api',
  captainModalOpen: false,
  composerJustDropped: false,
  clearComposerDrop: () => set({ composerJustDropped: false }),

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarWidth: (width) => set({ sidebarWidth: Math.min(360, Math.max(196, width)) }),

  setActiveTopTab: (id) => {
    const tab = get().topTabs.find((t) => t.id === id)
    if (!tab) return
    set({
      activeTopTabId: id,
      activeThreadId: tab.threadId ?? get().activeThreadId
    })
  },

  openExploreTab: (section = 'plugins') => {
    const existing = get().topTabs.find((t) => t.kind === 'explore')
    if (existing) {
      set({ activeTopTabId: existing.id, exploreSection: section })
    } else {
      const id = 'tab-explore'
      set((s) => ({
        topTabs: [{ id, kind: 'explore', title: 'Explore' }, ...s.topTabs],
        activeTopTabId: id,
        exploreSection: section
      }))
    }
  },

  openSettingsTab: (section = 'general') => {
    const labelMap: Record<SettingsSection, string> = {
      general: 'General',
      appearance: 'Appearance',
      models: 'Models',
      api: 'API & Credentials',
      projects: 'Projects & setup',
      mcp: 'MCP & plugins',
      integrations: 'Integrations',
      instructions: 'Instructions',
      skills: 'Skills',
      shortcuts: 'Shortcuts',
      notifications: 'Notifications',
      devices: 'Devices'
    }
    const existing = get().topTabs.find((t) => t.kind === 'settings')
    if (existing) {
      set((s) => ({
        activeTopTabId: existing.id,
        settingsSection: section,
        topTabs: s.topTabs.map((t) =>
          t.id === existing.id ? { ...t, title: labelMap[section] } : t
        )
      }))
    } else {
      const id = 'tab-settings'
      set((s) => ({
        topTabs: [...s.topTabs, { id, kind: 'settings', title: labelMap[section] }],
        activeTopTabId: id,
        settingsSection: section
      }))
    }
  },

  setSettingsSection: (section) => {
    const labelMap: Record<SettingsSection, string> = {
      general: 'General',
      appearance: 'Appearance',
      models: 'Models',
      api: 'API & Credentials',
      projects: 'Projects & setup',
      mcp: 'MCP & plugins',
      integrations: 'Integrations',
      instructions: 'Instructions',
      skills: 'Skills',
      shortcuts: 'Shortcuts',
      notifications: 'Notifications',
      devices: 'Devices'
    }
    set((s) => ({
      settingsSection: section,
      topTabs: s.topTabs.map((t) =>
        t.kind === 'settings' ? { ...t, title: labelMap[section] } : t
      )
    }))
  },

  openNewThreadTab: () => {
    const existing = get().topTabs.find((t) => t.kind === 'new-thread')
    if (existing) {
      set({ activeTopTabId: existing.id })
    } else {
      const id = `tab-new-${Date.now()}`
      set((s) => ({
        topTabs: [...s.topTabs, { id, kind: 'new-thread', title: 'New thread' }],
        activeTopTabId: id
      }))
    }
  },

  closeTopTab: (id) => {
    const tabs = get().topTabs.filter((t) => t.id !== id)
    if (tabs.length === 0) {
      const fallback: TopTab = { id: `tab-new-${Date.now()}`, kind: 'new-thread', title: 'New thread' }
      set({ topTabs: [fallback], activeTopTabId: fallback.id })
      return
    }
    const nextActive = get().activeTopTabId === id ? tabs[tabs.length - 1].id : get().activeTopTabId
    set({ topTabs: tabs, activeTopTabId: nextActive })
  },

  selectThread: (threadId) => {
    const thread = get().threads.find((t) => t.id === threadId)
    if (!thread) return
    const existingTab = get().topTabs.find((t) => t.threadId === threadId)
    if (existingTab) {
      set({ activeTopTabId: existingTab.id, activeThreadId: threadId })
    } else {
      const newTab: TopTab = {
        id: `tab-${threadId}`,
        kind: 'conversation',
        title: thread.title,
        threadId
      }
      set((s) => ({
        topTabs: [...s.topTabs, newTab],
        activeTopTabId: newTab.id,
        activeThreadId: threadId
      }))
    }
  },

  pinThread: (threadId) =>
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, pinned: !t.pinned } : t))
    })),

  renameThread: (threadId, title) => {
    const clean = title.trim()
    if (!clean) return
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, title: clean } : t)),
      topTabs: s.topTabs.map((tab) =>
        tab.threadId === threadId ? { ...tab, title: clean } : tab
      )
    }))
  },

  forkThread: (threadId) => {
    const src = get().threads.find((t) => t.id === threadId)
    if (!src) return
    const newId = `thread-${Date.now()}`
    const forked: ThreadItem = {
      ...src,
      id: newId,
      title: `${src.title} (Fork)`,
      updatedAgo: 'now',
      pinned: false,
      messages: [...src.messages],
      sideMessages: [...src.sideMessages]
    }
    set((s) => ({ threads: [forked, ...s.threads] }))
    get().selectThread(newId)
  },

  archiveThread: (threadId) =>
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, archived: true } : t))
    })),

  deleteThread: (threadId) =>
    set((s) => {
      const remaining = s.threads.filter((t) => t.id !== threadId)
      const remainingTabs = s.topTabs.filter((tab) => tab.threadId !== threadId)
      const safeTabs =
        remainingTabs.length > 0
          ? remainingTabs
          : [{ id: `tab-new-${Date.now()}`, kind: 'new-thread' as const, title: 'New thread' }]
      return {
        threads: remaining,
        topTabs: safeTabs,
        activeTopTabId: safeTabs.some((t) => t.id === s.activeTopTabId)
          ? s.activeTopTabId
          : safeTabs[0].id
      }
    }),

  setActiveSubTab: (sub) => set({ activeSubTab: sub }),
  toggleRightPane: () =>
    set((s) => {
      const hasAnyOpen = s.viewportSplitOpen || s.terminalOpen || Boolean(s.inspectedFile)
      if (s.rightPaneOpen || hasAnyOpen) {
        return {
          rightPaneOpen: false,
          viewportSplitOpen: false,
          terminalOpen: false,
          inspectedFile: null
        }
      }
      return { rightPaneOpen: true }
    }),
  toggleViewportSplit: () =>
    set((s) => ({ viewportSplitOpen: !s.viewportSplitOpen, rightPaneOpen: false })),
  toggleTerminalOpen: () =>
    set((s) => ({ terminalOpen: !s.terminalOpen, rightPaneOpen: false })),
  openInspectedFile: (file) => set({ inspectedFile: file, rightPaneOpen: false }),
  closeInspectedFile: () => set({ inspectedFile: null }),

  setActiveProject: (proj) => set({ activeProject: proj }),
  setDefaultProjectsRoot: (root) => set({ defaultProjectsRoot: root }),
  setUnityConnected: (connected) => set({ unityConnected: connected }),
  setBlenderBridgeEnabled: (enabled) => set({ blenderBridgeEnabled: enabled }),
  appendTerminalLine: (type, text) =>
    set((s) => ({
      terminalLines: [...s.terminalLines.slice(-250), { type, text }]
    })),
  clearTerminal: () => set({ terminalLines: [] }),

  setSelectedModel: (id) => set({ selectedModelId: id }),
  setReasoningLevel: (lvl) => set({ reasoningLevel: lvl }),
  toggleFastMode: () => set((s) => ({ fastMode: !s.fastMode })),
  toggleHeavyPhysicsMode: () => set((s) => ({ heavyPhysicsMode: !s.heavyPhysicsMode })),
  toggleAutoPlaytestQA: () => set((s) => ({ autoPlaytestQA: !s.autoPlaytestQA })),
  toggleFavoriteModel: (id) =>
    set((s) => ({
      favoriteModels: s.favoriteModels.includes(id)
        ? s.favoriteModels.filter((m) => m !== id)
        : [...s.favoriteModels, id]
    })),

  setExploreSection: (s) => set({ exploreSection: s }),
  togglePluginInstalled: (id) =>
    set((s) => ({
      plugins: s.plugins.map((p) => (p.id === id ? { ...p, installed: !p.installed } : p))
    })),
  toggleSkillEnabled: (id) =>
    set((s) => ({
      skills: s.skills.map((sk) => (sk.id === id ? { ...sk, enabled: !sk.enabled } : sk))
    })),
  setActiveTheme: (theme) => {
    document.documentElement.setAttribute('data-theme', theme)
    set({ activeTheme: theme })
  },

  toggleSetupStep: (id) =>
    set((s) => ({
      setupSteps: s.setupSteps.map((st) => (st.id === id ? { ...st, completed: !st.completed } : st))
    })),
  dismissSetup: () => set({ setupDismissed: true }),

  setViewportMode: (m) => set({ viewportMode: m }),
  toggleColliders: () => set((s) => ({ showColliders: !s.showColliders })),
  triggerFracture: () =>
    set({
      fractureTriggered: true,
      agentHudAction: 'LibreFracture 2.0 • 48 Voronoi chunks active (Impulse 24.2 N)'
    }),
  resetFracture: () =>
    set({
      fractureTriggered: false,
      agentHudAction: 'Physics Thread • Bridge_Span_Center reset (14 CoACD hulls)'
    }),
  setGravityScale: (g) => set({ gravityScale: g }),
  selectAsset: (id) => set({ activeAssetId: id }),
  addGeneratedAsset: (asset) =>
    set((s) => ({
      assets: [asset, ...s.assets],
      activeAssetId: asset.id,
      agentHudAction: `${asset.provider} • Imported ${asset.name} (${asset.convexHulls} CoACD hulls)`
    })),

  setSettingsOpen: (open) => {
    if (open) {
      get().openSettingsTab('api')
    } else {
      set({ settingsOpen: false })
    }
  },
  setCaptainModalOpen: (open) => set({ captainModalOpen: open }),
  addCaptain: (cap) =>
    set((s) => ({
      captains: [
        ...s.captains,
        {
          ...cap,
          id: `cap-${Date.now()}`
        }
      ]
    })),

  sendMessage: (prompt, isSideThread = false) => {
    const trimmed = prompt.trim()
    if (!trimmed) return

    const state = get()
    const activeTab = state.topTabs.find((t) => t.id === state.activeTopTabId)
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    let targetThreadId = activeTab?.threadId ?? state.activeThreadId
    let activeThreadTitle = state.threads.find((t) => t.id === targetThreadId)?.title || 'FrictioneerGame_01'

    if (!activeTab || activeTab.kind === 'new-thread' || !targetThreadId) {
      const newId = `thread-${Date.now()}`
      const shortTitle = trimmed.length > 32 ? trimmed.slice(0, 32) + '…' : trimmed
      activeThreadTitle = shortTitle
      const newThread: ThreadItem = {
        id: newId,
        title: shortTitle,
        updatedAgo: 'now',
        projectTag: state.activeProject?.name.slice(0, 11) || 'FrictioneerRoot',
        engineTag: state.activeProject?.engine || 'Unity 6',
        captainId: state.captains[0]?.id,
        messages: [],
        sideMessages: []
      }
      const newConvTab: TopTab = {
        id: `tab-${newId}`,
        kind: 'conversation',
        title: shortTitle,
        threadId: newId
      }
      set((s) => ({
        threads: [newThread, ...s.threads],
        topTabs: s.topTabs.map((t) => (t.id === s.activeTopTabId ? newConvTab : t)),
        activeTopTabId: newConvTab.id,
        activeThreadId: newId,
        activeSubTab: 'main',
        composerJustDropped: true
      }))
      targetThreadId = newId
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: nowTime
    }

    const pendingId = `a-pending-${Date.now()}`
    const modelObj = MODELS.find((m) => m.id === state.selectedModelId) ?? MODELS[0]

    const pendingMsg: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      content: '',
      timestamp: nowTime,
      isPending: true,
      startedAt: Date.now()
    }

    const taskId = `task-${Date.now()}`
    set((s) => ({
      isSending: true,
      activeTasks: [
        ...s.activeTasks,
        { id: taskId, label: `${modelObj.name}`, status: 'running' }
      ],
      threads: s.threads.map((t) => {
        if (t.id !== targetThreadId) return t
        if (isSideThread) {
          return { ...t, updatedAgo: 'now', sideMessages: [...t.sideMessages, userMsg, pendingMsg] }
        }
        return { ...t, updatedAgo: 'now', messages: [...t.messages, userMsg, pendingMsg] }
      }),
      agentHudAction: `${modelObj.provider} • Calling ${modelObj.apiModelId}…`
    }))

    get().appendTerminalLine(
      'cmd',
      `[Agent] Dispatching ${modelObj.provider} (${modelObj.apiModelId}) · Reasoning=${state.reasoningLevel}\n`
    )

    const threadNow = get().threads.find((t) => t.id === targetThreadId)
    const historySource = isSideThread ? threadNow?.sideMessages || [] : threadNow?.messages || []
    const apiMessages = historySource
      .filter((m) => m.id !== pendingId)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }))

    const startTime = Date.now()
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

    // Subscribe to live interleaved agent steps (think -> tool -> write -> verify)
    const unsubAgentEvents = window.Frictioneer?.agent.onEvent?.((ev) => {
      if (ev.runId !== runId) return
      set((s) => ({
        threads: s.threads.map((t) => {
          if (t.id !== targetThreadId) return t
          const patchPending = (list: ChatMessage[]) =>
            list.map((m) => {
              if (m.id !== pendingId) return m
              if (ev.type === 'status') {
                return { ...m, liveStatus: ev.statusText || undefined }
              }
              if (ev.type === 'step-add' && ev.step) {
                const existingSteps = m.steps || []
                return { ...m, steps: [...existingSteps, ev.step] }
              }
              if (ev.type === 'step-update' && ev.step) {
                const existingSteps = m.steps || []
                return {
                  ...m,
                  steps: existingSteps.map((st) => (st.id === ev.step!.id ? ev.step! : st))
                }
              }
              return m
            })
          return isSideThread
            ? { ...t, sideMessages: patchPending(t.sideMessages) }
            : { ...t, messages: patchPending(t.messages) }
        })
      }))
    })

    const chatPromise = window.Frictioneer?.agent.chat({
      runId,
      provider: modelObj.provider,
      modelId: modelObj.apiModelId,
      reasoningLevel: state.reasoningLevel,
      heavyPhysicsMode: state.heavyPhysicsMode,
      projectPath: state.activeProject?.path ?? null,
      projectName: state.activeProject?.name ?? activeThreadTitle,
      messages: apiMessages
    })

    if (!chatPromise) {
      unsubAgentEvents?.()
      set({ isSending: false })
      return
    }

    chatPromise
      .then((res) => {
        unsubAgentEvents?.()
        const elapsed = Date.now() - startTime
        const toolCalls: AgentToolCall[] = []

        if (res.writtenFiles.length > 0) {
          res.writtenFiles.forEach((wf, idx) => {
            toolCalls.push({
              id: `tc-${Date.now()}-f-${idx}`,
              server: 'Project FS',
              tool: 'write_file',
              status: 'done',
              detail: `Created ${wf.relativePath}`,
              durationMs: 12
            })
            get().appendTerminalLine('stdout', `[FS] Wrote ${wf.fullPath}\n`)
          })
        } else if (res.liveCall) {
          get().appendTerminalLine(
            'stdout',
            `[Agent] Completed (${elapsed}ms) · Workspace: ${res.projectPath}\n`
          )
        } else if (res.error) {
          get().appendTerminalLine('stderr', `${res.content}\n`)
        }

        if (!get().activeProject && res.projectPath && res.liveCall) {
          const folderName = res.projectPath.split(/[\\/]/).pop() || 'FrictioneerGame_01'
          set({
            activeProject: {
              name: folderName,
              path: res.projectPath,
              engine: 'Unity 6'
            }
          })
        }

        const mentionsFracture =
          res.liveCall && /fracture|destroy|destruct|break|explode|collapse|bridge/i.test(trimmed)

        const hasViewportWork = false
        const hasTerminalWork = res.writtenFiles.length > 0

        const htmlFile = res.writtenFiles.find((f) => /\.html?$/i.test(f.relativePath))
        const inlinePreview: InlinePreviewData | undefined = htmlFile
          ? {
              kind: 'html-sandbox',
              title: htmlFile.relativePath,
              htmlContent: htmlFile.content
            }
          : undefined

        const finalMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.content,
          reasoning: res.reasoning,
          durationSec: res.durationSec,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          writtenFiles: res.writtenFiles.length > 0 ? res.writtenFiles : undefined,
          steps: res.steps && res.steps.length > 0 ? res.steps : undefined,
          inlinePreview,
          isError: !res.liveCall
        }

        set((s) => {
          const remainingTasks = s.activeTasks.filter((tk) => tk.id !== taskId)
          return {
            isSending: remainingTasks.length > 0,
            activeTasks: remainingTasks,
            viewportActive: hasViewportWork ? true : s.viewportActive,
            terminalActive: hasTerminalWork ? true : s.terminalActive,
            fractureTriggered: mentionsFracture ? true : s.fractureTriggered,
            agentHudAction: res.liveCall
              ? `${res.providerUsed} • Ready (${res.writtenFiles.length} files written)`
              : 'Open Settings to add Tinker / OpenRouter key',
            threads: s.threads.map((t) => {
              if (t.id !== targetThreadId) return t
              const replace = (arr: ChatMessage[]) =>
                arr.map((m) => (m.id === pendingId ? finalMsg : m))
              return isSideThread
                ? { ...t, sideMessages: replace(t.sideMessages) }
                : { ...t, messages: replace(t.messages) }
            })
          }
        })
      })
      .catch((err) => {
        set((s) => {
          const remainingTasks = s.activeTasks.filter((tk) => tk.id !== taskId)
          return {
            isSending: remainingTasks.length > 0,
            activeTasks: remainingTasks,
            threads: s.threads.map((t) => {
              if (t.id !== targetThreadId) return t
              const replace = (arr: ChatMessage[]) =>
                arr.map((m) =>
                  m.id === pendingId
                    ? {
                        ...m,
                        isPending: false,
                        isError: true,
                        content: `Request failed: ${String(err)}`
                      }
                    : m
                )
              return isSideThread
                ? { ...t, sideMessages: replace(t.sideMessages) }
                : { ...t, messages: replace(t.messages) }
            })
          }
        })
      })
  }
}))
