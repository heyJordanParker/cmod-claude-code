# The suite is green in the folder a release is built in

## Request
none. The releases 0.8.0, 0.8.6, and 0.9.0 met it.

## Related requests
none

## Problem
Whoever releases cmod-claude-code builds it in a copy under `/tmp`, and runs the suite there. One test fails there on correct work, each time: "an update runs in the scope and folder of its own install, and one whose folder is gone names that folder". They have to know that this red means nothing, so a real failure can pass as it.

### Cause
1. The test stands in for Claude Code with a shell script, which writes down the folder it ran in. In a copy under `/tmp` it writes `/tmp/<copy>/cli`, and the test expects `/private/tmp/<copy>/cli`.
2. On a Mac `/tmp` is a link to `/private/tmp`. The script takes its folder from `$PWD`, which a shell copies from whoever started it, link included. The test takes its own from `process.cwd()`, which macOS answers with no link in it.

**Root cause:** the script reports the name its caller had for the folder, and not the folder. Commit c201939 decided it on 2026-12-24.
**Also causes:** nothing, searched in every project's designs and on the Board.
**Proof:** in one copy, the test fails in `/tmp` and passes in `/private/tmp`. With `pwd -P` in the script it passes in both.
**Decided by:** cmod-claude-code's orchestrator

## Why
A red suite in a release copy means a fault.

## Goal
none

## Current state
The suite ends with one failure in each release copy, and GitHub's run is the first green one.

## Solution
The script asks macOS for its folder with `pwd -P`, as the test does.

## Ways
| What the work needs | `pwd -P` in the script | The test expects `$PWD` | Releases are built outside `/tmp` |
|---|---|---|---|
| The test passes in a copy under `/tmp` and in the root folder | yes | yes | no |
| It fails when an update runs in another folder than its install's | yes | no | yes |
| What is temporary stays in `/tmp` | yes | yes | no |

- **The test expects `$PWD`** would compare the caller's name for the folder with itself.
- **Releases outside `/tmp`** leave the test red in every other copy there.

## User's perspective
Nothing changes for a person. An agent that releases reads a green suite.

## UX
none

## Architecture
```diff title="cli/tests/plugins.test.ts"
- else echo "$PWD $*" >> ${home}/calls
+ else echo "$(pwd -P) $*" >> ${home}/calls
```
No Module, data, or call changes.

## cmod-claude-code, `cli/`
### Capabilities
No line changes.
### Precedent
Docker's runtimes, as `Precedent.md` records.
### API
No call of `Module.md` changes.
### Depends on
Nothing new.

## Related work
Decisions: none
Designs: none
Other projects: none

## Overlaps
none

## Verification
`cd cli && bun test tests/plugins.test.ts`, in a clone under `/tmp` with its own packages installed, and in the root folder: 17 pass in both.

Undo: revert the one commit.

## Done when
- The file passes in both folders: the check above.

## Revisions
- 1: the first.
