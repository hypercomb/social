// games/bubble/engine/items.spec.ts
//
// Treats and power-ups: the ladder a pop chain climbs, the score ladder of
// its own that tops out, treats that fall, land, wrap through pits and fade,
// bonus drops that hang, where a power-up grows and how often each kind
// does, and what each one does to the bee that collects it.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition, RoundKind } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  BONUS_TIME, CLOVER_RANGE_FACTOR, FAMILY_WEIGHTS, ITEM_FAMILY, CROWN_CAKE_LIFE, DEFEAT_SCORES, EXTRA_LIFE_FIRST, GEM_ROOM_TIME, GRAVITY,
  ITEM_SIZE, LETTER_WORD, MAX_FALL_SPEED, PLAYER_HEIGHT, PLAYER_WIDTH, POWER_UP_LIFE, POWER_UP_SCORE,
  POLLEN_SHOTS, POWER_UP_SPOT_DRAWS, POWER_UP_WEIGHTS, ROSE_PULL_SPEED, ROSE_REACH, SHOT_DISTANCE_MAX, SHOT_DISTANCE_MIN,
  SPARK_SIZE, SPARK_SPEED, START_LIVES, THUNDER_SPARKS, TILE, TRAMPOLINE_ITEM_SPEED, TREAT_LIFE, TREAT_VALUES,
  WARP_ROUNDS, WAX_SHIELD_ITEM_SHARE, WAX_SHIELD_TIME, WAX_SHIELD_TREAT_STEPS, WORLD_WIDTH,
} from './constants.js'
import { createEnemy } from './enemies.js'
import {
  TREAT_LADDER, collectItem, defeatScore, dropDefeatTreat, gemForRow, shotRangeFactor, spawnBonusDrops, spawnPowerUp,
  spawnTreat, treatForChain, updateItems,
} from './items.js'
import {
  CHARM_TREATS, COMPASS_LIFE, EXTREME_POWERED_SCORE_FACTOR, FLOURISH_HOLD, HUSHBELL_LIFE, LADDER_LARGE_BODY, LADDER_LARGE_LIFE,
  LADDER_LIFE, PASSIVE_GATHER_CLEAR, PERK_STAGES, POWER_UP_CHANCE, POWER_UP_KINDS, REED_LIFE, TALLY_GAP, TALLY_TREATS,
  TROPHY_LADDER,
} from './constants.js'
import { dropTrophy, growPending, payTallyLeftovers, rainTally, spawnCharm } from './items.js'
import type { PlannedItem } from './types.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { boxCenterX, boxCenterY, boxesOverlap, distance } from './geometry.js'
import { Random } from './random.js'
import type {
  Box, DealtPowerUp, DrawnPowerUp, EnemyState, ItemFamily, ItemState, PerkKind, PlayerSlot, PlayerState, PowerUpKind, TreatKind, World,
} from './types.js'
import {
  DEALT_POWER_UPS, GEM_KINDS, ITEM_FAMILIES, PERK_KINDS, defaultBeeSettings, isDealtPowerUp, noPowers, noSkills, plainPerkStages,
} from './types.js'
import { createWorld, viewBottom } from './world.js'

type Grid = string[][]

const FLOOR_TOP = FLOOR_ROW * TILE
const STEP = 1 / 60

function bee(slot: PlayerSlot, x = 40, bottom = FLOOR_TOP): PlayerState {
  return {
    slot,
    body: { x, y: bottom - PLAYER_HEIGHT, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
    vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 0, invulnerable: 0, shield: 0,
    blowCooldown: 0, blowBuffer: 0, blowPose: 0, heldJump: false, heldBlow: false,
    powers: noPowers(), settings: defaultBeeSettings(), jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0,
    score: 0, lives: START_LIVES, letters: [...LETTER_WORD].map(() => false), nextExtraLife: EXTRA_LIFE_FIRST,
    stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false,
    trophyStep: 0, flourishRest: 0,
  }
}

interface WorldSetup {
  readonly build?: (grid: Grid) => void
  readonly kind?: RoundKind
  readonly players?: PlayerState[]
  readonly seed?: number
  /** Start from open air instead of walls and a floor. */
  readonly empty?: boolean
}

function worldOf(setup: WorldSetup = {}): World {
  const grid: Grid = Array.from({ length: ROUND_ROWS }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) =>
      (!setup.empty && (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW) ? '#' : '.')))
  setup.build?.(grid)
  const kind = setup.kind ?? 'normal'
  const definition: RoundDefinition = {
    id: `${kind}-1`, name: 'Items', world: 'orchard', kind, map: grid.map(line => line.join('')), gather: { col: 16, row: 5 },
  }
  return createWorld({ index: 0, definition, lap: 1, seed: setup.seed ?? 1, players: setup.players ?? [] })
}

function run(grid: Grid, from: number, to: number, row: number, character: string): void {
  for (let col = from; col <= to; col++) grid[row][col] = character
}

/** Eight honey drops along row 20, columns 4 to 11. */
const DROPS = (grid: Grid): void => run(grid, 4, 11, 20, '*')

const centerX = (thing: { readonly body: Box }): number => boxCenterX(thing.body)
const centerY = (thing: { readonly body: Box }): number => boxCenterY(thing.body)

function settle(world: World, steps = 400): void {
  for (let i = 0; i < steps; i++) updateItems(world, STEP)
}

// ── the treat ladder ─────────────────────────────────────────────────────

describe('treats along a pop chain', () => {
  it('climbs seven treats, each worth more than the last', () => {
    expect(TREAT_LADDER).toEqual(['berry', 'pear', 'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen'])
    const values = TREAT_LADDER.map(treat => TREAT_VALUES[treat])
    expect(values).toEqual([500, 700, 1000, 2000, 3000, 4000, 6000])
    expect(TREAT_VALUES['crown-cake']).toBeGreaterThan(Math.max(...values))
    expect(TREAT_VALUES['honey-drop']).toBe(500)
  })

  it('gives the nth pest of a chain the nth treat, topping out at the last', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(treatForChain)).toEqual([...TREAT_LADDER])
    expect(treatForChain(8)).toBe('golden-pollen')
    expect(treatForChain(500)).toBe('golden-pollen')
    expect(treatForChain(Infinity)).toBe('golden-pollen')
  })

  it('reads a place below one as the first and a fraction by its whole part', () => {
    expect(treatForChain(0)).toBe('berry')
    expect(treatForChain(-4)).toBe('berry')
    expect(treatForChain(2.9)).toBe('pear')
  })

  it('scores a ladder of its own for each place: 600, 1 500, 3 000, 5 000, 8 000, 12 000, 20 000', () => {
    expect(DEFEAT_SCORES).toEqual([600, 1500, 3000, 5000, 8000, 12000, 20000])
    expect([1, 2, 3, 4, 5, 6, 7].map(defeatScore)).toEqual([...DEFEAT_SCORES])
  })

  it('tops out at the last step and reads a place below one as the first', () => {
    const top = DEFEAT_SCORES[DEFEAT_SCORES.length - 1]
    expect(defeatScore(8)).toBe(top)
    expect(defeatScore(60)).toBe(top)
    expect(defeatScore(2000)).toBe(top)
    expect(defeatScore(Infinity)).toBe(top)
    expect(defeatScore(0)).toBe(DEFEAT_SCORES[0])
    expect(defeatScore(-3)).toBe(DEFEAT_SCORES[0])
    expect(defeatScore(3.7)).toBe(3000)
  })

  it('climbs at every place, and is not the well-known doubling table (1 000 × 2ⁿ⁻¹) at any of them', () => {
    DEFEAT_SCORES.forEach((score, i) => {
      if (i > 0) expect(score).toBeGreaterThan(DEFEAT_SCORES[i - 1])
      expect(score, `place ${i + 1}`).not.toBe(1000 * 2 ** i)
    })
    expect(DEFEAT_SCORES.some((score, i) => i > 0 && score !== 2 * DEFEAT_SCORES[i - 1])).toBe(true)
  })
})

// ── treats on the ground ─────────────────────────────────────────────────

describe('spawnTreat', () => {
  it('stands a treat with its bottom centred on the point, and says so', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'pear', 200, 100)
    expect(item).toEqual({
      id: 1, kind: 'treat', treat: 'pear', power: null, keepsake: null, passive: null, row: null, source: 'drop', large: false,
      value: TREAT_VALUES.pear,
      body: { x: 200 - ITEM_SIZE / 2, y: 100 - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE },
      vy: 0, grounded: false, age: 0, life: TREAT_LIFE, floating: false, shielded: false,
    })
    expect(world.items).toEqual([item])
    expect(world.events).toEqual([{ type: 'treat', treat: 'pear', shielded: false, x: 200, y: 100 - ITEM_SIZE / 2 }])
  })

  it('keeps a treat off the side walls', () => {
    const world = worldOf()
    const left = spawnTreat(world, 'berry', 0, FLOOR_TOP)
    const right = spawnTreat(world, 'berry', WORLD_WIDTH + 50, FLOOR_TOP)
    expect(left.body.x).toBe(TILE)
    expect(right.body.x + right.body.w).toBe(WORLD_WIDTH - TILE)
    expect(world.events.map(event => (event.type === 'treat' ? event.x : null))).toEqual([TILE + ITEM_SIZE / 2, WORLD_WIDTH - TILE - ITEM_SIZE / 2])
  })

  it('makes the crown cake last twice as long', () => {
    expect(CROWN_CAKE_LIFE).toBe(TREAT_LIFE * 2)
    expect(spawnTreat(worldOf(), 'crown-cake', 200, FLOOR_TOP).life).toBe(CROWN_CAKE_LIFE)
  })
})

describe('updateItems', () => {
  it('pulls a treat down by gravity', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'berry', 200, 100)
    updateItems(world, 0.01)
    expect(item.vy).toBeCloseTo(GRAVITY * 0.01)
    expect(item.body.y).toBeCloseTo(100 - ITEM_SIZE + GRAVITY * 0.01 * 0.01)
    expect(item.grounded).toBe(false)
  })

  it('never lets a treat fall faster than MAX_FALL_SPEED', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'berry', 200, 30)
    for (let i = 0; i < 30; i++) {
      updateItems(world, 0.01)
      expect(item.vy).toBeLessThanOrEqual(MAX_FALL_SPEED)
    }
    expect(item.vy).toBe(MAX_FALL_SPEED)
    expect(item.grounded).toBe(false)
  })

  it('lands a treat on the floor and keeps it there', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'berry', 200, 100)
    settle(world, 200)
    expect(item.grounded).toBe(true)
    expect(item.vy).toBe(0)
    expect(item.body.y + item.body.h).toBe(FLOOR_TOP)
    settle(world, 60)
    expect(item.body.y + item.body.h).toBe(FLOOR_TOP)
  })

  it('lands a treat on a ledge', () => {
    const world = worldOf({ build: grid => run(grid, 10, 14, 15, '=') })
    const item = spawnTreat(world, 'pear', 200, 100)
    settle(world, 200)
    expect(item.body.y + item.body.h).toBe(15 * TILE)
  })

  it('settles a treat already standing on the ground without moving it', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'berry', 200, FLOOR_TOP)
    updateItems(world, STEP)
    expect(item.grounded).toBe(true)
    expect(item.body.y + item.body.h).toBe(FLOOR_TOP)
  })

  it('brings a treat that falls through a pit back in at the top, onto what lies below', () => {
    const world = worldOf({ build: grid => { run(grid, 8, 9, FLOOR_ROW, '.'); run(grid, 7, 10, 6, '=') } })
    const item = spawnTreat(world, 'berry', 9 * TILE, FLOOR_TOP - 20)
    let highest = Infinity
    for (let i = 0; i < 400 && !item.grounded; i++) {
      updateItems(world, STEP)
      highest = Math.min(highest, item.body.y)
    }
    expect(highest).toBeLessThan(0) // it came back in above the top
    expect(item.grounded).toBe(true)
    expect(item.body.y + item.body.h).toBe(6 * TILE)
    expect(centerX(item)).toBe(9 * TILE)
  })

  it('takes a treat away when its time is up', () => {
    const world = worldOf()
    const item = spawnTreat(world, 'berry', 200, FLOOR_TOP)
    // TREAT_LIFE is 12.5 s (PRIZE_LIFE_FACTOR, §1.154): 25 half-second steps.
    for (let i = 0; i < TREAT_LIFE / 0.5 - 1; i++) updateItems(world, 0.5)
    expect(world.items).toEqual([item])
    updateItems(world, 0.5)
    expect(world.items).toEqual([])
  })

  it('keeps the crown cake twice as long', () => {
    const world = worldOf()
    spawnTreat(world, 'crown-cake', 200, FLOOR_TOP)
    expect(CROWN_CAKE_LIFE).toBe(TREAT_LIFE * 2)
    for (let i = 0; i < CROWN_CAKE_LIFE / 0.5 - 1; i++) updateItems(world, 0.5)
    expect(world.items).toHaveLength(1)
    updateItems(world, 0.5)
    expect(world.items).toHaveLength(0)
  })
})

// ── bonus drops ──────────────────────────────────────────────────────────

describe('spawnBonusDrops', () => {
  it('hangs a drop in the middle of each cell the map marks, in reading order', () => {
    const world = worldOf({ kind: 'bonus', build: grid => { DROPS(grid); grid[9][20] = '*' } })
    const drops = spawnBonusDrops(world, 15)
    expect(drops).toHaveLength(9)
    expect(world.items).toEqual(drops)
    expect(drops[0].body).toEqual({ x: 20 * TILE, y: 9 * TILE, w: ITEM_SIZE, h: ITEM_SIZE })
    expect(drops[1].body).toEqual({ x: 4 * TILE, y: 20 * TILE, w: ITEM_SIZE, h: ITEM_SIZE })
    for (const drop of drops) {
      expect(drop).toMatchObject({ kind: 'treat', treat: 'honey-drop', power: null, value: TREAT_VALUES['honey-drop'], floating: true, life: 15 })
    }
    expect(new Set(drops.map(drop => drop.id)).size).toBe(9)
    expect(world.events).toEqual([])
  })

  it('never lets a drop fall, and takes them all away when the room\'s time is up', () => {
    const world = worldOf({ kind: 'bonus', build: DROPS })
    const drops = spawnBonusDrops(world, 15)
    const where = drops.map(drop => ({ ...drop.body }))
    for (let i = 0; i < 29; i++) updateItems(world, 0.5)
    expect(drops.map(drop => drop.body)).toEqual(where)
    expect(world.items).toHaveLength(8)
    updateItems(world, 0.5)
    expect(world.items).toHaveLength(0)
  })
})

// ── power-ups ────────────────────────────────────────────────────────────

interface Spot {
  readonly x: number
  readonly y: number
}

/** The POWER_UP_SPOT_DRAWS spots spawnPowerUp draws, replayed on a generator of its own. */
function candidates(seed: number, spots: readonly Spot[]): { readonly drawn: Spot[]; readonly random: Random } {
  const random = new Random(seed)
  return { drawn: Array.from({ length: POWER_UP_SPOT_DRAWS }, () => random.pick(spots)), random }
}

function nearestBee(spot: Spot, players: readonly PlayerState[]): number {
  const playing = players.filter(player => player.phase === 'playing')
  if (!playing.length) return Infinity
  return Math.min(...playing.map(player => distance(spot.x, spot.y, centerX(player), centerY(player))))
}

/** Some ledges to give the power-up somewhere to choose. */
const LEDGES = (grid: Grid): void => {
  run(grid, 3, 9, 20, '=')
  run(grid, 22, 28, 20, '=')
  run(grid, 10, 21, 15, '=')
  run(grid, 4, 12, 10, '=')
  run(grid, 19, 27, 10, '=')
}

/** The round's draw replayed: a family by FAMILY_WEIGHTS among those `kinds`
 *  has, never `last`, then a kind of it by POWER_UP_WEIGHTS. */
function familyDraw(random: Random, kinds: readonly DrawnPowerUp[], last: ItemFamily | null): DrawnPowerUp {
  const families = ITEM_FAMILIES.filter(family => family !== last && kinds.some(kind => ITEM_FAMILY[kind] === family))
  let familyRoll = random.range(0, families.reduce((sum, family) => sum + FAMILY_WEIGHTS[family], 0))
  const family = families.find(each => (familyRoll -= FAMILY_WEIGHTS[each]) < 0)!
  const inFamily = kinds.filter(kind => ITEM_FAMILY[kind] === family)
  let roll = random.range(0, inFamily.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0))
  return inFamily.find(kind => (roll -= POWER_UP_WEIGHTS[kind]) < 0)!
}

/** How often the round's draw grows `kind` out of `kinds` with no family barred. */
function familyShare(kinds: readonly DrawnPowerUp[], kind: DrawnPowerUp): number {
  const families = ITEM_FAMILIES.filter(family => kinds.some(each => ITEM_FAMILY[each] === family))
  const familyTotal = families.reduce((sum, family) => sum + FAMILY_WEIGHTS[family], 0)
  const inFamily = kinds.filter(each => ITEM_FAMILY[each] === ITEM_FAMILY[kind])
  const kindTotal = inFamily.reduce((sum, each) => sum + POWER_UP_WEIGHTS[each], 0)
  return (FAMILY_WEIGHTS[ITEM_FAMILY[kind]] / familyTotal) * (POWER_UP_WEIGHTS[kind] / kindTotal)
}

describe('spawnPowerUp', () => {
  it('grows nothing in a round with nowhere to rest, and draws no chance for it', () => {
    const world = worldOf({ empty: true, seed: 9 })
    expect(spawnPowerUp(world)).toBeNull()
    expect(world.items).toEqual([])
    expect(world.events).toEqual([])
    expect(world.random.next()).toBe(new Random(9).next())
  })

  it('grows on the farthest from the bees of the spots drawn at random', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const players = [bee(0, 40), bee(1, 300, 10 * TILE)]
      const world = worldOf({ build: LEDGES, players, seed })
      const spots = world.terrain.restingSpots()
      const { drawn } = candidates(seed, spots)
      const far = Math.max(...drawn.map(spot => nearestBee(spot, players)))
      const expected = drawn.find(spot => nearestBee(spot, players) === far)
      const item = spawnPowerUp(world, { kind: 'mint' })
      expect(item, `seed ${seed}`).not.toBeNull()
      expect({ x: centerX(item!), y: item!.body.y + item!.body.h }, `seed ${seed}`).toEqual(expected)
    }
  })

  it('grows on average much farther from the bee than a spot picked blindly', () => {
    const players = [bee(0, 40)]
    const spots = worldOf({ build: LEDGES }).terrain.restingSpots()
    const blind = spots.reduce((sum, spot) => sum + nearestBee(spot, players), 0) / spots.length
    let total = 0
    for (let seed = 1; seed <= 200; seed++) {
      const world = worldOf({ build: LEDGES, players, seed })
      const item = spawnPowerUp(world, { kind: 'nectar' })!
      total += nearestBee({ x: centerX(item), y: item.body.y + item.body.h }, players)
    }
    expect(total / 200).toBeGreaterThan(blind * 1.3)
  })

  it('takes the first spot drawn when no bee is playing', () => {
    const resting = bee(0, 40)
    resting.phase = 'dying'
    const world = worldOf({ build: LEDGES, players: [resting], seed: 33 })
    const { drawn } = candidates(33, world.terrain.restingSpots())
    const item = spawnPowerUp(world, { kind: 'clover' })!
    expect({ x: centerX(item), y: item.body.y + item.body.h }).toEqual(drawn[0])
  })

  it('stands the power-up on its spot, on the ground, and says so', () => {
    const world = worldOf({ build: LEDGES, players: [bee(0)], seed: 4 })
    const item = spawnPowerUp(world, { kind: 'wax-shield' })!
    const x = centerX(item)
    const bottom = item.body.y + item.body.h
    expect(item).toMatchObject({
      kind: 'power', treat: null, power: 'wax-shield', value: POWER_UP_SCORE, vy: 0, grounded: true,
      age: 0, life: POWER_UP_LIFE, floating: false,
    })
    expect(item.body.w).toBe(ITEM_SIZE)
    expect(world.terrain.standsOnBlock(item.body)).toBe(true)
    expect(world.events).toEqual([{ type: 'power-up', power: 'wax-shield', x, y: bottom - ITEM_SIZE / 2 }])
    settle(world, 60)
    expect(item.body.y + item.body.h).toBe(bottom)
  })

  // Named re-pin (§1.181): the round's own draw now picks the family first,
  // on the draw after the spots, then the kind inside it on the next.
  it('draws the family, then the kind by weight, on the draws after the spots when none is asked for', () => {
    const kinds = Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]
    for (let seed = 1; seed <= 40; seed++) {
      const world = worldOf({ build: LEDGES, seed })
      const { random } = candidates(seed, world.terrain.restingSpots())
      const expected = familyDraw(random, kinds, null)
      expect(spawnPowerUp(world)!.power, `seed ${seed}`).toBe(expected)
      expect(world.run.lastFamily, `seed ${seed}`).toBe(ITEM_FAMILY[expected])
    }
  })

  // Named re-pin (§1.181): drawn afresh each time (no family last round), a
  // kind comes as often as its family's weight times its share of the family.
  it('grows each kind about as often as its family\'s weight and its own weight say', () => {
    const world = worldOf({ build: LEDGES, seed: 2024 })
    const counts = new Map<PowerUpKind, number>()
    const n = 7000
    for (let i = 0; i < n; i++) {
      world.run.lastFamily = null
      const power = spawnPowerUp(world)!.power!
      counts.set(power, (counts.get(power) ?? 0) + 1)
    }
    const kinds = Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]
    for (const kind of kinds) {
      expect(Math.abs((counts.get(kind) ?? 0) / n - familyShare(kinds, kind)), kind).toBeLessThan(0.02)
    }
  })

  it('never grows a dandelion where warping is not allowed, and shares its weight out in its family', () => {
    const world = worldOf({ build: LEDGES, seed: 77 })
    world.warpAllowed = false
    const counts = new Map<PowerUpKind, number>()
    const n = 6500
    for (let i = 0; i < n; i++) {
      world.run.lastFamily = null
      const power = spawnPowerUp(world)!.power!
      counts.set(power, (counts.get(power) ?? 0) + 1)
    }
    expect(counts.has('dandelion')).toBe(false)
    const kinds = (Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]).filter(kind => kind !== 'dandelion')
    for (const kind of kinds) {
      expect(Math.abs((counts.get(kind) ?? 0) / n - familyShare(kinds, kind)), kind).toBeLessThan(0.02)
    }
  })

  it('grows the same thing in the same place for the same seed', () => {
    const grow = (): ItemState => spawnPowerUp(worldOf({ build: LEDGES, players: [bee(0)], seed: 515 }))!
    const a = grow()
    const b = grow()
    expect([a.power, a.body]).toEqual([b.power, b.body])
  })
})

// ── collecting ───────────────────────────────────────────────────────────

describe('collectItem', () => {
  it('scores a treat, takes it away and says where it was', () => {
    const player = bee(0)
    const world = worldOf({ players: [player] })
    const item = spawnTreat(world, 'honey-jar', 200, FLOOR_TOP)
    world.events.length = 0
    collectItem(world, player, item)
    expect(player.score).toBe(TREAT_VALUES['honey-jar'])
    expect(world.items).toEqual([])
    expect(world.events).toEqual([
      { type: 'collect', player: 0, item: 'honey-jar', value: TREAT_VALUES['honey-jar'], source: 'drop', x: 200, y: FLOOR_TOP - ITEM_SIZE / 2 },
    ])
  })

  it('collects an item only once', () => {
    const player = bee(0)
    const world = worldOf({ kind: 'bonus', build: DROPS, players: [player] })
    const [drop] = spawnBonusDrops(world, 15)
    collectItem(world, player, drop)
    collectItem(world, player, drop)
    expect(player.score).toBe(TREAT_VALUES['honey-drop'])
    expect(world.bonus?.collected).toBe(1)
    expect(world.events).toHaveLength(1)
  })

  it('counts a bonus room\'s drops, and nothing else, toward the sweep', () => {
    const player = bee(0)
    const world = worldOf({ kind: 'bonus', build: DROPS, players: [player] })
    const drops = spawnBonusDrops(world, 15)
    collectItem(world, player, drops[3])
    collectItem(world, player, drops[5])
    collectItem(world, player, spawnTreat(world, 'berry', 300, FLOOR_TOP))
    expect(world.bonus).toEqual({ timer: BONUS_TIME, total: 8, collected: 2 })
    expect(world.items).toHaveLength(6)
  })

  it('scores a hanging drop in a round with no bonus clock without counting it', () => {
    const player = bee(0)
    // A '*' hangs a drop only in a treat room (elsewhere it is the charm), so
    // the clock is taken off a bonus room's world.
    const world = worldOf({ kind: 'bonus', build: DROPS, players: [player] })
    world.bonus = null
    const [drop] = spawnBonusDrops(world, 15)
    collectItem(world, player, drop)
    expect(world.bonus).toBeNull()
    expect(player.score).toBe(TREAT_VALUES['honey-drop'])
  })

  it('leaves the item for the other bee when this one is out', () => {
    const player = bee(0)
    player.phase = 'out'
    const world = worldOf({ players: [player] })
    const item = spawnTreat(world, 'berry', 200, FLOOR_TOP)
    collectItem(world, player, item)
    expect(world.items).toEqual([item])
    expect(player.score).toBe(0)
  })

  it('ignores an item that is not in the round', () => {
    const player = bee(0)
    const world = worldOf({ players: [player] })
    const stray = spawnTreat(worldOf(), 'berry', 200, FLOOR_TOP)
    collectItem(world, player, stray)
    expect(player.score).toBe(0)
    expect(world.events).toEqual([])
  })

  const collectPower = (power: PowerUpKind, prepare: (world: World, player: PlayerState) => void = () => {}): { world: World; player: PlayerState; item: ItemState } => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player] })
    prepare(world, player)
    const item = spawnPowerUp(world, { kind: power })!
    world.events.length = 0
    collectItem(world, player, item)
    return { world, player, item }
  }

  it('gives nectar, clover and mint for good, each worth its points', () => {
    for (const power of ['nectar', 'clover', 'mint'] as const) {
      const { world, player, item } = collectPower(power)
      expect(player.powers).toEqual({ ...noPowers(), [power]: true })
      expect(player.score).toBe(POWER_UP_SCORE)
      expect(world.items).toEqual([])
      expect(world.events).toEqual([{ type: 'collect', player: 0, item: power, value: POWER_UP_SCORE, source: 'power-up', x: centerX(item), y: centerY(item) }])
    }
  })

  it('gives every perk for good, the shoe, wings, umbrella, thistle and rose as well, each worth its points', () => {
    expect(PERK_KINDS).toHaveLength(9)
    for (const power of PERK_KINDS) {
      const { world, player, item } = collectPower(power)
      expect(player.powers, power).toEqual({ ...noPowers(), [power]: true })
      expect(player.score).toBe(POWER_UP_SCORE)
      expect(world.items).toEqual([])
      expect(world.events).toEqual([{ type: 'collect', player: 0, item: power, value: POWER_UP_SCORE, source: 'power-up', x: centerX(item), y: centerY(item) }])
    }
  })

  it('keeps the perks a bee already holds when it collects another', () => {
    const { player } = collectPower('rose', (_, bee) => { bee.powers.shoe = true; bee.powers.clover = true })
    expect(player.powers).toEqual({ ...noPowers(), shoe: true, clover: true, rose: true })
  })

  it('carries a bee\'s bubbles as far as its bubble distance says, times the clover when it is on', () => {
    const player = bee(0)
    for (const setting of [SHOT_DISTANCE_MIN, 0.7, 1, 1.3, SHOT_DISTANCE_MAX]) {
      player.settings.shotDistance = setting
      player.powers.clover = false
      expect(shotRangeFactor(player), `${setting}`).toBe(setting)
      player.powers.clover = true
      expect(shotRangeFactor(player), `${setting} clover`).toBe(setting * CLOVER_RANGE_FACTOR)
      player.settings.switches.clover = false
      expect(shotRangeFactor(player), `${setting} clover off`).toBe(setting)
      player.settings.switches.clover = true
    }
  })

  it('holds the bubble distance to the slider\'s ends, and reads one that is not a number as the plain distance', () => {
    const player = bee(0)
    const factorAt = (setting: number): number => { player.settings.shotDistance = setting; return shotRangeFactor(player) }
    expect(factorAt(0.1)).toBe(SHOT_DISTANCE_MIN)
    expect(factorAt(-3)).toBe(SHOT_DISTANCE_MIN)
    expect(factorAt(9)).toBe(SHOT_DISTANCE_MAX)
    expect(factorAt(Number.NaN)).toBe(1)
    expect(factorAt(Infinity)).toBe(1)
    player.powers.clover = true
    expect(factorAt(9)).toBe(SHOT_DISTANCE_MAX * CLOVER_RANGE_FACTOR)
  })

  it('lets clover carry a bee\'s bubbles farther', () => {
    const player = bee(0)
    expect(shotRangeFactor(player)).toBe(1)
    player.powers.clover = true
    expect(shotRangeFactor(player)).toBe(CLOVER_RANGE_FACTOR)
    player.settings.switches.clover = false
    expect(shotRangeFactor(player)).toBe(1)
  })

  it('sets the wax shield to its full time, even over a shield already running', () => {
    expect(collectPower('wax-shield').player.shield).toBe(WAX_SHIELD_TIME)
    expect(collectPower('wax-shield', (_, player) => { player.shield = 3 }).player.shield).toBe(WAX_SHIELD_TIME)
  })

  it('sends the thunder flower\'s sparks out in an even ring, all in one new chain', () => {
    const { world, player } = collectPower('thunder-flower', world => { world.chains.set(1, 2); world.nextChainId = 2 })
    expect(world.projectiles).toHaveLength(THUNDER_SPARKS)
    expect(world.chains.get(2)).toBe(0)
    expect(world.nextChainId).toBe(3)
    world.projectiles.forEach((spark, i) => {
      const angle = (i / THUNDER_SPARKS) * Math.PI * 2
      expect(spark.kind).toBe('spark')
      expect(spark.owner).toBe(0)
      expect(spark.chainId).toBe(2)
      expect(spark.body.w).toBe(SPARK_SIZE)
      expect(centerX(spark)).toBeCloseTo(centerX(player))
      expect(centerY(spark)).toBeCloseTo(centerY(player))
      expect(spark.vx).toBeCloseTo(Math.cos(angle) * SPARK_SPEED)
      expect(spark.vy).toBeCloseTo(Math.sin(angle) * SPARK_SPEED)
    })
    // Named re-pin (§1.193): the thunder flower sets off a flourish after its sparks.
    expect(world.events.map(event => event.type)).toEqual(['collect', ...Array.from({ length: THUNDER_SPARKS }, () => 'shoot'), 'flourish'])
  })

  it('makes the dandelion carry the bees WARP_ROUNDS ahead, never adding up and never cutting a longer warp', () => {
    expect(collectPower('dandelion').world.warp).toBe(WARP_ROUNDS)
    expect(collectPower('dandelion', world => { world.warp = WARP_ROUNDS }).world.warp).toBe(WARP_ROUNDS)
    expect(collectPower('dandelion', world => { world.warp = WARP_ROUNDS + 2 }).world.warp).toBe(WARP_ROUNDS + 2)
  })

  it('gives each kind of treat its own worth', () => {
    for (const treat of Object.keys(TREAT_VALUES) as TreatKind[]) {
      const player = bee(0)
      const world = worldOf({ players: [player] })
      collectItem(world, player, spawnTreat(world, treat, 200, FLOOR_TOP))
      expect(player.score, treat).toBe(TREAT_VALUES[treat])
    }
  })
})

// ── weights of every kind ────────────────────────────────────────────────

describe('the power-up weights', () => {
  it('give every kind of power-up a weight above nothing, and nothing else a weight', () => {
    const every: DrawnPowerUp[] = [...PERK_KINDS.filter((kind): kind is Exclude<PerkKind, DealtPowerUp> => !isDealtPowerUp(kind)), 'wax-shield', 'thunder-flower', 'dandelion', 'swarm-call', 'pollen-burst']
    expect(Object.keys(POWER_UP_WEIGHTS).sort()).toEqual([...every].sort())
    for (const kind of every) expect(POWER_UP_WEIGHTS[kind], kind).toBeGreaterThan(0)
    for (const kind of DEALT_POWER_UPS) expect(kind in POWER_UP_WEIGHTS, kind).toBe(false)
  })
})

// ── the rose ─────────────────────────────────────────────────────────────

/** A playing bee with the rose on. */
function roseBee(slot: PlayerSlot, x = 200, bottom = FLOOR_TOP): PlayerState {
  const player = bee(slot, x, bottom)
  player.powers.rose = true
  return player
}

describe('the rose', () => {
  it('draws a treat within ROSE_REACH straight toward the bee at ROSE_PULL_SPEED', () => {
    const player = roseBee(0)
    const world = worldOf({ players: [player] })
    const item = spawnTreat(world, 'berry', centerX(player) + 60, FLOOR_TOP)
    const [x0, y0] = [centerX(item), centerY(item)]
    const gap = distance(x0, y0, centerX(player), centerY(player))
    expect(gap).toBeLessThan(ROSE_REACH)
    updateItems(world, STEP)
    expect(centerX(item)).toBeCloseTo(x0 + ((centerX(player) - x0) / gap) * ROSE_PULL_SPEED * STEP, 9)
    expect(centerY(item)).toBeCloseTo(y0 + ((centerY(player) - y0) / gap) * ROSE_PULL_SPEED * STEP, 9)
    expect(item.vy).toBe(0)
    expect(item.grounded).toBe(false)
  })

  it('brings the treat all the way to the bee and no farther', () => {
    const player = roseBee(0)
    const world = worldOf({ players: [player] })
    const item = spawnTreat(world, 'pear', centerX(player) + 60, FLOOR_TOP)
    settle(world, 120)
    expect(centerX(item)).toBeCloseTo(centerX(player), 9)
    expect(centerY(item)).toBeCloseTo(centerY(player), 9)
  })

  it('never draws a power-up', () => {
    const player = roseBee(0, 40)
    const world = worldOf({ build: LEDGES, players: [player] })
    const item = spawnPowerUp(world, { kind: 'nectar', near: player })!
    expect(distance(centerX(item), centerY(item), centerX(player), centerY(player))).toBeLessThan(ROSE_REACH)
    const where = { ...item.body }
    settle(world, 60)
    expect(item.body).toEqual(where)
  })

  it('draws nothing beyond ROSE_REACH: the treat lands and stays', () => {
    const player = roseBee(0)
    const world = worldOf({ players: [player] })
    const item = spawnTreat(world, 'berry', centerX(player) + 97, FLOOR_TOP)
    expect(distance(centerX(item), centerY(item), centerX(player), centerY(player))).toBeGreaterThan(ROSE_REACH)
    const where = { ...item.body }
    settle(world, 60)
    expect(item.body).toEqual(where)
    expect(item.grounded).toBe(true)
  })

  it('draws nothing for a bee whose rose is switched off, or a bee not playing', () => {
    for (const prepare of [(player: PlayerState) => { player.settings.switches.rose = false }, (player: PlayerState) => { player.phase = 'dying' }]) {
      const player = roseBee(0)
      prepare(player)
      const world = worldOf({ players: [player] })
      const item = spawnTreat(world, 'berry', centerX(player) + 40, FLOOR_TOP)
      const where = { ...item.body }
      settle(world, 60)
      expect(item.body).toEqual(where)
    }
  })

  it('draws a treat toward the nearer of two rose bees, and to the lower slot when they are as near', () => {
    const near = roseBee(1, 300)
    const world = worldOf({ players: [roseBee(0, 60), near] })
    const item = spawnTreat(world, 'berry', centerX(near) - 50, FLOOR_TOP)
    const x0 = centerX(item)
    updateItems(world, STEP)
    expect(centerX(item)).toBeGreaterThan(x0)

    const left = roseBee(0, 256 - 50 - PLAYER_WIDTH / 2)
    const right = roseBee(1, 256 + 50 - PLAYER_WIDTH / 2)
    expect(centerX(right) - 256).toBe(256 - centerX(left))
    const tie = worldOf({ players: [right, left] })
    const even = spawnTreat(tie, 'berry', 256, FLOOR_TOP)
    updateItems(tie, STEP)
    expect(centerX(even)).toBeLessThan(256)
  })

  it('draws a treat through a ledge in its way, and lets it fall where it is once the bee leaves', () => {
    const player = roseBee(0, 200 - PLAYER_WIDTH / 2)
    const world = worldOf({ build: grid => run(grid, 10, 14, 20, '='), players: [player] })
    const item = spawnTreat(world, 'pear', 200, 20 * TILE)
    expect(distance(centerX(item), centerY(item), centerX(player), centerY(player))).toBeLessThan(ROSE_REACH)
    settle(world, 60)
    expect(item.body.y).toBeGreaterThan(21 * TILE)
    player.body.x = 400
    settle(world, 120)
    expect(item.grounded).toBe(true)
    expect(item.body.y + item.body.h).toBe(FLOOR_TOP)
  })

  it('draws a hanging drop too, which keeps hanging wherever it is let go', () => {
    const player = roseBee(0, 4 * TILE, 22 * TILE)
    const world = worldOf({ kind: 'bonus', build: DROPS, players: [player] })
    const [drop] = spawnBonusDrops(world, 15)
    const start = { ...drop.body }
    settle(world, 10)
    expect(drop.body).not.toEqual(start)
    player.body.x = 400
    const where = { ...drop.body }
    settle(world, 60)
    expect(drop.body).toEqual(where)
    collectItem(world, player, drop)
    expect(world.bonus?.collected).toBe(1)
  })
})

// ── trampolines ──────────────────────────────────────────────────────────

describe('an item on a trampoline', () => {
  /** A trampoline at row 20, column 10. */
  const PAD = (grid: Grid): void => { grid[20][10] = '^' }

  it('hops up at TRAMPOLINE_ITEM_SPEED when it lands, says so, and leaves the pad', () => {
    const world = worldOf({ build: PAD })
    const item = spawnTreat(world, 'berry', 10.5 * TILE, 15 * TILE)
    world.events.length = 0
    let steps = 0
    while (!world.events.length && steps++ < 200) updateItems(world, STEP)
    expect(world.events).toEqual([{ type: 'trampoline', player: -1, x: 10.5 * TILE, y: 20 * TILE }])
    expect(item.body.y + item.body.h).toBe(20 * TILE)
    expect(item.vy).toBe(-TRAMPOLINE_ITEM_SPEED)
    expect(item.grounded).toBe(false)
    let highest = item.body.y
    for (let i = 0; i < 20; i++) {
      updateItems(world, STEP)
      highest = Math.min(highest, item.body.y)
    }
    expect(highest).toBeLessThan(20 * TILE - ITEM_SIZE - TILE / 2)
  })

  it('bobs in place on it until its time is up, never resting there and never falling through', () => {
    const world = worldOf({ build: PAD })
    const item = spawnTreat(world, 'berry', 10.5 * TILE, 20 * TILE)
    world.events.length = 0
    for (let i = 0; i < 300; i++) {
      updateItems(world, STEP)
      expect(item.body.y + item.body.h).toBeLessThanOrEqual(20 * TILE)
      expect(centerX(item)).toBe(10.5 * TILE)
    }
    expect(world.events.filter(event => event.type === 'trampoline').length).toBeGreaterThan(2)
    settle(world, Math.ceil(TREAT_LIFE / STEP))
    expect(world.items).toEqual([])
  })

  it('a power-up never grows on one', () => {
    const PADS = (grid: Grid): void => { run(grid, 1, 30, 20, '^'); run(grid, 1, 30, 10, '^'); run(grid, 12, 13, 15, '=') }
    for (let seed = 1; seed <= 40; seed++) {
      const world = worldOf({ build: PADS, seed })
      const item = spawnPowerUp(world, { kind: 'mint' })!
      expect(world.terrain.standsOnTrampoline(item.body), `seed ${seed}`).toBe(false)
    }
    expect(spawnPowerUp(worldOf({ empty: true, build: grid => run(grid, 1, 30, 20, '^') }))).toBeNull()
  })
})

// ── where a power-up grows in a tall round, and beside a bee ─────────────

describe('a power-up in a tall round', () => {
  const TALL = 78
  const ledges = (): Record<number, string> => {
    const rows: Record<number, string> = {}
    for (let row = 8; row < TALL - 2; row += 6) rows[row] = '..====......====......====....'
    return rows
  }

  it('grows on a resting spot inside the view', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { world } = arenaWorld(arenaRound(ledges(), {}, TALL), 1, seed)
      world.viewTop = 500
      const item = spawnPowerUp(world, { kind: 'clover' })!
      expect(item.body.y, `seed ${seed}`).toBeGreaterThanOrEqual(world.viewTop)
      expect(item.body.y + item.body.h, `seed ${seed}`).toBeLessThanOrEqual(viewBottom(world))
    }
  })

  it('grows anywhere in the round when the view has no resting spot', () => {
    const { world } = arenaWorld(arenaRound({}, {}, TALL))
    world.viewTop = 300
    const item = spawnPowerUp(world, { kind: 'clover' })!
    expect(item.body.y + item.body.h).toBe(world.terrain.height - TILE)
  })
})

describe('a power-up grown beside a bee', () => {
  it('grows on the nearest spot that does not touch the bee, and draws nothing at random for it', () => {
    const player = bee(0, 40)
    const world = worldOf({ build: LEDGES, players: [player], seed: 9 })
    const item = spawnPowerUp(world, { kind: 'shoe', near: player })!
    expect({ x: centerX(item), bottom: item.body.y + item.body.h }).toEqual({ x: 4.5 * TILE, bottom: FLOOR_TOP })
    expect(item).toMatchObject({ kind: 'power', power: 'shoe', grounded: true, floating: false })
    expect(world.events).toEqual([{ type: 'power-up', power: 'shoe', x: 4.5 * TILE, y: FLOOR_TOP - ITEM_SIZE / 2 }])
    expect(world.random.next()).toBe(new Random(9).next())
  })

  it('grows beside the bee it is given, in a two-bee game', () => {
    const players = [bee(0, 40), bee(1, 300)]
    const world = worldOf({ build: LEDGES, players })
    const item = spawnPowerUp(world, { kind: 'rose', near: players[1] })!
    expect(centerX(item)).toBe(17.5 * TILE)
    expect(item.body.y + item.body.h).toBe(FLOOR_TOP)
  })

  it('three grown beside one bee lie on three spots, none touching another (B2#24)', () => {
    const player = bee(0, 40)
    const world = worldOf({ build: LEDGES, players: [player], seed: 9 })
    const grown = (['shoe', 'mint', 'rose'] as const).map(kind => spawnPowerUp(world, { kind, near: player })!)
    expect(new Set(grown.map(item => `${centerX(item)},${item.body.y}`)).size).toBe(3)
    for (const [i, item] of grown.entries()) {
      expect(boxesOverlap(item.body, player.body)).toBe(false)
      for (const other of grown.slice(i + 1)) expect(boxesOverlap(item.body, other.body)).toBe(false)
    }
    expect(centerX(grown[0])).toBe(4.5 * TILE)
    expect(world.random.next()).toBe(new Random(9).next())
  })

  it('stacks on an item only when every spot clear of the bee is taken', () => {
    const player = bee(0, 10.5 * TILE - PLAYER_WIDTH / 2, 15 * TILE)
    const world = worldOf({ empty: true, build: grid => { grid[15][10] = '=' }, players: [player] })
    const first = spawnPowerUp(world, { kind: 'wings', near: player })!
    const second = spawnPowerUp(world, { kind: 'shoe', near: player })!
    expect(second.body).toEqual(first.body)
  })

  it('grows under the bee when every spot touches it', () => {
    const player = bee(0, 10.5 * TILE - PLAYER_WIDTH / 2, 15 * TILE)
    const world = worldOf({ empty: true, build: grid => { grid[15][10] = '=' }, players: [player] })
    const item = spawnPowerUp(world, { kind: 'wings', near: player })!
    expect({ x: centerX(item), bottom: item.body.y + item.body.h }).toEqual({ x: 10.5 * TILE, bottom: 15 * TILE })
  })

  it('draws only the kind by weight when no kind is named', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const player = bee(0, 40)
      const world = worldOf({ build: LEDGES, players: [player], seed })
      const kinds = Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]
      const total = kinds.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0)
      let roll = new Random(seed).range(0, total)
      const expected = kinds.find(kind => (roll -= POWER_UP_WEIGHTS[kind]) < 0)
      expect(spawnPowerUp(world, { near: player })!.power, `seed ${seed}`).toBe(expected)
    }
  })
})

// ── what a pest beaten in the wax shield drops ───────────────────────────

/** A pest beaten `place`th in its chain, its feet on the floor at x. It is
 *  made in a room of its own, so it draws nothing from the world it lands in. */
function beaten(place: number, shielded: boolean, x = 200): EnemyState {
  const pest = createEnemy(worldOf(), 'ant', x, FLOOR_TOP, 1, { entering: false })
  pest.phase = 'defeated'
  pest.chain = place
  pest.shielded = shielded
  return pest
}

/** The box of a one-tile item standing on a resting spot. */
const onSpot = (spot: Spot): Box => ({ x: spot.x - ITEM_SIZE / 2, y: spot.y - ITEM_SIZE, w: ITEM_SIZE, h: ITEM_SIZE })

describe('a defeated pest\'s drop', () => {
  it('lands as the treat its place in the chain gives when no shield was up, alone, drawing nothing at random', () => {
    for (let place = 1; place <= 9; place++) {
      const world = worldOf({ build: LEDGES, seed: place })
      const treat = dropDefeatTreat(world, beaten(place, false))
      const kind = treatForChain(place)
      expect(treat).toMatchObject({ kind: 'treat', treat: kind, value: TREAT_VALUES[kind], shielded: false })
      expect(world.items).toEqual([treat])
      expect(world.events).toEqual([{ type: 'treat', treat: kind, shielded: false, x: 200, y: FLOOR_TOP - ITEM_SIZE / 2 }])
      expect(world.random.next()).toBe(new Random(place).next())
    }
  })

  it('climbs WAX_SHIELD_TREAT_STEPS rungs higher after a shielded defeat, and tops out at the last rung', () => {
    expect(WAX_SHIELD_TREAT_STEPS).toBe(2)
    const shieldedTreat = (place: number): ItemState => dropDefeatTreat(worldOf({ build: LEDGES }), beaten(place, true))
    expect(shieldedTreat(1).treat).toBe(TREAT_LADDER[2])
    expect([1, 2, 3, 4, 5, 6, 7, 8, 30].map(place => shieldedTreat(place).treat)).toEqual([
      'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen', 'golden-pollen', 'golden-pollen', 'golden-pollen',
      'golden-pollen',
    ])
    for (let place = 1; place <= 8; place++) {
      const treat = shieldedTreat(place)
      expect(treat.shielded).toBe(true)
      expect(treat.value).toBe(TREAT_VALUES[treat.treat!])
      expect(treat.value, `place ${place}`).toBeGreaterThanOrEqual(TREAT_VALUES[treatForChain(place)])
    }
  })

  it('drops a power-up after about one shielded defeat in four, by the usual weights, and never a wax shield', () => {
    expect(WAX_SHIELD_ITEM_SHARE).toBe(1 / 4)
    const pest = beaten(1, true)
    const world = worldOf({ build: LEDGES, seed: 2026 })
    const counts = new Map<PowerUpKind, number>()
    const n = 12000
    let drops = 0
    let crowded = 0
    for (let i = 0; i < n; i++) {
      world.items = []
      world.events = []
      dropDefeatTreat(world, pest)
      const powers = world.items.filter(item => item.kind === 'power')
      if (powers.length > 1) crowded++
      for (const power of powers) {
        drops++
        counts.set(power.power!, (counts.get(power.power!) ?? 0) + 1)
      }
    }
    expect(crowded).toBe(0)
    expect(Math.abs(drops / n - WAX_SHIELD_ITEM_SHARE)).toBeLessThan(0.02)
    expect(counts.has('wax-shield')).toBe(false)
    const kinds = (Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]).filter(kind => kind !== 'wax-shield')
    const total = kinds.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0)
    for (const kind of kinds) {
      expect(Math.abs((counts.get(kind) ?? 0) / drops - POWER_UP_WEIGHTS[kind] / total), kind).toBeLessThan(0.03)
    }
  })

  it('drops no dandelion where the round bars a warp, and shares its weight out among the rest', () => {
    const pest = beaten(1, true)
    const world = worldOf({ build: LEDGES, seed: 2027 })
    world.warpAllowed = false
    const counts = new Map<PowerUpKind, number>()
    const n = 12000
    let drops = 0
    for (let i = 0; i < n; i++) {
      world.items = []
      world.events = []
      dropDefeatTreat(world, pest)
      for (const power of world.items.filter(item => item.kind === 'power')) {
        drops++
        counts.set(power.power!, (counts.get(power.power!) ?? 0) + 1)
      }
    }
    expect(Math.abs(drops / n - WAX_SHIELD_ITEM_SHARE)).toBeLessThan(0.02)
    expect(counts.has('dandelion')).toBe(false)
    expect(counts.has('wax-shield')).toBe(false)
    const kinds = (Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]).filter(kind => kind !== 'wax-shield' && kind !== 'dandelion')
    const total = kinds.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0)
    for (const kind of kinds) {
      expect(Math.abs((counts.get(kind) ?? 0) / drops - POWER_UP_WEIGHTS[kind] / total), kind).toBeLessThan(0.03)
    }
  })

  it('drops the same things for the same seed', () => {
    const run = (): (PowerUpKind | null)[] => {
      const pest = beaten(2, true)
      const world = worldOf({ build: LEDGES, seed: 31 })
      return Array.from({ length: 200 }, () => {
        world.items = []
        dropDefeatTreat(world, pest)
        return world.items.find(item => item.kind === 'power')?.power ?? null
      })
    }
    const first = run()
    expect(first.some(power => power !== null)).toBe(true)
    expect(run()).toEqual(first)
  })

  it('grows its power-up beside the treat, on the nearest resting spot that does not touch it, glinting like the treat', () => {
    let found = 0
    for (let seed = 1; seed <= 60; seed++) {
      const world = worldOf({ build: LEDGES, seed })
      const treat = dropDefeatTreat(world, beaten(1, true))
      const power = world.items.find(item => item.kind === 'power')
      if (!power) continue
      found++
      const free = world.terrain.restingSpots().filter(spot => !boxesOverlap(onSpot(spot), treat.body))
      const nearest = Math.min(...free.map(spot => distance(spot.x, spot.y, centerX(treat), centerY(treat))))
      expect(distance(centerX(power), power.body.y + power.body.h, centerX(treat), centerY(treat)), `seed ${seed}`).toBe(nearest)
      expect(boxesOverlap(power.body, treat.body)).toBe(false)
      expect(world.terrain.standsOnBlock(power.body)).toBe(true)
      expect(power).toMatchObject({ kind: 'power', grounded: true, floating: false, shielded: true, value: POWER_UP_SCORE, life: POWER_UP_LIFE })
      expect(power.power).not.toBe('wax-shield')
      expect(world.events.map(event => event.type)).toEqual(['treat', 'power-up'])
    }
    expect(found).toBeGreaterThan(5)
  })

  it('keeps boss, bonus and gem rooms to their own rules: a dearer treat, but never a power-up, and nothing drawn at random', () => {
    const pest = beaten(1, true)
    for (const kind of ['boss', 'bonus', 'gem'] as const) {
      const world = worldOf({ kind, build: LEDGES, seed: 7 })
      for (let i = 0; i < 200; i++) dropDefeatTreat(world, pest)
      expect(world.items.filter(item => item.kind === 'power'), kind).toEqual([])
      expect(world.items.every(item => item.treat === TREAT_LADDER[2] && item.shielded), kind).toBe(true)
      expect(world.random.next(), kind).toBe(new Random(7).next())
    }
  })

  it('marks only a shielded defeat\'s drops: every other treat and power-up is plain', () => {
    const world = worldOf({ kind: 'bonus', build: grid => { LEDGES(grid); DROPS(grid) }, players: [bee(0)] })
    const others = [
      spawnTreat(world, 'pear', 200, FLOOR_TOP),
      spawnPowerUp(world, { kind: 'mint' })!,
      spawnPowerUp(world)!,
      spawnPowerUp(world, { kind: 'rose', near: world.players[0] })!,
      ...spawnBonusDrops(world, 15),
    ]
    expect(others.map(item => item.shielded)).toEqual(others.map(() => false))
    expect(world.events.filter(event => event.type === 'treat')).toEqual([{ type: 'treat', treat: 'pear', shielded: false, x: 200, y: FLOOR_TOP - ITEM_SIZE / 2 }])
  })
})

// ── gem rooms ────────────────────────────────────────────────────────────

describe('gems', () => {
  it('hang the dearest highest: GEM_KINDS in even bands, sky-sapphire on top and amber at the bottom', () => {
    const fill = (count: number, gem: TreatKind): TreatKind[] => Array.from({ length: count }, () => gem)
    expect(Array.from({ length: ROUND_ROWS }, (_, row) => gemForRow(row, ROUND_ROWS))).toEqual([
      ...fill(7, 'sky-sapphire'), ...fill(6, 'leaf-emerald'), ...fill(7, 'dew-pearl'), ...fill(6, 'amber'),
    ])
    expect(GEM_KINDS.map(gem => TREAT_VALUES[gem])).toEqual([...GEM_KINDS.map(gem => TREAT_VALUES[gem])].sort((a, b) => a - b))
    expect([gemForRow(0, 78), gemForRow(77, 78)]).toEqual(['sky-sapphire', 'amber'])
  })

  it('read a row above the round as the top and one below it as the bottom', () => {
    expect(gemForRow(-5, ROUND_ROWS)).toBe('sky-sapphire')
    expect(gemForRow(40, ROUND_ROWS)).toBe('amber')
    expect(gemForRow(Number.NaN, ROUND_ROWS)).toBe('sky-sapphire')
  })

  it('a gem room hangs a gem in each cell its map marks, each worth its own, and counts them for its clock', () => {
    const player = bee(0)
    const build = (grid: Grid): void => { grid[2][5] = '*'; grid[9][6] = '*'; grid[15][7] = '*'; grid[23][8] = '*' }
    const world = worldOf({ kind: 'gem', build, players: [player] })
    const drops = spawnBonusDrops(world, 11)
    expect(drops.map(drop => drop.treat)).toEqual(['sky-sapphire', 'leaf-emerald', 'dew-pearl', 'amber'])
    for (const drop of drops) {
      expect(drop).toMatchObject({ kind: 'treat', power: null, value: TREAT_VALUES[drop.treat!], floating: true, life: 11 })
    }
    expect(world.bonus).toEqual({ timer: GEM_ROOM_TIME, total: 4, collected: 0 })
    collectItem(world, player, drops[0])
    expect(player.score).toBe(TREAT_VALUES['sky-sapphire'])
    expect(world.bonus?.collected).toBe(1)
    expect(world.events).toEqual([
      { type: 'collect', player: 0, item: 'sky-sapphire', value: TREAT_VALUES['sky-sapphire'], source: 'drop', x: centerX(drops[0]), y: centerY(drops[0]) },
    ])
  })

  it('a bonus room still hangs honey drops, whatever the row', () => {
    const world = worldOf({ kind: 'bonus', build: grid => { DROPS(grid); grid[2][5] = '*' } })
    expect(new Set(spawnBonusDrops(world, 15).map(drop => drop.treat))).toEqual(new Set(['honey-drop']))
  })
})

// ── wave 3: growths one a step, the family draw, trophies, tallies, charms ─

/** An open room with only five resting spots, one-tile ledges along row 20
 *  at columns 4, 9, 14, 19 and 24, and its gathering point where asked. */
function fiveSpots(players: PlayerState[], gather: { col: number; row: number } = { col: 16, row: 5 }, seed = 1): World {
  const grid: Grid = Array.from({ length: ROUND_ROWS }, () => Array.from({ length: ROUND_COLUMNS }, () => '.'))
  for (const col of FIVE_COLUMNS) grid[20][col] = '='
  const definition: RoundDefinition = {
    id: 'normal-1', name: 'Items', world: 'orchard', kind: 'normal', map: grid.map(line => line.join('')), gather,
  }
  return createWorld({ index: 0, definition, lap: 1, seed, players })
}
const FIVE_COLUMNS = [4, 9, 14, 19, 24]
/** The spot at a column of row 20, as the item standing on it is read back. */
const spotAt = (col: number): Spot => ({ x: (col + 0.5) * TILE, y: 20 * TILE })
const standsOn = (item: ItemState): Spot => ({ x: centerX(item), y: item.body.y + item.body.h })

/** Every drawn kind as a plan row, in POWER_UP_WEIGHTS' order, with its weight. */
const DRAWN_ROWS: PlannedItem[] = (Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[]).map(kind => ({
  id: `row-${kind}`, name: kind, does: '', effect: kind, look: kind, weight: POWER_UP_WEIGHTS[kind],
}))
const DEALT_ROWS: PlannedItem[] = (['hushbell', 'waggle-compass', 'reed-pipe'] as const).map(effect => ({
  id: `row-${effect}`, name: effect, does: '', effect, look: effect, weight: 0,
}))

describe('growths, one a step', () => {
  it('a passive growth grows on the median spot from the nearest bee, clear of the gathering point, drawing nothing', () => {
    const player = bee(0, 0, 20 * TILE)
    const world = fiveSpots([player], { col: 16, row: 5 }, 31)
    world.growths.push({ kind: 'passive', passive: 'hushbell', row: 'row-hushbell', rounds: 3 })
    growPending(world)
    const [item] = world.items
    expect(standsOn(item)).toEqual(spotAt(14))
    expect(item).toMatchObject({
      kind: 'passive', passive: { kind: 'hushbell', rounds: 3 }, row: 'row-hushbell', source: 'dealt', value: 0, life: HUSHBELL_LIFE,
      power: null, treat: null,
    })
    expect(world.events).toEqual([{ type: 'passive', phase: 'grow', kind: 'hushbell', rounds: 3, x: spotAt(14).x, y: spotAt(14).y - ITEM_SIZE / 2 }])
    expect(world.growths).toEqual([])
    expect(world.random.next()).toBe(new Random(31).next())
    // A gathering point by the middle spot leaves four, and their lower median is the second.
    const gathered = fiveSpots([bee(0, 0, 20 * TILE)], { col: 14, row: 18 })
    expect(PASSIVE_GATHER_CLEAR).toBeGreaterThan(TILE * 2)
    gathered.growths.push({ kind: 'passive', passive: 'hushbell', row: 'row-hushbell', rounds: 1 })
    growPending(gathered)
    expect(standsOn(gathered.items[0])).toEqual(spotAt(9))
  })

  it('a compass growth grows the waggle compass on the bell\'s spot, a dealt power-up', () => {
    const world = fiveSpots([bee(0, 0, 20 * TILE)], { col: 16, row: 5 }, 8)
    world.growths.push({ kind: 'compass', row: 'row-waggle-compass' })
    growPending(world)
    expect(standsOn(world.items[0])).toEqual(spotAt(14))
    expect(world.items[0]).toMatchObject({
      kind: 'power', power: 'waggle-compass', row: 'row-waggle-compass', source: 'dealt', value: POWER_UP_SCORE, life: COMPASS_LIFE,
    })
    expect(world.events).toEqual([{ type: 'power-up', power: 'waggle-compass', x: spotAt(14).x, y: spotAt(14).y - ITEM_SIZE / 2 }])
    expect(world.random.next()).toBe(new Random(8).next())
  })

  it('a reed growth grows the reed pipe on the bell\'s spot, a dealt power-up', () => {
    const world = fiveSpots([bee(0, 0, 20 * TILE)], { col: 16, row: 5 }, 9)
    world.growths.push({ kind: 'reed', row: 'row-reed-pipe' })
    growPending(world)
    expect(standsOn(world.items[0])).toEqual(spotAt(14))
    expect(world.items[0]).toMatchObject({
      kind: 'power', power: 'reed-pipe', row: 'row-reed-pipe', source: 'dealt', value: POWER_UP_SCORE, life: REED_LIFE,
    })
    expect(world.events).toEqual([{ type: 'power-up', power: 'reed-pipe', x: spotAt(14).x, y: spotAt(14).y - ITEM_SIZE / 2 }])
    expect(world.random.next()).toBe(new Random(9).next())
  })

  it('a bell and a ladder growth queued together grow on two steps, oldest first, on two different spots', () => {
    const world = fiveSpots([bee(0, 0, 20 * TILE)])
    world.ladder = { row: 'meadow-ladder', look: 'clover-bun', value: 1500, step: 2, large: false, grown: false, taken: false }
    world.growths.push({ kind: 'passive', passive: 'hushbell', row: 'row-hushbell', rounds: 1 }, { kind: 'ladder' })
    growPending(world)
    expect(world.items.map(item => item.kind)).toEqual(['passive'])
    growPending(world)
    expect(world.items.map(item => item.kind)).toEqual(['passive', 'treat'])
    expect(boxesOverlap(world.items[0].body, world.items[1].body)).toBe(false)
    expect(world.items[1]).toMatchObject({ treat: 'clover-bun', value: 1500, source: 'ladder', row: 'meadow-ladder', life: LADDER_LIFE })
    // The ladder item takes the free spot farthest from the bee.
    expect(standsOn(world.items[1])).toEqual(spotAt(24))
    expect(world.ladder.grown).toBe(true)
    expect(world.events.at(-1)).toEqual({ type: 'ladder', phase: 'grow', step: 2, value: 1500, large: false, x: spotAt(24).x, y: spotAt(24).y - ITEM_SIZE / 2 })
    growPending(world)
    expect(world.items).toHaveLength(2)
  })

  it('the ladder\'s large prize is drawn LADDER_LARGE_BODY tiles wide and lasts LADDER_LARGE_LIFE', () => {
    const world = worldOf({ build: LEDGES, players: [bee(0)] })
    world.ladder = { row: 'meadow-ladder', look: 'meadow-hamper', value: 9000, step: 5, large: true, grown: false, taken: false }
    world.growths.push({ kind: 'ladder' })
    growPending(world)
    expect(world.items[0]).toMatchObject({ large: true, life: LADDER_LARGE_LIFE, value: 9000 })
    expect(world.items[0].body.w).toBe(ITEM_SIZE * LADDER_LARGE_BODY)
    expect(world.terrain.standsOnBlock(world.items[0].body)).toBe(true)
  })

  it('in a goal climb the ladder item grows on the resting spot nearest the door', () => {
    const world = fiveSpots([bee(0, 0, 20 * TILE)])
    const door: Box = { x: 19 * TILE, y: 17 * TILE, w: TILE, h: TILE }
    world.climb = {
      goal: 'keys', door, doorOpen: false, keys: [], keysTaken: [], levers: [], leversPulled: [], bandsOpen: [false], bandOpenedAt: [null], tide: 999,
      jar: null, footholds: [null, null], entered: -1, tideWarned: false,
    }
    world.ladder = { row: 'meadow-ladder', look: 'clover-bun', value: 1500, step: 0, large: false, grown: false, taken: false }
    world.growths.push({ kind: 'ladder' })
    growPending(world)
    expect(standsOn(world.items[0])).toEqual(spotAt(19))
  })

  it('a task\'s reward grows beside its bee: an action item as a power-up, a points item as a treat', () => {
    const player = bee(0, 100)
    const world = worldOf({ build: LEDGES, players: [player] })
    world.growths.push(
      { kind: 'reward', reward: { kind: 'item', item: 'row-mint', effect: 'mint' }, row: 'task-1', player: 0, x: 0, y: 0 },
      { kind: 'reward', reward: { kind: 'points', look: 'cherry-tart', value: 4000 }, row: 'task-2', player: 0, x: 0, y: 0 },
    )
    growPending(world)
    growPending(world)
    expect(world.items).toMatchObject([
      { kind: 'power', power: 'mint', source: 'task', row: 'row-mint' },
      { kind: 'treat', treat: 'cherry-tart', value: 4000, source: 'task', row: 'task-2', grounded: true },
    ])
    for (const item of world.items) expect(boxesOverlap(item.body, player.body)).toBe(false)
    expect(boxesOverlap(world.items[0].body, world.items[1].body)).toBe(false)
  })

  it('collecting a bell grants it to the hive, scores nothing and says no \'collect\'', () => {
    const player = bee(0, 0, 20 * TILE)
    const world = fiveSpots([player])
    world.growths.push({ kind: 'passive', passive: 'hushbell', row: 'row-hushbell', rounds: 3 })
    growPending(world)
    world.events.length = 0
    collectItem(world, player, world.items[0])
    expect(player.score).toBe(0)
    expect(world.run.passives.map(passive => [passive.kind, passive.rounds])).toEqual([['hushbell', 3]])
    expect(world.events.map(event => event.type)).toEqual(['passive'])
  })
})

describe('the family draw', () => {
  it('the drawn rows plus weight-0 dealt rows, as the plan\'s growable rows, reproduce POWER_UP_WEIGHTS\' draws over 1000 seeds', () => {
    for (const warp of [true, false]) {
      for (let seed = 1; seed <= 1000; seed++) {
        const flat = worldOf({ build: LEDGES, seed })
        const planned = createWorld({ ...worldArgs(seed), growable: [...DRAWN_ROWS, ...DEALT_ROWS] })
        flat.warpAllowed = warp
        planned.warpAllowed = warp
        const a = spawnPowerUp(flat)!
        const b = spawnPowerUp(planned)!
        expect([b.power, b.body], `seed ${seed}`).toEqual([a.power, a.body])
        expect([a.row, b.row]).toEqual([null, `row-${a.power}`])
        expect(planned.run.lastFamily).toBe(flat.run.lastFamily)
        expect(dropShielded(planned)?.power, `seed ${seed}`).toBe(dropShielded(flat)?.power)
      }
    }
  })

  it('every drawn power-up has a family, and no two rounds in a row grow one family', () => {
    expect(Object.keys(ITEM_FAMILY).sort()).toEqual([...POWER_UP_KINDS].sort())
    const run = createWorld(worldArgs(1)).run
    let grown = 0
    let last: ItemFamily | null = null
    for (let seed = 1; seed <= 1000; seed++) {
      const world = createWorld({ ...worldArgs(seed), run })
      if (!world.random.chance(POWER_UP_CHANCE)) continue
      const item = spawnPowerUp(world)
      if (!item) continue
      grown += 1
      const family = ITEM_FAMILY[item.power as DrawnPowerUp]
      expect(family, `seed ${seed}`).not.toBe(last)
      expect(run.lastFamily).toBe(family)
      last = family
    }
    expect(grown).toBeGreaterThanOrEqual(940)
  })

  it('skips a family the plan switched off, and with none other left draws flat', () => {
    const noWeapons = DRAWN_ROWS.filter(row => ITEM_FAMILY[row.effect as DrawnPowerUp] !== 'weapon')
    for (let seed = 1; seed <= 200; seed++) {
      const world = createWorld({ ...worldArgs(seed), growable: noWeapons })
      expect(ITEM_FAMILY[spawnPowerUp(world)!.power as DrawnPowerUp], `seed ${seed}`).not.toBe('weapon')
    }
    const onlyWeapons = DRAWN_ROWS.filter(row => ITEM_FAMILY[row.effect as DrawnPowerUp] === 'weapon')
    const world = createWorld({ ...worldArgs(3), growable: onlyWeapons })
    world.run.lastFamily = 'weapon'
    expect(ITEM_FAMILY[spawnPowerUp(world)!.power as DrawnPowerUp]).toBe('weapon')
  })

  it('never grows the swarm call in a goal climb', () => {
    const world = worldOf({ build: LEDGES, seed: 5 })
    world.climb = {
      goal: 'keys', door: { x: 0, y: 0, w: TILE, h: TILE }, doorOpen: false, keys: [], keysTaken: [], levers: [], leversPulled: [],
      bandsOpen: [false], bandOpenedAt: [null], tide: 999, jar: null, footholds: [null, null], entered: -1, tideWarned: false,
    }
    for (let i = 0; i < 2000; i++) {
      world.run.lastFamily = null
      expect(spawnPowerUp(world)!.power).not.toBe('swarm-call')
    }
  })

  it('never grows the swarm call in a boss room: not the round draw, not a drop, not a shielded drop', () => {
    const near = { body: { x: 200, y: 300, w: ITEM_SIZE, h: ITEM_SIZE } }
    let grown = 0
    for (let seed = 1; seed <= 40; seed++) {
      const world = worldOf({ build: LEDGES, seed, kind: 'boss' })
      expect(world.definition.kind).toBe('boss')
      for (let i = 0; i < 60; i++) {
        world.run.lastFamily = null
        for (const item of [spawnPowerUp(world), spawnPowerUp(world, { near }), spawnPowerUp(world, { near, shielded: true })]) {
          if (!item) continue
          grown++
          expect(item.power).not.toBe('swarm-call')
        }
      }
    }
    expect(grown).toBeGreaterThan(2000)
  })
})

/** What createWorld needs for a LEDGES room with no bee. */
function worldArgs(seed: number): Parameters<typeof createWorld>[0] {
  const world = worldOf({ build: LEDGES, seed })
  return { index: 0, definition: world.definition, lap: 1, seed, players: [] }
}

/** A shielded defeat's power-up, drawn until one grows (one in four). */
function dropShielded(world: World): ItemState | null {
  return spawnPowerUp(world, { near: { body: { x: 200, y: 300, w: ITEM_SIZE, h: ITEM_SIZE } }, shielded: true })
}

describe('perk sources', () => {
  it('records where a perk came from when it is gained, and keeps it through a stage-up', () => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player] })
    // A pest still about: the round is not won, so a repeat climbs a stage.
    createEnemy(world, 'ant', 300, FLOOR_TOP, 1, { entering: false })
    const take = (options: Parameters<typeof spawnPowerUp>[1]): void => collectItem(world, player, spawnPowerUp(world, options)!)
    take({ kind: 'clover', source: 'task', row: 'row-clover' })
    take({ kind: 'clover' })
    take({ kind: 'nectar' })
    take({ kind: 'reed-pipe', source: 'dealt', row: 'row-reed' })
    take({ kind: 'rose', source: 'lucky' })
    expect(player.perkSources).toEqual({
      clover: { how: 'task', row: 'row-clover' },
      nectar: { how: 'power-up', row: null },
      'reed-pipe': { how: 'dealt', row: 'row-reed' },
      rose: { how: 'lucky', row: null },
    })
    expect(player.perkStages.clover).toBe(2)
  })
})

describe('the trophy ladder', () => {
  /** A pest beaten without a pop in a world of its own, its feet at x on the floor. */
  const struck = (shielded = false, x = 200): EnemyState => {
    const pest = beaten(1, shielded, x)
    pest.defeatCause = 'other'
    return pest
  }

  it('pays each non-pop defeat the bee\'s next trophy, climbing, the top one repeating', () => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player] })
    const drops = Array.from({ length: TROPHY_LADDER.length + 2 }, () => dropTrophy(world, struck(), 0))
    expect(drops.map(drop => drop.treat)).toEqual([...TROPHY_LADDER, TROPHY_LADDER.at(-1), TROPHY_LADDER.at(-1)])
    expect(drops.slice(0, 4).map(drop => drop.treat)).toEqual(['acorn', 'hazelnut', 'rosehip', 'fig'])
    for (const drop of drops) expect(drop).toMatchObject({ source: 'trophy', value: TREAT_VALUES[drop.treat!], life: TREAT_LIFE })
    expect(player.trophyStep).toBe(TROPHY_LADDER.length + 2)
    expect(world.events.filter(event => event.type === 'trophy').map(event => event.type === 'trophy' && event.step))
      .toEqual([1, 2, 3, 4, 5, 6, 7, 8, 8, 8])
    expect(world.events.filter(event => event.type === 'treat')).toEqual([])
  })

  it('a pop between them drops the ordinary treat and leaves the step alone', () => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player] })
    dropTrophy(world, struck(), 0)
    expect(dropDefeatTreat(world, beaten(1, false)).treat).toBe(treatForChain(1))
    expect(dropTrophy(world, struck(), 0).treat).toBe('hazelnut')
  })

  it('a shielded defeat raises the trophy one step, the top staying the top', () => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player], seed: 4 })
    expect(dropTrophy(world, struck(true), 0).treat).toBe('hazelnut')
    expect(player.trophyStep).toBe(1)
    player.trophyStep = TROPHY_LADDER.length - 1
    expect(dropTrophy(world, struck(true), 0).treat).toBe(TROPHY_LADDER.at(-1))
  })

  it('a defeat with no bee behind it pays the nearest bee\'s step and raises it', () => {
    const near = bee(0, 180)
    const far = bee(1, 420)
    far.trophyStep = 5
    const world = worldOf({ build: LEDGES, players: [near, far] })
    expect(dropTrophy(world, struck(false, 400), -1).treat).toBe(TROPHY_LADDER[5])
    expect([near.trophyStep, far.trophyStep]).toEqual([0, 6])
  })

  it('at Extreme a powered defeat\'s trophy is worth its powered factor, once', () => {
    const player = bee(0)
    const definition = worldOf({ build: LEDGES }).definition
    const world = createWorld({ index: 0, definition, lap: 1, seed: 1, players: [player], difficulty: 'extreme' })
    const pest = struck()
    pest.powered = true
    expect(dropTrophy(world, pest, 0).value).toBe(TREAT_VALUES.acorn * EXTREME_POWERED_SCORE_FACTOR)
  })

  it('taking the top trophy sets off a flourish; a lower one does not', () => {
    const player = bee(0)
    const world = worldOf({ build: LEDGES, players: [player] })
    collectItem(world, player, dropTrophy(world, struck(), 0))
    expect(world.flourish).toBeNull()
    player.trophyStep = TROPHY_LADDER.length - 1
    const top = dropTrophy(world, struck(), 0)
    world.events.length = 0
    collectItem(world, player, top)
    expect(world.flourish).toEqual({ player: 0, kind: 'trophy', left: FLOURISH_HOLD })
    expect(world.events.map(event => event.type)).toEqual(['collect', 'flourish'])
  })
})

describe('the tally', () => {
  it('rains its count of treats from the top of the view above the bee, TALLY_GAP of falling apart, after one \'tally\'', () => {
    const player = bee(0, 200)
    const world = worldOf({ players: [player] })
    rainTally(world, 0, { sum: 20, kind: 'sunflower', count: 2 })
    expect(world.events).toEqual([{ type: 'tally', player: 0, sum: 20, kind: 'sunflower', count: 2 }])
    expect(world.items).toHaveLength(2)
    world.items.forEach((item, i) => {
      expect(item).toMatchObject({ kind: 'treat', treat: 'sunflower', source: 'tally', value: TREAT_VALUES.sunflower, life: TREAT_LIFE })
      expect(centerX(item)).toBe(centerX(player))
      expect(item.body.y + item.body.h).toBeCloseTo(world.viewTop - i * TALLY_GAP * MAX_FALL_SPEED)
    })
    const landed: number[] = []
    for (let step = 1; step < 600 && landed.length < 2; step++) {
      updateItems(world, STEP)
      world.items.forEach((item, i) => { if (item.grounded && landed[i] === undefined) landed[i] = step * STEP })
    }
    expect(landed[1] - landed[0]).toBeGreaterThanOrEqual(TALLY_GAP - STEP)
  })

  it('climbs one treat while the bee\'s wax shield is up, the last staying the last; a bee that is out rains nothing', () => {
    const player = bee(0, 200)
    player.shield = 1
    const world = worldOf({ players: [player] })
    rainTally(world, 0, { sum: 10, kind: 'berry', count: 1 })
    expect(world.items[0].treat).toBe('pear')
    rainTally(world, 0, { sum: 10, kind: TALLY_TREATS.at(-1)!, count: 1 })
    expect(world.items[1].treat).toBe(TALLY_TREATS.at(-1))
    player.phase = 'out'
    rainTally(world, 0, { sum: 10, kind: 'berry', count: 1 })
    expect(world.items).toHaveLength(2)
  })

  it('pays every tally treat still lying to the nearest bee at the turn, as a \'collect\' with source \'tally\'', () => {
    const yellow = bee(0, 40)
    const blue = bee(1, 400)
    const world = worldOf({ players: [yellow, blue] })
    rainTally(world, 1, { sum: 30, kind: 'pear', count: 3 })
    spawnTreat(world, 'berry', 400, FLOOR_TOP)
    world.events.length = 0
    payTallyLeftovers(world)
    expect(blue.score).toBe(3 * TREAT_VALUES.pear)
    expect(yellow.score).toBe(0)
    expect(world.items.map(item => item.treat)).toEqual(['berry'])
    expect(world.events.filter(event => event.type === 'collect').map(event => event.type === 'collect' && event.source))
      .toEqual(['tally', 'tally', 'tally'])
  })
})

describe('the round\'s charm', () => {
  it('hangs in its cell the whole round, never drawn by the rose, and taken says which colour', () => {
    const player = bee(0, 150)
    player.powers.rose = true
    const world = worldOf({ players: [player] })
    const charm = spawnCharm(world, 'jade', { col: 10, row: 22 })
    expect(charm).toMatchObject({ kind: 'treat', treat: CHARM_TREATS.jade, source: 'charm', value: TREAT_VALUES['charm-jade'], life: Infinity, floating: true })
    const body = { ...charm.body }
    settle(world, 600)
    expect(charm.body).toEqual(body)
    expect(world.items).toEqual([charm])
    collectItem(world, player, charm)
    expect(player.score).toBe(TREAT_VALUES['charm-jade'])
    expect(world.events.slice(-2)).toEqual([
      { type: 'collect', player: 0, item: 'charm-jade', value: TREAT_VALUES['charm-jade'], source: 'charm', x: centerX(charm), y: centerY(charm) },
      { type: 'charm', player: 0, colour: 'jade' },
    ])
  })
})

describe('flourishes from items', () => {
  const take = (power: PowerUpKind, prepare: (player: PlayerState) => void = () => {}): { world: World; player: PlayerState } => {
    const player = bee(0)
    prepare(player)
    const world = worldOf({ build: LEDGES, players: [player] })
    createEnemy(world, 'ant', 300, FLOOR_TOP, 1, { entering: false })
    const item = spawnPowerUp(world, { kind: power })!
    world.events.length = 0
    collectItem(world, player, item)
    return { world, player }
  }

  it('the swarm call and the pollen burst say so and set off a flourish', () => {
    for (const [power, type] of [['swarm-call', 'swarm'], ['pollen-burst', 'pollen-burst']] as const) {
      const { world } = take(power)
      const said = power === 'pollen-burst' ? ['collect', type, 'shoot', 'flourish'] : ['collect', type, 'flourish']
      expect(world.events.map(event => event.type), power).toEqual(said)
      expect(world.flourish, power).toEqual({ player: 0, kind: power, left: FLOURISH_HOLD })
    }
  })

  it('a pollen burst launches POLLEN_SHOTS shots from the taker, in one new chain, one to each compass point', () => {
    const player = bee(1)
    const world = worldOf({ build: LEDGES, players: [player] })
    const before = world.nextChainId
    collectItem(world, player, spawnPowerUp(world, { kind: 'pollen-burst' })!)
    const shots = world.projectiles.filter(shot => shot.owner === 1)
    expect(shots).toHaveLength(POLLEN_SHOTS)
    expect(new Set(shots.map(shot => shot.chainId))).toEqual(new Set([before]))
    const headings = shots.map(shot => Math.round((Math.atan2(shot.vy, shot.vx) * 180) / Math.PI + 360) % 360).sort((x, y) => x - y)
    expect(headings).toEqual([0, 45, 90, 135, 180, 225, 270, 315])
    for (const shot of shots) {
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(SPARK_SPEED, 6)
      expect(boxCenterX(shot.body)).toBeCloseTo(boxCenterX(player.body), 6)
      expect(boxCenterY(shot.body)).toBeCloseTo(boxCenterY(player.body), 6)
    }
  })

  it('a perk raised to its top stage sets off a flourish; a lower stage does not', () => {
    const second = take('clover', player => { player.powers.clover = true })
    expect([second.player.perkStages.clover, second.world.flourish]).toEqual([2, null])
    const third = take('clover', player => { player.powers.clover = true; player.perkStages.clover = PERK_STAGES - 1 })
    expect(third.world.flourish).toEqual({ player: 0, kind: 'perk-stage', left: FLOURISH_HOLD })
  })

  it('never starts one while one plays', () => {
    const { world, player } = take('pollen-burst')
    world.events.length = 0
    collectItem(world, player, spawnPowerUp(world, { kind: 'swarm-call' })!)
    expect(world.flourish?.kind).toBe('pollen-burst')
    expect(world.events.filter(event => event.type === 'flourish')).toEqual([])
  })
})

describe('the golden comb', () => {
  it('lasts CROWN_CAKE_LIFE, as the crown cake does', () => {
    expect(spawnTreat(worldOf(), 'golden-comb', 200, FLOOR_TOP).life).toBe(CROWN_CAKE_LIFE)
  })
})
