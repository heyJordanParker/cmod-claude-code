# Every time this project measures is its work, with each wait named beside it

## Request
> I want to time everything in processor seconds, not clock seconds. In all proejcts.
>
> Get all agents to see where they time various things in actual seconds (particularly for development feedback) & get them to traige & start threads for approval on how to fix those.
> (this models rust or whatever)
>
> I do NOT want to hear any more excuses that "the mac is overloaded". Shit should be fast & not accumulate. When agents use that excuse, they skip any performance work or half-ass it.
> <cite>Jordan, 12-26</cite>

- **"processor seconds, not clock seconds"**: the time a program works on a processor. As dotfiles' accepted design says, each wait stands beside it in clock seconds, and the queue for a processor is left out.
- **"everything"**: the program's log, the typing checks, the test suites, and the time of each mod's hook. All else here counts processor time already.
- **"this models rust"**: rustc-perf, which dotfiles copied for all projects.
- **"no more excuses"**: the work of other programs leaves every number, and the scripts that print the load go.

> oh, and I will review anything from Dent and php#; you review the rest & finish it without bothering me (just report after)
> <cite>Jordan to Jarvis, 12-26</cite>

## Related requests
> TESTS TAKE LESS THAN 2 F*CKING MINUTES. THE FULL F*CKING SUITES.
> <cite>Jordan, 12-23</cite>

The whole suite is 45 to 58 seconds, counted the new way.

> make sure that ALL of our operations have similar speed standards & fix anything that doesn't
> <cite>Jordan, 12-22</cite>

The one limit still judged by the clock, a fork of the largest session, gets the limit of every other fork.

## Problem
An agent that looks for slow work here reads numbers that hold the work of every other program on the Mac. So it blames the load, and the slow work stays.

One case: in the minute to 06:20 on 12-26, `serve.log` said that reads of messages took 51,461,981 ms, which is 14 hours. Four forks of the largest session, 963 MB, took 3.4 to 15.9 s by the clock. Each was about 0.5 s of work.

### Cause
1. An agent looks for slow work in `serve.log`, and a read that stood in line counts as hours of work.
2. `timed` in `cli/src/work.ts` counts from the call to its answer, as the other three places do.
3. The speed standard counts processor time "unless it says otherwise". It does so for typing and for the largest fork.

**Root cause:** `docs/designs/speed-standard/design.md` lets the clock stand where a number was hard to get, and says nothing about the log and the suites.
**Also causes:** correct tests stopped by the clock. In other projects the shared Skills caused the same, and dotfiles has changed them.
**Proof:** by work the four forks differ by 0.09 s, and by the clock by 12.5 s ([runs.md](runs.md)).
**Decided by:** this project's orchestrator

## Why
An agent that reads a number knows whether our code is slow, and fixes it or leaves it alone.

## Goal
none

## Current state
- `serve.log` writes `messages 2306× 51461981 ms`.
- Two scripts in `scripts/`, `keystroke-work.ts` and `keystroke-screen.py`, fork a live session and judge its keys by the clock.
- `bun run test` ends with clock seconds, and shows a hanging test after 30 or 60 s.
- One open session gives minus 1,100 seconds for this mod's redraws.

## Solution
Each number is the work, then each wait by its name. The log tells both for every call, and the suites end with both. The typing checks go, because a key runs none of this mod's code. A mod can't read its processor time, so the hook times stay as they are, and cmod gets the run that shows it.

## User's perspective
An agent reads what our code costs and what it waits for, and sees a hanging test after 5 s. It gives up the time from a key to the screen, which is Claude Code's own.

## UX
A line of `serve.log`, for an agent that looks for what is slow:

```diff
- messages 40× 3068 ms, plugins 3× 16804 ms, fork 1× 10754 ms, longest lag 1058 ms
+ messages 40× 120 ms (2700 ms in line), plugins 3× 1050 ms (15700 ms claude),
+ fork 1× 480 ms (10200 ms not named), longest hold 12 ms (1046 ms not named)
```

The new numbers are examples.

The end of `bun run test`, from a run of the prototype at a load near 270:

```diff
- Ran 382 tests across 47 files. [55.67s]
+ 5 tests were stopped after 5 s. They run once more, with 120 s: 5 pass
+ 57.9 seconds: 55.3 of work, 2.6 of waits
```

No person sees either, so UX.md stays.

## Architecture
```mermaid
flowchart TD
  C["cmod serve asks a call"] --> T["work.ts timed: one record for each call (changed)"]
  T --> M["the main thread: processor time while the call is in no named wait"]
  T --> W["waitFor(name, answer): the clock of one wait (new)"]
  W --> L["reads and exports threads: 'in line', then the thread's own processor time (changed)"]
  W --> P["process.ts spawn: the program's name, then its processor time at its end (changed)"]
  T --> S["serve.log: work, then each wait by name"]
  R["scripts/test.ts (new)"] --> B["bun test, and stopped tests once more"]
```

**The log.** `timed` opens a record for each call in an `AsyncLocalStorage`, so what a call starts finds its own record while others run.
- **A thread** answers with the processor time of that one ask. The time before it began is the wait "in line".
- **A program** adds its processor time when it ends, and its wait carries its name, such as `claude`.
- **The main thread** counts what it worked during the call, outside the call's named waits. When two calls overlap there, each holds both. So a number can look too slow, and never too fast.
- **"not named"** is the rest of the clock, such as the queue for a processor or a file read.
- **The longest hold** is told the same way. A file that macOS holds until a person answers uses no processor and stops every session, so its wait has to show.

**The largest fork** gets the 1 s of every other fork, in work. Its row in the speed standard changes from "on the clock, 2 s".

**Typing.** 20 keys typed in Claude Code 2.1.358 ran no hook of this mod. The two scripts were made for a version that drew every reply again at each key. Processor time can't save them, because two live sessions differ by more work than their limit of 2 ms. So both go. The speed standard's row for a key becomes "runs no hook of this mod", which `cmod sessions read hooks <session>` counts. What draws a reply or the lines below the prompt keeps its limit in `bun run speed`.

**The suites.** `scripts/test.ts` runs `bun test --parallel=4` with Bun's own 5 s for each test, and the longer limits written on 24 tests go.
- It runs the stopped tests once more with 2 minutes, in the order of their file, because the page tests share one browser.
- One that then ends within 5 s fails the run and is named, as /optimize says. A clean-up that failed beside a stopped test is settled by the second run. Every other failure fails the run.
- It looks at the processes twice a second, and adds up the time of each, the hidden browser included. A moment in which none runs or queues is a wait. This is constructor's `bin/timed`.
- `tests/limit.ts` keeps 60 s for `cmod check` alone, which runs `bun test` itself.

The whole suite is 44.5 to 57.9 s this way, under Jordan's 90.

**The hook times.** A mod inside Claude Code can't read its processor time: it has `performance.now` and `Date`, and no `process` or `Bun`. So `claude-code/src/register.ts` keeps its clock, and whether cmod warns by it is cmod's.

1. **One Precedent?** Yes, rustc-perf, as in every project.
2. **Do the Modules' Precedents hold?** Yes. They don't change.
3. **First principles?** For each call: its work, and each wait with its name, measured once, where it happens.
4. **Does today's Architecture support it?** Yes. All programs start in `spawn`.
5. **One simple call for each action?** Yes. `timed` counts a call, and `waitFor` names a wait.

No check refuses an agent anything new.

## cmod-claude-code, `cmod-claude-code`
### Capabilities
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

No line changes.
### Precedent
Lens and k9s, clients of the Kubernetes API, with the deviations Precedent.md names. No line changes.
### API
- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `question` reads the question a terminal shows, with its choices and their keys, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
- Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
- Its program provides `cmod-claude-code/DefaultModel`, for this mod's own sessions: `hold({ root })` keeps the default model of a configuration folder and answers an id, one session at a time, and `release(id)` puts that default back.
- `cmod-claude-code install` registers the program with cmod where no plugin is installed.
- Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
- The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
- It offers no methods to other mods.

No line changes.
### Depends on
As Module.md lists them, and nothing new: cmod, whichever mod provides `cmod/Opener`, agent-browser, anyhost, totalrecall, and oneclaude.

## Related work
Decisions: [0006-every-operation-meets-one-speed-standard.md](../../architecture/decisions/0006-every-operation-meets-one-speed-standard.md) stands. This makes one unit of it.
Designs: [speed-standard](../speed-standard/design.md) gets its two rows by the clock changed. [test-suite-time](../test-suite-time/design.md) set the four files at once, which stay. dotfiles' design work-is-timed-in-processor-seconds says how all projects count.
Other projects:
- cmod: its warning for a slow hook can't count processor time. It gets the run that shows it.
- cmod: `cmod check` runs a mod's own `test` script when it has one. Until then its limit here stays 60 s.

## Overlaps
constructor's `bin/timed` counts a run the same way. Whether all projects share one command is Jordan's open decision.

## Verification
- `bun test cli/tests/work.test.ts`: a call that only waits logs no work and names its wait, beside one that works. A read behind another logs "in line". A program's time counts for the call that started it.
- `bun run test` ends green with its work and waits. With a test added that waits for ever, it ends red and names it.
- `bun run speed`: every limit holds.

## Done when
- `serve.log` on Jordan's Mac names the waits, and a fork of the largest session stands under 1 s of work.
- `bun run test` in both folders ends with its work and waits, and the work differs by less than a fifth beside a program that keeps every core busy.
- 20 keys typed in a hidden session add no hook of this mod in `cmod sessions read hooks`.

## Revisions
1. The first design.
