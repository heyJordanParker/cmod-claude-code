# Claude Code draws an artifact where a reply places it

Board thread th_ezclck6pcsng.

## Problem

cmod's next release lets an agent publish an artifact, a Markdown or HTML page it keeps editing, and place it in a reply or a post with `![title](artifact:<id>)`. Claude Code draws that line as a broken image, so Jordan cannot read the artifact in the session.

Source: cmod's request for each client's own Plan, #th_o5rqkjbfjl2x-31vhpj. Jordan approved in #th_o5rqkjbfjl2x: "Herdr and Claude Code draw a Markdown artifact in place. For a page they show its title, and a press shows it in the web app." and "An update redraws it in place and notifies you of nothing."

## cmod-claude-code

### Capabilities

```diff
  - A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
  - A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
  - A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
  - A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
+ - A person sees a Markdown artifact a reply or a Board post places drawn in place at its newest version, and a page's title, which opens the page in the browser app when pressed (`src/replies/artifacts.ts`).
  - A person sees a thread, an agent, a channel, a project, or a time a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, or its day and time in the person's zone, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
  - A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
  - A person sees another session's message, cmod mail, a Board post, and another mod's prompt as one line with the sender's badge (`src/replies/messages.ts`).
  - A person sees how full the session's context is, toward its next compaction, as a bar below the prompt (`src/widgets/context.tsx`).
  - A person sees the agent the session runs as below the prompt (`src/replies/agents.ts`).
  - A person sees the session's roles below the prompt (`src/roles/roles.tsx`).
  - A person opens Roles with /roles, and sees every role with its rules, each problem with a role or agent file, and the folders roles live in (`src/roles/roles.tsx`).
  - A person sees the session's recall below the prompt (`src/totalrecall/recall.tsx`).
  - A person sees the pool's usage below the prompt, and opens Accounts with + or /accounts (`src/oneclaude/pool.tsx`).
  - A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
  - An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
  - cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program (`cli/src/main.ts`).
  - cmod aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
  - A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
  - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call and which agent runs when a start names none, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

### Precedent

Claude's artifacts, which cmod's Plan copies whole. A terminal draws no HTML, so a page shows as its card does in a claude.ai conversation: its title, which opens it.

- Ours that does the same: Herdr's artifacts, approved in #th_2roeywfyxxxm, whose spinner, error line, and Retry button this copies.

### API changes

None.

### Depends on

- cmod, for `artifacts.get(id).read()`, and `artifact.published` on the Board's events. The manifest moves to the cmod release that carries them.
- Whichever mod provides `cmod/Opener` for an artifact, as cmod-web-ui will. Until one does, a page's title has no link.

## Overlaps

None. cmod owns an artifact and its versions, and this mod draws them.

## UX changes

```diff
  A reply or a post places a Markdown artifact:
-   a broken image
+   its title, then its content, drawn as any Markdown is
  A reply or a post places a page:
-   a broken image
+   one line, the page's title. A press opens the page in the browser app
  An agent publishes it again:
+   the content redraws in place, with no toast and no unread mark
```

While it loads and when it fails, it looks as Jordan ordered for the same artifact in Herdr, in #th_2roeywfyxxxm: "make sure that inline error messages are not 20 lines", "don't use f*cking sentences as loading state; just show a modern loading indicator", and "the error should replace the artifact render & have a retry button".

- Loading shows the title and a turning spinner, with no words.
- A failed read replaces the content with one line, cut to the width: cmod's error, and a Retry button that reads again. That holds for a first read and for a new version.

A page's `artifact.reply` button works only in the browser app, because Claude Code runs no page.

## Architecture

1. `src/replies/artifacts.ts` is new. `mod.state.memory.artifacts` holds each artifact this session has drawn: its title, type, version, and the text of a Markdown one. It keeps every artifact the session drew, so none on screen stops updating. The 13 pages agents attached so far average 9 KB.
2. The `Paragraph` style in `src/replies/blocks.ts` hands a paragraph that is only an `artifact:` image to it. That one style draws every reply, post card, and callout, so an artifact draws in each.
3. The first draw starts the read and returns the title with the spinner at once, so no draw waits. The answer redraws it.
4. `artifact.published` reads again only an artifact this session has drawn, and returns for any other. The old content stays until the new one is read.
5. A session never lists artifacts, and holds none it did not draw.
6. The spinner turns on one `mod.every` timer, which runs only while a read is out and stops with the last one.

`src/replies/artifacts.ts` is the one writer of that state. It lives in the mod's memory, and each entry moves so:

| What happens | The entry | On screen |
| --- | --- | --- |
| First draw | loading, and one read starts | the title and the spinner |
| The read answers | that version's title, type, and text | the content, or the page's title |
| The read fails | the failure | one line: cmod's error and Retry |
| Retry is pressed | loading, and one read starts | the title and the spinner |
| `artifact.published`, drawn here | kept until the new version is read | the old content, then the new |
| That read fails | the failure | one line: cmod's error and Retry, in place of the old content |
| `artifact.published`, not drawn here | none | nothing changes |
| /reload, or a resume | gone, so the next draw is a first draw | the title and the spinner, then the newest version |
| `cmod serve` restarts, and an event is lost | kept, and read again at the next prompt | the old content until then, then the new version |

The last row rests on the Board's own cursor. A mod's `board.onEvent` listener is not told of events `cmod serve` dropped when it restarted. Each Board event carries a `cursor`, and `board.poll({ after })` answers every event after it from the Board's stored log. So at each prompt, a session that drew an artifact asks once for the events after its last one, and reads again each artifact they publish. `cmod serve` also takes each publish made on this computer, so while it is down only another device can publish.

## Verification

1. `bun test tests/artifacts.test.ts`: a Markdown artifact draws its content, a page draws its title with a link, a second version replaces the first, a published artifact nobody drew writes no state, a failed read draws one line with cmod's error and Retry, Retry reads again and draws the content, no timer runs once every read is answered, and the first of 20 drawn artifacts still redraws when it is published again. A new version that fails to load draws that line in place of the old content. A publish the listener never heard redraws at the next prompt.
2. In a hidden session on the release: a reply places a Markdown artifact and a page, each published by `cmod artifacts publish`. The Markdown one is published again while the session shows it.

## Done when

- That session shows the first version's content, then the second's, with no reload.
- The page's title opens the page in the browser app.
