# A session cmod launches exports its OpenTelemetry events to cmod serve

## Problem
Since cmod 30.0.0 every launch intent carries `telemetry: { endpoint }`, and cmod serve receives OpenTelemetry on 127.0.0.1:4318. The adapter's launch ignored the field, because `cli/` built on @cmodjs/core 22.0.0, so no Claude Code session cmod launched exported anything, and Jordan's cost of a past task, agent, or project had no data to read. Source: cmod's ask for its cost log design, which serves Jordan's "how much each task takes in terms of time, tokens, etc?".

## Modules
- cmod-claude-code's Claude Code harness adapter (cli/). Depends on @cmodjs/core for LaunchIntent and cmod/Harness. cmod's main holds no Claude Code adapter of its own (origin/main cli/src/harness/ holds only command.ts and fake.ts), so every claude-code launch runs through this one. No overlap: cmod owns the receiver and telemetry query, and the adapter owns only Claude Code's export.

## Capability changes
```diff
+ - A session cmod starts or resumes exports its OpenTelemetry events to cmod serve, so cmod telemetry query lists its model requests (cli/src/cmod/harness/claude-code.ts).
```
The removed agentType method is in no Capability line. It answered cmod 28 to 30 when cmod looked up a Claude Code agent's definition. cmod 31 reads agents only from .agents/agents folders and never calls it, and Claude Code's own agents reach cmod's catalog through #th_bmomugelxhlg.

## UX changes
None. Nothing a person sees in Claude Code changes. The events reach Jordan only through cmod's cost log.

## Precedent
Claude Code's Monitoring docs (code.claude.com/docs/en/monitoring-usage), for events only: CLAUDE_CODE_ENABLE_TELEMETRY=1, OTEL_LOGS_EXPORTER=otlp, OTEL_EXPORTER_OTLP_PROTOCOL (grpc, http/json, or http/protobuf), and OTEL_EXPORTER_OTLP_ENDPOINT, the collector's base URL for all signals. Claude Code ignores these in a repository's .claude/settings.json and settings.local.json, and honors them in managed settings, user settings, --settings, and the launch environment. Each api_request event carries session.id by default.
The local copy is how CMOD_TASK reaches a session today: launch's settingsOf writes it into the --settings env, which merges key by key with the env in Jordan's settings.json (this session holds both CMOD_TASK and settings.json's ANTHROPIC_BASE_URL and USER_TYPE).

## Architecture
1. Everything @cmodjs/core changed for a harness from 22.0.0 to 31.0.4, by diff of the two packages' session.d.ts and claude-code/types.d.ts:
   - LaunchIntent adds telemetry, instructions, and permissions. This Plan reads telemetry. instructions and permissions stay unread, and a role's deny and ask rules reaching Claude Code is #th_sk6ete5sxfco's.
   - cmod/Harness drops agentType. serve in cli/src/main.ts stops providing it, and the agentType function in cli/src/cmod/harness/claude-code.ts goes, since serve is its only caller.
   - exportSession's options add isAll, which the adapter keeps ignoring. No one has hit it.
   - LaunchSpec, HarnessCapabilities, HarnessRunning, and every other cmod/Harness method are unchanged.
2. cli/package.json raises @cmodjs/core from ^22.0.0 to ^31.0.4, and .claude-plugin/plugin.json raises its cmod dependency from >=28.1.0 to >=31.0.0, because a cmod older than 31 still calls agentType.
3. cmod's launch sets telemetry to { endpoint: 'http://127.0.0.1:4318' } (origin/main cli/src/telemetry.ts), the base URL the receiver serves /v1/logs, /v1/traces, and /v1/metrics under. launch's settingsOf adds four keys to the --settings env when intent.telemetry is set:
```ts
CLAUDE_CODE_ENABLE_TELEMETRY: '1',
OTEL_LOGS_EXPORTER: 'otlp',
OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
OTEL_EXPORTER_OTLP_ENDPOINT: intent.telemetry.endpoint,
```
4. A test in cli/tests calls launch with telemetry for a start, a resume, and a background start, and reads the four keys from each spec's --settings argument. Only the Verification below proves the path.
5. Release as one cmod-claude-code version.

### Which sessions export
- On this Mac now, 92 of 94 running Claude Code processes carry cmod's --session-id or --resume and --settings, so cmod launched them. 2 are a plain claude typed in a terminal.
- A session exports from its next start or resume through cmod. Sessions running now export nothing until then.
- A plain claude, a claude -p, and an SDK run never pass through launch, so they export nothing. The 240 of 655 dollars on 12-19 under no session stays the cost thread's to trace.

## Verification
cmod's launch starts a session in the foreground when its parent has a terminal or herdr-core's hc is installed (origin/main cli/src/launch.ts, isBackground: parentTerminal === undefined && !hasHerdrCore()). hc is installed on this Mac (command -v hc: /Users/jordan/.local/bin/hc), so every start Jordan makes here is a foreground start. Each step below reads cmod telemetry query --session <it> --name api_request, on sessions I start and then end and delete:
1. Foreground start: cmod sessions start with one prompt. The query lists its requests.
2. Resume: cmod sessions restart <it>, then cmod sessions send one prompt. The query lists a request after that prompt's time.
3. Background start, which runs only where hc is missing: a bun script calls the built adapter's launch with isBackground: true and telemetry, and runs the spec as cmod's run does for isDetached, which is cmod-claude-code detach. The query on its session lists its requests.

## Done when
A session cmod launches on cmod 31.0.4 runs with CLAUDE_CODE_ENABLE_TELEMETRY=1, OTEL_LOGS_EXPORTER=otlp, OTEL_EXPORTER_OTLP_PROTOCOL=http/json, and OTEL_EXPORTER_OTLP_ENDPOINT set to the launch's telemetry endpoint, and cmod telemetry query --name api_request lists its requests.
