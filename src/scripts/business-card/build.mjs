// scripts/business-card/build.mjs
//
// THE CARD PAGE, PUT TOGETHER. The page that is served stays one document
// (documentation/page-parts.md): a card's door answers with the page's own
// bytes and refuses a page that loads a script from elsewhere. So it is kept
// here in parts, and this fills `page.shell.html` with them.
//
//   node scripts/business-card/build.mjs            → .tmp/business-card/page.html
//   node scripts/business-card/build.mjs --out <dir>
//
// It writes one file and prints its signature. It puts nothing in a hive and
// publishes nothing (README.md, "Getting it onto a card").

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(HERE, '../..')
const CORE = resolve(SRC, 'hypercomb-core/src/index.ts')

/** The library the card's scene is drawn with, as it is published in the page
 *  today: bundled again from the installed package, it must come out the same. */
const THREE_SIG = 'b3ae48a52d15eaaa25c076bf71bb2645dfc8b8b0984e832d6ec2947a79e39e83'

const signed = text => createHash('sha256').update(text).digest('hex')
const kept = name => readFileSync(join(HERE, name), 'utf8').replace(/\r\n/g, '\n')

/** A door serves a card's page only below this many bytes (worker.js). */
const CARD_PAGE_MAX = 2_097_152

/** A part's own text, safe inside the page: a door refuses a page whose script
 *  holds `<!--` or `<script`, and `</script` would end it. */
function fits(name, text) {
  const bad = /<!--|<\/?script/i.exec(text)
  if (bad) throw new Error(`${name} holds "${bad[0]}", and a card's door would refuse the page`)
  return text
}

/** The page's scripts, split the way a door splits them (worker.js,
 *  cardPageScripts). A page a door would refuse throws, and says what is at
 *  fault: nobody should be given its signature. */
export function doorScripts(page) {
  const scripts = []
  const open = /<script(?=[\s/>])([^>]*)>/gi, close = /<\/script[\s/>]/gi
  let tag
  while ((tag = open.exec(page))) {
    const refused = why => new Error(`script ${scripts.length + 1} of the page, ${tag[0]}, ${why}: a card's door would refuse the page`)
    if (/(?:^|[\s/"'])src(?![\w-])/i.test(tag[1])) throw refused('is loaded from elsewhere')
    close.lastIndex = open.lastIndex
    const end = close.exec(page)
    if (!end) throw refused('never ends')
    const body = page.slice(open.lastIndex, end.index)
    const bad = /<!--|<script/i.exec(body)
    if (bad) throw refused(`holds "${bad[0]}"`)
    scripts.push({ open: tag[1].trim(), body })
    open.lastIndex = end.index
  }
  const size = Buffer.byteLength(page)
  if (size >= CARD_PAGE_MAX) {
    const sizes = scripts.map((one, at) => `script ${at + 1} ${one.open}`.trim() + ` ${Buffer.byteLength(one.body)}`)
    throw new Error(`the page is ${size} bytes, and a card's door serves less than ${CARD_PAGE_MAX}. Its scripts, in bytes: ${sizes.join(', ')}`)
  }
  return scripts
}

async function bundled(entry, options) {
  const made = await build({
    entryPoints: [join(HERE, entry)], bundle: true, minify: true, write: false, charset: 'utf8',
    platform: 'browser', target: 'es2022', legalComments: 'none',
    alias: { '@hypercomb/core': CORE }, ...options,
  })
  return made.outputFiles[0].text.trimEnd()
}

/** The reader, with only the part of core it uses (card-reader.core.ts). With
 *  the whole of core it also carried the store of the hive's AI key and of the
 *  bridge's codes, and started both inside a card's page. */
async function reader() {
  const text = await bundled('card-reader.entry.ts', {
    format: 'iife', globalName: 'cardReaderBundle', alias: { '@hypercomb/core': join(HERE, 'card-reader.core.ts') },
  })
  const held = ['hc:anthropic-api-key', 'hc:bridge'].find(name => text.includes(name))
  if (held) throw new Error(`card-reader.js holds "${held}": a card's page must not carry the code that loads a hive's keys. Look at what card-reader.core.ts lets in`)
  return text
}

async function three() {
  const made = await build({
    stdin: {
      contents: 'export { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"\nexport * as THREE from "three"\n',
      resolveDir: SRC, loader: 'js',
    },
    bundle: true, minify: true, format: 'esm', write: false,
  })
  const text = made.outputFiles[0].text
  if (signed(text) !== THREE_SIG) throw new Error(`three.js came out as ${signed(text)}, not ${THREE_SIG}: its version, or esbuild's, has changed. Look at the card before pinning the new one.`)
  return text
}

/** Every part of the page by the name its shell asks for it. */
export const PARTS = {
  'page.css': async () => kept('page.css'),
  'themes.json': async () => kept('themes.json').trimEnd(),
  'card.js': async () => fill('card.js', kept('card.js')),
  'card-reader.js': reader,
  'card-chat.js': async () => bundled('card-chat.entry.ts', { format: 'iife', globalName: 'cardChatBundle' }),
  'card-chat.css': async () => (await import(`data:text/javascript;base64,${Buffer.from(await bundled('card-chat.look.ts', { format: 'esm' })).toString('base64')}`)).css.trim(),
  'three.js': three,
  'animation.js': async () => kept('animation.js'),
}

const PART = /\/\*part:([\w.-]+)\*\//g

/** `text` with every part it asks for in its place. */
async function fill(name, text) {
  const asked = [...text.matchAll(PART)].map(one => one[1])
  const parts = new Map()
  for (const part of asked) {
    const make = PARTS[part]
    if (!make) throw new Error(`${name} asks for a part nobody makes: ${part}`)
    if (parts.has(part)) throw new Error(`${name} asks for ${part} twice`)
    parts.set(part, fits(part, await make()))
  }
  return text.replace(PART, (_, part) => parts.get(part))
}

/** The page as it is served: one document, whole, and one a door would serve. */
export async function cardPage() {
  const page = await fill('page.shell.html', kept('page.shell.html'))
  doorScripts(page)
  return page
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--out')
  const out = at > 0 ? resolve(process.argv[at + 1]) : resolve(SRC, '..', '.tmp', 'business-card')
  const page = await cardPage()
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'page.html'), page)
  console.log(`${join(out, 'page.html')}\n${signed(page)}  ${Buffer.byteLength(page)} bytes`)
}
