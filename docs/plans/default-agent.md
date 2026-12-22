# cmod knows which agent Claude Code starts when none is named

Board thread th_octukppq6ote. Revision 2.

## Problem

Claude Code starts a session with no agent named as the one its settings name under `agent`. On Jordans-M2-MBP that is `cto`. Only this mod reads those settings, and it does not tell cmod. The web app's coming agent menu (#th_7ze74cluikz7) must show that name, and cannot without reading Claude Code's own files.

The menu is this Plan's one reader. So the build waits for Jordan's yes to it in #th_7ze74cluikz7-2zywpj, and on a no this work is canceled.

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
2. `cli/src/serve-catalog.ts` passes it in the `beforeList` answer. cmod asks the program at each list, and the program reads the settings files at each ask and keeps no answer, so a folder no session runs in is as current as any other. For a list already open, the program watches the settings of the person and of each project a session runs in, and tells cmod of a change. A list open for a folder no session runs in reads again when it is next asked for, as its agents do today.
3. `@cmodjs/core` moves to 33.4.0 in all three packages for the type. The manifest keeps its cmod version, because an older cmod ignores the field.

Tests: the person's setting; a project's over the person's; the local file over both; none.

## Verification

On Jordans-M2-MBP, on cmod 33.4.0 after the release, in a temporary project no session has run in:

1. cmod's list marks `cto`.
2. With `"agent": "explorer"` written to the project's `.claude/settings.json`, the next list marks `explorer`, with no session there and no restart of the program.
3. A hidden session started there with no agent named runs as `explorer`. It is ended.
4. With that session ended and the file changed to `engineer`, the next list marks `engineer`, and a new hidden session runs as `engineer`.

The read at each ask is live for agents today: on 2026-12-22 an agent file added to such a folder was in the next `cmod roles --cwd`.

## Done when

For each project, cmod's agent list marks exactly the agent a Claude Code session started there with none named runs as.
