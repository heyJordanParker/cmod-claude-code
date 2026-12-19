# cmod serve hands every Claude Code call to this mod's program

`cli/src/cmod/` started as a verbatim copy of cmod 21.15.5's `cli/src/harness/claude-code.ts` and the modules it imports (cmod commit c71b7989), so the harness adapter lives with the Claude Code plugin and cmod stops knowing Claude Code. While `cmod-claude-code serve` provides `cmod/Harness` for claude-code, cmod serve 21.15.1 and later sends it every claude-code call and stops its own adapter, and starts its own again when the program leaves (cmod thread af4cf5be-c629-4eb3-87ce-995ba7497689-6q). An older cmod serve runs both adapters and picks one at random, and both rotate the same transcripts, so the manifest needs cmod 21.15.1.

Revisit when cmod drops its own Claude Code adapter.
