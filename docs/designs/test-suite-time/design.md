# The whole test suite finishes in under 90 seconds on a full Mac

Board thread th_hsrfsxjqsa7t.

## Problem

> TESTS TAKE LESS THAN 2 F*CKING MINUTES. THE FULL F*CKING SUITES.
> <cite>Jordan, 12-23, #th_ba7nzemff2dl-45xxpj</cite>

The 201 tests took 173 s on Jordan's Mac, at a load of about 350 on 12 cores and beside two other test runs. The limit is 90 s. Three causes:

1. **The test files run one after another.** The whole run used 18 s of processor time, so most of the 173 s was one file waiting while the others stood still.
2. **One test takes most of a minute.** It reads an export of a 61 MB session three times. One read took 19 s, 17 s of it to index the session. The test's own limit of 60 s then stopped it, and it failed.
3. **One test fails because a thread starts late.** The catalog gives up on a folder that does not open in time, and counts that time from before its thread runs. On a full Mac the second thread started after the 1 s the test allows.

The third is in the product too. There the limit is 5 s, and a folder that opens at once can be left out of the catalog when the thread starts late. No one reported that.

## cmod-claude-code

### Capabilities

No line changes. cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, as today.

### Precedent

cmod's own `cli/package.json`, whose test script runs `bun test --parallel`. Nothing in Precedent.md changes.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

`cmod check` runs a mod's tests one file at a time, and belongs to cmod. A task asks cmod for it. This design does not wait for it, because the suite's command is this project's own.

## UX changes

None.

## Architecture

- The `test` script of `package.json` and of `cli/package.json` runs `bun test --parallel=4`. Four files at once leave the Mac's other cores to other work.
- The export read moves out of `cli/tests/speed.test.ts` into a test file of its own, beside it, with its three reads and its limit of 50 ms unchanged. It has no limit on its own time, because a full Mac makes it slow without a fault.
- The 61 MB session both files use, and the measure of how long the program is held, move into one helper file in `cli/tests/`.
- `cli/src/catalog-reader.ts` starts to count its limit when its thread reports that it runs, which Bun tells with the `open` event.
- The `speed` script runs the three speed files in one command, so the release run holds the same limits.

What stays slow: one read still indexes the whole session for its last 10 messages. Step 2 of cmod's plan in #th_p5liujbfhjvj replaces that index, so this design leaves it.

## Verification

- A trial of this design on Jordan's Mac, at a load of 261: 201 pass, 0 fail, in 67 s. The trial before it, with parallel files alone, took 76 s and failed on the 60 s limit.
- The catalog test passed three times in a row at a load of 254. A new case starts the thread later than the limit, and fails on the code before the change.
- `cmod check` passes, and the release run holds the same speed limits.

Undo: revert the one commit.

## Done when

- The whole suite passes in under 90 s on Jordans-M2-MBP at the load it has, twice in a row.
- No test is dropped or run less often.
