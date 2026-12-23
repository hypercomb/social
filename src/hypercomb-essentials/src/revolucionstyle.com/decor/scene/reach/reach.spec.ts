// revolucionstyle.com/decor/scene/reach/reach.spec.ts
//
// The reach's pure parts: which route a thing gets and in what order the keys
// reach things (reach-routes.ts), where things are on the surface
// (reach-geometry.ts), what it says (reach-words.ts and its fragment), and
// the manners its style sheet is held to (reach-sheet.ts).

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import { LOOK, RADIUS, dropEdge, focusRing, focusRingCased, fontOf } from '../../look/journal-look.js'
import { artifactBox, atLeast, grown, inside, middle, needsPad, keptOnSurface, outlineOf, pageBox, sameBox } from './reach-geometry.js'
import { pressableByRole, reachOrder, reachRoute, reachStep, type ReachPlace } from './reach-routes.js'
import { DROP_CLASS, HANDLE_CLASS, TARGET_CLASS, TARGET_WORDS_CLASS, reachSheet } from './reach-sheet.js'
import { calmStage, canCalm } from './reach-calm.js'
import { reachSaid, reachWord } from './reach-words.js'
import FRAGMENT from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const SEAM = join(here, '..', 'seams', 'reach.ts')

/** Every source file of the reach: this directory's, and the seam. */
const sources = (): string[] => [
  ...readdirSync(here).filter(name => /\.ts$/.test(name) && !/\.spec\.ts$/.test(name)).map(name => join(here, name)),
  SEAM,
]

/** A language service that knows only the words it is given. */
function speak(words: Record<string, string>): void {
  const i18n = {
    t: (key: string, params?: Record<string, string | number>) =>
      (words[key] ?? key).replace(/\{(\w+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token)),
  }
  vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/I18n' ? i18n : undefined) })
}

beforeEach(() => { vi.stubGlobal('ioc', { get: () => undefined }) })
afterEach(() => { vi.unstubAllGlobals() })

// ── routes ────────────────────────────────────────────────────────────

describe('what a press without a pointer does', () => {
  const facts = (over: Partial<Parameters<typeof reachRoute>[0]> = {}) =>
    ({ page: false, portable: false, aspect: false, pressable: true, ...over })

  it('takes the pen to a thing that is written on', () => {
    expect(reachRoute(facts({ page: true }), false)).toBe('write')
    expect(reachRoute(facts({ page: true, portable: true, aspect: true }), true)).toBe('write')
  })

  it('picks up a carried thing that tells a page something, when a page stands to tell', () => {
    expect(reachRoute(facts({ portable: true, aspect: true }), true)).toBe('carry')
  })

  it('hands everything else a press reaches to the stage, never a meaning guessed for it', () => {
    // The cigar of 2026-12-09: it draws or drops its ash when it is tapped.
    expect(reachRoute(facts(), true)).toBe('press')
    // The pen: carried, telling no page anything; its own tap asks to write.
    expect(reachRoute(facts({ portable: true }), true)).toBe('press')
    // A seal with no page to tell is pressed as a pointer would press it.
    expect(reachRoute(facts({ portable: true, aspect: true }), false)).toBe('press')
    expect(reachRoute(facts({ aspect: true }), true)).toBe('press')
  })

  it('puts nothing in the way of the keys that a press does not reach', () => {
    expect(reachRoute(facts({ pressable: false }), true)).toBeNull()
    expect(reachRoute(facts({ pressable: false, portable: true }), true)).toBeNull()
  })

  it('takes every role to take a press but the header, which is read', () => {
    expect(pressableByRole('header')).toBe(false)
    for (const role of ['beside-header', 'surface', 'tool', 'seal', 'prop', 'stack', 'press', 'frame', undefined] as const) {
      expect(pressableByRole(role), String(role)).toBe(true)
    }
  })
})

describe('the order the keys reach things in', () => {
  const at = (name: string, role: ReachPlace['role'], x: number, y: number): ReachPlace => ({ name, role, x, y })

  it('goes by where things belong in a room, then from the top, then from the left', () => {
    const order = reachOrder([
      at('band', 'seal', 400, 330),
      at('burn', 'seal', 400, 250),
      at('scroll', 'surface', 200, 300),
      at('ash', 'seal', 300, 252),
      at('cigar', 'beside-header', 200, 100),
      at('stray', undefined, 0, 0),
    ])
    expect(order.map(place => place.name)).toEqual(['cigar', 'scroll', 'ash', 'burn', 'band', 'stray'])
  })

  it('moves an arrow to the nearest thing that lies that way, and stays where there is none', () => {
    const places = [at('scroll', 'surface', 200, 300), at('burn', 'seal', 400, 250), at('band', 'seal', 400, 330), at('ash', 'seal', 480, 250)]
    // Right from the sheet: the seal more nearly level with it, not the first one.
    expect(reachStep(places, 0, 'ArrowRight')).toBe(2)
    expect(reachStep(places, 1, 'ArrowDown')).toBe(2)
    expect(reachStep(places, 2, 'ArrowUp')).toBe(1)
    expect(reachStep(places, 1, 'ArrowRight')).toBe(3)
    expect(reachStep(places, 1, 'ArrowLeft')).toBe(0)
    expect(reachStep(places, 0, 'ArrowLeft')).toBe(0)
    expect(reachStep(places, 2, 'Home')).toBe(0)
    expect(reachStep(places, 0, 'End')).toBe(3)
    expect(reachStep([], 0, 'End')).toBe(-1)
  })
})

// ── geometry ──────────────────────────────────────────────────────────

describe('where things are on the surface', () => {
  it('draws an artifact as wide as its spot and as tall as its extent says', () => {
    expect(artifactBox({ x: 200, y: 300, width: 150 }, { x: 3, y: 4 })).toEqual({ x: 125, y: 200, width: 150, height: 200 })
    expect(artifactBox(null, { x: 1, y: 1 })).toBeNull()
    expect(artifactBox({ x: 0, y: 0, width: 10 }, { x: 0, y: 1 })).toBeNull()
  })

  it('finds the written part of a box', () => {
    expect(pageBox({ x: 100, y: 200, width: 200, height: 100 }, { left: 0.125, top: 0.25, right: 0.875, bottom: 0.75 }))
      .toEqual({ x: 125, y: 225, width: 150, height: 50 })
  })

  it('gives a thing smaller than a finger a pad a finger wide, about its middle, kept on the surface', () => {
    const seal = { x: 385, y: 235, width: 30, height: 30 }
    expect(needsPad(seal, 44)).toBe(true)
    expect(needsPad({ x: 0, y: 0, width: 44, height: 60 }, 44)).toBe(false)
    const pad = atLeast(seal, 44)
    expect(pad).toEqual({ x: 378, y: 228, width: 44, height: 44 })
    expect(middle(pad)).toEqual(middle(seal))
    expect(keptOnSurface({ x: -10, y: 390, width: 44, height: 44 }, 400, 420)).toEqual({ x: 0, y: 376, width: 44, height: 44 })
    expect(inside(seal, 386, 236)).toBe(true)
    expect(inside(seal, 386, 236, 3)).toBe(false)
  })

  it('lays the edge and ring of a page in the margin of its paper, kept within the thing', () => {
    const thing = { x: 125, y: 200, width: 150, height: 200 }
    const page = { x: 140, y: 220, width: 120, height: 160 }
    expect(grown(page, 12, thing)).toEqual({ x: 128, y: 208, width: 144, height: 184 })
    // No more margin than the thing has.
    expect(grown(page, 40, thing)).toEqual(thing)
  })

  it('reads the outline of a ring from the shape of the box', () => {
    expect(outlineOf({ width: 66, height: 66 }, true)).toBe('round')
    expect(outlineOf({ width: 66, height: 66 }, false)).toBe('card')
    expect(outlineOf({ width: 200, height: 50 }, false)).toBe('pill')
    expect(outlineOf({ width: 150, height: 200 }, false)).toBe('card')
    expect(outlineOf({ width: 0, height: 10 }, true)).toBe('card')
  })

  it('takes two boxes a fraction of a pixel apart as the same place', () => {
    expect(sameBox({ x: 1, y: 2, width: 3, height: 4 }, { x: 1.1, y: 2, width: 3, height: 4 })).toBe(true)
    expect(sameBox({ x: 1, y: 2, width: 3, height: 4 }, { x: 2, y: 2, width: 3, height: 4 })).toBe(false)
    expect(sameBox(null, null)).toBe(true)
    expect(sameBox(null, { x: 0, y: 0, width: 1, height: 1 })).toBe(false)
  })
})

// ── less motion ───────────────────────────────────────────────────────

describe('telling a stage to be calm', () => {
  it('tells a stage that declares a field or a setter', () => {
    const field = { calm: false }
    expect(calmStage(field, true)).toBe(true)
    expect(field.calm).toBe(true)
    let heard: boolean | null = null
    class Settable { set calm(on: boolean) { heard = on } }
    expect(calmStage(new Settable(), true)).toBe(true)
    expect(heard).toBe(true)
  })

  it('leaves alone a stage that cannot be told, and answers that it was not', () => {
    // The stage of 2026-12-09: no calm at all.
    expect(calmStage({ names: [] }, true)).toBe(false)
    // A calm it only reads out: setting it would throw in a module.
    class Reads { get calm(): boolean { return false } }
    const reads = new Reads()
    expect(() => calmStage(reads, true)).not.toThrow()
    expect(calmStage(reads, true)).toBe(false)
    // A calm that is a door to call is never overwritten with a value.
    const door = { calm: vi.fn() }
    expect(calmStage(door, true)).toBe(false)
    expect(typeof door.calm).toBe('function')
    const frozen = Object.freeze({ calm: false })
    expect(calmStage(frozen, true)).toBe(false)
    expect(canCalm(null)).toBe(false)
  })
})

// ── words ─────────────────────────────────────────────────────────────

describe('what the reach says', () => {
  it('has its fragment whole in every locale the shell ships, keys under journal.reach', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, locales)).toEqual([])
    for (const key of Object.keys(FRAGMENT.en)) expect(key.startsWith('journal.reach.')).toBe(true)
  })

  it('translates every word rather than copying the English', () => {
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      const copied = Object.entries(words as Record<string, string>)
        .filter(([key, text]) => text === FRAGMENT.en[key as keyof typeof FRAGMENT.en] && text.split(' ').length > 1)
      expect(copied, locale).toEqual([])
    }
  })

  it('names the object it holds in every language', () => {
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      for (const key of ['journal.reach.target-for', 'journal.reach.lifted', 'journal.reach.put-back'] as const) {
        expect((words as Record<string, string>)[key], `${locale} ${key}`).toContain('{object}')
      }
    }
  })

  it('uses every word it carries, and no key it does not carry', () => {
    const code = sources().map(path => readFileSync(path, 'utf8')).join('\n')
    for (const key of Object.keys(FRAGMENT.en)) expect(code.includes(`'${key}'`), key).toBe(true)
    for (const used of code.match(/'journal\.reach\.[\w.-]+'/g) ?? []) {
      expect(Object.keys(FRAGMENT.en)).toContain(used.slice(1, -1))
    }
  })

  it('says its English where no language service is there, never a key', () => {
    expect(reachWord('journal.reach.target')).toBe('Write on the sheet')
    expect(reachWord('journal.reach.put-back', { object: 'Burn' })).toBe('“Burn” is back in its place.')
  })

  it('says the hive\'s language where it has the word', () => {
    speak({ 'journal.reach.target': FRAGMENT.fr['journal.reach.target'] })
    expect(reachWord('journal.reach.target')).toBe('Écrire sur la feuille')
  })

  it('names an artifact in the hive\'s language where it states a key the hive knows', () => {
    expect(reachSaid('journal.seal.burn', 'Burn')).toBe('Burn')
    speak({ 'journal.seal.burn': 'Encendido' })
    expect(reachSaid('journal.seal.burn', 'Burn')).toBe('Encendido')
    expect(reachSaid(undefined, 'Burn')).toBe('Burn')
  })
})

// ── manners ───────────────────────────────────────────────────────────

describe('the reach\'s manners', () => {
  // The look spec's own test for a colour literal (journal-look.spec.ts).
  const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i

  it('holds no colour of its own: every colour is asked of the look', () => {
    expect(sources().filter(path => LITERAL.test(readFileSync(path, 'utf8')))).toEqual([])
  })

  it('sizes its sheet in rem: no em, no pixels', () => {
    const sheet = reachSheet(LOOK)
    expect(sheet.match(/\d(?:\.\d+)?em\b/g) ?? []).toEqual([])
    expect(sheet.match(/[\d.]+px\b/g) ?? []).toEqual([])
  })

  it('rings the focused thing with the cased ring, and gives the writing box its ring back', () => {
    const sheet = reachSheet(LOOK)
    expect(sheet).toContain(`.${HANDLE_CLASS}:focus-visible`)
    expect(sheet).toContain(focusRingCased(LOOK))
    expect(sheet).toContain(`.hc-journal-scene-writing:focus-visible{${focusRing(LOOK)}}`)
    expect(sheet).toContain(`.${TARGET_CLASS}:focus-visible`)
  })

  it('lights a place with the dashed gilt edge, and the tag it shows is a finger wide at least', () => {
    const sheet = reachSheet(LOOK)
    expect(sheet).toContain(dropEdge(LOOK))
    expect(sheet).toMatch(new RegExp(`\\.${DROP_CLASS}\\[data-lit\\]\\{opacity:1\\}`))
    expect(sheet).toMatch(new RegExp(`\\.${TARGET_CLASS}\\{[^}]*min-width:2\\.75rem;min-height:2\\.75rem`))
  })

  it('shows what a drop does as a paper tag at the page\'s foot, never a web button', () => {
    const sheet = reachSheet(LOOK)
    const tag = sheet.match(new RegExp(`\\.${TARGET_CLASS}\\{([^}]*)\\}`))![1]!
    // Set in the caption's italic serif, as the drawer's own "write your own" card.
    expect(tag).toContain(`font:${fontOf('caption')}`)
    expect(tag).not.toContain(fontOf('control'))
    // No box: no border, no background of its own; its edge is the lifted
    // elevation's shadow, cast by its own outline.
    expect(tag).toContain('border:0')
    expect(tag).toContain('background:none')
    expect(tag).toMatch(/filter:drop-shadow\(/)
    expect(tag).not.toMatch(/box-shadow/)
    // Never wider than three fifths of the place; hung from its foot, clear of the writing.
    expect(tag).toContain('max-width:60%')
    expect(tag).toContain('top:calc(100% - 0.5rem)')
    // Paper with a folded corner, and a nib before its words.
    expect(sheet).toMatch(new RegExp(`\\.${TARGET_CLASS}::before\\{[^}]*clip-path:polygon\\(`))
    expect(sheet).toContain(`.${TARGET_WORDS_CLASS}::before{content:"\\2712"`)
  })

  it('rings a seal round, a long thing as a pill, and anything else as a card', () => {
    const sheet = reachSheet(LOOK)
    expect(sheet).toContain(`.${HANDLE_CLASS}[data-outline="round"]{border-radius:${RADIUS.round}}`)
    expect(sheet).toContain(`.${HANDLE_CLASS}[data-outline="pill"]{border-radius:${RADIUS.pill}}`)
  })

  it('stands over the stage and under the pen, the answers and the way out', () => {
    // canvas 1, writing 3, state 5, close 6 (chrome/chrome-sheet.ts, scene/writing/).
    expect(reachSheet(LOOK)).toMatch(/\.hc-journal-scene-reach\{position:absolute;inset:0;z-index:2;pointer-events:none\}/)
  })

  it('only fades under less motion: nothing travels, grows or turns', () => {
    const sheet = reachSheet(LOOK)
    const calm = sheet.slice(sheet.indexOf('@media (prefers-reduced-motion:reduce)'))
    expect(calm.length).toBeGreaterThan(40)
    expect(calm).toContain('animation:hc-journal-reach-fade')
    expect(calm).not.toMatch(/scale\(|rotate\(/)
  })
})
