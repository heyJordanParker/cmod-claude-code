# How a page runs in a terminal

The build of [design.md](design.md) follows this.

## What was tried in a real Claude Code session

- Claude Code swaps a picture that a reply's style drew, with no redraw of the reply.
- The layer over the picture tells the mod each press, release, and letter, and the place it is drawn in. The mod needs that place for the swap.
- Claude Code tells which rows of a reply are on the screen, again at each scroll.
- A letter typed after a press on the layer went to the prompt. After a press on a field it went to the field, and stayed there after a press on the layer. Once the field's region was replaced, or after Escape, it went to the prompt.
- In a session nobody touched for 65 seconds, a redraw asked every 5 seconds came every 5 seconds.

## When a page runs

| The page | Runs |
| --- | --- |
| its reply is on the screen, and a person can see the session | yes, however long nobody touches it |
| scrolled away, or in a session nobody can see, never used | closed, its last picture stays. It opens again on return |
| scrolled away, or in a session nobody can see, used | paused: no pictures are taken, and what was set stays |
| its session ended | closed |

cmod tells whether a person can see the session, from what Herdr and the web app show. In a terminal that tells cmod nothing, a session counts as seen.

A new version is drawn at once in a session a person can see. The mod swaps the picture, or asks Claude Code itself for the redraw when the height changes, so cmod's one beat a minute for resting sessions does not hold it.

## Who has the keys

Claude Code gives the keys to a pressed region that listens for them, and leaves them there until Escape. So the layer over the picture listens for no key, and each text field of the page has a small region of its own that does. The program sends the place of each field with the picture.

| The person | The keys go to |
| --- | --- |
| presses a button, a filter, or a chart | the prompt, as before |
| presses a text field | that field, which shows its ring and cursor |
| then presses anything else in the page | the prompt. The mod replaces the field's region, and Claude Code hands the keys back |
| then presses Escape | the prompt. Claude Code tells no mod of this Escape. So while a field has its ring, the mod reads the prompt's text once a second, and the ring goes when it changed. No key waits on the mod |
| answers from the page, by a button or by Enter in a field | the prompt, the same way |

## How many pictures a session gets

The program holds the limit, because typing slows with the amount of picture in one session:

- one a second for all its pages together, and only when one changed
- up to 5 a second for the page the person works in, and the last change always comes
- about 15 a second at half the sharpness during a drag, and a sharp one 0.2 s after it ends
- a picture over 1 MB goes out at half the sharpness, because Claude Code draws at most 2 MB in one reply

## What it costs

Measured on Jordan's Mac at a load of 85 to 290:

| What | Cost |
| --- | --- |
| the browser starts, for the first page | 1.6 to 5 s |
| the browser closes, 30 s after the last page | 5 to 12 s, which nobody waits for |
| a page opens | 0.3 to 1.3 s |
| one page on the screen | 110 MB, 5% of a core |
| ten pages on the screen | 419 MB, 18% of a core |
| a used page, paused | about 15 MB |
| typing beside a page, in five terminals | the slowest 5% of keys take 6 to 11 ms, and 5 to 10 ms with no page |
| a picture of a page | 16 to 66 ms, slowest 312 ms |

## What a page can reach

Public addresses only. The browser sends everything through the program's proxy, which looks the name up, refuses each private address, and connects to the address it checked. In a trial, a page's requests to this Mac and to the home network never arrived, and a public picture loaded. Each page has a browser context of its own, so no page reads another's data, and agent-browser deletes the browser's folder when it ends.

## The size of a page

It is 80 columns wide, or the reply's width when that is less, and as tall as its content. Claude Code draws a picture of at most 255 rows, so a longer page is cut there, and full screen shows all of it.

## How it compares with terminal-browser

| terminal-browser | This mod |
| --- | --- |
| a headless Chromium draws the page | agent-browser's browser, headless |
| its Claude Code plugin draws an `Image` and swaps it in place | the same |
| the terminal's mouse and keys are played into the page | the same |
| pictures go by a shared memory name | as bytes, because Herdr reads no shared memory |
| a pane | a line of a reply, as Jordan asked |

The proxy copies Stripe's Smokescreen, which keeps what a company runs for others away from its own network.

## The checks

- `bun test cli/tests/pages.test.ts`, with a real headless browser: a press reaches the page's button. A filter set before `leave` is still set after it, and a page never used is closed. A killed browser opens each page again. The browser ends 30 seconds after the last page, because agent-browser takes 5 seconds to close it, and a page scrolled away and back would wait.
- The same file: a page asks for `127.0.0.1`, `localhost`, `[::1]`, a private address, a public name that points to one, and a WebSocket. A server on this computer hears none of them.
- The same file: a page that changes 60 times a second gives its session at most one picture a second, 5 while used, and none when nothing changed.
- `bun test tests/artifacts.test.ts`: a reply draws the artifacts it places and none from a code block, a new version redraws, a read that fails shows one line, and Retry reads again. A page's button fills the prompt and sends nothing.
- The same file: letters go to the prompt after a button, a filter, an answer, and Escape, and to a field only after a press on it. A page keeps changing with no touch, and stops in a session nobody can see.
- `bun run speed`: a reply with no artifact draws as fast as today.
- In a hidden Claude Code session: the page in dark and in light, typing beside it with one and with two terminals, and a letter and a drag timed inside it. The screenshots are compared with the four approved pictures.
- After the release, in Herdr's own window on Jordan's Mac: a letter and a drag timed, before he is told it is done.
