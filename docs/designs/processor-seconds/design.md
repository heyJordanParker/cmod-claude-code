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
- **"this models rust"**: rustc-perf, as in all projects.
- **"no more excuses"**: the load leaves every number.

> oh, and I will review anything from Dent and php#; you review the rest & finish it without bothering me (just report after)
> <cite>Jordan to Jarvis, 12-26</cite>

## Related requests
> TESTS TAKE LESS THAN 2 F*CKING MINUTES. THE FULL F*CKING SUITES.
> <cite>Jordan, 12-23</cite>

The whole suite is 45 to 58 seconds of work.

> make sure that ALL of our operations have similar speed standards & fix anything that doesn't
> <cite>Jordan, 12-22</cite>

> we need the entire chain strictly measured & proper performance goals set
> <cite>Jordan, 12-18, on typing</cite>

> Is this done? Are there safeguards that make sure this doesn't regress too?
> <cite>Jordan, 12-22, on typing</cite>

What held his typing was work that arrived while he typed. It gets a limit of its own.

## Problem
An agent that looks for slow work here reads numbers that hold the work of every other program. So it blames the load, and the slow work stays.

In the minute to 06:20 on 12-26, `serve.log` said that reads of messages took 51,461,981 ms, which is 14 hours. Four forks of the largest session took 3.4 to 15.9 s by the clock, and each was about 0.5 s of work.

### Cause
1. An agent looks for slow work in `serve.log`, and a read that stood in line counts as hours of work.
2. `timed` in `cli/src/work.ts` counts from the call to its answer, as the other three places do.
3. The speed standard counts processor time "unless it says otherwise".

**Root cause:** `docs/designs/speed-standard/design.md` lets the clock stand where a number was hard to get, and says nothing about the log and the suites.
**Also causes:** correct tests stopped by the clock.
**Proof:** by work the four forks differ by 0.09 s, and by the clock by 12.5 s ([runs.md](runs.md)).
**Decided by:** this project's orchestrator

## Why
An agent that reads a number knows whether our code is slow, and fixes it or leaves it alone.

## Goal
none

## Current state
- `serve.log` writes `messages 2306× 51461981 ms`.
- `keystroke-work.ts` and `keystroke-screen.py` in `scripts/` judge the keys of a live session by the clock. Nothing limits what arrives while a person types.

## Solution
Each number is the work, then each wait by its name. A call counts only work done for it alone, and the queue for a processor is in no number. The check of a key judges its work, and `bun run speed` limits what arrives while a person types. A mod can't read its processor time, so the hook times stay.

## User's perspective
An agent reads what our code costs and what it waits for, and sees a hanging test after 5 s.

## UX
A line of `serve.log`, for an agent that looks for what is slow:

```diff
- messages 40× 3068 ms, plugins 3× 16804 ms, fork 1× 10754 ms, longest lag 1058 ms
+ messages 40× 120 ms (2700 ms in line), plugins 3× 1050 ms (15700 ms claude),
+ fork 1× 250 ms, main thread 310 ms, whole program 990 ms, longest hold 12 ms
```

While macOS holds a file until a person answers:

```
messages 1× 2 ms (31000 ms held), longest hold 3 ms (30000 ms held)
```

The numbers are examples.

`bun run test` ends with "57.9 seconds: 55.3 of work, 2.6 of waits" ([suites.md](suites.md)). No person sees either, so UX.md stays.

## Architecture
```mermaid
flowchart TD
  C["cmod serve asks a call"] --> T["work.ts timed: one record for each call (changed)"]
  T --> W["waitFor(name, answer): the clock of one wait (new)"]
  W --> L["threads for reads, exports, and forks: 'in line', then the thread's own processor time (changed)"]
  W --> P["process.ts spawn: the program's name, then its processor time at its end (changed)"]
  M["main thread, whole program: one number each (new)"] --> S
  T --> S["serve.log: work, then each wait by name"]
```

**The log.** `timed` opens a record for each call in an `AsyncLocalStorage`, so what a call starts finds its own record while others run. A call's work is what ran for it alone:
- **A thread** does one ask at a time, and answers with its processor time for that ask. The time before it began is the wait "in line".
- **A program** adds its processor time when it ends, and its wait carries its name, such as `claude`.

**The main thread** serves all calls by turns, and Bun can't tell whose turn it is. So its work is one number. A call whose own work has to be judged runs on a thread: `fork` and `exportSession` move to one, as an import has today. "whole program" adds the threads that Bun reads files with.

**The largest fork** gets the 1 s of every fork, in work. On its own thread it is 232 to 249 ms alone, and 252 to 299 ms beside three busy threads.

**"held"** is the clock of an ask, or of the longest hold, less the time in which macOS says the program ran or stood ready to run (`ri_runnable_time`). So the queue for a processor is never in it: work that queued for 2.2 s gave 0, and a file held for 0.7 s gave 0.7. Beside busy threads it can show too little, and never the load. Linux has no such count, so its log leaves this out.

**Typing.** A key runs no code of this mod: 80 keys in a session of 753 messages ran none of its hooks. The stall Jordan met came from what arrived: a changed Board title copied all 16,020 titles.
- `bun run speed` gets one row for each thing that arrives in a session of 1,000 replies: a changed title that shows, one that does not, the accounts, what the session recalls, and a passed minute.
- The limit is 2 ms of work. Today they are 0.1 to 0.6 ms. With the old copy of all titles put back, a changed title is 5.0 to 6.0 ms and the check goes red.
- `keystroke-work.ts` goes, because it times hooks that a key no longer runs.
- `keystroke-screen.py` stays, as the only measure of the whole chain from the press to the screen. It types into a session with the mod and one without, and judges the work a key costs each. The slowest 5% may differ by 50 ms. The time to the screen stands beside it as a wait. In 100 keys the slowest 5% began at 3.2 ms with the mod and 4.1 without it.

**The suites.** `scripts/test.ts` runs `bun test --parallel=4` with Bun's own 5 s for each test, and the stopped ones once more with 2 minutes. suites.md holds its rules.

**The hook times.** A mod inside Claude Code has `performance.now` and `Date`, and can't read its processor time. So `claude-code/src/register.ts` keeps its clock.

1. **One Precedent?** Yes, rustc-perf. It judges work alone, as each row here does.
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
Designs: [speed-standard](../speed-standard/design.md) gets its two rows by the clock changed. [test-suite-time](../test-suite-time/design.md) set the four files at once, which stay.
Other projects:
- cmod: its warning for a slow hook gets the run that shows a mod can't count processor time.
- cmod: its rewrite runs a mod's own `test` script in `cmod check`.

## Overlaps
constructor's `bin/timed` counts a run the same way. Whether all projects share one command is Jordan's open decision.

## Verification
- `bun test cli/tests/work.test.ts`: a call that only waits logs no work, and a call's work is the same beside busy threads. A read behind another logs "in line", a program's time counts for its call, and only a held file logs "held".
- `bun run test` ends green with its work and waits. With a test added that waits for ever, it ends red and names it.
- `bun run speed`: every limit holds, and with the copy of all titles put back, the two rows of a changed title fail.

## Done when
- `serve.log` on Jordan's Mac names the waits, and a fork of the largest session stands under 1 s of work in a minute with other calls.
- `bun run test` in both folders ends with its work and waits, and the work differs by less than a fifth beside a program that keeps every core busy.
- `keystroke-screen.py` passes by work in a session of 700 messages.

## Revisions
3. The check from the press to the screen stays, judged by work. Refused in revision 2: nothing measured the whole chain.
2. Refused in revision 1: a call held its neighbors' work, "not named" held the load, and nothing limited what arrives.
1. The first design.
