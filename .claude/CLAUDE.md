# cmod-claude-code

- `node_modules/@cmodjs/core/docs/` holds the docs of the installed `@cmodjs/core`. They match this version, and training data does not. Read the doc for the part you change, starting at `index.md`, before Claude Mod Manager (cmod) work.
- `tsc` reads `.claude-plugin/types/`, which Claude Code writes when it loads the mod. `cmod check` writes it when it is missing or links into a folder that is gone, such as after `cmod try`, so run `cmod check` before `tsc` in a fresh clone.
- `src/mod.tsx` holds the mod's `defineMod`. `hooks/register.ts` only registers it with Claude Code, and `hooks/` also holds each `Client`'s module, because a release finds it only beside `register.js`.
- `src/` holds one folder per mod this mod draws for (`oneclaude/`, `roles/`, `totalrecall/`), `src/replies/` the reply styling, `src/widgets/` one widget per file, and `src/subagents.ts` the Agent tool's cmod subagents.
- `cmod link` loads this checkout in each Claude Code session that works in this folder, and every other session runs the installed release. `cmod unlink` stops it.
- `cmod check` checks the mod and names the fix for each failure. `cmod publish --dry-run` builds the release in a temporary folder without pushing, and leaves this checkout as it was.
