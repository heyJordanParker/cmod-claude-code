# After a restart, a person reads what came of each agent

Board thread th_2anrit5uvxdb.

## Problem

An agent starts cmod subagents. Its session restarts, and Claude Code writes "9 background agents didn't finish before the previous session ended". Five of the nine had answered, and four still ran. Jordan took them for Claude Code's own agents, and the agent that reads the message is told to launch them again.

This mod answers each Agent call with `status: 'async_launched'`, the mark of Claude Code's own background agents. A cmod subagent is a session, and it leaves no record of its end in the transcript of the session that started it. So Claude Code calls each one unfinished at every restart.

## cmod-claude-code

### Capabilities

```diff
 - A person can drive a subagent like any other session.
+- A person can see after a restart which agents still run and which have answered.
```

### Precedent

Docker's live restore, as this mod's adapter copies Docker. Containers run on while the daemon restarts, and the daemon then asks each container's shim for its state instead of calling it exited.

### API changes

None.

### Depends on

cmod's `sessions.get` and a session's `messages`, which this mod uses already.

## Overlaps

None. Claude Code stays the writer of the message. This mod corrects it before it is stored.

## UX changes

The line keeps its place, and its red dot is white unless an agent stopped:

```diff
-⏺ 3 background agents didn't finish before the previous session ended: "Audit Prompts for the
-  process" (29cc928e-41ed-4563-8ddb-20d0bc4c3309), "Compare /cc with the guides" (f0243bff-…
+⏺ 1 agent still runs: "cmod-claude-code". 2 agents have answered: "Audit Prompts for the
+  process", "Compare /cc with the guides".
```

An agent that ended with no answer adds `1 agent stopped before it answered: "<title>".`, and then the dot stays red.

## Architecture

- `src/restarted-agents.ts` adds one hook on `session.append`, as `followTurns` in `src/harness.ts` adds its own. It leaves every message alone but Claude Code's own one about agents it calls unfinished.
- cmod's `beforeNote` is no way to do it. Its answer replaces only the summary, and the order to launch the agents again stays.
- Each agent named by a session id is asked for at cmod. It runs while a turn or its background work runs. Otherwise it answered when its last message is a reply, and it stopped when it is not.
- The agent reads each one's id and state, that a running one's answer arrives as a message, and to start no running one again.
- Another status in the Agent call's answer is no way out. `remote_launched` says that the work runs in the cloud, and `completed` draws a running agent as done.

| What happens | What the person sees |
| --- | --- |
| The message names a background command or one of Claude Code's own agents | Claude Code's line, unchanged |
| cmod does not answer, or no longer has the session | Claude Code's line, unchanged |

## Verification

- A test gives the hook a running, an answered, and a stopped session, and reads the stored message. A second one gives it a background command's message, and finds it unchanged.
- A recorded session with a running, an answered, and a stopped agent is reopened in a hidden terminal, with and without the change. The line comes no later with it: 21 and 30 seconds after Claude Code wrote it with the change, and 53 without, on a Mac at a load of about 100.

Undo: revert the one commit. It stores nothing.

## Done when

- A session that started agents is restarted, and the person reads no message that calls a finished or running one failed.
