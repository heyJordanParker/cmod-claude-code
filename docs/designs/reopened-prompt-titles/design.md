# A prompt keeps its thread titles when its conversation is reopened

Board thread th_cyquaxvbf7b2.

## Problem

A person reopens a conversation to see what they asked. A prompt that named a thread showed its title before the conversation closed. After the reopen it shows the plain `#th_` id for good.

After a reopen, Claude Code gives every typed prompt the origin `unclassified`. A trial mod printed it for both prompts of a test conversation on Claude Code 2.1.356. This mod draws chips only in a prompt whose origin is `composer`.

Source: hit in a hidden session on Jordans-M2-MBP on 0.1.50 and again on 0.1.51.

## cmod-claude-code

### Capabilities

```diff
  - A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
  - A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
  - A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
  - A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
  - A person sees a thread, an agent, a channel, or a project a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
  - A person reads one time the same way in every app, and opens its date and clock time from the label (`src/replies/references.ts`).
  - A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, or under the one line a run of calls folds to, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
  - A person sees another session's message, cmod mail, a Board post, and another mod's prompt as one line with the sender's badge (`src/replies/messages.ts`).
  - A person sees how full the session's context is, toward its next compaction, as a bar below the prompt (`src/widgets/context.tsx`).
  - A person sees the agent the session runs as below the prompt (`src/replies/agents.ts`).
  - A person sees the session's roles below the prompt (`src/roles/roles.tsx`).
  - A person opens Roles with /roles, and sees every role with its rules, each problem with a role or agent file, and the folders roles live in (`src/roles/roles.tsx`).
  - A person sees the session's recall below the prompt (`src/totalrecall/recall.tsx`).
  - A person sees the pool's usage below the prompt, at most 30 seconds old, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
  - A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
  - An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
  - cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program, and a resumed session works from its agent's current file and roles (`cli/src/main.ts`).
  - cmod aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
  - A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
  - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

No line changes. The chip in the person's own prompt comes back after a reopen.

### Precedent

A deviation `Precedent.md` already records: a Board reference in text copies Slack's client. Slack draws a mention in an old message as it draws one just sent.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

None.

## UX changes

A fix that brings back the approved drawing. No new one.

```
before   ❯ BETA about #th_ym73irknkgk3 here.
after    ❯ BETA about  Thread titles fill the file every session's values are kept in  here.
```

## Architecture

1. **One Precedent?** Yes, Slack's client, for how a named record draws.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** To know which prompts a person typed.
4. **Does today's Architecture support that?** Yes. Claude Code says so while the conversation is open, and says `unclassified` after a reopen.

In `src/replies/messages.ts`, a prompt counts as typed when its origin is `composer`, or when its origin is `unclassified` and it names no sender. A typed prompt that holds a reference draws its chips, as today.

A real transcript stores the origin of a background task's notice and of a prompt from a mod, and Claude Code gives it back after a reopen. So neither is `unclassified`. Claude Code draws a command, its output, and a shell line with other elements, which this change does not touch.

| What reopens | Before | After |
| --- | --- | --- |
| A prompt the person typed | the `#th_` id | the title |
| A task's notice, with the origin transcripts store | its own line | the same |
| A session's message | one line with its sender | the same |
| A command, a shell line, and its output | their own lines | the same |
| A teammate's message or a Board event stored with no origin | its raw text with the id | its raw text with the title |
| A compaction's summary | hidden | hidden |

A task's notice stored with no origin would draw as a typed prompt. All 86 found in 60 recent transcripts store it.

The first prompt that disappears on the same reopen has another cause, in cmod, and is th_tzx65lcbpt5o.

## Verification

- `bun test ./tests/replies.test.ts`: 60 pass with the fix. The reopen case fails without it.
- One test conversation holding nine kinds of prompt, reopened in a real Claude Code on `main` and on the fix: the screens differ only in titles.
- A conversation compacted with a summary that names a thread, reopened on the fix: the summary stays hidden.

## Done when

- `bun test ./tests/replies.test.ts -t "a prompt the person typed"` passes with a case for a reopened conversation
- in a reopened conversation in Claude Code, the names in a prompt draw as titles with no press
- a compaction's summary that names a thread stays hidden

## Revisions

1. A prompt whose origin is lost counts as typed.
