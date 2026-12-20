// games/bubble/engine/passives.spec.ts
//
// The hive's passives: held by the run, not a bee; counted down by numbered
// rounds whatever happens to the bees; the one that covers more rounds wins;
// the hushbell holds every nap at its hold and re-hushes the pests asleep,
// never shortening a nap.

import { describe, expect, it } from 'vitest'
import type { RoundDefinition } from '../rounds/round-format.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { blowBubble } from './bubbles.js'
import type { CampaignPlan, PlannedRound, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign } from './campaign-plan.js'
import { HOLD_MOST, HUSHBELL_DELAY, HUSHBELL_HOLD, PASSIVE_TRAP_HOLDS, STEP } from './constants.js'
import { createEnemy, trapEnemy } from './enemies.js'
import { BubbleGame } from './game.js'
import { countPassives, grantPassive, tendPassives } from './passives.js'
import type { PlannedItem, SectionLayout, World } from './types.js'
import { newRun } from './types.js'
import { createWorld, passiveTrapHold, trapHoldNow, trapTimeOf } from './world.js'

/** An arena in play (one pest left, so the round is not won), with a run. */
function liveWorld(extra: Partial<RoundDefinition> = {}): World {
  const { world } = arenaWorld(arenaRound({ 20: '..........a...................' }, extra), 1, 1, 'normal', newRun())
  if (!world.enemies.length) createEnemy(world, 'ant', 200, 400, 1, { entering: false })
  for (const pest of world.enemies) pest.phase = 'active'
  return world
}

describe('the hushbell', () => {
  it('holds every nap at HUSHBELL_HOLD times the round\'s hold, never past HOLD_MOST', () => {
    const world = liveWorld()
    const before = trapHoldNow(world)
    grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(trapHoldNow(world)).toBe(Math.min(HOLD_MOST, before * HUSHBELL_HOLD))
    // A round that already holds at the most is held there, never past it.
    const most = liveWorld({ hold: HOLD_MOST })
    expect(trapHoldNow(most)).toBe(HOLD_MOST)
    grantPassive(most, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(trapHoldNow(most)).toBe(HOLD_MOST)
  })

  it('passiveTrapHold is 1 with none held, HUSHBELL_HOLD with the bell', () => {
    expect(passiveTrapHold(null)).toBe(1)
    const run = newRun()
    expect(passiveTrapHold(run)).toBe(1)
    run.passives.push({ kind: 'hushbell', row: null, rounds: 1, roundsLeft: 1, fresh: false })
    expect(passiveTrapHold(run)).toBe(PASSIVE_TRAP_HOLDS.hushbell)
    expect(PASSIVE_TRAP_HOLDS.hushbell).toBe(HUSHBELL_HOLD)
  })

  it('re-hushes a pest asleep before it, and never shortens a nap already longer', () => {
    const world = liveWorld()
    const bee = world.players[0]
    const pest = world.enemies[0]
    const bubble = blowBubble(world, bee)
    trapEnemy(world, pest, bubble)
    bubble.escapeAt = 999
    bubble.trapHold = 1
    grantPassive(world, 'hushbell', 1, 'bell', 0, 0, 0)
    expect(bubble.trapHold).toBe(trapHoldNow(world))
    expect(bubble.escapeAt).toBe(999)
    expect(trapTimeOf(world, pest.kind)).toBeLessThan(999)
  })
})

describe('the run holds its passives', () => {
  it('a longer bell replaces a shorter one held, and says it changed', () => {
    const world = liveWorld()
    grantPassive(world, 'hushbell', 1, 'dawn', 0, 0, 0)
    grantPassive(world, 'hushbell', 5, 'night', 1, 0, 0)
    expect(world.run?.passives).toEqual([{ kind: 'hushbell', row: 'night', rounds: 5, roundsLeft: 5, fresh: false }])
    expect(world.events.at(-1)).toMatchObject({ type: 'passive', phase: 'gain', changed: true, rounds: 5, player: 1 })
  })

  it('the same cover kept: a bell a round in, met by one as long fresh, is not replaced', () => {
    const world = liveWorld()
    grantPassive(world, 'hushbell', 3, 'dusk', 0, 0, 0)
    countPassives(world)
    expect(world.run?.passives[0].roundsLeft).toBe(2)
    grantPassive(world, 'hushbell', 3, 'dusk-2', 0, 0, 0)
    expect(world.run?.passives[0]).toMatchObject({ row: 'dusk-2', roundsLeft: 3 })
    grantPassive(world, 'hushbell', 3, 'dusk-3', 0, 0, 0)
    expect(world.run?.passives[0].row).toBe('dusk-2')
  })

  it('the first grant: its record, and one gain event at the given point', () => {
    const world = liveWorld()
    world.events.length = 0
    grantPassive(world, 'hushbell', 3, 'bell', 0, 40, 50)
    expect(world.run?.passives).toEqual([{ kind: 'hushbell', row: 'bell', rounds: 3, roundsLeft: 3, fresh: false }])
    expect(world.events).toEqual([
      { type: 'passive', phase: 'gain', kind: 'hushbell', rounds: 3, roundsLeft: 3, changed: true, player: 0, x: 40, y: 50 },
    ])
  })

  it('taken in a won round it is fresh: the next count clears fresh and says nothing, the one after counts', () => {
    const world = liveWorld()
    for (const pest of world.enemies) pest.phase = 'defeated'
    grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(world.run?.passives[0].fresh).toBe(true)
    world.events.length = 0
    countPassives(world)
    expect(world.run?.passives[0]).toMatchObject({ fresh: false, roundsLeft: 3 })
    expect(world.events).toEqual([])
    countPassives(world)
    expect(world.run?.passives[0].roundsLeft).toBe(2)
    expect(world.events).toEqual([{ type: 'passive', phase: 'count', kind: 'hushbell', roundsLeft: 2 }])
  })

  it('a shorter bell met while a longer is held keeps the held one and says changed: false', () => {
    const world = liveWorld()
    grantPassive(world, 'hushbell', 5, 'dusk', 0, 0, 0)
    grantPassive(world, 'hushbell', 1, 'dawn', 0, 0, 0)
    expect(world.run?.passives).toEqual([{ kind: 'hushbell', row: 'dusk', rounds: 5, roundsLeft: 5, fresh: false }])
    expect(world.events.at(-1)).toMatchObject({ type: 'passive', phase: 'gain', changed: false, rounds: 5, roundsLeft: 5 })
  })

  it('counts down 2, 1, then expires and is gone', () => {
    const world = liveWorld()
    grantPassive(world, 'hushbell', 3, 'bell', 0, 0, 0)
    world.events.length = 0
    countPassives(world)
    countPassives(world)
    countPassives(world)
    expect(world.events).toEqual([
      { type: 'passive', phase: 'count', kind: 'hushbell', roundsLeft: 2 },
      { type: 'passive', phase: 'count', kind: 'hushbell', roundsLeft: 1 },
      { type: 'passive', phase: 'expire', kind: 'hushbell' },
    ])
    expect(world.run?.passives).toEqual([])
    expect(trapHoldNow(world)).toBe(world.trapHold)
  })

  it('a world with no run takes no passive and says nothing', () => {
    const { world } = arenaWorld()
    ;(world as { run: unknown }).run = null
    grantPassive(world, 'hushbell', 3, null, 0, 0, 0)
    countPassives(world)
    expect(world.events.filter(event => event.type === 'passive')).toEqual([])
  })
})

const BELL_ROW: PlannedItem = { id: 'bell-row', name: 'Hushbell', does: 'Longer naps', effect: 'hushbell', look: 'hushbell', weight: 0 }

describe('tendPassives', () => {
  it('pushes the dealt bell\'s growth once, on the step playTime first reaches HUSHBELL_DELAY', () => {
    const world = createWorld({
      index: 0, definition: arenaRound(), lap: 1, seed: 1, players: [], run: newRun(), passive: { kind: 'hushbell', item: BELL_ROW, rounds: 3 },
    })
    expect(world.passiveDue).toEqual({ kind: 'hushbell', row: BELL_ROW.id, rounds: 3, at: HUSHBELL_DELAY, pushed: false })
    let pushes = 0
    while (world.playTime < HUSHBELL_DELAY + 1) {
      const before = world.growths.length
      tendPassives(world)
      if (world.growths.length > before) {
        pushes++
        expect(world.playTime).toBeGreaterThanOrEqual(HUSHBELL_DELAY)
        expect(world.playTime - STEP).toBeLessThan(HUSHBELL_DELAY)
      }
      world.playTime += STEP
    }
    expect(pushes).toBe(1)
    expect(world.growths).toEqual([{ kind: 'passive', passive: 'hushbell', row: BELL_ROW.id, rounds: 3 }])
  })
})

describe('the game and the dealt bell', () => {
  const layout: SectionLayout = {
    id: 'standard', name: 'Standard', slots: 20, fixed: [], tall: [10],
    easy: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], hard: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
  }
  const planned = (id: string): PlannedRound => ({ sig: id, definition: arenaRound({ 12: '..........a...................' }, { id }) })
  const world = (index: number): PlannedWorld => ({
    id: `w${index}`, name: `World ${index}`, look: 'meadow', layout, fixed: {},
    easy: [planned(`e${index}a`), planned(`e${index}b`)], hard: [planned(`h${index}a`), planned(`h${index}b`)],
    bonus: [], gem: null, boss: null, maze: null, keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [],
  })
  const plan: CampaignPlan = { worlds: [world(0), world(1)], roaming: [], items: [BELL_ROW] }

  it('the round the plan deals the bell in carries it due; the round before does not', () => {
    const laid = layOutCampaign(plan, 11, 1)
    const dealt = laid.findIndex(round => round.passive !== null)
    expect(dealt).toBeGreaterThan(0)
    const at = (index: number) => {
      const game = new BubbleGame({ rounds: CAMPAIGN })
      game.start(1, index, { seed: 11, plan })
      return game
    }
    expect(at(dealt).world.passiveDue).toMatchObject({ kind: 'hushbell', row: BELL_ROW.id, rounds: laid[dealt].passive?.rounds })
    expect(at(dealt - 1).world.passiveDue).toBeNull()
  })

  it('the readout mirrors the run\'s passives', () => {
    const game = new BubbleGame({ rounds: CAMPAIGN })
    game.start(1, 0, { seed: 11, plan })
    expect(game.passives).toEqual([])
    grantPassive(game.world, 'hushbell', 3, 'bell', 0, 0, 0)
    expect(game.passives).toEqual([{ kind: 'hushbell', row: 'bell', rounds: 3, roundsLeft: 3, fresh: false }])
    expect(game.passives).toBe(game.world.run?.passives)
  })
})
