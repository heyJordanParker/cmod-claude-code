# cmod knows which agent Claude Code starts when none is named

Board thread th_octukppq6ote. Revision 1.

## Problem

Claude Code starts a session with no agent named as the one its settings name under `agent`. On Jordans-M2-MBP that is `cto`. Only this mod reads those settings, and it does not tell cmod. The web app's coming agent menu (#th_7ze74cluikz7) must show that name, and cannot without reading Claude Code's own files.

## Modules

- cmod-claude-code's catalog (`cli/`). `Module.md` is unchanged.
- Depends on cmod 33.4.0, whose `beforeList` answer takes `defaultAgent` and whose listed agents carry `isDefault`. An older cmod ignores the field.
- Overlaps: none. cmod marks the agent in its list, and the web app draws it.

## Capability changes

```diff
- - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call, and starts a session as any of its agents (`cli/src/catalog.ts`).
+ - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

## UX changes

None in Claude Code. The web app's menu shows the name, in its own Plan.

## Precedent

Claude Code's own settings order: `.claude/settings.local.json` of the project, then its `.claude/settings.json`, then the person's `settings.json`. The first that names an `agent` wins.

## Architecture

1. `cli/src/catalog.ts`: a project's catalog reads `agent` from those files in that order, and answers `defaultAgent: { name }`, or `null` when none names one.
2. `cli/src/serve-catalog.ts` passes it in the `beforeList` answer. The program already watches the settings files of the person and of each project a session runs in. A changed one makes it tell cmod, so the list reads again.
3. `@cmodjs/core` moves to 33.4.0 in all three packages for the type. The manifest keeps its cmod version, because an older cmod ignores the field.

Tests: the person's setting; a project's over the person's; the local file over both; none.

## Verification

On Jordans-M2-MBP, on cmod 33.4.0 after the release, in a temporary project:

1. cmod's list marks `cto`, and a hidden session started there with no agent named runs as `cto`.
2. With `"agent": "explorer"` in the project's `.claude/settings.json`, the list marks `explorer`, and a hidden session started there runs as `explorer`.
3. With the project's file changed to `engineer`, the list marks `engineer` with no restart of the program.

## Done when

For each project, cmod's agent list marks exactly the agent a Claude Code session started there with none named runs as.
