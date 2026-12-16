# Facts

- @Module.md holds what this mod does and the precedent it follows.
- @Capabilities.md lists what this mod lets a person do.
- `.claude/CLAUDE.md` holds how to build, check, and link the mod.
- Each functional mod keeps its work and provides one interface: `roles/Roles`, `totalrecall/Recall`, and `oneclaude/Pool`, typed in `types/index.d.ts` as their owners agreed on the Board in thread 56c6c91c-6d90-4063-b877-412321ed01a3-1. `follow` in `src/follow.ts` turns a section on while `providers(name)` lists this computer's provider, and off when `cmod/Providers` tells it left, so a mod that is off or not installed shows nothing.
- A provider client reserves `mod`, `program`, `session`, and `device` as identity fields (`providerClient` in `@cmodjs/core` `runtime/interfaces.js`), so no interface method may take one of those names.
- The repository folder is cmod-claude-code, and the plugin is cmod-claudecode-ui, because Claude Code's plugin check refuses a name that starts with claude- or holds cmod-claude.
- The originals stay in their mods and step aside while `mods.isLoaded('cmod-claudecode-ui')`, so /plugin on and off swaps the two until Jordan approves deleting the originals.
- `src/replies/` is the cmod plugin's reply styling, copied from cmod 21.4.1 `src/`. cmod keeps `rules/replies.md`, which teaches agents the tags, because Claude Code links a plugin's rules at setup, and one copy loads once.
- `cli/src/cmod/` is the cmod program's Claude Code harness adapter, `cli/src/harness/claude-code.ts` and the modules it imports, copied verbatim from cmod commit 685e25e0 with three edits: imports reach the compiled `@cmodjs/core` paths, `export.ts` holds the export format and the cmod version they read, and a background launch runs `cmod-claudecode-ui detach`. `cmod serve` still runs its own index from the same `history.sqlite`.
- Two `cmod/Harness` providers for claude-code must never run together: `cmod serve` picks one at random, and both would rotate the same transcripts. So the mod starts its program only once cmod serve stops its own adapter while another provides claude-code, cmod thread af4cf5be-c629-4eb3-87ce-995ba7497689-6q.
