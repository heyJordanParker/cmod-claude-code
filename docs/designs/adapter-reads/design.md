# cmod reads Claude Code's sessions through this mod

Board thread th_p5liujbfhjvj. It is the first half of step 2 of cmod's Plan "cmod names no harness", which Jarvis accepted at revision 4. The plugin methods are the second half, in a thread of their own.

## Problem

> cmod should NOT depend on its adapters. that's what harness & client agnostic means
> <cite>Jordan, #th_npsrr3lhgkjs-30vs</cite>

> also cmod should not know or care about claude code. that should be live right now OR needs fixing if it does
> <cite>Jordan, 12-23, #th_lluv4auzgwdi-49iopj</cite>

cmod still knows Claude Code in three ways this mod can end:

1. **cmod starts this mod's program by a name written in cmod.** cmod's `main` starts any program whose mod names its harness in `package.json`. This mod does not name one.
2. **cmod parses Claude Code's transcripts itself,** for every list, search, and read. This mod has no method that answers what a session holds.
3. **cmod reads Claude Code's files and variables to find who started a session.** A program such as tmux breaks the chain of processes between a session and the one that started it. Claude Code leaves the starter's id in the environment, and only cmod's plugin reads it there.

This mod carries a copy of cmod's whole index for one job, the read of an exported session. It writes a 61 MB session into a database to answer its last 10 messages. That took 19 s at a load of about 350, 17 s of it the database, and it sets how long the test suite takes.

## cmod-claude-code

### Capabilities

No line changes. A person finds and reads their sessions as today.

### Precedent

`Precedent.md` already copies Docker's runtimes for the adapter. This adds one line to that deviation:

```diff
- Deviation: the harness adapter copies Docker's runtimes, with this mod's program as `runc` <- cmod starts and reads Claude Code sessions through it.
+ Deviation: the harness adapter copies Docker's runtimes, with this mod's program as `runc`, and a session's changes as Docker's log driver, read on from a cursor <- cmod starts and reads Claude Code sessions through it.
```

### API changes

`package.json`:

```diff
+ "version": "<the version in plugin.json>",
  "cmod": {
    "program": "cmod-claude-code",
+   "harness": "claude-code",
```

`cmod/Harness`, as this program provides it once this ships:

```diff
  launch, fork, end, translate
  exportSession, importSession, readExports
  capabilities(): harness, canFork, canResume
+   and `CLAUDE_CODE_SESSION_ID`, the variable that holds a session's id
+ sessions(): { native, revision }[]
+ changes(native, { after }): { changes, session, cursor, isRestart, isLast }
+ messages(native, places): (Message | null)[]
  list(): each running process
+   with `carries`, the session whose environment it was started in
```

The types are cmod's. Three parts are not on its `main` yet, and cmod agreed in #th_p5liujbfhjvj-4aybpj to add them: `carries`, the name of the variable, and the session as the first argument of `messages`. The name is for a start command an agent runs inside tmux, which cmod reads from that process. `Module.md` gains these three beside the ones it names.

### Depends on

```diff
- cmod 33.3.0
+ cmod 33.3.0, as today. An older cmod ignores `harness` and `version` and starts the program by its name.
+ `@cmodjs/core` from the cmod release that holds the three types, to compile against.
```

## Overlaps

Who started a session is #th_lluv4auzgwdi. cmod keeps one search, up the processes, and judges whether a person typed the command. This mod tells it only what a Claude Code process carries.

Claude Code's transcripts are read by both cmod and this mod. This mod owns them. cmod deletes its reader in step 3 of its Plan, after this is released.

## UX changes

None.

## Architecture

### One thread reads transcripts

The program answers launches and lists on its main thread, which nothing may hold for more than 50 ms. `sessions`, `changes`, and `messages` run on one thread of their own that lives as long as the program, as the catalog's does.

### `sessions` compares files, and opens none

A session's `revision` is made of the size and the change time of its transcript and of each of its subagents' transcripts. This Mac has 5,360 sessions in 10,577 files.

### `changes` steps through the transcript with the code this mod has

`stepThrough` in `history.ts` already turns transcript lines into the changes cmod wants, and saves nothing itself. A page ends after 2 MB of transcript.

A real session of 345 MB steps through in 1.9 s of processor time, all pages together.

- **The cursor** is a short text. It names how far each file was read, and the state kept with it.
- **The state** is what the conversation is in the middle of, such as an open turn. It is 7 KB on average here, but 3.7 MB at most, so it does not travel in the cursor. The program keeps it in its own folder, for the last cursor asked and the one answered, as the Plan says.
- **A restart** is answered with `isRestart` when the state is gone, a file got shorter, or a new version reads transcripts differently.
- **The state ends with its session.** The program already watches the transcripts. It deletes a session's state when its transcript goes, and at its start the state of each session that has none.

### The switch happens once for each session, and reads nothing again

cmod holds an offset per file and the same state for every session. It also holds a file, an offset, a length, and a part for each of the 6,048,429 messages it indexed.

- **What cmod hands over:** the first `changes` of a session takes all of that as JSON in place of a cursor.
- **What it gets back:** the first page also holds a place for each message handed over, in the same order. Making them opens no transcript.
- **Where it ends:** cmod drops this form in the version after step 3, and this mod drops it with that version.

### `messages` finds a message by its place alone

A place says only where the message stands: which of the session's files, the line's offset and length, and the message's number in that line. The place of a tool's result adds the offset of the line that called the tool. cmod's index knows the session, the turn, the context, and the agent, so cmod adds those to the message itself.

A place made at the switch has no line of the call. Its read looks back through the transcript for it, as cmod's read looks back through its rows today.

A place whose line now holds another message answers the message that is there, with its own id, and `null` when there is none. cmod compares the id, as it does today.

### `list` says which session a process carries

A Claude Code session gives each program it runs its own id and process number. When one of those programs starts another Claude Code, both stay in the new process's environment. `list` already names each process, and it will read the two once per process and keep them.

It answers `carries` only when the id is another session's, and the process number was that session's by Claude Code's own record. This is the check cmod's plugin makes today. On macOS `mac-process.ts` asks the system for the environment directly, as it does for a process's start time, so no `ps` runs. Both show the same for the 49 sessions running on this Mac, and all 49 took 92 ms on the clock.

### The copied index is deleted

`readExports` steps through the imported files and answers its seven parts from the changes it collected. With that, nothing in this mod uses the index, so these go:

```text
cli/src/cmod/
├── history.ts          keeps the reading of transcripts, loses the database, the search, and the lists
├── history-worker.ts   deleted
└── shards.ts           deleted
cli/src/
└── history-worker.ts   deleted, and its entry in the build
```

### What it costs

- **A person waits for nothing new.** Until step 3, cmod reads sessions itself and calls none of the three.
- **The test suite gets faster,** because its longest test is the read of an export.

## Verification

- `changes` from the start, page by page, gives the same messages, turns, contexts, and subagents as cmod's own index, on three real sessions: one of 345 MB, one with hundreds of subagents, and one that was compacted.
- The same session read in one go, and read again after each page with the program restarted between, gives the same changes.
- The JSON cmod holds for a session, handed in as the first cursor, reads only what came after it.
- `messages` gives the same message as `changes` for every place of those three sessions.
- The rows cmod holds for those three sessions, handed over at the switch, get places that give the same messages as cmod gives for them today.
- After a session is deleted, the program's folder holds no state of it. The same holds for one deleted while the program was stopped.
- A session started through tmux from another session lists with `carries` naming that one. A session started from a plain terminal lists without it.
- `bun run speed` holds a page of `changes`, a `messages` of 50, and a `sessions` to 50 ms on the main thread.
- With `harness` in `package.json`, a cmod that does not know it checks, sets up, and starts the mod as before. A cmod from `main` starts it from the record, with no name in cmod.

Undo: the previous version of the mod, which any cmod still starts by name.

## Done when

- The mod's `package.json` has its version and `"harness": "claude-code"`, and `cmod setup` records it.
- Its program answers `sessions`, `changes`, and `messages` with the types on cmod's `main`.
- `list` names the session a process carries, and `capabilities` names the variable that holds a session's id.
- A message cmod indexed before the switch opens after it.
- The last 50 messages of a session of about 328 MB take at most 0.05 s.
- The read of an exported 61 MB session takes under 2 s of processor time, and the full suite stays under 90 s.
- `history-worker.ts` and `shards.ts` are gone.
