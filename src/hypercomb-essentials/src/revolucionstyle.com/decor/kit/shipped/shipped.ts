// revolucionstyle.com/decor/kit/shipped/shipped.ts
//
// A FILE THE PACKAGE SHIPS, READ BY ITS NAME (a picture drawn once and
// brought along: an answer's row picture, a wrapper's leaf).
//
// A shipped file is a file in the source tree. It is NAMED BY WHERE IT IS,
// its path from hypercomb-essentials/src, and ADDRESSED BY WHAT IT IS, the
// signature of its bytes. The build writes the one table between the two
// (shipped.generated.json, scripts/shipped-files.ts): nobody types a
// signature, and a row of data names a file by its name.
//
//   shippedSignature(name)   the file's signature, at once, from the table;
//                            null where the package ships no such file
//   shipped(name)            its bytes, with its media type; null where they
//                            are not to be had
//   shippedBytes(signature)  the same by signature, for what holds only the
//                            signature (`AnswerPictures.still`, decor.ts)
//
// NULL IS AN ANSWER. Every caller has a plain version to show while the
// bytes are on their way and where there are none: no such file, the device
// offline, a host that does not hold it. Nothing here throws or rejects.
//
// NOTHING IS FETCHED UNTIL IT IS ASKED FOR. The table is a few bytes a file
// and rides with this module; the files themselves are named by no layer,
// bee or dependency, so an install carries none of them. A picture is one
// request, the first time something shows it.
//
// WHERE THE BYTES ARE LOOKED FOR, in this order, the first that holds them:
//
//   1. this page's memory: what was read already (up to SHIPPED_KEPT_BYTES);
//   2. the device: the hive's own store, read locally, no request;
//   3. the page's own origin: `content/<signature>`, the feed the build
//      fills beside a shell (scripts/shipped-files.ts feeds the dev shell).
//      Its own origin only, never another host.
//
// NO OTHER HOST IS EVER ASKED. A shipped file is the package's own: it is on
// the device, or beside the shell that runs the package, or it is not to be
// had and the plain version stands. The store's full read (`getResource`)
// goes on to the hive's hosts when the device misses, and would tell a host
// which leaf someone picked; it is never called here.
//
// WHATEVER COMES BACK IS CHECKED. Only bytes of the table's length that
// hash to the table's signature are answered, so nothing a feed sends under
// a name can stand for the file (a shell answers a path it does not have
// with its own page; that is a miss here, not a picture).
//
// ONLY WHAT THE TABLE NAMES IS ASKED FOR. `shippedBytes` given a signature
// the table does not hold answers null and asks nobody: this is no way to
// reach a stranger's bytes. For a picture someone took, ask the scene
// (kit/pictures.ts).
//
// A MISS IS REMEMBERED FOR A MINUTE, so a list repainting does not ask for
// the same absent file once a frame; then it is asked for again, since a
// feed may have been filled since.

import { SignatureService } from '@hypercomb/core'
import TABLE from './shipped.generated.json' with { type: 'json' }

/** What the table says it is. */
export const SHIPPED_KIND = 'shipped'
/** The folder of the page's own origin the build feeds, a file to a signature. */
export const SHIPPED_FEED = 'content'
/** How long a file that was not to be had is not asked for again. */
export const SHIPPED_MISS_MS = 60_000
/** How many bytes of files already read are kept in the page's memory: a
 *  leaf's three maps are some 0.4 MB and the grain's tile as much, so this is
 *  the leaf worn, the one it crosses from and a few stills. Everything the
 *  package ships is under 7 MB, so a larger limit kept ALL of it for good. */
export const SHIPPED_KEPT_BYTES = 2 * 1024 * 1024

/** One shipped file, as the table holds it. */
export interface ShippedFile {
  /** The signature of its bytes: 64 lower-case hex. */
  readonly sig: string
  /** How many bytes it is. */
  readonly bytes: number
  /** Its media type (`image/webp`). */
  readonly type: string
}

/** The table the build writes: every shipped file by its name. */
export interface ShippedManifest {
  readonly kind: string
  readonly files: Readonly<Record<string, ShippedFile>>
}

/** Where bytes are looked for. Each answers the bytes it has under a
 *  signature, as they came, or null; none need check them. */
export interface ShippedReads {
  /** What the device already holds. Never a request. */
  held(signature: string): Promise<Blob | null>
  /** What the page's own origin feeds. */
  fed(signature: string): Promise<Blob | null>
  /** sha256 of bytes, as lower-case hex. */
  sign(bytes: ArrayBuffer): Promise<string>
  now(): number
}

/** Where a shipped file's bytes are looked for, in order. The whole list:
 *  nothing else is ever asked. */
export const SHIPPED_PLACES = Object.freeze(['held', 'fed'] as const)

const SIGNATURE = /^[0-9a-f]{64}$/

const isFile = (row: unknown): row is ShippedFile => {
  const file = row as Partial<ShippedFile> | null
  return typeof file === 'object' && file !== null
    && typeof file.sig === 'string' && SIGNATURE.test(file.sig)
    && typeof file.bytes === 'number' && Number.isInteger(file.bytes) && file.bytes > 0
    && typeof file.type === 'string' && file.type.length > 0
}

/** The shipped files of one table, read through one set of readers. */
export class Shipped {
  readonly #reads: ShippedReads
  readonly #byName = new Map<string, ShippedFile>()
  readonly #bySignature = new Map<string, ShippedFile>()
  /** Asks in flight, by signature: two askers share one. */
  readonly #asking = new Map<string, Promise<Blob | null>>()
  /** What was read, least recently asked for first. */
  readonly #kept = new Map<string, Blob>()
  #keptBytes = 0
  /** Until when a signature that was not to be had is not asked for. */
  readonly #missedUntil = new Map<string, number>()

  /** A table that is not one, and a row that is not a file, hold nothing. */
  constructor(manifest: unknown, reads: ShippedReads) {
    this.#reads = reads
    const table = manifest as Partial<ShippedManifest> | null
    const files = table?.kind === SHIPPED_KIND && typeof table.files === 'object' && table.files !== null ? table.files : {}
    for (const [name, row] of Object.entries(files)) {
      if (!isFile(row)) continue
      const file = Object.freeze({ sig: row.sig, bytes: row.bytes, type: row.type })
      this.#byName.set(name, file)
      if (!this.#bySignature.has(file.sig)) this.#bySignature.set(file.sig, file)
    }
  }

  /** Every name the table holds, in its order. */
  names(): readonly string[] { return [...this.#byName.keys()] }

  /** The file a name is, or null. */
  file(name: string): ShippedFile | null { return this.#byName.get(name) ?? null }

  /** A name's signature, or null where no such file is shipped. */
  signature(name: string): string | null { return this.#byName.get(name)?.sig ?? null }

  /** A named file's bytes, or null. */
  read(name: string): Promise<Blob | null> {
    const file = this.#byName.get(name)
    return file ? this.bytes(file.sig) : Promise.resolve(null)
  }

  /** The bytes of a signature the table names, or null. */
  bytes(signature: string): Promise<Blob | null> {
    const file = this.#bySignature.get(signature)
    if (!file) return Promise.resolve(null)
    const kept = this.#kept.get(file.sig)
    if (kept) {
      this.#kept.delete(file.sig)
      this.#kept.set(file.sig, kept)
      return Promise.resolve(kept)
    }
    const asking = this.#asking.get(file.sig)
    if (asking) return asking
    if (this.#reads.now() < (this.#missedUntil.get(file.sig) ?? 0)) return Promise.resolve(null)
    const ask = this.#find(file)
      .catch(() => null)
      .then(blob => {
        this.#asking.delete(file.sig)
        if (blob) this.#keep(file.sig, blob)
        else this.#missedUntil.set(file.sig, this.#reads.now() + SHIPPED_MISS_MS)
        return blob
      })
    this.#asking.set(file.sig, ask)
    return ask
  }

  /** The first place that holds the file's own bytes: the device, then the
   *  page's own origin. Never a host. */
  async #find(file: ShippedFile): Promise<Blob | null> {
    for (const place of SHIPPED_PLACES) {
      let blob: Blob | null = null
      try { blob = await this.#reads[place](file.sig) } catch { blob = null }
      if (!blob || blob.size !== file.bytes) continue
      try {
        if (await this.#reads.sign(await blob.arrayBuffer()) !== file.sig) continue
      } catch { continue }
      return blob.type === file.type ? blob : blob.slice(0, blob.size, file.type)
    }
    return null
  }

  #keep(signature: string, blob: Blob): void {
    this.#missedUntil.delete(signature)
    // A file larger than all that is kept is handed over and not kept.
    if (blob.size > SHIPPED_KEPT_BYTES) return
    this.#kept.set(signature, blob)
    this.#keptBytes += blob.size
    for (const [oldest, held] of this.#kept) {
      if (this.#keptBytes <= SHIPPED_KEPT_BYTES) break
      this.#kept.delete(oldest)
      this.#keptBytes -= held.size
    }
  }
}

// ── the readers of a page ─────────────────────────────────────────────

/** As much of the hive's store as a shipped file is read through: what the
 *  device holds, and no more (its full read asks the hive's hosts). */
interface ShippedStore {
  getResourceLocal?(signature: string): Promise<Blob | null>
}

const hiveStore = (): ShippedStore | undefined =>
  (globalThis as { ioc?: { get?<T>(key: string): T | undefined } }).ioc?.get?.<ShippedStore>('@hypercomb.social/Store')

/** `content/<signature>` on the page's own origin, as it came; null for
 *  anything else, a page without an origin, and a redirect (the feed is
 *  never a way to another host). */
async function fedByOrigin(signature: string): Promise<Blob | null> {
  if (typeof fetch !== 'function' || typeof document === 'undefined' || typeof location === 'undefined') return null
  let url: URL
  try { url = new URL(`${SHIPPED_FEED}/${signature}`, document.baseURI) } catch { return null }
  if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) return null
  const answer = await fetch(url, { redirect: 'error' })
  return answer.ok ? await answer.blob() : null
}

/** The readers of the page this module runs in. */
export const liveShippedReads: ShippedReads = {
  held: async signature => (await hiveStore()?.getResourceLocal?.(signature)) ?? null,
  fed: fedByOrigin,
  sign: bytes => SignatureService.sign(bytes),
  now: () => Date.now(),
}

/** The package's own shipped files. */
const SHIPPED = new Shipped(TABLE, liveShippedReads)

/** A shipped file's signature, by its name (its path from
 *  hypercomb-essentials/src); null where the package ships no such file. */
export const shippedSignature = (name: string): string | null => SHIPPED.signature(name)

/** A shipped file's bytes, by its name, with its media type. Null where no
 *  such file is shipped or its bytes are not to be had. Never rejects. */
export const shipped = (name: string): Promise<Blob | null> => SHIPPED.read(name)

/** A shipped file's bytes, by its signature. Null for a signature the
 *  package's table does not name, which is asked of nobody. Never rejects. */
export const shippedBytes = (signature: string): Promise<Blob | null> => SHIPPED.bytes(signature)
