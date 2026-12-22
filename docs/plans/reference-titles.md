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

**What Jordan feels, key to screen.** Three sessions ran side by side on the same Mac at the same moment, each a fork of the same session, and took turns at 100 keys. Two runs, the second in the other order:

| | Median | 95th percentile | Longest |
| --- | --- | --- | --- |
| Without the mod | 88 and 64 ms | 423 and 237 ms | 714 and 384 ms |
| With 0.1.40, today | 140 and 30 ms | 604 and 306 ms | 1,164 and 531 ms |
| With this Plan, prototype | 31 and 23 ms | 292 and 284 ms | 577 and 354 ms |

With this Plan, typing is as fast as without the mod. What is left is the Mac: at load 140 to 205, with 0% idle on 12 cores, a session without the mod also waits 237 to 423 ms on its slowest keys.

That also explains the 120 to 342 ms holds in `ui.render AssistantMessage`. 95 real replies drawn at load 144 waited 240 ms and worked 23 ms at the 95th percentile, and 77 ms and 6 ms when drawn again. This Plan has no draw to fix.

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

A chip stands for a thread, an agent, a channel, or a project, in a reply, a Board post, or a prompt the person types. A channel and a project draw their own name, so only a thread and an agent are asked for.

```diff
  A reply or a typed prompt names a thread or an agent this session never showed:
-   the chip shows its title at once, if the whole list has loaded
+   the chip shows its id, then its title when cmod answers
  A Board post that arrives:
    its chips show their titles at once, because the post carries them
  The session shows a chip again, resumes, or reloads:
-   after a resume or a reload every chip shows its id until the whole list has loaded
+   the chip shows its title at once, because the session keeps the titles it showed
  A session resumes for the first time on this version:
+   each thread and agent on screen shows its id once, as in the first case
```

An answer took 63 ms on average on 2026-12-22 in normal use, and 3.5 to 6.4 s in a session that resumed at load 117. All chips on screen are asked for at once, so they wait together and not one after another. The measured session had three.

## Architecture

1. `mod.state.session.titles` replaces `mod.state.memory.labels`: a map from each record this session has shown to its title. It is saved with the session, so a resume and a reload keep it. `asked` holds, in memory, each record asked for since the mod started, and whether its title was heard.
2. `labelOf` in `src/replies/references.ts` answers from that map at once. The first draw of a record since the mod started also starts one `describe`. An answer that differs is written, unless `label.changed` told a newer title since the ask, and the chip redraws, so a title that changed while the session was closed is corrected.
3. A reply's id in the `th_` form is held under its thread, so all chips of a thread share one title.
4. `boardPostOf` in `src/replies/mail.ts` also answers the `references` of the event's message. Their titles enter the map before the post is drawn.
5. `label.changed` writes a title only for a record in `asked`, and returns for any other.
6. Deleted: the `board.labels()` read at start, the `labels` state, `relabel`, `threadOf`, and the `described` set.

`keepTitle` in `src/replies/references.ts` is the one writer of the map. Each entry moves so:

| What happens | `titles`, saved with the session | `asked`, in memory | On screen |
| --- | --- | --- | --- |
| First draw ever | none | asking | the id |
| cmod answers | the title | heard | the title |
| cmod fails to answer | unchanged | asking, then gone after a minute | the id, or the saved title, and the next draw after that minute asks again |
| `label.changed` while the ask is out | the new title | heard | the new title |
| The older answer then arrives | unchanged | heard | the new title |
| `label.changed` for a record never drawn | none | none | nothing changes |
| The thread is deleted | `null` | heard | the id |
| The session is killed before the answer | none | gone | the id at the next start, which asks again |
| The session is killed after the answer | the title | gone | the title at the next start, which asks once more |
| /reload, or a resume | the title | gone | the title, and one ask corrects a rename missed meanwhile |

## Verification

1. `bun test tests/replies.test.ts`: a first draw shows the id while the answer is held, and the title after it. A Board post shows its titles in its first draw and asks for none. A changed title of a thread nobody drew writes no state. A renamed thread redraws its chips, also when an older answer arrives after the rename.
2. `python3 scripts/keystroke-screen.py 100 <ended session> <its folder> <checkout>`, new with this work, runs a session with the mod and one without it side by side, and times each key to the screen.
3. `bun scripts/keystroke-work.ts --keys 20 --runs 1`: no `label.changed` hold over 50 ms, where today shows 8.

## Done when

- On the release, `keystroke-screen.py` shows a median and a 95th percentile with the mod no more than 50 ms over the session without it, in three runs of 100 keys. 50 ms is the bar this thread opened with.
- `cmod log` shows no new hold of `label.changed` in 30 minutes of Jordan's normal use.
