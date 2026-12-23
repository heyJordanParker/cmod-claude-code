# The screens of Claude Code, drawn by cmod-claude-code

Board thread th_xyvrjmudqg4r.

## Problem

The cmod plugin draws the Sidebar, Settings, the Log, and History in Jordan's Claude Code sessions, so cmod carries them into every other harness.

Source, Jordan:

- 12-20, whole in the thread's first post: "cmod should stop drawing anything in claude code".
- th_tjel3u2ojqvt-2o00pj: "we're deleting ui from cmod; mods can have their own UI if they want". The Proposal he approved deletes `cmod/UI`.

## cmod-claude-code

### Capabilities

Today's 20 lines do not change.

```diff
+ - A person shows and hides the Sidebar, which holds the Dashboard, Accounts, Roles, Machines, and the results of rulebook (`src/screens/sidebar.ts`).
+ - A person opens Settings, turns a mod on or off, removes it, finishes its setup, and changes its options, its hotkeys, and four preferences (`src/screens/settings.ts`).
+ - A person places each widget by the prompt, while Claude works, after each turn, or on the Dashboard, and moves, hides, and shows it in Settings (`src/screens/widgets.ts`).
+ - A person reads the Log of every mod's failures, and copies one, reports it, or asks Claude to report it (`src/screens/log.ts`).
+ - A person sees the session as a map of each prompt and what Claude did for it, and scrolls the conversation to a row by pressing it (`src/screens/history.ts`).
+ - A person reloads a session from one `Plugins changed` toast after a plugin changes (`src/screens/notices.ts`).
+ - A person is told when a linked mod does not build, a mod is off, or a mod is uninstalled, and updates cmod from the toast (`src/screens/notices.ts`).
+ - A person runs /rulebook and reads each finding (`src/rulebook/results.tsx`).
+ - A person opens Machines with /machines, and adds or removes a machine (`src/anyhost/machines.tsx`).
```

### Precedent

Lens and k9s, unchanged.

### API changes

Its program provides `cmod-claude-code/Screens`, for an app that shows a session, as Herdr does:

- `show(session, client, screens)`: the app opens these screens itself. It lapses after 16 s, as `cmod/UI.show` does.
- `Open { session, screen, mod }`: a key or command asked for one.

### Depends on

```diff
  - cmod, as today
+   and the `cmod` commands `list`, `enable`, `disable`, `remove`, `options`, `hotkeys`, and `log`, and the parts th_bixyydq2p6ii adds
- - totalrecall and oneclaude, each only while it provides its interface
+ - totalrecall, oneclaude, rulebook, and anyhost, each only while it provides its interface
```

## cmod, the cmod plugin

### Capabilities

Its first eight lines leave, in the last step of th_tjel3u2ojqvt. The lines above hold them, but for the views of programs and of other people's mods, as Jordan ruled.

### Precedent

VS Code's workbench, until its screens go.

### API changes

cmod decides the form of each, in th_bixyydq2p6ii:

1. a mod's open setup steps, and a way to finish them
2. the four preferences, read and set
3. the address each mod's web app opens at, or the reason it has none
4. every mod's hotkeys as data, and whether an organization locks an option
5. which linked mods changed after a session loaded them
6. what the cmod plugin tells a person: each toast's text, its folder or action, and when it is over
7. what the person arranged, read once at the switch: the widget places, and each session's open tabs
8. a person who updates cmod alone keeps the screens
9. once it draws no screens, the cmod plugin says so to a mod in its session, with no `cmod serve`
10. the cmod plugin keeps its three hotkeys at the switch, and does nothing on a press

### Depends on

Unchanged.

## rulebook, anyhost, oneclaude, and cmod-herdr-ui

### Capabilities

None is lost. rulebook adds that any app reads the results of a run.

### Precedent

Unchanged.

### API changes

rulebook serves its results. The others change nothing.

### Depends on

The first three name cmod-claude-code in their manifests, as th_tjel3u2ojqvt plans. cmod-herdr-ui calls `cmod-claude-code/Screens` beside `cmod/UI`, in th_unsg7ku4jhvs, until cmod deletes `cmod/UI`. Only the mod that draws a session's screens tells `Open`.

## Overlaps

Until the switch, today's plugin owns each screen.

## UX changes

The screens keep their rows, labels, hotkeys, and commands, and Settings stays a Herdr tab. Two things change:

- **In Herdr, `/history`, `meta+h`, `/accounts`, `/roles`, `/machines`, and `/rulebook` open their screen in Claude Code.** Today they open nothing. Once Herdr has one of them, it opens there.
- **In the first session of a new folder**, Settings opened within 1.6 s of the start shows each mod's name before its state.

## Architecture

1. **One Precedent, and does it still hold once this ships?** Yes, Lens.
2. **What does the work need from first principles?** Each owner's data, stored once by it. This mod stores only what is open, each widget's place, and the last answers.
3. **Does today's Architecture support that?** Yes, with the ten parts above.

| Every screen this moves | Drawn today by | After |
| --- | --- | --- |
| Sidebar, Dashboard, Settings, Log, History, `Plugins changed` toast | cmod | this mod |
| Toasts: a mod does not build, is off, is uninstalled, or its uninstall failed | cmod | this mod |
| The place of each widget, and of Claude Code's hint and mode labels | cmod | this mod |
| Pool line, Accounts | this mod, or oneclaude without it | this mod, by th_7x3btd4vsg76 |
| Results of `/rulebook` | rulebook | this mod, from the data of th_nsgrcarj4hy5 |
| Machines, `/machines` | anyhost | this mod, from `anyhost/Machines`, by th_53egbzx24sgv |
| A view of someone else's mod | cmod | that mod's own, as Jordan ruled |

**Drawing.** A tab, a press, and a redraw run inside the session, in this mod. None goes through `cmod serve`. Only an act outside the session waits, such as turning a mod off. The elements and widget rows move from cmod's library into `@cmodjs/claude-code` first.

**Where a screen opens.** A session keeps the screens an app holds for it, told by this mod's program. A key or a command for one of those tells `Open`. Any other opens in Claude Code, and so does each once the app lapses or the program stops.

**Saved copies.** `cmod list --json` takes 1.1 to 1.6 s here and answers for one folder. So this mod keeps a copy per folder, which Settings draws while the command runs. A folder with no copy gets one in the background, and no start waits for it. The Log is one copy for the computer.

**The list.** Settings keeps the rows with a `dataFolder`, and one row per name: the one linked for the session's folder, else the one on, else the newest.

**The switch.** This mod asks the cmod plugin in its session, once per load, whether it draws the screens. An older cmod does not know the question, so it draws them. A key pressed before the answer waits for it. Each widget keeps its place, and each running session its open tabs.

**The hotkeys.** One file binds each key to one command for every session, old and new. So the switch leaves `meta+m`, `meta+h`, and `meta+0` on cmod's three commands. A session on the old cmod opens cmod's screen, and in any other this mod hears the command and opens its own. th_tjel3u2ojqvt renames them later, once no running session has the old cmod.

**Parts**, each a thread of its own with the line `Part of:`

| Part | Waits on |
| --- | --- |
| 1. History | nothing |
| 2. Settings with the mods and options, and the Log | nothing |
| 3. The rest of Settings, and the toasts | th_bixyydq2p6ii |
| 4. rulebook's results | th_nsgrcarj4hy5 |
| 5. Machines | nothing |
| 6. Sidebar, Dashboard, and placing widgets | parts 1 to 5 |
| 7. Jordan's review | part 6, a release of this mod whose program provides `Screens`, and Herdr's release that calls it |
| 8. The switch: cmod's release without its screens | part 7, and a release of each of our mods that names cmod-claude-code |

**Jordan's review.** He uses the screens in one session I start in his own home, with his mods, machines, accounts, and Log. `--plugin-dir` loads a cmod build without screens and our mods' branches there alone. His keys and Herdr's Settings tab work there as after the switch. What he turns off there is real. I use it first.

## Verification

Each check runs before a release, in its own home, and the speed check in the review session.

- `bun test ./tests/screens.test.ts`: each screen and toast draws from fakes, and each press runs its command. A start runs one only in a folder with no copy. Two folders each draw their own answer.
- A screenshot of each screen equals cmod's own at the same width.
- 40 times each, in turns with cmod's screens: open Settings to every mod's state, switch a tab, press a button in Accounts, and redraw the Dashboard. The median difference is at most 16 ms, one frame. cmod's screens against themselves pass it first.
- In a test Herdr, on the cmod before and after the switch: each key and command opens its screen once, in Herdr when Herdr holds it, else in Claude Code. With this mod's program stopped, each opens in Claude Code.
- With `cmod serve` paused, on both: a new session has one Sidebar, Settings, Log, and History, and each tab, press, and redraw draws.
- Each toast shows, and goes when it is over.
- Over the switch, a session keeps its two open tabs and a moved widget. Beside it, one not reloaded still opens all three screens by their keys.
- A home with today's cmod and one of our mods: the four screens open after `cmod update`, and after `cmod update cmod`.
- `scripts/idle-cost.py`: at most 0.3% of a core at idle.

## Done when

- each `+` Capability works in the review session, with a screenshot
- Jordan has approved the screens there
- `rg "panes.add|views.add|mod.toast" src` finds nothing in the cmod build of that session

## Revisions

1. to 5. Nothing is drawn through `cmod/UI`, each screen has an owner, and the switch asks inside the session.
6. The keys work in sessions not reloaded, and Herdr tells both mods until cmod deletes `cmod/UI`.
