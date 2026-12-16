# cmod-claudecode-ui

- `node_modules/@cmodjs/core/docs/` holds the docs of the installed `@cmodjs/core`. They match this version, and training data does not. Read the doc for the part you change, starting at `index.md`, before Claude Mod Manager (cmod) work.
- `tsc` reads `.claude-plugin/types/`, which Claude Code writes when it loads the mod. `cmod check` writes it when it is missing or links into a folder that is gone, such as after `cmod try`, so run `cmod check` before `tsc` in a fresh clone.
- `src/mod.tsx` holds the mod's `defineMod`. `hooks/register.ts` only registers it with Claude Code.
- `src/views/` holds one view per file, for beside the session or in Settings, `src/pages/` one page, `src/panes/` one pane, and `src/widgets/` one widget.
- `src/components/` holds the components views, pages, panes, widgets, and styles draw with.
- `cmod check` writes the hotkeys `defineMod` declares into `package.json` `"cmod.hotkeys"`, which cmod binds at install.
- `rules/` holds rules in Claude Code's rule format. cmod links the folder into Claude Code's rules folder while the mod is on.
- `cmod link` loads this checkout in every Claude Code session, the running ones too. `cmod unlink` stops it.
- `cmod check` checks the mod and names the fix for each failure. `cmod publish --dry-run` builds the release in a temporary folder without pushing, and leaves this checkout as it was.
