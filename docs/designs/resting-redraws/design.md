# A session between turns redraws its pool line once a minute

Board thread th_gphsctz6nche. cmod's part, a session nobody looks at, is th_rtelxzairhmb.

## Problem

A person keeps about 40 Claude Code sessions open and looks at one. In 75 s on Jordans-M2-MBP, the pool line below the prompt redrew 221 times across 40 sessions, and everything else this mod draws below the prompt 30 times. Each redraw makes Claude Code draw the whole conversation again, for a session that waits as much as for one that works.

One read of the pool costs about five redraws, because the bar glides to its new value in frames of 33 ms. A session between turns glides too, though each move is a fraction of one cell.

Source: Jordan, 12-22, in th_q5awvjdq37pw: "Sessions that are idle and also sessions that are not focused can tune down their redraws."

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
- - A person sees the pool's usage below the prompt, at most 30 seconds old, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
+ - A person sees the pool's usage below the prompt, at most 30 seconds old while a turn runs and a minute old between turns, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
  - A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
  - An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
  - cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program, and a resumed session works from its agent's current file and roles (`cli/src/main.ts`).
  - cmod aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
  - A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
  - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

### Precedent

Lens and k9s, as `Precedent.md` records. How a client at rest slows down copies Chrome, which runs the timers of a hidden tab once a minute and catches up the moment it is shown.

### API changes

None.

### Depends on

Nothing new. Whether a person looks at a session is cmod's to know, because `cmod/UI` `show` is told it, and no mod can read it today.

## Overlaps

None.

## UX changes

```diff
  The line below the prompt:
    ━━━━━━━━ 75% · 159% over pace · next refill in 6h 28m · 72 agents [ + ]
    while a turn runs, it changes at most every 30 seconds, and its bar glides
-   between turns, the same
+   between turns, it changes once a minute, and its bar moves in one step
+   a prompt brings it up to date at once
```

Accounts stays live, whether a turn runs or not.

## Architecture

1. **One Precedent?** Yes, Lens and k9s for what is drawn, and Chrome's hidden tab for the pace.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Whether a turn runs, which the session's own turn events tell.
4. **Does today's Architecture support that?** Yes.

In `poolSection` of `src/oneclaude/pool.tsx`:

1. `onTurnStart` and `onTurnEnd` tell whether the session works.
2. Between turns, a change the pool tells is only noted. The timer that already moves "next refill in" once a minute reads the pool when a change was noted, so both cost one redraw.
3. Between turns, the bar takes its new value in that same write, with no frames.
4. A turn that starts reads a noted change at once.

A mod that reloads in the middle of a turn counts as between turns until the next one starts, so its line is up to a minute old for that turn.

## Verification

- `bun test ./tests/pool.test.ts`: between turns, two changes in a minute cost one drawing, and the next prompt draws a waiting change at once. While a turn runs, the line keeps today's 30 s.
- `bun run speed`: 30 s of an idle session stays under 30 ms.

## Done when

- `bun test ./tests/pool.test.ts` passes
- on the release, `cmod ui follow` shows at most one `pool` redraw a minute in a session between turns, over 3 minutes

## Revisions

1. The pool line between turns.
