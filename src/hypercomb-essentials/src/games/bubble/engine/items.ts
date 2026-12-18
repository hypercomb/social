// games/bubble/engine/items.ts
//
// TREATS, TROPHIES AND POWER-UPS. A pest popped out of its bubble lands as a
// treat whose worth grows with its place in the pop chain, and grows more
// when a bee with its wax shield up beat it (sometimes with a power-up beside
// it); a pest beaten any other way lands as its bee's next trophy, a step up
// a ladder each time in a round. Bonus rooms hang honey drops in the air and
// gem rooms hang gems; a round may hang its charm; a won round's tally rains
// treats. Once a round a power-up may grow somewhere quiet, drawn first by
// its family, never the last round's. Growths that wait their turn (a
// keepsake, a task's reward, the ladder's points item, a dealt item) grow
// one a step. A bee collects any of them by touching it; a bee with the rose
// on draws treats to it. A perk taken again climbs a stage for the round; a
// passive item is the hive's, never a bee's.

import type { GridPoint } from '../rounds/round-format.js'
import {
  CHARM_TREATS, CLOVER_RANGE_OF, COMPASS_LIFE, CROWN_CAKE_LIFE, DEFEAT_SCORES, DIFFICULTY, FAMILY_WEIGHTS, FLOURISH_HOLD, FLOURISH_REST,
  GRAVITY, HUSHBELL_LIFE, ITEM_FAMILY, ITEM_SIZE, KEEPSAKE_DISTANCE, KEEPSAKE_VALUE_FIRST, LADDER_LARGE_BODY,
  LADDER_LARGE_LIFE, LADDER_LIFE, MAX_FALL_SPEED, MAX_SPECIAL_BUBBLES, PASSIVE_GATHER_CLEAR, PERK_STAGES, POWER_UP_KINDS,
  POWER_UP_LIFE, POWER_UP_SCORE, POWER_UP_SPOT_DRAWS, POWER_UP_WEIGHTS, RANGE_STOPS, REED_LIFE, ROSE_PULL_SPEED,
  ROSE_REACH_OF, SHOT_DISTANCE_MAX, SHOT_DISTANCE_MIN, SHOT_REACH_MOST, SKILL_PERKS, SPARK_SPEED, TALLY_GAP,
  TALLY_TREATS, THUNDER_SPARKS, TILE, TRAMPOLINE_ITEM_SPEED, TREAT_LIFE, TREAT_VALUES, TROPHY_LADDER, WARP_ROUNDS,
  WAX_SHIELD_ITEM_SHARE, WAX_SHIELD_TIME, WAX_SHIELD_TREAT_STEPS, WORLD_WIDTH,
} from './constants.js'
import { boxBottom, boxCenterX, boxCenterY, boxesOverlap, clamp, distance } from './geometry.js'
import { isKeepsakeChanceInPlan } from './keepsakes.js'
import { noteLadderTaken } from './ladder.js'
import { grantPassive } from './passives.js'
import { firePollenBurst, fireSpark, startSwarm } from './projectiles.js'
import { addScore, keepsakeKey, payKeepsakeSet, setHeld } from './scoring.js'
import type {
  Box, CharmColour, DrawnPowerUp, EnemyState, FlourishKind, Growth, ItemEffect, ItemFamily, ItemSource, ItemState,
  KeepsakeKind, PerkKind, PerkSource, PlayerSlot, PlayerState, PowerUpKind, StagedPerk, Tally, TreatKind, World,
} from './types.js'
import { CHARM_COLOURS, GEM_KINDS, ITEM_FAMILIES, SKILL_KINDS } from './types.js'
import {
  emitEvent, giveWings, hasStingerStream, nextEntityId, perkStageOf, playerInSlot, rangeFactorOf, roundIsWon, startChain,
  viewBottom,
} from './world.js'

/** Where a one-tile item can rest: x is the cell's centre, y its top. */
interface RestingSpot {
  readonly x: number
  readonly y: number
}

/** The treat a pest turns into, by its place in the pop chain that defeated it. */
export const TREAT_LADDER: readonly TreatKind[] = [
  'berry', 'pear', 'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen',
]

/** The treat for the nth pest of a chain (1-based; the ladder tops out). */
export function treatForChain(place: number): TreatKind {
  const index = Math.min(TREAT_LADDER.length - 1, Math.max(0, Math.floor(place) - 1))
  return TREAT_LADDER[index]
}

/** The score for the nth pest of a chain (1-based): its step of DEFEAT_SCORES,
 *  and the top step for every place past it. */
export function defeatScore(place: number): number {
  const index = Math.min(DEFEAT_SCORES.length - 1, Math.max(0, Math.floor(place) - 1))
  return DEFEAT_SCORES[index]
}

function clampItemX(centerX: number): number {
  return Math.min(WORLD_WIDTH - TILE - ITEM_SIZE / 2, Math.max(TILE + ITEM_SIZE / 2, centerX))
}

/** How long a treat lies: the crown cake and the golden comb twice as long. */
function treatLife(treat: TreatKind): number {
  return treat === 'crown-cake' || treat === 'golden-comb' ? CROWN_CAKE_LIFE : TREAT_LIFE
}

/** A treat item, not yet in the round: standing with its bottom at
 *  (centerX, bottom), off the side walls, falling to the nearest block. */
function treatItem(
  world: World, treat: TreatKind, centerX: number, bottom: number,
  options: { readonly source: ItemSource; readonly value: number; readonly shielded?: boolean; readonly row?: string | null },
): ItemState {
  const x = clampItemX(centerX)
  return {
    id: nextEntityId(world),
    kind: 'treat',
    treat,
    power: null,
    keepsake: null,
    passive: null,
    row: options.row ?? null,
    source: options.source,
    large: false,
    value: options.value,
    body: { x: x - ITEM_SIZE / 2, y: bottom - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE },
    vy: 0,
    grounded: false,
    age: 0,
    life: treatLife(treat),
    floating: false,
    shielded: options.shielded ?? false,
  }
}

/** A treat standing with its bottom at (centerX, bottom). It falls to the
 *  nearest block if it is in the air, and lasts TREAT_LIFE seconds (the crown
 *  cake and the golden comb CROWN_CAKE_LIFE). `shielded`: the treat of a
 *  shielded defeat. */
export function spawnTreat(world: World, treat: TreatKind, centerX: number, bottom: number, shielded = false): ItemState {
  const item = treatItem(world, treat, centerX, bottom, { source: 'drop', value: TREAT_VALUES[treat], shielded })
  world.items.push(item)
  emitEvent(world, { type: 'treat', treat, shielded, x: boxCenterX(item.body), y: bottom - ITEM_SIZE / 2 })
  return item
}

/** A defeated pest landed: it turns into its treat where its feet are. The
 *  treat is its place in the chain's rung of TREAT_LADDER, or after a
 *  shielded defeat WAX_SHIELD_TREAT_STEPS rungs higher, or after a powered
 *  defeat the level's poweredSteps higher: the more of the two, never both
 *  (the ladder tops out).
 *  In a normal round a shielded defeat also drops a power-up beside the
 *  treat, at WAX_SHIELD_ITEM_SHARE: by the round's usual weights (no
 *  dandelion where a warp is barred), never a wax shield. Boss, bonus and
 *  gem rooms keep their own rules: no power-up there. */
export function dropDefeatTreat(world: World, enemy: EnemyState): ItemState {
  const shieldSteps = enemy.shielded ? WAX_SHIELD_TREAT_STEPS : 0
  const levelSteps = enemy.powered ? DIFFICULTY[world.difficulty].poweredSteps : 0
  const place = enemy.chain + Math.max(shieldSteps, levelSteps)
  const treat = spawnTreat(world, treatForChain(place), boxCenterX(enemy.body), boxBottom(enemy.body), enemy.shielded)
  if (enemy.shielded && world.definition.kind === 'normal' && world.random.chance(WAX_SHIELD_ITEM_SHARE)) {
    spawnPowerUp(world, { near: treat, shielded: true })
  }
  return treat
}

/** The bee in the game nearest a box, centre to centre (a tie goes to the
 *  lower slot); null when every bee is out. */
function nearestBeeTo(world: World, body: Box): PlayerState | null {
  let best: PlayerState | null = null
  let bestGap = Infinity
  for (const player of world.players) {
    if (player.phase === 'out') continue
    const gap = distance(boxCenterX(body), boxCenterY(body), boxCenterX(player.body), boxCenterY(player.body))
    if (gap < bestGap) { best = player; bestGap = gap }
  }
  return best
}

/** A pest beaten without a pop landed (§1.173): bee `slot`'s next trophy, the
 *  step of TROPHY_LADDER its trophyStep names (the top one repeats), one step
 *  higher after a shielded defeat (the top stays the top) in place of the
 *  shield's usual raise, and its trophyStep climbs. A defeat with no bee
 *  behind it (-1, or a bee no longer in the game) pays the nearest bee's
 *  step. A powered defeat's points factor multiplies its worth, once. A
 *  shielded defeat in a normal room may still grow its power-up, as a pop's
 *  does. With every bee out it lands the ordinary treat. */
export function dropTrophy(world: World, enemy: EnemyState, slot: PlayerSlot | -1): ItemState {
  const named = slot === -1 ? undefined : playerInSlot(world, slot)
  const player = named && named.phase !== 'out' ? named : nearestBeeTo(world, enemy.body)
  if (!player) return dropDefeatTreat(world, enemy)
  const last = TROPHY_LADDER.length - 1
  const step = Math.min(last, Math.min(last, Math.max(0, player.trophyStep)) + (enemy.shielded ? 1 : 0))
  const trophy = TROPHY_LADDER[step]
  const factor = enemy.powered ? DIFFICULTY[world.difficulty].poweredScore : 1
  const item = treatItem(world, trophy, boxCenterX(enemy.body), boxBottom(enemy.body), {
    source: 'trophy', value: TREAT_VALUES[trophy] * factor, shielded: enemy.shielded,
  })
  world.items.push(item)
  player.trophyStep += 1
  emitEvent(world, { type: 'trophy', player: player.slot, step: step + 1, x: boxCenterX(item.body), y: boxCenterY(item.body) })
  if (enemy.shielded && world.definition.kind === 'normal' && world.random.chance(WAX_SHIELD_ITEM_SHARE)) {
    spawnPowerUp(world, { near: item, shielded: true })
  }
  return item
}

/** A won round's tally for bee `slot` (§1.172): `tally.count` treats of
 *  `tally.kind` (one step up TALLY_TREATS while the bee's wax shield is up;
 *  the last stays the last) dropping from the top of the view above the bee,
 *  each TALLY_GAP of falling behind the one before, source 'tally', after
 *  one 'tally'. They are ordinary treats: TREAT_LIFE, and the rose draws
 *  them. A bee out of the game rains nothing. */
export function rainTally(world: World, slot: PlayerSlot, tally: Tally): void {
  const player = playerInSlot(world, slot)
  if (!player || player.phase === 'out' || !(tally.count >= 1)) return
  const at = TALLY_TREATS.indexOf(tally.kind)
  const kind = player.shield > 0 && at >= 0 ? TALLY_TREATS[Math.min(TALLY_TREATS.length - 1, at + 1)] : tally.kind
  const count = Math.floor(tally.count)
  emitEvent(world, { type: 'tally', player: slot, sum: tally.sum, kind, count })
  const x = boxCenterX(player.body)
  for (let i = 0; i < count; i++) {
    // Every treat falls at MAX_FALL_SPEED once it is under way, so starting
    // each this much higher lands it TALLY_GAP after the one below it.
    const bottom = world.viewTop - i * TALLY_GAP * MAX_FALL_SPEED
    world.items.push(treatItem(world, kind, x, bottom, { source: 'tally', value: TREAT_VALUES[kind] }))
  }
}

/** The round turns: every tally treat still lying is paid to the bee nearest
 *  it, as if it were collected ('collect' with source 'tally'), so a short
 *  clear never loses one. */
export function payTallyLeftovers(world: World): void {
  for (const item of world.items.filter(lying => lying.source === 'tally')) {
    const player = nearestBeeTo(world, item.body)
    if (player) collectItem(world, player, item)
  }
}

/** The round's charm (§1.190), hanging in the middle of its cell for the
 *  whole round: never falling, never fading, never drawn by the rose. Its
 *  colour's treat and worth, source 'charm'. */
export function spawnCharm(world: World, colour: CharmColour, point: GridPoint): ItemState {
  const treat = CHARM_TREATS[colour]
  const item: ItemState = {
    id: nextEntityId(world),
    kind: 'treat',
    treat,
    power: null,
    keepsake: null,
    passive: null,
    row: null,
    source: 'charm',
    large: false,
    value: TREAT_VALUES[treat],
    body: { x: (point.col + 0.5) * TILE - ITEM_SIZE / 2, y: (point.row + 0.5) * TILE - ITEM_SIZE / 2, w: ITEM_SIZE, h: ITEM_SIZE },
    vy: 0,
    grounded: true,
    age: 0,
    life: Infinity,
    floating: true,
    shielded: false,
  }
  world.items.push(item)
  return item
}

/** The colour of a charm treat; null for any other treat. */
function charmColourOf(treat: TreatKind): CharmColour | null {
  return CHARM_COLOURS.find(colour => CHARM_TREATS[colour] === treat) ?? null
}

/** The gem a gem room hangs in a row of a round `rows` high: GEM_KINDS split
 *  the rows into even bands, the dearest gem in the top band and the least
 *  in the bottom one. */
export function gemForRow(row: number, rows: number): TreatKind {
  const last = GEM_KINDS.length - 1
  const band = Math.floor((row * GEM_KINDS.length) / rows) || 0
  return GEM_KINDS[last - clamp(band, 0, last)]
}

/** A treat room's drops, hanging where its map put them for the whole room:
 *  honey drops in a bonus room, gems in a gem room (dearer higher up). */
export function spawnBonusDrops(world: World, life: number): ItemState[] {
  const gems = world.definition.kind === 'gem'
  return world.round.treats.map(point => {
    const treat: TreatKind = gems ? gemForRow(point.row, world.terrain.rows) : 'honey-drop'
    const item: ItemState = {
      id: nextEntityId(world),
      kind: 'treat',
      treat,
      power: null,
      keepsake: null,
      passive: null,
      row: null,
      source: 'drop',
      large: false,
      value: TREAT_VALUES[treat],
      body: { x: (point.col + 0.5) * TILE - ITEM_SIZE / 2, y: (point.row + 0.5) * TILE - ITEM_SIZE / 2, w: ITEM_SIZE, h: ITEM_SIZE },
      vy: 0,
      grounded: true,
      age: 0,
      life,
      floating: true,
      shielded: false,
    }
    world.items.push(item)
    return item
  })
}

/** One thing the round's draw may grow: its kind, its weight, and the item row it is. */
interface DrawEntry {
  readonly kind: DrawnPowerUp
  readonly weight: number
  readonly row: string | null
}

/** Is this item effect one the round's draw grows? */
function isDrawnEffect(effect: ItemEffect): effect is DrawnPowerUp {
  return Object.prototype.hasOwnProperty.call(POWER_UP_WEIGHTS, effect)
}

/** What the draw may grow here, in order: the plan's growable rows with a
 *  weight above 0 when it has them (each weighed on its own), otherwise
 *  POWER_UP_WEIGHTS; never `leaveOut`, the dandelion only where warping
 *  ahead is allowed (world.warpAllowed), and the swarm call never in a goal
 *  climb or a boss room. */
function drawEntries(world: World, leaveOut: PowerUpKind | null): DrawEntry[] {
  const all: DrawEntry[] = world.growable
    ? world.growable.flatMap(item => (isDrawnEffect(item.effect) && item.weight > 0 ? [{ kind: item.effect, weight: item.weight, row: item.id }] : []))
    : POWER_UP_KINDS.map(kind => ({ kind, weight: POWER_UP_WEIGHTS[kind], row: null }))
  const noSwarm = world.climb !== null || world.definition.kind === 'boss'
  return all.filter(entry => (world.warpAllowed || entry.kind !== 'dandelion') && entry.kind !== leaveOut
    && !(noSwarm && entry.kind === 'swarm-call'))
}

/** One of `entries` by weight, on one draw; null when there are none. */
function pickByWeight<T extends { readonly weight: number }>(world: World, entries: readonly T[]): T | null {
  if (!entries.length) return null
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0)
  let roll = world.random.range(0, total)
  for (const entry of entries) {
    roll -= entry.weight
    if (roll < 0) return entry
  }
  return entries[entries.length - 1]
}

/** The round's draw (§1.181): first a family by FAMILY_WEIGHTS among those
 *  with something to grow here, never the one the last numbered round grew
 *  (`run.lastFamily`), then a kind inside it by weight. With no family left
 *  the flat draw stands. The run remembers the family grown. */
function pickRoundPowerUp(world: World): DrawEntry | null {
  const entries = drawEntries(world, null)
  const families = ITEM_FAMILIES
    .filter(family => family !== world.run.lastFamily && entries.some(entry => ITEM_FAMILY[entry.kind] === family))
    .map(family => ({ family, weight: FAMILY_WEIGHTS[family] }))
  const family: ItemFamily | null = pickByWeight(world, families)?.family ?? null
  const picked = pickByWeight(world, family ? entries.filter(entry => ITEM_FAMILY[entry.kind] === family) : entries)
  if (picked) world.run.lastFamily = ITEM_FAMILY[picked.kind]
  return picked
}

/** The box of a one-tile item standing on a spot. */
function itemBoxOn(spot: RestingSpot): Box {
  return { x: spot.x - ITEM_SIZE / 2, y: spot.y - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE }
}

/** The resting spots whose item would stand wholly inside the view; every
 *  spot when none does. A one-screen round's view holds them all. */
function spotsInView(world: World): RestingSpot[] {
  const spots = world.terrain.restingSpots()
  const bottom = viewBottom(world)
  const seen = spots.filter(spot => spot.y - ITEM_SIZE >= world.viewTop && spot.y <= bottom)
  return seen.length ? seen : spots
}

/** The farthest from the playing bees of POWER_UP_SPOT_DRAWS spots drawn at
 *  random (the first drawn when no bee is playing). */
function spotAwayFromBees(world: World, spots: readonly RestingSpot[]): RestingSpot {
  const bees = world.players.filter(player => player.phase === 'playing')
  let best = spots[0]
  let bestDistance = -1
  for (let i = 0; i < POWER_UP_SPOT_DRAWS; i++) {
    const spot = world.random.pick(spots)
    const near = bees.length
      ? Math.min(...bees.map(bee => distance(spot.x, spot.y, boxCenterX(bee.body), boxCenterY(bee.body))))
      : Infinity
    if (near > bestDistance) { bestDistance = near; best = spot }
  }
  return best
}

/** The spot nearest `body` whose item would touch neither it nor any item
 *  already lying, so prizes grown together never stack. Failing that, the
 *  nearest whose item would not touch `body`, then the nearest of all.
 *  Draws nothing at random. */
function spotNear(spots: readonly RestingSpot[], body: Box, items: readonly ItemState[]): RestingSpot {
  const x = boxCenterX(body)
  const y = boxCenterY(body)
  let nearest = spots[0]
  let nearestGap = Infinity
  let free: RestingSpot | null = null
  let freeGap = Infinity
  let clear: RestingSpot | null = null
  let clearGap = Infinity
  for (const spot of spots) {
    const gap = distance(spot.x, spot.y, x, y)
    if (gap < nearestGap) { nearest = spot; nearestGap = gap }
    const box = itemBoxOn(spot)
    if (boxesOverlap(box, body)) continue
    if (gap < freeGap) { free = spot; freeGap = gap }
    if (gap < clearGap && !items.some(item => boxesOverlap(box, item.body))) { clear = spot; clearGap = gap }
  }
  return clear ?? free ?? nearest
}

/** A power-up on a resting spot in the view (anywhere when the view has
 *  none). It grows away from the bees (the farthest of POWER_UP_SPOT_DRAWS
 *  random spots), or, given `near`, right beside that bee (a lucky score's
 *  power-up) or that treat (a shielded defeat's). `kind` picks one;
 *  otherwise it is drawn by weight from the plan's growable rows (POWER_UP_
 *  WEIGHTS without a plan): a dandelion only where the round allows a warp,
 *  the swarm call never in a goal climb, and for a `shielded` drop (a
 *  shielded defeat's) never a wax shield. The round's own draw (no kind, no
 *  `near`, not shielded) picks the family first (§1.181). `source` says how
 *  it came (a drawn power-up when absent) and `row` the item, task or ladder
 *  row it grew from (a drawn row's id when absent). Returns null when the
 *  round has nowhere to put it, or nothing it may grow. */
export function spawnPowerUp(
  world: World,
  options: {
    kind?: PowerUpKind; near?: { readonly body: Box }; shielded?: boolean; source?: ItemSource; row?: string | null
  } = {},
): ItemState | null {
  const spots = spotsInView(world)
  if (!spots.length) return null
  const shielded = options.shielded ?? false
  const best = options.near ? spotNear(spots, options.near.body, world.items) : spotAwayFromBees(world, spots)
  let power: PowerUpKind
  let drawnRow: string | null = null
  if (options.kind) {
    power = options.kind
  } else {
    const roundDraw = !options.near && !shielded
    const picked = roundDraw ? pickRoundPowerUp(world) : pickByWeight(world, drawEntries(world, shielded ? 'wax-shield' : null))
    if (!picked) return null
    power = picked.kind
    drawnRow = picked.row
  }
  const item: ItemState = {
    id: nextEntityId(world),
    kind: 'power',
    treat: null,
    power,
    keepsake: null,
    passive: null,
    row: options.row ?? drawnRow,
    source: options.source ?? 'power-up',
    large: false,
    value: POWER_UP_SCORE,
    body: itemBoxOn(best),
    vy: 0,
    grounded: true,
    age: 0,
    life: POWER_UP_LIFE,
    floating: false,
    shielded,
  }
  world.items.push(item)
  emitEvent(world, { type: 'power-up', power, x: best.x, y: best.y - ITEM_SIZE / 2 })
  return item
}

/** Draw a treat toward the nearest playing bee with the rose on within its
 *  stage's ROSE_REACH_OF, centre to centre (a tie goes to the lower slot),
 *  through anything between them. True when it was drawn this step. */
function drawToRose(item: ItemState, roses: readonly PlayerState[], dt: number): boolean {
  const x = boxCenterX(item.body)
  const y = boxCenterY(item.body)
  let bee: PlayerState | null = null
  let gap = Infinity
  for (const candidate of roses) {
    const away = distance(x, y, boxCenterX(candidate.body), boxCenterY(candidate.body))
    if (away > ROSE_REACH_OF[perkStageOf(candidate, 'rose')]) continue
    if (!bee || away < gap || (away === gap && candidate.slot < bee.slot)) { bee = candidate; gap = away }
  }
  if (!bee) return false
  if (gap > 0) {
    const step = Math.min(gap, ROSE_PULL_SPEED * dt)
    item.body.x += ((boxCenterX(bee.body) - x) / gap) * step
    item.body.y += ((boxCenterY(bee.body) - y) / gap) * step
  }
  item.vy = 0
  // Let go, it falls from where it is (a hanging drop keeps hanging).
  if (!item.floating) item.grounded = false
  return true
}

/** Items fall to the ground (floating ones hang), age, and go when their time
 *  is up. A treat near a bee with the rose on drifts to it instead of falling.
 *  An item landing on a trampoline hops up again. */
export function updateItems(world: World, dt: number): void {
  const terrain = world.terrain
  const roses = world.players.filter(player => player.phase === 'playing' && perkStageOf(player, 'rose') > 0)
  for (const item of world.items) {
    item.age += dt
    // The charm hangs where the map put it: the rose never draws it.
    if (roses.length && item.kind === 'treat' && item.source !== 'charm' && drawToRose(item, roses, dt)) continue
    if (item.floating) continue
    if (!item.grounded || !terrain.standsOnBlock(item.body)) {
      item.grounded = false
      item.vy = Math.min(MAX_FALL_SPEED, item.vy + GRAVITY * dt)
      const move = terrain.moveY(item.body, item.vy * dt)
      terrain.wrap(item.body)
      if (move.landed && terrain.standsOnTrampoline(item.body)) {
        // It hops up again and stays in the air: nothing rests on a trampoline.
        item.vy = -TRAMPOLINE_ITEM_SPEED
        emitEvent(world, { type: 'trampoline', player: -1, x: boxCenterX(item.body), y: boxBottom(item.body) })
      } else if (move.landed) {
        item.grounded = true
        item.vy = 0
      }
    }
  }
  world.items = world.items.filter(item => item.age < item.life)
}

// ── growths: one a step ──────────────────────────────────────────────────

/** The box of an item `size` wide and high standing on a spot. */
function boxOnSpot(spot: RestingSpot, size: number): Box {
  return { x: spot.x - size / 2, y: spot.y - size, w: size, h: size }
}

/** The spots whose item (`size` wide) would touch no item already lying (B2#24). */
function freeSpots(world: World, spots: readonly RestingSpot[], size = ITEM_SIZE): RestingSpot[] {
  return spots.filter(spot => !world.items.some(item => boxesOverlap(boxOnSpot(spot, size), item.body)))
}

/** The first of `lists` that is not empty; the last when every one is. */
function firstFilled(...lists: readonly RestingSpot[][]): RestingSpot[] {
  return lists.find(list => list.length > 0) ?? lists[lists.length - 1]
}

/** Each spot's distance from the nearest playing bee (0 for every spot when none plays). */
function gapsFromBees(world: World, spots: readonly RestingSpot[]): number[] {
  const bees = world.players.filter(player => player.phase === 'playing')
  return spots.map(spot => (bees.length
    ? Math.min(...bees.map(bee => distance(spot.x, spot.y, boxCenterX(bee.body), boxCenterY(bee.body))))
    : 0))
}

/** The centres of the round's gathering points: one a band in a tall round, else the one. */
function gatherCentres(world: World): { x: number; y: number }[] {
  const points = world.definition.gathers?.length ? world.definition.gathers : [world.definition.gather]
  return points.map(point => ({ x: (point.col + 0.5) * TILE, y: (point.row + 0.5) * TILE }))
}

/** Where a dealt item grows (§1.107): the spot in view at the median distance
 *  from the nearest playing bee (the lower median of an even count; reading
 *  order breaks a tie), never within PASSIVE_GATHER_CLEAR of a gathering
 *  point and never on an item. Failing that, any free spot in view, then any
 *  in view. Draws nothing. Null when the round has nowhere to rest. */
function medianSpot(world: World): RestingSpot | null {
  const inView = spotsInView(world)
  const gathers = gatherCentres(world)
  const clear = inView.filter(spot =>
    gathers.every(point => distance(spot.x, spot.y - ITEM_SIZE / 2, point.x, point.y) >= PASSIVE_GATHER_CLEAR))
  const pool = firstFilled(freeSpots(world, clear), freeSpots(world, inView), inView)
  if (!pool.length) return null
  const gaps = gapsFromBees(world, pool)
  const order = pool.map((_, index) => index).sort((a, b) => gaps[a] - gaps[b] || a - b)
  return pool[order[Math.floor((order.length - 1) / 2)]]
}

/** Where the ladder's points item grows (D3§6b.2): the free spot in view
 *  farthest from the nearest playing bee, the first in reading order on a
 *  tie; in a goal climb, the free spot nearest the hive door (§1.167). Draws
 *  nothing. Null when the round has nowhere to rest. */
function ladderSpot(world: World, size: number): RestingSpot | null {
  const climb = world.climb
  if (climb) {
    const all = world.terrain.restingSpots()
    const pool = firstFilled(freeSpots(world, all, size), all)
    const doorX = boxCenterX(climb.door)
    const doorY = boxCenterY(climb.door)
    let best: RestingSpot | null = null
    let bestGap = Infinity
    for (const spot of pool) {
      const gap = distance(spot.x, spot.y, doorX, doorY)
      if (gap < bestGap) { best = spot; bestGap = gap }
    }
    return best
  }
  const inView = spotsInView(world)
  const pool = firstFilled(freeSpots(world, inView, size), inView)
  if (!pool.length) return null
  const gaps = gapsFromBees(world, pool)
  let best = 0
  for (let i = 1; i < pool.length; i++) if (gaps[i] > gaps[best]) best = i
  return pool[best]
}

/** Where a keepsake grows: the free spot in view whose distance from (x, y)
 *  is nearest KEEPSAKE_DISTANCE, the first in reading order on a tie. */
function keepsakeSpot(world: World, x: number, y: number): RestingSpot | null {
  const inView = spotsInView(world)
  const pool = firstFilled(freeSpots(world, inView), inView)
  let best: RestingSpot | null = null
  let bestMiss = Infinity
  for (const spot of pool) {
    const miss = Math.abs(distance(spot.x, spot.y, x, y) - KEEPSAKE_DISTANCE)
    if (miss < bestMiss) { best = spot; bestMiss = miss }
  }
  return best
}

/** A world's keepsake grows near (x, y) and lasts the rest of the round.
 *  When it is the round's planned chance it carries its set's place (as its
 *  `row`) and its world's worth; otherwise KEEPSAKE_VALUE_FIRST and no row.
 *  Returns null when there is no spot. */
export function spawnKeepsake(world: World, keepsake: KeepsakeKind, x: number, y: number): ItemState | null {
  const spot = keepsakeSpot(world, x, y)
  if (!spot) return null
  const chance = world.keepsake
  const planned = isKeepsakeChanceInPlan(chance) && chance.kind === keepsake ? chance : null
  const item: ItemState = {
    id: nextEntityId(world),
    kind: 'keepsake',
    treat: null,
    power: null,
    keepsake,
    passive: null,
    row: planned ? keepsakeKey(planned.set, planned.index) : null,
    source: 'keepsake',
    large: false,
    value: planned ? planned.value : KEEPSAKE_VALUE_FIRST,
    body: itemBoxOn(spot),
    vy: 0,
    grounded: true,
    age: 0,
    life: Infinity,
    floating: false,
    shielded: false,
  }
  world.items.push(item)
  emitEvent(world, { type: 'keepsake-grow', keepsake, x: spot.x, y: spot.y - ITEM_SIZE / 2 })
  return item
}

/** A task's reward grows beside the bee that earned it (its point when that
 *  bee is gone): an action item as a power-up of its effect, a points item
 *  as a treat of its look and worth. Both carry source 'task'. */
function growReward(world: World, growth: Extract<Growth, { readonly kind: 'reward' }>): void {
  const bee = playerInSlot(world, growth.player)
  const near = bee ?? { body: { x: growth.x - ITEM_SIZE / 2, y: growth.y - ITEM_SIZE / 2, w: ITEM_SIZE, h: ITEM_SIZE } }
  const reward = growth.reward
  if (reward.kind === 'item') {
    spawnPowerUp(world, { kind: reward.effect, near, source: 'task', row: reward.item })
    return
  }
  const spots = spotsInView(world)
  if (!spots.length) return
  const spot = spotNear(spots, near.body, world.items)
  const item = treatItem(world, reward.look, spot.x, spot.y, { source: 'task', value: reward.value, row: growth.row })
  item.grounded = true
  world.items.push(item)
  emitEvent(world, { type: 'treat', treat: reward.look, shielded: false, x: spot.x, y: spot.y - ITEM_SIZE / 2 })
}

/** The ladder's points item grows, once a round: its look and worth, drawn
 *  large (LADDER_LARGE_BODY tiles) for the large prize, and 'ladder' 'grow'. */
function growLadder(world: World): void {
  const ladder = world.ladder
  if (!ladder || ladder.grown) return
  const size = ladder.large ? ITEM_SIZE * LADDER_LARGE_BODY : ITEM_SIZE
  const spot = ladderSpot(world, size)
  if (!spot) return
  const item: ItemState = {
    id: nextEntityId(world),
    kind: 'treat',
    treat: ladder.look,
    power: null,
    keepsake: null,
    passive: null,
    row: ladder.row,
    source: 'ladder',
    large: ladder.large,
    value: ladder.value,
    body: boxOnSpot(spot, size),
    vy: 0,
    grounded: true,
    age: 0,
    life: ladder.large ? LADDER_LARGE_LIFE : LADDER_LIFE,
    floating: false,
    shielded: false,
  }
  world.items.push(item)
  ladder.grown = true
  emitEvent(world, {
    type: 'ladder', phase: 'grow', step: ladder.step, value: ladder.value, large: ladder.large,
    x: spot.x, y: spot.y - size / 2,
  })
}

/** A dealt item grows on the median spot (§1.107, §1.129, §1.148): the
 *  hushbell as a passive item worth nothing, the compass and the reed pipe
 *  as power-ups. Each is source 'dealt' and carries its item row. */
function growDealt(world: World, growth: Extract<Growth, { readonly kind: 'passive' | 'compass' | 'reed' }>): void {
  const spot = medianSpot(world)
  if (!spot) return
  const x = spot.x
  const y = spot.y - ITEM_SIZE / 2
  const base = {
    id: nextEntityId(world), treat: null, keepsake: null, row: growth.row, source: 'dealt' as const, large: false,
    body: itemBoxOn(spot), vy: 0, grounded: true, age: 0, floating: false, shielded: false,
  }
  if (growth.kind === 'passive') {
    world.items.push({
      ...base, kind: 'passive', power: null, passive: { kind: growth.passive, rounds: growth.rounds }, value: 0, life: HUSHBELL_LIFE,
    })
    emitEvent(world, { type: 'passive', phase: 'grow', kind: growth.passive, rounds: growth.rounds, x, y })
    return
  }
  const power = growth.kind === 'compass' ? 'waggle-compass' : 'reed-pipe'
  world.items.push({
    ...base, kind: 'power', power, passive: null, value: POWER_UP_SCORE, life: growth.kind === 'compass' ? COMPASS_LIFE : REED_LIFE,
  })
  emitEvent(world, { type: 'power-up', power, x, y })
}

/** In 'playing' and the clear: the oldest growth waiting its turn grows, at
 *  most one a step (D3§6b.3). One with nowhere to grow is let go. */
export function growPending(world: World): void {
  const growth = world.growths.shift()
  if (!growth) return
  switch (growth.kind) {
    case 'keepsake':
      spawnKeepsake(world, growth.keepsake, growth.x, growth.y)
      return
    case 'reward':
      growReward(world, growth)
      return
    case 'ladder':
      growLadder(world)
      return
    case 'passive':
    case 'compass':
    case 'reed':
      growDealt(world, growth)
      return
    default: {
      const unhandled: never = growth
      return unhandled
    }
  }
}

// ── flourishes ───────────────────────────────────────────────────────────

/** A flourish begins around this bee (§1.193, §1.194): the world holds still
 *  for FLOURISH_HOLD, and 'flourish' is said. Never while one plays, never
 *  in a maze, only for a bee in play, never within FLOURISH_REST of this
 *  bee's last one, and never with flourishes Off (§1.195: the item's popup
 *  alone). True when it began. */
export function startFlourish(world: World, player: PlayerState, kind: FlourishKind): boolean {
  if (world.flourish || world.maze || world.definition.kind === 'maze' || player.phase !== 'playing') return false
  if (!world.flourishHolds || player.flourishRest > 0) return false
  player.flourishRest = FLOURISH_REST
  world.flourish = { player: player.slot, kind, left: FLOURISH_HOLD }
  emitEvent(world, { type: 'flourish', player: player.slot, kind })
  return true
}

/** A bee took a perk it already holds: the perk climbs one stage for the
 *  round, up to PERK_STAGES, and 'perk-stage' follows the pickup's 'collect'.
 *  Never in a won round. A reed stage-up sets the range to Long. */
export function raisePerkStage(world: World, player: PlayerState, perk: StagedPerk): void {
  if (roundIsWon(world)) return
  const stage = player.perkStages[perk]
  if (stage >= PERK_STAGES) return
  player.perkStages[perk] = stage + 1
  if (perk === 'reed-pipe') player.rangeStop = RANGE_STOPS - 1
  emitEvent(world, {
    type: 'perk-stage', player: player.slot, perk, stage: stage + 1, x: boxCenterX(player.body), y: boxCenterY(player.body),
  })
}

/** A bee took a waggle compass. Outside a won round, and when it holds none,
 *  it holds this one for the round and the compass brings a stinger bubble up
 *  under it at once, when the room sends them and there is room for one. */
export function takeCompass(world: World, player: PlayerState, item: ItemState): void {
  if (roundIsWon(world) || player.compass !== null) return
  player.compass = item.row ?? item.power
  const showing = world.bubbles.filter(bubble => bubble.cargo.type === 'special' && bubble.phase !== 'popping').length
  if (hasStingerStream(world) && showing < MAX_SPECIAL_BUBBLES) {
    world.specialTimer = 0
    world.specialRiseX = boxCenterX(player.body)
  }
}

/** A bee touched an item. A treat and a power-up score and emit 'collect';
 *  a power-up then takes effect, a perk already held climbing a stage. A
 *  passive scores nothing and emits no 'collect': the hive takes it. */
export function collectItem(world: World, player: PlayerState, item: ItemState): void {
  const index = world.items.indexOf(item)
  if (index < 0 || player.phase === 'out') return
  world.items.splice(index, 1)
  noteLadderTaken(world, item)
  const x = boxCenterX(item.body)
  const y = boxCenterY(item.body)
  switch (item.kind) {
    case 'passive':
      if (item.passive) grantPassive(world, item.passive.kind, item.passive.rounds, item.row, player.slot, x, y)
      return
    case 'keepsake':
      addScore(world, player.slot, item.value)
      if (item.keepsake) emitEvent(world, { type: 'keepsake', player: player.slot, keepsake: item.keepsake, value: item.value, x, y })
      takeKeepsake(world, player.slot, item.row)
      return
    case 'treat': {
      addScore(world, player.slot, item.value)
      if (!item.treat) return
      if (item.floating && world.bonus) world.bonus.collected += 1
      emitEvent(world, { type: 'collect', player: player.slot, item: item.treat, value: item.value, source: item.source, x, y })
      const colour = item.source === 'charm' ? charmColourOf(item.treat) : null
      if (colour) {
        emitEvent(world, { type: 'charm', player: player.slot, colour })
        if (world.charm) world.charm.taken = true
      }
      // The top trophy taken sets off a flourish, the first time in a round (§1.193).
      if (item.source === 'trophy' && item.treat === TROPHY_LADDER[TROPHY_LADDER.length - 1] && !world.topTrophyFlourished) {
        world.topTrophyFlourished = true
        startFlourish(world, player, 'trophy')
      }
      return
    }
    case 'power':
      addScore(world, player.slot, item.value)
      if (item.power) takePower(world, player, item, x, y)
      return
    default: {
      const unhandled: never = item.kind
      return unhandled
    }
  }
}

/** A keepsake taken: the run holds it (once), and when its set is now whole
 *  the set pays. `key` is its `<set>#<index>`; a keepsake with none is only
 *  scored. */
function takeKeepsake(world: World, slot: PlayerSlot, key: string | null): void {
  const at = key ? key.lastIndexOf('#') : -1
  if (!key || at <= 0 || world.run.keepsakes.includes(key)) return
  world.run.keepsakes.push(key)
  const set = key.slice(0, at)
  if (setHeld(world.run, set)) payKeepsakeSet(world, set, slot)
}

/** The skill whose perk this is, when one grows it. */
function skillOfPerk(perk: PerkKind): PerkSource['skill'] {
  return SKILL_KINDS.find(skill => SKILL_PERKS[skill] === perk)
}

/** Where a perk gained from this item came from, for the tooltip. */
function perkSourceOf(item: ItemState, perk: PerkKind): PerkSource {
  switch (item.source) {
    case 'lucky': return { how: 'lucky', row: item.row }
    case 'task': return { how: 'task', row: item.row }
    case 'dealt': return { how: 'dealt', row: item.row }
    case 'skill': {
      const skill = skillOfPerk(perk)
      return skill ? { how: 'skill', row: item.row, skill } : { how: 'skill', row: item.row }
    }
    case 'power-up':
    case 'drop':
    case 'boss':
    case 'ladder':
    case 'keepsake':
    case 'tally':
    case 'trophy':
    case 'charm':
      return { how: 'power-up', row: item.row }
    default: {
      const unhandled: never = item.source
      return unhandled
    }
  }
}

/** A power-up's 'collect', then what it does. */
function takePower(world: World, player: PlayerState, item: ItemState, x: number, y: number): void {
  const power = item.power
  if (!power) return
  emitEvent(world, { type: 'collect', player: player.slot, item: power, value: item.value, source: item.source, x, y })
  switch (power) {
    // Repeat perks climb a stage. A new Wings pickup replaces its tank.
    case 'nectar':
    case 'shoe':
    case 'wings':
    case 'umbrella':
    case 'clover':
    case 'mint':
    case 'thistle':
    case 'rose':
    case 'reed-pipe':
      if (player.powers[power]) {
        const before = player.perkStages[power]
        raisePerkStage(world, player, power)
        if (power === 'wings') giveWings(player)
        // A perk raised to its top stage sets off a flourish (§1.193).
        if (before < PERK_STAGES && player.perkStages[power] === PERK_STAGES) startFlourish(world, player, 'perk-stage')
        break
      }
      if (power === 'wings') giveWings(player)
      else player.powers[power] = true
      // Where it came from is written when it is gained, never on a stage-up.
      player.perkSources[power] = perkSourceOf(item, power)
      if (power === 'reed-pipe') player.rangeStop = RANGE_STOPS - 1
      break
    case 'waggle-compass': takeCompass(world, player, item); break
    case 'wax-shield': player.shield = WAX_SHIELD_TIME; break
    case 'thunder-flower': {
      const chainId = startChain(world)
      const cx = boxCenterX(player.body)
      const cy = boxCenterY(player.body)
      for (let i = 0; i < THUNDER_SPARKS; i++) {
        const angle = (i / THUNDER_SPARKS) * Math.PI * 2
        fireSpark(world, cx, cy, Math.cos(angle) * SPARK_SPEED, Math.sin(angle) * SPARK_SPEED, player.slot, chainId)
      }
      startFlourish(world, player, 'thunder-flower')
      break
    }
    case 'dandelion': world.warp = Math.max(world.warp, WARP_ROUNDS); break
    // The strike items (§1.182): the taker's swarm sets out, or its pollen
    // shots leave it; the sweep and the shots themselves are projectiles.ts'.
    case 'swarm-call':
      emitEvent(world, { type: 'swarm', player: player.slot })
      world.swarms.push(startSwarm(player.slot, boxCenterX(player.body), startChain(world)))
      startFlourish(world, player, 'swarm-call')
      break
    case 'pollen-burst':
      // The take says 'pollen-burst'; the shots themselves say 'shoot' (§1.182).
      emitEvent(world, { type: 'pollen-burst', player: player.slot })
      firePollenBurst(world, boxCenterX(player.body), boxCenterY(player.body), player.slot, startChain(world))
      startFlourish(world, player, 'pollen-burst')
      break
    default: {
      const unhandled: never = power
      return unhandled
    }
  }
}

/** How far a bee's bubbles fly, as a factor of the plain distance: the bee's
 *  bubble distance from the options (held to SHOT_DISTANCE_MIN..MAX; a value
 *  that is not a number reads as the plain distance), times its range stop
 *  (the reed pipe), times the clover's reach at its stage, never past
 *  SHOT_REACH_MOST. Below 1 is a handicap the player chose: the round checks
 *  keep the plain distance. */
export function shotRangeFactor(player: PlayerState): number {
  const chosen = player.settings.shotDistance
  const reach = Number.isFinite(chosen) ? clamp(chosen, SHOT_DISTANCE_MIN, SHOT_DISTANCE_MAX) : 1
  return Math.min(SHOT_REACH_MOST, reach * rangeFactorOf(player) * CLOVER_RANGE_OF[perkStageOf(player, 'clover')])
}
