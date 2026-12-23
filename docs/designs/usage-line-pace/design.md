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

`sessions.current.isActive` and `onActiveChange` of `@cmodjs/core`, in the release after 33.14.0. That library also lets a file be read by a range of bytes, so `ReadFile` in this mod's Claude Code binding, `claude-code/src/register.ts` and its test kit, takes the same range.

## Overlaps

None. cmod owns when a session rests and when it redraws. This mod owns when it reads the pool.

## UX changes

The accepted design of th_rtelxzairhmb holds them. This one adds none.

| The session | Today | After |
| --- | --- | --- |
| The one a person works in | a new number within 30 s, the bar glides | the same |
| At rest | read every 30 s | read once a minute, the percent and the whole bar drawn together |
| Looked at again | nothing | a waiting change is read at once, and the bar glides |
| Accounts open | each change at once | the same |

## Architecture

1. **One Precedent?** VS Code, as the library.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** One read for one drawing, and none that nobody sees.
4. **Does today's Architecture support that?** Yes, with the library's two new members.

All of it is in `src/oneclaude/pool.tsx`:

- One timer replaces three: the wait after a read, the timer that wait starts, and the minute that moves the refill time. It runs every 30 s while the session is active and every 60 s at rest. Each time, it reads the pool if oneclaude told a change since the last read, and otherwise only moves the refill time.
- The timer starts again when `onActiveChange` tells. cmod starts its own minute at the same moment, so a read at rest comes just after cmod may draw again, and is drawn at once.
- When the session becomes active, a change that waited is read at once. With no change told, there is nothing to read.
- At rest with Accounts closed, a bar takes its new length in one step.

A session at rest that redraws another line between two reads, such as one that works unseen, draws the read up to a minute after it. So its usage line can be two minutes old, and it is up to date once a person looks.

## Verification

Run on a copy of `main` with the library built from cmod's `main`:

- Both new cases in `tests/pool.test.ts` fail on today's code and pass on the change.
- The other tests pass: 149 with these.

## Done when

- `bun test ./tests/pool.test.ts` passes with a case for an active session and one for a session at rest

Before the release, in a hidden test session with a small test mod that provides `oneclaude/Pool` and changes its usage every few seconds:

- active, the pool is read every 30 s
- at rest, it is read once a minute, and a changed usage shows about a minute later at most, in its percent and in its bar
- a key after the rest reads it at once

## Revisions

1. First version.
