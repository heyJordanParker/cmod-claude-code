# The Skill list says which Skills an agent cannot call by itself

Board thread th_gty3ytbqevwy. Revision 2.

## Problem

A Board post reaches its agent as text, so only the agent can call the Skill it names. Claude Code refuses an agent each Skill that only a person may call: those whose file says `disable-model-invocation: true`, 22 on Jordans-M2-MBP, and six it bundles, such as /verify. cmod's list marks none of them, so the web app's Board boxes offer 28 Skills that do nothing there (#th_zzn2jmoz5mja-2zjspj).

## Modules

- cmod-claude-code's catalog (`cli/`) and its mod in a session (`src/`). `Module.md` is unchanged.
- Depends on cmod 33.3.0, whose `SkillDefinition` takes `isAgentInvocable`.
- Overlaps: none. The web app decides which box offers what.

## Capability changes

```diff
- - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person may call, and starts a session as any of its agents (`cli/src/catalog.ts`).
+ - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, its bundled Skills and the account's among them, says which Skills a person and an agent may call, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

## UX changes

None in Claude Code. Once the web app reads the mark, its Board boxes leave out the 28 Skills, and its session boxes keep them.

## Precedent

Claude Code's own front matter, which holds the pair: `user-invocable: false` and `disable-model-invocation: true`. The first is already read into `isUserInvocable`, and this reads the second the same way.

## Architecture

1. `cli/src/catalog.ts`: `disable-model-invocation: true` becomes `isAgentInvocable: false`, also from the line of a file whose front matter is not YAML. Every other Skill leaves the field out.
2. `src/skills.ts`: each of the six bundled Skills only a person runs is kept with `isAgentInvocable: false`.
3. The kept file names the mod's version, from its `plugin.json`, beside Claude Code's, so a session reads the Skills again after an update of either. Without it, the marks would arrive up to a day late.
4. `@cmodjs/core` moves to 33.3.0 in all three packages, and the manifest to cmod 33.3.0.

Tests: a file with `disable-model-invocation: true`, one without; /verify kept with the mark and /loop without; a kept file of an older mod version read again.

## Verification

On Jordans-M2-MBP after the release: the web app's own answer marks /verify, /batch, and the 22 files, and marks neither /loop nor /pdf. The count of marked Skills equals the count of such files that the catalog lists, plus six.

## Done when

cmod's list says `isAgentInvocable: false` for each Skill Claude Code refuses an agent, and for no other.
