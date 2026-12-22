# Capabilities

- A person sees `<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<progress>`, and `<icon>` in a reply drawn as pills, keys, text, bars, and glyphs, and presses a `<button>` to send its label as the next prompt (`src/replies/emphasis.ts`).
- A person sees headings, banners, rules, quotes with their source, callouts, nested and task lists, and tables drawn in their style, and opens and closes a `<details>` block (`src/replies/blocks.ts`).
- A person sees a code block with its title, language, and diff marks, and opens its file or copies it (`src/replies/code.ts`).
- A person sees a Board file a reply names drawn in place (`src/replies/attachments.ts`).
- A person sees a thread, an agent, a channel, a project, or a time a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, or its day and time in the person's zone, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
- A person sees each Board post the session writes, replies to, or edits as one card at its newest write in place of the command, drawn as the Board draws it and redrawn on each edit, and opens its thread in the browser app by pressing it (`src/replies/posts.ts`).
- A person sees another session's message, cmod mail, a Board post, and another mod's prompt as one line with the sender's badge (`src/replies/messages.ts`).
- A person sees how full the session's context is, toward its next compaction, as a bar below the prompt (`src/widgets/context.tsx`).
- A person sees the agent the session runs as below the prompt (`src/replies/agents.ts`).
- A person sees the session's role below the prompt, and presses it for the next role (`src/roles/roles.tsx`).
- A person opens Roles with /roles, sees every role, hook script, problem, and folder, and enters a role (`src/roles/roles.tsx`).
- A person sees the session's recall below the prompt (`src/totalrecall/recall.tsx`).
- A person sees the pool's usage below the prompt, and opens Accounts with + or /accounts (`src/oneclaude/pool.tsx`).
- A person sees every account's usage, trouble, weekly resets, the Usage table and chart, and the log in Accounts, and retries, resets, signs in, opens the dashboard, and asks Claude to optimize usage there (`src/oneclaude/accounts.tsx`).
- An agent's Agent call starts a cmod subagent of its session, which a person reads, messages, stops, and converts like any session (`src/subagents.ts`).
- cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program (`cli/src/main.ts`).
- cmod prompts, aborts, compacts, reloads, and calls a tool in a Claude Code session through this mod in that session (`src/harness.ts`).
- A person reads what each session cmod starts or resumes did and cost with cmod telemetry query, because the session exports its OpenTelemetry events to cmod serve (`cli/src/cmod/harness/claude-code.ts`).
