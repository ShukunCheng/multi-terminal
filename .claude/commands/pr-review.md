---
description: Thorough PR review of all changes compared to main branch.
allowed-tools: Bash(git:*), Agent
---

# PR Review

Perform a thorough code review of all changes on the current branch compared to remote main (origin/main).

Use the repository's CLAUDE.md for guidance on style and conventions. Be constructive and helpful in your feedback.

## Phase 1: Gather Context

First, fetch the latest remote main to ensure we compare against the same base GitHub uses:

```bash
git fetch origin main
```

Then run these in parallel — note: we use `origin/main` (not local `main`) as the base:

```bash
# Full diff: all committed + uncommitted changes vs remote main
# This combines: commits on branch + staged changes + unstaged changes
git diff origin/main --stat
```

```bash
# Full diff content (committed + uncommitted vs remote main)
git diff origin/main
```

```bash
# All commits on this branch not yet on remote main
git log origin/main..HEAD --oneline
```

```bash
# Show any uncommitted changes (staged + unstaged) separately for awareness
git status --short
```

IMPORTANT: All diff commands MUST use `origin/main` as the base, NOT `main`. This ensures we review the exact same changes that GitHub's PR review will see. The diff includes ALL changes: every commit on the branch AND any uncommitted modifications.

## Phase 2: Review

Launch three review agents in parallel, passing each the full diff as context:

### Agent 1: Correctness & Security

Review for:
- **Critical bugs**: logic errors, off-by-one, null/undefined crashes, wrong comparisons, missing awaits
- **Security vulnerabilities**: XSS, injection, exposed secrets, unsafe deserialization, missing auth checks
- **Breaking changes**: changed interfaces, removed exports, renamed props, altered API contracts
- **Missing error handling**: unhandled promise rejections, missing try/catch, swallowed errors

### Agent 2: Architecture & Quality

Review for:
- **Code quality and best practices**: follow CLAUDE.md conventions, verify structured logging, translation keys, safe date parsing
- **Pattern violations**: code that breaks established codebase conventions (check CLAUDE.md rules)
- **Duplication**: copy-pasted code that should use existing utilities or shared abstractions
- **Leaky abstractions**: internal details exposed, broken encapsulation
- **Dead code**: unused imports, unreachable branches, commented-out code left behind
- **Type safety**: `any` casts, missing null checks, loose typing where strict types exist

### Agent 3: Performance & Testing

Review for:
- **Performance**: unnecessary re-renders, missing memoization on hot paths, N+1 patterns, unbounded data structures
- **Test coverage**: new logic without test coverage, changed behavior without updated tests
- **Broken tests**: existing tests that would fail due to the changes
- **Concurrency**: race conditions, missing cleanup, event listener leaks

## Phase 3: Report

Aggregate findings from all three agents. Report using this exact format:

```markdown
## 📋 Code Review Summary

**PR:** #<number> — <title>
**Branch:** `<branch>` → `main`
**Files changed:** <count>
**Base:** `origin/main` (fetched at review time)

---

### Critical (must fix before merge)
- **[file:line]** Description of issue

### Major (should fix)
- **[file:line]** Description of issue

### Minor (nice to fix)
- **[file:line]** Description of issue

### ✅ What looks good
- Areas that look good / well-implemented patterns worth noting

---

*Reviewed by Claude Code — aligned with CLAUDE.md conventions*
```

Skip empty severity sections. If no issues found, say "No issues found — PR looks clean."
