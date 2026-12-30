/** The world above the rooms: walking, conversation, knowledge, shrine
 * assembly and the wand. The model has no DOM or storage dependency;
 * inventory belongs to the journey. The world is an ISLAND that scrolls
 * continuously — there are no screens to flip between. Its land is derived
 * from ISLAND_DEF (island.ts); the people, entrances and brickwork below stand
 * on it. Play starts at an epicentre — the valley, the Brick Garden beside it
 * and Saltmere below — and the rest of the island is room to grow. */

import {
  VALLEY_COLS, VALLEY_ROWS, buildIsland, isWalkableTerrain, islandRegionAt, islandTerrainAt, stampWidth, terrainColor,
  type Island, type IslandDef, type IslandStamp, type IslandTerrain,
} from './island.js'
import type { EntranceLook, TreasureKind } from './look-words.js'
import { ISLAND_WAY_AREAS, ISLAND_WAY_DOORS } from './island-ways.js'
import {
  EMPTY_LIVING, LivingClock, LivingGround, LivingWorld, PERSON_SPEED, routePoint, rumourKey, secretKey,
  type Activity, type LivingContent, type LivingFacing, type LivingPresence, type LivingRoute, type LivingSecret,
} from './living-world.js'
import type { StoryWhen } from './story-when.js'

export type ShrineComponent = { kind: 'triangle'; point: number } | { kind: 'hexagon' } | { kind: 'star' }
export type WorldRelic = ShrineComponent & { id: string }
export interface WorldInput { up?: boolean; down?: boolean; left?: boolean; right?: boolean }
/** A reveal worth a moment's ceremony (M2's "one reveal mechanism for
 *  everything attained") — a shrine piece, a fresh chest. There is no
 *  GainScreen yet (that lands in Phase 2), so this is a forward-looking
 *  notification only: the view keeps showing its own dialog regardless. */
export interface WorldGainRequest {
  readonly id: string
  readonly title: string
  readonly subtitle: string
  readonly words: string
  readonly items?: readonly { readonly kind: TreasureKind; readonly name: string }[]
  readonly fresh: boolean
}
export interface WorldHooks {
  has(requirement: ShrineComponent): boolean
  grantRelic(relic: WorldRelic): unknown
  /** Whether this island entrance currently leads anywhere. A stand-in for
   *  the future `seatAt(STORY, 'island/<id>')` (Phase 3) — the shell answers
   *  true for every entrance it already wires (the three shrines, the two
   *  cave mouths) and false for one that has no place behind it yet (the
   *  chandler door, the Hollow Grove) until Phase 2/3 build it. */
  seat(id: string): boolean
  /** A portal — a completed push, or a click on its marker (M9) — is seated;
   *  the shell decides what opens. Replaces the old onEnter(labyrinthId) /
   *  onDungeon(levelIndex) split: `id` is the world's OWN entrance id
   *  ('dawn-shrine', 'wayfarer-cavern', 'chandler-door', 'valley-grove', …),
   *  never a destination id. */
  onEntrance(id: string): void
  /** Walk back through the physical arrival point to return to the parent. */
  onReturn?(): void
  /** Renamed from onJournal (2) A6.4 — opens the Items surface. */
  onTrial?(plot: string, night: boolean, won: () => void, patchSig?: string): void
  onItems?(): void
  onMessage?(message: string): void
  /** Whether a story condition holds for this traveller — what lets people
   *  say something new as the story moves. Absent = nothing later is said. */
  holds?(when: StoryWhen): boolean
  /** See WorldGainRequest. */
  gain?(request: WorldGainRequest): void
  /** Records that this entrance has been reached, for the future found-ledger
   *  (2) A9.1. Optional and unconsumed by anything yet — a notification only. */
  found?(id: string): void
  /** Reserved for the entrance-seed veil transition (Phase 3, (2) A2.6); not
   *  called by anything in this file yet. */
  seatSeed?(id: string): unknown
  /** The living world's members (places/living-world.ts): the people with a
   *  day of their own, the secrets, the stages places grow through and what
   *  chests hold the next time. Absent: a still world, as it always was. */
  living?: LivingContent
  /** The journey's one clock, shared by every world. Absent: this world keeps its own. */
  clock?: LivingClock
  /** What the traveller knows, across every world: a rumour heard, a secret
   *  found. Absent: this world remembers for itself, and saves it. */
  knows?(id: string): boolean
  learn?(id: string, text: string): void
}
/** Something that happened in the living world, for whoever is drawing it. */
export interface WorldNews {
  readonly kind: 'stage' | 'rumour' | 'secret'
  readonly title: string
  readonly text: string
}
/** One line of the secrets ledger: what the traveller knows of a secret of this world. */
export interface WorldSecretNote {
  readonly secret: LivingSecret
  readonly state: 'found' | 'rumoured' | 'unknown'
  /** What has been heard of it, each line with who said it. */
  readonly rumours: readonly string[]
}
export interface WorldPlace { id: string; name: string; x: number; y: number }
export interface WorldShrine extends WorldPlace {
  kind: 'shrine'; labyrinthId: string; subtitle: string; components: readonly ShrineComponent[]
}
/** Something a person can say once a point in the story holds. Listed in
 *  story order: the last one that holds is the furthest along. */
export interface WorldLater { readonly when: StoryWhen; readonly text: string }
export interface WorldPerson extends WorldPlace {
  kind: 'person'; role: string; color: string; clue: string; question: string
  answers: readonly string[]; correct: number; insight: string; retry: string; reward?: WorldRelic
  later?: readonly WorldLater[]
}
export interface WorldDungeon extends WorldPlace {
  kind: 'dungeon'; levelIndex: number; subtitle: string; clue: string
}
/** Someone who lives on the island. They talk; they ask nothing.
 *  `lines`/`later` remain the deterministic script — quest-gated reveals must
 *  never depend on a model remembering to say the right thing (see
 *  resident-chat.ts). `persona` is optional: a hand-written voice for the
 *  freeform chat layered on top; one left unset gets a persona derived from
 *  `role`/`lines`/`later` instead, so every resident talks in character. */
export interface WorldResident extends WorldPlace {
  kind: 'resident'; role: string; color: string; lines: readonly string[]
  later?: readonly WorldLater[]
  persona?: string
  /** Their temper, their aim and what they are doing this hour, kept current
   *  by the living world and added to whatever voice they speak in. */
  aside?: string
}
/** Ground laid out for a shrine nobody has built yet. A plot names no shrine:
 *  empty is a finished state, and a builder's shrine seats onto it later. */
export interface WorldPlot extends WorldPlace {
  kind: 'plot'; subtitle: string; clue: string
}
/** Something left for a curious traveller; opening it adds its lore and what it held to the journal. */
export interface WorldCache extends WorldPlace {
  kind: 'cache'; subtitle: string; lore: string; items: readonly { kind: TreasureKind; name: string }[]
}
export interface WorldSign extends WorldPlace {
  kind: 'sign'; subtitle: string; text: string
}
/** A house door: a portal like a shrine or cave mouth, but one that may lead
 *  nowhere yet (`hooks.seat` says so) — `empty` is what it says when pushed
 *  before something is seated behind it. */
export interface WorldDoor extends WorldPlace {
  kind: 'door'; subtitle: string; empty: string
  /** Drawn on the island when set. Absent: today's door, whose picture is the house it sits in. */
  readonly look?: EntranceLook
}
export type WorldEncounter = WorldShrine | WorldPerson | WorldDungeon | WorldResident | WorldPlot | WorldCache | WorldSign | WorldDoor
export type WorldAreaFacing = 'up' | 'down' | 'left' | 'right'
export interface WorldAreaLanding { readonly x: number; readonly y: number; readonly facing: WorldAreaFacing }
/** A region ON the island that is itself a place (§0.1) — the Hollow Grove is
 *  the first of these. Its footprint is blocked terrain (old trees you cannot
 *  simply walk through); the only ways in are its four landings, pushed from
 *  outside exactly like any other portal. */
export interface WorldArea {
  readonly kind: 'area'
  readonly id: string
  readonly name: string
  readonly subtitle: string
  readonly x: number
  readonly y: number
  readonly cells: readonly (readonly [col: number, row: number])[]
  readonly landings: Readonly<Record<'north' | 'south' | 'east' | 'west', WorldAreaLanding>>
  readonly empty: string
  /** How its edge is drawn. Absent: a grove, as every area has been. */
  readonly look?: 'grove' | 'trail'
}

/** A WORLD: one small definition from which a whole walkable place is
 *  derived — its ground (an `IslandDef`: towns, rivers, hills, woods), where
 *  a traveller comes in, and everything standing on it. The Sevenfold
 *  Valley is the first; a grove, a cave mouth, a painting or a found item
 *  can open onto another, and that one's entrances onto more — worlds all
 *  the way down, each small and dense rather than huge and empty (jwize,
 *  2026-09-22). Plain data, nothing computed, so a world can be signed,
 *  shared, and seated into an open entrance by a participant's own story. */
export interface WorldDefinition {
  /** The place id — /^[a-z0-9-]{1,64}$/. */
  readonly id: string
  readonly name: string
  readonly subtitle: string
  readonly island: IslandDef
  /** Where a traveller stands on coming down into this world. */
  readonly start: { readonly x: number; readonly y: number }
  readonly shrines: readonly WorldShrine[]
  readonly people: readonly WorldPerson[]
  readonly dungeons: readonly WorldDungeon[]
  readonly residents: readonly WorldResident[]
  readonly plots: readonly WorldPlot[]
  readonly caches: readonly WorldCache[]
  readonly signs: readonly WorldSign[]
  readonly doors: readonly WorldDoor[]
  readonly areas: readonly WorldArea[]
}
export type ShrineState = 'missing' | 'ready' | 'open'
/** What one cast of the wand changed; `seal` is true when a seal opened or closed with it. */
export interface WandChange { col: number; row: number; terrain: IslandTerrain; seal: boolean }
export interface WorldResult {
  ok: boolean; message: string; encounter?: WorldEncounter; wand?: WandChange
  /** True only the first time a cache is opened. */
  fresh?: boolean
  /** A secret this search just found. */
  secret?: LivingSecret
  /** The message tells of someone rather than being their own words. */
  told?: true
}
export interface WorldSnapshot {
  /** 2 = island coordinates. Version 1 saves hold valley-local coordinates. */
  version: 2
  player: { x: number; y: number; facing: 'up' | 'down' | 'left' | 'right' }
  met: string[]
  solved: string[]
  journal: string[]
  filledSockets: string[]
  /** Cells the wand changed, as `<place>:<col>,<row>` in that place's own coordinates. */
  wand: string[]
  opened: string[]
  /** The journey's clock, in seconds of play. */
  clock?: number
  /** How far each growing place had come when last seen: `[place, step]`, the longest unchanged first. */
  stages?: [string, number][]
  /** Lines already said once, oldest first. */
  said?: string[]
  /** What this world remembers for itself, when nothing above it does: `[id, text]`. */
  learned?: [string, string][]
}

/** The Brick Garden, one road east of the valley: a walled court whose seal
 *  gives way when all four rune plates hold bricks, a pond crossed by raising
 *  stones out of rune springs, and a cracked brick hiding a nook. */
const BRICK_GARDEN: IslandStamp = {
  id: 'brick-garden', name: 'The Brick Garden', col: 80, row: 108,
  map: [
    'TTTTTTTTTTTTTTTTTTTT',
    'T.........~~~~~~~..T',
    'T.WWWWWWW.~~~~PP~..T',
    'T.WrWPWrW.~~~~m~~..T',
    'T.WPPSPPW.~~mmm~~..T',
    'T.WPPPPPW.~~m~~~~..T',
    'T.WrPPPrW.~~m~~~~..T',
    'T.WPPPPPW.sssssss..T',
    'T.WWWBWWW...#......T',
    '####################',
    'T..........WWBWW...T',
    'T...........WPW....T',
    'T...........WWW....T',
    'TTTTTTTTTTTTTTTTTTTT',
  ],
  gates: [{ id: 'west', col: 0, row: 9 }, { id: 'east', col: 19, row: 9 }],
}
const gardenPoint = (col: number, row: number): { x: number; y: number } => ({ x: BRICK_GARDEN.col + col, y: BRICK_GARDEN.row + row })

export const ISLAND_DEF: IslandDef & { valley: NonNullable<IslandDef['valley']> } = {
  seed: 7,
  cols: 256,
  rows: 192,
  valley: { col: 52, row: 110, name: 'The Sevenfold Valley' },
  spine: { name: 'The Spine', points: [{ x: 118, y: 44 }, { x: 150, y: 56 }, { x: 182, y: 62 }, { x: 206, y: 86 }, { x: 212, y: 116 }] },
  forests: [{ x: 62, y: 76, r: 30 }, { x: 186, y: 132, r: 18 }],
  lakes: [{ x: 142, y: 114, r: 7 }],
  rivers: [
    [{ x: 150, y: 60 }, { x: 142, y: 84 }, { x: 142, y: 108 }],
    [{ x: 146, y: 120 }, { x: 160, y: 142 }, { x: 172, y: 176 }],
    [{ x: 206, y: 94 }, { x: 226, y: 104 }, { x: 246, y: 110 }],
    [{ x: 104, y: 50 }, { x: 88, y: 38 }, { x: 70, y: 20 }],
  ],
  towns: [
    { id: 'saltmere', name: 'Saltmere', x: 84, y: 142, plaza: { w: 10, h: 6 } },
    { id: 'lanternwick', name: 'Lanternwick', x: 74, y: 58, plaza: { w: 8, h: 6 } },
    { id: 'cinderreach', name: 'Cinderreach', x: 184, y: 96, plaza: { w: 10, h: 6 } },
  ],
  clearings: [
    { id: 'grove-plot', x: 50, y: 84, r: 4 },
    { id: 'lakeside-plot', x: 128, y: 106, r: 4 },
    { id: 'cliff-plot', x: 162, y: 42, r: 4 },
    { id: 'tidewater-plot', x: 150, y: 160, r: 4 },
  ],
  stamps: [BRICK_GARDEN],
  regions: [
    { name: 'Saltmere', x: 84, y: 142, r: 14 },
    { name: 'Lanternwick', x: 74, y: 58, r: 13 },
    { name: 'Cinderreach', x: 184, y: 96, r: 15 },
    { name: 'Whisperwood', x: 62, y: 76, r: 26 },
    { name: 'Mirror Lake', x: 138, y: 112, r: 14 },
    { name: 'The Tidewater Shore', x: 150, y: 162, r: 16 },
  ],
  roads: [
    ['valley-south', 'saltmere'], ['valley-north', 'lanternwick'], ['valley-east', 'brick-garden-west'],
    ['brick-garden-east', 'lakeside-plot'], ['lakeside-plot', 'cinderreach'], ['saltmere', 'tidewater-plot'],
    ['saltmere', 'lakeside-plot'], ['lanternwick', 'grove-plot'], ['lanternwick', 'cliff-plot'], ['cinderreach', 'cliff-plot'],
  ],
  wilds: 'The Wilds',
}

const built = new Map<IslandDef, Island>()
/** A world's ground, built on first use and kept — never at import: every
 *  hive loads this module and few open the game. */
export function islandOf(def: IslandDef): Island {
  let island = built.get(def)
  if (!island) built.set(def, island = buildIsland(def))
  return island
}
export function theIsland(): Island { return islandOf(ISLAND_DEF) }

export const WORLD_COLS = ISLAND_DEF.cols
export const WORLD_ROWS = ISLAND_DEF.rows
/** A position given in the Sevenfold Valley's own coordinates. */
export function valleyPoint(col: number, row: number): { x: number; y: number } {
  return { x: ISLAND_DEF.valley.col + col, y: ISLAND_DEF.valley.row + row }
}
export const WORLD_START: Readonly<{ x: number; y: number }> = valleyPoint(4, 12)
const REACH = 1.8
const SPEED = 4.2
/** How often a world looks at whether its places have grown. */
const STAGE_CHECK_SECONDS = 0.5
/** How much of the living world a save holds: the same bounds on write and on
 *  read. A family of members holds 256 at most. */
const SAID_MAX = 256, SAID_KEY_MAX = 160, LEARNED_MAX = 128, LEARNED_TEXT_MAX = 600, STAGES_MAX = 256, FINDS_MAX = 256
/** The most a save keeps for one place (hive/adventure-save.ts, `placeBytes`):
 *  anything larger is left out of it whole. */
const FACTS_MAX = 16384
/** How much faster than their usual walk someone catches up with their day after a talk. */
const CATCH_UP = 2
const LIVING_ID = /^[a-z][a-z0-9-]{1,31}$/
/** A find taken from a chest that filled again, as the opened set keeps it. */
const FIND_KEY = /^find:[a-z][a-z0-9-]{1,31}$/
const SEARCH_NOTHING = 'You search the ground. Nothing is hidden here, or nothing that shows itself now. People know things: ask them, and mind the hour.'
/** How deep each secret lies, in the words the ledger and the reveal use. */
export const TIER_WORDS: Readonly<Record<1 | 2 | 3 | 4, string>> = { 1: 'CLOSE AT HAND', 2: 'WELL HIDDEN', 3: 'DEEP', 4: 'ALL BUT LOST' }
/** A chest has to be stood at; a sign can be read from a step away. */
const REACH_OF: Readonly<Partial<Record<WorldEncounter['kind'], number>>> = { cache: 0.95, sign: 2.2 }
/** (2) A2.3 — a portal is pushed, not walked over: the same delay the
 *  chamber model's own portals use (`PUSH_DELAY` in the future chamber.ts). */
export const WORLD_PUSH_DELAY = 0.3
/** Once a portal is pushed (or found unseated), the player must move this
 *  far away before pressing into it arms again — mirrors chamber.ts's
 *  future `REARM_DISTANCE`, so "arriving never bounces" (2) A11.1 #3. */
const WORLD_REARM_DISTANCE = 0.75
/** The radius of the physical obstruction a portal presents — small enough
 *  that walking past one, rather than into it, never brushes it. */
const PORTAL_RADIUS = 0.42
/** How far to look for walkable ground when a portal opens under the player. */
const PORTAL_CLEARANCE = 3
/** seed()'s picture size — a comfortable stretch of ground, matching a
 *  chamber's own typical footprint order of magnitude. */
const WORLD_SEED_COLS = 24
const WORLD_SEED_ROWS = 14
const AWAY_FACING: Readonly<Record<WorldAreaFacing, WorldAreaFacing>> = { up: 'down', down: 'up', left: 'right', right: 'left' }
/** Facing → unit step. Exported as the world's own small navigation contract
 *  for the future IslandRuntime (Phase 3, (2) A2.6) to reuse, the way
 *  chamber.ts exports `MoveInput`/`Facing` for the same purpose. */
export const WorldNavigation: Readonly<Record<'up' | 'down' | 'left' | 'right', readonly [dx: number, dy: number]>> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
}
const WAND_CELLS: ReadonlySet<IslandTerrain> = new Set<IslandTerrain>(['crack', 'rune', 'spring'])
const WAND_MADE: Readonly<Partial<Record<IslandTerrain, IslandTerrain>>> = { crack: 'rubble', rune: 'laid', spring: 'stone' }
const WAND_WORDS: Readonly<Partial<Record<IslandTerrain, string>>> = {
  rubble: 'The cracked brick crumbles to rubble.',
  crack: 'The wand sets a cracked brick back in its place.',
  laid: 'A brick settles onto the rune plate.',
  rune: 'The brick lifts from the rune plate.',
  stone: 'A stepping stone rises out of the rune spring.',
  spring: 'The stone sinks back into the spring.',
}

export const RELIC_LORE: Readonly<Record<string, { title: string; text: string }>> = {
  'triangle:0': { title: 'Dawn wedge', text: 'The first wedge answers the sun. Set it into the Dawn shrine; Sunseed’s amber shelves hide two more wedges. Seek the heart cell beyond the turning loft.' },
  'triangle:1': { title: 'Tide wedge', text: 'Passages join places as well as depths. A door marked with the tide wedge reveals another part of the same labyrinth.' },
  'triangle:2': { title: 'Root wedge', text: 'Returning is part of discovery. A room you have visited may hold a passage that a later piece can open.' },
  'triangle:3': { title: 'Ember wedge', text: 'The fourth wedge belongs to the Pyramid’s hexagon. Its glow records your knowledge even after you place its image in a shrine.' },
  'triangle:4': { title: 'Wind wedge', text: 'The fifth wedge belongs to the Pyramid’s hexagon. Look across a room before changing its blocks; the way onward may be above you.' },
  'triangle:5': { title: 'Dusk wedge', text: 'The last wedge closes the outer ring. The six wedges still need the heart cell before the hexagon is whole.' },
  hexagon: { title: 'Heart cell', text: 'The hollow heart opens Tideglass alongside the Tide and Root wedges. Knowledge lives in its high shelves. Six wedges around this heart make the whole hexagon.' },
  star: { title: 'The Hexagon', text: 'Six wedges and their heart, set whole. Its knowledge opens the Pyramid shrine and the last hexagon-marked passages.' },
}

export const WORLD_SHRINES: readonly WorldShrine[] = [
  { kind: 'shrine', id: 'dawn-shrine', name: 'Dawn Shrine', subtitle: 'Sunseed · the first labyrinth', ...valleyPoint(8, 4), labyrinthId: 'sunseed', components: [{ kind: 'triangle', point: 0 }] },
  // (2) A2.2/D6 — moved off the valley's own walking lines; ids/names/components unchanged.
  { kind: 'shrine', id: 'tide-shrine', name: 'Tide Observatory', subtitle: 'Tideglass · connected depths', ...valleyPoint(18, 4), labyrinthId: 'tideglass', components: [{ kind: 'triangle', point: 1 }, { kind: 'triangle', point: 2 }, { kind: 'hexagon' }] },
  { kind: 'shrine', id: 'pyramid-shrine', name: 'Pyramid of Accord', subtitle: 'Make the hexagon whole to uncover its rooms', ...valleyPoint(22, 10), labyrinthId: 'starbloom', components: [...Array.from({ length: 6 }, (_, point) => ({ kind: 'triangle' as const, point })), { kind: 'hexagon' }] },
]

export const WORLD_PEOPLE: readonly WorldPerson[] = [
  {
    kind: 'person', id: 'mira', name: 'Mira', role: 'Keeper of beginnings', ...valleyPoint(5, 11), color: '#d589bf',
    clue: 'Mira shows a mosaic: six wedges around one small hexagon. “The stone marked DAWN faces the sunrise. Knowledge stays yours when you share it with a shrine.”',
    question: 'Which direction should the Dawn wedge face?', answers: ['West, toward sunset', 'East, toward sunrise', 'Down, into the earth'], correct: 1,
    retry: 'Read the inscription again: DAWN faces the sunrise. The sun rises in the east. Try again whenever you are ready.',
    insight: 'Yes: east, toward the sunrise. Take the Dawn wedge. Walk north to the Dawn Shrine and fill its matching socket. Every piece also records a clue in your journal.',
    reward: { id: 'mira-dawn-triangle', kind: 'triangle', point: 0 },
    later: [
      { when: { done: 'island/socket:dawn-shrine:0' }, text: 'The Dawn Shrine is open. Walk into it: Sunseed’s rooms hide two more wedges and the heart of the hexagon.' },
      { when: { has: { kind: 'hexagon' } }, text: 'You found the heart. Carry it, with the Tide and Root wedges, to the Tide Observatory on the high road east.' },
      { when: { has: { kind: 'star' } }, text: 'Six wedges and a heart: your hexagon is whole. The Pyramid of Accord on the valley’s east side is waiting for all seven.' },
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'You reached the heart of the pyramid. The valley feels awake. The caverns, Wenna’s door and the old grove still keep secrets of their own.' },
    ],
  },
  {
    kind: 'person', id: 'oren', name: 'Oren', role: 'Cartographer of depths', ...valleyPoint(12, 9), color: '#80bbd9',
    clue: 'Oren draws two rooms at different depths, linked by a pair of doors. “The return door leads back to the room you left. Your changes wait there for you.”',
    question: 'After finding a new piece at another depth, where might a new path appear?', answers: ['In a room I visited earlier', 'Only outside the labyrinth', 'Nowhere; doors work once'], correct: 0,
    retry: 'Oren taps the return arrow. A piece can open a matching object in a room you already know; returning is useful.',
    insight: 'Exactly. Doors connect the depths in both directions. Collect pieces, revisit the matching marks, and build a mental map of the rooms.',
    later: [
      { when: { has: { kind: 'hexagon' } }, text: 'Tideglass runs deeper than Sunseed. Look across each room before you move a single block.' },
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'Wayfarer Cavern goes three chambers down, and Highland Cavern deeper still. I have drawn their doors for years and never reached the bottom.' },
      { when: { knows: 'wayfarer-spring' }, text: 'You came back up from the Spring Heart! Tell me everything. I have the Cistern wrong on every map I own.' },
    ],
  },
  {
    kind: 'person', id: 'sela', name: 'Sela', role: 'Reader of the stars', ...valleyPoint(18, 12), color: '#e2b36f',
    clue: 'Sela lays out six wedges with an empty heart in the middle. “The ring is only part of the hexagon. Every chamber has a place in its pattern.”',
    question: 'What does the ring of six wedges still need to form the whole shrine?', answers: ['A seventh wedge', 'A heart cell', 'Another doorway'], correct: 1,
    retry: 'Look at the center of the pattern: the empty space has six sides. The heart cell completes the hexagon.',
    insight: 'The heart cell. Gather every wedge and the heart, then fill all seven sockets at the Pyramid. Your abilities remain yours after every placement.',
    later: [
      { when: { has: { kind: 'star' } }, text: 'I can see it on you: the whole hexagon. Seven sockets wait at the Pyramid of Accord. Fill every one, then walk in.' },
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'The pyramid’s heart answered you. Some nights now the stars over the valley look rearranged.' },
    ],
  },
]

export const WORLD_DUNGEONS: readonly WorldDungeon[] = [
  // (2) A2.2/D6 — moved off the valley's own walking lines; id/name/levelIndex unchanged.
  { kind: 'dungeon', id: 'wayfarer-cavern', name: 'Wayfarer Cavern', ...valleyPoint(10, 11), levelIndex: 0, subtitle: 'Three chambers, deeper each time', clue: 'A descent through the Wet Steps, the Cistern and the Spring Heart. Read its inscriptions, interpret the rune sequence, and open the way onward. Return to the world with what you have learned.' },
  { kind: 'dungeon', id: 'highland-cavern', name: 'Highland Cavern', ...valleyPoint(20, 4), levelIndex: 2, subtitle: 'A longer, three-chamber descent', clue: 'An optional descent through the Hall of Hours, the Six Roads and the Accord Sanctum. Search for inscriptions and gather the information that explains its rune gate.' },
]

/** (2) A4.1 — a house door: an island portal like a shrine or cave mouth, but
 *  one that may lead nowhere yet. Placed in front of the derived Saltmere
 *  house at (81,136), roof index 2, violet. */
export const WORLD_DOORS: readonly WorldDoor[] = [
  { kind: 'door', id: 'chandler-door', name: "Wenna's Door", x: 82, y: 138.45, subtitle: "A chandler's house", empty: 'The door is shut. Nobody has opened it from within yet.' },
  // The Tower: on open grass between the valley's tree ring and the Brick
  // Garden, off every road. Always last among the valley's own doors.
  { kind: 'door', id: 'solomons-kingdom-tower', name: 'The Tower', x: 77.5, y: 112.5, subtitle: 'Five worlds climb inside', look: 'tower', empty: 'The Tower door is shut. Nothing is built inside it yet.' },
]

/** (2) A4.1 — the Hollow Grove, the first area place (§0.1): a dense clump of
 *  old trees in the heart of the valley, entered by pushing through one of
 *  its four edges. */
export const WORLD_AREAS: readonly WorldArea[] = [
  {
    kind: 'area', id: 'valley-grove', name: 'A dense grove', subtitle: 'Old trees in the heart of the valley', x: 65.5, y: 113.5,
    cells: [[64, 112], [65, 112], [66, 112], [64, 113], [65, 113], [66, 113], [64, 114], [65, 114], [66, 114]],
    landings: {
      north: { x: 65.5, y: 111.5, facing: 'up' },
      south: { x: 65.5, y: 115.5, facing: 'down' },
      west: { x: 63.5, y: 113.5, facing: 'left' },
      east: { x: 67.5, y: 113.5, facing: 'right' },
    },
    empty: "The trees close ranks; there's no way through yet.",
  },
]

export const WORLD_RESIDENTS: readonly WorldResident[] = [
  {
    kind: 'resident', id: 'hollis', name: 'Hollis', role: 'Brickwarden of the Brick Garden', ...gardenPoint(10.5, 8.5), color: '#b77a4a',
    lines: [
      'The court’s cracked door is the first lesson. Face it and raise your wand: cracked brick crumbles, rune plates take a brick, rune springs raise a stone.',
      'Four plates, one seal. Lay a brick on every plate and the seal gives way.',
      'The wand you carry is the one the rooms below will ask of you. Practise here, where nothing bites.',
    ],
    later: [
      { when: { all: [{ done: 'island/cache:court-cache' }, { done: 'island/cache:pond-cache' }, { done: 'island/cache:nook-cache' }] }, text: 'Every coffer in my garden has opened for you. The old builders would have liked you.' },
    ],
  },
  {
    kind: 'resident', id: 'tamsin', name: 'Tamsin', role: 'Harbour keeper of Saltmere', x: 80, y: 140, color: '#c98f5a',
    lines: [
      'Welcome to Saltmere. The valley road brought you south; the coast road runs east to the Tidewater shore.',
      'On the Tidewater shore, duck and cast at the broken path. The old stones remember the sea.',
    ],
    later: [
      { when: { has: { kind: 'star' } }, text: 'Sailors swear something on the valley’s east side hums at night now. The Pyramid, they think.' },
      { when: { done: 'chandler-house' }, text: 'Wenna opened her door to you? She does not do that for just anyone.' },
    ],
  },
  {
    kind: 'resident', id: 'ode', name: 'Ode', role: 'Net mender', x: 87, y: 143, color: '#6fa3b8',
    lines: [
      'Rivers run down from the Spine. Wherever a road meets one, the old builders laid a bridge.',
      'Follow the north road past Mirror Lake and you will reach Cinderreach, under the mountains.',
    ],
  },
  {
    kind: 'resident', id: 'pell', name: 'Pell', role: 'Harbour child', x: 83, y: 140, color: '#e0c35c',
    lines: [
      'Have you been to the Brick Garden? Hollis lets me watch. The stones come up out of the water like fish.',
      'My grandmother says people from far away will come and build shrines here. I want to play every one.',
      "There's a new door on the chandler's house. Wenna hasn't opened it to visitors yet, but I've seen candlelight through the shutters.",
    ],
    later: [
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'Everyone says you woke the pyramid! When I grow up I am going to build a shrine on the Tidewater plot.' },
      { when: { done: 'chandler-cellar' }, text: "You went down Wenna's trapdoor! What was in the cellar? Candles? Treasure?" },
    ],
  },
  {
    kind: 'resident', id: 'brannoch', name: 'Brannoch', role: 'Lamplighter of Lanternwick', x: 71, y: 56, color: '#d8a24a',
    lines: [
      'Whisperwood swallows anyone who leaves the road. Keep to it and you will reach the old grove plot to the southwest.',
      'The road east runs toward the Spine and on to a cliffside plot where the wind never stops.',
    ],
    later: [
      { when: { done: 'hollow-grove' }, text: 'You found a way into the old grove in the valley. Those trees have not let anyone through in years.' },
    ],
  },
  {
    kind: 'resident', id: 'ilse', name: 'Ilse', role: 'Woodcarver', x: 76, y: 59, color: '#9c7bc4',
    lines: [
      'Every shrine was built by someone. A shrine is its own set of rooms, and whoever builds one decides the puzzles inside.',
      'The valley’s shrines lead down into labyrinths. Other shrines may lead somewhere else entirely.',
    ],
    later: [
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'Light two waystones and you can cross the island in a blink. Light all four and they’ll answer from anywhere.' },
    ],
  },
  {
    kind: 'resident', id: 'harl', name: 'Harl', role: 'Pass warden of Cinderreach', x: 180, y: 94, color: '#8fa0b3',
    lines: [
      'The north road climbs through the Spine. It is steep, but the pass stays open all year.',
      'Beyond the pass is a cliffside plot. I saw a key flash high above the western ledge.',
    ],
    later: [
      { when: { has: { kind: 'star' } }, text: 'Travellers crossing the pass talk about someone carrying a whole hexagon. Word travels fast in the mountains.' },
    ],
  },
  {
    kind: 'resident', id: 'veya', name: 'Veya', role: 'Smith', x: 187, y: 97, color: '#c46a4f',
    lines: [
      'Mountains are not walls. Roads find the low places; follow them and you will always cross.',
      'Rock you cannot walk over is still worth looking at. Every range hides something.',
    ],
    later: [
      { when: { knows: 'highland-accord' }, text: 'You climbed all the way down Highland Cavern? Those six roads have turned back better travellers than me.' },
    ],
  },
  {
    kind: 'resident', id: 'orrin', name: 'Orrin', role: 'Traveller', x: 183, y: 97, color: '#7fb07a',
    lines: [
      'I walked here from Saltmere without once losing sight of the road. The whole island is one long walk, if you let it be.',
      'North of the valley the forest is deep. East of here the rivers run down to the sea.',
    ],
    later: [
      { when: { done: 'labyrinth/arrival:starbloom' }, text: 'The whole island is one long walk, and you have walked most of it now.' },
    ],
  },
]

export const WORLD_PLOTS: readonly WorldPlot[] = [
  { kind: 'plot', id: 'grove-plot', name: 'Old Grove Plot', subtitle: 'Waystone trial', x: 50, y: 84, clue: 'Roots have grown over six foundation stones laid in a ring.' },
  { kind: 'plot', id: 'lakeside-plot', name: 'Lakeside Plot', subtitle: 'Waystone trial', x: 128, y: 106, clue: 'A flat terrace looks out over Mirror Lake. Its corner stones are already set.' },
  { kind: 'plot', id: 'cliff-plot', name: 'Cliffside Plot', subtitle: 'Waystone trial', x: 162, y: 42, clue: 'A wind-scoured shelf beyond the Spine, with a doorway cut into bare rock.' },
  { kind: 'plot', id: 'tidewater-plot', name: 'Tidewater Plot', subtitle: 'Waystone trial', x: 150, y: 160, clue: 'Salt-white stones mark a floor just above the tide line.' },
]

export const WORLD_CACHES: readonly WorldCache[] = [
  {
    kind: 'cache', id: 'court-cache', name: 'Brickwright’s Coffer', subtitle: 'Behind the court’s seal', ...gardenPoint(5.5, 3.5),
    lore: 'Four plates, four bricks. The seal listens for weight, not for keys. Whatever you lay down with the wand stays laid until you lift it again.',
    items: [{ kind: 'note', name: 'Brickwright’s note' }, { kind: 'coins', name: 'Old garden coins' }, { kind: 'gem', name: 'Amber brick-gem' }],
  },
  {
    kind: 'cache', id: 'pond-cache', name: 'Stone-Ferry Chest', subtitle: 'On the islet in the rune pond', ...gardenPoint(14.5, 2.5),
    lore: 'The stones you raised still stand behind you. In the rooms below, the same wand raises the floor you need to reach a door.',
    items: [{ kind: 'note', name: 'Ferryman’s note' }, { kind: 'feather', name: 'Heron feather' }],
  },
  {
    kind: 'cache', id: 'nook-cache', name: 'Hidden Nook', subtitle: 'Behind a cracked brick', ...gardenPoint(13.5, 11.5),
    lore: 'Some bricks are cracked on purpose. Builders leave them so a curious traveller will try the wand where nothing seems to invite it.',
    items: [{ kind: 'note', name: 'Builder’s scrap' }, { kind: 'gem', name: 'Violet rune-gem' }],
  },
]

export const WORLD_SIGNS: readonly WorldSign[] = [
  { kind: 'sign', id: 'valley-east-sign', name: 'Signpost', subtitle: 'At the valley’s east road', x: 77.5, y: 115.5, text: 'East: the Brick Garden, where the old builders’ wand-work still answers. South, by the valley’s lower road: Saltmere.' },
  { kind: 'sign', id: 'valley-south-sign', name: 'Signpost', subtitle: 'At the valley’s south road', x: 65.5, y: 127.5, text: 'South: Saltmere and the harbour. East of the valley: the Brick Garden.' },
  { kind: 'sign', id: 'garden-sign', name: 'Signpost', subtitle: 'The Brick Garden', ...gardenPoint(1.5, 10.5), text: 'THE BRICK GARDEN. Face a cracked brick, a rune plate or a rune spring and raise your wand (Z).' },
]

export const WORLD_ENCOUNTERS: readonly WorldEncounter[] = [
  ...WORLD_SHRINES, ...WORLD_PEOPLE, ...WORLD_DUNGEONS, ...WORLD_RESIDENTS, ...WORLD_PLOTS, ...WORLD_CACHES, ...WORLD_SIGNS, ...WORLD_DOORS,
  ...ISLAND_WAY_DOORS,
]

/** The first world: the island everything starts on. */
export const SEVENFOLD_VALLEY: WorldDefinition = {
  id: 'island', name: 'The Sevenfold Valley', subtitle: 'A walking island of shrines, caves and roads',
  island: ISLAND_DEF, start: WORLD_START,
  shrines: WORLD_SHRINES, people: WORLD_PEOPLE, dungeons: WORLD_DUNGEONS, residents: WORLD_RESIDENTS,
  plots: WORLD_PLOTS, caches: WORLD_CACHES, signs: WORLD_SIGNS,
  // The newer ways come after the Tower, so every older encounter keeps its place.
  doors: [...WORLD_DOORS, ...ISLAND_WAY_DOORS], areas: [...WORLD_AREAS, ...ISLAND_WAY_AREAS],
}

/** A world's whole ground, shrunk to a small map — what you see when you look
 *  into the thing that leads there, before you go in. */
export function worldMap(world: WorldDefinition, largest = 48): { readonly cols: number; readonly rows: number; readonly rgb: Uint8ClampedArray } {
  const island = islandOf(world.island)
  const step = Math.max(1, Math.ceil(Math.max(island.cols, island.rows) / largest))
  const cols = Math.ceil(island.cols / step), rows = Math.ceil(island.rows / step)
  const rgb = new Uint8ClampedArray(cols * rows * 3)
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const [r, g, b] = terrainColor(islandTerrainAt(island, col * step + (step >> 1), row * step + (step >> 1)))
    const at = (row * cols + col) * 3
    rgb[at] = r; rgb[at + 1] = g; rgb[at + 2] = b
  }
  return { cols, rows, rgb }
}

/** Everything standing in a world, in one list, in the order the island
 *  has always kept it. */
export function worldEncounters(world: WorldDefinition): readonly WorldEncounter[] {
  return [...world.shrines, ...world.people, ...world.dungeons, ...world.residents, ...world.plots, ...world.caches, ...world.signs, ...world.doors]
}

export function componentKey(component: ShrineComponent): string {
  return component.kind === 'triangle' ? `triangle:${component.point}` : component.kind
}
export function componentName(component: ShrineComponent): string {
  return RELIC_LORE[componentKey(component)]?.title ?? 'Unknown piece'
}

/** The island as built. A cell spans [col, col + 1). Wand changes are the model's. */
export function worldTerrain(col: number, row: number): IslandTerrain {
  return islandTerrainAt(theIsland(), col, row)
}

export class RpgOverworld {
  readonly player: { x: number; y: number; facing: 'up' | 'down' | 'left' | 'right' }
  readonly filledSockets = new Set<string>()
  readonly journal = new Set<string>()
  readonly met = new Set<string>()
  readonly solved = new Set<string>()
  readonly opened = new Set<string>()
  readonly hooks: WorldHooks
  readonly #talks = new Map<string, number>()
  readonly #heard = new Set<string>()
  /** Island cells the wand has changed. */
  readonly #changed = new Set<number>()
  readonly #stampCells = new Map<string, number[]>()
  /** (2) A2.3's push-probe state, one portal (or area) id at a time. */
  readonly #pressure = new Map<string, number>()
  readonly #disarmed = new Set<string>()
  readonly #disarmedAt = new Map<string, { x: number; y: number }>()
  #returnArmed = false
  readonly world: WorldDefinition
  /** The people, secrets, stages and finds of this world, read against the clock. */
  readonly living: LivingWorld
  readonly clock: LivingClock
  /** Things that just happened, for the view to show; it takes them with `takeNews`. */
  readonly #news: WorldNews[] = []
  /** Everyone who is ever in this world: its own residents, newcomers and visitors. */
  #residents: WorldResident[] = []
  #encounters: WorldEncounter[] = []
  /** `<world>/<resident>` for each resident standing here, and back. */
  readonly #whoOf = new Map<string, string>()
  readonly #idOf = new Map<string, string>()
  readonly #absent = new Set<string>()
  readonly #doing = new Map<string, { doing: Activity; facing: LivingFacing; moving: boolean; says: string }>()
  readonly #stageSeen = new Map<string, number>()
  readonly #learned = new Map<string, string>()
  /** Who is being spoken with: they stay where they stand. */
  #speaking: string | null = null
  /** Whoever a talk made late, and the way they are walking back to their day. */
  readonly #late = new Map<string, { readonly route: LivingRoute; walked: number } | null>()
  /** Seconds since the traveller last moved. */
  #still = 0
  #sinceStages = 0
  constructor(hooks: WorldHooks, world: WorldDefinition = SEVENFOLD_VALLEY) {
    this.hooks = hooks
    this.world = world
    this.clock = hooks.clock ?? new LivingClock()
    this.living = new LivingWorld(
      world.id, new LivingGround(islandOf(world.island), world.areas.flatMap(area => area.cells)), this.clock,
      { knows: id => this.knows(id), holds: when => this.hooks.holds?.(when) === true },
      hooks.living ?? EMPTY_LIVING,
    )
    // Someone a talk holds, or who is walking back from one, counts as standing where they are drawn.
    this.living.standing = who => {
      const id = this.#idOf.get(who)
      if (!id || (id !== this.#speaking && !this.#late.has(id)) || this.#absent.has(id)) return null
      const resident = this.#residents.find(candidate => candidate.id === id)
      return resident ? { x: resident.x, y: resident.y } : null
    }
    this.#people()
    this.player = { x: world.start.x, y: world.start.y, facing: 'down' }
    this.#walkPeople()
  }

  /** Everything standing in this world, in one list. */
  get encounters(): readonly WorldEncounter[] { return this.#encounters }

  /** Takes a new member set, as a gather admitted it. True when who stands
   *  in this world changed, and the view must draw them anew. */
  setLiving(content: LivingContent): boolean {
    const before = this.#drawnPeople()
    this.living.setContent(content)
    this.#people()
    this.#walkPeople()
    return before !== this.#drawnPeople()
  }

  /** Everything a view draws once per person: who they are, how they are
   *  named, and whether they have a day of their own to walk. */
  #drawnPeople(): string {
    return JSON.stringify(this.#residents.map(resident => [resident.id, resident.name, resident.role, resident.color, !!this.living.person(this.#whoOf.get(resident.id) ?? '')]))
  }

  /** The world's own residents, then whoever the living world brings: a
   *  newcomer who lives here, a visitor from another world. Each is this
   *  world's own copy, so walking one never moves a definition. */
  #people(): void {
    const residents: WorldResident[] = this.world.residents.map(resident => ({ ...resident }))
    const taken = new Set(worldEncounters(this.world).map(place => place.id))
    this.#whoOf.clear(); this.#idOf.clear()
    for (const resident of residents) { this.#whoOf.set(resident.id, `${this.world.id}/${resident.id}`); this.#idOf.set(`${this.world.id}/${resident.id}`, resident.id) }
    for (const person of this.living.persons) {
      if (this.#idOf.has(person.who)) continue
      const slash = person.who.indexOf('/')
      const home = person.who.slice(0, slash), own = person.who.slice(slash + 1)
      const id = home !== this.world.id && taken.has(own) ? `${home}-${own}` : own
      const here = person.stops.find(stop => stop.world === this.world.id)
      if (taken.has(id) || !here) continue
      taken.add(id)
      residents.push({ kind: 'resident', id, name: person.name, role: person.role, color: person.color, x: here.x, y: here.y, lines: [...person.lines] })
      this.#whoOf.set(id, person.who); this.#idOf.set(person.who, id)
    }
    // Someone being spoken with, or on their way from it, stays who and where they were.
    for (const before of this.#residents) {
      if (before.id !== this.#speaking && !this.#late.has(before.id)) continue
      const at = residents.findIndex(resident => resident.id === before.id)
      if (at >= 0) residents[at] = Object.assign(before, residents[at], { x: before.x, y: before.y })
    }
    this.#residents = residents
    const world = this.world
    this.#encounters = [...world.shrines, ...world.people, ...world.dungeons, ...residents, ...world.plots, ...world.caches, ...world.signs, ...world.doors]
  }

  /** Puts everyone with a day of their own where the clock has them. */
  #walkPeople(dt = 0): void {
    for (const presence of this.living.presences()) {
      const id = this.#idOf.get(presence.who)
      const resident = id ? this.#residents.find(candidate => candidate.id === id) : undefined
      if (!resident) continue
      if (resident.id === this.#speaking) {
        const now = this.#doing.get(resident.id)
        if (now?.moving) this.#doing.set(resident.id, { ...now, moving: false })
        continue
      }
      if (this.#late.has(resident.id) && this.#catchUp(resident, presence, dt)) continue
      if (presence.here) this.#absent.delete(resident.id); else this.#absent.add(resident.id)
      const moving = presence.here && presence.doing === 'walking' && (resident.x !== presence.x || resident.y !== presence.y)
      if (presence.here) { resident.x = presence.x; resident.y = presence.y }
      this.#doing.set(resident.id, { doing: presence.doing, facing: presence.facing, moving, says: presence.says })
    }
  }

  /** Walks someone a talk held up back to where the clock has them now. False
   *  once they are there, or their day has taken them to another world. */
  #catchUp(resident: WorldResident, presence: LivingPresence, dt: number): boolean {
    let leg = this.#late.get(resident.id) ?? null
    if (!presence.here || Math.hypot(presence.x - resident.x, presence.y - resident.y) <= 1) { this.#late.delete(resident.id); return false }
    // Their day may have moved on while they walked: then the rest of the way is a new one.
    if (!leg || leg.walked >= leg.route.length) this.#late.set(resident.id, leg = { route: this.living.ground.route(resident.x, resident.y, presence.x, presence.y), walked: 0 })
    leg.walked += dt * PERSON_SPEED * CATCH_UP
    const point = routePoint(leg.route, leg.walked)
    resident.x = point.x; resident.y = point.y
    this.#doing.set(resident.id, { doing: 'walking', facing: point.facing, moving: true, says: '' })
    return true
  }

  /** Says who is being spoken with. They stand where they are until it is
   *  someone else or nobody; then they walk back to where the clock has them. */
  speakingWith(id: string | null): void {
    if (id === this.#speaking) return
    if (this.#speaking !== null) this.#late.set(this.#speaking, null)
    if (id !== null) this.#late.delete(id)
    this.#speaking = id
  }

  /** Whether someone is in this world right now, and not away in another. */
  present(id: string): boolean { return !this.#absent.has(id) }
  /** What a resident is doing this moment; null for one with no day of their own. */
  doing(id: string): { readonly doing: Activity; readonly facing: LivingFacing; readonly moving: boolean; readonly says: string } | null {
    return this.#doing.get(id) ?? null
  }
  takeNews(): WorldNews[] { return this.#news.splice(0) }

  /** What the traveller knows: asked of whoever holds it for every world, else of this one. */
  knows(id: string): boolean { return this.hooks.knows ? this.hooks.knows(id) : this.#learned.has(id) }
  #learn(id: string, text: string): void {
    if (this.hooks.learn) this.hooks.learn(id, text)
    else if (!this.#learned.has(id)) this.#learned.set(id, text)
  }

  get island(): Island { return islandOf(this.world.island) }

  /** Coming down into this world: stand where it starts, facing in. */
  enterAtStart(): void {
    Object.assign(this.player, { x: this.world.start.x, y: this.world.start.y, facing: 'down' as const })
    this.#pressure.clear()
    this.#returnArmed = false
  }
  regionAt(): string { return islandRegionAt(this.island, this.player.x, this.player.y) }

  /** A cell as it is now: the island as built, with the wand's changes on top. */
  terrainAt(col: number, row: number): IslandTerrain {
    const land = this.island
    const built = islandTerrainAt(land, col, row)
    if (built === 'seal') return this.sealOpen(land.stampOf[row * land.cols + col] ?? -1) ? 'rubble' : 'seal'
    if (!WAND_CELLS.has(built) || !this.#changed.has(row * land.cols + col)) return built
    return WAND_MADE[built] ?? built
  }

  /** A place's seal stands until every rune plate in that place holds a brick. */
  sealOpen(stamp: number): boolean {
    const plates = this.#cellsOf(stamp, 'rune')
    return plates.length > 0 && plates.every(cell => this.#changed.has(cell))
  }

  sealCells(stamp: number): { col: number; row: number }[] {
    const { cols } = this.island
    return this.#cellsOf(stamp, 'seal').map(cell => ({ col: cell % cols, row: Math.floor(cell / cols) }))
  }

  /** Walled in on every side — a cache behind a seal or a cracked brick stays
   *  unseen until the wand opens a way to it. */
  enclosed(place: WorldPlace): boolean {
    const col = Math.floor(place.x), row = Math.floor(place.y)
    return [[0, -1], [0, 1], [-1, 0], [1, 0]].every(([dx, dy]) => !isWalkableTerrain(this.terrainAt(col + dx!, row + dy!)))
  }

  /** (2) A2.8 — a coarse picture of the ground around the traveller, for the
   *  veil and for entrance seeds: the same shape place.ts's future
   *  `PlaceSeed` will carry, using the same `terrainColor` the minimap
   *  already agrees with. Returned as plain data here since place.ts is not
   *  built in this phase. */
  seed(): { readonly cols: number; readonly rows: number; readonly rgb: Uint8ClampedArray } {
    const cols = WORLD_SEED_COLS, rows = WORLD_SEED_ROWS
    const rgb = new Uint8ClampedArray(cols * rows * 3)
    const originCol = Math.floor(this.player.x) - Math.floor(cols / 2)
    const originRow = Math.floor(this.player.y) - Math.floor(rows / 2)
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const [r, g, b] = terrainColor(this.terrainAt(originCol + col, originRow + row))
      const at = (row * cols + col) * 3
      rgb[at] = r; rgb[at + 1] = g; rgb[at + 2] = b
    }
    return { cols, rows, rgb }
  }

  /** (2) A2.6 — where the traveller reappears, returning from below through
   *  this entrance: a portal's own position, facing away from it; an area's
   *  nearest landing, facing the opposite way from its own approach facing. */
  land(entrance: string): void {
    const place = this.encounters.find(candidate => candidate.id === entrance)
    if (place) { Object.assign(this.player, { x: place.x, y: place.y, facing: 'down' as const }); this.#disarmPortal(entrance); return }
    const area = this.world.areas.find(candidate => candidate.id === entrance)
    if (!area) return
    const landing = Object.values(area.landings).sort((a, b) =>
      Math.hypot(this.player.x - a.x, this.player.y - a.y) - Math.hypot(this.player.x - b.x, this.player.y - b.y))[0]!
    Object.assign(this.player, { x: landing.x, y: landing.y, facing: AWAY_FACING[landing.facing] })
    this.#disarmPortal(area.id)
  }

  /** Landing on (or just entering) a portal must not re-fire it next frame —
   *  mirrors ChamberModel's own arrive()/land() disarm. */
  #disarmPortal(id: string): void {
    this.#pressure.delete(id)
    this.#disarmed.add(id)
    this.#disarmedAt.set(id, { x: this.player.x, y: this.player.y })
  }

  /** The cell the wand points at: the one in front of the cell you stand in. */
  wandTarget(): { col: number; row: number } {
    const [dx, dy] = WorldNavigation[this.player.facing]
    return { col: Math.floor(this.player.x) + dx, row: Math.floor(this.player.y) + dy }
  }
  canCast(): boolean {
    const { col, row } = this.wandTarget()
    return WAND_CELLS.has(islandTerrainAt(this.island, col, row))
  }

  cast(): WorldResult {
    const land = this.island
    const { col, row } = this.wandTarget()
    const built = islandTerrainAt(land, col, row)
    const made = WAND_MADE[built]
    if (!WAND_CELLS.has(built) || !made) return this.#result(false, 'The wand stirs, but only cracked bricks, rune plates and rune springs answer it.')
    const cell = row * land.cols + col, stamp = land.stampOf[cell] ?? -1
    const wasOpen = this.sealOpen(stamp)
    const making = !this.#changed.has(cell)
    const after = making ? made : built
    if (!isWalkableTerrain(after) && this.#overlaps(col, row)) return this.#result(false, 'Step back first: the wand will not close the cell you are standing in.')
    if (making) this.#changed.add(cell); else this.#changed.delete(cell)
    const open = this.sealOpen(stamp)
    if (wasOpen && !open && this.sealCells(stamp).some(seal => this.#overlaps(seal.col, seal.row))) {
      if (making) this.#changed.delete(cell); else this.#changed.add(cell)
      return this.#result(false, 'Step out of the doorway first: the seal would close on you.')
    }
    const message = open === wasOpen ? WAND_WORDS[after] ?? '' : open ? 'Every plate holds a brick. The seal dissolves.' : 'A plate is empty again, and the seal closes.'
    this.hooks.onMessage?.(message)
    return { ok: true, message, wand: { col, row, terrain: after, seal: open !== wasOpen } }
  }

  exportState(): WorldSnapshot {
    const finds = [...this.opened].filter(key => FIND_KEY.test(key)).slice(-FINDS_MAX)
    const stages = [...this.#stageSeen].slice(-STAGES_MAX)
    const said = [...this.#heard].slice(-SAID_MAX)
    const learned = [...this.#learned].slice(-LEARNED_MAX).map(([id, text]): [string, string] => [id, text.slice(0, LEARNED_TEXT_MAX)])
    const snapshot: WorldSnapshot = {
      version: 2, player: { ...this.player }, met: [...this.met].sort(), solved: [...this.solved].sort(),
      // A secret found is known, and saved as knowledge: nothing reads it back from the journal.
      journal: [...this.journal].filter(key => !key.startsWith('secret:')).sort(), filledSockets: [...this.filledSockets].sort(), wand: this.#wandKeys(),
      opened: [...[...this.opened].filter(key => !FIND_KEY.test(key)).sort(), ...finds],
      clock: Math.round(this.clock.seconds),
      stages, said, ...(this.hooks.learn ? {} : { learned }),
    }
    // Too large, and a save would leave this place out whole: what is only
    // remembered to keep from repeating it goes first, the oldest of it first.
    let over = JSON.stringify(snapshot).length - FACTS_MAX
    for (const list of [said, stages, ...(this.hooks.learn ? [] : [learned])] as unknown[][]) {
      while (over > 0 && list.length) over -= JSON.stringify(list.shift()).length + (list.length ? 1 : 0)
    }
    return snapshot
  }

  /** Inventory is restored by the journey first. Only owned components can
   *  reappear in a shrine; a different slot replaces every local collection. */
  restoreState(raw: unknown): void {
    Object.assign(this.player, { ...this.world.start, facing: 'down' })
    this.met.clear(); this.solved.clear(); this.journal.clear(); this.filledSockets.clear()
    this.opened.clear(); this.#talks.clear(); this.#changed.clear()
    this.#pressure.clear(); this.#disarmed.clear(); this.#disarmedAt.clear()
    this.#heard.clear(); this.#stageSeen.clear(); this.#learned.clear(); this.#news.length = 0; this.#still = 0
    this.#speaking = null; this.#late.clear()
    // Only the world a journey starts in sets the journey's clock; a world
    // inside it reads the same one.
    const owns = !this.hooks.clock || this.world === SEVENFOLD_VALLEY
    const blank = !raw || typeof raw !== 'object' || Array.isArray(raw)
      || ((raw as Record<string, unknown>)['version'] !== 1 && (raw as Record<string, unknown>)['version'] !== 2)
    if (owns) this.clock.reset(blank ? undefined : (raw as Record<string, unknown>)['clock'])
    this.#walkPeople()
    if (blank) return
    const saved = raw as Record<string, unknown>
    const version = saved['version']
    if (Array.isArray(saved['stages'])) for (const entry of (saved['stages'] as unknown[]).slice(-STAGES_MAX)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'number' && LIVING_ID.test(entry[0])) this.#stageSeen.set(entry[0], entry[1])
    }
    if (Array.isArray(saved['said'])) for (const key of (saved['said'] as unknown[]).slice(-SAID_MAX)) if (typeof key === 'string' && key.length <= SAID_KEY_MAX) this.#heard.add(key)
    if (!this.hooks.learn && Array.isArray(saved['learned'])) for (const entry of (saved['learned'] as unknown[]).slice(-LEARNED_MAX)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string' && entry[0].length <= 96) this.#learned.set(entry[0], entry[1].slice(0, LEARNED_TEXT_MAX))
    }
    if (Array.isArray(saved['opened'])) {
      const finds = (saved['opened'] as unknown[]).filter((key): key is string => typeof key === 'string' && FIND_KEY.test(key))
      for (const key of finds.slice(-FINDS_MAX)) this.opened.add(key)
    }
    const includes = (field: string, id: string): boolean => Array.isArray(saved[field]) && (saved[field] as unknown[]).includes(id)
    for (const person of this.world.people) {
      const solved = includes('solved', person.id) && (!person.reward || this.owns(person.reward))
      if (includes('met', person.id) || solved) {
        this.met.add(person.id)
        this.journal.add(`person:${person.id}`)
      }
      if (solved) this.solved.add(person.id)
    }
    for (const shrine of this.world.shrines) shrine.components.forEach((piece, index) => {
      const key = `${shrine.id}:${index}`
      if (includes('filledSockets', key) && this.owns(piece)) {
        this.filledSockets.add(key)
        this.journal.add(componentKey(piece))
      }
    })
    for (const key of Object.keys(RELIC_LORE)) {
      const piece: ShrineComponent = key.startsWith('triangle:')
        ? { kind: 'triangle', point: Number(key.slice('triangle:'.length)) }
        : { kind: key as 'hexagon' | 'star' }
      if (includes('journal', key) && this.owns(piece)) this.journal.add(key)
    }
    for (const cache of this.world.caches) {
      if (!includes('opened', cache.id)) continue
      this.opened.add(cache.id)
      this.journal.add(`cache:${cache.id}`)
    }
    const land = this.island
    if (Array.isArray(saved['wand'])) for (const key of saved['wand'] as unknown[]) {
      const match = typeof key === 'string' ? /^([a-z0-9-]+):(\d+),(\d+)$/.exec(key) : null
      const place = match ? land.def.stamps.find(candidate => candidate.id === match[1]) : undefined
      if (!match || !place) continue
      const col = Number(match[2]), row = Number(match[3])
      if (col >= stampWidth(place) || row >= place.map.length) continue
      if (WAND_CELLS.has(islandTerrainAt(land, place.col + col, place.row + row))) this.#changed.add((place.row + row) * land.cols + place.col + col)
    }
    const player = saved['player']
    if (player && typeof player === 'object' && !Array.isArray(player)) {
      const position = player as Record<string, unknown>
      let x = position['x'], y = position['y']
      const facing = position['facing']
      // A version 1 save was written on the one-screen valley, so its
      // coordinates are valley-local and only ever name a place inside it.
      if (version === 1 && typeof x === 'number' && typeof y === 'number') {
        const inside = x >= 0 && x < VALLEY_COLS && y >= 0 && y < VALLEY_ROWS
        const moved = valleyPoint(x, y)
        x = inside ? moved.x : NaN
        y = inside ? moved.y : NaN
      }
      if (typeof x === 'number' && typeof y === 'number' && this.#groundWalkable(x, y)) {
        // A portal may now occupy a saved position (including a position
        // saved at its center by older return handling). The player cannot
        // move from inside its collision radius, so resume on nearby ground.
        const blocking = this.#portalBlocking(x, y)
        const clear = blocking ? this.#clearOfPortals(x, y) : { x, y }
        if (clear) { this.player.x = clear.x; this.player.y = clear.y }
      }
      if (facing === 'up' || facing === 'down' || facing === 'left' || facing === 'right') this.player.facing = facing
    }
    // What already stands on loading is no news, even where the save had no room to say so.
    for (const standing of this.living.standings()) {
      if (standing.step > (this.#stageSeen.get(standing.place) ?? 0)) this.#see(standing.place, standing.step)
    }
  }

  walkable(x: number, y: number): boolean {
    return this.#groundWalkable(x, y) && !this.#portalBlocking(x, y)
  }

  /** The nearest walkable cell centre within PORTAL_CLEARANCE cells. */
  #clearOfPortals(x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null, bestDistance = Infinity
    for (let row = -PORTAL_CLEARANCE; row <= PORTAL_CLEARANCE; row++) for (let col = -PORTAL_CLEARANCE; col <= PORTAL_CLEARANCE; col++) {
      const cx = Math.floor(x) + col + 0.5, cy = Math.floor(y) + row + 0.5
      const distance = Math.hypot(cx - x, cy - y)
      if (distance < bestDistance && this.walkable(cx, cy)) { best = { x: cx, y: cy }; bestDistance = distance }
    }
    return best
  }

  #clearPlayerFromPortal(): void {
    const { x, y, facing } = this.player
    if (!this.#portalBlocking(x, y)) return
    // Prefer the side the player walked in from. Keep their line of travel
    // if stepping back along it clears the portal and the surrounding ground.
    const [dx, dy] = WorldNavigation[facing]
    const back = { x: x - dx * (PORTAL_RADIUS + 0.25), y: y - dy * (PORTAL_RADIUS + 0.25) }
    const landing = this.walkable(back.x, back.y) ? back : this.#clearOfPortals(x, y)
    if (landing) Object.assign(this.player, landing)
  }

  /** Terrain alone, no portal — what a resumed position is checked against
   *  (below): a portal opening around you must never itself evict a
   *  position you already validly stood at, mirroring chamber.ts's own
   *  "a saved position on a now-solid portal cell falls back" precedent. */
  #groundWalkable(x: number, y: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false
    for (const ox of [-0.2, 0.2]) for (const oy of [-0.2, 0.2]) {
      if (!isWalkableTerrain(this.terrainAt(Math.floor(x + ox), Math.floor(y + oy)))) return false
    }
    return true
  }

  /** Same four-corner sensitivity as the terrain check above, so a refused
   *  step and "what refused it" always agree on the same portal. */
  #portalBlocking(x: number, y: number): string | null {
    for (const ox of [-0.2, 0.2]) for (const oy of [-0.2, 0.2]) {
      const id = this.#blockedByPortal(x + ox, y + oy)
      if (id) return id
    }
    return null
  }

  /** A doorway is only ever passed through (M9/M14): every cave mouth and
   *  door, and a shrine once it is open — a not-yet-open shrine stays an
   *  E-target for filling its sockets. */
  #isDoorway(place: WorldEncounter): boolean {
    if (place.kind === 'dungeon' || place.kind === 'door') return true
    return place.kind === 'shrine' && this.shrineStatus(place.id) === 'open'
  }

  /** What leads in. Being an entrance is a mark, never a kind (jwize,
   *  2026-09-22: "whatever you decide becomes an entrance becomes an
   *  entrance" — a picture on a wall you look into and then walk into, the
   *  side of a cliff, a whole mountain). A doorway always leads in, even
   *  before anything is made behind it (it says so); ANY other thing leads in
   *  the moment a story seats a place behind it, and keeps its own verb. A
   *  shrine keeps its own gate: it opens when its sockets are full, whatever
   *  is seated below it. */
  #leadsIn(place: WorldEncounter): boolean {
    if (place.kind === 'shrine') return this.#isDoorway(place)
    return this.#isDoorway(place) || this.hooks.seat(place.id)
  }

  /** E has something of its own to do here: talk, open, look, assemble. */
  #actsOn(place: WorldEncounter): boolean {
    return place.kind === 'person' || place.kind === 'resident' || place.kind === 'cache' || place.kind === 'plot'
      || (place.kind === 'shrine' && !this.#isDoorway(place))
  }

  #tagline(place: WorldEncounter): string {
    return place.kind === 'person' || place.kind === 'resident' ? place.role : place.subtitle
  }

  /** The portal (or area) whose physical obstruction covers this exact
   *  point, if any — used both to refuse a step and to know what is being
   *  pushed against. */
  #blockedByPortal(x: number, y: number): string | null {
    for (const place of this.encounters) {
      // Someone away in another world is not standing in the way of anything.
      if (!this.#absent.has(place.id) && this.#leadsIn(place) && Math.hypot(x - place.x, y - place.y) < PORTAL_RADIUS) return place.id
    }
    const col = Math.floor(x), row = Math.floor(y)
    for (const area of this.world.areas) if (area.cells.some(([c, r]) => c === col && r === row)) return area.id
    return null
  }

  /** Returns the outcome the instant a push (or a settled approach to an
   *  unseated one) completes this frame, else null — most frames, null. */
  update(dt: number, input: WorldInput = {}): WorldResult | null {
    if (!Number.isFinite(dt) || dt <= 0) return null
    this.#live(Math.min(dt, 0.25))
    let dx = Number(!!input.right) - Number(!!input.left)
    let dy = Number(!!input.down) - Number(!!input.up)
    this.#still = dx || dy ? 0 : this.#still + Math.min(dt, 0.25)
    if (!dx && !dy) return this.#stepPush(dt, null)
    // A portal can become solid while the player is already standing on it.
    this.#clearPlayerFromPortal()
    this.player.facing = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down'
    const scale = SPEED * Math.min(dt, 0.25) / Math.hypot(dx, dy)
    dx *= scale; dy *= scale
    // Small collision steps prevent a dropped frame from crossing a lake edge.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.15))
    let pushed: string | null = null
    for (let i = 0; i < steps; i++) {
      const nx = this.player.x + dx / steps
      if (this.walkable(nx, this.player.y)) this.player.x = nx
      else pushed = this.#portalBlocking(nx, this.player.y) ?? pushed
      const ny = this.player.y + dy / steps
      if (this.walkable(this.player.x, ny)) this.player.y = ny
      else pushed = this.#portalBlocking(this.player.x, ny) ?? pushed
    }
    const pushedResult = this.#stepPush(dt, pushed)
    if (pushedResult || !this.hooks.onReturn) return pushedResult
    const fromArrival = Math.hypot(this.player.x - this.world.start.x, this.player.y - this.world.start.y)
    if (!this.#returnArmed && fromArrival > 1.25) this.#returnArmed = true
    else if (this.#returnArmed && fromArrival <= 0.7) {
      this.#returnArmed = false
      // Something heard of lies where the traveller came in and would give
      // itself up to whoever stopped here now: the way out waits for it.
      // Walking off and back leaves as ever, and so does the menu.
      if (this.#heldHere()) return null
      this.hooks.onReturn()
      return this.#result(true, 'Returning through the entrance.')
    }
    return null
  }

  /** One step of the world itself: the clock, where everyone is, the trail
   *  underfoot, and any place that has grown since it was last looked at. */
  #live(dt: number): void {
    this.clock.advance(dt)
    this.#walkPeople(dt)
    this.living.track(this.player.x, this.player.y)
    this.#sinceStages += dt
    if (this.#sinceStages < STAGE_CHECK_SECONDS) return
    this.#sinceStages = 0
    for (const standing of this.living.standings()) {
      const seen = this.#stageSeen.get(standing.place) ?? 0
      if (standing.step <= seen) continue
      this.#see(standing.place, standing.step)
      // A place may come more than one step at once: each has its own arrival, lowest first.
      for (const stage of this.living.reached()) {
        if (stage.place !== standing.place || stage.step <= seen) continue
        this.#news.push({ kind: 'stage', title: stage.name, text: stage.arrives })
        this.hooks.onMessage?.(stage.arrives)
      }
    }
  }
  /** Remembers how far a place has come, the latest to change kept last. */
  #see(place: string, step: number): void { this.#stageSeen.delete(place); this.#stageSeen.set(place, step) }

  /** Seconds the traveller has stood without moving. */
  get still(): number { return this.#still }

  /** Looks for whatever is hidden where the traveller stands: what E does on
   *  open ground. A secret gives itself up only when everything it asks for
   *  holds; on the spot of one heard of, the ground says something is near. */
  search(): WorldResult {
    if (!this.living.secrets.length) return this.#result(false, 'Explore the world. Walk close to a person, shrine or cavern and press E to interact.')
    const outcome = this.living.search(this.player.x, this.player.y, this.#still)
    if (outcome.kind === 'close') return this.#result(false, outcome.secret.close)
    if (outcome.kind === 'nothing') return this.#result(false, SEARCH_NOTHING)
    const secret = outcome.secret
    this.#learn(secretKey(secret.id), `${secret.name}. ${secret.found.words}`)
    this.journal.add(`secret:${secret.id}`)
    this.#news.push({ kind: 'secret', title: secret.name, text: secret.found.words })
    this.hooks.gain?.({ id: `secret:${secret.id}`, title: secret.name, subtitle: `A SECRET · ${TIER_WORDS[secret.tier]}`, words: secret.found.words, items: secret.found.items, fresh: true })
    this.hooks.onMessage?.(secret.name)
    return { ok: true, message: secret.name, secret }
  }

  /** True when a search on this spot would find something, were the traveller to stand as long as it asks. */
  #heldHere(): boolean {
    return this.living.secrets.length > 0 && this.living.search(this.player.x, this.player.y, Infinity).kind === 'found'
  }

  /** The secret that would give itself up to a search on this spot, this moment. */
  #ready(): LivingSecret | null {
    if (!this.living.secrets.length) return null
    const outcome = this.living.search(this.player.x, this.player.y, this.#still)
    return outcome.kind === 'found' ? outcome.secret : null
  }

  /** What the traveller knows of each secret of this world, hardest last. */
  secretNotes(): WorldSecretNote[] {
    const nameOf = (who: string): string => this.living.content.persons.find(person => person.who === who)?.name
      ?? this.#residents.find(resident => this.#whoOf.get(resident.id) === who)?.name ?? who.slice(who.indexOf('/') + 1)
    return [...this.living.secrets].sort((a, b) => a.tier - b.tier || (a.id < b.id ? -1 : 1)).map(secret => {
      const rumours = secret.hints.flatMap((hint, index) => this.knows(rumourKey(secret.id, index)) ? [`${nameOf(hint.by)}: ${hint.text}`] : [])
      return { secret, state: this.living.found(secret) ? 'found' : rumours.length ? 'rumoured' : 'unknown', rumours }
    })
  }

  /** A chest holds something: never opened, or filled again since. */
  cacheFull(cache: WorldCache): boolean { return !this.opened.has(cache.id) || this.#waiting(cache) !== null }
  #waiting(cache: WorldCache) { return this.living.find(cache.id, this.opened.has(cache.id), id => this.opened.has(`find:${id}`)) }

  /** (2) A2.3's refused-substep push detector, carried over to the island's
   *  continuous ground: a sustained refusal against the same portal for
   *  WORLD_PUSH_DELAY completes it; releasing or turning resets the count. */
  #stepPush(dt: number, pushed: string | null): WorldResult | null {
    if (pushed) { for (const id of this.#pressure.keys()) if (id !== pushed) this.#pressure.delete(id) }
    else this.#pressure.clear()
    for (const [id, at] of this.#disarmedAt) {
      if (Math.hypot(this.player.x - at.x, this.player.y - at.y) >= WORLD_REARM_DISTANCE) { this.#disarmed.delete(id); this.#disarmedAt.delete(id) }
    }
    if (!pushed || this.#disarmed.has(pushed)) return null
    const next = (this.#pressure.get(pushed) ?? 0) + dt
    if (next < WORLD_PUSH_DELAY) { this.#pressure.set(pushed, next); return null }
    this.#pressure.delete(pushed)
    this.#disarmed.add(pushed)
    this.#disarmedAt.set(pushed, { x: this.player.x, y: this.player.y })
    const area = this.world.areas.find(candidate => candidate.id === pushed)
    return area ? this.enterArea(area.id) : this.enter(pushed)
  }

  near(encounter: WorldEncounter): boolean {
    if (this.#absent.has(encounter.id)) return false
    return Math.hypot(this.player.x - encounter.x, this.player.y - encounter.y) <= (REACH_OF[encounter.kind] ?? REACH)
  }
  /** The closest place E acts on. Signs are read by walking up to them,
   *  never by pressing E; a doorway (M9/M14) is never returned here — it is
   *  pushed or clicked, never E'd. A thing that also leads in keeps its verb. */
  nearest(): WorldEncounter | undefined {
    return this.encounters.filter(place => this.#actsOn(place) && this.near(place)).sort((a, b) =>
      Math.hypot(this.player.x - a.x, this.player.y - a.y) - Math.hypot(this.player.x - b.x, this.player.y - b.y))[0]
  }
  interact(targetId?: string): WorldResult {
    // What is hidden here, at its hour, comes before whoever happens to stand beside it.
    if (targetId === undefined && this.#ready()) return this.search()
    const encounter = targetId ? this.encounters.find(place => place.id === targetId) : this.nearest()
    if (!encounter) return this.search()
    // An empty plot has little to say: on the spot of something heard of, the ground speaks instead.
    if (targetId === undefined && encounter.kind === 'plot' && !this.#leadsIn(encounter)
      && this.living.search(this.player.x, this.player.y, this.#still).kind === 'close') return this.search()
    // An explicit target (a click on a marker) treats a portal like a
    // completed push (M9); E-with-no-target never reaches one, since
    // nearest() already excludes every portal kind.
    if (targetId !== undefined && this.#leadsIn(encounter) && !this.#actsOn(encounter)) return this.enter(encounter.id)
    if (!this.near(encounter)) return this.#result(false, `Walk closer to ${encounter.name} to interact.`)
    if (encounter.kind === 'person') {
      this.met.add(encounter.id)
      this.journal.add(`person:${encounter.id}`)
    }
    if (encounter.kind === 'cache') {
      // A chest opened before may have been filled again since.
      const find = this.#waiting(encounter)
      if (find) {
        this.opened.add(`find:${find.id}`)
        const filled: WorldCache = { ...encounter, name: find.name, subtitle: `${encounter.name}, filled again`, lore: find.lore, items: find.items }
        this.hooks.gain?.({ id: `find:${find.id}`, title: find.name, subtitle: filled.subtitle, words: find.lore, items: find.items, fresh: true })
        return { ok: true, message: find.name, encounter: filled, fresh: true }
      }
      const fresh = !this.opened.has(encounter.id)
      this.opened.add(encounter.id)
      this.journal.add(`cache:${encounter.id}`)
      if (fresh) this.hooks.gain?.({ id: `cache:${encounter.id}`, title: encounter.name, subtitle: encounter.subtitle, words: encounter.lore, items: encounter.items, fresh: true })
      return { ok: true, message: encounter.name, encounter, fresh }
    }
    return { ok: true, message: encounter.name, encounter }
  }
  /** The bubble beside whatever E would act on or push through right now
   *  (M9): an act cue names its verb, a tag cue only names the destination. */
  cue(): { readonly id: string; readonly x: number; readonly y: number; readonly words: string; readonly action: 'act' | 'tag'; readonly leadsIn: boolean } | null {
    // Everything a secret asks for holds, here and now: the ground says so first.
    const ready = this.#ready()
    if (ready) return { id: `secret:${ready.id}`, x: ready.x, y: ready.y, words: `Something is here · E to ${ready.verb}`, action: 'act', leadsIn: false }
    const target = this.nearest()
    if (target) {
      const leadsIn = this.#leadsIn(target)
      // Someone busy is named with what they are busy at.
      const doing = target.kind === 'resident' ? this.doing(target.id)?.doing : undefined
      const busy = doing && doing !== 'idle' && doing !== 'walking' ? `, ${doing}` : ''
      return { id: target.id, x: target.x, y: target.y, words: `${target.name}${busy} · E to ${this.#actVerb(target)}${leadsIn ? ' · or walk in' : ''}`, action: 'act', leadsIn }
    }
    const portal = this.encounters.filter(place => this.#leadsIn(place) && this.near(place))
      .sort((a, b) => this.#distance(a) - this.#distance(b))[0]
    if (portal) return { id: portal.id, x: portal.x, y: portal.y, words: `${portal.name} · ${this.#tagline(portal)}`, action: 'tag', leadsIn: true }
    let nearestLanding: { area: WorldArea; landing: WorldAreaLanding } | null = null, best = Infinity
    for (const area of this.world.areas) for (const landing of Object.values(area.landings)) {
      const d = Math.hypot(this.player.x - landing.x, this.player.y - landing.y)
      if (d <= REACH && d < best) { best = d; nearestLanding = { area, landing } }
    }
    if (nearestLanding) return { id: nearestLanding.area.id, x: nearestLanding.landing.x, y: nearestLanding.landing.y, words: `${nearestLanding.area.name} · ${nearestLanding.area.subtitle}`, action: 'tag', leadsIn: true }
    // Something heard of, on its spot, at its hour: the ground says so.
    const glint = this.living.glints().find(secret => Math.hypot(this.player.x - secret.x, this.player.y - secret.y) <= secret.reach)
    if (glint) return { id: `secret:${glint.id}`, x: glint.x, y: glint.y, words: `Something is here · E to ${glint.verb}`, action: 'act', leadsIn: false }
    return null
  }
  #distance(place: WorldPlace): number { return Math.hypot(this.player.x - place.x, this.player.y - place.y) }
  #actVerb(target: WorldEncounter): string {
    return target.kind === 'person' || target.kind === 'resident' ? 'talk'
      : target.kind === 'plot' ? 'look'
        : target.kind === 'cache' ? (this.cacheFull(target) ? 'open' : 'read again')
          : 'assemble'
  }
  answer(npcId: string, choiceIndex: number): WorldResult {
    const person = this.world.people.find(npc => npc.id === npcId)
    if (!person || !this.near(person)) return this.#result(false, 'Walk closer to speak with them.')
    this.met.add(person.id); this.journal.add(`person:${person.id}`)
    if (choiceIndex !== person.correct) return this.#result(false, person.retry)
    this.solved.add(person.id)
    if (person.reward) {
      const key = componentKey(person.reward)
      if (!this.hooks.has(person.reward)) {
        this.hooks.grantRelic(person.reward)
        this.hooks.gain?.({ id: key, title: componentName(person.reward), subtitle: 'A PERMANENT ABILITY', words: RELIC_LORE[key]?.text ?? person.insight, fresh: true })
      }
      this.journal.add(key)
    }
    return this.#result(true, person.insight)
  }
  /** A resident's next line. Something new is said first, once: a turn in
   *  the story, a stage their place has reached, a rumour they will let slip
   *  right now, word of a secret someone found. Then they cycle through
   *  everything they know by now, with what they are doing this hour. */
  talk(residentId: string): WorldResult {
    const resident = this.#residents.find(candidate => candidate.id === residentId)
    const who = (resident && this.#whoOf.get(resident.id)) ?? ''
    const now = resident && this.#doing.get(resident.id)
    const person = this.living.person(who)
    if (resident && person) resident.aside = `${person.temper} What you want: ${person.wants}${now ? ` Right now you are ${now.doing}.` : ''}`
    if (!resident || (resident.id !== this.#speaking && !this.near(resident))) return this.#result(false, 'Walk closer to speak with them.')
    const say = (key: string, text: string): WorldResult => { this.#heard.add(key); return { ok: true, message: text, encounter: resident } }
    const later = (resident.later ?? []).map((line, index) => ({ line, key: `${resident.id}:${index}` }))
      .filter(({ line }) => this.hooks.holds?.(line.when) === true)
    const fresh = [...later].reverse().find(({ key }) => !this.#heard.has(key))
    if (fresh) return say(fresh.key, fresh.line.text)
    const staged = this.living.stageLines(who)
    const stage = staged.find(line => !this.#heard.has(line.key))
    if (stage) return say(stage.key, stage.text)
    const rumours = this.living.rumours(who)
    const rumour = rumours.find(candidate => !this.knows(candidate.key))
    if (rumour) {
      this.#learn(rumour.key, `${resident.name}: ${rumour.text}`)
      // The rumour never names what it is about: that is for whoever finds it.
      this.#news.push({ kind: 'rumour', title: `${resident.name} let something slip`, text: rumour.text })
      return say(rumour.key, rumour.text)
    }
    const gossip = this.living.gossip(who, this.#residents.map(candidate => this.#whoOf.get(candidate.id) ?? ''))
    const word = gossip.find(line => !this.#heard.has(`${resident.id}:${line.key}`))
    if (word) return say(`${resident.id}:${word.key}`, word.text)
    const known = [
      ...(now?.says ? [now.says] : []), ...resident.lines, ...later.map(({ line }) => line.text),
      ...staged.map(line => line.text), ...rumours.map(line => line.text), ...gossip.map(line => line.text),
    ]
    const turn = this.#talks.get(resident.id) ?? 0
    this.#talks.set(resident.id, turn + 1)
    const line = known[turn % known.length]
    if (line) return { ok: true, message: line, encounter: resident }
    return { ok: true, message: this.#nod(resident.name, now?.doing), encounter: resident, told: true }
  }
  /** Someone with nothing to say is told of instead: nobody speaks an empty line. */
  #nod(name: string, doing: Activity = 'idle'): string {
    if (doing === 'walking') return `${name} is on the way somewhere and only nods.`
    if (doing === 'sleeping') return `${name} is sleeping and does not stir.`
    if (doing === 'idle') return `${name} has nothing to say just now and only nods.`
    return `${name} is busy ${doing} and only nods.`
  }
  /** What an answered person says: the furthest point of the story they have
   *  something to say about, else their insight. */
  personLine(person: WorldPerson): string {
    const later = person.later ?? []
    for (let index = later.length - 1; index >= 0; index--) {
      const line = later[index]!
      if (this.hooks.holds?.(line.when) === true) return line.text
    }
    return person.insight
  }
  socketFilled(shrineId: string, index: number): boolean { return this.filledSockets.has(`${shrineId}:${index}`) }
  owns(component: ShrineComponent): boolean { return this.hooks.has(component) || this.hooks.has({ kind: 'star' }) }
  shrineStatus(shrineId: string): ShrineState {
    const shrine = this.world.shrines.find(place => place.id === shrineId)
    if (!shrine) return 'missing'
    if (shrine.components.every((_, i) => this.socketFilled(shrineId, i))) return 'open'
    return shrine.components.every(piece => this.owns(piece)) ? 'ready' : 'missing'
  }
  fillSocket(shrineId: string, index: number): WorldResult {
    const shrine = this.world.shrines.find(place => place.id === shrineId)
    if (!shrine || !this.near(shrine)) return this.#result(false, 'Walk up to the shrine before placing a piece.')
    const component = shrine.components[index]
    if (!component) return this.#result(false, 'That socket is not part of this shrine.')
    if (this.socketFilled(shrineId, index)) return this.#result(true, 'This socket already holds its piece. Your ability remains with you.')
    if (!this.owns(component)) return this.#result(false, `Find the ${componentName(component)} before filling this socket.`)
    this.filledSockets.add(`${shrineId}:${index}`)
    this.journal.add(componentKey(component))
    if (this.shrineStatus(shrineId) === 'open') {
      this.#clearPlayerFromPortal()
      return this.#result(true, `${shrine.name} is complete. Walk in when you’re ready.`)
    }
    return this.#result(true, `${componentName(component)} placed. Its ability and knowledge stay with you.`)
  }
  /** Completes a push (or a click) on any portal — a shrine, a cave mouth,
   *  or a house door — by its OWN entrance id, replacing the old shrine-only
   *  enter()/dungeon-only enterDungeon() split (M9). */
  enter(id: string): WorldResult {
    const place = this.encounters.find(candidate => candidate.id === id)
    if (!place || !this.#leadsIn(place)) return this.#result(false, 'There is nothing to enter here.')
    if (!this.near(place)) return this.#result(false, `Walk closer to ${place.name} to enter.`)
    if (!this.hooks.seat(place.id)) return this.#result(false, place.kind === 'door' ? place.empty : `${place.name} leads nowhere yet.`)
    this.hooks.found?.(place.id)
    this.hooks.onEntrance(place.id)
    return { ok: true, message: `Entering ${place.name}.`, encounter: place }
  }
  /** The area-place counterpart of enter() — a Hollow-Grove-shaped push. */
  enterArea(id: string): WorldResult {
    const area = this.world.areas.find(candidate => candidate.id === id)
    if (!area) return this.#result(false, 'There is nothing to enter here.')
    const near = Object.values(area.landings).some(landing => Math.hypot(this.player.x - landing.x, this.player.y - landing.y) <= REACH)
    if (!near) return this.#result(false, `Walk closer to ${area.name} to enter.`)
    if (!this.hooks.seat(area.id)) return this.#result(false, area.empty)
    this.hooks.found?.(area.id)
    this.hooks.onEntrance(area.id)
    return { ok: true, message: `Entering ${area.name}.` }
  }
  #result(ok: boolean, message: string): WorldResult { this.hooks.onMessage?.(message); return { ok, message } }

  #overlaps(col: number, row: number): boolean {
    const { x, y } = this.player
    return x + 0.2 > col && x - 0.2 < col + 1 && y + 0.2 > row && y - 0.2 < row + 1
  }

  #cellsOf(stamp: number, terrain: IslandTerrain): number[] {
    const key = `${stamp}:${terrain}`
    let cells = this.#stampCells.get(key)
    if (!cells) {
      const land = this.island, place = land.def.stamps[stamp]
      cells = []
      if (place) for (let row = 0; row < place.map.length; row++) for (let col = 0; col < stampWidth(place); col++) {
        if (islandTerrainAt(land, place.col + col, place.row + row) === terrain) cells.push((place.row + row) * land.cols + place.col + col)
      }
      this.#stampCells.set(key, cells)
    }
    return cells
  }

  /** Saved by place and local cell, so the island can grow without moving them. */
  #wandKeys(): string[] {
    const land = this.island
    const keys: string[] = []
    for (const cell of this.#changed) {
      const place = land.def.stamps[land.stampOf[cell] ?? -1]
      if (!place) continue
      const col = cell % land.cols, row = (cell - col) / land.cols
      keys.push(`${place.id}:${col - place.col},${row - place.row}`)
    }
    return keys.sort()
  }
}
