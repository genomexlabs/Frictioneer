import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Search,
  Settings,
  Palette,
  Cpu,
  FolderOpen,
  Plug,
  Blocks,
  FileText,
  Sparkles,
  Keyboard,
  Bell,
  Laptop,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Archive,
  RotateCcw,
  Trash2,
  ExternalLink,
  ChevronDown,
  Check,
  Gift,
  ShieldCheck,
  BarChart3,
  Monitor,
  Sun,
  Moon,
  CreditCard
} from 'lucide-react'
import { useStudioStore, SettingsSection } from '../store/useStudioStore'
import { UsageSettingsPanel } from './UsageSettingsPanel'
import { BillingSettingsPanel } from './BillingSettingsPanel'
import {
  AppSettingsPrefs,
  applyAppearancePrefs,
  loadAppPrefs,
  notifyAgentEvent,
  saveAppPrefs
} from '../lib/notifications'
import { THEMES_CATALOG } from '../data/explore'
import { MODELS } from '../data/models'
import { AAA_ENGINEERING_RULES, AAA_CAPTAIN_SYSTEM_PROMPT } from '../data/aaaAgentSystem'
import { signOutUser } from '../lib/firebase'
import type { FrictioneerCredentialsDTO } from '../../../preload/index.d'

interface NavItem {
  id: SettingsSection
  label: string
  group: 'Workspace' | 'Agent'
  icon: React.ReactNode
}

const NAV_ITEMS: NavItem[] = [
  { id: 'general', label: 'General', group: 'Workspace', icon: <Settings className="w-3.5 h-3.5" /> },
  { id: 'appearance', label: 'Appearance', group: 'Workspace', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'usage', label: 'Usage', group: 'Workspace', icon: <BarChart3 className="w-3.5 h-3.5" /> },
  { id: 'billing', label: 'Billing', group: 'Workspace', icon: <CreditCard className="w-3.5 h-3.5" /> },
  { id: 'archived', label: 'Archived chats', group: 'Workspace', icon: <Archive className="w-3.5 h-3.5" /> },
  { id: 'notifications', label: 'Notifications', group: 'Workspace', icon: <Bell className="w-3.5 h-3.5" /> },
  { id: 'shortcuts', label: 'Shortcuts', group: 'Workspace', icon: <Keyboard className="w-3.5 h-3.5" /> },
  { id: 'models', label: 'Models', group: 'Workspace', icon: <Cpu className="w-3.5 h-3.5" /> },
  { id: 'projects', label: 'Projects & setup', group: 'Workspace', icon: <FolderOpen className="w-3.5 h-3.5" /> },
  { id: 'mcp', label: 'MCP & plugins', group: 'Workspace', icon: <Plug className="w-3.5 h-3.5" /> },
  { id: 'integrations', label: 'Integrations', group: 'Workspace', icon: <Blocks className="w-3.5 h-3.5" /> },
  { id: 'devices', label: 'Devices', group: 'Workspace', icon: <Laptop className="w-3.5 h-3.5" /> },
  { id: 'instructions', label: 'Instructions', group: 'Agent', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'skills', label: 'Skills', group: 'Agent', icon: <Sparkles className="w-3.5 h-3.5" /> }
]

interface ShortcutDef {
  id: string
  group: 'Navigation' | 'Automations'
  label: string
  bindings: string[]
}

const DEFAULT_SHORTCUTS: ShortcutDef[] = [
  { id: 'conv-picker', group: 'Navigation', label: 'Open Conversation Picker', bindings: ['Ctrl + K'] },
  { id: 'file-search', group: 'Navigation', label: 'Open File Search', bindings: ['Ctrl + P'] },
  { id: 'cmd-palette', group: 'Navigation', label: 'Open Command Palette', bindings: ['Ctrl + Shift + P'] },
  {
    id: 'new-convo',
    group: 'Navigation',
    label: 'New Conversation',
    bindings: ['Ctrl + N', 'Ctrl + Shift + O', 'Ctrl + Shift + L']
  },
  { id: 'close-tab', group: 'Navigation', label: 'Close Tab', bindings: ['Ctrl + W'] },
  { id: 'go-back', group: 'Navigation', label: 'Go Back', bindings: ['Ctrl + ['] },
  { id: 'go-forward', group: 'Navigation', label: 'Go Forward', bindings: ['Ctrl + ]'] },
  { id: 'new-tab', group: 'Automations', label: 'New Tab', bindings: ['Ctrl + T'] },
  { id: 'reopen-tab', group: 'Automations', label: 'Reopen Closed Tab', bindings: ['Ctrl + Shift + T'] },
  { id: 'prev-convo', group: 'Automations', label: 'Select Previous Conversation', bindings: ['Alt + ↑'] },
  { id: 'next-convo', group: 'Automations', label: 'Select Next Conversation', bindings: ['Alt + ↓'] }
]

const Toggle: React.FC<{ checked: boolean; onChange: () => void }> = ({ checked, onChange }) => (
  <button
    onClick={onChange}
    className={`w-[34px] h-[19px] rounded-full p-[2px] transition-colors flex items-center shrink-0 ${
      checked ? 'justify-end' : 'justify-start bg-[#2A2B30]'
    }`}
    style={checked ? { backgroundColor: 'var(--accent)' } : undefined}
  >
    <div className="w-[15px] h-[15px] rounded-full bg-white shadow-sm" />
  </button>
)

export const SettingsView: React.FC = () => {
  const {
    settingsSection,
    setSettingsSection,
    closeTopTab,
    activeTopTabId,
    activeTheme,
    setActiveTheme,
    selectedModelId,
    availableModels,
    setSelectedModel,
    heavyPhysicsMode,
    toggleHeavyPhysicsMode,
    autoPlaytestQA,
    toggleAutoPlaytestQA,
    plugins,
    togglePluginInstalled,
    skills,
    toggleSkillEnabled,
    unityConnected,
    setUnityConnected,
    setDefaultProjectsRoot,
    setBlenderBridgeEnabled,
    activeProject,
    appendTerminalLine,
    authUser,
    threads,
    selectThread,
    unarchiveThread,
    deleteThread
  } = useStudioStore()

  const [searchNav, setSearchNav] = useState('')
  const [defaultModelDropdownOpen, setDefaultModelDropdownOpen] = useState(false)
  const [defaultModelQuery, setDefaultModelQuery] = useState('')
  const [creds, setCreds] = useState<FrictioneerCredentialsDTO>({
    tinkerApiKey: '',
    tinkerBaseUrl: 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1',
    useTinkerKey: false,
    openRouterApiKey: '',
    useOpenRouterKey: false,
    nvidiaApiKey: '',
    useNvidiaKey: false,
    openAiApiKey: '',
    useOpenAiKey: false,
    overrideOpenAiBaseUrl: false,
    openAiBaseUrl: 'https://api.openai.com/v1',
    anthropicApiKey: '',
    useAnthropicKey: false,
    geminiApiKey: '',
    useGeminiKey: false,
    useAzureOpenAi: false,
    azureBaseUrl: '',
    azureDeploymentName: '',
    azureApiKey: '',
    useAwsBedrock: false,
    awsAccessKeyId: '',
    awsSecretAccessKey: '',
    awsRegion: 'us-east-1',
    awsTestModel: 'us.anthropic.claude-sonnet-4-20250514-v1:0',
    useCustomEndpoint: false,
    customEndpointName: 'Custom Provider',
    customEndpointUrl: '',
    customEndpointApiKey: '',
    customEndpointModel: '',
    tripoApiKey: '',
    meshyApiKey: '',
    elevenLabsApiKey: '',
    unityMcpUrl: 'http://127.0.0.1:8080',
    unityViewportStreamUrl: 'http://127.0.0.1:8090/frame.jpg',
    defaultProjectsRoot: 'C:\\Users\\Documents\\FrictioneerProjects',
    blenderBridgeEnabled: false
  })
  const [byokSaved, setByokSaved] = useState(false)
  const [probing, setProbing] = useState(false)
  const [probeMsg, setProbeMsg] = useState<string | null>(null)
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null)
  const [mcpJson, setMcpJson] = useState('')

  // General, Appearance & Notification persisted prefs
  const [appPrefs, setAppPrefs] = useState<AppSettingsPrefs>(() => loadAppPrefs())
  const updateAppPrefs = (patch: Partial<AppSettingsPrefs>) => {
    const next = saveAppPrefs(patch)
    setAppPrefs(next)
    applyAppearancePrefs(next)
  }
  const [shortcutSearch, setShortcutSearch] = useState('')
  const [shortcuts, setShortcuts] = useState<ShortcutDef[]>(() => {
    try {
      const saved = localStorage.getItem('frictioneer_shortcuts_v1')
      if (saved) return JSON.parse(saved) as ShortcutDef[]
    } catch {
      // ignore
    }
    return DEFAULT_SHORTCUTS
  })
  const saveShortcuts = (next: ShortcutDef[]) => {
    setShortcuts(next)
    try {
      localStorage.setItem('frictioneer_shortcuts_v1', JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  const [switchExistingTab, setSwitchExistingTab] = useState(true)
  const [startAtLogin, setStartAtLogin] = useState(false)
  const [zeroRetention, setZeroRetention] = useState(false)
  const [gpuCoacd, setGpuCoacd] = useState(true)
  const [customInstr, setCustomInstr] = useState(AAA_CAPTAIN_SYSTEM_PROMPT)

  useEffect(() => {
    window.Frictioneer?.creds
      .get()
      .then((res) => {
        setCreds(res.credentials)
        setDefaultProjectsRoot(res.credentials.defaultProjectsRoot)
      })
      .catch(() => {})
    window.Frictioneer?.mcp.getConfigJson().then(setMcpJson).catch(() => {})
  }, [setDefaultProjectsRoot])

  const handlePickRoot = async () => {
    const picked = await window.Frictioneer?.project.selectRootFolder()
    if (picked) {
      setCreds((c) => ({ ...c, defaultProjectsRoot: picked }))
      setDefaultProjectsRoot(picked)
    }
  }

  const handleProbe = async () => {
    setProbing(true)
    setProbeMsg(null)
    try {
      const res = await window.Frictioneer?.mcp.probeUnity(creds.unityMcpUrl)
      if (res?.reachable) {
        setUnityConnected(true)
        setProbeMsg(`Connected to Unity-MCP (${res.latencyMs}ms)`)
      } else {
        setUnityConnected(false)
        setProbeMsg('Unity Editor MCP not listening yet — click Install Unity Bridge')
      }
    } finally {
      setProbing(false)
    }
  }

  const handleInstallBridge = async () => {
    const target = activeProject?.path || `${creds.defaultProjectsRoot}\\FrictioneerGame_01`
    const res = await window.Frictioneer?.unity.installBridge(target)
    if (res) {
      const m = `Installed FrictioneerLiveViewportServer.cs into ${target}\\Assets\\FrictioneerBridge\\Editor`
      setBridgeMsg(m)
      appendTerminalLine('stdout', `[FrictioneerBridge] ${m}\n`)
    }
  }

  const saveCredsPatch = async (patch: Partial<FrictioneerCredentialsDTO>) => {
    const next = { ...creds, ...patch }
    setCreds(next)
    await window.Frictioneer?.creds.save(patch)
    setByokSaved(true)
    setTimeout(() => setByokSaved(false), 1800)
  }

  const filteredNav = NAV_ITEMS.filter(
    (item) => !searchNav.trim() || item.label.toLowerCase().includes(searchNav.trim().toLowerCase())
  )

  return (
    <div className="flex-1 h-full flex min-h-0 overflow-hidden" style={{ backgroundColor: 'var(--bg-chrome)' }}>
      {/* Dedicated Left Settings Sidebar (Exact match to all 13 screenshots) */}
      <aside
        className="w-[238px] shrink-0 h-full flex flex-col select-none px-2.5 pt-2 pb-3"
        style={{ backgroundColor: 'var(--bg-chrome)' }}
      >
        <button
          onClick={() => closeTopTab(activeTopTabId)}
          className="px-2 py-1.5 mb-2 rounded-[7px] flex items-center gap-2 text-[12.5px] font-medium text-[#C8C8D2] hover:text-white hover:bg-white/[0.05] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Settings</span>
        </button>

        {/* Search Settings Input */}
        <div className="h-[32px] px-2.5 mb-3 rounded-[7px] bg-[#151518] border border-white/[0.08] flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-[#646470]" />
          <input
            value={searchNav}
            onChange={(e) => setSearchNav(e.target.value)}
            placeholder="Search settings"
            className="flex-1 bg-transparent text-[12px] text-[#EDEDEF] placeholder:text-[#5E5E6A] outline-none"
          />
        </div>

        {/* Settings Nav Groups */}
        <div className="flex-1 overflow-y-auto space-y-4">
          {(['Workspace', 'Agent'] as const).map((grp) => {
            const items = filteredNav.filter((i) => i.group === grp)
            if (items.length === 0) return null
            return (
              <div key={grp} className="space-y-0.5">
                {grp === 'Agent' && (
                  <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-[#6C6C78]">
                    Agent
                  </div>
                )}
                {items.map((item) => {
                  const active = settingsSection === item.id
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSettingsSection(item.id)}
                      className={`w-full px-2.5 py-1.5 rounded-[7px] flex items-center gap-2.5 text-[12.5px] transition-colors ${
                        active
                          ? 'bg-[#1C1D21] text-white font-medium'
                          : 'text-[#9898A4] hover:text-[#EAEAEF] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className={active ? 'text-white' : 'text-[#787884]'}>{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </aside>

      {/* Main Inset Rounded Settings Canvas */}
      <main
        className="flex-1 min-w-0 h-full rounded-tl-[12px] border-t border-l overflow-y-auto px-10 py-10"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="max-w-[1000px] mx-auto space-y-10 pb-24 px-2">
          {/* 1. GENERAL (Application settings — NO remote access option) */}
          {settingsSection === 'general' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Application
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Manage Frictioneer desktop app settings.
                </p>
              </div>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">General</h2>
                <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Prevent sleep"
                    desc="Prevent the computer from sleeping while the app is running."
                    control={
                      <Toggle
                        checked={appPrefs.preventSleep}
                        onChange={() => updateAppPrefs({ preventSleep: !appPrefs.preventSleep })}
                      />
                    }
                  />
                  <SettingRow
                    title="Keep in menu bar"
                    desc="Keep the app accessible from the system tray and running in the background when all windows are closed."
                    control={
                      <Toggle
                        checked={appPrefs.keepInTray}
                        onChange={() => updateAppPrefs({ keepInTray: !appPrefs.keepInTray })}
                      />
                    }
                  />
                  <SettingRow
                    title="Heavy Physics Mode by default"
                    desc="Enforce PhysX 5 ArticulationBody, CoACD convex hulls, and Libre Fracture 2.0"
                    control={<Toggle checked={heavyPhysicsMode} onChange={toggleHeavyPhysicsMode} />}
                  />
                  <SettingRow
                    title="Auto-Playtest QA verification"
                    desc="Verify generated scripts with Roslyn AST and Play Mode telemetry"
                    control={<Toggle checked={autoPlaytestQA} onChange={toggleAutoPlaytestQA} />}
                  />
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Notifications</h2>
                <div className="border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Notification settings"
                    desc="Configure agent completion alerts, error sounds, and volume."
                    control={
                      <button
                        type="button"
                        onClick={() => setSettingsSection('notifications')}
                        className="h-[30px] px-3.5 rounded-full bg-[#1C1D22] hover:bg-[#262830] border border-white/[0.12] text-[12px] font-medium text-[#E8E8EE] transition-colors"
                      >
                        Open Notification Settings
                      </button>
                    }
                  />
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Desktop app</h2>
                <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Switch to existing tab"
                    desc="Focus the existing tab of a thread when you open it again"
                    control={
                      <Toggle
                        checked={switchExistingTab}
                        onChange={() => setSwitchExistingTab((v) => !v)}
                      />
                    }
                  />
                  <SettingRow
                    title="Open scripts externally in"
                    desc="External code editor for local Unity / Godot game projects"
                    control={
                      <select className="h-[30px] px-2.5 rounded-[7px] bg-[#1C1D22] border border-white/[0.09] text-[12px] text-[#E8E8EE] outline-none">
                        <option>VS Code</option>
                        <option>JetBrains Rider</option>
                        <option>Visual Studio 2022</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title="Start at login"
                    desc="Launch Frictioneer automatically when you sign in to Windows"
                    control={
                      <Toggle
                        checked={startAtLogin}
                        onChange={() => setStartAtLogin((v) => !v)}
                      />
                    }
                  />
                  <SettingRow
                    title={authUser ? `Signed in as ${authUser.displayName || authUser.email}` : 'Account session'}
                    desc={authUser?.email || 'Manage your Firebase authentication session'}
                    control={
                      <button
                        onClick={async () => {
                          await signOutUser()
                          localStorage.removeItem('Frictioneer_auth_user')
                          localStorage.removeItem('Frictioneer_onboarded')
                          window.dispatchEvent(new Event('Frictioneer:replay-onboarding'))
                        }}
                        className="h-[30px] px-3 rounded-[7px] bg-[#241618] hover:bg-[#321B1E] border border-[#EF4444]/30 text-[12px] text-[#F87171]"
                      >
                        Sign out
                      </button>
                    }
                  />
                </div>
              </section>
            </>
          )}

          {/* 2. APPEARANCE */}
          {settingsSection === 'appearance' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Appearance
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Configure the agent&apos;s visual theme and display preferences.
                </p>
              </div>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Chat</h2>
                <div className="border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Conversation steps"
                    desc="Choose how much detail is shown during a conversation."
                    control={
                      <div className="inline-flex p-0.5 rounded-full bg-[#101114] border border-white/[0.09]">
                        {(['default', 'verbose'] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateAppPrefs({ conversationSteps: opt })}
                            className={`h-[26px] px-3 rounded-full text-[12px] font-medium capitalize transition-colors ${
                              appPrefs.conversationSteps === opt
                                ? 'bg-[#262830] text-white'
                                : 'text-[#868894] hover:text-white'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    }
                  />
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Appearance</h2>
                <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Theme"
                    desc="Quickly switch between dark and light workspaces."
                    control={
                      <div className="inline-flex p-0.5 rounded-full bg-[#101114] border border-white/[0.09] gap-0.5">
                        <button
                          type="button"
                          onClick={() => setActiveTheme('midnight-graphite')}
                          title="Graphite"
                          className={`w-7 h-[26px] rounded-full flex items-center justify-center transition-colors ${
                            activeTheme === 'midnight-graphite' ? 'bg-[#262830] text-white' : 'text-[#868894] hover:text-white'
                          }`}
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTheme('amber-forge')}
                          title="Warm / Amber"
                          className={`w-7 h-[26px] rounded-full flex items-center justify-center transition-colors ${
                            activeTheme === 'amber-forge' ? 'bg-[#262830] text-white' : 'text-[#868894] hover:text-white'
                          }`}
                        >
                          <Sun className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTheme('obsidian-cobalt')}
                          title="Obsidian Dark"
                          className={`w-7 h-[26px] rounded-full flex items-center justify-center transition-colors ${
                            activeTheme === 'obsidian-cobalt' ? 'bg-[#262830] text-white' : 'text-[#868894] hover:text-white'
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    }
                  />
                  <SettingRow
                    title="Contrast"
                    desc="Increase border and text contrast for easier reading."
                    control={
                      <div className="inline-flex p-0.5 rounded-full bg-[#101114] border border-white/[0.09]">
                        {(['default', 'strong'] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateAppPrefs({ contrast: opt })}
                            className={`h-[26px] px-3 rounded-full text-[12px] font-medium capitalize transition-colors ${
                              appPrefs.contrast === opt
                                ? 'bg-[#262830] text-white'
                                : 'text-[#868894] hover:text-white'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    }
                  />
                  <SettingRow
                    title="Font"
                    desc="Primary UI typeface across conversations and panels."
                    control={
                      <select
                        value={appPrefs.fontFamily}
                        onChange={(e) => updateAppPrefs({ fontFamily: e.target.value })}
                        className="h-[30px] px-2.5 rounded-full bg-[#1C1D22] border border-white/[0.1] text-[12px] text-[#E8E8EE] outline-none"
                      >
                        <option value="Inter">Inter</option>
                        <option value="System UI">System UI</option>
                        <option value="Geist">Geist</option>
                        <option value="JetBrains Mono">JetBrains Mono</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title="Font size"
                    desc="Base interface text size."
                    control={
                      <select
                        value={appPrefs.fontSize}
                        onChange={(e) => updateAppPrefs({ fontSize: Number(e.target.value) })}
                        className="h-[30px] px-2.5 rounded-full bg-[#1C1D22] border border-white/[0.1] text-[12px] text-[#E8E8EE] outline-none"
                      >
                        {[12, 13, 14, 15, 16].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}px
                          </option>
                        ))}
                      </select>
                    }
                  />
                  <SettingRow
                    title="Seasonal touches"
                    desc="Subtle holiday accents through Jan 1."
                    control={
                      <Toggle
                        checked={appPrefs.seasonalTouches}
                        onChange={() => updateAppPrefs({ seasonalTouches: !appPrefs.seasonalTouches })}
                      />
                    }
                  />
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Dark Theme</h2>
                <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Background"
                    desc="Primary canvas hex color"
                    control={
                      <label className="h-[30px] px-2.5 rounded-full bg-[#101114] border border-white/[0.1] inline-flex items-center gap-2 font-mono text-[12px] text-[#E4E6EE] cursor-pointer">
                        <input
                          type="color"
                          value={appPrefs.customBg}
                          onChange={(e) => {
                            updateAppPrefs({ customBg: e.target.value })
                            document.documentElement.style.setProperty('--bg-canvas', e.target.value)
                          }}
                          className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
                        />
                        <span>{appPrefs.customBg.toUpperCase()}</span>
                      </label>
                    }
                  />
                  <SettingRow
                    title="Foreground"
                    desc="Primary text hex color"
                    control={
                      <label className="h-[30px] px-2.5 rounded-full bg-[#101114] border border-white/[0.1] inline-flex items-center gap-2 font-mono text-[12px] text-[#E4E6EE] cursor-pointer">
                        <input
                          type="color"
                          value={appPrefs.customFg}
                          onChange={(e) => {
                            updateAppPrefs({ customFg: e.target.value })
                            document.documentElement.style.setProperty('--text-primary', e.target.value)
                          }}
                          className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
                        />
                        <span>{appPrefs.customFg.toUpperCase()}</span>
                      </label>
                    }
                  />
                  <SettingRow
                    title="Accent"
                    desc="Active controls & highlights hex color"
                    control={
                      <label className="h-[30px] px-2.5 rounded-full bg-[#101114] border border-white/[0.1] inline-flex items-center gap-2 font-mono text-[12px] text-[#E4E6EE] cursor-pointer">
                        <input
                          type="color"
                          value={appPrefs.customAccent}
                          onChange={(e) => {
                            updateAppPrefs({ customAccent: e.target.value })
                            document.documentElement.style.setProperty('--accent', e.target.value)
                          }}
                          className="w-4 h-4 rounded bg-transparent border-0 cursor-pointer"
                        />
                        <span>{appPrefs.customAccent.toUpperCase()}</span>
                      </label>
                    }
                  />
                </div>
                <div className="py-2">
                  <div className="grid grid-cols-3 gap-3">
                    {THEMES_CATALOG.map((theme) => {
                      const active = activeTheme === theme.id
                      return (
                        <button
                          key={theme.id}
                          onClick={() => setActiveTheme(theme.id)}
                          className={`p-2 rounded-[9px] border text-center transition-all ${
                            active
                              ? 'border-[var(--accent)] bg-white/[0.04]'
                              : 'border-white/[0.07] hover:border-white/[0.16]'
                          }`}
                        >
                          <div
                            className="h-[58px] rounded-[6px] border border-white/[0.08] mb-2 p-1.5 flex gap-1.5 overflow-hidden"
                            style={{ backgroundColor: theme.chromeColor }}
                          >
                            <div className="w-4 rounded-sm bg-white/[0.06]" />
                            <div
                              className="flex-1 rounded-sm p-1.5 flex flex-col justify-between"
                              style={{ backgroundColor: theme.canvasColor }}
                            >
                              <div className="w-10 h-1 rounded bg-white/[0.18]" />
                              <div className="flex justify-end">
                                <span
                                  className="w-3 h-2 rounded-[2px]"
                                  style={{ backgroundColor: theme.accentColor }}
                                />
                              </div>
                            </div>
                          </div>
                          <span className="text-[11.5px] font-medium text-[#E4E4EC]">
                            {theme.name}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* 3. ARCHIVED CHATS */}
          {settingsSection === 'usage' && <UsageSettingsPanel />}
          {settingsSection === 'billing' && <BillingSettingsPanel />}

          {settingsSection === 'archived' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Archived chats
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  View, restore, or permanently delete archived conversation threads.
                </p>
              </div>

              {(() => {
                const archived = threads.filter((t) => t.archived)
                if (archived.length === 0) {
                  return (
                    <div className="py-20 flex flex-col items-center justify-center text-center select-none">
                      <Archive className="w-11 h-11 text-[#52525E] stroke-[1.4] mb-3" />
                      <div className="text-[14px] font-medium text-[#8E8E9A]">
                        No archived chats
                      </div>
                    </div>
                  )
                }

                return (
                  <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                    {archived.map((t) => (
                      <div
                        key={t.id}
                        className="py-4 flex items-center justify-between gap-8"
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#EFEFF4] truncate">
                            {t.title}
                          </div>
                          <div className="text-[11.5px] text-[#7A7A88] mt-0.5 flex items-center gap-2 font-mono">
                            <span>{t.projectTag}</span>
                            <span>·</span>
                            <span>{t.messages.length} messages</span>
                            <span>·</span>
                            <span>{t.updatedAgo}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              unarchiveThread(t.id)
                              selectThread(t.id)
                            }}
                            className="h-[30px] px-2.5 rounded-[7px] bg-[#202127] hover:bg-[#2A2B33] text-[12px] text-[#E6E6EE] border border-white/[0.08] inline-flex items-center gap-1.5 transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            onClick={() => unarchiveThread(t.id)}
                            className="h-[30px] px-2.5 rounded-[7px] bg-[#191A1F] hover:bg-[#24252D] text-[12px] text-[#B8B8C4] hover:text-white border border-white/[0.08] inline-flex items-center gap-1.5 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            onClick={() => deleteThread(t.id)}
                            title="Delete permanently"
                            className="h-[30px] w-[30px] rounded-[7px] bg-[#191A1F] hover:bg-[#EF4444]/15 text-[#8A8A96] hover:text-[#EF4444] border border-white/[0.08] inline-flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </>
          )}

          {/* 4. MODELS & BYOK */}
          {settingsSection === 'models' && (
            <>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                    Models &amp; BYOK
                  </h1>
                  <p className="text-[12.5px] text-[#848492] mt-1">
                    Use free Frictioneer models or plug in your own API keys and custom endpoints.
                  </p>
                  <div className="inline-flex items-center gap-1.5 mt-2 text-[11.5px] text-[#5EEAD4]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>All keys are encrypted locally on your device (OS Vault) and never leave the app.</span>
                  </div>
                </div>
                <button
                  onClick={() => saveCredsPatch(creds)}
                  className="h-[32px] px-4 rounded-[8px] bg-white hover:bg-[#E8E8EE] text-[#0A0A0B] text-[12px] font-semibold shrink-0 transition-colors"
                >
                  {byokSaved ? 'Saved' : 'Save keys'}
                </button>
              </div>

              {/* Boxless Flat Routing Controls */}
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                <div className="py-3.5 flex items-center justify-between gap-4 relative">
                  <div>
                    <div className="text-[13px] font-medium text-[#EFEFF4]">Default active model</div>
                    <div className="text-[11.5px] text-[#7A7A88]">
                      Model selected when you start a new thread (remembered across restarts)
                    </div>
                  </div>
                  {(() => {
                    const list = availableModels.length > 0 ? availableModels : MODELS
                    const current = list.find((m) => m.id === selectedModelId) ?? list[0]
                    const q = defaultModelQuery.trim().toLowerCase()
                    const visible = q
                      ? list.filter(
                          (m) =>
                            m.name.toLowerCase().includes(q) ||
                            m.provider.toLowerCase().includes(q) ||
                            m.apiModelId.toLowerCase().includes(q)
                        )
                      : list
                    return (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setDefaultModelDropdownOpen((v) => !v)}
                          className="h-[34px] min-w-[260px] max-w-[300px] px-3 rounded-[8px] bg-[#16171C] hover:bg-[#1D1F26] border border-white/[0.1] shadow-sm flex items-center justify-between gap-2 text-[12.5px] text-[#ECECF2] transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={current.iconUrl}
                              alt={current.provider}
                              className="w-4 h-4 object-contain shrink-0"
                            />
                            <span className="truncate font-medium">{current.name}</span>
                            {(current.badgeType === 'free' || current.badge === 'Free') && (
                              <span className="px-1.5 py-[1px] rounded-[4px] text-[10px] font-medium bg-[#143322] text-[#4ADE80] border border-[#22C55E]/25 flex items-center gap-1 shrink-0">
                                <Gift className="w-2.5 h-2.5" />
                                Free
                              </span>
                            )}
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#7C7C88] shrink-0 transition-transform ${
                              defaultModelDropdownOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {defaultModelDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-30"
                              onClick={() => setDefaultModelDropdownOpen(false)}
                            />
                            <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-[320px] max-h-[320px] rounded-[11px] bg-[#15161B] border border-white/[0.12] shadow-[0_18px_48px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden">
                              <div className="h-[36px] px-3 flex items-center gap-2 border-b border-white/[0.07] shrink-0">
                                <Search className="w-3.5 h-3.5 text-[#6D6D7A]" />
                                <input
                                  autoFocus
                                  value={defaultModelQuery}
                                  onChange={(e) => setDefaultModelQuery(e.target.value)}
                                  placeholder="Filter default model..."
                                  className="flex-1 bg-transparent text-[12px] text-[#EDEDEF] placeholder:text-[#646470] outline-none"
                                />
                              </div>
                              <div className="flex-1 overflow-y-auto py-1">
                                {visible.map((m) => {
                                  const active = m.id === current.id
                                  const isFree = m.badgeType === 'free' || m.badge === 'Free'
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedModel(m.id)
                                        setDefaultModelDropdownOpen(false)
                                      }}
                                      className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
                                        active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <img
                                          src={m.iconUrl}
                                          alt={m.provider}
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                        <span className="text-[12px] font-medium text-[#ECECF0] truncate">
                                          {m.name}
                                        </span>
                                        {isFree && (
                                          <span className="px-1.5 py-[1px] rounded-[4px] text-[10px] font-medium bg-[#143322] text-[#4ADE80] border border-[#22C55E]/25 flex items-center gap-1 shrink-0">
                                            <Gift className="w-2.5 h-2.5" />
                                            Free
                                          </span>
                                        )}
                                      </div>
                                      {active ? (
                                        <Check className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                                      ) : (
                                        m.pricing &&
                                        !isFree && (
                                          <span className="text-[10.5px] font-mono text-[#767684] shrink-0">
                                            {m.pricing}
                                          </span>
                                        )
                                      )}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )
                  })()}
                </div>

                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-[#EFEFF4]">Require zero data retention</div>
                    <div className="text-[11.5px] text-[#7A7A88]">
                      Prefer providers that do not retain prompts or game code
                    </div>
                  </div>
                  <Toggle checked={zeroRetention} onChange={() => setZeroRetention((v) => !v)} />
                </div>

                {/* OpenRouter API Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">OpenRouter API Key</div>
                    <div className="text-[12px] text-[#848492]">
                      Put in your OpenRouter key to unlock unlimited daily requests and paid/free models.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.openRouterApiKey}
                    placeholder="sk-or-v1-…"
                    onChange={(v) => setCreds({ ...creds, openRouterApiKey: v })}
                  />
                  <ByokToggleRow
                    label="Use OpenRouter API Key"
                    sub={creds.openRouterApiKey ? 'Key entered' : 'Optional'}
                    checked={Boolean(creds.useOpenRouterKey)}
                    onChange={() => saveCredsPatch({ useOpenRouterKey: !creds.useOpenRouterKey, openRouterApiKey: creds.openRouterApiKey })}
                  />
                </div>

                {/* OpenAI API Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">OpenAI API Key</div>
                    <div className="text-[12px] text-[#848492]">
                      Put in your OpenAI key to use OpenAI models at cost.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.openAiApiKey}
                    placeholder="sk-…"
                    onChange={(v) => setCreds({ ...creds, openAiApiKey: v })}
                  />
                  <ByokToggleRow
                    label="Use OpenAI API Key"
                    sub={creds.openAiApiKey ? 'Secret saved locally' : 'Enter key above'}
                    checked={Boolean(creds.useOpenAiKey)}
                    onChange={() => saveCredsPatch({ useOpenAiKey: !creds.useOpenAiKey, openAiApiKey: creds.openAiApiKey })}
                  />
                  <ByokToggleRow
                    label="Override OpenAI Base URL"
                    sub="Change the base URL for OpenAI API requests"
                    checked={Boolean(creds.overrideOpenAiBaseUrl)}
                    onChange={() => saveCredsPatch({ overrideOpenAiBaseUrl: !creds.overrideOpenAiBaseUrl })}
                  />
                  {creds.overrideOpenAiBaseUrl && (
                    <ByokFieldRow
                      label="Base URL"
                      value={creds.openAiBaseUrl || ''}
                      placeholder="https://api.openai.com/v1"
                      onChange={(v) => setCreds({ ...creds, openAiBaseUrl: v })}
                    />
                  )}
                </div>

                {/* Anthropic API Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">Anthropic API Key</div>
                    <div className="text-[12px] text-[#848492]">
                      Use your Anthropic key for Claude models at cost.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.anthropicApiKey}
                    placeholder="sk-ant-…"
                    onChange={(v) => setCreds({ ...creds, anthropicApiKey: v })}
                  />
                  <ByokToggleRow
                    label="Use Anthropic API Key"
                    checked={Boolean(creds.useAnthropicKey)}
                    onChange={() => saveCredsPatch({ useAnthropicKey: !creds.useAnthropicKey, anthropicApiKey: creds.anthropicApiKey })}
                  />
                </div>

                {/* Google AI Studio API Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">Google API Key</div>
                    <div className="text-[12px] text-[#848492]">
                      Put in your Google AI Studio key to use Gemini models directly.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.geminiApiKey}
                    placeholder="AIza…"
                    onChange={(v) => setCreds({ ...creds, geminiApiKey: v })}
                  />
                  <ByokToggleRow
                    label="Use Google API Key"
                    checked={Boolean(creds.useGeminiKey)}
                    onChange={() => saveCredsPatch({ useGeminiKey: !creds.useGeminiKey, geminiApiKey: creds.geminiApiKey })}
                  />
                </div>

                {/* NVIDIA NIM API Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">NVIDIA NIM API Key</div>
                    <div className="text-[12px] text-[#848492]">
                      Override or add your build.nvidia.com NIM key for Nemotron, Qwen 4, and Kimi.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.nvidiaApiKey || ''}
                    placeholder="nvapi-…"
                    onChange={(v) => setCreds({ ...creds, nvidiaApiKey: v })}
                  />
                  <ByokToggleRow
                    label="Use Custom NVIDIA Key"
                    checked={Boolean(creds.useNvidiaKey)}
                    onChange={() => saveCredsPatch({ useNvidiaKey: !creds.useNvidiaKey, nvidiaApiKey: creds.nvidiaApiKey })}
                  />
                </div>

                {/* Thinking Machines Lab (Tinker) */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">Thinking Machines Lab (Tinker)</div>
                    <div className="text-[12px] text-[#848492]">
                      Direct Tinker API routing for Inkling-2-Small / Medium / Large.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.tinkerApiKey}
                    placeholder="tml-…"
                    onChange={(v) => setCreds({ ...creds, tinkerApiKey: v })}
                  />
                  <ByokFieldRow
                    label="Base URL"
                    value={creds.tinkerBaseUrl}
                    placeholder="https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1"
                    onChange={(v) => setCreds({ ...creds, tinkerBaseUrl: v })}
                  />
                  <ByokToggleRow
                    label="Use Tinker API Key"
                    checked={Boolean(creds.useTinkerKey)}
                    onChange={() => saveCredsPatch({ useTinkerKey: !creds.useTinkerKey, tinkerApiKey: creds.tinkerApiKey, tinkerBaseUrl: creds.tinkerBaseUrl })}
                  />
                </div>

                {/* Azure OpenAI */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">Azure OpenAI</div>
                    <div className="text-[12px] text-[#848492]">
                      Configure Azure OpenAI to use deployments through your Azure account.
                    </div>
                  </div>
                  <ByokToggleRow
                    label="Use Azure OpenAI"
                    checked={Boolean(creds.useAzureOpenAi)}
                    onChange={() => saveCredsPatch({ useAzureOpenAi: !creds.useAzureOpenAi })}
                  />
                  <ByokFieldRow
                    label="Base URL"
                    value={creds.azureBaseUrl || ''}
                    placeholder="https://your-resource.openai.azure.com"
                    onChange={(v) => setCreds({ ...creds, azureBaseUrl: v })}
                  />
                  <ByokFieldRow
                    label="Deployment Name"
                    value={creds.azureDeploymentName || ''}
                    placeholder="gpt-5-deployment"
                    onChange={(v) => setCreds({ ...creds, azureDeploymentName: v })}
                  />
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.azureApiKey || ''}
                    placeholder="Azure API key"
                    onChange={(v) => setCreds({ ...creds, azureApiKey: v })}
                  />
                </div>

                {/* AWS Bedrock */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">AWS Bedrock</div>
                    <div className="text-[12px] text-[#848492]">
                      Configure AWS Bedrock credentials for enterprise model access.
                    </div>
                  </div>
                  <ByokToggleRow
                    label="Use AWS Bedrock"
                    checked={Boolean(creds.useAwsBedrock)}
                    onChange={() => saveCredsPatch({ useAwsBedrock: !creds.useAwsBedrock })}
                  />
                  <ByokFieldRow
                    label="Access Key ID"
                    value={creds.awsAccessKeyId || ''}
                    placeholder="AWS Access Key ID"
                    onChange={(v) => setCreds({ ...creds, awsAccessKeyId: v })}
                  />
                  <ByokFieldRow
                    label="Secret Access Key"
                    type="password"
                    value={creds.awsSecretAccessKey || ''}
                    placeholder="AWS Secret Access Key"
                    onChange={(v) => setCreds({ ...creds, awsSecretAccessKey: v })}
                  />
                  <ByokFieldRow
                    label="Region"
                    value={creds.awsRegion || ''}
                    placeholder="us-east-1"
                    onChange={(v) => setCreds({ ...creds, awsRegion: v })}
                  />
                  <ByokFieldRow
                    label="Test Model"
                    value={creds.awsTestModel || ''}
                    placeholder="us.anthropic.claude-sonnet-4-20250514-v1:0"
                    onChange={(v) => setCreds({ ...creds, awsTestModel: v })}
                  />
                </div>

                {/* Any Custom OpenAI-Compatible Endpoint */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">
                      Custom OpenAI-Compatible Endpoint
                    </div>
                    <div className="text-[12px] text-[#848492]">
                      Connect any endpoint + key + model ID (Groq, Together, Fireworks, DeepSeek, vLLM, LM Studio, or private proxy).
                    </div>
                  </div>
                  <ByokToggleRow
                    label="Use Custom Endpoint"
                    checked={Boolean(creds.useCustomEndpoint)}
                    onChange={() => saveCredsPatch({ useCustomEndpoint: !creds.useCustomEndpoint })}
                  />
                  <ByokFieldRow
                    label="Provider Name"
                    value={creds.customEndpointName || ''}
                    placeholder="e.g. Groq / Custom Server"
                    onChange={(v) => setCreds({ ...creds, customEndpointName: v })}
                  />
                  <ByokFieldRow
                    label="Endpoint Base URL"
                    value={creds.customEndpointUrl || ''}
                    placeholder="https://api.groq.com/openai/v1"
                    onChange={(v) => setCreds({ ...creds, customEndpointUrl: v })}
                  />
                  <ByokFieldRow
                    label="API Key"
                    type="password"
                    value={creds.customEndpointApiKey || ''}
                    placeholder="Enter API key"
                    onChange={(v) => setCreds({ ...creds, customEndpointApiKey: v })}
                  />
                  <ByokFieldRow
                    label="Model ID"
                    value={creds.customEndpointModel || ''}
                    placeholder="e.g. llama-3.3-70b-versatile"
                    onChange={(v) => setCreds({ ...creds, customEndpointModel: v })}
                  />
                </div>

                {/* Meshy Remote MCP Key */}
                <div className="py-5 space-y-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#F4F4F7]">Meshy.ai Remote MCP</div>
                    <div className="text-[12px] text-[#848492]">
                      Optional API key for Text-to-3D, Image-to-3D &amp; rigging via mcp.meshy.ai.
                    </div>
                  </div>
                  <ByokFieldRow
                    label="Meshy API Key"
                    type="password"
                    value={creds.meshyApiKey}
                    placeholder="msy_…"
                    onChange={(v) => setCreds({ ...creds, meshyApiKey: v })}
                  />
                </div>
              </div>
            </>
          )}

          {/* 5. PROJECTS & SETUP */}
          {settingsSection === 'projects' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Projects & setup
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Default workspace root and Unity 6 Real-Time Viewport Bridge installer.
                </p>
              </div>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                <div className="p-4 space-y-2.5">
                  <div className="text-[13px] font-medium text-[#EFEFF4]">
                    Default Root Folder for New Game Projects
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={creds.defaultProjectsRoot}
                      onChange={(e) => setCreds({ ...creds, defaultProjectsRoot: e.target.value })}
                      className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#101013] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] outline-none"
                    />
                    <button
                      onClick={handlePickRoot}
                      className="h-[34px] px-3 rounded-[8px] bg-[#202127] hover:bg-[#2A2B33] text-[12px] text-white border border-white/[0.08]"
                    >
                      Browse
                    </button>
                    <button
                      onClick={() => window.Frictioneer?.project.openInExplorer(creds.defaultProjectsRoot)}
                      className="h-[34px] px-3 rounded-[8px] bg-[#191A1F] hover:bg-[#22232B] text-[12px] text-[#D0D0DA] border border-white/[0.08]"
                    >
                      Open
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-2.5">
                  <div className="text-[13px] font-medium text-[#EFEFF4]">
                    Unity 6 MCP & Live Viewport Stream (:8080 / :8090)
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={creds.unityMcpUrl}
                      onChange={(e) => setCreds({ ...creds, unityMcpUrl: e.target.value })}
                      className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#101013] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] outline-none"
                    />
                    <button
                      onClick={handleProbe}
                      disabled={probing}
                      className="h-[34px] px-3 rounded-[8px] bg-[#202127] hover:bg-[#2A2B33] text-[12px] text-white border border-white/[0.08] flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
                      <span>Test MCP</span>
                    </button>
                    <button
                      onClick={handleInstallBridge}
                      className="h-[34px] px-3 rounded-[8px] text-[12px] font-medium text-white flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install Bridge</span>
                    </button>
                  </div>
                  {probeMsg && (
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#9A9AA8]">
                      {unityConnected ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-[#F59E0B]" />
                      )}
                      <span>{probeMsg}</span>
                    </div>
                  )}
                  {bridgeMsg && <div className="text-[11px] font-mono text-[#4ADE80]">{bridgeMsg}</div>}
                </div>
              </div>
            </>
          )}

          {/* 6. MCP & PLUGINS */}
          {settingsSection === 'mcp' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  MCP & plugins
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Manage active game-engine MCP bridges, heavy physics packs, and optional Blender Pro bridge.
                </p>
              </div>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {plugins.slice(0, 10).map((p) => (
                  <SettingRow
                    key={p.id}
                    title={p.name}
                    desc={p.description}
                    control={<Toggle checked={p.installed} onChange={() => togglePluginInstalled(p.id)} />}
                  />
                ))}
              </div>

              {mcpJson && (
                <div className="rounded-[10px] bg-[#0E0E11] border border-white/[0.07] p-4">
                  <div className="text-[11px] font-mono text-[#767684] mb-2">mcp.json</div>
                  <pre className="font-mono text-[11.5px] text-[#B4C0D4] overflow-x-auto">
                    {mcpJson}
                  </pre>
                </div>
              )}
            </>
          )}

          {/* 7. INTEGRATIONS */}
          {settingsSection === 'integrations' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Integrations
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Connected asset libraries, repositories, and release pipelines.
                </p>
              </div>
              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {[
                  { name: 'Poly Haven 4K CC0 API', desc: 'Free 3D models, PBR materials & HDRIs (Zero key required)', status: 'Connected' },
                  { name: 'GitHub + Git LFS', desc: 'Unity repositories, pull requests, and binary asset tracking', status: 'Ready' },
                  { name: 'Linear Game Tracker', desc: 'Turn bug tickets into Play Mode QA threads', status: 'Not connected' },
                  { name: 'Sentry Unity Telemetry', desc: 'Inspect runtime C# exceptions and physics solver spikes', status: 'Not connected' },
                  { name: 'Steamworks Depot', desc: 'Automate playtest branch uploads via SteamCMD', status: 'Not connected' }
                ].map((item) => (
                  <SettingRow
                    key={item.name}
                    title={item.name}
                    desc={item.desc}
                    control={
                      <span
                        className={`text-[11px] px-2.5 py-1 rounded-[6px] border ${
                          item.status === 'Connected'
                            ? 'bg-[#143322] text-[#4ADE80] border-[#22C55E]/25'
                            : 'bg-[#1E1F25] text-[#9A9AA8] border-white/[0.08]'
                        }`}
                      >
                        {item.status}
                      </span>
                    }
                  />
                ))}
              </div>
            </>
          )}

          {/* 8. INSTRUCTIONS (AAA CHARTER) */}
          {settingsSection === 'instructions' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Agent Instructions
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Global AAA game engineering laws automatically injected into every Captain.
                </p>
              </div>

              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {AAA_ENGINEERING_RULES.map((r) => (
                  <SettingRow
                    key={r.id}
                    title={`${r.code} · ${r.title}`}
                    desc={r.aaaStandard}
                    control={
                      <span className="text-[10.5px] font-mono text-[#4ADE80]">Enforced</span>
                    }
                  />
                ))}
              </div>

              <textarea
                rows={9}
                value={customInstr}
                onChange={(e) => setCustomInstr(e.target.value)}
                className="w-full p-3.5 rounded-[10px] bg-[#101013] border border-white/[0.08] font-mono text-[11.5px] text-[#D4DCE8] leading-relaxed outline-none"
              />
            </>
          )}

          {/* 9. SKILLS */}
          {settingsSection === 'skills' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Skills
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Enable or disable specialized Unity physics, collider, and QA workflows.
                </p>
              </div>
              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                {skills.map((sk) => (
                  <SettingRow
                    key={sk.id}
                    title={sk.name}
                    desc={sk.description}
                    control={<Toggle checked={sk.enabled} onChange={() => toggleSkillEnabled(sk.id)} />}
                  />
                ))}
              </div>
            </>
          )}

          {/* 10. SHORTCUTS */}
          {settingsSection === 'shortcuts' && (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                    Shortcuts
                  </h1>
                  <p className="text-[12.5px] text-[#848492] mt-1">
                    Keyboard shortcuts for quick navigation and control.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => saveShortcuts(DEFAULT_SHORTCUTS)}
                  className="h-[28px] px-3 rounded-[7px] bg-[#1C1D22] hover:bg-[#262830] border border-white/[0.1] text-[11.5px] text-[#D0D2DA] flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset defaults</span>
                </button>
              </div>

              <div className="h-[36px] px-3 border-b border-white/[0.1] flex items-center gap-2.5">
                <Search className="w-3.5 h-3.5 text-[#787A86] shrink-0" />
                <input
                  value={shortcutSearch}
                  onChange={(e) => setShortcutSearch(e.target.value)}
                  placeholder="Search shortcuts..."
                  className="flex-1 bg-transparent text-[12.5px] text-[#F0F1F5] placeholder:text-[#666875] outline-none"
                />
              </div>

              {(['Navigation', 'Automations'] as const).map((grp) => {
                const q = shortcutSearch.trim().toLowerCase()
                const rows = shortcuts.filter(
                  (s) =>
                    s.group === grp &&
                    (!q ||
                      s.label.toLowerCase().includes(q) ||
                      s.bindings.some((b) => b.toLowerCase().includes(q)))
                )
                if (rows.length === 0) return null
                return (
                  <section key={grp} className="space-y-2">
                    <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">{grp}</h2>
                    <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                      {rows.map((sc) => (
                        <div
                          key={sc.id}
                          className="py-3.5 flex items-center justify-between gap-8"
                        >
                          <span className="text-[13px] font-medium text-[#ECECF0]">{sc.label}</span>
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            {sc.bindings.length === 0 ? (
                              <span className="text-[11px] text-[#666874]">Unbound</span>
                            ) : (
                              sc.bindings.map((binding) => (
                                <div key={binding} className="flex items-center gap-2">
                                  <kbd className="h-[24px] px-2.5 rounded-full bg-[#191A1F] border border-white/[0.1] font-mono text-[11px] text-[#D8D8E2] inline-flex items-center">
                                    {binding}
                                  </kbd>
                                  <button
                                    type="button"
                                    title={`Remove ${binding}`}
                                    onClick={() =>
                                      saveShortcuts(
                                        shortcuts.map((item) =>
                                          item.id === sc.id
                                            ? {
                                                ...item,
                                                bindings: item.bindings.filter((b) => b !== binding)
                                              }
                                            : item
                                        )
                                      )
                                    }
                                    className="w-6 h-6 rounded flex items-center justify-center text-[#6A6C78] hover:text-[#F87171] hover:bg-white/[0.05] transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )
              })}
            </>
          )}

          {/* 11. NOTIFICATIONS */}
          {settingsSection === 'notifications' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Notifications
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Get alerted when the agent finishes work, needs your input, or stops unexpectedly.
                </p>
              </div>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">General</h2>
                <div className="border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Enable notifications for agent"
                    desc="Show system notifications when your action is needed, the agent finishes, or a process stops."
                    control={
                      <Toggle
                        checked={appPrefs.notificationsEnabled}
                        onChange={() =>
                          updateAppPrefs({ notificationsEnabled: !appPrefs.notificationsEnabled })
                        }
                      />
                    }
                  />
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Sound</h2>
                <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                  <SettingRow
                    title="Enable sounds for agent"
                    desc="Play a sound when your action is needed, the agent finishes, or a process stops."
                    control={
                      <Toggle
                        checked={appPrefs.soundsEnabled}
                        onChange={() => updateAppPrefs({ soundsEnabled: !appPrefs.soundsEnabled })}
                      />
                    }
                  />
                  <div className="py-4 flex items-center justify-between gap-8">
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#ECECF0]">Volume</div>
                      <div className="text-[11.5px] text-[#7E7E8C] mt-0.5">
                        Set the volume of agent sounds.
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 w-[230px]">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={appPrefs.soundVolume}
                        onChange={(e) => updateAppPrefs({ soundVolume: Number(e.target.value) })}
                        className="flex-1 h-1.5 rounded-full accent-[#2F71E3] cursor-pointer"
                      />
                      <span className="text-[12px] font-mono text-[#E8E8EE] w-9 text-right tabular-nums">
                        {appPrefs.soundVolume}%
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    notifyAgentEvent(
                      'Frictioneer Agent Ready',
                      'Notifications and sounds are working properly.',
                      'done'
                    )
                  }
                  className="h-[30px] px-3.5 rounded-[8px] bg-[#1C1D22] hover:bg-[#262830] border border-white/[0.1] text-[12px] font-medium text-[#E8E8EE] transition-colors"
                >
                  Test notification & sound
                </button>
              </div>
            </>
          )}

          {/* 12. DEVICES */}
          {settingsSection === 'devices' && (
            <>
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                Devices
              </h1>
              <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
                <SettingRow
                  title="Local Windows Workstation"
                  desc="Connected, this PC · Running Electron + Native Node Workers"
                  control={
                    <span className="text-[11px] font-mono text-[#4ADE80]">● Online</span>
                  }
                />
                <SettingRow
                  title="Local GPU Acceleration (CoACD & WebRTC NVENC)"
                  desc="Use local GPU for convex hull decomposition and 60fps Unity viewport decoding"
                  control={<Toggle checked={gpuCoacd} onChange={() => setGpuCoacd((v) => !v)} />}
                />
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

const SettingRow: React.FC<{
  title: string
  desc: string
  control: React.ReactNode
}> = ({ title, desc, control }) => (
  <div className="py-4 flex items-center justify-between gap-8">
    <div className="min-w-0">
      <div className="text-[13px] font-medium text-[#ECECF0]">{title}</div>
      <div className="text-[11.5px] text-[#7E7E8C] mt-0.5">{desc}</div>
    </div>
    <div className="shrink-0">{control}</div>
  </div>
)

const ByokFieldRow: React.FC<{
  label: string
  value: string
  placeholder?: string
  type?: 'text' | 'password'
  onChange: (val: string) => void
}> = ({ label, value, placeholder, type = 'text', onChange }) => (
  <div className="flex items-center justify-between gap-4 py-1">
    <span className="text-[12.5px] text-[#C8C8D2] shrink-0">{label}</span>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full max-w-[300px] h-[32px] px-3 rounded-[7px] bg-[#121215] border border-white/[0.09] focus:border-white/[0.22] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none transition-colors"
    />
  </div>
)

const ByokToggleRow: React.FC<{
  label: string
  sub?: string
  checked: boolean
  onChange: () => void
}> = ({ label, sub, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-1">
    <div className="min-w-0">
      <div className="text-[12.5px] text-[#DCDCE2]">{label}</div>
      {sub && <div className="text-[11px] text-[#767684]">{sub}</div>}
    </div>
    <Toggle checked={checked} onChange={onChange} />
  </div>
)
