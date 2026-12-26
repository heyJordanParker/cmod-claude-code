# The browser that draws pages in replies stays up after a page closes

## Request

> find out why do I get 20 of those every time I sit down on my computer

Jordan, 12-26, over a screenshot of a crash window. This design ends the ones that come from the browser of `cli/src/browser.ts`.

## Related requests

> Shit should be fast & not accumulate.

Jordan. `docs/designs/test-run-folder/design.md` ended the folders this browser left.

## Problem

A page in a reply scrolls away, and its tab closes. About 65 seconds later the whole browser crashes. macOS shows Jordan a crash window, and every other page on the screen opens again from its start. "Google Chrome for Testing" 159.0.8154.59 crashed this way 38 times on Jordan's Mac since 12-25.

### Cause

1. The browser crashed with SIGTRAP on 12-26 at 11:33:54, 80 seconds after it started. `cli/src/pages.ts` started the next one in the same second.
2. A closed page ends with `Target.disposeBrowserContext` alone. Chrome crashes about a minute after a context ends with a hidden tab still in it.

**Root cause:** `Tab.close` leaves the end of the tab to the end of its context, and nothing ever closes the tab itself.
**Also causes:** nothing else. No other project's code makes or ends a browser context.
**Proof:** on the Mac Studio, a hidden tab whose context alone was ended crashed Chrome in 8 of 8 runs, 62 to 74 seconds later. With the tab closed first, Chrome lived on in 2 of 2.
**Decided by:** cmod-claude-code's orchestrator.

## Why

Jordan sits down to a Mac with no crash windows from this browser, and a page he uses keeps its state.

## Goal

none

## Current state

Each page that closes ends the browser a minute later, unless the browser closed first.

## Solution

`Tab.close` closes its tab, and then ends the tab's context.

## User's perspective

The crash windows of this browser stop. Pages look and work as before.

## UX

none

## Architecture

- `cli/src/browser.ts`
  - `Tab.close()`
    - `Target.closeTarget` (new)
    - `Target.disposeBrowserContext`

1. **One Precedent?** Yes, the module's own.
2. **Does it still hold for the whole system?** Yes.
3. **What does the work need from first principles?** Whoever makes a tab closes it.
4. **Does today's Architecture support that?** Yes. `open` makes the tab and the context, so `close` ends both.
5. **One simple call?** Yes, `Tab.close()`, as today.

Cost: one more call to the browser for each closed page.

The tab stays hidden, because agent-browser does nothing else for 5 seconds for each tab it sees on a Mac.

## cmod-claude-code, `cli/`

### Capabilities

No line changes.

### Precedent

No change.

### API

No call of `Module.md` changes.

### Depends on

Nothing new.

## Related work

Decisions: none.
Designs: none.
Other projects: dotfiles owns the crashes of the browsers agents test with.

## Overlaps

none

## Verification

- `startBrowser` opens five pages and closes four. The fifth still answers 85 seconds later, and the browser never ended. Before the fix Chrome crashed 62 to 74 seconds after a close.
- A page draws as many pictures in 3 seconds after three others closed as before.
- `bun test ./cli/tests/pages.test.ts` passes.

The suite gets no test of its own for this, because Chrome takes over a minute to crash, and the test would spend that minute on every run.

Undo: revert the one commit.

## Done when

- The browser lives 85 seconds after a page closes.

The release that ships it checks that a day on Jordan's Mac brings no new report of this crash.

## Revisions

1. The first.
