---
description: Check diff vs main, write tests for changed files, report coverage
allowed-tools: Bash, Read, Edit, Write, Glob, Grep, Agent
---

# Coverage for Changed Files

## Goal

For **every** changed source file vs main — regardless of whether it already has a test file or not — ensure tests exist that achieve **100% statement, branch, and function coverage**. If a test file doesn't exist, create one. If it does exist, extend it to close coverage gaps.

## Step 1 — Discover changed files

Fetch latest remote main and get all files changed on this branch (committed + uncommitted):

```bash
git fetch origin main
git diff origin/main --name-only --diff-filter=ACMR
```

### Filter rules

- Include: all source code files (`.ts`, `.tsx`, `.js`, `.jsx`, `.py`, `.cs`, `.go`, etc.)
- Exclude: test files (`*.test.*`, `*.spec.*`, `__tests__/`)
- Exclude: config files (`*.config.*`, `tailwind.*`, `eslint.*`)
- Exclude: type-only files (`*.d.ts`)
- Exclude: docs, build output, `.claude/`, lock files, `*.json`, `*.md`

**CRITICAL: Zero tolerance for skipping.** Every changed source file that contains logic MUST have tests written or extended. The ONLY acceptable reason to skip a file is if it is genuinely impossible to test (e.g., type-only `.d.ts` files, pure config). "No existing test file" is NOT a reason to skip — create one. "Complex mocking required" is NOT a reason to skip — do the mocking.

## Step 2 — For EVERY changed source file

**CRITICAL: Process EVERY file in the list. ZERO tolerance for skipping.**
- Do NOT skip because "it's simple" or "low risk"
- Do NOT skip because "tests already exist" — verify coverage gaps
- Do NOT skip because the file is large — process it anyway
- Do NOT skip because "no test infrastructure exists" — create the test file
- Do NOT skip because "mocking is complex" — do the mocking
- Do NOT batch or summarize — each file gets individual analysis and tests
- If you run out of context, stop and tell the user which files remain
- If you skip ANY file, you MUST explain why it is genuinely impossible to test (not just hard)

Do the following for **each** file — no exceptions, no skipping:

1. **Read the file** to understand its logic and all code paths.
2. **Identify the existing test file** by looking for matching test files in the same or sibling directory.
3. **If no test exists**, create one following existing conventions in the project.
4. **Analyze all paths** — every branch (`if/else`, `switch`, ternary, `??`, `?.`), every function, every loop, every error handler.
5. **Write or extend tests** targeting **100% statement, branch, and function coverage**:
   - Happy path for each function/component
   - All conditional branches (both sides of every `if`)
   - Error/exception paths (catch blocks, error states)
   - Edge cases (null, undefined, empty arrays, zero counts, boundary values)
6. **Run the tests** and verify they pass before moving to the next file.

## Step 2.5 — Progress tracking

After processing each file, print a progress line:
```
[X/N] ✓ path/to/file — Y tests written/updated
```

If ALL files are not processed before moving to Step 3, STOP and list the remaining files. Do NOT proceed to coverage reports until every file has been handled.

## Step 3 — Run coverage reports

Run coverage using the project's test runner with coverage enabled. Detect the test framework from project config (e.g., `vitest`, `jest`, `pytest`, `dotnet test`, `go test`).

## Step 4 — Fix gaps

For every file below 100% in **any** dimension:

1. Read the coverage report to identify specific uncovered lines/branches/functions.
2. Write additional tests to cover them.
3. Re-run coverage.
4. Repeat until 100% or until the gap is genuinely unreachable.

**Genuinely unreachable** means: defensive null checks on types that can't be null at runtime, framework-injected code paths, or internal runtime callbacks. Document these in the Notes column.

## Step 5 — Display results

Present a **single unified table** with all changed files:

| File | Line % | Branch % | Function % | Tests | Notes |
|------|--------|----------|------------|-------|-------|

Coverage dimensions:
- **Line** — every executable line hit
- **Branch** — every if/else, switch, ternary branch taken
- **Function** — every function/method called

If any file is below 80%, explain which lines/branches are uncovered and attempt to add tests. If 100% is unreachable, note it.

## Step 6 — Cleanup

Delete all coverage output files.
