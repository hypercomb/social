// @vitest-environment node
//
// copy-content-shipped.spec.ts: a ship carries the shipped files (pictures the
// package's code asks for by signature, of the page's own origin) to every
// target, and the mirror does not take them away again. No package names
// them, so without this a shell that is not the dev shell had none.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { carryShipped, syncTarget } from './copy-content.js'
import { hostPackagesPool } from './pool-address.js'
import { shippedNow } from './shipped-files.js'

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const POOL = hostPackagesPool()
const layer = '{"name":"essentials"}\n', bee = 'export const bee = 1\n'
const leaf = 'the bytes of a leaf', still = 'the bytes of a still'

let root: string
let src: string
let dist: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'copy-content-shipped-'))
  src = join(root, 'src')
  dist = join(root, 'dist')
  for (const [name, text] of [['a.com/leaf/sets/maduro/colour.webp', leaf], ['a.com/drawn/stills/cut/punch.webp', still], ['a.com/code.ts', 'export {}']] as const) {
    mkdirSync(dirname(join(src, name)), { recursive: true })
    writeFileSync(join(src, name), text)
  }
  // A dist as a build leaves it: a layer and a bee at its root, and the pool. It holds no shipped file.
  mkdirSync(join(dist, POOL), { recursive: true })
  writeFileSync(join(dist, sha(layer)), layer)
  writeFileSync(join(dist, sha(bee)), bee)
  writeFileSync(join(dist, POOL, '00000000'), `${sha(layer)}\nessentials`)
})
afterEach(() => { rmSync(root, { recursive: true, force: true }) })

const read = () => shippedNow(src, { webp: 'image/webp' })
const order = [{ sig: sha(layer), label: 'essentials' }]
const sigNames = (dir: string): string[] => readdirSync(dir).filter(name => /^[0-9a-f]{64}$/.test(name)).sort()

describe('a ship carries the shipped files', () => {
  it('puts each under its signature in a target, mirrored or additive, beside the package', () => {
    for (const additive of [false, true]) {
      const target = join(root, additive ? 'host' : 'feed')
      const keep = new Set([sha(layer), sha(bee)])
      const carry = carryShipped(keep, read)
      syncTarget(target, additive, order, keep, [], dist)
      expect(carry(target)).toEqual({ copied: 2, held: 0, failed: [] })
      expect(readFileSync(join(target, sha(leaf)), 'utf8')).toBe(leaf)
      expect(readFileSync(join(target, sha(still)), 'utf8')).toBe(still)
      // The package is there as before, and nothing that is not a picture went with them.
      expect(sigNames(target)).toEqual([sha(layer), sha(bee), sha(leaf), sha(still), POOL].sort())
      expect(existsSync(join(target, sha('export {}')))).toBe(false)
    }
  })

  it('the next build\'s mirror leaves them where they are: their signatures are held back from its removal', () => {
    const target = join(root, 'feed')
    const first = new Set([sha(layer), sha(bee)])
    const carry = carryShipped(first, read)
    syncTarget(target, false, order, first, [], dist)
    carry(target)
    // The next build: the same package, a keep set made afresh from the packages alone.
    const second = new Set([sha(layer), sha(bee)])
    const again = carryShipped(second, read)
    expect(second.has(sha(leaf))).toBe(true)
    expect(second.has(sha(still))).toBe(true)
    expect(syncTarget(target, false, order, second, [], dist).removed).toBe(0)
    expect(again(target)).toEqual({ copied: 0, held: 2, failed: [] })
    // Without them held, the mirror takes for stale what no package names: this is what the step is for.
    expect(syncTarget(target, false, order, new Set([sha(layer), sha(bee)]), [], dist).removed).toBe(2)
    expect(existsSync(join(target, sha(leaf)))).toBe(false)
  })

  it('a picture drawn again is carried under its new signature; the mirror lets the old one go, a host keeps it', () => {
    const feed = join(root, 'feed'), host = join(root, 'host')
    for (const [target, additive] of [[feed, false], [host, true]] as const) {
      const keep = new Set([sha(layer), sha(bee)])
      const carry = carryShipped(keep, read)
      syncTarget(target, additive, order, keep, [], dist)
      carry(target)
    }
    writeFileSync(join(src, 'a.com/leaf/sets/maduro/colour.webp'), 'the leaf grown again')
    for (const [target, additive] of [[feed, false], [host, true]] as const) {
      const keep = new Set([sha(layer), sha(bee)])
      const carry = carryShipped(keep, read)
      syncTarget(target, additive, order, keep, [], dist)
      expect(carry(target)).toMatchObject({ copied: 1, held: 1 })
      expect(readFileSync(join(target, sha('the leaf grown again')), 'utf8')).toBe('the leaf grown again')
      expect(existsSync(join(target, sha(leaf)))).toBe(additive)
    }
  })

  it('cannot stop a ship: with the files unreadable it holds nothing, carries nothing, and does not throw', () => {
    const keep = new Set([sha(layer)])
    const carry = carryShipped(keep, () => { throw new Error('no kinds table') })
    expect([...keep]).toEqual([sha(layer)])
    expect(carry(join(root, 'feed'))).toBeNull()
    // Nothing to ship is nothing to do, and no folder is made for it.
    const none = carryShipped(new Set(), () => shippedNow(join(root, 'dist'), { webp: 'image/webp' }))
    expect(none(join(root, 'nowhere'))).toBeNull()
    expect(existsSync(join(root, 'nowhere'))).toBe(false)
  })
})
