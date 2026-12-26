import { expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** What `bun run test` says of a file with these tests. `isFirst()` is true in the run that stops a slow test, and false in the one after it. */
async function suiteOf(tests: string): Promise<{ readonly said: readonly string[]; readonly exitCode: number }> {
  const file = join(mkdtempSync(join(tmpdir(), 'written-')), 'made.test.ts')
  writeFileSync(
    file,
    `import { spawn } from 'node:child_process'
import { expect, test } from 'bun:test'
const isFirst = () => process.env['TEST_LIMIT_MS'] === '3000'
${tests}`,
  )
  const { TEST_STARTS, TEST_LIMIT_MS, ...given } = process.env
  const run = Bun.spawn(['bun', 'scripts/test.ts', file], { cwd: join(import.meta.dir, '..'), stdout: 'pipe', stderr: 'ignore', env: { ...given, TEST_STOP_MS: '3000' } })
  const [stdout, exitCode] = await Promise.all([new Response(run.stdout).text(), run.exited])
  return { said: stdout.split('\n').filter((line) => /^\((pass|fail)\) .*: it /.test(line)).map((line) => line.replace(/ in [\d.]+ s/, ' in N s')), exitCode }
}

// The runner stops a test only at its limit, so each of these takes that long.
const suiteMs = 60_000

test('a correct test that fails beside a stopped one passes the suite', async () => {
  const beside = `test('stopped', async () => {
  const end = Date.now() + 4000
  while (isFirst() && Date.now() < end) await new Promise((done) => setImmediate(done))
})
test('correct', () => expect(isFirst()).toBe(false))
`

  expect(await suiteOf(beside)).toEqual({ said: ['(pass) stopped: it was at work, and then ended in N s', '(pass) correct: it failed only beside a stopped test'], exitCode: 0 })
}, suiteMs)

test('a stopped test whose browser works passes the suite', async () => {
  const browser = `test('browser', async () => {
  if (!isFirst()) return
  spawn('/bin/sh', ['-c', '"$@" > /dev/null 2>&1 &', 'sh', process.execPath, '-e', 'const end = Date.now() + 4000; while (Date.now() < end);', '--', '--user-data-dir=' + process.env['TMPDIR']], { detached: true, stdio: 'ignore' })
  await new Promise(() => {})
})
`

  expect(await suiteOf(browser)).toEqual({ said: ['(pass) browser: it was at work, and then ended in N s'], exitCode: 0 })
}, suiteMs)

test('a wrong test beside a stopped one fails the suite', async () => {
  const wrong = `test('waiting', async () => { if (isFirst()) await new Promise(() => {}) })
test('wrong', () => expect(1).toBe(2))
`
  const { said, exitCode } = await suiteOf(wrong)

  expect(said).toContain('(fail) wrong: it failed again')
  expect(exitCode).toBe(1)
}, suiteMs)
