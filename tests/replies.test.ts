import { expect, spyOn, test } from 'bun:test'
import { agents, BelowPrompt, MailId, Prompt, Reply, SessionId, type AgentDefinition } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf, storeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { elements, findElement, rowsOf } from '../node_modules/@cmodjs/core/testing/fake-elements.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { claudeCodeHarness } from '../node_modules/@cmodjs/core/records.js'
import { cmodClaudeCode } from '../src/mod.js'

const store = '/test/home/.local/share/cmod'

const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'

const png = { data: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwHwyBDAAZ7AT8f0/MewAAAABJRU5ErkJggg==', width: 2, height: 1 }

const pictures = { name: 'cmod-claude-code/Pictures', mod: 'cmod-claude-code', program: 'cmod-claude-code', methods: { png: (picture: string) => (picture === webp ? png : null) } } as const

const auditor = { id: SessionId.parse('8e6bec5f-5eb4-4398-a2f7-f0c19ab73f82'), title: 'Independent orchestration audit', project: '/work/app', cwd: '/work/app', model: 'claude-opus-5-5', harness: claudeCodeHarness, isHeadless: false, metadata: {}, startedAt: '', lastAt: '', isRunning: true, agentType: 'cto' }

test("another session's message draws as one line: its agent as a badge, its title, and the start of what it says", async () => {
  const tested = testMod(cmodClaudeCode, { sessions: [auditor] })
  const message = { text: 'The audit is written to **2026-11-29T2250Z.md**.\n\n# Top findings', origin: { kind: 'peer' }, from: { name: auditor.title }, isExpanded: false } as const
  await tested.lines(Prompt, message as never)
  await tested.settle()

  expect(await tested.lines(Prompt, message as never)).toEqual([' Independent orchestration audit  · The audit is written to 2026-11-29T2250Z.md.'])
})

test("a message cmod delivers draws as the same one line: the sender's agent as a badge, its title, and the message's first line", async () => {
  const tested = testMod(cmodClaudeCode, { sessions: [auditor] })
  const mail = { text: 'Message 17880 from Independent orchestration audit (8e6bec5f): The audit is written to 2026-11-29T2250Z.md.', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false } as const
  await tested.lines(Prompt, mail as never)
  await tested.settle()

  expect(await tested.lines(Prompt, mail as never)).toEqual([' Independent orchestration audit  · The audit is written to 2026-11-29T2250Z.md.'])
  expect(await tested.lines(Prompt, { ...mail, text: 'Message 17881: the deploy bounced' } as never)).toEqual(['Message 17881 · the deploy bounced'])
})

test("a Board post that wakes the session draws as the same one line: the poster's badge, its channel, and the post's first line", async () => {
  const tested = testMod(cmodClaudeCode, { sessions: [auditor] })
  const bySession = { text: 'Message 25581 from Independent orchestration audit (8e6bec5f) in #loops: The audit is written.', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false } as const
  const byPerson = { ...bySession, text: 'Message 25580 from jordan in #loops: Timer fired: time to check back.' } as const
  await tested.lines(Prompt, bySession as never)
  await tested.settle()

  expect(await tested.lines(Prompt, bySession as never)).toEqual([' Independent orchestration audit  in #loops · The audit is written.'])
  expect(await tested.lines(Prompt, byPerson as never)).toEqual(['jordan in #loops · Timer fired: time to check back.'])
})

test("a prompt another mod delivers draws as the same one line: the mod's badge with its icon in its color, and the prompt's first line", async () => {
  const tested = testMod(cmodClaudeCode, {
    
    files: {
      [`${store}/records/inbox.json`]: JSON.stringify({ name: 'inbox', version: '1.0.0', root: '/plugins/inbox', installedAt: '', scriptsSha256: '', uninstall: null, program: null, keys: {} }),
      '/plugins/inbox/package.json': JSON.stringify({ cmod: { icon: 'check', color: 'cyan' } }),
    },
  })
  const prompt = { text: 'Inbox: the user approved the proposal "Badge icons".\n\nBuild it now.', origin: { kind: 'plugin', name: 'inbox' }, isExpanded: false } as const
  await tested.lines(Prompt, prompt as never)
  await tested.settle()

  expect(await tested.lines(Prompt, prompt as never)).toEqual([' ✓ inbox  · Inbox: the user approved the proposal "Badge icons".'])
})

test("a Board post that reaches the session as a message from its poster draws as the poster's badge, its channel, and the post's first line, past the notice Claude Code appends", async () => {
  const { agentType: _agentType, ...plain } = auditor
  const tested = testMod(cmodClaudeCode, { sessions: [plain] })
  const event = { type: 'message.posted', message: { id: 'thread-2', channel: 'loops', text: 'Timer fired: time to check back.\n\nMore below.', author: { kind: 'agent', handle: 'a1b2c3d4', name: auditor.title, avatar: null } } }
  const notice = '\n\n<artifact-content-authored-by-others/>\nThe session that sent this message has handled Artifact content written by people other than you.'
  const message = { text: `<board-event>${JSON.stringify(event)}</board-event>${notice}`, origin: { kind: 'peer' }, from: { name: auditor.title }, isExpanded: false } as const
  await tested.lines(Prompt, message as never)
  await tested.settle()

  expect(await tested.lines(Prompt, message as never)).toEqual([' Independent orchestration audit  in #loops · Timer fired: time to check back.'])
})

test("a Board event that is not a post draws as a sentence that names its thread, and a link in a post as its text", async () => {
  const { agentType: _agentType, ...plain } = auditor
  const tested = testMod(cmodClaudeCode, { sessions: [plain] })
  const drawn = async (type: string, text: string) => {
    const event = { type, payload: { id: 'thread-2', thread: 'thread-2' }, message: { id: 'thread-2', channel: 'loops', text, author: { kind: 'agent', handle: 'a1b2c3d4', name: auditor.title, avatar: null } }, actor: { id: 'board', kind: 'system', handle: 'board', name: 'Board', avatar: null } }
    const prompt = { text: `<board-event>${JSON.stringify(event)}</board-event>`, origin: { kind: 'peer' }, from: { name: auditor.title }, isExpanded: false } as const
    await tested.lines(Prompt, prompt as never)
    await tested.settle()
    return tested.lines(Prompt, prompt as never)
  }

  expect(await drawn('task.ready', '# Fix the build\n\nSource: the run')).toEqual([' Independent orchestration audit  in #loops · Fix the build is ready for you'])
  expect(await drawn('message.posted', '[Revision 4](https://example.com/commit/abcdef12) is up')).toEqual([' Independent orchestration audit  in #loops · Revision 4 is up'])
})

test("a sender cmod finds no agent for draws with no badge, and the person's own prompt draws as Claude Code draws it", async () => {
  const { agentType: _agentType, ...plain } = auditor
  const tested = testMod(cmodClaudeCode, { sessions: [plain] })
  const message = { text: 'Ready.', origin: { kind: 'peer' }, from: { name: auditor.title }, isExpanded: false } as const
  await tested.lines(Prompt, message as never)
  await tested.settle()

  expect(await tested.lines(Prompt, message as never)).toEqual([' Independent orchestration audit  · Ready.'])
  expect((await tested.lines(Prompt, { text: 'Ship it', origin: { kind: 'composer' }, isExpanded: false } as never))[0]).toBe('UserMessage')
})


const agentFiles = {
  '/test/home/.agents/agents/cto.md': '---\nname: cto\ndescription: Leads.\ncolor: orange\nicon: crown\n---\nYou lead.',
  '/work/app/.agents/agents/php-builder/AGENT.md': '---\nname: php-builder\ndescription: Builds.\ncolor: cyan\nicon: wrench\n---\nYou build.',
  '/test/home/.agents/agents/debugger.md': '---\nname: debugger\ndescription: Debugs.\ncolor: magenta\n---\nYou debug.',
  '/test/home/.agents/agents/plain.md': '---\nname: plain\ndescription: Works.\nicon: ⚗\n---\nNo color.',
}

const poteto: AgentDefinition = { name: 'pstack:poteto-agent', description: '', roles: [], instructions: '', model: null, effort: null, color: { name: 'purple' }, tools: null, settings: { icon: 'unknown-shape' } }

test("an agent's badge takes the session's /color, else the color cmod's agent list gives it, else none, and the icon that list gives it", async () => {
  const { agentLook } = await import('../src/replies/agents.js')
  const tested = testMod(cmodClaudeCode, { files: agentFiles })
  await tested.start()
  await agents.register([poteto])
  const lookOf = (session: { readonly agentType?: string; readonly color?: string }) => agentLook({ project: '/work/app', ...session })

  expect(await Promise.all([lookOf({ agentType: 'cto' }), lookOf({ agentType: 'cto', color: 'green' }), lookOf({ agentType: 'php-builder' }), lookOf({ agentType: 'debugger' }), lookOf({ agentType: 'pstack:poteto-agent' }), lookOf({ agentType: 'plain' }), lookOf({ agentType: 'general-purpose' }), lookOf({})])).toEqual([
    { name: 'cto', color: 'orange_FOR_SUBAGENTS_ONLY', icon: 'crown' },
    { name: 'cto', color: 'green_FOR_SUBAGENTS_ONLY', icon: 'crown' },
    { name: 'php-builder', color: 'cyan_FOR_SUBAGENTS_ONLY', icon: 'wrench' },
    { name: 'debugger', color: 'magenta' },
    { name: 'pstack:poteto-agent', color: 'purple_FOR_SUBAGENTS_ONLY', icon: 'unknown-shape' },
    { name: 'plain', color: 'inactive', icon: '⚗' },
    { name: 'general-purpose', color: 'inactive' },
    undefined,
  ])
})

const startedAsCto = async (options: Parameters<typeof testMod>[1] = {}) => {
  const tested = testMod(cmodClaudeCode, { files: agentFiles, ...options })
  tested.fakes.session.info = async () => ({ transcriptPath: '/test/transcripts/test-session.jsonl', agentType: 'cto' })
  await tested.start()
  await tested.settle()
  return tested
}

test("the agent below the prompt shows its name while cmod does not answer, and its icon once an ask is answered", async () => {
  const get = spyOn(agents, 'get').mockRejectedValue(new Error('cmod serve is not running'))
  const tested = await startedAsCto()
  const down = (await tested.lines(BelowPrompt)).join('\n')
  get.mockRestore()
  await tested.add({ type: Prompt, text: 'Hello' })
  await tested.settle()

  expect(down).toContain('agent  cto')
  expect((await tested.lines(BelowPrompt)).join('\n')).toContain('agent  ♛ cto')
})

test("the agent below the prompt keeps its badge while cmod does not answer, and takes a change cmod never told at the next prompt", async () => {
  const tested = await startedAsCto()
  const get = spyOn(agents, 'get').mockRejectedValue(new Error('cmod serve is not running'))
  await tested.add({ type: Prompt, text: 'Hello' })
  await tested.settle()
  const down = (await tested.lines(BelowPrompt)).join('\n')
  get.mockRestore()
  const changed = spyOn(agents, 'get').mockResolvedValue({ ...(await agents.get('cto', null)), settings: { icon: 'bug' } } as never)
  await tested.add({ type: Prompt, text: 'Hello again' })
  await tested.settle()
  const after = (await tested.lines(BelowPrompt)).join('\n')
  changed.mockRestore()

  expect(down).toContain('agent  ♛ cto')
  expect(after).toContain('cto')
  expect(after).not.toContain('♛')
})

test("the agent a session runs as shows as a widget, the label agent then its badge, as recall and role label theirs, and a session that runs as none shows no widget", async () => {
  const tested = testMod(cmodClaudeCode, { files: agentFiles })
  tested.fakes.session.info = async () => ({ transcriptPath: '/test/transcripts/test-session.jsonl', agentType: 'cto' })
  await tested.start()
  await tested.settle()
  const shown = await tested.lines(BelowPrompt)

  const plain = testMod(cmodClaudeCode, { files: agentFiles })
  await plain.start()
  await plain.settle()

  expect(shown.join('\n')).toContain('agent  ♛ cto')
  expect(shown.join('\n')).not.toContain('agent:')
  expect((await plain.lines(BelowPrompt)).join('')).not.toContain('agent')
})

test("a message's badge carries its agent's icon, and an icon name cmod does not know draws no icon", async () => {
  const tested = testMod(cmodClaudeCode, { files: agentFiles, sessions: [auditor, { ...auditor, id: SessionId.parse('8e6bec5f-5eb4-4398-a2f7-f0c19ab73f83'), title: 'Worker', agentType: 'pstack:poteto-agent' }] })
  await tested.start()
  await agents.register([poteto])
  const from = (name: string) => ({ text: 'Ready.', origin: { kind: 'peer' }, from: { name }, isExpanded: false }) as const
  await tested.lines(Prompt, from(auditor.title) as never)
  await tested.settle()

  expect(await tested.lines(Prompt, from(auditor.title) as never)).toEqual([' ♛ Independent orchestration audit  · Ready.'])
  expect(await tested.lines(Prompt, from('Worker') as never)).toEqual([' Worker  · Ready.'])
})

test("a message row draws its sender as one badge: the agent type's color and icon with the session's own title, or a neutral badge without a type", async () => {
  const { agentType: _agentType, ...untyped } = auditor
  const tested = testMod(cmodClaudeCode, {
    files: agentFiles,
    sessions: [
      { ...auditor, title: 'planner' },
      { ...untyped, id: SessionId.parse('8e6bec5f-5eb4-4398-a2f7-f0c19ab73f84'), title: 'scribe' },
    ],
  })
  const mail = (from: string) => ({ text: `Message 1 from ${from} (8e6bec5f): Ready.`, origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false }) as const
  await tested.lines(Prompt, mail('planner') as never)
  await tested.settle()

  expect(await tested.lines(Prompt, mail('planner') as never)).toEqual([' ♛ planner  · Ready.'])
  expect(await tested.lines(Prompt, mail('scribe') as never)).toEqual([' scribe  · Ready.'])
})

test('a message from another session draws its sender as one badge whatever origin Claude Code stamped on it', async () => {
  const tested = testMod(cmodClaudeCode, { files: agentFiles, sessions: [{ ...auditor, title: 'planner' }] })
  const peer = (kind: string) => ({ text: 'Ready.', origin: { kind }, from: { name: 'planner' }, isExpanded: false }) as const
  await tested.lines(Prompt, peer('peer') as never)
  await tested.settle()

  const rows = await Promise.all(['peer', 'peer-send-message', 'unclassified', 'projects-relay', 'coordinator'].map(async (kind) => (await tested.lines(Prompt, peer(kind) as never))[0]))

  expect(rows).toEqual(Array.from({ length: 5 }, () => ' ♛ planner  · Ready.'))
})

test('a code span and a status pill copy back as written: their spaces are spaces, never no-break spaces', async () => {
  const tested = testMod(cmodClaudeCode)

  const lines = await tested.lines(Reply, { text: 'Run `ssh root@5.161.76.71 rm /home/web/.git-credentials` when it is <mark>Needs you</mark>.' } as never)

  expect(lines.join('\n')).not.toContain('\u00a0')
  expect(lines).toContain('Run  ssh root@5.161.76.71 rm /home/web/.git-credentials  when it is  Needs you .')
})

test('a reply paragraph draws <mark> as a pill, <kbd> as a key, and <ins>, <del>, and <small> as their text, with the markdown around them kept', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: 'The deploy is <mark>Done</mark>. Press <kbd>ctrl o</kbd> for **all** of it: <ins>new</ins>, <del>old</del>, <small>an aside</small>.' } as never)).toEqual([
    '',
    `The deploy is  Done . Press  ctrl o  for all of it: new, old, an aside.`,
  ])
})

test("a <mark>'s word picks its color, as pi-emphasis's pill words do, and its class names one outright", async () => {
  const { toneOf } = await import('../src/replies/emphasis.js')

  expect([toneOf('Passed 12/12'), toneOf('Failed: 3 tests'), toneOf('  needs   YOU '), toneOf('Costs money'), toneOf('Donezo'), toneOf('Ready', 'class="danger"')]).toEqual(['success', 'danger', 'warning', 'danger', 'info', 'danger'])
})

test('a list draws each item with its tags, and a tag inside a code span stays as typed', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '- Parser <mark>Fixed</mark>\n- Docs <mark>Stale</mark>\n  - Write `<mark>Done</mark>` for a pill' } as never)).toEqual([
    '',
    `– Parser  Fixed`,
    `– Docs  Stale`,
    `  └── Write  <mark>Done</mark>  for a pill`,
  ])
})

test('a task list draws a box for each item, checked when done, and a bullet as a dash', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '- [x] Badge color\n- [ ] Callouts\n- Headings' } as never)).toEqual(['', '☑ Badge color', '☐ Callouts', '– Headings'])
})

test("a task list draws Nerd Font circles and a bullet the same set's dash, in a terminal with Nerd Font symbols", async () => {
  const tested = testMod(cmodClaudeCode, { files: { [`${store}/preferences.json`]: '{ "roundsBarEnds": true }' } })
  await tested.start()
  await tested.settle()

  expect(await tested.lines(Reply, { text: '- [x] Badge color\n- [ ] Callouts\n- Headings' } as never)).toEqual(['', '\u{F0133}  Badge color', '\u{F0130}  Callouts', '\u{F0374}  Headings'])
})

test('a paragraph with a link and inline code draws the link as a link and the code as a chip', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: 'Run `cmod sessions list` from [the docs](https://claudemodmanager.com).' } as never)).toEqual(['', `Run  cmod sessions list  from the docs.`])
})

test('a <header> takes its banner color from its style, one of a few dim HTML colors', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '<header style="background: midnightblue">Release 8.14.1</header>' } as never)).toEqual(['', '', '  Release 8.14.1', ''])
})

test('each heading level draws apart: H1 between two rules, H2 over one, H3 with a rule after it, and H4 on its own', async () => {
  const tested = testMod(cmodClaudeCode)
  const rule = (character: string) => character.repeat(80)

  expect(await tested.lines(Reply, { text: '# Release 8.14.0' } as never)).toEqual(['', rule('━'), 'Release 8.14.0', rule('━')])
  expect(await tested.lines(Reply, { text: '## What changed' } as never)).toEqual(['', 'What changed', rule('━')])
  expect(await tested.lines(Reply, { text: '### Where the color comes from' } as never)).toEqual(['', `Where the color comes from ${'─'.repeat(53)}`])
  expect(await tested.lines(Reply, { text: '#### Plugin agents' } as never)).toEqual(['', 'Plugin agents'])
})

test('a <header> draws as a banner with room around its text, and --- as a rule across the reply', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '<header>Release **8.14.0**</header>' } as never)).toEqual(['', '', '  Release 8.14.0', ''])
  expect(await tested.lines(Reply, { text: '---' } as never)).toEqual(['', '─'.repeat(80)])
})

test('a quote draws behind a bar in italics, and a closing <cite> names who said it under the quote', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: "> waits should be until the current tool call ends, not 'turn'\n> <cite>you, 11-29</cite>" } as never)).toEqual(['', "▌ waits should be until the current tool call ends, not 'turn'", '▌ you, 11-29'])
  expect(await tested.lines(Reply, { text: '> one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' } as never, )).toEqual([
    '',
    '▌ one two three four five six seven eight nine ten eleven twelve thirteen',
    '▌ fourteen fifteen',
  ])
})

test('a diff fence drawn as a tree marks each row by what it means, and lines up every note in one column', async () => {
  const tested = testMod(cmodClaudeCode)
  const tree = [
    '```diff',
    '  src/',
    '  ├── messages.ts',
    '- │   ├── badgeColor(agent): ThemeKey',
    "+ │   ├── senderColor(configRoot, session)  <- the agent's own color",
    '  │   └── messageRows(mod)',
    '+ └── callouts.ts  <- draws > [!NOTE] blocks',
    '```',
  ].join('\n')

  expect(await tested.lines(Reply, { text: tree } as never)).toEqual([
    '',
    `${' '.repeat(75)}Copy`,
    '  src/',
    '  ├── messages.ts',
    '- │   ├── badgeColor(agent): ThemeKey',
    "+ │   ├── senderColor(configRoot, session)  <- the agent's own color",
    '  │   └── messageRows(mod)',
    `+ └── callouts.ts${' '.repeat(27)}<- draws > [!NOTE] blocks`,
  ])
})

test('a code block draws its title and language over its code, and a diff fence with a lang marks each changed line and its note', async () => {
  const tested = testMod(cmodClaudeCode)
  const diff = ['```diff lang="ts" title="src/messages.ts"', '- const color = badgeColors[hashOf(agent) % 8]', '+ const color = session.color ?? definedColor(folders, name)  <- own color', '  return `${color}_FOR_SUBAGENTS_ONLY`', '```'].join('\n')

  expect(await tested.lines(Reply, { text: diff } as never)).toEqual([
    '',
    ` src/messages.ts${' '.repeat(51)}ts Open Copy`,
    '',
    ' - const color = badgeColors[hashOf(agent) % 8]',
    ' + const color = session.color ?? definedColor(folders, name)  <- own color',
    '   return `${color}_FOR_SUBAGENTS_ONLY`',
    '',
  ])
  expect(await tested.lines(Reply, { text: '```ts\nconst a = 1\n```' } as never)).toEqual(['', `${' '.repeat(72)}ts Copy`, '', ' const a = 1', ''])
})

test('a file a reply names alone on its line draws there: an image as the picture, a text file as its text, and a file cmod cannot show as its name with the command that downloads it', async () => {
  const files: Readonly<Record<string, { name: string; type: string; data: string; size: number }>> = {
    '6649fe37-f01': { name: 'after.png', type: 'image/webp', data: webp, size: 42 },
    '6649fe37-f02': { name: 'run.log', type: 'text/plain', data: btoa('ran 12 tests\n'), size: 13 },
    '6649fe37-f03': { name: 'build.zip', type: 'application/zip', data: btoa('\0'.repeat(2048)), size: 2048 },
  }
  const download = (_as: string | null, id: string) => {
    const file = files[id]
    if (file === undefined) throw new Error(`attachment not found: ${id}`)
    return { id, name: file.name, type: file.type, size: file.size, data: file.data }
  }
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download } }, pictures] })
  const text = '![the fix](attachment:6649fe37-f01)\n\n[run.log](attachment:6649fe37-f02)\n\n[build.zip](attachment:6649fe37-f03)\n\n[gone](attachment:6649fe37-f04)'

  await tested.lines(Reply, { text } as never)
  await tested.settle()
  const drawn = await tested.lines(Reply, { text } as never)

  expect(drawn).toEqual([
    '',
    'the fix',
    'the fix · after.png · image/webp · 42 B',
    '',
    'run.log · text/plain · 13 B',
    `${' '.repeat(70)}text Copy`,
    '',
    ' ran 12 tests',
    '',
    '',
    '▤ build.zip · application/zip · 2 KB · cmod board download 6649fe37-f03',
    '',
    '⚠ gone: attachment not found: 6649fe37-f04',
  ])
})

test('a markdown file a reply names draws its styled text, beside a second file in the same reply', async () => {
  const files: Readonly<Record<string, { name: string; type: string; text: string }>> = {
    '6649fe37-f05': { name: 'reply.md', type: 'text/markdown', text: 'The parser <mark>Passed</mark>.\n\n```ts\nconst a = 1\n```\n' },
    '6649fe37-f06': { name: 'run.log', type: 'text/plain', text: 'ran 12 tests\n' },
  }
  const download = (_as: string | null, id: string) => {
    const file = files[id]
    if (file === undefined) throw new Error(`attachment not found: ${id}`)
    return { id, name: file.name, type: file.type, size: file.text.length, data: btoa(file.text) }
  }
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download } }] })
  const text = 'Before.\n\n[reply.md](attachment:6649fe37-f05)\n\n[run.log](attachment:6649fe37-f06)'

  await tested.lines(Reply, { text } as never)
  await tested.settle()

  expect(await tested.lines(Reply, { text } as never)).toEqual([
    'AssistantMessage',
    '  text: "Before."',
    '',
    'reply.md · text/markdown · 55 B',
    'The parser  Passed .',
    '',
    `${' '.repeat(72)}ts Copy`,
    '',
    ' const a = 1',
    '',
    '',
    'run.log · text/plain · 13 B',
    `${' '.repeat(70)}text Copy`,
    '',
    ' ran 12 tests',
    '',
  ])
})

test("a callout draws its type's title in a box of its color, and a type cmod does not know draws as a note with its own name", async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '> [!WARNING]\n> The release deletes the index.' } as never)).toEqual(['', '╭──────────────────────────────────────────────────────────────────────────────╮', '│ Warning                                                                      │', '│ The release deletes the index.                                               │', '╰──────────────────────────────────────────────────────────────────────────────╯'])
  expect(await tested.lines(Reply, { text: '> [!tip] Faster reviews\n> Open it with ctrl+o.' } as never)).toEqual(['', '╭──────────────────────────────────────────────────────────────────────────────╮', '│ Faster reviews                                                               │', '│ Open it with ctrl+o.                                                         │', '╰──────────────────────────────────────────────────────────────────────────────╯'])
  expect(await tested.lines(Reply, { text: '> [!plan]\n> Ship it.' } as never)).toEqual(['', '╭──────────────────────────────────────────────────────────────────────────────╮', '│ Plan                                                                         │', '│ Ship it.                                                                     │', '╰──────────────────────────────────────────────────────────────────────────────╯'])
})

test('a callout, a quote, and a list item draw the blocks inside them with every style, so they nest', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '> [!NOTE] Deploy\n> The old site keeps serving. <mark>Verified</mark>\n>\n> - [x] settings load\n> - [ ] switch' } as never)).toEqual([
    '',
    '╭──────────────────────────────────────────────────────────────────────────────╮',
    '│ Deploy                                                                       │',
    '│ The old site keeps serving.  Verified                                        │',
    '│                                                                              │',
    '│ ☑ settings load                                                              │',
    '│ ☐ switch                                                                     │',
    '╰──────────────────────────────────────────────────────────────────────────────╯',
  ])
  expect(await tested.lines(Reply, { text: '> Ship it.\n>\n> > [!WARNING]\n> > Deletes the index.\n>\n> <cite>you</cite>' } as never)).toEqual([
    '',
    '▌ Ship it.',
    '▌',
    '▌ ╭────────────────────────────────────────────────────────────────────────────╮',
    '▌ │ Warning                                                                    │',
    '▌ │ Deletes the index.                                                         │',
    '▌ ╰────────────────────────────────────────────────────────────────────────────╯',
    '▌ you',
  ])
  expect(await tested.lines(Reply, { text: '- Run it:\n\n  > [!TIP]\n  > Faster.' } as never)).toEqual([
    '',
    '– Run it:',
    '  ╭────────────────────────────────────────────────────────────────────────────╮',
    '  │ Tip                                                                        │',
    '  │ Faster.                                                                    │',
    '  ╰────────────────────────────────────────────────────────────────────────────╯',
  ])
})

const inlineMarks: readonly { readonly source: string; readonly shown: string; readonly raw: readonly string[] }[] = [
  { source: '<mark>Verified</mark>', shown: 'Verified', raw: ['<mark', '</mark'] },
  { source: '<mark class="danger">Blocked</mark>', shown: 'Blocked', raw: ['<mark', 'class='] },
  { source: '<kbd>ctrl+o</kbd>', shown: 'ctrl+o', raw: ['<kbd', '</kbd'] },
  { source: '<del>11:00</del> <ins>12:00</ins>', shown: '11:00 12:00', raw: ['<del', '</del', '<ins', '</ins'] },
  { source: '<small>older builds</small>', shown: 'older builds', raw: ['<small', '</small'] },
  { source: '<icon name="check"/> fixed', shown: 'fixed', raw: ['<icon', 'name='] },
  { source: '`bun test` <ins>runs</ins>', shown: 'bun test', raw: ['`', '<ins'] },
  { source: '**bold** and *italic* <ins>now</ins>', shown: 'bold and italic now', raw: ['**', '*italic', '<ins'] },
  { source: '[the docs](https://cmod.dev/docs) <ins>moved</ins>', shown: 'the docs moved', raw: ['](', '[the', '<ins'] },
]

const inlineHolders: readonly { readonly name: string; readonly of: (inline: string) => string }[] = [
  { name: 'a paragraph', of: (inline) => `Now ${inline}.` },
  { name: 'a heading', of: (inline) => `## Now ${inline}` },
  { name: "a callout's title", of: (inline) => `> [!IMPORTANT] Now ${inline}.\n> Body.` },
  { name: "a callout's body", of: (inline) => `> [!NOTE]\n> Now ${inline}.` },
  { name: 'a quote', of: (inline) => `> Now ${inline}.` },
  { name: "a quote's source", of: (inline) => `> Ship it.\n>\n> <cite>Now ${inline}</cite>` },
  { name: 'a list item', of: (inline) => `- Now ${inline}.` },
  { name: 'a task item', of: (inline) => `- [ ] Now ${inline}.` },
  { name: 'an ordered item', of: (inline) => `1. Now ${inline}.` },
  { name: 'a subitem', of: (inline) => `- Parent\n  - Now ${inline}.` },
  { name: "a details' summary", of: (inline) => `<details><summary>Now ${inline}</summary>\n\nBody.\n\n</details>` },
  { name: "a details' body", of: (inline) => `<details open><summary>Evidence</summary>\n\nNow ${inline}.\n\n</details>` },
  { name: 'a header', of: (inline) => `<header>Now ${inline}</header>` },
  { name: 'a table cell', of: (inline) => `| Step | State |\n| --- | --- |\n| Now | ${inline} |` },
]

const blocks: readonly { readonly name: string; readonly source: string; readonly shown: readonly string[]; readonly raw: readonly string[] }[] = [
  { name: 'a paragraph with a mark', source: 'Deploy <mark>Passed</mark>', shown: ['Deploy', 'Passed'], raw: ['<mark'] },
  { name: 'a list', source: '- first\n  - second', shown: ['first', 'second'], raw: ['- first'] },
  { name: 'a task list', source: '- [x] built\n- [ ] shipped', shown: ['built', 'shipped'], raw: ['[x]', '[ ]'] },
  { name: 'a callout', source: '> [!WARNING] Careful\n> Deletes the index.', shown: ['Careful', 'Deletes the index.'], raw: ['[!WARNING]'] },
  { name: 'a quote', source: '> Ship it.', shown: ['Ship it.'], raw: ['> Ship'] },
  { name: 'a table', source: '| Step | State |\n| --- | --- |\n| build | <mark>Done</mark> |', shown: ['Step', 'build', 'Done'], raw: ['| ---', '|---', '<mark'] },
  { name: 'a details', source: '<details open><summary>Evidence</summary>\n\nRan the suite.\n\n</details>', shown: ['Evidence', 'Ran the suite.'], raw: ['<details', '<summary'] },
  { name: 'a heading', source: '### Results', shown: ['Results'], raw: ['###'] },
  { name: 'a header', source: '<header>Release 8.14.0</header>', shown: ['Release 8.14.0'], raw: ['<header'] },
  { name: 'a code block', source: '```ts title="src/a.ts"\nconst a = 1\n```', shown: ['const a = 1'], raw: ['```'] },
]

const containers: readonly { readonly name: string; readonly of: (block: string) => string }[] = [
  { name: 'a callout', of: (block) => `> [!NOTE] Holder\n${block.split('\n').map((line) => `> ${line}`).join('\n')}` },
  { name: 'a quote', of: (block) => `${block.split('\n').map((line) => `> ${line}`).join('\n')}` },
  { name: 'a list item', of: (block) => `- Holder\n\n${block.split('\n').map((line) => `  ${line}`).join('\n')}` },
  { name: "a details' body", of: (block) => `<details open><summary>Holder</summary>\n\n${block}\n\n</details>` },
]

// These two draw every pair of marks and blocks, which passes 5 s on a computer busy with other sessions.
const drawsEveryPairMs = 30_000

test('every inline mark draws styled inside every block that holds text', async () => {
  const tested = testMod(cmodClaudeCode)
  const failures: string[] = []
  for (const holder of inlineHolders) {
    for (const mark of inlineMarks) {
      const drawn = (await tested.lines(Reply, { text: holder.of(mark.source) } as never)).join('\n')
      const raw = mark.raw.filter((text) => drawn.includes(text))
      if (raw.length > 0 || !drawn.includes(mark.shown)) failures.push(`${mark.source} in ${holder.name}: ${raw.length > 0 ? `draws ${raw.join(' ')}` : `lacks ${mark.shown}`}`)
    }
  }
  expect(failures).toEqual([])
}, drawsEveryPairMs)

test('every block draws inside every block that holds blocks, and the chain nests to any depth', async () => {
  const tested = testMod(cmodClaudeCode)
  const failures: string[] = []
  const check = async (name: string, text: string, shown: readonly string[], raw: readonly string[]) => {
    const drawn = (await tested.lines(Reply, { text } as never)).join('\n')
    const left = raw.filter((each) => drawn.includes(each))
    const missing = shown.filter((each) => !drawn.includes(each))
    if (left.length > 0 || missing.length > 0) failures.push(`${name}: ${[...left.map((each) => `draws ${each}`), ...missing.map((each) => `lacks ${each}`)].join(', ')}`)
  }
  for (const container of containers) for (const block of blocks) await check(`${block.name} in ${container.name}`, container.of(block.source), block.shown, block.raw)
  for (const first of containers) {
    for (const second of containers) {
      for (const third of containers) await check(`<del> in ${third.name} in ${second.name} in ${first.name}`, first.of(second.of(third.of('Moved to <del>11:00</del> <ins>12:00</ins>.'))), ['Moved to', '11:00 12:00'], ['<del', '<ins', '[!NOTE]', '<details', '<summary'])
    }
  }
  expect(failures).toEqual([])
}, drawsEveryPairMs)

test('a reply draws neither a progress bar nor its tag, and keeps the count beside it', async () => {
  const bar = '<progress value="12" max="40" class="warning"></progress>'
  const { asMarkdown } = await import('../src/replies/emphasis.js')

  for (const text of [`Tests ${bar} 12/40`, `- Tests ${bar} 12/40`, `## Tests ${bar} 12/40`]) {
    const drawn = (await testMod(cmodClaudeCode).lines(Reply, { text } as never)).join('')
    expect(drawn).toContain('Tests 12/40')
    expect(drawn).not.toMatch(/[█<]/)
  }
  expect(asMarkdown(`| Tests ${bar} 12/40 |`)).toBe('| Tests 12/40 |')
})

test('a table with a tag draws through Claude Code with the tag turned into markdown, so no tag shows raw', async () => {
  const { asMarkdown } = await import('../src/replies/emphasis.js')

  expect(asMarkdown('| Step | State |\n| --- | --- |\n| Deploy | <mark>Done</mark> |')).toBe('| Step | State |\n| --- | --- |\n| Deploy | **Done** |')
  expect(asMarkdown('Press <kbd>ctrl+o</kbd>, <del>not</del> <ins>this</ins> `<mark>kept</mark>` <small>aside</small>')).toBe('Press `ctrl+o`, ~~not~~ this `<mark>kept</mark>` aside')
  expect(asMarkdown('| Member | Change |\n| --- | --- |\n| <del>`goal`</del> | <ins>`task`</ins> |')).toBe('| Member | Change |\n| --- | --- |\n| ~~`goal`~~ | `task` |')
})

async function pressDetails(tested: ReturnType<typeof testMod>, props: object, label: string) {
  const drawn = await tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId: 'msg_1', props, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  const button = findElement(drawn, 'Button', (key) => key.endsWith('details'))
  if (button === undefined || button['label'] !== label) throw new Error(`The reply draws no ${label} button.`)
  await (button['onPress'] as () => unknown)()
}

test('a details block draws its summary closed, opens to its body when pressed, and closes when pressed again, and an open one starts open', async () => {
  const tested = testMod(cmodClaudeCode)
  const reply = { text: 'Done.\n\n<details>\n<summary>Evidence</summary>\n\n- a\n\n- b\n</details>' }

  expect(await tested.lines(Reply, reply as never, 'msg_1')).toEqual(['AssistantMessage', '  text: "Done."', '', '▸ Evidence'])
  await pressDetails(tested, reply, '▸ Evidence')
  expect(await tested.lines(Reply, reply as never, 'msg_1')).toEqual(['AssistantMessage', '  text: "Done."', '', '▾ Evidence', '  – a', '  – b'])
  await pressDetails(tested, reply, '▾ Evidence')
  expect(await tested.lines(Reply, reply as never, 'msg_1')).toEqual(['AssistantMessage', '  text: "Done."', '', '▸ Evidence'])
  expect(await tested.lines(Reply, { text: '<details open>\n<summary>Evidence</summary>\n\nproof\n</details>' } as never, 'msg_2')).toEqual(['', '▾ Evidence', '  proof'])
})

type DrawnText = { readonly color?: string; readonly backgroundColor?: string; readonly bold?: true; readonly children?: unknown }

async function drawnTexts(tested: ReturnType<typeof testMod>, text: string): Promise<DrawnText[]> {
  const texts = spyOn(elements, 'Text')
  try {
    await tested.lines(Reply, { text } as never)
    return texts.mock.calls.map(([props]) => props as DrawnText)
  } finally {
    texts.mockRestore()
  }
}

async function inNerdFont() {
  const tested = testMod(cmodClaudeCode, { files: { [`${store}/preferences.json`]: '{ "roundsBarEnds": true }' } })
  await tested.start()
  await tested.settle()
  return tested
}

test('a badge with a Nerd Font draws round caps and no icon, and code and a key inside a badge keep their own chips', async () => {
  const tested = await inNerdFont()

  expect(await tested.lines(Reply, { text: 'Parser <mark>Done</mark>, deploy <mark>Needs you</mark>, odd <mark>Bananas</mark>' } as never)).toEqual(['', `Parser Done, deploy Needs you, odd Bananas`])
  expect(await tested.lines(Reply, { text: '<mark><icon name="star"/> Passed `12` <kbd>ctrl o</kbd> **all**</mark>' } as never)).toEqual(['', `Passed  12   ctrl o  all`])
  const texts = await drawnTexts(tested, 'Parser <mark>Done</mark>')
  expect(texts).toContainEqual({ color: 'success', children: '' })
  expect(texts).toContainEqual({ color: 'success', children: '' })
  expect(texts).toContainEqual({ bold: true, color: 'inverseText', backgroundColor: 'success', children: 'Done' })
  const composite = await drawnTexts(tested, '<mark>Failed `x` <kbd>ctrl</kbd> <del>old</del></mark>')
  expect(composite).toContainEqual({ color: 'permission', backgroundColor: 'userMessageBackground', children: ` x ` })
  expect(composite).toContainEqual({ bold: true, backgroundColor: 'subtle', children: 'ctrl' })
  expect(composite).toContainEqual(expect.objectContaining({ color: 'inverseText', backgroundColor: 'error', strikethrough: true, children: 'old' }))
})

test('a badge without a Nerd Font draws as a square chip with no icon, and still draws what it holds', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: 'Parser <mark>Done</mark>, deploy <mark>Needs you</mark> now' } as never)).toEqual(['', `Parser  Done , deploy  Needs you  now`])
  expect(await tested.lines(Reply, { text: '<mark>Failed `x` <icon name="x"/> <kbd>ctrl</kbd></mark> now' } as never)).toEqual(['', ` Failed  x   ctrl   now`])
})

test('an icon an agent wrote is left out, and the words around it read whole', async () => {
  const nerd = await inNerdFont()
  const plain = testMod(cmodClaudeCode)
  const cases = [
    ['Ship <icon name="check"/> and <icon name="x"></icon> and <icon name="nope"/>, then <icon name="dollar"/>', 'Ship and and, then'],
    ['<icon name="check"/> <icon name="x"/> Parser fixed, <icon name="warning"/> docs stale.', 'Parser fixed, docs stale.'],
    ['Next <icon name="check"/>done', 'Next done'],
    ['**<icon name="check"/> Done** now', 'Done now'],
    ['Typed `<icon name="x"/>` stays', 'Typed  <icon name="x"/>  stays'],
  ] as const

  for (const tested of [nerd, plain]) for (const [text, shown] of cases) expect(await tested.lines(Reply, { text } as never)).toEqual(['', shown])
  expect(await plain.lines(Reply, { text: 'One <ins>two</ins>\n<icon name="check"/> three' } as never)).toEqual(['', 'One two', 'three'])
})

test('a nested list draws its items as subitems behind tree connectors, and a deeper level carries the parent\'s line', async () => {
  const tested = testMod(cmodClaudeCode)

  expect(await tested.lines(Reply, { text: '- Docs\n  - one\n  - two\n    - deep\n    - deeper\n  - [x] three\n- Last' } as never)).toEqual([
    '',
    '– Docs',
    '  ├── one',
    '  ├── two',
    '  │   ├── deep',
    '  │   └── deeper',
    '  └── ☑ three',
    '– Last',
  ])
  expect(await tested.lines(Reply, { text: '1. Plan\n   1. read\n   2. write\n      - test' } as never)).toEqual(['', '1. Plan', '   ├── 1. read', '   └── 2. write', '       └── test'])
  expect((await drawnTexts(tested, '- Docs\n  - one')).filter(({ color }) => color === 'inactive').map(({ children }) => children)).toContain('  └── ')
})

test('a details summary draws its badges', async () => {
  const tested = testMod(cmodClaudeCode)
  const reply = { text: 'Done.\n\n<details>\n<summary><mark>Verified</mark> Evidence</summary>\n\n- a\n</details>\n\nNext.' }

  expect(await tested.lines(Reply, reply as never, 'msg_1')).toEqual(['AssistantMessage', '  text: "Done."', '', '▸  Verified  Evidence', 'AssistantMessage', '  text: "Next."'])
  const texts = spyOn(elements, 'Text')
  await tested.lines(Reply, reply as never, 'msg_1')
  expect(texts.mock.calls.map(([props]) => props)).toContainEqual({ bold: true, color: 'inverseText', backgroundColor: 'success', children: 'Verified' } as never)
  texts.mockRestore()
  await pressDetails(tested, reply, '▸ Verified Evidence')
  expect(await tested.lines(Reply, reply as never, 'msg_1')).toEqual(['AssistantMessage', '  text: "Done."', '', '▾  Verified  Evidence', '  – a', 'AssistantMessage', '  text: "Next."'])
})

test('a table whose cells hold badges draws them as badges, and a table wider than the reply draws through Claude Code', async () => {
  const tested = testMod(cmodClaudeCode)
  const table = '| Step | State |\n| --- | --- |\n| Build | <mark>Done</mark> |\n| Deploy | <mark>Blocked</mark> |'

  expect(await tested.lines(Reply, { text: table } as never)).toEqual([
    '',
    '┌────────┬───────────┐',
    '│  Step  │   State   │',
    '├────────┼───────────┤',
    `│ Build  │  Done     │`,
    '├────────┼───────────┤',
    `│ Deploy │  Blocked  │`,
    '└────────┴───────────┘',
  ])
  expect((await drawnTexts(tested, table)).filter(({ children }) => children === 'Done' || children === 'Blocked').map(({ backgroundColor, children }) => [backgroundColor, children])).toEqual([
    ['success', 'Done'],
    ['error', 'Blocked'],
  ])
  const wide = `| Step | State |\n| --- | --- |\n| ${'long '.repeat(20)}| <mark>Done</mark> |`
  const drawn = (await tested.lines(Reply, { text: wide } as never)).join('\n')
  expect(drawn).not.toContain('┌')
  expect(drawn).toContain('**Done**')
})

test('a /skill added after the session started draws in the permission color from the next turn, so no session watches every skills folder', async () => {
  const tested = testMod(cmodClaudeCode)
  const listed: { name: string; description: string; source: 'plugin' | 'user' }[] = [{ name: 'commit', description: '', source: 'plugin' }]
  tested.fakes.command.list = async () => listed
  await tested.start()
  await tested.settle()
  const skillsIn = async (text: string) => (await drawnTexts(tested, text)).filter(({ color, children }) => color === 'permission' && typeof children === 'string' && children.startsWith('/')).map(({ children }) => children)
  listed.push({ name: 'ship', description: '', source: 'user' })

  expect(await skillsIn('Run /ship now.')).toEqual([])
  await tested.add({ type: Prompt, text: 'Ship it' })
  await tested.settle()
  expect(await skillsIn('Then run /ship.')).toEqual(['/ship'])
  expect(tested.calls.filter(({ call, args }) => (call === 'fs.stat' || call === 'fs.list') && String(args[0]).includes('/skills'))).toEqual([])
})

test('a known /skill draws in the permission color in a paragraph, a list item, and a heading, and an unknown one, one in a code span, and one in a link stay plain', async () => {
  const tested = testMod(cmodClaudeCode)
  tested.fakes.command.list = async () => [
    { name: 'commit', description: '', source: 'plugin' },
    { name: 'pstack:tdd', description: '', source: 'plugin' },
  ]
  await tested.start()
  await tested.settle()
  const skillsIn = async (text: string) => (await drawnTexts(tested, text)).filter(({ color, children }) => color === 'permission' && typeof children === 'string' && children.startsWith('/')).map(({ children }) => children)

  expect(await skillsIn('Run /commit now, then /nope, `/commit`, [/commit](https://example.com), (/pstack:tdd) and /commit.')).toEqual(['/commit', '/pstack:tdd', '/commit'])
  expect(await skillsIn('- Use /commit')).toEqual(['/commit'])
  expect(await skillsIn('## About /commit')).toEqual(['/commit'])
  expect(await skillsIn('Run /nope and a/commit and /commits')).toEqual([])
  expect(await tested.lines(Reply, { text: 'Run /commit now' } as never)).toEqual(['', 'Run /commit now'])
})

test('a code block draws Open and Copy, Open only when its title names a file, and Copy copies its raw text', async () => {
  const tested = testMod(cmodClaudeCode)
  const copies: unknown[] = []
  const runs: unknown[] = []
  tested.fakes.process.run = (async (command: readonly string[]) => (runs.push(command), { stdout: 'Darwin\n', stderr: '', exitCode: 0 })) as never
  tested.fakes.ui.copy = async (args) => (copies.push(args), { isCopied: true as const })
  const drawn = (text: string) => tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId: 'msg_1', props: { text }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  const titled = await drawn('```ts title="/work/app/src/a.ts"\nconst a = 1\nconst b = 2\n```')
  const open = findElement(titled, 'Button', (key) => key.endsWith('open'))
  const copy = findElement(titled, 'Button', (key) => key.endsWith('copy'))

  expect(open).toMatchObject({ label: 'Open' })
  await (open as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })
  await tested.settle()
  expect(runs).toContainEqual(['open', 'file:///work/app/src/a.ts'])
  expect(copy).toMatchObject({ label: 'Copy' })
  await (copy as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })
  expect(copies).toEqual([{ text: 'const a = 1\nconst b = 2', surface: 'terminal' }])
  tested.fakes.ui.copy = async () => Promise.reject(new Error('no clipboard'))
  expect(() => (copy as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })).not.toThrow()
  await tested.settle()
  const untitled = await drawn('```\nplain\n```')
  expect(findElement(untitled, 'Button', (key) => key.endsWith('open'))).toBeUndefined()
  expect(findElement(untitled, 'Button', (key) => key.endsWith('copy'))).toMatchObject({ label: 'Copy' })
  const tree = await drawn('```diff\n  src/\n+ └── a.ts\n```')
  expect(findElement(tree, 'Button', (key) => key.endsWith('open'))).toBeUndefined()
  expect(findElement(tree, 'Button', (key) => key.endsWith('copy'))).toMatchObject({ label: 'Copy' })
  expect(await tested.lines(Reply, { text: '```ts title="/work/app/src/a.ts"\nconst a = 1\n```' } as never)).toEqual(['', ` /work/app/src/a.ts${' '.repeat(48)}ts Open Copy`, '', ' const a = 1', ''])
})


const filesOf = (_as: string | null, id: string) => (id === '6649fe37-f02' ? { id, name: 'run.log', type: 'text/plain', size: 13, data: btoa('ran 12 tests\n') } : { id, name: 'checkout.png', type: 'image/webp', size: 42, data: webp })

const boardWithFiles = { name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download: filesOf } } as const

async function drawnWithFiles(kind: typeof Reply | typeof Prompt, props: object): Promise<readonly string[]> {
  const tested = testMod(cmodClaudeCode, { providers: [boardWithFiles, pictures] })
  await tested.lines(kind as never, props as never)
  await tested.settle()
  return tested.lines(kind as never, props as never)
}

test('a file a sentence of a reply names draws its name there and the file once under that paragraph, before the next one', async () => {
  const text = 'The price is missing on [checkout.png](attachment:6649fe37-f01), and ![checkout.png](attachment:6649fe37-f01) is old.\n\nThe rest is `fine`.'

  expect(await drawnWithFiles(Reply, { text })).toEqual(['', 'The price is missing on  checkout.png , and  checkout.png  is old.', 'checkout.png', 'checkout.png · image/webp · 42 B', '', 'The rest is  fine .'])
})

test('a file a list item or a quote names draws its name there and the file under it, and a quote keeps who said it below', async () => {
  const list = await drawnWithFiles(Reply, { text: '- See [checkout.png](attachment:6649fe37-f01) first\n- Then ship' })
  const quote = await drawnWithFiles(Reply, { text: '> See [checkout.png](attachment:6649fe37-f01) first\n> <cite>you, 12-24</cite>' })

  expect(list.map((line) => line.trim())).toEqual(['', '– See  checkout.png  first', 'checkout.png', 'checkout.png · image/webp · 42 B', '– Then ship'])
  expect(quote.map((line) => line.replace('▌', '').trim()).filter((line) => line !== '')).toEqual(['See  checkout.png  first', 'checkout.png', 'checkout.png · image/webp · 42 B', 'you, 12-24'])
})

test("a prompt that names files draws each name in its sentence and each file under the line that names it, typed here or sent as the person's from another app", async () => {
  const text = 'Look at [checkout.png](attachment:6649fe37-f01) now.\nThe [run.log](attachment:6649fe37-f02) says why.\nThanks.'
  const typed = await drawnWithFiles(Prompt, { text, origin: { kind: 'composer' }, isExpanded: false })
  const sent = await drawnWithFiles(Prompt, { text, origin: { kind: 'plugin', name: 'cmod', asUser: true }, isExpanded: false })

  expect(typed.map((line) => line.trim()).filter((line) => line !== '')).toEqual(['\u276F Look at  checkout.png  now.', 'checkout.png', 'checkout.png · image/webp · 42 B', 'The  run.log  says why.', 'run.log · text/plain · 13 B', 'text Copy', 'ran 12 tests', 'Thanks.'])
  expect(sent).toEqual(typed)
})

test('a session keeps the last 16 files it drew, and a file drawn again after that downloads again', async () => {
  const downloads: string[] = []
  const download = (_as: string | null, id: string) => {
    downloads.push(id)
    return { id, name: `${id}.log`, type: 'text/plain', size: 2, data: btoa('ok') }
  }
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download } }] })
  const ids = Array.from({ length: 17 }, (_, index) => `6649fe37-f${String(index).padStart(2, '0')}`)
  const first = '6649fe37-f00'
  const last = '6649fe37-f16'
  for (const id of ids) {
    await tested.lines(Reply, { text: `[${id}](attachment:${id})` } as never)
    await tested.settle()
  }
  await tested.lines(Reply, { text: `[${last}](attachment:${last})` } as never)
  await tested.lines(Reply, { text: `[${first}](attachment:${first})` } as never)
  await tested.settle()

  expect(downloads).toEqual([...ids, first])
})

test('a picture drawn before the program runs shows its name, and becomes the picture once the program runs', async () => {
  const download = (_as: string | null, id: string) => ({ id, name: 'after.png', type: 'image/webp', size: 42, data: webp })
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download } }, { ...pictures, isStarted: false }] })
  const text = '![the fix](attachment:6649fe37-f01)'
  await tested.start()
  await tested.lines(Reply, { text } as never)
  await tested.settle()
  const before = await tested.lines(Reply, { text } as never)
  tested.providers[1].start()
  await tested.settle()
  await tested.lines(Reply, { text } as never)
  await tested.settle()

  expect(before).toEqual(['', '▤ the fix · after.png · image/webp · 42 B · cmod board download 6649fe37-f01'])
  expect(await tested.lines(Reply, { text } as never)).toEqual(['', 'the fix', 'the fix · after.png · image/webp · 42 B'])
})

test("a Board post's pictures draw under its row, and its other files draw as nothing more", async () => {
  const download = (_as: string | null, id: string) => ({ id, name: 'pasted.png', type: 'image/webp', size: 42, data: webp })
  const attachments = [
    { id: '6649fe37-fa1', name: 'pasted.png', type: 'image/webp', size: 42 },
    { id: '6649fe37-fa2', name: 'run.log', type: 'text/plain', size: 13 },
    { id: '6649fe37-fa3', name: 'pasted.png', type: 'image/webp', size: 42 },
  ]
  const event = { type: 'message.posted', message: { id: '6649fe37-d0c', channel: 'cmod', text: 'The login page breaks here.', attachments, author: { kind: 'person', handle: 'jordan', name: 'jordan', avatar: null } } }
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { download } }, pictures] })
  await tested.start()
  await tested.raise.beforeMail({ id: MailId.parse(48525), text: `<board-event>${JSON.stringify(event)}</board-event>` })
  await tested.settle()
  const prompt = { text: 'Message 48525 from jordan in #cmod: The login page breaks here.', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false } as const

  expect(await tested.lines(Prompt, prompt as never)).toEqual([
    'jordan in #cmod · The login page breaks here.',
    'pasted.png',
    'pasted.png · image/webp · 42 B',
    'pasted.png',
    'pasted.png · image/webp · 42 B',
  ])
})

test('a Board event that reaches the session as cmod mail draws as its one-line row, not its JSON', async () => {
  const event = { type: 'message.posted', message: { id: '6649fe37-d0c', channel: 'cmod', text: 'Accepted, so it builds.', author: { kind: 'agent', handle: 'af4cf5be', name: 'cmod-orchestrator', avatar: null } } }
  const tested = testMod(cmodClaudeCode)
  const prompt = { text: `<cmod-message id="48088">\n<board-event>${JSON.stringify(event)}</board-event>\n</cmod-message>`, origin: { kind: 'composer' }, isExpanded: false } as const
  await tested.lines(Prompt, prompt as never)
  await tested.settle()

  expect(await tested.lines(Prompt, prompt as never)).toEqual([' cmod-orchestrator  in #cmod · Accepted, so it builds.'])
})

type Threads = Readonly<Record<string, string>>

const boardOf = (threads: Threads, asked: string[] = []) =>
  ({
    name: 'cmod/Board',
    mod: 'cmod',
    program: 'cmod',
    methods: {
      thread: async (_as: string | null, id: string) => {
        asked.push(id)
        if (threads[id] === undefined) throw new Error(`The Board holds no thread ${id}.`)
        return { message: { id, channel: 'cmod', text: threads[id] }, replies: [] } as never
      },
    },
  }) as const

const renamed = (kind: string, id: string, label: string | null) => ({ cursor: '', type: 'label.changed', createdAt: '', payload: { kind, id, label }, actor: { id: 'person', kind: 'person', handle: 'jordan', name: 'jordan', avatar: null } }) as never

test("a reply that names a thread in the Board's form draws its title as a chip that opens the thread in the browser app, and an id in backticks stays code", async () => {
  const opened: unknown[] = []
  const tested = testMod(cmodClaudeCode, {
    providers: [
      boardOf({ '6649fe37-7f8': 'Draw references as tags' }),
      { name: 'cmod/Opener', mod: 'cmod-web-ui', program: 'cmod-web-ui', methods: { kinds: async () => ['thread', 'channel', 'project'], open: async (reference: { id: string }) => (opened.push(reference), { href: `http://127.0.0.1:4000/board?thread=${reference.id}` }) } },
    ],
  })
  const reply = { text: 'Building #6649fe37-7f8 now, and `#6649fe37-7f8` too.' }

  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'Building  6649fe37-7f8  now, and  #6649fe37-7f8  too.'])
  await tested.settle()
  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'Building  Draw references as tags  now, and  #6649fe37-7f8  too.'])
  const { paragraphOf, parsed } = await import('../src/replies/emphasis.js')
  const [paragraph] = parsed(reply.text)
  expect(Bun.inspect(paragraphOf(paragraph as never), { depth: 12 })).toContain('href: "http://127.0.0.1:4000/board?thread=6649fe37-7f8"')
  expect(opened).toEqual([{ kind: 'thread', id: '6649fe37-7f8' }])
})

test('a Board post that arrives draws the titles it carries in its first draw, and asks cmod for none', async () => {
  const asked: string[] = []
  const tested = testMod(cmodClaudeCode, { providers: [boardOf({}, asked)] })
  await tested.start()
  const references = [
    { kind: 'agent', id: 'ag_aqvskuv4gw6s', start: 0, end: 0, label: 'planner' },
    { kind: 'thread', id: 'th_u433li6gtpsc-gxq', start: 0, end: 0, label: 'Tags' },
  ]
  const event = { type: 'message.posted', message: { id: 'thread-2', channel: 'loops', text: '@[person+ag_aqvskuv4gw6s] start #th_u433li6gtpsc-gxq now.', references, author: { kind: 'person', handle: 'jordan', name: 'jordan', avatar: null } } }
  await tested.raise.beforeMail({ id: MailId.parse(48526), text: `<board-event>${JSON.stringify(event)}</board-event>` })
  const prompt = { text: 'Message 48526 from jordan in #loops: @[person+ag_aqvskuv4gw6s] start #th_u433li6gtpsc-gxq now.', origin: { kind: 'plugin', name: 'cmod' }, isExpanded: false } as const

  expect(await tested.lines(Prompt, prompt as never)).toEqual(['jordan in #loops ·  planner  start  Tags  now.'])
  await tested.settle()
  expect(asked).toEqual([])
})

test("a reply draws an agent by its session's title, a reply of a thread by the thread's title, an id that names nothing by its id, and a renamed thread by its new title", async () => {
  const { agentType: _agentType, ...plain } = auditor
  const tested = testMod(cmodClaudeCode, { sessions: [{ ...plain, title: 'planner' }], providers: [boardOf({ th_u433li6gtpsc: 'Tags', '6649fe37-gur': 'Subagents' })] })
  const reply = { text: `Asked @[person+${plain.id}] in #th_u433li6gtpsc-gxq, #6649fe37-gur and #th_zzzzzzzzzzzz.` }
  await tested.lines(Reply, reply as never)
  await tested.settle()

  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'Asked  planner  in  Tags ,  Subagents  and  th_zzzzzzzzzzzz .'])
  await tested.providers[0].tell('Event', renamed('thread', 'th_u433li6gtpsc', 'Chips'))
  await tested.settle()
  expect((await tested.lines(Reply, reply as never))[1]).toContain(' Chips ')
})

test('a reply draws each reference by its name alone, the person included, whether it is written with @ or with #', async () => {
  const board = boardOf({ th_u433li6gtpsc: 'Tags' })
  const labels = async () => ({ threads: {}, messages: {}, agents: {}, channels: {}, projects: {}, people: { person: 'Jordan' }, names: {} })
  const tested = testMod(cmodClaudeCode, { providers: [{ ...board, methods: { ...board.methods, labels } }] })
  const at = new Date(Date.now() - 5 * 60_000 - 1000).toISOString().replace(/\.\d+/, '')
  const reply = { text: `Asked @[person] in @th_u433li6gtpsc and #th_u433li6gtpsc, in @channel:cmod, @time:${at}.` }
  await tested.lines(Reply, reply as never)
  await tested.settle()

  expect((await tested.lines(Reply, reply as never)).join(' ').trim()).toEqual('Asked  Jordan  in  Tags  and  Tags , in  cmod ,  5m ago .')
})

test('a reply names a thread that starts with a tag and bold text by its words', async () => {
  const tested = testMod(cmodClaudeCode, { providers: [boardOf({ th_x6dtactxgmcd: '@[person+ag_b6jsagi5gben] **A prototype goes through build review before Jordan sees it**' })] })
  const reply = { text: 'Read #th_x6dtactxgmcd first.' }
  await tested.lines(Reply, reply as never)
  await tested.settle()

  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'Read  A prototype goes through build review before Jordan sees it  first.'])
})

test('a thread renamed while cmod is asked for its title keeps the new title when the older answer arrives', async () => {
  let answer: (thread: unknown) => void = () => undefined
  const tested = testMod(cmodClaudeCode, { providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { thread: () => new Promise((resolve) => (answer = resolve)) as never } }] })
  const reply = { text: 'See #th_u433li6gtpsc.' }
  await tested.lines(Reply, reply as never)
  await tested.settle()
  await tested.providers[0].tell('Event', renamed('thread', 'th_u433li6gtpsc', 'Chips'))
  await tested.settle()
  answer({ message: { id: 'th_u433li6gtpsc', channel: 'cmod', text: 'Tags' }, replies: [] })
  await tested.settle()

  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'See  Chips .'])
})

test('a changed title of a thread the session never drew writes no state', async () => {
  const tested = testMod(cmodClaudeCode, { providers: [boardOf({})] })
  await tested.start()
  await tested.providers[0].tell('Event', renamed('thread', 'th_u433li6gtpsc', 'Chips'))
  await tested.settle()

  expect(tested.state.memory.titles).toEqual({})
})

test('titles and links that arrive together redraw the conversation once, and no title goes to the store', async () => {
  const ids = Array.from({ length: 20 }, (_, at) => `th_u433li6gt${String(at).padStart(3, '0')}`)
  let answer: () => void = () => undefined
  const answered = new Promise<void>((resolve) => (answer = resolve))
  const tested = testMod(cmodClaudeCode, {
    providers: [
      { name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: { thread: async (_as: string | null, id: string) => (await answered, { message: { id, channel: 'cmod', text: `Title of ${id.slice(-3)}` }, replies: [] }) as never } },
      { name: 'cmod/Opener', mod: 'cmod-web-ui', program: 'cmod-web-ui', methods: { kinds: async () => ['thread'], open: async ({ id }: { id: string }) => (await answered, { href: `http://127.0.0.1:4000/${id}` }) } },
    ],
  })
  await tested.start()
  const drawnFrom = new Set<unknown>()
  for (const id of ids) await tested.lines(Reply, { text: `See #${id}.` } as never)
  await tested.settle()
  answer()
  for (let turn = 0; turn < 200 && Object.keys(tested.state.memory.titles).length < ids.length; turn += 1) {
    drawnFrom.add(tested.state.memory.titles)
    await Bun.sleep(10)
  }
  drawnFrom.add(tested.state.memory.titles)
  await tested.settle()

  expect(drawnFrom.size).toBe(2)
  expect(await tested.lines(Reply, { text: `See #${ids[19]}.` } as never)).toEqual(['', 'See  Title of 019 .'])
  expect([...storeOf(tested).keys()].filter((key) => key.includes('titles'))).toEqual([])
})

test('a start deletes 25 of the titles older versions kept in the store, and nothing else', async () => {
  const tested = testMod(cmodClaudeCode)
  const store = storeOf(tested)
  for (let at = 0; at < 30; at += 1) store.set(`cmod-claude-code.titles.sessions.${at}`, { 'thread:th_u433li6gtpsc': 'Tags' })
  store.set('cmod-claude-code.newestWrites.sessions.1', {})
  await tested.start()
  await tested.settle()

  expect([...store.keys()].filter((key) => key.includes('.titles.'))).toHaveLength(5)
  expect(store.has('cmod-claude-code.newestWrites.sessions.1')).toBe(true)
})

test('a chip cmod could not name asks again a minute later', async () => {
  const threads: Record<string, string> = {}
  const tested = testMod(cmodClaudeCode, { providers: [boardOf(threads)] })
  const minutes: (() => unknown)[] = []
  tested.fakes.clock.after = (ms, run) => {
    if (ms === 60_000) return minutes.push(run), { cancel: () => undefined }
    const timer = setTimeout(run, ms)
    return { cancel: () => clearTimeout(timer) }
  }
  const reply = { text: 'See #th_u433li6gtpsc.' }
  await tested.lines(Reply, reply as never)
  await tested.settle()
  threads['th_u433li6gtpsc'] = 'Tags'
  await tested.lines(Reply, reply as never)
  await tested.settle()
  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'See  th_u433li6gtpsc .'])
  for (const run of minutes) await run()
  await tested.lines(Reply, reply as never)
  await tested.settle()

  expect(await tested.lines(Reply, reply as never)).toEqual(['', 'See  Tags .'])
})

// A Board answer can come after settle returns on a busy computer, so a title is drawn once it arrives.
async function promptOnceTitled(tested: ReturnType<typeof testMod>, prompt: object): Promise<readonly string[]> {
  let drawn = await tested.lines(Prompt, prompt as never)
  while (drawn.join('').includes('th_')) {
    await tested.settle()
    drawn = await tested.lines(Prompt, prompt as never)
  }
  return drawn
}

test('a prompt the person typed draws a thread it names as a chip with its title', async () => {
  const tested = testMod(cmodClaudeCode, { providers: [boardOf({ th_u433li6gtpsc: 'Tags' })] })
  const prompt = { text: 'Ship #th_u433li6gtpsc now', origin: { kind: 'composer' }, isExpanded: false }

  expect(await promptOnceTitled(tested, prompt)).toEqual(['', '\u276F Ship  Tags  now', ''])
})

test('a prompt the person typed keeps its chips when the conversation is reopened, where Claude Code no longer says who typed it', async () => {
  const tested = testMod(cmodClaudeCode, { providers: [boardOf({ th_u433li6gtpsc: 'Tags' })] })
  const prompt = { text: 'Ship #th_u433li6gtpsc now', origin: { kind: 'unclassified' }, isExpanded: false }

  expect(await promptOnceTitled(tested, prompt)).toEqual(['', '\u276F Ship  Tags  now', ''])
})

test("a reply's button draws as a button, a press sends its label as the person's prompt, and the next prompt closes it with the pressed one marked", async () => {
  const tested = testMod(cmodClaudeCode)
  const submitted: unknown[] = []
  tested.fakes.prompt.submit = async (args) => (submitted.push(args), { text: args.text })
  const drawn = (requestId: string) => tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId, props: { text: 'Ship it? <button>Approve</button> <button>Hold</button>' }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  const approve = findElement(await drawn('msg_1'), 'Button', (key) => key.endsWith('button:Approve'))

  expect(approve).toMatchObject({ label: 'Approve' })
  expect(findElement(await drawn('msg_1'), 'Button', (key) => key.endsWith('button:Hold'))).toMatchObject({ label: 'Hold' })
  expect(await tested.lines(Reply, { text: 'Ship it? <button>Approve</button> <button>Hold</button>' } as never)).not.toContainEqual(expect.stringContaining('<button>'))
  await (approve as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })
  await (approve as { onPress: (press: { surface: string }) => unknown }).onPress({ surface: 'terminal' })
  await tested.settle()

  expect(submitted).toEqual([{ text: 'Approve', asUser: true, consent: 'Pressed Approve' }])
  const answered = await drawn('msg_1')
  expect(findElement(answered, 'Button', (key) => key.includes('button:'))).toBeUndefined()
  expect(rowsOf(answered, 80).join('\n')).toContain('✓ Approve Hold')
})

test("a reply's buttons close unpressed once the session gets its next prompt", async () => {
  const tested = testMod(cmodClaudeCode)
  const drawn = () => tested.fire('ui.render', { surface: 'terminal', component: 'AssistantMessage', requestId: 'msg_2', props: { text: '<button>Approve</button>' }, viewport: { columns: 80, rows: 24 } } as never, { type: 'Text', children: ['x'] } as never)
  expect(findElement(await drawn(), 'Button', (key) => key.endsWith('button:Approve'))).toMatchObject({ label: 'Approve' })

  await tested.add({ type: Prompt, text: 'Go on' })
  await tested.settle()

  expect(findElement(await drawn(), 'Button', (key) => key.endsWith('button:Approve'))).toBeUndefined()
  expect(tested.state.session.buttons).toEqual({ msg_2: null })
})
