# cmod's screens in Claude Code, drawn by cmod-claude-code

Board thread th_xyvrjmudqg4r.

## Problem

Jordan opens the Sidebar, Settings, the Log, and History in his Claude Code sessions. The cmod plugin draws them, so cmod can not run beside another harness without carrying Claude Code screens, and each change to a Claude Code screen is a cmod release. Nothing records how often he opens each one.

Source, Jordan, 12-20, as jarvis quotes him in the thread's first post: "cmod should stop drawing anything in claude code (it should stop knowing about claude code fundamentally - this logic all moves & gets redesigned in cmod-claude-code)".

This design does it for the cmod plugin's own screens. th_tjel3u2ojqvt does it for the rest of cmod, with the widget rows by the prompt, which cmod's core draws.

The earlier design of this thread read two interfaces, `cmod/Mods` and `cmod/Log`. cmod never built them. The browser app and Herdr read the same data from the `cmod` command, and so will this mod.

## cmod-claude-code

### Capabilities

The 20 lines `Capabilities.md` holds today do not change.

```diff
+ - A person shows and hides the Sidebar, which holds the Dashboard, every mod's views and pages, and the views a program draws for this computer (`src/screens/sidebar.ts`).
+ - A person opens Settings, turns a mod on or off, removes it, finishes its setup, and changes its options and hotkeys and the computer's four preferences (`src/screens/settings.ts`).
+ - A person moves, hides, and shows each mod's widgets in Settings (`src/screens/settings.ts`).
+ - A person reads the Log of every mod's failures, and copies one, reports it, or asks Claude to report it (`src/screens/log.ts`).
+ - A person sees the session as a map of each prompt and what Claude did for it, and scrolls the conversation to a row by pressing it (`src/screens/history.ts`).
+ - A person reloads a session from one `Plugins changed` toast after a plugin changes (`src/screens/reload.ts`).
```

### Precedent

Lens and k9s, as `Precedent.md` records: cmod serves the data and the actions, and this mod draws them for one app.

```diff
+ - Deviation: the Sidebar places every mod's widgets, views, and pages as VS Code's workbench does <- cmod's plugin follows VS Code's workbench, and each app that draws `cmod/UI` is one more workbench.
```

### API changes

None. This mod offers no methods to other mods.

### Depends on

```diff
  - cmod, as today
+   and each session's widgets, views, and pages through `cmod/UI`, a program's views through `cmod/ComputerViews`, changes to the mods through `cmod/Store`, and the `cmod` commands `list`, `enable`, `disable`, `remove`, `options`, `hotkeys`, and `log`
```

## cmod, the cmod plugin

### Capabilities

These eight lines leave the plugin's `Capabilities.md`, and the other 2 stay. cmod-claude-code's six lines hold all eight.

```diff
- - A person can show or hide the Sidebar, which holds the Dashboard, every mod's views, and the pages mods open
- - A person can open and press the computer views a service program draws, as tabs of the Sidebar under This computer
- - A person can open Settings, where they turn a mod off or on, remove it, and finish its setup
- - A person can read the Log of every mod's failures, and copy one, report it, or ask Claude to report it
- - A person can choose to see toasts for errors from installed mods
- - A person can see the session as a map of each prompt and what Claude did for it, and press a row to scroll there
- - A person can place every mod's widgets by the prompt, while Claude works, after each turn, or on the Dashboard, and move each one in Settings
- - A person can reload a session from one `Plugins changed` toast after a plugin is updated, turned on, or turned off, and no session reloads by itself
```

### Precedent

VS Code's workbench, unchanged. The plugin still knows each mod's widgets, views, and pages.

### API changes

These are the needs, and cmod's orchestrator decides the form of each. A person has each one on cmod's screens today, and no command or interface gives it to another app.

| Need | What a person loses without it | What exists today |
| --- | --- | --- |
| Where each widget sits, its order, its title, and whether it is hidden, and a way to move, hide, and show it | the Dashboard's layout, and moving widgets | `cmod/UI.widgets` gives the areas a widget can draw in, not where it is |
| Each view's place, beside the session or in Settings | a mod's own section in Settings | `cmod/UI.views` leaves out the views in Settings |
| What a mod's request to open, scroll, or focus carries: the params, the target, and the mod and section of Settings it names | Accounts scrolls to one account, and a mod opens its own Settings page | `Open` carries only a mod and an id, and Settings always opens as `cmod/settings` |
| To be a session's host for as long as this mod is connected | nothing on screen, but each session would renew its place at least every 16 s | `cmod/UI.show` lapses after 16 s |
| Whether another app hosts the session | Herdr shows a view beside the terminal, and Claude Code's Sidebar opens too | only the cmod plugin knows |
| Which setup steps of a mod are open, and a way to finish them | Finish setup | the plugin asks each mod over `cmod.call` |
| Reading and setting the four preferences | errors from installed mods, web apps from other devices, agents on the tailnet, and rounded bars | only cmod's Settings writes them |
| The address each mod's web app opens at from another device, or the reason it has none | that line in Settings | a file in cmod's store |
| Every mod's hotkeys as data, and whether an organization locks an option | the hotkey and option rows | `cmod hotkeys list` prints text, and `cmod options get` leaves the lock out |
| Which linked mods changed after a session loaded them | the toast for a linked mod | the plugin's memory of each mod's start |

These parts of the plugin draw nothing and stay in it: writing each mod's failure to the Log, and answering whether that mod shows a toast for it. The mod that failed draws its own toast, so failures and toasts keep working when the screens leave.

### Depends on

Unchanged.

## Overlaps

Both plugins can draw each screen until cmod's release without them, and cmod owns it until then. This mod adds its screens only in a session whose `cmod/UI.views` lists no `cmod/settings`, so a person never sees two.

## UX changes

None. The screens keep their rows, labels, hotkeys, and commands: `meta+0`, `meta+m`, `meta+h`, `/mods`, and `/history`.

## Architecture

1. **One Precedent?** Yes. cmod serves, and this mod draws, as Lens does. 
2. **Does each Precedent still hold once this ships?** Yes. Claude Code becomes one more app that places a mod's parts, beside Herdr and the browser app.
3. **What does the work need from first principles?** The mods and their state, the Log, the options, the hotkeys, the preferences, and each session's parts and their layout. cmod stores each one once. This mod stores what is open, and a copy of the last answers to draw first.
4. **Does today's Architecture support that?** For the mods, the Log, History, and drawing a view, yes. For the ten needs above, no, so cmod adds them first and this mod copies none of cmod's files.

**The host.** In each session this mod is the `cmod/UI` host, as Herdr's dock is. A mod that opens its view tells `Open`, and the Sidebar shows it.

**Speed.** Settings today opens from memory, because the cmod plugin reads its files at each session's start. `cmod list --json` takes 1.1 to 1.6 s here, so Settings can not wait for it. This mod will keep the last list, hotkeys, and Log in its saved values, draw them at once, and run the commands only when Settings opens or `cmod/Store` tells a change while it is open. No session start runs one.

**The list.** `cmod list --json` prints 73 rows on this Mac, for every plugin and every copy. Settings will keep the rows with a `dataFolder`, which only mods have, and one row per name: the copy linked for the session's folder, else the one that is on, else the newest.

**The switch.** This mod's release goes first and shows nothing new. cmod's release without its screens turns them on. At the switch each of the three hotkeys keeps the keys the person has bound.

**Parts.** Each is a thread of its own with the line `Part of:`, in this order:

| Part | Waits on |
| --- | --- |
| 1. History | nothing |
| 2. Settings and the Log | the needs on setup, widgets, preferences, web apps, hotkeys, options, and views in Settings |
| 3. Sidebar and Dashboard | the needs on hosting, requests, and widgets |
| 4. The `Plugins changed` toast | the need on linked mods |
| 5. The switch: cmod's release without its screens | parts 1 to 4, and Jordan's review of them |

The plugin manager, and the plugin a mod names as its dependency, are th_tjel3u2ojqvt's.

## Verification

Each check runs before a release, in a hidden test session that loads this mod from its branch and cmod from a build without its screens.

- `bun test ./tests/screens.test.ts`: History, Settings, the Log, and the Sidebar draw from a fake `cmod` command and a fake `cmod/UI`, and each press runs the command it names.
- The same test: a session start runs no `cmod` command, and no screen is added while `cmod/UI.views` lists `cmod/settings`.
- One screenshot of each screen in the test session beside one of cmod's own at the same width: the rows, labels, and order are equal.
- Settings, opened 20 times in the test session, and as often on cmod's own: the slowest time to its first row is no longer than cmod's.
- `scripts/idle-cost.py`: this mod still adds at most 0.3% of a core to an idle session.

## Done when

- each Capability with a `+` above works in the test session, with a screenshot
- Jordan has reviewed the screens
- `rg -n "panes.add|views.add" src` in cmod finds nothing, and each screen still opens in that session with its hotkey and command

## Revisions

1. The screens read the `cmod` command and `cmod/UI` in place of `cmod/Mods` and `cmod/Log`.
