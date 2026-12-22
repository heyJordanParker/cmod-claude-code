# cmod lists and starts what Claude Code reads: its agents, Skills, hooks, and instruction files

Board thread th_bmomugelxhlg, round 3, accepted on 2026-12-22.

## Problem
cmod 32.0.0 reads no file of Claude Code. Until this mod answers, its agents, Skills, hooks, and instruction files list nowhere in cmod, and Roles, which reads its Skills from skills.list(), finds none. The launch also passes --agent by name, so the body of a one-file agent would arrive twice, and an agent written in a call would not be found.

## Modules
- cmod-claude-code harness adapter (cli/). Module.md, Depends on:
```diff
- - cmod, for the session, `cmod serve`, and the Board's `references`, `describe`, and `open`.
+ - cmod, for the session, `cmod serve`, its `cmod/Agents` catalog, and the Board's `references`, `describe`, and `open`.
```
Overlaps: cmod reads .agents/agents, .agents/roles, and AGENTS.md. This mod answers only for the folders of Claude Code.

## Capability changes
```diff
+ - cmod lists the agents, Skills, hooks, and instruction files Claude Code reads, and starts a session as any of its agents (`cli/src/catalog.ts`).
```

## UX changes
| List | On cmod 31 | After |
| --- | --- | --- |
| agents.list() and cmod roles | folder agents in .agents only | those, and each one-file agent, such as cto, a project one only in its project |
| skills.list() | the Skills of the session that asks | the same Skills, for any project |
| hooks.list() | does not exist | each command hook of Claude Code |
| instructions.list() | does not exist | the instruction files of Claude Code, beside each AGENTS.md |

## Precedent
A provider in VS Code, as the Plan of cmod names it: registered once, asked when needed, with an event that says to ask again. The places come from the Skill reader cmod removed in 570ff6d6.

## Architecture
1. cli/src/catalog.ts reads the files. Each kind reads the person, the project, and each plugin that is on, with the paths its plugin.json names where it names any:
   - agents: ~/.claude/agents, <project>/.claude/agents, <plugin>/agents, one file or a folder with AGENT.md.
   - skills: each SKILL.md in the skills folder of the same three.
   - hooks: command hooks in ~/.claude/settings.json, <project>/.claude/settings.json and settings.local.json, and <plugin>/hooks/hooks.json. A hooks module is listed as a mod by cmod.
   - instructions: ~/.claude/CLAUDE.md, ~/.claude/rules, each CLAUDE.md and .claude/CLAUDE.md from the outer folder down to the project, <project>/.claude/rules, and what they import.
2. The rules of a plugin reach Claude Code through links in ~/.claude/rules, so they list from there.
3. A hook whose event has no cmod name is left out, and serve.log names it.
4. What belongs to every project is registered when the program starts, and again when one of those files changes. What belongs to one project is the answer of the beforeList listener, read from disk at that ask and kept nowhere.
5. The program watches the files of each folder a Claude Code session runs in, and calls changed on an edit. The source is the list of running sessions it already keeps for cmod/Harness.list, the count is their distinct folders, 21 on this Mac now, and a folder leaves when its last session ends. A list a person holds open runs in one of those sessions, so its folder is watched for as long as the list can be open. A list of a folder no session runs in is read at its ask.
6. launch: with intent.agent, pass --agents with that agent as JSON, its prompt empty and its tools and color as given, then --agent with its name. Pass intent.instructions as --append-system-prompt, and intent.permissions in --settings.
7. Claude Code records the system prompt of a conversation and reuses it until a compaction, so an edited instruction reaches a running conversation then.
8. Tests: each kind from each of its places, a plugin that is off left out, a module hook left out, an edit in the folder of a running session calling changed, a folder dropped when its last session ends, an edit in any other folder answered at the next ask, and a launch that holds the instructions once.

## Verification
On cmod 32.0.0, from a small probe mod that prints the four lists, in a new folder no session ran in, holding one agent, Skill, hook, and rules file of its own:
1. Each of the four lists there, and none lists in this repository.
2. From the person: cto, a Skill of the person, a hook of ~/.claude/settings.json, and collaboration.md each list in both.
3. From a plugin: an agent of impeccable, the Skill of rulebook, the SessionStart hook of cmod, and replies.md each list in both.
4. With a session running there and the probe following Change, an edit to each of the four files prints the new list with no new ask by hand and no restart. With no session there, the next ask prints it.
5. cmod roles and cmod sessions start --agent-type with its agent, in that folder: the session gets the instructions once and its tools.
6. Roles lists its Skill roles.
The folder, the probe, and the session are deleted.

## Done when
On this Mac with cmod 32.0.0, the agents, Skills, command hooks, and instruction files of Claude Code list in cmod, a project one only in its project, an edit to each shows without a restart, and cmod sessions start --agent-type starts the agent of a folder no session ran in, with its instructions once and its tools.
