# Only a reply an agent keeps editing draws as a card in the terminal

Board thread th_pxlxjfxnqezi.

## Problem

> my terminals look abysmal, what's going on?
> <cite>Jordan, 12-23, #th_o4pu3xaet72t</cite>

Jordan watches many Claude Code sessions, and their agents now do all their work on the Board. This mod draws the full text of every post under the run of calls that wrote it. In the two terminals Jordan sent, posts fill the whole screen: five in one, three in the other. They have no frame and no space between them, so none can be told from the next, and the agent's own words are lost among them.

Jordan approved the card for one case. The question was "Is an agent's UI a Board reply it keeps editing?" (#th_p6gjgqvvezum-2nygpj), and the answer was "all good then" (#th_p6gjgqvvezum-2o7lpj). `src/replies/posts.ts` draws every post that way. This is a bug fix: it gives back the drawing from before 0.1.29 for every other post, and adds nothing to the screen.

## cmod-claude-code

### Capabilities

```diff
- - A person can read each Board post a session writes where it was written.
+ - A person can follow a Board reply an agent keeps editing where the agent works.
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
    the card of a reply the agent keeps editing, as today
```

Every other write draws as Claude Code draws its command: inside the run's one line, or as the command once the run is opened with ctrl+o. An earlier write of a card's reply draws the same way. No word, line, or frame is new.

The card appears at the reply's first write when that write holds a progress bar, and at its first edit otherwise.

## Architecture

1. **One Precedent?** Yes.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Whether a write was a reply the agent keeps editing. The command's output says it was an edit. For a first write, the command and the post's text say whether it holds a progress bar.
4. **Does today's Architecture support that?** Yes. Only `src/replies/posts.ts` changes.
5. **One simple call per action?** No call changes.

A post is read from the Board only when it may be a card. Today each post is read.

## Verification

- `bun test ./tests/posts.test.ts`: a reply and an edit of a thread draw as their command, three replies in one run stay one line, a reply that starts with a progress bar is a card at once, and an edited reply is a card with a status and no bar.
- Live, a hidden Claude Code session draws plain replies and an edited reply on this change.

## Done when

- in a hidden Claude Code session on the release, plain replies show none of their text, and a reply the agent edited shows as a card
- `bun test ./tests/posts.test.ts` passes

## Revisions

1. One line for each thread, and a card for progress alone.
2. No new line and no frame. Every reply an agent keeps editing keeps its card, and one that starts with a progress bar has it from the first write.
