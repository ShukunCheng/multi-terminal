/**
 * Sidebar — shows all terminal entries in a vertical list.
 *
 * Two types of entries:
 *   1. Single terminal — click to show it fullscreen
 *   2. Group — a merged set of terminals shown as split panes.
 *      Groups are collapsible and show child terminals indented.
 *
 * Drag behavior:
 *   - Drag one entry onto another → merge them into a group (side by side)
 *   - A blue highlight appears on the target to show where it'll merge
 *
 * Right-click context menu:
 *   - On a single: Close, Split Right, Split Down
 *   - On a group child: Unmerge (pull out to its own entry), Close
 */

import { useState, useCallback } from 'react'
import { useTabStore } from '../../stores/tab-store'
import { getAllTerminalIds } from '../../lib/layout-tree'
import type { TerminalTab } from '../../types/terminal'
import {
  TerminalIcon,
  RobotIcon,
  SleepIcon,
  FolderIcon,
  SplitHIcon,
  SplitVIcon,
  PlusIcon
} from '../icons/Icons'

/**
 * Pick the right icon for a terminal based on its state.
 * - Dead terminal → moon/sleep icon (gray)
 * - Running Claude Code → robot icon (purple)
 * - Normal terminal → terminal prompt icon (green)
 */
function TabIcon({ tab }: { tab: TerminalTab }) {
  if (!tab.isAlive) return <SleepIcon size={14} color="#6b7280" />
  if (tab.isClaudeCode) return <RobotIcon size={14} color="#a78bfa" />
  return <TerminalIcon size={14} color="#10b981" />
}

interface SidebarProps {
  collapsed: boolean
}

export function Sidebar({ collapsed }: SidebarProps) {
  const tabs = useTabStore((s) => s.tabs)
  const entries = useTabStore((s) => s.entries)
  const activeEntryId = useTabStore((s) => s.activeEntryId)
  const setActiveEntry = useTabStore((s) => s.setActiveEntry)
  const createTab = useTabStore((s) => s.createTab)
  const closeTab = useTabStore((s) => s.closeTab)
  const mergeEntries = useTabStore((s) => s.mergeEntries)
  const splitInGroup = useTabStore((s) => s.splitInGroup)
  const removeFromGroup = useTabStore((s) => s.removeFromGroup)

  // Which entry is being dragged over (for drop highlight)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  // Which groups are expanded in the sidebar
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState<{
    entryId: string
    terminalId?: string
    x: number
    y: number
  } | null>(null)

  // Toggle a group's expanded/collapsed state
  const toggleGroup = useCallback((groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }, [])

  // Close context menu when clicking anywhere
  const handleBackgroundClick = useCallback(() => {
    setContextMenu(null)
  }, [])

  if (collapsed) return null

  return (
    <div className="sidebar" onClick={handleBackgroundClick}>
      {/* Header */}
      <div className="sidebar-header">
        <span className="sidebar-title">Terminals</span>
        <span className="sidebar-count">{tabs.size}</span>
      </div>

      {/* List of entries */}
      <div className="sidebar-list">
        {entries.map((entry) => {
          const isActive = entry.id === activeEntryId
          const isDropTarget = entry.id === dropTargetId

          if (entry.kind === 'single') {
            // ── Single terminal entry ──
            const tab = tabs.get(entry.terminalId)
            if (!tab) return null

            return (
              <div
                key={entry.id}
                className={`sidebar-item ${isActive ? 'active' : ''} ${!tab.isAlive ? 'dead' : ''} ${isDropTarget ? 'drop-target' : ''}`}
                onClick={() => setActiveEntry(entry.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setContextMenu({
                    entryId: entry.id,
                    terminalId: entry.terminalId,
                    x: e.clientX,
                    y: e.clientY
                  })
                }}
                // Drag: this entry can be picked up
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('entry-id', entry.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                // Drop: another entry can be dropped here to merge
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  setDropTargetId(entry.id)
                }}
                onDragLeave={() => setDropTargetId(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDropTargetId(null)
                  const draggedId = e.dataTransfer.getData('entry-id')
                  if (draggedId && draggedId !== entry.id) {
                    mergeEntries(draggedId, entry.id, 'horizontal')
                  }
                }}
              >
                <span className="sidebar-item-icon">
                  <TabIcon tab={tab} />
                </span>
                <span className="sidebar-item-name">{tab.title}</span>
              </div>
            )
          }

          // ── Group entry ──
          const isExpanded = expandedGroups.has(entry.id)
          const childTerminalIds = getAllTerminalIds(entry.layout)
          const childTabs = childTerminalIds.map((id) => tabs.get(id)).filter(Boolean)

          return (
            <div key={entry.id} className="sidebar-group">
              {/* Group header — click to show, click arrow to expand */}
              <div
                className={`sidebar-item group-header ${isActive ? 'active' : ''} ${isDropTarget ? 'drop-target' : ''}`}
                onClick={() => {
                  setActiveEntry(entry.id)
                  toggleGroup(entry.id)
                }}
                // Groups can also be drop targets (merge more terminals in)
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('entry-id', entry.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  setDropTargetId(entry.id)
                }}
                onDragLeave={() => setDropTargetId(null)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDropTargetId(null)
                  const draggedId = e.dataTransfer.getData('entry-id')
                  if (draggedId && draggedId !== entry.id) {
                    mergeEntries(draggedId, entry.id, 'horizontal')
                  }
                }}
              >
                {/* Expand/collapse arrow — rotates when expanded */}
                <span className={`sidebar-group-arrow ${isExpanded ? 'expanded' : ''}`}>
                  &#x25B6;
                </span>
                <span className="sidebar-item-icon">
                  <FolderIcon size={14} color="#f59e0b" />
                </span>
                <span className="sidebar-item-name">{entry.label}</span>
                <span className="sidebar-group-count">{childTabs.length}</span>
              </div>

              {/* Child terminals (shown when expanded) */}
              {isExpanded &&
                childTerminalIds.map((termId, idx) => {
                  const tab = tabs.get(termId)
                  if (!tab) return null
                  // Branch connector: └─ for last child, ├─ for others
                  const isLast = idx === childTerminalIds.length - 1
                  const branch = isLast ? '\u2514\u2500' : '\u251C\u2500'
                  return (
                    <div
                      key={termId}
                      className={`sidebar-item child ${!tab.isAlive ? 'dead' : ''}`}
                      onClick={() => setActiveEntry(entry.id)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setContextMenu({
                          entryId: entry.id,
                          terminalId: termId,
                          x: e.clientX,
                          y: e.clientY
                        })
                      }}
                    >
                      <span className="sidebar-item-branch">{branch}</span>
                      <span className="sidebar-item-icon">
                        <TabIcon tab={tab} />
                      </span>
                      <span className="sidebar-item-name">{tab.title}</span>
                    </div>
                  )
                })}
            </div>
          )
        })}
      </div>

      {/* Action buttons at the bottom */}
      <div className="sidebar-actions">
        <button
          className="sidebar-action-btn"
          onClick={() => createTab()}
          title="New Terminal (Ctrl+T)"
        >
          <PlusIcon size={13} /> New
        </button>
        <div className="sidebar-action-split">
          <button
            className="sidebar-action-btn small"
            onClick={() => {
              const active = useTabStore.getState().getActiveEntry()
              if (!active) return
              if (active.kind === 'single') {
                splitInGroup(active.id, active.terminalId, 'horizontal')
              } else {
                const firstId = getAllTerminalIds(active.layout)[0]
                if (firstId) splitInGroup(active.id, firstId, 'horizontal')
              }
            }}
            title="Split Right (Ctrl+\)"
          >
            <SplitHIcon size={14} />
          </button>
          <button
            className="sidebar-action-btn small"
            onClick={() => {
              const active = useTabStore.getState().getActiveEntry()
              if (!active) return
              if (active.kind === 'single') {
                splitInGroup(active.id, active.terminalId, 'vertical')
              } else {
                const firstId = getAllTerminalIds(active.layout)[0]
                if (firstId) splitInGroup(active.id, firstId, 'vertical')
              }
            }}
            title="Split Down (Ctrl+-)"
          >
            <SplitVIcon size={14} />
          </button>
        </div>
      </div>

      {/* Context menu (right-click popup) */}
      {contextMenu && (
        <div
          className="sidebar-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* If it's a child of a group, offer to unmerge */}
          {(() => {
            const entry = entries.find((e) => e.id === contextMenu.entryId)
            if (entry?.kind === 'group' && contextMenu.terminalId) {
              return (
                <button
                  onClick={() => {
                    removeFromGroup(contextMenu.entryId, contextMenu.terminalId!)
                    setContextMenu(null)
                  }}
                >
                  Unmerge
                </button>
              )
            }
            return null
          })()}
          <button
            onClick={() => {
              if (contextMenu.terminalId) closeTab(contextMenu.terminalId)
              setContextMenu(null)
            }}
          >
            Close
          </button>
        </div>
      )}
    </div>
  )
}
