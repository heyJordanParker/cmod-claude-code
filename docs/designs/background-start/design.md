# A session starts under the id cmod gave it, also without Herdr

Board thread th_rfks7ahe52tw.

## Problem

On a computer without Herdr, an agent cannot start a copy of itself. A mod such as total recall calls `sessions.start` with `asAgent: true`, and cmod refuses the session every time: "started the asAgent session as <one id>, not the id <another> cmod gave it." The refused session keeps running with no owner. It stops anyone who installs cmod with a mod that copies its agent, and has no Herdr.

Source: cmod's builder 2 hit it in the run of th_bkqervm6pusw, with Claude Code 2.1.357 and cmod-claude-code 0.1.57.

### Cause

Without Herdr, this mod's program starts the session with `claude --bg`. Claude Code gives such a session an id of its own and ignores `--session-id`. The program also left the id cmod gave it out of the arguments, so nothing said so.

With it taken away: in a test home without Herdr, the same start gives a running session under the id cmod gave, and its first prompt is answered.
With it back: in a second test home, program 0.1.57 fails with the message above, and the session it started runs on under the other id.

## cmod-claude-code

### Capabilities

No line changes. This gives back "A person can start a Claude Code session as any of their agents" on a computer without Herdr.

### Precedent

Docker's runtimes, as `Precedent.md` records. `runc create <container-id>` runs the container under the id its caller gives, and never picks one.

### API changes

None. `launch` already takes `native`, the id the session is to have.

### Depends on

Nothing new.

## Overlaps

None. cmod changes nothing, as its orchestrator said in the thread. Its refusal stays, and no longer has a case.

## UX changes

None.

## Architecture

1. **One Precedent?** Yes. Nothing is taken from a second system.
2. **Does it still hold for the whole system?** Yes. A start in a terminal and one in the background now both keep the id.
3. **What does the work need from first principles?** One id per session, chosen by cmod before the start.
4. **Does today's Architecture support that?** Yes. Claude Code keeps the id of a background session it resumes, so a new one is resumed too.
5. **One simple call?** Yes. `launch` stays the one call, and `cmod-claude-code detach` decides how.

`claude --bg --resume <id>` keeps the id only when the session's transcript holds a row with a uuid. Four transcripts were tried in Claude Code 2.1.357, each in its own home:

| The transcript before the start | The session |
| --- | --- |
| none | takes the id, never runs |
| empty | takes the id, never runs, and the file is set aside |
| a title only | takes the id, never runs, and the file is set aside |
| one empty `system` row | runs, and answers the first prompt |

So `launch` will hand `detach` the id as `--session-id`, as it does for a start in a terminal. `detach` will write a transcript that holds one empty `system` row, then resume it. The model never gets that row, and `cmod sessions read` never lists it. When Claude Code refuses the start, `detach` deletes the transcript, so no empty session stays behind. When the id already has a transcript, the start fails and that transcript stays as it is.

**One thing differs.** Claude Code tells mods that such a session was resumed, not started. In cmod, a session with a parent or metadata still records both.

The start writes one row more. Nobody waits on it.

## Verification

- `cd cli && bun test tests/background-start.test.ts` starts a session in the background with a stand-in for Claude Code that keeps an id only as the real one does. It prints the id cmod gave. It fails before the change.
- A start Claude Code refuses says why, and leaves no transcript.
- In a test home without Herdr, `sessions.start` with `asAgent: true` runs through the built program, cmod 33.20.0, and Claude Code 2.1.357.

Undo: revert the one commit.

## Done when

- In a test home without Herdr, `sessions.start` with `asAgent: true` gives a running session with the id cmod gave it.

## Revisions

1. The first.
