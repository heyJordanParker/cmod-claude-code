# The status line and /roles show cmod's roles

Board thread th_sk6ete5sxfco. Revision 1.

## Problem

cmod 32.0.0 gives each session its roles, the ones its agent's file lists, and Claude Code enforces their deny and ask rules. The role pill, the Roles view, and shift+tab still read the Roles plugin through `roles/Roles`. So a session cmod runs in the role `locked` shows `role unlocked`, the Roles plugin's own role (#th_ic2bdz3sngqt-2y8jpj). Once Roles is uninstalled, the pill and the view show nothing, and shift+tab does nothing.

## Modules

- cmod-claude-code's roles drawing (`src/roles/`). `Module.md`, Depends on:
```diff
+ - cmod's `roles.list()` and each session's `roles`.
- - roles (`roles/Roles`), totalrecall (`totalrecall/Recall`), and oneclaude (`oneclaude/Pool`), each only while it provides its interface.
+ - totalrecall (`totalrecall/Recall`) and oneclaude (`oneclaude/Pool`), each only while it provides its interface.
```
- Overlaps: none. cmod owns what a role is, which roles a session has, and their rules. This mod draws them.

## Capability changes

```diff
- - A person sees the session's role below the prompt, and presses it for the next role (`src/roles/roles.tsx`).
+ - A person sees the session's roles below the prompt (`src/roles/roles.tsx`).
- - A person opens Roles with /roles, sees every role, hook script, problem, and folder, and enters a role (`src/roles/roles.tsx`).
+ - A person opens Roles with /roles, and sees every role with its rules, and the folders roles live in (`src/roles/roles.tsx`).
```
Switching roles goes: the architecture Jordan approved lists "The modes plugin (claude-roles), with shift+tab switching, /role and its MCP tool" under Deleted (cmod's `docs/plans/systems/agents-and-roles.md`). A session's roles come from its agent's file.

## UX changes

| Place | Before | After |
| --- | --- | --- |
| Below the prompt, a session whose agent lists `orchestrator` and `reviewer` | `role unlocked`, a button | `role orchestrator reviewer`, one badge each in its color, no button |
| Below the prompt, a session with no role | `role <the Roles plugin's default>` | nothing |
| shift+tab | the next role | Claude Code's own mode switch |
| `/roles` | each role as a button, the default role, problems, folders | each role with its color, description, and its deny and ask rules, and the folders |
| `/role`, and `/<role>` for each role | switch the role | gone |

## Precedent

Ansible, which cmod's roles copy: a play lists its roles, and `ansible-playbook --list-tasks` shows them. Nothing switches a role while a play runs.

## Architecture

1. `src/roles/roles.tsx` reads `sessions.current.roles` for the pill and `roles.list()` for the view, at the session's start, at each prompt, and at each `roles.onChange`, as the agent widget beside it reads the agent.
2. The view adds what a role holds: `permissions.deny` and `permissions.ask`, one dim line each. The folders are `~/.agents/roles` and `<project>/.agents/roles`. With no role it names both folders and a file to add, as it does today.
3. Deleted: the `nextRole` hotkey in `src/mod.tsx` and `package.json`, `/role`, one command per role, the view's role tab, `follow(mod, 'roles/Roles', …)`, and `RolesView`, `RolesSession`, and `roles/Roles` in `types/index.d.ts`. cmod setup removes a dropped hotkey's binding at the update, so shift+tab goes back to Claude Code.
4. The mod asks nothing of the Roles plugin, so it ships before or after Roles is uninstalled. While both run, the pill shows only what cmod enforces.

Tests: the pill with two roles, with none, and after a role file changes its color; the view with a role's rules and with no role; no `nextRole` hotkey and no `/role` command.

## Verification

On Jordans-M2-MBP, in a temporary folder holding `.agents/roles/locked.md`, which denies `Bash(uname:*)`, and an agent that lists it:

1. A hidden session started as that agent draws `role locked`, with the Roles plugin still installed.
2. `/roles` lists `locked` with its rule.
3. After the update, `~/.claude/keybindings.json` holds no shift+tab binding, and shift+tab in a hidden session changes Claude Code's mode.
4. A hidden session with no agent draws no role.

The folder and the sessions are deleted.

## Done when

With the Roles plugin uninstalled, a session started as an agent that lists a cmod role shows that role below the prompt, `/roles` lists every role cmod lists, and shift+tab does what Claude Code does without mods.
