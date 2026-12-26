import { afterAll } from 'bun:test'
import { isInRunFolder, runFolder } from './run-folder.js'

// `bun run test` gives the whole run its folder. `cmod check` and one test file
// run alone start `bun test` themselves, and get theirs here.
if (!isInRunFolder()) {
  const remove = runFolder()
  afterAll(remove)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
    process.once(signal, () => {
      remove()
      process.exit(130)
    })
}
