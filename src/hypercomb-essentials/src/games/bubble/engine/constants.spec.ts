// games/bubble/engine/constants.spec.ts
//
// EVERY TUNING NUMBER IS IN constants.ts. Inside its code, any other engine
// file writes only the plain numbers of geometry and counting: 0, a half (a
// cell's centre), 1 and 2. A module constant may hold a number other than 0
// only when it is numerical care named below (an EPSILON, a search step, a
// unit); a speed, time, distance, chance, count, size or offset a designer
// would tune belongs in constants.ts.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { BOSS_KINDS, ENEMY_KINDS, FLOOR_ROW, HOLD_RANGE_MAX, JUMP_ROWS, MAX_ROUND_ROWS, ROUND_ROWS } from '../rounds/round-format.js'
import {
  ANGRY_SPEED_FACTOR, BEE_STINGER_SPEED, BEETLE_AIM_TIME, BEETLE_REST_TIME, BOSS_BOXES, BOSS_DEFEAT_SCORE_OF, BOSS_HP_OF,
  BOSS_PRIZE_OF, BOSS_STORM_EVERY, BOSS_TELEGRAPH, BUBBLE_SQUASH_RECOVERY, CLIMB_DOOR_SCORE_PER_BAND, CLIMB_JAR_SCORE,
  CLIMB_KEY_SCORE, CLIMB_LEVER_SCORE, CLOVER_RANGE_FACTOR, CLOVER_RANGE_OF, COMPASS_DELAY, COMPASS_LIFE, COMPASS_TRACE_TIME,
  COMPASS_TURN, COMPASS_TURN_MOST, CROWN_CAKE_LIFE, DECIMAL_BASE, DEFEAT_SCORES, DIFFICULTY, DIFFICULTY_EASE, DRAW_STREAMS,
  ENEMY_SPEED, EXTREME_CONTINUES, EXTREME_FIRST_SPECIAL, EXTREME_POWERED_SCORE_FACTOR, EXTREME_POWERED_TREAT_STEPS,
  EXTREME_TEMPO, EXTREME_VOLLEY_EXTRA, FLY_SPEED, FLY_STRIDE_OF, FROG_TONGUE_AIM, FROG_TONGUE_COOLDOWN, GIANT_HORNET_ESCAPE_TIME,
  GLIDE_FALL_OF, GLIDE_FALL_SPEED, GRAVITY, HARD_CONTINUES, HIGH_JUMP_DELAY, HIGH_JUMP_GRAVITY, HIGH_JUMP_TIME, HOLD_CURVE,
  HOLD_LONG, HOLD_MIDDLE, HOLD_MOST, HOLD_OPENING, HOLD_REACH, HORNET_AIM_TIME, HORNET_ANGRY_COOLDOWN, HORNET_FIRE_COOLDOWN,
  HUSHBELL_DELAY, HUSHBELL_HOLD, HUSHBELL_LIFE, HUSHBELL_ROUND_WEIGHTS, HUSHBELL_ROUNDS, JAPANESE_HORNET_CALL_EVERY,
  JAPANESE_HORNET_CALL_TIME, JAPANESE_HORNET_DIVE_AIM, JAPANESE_HORNET_DIVE_EVERY, JAPANESE_HORNET_FAN, JAPANESE_HORNET_STINGER_SPEED,
  JAPANESE_HORNET_STINGERS, JAPANESE_HORNET_VOLLEY_EVERY, JAPANESE_HORNET_VOLLEY_TIME, JUMP_SPEED, LAP_SPEED_STEP, MANTIS_REST_TIME,
  MANTIS_SLASH_AIM, MAX_LIVES, MINT_COOLDOWN_FACTOR, MINT_COOLDOWN_OF, MINT_SHOT_PACE_OF, MOUTH_HEIGHT, MOUTH_REACH,
  NECTAR_SPEED_FACTOR, NECTAR_SPEED_OF, PASSIVE_GATHER_CLEAR, PASSIVE_TRAP_HOLDS, PERK_STAGES, PLAYER_HEIGHT, PLAYER_WIDTH,
  POWER_UP_CHANCE, POWER_UP_DELAY, POWER_UP_KINDS, POWER_UP_LIFE, POWER_UP_WEIGHTS, PRIZE_LIFE_FACTOR, RANGE_STOP_OF, RANGE_STOPS,
  REED_DELAY, REED_LIFE, REED_LONG_OF, REED_LONG_STEP, ROSE_REACH, ROSE_REACH_OF, RUN_SPEED_FACTOR, RUN_SPEED_OF, SCORE_UNIT,
  SHOT_AT_BEES, SHOT_DISTANCE_MAX, SHOT_REACH_MOST, START_LIVES, STEP, STINGER_SPEED, STINGER_WIDTH, STIR_NAP_FLOOR, STIR_NAP_OF,
  STIR_PACE_OF, STORM_CLOUD_BOLT_AIM, STORM_CLOUD_BOLT_EVERY, THISTLE_FAN_OF, THISTLE_FAN_REACH_OF, TILE, TREAT_LIFE, TREAT_VALUES,
  UNSTICK_REACH, WALK_SPEED, WAX_SHIELD_TREAT_STEPS, WING_CLIMB_ROWS, WING_STAGE_CLIMB_ROWS,
  WING_TIME, WING_TIME_OF, WORLD_HEIGHT, WORLD_WIDTH,
} from './constants.js'
import {
  DEALT_POWER_UPS, DIFFICULTIES, ITEM_EFFECTS, PASSIVE_KINDS, PERK_KINDS, SHOP_EFFECTS, STAGED_PERKS, isDealtPowerUp, isStagedPerk,
  newRun, noPowers, plainPerkStages,
} from './types.js'
import { escapeTimeOf } from './world.js'

const ENGINE = dirname(fileURLToPath(import.meta.url))

/** Numbers of geometry and counting: none, a half, one, a pair. */
const PLAIN = new Set([0, 0.5, 1, 2])

/** Module constants that are numerical care, not tuning, by file. */
const NUMERICAL_CARE: Readonly<Record<string, readonly string[]>> = {
  'boss.ts': ['EPSILON', 'MINION_SEARCH_STEP'],
  'bubbles.ts': ['EPSILON', 'UNSTICK_DIRECTIONS', 'UNSTICK_STEP'],
  'enemies.ts': ['EPSILON', 'FREE_SEARCH', 'MOTH_MAX_RISE', 'SLIP_LIMIT', 'STRIDE_STEP'],
  'projectiles.ts': ['RADIANS_PER_DEGREE'],
  'terrain.ts': ['EPSILON', 'MAX_MOVE'],
}

/** constants.ts holds the numbers; random.ts's are its generator's own. */
const EXEMPT = new Set(['constants.ts', 'random.ts'])

const sourceFiles = (): string[] =>
  readdirSync(ENGINE).filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.test.ts')).sort()

const readEngine = (file: string): string => readFileSync(join(ENGINE, file), 'utf8')

/** The module constant (a top-level const that is not a function) a node sits in, if any. */
function moduleConstantOf(node: ts.Node): ts.VariableDeclaration | null {
  for (let at: ts.Node = node; at.parent; at = at.parent) {
    if (!ts.isVariableDeclaration(at)) continue
    const statement = at.parent.parent
    if (!statement || !ts.isVariableStatement(statement) || !ts.isSourceFile(statement.parent)) return null
    const value = at.initializer
    if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) return null
    return at
  }
  return null
}

function inType(node: ts.Node): boolean {
  for (let at = node.parent; at; at = at.parent) if (ts.isTypeNode(at)) return true
  return false
}

/** Every number in a file's text that breaks the rule, as `file:line: what`. */
function strayNumbers(file: string, text: string, care: readonly string[]): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isNumericLiteral(node) && !inType(node)) {
      const value = Number(node.text)
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      const constant = moduleConstantOf(node)
      if (constant) {
        const name = constant.name.getText(source)
        if (value !== 0 && !care.includes(name)) found.push(`${file}:${line}: ${name} holds ${node.text}`)
      } else if (!PLAIN.has(value)) {
        found.push(`${file}:${line}: ${node.text}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const strayInEngine = (file: string): string[] => strayNumbers(file, readEngine(file), NUMERICAL_CARE[file] ?? [])

describe('the engine keeps its tuning in constants.ts', () => {
  it('no other engine file writes a tuning number', () => {
    const checked = sourceFiles().filter(file => !EXEMPT.has(file))
    expect(checked).toEqual(expect.arrayContaining(['bubbles.ts', 'game.ts', 'items.ts']))
    expect(checked.flatMap(strayInEngine)).toEqual([])
  })

  it('every numerical-care name is still a module constant of its file', () => {
    for (const [file, names] of Object.entries(NUMERICAL_CARE)) {
      for (const name of names) expect(readEngine(file), `${file} ${name}`).toMatch(new RegExp(`^const ${name} = `, 'm'))
    }
  })

  it('moved the bubble numbers without changing them', () => {
    expect([MOUTH_REACH, MOUTH_HEIGHT, BUBBLE_SQUASH_RECOVERY, UNSTICK_REACH]).toEqual([18, 0.45, 4, 48])
  })

  it('finds a number in code and in a module constant, and passes plain numbers, types and numerical care', () => {
    const sample = [
      'const EPSILON = 0.001',
      'const STILL = { vx: 0, vy: 0 }',
      'const REACH = 24',
      'const HALF = 0.5',
      'const ease = (t: number): number => 1 - t * 0.5',
      'type Slot = 0 | 1 | 7',
      'export function f(t: number): number { return t * 2 + 0.12 }',
    ].join('\n')
    expect(strayNumbers('sample.ts', sample, ['EPSILON'])).toEqual([
      'sample.ts:3: REACH holds 24',
      'sample.ts:4: HALF holds 0.5',
      'sample.ts:7: 0.12',
    ])
  })
})

describe('wave 3 numbers', () => {
  it('draws thirteen power-ups in their order, nineteen rounds in twenty, and never a dealt one', () => {
    expect(POWER_UP_CHANCE).toBe(0.95)
    expect(POWER_UP_KINDS).toEqual([
      'nectar', 'clover', 'mint', 'wax-shield', 'thunder-flower', 'dandelion', 'shoe', 'wings', 'umbrella', 'thistle', 'rose',
      'swarm-call', 'pollen-burst',
    ])
    expect(DEALT_POWER_UPS).toEqual(['waggle-compass', 'reed-pipe'])
    for (const kind of DEALT_POWER_UPS) {
      expect(kind in POWER_UP_WEIGHTS, kind).toBe(false)
      expect(isDealtPowerUp(kind)).toBe(true)
    }
    expect(isDealtPowerUp('nectar')).toBe(false)
  })

  it('stages every perk, the reed pipe last of nine', () => {
    expect(PERK_KINDS).toHaveLength(9)
    expect(PERK_KINDS[PERK_KINDS.length - 1]).toBe('reed-pipe')
    expect(STAGED_PERKS).toBe(PERK_KINDS)
    expect(PERK_KINDS.every(kind => isStagedPerk(kind))).toBe(true)
    expect(isStagedPerk('wax-shield')).toBe(false)
    expect(Object.values(plainPerkStages())).toEqual(PERK_KINDS.map(() => 1))
    expect(plainPerkStages()).not.toBe(plainPerkStages())
    expect(Object.keys(noPowers())).toEqual([...PERK_KINDS])
  })

  it('keeps every prize a quarter longer', () => {
    expect([PRIZE_LIFE_FACTOR, POWER_UP_LIFE, TREAT_LIFE, CROWN_CAKE_LIFE]).toEqual([1.25, 15, 12.5, 25])
  })

  it('keeps the shot\'s stops under the ceiling, and the reed\'s Long stage past it', () => {
    expect(RANGE_STOP_OF).toEqual([1, 1.5, 2])
    expect(REED_LONG_OF).toEqual([2, 2, 2.5, 3])
    expect(SHOT_REACH_MOST).toBe(5)
    expect(REED_LONG_OF[3] * CLOVER_RANGE_OF[3]).toBeGreaterThan(SHOT_REACH_MOST)
    expect(WING_STAGE_CLIMB_ROWS).toBe(75)
  })

  it('holds a trapped pest at most the format\'s bound', () => {
    expect(HOLD_MOST).toBe(HOLD_RANGE_MAX)
    expect(HOLD_CURVE.flat().every(hold => hold >= 1 && hold <= HOLD_MOST)).toBe(true)
  })

  it('has a row for every boss in each boss table, and pays in whole score units', () => {
    for (const table of [BOSS_HP_OF, BOSS_BOXES, BOSS_DEFEAT_SCORE_OF, BOSS_PRIZE_OF]) {
      expect(Object.keys(table).sort()).toEqual([...BOSS_KINDS].sort())
    }
    expect(BOSS_HP_OF['japanese-hornet']).toBe(60)
    expect(BOSS_HP_OF['storm-cloud']).toBe(26)
    for (const score of Object.values(BOSS_DEFEAT_SCORE_OF)) expect(score % SCORE_UNIT).toBe(0)
    for (const value of Object.values(TREAT_VALUES)) expect(value % SCORE_UNIT).toBe(0)
  })

  it('says which shots fly at the bees', () => {
    expect(SHOT_AT_BEES).toEqual({ stinger: true, scale: true, web: true, spark: false, 'bee-stinger': false, pollen: false })
  })

  it('leaves Normal the game with no difficulty, and gives each draw its own stream', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'normal', 'hard', 'extreme'])
    expect(DIFFICULTY.normal).toEqual({
      lives: 3, continues: Infinity, keepsPerks: false, pestPace: 1, hurry: 1, escape: 1, bossHealth: 1, bossTempo: 1, mazeClock: 1,
      pestTempo: 1, pestSight: 1, shotPace: 1, bossVolley: 0, specialWait: 1, specialFirst: 1, poweredScore: 1, poweredSteps: 0,
    })
    expect(new Set(Object.values(DRAW_STREAMS)).size).toBe(Object.keys(DRAW_STREAMS).length)
    expect(newRun()).toEqual({ keepsakes: [], mazesEntered: [], mazeOwed: null, honey: 0, honeyEarned: 0, honeySpent: 0, hint: null, passives: [], lastFamily: null })
    expect(newRun(7).honey).toBe(7)
  })
})

// ── the foundation's ratchets (§2.1 step 18) ─────────────────────────────

/** A standing jump's air time: up and back down at JUMP_SPEED (0.78 s). */
const AIR_TIME = 2 * JUMP_SPEED / GRAVITY

/** Steps the engine's float loop takes to empty a full bar that flies for `time` seconds. */
function stepsToDrain(time: number): number {
  let wing = 1
  let steps = 0
  while (wing > 0) { wing = Math.max(0, wing - STEP / time); steps++ }
  return steps
}

describe('the difficulty table (§1.63, §1.82)', () => {
  it('keeps every level\'s lives in range, its boss health at most full, and the lives falling with the level', () => {
    for (const level of DIFFICULTIES) {
      const row = DIFFICULTY[level]
      expect(row.lives, level).toBeGreaterThanOrEqual(1)
      expect(row.lives, level).toBeLessThanOrEqual(MAX_LIVES)
      expect(row.bossHealth, level).toBeLessThanOrEqual(1)
    }
    const lives = DIFFICULTIES.map(level => DIFFICULTY[level].lives)
    for (let at = 1; at < lives.length; at++) expect(lives[at]).toBeLessThanOrEqual(lives[at - 1])
    expect(DIFFICULTY.normal.lives).toBe(START_LIVES)
    expect(DIFFICULTY.extreme.continues).toBeGreaterThanOrEqual(1)
  })

  it('an angry pest on Easy\'s first lap is slower than a walking bee', () => {
    expect(Math.max(...Object.values(ENEMY_SPEED)) * ANGRY_SPEED_FACTOR * DIFFICULTY.easy.pestPace).toBeLessThan(WALK_SPEED)
  })

  it('derives the wing bar from the jump', () => {
    expect(WING_CLIMB_ROWS).toBe(JUMP_ROWS * 3 * 5)
    expect(WING_TIME).toBe(WING_CLIMB_ROWS * TILE / FLY_SPEED)
  })

  it('builds the extreme row from its constants, field by field', () => {
    expect(EXTREME_TEMPO).toBe(1 / (DIFFICULTY_EASE * DIFFICULTY_EASE))
    expect(EXTREME_CONTINUES).toBe(HARD_CONTINUES)
    expect(EXTREME_POWERED_TREAT_STEPS).toBe(WAX_SHIELD_TREAT_STEPS)
    expect(DIFFICULTY.extreme).toEqual({
      lives: Math.max(1, START_LIVES - 1),
      continues: EXTREME_CONTINUES,
      keepsPerks: false,
      pestPace: 1 + 2 * LAP_SPEED_STEP,
      hurry: EXTREME_TEMPO,
      escape: 1 / DIFFICULTY_EASE,
      bossHealth: 1,
      bossTempo: EXTREME_TEMPO,
      mazeClock: 1 / DIFFICULTY_EASE,
      pestTempo: EXTREME_TEMPO,
      pestSight: DIFFICULTY_EASE,
      shotPace: DIFFICULTY_EASE,
      bossVolley: EXTREME_VOLLEY_EXTRA,
      specialWait: EXTREME_TEMPO,
      specialFirst: EXTREME_FIRST_SPECIAL,
      poweredScore: EXTREME_POWERED_SCORE_FACTOR,
      poweredSteps: EXTREME_POWERED_TREAT_STEPS,
    })
  })

  it('leaves Easy, Normal and Hard neutral in every field Extreme adds', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const row = DIFFICULTY[level]
      expect([row.pestTempo, row.pestSight, row.shotPace, row.specialWait, row.specialFirst, row.poweredScore], level)
        .toEqual([1, 1, 1, 1, 1, 1])
      expect([row.bossVolley, row.poweredSteps], level).toEqual([0, 0])
    }
  })

  it('never gives Extreme a longer nap or a longer maze clock than Hard', () => {
    expect(DIFFICULTY.extreme.escape).toBeGreaterThanOrEqual(DIFFICULTY.hard.escape)
    expect(DIFFICULTY.extreme.mazeClock).toBeGreaterThanOrEqual(DIFFICULTY.hard.mazeClock)
  })

  it('a powered defeat never moves the tens digit a lucky score reads', () => {
    for (const level of DIFFICULTIES) {
      for (const step of DEFEAT_SCORES) {
        expect((step * DIFFICULTY[level].poweredScore) % (SCORE_UNIT * DECIMAL_BASE), `${level} ${step}`).toBe(0)
      }
    }
  })

  it('never makes a special wait longer than Normal\'s', () => {
    for (const level of DIFFICULTIES) {
      expect(DIFFICULTY[level].specialWait, level).toBeLessThanOrEqual(1)
      expect(DIFFICULTY[level].specialFirst, level).toBeLessThanOrEqual(1)
    }
  })
})

describe('every attack can be dodged, at every level (§1.93)', () => {
  it('an angry hornet\'s stream can be jumped while walking into it', () => {
    for (const level of DIFFICULTIES) {
      const row = DIFFICULTY[level]
      const shot = STINGER_SPEED * row.shotPace
      const gap = (HORNET_ANGRY_COOLDOWN * row.pestTempo + HORNET_AIM_TIME) * shot / (shot + WALK_SPEED)
      expect(gap, level).toBeGreaterThan(AIR_TIME)
    }
  })

  it('every pest attack cycle outlasts a jump', () => {
    for (const level of DIFFICULTIES) {
      const tempo = DIFFICULTY[level].pestTempo
      expect(HORNET_FIRE_COOLDOWN * tempo + HORNET_AIM_TIME, `${level} hornet`).toBeGreaterThan(AIR_TIME)
      expect(HORNET_ANGRY_COOLDOWN * tempo + HORNET_AIM_TIME, `${level} angry hornet`).toBeGreaterThan(AIR_TIME)
      expect(BEETLE_REST_TIME * tempo + BEETLE_AIM_TIME, `${level} beetle`).toBeGreaterThan(AIR_TIME)
    }
  })

  it('every boss\'s wait outlasts its warning', () => {
    // [the wait before an attack, the warning it gives], each pinned pair.
    const pairs: Readonly<Record<string, readonly [number, number]>> = {
      'wax moth storm': [BOSS_STORM_EVERY, BOSS_TELEGRAPH],
      'storm cloud bolt': [STORM_CLOUD_BOLT_EVERY, STORM_CLOUD_BOLT_AIM],
      'hornet dive': [JAPANESE_HORNET_DIVE_EVERY, JAPANESE_HORNET_DIVE_AIM],
      'hornet volley': [JAPANESE_HORNET_VOLLEY_EVERY, JAPANESE_HORNET_VOLLEY_TIME],
      'hornet call': [JAPANESE_HORNET_CALL_EVERY, JAPANESE_HORNET_CALL_TIME],
      'bullfrog tongue': [FROG_TONGUE_COOLDOWN, FROG_TONGUE_AIM],
      'mantis slash': [MANTIS_REST_TIME, MANTIS_SLASH_AIM],
    }
    for (const level of DIFFICULTIES) {
      for (const [name, [wait, warning]] of Object.entries(pairs)) {
        expect(wait * DIFFICULTY[level].bossTempo, `${level} ${name}`).toBeGreaterThanOrEqual(warning)
      }
    }
  })

  it('the hornet\'s volley can be left at a walk, however near', () => {
    expect(JAPANESE_HORNET_VOLLEY_TIME * WALK_SPEED).toBeGreaterThanOrEqual((PLAYER_WIDTH + STINGER_WIDTH) / 2)
    for (const level of DIFFICULTIES) {
      const spread = Math.tan(JAPANESE_HORNET_FAN * (JAPANESE_HORNET_STINGERS - 1) / 2)
      expect(WALK_SPEED, level).toBeGreaterThanOrEqual(JAPANESE_HORNET_STINGER_SPEED * DIFFICULTY[level].shotPace * spread)
    }
  })
})

describe('trap holds and the hushbell (§1.98, §1.99, §1.105–§1.107)', () => {
  it('holds a pest from 1 to the format\'s bound', () => {
    expect(HOLD_RANGE_MAX).toBe(3)
    expect(HOLD_MOST).toBeGreaterThanOrEqual(1)
    expect(HOLD_MOST).toBeLessThanOrEqual(HOLD_RANGE_MAX)
  })

  it('lays the curve from the longest hold down, and opens later worlds with the long one', () => {
    expect(HOLD_CURVE).toEqual([[HOLD_MOST, HOLD_LONG], [HOLD_LONG, HOLD_MIDDLE], [HOLD_MIDDLE, 1]])
    for (const hold of HOLD_CURVE.flat()) {
      expect(hold).toBeGreaterThanOrEqual(1)
      expect(hold).toBeLessThanOrEqual(HOLD_MOST)
    }
    for (let row = 0; row < HOLD_CURVE.length; row++) {
      expect(HOLD_CURVE[row][1]).toBeLessThanOrEqual(HOLD_CURVE[row][0])
      if (row > 0) {
        expect(HOLD_CURVE[row][0]).toBeLessThanOrEqual(HOLD_CURVE[row - 1][0])
        expect(HOLD_CURVE[row][1]).toBeLessThanOrEqual(HOLD_CURVE[row - 1][1])
      }
    }
    expect(HOLD_OPENING).toBe(HOLD_LONG)
  })

  it('leaves the giant hornet some float in every checked round', () => {
    expect(HOLD_MIDDLE * GIANT_HORNET_ESCAPE_TIME).toBeGreaterThan(HOLD_REACH)
  })

  it('the hushbell holds the longest, and no passive ever shortens a hold', () => {
    expect(HUSHBELL_HOLD).toBe(HOLD_MOST)
    expect(Object.keys(PASSIVE_TRAP_HOLDS).sort()).toEqual([...PASSIVE_KINDS].sort())
    for (const hold of Object.values(PASSIVE_TRAP_HOLDS)) {
      expect(hold).toBeGreaterThanOrEqual(1)
      expect(hold).toBeLessThanOrEqual(HOLD_MOST)
    }
  })

  it('derives the bell\'s rounds, wait and life', () => {
    expect(HUSHBELL_ROUNDS).toEqual([1, 3, 5])
    expect(HUSHBELL_ROUND_WEIGHTS).toEqual([3, 2, 1])
    expect(HUSHBELL_ROUND_WEIGHTS).toHaveLength(HUSHBELL_ROUNDS.length)
    expect(HUSHBELL_DELAY).toBe(POWER_UP_DELAY / 2)
    expect(HUSHBELL_LIFE).toBe(POWER_UP_LIFE * 2)
    expect(PASSIVE_GATHER_CLEAR).toBe(4 * TILE)
  })

  it('keeps the first five streams and gives the bell, the compass and the reed their own', () => {
    expect(DRAW_STREAMS).toMatchObject({ pool: 1, tasks: 2, roaming: 3, bonus: 4, shop: 5, hushbell: 6, compass: 7, reed: 8 })
    const values = Object.values(DRAW_STREAMS)
    expect(new Set(values).size).toBe(values.length)
  })

  it('a hushbell, a compass and a reed are items, never sold', () => {
    for (const effect of ['hushbell', 'waggle-compass', 'reed-pipe'] as const) {
      expect(ITEM_EFFECTS.includes(effect), effect).toBe(true)
      expect(SHOP_EFFECTS.includes(effect), effect).toBe(false)
    }
  })

  it('every level\'s nap is finite at every hold, and Extreme\'s is Hard\'s', () => {
    for (const level of DIFFICULTIES) {
      for (const kind of ENEMY_KINDS) {
        for (const hold of [1, 2, 2.5, 3]) {
          const nap = escapeTimeOf(kind, level) * hold
          expect(Number.isFinite(nap), `${level} ${kind} ${hold}`).toBe(true)
          if (level === 'extreme') expect(nap).toBe(escapeTimeOf(kind, 'hard') * hold)
        }
      }
    }
  })
})

describe('perk stages and the waggle compass (§1.119, §1.129–§1.131, §1.159)', () => {
  /** Every table indexed by a perk's stage. */
  const TABLES: Readonly<Record<string, readonly number[]>> = {
    CLOVER_RANGE_OF, MINT_COOLDOWN_OF, THISTLE_FAN_OF, THISTLE_FAN_REACH_OF, WING_TIME_OF, NECTAR_SPEED_OF,
    RUN_SPEED_OF, FLY_STRIDE_OF, GLIDE_FALL_OF, ROSE_REACH_OF, MINT_SHOT_PACE_OF, REED_LONG_OF,
  }

  it('every table has a plain entry and one for each of the three stages', () => {
    expect(PERK_STAGES).toBe(3)
    for (const [name, table] of Object.entries(TABLES)) expect(table, name).toHaveLength(PERK_STAGES + 1)
  })

  it('stage I is today\'s binding, and index 0 the plain value', () => {
    expect(Object.is(CLOVER_RANGE_OF[1], CLOVER_RANGE_FACTOR)).toBe(true)
    expect(Object.is(MINT_COOLDOWN_OF[1], MINT_COOLDOWN_FACTOR)).toBe(true)
    expect(Object.is(WING_TIME_OF[1], WING_TIME)).toBe(true)
    expect(Object.is(NECTAR_SPEED_OF[1], NECTAR_SPEED_FACTOR)).toBe(true)
    expect(Object.is(RUN_SPEED_OF[1], RUN_SPEED_FACTOR)).toBe(true)
    expect(Object.is(GLIDE_FALL_OF[1], GLIDE_FALL_SPEED)).toBe(true)
    expect(Object.is(ROSE_REACH_OF[1], ROSE_REACH)).toBe(true)
    expect(Object.is(REED_LONG_OF[1], RANGE_STOP_OF[RANGE_STOPS - 1])).toBe(true)
    expect([THISTLE_FAN_OF[1], THISTLE_FAN_REACH_OF[1], FLY_STRIDE_OF[1], MINT_SHOT_PACE_OF[1]]).toEqual([2, 1, 1, 1])
    expect([CLOVER_RANGE_OF[0], MINT_COOLDOWN_OF[0], THISTLE_FAN_OF[0], WING_TIME_OF[0]])
      .toEqual([1, 1, 0, WING_TIME])
  })

  it('each stage helps more: clover farther, mint quicker, more fan, never a shorter flight', () => {
    for (let stage = 2; stage <= PERK_STAGES; stage++) {
      expect(CLOVER_RANGE_OF[stage]).toBeGreaterThan(CLOVER_RANGE_OF[stage - 1])
      expect(MINT_COOLDOWN_OF[stage]).toBeLessThan(MINT_COOLDOWN_OF[stage - 1])
      expect(THISTLE_FAN_OF[stage]).toBeGreaterThan(THISTLE_FAN_OF[stage - 1])
      expect(WING_TIME_OF[stage]).toBeGreaterThanOrEqual(WING_TIME_OF[stage - 1])
      expect(NECTAR_SPEED_OF[stage]).toBeGreaterThan(NECTAR_SPEED_OF[stage - 1])
      expect(RUN_SPEED_OF[stage]).toBeGreaterThan(RUN_SPEED_OF[stage - 1])
      expect(GLIDE_FALL_OF[stage]).toBeLessThan(GLIDE_FALL_OF[stage - 1])
      expect(ROSE_REACH_OF[stage]).toBeGreaterThan(ROSE_REACH_OF[stage - 1])
      expect(MINT_SHOT_PACE_OF[stage]).toBeGreaterThan(MINT_SHOT_PACE_OF[stage - 1])
      expect(THISTLE_FAN_REACH_OF[stage]).toBeLessThan(THISTLE_FAN_REACH_OF[stage - 1])
    }
    expect(THISTLE_FAN_OF).toEqual([0, 2, 3, 4])
  })

  it('grants five times the old flight duration at every Wings stage', () => {
    expect(WING_TIME_OF[1]).toBeCloseTo(5 * 12 * TILE / FLY_SPEED)
    expect(WING_TIME_OF[2]).toBeCloseTo(5 * 15 * TILE / FLY_SPEED)
    expect(WING_TIME_OF[3]).toBe(WING_TIME_OF[2])
    expect(stepsToDrain(WING_TIME_OF[1])).toBeCloseTo(640, -1)
    expect(stepsToDrain(WING_TIME_OF[2])).toBeCloseTo(800, -1)
  })

  it('derives the compass\'s wait, life, turn and trace', () => {
    expect(COMPASS_DELAY).toBe(POWER_UP_DELAY / 2)
    expect(COMPASS_LIFE).toBe(POWER_UP_LIFE * 2)
    expect(COMPASS_TURN).toBe((Math.PI / 4) / (2 * TILE / BEE_STINGER_SPEED))
    expect(COMPASS_TURN_MOST).toBe(Math.PI / 2)
    expect(COMPASS_TRACE_TIME).toBe(2 * (WORLD_WIDTH + WORLD_HEIGHT) / BEE_STINGER_SPEED)
  })
})

describe('the range stops, the reed and the prize lives (§1.148, §1.149, §1.154)', () => {
  it('has three stops, from the plain shot to the slider\'s far end, rising', () => {
    expect(RANGE_STOPS).toBe(3)
    expect(RANGE_STOP_OF).toHaveLength(RANGE_STOPS)
    expect(Object.is(RANGE_STOP_OF[0], 1)).toBe(true)
    expect(RANGE_STOP_OF[1]).toBe((1 + SHOT_DISTANCE_MAX) / 2)
    expect(RANGE_STOP_OF[2]).toBe(SHOT_DISTANCE_MAX)
    for (let stop = 1; stop < RANGE_STOPS; stop++) expect(RANGE_STOP_OF[stop]).toBeGreaterThan(RANGE_STOP_OF[stop - 1])
  })

  it('every prize stays a quarter longer, and the crown cake twice a treat', () => {
    expect(PRIZE_LIFE_FACTOR).toBe(1.25)
    expect(TREAT_LIFE).toBe(10 * PRIZE_LIFE_FACTOR)
    expect(POWER_UP_LIFE).toBe(12 * PRIZE_LIFE_FACTOR)
    expect(CROWN_CAKE_LIFE).toBe(TREAT_LIFE * 2)
  })

  it('derives the reed\'s wait and life', () => {
    expect(REED_DELAY).toBe(POWER_UP_DELAY / 2)
    expect(REED_LIFE).toBe(POWER_UP_LIFE * 2)
  })

  it('the reed is the last perk, dealt and never drawn or sold', () => {
    expect(PERK_KINDS[PERK_KINDS.length - 1]).toBe('reed-pipe')
    expect(POWER_UP_KINDS).not.toContain('reed-pipe')
    expect(POWER_UP_KINDS).not.toContain('waggle-compass')
    expect(DEALT_POWER_UPS).toEqual(['waggle-compass', 'reed-pipe'])
  })
})

describe('many stacks, the stir and the climbs (§1.159, §1.161, §1.164, §1.166)', () => {
  it('no stage moves a bee more than a third of a tile in one step', () => {
    expect(WALK_SPEED * NECTAR_SPEED_OF[3] * RUN_SPEED_OF[3] * FLY_STRIDE_OF[3] * STEP).toBeLessThan(TILE / 3)
  })

  it('the reed\'s top Long with clover III would pass the ceiling, so the ceiling binds', () => {
    expect(SHOT_REACH_MOST).toBe(SHOT_DISTANCE_MAX * CLOVER_RANGE_OF[PERK_STAGES])
    expect(REED_LONG_OF[3] * CLOVER_RANGE_OF[3]).toBeGreaterThan(SHOT_REACH_MOST)
    expect(REED_LONG_OF[0]).toBe(RANGE_STOP_OF[RANGE_STOPS - 1])
    expect(REED_LONG_OF[2]).toBe(REED_LONG_OF[1] + REED_LONG_STEP)
  })

  it('the stir starts calm and only ever stirs more, never below its floor', () => {
    expect(Object.is(STIR_PACE_OF[0], 1)).toBe(true)
    expect(Object.is(STIR_NAP_OF[0], 1)).toBe(true)
    expect(STIR_PACE_OF).toHaveLength(PERK_STAGES + 1)
    expect(STIR_NAP_OF).toHaveLength(PERK_STAGES + 1)
    for (let stage = 1; stage <= PERK_STAGES; stage++) {
      expect(STIR_PACE_OF[stage]).toBeGreaterThan(STIR_PACE_OF[stage - 1])
      expect(STIR_NAP_OF[stage]).toBeLessThan(STIR_NAP_OF[stage - 1])
    }
    expect(STIR_NAP_FLOOR).toBe(GIANT_HORNET_ESCAPE_TIME / DIFFICULTY_EASE)
    expect(STIR_NAP_FLOOR).toBe(3.6)
  })

  it('pays the climbs in whole score units, and lets a round be four screens', () => {
    for (const score of [CLIMB_KEY_SCORE, CLIMB_LEVER_SCORE, CLIMB_JAR_SCORE, CLIMB_DOOR_SCORE_PER_BAND]) {
      expect(score % SCORE_UNIT).toBe(0)
    }
    expect(MAX_ROUND_ROWS).toBe(ROUND_ROWS * 4)
  })
})
