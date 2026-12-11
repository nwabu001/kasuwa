/**
 * Renders the Kasuwa mark (src/assets/kasuwa-mark.svg) into every icon the app and
 * the PWA manifest need. Run with `npm run icons` after changing the mark.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const mark = await readFile(join(root, 'src/assets/kasuwa-mark.svg'), 'utf8')

/** Full-bleed version for maskable and Apple icons: the OS adds its own rounding. */
const square = mark.replace(/<rect width="512" height="512" rx="116"/, '<rect width="512" height="512" rx="0"')
/** Maskable icons need the artwork inside the central 80% safe zone. */
const maskable = square.replace('<rect x="88"', '<g transform="translate(51.2 51.2) scale(0.8)"><rect x="88"').replace('</svg>', '</g></svg>')

function render(svg, size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
}

const out = [
  ['public/favicon.svg', Buffer.from(mark)],
  ['public/favicon-32.png', render(mark, 32)],
  ['public/pwa-192.png', render(mark, 192)],
  ['public/pwa-512.png', render(mark, 512)],
  ['public/maskable-512.png', render(maskable, 512)],
  ['public/apple-touch-icon-180.png', render(square, 180)],
]

// Wordmark lockup for the README and the article.
const lockup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1320 400">
  <rect width="1320" height="400" fill="#fbf8f2"/>
  <g transform="translate(60 60) scale(0.5469)">${mark
    .replace(/<\?xml[^>]*>/, '')
    .replace(/<svg[^>]*>/, '')
    .replace('</svg>', '')}</g>
  <text x="400" y="235" font-family="Inter, 'Segoe UI', Roboto, Arial, sans-serif" font-size="150" font-weight="800" letter-spacing="-4" fill="#0a4a2f">Kasuwa</text>
  <text x="406" y="300" font-family="Inter, 'Segoe UI', Roboto, Arial, sans-serif" font-size="40" font-weight="600" fill="#64716b">Say the sale. Kasuwa keeps the book.</text>
</svg>`
out.push(['docs/brand/kasuwa-lockup.svg', Buffer.from(lockup)])
out.push(['docs/brand/kasuwa-lockup.png', render(lockup, 1320)])
out.push(['docs/brand/kasuwa-mark.svg', Buffer.from(mark)])
out.push(['docs/brand/kasuwa-mark-1024.png', render(mark, 1024)])

for (const [file, data] of out) {
  const path = join(root, file)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, data)
  console.log(`wrote ${file} (${data.length} bytes)`)
}
