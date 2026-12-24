# The usage line takes its pace from cmod

Board thread th_favgcvmnbl3r.

## Problem

Jordan has about 40 sessions open and looks at a few. The usage line below the prompt keeps a 30 s timer of its own in each of them, and its bar takes many small steps to a new length.

> Sessions that are idle and also sessions that are not focused can tune down their redraws.
> <cite>Jordan, 12-22, #th_q5awvjdq37pw-3j01pj</cite>

> make sure this isn't disparate work. Those are VERY f*cking connected ideas & should share 90% of their f*cking code.
> <cite>Jordan, 12-22, #th_q5awvjdq37pw-3laupj</cite>

cmod's next release gives every session at rest one pace, a redraw a minute (th_rtelxzairhmb). On top of it, today's usage line has two faults:

- It reads every 30 s and is drawn once a minute, so its number can be 90 s old, and every second read is drawn by nobody.
- The first step of its bar is drawn and the others wait a minute, so the percent is new and the bar is not.

## cmod-claude-code

### Capabilities

```diff
- - A person sees the pool's usage below the prompt, at most 30 seconds old, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
+ - A person sees the pool's usage below the prompt, at most 30 seconds old in the session they work in and about a minute old in one at rest, and opens Accounts, which is live, with + or /accounts (`src/oneclaude/pool.tsx`).
```

### Precedent

VS Code's `window.state`, which the library copies for `isActive` and `onActiveChange`. An extension reads `active` there to hold the work it does only to draw. Nothing in this mod's Precedent.md changes.

### API changes

None.

### Depends on

- `sessions.current.isActive` and `onActiveChange` of `@cmodjs/core`, in the release after 33.14.0.
- The one beat of th_uzz4mtw6dzki, in the same release: at rest, the library runs each `mod.every` of a minute or more, waits for the promise its listener returns, and then redraws once. The first beat is the moment the session comes to rest, and it runs each timer due before the second.

That library also lets a file be read by a range of bytes, so `ReadFile` in this mod's Claude Code binding, `claude-code/src/register.ts` and its test kit, takes the same range.

## Overlaps

None. cmod owns when a session rests, and runs its minute timers and its redraw together. This mod owns what it reads, and hands the library the promise of that read.

## UX changes

The accepted design of th_rtelxzairhmb holds them. This one adds none.

| The session | Today | After |
| --- | --- | --- |
| The one a person works in | a new number within 30 s, the bar glides | the same |
| Coming to rest | nothing | a waiting change is read and drawn at that moment |
| At rest | read every 30 s | read once a minute, the percent and the whole bar drawn together |
| Looked at, pressed, scrolled, or sent a prompt after a rest | nothing | a waiting change is read at once, and the bar glides |
| Only typed in after a rest | read every 30 s | the resting pace, until the prompt is sent |
| Accounts open | each change at once | the same |

## Architecture

1. **One Precedent?** VS Code, as the library.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One read for one drawing, and none that nobody sees.
4. **Does today's Architecture support that?** Yes, with the library's two new members.

All of it is in `src/oneclaude/pool.tsx`:

- Two timers replace three: the wait after a read, the timer that wait starts, and the minute that moves the refill time. One runs every 30 s, only while the session is active. The other runs every 60 s for as long as the line is there, and does nothing while the session is active. Each time one acts, it reads the pool if oneclaude told a change since the last read, and otherwise only moves the refill time.
- The 60 s timer never starts again. So when the session comes to rest it is always due within a minute, and the library runs it on the first beat, at that moment. A timer that started again there would first read a minute later, on top of the up to 30 s since the last active read.
- Each timer's listener returns the promise of its read, so the library's redraw at rest waits for the new number. For that, `refresh` of `reader` in `src/follow.ts` returns its read's promise too.
- When the session becomes active, a change that waited is read at once. With no change told, there is nothing to read.
- At rest with Accounts closed, a bar takes its new length in one step.

The time label in a reply needs no change. Its timer marks it as changed at a full minute, and the next beat draws it with the usage line, so it no longer takes the redraw the usage line needs.

## Verification

Run on a copy of `main` with the library built from cmod's `main`:

- Both new cases in `tests/pool.test.ts` fail on today's code and pass on the change.
- The other tests pass, except the speed tests, which I did not run on this revision: 138 with these.

2,000 simulated sessions that come to rest at a random moment, with a usage that changes all the time and reads of 0.2 to 0.8 s:

| The oldest number on the screen | Revision 2 | Revision 3 |
| --- | --- | --- |
| first minute at rest, median | 75.4 s | 60.5 s |
| first minute at rest, worst | 90.7 s | 60.9 s |
| every later minute, worst | 60.8 s | 60.8 s |

The beat is not built yet, so no session has shown the minute at rest. Without it, two hidden sessions at rest showed numbers 119.9 s and 120.2 s old.

## Done when

- `bun test ./tests/pool.test.ts` passes with a case for an active session and one for a session at rest

Before the release, with cmod's beat, in a hidden test session with a time from the last hour in a reply, and a small test mod that provides `oneclaude/Pool` and changes its usage every few seconds:

- active, the pool is read every 30 s
- from the moment it comes to rest, for 10 minutes, it is read at that moment and then once a minute, and no number on the screen is older than 65 s, in the percent and in the bar
- a press after the rest reads it at once

## Revisions

1. First version.
2. The read at rest goes on cmod's one beat, from th_uzz4mtw6dzki, because two timers that only start together drift apart. A typed key does not wake a session. The hidden check has a time label in it.
3. The minute timer never starts again, so the pool is also read as the session comes to rest. Revision 2 let a number get 90 s old in the first minute.
