# A Board post takes one line in the terminal

Board thread th_pxlxjfxnqezi.

## Problem

> my terminals look abysmal, what's going on?
> <cite>Jordan, 12-23, #th_o4pu3xaet72t</cite>

Jordan watches many Claude Code sessions, and their agents now do all their work on the Board. This mod draws the full text of every post under the run of calls that wrote it. In the two terminals Jordan sent, posts fill the whole screen: five in one, three in the other. They have no frame and no space between them, so none can be told from the next, and the agent's own words are lost among them.

The text was drawn for one case Jordan approved in #th_p6gjgqvvezum-2o7lpj: an agent shows its progress in a reply it keeps editing. `src/replies/posts.ts` does it for every post.

## cmod-claude-code

### Capabilities

```diff
- - A person can read each Board post a session writes where it was written.
+ - A person can see which threads a session posted in.
+ - A person can follow an agent's progress bar where the agent works.
```

### Precedent

Lens and k9s, as `Precedent.md` records. A line copies Claude Code's own row for what a tool answered. The card keeps Slack's attachment, which has a frame.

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
-   the full text of each post, with no frame
+   ⎿ Posted in <the thread's title>
+   ⎿ 3 posts in <the thread's title>       several writes in one thread
+   ⎿ Edited <the thread's title>           an edit of a thread or a reply
+   a card with a frame                     a reply with a progress bar, at its newest edit
  A press on the title opens the thread in the browser app, as today.
```

A run opened with ctrl+o shows the same lines and card in place of each command that wrote.

Before 0.1.29 such a run was one line, so this gives back the calm Jordan had, and says where the agent posted.

## Architecture

1. **One Precedent?** Yes.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Which thread each write went to, whether the write was an edit, and whether the reply holds a progress bar. The command's output holds the first two, and the Board holds the third.
4. **Does today's Architecture support that?** Yes. Only `src/replies/posts.ts` changes.
5. **One simple call per action?** No call changes.

A line needs the thread's title alone, so a post is read from the Board only when the write is an edit of a reply. Today each post is read.

## Verification

- `bun test ./tests/posts.test.ts`: a reply draws one line and none of its text, three replies in one thread draw one line, an edit of a thread draws one line, an edited reply with a progress bar draws a framed card, and one without draws a line. On today's code the first four fail.
- Live, a hidden Claude Code session wrote the same four posts on 0.1.54 and on the prototype. On 0.1.54 they fill the screen. On the prototype they take two lines and one card.

## Done when

- in a hidden Claude Code session on the release, four posts to two threads take two lines, and a reply with a progress bar shows as a framed card
- `bun test ./tests/posts.test.ts` passes

## Revisions

1. One line for each thread, and a card for progress alone.
