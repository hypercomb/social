import { describe, expect, it } from 'vitest'
import { PLAYER_LOOK, drawWalker, lookFor, wrenWalkerLook, type WalkerFacing, type WalkerLook } from './island-sprites.js'
import { SpriteRecorder } from './sprite-recorder.test.js'

const FACINGS: readonly WalkerFacing[] = ['down', 'up', 'left', 'right']
/** Wren's lantern flame, her boots and her trousers on the island. */
const FLAME = '#ffe08a', WREN_BOOT = '#3b2a20', TROUSERS = '#5a4636'

function walk(look: WalkerLook, facing: WalkerFacing, step: number, width = 16, height = 24): SpriteRecorder {
  const rec = new SpriteRecorder(width, height)
  drawWalker(rec.ctx, look, facing, step)
  return rec
}

describe('Wren walking the island', () => {
  it('is Wren: her rust coat, slate scarf and brass, and no hat', () => {
    expect(PLAYER_LOOK.robe).toBe('#c4572e')
    expect(PLAYER_LOOK.trim).toBe('#e8b27a')
    expect(PLAYER_LOOK.scarf).toBe('#4e6b7a')
    expect(PLAYER_LOOK.brass).toBe('#d9a441')
    expect('hat' in PLAYER_LOOK).toBe(false)
  })

  it('carries her lantern-wand and wears her scarf, boots and trousers in every facing and every step', () => {
    for (const facing of FACINGS) for (const step of [0, 1, 2, 3]) {
      const rec = walk(PLAYER_LOOK, facing, step)
      const what = `${facing} ${step}`
      expect(rec.inColour(FLAME).length, what).toBeGreaterThan(0)
      expect(rec.inColour('#4e6b7a').length, what).toBeGreaterThan(0)
      expect(rec.inColour(WREN_BOOT).length, what).toBeGreaterThan(0)
      expect(rec.inColour(TROUSERS).length, what).toBeGreaterThan(0)
      expect(rec.inColour('#c4572e').length, what).toBeGreaterThan(0)
    }
  })

  it('stays on her canvas: everything she draws is inside the sixteen by twenty-four grid', () => {
    for (const look of [PLAYER_LOOK, wrenWalkerLook('kiln-red-scarf'), wrenWalkerLook('brass-buckled-coat'), lookFor('a-villager', '#4a7a5a')]) {
      for (const facing of FACINGS) for (const step of [0, 1, 2, 3]) {
        const rec = walk(look, facing, step, 32, 48)
        const box = rec.bounds()
        expect(box.x0, `${facing} ${step}`).toBeGreaterThanOrEqual(-0.6)
        expect(box.y0, `${facing} ${step}`).toBeGreaterThanOrEqual(-0.6)
        expect(box.x1, `${facing} ${step}`).toBeLessThanOrEqual(32.6)
        expect(box.y1, `${facing} ${step}`).toBeLessThanOrEqual(48.6)
      }
    }
  })

  it('walking left is walking right seen in a mirror', () => {
    const left = walk(PLAYER_LOOK, 'left', 1), right = walk(PLAYER_LOOK, 'right', 1)
    expect(left.calls).toContain('scale(-1,1)')
    expect(right.calls).not.toContain('scale(-1,1)')
    expect(left.paints.map(p => p.style)).toEqual(right.paints.map(p => p.style))
  })

  it('her strides differ from her planted steps', () => {
    for (const facing of FACINGS) {
      expect(walk(PLAYER_LOOK, facing, 1).paints, facing).not.toEqual(walk(PLAYER_LOOK, facing, 0).paints)
      expect(walk(PLAYER_LOOK, facing, 4).paints, facing).toEqual(walk(PLAYER_LOOK, facing, 0).paints)
    }
  })
})

describe('Wren\'s unlocked looks on the island', () => {
  it('the kiln-red scarf and the brass-buckled coat change only what they name; an unknown word is Wren as she starts', () => {
    expect(wrenWalkerLook('kiln-red-scarf')).toEqual({ ...PLAYER_LOOK, scarf: '#b8432c' })
    expect(wrenWalkerLook('brass-buckled-coat').robe).toBe('#5d6b3a')
    expect(wrenWalkerLook('brass-buckled-coat').buckles).toBe(true)
    expect(wrenWalkerLook('brass-buckled-coat').scarf).toBe(PLAYER_LOOK.scarf)
    expect(wrenWalkerLook('no-such-look')).toBe(PLAYER_LOOK)
    expect(wrenWalkerLook('wren')).toBe(PLAYER_LOOK)
  })

  it('draws the scarf and the coat in the look\'s colours, buckles only on the buckled coat', () => {
    expect(walk(wrenWalkerLook('kiln-red-scarf'), 'down', 0).inColour('#b8432c').length).toBeGreaterThan(0)
    expect(walk(wrenWalkerLook('kiln-red-scarf'), 'down', 0).inColour('#4e6b7a')).toHaveLength(0)
    const brass = walk(wrenWalkerLook('brass-buckled-coat'), 'down', 0), plain = walk(PLAYER_LOOK, 'down', 0)
    expect(brass.inColour('#5d6b3a').length).toBeGreaterThan(0)
    expect(brass.inColour('#d9a441').length).toBeGreaterThan(plain.inColour('#d9a441').length)
  })
})

describe('the islanders', () => {
  it('a villager keeps a stable look from their id and wears a long robe, with no scarf and no lantern', () => {
    expect(lookFor('mira', '#4a7a5a')).toEqual(lookFor('mira', '#4a7a5a'))
    expect(lookFor('mira', '#4a7a5a').robe).toBe('#4a7a5a')
    expect(lookFor('mira', '#4a7a5a').scarf).toBeUndefined()
    for (const facing of FACINGS) {
      const rec = walk(lookFor('mira', '#4a7a5a'), facing, 1)
      expect(rec.inColour('#4a7a5a').length, facing).toBeGreaterThan(0)
      expect(rec.inColour(FLAME), facing).toHaveLength(0)
    }
  })
})
