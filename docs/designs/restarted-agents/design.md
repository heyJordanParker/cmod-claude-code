# A restart says nothing of the agents it did not end

Board thread th_2anrit5uvxdb.

## Problem

A session starts cmod agents, and Jordan restarts it. Claude Code writes in red "9 background agents didn't finish before the previous session ended", and tells the agent in that session to launch them again. None of it was true on 12-23: five had answered, and four worked on through the restart and answered 5 to 30 minutes later.

> Why the fuck do I need a red line at all? Shouldn’t my agents just resume with zero loss? That’s the fucking point of cmod
> <cite>Jordan, 12-23, #th_2anrit5uvxdb-4vkupj</cite>

### Cause

This mod answers each Agent call with `status: 'async_launched'`, the mark of Claude Code's own background agents, which end with its process. A cmod agent is a session with a process of its own. Claude Code finds no record of its end in the transcript, and calls it unfinished at each restart.

With the message left out, a restarted session in the real Claude Code shows no line, and the request to the model holds no order to launch an agent again. Without the change, both are there.

## cmod-claude-code

### Capabilities

```diff
 - An agent can hand work to a subagent.
 - A person can drive a subagent like any other session.
+- A person can restart a session while its agents work on.
```

### Precedent

Docker's live restore, as this mod's adapter copies Docker: containers run on while the daemon restarts, and it reports nothing about them.

### API changes

None.

### Depends on

No change.

## Overlaps

cmod owns what happens to an agent. It starts a crashed one again and continues its turn, and wakes the session that started it when it stays down. This mod repeats none of that.

## UX changes

```diff
-⏺ 2 background agents didn't finish before the previous session ended: "Audit Prompts for the
-  process" (29cc928e-…), "Compare /cc with the guides" (f0243bff-…).
```

## Architecture

1. **One Precedent?** Yes.
2. **Do the Modules' Precedents hold?** Yes.
3. **First principles?** Whether an agent runs is one fact, and cmod holds it. A restart of another session does not change it, so there is nothing to say.
4. **Does today's Architecture support it?** Not fully. Claude Code offers no status for an agent that outlives its process: `completed` draws a running one as done, and `remote_launched` says that it runs in the cloud. So its message is taken out where it is stored.
5. **One simple call?** No call.

- One hook on `session.append` in `src/restarted-agents.ts`, for the rows a task notification causes. It keeps Claude Code's message about unfinished agents with no content when each agent it names has the id of a cmod session.
- The screen draws nothing for such a row. The model reads an empty notice, `(no content)`, once.
- A background command, or an agent of Claude Code's own, does end with a restart, so its line stays.
- `prompt.submit` is no way to do it: Claude Code does not raise it for this message.
- The hook reads a short text, and only for task notifications. It asks cmod nothing.

## Verification

- `bun test tests/restarted-agents.test.ts`: the message about cmod agents is emptied, one that names a command or an agent of Claude Code's own stays, and an agent's answer stays.
- A session with two cmod agents is reopened in the real Claude Code, in a home of its own, with and without the change.

## Done when

- A restarted session shows no line about its cmod agents, and its next request to the model does not say to launch them again.

## Revisions

1. The line says which agents run, answered, or stopped.
2. Its dot is red only when one stopped.
3. No line at all, as Jordan asked.
