// scripts/journal-fixtures/lib/memory-bindings.ts
//
// In-memory stand-ins for the two Cloudflare bindings the worker keeps things
// in: an R2 bucket (`CONTENT`) and a KV namespace (`HIVES`, `GRANTS`). They
// answer the calls hypercomb-relay/blossom-worker/worker.js makes, the way R2
// and KV answer them, and hold everything for as long as the process lives.
// Modelled on the worker's own spec (worker.spec.js `contentBag`) and on
// essentials recipe/recipe-sharing.hosts.integration.spec.ts.

import { createHash } from 'node:crypto'

const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

interface Held {
  bytes: Uint8Array
  customMetadata?: Record<string, string>
  httpMetadata?: Record<string, string>
  uploaded: Date
  version: string
}

interface R2Range { offset?: number; length?: number; suffix?: number }

export interface PutOptions {
  customMetadata?: Record<string, string>
  httpMetadata?: Record<string, string>
  onlyIf?: Headers
  sha256?: string
}

export interface ListOptions { prefix?: string; limit?: number; cursor?: string; include?: readonly string[] }

/** The byte range a `Range: bytes=…` header asks for; throws when it cannot be satisfied (R2 does). */
function rangeOf(asked: Headers | R2Range | undefined, size: number): R2Range | undefined {
  if (!asked) return undefined
  if (!(asked instanceof Headers)) return asked
  const header = asked.get('range')
  if (!header) return undefined
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match || (!match[1] && !match[2])) throw new Error('range: garbled')
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!suffix) throw new Error('range: unsatisfiable')
    return { suffix: Math.min(suffix, size) }
  }
  const offset = Number(match[1])
  if (offset >= size) throw new Error('range: unsatisfiable')
  const last = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (last < offset) throw new Error('range: unsatisfiable')
  return { offset, length: last - offset + 1 }
}

/** An R2 bucket in memory. `objects` is the heap itself, for a harness to look into. */
export function memoryBucket() {
  const objects = new Map<string, Held>()
  const meta = (key: string, entry: Held) => ({
    key,
    size: entry.bytes.byteLength,
    etag: sha(entry.bytes),
    httpEtag: `"${sha(entry.bytes)}"`,
    uploaded: entry.uploaded,
    version: entry.version,
    customMetadata: entry.customMetadata,
    httpMetadata: entry.httpMetadata ?? {},
    writeHttpMetadata: (headers: Headers): void => {
      const type = entry.httpMetadata?.['contentType']
      if (type) headers.set('content-type', type)
    },
  })
  return {
    objects,
    head: async (key: string) => {
      const entry = objects.get(key)
      return entry ? meta(key, entry) : null
    },
    get: async (key: string, options?: { range?: Headers | R2Range }) => {
      const entry = objects.get(key)
      if (!entry) return null
      const size = entry.bytes.byteLength
      const range = rangeOf(options?.range, size)
      const slice = (): Uint8Array => {
        if (!range) return entry.bytes.slice()
        const offset = range.suffix != null ? size - range.suffix : (range.offset ?? 0)
        const length = range.suffix != null ? range.suffix : (range.length ?? size - offset)
        return entry.bytes.slice(offset, offset + length)
      }
      return {
        ...meta(key, entry),
        ...(range ? { range } : {}),
        get body() { return new Blob([slice() as Uint8Array<ArrayBuffer>]).stream() },
        arrayBuffer: async () => slice().buffer,
        text: async () => new TextDecoder().decode(slice()),
        json: async () => JSON.parse(new TextDecoder().decode(slice())) as unknown,
      }
    },
    put: async (key: string, body: unknown, options: PutOptions = {}) => {
      if (options.onlyIf?.get?.('If-None-Match') === '*' && objects.has(key)) return null
      const bytes = new Uint8Array(await new Response(body as BodyInit | null).arrayBuffer())
      // As R2 does: a put that names its digest is refused when the bytes differ.
      if (options.sha256 && sha(bytes) !== options.sha256) throw new Error('put: the bytes do not match their sha256')
      const entry: Held = {
        bytes,
        customMetadata: options.customMetadata,
        httpMetadata: options.httpMetadata,
        uploaded: new Date(Date.now()),
        version: crypto.randomUUID(),
      }
      objects.set(key, entry)
      return meta(key, entry)
    },
    // A page is `limit` keys in key order; a page that leaves keys behind is `truncated` with a
    // cursor: the last key it gave.
    list: async ({ prefix = '', limit = 1000, cursor }: ListOptions = {}) => {
      const keys = [...objects.keys()].filter(key => key.startsWith(prefix) && (cursor === undefined || key > cursor)).sort()
      const page = keys.slice(0, limit)
      const truncated = page.length < keys.length
      return { objects: page.map(key => meta(key, objects.get(key)!)), truncated, ...(truncated ? { cursor: page.at(-1) } : {}) }
    },
    delete: async (key: string | readonly string[]): Promise<void> => {
      for (const one of Array.isArray(key) ? key : [key as string]) objects.delete(one)
    },
  }
}

/** A KV namespace in memory. `values` is the namespace itself. */
export function memoryNamespace() {
  const values = new Map<string, string>()
  return {
    values,
    get: async (key: string, type?: string | { type?: string }) => {
      const value = values.get(key)
      if (value === undefined) return null
      const kind = typeof type === 'string' ? type : type?.type
      return kind === 'json' ? JSON.parse(value) as unknown : value
    },
    put: async (key: string, value: unknown): Promise<void> => { values.set(key, typeof value === 'string' ? value : String(value)) },
    delete: async (key: string): Promise<void> => { values.delete(key) },
    list: async ({ prefix = '', cursor }: { prefix?: string; cursor?: string } = {}) => {
      void cursor
      return { keys: [...values.keys()].filter(key => key.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }
    },
  }
}

export type MemoryBucket = ReturnType<typeof memoryBucket>
export type MemoryNamespace = ReturnType<typeof memoryNamespace>
