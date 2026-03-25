/**
 * PaneContainer — renders the layout tree as nested split panes.
 *
 * This is a recursive component. It looks at the current layout node:
 *   - If it's a "leaf" → render a terminal (XTermInstance)
 *   - If it's a "split" → render an Allotment with two children, each being another PaneContainer
 *
 * The Allotment library handles the resizable divider between panes.
 *
 * Drop zones: When you drag a tab and hover over a pane, colored overlays appear
 * on the edges (top, bottom, left, right) showing where the new pane will go.
 * Dropping on an edge splits the pane in that direction.
 */

import { useState, useCallback } from 'react'
import { Allotment } from 'allotment'
import 'allotment/dist/style.css'
import { LayoutNode } from '../../lib/layout-tree'
import { XTermInstance } from '../terminal/XTermInstance'
import { useTabStore } from '../../stores/tab-store'

interface PaneContainerProps {
  node: LayoutNode
}

export function PaneContainer({ node }: PaneContainerProps) {
  // If this node is a split, render Allotment with two recursive children
  if (node.type === 'split') {
    return (
      <Allotment vertical={node.direction === 'vertical'}>
        <Allotment.Pane>
          <PaneContainer node={node.first} />
        </Allotment.Pane>
        <Allotment.Pane>
          <PaneContainer node={node.second} />
        </Allotment.Pane>
      </Allotment>
    )
  }

  // It's a leaf — render a single terminal pane with drop zone support
  return <TerminalPane terminalId={node.terminalId} paneId={node.id} />
}

/**
 * TerminalPane — a single terminal pane that also acts as a drop target.
 *
 * When you drag a tab over this pane:
 *   - It detects which edge you're closest to (top, bottom, left, right)
 *   - Shows a blue overlay on that half of the pane
 *   - If you drop, it splits the pane in that direction
 */
interface TerminalPaneProps {
  terminalId: string
  paneId: string
}

// Which edge of the pane the user is hovering over during a drag
type DropEdge = 'left' | 'right' | 'top' | 'bottom' | null

function TerminalPane({ terminalId, paneId: _paneId }: TerminalPaneProps) {
  const activeTabId = useTabStore((s) => s.activeTabId)
  const setActiveTab = useTabStore((s) => s.setActiveTab)
  const splitTerminal = useTabStore((s) => s.splitTerminal)
  const [dropEdge, setDropEdge] = useState<DropEdge>(null)

  const isActive = activeTabId === terminalId

  // Figure out which edge the mouse is closest to during a drag
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'

    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width // 0 to 1, left to right
    const y = (e.clientY - rect.top) / rect.height // 0 to 1, top to bottom

    // Determine closest edge (the edge within 30% of the boundary wins)
    const threshold = 0.3
    if (x < threshold) setDropEdge('left')
    else if (x > 1 - threshold) setDropEdge('right')
    else if (y < threshold) setDropEdge('top')
    else if (y > 1 - threshold) setDropEdge('bottom')
    else setDropEdge(null) // center area = no drop zone
  }, [])

  const handleDragLeave = useCallback(() => {
    setDropEdge(null)
  }, [])

  // When a tab is dropped on this pane, split it in the appropriate direction
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDropEdge(null)

      if (!dropEdge) return

      // The dragged terminal ID is stored in the drag data
      const draggedTerminalId = e.dataTransfer.getData('terminal-id')
      if (!draggedTerminalId || draggedTerminalId === terminalId) return

      // Determine split direction based on which edge was targeted
      // left/right = horizontal split, top/bottom = vertical split
      const direction = dropEdge === 'left' || dropEdge === 'right' ? 'horizontal' : 'vertical'

      splitTerminal(terminalId, direction)
    },
    [dropEdge, terminalId, splitTerminal]
  )

  return (
    <div
      className={`terminal-pane-wrapper ${isActive ? 'active' : ''}`}
      onClick={() => setActiveTab(terminalId)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <XTermInstance terminalId={terminalId} isVisible={true} />

      {/* Drop zone overlay — shows a blue highlight on the target edge */}
      {dropEdge && <div className={`drop-overlay drop-${dropEdge}`} />}
    </div>
  )
}
