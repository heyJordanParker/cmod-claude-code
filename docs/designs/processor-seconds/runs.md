# What was run for this design

All on Jordan's Mac on 12-26, at a load average between 160 and 290.

## A fork of the largest session

A fork of a session of 963 MB, four times in one program:

- 548 ms of work, 3,449 ms by the clock
- 460 ms of work, 8,945 ms by the clock
- 520 ms of work, 15,909 ms by the clock
- 476 ms of work, 10,626 ms by the clock

## Telling calls apart that run at once

A small copy of the new `timed` and `waitFor` ran three calls together:

- One only waited 400 ms: 0 ms of work, and its wait by name.
- One worked twice for 50 ms: 101 ms of work.
- One ran a shell that counted, then slept: the shell's 297 ms of work, and the wait under `bash`.

A program that is killed still counts: a shell stopped while it slept showed the 554 ms it had worked.

## Typing

A hidden session of Claude Code 2.1.358 with the released mod held 20 `ui.render` calls of this mod before 20 typed keys, and 20 after them. No other hook of it ran.

The processor time of a whole session was read from outside, in each quarter second, with a key and without one. With the mod, a key added 0 ms in one run and 8 ms in the next, by the median. At rest, the session with the mod and the one without differed by 2 to 10 ms. So a limit of 2 ms for each key can't be read there.

## What a mod can read

A mod of one hook wrote down its globals from a hidden session. `process`, `Bun`, `Worker`, and `require` are undefined. `performance` has `now` and nothing else. Claude Code's types name no call for processor time.

## The suites

- With constructor's `bin/timed`: 382 passed, 44.5 s of work, no wait.
- With the prototype of `scripts/test.ts`: 5 tests were stopped after 5 s, and all passed the second time. 55.3 s of work and 2.6 of waits, both runs together.
- One of the 5 ended in 2.4 s the second time, so the run failed and named it.
- An earlier trial ran the stopped tests all at once within one file. The page tests then failed each other, because they share one browser.
- One test failed for another reason, in this copy only: its folder's name goes through a link in `/tmp`.
