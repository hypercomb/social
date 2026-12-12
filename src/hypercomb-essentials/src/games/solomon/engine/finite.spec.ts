// games/solomon/engine/finite.spec.ts
//
// NO STEP MAKES A NUMBER THAT IS NOT A NUMBER. Twenty seeded input tapes run
// through every pen, and four stress tapes (a cast every step, jump spam,
// ember spam, and strikes and spells in a close fight) run beside them; after
// every step every number in the world must be finite. A step whose length is
// NaN, infinite or negative is refused whole, and leaves the save unchanged.

import { describe, expect, it } from 'vitest'
import { SIM_DT } from './constants.js'
import { Engine } from './engine.js'
import { assertFinite, nonFinite } from './finite.test.js'
import { Random, mixSeed } from './random.js'
import { PENS, randomTape, restartIfStopped, startPen } from './pens.test.js'

const SEEDS = 20
const TICKS = 600

/** Runs a tape of `TICKS` steps, checking the whole world after each one. */
function runTape(engine: Engine, label: string, beforeStep: (engine: Engine, tick: number) => void): void {
  for (let tick = 1; tick <= TICKS; tick++) {
    restartIfStopped(engine)
    beforeStep(engine, tick)
    engine.update(SIM_DT)
    const found = nonFinite(engine.world)
    if (found) expect.fail(`${label} tick ${tick}: ${found}`)
  }
}

describe('every number in the world stays finite', () => {
  it('finds a planted NaN by its path, and passes a fresh world', () => {
    const engine = startPen(PENS[0]!)
    expect(nonFinite(engine.world)).toBeNull()
    engine.enemies[0]!.vy = Number.NaN
    expect(nonFinite(engine.world)).toBe('enemies[0].vy = NaN')
    engine.enemies[0]!.vy = 0
    engine.life = Number.POSITIVE_INFINITY
    expect(nonFinite(engine.world)).toBe('life = Infinity')
  })

  it('through twenty seeded tapes in every pen', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      PENS.forEach((p, index) => {
        const random = new Random(mixSeed(seed, index))
        runTape(startPen(p), `${p.name} seed ${seed}`, randomTape(random))
      })
    }
  }, 300_000)

  it('through a cast every step, jump spam and ember spam in every pen', () => {
    for (const p of PENS) {
      runTape(startPen(p), `${p.name} cast`, engine => { engine.cast() })
      runTape(startPen(p), `${p.name} jump`, (engine, tick) => { engine.input.jump = tick % 2 === 0; engine.input.right = true })
      runTape(startPen(p), `${p.name} ember`, engine => { engine.addAmmo(false); engine.fireball() })
    }
  }, 300_000)

  it('through strikes and spells in a close fight', () => {
    const p = PENS.find(each => each.kit)!
    runTape(startPen(p), 'strike', (engine, tick) => { engine.input.right = tick % 120 < 60; engine.strike() })
    runTape(startPen(p), 'spell', (engine, tick) => { engine.input.right = tick % 120 < 60; engine.castSpell() })
    runTape(startPen(p), 'strike and spell', (engine, tick) => {
      if (tick % 30 === 0) engine.nextWeapon()
      if (tick % 45 === 0) engine.nextSpell()
      engine.strike()
      engine.castSpell()
    })
  }, 300_000)

  it('refuses a step that is NaN, infinite or backwards, leaving the save as it was', () => {
    for (const dt of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -SIM_DT]) {
      for (const p of PENS) {
        const engine = startPen(p)
        engine.input.right = true
        for (let tick = 0; tick < 30; tick++) engine.update(SIM_DT)
        const before = JSON.stringify(engine.exportState())
        engine.update(dt)
        expect(JSON.stringify(engine.exportState()), `${p.name} dt ${dt}`).toBe(before)
        assertFinite(engine.world, `${p.name} dt ${dt}`)
      }
    }
  })

  it('takes a zero step as a step that moves no clock', () => {
    for (const p of PENS) {
      const engine = startPen(p)
      for (let tick = 0; tick < 30; tick++) engine.update(SIM_DT)
      const before = JSON.stringify(engine.exportState())
      engine.update(0)
      expect(JSON.stringify(engine.exportState()), p.name).toBe(before)
    }
  })
})
