# How `bun run test` counts and settles a run

`scripts/test.ts` runs `bun test --parallel=4` with Bun's own 5 s for each test, and the longer limits written on 24 tests go. Only what starts or ends the browser of the page tests keeps one, because agent-browser takes 5 s to close.
- It runs the stopped tests once more with 2 minutes, and names each. Every other failure fails the run.
- A stopped test that then ends within 5 s is a fault, as /optimize says, unless the Mac slowed it. What its programs did the first time shows which. The runner looks at them twice a second. When they neither ran nor queued in most looks, the test waited, so the run ends red and names it. Otherwise it was at work, and the second run lets it pass.
- It adds up the processor time of each process of the run, as constructor's `bin/timed` does. A moment in which none runs or queues is a wait.
- One such fault is known: "an edit right after the program starts is seen without a scan" waits for macOS, which can tell of an edit 30 s late. It turns the run red when that happens, and has its own work.
- `cmod check` runs `bun test` itself, so `tests/limit.ts` keeps 60 s there, and it can still stop a correct test. Only cmod's rewrite can end that.

The end of `bun run test`, from a run at a load near 130:

```diff
- Ran 382 tests across 47 files. [55.67s]
+ Stopped after 5 s: 1. Each runs once more, with 120 s:
+ (pass) two programs that move the same conversations at once keep every message:
+ it was at work, and then ended in 0.9 s
+ 40.9 seconds: 40.4 of work, 0.5 of waits
```
