// Old data that later versions must keep reading. The fixtures were captured
// on the flat tree before anything moved: three adventure save slots, the
// journey saved at the end of the labyrinth route, a journey and a room
// snapshot holding eight embers, the hive layers a room and a story are kept
// in, the worked example story, and four saved designer rows (one in the
// oldest key and gems shape). Each is restored and written out again, and the
// bytes must match. `GOLDEN_WRITE=1` recaptures (only in a commit that says why).

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readAdventureSave, writeAdventureSave } from './adventure-save.js'
import { Engine } from '../engine/engine.js'
import { SCROLL_CAP, SIM_DT } from '../engine/constants.js'
import { sanitizeLevel, type LevelDef } from '../rooms/room-format.js'
import { GOLDEN_WRITE } from '../places/golden-trace.test.js'
import { ROOMS, type RoomDef } from '../rooms/labyrinth-rooms.js'
import { LabyrinthJourney } from '../places/labyrinth-journey.js'
import { MOSSBACK_STORY } from '../places/mossback.story.js'
import type { PlaceStep } from '../places/place.js'
import { STORY_SEEDS, readStoryBundle } from '../places/story-addons.js'
import { STORY } from '../places/story.js'
import { SolomonTileSurface, type NativeTileLayer, type TileSurfaceCommitter, type TileSurfaceHistory } from './tile-surface.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURES = join(HERE, 'old-data.fixtures.json')
const ROUTE_JOURNEY = join(HERE, '..', 'places', 'old-data-journey.json')

interface Fixtures {
  adventure: Record<'v1' | 'v2' | 'v3', { input: unknown; rewritten: string }>
  journeyEightEmbers: { input: unknown; rewritten: string }
  snapshotEightEmbers: { room: string; input: unknown; rewritten: string }
  routeJourney: { rewritten: string }
  layers: { room: RoomDef; updates: { segments: string[]; layer: NativeTileLayer }[]; readRoom: string; readStories: string }
  mossback: { bytes: string; read: string }
  creations: { rows: unknown[]; sanitized: string[] }
}

// ── the payloads: real shapes as older versions wrote them ───────────────

/** A slot from the first save format: progress and island facts only. */
const SLOT_V1 = {
  version: 1,
  progress: { version: 1, relicIds: ['mira-dawn-triangle'], score: 1000, fairyCount: 0 },
  sockets: ['dawn-shrine:0'],
  met: ['mira'],
  solved: ['mira'],
  knowledge: [['triangle:0', 'The first point answers the sun. Set it into the Dawn shrine; Sunseed’s amber shelves hide two more points. Seek the central hexagon beyond the turning loft.']],
}

/** A slot from the second format, saved inside a labyrinth room with two caverns under way. */
const SLOT_V2 = {
  version: 2,
  journey: {
    version: 1,
    roomIds: ['sunseed-porch', 'sunseed-steps'],
    activeRoomId: 'sunseed-steps',
    rooms: [],
    progress: { version: 1, relicIds: ['elder-first-point', 'sunseed-point-1'], score: 2000, fairyCount: 0 },
    visited: ['sunseed-porch', 'sunseed-steps'],
    lastRooms: [['sunseed', 'sunseed-steps']],
    arrivalDoorId: 'return',
    stats: { score: 2000, lives: 3, fairyCount: 0, sealCount: 0, pageTime: false, pageSpace: false, ammo: [], ammoCap: 3 },
  },
  world: {
    version: 2, player: { x: 85.5, y: 111.5, facing: 'down' }, met: ['mira'], solved: ['mira'],
    journal: ['cache:court-cache', 'person:mira', 'triangle:0'], filledSockets: ['dawn-shrine:0'], wand: [], opened: ['court-cache'],
  },
  knowledge: [
    ['sunseed-point-1', 'The amber shelves lead to another point above the steps.'],
    ['wayfarer-cavern-cycle', 'First the rain wakes the seed. Then the sun warms its leaves. Last the bloom greets the traveller. Let the garden grow.'],
  ],
  dungeons: [
    [0, {
      version: 1, dungeonId: 'wayfarer-cavern', player: { x: 13.5, y: 6.5 }, readClues: ['cycle'], openGates: [],
      progress: [['cycle', ['rain']]],
      discovered: [['wayfarer-cavern-cycle', 'First the rain wakes the seed. Then the sun warms its leaves. Last the bloom greets the traveller. Let the garden grow.']],
      complete: false,
    }],
    [2, {
      version: 1, dungeonId: 'highland-cavern', player: { x: 42.5, y: 6.5 }, readClues: ['cycle', 'meaning'], openGates: ['cycle', 'meaning'],
      progress: [['cycle', ['dawn', 'noon', 'dusk']], ['meaning', ['hexagon']]],
      discovered: [['highland-cavern-cycle', 'Dawn opens the eye. Noon fills it with light. Dusk lets it rest. Give the gate one whole day.']],
      complete: true,
    }],
  ],
  location: { mode: 'room', dungeon: null },
}

/** A small room for the layer fixture: every kind of placement in one place. */
const LAYER_ROOM: RoomDef = {
  id: 'old-data-room', labyrinthId: 'old-data', depth: 0,
  level: {
    name: 'Old Data', cols: 5, rows: 4,
    tiles: [1, 1, 1, 1, 1, 1, 0, 2, 0, 1, 1, 0, 3, 0, 1, 1, 1, 1, 1, 1],
    player: { col: 1, row: 2 }, door: { col: 3, row: 2 },
    enemies: [{ col: 3, row: 1, kind: 'goblin', dir: -1 }],
    items: [{ col: 1, row: 1, kind: 'key' }, { col: 2, row: 1, kind: 'jewel', hidden: true, secret: true, deep: true, value: 5000 }],
    mirrors: [{ col: 2, row: 2, kind: 'saramandor' }], theme: 'verdant', lifeStart: 9000,
  },
  doors: [{ id: 'deeper', col: 3, row: 2, targetRoomId: 'old-data-vault', targetDoorId: 'back', requires: { kind: 'triangle', point: 1 } }],
  relics: [{ id: 'old-data-point', col: 1, row: 1, kind: 'triangle', point: 1, lore: 'kept' }],
  gates: [{ col: 2, row: 1, requires: { kind: 'hexagon' } }],
}

/** Four saved designer rows: a current one, one from before ids, the oldest
 *  key and gems shape, and one carrying secrets, a theme and the close-fight pieces. */
function creationRows(): unknown[] {
  const tiles = [1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1]
  return [
    {
      name: 'Saved', cols: 6, rows: 4, tiles, player: { col: 1, row: 2 }, door: { col: 4, row: 2 },
      enemies: [{ col: 3, row: 2, kind: 'neul', dir: -1 }], items: [{ col: 2, row: 1, kind: 'key' }],
      mirrors: [{ col: 4, row: 1, kind: 'demonhead' }], lifeStart: 10000,
      id: 'a'.repeat(64), savedAt: 1765000000000,
    },
    {
      name: 'Before ids', cols: 6, rows: 4, tiles, player: { col: 1, row: 2 }, door: { col: 4, row: 2 },
      enemies: [], items: [{ col: 3, row: 1, kind: 'bell' }, { col: 2, row: 2, kind: 'key' }], mirrors: [],
    },
    {
      name: 'Key and gems', cols: 6, rows: 4, tiles, player: { col: 1, row: 2 }, door: { col: 4, row: 2 },
      key: { col: 3, row: 2 }, gems: [{ col: 2, row: 1 }, { col: 3, row: 1 }], enemies: [{ col: 4, row: 1 }],
    },
    {
      name: 'Secrets', cols: 6, rows: 4, tiles, player: { col: 1, row: 2 }, door: { col: 4, row: 2 }, theme: 'crystal',
      enemies: [{ col: 3, row: 2, kind: 'gargoil', dir: 1 }],
      items: [
        { col: 2, row: 2, kind: 'key' }, { col: 3, row: 1, kind: 'treasure', hidden: true, secret: true, deep: true, value: 2000 },
        { col: 2, row: 1, kind: 'stele', gives: 'stand' }, { col: 4, row: 1, kind: 'barrier', needs: 'sling' },
      ],
      mirrors: [],
    },
  ]
}

// ── restoring and writing out again ──────────────────────────────────────

/** A journey restored from saved data, then exported again. */
function journeyAgain(saved: unknown, progress?: unknown): string {
  const journey = new LabyrinthJourney()
  if (progress !== undefined) journey.restoreProgress(progress)
  if (saved !== null && saved !== undefined) journey.restoreState(saved)
  return JSON.stringify(journey.exportState())
}

/** A save slot read, its journey restored, and the slot written again. */
function slotAgain(raw: unknown): string {
  const plan = readAdventureSave(raw, STORY)
  if (!plan) return 'refused'
  const journey = JSON.parse(journeyAgain(plan.journey, plan.progress)) as unknown
  return JSON.stringify(writeAdventureSave({
    journey, knowledge: plan.knowledge, path: plan.path as PlaceStep[], places: plan.places,
    carried: plan.carried, extra: plan.extra, revealed: plan.revealed ?? [], found: plan.found,
  }))
}

const copyLevel = (level: LevelDef): LevelDef => structuredClone(level)

/** A room snapshot restored into a fresh engine for its room, then exported again. */
function snapshotAgain(roomId: string, saved: unknown): string {
  const room = ROOMS.find(r => r.id === roomId)
  if (!room) return 'no room'
  const engine = new Engine({ ...copyLevel(room.level), interconnected: true })
  if (!engine.restoreState(saved)) return 'refused'
  return JSON.stringify(engine.exportState())
}

/** A content-addressed hive with a head per location, as the tile surface sees it. */
function nativeHive(): { surface: () => SolomonTileSurface; committer: TileSurfaceCommitter; writes: { segments: string[]; layer: NativeTileLayer }[] } {
  const pool = new Map<string, NativeTileLayer>()
  const heads = new Map<string, string>()
  const writes: { segments: string[]; layer: NativeTileLayer }[] = []
  const key = (segments: readonly string[]): string => segments.join('/')
  const put = (segments: readonly string[], layer: NativeTileLayer): string => {
    const sig = createHash('sha256').update(JSON.stringify(layer)).digest('hex')
    pool.set(sig, structuredClone(layer))
    heads.set(key(segments), sig)
    return sig
  }
  const read = (segments: readonly string[]): NativeTileLayer | undefined => pool.get(heads.get(key(segments)) ?? '')
  const history: TileSurfaceHistory = {
    sign: async lineage => key(lineage.explorerSegments()),
    currentLayerAt: async sig => structuredClone(pool.get(heads.get(sig) ?? '') ?? null),
    getLayerBySig: async sig => structuredClone(pool.get(sig) ?? null),
  }
  const committer: TileSurfaceCommitter = {
    importTree: async updates => {
      for (const update of updates) writes.push(structuredClone({ segments: [...update.segments], layer: update.layer }))
      const ordered = [...updates].sort((a, b) => b.segments.length - a.segments.length)
      for (const update of ordered) {
        const layer = { ...read(update.segments), ...update.layer }
        const sig = put(update.segments, layer)
        const parentSegments = update.segments.slice(0, -1)
        const parent = read(parentSegments) ?? { name: parentSegments.at(-1) ?? 'root' }
        const children = (parent.children ?? []).filter(childSig => pool.get(childSig)?.name !== layer.name)
        put(parentSegments, { ...parent, children: [...children, sig] })
      }
    },
  }
  put([], { name: 'root', children: [] })
  return { surface: () => new SolomonTileSurface({ history, committer, parentSegments: [] }), committer, writes }
}

/** A room and the stories written into an empty hive. */
async function layersWritten(room: RoomDef): Promise<{ segments: string[]; layer: NativeTileLayer }[]> {
  const hive = nativeHive()
  await hive.surface().ensureRoom(structuredClone(room))
  await hive.surface().ensureStories(STORY_SEEDS)
  return hive.writes
}

/** The room and stories read back from a hive holding exactly `updates`. */
async function layersRead(roomId: string, updates: { segments: string[]; layer: NativeTileLayer }[]): Promise<{ room: string; stories: string }> {
  const hive = nativeHive()
  for (const update of updates) await hive.committer.importTree([structuredClone(update)])
  const loaded = await hive.surface().readRoom(roomId)
  const stories = await hive.surface().readStories()
  return { room: JSON.stringify(loaded && { room: loaded.room, level: loaded.level }), stories: JSON.stringify(stories) }
}

// ── capture (GOLDEN_WRITE only) ──────────────────────────────────────────

/** A journey standing in its first room with eight embers held. */
function journeyWithEightEmbers(): { journey: unknown; room: string; snapshot: unknown } {
  const journey = new LabyrinthJourney()
  journey.restoreProgress({ version: 1, relicIds: ['mira-dawn-triangle'], score: 0, fairyCount: 0 })
  if (!journey.enterLabyrinth('sunseed')) throw new Error('the first labyrinth stayed shut')
  const engine = journey.engine!
  engine.ammoCap = SCROLL_CAP
  for (let i = 0; i < SCROLL_CAP; i++) engine.addAmmo(i % 2 === 0)
  for (let i = 0; i < 30; i++) journey.update(SIM_DT)
  return { journey: journey.exportState(), room: journey.room!.id, snapshot: engine.exportState() }
}

async function capture(): Promise<Fixtures> {
  const eight = journeyWithEightEmbers()
  const v2Plan = readAdventureSave(SLOT_V2, STORY)!
  const v3 = writeAdventureSave({
    journey: eight.journey, knowledge: v2Plan.knowledge, path: v2Plan.path as PlaceStep[], places: v2Plan.places,
    carried: [{ from: 'old-data', value: { kept: true } }], extra: [['later', { field: 'a newer version wrote this' }]],
    revealed: ['old-data:revealed'], found: ['old-data:found'],
  })
  const updates = await layersWritten(LAYER_ROOM)
  const read = await layersRead(LAYER_ROOM.id, updates)
  const rows = creationRows()
  const routeJourney = JSON.parse(readFileSync(ROUTE_JOURNEY, 'utf8')) as unknown
  return {
    adventure: {
      v1: { input: SLOT_V1, rewritten: slotAgain(SLOT_V1) },
      v2: { input: SLOT_V2, rewritten: slotAgain(SLOT_V2) },
      v3: { input: v3, rewritten: slotAgain(v3) },
    },
    journeyEightEmbers: { input: eight.journey, rewritten: journeyAgain(eight.journey) },
    snapshotEightEmbers: { room: eight.room, input: eight.snapshot, rewritten: snapshotAgain(eight.room, eight.snapshot) },
    routeJourney: { rewritten: journeyAgain(routeJourney) },
    layers: { room: LAYER_ROOM, updates, readRoom: read.room, readStories: read.stories },
    mossback: { bytes: JSON.stringify(MOSSBACK_STORY), read: JSON.stringify(readStoryBundle(MOSSBACK_STORY)) },
    creations: { rows, sanitized: rows.map(row => JSON.stringify(sanitizeLevel(row))) },
  }
}

// ── the checks ───────────────────────────────────────────────────────────

function fixtures(): Fixtures { return JSON.parse(readFileSync(FIXTURES, 'utf8')) as Fixtures }

describe('old data still reads and writes back byte for byte', () => {
  if (GOLDEN_WRITE) {
    it('captures the fixtures', async () => {
      writeFileSync(FIXTURES, `${JSON.stringify(await capture(), null, 1)}\n`)
    })
    return
  }

  it('reads the three save slot versions and writes them again unchanged', () => {
    const { adventure } = fixtures()
    for (const version of ['v1', 'v2', 'v3'] as const) {
      expect(slotAgain(adventure[version].input), version).toBe(adventure[version].rewritten)
    }
    expect(adventure.v3.rewritten).toBe(JSON.stringify(adventure.v3.input))
  })

  it('restores the journey saved at the end of the labyrinth route', () => {
    const saved = JSON.parse(readFileSync(ROUTE_JOURNEY, 'utf8')) as unknown
    expect(journeyAgain(saved)).toBe(fixtures().routeJourney.rewritten)
  })

  it('keeps eight embers in a journey and in a room snapshot', () => {
    const { journeyEightEmbers, snapshotEightEmbers } = fixtures()
    expect(journeyAgain(journeyEightEmbers.input)).toBe(journeyEightEmbers.rewritten)
    expect(snapshotAgain(snapshotEightEmbers.room, snapshotEightEmbers.input)).toBe(snapshotEightEmbers.rewritten)
    expect((snapshotEightEmbers.input as { runtime: { ammoCap: number } }).runtime.ammoCap).toBe(SCROLL_CAP)
  })

  it('writes and reads the room, square and story layers as they were', async () => {
    const { layers } = fixtures()
    expect(JSON.stringify(await layersWritten(layers.room))).toBe(JSON.stringify(layers.updates))
    const read = await layersRead(layers.room.id, layers.updates)
    expect(read.room).toBe(layers.readRoom)
    expect(read.stories).toBe(layers.readStories)
  })

  it('keeps the worked example story byte for byte', () => {
    const { mossback } = fixtures()
    expect(JSON.stringify(MOSSBACK_STORY)).toBe(mossback.bytes)
    expect(JSON.stringify(readStoryBundle(JSON.parse(mossback.bytes)))).toBe(mossback.read)
  })

  it('reads the four saved designer rows as it did', () => {
    const { creations } = fixtures()
    expect(creations.rows.map(row => JSON.stringify(sanitizeLevel(row)))).toEqual(creations.sanitized)
  })
})
