# Underlined words in a reply draw underlined in Claude Code

## Request

> I need the option to underline
> <cite>Jordan, 2026-12-27, on the message box of the web app</cite>

- "underline": a line under words he picks. The message then holds HTML's `<u>words</u>`, because Markdown has no sign for it. The web app writes and draws it. This design draws it in the other place he reads those words, a reply in Claude Code.

## Related requests

none

## Problem

Jordan underlines words in a message from the web app. An agent that repeats his words in a reply shows him the tags: `Read this <u>twice</u> now` draws as typed. cmod-web-ui met it on the code of today while it designed the underline.

## Why

He reads the words he stressed as stressed, and no HTML.

## Goal

none

## Current state

A reply draws `<mark>`, `<kbd>`, `<ins>`, `<del>`, and `<small>` with no tag, and `<u>` as typed.

## Root cause

1. A reply shows `<u>` as typed, because `src/replies/emphasis.ts` draws a tag only when its list names it.
2. The list holds the tags `rules/replies.md` teaches agents, and `<u>` is not one of them.

**Root cause:** the decision that a reply draws only the tags we teach agents, although an agent also repeats what a person wrote. It came with the first commit of the reply styling.
**Also causes:** the same tags in a message's one line, which cmod cuts, and in Herdr's titles. Each project has its own thread for it.
**Proof:** the test draws `<u>` as typed in all 14 places that hold text on today's code. With `u` in the list it draws none.
**Decided by:** cmod-claude-code's orchestrator

## Solution

A reply draws `<u>words</u>` as underlined words with no tag, wherever it draws the other tags.

## Ways

| What the work needs | `<u>` joins the tags a reply draws | Every unknown tag is left out | cmod rewrites `<u>` before a reply is drawn |
| --- | --- | --- | --- |
| The words are underlined | yes | no | no |
| No tag shows | yes | yes | yes |
| HTML an agent writes about still shows | yes | no | yes |

- **Every unknown tag is left out** takes the `<div>` out of a sentence about a `<div>`.
- **cmod rewrites it** into Markdown, which has no underline.

## User's perspective

Jordan sees the words he underlined underlined in a reply. Nothing he has goes away.

## UX

He underlines "twice" in a message, and the agent quotes it: "You wrote: Read this twice now", with "twice" underlined.

- In a paragraph, a list, a quote, a table, a callout, and details: underlined, in the color of the text around it.
- In a large title: the title draws as bold text in one size, with the words underlined, as a title with `<del>` does today.
- In a table wider than the window, which Claude Code draws itself: the words with no tag and no line, because Markdown has no underline.
- Inside a code span: as typed.

```diff title="UX.md"
 ## Read a status, a key, or a change
-Sees: … removed text in red and struck through, an aside dimmed, and code as a chip.
+Sees: … removed text in red and struck through, underlined text underlined, an aside dimmed, and code as a chip.
```

## Architecture

- `src/replies/emphasis.ts` draws the tags of a reply
  - its list of tags, + `u`
  - `looksOf`: `u` gives Claude Code's `underline`
  - `asMarkdown`: `<u>` leaves its words

1. **One Precedent?** Yes. HTML's `<u>`, as a browser draws it.
2. **Does it still hold for the whole system?** Yes, this mod draws for one app.
3. **What does the work need from first principles?** One list of the tags a reply draws. It stands in this file.
4. **Does today's Architecture support that?** Yes. Claude Code's text takes `underline`.
5. **One simple call?** No call changes.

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

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: [a terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md). An underline adds no element of ours, and takes a tag away.
Designs: [each title of a reply in its own size](../large-titles/design.md), which says which titles stay text.
Other projects:
- cmod-web-ui writes and draws `<u>` in the message box and in posts.
- cmod takes the tag out of a message's one line.
- cmod-herdr-ui takes it out of a title.

## Overlaps

none

## Verification

- `bun test tests/replies.test.ts -t "underlined words"`: passes, and fails without the change.
- `bun test tests/replies.test.ts -t "every inline mark"`: no tag in any of the 14 places that hold text.
- A hidden Claude Code session draws the sentence in a paragraph, a list, a quote, and a table, with "twice" underlined in each.

Undo: revert the one commit.

## Done when

- A reply with `Read this <u>twice</u> now` draws "twice" underlined, with no tag, in a paragraph, a list, a quote, and a table: the first check above.

## Revisions

- 1: the first.
