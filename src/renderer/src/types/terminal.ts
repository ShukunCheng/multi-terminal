export interface TerminalTab {
  id: string
  title: string
  pid: number
  shell: string
  isAlive: boolean
  // True when this terminal is running Claude Code (detected later in Phase 4)
  isClaudeCode: boolean
}
