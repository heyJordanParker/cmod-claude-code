import { expect, test } from 'bun:test'
import type { LaunchIntent } from '@cmodjs/core/session/session.js'
import { NativeId } from '@cmodjs/core/ids.js'
import { launch } from '../src/cmod/harness/claude-code.ts'

const native = NativeId.parse('e0000000-0000-4000-8000-000000000000')

const exported = {
  CLAUDE_CODE_ENABLE_TELEMETRY: '1',
  OTEL_LOGS_EXPORTER: 'otlp',
  OTEL_EXPORTER_OTLP_PROTOCOL: 'http/json',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:4318',
}

const envOf = (args: readonly string[]) => (JSON.parse(args[args.indexOf('--settings') + 1] ?? '{}') as { readonly env?: Readonly<Record<string, string>> }).env

const intents: Record<string, LaunchIntent> = {
  'a start': { kind: 'start', native, cwd: '/tmp', telemetry: { endpoint: 'http://127.0.0.1:4318' } },
  'a resume': { kind: 'resume', native, cwd: '/tmp', telemetry: { endpoint: 'http://127.0.0.1:4318' } },
  'a background start': { kind: 'start', native, cwd: '/tmp', isBackground: true, telemetry: { endpoint: 'http://127.0.0.1:4318' } },
}

for (const [name, intent] of Object.entries(intents)) {
  test(`${name} cmod launches exports its OpenTelemetry events to the launch's endpoint`, () => {
    expect(envOf(launch(intent).args)).toMatchObject(exported)
  })
}

test('a launch without telemetry turns no export on', () => {
  expect(launch({ kind: 'start', native, cwd: '/tmp' }).args).not.toContain('--settings')
})
