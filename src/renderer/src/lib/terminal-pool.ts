/**
 * Terminal Pool — keeps xterm.js instances alive across React mount/unmount cycles.
 *
 * PROBLEM:
 *   When you drag sidebar entries to merge them, React unmounts the old
 *   XTermInstance components and mounts new ones. This would kill the terminal
 *   and spawn a new shell — losing all your scrollback and state.
 *
 * SOLUTION:
 *   This pool owns the xterm.js Terminal objects. They live here permanently.
 *   XTermInstance components "borrow" a terminal's DOM element by moving it
 *   into their container div. When the component unmounts, the DOM element
 *   moves back to a hidden holding area. The terminal keeps running.
 *
 * HOW IT WORKS:
 *   1. XTermInstance calls pool.acquire(terminalId, containerDiv)
 *      → If this terminal exists in the pool, its DOM element is moved into containerDiv
 *      → If it's new, a Terminal is created, opened, and a PTY is spawned
 *   2. XTermInstance unmounts → calls pool.release(terminalId)
 *      → The DOM element is moved back to the hidden holding div
 *      → The Terminal and PTY keep running
 *   3. pool.destroy(terminalId) is called only when the tab is actually closed
 *      → Terminal is disposed, PTY is killed
 */

import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'

// One entry per terminal in the pool
interface PoolEntry {
  terminal: Terminal
  fitAddon: FitAddon
  // The div that xterm.js renders into (created once, never destroyed until pool.destroy)
  element: HTMLDivElement
  // Whether the PTY has already been spawned (so we don't spawn twice)
  ptySpawned: boolean
  // IPC cleanup functions
  cleanups: Array<() => void>
  // Claude Code detection state
  claudeDetected: boolean
  recentOutput: string
}

// Hidden div that holds terminal elements when they're not visible in any pane
let holdingArea: HTMLDivElement | null = null

function getHoldingArea(): HTMLDivElement {
  if (!holdingArea) {
    holdingArea = document.createElement('div')
    holdingArea.style.position = 'absolute'
    holdingArea.style.left = '-9999px'
    holdingArea.style.top = '-9999px'
    holdingArea.style.width = '1px'
    holdingArea.style.height = '1px'
    holdingArea.style.overflow = 'hidden'
    document.body.appendChild(holdingArea)
  }
  return holdingArea
}

const pool = new Map<string, PoolEntry>()

// Terminal theme (claude-esp inspired)
const THEME = {
  background: '#1f2937',
  foreground: '#f9fafb',
  cursor: '#a78bfa',
  selectionBackground: '#4b556366',
  black: '#374151',
  red: '#ef4444',
  green: '#10b981',
  yellow: '#f59e0b',
  blue: '#60a5fa',
  magenta: '#a78bfa',
  cyan: '#6ee7b7',
  white: '#d1d5db',
  brightBlack: '#6b7280',
  brightRed: '#f87171',
  brightGreen: '#6ee7b7',
  brightYellow: '#fcd34d',
  brightBlue: '#93c5fd',
  brightMagenta: '#c4b5fd',
  brightCyan: '#a7f3d0',
  brightWhite: '#f9fafb'
}

// Claude Code detection patterns
const CLAUDE_START_PATTERNS = [
  /claude\s*code/i,
  /claude\s*>/i,
  /\u256D/, // ╭
  /Tips:.*\/help/i,
  /\bclaude\b.*\bsonnet\b/i,
  /\bclaude\b.*\bopus\b/i,
  /\bclaude\b.*\bhaiku\b/i
]

// Patterns that mean Claude Code has exited.
// We look for Claude's exit messages AND shell prompts returning.
// Checked against ANSI-stripped text from the last few lines of output.
const CLAUDE_EXIT_PATTERNS = [
  /Goodbye!/i, // Claude Code prints "Goodbye!" on /exit
  /exited with/, // "exited with code 0" etc.
  // PowerShell prompt: "PS C:\Users\foo>" with possible ANSI codes stripped
  /PS\s+[A-Z]:\\.*>/,
  /PS\s+\/.*>/,
  // Bash/Zsh: ends with "$ " after a path
  /[~\/][^\n]*\$\s*$/,
  // Generic: username@hostname pattern followed by prompt char
  /\w+@\w+.*[$#>]\s*$/
]

const BUFFER_MAX = 5000

type UpdateTabFn = (id: string, updates: Record<string, unknown>) => void

/**
 * Acquire a terminal — either get an existing one or create a new one.
 * Moves the terminal's DOM element into the given container.
 * Returns the FitAddon so the caller can re-fit on resize.
 */
export function acquireTerminal(
  terminalId: string,
  container: HTMLDivElement,
  updateTab: UpdateTabFn
): { fitAddon: FitAddon; isNew: boolean } {
  const existing = pool.get(terminalId)

  if (existing) {
    // Terminal already exists — just move its DOM element into the new container
    container.appendChild(existing.element)

    // Re-fit after moving to a potentially different-sized container
    requestAnimationFrame(() => {
      try {
        existing.fitAddon.fit()
        window.electronAPI.pty.resize(terminalId, existing.terminal.cols, existing.terminal.rows)
      } catch {
        // ignore
      }
    })

    return { fitAddon: existing.fitAddon, isNew: false }
  }

  // Create a new terminal
  const element = document.createElement('div')
  element.style.width = '100%'
  element.style.height = '100%'

  const terminal = new Terminal({
    cursorBlink: true,
    fontSize: 13,
    fontFamily: "'Cascadia Code', 'Fira Code', 'JetBrains Mono', Consolas, monospace",
    theme: THEME,
    scrollback: 10000,
    allowProposedApi: true
  })

  const fitAddon = new FitAddon()
  terminal.loadAddon(fitAddon)

  // Mount to the container
  container.appendChild(element)
  terminal.open(element)

  // Try WebGL
  try {
    const webglAddon = new WebglAddon()
    webglAddon.onContextLoss(() => webglAddon.dispose())
    terminal.loadAddon(webglAddon)
  } catch {
    // Canvas fallback
  }

  const entry: PoolEntry = {
    terminal,
    fitAddon,
    element,
    ptySpawned: false,
    cleanups: [],
    claudeDetected: false,
    recentOutput: ''
  }

  pool.set(terminalId, entry)

  // Spawn PTY after layout settles
  requestAnimationFrame(() => {
    try {
      fitAddon.fit()
    } catch {
      // not ready
    }

    if (!entry.ptySpawned) {
      entry.ptySpawned = true

      window.electronAPI.pty
        .spawn({
          terminalId,
          cols: terminal.cols,
          rows: terminal.rows
        })
        .then(({ pid, shell }) => {
          updateTab(terminalId, {
            pid,
            shell,
            title: shell.split(/[/\\]/).pop() || 'Terminal'
          })
        })
    }
  })

  // Terminal input → PTY
  const inputDisposable = terminal.onData((data) => {
    window.electronAPI.pty.write(terminalId, data)
  })

  // Claude Code detection scanner.
  // Strips all ANSI escape sequences from output before matching,
  // so we match the visible text only (not color codes, cursor moves, etc.)
  function stripAnsi(text: string): string {
    // Remove all ANSI escape sequences:
    //   \x1b[...m  (colors/styles)
    //   \x1b[...H  (cursor position)
    //   \x1b[...J  (erase)
    //   \x1b]...ST (OSC sequences like window title)
    //   \x1b[?...h/l (mode set/reset)
    return text
      .replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
      .replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, '')
      .replace(/\x1b[()][AB012]/g, '')
      .replace(/\r/g, '')
  }

  function scanOutput(data: string): void {
    entry.recentOutput += data
    if (entry.recentOutput.length > BUFFER_MAX) {
      entry.recentOutput = entry.recentOutput.slice(-BUFFER_MAX)
    }

    // Strip ANSI from the whole buffer for clean matching
    const clean = stripAnsi(entry.recentOutput)

    if (!entry.claudeDetected) {
      // Looking for Claude Code to start
      for (const pattern of CLAUDE_START_PATTERNS) {
        if (pattern.test(clean)) {
          entry.claudeDetected = true
          updateTab(terminalId, { isClaudeCode: true, title: 'Claude Code' })
          entry.recentOutput = ''
          return
        }
      }
    } else {
      // Claude Code is running — check last few lines for exit signals
      const lines = clean.split('\n')
      // Check the last 5 lines (exit message + prompt might span a few lines)
      const tail = lines.slice(-5).join('\n')

      for (const pattern of CLAUDE_EXIT_PATTERNS) {
        if (pattern.test(tail)) {
          entry.claudeDetected = false
          updateTab(terminalId, { isClaudeCode: false, title: 'Terminal' })
          entry.recentOutput = ''
          return
        }
      }
    }
  }

  // PTY output → Terminal + Claude detection
  const unsubData = window.electronAPI.pty.onData((id, data) => {
    if (id === terminalId) {
      terminal.write(data)
      scanOutput(data)
    }
  })

  // PTY exit
  const unsubExit = window.electronAPI.pty.onExit((id, exitCode) => {
    if (id === terminalId) {
      terminal.write(`\r\n\x1b[90m[Process exited with code ${exitCode}]\x1b[0m\r\n`)
      updateTab(terminalId, { isAlive: false, isClaudeCode: false })
    }
  })

  entry.cleanups = [() => inputDisposable.dispose(), unsubData, unsubExit]

  return { fitAddon, isNew: true }
}

/**
 * Release a terminal — move its DOM element back to the hidden holding area.
 * The terminal keeps running; it's just not visible anymore.
 */
export function releaseTerminal(terminalId: string): void {
  const entry = pool.get(terminalId)
  if (entry) {
    getHoldingArea().appendChild(entry.element)
  }
}

/**
 * Destroy a terminal — fully clean up. Call this when the tab is actually closed.
 */
export function destroyTerminal(terminalId: string): void {
  const entry = pool.get(terminalId)
  if (entry) {
    entry.cleanups.forEach((fn) => fn())
    entry.terminal.dispose()
    entry.element.remove()
    pool.delete(terminalId)
  }
}

/**
 * Get the FitAddon for a terminal (used for resize handling).
 */
export function getTerminalFitAddon(terminalId: string): FitAddon | null {
  return pool.get(terminalId)?.fitAddon || null
}
