import latinExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import type { BoardDocument } from '@/domain/board/types'
import type { BoardBackground } from './boardSvg'
import { boardMarkup } from './boardMarkup'
import { toBase64 } from './files'

/** Inter inside the SVG: an SVG drawn as an image cannot use the page's fonts. */
async function fontStyle(): Promise<string> {
  const faces = await Promise.all(
    [latin, latinExt].map(async (url) => {
      const data = toBase64(await (await fetch(url)).arrayBuffer())
      return `@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${data}) format('woff2')}`
    }),
  )
  return `<style>${faces.join('')}</style>`
}

/** PNG of a board, `width` pixels wide (2× of a 1200 px board). */
export async function boardPng(document: BoardDocument, background: BoardBackground, width = 2400): Promise<Blob> {
  const { markup, width: w, height: h } = boardMarkup(document, background)
  const height = Math.round((width * h) / w)
  const style = await fontStyle().catch(() => '')
  const svg = markup.replace(/^<svg([^>]*)>/, `<svg$1 width="${width}" height="${height}">${style}`)
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const load = async () => {
    const image = new Image()
    image.src = src
    await image.decode()
    return image
  }
  // the embedded font is decoded after the first image is "ready" (its text would be missing):
  // let it load once, then draw a second copy
  await load()
  await new Promise((resolve) => setTimeout(resolve, 300))
  const image = await load()
  const canvas = window.document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'))
}
