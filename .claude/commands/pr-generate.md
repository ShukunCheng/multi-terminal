# Create PR from build.md

## Arguments

- `$ARGUMENTS` — Format: `<target-branch> <pr-title-prefix>`
  - Example: `/project:create-pr develop fix(auth): implement token refresh`
  - The first word is the target branch, the rest is the PR title prefix

## Instructions

You are creating a pull request based on the `build.md` file in the project root. Follow these steps precisely:

### Step 1: Parse Arguments

Extract from `$ARGUMENTS`:
- **Target branch**: the first word
- **PR title prefix**: everything after the first word (must start with `fix(...):` or `feat(...):`)

If arguments are missing or malformed, ask the user to provide them in the format:
```
/project:create-pr <target-branch> <fix|feat>(scope): description
```

### Step 2: Read build.md

Read the `build.md` file from the project root. This file contains:
- Bugs and features worked on (possibly with Azure DevOps task numbers)
- Files changed and why

If `build.md` does not exist, **do not stop**. Instead, fall back to git-based analysis:
1. Run `git diff <target-branch>...HEAD --name-only` to get all changed files
2. Run `git log <target-branch>..HEAD --oneline` to get commit history
3. Run `git diff <target-branch>...HEAD` to read the actual diffs
4. Analyze the diffs and commit messages to infer what bugs were fixed and what features were added
5. Group related file changes together by examining which files were changed in the same commits and how they relate logically
6. Inform the user that `build.md` was not found and the PR description is based on git analysis — ask them to review carefully

### Step 3: Analyze Git Changes

Run these commands to gather information:
1. `git diff <target-branch>...HEAD --name-only` — get all changed files
2. `git log <target-branch>..HEAD --oneline` — get commit history
3. If `build.md` exists, cross-reference the changed files with what's documented in `build.md`
4. If `build.md` does not exist, use the git diffs and commit messages as the primary source of truth

### Step 4: Generate Test Coverage

For each changed file, check test coverage:
1. Look for corresponding test files (patterns: `*.test.*`, `*.spec.*`, `*Tests.*`, `*_test.*`)
2. If a test runner is available (e.g., `dotnet test`, `npm test`), attempt to run tests with coverage for the changed files
3. Build a coverage summary list

### Step 5: Compose PR Body

Structure the PR body in this exact format:

**IMPORTANT: Do NOT use markdown tables anywhere in the PR body. Use bullet lists instead.**

```markdown
## Summary
<!-- One-paragraph summary of the overall changes -->

## Changes

### 🐛 Bug Fixes / ✨ Features

#### [Task #<azure-task-number>] <Short description>
<!-- If no task number, omit the [Task #...] prefix -->

**Related file changes:**
- `path/to/file` — Why this file was changed
- `path/to/another-file` — Why this file was changed

<!-- Repeat for each bug/feature documented in build.md -->

---

### 📊 Test Coverage

- ✅ `path/to/changed-file` → `path/to/test-file`
- ⚠️ `path/to/other-file` → `path/to/test-file` (needs attention)
- ➖ `path/to/infra-file` — Not testable / No tests found

✅ Good (>80%) · ⚠️ Needs attention (50-80%) · ❌ Low (<50%) · ➖ No tests

---

### 📝 Additional Notes
<!-- Any migration steps, breaking changes, deployment notes, or manual testing instructions from build.md -->
```

### Step 6: Create the PR

1. Ensure all changes are committed on the current branch
2. Push the current branch to origin: `git push origin HEAD`
3. Create the PR using GitHub CLI:
   ```bash
   gh pr create \
     --base <target-branch> \
     --title "<pr-title-prefix>" \
     --body "<generated PR body>"
   ```
4. If `gh` is not available, output the full PR title and body so the user can create it manually

### Step 7: Report Result

Show the user:
- The PR URL (if created successfully)
- A summary of what was included
- Any files that were changed in git but NOT documented in `build.md` (flag these as a warning)
- Any items in `build.md` that don't seem to match any file changes (flag as potential issue)

## Important

- Do NOT modify any code files — this command only reads and creates a PR
- If you find discrepancies between `build.md` and actual git changes, warn the user but still proceed
- Always confirm the PR content with the user before actually running `gh pr create`
- If test coverage cannot be determined, mark those files as "➖ Not measured" in the list