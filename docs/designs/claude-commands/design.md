# A claude command that starts no agent runs

Board thread th_uruzlkv5ix4t.

## Problem

An agent that runs `claude --version; ls` loses the whole command, and is told to start an agent with the Agent tool instead. It hit one agent twice on 12-22, once on a version check and once on a command whose text only quoted `(claude --version)`. The mod refuses a shell command that starts Claude Code, so that every agent runs as a cmod subagent, and it lets the commands through that start none, such as `claude --version`. It reads the word after `claude` up to the next space, so a `;`, a `|`, or a `)` that touches the word becomes part of it, and `--version;` is not on the list.

Source: cmod-claude-code's session, 12-22.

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

No line changes. The fix belongs to the line for an agent's Agent call.

### Precedent

Lens and k9s, as `Precedent.md` records. Nothing is added to it.

### API changes

None.

### Depends on

As `Module.md` lists.

## Overlaps

None.

## UX changes

None.

## Architecture

1. **One Precedent?** Yes. The shell ends a word at `;`, `|`, `&`, and `)`, and the check will too.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** The word after `claude`, as the shell reads it.
4. **Does today's Architecture support that?** Yes. `startsClaude` in `src/subagents.ts` is the one place that reads it, and one pattern in it changes.

```diff
- claude(?=\s|$|[;&|)])(\s+\S+)?
+ claude(?=\s|$|[;&|)])(\s+[^\s;&|)]+)?
```

## Verification

- `bun test ./tests/subagents.test.ts`: `claude --version; ls`, `(claude --version)`, and `claude --help| head` run, and `claude; ls` and `claude -p hi; ls` are still refused. It fails on the released code.
- `cmod check` passes.

## Done when

- an agent in a real Claude Code session on the release runs `claude --version; ls` and gets both outputs
- `bun test ./tests/subagents.test.ts` passes

## Revisions

1. The word after `claude` ends where the shell ends it.
