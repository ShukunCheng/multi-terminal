/**
 * App — root layout styled after claude-esp.
 *
 * Layout:
 *   ┌──────────────────────────────────────┐
 *   │ Header: toggles + session info       │  ← like claude-esp top bar
 *   ├──────────┬───────────────────────────┤
 *   │          │                           │
 *   │ Sidebar  │  Terminal panes           │
 *   │ (tree)   │                           │
 *   │          │                           │
 *   ├──────────┴───────────────────────────┤
 *   │ Footer: keyboard shortcuts           │  ← like claude-esp help bar
 *   └──────────────────────────────────────┘
 */

import { useEffect, useState } from 'react'
import { Sidebar } from './components/layout/Sidebar'
import { PaneContainer } from './components/layout/PaneContainer'
import { XTermInstance } from './components/terminal/XTermInstance'
import { useTabStore } from './stores/tab-store'
import { getAllTerminalIds } from './lib/layout-tree'

export function App() {
  const entries = useTabStore((s) => s.entries)
  const activeEntryId = useTabStore((s) => s.activeEntryId)
  const createTab = useTabStore((s) => s.createTab)
  const closeTab = useTabStore((s) => s.closeTab)
  const splitInGroup = useTabStore((s) => s.splitInGroup)
  const tabs = useTabStore((s) => s.tabs)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  const activeEntry = entries.find((e) => e.id === activeEntryId) || null

  // Count total terminals for header display
  const totalTerminals = tabs.size
  const aliveTerminals = Array.from(tabs.values()).filter((t) => t.isAlive).length

  // Create first terminal on startup
  useEffect(() => {
    if (entries.length === 0) {
      createTab()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'b') {
        e.preventDefault()
        setSidebarCollapsed((prev) => !prev)
      }
      if (e.ctrlKey && e.key === 't') {
        e.preventDefault()
        createTab()
      }
      if (e.ctrlKey && e.key === 'w') {
        e.preventDefault()
        if (activeEntry) {
          if (activeEntry.kind === 'single') {
            closeTab(activeEntry.terminalId)
          } else {
            const ids = getAllTerminalIds(activeEntry.layout)
            if (ids.length > 0) closeTab(ids[0])
          }
        }
      }
      if (e.ctrlKey && e.key === '\\') {
        e.preventDefault()
        if (activeEntry) {
          const termId =
            activeEntry.kind === 'single'
              ? activeEntry.terminalId
              : getAllTerminalIds(activeEntry.layout)[0]
          if (termId) splitInGroup(activeEntry.id, termId, 'horizontal')
        }
      }
      if (e.ctrlKey && e.key === '-') {
        e.preventDefault()
        if (activeEntry) {
          const termId =
            activeEntry.kind === 'single'
              ? activeEntry.terminalId
              : getAllTerminalIds(activeEntry.layout)[0]
          if (termId) splitInGroup(activeEntry.id, termId, 'vertical')
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeEntry, createTab, closeTab, splitInGroup])

  return (
    <div className="app">
      {/* Header bar — like claude-esp top bar with toggles and session info */}
      <div className="app-header">
        <div className="header-toggle" onClick={() => setSidebarCollapsed((p) => !p)}>
          <span className="toggle-check">{sidebarCollapsed ? '\u2610' : '\u2611'}</span>
          <span className="toggle-label">Tree</span>
          <span className="toggle-key">[b]</span>
        </div>

        <div className="header-info">
          <span>
            {aliveTerminals}/{totalTerminals} active
          </span>
          {activeEntry && (
            <span>
              {activeEntry.kind === 'group'
                ? `Group (${getAllTerminalIds(activeEntry.layout).length} panes)`
                : 'Terminal'}
            </span>
          )}
        </div>
      </div>

      {/* Main content: sidebar + terminal area */}
      <div className="app-main">
        <Sidebar collapsed={sidebarCollapsed} />
        <div className="terminal-area">
          {entries.length === 0 && (
            <div className="empty-state">
              <p>No terminals open</p>
              <button onClick={() => createTab()}>Create Terminal</button>
            </div>
          )}

          {/*
           * Render ALL entries at once, but only show the active one.
           * Non-active entries are hidden with CSS (position:absolute + visibility:hidden).
           * This keeps every XTermInstance mounted so terminals don't restart
           * when you switch between sidebar entries.
           */}
          {entries.map((entry) => {
            const isVisible = entry.id === activeEntryId
            return (
              <div
                key={entry.id}
                className="terminal-entry-layer"
                style={{
                  visibility: isVisible ? 'visible' : 'hidden',
                  position: isVisible ? 'relative' : 'absolute',
                  width: '100%',
                  height: '100%',
                  top: 0,
                  left: 0
                }}
              >
                {entry.kind === 'single' ? (
                  <XTermInstance terminalId={entry.terminalId} isVisible={isVisible} />
                ) : (
                  <PaneContainer node={entry.layout} />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Footer — keyboard shortcuts like claude-esp help bar */}
      <div className="app-footer">
        <div className="footer-shortcut">
          <span className="footer-key">^T</span>
          <span className="footer-desc">new</span>
        </div>
        <div className="footer-shortcut">
          <span className="footer-key">^W</span>
          <span className="footer-desc">close</span>
        </div>
        <div className="footer-shortcut">
          <span className="footer-key">^\</span>
          <span className="footer-desc">split-h</span>
        </div>
        <div className="footer-shortcut">
          <span className="footer-key">^-</span>
          <span className="footer-desc">split-v</span>
        </div>
        <div className="footer-shortcut">
          <span className="footer-key">^B</span>
          <span className="footer-desc">tree</span>
        </div>
      </div>
    </div>
  )
}
