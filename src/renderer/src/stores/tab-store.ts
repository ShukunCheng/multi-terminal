/**
 * Tab Store — manages all terminal tabs and how they're arranged on screen.
 *
 * Two main things this store tracks:
 * 1. "tabs" — a map of all terminal tabs (their title, pid, alive status, etc.)
 * 2. "layout" — a tree describing how panes are split on screen
 *
 * When you create a new tab, it gets added to both the tabs map and the layout tree.
 * When you split a pane, a new tab is created and the layout tree splits that pane in two.
 * When you close a tab, it's removed from both and the surviving sibling takes over the space.
 */

import { create } from 'zustand'
import type { TerminalTab } from '../types/terminal'
import {
  LayoutNode,
  createLeaf,
  splitPane,
  removePane,
  getFirstLeaf,
  getAllTerminalIds,
  findPaneIdForTerminal
} from '../lib/layout-tree'

// Simple counter to generate unique terminal IDs like "term-1711234567890-1"
let counter = 0
function generateId(): string {
  return `term-${Date.now()}-${++counter}`
}

interface TabState {
  // All terminals, keyed by their ID
  tabs: Map<string, TerminalTab>
  // The layout tree (null = no terminals open)
  layout: LayoutNode | null
  // Which terminal is currently focused (receives keyboard input)
  activeTabId: string | null

  // Actions
  createTab: () => string
  closeTab: (id: string) => void
  setActiveTab: (id: string) => void
  updateTab: (id: string, updates: Partial<TerminalTab>) => void

  // Split a pane: creates a new terminal next to the given terminal
  // direction: 'horizontal' = side by side, 'vertical' = stacked
  splitTerminal: (terminalId: string, direction: 'horizontal' | 'vertical') => string | null

  // Get all tabs as an array (for rendering tab bar)
  getTabList: () => TerminalTab[]
}

export const useTabStore = create<TabState>((set, get) => ({
  tabs: new Map(),
  layout: null,
  activeTabId: null,

  /**
   * Create a new terminal tab.
   * If there's no layout yet, this becomes the single root pane.
   * If there IS a layout, the new tab replaces the current layout as a new root
   * (or you can use splitTerminal to add it as a split instead).
   */
  createTab: () => {
    const id = generateId()
    const tab: TerminalTab = {
      id,
      title: 'Terminal',
      pid: 0,
      shell: '',
      isAlive: true
    }

    set((state) => {
      const newTabs = new Map(state.tabs)
      newTabs.set(id, tab)

      // If no layout exists, create a single pane for this terminal
      // If layout exists, just add the tab to the map
      // (the UI will need to call splitTerminal or we add it as a new root)
      let newLayout = state.layout
      if (!newLayout) {
        newLayout = createLeaf(id)
      } else {
        // Find the currently active pane and split it to add the new terminal
        const activePaneId = state.activeTabId
          ? findPaneIdForTerminal(newLayout, state.activeTabId)
          : null

        if (activePaneId) {
          const result = splitPane(newLayout, activePaneId, 'horizontal', id)
          newLayout = result.root
        } else {
          // Fallback: if we can't find the active pane, just create a leaf
          // This shouldn't normally happen
          newLayout = createLeaf(id)
        }
      }

      return {
        tabs: newTabs,
        layout: newLayout,
        activeTabId: id
      }
    })
    return id
  },

  /**
   * Close a terminal tab.
   * Kills the shell process, removes the tab, and updates the layout tree
   * so the surviving sibling takes over the space.
   */
  closeTab: (id) => {
    const { tabs, layout, activeTabId } = get()
    if (!layout) return

    // Find the pane that holds this terminal
    const paneId = findPaneIdForTerminal(layout, id)
    if (!paneId) return

    // Remove the pane from the layout tree
    const newLayout = removePane(layout, paneId)

    // Remove the tab from our map
    const newTabs = new Map(tabs)
    newTabs.delete(id)

    // If we just closed the active tab, pick a new one
    let newActiveId = activeTabId
    if (activeTabId === id) {
      if (newLayout) {
        // Pick the first terminal in the remaining tree
        const firstLeaf = getFirstLeaf(newLayout)
        newActiveId = firstLeaf.terminalId
      } else {
        newActiveId = null
      }
    }

    // Kill the actual shell process
    window.electronAPI.pty.kill(id)

    set({ tabs: newTabs, layout: newLayout, activeTabId: newActiveId })
  },

  /**
   * Switch focus to a different terminal.
   */
  setActiveTab: (id) => {
    set({ activeTabId: id })
  },

  /**
   * Update a tab's metadata (title, pid, shell name, alive status).
   * Called by XTermInstance after the shell process starts or exits.
   */
  updateTab: (id, updates) => {
    set((state) => {
      const newTabs = new Map(state.tabs)
      const existing = newTabs.get(id)
      if (existing) {
        newTabs.set(id, { ...existing, ...updates })
      }
      return { tabs: newTabs }
    })
  },

  /**
   * Split a pane that contains the given terminal.
   * Creates a new terminal next to it.
   *
   * direction:
   *   'horizontal' → original on left, new on right
   *   'vertical'   → original on top, new on bottom
   *
   * Returns the new terminal's ID, or null if the split failed.
   */
  splitTerminal: (terminalId, direction) => {
    const { layout } = get()
    if (!layout) return null

    // Find which pane holds this terminal
    const paneId = findPaneIdForTerminal(layout, terminalId)
    if (!paneId) return null

    // Create a new terminal
    const newId = generateId()
    const newTab: TerminalTab = {
      id: newId,
      title: 'Terminal',
      pid: 0,
      shell: '',
      isAlive: true
    }

    // Split the pane in the layout tree
    const result = splitPane(layout, paneId, direction, newId)

    set((state) => {
      const newTabs = new Map(state.tabs)
      newTabs.set(newId, newTab)
      return {
        tabs: newTabs,
        layout: result.root,
        activeTabId: newId
      }
    })

    return newId
  },

  /**
   * Get all tabs as a flat array (for rendering the tab bar).
   * Returns them in the order they appear in the layout tree (left-to-right, top-to-bottom).
   */
  getTabList: () => {
    const { tabs, layout } = get()
    if (!layout) return []

    // Get terminal IDs in tree order
    const orderedIds = getAllTerminalIds(layout)
    return orderedIds.map((id) => tabs.get(id)).filter((t): t is TerminalTab => t !== undefined)
  }
}))
