# Thread titles leave the file every session's values share

Board thread th_ym73irknkgk3. cmod's th_uo6bleyoperv asks for it.

## Problem

A person reads replies that name Board threads, and Claude Code keeps this mod's values for all their sessions in one file. It refuses a write over 4 MiB. That file grew from 0.2 MB to 3.35 MB in 8.5 hours on Jordans-M2-MBP, so it is full at about 23:45Z on 12-22. From then on an open session loses which Board card is its newest write, which buttons were pressed, and each new title.

2.5 MB of the 3.35 MB are thread titles. Each of 242 sessions keeps its own copy of the titles it shows, and only 553 titles differ. The Board already holds every one of them.

Source: th_uo6bleyoperv-3j8vpj, measured by cmod and again by Jarvis, and by this design.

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

No line changes.

### Precedent

Lens and k9s, as `Precedent.md` records. Both read what the Kubernetes API holds when they start, keep it in memory, and store none of it.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

A thread's title was kept by the Board and by every session. The Board owns it.

## UX changes

None. A conversation that names threads was reopened on 0.1.50, with its titles kept, and on this fix. Both drew the names as plain text for the 85 s each was watched, so the kept titles showed nothing sooner. After Reload in an open session, a name draws as its id until the Board answers, where 0.1.50 drew the kept title.

## Architecture

1. **One Precedent?** Yes. A title is the Board's data, and a client reads it at its start, as k9s does.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One fact, the thread's title, which the Board stores once.
4. **Does today's Architecture support that?** Yes. A session already asks the Board for each title again at every start, so the kept copy is only what it draws until the answer.

In `src/replies/references.ts`:

1. `titles` moves from `state.session` to `state.memory`.
2. What arrives within 100 ms, titles and links, is written once. Each write redraws the whole conversation, and a session that starts now asks for every title it shows. Today 20 threads cost 60 writes.
3. Each start deletes 25 of the kept `titles` keys, one after the other. A delete rewrites the file, so 242 in one start would hold every other session's writes. At about 13 starts an hour the 242 are gone within an hour. A session on an older version may write its key again, and a later start deletes it.

| What happens | What the person sees |
| --- | --- |
| The Board does not answer | the thread's id, asked again a minute later, as today |
| A session on 0.1.50 runs while its key is deleted | nothing, because it holds its titles in memory |
| The store is full before the release | deletes still work, so the first start makes room |

Kept apart on purpose: one shared list of titles for all sessions. It would show a title the moment a conversation opens, and it is a second copy of the Board's data that each new title rewrites.

## Verification

- `bun test ./tests/replies.test.ts`: 20 titles and links that arrive together redraw the conversation once, and none reaches the store. A start deletes 25 kept titles and nothing else.
- A new conversation in a real Claude Code with the fix draws the six threads its prompt names by their titles.

## Done when

- `bun test ./tests/replies.test.ts` passes
- on the release, no new `titles` key appears for a session that runs it, and the store on Jordans-M2-MBP is under 1.5 MB

## Revisions

1. Titles in memory, written in groups, and the kept ones deleted.
