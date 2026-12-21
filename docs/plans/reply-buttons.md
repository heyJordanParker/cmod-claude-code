# A button in a session's reply sends its label as the next prompt

## Problem
Jordan in #th_yk5vrwz6xxs5-2o6mpj: "we need those in both the browser app AND claude code (right now at least)". src/replies/emphasis.ts draws mark, kbd, ins, del, small, progress, and icon in a session's replies and leaves any other tag as typed text, so an agent's <button>Approve</button> shows as the raw tag and Jordan types the answer himself.

## Modules
- cmod-claude-code's reply styling (src/replies/). No Module.md change.
  - Capabilities: the emphasis line, src/replies/emphasis.ts.
  - Depends on: @cmodjs/core's Button element, the session's prompt.submit, sessions.current.onPrompt, and state.session, all in the core the mod builds on.
Overlaps: the browser app draws the same tag in its own client (#th_yk5vrwz6xxs5, cmod-web-ui's). Each app draws its own, and nothing goes into cmod.

## Capability changes
```diff
- - A person sees <mark>, <kbd>, <ins>, <del>, <small>, <progress>, and <icon> in a reply drawn as pills, keys, text, bars, and glyphs (src/replies/emphasis.ts).
+ - A person sees <mark>, <kbd>, <ins>, <del>, <small>, <progress>, and <icon> in a reply drawn as pills, keys, text, bars, and glyphs, and presses a <button> to send its label as the next prompt (src/replies/emphasis.ts).
```

## UX changes
cmod-claude-code has no UX.md. The interaction:
1. In a session's reply, <button>Approve</button> draws as a Claude Code Button labeled Approve, inline where the tag stands, the same element as a code block's Copy. Several draw side by side.
2. A click sends Approve to that session as the person's own prompt. It never writes the prompt box: a draft Jordan is typing stays in the box, untouched, and he sends it himself later.
3. A click while a turn runs waits, and Approve starts the next turn once the session is idle.
4. A reply's buttons stay live until the session's next prompt, whether typed, pressed, or a message from another session. Then they draw as plain text: the pressed one as "✓ Approve", the others dim, and none presses. A click closes its reply at once, so a double click sends once.

## Precedent
Slack's message buttons: a button answers the message once, and the message then shows the answer in place of live buttons. The local one is the code block's Copy button in src/replies/code.ts, a Button inside a style's render whose onPress calls the session through engineOf(mod).claude, and the details block in src/replies/blocks.ts, which keys its open state by the reply's id.

## Architecture
1. emphasis.ts's tag patterns add button beside mark and kbd, so a paragraph holding one takes the styled path.
2. segmentsOf turns <button>label</button> into a segment whose element is Button({ key: 'button:<label>', label, onPress }), with its text the label's cells so a line wraps as it draws. The Paragraph style passes its row id, the reply's, so each button knows its reply.
3. The press calls engineOf(mod).claude.prompt.submit({ text: label, asUser: true, consent: 'Pressed <label>' }). Claude Code's own docs for prompt.submit: asUser reads the text as the person's words, consent makes a press on the plugin's element start a turn that counts as the person's, and the default wait holds it until idle. It submits its own text, separate from the box that prompt.fill and prompt.read reach.
4. mod.state.session.buttons maps a reply id to the label pressed, or null once closed unpressed. A press sets its label. sessions.current.onPrompt closes every reply whose buttons drew. state.session comes back on --resume, so a reply closed before a resume stays closed.
5. asMarkdown, where a table falls back, writes a button as its plain label.
6. Tests in tests/replies.test.ts: a reply with two buttons draws both and no raw tag; a press submits Approve with asUser and consent; after a press or a prompt the buttons draw as text with the pressed one marked; a second press sends nothing; a reply with no button draws as before.
7. Release as one cmod-claude-code version.

## Verification
In a hidden tuistory Claude Code session I start on the release, a prompt makes the agent answer with <button>Approve</button> <button>Hold</button>. I type a draft in the box without Enter, then click Approve. The screenshots show two buttons and no tag text, the draft still in the box after the click, a turn whose prompt is Approve (cmod sessions read messages shows it), and the reply's buttons drawn as "✓ Approve" and a dim Hold. The session is ended and deleted.

## Done when
In Claude Code, a reply holding <button>Approve</button> draws an Approve button, a mouse click on it sends Approve as the next prompt to that session and leaves the prompt box as it was, and the reply's other text draws as today.
