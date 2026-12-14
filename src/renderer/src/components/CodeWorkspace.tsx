import React, { useState } from 'react'
import { FileCode2, CheckCircle2, Copy, Check, ShieldCheck } from 'lucide-react'
import { SAMPLE_SCRIPTS } from '../data/sampleScripts'
import { AAA_ENGINEERING_RULES, AAA_CAPTAIN_SYSTEM_PROMPT } from '../data/aaaAgentSystem'

export const CodeWorkspace: React.FC = () => {
  const [view, setView] = useState<'scripts' | 'charter'>('scripts')
  const [activeId, setActiveId] = useState(SAMPLE_SCRIPTS[0].id)
  const [contents, setContents] = useState<Record<string, string>>(() =>
    Object.fromEntries(SAMPLE_SCRIPTS.map((s) => [s.id, s.content]))
  )
  const [copied, setCopied] = useState(false)

  const current = SAMPLE_SCRIPTS.find((s) => s.id === activeId) ?? SAMPLE_SCRIPTS[0]
  const code = contents[current.id] ?? current.content

  const handleCopy = () => {
    navigator.clipboard.writeText(view === 'scripts' ? code : AAA_CAPTAIN_SYSTEM_PROMPT)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="h-full w-full flex flex-col bg-[#0E0E12] overflow-hidden">
      {/* Top Switcher: Unity Scripts vs AAA Engineering Charter */}
      <div
        className="h-[40px] px-3 flex items-center justify-between border-b bg-[#121216] shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setView('scripts')}
            className={`h-[26px] px-2.5 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              view === 'scripts'
                ? 'bg-[#202028] text-white border border-white/[0.08]'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>Unity C# & .asmdef</span>
          </button>
          <button
            onClick={() => setView('charter')}
            className={`h-[26px] px-2.5 rounded-[6px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              view === 'charter'
                ? 'bg-[#202028] text-white border border-white/[0.08]'
                : 'text-[#848490] hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
            <span>AAA Agent Architecture Charter (6 Laws)</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#4ADE80] bg-[#143322] px-2 py-0.5 rounded-full border border-[#22C55E]/25">
            <CheckCircle2 className="w-3 h-3" />
            Roslyn AST · AAA Enforcer Active
          </span>
          <button
            onClick={handleCopy}
            className="h-[24px] px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-[#C8C8D4] flex items-center gap-1 transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[#4ADE80]" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : view === 'scripts' ? 'Copy File' : 'Copy System Prompt'}</span>
          </button>
        </div>
      </div>

      {view === 'scripts' ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* File Tree */}
          <div
            className="w-[260px] shrink-0 border-r p-3 space-y-1 overflow-y-auto bg-[#111114]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="px-2 py-1 text-[11px] font-medium text-[#767684] uppercase tracking-wider">
              Modular Assemblies
            </div>
            {SAMPLE_SCRIPTS.map((file) => {
              const active = file.id === current.id
              const fileName = file.path.split('/').pop()
              return (
                <button
                  key={file.id}
                  onClick={() => setActiveId(file.id)}
                  className={`w-full px-2.5 py-2 rounded-[7px] flex items-center gap-2 text-left transition-colors ${
                    active
                      ? 'bg-white/[0.08] text-white'
                      : 'text-[#9A9AA6] hover:bg-white/[0.04] hover:text-[#E4E4EC]'
                  }`}
                >
                  <FileCode2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      file.language === 'json' ? 'text-[#F59E0B]' : 'text-[#60A5FA]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-mono truncate">{fileName}</div>
                    <div className="text-[10px] text-[#6B6B76] truncate">{file.path}</div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Code Editor */}
          <div className="flex-1 flex flex-col min-w-0">
            <div
              className="h-[32px] px-4 flex items-center border-b bg-[#101014] text-[11.5px] font-mono text-[#8E8E9B] shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {current.path}
            </div>
            <textarea
              spellCheck={false}
              value={code}
              onChange={(e) => setContents((prev) => ({ ...prev, [current.id]: e.target.value }))}
              className="flex-1 w-full p-4 bg-[#0D0D11] text-[#D8DEE9] font-mono text-[12.5px] leading-6 outline-none resize-none"
            />
          </div>
        </div>
      ) : (
        /* AAA Engineering Charter View */
        <div className="flex-1 overflow-y-auto p-6 bg-[#111114]">
          <div className="max-w-[880px] mx-auto space-y-5">
            <div>
              <h2 className="text-[16px] font-semibold text-[#F4F4F7]">
                Open-Source AAA Game Engineering Charter
              </h2>
              <p className="text-[12px] text-[#848492] mt-1">
                Distilled from <code className="text-[#C8C8D6]">Unity-Technologies/FPSSample</code>,{' '}
                <code className="text-[#C8C8D6]">open-project-1 (Chop Chop)</code>, and{' '}
                <code className="text-[#C8C8D6]">BoatAttack</code>. Automatically injected into
                every Captain & Thread so agents never emit monolithic AI-slop scripts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {AAA_ENGINEERING_RULES.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 rounded-[11px] bg-[#16161B] border border-white/[0.07] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#4F6BFF]/15 text-[#93B4FF] border border-[#4F6BFF]/30">
                      {rule.code}
                    </span>
                    <span className="text-[10.5px] font-mono text-[#767684] truncate">
                      {rule.sourceRepo}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold text-[#F0F0F4]">{rule.title}</div>
                  <div className="text-[11.5px] text-[#F87171]/90">
                    <span className="font-semibold">Banned:</span> {rule.antiPattern}
                  </div>
                  <div className="text-[11.5px] text-[#86EFAC]/90">
                    <span className="font-semibold">Enforced:</span> {rule.aaaStandard}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-[10px] bg-[#0D0D11] border border-white/[0.08] p-4">
              <div className="text-[11px] font-mono text-[#787886] mb-2">
                # Active Captain System Prompt (Injected into LLM Router)
              </div>
              <pre className="font-mono text-[11.5px] text-[#B8C2D8] whitespace-pre-wrap leading-relaxed">
                {AAA_CAPTAIN_SYSTEM_PROMPT}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
