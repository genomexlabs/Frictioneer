import { spawn, ChildProcess } from 'child_process'
import { BrowserWindow } from 'electron'
import { existsSync, mkdirSync } from 'fs'

export class TerminalManager {
  private activeProc: ChildProcess | null = null

  runCommand(window: BrowserWindow, command: string, cwd: string): { pid: number | undefined } {
    if (this.activeProc) {
      try {
        this.activeProc.kill()
      } catch {
        // ignore
      }
      this.activeProc = null
    }

    if (!existsSync(cwd)) {
      mkdirSync(cwd, { recursive: true })
    }

    const shell = process.platform === 'win32' ? 'powershell.exe' : 'bash'
    const args =
      process.platform === 'win32'
        ? ['-NoLogo', '-NoProfile', '-Command', command]
        : ['-c', command]

    const proc = spawn(shell, args, { cwd, env: process.env })
    this.activeProc = proc

    window.webContents.send('terminal:output', {
      type: 'cmd',
      text: `PS ${cwd}> ${command}\n`
    })

    proc.stdout.on('data', (chunk: Buffer) => {
      window.webContents.send('terminal:output', {
        type: 'stdout',
        text: chunk.toString('utf-8')
      })
    })

    proc.stderr.on('data', (chunk: Buffer) => {
      window.webContents.send('terminal:output', {
        type: 'stderr',
        text: chunk.toString('utf-8')
      })
    })

    proc.on('close', (code) => {
      if (this.activeProc === proc) this.activeProc = null
      window.webContents.send('terminal:output', {
        type: 'exit',
        text: `[process exited with code ${code ?? 0}]\n`
      })
    })

    return { pid: proc.pid }
  }

  killActive(): void {
    if (this.activeProc) {
      try {
        this.activeProc.kill()
      } catch {
        // ignore
      }
      this.activeProc = null
    }
  }
}
