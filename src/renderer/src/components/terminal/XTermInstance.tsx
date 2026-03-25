/**
 * XTermInstance — renders a single terminal using the terminal pool.
 *
 * This component does NOT own the xterm.js Terminal object. Instead it borrows
 * the terminal's DOM element from the pool:
 *
 *   Mount:   pool.acquire(terminalId) → moves the terminal's div into this component
 *   Unmount: pool.release(terminalId) → moves the div back to a hidden holding area
 *
 * This means terminals survive React mount/unmount cycles. When you merge
 * sidebar entries (drag one onto another), the terminals don't restart —
 * they just get reparented into the new Allotment panes.
 */

import { useEffect, useRef } from 'react'
import { useTabStore } from '../../stores/tab-store'
import { acquireTerminal, releaseTerminal, getTerminalFitAddon } from '../../lib/terminal-pool'

interface XTermInstanceProps {
  terminalId: string
  isVisible: boolean
}

export function XTermInstance({ terminalId, isVisible }: XTermInstanceProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const updateTab = useTabStore((s) => s.updateTab)

  // Acquire the terminal from the pool on mount, release on unmount
  useEffect(() => {
    if (!containerRef.current) return

    // Borrow the terminal's DOM element into our container div.
    // If this terminal is new, it also spawns the PTY and sets up I/O.
    // If it already exists (e.g. we're re-mounting after a merge), it just
    // moves the existing DOM element here — no restart.
    acquireTerminal(terminalId, containerRef.current, updateTab)

    // Watch for container size changes (pane resized, split changed, etc.)
    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        const fitAddon = getTerminalFitAddon(terminalId)
        if (fitAddon) {
          try {
            fitAddon.fit()
            // Tell the shell about the new dimensions
            const dims = fitAddon.proposeDimensions()
            if (dims) {
              window.electronAPI.pty.resize(terminalId, dims.cols, dims.rows)
            }
          } catch {
            // Terminal might be in transition
          }
        }
      })
    })
    resizeObserver.observe(containerRef.current)

    return () => {
      resizeObserver.disconnect()
      // Move the terminal's DOM element back to the hidden holding area.
      // The terminal keeps running — it's just not visible.
      releaseTerminal(terminalId)
    }
  }, [terminalId, updateTab])

  // Re-fit when visibility changes (e.g. switching sidebar entries)
  useEffect(() => {
    if (isVisible) {
      requestAnimationFrame(() => {
        const fitAddon = getTerminalFitAddon(terminalId)
        if (fitAddon) {
          try {
            fitAddon.fit()
          } catch {
            // ignore
          }
        }
      })
    }
  }, [isVisible, terminalId])

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%'
      }}
    />
  )
}
