import { ipcMain, BrowserWindow } from 'electron'
import { IPC } from '../shared/ipc-channels'
import { PtyManager } from './pty-manager'

export function registerIpcHandlers(
  ptyManager: PtyManager,
  getMainWindow: () => BrowserWindow | null
): void {
  ipcMain.handle(
    IPC.PTY_SPAWN,
    async (
      _event,
      args: { terminalId: string; shell?: string; cwd?: string; cols?: number; rows?: number }
    ) => {
      const result = ptyManager.spawn(args.terminalId, {
        shell: args.shell,
        cwd: args.cwd,
        cols: args.cols,
        rows: args.rows
      })

      const win = getMainWindow()

      // Forward PTY data to renderer
      ptyManager.onData(args.terminalId, (data) => {
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.PTY_DATA, args.terminalId, data)
        }
      })

      // Forward PTY exit to renderer
      ptyManager.onExit(args.terminalId, ({ exitCode }) => {
        if (win && !win.isDestroyed()) {
          win.webContents.send(IPC.PTY_EXIT, args.terminalId, exitCode)
        }
      })

      return result
    }
  )

  ipcMain.on(IPC.PTY_WRITE, (_event, terminalId: string, data: string) => {
    ptyManager.write(terminalId, data)
  })

  ipcMain.on(IPC.PTY_RESIZE, (_event, terminalId: string, cols: number, rows: number) => {
    ptyManager.resize(terminalId, cols, rows)
  })

  ipcMain.on(IPC.PTY_KILL, (_event, terminalId: string) => {
    ptyManager.kill(terminalId)
  })

  ipcMain.handle(IPC.SHELL_DETECT, async () => {
    return [{ name: 'Default', path: ptyManager.getDefaultShell() }]
  })
}
