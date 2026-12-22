# A run of calls stays folded when it posts to the Board

Board thread th_ujelebbd7wr4.

## Problem

Jordan watches many sessions in Herdr, and one Board post opens every call of a long turn. Claude Code folds a run of calls into one line, "Ran 17 shell commands", and the run goes on until the agent writes text. Since cmod-claude-code 0.1.29, a run that holds a Board post unfolds whole so its card can show. One run in php#'s session held over 30 calls and 9 Board commands, and its terminal shows each call with its command and output.

The cause is in `src/replies/posts.ts`. The card is drawn only in its own call's row, and a folded run draws no call rows, so the style for the run sets `isExpanded`.

Source: Jordan, to jarvis in Claude Code on 12-22, relayed in th_ujelebbd7wr4: Bash calls stopped folding and clutter every terminal.

## cmod-claude-code

### Capabilities

```diff
  - A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
  - A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
  - A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
  - A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
  - A person sees a thread, an agent, a channel, a project, or a time a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, or its day and time in the person's zone, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
- - A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
+ - A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, or under the one line a run of calls folds to, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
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

### Precedent

Lens and k9s, as `Precedent.md` records. A run of calls and what it shows stay Claude Code's, and this mod adds the card under it.

### API changes

None.

### Depends on

Nothing new: cmod's Board, and whichever mod provides `cmod/Opener`.

## Overlaps

None.

## UX changes

```diff
  A run of calls that writes to the Board, once folded:
-   every call with its command and output, and the card at its newest write
+   Ran 5 shell commands
+   the card of each post whose newest write is in the run
  The same run opened with ctrl+o:
    every call, and the card in place of each write's command
```

A post that a later run writes again leaves the earlier run, so each post shows one card while its runs are folded. A run whose posts all moved on is one line.

## Architecture

1. **One Precedent?** Yes. Nothing is taken from a second system.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Which posts a run wrote, and which write of each is the newest. The run's calls hold the first, and `newestWrites` in the session's state holds the second.
4. **Does today's Architecture support that?** Yes. Claude Code gives a run's style every call with its input and output, and a style may draw under what it wraps. Setting `isExpanded` worked around that, and it is deleted.

The style for `ToolGroup` in `src/replies/posts.ts` draws Claude Code's own line, then `cardOf` for each post whose newest write is one of the run's calls. An opened run draws Claude Code's own rows, whose calls draw their cards as today. The style for a single call does not change.

## Verification

- `bun test ./tests/posts.test.ts`: a run of three calls that writes one post twice stays one line with one card, a run whose post was written again later draws no card, and an opened run draws no second card. The first failed on today's code.
- Live, one hidden Claude Code session made the same five calls. On 0.1.45 all of them showed. Resumed on the prototype, it showed "Ran 5 shell commands" and one card. A second run moved the card to itself, and drew a second post's progress bar.

## Done when

- a run that holds Board posts shows as one folded line, with the newest card of each post under it, in a screenshot of a real Claude Code session on the release
- ctrl+o on that run shows every call
- `bun test ./tests/posts.test.ts` passes

## Revisions

1. The card draws under the folded run.
