import { afterEach, expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import manifest from '../../.claude-plugin/plugin.json' with { type: 'json' }

const homes: string[] = []

afterEach(async () => {
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true })
})

async function install(setup?: string) {
  const home = await mkdtemp(join(tmpdir(), 'ccc-install-'))
  homes.push(home)
  const programs = join(home, 'programs')
  await mkdir(programs)
  if (setup !== undefined) {
    await Bun.write(join(programs, 'cmod'), `#!/bin/sh\n${setup}\n`)
    await chmod(join(programs, 'cmod'), 0o755)
  }
  const child = Bun.spawn([process.execPath, join(import.meta.dir, '../src/main.ts'), 'install'], {
    env: { HOME: home, PATH: `${programs}:/usr/bin:/bin` },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  return { stdout, stderr, exitCode }
}

test('install hands cmod setup a folder that names this version, its program, and the claude-code harness', async () => {
  const { stdout, exitCode } = await install('[ "$1" = setup ] && cat "$2/.claude-plugin/plugin.json" && echo ---- && cat "$2/package.json"')
  expect(exitCode).toBe(0)
  const [plugin = '', packageJson = ''] = stdout.split('----\n')
  expect(JSON.parse(plugin)).toMatchObject({ name: 'cmod-claude-code', version: manifest.version, repository: 'https://github.com/heyJordanParker/cmod-claude-code' })
  expect(JSON.parse(packageJson)).toMatchObject({ cmod: { program: 'cmod-claude-code', harness: 'claude-code' } })
})

test('install fails when cmod setup fails', async () => {
  expect((await install('echo "the download failed" >&2; exit 3')).exitCode).toBe(3)
})

test('install without cmod says how to get it', async () => {
  expect(await install()).toMatchObject({ exitCode: 1, stderr: expect.stringContaining('npm install --global @cmodjs/cli') })
})
