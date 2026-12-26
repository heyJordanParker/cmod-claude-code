# A person splits their usage by worktree on the Accounts page

## Request

> sure but we want a breakdown by worktree too
>
> build it
> <cite>Jordan, 2026-12-26, on oneclaude's Proposal that a project in the usage table is its Git repository</cite>

- "a breakdown by worktree": the usage table shows one split at a time, and Worktree becomes one more. A worktree is a Git checkout, the main one included. oneclaude counts it, and draws it in its browser dashboard.
- "too": it stands beside Project, which stays. This design adds it to the table the Accounts page draws in Claude Code.

## Related requests

> okay, update our CLI proxy & sort this out; we need toh ave accurate data.
> <cite>Jordan, 2026-12-26, on the usage numbers</cite>

## Problem

oneclaude makes a project one row, with all its worktrees in it. A person on the Accounts page then reads that dent used 109 billion tokens in 30 days, and can't read that its worktree `design` used 95 billion of them.

### Cause

1. The Accounts page offers account, model, agent, project, and time.
2. The list stands in `src/oneclaude/usage.ts`. `oneclaude/Pool` answers a table for one split, and names no list of the splits it can answer.

**Root cause:** the page and oneclaude each hold the list of splits, so a new one is added in both.
**Also causes:** nothing somebody hit. The page's list matched oneclaude's dashboard until this split.
**Proof:** a test that looks for Worktree between Project and Time fails on today's page.
**Decided by:** cmod-claude-code's orchestrator

## Why

A person who wants to spend less knows which worktree spends.

## Goal

none

## Current state

The page splits the usage by account, model, agent, project, or time.

## Solution

Worktree is one more split on the page.

## User's perspective

They read what each worktree used without leaving Claude Code. They give up nothing.

## UX

Jordan opens /accounts, and picks 30 days and Project. `dent` stands on top. He presses Worktree and reads that `dent/design` used most of it.

- **Worktree**, between Project and Time, drawn as the other splits and in the place oneclaude's dashboard gives it. Jordan asked for it.
- **The line on Not recorded** shows under Worktree too, and names a third kind of request, in the dashboard's words: "and from a folder whose name can't say which project it was". Without it the line would be false once oneclaude counts by repository.

```diff
 ## Split the usage
-Sees: one row per account, model, agent type, project, or time. Time picks hours, days, or weeks to fit the period. There is no split by Skill.
+Sees: one row per account, model, agent type, project, worktree, or time. A project is its Git repository, with all its worktrees and subfolders, or a folder outside any. A worktree's row names its project first, as in dent/design, and a project's main checkout has the project's name alone. Time picks hours, days, or weeks to fit the period. There is no split by Skill.
 Goes to: stays
```

## Architecture

- `oneclaude/Pool`, oneclaude's program
  - `usage({ period, by, units })` counts, names, and orders the rows
    - `by` takes `worktree` (new, oneclaude's)
- `src/oneclaude/`
  - `usage.ts` lists the splits, + Worktree
  - `accounts.tsx` draws the table, + the third kind of Not recorded
- `types/index.d.ts`: `Breakdown`, + `worktree`

1. **One Precedent?** Yes, Lens: the mod serves the data, and this page draws it.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One table for each split, counted by oneclaude. Nothing is stored here.
4. **Does today's Architecture support that?** Yes. The page keeps its own words for each split, as each client of oneclaude does.
5. **One simple call?** Yes, `usage`, as today.

It ships after the oneclaude version that answers `worktree`, because an older one answers that call with the table by account.

## cmod-claude-code, `src/oneclaude`

### Capabilities

The other groups do not change. Accounts:

- A person can see the usage of each Claude account.
- A person can see when each Claude account resets.
- A person can see the usage of each Codex account.
- A person can see which agents run on each account.
- A person can see what their usage cost.
```diff
-- A person can see what each model, agent type, and project used.
+- A person can see what each model, agent type, project, and worktree used.
```
- A person can see their usage of each day.
- A person can read the log of what happened to their accounts.
- A person can open their usage dashboard.
- A person can sign in to a Claude account.
- A person can add a Claude account.
- A person can use a reset on a Claude account.
- A person can retry a Claude account that failed.
- A person can ask Claude to optimize their usage.

### Precedent

Lens and k9s, unchanged.

### API

No call of `Module.md` changes. The page asks `usage` of `oneclaude/Pool` with one more value of `by`.

### Depends on

- oneclaude (`oneclaude/Pool`), only while it provides its interface

## Related work

Decisions: none
Designs: none here
Other projects: oneclaude counts by repository and by worktree, in its design `project-is-its-repository`.

## Overlaps

none. oneclaude owns what a project and a worktree are.

## Verification

1. `bun test ./tests/pool.test.ts`: Worktree stands between Project and Time, a press shows a row for each worktree, and the line names the third kind.
2. A hidden Claude Code session on this checkout: /accounts shows Worktree, and a press draws the table.
3. `cmod check` and `bun run test` pass.

Undo: revert the one commit.

## Done when

- On the Accounts page, Worktree stands between Project and Time, and choosing it shows one row for each worktree: checks 1 and 2.

## Revisions

1. The first.
