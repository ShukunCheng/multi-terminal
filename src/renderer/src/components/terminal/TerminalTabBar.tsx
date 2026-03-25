/**
 * TerminalTabBar — the row of tabs at the top of the window.
 *
 * Each tab is draggable: you can drag it onto a pane to split that pane.
 * The drag carries the terminal ID so the drop target knows which terminal to move.
 *
 * Also has:
 *   - "+" button to create a new terminal
 *   - "x" button on each tab to close it
 *   - Split buttons (⬓ and ⬒) to split the active pane horizontally or vertically
 */

import { useTabStore } from '../../stores/tab-store'

export function TerminalTabBar() {
  const activeTabId = useTabStore((s) => s.activeTabId)
  const setActiveTab = useTabStore((s) => s.setActiveTab)
  const createTab = useTabStore((s) => s.createTab)
  const closeTab = useTabStore((s) => s.closeTab)
  const splitTerminal = useTabStore((s) => s.splitTerminal)
  const getTabList = useTabStore((s) => s.getTabList)

  const tabs = getTabList()

  // When drag starts, store the terminal ID in the drag event data
  const handleDragStart = (e: React.DragEvent, terminalId: string) => {
    e.dataTransfer.setData('terminal-id', terminalId)
    e.dataTransfer.effectAllowed = 'move'
  }

  return (
    <div className="tab-bar">
      {/* List of tabs — each one is draggable */}
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={`tab-item ${tab.id === activeTabId ? 'active' : ''} ${!tab.isAlive ? 'dead' : ''}`}
          onClick={() => setActiveTab(tab.id)}
          draggable
          onDragStart={(e) => handleDragStart(e, tab.id)}
        >
          <span className="tab-title">{tab.title}</span>
          <button
            className="tab-close"
            onClick={(e) => {
              e.stopPropagation()
              closeTab(tab.id)
            }}
          >
            &times;
          </button>
        </div>
      ))}

      {/* Action buttons */}
      <div className="tab-actions">
        {/* Split horizontal: puts new terminal to the right of the active one */}
        <button
          className="tab-action-btn"
          onClick={() => activeTabId && splitTerminal(activeTabId, 'horizontal')}
          title="Split Right (Ctrl+\)"
          disabled={!activeTabId}
        >
          &#x25EB;
        </button>

        {/* Split vertical: puts new terminal below the active one */}
        <button
          className="tab-action-btn"
          onClick={() => activeTabId && splitTerminal(activeTabId, 'vertical')}
          title="Split Down (Ctrl+-)"
          disabled={!activeTabId}
        >
          &#x2B12;
        </button>

        {/* New tab */}
        <button className="tab-new" onClick={() => createTab()} title="New Terminal (Ctrl+T)">
          +
        </button>
      </div>
    </div>
  )
}
