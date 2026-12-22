# A thread's title in a reply reads as words

Board thread th_wqt4qei6rmkf.

## Problem

Jordan reads replies in Claude Code that name Board threads. When a thread's first line starts with a tag, its title draws as `@[person+ag_b6jsagi5gben] **A prototype goes through build review before Jordan`: an id for a name, two stars, and a sentence cut in the middle. Many threads start with a tag, so this shows in the replies of every agent.

A title is worked out by `describe` in `@cmodjs/core`, which this mod carries in its own files. cmod 33.8.0 corrected it, and this mod still carries core 33.5.0, so a newer cmod on the computer changes nothing here.

Source: Jordan, 12-22: "person tagging is broken inside our claude code integration"

## cmod-claude-code

### Capabilities

```diff
  - A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
  - A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
  - A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
  - A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
  - A person sees a thread, an agent, a channel, a project, or a time a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, or its day and time in the person's zone, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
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

No line changes. The fix brings back the line for a thread, an agent, a channel, a project, or a time.

### Precedent

Lens and k9s, as `Precedent.md` records. A title is cmod's data, and this mod draws it.

### API changes

The `@cmodjs/claude-code` package declares what core 33.8.0 does: `cmod/Workspace`, `cmod/Archive`, and the Board's `Call` event. It needs `@cmodjs/core` 33.8.0 or newer.

### Depends on

`@cmodjs/core` 33.8.0 in place of 33.5.0. The cmod a computer needs stays 33.3.0 or newer.

## Overlaps

None. cmod owns a thread's title.

## UX changes

```diff
- The rules you approved in  @[person+ag_b6jsagi5gben] **A prototype goes through build review before Jordan   are written.
+ The rules you approved in  A prototype goes through build review before Jordan has picked the UX  are written.
```

A tag written directly in a reply already draws the agent's name, and does not change.

## Architecture

1. **One Precedent?** Yes. Nothing is taken from a second system.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One title per thread, worked out in one place from its first post.
4. **Does today's Architecture support that?** Yes. `threadLabel` in `@cmodjs/core` is that place. A second cleanup in this mod would work around it, so none is added.

`package.json`, `cli/package.json`, and `claude-code/package.json` move to core 33.8.0 together, and `claude-code/src/types.ts` takes the same lines core's own copy gained.

## Verification

- `bun test ./tests/replies.test.ts -t "starts with a tag"`: a reply that names a thread starting with a tag and bold text draws its words. It failed on core 33.5.0.
- `cmod check`, the program's tests, and both speed tests pass on core 33.8.0.
- Live: one hidden Claude Code session drew the reported thread and two tags, on 0.1.47 and on the fix.

## Done when

- a reference to the reported thread draws "A prototype goes through build review before Jordan has picked the UX", with no tag code and no stars, in a screenshot of a real Claude Code session on the release
- a tag written directly in a reply draws the agent's name in the same screenshot
- `bun test ./tests/replies.test.ts -t "starts with a tag"` passes

## Revisions

1. Core moves to 33.8.0.
