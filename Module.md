# cmod-claude-code

cmod-claude-code draws everything our mods show inside Claude Code, and holds the Claude Code harness adapter. It is a client of each functional mod's interface, and it draws nothing for a mod it does not know.

It copies Lens and k9s, clients of the Kubernetes API: each mod serves its data and actions through a cmod interface, and this mod draws them for one app. The harness adapter copies Docker's runtimes: `cmod serve` is `dockerd`, and this mod's program is the `runc` for Claude Code.

## Public API

- Its program, `cmod-claude-code serve`, provides `cmod/Harness` for claude-code. Its `sessions`, `changes`, and `messages` answer what each session holds, its `state` answers the conversation's state at the end of a session's file, its `update` writes a session's title, model, effort, agent, and metadata record into its file, its `delete` removes a session's files, its `list` names the session a process carries, its `question` reads the question a terminal shows, with its choices and their keys, its `launch` and `list` take the profile a session runs on, as `cmod/Agents` `List` does, and its `capabilities` name the variable that holds a session's id. Its `plugins`, `changePlugin`, `configurePlugin`, `link`, `unlink`, `validate`, `test`, `types`, `pluginFiles`, `releaseFiles`, `changeSettings`, `hotkeys`, `bindKeys`, `linkRules`, and `configRoot` install, link, configure, and release Claude Code's plugins for cmod.
- Its program provides `cmod-claude-code/Pages`, for this mod's own sessions: `next(page, after)` answers the next picture of a page once it changed, with the place of each text field in it, `use(page, events)` plays what the person did, and `leave(page)` says it is off the screen.
- Its program provides `cmod-claude-code/Pictures`, for this mod's own sessions: `png(picture)` answers a picture as a PNG the terminal draws, and `title({ runs, level, columns, cell })` answers a title as one, with the columns and rows it takes, or null when its font lacks a letter.
- Its program provides `cmod-claude-code/DefaultModel`, for this mod's own sessions: `hold({ root })` keeps the default model of a configuration folder and answers an id, one session at a time, and `release(id)` puts that default back.
- `cmod-claude-code install` registers the program with cmod where no plugin is installed.
- Its mod in each session provides `cmod/HarnessSession`: `abort`, `compact`, `reload`, and `callTool` for that session.
- The `@cmodjs/claude-code` npm package, built from `claude-code/`: `registerMod`, `registerCmodPlugin`, `serveCmodPlugin`, `registerPermissionCheck`, and `registeredMod`, which every mod registers with Claude Code through, and the Claude Code test kit in `testing/`.
- It offers no methods to other mods.

## Depends on

- cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, each session's `roles`, the Board's `references`, `describe`, and `open`, and the artifacts with the answers a person gives in them.
- Whichever mod provides `cmod/Opener` for a thread, a channel, or a project, as cmod-web-ui does, to open a reference a person presses.
- agent-browser, whose hidden browser draws the pages of artifacts. Without it a page is one line that says so.
- anyhost (`anyhost/KeyValue`), which keeps what a person picked in an agent's options and has not sent on each of their devices. Without it a session keeps its own.
- totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.
