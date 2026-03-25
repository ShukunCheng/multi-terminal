# Multi-Terminal: Claude Code-Friendly Terminal App

## Context

Build a standalone terminal emulator app with deep Claude Code integration. The app should function as a full terminal (PTY-backed) with additional features: sidebar showing tabs/agents, drag-to-split panes, automatic sub-agent detection when running Claude Code, and a Detail/Analysis view mode toggle.

Inspired by [claude-esp](https://github.com/phiat/claude-esp) TUI (see screenshot reference), but as a standalone desktop app rather than a terminal-based TUI.

The repo is empty (just README.md). This is a greenfield project.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop shell | **Electron** |
| UI framework | **React 18 + TypeScript** |
| Terminal rendering | **xterm.js** + WebGL addon |
| PTY backend | **node-pty** (ConPTY on Windows) |
| Split panes | **Allotment** (VS Code-derived) |
| State management | **Zustand** |
| File watching | **chokidar** (reliable cross-platform) |
| Build tool | **electron-vite** |
| Packaging | **electron-builder** |

---

## Project Structure

```
src/
  main/                          # Electron main process
    index.ts                     # App entry, window creation
    pty-manager.ts               # node-pty spawn/write/resize/kill
    ipc-handlers.ts              # All IPC channel registrations
    claude-session-watcher.ts    # Watch ~/.claude/projects/ for sessions
    jsonl-streamer.ts            # Tail JSONL files, emit parsed entries
    process-monitor.ts           # Detect claude.exe in PTY child processes

  preload/
    index.ts                     # contextBridge API exposure

  renderer/src/
    main.tsx                     # React root
    App.tsx                      # Layout: sidebar + pane area
    stores/
      tab-store.ts               # Tabs, layout tree, active tab
      claude-store.ts            # Sessions, agents, JSONL entries
    components/
      layout/
        Sidebar.tsx              # Left sidebar with tab list + agent tree
        PaneContainer.tsx        # Recursive Allotment split pane renderer
      terminal/
        XTermInstance.tsx         # xterm.js React wrapper
        TerminalTabBar.tsx        # Tab header with title, mode toggle, close
      claude/
        AnalysisView.tsx          # Filtered JSONL display
        AnalysisToolbar.tsx       # [Thinking] [Tools] [Output] toggles
        AgentTreeView.tsx         # Session -> Agent tree in sidebar
    lib/
      layout-tree.ts             # Binary tree model for split panes
      claude-analysis.ts         # JSONL filter/summarize logic
    types/
      terminal.ts                # Tab, Pane, Layout types
      claude.ts                  # Session, Agent, JSONL entry types
      ipc.ts                     # IPC channel names and payloads

  shared/
    ipc-channels.ts              # Channel name constants
```

---

## Architecture

### Data Flow: Terminal

```
User input -> xterm.js onData -> IPC pty:write -> node-pty stdin
                                                      |
node-pty stdout -> IPC pty:data -> xterm.js write -> WebGL render
```

### Data Flow: Claude Code Detection

```
PTY spawns shell -> user runs `claude`
  -> process-monitor detects claude.exe in child process tree (2s poll)
  -> session-watcher encodes cwd (D:\foo -> D--foo)
  -> watches ~/.claude/projects/D--foo/ for new .jsonl files
  -> maps PTY tab to Claude session
  -> sidebar shows Claude indicator on tab
  -> starts monitoring <session>/subagents/ for new agent files
```

### Data Flow: Analysis Mode

```
User toggles Analysis on a Claude Code tab
  -> xterm.js hidden (display:none, still receives data)
  -> jsonl-streamer tails session .jsonl file
  -> entries filtered by AnalysisToolbar toggles
  -> AnalysisView renders: text, tool calls, errors (hides: thinking, verbose output)
  -> toggle back to Detail: xterm.js shown instantly (fully current)
```

### Tab Model (discriminated union)

```typescript
type Tab = PtyTab | JsonlViewerTab;

PtyTab:     kind='pty'           # Real terminal with PTY
JsonlViewerTab: kind='jsonl-viewer'  # Read-only subagent JSONL stream
```

### Layout Model (binary tree)

```
LayoutNode = LayoutLeaf | LayoutSplit
  LayoutLeaf:  { terminalId }
  LayoutSplit: { direction, first: LayoutNode, second: LayoutNode }
```

Rendered recursively: splits become `<Allotment>`, leaves become `<XTermInstance>`.

---

## Implementation Phases

### Phase 1: Working Terminal with Tabs
**Goal**: Electron app with multiple terminal tabs, basic tab bar.

1. Scaffold project with `electron-vite` (React + TypeScript template)
2. Install deps: `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-webgl`, `node-pty`, `zustand`
3. `src/shared/ipc-channels.ts` - define `pty:*` channel constants
4. `src/main/pty-manager.ts` - spawn/write/resize/kill PTY instances
5. `src/main/ipc-handlers.ts` - register IPC handlers for PTY ops
6. `src/preload/index.ts` - expose `electronAPI.pty.*` via contextBridge
7. `src/renderer/src/components/terminal/XTermInstance.tsx` - xterm.js wrapper with FitAddon, WebglAddon, ResizeObserver
8. `src/renderer/src/stores/tab-store.ts` - flat tab list, create/close/switch
9. `src/renderer/src/App.tsx` - tab bar + terminal area
10. Test: multiple tabs, each running PowerShell

**Key risks**: node-pty native rebuild against Electron (`@electron/rebuild`), xterm.js sizing (use `requestAnimationFrame` + `ResizeObserver`)

### Phase 2: Split Panes + Drag-to-Split
**Goal**: Drag tabs to split into horizontal/vertical panes.

1. `src/renderer/src/lib/layout-tree.ts` - binary tree with split/unsplit/move ops (unit testable)
2. `src/renderer/src/components/layout/PaneContainer.tsx` - recursive Allotment renderer
3. Update `tab-store.ts` with layout tree, `splitPane()`, `moveTerminalToPane()`
4. Native HTML drag-and-drop on tab headers -> detect drop edge -> split
5. DragOverlay component for visual feedback
6. ResizeObserver triggers `fitAddon.fit()` + `pty:resize` on split changes

### Phase 3: Sidebar
**Goal**: Left sidebar with tab list and tree hierarchy.

1. `src/renderer/src/components/layout/Sidebar.tsx` - collapsible left panel
2. Tab list items with title, status indicator, click-to-focus
3. Context menu: Close, Split Right, Split Down, Rename
4. Toggle with Ctrl+B
5. Allotment for sidebar/pane area split

### Phase 4: Claude Code Session Detection
**Goal**: Detect Claude Code running in a terminal, show in sidebar.

1. `src/main/process-monitor.ts` - poll child process tree for `claude.exe` (use `windows-process-tree` on Windows)
2. `src/main/claude-session-watcher.ts` - chokidar watch on `~/.claude/projects/<encoded-cwd>/`
3. Map new JSONL files to PTY tabs by matching encoded cwd
4. `src/main/jsonl-streamer.ts` - tail JSONL files (read from offset on fs.watch events, buffer partial lines)
5. IPC events: `claude:session-detected`, `claude:agent-discovered`
6. `src/renderer/src/stores/claude-store.ts` - sessions, agents
7. `src/renderer/src/components/claude/AgentTreeView.tsx` - sidebar tree under Claude tabs

### Phase 5: Analysis Mode
**Goal**: Toggle between raw terminal (Detail) and parsed JSONL view (Analysis).

1. `src/renderer/src/lib/claude-analysis.ts` - filter JSONL entries:
   - KEEP: text blocks, tool_use summaries, errors
   - HIDE: thinking, verbose tool_result, file-history-snapshot, streaming progress
2. `src/renderer/src/components/claude/AnalysisToolbar.tsx` - toggle buttons: [Thinking] [Tools] [Output]
3. `src/renderer/src/components/claude/AnalysisView.tsx` - scrollable timeline of filtered entries
4. Mode toggle on tab header: Detail | Analysis
5. xterm.js stays alive (hidden) during Analysis mode for instant switch-back

### Phase 6: Subagent Tabs
**Goal**: Open sub-agents as separate JSONL viewer tabs.

1. Monitor `<session>/subagents/` for new `agent-*.meta.json` files
2. Read meta to get agentType + description
3. Show in sidebar tree: Session -> Main -> [Agent-1, Agent-2, ...]
4. Click agent in sidebar -> opens `JsonlViewerTab` tailing that agent's JSONL
5. JsonlViewerTab uses same AnalysisView component with filters

### Phase 7: Polish
- Keyboard shortcuts: Ctrl+T (new tab), Ctrl+W (close), Ctrl+Tab (next), Ctrl+\ (split)
- Dark theme (matching claude-esp aesthetic)
- Settings persistence (window size, default shell, theme)
- Packaging with electron-builder (Windows NSIS installer)

---

## Key Technical Decisions

- **Zustand in renderer only** - main process is stateless service layer, avoids cross-process state sync complexity
- **chokidar over fs.watch** - reliable recursive watching on Windows
- **xterm.js kept alive when hidden** - preserves scrollback, cursor, WebGL context; instant switch back
- **Analysis mode reads JSONL, not PTY output** - parsing raw ANSI terminal output would be fragile; JSONL is structured and reliable
- **Process tree polling (2s) for Claude detection** - simpler than kernel hooks, fast enough (Claude takes 2-3s to start)
- **Binary tree for layout** - natural model for nested splits, maps directly to Allotment nesting

---

## Claude Code JSONL Format Reference

- Path: `~/.claude/projects/<encoded-cwd>/<session-id>.jsonl`
- CWD encoding: `D:\multi-terminal` -> `D--multi-terminal`
- Subagents: `<session-id>/subagents/agent-<id>.jsonl` + `agent-<id>.meta.json`
- Entry types: `user`, `assistant`, `progress`, `system`, `file-history-snapshot`
- Assistant content blocks: `text`, `thinking`, `tool_use`, `image`
- Meta.json: `{"agentType": "Explore", "description": "..."}`

---

## Verification

After each phase:
- **Phase 1**: Open app, create multiple tabs, type commands in each, verify output renders correctly
- **Phase 2**: Drag tab to edge of another -> verify split. Resize. Close pane -> verify merge
- **Phase 3**: Toggle sidebar, verify tab list updates, click to switch
- **Phase 4**: Run `claude` in a terminal tab -> verify sidebar shows Claude session + agent tree
- **Phase 5**: Toggle Analysis mode -> verify filtered view. Toggle back -> terminal is current
- **Phase 6**: When Claude spawns sub-agents -> verify they appear in tree, click opens JSONL viewer
- **Phase 7**: Test keyboard shortcuts, packaging, installer
