// revolucionstyle.com/cigar/shared/shared-read.spec.ts
//
// THE SHARED CATALOG, GATHERED (W2-23). The table `cigars:record` is read from
// exactly the domains that are on, through the offered-pool reader, one row
// per signature with every host that offered it; the catalog then reads each
// row strictly and labels it shared. A source switched off is never asked,
// and its rows leave the catalog at the next gathering. Nothing is written.

import { beforeAll, describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { offeredListBytes, offeredRootKey, type OfferedReadIo } from '../../../pools/offered-pool.js'
import type { SourcesState } from '../../../pools/lights-contract.js'
import type { PoolNode } from '../../../pools/pool-node.js'
import { CIGAR_RECORD_MEANING, makeCigarRecord } from '../cigar-record.js'
import type { CigarCatalogService } from '../cigar-catalog.service.js'
import { gatherSharedCatalog, readSharedCigars, sharedOffKeys, sharedSourcesKey, sharedZones } from './shared-read.js'

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const key = (c: string): string => c.repeat(64)

/** Followed hosts: per host its ledger keys, per key its signed roots, the bytes it serves. */
const hosts = () => {
  const keys = new Map<string, string[]>()
  const guests = new Map<string, string[]>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const asked: string[] = []
  const io: OfferedReadIo = {
    keysOf: async host => { asked.push(host); return keys.get(host) ?? [] },
    offerersOf: async host => guests.get(host) ?? [],
    indexOf: async (host, pubkey) => roots.get(`${host}|${pubkey}`) ?? null,
    atom: async (host, sig) => atoms.get(`${host}|${sig}`) ?? null,
    own: async () => null,
  }
  const serve = async (host: string, bytes: Uint8Array): Promise<string> => {
    const sig = await sha(bytes)
    atoms.set(`${host}|${sig}`, bytes)
    return sig
  }
  /** A key offers these rows of the table on a host: a ledger key, or a guest only the host's listing names. */
  const offer = async (host: string, pubkey: string, rows: readonly Uint8Array[], as: { guest?: true } = {}): Promise<void> => {
    const sigs: string[] = []
    for (const bytes of rows) sigs.push(await serve(host, bytes))
    const named = as.guest ? guests : keys
    named.set(host, [...new Set([...(named.get(host) ?? []), pubkey])])
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(CIGAR_RECORD_MEANING)]: await serve(host, offeredListBytes(CIGAR_RECORD_MEANING, sigs)) })
  }
  return { io, asked, offer }
}

const record = async (words: { brand: string; vitola?: string }) => {
  const made = await makeCigarRecord(words)
  if (!made.ok) throw new Error('record')
  return made
}

const state = (zones: readonly string[], all: readonly string[] = zones): SourcesState => ({ zones, all, query: '' })

let Catalog: typeof CigarCatalogService

beforeAll(async () => {
  Object.defineProperty(window, 'ioc', {
    configurable: true,
    value: { get: () => undefined, register: () => undefined, whenReady: () => undefined },
  })
  Catalog = (await import('../cigar-catalog.service.js')).CigarCatalogService
}, 60_000)

describe('reading the table', () => {
  it('is the union across the domains asked, one row per signature, with every host that offered it', async () => {
    const world = hosts()
    const padron = await record({ brand: 'Padrón', vitola: 'Torpedo' })
    const oliva = await record({ brand: 'Oliva', vitola: 'Toro' })
    await world.offer('a.example', key('1'), [padron.bytes])
    await world.offer('b.example', key('2'), [padron.bytes, oliva.bytes])
    const rows = await readSharedCigars(['a.example', 'b.example'], { offered: world.io })
    const bySig = new Map(rows.map(row => [row.sig, row]))
    expect([...bySig.keys()].sort()).toEqual([padron.sig, oliva.sig].sort())
    expect(bySig.get(padron.sig)?.hosts).toEqual(['a.example', 'b.example'])
    expect(bySig.get(oliva.sig)?.hosts).toEqual(['b.example'])
    expect(bySig.get(padron.sig)?.bytes).toEqual(padron.bytes)
  })

  it('takes the domains a shelf says are on, once each, in its order', () => {
    expect(sharedZones(state(['B.example', 'a.example', 'b.example'], ['a.example', 'b.example', 'c.example']))).toEqual(['b.example', 'a.example'])
    expect(sharedZones(undefined)).toEqual([])
  })
})

describe('gathering into the catalog', () => {
  it('hears the rows as shared cigars, refuses a row that is not a record, and asks no source that is off', async () => {
    const world = hosts()
    const padron = await record({ brand: 'Padrón', vitola: 'Torpedo' })
    const salted = encoder.encode('{"cigars:record":1,"brand":"padron","salt":"00"}')
    await world.offer('a.example', key('1'), [padron.bytes, salted])
    const oliva = await record({ brand: 'Oliva' })
    await world.offer('off.example', key('2'), [oliva.bytes])

    const catalog = new Catalog()
    const found = await gatherSharedCatalog(state(['a.example'], ['a.example', 'off.example']), { offered: world.io, catalog: () => catalog })
    expect(found).toEqual({ zones: ['a.example'], rows: 2, cigars: 1 })
    expect(world.asked).toEqual(['a.example'])
    const cigars = catalog.cigars()
    expect(cigars.map(cigar => [cigar.sig, cigar.sources, cigar.hosts])).toEqual([[padron.sig, ['shared'], ['a.example']]])
  })

  it('replaces the last gathering, so a source switched off takes its rows with it', async () => {
    const world = hosts()
    const padron = await record({ brand: 'Padrón' })
    const oliva = await record({ brand: 'Oliva' })
    await world.offer('a.example', key('1'), [padron.bytes])
    await world.offer('b.example', key('2'), [oliva.bytes])
    const catalog = new Catalog()
    const io = { offered: world.io, catalog: () => catalog }
    await gatherSharedCatalog(state(['a.example', 'b.example']), io)
    expect(catalog.cigars().map(cigar => cigar.sig).sort()).toEqual([padron.sig, oliva.sig].sort())
    await gatherSharedCatalog(state(['a.example'], ['a.example', 'b.example']), io)
    expect(catalog.cigars().map(cigar => cigar.sig)).toEqual([padron.sig])
    const none = await gatherSharedCatalog(state([], ['a.example', 'b.example']), io)
    expect(none).toEqual({ zones: [], rows: 0, cigars: 0 })
    expect(catalog.cigars()).toEqual([])
  })

  it('reads the kept sources when no shelf has spoken, and says when no catalog was there to hear', async () => {
    const world = hosts()
    const padron = await record({ brand: 'Padrón' })
    await world.offer('a.example', key('1'), [padron.bytes])
    const found = await gatherSharedCatalog(undefined, {
      offered: world.io,
      sources: async () => state(['a.example'], ['a.example', 'b.example']),
      catalog: () => undefined,
    })
    expect(found).toEqual({ zones: ['a.example'], rows: 1, cigars: 0, unheard: true })
  })
})

describe("the node shelf's second gate", () => {
  const guest = key('9')
  const node = (kind: 'domain' | 'participant', id: string, host?: string): PoolNode => ({ kind, id, ...(host ? { host } : {}) })
  /** a.example is on, and hosts a guest the shelf shows: on, or switched off. */
  const shelf = (guestOn: boolean, query = ''): SourcesState => ({
    zones: ['a.example'],
    all: ['a.example'],
    query,
    nodes: [node('domain', 'a.example'), ...(guestOn ? [node('participant', guest, 'a.example')] : [])],
    allNodes: [node('domain', 'a.example'), node('participant', guest, 'a.example')],
  })

  it('says which nodes are off, by their key, and keys a state by what a gathering reads', () => {
    expect([...sharedOffKeys(shelf(true))]).toEqual([])
    expect([...sharedOffKeys(shelf(false))]).toEqual([`participant:${guest}`])
    expect([...sharedOffKeys(state(['a.example'], ['a.example', 'b.example']))]).toEqual(['domain:b.example'])
    expect(sharedSourcesKey(shelf(true, 'padron'))).toBe(sharedSourcesKey(shelf(true)))
    expect(sharedSourcesKey(shelf(false))).not.toBe(sharedSourcesKey(shelf(true)))
  })

  it('drops the rows of a guest switched off at the next gathering, and keeps a row a node that is on also offers', async () => {
    const world = hosts()
    const padron = await record({ brand: 'Padrón' })
    const junk = await record({ brand: 'Junk Brand' })
    await world.offer('a.example', key('1'), [padron.bytes])
    await world.offer('a.example', guest, [junk.bytes], { guest: true })
    await world.offer('b.example', guest, [padron.bytes], { guest: true })

    const read = await readSharedCigars(['a.example'], { offered: world.io })
    expect(read.find(row => row.sig === junk.sig)?.offers).toEqual([{ host: 'a.example', pubkey: guest, guest: true }])

    const catalog = new Catalog()
    const io = { offered: world.io, catalog: () => catalog }
    expect(await gatherSharedCatalog(shelf(true), io)).toEqual({ zones: ['a.example'], rows: 2, cigars: 2 })
    expect(catalog.cigars().map(cigar => cigar.sig).sort()).toEqual([padron.sig, junk.sig].sort())

    expect(await gatherSharedCatalog(shelf(false), io)).toEqual({ zones: ['a.example'], rows: 1, cigars: 1 })
    expect(catalog.cigars().map(cigar => [cigar.sig, cigar.hosts])).toEqual([[padron.sig, ['a.example']]])

    // On two domains, a row offered by an off guest on one and a domain on the other keeps only the domain.
    const both: SourcesState = { ...shelf(false), zones: ['a.example', 'b.example'], all: ['a.example', 'b.example'], nodes: [node('domain', 'a.example'), node('domain', 'b.example')], allNodes: [node('domain', 'a.example'), node('domain', 'b.example'), node('participant', guest, 'a.example')] }
    await world.offer('b.example', key('2'), [junk.bytes])
    await gatherSharedCatalog(both, io)
    expect(catalog.cigars().map(cigar => [cigar.sig, cigar.hosts]).sort()).toEqual([[padron.sig, ['a.example']], [junk.sig, ['b.example']]].sort())
  })
})
