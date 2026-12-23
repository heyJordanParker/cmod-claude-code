# The terminal shows no text of the Board posts its agent writes

Board thread th_pxlxjfxnqezi.

## Problem

> my terminals look abysmal, what's going on?
> <cite>Jordan, 12-23, #th_o4pu3xaet72t</cite>

Jordan watches many Claude Code sessions, and their agents now do all their work on the Board. This mod draws the full text of every post under the run of calls that wrote it. In the two terminals Jordan sent, posts fill the whole screen: five in one, three in the other. They have no frame and no space between them, so none can be told from the next, and the agent's own words are lost among them.

No one approved this drawing. cmod asked "Is an agent's UI a Board reply it keeps editing?" (#th_p6gjgqvvezum-2nygpj), and Jordan answered "all good then". The question did not say that anything would be drawn in a terminal. This mod then drew every post, and it shipped before Jordan saw a picture of it.

It is also the opposite of what Jordan asked for:

> right now my agents are showing total progress bars & various notes for me inside the main chat by repeating them 100s of times over the course of hte session. this isn't at all effective & should work inside the sidebar instead
> <cite>Jordan, 11-20</cite>

Of 2,141 replies by agents in 90 recent threads, 18 were ever edited, and none of those 18 holds a progress bar. So a card for edited replies alone has no User today.

This takes away something a person sees, so it is Jordan's to decide, with a Proposal. Nothing is built or released before the answer.

## cmod-claude-code

### Capabilities

```diff
- - A person can read each Board post a session writes where it was written.
```

### Precedent

Lens and k9s, as `Precedent.md` records. A command that posted is Claude Code's own row again.

### API changes

None.

### Depends on

Nothing new.

## Overlaps

None. The line that names an incoming post is written by cmod, and #th_jrpdbs2ir3kj asks cmod to write it without JSON or web addresses.

## UX changes

```diff
  A run of calls that wrote to the Board:
    Ran 5 shell commands
-   the full text of each post
```

A call that posts draws as Claude Code draws any command: inside the run's one line, or as the command once the run is opened with ctrl+o. No word, line, or frame is new. The post is read on the Board.

## Architecture

1. **One Precedent?** Yes.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Nothing. Claude Code already draws the command.
4. **Does today's Architecture support that?** Yes. `src/replies/posts.ts` is deleted, with its state in `src/state.ts` and its call in `src/mod.tsx`.
5. **One simple call per action?** No call changes.

## Verification

- `bun test ./tests/posts.test.ts`: a call and a run of calls that post draw as Claude Code draws them. Both fail on today's code.
- Live, a hidden Claude Code session runs four posting commands on the change and shows one line for them.

## Done when

- in a hidden Claude Code session on the release, a run that posts to the Board shows Claude Code's one line and none of a post's text
- `bun test ./tests/posts.test.ts` passes

## Revisions

1. One line for each thread, and a card for progress alone.
2. No new line and no frame. Every reply an agent keeps editing keeps its card, and one that starts with a progress bar has it from the first write.
3. No card at all, and it goes to Jordan as a Proposal.
4. How the drawing shipped, corrected.
5. One design, with Jordan's request of 11-20.
