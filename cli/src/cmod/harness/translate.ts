import type { Attributes, Request } from '@cmodjs/core/telemetry.js'

const kindOf = (source: unknown): Request['kind'] => (source === 'repl_main_thread' ? 'turn' : source === 'compact' ? 'compaction' : source === 'plugin_model_complete' ? 'mod' : typeof source === 'string' && source.startsWith('agent') ? 'subagent' : 'other')

const numberOf = (value: unknown): number | null => (value === undefined || value === null || value === '' || Number.isNaN(Number(value)) ? null : Number(value))

export function translate(record: Attributes): Request | null {
  if (record['event.name'] !== 'api_request' || typeof record['model'] !== 'string') return null
  return {
    model: record['model'],
    kind: kindOf(record['query_source']),
    input: numberOf(record['input_tokens']) ?? 0,
    output: numberOf(record['output_tokens']) ?? 0,
    cacheRead: numberOf(record['cache_read_tokens']) ?? 0,
    cacheCreation: numberOf(record['cache_creation_tokens']) ?? 0,
    costUsd: numberOf(record['cost_usd']),
    durationMs: numberOf(record['duration_ms']),
  }
}
