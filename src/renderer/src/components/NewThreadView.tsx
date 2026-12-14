import React from 'react'
import { FolderPlus, Box, Layers } from 'lucide-react'
import { Composer } from './Composer'
import { PixelSwarmCanvas } from './PixelSwarmCanvas'
import { useStudioStore } from '../store/useStudioStore'

export const NewThreadView: React.FC = () => {
  const { setActiveProject, threads, selectThread, setActiveSubTab } = useStudioStore()

  const handleAddProject = async () => {
    const picked = await window.Frictioneer?.project.selectFolder()
    if (picked) {
      setActiveProject({ name: picked.name, path: picked.path, engine: picked.engine })
    }
  }

  return (
    <div
      className="flex-1 h-full dither-canvas-bg flex flex-col items-center justify-center px-6"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <PixelSwarmCanvas />
      <div className="relative z-10 w-full max-w-[660px] -mt-14">
        <Composer
          showContextBar
          popoverPlacement="below"
          placeholder="Ask anything, / for commands, @ for context"
        />

        {/* 3 Quick Action Pills */}
        <div className="mt-3.5 flex items-center justify-center gap-2 flex-wrap">
          <button
            onClick={handleAddProject}
            className="h-[31px] px-3 rounded-[8px] bg-[#16161B] hover:bg-[#1E1E25] border border-white/[0.08] flex items-center gap-2 text-[12px] text-[#C8C8D2] hover:text-white transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#8E8E9B]" />
            <span>Add project</span>
          </button>

          <button
            onClick={() => {
              if (threads[0]) {
                selectThread(threads[0].id)
                setActiveSubTab('viewport')
              }
            }}
            className="h-[31px] px-3 rounded-[8px] bg-[#16161B] hover:bg-[#1E1E25] border border-white/[0.08] flex items-center gap-2 text-[12px] text-[#C8C8D2] hover:text-white transition-colors"
          >
            <Box className="w-3.5 h-3.5 text-[#8E8E9B]" />
            <span>Open Live Viewport</span>
          </button>

          <button
            onClick={() => {
              if (threads[0]) {
                selectThread(threads[0].id)
                setActiveSubTab('assets')
              }
            }}
            className="h-[31px] px-3 rounded-[8px] bg-[#16161B] hover:bg-[#1E1E25] border border-white/[0.08] flex items-center gap-2 text-[12px] text-[#C8C8D2] hover:text-white transition-colors"
          >
            <Layers className="w-3.5 h-3.5 text-[#8E8E9B]" />
            <span>Free CC0 Assets</span>
          </button>
        </div>
      </div>
    </div>
  )
}
