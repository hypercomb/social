// games/bubble/engine/scoring.spec.ts
//
// Points, extra bees and the letters of HONEY: thresholds crossed one at a
// time and several at once, the lives cap, a bee that is out, the word and
// the extra bee it brings. And the score's secrets: which scores hold one,
// and that every award keeps a score's last digit 0.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { BOSS_KINDS, FLOOR_ROW, MAX_ROUND_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  BONUS_PERFECT_SCORE, BOSS_DEFEAT_SCORE, BOSS_HIT_SCORE, DEFEAT_SCORES, EXTRA_LIFE_EVERY, EXTRA_LIFE_FIRST,
  GEM_PERFECT_SCORE, LETTER_SCORE, LETTER_WORD, LUCKY_SECRETS, MAX_LIVES, PLAYER_HEIGHT, PLAYER_WIDTH, POP_SCORE,
  POWER_UP_SCORE, SCORE_UNIT, START_LIVES, TILE, TREAT_VALUES,
  BOSS_DEFEAT_SCORE_OF, CLIMB_DOOR_SCORE_PER_BAND, CLIMB_JAR_SCORE, CLIMB_KEY_SCORE, CLIMB_LEVER_SCORE, EXTREME_POWERED_SCORE_FACTOR,
  HONEY_JAR_MAX, HONEY_POINTS, JAPANESE_HORNET_DEFEAT_SCORE, KEEPSAKE_SET_BONUS, KEEPSAKE_VALUE_FIRST, KEEPSAKE_VALUE_STEP, MAIN_BOSS_DEFEAT_SCORE,
  MAZE_NECTAR_SCORE, MAZE_SECOND_SCORE, MID_BOSS_HEALTH_SHARE, WORLD_BOSS_DEFEAT_SCORE,
} from './constants.js'
import { addScore, collectLetter, grantExtraLife, luckySecretOf, nextExtraLifeAfter, payKeepsakeSet, setHeld } from './scoring.js'
import type { GameEvent, PlayerSlot, PlayerState, World } from './types.js'
import { defaultBeeSettings, newRun, noPowers, noSkills, plainPerkStages } from './types.js'
import { createWorld } from './world.js'

function bee(slot: PlayerSlot): PlayerState {
  return {
    slot,
    body: { x: 40 + slot * 200, y: FLOOR_ROW * TILE - PLAYER_HEIGHT, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
    vx: 0, vy: 0, facing: 1, grounded: true, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 0, invulnerable: 0, shield: 0,
    blowCooldown: 0, blowBuffer: 0, blowPose: 0, heldJump: false, heldBlow: false,
    powers: noPowers(), settings: defaultBeeSettings(), jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0,
    score: 0, lives: START_LIVES, letters: [...LETTER_WORD].map(() => false), nextExtraLife: EXTRA_LIFE_FIRST,
    stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null, rangeStop: 0, heldRange: false, trophyStep: 0, flourishRest: 0,
  }
}

function worldOf(...players: PlayerState[]): World {
  const map = Array.from({ length: ROUND_ROWS }, (_, row) =>
    row === FLOOR_ROW ? '#'.repeat(ROUND_COLUMNS) : `#${'.'.repeat(ROUND_COLUMNS - 2)}#`)
  const definition: RoundDefinition = { id: 'scoring-1', name: 'Scoring', world: 'meadow', kind: 'normal', map, gather: { col: 16, row: 5 } }
  return createWorld({ index: 0, definition, lap: 1, seed: 1, players })
}

const types = (world: World): GameEvent['type'][] => world.events.map(event => event.type)
const extraLives = (world: World): number => world.events.filter(event => event.type === 'extra-life').length

describe('nextExtraLifeAfter', () => {
  it('comes first at 30 000, then at each multiple of 100 000', () => {
    expect([EXTRA_LIFE_FIRST, EXTRA_LIFE_EVERY]).toEqual([30000, 100000])
  })

  it('is the next multiple of EXTRA_LIFE_EVERY after a threshold', () => {
    expect(nextExtraLifeAfter(EXTRA_LIFE_FIRST)).toBe(EXTRA_LIFE_EVERY)
    expect(nextExtraLifeAfter(100000)).toBe(200000)
    expect(nextExtraLifeAfter(250000)).toBe(300000)
    expect(nextExtraLifeAfter(0)).toBe(100000)
  })
})

describe('addScore', () => {
  it('adds whole points to the bee in the slot and no other', () => {
    const yellow = bee(0)
    const blue = bee(1)
    const world = worldOf(yellow, blue)
    addScore(world, 1, 1234)
    addScore(world, 1, 2.5)
    expect(blue.score).toBe(1237)
    expect(yellow.score).toBe(0)
  })

  it('gives the first extra bee at exactly 30 000', () => {
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, EXTRA_LIFE_FIRST - 1)
    expect([player.lives, extraLives(world)]).toEqual([START_LIVES, 0])
    addScore(world, 0, 1)
    expect(player.lives).toBe(START_LIVES + 1)
    expect(player.nextExtraLife).toBe(100000)
    expect(world.events).toEqual([{ type: 'extra-life', player: 0 }])
  })

  it('then one at every 100 000', () => {
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, EXTRA_LIFE_FIRST)
    addScore(world, 0, 100000 - EXTRA_LIFE_FIRST - 1)
    expect(player.lives).toBe(START_LIVES + 1)
    addScore(world, 0, 1)
    expect([player.score, player.lives, player.nextExtraLife]).toEqual([100000, START_LIVES + 2, 200000])
    addScore(world, 0, 100000)
    expect([player.score, player.lives, player.nextExtraLife]).toEqual([200000, START_LIVES + 3, 300000])
  })

  it('gives a bee for every threshold one award crosses', () => {
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, 350000)
    expect(player.lives).toBe(START_LIVES + 4) // 30 000, 100 000, 200 000, 300 000
    expect(player.nextExtraLife).toBe(400000)
    expect(extraLives(world)).toBe(4)
  })

  it('never takes a bee past MAX_LIVES, and the thresholds still move on', () => {
    const player = bee(0)
    player.lives = MAX_LIVES - 1
    const world = worldOf(player)
    addScore(world, 0, 350000)
    expect(player.lives).toBe(MAX_LIVES)
    expect(player.nextExtraLife).toBe(400000)
    expect(extraLives(world)).toBe(1)
  })

  it('gives a bee that is out nothing, but keeps scoring for one that is dying', () => {
    const out = bee(0)
    out.phase = 'out'
    const dying = bee(1)
    dying.phase = 'dying'
    const world = worldOf(out, dying)
    addScore(world, 0, 50000)
    expect([out.score, out.lives]).toEqual([0, START_LIVES])
    addScore(world, 1, 50000)
    expect([dying.score, dying.lives]).toEqual([50000, START_LIVES + 1])
    // Named re-pin (§1.36): 50 000 also fills the first honey pot.
    expect(world.events).toEqual([
      { type: 'extra-life', player: 1 },
      { type: 'honey', player: 1, pots: 1, jar: 1, x: dying.body.x + PLAYER_WIDTH / 2, y: dying.body.y + PLAYER_HEIGHT / 2 },
    ])
  })

  it('ignores no points, negative points, NaN and an empty slot', () => {
    const player = bee(0)
    const world = worldOf(player)
    for (const points of [0, -500, Number.NaN, -Infinity]) addScore(world, 0, points)
    addScore(world, 1, 50000)
    expect(player.score).toBe(0)
    expect(world.events).toEqual([])
  })

  it('refuses infinite points instead of crossing thresholds forever', () => {
    // It used to loop until the heap ran out.
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, Infinity)
    expect([player.score, player.lives, world.events.length]).toEqual([0, START_LIVES, 0])
  })
})

describe('grantExtraLife', () => {
  it('adds a bee and says so', () => {
    const player = bee(0)
    const world = worldOf(player)
    grantExtraLife(world, 0)
    expect(player.lives).toBe(START_LIVES + 1)
    expect(world.events).toEqual([{ type: 'extra-life', player: 0 }])
  })

  it('stops at MAX_LIVES', () => {
    const player = bee(0)
    player.lives = MAX_LIVES
    const world = worldOf(player)
    grantExtraLife(world, 0)
    expect(player.lives).toBe(MAX_LIVES)
    expect(extraLives(world)).toBe(0)
  })

  it('gives a bee that is out, or a slot with no bee, nothing', () => {
    const player = bee(0)
    player.phase = 'out'
    const world = worldOf(player)
    grantExtraLife(world, 0)
    grantExtraLife(world, 1)
    expect(player.lives).toBe(START_LIVES)
    expect(world.events).toEqual([])
  })
})

describe('collectLetter', () => {
  it('lights the letter, scores it and says which', () => {
    const player = bee(0)
    const world = worldOf(player)
    collectLetter(world, 0, 2)
    expect(player.letters).toEqual([false, false, true, false, false])
    expect(player.score).toBe(LETTER_SCORE)
    expect(world.events).toEqual([{ type: 'letter', player: 0, letter: 2 }])
  })

  it('refuses a letter that is not one of the word\'s five', () => {
    const player = bee(0)
    const world = worldOf(player)
    for (const letter of [-1, LETTER_WORD.length, 1.5, Number.NaN]) collectLetter(world, 0, letter)
    expect(player.letters).toEqual([false, false, false, false, false])
    expect(player.score).toBe(0)
    expect(world.events).toEqual([])
  })

  it('gives a bee that is out nothing', () => {
    const player = bee(0)
    player.phase = 'out'
    const world = worldOf(player)
    collectLetter(world, 0, 0)
    expect(player.letters.some(Boolean)).toBe(false)
    expect(world.events).toEqual([])
  })

  it('needs five different letters: a second of the same one only scores', () => {
    const player = bee(0)
    const world = worldOf(player)
    for (const letter of [0, 0, 1, 2, 3, 3]) collectLetter(world, 0, letter)
    expect(player.letters).toEqual([true, true, true, true, false])
    expect(player.score).toBe(6 * LETTER_SCORE)
    expect(world.wordComplete).toBe(false)
    expect(player.lives).toBe(START_LIVES)
  })

  it('completes the word with the fifth, in any order: an extra bee, the letters start over, the round ends', () => {
    const player = bee(0)
    const world = worldOf(player)
    for (const letter of [4, 2, 0, 3, 1]) collectLetter(world, 0, letter)
    expect(world.wordComplete).toBe(true)
    expect(player.letters).toEqual([false, false, false, false, false])
    expect(player.lives).toBe(START_LIVES + 1)
    expect(player.score).toBe(5 * LETTER_SCORE)
    expect(types(world).slice(-3)).toEqual(['letter', 'word', 'extra-life'])
    expect(world.events.at(-2)).toEqual({ type: 'word', player: 0 })
    collectLetter(world, 0, 1)
    expect(player.letters).toEqual([false, true, false, false, false])
  })

  it('keeps each bee\'s letters its own', () => {
    const yellow = bee(0)
    const blue = bee(1)
    const world = worldOf(yellow, blue)
    for (const letter of [0, 1, 2]) collectLetter(world, 0, letter)
    for (const letter of [3, 4]) collectLetter(world, 1, letter)
    expect(world.wordComplete).toBe(false)
    expect(yellow.letters).toEqual([true, true, true, false, false])
    expect(blue.letters).toEqual([false, false, false, true, true])
  })

  it('still completes the word for a bee at MAX_LIVES, without a tenth bee', () => {
    const player = bee(0)
    player.lives = MAX_LIVES
    const world = worldOf(player)
    for (const letter of [0, 1, 2, 3, 4]) collectLetter(world, 0, letter)
    expect(world.wordComplete).toBe(true)
    expect(player.lives).toBe(MAX_LIVES)
  })

  it('gives both bees when the last letter\'s points also cross a threshold', () => {
    const player = bee(0)
    player.score = EXTRA_LIFE_FIRST - 4 * LETTER_SCORE - 50
    const world = worldOf(player)
    for (const letter of [0, 1, 2, 3]) collectLetter(world, 0, letter)
    expect(player.lives).toBe(START_LIVES)
    world.events.length = 0
    collectLetter(world, 0, 4)
    expect(player.score).toBe(EXTRA_LIFE_FIRST + 50)
    expect(player.lives).toBe(START_LIVES + 2)
    expect(types(world)).toEqual(['letter', 'extra-life', 'word', 'extra-life'])
  })
})

describe('luckySecretOf', () => {
  it('finds the secret where the tens and hundreds digits are alike', () => {
    expect([110, 220, 330, 440, 550, 660, 770, 880, 990].map(luckySecretOf)).toEqual([
      'shoe', 'wings', 'umbrella', 'thistle', 'rose', 'clover', 'mint', 'wax-shield', 'gem-key',
    ])
    expect(luckySecretOf(12_770)).toBe('mint')
    expect(luckySecretOf(1_000_990)).toBe('gem-key')
  })

  it('finds nothing in 00, in digits that differ, or in what is not a score', () => {
    for (const score of [0, 100, 2000, 10, 120, 210, 990 + 10, 12_340, -110, Number.NaN, Infinity]) {
      expect(luckySecretOf(score), String(score)).toBeNull()
    }
  })

  it('keeps one secret for each digit from 1 to 9, and none for 0', () => {
    expect(LUCKY_SECRETS).toHaveLength(10)
    expect(LUCKY_SECRETS[0]).toBeNull()
    expect(new Set(LUCKY_SECRETS.slice(1)).size).toBe(9)
  })

  it('reads two real digits: every award is a whole multiple of SCORE_UNIT', () => {
    const awards = [
      POP_SCORE, LETTER_SCORE, POWER_UP_SCORE, BONUS_PERFECT_SCORE, GEM_PERFECT_SCORE, BOSS_HIT_SCORE, BOSS_DEFEAT_SCORE,
      ...DEFEAT_SCORES, ...Object.values(TREAT_VALUES),
    ]
    for (const award of awards) expect(award % SCORE_UNIT, String(award)).toBe(0)
  })

  it('the award list grows with wave 3, and every award on it is still a whole multiple of SCORE_UNIT', () => {
    expect(HONEY_POINTS).toBe(50_000)
    expect(JAPANESE_HORNET_DEFEAT_SCORE).toBe(BOSS_DEFEAT_SCORE * 2)
    expect([WORLD_BOSS_DEFEAT_SCORE, MAIN_BOSS_DEFEAT_SCORE]).toEqual([BOSS_DEFEAT_SCORE / 2, BOSS_DEFEAT_SCORE * 1.5])
    expect(Object.keys(BOSS_DEFEAT_SCORE_OF).sort()).toEqual([...BOSS_KINDS].sort())
    expect(Number.isInteger(EXTREME_POWERED_SCORE_FACTOR)).toBe(true)
    const bands = Array.from({ length: MAX_ROUND_ROWS / ROUND_ROWS }, (_, i) => i + 1)
    expect(bands).toEqual([1, 2, 3, 4])
    const keepsakes = Array.from({ length: 3 }, (_, i) => KEEPSAKE_VALUE_FIRST + KEEPSAKE_VALUE_STEP * i)
    const boss = Object.values(BOSS_DEFEAT_SCORE_OF)
    const awards = [
      HONEY_POINTS, JAPANESE_HORNET_DEFEAT_SCORE, WORLD_BOSS_DEFEAT_SCORE, MAIN_BOSS_DEFEAT_SCORE,
      ...boss, ...boss.map(score => score * MID_BOSS_HEALTH_SHARE),
      CLIMB_KEY_SCORE, CLIMB_LEVER_SCORE, CLIMB_JAR_SCORE, ...bands.map(band => CLIMB_DOOR_SCORE_PER_BAND * band),
      ...keepsakes, KEEPSAKE_SET_BONUS, MAZE_NECTAR_SCORE, MAZE_SECOND_SCORE,
      ...[...DEFEAT_SCORES, ...Object.values(TREAT_VALUES)].map(score => score * EXTREME_POWERED_SCORE_FACTOR),
      ...Object.values(TREAT_VALUES),
    ]
    for (const award of awards) {
      expect(Number.isInteger(award), String(award)).toBe(true)
      expect(award > 0 && award % SCORE_UNIT === 0, String(award)).toBe(true)
    }
  })
})

describe('honey pots', () => {
  const honey = (world: World): GameEvent[] => world.events.filter(event => event.type === 'honey')

  it('puts a pot in the jar each time a bee\'s points pass a multiple of HONEY_POINTS, said at the bee', () => {
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, HONEY_POINTS - SCORE_UNIT)
    expect([world.run.honey, honey(world)]).toEqual([0, []])
    addScore(world, 0, SCORE_UNIT)
    addScore(world, 0, HONEY_POINTS * 2)
    expect([world.run.honey, world.run.honeyEarned]).toEqual([3, 3])
    const at = { x: player.body.x + PLAYER_WIDTH / 2, y: player.body.y + PLAYER_HEIGHT / 2 }
    expect(honey(world)).toEqual([
      { type: 'honey', player: 0, pots: 1, jar: 1, ...at },
      { type: 'honey', player: 0, pots: 2, jar: 3, ...at },
    ])
  })

  it('fills one jar from both bees, each passing its own multiples', () => {
    const yellow = bee(0)
    const blue = bee(1)
    const world = worldOf(yellow, blue)
    addScore(world, 0, HONEY_POINTS * 0.6)
    addScore(world, 1, HONEY_POINTS * 0.6)
    expect(world.run.honey).toBe(0)
    addScore(world, 0, HONEY_POINTS * 0.6)
    addScore(world, 1, HONEY_POINTS * 0.6)
    expect(world.run.honey).toBe(2)
    expect(honey(world).map(event => event.type === 'honey' && event.player)).toEqual([0, 1])
  })

  it('counts on the honey score, which a continue keeps: a bee at 45 000 that continues and scores 5 000 earns a pot', () => {
    const player = bee(0)
    const world = worldOf(player)
    addScore(world, 0, HONEY_POINTS - 5000)
    player.score = 0
    addScore(world, 0, 5000)
    expect([player.score, player.honeyScore, world.run.honey]).toEqual([5000, HONEY_POINTS, 1])
  })

  it('never fills the jar past HONEY_JAR_MAX: a pot over it is not added nor counted earned, and the event still says the jar', () => {
    const player = bee(0)
    const world = worldOf(player)
    world.run.honey = HONEY_JAR_MAX - 1
    addScore(world, 0, HONEY_POINTS * 3)
    expect([world.run.honey, world.run.honeyEarned]).toEqual([HONEY_JAR_MAX, 1])
    expect(honey(world)).toMatchObject([{ pots: 3, jar: HONEY_JAR_MAX }])
  })
})

describe('keepsake sets', () => {
  it('setHeld: all three of the set\'s keepsakes, in any order', () => {
    const run = newRun()
    run.keepsakes.push('meadow#2', 'orchard#0', 'meadow#0')
    expect(setHeld(run, 'meadow')).toBe(false)
    run.keepsakes.push('meadow#1')
    expect([setHeld(run, 'meadow'), setHeld(run, 'orchard')]).toEqual([true, false])
  })

  it('payKeepsakeSet at MAX_LIVES gives no extra bee, but still the bonus, and owes the maze by world id', () => {
    const player = bee(0)
    player.lives = MAX_LIVES
    const world = worldOf(player)
    payKeepsakeSet(world, 'pond', 0)
    expect([player.lives, player.score]).toEqual([MAX_LIVES, KEEPSAKE_SET_BONUS])
    expect(world.run.mazeOwed).toBe('pond')
    expect(world.events.filter(event => event.type === 'extra-life')).toEqual([])
    expect(world.events.filter(event => event.type === 'keepsake-set')).toEqual([
      { type: 'keepsake-set', world: 'pond', x: player.body.x + PLAYER_WIDTH / 2, y: player.body.y + PLAYER_HEIGHT / 2 },
    ])
  })
})
