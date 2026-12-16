# Claude Code UI

Claude Code UI draws what our [Claude Mod Manager](https://github.com/heyJordanParker/cmod) mods show inside Claude Code. Each functional mod keeps its work and serves it through a cmod interface, and this mod draws it. A mod that is off or not installed shows nothing.

```text
██████████▌█████████  52% · next refill in 34m · 34 agents [ + ]  agent cto  role unlocked
```

- **Reply styling.** `<mark>`, `<kbd>`, `<icon>`, callouts, `<details>`, and framed, diffed code draw as pills, keys, glyphs, and boxes.
- **Roles.** The role pill below the prompt moves to the next role on a press, and /roles opens the Roles view.
- **oneclaude.** The pool usage line below the prompt, and the Accounts view on + or /accounts.
- **totalrecall.** The recall badge, once totalrecall provides `totalrecall/Recall`.

While Claude Code UI is on, cmod, roles, and oneclaude hide their own copies, so /plugin on and off swaps the two.

The plugin is named `cmod-claudecode-ui`. The repository is `cmod-claude-code`.

## Install

```text
/plugin marketplace add heyJordanParker/cmod-claude-code
/plugin install cmod-claudecode-ui@cmod-claudecode-ui
```

## License

MIT
