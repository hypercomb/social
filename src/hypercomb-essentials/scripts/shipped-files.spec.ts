// @vitest-environment node
//
// shipped-files.spec.ts: the table of shipped files is what the files give,
// and the feed is their bytes under their signatures.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  SHIPPED_KIND, SHIPPED_MAX_BYTES, feedShipped, isShippedName, readShippedKinds, shippedManifest, shippedManifestText, shippedSources,
  type ShippedKinds,
} from './shipped-files.js'

const KINDS: ShippedKinds = { webp: 'image/webp', png: 'image/png' }
const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

let root: string
let src: string
let feed: string
const put = (name: string, text: string): void => {
  mkdirSync(dirname(join(src, name)), { recursive: true })
  writeFileSync(join(src, name), text)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shipped-files-'))
  src = join(root, 'src')
  feed = join(root, 'feed', 'content')
  mkdirSync(src)
})
afterEach(() => { rmSync(root, { recursive: true, force: true }) })

describe('what ships', () => {
  it('is every file whose ending is a kind, named by its path from src, in code-unit order', () => {
    put('b.com/leaf/maduro.webp', 'maduro')
    put('a.com/band.png', 'band')
    put('a.com/Zeta/x.webp', 'x')
    put('a.com/band.ts', 'code')
    put('a.com/notes.md', 'words')
    put('a.com/.cache/skipped.webp', 'no')
    put('a.com/node_modules/pkg/skipped.png', 'no')
    expect(shippedSources(src, KINDS).map(source => [source.name, source.type])).toEqual([
      ['a.com/Zeta/x.webp', 'image/webp'],
      ['a.com/band.png', 'image/png'],
      ['b.com/leaf/maduro.webp', 'image/webp'],
    ])
  })

  it('takes an ending in any case, and nothing the kinds only inherited', () => {
    put('a.com/loud.WEBP', 'loud')
    put('a.com/x.constructor', 'no')
    put('a.com/x.toString', 'no')
    put('a.com/webp', 'no ending at all')
    put('a.com/.webp', 'a dot file')
    expect(shippedSources(src, KINDS).map(source => source.name)).toEqual(['a.com/loud.WEBP'])
  })

  it('reads its kinds from the table beside the page\'s half: endings and media types', () => {
    const kinds = readShippedKinds()
    expect(kinds['webp']).toBe('image/webp')
    for (const [ending, type] of Object.entries(kinds)) {
      expect(ending).toMatch(/^[a-z0-9]+$/)
      expect(type).toMatch(/^image\//)
    }
  })

  it('refuses a kinds table that is not endings and media types', () => {
    const file = join(root, 'kinds.json')
    for (const not of [{}, { kinds: [] }, { kinds: { WEBP: 'image/webp' } }, { kinds: { webp: 'a picture' } }, { kinds: { webp: 7 } }]) {
      writeFileSync(file, JSON.stringify(not))
      expect(() => readShippedKinds(file), JSON.stringify(not)).toThrow(/\[shipped\]/)
    }
  })
})

describe('the table', () => {
  it('gives each file the signature of its bytes, how many they are, and its media type', () => {
    put('a.com/band.png', 'band')
    put('b.com/leaf/maduro.webp', 'maduro')
    const { manifest, refused } = shippedManifest(shippedSources(src, KINDS))
    expect(refused).toEqual([])
    expect(manifest).toEqual({
      kind: SHIPPED_KIND,
      files: {
        'a.com/band.png': { sig: sha('band'), bytes: 4, type: 'image/png' },
        'b.com/leaf/maduro.webp': { sig: sha('maduro'), bytes: 6, type: 'image/webp' },
      },
    })
  })

  it('is the same text for the same files, however they were listed, and ends in one newline', () => {
    put('b.com/leaf/maduro.webp', 'maduro')
    put('a.com/band.png', 'band')
    const sources = shippedSources(src, KINDS)
    const text = shippedManifestText(shippedManifest(sources).manifest)
    expect(shippedManifestText(shippedManifest([...sources].reverse()).manifest)).toBe(text)
    expect(text.endsWith('}\n')).toBe(true)
    expect(text).not.toContain('\r')
    // No date, no machine path: nothing but names, signatures, lengths, types.
    expect(text).not.toContain(root.replace(/\\/g, '/'))
    expect(Object.keys(JSON.parse(text).files)).toEqual(['a.com/band.png', 'b.com/leaf/maduro.webp'])
  })

  it('changes a file\'s signature with its bytes and nothing else', () => {
    put('a.com/band.png', 'band')
    const before = shippedManifest(shippedSources(src, KINDS)).manifest.files['a.com/band.png']!.sig
    put('a.com/band.png', 'band, redrawn')
    expect(shippedManifest(shippedSources(src, KINDS)).manifest.files['a.com/band.png']!.sig).not.toBe(before)
    put('a.com/band.png', 'band')
    expect(shippedManifest(shippedSources(src, KINDS)).manifest.files['a.com/band.png']!.sig).toBe(before)
  })

  it('leaves out, and says, a file that cannot ship: a name that is not plain, nothing in it, more than a host carries', () => {
    put('a.com/good.webp', 'good')
    put('a.com/Upper/x.webp', 'x')
    put('a.com/two words.webp', 'x')
    put('a.com/empty.webp', '')
    const sources = [...shippedSources(src, KINDS), { name: 'a.com/vast.webp', abs: 'vast', type: 'image/webp' }]
    const { manifest, refused } = shippedManifest(sources, abs => (abs === 'vast' ? new Uint8Array(SHIPPED_MAX_BYTES + 1) : readFileSync(abs)))
    expect(Object.keys(manifest.files)).toEqual(['a.com/good.webp'])
    expect(refused.map(refusal => refusal.name).sort()).toEqual(['a.com/Upper/x.webp', 'a.com/empty.webp', 'a.com/two words.webp', 'a.com/vast.webp'])
    expect(refused.find(refusal => refusal.name === 'a.com/empty.webp')?.why).toBe('it is empty')
  })

  it('knows a plain name', () => {
    for (const name of ['revolucionstyle.com/decor/kit/parts/leaf/maduro-oily/colour.webp', '@scope/x_1.png', 'a.webp']) expect(isShippedName(name), name).toBe(true)
    for (const name of ['', 'A.webp', 'a b.webp', '../a.webp', 'a//b.webp', 'a/./b.webp', '/a.webp', 'a.webp/', 'a\\b.webp', 'a/b.', `${'a'.repeat(200)}.webp`]) expect(isShippedName(name), name).toBe(false)
  })
})

describe('the feed', () => {
  it('holds each file\'s bytes under its signature, once for two names of the same bytes', () => {
    put('a.com/band.png', 'band')
    put('a.com/band-again.png', 'band')
    put('b.com/leaf/maduro.webp', 'maduro')
    const sources = shippedSources(src, KINDS)
    const { manifest } = shippedManifest(sources)
    expect(feedShipped(manifest, sources, feed)).toEqual({ copied: 2, held: 0, failed: [] })
    expect(readdirSync(feed).sort()).toEqual([sha('band'), sha('maduro')].sort())
    expect(readFileSync(join(feed, sha('maduro')), 'utf8')).toBe('maduro')
  })

  it('leaves alone what it already holds whole, and writes again what a torn copy left short', () => {
    put('a.com/band.png', 'band')
    put('b.com/leaf/maduro.webp', 'maduro')
    const sources = shippedSources(src, KINDS)
    const { manifest } = shippedManifest(sources)
    feedShipped(manifest, sources, feed)
    expect(feedShipped(manifest, sources, feed)).toEqual({ copied: 0, held: 2, failed: [] })
    writeFileSync(join(feed, sha('maduro')), 'mad')
    expect(feedShipped(manifest, sources, feed)).toEqual({ copied: 1, held: 1, failed: [] })
    expect(readFileSync(join(feed, sha('maduro')), 'utf8')).toBe('maduro')
    expect(readdirSync(feed).every(name => /^[0-9a-f]{64}$/.test(name))).toBe(true)
  })

  it('never removes a file: what a redrawn picture leaves behind stays, and so does anything else there', () => {
    put('a.com/band.png', 'band')
    let sources = shippedSources(src, KINDS)
    feedShipped(shippedManifest(sources).manifest, sources, feed)
    writeFileSync(join(feed, 'somebody-elses'), 'kept')
    put('a.com/band.png', 'band, redrawn')
    sources = shippedSources(src, KINDS)
    feedShipped(shippedManifest(sources).manifest, sources, feed)
    expect(readdirSync(feed).sort()).toEqual([sha('band'), sha('band, redrawn'), 'somebody-elses'].sort())
  })

  it('says what it could not feed, and feeds the rest', () => {
    put('a.com/band.png', 'band')
    put('b.com/leaf/maduro.webp', 'maduro')
    const sources = shippedSources(src, KINDS)
    const { manifest } = shippedManifest(sources)
    rmSync(join(src, 'a.com/band.png'))
    const fed = feedShipped(manifest, sources, feed)
    expect(fed.copied).toBe(1)
    expect(fed.failed.map(failure => failure.name)).toEqual(['a.com/band.png'])
    expect(existsSync(join(feed, sha('maduro')))).toBe(true)
    expect(readdirSync(feed)).toEqual([sha('maduro')])
  })
})
