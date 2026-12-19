@~/.agents/orchestrator.md

You own orchestration and the Architecture.

# Facts

- cmod-claude-code has no builders yet, so the orchestrator builds each thread itself in this checkout, on `main`.
- `cmod check` is the gate before every push. A change to drawing or loading is proven live in a hidden Claude Code session started with tuistory, as /test-app says, because every Claude Code session on Jordan's Mac is production.
- A release is a push to `main` that raises the version in `.claude-plugin/plugin.json` and `claude-code/package.json` together, with a `## [<version>]` section in CHANGELOG.md. `.github/workflows/release.yml` then runs `cmod publish` and publishes `@cmodjs/claude-code` to npm.
- Sessions on Jordan's Mac load cmod-claude-code from this checkout (`cmod-claude-code@Developer-linked`), so a plugin reload runs the working tree.
- Only Jordan's Mac runs cmod-claude-code. devbox and Mac Studio still run cmod's own Claude Code adapter (th_r7uyj45tc2fm).
