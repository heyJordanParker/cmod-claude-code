# Sessions start while macOS holds a file of one project

Asked in Board thread th_pgelgbco7k32. Revision 2.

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

1. The compiled program under cmod 33.0.0's `cmod serve`, in a store of its own on Jordans-M2-MBP. A loop swaps a project's `.claude/CLAUDE.md` between a file and a named pipe while `cmod roles --cwd` asks for that project, until the program opens the pipe and waits in `openat`, as macOS made it wait on 2026-12-22. `sample` names the thread that waits. Then, with the open still held: `cmod sessions harnesses`, `cmod roles` in another project, and `cmod sessions start` there.
2. The released 0.1.34 in the same run, as the control.
3. A test holds a real thread in a real `open` of a named pipe: that project is refused after its deadline, another project asked beside it answers, and the first one answers once the pipe opens.
4. The compiled program reads this Mac's catalog: 16 agents and 193 Skills, the same as 0.1.34.
5. After the release, step 1's checks with no open held, on the installed program: `cmod sessions harnesses` lists claude-code, and a hidden session starts and ends.

Steps 1 and 2, run on 2026-12-22:

| With the open held | 0.1.34 | The fix |
| --- | --- | --- |
| The thread in `openat` | the main thread | the catalog's thread |
| `cmod roles --cwd` for that project | gave up after 11 s | answered after 5 s |
| `cmod sessions harnesses` | no answer | `claude-code` |
| `cmod sessions start` in another project | not reached | started, with its process running |

## Done when

`cmod sessions harnesses` lists claude-code and a session starts on a computer where macOS holds a file of some project.
