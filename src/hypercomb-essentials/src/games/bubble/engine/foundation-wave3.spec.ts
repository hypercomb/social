// games/bubble/engine/foundation-wave3.spec.ts
//
// The foundation's wave-3 pieces, each pinned: passives and the trap hold,
// perk stages and the compass, the range, the level's pest waits and powered
// defeats, the new player fields, the tide, and the art's shared reads.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { blowBubble, hasBubbleRoom, popBubble, spawnRisingBubble } from './bubbles.js'
import { aimStingers, fireVolley, tendCompass } from './compass.js'
import { tidePace } from './climb.js'
import {
  DIFFICULTY, ESCAPE_ALARM, ESCAPE_TIME, ESCAPE_WARN, HOLD_CURVE, HOLD_OPENING, MAX_FLOATING_BUBBLES, PERK_STAGES,
  RANGE_STOPS, TALLY_MOST, TALLY_TREATS, THISTLE_FAN_OF, TIDE_RISE, TILE, TREAT_VALUES, TROPHY_LADDER,
} from './constants.js'
import { createEnemy, defeatEnemy, pestWait, trapEnemy, updateEnemies } from './enemies.js'
import { raisePerkStage, shotRangeFactor, takeCompass } from './items.js'
import { countPassives, grantPassive, tendPassives } from './passives.js'
import { createPlayer, endRoundPowers, placePlayerAtStart } from './player.js'
import { cycleRange, shotReachOf } from './reed.js'
import { tallyOf } from './scoring.js'
import { trapHoldAt } from './campaign-plan.js'
import type { Difficulty, ItemState, PlayerState, World } from './types.js'
import { plainPerkStages } from './types.js'
import { createWorld, escapeWarningAt, perkStageOf, startChain, trapHoldNow, trapTimeOf } from './world.js'

type Grid = string[][]

function worldOf(options: { players?: PlayerState[]; difficulty?: Difficulty; build?: (grid: Grid) => void; lap?: number } = {}): World {
  const grid: Grid = Array.from({ length: ROUND_ROWS }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW ? '#' : '.')))
  options.build?.(grid)
  const definition: RoundDefinition = {
    id: 'wave-1', name: 'Wave', world: 'orchard', kind: 'normal', map: grid.map(line => line.join('')),
    gather: { col: 16, row: 5 }, special: 'stinger',
  }
  return createWorld({
    index: 0, definition, lap: options.lap ?? 1, seed: 1, players: options.players ?? [], difficulty: options.difficulty,
  })
}

/** A round still in play: one pest asleep high in the far corner. */
function openRound(world: World): World {
  const pest = createEnemy(world, 'ant', 2 * TILE, 2 * TILE, 1)
  pest.phase = 'active'
  world.enemies.push(pest)
  return world
}

function beeIn(world: World): PlayerState {
  const bee = world.players[0]
  placePlayerAtStart(world, bee)
  bee.phase = 'playing'
  return bee
}

function compassItem(row: string | null): ItemState {
  return {
    id: 99, kind: 'power', treat: null, power: 'waggle-compass', keepsake: null, passive: null, row, source: 'power-up',
    large: false, value: 0, body: { x: 0, y: 0, w: 1, h: 1 }, vy: 0, grounded: true, age: 0, life: 10, floating: false,
  } as unknown as ItemState
}

describe('the new player fields', () => {
  it('a new bee holds no stage, compass or range, and no flight fuel', () => {
    const bee = createPlayer(0)
    expect(bee.perkStages).toEqual(plainPerkStages())
    expect(bee.compass).toBeNull()
    expect(bee.rangeStop).toBe(0)
    expect(bee.heldRange).toBe(false)
    expect(bee.wing).toBe(0)
    expect(bee.honeyScore).toBe(0)
    expect(bee.perkQueue).toEqual([])
    expect(bee.webbed).toBe(0)
    expect(bee.shieldNext).toBeNull()
    expect(bee.shieldFrom).toBeNull()
  })

  it('endRoundPowers drops the stages and the compass, never the perks', () => {
    const bee = createPlayer(0)
    bee.powers.clover = true
    bee.perkStages.clover = 3
    bee.compass = 'row'
    endRoundPowers(bee)
    expect(bee.powers.clover).toBe(true)
    expect(bee.perkStages).toEqual(plainPerkStages())
    expect(bee.compass).toBeNull()
  })

  it('placing a bee at its start ends round powers and preserves spent fuel', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = world.players[0]
    bee.perkStages.mint = 3
    bee.wing = 0
    placePlayerAtStart(world, bee)
    expect(bee.perkStages.mint).toBe(1)
    expect(bee.wing).toBe(0)
  })
})

describe('perk stages', () => {
  it('a perk taken again climbs a stage up to PERK_STAGES and says so', () => {
    const world = openRound(worldOf({ players: [createPlayer(0)] }))
    const bee = beeIn(world)
    bee.powers.clover = true
    raisePerkStage(world, bee, 'clover')
    expect(perkStageOf(bee, 'clover')).toBe(2)
    expect(world.events.at(-1)).toMatchObject({ type: 'perk-stage', perk: 'clover', stage: 2 })
    for (let i = 0; i < PERK_STAGES; i++) raisePerkStage(world, bee, 'clover')
    expect(perkStageOf(bee, 'clover')).toBe(PERK_STAGES)
  })

  it('a reed stage-up sets the range to Long', () => {
    const world = openRound(worldOf({ players: [createPlayer(0)] }))
    const bee = beeIn(world)
    bee.powers['reed-pipe'] = true
    raisePerkStage(world, bee, 'reed-pipe')
    expect(bee.rangeStop).toBe(RANGE_STOPS - 1)
  })

  it('the thistle fans THISTLE_FAN_OF its stage past the level bubble', () => {
    const counts = [1, 2, 3].map(stage => {
      const world = worldOf({ players: [createPlayer(0)] })
      const bee = beeIn(world)
      bee.powers.thistle = true
      bee.perkStages.thistle = stage
      bee.grounded = true
      blowBubble(world, bee)
      return world.bubbles.length - 1
    })
    expect(counts).toEqual([THISTLE_FAN_OF[1], THISTLE_FAN_OF[2], THISTLE_FAN_OF[3]])
  })

  it('a blow that makes no room blows the level bubble alone', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = beeIn(world)
    bee.powers.thistle = true
    blowBubble(world, bee, false)
    expect(world.bubbles).toHaveLength(1)
  })

  it('hasBubbleRoom says when the screen holds fewer than MAX_FLOATING_BUBBLES', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    expect(hasBubbleRoom(world)).toBe(true)
    for (let i = 0; i < MAX_FLOATING_BUBBLES; i++) spawnRisingBubble(world, { type: 'empty' } as never, 100)
    expect(hasBubbleRoom(world)).toBe(false)
  })

  it('a rising bubble given an x rises there', () => {
    const world = worldOf()
    const bubble = spawnRisingBubble(world, { type: 'special', special: 'stinger' }, 200)
    expect(bubble.x).toBe(200)
  })
})

describe('the range', () => {
  it('without the reed a press only says so', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = beeIn(world)
    cycleRange(world, bee)
    expect(bee.rangeStop).toBe(0)
    expect(world.events.at(-1)).toMatchObject({ type: 'range', stop: 0, unlocked: false })
  })

  it('with the reed each press steps the range, back to Normal after Long, and reaches farther', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = beeIn(world)
    bee.powers['reed-pipe'] = true
    const plain = shotReachOf(world, bee)
    const stops: number[] = []
    for (let i = 0; i < RANGE_STOPS; i++) {
      cycleRange(world, bee)
      stops.push(bee.rangeStop)
    }
    expect(stops).toEqual([1, 2, 0])
    bee.rangeStop = RANGE_STOPS - 1
    expect(shotReachOf(world, bee)).toBeGreaterThan(plain)
    expect(shotRangeFactor(bee)).toBeGreaterThan(1)
  })
})

describe('the waggle compass', () => {
  it('taking it holds its row and calls a stinger bubble up under the bee', () => {
    const world = openRound(worldOf({ players: [createPlayer(0)] }))
    const bee = beeIn(world)
    world.specialTimer = 100
    takeCompass(world, bee, compassItem('row-a'))
    expect(bee.compass).toBe('row-a')
    expect(world.specialTimer).toBe(0)
    expect(world.specialRiseX).not.toBeNull()
  })

  it('aims along the bee\'s level at a pest ahead, and fires one guided stinger at it', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = beeIn(world)
    const pest = createEnemy(world, 'ant', bee.body.x + bee.facing * 6 * TILE + bee.body.w / 2, bee.body.y + bee.body.h, 1)
    pest.phase = 'active'
    // A new pest enters from above: stand it on the floor ahead of the bee.
    pest.body.x = bee.body.x + bee.facing * 6 * TILE
    pest.body.y = bee.body.y + bee.body.h - pest.body.h
    world.enemies.push(pest)
    const aims = aimStingers(world, bee)
    expect(aims).toHaveLength(1)
    expect(aims[0]).toMatchObject({ dx: bee.facing, dy: 0, enemyId: pest.id })
    fireVolley(world, bee, 1)
    expect(world.projectiles.filter(shot => shot.aim !== null)).toHaveLength(1)
    expect(world.events.at(-1)).toMatchObject({ type: 'aimed-stingers' })
  })

  it('with nothing in aim it fires the plain shot', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const bee = beeIn(world)
    fireVolley(world, bee, 1)
    expect(world.projectiles).toHaveLength(1)
    expect(world.projectiles[0].aim).toBeNull()
  })

  it('tendCompass pushes its growth once, when due', () => {
    const world = worldOf()
    world.compassDue = { at: 1, row: 'r', pushed: false } as never
    tendCompass(world)
    expect(world.growths).toEqual([])
    world.playTime = 1
    tendCompass(world)
    tendCompass(world)
    expect(world.growths).toEqual([{ kind: 'compass', row: 'r' }])
  })
})

describe('the trap hold and passives', () => {
  it('a hold stretches the trapped time; a warning never comes later than a plain pest\'s before the end', () => {
    const world = worldOf()
    expect(trapTimeOf(world, 'ant', 1)).toBe(ESCAPE_TIME)
    expect(trapTimeOf(world, 'ant', 3)).toBe(ESCAPE_TIME * 3)
    expect(escapeWarningAt(ESCAPE_WARN, ESCAPE_TIME)).toBe(ESCAPE_WARN)
    expect(escapeWarningAt(ESCAPE_ALARM, ESCAPE_TIME * 3)).toBe(ESCAPE_TIME * 3 - (ESCAPE_TIME - ESCAPE_ALARM))
  })

  it('the plan\'s hold follows HOLD_CURVE, and past it only slot 1 holds', () => {
    const layout = { slots: 20, tall: [10] } as never
    expect(trapHoldAt(0, 1, layout)).toBe(HOLD_CURVE[0][0])
    expect(trapHoldAt(0, 12, layout)).toBe(HOLD_CURVE[0][1])
    expect(trapHoldAt(HOLD_CURVE.length, 1, layout)).toBe(HOLD_OPENING)
    expect(trapHoldAt(HOLD_CURVE.length, 2, layout)).toBe(1)
  })

  it('a hushbell raises the hold, says so, and counts down with the rounds', () => {
    const world = openRound(worldOf())
    const before = trapHoldNow(world)
    grantPassive(world, 'hushbell', 3, null, 0, 0, 0)
    expect(trapHoldNow(world)).toBeGreaterThan(before)
    expect(world.events.at(-1)).toMatchObject({ type: 'passive', phase: 'gain', rounds: 3, changed: true })
    countPassives(world)
    expect(world.events.at(-1)).toMatchObject({ phase: 'count', roundsLeft: 2 })
    countPassives(world)
    countPassives(world)
    expect(world.events.at(-1)).toMatchObject({ phase: 'expire' })
    expect(world.run.passives).toEqual([])
  })

  it('a pest caught before the bell is hushed too, and its bubble says its hold', () => {
    const world = openRound(worldOf({ players: [createPlayer(0)] }))
    const bee = beeIn(world)
    const pest = world.enemies[0]
    const bubble = blowBubble(world, bee)
    trapEnemy(world, pest, bubble)
    expect(bubble.trapHold).toBe(trapHoldNow(world))
    const before = bubble.escapeAt
    grantPassive(world, 'hushbell', 3, null, 0, 0, 0)
    expect(bubble.trapHold).toBe(trapHoldNow(world))
    expect(bubble.escapeAt).toBe(trapTimeOf(world, pest.kind, trapHoldNow(world)))
    expect(bubble.escapeAt).toBeGreaterThan(before)
    expect(world.events.find(event => event.type === 'trap')).toMatchObject({ player: 0 })
  })

  it('a bell taken after the round is won starts with the next round', () => {
    const world = worldOf()
    grantPassive(world, 'hushbell', 3, null, 0, 0, 0)
    countPassives(world)
    expect(world.run.passives[0]).toMatchObject({ roundsLeft: 3, fresh: false })
  })

  it('a shorter bell never replaces a longer one', () => {
    const world = openRound(worldOf())
    grantPassive(world, 'hushbell', 5, null, 0, 0, 0)
    grantPassive(world, 'hushbell', 1, null, 0, 0, 0)
    expect(world.run.passives[0].rounds).toBe(5)
    expect(world.events.at(-1)).toMatchObject({ changed: false })
  })

  it('tendPassives pushes its growth once, when due', () => {
    const world = worldOf()
    world.passiveDue = { at: 0, kind: 'hushbell', row: null, rounds: 3, pushed: false } as never
    tendPassives(world)
    tendPassives(world)
    expect(world.growths).toEqual([{ kind: 'passive', passive: 'hushbell', row: null, rounds: 3 }])
  })
})

describe('the level', () => {
  it('pestWait scales a wait by the level\'s pestTempo', () => {
    const world = worldOf({ difficulty: 'extreme' })
    expect(pestWait(world, 2)).toBe(2 * DIFFICULTY.extreme.pestTempo)
  })

  it('a powered defeat scores poweredScore times over and says its factor', () => {
    const world = worldOf({ difficulty: 'extreme', players: [createPlayer(0)] })
    const pest = createEnemy(world, 'ant', 200, FLOOR_ROW * TILE, 1)
    world.enemies.push(pest)
    defeatEnemy(world, pest, 1, 0, undefined, true)
    const defeat = world.events.find(event => event.type === 'defeat')
    expect(defeat).toMatchObject({ factor: DIFFICULTY.extreme.poweredScore })
    expect(pest.powered).toBe(true)
  })

  it('a pest defeat for no bee is never powered', () => {
    const world = worldOf({ difficulty: 'extreme' })
    const pest = createEnemy(world, 'ant', 200, FLOOR_ROW * TILE, 1)
    defeatEnemy(world, pest, 1, -1, undefined, true)
    expect(pest.powered).toBe(false)
  })

  it('the tide rises at TIDE_RISE on lap 1 at normal, quicker on later laps', () => {
    expect(tidePace(worldOf())).toBe(TIDE_RISE)
    expect(tidePace(worldOf({ lap: 2 }))).toBeGreaterThan(TIDE_RISE)
  })
})

describe('tally treats and the trophy ladder', () => {
  it('tallyOf reads the digit sum and the tens digit (§1.177)', () => {
    expect(tallyOf(280)).toEqual({ sum: 10, kind: 'crown-cake', count: 1 })
    expect(tallyOf(1990)).toBeNull()
    expect(tallyOf(4600)).toEqual({ sum: 10, kind: TALLY_TREATS[0], count: 1 })
    expect(TALLY_TREATS[0]).toBe('honey-drop')
    expect(tallyOf(99910)).toBeNull()
    expect(tallyOf(46000)).toEqual({ sum: 10, kind: 'honey-drop', count: 1 })
    expect(tallyOf(55550)).toEqual({ sum: 20, kind: 'sunflower', count: 2 })
  })

  it('a tally never rains more than TALLY_MOST, and a score of nothing tallies nothing', () => {
    expect(tallyOf(5999990)).toEqual({ sum: 50, kind: 'golden-comb', count: TALLY_MOST })
    expect(tallyOf(0)).toBeNull()
  })

  it('the ladder is eight treats, each dearer than the last', () => {
    expect(TROPHY_LADDER).toEqual(['acorn', 'hazelnut', 'rosehip', 'fig', 'plum', 'peach', 'amber-honey', 'star-blossom'])
    expect(TROPHY_LADDER.map(kind => TREAT_VALUES[kind])).toEqual([800, 1200, 1800, 2500, 3500, 5000, 7000, 10000])
  })

  it('a new bee starts at the ladder\'s foot', () => {
    expect(createPlayer(0).trophyStep).toBe(0)
  })

  it('a pest popped out of its bubble is a pop; any other defeat is not', () => {
    const world = openRound(worldOf({ players: [createPlayer(0)] }))
    const bee = beeIn(world)
    const pest = world.enemies[0]
    const bubble = blowBubble(world, bee)
    trapEnemy(world, pest, bubble)
    popBubble(world, bubble, startChain(world), 0)
    expect(pest.phase).toBe('defeated')
    expect(pest.defeatCause).toBe('pop')
    const other = createEnemy(world, 'ant', 200, FLOOR_ROW * TILE, 1)
    defeatEnemy(world, other, startChain(world), 0)
    expect(other.defeatCause).toBe('other')
  })

  it('until the ladder is written, a defeat without a pop still lands a treat', () => {
    const world = worldOf({ players: [createPlayer(0)] })
    const pest = createEnemy(world, 'ant', 200, (FLOOR_ROW - 1) * TILE, 1)
    defeatEnemy(world, pest, startChain(world), 0)
    for (let i = 0; i < 600 && world.enemies.includes(pest); i++) updateEnemies(world, 1 / 60)
    expect(world.enemies).not.toContain(pest)
    expect(world.items.filter(item => item.kind === 'treat')).toHaveLength(1)
  })
})
