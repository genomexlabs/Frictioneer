import React, { useEffect, useState } from 'react'
import {
  Play,
  RotateCcw,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Boxes,
  FolderOpen
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'

const PRESETS: Array<{ id: string; label: string; code: string }> = [
  {
    id: 'flange',
    label: 'Sci-Fi Flange',
    code: `flange = box(4, 2, 0.4)
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
  | cut(cyl(0.5, 1))
  | cut(cyl(0.25, 1), at=[(-1.4,-0.5,0), (-1.4,0.5,0), (1.4,-0.5,0), (1.4,0.5,0)])`
  },
  {
    id: 'crate',
    label: 'Modular Crate',
    code: `base = box(1.8, 1.4, 1.0)
  | bevel(vertical, 0.08)
  | bevel(top_rim, 0.04)
  | mat("hull_dark", color=(0.22, 0.25, 0.30), metallic=0.65, roughness=0.4)
lid = box(1.9, 1.5, 0.14)
  | bevel(top_rim, 0.03)
  | on(base)
  | mat("hazard_amber", color=(0.95, 0.62, 0.12), metallic=0.3, roughness=0.35)`
  },
  {
    id: 'gear',
    label: 'Spur Gear',
    code: `hub = gear(16, module=0.18, h=0.45, bore=0.42)
  | mat("titanium", color=(0.72, 0.76, 0.82), metallic=0.92, roughness=0.22)`
  }
]

export const ScultaStudioPanel: React.FC = () => {
  const { activeProject } = useStudioStore()
  const [code, setCode] = useState(PRESETS[0].code)
  const [view, setView] = useState<'quad' | 'iso' | 'front' | 'top' | 'right'>('quad')
  const [exportName, setExportName] = useState('Assets/Models/sculta_part.glb')
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; version: string; wasmSizeKB?: number } | null>(null)
  const [result, setResult] = useState<{
    ok: boolean
    elapsedMs: number
    diff: string
    text: string
    partNames: string[]
    lintClean?: boolean
    lintSummary?: string
    previewDataUrl?: string
    exports: Array<{ relativePath: string; fullPath: string; format: string; sizeKB: number }>
    error?: string
  } | null>(null)

  useEffect(() => {
    window.Frictioneer?.sculta
      .status()
      .then((res) => setStatus(res))
      .catch(() => {})
  }, [])

  const runEval = async (withExportPaths?: string[]) => {
    if (!window.Frictioneer?.sculta) return
    setRunning(true)
    try {
      await window.Frictioneer.sculta.tx({
        projectRoot: activeProject?.path,
        action: 'reset'
      })
      const res = await window.Frictioneer.sculta.eval({
        projectRoot: activeProject?.path,
        code,
        scene: true,
        strict: true,
        size: 512,
        view,
        renderPreview: true,
        out: withExportPaths
      })
      setResult(res)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Left: Sculta-Pipe Editor */}
      <div
        className="w-full lg:w-[44%] flex flex-col border-b lg:border-b-0 lg:border-r bg-[#0E0F12] min-h-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Boxes className="w-4 h-4 text-[#5EEAD4] shrink-0" />
            <span className="text-[12.5px] font-semibold text-[#F2F2F5] truncate">
              Sculta 3D Engine
            </span>
            {status?.ok && (
              <span className="px-1.5 py-[1px] rounded text-[10px] font-mono bg-[#143322] text-[#4ADE80] border border-[#22C55E]/25 shrink-0">
                WASM {status.wasmSizeKB ? `${(status.wasmSizeKB / 1024).toFixed(1)} MB` : 'Ready'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => setCode(p.code)}
                className="px-2 py-1 rounded text-[10.5px] text-[#9A9AA8] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          className="flex-1 min-h-[200px] w-full resize-none bg-[#0A0B0E] p-4 font-mono text-[12px] leading-relaxed text-[#E6E8EF] outline-none"
          placeholder="Write Sculta-Pipe code..."
        />

        <div
          className="p-3 border-t bg-[#111216] space-y-2.5 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <input
              value={exportName}
              onChange={(e) => setExportName(e.target.value)}
              placeholder="Assets/Models/sculta_part.glb"
              className="flex-1 h-[30px] px-2.5 rounded-[7px] bg-[#181920] border border-white/[0.09] font-mono text-[11px] text-[#E8E8EE] outline-none"
            />
            <select
              value={view}
              onChange={(e) => setView(e.target.value as typeof view)}
              className="h-[30px] px-2 rounded-[7px] bg-[#181920] border border-white/[0.09] text-[11.5px] text-[#E8E8EE] outline-none"
            >
              <option value="quad">4-View Quad</option>
              <option value="iso">Iso</option>
              <option value="front">Front</option>
              <option value="top">Top</option>
              <option value="right">Right</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => runEval()}
              disabled={running}
              className="flex-1 h-[32px] px-3 rounded-[7px] text-[12px] font-medium text-white flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Run &amp; Render</span>
            </button>
            <button
              onClick={() => runEval([exportName.trim() || 'Assets/Models/sculta_part.glb'])}
              disabled={running}
              className="h-[32px] px-3 rounded-[7px] bg-[#1C1D24] hover:bg-[#262730] border border-white/[0.1] text-[12px] text-[#E8E8EE] flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              onClick={() => {
                window.Frictioneer?.sculta.tx({ projectRoot: activeProject?.path, action: 'reset' })
                setResult(null)
              }}
              title="Reset scene"
              className="h-[32px] w-[32px] rounded-[7px] bg-[#1C1D24] hover:bg-[#262730] border border-white/[0.1] text-[#9A9AA8] hover:text-white flex items-center justify-center"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Instant Zero-GPU Studio PNG Preview & Diagnostics */}
      <div className="flex-1 flex flex-col bg-[#0B0C0F] min-h-0 overflow-hidden">
        <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
          {result?.previewDataUrl ? (
            <img
              src={result.previewDataUrl}
              alt="Sculta studio render"
              className="max-w-full max-h-full rounded-[10px] border border-white/[0.1] shadow-[0_14px_40px_rgba(0,0,0,0.65)] bg-[#14151A]"
            />
          ) : (
            <div className="text-center select-none space-y-2">
              <Boxes className="w-10 h-10 text-[#454754] mx-auto stroke-[1.4]" />
              <div className="text-[13px] font-medium text-[#8C8E9B]">
                Run Sculta-Pipe to render a 4-view studio preview in ~15 ms
              </div>
              <div className="text-[11.5px] text-[#5D5F6B]">
                Zero GPU · Zero Blender install · Exports .glb, .obj, .stl, .3mf, .step, .svg
              </div>
            </div>
          )}
        </div>

        {result && (
          <div
            className="px-4 py-3 border-t bg-[#101116] text-[11.5px] font-mono space-y-1.5 shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {result.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-[#F87171]" />
                )}
                <span className={result.ok ? 'text-[#E6E8EF]' : 'text-[#F87171]'}>
                  {result.ok
                    ? `${result.elapsedMs} ms · ${result.partNames.length} part(s) · ${result.diff || 'OK'}`
                    : result.error}
                </span>
              </div>
              {result.lintClean !== undefined && (
                <span className={result.lintClean ? 'text-[#4ADE80]' : 'text-[#FBBF24]'}>
                  {result.lintClean ? 'Manifold OK' : result.lintSummary}
                </span>
              )}
            </div>

            {result.exports.length > 0 && (
              <div className="flex items-center gap-2 text-[#5EEAD4]">
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Saved: {result.exports.map((e) => `${e.relativePath} (${e.sizeKB} KB)`).join(', ')}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
