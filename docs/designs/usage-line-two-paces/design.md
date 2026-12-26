# The usage line's bar and its words say the same thing

## Request
> the pool shows overuse and underuse with the same yellow bar; it's confusing; this looks like we're way into the overuse territory; plus the web one has less context than the CLI one
> <cite>Jordan, 12-26, on the web app's sidebar, with a picture of the terminal's usage line beside it</cite>

- **"the pool"**: the combined usage of the accounts. The web app copied its bar and its words from the usage line in the terminal, which this project draws. So the line has the same fault.
- **"overuse and underuse with the same yellow bar"**: the words beside the bar say how far the week is over or under an even spend, in the color of the bar. Yellow and red stand only beside "over pace this week".
- **"it's confusing"**: how fast the agents spend now stands apart, with the word "now".
- **"less context than the CLI one"**: the line keeps each fact it has today.

He wrote it about the web app, and has not asked for this change in the terminal.

> how the f*ck are we over pace when our last week clearly has LOWER total daily usage? On top of that the claude limits are temporarily doubled right now so our available usage is 2x higher?
>
> how can we be LOWER than baseline with DOUBLED limits & still be OVER usage??
> <cite>Jordan, 12-26, on the web app's "22% over pace this week · 75% under pace now"</cite>

> okay, update our CLI proxy & sort this out; we need toh ave accurate data.
> <cite>Jordan, 12-26</cite>

- **"accurate data"**: the speed now is far too low until oneclaude knows the price of each model. This change is released only after that.

## Related requests
> I need pace to be live fucking status. Right now I'm 15% over pace and I have TWO motherfucking agents working.
> <cite>Jordan, 11-10</cite>

The speed now stays, and still changes as agents start and stop.

> I don't mind the blue but there NEEDS to be a proper color showing the overspent budget & how far ahead we are + the pacing should be dynamic & the data on those pages should be updating if it isn't
> <cite>Jordan, 12-20, on the web app</cite>

The overspent part keeps a color, and its size now stands in words.

## Problem
Jordan reads the line to know whether to start or stop agents. On 12-26 it read 56% used and 63% under pace, beside a bar with a yellow part from about 35% to 56%. The bar says he spent too much, and the words say he spends too little. The bar was right. The words were wrong that day, and he would have started more agents on a week that was already ahead.

### Cause
1. Jordan read a yellow bar as "way into the overuse territory" beside words that said "under".
2. The bar and the words measure different things. `lineOf` gives the bar `pool.even`, an even spend of the week, and the words `pool.pace`, the speed of the last 15 minutes against what is left. The line calls the second one "pace" and never says the first.
3. The speed was also wrong. oneclaude works it out from what each request costs, and has no price for Opus 5.6 and Sonnet 5.6, which took 17 of the 23 billion tokens of 12-25.

**Root cause:** two measures share the one word "pace", in the words of the usage line that `UX.md` sets.
**A second cause, in oneclaude:** a model with no price counts as free. Its design new-model-prices changes that.
**Also causes:** the same pair in the combined row of the accounts page, and in the web app, which has changed its words.
**Proof:** right prices alone do not end it. With no request in the last 15 minutes, `poolPace` in oneclaude answers -1 at any price. So a week at 57% against an even 35% reads "100% under pace" beside a yellow bar each time the agents pause. With the change it reads "22% over pace this week · 100% under pace now".
**Decided by:** Jordan, who decides the UX

## Why
One look says how the week stands, and whether more agents fit now.

## Goal
none

## Current state
The line reads `56% · 63% under pace · next refill in 3d · 51 agents`, and the part of its bar beyond an even spend is always yellow.

## Solution
The line says both measures, each with its own word: "22% over pace this week", then "71% under pace now". The part of the bar beyond an even spend takes the color of the first. The words and the limits are those of the web app: even within 5%, yellow over it, and red from 25% over.

## User's perspective
He reads the week and the speed now as two facts, and both apps say them alike. He keeps every fact he has today, and the speed counts every model. The line gets about 30 columns longer, so a window under about 110 columns cuts more of its end, where the number of agents stands.

## UX
Jordan's agents have paused, and he looks below the prompt to see whether to start more. The bar is filled to 57%, and its part beyond 35% is yellow. The line reads `57% · 22% over pace this week · 100% under pace now · next refill in 3d · 0 agents`. The first pace is yellow, so he sees that the week is ahead of an even spend. The second is green, so he sees that it falls back toward even while he waits. Once agents run, the second one rises with them.

On the accounts page the combined row says the same two facts. An account's words stay, because they measure its week already, and its bar takes their color.

A bar at 95% or more is red as a whole, as today. Within 5% of an even spend, the part beyond it has the bar's own color.

```diff
 ## Read how the usage stands
-Sees: one line below the prompt, with the week's combined usage, the pace, the next refill, and how many agents run. The pace shows how fast usage is spent right now, so it rises when more agents start. The line shows status and never says what to do. It has no icon, and the 5-hour limit appears nowhere.
+Sees: one line below the prompt, with the week's combined usage, how far the week is over or under an even pace, how fast usage is spent now, the next refill, and how many agents run. The first pace says "this week". The second says "now", and rises when more agents start. The line shows status and never says what to do. It has no icon, and the 5-hour limit appears nowhere.
 Goes to: stays

 ## Read the bar
-Sees: how much of the week is spent, and past the even pace in another color. It turns red when nearly empty.
+Sees: how much of the week is spent. The part past an even pace has the color of the words "over pace" beside it: yellow, and red from 25% over. The whole bar turns red when nearly empty.
 Goes to: stays
```

## Architecture
```mermaid
flowchart TD
  P["oneclaude/Pool: used, even, pace"] --> L["pool-line.tsx: lineOf and Facts, both paces in words (changed)"]
  P --> A["accounts.tsx: the combined row, both paces in words (changed)"]
  L --> S["status.ts: paceState, the limits of a color"]
  A --> S
  S --> B["pool-bar.tsx: poolBar, in the color of the words (changed)"]
```
Today `poolBar` picks yellow itself. It will be given the pace that its words show, so `paceState` decides both colors.

1. **One Precedent?** Yes, k9s's header over oneclaude's data.
2. **Do the Modules' Precedents hold?** Yes.
3. **First principles?** oneclaude stores what is used, an even spend, and the speed now. How far the week is ahead is worked out from the first two.
4. **Does today's Architecture support it?** Yes. The status holds all three.
5. **One simple call for each action?** Yes. No call is added.

The line makes no new request.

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
- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, and `open`, and the artifacts with the answers a person gives in them.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- anyhost (`anyhost/KeyValue`), which keeps what a person picked in an agent's options and has not sent on each of their devices. Without it a session keeps its own.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.

## Related work
Decisions: [0003-a-terminal-shows-little-of-ours.md](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md) keeps the terminal to little of ours. This adds no line.
Designs: [usage-line-pace](../usage-line-pace/design.md) sets how often the line reads and redraws. That stays.
Other projects: oneclaude gives Opus 5.6, Sonnet 5.6, and Fable 5.2 their prices, also for past requests, in its design new-model-prices. cmod-web-ui has built its own bar and words.

## Overlaps
none

## Verification
- `bun test ./tests/pool.test.ts`: the line and the accounts page hold both paces, and the part of the bar beyond an even spend has the color of the words, for a week under, even, over, and far over.
- Claude Code in a hidden session on the live accounts: the bar and "this week" have one color, and no other part of the line changes. It runs after oneclaude knows the prices, and the speed now is compared with the tokens of the last 15 minutes at Anthropic's list prices.

## Done when
- The speed now counts Opus 5.6 and Sonnet 5.6: `oneclaude/Pool` `usage` by model answers a cost for both.
- The bar holds yellow or red past an even pace only while the words beside it say "over pace this week" in the same color: `bun test ./tests/pool.test.ts`.
- The line says the speed now as "under pace now" or "over pace now": the same command.

## Revisions
2. The cause says that the speed now was wrong, and why the words still change once it is right. The release waits for oneclaude's prices, and the case under UX rests on right data. Revision 1 called both numbers true, and was refused for that.
1. The first design.
