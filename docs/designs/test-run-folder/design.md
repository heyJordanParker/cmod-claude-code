# A test run leaves nothing in the Mac's temporary folder

## Request

> Shit should be fast & not accumulate.

Jordan, December 26. Our tests' files accumulate in the Mac's temporary folder, and they make each program that runs there slow. This design ends both for cmod-claude-code.

## Related requests

> I want to time everything in processor seconds, not clock seconds. In all proejcts.

The numbers here are processor time.

## Problem

An agent runs tests or a build on this Mac. A one-line Bun program works for 0.32 seconds in the Mac's temporary folder and for 0.03 in an empty one, because Bun lists the whole folder. It holds 208,907 entries that tests of many projects left, and about 6,000 of them are cmod-claude-code's.

### Cause

1. One run of the suite leaves 29 folders there, counted in a folder that was empty before it.
2. 10 places in the tests make a folder there and never delete it. The other tests delete theirs in a hook, which a stopped test never reaches.
3. The page tests start Chrome, which leaves out `TMPDIR` on a Mac and makes its own folder in the Mac's. 3 of 4 closed browsers left it.

**Root cause:** nobody decided where a test run keeps its files, so each test uses the computer's folder and cleans up for itself.
**Also causes:** the same entries of nine other projects, each fixed in its own repository.
**Proof:** with one folder for each run, the same tests leave nothing. The tests of this design fail without it.
**Decided by:** cmod-claude-code's orchestrator, for its own test setup.

## Why

Every program an agent starts in that folder is fast again, and the disk does not fill.

## Goal

none

## Current state

Each run adds folders that nobody deletes.

## Solution

A test run makes one folder, gives it to every test as `TMPDIR` and to Chrome as `MAC_CHROMIUM_TMPDIR`, and deletes it when it ends or is stopped. The next run deletes the folder of a run that was killed.

## User's perspective

An agent runs the tests as before. No test is dropped or loosened, and nothing stays behind.

## UX

none

## Architecture

- `bun run test`
  - `scripts/test.ts` makes the run's folder, deletes it at the end, and when stopped first ends every program of the run
    - `bun test` and all it starts have that folder as `TMPDIR`
- `bun test`, as `cmod check` or an agent runs it for one file
  - `tests/run-folder-preload.ts` (new) makes the folder, unless the run has one
- `tests/run-folder.ts` (new) makes and deletes it, for both
- each test: its own delete of its folder goes

The folder's name holds the id of the program that made it, so the next run knows whether that one still runs.

In a plain `bun test`, Bun gives the new `TMPDIR` to what `node:child_process` starts, and not to what `Bun.spawn` starts without an `env`. No test starts a program that way that writes there.

1. **One Precedent?** Yes. constructor's test run folder, copied with its names.
2. **Does it still hold for the whole system?** Yes. No Module's Precedent changes.
3. **What does the work need from first principles?** One place for a run's files, and one owner that deletes it.
4. **Does today's Architecture support that?** Yes. Each test asks `tmpdir()` for its place already.
5. **One simple call?** Yes, `runFolder()`.

Cost: the new tests add about 4 seconds to the suite.

## cmod-claude-code, `tests/` and `scripts/`

### Capabilities

No line changes.

### Precedent

constructor's test run folder.

### API

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: none.
Designs: `docs/designs/processor-seconds/design.md` made `scripts/test.ts` count the work of a run's programs. The stop uses the same list of programs.
Other projects: none.

## Overlaps

none

## Verification

- `bun test ./tests/run-folder.test.ts`: a file run alone, a file stopped halfway, a killed run and the next one, the suite, and the suite stopped halfway each leave nothing.
- `bun test ./cli/tests/pages.test.ts`: Chrome's folder stands in the run's.
- The whole suite and `cmod check` add no entry of ours to the Mac's temporary folder.

Undo: revert the one commit. The deleted old folders hold only what tests wrote.

## Done when

- The whole suite, one test file run alone, and a run stopped halfway leave nothing in the Mac's temporary folder after the next run starts.
- cmod-claude-code's old entries are gone.

## Revisions

1. The first.
