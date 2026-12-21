// revolucionstyle.com/decor/artifacts/flavour-wheel/flavour-wheel.spec.ts
//
// THE FLAVOUR WHEEL, LIGHT AND PHYSICAL (W2-13; MS1 W1-MS1.1 and W1-MS1.14).
//
// WHAT IS PROVED HERE, in jsdom, with the wheel's own service:
//
//   - the geometry: the notch is at three o'clock, the disc is the wheel's
//     own list in its order, a PAGE point is read against the disc's box
//     wherever on the page the disc stands (the old canvas subtracted its
//     corner twice, so a press landed only at the page's corner), a slice
//     standing out is what lies under it, and every family's name is laid
//     round the rim no smaller than the smallest text, on a phone too, in
//     every locale;
//   - the lifted face keeps the owner's invariant, each by its name (the
//     same names the click test runs in a real browser, with real clicks):
//     notch, one list, toggle, capture, states, spin;
//   - the wheel's bee: it hears `wheel:open` from the moment it is made, lifts
//     a paper disc with no veil over the room and a shadow no stronger than
//     0.12, takes a press with the disc away from the page's corner, and is
//     set down by its rivet, by a press off it, by Escape (which goes no
//     further) and by `wheel:close`;
//   - the artifact: it conforms, stands in the flavour seal's place by its
//     role (the seal is never touched), opens with the seal's own word on the
//     page in every locale, answers the wheel's own list, shows the service's
//     chosen flavours, handles as a seal does, keeps the budget, and lets go;
//   - its words and its directory.
//
// WHAT IT LOOKS LIKE, and every invariant under a real pointer, is proved by
// scripts/journal-harness/flavour-wheel.click.mjs (Playwright, the journal harness), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorArtifact, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { ELEVATION, LOOK, MATERIAL_TINT, TIERS, TYPE, apart, contrast, huePaper } from '../../look/journal-look.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { FLAVOR_CATEGORIES, FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { FlavorWheelService } from '../../../wheel/flavor-wheel.service.js'
import {
  FAMILIES, MIDDLE, NARROW_RADII, NOTCH_AT, RADII, SLICES, STEP, VIEW,
  familyTurn, hitAt, liftedHitAt, notchAt, notchNameSize, polar, rimLayout, sliceAt, splitInTwo, stepNotch, turnFor,
  type PageBox, type WheelRadii,
} from './flavour-wheel-geometry.js'
import { DRAG_REACH, FACE_SHADOW, FlavourWheelFace, LIFT, SCROLL_STEP, nameSize } from './flavour-wheel-face.js'
import { FOIL, FOIL_CASING, sliceTones } from './flavour-wheel-tones.js'
import { TAG_CLASS, TAG_CSS } from '../../kit/parts/tag/tag-page.js'
import {
  FACE_SIZE, PRINTED, WASHER, WHEEL_EXTENT, WHEEL_POSES, WHEEL_SCHEMA, WHEEL_SERVICE_KEY,
  flavourWheelDecor, makeFlavourWheel, notchArrays, paintWheelFace, printedTint, wheelAnswers, wheelPressAt,
  type WheelInstance,
} from './flavour-wheel-decor.js'
import { flavourWheelFixtures } from './flavour-wheel.fixtures.js'
import { WHEEL_KEYS, WHEEL_WORD_KEYS, wheelEnglish, wheelWord } from './flavour-wheel-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const WHEEL_DIR = resolve(here, '..', '..', '..', 'wheel')
const BEE_KEY = '@revolucionstyle.com/FlavourWheelDecorDrone'
const WHEEL_BEE_KEY = '@revolucionstyle.com/FlavorWheelDrone'

/** CT10: what one artifact may draw, and the pictures it may hold. */
const TRIANGLE_BUDGET = 20_000
const TEXTURE_BUDGET = 8 * 1024 * 1024

const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
/** The wheel's own words (the flavours' and the families' names), every locale. */
const WHEEL_NAMES = JSON.parse(readFileSync(join(WHEEL_DIR, 'words', 'words.json'), 'utf8')) as Words
/** The pixels the smallest text is, at the shell's 16 px rem. */
const SMALLEST_PX = 13
/** The disc at 1440 x 900 (42rem), and at 375 x 812 and 375 x 667. */
const DESK_DISC = 672
const PHONE_DISCS = [359, 347] as const
const SEAL_WORDS = JSON.parse(readFileSync(join(ARTIFACTS, 'seal', 'words', 'words.json'), 'utf8')) as Words

/** The disc where MS1 found the old canvas: well away from the page's corner. */
const AWAY: PageBox = { left: 510, top: 238, width: 400, height: 400 }
const CORNER: PageBox = { left: 0, top: 0, width: 400, height: 400 }

/** A page point at a radius and an angle of the face, the disc standing in `box`. */
const pageAt = (radius: number, angle: number, box: PageBox = AWAY): { x: number; y: number } => {
  const at = polar(radius, angle)
  return { x: box.left + (at.x * box.width) / VIEW, y: box.top + (at.y * box.height) / VIEW }
}
/** The middle of a flavour's slice on the page, the disc turned so. */
const sliceMiddle = (index: number, turn: number, box: PageBox = AWAY): { x: number; y: number } =>
  pageAt((RADII.family + RADII.flavour) / 2, SLICES[index]!.middle + turn, box)

/** The hive's IoC as far as a bee asks of it. */
function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

const rectOf = (box: PageBox): DOMRect =>
  ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => box }) as DOMRect

/** A mouse event as a browser sends it: a move while a press is held carries
 *  the held button (`buttons`), as a drag's does. */
const pointer = (type: string, at: { x: number; y: number }, extra: PointerEventInit = {}): PointerEvent =>
  new PointerEvent(type, {
    pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointermove' ? 1 : 0, isPrimary: true,
    clientX: at.x, clientY: at.y, bubbles: true, cancelable: true, ...extra,
  })

// ── the geometry ──────────────────────────────────────────────────────

describe('the wheel\'s geometry', () => {
  it('is the wheel\'s own list, in its order, each flavour an equal share, each family its run', () => {
    expect(SLICES.map(slice => slice.id)).toEqual(FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(flavour => flavour.id)))
    expect(FAMILIES.map(family => family.id)).toEqual(FLAVOR_CATEGORIES.map(family => family.id))
    expect(STEP * SLICES.length).toBeCloseTo(360)
    for (const family of FAMILIES) {
      expect(SLICES.slice(family.first, family.first + family.count).every(slice => slice.family === family.id)).toBe(true)
    }
  })

  it('keeps its notch at three o\'clock, and every turn brings one flavour to it', () => {
    expect(NOTCH_AT).toBe(90)
    for (const slice of SLICES) expect(notchAt(turnFor(slice.index))).toBe(slice.index)
    expect(notchAt(stepNotch(turnFor(3), 1))).toBe(4)
    expect(notchAt(stepNotch(turnFor(0), -1))).toBe(SLICES.length - 1)
    for (const family of FAMILIES) expect(SLICES[notchAt(familyTurn(family.index))]!.family).toBe(family.id)
  })

  it('reads a page point against the disc where it stands, at the corner or away from it (W1-MS1.1)', () => {
    const turn = turnFor(17)
    for (const index of [0, 9, 17, 31, 62]) {
      for (const box of [CORNER, AWAY, { left: 1000, top: 610, width: 359, height: 359 }]) {
        const at = sliceMiddle(index, turn, box)
        expect(sliceAt(at.x, at.y, box, turn), `${index} in ${box.left},${box.top}`).toEqual({ ring: 'flavour', index })
      }
    }
    // What the old canvas did: the corner taken off a point that was already
    // the disc's own. Away from the corner, that lands nowhere.
    const local = { x: sliceMiddle(9, turn).x - AWAY.left, y: sliceMiddle(9, turn).y - AWAY.top }
    expect(sliceAt(local.x - AWAY.left, local.y - AWAY.top, { ...CORNER, width: AWAY.width, height: AWAY.height }, turn)).toBeNull()
  })

  it('tells the rivet, the families\' ring, the flavours\' ring and the rim apart', () => {
    expect(hitAt(MIDDLE, MIDDLE, 0)).toEqual({ ring: 'hub' })
    const middleOf = (radius: number) => polar(radius, SLICES[20]!.middle)
    const family = SLICES[20]!.familyIndex
    expect(hitAt(middleOf((RADII.hub + RADII.family) / 2).x, middleOf((RADII.hub + RADII.family) / 2).y, 0)).toEqual({ ring: 'family', family })
    expect(hitAt(middleOf((RADII.flavour + RADII.rim) / 2).x, middleOf((RADII.flavour + RADII.rim) / 2).y, 0)).toEqual({ ring: 'rim', family })
    expect(hitAt(VIEW, VIEW, 0)).toBeNull()
  })

  it('reads a slice that stands out from the disc as what lies under it, where the band would be unlifted', () => {
    const index = 20
    const slice = SLICES[index]!
    for (const lift of [LIFT.notch, LIFT.chosen]) {
      // The outer end of the lifted slice: out past the flavours' ring.
      const end = polar(RADII.flavour + lift - 2, slice.middle)
      expect(hitAt(end.x, end.y, 0)).toEqual({ ring: 'rim', family: slice.familyIndex })
      expect(liftedHitAt(end.x, end.y, 0, [{ index, lift }])).toEqual({ ring: 'flavour', index })
    }
    // Nothing lifted, nothing changes; the narrow rings are read as they are drawn.
    const plain = polar((RADII.flavour + RADII.rim) / 2, slice.middle)
    expect(liftedHitAt(plain.x, plain.y, 0, [])).toEqual(hitAt(plain.x, plain.y, 0))
    const narrow = polar((NARROW_RADII.family + NARROW_RADII.flavour) / 2, slice.middle)
    expect(hitAt(narrow.x, narrow.y, 0, NARROW_RADII)).toEqual({ ring: 'flavour', index })
    const band = polar(NARROW_RADII.flavour + 30, slice.middle)
    expect(hitAt(band.x, band.y, 0, NARROW_RADII)).toEqual({ ring: 'rim', family: slice.familyIndex })
  })

  it('lays every family\'s name round the rim no smaller than the smallest text: on the desk, and on a phone in the narrow rings, in every locale', () => {
    const locales = Object.keys(WHEEL_NAMES)
    expect(locales).toHaveLength(14)
    const laid = (radii: WheelRadii, width: number): string[] => locales.flatMap(locale => FAMILIES.flatMap(family => {
      const scale = width / VIEW
      const words = WHEEL_NAMES[locale]![`journal.choice-group.flavour.${family.id}`]!
      const layout = rimLayout(words, family, radii, SMALLEST_PX / scale)
      return layout.size * scale >= SMALLEST_PX - 1e-6 ? [] : [`${locale} ${words} at ${width}: ${(layout.size * scale).toFixed(1)} px`]
    }))
    expect(laid(RADII, DESK_DISC)).toEqual([])
    for (const width of PHONE_DISCS) expect(laid(NARROW_RADII, width)).toEqual([])
    // A long name runs in two lines, split where it breaks: at a space, or
    // after the word that joins a name written without spaces.
    expect(splitInTwo('Coffee & Chocolate')).toEqual(['Coffee &', 'Chocolate'])
    expect(splitInTwo('ハーブとフローラル')).toEqual(['ハーブと', 'フローラル'])
    expect(splitInTwo('Wood')).toBeNull()
    // The letters keep clear of the slice at the notch, which stands out over
    // the band, and of the paper's margin, where the index is.
    // (A line's letters reach 0.39 em to their tops' side and 0.56 em to the
    // other: outward and inward on the clockwise path, the other way back.)
    for (const [radii, least] of [[RADII, 0], [NARROW_RADII, SMALLEST_PX / (359 / VIEW)]] as const) {
      for (const words of ['Herbal & Floral', 'Wood']) {
        const layout = rimLayout(words, FAMILIES[8]!, radii, least)
        for (const radius of layout.clockwise) {
          expect(radius - 0.56 * layout.size).toBeGreaterThan(radii.flavour + LIFT.notch)
          expect(radius + 0.39 * layout.size).toBeLessThan(radii.rim)
        }
        for (const radius of layout.back) {
          expect(radius - 0.39 * layout.size).toBeGreaterThan(radii.flavour + LIFT.notch)
          expect(radius + 0.56 * layout.size).toBeLessThan(radii.rim)
        }
      }
    }
  })
})

// ── its tones ─────────────────────────────────────────────────────────

describe('the wheel\'s tones', () => {
  it('writes every name where it reads, and tells not chosen, under the pointer and chosen apart', () => {
    const paper = huePaper(LOOK)
    for (const family of FAMILIES) {
      const tones = sliceTones(family.id, LOOK)
      expect(contrast(tones.ink, tones.pale), family.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tones.ink, tones.hover), family.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(tones.ink, tones.band), family.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(paper, tones.deep), family.id).toBeGreaterThanOrEqual(4.5)
      expect(contrast(paper, tones.deepHover), family.id).toBeGreaterThanOrEqual(4.5)
      // Under the pointer is a tone of its own, and so is chosen (OKLab x 100):
      // 8 apart at least, the look's least for two marks.
      expect(apart(tones.pale, tones.hover), family.id).toBeGreaterThanOrEqual(8)
      expect(apart(tones.pale, tones.deep), family.id).toBeGreaterThanOrEqual(20)
      expect(apart(tones.deep, tones.deepHover), family.id).toBeGreaterThanOrEqual(8)
    }
  })

  it('lays the foil on a chosen flavour alone, cased in ink that stands apart from every family\'s chosen tones', () => {
    expect(FOIL).toBe(MATERIAL_TINT.brass.bright)
    expect(FOIL).not.toBe(LOOK.gilt)
    expect(FOIL_CASING(LOOK)).toBe(LOOK.inkLoud)
    for (const family of FAMILIES) {
      const tones = sliceTones(family.id, LOOK)
      for (const tone of [tones.deep, tones.deepHover]) {
        expect(apart(FOIL_CASING(LOOK), tone), family.id).toBeGreaterThanOrEqual(8)
        expect(apart(FOIL, tone), family.id).toBeGreaterThanOrEqual(8)
      }
    }
  })
})

// ── the lifted face, by the owner's invariant ─────────────────────────

// Each test makes a whole face (its sixty-three slices, their names, the tags):
// under a loaded machine that alone can take seconds, so the budget is wide.
describe('the lifted face', { timeout: 30_000 }, () => {
  let service: FlavorWheelService
  let face: FlavourWheelFace
  let setDown: Mock<() => void>
  let capture: Mock<(pointerId: number) => void>

  const make = (box: PageBox = AWAY, turn?: number, ask?: (key: string) => string): FlavourWheelFace => {
    const made = new FlavourWheelFace(document, { service, onSetDown: () => setDown(), calm: true, turn, ask })
    document.body.append(made.element)
    made.disc.getBoundingClientRect = () => rectOf(box)
    capture = vi.fn<(pointerId: number) => void>()
    ;(made.disc as unknown as { setPointerCapture: unknown }).setPointerCapture = capture
    return made
  }
  const tap = (at: { x: number; y: number }): void => {
    face.disc.dispatchEvent(pointer('pointerdown', at))
    face.disc.dispatchEvent(pointer('pointerup', at))
  }
  const sliceEl = (index: number): SVGGElement => face.disc.querySelector<SVGGElement>(`.fw-slice[data-index="${index}"]`)!
  const tags = (): HTMLLabelElement[] => [...face.list.querySelectorAll<HTMLLabelElement>('.fw-tag')]
  const station = (): string => face.element.querySelector('.fw-flavour')!.textContent ?? ''
  const css = (): string => [...face.element.querySelectorAll('style')].map(style => style.textContent ?? '').join('\n')
  const sized = (width: number): void => {
    face.disc.getBoundingClientRect = () => rectOf({ left: 8, top: 8, width, height: width })
    face.fit()
  }

  beforeEach(() => {
    service = new FlavorWheelService()
    setDown = vi.fn<() => void>()
    face = make()
  }, 30_000)
  afterEach(() => {
    face.dispose()
    document.body.replaceChildren()
  }, 30_000)

  it('notch: stands an index at three o\'clock, and the station names the flavour under it', () => {
    const pointer = face.disc.querySelector('.fw-notch-pointer')!
    expect(pointer).not.toBeNull()
    const at = face.notch
    expect(sliceEl(at).classList.contains('is-notch')).toBe(true)
    expect(face.disc.querySelectorAll('.fw-slice.is-notch')).toHaveLength(1)
    expect(station()).toBe(service.labelOf(SLICES[at]!.id))
    expect(face.element.querySelector('.fw-family')!.textContent).toBe(service.familyLabelOf(SLICES[at]!.family))
    // What a point just inside the notch falls on is what the station names.
    const inside = pageAt(RADII.flavour - 6, NOTCH_AT)
    expect(face.hitAt(inside.x, inside.y)).toEqual({ ring: 'flavour', index: at })
    // In the paper's margin, out past the band: it covers no name on the rim.
    for (const width of [DESK_DISC, PHONE_DISCS[0]]) {
      sized(width)
      const xs = [...(pointer.getAttribute('d') ?? '').matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(m => Number(m[1]))
      expect(Math.min(...xs), `${width}`).toBeGreaterThan(MIDDLE + face.radii.rim)
      expect(Math.max(...xs)).toBeLessThanOrEqual(VIEW)
    }
  })

  it('notch: writes the name at the notch larger and bolder, at 13 px or more on the desk, for every flavour', () => {
    sized(DESK_DISC)
    const scale = DESK_DISC / VIEW
    expect(css()).toContain('.fw-slice.is-notch .fw-name{font-weight:600}')
    for (const slice of SLICES) {
      face.turnTo(turnFor(slice.index), false)
      const name = face.disc.querySelector<SVGTextElement>(`.fw-slice[data-index="${slice.index}"] .fw-name`)!
      const words = service.labelOf(slice.id)
      const size = Number(name.getAttribute('font-size'))
      expect(name.classList.contains('is-unwritten'), words).toBe(false)
      expect(size * scale, words).toBeGreaterThanOrEqual(SMALLEST_PX)
      expect(size, words).toBeCloseTo(notchNameSize(words), 1)
      expect(notchNameSize(words), words).toBeGreaterThan(nameSize(words) * 1.05)
    }
  })

  it('a press on a slice that stands out lands on that slice: the outer end of the lifted notch slice, and of a chosen one', () => {
    const at = face.notch
    const toggle = vi.spyOn(service, 'toggle')
    const turn = face.turn
    tap(pageAt(RADII.flavour + LIFT.notch - 3, NOTCH_AT))
    expect(toggle).toHaveBeenLastCalledWith(SLICES[at]!.id)
    expect(face.turn).toBe(turn)
    expect(face.notch).toBe(at)
    const other = at + 2
    tap(sliceMiddle(other, face.turn))
    expect(service.isSelected(SLICES[other]!.id)).toBe(true)
    tap(pageAt(RADII.flavour + LIFT.chosen - 2, SLICES[other]!.middle + face.turn))
    expect(service.isSelected(SLICES[other]!.id)).toBe(false)
    expect(face.turn).toBe(turn)
  })

  it('a press while the disc rises (turned and scaled on the page) lands on the slice drawn under it, read through the disc\'s own matrix (W3-R16)', () => {
    // The disc as it stands a moment after it was opened: grown to three
    // quarters, turned back eight degrees, away from the page's corner. The
    // box round it says another place; the matrix says where it is drawn.
    const turned = (-8 * Math.PI) / 180, scale = 0.75
    const matrix = {
      a: scale * Math.cos(turned), b: scale * Math.sin(turned), c: -scale * Math.sin(turned), d: scale * Math.cos(turned),
      e: AWAY.left + 30, f: AWAY.top + 60,
    }
    ;(face.disc as unknown as { getScreenCTM: () => typeof matrix }).getScreenCTM = () => matrix
    const drawnAt = (radius: number, angle: number): { x: number; y: number } => {
      const at = polar(radius, angle)
      return { x: matrix.a * at.x + matrix.c * at.y + matrix.e, y: matrix.b * at.x + matrix.d * at.y + matrix.f }
    }
    const middle = (RADII.family + RADII.flavour) / 2
    for (const index of [3, 17, 29, 41, 58]) {
      const point = drawnAt(middle, SLICES[index]!.middle + face.turn)
      expect(face.hitAt(point.x, point.y)).toEqual({ ring: 'flavour', index })
      tap(point)
      expect(service.isSelected(SLICES[index]!.id)).toBe(true)
    }
    // The family ring and the rivet, as drawn, too.
    const family = FAMILIES[2]!
    expect(face.hitAt(...(Object.values(drawnAt((RADII.hub + RADII.family) / 2, (family.start + family.end) / 2 + face.turn)) as [number, number])))
      .toEqual({ ring: 'family', family: family.index })
    expect(face.hitAt(...(Object.values(drawnAt(RADII.hub / 2, 0)) as [number, number]))).toEqual({ ring: 'hub' })
    // A page with no matrix to read (no layout) reads the box, as before.
    ;(face.disc as unknown as { getScreenCTM: () => null }).getScreenCTM = () => null
    const boxed = sliceMiddle(5, face.turn)
    expect(face.hitAt(boxed.x, boxed.y)).toEqual({ ring: 'flavour', index: 5 })
  })

  it('a press that never ended here does not hold the disc: the next press takes its place, and putting it away lets it go', () => {
    const a = face.notch + 1, b = face.notch + 3
    // A press whose up went somewhere else (off the disc, the window lost).
    face.disc.dispatchEvent(pointer('pointerdown', sliceMiddle(a, face.turn), { pointerId: 1 }))
    face.disc.dispatchEvent(pointer('pointerdown', sliceMiddle(b, face.turn), { pointerId: 2 }))
    face.disc.dispatchEvent(pointer('pointerup', sliceMiddle(b, face.turn), { pointerId: 2 }))
    expect(service.isSelected(SLICES[b]!.id)).toBe(true)
    expect(service.isSelected(SLICES[a]!.id)).toBe(false)
    // A mouse that comes back with its button up was let go: it turns nothing.
    const turn = face.turn
    face.disc.dispatchEvent(pointer('pointerdown', pageAt(250, 40), { pointerId: 1 }))
    face.disc.dispatchEvent(pointer('pointermove', pageAt(250, 80), { pointerId: 1, buttons: 0 }))
    expect(face.turn).toBe(turn)
    expect(capture).not.toHaveBeenCalled()
    // The browser took the pointer back: the press is over.
    face.disc.dispatchEvent(pointer('pointerdown', sliceMiddle(a, face.turn), { pointerId: 3 }))
    face.disc.dispatchEvent(pointer('lostpointercapture', sliceMiddle(a, face.turn), { pointerId: 3 }))
    face.disc.dispatchEvent(pointer('pointerup', sliceMiddle(a, face.turn), { pointerId: 3 }))
    expect(service.isSelected(SLICES[a]!.id)).toBe(false)
    // Put away mid-press, and opened again: the old press is gone.
    face.disc.dispatchEvent(pointer('pointerdown', sliceMiddle(a, face.turn), { pointerId: 4 }))
    void face.setDownTo(null)
    face.reopen()
    face.disc.dispatchEvent(pointer('pointerup', sliceMiddle(a, face.turn), { pointerId: 4 }))
    expect(service.isSelected(SLICES[a]!.id)).toBe(false)
    expect(face.disc.classList.contains('is-turning')).toBe(false)
    // And the next press is heard.
    const toggle = vi.spyOn(service, 'toggle')
    tap(sliceMiddle(face.notch, face.turn))
    expect(toggle).toHaveBeenLastCalledWith(SLICES[face.notch]!.id)
  })

  it('one list: shows one list, the family at the notch\'s, its flavours alone and in order, and follows the notch', () => {
    const check = (): void => {
      const family = FAMILIES[SLICES[face.notch]!.familyIndex]!
      expect(face.element.querySelectorAll('.fw-list')).toHaveLength(1)
      expect(tags().map(tag => tag.dataset['flavour'])).toEqual(SLICES.slice(family.first, family.first + family.count).map(slice => slice.id))
      expect(tags().filter(tag => tag.classList.contains('is-notch')).map(tag => tag.dataset['flavour'])).toEqual([SLICES[face.notch]!.id])
    }
    check()
    face.turnTo(familyTurn(4), false)
    check()
    face.stepBy(-1)
    check()
  })

  it('toggle: the disc and the list choose through the one toggle, the service\'s', () => {
    const toggle = vi.spyOn(service, 'toggle')
    const index = face.notch
    const id = SLICES[index]!.id
    // A press on the disc, with the disc away from the page's corner.
    tap(sliceMiddle(index, face.turn))
    expect(toggle).toHaveBeenLastCalledWith(id)
    expect(service.isSelected(id)).toBe(true)
    expect(sliceEl(index).classList.contains('is-chosen')).toBe(true)
    const tag = tags().find(each => each.dataset['flavour'] === id)!
    expect(tag.querySelector('input')!.checked).toBe(true)
    expect(tag.classList.contains('is-chosen')).toBe(true)
    // The same flavour let go from the list: the disc follows.
    tag.querySelector('input')!.click()
    expect(toggle).toHaveBeenLastCalledWith(id)
    expect(service.isSelected(id)).toBe(false)
    expect(sliceEl(index).classList.contains('is-chosen')).toBe(false)
    expect(toggle).toHaveBeenCalledTimes(2)
  })

  it('capture: a press takes no pointer capture; a drag past the reach takes it once, and turns the disc', () => {
    const at = sliceMiddle(face.notch, face.turn)
    face.disc.dispatchEvent(pointer('pointerdown', at))
    face.disc.dispatchEvent(pointer('pointermove', { x: at.x + DRAG_REACH - 2, y: at.y }))
    expect(capture).not.toHaveBeenCalled()
    face.disc.dispatchEvent(pointer('pointerup', { x: at.x + DRAG_REACH - 2, y: at.y }))
    expect(capture).not.toHaveBeenCalled()
    expect(service.count).toBe(1)
    // A drag, round the middle: captured once, the disc turned, nothing chosen.
    const before = face.turn
    const from = pageAt(250, 60)
    face.disc.dispatchEvent(pointer('pointerdown', from))
    for (const angle of [64, 72, 84, 96]) face.disc.dispatchEvent(pointer('pointermove', pageAt(250, angle)))
    expect(capture).toHaveBeenCalledTimes(1)
    face.disc.dispatchEvent(pointer('pointerup', pageAt(250, 96)))
    expect(face.turn).not.toBeCloseTo(before)
    expect(service.count).toBe(1)
    // Let go, it settles with a flavour square under the notch.
    expect(Math.abs((((face.turn - turnFor(face.notch)) % 360) + 540) % 360 - 180)).toBeLessThan(1e-6)
  })

  it('states: chosen, at the notch and under the pointer are each their own, worn together, and the count is the service\'s', () => {
    const index = face.notch
    const slice = sliceEl(index)
    face.disc.dispatchEvent(pointer('pointermove', sliceMiddle(index, face.turn)))
    expect(slice.classList.contains('is-hover')).toBe(true)
    tap(sliceMiddle(index, face.turn))
    expect([...slice.classList].filter(name => name.startsWith('is-')).sort()).toEqual(['is-chosen', 'is-hover', 'is-notch'])
    // Each worn alone elsewhere.
    tap(sliceMiddle(index + 2, face.turn))
    face.disc.dispatchEvent(pointer('pointermove', sliceMiddle(index + 4, face.turn)))
    expect([...sliceEl(index + 2).classList].filter(name => name.startsWith('is-'))).toEqual(['is-chosen'])
    expect([...sliceEl(index + 4).classList].filter(name => name.startsWith('is-'))).toEqual(['is-hover'])
    // The notch lifts further than chosen.
    expect(LIFT.notch).toBeGreaterThan(LIFT.chosen)
    expect(slice.style.transform).not.toBe(sliceEl(index + 2).style.transform)
    // The count is the service's, on the rivet and in words.
    expect(service.count).toBe(2)
    expect(face.hub.querySelector('.fw-hub')!.textContent).toBe('2')
    expect(face.element.querySelector('.fw-total')!.textContent).toBe(wheelEnglish(WHEEL_KEYS.chosen, { count: 2 }))
    expect(face.disc.querySelectorAll('.fw-slice.is-chosen')).toHaveLength(service.count)
  })

  it('spin: every tick of a scroll wheel turns one flavour, and the notch, the station and the list follow on that tick', () => {
    const start = face.notch
    for (let tick = 1; tick <= 9; tick++) {
      face.disc.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))
      const at = (start + tick) % SLICES.length
      expect(face.notch).toBe(at)
      expect(station()).toBe(service.labelOf(SLICES[at]!.id))
      expect(tags().some(tag => tag.dataset['flavour'] === SLICES[at]!.id)).toBe(true)
    }
    // A finer wheel's small steps add up to one, and back the other way.
    for (let i = 0; i < 2; i++) face.disc.dispatchEvent(new WheelEvent('wheel', { deltaY: -40 }))
    expect(face.notch).toBe((start + 9) % SLICES.length)
    face.disc.dispatchEvent(new WheelEvent('wheel', { deltaY: -(SCROLL_STEP - 80) }))
    expect(face.notch).toBe((start + 8) % SLICES.length)
    const event = new WheelEvent('wheel', { deltaY: 100, cancelable: true })
    face.disc.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('answers the keys: arrows turn, page keys move a family, Space chooses what is at the notch', () => {
    const start = face.notch
    face.disc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(face.notch).toBe(start + 1)
    face.disc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(face.notch).toBe(start)
    face.disc.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(service.isSelected(SLICES[start]!.id)).toBe(true)
    const family = SLICES[face.notch]!.familyIndex
    face.disc.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))
    expect(SLICES[face.notch]!.familyIndex).toBe(family + 1)
    expect(face.disc.getAttribute('role')).toBe('slider')
    expect(face.disc.getAttribute('aria-valuenow')).toBe(String(face.notch + 1))
    expect(face.disc.getAttribute('aria-valuetext')).toContain(service.labelOf(SLICES[face.notch]!.id))
  })

  it('spins a family to the notch when its ring is pressed, and is set down by its rivet', () => {
    const family = FAMILIES[6]!
    const middle = (family.start + family.end) / 2 + face.turn
    tap(pageAt((RADII.hub + RADII.family) / 2, middle))
    expect(SLICES[face.notch]!.family).toBe(family.id)
    expect(service.count).toBe(0)
    face.hub.click()
    expect(setDown).toHaveBeenCalledTimes(1)
  })

  it('sets down by its rivet, which says so in an engraved word, no smaller than the smallest text', () => {
    const cue = face.hub.querySelector('.fw-hub-cue')!
    expect(cue.textContent).toBe(wheelEnglish(WHEEL_KEYS.done))
    expect(cue.getAttribute('aria-hidden')).toBe('true')
    expect(face.hub.getAttribute('aria-label')).toContain(wheelEnglish(WHEEL_KEYS.setDown))
    expect(TYPE.label.size * 16).toBeGreaterThanOrEqual(SMALLEST_PX)
    expect(css()).toMatch(/\.fw-hub-cue\{font:[^;]*0\.8125rem/)
  })

  it('on a phone, gives the band the flavours\' depth and writes every family\'s name on it; on the desk, the printed rings', () => {
    for (const width of PHONE_DISCS) {
      sized(width)
      expect(face.radii).toBe(NARROW_RADII)
      const scale = width / VIEW
      const rims = [...face.disc.querySelectorAll<SVGTextElement>('.fw-rim-name')]
      const families = new Set(rims.map(text => text.dataset['family'] ?? text.getAttribute('data-family')))
      expect(families.size).toBe(FAMILIES.length)
      for (const text of rims) {
        expect(text.classList.contains('is-unwritten'), text.textContent ?? '').toBe(false)
        expect(Number(text.getAttribute('font-size')) * scale, text.textContent ?? '').toBeGreaterThanOrEqual(SMALLEST_PX - 1e-6)
      }
      // The disc is drawn in those rings: a press on the flavours' ring reads as it is drawn.
      const index = face.notch + 3
      const box = { left: 8, top: 8, width, height: width }
      tap(pageAt((NARROW_RADII.family + NARROW_RADII.flavour) / 2, SLICES[index]!.middle + face.turn, box))
      expect(service.isSelected(SLICES[index]!.id)).toBe(true)
      service.toggle(SLICES[index]!.id)
    }
    sized(DESK_DISC)
    expect(face.radii).toBe(RADII)
    expect(face.disc.querySelectorAll('.fw-rim-name.is-unwritten')).toHaveLength(0)
  })

  it('reads every word again when it opens again, or when the hive\'s language changes: the disc, the station, the tags, the rivet', () => {
    face.dispose()
    const said: Record<string, string> = {}
    face = make(AWAY, undefined, key => said[key] ?? key)
    expect(face.hub.querySelector('.fw-hub-cue')!.textContent).toBe('Done')
    said[WHEEL_KEYS.done] = 'Fertig'
    said[WHEEL_KEYS.how] = 'Dreh das Rad.'
    face.reopen()
    expect(face.hub.querySelector('.fw-hub-cue')!.textContent).toBe('Fertig')
    expect(face.element.querySelector('.fw-how')!.textContent).toBe('Dreh das Rad.')
    // The flavours' and the families' names are the wheel's: read again from it.
    vi.spyOn(service, 'labelOf').mockImplementation((id: unknown) => `«${String(id)}»`)
    vi.spyOn(service, 'familyLabelOf').mockImplementation((id: string) => `‹${id}›`)
    face.relabel()
    const at = SLICES[face.notch]!
    expect(station()).toBe(`«${at.id}»`)
    expect(face.element.querySelector('.fw-family')!.textContent).toBe(`‹${at.family}›`)
    expect(tags().map(tag => tag.textContent)).toEqual(tags().map(tag => `«${tag.dataset['flavour']}»`))
    expect(face.disc.querySelector(`.fw-slice[data-index="${at.index}"] .fw-name`)!.textContent).toBe(`«${at.id}»`)
    expect([...face.disc.querySelectorAll('.fw-rim-name')].map(text => text.textContent).join(' ')).toContain(`‹${at.family}›`)
  })

  it('shown at once (the bee), it is drawn once, at its first fit, in the rings for the size it is shown at, and its fibre is laid after the disc is painted (W3-R16)', async () => {
    face.dispose()
    service.toggle('cedar')
    face = new FlavourWheelFace(document, { service, onSetDown: () => setDown(), calm: true, shownAtOnce: true })
    document.body.append(face.element)
    const fibre = (): string => face.element.style.getPropertyValue('--fw-fibre')
    // The disc is laid on its turning plate each time it is drawn.
    const drawn = vi.spyOn(face.disc.querySelector<SVGGElement>('.fw-rot')!, 'replaceChildren')
    // Nothing is drawn while it is made, nor when it opens for the first time.
    expect(face.disc.querySelectorAll('.fw-slice')).toHaveLength(0)
    face.reopen()
    expect(drawn).not.toHaveBeenCalled()
    // Fitted on a phone: drawn once, in the phone's rings, wearing what is chosen.
    sized(PHONE_DISCS[0])
    expect(drawn).toHaveBeenCalledTimes(1)
    expect(face.radii).toBe(NARROW_RADII)
    expect(face.disc.querySelectorAll('.fw-slice')).toHaveLength(SLICES.length)
    expect(face.disc.querySelector('.fw-slice.is-chosen')?.getAttribute('data-index')).toBe(String(SLICES.find(slice => slice.id === 'cedar')!.index))
    sized(PHONE_DISCS[0])
    expect(drawn).toHaveBeenCalledTimes(1)
    // The fibre waits for the frame after the disc is painted.
    expect(fibre()).toBe('none')
    expect(face.disc.querySelector('.fw-fibre')!.getAttribute('href')).toBeNull()
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    expect(fibre()).toMatch(/^url\("data:image\/svg\+xml,/)
    expect(face.disc.querySelector('.fw-fibre')!.getAttribute('href')).toMatch(/^data:image\/svg\+xml,/)
    expect(face.disc.style.getPropertyValue('--fw-fibre')).toBe(fibre())
    // Opened again later, it is drawn again as any face is, and its fibre stays.
    face.reopen()
    expect(drawn).toHaveBeenCalledTimes(2)
    expect(face.disc.querySelectorAll('.fw-slice')).toHaveLength(SLICES.length)
    expect(fibre()).toMatch(/^url\(/)
  })

  it('is a physical thing, not a form: paper tags laid by hand beside the disc, no panel, no rows, no capitals, foil on the chosen alone', () => {
    const text = css()
    // No panel behind the station and its tags; no capitals; no tick.
    expect(text).not.toMatch(/\.fw-scope\{[^}]*background/)
    expect(text).not.toMatch(/text-transform:\s*uppercase/)
    expect(face.element.textContent).not.toMatch(/[✓✔]/)
    // Each tag is the kit's paper tag (kit/parts/tag/tag-page.ts): printed on
    // the wheel's paper with its fibre, its string through a drawn brass eyelet
    // (no hole for a page behind it to read through, W3-R16), die-cut at its
    // leading end, laid a little off straight, never the same way twice in a row.
    expect(text).toContain(TAG_CSS)
    expect(text).toMatch(/\.fw-tag\{[^}]*--hc-tag-paper:var\(--fw-paper\)[^}]*--hc-tag-fibre:var\(--fw-fibre\)/)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag::before\{[^}]*clip-path:polygon/)
    for (const tag of tags()) {
      expect(tag.classList.contains(TAG_CLASS)).toBe(true)
      expect(tag.dataset['mark']).toBe('eyelet')
    }
    expect(text).not.toMatch(/\.fw-tag[^{]*\{[^}]*var\(--pale\)/)
    const tilts = tags().map(tag => parseFloat(tag.style.getPropertyValue('--hc-tag-hang')))
    for (const tilt of tilts) expect(Math.abs(tilt)).toBeGreaterThanOrEqual(1.5)
    for (let k = 1; k < tilts.length; k++) expect(Math.sign(tilts[k]!)).not.toBe(Math.sign(tilts[k - 1]!))
    // Chosen: stamped with the foil and lifted, never flooded with the deep tone.
    expect(text).toMatch(/\.fw-tag\{[^}]*--hc-tag-foil:var\(--fw-foil\)/)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag\[data-chosen=true\]\{[^}]*--hc-tag-rise:-/)
    for (const tag of tags()) expect(tag.dataset['chosen'] === 'true').toBe(tag.classList.contains('is-chosen'))
    expect(text).not.toMatch(/\.fw-tag\.is-chosen\{[^}]*background/)
    // At the notch: the index's own pointer, repeated at its tag; no outline.
    expect(text).toMatch(/\.fw-list li\.is-notch::before\{/)
    expect(text).not.toMatch(/\.fw-tag\.is-notch\{[^}]*(outline|border)/)
    // On the disc the foil is the chosen caps' alone: the index and the rivet wear something else.
    const disc = face.disc.querySelector('style')!.textContent ?? ''
    expect(disc.match(/var\(--fw-foil\)/g)).toHaveLength(1)
    expect(disc).toMatch(/\.fw-cap\{fill:none/)
    expect(disc).toMatch(/\.fw-slice\.is-chosen \.fw-cap\{fill:var\(--fw-foil\);stroke:var\(--journal-ink-loud\)/)
    expect(disc).toMatch(/\.fw-notch-pointer\{fill:var\(--journal-ink-loud\)/)
    expect(disc).toMatch(/\.fw-rivet\{fill:url\(#/)
    expect(face.element.getAttribute('style')).toContain(`--fw-foil:${FOIL}`)
    expect(face.element.getAttribute('style')).toContain(`--fw-edge:${MATERIAL_TINT.paper.edge}`)
  })

  it('throws every shadow right and down from the key light, its geometry the look\'s, no stronger than 0.12', () => {
    const text = css()
    const layers = [...text.matchAll(/(-?[\d.]+)rem (-?[\d.]+)rem (-?[\d.]+)rem(?: (-?[\d.]+)rem)? rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/g)]
    expect(layers.length).toBeGreaterThan(4)
    for (const layer of layers) {
      expect(Number(layer[1]), layer[0]).toBeGreaterThan(0)
      expect(Number(layer[2]), layer[0]).toBeGreaterThan(0)
      expect(Number(layer[5]), layer[0]).toBeLessThanOrEqual(FACE_SHADOW)
    }
    // The lifted disc's is the look's own lifted elevation, held to the cap.
    const lifted = ELEVATION.lifted.map(layer => `${layer.x}rem ${layer.y}rem ${layer.blur}rem ${layer.spread}rem`)
    for (const geometry of lifted) expect(text).toContain(geometry)
  })

  it('writes a name on the disc only where it is no smaller than the smallest text, and every name in the list', () => {
    for (const width of [359, 416, 576, 640]) {
      face.disc.getBoundingClientRect = () => rectOf({ left: 8, top: 8, width, height: width })
      face.fit()
      const scale = width / VIEW
      for (const name of face.disc.querySelectorAll<SVGTextElement>('.fw-name')) {
        const size = Number(name.getAttribute('font-size'))
        expect(name.classList.contains('is-unwritten'), `${width}: ${name.textContent}`).toBe(size * scale < 13)
      }
    }
    // At the narrowest the names leave the disc; at the widest most are on it.
    face.disc.getBoundingClientRect = () => rectOf({ left: 8, top: 8, width: 640, height: 640 })
    face.fit()
    expect(face.written).toBeGreaterThan(SLICES.length / 2)
    expect(nameSize('Zartbitterschokolade')).toBeLessThan(nameSize('Oak'))
  })

  it('draws every colour from the look: a tone per family, nothing of its own', () => {
    const style = face.element.getAttribute('style') ?? ''
    expect(style).toContain(`--journal-plate:${LOOK.plate}`)
    expect(style).toContain(`--fw-paper:${huePaper(LOOK)}`)
    const slice = sliceEl(0)
    const tones = sliceTones(SLICES[0]!.family, LOOK)
    expect(slice.style.getPropertyValue('--pale')).toBe(tones.pale)
    expect(slice.style.getPropertyValue('--deep')).toBe(tones.deep)
    expect(FACE_SHADOW).toBeLessThanOrEqual(0.12)
  })
})

// ── the wheel's bee ───────────────────────────────────────────────────

describe('the wheel\'s bee (wheel/flavor-wheel.drone.ts)', { timeout: 30_000 }, () => {
  let ioc: ReturnType<typeof standInIoc>
  let bus: typeof import('@hypercomb/core').EffectBus
  let service: FlavorWheelService
  const host = (): HTMLElement | null => document.querySelector<HTMLElement>('.hc-flavour-wheel')
  const open = async (selected: string[] = []): Promise<SVGSVGElement> => {
    bus.emitTransient('wheel:open', { profile: { selected } })
    // The layer is up at once; the face in it as soon as it is brought.
    expect(host()?.style.display).toBe('flex')
    await vi.waitFor(() => expect(host()?.querySelector('svg.fw-svg')).not.toBeNull(), { timeout: 20_000 })
    const disc = host()!.querySelector<SVGSVGElement>('svg.fw-svg')!
    disc.getBoundingClientRect = () => rectOf(AWAY)
    ;(disc as unknown as { setPointerCapture: unknown }).setPointerCapture = vi.fn()
    return disc
  }

  beforeAll(async () => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
    const core = await import('@hypercomb/core')
    bus = core.EffectBus
    // Left on the bus by an earlier page: not a request to open.
    bus.emit('wheel:open', { profile: { selected: ['oak'] } })
    await import('../../../wheel/flavor-wheel.drone.js')
    service = ioc.get(WHEEL_SERVICE_KEY) as FlavorWheelService
  }, 30_000)

  afterEach(() => {
    if (service.visible) bus.emitTransient('wheel:close', {})
  })

  it('registers the service and itself, and hears wheel:open from the moment it is made (W1-23.8)', () => {
    expect(ioc.get(WHEEL_BEE_KEY)).toBeDefined()
    expect(service).toBeDefined()
    expect(bus.listens('wheel:open')).toBe(true)
    // The value the bus kept did not open it.
    expect(service.visible).toBe(false)
    expect(host()).toBeNull()
  })

  it('lifts a paper disc with nothing laid over the room, and a shadow no stronger than 0.12 (W1-MS1.14)', async () => {
    await open(['cedar', 'leather'])
    expect(service.visible).toBe(true)
    expect([...service.selected].sort()).toEqual(['cedar', 'leather'])
    const layer = host()!
    expect(document.body.lastElementChild).toBe(layer)
    expect(layer.style.background).toBe('')
    expect(layer.style.backgroundColor).toBe('')
    const css = [...layer.querySelectorAll('style')].map(style => style.textContent ?? '').join('\n')
    const alphas = [...css.matchAll(/rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/g)].map(match => Number(match[1]))
    expect(alphas.length).toBeGreaterThan(0)
    expect(Math.max(...alphas)).toBeLessThanOrEqual(0.12)
    // It fits a 375-wide screen, the disc bounded by the height too, so a
    // short screen keeps the station in reach; centred where it fits and
    // scrolled from its top where it does not.
    expect(css).toMatch(/@media \(max-width:47\.99rem\)[\s\S]*\.fw-disc\{width:min\(calc\(100vw - 1rem\),26rem,calc\(100vh - 20rem\)\)/)
    expect(readFileSync(join(WHEEL_DIR, 'flavor-wheel.drone.ts'), 'utf8')).toMatch(/alignItems: 'safe center', justifyContent: 'safe center'/)
    expect(layer.querySelector('.fw-hub')!.textContent).toBe('2')
  })

  it('takes a press on a flavour with the disc away from the page\'s corner (W1-MS1.1)', async () => {
    const disc = await open()
    const index = 9
    const turn = Number(/rotate\(([-\d.]+)/.exec(disc.querySelector('.fw-rot')!.getAttribute('transform')!)![1])
    const at = sliceMiddle(index, turn)
    disc.dispatchEvent(pointer('pointerdown', at))
    disc.dispatchEvent(pointer('pointerup', at))
    expect(service.isSelected(SLICES[index]!.id)).toBe(true)
  })

  it('is set down by Escape, which goes no further, and the room keeps its keys', async () => {
    await open()
    const after = vi.fn()
    window.addEventListener('keydown', after, true)
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.dispatchEvent(escape)
    window.removeEventListener('keydown', after, true)
    expect(service.visible).toBe(false)
    expect(host()!.style.display).toBe('none')
    expect(after).not.toHaveBeenCalled()
    expect(escape.defaultPrevented).toBe(true)
    // Put away, Escape is the room's again.
    const later = vi.fn()
    window.addEventListener('keydown', later, true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    window.removeEventListener('keydown', later, true)
    expect(later).toHaveBeenCalledTimes(1)
  })

  it('is set down by a press off the disc, and by its rivet', async () => {
    await open()
    const layer = host()!
    layer.dispatchEvent(pointer('pointerdown', { x: 4, y: 4 }))
    layer.click()
    expect(service.visible).toBe(false)
    expect(layer.style.display).toBe('none')
    await open()
    layer.querySelector<HTMLButtonElement>('.fw-hub')!.click()
    expect(service.visible).toBe(false)
    expect(layer.style.display).toBe('none')
  })

  it('a press that began on the disc and ended off it does not set it down', async () => {
    const disc = await open()
    disc.dispatchEvent(pointer('pointerdown', sliceMiddle(3, 0)))
    host()!.click()
    expect(service.visible).toBe(true)
    disc.dispatchEvent(pointer('pointercancel', sliceMiddle(3, 0)))
  })

  it('reads its words again when the hive\'s language changes while it is up', async () => {
    const said: Record<string, string> = {}
    const words = Object.assign(new EventTarget(), {
      locale: 'en',
      t: (key: string) => said[key] ?? key,
      registerTranslations: () => undefined,
    })
    ioc.register('@hypercomb.social/I18n', words)
    try {
      await open()
      const cue = (): string => host()!.querySelector('.fw-hub-cue')!.textContent ?? ''
      expect(cue()).toBe('Done')
      said[WHEEL_KEYS.done] = 'Fertig'
      words.dispatchEvent(new Event('change'))
      expect(cue()).toBe('Fertig')
      bus.emitTransient('wheel:close', {})
      // Put away, it hears the language no more; opened again, it reads afresh.
      said[WHEEL_KEYS.done] = 'Terminé'
      words.dispatchEvent(new Event('change'))
      expect(cue()).toBe('Fertig')
      await open()
      expect(cue()).toBe('Terminé')
    } finally {
      ioc.services.delete('@hypercomb.social/I18n')
    }
  })

  it('is put away by wheel:close, and tells the page what was picked through the service', async () => {
    await open(['cedar'])
    const heard: unknown[] = []
    const stop = bus.on('wheel:selection-changed', profile => { heard.push(profile) })
    heard.length = 0
    service.toggle('oak')
    stop()
    expect(heard).toEqual([{ selected: expect.arrayContaining(['cedar', 'oak']) }])
    bus.emitTransient('wheel:close', {})
    expect(service.visible).toBe(false)
    expect(host()!.style.display).toBe('none')
  })

  // Last: the bee is disposed here.
  it('switched off while the wheel is up, leaves nothing answering: no layer, no keys, no listeners', async () => {
    await open()
    const bee = ioc.get(WHEEL_BEE_KEY) as { markDisposed(): void; face: unknown }
    bee.markDisposed()
    expect(host()).toBeNull()
    expect(bee.face).toBeNull()
    // Escape is the room's again, and the service's change asks it nothing.
    const later = vi.fn()
    window.addEventListener('keydown', later, true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    window.removeEventListener('keydown', later, true)
    expect(later).toHaveBeenCalledTimes(1)
    service.close()
    bus.emitTransient('wheel:open', { profile: { selected: [] } })
    expect(host()).toBeNull()
  })
})

// ── the artifact, made with a lent library that writes down what it was asked ─

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  destroyed = 0
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  addChildAt(child: Node3D, at: number): Node3D { child.removeFromParent(); child.parent = this; this.children.splice(at, 0, child); return child }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: { indices?: ArrayLike<number> } | Record<string, unknown>) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class Texture {
  destroyed = 0
  readonly source: { update?(): void }
  constructor(options: { source: { update?(): void } }) { this.source = options.source; madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class CanvasSource { updates = 0; constructor(readonly options: Record<string, unknown>) {} update(): void { this.updates++ } }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, CanvasSource, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The scene handle as far as the wheel asks. */
function standInScene(over: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>> = {}, held: DecorValue[] = []) {
  const fields: Record<string, unknown> = { anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const watchers = new Set<(word: string) => void>()
  const scene = {
    version: 3,
    word: FLAVOUR_WORD,
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    t: (key: string) => key,
    ask: () => undefined,
    hold: () => undefined,
    enter: () => false,
    back: () => undefined,
    draft: {
      read: (word: string) => (word === FLAVOUR_WORD ? held : []),
      add: () => undefined, remove: () => undefined, set: () => undefined,
      watch: (listener: (word: string) => void) => { watchers.add(listener); return () => { watchers.delete(listener) } },
    },
    keep: () => undefined,
    resource: async () => null,
    watch: () => () => undefined,
  } as unknown as DecorScene
  return { scene, watchers, held }
}

const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const trianglesOf = (made: WheelInstance): number =>
  meshesOf(made.node).reduce((sum, mesh) => sum + (((mesh.geometry.arrays as { indices?: ArrayLike<number> }).indices?.length ?? 0) / 3), 0)
const partOf = (made: WheelInstance, part: string): Mesh3D =>
  meshesOf(made.node).find(mesh => mesh.label === `journal:flavour-wheel:${part}`)!

describe('the flavour wheel, as an artifact', { timeout: 30_000 }, () => {
  beforeEach(() => {
    madeThings = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'ioc')
  })

  it('answers the flavour seal\'s word as a prop, states its schema and its still, and conforms', () => {
    expect(flavourWheelDecor.name).toBe(FLAVOUR_WORD)
    expect(flavourWheelDecor.role).toBe('prop')
    expect(decorRole(flavourWheelDecor)).toBe('prop')
    expect(Object.keys(flavourWheelDecor.schema).sort()).toEqual(['marks', 'turn'])
    expect(decorDefaults(WHEEL_SCHEMA)).toEqual({ turn: Math.round(familyTurn(0)), marks: true })
    expect(flavourWheelDecor.still).toEqual({ at: 0 })
    expect(flavourWheelDecor.labelKey).toBe(WHEEL_KEYS.label)
    expect(flavourWheelDecor.hintKey).toBe(WHEEL_KEYS.hint)
    expect(conformDecor(flavourWheelDecor, flavourWheelFixtures)).toEqual([])
    expect(conformDecor(flavourWheelDecor, flavourWheelFixtures, { context: lent })).toEqual([])
    expect(conformDecor(flavourWheelDecor, flavourWheelFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
  })

  it('opens its line with the seal\'s own word, in every locale, and answers the wheel\'s own list', async () => {
    const locales = shippedLocales(paths.catalogs)
    for (const locale of locales) {
      expect(WORDS[locale]![WHEEL_KEYS.part], locale).toBe(SEAL_WORDS[locale]!['journal.seal.flavour.part'])
    }
    expect(flavourWheelDecor.aspect?.partKey).toBe(WHEEL_KEYS.part)
    expect(flavourWheelDecor.aspect?.part).toBe(SEAL_WORDS['en']!['journal.seal.flavour.part'])
    const answers = await flavourWheelDecor.aspect!.choices()
    expect(answers.map(answer => answer.id)).toEqual(SLICES.map(slice => slice.id))
    expect(wheelAnswers()).toHaveLength(SLICES.length)
  })

  it('a press asks to use it: the scene opens the wheel; it sinks a touch and comes back', () => {
    const made = makeFlavourWheel(lent)
    made.update(0, 1)
    expect(made.tap!(partOf(made, 'face') as never)).toBe('use')
    expect(wheelPressAt(0.05, false)).toBeGreaterThan(0)
    expect(wheelPressAt(5, false)).toBe(0)
    expect(wheelPressAt(0.05, true)).toBe(0)
    made.dispose()
  })

  it('shows the flavours the wheel\'s service holds and the entry holds, and leaves its marks off when asked', () => {
    const ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    const service = new FlavorWheelService()
    ioc.register(WHEEL_SERVICE_KEY, service)
    const { scene, watchers, held } = standInScene({}, ['caramel'])
    const made = makeFlavourWheel({ ...lent, scene })
    expect(made.marked).toEqual(['caramel'])
    service.toggle('cedar')
    expect([...made.marked].sort()).toEqual(['caramel', 'cedar'])
    held.push('almond')
    for (const watcher of watchers) watcher(FLAVOUR_WORD)
    expect([...made.marked].sort()).toEqual(['almond', 'caramel', 'cedar'])
    made.set({ marks: false })
    expect(made.marked).toEqual([])
    made.dispose()
    // Let go, it hears the service no more.
    service.toggle('oak')
    expect(watchers.size).toBe(0)
  })

  it('prints each chosen flavour deep with a foil cap cased in ink, and the rest in their printed tints, stronger than the face\'s', () => {
    const fills: string[] = []
    const strokes: string[] = []
    const ctx = {
      fillStyle: '', strokeStyle: '', lineWidth: 1,
      clearRect() {}, beginPath() {}, arc() {}, closePath() {},
      stroke() { strokes.push(String(this.strokeStyle)) },
      fill() { fills.push(String(this.fillStyle)) },
    }
    paintWheelFace(ctx as never, 512, LOOK, flavour => flavour === 'cedar' || flavour === 'caramel')
    // The foil is the chosen caps' alone, each cased in ink; nothing is in gilt.
    expect(fills.filter(fill => fill === FOIL)).toHaveLength(2)
    expect(strokes.filter(stroke => stroke === FOIL_CASING(LOOK))).toHaveLength(2)
    expect([...fills, ...strokes].filter(colour => colour === LOOK.gilt)).toEqual([])
    // The disc's worn edge is the paper's edge tint, not a gold line.
    expect(strokes.at(-1)).toBe(MATERIAL_TINT.paper.edge)
    expect(PRINTED.band).toBeGreaterThanOrEqual(0.75)
    const cedar = SLICES.find(slice => slice.id === 'cedar')!
    expect(fills).toContain(sliceTones(cedar.family, LOOK).deep)
    expect(fills).toContain(printedTint(cedar.family, LOOK, 'wedge'))
    expect(fills).toContain(printedTint(cedar.family, LOOK, 'band'))
    // Seen across the room, the card's tints stand further from the paper than the lifted face's.
    for (const family of FAMILIES) {
      expect(apart(printedTint(family.id, LOOK, 'wedge'), huePaper(LOOK))).toBeGreaterThan(apart(sliceTones(family.id, LOOK).pale, huePaper(LOOK)))
      expect(apart(sliceTones(family.id, LOOK).deep, printedTint(family.id, LOOK, 'wedge')), family.id).toBeGreaterThanOrEqual(10)
    }
  })

  it('seats its rivet on a darker brass washer that covers the clear centre, and its index is the darker brass', () => {
    // The families' ring is printed from the clear centre's edge out: the washer reaches past it.
    expect(WASHER).toBeGreaterThan((RADII.hub + 4) / RADII.paper)
    const made = makeFlavourWheel(lent)
    const washer = partOf(made, 'washer')
    expect(washer).toBeDefined()
    expect(partOf(made, 'notch').material).toBe(washer.material)
    expect(partOf(made, 'rivet').material).not.toBe(washer.material)
    made.dispose()
  })

  it('turns its disc on its rivet to the turn it is set to, and the notch stays at three o\'clock', () => {
    const made = makeFlavourWheel(lent, { turn: 90 })
    const disc = partOf(made, 'face').parent!
    expect(disc.rotation.z).toBeCloseTo(-Math.PI / 2)
    made.set({ turn: 0 })
    expect(disc.rotation.z).toBeCloseTo(0)
    // The notch is on the card, not the disc: it does not turn.
    expect(partOf(made, 'notch').parent).not.toBe(disc)
    const notch = notchArrays()
    let right = -Infinity
    for (let i = 0; i < notch.positions.length; i += 3) right = Math.max(right, notch.positions[i]!)
    expect(right).toBeGreaterThan(1)
    made.dispose()
  })

  it('rises under the pointer and more when carried, as a seal does, and at once with less motion', () => {
    const { scene } = standInScene()
    const made = makeFlavourWheel({ ...lent, scene })
    const body = partOf(made, 'card').parent!
    made.update(0, 0)
    made.hovered(true)
    made.update(1 / 60, 5)
    expect(made.hand).toBe('hover')
    expect(body.position.z).toBeCloseTo(WHEEL_POSES.hover.lift)
    made.carried(true)
    made.update(1 / 60, 10)
    expect(body.position.z).toBeCloseTo(WHEEL_POSES.carried.lift)
    made.carried(false)
    made.update(1 / 60, 15)
    expect(made.hand).toBe('rest')
    made.dispose()
    const calm = makeFlavourWheel({ ...lent, scene: standInScene({ calm: true }).scene })
    calm.update(0, 0)
    calm.carried(true)
    calm.update(0, 0)
    expect(partOf(calm, 'card').parent!.position.z).toBeCloseTo(WHEEL_POSES.carried.lift)
    calm.dispose()
  })

  it('keeps within the budget at every tier: triangles and pictures', () => {
    for (const tier of TIERS) {
      const made = makeFlavourWheel({ ...lent, scene: standInScene({ tier }).scene })
      expect(trianglesOf(made), tier).toBeLessThan(TRIANGLE_BUDGET)
      expect(made.textureBytes, tier).toBeLessThan(TEXTURE_BUDGET)
      expect(FACE_SIZE[tier]).toBeGreaterThanOrEqual(128)
      made.dispose()
    }
    expect(WHEEL_EXTENT.x).toBeGreaterThan(2)
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const made = makeFlavourWheel(lent)
    made.dispose()
    made.dispose()
    expect(madeThings.length).toBeGreaterThan(0)
    for (const thing of madeThings) expect(thing.destroyed, thing.constructor.name).toBe(1)
  })
})

// ── its bee, and the seal it supersedes ───────────────────────────────

describe('the flavour wheel\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  /** The flavour seal, as the seals' bee offers it (seal.drone.ts), stood in:
   *  the seal itself is never touched. */
  const seal: DecorArtifact = {
    name: FLAVOUR_WORD, label: 'Flavour', role: 'seal', schema: {}, still: { at: 0 },
    make: () => { throw new Error('the seal is not made here') },
  }

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  for (const order of ['the seal first', 'the wheel first'] as const) {
    it(`stands in the flavour seal's place by its role, whichever is offered first (${order})`, async () => {
      const registry = new DecorRegistry()
      if (order === 'the seal first') registry.offer({ name: FLAVOUR_WORD, role: 'seal', load: async () => seal })
      await import('./flavour-wheel.drone.js')
      ioc.register(DECOR_REGISTRY_KEY, registry)
      if (order === 'the wheel first') registry.offer({ name: FLAVOUR_WORD, role: 'seal', load: async () => seal })
      expect(registry.names()).toEqual([FLAVOUR_WORD])
      expect(registry.roleOf(FLAVOUR_WORD)).toBe('prop')
      expect(registry.named(FLAVOUR_WORD)).toBeUndefined()
      const [brought] = await registry.load([FLAVOUR_WORD])
      expect(brought?.name).toBe(FLAVOUR_WORD)
      expect(decorRole(brought!)).toBe('prop')
      expect(brought?.label).toBe(flavourWheelDecor.label)
      expect(registry.named(FLAVOUR_WORD)).toBe(brought)
      // The seal waits behind it, untouched.
      expect(registry.superseded()).toEqual([FLAVOUR_WORD])
    }, 30_000)
  }

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./flavour-wheel.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.FlavourWheelDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its words ─────────────────────────────────────────────────────────

describe('the flavour wheel\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('are every key the wheel says and nothing more, all under journal.flavour-wheel, each locale in its own words', () => {
    const used = [
      ...Object.values(WHEEL_KEYS).filter(key => key !== WHEEL_KEYS.chosen),
      `${WHEEL_KEYS.chosen}.one`, `${WHEEL_KEYS.chosen}.other`,
    ].sort()
    expect([...WHEEL_WORD_KEYS].sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.flavour-wheel.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [WHEEL_KEYS.hint, WHEEL_KEYS.how, WHEEL_KEYS.keys, WHEEL_KEYS.setDown, WHEEL_KEYS.done]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('reads in the participant\'s language where someone has the words, in English where not, and never as a key', () => {
    const japanese = (key: string, params?: Readonly<Record<string, string | number>>): string => {
      const count = params?.['count']
      const text = WORDS['ja']![typeof count === 'number' ? `${key}.${count === 1 ? 'one' : 'other'}` : key]
      return text ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? '')) : key
    }
    expect(wheelWord(WHEEL_KEYS.setDown, undefined, japanese)).toBe(WORDS['ja']![WHEEL_KEYS.setDown])
    expect(wheelWord(WHEEL_KEYS.chosen, { count: 3 }, japanese)).toBe('3つの風味を選択')
    expect(wheelWord(WHEEL_KEYS.chosen, { count: 1 }, key => key)).toBe('1 flavour chosen')
    expect(wheelWord(WHEEL_KEYS.chosen, { count: 4 }, key => key)).toBe('4 flavours chosen')
    expect(wheelWord(WHEEL_KEYS.label, undefined, key => key)).toBe('the flavour wheel')
  })
})

// ── its directory ─────────────────────────────────────────────────────

/** The modules a source runs at load: every value `import`/`export … from`
 *  and every bare `import '…'`. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const namedIn = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the flavour wheel\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['flavour-wheel.drone.ts', 'flavour-wheel-decor.ts', 'flavour-wheel.fixtures.ts', 'flavour-wheel.spec.ts', 'words']) {
      expect(names).toContain(part)
    }
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the wheel\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'flavour-wheel.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../../wheel/flavor-data.js', '../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./flavour-wheel-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const strays = sourcesHere().flatMap(path => namedIn(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const loads = loadedAtLoad(readFileSync(path, 'utf8'))
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
    }
  })

  it('holds no colour of its own, and neither does the wheel\'s bee: every colour is the look\'s', () => {
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = [...sourcesHere().filter(path => !path.endsWith('.spec.ts')), join(WHEEL_DIR, 'flavor-wheel.drone.ts')]
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })

  it('leaves the wheel its own: the wheel\'s bee draws no canvas and lays no dark veil', () => {
    const bee = readFileSync(join(WHEEL_DIR, 'flavor-wheel.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/'))).toEqual([])
    expect(bee).not.toMatch(/backgroundColor|getBoundingClientRect\(\)[\s\S]{0,80}e\.global/)
    // The one ground it ever lays is the look's own paper, and only over a page (W3-R16).
    expect([...bee.matchAll(/\bbackground:\s*([^,}\n]+)/g)].map(match => match[1]!.trim())).toEqual(['LOOK.ground'])
  })
})
