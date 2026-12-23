// revolucionstyle.com/cigar/shared/cigar-shared.drone.spec.ts
//
// THE SHARED CIGAR CATALOG'S BEE (W2-23). At load it hands in the
// `cigars:record` contribution and registers itself. It gathers only when
// asked, once per ask; once it has gathered, a change of sources gathers
// again. Asked to preview an import, it answers with a dry run and writes
// nothing.

import { beforeAll, describe, expect, it } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { offeredListBytes, offeredRootKey, type OfferedReadIo } from '../../../pools/offered-pool.js'
import { poolContributions } from '../../../pools/pool-contributions.js'
import { SOURCES_CHANGED, type SourcesState } from '../../../pools/lights-contract.js'
import type { SharedCigarRow } from '../catalog-sources.js'
import { CIGAR_RECORD_MEANING, makeCigarRecord } from '../cigar-record.js'
import type {
  CigarSharedDrone,
  CigarsImportPreviewed,
  CigarsSharedGathered,
} from './cigar-shared.drone.js'

const registered = new Map<string, unknown>()
const writes: string[] = []
const store = new Proxy({}, { get: (_target, name) => () => { writes.push(String(name)); return null } })

let drone: CigarSharedDrone
let effects: typeof import('./cigar-shared.drone.js')

beforeAll(async () => {
  Object.defineProperty(window, 'ioc', {
    configurable: true,
    value: {
      get: (key: string) => (key === '@hypercomb.social/Store' ? store : registered.get(key)),
      register: (key: string, value: unknown) => { registered.set(key, value) },
      whenReady: () => undefined,
    },
  })
  effects = await import('./cigar-shared.drone.js')
  drone = registered.get('@revolucionstyle.com/CigarSharedDrone') as CigarSharedDrone
}, 60_000)

const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** One host per zone, each offering the rows it is given under one key. */
const world = () => {
  const served = new Map<string, Uint8Array>()
  const lists = new Map<string, string>()
  const asked: string[] = []
  const io: OfferedReadIo = {
    keysOf: async host => { asked.push(host); return lists.has(host) ? ['1'.repeat(64)] : [] },
    offerersOf: async () => [],
    indexOf: async host => (lists.has(host) ? { [offeredRootKey(CIGAR_RECORD_MEANING)]: lists.get(host)! } : null),
    atom: async (host, sig) => served.get(`${host}|${sig}`) ?? null,
    own: async () => null,
  }
  const offer = async (host: string, rows: readonly Uint8Array[]): Promise<void> => {
    const sigs: string[] = []
    for (const bytes of rows) { const sig = await sha(bytes); served.set(`${host}|${sig}`, bytes); sigs.push(sig) }
    const list = offeredListBytes(CIGAR_RECORD_MEANING, sigs)
    const listSig = await sha(list)
    served.set(`${host}|${listSig}`, list)
    lists.set(host, listSig)
  }
  return { io, asked, offer }
}

const state = (zones: readonly string[], query = ''): SourcesState => ({ zones, all: ['a.example', 'b.example'], query })
const tick = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

describe('the shared catalog bee', () => {
  it('registers itself and hands in the cigars:record contribution at load', () => {
    expect(drone).toBeDefined()
    expect(poolContributions().map(contribution => contribution.meaning)).toContain(CIGAR_RECORD_MEANING)
  })

  it('gathers only when asked, once per ask, and again when the sources change after that', async () => {
    const hosts = world()
    const padron = await makeCigarRecord({ brand: 'Padrón' })
    const oliva = await makeCigarRecord({ brand: 'Oliva' })
    if (!padron.ok || !oliva.ok) throw new Error('records')
    await hosts.offer('a.example', [padron.bytes])
    await hosts.offer('b.example', [oliva.bytes])
    const heard: string[][] = []
    drone.using = { read: { offered: hosts.io, catalog: () => ({ hearShared: async (rows: readonly SharedCigarRow[]) => { heard.push(rows.map(row => row.sig)); return rows.length } }) } }
    const gathered: CigarsSharedGathered[] = []
    const off = EffectBus.on<CigarsSharedGathered>(effects.CIGARS_SHARED_GATHERED, found => { if (found) gathered.push(found) })

    // A change of sources before anyone asked asks no host.
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example']))
    await tick(); await drone.settled()
    expect(hosts.asked).toEqual([])
    expect(heard).toEqual([])

    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 1 })
    await tick(); await drone.settled()
    expect(heard).toEqual([[padron.sig]])
    expect(gathered.at(-1)).toMatchObject({ at: 1, zones: ['a.example'], rows: 1, cigars: 1 })

    // The same ask, heard again (a replay), is not answered again.
    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 1 })
    await tick(); await drone.settled()
    expect(heard).toHaveLength(1)

    // Once gathered, a source switched on gathers again; switched off, its rows leave.
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example', 'b.example']))
    await tick(); await drone.settled()
    expect(heard.at(-1)?.sort()).toEqual([padron.sig, oliva.sig].sort())
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['b.example']))
    await tick(); await drone.settled()
    expect(heard.at(-1)).toEqual([oliva.sig])
    off()
  })

  it('answers every ask with its own at, even when asks overlap or a change of sources comes between', async () => {
    const hosts = world()
    const padron = await makeCigarRecord({ brand: 'Padrón' })
    if (!padron.ok) throw new Error('record')
    await hosts.offer('a.example', [padron.bytes])
    let reads = 0
    drone.using = { read: { offered: hosts.io, catalog: () => ({ hearShared: async (rows: readonly SharedCigarRow[]) => { reads++; return rows.length } }) } }
    const gathered: CigarsSharedGathered[] = []
    const off = EffectBus.on<CigarsSharedGathered>(effects.CIGARS_SHARED_GATHERED, found => { if (found) gathered.push(found) })
    await drone.settled()
    gathered.length = 0

    // Two pickers opening together: both asked before either is answered.
    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 10 })
    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 11 })
    await tick(); await drone.settled()
    expect(gathered.map(found => found.at)).toEqual(expect.arrayContaining([10, 11]))

    // An ask, then a change of sources while it is being gathered.
    gathered.length = 0
    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 12 })
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example']))
    await tick(); await drone.settled()
    const twelve = gathered.filter(found => found.at === 12)
    // The ask is answered once, by the pass that started after it; the change is gathered after that.
    expect(twelve).toHaveLength(1)
    expect(gathered.at(-1)).toMatchObject({ zones: ['a.example'], rows: 1, cigars: 1 })
    // Every answer came after a read of the catalog.
    expect(reads).toBeGreaterThan(0)
    off()
  })

  it('asks no host when a change of sources leaves the domains on and the nodes off as they were', async () => {
    const hosts = world()
    const padron = await makeCigarRecord({ brand: 'Padrón' })
    if (!padron.ok) throw new Error('record')
    await hosts.offer('a.example', [padron.bytes])
    drone.using = { read: { offered: hosts.io, catalog: () => ({ hearShared: async (rows: readonly SharedCigarRow[]) => rows.length }) } }
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example']))
    EffectBus.emit(effects.CIGARS_SHARED_WANTED, { at: 20 })
    await tick(); await drone.settled()
    const asked = hosts.asked.length
    expect(asked).toBeGreaterThan(0)

    // The search field typed into: only the words change.
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example'], 'pad'))
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, state(['a.example'], 'padron'))
    await tick(); await drone.settled()
    expect(hosts.asked).toHaveLength(asked)

    // A guest switched off on the node shelf changes what is heard: it gathers again.
    const guest = { kind: 'participant' as const, id: '9'.repeat(64), host: 'a.example' }
    EffectBus.emit<SourcesState>(SOURCES_CHANGED, { ...state(['a.example']), nodes: [{ kind: 'domain', id: 'a.example' }], allNodes: [{ kind: 'domain', id: 'a.example' }, guest] })
    await tick(); await drone.settled()
    expect(hosts.asked.length).toBeGreaterThan(asked)
  })

  it('previews an import as a dry run, and writes nothing', async () => {
    const padron = await makeCigarRecord({ brand: 'Padrón', vitola: 'Robusto' })
    if (!padron.ok) throw new Error('record')
    drone.using = { known: () => [padron.sig] }
    writes.length = 0
    const answered = new Promise<CigarsImportPreviewed>(resolve => {
      const off = EffectBus.on<CigarsImportPreviewed>(effects.CIGARS_IMPORT_PREVIEWED, previewed => {
        if (previewed?.at === 7) { off(); resolve(previewed) }
      })
    })
    EffectBus.emit(effects.CIGARS_IMPORT_PREVIEW, { at: 7, text: 'brand,vitola,stock\nPadrón,Robusto,4\nOliva,Toro,9\n' })
    const previewed = await answered
    expect(previewed.report.mode).toBe('dry-run')
    expect(previewed.report.written).toBe(0)
    expect(previewed.report.already.map(cigar => cigar.sig)).toEqual([padron.sig])
    expect(previewed.report.wouldImport.map(cigar => cigar.written)).toEqual([{ brand: 'Oliva', vitola: 'Toro' }])
    expect(previewed.report.ignored).toEqual(['stock'])
    expect(previewed.lines.at(-1)).toBe('journal.cigar.import.dryRun')
    expect(writes).toEqual([])
  })
})
