import { Box, Client } from '../node_modules/@cmodjs/core/ui/elements.js'
import type { PageField } from '../types/index.js'

export const star = (artifact: string): JSX.Element => Client({ key: `page-star:${artifact}`, module: './star.tsx', width: 1, height: 1, props: {} })

export const pageInput = (artifact: string, key: string, { x, y, columns, rows }: PageField, takesKeys: boolean): JSX.Element =>
  Box({ position: 'absolute', top: y, left: x, width: columns, height: rows, children: [Client({ key, module: './page-input.tsx', width: columns, height: rows, props: { artifact, x, y, takesKeys } })] })
