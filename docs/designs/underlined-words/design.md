# Underlined words in a reply draw underlined in Claude Code

## Request

> I need the option to underline
> <cite>Jordan, 2026-12-27, on the message box of the web app</cite>

- "underline": a line under words he picks, held as HTML's `<u>words</u>`, because Markdown has no sign for it. The web app writes and draws it.

## Related requests

none

## Problem

An agent that repeats his underlined words shows him the tags: `Read this <u>twice</u> now` draws as typed in a Claude Code reply and in cmod's one line of a message.

## Why

He reads the words he stressed as stressed, and no HTML.

## Goal

none

## Current state

The reply styling in `src/replies/emphasis.ts` draws the tags on its own list: `mark`, `kbd`, `ins`, `del`, `small`, and the rest it teaches. `u` is not on it, so a reply shows `<u>twice</u>` as typed. The web app draws `<u>`, and cmod's one line of a message shows its words with no tags since cmod's fix of today.

## Root cause

**Root cause:** the reply's list of tags it draws has no `u`. The web app's box began to write `<u>` today, and the list knew nothing of it.
**Also causes:** none.
**Proof:** the reply draws `<u>` as typed in all 14 places that hold text, and draws `<ins>` in each of them.
**Decided by:** this project, when it wrote the list. Jordan ruled that cmod only carries a message and each app formats it, so the list stays this project's own.

## Solution

`u` joins the reply's own list, with the look of underlined text.

## Ways

- **`u` joins this reply's list:** chosen. Claude Code draws an underline, as the hidden session shows.
- **One list in `@cmodjs/core` that every app reads** (revision 3): Jordan ruled that cmod carries messages and does not format them.
- **Every unknown tag is left out:** takes the `<div>` out of a sentence about a `<div>`.

## User's perspective

Jordan sees the words he underlined underlined wherever he reads them. Nothing he has goes away.

## UX

He underlines "twice", and the agent quotes "Read this twice now". In a Claude Code reply, "twice" is underlined in a paragraph, a list, a quote, a table, a callout, and details. A large title with it draws bold in one size, as one with `<del>` does. A table wider than the window shows the words with no tag and no line. In a code span it stays as typed. Other apps draw it as they choose.

```diff title="UX.md"
 ## Read a status, a key, or a change
-Sees: … removed text in red and struck through, an aside dimmed, …
+Sees: … removed text in red and struck through, underlined text underlined, an aside dimmed, …
```

## Architecture

`emphasis.ts` gains a pattern for `u`, and `looksOf` gives it the underline look. Nothing else changes.

1. **One Precedent?** Yes, GitHub's Markdown, which draws `<u>`.
2. **Holds for the whole system?** Yes, each app formats what cmod carries.
3. **First principles?** The app that draws a reply decides what it draws.
4. **Does today's Architecture support it?** Yes.
5. **One simple call?** Yes, one more entry in a list.

Data: none changes. Decision: none.

## cmod-claude-code, `src/replies`

### Capabilities

The other groups do not change. In a reply:

- A person can spot a status, a key, or a change in a reply at a glance.
```diff
+- A person can see underlined words in a reply.
```
- A person can answer a reply by pressing a button in it.
- A person can scan a long reply by its headings, callouts, lists, and tables.
- A person can see which part of a list belongs to which.
- A person can see which items of a checklist are done.
- A person can tell a quote and its source from the rest of a reply.
- A person can spot a release or a milestone in a reply.
- A person can spot the name of a Skill in a reply.
- A person can open the details of a reply only when they want them.
- A person can see what a code change adds and removes.
- A person can read a note beside a line of code.
- A person can see which files of a folder a change touches.
- A person can open the file a code block shows.
- A person can open a file from a file tree in a reply.
- A person can copy a code block.
- A person can copy a title of a reply.
- A person can see a Board file in the reply or the prompt that names it.
- A person can see an artifact where a reply or a Board post places it.
- A person can use a page an artifact holds, and answer Claude from it.
- A person can open an artifact full screen in the web app.
- A person can pick from an agent's options in a reply or a post.
- A person can open each option for its details.
- A person can comment on each option.
- A person can send what they picked to the agent that asked.
- A person can look back at each answer they sent.
- A person can read the title of any thread, agent, channel, or project a message names.
- A person can open a thread, a channel, or a project from the message that names it.
- A person can read a time in their own time zone.
- A person can tell who sent each message a session gets.
- A person can see the pictures and artifacts of a Board post a session gets.

### Precedent

Lens and k9s, unchanged.

### API

none changes

### Depends on

none changes

## Related work

Decisions: [a terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md).
Designs: [each title of a reply in its own size](../large-titles/design.md).
cmod carries the message as written, and its one line cuts the tags since its fix of today.

## Overlaps

none

## Verification

- `bun test tests/replies.test.ts -t "underlined words"`: passes, and fails without the change.
- A hidden Claude Code session underlines "twice" in a paragraph, a list, a quote, and a table.

Undo: revert the one commit.

## Done when

- `Read this <u>twice</u> now` draws "twice" underlined, with no tag, in a paragraph, a list, a quote, and a table.

## Revisions

- 4: `u` joins the reply's own list again, because Jordan ruled that cmod only carries a message and each app formats it.
- 3: says what Jordan sees in the web app, cmod's one line, and Herdr, and names the design each other Module gets in its own project. `messageTags` holds attributes too.
- 2: the Board owns the list. Revision 1 added `u` to the reply's own list, which kept the cause.
- 1: the first.
