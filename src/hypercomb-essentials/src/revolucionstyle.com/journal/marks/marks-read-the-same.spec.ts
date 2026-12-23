// revolucionstyle.com/journal/marks/marks-read-the-same.spec.ts
//
// W3-R15's proof: ONE ENTRY READS THE SAME IN THE ROOM, ON THE FLAT PAGE AND
// ON THE POST PAGE. The fixture entry's marks and burn time are given to the
// room's own ratings board and timepiece (made, with the libraries lent as
// stand-ins, through the scene's draft as the room gives them), to the flat
// journal's page (through the model functions its mount reads with), and to
// the post page's room card (as its bee builds one). Each is read back as a
// reader sees it: the rows, in order; each row's name; how many pegs stand;
// the words a screen reader hears; and the burn time's figures.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decorDefaults, type DecorContext, type DecorValue } from '../../decor/kit/decor.js'
import type { DecorScene } from '../../decor/kit/scene.js'
import { LOOK } from '../../decor/look/journal-look.js'
import { RATINGS_SCHEMA, makeRatings } from '../../decor/artifacts/ratings/ratings-decor.js'
import { TIMEPIECE_SCHEMA, makeTimepiece } from '../../decor/artifacts/timepiece/timepiece-decor.js'
import DEFAULT_FORM from '../offer/post-form.json'
import { ratingsOf } from '../flat/flat-journal-model.js'
import { flatJournalPage, type FlatSheet } from '../flat/flat-journal-page.js'
import { flatEnglish } from '../flat/flat-journal-words.js'
import { journalPostPage } from '../post/journal-post-page.js'
import { TIMEPIECE_MINUTES_WORD, readout } from './burn-clock.js'
import { MARKS_FIXTURE_ENTRY } from './marks.fixtures.js'
import { markName, markSaying, namedMarks } from './marks-words.js'
import { markRows, ratingDraftWord } from './rating-marks.js'

// ── the libraries, lent as stand-ins (as the artifacts' own specs lend them) ──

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
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
class Geometry3D { constructor(readonly arrays: unknown) {} destroy(): void { /* nothing held */ } }
class PlaneGeometry extends Geometry3D {}
class Made {
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) { this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1 }
  destroy(): void { /* nothing held */ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  hitVolume: unknown
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string; hitVolume?: unknown }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
    this.hitVolume = options.hitVolume
  }
}
class Texture {
  readonly source: { update(): void }
  constructor(readonly options: { source: { update?(): void } }) { this.source = { update: () => options.source.update?.() } }
  destroy(): void { /* nothing held */ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} update(): void { /* nothing drawn */ } }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}
const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The scene as far as the board and the timepiece ask, its draft holding the entry. */
function roomOver(held: Record<string, DecorValue[]>, word: string): DecorScene {
  const words = new Map(Object.entries(held))
  return {
    version: 4, word, anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, pixelsPerUnit: undefined,
    t: (key: string) => key,
    ask: () => undefined, hold: () => undefined, enter: () => false, back: () => undefined,
    draft: {
      read: (asked: string) => words.get(asked) ?? [],
      add: () => undefined, remove: () => undefined,
      set: (asked: string, values: readonly DecorValue[]) => { words.set(asked, [...values]) },
      watch: () => () => undefined,
    },
    keep: () => undefined,
    resource: async () => null,
    watch: () => () => undefined,
  } as unknown as DecorScene
}

const ENTRY = MARKS_FIXTURE_ENTRY
const FORM = DEFAULT_FORM.ratings
const say = (key: string, params?: Record<string, string | number>): string => flatEnglish(key, params)

/** One row as a reader sees it. */
interface Seen { readonly name: string; readonly pegs: number; readonly heard: string }

// ── the three readings ────────────────────────────────────────────────

/** The room: the ratings board and the timepiece, given the entry through the scene's draft. */
function readRoom(): { rows: Seen[]; minutes: number; figures: string } {
  const held: Record<string, DecorValue[]> = { [TIMEPIECE_MINUTES_WORD]: [ENTRY.minutes] }
  for (const [word, mark] of Object.entries(ENTRY.ratings)) held[ratingDraftWord(word)] = [mark]
  const board = makeRatings({ ...lent, scene: roomOver(held, 'ratings') }, decorDefaults(RATINGS_SCHEMA))
  const watch = makeTimepiece({ ...lent, scene: roomOver(held, 'timepiece') }, decorDefaults(TIMEPIECE_SCHEMA), { clock: () => Date.UTC(2026, 11, 18, 20) })
  // What the board says, after its title: one sentence a row, "Draw: 3 of 5".
  const heard = board.spoken.title.split('. ').slice(1)
  const rows = board.rows.map((word, row) => ({ name: markName(word), pegs: board.marks[row] ?? 0, heard: heard[row]! }))
  const reading = { rows, minutes: watch.minutes, figures: /(\d+:\d\d)/.exec(watch.described)?.[1] ?? '' }
  board.dispose()
  watch.dispose()
  return reading
}

/** The flat journal's page, as its mount hands it the entry: to one who may mark it, or to a reader. */
function readFlat(editable: boolean): { rows: Seen[]; figures: string; said: string } {
  const words = markRows(ENTRY.ratings, FORM)
  const all = ratingsOf({ ratings: ENTRY.ratings }, words, word => markName(word, say))
  const sheet: FlatSheet = {
    name: 'Cigar Journal', title: 'A smoke', when: '', cigar: null, text: '', wordsHeld: true, lines: [],
    // A reader is shown only the rows marked (flat-journal-mount.ts `#marks`).
    ratings: editable ? all : all.filter(row => row.mark !== null),
    minutes: ENTRY.minutes, photos: 0, shelf: [], editable,
  }
  const page = flatJournalPage(editable ? { leave: () => undefined, rate: () => undefined, minutes: () => undefined } : { leave: () => undefined }, say)
  document.body.append(page.element)
  page.update({ kind: 'sheet', sheet })
  const rows = [...page.element.querySelectorAll('.hc-jflat-mark-row')].map(row => ({
    name: row.querySelector('.hc-marks-name')!.textContent!,
    pegs: row.querySelectorAll('.hc-marks-hole.is-up').length,
    heard: editable
      ? row.querySelector('[role="radio"][aria-checked="true"]')?.getAttribute('aria-label') ?? markSaying(row.querySelector('.hc-marks-name')!.textContent!, 0)
      : row.querySelector('.hc-marks-quiet')!.textContent!,
  }))
  const reading = {
    rows,
    figures: page.element.querySelector('.hc-marks-watch-figures')!.textContent!,
    said: page.element.querySelector('.hc-marks-watch-said')!.textContent!,
  }
  page.dispose()
  return reading
}

/** The post page's room: the entry as a posted card, built as its bee builds one. */
function readPost(): { rows: { name: string; pegs: number; words: string }[] } {
  const page = journalPostPage({ title: 'Friday at the lounge', onClose: () => undefined, onInput: () => undefined, onPost: () => undefined, onTakeBack: () => undefined })
  document.body.append(page.element)
  const marks = namedMarks(ENTRY.ratings, FORM).filter(row => row.mark > 0).map(({ label, mark }) => ({ label, mark }))
  const card = { member: 'm1', cigar: 'Padrón 1964 Torpedo', by: 'Ana', own: false, answers: [], marks }
  page.setRoom({ tonight: [card], same: { asked: false, cards: [] }, choices: [], note: '', offered: true })
  const rows = [...page.element.querySelectorAll('.hc-jpost-card-facts > div')].map(row => ({
    name: row.querySelector('dt')!.textContent!,
    pegs: row.querySelectorAll('.hc-marks-hole.is-up').length,
    words: row.querySelector('dd')!.textContent!,
  }))
  page.dispose()
  return { rows }
}

describe('one entry reads the same in the room, on the flat page and on the post page', () => {
  beforeEach(() => {
    // jsdom has canvases and no WebGL: the device is asked, and has nothing optional.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })

  it('the marks: the same rows in the same order, the same names, the same pegs standing, the same words heard', () => {
    const room = readRoom()
    // The room's board: the form's rows, in the form's order, whatever order the entry holds them in.
    expect(room.rows).toEqual([
      { name: 'Draw', pegs: 3, heard: 'Draw: 3 of 5' },
      { name: 'Burn', pegs: 5, heard: 'Burn: 5 of 5' },
      { name: 'Construction', pegs: 0, heard: 'Construction: not marked' },
      { name: 'Overall', pegs: 4, heard: 'Overall: 4 of 5' },
    ])
    // The flat page, to one who may mark: every row, as the board shows it.
    expect(readFlat(true).rows).toEqual(room.rows)
    // The flat page, to a reader: the rows marked, as the board shows them.
    const marked = room.rows.filter(row => row.pegs > 0)
    expect(readFlat(false).rows).toEqual(marked)
    // The post page's card: the rows marked, the same pegs, the same marks in figures.
    expect(readPost().rows).toEqual(marked.map(row => ({ name: row.name, pegs: row.pegs, words: `${row.pegs} of 5` })))
  }, 60_000)

  it('the burn time: the same minutes and the same figures on the timepiece and on the flat page\'s watch', () => {
    const room = readRoom()
    const flat = readFlat(true)
    expect(room.minutes).toBe(ENTRY.minutes)
    expect(room.figures).toBe(readout(ENTRY.minutes))
    expect(flat.figures).toBe(room.figures)
    expect(flat.said).toBe('75 minutes')
  }, 60_000)
})
