# The screens of Claude Code, drawn by cmod-claude-code

Board thread th_xyvrjmudqg4r.

## Problem

The cmod plugin draws the Sidebar, Settings, the Log, and History in Jordan's Claude Code sessions, so cmod carries them into every other harness. How often that stops anyone is unknown.

Source, Jordan:

- 12-20, as jarvis quotes him in the thread's first post: "cmod should stop drawing anything in claude code (it should stop knowing about claude code fundamentally - this logic all moves & gets redesigned in cmod-claude-code)".
- th_zgvfr7heozna-dhu: "ALL UI should move there".
- th_tjel3u2ojqvt-2o00pj: "we're deleting ui from cmod; mods can have their own UI if they want". The Proposal he then approved deletes `mod.views`, `mod.pages`, `mod.widgets`, and `cmod/UI`.

So this mod draws each screen itself, from the `cmod` command and from each mod's own data, and nothing through `cmod/UI`.

## cmod-claude-code

### Capabilities

The 20 lines `Capabilities.md` holds today do not change.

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

Lens and k9s, unchanged: each mod serves its data and actions, and this mod draws them for one app.

### API changes

None. This mod offers no methods to other mods.

### Depends on

```diff
  - cmod, as today
+   and the `cmod` commands `list`, `enable`, `disable`, `remove`, `options`, `hotkeys`, and `log`, and the parts th_bixyydq2p6ii adds
- - totalrecall and oneclaude, each only while it provides its interface
+ - totalrecall, oneclaude, rulebook, and anyhost, each only while it provides its interface
```

## cmod, the cmod plugin

### Capabilities

Its first eight lines leave `Capabilities.md`, in the last step of th_tjel3u2ojqvt. The lines above hold them, but for the views of programs and of other people's mods, which Jordan ruled out.

### Precedent

VS Code's workbench, until its screens go.

### API changes

cmod decides the form of each, in th_bixyydq2p6ii. It accepted the first five:

1. a mod's open setup steps, and a way to finish them
2. the four preferences, read and set
3. the address each mod's web app opens at, or the reason it has none
4. every mod's hotkeys as data, and whether an organization locks an option
5. which linked mods changed after a session loaded them
6. what the cmod plugin tells a person: each toast's text, its folder or action, and when it is over
7. what the person arranged, read once at the switch: the widget places, and each session's open tabs
8. a person who updates cmod alone keeps the screens

The plugin still writes each failure to the Log.

### Depends on

Unchanged.

## rulebook, anyhost, and oneclaude

### Capabilities

None is lost. rulebook adds one: any app reads the results of a run.

### Precedent

Unchanged.

### API changes

rulebook serves its results. The other two change nothing.

### Depends on

Each names cmod-claude-code in its Claude Code manifest, as th_tjel3u2ojqvt plans.

## Overlaps

Two plugins can draw each screen until the switch, and the one that draws it today owns it until then.

## UX changes

None in the screens Jordan has. They keep their rows, labels, hotkeys, and commands: `meta+0`, `meta+m`, `meta+h`, `/mods`, `/history`, `/accounts`, `/machines`, and `/rulebook`.

## Architecture

1. **One Precedent?** Yes, Lens.
2. **Does it still hold once this ships?** Yes.
3. **What does the work need from first principles?** The mods and their state, the Log, and each mod's data, which their owners store once. This mod stores what is open, where each widget sits, and a copy of the last answers to draw first.
4. **Does today's Architecture support that?** Yes, with the eight parts above.

**Every screen, and who draws it after:**

| Screen in Claude Code | Drawn today by | After |
| --- | --- | --- |
| Sidebar, Dashboard, Settings, Log, History, `Plugins changed` toast | cmod | this mod |
| Toasts: a linked mod does not build, a mod is off until cmod is updated, a mod is uninstalled, an uninstall failed | cmod | this mod |
| The place of each widget, and of Claude Code's own hint and mode labels | cmod | this mod |
| Pool line, Accounts | this mod, or oneclaude without it | this mod. oneclaude drops its copy in th_7x3btd4vsg76 |
| Roles, and the role, agent, recall, and context widgets | this mod | this mod |
| Results of `/rulebook` | rulebook | this mod, from the data of th_nsgrcarj4hy5 |
| Machines, `/machines` | anyhost | this mod, from `anyhost/Machines`. anyhost drops its copy in th_53egbzx24sgv |
| Inbox | nobody | gone, removed in th_lhvui7obzzho |
| A view of someone else's mod | cmod | that mod's own, as Jordan ruled |

**Drawing.** A tab, a press, and a redraw run inside the session, in this mod. None of them goes through `cmod serve`, so a `cmod serve` that is busy delays no drawing. Only an act outside the session waits for its answer, as turning a mod off does today. The elements and the widget rows this mod draws with move from cmod's library into `@cmodjs/claude-code` before cmod deletes them.

**Saved copies.** `cmod list --json` takes 1.1 to 1.6 s here, and it answers for one folder. So this mod keeps one copy per folder, and a session reads only the copy of its own folder. Settings draws it at once and runs the command behind it. In a folder with no copy yet, Settings draws the mods' names, which are the same in every folder, and leaves each state blank until the command answers. The Log is one copy, for the whole computer. No session start runs a command.

**The list.** Settings keeps the rows with a `dataFolder`, which only mods have, and one row per name: the copy linked for the session's folder, else the one that is on, else the newest.

**The switch.** This mod's screens stay off in a session while `cmod/UI.views` lists `cmod/settings`. cmod's release without its screens turns them on. Without an answer from `cmod serve`, the session keeps its last one. At the switch each hotkey keeps its keys, each widget its place, and each running session its open tabs.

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
| 8. The switch: cmod's release without its screens | part 7, and a release of each of our mods that names cmod-claude-code |

**Jordan's review.** He uses the screens himself, in a real session he opens in Herdr. It runs in a home folder of its own that is kept, with `cmod try --home`, a cmod build without its screens, this mod's branch, and oneclaude, rulebook, anyhost, and totalrecall. The hotkeys are bound in that home, so his other sessions keep cmod's screens and keys. I open and use that session first.

## Verification

Each check runs before a release, in a home of its own.

- `bun test ./tests/screens.test.ts`: each screen and toast draws from a fake `cmod` command and fake data, and each press runs the command it names. A session start runs none. Two folders with different answers each draw their own.
- One screenshot of each screen beside cmod's own at the same width: rows, labels, and order are equal.
- 20 times each, here and on cmod's own screens: open Settings to its first row, switch a tab, press a button in Accounts, and redraw the Dashboard. The slowest here is no longer than cmod's slowest.
- The same tab, press, and redraw while `cmod serve` is paused: each still draws.
- A linked mod that does not build, one that needs a newer cmod, and one that is removed: each shows its toast, and each goes when it is over.
- A session with two tabs open and a widget moved, taken over the switch: both tabs, the place, and the hotkeys are as before.
- A home with today's cmod and one of our mods, once with `cmod update` and once with `cmod update cmod`: the Sidebar, Settings, the Log, and History open after each.
- `scripts/idle-cost.py`: this mod adds at most 0.3% of a core to an idle session.

## Done when

- each Capability with a `+` works in the review session, with a screenshot
- Jordan has used the screens there and approved them
- in that session `rg "panes.add|views.add|mod.toast" src` in cmod finds nothing, and each screen and toast in the table still shows

## Revisions

1. to 3. The screens read the `cmod` command and `cmod/UI` in place of `cmod/Mods` and `cmod/Log`.
4. Nothing is drawn through `cmod/UI`, which Jordan ordered deleted. Every screen and toast has an owner.
