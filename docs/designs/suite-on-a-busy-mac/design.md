# The suite passes correct code, however busy the Mac is

## Request

> TESTS TAKE LESS THAN 2 F*CKING MINUTES

Jordan. A run that fails by chance is run again, so an agent waits for two.

> no more excuses that the mac is overloaded

Jordan. The suite judges the code, and gives the same answer beside other programs.

## Related requests

> time everything in processor seconds, not clock seconds

`docs/designs/processor-seconds/suites.md` holds how the suite follows it.

## Problem

An agent runs the suite before a push. At a load of 240 for 12 processors it ended red on two correct tests, and the agent ran it again.

### Cause

1. "work told after another call ran still counts for the call that asked" failed in 36 ms. The test before it was stopped after 5 s. Bun stops waiting for such a test, and does not end it. So it went on, and cleared the counts both tests share.
2. "each press lands where the person made it while pictures are taken" was stopped after 5 s, passed in 4.0 s, and the runner said it had waited. Chrome did its work. agent-browser starts Chrome apart from the program that asked, so the runner did not see it.
3. The page tests failed while another run of them was at work. Both named their browser `cmod-claude-code-test`, and each closed the other's.

**Root cause:** the runner judged each test alone and by the programs below it. A stopped test reaches others in its file, and a browser stands below no test, and one name served every run.
**Also causes:** the suite's total leaves out the work of Chrome.
**Proof:** a file with a stopped test and a correct one after it fails the suite, and passes with this change. So does a test whose detached browser works.
**Decided by:** cmod-claude-code's orchestrator.

## Why

An agent pushes after one run.

## Goal

none

## Current state

A correct change can end red on a busy Mac.

## Solution

The runner runs a test that failed after a stopped one in its file once more, beside the stopped ones. It counts a browser of the run for the test worker that started it.

## User's perspective

An agent gets one answer from one run. A wrong test still fails, because it fails again alone. A test that waits still fails.

## UX

none

## Architecture

- `scripts/test.ts`
  - runs `bun test` once, and looks at its programs twice a second
    - the programs below it
    - each program that names the run's folder as its browser profile (new), counted for the worker in its `JEST_WORKER_ID`
  - runs the stopped tests once more, and those that failed after one in the same file (new)
  - when stopped itself, ends the browsers too, and waits until every program is gone (new)
- `cli/tests/pages.test.ts` names its browser by its own program (new)

1. **One Precedent?** Yes. `bun test` with one second run, as the suite has today.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Whether a failure comes from the test, and which programs worked for it.
4. **Does today's Architecture support that?** Yes, since each run has its own folder, which its browser names.
5. **One simple call?** Yes, `bun run test`.

Cost: three tests of the runner add 9 seconds of work at most.

## cmod-claude-code, `scripts/` and `tests/`

### Capabilities

No line changes.

### Precedent

none

### API

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: none.
Designs: `docs/designs/processor-seconds/suites.md` made the second run, and `docs/designs/test-run-folder/design.md` the folder.
Other projects: none.

## Overlaps

none

## Verification

- Two runs of `bun test ./cli/tests/pages.test.ts` at once both pass.
- `bun test ./tests/suite.test.ts`: a correct test beside a stopped one passes, a wrong one fails, and a stopped test with a working browser passes.
- The whole suite beside programs that keep every processor busy.

Undo: revert the one commit.

## Done when

- A stopped test can't fail the one after it.
- The page test passes beside programs that keep every processor busy.

## Revisions

1. The first.
