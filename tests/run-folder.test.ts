import { expect, test } from 'bun:test'
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const repository = join(import.meta.dir, '..')

const emptyFolder = () => realpathSync(mkdtempSync(join(tmpdir(), 'empty-')))

// `cmod check` runs the first on the Bun inside cmod, and an agent runs the second on the computer's.
const alone = [process.execPath, 'test']
const suite = ['bun', 'scripts/test.ts']

/** Runs a test file that leaves a folder and then does `then`, and answers what stays in `temporary`. */
async function leftBy(temporary: string, command: readonly string[], then = ''): Promise<readonly string[]> {
  const written = mkdtempSync(join(tmpdir(), 'written-'))
  const file = join(written, 'made.test.ts')
  const left = join(written, 'left')
  writeFileSync(
    file,
    `import { test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('leaves a folder', async () => {
  writeFileSync(${JSON.stringify(left)}, mkdtempSync(join(tmpdir(), 'left-')))
  ${then}
})
`,
  )
  const { TEST_STARTS, TEST_LIMIT_MS, ...given } = process.env
  const run = Bun.spawn([...command, file], { cwd: repository, stdout: 'pipe', stderr: 'pipe', env: { ...given, TMPDIR: temporary } })
  const [stdout, stderr] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text(), run.exited])
  if (!existsSync(left)) throw new Error(`The test file never ran:\n${stdout}${stderr}`)
  expect(readFileSync(left, 'utf8')).toStartWith(temporary)
  return readdirSync(temporary)
}

test('a test file run alone leaves nothing in the temporary folder', async () => {
  expect(await leftBy(emptyFolder(), alone)).toEqual([])
})

test('a test file stopped halfway leaves nothing in the temporary folder', async () => {
  expect(await leftBy(emptyFolder(), alone, `process.kill(process.pid, 'SIGTERM'); await new Promise(() => {})`)).toEqual([])
})

test('the next run deletes what a killed run left', async () => {
  const temporary = emptyFolder()

  expect(await leftBy(temporary, alone, `process.kill(process.pid, 'SIGKILL')`)).toHaveLength(1)
  expect(await leftBy(temporary, alone)).toEqual([])
})

test('the suite leaves nothing in the temporary folder', async () => {
  expect(await leftBy(emptyFolder(), suite)).toEqual([])
})

test('the suite stopped halfway stops the programs of its tests and leaves nothing', async () => {
  const written = join(emptyFolder(), 'pid')
  const stop = `const { pid } = Bun.spawn(['/usr/bin/tail', '-f', '/dev/null'])
  await Bun.write(${JSON.stringify(written)}, String(pid))
  let above = process.pid
  const rowOf = (pid: number) => Bun.spawnSync(['ps', '-o', 'ppid=,command=', '-p', String(pid)]).stdout.toString()
  while (!rowOf(above).includes('scripts/test.ts')) above = Number.parseInt(rowOf(above), 10)
  process.kill(above, 'SIGTERM')
  await new Promise(() => {})`

  expect(await leftBy(emptyFolder(), suite, stop)).toEqual([])
  const state = Bun.spawnSync(['ps', '-o', 'stat=', '-p', await Bun.file(written).text()]).stdout.toString().trim()
  expect(state === '' || state.startsWith('Z')).toBe(true)
})
