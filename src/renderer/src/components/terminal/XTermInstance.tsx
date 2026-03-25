/**
 * XTermInstance — renders a single terminal using xterm.js.
 *
 * This is the core component. Each pane in the layout gets one of these.
 * It handles:
 *   1. Creating the xterm.js Terminal object and mounting it to the DOM
 *   2. Loading the WebGL addon for fast rendering (falls back to canvas)
 *   3. Spawning a real shell process via the Electron main process
 *   4. Piping keyboard input → shell, and shell output → terminal display
 *   5. Auto-resizing when the pane size changes (via ResizeObserver)
 *   6. Cleaning up everything when the component unmounts
 */

import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { useTabStore } from '../../stores/tab-store'

interface XTermInstanceProps {
  terminalId: string
  isVisible: boolean
}

export function XTermInstance({ terminalId, isVisible }: XTermInstanceProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const terminalRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const updateTab = useTabStore((s) => s.updateTab)

  // Main setup effect — runs once when the component mounts
  useEffect(() => {
    if (!containerRef.current) return

    // Create the terminal with a dark Catppuccin Mocha theme
    const terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, monospace",
      theme: {
        background: '#1e1e2e',
        foreground: '#cdd6f4',
        cursor: '#f5e0dc',
        selectionBackground: '#585b7066',
        black: '#45475a',
        red: '#f38ba8',
        green: '#a6e3a1',
        yellow: '#f9e2af',
        blue: '#89b4fa',
        magenta: '#f5c2e7',
        cyan: '#94e2d5',
        white: '#bac2de',
        brightBlack: '#585b70',
        brightRed: '#f38ba8',
        brightGreen: '#a6e3a1',
        brightYellow: '#f9e2af',
        brightBlue: '#89b4fa',
        brightMagenta: '#f5c2e7',
        brightCyan: '#94e2d5',
        brightWhite: '#a6adc8'
      },
      scrollback: 10000,
      allowProposedApi: true
    })

    // FitAddon makes the terminal resize to fill its container
    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)

    // Mount the terminal to the DOM element
    terminal.open(containerRef.current)

    // Try the WebGL renderer for better performance.
    // If the GPU doesn't support it, xterm falls back to canvas automatically.
    try {
      const webglAddon = new WebglAddon()
      webglAddon.onContextLoss(() => webglAddon.dispose())
      terminal.loadAddon(webglAddon)
    } catch {
      // Canvas fallback is fine
    }

    terminalRef.current = terminal
    fitAddonRef.current = fitAddon

    // Wait one frame for the DOM layout to settle, then fit and spawn the shell
    requestAnimationFrame(() => {
      try {
        fitAddon.fit()
      } catch {
        // Container might not have dimensions yet
      }

      // Ask the main process to start a real shell (PowerShell/bash)
      window.electronAPI.pty
        .spawn({
          terminalId,
          cols: terminal.cols,
          rows: terminal.rows
        })
        .then(({ pid, shell }) => {
          // Update the tab with the actual shell name and process ID
          updateTab(terminalId, {
            pid,
            shell,
            title: shell.split(/[/\\]/).pop() || 'Terminal'
          })
        })
    })

    // Wire up two-way communication between the terminal and the shell:

    // 1. When the user types something → send it to the shell
    const inputDisposable = terminal.onData((data) => {
      window.electronAPI.pty.write(terminalId, data)
    })

    // 2. When the shell produces output → display it in the terminal
    const unsubData = window.electronAPI.pty.onData((id, data) => {
      if (id === terminalId) {
        terminal.write(data)
      }
    })

    // 3. When the shell process exits → show a message and mark the tab as dead
    const unsubExit = window.electronAPI.pty.onExit((id, exitCode) => {
      if (id === terminalId) {
        terminal.write(`\r\n\x1b[90m[Process exited with code ${exitCode}]\x1b[0m\r\n`)
        updateTab(terminalId, { isAlive: false })
      }
    })

    // Watch for container size changes (e.g., when panes are resized or split).
    // When the container changes size, re-fit the terminal and tell the shell
    // about the new dimensions so line wrapping works correctly.
    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        try {
          fitAddon.fit()
          window.electronAPI.pty.resize(terminalId, terminal.cols, terminal.rows)
        } catch {
          // Terminal might be disposing
        }
      })
    })
    resizeObserver.observe(containerRef.current)

    // Cleanup when the component unmounts (pane closed, etc.)
    return () => {
      inputDisposable.dispose()
      unsubData()
      unsubExit()
      resizeObserver.disconnect()
      terminal.dispose()
      terminalRef.current = null
      fitAddonRef.current = null
    }
  }, [terminalId, updateTab])

  // When visibility changes (e.g., analysis mode toggle in the future),
  // re-fit the terminal so it adjusts to the current container size
  useEffect(() => {
    if (isVisible && fitAddonRef.current) {
      requestAnimationFrame(() => {
        try {
          fitAddonRef.current?.fit()
        } catch {
          // ignore
        }
      })
    }
  }, [isVisible])

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        // When hidden (future: analysis mode), keep in DOM but invisible
        // so the terminal doesn't lose its state
        visibility: isVisible ? 'visible' : 'hidden',
        position: isVisible ? 'relative' : 'absolute'
      }}
    />
  )
}
