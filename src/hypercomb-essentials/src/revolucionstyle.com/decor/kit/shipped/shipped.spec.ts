// @vitest-environment node
//
// A file the package ships, read by its name (shipped.ts).
//
// Run as node, where a Blob gives its bytes (jsdom's has no `arrayBuffer()`);
// the one test that needs a page says which page it is on.
//
// The table is the build's (scripts/shipped-files.ts); these hold what the
// page does with it: a name is a signature at once, bytes are looked for on
// the device, then at the page's own origin and nowhere else, only when
// asked, and only bytes that hash to the table's signature are answered.
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SHIPPED_KIND as BUILD_KIND, shippedManifest, shippedManifestText } from '../../../../../scripts/shipped-files.js'
import {
  SHIPPED_FEED, SHIPPED_KEPT_BYTES, SHIPPED_KIND, SHIPPED_MISS_MS, SHIPPED_PLACES, Shipped, liveShippedReads,
  shipped, shippedBytes, shippedSignature, type ShippedFile, type ShippedReads,
} from './shipped.js'

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text)
const signatureOf = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const blobOf = (bytes: Uint8Array, type = ''): Blob => new Blob([bytes as BlobPart], { type })
const rowOf = (text: string, type = 'image/webp'): ShippedFile => ({ sig: signatureOf(bytesOf(text)), bytes: bytesOf(text).byteLength, type })

const LEAF = 'the bytes of a leaf'
const BAND = 'the bytes of a band'
const TABLE = {
  kind: SHIPPED_KIND,
  files: {
    'revolucionstyle.com/decor/leaf/maduro.webp': rowOf(LEAF),
    'revolucionstyle.com/decor/leaf/maduro-again.webp': rowOf(LEAF),
    'revolucionstyle.com/decor/band/band.png': rowOf(BAND, 'image/png'),
  },
}
const LEAF_NAME = 'revolucionstyle.com/decor/leaf/maduro.webp'
const LEAF_SIG = rowOf(LEAF).sig
const BAND_NAME = 'revolucionstyle.com/decor/band/band.png'

/** Readers that hold what they are given, and say what was asked of them. */
const readsWith = (places: Partial<Record<'held' | 'fed', Record<string, Blob | Error>>> = {}) => {
  const asked: string[] = []
  let clock = 1_000
  const place = (name: 'held' | 'fed') => async (signature: string): Promise<Blob | null> => {
    asked.push(`${name}:${signature === LEAF_SIG ? 'leaf' : 'band'}`)
    const has = places[name]?.[signature]
    if (has instanceof Error) throw has
    return has ?? null
  }
  const reads: ShippedReads = {
    held: place('held'),
    fed: place('fed'),
    sign: async bytes => signatureOf(new Uint8Array(bytes)),
    now: () => clock,
  }
  return { reads, asked, later: (ms: number) => { clock += ms } }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('a shipped file, by its name', () => {
  it('is a signature at once, from the table, and asks nobody', () => {
    const { reads, asked } = readsWith()
    const files = new Shipped(TABLE, reads)
    expect(files.signature(LEAF_NAME)).toBe(LEAF_SIG)
    expect(files.file(BAND_NAME)).toEqual(rowOf(BAND, 'image/png'))
    expect(files.names()).toEqual(Object.keys(TABLE.files))
    expect(asked).toEqual([])
  })

  it('is null where the package ships no such file, and asks nobody for it', async () => {
    const { reads, asked } = readsWith()
    const files = new Shipped(TABLE, reads)
    expect(files.signature('revolucionstyle.com/decor/leaf/claro.webp')).toBeNull()
    expect(files.file('toString')).toBeNull()
    expect(await files.read('revolucionstyle.com/decor/leaf/claro.webp')).toBeNull()
    expect(await files.read('')).toBeNull()
    expect(asked).toEqual([])
  })

  it('is its bytes, with the media type the table gives it', async () => {
    const { reads } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF), 'application/octet-stream') } })
    const blob = await new Shipped(TABLE, reads).read(LEAF_NAME)
    expect(blob?.type).toBe('image/webp')
    expect(new TextDecoder().decode(await blob!.arrayBuffer())).toBe(LEAF)
  })
})

describe('where the bytes are looked for', () => {
  it('asks the device first, and nothing further when it holds them', async () => {
    const { reads, asked } = readsWith({ held: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) }, fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    expect(await new Shipped(TABLE, reads).read(LEAF_NAME)).not.toBeNull()
    expect(asked).toEqual(['held:leaf'])
  })

  it('then the page\'s own origin, and that is all', async () => {
    const fed = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    expect(await new Shipped(TABLE, fed.reads).read(LEAF_NAME)).not.toBeNull()
    expect(fed.asked).toEqual(['held:leaf', 'fed:leaf'])
    expect([...SHIPPED_PLACES]).toEqual(['held', 'fed'])
  })

  it('asks no host: readers that could reach one are never asked, whatever they hold', async () => {
    // A reader beyond the two (the store's full read, which goes on to the
    // hive's hosts) is not a place a shipped file is looked for.
    const { reads, asked } = readsWith()
    const hosted = vi.fn(async () => blobOf(bytesOf(LEAF)))
    const files = new Shipped(TABLE, { ...reads, hosted } as ShippedReads)
    expect(await files.read(LEAF_NAME)).toBeNull()
    expect(asked).toEqual(['held:leaf', 'fed:leaf'])
    expect(hosted).not.toHaveBeenCalled()
  })

  it('goes on past a place that fails', async () => {
    const { reads, asked } = readsWith({ held: { [LEAF_SIG]: new Error('no store') }, fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    expect(await new Shipped(TABLE, reads).read(LEAF_NAME)).not.toBeNull()
    expect(asked).toEqual(['held:leaf', 'fed:leaf'])
  })

  it('is null, and never a rejection, when no place has them', async () => {
    const { reads } = readsWith({ held: { [LEAF_SIG]: new Error('a') }, fed: { [LEAF_SIG]: new Error('b') } })
    await expect(new Shipped(TABLE, reads).read(LEAF_NAME)).resolves.toBeNull()
  })

  it('fetches nothing until a file is asked for, and then that file alone', async () => {
    const { reads, asked } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    const files = new Shipped(TABLE, reads)
    files.names(); files.signature(BAND_NAME); files.file(LEAF_NAME)
    expect(asked).toEqual([])
    await files.read(LEAF_NAME)
    expect(asked.some(ask => ask.endsWith('band'))).toBe(false)
  })
})

describe('what comes back is checked', () => {
  it('takes no bytes that are not the file\'s own: a shell\'s page under the name is a miss', async () => {
    const page = blobOf(bytesOf('<!doctype html><title>the shell</title>'), 'text/html')
    const { reads, asked } = readsWith({ fed: { [LEAF_SIG]: page } })
    expect(await new Shipped(TABLE, reads).read(LEAF_NAME)).toBeNull()
    expect(asked).toEqual(['held:leaf', 'fed:leaf'])
    // The device's own copy is taken past a feed that answers its page.
    const held = readsWith({ held: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) }, fed: { [LEAF_SIG]: page } })
    const blob = await new Shipped(TABLE, held.reads).read(LEAF_NAME)
    expect(new TextDecoder().decode(await blob!.arrayBuffer())).toBe(LEAF)
  })

  it('takes no bytes of the right length and the wrong content', async () => {
    const forged = blobOf(bytesOf(LEAF.replace('leaf', 'loaf')))
    expect(forged.size).toBe(bytesOf(LEAF).byteLength)
    const { reads } = readsWith({ held: { [LEAF_SIG]: forged }, fed: { [LEAF_SIG]: forged } })
    expect(await new Shipped(TABLE, reads).read(LEAF_NAME)).toBeNull()
  })

  it('does not hash what is not the file\'s length', async () => {
    const sign = vi.fn(async (bytes: ArrayBuffer) => signatureOf(new Uint8Array(bytes)))
    const { reads } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf('short')) } })
    expect(await new Shipped(TABLE, { ...reads, sign }).read(LEAF_NAME)).toBeNull()
    expect(sign).not.toHaveBeenCalled()
  })
})

describe('by its signature', () => {
  it('reads what the table names', async () => {
    const { reads } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    expect((await new Shipped(TABLE, reads).bytes(LEAF_SIG))?.type).toBe('image/webp')
  })

  it('asks nobody for a signature the table does not name: it is no way to a stranger\'s bytes', async () => {
    const stranger = signatureOf(bytesOf('somebody else\'s picture'))
    const { reads, asked } = readsWith({ held: { [stranger]: blobOf(bytesOf('somebody else\'s picture')) } })
    const files = new Shipped(TABLE, reads)
    expect(await files.bytes(stranger)).toBeNull()
    expect(await files.bytes('')).toBeNull()
    expect(await files.bytes(LEAF_NAME)).toBeNull()
    expect(asked).toEqual([])
  })

  it('is one file for two names of the same bytes', async () => {
    const { reads, asked } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    const files = new Shipped(TABLE, reads)
    const [one, two] = await Promise.all([files.read(LEAF_NAME), files.read('revolucionstyle.com/decor/leaf/maduro-again.webp')])
    expect(one).toBe(two)
    expect(asked).toEqual(['held:leaf', 'fed:leaf'])
  })
})

describe('asked again', () => {
  it('shares one ask between two askers, and keeps what was read', async () => {
    const { reads, asked } = readsWith({ fed: { [LEAF_SIG]: blobOf(bytesOf(LEAF)) } })
    const files = new Shipped(TABLE, reads)
    const [one, two] = await Promise.all([files.read(LEAF_NAME), files.bytes(LEAF_SIG)])
    expect(one).toBe(two)
    expect(await files.read(LEAF_NAME)).toBe(one)
    expect(asked).toEqual(['held:leaf', 'fed:leaf'])
  })

  it('does not ask again for a minute after a miss, and then asks again', async () => {
    const places: { fed: Record<string, Blob> } = { fed: {} }
    const { reads, asked, later } = readsWith(places)
    const files = new Shipped(TABLE, reads)
    expect(await files.read(LEAF_NAME)).toBeNull()
    expect(asked).toHaveLength(2)
    // The feed is filled meanwhile: the miss still stands for its minute.
    places.fed[LEAF_SIG] = blobOf(bytesOf(LEAF))
    later(SHIPPED_MISS_MS - 1)
    expect(await files.read(LEAF_NAME)).toBeNull()
    expect(asked).toHaveLength(2)
    later(1)
    expect(await files.read(LEAF_NAME)).not.toBeNull()
    expect(asked).toHaveLength(4)
  })

  it('keeps no more bytes than its limit: the least recently asked for goes first', async () => {
    // A few leaves' files, never everything the package ships (some 7 MB).
    expect(SHIPPED_KEPT_BYTES).toBeLessThanOrEqual(2 * 1024 * 1024)
    const big = (fill: number): Uint8Array => new Uint8Array(SHIPPED_KEPT_BYTES / 2).fill(fill)
    const rows = Object.fromEntries([1, 2, 3].map(n => [`pictures/${n}.webp`, { sig: signatureOf(big(n)), bytes: big(n).byteLength, type: 'image/webp' }]))
    const fed = Object.fromEntries([1, 2, 3].map(n => [rows[`pictures/${n}.webp`]!.sig, blobOf(big(n))]))
    let reads = 0
    const files = new Shipped({ kind: SHIPPED_KIND, files: rows }, {
      held: async () => null,
      fed: async signature => { reads++; return fed[signature] ?? null },
      sign: async bytes => signatureOf(new Uint8Array(bytes)),
      now: () => 0,
    })
    await files.read('pictures/1.webp')
    await files.read('pictures/2.webp')
    await files.read('pictures/1.webp')
    expect(reads).toBe(2)
    // A third does not fit beside the two: the second, asked for longest ago, goes.
    await files.read('pictures/3.webp')
    await files.read('pictures/1.webp')
    expect(reads).toBe(3)
    await files.read('pictures/2.webp')
    expect(reads).toBe(4)
  })
})

describe('a table that is not one', () => {
  it('holds nothing, and a row that is not a file is left out', () => {
    const { reads } = readsWith()
    for (const not of [null, undefined, 'shipped', [], {}, { kind: 'other', files: TABLE.files }, { kind: SHIPPED_KIND }, { kind: SHIPPED_KIND, files: null }]) {
      expect(new Shipped(not, reads).names(), JSON.stringify(not)).toEqual([])
    }
    const files = new Shipped({
      kind: SHIPPED_KIND,
      files: {
        'good.webp': rowOf(LEAF),
        'no-signature.webp': { sig: 'maduro', bytes: 4, type: 'image/webp' },
        'upper-case.webp': { ...rowOf(LEAF), sig: LEAF_SIG.toUpperCase() },
        'empty.webp': { ...rowOf(LEAF), bytes: 0 },
        'no-type.webp': { ...rowOf(LEAF), type: '' },
        'not-a-row.webp': 'a leaf',
      },
    }, reads)
    expect(files.names()).toEqual(['good.webp'])
  })
})

describe('the page\'s own readers', () => {
  /** Stand on a page: where it is, and what its relative addresses are read against. */
  const onPage = (at: string, base = at): void => {
    vi.stubGlobal('location', new URL(at))
    vi.stubGlobal('document', { baseURI: base })
  }

  it('ask the hive\'s store locally, for what the device holds', async () => {
    const local = blobOf(bytesOf('local'))
    const store = { getResourceLocal: vi.fn(async () => local), getResource: vi.fn(async () => blobOf(bytesOf('host'))) }
    vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
    expect(await liveShippedReads.held(LEAF_SIG)).toBe(local)
    expect(store.getResourceLocal).toHaveBeenCalledWith(LEAF_SIG)
    expect(store.getResource).not.toHaveBeenCalled()
  })

  it('never ask the store\'s full read, which goes on to the hive\'s hosts: a file neither the device nor the feed holds is a miss', async () => {
    // The store answers every full read with the file's own bytes, as a host would.
    const store = { getResourceLocal: vi.fn(async () => null), getResource: vi.fn(async () => blobOf(bytesOf(LEAF))) }
    vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) })
    const fetched = vi.fn(async () => new Response('no', { status: 404 }))
    vi.stubGlobal('fetch', fetched)
    onPage('http://localhost:4362/cigar-journal', 'http://localhost:4362/')
    expect(await new Shipped(TABLE, liveShippedReads).read(LEAF_NAME)).toBeNull()
    expect(store.getResourceLocal).toHaveBeenCalledWith(LEAF_SIG)
    expect(store.getResource).not.toHaveBeenCalled()
    // One request, to the page's own origin.
    expect(fetched.mock.calls.map(call => new URL(String((call as unknown as [URL])[0])).origin)).toEqual(['http://localhost:4362'])
    expect(Object.keys(liveShippedReads).sort()).toEqual(['fed', 'held', 'now', 'sign'])
  })

  it('answer null where there is no store', async () => {
    vi.stubGlobal('ioc', undefined)
    expect(await liveShippedReads.held(LEAF_SIG)).toBeNull()
    vi.stubGlobal('ioc', { get: () => undefined })
    expect(await liveShippedReads.held(LEAF_SIG)).toBeNull()
  })

  it('ask the page\'s own origin for content/<signature>, and follow it nowhere else', async () => {
    const fetched = vi.fn(async () => new Response(blobOf(bytesOf(LEAF))))
    vi.stubGlobal('fetch', fetched)
    onPage('http://localhost:4362/cigar-journal', 'http://localhost:4362/')
    const blob = await liveShippedReads.fed(LEAF_SIG)
    expect(blob?.size).toBe(bytesOf(LEAF).byteLength)
    const [url, init] = fetched.mock.calls[0] as unknown as [URL, RequestInit]
    expect(String(url)).toBe(`http://localhost:4362/${SHIPPED_FEED}/${LEAF_SIG}`)
    expect(init.redirect).toBe('error')
  })

  it('read the feed beside the shell, wherever the shell is served from', async () => {
    const fetched = vi.fn(async () => new Response(blobOf(bytesOf(LEAF))))
    vi.stubGlobal('fetch', fetched)
    onPage('https://hive.test/app/journal/today', 'https://hive.test/app/')
    await liveShippedReads.fed(LEAF_SIG)
    expect(String((fetched.mock.calls[0] as unknown as [URL])[0])).toBe(`https://hive.test/app/${SHIPPED_FEED}/${LEAF_SIG}`)
  })

  it('ask nothing of a base that is another origin, of a page that is no web page, or where there is no page', async () => {
    const fetched = vi.fn(async () => new Response(blobOf(bytesOf(LEAF))))
    vi.stubGlobal('fetch', fetched)
    onPage('https://hive.test/journal', 'https://elsewhere.test/')
    expect(await liveShippedReads.fed(LEAF_SIG)).toBeNull()
    onPage('file:///C:/a/page.html')
    expect(await liveShippedReads.fed(LEAF_SIG)).toBeNull()
    vi.stubGlobal('document', undefined)
    expect(await liveShippedReads.fed(LEAF_SIG)).toBeNull()
    expect(fetched).not.toHaveBeenCalled()
  })

  it('take an answer that is not ok as nothing there', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })))
    onPage('http://localhost:4362/')
    expect(await liveShippedReads.fed(LEAF_SIG)).toBeNull()
  })

  it('sign as the store signs: sha256, lower-case hex', async () => {
    expect(await liveShippedReads.sign(bytesOf(LEAF).buffer as ArrayBuffer)).toBe(LEAF_SIG)
  })
})

describe('the build\'s table', () => {
  it('is the table this reads: what the build writes for a file is the file here', async () => {
    expect(BUILD_KIND).toBe(SHIPPED_KIND)
    const { manifest } = shippedManifest(
      [{ name: 'a.com/band.png', abs: 'band', type: 'image/png' }],
      () => bytesOf(BAND),
    )
    const { reads } = readsWith({ fed: { [rowOf(BAND).sig]: blobOf(bytesOf(BAND)) } })
    const files = new Shipped(JSON.parse(shippedManifestText(manifest)), reads)
    expect(files.file('a.com/band.png')).toEqual(rowOf(BAND, 'image/png'))
    expect((await files.read('a.com/band.png'))?.type).toBe('image/png')
  })
})

describe('the package\'s own table', () => {
  it('answers null for a name it does not hold, at once and when read', async () => {
    const fetched = vi.fn()
    vi.stubGlobal('fetch', fetched)
    expect(shippedSignature('revolucionstyle.com/decor/kit/shipped/no-such-picture.webp')).toBeNull()
    expect(await shipped('revolucionstyle.com/decor/kit/shipped/no-such-picture.webp')).toBeNull()
    expect(await shippedBytes(signatureOf(bytesOf('nobody ships this')))).toBeNull()
    expect(fetched).not.toHaveBeenCalled()
  })
})
