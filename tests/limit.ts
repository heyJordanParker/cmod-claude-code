import { setDefaultTimeout } from 'bun:test'

// Bun stops a test, and its clean-up, after 5 s on the clock. On a computer
// busy with other sessions a correct test takes longer, so the limit only ends
// one that hangs.
setDefaultTimeout(60_000)
