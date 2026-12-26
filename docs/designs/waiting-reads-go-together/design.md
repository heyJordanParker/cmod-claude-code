# A read of a session answers at once, however many others wait

## Request
> make sure that ALL of our operations have similar speed standards & fix anything that doesn't

A read of a session has 200 ms, as every answer of the program.

## Related requests
> time everything in processor seconds, not clock seconds

The check counts hand-overs, which are the same on a busy Mac.

## Problem
An app or an agent that reads, forks, or deletes one session waits behind thousands of reads that cmod asks at once. On 2026-12-26 one read of changes waited 22.6 seconds, and a delete 20.2. It happened in 5 bursts since 0.8.6.

### Cause
1. In the minute up to 13:33:48Z, 5,919 reads worked for 0.5 seconds together, and waited 12 to 16 seconds on average. `serve.log` shows it.
2. The program hands its reading thread one read, waits for the answer, and hands over the next. Each hand-over waits until macOS gives the thread a processor, and the answer waits again.
3. The line stands outside the thread, so that a read its caller cancelled is dropped before it starts.

**Root cause:** the reading thread gets one call at a time. Commit 7622efb decided it on 2026-12-25, to drop a read whose caller gave up.
**Also causes:** nothing, searched in every project's designs and on the Board. The line of the list of agents and Skills is built the same way, and nobody waited there.
**Proof:** the same 5,000 reads of gone sessions, on this Mac's own 981 folders, both programs run in turn. One at a time, a read behind them took 2.1 to 11.5 seconds. Handed over together, it took 0.2 to 2.4.
**Decided by:** cmod-claude-code's orchestrator

## Why
A person opens, forks, or deletes a session without a wait, also in the minute in which cmod asks for every session it once knew.

## Goal
none

## Current state
The person waits up to 22 seconds, and nothing on the screen says for what.

## Solution
The program hands its reading thread everything that waits, at once. The thread answers in order.

## Ways
| What the work needs | All together | More threads | One session's read first |
|---|---|---|---|
| A read behind 5,000 needs a fixed number of hand-overs | yes | no | no |
| A read finds a session written just before it was asked | yes | yes | yes |
| A read its caller cancelled before it started never runs | yes | yes | yes |
| Two changes of one session run in the order they were asked | yes | no | yes |

- **More threads** split the hand-overs by their number, and they still grow with the line.
- **One session's read first** has no mark to go by, because cmod's 5,000 are each a read of one session too.

## User's perspective
A session opens at once in that minute too. Nothing else changes.

## UX
none

## Architecture
```diff title="5,000 reads on their way to the thread"
  cmod serve asks for 5,000 sessions
    reads-thread.ts keeps them in line
-     hands over one, and waits for its answer, 5,000 times
+     hands over the first, and then all that wait, in one message
        reads-worker.ts
-         looks in the folders again for a read not marked `sharesLook`
+         looks in the folders once for each hand-over
          answers each, in order
```
The fault: the line stood where each step of it costs a wait for a processor. It now stands in the thread.

A hand-over holds one shared place for each read. The thread fills the place as it starts the read, and the caller fills it as it cancels. Whoever is first decides, so a cancelled read still never runs, and one that runs is still answered.

Everything in a hand-over was asked before the look, so one look is new enough for all of it, and the mark `sharesLook` goes.

When the thread stops, the read it ran fails, and a new thread gets the others.

1. It copies LevelDB's write queue, whose first writer takes along all that wait. Docker's runtimes stay the adapter's Precedent.
2. That Precedent still holds, because the program's calls stay.
3. The work needs the reads in the order they were asked, and which of them are cancelled. The hand-over holds both.
4. Today's Architecture worked around the wait by making each read cheap. This ends it.
5. Each call stays one call.

The speed check gets a second measure. It asks for each call that reads or changes one session behind 1,000 others, and counts the hand-overs until its answer.

## cmod-claude-code, `cli/`
### Capabilities
No line changes. "A person can read a Claude Code session whole, however long it is." is back within its limit.
### Precedent
Docker's runtimes, as `Precedent.md` records.
### API
No call of `Module.md` changes.
### Depends on
Nothing new.

## Related work
Decisions: [one speed standard](../../architecture/decisions/0006-every-operation-meets-one-speed-standard.md) sets the limit.
Designs: [one look for waiting reads](../one-look-for-waiting-reads/design.md) made each read cheap, and its mark `sharesLook` goes. [The speed standard](../speed-standard/design.md) holds the limits.
Other projects: none. That cmod asks for sessions that are gone stays with cmod.

## Overlaps
none

## Verification
1. `cd cli && bun test tests/speed.test.ts -t hand-overs`: each of the five calls behind 1,000 others takes two. Before the change it takes 1,001.
2. `cd cli && bun test tests/reads-thread.test.ts`: a session just written or moved is found, a cancelled read is dropped or answered, and a stopped thread fails one read alone.
3. The compiled program, on this Mac's own sessions, beside the released one.

Undo: revert the one commit.

## Done when
- A read behind 1,000 others takes two hand-overs: check 1.
- After the release, no minute of a day in `serve.log` shows an average wait over 200 ms.

## Revisions
- 2: names the commit that made the decision, and where its other effects were searched.
- 1: the first.
