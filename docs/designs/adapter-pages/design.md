# cmod's index takes everything it keeps of a session from the adapter

## Request

> cmod should NOT depend on its adapters. that's what harness & client agnostic means
> <cite>Jordan</cite>

cmod's index stops reading Claude Code's files. The pages of `changes` carry what it still took from them.

## Related requests

Jordan approved the plan `cmod names no harness`, `docs/plans/cmod-names-no-harness.md` in cmod. Its step 3 makes cmod's index use the adapter, in a major version that waits for this. cmod's orchestrator decided the types below, which are cmod's Public API.

## Problem

`cmod sessions list` shows each session's parent and metadata, and `cmod sessions` costs price every reply. cmod reads both from Claude Code's files today. The pages this program answers leave out the metadata, the goal, and two of a reply's price fields. They also undercount: Claude Code writes one reply as several rows, and in some sessions only the last holds the final output tokens. On 441 sessions of this Mac the pages held 47.3 million output tokens against 50.0 million in cmod's index, and 4 replies with no message were missing.

## Why

A person keeps every session's place in the list and its true cost once cmod reads no harness's files.

## Goal

cmod works with any harness and any client, and names none.

## Current state

cmod reads both from Claude Code's files itself, so a person sees them. Nothing calls `changes` for its index yet.

## Solution

The session facts of a page gain `metadata` and `goal`. The requests leave the messages for a list of their own, each with its id, its time, its subagent, and its price fields. A new call, `state`, answers the conversation's state at the end of a session's file.

## User's perspective

Nothing changes for a person now. After cmod's major version, the list and the costs stay as they are.

## UX

none

## Architecture

```text
before
cmod serve
├── reads <projects>/<folder>/<session>.jsonl     <- parent, metadata, goal, and replies
└── cmod/Harness.changes                          <- not called by the index yet
    └── cmod-claude-code serve

after
cmod serve
├── cmod/Harness.changes
│   └── a page: changes, + requests, session facts with + metadata and + goal
└── cmod/Harness.state                            + the state at the end of the file
    └── cmod-claude-code serve
        └── cli/src/reads.ts, on the thread that reads transcripts
```

The fault today is that two programs parse one file. The rule for the boundary: who knows a harness's file format answers every fact in it.

- A page tells a reply once, with the counts of its newest row in that page. A later page tells it again, with the same `id`, only when a later row holds other counts. The index replaces the earlier one.
- Rows a fork copied and Claude Code's own `<synthetic>` replies stay out.
- `state` reads on from what the program kept of the last page, and answers in 6 to 44 ms. With nothing kept it reads the file from its start, which took 2.2 s for 97 MB. It keeps nothing itself, so cmod's cursors stay valid. It answers `null` when no file holds the session.
- The state stays out of the pages, because a page goes out every few seconds for a running session, and a state on this Mac reached 499 KB. The session facts took 0.8 to 1.4 KB on average.
- No check refuses an Agent anything new.

The five questions:

1. One Precedent: yes, Docker's runtimes. `state` is `runc state`, and a page is Docker's log driver, read on from a cursor.
2. The Module's Precedent still holds, with no new deviation.
3. From first principles: each reply is one fact with one id, so it stands on its own and never on a message.
4. The Architecture supports it. The requests hung on messages, and that was the fault, so they moved.
5. One call for each action: `changes` for what happened, `state` for how it stands.

Data: the kept reading state holds each file's last request whole, so `readsVersion` rises to 2 and an older cursor starts its session again. No index uses those cursors yet. Decisions: none is added or replaced.

## cmod-claude-code, `cmod-claude-code/`

### Capabilities

No line changes:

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

No change:

cmod-claude-code copies Lens and k9s, clients of the Kubernetes API: https://docs.k8slens.dev. Each mod serves its data and actions through a cmod interface, and this mod draws them for one app.

- Deviation: the harness adapter copies Docker's runtimes, with this mod's program as `runc`, and a session's changes as Docker's log driver, read on from a cursor <- cmod starts and reads Claude Code sessions through it.
- Deviation: the adapter also installs, links, and configures plugins, which runc does not <- Claude Code keeps its own plugins, and only its adapter may know how.
- Deviation: a Board reference in text copies Slack's client <- the Board copies Slack, and a reply names a few of its records.
- Deviation: a page in a reply copies terminal-browser, https://github.com/zenbu-labs/terminal-browser <- a terminal shows pictures only, and Jordan named it.

### API

```diff
-- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
+- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
 - Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
 - `cmod-claude-code install` registers the program with cmod where no plugin is installed.
 - Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
 - The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
 - It offers no methods to other mods.
```

The types in `cmod/Harness`:

```diff
  type SessionFacts = { title; model; color; agentType; cwd; forkedFrom; effort
+   metadata: SessionMetadata; goal: string | null }
- type PlacedChange = { change; place; request?: Request }
+ type PlacedChange = { change; place }
  type ChangePage = { changes; places?; session; cursor; isRestart; isLast
+   requests: (Request & { id: string; task?: SubagentId; at: string
+     cacheCreationHour?: number; isFast?: boolean })[] }
+ state(native: string): ConversationState | null
```

### Depends on

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, and the Board's `references`, `describe`, and `open`.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.

## Related work

Decisions: `docs/architecture/decisions/0001-cmod-serve-hands-claude-code-to-this-program.md` sends every call of the harness to this program. `docs/architecture/decisions/0002-only-this-mod-knows-claude-code.md` puts what Claude Code needs here.

Designs: `docs/designs/adapter-reads/design.md` built the pages this changes.

## Overlaps

Both programs parse a session's file until cmod's major version deletes its parser. This mod owns the format. cmod owns the goal a person set, in its own folder, and the merge of the metadata record.

## Plan

1. The pages and `state` in this program, pushed and released. A person sees no change.
2. cmod's major version reads its index from them, and refuses an adapter older than this release.

## Verification

- `bun test cli/tests/reads.test.ts`: 12 pass, 3 of them new: a reply's price fields and its later final tokens, the metadata, and `state`.
- On 519 finished sessions of this Mac, the pages held 58,037 replies, as cmod's `replies` table does, and each session's five token counts were equal.
- On 539 finished sessions, the page's `metadata` and `goal` equal what cmod's index holds. 347 of them have a parent.

## Done when

- The requests of all pages equal cmod's `replies` table in every count, with no reply missing.
- `state` answers the state at the end of the file, and `null` for a session with no file.
- A release holds both: `npm view @cmodjs/claude-code version` prints it.

## Revisions

1. The first.
