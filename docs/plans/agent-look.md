# An agent defined in .agents keeps its color and icon

Board thread th_lernwue7urfi.

## Problem

A person tells agents apart in Claude Code by a badge in the agent's color with its icon. `agentLook` in `src/replies/agents.ts` searches files for both, and only under `.claude/agents` in the project and in the Claude configuration folder, and in a plugin. cmod 32.0.0 also reads agents from `.agents/agents`. Every orchestrator is moving there (#th_j2ozjhsbvu6y), and each one that moves loses its color and icon.

The cause is a second reader. cmod's agent list already holds every agent, wherever it is defined, with its color and icon. This mod searches the files again beside it.

Source: dotfiles in #th_qmyrr5icsnej, for Jordan's "color AND icon everywhere".

## cmod-claude-code

### Capabilities

No line changes. "A person sees the agent the session runs as below the prompt" is lost for a moved agent's color and icon, and comes back:

- A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
- A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
- A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
- A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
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

### Precedent

Lens and k9s, as `Module.md` records: a client draws what the Kubernetes API answers, and never reads a cluster's files. Here the API is cmod's `cmod/Agents`, which this mod's own roles line and Roles view already read.

### API changes

None.

### Depends on

cmod's `agents.get(name, project)`, in place of the files.

## Overlaps

An agent's color and icon were read by both cmod and this mod. cmod owns them now.

## UX changes

```diff
  A session or a sender whose agent is defined in .agents/agents:
-   a gray badge with no icon
+   a badge in the agent's color with its icon, as an agent in .claude/agents has
  An agent whose color is not one of Claude Code's eight, such as debugger's magenta:
-   a gray badge
+   a badge in that color
```

## Architecture

1. `agentLook` in `src/replies/agents.ts` asks `agents.get(name, project)` and takes `color` and `settings.icon`. The session's own `/color` still wins, and `general-purpose` still draws with none.
2. Deleted there: `scalarOf`, `markdownFiles`, `definitionOf`, `agentFolders`, and the front matter patterns.
3. The session's own badge is read at its start, at each prompt, and when cmod says an agent changed (`agents.onChange`), as the roles line beside it is. It uses `reader` of `src/follow.ts`, which asks again after 1, 2, 4, 8, and then every 16 s while cmod does not answer.

`agentWidget` is the one writer of `mod.state.memory.agent`, which holds the last look cmod answered:

| What happens | The look held | On screen |
| --- | --- | --- |
| The session starts, no answer yet | none | the agent's name in gray |
| cmod answers | color and icon | the badge in both |
| cmod is down or passes its deadline | the last one | the last badge, or the gray name at a start, until a repeated ask is answered |
| `agents.onChange` | the new answer | the new badge |
| cmod restarts and a change is never told | the last one, then the new answer at the next prompt | the old badge until the next prompt |
| /reload, or a resume | none, then the answer | gray, then the badge |

The prompt is what makes up for a watch that broke, as a Kubernetes client lists again after one.

A message's sender keeps the states `src/replies/messages.ts` has today: loading, known, and unknown, which it reads again after its retry time. Only where the look comes from changes.

Checked on this Mac with `cmod roles --cwd <this project> --json`: `cto` answers orange and crown from `.agents`, and `cmod-claude-code-orchestrator` answers cyan from `.claude/agents`.

## Verification

`bun test tests/replies.test.ts`: an agent in `.agents/agents`, as one file and as a folder, draws its color and icon. One that another mod registers, as this mod's program does for `.claude/agents` and plugins, keeps its own. A magenta agent draws magenta. With cmod failing once, the name draws gray and then in its color. A change cmod never told draws at the next prompt.

## Done when

On the release, a hidden session of an agent defined only in `<project>/.agents/agents/<agent>.md`, with `color:` and `icon:`, shows both below its prompt, and so does the same agent as a folder.
