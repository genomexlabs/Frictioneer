import React, { useEffect, useState } from 'react'
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Key,
  Radio,
  FolderOpen,
  Save,
  Download
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import type { FrictioneerCredentialsDTO } from '../../../preload/index.d'

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    unityConnected,
    setUnityConnected,
    setBlenderBridgeEnabled,
    setDefaultProjectsRoot,
    activeProject,
    appendTerminalLine
  } = useStudioStore()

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
  const [savedBanner, setSavedBanner] = useState(false)
  const [probing, setProbing] = useState(false)
  const [probeMsg, setProbeMsg] = useState<string | null>(null)
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!settingsOpen) return
    window.Frictioneer?.creds
      .get()
      .then((res) => {
        setCreds(res.credentials)
        setCredsPath(res.filePath)
        setDefaultProjectsRoot(res.credentials.defaultProjectsRoot)
        setBlenderBridgeEnabled(res.credentials.blenderBridgeEnabled)
      })
      .catch(() => {})
  }, [settingsOpen, setDefaultProjectsRoot, setBlenderBridgeEnabled])

  if (!settingsOpen) return null

  const handleSave = async () => {
    const updated = await window.Frictioneer?.creds.save(creds)
    if (updated) {
      setDefaultProjectsRoot(updated.defaultProjectsRoot)
      setBlenderBridgeEnabled(updated.blenderBridgeEnabled)
    }
    setSavedBanner(true)
    setTimeout(() => setSavedBanner(false), 2000)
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
        setProbeMsg('Unity Editor MCP not listening yet — click Install Unity Bridge below')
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-[640px] rounded-[14px] border shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)'
        }}
      >
        {/* Header */}
        <div
          className="h-[48px] px-5 flex items-center justify-between border-b shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[14px] font-semibold text-[#F2F2F5]">
            Credentials, Workspace Root & Engine Bridges
          </span>
          <button
            onClick={() => setSettingsOpen(false)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* 1. Primary LLM Keys: Tinker & OpenRouter */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#E8E8EE]">
              <Key className="w-4 h-4 text-[#60A5FA]" />
              <span>AI Model Credentials (Saved Locally)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#8E8E9B] mb-1">
                  Thinking Machines Lab — Tinker API Key
                </label>
                <input
                  type="password"
                  value={creds.tinkerApiKey}
                  onChange={(e) => setCreds({ ...creds, tinkerApiKey: e.target.value })}
                  placeholder="TINKER_API_KEY (tml_…)"
                  className="w-full h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#8E8E9B] mb-1">
                  OpenRouter API Key (Top Featured Models)
                </label>
                <input
                  type="password"
                  value={creds.openRouterApiKey}
                  onChange={(e) => setCreds({ ...creds, openRouterApiKey: e.target.value })}
                  placeholder="sk-or-v1-…"
                  className="w-full h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#8E8E9B] mb-1">Tripo3D Enterprise Key</label>
                <input
                  type="password"
                  value={creds.tripoApiKey}
                  onChange={(e) => setCreds({ ...creds, tripoApiKey: e.target.value })}
                  placeholder="tsk_…"
                  className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101014] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8E8E9B] mb-1">Meshy / Rodin Key</label>
                <input
                  type="password"
                  value={creds.meshyApiKey}
                  onChange={(e) => setCreds({ ...creds, meshyApiKey: e.target.value })}
                  placeholder="msy_…"
                  className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101014] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#8E8E9B] mb-1">ElevenLabs SFX Key</label>
                <input
                  type="password"
                  value={creds.elevenLabsApiKey}
                  onChange={(e) => setCreds({ ...creds, elevenLabsApiKey: e.target.value })}
                  placeholder="sk_…"
                  className="w-full h-[32px] px-2.5 rounded-[7px] bg-[#101014] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] placeholder:text-[#555562] outline-none"
                />
              </div>
            </div>

            {credsPath && (
              <div className="text-[10.5px] font-mono text-[#686876] truncate">
                Stored locally at: {credsPath}
              </div>
            )}
          </div>

          {/* 2. Default Root Projects Folder */}
          <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#E8E8EE]">
              <FolderOpen className="w-4 h-4 text-[#F59E0B]" />
              <span>Default Root Folder (When No Project Is Selected)</span>
            </div>
            <div className="flex gap-2">
              <input
                value={creds.defaultProjectsRoot}
                onChange={(e) => setCreds({ ...creds, defaultProjectsRoot: e.target.value })}
                className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] font-mono text-[11.5px] text-[#EDEDEF] outline-none"
              />
              <button
                onClick={handlePickRoot}
                className="h-[34px] px-3 rounded-[8px] bg-[#202028] hover:bg-[#2A2A34] border border-white/[0.08] text-[12px] text-white"
              >
                Browse
              </button>
              <button
                onClick={() => window.Frictioneer?.project.openInExplorer(creds.defaultProjectsRoot)}
                className="h-[34px] px-3 rounded-[8px] bg-[#18181F] hover:bg-[#22222B] border border-white/[0.08] text-[12px] text-[#C8C8D4]"
              >
                Open
              </button>
            </div>
          </div>

          {/* 3. Unity Live Viewport & MCP Bridge */}
          <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#E8E8EE]">
              <Radio className="w-4 h-4 text-[#4ADE80]" />
              <span>Unity 6 MCP & Real-Time Viewport Stream (:8090)</span>
            </div>
            <div className="flex gap-2">
              <input
                value={creds.unityMcpUrl}
                onChange={(e) => setCreds({ ...creds, unityMcpUrl: e.target.value })}
                className="flex-1 h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] font-mono text-[12px] text-[#EDEDEF] outline-none"
              />
              <button
                onClick={handleProbe}
                disabled={probing}
                className="h-[34px] px-3 rounded-[8px] bg-[#202028] hover:bg-[#2A2A34] border border-white/[0.08] text-[12px] text-white flex items-center gap-1.5"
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
                <span>Install Unity Bridge</span>
              </button>
            </div>

            {probeMsg && (
              <div className="flex items-center gap-1.5 text-[11.5px] text-[#A0A0AE]">
                {unityConnected ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-[#F59E0B]" />
                )}
                <span>{probeMsg}</span>
              </div>
            )}
            {bridgeMsg && (
              <div className="text-[11px] font-mono text-[#4ADE80]">{bridgeMsg}</div>
            )}
          </div>

          {/* 4. Blender Optional Pro Toggle */}
          <div className="p-3 rounded-[10px] bg-[#121217] border border-white/[0.07] flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#EDEDEF]">
                <Cpu className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Blender Pro DCC Bridge (Optional)</span>
              </div>
              <p className="text-[11px] text-[#7E7E8C] mt-0.5">
                Off by default. Zero-Blender native pipeline handles glTF-Transform + CoACD colliders.
              </p>
            </div>
            <button
              onClick={() =>
                setCreds((c) => ({ ...c, blenderBridgeEnabled: !c.blenderBridgeEnabled }))
              }
              className={`w-[34px] h-[19px] rounded-full p-[2px] transition-colors flex items-center shrink-0 ${
                creds.blenderBridgeEnabled ? 'justify-end' : 'justify-start bg-[#2A2A33]'
              }`}
              style={
                creds.blenderBridgeEnabled ? { backgroundColor: 'var(--accent)' } : undefined
              }
            >
              <div className="w-[15px] h-[15px] rounded-full bg-white" />
            </button>
          </div>
        </div>

        {/* Footer Save Bar */}
        <div
          className="h-[54px] px-5 flex items-center justify-between border-t bg-[#121216] shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[11.5px] text-[#4ADE80]">
            {savedBanner ? '✓ Credentials & workspace root saved to disk' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSettingsOpen(false)}
              className="h-[32px] px-3.5 rounded-[8px] bg-[#1D1D24] hover:bg-[#262630] text-[12px] text-[#D8D8E2]"
            >
              Close
            </button>
            <button
              onClick={handleSave}
              className="h-[32px] px-4 rounded-[8px] text-[12px] font-medium text-white flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Credentials</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
