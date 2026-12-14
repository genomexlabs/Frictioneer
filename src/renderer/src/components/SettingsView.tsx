import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Search,
  Settings,
  Palette,
  Cpu,
  Key,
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
  Save,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'
import { useStudioStore, SettingsSection } from '../store/useStudioStore'
import { THEMES_CATALOG } from '../data/explore'
import { MODELS } from '../data/models'
import { AAA_ENGINEERING_RULES, AAA_CAPTAIN_SYSTEM_PROMPT } from '../data/aaaAgentSystem'
import { signOutUser } from '../lib/firebase'
import {
  checkBackendHealth,
  getBackendUrl,
  saveCloudCredentials,
  setBackendUrl
} from '../lib/backendClient'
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
  { id: 'notifications', label: 'Notifications', group: 'Workspace', icon: <Bell className="w-3.5 h-3.5" /> },
  { id: 'shortcuts', label: 'Shortcuts', group: 'Workspace', icon: <Keyboard className="w-3.5 h-3.5" /> },
  { id: 'models', label: 'Models', group: 'Workspace', icon: <Cpu className="w-3.5 h-3.5" /> },
  { id: 'projects', label: 'Projects & setup', group: 'Workspace', icon: <FolderOpen className="w-3.5 h-3.5" /> },
  { id: 'mcp', label: 'MCP & plugins', group: 'Workspace', icon: <Plug className="w-3.5 h-3.5" /> },
  { id: 'integrations', label: 'Integrations', group: 'Workspace', icon: <Blocks className="w-3.5 h-3.5" /> },
  { id: 'api', label: 'API & Credentials', group: 'Workspace', icon: <Key className="w-3.5 h-3.5" /> },
  { id: 'devices', label: 'Devices', group: 'Workspace', icon: <Laptop className="w-3.5 h-3.5" /> },
  { id: 'instructions', label: 'Instructions', group: 'Agent', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'skills', label: 'Skills', group: 'Agent', icon: <Sparkles className="w-3.5 h-3.5" /> }
]

const SHORTCUTS = [
  { cmd: 'Open command menu', keys: ['Ctrl', 'K'], when: 'Always' },
  { cmd: 'Toggle sidebar', keys: ['Ctrl', 'B'], when: 'Always' },
  { cmd: 'Toggle Live Viewport', keys: ['Ctrl', 'Shift', 'V'], when: 'Inside a thread' },
  { cmd: 'Toggle Terminal pane', keys: ['Ctrl', 'Shift', 'T'], when: 'Inside a thread' },
  { cmd: 'New thread tab', keys: ['Ctrl', 'N'], when: 'Always' },
  { cmd: 'Open Settings', keys: ['Ctrl', ','], when: 'Always' },
  { cmd: 'Stop active run', keys: ['Ctrl', '.'], when: 'Agent working' },
  { cmd: 'Attach reference image', keys: ['Ctrl', '/'], when: 'Composer focused' },
  { cmd: 'Voice input', keys: ['Alt', 'M'], when: 'Composer focused' }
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
    authUser
  } = useStudioStore()

  const [searchNav, setSearchNav] = useState('')
  const [creds, setCreds] = useState<FrictioneerCredentialsDTO>({
    tinkerApiKey: '',
    tinkerBaseUrl: 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1',
    openRouterApiKey: '',
    openAiApiKey: '',
    anthropicApiKey: '',
    geminiApiKey: '',
    tripoApiKey: '',
    meshyApiKey: '',
    elevenLabsApiKey: '',
    unityMcpUrl: 'http://127.0.0.1:8080',
    unityViewportStreamUrl: 'http://127.0.0.1:8090/frame.jpg',
    defaultProjectsRoot: 'C:\\Users\\Documents\\FrictioneerProjects',
    blenderBridgeEnabled: false
  })
  const [credsPath, setCredsPath] = useState('')
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [backendUrlInput, setBackendUrlInput] = useState(() => getBackendUrl())
  const [vaultStatus, setVaultStatus] = useState<string | null>(null)
  const [checkingVault, setCheckingVault] = useState(false)
  const [probing, setProbing] = useState(false)
  const [probeMsg, setProbeMsg] = useState<string | null>(null)
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null)
  const [mcpJson, setMcpJson] = useState('')

  // General & Notification local toggles
  const [switchExistingTab, setSwitchExistingTab] = useState(true)
  const [startAtLogin, setStartAtLogin] = useState(false)
  const [sysNotify, setSysNotify] = useState(true)
  const [zeroRetention, setZeroRetention] = useState(false)
  const [gpuCoacd, setGpuCoacd] = useState(true)
  const [customInstr, setCustomInstr] = useState(AAA_CAPTAIN_SYSTEM_PROMPT)

  useEffect(() => {
    window.Frictioneer?.creds
      .get()
      .then((res) => {
        setCreds(res.credentials)
        setCredsPath(res.filePath)
        setDefaultProjectsRoot(res.credentials.defaultProjectsRoot)
      })
      .catch(() => {})
    window.Frictioneer?.mcp.getConfigJson().then(setMcpJson).catch(() => {})
  }, [setDefaultProjectsRoot])

  const handleSaveCreds = async () => {
    setBackendUrl(backendUrlInput)
    const updated = await window.Frictioneer?.creds.save(creds)
    if (updated) {
      setDefaultProjectsRoot(updated.defaultProjectsRoot)
      setBlenderBridgeEnabled(updated.blenderBridgeEnabled)
    }

    let notice = 'Saved to disk'
    if (backendUrlInput.trim()) {
      const cloudRes = await saveCloudCredentials({
        tinkerApiKey: creds.tinkerApiKey,
        tinkerBaseUrl: creds.tinkerBaseUrl,
        openRouterApiKey: creds.openRouterApiKey,
        tripoApiKey: creds.tripoApiKey,
        meshyApiKey: creds.meshyApiKey,
        defaultProjectsRoot: creds.defaultProjectsRoot
      })
      notice = cloudRes.synced
        ? 'Saved locally & synced to encrypted cloud vault'
        : `Saved locally (cloud vault: ${cloudRes.error || 'offline'})`
    }

    setSavedNotice(notice)
    setTimeout(() => setSavedNotice(null), 3200)
  }

  const handleCheckVault = async () => {
    setCheckingVault(true)
    setVaultStatus(null)
    setBackendUrl(backendUrlInput)
    const health = await checkBackendHealth(backendUrlInput)
    if (health.ok) {
      setVaultStatus(
        health.vaultReady && health.firebaseAdminReady
          ? 'Connected — AES-256 cloud vault ready'
          : 'Backend online — set CREDENTIAL_MASTER_KEY & FIREBASE_SERVICE_ACCOUNT_JSON on Render'
      )
    } else {
      setVaultStatus('Could not reach backend URL')
    }
    setCheckingVault(false)
  }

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
        <div className="max-w-[680px] mx-auto space-y-7 pb-16">
          {/* 1. GENERAL */}
          {settingsSection === 'general' && (
            <>
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                General
              </h1>

              <section className="space-y-2.5">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Interface</h2>
                <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
                  <SettingRow
                    title="Sidebar layout"
                    desc="Hybrid shows Captains above threads, Split shows one at a time"
                    control={
                      <select className="h-[30px] px-2.5 rounded-[7px] bg-[#1C1D22] border border-white/[0.09] text-[12px] text-[#E8E8EE] outline-none">
                        <option>Hybrid</option>
                        <option>Split</option>
                      </select>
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
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Desktop app</h2>
                <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                Appearance
              </h1>

              <section className="space-y-3">
                <h2 className="text-[12.5px] font-medium text-[#C8C8D2]">Theme</h2>
                <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] p-4">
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

          {/* 3. API & CREDENTIALS */}
          {settingsSection === 'api' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  API & Credentials
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Keys are stored locally on your PC and never committed to git.
                </p>
              </div>

              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
                <div className="p-4 space-y-2">
                  <div className="text-[13px] font-medium text-[#EFEFF4]">
                    Thinking Machines Lab — Tinker API Key
                  </div>
                  <input
                    type="password"
                    value={creds.tinkerApiKey}
                    onChange={(e) => setCreds({ ...creds, tinkerApiKey: e.target.value })}
                    placeholder="TINKER_API_KEY (tml_…)"
                    className="w-full h-[34px] px-3 rounded-[8px] bg-[#101013] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                  />
                  <div className="text-[11px] font-mono text-[#6E6E7B]">
                    Endpoint: {creds.tinkerBaseUrl}/chat/completions
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="text-[13px] font-medium text-[#EFEFF4]">
                    OpenRouter API Key (Top Featured Models)
                  </div>
                  <input
                    type="password"
                    value={creds.openRouterApiKey}
                    onChange={(e) => setCreds({ ...creds, openRouterApiKey: e.target.value })}
                    placeholder="sk-or-v1-…"
                    className="w-full h-[34px] px-3 rounded-[8px] bg-[#101013] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                  />
                </div>

                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11.5px] text-[#9A9AA8] mb-1.5">
                      Tripo3D Enterprise
                    </label>
                    <input
                      type="password"
                      value={creds.tripoApiKey}
                      onChange={(e) => setCreds({ ...creds, tripoApiKey: e.target.value })}
                      placeholder="tsk_…"
                      className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101013] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#9A9AA8] mb-1.5">
                      Meshy / Rodin 3D
                    </label>
                    <input
                      type="password"
                      value={creds.meshyApiKey}
                      onChange={(e) => setCreds({ ...creds, meshyApiKey: e.target.value })}
                      placeholder="msy_…"
                      className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101013] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] text-[#9A9AA8] mb-1.5">
                      ElevenLabs SFX
                    </label>
                    <input
                      type="password"
                      value={creds.elevenLabsApiKey}
                      onChange={(e) => setCreds({ ...creds, elevenLabsApiKey: e.target.value })}
                      placeholder="sk_…"
                      className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101013] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] outline-none"
                    />
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-medium text-[#EFEFF4]">
                        Render Cloud Credential Vault (Optional)
                      </div>
                      <div className="text-[11.5px] text-[#7A7A88]">
                        Encrypts your API keys with AES-256-GCM on your Render backend so they never get lost across installs.
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={backendUrlInput}
                      onChange={(e) => setBackendUrlInput(e.target.value)}
                      placeholder="https://frictioneer-backend.onrender.com"
                      className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#101013] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                    />
                    <button
                      onClick={handleCheckVault}
                      disabled={checkingVault || !backendUrlInput.trim()}
                      className="h-[34px] px-3 rounded-[8px] bg-[#202127] hover:bg-[#2A2B33] disabled:opacity-45 text-[12px] text-white border border-white/[0.08] flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingVault ? 'animate-spin' : ''}`} />
                      <span>Test Vault</span>
                    </button>
                  </div>
                  {vaultStatus && (
                    <div className="text-[11.5px] font-mono text-[#9A9AA8]">{vaultStatus}</div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-[#686876] truncate max-w-[440px]">
                  {savedNotice ?? credsPath}
                </span>
                <button
                  onClick={handleSaveCreds}
                  className="h-[34px] px-4 rounded-[8px] text-[12.5px] font-medium text-white flex items-center gap-1.5"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Credentials</span>
                </button>
              </div>
            </>
          )}

          {/* 4. MODELS */}
          {settingsSection === 'models' && (
            <>
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  Models
                </h1>
                <p className="text-[12.5px] text-[#848492] mt-1">
                  Choose default routing across OpenRouter, Thinking Machines Lab (Tinker), and local Ollama.
                </p>
              </div>

              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
                <SettingRow
                  title="Default active model"
                  desc="Model selected when you start a new game thread"
                  control={
                    <select
                      value={selectedModelId}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      className="h-[30px] px-2.5 rounded-[7px] bg-[#1C1D22] border border-white/[0.09] text-[12px] text-[#E8E8EE] outline-none"
                    >
                      {MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  }
                />
                <SettingRow
                  title="Require zero data retention"
                  desc="Prefer providers that do not retain prompts or game code"
                  control={
                    <Toggle checked={zeroRetention} onChange={() => setZeroRetention((v) => !v)} />
                  }
                />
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

              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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

              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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
              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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

              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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
              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                Shortcuts
              </h1>
              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#1B1C21] border-b border-white/[0.06] grid grid-cols-12 text-[11px] font-medium text-[#848492]">
                  <span className="col-span-5">Command</span>
                  <span className="col-span-3">Keybinding</span>
                  <span className="col-span-4">When</span>
                </div>
                <div className="divide-y divide-white/[0.05]">
                  {SHORTCUTS.map((sc) => (
                    <div
                      key={sc.cmd}
                      className="px-4 py-2.5 grid grid-cols-12 items-center text-[12.5px]"
                    >
                      <span className="col-span-5 font-medium text-[#E8E8EE]">{sc.cmd}</span>
                      <span className="col-span-3 flex items-center gap-1">
                        {sc.keys.map((k) => (
                          <kbd
                            key={k}
                            className="px-1.5 py-0.5 rounded bg-[#22232A] border border-white/[0.1] font-mono text-[10.5px] text-[#D8D8E2]"
                          >
                            {k}
                          </kbd>
                        ))}
                      </span>
                      <span className="col-span-4 text-[11.5px] text-[#7E7E8C]">{sc.when}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 11. NOTIFICATIONS */}
          {settingsSection === 'notifications' && (
            <>
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                Notifications
              </h1>
              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
                <SettingRow
                  title="System notifications"
                  desc="Notify when a Captain finishes building a scene or Play Mode QA completes"
                  control={<Toggle checked={sysNotify} onChange={() => setSysNotify((v) => !v)} />}
                />
                <SettingRow
                  title="Completion sound"
                  desc="Plays when a long physics build or 3D synthesis finishes"
                  control={
                    <select className="h-[30px] px-2.5 rounded-[7px] bg-[#1C1D22] border border-white/[0.09] text-[12px] text-[#E8E8EE] outline-none">
                      <option>None</option>
                      <option>Subtle Chime</option>
                      <option>Studio Click</option>
                    </select>
                  }
                />
              </div>
            </>
          )}

          {/* 12. DEVICES */}
          {settingsSection === 'devices' && (
            <>
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                Devices
              </h1>
              <div className="rounded-[10px] bg-[#16171A] border border-white/[0.07] divide-y divide-white/[0.06]">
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
  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-[13px] font-medium text-[#ECECF0]">{title}</div>
      <div className="text-[11.5px] text-[#7E7E8C] mt-0.5">{desc}</div>
    </div>
    <div className="shrink-0">{control}</div>
  </div>
)
