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

A reply draws `<mark>`, `<kbd>`, `<ins>`, `<del>`, and `<small>` with no tag, and `<u>` as typed. Four projects each keep their own list of the HTML a message holds, and the four differ:

- the web app's box and posts: the `schema` of `cmod-web-ui/cli/src/app/lib/text.ts`, which has `u` and no `del`
- cmod's one line of a message: `drawnTags` in `@cmodjs/core` `utils/text.ts`, which has no `u`
- a reply in Claude Code: the `tagged`, `openTag`, and `closeTag` patterns of `src/replies/emphasis.ts`, which have no `u`
- Herdr's titles: its own cut of tags

## Root cause

1. A reply shows `<u>` as typed, because `src/replies/emphasis.ts` draws a tag only when its own list names it.
2. Its list holds the tags `rules/replies.md` teaches agents, and the web app's box writes one more.
3. Each project wrote its own list, because the Board's message format names no HTML at all: cmod's `board.md` says a message is Markdown, and nothing about tags.

**Root cause:** the decision to leave out of the Board's message format which HTML a message holds, so each client that writes or draws a message decides it alone. It came with the first tag of the reply styling, and every client since copied it.
**Also causes:** the tags in a message's one line, which cmod cuts by its own list, and in Herdr's titles. Underline took three threads in three projects for it, and the next format the box gives would take three more.
**Proof:** the four lists above differ today. The test draws `<u>` as typed in all 14 places of a reply that hold text.
**Decided by:** nobody. Each project's orchestrator wrote a list when it first drew a tag.

## Solution

The Board's message format names the HTML a message holds, as one list with the look of each tag, and every client that writes or draws a message reads that list. A reply in Claude Code draws `<u>words</u>` underlined because the list says so.

## Ways

| What the work needs | The Board names the tags, each client reads them | `<u>` joins this reply's own list | Every unknown tag is left out |
| --- | --- | --- | --- |
| The words are underlined | yes | yes | no |
| No tag shows | yes | yes | yes |
| HTML an agent writes about still shows | yes | yes | no |
| A new format of the box shows no tag in any client | yes | no | yes |
| One place keeps which HTML a message holds | yes | no | no |

- **`<u>` joins this reply's own list** was revision 1. It keeps four lists, and the next tag shows as typed again.
- **Every unknown tag is left out** takes the `<div>` out of a sentence about a `<div>`.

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

Before, four lists, one in each client, and the Board names none:

- cmod-web-ui `lib/text.ts`: its own tags
- cmod `utils/text.ts` `drawnTags`: its own tags
- cmod-claude-code `src/replies/emphasis.ts`: its own tags
- cmod-herdr-ui titles: its own tags

After, one list, which the Board owns:

- cmod, the Board's message format in `@cmodjs/core`
  - new: `messageTags`, each tag a message holds with its look: `u` underline, `ins` added, `del` removed, `mark` status, `kbd` key, `small` aside, `sub` and `sup`, `br`, `header` banner, `cite` source, `details` and `summary` fold, `button` answer, `icon` and `progress` hidden
  - `board.md` names the list: a message is Markdown with these tags, and any other tag stays as typed
  - `replyPreview` cuts the tags `messageTags` names, in place of its own `drawnTags`
- cmod-claude-code, `src/replies/emphasis.ts`
  - its three patterns and `Tag` come from `messageTags`
  - `looksOf` maps each look to Claude Code's text: underline to `underline`, the others as today
  - a tag whose look a terminal can't draw keeps its words and loses its tag
- cmod-web-ui: the box writes only tags of `messageTags`, and the sanitize schema takes its tag names from it
- cmod-herdr-ui: a title cuts the tags `messageTags` names

The fault of today: a fact of the Board, which HTML a message holds, stands in each of its clients. The boundary: the Board owns what a message is, and a client owns only how it draws it. A look is a closed type, so a new look fails `tsc` in each client until it draws it, and a new tag with a known look needs no client change.

It copies GitHub's Markdown whole: one list of the HTML tags a comment may hold, which every GitHub client draws, and a tag outside it shows as typed.

1. **One Precedent?** Yes. GitHub's list of the HTML a comment holds.
2. **Does it still hold for the whole system?** Yes. Every client of the Board reads one list.
3. **What does the work need from first principles?** One fact, which HTML a message holds, in the one Module that owns messages: the Board.
4. **Does today's Architecture support that?** Yes. Each client already depends on `@cmodjs/core`, and the web app already imports from it.
5. **One simple call?** Yes, one exported list.

Data: no stored data changes. Decision: none, `board.md` holds the list as the Board's own fact.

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

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, `open`, and `messageTags`, and the artifacts with the answers a person gives in them.

```diff title="Module.md"
-- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, and `open`, and the artifacts with the answers a person gives in them.
+- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, `open`, and `messageTags`, and the artifacts with the answers a person gives in them.
```

The other Modules it uses do not change.

## Related work

Decisions: [a terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md). An underline adds no element of ours, and takes a tag away.
Designs: [each title of a reply in its own size](../large-titles/design.md), which says which titles stay text.
Other projects:
- cmod delivers `messageTags` in `@cmodjs/core`, names the list in `board.md`, and cuts a message's one line by it. This thread waits on that thread of cmod's.
- cmod-web-ui's box writes, and its posts draw, the tags of `messageTags`.
- cmod-herdr-ui's titles cut the tags of `messageTags`.

## Overlaps

Which HTML a message holds: cmod-web-ui, cmod, cmod-claude-code, and cmod-herdr-ui each claim it today. The Board, in cmod, owns it now.

## Verification

- `bun test tests/replies.test.ts -t "underlined words"`: passes, and fails without the change.
- `bun test tests/replies.test.ts -t "every inline mark"`: no tag in any of the 14 places that hold text.
- `bun test tests/replies.test.ts -t "every message tag"`: each tag of `messageTags` draws with no tag in a paragraph, so a tag the Board adds fails here until the reply draws it.
- `rg -n "mark\|kbd" src/replies`: no list of tag names of its own.
- A hidden Claude Code session draws the sentence in a paragraph, a list, a quote, and a table, with "twice" underlined in each.

Undo: revert the one commit.

## Done when

- A reply with `Read this <u>twice</u> now` draws "twice" underlined, with no tag, in a paragraph, a list, a quote, and a table: the first check above.
- `src/replies` keeps no list of tag names: the fourth check above.

## Revisions

- 2: the Board owns which HTML a message holds, and the reply reads its list. Revision 1 added `u` to the reply's own list, which Jarvis refused: it kept the cause, so the next tag of the box shows as typed again, and four projects keep one fact four times.
- 1: the first.
