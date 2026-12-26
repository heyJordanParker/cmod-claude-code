import { expect, test } from 'bun:test'
import { titleOf } from '../src/titles.ts'

const cell = { width: 17, height: 37 }

const title = (text: string, level: 1 | 2 | 3, columns: number) => titleOf({ runs: [{ text, color: '#ffffff' }], level, columns, cell })

const sizeOf = async (png: string) => {
  const { width, height } = await new Bun.Image(Buffer.from(png, 'base64')).metadata()
  return { width, height }
}

test('a title becomes a picture of its cells, larger for each level above', async () => {
  const [first, second, third] = await Promise.all(([1, 2, 3] as const).map((level) => title('The cause', level, 100)))

  expect(first).toMatchObject({ columns: 20, rows: 2, end: 20 })
  expect(second).toMatchObject({ columns: 15, rows: 2, end: 15 })
  expect(third).toMatchObject({ columns: 11, rows: 1, end: 11 })
  expect(await sizeOf(first?.png ?? '')).toEqual({ width: 20 * 17, height: 2 * 37 })
})

test('a title wider than the window breaks between words, and says where its last line ends', async () => {
  const taken = await title('The Mac is fast', 1, 30)

  expect(taken).toMatchObject({ columns: 23, rows: 4, end: 9 })
})

test('a title with a letter the font lacks becomes nothing', async () => {
  expect(await title('The cause 日本', 2, 100)).toBeNull()
})
