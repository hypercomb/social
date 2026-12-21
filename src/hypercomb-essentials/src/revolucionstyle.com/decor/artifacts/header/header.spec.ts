// revolucionstyle.com/decor/artifacts/header/header.spec.ts
//
// THE HEADER, AS AN ARTIFACT DIRECTORY (plan 5.1, package W1-25). It states
// what the contract asks and conforms, made and set through every fixture
// with lent libraries that only write down what they were asked; it paints
// the entry's title and date centred, in the room's inks, with nothing cut;
// it is counted behind the smoke so the plume crosses it; its words are the
// page mirror's words; its bee offers the word and brings nothing until
// asked; and nothing in the directory reaches into another artifact or
// writes a colour.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorProps, decorRole, type DecorContext } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK, MOTION, contrast, lookWith, type Look } from '../../look/journal-look.js'
import { textFont } from '../../kit/text-layout.js'
import { HEADER_MEASURE_REM, HEADER_SCHEMA, headerDecor, headerRepaints, headerSharpness, headerTitleInk, readHeaderProps, type HeaderInstance, type HeaderProps } from './header-decor.js'
import { HEADER_FIXTURE_WHEN, headerFixtures } from './header.fixtures.js'
import { HEADER_MIRROR_CLASS, mirrorHeader, unmirrorHeader } from './header-mirror.js'
import { HEADER_KEYS, HEADER_NAME_KEY, HEADER_TITLE_CUT, HEADER_TITLE_MAX, HEADER_WHEN_MAX, headerSpoken, headerTitle, headerWord } from './header-words.js'
import WORDS from './words/words.json'
import JOURNAL_WORDS from '../../../journal/words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/HeaderDecorDrone'

// ── lent libraries that only write down what they were asked ──────────

interface Painted { readonly text: string; readonly x: number; readonly y: number; readonly fill: unknown; readonly font: string; readonly direction: string }

/** A canvas brush for jsdom, which has canvases and no brush: it measures a
 *  letter as half its size wide, and keeps every word it is asked to paint. */
class Brush {
  font = '10px serif'
  letterSpacing = '0px'
  fillStyle: unknown = ''
  textAlign = 'start'
  textBaseline = 'alphabetic'
  direction = 'inherit'
  readonly words: Painted[] = []
  readonly rects: { fill: unknown }[] = []
  readonly #saved: string[] = []
  save(): void { this.#saved.push(this.font) }
  restore(): void { this.font = this.#saved.pop() ?? this.font }
  measureText(text: string): { width: number } {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10)
    return { width: [...text].length * size * 0.5 }
  }
  fillText(text: string, x: number, y: number): void {
    this.words.push({ text, x, y, fill: this.fillStyle, font: this.font, direction: this.direction })
  }
  fillRect(): void { this.rects.push({ fill: this.fillStyle }) }
  createLinearGradient() { return { stops: [] as unknown[], addColorStop(at: number, colour: string) { this.stops.push([at, colour]) } } }
  beginPath(): void {}
  moveTo(): void {}
  lineTo(): void {}
  closePath(): void {}
  fill(): void { this.rects.push({ fill: this.fillStyle }) }
}

let brushes: Brush[] = []
const lastPainting = (): Brush => brushes.filter(brush => brush.words.length).at(-1)!

class Node3D {
  eventMode = 'auto'
  readonly children: Node3D[] = []
  parent: Node3D | null = null
  readonly position = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z } }
  destroyed = 0
  addChild(child: Node3D): void { child.parent = this; this.children.push(child) }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(): void { this.destroyed++ }
}
class Mesh3D extends Node3D {
  readonly geometry: Geometry3D
  readonly material: FlatMaterial
  constructor(options: { geometry: Geometry3D; material: FlatMaterial }) {
    super()
    this.geometry = options.geometry
    this.material = options.material
  }
}
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: { positions: Float32Array; uvs: Float32Array; indices: Uint32Array }) {}
  destroy(): void { this.destroyed++ }
}
class FlatMaterial {
  alpha = 1
  destroyed = 0
  constructor(readonly options: Record<string, unknown>) {}
  destroy(): void { this.destroyed++ }
}
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) {}
  destroy(): void { this.destroyed++ }
}
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} update(): void {} }

const lent = {
  pixi: { Texture, CanvasSource },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, FlatMaterial },
} as unknown as DecorContext

/** The scene handle as far as the header asks: words, the look, the tier,
 *  calm, and being told of a change. */
function standInScene(over: Partial<DecorScene> = {}) {
  const listeners = new Set<() => void>()
  const scene = {
    version: 2, word: 'header', anchor: 'header', level: 0, tier: 'high', calm: false, look: LOOK,
    t: (key: string) => key === HEADER_NAME_KEY ? 'Diario de puros' : key,
    watch: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener) },
    ...over,
  } as unknown as DecorScene
  return { scene, listeners, tell: () => { for (const listener of listeners) listener() } }
}

/** Every header a test made, let go after it so none is left listening. */
const standing: HeaderInstance[] = []

const make = (props?: Partial<HeaderProps>, context: DecorContext = lent): HeaderInstance => {
  const made = headerDecor.make(context, { ...decorDefaults(HEADER_SCHEMA), ...props }) as HeaderInstance
  standing.push(made)
  return made
}

const sheetOf = (made: HeaderInstance): Mesh3D => (made.node as unknown as Node3D).children[0] as Mesh3D

beforeEach(() => {
  brushes = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const brush = new Brush()
    brushes.push(brush)
    return brush as never
  })
})

afterEach(() => {
  for (const made of standing.splice(0)) made.dispose()
  vi.restoreAllMocks()
  document.documentElement.lang = ''
})

// ── the artifact ──────────────────────────────────────────────────────

describe('the header', () => {
  it('states its role, its schema and its still, and conforms with its fixtures', () => {
    expect(headerDecor.name).toBe('header')
    expect(headerDecor.role).toBe('header')
    expect(Object.keys(headerDecor.schema)).toEqual(['title', 'when', 'ink', 'measure'])
    expect(headerDecor.still).toEqual({ at: 0 })
    expect(headerDecor.aspect).toBeUndefined()
    expect(headerDecor.labelKey).toBe(HEADER_KEYS.label)
    expect(headerDecor.hintKey).toBe(HEADER_KEYS.hint)
    expect(conformDecor(headerDecor, headerFixtures)).toEqual([])
  })

  it('is made, stepped, set to every fixture and let go twice, when lent the libraries', () => {
    expect(conformDecor(headerDecor, headerFixtures, { context: lent })).toEqual([])
  })

  it('paints the title and the date, each line in the middle of the sheet', () => {
    document.documentElement.lang = 'en-US'
    const made = make({ title: 'Robusto at dusk', when: HEADER_FIXTURE_WHEN })
    const brush = lastPainting()
    expect(brush.words.map(word => word.text)).toEqual(['Robusto at dusk', made.spoken.date])
    expect(made.spoken.date).toMatch(/December [56], 2026/)
    // Each line set from its left edge, on a whole pixel, its middle in the
    // middle of the sheet: the brush measures a letter as half its size.
    const middleOf = (word: Painted): number => word.x + [...word.text].length * Number(/(\d+(?:\.\d+)?)px/.exec(word.font)![1]) * 0.25
    const middle = middleOf(brush.words[0]!)
    for (const word of brush.words) {
      expect(Number.isInteger(word.x)).toBe(true)
      expect(Math.abs(middleOf(word) - middle)).toBeLessThanOrEqual(1)
    }
    // The words read top to bottom: title, then date.
    expect(brush.words[0]!.y).toBeLessThan(brush.words[1]!.y)
    // The title is the look's header style, in Source Serif 4.
    expect(brush.words[0]!.font).toContain('"Source Serif 4"')
    expect(brush.words[0]!.font).toMatch(/^600 /)
  })

  it('writes in the room\'s inks: loud ink, the date loud too, and red only where the room\'s red holds under its smoke', () => {
    make({ title: 'A', when: HEADER_FIXTURE_WHEN })
    expect(lastPainting().words.map(word => word.fill)).toEqual([LOOK.inkLoud, LOOK.inkLoud])

    make({ title: 'A', ink: 'red' })
    expect(lastPainting().words[0]!.fill).toBe(LOOK.nameRed)
    expect(contrast(LOOK.nameRed, LOOK.smoke)).toBeGreaterThanOrEqual(3)

    // The evening red does not hold under the evening plume: the header stays loud.
    const evening = lookWith(EVENING_LOOK)
    expect(contrast(evening.nameRed, evening.smoke)).toBeLessThan(3)
    expect(headerTitleInk(evening, 'red')).toBe(evening.inkLoud)
    const { scene } = standInScene({ look: evening })
    make({ title: 'A', ink: 'red' }, { ...lent, scene })
    expect(lastPainting().words[0]!.fill).toBe(evening.inkLoud)
  })

  it('keeps the date in the one body ink that holds 4.5:1 under solid smoke', () => {
    expect(contrast(LOOK.inkLoud, LOOK.smoke)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(LOOK.inkLoud, LOOK.ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('says the journal\'s own word when there is no title: the scene\'s word where it has one, its English otherwise', () => {
    expect(make().spoken.title).toBe('Cigar Journal')
    const { scene } = standInScene()
    expect(make({}, { ...lent, scene }).spoken.title).toBe('Diario de puros')
    expect(lastPainting().words.map(word => word.text)).toEqual(['Diario de puros'])
  })

  it('cuts nothing: a long title wraps on as many lines as it needs, and the sheet grows to hold them', () => {
    const short = make({ title: 'Robusto', when: HEADER_FIXTURE_WHEN })
    const title = 'A slow Sunday churchill on the terrace, after the rain, with an old friend from Santiago'
    const long = make({ title, when: HEADER_FIXTURE_WHEN })
    const lines = lastPainting().words.slice(0, -1).map(word => word.text)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe(title)
    expect(long.extent.y).toBeGreaterThan(short.extent.y)
    // No line runs past the measure, and the sheet is as wide as its widest
    // line: a frame fits it to the header's room, so a longer title is drawn
    // smaller, never cut, and a short one sits close to what stands beside it.
    expect(long.extent.x).toBeGreaterThan(short.extent.x)
    expect(long.extent.x).toBeLessThanOrEqual(HEADER_MEASURE_REM + 2)
  })

  it("wraps a title into even lines, as the page's header balanced itself", () => {
    const title = 'The long afternoon robusto and a coffee'
    make({ title })
    const lines = lastPainting().words.map(word => word.text)
    expect(lines.length).toBe(2)
    expect(lines.join(' ')).toBe(title)
    const [first, second] = lines.map(line => [...line!].length)
    expect(Math.abs(first! - second!)).toBeLessThanOrEqual(8)
  })

  it("wraps at a shorter measure when the frame asks for one, as at a phone's width", () => {
    const title = 'Robusto at dusk'
    const wide = make({ title })
    expect(lastPainting().words).toHaveLength(1)
    wide.set!({ measure: 12 })
    expect(lastPainting().words.length).toBeGreaterThan(1)
    expect(lastPainting().words.map(word => word.text).join(' ')).toBe(title)
    expect(wide.extent.x).toBeLessThanOrEqual(12 + 2)
  })

  it('sets a right-to-left title from the right', () => {
    make({ title: 'سيجار بعد الظهر الطويل' })
    expect(lastPainting().words[0]!.direction).toBe('rtl')
  })

  it('is counted behind the room and drawn where it stands, so the smoke is laid over it', () => {
    const sheet = sheetOf(make({ title: 'A' }))
    const z = [...sheet.geometry.arrays.positions].filter((_, i) => i % 3 === 2)
    expect(sheet.position.z).toBeLessThan(-100)
    for (const forward of z) expect(sheet.position.z + forward).toBe(0)
    // See-through, unlit, no fog, and nothing presses it.
    expect(sheet.material.options).toMatchObject({ alphaMode: 'blend', fog: false })
    expect(sheet.material).toBeInstanceOf(FlatMaterial)
    expect(sheet.eventMode).toBe('none')
  })

  it('shows at once when made, and inks new words in over the settle time', () => {
    const made = make({ title: 'First' })
    expect(sheetOf(made).material.alpha).toBe(1)
    made.set!({ title: 'Second' })
    const sheet = sheetOf(made)
    expect(made.spoken.title).toBe('Second')
    expect(sheet.material.alpha).toBe(0)
    made.update(MOTION.settle / 2000, 0)
    expect(sheet.material.alpha).toBeGreaterThan(0)
    expect(sheet.material.alpha).toBeLessThan(1)
    made.update(MOTION.settle / 1000, 0)
    expect(sheet.material.alpha).toBe(1)
  })

  it('cross-fades at the state time with reduced motion', () => {
    const { scene } = standInScene({ calm: true })
    const made = make({ title: 'First' }, { ...lent, scene })
    made.set!({ title: 'Second' })
    made.update(MOTION.state / 1000, 0)
    expect(sheetOf(made).material.alpha).toBe(1)
  })

  it('lets the drawing it replaced go, and changes nothing for a set that changes nothing', () => {
    const made = make({ title: 'First' })
    const first = sheetOf(made)
    const painted = brushes.length
    made.set!({ title: 'First' })
    expect(brushes.length).toBe(painted)
    made.set!({ title: 'Second', when: 'soon' as unknown as number })
    expect(made.spoken.title).toBe('Second')
    expect(made.spoken.date).toBe('')
    expect(first.destroyed).toBe(1)
    expect(first.material.destroyed).toBe(1)
    expect(first.geometry.destroyed).toBe(1)
    expect((made.node as unknown as Node3D).children).toHaveLength(1)
  })

  it('paints again when the room\'s look changes, and stops listening when let go', () => {
    const { scene, listeners, tell } = standInScene()
    const made = make({ title: 'A' }, { ...lent, scene })
    expect(listeners.size).toBe(1)
    ;(scene as { look: Look }).look = lookWith(EVENING_LOOK)
    tell()
    expect(lastPainting().words[0]!.fill).toBe(lookWith(EVENING_LOOK).inkLoud)
    made.dispose()
    made.dispose()
    expect(listeners.size).toBe(0)
    expect((made.node as unknown as Node3D).destroyed).toBe(1)
  })

  it('never leaves an old title up, nor says the journal\'s name, for a title that is long or has a line break', () => {
    const made = make({ title: 'Short' })
    const longer = 'x'.repeat(130)
    made.set!({ title: longer })
    expect(made.spoken.title).toBe(longer)
    expect(lastPainting().words.map(word => word.text).join('')).toBe(longer)

    made.set!({ title: 'Robusto\nat\tdusk' })
    expect(made.spoken.title).toBe('Robusto at dusk')
    expect(lastPainting().words.map(word => word.text).join(' ')).toBe('Robusto at dusk')

    const past = `${'word '.repeat(70)}end`
    made.set!({ title: past })
    expect(made.spoken.title).not.toBe('Robusto at dusk')
    expect(made.spoken.title.endsWith(HEADER_TITLE_CUT)).toBe(true)
    expect(made.spoken.title.length).toBeLessThanOrEqual(HEADER_TITLE_MAX)
    expect(past.startsWith(made.spoken.title.slice(0, -1).trimEnd())).toBe(true)
  })

  it('takes every title a tile can hold, as the scene hands it over, without one refusal', () => {
    for (const raw of ['y'.repeat(HEADER_TITLE_MAX + 1), 'z'.repeat(HEADER_TITLE_MAX), 'one\ntwo', `${'a '.repeat(400)}`, '\u0000\u0007bell']) {
      const read = decorProps(HEADER_SCHEMA, { title: headerTitle(raw) })
      expect(read.refused, JSON.stringify(raw.slice(0, 12))).toEqual([])
      const made = make(read.props)
      expect(made.spoken.title).not.toBe('Cigar Journal')
      made.dispose()
    }
    // Read from a tile as it holds them, not one refused either.
    for (const raw of ['y'.repeat(HEADER_TITLE_MAX * 3), 'one\ntwo', '\u0000\u0007bell', 'tab\there']) {
      const read = readHeaderProps({ title: raw, when: HEADER_FIXTURE_WHEN })
      expect(read.refused, JSON.stringify(raw.slice(0, 12))).toEqual([])
      expect(read.props.title).toBe(headerTitle(raw))
      expect(make(read.props).spoken.title).toBe(headerTitle(raw))
    }
    // Everything else is read as the contract reads it.
    expect(readHeaderProps({ title: 'A', ink: 'blue' }).refused).toEqual([{ field: 'ink', why: 'option' }])
    expect(readHeaderProps('words').refused).toEqual([{ field: '', why: 'document' }])
    expect(readHeaderProps({ title: 7 }).refused).toEqual([{ field: 'title', why: 'kind' }])
    // The contract's own ceiling, and a whole letter at the cut.
    expect(HEADER_SCHEMA.title.max).toBe(240)
    const emoji = headerTitle('🙂'.repeat(200))
    expect(emoji.endsWith(HEADER_TITLE_CUT)).toBe(true)
    expect([...emoji.slice(0, -1)].every(letter => letter === '🙂')).toBe(true)
  })

  it('writes the date again in the reader\'s language when the page\'s language changes', async () => {
    document.documentElement.lang = 'en-US'
    const made = make({ title: 'A', when: HEADER_FIXTURE_WHEN })
    expect(made.spoken.date).toMatch(/December/)
    const painted = brushes.length
    document.documentElement.lang = 'de'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(made.spoken.date).toMatch(/Dezember/)
    expect(brushes.length).toBeGreaterThan(painted)
    expect(lastPainting().words.at(-1)!.text).toBe(made.spoken.date)
    // Let go, it stops listening.
    made.dispose()
    const after = brushes.length
    document.documentElement.lang = 'fr'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(brushes.length).toBe(after)
  })

  it('prefers the scene\'s language, once the handle says one, over the page\'s', () => {
    document.documentElement.lang = 'en-US'
    const { scene } = standInScene({ locale: 'de' } as Partial<DecorScene>)
    expect(make({ title: 'A', when: HEADER_FIXTURE_WHEN }, { ...lent, scene }).spoken.date).toMatch(/Dezember/)
  })

  it('paints its words again at the size it is drawn, and only when that size has moved', () => {
    let scale = 12
    class SeenMesh extends Mesh3D {
      readonly view3d = { resolution: 1, worldToScreen: (at: { x: number; y: number }) => ({ x: at.x * scale, y: at.y * scale }) }
      toGlobal(at: { x: number; y: number; z: number }) { return at }
    }
    const seen = { ...lent, p3d: { ...(lent as unknown as { p3d: object }).p3d, Mesh3D: SeenMesh } } as unknown as DecorContext
    const made = make({ title: 'Robusto', when: HEADER_FIXTURE_WHEN }, seen)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 32).font)
    const wide = made.extent.x
    made.update(0, 0)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 12).font)
    expect(headerSharpness(12, 'high')).toBe(12)
    // Laid out the same whatever it is painted at: the same words, the same
    // lines, the same size to the frame, so painting at the size it is drawn
    // never moves that size.
    expect(made.extent.x).toBe(wide)
    // A fit still moving paints nothing until it has moved a hundredth; once
    // it settles it is painted once more, at exactly the size it stands at.
    const paintings = (): number => brushes.filter(brush => brush.words.length).length
    const painted = paintings()
    scale = 12.05
    made.update(0, 0)
    expect(paintings()).toBe(painted)
    made.update(0, 0)
    expect(paintings()).toBe(painted + 1)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 12.05).font)
    // Settled where it was painted, it paints nothing more.
    made.update(0, 0)
    made.update(0, 0)
    expect(paintings()).toBe(painted + 1)
    scale = 20
    made.update(0, 0)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 20).font)
    // Never sharper than its tier, never coarser than eight pixels to the rem.
    expect(headerSharpness(100, 'high')).toBe(32)
    expect(headerSharpness(100, 'low')).toBe(16)
    expect(headerSharpness(1, 'high')).toBe(8)
    // Exactly the size it is drawn at: a sheet 30 rem wide painted at 13.375
    // and drawn at 13.358 lands half a pixel short at its far edge.
    expect(headerSharpness(13.358, 'high')).toBe(13.358)
    expect(headerRepaints(13.375, 13.358, 30, true)).toBe(true)
    expect(headerRepaints(13.375, 13.358, 30, false)).toBe(false)
    expect(headerRepaints(13.358, 13.3581, 30, true)).toBe(false)
    expect(headerRepaints(12, 20, 30, false)).toBe(true)
    // Painted again while inking in, it keeps how far it had inked.
    made.set!({ title: 'Churchill' })
    made.update(MOTION.settle / 3000, 0)
    const alpha = sheetOf(made).material.alpha
    scale = 30
    made.update(0, 0)
    expect(sheetOf(made).material.alpha).toBe(alpha)
  })

  it('lays each painted pixel on a pixel of the screen, and a still of the scene stands as the header on show does', () => {
    let unsized = false
    const shown = { x: 0, y: 0 }
    class SeenMesh extends Mesh3D {
      get view3d() {
        return unsized
          ? { autoResize: true, width: 256, height: 256, worldToScreen: () => ({ x: 128, y: 128 }) }
          : { resolution: 1, worldToScreen: (at: { x: number; y: number }) => ({ x: 300.3 + at.x * 12, y: 80.6 - at.y * 12 }) }
      }
      toGlobal(at: { x: number; y: number; z: number }) { return { x: at.x + this.position.x, y: at.y + this.position.y, z: at.z } }
    }
    const p3d = { ...(lent as unknown as { p3d: object }).p3d, Mesh3D: SeenMesh, View3D: { defaultOptions: { width: 256, height: 256 } } }
    const context = { ...lent, p3d } as unknown as DecorContext
    const made = make({ title: 'Robusto', when: HEADER_FIXTURE_WHEN }, context)
    made.update(0, 0)
    made.update(0, 0)
    const sheet = sheetOf(made)
    const [left, top] = sheet.geometry.arrays.positions
    const corner = { x: 300.3 + (left! + sheet.position.x) * 12, y: 80.6 - (top! + sheet.position.y) * 12 }
    // To within what a sheet kept in single precision holds.
    expect(corner.x).toBeCloseTo(Math.round(corner.x), 4)
    expect(corner.y).toBeCloseTo(Math.round(corner.y), 4)
    shown.x = sheet.position.x
    shown.y = sheet.position.y

    // The still's own header, lent the same, in a room not drawn yet.
    unsized = true
    const still = make({ title: 'Robusto', when: HEADER_FIXTURE_WHEN }, context)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 32).font)
    still.update(0, 0)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 12).font)
    expect(sheetOf(still).position.x).toBe(shown.x)
    expect(sheetOf(still).position.y).toBe(shown.y)
    // Other words are not stood as the header on show stands.
    const other = make({ title: 'Churchill', when: HEADER_FIXTURE_WHEN }, context)
    other.update(0, 0)
    expect(lastPainting().words[0]!.font).toBe(textFont('header', 32).font)
  })

  it('takes no press, and faces the reader without stirring', () => {
    const made = make()
    expect(made.tap).toBeUndefined()
    expect(made.portable).toBeFalsy()
    expect(made.rest).toEqual({ yaw: 0, pitch: 0, sway: 0 })
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the header\'s words', () => {
  it('has a date only for a time an entry can carry, and writes it for a machine as a day', () => {
    expect(headerSpoken({ title: 'A', when: 0 }).date).toBe('')
    expect(headerSpoken({ title: 'A', when: 1.5 }).date).toBe('')
    expect(headerSpoken({ title: 'A', when: HEADER_WHEN_MAX + 1 }).date).toBe('')
    const spoken = headerSpoken({ title: '  The   long\nafternoon ', when: HEADER_FIXTURE_WHEN }, undefined, 'en-US')
    expect(spoken.title).toBe('The long afternoon')
    expect(spoken.datetime).toMatch(/^2026-12-0[56]$/)
  })

  it('writes the date as the reader\'s language does, and stands a tag it cannot read on the runtime\'s own', () => {
    const de = headerSpoken({ title: 'A', when: HEADER_FIXTURE_WHEN }, undefined, 'de')
    expect(de.date).toMatch(/Dezember 2026/)
    expect(() => headerSpoken({ title: 'A', when: HEADER_FIXTURE_WHEN }, undefined, 'not a tag!')).not.toThrow()
  })

  it('never says a bare key', () => {
    expect(headerWord(HEADER_NAME_KEY, key => key)).toBe('Cigar Journal')
    expect(headerWord('journal.header.unknown')).toBe('journal.header.unknown')
  })

  it('names the journal by the journal\'s own word, never a second spelling of it', () => {
    expect(HEADER_NAME_KEY).toBe('journal.name')
    const journal = JOURNAL_WORDS as Record<string, Record<string, string>>
    const own = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(journal).sort()).toEqual(Object.keys(own).sort())
    for (const [locale, words] of Object.entries(own)) {
      expect(journal[locale]![HEADER_NAME_KEY]?.trim().length, locale).toBeGreaterThan(0)
      // No word of the header's own is the journal's name in another spelling.
      expect(Object.keys(words).some(key => /name|journal$/.test(key.replace('journal.header.', ''))), locale).toBe(false)
    }
    expect(headerWord(HEADER_NAME_KEY)).toBe(journal.en![HEADER_NAME_KEY])
  })

  it('has its fragment in all fourteen locales, every key under journal.header and every text said', () => {
    const fragment = WORDS as Record<string, Record<string, string>>
    expect(Object.keys(fragment).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    const keys = Object.keys(fragment.en!).sort()
    expect(keys).toEqual(Object.values(HEADER_KEYS).sort())
    for (const [locale, words] of Object.entries(fragment)) {
      expect(Object.keys(words).sort(), locale).toEqual(keys)
      for (const key of keys) {
        expect(key.startsWith('journal.header.')).toBe(true)
        expect(words[key]!.trim().length, `${locale} ${key}`).toBeGreaterThan(0)
      }
    }
  })
})

// ── the page's mirror ─────────────────────────────────────────────────

describe('the header in the page', () => {
  it('stands the painted words in the page, out of sight and first, as a heading and a time', () => {
    document.documentElement.lang = 'en-US'
    const host = document.createElement('div')
    host.append(document.createElement('canvas'))
    const made = make({ title: 'The long afternoon robusto', when: HEADER_FIXTURE_WHEN })
    const mirror = mirrorHeader(host, made.spoken)
    expect(host.firstElementChild).toBe(mirror)
    expect(mirror.className).toBe(HEADER_MIRROR_CLASS)
    expect(mirror.querySelector('h1')?.textContent).toBe('The long afternoon robusto')
    expect(mirror.querySelector('time')?.textContent).toBe(made.spoken.date)
    expect(mirror.querySelector('time')?.dateTime).toBe(made.spoken.datetime)
    expect(mirror.style.position).toBe('absolute')
    expect(mirror.style.overflow).toBe('hidden')
    expect(mirror.style.width).toBe('1px')
  })

  it('says a title painted cut in full, and only when it is the title that was painted', () => {
    const host = document.createElement('div')
    const whole = `${'a long evening on the porch '.repeat(12)}and the end`
    const made = make({ title: headerTitle(whole) })
    expect(made.spoken.title.endsWith(HEADER_TITLE_CUT)).toBe(true)
    expect(mirrorHeader(host, made.spoken, whole).querySelector('h1')?.textContent).toBe(whole.replace(/\s+/g, ' ').trim())
    // Someone else's title is not said in place of the painted one.
    expect(mirrorHeader(host, made.spoken, 'another title').querySelector('h1')?.textContent).toBe(made.spoken.title)
    expect(mirrorHeader(host, made.spoken).querySelector('h1')?.textContent).toBe(made.spoken.title)
  })

  it('is brought up to date in place, loses its time with the date, and is taken out', () => {
    const host = document.createElement('div')
    const first = mirrorHeader(host, { title: 'A', date: 'today', datetime: '2026-12-05' })
    const again = mirrorHeader(host, { title: 'B', date: '', datetime: '' })
    expect(again).toBe(first)
    expect(host.querySelectorAll(`.${HEADER_MIRROR_CLASS}`)).toHaveLength(1)
    expect(again.querySelector('h1')?.textContent).toBe('B')
    expect(again.querySelector('time')).toBeNull()
    unmirrorHeader(host)
    unmirrorHeader(host)
    expect(host.querySelector(`.${HEADER_MIRROR_CLASS}`)).toBeNull()
  })
})

// ── its bee ───────────────────────────────────────────────────────────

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

describe('the header\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  // The first import of a bee brings the core with it, which takes a while
  // the first time a worker sees it.
  it('offers the word with its role, and brings the header only when the registry is asked to', { timeout: 60_000 }, async () => {
    await import('./header.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['header'])
    expect(registry.roleOf('header')).toBe('header')
    expect(registry.named('header')).toBeUndefined()

    const [brought] = await registry.load(['header'])
    expect(brought?.name).toBe('header')
    expect(decorRole(brought!)).toBe('header')
    expect(registry.named('header')).toBe(brought)
  })

  it('registers itself, and does nothing when pulsed', { timeout: 60_000 }, async () => {
    const bee = await import('./header.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.HeaderDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

// ── its directory ─────────────────────────────────────────────────────

/** The modules a source runs at load. Type-only imports are left out. */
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

const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

describe('the header\'s directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['header.drone.ts', 'header-decor.ts', 'header.fixtures.ts', 'header.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings the header\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'header.drone.ts'), 'utf8')
    expect(loadedAtLoad(bee).sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./header-decor.js\')')
    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })

  it('writes no colour: every colour is the room\'s look', () => {
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(code, path).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d|\bhsla?\(\s*\d|0x[0-9a-fA-F]{6}\b/)
    }
  })
})
