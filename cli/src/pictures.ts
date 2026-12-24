import type { PicturePng } from '../../types/index.js'

const longSidePixels = 1000

const noPicture = ['ERR_IMAGE_UNKNOWN_FORMAT', 'ERR_IMAGE_DECODE_FAILED']

export async function pngOf(picture: string): Promise<PicturePng | null> {
  try {
    const png = await new Bun.Image(Buffer.from(picture, 'base64')).resize(longSidePixels, longSidePixels, { fit: 'inside', withoutEnlargement: true }).png().bytes()
    const { width, height } = await new Bun.Image(png).metadata()
    return { data: Buffer.from(png).toString('base64'), width, height }
  } catch (error) {
    if (noPicture.includes(String((error as { readonly code?: unknown }).code))) return null
    throw error
  }
}
