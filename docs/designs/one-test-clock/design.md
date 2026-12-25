# A test that needs time to pass moves the time itself

## Request

none. An agent found it, in this project's daily architecture review. Jordan approves each cause of that review before it is built.

## Related requests

> TESTS TAKE LESS THAN 2 F*CKING MINUTES. THE FULL F*CKING SUITES.
>
> Jordan, 2026-12-23

The clock makes no test wait, so the suite gets no longer.

> No fuck off. Do better work and plan better. I’m not paying for extensive agentic fucking testing for internal fucking tools and to compensate for your shitty fucking orchestration and planning.
>
> Jordan, 2026-12-23

The design adds no test and no run by an agent. It replaces code in six test files.

## Problem

Whoever pushes to `main` runs the suite first. A test that fails by chance stops a finished change, and the suite is run again.

"A session at rest reads the pool once a minute" failed in 4 of 6 runs on 2026-12-25. After its first repair it still failed in up to 14 of 45. Two repairs and over 200 runs went into it.

### Cause

A test needs a minute to pass without waiting for it, and the test kit gives it no clock that it can move. So each author found a way around it, and each way leaves some time to the computer's real clock:

- Five test files each built a clock, six in all. Each holds the times its author thought of, and gives the rest to the real one.
- Three tests sleep on the real clock until a timer of the mod should have run.
- One test replaces the kit's repeating timer by hand.

The usage line's test held a wait of 60 s. The first frame of its bar was a wait of a few milliseconds, which ran on the real clock.

With it taken away: the frame's wait no longer depends on the real clock, and the test waits until the mod heard the change. The file passed 110 of 110 runs.
With it back: the file failed in 4 of 6 runs.

The three sleeps have the same cause, and none of them was seen to fail. Two sleep 1.1 s for a timer of 1 s, which leaves a tenth of a second.

The change that was not heard yet has nothing to do with time. This design does not end faults of that kind.

## Why

An agent that pushes no longer gets a red test because a timer of the mod came late on a busy computer. An author of a new test writes one line for time, and copies no clock from another file.

## Goal

none

## Current state

- `tests/options`, `tests/recall`, `tests/references`, and `tests/replies` each hold one clock written by hand, and `tests/pool` holds two.
- In `tests/screens`, "History shows a prompt the person sends while it is open above the ones before it, and reads only the messages after the last one it holds" and "a session whose first list failed reads it again, and tells what changed after that" each sleep 1.1 s.
- In `tests/replies`, "titles and links that arrive together redraw the conversation once, and no title goes to the store" sleeps 10 ms at a time, up to 200 times, until a timer of the mod drew the titles.
- In `tests/screens`, "a widget moved in another session moves here" replaces the kit's repeating timer, and runs every repeat once.
- Four of the six clocks run a timer that the mod has cancelled.
- The usage line's clock runs the timers of one length and skips all others. So its test expects the old 58% after 60 s in a session that reads every 30 s, which no session does.

## Solution

One file, `tests/clock.ts`, holds the clock. Time stands still until the test moves it, and every timer of the mod and of its library waits on it. The six clocks, the three sleeps, and the timer replaced by hand are deleted.

A prototype of the whole change passed all 223 tests of the mod in 5 of 5 runs, at a load of 100 to 125.

## User's perspective

The User is the agent that writes, runs, or pushes this project's tests.

- They can move time in any test with `clock.pass(60_000)`.
- They no longer write a clock or a sleep, and no longer run the suite again for a timer that came late.
- Every test stays. One expects something else: the usage line's test looks after 29 s and after 30 s, in place of 60 s and 90 s.
- They give up nothing.

## UX

none. The diff of `UX.md` is none.

## Architecture

```diff
  a test of something that happens later
-   a clock in options.test.ts
-   two clocks in pool.test.ts
-   a clock in recall.test.ts
-   a clock in references.test.ts
-   a clock in replies.test.ts
-   three sleeps, in replies.test.ts and screens.test.ts
-   a repeating timer replaced by hand in screens.test.ts
-   the computer's real clock, for each time a clock leaves out
+   tests/clock.ts, for every time
      the mod's timers, and the timers of its library
```

The fault is a missing part: the kit fakes a timer only when a test writes the fake, so each test wrote its own. The rule for the boundary is that a time belongs to the test, and only what is no time runs by itself.

- A wait of 0 ms means "the next turn". The clock runs it at once.
- The test kit looks for changed files every 500 ms, as a stand-in for the file system. The clock looks once at the end of each `pass`, because every look at the same files finds the same. Running each look made two simulated days take over 20 s. A test that changes a file between two sessions calls `pass(500)`.
- After each timer the clock lets the mod finish what the timer started, with the kit's `settle`.

No check refuses an agent anything.

**What still runs on the real clock:**
- In `tests/widgets`, a stand-in for oneclaude answers after 50 ms. No timer of the mod is involved, and the test passes the same when the answer takes 3 s.
- The tests in `cli/tests` start real programs, which no clock of a test can move. Their waits are for a program to start or to write a file. Each has at least 25 s before it counts as hung.

The five questions:
1. The clock copies Sinon's fake timers whole, with the names this kit's calls have: `pass` is its `tickAsync`, and `next` its `nextAsync`.
2. The Module's Precedent, Lens and k9s, covers what the mod draws. The tests are outside it, and it still holds.
3. The work needs two facts: what time it is, and which timers wait. The clock holds both, once.
4. Today's test kit supports it, because it takes a fake of `clock.after` and `clock.every`.
5. Moving time is one call.

**Bun's own fake timers do not work here.** `jest.useFakeTimers()` stops the test kit as it starts, because the kit itself waits on real timers. `advanceTimersByTime(5000)` ran one of five waits that follow each other.

The suite takes 19 s for the mod's tests today. With the clock it took 10 to 26 s beside other work, so it adds no time.

Files:
- added: `tests/clock.ts`, 53 lines
- changed: `tests/options`, `tests/pool`, `tests/recall`, `tests/references`, `tests/replies`, and `tests/screens`, 101 lines fewer and 31 more

Decisions: none.

## cmod-claude-code, `.`

### Capabilities

None changes:

In a reply:

- A person can spot a status, a key, or a change in a reply at a glance.
- A person can answer a reply by pressing a button in it.
- A person can scan a long reply by its headings, callouts, lists, and tables.
- A person can see which part of a list belongs to which.
- A person can see which items of a checklist are done.
- A person can tell a quote and its source from the rest of a reply.
- A person can spot a release or a milestone in a reply.
- A person can spot the name of a Skill in a reply.
- A person can open the details of a reply only when they want them.
- A person can see what a code change adds and removes.
- A person can read a note beside a line of code.
- A person can see which files of a folder a change touches.
- A person can open the file a code block shows.
- A person can open a file from a file tree in a reply.
- A person can copy a code block.
- A person can see a Board file in the reply or the prompt that names it.
- A person can see an artifact where a reply or a Board post places it.
- A person can use a page an artifact holds, and answer Claude from it.
- A person can open an artifact full screen in the web app.
- A person can pick from an agent's options in a reply or a post.
- A person can open each option for its details.
- A person can comment on each option.
- A person can send what they picked to the agent that asked.
- A person can look back at each answer they sent.
- A person can read the title of any thread, agent, channel, or project a message names.
- A person can open a thread, a channel, or a project from the message that names it.
- A person can read a time in their own time zone.
- A person can tell who sent each message a session gets.
- A person can see the pictures and artifacts of a Board post a session gets.

Below the prompt:

- A person can see how full a session's context is.
- A person can see which agent a session runs as.
- A person can see which roles a session holds.
- A person can see what a session recalls.
- A person can see how much of their Claude usage is left.
- A person can see whether they spend their usage too fast.
- A person can see when their next usage refills.
- A person can see how many agents run on their accounts.
- A person can find the account that needs them.

Roles:

- A person can read every role and its rules.
- A person can find what is wrong with a role or an agent.
- A person can find the folder a role lives in.

Accounts:

- A person can see the usage of each Claude account.
- A person can see when each Claude account resets.
- A person can see the usage of each Codex account.
- A person can see which agents run on each account.
- A person can see what their usage cost.
- A person can see what each model, agent type, and project used.
- A person can see their usage of each day.
- A person can read the log of what happened to their accounts.
- A person can open their usage dashboard.
- A person can sign in to a Claude account.
- A person can add a Claude account.
- A person can use a reset on a Claude account.
- A person can retry a Claude account that failed.
- A person can ask Claude to optimize their usage.

Sessions:

- An agent can hand work to a subagent.
- An agent can hand work to a copy of itself.
- An agent can give a subagent its own worktree.
- A person can drive a subagent like any other session.
- A person can restart a session while its agents work on.
- A person can start a Claude Code session as any of their agents.
- A person can start a session that goes straight to work.
- A person can run a session on any of their Claude Code profiles.
- A person can open a finished session again.
- A person can find any of their Claude Code sessions.
- A person can end a Claude Code session.
- A person can change the title, model, effort, and agent of a Claude Code session.
- A person can delete a Claude Code session.
- A person can leave a session that a safety flag moved to another model, and it returns to the model they gave it.
- A person can fork a Claude Code session.
- A person can move a Claude Code session to another computer.
- A person can keep a copy of a Claude Code session.
- A person can read a Claude Code session whole, however long it is.
- A person can go on with an old session under its agent's newest instructions.
- A person can stop what a Claude Code session is doing.
- A person can compact a Claude Code session.
- A person can reload a Claude Code session.
- An agent can call a tool in another Claude Code session.
- A person can see what each session did and cost.
- A person can see every agent, Skill, hook, and instruction file Claude Code uses.
- A person can see which Skills only they can run.
- An app can read the question a session waits at.
- An agent can run without a permission question of Claude Code.

Plugins:

- A person can install, update, and remove a Claude Code plugin.
- A person can turn a Claude Code plugin off and on.
- A person can change the options and hotkeys of a Claude Code plugin.
- A person can keep a Claude Code plugin at one version.
- A person can get the rules a mod brings.
- A mod's author can work on a mod in the sessions of its folder.
- A mod's author can check that Claude Code loads a mod.
- A mod's author can try a mod in a throwaway session.
- A mod's author can write a mod for Claude Code.

Releases:

- A mod's author can release a mod from a workflow with no plugin installed.

### Precedent

Lens and k9s, with the deviations [Precedent.md](../../../Precedent.md) names. None changes.

### API

None of the Public API changes:

- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `question` reads the question a terminal shows, with its choices and their keys, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
- Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
- Its program provides `cmod-claude-code/DefaultModel`, for this mod's own sessions: `hold({ root })` keeps the default model of a configuration folder and answers an id, one session at a time, and `release(id)` puts that default back.
- `cmod-claude-code install` registers the program with cmod where no plugin is installed.
- Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
- The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
- It offers no methods to other mods.

What a test of this project can call, all of it new:

```diff
+ clockOf(tested, start?)   takes over the time of one test, from now or from `start`
+   pass(ms)                moves time, and runs each timer that is due, in order
+   next(ms)                runs the first timer due within ms, and says whether there was one
+   periods()               lists how often each repeat runs
```

### Depends on

Nothing new:

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, and `open`, and the artifacts with the answers a person gives in them.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- anyhost (`anyhost/KeyValue`), which keeps what a person picked in an agent's options and has not sent on each of their devices. Without it a session keeps its own.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.

## Related work

Decisions: none about tests.
Designs: `docs/designs/test-suite-time`, which made the suite short. This one keeps its length.
Other projects: none. total recall holds the same clock in its test kit, for itself.

## Overlaps

The test kit belongs to cmod's `core`, and moves into this project's `claude-code/` package once cmod's plan "cmod names no harness" goes on. The clock then moves into it, so every mod's tests have it. Until then it stands in this project's `tests/`.

## Verification

- `grep -rn "clock.after =\|clock.every =" tests` names `tests/clock.ts` alone.
- `grep -rnE "sleep\(|setTimeout" tests` names the stand-in in `tests/widgets.test.ts` alone.
- With each `clock.pass` taken out of `tests/screens.test.ts`, "a session whose first list failed" and "a widget moved in another session" fail. They did in the prototype.
- `bun test --parallel=4 ./tests` passes 20 times in a row on Jordan's Mac beside other work.

## Done when

- No test file builds a clock, replaces a timer, or sleeps until a timer of the mod ran.
- The whole suite passes 20 times in a row on Jordan's Mac.

## Revisions

1. The first.
2. The clock also replaces three sleeps and a timer replaced by hand, because they wait on the same real clock. It looks for changed files once in each `pass`.
