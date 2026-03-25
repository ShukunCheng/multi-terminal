import * as pty from 'node-pty'
import { IPty } from 'node-pty'
import os from 'os'

interface PtyInstance {
  pty: IPty
  pid: number
  shell: string
}

export class PtyManager {
  private instances = new Map<string, PtyInstance>()

  getDefaultShell(): string {
    if (os.platform() === 'win32') {
      // Prefer PowerShell 7 (pwsh) — it supports modern syntax like &&
      // Fall back to old powershell.exe if pwsh isn't installed
      try {
        require('child_process').execSync('where pwsh.exe', { stdio: 'ignore' })
        return 'pwsh.exe'
      } catch {
        return 'powershell.exe'
      }
    }
    return process.env.SHELL || '/bin/bash'
  }

  spawn(
    terminalId: string,
    options?: { shell?: string; cwd?: string; cols?: number; rows?: number }
  ): { pid: number; shell: string } {
    const shell = options?.shell || this.getDefaultShell()
    const cwd = options?.cwd || os.homedir()
    const cols = options?.cols || 80
    const rows = options?.rows || 24

    const shellArgs = os.platform() === 'win32' ? [] : ['--login']

    const ptyProcess = pty.spawn(shell, shellArgs, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env: process.env as Record<string, string>,
      useConpty: os.platform() === 'win32'
    })

    this.instances.set(terminalId, {
      pty: ptyProcess,
      pid: ptyProcess.pid,
      shell
    })

    return { pid: ptyProcess.pid, shell }
  }

  write(terminalId: string, data: string): void {
    const instance = this.instances.get(terminalId)
    if (instance) {
      instance.pty.write(data)
    }
  }

  resize(terminalId: string, cols: number, rows: number): void {
    const instance = this.instances.get(terminalId)
    if (instance) {
      try {
        instance.pty.resize(cols, rows)
      } catch {
        // PTY may have exited
      }
    }
  }

  kill(terminalId: string): void {
    const instance = this.instances.get(terminalId)
    if (instance) {
      instance.pty.kill()
      this.instances.delete(terminalId)
    }
  }

  onData(terminalId: string, callback: (data: string) => void): void {
    const instance = this.instances.get(terminalId)
    if (instance) {
      instance.pty.onData(callback)
    }
  }

  onExit(
    terminalId: string,
    callback: (exitCode: { exitCode: number; signal?: number }) => void
  ): void {
    const instance = this.instances.get(terminalId)
    if (instance) {
      instance.pty.onExit(callback)
    }
  }

  killAll(): void {
    for (const [id] of this.instances) {
      this.kill(id)
    }
  }
}
