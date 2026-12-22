# The status line and /roles show cmod's roles

Board thread th_sk6ete5sxfco. Revision 2.

## Problem

cmod 32.0.0 gives each session its roles, the ones its agent's file lists, and Claude Code enforces their deny and ask rules. The role pill, the Roles view, and shift+tab still read the Roles plugin through `roles/Roles`. So a session cmod runs in the role `locked` shows `role unlocked`, the Roles plugin's own role (#th_ic2bdz3sngqt-2y8jpj). Once Roles is uninstalled, the pill and the view show nothing, and shift+tab does nothing.

## Modules

- cmod-claude-code's roles drawing (`src/roles/`). `Module.md`, Depends on:
```diff
+ - cmod's `cmod/Agents` catalog, and each session's `roles`.
- - roles (`roles/Roles`), totalrecall (`totalrecall/Recall`), and oneclaude (`oneclaude/Pool`), each only while it provides its interface.
+ - totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.
```
- Overlaps: none. cmod owns what a role is, which roles a session has, and their rules. This mod draws them.

## Capability changes

```diff
- - A person sees the session's role below the prompt, and presses it for the next role (`src/roles/roles.tsx`).
+ - A person sees the session's roles below the prompt (`src/roles/roles.tsx`).
- - A person opens Roles with /roles, sees every role, hook script, problem, and folder, and enters a role (`src/roles/roles.tsx`).
+ - A person opens Roles with /roles, and sees every role with its rules, each problem with a role or agent file, and the folders roles live in (`src/roles/roles.tsx`).
```
Switching roles goes: the architecture Jordan approved lists "The modes plugin (claude-roles), with shift+tab switching, /role and its MCP tool" under Deleted (cmod's `docs/plans/systems/agents-and-roles.md`). A session's roles come from its agent's file.

## UX changes

| Place | Before | After |
| --- | --- | --- |
| Below the prompt, a session whose agent lists `orchestrator` and `reviewer` | `role unlocked`, a button | `role orchestrator reviewer`, one badge each in its color, no button |
| Below the prompt, a session with no agent | `role <the Roles plugin's default>` | `role default` when `~/.agents/roles/default.md` or the project's own exists, because cmod gives such a session that role. Nothing when neither exists, because the session then has no role |
| shift+tab | the next role | Claude Code's own mode switch |
| `/roles` | each role as a button, the default role, problems, folders | each role with its color, description, and its deny and ask rules, the problems, and the folders |
| `/role`, and `/<role>` for each role | switch the role | gone |

## Precedent

Ansible, which cmod's roles copy: a play lists its roles, and `ansible-playbook --list-tasks` shows them. Nothing switches a role while a play runs.

## Architecture

1. `src/roles/roles.tsx` reads `sessions.current.roles` for the pill, whatever cmod answers there, `default` included. The view reads `list(project)` of cmod's `cmod/Agents`, because its answer holds the roles and `errors` together, and `roles.list()` answers no errors. Both read at the session's start, at each prompt, and at each `roles.onChange`, as the agent widget beside it reads the agent.
2. The view adds what a role holds: `permissions.deny` and `permissions.ask`, one dim line each. Each of cmod's `errors` draws in red under Problems, such as a role file that does not parse, or a role an agent lists that no file holds. Without one it says `No problems.`, as today. The folders are `~/.agents/roles` and `<project>/.agents/roles`. With no role it names both folders and a file to add, as it does today.
3. Deleted: the `nextRole` hotkey in `src/mod.tsx` and `package.json`, `/role`, one command per role, the view's role tab, `follow(mod, 'roles/Roles', …)`, and `RolesView`, `RolesSession`, and `roles/Roles` in `types/index.d.ts`. cmod setup removes a dropped hotkey's binding at the update, so shift+tab goes back to Claude Code.
4. The mod asks nothing of the Roles plugin, so it ships before or after Roles is uninstalled. While both run, the pill shows only what cmod enforces.

Tests: the pill with two roles, with `default`, with none, and after a role file changes its color; the view with a role's rules, with a problem, and with no role; no `nextRole` hotkey and no `/role` command.

## Verification

On Jordans-M2-MBP, in a temporary project whose `.agents/roles/` holds `locked.md`, which denies `Bash(uname:*)`, and `reviewer.md`, and whose agent lists both. Each session is hidden, and steps 1 to 5 start it with the Roles plugin off (`enabledPlugins: { "roles@roles": false }` in its `--settings`), which is what uninstalling it leaves:

1. A session started as that agent draws `role locked reviewer`, two badges, and `uname -a` in it is refused.
2. `/roles` lists both with their rules. After `broken.md` with bad front matter is added, it names that file under Problems.
3. A session with no agent draws no role. After `default.md` is added to the project, a new one draws `role default`.
4. After the update, `~/.claude/keybindings.json` holds no shift+tab binding, and shift+tab changes Claude Code's mode.
5. `/role` runs nothing.
6. Step 1 again with the Roles plugin on, as every session here runs until it is uninstalled: the pill still reads `role locked reviewer`.

The project and the sessions are deleted.

## Done when

With the Roles plugin uninstalled, a session started as an agent that lists a cmod role shows that role below the prompt, `/roles` lists every role and problem cmod lists, and shift+tab does what Claude Code does without mods.
