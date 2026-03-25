---
description: Implement a task with built-in self-review. Delivers clean, verified code with no issues.
allowed-tools: Bash(git:*), Read, Write, Edit, Grep, Glob, Agent
---

# Implement with Self-Review

Implement the requested task, then automatically review and fix all issues before delivering.

**Task:** $ARGUMENTS

## Phase 1: Implement

Implement the task following all CLAUDE.md rules and project conventions. Do the work as you normally would — read relevant files, understand context, write code.

## Phase 2: Self-Review (MANDATORY — do NOT skip)

After implementation is complete, review your own changes before presenting them:

1. Run `git diff HEAD` to see all uncommitted changes
2. For each changed **source file** (skip test files), check every item below:

### Correctness Checklist
- [ ] No logic errors, off-by-one, null/undefined crashes
- [ ] No missing awaits on async calls
- [ ] No swallowed errors in catch blocks (must log appropriately)
- [ ] No silent early returns without feedback
- [ ] Explicit flags over fragile heuristics

### Quality Checklist
- [ ] No dead code: unused imports, unreachable branches, commented-out code
- [ ] No duplicate logic — reuse existing utilities (search codebase first)
- [ ] Error catch blocks include logging
- [ ] Follows project conventions from CLAUDE.md (if present)

## Phase 3: Fix

Fix every issue found in Phase 2 directly. Do not report issues and wait — fix them immediately.

## Phase 4: Verify

Run verification based on what changed:
- If a build command exists (e.g., `npm run build`, `dotnet build`), run it
- If tests exist for changed files, run them
- If a linter is configured, run it on changed files

If any check fails, fix and re-run until green.

## Phase 5: Deliver

Present the final result with:

1. **What was implemented** — brief summary of the change
2. **Files changed** — table of files and what changed in each
3. **Self-review** — "Passed" or list of items that were caught and fixed
4. **Verification** — build + test results

Do NOT mention issues you found and fixed as open items — they are resolved. The user receives clean, final code.
