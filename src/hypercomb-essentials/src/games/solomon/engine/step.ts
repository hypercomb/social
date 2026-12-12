// games/solomon/engine/step.ts
//
// One fixed step of a room, every system in its order.

import { updateFireballs, updateShots } from './fire.js'
import { updateContact, updateFoes, updateMirrors } from './foes.js'
import { updateBattle, updateSling } from './hush.js'
import { updateCollectibles, updateFairies } from './items.js'
import { updatePlayer } from './player.js'
import type { RoomWorld } from './types.js'
import { drainCandle } from './world.js'
import { updateDangers } from './dangers.js'
import { updateBoss } from './boss.js'

/** The timers that run down with the plain clock, even when the room has stopped. */
function decayTimers(world: RoomWorld, dt: number): void {
  if (world.conjureFlash > 0) world.conjureFlash = Math.max(0, world.conjureFlash - dt)
  if (world.hurtFlash > 0) world.hurtFlash = Math.max(0, world.hurtFlash - dt)
  if (world.smashFlash > 0) world.smashFlash = Math.max(0, world.smashFlash - dt)
  if (world.resonanceT > 0) world.resonanceT = Math.max(0, world.resonanceT - dt)
  if (world.mercy > 0) world.mercy = Math.max(0, world.mercy - dt)
  if (world.hushRest > 0) world.hushRest = Math.max(0, world.hushRest - dt)
  if (world.strikeCd > 0) world.strikeCd = Math.max(0, world.strikeCd - dt)
  if (world.spellCd > 0) world.spellCd = Math.max(0, world.spellCd - dt)
  if (world.wardT > 0) world.wardT = Math.max(0, world.wardT - dt)
}

/** One fixed step. A step that is not a finite length of time, or that runs
 *  backwards, is refused whole: a NaN would poison the candle and every body
 *  it touches. A zero step is a real step that moves no clock (the Hush and
 *  the contact checks still look at the room). */
export function stepRoom(world: RoomWorld, dt: number): void {
  if (!Number.isFinite(dt) || dt < 0) return
  decayTimers(world, dt)
  if (world.state !== 'playing') return

  // The Hush comes first every step. It returns two speed SHARES (1 at full
  // speed), and this is the one place they are multiplied by the real dt.
  // With no Hush both are exactly 1, so every clock below is the plain dt.
  const { world: worldShare, foe: foeShare } = updateBattle(world, dt)
  if (world.stillT > 0) world.stillT = Math.max(0, world.stillT - dt)
  if (world.holdT > 0) world.holdT = Math.max(0, world.holdT - dt)
  const worldDt = (world.stillT > 0 ? 0 : worldShare) * dt
  const foeDt = (world.holdT > 0 ? 0 : foeShare) * dt
  const shotsDt = (world.stillT > 0 ? 0 : foeShare) * dt

  if (drainCandle(world, worldDt)) return

  updateDangers(world, worldDt)          // a Tower room's danger; nothing anywhere else
  updatePlayer(world, dt)                 // the hero never slows: the plain dt, always
  updateFoes(world, worldDt, foeDt)
  updateBoss(world, worldDt)              // a Tower room's boss; nothing anywhere else
  updateMirrors(world, worldDt)
  updateFireballs(world, dt)
  updateSling(world, dt)
  updateShots(world, shotsDt)
  updateFairies(world, worldDt)
  updateCollectibles(world, dt)
  updateContact(world)
}
