import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface ProjectMemoryUpdate {
  promptSummary: string
  writtenFiles: string[]
  exportedModels?: string[]
  referenceRepos?: string[]
  routingSummary?: string
  notes?: string
}

const AGENTS_MD_HEADER = (projectName: string) => `# AGENTS.md — ${projectName} Project Knowledge Base

> Auto-maintained by Frictioneer IDE. Every agent turn reads this file to stay grounded on exact file paths, Blender scenes, exported models, open-source references, and design decisions without hallucinating.

## Project Overview
- **Project:** ${projectName}
- **Engine Target:** Unity 6 (URP / PhysX 5 / CoACD) + Headless Blender 4.x Pipeline

## Key Conventions
- Metric scale: 1 Blender unit = 1 meter = 1 Unity unit (\`-Z Forward, Y Up\`).
- Save iterative Blender scenes in \`BlenderScenes/*.blend\` and export Unity-ready assets to \`Assets/Models/\`.
- Follow AAA Unity 6 rules: ScriptableObject EventChannels, Zero-GC \`FixedUpdate\`, \`rb.linearVelocity\`, \`FindFirstObjectByType\`.

## Tracked Project State & Update Log
`

/**
 * Ensures `<projectRoot>/AGENTS.md` exists and returns its latest contents
 * (capped to stay token-efficient while preserving recent updates).
 */
export function ensureAndReadProjectMemory(
  projectRoot: string,
  projectName: string
): { filePath: string; content: string } {
  if (!existsSync(projectRoot)) {
    mkdirSync(projectRoot, { recursive: true })
  }
  const filePath = join(projectRoot, 'AGENTS.md')
  if (!existsSync(filePath)) {
    writeFileSync(filePath, AGENTS_MD_HEADER(projectName || 'FrictioneerProject'), 'utf-8')
  }
  const raw = readFileSync(filePath, 'utf-8')
  // Keep header + latest ~3800 chars so long histories never blow up context window
  if (raw.length <= 4200) {
    return { filePath, content: raw }
  }
  const head = raw.slice(0, 900)
  const tail = raw.slice(-3200)
  return {
    filePath,
    content: `${head}\n\n... [older log entries trimmed for token efficiency] ...\n\n${tail}`
  }
}

/**
 * Appends a concise, structured update entry to `<projectRoot>/AGENTS.md`
 * whenever files, models, or architectural decisions change.
 */
export function appendProjectMemoryUpdate(
  projectRoot: string,
  projectName: string,
  update: ProjectMemoryUpdate
): string {
  const { filePath } = ensureAndReadProjectMemory(projectRoot, projectName)
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC'

  const lines: string[] = [
    `\n### [${stamp}] ${update.promptSummary.replace(/\s+/g, ' ').slice(0, 110)}`
  ]
  if (update.routingSummary) {
    lines.push(`- **Pipeline Route:** ${update.routingSummary}`)
  }
  if (update.writtenFiles.length > 0) {
    const unique = Array.from(new Set(update.writtenFiles)).slice(0, 20)
    lines.push(`- **Files Updated:** ${unique.map((f) => `\`${f}\``).join(', ')}`)
  }
  if (update.exportedModels && update.exportedModels.length > 0) {
    const unique = Array.from(new Set(update.exportedModels)).slice(0, 12)
    lines.push(`- **3D Models / Scenes:** ${unique.map((f) => `\`${f}\``).join(', ')}`)
  }
  if (update.referenceRepos && update.referenceRepos.length > 0) {
    lines.push(`- **Open-Source Refs:** ${update.referenceRepos.join(', ')}`)
  }
  if (update.notes) {
    lines.push(`- **Notes:** ${update.notes.slice(0, 260)}`)
  }

  const current = readFileSync(filePath, 'utf-8')
  const updated = current.trimEnd() + '\n' + lines.join('\n') + '\n'
  writeFileSync(filePath, updated, 'utf-8')
  return filePath
}
