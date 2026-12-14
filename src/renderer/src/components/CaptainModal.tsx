import React, { useState } from 'react'
import { X, Anchor } from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'

export const CaptainModal: React.FC = () => {
  const { captainModalOpen, setCaptainModalOpen, addCaptain } = useStudioStore()
  const [name, setName] = useState('')
  const [subtitle, setSubtitle] = useState('Orchestrates physics, assets & Play Mode QA')
  const [badge, setBadge] = useState('GD')
  const [color, setColor] = useState('#4F6BFF')

  if (!captainModalOpen) return null

  const handleCreate = () => {
    if (!name.trim()) return
    addCaptain({
      name: name.trim(),
      subtitle: subtitle.trim() || 'Runs a crew of threads for you',
      avatarColor: color,
      avatarEmoji: badge,
      crewRoles: ['Unity-MCP', 'Heavy Physics', 'Asset Pipeline']
    })
    setName('')
    setCaptainModalOpen(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-[440px] rounded-[14px] border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)'
        }}
      >
        <div
          className="h-[46px] px-4 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F2F2F5]">
            <Anchor className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>Create a Captain</span>
          </div>
          <button
            onClick={() => setCaptainModalOpen(false)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div>
            <label className="block text-[11.5px] text-[#8E8E9B] mb-1">Captain Name</label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Combat & Ragdoll Captain"
              className="w-full h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] text-[12.5px] text-[#EDEDEF] outline-none"
            />
          </div>

          <div>
            <label className="block text-[11.5px] text-[#8E8E9B] mb-1">Crew Role Summary</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full h-[34px] px-3 rounded-[8px] bg-[#101014] border border-white/[0.08] text-[12.5px] text-[#EDEDEF] outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              {['GD', 'PX', 'AI', 'FX', 'QA'].map((code) => (
                <button
                  key={code}
                  onClick={() => setBadge(code)}
                  className={`w-8 h-8 rounded-[7px] flex items-center justify-center font-mono text-[11px] font-semibold border ${
                    badge === code
                      ? 'border-white/40 bg-white/10 text-white'
                      : 'border-white/[0.06] bg-[#121216] text-[#9A9AA8]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 ml-auto">
              {['#4F6BFF', '#DC2626', '#10B981', '#F59E0B', '#8B5CF6'].map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-5 h-5 rounded-full border-2 ${
                    color === c ? 'border-white' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            onClick={handleCreate}
            className="w-full h-[34px] rounded-[8px] text-[12.5px] font-medium text-white mt-2"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            Launch Captain
          </button>
        </div>
      </div>
    </div>
  )
}
