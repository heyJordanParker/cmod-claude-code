# An agent releases finished fixes without merging the changelog by hand

## Request
None of Jordan's posts. The daily architecture review he ordered found it on 2026-12-26.

## Related requests
none on this project's changelog

## Problem
An agent that releases cmod-claude-code picks each finished fix from `main` onto a branch at the last version. Git stops at `CHANGELOG.md`, and the agent merges the file by hand. It happened in 9 of the 10 releases from 0.8.0 to 0.9.0. A mistake there tells a person that their version has a change it lacks.

### Cause
1. The agent picked the reload fix of 0.9.0, and git stopped at `CHANGELOG.md`. Every other file applied.
2. The fix adds its line under `Unreleased`. `main` also held the line of the faster drag there, which no version has, and the branch did not.
3. Each fix writes its line as it is built. That fitted when every version left from `main` with all its work. A version now leaves from a branch of its own, and holds only finished work.

**Root cause:** the changelog is written when a fix is built, before anybody knows which version ships it.
**Also causes:** the same stop in oneclaude, which ended it there on 2026-12-26 with the change this design copies.
**Proof:** in a copy, the commits of the ten releases were picked again from `main`. As they are, git stops 15 times, in 9 releases, and 13 of the stops are at the changelog. With the same commits and no line in the changelog, it stops 5 times, in 5 releases, and never at the changelog.
**Decided by:** cmod-claude-code's orchestrator

## Why
A finished fix reaches people as soon as it is picked, and each version's notes say exactly what it holds.

## Goal
none

## Current state
The agent resolves the conflict on the release branch, writes the version's section, and resolves the same conflict again when the version is listed on `main`.

## Solution
A fix no longer changes `CHANGELOG.md`. The commit that raises the version writes that version's section, from the messages of the commits the branch holds. The `Unreleased` section goes.

## Ways
| What the work needs | Version writes it | One file for each fix | Merge script |
|---|---|---|---|
| A finished fix is picked past unfinished work with no stop at the changelog | yes | yes | yes |
| A version's section names only what it ships | yes | yes | no |
| The cause goes, and nothing is added that makes up for it | yes | no | no |
| A person reads what each version changed, as today | yes | yes | yes |

- **One file for each fix** adds a folder, a format, and a step that joins the files.
- **A merge script** keeps the shared section. oneclaude had one, and the pick onto the release branch still stopped.

## User's perspective
The releasing agent edits the changelog once, in the commit it already makes for the version. Whoever builds a fix writes no line there. A person who has the mod installed reads the same notes as today.

## UX
none

## Architecture
```diff title="A change on its way into a version"
  a finished fix on main
-   its code, and its line under Unreleased in CHANGELOG.md
+   its code, and its commit message, which says what changed for people
  release-<version>, from the last version
    the finished fixes, picked from main
    the commit that raises the version, with the version's section
```
The fault: one file held two facts with two owners, what a fix changes and what a version ships. The commit message already holds the first. The changelog keeps only the second.

No check refuses a line written there.

1. It copies GitLab, which writes its changelog at the release from the messages of the commits it ships.
2. The release process stays release branches with picked commits.
3. A release needs to know what each shipped commit changed for people. Each commit's message says it, as our commits already do.
4. Today's Architecture works around the shared section by hand. The section goes.
5. A release stays one push of its branch.

Deleted: the `Unreleased` section of `CHANGELOG.md`. The faster drag is the one line in it, and the message of its commit says the same.

The project's `CLAUDE.md` says how to release, and gets the rule:

```diff title="CLAUDE.md"
-- To release: ... with its `## [<version>]` section in CHANGELOG.md, in one commit, and push the branch.
+- To release: ... with its `## [<version>]` section in CHANGELOG.md, written from the messages of the
+  picked commits, in one commit, and push the branch. No other commit changes CHANGELOG.md.
```

## cmod-claude-code, the root folder
### Capabilities
No line changes, because it is how a version reaches people.
### Precedent
No change. For the release alone, GitLab's changelog. Deviation: GitLab takes each entry from the title of a marked commit. Here the agent writes it from the whole message, because a version holds a few commits.
### API
No call of `Module.md` changes.
### Depends on
Nothing new. `cmod publish` takes the notes from the version's section, as today.

## Related work
Decisions: [a release publishes itself](../../architecture/decisions/0008-a-release-publishes-itself.md), which stays.
Designs: none here
Other projects: oneclaude's `docs/designs/changelog-at-release/design.md` is the same change, and is built.

## Overlaps
What a fix changes for people stood in its commit message and in the changelog. The commit message owns it until a version ships it.

## Verification
1. In a copy at 0.8.8 whose `main` holds the unshipped drag, the reload fix without its changelog line is picked with no stop. With the line, git stops at `CHANGELOG.md`.
2. The next release: no pick stops at `CHANGELOG.md`.
3. `cmod check` passes with no `Unreleased` section.

## Done when
- A finished fix is picked past unfinished work with no conflict in `CHANGELOG.md`: check 1.
- The version's section names only what it ships: read in the next release.

## Revisions
1. The first.
