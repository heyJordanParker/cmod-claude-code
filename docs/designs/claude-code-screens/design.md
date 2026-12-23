# The screens of Claude Code, drawn by cmod-claude-code

Board thread th_xyvrjmudqg4r.

## Problem

The cmod plugin draws the Sidebar, Settings, the Log, and History in Jordan's Claude Code sessions, so cmod carries them into every other harness.

Source, Jordan:

- 12-20, quoted in the thread's first post: "cmod should stop drawing anything in claude code (it should stop knowing about claude code fundamentally - this logic all moves & gets redesigned in cmod-claude-code)".
- th_tjel3u2ojqvt-2o00pj: "we're deleting ui from cmod; mods can have their own UI if they want". The Proposal he then approved deletes `cmod/UI`.

## cmod-claude-code

### Capabilities

Today's 20 lines do not change.

```diff
+ - A person shows and hides the Sidebar, which holds the Dashboard, Accounts, Roles, Machines, and the results of rulebook (`src/screens/sidebar.ts`).
+ - A person opens Settings, turns a mod on or off, removes it, finishes its setup, and changes its options and hotkeys and the computer's four preferences (`src/screens/settings.ts`).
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

Its program provides `cmod-claude-code/Screens`, for an app that shows a session beside its own screens, as Herdr does:

- `show(session, client, screens)`: the app opens these screens itself. It lapses after 16 s, as `cmod/UI.show` does.
- `Open { session, screen, mod }`: a key or a command asked for one of them.

### Depends on

```diff
  - cmod, as today
+   and the `cmod` commands `list`, `enable`, `disable`, `remove`, `options`, `hotkeys`, and `log`, and the parts th_bixyydq2p6ii adds
- - totalrecall and oneclaude, each only while it provides its interface
+ - totalrecall, oneclaude, rulebook, and anyhost, each only while it provides its interface
```

## cmod, the cmod plugin

### Capabilities

Its first eight lines leave `Capabilities.md`, in the last step of th_tjel3u2ojqvt. The lines above hold them, but for the views of programs and of other people's mods, as Jordan ruled.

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

The first three name cmod-claude-code in their manifests, as th_tjel3u2ojqvt plans. cmod-herdr-ui calls `cmod-claude-code/Screens` in place of `cmod/UI`, in th_unsg7ku4jhvs.

## Overlaps

Until the switch, the plugin that draws a screen today owns it.

## UX changes

The screens keep their rows, labels, hotkeys, and commands. In Herdr, `/mods` and `meta+m` still open Settings as a Herdr tab. Two things change:

- **In Herdr, `/history`, `meta+h`, `/accounts`, `/roles`, `/machines`, and `/rulebook` open their screen in Claude Code.** Today they open nothing: Herdr takes them all and opens only Settings. Once Herdr has one of them, it opens there.
- **In the first session of a new folder**, Settings opened within about 1.6 s of the start shows each mod's name first and its state after.

## Architecture

1. **One Precedent, and does it still hold once this ships?** Yes, Lens.
2. **What does the work need from first principles?** Each owner's data, stored once by it. This mod stores what is open, where each widget sits, and the last answers.
3. **Does today's Architecture support that?** Yes, with the nine parts above.

| Every screen this moves | Drawn today by | After |
| --- | --- | --- |
| Sidebar, Dashboard, Settings, Log, History, `Plugins changed` toast | cmod | this mod |
| Toasts: a mod does not build, is off until cmod is updated, is uninstalled, or its uninstall failed | cmod | this mod |
| The place of each widget, and of Claude Code's hint and mode labels | cmod | this mod |
| Pool line, Accounts | this mod, or oneclaude without it | this mod, by th_7x3btd4vsg76 |
| Results of `/rulebook` | rulebook | this mod, from the data of th_nsgrcarj4hy5 |
| Machines, `/machines` | anyhost | this mod, from `anyhost/Machines`, by th_53egbzx24sgv |
| A view of someone else's mod | cmod | that mod's own, as Jordan ruled |

**Drawing.** A tab, a press, and a redraw run inside the session, in this mod. None goes through `cmod serve`. Only an act outside the session, such as turning a mod off, waits for its answer. The elements and widget rows move from cmod's library into `@cmodjs/claude-code` before cmod deletes them.

**Where a screen opens.** A session keeps the screens an app holds for it, told by this mod's program. A key or a command for one of those tells `Open`. Any other screen opens in Claude Code, and so does every screen once the app lapses or the program stops.

**Saved copies.** `cmod list --json` takes 1.1 to 1.6 s here and answers for one folder. So this mod keeps one copy per folder, which Settings draws at once while the command runs. The first session in a folder with no copy runs it in the background, and no start waits for it. The Log is one copy for the computer.

**The list.** Settings keeps the rows with a `dataFolder`, and one row per name: the copy linked for the session's folder, else the one that is on, else the newest.

**The switch.** This mod asks the cmod plugin inside its own session, once per load, whether cmod draws the screens. A cmod from before the switch does not know the question, which means it draws them. A key pressed before the answer waits for it. At the switch each hotkey keeps its keys, each widget its place, and each running session its open tabs.

**Parts**, each a thread of its own with the line `Part of:`

| Part | Waits on |
| --- | --- |
| 1. History | nothing |
| 2. Settings with the mods and options, and the Log | nothing |
| 3. The rest of Settings, and the toasts | th_bixyydq2p6ii |
| 4. rulebook's results | th_nsgrcarj4hy5 |
| 5. Machines | nothing |
| 6. Sidebar, Dashboard, and placing widgets | parts 1 to 5 |
| 7. Jordan's review | part 6 |
| 8. The switch: cmod's release without its screens | part 7, a release of each of our mods that names cmod-claude-code, and Herdr's calls in th_unsg7ku4jhvs |

**Jordan's review.** He uses the screens in one session I start in his own home, with his mods, machines, accounts, and Log. `--plugin-dir` loads a cmod build without screens and the branches of our mods in that session alone. That build keeps cmod's three key commands, and this mod hears them, so his keys work there. What he turns off or removes there is real. I use that session first.

## Verification

Each check runs before a release, in a home of its own. The speed check runs in the review session.

- `bun test ./tests/screens.test.ts`: each screen and toast draws from fakes, and each press runs its command. A start runs one only in a folder with no copy. Two folders each draw their own answer.
- One screenshot of each screen beside cmod's own at the same width: both are equal.
- 40 times each, in turns with cmod's own screens: open Settings to every mod's state, switch a tab, press a button in Accounts, and redraw the Dashboard. The median difference is at most 16 ms, one frame. cmod's screens against themselves pass the same check first.
- In a test Herdr: each key and command opens its screen once, in Herdr when Herdr holds it, else in Claude Code. With this mod's program stopped, each opens in Claude Code.
- With `cmod serve` paused, on cmod from before the switch and from after it: a new session has one Sidebar, Settings, Log, and History, and each tab, press, and redraw draws.
- Each toast of the table shows, and goes when it is over.
- A session with two tabs open and a widget moved keeps both, and its hotkeys, over the switch.
- A home with today's cmod and one of our mods: the four screens open after `cmod update`, and after `cmod update cmod`.
- `scripts/idle-cost.py`: at most 0.3% of a core at idle.

## Done when

- each Capability with a `+` works in the review session, with a screenshot
- Jordan has used the screens there and approved them
- `rg "panes.add|views.add|mod.toast" src` finds nothing in the cmod build of that session

## Revisions

1. to 4. Nothing is drawn through `cmod/UI`, and every screen and toast has an owner.
5. Herdr keeps Settings, the switch asks inside the session, and the review runs on Jordan's own data.
