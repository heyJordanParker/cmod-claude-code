# The catalog holds every Skill Claude Code lists

Board thread th_lk5wnwmukevn. Revision 2.

## Problem

Jordan asked for "skill highlight & skill suggestion in the web app (/skill with full coverage of what claude code will show - local skills etc)". The web app lists what `cmod/Agents` holds, and this mod's program fills it with each Skill that has a `SKILL.md`. Four things are wrong in it:

1. Claude Code's bundled Skills, such as /loop, and the account's, such as /pdf, are missing. They have no file on the computer. A session of 2026-12-22 listed 24 bundled and 15 of the account.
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

Claude Code's own / menu, which lists each Skill a person can run beside its commands. Its command reference (code.claude.com/docs/en/commands) marks each bundled one as a Skill or a Workflow, and `/context` names each Skill the model can run with its source.

Local: oneclaude's `src/status.ts`, where the one session that asks the proxy writes its answer as JSON to the mod's folder, and every other session reads that file in place of asking again. Here one session asks Claude Code, and this mod's program reads the file. The program already watches files that sessions write, such as Claude Code's `installed_plugins.json`, through `cli/src/cmod/observer.ts`.

## Architecture

1. `src/skills.ts`, in each session that a person or cmod starts: reads `session.usage({ breakdown: 'summary' })`, keeps the Skills whose source is `built-in` or `syncedSkills`, and takes each description from `command.list()`. A Skill of that answer with no command is one a person cannot call.
   That answer holds only Skills the model may run. The bundled ones only a person runs, `batch`, `deep-research`, `design-sync`, `doctor`, `run-skill-generator`, and `verify` today, come from `command.list()` with source `builtin`, as /clear does. So `src/skills.ts` names those six, the ones the command reference marks, and lists each that the session's own commands hold. One that Claude Code drops leaves by itself.
2. It writes them, with Claude Code's version and the time, to `skills.json` in the mod's cache folder. It reads the session only when that file is missing, is from another version, or is a day old, because the read took 331 ms on this Mac. So one session a day pays for it, after its start.
3. `cli/src/catalog.ts` adds the file's Skills to the person's, with `folder: null`. A Skill with a file wins over one of the same name. The program watches the file as it watches the others, so a change registers at once.
4. `catalog.ts` also reads `commands` folders of the person, the project, and each plugin that is on: `<name>.md` lists as `<name>`, with its description and the file's folder.
5. When front matter is not YAML, `catalog.ts` takes the description from its own line, as Claude Code does, and still reports the file.
6. `user-invocable: false` becomes `isUserInvocable: false`. Every other Skill leaves the field out.
7. `@cmodjs/core` moves to 33.1.0 in all three packages, and the manifest to cmod 33.1.0. `src/replies/references.ts` labels the new reference kind `person`.

The six names are the one list kept by hand, because Claude Code gives a session no mark for them. A person-only Skill that a later Claude Code bundles is missing until its name is added here.

Rejected: listing every `builtin` command. The list would offer /clear, and no message can run one.

Tests: the session's answer written once and not again the same day; bundled and account Skills in the catalog with no folder; /verify listed and /clear not; a file's Skill over a bundled one; a command file; a description with a colon; `isUserInvocable: false`.

## Verification

On Jordans-M2-MBP, against a hidden session's own answer:

1. Every entry of the session's / menu that is no built-in command is in cmod's list for that project, /verify and /batch among them, and /clear is not. The command reference marks no other bundled Skill that the session's commands hold.
2. /loop and /pdf show in the web app's / list with their descriptions, and /copy-plan-path does.
3. architecture-review has its description, and /principle-one-way says a person cannot call it.
4. /verify sent as a message to a hidden session runs that Skill.
5. A second session on the same day does not read the session again.

## Done when

cmod's Skill list on Jordans-M2-MBP holds each Skill and command file that Claude Code's / menu shows, with its description, and no built-in command such as /clear.
