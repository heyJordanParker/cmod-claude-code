# One command registers this mod with cmod

Board thread th_5woj3z62h677, part of th_p5liujbfhjvj.

## Problem

A mod's publish workflow has cmod and Claude Code, and no plugin of ours. cmod knows an adapter only by its install record, and only a plugin's setup writes one. Once cmod drops its own Claude Code code, `cmod publish` has no adapter there and fails.

Jordan approved the step in th_tjel3u2ojqvt: "Its publish workflow gains one step, which installs the adapter."

## cmod-claude-code

### Capabilities

```diff
+- A mod's author can release a mod from a workflow with no plugin installed.
```

### Precedent

Docker's `runsc install`, which writes gVisor's runtime into Docker's own list. cmod's Plan names it for an adapter.

### API changes

```diff
 cmod-claude-code serve
 cmod-claude-code detach -- <claude arguments>
+cmod-claude-code install
```

### Depends on

cmod's `cmod setup <folder>`, on the PATH.

## Overlaps

None. `cmod setup` stays the one writer of a record. The command gives it a folder to read, and writes no record itself.

## UX changes

A workflow of a mod's author gains the one step Jordan approved. Nothing else changes.

## Architecture

- `cli/src/install.ts` writes this mod's `package.json` and `.claude-plugin/plugin.json`, both built into the program, into the `plugin` folder of its data folder. Then it runs `cmod setup` on that folder and answers its exit code.
- `cmod setup` reads those two files, downloads the program of that version, checks its SHA-256, and writes the record with `harness`.
- Where Claude Code has the plugin already, `cmod setup` picks that copy, so the command changes nothing there.
- With no cmod on the PATH, the command says so, names the package to install, and exits 1.

## Verification

- A test runs the program with a stand-in `cmod` that prints the folder it got, and finds both files with this version and `claude-code` as the harness. It fails before the change.
- In an empty home, with cmod built from its `main`, the command writes a record that holds `"harness": "claude-code"`, and `cmod serve` starts the program from it.
- `cmod publish --dry-run` in a workflow needs the cmod release that reads `harness`, 33.17.0.

Undo: revert the one commit.

## Done when

- `cmod-claude-code install` in an empty home writes the record, and `cmod serve` starts the adapter from it.
- `cmod publish --dry-run` passes in a workflow after that step.
