// games/solomon/hive/content-pools.spec.ts
//
// What a climb may be composed from: the built-in supplier, a pack and fake
// hosts, admitted in order. No network, no store and no IoC: the hosts, the
// room reader, the route check and the store are handed in.

import { afterEach, describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { offeredListBytes, offeredRootKey, type OfferedReadIo } from '../../../pools/offered-pool.js'
import { BUILT_IN_SUPPLIER } from '../parts/built-in-supplier.js'
import { BUILT_IN_FOES } from '../parts/built-ins.js'
import { writeFoeMember, writeItemMember, writeTuneMember, writeWorldMember, type TowerWorldMember } from '../parts/content-members.js'
import { FOE_MEANING, ITEM_MEANING, TOWER_ROOM_MEANING, TOWER_WORLD_MEANING, TUNE_MEANING } from '../parts/content-words.js'
import { SolomonsKingdomPartsRegistry, type PartSupplier } from '../parts/parts-registry.js'
import type { PartsSwitch } from '../parts/parts-switch.js'
import type { LevelDef } from '../rooms/room-format.js'
import { drawTowerRun } from '../rooms/tower-draw.js'
import type { TowerAdmitted, TowerRoom, TowerRoomReading } from '../rooms/tower-format.js'
import { SolomonsKingdomContent, type SolomonsKingdomContentOptions, type SolomonsKingdomContentState } from './content-pools.js'

const enc = new TextEncoder()
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const sigOf = (text: string): Promise<string> => sign(enc.encode(text))
const NEVER = new Promise<never>(() => undefined)

const world = (id: string, storey: 1 | 2 | 3 | 4 | 5): string => {
  const member: TowerWorldMember = {
    id, name: `World ${id}`, storey, look: 'cellar', danger: 'roots', candle: 9000, tune: null,
    set: {
      id: `${id}-set`, name: 'A set',
      pieces: [{ id: `${id}-one`, name: 'One', look: 'masons-thimble' }, { id: `${id}-two`, name: 'Two', look: 'plumb-bob' }, { id: `${id}-three`, name: 'Three', look: 'hazel-fork' }],
      unlock: { kind: 'offer', id: 'offer-chime' },
    },
  }
  return writeWorldMember(member)
}
/** Each foe wears a look its painter draws: the bramble imp for a walker, the murk for a drifter. */
const FOE_LOOK = { goblin: 'bramble-imp', ghost: 'murk' } as const
const foe = (id: string, behaviour: 'goblin' | 'ghost' = 'ghost'): string =>
  writeFoeMember({ id, name: 'A foe', note: 'It moves.', behaviour, look: FOE_LOOK[behaviour], speed: 1, wake: 0 })
const item = (id: string): string =>
  writeItemMember({ id, name: 'An item', note: 'It helps.', look: 'ember-shot', offer: { effect: 'embers', amount: 2, price: 3, unlockedBy: null } })
const tune = (id: string, score: string): string => writeTuneMember({ id, name: 'A tune', for: 'cellar', text: score })
/** A room as the fake reader below takes it: an id, a world, and the foe and item it names. */
const room = (id: string, worldId: string, foeId = 'goblin', itemId = 'key'): string =>
  `${TOWER_ROOM_MEANING} 1\nid ${id}\nworld ${worldId}\nfoe ${foeId}\nitem ${itemId}\nend\n`

/** Reads the rooms above; refuses a foe or item the admitted set has not got, as the real reader does. */
const readRoom = (text: string, admitted: TowerAdmitted): TowerRoomReading => {
  const field = (word: string): string => text.split('\n').find(line => line.startsWith(`${word} `))?.slice(word.length + 1) ?? ''
  if (!text.startsWith(`${TOWER_ROOM_MEANING} 1\n`)) return { ok: false, code: 'wrong-key', line: 1 }
  if (!admitted.foe(field('foe'))) return { ok: false, code: 'unknown-foe', line: 4 }
  if (!admitted.item(field('item'))) return { ok: false, code: 'unknown-item', line: 5 }
  const level = { name: field('id') } as unknown as LevelDef
  const towerRoom: TowerRoom = { id: field('id'), name: field('id'), world: field('world'), role: 'pool', tier: 'a', rank: 1, candle: 9000, level, route: [] }
  return { ok: true, room: towerRoom }
}

const pack = (name: string, rows: readonly string[]): PartSupplier =>
  ({ name, label: name, path: `games/solomon/packs/${name}`, standing: 'pack', load: async () => rows })

class OffSwitch extends EventTarget implements PartsSwitch {
  readonly #off = new Map<string, Set<string>>()
  off(meaning: string): ReadonlySet<string> { return this.#off.get(meaning) ?? new Set() }
  switchOff(meaning: string, sig: string): void {
    this.#off.set(meaning, new Set([...this.off(meaning), sig]))
    this.dispatchEvent(new CustomEvent('change'))
  }
}

/** Fake hosts: one publisher key each, its roots, the atoms it serves, and how long each host takes. */
const hostsWorld = () => {
  const keys = new Map<string, string>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const delays = new Map<string, number>()
  const later = <T>(host: string, value: T): Promise<T> => new Promise(resolve => setTimeout(() => resolve(value), delays.get(host) ?? 0))
  const io: OfferedReadIo = {
    keysOf: host => later(host, keys.has(host) ? [keys.get(host) as string] : []),
    indexOf: (host, pubkey) => later(host, roots.get(`${host}|${pubkey}`) ?? null),
    atom: (host, sig) => later(host, atoms.get(`${host}|${sig}`) ?? null),
    own: async () => null,
  }
  const offer = async (host: string, meaning: string, texts: readonly string[]): Promise<string[]> => {
    if (!keys.has(host)) keys.set(host, '0123456789abcdef'[keys.size].repeat(64))
    const pubkey = keys.get(host) as string
    const sigs: string[] = []
    for (const text of texts) {
      const sig = await sigOf(text)
      atoms.set(`${host}|${sig}`, enc.encode(text))
      sigs.push(sig)
    }
    const list = offeredListBytes(meaning, sigs)
    const listSig = await sign(list)
    atoms.set(`${host}|${listSig}`, list)
    roots.set(`${host}|${pubkey}`, { ...(roots.get(`${host}|${pubkey}`) ?? {}), [offeredRootKey(meaning)]: listSig })
    return sigs
  }
  return { io, offer, delays }
}

const PACK_ROWS = [world('mossy', 1), item('offer-embers'), room('pool-one', 'mossy'), room('pool-two', 'mossy', 'ghost', 'jar')]

/** Every content a test made: its `full` gather lands after the test reads
 *  `first`, and must land before the test's window is torn down (afterEach). */
const made: SolomonsKingdomContent[] = []

const contentOf = (
  suppliers: readonly PartSupplier[],
  options: SolomonsKingdomContentOptions = {},
  parts?: PartsSwitch,
): { content: SolomonsKingdomContent; registry: SolomonsKingdomPartsRegistry; proved: string[] } => {
  const registry = new SolomonsKingdomPartsRegistry()
  for (const supplier of suppliers) registry.add(supplier)
  const proved: string[] = []
  const content = new SolomonsKingdomContent(registry, parts, {
    zones: async () => [],
    readRoom,
    prove: towerRoom => { proved.push(towerRoom.id); return !towerRoom.id.startsWith('lost') },
    tuneReads: text => !text.includes('sour'),
    ...options,
  })
  made.push(content)
  return { content, registry, proved }
}

const ids = (state: SolomonsKingdomContentState, meaning: string): string[] =>
  state.rows.filter(row => row.meaning === meaning && row.on).map(row => `${row.id} ${row.standing}`).sort()
const refusals = (state: SolomonsKingdomContentState): string[] =>
  state.refused.map(refusal => `${refusal.meaning} ${refusal.standing} ${refusal.code}`).sort()

afterEach(async () => {
  // A test that reads only `first` leaves `full` on its way, and its landing
  // dispatches a change: let it land while this test's window still stands.
  // One whose hosts never answer never lands, so never dispatches: 2 s each.
  const landedOrSilent = (full: Promise<unknown>): Promise<unknown> =>
    Promise.race([full.catch(() => undefined), new Promise(resolve => setTimeout(resolve, 2_000))])
  await Promise.all(made.splice(0).map(content => landedOrSilent(content.gather().full)))
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
})

describe('admitting the Tower content', () => {
  it('admits the twelve built-in tunes with the real tune reader', async () => {
    const { content } = contentOf([BUILT_IN_SUPPLIER], { tuneReads: undefined })
    const first = await content.gather().first
    expect(first.tunes).toHaveLength(12)
    expect(first.tunes.map(one => one.tune.id)).toContain('wound-tight')
    expect(refusals(first)).toEqual([])
  })

  it('admits the built-in and pack members from this hive first, then what the hosts offer', async () => {
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', TOWER_WORLD_MEANING, [world('far-halls', 2)])
    await hosts.offer('alpha.example', TOWER_ROOM_MEANING, [room('far-room', 'far-halls', 'ghost', 'bell')])
    const { content } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { zones: async () => ['alpha.example'], io: hosts.io })
    let changed = 0
    const named: unknown[] = []
    content.addEventListener('change', event => { changed++; named.push((event as CustomEvent).detail) })
    const run = content.gather()

    const first = await run.first
    expect(first.network).toBe('none')
    expect(ids(first, FOE_MEANING)).toEqual(BUILT_IN_FOES.map(one => `${one.id} built-in`).sort())
    expect(ids(first, TOWER_WORLD_MEANING)).toEqual(['mossy pack'])
    expect(ids(first, TOWER_ROOM_MEANING)).toEqual(['pool-one pack', 'pool-two pack'])
    expect(ids(first, ITEM_MEANING)).toContain('offer-embers pack')
    expect(first.admitted.worlds.map(one => one.world.id)).toEqual(['mossy'])

    const full = await run.full
    expect(full.network).toBe('done')
    expect(ids(full, TOWER_WORLD_MEANING)).toEqual(['far-halls offered', 'mossy pack'])
    expect(ids(full, TOWER_ROOM_MEANING)).toEqual(['far-room offered', 'pool-one pack', 'pool-two pack'])
    expect(full.rows.find(row => row.id === 'far-room')?.hosts).toEqual(['alpha.example'])
    expect(full.rows.find(row => row.id === 'pool-one')?.supplier).toBe('mossy')
    expect(full.refused).toEqual([])
    expect(changed).toBe(1)
    expect(named).toEqual([{ meanings: [FOE_MEANING, ITEM_MEANING, TUNE_MEANING, TOWER_WORLD_MEANING, TOWER_ROOM_MEANING] }])
    expect(content.state).toBe(full)
    expect((await content.start().full).rooms.map(one => one.room.id).sort()).toEqual(['far-room', 'pool-one', 'pool-two'])
  })

  it('reads a room only against the foes and items admitted before it', async () => {
    const rows = [room('fine', 'mossy'), room('strange-foe', 'mossy', 'comet-imp'), room('strange-item', 'mossy', 'goblin', 'lamp-oil')]
    const { content } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', rows)])
    const first = await content.gather().first
    expect(ids(first, TOWER_ROOM_MEANING)).toEqual(['fine pack'])
    expect(refusals(first)).toEqual([`${TOWER_ROOM_MEANING} pack unknown-foe`, `${TOWER_ROOM_MEANING} pack unknown-item`])
  })

  it('replays the route of an offered room only, once, and refuses one that fails', async () => {
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', TOWER_ROOM_MEANING, [room('lost-room', 'mossy'), room('found-room', 'mossy')])
    const { content, registry, proved } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { zones: async () => ['alpha.example'], io: hosts.io })
    const full = await content.gather().full
    expect(ids(full, TOWER_ROOM_MEANING)).toEqual(['found-room offered', 'pool-one pack', 'pool-two pack'])
    expect(refusals(full)).toEqual([`${TOWER_ROOM_MEANING} offered unproven`])
    expect(proved.sort()).toEqual(['found-room', 'lost-room'])

    registry.add(pack('more', [foe('moth-imp')]))
    await content.gather().full
    expect(proved.sort()).toEqual(['found-room', 'lost-room'])
  })

  it('refuses a tune whose score does not read, and a text of no Tower meaning', async () => {
    const { content } = contentOf([pack('songs', [tune('sweet', 'la la'), tune('sour', 'sour la'), 'solomon:levels 1\nend\n'])])
    const first = await content.gather().first
    expect(first.tunes.map(one => one.tune.id)).toEqual(['sweet'])
    expect(refusals(first)).toEqual(['solomon:levels pack wrong-key', `${TUNE_MEANING} pack bad-text`].sort())
  })
})

describe('the engine kind words stay the game’s own', () => {
  it('refuses an offered goblin, a pack goblin and an offered key, even with the built-in goblin switched off', async () => {
    const goblin = writeFoeMember(BUILT_IN_FOES.find(one => one.id === 'goblin')!)
    const parts = new OffSwitch()
    parts.switchOff(FOE_MEANING, await sigOf(goblin))
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', FOE_MEANING, [foe('goblin', 'ghost')])
    await hosts.offer('alpha.example', ITEM_MEANING, [item('key')])
    const { content } = contentOf(
      [BUILT_IN_SUPPLIER, pack('mossy', [...PACK_ROWS, foe('goblin', 'goblin').replace('note It moves.', 'note Another.')])],
      { zones: async () => ['alpha.example'], io: hosts.io },
      parts,
    )
    const full = await content.gather().full
    expect(full.foes.map(one => one.foe.id)).not.toContain('goblin')
    expect(full.rows.find(row => row.id === 'goblin')).toMatchObject({ standing: 'built-in', on: false })
    expect(refusals(full)).toEqual([
      `${FOE_MEANING} offered id-taken`,
      `${FOE_MEANING} pack id-taken`,
      `${ITEM_MEANING} offered id-taken`,
      // A room naming the goblin is not drawn while it is off; nothing stands in for it.
      `${TOWER_ROOM_MEANING} pack unknown-foe`,
    ].sort())
    expect(full.admitted.items.find(one => one.item.id === 'key')?.sig).toBe(await sigOf(writeItemMember({ id: 'key', name: 'Key', note: 'Opens the door of the room it is found in.', look: 'key' })))
  })
})

describe('the engine kind words no built-in row claims', () => {
  it('refuses an offered prowler, flitter and guard, though no built-in foe wears those ids', async () => {
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', FOE_MEANING, [foe('prowler'), foe('flitter'), foe('guard', 'goblin')])
    const { content } = contentOf([BUILT_IN_SUPPLIER], { zones: async () => ['alpha.example'], io: hosts.io })
    const full = await content.gather().full
    for (const id of ['prowler', 'flitter', 'guard']) {
      expect(BUILT_IN_FOES.map(one => one.id)).not.toContain(id)
      expect(full.foes.map(one => one.foe.id)).not.toContain(id)
    }
    expect(refusals(full)).toEqual(Array(3).fill(`${FOE_MEANING} offered id-taken`))
  })

  it('refuses an offered goblin and half drop in a hive with no built-in supplier at all', async () => {
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', FOE_MEANING, [foe('goblin')])
    await hosts.offer('alpha.example', ITEM_MEANING, [item('hourglassHalf')])
    const { content } = contentOf([], { zones: async () => ['alpha.example'], io: hosts.io })
    const full = await content.gather().full
    expect([full.foes, full.admitted.items]).toEqual([[], []])
    expect(full.rows).toEqual([])
    expect(refusals(full)).toEqual([`${FOE_MEANING} offered id-taken`, `${ITEM_MEANING} offered id-taken`])
  })
})

describe('the same pack text under two packs', () => {
  it('is shown under the same pack whatever order the packs were added in', async () => {
    const shared = item('offer-embers')
    const supplierOf = async (order: readonly string[]) => {
      const { content } = contentOf([BUILT_IN_SUPPLIER, ...order.map(name => pack(name, [shared]))])
      return (await content.gather().first).rows.find(row => row.id === 'offer-embers')?.supplier
    }
    expect(await supplierOf(['zeta', 'alpha'])).toBe('alpha')
    expect(await supplierOf(['alpha', 'zeta'])).toBe('alpha')
  })
})

describe('a switched-off part keeps its place', () => {
  it('refuses an offered foe wearing the id of a pack foe that is switched off, and the pack room naming it is not drawn', async () => {
    const mothImp = foe('moth-imp', 'goblin')
    const parts = new OffSwitch()
    parts.switchOff(FOE_MEANING, await sigOf(mothImp))
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', FOE_MEANING, [writeFoeMember({ id: 'moth-imp', name: 'A diver', note: 'It dives.', behaviour: 'neul', look: 'dusk-owlet', speed: 1.6, wake: 0 })])
    const { content } = contentOf(
      [BUILT_IN_SUPPLIER, pack('mossy', [...PACK_ROWS, mothImp, room('moth-room', 'mossy', 'moth-imp')])],
      { zones: async () => ['alpha.example'], io: hosts.io },
      parts,
    )
    const full = await content.gather().full
    expect(full.foes.map(one => one.foe.id)).not.toContain('moth-imp')
    expect(full.rows.filter(row => row.id === 'moth-imp').map(row => [row.standing, row.on])).toEqual([['pack', false]])
    expect(refusals(full)).toEqual([`${FOE_MEANING} offered id-taken`, `${TOWER_ROOM_MEANING} pack unknown-foe`].sort())
    expect(ids(full, TOWER_ROOM_MEANING)).not.toContain('moth-room pack')
  })
})

describe('the same climb whatever came first', () => {
  it('reads an offered room with the real reader and proves it with the real route check', async () => {
    // A flat floor: Wren walks right over the key to the door. The same room
    // with a route that stops short, or with no route, is refused unproven.
    const floor = (id: string, route: readonly string[]): string => [
      `${TOWER_ROOM_MEANING} 1`, `id ${id}`, 'name A Flat Floor', 'world cellar', 'role opener', 'candle 8000', 'look cellar', 'danger none',
      'map', '################', ...Array.from({ length: 9 }, () => '#..............#'), '#P..K....D.....#', '################',
      'route', ...route, 'end', '',
    ].join('\n')
    const hosts = hostsWorld()
    await hosts.offer('alpha.example', TOWER_ROOM_MEANING, [floor('walked', ['4 0', '200 2']), floor('stops-short', ['4 0', '8 2']), floor('unwalked', [])])
    const { content, proved } = contentOf([BUILT_IN_SUPPLIER], { zones: async () => ['alpha.example'], io: hosts.io, readRoom: undefined, prove: undefined })
    const full = await content.gather().full
    expect(proved).toEqual([])
    expect(ids(full, TOWER_ROOM_MEANING)).toEqual(['walked offered'])
    expect(refusals(full)).toEqual([`${TOWER_ROOM_MEANING} offered unproven`, `${TOWER_ROOM_MEANING} offered unproven`])
  })

  it('considers the same offered rooms of a world on every gather, whatever was remembered before', async () => {
    const hosts = hostsWorld()
    const texts = Array.from({ length: 34 }, (_, at) => room(`far-${at}`, 'mossy'))
    const sigs = await hosts.offer('alpha.example', TOWER_ROOM_MEANING, texts)
    const { content, registry } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { zones: async () => ['alpha.example'], io: hosts.io })
    const before = await content.gather().full
    registry.add(pack('more', [foe('moth-imp')]))
    const after = await content.gather().full
    const highest = [...sigs].sort().slice(32)
    for (const state of [before, after]) {
      expect(state.refused.filter(one => one.code === 'unproven').map(one => one.sig).sort()).toEqual(highest)
      expect(state.admitted.rooms).toHaveLength(32 + 2)
    }
    expect(after.admitted.rooms).toEqual(before.admitted.rooms)
  })

  it('admits the same set, and draws the same plan, whatever order suppliers and hosts answer in', async () => {
    const setUp = async (reverse: boolean) => {
      const hosts = hostsWorld()
      const order = reverse ? ['beta.example', 'alpha.example'] : ['alpha.example', 'beta.example']
      await hosts.offer('alpha.example', TOWER_ROOM_MEANING, [room('a-room', 'mossy'), room('shared', 'mossy')])
      await hosts.offer('beta.example', TOWER_ROOM_MEANING, [room('shared', 'mossy'), room('b-room', 'mossy', 'ghost')])
      await hosts.offer('beta.example', TOWER_WORLD_MEANING, [world('beta-halls', 3)])
      hosts.delays.set(order[0], 20)
      const rows = reverse ? [...PACK_ROWS].reverse() : PACK_ROWS
      const suppliers = [BUILT_IN_SUPPLIER, pack('mossy', rows), pack('more', [foe('moth-imp')])]
      const { content } = contentOf(reverse ? [...suppliers].reverse() : suppliers, { zones: async () => order, io: hosts.io })
      return content.gather().full
    }
    const one = await setUp(false)
    const two = await setUp(true)
    expect(two).toEqual(one)
    for (const seed of [1, 7, 2024]) expect(drawTowerRun(seed, two.admitted)).toEqual(drawTowerRun(seed, one.admitted))
  })
})

describe('changes, offline, holding', () => {
  it('gathers again after a pack is taken away, without its members', async () => {
    const { content, registry } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)])
    const before = await content.gather().first
    expect(before.admitted.worlds).toHaveLength(1)
    let changed = 0
    content.addEventListener('change', () => { changed++ })
    registry.remove('mossy')
    expect(changed).toBe(1)
    const after = await content.gather().first
    expect([after.admitted.worlds, after.admitted.rooms]).toEqual([[], []])
    expect(after.admitted.items.map(one => one.item.id)).not.toContain('offer-embers')
    content.dispose()
    registry.add(pack('mossy', PACK_ROWS))
    expect(changed).toBe(1)
  })

  it('answers `first` from what this hive holds while the hosts never answer, and a climb draws from it', async () => {
    const silent: OfferedReadIo = { keysOf: () => NEVER, indexOf: () => NEVER, atom: () => NEVER, own: () => NEVER }
    const { content } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { zones: async () => ['alpha.example'], io: silent })
    const run = content.start()
    const first = await run.first
    expect(first.rooms).toHaveLength(2)
    expect(drawTowerRun(1, first).storeys).toHaveLength(5)
    const settled = await Promise.race([run.full.then(() => 'full'), new Promise(resolve => setTimeout(() => resolve('waiting'), 50))])
    expect(settled).toBe('waiting')
  })

  it('holds only the members a run names, and reads them back after their supplier is gone', async () => {
    const kept = new Map<string, Uint8Array>()
    const keep = async (bytes: Uint8Array): Promise<string> => { const sig = await sign(bytes); kept.set(sig, bytes); return sig }
    const held = async (sig: string): Promise<Uint8Array | null> => kept.get(sig) ?? null
    const { content } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { keep, held })
    const first = await content.gather().first
    const named = first.admitted.rooms.map(one => one.sig)
    expect(await content.hold([...named, 'f'.repeat(64)])).toBe(2)
    expect([...kept.keys()].sort()).toEqual([...named].sort())

    const later = contentOf([BUILT_IN_SUPPLIER], { keep, held }).content
    expect(await later.recall(named[0])).toBe(content.text(named[0]))
    expect(await later.recall('f'.repeat(64))).toBeNull()
    kept.set(named[1], enc.encode('not the room'))
    expect(await later.recall(named[1])).toBeNull()
  })

  it('holds nothing in a visitor hive', async () => {
    const kept: Uint8Array[] = []
    const { content } = contentOf([BUILT_IN_SUPPLIER, pack('mossy', PACK_ROWS)], { keep: async bytes => { kept.push(bytes); return sign(bytes) } })
    const first = await content.gather().first;
    (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    expect(await content.hold(first.admitted.rooms.map(one => one.sig))).toBe(0)
    expect(kept).toEqual([])
  })
})
