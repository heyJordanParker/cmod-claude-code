# Changelog

What changed in each version of cmod-claude-code, for the people who use it. cmod publish releases the section for the version, and Settings shows it.

## [0.9.3]

### Added

- Underlined words in a reply, written `<u>words</u>`, draw underlined, with no tag around them.

### Fixed

- An artifact's page stays open while you read it, also when your shell gives agent-browser an idle limit.

## [0.9.2]

### Fixed

- A drag in a page follows your hand sooner, because its moves no longer wait for each other.

## [0.9.1]

### Fixed

- A session opens, forks, and deletes at once while cmod asks for thousands of others. It could wait over 20 seconds.

## [0.9.0]

### Changed

- Titles in a reply have three sizes, with no lines around them and more space above than below. A press on the gray icon beside a title copies its words. A terminal that draws no pictures shows them as bold text.

### Fixed

- A session you reload has its new plugins and Skills before it reads the next message. A message could start a turn halfway through the reload, on the old plugins.

## [0.8.8]

### Added

- You can split your usage by worktree on the accounts page, with rows such as `dent/design`.

## [0.8.7]

### Changed

- The usage line says two paces: how far your week is over or under an even pace, in the color of its bar, and how fast you spend now. The accounts page says both too.

## [0.8.6]

### Fixed

- The browser that draws pages in replies no longer crashes about a minute after a page closes. macOS showed you a crash window each time, and the other pages on your screen started over.
- A session opens at once also while cmod reads a thousand others. It waited up to 18 seconds behind them.
- A page in a reply leaves nothing in your Mac's temporary folder once its browser closes. Each start of the browser left a folder there.
- Your Mac works less while sessions run: cmod no longer asks Claude Code for the mods of every folder each time Claude Code looks for updates.

## [0.8.5]

### Fixed

- What a mod asks a model, such as a summary, is told apart from the work of your task again, so cmod counts it in no cost, and it keeps every other event of your sessions. This version needs cmod 37.0.0.

## [0.8.4]

### Fixed

- cmod's list of your mods is current again after you install, update, or link one while sessions run in many folders.

## [0.8.3]

### Fixed

- A session with files in two project folders reads as the one Claude Code writes to, and no longer as its old conversation.

## [0.8.2]

### Fixed

- cmod keeps the events of your sessions again. With 0.8.1, cmod deleted them when a mod asked a model something, and stood still for minutes. What a mod asks counts as other work again, as in 0.8.0.

## [0.8.1]

### Fixed

- What a mod asks a model, such as a summary, is told apart from the work of your task, so cmod counts it in no cost. This version needs cmod 36.3.0.

## [0.8.0]

### Added

- An agent can show you options, and you pick from them in its reply or its post. Press them and use the keys: open an option for its details, comment on it, and pick. Submit sends your picks straight to the agent, and your prompt stays as it was. This version needs cmod 36.1.0.
- What you pick and write stays until you send it, also after a restart, and on your other devices with anyhost.
- The options keep your answer, so you can look back at it, or answer again from it.

### Changed

- A button of a page in a reply sends its answer to the agent at once. It no longer fills your prompt.

### Fixed

- A session opens at once while cmod lists all your sessions, and right after cmod starts. Each read waited for the list, and for a check of every kept session that ran for minutes on a busy computer.

## [0.7.5]

### Fixed

- A session you leave open no longer slows down each time this mod updates. Each update left the mod's old listeners behind, and they went on answering every event. This version needs cmod 36.0.0.

## [0.7.4]

### Fixed

- A session that Claude Code asks for permission no longer shows as waiting for you when your settings turn permissions off, because that question is answered without you.
- A session forked from a long conversation starts in about a second. The fork read the whole conversation again for every message it could not find at once, 41 times over for one of 230 MB.

## [0.7.3]

### Fixed

- A shell command that doesn't hold the word `claude` no longer needs an answer from this mod before it runs. It takes effect with the cmod version that asks a mod only about the calls it listens for.

## [0.7.2]

### Changed

- cmod reads the sessions of the last days first when it reads all of them again, so you find those first.

### Fixed

- cmod's first read of a session that is running no longer starts over when two of its programs read it at once.

## [0.7.1]

### Changed

- It needs cmod 35.3.1 or newer.

### Fixed

- A session you open again draws its conversation fewer times while it starts, so it answers sooner.
- `cmod update <mod>` no longer fails when another update of that mod runs at the same moment, for a mod held at a release.

## [0.7.0]

### Added

- A session that a safety flag moved to another model goes back to its own model once the turn ends, with the same effort. Each new flag makes it wait longer: 2 turns, 4, 8, and at most 16. A model you pick yourself stays, and so does your default for new sessions.
- cmod can read the question a session waits at, with each choice, off its terminal. Its next version shows it on the Board.

### Changed

- The text of a reply holds no icon. One an agent wrote is left out, and a status and a callout show their words alone.

## [0.6.1]

### Fixed

- A session cmod starts no longer stops at "Allow external CLAUDE.md file imports?" before its first turn. An answer of No you gave stands.

## [0.6.0]

### Added

- cmod can read a session's parent, metadata, goal, state, and the full price of each reply through this mod. Its next major version needs that.

### Fixed

- Plugin commands work on after Claude Code updates itself. They failed with "is not on PATH" until `cmod serve` restarted.
- A page comes back within seconds after its browser dies. With several pages open it took up to 20 seconds.
- A busy Mac no longer leaves a project's agents and Skills out of the lists because its reader started late.

## [0.5.0]

### Added

- cmod can change a session's title, model, effort, and agent, and delete a session, through this mod. Its next major version needs that.

## [0.4.1]

### Fixed

- The types written for a mod hold those of every plugin it depends on, and a plugin this computer does not have is named.
- A mod turned back on for a project has its rules from the first prompt after, not the second.

## [0.4.0]

### Added

- A file named in a sentence shows its name there, and the file itself right under that paragraph, in a reply and in your prompts.

## [0.3.2]

### Fixed

- A picture on the Board draws again in Claude Code. Since cmod 33.9.0 only its name showed.

## [0.3.1]

### Fixed

- `/accounts` opens Accounts whichever of oneclaude and cmod-claude-code was installed first, once oneclaude is updated too.

## [0.3.0]

### Added

- A reply shows an artifact where an agent places it. A document is text in a box. A page is live: you press, type, and drag in it, and its button can put your answer in the prompt.

## [0.2.2]

### Fixed

- A tag of you in a reply shows the name you have on the Board, and no longer the word `person`.

## [0.2.1]

### Changed

- The usage line under the prompt reads your usage once a minute in a session you are not using, and draws the percent and its whole bar together. A press, a scroll, a prompt, or a look shows the newest number at once. The session you work in still reads it every 30 seconds.

## [0.2.0]

### Added

- Every agent of a session runs on the Claude Code profile that session runs on, with the login and the plugins you have. A computer without that profile's folder refuses the session and names the folder.

### Removed

- **Breaking:** cmod-claude-code no longer runs on Intel Macs, as cmod 34 no longer does.

## [0.1.61]

### Changed

- The line of your accounts under the prompt is named `Combined usage` in Settings, as in Accounts. It reads `proxy unreachable` when nothing answers.

## [0.1.60]

### Fixed

- A message from the Board reads as a sentence that names its thread, such as `Fix the build is ready for you`, where some showed as raw JSON. A link in it shows its text, and a long title ends at a whole word.

## [0.1.59]

### Fixed

- A restarted session no longer calls its agents unfinished, and no longer tells Claude to start them again. They work on through the restart.

## [0.1.58]

### Fixed

- On a computer without Herdr, a session starts under the id cmod gave it, so an agent can start a copy of itself there.
- A very long prompt that names a thread or a time is shown again. Claude Code left it out of the conversation.
- A prompt that names a thread or a time keeps its blank lines.

## [0.1.57]

### Added

- The mod names Claude Code as its harness, and its program tells cmod what each session holds, so a later cmod reads Claude Code's sessions through this mod.
- `cmod-claude-code install` registers this mod with cmod on a computer without the plugin, such as a mod's publish workflow.
- The program installs, links, configures, and releases Claude Code's plugins for cmod, so a later cmod changes them through this mod.
- The program starts a throwaway session with your login and model settings, so a later `cmod try` starts it through this mod.

### Changed

- A read of an exported session needs no index. The last messages of a session of 61 MB take half a second of processor time, where they took 19 s.
- `@cmodjs/claude-code` builds against `@cmodjs/core` 33.19.0 or newer, whose mods read a part of a file.

### Fixed

- The list of agents and Skills no longer leaves a folder out when the computer is busy.

## [0.1.56]

### Removed

- A reply no longer draws a progress bar.

## [0.1.55]

### Removed

- The text of the Board posts an agent writes no longer draws in its terminal. A run of calls that posts is Claude Code's one line again, and ctrl+o shows the commands.

## [0.1.54]

### Fixed

- Every role's badge is filled in its own color, the shade an agent's badge of that color has. A purple role used to show black text between two white caps.
- In Roles, a role's badge stays on one line beside a long description.

## [0.1.53]

### Fixed

- A session starts lighter. Each start used to read the saved values of every older session, and now it reads only its own. The values of older sessions move to one file for each session, five at each start.

## [0.1.52]

### Fixed

- A prompt that names a thread, an agent, a channel, a project, or a time shows it by its title again after you reopen the conversation. It used to show the plain id.

## [0.1.51]

### Fixed

- Thread titles no longer fill the file every session's values are kept in. Each session kept its own copy, and at 4 MiB Claude Code refuses every new value. Each start deletes 25 of the kept copies.
- Titles and links that arrive together redraw the conversation once, in place of three times for each thread.

## [0.1.50]

### Fixed

- An agent runs a `claude` command that starts no agent, such as `claude --version; ls`. It used to be refused when a `;`, a `|`, or a `)` touched the last word.

## [0.1.49]

### Changed

- A time in a reply, a Board post, or your prompt reads relative to now, such as "5m ago" or "in 2h", as it does in every cmod app. It stays true while it is on screen, up to a minute late. A press shows its clock time, always in 24 hours, and the next press shows the relative time again.
- Accounts writes each time as every cmod app does.

## [0.1.48]

### Fixed

- A thread a reply names shows its whole first line in words. One that started with a person's tag used to show the tag's id, two stars, and half a sentence.

## [0.1.47]

### Fixed

- A conversation keeps every message when two copies of cmod move its summarized part at the same time. One used to cut the file the other had just written, so an agent could wake to an empty conversation.
- A conversation with one damaged archive reads every other part of it. It used to read as empty, and a fork of it was refused.

## [0.1.46]

### Fixed

- A run of calls stays folded to one line when it posts to the Board, with the newest card of each post under it. Since 0.1.29 one post opened every call of its run. ctrl+o still shows every call.

## [0.1.45]

### Changed

- The usage line below the prompt is at most 30 seconds old, and an idle session does a third of the work for it. Accounts stays live.

## [0.1.44]

### Fixed

- Starting, listing, and backing up a session no longer waits on another session's fork, import, or export. A fork read the whole transcript, 963 MB at the largest, and the program answered nothing for up to 78 s. It now reads back from the end and stops at the last compaction, so that fork takes 1.9 s in place of 49.9 s.
- A fork no longer takes gigabytes of memory. It took up to 5.6 GB, and takes about 25 MB.

## [0.1.43]

### Fixed

- A resumed session works from its agent's current file and roles. Claude Code resent the instructions it recorded when the conversation started, so a changed role reached an agent only after a compaction.

## [0.1.42]

### Fixed

- Typing no longer stalls when a title changes on the Board. A session holds the titles of the threads and agents it shows, and no longer downloads every title on the Board.

### Changed

- A thread or an agent a session shows for the first time in a reply draws its id until cmod answers its title. After a resume or a reload its title draws at once.

## [0.1.41]

### Fixed

- An agent defined in `.agents/agents` shows its color and icon below the prompt and on its messages, as one in `.claude/agents` does.
- An agent whose color is outside Claude Code's eight, such as magenta, shows in that color.

## [0.1.40]

### Changed
- The line below the prompt shows every role cmod gives the session, the ones its agent's file lists, one badge each. It showed the Roles plugin's own role.
- /roles shows each role with the tools it denies and asks before, each problem with a role or agent file, and the folders roles live in.

### Removed
- Switching roles: the press on the role, /role, a command for each role, and shift+tab, which is Claude Code's own mode switch again. An agent's roles are fixed in its file.

## [0.1.39]

### Added
- cmod's agent list marks the agent Claude Code starts in a project when you name none, from the `agent` key of its settings, so an app can show it before the session starts.

## [0.1.38]

### Fixed
- /verify and the other five bundled Skills only a person may call keep their mark while a session on an older cmod-claude-code runs.

## [0.1.37]

### Added
- cmod's Skill list says which Skills only a person may call, such as /verify, so an app can leave them out where only an agent reads what you type.

### Changed
- cmod-claude-code needs cmod 33.3.0 or later.

## [0.1.36]

### Added
- cmod's Skill list holds the Skills Claude Code bundles, such as /loop and /verify, the ones of your Claude account, such as /pdf, and each file in a `commands` folder, so the web app's / list shows them.
- Each Skill only Claude may call says so, so an app can leave it out of what you type.
- A subagent's cost counts to the turn that started it.

### Changed
- cmod-claude-code needs cmod 33.1.0 or later.

### Fixed
- A Skill whose description holds a colon lists with its description.

## [0.1.35]

### Fixed
- Sessions start, list, and end while macOS holds a file of one project behind a permission prompt. Before, one such file stopped cmod-claude-code's program, and no session started on that computer until the program restarted.

## [0.1.34]

### Added
- `cmod roles` and every agent list show the agents Claude Code reads, such as one in `~/.claude/agents`, and a project's agents list only in that project.
- Mods can list the hooks and instruction files Claude Code reads, and its Skills for any project.

### Changed
- cmod-claude-code needs cmod 32.0.0 or later.
- A session cmod starts as a Claude Code agent keeps Claude Code's own prompt, with the agent's instructions added to it.

### Fixed
- A stop, a compaction, a reload, and a tool call work in a session while the cmod-claude-code program is stuck or stopped.
- A session list no longer waits on `ps` on a busy Mac.

## [0.1.33]

### Fixed
- Shift+Tab switches to the next role. cmod setup had no combo to bind, because the mod's build did not tell it the hotkey.

## [0.1.32]

### Fixed
- cmod-claude-code's program keeps its line a minute in `~/.cache/cmod/cmod-claude-code/serve.log`, whoever starts it. Before, a program a session started wrote it where nothing kept it.

## [0.1.31]

### Fixed
- `cmod sessions export` leaves a session's built-in subagent transcripts out, and `--all` still takes every file. Its summarized history and tool results stay, so the export still reads whole.

## [0.1.30]

### Fixed
- `cmod sessions export` writes its file again. In 0.1.29 every export failed with "{} is no NativeId".

## [0.1.29]

### Added
- Each Board post a session writes with cmod board post, reply, or edit draws as one card in its chat, in place of the command: the thread's chip, an Open button, and the post drawn as a reply. Earlier writes of the same post fold to one line, and an edit from anywhere redraws the card.
- cmod-claude-code's program writes one line a minute to cmod's log: what it ran, what it read, how much memory it held, and whether cmod serve still lists it.

## [0.1.28]

### Fixed
- A reply's buttons draw as buttons. In 0.1.27 a reply with a button that was still live showed its raw `<button>` tags.

## [0.1.27]

### Added
- A `<button>` in a session's reply draws as a button. Pressing it sends its label to that session as your own prompt, leaves a draft in the prompt box as it is, and waits for the session to be idle. Once the session gets its next prompt, the reply's buttons close and the one you pressed shows a check.

## [0.1.26]

### Added
- Each Claude Code session cmod starts or resumes exports its OpenTelemetry events to cmod serve, so `cmod telemetry query` lists its model requests and what they cost. A session running now exports from its next start or resume.

### Changed
- cmod-claude-code needs cmod 31.0.0 or later.

## [0.1.25]

### Fixed
- A Board file a reply names draws in place again: a markdown file as its styled text under its caption, and a picture as an image. A Board post with several pictures draws each.

## [0.1.24]

### Added
- A prompt you type that names a thread, an agent, a channel, a project, or a time draws each as a chip, as a reply does.

## [0.1.23]

### Fixed
- A shell command that only quotes the word claude, such as a Board post about it, runs again; only a command that starts Claude Code is refused.

## [0.1.22]

### Added
- A time written in the Board's form, #time:2026-12-20T08:00Z, draws as a chip in your zone: 'today 10:00', 'yesterday 21:47', or 'Wed 16 Dec 10:00'.
- Esc on a session stops each subagent its Agent calls started, unless a call ran it in the background.

## [0.1.21]

### Changed
- A reference draws its title on the reply's first frame, even for a thread this session never heard of: the session reads every label the Board holds when it starts, and follows each label that changes.

## [0.1.20]

### Changed
- A reference written in the Board's form, such as #th_u433li6gtpsc, draws as a chip with its title, and a thread id written as th_ is found now too.
- A chip shows on the reply's first frame: a title already seen in a Board post draws at once, and any other reference draws its id in a chip until its title arrives, never as raw text.
- An id in backticks stays code and no longer draws as a chip.

## [0.1.19]

### Added
- Every Agent call starts a cmod subagent of its session, which cmod's plugin did only for a background call and only with its setting on. A call that waited for its answer gets it as a message from its subagent, and Claude reads which subagents its turn still waits on.
- Running claude from Bash, and a Workflow's agent(), are refused, naming the Agent tool.

## [0.1.18]

### Added
- A reply that names a Board thread, written as #<thread id> or in backticks, draws the thread's title as a chip, and pressing it opens the thread in the browser app when cmod-web-ui runs.
- A reply or a Board post's one line that mentions an agent as @[person+<session id>] draws the session's title as a chip.

### Changed
- Needs cmod 27.12.9.

## [0.1.17]

### Added
- /roles, /role [name], and one command per role, such as /review, which Roles 5.0.0 no longer adds. Each switches the session's role through roles/Roles.
- The Switch to the next role hotkey, shift+tab by default.

## [0.1.16]

### Changed
- The role pill and the Roles view read Roles 4.0.0, which serves each session's roles from that session with no program. The Roles view no longer lists hook scripts, which Roles 4.0.0 removes.

## [0.1.15]

### Fixed
- The role pill reads the project's roles only when the roles change, when its own session changes, or while it has none, not each time another session of the project starts or reloads. A reload wave across a project no longer asks for the roles once per pair of sessions.

## [0.1.14]

### Added
- A Board post that reaches a session draws each picture attached to it under its row, as a reply draws a Board file: the image in a terminal that draws pictures, and its name, type, and size below it.

### Fixed
- A Board post that reaches a session wrapped as cmod mail draws as its one-line row, not as its raw JSON.

## [0.1.13]

### Fixed
- The combined usage line keeps its reading, and an open Accounts view stays open, when cmod tells that a device was reached or lost. Before, each such change drew the line as still reading until the next status arrived.
- A new session draws the combined usage line from the last reading at once, as oneclaude's own line did, and updates it when oneclaude answers.

## [0.1.12]

### Fixed
- The recall badge, the role pill, and the combined usage line show when their mod starts providing while cmod-claude-code still looks it up, as 0.1.11 could miss that start.

## [0.1.11]

### Fixed
- The recall badge, the role pill, and the combined usage line show once a lookup of their mod that timed out is asked again, after 1 to 16 s, instead of staying off until a reload.

## [0.1.10]

### Changed
- cmod-claude-code ships the Claude Code binding that mods register with, moved from @cmodjs/core 22.0.0, and runs on @cmodjs/core 22.0.0.
- The program collects its garbage early, so its memory stays near what it uses: 28 to 43 MB over three 30-minute runs, where it reached 1.9 GB before.

### Fixed
- A session keeps at most 16 Board files it drew, and opened details end with the session instead of staying in its saved state.

## [0.1.9]

### Changed
- The context bar is a labeled line gauge: `context`, twelve cells that fill in half cells, and the percent. It turns amber from 60% of the compaction point and red from 85%, so an agent close to compaction shows at a glance.

## [0.1.8]

### Fixed
- Typing stays smooth in a session with long replies. Claude Code draws each reply again on every keystroke, and the reply styling parsed each block's Markdown again every time, which held the session's hooks worker up to 362 ms at a time. A block now parses once, and a plain paragraph or table never parses.
- The context bar fills toward the point where Claude Code compacts the session, read from Claude Code itself. It read 100% on Opus 5.5 sessions with 200,000 tokens left, because it guessed the point from the top-level autoCompactWindow. It now also moves after each tool call, and shows what a compaction left instead of the fill before it.

## [0.1.7]

### Fixed
- A fork's transcript keeps its file when cmod launches or ends the fork. The program rewrote each fork's transcript into a new file although it held nothing summarized, about 420 times a day on this Mac, and each rewrite made tools that follow transcripts, such as Moshi's cost estimates, read every transcript again.

## [0.1.6]

### Added
- A context bar below the prompt shows how full the session's context is, toward its next compaction, as the dotfiles status line's bar did: ten cells and a percent.

## [0.1.5]

### Fixed
- cmod forks a session at a part of a row, an id such as `<uuid>:1` that cmod sessions read lists, through this mod's program. It failed with "holds no message", as cmod's own adapter did before cmod 21.15.5.

## [0.1.4]

### Fixed
- cmod sessions export works through this mod's program. In 0.1.3 the program found no history worker, so an export failed.

## [0.1.3]

### Fixed
- cmod installs this mod's program: the program answers --version, which cmod runs to check a download. 0.1.2 failed to set up.

## [0.1.2]

### Added
- cmod starts, lists, stops, forks, exports, and imports Claude Code sessions through this mod's program while the mod is on, and through its own again once the mod is off. It needs cmod 21.15.1.

### Fixed
- The recall badge draws before the role pill, as the originals draw them.

## [0.1.1]

### Changed
- The plugin is named cmod-claude-code. 0.1.0 shipped as cmod-claudecode-ui.

## [0.1.0]

### Added
- Reply styling: marks, keys, callouts, details, framed and diffed code, Board files, sender badges, and the agent badge, as the cmod plugin draws them.
- The role pill and the Roles view, while roles provides `roles/Roles`.
- The recall badge, while totalrecall provides `totalrecall/Recall`.
- The combined usage line and the Accounts view, while oneclaude provides `oneclaude/Pool`.
