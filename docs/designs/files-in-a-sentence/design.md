# Jordan sees a file where the sentence names it, in a prompt and in a reply

## Request

> anotehr thing we need to do is to draw attachments inline (so those can be referenced inside a message, inbox item, wherever & actually render there in a nice view - that way we can add support for mentioning file, mentioning images, and mentioning diagrams & those will display contextually where they matter, not at the bottom)
> <cite>Jordan, 12-12</cite>

- "referenced inside a message ... wherever": a file link in a sentence draws in a prompt and in a reply. The inbox is the Board, which other projects draw.
- "actually render there in a nice view": the link becomes the file's name as a chip, and the file itself draws.
- "file, images, and diagrams": each draws as it does today when it stands alone on its line: a picture, a diagram, or its text.
- "contextually where they matter, not at the bottom": the file draws right under the paragraph that names it, and the next paragraph follows it.

## Related requests

> also, separately, I want our attachments to appear below in a list but also inline in the chat. like a modern looking version of what claude code does with images (last screenshow shows that); they should have a pill, with some context
> <cite>Jordan, 12-24</cite>

cmod-web-ui builds that for its message boxes. They send the link this design draws, so it ships before them.

> make sure that artifacts are not just drawn BELOW a post; they're elements to be used INSIDE the post; images too
> <cite>Jordan, 12-22</cite>

A file stands between the paragraphs, never after the whole message.

> for now remove the bespoke bullshit that slows down my terminals & makes them fcuking unreadable
> <cite>Jordan, 12-23</cite>

The raw address goes, and nothing is added beside the name and the file.

## Problem

Jordan pastes a screenshot in the middle of a sentence and sends it to a session. The session gets `The price is missing on [checkout.png](attachment:<id>), and ...`, and its agent opens the picture. In Claude Code he sees that raw text with a 45 character address, and no picture. A reply that names a file in a sentence has the same fault. How often it will happen is unknown, because the web app's boxes for sessions take no files until its own work ships.

### Cause

Only a link that stands alone in its paragraph becomes a file, in `attachmentOf` of `@cmodjs/core`. A link in a sentence goes to Claude Code as text. A prompt gets this mod's drawing only when it names a thread or another reference, and only when he typed it. A prompt the web app sends for him counts as a plugin's.

With it taken away: in a hidden session, the web app's own call sent this prompt with two pictures. Both names stood in the sentence with no address, and both pictures drew.
With it back: `testMod` on main draws the prompt and the reply as raw text.

## Why

He reads which words are about which picture, and checks in the terminal that the agent looks at the right one.

## Goal

none

## Current state

- A file alone on its line draws whole in a reply.
- A file in a sentence, in a reply or a prompt, is raw text with its address.
- A picture on a Board post draws under its row.

## Solution

A file link in a sentence draws as the file's name in a chip. The file draws once, right under the paragraph that names it, as it does alone on its line. That holds in replies and in his prompts, also those the web app sends for him.

## User's perspective

- New: he sees each file at the words about it, in what he sent and in the answer.
- Gone: the raw address.
- Stays: a file alone on its line, a Board post's row, and ctrl+o, which shows the prompt as it was sent.
- One place keeps the raw text. In Claude Code's full screen mode, the line that pins his last prompt to the top while he scrolls is drawn by Claude Code, and it offers mods no hook for it.

## UX

He sends "The price is missing on [checkout.png], and the button is cut off in [cart.png]." from the web app and opens the session in Claude Code:

```text
> The price is missing on  checkout.png , and the button is cut off in  cart.png .
  <the picture checkout.png>
  checkout.png · image/webp · 524 KB
  <the picture cart.png>
  cart.png · image/webp · 348 KB
```

He uses the name to read his sentence, and the picture to check what the agent sees. The caption stands under every file today.

| Change | Asked, approved, or neither |
| --- | --- |
| The name in the sentence, with no address | Asked |
| The file under its paragraph, in a prompt | Asked |
| The same in a reply, a list item, and a quote | Asked, "wherever" |

The chip is the one a thread's name has in a reply and in a prompt today. No control is added, moved, or removed.

`UX.md`:

```diff
 # A reply in Claude Code

+## Read a sentence that names a file
+Sees: the file's name as a chip in the sentence, and the file whole under the paragraph, once also when the paragraph names it twice: a picture, a diagram, or its text. A file still on its way shows its name with a circle, and one that can't be read shows why in one line.
+Goes to: stays
+
 ## Read an artifact
```

```diff
+# A prompt in Claude Code
+
+## Read a prompt that names a file
+Sees: the prompt as they wrote it, with the file's name as a chip and the file under that line, wherever they sent it from.
+Goes to: stays
```

## Architecture

```text
before
a prompt or reply -> a link alone in its paragraph  -> attachments.ts draws the file
                  -> a link in a sentence            -> raw text

after
a prompt or reply -> a link alone in its paragraph  -> attachments.ts draws the file
                  -> a link in a sentence            -> the chip, then attachments.ts draws the file   <- new
```

- `src/replies/attachments.ts` finds the files a paragraph names, and draws each once under it.
- `src/replies/emphasis.ts` draws the link as a chip, and `blocks.ts` sends a list item or a quote with a file the same way.
- `src/replies/messages.ts` draws a prompt that names a file, also one a plugin sent as the person, which `origin.asUser` says.

The time it adds: none to a message without a file link. A paragraph with one is parsed as a paragraph with an artifact is today. The file loads as it does today, after the text is drawn.

1. One Precedent: Lens and k9s, as the Module says, and Slack's client for a Board reference in text.
2. It still holds. A file is one more of the Board's records a message names.
3. From first principles: the text holds the link, and the name and the file are both read from it. Nothing is stored.
4. Today's Architecture supports it. An artifact in a sentence already splits a paragraph this way.
5. No call is added.

Data moved or deleted: none. Decisions: none added.

## cmod-claude-code, `.`

### Capabilities

```diff
 In a reply:

 - A person can spot a status, a key, or a change in a reply at a glance.
 - A person can answer a reply by pressing a button in it.
 - A person can scan a long reply by its headings, callouts, lists, and tables.
 - A person can open the details of a reply only when they want them.
 - A person can see what a code change adds and removes.
 - A person can open the file a code block shows.
 - A person can copy a code block.
-- A person can see a Board file in the reply that names it.
+- A person can see a Board file in the reply or the prompt that names it.
 - A person can see an artifact where a reply or a Board post places it.
 - A person can use a page an artifact holds, and answer Claude from it.
 - A person can open an artifact full screen in the web app.
 - A person can read the title of any thread, agent, channel, or project a message names.
 - A person can open a thread, a channel, or a project from the message that names it.
 - A person can read a time in their own time zone.
 - A person can tell who sent each message a session gets.

 Below the prompt:

 - A person can see how full a session's context is.
 - A person can see which agent a session runs as.
 - A person can see which roles a session holds.
 - A person can see what a session recalls.
 - A person can see how much of their Claude usage is left.

 Roles:

 - A person can read every role and its rules.
 - A person can find what is wrong with a role or an agent.
 - A person can find the folder a role lives in.

 Accounts:

 - A person can see the usage of each Claude account.
 - A person can see when each Claude account resets.
 - A person can read the log of what happened to their accounts.
 - A person can open their usage dashboard.
 - A person can sign in to a Claude account.
 - A person can use a reset on a Claude account.
 - A person can retry a Claude account that failed.
 - A person can ask Claude to optimize their usage.

 Sessions:

 - An agent can hand work to a subagent.
 - A person can drive a subagent like any other session.
 - A person can restart a session while its agents work on.
 - A person can start a Claude Code session as any of their agents.
 - A person can find any of their Claude Code sessions.
 - A person can end a Claude Code session.
 - A person can fork a Claude Code session.
 - A person can move a Claude Code session to another computer.
 - A person can go on with an old session under its agent's newest instructions.
 - A person can stop what a Claude Code session is doing.
 - A person can compact a Claude Code session.
 - A person can reload a Claude Code session.
 - An agent can call a tool in another Claude Code session.
 - A person can see what each session did and cost.
 - A person can see every agent, Skill, hook, and instruction file Claude Code uses.
 - A person can see which Skills only they can run.

 Releases:

 - A mod's author can release a mod from a workflow with no plugin installed.
```

### Precedent

Lens and k9s, with Slack's client for a Board reference in text, as `Precedent.md` says. No new deviation.

### API

No change:

- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
- Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
- `cmod-claude-code install` registers the program with cmod where no plugin is installed.
- Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
- The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
- It offers no methods to other mods.

### Depends on

cmod for the Board's `download`, and this mod's own program for a picture's PNG.

## Related work

Decisions: [a reply names things in the Board's form](../../architecture/decisions/0004-a-reply-names-things-in-the-boards-form.md) sets the chip. [A terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md) is why nothing but the name and the file draws.
Designs: [artifacts](../artifacts/design.md) draws an artifact inside a paragraph, and this copies how it splits one.

## Overlaps

none

## Plan

1. A reply draws a file its sentence names.
2. A prompt does too, also one the web app sent.
3. `Capabilities.md`, `UX.md`, and the changelog.

## Verification

- `bun test tests/replies.test.ts`: a reply, a list item, a typed prompt, and a prompt sent as the person each show the name, no address, and the file once under its paragraph.
- `bun run speed`: a reply longer than 95% of real ones still draws within 50 ms.
- A hidden Claude Code session with the changed mod: the web app's call sends a prompt with two pictures. `attachment:` is nowhere on the screen, and both pictures draw.

## Done when

- A prompt with a file link in a sentence shows the file's name at that place, and no address, in the hidden session above.
- Its picture shows under that line, and so does one in a reply's sentence.

## Revisions

1. First.
