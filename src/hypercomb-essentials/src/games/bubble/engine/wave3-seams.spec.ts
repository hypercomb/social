// games/bubble/engine/wave3-seams.spec.ts
//
// The seams wave 3's lanes left to the integration (BUILD3 §6.1): the game
// wiring of the flourish hold's ease out and rest, the Off option, the top
// trophy, the round's charm, the tally's rain and payout, the trophy ladder's
// reset, the family drawn afresh after a continue, the keepsake slots'
// readout, the strike items' shots in the real world, a clear-based task's
// reward taken in the clear, and a blow held into the shop.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { arenaPlan, arenaRound, arenaWorld } from './arena.test.js'
import type { PlannedRound, PlannedWorld } from './campaign-plan.js'
import {
  CHARM_DRAWN, CHARM_TREATS, DEATH_TIME, FLOURISH_HOLD, FLOURISH_OUT, FLOURISH_REST, INTRO_TIME, POLLEN_SHOTS, STEP,
  TILE, TREAT_VALUES, TROPHY_LADDER,
} from './constants.js'
import { createEnemy } from './enemies.js'
import { BubbleGame } from './game.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { resolveInteractions } from './interactions.js'
import { collectItem, spawnPowerUp, spawnTreat, startFlourish } from './items.js'
import { killPlayer } from './player.js'
import { fireEnemyStinger, firePollenBurst, updateProjectiles } from './projectiles.js'
import { keepsakeKey } from './scoring.js'
import type { GameEvent, ItemState, PlannedOffer, PlayerInput, SectionLayout, TaskState, TreatKind, World } from './types.js'

/** The arena's floor. */
const FLOOR_TOP = 25 * TILE
const IDLE: PlayerInput = { left: false, right: false, jump: false, blow: false }
const seconds = (time: number): number => Math.ceil(time / STEP) + 1
const HOLD_STEPS = Math.round(FLOURISH_HOLD / STEP)

function play(game: BubbleGame, steps: number): GameEvent[] {
  const events: GameEvent[] = []
  for (let i = 0; i < steps; i++) {
    game.step([IDLE, IDLE])
    events.push(...game.drainEvents())
  }
  return events
}

/** A round with a moth flying far from the bee, played in and settled. */
function settled(rounds: RoundDefinition[] = [arenaRound({ 6: `${'.'.repeat(24)}m${'.'.repeat(5)}` }, { id: 'moth' })]): BubbleGame {
  const game = new BubbleGame({ rounds })
  game.start(1)
  for (let i = 0; i < 20000 && game.state !== 'playing'; i++) game.step([])
  game.drainEvents()
  expect(game.state).toBe('playing')
  return game
}

/** A treat of `kind` from the trophy ladder, lying in the world. */
function trophy(world: World, kind: TreatKind): ItemState {
  const dropped = spawnTreat(world, kind, 15 * TILE, FLOOR_TOP)
  const item: ItemState = { ...dropped, source: 'trophy' }
  world.items[world.items.indexOf(dropped)] = item
  return item
}

// ── the flourish hold, as the game plays it ─────────────────────────────

describe('a flourish\'s ease out and rest (§1.196–§1.197)', () => {
  it('the hold lets go into FLOURISH_OUT of ease out, which runs down in play', () => {
    const game = settled()
    game.world.flourish = { player: 0, kind: 'perk-stage', left: FLOURISH_HOLD }
    play(game, HOLD_STEPS)
    expect(game.world.flourish).toBeNull()
    expect(game.world.flourishOut).toBe(FLOURISH_OUT)
    play(game, seconds(FLOURISH_OUT))
    expect(game.world.flourishOut).toBe(0)
  })

  it('no pest or shot hurts a bee during the ease out; after it, one does', () => {
    for (const [out, phase] of [[FLOURISH_OUT, 'playing'], [0, 'dying']] as const) {
      const { world, players } = arenaWorld()
      const bee = players[0]
      bee.invulnerable = 0
      world.flourishOut = out
      fireEnemyStinger(world, boxCenterX(bee.body), boxCenterY(bee.body), 10, 0)
      resolveInteractions(world)
      expect(bee.phase, String(out)).toBe(phase)
    }
  })

  it('a bee rests FLOURISH_REST after its flourish before another; the game counts the rest down', () => {
    const { world, players } = arenaWorld()
    const bee = players[0]
    expect(startFlourish(world, bee, 'perk-stage')).toBe(true)
    expect(bee.flourishRest).toBe(FLOURISH_REST)
    world.flourish = null
    expect(startFlourish(world, bee, 'perk-stage')).toBe(false)
    const game = settled()
    const player = game.players[0]
    player.flourishRest = FLOURISH_REST
    play(game, seconds(FLOURISH_REST))
    expect(player.flourishRest).toBe(0)
    expect(startFlourish(game.world, player, 'perk-stage')).toBe(true)
  })

  it('with flourishes Off no hold ever plays, in this round or the next', () => {
    const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'one' }), arenaRound({}, { id: 'two' })] })
    game.start(1)
    game.flourishHolds = false
    expect(game.world.flourishHolds).toBe(false)
    for (let i = 0; i < 40000 && game.roundIndex === 0; i++) game.step([IDLE])
    expect(game.roundIndex).toBe(1)
    for (let i = 0; i < 20000 && game.state !== 'playing'; i++) game.step([IDLE])
    expect(game.world.flourishHolds).toBe(false)
    expect(startFlourish(game.world, game.players[0], 'perk-stage')).toBe(false)
    expect(game.world.flourish).toBeNull()
  })

  it('the top trophy sets off one flourish in a round, not two', () => {
    const { world, players } = arenaWorld()
    const bee = players[0]
    const top = TROPHY_LADDER[TROPHY_LADDER.length - 1]
    collectItem(world, bee, trophy(world, top))
    expect(world.flourish).toMatchObject({ player: 0, kind: 'trophy' })
    world.flourish = null
    bee.flourishRest = 0
    collectItem(world, bee, trophy(world, top))
    expect(world.flourish).toBeNull()
  })
})

// ── the strike items in the world ───────────────────────────────────────

describe('the strike items in the world', () => {
  it('a pollen shot is spent on the first pest it beats', () => {
    const { world } = arenaWorld()
    const x = 15 * TILE
    const shots = firePollenBurst(world, x, FLOOR_TOP - TILE, 0, 1)
    world.projectiles = [shots[0]]
    const first = createEnemy(world, 'ant', x, FLOOR_TOP, 1, { entering: false })
    const second = createEnemy(world, 'ant', x, FLOOR_TOP, 1, { entering: false })
    resolveInteractions(world)
    expect(shots[0].spent).toBe(true)
    expect([first, second].filter(pest => pest.phase === 'active')).toHaveLength(1)
  })

  it('a pollen burst sends POLLEN_SHOTS pollen shots', () => {
    const { world } = arenaWorld()
    const shots = firePollenBurst(world, 15 * TILE, FLOOR_TOP - TILE, 0, 1)
    expect(shots.map(shot => shot.kind)).toEqual(Array.from({ length: POLLEN_SHOTS }, () => 'pollen'))
  })

  it('the swarm call taken sets a swarm going, which the step moves', () => {
    const { world, players } = arenaWorld()
    const bee = players[0]
    const item = spawnPowerUp(world, { kind: 'swarm-call', near: bee })!
    collectItem(world, bee, item)
    expect(world.swarms).toHaveLength(1)
    const swarm = world.swarms[0]
    const start = swarm.x
    updateProjectiles(world, STEP)
    expect(swarm.x).not.toBe(start)
  })
})

// ── the round's charm ───────────────────────────────────────────────────

describe('the round\'s charm (§1.190)', () => {
  it('a normal round\'s * hangs its charm, which the readout names until it is taken', () => {
    const game = settled([arenaRound({ 10: `${'.'.repeat(5)}*${'.'.repeat(24)}` }, { id: 'charmed' })])
    const colour = CHARM_DRAWN[0]
    expect(game.charm).toEqual({ colour, taken: false })
    const item = game.world.items.find(lying => lying.source === 'charm')!
    expect(item.treat).toBe(CHARM_TREATS[colour])
    collectItem(game.world, game.players[0], item)
    expect(game.charm).toEqual({ colour, taken: true })
  })

  it('a round with no * has none', () => {
    expect(settled().charm).toBeNull()
  })

  it('in a plan, the first fixed slot and every drawn slot cycle CHARM_DRAWN; later fixed slots are azure, the last violet', () => {
    const layout: SectionLayout = {
      id: 'standard', name: 'Standard', slots: 7, fixed: [1, 4, 7], tall: [],
      easy: [2, 3], hard: [5, 6], gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
    }
    const charmed = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({ 10: `${'.'.repeat(5)}*${'.'.repeat(24)}` }, { id }) })
    const pool = [charmed('drawn-a'), charmed('drawn-b')]
    const planned: PlannedWorld = {
      id: 'meadow', name: 'meadow', look: 'meadow', layout,
      fixed: { 1: charmed('first'), 4: charmed('middle'), 7: charmed('last') }, easy: pool, hard: pool, bonus: [], gem: null,
      boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [],
    }
    const seen = new Map<number, string>()
    for (let index = 0; index < 7; index++) {
      const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
      game.start(1, index, { seed: 1, plan: arenaPlan(planned) })
      const slot = game.slot!
      seen.set(slot.slot, game.charm!.colour)
    }
    expect(seen.get(1)).toBe(CHARM_DRAWN[1 % CHARM_DRAWN.length])
    expect(seen.get(4)).toBe('azure')
    expect(seen.get(7)).toBe('violet')
    for (const slot of [2, 3, 5, 6]) expect(seen.get(slot), String(slot)).toBe(CHARM_DRAWN[slot % CHARM_DRAWN.length])
  })
})

// ── the tally, the trophies and the family across rounds ────────────────

describe('across rounds', () => {
  /** Two empty rounds: the first is won as soon as it is played. */
  const EMPTY = [arenaRound({}, { id: 'one' }), arenaRound({}, { id: 'two' })]

  it('a won round rains the tally of a bee whose digits add to ten, and the turn pays what is left lying', () => {
    const game = new BubbleGame({ rounds: EMPTY })
    game.start(1)
    // 9 + 9 + 9 + 9 + 4 = 40: four treats, falling TALLY_GAP apart, so the
    // last ones are still in the air when the clear ends.
    const score = 99994
    game.players[0].score = score
    const events: GameEvent[] = []
    const bee = game.players[0]
    for (let i = 0; i < 40000 && game.roundIndex === 0; i++) {
      game.step([IDLE])
      events.push(...game.drainEvents())
      // Once it rains, the bee stands away from where the treats fall, so
      // only the payout at the turn can give them to it.
      if (events.some(event => event.type === 'tally')) bee.body.x = 20 * TILE
    }
    const tally = events.find(event => event.type === 'tally')
    expect(tally).toMatchObject({ type: 'tally', player: 0, sum: 40, count: 4 })
    const kind = (tally as { kind: keyof typeof TREAT_VALUES }).kind
    const taken = events.filter(event => event.type === 'collect' && event.source === 'tally')
    expect(taken).toHaveLength(4)
    expect(game.players[0].score).toBeGreaterThanOrEqual(score + 4 * TREAT_VALUES[kind])
  })

  it('every round starts each bee\'s trophies at the ladder\'s foot', () => {
    const game = new BubbleGame({ rounds: EMPTY })
    game.start(1)
    game.players[0].trophyStep = 3
    for (let i = 0; i < 40000 && game.roundIndex === 0; i++) game.step([IDLE])
    expect(game.roundIndex).toBe(1)
    expect(game.players[0].trophyStep).toBe(0)
  })

  it('a continue draws its next family afresh (§1.181)', () => {
    const game = settled()
    game.world.run.lastFamily = 'strike'
    const bee = game.players[0]
    bee.lives = 1
    bee.invulnerable = 0
    killPlayer(game.world, bee)
    play(game, seconds(DEATH_TIME))
    expect(game.state).toBe('gameover')
    expect(game.continueGame()).toBe(true)
    expect(game.world.run.lastFamily).toBeNull()
  })
})

// ── the keepsake slots' readout ─────────────────────────────────────────

describe('the keepsake slots\' readout (d§4.3)', () => {
  const LAYOUT: SectionLayout = {
    id: 'standard', name: 'Standard', slots: 20, fixed: [], tall: [],
    easy: Array.from({ length: 10 }, (_, i) => i + 1), hard: Array.from({ length: 10 }, (_, i) => i + 11),
    gate: null, challenge: null, wander: null, bonus: null, keepsakes: [3, 8, 13], tasks: [],
  }
  const round = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({}, { id }) })
  const world = (keepsakes: PlannedWorld['keepsakes']): PlannedWorld => {
    const rounds = Array.from({ length: 4 }, (_, i) => round(`w-${i}`))
    return {
      id: 'meadow', name: 'meadow', look: 'meadow', layout: LAYOUT, fixed: {}, easy: rounds, hard: rounds, bonus: [], gem: null,
      boss: null, maze: null, keepsakes, keepsakeNames: keepsakes ? ['A', 'B', 'C'] : null, ladder: null, offers: [], tasks: [],
    }
  }

  it('names the world\'s three keepsakes and which the run holds', () => {
    const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
    game.start(1, 0, { seed: 1, plan: arenaPlan(world(['buttercup-locket', 'grass-whistle', 'ladybird-button'])) })
    expect(game.keepsakeSlots).toEqual([
      { look: 'buttercup-locket', held: false }, { look: 'grass-whistle', held: false }, { look: 'ladybird-button', held: false },
    ])
    game.world.run.keepsakes.push(keepsakeKey('meadow', 1))
    expect(game.keepsakeSlots?.map(slot => slot.held)).toEqual([false, true, false])
  })

  it('is null in a world with no set, and in flat mode', () => {
    const bare = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
    bare.start(1, 0, { seed: 1, plan: arenaPlan(world(null)) })
    expect(bare.keepsakeSlots).toBeNull()
    const flat = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
    flat.start(1)
    play(flat, seconds(INTRO_TIME))
    expect(flat.keepsakeSlots).toBeNull()
  })
})

// ── the clear and the shop, as the game steps them (BUILD3 §6.1 step 4) ──

describe('the clear and the shop', () => {
  it('a clear-based task\'s reward grows in the clear and is collected there', () => {
    const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'one' }), arenaRound({}, { id: 'two' })] })
    game.start(1)
    const task: TaskState = {
      row: 'unhurt-task', word: 'unhurt', count: 0, seconds: 0, pest: null,
      reward: { kind: 'points', look: 'honeycomb', value: TREAT_VALUES.honeycomb },
      progress: 0, clock: Infinity, state: 'open', floorArmed: [false, false], missedAt: null,
    }
    game.world.task = task
    const bee = game.players[0]
    let takenIn: string | null = null
    for (let i = 0; i < 40000 && game.roundIndex === 0 && !takenIn; i++) {
      game.step([IDLE])
      // The bee stands on the reward where it grew, so only the clear's own
      // pickup can take it.
      const reward = game.world.items.find(item => item.source === 'task')
      if (reward && game.state === 'clear') {
        bee.body.x = reward.body.x
        bee.body.y = reward.body.y + reward.body.h - bee.body.h
      }
      for (const event of game.drainEvents()) {
        if (event.type === 'collect' && event.source === 'task') takenIn = game.state
      }
    }
    expect(task.state).toBe('done')
    expect(takenIn).toBe('clear')
  })

  it('a blow held from play into the shop buys nothing until it is released and pressed again', () => {
    const layout: SectionLayout = {
      id: 'little', name: 'Little', slots: 1, fixed: [1], tall: [], easy: [], hard: [],
      gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
    }
    const offers: readonly PlannedOffer[] = [
      { item: { id: 'nectar', name: 'nectar', does: 'nectar', effect: 'nectar', look: 'nectar', weight: 0 }, price: 4 },
    ]
    const planned = (index: number): PlannedWorld => ({
      id: `w${index}`, name: `World ${index}`, look: 'meadow', layout,
      fixed: { 1: { sig: `w${index}-1`, definition: arenaRound({}, { id: `w${index}-1` }) } },
      easy: [], hard: [], bonus: [], gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null,
      offers, tasks: [],
    })
    const game = new BubbleGame({ rounds: [arenaRound({}, { id: 'flat' })] })
    game.start(1, 0, { seed: 1, plan: arenaPlan(planned(0), planned(1)), honey: 10 })
    const BLOW: PlayerInput = { ...IDLE, blow: true }
    for (let i = 0; game.state !== 'shop' && i < 60 * 30; i++) {
      if (game.state === 'playing') game.world.enemies = []
      game.step([BLOW])
    }
    expect(game.state).toBe('shop')
    game.drainEvents()
    for (let i = 0; i < 10; i++) game.step([BLOW])
    const bought = game.drainEvents().filter(event => event.type === 'buy' || event.type === 'buy-refused')
    expect([bought, game.honey]).toEqual([[], 10])
    game.step([IDLE])
    game.step([BLOW])
    expect(game.drainEvents().filter(event => event.type === 'buy')).toHaveLength(1)
    expect(game.honey).toBe(6)
  })
})
