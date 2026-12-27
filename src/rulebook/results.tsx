import type { InterfaceProvider, Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { RulebookReport, RulebookResults } from '../../types/index.js'
import { reader, type Section } from '../follow.js'

export type ResultsState = { readonly memory: { results: RulebookResults } }

export const resultsMemory: ResultsState['memory'] = { results: { status: 'idle' } }

export type ResultsView = { readonly title: string; draw(): JSX.Element; readonly section: Section<'rulebook/Results'> }

const counted = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`

export function results<State extends ResultsState>(mod: Mod<State>): ResultsView {
  const { memory } = mod.state

  const report = ({ path, findings, failures }: RulebookReport): JSX.Element => (
    <Box key={path} flexDirection="column">
      <Text bold>{path}</Text>
      {findings.map(({ rule, line, level, message }, index) => (
        <Text key={`finding:${index}`} wrap="wrap">{`  ${line}  ${level}  ${rule}  ${message}`}</Text>
      ))}
      {failures.map(({ rule, reason }) => (
        <Text key={`failure:${rule}`} dimColor wrap="wrap">{`  ${rule} did not run: ${reason}`}</Text>
      ))}
    </Box>
  )

  return {
    title: 'rulebook',
    draw() {
      const run = memory.results
      if (run.status === 'idle') return <Text dimColor>Run /rulebook to check every Prompt in this project.</Text>
      if (run.status === 'running') return <Text dimColor>{run.files.length === 0 ? 'Checking every Prompt in this project with every rule…' : `Checking ${run.files.join(', ')} with every rule…`}</Text>
      if (run.status === 'failed') return <Text wrap="wrap">{`rulebook failed: ${run.error}`}</Text>
      const levels = run.reports.flatMap(({ findings }) => findings.map(({ level }) => level))
      const errors = levels.filter((level) => level === 'error').length
      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>{`${counted(errors, 'error')}, ${counted(levels.length - errors, 'warning')} in ${counted(run.reports.length, 'file')}`}</Text>
          {run.failures.map((failure) => <Text key={failure} wrap="wrap">{failure}</Text>)}
          {run.reports.filter(({ findings, failures }) => findings.length > 0 || failures.length > 0).map(report)}
        </Box>
      )
    },
    section(provider: InterfaceProvider<'rulebook/Results'>) {
      const run = reader(mod, 'results of rulebook', async () => void (memory.results = await provider.results()))
      const listening = provider.onChange(() => run.refresh())
      run.refresh()
      return () => {
        listening.remove()
        run.stop()
        memory.results = { status: 'idle' }
      }
    },
  }
}
