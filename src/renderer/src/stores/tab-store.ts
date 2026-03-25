/**
 * Tab Store — manages terminals and how they're organized.
 *
 * KEY CONCEPT: The sidebar shows "entries". Each entry is either:
 *   - A single terminal (one terminal takes full screen)
 *   - A group (multiple terminals merged into split panes)
 *
 * How it works:
 *   1. Click "+ New" → creates a new single terminal entry in the sidebar
 *   2. Click an entry → the terminal area shows that entry's content
 *   3. Drag one entry onto another → they merge into a group with split panes
 *   4. The group shows as a collapsible tree in the sidebar:
 *        ▼ Group
 *          pwsh #1
 *          pwsh #2
 *
 * Data model:
 *   - tabs: Map of all terminal metadata (title, pid, shell, alive)
 *   - entries: Ordered list of sidebar entries (single or group)
 *   - activeEntryId: Which entry is currently shown in the terminal area
 */

import { create } from 'zustand'
import type { TerminalTab } from '../types/terminal'
import { destroyTerminal } from '../lib/terminal-pool'
import {
  LayoutNode,
  createLeaf,
  splitPane,
  removePane,
  getAllTerminalIds,
  findPaneIdForTerminal
} from '../lib/layout-tree'

// ID counters
let termCounter = 0
function generateTermId(): string {
  return `term-${Date.now()}-${++termCounter}`
}

let entryCounter = 0
function generateEntryId(): string {
  return `entry-${Date.now()}-${++entryCounter}`
}

// A single terminal — shows one terminal fullscreen
interface SingleEntry {
  kind: 'single'
  id: string
  terminalId: string
}

// A group of merged terminals — shows split panes
interface GroupEntry {
  kind: 'group'
  id: string
  label: string
  layout: LayoutNode // binary tree of how terminals are split
}

type SidebarEntry = SingleEntry | GroupEntry

interface TabState {
  // All terminal metadata, keyed by terminal ID
  tabs: Map<string, TerminalTab>
  // Ordered list of sidebar entries (what you see in the sidebar)
  entries: SidebarEntry[]
  // Which entry is currently visible in the terminal area
  activeEntryId: string | null

  // Create a new standalone terminal (appears as a new sidebar entry)
  createTab: () => string
  // Close a terminal — removes it from its entry, cleans up empty entries
  closeTab: (terminalId: string) => void
  // Switch the terminal area to show a different entry
  setActiveEntry: (entryId: string) => void
  // Update terminal metadata (called when shell starts or exits)
  updateTab: (terminalId: string, updates: Partial<TerminalTab>) => void
  // Merge two sidebar entries into a group (drag one onto another)
  mergeEntries: (
    draggedEntryId: string,
    targetEntryId: string,
    direction: 'horizontal' | 'vertical'
  ) => void
  // Split within a group — add a new terminal next to an existing one
  splitInGroup: (
    entryId: string,
    terminalId: string,
    direction: 'horizontal' | 'vertical'
  ) => string | null
  // Remove a terminal from a group (unmerge)
  removeFromGroup: (entryId: string, terminalId: string) => void

  // Helpers
  getActiveEntry: () => SidebarEntry | null
  getEntryForTerminal: (terminalId: string) => SidebarEntry | null
}

export const useTabStore = create<TabState>((set, get) => ({
  tabs: new Map(),
  entries: [],
  activeEntryId: null,

  /**
   * Create a new terminal. It gets its own sidebar entry (single mode).
   */
  createTab: () => {
    const termId = generateTermId()
    const entryId = generateEntryId()

    const tab: TerminalTab = {
      id: termId,
      title: 'Terminal',
      pid: 0,
      shell: '',
      isAlive: true,
      isClaudeCode: false
    }

    const entry: SingleEntry = {
      kind: 'single',
      id: entryId,
      terminalId: termId
    }

    set((state) => {
      const newTabs = new Map(state.tabs)
      newTabs.set(termId, tab)
      return {
        tabs: newTabs,
        entries: [...state.entries, entry],
        activeEntryId: entryId
      }
    })

    return termId
  },

  /**
   * Close a terminal. If it's in a single entry, remove the entry.
   * If it's in a group, remove it from the group layout.
   * If the group has only one terminal left, convert it back to a single entry.
   */
  closeTab: (terminalId) => {
    const { tabs, entries, activeEntryId } = get()

    // Kill the shell process and clean up the xterm.js instance from the pool
    destroyTerminal(terminalId)
    window.electronAPI.pty.kill(terminalId)

    // Remove from tabs map
    const newTabs = new Map(tabs)
    newTabs.delete(terminalId)

    let newEntries = entries
    let newActiveId = activeEntryId

    // Find which entry contains this terminal
    const entryIdx = entries.findIndex((e) => {
      if (e.kind === 'single') return e.terminalId === terminalId
      return getAllTerminalIds(e.layout).includes(terminalId)
    })

    if (entryIdx === -1) return

    const entry = entries[entryIdx]

    if (entry.kind === 'single') {
      // Remove the entire entry
      newEntries = entries.filter((_, i) => i !== entryIdx)

      // If we removed the active entry, switch to a neighbor
      if (activeEntryId === entry.id) {
        if (newEntries.length > 0) {
          const nextIdx = Math.min(entryIdx, newEntries.length - 1)
          newActiveId = newEntries[nextIdx].id
        } else {
          newActiveId = null
        }
      }
    } else {
      // It's a group — remove the terminal from the layout tree
      const paneId = findPaneIdForTerminal(entry.layout, terminalId)
      if (!paneId) return

      const newLayout = removePane(entry.layout, paneId)

      if (!newLayout) {
        // Group is now empty — remove the entry
        newEntries = entries.filter((_, i) => i !== entryIdx)
        if (activeEntryId === entry.id) {
          newActiveId =
            newEntries.length > 0 ? newEntries[Math.min(entryIdx, newEntries.length - 1)].id : null
        }
      } else {
        // Check if group is down to one terminal — convert back to single
        const remainingIds = getAllTerminalIds(newLayout)
        if (remainingIds.length === 1) {
          const singleEntry: SingleEntry = {
            kind: 'single',
            id: entry.id, // keep the same entry ID
            terminalId: remainingIds[0]
          }
          newEntries = entries.map((e, i) => (i === entryIdx ? singleEntry : e))
        } else {
          // Update the group's layout
          const updatedGroup: GroupEntry = { ...entry, layout: newLayout }
          newEntries = entries.map((e, i) => (i === entryIdx ? updatedGroup : e))
        }
      }
    }

    set({ tabs: newTabs, entries: newEntries, activeEntryId: newActiveId })
  },

  /**
   * Switch which entry is shown in the terminal area.
   */
  setActiveEntry: (entryId) => {
    set({ activeEntryId: entryId })
  },

  /**
   * Update a terminal's metadata (title, pid, shell, isAlive).
   */
  updateTab: (terminalId, updates) => {
    set((state) => {
      const newTabs = new Map(state.tabs)
      const existing = newTabs.get(terminalId)
      if (existing) {
        newTabs.set(terminalId, { ...existing, ...updates })
      }
      return { tabs: newTabs }
    })
  },

  /**
   * Merge two sidebar entries into a group.
   * Called when you drag one sidebar item onto another.
   *
   * The result is a group entry with a split layout containing
   * all terminals from both entries.
   */
  mergeEntries: (draggedEntryId, targetEntryId, direction) => {
    const { entries } = get()

    const draggedIdx = entries.findIndex((e) => e.id === draggedEntryId)
    const targetIdx = entries.findIndex((e) => e.id === targetEntryId)
    if (draggedIdx === -1 || targetIdx === -1 || draggedIdx === targetIdx) return

    const dragged = entries[draggedIdx]
    const target = entries[targetIdx]

    // Get layout nodes for both entries
    const draggedLayout: LayoutNode =
      dragged.kind === 'single' ? createLeaf(dragged.terminalId) : dragged.layout
    const targetLayout: LayoutNode =
      target.kind === 'single' ? createLeaf(target.terminalId) : target.layout

    // Create a new group with both layouts merged
    const groupEntry: GroupEntry = {
      kind: 'group',
      id: target.id, // keep the target's ID (it stays in place)
      label: 'Group',
      layout: {
        type: 'split',
        id: `split-${Date.now()}`,
        direction,
        first: targetLayout,
        second: draggedLayout
      }
    }

    // Replace the target with the group, remove the dragged entry
    const newEntries = entries
      .map((e) => (e.id === target.id ? groupEntry : e))
      .filter((e) => e.id !== dragged.id)

    set({ entries: newEntries, activeEntryId: groupEntry.id })
  },

  /**
   * Split within a group — add a new terminal next to an existing one.
   */
  splitInGroup: (entryId, terminalId, direction) => {
    const { entries } = get()
    const entryIdx = entries.findIndex((e) => e.id === entryId)
    if (entryIdx === -1) return null

    const entry = entries[entryIdx]

    // Get the current layout (single = just a leaf, group = existing tree)
    const currentLayout: LayoutNode =
      entry.kind === 'single' ? createLeaf(entry.terminalId) : entry.layout

    const paneId = findPaneIdForTerminal(currentLayout, terminalId)
    if (!paneId) return null

    // Create new terminal
    const newTermId = generateTermId()
    const newTab: TerminalTab = {
      id: newTermId,
      title: 'Terminal',
      pid: 0,
      shell: '',
      isAlive: true,
      isClaudeCode: false
    }

    // Split the layout
    const result = splitPane(currentLayout, paneId, direction, newTermId)

    // Convert to a group entry (or update existing group)
    const groupEntry: GroupEntry = {
      kind: 'group',
      id: entry.id,
      label: entry.kind === 'group' ? entry.label : 'Group',
      layout: result.root
    }

    set((state) => {
      const newTabs = new Map(state.tabs)
      newTabs.set(newTermId, newTab)
      const newEntries = state.entries.map((e, i) => (i === entryIdx ? groupEntry : e))
      return { tabs: newTabs, entries: newEntries }
    })

    return newTermId
  },

  /**
   * Remove a terminal from a group and put it back as its own sidebar entry.
   */
  removeFromGroup: (entryId, terminalId) => {
    const { entries } = get()
    const entryIdx = entries.findIndex((e) => e.id === entryId)
    if (entryIdx === -1) return

    const entry = entries[entryIdx]
    if (entry.kind !== 'group') return

    const paneId = findPaneIdForTerminal(entry.layout, terminalId)
    if (!paneId) return

    const newLayout = removePane(entry.layout, paneId)

    // Create a new single entry for the removed terminal
    const newSingle: SingleEntry = {
      kind: 'single',
      id: generateEntryId(),
      terminalId
    }

    let newEntries: SidebarEntry[]

    if (!newLayout) {
      // Group is now empty — replace with nothing, add the single
      newEntries = [...entries.filter((_, i) => i !== entryIdx), newSingle]
    } else {
      const remainingIds = getAllTerminalIds(newLayout)
      if (remainingIds.length === 1) {
        // Group is down to 1 — convert back to single
        const singleEntry: SingleEntry = {
          kind: 'single',
          id: entry.id,
          terminalId: remainingIds[0]
        }
        newEntries = [...entries.map((e, i) => (i === entryIdx ? singleEntry : e)), newSingle]
      } else {
        // Update the group layout
        const updatedGroup: GroupEntry = { ...entry, layout: newLayout }
        newEntries = [...entries.map((e, i) => (i === entryIdx ? updatedGroup : e)), newSingle]
      }
    }

    set({ entries: newEntries, activeEntryId: newSingle.id })
  },

  getActiveEntry: () => {
    const { entries, activeEntryId } = get()
    return entries.find((e) => e.id === activeEntryId) || null
  },

  getEntryForTerminal: (terminalId) => {
    const { entries } = get()
    return (
      entries.find((e) => {
        if (e.kind === 'single') return e.terminalId === terminalId
        return getAllTerminalIds(e.layout).includes(terminalId)
      }) || null
    )
  }
}))
