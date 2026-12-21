// games/bubble/parts/content-check.ts
//
// THE CONTENT CHECKS: every rule a pack's rounds, rooms, ladders, keepsakes
// and tasks must keep that can be read off the rows alone, each answering the
// faults it finds in plain words (none: it passes). The play checks (a bot,
// a soak, the float home) run only from the pack specs; this file never
// imports rounds/played.test.ts.

import { bossCanHurt, createBoss, updateBoss } from '../engine/boss.js'
import type { CampaignPlan } from '../engine/campaign-plan.js'
import {
  BOSS_BOXES, ENTER_TIME, JAPANESE_HORNET_LOWEST, LETTER_EVERY, MAZE_GATE_AWAY, SCORE_UNIT, SPECIAL_EVERY, STEP, STORM_CLOUD_BOB,
  STORM_CLOUD_CRUISE_Y, TILE, WORLD_WIDTH,
} from '../engine/constants.js'
import { createPlayer, placePlayerAtStart } from '../engine/player.js'
import type { BossState, ItemEffect, KeepsakeKind, KeepsakeSetRow, LadderRow, TaskWord, TreatKind } from '../engine/types.js'
import { DEALT_POWER_UPS, TASK_WORDS } from '../engine/types.js'
import { MAZE_PATH_MAX_SHARE, MAZE_PATH_MIN_SHARE, mazeShortestPath, parseMaze, validateMaze } from '../rounds/maze-format.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { createWorld } from '../engine/world.js'
import type { BossKind, EnemyKind, GoalKind, GridPoint, ParsedRound, RoundDefinition, WorldId } from '../rounds/round-format.js'
import {
  CLIMB_KEYS_MIN, CLIMB_KEYS_MOST, ROUND_COLUMNS, ROUND_ROWS, WORLD_IDS, bandOfRow, parseRound, pestPassageOf, specialKindOf,
  standableSpans, validateRound,
} from '../rounds/round-format.js'
import type { BossRoomSource, MazeSource, OfferRow, TaskRow, WorldFixedSource, WorldPackSource } from './parts-format.js'

// ── the tables ──────────────────────────────────────────────────────────

/** Each world's own pest: every new hard round holds it. */
export const SIGNATURE_PESTS: Readonly<Record<WorldId, EnemyKind>> = Object.freeze({
  meadow: 'ant', orchard: 'hopper', honeycomb: 'moth', pond: 'wasp',
  greenhouse: 'beetle', 'night-garden': 'spider', storm: 'hornet', 'royal-chamber': 'giant-hornet',
})

/** Each world's two goal climbs: slot 10's goal, then slot 20's. */
export const CLIMB_GOALS: Readonly<Record<WorldId, readonly [GoalKind, GoalKind]>> = Object.freeze({
  meadow: ['keys', 'levers'], orchard: ['carry', 'keys'], honeycomb: ['levers', 'tide'], pond: ['tide', 'carry'],
  greenhouse: ['keys', 'tide'], 'night-garden': ['levers', 'carry'], storm: ['tide', 'keys'], 'royal-chamber': ['carry', 'levers'],
})

/** The rows each tall slot is: a goal climb of three bands, then four. */
export const CLIMB_ROWS: Readonly<Record<number, number>> = Object.freeze({ 10: ROUND_ROWS * 3, 20: ROUND_ROWS * 4 })

const enemiesOf = (parsed: ParsedRound, kind: EnemyKind): number => parsed.enemies.filter(enemy => enemy.kind === kind).length
const trampolinesOf = (round: RoundDefinition): number => round.map.join('').split('^').length - 1

/** What makes each world's slot 15 a challenge: null when the round keeps it. */
export const CHALLENGE_RULES: Readonly<Record<WorldId, (round: RoundDefinition, parsed: ParsedRound) => string | null>> = Object.freeze({
  meadow: round => (round.weather === 'gusts' ? null : 'the meadow\'s challenge blows gusts'),
  orchard: round => {
    const pads = trampolinesOf(round)
    return pads >= 1 && pads <= 2 ? null : 'the orchard\'s challenge has one or two trampolines'
  },
  honeycomb: (_, parsed) => (enemiesOf(parsed, 'giant-hornet') >= 1 ? null : 'the honeycomb\'s challenge holds a giant hornet'),
  pond: round => ((round.streams?.length ?? 0) >= 2 ? null : 'the pond\'s challenge has at least two streams'),
  greenhouse: round => (round.hurry !== undefined && round.hurry <= 30 ? null : 'the greenhouse\'s challenge hurries by 30 seconds'),
  'night-garden': (_, parsed) => (enemiesOf(parsed, 'spider') >= 3 ? null : 'the night garden\'s challenge hangs at least three spiders'),
  storm: round => (round.weather === 'storm' ? null : 'the storm\'s challenge is a storm'),
  'royal-chamber': (_, parsed) => (enemiesOf(parsed, 'giant-hornet') >= 2 ? null : 'the royal chamber\'s challenge holds two giant hornets'),
})

/** The task words that suit each world's challenge: a world's rows hold at
 *  least one of them. Gusts and trampolines throw a bee about, so it bounces;
 *  a giant hornet or the storm is lived through unhurt; streams send
 *  specials; the greenhouse's hurry is a quick clear; hanging spiders are
 *  trapped with few blows; the royal chamber's two giants are lived through. */
export const CHALLENGE_WORDS: Readonly<Record<WorldId, readonly TaskWord[]>> = Object.freeze({
  meadow: ['bounces', 'chain'], orchard: ['bounces', 'no-floor'], honeycomb: ['unhurt', 'few-blows'], pond: ['specials', 'letters'],
  greenhouse: ['quick-clear'], 'night-garden': ['few-blows', 'chain'], storm: ['unhurt'], 'royal-chamber': ['unhurt', 'chain'],
})

/** What the shop asks for each item in any world; a world's own offer is
 *  one pot under it. */
export const ANY_PRICES: Readonly<Partial<Record<ItemEffect, number>>> = Object.freeze({
  'keepsake-hint': 2, 'wax-shield': 3, nectar: 4, mint: 4, clover: 4, shoe: 5, umbrella: 5, thistle: 6, rose: 6, wings: 7, 'extra-bee': 15,
})

/** Each world's ladder looks: its step look, then its large look. */
export const LADDER_LOOKS: Readonly<Record<WorldId, readonly [TreatKind, TreatKind]>> = Object.freeze({
  meadow: ['clover-bun', 'meadow-hamper'], orchard: ['cherry-tart', 'apple-crate'], honeycomb: ['comb-square', 'honey-barrel'],
  pond: ['lily-cake', 'lotus-platter'], greenhouse: ['fig-bun', 'fig-basket'], 'night-garden': ['moon-biscuit', 'moon-tower'],
  storm: ['raindrop-candy', 'thunder-jar'], 'royal-chamber': ['royal-tart', 'royal-feast'],
})

const LADDER_STEPS: readonly number[] = Object.freeze([300, 400, 500, 600, 800, 1000, 1200, 1500, 2000])
const LADDER_BASE = 5000
const LADDER_CLIMB = 500

/** The ladder world `index` (0 for the first) has: every value grows by a
 *  quarter a world, rounded to a score unit. */
export function ladderOf(index: number): LadderRow {
  const world = WORLD_IDS[index]
  const grown = (value: number): number => Math.round((value * (1 + index / 4)) / SCORE_UNIT) * SCORE_UNIT
  const [step, large] = LADDER_LOOKS[world]
  return {
    id: `${world}-ladder`,
    steps: LADDER_STEPS.map(value => ({ look: step, value: grown(value) })),
    large: { look: large, base: grown(LADDER_BASE), perClimb: grown(LADDER_CLIMB) },
  }
}

/** Each world's three keepsakes, in its order. */
export const WORLD_KEEPSAKES: Readonly<Record<WorldId, readonly [KeepsakeKind, KeepsakeKind, KeepsakeKind]>> = Object.freeze({
  meadow: ['buttercup-locket', 'grass-whistle', 'ladybird-button'],
  orchard: ['cherry-pip-bead', 'blossom-brooch', 'acorn-thimble'],
  honeycomb: ['wax-seal', 'pollen-basket', 'hive-bell'],
  pond: ['reed-flute', 'pebble-frog', 'snail-shell'],
  greenhouse: ['seed-packet', 'brass-trowel', 'glass-marble'],
  'night-garden': ['firefly-lantern', 'owl-feather', 'star-anise'],
  storm: ['weather-vane', 'kite-ribbon', 'storm-glass'],
  'royal-chamber': ['royal-signet', 'jelly-spoon', 'gilded-quill'],
})

/** A look's name in sentence case: `grass-whistle` is "Grass whistle". */
export const lookName = (look: string): string => {
  const words = look.split('-').join(' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Each world's maze: its pairs, one-way doors, drifts, nectar, dark flag and clock. */
export const MAZE_TABLE: Readonly<Record<WorldId, { pairs: number; oneWay: number; drifts: number; nectar: number; dark: boolean; clock: number }>> = Object.freeze({
  meadow: { pairs: 1, oneWay: 0, drifts: 0, nectar: 5, dark: false, clock: 45 },
  orchard: { pairs: 2, oneWay: 1, drifts: 0, nectar: 6, dark: false, clock: 44 },
  honeycomb: { pairs: 2, oneWay: 1, drifts: 3, nectar: 7, dark: false, clock: 42 },
  pond: { pairs: 3, oneWay: 1, drifts: 3, nectar: 8, dark: false, clock: 40 },
  greenhouse: { pairs: 3, oneWay: 2, drifts: 4, nectar: 9, dark: false, clock: 38 },
  'night-garden': { pairs: 3, oneWay: 2, drifts: 4, nectar: 10, dark: true, clock: 36 },
  storm: { pairs: 4, oneWay: 2, drifts: 5, nectar: 11, dark: true, clock: 34 },
  'royal-chamber': { pairs: 4, oneWay: 3, drifts: 5, nectar: 12, dark: false, clock: 32 },
})

/** The shortest paths the first two mazes were drawn to. */
const MAZE_PATHS: Readonly<Partial<Record<WorldId, { steps: number; doors: number }>>> = Object.freeze({
  meadow: { steps: 32, doors: 2 }, orchard: { steps: 19, doors: 2 },
})

/** The fixed slots of the standard section, and how many each pool holds. */
export const FIXED_SLOTS: readonly number[] = Object.freeze([1, 5, 10, 15, 20])
export const POOL_SIZES: Readonly<{ easy: number; hard: number }> = Object.freeze({ easy: 14, hard: 16 })

const isWorld = (world: string): world is WorldId => (WORLD_IDS as readonly string[]).includes(world)

// ── every round ─────────────────────────────────────────────────────────

/** A map's text, to find a map drawn twice. */
const mapKey = (round: RoundDefinition): string => round.map.join('\n')
const CAMPAIGN_MAPS = new Map(CAMPAIGN.map(round => [mapKey(round), round]))

/** Is this round one of wave 1's own entries (reused by identity)? */
export const isReused = (round: RoundDefinition): boolean => CAMPAIGN.includes(round)

/** No blocking material: every `#` above the floor, inside the walls, has
 *  room directly above and below it. */
export function blockingCells(round: RoundDefinition): GridPoint[] {
  const blocked: GridPoint[] = []
  const solid = (row: number, col: number): boolean => round.map[row]?.[col] === '#'
  for (let row = 0; row < round.map.length - 1; row++) {
    for (let col = 1; col < ROUND_COLUMNS - 1; col++) {
      if (solid(row, col) && (solid(row - 1, col) || solid(row + 1, col))) blocked.push({ col, row })
    }
  }
  return blocked
}

/** A giant hornet hunts the nearest bee from the moment it lands, so it
 *  starts at least half a screen above both bees (wave 1's rule). */
const GIANT_CLEAR_ROWS = ROUND_ROWS / 2

/** Wave 1's placement rules, one line a fault: no trampoline under a start
 *  (in its two columns, below it on its screen); a giant hornet starts with
 *  its passage (three rows, pestPassageOf) clear and half a screen above both
 *  bees; a spider hangs right under a block on its own screen. */
export function placementFaults(round: RoundDefinition): string[] {
  const parsed = parseRound(round)
  const faults: string[] = []
  const say = (text: string): void => { faults.push(`${round.id}: ${text}`) }
  const cell = (col: number, row: number): string => parsed.cells[row]?.[col] ?? 'solid'
  parsed.starts.forEach((start, slot) => {
    const bottom = (bandOfRow(start.row) + 1) * ROUND_ROWS
    for (let row = start.row + 1; row < Math.min(bottom, parsed.cells.length); row++) {
      if (cell(start.col, row) === 'trampoline' || cell(start.col + 1, row) === 'trampoline') {
        say(`a trampoline at row ${row} lies under start ${slot + 1}`)
        break
      }
    }
  })
  for (const enemy of parsed.enemies) {
    if (enemy.kind === 'giant-hornet') {
      const passage = pestPassageOf(enemy.kind)
      // Its body's columns as validateRound counts them: an even width round its marker.
      const half = Math.ceil(passage.columns / 2)
      let clear = true
      for (let row = enemy.row - passage.rows + 1; row <= enemy.row; row++) {
        for (let col = enemy.col + 1 - half; col <= enemy.col + half; col++) if (cell(col, row) === 'solid') clear = false
      }
      if (!clear) say(`the giant hornet at column ${enemy.col}, row ${enemy.row} needs ${passage.rows} clear rows to fly in`)
      const near = parsed.starts.filter(start => bandOfRow(start.row) === bandOfRow(enemy.row) && start.row - enemy.row < GIANT_CLEAR_ROWS)
      if (near.length) say(`the giant hornet at column ${enemy.col}, row ${enemy.row} starts ${GIANT_CLEAR_ROWS} rows or more above the bees`)
    }
    if (enemy.kind === 'spider') {
      const above = enemy.row - 2
      const hung = above >= 0 && bandOfRow(above) === bandOfRow(enemy.row) && (cell(enemy.col, above) !== 'air' || cell(enemy.col + 1, above) !== 'air')
      if (!hung) say(`the spider at column ${enemy.col}, row ${enemy.row} hangs right under a block on its own screen`)
    }
  }
  return faults
}

/** How many trampolines one screen may carry. One everywhere (§1.189); the
 *  orchard's slot 15 is the one exception, and checkFixed holds it to two
 *  with its own line, so it passes no per-screen limit here. */
export interface PadLimit { readonly padsPerScreen: number }
const ONE_PAD_A_SCREEN: PadLimit = { padsPerScreen: 1 }
const PADS_HELD_BY_SLOT_15: PadLimit = { padsPerScreen: Number.POSITIVE_INFINITY }

/** The rules every drawn round keeps, read off its row. */
export function checkRound(round: RoundDefinition, limit: PadLimit = ONE_PAD_A_SCREEN): string[] {
  const faults = validateRound(round)
  if (faults.length) return faults
  const say = (text: string): void => { faults.push(`${round.id}: ${text}`) }
  faults.push(...placementFaults(round))
  if (round.name.length < 1 || round.name.length > 28) say('the name must be 1 to 28 characters')
  if (round.hold !== undefined) say('a pack round never sets hold: the curve is the campaign\'s one lever')
  const blocked = blockingCells(round)
  if (blocked.length) say(`blocking material at ${blocked.slice(0, 3).map(cell => `row ${cell.row} column ${cell.col}`).join(', ')}${blocked.length > 3 ? ` and ${blocked.length - 3} more` : ''}`)
  for (let band = 0; band * ROUND_ROWS < round.map.length; band++) {
    const pads = round.map.slice(band * ROUND_ROWS, (band + 1) * ROUND_ROWS).join('').split('^').length - 1
    if (pads > limit.padsPerScreen) say(`screen ${band + 1} has ${pads} trampolines; a screen has at most one`)
  }
  const drawn = CAMPAIGN_MAPS.get(mapKey(round))
  if (drawn && drawn !== round) say(`its map is ${drawn.id}'s; a reused map is wave 1's own entry`)
  return faults
}

/** A map drawn twice in these rounds, by the second id. */
export function repeatedMaps(rounds: readonly RoundDefinition[]): string[] {
  const seen = new Map<string, string>()
  const faults: string[] = []
  for (const round of rounds) {
    const first = seen.get(mapKey(round))
    if (first && first !== round.id) faults.push(`${round.id}: its map is ${first}'s`)
    else seen.set(mapKey(round), round.id)
  }
  return faults
}

// ── the fixed slots ─────────────────────────────────────────────────────

const isOneScreen = (round: RoundDefinition): boolean => round.map.length === ROUND_ROWS
const centre = (point: GridPoint): { x: number; y: number } => ({ x: (point.col + 0.5) * TILE, y: (point.row + 0.5) * TILE })
const distance = (a: GridPoint, b: GridPoint): number => Math.hypot(centre(a).x - centre(b).x, centre(a).y - centre(b).y)
const near = (a: GridPoint, b: GridPoint, cells: number): boolean => Math.abs(a.col - b.col) <= cells && Math.abs(a.row - b.row) <= cells

/** A spot a bee can rest on (the cell above a standable span), at least
 *  MAZE_GATE_AWAY from both starts. */
function restingSpotAway(parsed: ParsedRound): boolean {
  return standableSpans(parsed.cells).some(span => {
    for (let col = span.from; col <= span.to; col++) {
      const at = { col, row: span.row - 1 }
      if (parsed.starts.every(start => distance(at, start) >= MAZE_GATE_AWAY)) return true
    }
    return false
  })
}

/** A goal climb's own rules: its rows, its goal, its bands. */
function checkClimb(world: WorldId, slot: number, round: RoundDefinition): string[] {
  const faults: string[] = []
  const say = (text: string): void => { faults.push(`${round.id}: ${text}`) }
  const rows = CLIMB_ROWS[slot]
  if (round.map.length !== rows) { say(`slot ${slot} is a climb of exactly ${rows} rows; it has ${round.map.length}`); return faults }
  const goal = CLIMB_GOALS[world][slot === 10 ? 0 : 1]
  if (round.goal !== goal) say(`slot ${slot}'s goal in ${world} is ${goal}; it says ${round.goal ?? 'none'}`)
  const bands = rows / ROUND_ROWS
  const gathers = round.gathers ?? []
  if (gathers.length !== bands) say(`a climb has one gathering point per band (${bands}); it has ${gathers.length}`)
  if (gathers.length && (round.gather.col !== gathers[0].col || round.gather.row !== gathers[0].row)) say('gather must be the top band\'s point')
  gathers.forEach((point, band) => {
    if (bandOfRow(point.row) !== band) say(`gathering point ${band + 1} must lie in band ${band + 1}`)
    else if (band > 0 && (point.row % ROUND_ROWS < 5 || point.row % ROUND_ROWS > 8)) say(`gathering point ${band + 1} must sit on band rows 5 to 8`)
  })
  if (!/^#+$/.test(round.map[rows - 1])) say('the floor row must be all #')
  const parsed = parseRound(round)
  if (parsed.starts.some(start => bandOfRow(start.row) !== bands - 1)) say('the bees start on the bottom screen')
  const climb = parsed.climb
  if (!climb) { say('a climb needs its hive door (D)'); return faults }
  if (bandOfRow(climb.door.row) !== 0) say('the hive door is in the top band')
  const marks: GridPoint[] = [...parsed.starts, ...climb.keys, ...climb.levers, ...(climb.jar ? [climb.jar] : [])]
  if (goal === 'keys') {
    if (climb.keys.length < CLIMB_KEYS_MIN || climb.keys.length > CLIMB_KEYS_MOST) say(`a keys climb holds ${CLIMB_KEYS_MIN} to ${CLIMB_KEYS_MOST} keys`)
    if (new Set(climb.keys.map(key => bandOfRow(key.row))).size < 3) say('the keys lie in at least three bands')
    const spans = standableSpans(parsed.cells)
    const spanOf = (key: GridPoint): number => spans.findIndex(span => span.row === key.row + 1 && key.col >= span.from && key.col <= span.to)
    const onSpans = climb.keys.map(spanOf).filter(index => index >= 0)
    if (new Set(onSpans).size !== onSpans.length) say('two keys never sit on one span')
  }
  if (goal === 'levers' && new Set(climb.gates.map(gate => bandOfRow(gate.row))).size < 2) say('a levers climb has gates in at least two bands')
  if (goal === 'carry' && climb.jar) {
    if (bandOfRow(climb.jar.row) !== bands - 1) say('the jelly lies on the bottom screen')
    if (parsed.starts.some(start => Math.abs(start.col - climb.jar!.col) < 6)) say('the jelly lies at least six columns from both starts')
  }
  for (let band = 0; band < bands; band++) {
    const pests = parsed.enemies.filter(enemy => bandOfRow(enemy.row) === band)
    if (pests.length < 2 || pests.length > 4) say(`band ${band + 1} holds ${pests.length} pests; a band holds two to four`)
  }
  const signature = SIGNATURE_PESTS[world]
  if (new Set(parsed.enemies.filter(enemy => enemy.kind === signature).map(enemy => bandOfRow(enemy.row))).size < 2) say(`the ${signature} is in at least two bands`)
  if (parsed.enemies.some(enemy => marks.some(mark => near(enemy, mark, 4)))) say('no pest within four columns of a start, key, lever or the jelly')
  return faults
}

/** A world's fixed half: its five slots, bonus and gem rooms, ladder and offer. */
export function checkFixed(world: string, source: WorldFixedSource): string[] {
  if (!isWorld(world)) return [`${world}: not one of the eight worlds`]
  const faults: string[] = []
  const say = (text: string): void => { faults.push(`${world}: ${text}`) }
  const slots = Object.keys(source.fixed).map(Number).sort((a, b) => a - b)
  if (slots.join(' ') !== FIXED_SLOTS.join(' ')) say(`the fixed slots are ${FIXED_SLOTS.join(', ')}; it gives ${slots.join(', ') || 'none'}`)
  for (const slot of slots) {
    const round = source.fixed[slot]
    const rules = checkRound(round, world === 'orchard' && slot === 15 ? PADS_HELD_BY_SLOT_15 : ONE_PAD_A_SCREEN)
    faults.push(...rules)
    if (rules.length) continue
    const parsed = parseRound(round)
    const tall = CLIMB_ROWS[slot] !== undefined
    if (!tall && !isOneScreen(round)) faults.push(`${round.id}: slot ${slot} is one screen`)
    if (!tall && (round.goal || /[D+!%J]/.test(round.map.join('')))) faults.push(`${round.id}: goal markers belong only in slots 10 and 20`)
    if (slot === 1) {
      if (parsed.enemies.length > 5) faults.push(`${round.id}: slot 1 holds at most five pests`)
      if (round.weather) faults.push(`${round.id}: slot 1 has no weather`)
    }
    if (slot === 5) {
      if (specialKindOf(round.special) !== 'stinger') faults.push(`${round.id}: slot 5 sends stinger bubbles`)
      if (!restingSpotAway(parsed)) faults.push(`${round.id}: slot 5 has a resting spot ${MAZE_GATE_AWAY / TILE} tiles from both starts`)
    }
    if (tall) faults.push(...checkClimb(world, slot, round))
    if (slot === 15) {
      const challenge = CHALLENGE_RULES[world](round, parsed)
      if (challenge) faults.push(`${round.id}: ${challenge}`)
      if (world === 'orchard' && trampolinesOf(round) > 2) faults.push(`${round.id}: slot 15 carries at most two trampolines`)
    }
  }
  for (const room of source.bonus) {
    faults.push(...checkRound(room))
    if (room.kind !== 'bonus') faults.push(`${room.id}: a bonus room is kind bonus`)
    else if (!isOneScreen(room)) faults.push(`${room.id}: a bonus room is one screen`)
  }
  if (source.gem) {
    const gem = source.gem
    const rules = checkRound(gem)
    faults.push(...rules)
    if (gem.kind !== 'gem') faults.push(`${gem.id}: the gem room is kind gem`)
    else if (!rules.length) {
      const parsed = parseRound(gem)
      if (!isOneScreen(gem)) faults.push(`${gem.id}: the gem room is one screen`)
      if (parsed.treats.length < 8) faults.push(`${gem.id}: the gem room holds at least eight gems`)
      if (parsed.enemies.length) faults.push(`${gem.id}: the gem room holds no pests`)
    }
  }
  if (source.ladder) faults.push(...checkLadder(source.ladder, WORLD_IDS.indexOf(world)))
  if (source.offer) faults.push(...checkWorldOffer(world, source.offer))
  faults.push(...repeatedMaps([...Object.values(source.fixed), ...source.bonus, ...(source.gem ? [source.gem] : [])]))
  return faults
}

/** A world's own offer: one pot under its any price. */
export function checkWorldOffer(world: WorldId, offer: OfferRow): string[] {
  const any = ANY_PRICES[offer.item as ItemEffect]
  if (offer.world !== world) return [`${world}: its offer must be for ${world}`]
  if (any === undefined) return [`${world}: ${offer.item} is never sold`]
  return offer.price === any - 1 ? [] : [`${world}: its ${offer.item} costs ${any - 1} pots, one under its any price`]
}

// ── the pools ───────────────────────────────────────────────────────────

/** A world's two pools: their sizes, pests, and the pad share. */
export function checkPools(world: string, easy: readonly RoundDefinition[], hard: readonly RoundDefinition[]): string[] {
  if (!isWorld(world)) return [`${world}: not one of the eight worlds`]
  const faults: string[] = []
  if (easy.length !== POOL_SIZES.easy) faults.push(`${world}: the easy pool holds ${POOL_SIZES.easy} rounds; it has ${easy.length}`)
  if (hard.length !== POOL_SIZES.hard) faults.push(`${world}: the hard pool holds ${POOL_SIZES.hard} rounds; it has ${hard.length}`)
  const pests = (round: RoundDefinition): ParsedRound['enemies'] => parseRound(round).enemies
  for (const [tier, rounds] of [['easy', easy], ['hard', hard]] as const) {
    for (const round of rounds) {
      const rules = checkRound(round)
      faults.push(...rules)
      if (rules.length) continue
      if (!isOneScreen(round)) faults.push(`${round.id}: a pool round is one screen`)
      if (round.goal || /[D+!%J]/.test(round.map.join(''))) faults.push(`${round.id}: goal markers belong only in slots 10 and 20`)
      const count = pests(round).length
      if (tier === 'easy' && (count < 3 || count > 6)) faults.push(`${round.id}: an easy round holds 3 to 6 pests; it has ${count}`)
      if (tier === 'hard' && isReused(round) && count > 10) faults.push(`${round.id}: a reused hard round holds at most 10 pests; it has ${count}`)
      if (tier === 'hard' && !isReused(round)) {
        if (count < 5 || count > 9) faults.push(`${round.id}: a new hard round holds 5 to 9 pests; it has ${count}`)
        if (!pests(round).some(enemy => enemy.kind === SIGNATURE_PESTS[world])) faults.push(`${round.id}: a new hard round holds the ${SIGNATURE_PESTS[world]}`)
      }
    }
  }
  const all = [...easy, ...hard]
  const padded = all.filter(round => trampolinesOf(round) > 0).length
  const share = world === 'orchard' ? 2 : 4
  if (padded * share > all.length) faults.push(`${world}: ${padded} pool rounds carry a trampoline; at most one in ${share} may`)
  faults.push(...repeatedMaps(all))
  return faults
}

/** A whole world pack: its fixed half and its pools. */
export function checkWorldPack(world: string, pack: WorldPackSource): string[] {
  return [...checkFixed(world, pack), ...checkPools(world, pack.easy, pack.hard), ...repeatedMaps([...Object.values(pack.fixed), ...pack.easy, ...pack.hard])]
    .filter((fault, index, faults) => faults.indexOf(fault) === index)
}

// ── the rooms ───────────────────────────────────────────────────────────

/** A boss room's rules read off its map. */
export function checkBossRoom(source: BossRoomSource): string[] {
  const room = source.room
  const faults = validateRound(room)
  const say = (text: string): void => { faults.push(`${room.id}: ${text}`) }
  if (room.kind !== 'boss') say('a boss room is kind boss')
  if (room.world !== source.world) say(`its world is ${source.world}`)
  if (room.map.length !== ROUND_ROWS) say('a boss room is 26 rows')
  if (room.map.join('').split('@').length - 1 !== 1) say('a boss room has exactly one @')
  if (!/^#+$/.test(room.map[room.map.length - 1] ?? '')) say('the floor row must be all #')
  if (room.weather) say('a boss room has no weather')
  const floor = room.map.length - 1
  for (const start of ['1', '2']) {
    const row = room.map.findIndex(line => line.includes(start))
    if (row >= 0 && row + 1 !== floor) say(`start ${start} stands on the floor`)
  }
  if (faults.length) return faults
  faults.push(...bossBuiltFaults(source))
  return faults
}

/** The bosses that walk: each stands on a block once it has entered. */
export const GROUND_BOSSES: readonly BossKind[] = Object.freeze(['stag-beetle', 'caterpillar', 'bullfrog', 'mantis'] as const)

/** A boss room's world and its boss, built and stepped until the boss is
 *  active (or, for the wax moth, flying): null when it never gets there. */
export function builtBoss(room: RoundDefinition, worldIndex: number): { readonly world: ReturnType<typeof createWorld>; readonly boss: BossState } | null {
  const bee = createPlayer(0)
  const world = createWorld({ index: worldIndex, definition: room, lap: 1, seed: 1, players: [bee] })
  placePlayerAtStart(world, bee)
  const boss = createBoss(world)
  for (let time = 0; time < ENTER_TIME * 4 && !bossCanHurt(boss); time += STEP) {
    world.time += STEP
    world.playTime += STEP
    updateBoss(world, STEP)
  }
  return bossCanHurt(boss) ? { world, boss } : null
}

/** Is a box inside the side walls (between the wall columns)? */
export const insideWalls = (box: { readonly x: number; readonly w: number }): boolean => box.x >= TILE && box.x + box.w <= WORLD_WIDTH - TILE

/** The boss room's rules that need the boss built: active inside the walls
 *  and in no solid block, a ground boss on a block, the caterpillar's trail
 *  inside the walls over its rest ledge, the storm room's gather in the
 *  cloud's band, and the hornet room's gather below its lowest. */
function bossBuiltFaults(source: BossRoomSource): string[] {
  const room = source.room
  const faults: string[] = []
  const say = (text: string): void => { faults.push(`${room.id}: ${text}`) }
  const index = WORLD_IDS.indexOf(source.world as WorldId)
  let built: ReturnType<typeof builtBoss>
  try { built = builtBoss(room, Math.max(0, index)) } catch (error) {
    say(`the boss cannot be built: ${error instanceof Error ? error.message : String(error)}`)
    return faults
  }
  if (!built) { say('the boss never becomes active'); return faults }
  const { world, boss } = built
  const kind = boss.kind
  if (!insideWalls(boss.body)) say(`the ${kind} is active outside the walls`)
  if (world.terrain.overlapsSolid(boss.body)) say(`the ${kind} is active inside a solid block`)
  if (GROUND_BOSSES.includes(kind) && !world.terrain.standsOnBlock(boss.body)) say(`the ${kind} stands on a block`)
  if (kind === 'caterpillar') {
    // The row its head stands on: every trail point lies over a block of it.
    const ledge = Math.round((boss.body.y + boss.body.h) / TILE)
    const off = boss.trail.filter(point => point.x < TILE || point.x > WORLD_WIDTH - TILE
      || !world.terrain.isBlock(Math.floor(point.x / TILE), ledge))
    if (off.length) say(`the caterpillar's trail leaves its rest ledge at ${off.length} of ${boss.trail.length} points`)
  }
  if (kind === 'storm-cloud') {
    const y = (room.gather.row + 0.5) * TILE
    const top = STORM_CLOUD_CRUISE_Y
    const bottom = STORM_CLOUD_CRUISE_Y + BOSS_BOXES['storm-cloud'].h + STORM_CLOUD_BOB
    if (y < top || y > bottom) say(`the gathering point (row ${room.gather.row}) lies in the cloud's band, rows ${Math.floor(top / TILE)} to ${Math.floor(bottom / TILE)}`)
  }
  if (kind === 'japanese-hornet') {
    const lowest = Math.floor(JAPANESE_HORNET_LOWEST / TILE) - 3
    if (room.gather.row > lowest) say(`the gathering point (row ${room.gather.row}) lies on row ${lowest} or higher`)
  }
  return faults
}

/** A maze's rules: the validator, its path's share of the clock, and its table row. */
export function checkMazeSource(source: MazeSource): string[] {
  const maze = source.maze
  const faults = validateMaze(maze)
  if (faults.length) return faults
  const say = (text: string): void => { faults.push(`${maze.id}: ${text}`) }
  if (maze.world !== source.world || !isWorld(source.world)) { say(`its world is ${source.world}`); return faults }
  const path = mazeShortestPath(parseMaze(maze))
  if (!path) { say('there is no way to the treasure'); return faults }
  const share = path.seconds / maze.clock
  if (share < MAZE_PATH_MIN_SHARE || share > MAZE_PATH_MAX_SHARE) say(`the shortest path takes ${share.toFixed(2)} of the clock; ${MAZE_PATH_MIN_SHARE} to ${MAZE_PATH_MAX_SHARE}`)
  const table = MAZE_TABLE[source.world]
  const text = maze.map.join('')
  const pairs = new Set(text.match(/[a-z]/g) ?? []).size
  const oneWay = (text.match(/[A-Z]/g) ?? []).length
  const drifts = (text.match(/~/g) ?? []).length
  const nectar = (text.match(/\*/g) ?? []).length
  if (pairs !== table.pairs || oneWay !== table.oneWay) say(`it has ${table.pairs} door pairs and ${table.oneWay} one-way doors; it gives ${pairs} and ${oneWay}`)
  if (drifts !== table.drifts) say(`it has ${table.drifts} drifts; it gives ${drifts}`)
  if (nectar !== table.nectar) say(`it has ${table.nectar} nectar; it gives ${nectar}`)
  if (Boolean(maze.dark) !== table.dark) say(table.dark ? 'it is dark' : 'it is not dark')
  if (maze.clock !== table.clock) say(`its clock is ${table.clock}`)
  const drawn = MAZE_PATHS[source.world]
  if (drawn && (path.steps !== drawn.steps || path.doors !== drawn.doors)) say(`its shortest path is ${drawn.steps} steps and ${drawn.doors} doors; it is ${path.steps} and ${path.doors}`)
  return faults
}

/** A world's ladder: its looks and every value as the world's place grows them. */
export function checkLadder(row: LadderRow, worldIndex: number): string[] {
  if (!WORLD_IDS[worldIndex]) return [`${row.id}: there is no world ${worldIndex + 1}`]
  const want = ladderOf(worldIndex)
  const faults: string[] = []
  const say = (text: string): void => { faults.push(`${row.id}: ${text}`) }
  if (row.id !== want.id) say(`the ladder's id is ${want.id}`)
  if (row.steps.length !== want.steps.length) say(`a ladder has ${want.steps.length} steps; it gives ${row.steps.length}`)
  row.steps.forEach((step, index) => {
    const wanted = want.steps[index]
    if (wanted && (step.look !== wanted.look || step.value !== wanted.value)) say(`step ${index + 1} is ${wanted.look} ${wanted.value}`)
  })
  if (row.large.look !== want.large.look || row.large.base !== want.large.base || row.large.perClimb !== want.large.perClimb) {
    say(`the large item is ${want.large.look} ${want.large.base} ${want.large.perClimb}`)
  }
  return faults
}

/** A world's keepsakes: its three looks in order, each named for its look. */
export function checkKeepsakeSet(row: KeepsakeSetRow): string[] {
  const world = WORLD_IDS.find(id => row.id === `${id}-keepsakes`)
  if (!world) return [`${row.id}: a keepsake set's id is <world>-keepsakes`]
  const faults: string[] = []
  const want = WORLD_KEEPSAKES[world]
  if (row.keepsakes.map(entry => entry.look).join(' ') !== want.join(' ')) faults.push(`${row.id}: the ${world}'s keepsakes are ${want.join(', ')}`)
  for (const entry of row.keepsakes) {
    if (entry.name !== lookName(entry.look)) faults.push(`${row.id}: ${entry.look} is named "${lookName(entry.look)}"`)
  }
  return faults
}

// ── the shared rows ─────────────────────────────────────────────────────

/** The task rows: their share across worlds, words and rewards. */
export function checkTasks(rows: readonly TaskRow[], plan: CampaignPlan | null): string[] {
  const faults: string[] = []
  if (rows.length < 40) faults.push(`tasks: at least 40 rows; there are ${rows.length}`)
  for (const world of WORLD_IDS) {
    const own = rows.filter(row => row.world === world)
    if (own.length < 4) faults.push(`tasks: ${world} has ${own.length} rows; a world has at least 4`)
    if (!own.some(row => row.word === 'trap' && row.pest === SIGNATURE_PESTS[world])) faults.push(`tasks: ${world} has a trap of its ${SIGNATURE_PESTS[world]}`)
  }
  if (rows.filter(row => row.world === 'any').length < 8) faults.push('tasks: at least 8 rows for any world')
  for (const world of WORLD_IDS) {
    const words = CHALLENGE_WORDS[world]
    if (!rows.some(row => row.world === world && words.includes(row.word))) faults.push(`tasks: ${world} has a task that suits its challenge (${words.join(' or ')})`)
  }
  for (const word of TASK_WORDS) {
    const used = rows.filter(row => row.word === word).length
    if (used < 3) faults.push(`tasks: ${word} is used ${used} times; every word at least 3`)
  }
  const items = rows.filter(row => row.reward.kind === 'item').length
  if (rows.length && Math.abs(items * 2 - rows.length) > Math.ceil(rows.length / 5)) faults.push(`tasks: ${items} of ${rows.length} rewards are items; about half`)
  const ladderAt = (world: WorldId): LadderRow => plan?.worlds.find(entry => entry.id === world)?.ladder ?? ladderOf(WORLD_IDS.indexOf(world))
  for (const row of rows) {
    const say = (text: string): void => { faults.push(`${row.id}: ${text}`) }
    if (row.reward.kind === 'item' && (DEALT_POWER_UPS as readonly string[]).includes(row.reward.item)) say(`${row.reward.item} is dealt by the plan, never a task reward`)
    if (row.reward.kind === 'points' && isWorld(row.world)) {
      const first = ladderAt(row.world).steps[0]
      if (row.reward.look !== first.look || row.reward.value !== first.value * 3) say(`its points are ${first.look} ${first.value * 3}`)
    }
    if (row.tier === 'easy') {
      if (row.word === 'chain' && (row.count ?? 0) > 3) say('an easy chain asks at most 3')
      if (row.word === 'trap' && (row.count ?? 0) > 2) say('an easy trap asks at most 2')
      if (row.seconds !== null && row.seconds < 20) say('an easy task gives at least 20 seconds')
    }
    if (row.word === 'letters' && row.seconds !== null && row.seconds < LETTER_EVERY * ((row.count ?? 0) + 1)) {
      say(`letters need at least ${LETTER_EVERY * ((row.count ?? 0) + 1)} seconds`)
    }
    if (row.word === 'specials' && row.seconds !== null && row.seconds < SPECIAL_EVERY * (row.count ?? 0)) {
      say(`specials need at least ${SPECIAL_EVERY * (row.count ?? 0)} seconds`)
    }
  }
  return faults
}

/** The shop's offers for any world: one for every sold item, at its price. */
export function checkShop(offers: readonly OfferRow[]): string[] {
  const faults: string[] = []
  const any = offers.filter(offer => offer.world === 'any')
  for (const [item, price] of Object.entries(ANY_PRICES)) {
    const offer = any.find(entry => entry.item === item)
    if (!offer) faults.push(`shop: there is no offer of ${item}`)
    else if (offer.price !== price) faults.push(`shop: ${item} costs ${price} pots`)
  }
  for (const offer of offers) {
    if ((DEALT_POWER_UPS as readonly string[]).includes(offer.item)) faults.push(`shop: ${offer.item} is dealt by the plan, never sold`)
  }
  if (any.length !== Object.keys(ANY_PRICES).length) faults.push(`shop: ${Object.keys(ANY_PRICES).length} offers for any world; there are ${any.length}`)
  return faults
}
