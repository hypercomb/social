// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DecorDraft } from '../../kit/scene.js'
import { JournalPages, type PagesEntries, type PagesRoom, type PagesThing } from './journal-pages.js'
import { forgetStanding } from './pages-keep.js'
import { CHOOSING_ATTRIBUTE } from './pages-sheet.js'
import { PagesSmoke, smokeSpots, type PagesSmokeMade, type PagesSmokeStage } from './pages-smoke.js'
import { THROUGH_BURN_KEY, throughAlong, throughAim, type ThroughLies, type ThroughPlace, type ThroughShown, type ThroughView } from './pages-through.js'
import { THROUGH_ATTRIBUTE, THROUGH_FOOT, THROUGH_HELD } from './pages-through-sheet.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }

/** The band has a size, as it has wherever its sheet gives it one. And the journal screen, where a test gives it a surface: it says a viewport only on a surface that has a size. */
let tall = 135
let surface: readonly [number, number] | null = null
beforeEach(() => {
  tall = 135
  surface = null
  forgetStanding()
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? tall : this.className === 'hc-journal-screen' && surface ? surface[1] : 0 })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 390 : this.className === 'hc-journal-screen' && surface ? surface[0] : 0 })
})
let pages: JournalPages | null = null
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren(); vi.restoreAllMocks() })

class Stage implements PagesSmokeStage {
  onLost: (() => void) | null = null
  readonly spots = new Map<string, unknown>()
  resting = false
  disposed = 0
  spot(name: string, spot: unknown): void { this.spots.set(name, spot) }
  aside(name: string): void { this.spots.delete(name) }
  rest(resting: boolean): void { this.resting = resting }
  apart = 0
  pace(apart: number): void { this.apart = apart }
  dispose(): void { this.disposed++ }
}

function stand(more: Partial<PagesRoom> = {}, making?: () => Promise<PagesSmokeMade | null>) {
  const host = document.createElement('div')
  document.body.append(host)
  const stage = new Stage()
  const at = { words: '', draft: null as DecorDraft | null, made: 0 }
  const thing = (name: string, called: string, names = false): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => [] })
  const things = [thing('cigar', 'Cigar', true), thing('strength', 'Strength'), thing('pairing', 'Pairing')]
  const room: PagesRoom = {
    host, ready: Promise.resolve(), things: () => things, aids: () => [], words: () => at.words,
    write: words => { at.words = words; pages?.changed() }, open: () => {}, choose: () => {}, writes: true, leaves: false,
    others: { near: true, read: async () => ({ entries: [], missing: false }) },
    smoke: async (_band, draft) => {
      at.made++
      at.draft = draft
      if (making) return making()
      return { stage, name: 'cigar', called: 'a lit cigar', beside: { name: 'pairing', told: told => !!told.get('pairing')?.length } }
    },
    ...more,
  }
  pages = new JournalPages(room)
  return { host, stage, at, room, read: (word: string) => at.draft!.read(word) }
}
const band = (): HTMLElement | null => document.querySelector('.hc-journal-pages-smoke')
const turn = (by: 1 | -1): void => document.querySelector<HTMLElement>(`.hc-journal-pages-turn[data-by="${by}"]`)!.click()

const entries = (reads: Record<string, Promise<{ words: string; held?: ReadonlyMap<string, readonly string[]> } | null>>): PagesEntries => ({
  list: async () => Object.keys(reads).map((name, at) => ({ entry: ['journal', name], title: name, when: 9 - at, posted: false, open: false })),
  read: async entry => { const one = await reads[entry.at(-1)!]!; return one && { marks: null, pictures: [], picture: async () => null, ...one } },
  open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
})

describe('the cigar over the pages', () => {
  it('stands between the tabs and the strip, one stage made once the pages are up', async () => {
    const { at, stage } = stand()
    expect(band()!.previousElementSibling!.className).toBe('hc-journal-pages-top')
    expect(band()!.nextElementSibling!.className).toBe('hc-journal-pages-body')
    expect(at.made, 'never before the page is read').toBe(0)
    await settle()
    expect(at.made).toBe(1)
    expect([...stage.spots.keys()]).toEqual(['cigar'])
    expect(band()!.getAttribute('role')).toBe('group')
    expect(band()!.getAttribute('aria-label')).toBe('a lit cigar')
  })

  it('takes on an answer the moment it is given, and lets it go the moment it is taken off', async () => {
    const { room, stage, read } = stand()
    await settle()
    room.write('Robusto\nStrength: Full\nPairing: Tea')
    expect([read('strength'), read('pairing')]).toEqual([['Full'], ['Tea']])
    expect([...stage.spots.keys()]).toEqual(['cigar', 'pairing'])
    expect(band()!.getAttribute('aria-label')).toBe('a lit cigar, Full, Tea')
    room.write('Robusto\nStrength: Full')
    expect(read('pairing')).toEqual([])
    expect([...stage.spots.keys()], 'the drink is taken away').toEqual(['cigar'])
  })

  it('is each entry\u2019s own as the strip is turned; the last one stays while the next is read', async () => {
    let come: (one: { words: string }) => void = () => {}
    const { read, at } = stand({ entries: entries({
      one: Promise.resolve({ words: 'One\nStrength: Mild', held: new Map([['brand', ['padron']]]) }),
      two: new Promise(done => { come = done }),
      lost: Promise.resolve(null),
    }) })
    at.words = 'Now\nStrength: Full'
    await settle(); pages!.changed()
    expect(read('strength')).toEqual(['Full'])
    turn(1); expect(read('strength')).toEqual(['Full'])
    turn(1); await settle()
    expect([read('strength'), read('brand')]).toEqual([['Mild'], ['padron']])
    turn(1); await settle()
    expect(read('strength'), 'still being read').toEqual(['Mild'])
    come({ words: 'Two\nStrength: Medium' }); await settle()
    expect([read('strength'), read('brand')]).toEqual([['Medium'], []])
    turn(1); await settle()
    expect(read('strength'), 'one that could not be read is the plain cigar').toEqual([])
    turn(-1); expect(read('strength')).toEqual(['Medium'])
    expect(at.made, 'nothing was made again').toBe(1)
  })

  it('is the plain cigar where there is no entry', async () => {
    const waits = stand({ waiting: { read: async () => ({ state: 'open', page: 'a.example', until: 0, closed: 0, entries: [{ title: 'Ana', when: 1, words: 'Ana\nStrength: Mild', marks: null }] }) } as never })
    waits.at.words = 'Now\nStrength: Full'
    await settle()
    document.querySelector<HTMLElement>('[data-view="waiting"]')!.click(); await settle()
    expect(waits.read('strength')).toEqual([])
    document.querySelector<HTMLElement>('.hc-journal-pages-entry-read')!.click()
    expect(waits.read('strength'), 'one opened to be read').toEqual(['Mild'])
  })

  it('takes no room where it cannot be made', async () => {
    stand({}, async () => null); await settle()
    expect(band()).toBeNull()
    pages!.drop()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    stand({}, async () => { throw new Error('no 3D here') }); await settle()
    expect(band()).toBeNull()
    pages!.drop()
    stand({ smoke: undefined }); await settle()
    expect(band()).toBeNull()
  })

  it('makes nothing on a surface too short for it', async () => {
    tall = 0
    const { at } = stand(); await settle()
    expect(at.made).toBe(0)
  })

  it('goes when its context is lost for good', async () => {
    const { stage } = stand(); await settle()
    stage.onLost!()
    expect(band()).toBeNull()
    expect(document.querySelector('.hc-journal-pages-strip')).toBeTruthy()
  })

  it('draws while a picker is up, nothing while it is covered, and again after', async () => {
    const { stage, host } = stand(); await settle()
    expect(stage.resting).toBe(false)
    host.setAttribute(CHOOSING_ATTRIBUTE, ''); await settle()
    expect(stage.resting, 'a picker stands under it').toBe(false)
    host.removeAttribute(CHOOSING_ATTRIBUTE); await settle()
    expect(stage.resting).toBe(false)
    host.style.visibility = 'hidden'; await settle()
    expect(stage.resting, 'a level over the pages, or the wall').toBe(true)
    host.style.visibility = ''; await settle()
    expect(stage.resting).toBe(false)
    pages!.edit(); await settle()
    expect(stage.resting, 'the page is written on').toBe(true)
    pages!.back(); await settle()
    expect(stage.resting).toBe(false)
  })

  it('rests under a picker that lies over the whole band, and not under one that leaves some of it seen', async () => {
    const { stage, host } = stand(); await settle()
    vi.useFakeTimers()
    try {
      const picker = document.createElement('div')
      document.body.append(picker)
      vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 844))
      vi.spyOn(band()!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 57, 390, 135))
      vi.spyOn(picker, 'getBoundingClientRect').mockReturnValue(new DOMRect(6, 20, 370, 370))
      const over = (at: (x: number) => Element): void => { document.elementFromPoint = x => at(x) }
      host.setAttribute(CHOOSING_ATTRIBUTE, '')
      over(x => x < 100 ? band()! : picker)
      await vi.advanceTimersByTimeAsync(1000)
      expect(stage.resting, 'an end of it is seen').toBe(false)
      over(() => picker)
      await vi.advanceTimersByTimeAsync(1000)
      expect(stage.resting).toBe(true)
      host.removeAttribute(CHOOSING_ATTRIBUTE)
      await vi.advanceTimersByTimeAsync(0)
      expect(stage.resting, 'put away').toBe(false)
    } finally { vi.useRealTimers(); delete (document as { elementFromPoint?: unknown }).elementFromPoint }
  })

  it('is drawn half as often once it has been left alone, and every frame again when it is told something', async () => {
    vi.useFakeTimers()
    try {
      const { room, stage } = stand()
      await vi.advanceTimersByTimeAsync(100)
      expect(stage.apart).toBe(0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(stage.apart).toBeCloseTo(1 / 30)
      room.write('Robusto\nStrength: Full')
      expect(stage.apart).toBe(0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(stage.apart).toBeCloseTo(1 / 30)
      // Close up is the journal screen's viewport now (D-59), and a screen says a viewport only on a surface with a size: this one is a phone's.
      surface = [390, 844]
      pages!.comeNear()
      expect(band()!.hasAttribute(THROUGH_ATTRIBUTE), 'it stands in the viewport').toBe(true)
      await vi.advanceTimersByTimeAsync(9000)
      expect(stage.apart, 'close up it is watched').toBe(0)
      // And left alone again once the screen is gone.
      pages!.back()
      await vi.advanceTimersByTimeAsync(9000)
      expect(band()!.hasAttribute(THROUGH_ATTRIBUTE)).toBe(false)
      expect(stage.apart).toBeCloseTo(1 / 30)
    } finally { vi.useRealTimers() }
  })

  it('waits for the strip to come to rest before it is another entry\u2019s', async () => {
    const { at, read } = stand({ entries: entries({ one: Promise.resolve({ words: 'One\nStrength: Mild' }) }) })
    at.words = 'Now\nStrength: Full'
    await settle(); pages!.changed()
    turn(1); await settle()
    const strip = document.querySelector<HTMLElement>('.hc-journal-pages-strip')!
    for (const [n, leaf] of [...strip.children].entries()) Object.defineProperty(leaf, 'offsetLeft', { value: n * 390 })
    strip.scrollLeft = 390
    turn(1); await settle()
    expect(read('strength'), 'on its way').toEqual(['Full'])
    strip.dispatchEvent(new Event('scroll'))
    expect(read('strength')).toEqual(['Full'])
    strip.dispatchEvent(new Event('scrollend'))
    expect(read('strength')).toEqual(['Mild'])
    // A browser that never says it ended is found still.
    strip.scrollLeft = 780
    turn(-1); expect(read('strength')).toEqual(['Mild'])
    await new Promise(done => setTimeout(done, 200))
    expect(read('strength')).toEqual(['Full'])
  })

  it('lets go of everything when the pages are taken down, made or still being made', async () => {
    const { stage } = stand(); await settle()
    pages!.drop(); pages!.drop()
    expect([stage.disposed, band()]).toEqual([1, null])
    let come: (made: PagesSmokeMade) => void = () => {}
    stand({}, () => new Promise(done => { come = done })); await settle()
    pages!.drop()
    const late = new Stage()
    come({ stage: late, name: 'cigar', called: '' }); await settle()
    expect(late.disposed).toBe(1)
  })
})

describe('where they stand on the band', () => {
  it('keeps both on it, side by side, on a phone and on a wide surface', () => {
    for (const [width, height] of [[320, 120], [390, 135], [1440, 192]] as const) {
      const alone = smokeSpots({ width, height }, false), two = smokeSpots({ width, height }, true)
      expect(alone.beside).toBeNull()
      expect(alone.main.x).toBeCloseTo(width / 2)
      const from = two.main.x - two.main.width / 2, to = two.beside!.x + two.beside!.width / 2
      // Clear of the edges, where the band fades out.
      expect(from).toBeGreaterThanOrEqual(12)
      expect(to).toBeLessThanOrEqual(width - 12)
      expect(two.beside!.x - two.beside!.width / 2).toBeGreaterThanOrEqual(two.main.x + two.main.width / 2 - 1e-6)
    }
  })
})

// ── seen through the journal screen's viewport (D-59) ─────────────────────

/** A stage that keeps how it was asked to face what stands on it. */
class Facing extends Stage {
  readonly faced: unknown[][] = []
  face(...how: unknown[]): boolean { this.faced.push(how); return true }
}
/** A robusto as its artifact lays it: head at -x, foot at +x. */
const LIES: ThroughLies = {
  head: -5.4, foot: 5.4, thick: 1.98, whole: 12.4, rest: { yaw: 0.5, pitch: 0.2 },
  places: {
    wrapper: { at: { x: 0.6, y: 0.03, z: 0.8 }, turn: { yaw: 0.1, pitch: 0.18 }, across: 3.8 },
    burn: { at: { x: 3.6, y: 0.18, z: 0.9 }, turn: { yaw: 0.2, pitch: 0.12 }, across: 4.4 },
  },
}
/** The viewport a phone's screen says: a box across the top, the whole cigar low in it. Here the screen's surface starts 24 pixels down the window. */
const viewOf = (shown: ThroughShown | null = null, more: Partial<ThroughView> = {}): ThroughView => ({
  box: { x: 0, y: 24, width: 390, height: 152 }, whole: { box: { x: 16, y: 104, width: 358, height: 64 }, lies: 'across', foot: 'left' }, opened: false, shown, beside: null, ...more,
})
const shownOf = (word: string): ThroughShown => ({ key: word, name: word, word, third: null, at: null })

function through(lies: (() => ThroughLies | null) | null = () => LIES, making?: () => Promise<PagesSmokeMade | null>) {
  const room = document.createElement('div'), leaves = document.createElement('div'), place = document.createElement('div')
  document.body.append(room, place)
  room.append(leaves)
  const stage = new Facing()
  const made: PagesSmokeMade = { stage, name: 'cigar', called: 'a lit cigar', beside: { name: 'pairing', told: told => !!told.get('pairing')?.length }, ...(lies ? { lies } : {}) }
  const smoke = new PagesSmoke(room, leaves, making ?? (async () => made), { label: called => called, near: 'See it close up' })
  const after = document.createElement('div')
  leaves.append(smoke.node, after)
  smoke.begin()
  return { smoke, stage, made, leaves, place, after }
}

describe('the band, seen through the journal screen\u2019s viewport', () => {
  it('waits for the screen\u2019s place, then lies there on the viewport\u2019s box: the same node, its room among the pages kept', async () => {
    const { smoke, leaves, place, after } = through(); await settle()
    const node = smoke.node
    let into: HTMLElement | null = null
    const way = smoke.through(() => into)
    // The screen says its first viewport while it is still being made: there is nowhere to stand yet.
    way.show(viewOf())
    expect([smoke.seen, node.parentElement === leaves]).toEqual([false, true])
    into = place
    smoke.refit()
    expect(smoke.seen).toBe(true)
    expect(smoke.node, 'never a second band').toBe(node)
    expect(document.querySelectorAll('.hc-journal-pages-smoke')).toHaveLength(1)
    expect(node.parentElement).toBe(place)
    expect(node.hasAttribute(THROUGH_ATTRIBUTE)).toBe(true)
    expect([node.style.left, node.style.top, node.style.width, node.style.height]).toEqual(['0px', '24px', '390px', '152px'])
    // What keeps its room stands where it stood, so nothing under the screen moves.
    const held = leaves.querySelector<HTMLElement>(`.${THROUGH_HELD}`)!
    expect(held.nextElementSibling).toBe(after)
    expect(leaves.style.getPropertyValue(THROUGH_FOOT)).toBe('176px')
    // The press that opens it is the screen's while it lies there.
    expect(way.opener.hidden).toBe(true)
  })

  it('faces what stands there with a place worked out for that box, in the band\u2019s own pixels, at once the first time', async () => {
    const { smoke, stage, place } = through(); await settle()
    stage.faced.length = 0
    const way = smoke.through(() => place)
    way.show(viewOf())
    expect(stage.faced).toHaveLength(1)
    const [name, key, within, at, now] = stage.faced[0]!
    const aim = throughAim({ ...viewOf(), box: { x: 0, y: 0, width: 390, height: 152 }, whole: { box: { x: 16, y: 80, width: 358, height: 64 }, lies: 'across', foot: 'left' } }, LIES, 'left')
    expect(name).toBe('cigar')
    expect(key).toBe(aim.key)
    // The band lies on the box: what the screen said in the window's pixels is said to the stage in the band's.
    expect(within).toEqual({ x: 16, y: 80, width: 358, height: 64 })
    expect(at).toEqual(aim.place)
    expect(now, 'no glide from where it stood in the band').toBe(true)
    // The same viewport again faces nothing again: the stage is not asked every time the band is looked at.
    smoke.refit(); way.show(viewOf())
    expect(stage.faced).toHaveLength(1)
    // Another thing shown is another place, and this time it moves there.
    way.show(viewOf(shownOf('wrapper')))
    expect(stage.faced).toHaveLength(2)
    expect(stage.faced[1]![1]).not.toBe(aim.key)
    expect((stage.faced[1]![3] as { at: { x: number } }).at.x).toBeCloseTo(0.6, 9)
    expect(stage.faced[1]![4]).toBe(false)
    // The box moved (the surface was turned): it is laid again and faced at once.
    way.show(viewOf(shownOf('wrapper'), { box: { x: 0, y: 0, width: 844, height: 120 }, whole: { box: { x: 40, y: 40, width: 760, height: 60 }, lies: 'across', foot: 'left' } }))
    expect(smoke.node.style.width).toBe('844px')
    expect(stage.faced.at(-1)![4]).toBe(true)
  })

  it('keeps the drink aside, and brings it forward only when it is what is shown and the entry tells one', async () => {
    const { smoke, stage, place } = through(); await settle()
    smoke.show(new Map([['pairing', ['Whiskey']]]))
    expect(stage.spots.has('pairing'), 'in the band it stands beside').toBe(true)
    const way = smoke.through(() => place)
    way.show(viewOf())
    expect(stage.spots.has('pairing')).toBe(false)
    way.show(viewOf(shownOf('pairing')))
    expect(stage.spots.has('pairing')).toBe(true)
    const spot = stage.spots.get('pairing') as { x: number; y: number; width: number }
    expect(spot.x).toBeGreaterThan(0); expect(spot.x).toBeLessThan(390)
    expect(spot.y).toBeGreaterThan(0); expect(spot.y).toBeLessThan(152)
    way.show(viewOf(shownOf('wrapper')))
    expect(stage.spots.has('pairing')).toBe(false)
    // An entry that tells no drink has none to bring forward.
    smoke.show(new Map())
    way.show(viewOf(shownOf('pairing')))
    expect(stage.spots.has('pairing')).toBe(false)
  })

  it('says where a thing is along the cigar from how it lies, and nothing where it cannot say', async () => {
    const { smoke, place } = through(); await settle()
    const way = smoke.through(() => place)
    expect(way.where(shownOf('burn'))).toEqual(throughAlong(LIES, shownOf('burn')))
    expect(way.where(shownOf('burn'))).not.toBeNull()
    document.body.replaceChildren()
    const plain = through(null); await settle()
    const other = plain.smoke.through(() => plain.place)
    expect(other.where(shownOf('burn'))).toBeNull()
    // What cannot say how it lies is still turned to its own place for the word, in the box.
    other.show(viewOf(shownOf('burn')))
    expect(plain.stage.faced.at(-1)).toEqual(['cigar', 'burn', { x: 0, y: 0, width: 390, height: 152 }, null, true])
    plain.smoke.drop()
  })

  it('is put back where it stood when the screen goes: the same node, nothing of the box left on it', async () => {
    const { smoke, stage, leaves, place, after } = through(); await settle()
    const node = smoke.node
    const way = smoke.through(() => place)
    way.show(viewOf(shownOf('wrapper')))
    stage.faced.length = 0
    way.show(null)
    expect(smoke.seen).toBe(false)
    expect(node.parentElement).toBe(leaves)
    expect(node.nextElementSibling).toBe(after)
    expect(leaves.querySelector(`.${THROUGH_HELD}`)).toBeNull()
    expect(node.hasAttribute(THROUGH_ATTRIBUTE)).toBe(false)
    expect([node.style.left, node.style.top, node.style.width, node.style.height]).toEqual(['', '', '', ''])
    expect(leaves.style.getPropertyValue(THROUGH_FOOT)).toBe('')
    expect(place.childElementCount).toBe(0)
    // It stands as it does in the band, at once: no place handed, no word.
    expect(stage.faced).toEqual([['cigar', null, undefined, null, true]])
    expect(way.opener.hidden).toBe(false)
    // And is not looked at again on the screen's behalf.
    vi.useFakeTimers()
    try { await vi.advanceTimersByTimeAsync(2000) } finally { vi.useRealTimers() }
    expect(stage.faced).toHaveLength(1)
  })

  it('follows a stage that is made only after the screen is up', async () => {
    let come: (made: PagesSmokeMade) => void = () => {}
    const late = new Facing()
    const { smoke, place } = through(() => LIES, () => new Promise(done => { come = done })); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf())
    expect(smoke.seen, 'the band lies on the box all the same').toBe(true)
    expect(late.faced).toHaveLength(0)
    vi.useFakeTimers()
    try {
      come({ stage: late, name: 'cigar', called: 'a lit cigar', lies: () => LIES })
      await vi.advanceTimersByTimeAsync(600)
    } finally { vi.useRealTimers() }
    expect(late.faced.length).toBeGreaterThan(0)
    expect(late.faced.at(-1)![3]).not.toBeNull()
    expect(late.faced.at(-1)![2]).toEqual({ x: 16, y: 80, width: 358, height: 64 })
  })

  it('leaves nothing behind when the pages are taken down while it is seen', async () => {
    const { smoke, stage, leaves, place } = through(); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf())
    smoke.drop()
    expect(stage.disposed).toBe(1)
    expect(leaves.querySelector(`.${THROUGH_HELD}`)).toBeNull()
    stage.faced.length = 0
    way.show(viewOf(shownOf('wrapper')))
    expect(stage.faced).toHaveLength(0)
    vi.useFakeTimers()
    try { await vi.advanceTimersByTimeAsync(2000) } finally { vi.useRealTimers() }
    expect(stage.faced).toHaveLength(0)
  })
})

describe('the band, at a place of the smoke (the timeline)', () => {
  /** A longer cigar, saying how it burns: lit at 7.5, at its last at 1, now burned to 3.6 with its ash to 6. */
  const BURNS: ThroughLies = { ...LIES, head: -7.8, foot: 6, whole: 15.6, burn: { at: 3.6, lights: 7.5, ends: 1, smokes: 0.4 } }
  const at = (t: number, settled: boolean, more: Partial<ThroughPlace> = {}): ThroughView => viewOf(null, { place: { t, burnt: t * 0.4, settled, ...more } })
  const turn = (faced: unknown[]): { key: string; x: number; now: boolean } => ({ key: faced[1] as string, x: (faced[3] as { at: { x: number } }).at.x, now: faced[4] as boolean })

  it('follows a hand where it goes, by the same turn, and travels to a place it is settled on, by another', async () => {
    const { smoke, stage, place } = through(() => BURNS); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf())
    stage.faced.length = 0
    // A thumb comes down on the rail: it sets off for where the thumb is.
    way.show(at(0.7, false))
    const first = turn(stage.faced.at(-1)!)
    expect(first.key.startsWith(THROUGH_BURN_KEY)).toBe(true)
    expect(first.now).toBe(false)
    // The thumb moves: the very same turn again with another place, which a stage follows with no move of its own.
    way.show(at(0.8, false)); way.show(at(0.9, false))
    expect(stage.faced).toHaveLength(3)
    expect(stage.faced.map(one => turn(one).key)).toEqual([first.key, first.key, first.key])
    expect(turn(stage.faced[2]!).x).toBeLessThan(turn(stage.faced[1]!).x)
    expect(stage.faced.every(one => one[4] === false)).toBe(true)
    // It lies still: settled there, which is another turn, travelled to.
    way.show(at(0.9, true))
    const settled = turn(stage.faced.at(-1)!)
    expect(settled.key).not.toBe(first.key)
    expect(settled.now).toBe(false)
    // The same settled place said again asks the stage nothing.
    const asked = stage.faced.length
    way.show(at(0.9, true))
    expect(stage.faced).toHaveLength(asked)
    // Named by a key or a press: each settled place is travelled to.
    way.show(at(0.75, true))
    expect(turn(stage.faced.at(-1)!).key).not.toBe(settled.key)
    expect(turn(stage.faced.at(-1)!).now).toBe(false)
    // The next thumb sets off from there, and is then followed again.
    way.show(at(0.8, false))
    const again = turn(stage.faced.at(-1)!)
    way.show(at(0.85, false))
    expect(turn(stage.faced.at(-1)!).key).toBe(again.key)
    expect(new Set([first.key, settled.key, again.key]).size).toBe(3)
  })

  it('cuts to a place it is told to hold still at, and goes back to the whole of it when the place is given up', async () => {
    const { smoke, stage, place } = through(() => BURNS); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf())
    const whole = stage.faced.at(-1)!
    way.show(at(0.6, true, { still: true }))
    expect(turn(stage.faced.at(-1)!).now).toBe(true)
    way.show(viewOf())
    expect(stage.faced.at(-1)!.slice(0, 4)).toEqual(whole.slice(0, 4))
    expect(stage.faced.at(-1)![4]).toBe(false)
  })

  it('told the entry while it stands in the viewport, is faced as it lies in that same moment', async () => {
    let lies = BURNS
    const { smoke, stage, place } = through(() => lies); await settle()
    const way = smoke.through(() => place)
    way.show(at(0.8, true))
    const asked = stage.faced.length
    // The cigar burns to the place as it is told: its line stands a hair off where the hand left it.
    lies = { ...BURNS, foot: 4.6, burn: { ...BURNS.burn!, at: 7.5 + (1 - 7.5) * 0.81 } }
    smoke.show(new Map([['minutes', [60]]]))
    expect(stage.faced.length).toBe(asked + 1)
    expect(turn(stage.faced.at(-1)!).x).not.toBe(turn(stage.faced[asked - 1]!).x)
  })

  it('at rest asks the stage exactly what it always did, whether or not what stands there says how it burns', async () => {
    const plain = through(); await settle()
    const burns = through(() => ({ ...LIES, burn: BURNS.burn! })); await settle()
    for (const one of [plain, burns]) {
      const way = one.smoke.through(() => one.place)
      one.stage.faced.length = 0
      way.show(viewOf()); way.show(viewOf(shownOf('wrapper'))); way.show(viewOf())
    }
    expect(burns.stage.faced).toEqual(plain.stage.faced)
  })
})

// ── under what the screen opens over the viewport (the bar's cover) ───────

describe('the band, while the screen has something of its own over the viewport', () => {
  /** The band as it is laid: where it hangs, everything said on it but whether it is seen, and its box. */
  const laid = (node: HTMLElement): unknown => ({
    parent: node.parentElement,
    before: node.previousElementSibling,
    said: [...node.attributes].filter(one => one.name !== 'style').map(one => `${one.name}=${one.value}`),
    box: node.style.cssText.replace(/\s*visibility:\s*hidden;?/, '').trim(),
  })
  /** The stage is also asked how densely to draw: each time it is, the band was laid. */
  const dense = (stage: PagesSmokeStage): unknown[] => {
    const asked: unknown[] = []
    stage.sharp = most => { asked.push(most) }
    return asked
  }

  it('is out of sight as it lies: nothing taken out, nothing laid or faced again, and what stands in it rests', async () => {
    const { smoke, stage, leaves, place } = through(); await settle()
    const node = smoke.node
    const sharps = dense(stage)
    const way = smoke.through(() => place)
    way.show(viewOf(shownOf('wrapper')))
    expect([node.style.visibility, stage.resting]).toEqual(['', false])
    const was = laid(node), faced = stage.faced.length, asked = sharps.length, held = leaves.querySelector(`.${THROUGH_HELD}`)
    expect(faced).toBeGreaterThan(0)

    way.show(viewOf(shownOf('wrapper'), { covered: true }))
    expect(node.style.visibility).toBe('hidden')
    expect(node.isConnected, 'never unmounted').toBe(true)
    expect(smoke.seen).toBe(true)
    expect(laid(node)).toEqual(was)
    expect(leaves.querySelector(`.${THROUGH_HELD}`), 'its room among the pages is the same holder').toBe(held)
    expect(document.querySelectorAll('.hc-journal-pages-smoke')).toHaveLength(1)
    expect(stage.faced, 'nothing is faced again').toHaveLength(faced)
    expect(sharps, 'nothing is laid again').toHaveLength(asked)
    expect(stage.disposed).toBe(0)
    expect(stage.resting, 'it draws nothing unseen').toBe(true)
    // Looked at again while it is covered (the band follows how its cigar lies): still nothing.
    smoke.refit(); way.show(viewOf(shownOf('wrapper'), { covered: true }))
    vi.useFakeTimers()
    try { await vi.advanceTimersByTimeAsync(1200) } finally { vi.useRealTimers() }
    expect([node.style.visibility, stage.faced.length, sharps.length, stage.resting]).toEqual(['hidden', faced, asked, true])
    expect(laid(node)).toEqual(was)
  })

  it('is back at once when a view without it is handed, standing as it stood', async () => {
    const { smoke, stage, place } = through(); await settle()
    const node = smoke.node
    const sharps = dense(stage)
    const way = smoke.through(() => place)
    way.show(viewOf(shownOf('wrapper')))
    const was = laid(node), style = node.style.cssText, faced = stage.faced.length, asked = sharps.length
    way.show(viewOf(shownOf('wrapper'), { covered: true }))
    way.show(viewOf(shownOf('wrapper')))
    // In the same turn: no frame, no timer.
    expect(node.style.visibility).toBe('')
    expect(node.style.cssText, 'nothing of the cover is left on it').toBe(style)
    expect(laid(node)).toEqual(was)
    expect(stage.resting).toBe(false)
    expect([stage.faced.length, sharps.length], 'nothing is laid or faced again to bring it back').toEqual([faced, asked])
    // Covered and uncovered any number of times, it is the same band asked the same nothing.
    for (let turn = 0; turn < 3; turn++) { way.show(viewOf(shownOf('wrapper'), { covered: true })); way.show(viewOf(shownOf('wrapper'))) }
    expect([node.style.visibility, stage.resting, stage.faced.length, sharps.length]).toEqual(['', false, faced, asked])
  })

  it('at rest is handed, laid and faced exactly as it always was: a view that never says it leaves nothing on the band', async () => {
    const plain = through(); await settle()
    const covers = through(); await settle()
    const ways = [plain, covers].map(one => one.smoke.through(() => one.place))
    for (const one of [plain, covers]) one.stage.faced.length = 0
    const steps: readonly ThroughView[] = [viewOf(), viewOf(shownOf('wrapper')), viewOf(null, { place: { t: 0.5, burnt: 0.2, settled: true } }), viewOf()]
    for (const step of steps) {
      ways[0]!.show(step)
      // The same steps, each covered and uncovered on its way.
      ways[1]!.show(step); ways[1]!.show({ ...step, covered: true }); ways[1]!.show(step)
      expect(plain.smoke.node.style.visibility).toBe('')
      expect(covers.smoke.node.style.cssText).toBe(plain.smoke.node.style.cssText)
    }
    expect(covers.stage.faced).toEqual(plain.stage.faced)
    expect([plain.stage.resting, covers.stage.resting]).toEqual([false, false])
  })

  it('takes in what the screen says under the cover, so it is right when the cover goes', async () => {
    const { smoke, stage, place } = through(); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf())
    way.show(viewOf(null, { covered: true }))
    const faced = stage.faced.length
    way.show(viewOf(shownOf('wrapper'), { covered: true }))
    expect(stage.faced).toHaveLength(faced + 1)
    expect(smoke.node.style.visibility).toBe('hidden')
    way.show(viewOf(shownOf('wrapper')))
    expect(stage.faced, 'already turned to it').toHaveLength(faced + 1)
    expect(smoke.node.style.visibility).toBe('')
  })

  it('covered from the first view it is handed, it is laid on the box out of sight; and a stage made under the cover rests until it goes', async () => {
    let come: (made: PagesSmokeMade) => void = () => {}
    const late = new Facing()
    const { smoke, place } = through(() => LIES, () => new Promise(done => { come = done })); await settle()
    const way = smoke.through(() => place)
    way.show(viewOf(null, { covered: true }))
    expect(smoke.seen).toBe(true)
    expect([smoke.node.parentElement === place, smoke.node.style.visibility, smoke.node.style.width]).toEqual([true, 'hidden', '390px'])
    come({ stage: late, name: 'cigar', called: 'a lit cigar', lies: () => LIES })
    await settle()
    expect(late.resting).toBe(true)
    way.show(viewOf())
    expect([smoke.node.style.visibility, late.resting]).toEqual(['', false])
  })

  it('goes with the screen: put back among the pages the band is seen, and a cover said after is nobody\u2019s', async () => {
    const { smoke, stage, leaves, place } = through(); await settle()
    const node = smoke.node
    const among = node.style.cssText
    const way = smoke.through(() => place)
    way.show(viewOf(shownOf('wrapper'), { covered: true }))
    expect(node.style.visibility).toBe('hidden')
    way.show(null)
    expect([smoke.seen, node.parentElement === leaves, node.style.visibility, stage.resting]).toEqual([false, true, '', false])
    expect(node.style.cssText, 'as it was among the pages before the screen').toBe(among)
    // Taken down while covered, nothing is left behind either.
    way.show(viewOf(null, { covered: true }))
    smoke.drop()
    expect(stage.disposed).toBe(1)
    expect(leaves.querySelector(`.${THROUGH_HELD}`)).toBeNull()
    way.show(viewOf(null, { covered: true }))
    expect(node.isConnected).toBe(false)
  })
})
