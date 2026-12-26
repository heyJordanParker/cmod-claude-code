# Jordan sees each title of a reply in its own size, and copies one with a press

## Request

> I still don't like how our titles render; build and show me a few prototypes (in screenshots) of a Typography specimen for our Claude Code integration. I need this to be more readable in app
> <cite>Jordan, 12-26</cite>

- "Typography specimen": a sheet that shows each text style beside its name.

> I don't like the horizontal lines
> Give me different fucking title sizes, not one fucking title size.
> Without the fucking horizontal lines, because they are not fucking clear.
> <cite>Jordan, 12-26</cite>

- "different title sizes": H1, H2, and H3 have letters of different heights. No rule stands above, under, or beside a title.

> okay, let's use size only
> but show me better spacing. I want this to use modern standards & be legible & have vertical rhythm
> <cite>Jordan, 12-26</cite>

- "size only": every title has the color of the text's strongest words, in the terminal's own font.
- "vertical rhythm": titles and text stand on baselines one terminal row apart.

> okay, that seems solid
> <cite>Jordan, 12-26, on the picture of that spacing</cite>

> can't we add a copy button?
> also why is your copied text showing 4 f*cking lines and not just the copied title?
> <cite>Jordan, 12-26, after he read that the mouse can't select a large title</cite>

- Each large title has its own button, which copies that title's words and nothing else.

> also can't we use a subtle icon?
> <cite>Jordan, 12-26</cite>

- The button is a gray copy icon.

## Related requests

> Is this fast?
> <cite>Jordan, 12-26</cite>

One title takes 9 ms of processor time in the program, once.

## Problem

Jordan scans a long reply by its titles. An H2 has the size and the color of the text under it, and the orange rule under it is the strongest thing on the screen. It stands between a title and its own text. So he has to read a reply to find where a part begins, in every reply with titles.

### Cause

1. Titles are hard to scan because their levels differ only in the lines around them.
2. They differ in lines because a terminal gives all text one size.
3. A title stayed text after artifacts brought pictures into a reply.

**Root cause:** the decision that a title is text with rules around it.
**Also causes:** nothing else. A `<header>` banner is a colored block, and he has not named it.
**Proof:** in a hidden session with titles drawn as pictures, an H1 and an H2 stood in two sizes in a real reply. With text, both have the size of a row.
**Decided by:** cmod-claude-code's orchestrator.

## Why

He finds the part of a reply he wants from its titles alone.

## Goal

none

## Current state

An H1 stands between two orange rules, an H2 over one, and an H3 has one beside it. An H4 is bold, italic, and underlined. All have the size of the text. The mouse selects their words.

## Solution

An H1, an H2, and an H3 are pictures of their words, each level in its own size, where the terminal draws pictures. An H4 is bold text. A gray copy icon stands after each picture and copies the title's words.

## Ways

| | Pictures with a Copy each | Text with a color or shape for each level | Text in a larger size, kitty's OSC 66 | Pictures with one Copy for the reply |
| --- | --- | --- | --- | --- |
| Different title sizes | yes | no | no | yes |
| No horizontal lines | yes | yes | yes | yes |
| Vertical rhythm | yes | yes | no | yes |
| Copy just the title | yes | yes | yes | no |

- Color or shape: he saw both and picked size only.
- OSC 66: Ghostty reads the code and draws nothing larger yet, by its open issue 10333.
- One Copy for the reply: he refused it.

## User's perspective

- He tells the levels of titles apart by size, with no line on the screen.
- A press on the icon replaces selecting a large title with the mouse, which finds only empty cells there. He asked for the button when he read this.
- `/copy` gives the reply with its titles, as today.

## UX

Jordan scrolls back through a reply with one H1, three H2s, and two H3s. He wants one title as the name of a task, so he presses the icon after it and pastes `The cause`.

He approved the sizes and the spacing on a picture, and asked for the icon.

In rows of the terminal, from that picture:

- H1: 1.7 rows high, extra bold, 1 free row below
- H2: 1.2 rows high, extra bold, 3 above, 1 below
- H3: 0.9 rows high, bold, 2 above, 1 below
- H4: normal text, bold, 1 above, none below

Titles are white on a dark theme and black on a light one.

The control:

- The copy icon, two overlapping sheets, `\u{F018F}` of the Nerd Fonts, as ChatGPT and GitHub show it. It has the theme's `inactive` gray, and stands two columns after the title, on its baseline. A title of two lines has it after the last line. Where cmod says the font has no icons, the word Copy stands there in the same gray.

Cases that exist in replies today:

- Code or a Skill's name in a title keeps its color in the picture.
- A title that names a thread, an agent, a time, a file, or a link stays bold text, so its chip still opens what it names.
- A title with a letter the font lacks, such as Japanese, stays bold text.
- A title wider than the window breaks between words.
- Until its picture arrives, a title is bold text with the same rows around it, so nothing jumps.
- A terminal that draws no pictures, such as VS Code's, shows bold text with these free rows and no rules. The mouse selects it, so it has no icon.

```diff
 ## Scan a long reply
-Sees: a rule over and under a main heading, a rule under the next level, and one beside the third. A colored banner for a release.
+Sees: each title in the size of its level, with a gray copy icon after it and no line, and closer to its own text than to the part before it. Where the terminal draws no pictures, bold titles in one size. A colored banner for a release.
 Goes to: stays

+## Press the copy icon beside a title
+Sees: the title's words, and nothing else, are on their clipboard.
+Goes to: stays
```

## Architecture

- Before
  - `src/replies/blocks.ts` draws a title as text and rules
- After
  - `src/replies/titles.ts` (new) draws a title: its words, its rows, and its icon
    - keeps the last 128 pictures of titles in the session's memory
    - asks `title` of `cmod-claude-code/Pictures`
  - `src/replies/blocks.ts`: the rules around titles (gone)
  - `cli/src/titles.ts` (new), in the program, turns a title into a PNG
    - holds two fonts, JetBrains Mono Bold and ExtraBold, and resvg
  - Claude Code's `Image` puts the PNG over the title's cells

The fault in today's Architecture is that the look of a title is tied to what text can do. The session decides what a title says and where it stands. The program turns letters into pixels, because a session has no renderer, and forty sessions would each hold one.

1. **One Precedent?** Yes. Claude Code's own `Image` draws it, as it draws the artifacts here. The proportions are Tailwind Typography's: twice as much space above an H2 as below it.
2. **Does it still hold for the whole system?** Yes. This mod draws, and its program does the work a session can't.
3. **What does the work need from first principles?** A title's words, its level, the size of a cell, and the theme's colors. The picture is worked out from them.
4. **Does today's Architecture support that?** Yes. `Pictures` already gives a session PNGs from the program.
5. **One simple call?** Yes. `title` measures, breaks the lines, and draws, and answers the rows it took.

`cell` is Claude Code's engine value `cellPixels`, and 9 by 20 where the terminal does not say, so letters are not stretched. A picture ends on the row of its baseline, so an H1 stands 2.5 pixels above the grid to keep its deepest letters whole.

Pictures are drawn where cmod names the terminal Ghostty or kitty. In tmux that name is tmux, so titles are text.

Cost, measured on this Mac:

- 9 ms of processor time for a title, 22 ms at the slowest 5%, of the limit of 50 ms
- 14 KB for a picture
- about 3 MB more in the program's file

New decision, `0010-a-title-in-a-reply-is-a-picture.md`:

> # A title in a reply is a picture
>
> A terminal gives all text one size, and a person scans a reply by the size of its titles. So a title is a picture of its words, with a copy icon that gives them. Rejected: lines, colors, or shapes for each level, which are not clear.

## cmod-claude-code, `src/replies/` and `cli/src/`

### Capabilities

In a reply, and the other groups do not change:

- A person can spot a status, a key, or a change in a reply at a glance.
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
```diff
+- A person can copy a title of a reply.
```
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

- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `question` reads the question a terminal shows, with its choices and their keys, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
- Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
```diff
+- Its program provides `cmod-claude-code/Pictures`, for this mod's own sessions: `png(picture)` answers a picture as a PNG the terminal draws, and `title({ runs, level, columns, cell })` answers a title as one, with the columns and rows it takes, or null when its font lacks a letter.
```
- Its program provides `cmod-claude-code/DefaultModel`, for this mod's own sessions: `hold({ root })` keeps the default model of a configuration folder and answers an id, one session at a time, and `release(id)` puts that default back.
- `cmod-claude-code install` registers the program with cmod where no plugin is installed.
- Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
- The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
- It offers no methods to other mods.

### Depends on

cmod, the provider of `cmod/Opener`, agent-browser, anyhost, totalrecall, and oneclaude, as in `Module.md` today.

## Related work

Decisions: [a terminal shows little of ours](../../architecture/decisions/0003-a-terminal-shows-little-of-ours.md) is why nothing but the size and the icon is added.
Designs: [artifacts](../artifacts/design.md) drew the first pictures in a reply.
Other projects: none

## Overlaps

none

## Verification

- `bun test tests/replies.test.ts`: an H1, an H2, and an H3 draw as pictures with their rows. A press on the icon copies only the words. A title with a chip, one in a terminal with no pictures, and one with a missing letter draw as bold text. No title draws a rule.
- `bun test cli/tests/titles.test.ts`: a title answers a PNG with the proportion of its cells, a long one takes two lines, and one with a Japanese letter answers null.
- `bun run speed`: a reply longer than 95% of real ones still draws within 50 ms, and a title is made within 50 ms.
- A hidden Claude Code session that answers as Ghostty: a reply with each level draws, and each icon, pressed with the mouse, puts its title on the clipboard.
- `cmod check` passes.

Undo: revert the one commit.

## Done when

- A reply in a released version shows an H1, an H2, and an H3 in three sizes with no line, as a screenshot shows.
- A press on a title's copy icon puts just that title on the clipboard, in the hidden session above.

## Revisions

1. The first.
