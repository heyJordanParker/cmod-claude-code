# Sessions start while macOS holds a file of one project

Asked in Board thread th_pgelgbco7k32. Revision 1.

## Problem

On 2026-12-22 no session started on Jordans-M2-MBP from about 06:22Z to 06:30Z. `cmod sessions start` answered "No cmod/Harness provider on this computer runs the harness claude-code." The program ran, and a sample of it showed its main thread waiting in macOS's `openat`. Since 0.1.34, `cli/src/catalog.ts` reads each asked project's agents, Skills, hooks, and instruction files on that thread. Minutes before, the web app had asked for every folder a session ever worked in, `~/Downloads` and one in `~/Library/Application Support/Claude` among them. macOS holds an open in a folder it guards until a person answers its prompt. Which file it held is not known: the sample names the call and no path. The fix holds for any file.

The web app asks only for git repositories since its 1.40.1. A session that starts in `~/Downloads` still asks for that folder.

## Modules

- cmod-claude-code's program (`cli/`). It provides `cmod/Harness` and answers `cmod/Agents`. Its Public API and its dependencies are unchanged.
- Overlaps: none.

## Capability changes

None. "cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program" holds again while a file is held.

## UX changes

None in Claude Code. A project macOS holds lists only the agents and Skills every project has, until it opens. The program's log names the folder.

## Precedent

`cli/src/cmod/history.ts`, the program's own index, which runs on a `Worker` and is asked by message, so its work never holds the program.

## Architecture

1. `cli/src/catalog-worker.ts` is a `Worker` that answers one ask at a time: the person's catalog, a project's, or a folder's project root. Every file read of the catalog runs there.
2. `cli/src/catalog-reader.ts` asks it. An ask with no answer in 5 s is refused, which is under cmod's 10 s limit for a `beforeList` answer. The held thread is left alone, because a thread in `openat` cannot be ended, and a new one answers the next ask. A folder whose thread is still held is refused at once, so it holds at most one thread. When the thread answers late, the folder can be read again.
3. `cli/src/serve-catalog.ts` lists and watches through the reader. It watches only folders the thread has read, so the main thread opens no folder macOS holds.
4. `cli/src/main.ts` reports a first read that fails, where it ended the program before.

Rejected: a list of the folders macOS guards, as cmod's `isGuarded` keeps. A network folder or a linked file outside that list holds an open the same way.

## Verification

1. A test holds a real thread in a real `open` of a named pipe: that project is refused after its deadline, another project asked beside it answers, and the first one answers once the pipe opens.
2. The compiled program, with the release's build flags, loads the thread and reads this Mac's catalog: 16 agents and 193 Skills, the same as 0.1.34.
3. After the release, on Jordans-M2-MBP: `cmod sessions harnesses` lists claude-code, a hidden session starts and ends, `cmod roles` lists the same agents, and an added agent file lists without a restart.

A real prompt is not raised, because it would open on Jordan's screen.

## Done when

`cmod sessions harnesses` lists claude-code and a session starts on a computer where macOS holds a file of some project.
