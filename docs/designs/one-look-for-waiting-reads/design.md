# A read of a session answers at once, also while cmod asks for a thousand others

## Request

> make sure that ALL of our operations have similar speed standards & fix anything that doesn't

The speed standard gives a read of one session 200 ms, in `docs/designs/speed-standard/design.md`. A read that waits behind others missed it by up to 18 seconds. This design brings it back under that limit.

> time everything in processor seconds, not clock seconds

Every number here is processor time, unless it says clock.

## Related requests

> TESTS TAKE LESS THAN 2 F*CKING MINUTES

The new test adds under a second of work to the suite.

## Problem

A person or an agent reads one session while cmod asks this mod's program for many others. The program answers them one after another, so the one read waits for all of them.

It happened in the minute up to 06:23 UTC on December 26: 1,454 reads of messages and 1,413 of a state took 19.5 seconds of work, and each waited 13 to 18 seconds on average. The log holds 24 minutes with over 900 reads of a state between 16:53 UTC on December 25 and that one.

### Cause

1. In that minute a read of any session waited behind 2,800 others, as `serve.log` shows.
2. The others took 6 to 7 ms each. That is the time to look in each of the 892 project folders for the session's file. On this Mac a read of a session that is gone takes 6.5 ms, and one that reads nothing of a session that exists takes 7.2 ms.
3. Nearly all of them were of sessions that are gone. cmod asks for the state of a session only when that session starts, or after the read of its messages failed. 1,400 sessions did not start in a minute.

**Root cause:** each read finds its session on its own. `sessionFolder` in `cli/src/cmod/history.ts` looks in every project folder each time, so the work grows with the reads times the folders. Nobody decided that. The code was written when one read came at a time.
**Also causes:** nothing else, in the designs and on the Board of cmod and this project.
**Proof:** on the 6,172 sessions of this Mac, a read asked behind 1,400 reads of gone sessions takes 100 to 250 ms with one look shared. In the test's 300 folders it takes 135 ms that way, and 3,838 ms with a look for each.
**Decided by:** cmod-claude-code's orchestrator.

## Why

A person who opens a session, or an agent that reads one, gets it at once, whatever cmod does beside it.

## Goal

none

## Current state

The read waits until the program has looked through every folder for each session asked before it.

## Solution

Reads that wait in line together share one look at the folders. The program looks once, and every read that was asked before that look uses what it saw.

## User's perspective

A session opens at once also in the minute in which cmod reads a thousand others. A read that waits behind nothing takes half the work it took. Nothing goes away.

## UX

none

## Architecture

Before:

- `cmod serve` asks for 1,400 sessions
  - `reads-thread.ts` holds them in one line
    - `reads-worker.ts` looks in 892 folders for the first
    - it looks in 892 folders for the second, and so on

After:

- `cmod serve` asks for 1,400 sessions
  - `reads-thread.ts` holds them in one line, and marks each that waits when a look starts with `sharesLook` (new)
    - `reads-worker.ts` looks in the folders once, for the first
    - it finds each marked one in what it saw

A look lists a folder again only when the folder's own time changed, as the list of all sessions does already. That code moves from `reads.ts` to `history.ts` as `listFolders`, so both use it.

The answers stay as new as they are today. A read uses a look only when it was asked before that look started, so it finds a session written before it was asked. When the file moved to another folder after the look, the read looks in every folder itself.

One thread does the reads, and what the look saw stays in it. The main thread never shares a look, and finds a session as before.

1. **One Precedent?** Yes. git's untracked cache lists a folder again only when its time changed.
2. **Does it still hold for the whole system?** Yes. Docker's runtimes stay the adapter's Precedent.
3. **What does the work need from first principles?** Which folder holds which session, worked out from the folders once for all who ask at one time.
4. **Does today's Architecture support that?** Yes. The line of reads already knows who waits.
5. **One simple call?** Yes. The program's calls stay as they are.

Cost: a look takes 4 ms of work, and 60 ms the first time after the program starts. A read that shares it takes 0.02 ms for a gone session, and 0.06 ms for one that exists.

## cmod-claude-code, `cli/`

### Capabilities

No line changes. It brings back "A person can read a Claude Code session whole, however long it is." within its limit.

### Precedent

Docker's runtimes, as `Precedent.md` records. No new deviation.

### API

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: `docs/architecture/decisions/0006-every-operation-meets-one-speed-standard.md` sets the limit.
Designs: `docs/designs/speed-standard/design.md` holds the limits, and `docs/designs/adapter-reads/design.md` the thread that reads.
Other projects: none. That cmod asks for sessions that are gone stays with cmod.

## Overlaps

none

## Verification

- `cd cli && bun test tests/reads-thread.test.ts`: a read behind 1,400 reads of gone sessions stays under 200 ms of work, the quickest of three, and fails without the change. A read also finds a session that was written or moved just before it was asked.
- The program built from `main` answers the same burst on this Mac's own sessions.

Undo: revert the one commit.

## Done when

- A read asked behind 1,400 others is answered within 200 ms of work, in `cli/tests/reads-thread.test.ts`.

## Revisions

1. The first.
