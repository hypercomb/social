// revolucionstyle.com/decor/kit/parts/tag/tag.spec.ts
//
// THE PAPER TAG (W3-R03): one tag, described once, in two forms and as its
// own trait.
//
//   - the description: its fields, its defaults, the turn it hangs at, how
//     its words break
//   - the page form: one class and its parts, its mark, its cut, its turn,
//     chosen and near and at, the pointer's lean (never on touch), its
//     flights (none where nothing animates), its sheet given once; every
//     colour a role or a material of the look, never written here
//   - the painted form, hung from its top: its words shrink to a floor, its
//     note keeps to two lines
//   - the trait: its word, role, schema, still and fixtures; its words in
//     fourteen locales; what it says it painted
//
// Making the trait needs a renderer (`conformDecor` with a lent context): the
// journal harness runs that; here conformance looks over what it states.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conformDecor, decorRole } from '../../decor.js'
import type { TextMeasurer } from '../../text-layout.js'
import { LOOK, TOUCH_MIN_REM } from '../../../look/journal-look.js'
import { findFragments, fragmentProblems, paths, shippedLocales } from '../../../../journal/words/assemble-words.mjs'
import { TAG_CUTS, TAG_MARKS, TAG_SCHEMA, tagHang, tagLines, tagOf } from './tag.js'
import {
  TAG_CLASS, TAG_CSS, TAG_NOTE_CLASS, TAG_WORDS_CLASS, dressTag, flyTagAway, flyTagFrom, handleTag, makeTag, setTagAt, setTagChosen,
  setTagNear, tagSheet,
} from './tag-page.js'
import { HUNG_TAG, TAG_FLOOR_PX, heldSlipMeasure, layoutHungTag, paintHeldSlip, type HungTagSize } from './tag-paint.js'
import { TAG_KEYS, TAG_WORD, tagDecor, tagEnglish, tagSpoken } from './tag-decor.js'
import { tagFixtures } from './tag.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const english = (WORDS as Record<string, Record<string, string>>)['en']!

const made: HTMLElement[] = []
afterEach(() => { for (const one of made.splice(0)) one.remove() })
const host = (): HTMLElement => {
  const one = document.createElement('div')
  document.body.append(one)
  made.push(one)
  return one
}

describe('the tag, described once', () => {
  it('is typed fields only, every one with its default', () => {
    expect(Object.keys(TAG_SCHEMA).sort()).toEqual(['chosen', 'cut', 'hue', 'mark', 'note', 'words'])
    expect(TAG_MARKS).toEqual(['hole', 'eyelet', 'none'])
    expect(TAG_CUTS).toEqual(['cut', 'round'])
    expect(tagOf({ words: 'Cedar' })).toEqual({ words: 'Cedar', note: '', hue: '', mark: 'hole', chosen: false, cut: 'cut' })
  })

  it('hangs at the same small turn every time for the same words, never more than four degrees', () => {
    expect(tagHang('Rum and coffee')).toBe(tagHang('Rum and coffee'))
    const turns = ['a', 'Cedar', 'Rum and coffee', '珈琲', 'Harmonização', ''].map(tagHang)
    for (const turn of turns) expect(Math.abs(turn)).toBeLessThanOrEqual(4)
    expect(new Set(turns).size).toBeGreaterThan(1)
  })

  it('breaks its words at a space, else where a syllable opens, and never cuts what will not fit', () => {
    const wide = (text: string): number => [...text].length
    expect(tagLines('Cedar', wide, 10)).toEqual(['Cedar'])
    expect(tagLines('Rum and coffee', wide, 8)).toEqual(['Rum and', 'coffee'])
    const broken = tagLines('Harmonização', wide, 8)
    expect(broken).toHaveLength(2)
    expect(broken[0]!.endsWith('-')).toBe(true)
    expect(broken.join('').replace('-', '')).toBe('Harmonização')
    expect(tagLines('珈琲豆焙煎', wide, 3)).toHaveLength(2)
    expect(tagLines('Xyzzyq', wide, 2)).toEqual(['Xyzzyq'])
    expect(tagLines('Rum and coffee', wide, 4, 1)).toEqual(['Rum and coffee'])
  })

  it('breaks a word where a syllable opens where no space can make the words fit (W3-12 F19)', () => {
    const wide = (text: string): number => [...text].length
    // ru "Покровный лист": at the space, "Покровный" is still wider than the
    // room; broken in its word, both lines fit, the last word kept whole.
    expect(tagLines('Покровный лист', wide, 8)).toEqual(['Покров-', 'ный лист'])
    // id "Daun pembungkus": the long word is broken, the short one kept.
    const id = tagLines('Daun pembungkus', wide, 9)
    expect(id).toHaveLength(2)
    expect(Math.max(...id.map(wide))).toBeLessThanOrEqual(9)
    expect(id.join(' ').replace('- ', '')).toBe('Daun pembungkus')
    // Where the space fits, it is still the space that breaks it.
    expect(tagLines('Покровный лист', wide, 9)).toEqual(['Покровный', 'лист'])
    // Where nothing fits, the space's lines stand, a little wide: never cut.
    expect(tagLines('Xyzzyq qqq', wide, 3)).toEqual(['Xyzzyq', 'qqq'])
  })
})

describe('the page form', () => {
  it('is one class with its words and its note, its mark, its cut and the turn its words give it', () => {
    const tag = makeTag(document, { words: 'Rum and coffee', note: 'pairing', mark: 'eyelet' })
    expect(tag.tagName).toBe('BUTTON')
    expect((tag as HTMLButtonElement).type).toBe('button')
    expect(tag.classList.contains(TAG_CLASS)).toBe(true)
    expect(tag.querySelector(`.${TAG_WORDS_CLASS}`)?.textContent).toBe('Rum and coffee')
    expect(tag.querySelector(`.${TAG_NOTE_CLASS}`)?.textContent).toBe('pairing')
    expect(tag.dataset['mark']).toBe('eyelet')
    expect(tag.dataset['cut']).toBe('cut')
    expect(tag.style.getPropertyValue('--hc-tag-hang')).toBe(`${tagHang('Rum and coffee')}deg`)
    expect(makeTag(document, { words: 'Earth' }).querySelector(`.${TAG_NOTE_CLASS}`)).toBeNull()
    expect(makeTag(document, { words: 'Earth' }, { as: 'span' }).tagName).toBe('SPAN')
  })

  it('dresses an element a page already made, keeping what it holds, and prints a hue only where told how', () => {
    const label = document.createElement('label')
    const check = document.createElement('input')
    check.type = 'checkbox'
    label.append(check)
    dressTag(label, { words: 'Cedar', hue: 'wood', chosen: true }, { hang: 2.5, hueOf: family => `var(--hue-${family})` })
    expect(label.firstElementChild).toBe(check)
    expect(label.classList.contains(TAG_CLASS)).toBe(true)
    expect(label.dataset['chosen']).toBe('true')
    expect(label.style.getPropertyValue('--hc-tag-hang')).toBe('2.5deg')
    expect(label.style.getPropertyValue('--hc-tag-hue')).toBe('var(--hue-wood)')
    dressTag(label, { words: 'Cedar', hue: 'wood' })
    expect(label.style.getPropertyValue('--hc-tag-hue')).toBe('')
    expect(label.dataset['chosen']).toBeUndefined()
  })

  it('says chosen, near and at as states, on and off', () => {
    const tag = makeTag(document, { words: 'Cedar' })
    setTagChosen(tag, true); setTagNear(tag, true); setTagAt(tag, true)
    expect([tag.dataset['chosen'], tag.dataset['near'], tag.dataset['at']]).toEqual(['true', 'true', 'true'])
    setTagChosen(tag, false); setTagNear(tag, false); setTagAt(tag, false)
    expect([tag.dataset['chosen'], tag.dataset['near'], tag.dataset['at']]).toEqual([undefined, undefined, undefined])
  })

  it('tips toward a pointer over it, never for a finger, and hangs still again when let go', () => {
    const tag = makeTag(document, { words: 'Cedar' })
    host().append(tag)
    tag.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40, x: 0, y: 0, toJSON: () => ({}) })
    let may = true
    const stop = handleTag(tag, () => may)
    const move = (pointerType: string, x: number, y: number): void => {
      const event = new MouseEvent('pointermove', { clientX: x, clientY: y, bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: pointerType })
      tag.dispatchEvent(event)
    }
    move('touch', 100, 0)
    expect(tag.style.getPropertyValue('--hc-tag-lean-y')).toBe('')
    move('mouse', 100, 0)
    expect(parseFloat(tag.style.getPropertyValue('--hc-tag-lean-y'))).toBeGreaterThan(0)
    expect(parseFloat(tag.style.getPropertyValue('--hc-tag-lean-x'))).toBeGreaterThan(0)
    may = false
    move('mouse', 0, 40)
    expect(tag.style.getPropertyValue('--hc-tag-lean-y')).toBe('')
    may = true
    move('mouse', 0, 40)
    expect(parseFloat(tag.style.getPropertyValue('--hc-tag-lean-y'))).toBeLessThan(0)
    stop()
    expect(tag.style.getPropertyValue('--hc-tag-lean-y')).toBe('')
    move('mouse', 100, 0)
    expect(tag.style.getPropertyValue('--hc-tag-lean-y')).toBe('')
  })

  it('flies nowhere where nothing animates, and leaves nothing behind', async () => {
    const layer = host()
    const tag = makeTag(document, { words: 'Cedar' })
    layer.append(tag)
    expect(flyTagFrom(tag, new DOMRect(10, 10, 50, 20))).toBeNull()
    expect(flyTagFrom(null, null)).toBeNull()
    await flyTagAway(tag, layer)
    expect(layer.querySelectorAll(`.${TAG_CLASS}`)).toHaveLength(1)
  })

  it('lifts a picture of itself off and flies it away, its own self left to the page', async () => {
    const layer = host()
    const tag = makeTag(document, { words: 'Cedar' })
    tag.id = 'the-tag'
    layer.append(tag)
    tag.getBoundingClientRect = () => new DOMRect(10, 10, 80, 30)
    let asked: Keyframe[] = []
    const animate = (frames: Keyframe[]): Animation => {
      asked = frames
      return { finished: Promise.resolve() } as unknown as Animation
    }
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true })
    try {
      let ghost: Element | null = null
      const flight = flyTagAway(tag, layer)
      ghost = layer.querySelector('[aria-hidden="true"]')
      expect(ghost?.classList.contains(TAG_CLASS)).toBe(true)
      expect(ghost?.id).toBe('')
      expect(asked.length).toBeGreaterThan(1)
      expect(asked.at(-1)?.opacity).toBe(0)
      await flight
      expect(layer.querySelector('[aria-hidden="true"]')).toBeNull()
      expect(layer.querySelector('#the-tag')).toBe(tag)
    } finally {
      delete (HTMLElement.prototype as { animate?: unknown }).animate
    }
  })

  it('gives a page its sheet once', () => {
    const root = host()
    tagSheet(root)
    tagSheet(root)
    expect(root.querySelectorAll('style[data-journal-sheet="tag"]')).toHaveLength(1)
    expect(root.querySelector('style')?.textContent).toBe(TAG_CSS)
  })

  it('is a thing to press with a finger, its focus always seen, still with less motion, and no chip', () => {
    expect(TAG_CSS).toContain(`min-height:${TOUCH_MIN_REM}rem`)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag:focus-visible\{outline:/)
    expect(TAG_CSS).toContain('@media (prefers-reduced-motion:reduce)')
    expect(TAG_CSS).toContain('@media (pointer:coarse)')
    expect(TAG_CSS).not.toMatch(/border:[^;]*solid/)
    // Its own look weighs nothing, so a page's rule for its tags always wins.
    expect(TAG_CSS).toMatch(/:where\(\.hc-journal-tag\)\{/)
    // What lies round it is the room's: its shadow and its focus casing are roles of the look.
    expect(TAG_CSS).toContain('var(--journal-plate,')
    expect(TAG_CSS).toContain('var(--journal-shadow,')
    // Its cut, its punched hole, mirrored where the page reads right to left.
    expect(TAG_CSS).toMatch(/\.hc-journal-tag::before\{[^}]*clip-path:polygon/)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag::before\{[^}]*mask:radial-gradient/)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag:dir\(rtl\)::before\{/)
  })

  it('rings its focus cased in plate, as anything off the five surfaces is (art direction 7)', () => {
    const ring = /\.hc-journal-tag:focus-visible\{([^}]*)\}/.exec(TAG_CSS)?.[1] ?? ''
    expect(ring).toMatch(/^outline:[\d.]+rem solid var\(--journal-gilt,/)
    expect(ring).toMatch(/outline-offset:[\d.]+rem/)
    expect(ring).toMatch(/box-shadow:0 0 0 0\.4375rem var\(--journal-plate,/)
  })

  it('leaves a busy or refused tag where its host stands it: no hover lift, no press', () => {
    expect(TAG_CSS).toMatch(/:not\(\[aria-disabled=true\],\[aria-busy=true\]\):hover\{/)
    expect(TAG_CSS).toMatch(/:not\(\[aria-disabled=true\],\[aria-busy=true\]\):active\{/)
  })

  it('is daylight paper with its words in the daylight inks in every room, as the painted tag is', () => {
    expect(TAG_CSS).toContain(`var(--hc-tag-paper,${LOOK.plate})`)
    expect(TAG_CSS).toContain(`var(--hc-tag-ink,${LOOK.inkLoud})`)
    expect(TAG_CSS).toContain(`var(--hc-tag-note,${LOOK.inkPlain})`)
    // The paper and its words never read the room's plate or inks.
    expect(TAG_CSS).not.toContain('var(--hc-tag-paper,var(--journal')
    expect(TAG_CSS).not.toContain('var(--hc-tag-ink,var(--journal')
    // A hued tag: its hue as a rule only, its words the loud ink, painted or on a page.
    const painter = readFileSync(join(here, 'tag-paint.ts'), 'utf8')
    expect(painter).not.toMatch(/flavourInk/)
    expect(painter).toMatch(/const wordsInk = \(_tag: TagProps\): string => LOOK\.inkLoud/)
  })

  it('writes no colour and no word of its own', () => {
    for (const name of ['tag.ts', 'tag-page.ts', 'tag-decor.ts', 'tag.drone.ts', 'tag.fixtures.ts']) {
      const source = readFileSync(join(here, name), 'utf8')
      expect(source, name).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(source, name).not.toMatch(/\b(?:rgba?|hsla?)\(\s*\d/i)
      expect(source, name).not.toMatch(/\b0x[0-9a-f]{6}\b/i)
    }
    expect(readFileSync(join(here, 'tag-paint.ts'), 'utf8')).not.toMatch(/#[0-9a-f]{3,8}\b|\b0x[0-9a-f]{6}\b/i)
  })
})

describe('the painted form, hung from its top', () => {
  const pxOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10)
  const halfEm: TextMeasurer = { width: (text, font) => Array.from(text).length * 0.5 * pxOf(font) }
  const size: HungTagSize = { wide: 3.2, tall: 3, hole: 0.34 }
  const px = 128

  it('sets short words at their full size, and long ones smaller, never under its floor', () => {
    expect(layoutHungTag('4', 'Earlier sheets', halfEm, px, size).words.px).toBe(HUNG_TAG.words * px)
    const long = layoutHungTag('1.234.567.890', 'Earlier sheets', halfEm, px, size)
    expect(long.words.px).toBeLessThan(HUNG_TAG.words * px)
    expect(long.words.px).toBeGreaterThanOrEqual(HUNG_TAG.wordsLeast * px - px / 32)
    expect(long.wide).toBe(Math.round(size.wide * px))
    expect(long.tall).toBe(Math.round(size.tall * px))
  })

  it('keeps its note to two lines, shrinking it no further than its floor', () => {
    const laid = layoutHungTag('4', 'Hojas anteriores de este diario de catas', halfEm, px, size)
    expect(laid.note.lines.length).toBeLessThanOrEqual(2)
    expect(laid.note.px).toBeGreaterThanOrEqual(HUNG_TAG.noteFloor * px)
    expect(laid.note.baselines).toHaveLength(laid.note.lines.length)
    expect(TAG_FLOOR_PX).toBeGreaterThanOrEqual(13)
  })
})

// W3-12 F9: the box's, the tray's and the drawer's labels are this slip, tucked
// under their edge. A long word is broken, then set smaller only where it is
// known how large it is drawn, and never under the look's smallest text.
describe('the slip a holder\'s label is written on', () => {
  /** Every word painted, at the font it was painted in. */
  let painted: { text: string; font: string }[] = []
  const pxOf = (font: unknown): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(font))?.[1] ?? 10)
  beforeEach(() => {
    painted = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      if (kind !== '2d') return null
      const kept: Record<string, unknown> = { canvas: this, font: '10px sans-serif' }
      return new Proxy(kept, {
        get: (target, key: string) => key in target ? target[key]
          : key === 'measureText' ? (text: string) => ({ width: Array.from(text).length * pxOf(target['font']) * 0.6 })
          : key === 'fillText' ? (text: string) => { painted.push({ text, font: String(target['font']) }) }
          : () => ({ addColorStop() {} }),
        set: (target, key: string, value) => { target[key] = value; return true },
      }) as never
    } as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  const HOLDER = { tall: 3.4, tuck: 0.12, most: 8, letter: 0.46, pad: 0.55, px: 28 } as const

  it('stands one line tall with its top under the holder\'s edge, its words at the slip\'s one size', () => {
    const held = paintHeldSlip('Seals', LOOK, HOLDER)!
    expect(held.picture).not.toBeNull()
    expect(held.tall).toBeCloseTo(HOLDER.tall, 9)
    expect(held.under).toBeCloseTo(HOLDER.tall * HOLDER.tuck, 9)
    expect(held.font).toBeCloseTo(heldSlipMeasure(HOLDER.tall, HOLDER.tuck).font, 9)
    expect(painted.map(word => word.text)).toEqual(['Seals'])
    expect(pxOf(painted[0]!.font)).toBeCloseTo(held.font * HOLDER.px, 0)
  })

  it('never sets a long label smaller than its one size where its drawn size is unknown: it is broken, or the slip widens', () => {
    const held = paintHeldSlip('Ablageschale für Zigarrenabschneider', LOOK, { ...HOLDER, most: 6 })!
    expect(held.font).toBeCloseTo(heldSlipMeasure(HOLDER.tall, HOLDER.tuck).font, 9)
    for (const word of painted) expect(pxOf(word.font)).toBeCloseTo(held.font * HOLDER.px, 0)
    expect(held.picture!.lines.length).toBe(2)
  })

  it('where its drawn size is known, never draws a word under the look\'s smallest text: smaller first, then none', () => {
    for (const label of ['Шкатулка', 'Ablageschale', 'Brrrrrrrrrrrrrrrrrrrrrrr']) {
      for (const drawn of [4, 8, 12, 30]) {
        painted = []
        const held = paintHeldSlip(label, LOOK, { ...HOLDER, most: 5, drawn })
        if (!held) {
          // Too small to read at that size: no slip, and nothing painted.
          expect(heldSlipMeasure(HOLDER.tall, HOLDER.tuck).font * drawn).toBeLessThan(TAG_FLOOR_PX)
          expect(painted).toEqual([])
          continue
        }
        expect(held.font * drawn).toBeGreaterThanOrEqual(TAG_FLOOR_PX - 1e-9)
        for (const word of painted) expect(pxOf(word.font) / HOLDER.px * drawn).toBeGreaterThanOrEqual(TAG_FLOOR_PX - 0.1)
      }
    }
  })

  it('fills the frame it is slid into, its sides under the rim too, and lies plain where no canvas can be painted', () => {
    const card = paintHeldSlip('Seals', LOOK, { ...HOLDER, most: 11.2, sides: 0.24, fill: true })!
    expect(card.slip).toBeCloseTo(11.2, 9)
    vi.restoreAllMocks()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
    const plain = paintHeldSlip('Seals', LOOK, HOLDER)!
    expect(plain.picture).toBeNull()
    expect(plain.tall).toBeCloseTo(HOLDER.tall, 9)
    expect(plain.slip).toBeGreaterThan(0)
    expect(paintHeldSlip('   ', LOOK, HOLDER)).toBeNull()
  })

  it('is the one painter: the holders keep none of their own', () => {
    for (const holder of ['box/box-decor.ts', 'tray/tray-decor.ts', 'drawer/drawer-decor.ts']) {
      const source = readFileSync(join(here, '..', '..', '..', 'artifacts', holder), 'utf8')
      expect(source, holder).toMatch(/paintHeldSlip\(/)
      expect(source, holder).not.toMatch(/fillText|measureText|px \*= room/)
    }
  })
})

describe('the trait', () => {
  it('states its word, its role, its schema and its still, and conforms with its fixtures', () => {
    expect(tagDecor.name).toBe(TAG_WORD)
    expect(TAG_WORD).toBe('tag')
    expect(tagDecor.role).toBe('prop')
    expect(decorRole(tagDecor)).toBe('prop')
    expect(tagDecor.schema).toBe(TAG_SCHEMA)
    expect(tagDecor.still).toEqual({ at: 0 })
    expect(tagDecor.aspect).toBeUndefined()
    expect(conformDecor(tagDecor, tagFixtures)).toEqual([])
    // Every way it varies is shown otherwise than as it comes, at least once.
    for (const field of Object.keys(TAG_SCHEMA)) {
      expect(tagFixtures.some(fixture => fixture.props && field in fixture.props), field).toBe(true)
    }
  })

  it('reads in its own words, by its keys', () => {
    expect(tagDecor.label).toBe('a paper tag')
    expect(tagDecor.labelKey).toBe(TAG_KEYS.label)
    expect(tagDecor.hint).toBe(tagEnglish(TAG_KEYS.hint))
    expect(tagDecor.hintKey).toBe(TAG_KEYS.hint)
  })

  it('says the words it painted, its note after them, and what it is when it is blank', () => {
    expect(tagSpoken({ words: 'Cedar', note: '' }, 'a paper tag')).toEqual({ title: 'Cedar' })
    expect(tagSpoken({ words: ' Rum and coffee ', note: 'pairing' }, 'a paper tag')).toEqual({ title: 'Rum and coffee, pairing' })
    expect(tagSpoken({ words: '', note: '' }, 'a paper tag')).toEqual({ title: 'a paper tag' })
  })

  it('registers its word as a prop and brings its code only when it is wanted', () => {
    const drone = readFileSync(join(here, 'tag.drone.ts'), 'utf8')
    expect(drone).toMatch(/name: 'tag',\s*role: 'prop',\s*load: async \(\) => \(await import\('\.\/tag-decor\.js'\)\)\.tagDecor/)
    expect(drone).not.toMatch(/^import .*tag-decor/m)
  })
})

describe('the words', () => {
  it('is a sound fragment in every locale the shell ships, and names no key another fragment names', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8'))
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
    const mine = Object.keys(english)
    expect(new Set(mine)).toEqual(new Set(Object.values(TAG_KEYS)))
    const elsewhere = findFragments(paths.domain).filter(({ where }) => !where.endsWith('kit/parts/tag/words/words.json'))
    expect(elsewhere.length).toBeGreaterThan(0)
    for (const { fragment: other } of elsewhere) {
      const theirs = Object.keys((other as { en?: Record<string, string> } | undefined)?.en ?? {})
      expect(theirs.filter(key => mine.includes(key))).toEqual([])
    }
  })

  it('is each locale\'s own words', () => {
    for (const [locale, table] of Object.entries(WORDS as Record<string, Record<string, string>>)) {
      if (locale === 'en') continue
      for (const key of Object.values(TAG_KEYS)) expect(table[key], `${locale} ${key}`).not.toBe(english[key])
    }
  })
})
