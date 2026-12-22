# Every operation meets one speed standard

Board thread th_q5awvjdq37pw. It also answers cmod's th_k5xbq6twoevv.

## Problem

A person with 40 Claude Code sessions open waits on this mod in three places, and only typing had a limit.

1. **One fork stops every session's start, list, and backup.** `cmod-claude-code serve`, the program cmod starts, lists, and forks sessions through, runs one copy for the whole computer. A fork reads the source session's whole transcript, and does it in one go. The largest here is 963 MB, of which the fork writes 2 MB. In 282 minutes today 102 forks took 10.2 s each on average and 75 s at worst. The program held up to 5.6 GB and answered nothing for up to 78 s.
2. **The pool line redraws in every idle session.** It was redrawn 339 times in 45 s across 35 sessions. oneclaude tells a change every 3 s, and nearly every one moves only the number of running agents, or the pace, by one. Claude Code then draws its screen again. An idle session took 1.5% of a core with the pool line and 1.0% without it, and 1.1% with this mod off, so the pool line is all this mod costs an idle session.
3. **Nothing measures the rest,** so a slow release ships.

The cause of the first is that the program treats a transcript as one text. The cause of the second is that the line shows a live counter nobody reads live.

Source: Jordan in 6649fe37-36ck: "make sure that ALL of our operations have similar speed standards & fix anything that doesn't".

## The standard

It takes cmod's numbers from th_xgqydsaojyaz, and the bar typing already has.

| Operation | Limit | Today | Prototype |
| --- | --- | --- | --- |
| A key reaches the screen, slowest 5%, over a session without the mod | 50 ms | within 50 ms | unchanged |
| Any one piece of work in a session, processor time | 50 ms | not measured | below |
| - a reply longer than 95% of real ones draws | 50 ms | 36 ms | unchanged |
| - it draws again | 50 ms | 8 ms | unchanged |
| - the lines below the prompt draw | 50 ms | 3 ms | unchanged |
| - Roles opens | 50 ms | 1 ms | unchanged |
| - Accounts opens | 50 ms | 2 ms | unchanged |
| An idle session's cost from this mod | under 0.1% of a core | 0.5% | one redraw a minute at most |
| The program answers other sessions while it works | always | 49.4 s silent in a fork | 40 ms at load 180 |
| A fork of a 61 MB session | 1 s | 2.4 s | 0.3 s |
| A fork of the largest, 963 MB | 2 s | 49.9 s | 1.9 s |
| An export with nothing new, 41 MB session | 200 ms | 8 ms | unchanged |
| A launch | 200 ms | 76 ms, 157 ms beside forks | unchanged |
| A list, an end | 200 ms | 1.8 ms, 0.6 ms | unchanged |
| The program's memory | 300 MB | up to 5.6 GB | 59 MB for the 963 MB fork alone |

A first export copies every file of a session, so it takes as long as the copy: 0.2 s for 41 MB and 5.4 s for 963 MB. It runs beside other work and holds nobody.

## cmod-claude-code

### Capabilities

One line now says how often the pool line moves:

```diff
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
  - A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
  - An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
  - cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program (`cli/src/main.ts`).
  - cmod aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
  - A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
  - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).
- - A person sees the pool's usage below the prompt, and opens Accounts with + or /accounts (`src/oneclaude/pool.tsx`).
+ - A person sees the pool's usage below the prompt, its usage and anything that needs them at once and its pace, refill, and agent count each minute, and opens Accounts with + or /accounts (`src/oneclaude/pool.tsx`).
```

### Precedent

Lens and k9s, as `Precedent.md` records, for what the mod draws. The program's reader copies the part of Docker it already copies: `docker logs --tail` reads a container's log back from its end in blocks, and never loads the log.

### API changes

None. `cmod/Harness` `fork` keeps its call, its answer, and its output.

### Depends on

Nothing new.

## Overlaps

None. The work of `cmod serve` itself stays in th_xgqydsaojyaz.

## UX changes

```diff
  The line below the prompt:
    ━━━━━━━━ 75% · 159% over pace · next refill in 6h 28m · 72 agents [ + ]
-   the pace, the refill time, and the agent count change every 3 to 5 seconds
+   the pace, the refill time, and the agent count change once a minute
    the usage, a problem, and an account that needs the person show at once
```

Accounts, which a person opens to watch the pool, stays live.

## Architecture

1. **One Precedent?** Yes. The program is Docker's runtime and reads a transcript as `docker logs --tail` reads a log, and the mod stays a Lens client.
2. **Does it still hold for the whole system?** Yes. No part moves between the mod and the program.
3. **What does the work need from first principles?** A fork needs the messages since the last compaction, which stand at the transcript's end. The pool line needs what changes a person's next step. Both facts are stored once already, in the transcript and in oneclaude.
4. **Does today's Architecture support that?** The transcript does, and the whole-file read worked against it, so that read is deleted.

1. `cli/src/cmod/harness/transcript-rows.ts` is new. `TranscriptRows` reads a transcript in windows of 1 MB. `lastBefore` finds the newest row before a place, and `holding` finds each line that holds a text. Each window is an awaited read, so the program answers others between two.
2. `fork` in `cli/src/cmod/harness/claude-code.ts` starts at the newest message, or the one it was asked for, and follows each parent back until the last compaction, where the chain ends. `holding` then finds the three kinds of rows a fork carries over from anywhere in the transcript.
3. `linesOf`, which takes a session's lines out of the 42 MB prompt history for an export, uses `holding` too.
4. `transcriptText` in `history.ts` goes, because nothing reads a whole transcript any more.
5. `showLine` in `src/oneclaude/pool.tsx` draws at once when `urgentOf` the line changed, which is the usage, a problem, or an account that needs the person, and otherwise on the minute timer it already has.
6. `tests/speed.test.ts` holds the session's limits as tests. It measures processor time, so a busy computer changes nothing.
7. `.github/workflows/release.yml` runs the program's tests before it publishes. Today it runs only the mod's. A release slower than its limits fails.

What a fork does when its transcript changes or breaks:

| What happens | The fork |
| --- | --- |
| The source session writes while it is forked | reads up to the size the file had when it began |
| The last line is half written | skips it, as today |
| A parent is missing | starts at the oldest message it reached, as today |
| A parent stands after its child | looks from the end of the transcript too |
| The transcript gets shorter while it is read | fails and says at which byte, and writes no fork |

## Verification

- `bun test` in `cli/`: a fork holds the conversation since its last compaction under its own id, ends at the message it was asked for, refuses one the session lacks, and lets other work run while a 60 MB session forks.
- The old and the new fork wrote the same bytes for 8 real sessions of 2 to 963 MB, and the old and the new export for 2.
- `bun test tests/pool.test.ts`: the line keeps its drawing while only the agent count and the pace move, and shows new trouble at once.
- `bun test tests/speed.test.ts`: the session's limits.

## Done when

On the release, on Jordans-M2-MBP:

- `~/.cache/cmod/cmod-claude-code/serve.log` shows 30 minutes with forks in them, each fork under 2 s and the program under 300 MB
- `cmod ui follow` shows at most one pool redraw a minute in an idle session while no account changes state
- a release whose speed test fails does not publish
