# cmod-claude-code

cmod-claude-code is the Claude Code adapter and UI of [Claude Mod Manager](https://github.com/heyJordanParker/cmod). It draws what our mods show inside Claude Code. Each functional mod keeps its work and serves it through a cmod interface, and this mod draws it. A mod that is off or not installed shows nothing.

```text
██████████▌█████████  52% · next refill in 34m · 34 agents [ + ]  agent cto  role unlocked
```

- **Reply styling.** `<mark>`, `<kbd>`, `<icon>`, callouts, `<details>`, and framed, diffed code draw as pills, keys, glyphs, and boxes.
- **Roles.** The session's roles show below the prompt, and /roles opens every role with its rules and problems.
- **oneclaude.** The combined usage line below the prompt, and the Accounts view on + or /accounts.
- **totalrecall.** The recall badge, once totalrecall provides `totalrecall/Recall`.

While cmod-claude-code is on, cmod, roles, and oneclaude hide their own copies, so /plugin on and off swaps the two.

## Install

```text
/plugin marketplace add heyJordanParker/cmod-claude-code
/plugin install cmod-claude-code@cmod-claude-code
```

## License

MIT
