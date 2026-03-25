/**
 * Layout Tree — a binary tree that describes how terminal panes are arranged.
 *
 * Think of it like splitting cells in a spreadsheet:
 * - A "leaf" is a single terminal pane showing one terminal.
 * - A "split" divides the space into two halves (left/right or top/bottom),
 *   where each half is another node (which can be a leaf or another split).
 *
 * Example: If you have terminals A, B, C arranged as [A | [B / C]]:
 *   Split(horizontal)
 *     ├── Leaf(A)
 *     └── Split(vertical)
 *           ├── Leaf(B)
 *           └── Leaf(C)
 */

// A leaf is a single pane showing one terminal
export interface LayoutLeaf {
  type: 'leaf'
  id: string // unique pane ID
  terminalId: string // which terminal is displayed here
}

// A split divides the space into two children
export interface LayoutSplit {
  type: 'split'
  id: string
  direction: 'horizontal' | 'vertical' // horizontal = side by side, vertical = stacked
  first: LayoutNode // left or top child
  second: LayoutNode // right or bottom child
}

export type LayoutNode = LayoutLeaf | LayoutSplit

// Simple ID counter for generating unique pane/split IDs
let paneCounter = 0
export function generatePaneId(): string {
  return `pane-${Date.now()}-${++paneCounter}`
}

/**
 * Create a single leaf node for a terminal.
 * This is what you start with — one terminal taking up all the space.
 */
export function createLeaf(terminalId: string): LayoutLeaf {
  return {
    type: 'leaf',
    id: generatePaneId(),
    terminalId
  }
}

/**
 * Find a leaf node by its pane ID.
 * Walks the tree recursively until it finds the matching leaf.
 * Returns null if not found.
 */
export function findLeaf(node: LayoutNode, paneId: string): LayoutLeaf | null {
  if (node.type === 'leaf') {
    return node.id === paneId ? node : null
  }
  // It's a split — search both children
  return findLeaf(node.first, paneId) || findLeaf(node.second, paneId)
}

/**
 * Find a leaf node by its terminal ID (not pane ID).
 * Useful when you know the terminal but not which pane it's in.
 */
export function findLeafByTerminalId(node: LayoutNode, terminalId: string): LayoutLeaf | null {
  if (node.type === 'leaf') {
    return node.terminalId === terminalId ? node : null
  }
  return (
    findLeafByTerminalId(node.first, terminalId) || findLeafByTerminalId(node.second, terminalId)
  )
}

/**
 * Get all terminal IDs in the tree.
 * Walks every leaf and collects their terminal IDs.
 */
export function getAllTerminalIds(node: LayoutNode): string[] {
  if (node.type === 'leaf') {
    return [node.terminalId]
  }
  return [...getAllTerminalIds(node.first), ...getAllTerminalIds(node.second)]
}

/**
 * Split a pane into two.
 *
 * Finds the leaf with `paneId`, replaces it with a split node that has:
 *   - The original terminal on one side
 *   - A new terminal on the other side
 *
 * The `direction` controls how they're arranged:
 *   - 'horizontal' → side by side (left | right)
 *   - 'vertical' → stacked (top / bottom)
 *
 * Returns the new tree and the new leaf's pane ID (so you can focus it).
 */
export function splitPane(
  root: LayoutNode,
  paneId: string,
  direction: 'horizontal' | 'vertical',
  newTerminalId: string
): { root: LayoutNode; newPaneId: string } {
  const newLeaf = createLeaf(newTerminalId)

  function walk(node: LayoutNode): LayoutNode {
    if (node.type === 'leaf') {
      if (node.id === paneId) {
        // Found it! Replace this leaf with a split containing original + new
        return {
          type: 'split',
          id: generatePaneId(),
          direction,
          first: node, // original terminal stays on the left/top
          second: newLeaf // new terminal goes on the right/bottom
        }
      }
      return node // not the one we're looking for
    }

    // It's a split — recurse into both children
    return {
      ...node,
      first: walk(node.first),
      second: walk(node.second)
    }
  }

  return { root: walk(root), newPaneId: newLeaf.id }
}

/**
 * Remove a pane from the tree.
 *
 * When you close a terminal in a split:
 *   - The split node gets replaced by its surviving sibling
 *   - So if you had Split(A, B) and remove B, you just get A
 *
 * If the removed pane is the only one (root leaf), returns null.
 */
export function removePane(root: LayoutNode, paneId: string): LayoutNode | null {
  if (root.type === 'leaf') {
    // If the root itself is the pane to remove, tree is now empty
    return root.id === paneId ? null : root
  }

  // Check if either child of this split is the pane to remove
  if (root.first.type === 'leaf' && root.first.id === paneId) {
    // Remove first child → the second child takes over this spot
    return root.second
  }
  if (root.second.type === 'leaf' && root.second.id === paneId) {
    // Remove second child → the first child takes over this spot
    return root.first
  }

  // Neither direct child is the target — recurse deeper
  const newFirst = removePane(root.first, paneId)
  if (newFirst !== root.first) {
    // The removal happened in the first branch
    return { ...root, first: newFirst || root.second }
  }

  const newSecond = removePane(root.second, paneId)
  if (newSecond !== root.second) {
    // The removal happened in the second branch
    return { ...root, second: newSecond || root.first }
  }

  // Pane not found in this subtree
  return root
}

/**
 * Find the first leaf in the tree (useful for picking a default active pane).
 */
export function getFirstLeaf(node: LayoutNode): LayoutLeaf {
  if (node.type === 'leaf') return node
  return getFirstLeaf(node.first)
}

/**
 * Find which pane ID holds a given terminal.
 */
export function findPaneIdForTerminal(node: LayoutNode, terminalId: string): string | null {
  if (node.type === 'leaf') {
    return node.terminalId === terminalId ? node.id : null
  }
  return (
    findPaneIdForTerminal(node.first, terminalId) || findPaneIdForTerminal(node.second, terminalId)
  )
}
