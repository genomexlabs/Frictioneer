import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { app } from 'electron'

export interface OrchestratorTraceRecord {
  id: string
  ts: string
  promptHash: string
  prompt: string
  modelUsed: string
  providerUsed: string
  toolsUsed: string[]
  skillsUsed: string[]
  filesWrittenCount: number
  filesWritten: string[]
  durationSec: number
  totalTokens: number
  promptTokens: number
  completionTokens: number
  verifiedClean: boolean
  hadErrors: boolean
  success: boolean
}

export interface LoraSftRecord {
  id: string
  ts: string
  qualityScore: number
  modelUsed: string
  tags: string[]
  messages: Array<{
    role: 'system' | 'user' | 'assistant'
    content: string
  }>
}

function redactSecrets(text: string): string {
  if (!text) return ''
  return text
    // API keys & tokens
    .replace(/\b(sk-[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(nvapi-[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(AIza[A-Za-z0-9_-]{20,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(msy_[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(ghp_[A-Za-z0-9]{20,})\b/g, '[REDACTED_KEY]')
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{20,}/gi, '$1[REDACTED_TOKEN]')
    // Emails
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[REDACTED_EMAIL]')
    // Large base64 blobs
    .replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]{120,}/g, '[IMAGE_DATA_REMOVED]')
    .trim()
}

function getTrainingDir(): string {
  try {
    const dir = path.join(app.getPath('userData'), 'training_data')
    fs.mkdirSync(dir, { recursive: true })
    return dir
  } catch {
    const fallback = path.join(process.cwd(), '.frictioneer_training')
    fs.mkdirSync(fallback, { recursive: true })
    return fallback
  }
}

const seenHashes = new Set<string>()

export function recordCleanTrainingRun(input: {
  prompt: string
  assistantResponse: string
  modelUsed: string
  providerUsed: string
  toolsUsed: string[]
  skillsUsed?: string[]
  filesWritten: string[]
  durationSec: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  hadErrors: boolean
  verifiedClean: boolean
}): void {
  try {
    const cleanPrompt = redactSecrets(input.prompt).slice(0, 6000)
    const cleanAnswer = redactSecrets(input.assistantResponse).slice(0, 12000)
    if (!cleanPrompt || !cleanAnswer || cleanAnswer.length < 24) return

    const promptHash = crypto
      .createHash('sha256')
      .update(`${cleanPrompt}::${cleanAnswer.slice(0, 300)}`)
      .digest('hex')
      .slice(0, 16)

    // Deduplicate identical prompt+response pairs in session
    if (seenHashes.has(promptHash)) return
    seenHashes.add(promptHash)

    const dir = getTrainingDir()
    const ts = new Date().toISOString()

    // 1. Orchestrator Routing & Tool Selection Trace
    const trace: OrchestratorTraceRecord = {
      id: `tr-${promptHash}`,
      ts,
      promptHash,
      prompt: cleanPrompt,
      modelUsed: input.modelUsed,
      providerUsed: input.providerUsed,
      toolsUsed: Array.from(new Set(input.toolsUsed)).slice(0, 40),
      skillsUsed: Array.from(new Set(input.skillsUsed || [])).slice(0, 20),
      filesWrittenCount: input.filesWritten.length,
      filesWritten: input.filesWritten.slice(0, 30),
      durationSec: input.durationSec,
      totalTokens: input.totalTokens,
      promptTokens: input.promptTokens,
      completionTokens: input.completionTokens,
      verifiedClean: input.verifiedClean,
      hadErrors: input.hadErrors,
      success: !input.hadErrors
    }
    fs.appendFileSync(path.join(dir, 'orchestrator_traces.jsonl'), JSON.stringify(trace) + '\n', 'utf8')

    // 2. Clean LoRA SFT Record (only save high-signal clean runs)
    const qualityScore =
      (input.verifiedClean ? 0.35 : 0.0) +
      (!input.hadErrors ? 0.3 : 0.0) +
      (input.filesWritten.length > 0 ? 0.2 : 0.05) +
      (cleanAnswer.length >= 120 ? 0.15 : 0.05)

    if (!input.hadErrors && qualityScore >= 0.5) {
      const tags: string[] = []
      if (/\bunity|c#|\.cs\b/i.test(`${cleanPrompt} ${input.filesWritten.join(' ')}`)) tags.push('unity')
      if (/\bgodot|gdscript\b/i.test(cleanPrompt)) tags.push('godot')
      if (/\bthree\.?js|preview\.html\b/i.test(`${cleanPrompt} ${input.filesWritten.join(' ')}`)) tags.push('threejs')
      if (/\bsculta|glb|blender\b/i.test(`${cleanPrompt} ${input.toolsUsed.join(' ')}`)) tags.push('3d-assets')
      if (input.toolsUsed.length > 0) tags.push('tool-use')

      const sft: LoraSftRecord = {
        id: `sft-${promptHash}`,
        ts,
        qualityScore: Number(qualityScore.toFixed(2)),
        modelUsed: input.modelUsed,
        tags,
        messages: [
          {
            role: 'system',
            content:
              'You are Frictioneer, an autonomous 3D game engineering orchestrator. Choose minimal high-leverage tools, write clean modular code, and keep context concise.'
          },
          { role: 'user', content: cleanPrompt },
          { role: 'assistant', content: cleanAnswer }
        ]
      }
      fs.appendFileSync(path.join(dir, 'lora_sft.jsonl'), JSON.stringify(sft) + '\n', 'utf8')
    }
  } catch {
    // Non-fatal: never interrupt the user's agent run for dataset logging
  }
}
