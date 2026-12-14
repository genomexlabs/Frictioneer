import React, { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import type { WrittenFileRecord } from '../store/useStudioStore'

// Strip emojis cleanly so zero emojis ever appear in rendered output
function stripEmojis(str: string): string {
  return str
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[ \t]{2,}/g, ' ')
}

function findMatchingFile(
  tokenText: string,
  writtenFiles?: WrittenFileRecord[]
): WrittenFileRecord | undefined {
  if (!writtenFiles || writtenFiles.length === 0) return undefined
  const norm = tokenText.trim().replace(/\\/g, '/').toLowerCase()
  return writtenFiles.find((wf) => {
    const rel = wf.relativePath.replace(/\\/g, '/').toLowerCase()
    const base = rel.split('/').pop() || rel
    return rel === norm || base === norm || rel.endsWith('/' + norm)
  })
}

function renderInline(
  text: string,
  writtenFiles?: WrittenFileRecord[],
  onOpenFile?: (file: WrittenFileRecord) => void
): React.ReactNode[] {
  const clean = stripEmojis(text)
  const nodes: React.ReactNode[] = []
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = pattern.exec(clean)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(clean.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1)
      const matchedFile = findMatchingFile(inner, writtenFiles)
      if (matchedFile && onOpenFile) {
        nodes.push(
          <button
            type="button"
            key={key++}
            onClick={() => onOpenFile(matchedFile)}
            className="inline font-mono text-[12.5px] text-[#5EEAD4] underline decoration-[#2B948B]/55 hover:decoration-[#5EEAD4] hover:text-[#99F6E4] transition-colors cursor-pointer"
          >
            {inner}
          </button>
        )
      } else {
        nodes.push(
          <code
            key={key++}
            className="px-1.5 py-[1px] rounded-[5px] bg-[#1D1D20] border border-white/[0.07] font-mono text-[12px] text-[#D8DEE9]"
          >
            {inner}
          </code>
        )
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-[#F4F4F7]">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-[#D8D8E2]">
          {token.slice(1, -1)}
        </em>
      )
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < clean.length) {
    nodes.push(clean.slice(lastIndex))
  }
  return nodes
}

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false)
  const label = lang.replace(/^file:/, '') || 'code'

  return (
    <div className="my-2.5 rounded-[9px] overflow-hidden border border-white/[0.08] bg-[#0C0C10]">
      <div className="h-[30px] px-3 flex items-center justify-between bg-[#14141A] border-b border-white/[0.06] text-[11px] font-mono text-[#8E8E9B]">
        <span className="truncate">{label}</span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code)
            setCopied(true)
            setTimeout(() => setCopied(false), 1200)
          }}
          className="flex items-center gap-1 text-[#8E8E9B] hover:text-white transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[#4ADE80]" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-[12px] leading-relaxed text-[#D8DEE9]">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export const MarkdownText: React.FC<{
  content: string
  writtenFiles?: WrittenFileRecord[]
  onOpenFile?: (file: WrittenFileRecord) => void
}> = ({ content, writtenFiles, onOpenFile }) => {
  const cleaned = stripEmojis(content)
  const segments: Array<{ kind: 'text' | 'code'; lang?: string; body: string }> = []
  const fenceRegex = /```([^\r\n]*)\r?\n([\s\S]*?)```/g
  let last = 0
  let m: RegExpExecArray | null

  while ((m = fenceRegex.exec(cleaned)) !== null) {
    if (m.index > last) {
      segments.push({ kind: 'text', body: cleaned.slice(last, m.index) })
    }
    segments.push({ kind: 'code', lang: m[1].trim(), body: m[2].trimEnd() })
    last = fenceRegex.lastIndex
  }
  if (last < cleaned.length) {
    segments.push({ kind: 'text', body: cleaned.slice(last) })
  }

  return (
    <div className="space-y-2 text-[13.5px] text-[#E4E4EC] leading-[1.6]">
      {segments.map((seg, idx) => {
        if (seg.kind === 'code') {
          return <CodeBlock key={idx} lang={seg.lang || ''} code={seg.body} />
        }

        const lines = seg.body.split(/\r?\n/)
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((rawLine, li) => {
              const line = rawLine.trimEnd()
              if (!line.trim()) return <div key={li} className="h-1" />

              if (line.startsWith('### ')) {
                return (
                  <h4 key={li} className="text-[13.5px] font-semibold text-[#F4F4F7] pt-1">
                    {renderInline(line.slice(4), writtenFiles, onOpenFile)}
                  </h4>
                )
              }
              if (line.startsWith('## ')) {
                return (
                  <h3 key={li} className="text-[14.5px] font-semibold text-[#F4F4F7] pt-1.5">
                    {renderInline(line.slice(3), writtenFiles, onOpenFile)}
                  </h3>
                )
              }
              if (line.startsWith('# ')) {
                return (
                  <h2 key={li} className="text-[16px] font-semibold text-[#F4F4F7] pt-1.5">
                    {renderInline(line.slice(2), writtenFiles, onOpenFile)}
                  </h2>
                )
              }

              const bullet = line.match(/^\s*[-*•]\s+(.*)$/)
              if (bullet) {
                return (
                  <div key={li} className="flex items-start gap-2 pl-1">
                    <span className="text-[#6E6E7C] mt-[2px]">•</span>
                    <span className="flex-1">
                      {renderInline(bullet[1], writtenFiles, onOpenFile)}
                    </span>
                  </div>
                )
              }

              const numbered = line.match(/^\s*(\d+)\.\s+(.*)$/)
              if (numbered) {
                return (
                  <div key={li} className="flex items-start gap-2 pl-1">
                    <span className="text-[#787886] font-mono text-[12px] mt-[1px]">
                      {numbered[1]}.
                    </span>
                    <span className="flex-1">
                      {renderInline(numbered[2], writtenFiles, onOpenFile)}
                    </span>
                  </div>
                )
              }

              return <p key={li}>{renderInline(line, writtenFiles, onOpenFile)}</p>
            })}
          </div>
        )
      })}
    </div>
  )
}
