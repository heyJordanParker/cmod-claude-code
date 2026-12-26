# A reloaded session runs its new plugins before the next message

## Request

none

## Related requests

> Shit should be fast & not accumulate.

Jordan, on work that leaves things behind. A session on old plugin code is such a thing.

## Problem

anyhost's orchestrator reloaded its session at 12:35 UTC on 12-26 to get a fixed `list_agents`. The skills reloaded. A Board message then started a turn of 12 minutes, and `list_agents` failed in it as before. The plugins reloaded at 12:49.

### Cause

1. The session worked on with the old plugin code. Its transcript holds the skills' reload at 12:35:30, a message at 12:35:34, and the plugins' reload at 12:49:23.
2. `reload` ran `/reload-skills`, waited for it, and queued `/reload-plugins` 1 ms later. Claude Code runs a queued command only while no turn runs, and a message that waits starts its turn first.
3. cmod heard that the reload was done after the first command. A refusal of the second reached only this mod's log.

**Root cause:** the decision that a reload is two commands, one after the other.
**Also causes:** nothing else. `reload-skills` stands in no other project's code that runs, only in cmod's list of rows to hide.
**Proof:** in a hidden session, a message sent right after the two commands ran between them. With one command, the plugins had reloaded before the message in five of five runs, also when the reload was asked for during a turn.
**Decided by:** cmod-claude-code's orchestrator.

## Why

An agent that reloads to get a fix has it in its next turn.

## Goal

none

## Current state

`cmod sessions reload` runs `/reload-skills`, then `/reload-plugins`, with room for a turn between them.

## Solution

A reload is `/reload-plugins` alone. It finds new and changed Skills too: in a session with a Skill added after its start, `/zebra` was unknown until `/reload-plugins` ran.

`reload` answers once Claude Code starts the command, and throws why when Claude Code refuses it.

## Ways

| | One command | Both commands queued at once |
| --- | --- | --- |
| The plugins reload before a waiting message | yes | no |
| New and changed Skills load | yes | yes |
| Whoever asks hears a refusal | yes | no |

With both queued at once, a message sent right behind them in a hidden session still ran between them.

## User's perspective

A message that waits for a reload is answered with the new plugins and Skills. A refused reload says so to whoever asked for it.

## UX

none

## Architecture

- `src/harness.ts`
  - `reload()`
    - `/reload-skills` (gone)
    - `/reload-plugins`
  - `followReloads(addHook)` (new), hears the command start

1. **One Precedent?** Yes, the module's own.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Nothing may run between the parts of a reload, so it has one part.
4. **Does today's Architecture support that?** Yes.
5. **One simple call?** Yes, `reload()`, as today.

Cost: one command less for each reload.

The mod that asks for the reload can restart in it, so `reload` can't wait for its end.

## cmod-claude-code, `src/`

### Capabilities

No line changes. "A person can reload a Claude Code session" holds again beside a waiting message.

### Precedent

No change.

### API

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: none.
Designs: none.
Other projects: cmod hides two rows of output for a reload, and one is left. It clears the rest of its count at the next command.

## Overlaps

none

## Verification

- `bun test tests/harness.test.ts` passes. The test of the one command failed on the code before.
- In a hidden session, a message sent right after `cmod sessions reload` starts its turn after the plugins reloaded. The same holds when both are sent during a turn.

Undo: revert the one commit.

## Done when

- A session whose reload waits beside a Board message reloads its plugins and Skills before it reads the message.
- A reload Claude Code refuses throws the reason to its caller.

## Revisions

1. The first.
