// games/bubble/art/keepsake-sprites.spec.ts

import { describe, expect, it } from 'vitest'
import type { KeepsakeKind } from '../engine/types.js'
import { drawKeepsake, keepsakeName } from './keepsake-sprites.js'
import { recordingCanvas } from './scene-kit.test.js'
import type { RecordingContext } from './scene-kit.test.js'

/** Every keepsake there is: a kind left out does not compile. */
const EVERY_KEEPSAKE: Readonly<Record<KeepsakeKind, true>> = {
  'buttercup-locket': true, 'grass-whistle': true, 'ladybird-button': true,
  'cherry-pip-bead': true, 'blossom-brooch': true, 'acorn-thimble': true,
  'wax-seal': true, 'pollen-basket': true, 'hive-bell': true,
  'reed-flute': true, 'pebble-frog': true, 'snail-shell': true,
  'seed-packet': true, 'brass-trowel': true, 'glass-marble': true,
  'firefly-lantern': true, 'owl-feather': true, 'star-anise': true,
  'weather-vane': true, 'kite-ribbon': true, 'storm-glass': true,
  'royal-signet': true, 'jelly-spoon': true, 'gilded-quill': true,
}
const KINDS = Object.keys(EVERY_KEEPSAKE) as KeepsakeKind[]
const PAINTS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText'])

function drawn(kind: KeepsakeKind, size = 16, time = 1.2): RecordingContext {
  const { recording } = recordingCanvas()
  drawKeepsake(recording.ctx, kind, 40, 50, size, time)
  return recording
}

function paints(recording: RecordingContext): number {
  return recording.calls.filter(call => PAINTS.has(call.name)).length
}

describe('drawKeepsake', () => {
  it('draws every keepsake at every size and moment, without a glitch', () => {
    for (const kind of KINDS) {
      for (const size of [10, 16, 24]) {
        for (const time of [0, 1.7, -3, Number.NaN]) {
          const recording = drawn(kind, size, time)
          expect(recording.depth, kind).toBe(0)
          expect(recording.underflow, kind).toBe(false)
          expect(recording.invalidColors, kind).toEqual([])
          expect(recording.effectsAsked, kind).toEqual([])
          expect(paints(recording), kind).toBeGreaterThan(3)
          for (const call of recording.calls) {
            for (const arg of call.args) if (typeof arg === 'number') expect(Number.isFinite(arg), `${kind} ${call.name}`).toBe(true)
          }
        }
      }
    }
  })

  it('gives every keepsake its own picture', () => {
    const looks = KINDS.map(kind => JSON.stringify(drawn(kind).calls))
    expect(new Set(looks).size).toBe(KINDS.length)
  })

  it('sits every keepsake on a glint ring, so it never reads as a treat', () => {
    for (const kind of KINDS) {
      const first = drawn(kind).calls.find(call => call.name === 'arc')
      expect(first?.args[2], kind).toBe(8.4)
    }
  })

  it('stays cheap', () => {
    for (const kind of KINDS) {
      const recording = drawn(kind)
      expect(paints(recording), kind).toBeLessThan(50)
      expect(recording.calls.length, kind).toBeLessThan(400)
    }
  })

  it('draws nothing at no size or at no place', () => {
    for (const [size, x] of [[0, 40], [-4, 40], [Number.NaN, 40], [16, Number.NaN]]) {
      const { recording } = recordingCanvas()
      drawKeepsake(recording.ctx, 'wax-seal', x, 50, size, 1)
      expect(recording.calls).toEqual([])
    }
  })
})

describe('keepsakeName', () => {
  it('names a keepsake with spaces for dashes and a capital first letter', () => {
    expect(keepsakeName('buttercup-locket')).toBe('Buttercup locket')
    expect(keepsakeName('cherry-pip-bead')).toBe('Cherry pip bead')
    expect(keepsakeName('wax-seal')).toBe('Wax seal')
  })
})
