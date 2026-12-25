import { Box, Client } from '../node_modules/@cmodjs/core/ui/elements.js'
import type { PageField } from '../types/index.js'

export const star = (artifact: string): JSX.Element => Client({ key: `page-star:${artifact}`, module: './star.tsx', width: 1, height: 1, props: {} })

export const pageInput = (artifact: string, key: string, { x, y, columns, rows }: PageField, takesKeys: boolean): JSX.Element =>
  Box({ position: 'absolute', top: y, left: x, width: columns, height: rows, children: [Client({ key, module: './page-input.tsx', width: columns, height: rows, props: { artifact, x, y, takesKeys } })] })

/** A region over everything its box holds. */
export const optionsInput = (region: string, key: string): JSX.Element =>
  Box({ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', children: [Client({ key, module: './page-input.tsx', width: '100%', height: '100%', props: { artifact: region, x: 0, y: 0, takesKeys: true } })] })
