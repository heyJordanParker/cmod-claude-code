# cmod changes and deletes a session in any harness

## Request

> cmod should NOT depend on its adapters. that's what harness & client agnostic means
> <cite>Jordan</cite>

`update` and `delete` join the harness interface, so cmod no longer writes or deletes a Claude Code file itself.

> also cmod should not know or care about claude code. that should be live right now OR needs fixing if it does
> <cite>Jordan, 12-23</cite>

The formats of the rows, and the folders that hold a session, are known only here once cmod drops its own writes.

## Related requests

Jordan approved the plan `cmod names no harness`, `docs/plans/cmod-names-no-harness.md` in cmod. Its step 3 makes cmod's commands and index use the adapter. It named neither of these two writes.

## Problem

A person renames a session, picks its model, effort, or agent, or deletes it, with `cmod sessions update` and `cmod sessions delete`, or in an app. `cmod serve` does that by appending rows to Claude Code's session file and by deleting the file itself. So cmod can't drop Claude Code's file formats, and neither command can work in another harness. cmod's builder hit it while building step 3, whose major version waits for it. How often a person uses either command is unknown.

## Why

A session of any harness can be renamed, changed, and deleted once its adapter answers these two calls.

## Goal

cmod works with any harness and any client, and names none.

## Current state

Both commands work, for Claude Code only.

## Solution

This mod's program answers `update` and `delete` for a session's file, with the rows cmod writes today.

## User's perspective

Nothing changes for a person on Claude Code. Both commands do what they do today.

## UX

none

## Architecture

```text
before
cmod serve
├── merges the metadata record, refuses to delete a running session
└── appends rows to and deletes <projects>/<folder>/<session>.jsonl     <- Claude Code's format, in cmod

after
cmod serve
├── merges the metadata record, refuses to delete a running session
└── cmod/Harness.update, cmod/Harness.delete
    └── cmod-claude-code serve
        └── the thread that reads transcripts
            └── cli/src/session-files.ts     + appends the rows, deletes the files
```

The fault today is that two programs know one file format. The rule for the boundary: who reads a harness's files also writes them.

- `update` appends in one write: the title row, the metadata row, then the settings row, each only when given. The metadata row follows the last message in the file, and takes its folder, so cmod hands neither. It fails by name when no file holds the session.
- `delete` removes `<session>.jsonl` and the folder `<session>` from every project folder. It answers `null` when they are already gone, so a second call is safe. The program already forgets its kept reading state of a session whose file goes.
- Both run on the thread that reads transcripts, so they never hold up a launch. On a copy of this Mac's largest session, 963 MB, among 724 project folders at a load near 190, `update` took 5 to 148 ms and `delete` 55 to 65 ms. The metadata row reads only the end of the file.
- No check refuses an Agent anything new.

The five questions:

1. One Precedent: yes, Docker's runtimes. dockerd asks the runtime to update and delete a container, as `runc update` and `runc delete`.
2. The Module's Precedent still holds, and the names match it.
3. From first principles: the session's file is the one store of these facts, and one program knows its form.
4. Today's Architecture supports it. The reading thread and the lookup of a session's file are already here.
5. One call for each action. `update` takes any of the five changes, and `delete` takes the session alone.

Data: no file is added or moved. Decisions: none is added or replaced.

## cmod-claude-code, `cmod-claude-code/`

### Capabilities

A person has both today through cmod. The lines say that this Module now holds them.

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
+- A person can change the title, model, effort, and agent of a Claude Code session.
+- A person can delete a Claude Code session.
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
-- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
+- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
 - Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
 - `cmod-claude-code install` registers the program with cmod where no plugin is installed.
 - Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
 - The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
 - It offers no methods to other mods.
```

The two signatures in `cmod/Harness`:

```diff
+ update(native: string, changes: { title?: string; metadata?: SessionMetadata; model?: string; effort?: string; agentType?: string }): null
+ delete(native: string): null
```

`metadata` is cmod's whole `SessionMetadata` record, already merged. This program writes it as it is.

### Depends on

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, and the Board's `references`, `describe`, and `open`.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.

## Related work

Decisions: `docs/architecture/decisions/0001-cmod-serve-hands-claude-code-to-this-program.md` sends every call of the harness to this program. `docs/architecture/decisions/0002-only-this-mod-knows-claude-code.md` puts what Claude Code needs here.

Designs: `docs/designs/adapter-reads/design.md` built the thread and the reads these two calls join.

## Overlaps

The rows and the files of a session are written by cmod and by this mod until cmod's major version deletes its own writes. This mod owns them. cmod owns the merge of the metadata record, the refusal of a running session, and the files in its own folder, such as a session's goal.

## Plan

1. `update` and `delete` in this program, pushed and released. A person sees no change.
2. cmod's major version calls both and deletes its writes. It refuses an adapter older than this release.

## Verification

- `bun test cli/tests/session-files.test.ts`: 4 pass. They cover the rows, the metadata record, an unknown session, and a delete that leaves other sessions alone.
- cmod serve 35.2.0 and this program ran in a home of their own. One session was updated by cmod's own code and one through the adapter. The rows were the same but for each row's own id and time. `cmod sessions list --json` showed the new title, metadata, model, effort, and agent for both.
- In the same run, `delete` left no file and no folder of its session.

## Done when

- The rows an update through the adapter writes equal those cmod writes, and `cmod sessions list --json` shows them.
- A session deleted through the adapter leaves no file and no folder under the `projects` folder.
- A release holds both calls: `npm view @cmodjs/claude-code version` prints it.

## Revisions

1. The first.
