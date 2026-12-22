import { moveSummarized } from '../src/cmod/harness/summarized.ts'

// One of the programs that move the same conversations at the same time.
const [, , ...transcripts] = process.argv

for (const transcript of transcripts) await moveSummarized(transcript.slice(-'00000000-0000-4000-8000-000000000000.jsonl'.length, -'.jsonl'.length), transcript, () => false)
