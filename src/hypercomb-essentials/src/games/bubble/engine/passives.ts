// games/bubble/engine/passives.ts
//
// PASSIVE ITEMS. A passive is held by the hive (the run), not by a bee: it
// counts numbered rounds down and ends on schedule, whatever happens to the
// bees. Taking one never adds counts: the one that covers more rounds wins.
// The hushbell, the first passive, makes every nap the longest and re-hushes
// the pests already asleep.

import type { PassiveKind, PassiveState, PlayerSlot, World } from './types.js'
import { emitEvent, roundIsWon, trapHoldNow, trapTimeOf } from './world.js'

/** The rounds a passive still covers after the round in play. */
function coverOf(passive: Readonly<PassiveState>): number {
  return passive.fresh ? passive.roundsLeft : passive.roundsLeft - 1
}

/** Every pest asleep in a bubble with a shorter hold than the hold now takes
 *  it, and its nap lengthens (never shortens) to match. */
function rehush(world: World): void {
  const hold = trapHoldNow(world)
  for (const bubble of world.bubbles) {
    const cargo = bubble.cargo
    if (cargo.type !== 'enemy' || bubble.phase === 'popping' || bubble.trapHold >= hold) continue
    const enemy = world.enemies.find(candidate => candidate.id === cargo.enemyId)
    if (!enemy) continue
    bubble.trapHold = hold
    bubble.escapeAt = Math.max(bubble.escapeAt, trapTimeOf(world, enemy.kind, hold))
  }
}

/** A bee took a passive of `rounds` rounds, grown from item row `row`. It
 *  starts with the next round when taken after its round was won (fresh).
 *  None of the kind held: it is held. Held: the new one replaces it only when
 *  it covers more rounds. 'gain' is emitted every time, at (x, y). */
export function grantPassive(
  world: World, kind: PassiveKind, rounds: number, row: string | null, player: PlayerSlot, x: number, y: number,
): void {
  const run = world.run
  if (!run) return
  const fresh = roundIsWon(world)
  const holdBefore = trapHoldNow(world)
  const taken: PassiveState = { kind, row, rounds, roundsLeft: rounds, fresh }
  const held = run.passives.find(passive => passive.kind === kind)
  let changed = false
  let running: PassiveState = taken
  if (!held) {
    run.passives.push(taken)
    changed = true
  } else if (coverOf(taken) > coverOf(held)) {
    held.row = row
    held.rounds = rounds
    held.roundsLeft = rounds
    held.fresh = fresh
    running = held
    changed = true
  } else {
    running = held
  }
  if (trapHoldNow(world) > holdBefore) rehush(world)
  emitEvent(world, {
    type: 'passive', phase: 'gain', kind, rounds: running.rounds, roundsLeft: running.roundsLeft, changed, player, x, y,
  })
}

/** A numbered round was left: every held passive that is not fresh loses a
 *  round ('count'), and one that reaches 0 is gone ('expire'). A fresh one
 *  only stops being fresh. */
export function countPassives(world: World): void {
  const passives = world.run?.passives
  if (!passives) return
  for (const passive of [...passives]) {
    if (passive.fresh) {
      passive.fresh = false
      continue
    }
    passive.roundsLeft -= 1
    if (passive.roundsLeft > 0) {
      emitEvent(world, { type: 'passive', phase: 'count', kind: passive.kind, roundsLeft: passive.roundsLeft })
    } else {
      passives.splice(passives.indexOf(passive), 1)
      emitEvent(world, { type: 'passive', phase: 'expire', kind: passive.kind })
    }
  }
}

/** In 'playing': once the dealt passive's wait has passed, its growth waits its turn, once. */
export function tendPassives(world: World): void {
  const due = world.passiveDue
  if (!due || due.pushed || world.playTime < due.at) return
  world.growths.push({ kind: 'passive', passive: due.kind, row: due.row, rounds: due.rounds })
  due.pushed = true
}
