# A session holds only the titles it shows

Board thread th_qksvod43sxot.

## Problem

Typing stalls in Claude Code sessions. Each session downloads the title of every record on the Board when it starts, 16,020 on 2026-12-22, and copies them all each time one changes. A reply names a handful.

The copy is the symptom. The cause is the download. Commit a5794a2 added it on 2026-12-20 so that a chip never shows its id first. So every session holds the whole Board, and the stall grows with the Board and not with what the person reads.

Source: Jordan, "my input is still not exactly smooth inside here & is progressively worse in other sessions", and on the last Plan: "getting ALL ids beforehand is absurd".

Measured in hidden sessions, each a fork of the same session, 20 keys typed into each, on a Mac at load 90 to 220:

| | Today | This Plan, prototype |
| --- | --- | --- |
| Titles the session holds | 16,020 | 3 |
| Stalls from a changed title | 9, 1,576 ms in all, 317 ms the longest | none |
| Time a draw spends to ask for a title | no ask | 0.15 ms |
| Draws finished while three answers were out | no ask | 418 |

With each answer held back 3 s more, asking took 0.18 ms and again 418 draws finished first. So a late answer never blocks the draw.

**The other stalls are the Mac, not a draw.** The same runs held 120 to 342 ms in `ui.render AssistantMessage`. 95 real replies drawn in the test kit at load 144 show where that time goes:

| | Waited, 95th percentile | Processor time, 95th percentile |
| --- | --- | --- |
| A reply's first draw | 240 ms | 23 ms |
| The same reply again | 77 ms | 6 ms |

A draw waits about ten times as long as it works, because the Mac's 12 cores had 0% idle time and 105 threads ready to run. Even the line that shows a turn's duration, which draws in 0.04 ms, once held 94 ms. This Plan has no draw to fix: a parsed reply is already kept, since 2026-12-18.

## cmod-claude-code

### Capabilities

No line changes:

- A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
- A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
- A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
- A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
- A person sees a thread, an agent, a channel, a project, or a time a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, or its day and time in the person's zone, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
- A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
- A person sees another session's message, cmod mail, a Board post, and another mod's prompt as one line with the sender's badge (`src/replies/messages.ts`).
- A person sees how full the session's context is, toward its next compaction, as a bar below the prompt (`src/widgets/context.tsx`).
- A person sees the agent the session runs as below the prompt (`src/replies/agents.ts`).
- A person sees the session's roles below the prompt (`src/roles/roles.tsx`).
- A person opens Roles with /roles, and sees every role with its rules, each problem with a role or agent file, and the folders roles live in (`src/roles/roles.tsx`).
- A person sees the session's recall below the prompt (`src/totalrecall/recall.tsx`).
- A person sees the pool's usage below the prompt, and opens Accounts with + or /accounts (`src/oneclaude/pool.tsx`).
- A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
- An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
- cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program (`cli/src/main.ts`).
- cmod aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
- A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
- cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).

### Precedent

Slack's client, for a Board reference in text: https://slack.engineering/flannel-an-application-level-edge-cache-to-make-slack-scale/

Slack had this problem. Its client downloaded every user and channel at start, and "startup time and client overhead both suffer as a result". It moved the full set to Flannel, a server beside the client, because "the key is for the client to load minimal data upfront, and only load channel and user data as needed".

```text
Flannel, which holds every user         -> cmod serve, which holds every title
the client, which holds what it shows   -> the session, which holds what it shows
a query for a user it lacks             -> describe, asked once when a chip is first drawn
a mentioned user's data, sent just      -> a Board event, whose message carries the title
  before the message                         of each record its text names
```

- Deviation: a reply of the session's own agent has no title sent before it <- the agent writes the text here, so cmod has not seen it
- Ours that does the same: ThreadChip in cmod-web-ui reads its own thread when it is first drawn.

`Precedent.md` is new, because the Module had none. It records Lens and k9s from `Module.md`, and Slack as the deviation above.

### API changes

None.

### Depends on

cmod, for `describe`, the Board's `label.changed`, and the `references` of a Board event. It stops calling `board.labels()`.

## Overlaps

None. cmod owns the titles, and this mod draws them.

## UX changes

```diff
  An agent's reply names a thread this session has not shown yet:
-   the chip shows its title at once, if the whole list has loaded
+   the chip shows its id, then its title when cmod answers
  A Board post that arrives names a thread, or a chip was shown before:
    the chip shows its title at once
```

cmod answered a title in 63 ms on average on 2026-12-22 in normal use. When a session resumed on the overloaded Mac above, it took 3.5 to 6.4 s.

## Architecture

1. `mod.state.memory.titles` replaces `mod.state.memory.labels`: a map from each record this session has shown to its title, `null` until cmod answers.
2. `labelOf` in `src/replies/references.ts` reads that map. For a record it lacks, it starts one `describe` and returns at once. The answer writes the title, and the chip redraws.
3. A reply's id in the `th_` form is held under its thread, so all chips of a thread share one title.
4. `boardPostOf` in `src/replies/mail.ts` also answers the `references` of the event's message. Their titles enter the map before the post is drawn.
5. `label.changed` writes a title the map holds, and returns for any other.
6. Deleted: the `board.labels()` read at start, the `labels` state, `relabel`, `threadOf`, and the `described` set.

## Verification

1. `bun test tests/replies.test.ts`: a first draw shows the id while the answer is held, and the title after it. A Board post shows its titles in its first draw and asks for none. A changed title of a thread nobody drew writes no state. A renamed thread redraws its chips.
2. `bun scripts/keystroke-work.ts --keys 20 --runs 1` on the release: no `label.changed` hold over 50 ms, where today shows 8.

## Done when

- `cmod log` shows no hold from `label.changed` in 30 minutes of Jordan's normal use.
- 95 real replies draw again in under 16 ms of processor time each, so no draw of this mod takes a frame.
