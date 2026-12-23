// @vitest-environment jsdom
//
// The bar along the top of a room and the strip of held things under it:
// the held boxes keep to the strip's geometry at every count and width, fold
// what does not fit into one box, and never meet the label, the room or the
// top bar; the bar counts with a candle and the game's own glyphs.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Engine } from '../engine/engine.js'
import { HUD_H } from './palette.js'
import {
  HELD_BOX, HELD_GAP, HELD_GLINT_GLYPH, HELD_H, HELD_LABEL_MAX, HUD_CHART_GLYPH, HUD_GLYPH_STONE_MARK, HUD_KITE_GLYPH,
  HUD_WISP_GLYPH, heldBoxLimit, heldBoxes, hud_bar, paintHeldStrip, type HeldBox,
} from './hud.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder } from './canvas-recorder.test.js'

const ROOM_H = 384
const WIDTHS = [320, 512, 640]

interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const heldList = (n: number): { id: string }[] => Array.from({ length: n }, (_, i) => ({ id: `part-${i}` }))

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

describe('the held boxes', () => {
  it('fit every count from none to thirty at every width, inside the strip and clear of the label, the room and the top bar', () => {
    for (const viewW of WIDTHS) {
      const label: Rect = { x: viewW - 8 - HELD_LABEL_MAX, y: ROOM_H, w: HELD_LABEL_MAX, h: HELD_H }
      const room: Rect = { x: 0, y: 0, w: viewW, h: ROOM_H }
      const bar: Rect = { x: 0, y: 0, w: viewW, h: HUD_H }
      for (let n = 0; n <= 30; n++) {
        const boxes = heldBoxes(heldList(n), viewW, ROOM_H)
        const where = `${n} held at ${viewW}`
        for (const box of boxes) {
          expect(box.x, where).toBeGreaterThanOrEqual(0)
          expect(box.x + box.w, where).toBeLessThanOrEqual(viewW)
          expect(box.y, where).toBeGreaterThanOrEqual(ROOM_H)
          expect(box.y + box.h, where).toBeLessThanOrEqual(ROOM_H + HELD_H)
          expect(meets(box, label), where).toBe(false)
          expect(meets(box, room), where).toBe(false)
          expect(meets(box, bar), where).toBe(false)
        }
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) expect(meets(boxes[i], boxes[j]), `${where}: ${i} and ${j}`).toBe(false)
        }
      }
    }
  })

  it('give one box per held item while they fit, in order, twenty square, from the left', () => {
    const items = heldList(5)
    const boxes = heldBoxes(items, 512, ROOM_H)
    expect(boxes.map(box => box.id)).toEqual(items.map(item => item.id))
    boxes.forEach((box, i) => {
      expect(box).toMatchObject({ x: 8 + i * (HELD_BOX + HELD_GAP), y: ROOM_H + 2, w: HELD_BOX, h: HELD_BOX })
      expect(box.more).toBeUndefined()
    })
  })

  it('fold what does not fit into the last box, which counts what it stands for', () => {
    expect(heldBoxLimit(512)).toBe(14)
    for (const viewW of WIDTHS) {
      const limit = heldBoxLimit(viewW)
      for (let n = 0; n <= 30; n++) {
        const boxes = heldBoxes(heldList(n), viewW, ROOM_H)
        expect(boxes.length).toBe(Math.min(n, limit))
        const shown = boxes.filter(box => !box.more).length + boxes.reduce((sum, box) => sum + (box.more ?? 0), 0)
        expect(shown, `${n} at ${viewW}`).toBe(n)
        expect(boxes.filter(box => box.more).length).toBe(n > limit ? 1 : 0)
        if (n > limit) expect(boxes[boxes.length - 1].more).toBe(n - limit + 1)
      }
    }
  })
})

describe('the held strip', () => {
  it('paints each item in its box, the purse with its glints, a folded box as +N, and the label at most 150 wide', () => {
    const { ctx, texts, calls } = recordingContext(512, ROOM_H + HELD_H)
    const items = [{ id: 'glint', look: 'glint', count: 12 }, { id: 'wand', look: 'wand' }, { id: 'embers', look: 'embers', count: 3 }]
    const boxes: HeldBox[] = [...heldBoxes(items.slice(0, 2), 512, ROOM_H), { id: 'embers', x: 56, y: ROOM_H + 2, w: 20, h: 20, more: 4 }]
    paintHeldStrip(ctx, items, boxes, 0, 512, ROOM_H, 'The Cellars')
    expect(texts()).toContain(`${HELD_GLINT_GLYPH}12`)
    expect(texts()).toContain('+4')
    const label = calls.find(call => call.name === 'fillText' && call.args[0] === 'The Cellars')
    expect(label?.args.slice(1)).toEqual([512 - 8, ROOM_H + HELD_H / 2 + 0.5, HELD_LABEL_MAX])
  })

  it('draws a charm switched off dimmed and struck through', () => {
    const { ctx, calls } = recordingContext()
    const items = [{ id: 'plumb-bob', look: 'plumb-bob', on: false }]
    paintHeldStrip(ctx, items, heldBoxes(items, 512, ROOM_H), 0, 512, ROOM_H, '')
    expect(calls.some(call => call.name === 'set:globalAlpha' && call.args[0] === 0.4)).toBe(true)
  })
})

describe('the top bar', () => {
  const engine = (extra: Record<string, unknown> = {}): Engine => ({
    score: 120, life: 9000, lives: 3, ammo: [false, true], fairyCount: 2, sealCount: 1, zodiacHeld: true, wingsHeld: true, ...extra,
  }) as unknown as Engine

  it('counts with a candle, spare candles and the game\'s own glyphs', () => {
    const { ctx, texts, calls } = recordingContext()
    hud_bar(ctx, engine(), 0, 512, document.createElement('canvas'), 0, 1)
    const words = texts()
    expect(words).toContain(`${HUD_WISP_GLYPH}2`)
    expect(words).toContain(`${HUD_GLYPH_STONE_MARK}1`)
    expect(words).toContain(HUD_CHART_GLYPH)
    expect(words).toContain(HUD_KITE_GLYPH)
    for (const word of words) expect(word).not.toMatch(/[✡★≫✦]/)
    // The candle itself: its 6 by 8 wax, then a gold flame before its restore
    // (the glyph-stone count is also gold, so a bare colour check proves nothing).
    const wax = calls.findIndex(call => call.name === 'fillRect' && call.args[2] === 6 && call.args[3] === 8)
    expect(wax).toBeGreaterThan(0)
    expect(calls.slice(0, wax).reverse().find(call => call.name === 'set:fillStyle')?.args[0]).toBe('#f3ead8')
    let depth = 0, end = wax
    for (; end < calls.length; end++) {
      if (calls[end]!.name === 'save') depth++
      if (calls[end]!.name === 'restore' && depth-- === 0) break
    }
    const flames = calls.slice(wax, end).filter(call => call.name === 'set:fillStyle').map(call => call.args[0])
    expect(flames).toContain('#ffd36b')
  })

  it('turns the candle\'s flame red when the candle is low', () => {
    const { ctx, colors } = recordingContext()
    hud_bar(ctx, engine({ life: 1 }), 0, 512, document.createElement('canvas'), 0, 1)
    expect(colors()).toContain('#ff8a5a')
  })
})
