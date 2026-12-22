# The mod in each session answers its acts, and the program answers for the computer

Board thread th_qdrjymwpdks7, rounds 3 and 4, accepted on 2026-12-22.

## Problem

cmod 32.0.0 waits for this mod to answer `end` and `translate` in its program, and `prompt`, `abort`, `compact`, `reload`, and `callTool` in each session. Those five went through the program, so one stuck program stopped every message and every stop on a computer.

## Modules

- cmod-claude-code. `Module.md`, Public API: its mod in each session provides `cmod/HarnessSession`.
- Overlaps: cmod's plugin decides when a turn starts and keeps handing mail to a running turn.

## Capability changes

- cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program (`cli/src/main.ts`).
- cmod prompts, aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).

## UX changes

None.

## Precedent

pi: `AgentSession` holds `prompt`, `abort`, `compact`, and `reload` for one running session, and `SessionManager` creates, forks, and lists sessions.

## Architecture

1. `cli/`, `.claude-plugin/plugin.json`, and the mod in each session build on cmod 32.0.0.
2. `src/harness.ts` provides `cmod/HarnessSession` at setup:
   - `prompt`: a person's text enters whole as the user's. Another session's message enters whole as a row, and its one line is submitted. Any other text is submitted. A dropped prompt throws its reason.
   - `abort`: ends the running turn, or the turn of the subagent `task` names.
   - `compact`: runs /compact with `keep`, and answers once it ended.
   - `reload`: runs /reload-skills, answers, then runs /reload-plugins, which restarts the mod that answers.
   - `callTool`: answers the tool's output, and throws its failure text.
3. In the program, `end` is `stop` renamed, answering `{ isEnded }`.
4. `translate` maps `api_request` to a Request by its `query_source`: `repl_main_thread` is `turn`, `compact` is `compaction`, one starting with `agent` is `subagent`, any other is `other`. Every other event answers null.

## Verification

On cmod 32.0.0, in a hidden session, once with the program running and once with it stopped: a send while idle, a stop, a compaction, a reload, and a tool call each work. With the program running, `end` ends it, and the cost of a request reads through `translate`. With this mod off, a send is refused with the mod named. The session is ended and deleted.

## Done when

On cmod 32.0.0, a message, a stop, a compaction, a reload, and a tool call each work in a Claude Code session while the `cmod-claude-code` program is stopped, and `end` and `translate` answer while it runs.
