import { expect, test } from 'bun:test'
import { translate } from '../src/cmod/harness/translate.ts'

const recorded = {
  'event.name': 'api_request',
  'model': 'claude-haiku-5-5',
  'input_tokens': 3387,
  'output_tokens': 238,
  'cache_read_tokens': 17978,
  'cache_creation_tokens': 0,
  'cost_usd': 0.00063748,
  'duration_ms': 1840,
  'query_source': 'repl_main_thread',
}

test('a model request Claude Code exported becomes a cmod request', () => {
  expect(translate(recorded)).toEqual({ model: 'claude-haiku-5-5', kind: 'turn', input: 3387, output: 238, cacheRead: 17978, cacheCreation: 0, costUsd: 0.00063748, durationMs: 1840 })
})

for (const [source, kind] of [['compact', 'compaction'], ['agent:builtin:Explore', 'subagent'], ['plugin_model_complete', 'other'], ['web_search_tool', 'other'], ['generate_session_title', 'other']] as const) {
  test(`a request from ${source} is a ${kind} request`, () => {
    expect(translate({ ...recorded, query_source: source })?.kind).toBe(kind)
  })
}

test('an event that is no model request becomes none', () => {
  expect(translate({ ...recorded, 'event.name': 'tool_result' })).toBeNull()
})
