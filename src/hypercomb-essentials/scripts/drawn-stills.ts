// hypercomb-essentials/scripts/drawn-stills.ts
//
// BAKES THE STILLS: one webp with alpha for every answer of every list the
// drawing room has rows for (src/revolucionstyle.com/decor/kit/parts/drawn).
// A row of a chooser shows its still, since a phone cannot draw a list of
// pictures live; the still is drawn here, once, by the same code that
// paints the chosen answer in the journal.
//
//   npx tsx scripts/drawn-stills.ts                 every still
//   npx tsx scripts/drawn-stills.ts --only flavour  one list
//   npx tsx scripts/drawn-stills.ts --only cut/punch
//   npx tsx scripts/drawn-stills.ts --check         draws nothing: every row
//                                                   has its still, within the
//                                                   weights below
//
// HOW. The page (drawn-stills-page.ts) is bundled in memory, served from
// this machine on a port of its own and opened in a headless browser with a
// GPU (the window needs WebGL2 with float buffers). Nothing is asked of any
// other machine. Each still is written under `drawn/stills/<word>/<id>.webp`;
// `npx tsx scripts/shipped-files.ts` then puts them in the delivery's table.
//
// THE LEAVES are the ones the package ships (decor/kit/parts/leaf/sets),
// read by the drawing room's own opener: the page is served the package's
// source folder, and a still wears what the journal would draw it in. A
// wrapper's row wears its own leaf, everything else the one its rows say.
//
// WEIGHTS (the plan's): about 6 KB a row, 20 KB a moment, under 1 MB in
// all. A still that is too heavy is encoded again more coarsely; one that
// stays too heavy is named, and the run fails.

import { createServer, type Server } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright'
import type { BakeLeaf, DrawnStillsPage } from './drawn-stills-page.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const PROJECT = resolve(HERE, '..')
export const DRAWN = join(PROJECT, 'src', 'revolucionstyle.com', 'decor', 'kit', 'parts', 'drawn')
export const STILLS_DIR = join(DRAWN, 'stills')
/** The package's source folder: a shipped file's name is its path under it. */
export const SHIPPED_ROOT = join(PROJECT, 'src')

/** The port the page is served on: this machine only. */
export const BAKE_PORT = 4371

/** One way a still may be drawn: its size (device pixels to a CSS pixel of
 *  its room), how finely its colour may be encoded there (coarser and
 *  coarser, until it weighs `under` or less) and the steps its alpha is kept
 *  in, of 255. A still that no quality brings under is tried the next way. */
export interface StillWay { readonly scale: number; readonly qualities: readonly number[]; readonly step: number; readonly under: number }

/** How a still is drawn and how heavy it may be, by the composer that draws
 *  it: the ways it may be drawn, the best first, and the weight no still
 *  may pass. A row is aimed at 4 KB so that all of them together, with the
 *  moments, stay under `ALL_MOST`. */
export const STILL_HOW: Readonly<Record<string, { readonly ways: readonly StillWay[]; readonly most: number }>> = {
  moment: { ways: [{ scale: 2, qualities: [0.8, 0.72, 0.64, 0.56, 0.48], step: 4, under: 9 * 1024 }], most: 20 * 1024 },
  default: {
    ways: [
      { scale: 3, qualities: [0.8, 0.72, 0.64, 0.56], step: 4, under: 4 * 1024 },
      { scale: 2, qualities: [0.8, 0.72, 0.64, 0.56, 0.48], step: 4, under: 4 * 1024 },
      // the last resort, for a thing that is mostly soft edge (a powder): its alpha in coarser steps
      { scale: 2, qualities: [0.72, 0.64, 0.56, 0.48, 0.4], step: 12, under: 6 * 1024 },
    ],
    most: 6 * 1024,
  },
}
/** Everything together. */
export const ALL_MOST = 1024 * 1024

/** The leaf a row's still wears, by its id in the shipped set: a wrapper's
 *  row its own; any other, the one its rows say (null). */
export const bakeLeaf = (draws: string, leaf: string): BakeLeaf | null => (draws === 'leaf' ? { name: leaf } : null)

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json',
}

/** The page's code, bundled in memory: path -> bytes. */
export async function bundle(entries: Readonly<Record<string, string>>, minify = false): Promise<Map<string, Uint8Array>> {
  const built = await build({
    entryPoints: { ...entries }, bundle: true, format: 'esm', splitting: true, write: false, outdir: join(PROJECT, 'out'), minify,
    target: 'es2022', platform: 'browser', tsconfig: join(PROJECT, 'tsconfig.json'), logLevel: 'silent', chunkNames: 'chunk-[name]-[hash]',
  })
  const files = new Map<string, Uint8Array>()
  for (const file of built.outputFiles) files.set('/' + file.path.slice(join(PROJECT, 'out').length + 1).split(sep).join('/'), file.contents)
  return files
}

/** Serve bundled code, pages and folders from this machine. */
export function serve(port: number, files: Map<string, Uint8Array | string>, folders: Readonly<Record<string, string>>): Promise<Server> {
  const server = createServer((ask, answer) => {
    const path = decodeURIComponent((ask.url ?? '/').split('?')[0])
    const held = files.get(path)
    if (held !== undefined) {
      answer.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] ?? 'application/octet-stream', 'cache-control': 'no-store' })
      answer.end(held)
      return
    }
    for (const [mount, folder] of Object.entries(folders)) {
      if (!path.startsWith(mount + '/')) continue
      const root = resolve(folder)
      const file = normalize(join(root, path.slice(mount.length + 1)))
      if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) break
      answer.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
      answer.end(readFileSync(file))
      return
    }
    answer.writeHead(404)
    answer.end()
  })
  return new Promise((done, failed) => {
    server.once('error', failed)
    server.listen(port, '127.0.0.1', () => done(server))
  })
}

/** A headless browser with a GPU, on a profile of its own that is gone when it closes. */
export const openBrowser = (): Promise<Browser> =>
  chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-watchdog'] })

/** The bake page, open. */
export async function openBakery(shippedRoot: string = SHIPPED_ROOT, port = BAKE_PORT): Promise<{ page: Page; close(): Promise<void> }> {
  const files = new Map<string, Uint8Array | string>(await bundle({ bake: join(HERE, 'drawn-stills-page.ts') }))
  files.set('/', '<!doctype html><meta charset="utf-8"><title>stills</title><script type="module" src="/bake.js"></script>')
  const server = await serve(port, files, { '/shipped': shippedRoot })
  const browser = await openBrowser()
  const page = await browser.newPage()
  page.on('pageerror', error => console.error('[page]', error.message))
  page.on('console', line => { if (line.type() === 'log') console.log('[page]', line.text()) })
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForFunction(() => 'drawnStills' in globalThis)
  return {
    page,
    async close() {
      await browser.close()
      await new Promise<void>(done => server.close(() => done()))
    },
  }
}

interface Lists { [word: string]: { ids: readonly string[]; room: readonly [number, number]; draws: string } }

/** Every row's still on disk, by word: its bytes, or -1 where it is missing. */
export function stillsOnDisk(lists: Lists): { word: string; id: string; bytes: number; most: number }[] {
  const all: { word: string; id: string; bytes: number; most: number }[] = []
  for (const [word, list] of Object.entries(lists))
    for (const id of list.ids) {
      const file = join(STILLS_DIR, word, `${id}.webp`)
      all.push({ word, id, bytes: existsSync(file) ? statSync(file).size : -1, most: (STILL_HOW[list.draws] ?? STILL_HOW['default']).most })
    }
  return all
}

/** The lists as the rows files say them, read without a browser. */
export function listsFromRows(): Lists {
  const lists: Lists = {}
  for (const name of readdirSync(DRAWN).filter(file => file.endsWith('-pictures.json')).sort()) {
    const file = JSON.parse(readFileSync(join(DRAWN, name), 'utf8')) as { word: string; draws: string; room: [number, number]; rows: Record<string, unknown> }
    lists[file.word] = { ids: Object.keys(file.rows), room: file.room, draws: file.draws }
  }
  return lists
}

/** What is wrong with the stills on disk: nothing, when it is empty. */
export function stillsWrong(lists: Lists): string[] {
  const wrong: string[] = []
  const all = stillsOnDisk(lists)
  for (const still of all) {
    if (still.bytes < 0) wrong.push(`${still.word}/${still.id}: no still`)
    else if (still.bytes > still.most) wrong.push(`${still.word}/${still.id}: ${still.bytes} bytes, over ${still.most}`)
  }
  const sum = all.reduce((total, still) => total + Math.max(0, still.bytes), 0)
  if (sum > ALL_MOST) wrong.push(`all together: ${sum} bytes, over ${ALL_MOST}`)
  for (const word of existsSync(STILLS_DIR) ? readdirSync(STILLS_DIR) : [])
    for (const file of readdirSync(join(STILLS_DIR, word)))
      if (!lists[word]?.ids.includes(file.replace(/\.webp$/, ''))) wrong.push(`${word}/${file}: a still with no row`)
  return wrong
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const value = (flag: string): string | undefined => { const at = args.indexOf(flag); return at >= 0 ? args[at + 1] : undefined }
  const lists = listsFromRows()
  if (args.includes('--check')) {
    const wrong = stillsWrong(lists)
    for (const line of wrong) console.error('[drawn-stills]', line)
    const all = stillsOnDisk(lists)
    console.log(`[drawn-stills] ${all.filter(still => still.bytes >= 0).length} of ${all.length} stills, ${all.reduce((sum, still) => sum + Math.max(0, still.bytes), 0)} bytes`)
    if (wrong.length) process.exit(1)
    return
  }
  const only = value('--only')
  const rowsOf = (word: string): Record<string, { leaf?: string }> =>
    (JSON.parse(readFileSync(join(DRAWN, `${word}-pictures.json`), 'utf8')) as { rows: Record<string, { leaf?: string }> }).rows
  const bakery = await openBakery()
  const heavy: string[] = []
  let count = 0
  let sum = 0
  const began = Date.now()
  try {
    for (const [word, list] of Object.entries(lists)) {
      const how = STILL_HOW[list.draws] ?? STILL_HOW['default']
      const rows = rowsOf(word)
      for (const id of list.ids) {
        if (only && only !== word && only !== `${word}/${id}`) continue
        const leaf = bakeLeaf(list.draws, rows[id]?.leaf ?? id)
        let kept: { bytes: string; ms: number; quality: number; scale: number } | null = null
        for (const { scale, qualities, step, under } of how.ways) {
          const baked = await bakery.page.evaluate(
            ([w, i, s, q, m, l, st]) => (globalThis as unknown as { drawnStills: DrawnStillsPage }).drawnStills.bake(w, i, s, q, m, l, st),
            [word, id, scale, qualities, under, leaf, step] as const,
          )
          kept = { ...baked, scale }
          if (Buffer.from(baked.bytes, 'base64').byteLength <= under) break
        }
        if (!kept) continue
        const bytes = Buffer.from(kept.bytes, 'base64')
        if (bytes.byteLength > how.most) heavy.push(`${word}/${id}: ${bytes.byteLength} bytes, over ${how.most}`)
        mkdirSync(join(STILLS_DIR, word), { recursive: true })
        writeFileSync(join(STILLS_DIR, word, `${id}.webp`), bytes)
        count++
        sum += bytes.byteLength
        console.log(`${word}/${id} ${bytes.byteLength} bytes, ${kept.scale}x at ${kept.quality}, ${Math.round(kept.ms)} ms`)
      }
    }
  } finally {
    await bakery.close()
  }
  console.log(`[drawn-stills] baked ${count} stills, ${sum} bytes, in ${Math.round((Date.now() - began) / 1000)} s`)
  for (const line of heavy) console.error('[drawn-stills]', line)
  if (heavy.length) process.exit(1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exit(1) })
}
