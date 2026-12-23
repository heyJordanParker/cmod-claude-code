# A trial session starts through this mod

Board thread th_ddgjnnf7w2au, part of th_p5liujbfhjvj.

## Problem

`cmod try` starts Claude Code in a new home, logged in as the person. To do that, cmod itself reads the person's Claude Code settings, copies the login and the model settings, and links the macOS keychain. cmod can't delete that code until this mod does it. Today `launch` ignores `trial`.

## cmod-claude-code

### Capabilities

No line changes. A person can try a mod today, and it stays cmod's Capability.

### Precedent

Docker's runtimes, as for the whole adapter. `runc --root <folder>` keeps one container's state in a folder of its own, and the program that runs there reads nothing else.

### API changes

None. `launch` answers `trial`, which cmod's types already hold.

### Depends on

`cmod try`, which makes the home, starts `cmod serve` in it, and deletes it. That serve starts this mod's program with that home as its own, so `changeSettings`, `configurePlugin`, `bindKeys`, and `linkRules` write there with no new argument.

## Overlaps

`cli/src/cmod/settings.ts` holds the copy step already, taken from cmod with the rest of the file. It reads the program's own home today, and will read the folder it is given.

## UX changes

None.

## Architecture

- `settingsFrom` is the person's Claude Code folder, as `configRoot` of their own adapter answers it.
- `cli/src/trial.ts` copies from it into the program's home what `cmod try` copies: the ways to reach the model, the login pins, `sandbox`, `permissions.deny`, and the account. Hooks, plugins, and allow rules stay behind. A value a tried mod already set there stays, and lists such as `permissions.deny` hold both.
- The person's home is the folder that holds `.claude` and `.claude.json`. For a Claude Code folder in another place it is the account's home.
- On macOS it links the keychain folder of that home into the trial's. Elsewhere, and for a Claude Code folder in another place, the launch names the folder that holds the login in its environment.
- When `settingsFrom` is the program's own folder, as with `cmod try --home ~`, it changes nothing.

## Verification

- A test launches a trial from a made folder with a login, a deny rule, a hook, and a plugin. The new home gains the first two only, keeps a setting it had, and the made folder is byte for byte the same. It fails before the change.
- A test launches a trial from the program's own folder, and no file changes.
- The built program, in a new home with the real login, answers a command that gets an answer from the model. The person's `settings.json` keeps its checksum.

Undo: revert the one commit.

## Done when

- `launch` with `trial` answers a command that starts Claude Code logged in, with the model settings of `settingsFrom` and nothing else of the person's.
- The person's own Claude Code files are the same after that session.
- cmod's `try` starts the session through it, once cmod builds its half.
