// revolucionstyle.com/decor/kit/parts/card/card.spec.ts
//
// THE JOURNAL'S ONE CARD (W3-R04): on the page, as the picker drawer deals it
// and the setting chooser lays its rooms on it; and in the room, as a trait
// under its own word.
//
// On the page: a card is a button whose first words are its title, with a
// note pencilled under it, a window for a picture, a lie of its own, and a
// back it turns over to where it has one; it can be chosen; it is handled
// under the pointer; and its sheet goes up once. In the room: the trait
// states what the contract asks and conforms; it is handled, turned over and
// back, made again when its build changes, and let go twice; its words are a
// sound fragment in the fourteen locales; its bee offers its one word as a
// prop and brings nothing until asked; and nothing in the directory holds a
// colour or reaches into an artifact.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, type DecorContext } from '../../decor.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../../journal/words/assemble-words.mjs'
import { lie, LIE } from '../lie.js'
import {
  CARD_CHOSEN, CARD_CLASS, CARD_CSS, CARD_PICTURE_PROPERTY, CARD_SHEET, CARD_TURNED, cardSheet, leanCards, makeCard,
} from './card.js'
import { CARD_POSES, CARD_TURN } from './card-body.js'
import { CARD_MEASURE, cardDecor, makeCard3d } from './card-decor.js'
import { CARD_FACE_PARTS, cardFaceBytes, cardFaceLayout, paintCardFace } from './card-face.js'
import { CARD_KEYS, CARD_SCHEMA, CARD_WORD, cardEnglish, cardWord } from './card-words.js'
import { cardFixtures } from './card.fixtures.js'
import { drawPicture, pictureBlob } from '../../pictures.js'

// The hive's pictures are the spec's to hand over, and a face painted on a
// stand-in canvas is only recorded (a real canvas paints it as it is).
vi.mock('../../pictures.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../pictures.js')>(),
  pictureBlob: vi.fn(async () => null),
  drawPicture: vi.fn(async () => null),
}))
vi.mock('./card-face.js', async importOriginal => {
  const real = await importOriginal<typeof import('./card-face.js')>()
  const painted = (ctx: { fillRect?: unknown }): boolean => typeof ctx.fillRect === 'function'
  return {
    ...real,
    paintCardFace: vi.fn((...args: Parameters<typeof real.paintCardFace>) => painted(args[0]) ? real.paintCardFace(...args) : real.cardFaceLayout(args[1], args[2], !!args[3].window)),
    paintCardBack: vi.fn((...args: Parameters<typeof real.paintCardBack>) => { if (painted(args[0])) real.paintCardBack(...args) }),
  }
})

const here = dirname(fileURLToPath(import.meta.url))
const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words
const BEE_KEY = '@revolucionstyle.com/CardDecorDrone'

// ── on the page ───────────────────────────────────────────────────────

describe('the card on the page', () => {
  afterEach(() => { document.body.replaceChildren() })

  it('is a button whose first words are its title, lying its own way, the same way each time', () => {
    const card = makeCard({ title: 'Robusto' })
    expect(card.element).toBe(card.face)
    expect(card.element.tagName).toBe('BUTTON')
    expect((card.element as HTMLButtonElement).type).toBe('button')
    expect(card.element.classList.contains(CARD_CLASS)).toBe(true)
    expect(card.element.childNodes[0]?.textContent).toBe('Robusto')
    expect(card.element.style.getPropertyValue('--hc-lie')).toBe(`${lie('Robusto', LIE.hand).turn}deg`)
    expect(card.element.style.getPropertyValue('--hc-nudge')).toBe(`${lie('Robusto', LIE.hand).nudge}rem`)
    // Lying by its key, not its words, where it is given one; and in the range asked.
    const keyed = makeCard({ title: 'Robusto', lie: 'robusto-5x50', lieRange: LIE.pile })
    expect(keyed.element.style.getPropertyValue('--hc-lie')).toBe(`${lie('robusto-5x50', LIE.pile).turn}deg`)
    expect(card.element.dataset['size']).toBeUndefined()
    expect(makeCard({ title: 'x', size: 'full' }).element.dataset['size']).toBe('full')
  })

  it('pencils its note under its title, in a part the caller may name', () => {
    const card = makeCard({ title: 'Cava', note: 'others who smoked this', noteClass: 'hc-journal-picker-note' })
    const note = card.element.querySelector(`.${CARD_CLASS}-note`)!
    expect(note.textContent).toBe('others who smoked this')
    expect(note.classList.contains('hc-journal-picker-note')).toBe(true)
    expect(card.element.textContent).toBe('Caváothers who smoked this'.replace('á', 'a'))
    expect(makeCard({ title: 'Cava' }).element.querySelector(`.${CARD_CLASS}-note`)).toBeNull()
  })

  it('opens a window for a picture: laid where one is given, waiting where it is not yet, said by nothing', () => {
    const shown = makeCard({ title: 'Daylight desk', picture: 'data:image/png;base64,AAA' })
    const window = shown.element.querySelector(`.${CARD_CLASS}-window`)!
    expect(shown.window).toBe(window)
    expect(window.getAttribute('aria-hidden')).toBe('true')
    expect(shown.element.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('url("data:image/png;base64,AAA")')
    const waiting = makeCard({ title: 'Evening', picture: null })
    expect(waiting.window).not.toBeNull()
    expect(waiting.element.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('')
    waiting.picture('blob:x')
    expect(waiting.element.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('url("blob:x")')
    waiting.picture(null)
    expect(waiting.element.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('')
    expect(makeCard({ title: 'Bare' }).window).toBeNull()
  })

  it('is chosen and unchosen, by a class the sheet ticks in wax', () => {
    const card = makeCard({ title: 'Medium', chosen: true })
    expect(card.chosen).toBe(true)
    expect(card.element.classList.contains(CARD_CHOSEN)).toBe(true)
    card.choose(false)
    expect(card.chosen).toBe(false)
    expect(card.element.classList.contains(CARD_CHOSEN)).toBe(false)
    expect(CARD_CSS).toMatch(/\.hc-journal-card\.chosen::before\{content:"\\2713"/)
  })

  it('turns over to its back where it has one: the back is hidden from every reader until it is shown', () => {
    const card = makeCard({ title: 'Saturday', back: true })
    expect(card.element).not.toBe(card.face)
    expect(card.element.classList.contains(`${CARD_CLASS}-turn`)).toBe(true)
    const back = card.back!
    expect(back.classList.contains(`${CARD_CLASS}-back`)).toBe(true)
    expect(back.getAttribute('aria-hidden')).toBe('true')
    expect(back.inert).toBe(true)
    card.turn()
    expect(card.turned).toBe(true)
    expect(card.element.classList.contains(CARD_TURNED)).toBe(true)
    expect(back.getAttribute('aria-hidden')).toBeNull()
    expect(back.inert).toBe(false)
    expect(card.face.inert).toBe(true)
    card.turn(false)
    expect(card.turned).toBe(false)
    expect(back.getAttribute('aria-hidden')).toBe('true')
    expect(back.tagName).toBe('BUTTON')
    // A card with no back does not turn.
    const plain = makeCard({ title: 'Plain' })
    expect(plain.back).toBeNull()
    plain.turn(); expect(plain.turned).toBe(false)
    // With less motion asked for, the turn is a fade, never a swing.
    const still = CARD_CSS.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\n/)?.[1] ?? ''
    expect(still).toMatch(/\.hc-journal-card-leaf\{[^}]*transform:none/)
  })

  it('keeps one side pressed across a turn: the focus goes to the side that comes up, and a press on the back turns it face up again', () => {
    const card = makeCard({ title: 'Saturday', back: true })
    document.body.append(card.element)
    // Its surface listens on the card, and a press on either side reaches it.
    card.element.addEventListener('click', () => card.turn())
    card.face.focus()
    expect(document.activeElement).toBe(card.face)
    card.face.click()
    expect(card.turned).toBe(true)
    expect(document.activeElement).toBe(card.back)
    expect(card.back!.inert).toBe(false)
    expect(card.face.inert).toBe(true)
    expect(card.face.getAttribute('aria-hidden')).toBe('true')
    // A back with nothing written on it is called by the card's title.
    expect(card.back!.getAttribute('aria-label')).toBe('Saturday')
    // Enter on the back is its press: it turns face up, and the focus comes with it.
    card.back!.click()
    expect(card.turned).toBe(false)
    expect(document.activeElement).toBe(card.face)
    expect(card.face.inert).toBe(false)
    expect(card.face.hasAttribute('aria-hidden')).toBe(false)
    expect(card.back!.inert).toBe(true)
    // Written on, the back is called by what is written.
    card.back!.textContent = 'smoked with Ana'
    card.turn(true)
    expect(card.back!.hasAttribute('aria-label')).toBe(false)
    // A turn the focus was not on moves nothing.
    const elsewhere = document.createElement('button')
    document.body.append(elsewhere)
    elsewhere.focus()
    card.turn(false)
    expect(document.activeElement).toBe(elsewhere)
    // The side not shown takes no pointer; the back shows a ring of its own.
    expect(CARD_CSS).toContain('.hc-journal-card-turn:not(.is-turned) .hc-journal-card-back{pointer-events:none}')
    expect(CARD_CSS).toMatch(/\n\.hc-journal-card-back:focus-visible\{[^}]*outline:/)
  })

  it('leans toward the pointer, a mouse only, and lies down when pressed', () => {
    const list = document.createElement('div')
    const card = makeCard({ title: 'Lean' }).face
    list.append(card)
    document.body.append(list)
    const stop = leanCards(list)
    card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40, x: 0, y: 0, toJSON: () => ({}) })
    Object.defineProperty(card, 'offsetWidth', { configurable: true, value: 100 })
    const pointer = (name: string, x: number, y: number, kind = 'mouse'): void => {
      const event = new MouseEvent(name, { bubbles: true, clientX: x, clientY: y })
      Object.defineProperty(event, 'pointerType', { value: kind })
      card.dispatchEvent(event)
    }
    pointer('pointermove', 100, 0)
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('6.00deg')
    pointer('pointerdown', 100, 0)
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('')
    pointer('pointermove', 100, 0, 'touch')
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('')
    stop()
    pointer('pointermove', 100, 0)
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('')
  })

  it('puts its sheet up once, wherever it is asked to', () => {
    const host = document.createElement('div')
    cardSheet(host)
    cardSheet(host)
    const sheets = host.querySelectorAll(`style[data-journal-sheet="${CARD_SHEET}"]`)
    expect(sheets).toHaveLength(1)
    expect(sheets[0]!.textContent).toBe(CARD_CSS)
  })

  it('is pressed at least 2.75rem each way, sizes its words in rem, and never cuts one off', () => {
    expect(CARD_CSS).toMatch(/\n\.hc-journal-card\{[^}]*min-height:2\.75rem;min-width:2\.75rem/)
    const sizes = [...CARD_CSS.matchAll(/ (\d*\.?\d+)rem\//g)].map(m => Number(m[1]))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.8125)
    expect(CARD_CSS).not.toMatch(/text-overflow|line-clamp|font-size:[\d.]+(?:px|em)/)
  })
})

// ── in the room ───────────────────────────────────────────────────────

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  destroyed = false
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { return this.addChildAt(child, this.children.length) }
  addChildAt(child: Node3D, at: number): Node3D {
    child.removeFromParent()
    child.parent = this
    this.children.splice(at, 0, child)
    return child
  }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed = true
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
let released = 0
interface Arrays { readonly positions: Float32Array; readonly normals: Float32Array; readonly uvs: Float32Array }
class Geometry3D {
  readonly triangles: number = 0
  constructor(readonly arrays?: Arrays) {}
  destroy(): void { released++ }
}
class PlaneGeometry extends Geometry3D { override readonly triangles = 2; constructor(readonly options: Record<string, unknown> = {}) { super() } }
class CubeGeometry extends Geometry3D { override readonly triangles = 12; constructor(readonly options: Record<string, unknown> = {}) { super() } }
class Made {
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    this.label = typeof options['label'] === 'string' ? options['label'] : ''
  }
  destroy(): void { released++ }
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
  }
}
class BufferImageSource {
  updated = 0
  constructor(readonly options: { width: number; height: number; resource: Uint8Array }) {}
  resource?: Uint8Array
  update(): void { this.updated++ }
}
class CanvasSource {
  updated = 0
  constructor(readonly options: { resource: HTMLCanvasElement }) {}
  update(): void { this.updated++ }
}
class Texture {
  readonly source: BufferImageSource | CanvasSource
  constructor(options: { source: BufferImageSource | CanvasSource }) { this.source = options.source }
  destroy(): void { released++ }
}
class Matrix {
  a = 1; d = 1
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, CubeGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

const meshesOf = (node: Node3D): Mesh3D[] =>
  node.children.flatMap(child => [...(child instanceof Mesh3D ? [child] : []), ...meshesOf(child)])
const faceOf = (node: unknown, which: 'face' | 'back'): Mesh3D | undefined =>
  meshesOf(node as Node3D).find(mesh => mesh.material.label === `journal:${CARD_WORD}:${which}`)
/** What rises, tips and turns: the stock and its faces. */
const bodyOf = (node: unknown): Node3D => faceOf(node, 'face')!.parent!

describe('the card in the room', () => {
  beforeEach(() => {
    released = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('states what the contract asks: its word, a prop, its schema, a still, and its words in its own fragment', () => {
    expect(cardDecor.name).toBe('card')
    expect(cardDecor.role).toBe('prop')
    expect(cardDecor.schema).toBe(CARD_SCHEMA)
    expect(cardDecor.still).toEqual({ at: 0 })
    expect(cardDecor.labelKey).toBe(CARD_KEYS.label)
    expect(cardDecor.label).toBe('Card')
    expect(cardDecor.hintKey).toBe(CARD_KEYS.hint)
    expect(Object.keys(CARD_SCHEMA).sort()).toEqual(['back', 'chosen', 'note', 'picture', 'size', 'title'])
    expect(CARD_SCHEMA.picture.kind).toBe('signature')
  })

  it('conforms, with and without the libraries, for every fixture', () => {
    expect(conformDecor(cardDecor, cardFixtures)).toEqual([])
    expect(conformDecor(cardDecor, cardFixtures, { context: lent })).toEqual([])
  }, 60_000)

  it('is the stock and its face, with a back where it has one, and two shadows behind', () => {
    const card = makeCard3d(lent, { title: 'Robusto' })
    expect(faceOf(card.node, 'face')).toBeDefined()
    expect(faceOf(card.node, 'back')).toBeDefined()
    expect(meshesOf(card.node as unknown as Node3D).some(mesh => mesh.geometry instanceof CubeGeometry)).toBe(true)
    // Each side is the kit's flat piece: the face toward the viewer, the back
    // away, its picture turned left for right so it reads true turned over.
    const face = (faceOf(card.node, 'face')!.geometry as Geometry3D).arrays!
    const back = (faceOf(card.node, 'back')!.geometry as Geometry3D).arrays!
    expect(face.normals[2]).toBe(1)
    expect(back.normals[2]).toBe(-1)
    expect(faceOf(card.node, 'back')!.rotation.y).toBe(0)
    expect(face.positions[2]).toBeGreaterThan(0)
    expect(back.positions[2]).toBeLessThan(0)
    // The corner at the left (x < 0), top: u 0 on the face, u 1 on the back.
    expect(face.positions[0]).toBeLessThan(0); expect(face.uvs[0]).toBe(0); expect(face.uvs[1]).toBe(0)
    expect(back.positions[0]).toBeLessThan(0); expect(back.uvs[0]).toBe(1); expect(back.uvs[1]).toBe(0)
    const plain = makeCard3d(lent, { title: 'Plain', back: false })
    expect(faceOf(plain.node, 'back')).toBeUndefined()
    // Its size is its build: each as large as asked, the room card's proportion.
    for (const size of ['hand', 'small', 'full'] as const) {
      const made = makeCard3d(lent, { size })
      const measure = CARD_MEASURE[size]
      const positions = (faceOf(made.node, 'face')!.geometry as Geometry3D).arrays!.positions
      expect(positions[3]! - positions[0]!).toBeCloseTo(measure.width)
      expect(positions[1]! - positions[7]!).toBeCloseTo(measure.height)
      expect(measure.height / measure.width).toBeCloseTo(2.1 / 1.6, 2)
      expect(made.extent.x).toBeGreaterThan(measure.width)
      made.dispose()
    }
    card.dispose(); plain.dispose()
  })

  it('rises under the hand, higher carried, and lies down again', () => {
    const card = makeCard3d(lent, { title: 'Robusto' })
    const body = bodyOf(card.node)
    card.update(0, 0)
    expect(body.position.z).toBeCloseTo(0)
    card.hovered(true)
    card.update(1, 1)
    expect(card.hand).toBe('hover')
    expect(body.position.z).toBeCloseTo(CARD_POSES.hover.lift, 2)
    expect(body.scale.x).toBeCloseTo(CARD_POSES.hover.grow, 2)
    card.carried(true)
    card.update(1, 2)
    expect(card.hand).toBe('carried')
    expect(body.position.z).toBeCloseTo(CARD_POSES.carried.lift, 2)
    // Carried, the pointer leaving does not set it down.
    card.hovered(false)
    expect(card.hand).toBe('carried')
    card.carried(false)
    card.update(1, 3)
    expect(card.hand).toBe('rest')
    expect(body.position.z).toBeCloseTo(0, 2)
    card.dispose()
  })

  it('turns over on a press where it has a back, and back face up on the next; the keys turn it too', () => {
    const card = makeCard3d(lent, { title: 'Robusto' })
    const body = bodyOf(card.node)
    const [act] = card.acts!
    expect(act!.key).toBe(CARD_KEYS.turn)
    expect(act!.ready!()).toBe(true)
    card.tap!(body as never)
    expect(card.turned).toBe(true)
    card.update(2, 2)
    expect(body.rotation.y).toBeCloseTo(CARD_TURN)
    expect(act!.key).toBe(CARD_KEYS.faceUp)
    act!.run()
    expect(card.turned).toBe(false)
    card.update(2, 4)
    expect(body.rotation.y).toBeCloseTo(0)
    // A card with no back only sinks under a press.
    const plain = makeCard3d(lent, { back: false })
    plain.tap!(bodyOf(plain.node) as never)
    expect(plain.turned).toBe(false)
    expect(plain.acts![0]!.ready!()).toBe(false)
    card.dispose(); plain.dispose()
  })

  it('with less motion asked for, is in its pose and turned at once', () => {
    const scene = { calm: true, tier: 'low', look: undefined, watch: () => () => undefined } as never
    const card = makeCard3d({ ...lent, scene }, { title: 'Calm' })
    const body = bodyOf(card.node)
    card.hovered(true)
    expect(body.position.z).toBeCloseTo(CARD_POSES.hover.lift)
    card.tap!(body as never)
    expect(body.rotation.y).toBeCloseTo(CARD_TURN)
    card.dispose()
  })

  it('says what is written on it, and repaints its face when its words change, without being made again', () => {
    const card = makeCard3d(lent, { title: 'Robusto', note: '5 by 50' })
    expect(card.spoken.title).toBe('Robusto. 5 by 50')
    // A blank card is said in the participant's language: the scene's word where it has one.
    expect(makeCard3d(lent).spoken.title).toBe(cardWord(CARD_KEYS.label))
    const said = { calm: false, tier: 'low', look: undefined, watch: () => () => undefined, t: (key: string) => key === CARD_KEYS.label ? 'Tarjeta' : key } as never
    expect(makeCard3d({ ...lent, scene: said }).spoken.title).toBe('Tarjeta')
    const face = faceOf(card.node, 'face')!
    const source = (face.material.options['baseColorTexture'] as Texture).source as BufferImageSource
    card.set!({ title: 'Corona' })
    expect(source.updated).toBe(1)
    expect(faceOf(card.node, 'face')).toBe(face)
    expect(card.showing.title).toBe('Corona')
    // A new size is a new build, in the same node, face up.
    card.tap!(bodyOf(card.node) as never)
    card.set!({ size: 'hand' })
    expect(faceOf(card.node, 'face')).not.toBe(face)
    expect(card.turned).toBe(false)
    expect((card.node as unknown as Node3D).children).toHaveLength(1)
    card.dispose()
  })

  it('never shows the picture of a signature it was named before: made again or repainted for a new one, its window waits', async () => {
    const SHOWN = 'a'.repeat(64), OTHER = 'b'.repeat(64)
    const drawn = Object.assign(document.createElement('canvas'), { width: 8, height: 6 })
    vi.mocked(pictureBlob).mockImplementation(async (_context, sig) => (sig === SHOWN ? new Blob(['picture']) : null))
    vi.mocked(drawPicture).mockResolvedValue(drawn)
    // A canvas to paint on, so the face is painted with what it shows.
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation((() => ({ clearRect: () => undefined })) as never)
    const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise(done => setTimeout(done, 0)) }
    const shownNow = (): unknown => vi.mocked(paintCardFace).mock.lastCall?.[3].picture ?? null
    try {
      const card = makeCard3d(lent, { title: 'Robusto', picture: SHOWN, back: false })
      await settle()
      expect(shownNow()).toBe(drawn)
      // Made again (a new size) for a signature the hive does not hold.
      card.set!({ size: 'hand', picture: OTHER })
      expect(shownNow()).toBeNull()
      await settle()
      expect(shownNow()).toBeNull()
      // Repainted only (the same build) for one it does not hold.
      card.set!({ picture: SHOWN })
      await settle()
      expect(shownNow()).toBe(drawn)
      card.set!({ picture: OTHER })
      expect(shownNow()).toBeNull()
      // A new size for the same picture keeps it.
      card.set!({ picture: SHOWN })
      await settle()
      card.set!({ size: 'full' })
      expect(shownNow()).toBe(drawn)
      card.dispose()
    } finally {
      vi.mocked(pictureBlob).mockReset().mockResolvedValue(null)
      vi.mocked(drawPicture).mockReset().mockResolvedValue(null)
    }
  })

  it('is let go whole, and twice is safe', () => {
    const card = makeCard3d(lent, { title: 'Robusto' })
    card.dispose()
    expect((card.node as unknown as Node3D).destroyed).toBe(true)
    const after = released
    expect(after).toBeGreaterThan(0)
    card.dispose()
    expect(released).toBe(after)
  })

  it('lays its face out with a window above its words where it has a picture, and paints the same as numbers where no canvas can be had', () => {
    const layout = cardFaceLayout(320, 420, true)
    expect(layout.window!.y).toBe(layout.margin)
    expect(layout.words.y).toBeGreaterThan(layout.window!.y + layout.window!.h)
    expect(layout.window!.h).toBe(Math.round(420 * CARD_FACE_PARTS.window))
    expect(cardFaceLayout(320, 420, false).window).toBeNull()
    const bytes = cardFaceBytes(32, 42, true, false)
    expect(bytes).toHaveLength(32 * 42 * 4)
    const at = (x: number, y: number): string => [...bytes.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 3)].join(',')
    const window = cardFaceLayout(32, 42, true).window!
    expect(at(window.x + 1, window.y + 1)).not.toBe(at(0, 0))
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the card\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the card uses, and nothing more, all under journal.card', () => {
    const used = Object.values(CARD_KEYS).sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.card.')).toBe(true)
    for (const locale of locales) for (const key of used) expect(WORDS[locale]![key], `${locale} ${key}`).toBeTruthy()
  })
})

// ── its bee ───────────────────────────────────────────────────────────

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

describe('the card\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers its one word as a prop, and brings the card only when the registry is asked to', async () => {
    await import('./card.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.names()).toEqual(['card'])
    expect(registry.roleOf('card')).toBe('prop')
    expect(registry.named('card')).toBeUndefined()
    const [brought] = await registry.load(['card'])
    expect(brought?.name).toBe('card')
    expect(registry.named('card')).toBe(brought)
    expect(ioc.get(BEE_KEY)).toBeDefined()
  }, 30_000)

  it('imports at load only the drone base and the contract', () => {
    const source = readFileSync(join(here, 'card.drone.ts'), 'utf8')
    const loaded = [...source.matchAll(/^import (?!type)[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1])
    expect(loaded.sort()).toEqual(['../../decor.js', '@hypercomb/core'])
  })
})

// ── its directory ─────────────────────────────────────────────────────

describe('the card\'s directory', () => {
  const sources = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))

  it('holds no colour: every colour is the look\'s (transparent is no colour)', () => {
    const COLOUR = /#[0-9a-f]{3,8}\b|\brgba?\(\s*\d|\bhsla?\(|\b(?:white|black)\b(?=\s*[;,)}'"])/i
    for (const file of sources) {
      const code = readFileSync(join(here, file), 'utf8').split('\n').filter(line => !/^\s*(\/\/|\/?\*)/.test(line)).join('\n')
      expect(COLOUR.test(code), file).toBe(false)
    }
  })

  it('reaches into no artifact: a part imports parts, the kit and the look only', () => {
    for (const file of sources) {
      const code = readFileSync(join(here, file), 'utf8')
      expect(code, file).not.toMatch(/from '[^']*\/artifacts\//)
      expect(code, file).not.toMatch(/from '[^']*\/(?:scene|stage|settings)\//)
    }
  })
})
