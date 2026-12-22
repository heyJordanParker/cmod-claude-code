# The catalog holds every Skill Claude Code lists

Board thread th_lk5wnwmukevn. Revision 1.

## Problem

Jordan asked for "skill highlight & skill suggestion in the web app (/skill with full coverage of what claude code will show - local skills etc)". The web app lists what `cmod/Agents` holds, and this mod's program fills it with each Skill that has a `SKILL.md`. Four things are wrong in it:

1. Claude Code's bundled Skills, such as /loop, and the account's, such as /pdf, are missing. They have no file on the computer. A session of 2026-12-22 listed 18 bundled and 15 of the account.
2. Files in a `commands` folder, such as /copy-plan-path, are missing.
3. Five Skills list with no description, such as architecture-review. Their front matter is not valid YAML, because the description holds a colon and a space. Claude Code shows it.
4. 18 Skills that say `user-invocable: false` list like any other. Claude Code hides them from its menu and refuses a prompt that opens with one.

## Modules

- cmod-claude-code's catalog (`cli/`) and its mod in a session (`src/`). `Module.md` is unchanged.
- Depends on cmod 33.1.0: a `SkillDefinition` with `folder: null`, and `isUserInvocable`.
- Overlaps: none. The web app only draws the list.

## Capability changes

```diff
- - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, and starts a session as any of its agents (`cli/src/catalog.ts`).
+ - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person may call, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

## UX changes

None in Claude Code. In the web app's / list, bundled Skills, the account's, and command files appear, each Skill has its description, and the 18 a person cannot call leave once the web app reads `isUserInvocable`.

## Precedent

Claude Code's own `/context`, which names each Skill of a session with its source: `userSettings`, `plugin`, `built-in`, `syncedSkills`. The mod reads that answer and invents no list of its own.

## Architecture

1. `src/skills.ts`, in each session that a person or cmod starts: reads `session.usage({ breakdown: 'summary' })`, keeps the Skills whose source is `built-in` or `syncedSkills`, and takes each description from `command.list()`. A Skill of that answer with no command is one a person cannot call.
2. It writes them, with Claude Code's version and the time, to `skills.json` in the mod's cache folder. It reads the session only when that file is missing, is from another version, or is a day old, because the read took 331 ms on this Mac. So one session a day pays for it, after its start.
3. `cli/src/catalog.ts` adds the file's Skills to the person's, with `folder: null`. A Skill with a file wins over one of the same name. The program watches the file as it watches the others, so a change registers at once.
4. `catalog.ts` also reads `commands` folders of the person, the project, and each plugin that is on: `<name>.md` lists as `<name>`, with its description and the file's folder.
5. When front matter is not YAML, `catalog.ts` takes the description from its own line, as Claude Code does, and still reports the file.
6. `user-invocable: false` becomes `isUserInvocable: false`. Every other Skill leaves the field out.
7. `@cmodjs/core` moves to 33.1.0 in all three packages, and the manifest to cmod 33.1.0. `src/replies/references.ts` labels the new reference kind `person`.

Left out: the bundled Skills only a person can call, such as /verify and /batch. Claude Code lists them with source `builtin`, as it lists /clear, and marks no difference. A list of names kept here would go stale with each Claude Code release.

Tests: the session's answer written once and not again the same day; bundled and account Skills in the catalog with no folder; a file's Skill over a bundled one; a command file; a description with a colon; `isUserInvocable: false`.

## Verification

On Jordans-M2-MBP, against a hidden session's own answer:

1. Each Skill of `/context` is in cmod's list for that project, and /clear is not.
2. /loop and /pdf show in the web app's / list with their descriptions, and /copy-plan-path does.
3. architecture-review has its description, and /principle-one-way says a person cannot call it.
4. A second session on the same day does not read the session again.

## Done when

cmod's Skill list on Jordans-M2-MBP holds each Skill a session's own `/context` holds and each command file, with its description, and no built-in command such as /clear.
