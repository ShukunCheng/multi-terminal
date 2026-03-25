/**
 * App — the root layout component.
 *
 * Structure:
 *   ┌─────────────────────────────┐
 *   │ Tab Bar (top)               │  ← TerminalTabBar
 *   ├─────────────────────────────┤
 *   │                             │
 *   │ Terminal Panes              │  ← PaneContainer (renders layout tree)
 *   │ (can be split into         │
 *   │  multiple panes)           │
 *   │                             │
 *   └─────────────────────────────┘
 *
 * Keyboard shortcuts:
 *   Ctrl+T  → new terminal (splits the active pane)
 *   Ctrl+W  → close active terminal
 *   Ctrl+\  → split active pane to the right
 *   Ctrl+-  → split active pane downward
 */

import { useEffect } from 'react'
import { TerminalTabBar } from './components/terminal/TerminalTabBar'
import { PaneContainer } from './components/layout/PaneContainer'
import { useTabStore } from './stores/tab-store'

export function App() {
  const layout = useTabStore((s) => s.layout)
  const activeTabId = useTabStore((s) => s.activeTabId)
  const createTab = useTabStore((s) => s.createTab)
  const closeTab = useTabStore((s) => s.closeTab)
  const splitTerminal = useTabStore((s) => s.splitTerminal)

  // Create the first terminal when the app starts (only runs once on mount)
  useEffect(() => {
    if (!layout) {
      createTab()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+T → new terminal
      if (e.ctrlKey && e.key === 't') {
        e.preventDefault()
        createTab()
      }
      // Ctrl+W → close active terminal
      if (e.ctrlKey && e.key === 'w') {
        e.preventDefault()
        if (activeTabId) closeTab(activeTabId)
      }
      // Ctrl+\ → split right
      if (e.ctrlKey && e.key === '\\') {
        e.preventDefault()
        if (activeTabId) splitTerminal(activeTabId, 'horizontal')
      }
      // Ctrl+- → split down
      if (e.ctrlKey && e.key === '-') {
        e.preventDefault()
        if (activeTabId) splitTerminal(activeTabId, 'vertical')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTabId, createTab, closeTab, splitTerminal])

  return (
    <div className="app">
      <TerminalTabBar />
      <div className="terminal-area">
        {layout ? (
          <PaneContainer node={layout} />
        ) : (
          <div className="empty-state">
            <p>No terminals open</p>
            <button onClick={() => createTab()}>Create Terminal</button>
          </div>
        )}
      </div>
    </div>
  )
}
