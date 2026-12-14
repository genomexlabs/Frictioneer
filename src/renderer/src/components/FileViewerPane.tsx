import React, { useState } from 'react'
import { FileCode2, X, Copy, Check, ChevronRight, Folder } from 'lucide-react'
import { Tooltip } from './Tooltip'

export interface InspectedFile {
  relativePath: string
  fullPath: string
  content: string
  addedLines: number
}

export const FileViewerPane: React.FC<{
  file: InspectedFile
  projectName?: string
  onClose: () => void
}> = ({ file, projectName = 'FrictioneerRoot', onClose }) => {
  const [copied, setCopied] = useState(false)
  const fileName = file.relativePath.split('/').pop() || file.relativePath
  const pathParts = file.relativePath.split('/')
  const lines = file.content.split('\n')

  const handleCopy = () => {
    navigator.clipboard.writeText(file.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div
      className="h-full w-full flex flex-col select-text overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top File Tab Bar */}
      <div
        className="h-[38px] px-3 flex items-center justify-between border-b bg-[#111112] shrink-0 select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
          <span className="text-[12.5px] font-medium text-[#ECECEF] truncate">{fileName}</span>
          <Tooltip label="Close file" side="bottom">
            <button
              onClick={onClose}
              className="w-5 h-5 rounded flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </Tooltip>
        </div>

        <div className="flex items-center gap-1">
          <Tooltip label={copied ? 'Copied' : 'Copy file'} side="bottom">
            <button
              onClick={handleCopy}
              className="w-6 h-6 rounded flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Breadcrumb Bar */}
      <div
        className="h-[30px] px-3.5 flex items-center gap-1.5 border-b bg-[#0E0E0F] text-[11px] font-mono text-[#7C7C82] shrink-0 overflow-x-auto no-scrollbar select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Folder className="w-3 h-3 shrink-0 opacity-70" />
        <span>{projectName}</span>
        {pathParts.map((part, idx) => (
          <React.Fragment key={idx}>
            <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
            <span className={idx === pathParts.length - 1 ? 'text-[#DFDFE6]' : ''}>{part}</span>
          </React.Fragment>
        ))}
      </div>

      {/* Line-Numbered Monospace Code Viewer */}
      <div className="flex-1 overflow-auto py-3 font-mono text-[12px] leading-[1.6]">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-white/[0.025]">
                <td className="select-none text-right pr-4 pl-3 text-[#52525E] w-[44px] align-top">
                  {idx + 1}
                </td>
                <td className="pr-4 whitespace-pre text-[#D6DCE8]">{line || ' '}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
