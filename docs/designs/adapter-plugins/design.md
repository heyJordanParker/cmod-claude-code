# cmod manages Claude Code's plugins through this mod

Board thread th_7v77cxfy3wjg. It is the second half of step 2 of cmod's Plan "cmod names no harness". The first half is th_p5liujbfhjvj.

## Problem

> cmod should NOT depend on its adapters. that's what harness & client agnostic means
> <cite>Jordan, #th_npsrr3lhgkjs-30vs</cite>

cmod runs `claude plugin` and writes Claude Code's settings, hotkeys, and rules itself, in 19 commands. cmod can delete it only once this mod answers for it.

`cmod/Harness` has typed 14 plugin methods since 33.5.0, and this mod answers none.

## cmod-claude-code

### Capabilities

No line changes. Every command stays as it is.

### Precedent

`Precedent.md` copies Docker's runtimes for the adapter. This adds:

```diff
+ - Deviation: the adapter also installs, links, and configures plugins, which runc does not <- Claude Code keeps its own plugins, and only its adapter may know how.
```

### API changes

`cmod/Harness`, as this program provides it once this ships:

```diff
  capabilities, launch, fork, end, translate, list
  sessions, changes, messages, exportSession, importSession, readExports
+ plugins, changePlugin, configurePlugin, link, unlink
+ validate, test, types, pluginFiles, releaseFiles
+ changeSettings, hotkeys, bindKeys, linkRules, configRoot
```

The types are cmod's. It adds one method and changes another before this build starts, in #th_tjel3u2ojqvt:

```diff
+ releaseFiles({ plugin, repository, tag, archive: { url, sha256 }, dependencies }): TextFile[]
- linkRules(project, mods: Plugin[]): LinkedRules[]
+ linkRules(project, mods: { name, folder? }[]):
+   { linked: LinkedRules[], placed: string[], removed: string[], watched: (File | Folder)[] }
```

`changePlugin`, `link`, `unlink`, `test`, and `types` get 600 s to answer. The others keep 30 s.

### Depends on

- cmod and the `claude` command, as today.

## Overlaps

Both cmod and this mod write Claude Code's plugins, settings, hotkeys, and rules until step 3 of the Plan. The four record files below have one owner at a time:

- **Until step 3, cmod owns them and their form.** This mod reads and writes that form, under cmod's locks.
- **From step 3, this mod owns them.** cmod reads and writes none. Their paths stay, because Claude Code knows `releases/` by its path.

The install record, the install step, a mod's program, secrets, and data stay cmod's, and so does the combo a hotkey keeps when its mod is updated.

## UX changes

None.

## Architecture

### The five questions

1. **One Precedent?** Yes, Docker's runtimes, with that deviation.
2. **Does it still hold?** Yes. cmod asks, and only the adapter touches Claude Code.
3. **Which facts, each stored once?** What each mod changed, so it can be put back. Everything else is read from Claude Code.
4. **Does today's Architecture support it?** Yes. The files below already hold that fact.
5. **One simple call per action?** Yes, the 15 typed methods.

### One record of each change

Until step 3, each program can undo what the other changed:

- `settings/<mod>.json` holds the values the mod changed.
- `links.json` holds the linked checkouts, and the release each one turned off.
- `releases/` holds the mods kept at one release.
- `rules.json` holds the links and exclusions made for rules.

### The code moves, and one file maps it to the types

- `cli/src/plugins.ts` is new, with the 15 methods.
- `cli/src/bundle-worker.ts` is new, and bundles a release off the main thread.
- `claude.ts`, `settings.ts`, `store.ts`, and `plugin.ts` in `cli/src/cmod/` are brought up to cmod's `main`.
- `rules.ts` and `bundle.ts` join them, from cmod's `rules.ts` and `publish.ts`.

### Where a method is more than today's code

- **`plugins`** starts `claude plugin list` once, as `cmod list` does today. The source and the updates of a plugin come from `known_marketplaces.json` and `settings.json`, which named the same 17 marketplaces as `claude plugin marketplace list` here, in 1 ms. It adds a linked checkout missing there, and leaves out sensitive options.
- **`changePlugin`** answers the plugin from a new list. `update` takes away the hold on one release first.
- **`configurePlugin`** takes a `null` out of `settings.json`, and refuses it for a secret, as `cmod options unset` does.
- **`linkRules`** starts no process. cmod names every mod it has set up and itself, on or off, and gives a folder only for one a session loads from it. This mod finds the copy that runs in Claude Code's files, picking as `cmod setup` does. Those files also say where it is on, and so where its link goes, as today: for every project, for this one, or nowhere, with an exclusion where a project turned it off. A mod not named loses its link.
- **`types`** loads Claude Code once in a temporary folder with the mod's manifest, and answers the files it writes there. That took 1.6 s.
- **`pluginFiles`** answers `plugin.json` with the version of `package.json`, the declared options, and the dependency on `cmod-claude-code`, or on `cmod` for this mod itself. For a release it adds the bundled hooks module and `hooks.json`.
- **`releaseFiles`** answers the `marketplace.json` that lists the finished release and the plugins it depends on.
- **`autoUpdate`** changes nothing where the person turned updates off.
- **A linked checkout's marketplace** also lists `cmod-claude-code` when a checkout needs it.

### Every command, and what answers it after step 3

| cmod command | Methods |
| --- | --- |
| `install`, `update` | `plugins`, `changePlugin`, `configurePlugin` |
| `remove`, `enable`, `disable` | `plugins`, `changePlugin` |
| `list` | `plugins` |
| `link`, `unlink` | `link`, `unlink`, `plugins`, `changePlugin`, `configurePlugin` |
| `options` | `plugins`, `configurePlugin` |
| `settings` | `changeSettings` |
| `hotkeys` | `plugins`, `hotkeys`, `bindKeys` |
| `setup` | `plugins`, `bindKeys`, `changePlugin` with `autoUpdate` |
| `teardown` | `bindKeys` and `changeSettings` with nothing, `linkRules` without the mod |
| `rules`, and each command that changes a mod | `linkRules` |
| `new` | `pluginFiles` |
| `check` | `plugins`, `changePlugin`, `validate`, `test`, `types`, `pluginFiles` |
| `publish` | `plugins`, `validate`, `pluginFiles`, `releaseFiles` |
| `watch` | `plugins`, `validate` |
| `try` | `launch` with `trial`, in #th_ddgjnnf7w2au |

I traced each caller. Three things have no method:

- **Checkouts still in `CLAUDE_CODE_PLUGIN_DIRS`.** This program calls its own `link` for each when it starts, and `link` takes it out of the variable.
- **A change made outside cmod.** This program calls `changed` of `cmod/Store`: `plugins` when `installed_plugins.json` changes, which `cmod serve` watches today, and `links` when `links.json` or `known_marketplaces.json` does.
- **The home of a trial.** #th_ddgjnnf7w2au holds it, and step 3 waits for that thread.

### What it costs

- **A session start links its rules in about 10 ms.** The command took 64 ms, both at a load of 146.
- **`cmod list`, `setup`, `check`, and `update` keep their time.** Each asks `plugins`, which starts `claude` once, as today. No answer is kept: a mod can be on in one folder and off in the next, and turning one off changes the errors of those that need it.
- **A session start and `cmod watch` start no `claude`.** They need only which checkouts are linked. That is the same in every folder, so `cmod serve` keeps it from `plugins` until `changed('links')`.

### No fix of cmod is lost before step 3

cmod changes its own copies until it deletes them. `cli/tests/same-files.ts <cmod checkout>` says whether this mod still does the same:

1. It fails and names each commit that changed a copied file since the cmod commit this mod last took over. This also finds a fix that only makes it faster.
2. It runs cmod's commands in one new home and the methods in another, and compares every file.

Step 3 runs it on its last commit before the deletion, and deletes nothing while it fails.

### Not in this work

`cmod-claude-code install` for a mod's publish workflow is #th_5woj3z62h677.

## Verification

- `bun cli/tests/same-files.ts ~/Developer/cmod` passes for install, link, configure, hotkeys, rules, and remove. Times and home paths are left out.
- A setting changed by `cmod settings update` goes back through `changeSettings` with no changes. The other way round, `cmod teardown` does it. A value the person changed since stays.
- Each of the two unlinks a checkout the other linked.
- The real `claude` runs the above once, in a new home.
- `types` answers what `cmod check` writes, for one mod.
- For this mod, `pluginFiles` and `releaseFiles` give the bundle and the `marketplace.json` that `cmod publish --dry-run` builds, except the `cmod-claude-code` dependency, and `validate` passes on them.
- `linkRules` starts no process and takes under 50 ms. `plugins` starts `claude` once.
- A mod turned off, for one project or for all, loads no rules, and the cmod plugin's rules come from its installed copy.
- After the real `claude plugin disable`, for all or for one project, the next `plugins` says off there, and on in a folder beside that project.
- `changed` is called when each of the three watched files changes.
- A checkout in `CLAUDE_CODE_PLUGIN_DIRS` is linked once the program started.
- A release holds the main thread under 50 ms.
- `cmod check` passes, the suite under 90 s.

## Done when

- The program answers all 15 methods with cmod's types, and `tsc` finds none missing.
- Installing, linking, configuring, and removing a mod through them leaves the same files as cmod's commands do.
- A release made from `pluginFiles` and `releaseFiles` installs, and a session start links its rules without starting `claude`.

## Revisions

- 1: the first.
- 2, 3: the cost after step 3, cmod's new types, a check for later fixes of cmod, the table of commands, and one owner of the record files.
- 4 to 7: the last `linkRules`, and no kept list of plugins, only of linked checkouts.
