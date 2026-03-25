import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc-channels'

export interface ElectronAPI {
  pty: {
    spawn(opts: {
      terminalId: string
      shell?: string
      cwd?: string
      cols?: number
      rows?: number
    }): Promise<{ pid: number; shell: string }>
    write(terminalId: string, data: string): void
    resize(terminalId: string, cols: number, rows: number): void
    kill(terminalId: string): void
    onData(callback: (terminalId: string, data: string) => void): () => void
    onExit(callback: (terminalId: string, exitCode: number) => void): () => void
  }
  shell: {
    detect(): Promise<{ name: string; path: string }[]>
  }
}

const api: ElectronAPI = {
  pty: {
    spawn: (opts) => ipcRenderer.invoke(IPC.PTY_SPAWN, opts),

    write: (terminalId, data) => ipcRenderer.send(IPC.PTY_WRITE, terminalId, data),

    resize: (terminalId, cols, rows) => ipcRenderer.send(IPC.PTY_RESIZE, terminalId, cols, rows),

    kill: (terminalId) => ipcRenderer.send(IPC.PTY_KILL, terminalId),

    onData: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, terminalId: string, data: string) =>
        callback(terminalId, data)
      ipcRenderer.on(IPC.PTY_DATA, listener)
      return () => ipcRenderer.removeListener(IPC.PTY_DATA, listener)
    },

    onExit: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, terminalId: string, exitCode: number) =>
        callback(terminalId, exitCode)
      ipcRenderer.on(IPC.PTY_EXIT, listener)
      return () => ipcRenderer.removeListener(IPC.PTY_EXIT, listener)
    }
  },
  shell: {
    detect: () => ipcRenderer.invoke(IPC.SHELL_DETECT)
  }
}

contextBridge.exposeInMainWorld('electronAPI', api)
