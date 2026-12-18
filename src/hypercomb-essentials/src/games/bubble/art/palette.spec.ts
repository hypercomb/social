// games/bubble/art/palette.spec.ts

import { describe, expect, it } from 'vitest'
import { WORLD_IDS } from '../rounds/round-format.js'
import { HUSHBELL_ROUNDS } from '../engine/constants.js'
import {
  BEE_TEXT_COLORS, drawSceneText, HUSHBELL_COLOURS, lookOfWorld, mixColors, PASSIVE_DISC, PASSIVE_LOOKS, POWER_GOLD, SCENE_INK, sceneFont,
  WORLD_LOOKS,
} from './palette.js'
import type { MaterialLook, TrampolineLook, WorldLook } from './palette.js'
import { isReadableColor, recordingCanvas } from './scene-kit.test.js'

function trampolineColorsOf(t: TrampolineLook): string[] {
  return [t.pad, t.padLight, t.padDark, t.mark, t.spring, t.base, t.ink]
}

function colorsOf(look: WorldLook): string[] {
  const material = (m: MaterialLook): string[] => [m.fill, m.light, m.dark, m.ink, m.detail, m.accent, m.accentLight, m.accentDark]
  return [
    ...look.sky, look.far, look.near, look.glow, look.margin, look.hudTop, look.hudBottom, look.hudEdge, look.accent,
    look.ambient, ...material(look.solid), ...material(look.ledge), ...trampolineColorsOf(look.trampoline),
  ]
}

describe('the worlds\' looks', () => {
  it('give every world a look, every colour of it one a browser reads', () => {
    for (const id of WORLD_IDS) {
      const look = WORLD_LOOKS[id]
      expect(look, id).toBeDefined()
      for (const color of colorsOf(look)) expect(isReadableColor(color), `${id}: ${color}`).toBe(true)
    }
  })

  it('give each world its own sky, margin and ground', () => {
    const skies = new Set(WORLD_IDS.map(id => WORLD_LOOKS[id].sky.join()))
    const margins = new Set(WORLD_IDS.map(id => WORLD_LOOKS[id].margin))
    const solids = new Set(WORLD_IDS.map(id => WORLD_LOOKS[id].solid.fill))
    expect(skies.size).toBe(WORLD_IDS.length)
    expect(margins.size).toBe(WORLD_IDS.length)
    expect(solids.size).toBe(WORLD_IDS.length)
  })

  it('give every world a trampoline of its own, apart from its blocks and its ledges', () => {
    for (const id of WORLD_IDS) {
      const { trampoline, solid, ledge } = WORLD_LOOKS[id]
      expect(trampoline, id).toBeDefined()
      for (const color of trampolineColorsOf(trampoline)) expect(isReadableColor(color), `${id}: ${color}`).toBe(true)
      expect(trampoline.pad, id).not.toBe(solid.fill)
      expect(trampoline.pad, id).not.toBe(ledge.fill)
      // A pad and what holds it up read apart, and so do its light and its shade.
      expect(trampoline.pad, id).not.toBe(trampoline.spring)
      expect(trampoline.padLight, id).not.toBe(trampoline.padDark)
    }
    expect(new Set(WORLD_IDS.map(id => WORLD_LOOKS[id].trampoline.pad)).size).toBe(WORLD_IDS.length)
  })

  it('keep the margins plain hex, so the letterbox can blend between worlds', () => {
    for (const id of WORLD_IDS) expect(WORLD_LOOKS[id].margin).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('call the night worlds dark and the day worlds light', () => {
    const dark = WORLD_IDS.filter(id => WORLD_LOOKS[id].dark)
    expect(dark.sort()).toEqual(['honeycomb', 'night-garden', 'royal-chamber', 'storm'])
  })

  it('lend the meadow\'s look to a world this game does not know', () => {
    expect(lookOfWorld('meadow')).toBe(WORLD_LOOKS.meadow)
    expect(lookOfWorld('pond')).toBe(WORLD_LOOKS.pond)
    expect(lookOfWorld('glacier' as never)).toBe(WORLD_LOOKS.meadow)
  })
})

describe('lettering', () => {
  it('uses system fonts only, and keeps each font string it builds', () => {
    const font = sceneFont(14)
    expect(font).toMatch(/^800 14px system-ui/)
    expect(font).not.toMatch(/url\(|@font-face|https?:/)
    expect(sceneFont(14)).toBe(font)
    expect(sceneFont(14, 900)).not.toBe(font)
  })

  it('outlines text in ink under its fill', () => {
    const { recording } = recordingCanvas()
    drawSceneText(recording.ctx, 'Hello', 10, 20, '#ffffff')
    const order = recording.calls.filter(call => call.name === 'strokeText' || call.name === 'fillText').map(call => call.name)
    expect(order).toEqual(['strokeText', 'fillText'])
    expect(recording.named('=strokeStyle')[0].args[0]).toBe(SCENE_INK)
    const { recording: bare } = recordingCanvas()
    drawSceneText(bare.ctx, 'Hello', 10, 20, '#ffffff', SCENE_INK, 0)
    expect(bare.count('strokeText')).toBe(0)
  })

  it('has a readable colour for each bee', () => {
    for (const color of BEE_TEXT_COLORS) expect(isReadableColor(color)).toBe(true)
  })
})

describe('mixColors', () => {
  it('runs from one colour to the other', () => {
    expect(mixColors('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixColors('#000000', '#ffffff', 1)).toBe('#ffffff')
    expect(mixColors('#000000', '#ffffff', 0.5)).toBe('rgb(128, 128, 128)')
    expect(mixColors('#102030', '#305070', 0.25)).toBe('rgb(24, 44, 64)')
  })

  it('stays a colour when the amount is not a number', () => {
    expect(mixColors('#123456', '#654321', Number.NaN)).toBe('#123456')
    expect(isReadableColor(mixColors('#123456', '#654321', 0.3))).toBe(true)
  })
})

/** WCAG relative luminance of a #rrggbb colour. */
function luminanceOf(hex: string): number {
  const channel = (at: number): number => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

const contrastOf = (a: string, b: string): number => {
  const [light, dark] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('the hushbell\'s colours', () => {
  it('PASSIVE_LOOKS.hushbell picks the colour by index: dawn for 1 and 2, dusk for 3 and 4, night for 5', () => {
    expect(HUSHBELL_ROUNDS).toEqual([1, 3, 5])
    const colour = PASSIVE_LOOKS.hushbell.colour
    expect([1, 3, 5].map(rounds => colour(rounds))).toEqual([HUSHBELL_COLOURS[0], HUSHBELL_COLOURS[1], HUSHBELL_COLOURS[2]])
    expect([2, 4].map(rounds => colour(rounds))).toEqual([HUSHBELL_COLOURS[0], HUSHBELL_COLOURS[1]])
  })

  it('each stands at least 3:1 against PASSIVE_DISC, and darker lasts longer', () => {
    for (const colour of HUSHBELL_COLOURS) expect(contrastOf(colour, PASSIVE_DISC), colour).toBeGreaterThanOrEqual(3)
    const [dawn, dusk, night] = HUSHBELL_COLOURS.map(luminanceOf)
    expect(dawn).toBeGreaterThan(dusk)
    expect(dusk).toBeGreaterThan(night)
  })
})

describe('power\'s gold', () => {
  it('POWER_GOLD is #ffb32e, and is no bee\'s own text colour', () => {
    expect(POWER_GOLD).toBe('#ffb32e')
    expect(BEE_TEXT_COLORS.map(colour => colour.toLowerCase())).not.toContain(POWER_GOLD.toLowerCase())
  })
})
