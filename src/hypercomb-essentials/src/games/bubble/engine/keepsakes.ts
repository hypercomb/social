// games/bubble/engine/keepsakes.ts
//
// A WORLD'S THREE KEEPSAKES. Three numbered rounds of a world may each grow
// one, when the bees do what its trigger asks; a whole set pays once a run
// and owes the world's maze. The keepsake's growth waits its turn on
// world.growths (one reward a step); items.ts grows it.

import { parseRound } from '../rounds/round-format.js'
import type { LaidRound, PlannedWorld } from './campaign-plan.js'
import { KEEPSAKE_TRAPS, KEEPSAKE_TRIGGERS, KEEPSAKE_VALUE_FIRST, KEEPSAKE_VALUE_STEP } from './constants.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { keepsakeKey } from './scoring.js'
import type { KeepsakeChance, KeepsakeTrigger, RunState, World } from './types.js'
import { playerInSlot } from './world.js'

/** A plan round's keepsake chance, with what its growth and its pickup need:
 *  the set's id (its world row id), its place in the set, and its worth. */
export interface KeepsakeChanceInPlan extends KeepsakeChance {
  readonly set: string
  readonly index: number
  readonly value: number
}

/** Does this chance carry its set (one keepsakeChanceFor made)? */
export function isKeepsakeChanceInPlan(chance: KeepsakeChance | null): chance is KeepsakeChanceInPlan {
  return chance !== null && 'set' in chance && 'index' in chance && 'value' in chance
}

/** A keepsake of the world at this place in the plan: 2,000 in the first,
 *  1,000 more each world after. */
export function keepsakeValue(worldIndex: number): number {
  return KEEPSAKE_VALUE_FIRST + KEEPSAKE_VALUE_STEP * Math.max(0, Math.floor(worldIndex) || 0)
}

/** The chain a chain trigger waits for (2 or 3 pests in one pop chain); null for the traps. */
function chainOf(trigger: KeepsakeTrigger): number | null {
  switch (trigger) {
    case 'chain-2': return 2
    case 'chain-3': return 2 + 1
    case 'traps': return null
    default: {
      const unhandled: never = trigger
      return unhandled
    }
  }
}

/** The keepsake this laid round may grow, and its trigger; null when it has
 *  none: the round is no keepsake slot, the world has no set, the keepsake
 *  is held, the round has fewer pests than its trigger needs, or it is a lap
 *  after the first (a set pays once a run, laps included). */
export function keepsakeChanceFor(laid: LaidRound, world: PlannedWorld, run: RunState, lap = 1): KeepsakeChance | null {
  const index = laid.keepsake
  const set = world.keepsakes
  if (lap > 1 || !set || !(index >= 0) || index >= set.length) return null
  if (run.keepsakes.includes(keepsakeKey(world.id, index))) return null
  const trigger = KEEPSAKE_TRIGGERS[index]
  let pests = 0
  try {
    pests = parseRound(laid.definition).enemies.length
  } catch {
    return null
  }
  if (pests < (chainOf(trigger) ?? 1)) return null
  const chance: KeepsakeChanceInPlan = {
    kind: set[index],
    trigger,
    traps: 0,
    trapsNeeded: Math.min(KEEPSAKE_TRAPS, pests),
    grown: false,
    set: world.id,
    index,
    value: keepsakeValue(laid.world),
  }
  return chance
}

/** Each step in play: when the round's trigger is met, its keepsake's growth
 *  waits its turn, near the bee that met it (the event's point when no bee
 *  did). It grows once, and never on a lap after the first. */
export function watchKeepsake(world: World): void {
  const chance = world.keepsake
  if (!chance || chance.grown || world.lap > 1) return
  for (const event of world.events) {
    let met = false
    let slot = -1
    let x = 0
    let y = 0
    if (event.type === 'defeat') {
      met = event.chain === chainOf(chance.trigger)
      slot = event.player
      x = event.x
      y = event.y
    } else if (event.type === 'trap' && chance.trigger === 'traps') {
      chance.traps += 1
      met = chance.traps >= chance.trapsNeeded
      slot = event.player
      x = event.x
      y = event.y
    }
    if (!met) continue
    const bee = playerInSlot(world, slot)
    if (bee) {
      x = boxCenterX(bee.body)
      y = boxCenterY(bee.body)
    }
    chance.grown = true
    world.growths.push({ kind: 'keepsake', keepsake: chance.kind, x, y })
    return
  }
}
