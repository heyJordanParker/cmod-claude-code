# How `bun run test` counts and settles a run

`scripts/test.ts` runs `bun test --parallel=4` with Bun's own 5 s for each test, and the longer limits written on 24 tests go.
- It runs the stopped tests once more with 2 minutes, in the order of their file, because the page tests share one browser.
- One that then ends within 5 s fails the run and is named, as /optimize says. Every other failure fails the run too, except a clean-up that the second run settles.
- It adds up the processor time of each process of the run, as constructor's `bin/timed` does. A moment in which none runs or queues is a wait.
- Two tests can turn a correct run red today. "a session cmod starts in the background runs under the id cmod gave it" did so once in the prototype, and the build finds what it waited for. "an edit right after the program starts is seen without a scan" waits for macOS, which can tell of an edit 30 s late. That fault is real, and has its own work.
- `cmod check` runs `bun test` itself, so `tests/limit.ts` keeps 60 s there, and it can still stop a correct test. Only cmod's rewrite can end that.

The end of `bun run test`, from a run of the prototype at a load near 270:

```diff
- Ran 382 tests across 47 files. [55.67s]
+ 5 tests were stopped after 5 s. They run once more, with 120 s: 5 pass
+ 57.9 seconds: 55.3 of work, 2.6 of waits
```
