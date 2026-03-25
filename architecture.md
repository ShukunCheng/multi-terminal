# Multi-Terminal Architecture

## What is this app?

A terminal emulator (like Windows Terminal or iTerm2) built with Electron. It runs real shell sessions (PowerShell, bash, etc.) and will eventually have deep Claude Code integration.

## How the app is built

The app has 3 separate "zones" that talk to each other:

```
┌─────────────────────────────────────────────────┐
│  RENDERER (React UI - what you see)             │
│  - Sidebar (left), terminal panes (right)       │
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
- `src/renderer/src/App.tsx` — main layout: sidebar on left, terminal panes on right
- `src/renderer/src/stores/tab-store.ts` — Zustand store: layout tree + tab map, create/close/split
- `src/renderer/src/components/terminal/XTermInstance.tsx` — borrows terminal DOM from the pool, handles resize
- `src/renderer/src/components/layout/Sidebar.tsx` — left sidebar: terminal list, drag-to-merge, right-click context menu
- `src/renderer/src/components/layout/PaneContainer.tsx` — renders layout tree as nested Allotment splits
- `src/renderer/src/components/icons/Icons.tsx` — SVG icons (terminal, robot, folder, split, etc.)
- `src/renderer/src/lib/terminal-pool.ts` — persistent xterm.js instance pool (terminals survive mount/unmount)
- `src/renderer/src/styles/globals.css` — dark theme (claude-esp inspired)
- `src/renderer/src/types/terminal.ts` — TypeScript type for a tab (includes isClaudeCode flag)
- `src/renderer/src/types/electron.d.ts` — TypeScript type for window.electronAPI

## Terminal pool (why terminals don't restart)

XTermInstance components mount and unmount when you switch entries or merge tabs.
Without the pool, each unmount would destroy the terminal and each mount would spawn
a new shell.

The terminal pool solves this:
1. xterm.js Terminal objects live in the pool permanently (not owned by React)
2. Each terminal has a DOM div that xterm.js renders into
3. When XTermInstance mounts → it moves the terminal's div into its container
4. When XTermInstance unmounts → the div moves back to a hidden holding area
5. The Terminal and PTY keep running the whole time — no restart
6. Only `destroyTerminal()` (called on tab close) actually kills the shell

## Sidebar + entry model

The sidebar shows a list of "entries". Each entry is either:
- **Single**: one terminal, shown fullscreen when selected
- **Group**: multiple terminals merged into split panes

```
Sidebar:                    Terminal area:

Three separate terminals:
┌──────────┐               ┌──────────────────┐
│ pwsh #1  │  ← click →    │ pwsh #1 (full)   │
│ pwsh #2  │               └──────────────────┘
│ pwsh #3  │

After dragging #2 onto #1 to merge:
┌──────────┐               ┌────────┬─────────┐
│ ▼ Group  │  ← click →    │ pwsh#1 │ pwsh#2  │
│   pwsh#1 │               └────────┴─────────┘
│   pwsh#2 │
│ pwsh #3  │
```

### How merging works
1. User drags a sidebar entry onto another entry
2. `mergeEntries()` is called in the store
3. Both entries' terminals are combined into a group with a split layout
4. The dragged entry is removed, the target becomes the group
5. If a group has only 1 terminal left (after closing), it converts back to a single

### How the data flows
- `entries[]` — ordered list of sidebar entries (what you see)
- `tabs: Map` — metadata for every terminal (title, pid, shell, alive)
- `activeEntryId` — which entry is currently shown in the terminal area
- Each group entry has its own `layout: LayoutNode` binary tree for split panes
- Single entries don't need a layout — they just show one terminal fullscreen

### Key files
- `src/renderer/src/stores/tab-store.ts` — entry model, merge/split/close logic
- `src/renderer/src/components/layout/Sidebar.tsx` — sidebar UI with drag-to-merge, group tree, context menu
- `src/renderer/src/components/layout/PaneContainer.tsx` — renders a group's layout tree as split panes
- `src/renderer/src/lib/layout-tree.ts` — binary tree operations (split, remove, find)

### Keyboard shortcuts
- `Ctrl+B` — toggle sidebar
- `Ctrl+T` — new terminal (own sidebar entry)
- `Ctrl+W` — close active terminal
- `Ctrl+\` — split right within current entry (converts single to group)
- `Ctrl+-` — split down within current entry

### Right-click context menu
- On a single entry: Close
- On a group child: Unmerge (pull out to own entry), Close
