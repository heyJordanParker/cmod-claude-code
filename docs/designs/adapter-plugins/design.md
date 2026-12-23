# cmod manages Claude Code's plugins through this mod

Board thread th_7v77cxfy3wjg. It is the second half of step 2 of cmod's Plan "cmod names no harness", which Jarvis accepted at revision 4. The reads of sessions were the first half, th_p5liujbfhjvj.

## Problem

> cmod should NOT depend on its adapters. that's what harness & client agnostic means
> <cite>Jordan, #th_npsrr3lhgkjs-30vs</cite>

> also cmod should not know or care about claude code. that should be live right now OR needs fixing if it does
> <cite>Jordan, 12-23, #th_lluv4auzgwdi-49iopj</cite>

cmod runs `claude plugin` and writes Claude Code's settings, hotkeys, and rules itself, in 19 commands. Everyone who installs, links, or configures a mod goes through that code. cmod can delete it only once this mod answers for it, and until then cmod can not manage a mod in another harness.

`cmod/Harness` has typed the 14 plugin methods since 33.5.0. This mod's program answers none of them.

## cmod-claude-code

### Capabilities

No line changes. A person installs, links, and configures a mod with the same commands as today.

### Precedent

`Precedent.md` copies Docker's runtimes for the adapter. This adds what runc has no part in:

```diff
+ - Deviation: the adapter also installs, links, and configures plugins, which runc does not <- Claude Code keeps its own plugins, and only its adapter may know how.
```

### API changes

`cmod/Harness`, as this program provides it once this ships:

```diff
  capabilities, launch, fork, end, translate, list
  sessions, changes, messages, exportSession, importSession, readExports
+ plugins, changePlugin, configurePlugin, link, unlink
+ validate, test, types, pluginFiles
+ changeSettings, hotkeys, bindKeys, linkRules, configRoot
```

The types are cmod's, unchanged. `Module.md` gains one line that names these.

### Depends on

- cmod, as today. The files below sit in its store, which this mod already reads and locks.
- The `claude` command, as today.

## Overlaps

Claude Code's plugins, settings, hotkeys, and rules are written by both cmod and this mod until step 3 of the Plan. This mod owns them, and cmod deletes its code in step 3.

The rest of `cmod install`, `cmod setup`, and `cmod teardown` stays cmod's: the install record, the install step, the program, secrets, data, and which combo a hotkey keeps when a mod is updated.

## UX changes

None.

## Architecture

### The five questions

1. **One Precedent?** Yes, Docker's runtimes, with the deviation above.
2. **Does it still hold?** Yes. cmod asks, and only the adapter touches Claude Code.
3. **Which facts, each stored once?** What each mod changed, so it can be put back. Everything else is read from Claude Code.
4. **Does today's Architecture support it?** Yes. cmod's store already holds that fact, in the files below.
5. **One simple call per action?** Yes, the 14 typed methods.

### Both programs keep one record

Whichever program made a change, the other can undo it, because both write the same files under the same locks:

| File in cmod's store | What it holds |
| --- | --- |
| `settings/<mod>.json` | the values the mod changed in each settings file |
| `links.json` | the linked checkouts, and the release each one turned off |
| `releases/` | the mods held at one release |
| `rules.json` | the links and exclusions made for each mod's rules |

This is what puts a value back when a mod is removed, whichever of the two changed it. No data moves.

### The code moves, and one file maps it to the types

```text
cli/src/
├── plugins.ts          new: the 14 methods, in cmod's types
├── bundle-worker.ts    new: bundles a release off the main thread
└── cmod/
    ├── claude.ts       brought up to cmod's main
    ├── settings.ts     brought up to cmod's main
    ├── store.ts        brought up to cmod's main
    ├── plugin.ts       brought up to cmod's main
    ├── rules.ts        new here, moved from cmod
    └── bundle.ts       new here, moved from cmod's publish.ts
```

### Where a method is more than today's code

- **`plugins`** adds what `claude plugin list` leaves out: the source and the updates of its marketplace, and the person's options. It leaves out each option the manifest marks as sensitive.
- **`changePlugin`** answers the plugin by reading the list again after the change. `update` on a mod held at one release takes the hold away first.
- **`configurePlugin`** sets values through `claude plugin configure`, and takes a `null` out of `settings.json` as `cmod options unset` does. It refuses `null` for a secret, as that command does.
- **`bindKeys`** makes one edit of `keybindings.json`: it takes out the mod's keys that are not named, and adds the new ones. Today that is two calls, and a failure between them has to be undone.
- **`linkRules`** is told which mods the project loads. It decides from Claude Code's settings files where each link goes, as today: for every project, or for this one, with an exclusion where a project turned the mod off. It takes away each link whose mod no settings file turns on any more, which covers a removed mod.
- **`types`** loads Claude Code once in a temporary folder that holds the mod's manifest, and answers the files it writes there. The mod's own folder stays as it was. A trial wrote all four type files that way in 1.6 s.
- **`pluginFiles`** answers `plugin.json` with the version of `package.json`, the declared options, and the dependency on `cmod-claude-code`, which the Plan gives every mod. For this mod itself that dependency is `cmod`. For a release it adds the bundled hooks module and `hooks.json`.
- **A linked checkout's marketplace** also lists `cmod-claude-code` once a checkout in it depends on it, so Claude Code finds it.

### What it costs

- **A person waits for nothing new.** No command calls these methods until step 3.
- **The program's main thread stays free.** `claude` runs as its own process, and the bundle is built on a thread of its own. The limit stays 50 ms.
- **The tests of this take most of their time starting `cmod`.** cmod's 72 tests of links, rules, settings, and hotkeys took 104 s here at a load of 168. Here each test calls the method itself, so no test starts the program. The whole suite stays under 90 s.

### What cmod needs before step 3

These change cmod's API, so cmod decides them. None of them holds this build.

1. **A longer deadline.** A call to a provider ends after 30 s. A link runs about ten `claude plugin` commands, and one took 1.9 s here at a load of 108, before any download. `changePlugin`, `link`, `unlink`, `test`, and `types` need the longest time cmod allows, 600 s.
2. **The marketplace of a release.** `cmod publish` writes `marketplace.json` with the checksum of the archive. The archive is made from the files `pluginFiles` answers, so that call can not know the checksum. It needs the archive's address and checksum in a second call.
3. **What to watch for rules.** cmod's plugin links rules at each session start, and skips it when the files `rules sync` named have not changed. `LinkedRules` does not name those files.

### Not in this work

Two parts of the Plan belong to this mod and are not plugin methods. Each gets its own thread: a throwaway session for `cmod try`, and `cmod-claude-code install` for a mod's publish workflow.

## Verification

- For install, link, configure, and remove: cmod's own command in one new home, and the methods in another. Then every file in both homes is compared, with the times and the home's path left out. They are the same.
- A setting changed by `cmod settings update` goes back through `changeSettings` with no changes. One changed by `changeSettings` goes back through `cmod teardown`. A value the person changed since stays, both ways.
- A checkout linked by cmod is unlinked by this mod, and the other way round.
- The real `claude` runs all of the above once, in a temporary home, with a mod of our own.
- `types` answers the same text as `cmod check` writes, for one mod.
- `pluginFiles` for a release answers the same bundle as `cmod publish --dry-run` builds, for this mod.
- While a release is bundled, the main thread is held under 50 ms.
- `cmod check` passes, and the whole suite takes under 90 s.

## Done when

- The program answers all 14 methods with cmod's types, and `tsc` finds none missing.
- Installing, linking, configuring, and removing a mod through them leaves the same files as cmod's commands do, as the first check shows.

## Revisions

- 1: the first.
