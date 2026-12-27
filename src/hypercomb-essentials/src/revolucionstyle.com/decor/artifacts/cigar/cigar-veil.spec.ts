// revolucionstyle.com/decor/artifacts/cigar/cigar-veil.spec.ts
//
// The smoke of a cigar standing alone (D-56): a thread that opens into
// sheets, keeps to its room, and is gone before it reaches the top of it.

import { describe, expect, it } from 'vitest'
import { SMOKE_VEIL, SmokeVeil, type VeilTier, type VeilTold } from './cigar-veil.js'

const burn = (told: Partial<VeilTold> = {}, seconds = 14, way = -1, tier: VeilTier = 'mid'): SmokeVeil => {
  const veil = new SmokeVeil(tier)
  Object.assign(veil.told, told)
  veil.back.x = way
  for (let i = 0; i < seconds * 60; i++) veil.step(1 / 60, i / 60, i % 240 < 40 ? 1 : 0)
  return veil
}
const seen = (veil: SmokeVeil): number => veil.deep.reduce((sum, n) => sum + n, 0)

describe('the veil', () => {
  it('climbs from the ember and back over the cigar, whichever way it lies, never high, never far past the lit end', () => {
    for (const way of [-1, 1]) {
      for (const told of [{}, { much: 1.5, wide: 2.2, rich: 2 }, { wide: 0.35, rich: 0.4 }]) {
        const veil = burn(told, 14, way)
        let high = 0, far = 0, past = 0
        veil.deep.forEach((deep, i) => {
          expect(Number.isFinite(deep) && deep >= 0).toBe(true)
          if (deep <= 0) return
          high = Math.max(high, veil.at[i * 3 + 1]!)
          far = Math.max(far, way * veil.at[i * 3]!)
          past = Math.max(past, -way * veil.at[i * 3]!)
        })
        expect(high).toBeGreaterThan(1.2)
        expect(high).toBeLessThanOrEqual(SMOKE_VEIL.most + 1e-6)
        expect(far).toBeGreaterThan(4)
        expect(past).toBeLessThan(SMOKE_VEIL.past * 1.6)
      }
    }
  })

  it('has no top edge: nothing is left of it where its room ends', () => {
    const veil = burn({ much: 1.5, wide: 1.4, rich: 1.8 })
    let near = 0
    veil.deep.forEach((deep, i) => { if (veil.at[i * 3 + 1]! > SMOKE_VEIL.most * 0.97) near = Math.max(near, deep) })
    expect(near).toBeLessThan(0.02)
  })

  it('is more smoke when full and a pale thread when mild', () => {
    const mild = seen(burn({ rich: 0.62 })), plain = seen(burn()), full = seen(burn({ rich: 1.8 }))
    expect(plain).toBeGreaterThan(mild * 1.05)
    expect(full).toBeGreaterThan(plain * 1.05)
  })

  it('leaves the ember as a thread and opens from there', () => {
    const veil = burn()
    const wide = (row: number): number => {
      const from = row * veil.across * 3, to = (row * veil.across + veil.across - 1) * 3
      return Math.hypot(veil.at[from]! - veil.at[to]!, veil.at[from + 1]! - veil.at[to + 1]!, veil.at[from + 2]! - veil.at[to + 2]!)
    }
    expect(wide(0)).toBeLessThan(0.25)
    expect(wide(Math.floor(veil.alive * 0.7))).toBeGreaterThan(wide(0) * 3)
  })

  it('climbs higher where there is room over it', () => {
    const top = (veil: SmokeVeil): number => { let most = 0; veil.deep.forEach((deep, i) => { if (deep > 0.01) most = Math.max(most, veil.at[i * 3 + 1]!) }); return most }
    expect(top(burn({ tall: 1.4 }))).toBeGreaterThan(top(burn()) * 1.1)
  })

  it('is slowed as it nears its bounds and never pressed flat on one, where it would crease', () => {
    for (const told of [{ wide: 2, rich: 1.8 }, { wide: 2.2, much: 1.5 }] as Partial<VeilTold>[]) {
      let pressed = 0
      for (let seconds = 6; seconds <= 14; seconds += 2) {
        const veil = burn(told, seconds)
        for (let i = 0; i < veil.sheets * veil.rows * veil.across; i++) {
          if (Math.floor(i / veil.across) % veil.rows >= veil.alive) continue
          if (veil.at[i * 3]! >= SMOKE_VEIL.past - 1e-4 || veil.at[i * 3 + 1]! >= SMOKE_VEIL.most - 1e-4) pressed++
        }
      }
      expect(pressed, JSON.stringify(told)).toBe(0)
    }
  })

  it('bends and never turns back on itself in a point, however it lies and however full it is', () => {
    const long = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)
    for (const [x, z] of [[-1, 0], [-0.96, 0.28]] as const) {
      for (const told of [{}, { rich: 1.8, tall: 1.4 }, { wide: 2, tall: 1.4 }] as Partial<VeilTold>[]) {
        const veil = new SmokeVeil('mid'), middle = Math.floor(veil.across / 2)
        Object.assign(veil.told, told)
        Object.assign(veil.back, { x, z })
        let moments = 0, hard = 0
        for (let i = 0; i < 24 * 60; i++) {
          veil.step(1 / 60, i / 60, 0)
          if (i < 360 || i % 20) continue
          moments++
          // The part that is seen as a line, from the front.
          const seen = Array.from({ length: Math.floor(veil.alive * 0.55) }, (_, n) => [veil.at[(n * veil.across + middle) * 3]!, veil.at[(n * veil.across + middle) * 3 + 1]!])
          if (seen.some((at, n) => {
            let b = n, c = n
            while (b > 0 && long(at, seen[b]!) < 0.12) b--
            while (c < seen.length - 1 && long(at, seen[c]!) < 0.12) c++
            if (!b || c === seen.length - 1) return false
            const [from, to] = [seen[b]!, seen[c]!]
            const turned = ((at[0]! - from[0]!) * (to[0]! - at[0]!) + (at[1]! - from[1]!) * (to[1]! - at[1]!)) / (long(at, from) * long(at, to))
            return turned < 0.17
          })) hard++
        }
        expect(hard / moments, `${x} ${JSON.stringify(told)}`).toBeLessThan(0.03)
      }
    }
  })

  it('does not spike where a puff begins: what it lets go hardly outruns the smoke before it', () => {
    // How much higher smoke of one age stands at the height of a puff than it did before it.
    const veil = new SmokeVeil('mid'), middle = Math.floor(veil.across / 2)
    const high = (age: number): number => veil.at[(Math.round(age / veil.every) * veil.across + middle) * 3 + 1]!
    for (let i = 0; i < 600; i++) veil.step(1 / 60, i / 60, 0)
    const quiet = high(0.5)
    let most = 0
    for (let i = 0; i < 90; i++) { veil.step(1 / 60, 10 + i / 60, Math.min(1, i / 15)); most = Math.max(most, high(0.5)) }
    expect(most / quiet).toBeLessThan(1.15)
  })

  it('lets it all go', () => {
    const veil = burn()
    expect(veil.alive).toBeGreaterThan(10)
    veil.clear()
    expect(veil.alive).toBe(0)
    expect(seen(veil)).toBe(0)
  })
})
