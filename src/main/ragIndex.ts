import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, extname } from 'path'

export interface RagChunk {
  id: string
  relativePath: string
  startLine: number
  endLine: number
  symbols: string[]
  content: string
  tokens: Map<string, number>
  length: number
}

export interface RagSearchHit {
  relativePath: string
  startLine: number
  endLine: number
  score: number
  symbols: string[]
  snippet: string
}

const INDEXABLE_EXTS = new Set([
  '.cs',
  '.asmdef',
  '.shader',
  '.hlsl',
  '.cginc',
  '.compute',
  '.json',
  '.md',
  '.txt',
  '.ts',
  '.tsx',
  '.js',
  '.py',
  '.uxml',
  '.uss'
])

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'Library',
  'Temp',
  'Obj',
  'obj',
  'bin',
  'Logs',
  'UserSettings',
  'Build',
  'Builds',
  'dist',
  'out',
  '.vs',
  '.idea'
])

function tokenize(text: string): string[] {
  // Split camelCase / PascalCase / snake_case identifiers so "PlayerCombatMotor" matches "combat" & "motor"
  const expanded = text.replace(/([a-z])([A-Z])/g, '$1 $2')
  return (expanded.toLowerCase().match(/[a-z0-9_]{2,}/g) || []).filter((t) => t.length <= 48)
}

function extractSymbols(text: string): string[] {
  const symbols = new Set<string>()
  const patterns = [
    /\b(?:class|struct|interface|enum|record)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    /\bnamespace\s+([A-Za-z_][A-Za-z0-9_.]*)/g,
    /\b(?:public|private|protected|internal)\s+(?:static\s+|override\s+|virtual\s+|async\s+|sealed\s+)*[A-Za-z0-9_<>,\[\]]+\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g,
    /"name"\s*:\s*"([^"]+)"/g
  ]
  for (const re of patterns) {
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      if (m[1]) symbols.add(m[1])
    }
  }
  return Array.from(symbols).slice(0, 24)
}

export class LocalCodebaseRAG {
  private rootDir = ''
  private chunks: RagChunk[] = []
  private docFreq = new Map<string, number>()
  private avgDocLen = 1
  private lastIndexedAt = 0

  public indexDirectory(rootDir: string, force = false): { files: number; chunks: number } {
    if (!rootDir || !existsSync(rootDir)) {
      this.chunks = []
      return { files: 0, chunks: 0 }
    }
    const now = Date.now()
    if (!force && this.rootDir === rootDir && now - this.lastIndexedAt < 8000 && this.chunks.length > 0) {
      return { files: new Set(this.chunks.map((c) => c.relativePath)).size, chunks: this.chunks.length }
    }

    this.rootDir = rootDir
    this.chunks = []
    this.docFreq.clear()

    const files: string[] = []
    const walk = (dir: string, depth: number) => {
      if (depth > 8 || files.length > 400) return
      let entries
      try {
        entries = readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
            walk(join(dir, entry.name), depth + 1)
          }
        } else if (entry.isFile()) {
          const ext = extname(entry.name).toLowerCase()
          if (INDEXABLE_EXTS.has(ext)) {
            const full = join(dir, entry.name)
            try {
              const st = statSync(full)
              if (st.size <= 256 * 1024) files.push(full)
            } catch {
              // skip unreadable file
            }
          }
        }
      }
    }

    walk(rootDir, 0)

    const CHUNK_LINES = 65
    const OVERLAP_LINES = 12

    for (const fullPath of files) {
      let raw = ''
      try {
        raw = readFileSync(fullPath, 'utf-8')
      } catch {
        continue
      }
      const rel = relative(rootDir, fullPath).replace(/\\/g, '/')
      const lines = raw.split(/\r?\n/)

      for (let start = 0; start < lines.length; start += CHUNK_LINES - OVERLAP_LINES) {
        const end = Math.min(lines.length, start + CHUNK_LINES)
        const slice = lines.slice(start, end).join('\n')
        if (!slice.trim()) continue

        const symbols = extractSymbols(slice)
        const tokenArr = tokenize(rel + ' ' + symbols.join(' ') + ' ' + slice)
        const tf = new Map<string, number>()
        for (const t of tokenArr) {
          tf.set(t, (tf.get(t) || 0) + 1)
        }
        for (const t of tf.keys()) {
          this.docFreq.set(t, (this.docFreq.get(t) || 0) + 1)
        }

        this.chunks.push({
          id: `${rel}:${start + 1}-${end}`,
          relativePath: rel,
          startLine: start + 1,
          endLine: end,
          symbols,
          content: slice,
          tokens: tf,
          length: tokenArr.length
        })
        if (end >= lines.length) break
      }
    }

    const totalLen = this.chunks.reduce((acc, c) => acc + c.length, 0)
    this.avgDocLen = Math.max(1, totalLen / Math.max(1, this.chunks.length))
    this.lastIndexedAt = now

    return { files: files.length, chunks: this.chunks.length }
  }

  public search(rootDir: string, query: string, topK = 6): RagSearchHit[] {
    this.indexDirectory(rootDir)
    if (this.chunks.length === 0) return []

    const qTokens = tokenize(query)
    if (qTokens.length === 0) return []

    const N = this.chunks.length
    const k1 = 1.5
    const b = 0.75
    const qLower = query.toLowerCase()

    const scored: RagSearchHit[] = []
    for (const chunk of this.chunks) {
      let score = 0
      for (const qt of qTokens) {
        const tf = chunk.tokens.get(qt) || 0
        if (tf === 0) continue
        const df = this.docFreq.get(qt) || 1
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5))
        const denom = tf + k1 * (1 - b + b * (chunk.length / this.avgDocLen))
        score += idf * ((tf * (k1 + 1)) / denom)
      }

      // Symbol & filename exact/prefix boost
      if (chunk.relativePath.toLowerCase().includes(qLower)) score += 3.5
      for (const sym of chunk.symbols) {
        if (sym.toLowerCase().includes(qLower)) score += 2.8
      }

      if (score > 0.05) {
        scored.push({
          relativePath: chunk.relativePath,
          startLine: chunk.startLine,
          endLine: chunk.endLine,
          score: Number(score.toFixed(2)),
          symbols: chunk.symbols.slice(0, 8),
          snippet: chunk.content.slice(0, 650)
        })
      }
    }

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, topK)
  }

  public getProjectTreeSummary(rootDir: string, maxFiles = 50): string[] {
    this.indexDirectory(rootDir)
    const unique = Array.from(new Set(this.chunks.map((c) => c.relativePath)))
    return unique.slice(0, maxFiles)
  }
}

export const codebaseRAG = new LocalCodebaseRAG()
