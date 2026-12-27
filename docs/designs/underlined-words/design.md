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

Four clients each keep their own list of the HTML a message holds, and the four differ:

- the web app: `schema` in `cmod-web-ui/cli/src/app/lib/text.ts`, GitHub's list plus 11 tags. It draws every tag the reply styling teaches, `u` included, and drops `progress`.
- cmod's one line: `drawnTags` in `@cmodjs/core` `utils/text.ts`, with no `u`.
- a Claude Code reply: the patterns of `src/replies/emphasis.ts`, with no `u`.
- Herdr's titles: an old copy of `replyPreview` in `herdr/cmod/utils/text.js`, which cuts every tag.

## Root cause

**Root cause:** the Board's message format names no HTML. cmod's `board.md` says a message is Markdown, so each client decided alone which tags it holds.
**Also causes:** every next format of the box needs a thread in each project.
**Proof:** the four lists differ. The reply draws `<u>` as typed in all 14 places that hold text.
**Decided by:** nobody. Each orchestrator wrote a list when it first drew a tag.

## Solution

The Board's message format names the HTML a message holds, as one list with each tag's look and attributes, and every client reads it.

## Ways

- **The Board names the tags, each client reads them:** chosen. A new tag of the box reaches every client.
- **`<u>` joins this reply's own list** (revision 1): four lists stay, and the next tag shows as typed.
- **Every unknown tag is left out:** takes the `<div>` out of a sentence about a `<div>`.

## User's perspective

Jordan sees the words he underlined underlined wherever he reads them. Nothing he has goes away.

## UX

He underlines "twice", and the agent quotes "Read this twice now".

- **A Claude Code reply:** "twice" underlined in a paragraph, a list, a quote, a table, a callout, and details. A large title with it draws bold in one size, as one with `<del>` does. A table wider than the window shows the words with no tag and no line. In a code span: as typed.
- **A web app post, and its box:** as today. It already draws each tag of the list, and a `<button>` stays the button that sends its value as his answer. `<progress>` draws nothing, and no bar.
- **cmod's one line**, in a session and the Inbox: "Read this twice now", where today it shows the tags.
- **A Herdr title:** the list's tags are cut as today. A tag outside it, such as the `<div>` in "Wrap it in a <div>", now stays, as in the web app.

```diff title="UX.md"
 ## Read a status, a key, or a change
-Sees: … removed text in red and struck through, an aside dimmed, …
+Sees: … removed text in red and struck through, underlined text underlined, an aside dimmed, …
```

## Architecture

The Board owns what a message is, and each client only how it draws it.

- cmod: `messageTags` in `@cmodjs/core`: `u`, `ins`, `del`, `mark` (`class`), `kbd`, `small`, `sub`, `sup`, `br`, `header` (`style`), `cite`, `details` (`open`), `summary`, `button` (`value`, `class`), `icon` (`name`), and `progress`, each with its look. `board.md` names it, `replyPreview` cuts by it, and `drawnTags` goes.
- cmod-claude-code: `emphasis.ts` takes its patterns from `messageTags`, and `looksOf` maps each look.
- cmod-web-ui: its schema is GitHub's list plus `messageTags`, and its own 11 names go. `progress` draws its words, as `icon` does.
- cmod-herdr-ui: titles use the bundled `replyPreview`, and its copy goes.

A look is a closed type, so a new look fails `tsc` in each client until it draws it. It copies GitHub's Markdown: one list of the HTML a comment holds, and a tag outside it shows as typed.

1. **One Precedent?** Yes, GitHub's list.
2. **Holds for the whole system?** Yes, every client reads one list.
3. **First principles?** One fact, in the Module that owns messages.
4. **Does today's Architecture support it?** Yes, each client depends on `@cmodjs/core`.
5. **One simple call?** Yes, one exported list.

Data: none changes. Decision: none, `board.md` holds the list.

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

```diff
+- cmod's `messageTags`, beside its `references`, `describe`, and `open`.
```

## Related work

Decisions: [a terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md).
Designs: [each title of a reply in its own size](../large-titles/design.md).
Other projects, each with a design of its own by its orchestrator, because each Module's section belongs in its own repository:
- cmod: `messageTags` in `@cmodjs/core`, named in `board.md`, and `replyPreview` cut by it. This thread waits on that one.
- cmod-web-ui: its schema from `messageTags`, with no change to what a post shows.
- cmod-herdr-ui: its titles from the bundled `replyPreview`.

## Overlaps

Which HTML a message holds: four clients claim it today, and the Board owns it now.

## Verification

- `bun test tests/replies.test.ts -t "underlined words"`: passes, and fails without the change.
- `bun test tests/replies.test.ts -t "every message tag"`: each tag of `messageTags` draws with no tag.
- `rg -n "mark\|kbd" src/replies`: no tag list of its own.
- A hidden Claude Code session underlines "twice" in a paragraph, a list, a quote, and a table.

Undo: revert the one commit.

## Done when

- `Read this <u>twice</u> now` draws "twice" underlined, with no tag, in a paragraph, a list, a quote, and a table.
- `src/replies` keeps no tag list of its own.

## Revisions

- 3: says what Jordan sees in the web app, cmod's one line, and Herdr, and names the design each other Module gets in its own project. `messageTags` holds attributes too.
- 2: the Board owns the list. Revision 1 added `u` to the reply's own list, which kept the cause.
- 1: the first.
