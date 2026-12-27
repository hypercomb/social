// hypercomb-essentials/scripts/shipped-files.ts
//
// THE FILES THE PACKAGE SHIPS AS THEY ARE: a picture drawn once and brought
// along, never code. A module ships as compiled JavaScript and a layer as
// JSON; until this file there was no way for a picture in the source tree to
// reach a page. This is the build's half of that way
// (src/revolucionstyle.com/decor/kit/shipped/shipped.ts is the page's half).
//
// WHAT SHIPS is every file under src/ whose name ends in one of the kinds of
// shipped-kinds.json (a row of data: ending, media type). Nothing is listed
// by hand and no folder is special: put the file beside the code that shows
// it.
//
// A SHIPPED FILE IS NAMED BY WHERE IT IS AND ADDRESSED BY WHAT IT IS. Its name
// is its path from src/ (`revolucionstyle.com/decor/.../maduro.webp`), so the
// name leads to the file. Its address is the signature of its bytes (sha256),
// the same signature the store gives the same bytes. This script writes the
// one table between the two, shipped.generated.json: name -> signature, how
// many bytes, which media type. Nobody types a signature: the table is made
// here, it is git-ignored like the folder indexes, and `npm run prepare`
// makes it again.
//
// WHERE THE BYTES GO. Named by signature, into the dev shell's content feed
// (hypercomb-dev/public/content/<sig>, which its dev server answers as
// `content/<sig>`), where the page's half asks for them one at a time, only
// when a picture is wanted. Nothing here installs a byte: the package's
// layers, bees and dependencies name none of these files. The feed only
// grows; a signature nothing names any more is a few stale bytes in an
// ignored folder, and a file is never removed here.
//
// THE DEV SERVER ANSWERS A NEW FILE FROM ITS NEXT REBUILD ON (about half a
// minute on this app), and a file landing in the feed does not start one: a
// source saved does. Until then the page's half is answered the shell's own
// page under the file's address, which it takes for a miss.
//
// THE OTHER SHELLS AND A HOST. The page's half asks the device and then the
// page's OWN origin (`content/<sig>`), and no other host. So wherever a
// shell is served from, the bytes have to be under `content/<sig>` there.
// copy-content.ts does that when a package is built (`carryShipped`): after
// it has mirrored the package it puts every shipped file, by signature, in
// the web shell's feed and in this machine's host folder (which a host
// answers as `content/<sig>`), and holds their signatures back from the
// mirror's removal of what no package names. No package names them, so no
// install downloads them: a reader fetches a picture when it is wanted.
// A shell deployed some other way (a static site that does not copy the web
// shell's `public/content`) carries them only if its deploy copies that
// folder.
//
// Deterministic: names in code-unit order, no dates, no machine paths. Same
// files, same table.
//
//   npx tsx scripts/shipped-files.ts           write the table, feed the dev shell
//   npx tsx scripts/shipped-files.ts --check   change nothing; fail when the
//                                              table on disk is not what the
//                                              files give, or a file is refused

import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const PROJECT_ROOT = resolve(dirname(__filename), '..')

/** The source tree the files are found in, and named from. */
export const SHIPPED_SRC_ROOT = join(PROJECT_ROOT, 'src')
/** The page's half, where the table and the kinds are kept. */
const SHIPPED_HOME = join(SHIPPED_SRC_ROOT, 'revolucionstyle.com', 'decor', 'kit', 'shipped')
/** The kinds of file that ship: `{ kinds: { <ending>: <media type> } }`. */
export const SHIPPED_KINDS_FILE = join(SHIPPED_HOME, 'shipped-kinds.json')
/** The table this script writes. */
export const SHIPPED_MANIFEST_FILE = join(SHIPPED_HOME, 'shipped.generated.json')
/** The dev shell's content feed: its dev server answers it as `content/<sig>`. */
export const SHIPPED_DEV_FEED = process.env['HYPERCOMB_DEV_CONTENT_DIR']
  || join(PROJECT_ROOT, '..', 'hypercomb-dev', 'public', 'content')

/** What the table says it is (shipped.ts `SHIPPED_KIND`). */
export const SHIPPED_KIND = 'shipped'
/** The most bytes one shipped file may have: the largest atom a host or a
 *  peer carries (src/sharing/visual-hosts.ts `MESH_ANSWER_MAX_BYTES`). A
 *  larger one could be named and never fetched. */
export const SHIPPED_MAX_BYTES = 8 * 1024 * 1024

export type ShippedKinds = Readonly<Record<string, string>>
export type ShippedSource = {
  /** Its path from src/, with forward slashes. */
  readonly name: string
  readonly abs: string
  /** Its media type, from its ending. */
  readonly type: string
}
export type ShippedRow = { readonly sig: string; readonly bytes: number; readonly type: string }
export type ShippedManifest = { readonly kind: typeof SHIPPED_KIND; readonly files: Readonly<Record<string, ShippedRow>> }
export type ShippedRefusal = { readonly name: string; readonly why: string }

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** One step of a name: lower-case letters, digits, and `.`, `_`, `-`, `@`
 *  inside it. So a name is one name on every file system, in every URL and
 *  in every row of data that holds it. */
const STEP = /^[a-z0-9@][a-z0-9._@-]*$/
const NAME_MAX = 200
const ENDING = /^[a-z0-9]+$/
const MEDIA_TYPE = /^[a-z]+\/[a-z0-9.+-]+$/

/** Whether a path from src/ is a name a shipped file may have. */
export const isShippedName = (name: string): boolean =>
  typeof name === 'string' && name.length > 0 && name.length <= NAME_MAX
  && name.split('/').every(step => STEP.test(step) && step !== '.' && step !== '..' && !step.endsWith('.'))

/** The kinds table, read and held to its shape. A row that is not an ending
 *  and a media type is a fault in the table, said at once. */
export const readShippedKinds = (file: string = SHIPPED_KINDS_FILE): ShippedKinds => {
  const kinds = (JSON.parse(readFileSync(file, 'utf8')) as { kinds?: unknown }).kinds
  if (!kinds || typeof kinds !== 'object' || Array.isArray(kinds)) throw new Error(`[shipped] ${file} states no kinds`)
  for (const [ending, type] of Object.entries(kinds)) {
    if (!ENDING.test(ending) || typeof type !== 'string' || !MEDIA_TYPE.test(type)) {
      throw new Error(`[shipped] ${file}: "${ending}" is not an ending with a media type`)
    }
  }
  return kinds as ShippedKinds
}

/** Every file under `srcRoot` whose ending is one of the kinds, in code-unit
 *  name order. Folders a build never reads (`node_modules`, anything whose
 *  name opens with a dot) are passed over. */
export const shippedSources = (srcRoot: string, kinds: ShippedKinds): ShippedSource[] => {
  const found: ShippedSource[] = []
  const walk = (rel: string): void => {
    for (const entry of readdirSync(rel ? join(srcRoot, rel) : srcRoot, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      const name = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) { walk(name); continue }
      if (!entry.isFile()) continue
      const dot = entry.name.lastIndexOf('.')
      const ending = dot > 0 ? entry.name.slice(dot + 1) : ''
      // Asked of the table's own rows only: an ending is never a way to
      // reach anything the table inherited.
      const type = Object.hasOwn(kinds, ending.toLowerCase()) ? kinds[ending.toLowerCase()] : undefined
      if (type) found.push({ name, abs: join(srcRoot, name), type })
    }
  }
  walk('')
  return found.sort((a, b) => byCodeUnit(a.name, b.name))
}

/**
 * The table the files give. A file that cannot ship is left out and said:
 * a name that is not plain (it would be two names on two file systems),
 * nothing in it, or more than a host carries.
 */
export const shippedManifest = (
  sources: readonly ShippedSource[],
  read: (abs: string) => Uint8Array = abs => readFileSync(abs),
): { manifest: ShippedManifest; refused: ShippedRefusal[] } => {
  const files: Record<string, ShippedRow> = {}
  const refused: ShippedRefusal[] = []
  for (const source of [...sources].sort((a, b) => byCodeUnit(a.name, b.name))) {
    if (!isShippedName(source.name)) { refused.push({ name: source.name, why: 'its name is not plain: lower-case letters, digits, and . _ - @ inside a step, 200 at most' }); continue }
    const bytes = read(source.abs)
    if (bytes.byteLength === 0) { refused.push({ name: source.name, why: 'it is empty' }); continue }
    if (bytes.byteLength > SHIPPED_MAX_BYTES) { refused.push({ name: source.name, why: `it is larger than a host carries (${SHIPPED_MAX_BYTES} bytes)` }); continue }
    files[source.name] = { sig: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.byteLength, type: source.type }
  }
  return { manifest: { kind: SHIPPED_KIND, files }, refused }
}

/** The table as it is written: two spaces, names in the order given (code
 *  unit), one newline at the end. */
export const shippedManifestText = (manifest: ShippedManifest): string => `${JSON.stringify(manifest, null, 2)}\n`

/** The table on disk as text, line endings folded; null where there is none. */
const heldText = (file: string): string | null => {
  try { return readFileSync(file, 'utf8').replace(/\r\n?/g, '\n') } catch { return null }
}

/** Write through a name of this run's own and a rename: a reader (the dev
 *  server, a second run beside this one) sees the old file or the new. */
const writeWhole = (file: string, text: string): void => {
  const incoming = `${file}.${process.pid}.incoming`
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(incoming, text, 'utf8')
    renameSync(incoming, file)
  } catch (error) {
    try { unlinkSync(incoming) } catch { /* nothing landed */ }
    throw error
  }
}

const sizeOf = (path: string): number | null => {
  try { const stat = statSync(path); return stat.isFile() ? stat.size : null } catch { return null }
}

export type ShippedFeed = { copied: number; held: number; failed: ShippedRefusal[] }

/**
 * Put every file the table names into a feed, named by its signature. The
 * name is the signature, so equal size is a whole copy and is left alone;
 * anything else is written again through a rename. Never removes a file.
 */
export const feedShipped = (manifest: ShippedManifest, sources: readonly ShippedSource[], feedDir: string): ShippedFeed => {
  const feed: ShippedFeed = { copied: 0, held: 0, failed: [] }
  const from = new Map(sources.map(source => [source.name, source.abs]))
  const done = new Set<string>()
  for (const [name, row] of Object.entries(manifest.files)) {
    if (done.has(row.sig)) continue
    done.add(row.sig)
    const target = join(feedDir, row.sig)
    if (sizeOf(target) === row.bytes) { feed.held++; continue }
    const incoming = `${target}.${process.pid}.incoming`
    try {
      mkdirSync(feedDir, { recursive: true })
      copyFileSync(from.get(name)!, incoming)
      if (sizeOf(incoming) !== row.bytes) throw new Error('short copy')
      renameSync(incoming, target)
      feed.copied++
    } catch (error) {
      try { unlinkSync(incoming) } catch { /* nothing landed */ }
      // A second run may have landed the same bytes while this one tried.
      if (sizeOf(target) === row.bytes) feed.held++
      else feed.failed.push({ name, why: error instanceof Error ? error.message : String(error) })
    }
  }
  return feed
}

const main = (): void => {
  const check = process.argv.slice(2).includes('--check')
  const sources = shippedSources(SHIPPED_SRC_ROOT, readShippedKinds())
  const { manifest, refused } = shippedManifest(sources)
  const text = shippedManifestText(manifest)
  const names = Object.keys(manifest.files)
  const total = Object.values(manifest.files).reduce((sum, row) => sum + row.bytes, 0)
  const said = `${names.length} file(s), ${(total / 1024).toFixed(1)} KB`
  for (const refusal of refused) console.warn(`[shipped] NOT SHIPPED ${refusal.name}: ${refusal.why}`)

  if (check) {
    const stale = heldText(SHIPPED_MANIFEST_FILE) !== text
    if (stale) console.error('[shipped] the table on disk is not what the files give: run `npx tsx scripts/shipped-files.ts` in hypercomb-essentials')
    else console.log(`[shipped] ${said}: the table is what the files give`)
    process.exit(stale || refused.length ? 1 : 0)
  }

  // THE BYTES FIRST, THE TABLE AFTER. The dev server answers a new file in
  // its feed only from its next rebuild on, and adding the file does not
  // start one; writing the table does, once something imports the page's
  // half. So the bytes are in the feed before the table that names them is
  // saved. With nothing to feed, the folder is not made.
  if (!existsSync(dirname(SHIPPED_DEV_FEED))) console.log('[shipped] no dev shell beside this package: nothing fed')
  else if (names.length) {
    const feed = feedShipped(manifest, sources, SHIPPED_DEV_FEED)
    console.log(`[shipped] dev feed: ${feed.copied} copied, ${feed.held} already held -> ${SHIPPED_DEV_FEED}`)
    for (const failure of feed.failed) console.warn(`[shipped] NOT FED ${failure.name}: ${failure.why}`)
  }

  const wrote = heldText(SHIPPED_MANIFEST_FILE) !== text
  if (wrote) writeWhole(SHIPPED_MANIFEST_FILE, text)
  console.log(`[shipped] ${said}: table ${wrote ? 'written' : 'unchanged'}`)
}

/** The files as they are now, and the table they give: what a ship carries.
 *  Read from the files themselves, never from the table on disk, so a
 *  target is never fed bytes the table's reader could not have asked for by
 *  another name. */
export const shippedNow = (srcRoot: string = SHIPPED_SRC_ROOT, kinds: ShippedKinds = readShippedKinds()): { sources: ShippedSource[]; manifest: ShippedManifest; refused: ShippedRefusal[] } => {
  const sources = shippedSources(srcRoot, kinds)
  return { sources, ...shippedManifest(sources) }
}

/** Run only as a script: a spec imports the helpers without writing anything. */
const invokedDirectly = (): boolean => {
  const entry = process.argv[1]
  if (!entry) return false
  const [a, b] = [resolve(entry), __filename]
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}
if (invokedDirectly()) main()
