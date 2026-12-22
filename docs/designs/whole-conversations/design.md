# A conversation keeps every message when two programs move it

Board thread th_mn3oba6ghah5.

## Problem

An agent that sleeps can wake to an empty conversation, and nothing says so. Seven conversations on Jordan's Mac were damaged. Four files were cut to 0 bytes. oneclaude's was cut to 2,432 bytes, so oneclaude ran no turn for two hours. Jarvis's read as empty, so 13 forks of it were refused, and each was a Board thread waiting on Jarvis.

After a compaction, this mod's program moves the summarized part of a transcript into an archive, `summarized/<n>.jsonl`, and leaves the rest in the transcript. Two programs do this to one transcript whenever a second cmod runs with the same home folder. Three faults follow, all in `cli/src/cmod/`:

1. **The cut.** The queue that keeps two moves of one session apart lives inside one program. The slower program reads where the last compaction starts, the faster one replaces the transcript, and the slower one then copies from the old place in the new, shorter file. oneclaude's place was 5,443,327 in a file of 3,337,777 bytes.
2. **The lost archive.** A move deletes whatever holds the archive's name before it writes its own. The archive the other program just wrote is the only copy of those rows.
3. **The empty read.** When one archive does not hold the compaction it should, the reader returns nothing for the whole conversation.

cmod also saw two sessions whose marks were each off by a few bytes, with whole archives. What shifted them is unknown. The reader already finds a compaction by its id when its place is wrong, so they read whole.

Source: cmod's orchestrator in th_mn3oba6ghah5, from th_6soqyhzsbl6b and th_eagherj7e62s, a Capability Users had and lost.

## cmod-claude-code

### Capabilities

No line changes. This gives back what one already says: "cmod starts, lists, ends, forks, exports, and imports Claude Code sessions through this mod's program".

### Precedent

Docker's runtimes, as `Precedent.md` records. The lock is `takeLock`, which already guards cmod's settings, links, and secrets between programs.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

cmod keeps its own copy of the reader, `piecesOf` in `cli/src/history.ts`, and builds its index with it. Fault 3 is there too. It is cmod's to change, in a task of its own.

## UX changes

None.

## Architecture

1. **One Precedent?** Yes. Nothing is taken from a second system.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One writer of a transcript at a time, across programs. No step that deletes the only copy of a row. A reader that loses only what is lost.
4. **Does today's Architecture support that?** The one-program queue does not, because the files are shared by every program of the home folder. `takeLock` does.

`moveSummarized` in `harness/summarized.ts` will do this:

- It takes a lock at `<session>/summarized.lock`, beside the transcript, and holds it from the first read to the rename. The lock sits there because two cmods can have two data folders and share one transcript. A lock whose program died is taken over, as `takeLock` does today.
- It stops when the transcript is no longer the file its places were read from. This also covers a program of an older version that finishes first. An older one that finishes last takes no lock and can still cut the file, until every program of the computer runs this version.
- It never deletes an archive. A name that another file holds is skipped for the next number, and `summarized.json` names each archive's file, so any number reads back.

`piecesOf` in `history.ts` will leave out an archive that does not hold its compactions, and return every other part.

## Verification

- `bun test ./tests/whole-conversation.test.ts` in `cli/`. Two programs with separate data folders move the same 40 conversations at once, twice, and every message must read back in order. On today's code 4 of 40 lost messages. A second test overwrites one archive of three, and every other message must still read. On today's code none did. With the change both passed 5 runs of 5.
- The other tests of the program: 51 pass. Its speed limits: 14 pass, and a resume holds the program 0.5 ms.
- A read-only pass over the 225 compacted conversations on Jordan's Mac with the changed reader: 224 read every archive. 77dde656 has lost its one archive, and its transcript is 0 bytes.

## Done when

- `bun test ./tests/whole-conversation.test.ts` passes
- the version with the fix is released and runs on Jordan's Mac

## Revisions

1. One lock beside the transcript, no archive replaced, and one bad archive hides only itself.
