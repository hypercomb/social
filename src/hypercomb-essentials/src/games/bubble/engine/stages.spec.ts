// games/bubble/engine/stages.spec.ts
//
// PERK STAGES. A perk taken again while held climbs a stage for the round,
// up to PERK_STAGES; a stage ends with the round, a lost life or the game,
// and the perk stays. Stage I is today's perk, read for read. Stages draw
// nothing from the round's generator. A stage is reached here only through
// pickups (collectItem) or raisePerkStage.

import { describe, expect, it } from 'vitest'
import { arenaRound, arenaWorld, held } from './arena.test.js'
import { blowBubble, floatingBubbleCount, updateBubbles } from './bubbles.js'
import {
  BLOW_COOLDOWN, CLOVER_RANGE_FACTOR, CLOVER_RANGE_OF, FLY_STRIDE_OF, GLIDE_FALL_OF, GLIDE_FALL_SPEED,
  MAX_FLOATING_BUBBLES, MINT_COOLDOWN_FACTOR, MINT_COOLDOWN_OF, MINT_SHOT_PACE_OF, NECTAR_SPEED_FACTOR, NECTAR_SPEED_OF,
  PERK_STAGES, POWER_UP_SCORE, RANGE_STOPS, ROSE_REACH, ROSE_REACH_OF, RUN_SPEED_FACTOR, RUN_SPEED_OF, SHOT_DISTANCE_MAX,
  SHOT_DISTANCE_MIN, SHOT_DISTANCE_STEP, SHOT_REACH_MOST, STEP, THISTLE_FAN_ANGLE, THISTLE_FAN_OF, THISTLE_FAN_REACH_OF, TILE,
  WALK_SPEED,
} from './constants.js'
import { createEnemy, updateEnemies } from './enemies.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { collectItem, raisePerkStage, shotRangeFactor, spawnPowerUp, spawnTreat, updateItems } from './items.js'
import { endRoundPowers, killPlayer, placePlayerAtStart, playerWalkSpeed, updatePlayer } from './player.js'
import type { BubbleState, Difficulty, EnemyState, ItemSource, PlayerState, PowerUpKind, StagedPerk, World } from './types.js'
import { PERK_KINDS, isStagedPerk, plainPerkStages } from './types.js'
import { perkStageOf } from './world.js'

/** Every power-up kind there is. */
const POWER_UPS: readonly PowerUpKind[] = [
  ...PERK_KINDS, 'wax-shield', 'thunder-flower', 'dandelion', 'swarm-call', 'pollen-burst', 'waggle-compass',
]

/** An arena in play at a level: its bee on the floor, one live pest far off so the round is not won. */
function liveWorld(difficulty: Difficulty = 'normal', seed = 1): { world: World; bee: PlayerState; pest: EnemyState } {
  const { world, players } = arenaWorld(arenaRound(), 1, seed, difficulty)
  const pest = createEnemy(world, 'ant', 28 * TILE, (world.terrain.height / TILE - 1) * TILE, -1, { entering: false })
  world.playTime = 1
  return { world, bee: players[0], pest }
}

/** The bee takes `kind` from a power-up grown beside it, `times` times. */
function take(world: World, bee: PlayerState, kind: PowerUpKind, times = 1, source: ItemSource = 'power-up'): void {
  for (let i = 0; i < times; i++) {
    const item = spawnPowerUp(world, { kind, near: bee, source })
    if (!item) throw new Error('the arena had nowhere to grow a power-up')
    collectItem(world, bee, item)
  }
}

/** Fill the screen to `count` floating empty bubbles, spread apart, oldest first. */
function fillBubbles(world: World, bee: PlayerState, count: number): BubbleState[] {
  const bubbles: BubbleState[] = []
  for (let i = 0; i < count; i++) {
    const bubble = blowBubble(world, bee, false)
    bubble.phase = 'float'
    bubble.vx = 0
    bubble.vy = 0
    bubble.x = (2 + (i % 14) * 2) * TILE
    bubble.y = (2 + Math.floor(i / 14) * 3) * TILE
    bubble.age = count - i
    bubbles.push(bubble)
  }
  world.events.length = 0
  return bubbles
}

/** Lift the bee into open air, falling no way yet. */
function inTheAir(bee: PlayerState): void {
  bee.body.y = 10 * TILE
  bee.grounded = false
  bee.vy = 0
}

describe('the staged perks', () => {
  it('every perk is a staged perk, and plainPerkStages holds nine at stage 1, a fresh object each call', () => {
    const stages = plainPerkStages()
    expect(Object.keys(stages).sort()).toEqual([...PERK_KINDS].sort())
    expect(Object.keys(stages)).toHaveLength(9)
    for (const perk of PERK_KINDS) expect(stages[perk]).toBe(1)
    expect(plainPerkStages()).not.toBe(stages)
    stages.clover = 3
    expect(plainPerkStages().clover).toBe(1)
    for (const kind of POWER_UPS) expect(isStagedPerk(kind), kind).toBe((PERK_KINDS as readonly string[]).includes(kind))
  })
})

describe('the rule: a repeat climbs a stage', () => {
  it('a bee holding clover takes clover: the score, then collect, then perk-stage at its centre; then III; then only collect', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'clover')
    for (const stage of [2, 3]) {
      world.events.length = 0
      const score = bee.score
      take(world, bee, 'clover')
      expect(bee.score).toBe(score + POWER_UP_SCORE)
      const told = world.events.filter(event => event.type === 'collect' || event.type === 'perk-stage')
      expect(told).toEqual([
        expect.objectContaining({ type: 'collect', item: 'clover' }),
        { type: 'perk-stage', player: 0, perk: 'clover', stage, x: boxCenterX(bee.body), y: boxCenterY(bee.body) },
      ])
      expect(bee.perkStages.clover).toBe(stage)
    }
    world.events.length = 0
    take(world, bee, 'clover')
    expect(world.events.filter(event => event.type === 'collect' || event.type === 'perk-stage').map(event => event.type))
      .toEqual(['collect'])
    expect(bee.perkStages.clover).toBe(PERK_STAGES)
  })

  it('a first clover is held at stage 1 with no perk-stage', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'clover')
    expect(bee.powers.clover).toBe(true)
    expect(bee.perkStages.clover).toBe(1)
    expect(world.events.some(event => event.type === 'perk-stage')).toBe(false)
  })

  it('never in a won round: with every pest defeated a repeat is collect only, stage 1', () => {
    const { world, bee, pest } = liveWorld()
    take(world, bee, 'clover')
    pest.phase = 'defeated'
    world.events.length = 0
    take(world, bee, 'clover')
    expect(world.events.filter(event => event.type === 'collect' || event.type === 'perk-stage').map(event => event.type))
      .toEqual(['collect'])
    expect(bee.perkStages.clover).toBe(1)
  })

  it('a repeat while clover is switched off is kept, and read again once it is back on', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'clover')
    bee.settings.switches.clover = false
    take(world, bee, 'clover')
    expect(bee.perkStages.clover).toBe(2)
    expect(perkStageOf(bee, 'clover')).toBe(0)
    bee.settings.switches.clover = true
    expect(perkStageOf(bee, 'clover')).toBe(2)
  })

  it('a repeat from every source stages, and the perk\'s source is untouched', () => {
    for (const source of ['power-up', 'drop', 'lucky', 'skill', 'task'] as const) {
      const { world, bee } = liveWorld()
      take(world, bee, 'clover', 1, source)
      bee.perkSources.clover = { how: 'skill', row: null }
      take(world, bee, 'clover', 1, source)
      expect(bee.perkStages.clover, source).toBe(2)
      expect(bee.perkSources.clover, source).toEqual({ how: 'skill', row: null })
    }
    const { world, bee } = liveWorld()
    take(world, bee, 'clover')
    const shielded = spawnPowerUp(world, { kind: 'clover', near: bee, shielded: true, source: 'drop' })
    if (!shielded) throw new Error('no spot')
    collectItem(world, bee, shielded)
    expect(bee.perkStages.clover).toBe(2)
  })
})

describe('the clover, the mint and the thistle by stage', () => {
  it('shotRangeFactor at clover stages 0 to 3: ×1, ×CLOVER_RANGE_FACTOR exactly, ×2, ×2.5', () => {
    const { world, bee } = liveWorld()
    const reach = bee.settings.shotDistance
    expect(shotRangeFactor(bee)).toBe(reach * 1)
    take(world, bee, 'clover')
    expect(Object.is(shotRangeFactor(bee), reach * CLOVER_RANGE_FACTOR)).toBe(true)
    take(world, bee, 'clover')
    expect(shotRangeFactor(bee)).toBe(reach * 2)
    take(world, bee, 'clover')
    expect(shotRangeFactor(bee)).toBe(reach * 2.5)
  })

  it('after a press the cooldown is BLOW_COOLDOWN × MINT_COOLDOWN_FACTOR exactly at mint I, and the table\'s at II and III', () => {
    for (const stage of [1, 2, 3]) {
      const { world, bee } = liveWorld()
      take(world, bee, 'mint', stage)
      updatePlayer(world, bee, held({ blow: true }), STEP)
      const expected = stage === 1 ? BLOW_COOLDOWN * MINT_COOLDOWN_FACTOR : BLOW_COOLDOWN * MINT_COOLDOWN_OF[stage]
      expect(Object.is(bee.blowCooldown, expected), `mint ${stage}`).toBe(true)
    }
  })

  /** The bubbles a bee blows holding blow for `steps` steps from a fresh press. */
  function heldBlows(stage: number, steps = 120): { blows: number; expected: number } {
    const { world, bee } = liveWorld()
    take(world, bee, 'mint', stage)
    let blows = 0
    for (let step = 0; step < steps; step++) {
      world.events.length = 0
      updatePlayer(world, bee, held({ blow: true }), STEP)
      blows += world.events.filter(event => event.type === 'blow').length
    }
    // The same clock the bee runs: a press blows at once, then a repeat each time the cooldown runs out (from II).
    let cooldown = 0
    let expected = 0
    for (let step = 0; step < steps; step++) {
      cooldown = Math.max(0, cooldown - STEP)
      if ((step === 0 || stage >= 2) && cooldown <= 0) {
        expected++
        cooldown = BLOW_COOLDOWN * MINT_COOLDOWN_OF[stage]
      }
    }
    return { blows, expected }
  }

  it('blow held for 120 steps: one bubble at mint I; one each time the cooldown runs out at II and III', () => {
    expect(heldBlows(1)).toEqual({ blows: 1, expected: 1 })
    for (const stage of [2, 3]) {
      const { blows, expected } = heldBlows(stage)
      expect(blows, `mint ${stage}`).toBe(expected)
      expect(blows).toBeGreaterThan(1)
    }
  })

  it('with the screen full, a held repeat blows nothing and bursts nothing', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'mint', 2)
    fillBubbles(world, bee, MAX_FLOATING_BUBBLES)
    bee.heldBlow = true
    for (let step = 0; step < 120; step++) updatePlayer(world, bee, held({ blow: true }), STEP)
    expect(world.events.filter(event => event.type === 'blow' || event.type === 'pop')).toEqual([])
    expect(floatingBubbleCount(world)).toBe(MAX_FLOATING_BUBBLES)
  })

  /** The bubbles one blow makes at a thistle stage, on the ground or in the air. */
  function fanOf(stage: number, air: boolean): { level: BubbleState; all: BubbleState[] } {
    const { world, bee } = liveWorld()
    take(world, bee, 'thistle', stage)
    if (air) inTheAir(bee)
    const level = blowBubble(world, bee)
    return { level, all: world.bubbles.filter(bubble => bubble.owner === bee.slot) }
  }

  it('thistle I is today\'s pair: THISTLE_FAN_ANGLE and twice it on the ground, up and down in the air', () => {
    expect(THISTLE_FAN_OF[1]).toBe(2)
    const ground = fanOf(1, false).all.map(bubble => bubble.shotAngle)
    expect(ground).toHaveLength(3)
    expect(Object.is(ground[1], THISTLE_FAN_ANGLE)).toBe(true)
    expect(Object.is(ground[2], 2 * THISTLE_FAN_ANGLE)).toBe(true)
    const air = fanOf(1, true).all.map(bubble => bubble.shotAngle)
    expect(Object.is(air[1], THISTLE_FAN_ANGLE)).toBe(true)
    expect(Object.is(air[2], -THISTLE_FAN_ANGLE)).toBe(true)
    for (const bubble of fanOf(1, false).all) expect(bubble.shotTime).toBe(fanOf(1, false).level.shotTime)
  })

  it('thistle II blows 4 and III 5, ground and air, the fan at THISTLE_FAN_REACH_OF of the level shot', () => {
    for (const [stage, count] of [[2, 4], [3, 5]] as const) {
      for (const air of [false, true]) {
        const { level, all } = fanOf(stage, air)
        expect(all, `stage ${stage} ${air ? 'air' : 'ground'}`).toHaveLength(count)
        for (const bubble of all.filter(bubble => bubble !== level)) {
          expect(bubble.shotTime).toBe(level.shotTime * THISTLE_FAN_REACH_OF[stage])
        }
      }
    }
  })

  it('the free-room rule: one short of full, a stage III blow bursts just what a stage I blow does', () => {
    const run = (stage: number) => {
      const { world, bee } = liveWorld()
      take(world, bee, 'thistle', stage)
      const old = fillBubbles(world, bee, MAX_FLOATING_BUBBLES - 1)
      blowBubble(world, bee)
      return { burst: old.flatMap((bubble, index) => (bubble.phase === 'popping' ? [index] : [])), floating: floatingBubbleCount(world) }
    }
    const first = run(1)
    expect(first.burst.length).toBe(THISTLE_FAN_OF[1])
    expect(run(3)).toEqual(first)
    expect(run(2)).toEqual(first)
  })

  it('a held repeat blows the level bubble only', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'thistle', 3)
    take(world, bee, 'mint', 2)
    const counts: number[] = []
    for (let step = 0; step < 60; step++) {
      const before = world.bubbles.length
      updatePlayer(world, bee, held({ blow: true }), STEP)
      if (world.bubbles.length > before) counts.push(world.bubbles.length - before)
    }
    expect(counts[0]).toBe(1 + THISTLE_FAN_OF[3])
    expect(counts.length).toBeGreaterThan(2)
    expect(counts.slice(1).every(count => count === 1)).toBe(true)
  })
})

describe('wings by stage', () => {
  it('each Wings pickup grants a full tank, including in the air and at the top stage', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'wings')
    const first = bee.wingCapacity
    expect(bee.wing).toBe(1)
    inTheAir(bee)
    for (const stage of [2, 3, 3]) {
      bee.wing = 0.3
      take(world, bee, 'wings')
      expect(bee.perkStages.wings).toBe(stage)
      expect(bee.wing).toBe(1)
      expect(bee.wingCapacity).toBeCloseTo(first * 1.25)
    }
  })

  it('wings II and III fly across at FLY_STRIDE_OF', () => {
    for (const stage of [1, 2, 3]) {
      const { world, bee } = liveWorld()
      take(world, bee, 'wings', stage)
      updatePlayer(world, bee, held({ jump: true }), STEP)
      for (let step = 0; step < 40 && !bee.flying; step++) updatePlayer(world, bee, held({ jump: true, right: true }), STEP)
      expect(bee.flying, `wings ${stage}`).toBe(true)
      expect(playerWalkSpeed(bee)).toBe(WALK_SPEED * FLY_STRIDE_OF[stage])
    }
  })

})

describe('every other perk by stage', () => {
  it('a second nectar walks at NECTAR_SPEED_OF[2]; a second shoe runs at RUN_SPEED_OF[2]', () => {
    const nectar = liveWorld()
    take(nectar.world, nectar.bee, 'nectar')
    expect(playerWalkSpeed(nectar.bee)).toBe(WALK_SPEED * NECTAR_SPEED_FACTOR)
    take(nectar.world, nectar.bee, 'nectar')
    expect(playerWalkSpeed(nectar.bee)).toBe(WALK_SPEED * NECTAR_SPEED_OF[2])
    const shoe = liveWorld()
    take(shoe.world, shoe.bee, 'shoe', 2)
    updatePlayer(shoe.world, shoe.bee, held({ right: true, run: true }), STEP)
    expect(shoe.bee.running).toBe(true)
    expect(playerWalkSpeed(shoe.bee)).toBe(WALK_SPEED * RUN_SPEED_OF[2])
    expect(RUN_SPEED_OF[2]).toBeGreaterThan(RUN_SPEED_FACTOR)
  })

  it('umbrella II glides down at GLIDE_FALL_OF[2]', () => {
    for (const stage of [1, 2]) {
      const { world, bee } = liveWorld()
      take(world, bee, 'umbrella', stage)
      inTheAir(bee)
      bee.body.y = 2 * TILE
      bee.vy = 1
      bee.heldJump = true
      for (let step = 0; step < 60; step++) updatePlayer(world, bee, held({ jump: true }), STEP)
      expect(bee.gliding, `umbrella ${stage}`).toBe(true)
      expect(bee.vy).toBe(stage === 1 ? GLIDE_FALL_SPEED : GLIDE_FALL_OF[2])
    }
  })

  it('rose II pulls a treat 7 tiles away; rose I does not', () => {
    for (const [stage, pulls] of [[1, false], [2, true]] as const) {
      const { world, bee } = liveWorld()
      take(world, bee, 'rose', stage)
      world.items = []
      const away = 7 * TILE
      expect(away).toBeGreaterThan(ROSE_REACH)
      expect(away).toBeLessThan(ROSE_REACH_OF[2])
      const treat = spawnTreat(world, 'berry', boxCenterX(bee.body) + away, bee.body.y + bee.body.h)
      const x = boxCenterX(treat.body)
      updateItems(world, STEP)
      expect(boxCenterX(treat.body) < x, `rose ${stage}`).toBe(pulls)
    }
  })

  it('mint II\'s bubble leaves MINT_SHOT_PACE_OF[2] faster and stops within one step\'s travel of mint I\'s', () => {
    const shot = (stage: number) => {
      const { world, bee } = liveWorld()
      take(world, bee, 'mint', stage)
      const bubble = blowBubble(world, bee)
      const speed = Math.abs(bubble.vx)
      const startX = bubble.x
      for (let step = 0; step < 200 && bubble.phase === 'shot'; step++) updateBubbles(world, STEP)
      return { speed, travel: Math.abs(bubble.x - startX), shotSpeed: bubble.shotSpeed }
    }
    const one = shot(1)
    const two = shot(2)
    expect(two.speed).toBeCloseTo(one.speed * MINT_SHOT_PACE_OF[2])
    expect(Math.abs(two.travel - one.travel)).toBeLessThanOrEqual(two.shotSpeed * STEP)
  })

  it('a second reed while held raises it and sets the stop to Long', () => {
    const { world, bee } = liveWorld()
    take(world, bee, 'reed-pipe')
    bee.rangeStop = 0
    take(world, bee, 'reed-pipe')
    expect(bee.perkStages['reed-pipe']).toBe(2)
    expect(bee.rangeStop).toBe(RANGE_STOPS - 1)
  })

  it('a shot never reaches past SHOT_REACH_MOST, whatever the slider, the stop and the stages', () => {
    let most = 0
    for (let distance = SHOT_DISTANCE_MIN; distance <= SHOT_DISTANCE_MAX + 1e-9; distance += SHOT_DISTANCE_STEP) {
      for (let clover = 0; clover <= PERK_STAGES; clover++) {
        for (let reed = 0; reed <= PERK_STAGES; reed++) {
          const { world, bee } = liveWorld()
          bee.settings.shotDistance = distance
          if (clover) take(world, bee, 'clover', clover)
          if (reed) take(world, bee, 'reed-pipe', reed)
          const factor = shotRangeFactor(bee)
          expect(factor).toBeLessThanOrEqual(SHOT_REACH_MOST)
          most = Math.max(most, factor)
        }
      }
    }
    expect(most).toBe(SHOT_REACH_MOST)
  })

  it('at stage I every read is today\'s', () => {
    expect(Object.is(CLOVER_RANGE_OF[1], CLOVER_RANGE_FACTOR)).toBe(true)
    expect(Object.is(MINT_COOLDOWN_OF[1], MINT_COOLDOWN_FACTOR)).toBe(true)
    expect(Object.is(NECTAR_SPEED_OF[1], NECTAR_SPEED_FACTOR)).toBe(true)
    expect(Object.is(RUN_SPEED_OF[1], RUN_SPEED_FACTOR)).toBe(true)
    expect(Object.is(GLIDE_FALL_OF[1], GLIDE_FALL_SPEED)).toBe(true)
    expect(Object.is(ROSE_REACH_OF[1], ROSE_REACH)).toBe(true)
    expect(FLY_STRIDE_OF[1]).toBe(1)
    expect(MINT_SHOT_PACE_OF[1]).toBe(1)
    expect(THISTLE_FAN_REACH_OF[1]).toBe(1)
    const { world, bee } = liveWorld()
    for (const perk of PERK_KINDS) take(world, bee, perk)
    expect(Object.values(bee.perkStages).every(stage => stage === 1)).toBe(true)
    expect(playerWalkSpeed(bee)).toBe(WALK_SPEED * NECTAR_SPEED_FACTOR)
    bee.rangeStop = 0
    expect(Object.is(shotRangeFactor(bee), bee.settings.shotDistance * CLOVER_RANGE_FACTOR)).toBe(true)
  })
})

describe('a stage lasts the round', () => {
  /** A bee at clover III with a compass. */
  function staged(difficulty: Difficulty = 'normal'): { world: World; bee: PlayerState } {
    const { world, bee } = liveWorld(difficulty)
    take(world, bee, 'clover', 3)
    take(world, bee, 'mint', 2)
    bee.compass = 'compass'
    return { world, bee }
  }

  it('endRoundPowers and placePlayerAtStart give plain stages and no compass, and keep every perk', () => {
    const a = staged()
    endRoundPowers(a.bee)
    expect(a.bee.perkStages).toEqual(plainPerkStages())
    expect(a.bee.compass).toBeNull()
    expect([a.bee.powers.clover, a.bee.powers.mint]).toEqual([true, true])
    const b = staged()
    placePlayerAtStart(b.world, b.bee)
    expect(b.bee.perkStages).toEqual(plainPerkStages())
    expect(b.bee.compass).toBeNull()
    expect([b.bee.powers.clover, b.bee.powers.mint]).toEqual([true, true])
  })

  it('a lost life at Normal and at Easy leaves plain stages and no compass', () => {
    for (const difficulty of ['normal', 'easy'] as const) {
      const { world, bee } = staged(difficulty)
      killPlayer(world, bee)
      expect(bee.phase, difficulty).toBe('dying')
      expect(bee.perkStages, difficulty).toEqual(plainPerkStages())
      expect(bee.compass, difficulty).toBeNull()
    }
  })

  it.todo('a lost life at Easy keeps clover, at stage I (lane B: killPlayer reads keepsPerks, §1.73, §1.123)')

  it('stages draw nothing: twin worlds, one bee at clover, mint, thistle and wings III, step 600 times to the same draw', () => {
    const run = (raised: boolean): number => {
      const { world, bee } = liveWorld('normal', 5)
      createEnemy(world, 'hornet', 12 * TILE, 12 * TILE, 1, { entering: false })
      createEnemy(world, 'hopper', 20 * TILE, (world.terrain.height / TILE - 1) * TILE, 1, { entering: false })
      for (const perk of ['clover', 'mint', 'thistle', 'wings'] as const satisfies readonly StagedPerk[]) {
        take(world, bee, perk)
        if (raised) for (let i = 1; i < PERK_STAGES; i++) raisePerkStage(world, bee, perk)
      }
      expect(bee.perkStages.clover).toBe(raised ? PERK_STAGES : 1)
      for (let step = 0; step < 600; step++) {
        world.time += STEP
        world.playTime += STEP
        updatePlayer(world, bee, held({ right: step % 200 < 100, left: step % 200 >= 100 }), STEP)
        updateEnemies(world, STEP)
        updateBubbles(world, STEP)
      }
      return world.random.next()
    }
    expect(run(true)).toBe(run(false))
  })
})
