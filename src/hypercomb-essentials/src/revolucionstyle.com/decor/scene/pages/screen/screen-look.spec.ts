// THE INKS OF THE JOURNAL SCREEN: every ink read as text is at least 4.5 to 1
// on the sheet, in daylight and in the evening (journal-screen.md section 6).
import { describe, expect, it } from 'vitest'
import { screenInkVars, screenInks, screenTextInks, titleSlot } from './screen-look.js'
import SHEET from './screen-look.json'

const light = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(one => (one <= 0.03928 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string): number => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x)
  return (high! + 0.05) / (low! + 0.05)
}

describe('the sheet', () => {
  it('is paper by day and the evening\'s dark', () => {
    expect([screenInks().ground, screenInks(true).ground]).toEqual(['#f4f1ea', '#1a120c'])
    expect([SHEET.day.ground, SHEET.evening.ground]).toEqual(['#f4f1ea', '#1a120c'])
  })
})

describe('every ink read as text', () => {
  for (const evening of [false, true]) {
    it(`is at least 4.5 to 1 on the sheet ${evening ? 'in the evening' : 'by day'}`, () => {
      const inks = screenInks(evening)
      const all = screenTextInks(inks)
      expect(all).toHaveLength(7)
      for (const ink of all) {
        expect(ink).toMatch(/^#[0-9a-f]{6}$/i)
        expect(contrast(ink, inks.ground), `${ink} on ${inks.ground}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it(`the words on the one primary act are at least 4.5 to 1 on it ${evening ? 'in the evening' : 'by day'}`, () => {
      const inks = screenInks(evening)
      expect(contrast(inks.onFill, inks.fill)).toBeGreaterThanOrEqual(4.5)
    })

    it(`the gilt line under what is read is at least 3 to 1 on the sheet ${evening ? 'in the evening' : 'by day'}`, () => {
      const inks = screenInks(evening)
      expect(contrast(inks.gilt, inks.ground)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('the inks as the page is given them', () => {
  it('are one custom property for each job, and a title wears one of three', () => {
    const vars = screenInkVars(screenInks())
    expect(Object.keys(vars).every(name => name.startsWith('--hcs-'))).toBe(true)
    expect(Object.keys(vars)).toHaveLength(13)
    expect(new Set([vars['--hcs-title-0'], vars['--hcs-title-1'], vars['--hcs-title-2']]).size).toBe(3)
    for (const word of ['Wrapper', 'Brand', 'Burn time', 'Обрезка', '']) expect([0, 1, 2]).toContain(titleSlot(word))
    expect(titleSlot('Wrapper')).toBe(titleSlot('Wrapper'))
  })
})
