import type { TextureImage } from '../core/types'

/** Longest side of a stored texture picture, px. Plenty for a clay bead several mm wide. */
export const TEXTURE_IMAGE_MAX = 256

export const TEXTURE_IMAGE_ACCEPT = '.png,.jpg,.jpeg,.bmp,image/png,image/jpeg,image/bmp'

/** Read a picture, shrink it to ≤ 256 px and keep it as greyscale bytes (transparent counts as white). */
export async function loadTextureImage(file: File): Promise<TextureImage> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error(`Couldn’t read “${file.name}” as a picture. Use PNG, JPG or BMP.`)
  }
  const k = Math.min(1, TEXTURE_IMAGE_MAX / Math.max(bmp.width, bmp.height))
  const w = Math.max(2, Math.round(bmp.width * k))
  const h = Math.max(2, Math.round(bmp.height * k))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const rgba = ctx.getImageData(0, 0, w, h).data
  let s = ''
  for (let i = 0; i < w * h; i++) {
    const g = Math.round(0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2])
    s += String.fromCharCode(g)
  }
  return { name: file.name, w, h, data: btoa(s) }
}

/** A data URL of the stored greyscale picture, for a thumbnail. */
export function textureImageUrl(im: TextureImage): string {
  const canvas = document.createElement('canvas')
  canvas.width = im.w
  canvas.height = im.h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(im.w, im.h)
  const s = atob(im.data)
  for (let i = 0; i < im.w * im.h; i++) {
    const g = s.charCodeAt(i)
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = g
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL()
}
