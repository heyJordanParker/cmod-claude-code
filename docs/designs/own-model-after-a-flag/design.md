# A session that a safety flag moved to another model returns to its own

## Request

Jordan, on 25 December, in Jarvis's session:

> also we need the functionaltiy to recover the original session's model if we get downgraded

The session goes back to the model it ran on before the flag.

> if something flags a model & we get downgraded, we should finish the turn & try to move back to the original model. If a downgrade happens again, we retry but in 2 turns. Then in 4. Or something liek this. We space out the retry over time to avoid bursting the cache

It goes back when the flagged turn ends. After each new flag it waits longer: 2 turns, 4, 8, and at most 16.

> i.e. this session got downgraded & unless I manulaly open the chat & SEE that, it will stay this way forever.

Every session does this by itself.

> get this in the plan for our new architecture

Jarvis holds that plan. This design is the part to take over.

> implement this without asking me for permissions in the old architecture

No Proposal goes to him.

> and monitor that by hand & fix it by hand if needed (you or the project manager)

The project manager checks the running sessions until this is released.

> make sure we're reverting to the values *I* set, not to some hardcoded defaults

The session returns to the model it had, and its effort never changes. His default model for new sessions stays as it is.

## Related requests

On 22 December:

> actually let's make medium effort the default for our orchestrators (still on opus) and keep high for just you and the project Manager (the executive team)

So the shared settings are not the value to go back to. The session's own model and effort are.

## Problem

On 24 December five sessions of this Mac were flagged within seven minutes, and moved from Opus 5.6 to Opus 5.5. Claude Code keeps a flagged session on the other model until somebody types `/model`. Jarvis and two orchestrators still ran on Opus 5.5 four hours later. `cmod sessions list` named the old model all the time, so only the open chat showed it.

### Cause

Claude Code moves the whole session, and nothing moves it back.

- With it taken away: a flagged session with this change answers its next turn on its own model.
- With it back: the same session without this change answers every later turn on the other model.

Both ran in real Claude Code 2.1.358, against a model server that flags chosen prompts.

## Why

An agent does Jordan's work on the model he chose for it, and nobody has to look.

## Goal

none

## Current state

A flagged session stays on the weaker model until a person opens it and types `/model`.

## Solution

The mod in each session hears the flag and the switch. It counts turns, then runs Claude Code's own `/model` with the model the session had. The program puts the person's default model back, because `/model` changes that too.

## User's perspective

Jordan's sessions return to their model by themselves. A model he picks himself stays. What he gives up: each way back makes Claude read the whole conversation again once, which is why the waits grow.

## UX

1. An agent is flagged in the middle of its work. Claude Code shows its notice and finishes the turn on the other model, as today.
2. The turn ends. The chat shows Claude Code's own line `Set model to Opus 5.6 and saved as your default for new sessions`, and the status line shows Opus 5.6.
3. The next turn runs on Opus 5.6.

The second half of that line is Claude Code's, and it is not true here: the default is put back in the same moment. No control is added. No UX.md changes.

## Architecture

```text
Claude Code
├── writes the row model_refusal_fallback, then moves the session
├── a turn ends
└── asks a person to confirm a switch while the conversation is cached

cmod-claude-code's mod, in the session
├── + hears the row and the switch  → the session's own model, and the turns to wait
├── + a turn ends, no wait left     → hold, /model <own model>, release
└── + answers that confirmation, only for its own switch

cmod-claude-code serve, one per computer
└── + DefaultModel
    ├── hold     keeps `model` of settings.json, one session at a time
    └── release  puts it back
```

**The fault today:** a switch that Claude Code makes for one request lasts for the whole session, and no part of ours owns a session's model after its start. The mod in the session will own it, because it alone hears the flag and each turn.

- **Which switches count.** Claude Code reports the switch after a flag with the same source, `auto`, as any other of its own. Only the row before it names the flag. So a retired model, for one, stays replaced.
- **The waits.** The first way back comes at the end of the flagged turn. A flag soon after it doubles the wait: 2, 4, 8, 16 turns. "Soon" is fewer turns than the last wait, and at least 2. After that the count starts over.
- **A flag on the other model too.** Claude Code moves the session once more. The model to return to stays the first one, and so does the wait.
- **The person's choice.** Another model picked with `/model` ends it.
- **`/clear`** starts a conversation without what was flagged, so the session goes back at once.
- **Restarts.** The state is saved with the session.
- **The default model.** `/model <name>` always saves the name as the default for new sessions. Only the picker's `s` key does not, and no mod can press it. Two sessions that move at once would each keep the other's model as the default, so one program holds it for one session at a time. A session that dies meanwhile gives it back after 60 s.
- **The confirmation.** With a large cached conversation, `/model` waits for a person to confirm. In my first test it stood there until the next prompt was typed. Claude Code lets a `PreModelSwitch` hook allow the switch, so the mod does that for its own.
- **When the program does not run,** the session stays as it is and tries again after its next turn, with a warning in the Log.

It costs nothing until a flag. A way back took 0.04 to 0.4 s, between two turns.

1. **One Precedent?** Yes. The waits copy Kubernetes' CrashLoopBackOff: each failure doubles the wait up to a limit, and a run without one starts it over.
2. **Do the Modules' Precedents still hold?** Yes.
3. **First principles:** the model the session goes back to, the turns to wait, and the last wait, stored once with the session.
4. **Does today's code support it?** Yes. The mod hears turns and model changes already, and the program already serves calls to sessions.
5. **One call for each action?** Yes.

### Decision

none

## cmod-claude-code, `cmod-claude-code/`

### Capabilities

```diff
 In a reply:

 - A person can spot a status, a key, or a change in a reply at a glance.
 - A person can answer a reply by pressing a button in it.
 - A person can scan a long reply by its headings, callouts, lists, and tables.
 - A person can open the details of a reply only when they want them.
 - A person can see what a code change adds and removes.
 - A person can open the file a code block shows.
 - A person can copy a code block.
 - A person can see a Board file in the reply or the prompt that names it.
 - A person can see an artifact where a reply or a Board post places it.
 - A person can use a page an artifact holds, and answer Claude from it.
 - A person can open an artifact full screen in the web app.
 - A person can read the title of any thread, agent, channel, or project a message names.
 - A person can open a thread, a channel, or a project from the message that names it.
 - A person can read a time in their own time zone.
 - A person can tell who sent each message a session gets.

 Below the prompt:

 - A person can see how full a session's context is.
 - A person can see which agent a session runs as.
 - A person can see which roles a session holds.
 - A person can see what a session recalls.
 - A person can see how much of their Claude usage is left.

 Roles:

 - A person can read every role and its rules.
 - A person can find what is wrong with a role or an agent.
 - A person can find the folder a role lives in.

 Accounts:

 - A person can see the usage of each Claude account.
 - A person can see when each Claude account resets.
 - A person can read the log of what happened to their accounts.
 - A person can open their usage dashboard.
 - A person can sign in to a Claude account.
 - A person can use a reset on a Claude account.
 - A person can retry a Claude account that failed.
 - A person can ask Claude to optimize their usage.

 Sessions:

 - An agent can hand work to a subagent.
 - A person can drive a subagent like any other session.
 - A person can restart a session while its agents work on.
 - A person can start a Claude Code session as any of their agents.
 - A person can find any of their Claude Code sessions.
 - A person can end a Claude Code session.
 - A person can change the title, model, effort, and agent of a Claude Code session.
 - A person can delete a Claude Code session.
+- A person can leave a session that a safety flag moved to another model, and it returns to the model they gave it.
 - A person can fork a Claude Code session.
 - A person can move a Claude Code session to another computer.
 - A person can go on with an old session under its agent's newest instructions.
 - A person can stop what a Claude Code session is doing.
 - A person can compact a Claude Code session.
 - A person can reload a Claude Code session.
 - An agent can call a tool in another Claude Code session.
 - A person can see what each session did and cost.
 - A person can see every agent, Skill, hook, and instruction file Claude Code uses.
 - A person can see which Skills only they can run.

 Releases:

 - A mod's author can release a mod from a workflow with no plugin installed.
```

### Precedent

Lens and k9s, unchanged, with no new deviation.

### API

```diff
 - Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
 - Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
+- Its program provides `cmod-claude-code/DefaultModel`, for this mod's own sessions: `hold({ root })` keeps the default model of a configuration folder and answers an id, one session at a time, and `release(id)` puts that default back.
 - `cmod-claude-code install` registers the program with cmod where no plugin is installed.
 - Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
 - The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
 - It offers no methods to other mods.
```

### Depends on

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, and the Board's `references`, `describe`, and `open`.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.

## Related work

- Decisions: [only this mod knows Claude Code](../../architecture/decisions/0002-only-this-mod-knows-claude-code.md), which is why this stands here and not in cmod.
- Designs: none.

## Overlaps

- A session's model: cmod's record holds what its starter set, and Claude Code what runs now. This changes neither rule.

## Plan

1. The program's `DefaultModel`.
2. The mod's way back, released with it.

## Verification

- `bun test tests/own-model.test.ts`: the way back at the turn's end, the waits 2, 4, 8, 16, 16, the person's own choice, another switch of Claude Code's own, a program that is down, and `/clear`.
- `bun test cli/tests/default-model.test.ts`: two sessions at once, no default at all, and a session that dies.
- Real Claude Code against the flagging server, with 300,000 cached tokens: Opus 5.6 at effort `low`, whose default for new sessions is Haiku. A second session on Sonnet 5.6 moves at the same time.

## Done when

- a flagged session answers its next turn on its own model and effort, and after a second flag its third turn
- `model` in the person's settings holds the same value before and after
- the release runs on this Mac, and each running session answers from the model its record names

## Revisions

- 1: the first.
