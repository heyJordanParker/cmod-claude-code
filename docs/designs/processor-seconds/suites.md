# How `bun run test` counts and settles a run

`scripts/test.ts` runs `bun test --parallel=4` with Bun's own 5 s for each test, and the longer limits written on 24 tests go. Only what starts or ends the browser of the page tests keeps one, because agent-browser takes 5 s to close.
- It runs the stopped tests once more with 2 minutes, and names each. Every other failure fails the run.
- One that passes the second time passes. /optimize fails it when it ends within the short limit of 5 s, unless the other tests slowed as much. Here that rule let the load decide: the test of a 61 MB import was stopped after 5 s in four of eight runs, and then ended in 0.5 to 3.3 s, with the same work. So the clock can't tell a wait from a busy Mac. The runner names each such test with its second time, so one that waits for something is named run after run.
- It adds up the processor time of each process of the run, as constructor's `bin/timed` does. A moment in which none runs or queues is a wait.
- One such fault is known: "an edit right after the program starts is seen without a scan" waits for macOS, which can tell of an edit 30 s late. That has its own work.
- `cmod check` runs `bun test` itself, so `tests/limit.ts` keeps 60 s there, and it can still stop a correct test. Only cmod's rewrite can end that.

The end of `bun run test`, from a run of the prototype at a load near 270:

```diff
- Ran 382 tests across 47 files. [55.67s]
+ Stopped after 5 s: 1. Each runs once more, with 120 s:
+ passed in 0.4 s: an edit right after the program starts is seen without a scan
+ 57.9 seconds: 55.3 of work, 2.6 of waits
```
