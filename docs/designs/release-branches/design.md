# A version is released from its own branch

Board thread th_nupdznt3u7ex. The flow it serves is the accepted design of th_7wrxokhn4x22, in dotfiles.

## Problem

The orchestrator pushes work to `main` before that work is checked, so `main` nearly always holds something unfinished. GitHub releases cmod-claude-code from `main` only. Each version therefore ships unchecked work to everyone who runs cmod-claude-code, or holds a finished fix back until everything else is done.

Source: the accepted design of th_7wrxokhn4x22, from Jordan in th_2k3r5e42hgiz-3iy7pj on checks that run after a release.

## cmod-claude-code

### Capabilities

No line of `Capabilities.md` changes. It lists what the mod does for a person, and this changes how the mod is released.

### Precedent

GitLab Flow's release branches, which `collaboration.md` already names for every project. totalrecall released 0.12.1 this way.

### API changes

`.github/workflows/release.yml`:

```diff
- runs on each push to `main`
+ runs on each push to a `release-*` branch
- skips a version that is not the one `main` holds
+ fails when the branch is not named `release-<its version>`
+ fails when a newer version is already released
- skips a commit whose workflows differ from `main`'s
+ fails when the branch's workflows differ from `main`'s, and says to cherry-pick them
+ after npm, commits the branch's `marketplace.json` to `main`
```

The project's `CLAUDE.md`, in place of the two facts on releasing:

```diff
- `.github/workflows/release.yml` releases each version on its first push to `main` [...]
+ `.github/workflows/release.yml` releases a version when `release-<version>` is pushed: `cmod check`, the speed limits, `cmod publish`, `npm publish --provenance` of `claude-code/`, then `marketplace.json` to `main`. A push to `main` releases nothing.
+ To release: branch `release-<version>` from the last version's tag, cherry-pick each finished thread's commits, oldest first, and every commit of `main` to `.github/workflows` since that tag. Raise the version in `.claude-plugin/plugin.json` and `claude-code/package.json`, with its CHANGELOG.md section, in one commit, and push the branch. Once it is released, cherry-pick that commit to `main`.
```

### Depends on

Nothing new.

## Overlaps

None.

## UX changes

None.

## Architecture

1. **One Precedent?** Yes, GitLab Flow.
2. **Does it still hold?** Yes. `main` stays the development branch, and `release` still holds what Users run.
3. **What does the work need?** The commits a version holds. Its branch is that list, and git stores it.
4. **Does today's Architecture support it?** Yes. `cmod publish` pushes to the branch it runs on, so it needs no change.

| Requirement | Release from `main` and from `release-*` | Release from `release-*` only | Run `cmod publish` on the Mac |
| --- | :-: | :-: | :-: |
| A finished fix goes out alone | ✅ | ✅ | ✅ |
| One way to release | ❌ | ✅ | ✅ |
| npm gets the package with provenance, and nobody publishes by hand | ✅ | ✅ | ❌ |

The second is selected. When everything on `main` is finished, the same steps release it all.

**The listing reaches `main` by itself.** Claude Code reads the newest version from `marketplace.json` on `main`. `cmod publish` writes it to the release branch, so the workflow copies that one file over. If a push reaches `main` meanwhile, the step rebases and pushes again. A rerun finds the file there already and changes nothing.

**What goes away.** A push to `main` no longer runs the checks on Linux. They run on each release branch before anything is published. `cmod check` on the Mac stays the gate before every push.

**Workflows must match.** The current workflow states that GitHub refuses the tag of a commit whose workflows differ from `main`'s. I found no logged refusal, so this keeps that condition and turns a silent skip into a failure that names the fix. Workflow files are not in what Users install.

## Verification

The changed steps ran on a scratch repository, with `cmod publish` replaced by the commits and tag it pushes:

| Case | Result |
| --- | --- |
| A fix cherry-picked onto 0.1.51, with an unfinished commit on `main` | released, without the unfinished file, and `main` lists 0.1.52 |
| The same run again | changes nothing |
| The branch lacks `main`'s workflow commit | fails, and names it |
| A version older than the newest | fails |
| A branch named for another version | fails |

The next finished fix is the real run.

## Done when

- a finished fix is published from `release-<version>` while `main` holds an unfinished commit
- `git merge-base --is-ancestor <unfinished commit> v<version>` fails, and the release's files lack that commit's change
- `marketplace.json` on `main` names the version, and Jordans-M2-MBP installs it
- a push to `main` starts no release run

## Revisions

1. The first design.
