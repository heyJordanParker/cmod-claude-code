# A chip shows its title seconds after a failed read, not a minute

Board thread th_mksnyfur6v3v.

## Problem

Jordan reopens a session, and a chip reads `th_` and an id in place of the title for about a minute. How often is unknown. It needs one failed read of the Board, which a busy Mac causes while a session starts.

This mod asks for a title, and asks again after 60 s when it got none. That wait is meant for a thread nobody holds. The library answers a failed read the same way, with the id, so it gets the same wait.

Source: Jarvis asked on th_cyquaxvbf7b2 why a title took 50 to 85 s after a reopen. My runs there took 61 to 68 s. That this wait held those runs is likely, and not traced in them.

## cmod-claude-code

### Capabilities

```diff
  - A person sees a thread, an agent, a channel, or a project a reply, a Board post, or the person's own prompt names in the Board's form drawn as a chip with its title, and opens a thread, channel, or project in the browser app by pressing it (`src/replies/references.ts`).
```

The line does not change. It holds again after a failed read.

### Precedent

A deviation `Precedent.md` already records: a Board reference in text copies Slack's client. A Slack app that gets no answer asks again after a wait that grows. The section reader in `src/follow.ts` of this mod does the same.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

None. The retry stays in `src/replies/references.ts`, where the 60 s wait is.

## UX changes

A fix that brings back the approved drawing.

```
now     ❯ Ship  th_u433li6gtpsc  now       for 60 s after a failed read
after   ❯ Ship  Tags  now                  0.5 s after a failed read, when the next one answers
```

## Architecture

1. **One Precedent, and does it hold once this ships?** Yes.
2. **What does the work need from first principles?** To ask again soon after a failure, and rarely for a thread nobody holds. This mod can not tell the two apart, so the time since the first ask decides.
3. **Does today's Architecture support that?** Yes.

A title with no answer is asked for again after 0.5, 1, 2, 4, and 8 s, without a redraw. After those five, each redraw may ask once a minute, as today.

| A chip names | Reads in the first minute, now | After |
| --- | --- | --- |
| a thread whose first read fails | 1 | 2, and the title shows |
| a thread the Board does not hold | 1 | 6 |
| a thread whose title came | 1 | 1 |

The library telling a failed read from a thread nobody holds would need a change to cmod's Public API. The five reads cost less, and no one has hit a cost from them.

## Verification

- A test whose first read fails draws the title, and a thread nobody holds is read six times in the first minute. Tried in a throwaway copy: it passes with the change, and draws the id without it.
- In a hidden session, a reopened prompt that names a thread shows its title. The time is posted beside 0.1.53, with the load of the Mac.

## Done when

- `bun test ./tests/replies.test.ts -t "first title read fails"` passes, and fails without the change
- a thread the Board does not hold is read at most 6 times in its first minute, in the same test
- in a hidden session, a reopened prompt shows its title, with the time posted beside 0.1.53

## Revisions

1. A failed read of a title is asked for again within a second.
