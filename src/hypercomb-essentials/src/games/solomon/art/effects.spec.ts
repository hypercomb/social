// @vitest-environment jsdom
//
// A stone laid traces its hexagon and fills; a stone lifted throws six chips;
// the duel's ward, ember and stillness are drawn in the game's own shapes.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Engine } from '../engine/engine.js'
import { fx_ember, fx_hold, fx_lay, fx_lift, fx_ward, proj_fireball } from './effects.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder } from './canvas-recorder.test.js'

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

const cell = { col: 5, row: 6 }
const engine = { player: { x: 100, y: 200, w: 22, h: 28 }, facing: 1 } as unknown as Engine

describe('the laid and lifted stone', () => {
  it('traces the laid stone\'s outline first and fills it as it forms', () => {
    const early = recordingContext()
    fx_lay(early.ctx, cell, 0.8)
    expect(early.count('fill')).toBe(0)
    const late = recordingContext()
    fx_lay(late.ctx, cell, 0.2)
    expect(late.count('fill')).toBe(1)
    expect(late.count('lineTo')).toBeGreaterThanOrEqual(6)
  })

  it('throws six chips of cream stone from a lifted stone', () => {
    const { ctx, count, colors } = recordingContext()
    fx_lift(ctx, cell, 0.6)
    expect(count('translate')).toBe(6)
    expect(colors()).toEqual(expect.arrayContaining(['#e9c98a', '#c99a52']))
  })
})

describe('the duel\'s spells and the embers', () => {
  it('draws the ward as a hexagonal shield, the ember as a ring of six flames, stillness as a frozen candle', () => {
    const ward = recordingContext()
    fx_ward(ward.ctx, engine, 0.7)
    expect(ward.colors()).toContain('#bde3ff')
    expect(ward.count('closePath')).toBe(3)

    const ember = recordingContext()
    fx_ember(ember.ctx, 0.7, cell)
    expect(ember.colors().filter(c => c === '#ff8f4d')).toHaveLength(6)

    const hold = recordingContext()
    fx_hold(hold.ctx, engine, 1)
    expect(hold.colors()).toEqual(expect.arrayContaining(['#d9a441', '#f3ead8', '#bde3ff']))
  })

  it('burns a plain ember orange, not blue', () => {
    const { ctx, colors } = recordingContext()
    proj_fireball(ctx, { x: 50, y: 50, vx: 100, life: 1, super: false } as never, 0, 1)
    expect(colors()).toContain('rgba(255,143,77,0.3)')
  })
})
