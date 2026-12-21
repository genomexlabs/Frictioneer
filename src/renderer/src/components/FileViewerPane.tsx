import React, { useMemo, useState } from 'react'
import { X, Copy, Check, ChevronRight, Folder } from 'lucide-react'
import { Tooltip } from './Tooltip'
import { FileLangIcon } from './FileLangIcon'

export interface InspectedFile {
  relativePath: string
  fullPath: string
  content: string
  previousContent?: string
  addedLines: number
  removedLines?: number
}

interface DiffRow {
  type: 'same' | 'add' | 'remove'
  text: string
  lineNum: number | ''
}

function computeLineDiff(prevText: string, nextText: string): DiffRow[] {
  const a = prevText.replace(/\r\n/g, '\n').split('\n')
  const b = nextText.replace(/\r\n/g, '\n').split('\n')
  // Guard very large files for instant UI rendering
  if (a.length * b.length > 260_000) {
    return b.map((text, idx) => ({ type: 'same', text, lineNum: idx + 1 }))
  }
  const m = a.length
  const n = b.length
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1]
    }
  }
  const out: DiffRow[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: b[j], lineNum: j + 1 })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'remove', text: a[i], lineNum: '' })
      i++
    } else {
      out.push({ type: 'add', text: b[j], lineNum: j + 1 })
      j++
    }
  }
  while (i < m) {
    out.push({ type: 'remove', text: a[i], lineNum: '' })
    i++
  }
  while (j < n) {
    out.push({ type: 'add', text: b[j], lineNum: j + 1 })
    j++
  }
  return out
}

const TOKEN_RE =
  /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|from|export|default|const|let|var|function|return|if|else|for|while|switch|case|break|async|await|try|catch|class|interface|type|extends|implements|public|private|protected|static|readonly|using|namespace|void|new|true|false|null|undefined|def|self|None|True|False)\b|\b\d+(?:\.\d+)?\b)/gm

const highlightLine = (line: string): React.ReactNode => {
  if (!line) return ' '
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index))
    }
    const token = match[0]
    let className = 'text-[#D6DCE8]'
    if (token.startsWith('//') || token.startsWith('#')) {
      className = 'text-[#6A7382] italic'
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      className = 'text-[#98C379]'
    } else if (/^\d/.test(token)) {
      className = 'text-[#D19A66]'
    } else {
      className = 'text-[#C678DD]'
    }
    parts.push(
      <span key={key++} className={className}>
        {token}
      </span>
    )
    lastIndex = TOKEN_RE.lastIndex
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex))
  }
  return parts
}

export const FileViewerPane: React.FC<{
  file: InspectedFile
  openFiles?: InspectedFile[]
  projectName?: string
  onSelectFile?: (file: InspectedFile) => void
  onCloseFile?: (relativePath: string) => void
  onClose: () => void
}> = ({ file, openFiles, projectName = 'FrictioneerRoot', onSelectFile, onCloseFile, onClose }) => {
  const [copied, setCopied] = useState(false)
  const [copiedPathIdx, setCopiedPathIdx] = useState<number | null>(null)
  const tabs = openFiles && openFiles.length > 0 ? openFiles : [file]
  const pathParts = file.relativePath.split(/[\\/]/).filter(Boolean)
  const lines = useMemo(() => (file.content || '').split('\n'), [file.content])
  const diffRows = useMemo<DiffRow[]>(() => {
    if (typeof file.previousContent === 'string') {
      if (file.previousContent.length === 0) {
        return lines.map((text, idx) => ({ type: 'add', text, lineNum: idx + 1 }))
      }
      return computeLineDiff(file.previousContent, file.content || '')
    }
    // Fallback for newly created files saved before previousContent tracking
    const isAllNew = file.addedLines > 0 && !(file.removedLines && file.removedLines > 0)
    return lines.map((text, idx) => ({
      type:
        text.startsWith('-') && !text.startsWith('---')
          ? 'remove'
          : isAllNew || (text.startsWith('+') && !text.startsWith('+++'))
          ? 'add'
          : 'same',
      text,
      lineNum: idx + 1
    }))
  }, [file.previousContent, file.content, file.addedLines, file.removedLines, lines])

  const handleCopy = () => {
    navigator.clipboard.writeText(file.content || '')
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  const handleBreadcrumbClick = (idx: number) => {
    const partial = idx < 0 ? projectName : pathParts.slice(0, idx + 1).join('/')
    navigator.clipboard?.writeText(partial).catch(() => {})
    setCopiedPathIdx(idx)
    setTimeout(() => setCopiedPathIdx(null), 1200)
  }

  return (
    <div
      className="h-full w-full flex flex-col select-text overflow-hidden"
      style={{ backgroundColor: '#0C0D10' }}
    >
      {/* Multi-File Tab Bar (each file has its own close X, zero Preview pill) */}
      <div
        className="h-[38px] px-2 flex items-center justify-between gap-2 border-b bg-[#121318] shrink-0 select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {tabs.map((tab) => {
            const name = tab.relativePath.split(/[\\/]/).pop() || tab.relativePath
            const isActive = tab.relativePath === file.relativePath
            return (
              <div
                key={tab.relativePath}
                onClick={() => onSelectFile?.(tab)}
                title={tab.relativePath}
                className={`group h-[27px] pl-2.5 pr-1.5 rounded-[7px] flex items-center gap-1.5 text-[12px] cursor-pointer transition-colors shrink-0 border ${
                  isActive
                    ? 'bg-[#20222A] text-[#F2F2F5] border-white/[0.11]'
                    : 'bg-transparent text-[#8B8D99] border-transparent hover:bg-white/[0.05] hover:text-[#E2E4EC]'
                }`}
              >
                <FileLangIcon fileName={name} className="w-[17px] h-[17px]" />
                <span className="max-w-[140px] truncate font-medium">{name}</span>
                <button
                  type="button"
                  title={`Close ${name}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (onCloseFile) onCloseFile(tab.relativePath)
                    else onClose()
                  }}
                  className="w-4 h-4 rounded flex items-center justify-center text-[#787884] hover:text-white hover:bg-white/[0.12] transition-colors shrink-0"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            )
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-mono text-[#646470] mr-1">{lines.length} lines</span>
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
          <Tooltip label="Close all files" side="bottom">
            <button
              onClick={onClose}
              className="w-6 h-6 rounded flex items-center justify-center text-[#848490] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Interactive Breadcrumb Bar */}
      <div
        className="h-[30px] px-3.5 flex items-center gap-1 border-b bg-[#0F1014] text-[11px] font-mono text-[#7C7C82] shrink-0 overflow-x-auto no-scrollbar select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => handleBreadcrumbClick(-1)}
          title="Click to copy project root name"
          className="px-1.5 py-0.5 rounded hover:bg-white/[0.06] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Folder className="w-3 h-3 shrink-0 opacity-75" />
          <span>{copiedPathIdx === -1 ? 'Copied' : projectName}</span>
        </button>
        {pathParts.map((part, idx) => (
          <React.Fragment key={idx}>
            <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
            <button
              type="button"
              onClick={() => handleBreadcrumbClick(idx)}
              title={`Click to copy path: ${pathParts.slice(0, idx + 1).join('/')}`}
              className={`px-1.5 py-0.5 rounded hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer ${
                idx === pathParts.length - 1 ? 'text-[#DFDFE6]' : ''
              }`}
            >
              {copiedPathIdx === idx ? 'Copied' : part}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Read-Only Line-Numbered Monospace Code Preview with Diff Bg Highlighting */}
      <div className="flex-1 overflow-auto py-3 font-mono text-[12px] leading-[1.6]">
        <table className="w-full border-collapse">
          <tbody>
            {diffRows.map((row, idx) => {
              const isAddedDiff = row.type === 'add'
              const isRemovedDiff = row.type === 'remove'
              const rowBg = isRemovedDiff
                ? 'bg-[#EF4444]/[0.16] hover:bg-[#EF4444]/[0.22]'
                : isAddedDiff
                ? 'bg-[#22C55E]/[0.14] hover:bg-[#22C55E]/[0.2]'
                : 'hover:bg-white/[0.025]'
              const gutterClass = isRemovedDiff
                ? 'text-[#FCA5A5] bg-[#EF4444]/[0.15] border-l-2 border-[#EF4444]'
                : isAddedDiff
                ? 'text-[#86EFAC] bg-[#22C55E]/[0.12] border-l-2 border-[#22C55E]'
                : 'text-[#4B4D5A] border-l-2 border-transparent'
              const marker = isRemovedDiff ? '-' : isAddedDiff ? '+' : ''
              return (
                <tr key={idx} className={rowBg}>
                  <td
                    className={`select-none text-right pr-3 pl-2.5 w-[50px] align-top ${gutterClass}`}
                  >
                    {row.lineNum}
                  </td>
                  <td className="select-none w-[16px] text-center align-top font-bold opacity-85">
                    {marker && (
                      <span className={isRemovedDiff ? 'text-[#F87171]' : 'text-[#4ADE80]'}>
                        {marker}
                      </span>
                    )}
                  </td>
                  <td className="pr-4 whitespace-pre text-[#D6DCE8]">{highlightLine(row.text)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
