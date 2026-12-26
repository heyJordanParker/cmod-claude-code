import { beforeEach, expect, setDefaultTimeout } from 'bun:test'
import { appendFileSync } from 'node:fs'

// `bun run test` gives each test its limit, and hears when each starts. `cmod
// check` runs `bun test` itself and can't run a stopped test again, so there a
// correct test on a busy computer gets 60 s.
setDefaultTimeout(Number(process.env['TEST_LIMIT_MS'] ?? 60_000))

const starts = process.env['TEST_STARTS']

if (starts !== undefined)
  beforeEach(() => {
    const { currentTestName: name, testPath: file } = (expect as unknown as { getState(): { currentTestName: string; testPath: string } }).getState()
    appendFileSync(starts, `${JSON.stringify({ worker: process.pid, id: process.env['JEST_WORKER_ID'], name, file, at: Date.now() })}\n`)
  })
