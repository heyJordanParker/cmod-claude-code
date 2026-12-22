# A session holds only the titles it shows

Board thread th_qksvod43sxot. Revision 3.

## Problem

Typing stalls in Claude Code sessions. Each session downloads the title of every record on the Board when it starts, 15,807 on 2026-12-22, and copies them all each time any one changes. A reply names a handful.

The copy is the symptom. The cause is the download. Commit a5794a2 added it on 2026-12-20 so that a chip draws its title in its first frame and never its id. One frame's polish made every session hold the whole Board, and the cost grows with the Board, not with what the person reads.

Source: Jordan, "my input is still not exactly smooth inside here & is progressively worse in other sessions", and on revision 2: "getting ALL ids beforehand is absurd".

## Modules

- cmod-claude-code's reply styling (`src/replies/`). `Module.md` is unchanged.
- Depends on cmod's `describe` and the Board's `label.changed`, as today. It stops calling `board.labels()`.
- Overlaps: none. cmod owns the titles, and this mod draws them.

## Capability changes

None. A chip shows its record's title, and a renamed thread's chip redraws.

## UX changes

```diff
  A reply names a thread this session has not shown yet:
-   the chip shows the title at once, when the whole table has loaded
+   the chip shows the id, then the title when cmod answers
  A Board post that arrives in the session names a thread:
    the chip shows the title at once
  A chip shown before:
    the chip shows the title at once
```

## Precedent

Slack, whose messages name users and channels that the client does not hold: https://slack.engineering/flannel-an-application-level-edge-cache-to-make-slack-scale/

Slack had this problem. Its client downloaded every user and channel at start, and "startup time and client overhead both suffer as a result". It moved the full set to Flannel, a server beside the client, and "the key is for the client to load minimal data upfront, and only load channel and user data as needed".

```text
Flannel, which holds every user        -> cmod serve, which holds every title
the client, which holds what it shows  -> the session, which holds what it shows
a query for a user it lacks            -> describe, asked once when a chip is first drawn
a mentioned user, sent before the      -> a Board event, whose message carries the title of
  message that names them                  each record its text names
a user's change event                  -> label.changed, kept only for a title the session holds
```

- Deviation: a reply of this session's own agent has no title sent before it <- the agent writes the text here, so cmod has not seen it when it is drawn
- Ours that does the same: ThreadChip in cmod-web-ui reads its own thread when it is first drawn.

## Architecture

1. `mod.state.memory.titles` replaces `mod.state.memory.labels`: one map from a record this session has shown to its title, `null` until cmod answers.
2. `labelOf` in `src/replies/references.ts` reads that map. For a record it lacks, it starts one `describe` and returns at once, so the draw never waits. The answer writes the title, and the chip redraws.
3. A reply's id in the `th_` form is held under its thread, so all chips of a thread share one title.
4. `boardPostOf` in `src/replies/mail.ts` also answers the `references` of the event's message, and their titles enter the map before the post is drawn.
5. `label.changed` writes a title the map holds, and returns for any other.
6. Deleted: the `board.labels()` read at start, the `labels` state, `relabel`, `threadOf`, and the `described` set.

Tests: a first draw answers the id while cmod's answer is held, and the title after it. A Board post draws its titles in its first frame, with no ask. A change of a thread nobody drew leaves the state untouched. A renamed thread redraws its chips.

