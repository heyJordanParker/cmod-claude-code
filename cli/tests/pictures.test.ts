import { expect, test } from 'bun:test'
import { pngOf } from '../src/pictures.ts'

const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'

test('a WebP picture of the Board becomes a PNG, which Claude Code can draw', async () => {
  const png = await pngOf(webp)

  expect(png).toMatchObject({ width: 1, height: 1 })
  expect(Buffer.from(png?.data ?? '', 'base64').subarray(1, 4).toString()).toBe('PNG')
})

test('a picture larger than a terminal shows becomes 1,000 px on its long side', async () => {
  const large = await new Bun.Image(Buffer.from(webp, 'base64')).resize(2000, 1000, { fit: 'fill' }).webp().bytes()

  expect(await pngOf(Buffer.from(large).toString('base64'))).toMatchObject({ width: 1000, height: 500 })
})

test('a file named as a picture that holds none becomes nothing', async () => {
  expect(await pngOf(btoa('no picture'))).toBeNull()
})
