// games/solomon/engine/movement.spec.ts
//
// Headless engine checks: no DOM, pure sim, fixed steps. They pin the MOVEMENT
// invariants the block puzzles depend on (jump reach, step-up) alongside the
// modern-feel features (variable jump height, coyote time, jump buffering,
// momentum, determinism). Each check is a soft expectation, so one run
// reports every failed check.

import { describe, it } from 'vitest'
import { Engine } from './engine.js'
import { SIM_DT, TILE } from './constants.js'
import { fromAscii } from '../rooms/room-format.js'
import { check } from './check.test.js'
import { feet, flatRoom, ledgeRoom, platformRoom, step } from './rooms.test.js'

function testJumpArc(): void {
  const e = flatRoom()
  step(e, 0.2)                       // settle onto the floor
  const startFeet = feet(e)
  e.input.jump = true
  let minFeet = startFeet
  for (let i = 0; i < Math.round(1.2 / SIM_DT); i++) { e.update(SIM_DT); minFeet = Math.min(minFeet, feet(e)) }
  const rise = (startFeet - minFeet) / TILE
  check('full jump apex ≈ 2.25 tiles', rise >= 2.15 && rise <= 2.35, `rise=${rise.toFixed(3)} tiles`)
}

function testJumpCut(): void {
  const e = flatRoom()
  step(e, 0.2)
  const startFeet = feet(e)
  e.input.jump = true
  for (let i = 0; i < 3; i++) e.update(SIM_DT)   // 3-frame tap
  e.input.jump = false
  let minFeet = startFeet
  for (let i = 0; i < Math.round(1.0 / SIM_DT); i++) { e.update(SIM_DT); minFeet = Math.min(minFeet, feet(e)) }
  const tapRise = (startFeet - minFeet) / TILE
  check('tapped jump is short', tapRise >= 0.4 && tapRise <= 1.2, `rise=${tapRise.toFixed(3)} tiles`)
  check('held vs tapped differ > 1 tile', 2.15 - tapRise > 1, `tap=${tapRise.toFixed(3)}`)
}

function testCoyote(): void {
  // Walk off the ledge; jump 0.06s after the ground drops → still takes off.
  const run = (pressDelay: number): { jumped: boolean } => {
    const e = ledgeRoom()
    step(e, 0.2)
    e.input.right = true
    // walk until airborne
    let guard = Math.round(3 / SIM_DT)
    while (e.onGround && guard-- > 0) e.update(SIM_DT)
    check('walked off the ledge', !e.onGround)
    e.input.right = false
    step(e, pressDelay)
    e.input.jump = true
    // a coyote takeoff flips vy negative within a step or two
    let jumped = false
    for (let i = 0; i < 3; i++) { e.update(SIM_DT); if (e.player.vy < -250) jumped = true }
    return { jumped }
  }
  check('coyote jump at 0.06s works', run(0.06).jumped)
  check('no mid-air jump at 0.15s', !run(0.15).jumped)
}

function testJumpBuffer(): void {
  // Dry-run the fall to find the landing step, then press ~0.08s early.
  const fall = (): Engine => {
    const e = ledgeRoom()
    step(e, 0.2)
    e.input.right = true
    let guard = Math.round(3 / SIM_DT)
    while (e.onGround && guard-- > 0) e.update(SIM_DT)
    e.input.right = false
    return e
  }
  let probe = fall()
  let stepsToLand = 0
  while (!probe.onGround && stepsToLand < 600) { probe.update(SIM_DT); stepsToLand++ }
  check('fall lands', probe.onGround)

  const e = fall()
  const early = Math.round(0.08 / SIM_DT)
  for (let i = 0; i < stepsToLand - early; i++) e.update(SIM_DT)
  const flashBefore = e.jumpFlash
  e.input.jump = true
  let launched = -1
  for (let i = 0; i <= early + 2; i++) {
    e.update(SIM_DT)
    if (launched < 0 && e.jumpFlash > flashBefore) launched = i
  }
  check('buffered press fires on landing', launched >= 0 && e.player.vy < 0, `launched@+${launched}`)
}

function testLedgeReach(): void {
  // Pulse-jump rightward: a 2-tall platform is mountable, a 3-tall is not.
  const attempt = (tall: 2 | 3): number => {
    const e = platformRoom(tall)
    step(e, 0.2)
    e.input.right = true
    let minFeet = feet(e)
    // hold through the whole rise (a shorter hold would jump-cut the arc)
    const pulse = Math.round(0.45 / SIM_DT), rest = Math.round(0.25 / SIM_DT)
    for (let cycle = 0; cycle < 10; cycle++) {
      e.input.jump = true
      for (let i = 0; i < pulse; i++) { e.update(SIM_DT); minFeet = Math.min(minFeet, e.onGround ? feet(e) : minFeet) }
      e.input.jump = false
      for (let i = 0; i < rest; i++) { e.update(SIM_DT); minFeet = Math.min(minFeet, e.onGround ? feet(e) : minFeet) }
    }
    return minFeet   // lowest GROUNDED feet height reached
  }
  check('2-tile ledge mountable', attempt(2) <= 4 * TILE + 0.5, `minFeet=${attempt(2)}`)
  check('3-tile ledge NOT mountable', attempt(3) > 3 * TILE + 0.5, `minFeet=${attempt(3)}`)
}

function testMomentum(): void {
  const e = flatRoom()
  step(e, 0.2)
  e.input.right = true
  let toFull = -1
  for (let i = 0; i < Math.round(0.3 / SIM_DT); i++) { e.update(SIM_DT); if (toFull < 0 && e.player.vx >= 104.5) { toFull = (i + 1) * SIM_DT; break } }
  check('reaches full speed ≤ 0.12s', toFull > 0 && toFull <= 0.12, `t=${toFull.toFixed(3)}`)
  step(e, 0.3)
  e.input.right = false
  let toStop = -1
  for (let i = 0; i < Math.round(0.2 / SIM_DT); i++) { e.update(SIM_DT); if (toStop < 0 && Math.abs(e.player.vx) < 0.5) { toStop = (i + 1) * SIM_DT; break } }
  check('stops ≤ 0.09s after release', toStop > 0 && toStop <= 0.09, `t=${toStop.toFixed(3)}`)

  // skid state on reversal
  e.input.right = true
  step(e, 0.3)
  e.input.right = false
  e.input.left = true
  let skidded = false
  for (let i = 0; i < 6; i++) { e.update(SIM_DT); if (e.playerAnim === 'skid') skidded = true }
  check('skid anim on reversal', skidded)
}

function testStepUp(): void {
  // A 1-tile step is climbed by walking alone (the auto step-up).
  const e = new Engine(fromAscii('step', [
    '##############',
    '#D...........#',
    '#............#',
    '#............#',
    '#............#',
    '#P......######',
    '##############',
  ]))
  step(e, 0.2)
  e.input.right = true
  step(e, 3)
  check('auto step-up climbs a 1-tile step', e.onGround && Math.abs(feet(e) - 5 * TILE) < 0.5 && e.player.x > 8.5 * TILE,
    `feet=${feet(e).toFixed(1)} x=${e.player.x.toFixed(1)}`)
}

function testDeterminism(): void {
  const script = (e: Engine): number[] => {
    const trace: number[] = []
    step(e, 0.2)
    e.input.right = true
    step(e, 0.4)
    e.input.jump = true
    step(e, 0.2)
    e.input.jump = false
    step(e, 0.3)
    e.input.right = false
    e.input.left = true
    step(e, 0.5)
    trace.push(e.player.x, e.player.y, e.player.vx, e.player.vy)
    return trace
  }
  const a = script(flatRoom())
  const b = script(flatRoom())
  check('bit-identical determinism', a.every((v, i) => Object.is(v, b[i])), `${a} vs ${b}`)
}

describe('room engine: movement', () => {
  it('jump arc', testJumpArc)
  it('jump cut', testJumpCut)
  it('coyote time', testCoyote)
  it('jump buffer', testJumpBuffer)
  it('ledge reach', testLedgeReach)
  it('momentum', testMomentum)
  it('step up', testStepUp)
  it('determinism', testDeterminism)
})
