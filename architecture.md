# Multi-Terminal Architecture

## What is this app?

A terminal emulator (like Windows Terminal or iTerm2) built with Electron. It runs real shell sessions (PowerShell, bash, etc.) and will eventually have deep Claude Code integration.

## How the app is built

The app has 3 separate "zones" that talk to each other:

```
┌─────────────────────────────────────────────────┐
│  RENDERER (React UI - what you see)             │
│  - Tab bar, terminal display, sidebar           │
│  - Uses xterm.js to render terminal output      │
│  - Zustand store manages tab state              │
├─────────────────────────────────────────────────┤
│  PRELOAD (Security bridge)                      │
│  - Sits between Renderer and Main               │
│  - Only exposes safe functions to the UI        │
├─────────────────────────────────────────────────┤
│  MAIN (Electron backend - has full OS access)   │
│  - Spawns real shell processes via node-pty      │
│  - Sends shell output back to the UI            │
│  - Will later watch Claude Code session files   │
└─────────────────────────────────────────────────┘
```

## How data flows when you type in a terminal

```
You type "ls" in the terminal
  → xterm.js captures the keystrokes
  → Sends via IPC to Main process: "write 'ls' to terminal #5"
  → Main process writes to the real shell (PowerShell/bash)
  → Shell runs the command, produces output
  → node-pty captures the output
  → Main sends output back via IPC: "terminal #5 has new data"
  → xterm.js renders the output on screen
```

## File map

### Config
- `package.json` — dependencies and scripts
- `electron.vite.config.ts` — build config for 3 zones (main, preload, renderer)
- `tsconfig*.json` — TypeScript config

### Shared (used by both Main and Renderer)
- `src/shared/ipc-channels.ts` — names for all IPC message types (like "pty:write", "pty:data")

### Main process (backend, has OS access)
- `src/main/index.ts` — app startup, creates the window
- `src/main/pty-manager.ts` — manages all shell processes (spawn, write, resize, kill)
- `src/main/ipc-handlers.ts` — listens for messages from UI and calls pty-manager

### Preload (security bridge)
- `src/preload/index.ts` — exposes `window.electronAPI` to the UI with safe methods

### Renderer (React UI)
- `src/renderer/index.html` — HTML shell
- `src/renderer/src/main.tsx` — React entry point
- `src/renderer/src/App.tsx` — main layout: tab bar on top, terminal area below
- `src/renderer/src/stores/tab-store.ts` — Zustand store: list of tabs, which is active, create/close/switch
- `src/renderer/src/components/terminal/XTermInstance.tsx` — wraps xterm.js for one terminal (handles spawn, I/O, resize)
- `src/renderer/src/components/terminal/TerminalTabBar.tsx` — the tab bar with + button
- `src/renderer/src/styles/globals.css` — dark theme (Catppuccin Mocha colors)
- `src/renderer/src/types/terminal.ts` — TypeScript type for a tab
- `src/renderer/src/types/electron.d.ts` — TypeScript type for window.electronAPI

## Layout system (Phase 2)

Tabs can be split into panes using a **binary tree**:

```
Single terminal:        After splitting:          After splitting again:
┌──────────┐            ┌─────┬─────┐            ┌─────┬─────┐
│          │            │     │     │            │     │  B  │
│    A     │     →      │  A  │  B  │     →      │  A  ├─────┤
│          │            │     │     │            │     │  C  │
└──────────┘            └─────┴─────┘            └─────┴─────┘

Tree: Leaf(A)           Tree: Split(             Tree: Split(
                          left: Leaf(A)            left: Leaf(A)
                          right: Leaf(B)           right: Split(
                        )                            left: Leaf(B)
                                                     right: Leaf(C)
                                                   )
                                                 )
```

The **Allotment** library renders each split as a resizable container.
User drags a tab to an edge of another pane → creates a new split.

### Layout files (Phase 2 — implemented)
- `src/renderer/src/lib/layout-tree.ts` — tree data structure and operations (split, remove, find)
- `src/renderer/src/components/layout/PaneContainer.tsx` — renders the tree recursively using Allotment, handles drag-drop split zones
- `src/renderer/src/stores/tab-store.ts` — uses layout tree + Map of tabs (not a flat array anymore)

### How splitting works
1. User clicks the split button (or drags a tab to a pane edge)
2. `splitTerminal()` in the store is called
3. It finds the pane in the layout tree, creates a new terminal, and replaces the leaf with a split node
4. PaneContainer re-renders: the split node becomes an `<Allotment>` with two child `<PaneContainer>`s
5. Each child renders its own `<XTermInstance>` which spawns a real shell process

### How closing a pane works
1. User clicks the close button on a tab
2. `closeTab()` finds the pane in the tree, removes it
3. The surviving sibling node takes over the parent split's spot in the tree
4. The shell process is killed

### Keyboard shortcuts
- `Ctrl+T` — new terminal (splits the active pane to the right)
- `Ctrl+W` — close active terminal
- `Ctrl+\` — split active pane to the right
- `Ctrl+-` — split active pane downward

### Drag-to-split
- Tabs in the tab bar are draggable
- Dragging over a pane shows blue overlay on the closest edge
- Dropping creates a split in that direction
