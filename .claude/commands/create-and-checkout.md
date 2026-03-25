---
allowed-tools: Bash(git:*), AskUserQuestion
description: Create a new branch from main and check it out
argument-hint: <branch-name>
---

# Create and Checkout Branch from Main

## Context

Current branch: !`git branch --show-current`

## Your task

Create a new git branch from the latest `origin/main` and check it out, carrying over any uncommitted changes.

**Behavior:**
1. If no branch name is provided as argument `$ARGUMENTS`, ask the user for the new branch name using AskUserQuestion
2. Fetch latest from origin: `git fetch origin main`
3. Stash any uncommitted changes (if any exist): `git stash`
4. Create and checkout the new branch from `origin/main`: `git checkout -b <branch-name> origin/main`
5. Pop the stash to restore uncommitted changes (if stashed): `git stash pop`
6. Update local main branch to match remote: `git fetch origin main:main`
7. Display success message with the new branch name

**Important Notes:**
- Always branch from the latest `origin/main`
- Do not push the branch — only create it locally
- If the branch already exists, inform the user and ask for a different name
- If there are no uncommitted changes, skip the stash/pop steps
- If `git stash pop` has merge conflicts, inform the user
