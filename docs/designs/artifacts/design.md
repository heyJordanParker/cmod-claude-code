# You can see and use an artifact where a reply in Claude Code places it

## Request

> you need to be able to redner a F*CKING ARTIFACT. That's f*cking it. […] It's just a motherfucking TAG that can show a FUCKING artifact.
> https://github.com/zenbu-labs/terminal-browser
> you can use this to render artifacts
> <cite>Jordan, 12-23</cite>

A line `![title](artifact:<id>)` draws the artifact in its place, as terminal-browser draws a page.

> our artifacts should be more like live widgets […] not just file embeds.
> <cite>Jordan, 12-22</cite>

The page runs, and a new version replaces the old one in place.

> don't use f*cking sentences as loading state; just show a modern loading indicator; and the error should replace the artifact render & have a retry button
> <cite>Jordan, 12-22</cite>

Loading is Claude Code's turning star. An error is one line with Retry.

> as long as we're getting T3 code's capability for that, I don't mind
> <cite>Jordan, 12-23, his approval of cmod's artifacts design</cite>

The page has Claude Code's colors, dark or light. cmod delivers the rest.

## Related requests

> agents need a programmable surface that they can edit & we can render with our various UIs
> <cite>Jordan, 12-22</cite>

The artifact is that surface, and this mod is one of the UIs that draw it.

> make sure this proposal takes in to account that we have TWO f*cking consumers of artifacts & how can we best serve BOTH
> <cite>Jordan, 12-23</cite>

cmod stores one artifact. The web app runs its page, and a terminal shows the running page as a picture.

> replies should be formatted & artifacts used tactically inside for visuals & helping me understand shit
> <cite>Jordan, 12-22</cite>

An artifact is one line of a reply. The rest of the reply draws as today.

> Sure just make sure that inline error messages are not 20 lines.
> <cite>Jordan, 12-22</cite>

An error is one line.

> 1. why the f*ck does it scroll inside?
> <cite>Jordan, 12-22, about an HTML page in a post</cite>

A page is as tall as its content, so it never scrolls inside.

> but make that a separate f*cking thread. for now remove the bespoke bullshit that slows down my terminals & makes them fcuking unreadable
> <cite>Jordan, 12-23</cite>

This is that separate work. A session without an artifact runs none of it, and typing beside one stays as fast.

> Sessions that are idle and also sessions that are not focused can tune down their redraws.
> <cite>Jordan, 12-22</cite>

A session nobody can see draws no page. In one he can see, a page is drawn only when it changed.

> make sure this isn't disparate work. Those are VERY f*cking connected ideas & should share 90% of their f*cking code.
> <cite>Jordan, 12-22, about idle and unfocused sessions</cite>

cmod works out once whether a person can see a session. Its own rest and this mod's pages read that one fact.

## Problem

Jordan reads most of an agent's work in Claude Code, which draws the line that places an artifact as a broken image. So no agent is told to use artifacts, and a chart reaches him as text or as an attached file.

## Why

He sees a comparison beside the sentence about it, and answers from it.

## Goal

none

## Current state

The line shows as an image that can't be read, in Claude Code and in the web app.

## Solution

A Markdown artifact is text in a thin box. A page is a live picture of a page in agent-browser's hidden browser, and a press, a letter, or a drag on the picture happens in the page.

## User's perspective

They use a chart or a control inside the reply. What they set stays while the session runs. As approved, a page moves once a second for as long as they can see it, also when they only read, and full screen starts it over in the web app. Their letters go to the prompt, as today, except while they type in a text field of a page.

## UX

An agent places a page that compares two searches. The title stands above it with the full screen icon, and the star turns. The page appears, the person types `anna` in its field, scrolls away and back, and the field still holds it. They press `Use this one`. That answer stands in the prompt, the prompt has their keys again, and Enter sends it.

`UX.md` is new:

```diff
+ # A reply in Claude Code
+ ## Read an artifact
+ Sees: its title and the full screen icon on a line, the page or the text under it. The star while it loads. One line with Retry when it can't be read.
+ Goes to: stays
+ ## Use a page
+ Sees: a press and a drag at work in it. A press on a text field gives that field the keys, and it shows its ring and cursor, as in a browser. A press anywhere else, the page's own buttons included, or Escape gives the keys back to the prompt. The ring goes with that press, and after Escape within a second of the next letter in the prompt.
+ Goes to: stays
+ ## Answer from a page
+ Sees: the answer of its button in the prompt, after what they had typed. The prompt has the keys, so Enter sends it.
+ Goes to: the prompt
+ ## Open an artifact full screen
+ Sees: the page from its start.
+ Goes to: the web app
+ ## Retry an artifact
+ Sees: the star, then the artifact or the line again.
+ Goes to: stays
```

The title line and its icon are Slack's, for a file in a message. Retry is the button of the Accounts view.

## Architecture

```diff
  Claude Code session
+ ├── src/replies/artifacts.ts     draws the title, box, star, Retry, picture
+ ├── src/replies/page-input.tsx   hears presses, keys, and drags on it
+ └── src/pages.ts                 swaps in each next picture
          │ cmod-claude-code/Pages
  cmod-claude-code serve, one per computer
+ ├── cli/src/pages.ts             a tab for each page, and the picture limits
+ ├── cli/src/browser.ts           has agent-browser start and end its browser
+ └── cli/src/public-only.ts       the proxy that refuses private addresses
          │ cmod/Board
  cmod serve                       the artifact and its versions
```

[page.md](page.md) says when a page runs, how many pictures a session gets, what it costs, what it can reach, and what was tried.

1. One Precedent: terminal-browser.
2. This mod still draws another mod's data, as Lens does.
3. The facts are the version, which cmod stores, what the person did, which the page holds, which rows are on the screen, which Claude Code tells, and whether a person can see the session, which cmod tells. Nothing new is stored.
4. Yes. The program already runs once per computer.
5. Three calls: the next picture, what the person did, and that the page left.

**Decision 9 it adds, "agent-browser runs a page in a reply":** a terminal shows pictures only, and a page has to be live in it. So agent-browser runs one hidden browser for this mod's program, for all terminals, and the program sends each picture as bytes. Rejected: a Google Chrome our own code starts and ends, because agent-browser already does that for every agent. Rejected: Ardia, the person's own browser, which holds their logins and ends when they quit it. Rejected: running terminal-browser itself, whose shared memory pictures Herdr does not read. Rejected: a browser for each session, because Jordan keeps many open.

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
  - A person can see a Board file in the reply that names it.
+ - A person can see an artifact where a reply or a Board post places it.
+ - A person can use a page an artifact holds, and answer Claude from it.
+ - A person can open an artifact full screen in the web app.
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

```diff
+ - Deviation: a page in a reply copies terminal-browser, https://github.com/zenbu-labs/terminal-browser <- a terminal shows pictures only, and Jordan named it.
```

### API

`Module.md`'s Public API, whole:

```diff
  - Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `list` names the session a process carries, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
+ - Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
  - `cmod-claude-code install` registers the program with cmod where no plugin is installed.
  - Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
  - The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which this mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
  - It offers no methods to other mods.
```

### Depends on

- cmod 34.4.0, for artifacts, for whether a person can see the session, and `open` for the icon, which shows once the web app opens artifacts.
- agent-browser. Without it the line says so, with Retry.

## Related work

- cmod's `docs/designs/artifacts/design.md` and `clients.md`, whose terminal half this is.
- `docs/designs/usage-line-pace/design.md`: the usage line slows down in a session nobody touches. A page does not, because a person reads without touching.

## Overlaps

`cmod artifacts preview` and cmod-herdr-ui each start a Chrome of their own for one picture, as cmod's design says.

## Plan

1. The program runs pages, with their tests.
2. A reply draws a Markdown artifact, the star, and Retry.
3. A reply draws a page. One release ships all three.

## Verification

- `bun test cli/tests/pages.test.ts`, with a real browser: a press works, a filter stays, a killed browser comes back, no private address is reached, the picture limits hold.
- `bun test tests/artifacts.test.ts`: a reply draws, redraws, and retries. A page keeps changing in a session nobody touches, and stops in one nobody can see.
- `bun run speed`: a reply without an artifact is as fast as today.

## Done when

- In a real Claude Code session a reply draws a Markdown artifact and a page, and `cmod artifacts publish --to <id>` changes both in place.
- A press, a letter, and a drag work. A button fills the prompt, and Enter then sends it.
- After five minutes without a touch, the page still changes once a second.
- The slowest 5% of keys take as long as without a page.
- `cmod check`, `bun run test`, and `bun run speed` pass.

## Revisions

- 3: agent-browser runs the pages, as Jordan decided. Revision 2 had this mod's own code start and end the installed Google Chrome.
- 2: a page runs for as long as a person can see it, and only its text fields take keys. The first design stopped a page 30 seconds after the last press, and did not say when the prompt gets the keys back.
- 1: the first design under the approved artifacts. It replaces the plan that drew a page as its title only, which Jordan's words of 12-23 ended.
