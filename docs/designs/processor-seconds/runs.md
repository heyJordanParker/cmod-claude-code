# What was run for this design

All on Jordan's Mac on 12-26, at a load average between 160 and 290.

## A fork of the largest session

A fork of a session of 963 MB, four times in one program:

- 548 ms of work, 3,449 ms by the clock
- 460 ms of work, 8,945 ms by the clock
- 520 ms of work, 15,909 ms by the clock
- 476 ms of work, 10,626 ms by the clock

On a thread of its own, four times alone and four times while three other threads of the program kept busy:

- Alone: 232, 231, 249, and 249 ms of the thread's work. The whole program used 358 to 443 ms.
- Beside busy threads: 252, 282, 291, and 299 ms of the thread's work. The whole program used 1,640 to 1,846 ms.

## A queue and a held file

macOS counts for each program how long its threads ran or stood ready to run. Three times each:

- 300 ms of work took 2,538, 323, and 350 ms by the clock. The program ran or stood ready for 2,551, 323, and 349 ms.
- A read of a pipe that nobody wrote to for 700 ms took 726, 714, and 715 ms. The program ran or stood ready for 0, 0, and 1 ms.

## Telling calls apart that run at once

A small copy of the new `timed` and `waitFor` ran three calls together:

- One only waited 400 ms: 0 ms of work, and its wait by name.
- One worked twice for 50 ms: 101 ms of work.
- One ran a shell that counted, then slept: the shell's 297 ms of work, and the wait under `bash`.

A program that is killed still counts: a shell stopped while it slept showed the 554 ms it had worked.

## Typing

A hidden session of Claude Code 2.1.358 with the released mod held 20 `ui.render` calls of this mod before 20 typed keys, and 20 after them. No other hook of it ran.

A second hidden session, a fork with 753 messages since its last compaction, got 40 keys in 88 s and 40 more in 37 s. No hook of this mod ran in either.

The changed `keystroke-screen.py` typed 100 keys into two forks of that session, side by side, at a load near 130:

- With the mod: 1.4 ms of work for a key by the median, and the slowest 5% from 4.4 ms. It waited 0.1 ms, and the slowest 5% from 2.8 ms.
- Without it: 1.4 ms of work, and the slowest 5% from 3.0 ms. It waited 0.1 ms, and the slowest 5% from 2.5 ms.

By the clock, in a run before, the slowest 5% began at 45 and 47 ms. So nearly all of that was the queue for a processor.

In an earlier trial, the processor time of a whole session was read from outside, in each quarter second, with a key and without one. With the mod, a key added 0 ms in one run and 8 ms in the next, by the median. At rest, the session with the mod and the one without differed by 2 to 10 ms. So a limit of 2 ms for each key can't be read there.

## What arrives while a person types

In the test kit, a session that drew 1,000 replies, by processor time, seven times each. The quickest:

- A changed Board title that shows: 0.6 ms.
- A changed Board title that does not show: 0.3 ms.
- The accounts change: 0.6 ms.
- What the session recalls changes: 0.3 ms.
- A minute passes, with a time in each reply: 0.1 ms.

Then the old stall was put back in a copy: the session held 16,020 titles, and each change copied them all. A changed title that shows was 6.0 ms, and one that does not was 5.0.

## What a mod can read

A mod of one hook wrote down its globals from a hidden session. `process`, `Bun`, `Worker`, and `require` are undefined. `performance` has `now` and nothing else. Claude Code's types name no call for processor time.

## The suites

- With constructor's `bin/timed`: 382 passed, 44.5 s of work, no wait.
- With the prototype of `scripts/test.ts`: 5 tests were stopped after 5 s, and all passed the second time. 55.3 s of work and 2.6 of waits, both runs together.
- One of the 5 ended in 2.4 s the second time, so the run failed and named it.
- An earlier trial ran the stopped tests all at once within one file. The page tests then failed each other, because they share one browser.
- One test failed for another reason, in this copy only: its folder's name goes through a link in `/tmp`.
- With the runner as built, three whole runs in a row at a load near 130 ended green: 40.9, 41.6, and 41.3 s. One test was stopped in two of them, and was at work both times.
- Two tests made for this: one waited for ever the first time only, and the run ended red and named it. One worked for 5.5 s the first time only, and passed as "at work".
- A test that waits for ever each time ended red after its 2 minutes, with 0.4 s of work and 124.1 of waits.
- Beside a program that kept every core busy, the suite was 36.3 s of work, and 38.5 without it.
