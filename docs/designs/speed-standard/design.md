# Every operation meets one speed standard

Board thread th_q5awvjdq37pw. It also answers cmod's th_k5xbq6twoevv.

## Problem

A person with 40 Claude Code sessions open waits on this mod in three places, and only typing had a limit.

1. **One fork, import, or read of an export stops every session's start, list, and backup.** `cmod-claude-code serve`, the program cmod starts, lists, and forks sessions through, runs one copy for the whole computer. A fork reads the source session's whole transcript, and does it in one go. The largest here is 963 MB, of which the fork writes 2 MB. In 282 minutes today 102 forks took 10.2 s each on average and 75 s at worst. The program held up to 5.6 GB and answered nothing for up to 78 s. On a 61 MB session an import held it 1.1 s, and a read of an export 7.6 s.
2. **The pool line makes every idle session work.** It was redrawn 339 times in 45 s across 35 sessions. oneclaude tells a change every 3 s, and nearly every one moves only the number of running agents, or the pace, by one. For each, every session asks for the whole pool, compares it, and draws. In sessions measured side by side, an idle one cost 0.3% to 1.2% of a core more with this mod than without it, and 0.1% to 0.3% more with the pool line taken out.
3. **Nothing measures the rest,** so a slow release ships.

The cause of the first is that the program treats a transcript as one text. The cause of the second is that a line below every prompt follows the pool as closely as Accounts, which a person opens to watch it.

Source: Jordan in 6649fe37-36ck: "make sure that ALL of our operations have similar speed standards & fix anything that doesn't".

## The standard

It takes cmod's numbers from th_xgqydsaojyaz, and the bar typing already has.

Each limit is processor time unless it says otherwise, so a busy computer changes nothing. "Held" is the longest the program's own thread works without answering another session.

| Operation | Limit | Today | Prototype |
| --- | --- | --- | --- |
| **In a session** | | | |
| A key, slowest 5%, over a session without the mod | 50 ms of work, 50 ms of waits | 1.4 ms, 0.3 ms | unchanged |
| What arrives in a session of 1,000 replies, such as a changed title | 2 ms | 0.2 ms | unchanged |
| A reply longer than 95% of real ones draws, and draws again | 50 ms | 26 ms, 4 ms | unchanged |
| The lines below the prompt draw | 50 ms | 2.5 ms | unchanged |
| Roles opens, Accounts opens | 50 ms | 0.6 ms, 0.4 ms | unchanged |
| A stop, a compaction, a reload, and a tool call cmod asks for | 50 ms | 0.2 ms at most | unchanged |
| A subagent starts | 50 ms | 1.4 ms | unchanged |
| This mod's own work in 30 s of an idle session, with a pool change every 3 s | 30 ms, 0.1% of a core | 36 ms | 12 ms, and about 3 ms for the one read |
| **In the program, on a 61 MB session** | | | |
| A launch, a list, an end | 200 ms | under 1 ms | unchanged |
| An export with nothing new | 200 ms | 0.7 ms | unchanged |
| A person's or a project's agents, Skills, hooks, and instructions, 40 of each | 200 ms | 5 ms | unchanged |
| A request read for telemetry | 200 ms | under 0.1 ms | unchanged |
| A fork | 1 s | 2.4 s | 26 ms |
| A fork of the largest, 963 MB | 1 s | 49.9 s on the clock | 0.25 s |
| Held by a fork | 50 ms | 49.4 s at 963 MB | 1 ms |
| Held by a first export | 50 ms | 1.4 ms | unchanged |
| Held by a resume, which moves what a compaction summarized | 50 ms | 0.6 ms | unchanged |
| Held by an import | 50 ms | 1.1 s on the clock | 19 ms |
| Held by a read of an export | 50 ms | 7.6 s on the clock | 1 ms |
| The program's memory in a fork | 300 MB | up to 5.6 GB | 25 MB |

A first export, an import, and a read of an export copy or index a whole session, so they take as long as the session is large, and hold nobody. The time Claude Code itself takes to compact, reload, or start a session is not this mod's.

### One command measures them

`bun run speed` runs both speed tests, `tests/speed.test.ts` for a session and `cli/tests/speed.test.ts` for the program, and prints each number. It takes 10 to 20 s. A release runs it before it publishes.

Three numbers need a real Claude Code or a real 963 MB session, which a release's computer does not have. `scripts/keystroke-screen.py` measures typing, `scripts/idle-cost.py` measures an idle session, and `serve.log` lists each fork's time and the program's memory. They are checked on Jordans-M2-MBP at the verify step of each release that touches what they measure.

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
+ - A person sees the pool's usage below the prompt, at most 30 seconds old, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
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
-   it changes every 3 to 5 seconds
+   it changes at most every 30 seconds, an account that needs the person included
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
5. `cli/src/exports-thread.ts` and `cli/src/exports-worker.ts` are new. An import and a read of an export run on their own thread, one at a time, as the catalog's reads already do. The thread ends with its answer.
6. `poolSection` in `src/oneclaude/pool.tsx` reads the pool at most every 30 s while Accounts is closed, however many changes oneclaude tells. Opening Accounts reads it at once, and an open Accounts reads each change, as today. One timer does it. Drawing less often while still reading each change was tried, and an idle session cost the same.
7. `tests/speed.test.ts` and `cli/tests/speed.test.ts` hold the limits. The quickest of several runs counts, because other work on the computer only adds time.
8. `.github/workflows/release.yml` runs `bun run speed` and the program's tests before it publishes. Today it runs only the mod's tests.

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
- `bun test tests/pool.test.ts`: the changes told within 30 s cost one read, and opening Accounts reads at once.
- `bun run speed`: 24 limits, 10 of a session and 14 of the program.
- The idle limit fails on today's pool line, at 36 ms, and passes on the prototype.
- An idle session's whole cost, with Claude Code's drawing and cmod's delivery, is measured live on the release. Two live runs of the prototype measured nothing: at load 214 sessions of one kind differed by 7% of a core, and at load 291 cmod ended the idle sessions first.

## Done when

- `bun run speed` prints a number for every operation it covers, and each is inside its limit
- a release whose speed test fails does not publish

On the release, on Jordans-M2-MBP:

- `python3 scripts/idle-cost.py` prints at most 0.3% of a core for this mod, what it cost with the pool line taken out
- `python3 scripts/keystroke-screen.py` passes on a session of 700 messages or more
- `~/.cache/cmod/cmod-claude-code/serve.log` shows 30 minutes with forks in them, each fork under 1 s of work and the program under 300 MB
- `cmod ui follow` shows at most two pool changes a minute in an idle session

## Revisions

1. The fork, the pool line, and limits for a session.
2. Every operation has a limit, one command measures them, and a release runs it. Imports and reads of an export get their own thread. The pool line reads every 30 s, since drawing less often saved nothing. The idle cost is measured.
