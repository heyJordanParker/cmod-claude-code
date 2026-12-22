@~/.agents/orchestrator.md

You own orchestration and the Architecture.

# Facts

- cmod-claude-code has no builders, so the orchestrator builds each thread itself in this checkout, on `main`.
- `cmod check` is the gate before every push. A change to drawing or loading is proven live in a hidden Claude Code session started with tuistory, as /test-app says, because every Claude Code session on Jordan's Mac is production. Its Evidence names the screen the change copies, its Precedent's or the screenshot before the change, and lists what in the new screenshot differs from it.
- Sessions on Jordan's Mac load cmod-claude-code from this checkout (`cmod-claude-code@Developer-linked`), so a plugin reload runs the working tree.
- Only Jordan's Mac runs cmod-claude-code.

# Rules

### Start every turn from your Board inbox
Run `cmod board inbox --unread`, answer each item in its thread, and mark it read with `cmod board inbox mark <id>`.
