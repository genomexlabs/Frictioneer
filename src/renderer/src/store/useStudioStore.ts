import { create } from 'zustand'
import { fetchLiveFreeOpenRouterModels, ModelOption, MODELS, ReasoningLevel } from '../data/models'
import { PLUGINS_CATALOG, SKILLS_CATALOG, PluginItem, SkillItem, ThemeItem } from '../data/explore'
import {
  deleteThreadFromFirestore,
  loadUserThreadsFromFirestore,
  publishSharedThread,
  pushRemoteCollabAction,
  saveMessageFeedbackToFirestore,
  saveThreadToFirestore,
  subscribeSharedThread,
  TeamShareMode,
  UserBillingPlan,
  subscribeUserBillingPlan
} from '../lib/firebase'
import { notifyAgentEvent } from '../lib/notifications'
import { getBackendUrl, getFreshFirebaseIdToken } from '../lib/backendClient'

export type TopTabKind = 'new-thread' | 'conversation' | 'explore' | 'settings'
export type SubTabKind = 'main' | 'side' | 'viewport' | 'assets' | 'code'
export type SettingsSection =
  | 'general'
  | 'appearance'
  | 'usage'
  | 'billing'
  | 'archived'
  | 'models'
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
  previousContent?: string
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
  argsSummary?: string
  outputPreview?: string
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
  createdAtMs?: number
  feedback?: 'up' | 'down' | null
  captainBadge?: string
  toolCalls?: AgentToolCall[]
  writtenFiles?: WrittenFileRecord[]
  steps?: AgentTimelineStep[]
  liveStatus?: string
  inlinePreview?: InlinePreviewData
  isError?: boolean
  isPending?: boolean
  startedAt?: number
  authorName?: string
  isSteer?: boolean
  images?: Array<{ name: string; dataUrl: string }>
}

export type PermissionMode = 'full-auto' | 'balanced' | 'read-only'

export interface AgentPermissions {
  mode: PermissionMode
  allowShell: boolean
  allowBlender: boolean
  allowWebAndRepos: boolean
}

export interface QueuedPromptItem {
  id: string
  text: string
  author?: string
  isSideThread?: boolean
  images?: Array<{ name: string; dataUrl: string }>
}

export interface ThreadItem {
  id: string
  title: string
  updatedAgo: string
  updatedAtMs?: number
  projectTag: string
  engineTag: string
  captainId?: string
  pinned?: boolean
  archived?: boolean
  tokensUsed?: number
  shareId?: string
  shareMode?: TeamShareMode
  isRemoteJoined?: boolean
  ownerName?: string
  messages: ChatMessage[]
  sideMessages: ChatMessage[]
}

export interface PermissionPromptRequest {
  requestId: string
  runId: string
  toolName: string
  command: string
  cwd: string
  reason: string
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
  threadId?: string
  label: string
  status: 'running' | 'waiting'
}

export interface AppUpdateState {
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
  currentVersion: string
  latestVersion?: string
  releaseNotes?: string
  downloadUrl?: string
  percent?: number
  dismissed?: boolean
  isPreview?: boolean
}

export interface AuthUserInfo {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
}

interface StudioState {
  // Auth & Cloud Sync
  authUser: AuthUserInfo | null
  billingPlan: UserBillingPlan
  setAuthUser: (user: AuthUserInfo | null) => void
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error'
  hydrateThreadsFromCloud: (uid: string) => Promise<void>
  appUpdate: AppUpdateState
  setAppUpdate: (patch: Partial<AppUpdateState>) => void
  dismissUpdateBanner: () => void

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
  openFiles: WrittenFileRecord[]
  rightPaneWidth: number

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
  runningThreadIds: string[]
  activeRunId: string | null

  // Captains & Threads
  captains: Captain[]
  threads: ThreadItem[]
  activeThreadId: string | null

  // Model & Reasoning
  selectedModelId: string
  availableModels: ModelOption[]
  modelsLoading: boolean
  modelsFetchedLive: boolean
  refreshFreeModels: (force?: boolean) => Promise<void>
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
  unarchiveThread: (threadId: string) => void
  deleteThread: (threadId: string) => void
  setActiveSubTab: (sub: SubTabKind) => void
  toggleRightPane: () => void
  toggleViewportSplit: () => void
  toggleTerminalOpen: () => void
  openInspectedFile: (file: WrittenFileRecord) => void
  closeInspectedFile: (relativePath?: string) => void
  setRightPaneWidth: (width: number) => void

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

  // Prompt Queue & Live Steer
  queuedMessages: QueuedPromptItem[]
  enqueueMessage: (
    text: string,
    isSideThread?: boolean,
    author?: string,
    images?: Array<{ name: string; dataUrl: string }>
  ) => void
  removeQueuedMessage: (id: string) => void
  steerActiveRun: (text: string, author?: string) => void

  // Real-time Team Chat Sharing
  shareModalOpen: boolean
  setShareModalOpen: (open: boolean) => void
  setThreadShareMode: (
    threadId: string,
    mode: TeamShareMode
  ) => Promise<{ ok: boolean; shareId?: string | null; error?: string }>
  joinSharedThread: (shareCode: string) => Promise<{ ok: boolean; error?: string }>
  leaveSharedThread: (threadId: string) => void

  // Agent Permissions
  agentPermissions: AgentPermissions
  setAgentPermissions: (patch: Partial<AgentPermissions>) => void
  pendingPermissionPrompt: PermissionPromptRequest | null
  setPendingPermissionPrompt: (req: PermissionPromptRequest | null) => void
  replyPermissionPrompt: (decision: 'allow-once' | 'allow-always' | 'deny') => void

  sendMessage: (
    prompt: string,
    isSideThread?: boolean,
    images?: Array<{ name: string; dataUrl: string }>
  ) => void
  setMessageFeedback: (
    threadId: string,
    messageId: string,
    feedback: 'up' | 'down' | null,
    isSideThread?: boolean
  ) => void
  forkFromMessage: (threadId: string, messageId: string, isSideThread?: boolean) => void
  undoToMessage: (threadId: string, messageId: string, isSideThread?: boolean) => void
  stopActiveRun: (targetThreadId?: string) => void
}

const PREFS_STORAGE_KEY = 'frictioneer_prefs_v1'
const THREADS_STORAGE_KEY = 'frictioneer_threads_v1'
const FEEDBACK_STORAGE_KEY = 'frictioneer_feedback_v1'

type SavedFeedbackRecord = {
  feedback: 'up' | 'down'
  threadId: string
  updatedAtMs: number
}

function loadSavedFeedbackMap(): Record<string, SavedFeedbackRecord> {
  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, SavedFeedbackRecord>) : {}
  } catch {
    return {}
  }
}

function saveFeedbackEntryLocal(
  messageId: string,
  threadId: string,
  feedback: 'up' | 'down' | null
) {
  try {
    const map = loadSavedFeedbackMap()
    if (feedback === null) {
      delete map[messageId]
    } else {
      map[messageId] = { feedback, threadId, updatedAtMs: Date.now() }
    }
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

function applySavedFeedbackToThread(
  thread: ThreadItem,
  feedbackMap: Record<string, SavedFeedbackRecord>
): ThreadItem {
  const applyList = (arr: ChatMessage[]) =>
    arr.map((m) => {
      if (m.feedback === 'up' || m.feedback === 'down') return m
      const saved = feedbackMap[m.id]
      return saved ? { ...m, feedback: saved.feedback } : m
    })
  return {
    ...thread,
    messages: applyList(thread.messages || []),
    sideMessages: applyList(thread.sideMessages || [])
  }
}

interface SavedPrefs {
  selectedModelId?: string
  reasoningLevel?: ReasoningLevel
  fastMode?: boolean
  heavyPhysicsMode?: boolean
  autoPlaytestQA?: boolean
  activeTheme?: ThemeItem['id']
  agentPermissions?: AgentPermissions
  activeProject?: { name: string; path: string; engine: string } | null
}

function loadSavedPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as SavedPrefs) : {}
  } catch {
    return {}
  }
}

function savePrefs(partial: SavedPrefs) {
  try {
    const next = { ...loadSavedPrefs(), ...partial }
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
}

function loadSavedLocalThreads(): ThreadItem[] {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ThreadItem[]
    if (!Array.isArray(parsed)) return []
    const feedbackMap = loadSavedFeedbackMap()
    // Clean any in-progress pending flags left over from an abrupt app close
    return parsed.map((t) =>
      applySavedFeedbackToThread(
        {
          ...t,
          updatedAtMs: t.updatedAtMs || Date.now(),
          messages: (t.messages || []).map((m) =>
            m.isPending
              ? {
                  ...m,
                  isPending: false,
                  liveStatus: undefined,
                  content:
                    m.content ||
                    (m.steps && m.steps.length > 0
                      ? 'Session closed before completion.'
                      : 'Prompt saved before completion.')
                }
              : m
          ),
          sideMessages: (t.sideMessages || []).map((m) =>
            m.isPending
              ? {
                  ...m,
                  isPending: false,
                  liveStatus: undefined,
                  content: m.content || 'Session closed before completion.'
                }
              : m
          )
        },
        feedbackMap
      )
    )
  } catch {
    return []
  }
}

function persistThreadsLocally(threads: ThreadItem[]) {
  try {
    const compact = threads
      .filter((t) => !t.isRemoteJoined)
      .slice(0, 40)
      .map((t) => ({
        ...t,
        messages: t.messages.slice(-60).map((m) => ({
          ...m,
          inlinePreview: undefined,
          writtenFiles: m.writtenFiles?.slice(0, 8).map((wf) => ({ ...wf, content: wf.content.slice(0, 12000) }))
        })),
        sideMessages: t.sideMessages.slice(-30).map((m) => ({ ...m, inlinePreview: undefined }))
      }))
    localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(compact))
  } catch {
    // ignore quota exceeded
  }
}

const initialPrefs = loadSavedPrefs()
const initialLocalThreads = loadSavedLocalThreads()

const activeShareUnsubs = new Map<string, () => void>()
const processedRemoteActionIds = new Set<string>()
const sharePublishTimers = new Map<string, ReturnType<typeof setTimeout>>()

function friendlyShareError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Unknown error')
  if (/permission|insufficient|denied/i.test(msg)) {
    return 'Firestore blocked shared_threads access. Ensure logged-in users can read/write shared_threads in your Firestore rules.'
  }
  if (/offline|network|unavailable/i.test(msg)) {
    return 'Could not reach Firestore. Check your internet connection and try again.'
  }
  return msg
}

const CASUAL_ONLY_RE = /^(hi|hey|hello|yo|sup|hola|gm|good morning|good evening|test|testing)[\s!?.]*$/i

function generateSmartThreadTitle(prompt: string): string {
  const clean = prompt
    .replace(/\[Reference Image[^\]]*\]/gi, '')
    .replace(/[?!.,;:()[\]{}"'`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!clean || CASUAL_ONLY_RE.test(clean)) {
    return 'New conversation'
  }

  const stopWords = new Set([
    'can', 'could', 'would', 'will', 'you', 'u', 'please', 'pls', 'plz', 'i', 'me', 'my',
    'we', 'us', 'our', 'want', 'need', 'to', 'a', 'an', 'the', 'build', 'make', 'create',
    'write', 'generate', 'give', 'show', 'help', 'with', 'and', 'or', 'of', 'in', 'on',
    'for', 'about', 'is', 'are', 'that', 'this', 'it', 'like', 'some', 'real', 'assets',
    'everything', 'concept', 'hope', 'understand', 'undestnad', 'just', 'bro', 'bruh', 'ok',
    'okay', 'now', 'into', 'from', 'using', 'all', 'also', 'moreover', 'very'
  ])

  const words = clean.split(' ')
  const meaningful = words.filter((w) => {
    const lw = w.toLowerCase()
    if (lw === '3d' || lw === '2d' || lw === 'ai' || lw === 'ui' || lw === 'c#' || lw === 'vr') return true
    if (lw.length <= 1) return false
    return !stopWords.has(lw)
  })

  const picked = (meaningful.length >= 2 ? meaningful : words).slice(0, 5)
  const formatted = picked
    .map((w) => {
      if (/^(3d|2d|ai|ui|vr|fps|rpg|gta|mcp|urp|pbr|cc0|xpbd|dots|rag|api)$/i.test(w)) {
        return w.toUpperCase()
      }
      return w.charAt(0).toUpperCase() + w.slice(1)
    })
    .join(' ')

  return formatted.length > 34 ? formatted.slice(0, 34).trimEnd() + '…' : formatted
}

export const useStudioStore = create<StudioState>((set, get) => ({
  authUser: null,
  billingPlan: {
    plan: 'free',
    status: 'active',
    cancelAtPeriodEnd: false,
    monthlyTokenCap: 100_000_000,
    updatedAtMs: Date.now()
  },
  setAuthUser: (user) => {
    set({ authUser: user })
    if (user?.uid) {
      subscribeUserBillingPlan(user.uid, (plan) => set({ billingPlan: plan }))
    }
  },

  sidebarOpen: true,
  sidebarWidth: 238,
  topTabs: [{ id: 'tab-new', kind: 'new-thread', title: 'New thread' }],
  activeTopTabId: 'tab-new',
  activeSubTab: 'main',
  rightPaneOpen: false,
  viewportSplitOpen: false,
  terminalOpen: false,
  viewportActive: false,
  terminalActive: false,
  inspectedFile: null,
  openFiles: [],
  rightPaneWidth: 520,

  activeProject: initialPrefs.activeProject ?? null,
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
      text: 'Frictioneer Cloud Backend connected · Ready for Unity 6 & heavy physics builds.\n'
    }
  ],
  activeTasks: [],
  isSending: false,
  runningThreadIds: [],
  activeRunId: null,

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

  threads: initialLocalThreads,
  activeThreadId: null,

  selectedModelId: initialPrefs.selectedModelId || 'or-nvidia-nemotron-3-ultra-free',
  availableModels: MODELS,
  modelsLoading: false,
  modelsFetchedLive: false,
  reasoningLevel: initialPrefs.reasoningLevel || 'Medium',
  fastMode: initialPrefs.fastMode ?? false,
  heavyPhysicsMode: initialPrefs.heavyPhysicsMode ?? true,
  autoPlaytestQA: initialPrefs.autoPlaytestQA ?? true,
  favoriteModels: ['or-nvidia-nemotron-3-ultra-free', 'nv-nemotron-3-ultra-550b'],

  exploreSection: 'plugins',
  plugins: PLUGINS_CATALOG,
  skills: SKILLS_CATALOG,
  activeTheme: initialPrefs.activeTheme || 'obsidian-cobalt',

  setupDismissed: true,
  setupSteps: [],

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
  settingsSection: 'general',
  captainModalOpen: false,
  shareModalOpen: false,
  agentPermissions: initialPrefs.agentPermissions || {
    mode: 'balanced',
    allowShell: true,
    allowBlender: true,
    allowWebAndRepos: true
  },
  pendingPermissionPrompt: null,
  setPendingPermissionPrompt: (req) => set({ pendingPermissionPrompt: req }),
  replyPermissionPrompt: (decision) => {
    const req = get().pendingPermissionPrompt
    if (!req) return
    window.Frictioneer?.agent.replyPermission(req.requestId, decision).catch(() => {})
    if (decision === 'allow-always') {
      get().setAgentPermissions({ mode: 'full-auto' })
    }
    set({ pendingPermissionPrompt: null })
  },
  setAgentPermissions: (patch) =>
    set((s) => {
      const next = { ...s.agentPermissions, ...patch }
      if (patch.mode === 'full-auto') {
        next.allowShell = true
        next.allowBlender = true
        next.allowWebAndRepos = true
      } else if (patch.mode === 'read-only') {
        next.allowShell = false
        next.allowBlender = false
      }
      savePrefs({ agentPermissions: next })
      return { agentPermissions: next }
    }),
  queuedMessages: [],
  composerJustDropped: false,
  clearComposerDrop: () => set({ composerJustDropped: false }),
  cloudSyncStatus: 'idle',
  appUpdate: {
    phase: 'idle',
    currentVersion: '1.0.0'
  },
  setAppUpdate: (patch) =>
    set((s) => ({
      appUpdate: { ...s.appUpdate, ...patch }
    })),
  dismissUpdateBanner: () =>
    set((s) => ({
      appUpdate: { ...s.appUpdate, dismissed: true }
    })),

  hydrateThreadsFromCloud: async (uid) => {
    if (!uid) return
    set({ cloudSyncStatus: 'syncing' })
    try {
      const cloudThreads = await loadUserThreadsFromFirestore(uid)
      set((s) => {
        if (cloudThreads.length === 0) {
          return { cloudSyncStatus: 'synced' }
        }
        const feedbackMap = loadSavedFeedbackMap()
        const byId = new Map<string, ThreadItem>()
        for (const t of cloudThreads) byId.set(t.id, applySavedFeedbackToThread(t, feedbackMap))
        for (const localT of s.threads) {
          const cloudT = byId.get(localT.id)
          if (!cloudT || (localT.updatedAtMs || 0) > (cloudT.updatedAtMs || 0)) {
            byId.set(localT.id, applySavedFeedbackToThread(localT, feedbackMap))
          } else {
            // Merge local feedback so it is never lost on cloud refresh
            byId.set(localT.id, applySavedFeedbackToThread(cloudT, feedbackMap))
          }
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
        )
        persistThreadsLocally(merged)
        return {
          threads: merged,
          cloudSyncStatus: 'synced'
        }
      })
    } catch (err) {
      console.warn('[Firestore] Failed to load threads:', err)
      set({ cloudSyncStatus: 'error' })
    }
  },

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
      usage: 'Usage',
      billing: 'Billing',
      archived: 'Archived chats',
      models: 'Models',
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
      usage: 'Usage',
      billing: 'Billing',
      archived: 'Archived chats',
      models: 'Models',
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

  pinThread: (threadId) => {
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, pinned: !t.pinned } : t))
    }))
    persistThreadsLocally(get().threads)
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    const updated = get().threads.find((t) => t.id === threadId)
    if (uid && updated) {
      saveThreadToFirestore(uid, updated).catch((err) =>
        console.warn('[Firestore] pinThread sync failed:', err)
      )
    }
  },

  renameThread: (threadId, title) => {
    const clean = title.trim()
    if (!clean) return
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, title: clean } : t)),
      topTabs: s.topTabs.map((tab) =>
        tab.threadId === threadId ? { ...tab, title: clean } : tab
      )
    }))
    persistThreadsLocally(get().threads)
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    const updated = get().threads.find((t) => t.id === threadId)
    if (uid && updated) {
      saveThreadToFirestore(uid, updated).catch((err) =>
        console.warn('[Firestore] renameThread sync failed:', err)
      )
    }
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
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) {
      saveThreadToFirestore(uid, forked).catch((err) =>
        console.warn('[Firestore] forkThread sync failed:', err)
      )
    }
  },

  archiveThread: (threadId) => {
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, archived: true } : t))
    }))
    persistThreadsLocally(get().threads)
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    const updated = get().threads.find((t) => t.id === threadId)
    if (uid && updated) {
      saveThreadToFirestore(uid, updated).catch((err) =>
        console.warn('[Firestore] archiveThread sync failed:', err)
      )
    }
  },

  unarchiveThread: (threadId) => {
    set((s) => ({
      threads: s.threads.map((t) => (t.id === threadId ? { ...t, archived: false } : t))
    }))
    persistThreadsLocally(get().threads)
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    const updated = get().threads.find((t) => t.id === threadId)
    if (uid && updated) {
      saveThreadToFirestore(uid, updated).catch((err) =>
        console.warn('[Firestore] unarchiveThread sync failed:', err)
      )
    }
  },

  deleteThread: (threadId) => {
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
    })
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) {
      deleteThreadFromFirestore(uid, threadId).catch((err) =>
        console.warn('[Firestore] deleteThread sync failed:', err)
      )
    }
  },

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
  openInspectedFile: (file) =>
    set((s) => {
      const existsIdx = s.openFiles.findIndex((f) => f.relativePath === file.relativePath)
      const nextOpen =
        existsIdx >= 0
          ? s.openFiles.map((f, i) => (i === existsIdx ? file : f))
          : [...s.openFiles, file]
      return {
        openFiles: nextOpen,
        inspectedFile: file,
        rightPaneOpen: false,
        viewportSplitOpen: false,
        terminalOpen: false
      }
    }),
  closeInspectedFile: (relativePath) =>
    set((s) => {
      if (!relativePath) {
        return { openFiles: [], inspectedFile: null }
      }
      const nextOpen = s.openFiles.filter((f) => f.relativePath !== relativePath)
      const nextActive =
        s.inspectedFile?.relativePath === relativePath
          ? nextOpen[nextOpen.length - 1] ?? null
          : s.inspectedFile
      return {
        openFiles: nextOpen,
        inspectedFile: nextActive
      }
    }),
  setRightPaneWidth: (width) =>
    set({
      rightPaneWidth: Math.min(820, Math.max(320, Math.round(width)))
    }),

  setActiveProject: (proj) => {
    savePrefs({ activeProject: proj })
    set({ activeProject: proj })
  },
  setDefaultProjectsRoot: (root) => set({ defaultProjectsRoot: root }),
  setUnityConnected: (connected) => set({ unityConnected: connected }),
  setBlenderBridgeEnabled: (enabled) => set({ blenderBridgeEnabled: enabled }),
  appendTerminalLine: (type, text) =>
    set((s) => ({
      terminalLines: [...s.terminalLines.slice(-250), { type, text }]
    })),
  clearTerminal: () => set({ terminalLines: [] }),

  setSelectedModel: (id) => {
    savePrefs({ selectedModelId: id })
    set({ selectedModelId: id })
  },
  refreshFreeModels: async (force = false) => {
    if (get().modelsLoading) return
    if (get().modelsFetchedLive && !force) return
    set({ modelsLoading: true })
    try {
      const live = await fetchLiveFreeOpenRouterModels()
      const currentId = get().selectedModelId
      const stillExists = live.some((m) => m.id === currentId)
      const savedPref = loadSavedPrefs().selectedModelId
      const preferredId = savedPref && live.some((m) => m.id === savedPref) ? savedPref : currentId
      set({
        availableModels: live,
        modelsFetchedLive: true,
        selectedModelId: stillExists ? preferredId : live[0]?.id || preferredId
      })
    } finally {
      set({ modelsLoading: false })
    }
  },
  setReasoningLevel: (lvl) => {
    savePrefs({ reasoningLevel: lvl })
    set({ reasoningLevel: lvl })
  },
  toggleFastMode: () =>
    set((s) => {
      const next = !s.fastMode
      savePrefs({ fastMode: next })
      return { fastMode: next }
    }),
  toggleHeavyPhysicsMode: () =>
    set((s) => {
      const next = !s.heavyPhysicsMode
      savePrefs({ heavyPhysicsMode: next })
      return { heavyPhysicsMode: next }
    }),
  toggleAutoPlaytestQA: () =>
    set((s) => {
      const next = !s.autoPlaytestQA
      savePrefs({ autoPlaytestQA: next })
      return { autoPlaytestQA: next }
    }),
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
    savePrefs({ activeTheme: theme })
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
      get().openSettingsTab('general')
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

  sendMessage: (prompt, isSideThread = false, images) => {
    const trimmed = prompt.trim()
    const safeImages = (images || []).slice(0, 5)
    if (!trimmed && safeImages.length === 0) return

    const state = get()
    const activeTab = state.topTabs.find((t) => t.id === state.activeTopTabId)
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    let targetThreadId = activeTab?.threadId ?? state.activeThreadId
    let activeThreadTitle = state.threads.find((t) => t.id === targetThreadId)?.title || 'FrictioneerGame_01'

    const shortTitle = generateSmartThreadTitle(trimmed)

    if (!activeTab || activeTab.kind === 'new-thread' || !targetThreadId) {
      const newId = `thread-${Date.now()}`
      activeThreadTitle = shortTitle
      const nowMs = Date.now()
      const newThread: ThreadItem = {
        id: newId,
        title: shortTitle,
        updatedAgo: 'now',
        updatedAtMs: nowMs,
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
    } else if (shortTitle !== 'New conversation') {
      const existing = state.threads.find((t) => t.id === targetThreadId)
      if (
        existing &&
        (existing.title === 'New conversation' ||
          existing.title === 'Start a conversation' ||
          CASUAL_ONLY_RE.test(existing.title))
      ) {
        activeThreadTitle = shortTitle
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === targetThreadId ? { ...t, title: shortTitle } : t
          ),
          topTabs: s.topTabs.map((tab) =>
            tab.threadId === targetThreadId ? { ...tab, title: shortTitle } : tab
          )
        }))
      }
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: nowTime,
      createdAtMs: Date.now(),
      images: safeImages.length > 0 ? safeImages : undefined
    }

    const pendingId = `a-pending-${Date.now()}`
    const pool = state.availableModels.length > 0 ? state.availableModels : MODELS
    const modelObj = pool.find((m) => m.id === state.selectedModelId) ?? pool[0]

    const pendingMsg: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      content: '',
      timestamp: nowTime,
      isPending: true,
      startedAt: Date.now()
    }

    const taskId = `task-${Date.now()}`
    const startMs = Date.now()
    set((s) => ({
      isSending: true,
      runningThreadIds: Array.from(new Set([...s.runningThreadIds, targetThreadId])),
      activeTasks: [
        ...s.activeTasks,
        { id: taskId, threadId: targetThreadId, label: `${modelObj.name}`, status: 'running' }
      ],
      threads: s.threads.map((t) => {
        if (t.id !== targetThreadId) return t
        if (isSideThread) {
          return {
            ...t,
            updatedAgo: 'now',
            updatedAtMs: startMs,
            sideMessages: [...t.sideMessages, userMsg, pendingMsg]
          }
        }
        return {
          ...t,
          updatedAgo: 'now',
          updatedAtMs: startMs,
          messages: [...t.messages, userMsg, pendingMsg]
        }
      }),
      agentHudAction: `${modelObj.provider} • Calling ${modelObj.apiModelId}…`
    }))

    // Immediately persist thread locally and to cloud so even closing mid-run keeps it in history!
    persistThreadsLocally(get().threads)
    const initUid = get().authUser?.uid
    const initThread = get().threads.find((t) => t.id === targetThreadId)
    if (initUid && initThread) {
      saveThreadToFirestore(initUid, initThread).catch(() => {})
    }

    get().appendTerminalLine(
      'cmd',
      `[Agent] Dispatching ${modelObj.provider} (${modelObj.apiModelId}) · Reasoning=${state.reasoningLevel}\n`
    )

    const threadNow = get().threads.find((t) => t.id === targetThreadId)
    const historySource = isSideThread ? threadNow?.sideMessages || [] : threadNow?.messages || []
    const sideThreadMessages = historySource
      .filter((m) => m.id !== pendingId)
      .slice(-10)
      .map((m, idx, arr) => ({
        role: m.role,
        content: m.content,
        // Only send image bytes for the latest user turn to keep payloads small
        images:
          m.role === 'user' && m.images && m.images.length > 0 && idx >= arr.length - 2
            ? m.images
            : undefined
      }))

    let apiMessages = sideThreadMessages
    if (isSideThread && threadNow && threadNow.messages.length > 0) {
      const mainHistory = threadNow.messages
        .filter((m) => !m.isPending && (m.content?.trim() || (m.writtenFiles && m.writtenFiles.length > 0)))
        .slice(-12)
        .map((m) => {
          const filesNote =
            m.writtenFiles && m.writtenFiles.length > 0
              ? `\n[Files touched: ${m.writtenFiles.map((wf) => wf.relativePath).join(', ')}]`
              : ''
          const clipped = (m.content || '').slice(0, 1200)
          return `${m.role === 'user' ? 'USER' : 'ASSISTANT'}: ${clipped}${filesNote}`
        })
        .join('\n\n')
      if (mainHistory) {
        apiMessages = [
          {
            role: 'user',
            content: `[LIVE MAIN CHAT CONTEXT — always synced for this side thread "${threadNow.title}"]\n${mainHistory}\n[END MAIN CHAT CONTEXT]\n\nUse the main chat context above when answering my side-thread questions below.`,
            images: undefined
          },
          ...sideThreadMessages
        ]
      }
    }

    const startTime = Date.now()
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    set({ activeRunId: runId })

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
              if (ev.type === 'usage' && ev.usage) {
                return m
              }
              return m
            })
          const nextTokens =
            ev.type === 'usage' && ev.usage
              ? Math.max(t.tokensUsed || 0, ev.usage.totalTokens)
              : t.tokensUsed
          return isSideThread
            ? { ...t, updatedAtMs: Date.now(), tokensUsed: nextTokens, sideMessages: patchPending(t.sideMessages) }
            : { ...t, updatedAtMs: Date.now(), tokensUsed: nextTokens, messages: patchPending(t.messages) }
        })
      }))
      if (ev.type === 'step-add' || ev.type === 'step-update') {
        persistThreadsLocally(get().threads)
        // Broadcast live streaming steps to teammates watching this shared room (throttled)
        const liveThread = get().threads.find((t) => t.id === targetThreadId)
        const liveUid = get().authUser?.uid
        if (
          liveUid &&
          liveThread?.shareId &&
          liveThread.shareMode &&
          liveThread.shareMode !== 'private' &&
          !liveThread.isRemoteJoined
        ) {
          const code = liveThread.shareId
          if (!sharePublishTimers.has(code)) {
            const timer = setTimeout(() => {
              sharePublishTimers.delete(code)
              const cur = get().threads.find((t) => t.id === targetThreadId)
              const curUid = get().authUser?.uid
              if (!cur || !curUid || !cur.shareId || !cur.shareMode || cur.shareMode === 'private') return
              const hostName = get().authUser?.displayName || get().authUser?.email?.split('@')[0] || 'Host'
              publishSharedThread(
                cur.shareId,
                cur,
                cur.shareMode,
                curUid,
                hostName,
                get().queuedMessages,
                get().runningThreadIds.includes(targetThreadId)
              ).catch(() => {})
            }, 850)
            sharePublishTimers.set(code, timer)
          }
        }
      }
    })

    const chatPromise = getFreshFirebaseIdToken().then((firebaseIdToken) =>
      window.Frictioneer?.agent.chat({
        runId,
        provider: modelObj.provider,
        modelId: modelObj.apiModelId,
        reasoningLevel: state.reasoningLevel,
        heavyPhysicsMode: state.heavyPhysicsMode,
        projectPath: state.activeProject?.path ?? null,
        projectName: state.activeProject?.name ?? activeThreadTitle,
        messages: apiMessages,
        permissions: state.agentPermissions,
        backendUrl: getBackendUrl(),
        firebaseIdToken
      })
    )

    if (!window.Frictioneer?.agent) {
      unsubAgentEvents?.()
      set({ isSending: false })
      return
    }

    chatPromise
      .then((res) => {
        if (!res) {
          unsubAgentEvents?.()
          set({ isSending: false })
          return
        }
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
          get().setActiveProject({
            name: folderName,
            path: res.projectPath,
            engine: 'Unity 6'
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
          createdAtMs: Date.now(),
          writtenFiles: res.writtenFiles.length > 0 ? res.writtenFiles : undefined,
          steps: res.steps && res.steps.length > 0 ? res.steps : undefined,
          inlinePreview,
          isError: !res.liveCall
        }

        const turnTokens =
          res.usage && res.usage.totalTokens > 0
            ? res.usage.totalTokens
            : res.liveCall
            ? Math.max(1, Math.round((trimmed.length + res.content.length) / 4))
            : 0

        set((s) => {
          const remainingTasks = s.activeTasks.filter((tk) => tk.id !== taskId)
          const remainingRunningThreads = Array.from(
            new Set(remainingTasks.map((tk) => tk.threadId).filter((x): x is string => Boolean(x)))
          )
          return {
            isSending: remainingTasks.length > 0,
            runningThreadIds: remainingRunningThreads,
            activeRunId: remainingTasks.length > 0 ? s.activeRunId : null,
            activeTasks: remainingTasks,
            viewportActive: hasViewportWork ? true : s.viewportActive,
            terminalActive: hasTerminalWork ? true : s.terminalActive,
            fractureTriggered: mentionsFracture ? true : s.fractureTriggered,
            agentHudAction: res.liveCall
              ? `${res.providerUsed} • Ready (${res.writtenFiles.length} files written)`
              : 'Frictioneer Cloud Backend standby',
            threads: s.threads.map((t) => {
              if (t.id !== targetThreadId) return t
              const replace = (arr: ChatMessage[]) =>
                arr.map((m) => (m.id === pendingId ? finalMsg : m))
              const updatedTokens = (t.tokensUsed || 0) + turnTokens
              const doneAtMs = Date.now()
              return isSideThread
                ? {
                    ...t,
                    updatedAgo: 'now',
                    updatedAtMs: doneAtMs,
                    tokensUsed: updatedTokens,
                    sideMessages: replace(t.sideMessages)
                  }
                : {
                    ...t,
                    updatedAgo: 'now',
                    updatedAtMs: doneAtMs,
                    tokensUsed: updatedTokens,
                    messages: replace(t.messages)
                  }
            })
          }
        })

        persistThreadsLocally(get().threads)
        const contentLower = (res.content || '').toLowerCase()
        const isStoppedByUser = /^stopped by user\.?$/i.test((res.content || '').trim())
        const isSoftFailure =
          !res.liveCall ||
          Boolean(res.error) ||
          /exhausted its reasoning budget|hit the output token limit|network error calling|rate limit|quota exceeded|api returned \d{3}/i.test(
            contentLower
          )

        if (isStoppedByUser) {
          notifyAgentEvent(
            'Agent stopped',
            `Run was stopped in ${activeThreadTitle}`,
            'stopped'
          )
        } else if (isSoftFailure) {
          notifyAgentEvent(
            'Agent failed',
            res.error || (res.content || '').slice(0, 140) || `Could not finish request in ${activeThreadTitle}`,
            'error'
          )
        } else {
          notifyAgentEvent(
            'Frictioneer finished',
            res.writtenFiles.length > 0
              ? `Updated ${res.writtenFiles.length} ${res.writtenFiles.length === 1 ? 'file' : 'files'} in ${activeThreadTitle}`
              : `Completed response in ${activeThreadTitle}`,
            'done'
          )
        }
        // Persist updated thread to Cloud Firestore when signed in
        persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
        const userName = get().authUser?.displayName || get().authUser?.email || 'Host'
        const syncedThread = get().threads.find((t) => t.id === targetThreadId)
        if (uid && syncedThread) {
          set({ cloudSyncStatus: 'syncing' })
          saveThreadToFirestore(uid, syncedThread)
            .then(() => set({ cloudSyncStatus: 'synced' }))
            .catch((err) => {
              console.warn('[Firestore] sendMessage sync failed:', err)
              set({ cloudSyncStatus: 'error' })
            })
          if (syncedThread.shareId && syncedThread.shareMode && syncedThread.shareMode !== 'private') {
            publishSharedThread(
              syncedThread.shareId,
              syncedThread,
              syncedThread.shareMode,
              uid,
              userName,
              get().queuedMessages,
              false
            ).catch(() => {})
          }
        }

        // Auto-drain next queued prompt if any are waiting
        const nextQueued = get().queuedMessages[0]
        if (nextQueued && !get().isSending) {
          set((s) => ({ queuedMessages: s.queuedMessages.slice(1) }))
          setTimeout(() => {
            get().sendMessage(nextQueued.text, Boolean(nextQueued.isSideThread), nextQueued.images)
          }, 120)
        }
      })
      .catch((err) => {
        notifyAgentEvent(
          'Agent stopped unexpectedly',
          String(err || 'Request failed').slice(0, 140),
          'error'
        )
        set((s) => {
          const remainingTasks = s.activeTasks.filter((tk) => tk.id !== taskId)
          const remainingRunningThreads = Array.from(
            new Set(remainingTasks.map((tk) => tk.threadId).filter((x): x is string => Boolean(x)))
          )
          return {
            isSending: remainingTasks.length > 0,
            runningThreadIds: remainingRunningThreads,
            activeRunId: remainingTasks.length > 0 ? s.activeRunId : null,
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
  },

  setShareModalOpen: (open) => set({ shareModalOpen: open }),

  enqueueMessage: (text, isSideThread = false, author, images) => {
    const clean = text.trim()
    if (!clean && !(images && images.length > 0)) return
    const state = get()
    const authorLabel =
      author || state.authUser?.displayName || state.authUser?.email?.split('@')[0] || 'You'
    const activeThread = state.threads.find((t) => t.id === state.activeThreadId)

    // If joined as a remote teammate, push queue action to shared Firestore doc
    if (activeThread?.isRemoteJoined && activeThread.shareId) {
      if (activeThread.shareMode === 'view') {
        set({ agentHudAction: 'View-only shared chat — ask host for Queue or Steer permission' })
        return
      }
      pushRemoteCollabAction(activeThread.shareId, {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'queue',
        text: clean,
        author: authorLabel,
        createdAtMs: Date.now()
      })
        .then(() => {
          set({ agentHudAction: `Sent prompt to host (${activeThread.shareId})` })
        })
        .catch((err) => {
          set({ agentHudAction: `Share sync failed: ${friendlyShareError(err)}` })
        })
      return
    }

    if (!state.isSending) {
      state.sendMessage(clean, isSideThread, images)
      return
    }

    const item: QueuedPromptItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      author: authorLabel,
      isSideThread,
      images: images && images.length > 0 ? images.slice(0, 5) : undefined
    }
    set((s) => ({ queuedMessages: [...s.queuedMessages, item] }))

    if (activeThread?.shareId && activeThread.shareMode && activeThread.shareMode !== 'private' && state.authUser?.uid) {
      publishSharedThread(
        activeThread.shareId,
        activeThread,
        activeThread.shareMode,
        state.authUser.uid,
        authorLabel,
        get().queuedMessages,
        true
      ).catch(() => {})
    }
  },

  removeQueuedMessage: (id) =>
    set((s) => ({ queuedMessages: s.queuedMessages.filter((q) => q.id !== id) })),

  steerActiveRun: (text, author) => {
    const clean = text.trim()
    if (!clean) return
    const state = get()
    const authorLabel =
      author || state.authUser?.displayName || state.authUser?.email?.split('@')[0] || 'You'
    const activeThread = state.threads.find((t) => t.id === state.activeThreadId)

    // Remote teammate steering a shared session
    if (activeThread?.isRemoteJoined && activeThread.shareId) {
      if (activeThread.shareMode !== 'steer') {
        set({ agentHudAction: 'Live steer requires Full Co-Pilot mode from the host' })
        return
      }
      pushRemoteCollabAction(activeThread.shareId, {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'steer',
        text: clean,
        author: authorLabel,
        createdAtMs: Date.now()
      })
        .then(() => {
          set({ agentHudAction: `Sent live steer to host (${activeThread.shareId})` })
        })
        .catch((err) => {
          set({ agentHudAction: `Steer sync failed: ${friendlyShareError(err)}` })
        })
      return
    }

    if (!state.isSending) {
      state.sendMessage(clean, false)
      return
    }

    const steerMsg: ChatMessage = {
      id: `steer-u-${Date.now()}`,
      role: 'user',
      content: clean,
      authorName: authorLabel,
      isSteer: true,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    set((s) => ({
      agentHudAction: `Steered mid-run by ${authorLabel}`,
      threads: s.threads.map((t) =>
        t.id === s.activeThreadId ? { ...t, messages: [...t.messages, steerMsg] } : t
      )
    }))

    // Guarantee steer is NEVER dropped if the active run just ended or wasn't registered yet
    window.Frictioneer?.agent
      .steer(state.activeRunId ?? undefined, clean, authorLabel)
      .then((accepted) => {
        if (!accepted) {
          get().enqueueMessage(clean, false, authorLabel)
        }
      })
      .catch(() => {
        get().enqueueMessage(clean, false, authorLabel)
      })
  },

  setThreadShareMode: async (threadId, mode) => {
    const state = get()
    const uid = state.authUser?.uid
    const ownerName =
      state.authUser?.displayName || state.authUser?.email?.split('@')[0] || 'Host'
    const thread = state.threads.find((t) => t.id === threadId)
    if (!thread) return { ok: false, error: 'Start a conversation before sharing.' }
    if (!uid) return { ok: false, error: 'Sign in first to share a chat with your team.' }
    if (thread.isRemoteJoined) {
      return { ok: false, error: 'Only the host can change permissions for this shared chat.' }
    }

    const prevShareId = thread.shareId
    const prevShareMode = thread.shareMode
    const shareId = (
      thread.shareId ||
      `FRC-${Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}`
    ).toUpperCase()

    set((s) => ({
      threads: s.threads.map((t) =>
        t.id === threadId ? { ...t, shareId: mode === 'private' ? undefined : shareId, shareMode: mode } : t
      )
    }))

    const updatedThread = get().threads.find((t) => t.id === threadId)!
    try {
      await publishSharedThread(
        shareId,
        updatedThread,
        mode,
        uid,
        ownerName,
        get().queuedMessages,
        get().runningThreadIds.includes(threadId)
      )
    } catch (err) {
      // Revert local state so UI never lies about a failed publish
      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === threadId ? { ...t, shareId: prevShareId, shareMode: prevShareMode } : t
        )
      }))
      return { ok: false, error: friendlyShareError(err) }
    }

    persistThreadsLocally(get().threads)
    saveThreadToFirestore(uid, updatedThread).catch(() => {})

    // Clean up old listener & debounce timer
    const oldTimer = sharePublishTimers.get(shareId)
    if (oldTimer) {
      clearTimeout(oldTimer)
      sharePublishTimers.delete(shareId)
    }
    const oldUnsub = activeShareUnsubs.get(shareId)
    if (oldUnsub) {
      oldUnsub()
      activeShareUnsubs.delete(shareId)
    }

    if (mode !== 'private') {
      let seededExistingActions = false
      const unsub = subscribeSharedThread(
        shareId,
        (payload) => {
          if (!payload) return
          const actions = payload.remoteActions || []
          // Seed existing actions on initial attach so mode switches/reloads never replay old prompts
          if (!seededExistingActions) {
            seededExistingActions = true
            for (const act of actions) processedRemoteActionIds.add(act.id)
            return
          }
          for (const act of actions) {
            if (processedRemoteActionIds.has(act.id)) continue
            processedRemoteActionIds.add(act.id)
            const curThread = get().threads.find((t) => t.id === threadId)
            const activeMode = curThread?.shareMode || mode
            if (act.type === 'steer' && activeMode === 'steer') {
              get().steerActiveRun(act.text, act.author)
            } else if (act.type === 'queue' && (activeMode === 'queue' || activeMode === 'steer')) {
              get().enqueueMessage(act.text, false, act.author)
            }
          }
        },
        (err) => {
          set({ agentHudAction: `Shared room sync error: ${friendlyShareError(err)}` })
        }
      )
      activeShareUnsubs.set(shareId, unsub)
      return { ok: true, shareId }
    }
    return { ok: true, shareId: null }
  },

  joinSharedThread: async (shareCode) => {
    const code = shareCode.trim().toUpperCase()
    if (!code) return { ok: false, error: 'Enter a share code like FRC-AB12CD.' }

    return new Promise((resolvePromise) => {
      let resolved = false
      const oldUnsub = activeShareUnsubs.get(code)
      if (oldUnsub) oldUnsub()

      const timeoutId = setTimeout(() => {
        if (!resolved) {
          resolved = true
          unsub()
          activeShareUnsubs.delete(code)
          resolvePromise({
            ok: false,
            error: 'Timed out connecting to Firestore. Check your connection and try again.'
          })
        }
      }, 8000)

      const unsub = subscribeSharedThread(
        code,
        (payload) => {
          clearTimeout(timeoutId)
          if (!payload) {
            if (!resolved) {
              resolved = true
              unsub()
              activeShareUnsubs.delete(code)
              resolvePromise({ ok: false, error: `No active shared chat found for code "${code}".` })
            } else {
              // Host stopped sharing
              set({ agentHudAction: `Host stopped sharing room ${code}` })
            }
            return
          }

          const localId = `shared-${code}`
          set((s) => {
            const exists = s.threads.some((t) => t.id === localId)
            const synced: ThreadItem = {
              id: localId,
              title: `${payload.title} (Shared)`,
              updatedAgo: 'live',
              updatedAtMs: payload.updatedAtMs || Date.now(),
              projectTag: `Team · ${payload.ownerName}`,
              engineTag: 'Live Sync',
              shareId: code,
              shareMode: payload.shareMode,
              isRemoteJoined: true,
              ownerName: payload.ownerName,
              messages: payload.messages,
              sideMessages: []
            }
            const threads = exists
              ? s.threads.map((t) => (t.id === localId ? synced : t))
              : [synced, ...s.threads]
            const nextRunning = payload.isRunning
              ? Array.from(new Set([...s.runningThreadIds, localId]))
              : s.runningThreadIds.filter((id) => id !== localId)
            return {
              threads,
              runningThreadIds: nextRunning,
              activeThreadId: resolved ? s.activeThreadId : localId,
              activeTopTabId: resolved ? s.activeTopTabId : 'tab-active-conv',
              queuedMessages: s.activeThreadId === localId ? payload.queuedMessages : s.queuedMessages
            }
          })

          persistThreadsLocally(get().threads)

          if (!resolved) {
            resolved = true
            get().selectThread(localId)
            resolvePromise({ ok: true })
          }
        },
        (err) => {
          clearTimeout(timeoutId)
          if (!resolved) {
            resolved = true
            unsub()
            activeShareUnsubs.delete(code)
            resolvePromise({ ok: false, error: friendlyShareError(err) })
          } else {
            set({ agentHudAction: `Shared room error: ${friendlyShareError(err)}` })
          }
        }
      )
      activeShareUnsubs.set(code, unsub)
    })
  },

  leaveSharedThread: (threadId) => {
    const thread = get().threads.find((t) => t.id === threadId)
    if (thread?.shareId) {
      const unsub = activeShareUnsubs.get(thread.shareId)
      if (unsub) {
        unsub()
        activeShareUnsubs.delete(thread.shareId)
      }
    }
    set((s) => {
      const remaining = s.threads.filter((t) => t.id !== threadId)
      const nextActive = s.activeThreadId === threadId ? remaining[0]?.id || null : s.activeThreadId
      return {
        threads: remaining,
        activeThreadId: nextActive,
        runningThreadIds: s.runningThreadIds.filter((id) => id !== threadId)
      }
    })
    persistThreadsLocally(get().threads)
  },

  stopActiveRun: (targetThreadId) => {
    const runId = get().activeRunId
    const affectedThreadIds = new Set<string>()
    window.Frictioneer?.agent.abort(runId ?? undefined).catch(() => {})
    notifyAgentEvent('Process stopped', 'Active agent run was stopped.', 'stopped')
    set((s) => {
      const remainingTasks = targetThreadId
        ? s.activeTasks.filter((tk) => tk.threadId !== targetThreadId)
        : []
      const remainingRunningThreads = Array.from(
        new Set(remainingTasks.map((tk) => tk.threadId).filter((x): x is string => Boolean(x)))
      )
      return {
        isSending: remainingTasks.length > 0,
        runningThreadIds: remainingRunningThreads,
        activeRunId: remainingTasks.length > 0 ? s.activeRunId : null,
        activeTasks: remainingTasks,
        agentHudAction: 'Stopped by user',
        threads: s.threads.map((t) => {
          if (targetThreadId && t.id !== targetThreadId) return t
          const hasPending = t.messages.some((m) => m.isPending) || t.sideMessages.some((m) => m.isPending)
          if (!hasPending) return t
          affectedThreadIds.add(t.id)
          return {
            ...t,
            updatedAtMs: Date.now(),
            messages: t.messages.map((m) =>
              m.isPending
                ? { ...m, isPending: false, liveStatus: undefined, content: m.content || 'Stopped by user.' }
                : m
            ),
            sideMessages: t.sideMessages.map((m) =>
              m.isPending
                ? { ...m, isPending: false, liveStatus: undefined, content: m.content || 'Stopped by user.' }
                : m
            )
          }
        })
      }
    })
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) {
      for (const tid of affectedThreadIds) {
        const t = get().threads.find((x) => x.id === tid)
        if (t) saveThreadToFirestore(uid, t).catch(() => {})
      }
    }
  },

  setMessageFeedback: (threadId, messageId, feedback, isSideThread = false) => {
    saveFeedbackEntryLocal(messageId, threadId, feedback)
    let promptText = ''
    let replySnippet = ''
    set((s) => ({
      threads: s.threads.map((t) => {
        if (t.id !== threadId) return t
        const list = isSideThread ? t.sideMessages : t.messages
        const idx = list.findIndex((m) => m.id === messageId)
        if (idx >= 0) {
          replySnippet = (list[idx].content || '').slice(0, 500)
          for (let j = idx - 1; j >= 0; j--) {
            if (list[j].role === 'user') {
              promptText = (list[j].content || '').slice(0, 500)
              break
            }
          }
        }
        const updateList = (arr: ChatMessage[]) =>
          arr.map((m) => (m.id === messageId ? { ...m, feedback } : m))
        return isSideThread
          ? { ...t, updatedAtMs: Date.now(), sideMessages: updateList(t.sideMessages) }
          : { ...t, updatedAtMs: Date.now(), messages: updateList(t.messages) }
      })
    }))
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) {
      const t = get().threads.find((x) => x.id === threadId)
      if (t) saveThreadToFirestore(uid, t).catch(() => {})
      saveMessageFeedbackToFirestore(uid, {
        messageId,
        threadId,
        feedback,
        prompt: promptText,
        responseSnippet: replySnippet,
        modelId: get().selectedModelId,
        updatedAtMs: Date.now()
      }).catch(() => {})
    }
  },

  forkFromMessage: (threadId, messageId, isSideThread = false) => {
    const t = get().threads.find((x) => x.id === threadId)
    if (!t) return
    const list = isSideThread ? t.sideMessages : t.messages
    const idx = list.findIndex((m) => m.id === messageId)
    const sliced = idx >= 0 ? list.slice(0, idx + 1) : [...list]
    const forkedId = `t-fork-${Date.now()}`
    const forkedTitle = `${t.title.replace(/\s*\(Fork\)$/, '')} (Fork)`
    const nowMs = Date.now()
    const forkedThread: ThreadItem = {
      ...t,
      id: forkedId,
      title: forkedTitle,
      updatedAgo: 'now',
      updatedAtMs: nowMs,
      pinned: false,
      shareId: undefined,
      isRemoteJoined: false,
      messages: sliced,
      sideMessages: []
    }
    const tabId = `tab-${forkedId}`
    set((s) => ({
      threads: [forkedThread, ...s.threads],
      activeThreadId: forkedId,
      activeTopTabId: tabId,
      activeSubTab: 'main',
      topTabs: [
        ...s.topTabs,
        { id: tabId, kind: 'conversation', title: forkedTitle, threadId: forkedId }
      ]
    }))
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) saveThreadToFirestore(uid, forkedThread).catch(() => {})
  },

  undoToMessage: (threadId, messageId, isSideThread = false) => {
    const t = get().threads.find((x) => x.id === threadId)
    if (!t) return
    const list = isSideThread ? t.sideMessages : t.messages
    const idx = list.findIndex((m) => m.id === messageId)
    if (idx < 0) return
    const targetMsg = list[idx]
    const nextList = list.slice(0, idx)
    const nowMs = Date.now()
    set((s) => ({
      threads: s.threads.map((th) => {
        if (th.id !== threadId) return th
        return isSideThread
          ? { ...th, sideMessages: nextList, updatedAgo: 'now', updatedAtMs: nowMs }
          : { ...th, messages: nextList, updatedAgo: 'now', updatedAtMs: nowMs }
      })
    }))
    persistThreadsLocally(get().threads)
    const uid = get().authUser?.uid
    if (uid) {
      const updated = get().threads.find((x) => x.id === threadId)
      if (updated) saveThreadToFirestore(uid, updated).catch(() => {})
    }
    if (targetMsg.role === 'user') {
      window.dispatchEvent(
        new CustomEvent('Frictioneer:restore-draft', {
          detail: {
            text: targetMsg.content || '',
            images: targetMsg.images || []
          }
        })
      )
    }
  }
}))
