import { describe, expect, it } from 'vitest'
import { arenaMap, arenaWorld, held } from './arena.test.js'
import { openBand, tendClimb } from './climb.js'
import { CLIMB_DOOR_SCORE_PER_BAND, CLIMB_JAR_SCORE, CLIMB_KEY_SCORE, STEP, TIDE_DELAY, TILE } from './constants.js'
import { updatePlayer } from './player.js'
import { playClimb } from '../rounds/climb-play.test.js'
import { ROUND_COLUMNS, ROUND_ROWS, type GoalKind, type RoundDefinition } from '../rounds/round-format.js'
import type { Box, PlayerState } from './types.js'

function course(goal: GoalKind): RoundDefinition {
  const height = ROUND_ROWS * 3
  const map = arenaMap({}, height).map(row => row.split(''))
  for (let row = height - 4; row > 3; row -= 3) {
    for (let col = 4; col <= 24; col++) map[row][col] = '='
  }
  map[height - 2][5] = '1'
  map[height - 2][26] = '2'
  map[4][13] = 'D'
  if (goal === 'keys') {
    map[height - 5][8] = '+'
    map[height - 29][15] = '+'
    map[height - 56][21] = '+'
  }
  if (goal === 'levers') {
    map[height - 8][10] = '!'
    map[height - 32][11] = '!'
    map[height - 10][6] = '%'
    map[height - 10][7] = '%'
    map[height - 34][5] = '%'
  }
  if (goal === 'carry') map[height - 2][17] = 'J'
  return {
    id: goal, name: goal, world: 'meadow', kind: 'normal', goal,
    map: map.map(row => row.join('')), gather: { col: ROUND_COLUMNS / 2, row: 3 },
  }
}

function placeAt(bee: PlayerState, box: Box): void {
  bee.body.x = box.x + (box.w - bee.body.w) / 2
  bee.body.y = box.y + box.h - bee.body.h
  bee.vy = 0
}

describe('Goal climbs', () => {
  it('collects each key once and pays both bees when either enters', () => {
    const { world, players: [yellow, blue] } = arenaWorld(course('keys'), 2)
    const climb = world.climb!
    placeAt(blue, climb.door)
    tendClimb(world, STEP)
    expect(climb.entered).toBe(-1)
    for (const key of climb.keys) {
      placeAt(yellow, key)
      tendClimb(world, STEP)
      tendClimb(world, STEP)
    }
    expect(climb.entered).toBe(blue.slot)
    expect(yellow.score).toBe(3 * CLIMB_KEY_SCORE + 3 * CLIMB_DOOR_SCORE_PER_BAND)
    expect(blue.score).toBe(3 * CLIMB_DOOR_SCORE_PER_BAND)
  })

  it('opens only the lever’s own band and preserves earlier gate openings', () => {
    const { world, players: [bee] } = arenaWorld(course('levers'))
    const climb = world.climb!
    const bottom = world.round.climb!.gates.filter(gate => gate.row >= ROUND_ROWS * 2)
    const middle = world.round.climb!.gates.find(gate => gate.row < ROUND_ROWS * 2)!
    placeAt(bee, climb.levers[1])
    tendClimb(world, STEP)
    expect(bottom.every(gate => world.terrain.cell(gate.col, gate.row) === 'air')).toBe(true)
    expect(world.terrain.cell(middle.col, middle.row)).toBe('solid')
    expect(world.events.filter(event => event.type === 'climb' && event.phase === 'gate')).toHaveLength(1)
    openBand(world, 1)
    expect(world.terrain.cell(middle.col, middle.row)).toBe('air')
    expect(bottom.every(gate => world.terrain.cell(gate.col, gate.row) === 'air')).toBe(true)
  })

  it('leaves a dropped jar down until the dropping bee leaves or the other bee takes it', () => {
    const { world, players: [yellow, blue] } = arenaWorld(course('carry'), 2)
    const climb = world.climb!
    const jar = climb.jar!
    placeAt(yellow, jar.body)
    tendClimb(world, STEP)
    expect(jar.holder).toBe(yellow.slot)
    updatePlayer(world, yellow, held({ blow: true }), STEP)
    tendClimb(world, STEP)
    expect(jar.holder).toBe(-1)
    expect(world.bubbles).toHaveLength(0)
    placeAt(blue, jar.body)
    tendClimb(world, STEP)
    expect(jar.holder).toBe(blue.slot)
    placeAt(blue, climb.door)
    tendClimb(world, STEP)
    expect(jar.home).toBe(true)
    expect(blue.score - yellow.score).toBe(CLIMB_JAR_SCORE)
  })

  it('uses the usual shield and invulnerability rules while the tide rises', () => {
    const { world, players: [bee] } = arenaWorld(course('tide'))
    const climb = world.climb!
    world.playTime = TIDE_DELAY - STEP
    tendClimb(world, STEP)
    expect(climb.tide).toBe(world.terrain.height)
    world.playTime = TIDE_DELAY + 1
    climb.tide = bee.body.y + bee.body.h - TILE / 2
    bee.shield = 1
    const lives = bee.lives
    tendClimb(world, STEP)
    expect(bee.lives).toBe(lives)
    bee.shield = 0
    bee.invulnerable = 1
    tendClimb(world, STEP)
    expect(bee.lives).toBe(lives)
    bee.invulnerable = 0
    tendClimb(world, STEP)
    expect(bee.lives).toBe(lives - 1)
  })

  it.each(['keys', 'levers', 'carry', 'tide'] as const)('finishes the %s course through regular inputs', goal => {
    const trial = playClimb(course(goal), goal === 'tide' ? 'hard' : 'normal')
    expect(trial.faults).toEqual([])
    expect(trial.seconds).toBeGreaterThan(0)
  })
})
