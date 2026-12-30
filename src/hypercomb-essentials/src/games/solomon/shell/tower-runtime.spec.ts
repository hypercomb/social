// games/solomon/shell/tower-runtime.spec.ts
//
// The Tower's runtime on fakes: the stair stays shut until the slot's climb
// has been read, a climb begins and is kept in its own slot with every member
// it names held, a kept climb resumes where it stood (a room missing from the
// first answer is waited for or recalled, and only a room that cannot be read
// at all is drawn again, alone, with a card), rooms lead on through a tally,
// a world cleared leads to a landing and the last to the summit, glints, the
// Vault, the Wax drop, wards, keepsakes and charms count, Quill sells at the
// landing, the held strip says where the climb stands, and a step back goes
// to the foot. Keys held and cards waiting do not outlast the Tower, the
// landing and the summit count the climb's own candles and embers, and a
// stair that cannot be climbed says so once.

import { afterEach, describe, expect, it } from 'vitest'
import { SIM_DT } from '../engine/constants.js'
import type { RoomEvent } from '../engine/events.js'
import { DEFAULT_OPTIONS } from '../hive/options-doc.js'
import type { SolomonsKingdomContent } from '../hive/content-pools.js'
import { BEST_MEANING, KEEPSAKES_MEANING, RUN_MEANING, TowerRecords } from '../hive/tower-docs.js'
import { MemoryTowerStore, settle } from '../hive/tower-store.fixtures.test.js'
import type { ItemMember } from '../parts/content-members.js'
import { NOTHING_OFF } from '../parts/parts-switch.js'
import { readTowerRunDoc, newTowerRun, type TowerRunDoc } from '../places/tower-run.js'
import { COMPOSE_WAIT_MS, GLINT_PICKUP_POINTS, GLINT_POINTS, SUMMIT_SECONDS, TALLY_SECONDS, VAULT_GLINTS_KEPT, WORLD_CLEAR_BONUS } from '../places/tower-numbers.js'
import type { Cell } from '../rooms/room-format.js'
import { drawTowerRun, type AdmittedSet } from '../rooms/tower-draw.js'
import { fullAdmitted, hexSig, marks, plainLevel, withHexSigs } from '../rooms/tower-draw.fixtures.test.js'
import { KEEPSAKE_PURSE, canonicalTowerRoom, type TowerRoom } from '../rooms/tower-format.js'
import { VAULT_SPOTS_LIT } from '../rooms/validate-room.js'
import { STAR_CHART_RESONANCE_CELLS } from '../engine/rules-constants.js'
import { CLASSIC_RULES } from '../engine/types.js'
import { readTuneMember } from '../sound/tune-member.js'
import { BUILT_IN_TUNES } from '../sound/tunes.js'
import { HeldTooltip } from './held-tooltip.js'
import type { RuntimeShell } from './place-runtimes.js'
import { TOWER_NOT_BUILT, TOWER_NO_WORLD, TOWER_READING, TOWER_ROOM_REDRAWN, TOWER_ROOM_SKIPPED, TowerRuntime, towerHeldSignatures } from './tower-runtime.js'

const SLOT = 2
const SEED = 7
const FLOOR = 10

const LANDING: TowerRoom = {
  id: 'tower-landing', name: 'The landing', world: 'tower', role: 'landing', tier: null, rank: null, candle: 4000, route: [],
  level: plainLevel('The landing', 'cellar', marks({
    exit: { col: 1, row: FLOOR }, lectern: { col: 3, row: FLOOR }, trader: { col: 11, row: FLOOR },
    plinths: [{ col: 5, row: FLOOR }, { col: 7, row: FLOOR }, { col: 9, row: FLOOR }],
  }), { items: [] }),
}

/** A Vault as the climb finds it: sixteen glint spots up high, its way out at
 *  the far left, and its door on the floor where Wren can walk into it. */
const VAULT_GLINT_ROWS = [4, 5]
const VAULT: TowerRoom = {
  id: 'tower-vault', name: 'The Vault', world: 'tower', role: 'vault', tier: null, rank: null, candle: 3000, route: [],
  level: plainLevel('The Vault', 'cellar', marks({
    vaultExit: { col: 1, row: FLOOR },
    glints: VAULT_GLINT_ROWS.flatMap(row => Array.from({ length: 8 }, (_, index) => ({ col: 3 + index, row }))),
  }), { items: [] }),
}

const charm = (id: string, name: string, effect: NonNullable<ItemMember['charm']>['effect'], counter: NonNullable<ItemMember['charm']>['counter'], count: number): ItemMember =>
  ({ id, name, note: `${name} note.`, look: id, charm: { effect, counter, count } })
/** Charms, so a charm card can name one. */
const CHARMS: AdmittedSet['items'] = [
  { sig: hexSig('charm-thimble'), item: charm('charm-thimble', "Mason's Thimble", 'ember-start', 'crush', 10) },
  { sig: hexSig('charm-glove'), item: charm('charm-glove', 'Unsinged Glove', 'ward-once', 'clean', 5) },
]

/** Every pool, opener, showcase and boss room gets one glint at this cell. */
const ROOM_GLINT: Cell = { col: 5, row: FLOOR }

function contentSet(glints = false): AdmittedSet {
  const admitted = withHexSigs(fullAdmitted())
  const rooms = glints
    ? admitted.rooms.map(entry => ({ ...entry, room: { ...entry.room, level: { ...entry.room.level, tower: { ...entry.room.level.tower!, marks: { ...entry.room.level.tower!.marks, glints: [ROOM_GLINT] } } } } }))
    : admitted.rooms
  return { ...admitted, rooms: [...rooms, { sig: hexSig('landing'), room: LANDING }, { sig: hexSig('vault'), room: VAULT }], items: [...admitted.items, ...CHARMS] }
}

const without = (admitted: AdmittedSet, sig: string): AdmittedSet => ({ ...admitted, rooms: admitted.rooms.filter(entry => entry.sig !== sig) })

interface RigOptions {
  readonly landing?: boolean
  readonly kept?: TowerRunDoc
  readonly open?: boolean
  readonly suppliers?: boolean
  /** The content, before the hive's own answer and the hosts' are cut from it. */
  readonly content?: AdmittedSet
  /** What the hive alone answers; the whole content when absent. */
  readonly first?: AdmittedSet
  /** What the hosts answer, or null when they never do; the whole content when absent. */
  readonly full?: AdmittedSet | null
  /** How long the hosts take to answer, in milliseconds. */
  readonly fullAfter?: number
  /** Member texts the hive keeps, by signature. */
  readonly recall?: ReadonlyMap<string, string>
  readonly slot?: () => number
  readonly store?: MemoryTowerStore
  /** The overlay's shared tooltip, when one is handed in. */
  readonly tooltip?: HeldTooltip
}

interface Rig {
  readonly runtime: TowerRuntime
  readonly store: MemoryTowerStore
  readonly said: string[]
  readonly left: string[]
  readonly admitted: AdmittedSet
  readonly holds: string[][]
  readonly prepared: true | string
  /** Every sound word played, in order. */
  readonly sounds: string[]
  /** Every score text handed to the music, in order (null stops it). */
  readonly tunes: (string | null)[]
}

const live: TowerRuntime[] = []
afterEach(() => { for (const runtime of live.splice(0)) runtime.dispose() })

async function rig(options: RigOptions = {}): Promise<Rig> {
  const store = options.store ?? new MemoryTowerStore()
  if (options.kept) store.put(RUN_MEANING, options.kept, `slot-${SLOT}`)
  if (options.open !== false) store.open()
  const records = new TowerRecords(store.whenStore)
  const whole = options.content ?? contentSet()
  const admitted = options.landing === false ? { ...whole, rooms: whole.rooms.filter(entry => entry.room.role !== 'landing') } : whole
  const first = options.first ?? admitted
  const full = options.full === undefined ? admitted : options.full
  const holds: string[][] = []
  const content = {
    registry: { suppliers: () => options.suppliers === false ? [] : [{ name: 'tower-common' }] },
    start: () => ({
      first: Promise.resolve(first),
      full: full === null ? new Promise<AdmittedSet>(() => undefined)
        : options.fullAfter ? new Promise<AdmittedSet>(resolve => setTimeout(() => resolve(full), options.fullAfter)) : Promise.resolve(full),
    }),
    hold: async (sigs: readonly string[]) => { holds.push([...sigs]); return sigs.length },
    recall: async (sig: string) => options.recall?.get(sig) ?? null,
    state: { foes: [] },
  } as unknown as SolomonsKingdomContent
  const said: string[] = [], left: string[] = [], sounds: string[] = [], tunes: (string | null)[] = []
  const shell = { message: (text: string) => said.push(text), leave: (_from: string, exit?: string) => left.push(exit ?? '') } as unknown as RuntimeShell
  const host = document.createElement('div')
  document.body.append(host)
  const runtime = new TowerRuntime(host, shell, {
    docs: { run: slot => records.run(slot), best: () => records.best(), keepsakes: () => records.keepsakes() },
    content, parts: NOTHING_OFF, options: () => DEFAULT_OPTIONS, sound: word => { sounds.push(word) }, sign: async () => '',
    slot: options.slot ?? (() => SLOT), seed: () => SEED, music: text => { tunes.push(text) },
    ...(options.tooltip ? { tooltip: options.tooltip } : {}),
  })
  live.push(runtime)
  const prepared = await runtime.prepare({ entrance: 'island/solomons-kingdom-tower', place: 'solomons-kingdom-tower' } as never, () => false)
  if (prepared === true) runtime.show({ from: 'save' })
  if (options.open !== false) await runtime.whenRead()
  return { runtime, store, said, left, admitted, holds, prepared, sounds, tunes }
}

const still = { left: false, right: false, up: false, down: false } as never
/** Puts Wren on a cell and lets a few steps run. */
function standAt(runtime: TowerRuntime, col: number, row = FLOOR): void {
  runtime.engine!.arrive({ col, row })
  runtime.update(SIM_DT * 3, still)
}
/** Closes every card waiting. */
function closeCards(runtime: TowerRuntime): void {
  while (runtime.isDialogOpen) runtime.closeDialog()
}
/** The engine says something happened, and one step runs. */
function happens(runtime: TowerRuntime, event: RoomEvent): void {
  runtime.engine!.world.events.push(event)
  runtime.update(SIM_DT, still)
}
/** Climbs the stair from the foot and waits for the room. */
async function climb(runtime: TowerRuntime): Promise<void> {
  standAt(runtime, 13)
  await settle()
}
/** The room is won: its key is gone, so its door is open; Wren walks in, and the tally runs out. */
function winRoom(runtime: TowerRuntime): void {
  const engine = runtime.engine!
  engine.items = engine.items.filter(item => item.kind !== 'key')
  standAt(runtime, 13)
}
const kept = (store: MemoryTowerStore, slot = SLOT): TowerRunDoc | null => readTowerRunDoc(store.holds(RUN_MEANING, `slot-${slot}`))
const aClimb = (admitted: AdmittedSet = contentSet()): TowerRunDoc => newTowerRun(SEED, drawTowerRun(SEED, admitted), 'done')!
const keptAt = (world: number, slot: number, extra: Partial<TowerRunDoc> = {}, admitted?: AdmittedSet): TowerRunDoc =>
  ({ ...aClimb(admitted), phase: { kind: 'room', world, slot }, ...extra })

describe('opening the Tower', () => {
  it('refuses at the door when there is no landing to stand on', async () => {
    expect((await rig({ landing: false })).prepared).toBe(TOWER_NOT_BUILT)
  })

  it('refuses at once, before any content is read, when nothing supplies the Tower', async () => {
    const { runtime } = await rig({ suppliers: false })
    expect(runtime.prepare({} as never, () => false)).toBe(TOWER_NOT_BUILT)
  })

  it('opens at the foot with nowhere to step back to', async () => {
    const { runtime } = await rig()
    expect(runtime.scene).toBe('foot')
    expect(runtime.stepBack()).toBe(false)
    expect(runtime.heldLabel).toBe('The Tower')
  })

  it('the exit leaves the Tower', async () => {
    const { runtime, left } = await rig()
    standAt(runtime, 1)
    expect(left).toEqual(['foot'])
  })
})

describe('the stair and the slot\'s climb', () => {
  it('stays shut, and says so, until the slot has been read; nothing is written', async () => {
    const { runtime, store, said } = await rig({ open: false })
    standAt(runtime, 13)
    expect(runtime.stairOpen).toBe(false)
    expect(said).toEqual([TOWER_READING])
    await settle()
    expect(runtime.scene).toBe('foot')
    expect(store.writes).toHaveLength(0)
    store.open()
    await runtime.whenRead()
    standAt(runtime, 12)
    standAt(runtime, 13)
    await settle()
    expect(runtime.scene).toBe('room')
  })

  it('a new climb is kept in its own slot at its first room, after the first world\'s title card', async () => {
    const { runtime, store } = await rig()
    await climb(runtime)
    expect(runtime.scene).toBe('room')
    expect(runtime.card).toBe('Storey 1 of 5: World w1.')
    const run = kept(store)!
    expect(run).toMatchObject({ active: true, seed: SEED, phase: { kind: 'room', world: 0, slot: 0 }, network: 'done', lives: 3 })
    expect(store.holds(RUN_MEANING, 'slot-1')).toBeUndefined()
  })

  it('a new climb holds every member its plan names, with the charms and the landing and Vault rooms', async () => {
    const { runtime, holds, admitted } = await rig()
    await climb(runtime)
    const plan = runtime.run!.plan
    expect(holds).toHaveLength(1)
    const held = new Set(holds[0])
    expect(holds[0]).toEqual(towerHeldSignatures(plan, admitted))
    for (const storey of plan.storeys) {
      expect(held.has(storey.world)).toBe(true)
      for (const sig of storey.slots) if (sig !== null) expect(held.has(sig)).toBe(true)
    }
    for (const sig of plan.shop.flat()) expect(held.has(sig)).toBe(true)
    for (const { sig } of CHARMS) expect(held.has(sig)).toBe(true)
    expect(held.has(hexSig('landing'))).toBe(true)
    expect(held.has(hexSig('vault'))).toBe(true)
  })

  it('a new climb waits for the keepsakes record, so a set made whole before unlocks its offer', async () => {
    const store = new MemoryTowerStore()
    store.put(KEEPSAKES_MEANING, { version: 1, pieces: [], sets: ['set-w1'], looks: [] })
    const { runtime, admitted } = await rig({ store })
    await climb(runtime)
    const unlocked = drawTowerRun(SEED, admitted, { sets: new Set(['set-w1']) })
    expect(unlocked.shop).not.toEqual(drawTowerRun(SEED, admitted).shop)
    expect(runtime.run!.plan).toEqual(unlocked)
  })

  it('a climb begun before the hosts answer says its content is partial', async () => {
    const { runtime, store } = await rig({ full: null })
    standAt(runtime, 13)
    await new Promise(resolve => setTimeout(resolve, COMPOSE_WAIT_MS + 50))
    await settle()
    expect(runtime.scene).toBe('room')
    expect(kept(store)!.network).toBe('partial')
  })

  it('slots 2 and 3 keep their own climbs', async () => {
    let slot = 3
    const store = new MemoryTowerStore()
    const landingClimb = { ...aClimb(), phase: { kind: 'landing' as const, world: 1 } }
    store.put(RUN_MEANING, landingClimb, 'slot-2')
    const { runtime } = await rig({ store, slot: () => slot })
    await climb(runtime)
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 0 })
    expect(kept(store, 3)!.phase).toEqual({ kind: 'room', world: 0, slot: 0 })
    expect(kept(store, 2)).toEqual(landingClimb)
    runtime.stepBack()
    slot = 2
    runtime.stepBack()
    runtime.show({ from: 'save' } as never)
    await runtime.whenRead()
    await climb(runtime)
    expect(runtime.scene).toBe('landing')
    expect(runtime.run!.phase).toEqual({ kind: 'landing', world: 1 })
  })

  it('an ember, a strike or a spell is never spent at a landing: only a room fights', async () => {
    const store = new MemoryTowerStore()
    store.put(RUN_MEANING, { ...aClimb(), phase: { kind: 'landing' as const, world: 1 } }, `slot-${SLOT}`)
    const { runtime } = await rig({ store })
    await climb(runtime)
    expect(runtime.scene).toBe('landing')
    const embers = runtime.engine!.ammo.length
    expect(runtime.key('x', true, false)).toBe(false)
    expect(runtime.key('c', true, false)).toBe(false)
    expect(runtime.key('v', true, false)).toBe(false)
    expect(runtime.engine!.ammo.length).toBe(embers)
  })

  it('a kept climb resumes in the room it was kept at', async () => {
    const { runtime } = await rig({ kept: keptAt(1, 3, { score: 1234 }) })
    await climb(runtime)
    expect(runtime.scene).toBe('room')
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 1, slot: 3 })
    expect(runtime.engine!.score).toBe(1234)
    expect(runtime.card).toBeNull()
  })

  it('a room missing from the hive\'s own answer is waited for from the hosts, never drawn again', async () => {
    const climbed = keptAt(0, 2)
    const sig = climbed.plan.storeys[0]!.slots[2]!
    const content = contentSet()
    const { runtime, store } = await rig({ kept: climbed, content, first: without(content, sig), fullAfter: 30 })
    standAt(runtime, 13)
    await new Promise(resolve => setTimeout(resolve, 60))
    await settle()
    expect(runtime.scene).toBe('room')
    expect(runtime.card).toBeNull()
    expect(kept(store)!.plan).toEqual(climbed.plan)
  })

  it('a room no answer holds is read from the bytes the hive keeps, never drawn again', async () => {
    const climbed = keptAt(0, 2)
    const sig = climbed.plan.storeys[0]!.slots[2]!
    const content = contentSet()
    const room = content.rooms.find(entry => entry.sig === sig)!.room
    const lacking = without(content, sig)
    const { runtime, store } = await rig({ kept: climbed, content: lacking, recall: new Map([[sig, canonicalTowerRoom(room)]]) })
    await climb(runtime)
    expect(runtime.scene).toBe('room')
    expect(runtime.card).toBeNull()
    expect(runtime.heldLabel).toBe('World w1 · 3 / 10')
    expect(kept(store)!.plan).toEqual(climbed.plan)
  })

  it('a room it cannot read at all is drawn again for that slot alone, and a card says so', async () => {
    const climbed = aClimb()
    const lost = hexSig('a room no one has')
    const storeys = climbed.plan.storeys.map((storey, index) => index !== 0 ? storey : { ...storey, slots: storey.slots.map((sig, at) => at === 2 ? lost : sig) })
    const { runtime, store } = await rig({ kept: { ...climbed, plan: { ...climbed.plan, storeys }, phase: { kind: 'room', world: 0, slot: 2 } } })
    await climb(runtime)
    expect(runtime.card).toBe(TOWER_ROOM_REDRAWN)
    expect(runtime.isDialogOpen).toBe(true)
    const run = kept(store)!
    const slots = run.plan.storeys[0]!.slots
    expect(slots[2]).not.toBe(lost)
    expect(slots[2]).not.toBeNull()
    expect(slots.filter((sig, at) => at !== 2)).toEqual(climbed.plan.storeys[0]!.slots.filter((sig, at) => at !== 2))
    expect(run.plan.storeys.slice(1)).toEqual(climbed.plan.storeys.slice(1))
    runtime.closeDialog()
    expect(runtime.isDialogOpen).toBe(false)
  })

  it('a room nothing can replace is passed, and its own card says so', async () => {
    const climbed = keptAt(0, 2)
    const sig = climbed.plan.storeys[0]!.slots[2]!
    const content = without(contentSet(), sig)
    // Without its world member, no other room of the storey can be drawn for the slot.
    const lacking = { ...content, worlds: content.worlds.filter(entry => entry.sig !== climbed.plan.storeys[0]!.world) }
    const { runtime, store } = await rig({ kept: climbed, content: lacking })
    await climb(runtime)
    expect(runtime.card).toBe(TOWER_ROOM_SKIPPED)
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 3 })
    expect(kept(store)!.plan.storeys[0]!.slots[2]).toBeNull()
  })
})

describe('in the rooms', () => {
  it('a won room counts its wax bonus up, then leads to the next, kept with what Wren carried out', async () => {
    const { runtime, store } = await rig()
    await climb(runtime)
    closeCards(runtime)
    winRoom(runtime)
    expect(runtime.tally).toBeGreaterThan(0)
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 0 })
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.tally).toBeNull()
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 1 })
    await settle()
    const run = kept(store)!
    expect(run.phase).toEqual({ kind: 'room', world: 0, slot: 1 })
    expect(run.score).toBeGreaterThan(0)
    expect(run.counters.clean).toBe(1)
  })

  it('E ends the tally at once', async () => {
    const { runtime } = await rig()
    await climb(runtime)
    closeCards(runtime)
    winRoom(runtime)
    runtime.interact()
    expect(runtime.tally).toBeNull()
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 1 })
  })

  it('a world\'s last room leads to the landing, through a card that names the world-clear bonus', async () => {
    const { runtime, store } = await rig({ kept: keptAt(0, 9, { score: 0 }) })
    await climb(runtime)
    winRoom(runtime)
    const before = runtime.run!.score
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.scene).toBe('landing')
    expect(runtime.card).toBe(`World w1 is cleared: ${WORLD_CLEAR_BONUS} points.`)
    expect(runtime.run!.score).toBe(before + WORLD_CLEAR_BONUS)
    await settle()
    expect(kept(store)!.phase).toEqual({ kind: 'landing', world: 1 })
  })

  it('the last room leads to the summit: the Keeper stands where Quill stood, and the way out comes down to the foot', async () => {
    const { runtime, store, left } = await rig({ kept: keptAt(4, 9) })
    await climb(runtime)
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.scene).toBe('summit')
    expect(runtime.card).toMatch(/^The Keeper takes your hand/)
    expect(runtime.engine!.level.tower!.marks.trader).toEqual(LANDING.level.tower!.marks.trader)
    expect(runtime.heldLabel).toBe('The summit')
    await settle()
    expect(kept(store)!.active).toBe(false)
    closeCards(runtime)
    standAt(runtime, 1)
    expect(runtime.scene).toBe('foot')
    expect(left).toEqual([])
  })

  it('the summit returns to the foot by itself, or at once on E', async () => {
    const first = await rig({ kept: keptAt(4, 9) })
    await climb(first.runtime)
    winRoom(first.runtime)
    first.runtime.update(TALLY_SECONDS, still)
    closeCards(first.runtime)
    first.runtime.update(SUMMIT_SECONDS / 2, still)
    expect(first.runtime.scene).toBe('summit')
    first.runtime.update(SUMMIT_SECONDS / 2, still)
    expect(first.runtime.scene).toBe('foot')

    const second = await rig({ kept: keptAt(4, 9) })
    await climb(second.runtime)
    winRoom(second.runtime)
    second.runtime.update(TALLY_SECONDS, still)
    closeCards(second.runtime)
    second.runtime.interact()
    expect(second.runtime.scene).toBe('foot')
  })

  it('the last life spent ends the climb at the foot', async () => {
    const { runtime, store } = await rig()
    await climb(runtime)
    closeCards(runtime)
    runtime.engine!.lives = 1
    runtime.engine!.life = 0.001
    runtime.update(SIM_DT * 2, still)
    expect(runtime.scene).toBe('foot')
    expect(runtime.card).toMatch(/^The candle is out\./)
    await settle()
    expect(kept(store)!.active).toBe(false)
  })

  it('a step back goes to the foot, and the climb stays as it was kept', async () => {
    const { runtime, store } = await rig()
    await climb(runtime)
    const before = kept(store)
    expect(runtime.stepBack()).toBe(true)
    expect(runtime.scene).toBe('foot')
    expect(kept(store)).toEqual(before)
  })

  it('a glint taken is one to spend and its points, and is gone from the room', async () => {
    const content = contentSet(true)
    const { runtime } = await rig({ content, kept: keptAt(0, 1, { score: 0 }, content) })
    await climb(runtime)
    expect(runtime.glints).toEqual([ROOM_GLINT])
    standAt(runtime, ROOM_GLINT.col)
    expect(runtime.glints).toEqual([])
    expect(runtime.run!.glintsFound).toBe(1)
    expect(runtime.engine!.score).toBe(GLINT_PICKUP_POINTS)
  })

  it('the held strip shows the purse and the wand, and says where the climb stands', async () => {
    const { runtime } = await rig({ kept: keptAt(0, 2) })
    await climb(runtime)
    runtime.update(SIM_DT, still)
    expect(runtime.held.map(item => item.id).slice(0, 2)).toEqual(['glint', 'wand'])
    expect(runtime.heldLabel).toBe('World w1 · 3 / 10')
  })
})

describe('what a room holds for the climb', () => {
  it('the Vault: its arch opens, it plays with ten glints and a door that is no way out, and leaving it shuts the arch for the world without giving back a glint Wren took', async () => {
    const content = contentSet(true)
    const climbed = aClimb(content)
    const storey = climbed.plan.storeys[0]!
    const slot = storey.slots.indexOf(storey.vaultRoom)
    const { runtime, store, sounds } = await rig({ content, kept: { ...climbed, phase: { kind: 'room', world: 0, slot }, score: 0 } })
    await climb(runtime)
    standAt(runtime, ROOM_GLINT.col)
    expect(runtime.run!.glintsFound).toBe(1)
    const door = runtime.engine!.level.tower!.marks.vaultDoor!
    happens(runtime, { type: 'vault-door', cell: door })
    runtime.engine!.arrive({ col: door.col - 1, row: door.row })
    runtime.interact()
    expect(runtime.scene).toBe('vault')
    expect(sounds).toContain('vault-enter')
    expect(runtime.glints).toHaveLength(VAULT_GLINTS_KEPT)
    expect(runtime.heldLabel).toBe('Vault · 0:30')
    const score = runtime.engine!.score
    standAt(runtime, VAULT.level.door.col, VAULT.level.door.row)
    expect(runtime.scene).toBe('vault')
    expect(runtime.engine!.state).toBe('playing')
    expect(runtime.engine!.score).toBe(score)
    const out = VAULT.level.tower!.marks.vaultExit!
    standAt(runtime, out.col, out.row)
    expect(runtime.scene).toBe('room')
    expect(sounds).toContain('vault-leave')
    expect(runtime.run!.vaultUsed[0]).toBe(true)
    expect(runtime.engine!.level.tower!.marks.vaultDoor).toBeNull()
    expect(runtime.glints).toEqual([])
    const found = runtime.run!.glintsFound
    standAt(runtime, ROOM_GLINT.col)
    expect(runtime.run!.glintsFound).toBe(found)
    await settle()
    expect(kept(store)!.vaultUsed[0]).toBe(true)
    // The room glint taken before the Vault is not kept: a resume starts the room again with it.
    expect(kept(store)!.glintsFound).toBe(climbed.glintsFound)
  })

  it('a Vault exit keeps only the glints found in the Vault on top of the room\'s start', async () => {
    const content = contentSet(true)
    const climbed = aClimb(content)
    const storey = climbed.plan.storeys[0]!
    const slot = storey.slots.indexOf(storey.vaultRoom)
    const { runtime, store } = await rig({ content, kept: { ...climbed, phase: { kind: 'room', world: 0, slot }, score: 0, glintsFound: 2 } })
    await climb(runtime)
    standAt(runtime, ROOM_GLINT.col)
    const door = runtime.engine!.level.tower!.marks.vaultDoor!
    happens(runtime, { type: 'vault-door', cell: door })
    runtime.engine!.arrive({ col: door.col - 1, row: door.row })
    runtime.interact()
    const spot = runtime.glints[0]!
    standAt(runtime, spot.col, spot.row)
    const taken = VAULT_GLINTS_KEPT - runtime.glints.length
    expect(taken).toBeGreaterThan(0)
    const out = VAULT.level.tower!.marks.vaultExit!
    standAt(runtime, out.col, out.row)
    expect(runtime.scene).toBe('room')
    expect(runtime.run!.glintsFound).toBe(2 + 1 + taken)
    await settle()
    expect(kept(store)!.glintsFound).toBe(2 + taken)
  })

  it('a held Wax drop fills the candle again the first time it burns low, and is spent', async () => {
    const { runtime, said } = await rig({ kept: keptAt(0, 1, { held: [{ offer: 'offer-wax-drop', world: 0, effect: 'wax-drop' }] }) })
    await climb(runtime)
    const full = runtime.engine!.life
    runtime.engine!.life = full * 0.1
    runtime.update(SIM_DT, still)
    expect(runtime.engine!.life).toBeGreaterThan(full * 0.9)
    expect(runtime.run!.held).toEqual([])
    expect(said.at(-1)).toMatch(/Wax drop/)
  })

  it('a ward used spends the Unsinged Glove first, then the held Ward Stone', async () => {
    const { runtime } = await rig({
      kept: keptAt(0, 1, {
        charms: [{ id: 'charm-glove', from: 'skill', effect: 'ward-once' }],
        held: [{ offer: 'offer-ward', world: 1, effect: 'ward' }],
      }),
    })
    await climb(runtime)
    happens(runtime, { type: 'ward-used' })
    expect(runtime.run!.held).toHaveLength(1)
    happens(runtime, { type: 'ward-used' })
    expect(runtime.run!.held).toEqual([])
  })

  it('a keepsake piece found is the climb\'s and is kept for good', async () => {
    const climbed = aClimb()
    const storey = climbed.plan.storeys[0]!
    const slot = storey.slots.indexOf(storey.keepsakeRooms[0]!)
    const { runtime, store, sounds } = await rig({ kept: { ...climbed, phase: { kind: 'room', world: 0, slot } } })
    await climb(runtime)
    happens(runtime, { type: 'pickup', cell: runtime.engine!.level.tower!.marks.keepsake!, kind: 'treasure' })
    expect(sounds).toContain('keepsake')
    expect(runtime.run!.pieces).toEqual(['w1-one'])
    expect(runtime.card).toBe('A keepsake: One.')
    await settle()
    expect(store.holds(KEEPSAKES_MEANING)).toMatchObject({ pieces: ['w1-one'] })
  })

  it('the last piece of a set makes it whole: a life, the bonus, and the set kept for good', async () => {
    const climbed = aClimb()
    const storey = climbed.plan.storeys[0]!
    const slot = storey.slots.indexOf(storey.keepsakeRooms[0]!)
    const { runtime, store, sounds } = await rig({ kept: { ...climbed, phase: { kind: 'room', world: 0, slot }, pieces: ['w1-two', 'w1-three'] } })
    await climb(runtime)
    const lives = runtime.engine!.lives
    happens(runtime, { type: 'pickup', cell: runtime.engine!.level.tower!.marks.keepsake!, kind: 'treasure' })
    expect(sounds).toContain('set-whole')
    expect(runtime.engine!.lives).toBe(lives + 1)
    expect(runtime.card).toMatch(/is whole/)
    await settle()
    expect(store.holds(KEEPSAKES_MEANING)).toMatchObject({ sets: ['set-w1'] })
  })

  it('a charm earned in a room is shown on a card at the next room start, and Mason\'s Thimble hands an ember', async () => {
    const thimble = { id: 'charm-thimble', from: 'skill' as const, effect: 'ember-start' as const }
    const climbed = keptAt(0, 1, { queued: [thimble], ammo: [] })
    const { runtime, sounds } = await rig({ kept: climbed })
    await climb(runtime)
    expect(runtime.card).toMatch(/^A charm: Mason's Thimble\./)
    expect(sounds).toContain('charm')
    expect(runtime.run!.charms).toEqual([thimble])
    expect(runtime.run!.queued).toEqual([])
    expect(runtime.engine!.ammo).toHaveLength(1)
  })

  it('a Chime bought for this world frees a wisp at the room start', async () => {
    const climbed = keptAt(1, 1, { held: [{ offer: 'offer-chime', world: 1, effect: 'chime' }] })
    const { runtime } = await rig({ kept: climbed })
    await climb(runtime)
    expect(runtime.engine!.fairyCount).toBe(climbed.wisps + 1)
  })

  it('a Key Whistle bought for this world makes the key glow while Wren is near it', async () => {
    const { runtime } = await rig({ kept: keptAt(1, 1, { held: [{ offer: 'offer-key-finder', world: 1, effect: 'key-finder' }] }) })
    await climb(runtime)
    standAt(runtime, 5)
    expect(runtime.keyGlow).toEqual({ col: 8, row: FLOOR })
    standAt(runtime, 2)
    expect(runtime.keyGlow).toBeNull()
  })
})

describe('the landing and the foot', () => {
  it('Quill sells what the plinth holds, and the purchase is kept', async () => {
    const { runtime, store, said, sounds } = await rig({ kept: { ...aClimb(), phase: { kind: 'landing', world: 1 }, score: GLINT_POINTS * 20 } })
    await climb(runtime)
    expect(runtime.scene).toBe('landing')
    expect(runtime.heldLabel).toBe('Landing · 20 glints')
    standAt(runtime, 5)
    expect(runtime.held.find(item => item.id === 'glint')?.count).toBe(20)
    runtime.interact()
    await settle()
    const run = kept(store)!
    expect(run.bought).toEqual(['1:0'])
    expect(run.glintsSpent).toBeGreaterThan(0)
    expect(said.at(-1)).toMatch(/: yours\. \d+ glints left\.$/)
    expect(sounds).toContain('shop-buy')
    runtime.interact()
    expect(said.at(-1)).toBe('That plinth is empty now.')
  })

  it('a short wallet is told the price in words', async () => {
    const { runtime, said, sounds } = await rig({ kept: { ...aClimb(), phase: { kind: 'landing', world: 1 } } })
    await climb(runtime)
    standAt(runtime, 5)
    runtime.interact()
    expect(said.at(-1)).toMatch(/^That costs \d+ glints\. You have 0\.$/)
    expect(sounds).toContain('shop-short')
  })

  it('at a landing the lectern and the way out are not there', async () => {
    const { runtime, left } = await rig({ kept: { ...aClimb(), phase: { kind: 'landing', world: 1 } } })
    await climb(runtime)
    standAt(runtime, 3)
    runtime.interact()
    expect(runtime.isDialogOpen).toBe(false)
    standAt(runtime, 1)
    expect(runtime.scene).toBe('landing')
    expect(left).toEqual([])
  })

  it('the lectern at the foot asks before a climb starts over, then clears the slot', async () => {
    const { runtime, store } = await rig({ kept: { ...aClimb(), phase: { kind: 'landing', world: 1 } } })
    standAt(runtime, 3)
    runtime.interact()
    expect(runtime.isDialogOpen).toBe(true)
    const buttons = [...runtime.host.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
    expect(document.activeElement).toBe(buttons[0])
    buttons[1]!.click()
    expect(runtime.scene).toBe('foot')
    expect(runtime.run).toBeNull()
    await settle()
    expect(store.holds(RUN_MEANING, `slot-${SLOT}`)).toEqual({ version: 1, active: false })
  })
})

/** Pool rooms with a Purse standing in the keepsake slot, on the floor where Wren walks. */
const PURSE: Cell = { col: 6, row: FLOOR }
function purseContent(): AdmittedSet {
  const admitted = contentSet()
  return {
    ...admitted,
    rooms: admitted.rooms.map(entry => entry.room.role !== 'pool' ? entry : {
      ...entry,
      room: {
        ...entry.room,
        level: {
          ...entry.room.level,
          items: [...entry.room.level.items, { kind: 'treasure' as const, col: PURSE.col, row: PURSE.row, value: KEEPSAKE_PURSE }],
          tower: { ...entry.room.level.tower!, marks: { ...entry.room.level.tower!.marks, keepsake: PURSE } },
        },
      },
    }),
  }
}

/** The score text of the game's own tune for a cue. */
function builtInTune(cue: string): string {
  for (const text of BUILT_IN_TUNES) {
    const reading = readTuneMember(text)
    if (reading.ok && reading.member.for === cue) return reading.member.text
  }
  throw new Error(`no built-in tune for ${cue}`)
}

describe('the star chart, the keepsake Purse and the best climb', () => {
  it('a star chart carried out of a room widens the hum for the rest of its world, and the next world hums as before', async () => {
    const { runtime } = await rig({ kept: keptAt(0, 8) })
    await climb(runtime)
    closeCards(runtime)
    expect(runtime.engine!.world.rules.resonanceCells).toBe(CLASSIC_RULES.resonanceCells)
    runtime.engine!.zodiacHeld = true
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 0, slot: 9 })
    expect(runtime.engine!.world.rules.resonanceCells).toBe(STAR_CHART_RESONANCE_CELLS)
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.scene).toBe('landing')
    closeCards(runtime)
    standAt(runtime, 13)
    await settle()
    expect(runtime.run!.phase).toEqual({ kind: 'room', world: 1, slot: 0 })
    expect(runtime.engine!.world.rules.resonanceCells).toBe(CLASSIC_RULES.resonanceCells)
  })

  it('a room holding a keepsake piece pays no Purse at its slot, and the piece is the climb\'s', async () => {
    const content = purseContent()
    const climbed = aClimb(content)
    const storey = climbed.plan.storeys[0]!
    const slot = storey.slots.indexOf(storey.keepsakeRooms[0]!)
    const { runtime } = await rig({ content, kept: { ...climbed, phase: { kind: 'room', world: 0, slot }, score: 0 } })
    await climb(runtime)
    closeCards(runtime)
    standAt(runtime, PURSE.col)
    expect(runtime.engine!.items.find(item => item.col === PURSE.col && item.row === PURSE.row)!.taken).toBe(true)
    expect(runtime.run!.pieces).toEqual(['w1-one'])
    expect(runtime.engine!.score).toBe(0)
  })

  it('counts deep wand discoveries alongside ordinary deep reveals', async () => {
    const { runtime } = await rig({ kept: keptAt(0, 2) })
    await climb(runtime)
    closeCards(runtime)
    happens(runtime, { type: 'secret', cell: PURSE, deep: false })
    expect(runtime.run!.counters.deep).toBe(0)
    happens(runtime, { type: 'secret', cell: PURSE, deep: true })
    expect(runtime.run!.counters.deep).toBe(1)
  })

  it('a pool room with no piece pays its Purse', async () => {
    const content = purseContent()
    const climbed = aClimb(content)
    const storey = climbed.plan.storeys[0]!
    const pool = new Set(content.rooms.filter(entry => entry.room.role === 'pool').map(entry => entry.sig))
    const slot = storey.slots.findIndex(sig => sig !== null && pool.has(sig) && !storey.keepsakeRooms.includes(sig))
    expect(slot).toBeGreaterThanOrEqual(0)
    const { runtime } = await rig({ content, kept: { ...climbed, phase: { kind: 'room', world: 0, slot }, score: 0 } })
    await climb(runtime)
    closeCards(runtime)
    standAt(runtime, PURSE.col)
    expect(runtime.run!.pieces).toEqual([])
    expect(runtime.engine!.score).toBe(KEEPSAKE_PURSE)
    expect(runtime.engine!.items.find(i => i.kind === 'treasure')?.relic).toBeTruthy()
    expect(runtime.card).toContain('for this room.')
    expect(content.rooms.flatMap(r => r.room.level.items).some(i => i.relic)).toBe(false)
  })

  it('a won room keeps the best climb, even mid-world', async () => {
    const { runtime, store } = await rig({ kept: keptAt(0, 2, { score: 0 }) })
    await climb(runtime)
    closeCards(runtime)
    winRoom(runtime)
    await settle()
    const score = runtime.run!.score
    expect(score).toBeGreaterThan(0)
    expect(store.holds(BEST_MEANING)).toMatchObject({ score, world: 1, slot: 3 })
  })
})

describe('the sounds, the music and the tooltip', () => {
  it('plays each Tower event\'s own sound once', async () => {
    const { runtime, sounds } = await rig({ kept: keptAt(0, 1) })
    await climb(runtime)
    closeCards(runtime)
    happens(runtime, { type: 'danger', danger: 'roots', phase: 'warn', cell: null })
    happens(runtime, { type: 'boss-down', boss: 'taproot' })
    happens(runtime, { type: 'vault-door', cell: { col: 15, row: 6 } })
    expect(sounds.filter(word => word === 'roots-warn')).toHaveLength(1)
    expect(sounds.filter(word => word === 'boss-down')).toHaveLength(1)
    expect(sounds.filter(word => word === 'vault-door')).toHaveLength(1)
  })

  it('plays the foot\'s tune, the world\'s, the boss\'s and the shop\'s, and stops when hidden', async () => {
    const { runtime, tunes } = await rig({ kept: keptAt(0, 8) })
    expect(tunes.at(-1)).toBe(builtInTune('solomons-kingdom-tower'))
    await climb(runtime)
    expect(tunes.at(-1)).toBe(builtInTune('cellar'))
    closeCards(runtime)
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(tunes.at(-1)).toBe(builtInTune('boss'))
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.scene).toBe('landing')
    expect(tunes.at(-1)).toBe(builtInTune('shop'))
    runtime.hide()
    expect(tunes.at(-1)).toBeNull()
  })

  it('a fall plays the defeat tune', async () => {
    const { runtime, tunes } = await rig()
    await climb(runtime)
    closeCards(runtime)
    runtime.engine!.lives = 1
    runtime.engine!.life = 0.001
    runtime.update(SIM_DT * 2, still)
    expect(runtime.scene).toBe('foot')
    expect(tunes.at(-1)).toBe(builtInTune('defeat'))
  })

  it('uses the overlay\'s tooltip when handed one, and leaves it alive when the Tower goes', async () => {
    const shared = new HeldTooltip(document.body)
    const { runtime } = await rig({ tooltip: shared })
    expect(runtime.host.querySelector('[role="tooltip"]')).toBeNull()
    live.splice(live.indexOf(runtime), 1)
    runtime.dispose()
    expect(shared.element.isConnected).toBe(true)
    shared.dispose()
  })

  it('lights exactly as many Vault glints as the Vault\'s route proof assumes', () => {
    expect(VAULT_GLINTS_KEPT).toBe(VAULT_SPOTS_LIT)
  })
})

describe('what does not outlast its moment', () => {
  it('a jump held on Space is let go when the shell lets go of its keys, and when the Tower is hidden', async () => {
    const { runtime } = await rig()
    runtime.key(' ', true, false)
    runtime.update(SIM_DT, still)
    expect(runtime.engine!.input.jump).toBe(true)
    // The window lost focus: the overlay lets go of its keys and the place's.
    runtime.release()
    runtime.update(SIM_DT, still)
    expect(runtime.engine!.input.jump).toBe(false)
    runtime.key(' ', true, false)
    runtime.hide()
    runtime.update(SIM_DT, still)
    expect(runtime.engine!.input.jump).toBe(false)
  })

  it('cards shown and waiting go when the Tower is hidden, and none comes back when it is shown again', async () => {
    const thimble = { id: 'charm-thimble', from: 'skill' as const, effect: 'ember-start' as const }
    const glove = { id: 'charm-glove', from: 'skill' as const, effect: 'ward-once' as const }
    const { runtime } = await rig({ kept: keptAt(0, 1, { queued: [thimble, glove] }) })
    await climb(runtime)
    expect(runtime.card).toMatch(/^A charm: Mason's Thimble\./)
    runtime.hide()
    expect(runtime.isDialogOpen).toBe(false)
    expect(runtime.host.querySelector('[role="dialog"]')).toBeNull()
    runtime.show({ from: 'save' } as never)
    expect(runtime.isDialogOpen).toBe(false)
    runtime.closeDialog()
    expect(runtime.card).toBeNull()
    expect(runtime.host.querySelector('[role="dialog"]')).toBeNull()
  })

  it('a stair no world can be climbed from says so once while Wren stands on it, and again when she comes back', async () => {
    const { runtime, said } = await rig({ content: { ...contentSet(), worlds: [] } })
    standAt(runtime, 13)
    for (let step = 0; step < 6; step++) {
      await settle()
      runtime.update(SIM_DT * 3, still)
    }
    await settle()
    expect(runtime.scene).toBe('foot')
    expect(said.filter(text => text === TOWER_NO_WORLD)).toHaveLength(1)
    standAt(runtime, 11)
    standAt(runtime, 13)
    await settle()
    expect(said.filter(text => text === TOWER_NO_WORLD)).toHaveLength(2)
  })
})

describe('the climb\'s own count at a landing and at the summit', () => {
  it('a landing shows the climb\'s candles, embers and wisps', async () => {
    const { runtime } = await rig({ kept: { ...aClimb(), phase: { kind: 'landing', world: 1 }, lives: 6, wisps: 2, ammo: [false], ammoCap: 4 } })
    await climb(runtime)
    expect(runtime.scene).toBe('landing')
    const engine = runtime.engine!
    expect(engine.lives).toBe(6)
    expect(engine.ammo).toEqual([false])
    expect(engine.ammoCap).toBe(4)
    expect(engine.fairyCount).toBe(2)
  })

  it('the summit shows the climb\'s candles and embers', async () => {
    const { runtime } = await rig({ kept: keptAt(4, 9, { lives: 6, ammo: [false], ammoCap: 4 }) })
    await climb(runtime)
    winRoom(runtime)
    runtime.update(TALLY_SECONDS, still)
    expect(runtime.scene).toBe('summit')
    expect(runtime.engine!.lives).toBe(runtime.run!.lives)
    expect(runtime.engine!.lives).toBe(6)
    expect(runtime.engine!.ammo).toEqual(runtime.run!.ammo)
    expect(runtime.engine!.ammoCap).toBe(4)
  })

  it('a candle or an ember bought at a landing shows at once', async () => {
    const content = contentSet()
    const sigOf = (id: string): string => content.items.find(entry => entry.item.id === id)!.sig
    const climbed = aClimb(content)
    const shop = [[sigOf('offer-life'), sigOf('offer-embers')], ...climbed.plan.shop.slice(1)]
    const { runtime } = await rig({
      content,
      kept: { ...climbed, plan: { ...climbed.plan, shop }, phase: { kind: 'landing', world: 1 }, score: GLINT_POINTS * 20, lives: 3, ammo: [], ammoCap: 4 },
    })
    await climb(runtime)
    closeCards(runtime)
    standAt(runtime, 5)
    runtime.interact()
    expect(runtime.run!.lives).toBe(4)
    expect(runtime.engine!.lives).toBe(4)
    standAt(runtime, 7)
    runtime.interact()
    expect(runtime.run!.ammo).toEqual([false])
    expect(runtime.engine!.ammo).toEqual([false])
  })
})
