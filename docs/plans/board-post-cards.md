# Each Board post a session writes draws as a card in its chat

## Problem
An agent's UI is a Board reply it keeps editing. In Claude Code the session's chat shows each write, cmod board post, reply, or edit, only as a Bash row holding the whole command, quotes and escapes included, and never shows the post drawn. Jordan watching a session reads raw text and cannot open the thread from there.

## Modules
- cmod-claude-code's reply styling (src/replies/): adds src/replies/posts.ts. No Module.md change.
  - Capabilities: one line added, below.
  - Depends on: cmod's Board (board.thread, board.onEvent for message.edited and message.deleted) and open, and whichever mod provides cmod/Opener for a thread, as cmod-web-ui does. All are in Module.md's Depends on today.
Overlaps: src/replies/messages.ts draws a Board post that reaches the session as a prompt row. This card draws the session's own writes in its tool call rows, so the two never draw the same row. The inbox mod's progress card goes with #th_lhvui7obzzho.

## Capability changes
```diff
+ - A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (src/replies/posts.ts).
```

## UX changes
cmod-claude-code has no UX.md. A write is a Bash call whose command runs cmod board post, reply, or edit and whose output names the message: post and reply print the new message's id, and edit prints "edited #<id>".
1. The newest write of a post draws its card: a header line with the post as its chip and an Open button at the right, as a code block's header draws Open and Copy, and under it the post's text as Markdown, through the same reply styles, so marks, progress bars, callouts, and chips draw as in a reply.
2. Every earlier write of the same post folds to one line: its chip and "updated below". So an agent that edits its progress reply ten times shows one card at the bottom and ten one-line rows above it, with no command text.
3. An edit by anyone else, such as Jordan in the browser app, redraws the card's text in place. A deleted post draws "deleted" under the header.
4. Open opens the thread in the browser app, through open() on the thread reference.
5. A call still running or failed draws Claude Code's own row. A command that writes several posts draws a card for each. A group of calls that holds a write unfolds, so the card shows.

## Precedent
Slack's message unfurl: a shared message draws as a card with its channel and text and a link to open it, and Slack shows an edited message once, in place. The local one: src/replies/attachments.ts draws a Board file a reply names in place, as Markdown under its caption, and code.ts draws the header with Open.

## Architecture
1. src/replies/posts.ts adds mod.styles.add({ kind: ToolCall }): for tool Bash it matches cmod board post, reply, or edit in input.command, and reads each message id the output names on a line of its own. Any other call returns Default.
2. sessions.current.onToolResult keeps mod.state.session.newestWrites, which maps a message id to the callId of its newest write. A row whose tool_use_id is that callId draws the card, and any other write of the post draws the folded line. state.session comes back on --resume, so a resumed chat folds the same.
3. A ToolGroup style returns Default({ isExpanded: true }) when one of its calls is a write, as ui.md says a style that replaces a call's row does.
4. The post's text comes from board.thread on first draw and is kept in mod.state.memory.posts by message id, so a redraw draws the same. board.onEvent for message.edited and message.deleted updates an id the memory holds.
5. The chip and Open reuse references.ts, which already describes and opens a thread.
6. Tests in tests/posts.test.ts: a cmod board reply call draws its post's text with a progress bar; two cmod board edit calls fold the reply and the first edit and draw the card at the second; an edit event redraws the card; a failed call and a cmod board read call draw Claude Code's row; Open opens the thread.
7. Round 3's draft Plan file is deleted, and this Plan lands as docs/plans/board-post-cards.md.
8. Release as one cmod-claude-code version, then post it in #th_lhvui7obzzho and #th_p6gjgqvvezum.

## Verification
In a hidden tuistory Claude Code session I start on the release, the agent posts one reply in a test thread holding a progress bar, a status mark, and a callout, then edits it twice with cmod board edit. The screenshots after each edit show one card at the newest write with the new text, the earlier writes folded to one line each, no command text, and Open's link to the thread. The test thread is cancelled and the session ended and deleted.

## Done when
In Claude Code, a reply a session posts with cmod board reply and edits twice with cmod board edit draws as one card at the second edit with its progress bar, status mark, and callout, its earlier writes draw as one line each, and Open opens its thread in the browser app.
