// @vitest-environment jsdom
//
// THE JOURNAL SCREEN, MOUNTED IN THE PAGES (D-59). What is held here is the
// mount, not the screen (screen/journal-screen.spec.ts holds that): a press on
// the band opens the screen over the pages; the one live band is what is seen
// through its viewport, never a second; the screen is handed the entry in
// sight and what its acts and its turns do; Back goes out a step at a time;
// and the pages behind are the very nodes they were.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DecorDraft } from '../../kit/scene.js'
import { JournalPages, type PagesEntries, type PagesRoom, type PagesThing } from './journal-pages.js'
import { journeyOf } from './pages-journey.js'
import { forgetStanding } from './pages-keep.js'
import { pageLines, pageThirds } from './pages-model.js'
import { BURNT_WORD, pointText } from '../../../journal/timeline/smoke-points.js'
import { wav } from './clips/clips-media.selftest.js'
import { toldAt } from './pages-told-at.js'
import { toldOf } from './pages-told.js'
import { pointOnlyLines, screenPointBlocks, screenTimeline } from './screen/screen-points.js'
import type { PagesSmokeStage } from './pages-smoke.js'
import type { ThroughLies } from './pages-through.js'
import { THROUGH_ATTRIBUTE, THROUGH_CSS, THROUGH_HELD } from './pages-through-sheet.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }
/** The frames after a place of the smoke is settled on: the cigar is told in the next one, and the screen drawn again in the one after (journal-pages.ts `#lightNext`). */
const frames = async (): Promise<void> => { for (let i = 0; i < 3; i++) await new Promise<void>(done => requestAnimationFrame(() => done())) }
const later = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms))

let pages: JournalPages | null = null
beforeEach(() => {
  forgetStanding()
  // The band has the size its sheet gives it, and the screen a phone's surface: it says a viewport only on a surface that has a size.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 135 : this.className === 'hc-journal-screen' ? 844 : 0 })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 390 : this.className === 'hc-journal-screen' ? 390 : 0 })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => { pages?.drop(); pages = null; document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

/** A stage that keeps how it was asked to face what stands on it. */
class Facing implements PagesSmokeStage {
  onLost: (() => void) | null = null
  readonly faced: unknown[][] = []
  /** How densely it was asked to draw, each time it was said. */
  readonly sharps: (number | null)[] = []
  disposed = 0
  sharp(most: number | null): void { this.sharps.push(most) }
  spot(): void {}
  aside(): void {}
  rest(): void {}
  face(...how: unknown[]): boolean { this.faced.push(how); return true }
  dispose(): void { this.disposed++ }
}
const LIES: ThroughLies = {
  head: -5.4, foot: 5.4, thick: 1.98, whole: 12.4, rest: { yaw: 0.5, pitch: 0.2 },
  places: {
    wrapper: { at: { x: 0.6, y: 0.03, z: 0.8 }, turn: { yaw: 0.1, pitch: 0.18 }, across: 3.8 },
    burn: { at: { x: 3.6, y: 0.18, z: 0.9 }, turn: { yaw: 0.2, pitch: 0.12 }, across: 4.4 },
  },
}

function stand(words = '', more: Partial<PagesRoom> = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const stage = new Facing()
  const at = { words, draft: null as DecorDraft | null }
  const opened: string[] = []
  const thing = (name: string, called: string, names = false): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => [] })
  const things = [thing('cigar', 'Cigar', true), thing('wrapper', 'Wrapper'), thing('burn', 'Burn'), thing('strength', 'Strength'), thing('pairing', 'Pairing')]
  const room: PagesRoom = {
    host, ready: Promise.resolve(), things: () => things, aids: () => [], words: () => at.words,
    write: next => { at.words = next; pages?.changed() }, open: (name, point) => { opened.push(point ? `${name}@${point}` : name) }, choose: () => {}, writes: true, leaves: false,
    others: { near: true, read: async () => ({ entries: [], missing: false }) },
    smoke: async (_band, draft) => { at.draft = draft; return { stage, name: 'cigar', called: 'a lit cigar', beside: { name: 'pairing', told: told => !!told.get('pairing')?.length }, lies: () => LIES } },
    ...more,
  }
  pages = new JournalPages(room)
  return { host, at, room, stage, opened, read: (word: string) => at.draft!.read(word) }
}
const q = (part: string): HTMLElement | null => document.querySelector(`.hc-journal-pages-${part}`)
const screen = (): HTMLElement | null => document.querySelector('.hc-journal-screen')
const part = (which: string): HTMLElement | null => document.querySelector(`.hc-journal-screen ${which}`)
const open = (): void => { q('near')!.click() }
const keys = (): string[] => [...document.querySelectorAll<HTMLElement>('.hc-journal-screen li[data-key]')].map(one => one.dataset['key']!)
const TOLD = 'A quiet evening\nWrapper: Maduro\nBurn: Canoed\nPairing: Tea\n\nBy the fire.'

const entries = (reads: Record<string, string>): PagesEntries => ({
  list: async () => Object.keys(reads).map((name, at) => ({ entry: ['journal', name], title: name, when: 9 - at, posted: false, open: false })),
  read: async entry => ({ words: reads[entry.at(-1)!]!, marks: null, pictures: [], picture: async () => null }),
  open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
})

describe('the journal screen, where the close-up was', () => {
  it('is what a press on the band opens: a dialog over the pages, the one band seen through it', async () => {
    const { stage } = stand(TOLD); await settle()
    const band = q('smoke')!
    open()
    expect(screen()!.getAttribute('role')).toBe('dialog')
    expect(pages!.near).toBe(true)
    expect(q('close'), 'the close-up it replaces is not made').toBeNull()
    // The same band, moved: never a second one, and so never a second stage.
    expect(document.querySelectorAll('.hc-journal-pages-smoke')).toHaveLength(1)
    expect(q('smoke')).toBe(band)
    expect(band.hasAttribute(THROUGH_ATTRIBUTE)).toBe(true)
    expect(screen()!.contains(band)).toBe(true)
    expect(band.parentElement).toBe(part('.hc-journal-screen-stage'))
    expect(document.querySelector(`.${THROUGH_HELD}`), 'its room among the pages is kept').not.toBeNull()
    // What stands in it was faced for the viewport's box with a place of its own, at once.
    const last = stage.faced.at(-1)!
    expect([last[0], last[4]]).toEqual(['cigar', true])
    expect(last[3]).not.toBeNull()
    // A second press makes no second screen.
    pages!.comeNear()
    expect(document.querySelectorAll('.hc-journal-screen')).toHaveLength(1)
  })

  it('leaves the pages behind the very nodes they were, and puts the band back where it stood', async () => {
    stand(TOLD); await settle()
    const band = q('smoke')!, root = band.parentElement!, after = band.nextElementSibling
    const inside = [...q('strip')!.querySelectorAll('*')]
    open()
    expect(pages!.back(), 'Back closes it and nothing more').toBe(true)
    expect(pages!.near).toBe(false)
    expect([band.parentElement === root, band.nextElementSibling === after, band.hasAttribute(THROUGH_ATTRIBUTE)]).toEqual([true, true, false])
    expect(document.querySelector(`.${THROUGH_HELD}`)).toBeNull()
    const now = [...q('strip')!.querySelectorAll('*')]
    expect(now).toHaveLength(inside.length)
    expect(now.every((node, at) => node === inside[at])).toBe(true)
    await later(400)
    expect(screen(), 'and is gone once it has faded').toBeNull()
  })

  it('is handed the entry in sight: a line for each thing told, the words, and that it is being written', async () => {
    stand(TOLD); await settle()
    open()
    expect(keys()).toEqual(['wrapper', 'burn', 'pairing'])
    expect(screen()!.dataset['whose']).toBe('writing')
    const said = screen()!.textContent!
    for (const word of ['A quiet evening', 'Maduro', 'Canoed', 'Tea', 'By the fire.']) expect(said).toContain(word)
    expect(part('[data-act="write"]')).not.toBeNull()
  })

  it('a reader who may not write is handed an entry to read, with nothing to do at its end', async () => {
    stand(TOLD, { writes: false }); await settle()
    open()
    expect(screen()!.dataset['whose']).toBe('other')
    expect(part('[data-act]')).toBeNull()
  })

  it('Back gives up what is highlighted before it leaves the screen', async () => {
    const { stage } = stand(TOLD, { writes: false }); await settle()
    open()
    part('li[data-key="wrapper"]')!.click()
    expect(stage.faced.at(-1)![1]).toBe('place/wrapper')
    expect(pages!.back()).toBe(true)
    expect(pages!.near, 'the first Back is the highlight\u2019s').toBe(true)
    expect(String(stage.faced.at(-1)![1])).toMatch(/^whole\//)
    expect(pages!.back()).toBe(true)
    expect(pages!.near).toBe(false)
  })

  it('a line pressed on the entry being written opens its picker, and is the one shown in the viewport', async () => {
    const { stage, opened } = stand(TOLD); await settle()
    open()
    part('li[data-key="burn"]')!.click()
    expect(opened).toEqual(['burn'])
    expect(pages!.near, 'the screen stays up under the picker').toBe(true)
    expect(stage.faced.at(-1)![1]).toBe('place/burn')
  })

  it('the act at the end of the entry being written puts the pen down on the page', async () => {
    stand(TOLD); await settle()
    open()
    part('[data-act="write"]')!.click()
    expect(pages!.near).toBe(false)
    expect(q('edit')!.querySelector('textarea')!.value).toBe(TOLD)
  })

  it('turns to the entry beside it from inside, and the cigar is told that one', async () => {
    const { at, read } = stand('', { entries: entries({ one: 'One\nStrength: Mild\nWrapper: Habano' }) })
    at.words = 'Now\nStrength: Full'
    await settle(); pages!.changed(); await settle()
    open()
    expect(screen()!.textContent).toContain('Full')
    expect(read('strength')).toEqual(['Full'])
    const next = part('.hc-journal-screen-next') as HTMLButtonElement
    expect(next.disabled).toBe(false)
    next.click()
    await later(300); await settle()
    expect(pages!.near).toBe(true)
    expect(screen()!.textContent).toContain('Mild')
    expect(keys()).toContain('wrapper')
    expect(read('strength')).toEqual(['Mild'])
    // And it is one of the participant's own, read: not being written.
    expect(screen()!.dataset['whose']).toBe('own')
    expect(part('[data-act="change"]')).not.toBeNull()
  })

  it('lets go of a ruler still held once it is closed', async () => {
    const { read } = stand('One\nBurn: canoed'); await settle()
    open()
    pages!.tries('burn', 'canoed', 'a-long-run')
    expect(read('burn')).toEqual(['canoed', 'a-long-run'])
    for (let i = 0; i < 3 && pages!.near; i++) pages!.back()
    expect(pages!.near).toBe(false)
    expect(read('burn')).toEqual(['canoed'])
  })

  it('an entry still being read has no lines yet and a plain cigar; they come when it does', async () => {
    let come: (one: unknown) => void = () => {}
    const slow: PagesEntries = {
      list: async () => [{ entry: ['journal', 'one'], title: 'Slow one', when: 9, posted: false, open: false }],
      read: () => new Promise(done => { come = done as never }),
      open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
    }
    const { read } = stand('Now\nWrapper: Claro', { entries: slow }); await settle()
    for (let i = 0; i < 2; i++) document.querySelector<HTMLElement>('.hc-journal-pages-turn[data-by="1"]')!.click()
    open()
    expect(keys()).toEqual([])
    expect(screen()!.textContent).toContain('Slow one')
    expect(read('wrapper'), 'never the last entry\u2019s cigar under another\u2019s name').toEqual([])
    come({ words: 'Slow one\nBurn: canoed', marks: null, pictures: [], picture: async () => null }); await settle()
    expect(keys()).toEqual(['burn'])
    expect(read('burn')).toEqual(['canoed'])
  })

  it('keeps the way out of the journal under it while it is up, by the band standing in it', () => {
    const rule = THROUGH_CSS.split('\n').find(one => one.includes('.hc-journal-scene-close'))!
    expect(rule).toContain(`:has(.hc-journal-pages-smoke[${THROUGH_ATTRIBUTE}])`)
    expect(rule).toMatch(/\{visibility:hidden\}$/)
  })

  it('goes with the pages, and with a band that is lost', async () => {
    const { stage } = stand(TOLD); await settle()
    open()
    stage.onLost?.()
    expect(pages!.near).toBe(false)
    document.body.replaceChildren(); pages = null
    const other = stand(TOLD); await settle()
    open()
    pages!.drop(); pages = null
    expect(screen()).toBeNull()
    expect(other.stage.disposed).toBe(1)
  })
})

describe('what the checkers found, held', () => {
  it('a leaf that is no entry is nobody\'s: it says nothing is written there, and offers no act', async () => {
    // A reader who may not write, on a journal with nothing in it: the only leaf is the end of the strip.
    stand('', { writes: false }); await settle()
    open()
    expect(screen()!.dataset['whose']).toBe('other')
    expect(keys()).toEqual([])
    expect(part('[data-act]'), 'nothing is offered that could do nothing').toBeNull()
  })

  it('one of their own, read back, is their own and may be changed; the same leaf gone from the list is not', async () => {
    stand('', { entries: entries({ first: 'Oliva Serie V\nWrapper: Habano' }) }); await settle(); await settle()
    q('turn[data-by="1"]')?.click(); await settle(); await later(200)
    open()
    expect(keys()).toEqual(['wrapper'])
    expect(screen()!.dataset['whose']).toBe('own')
    expect(part('[data-act="change"]')).not.toBeNull()
  })

  it('Back is the screen\'s own step: a pointer only resting on a line is not given up first, one Back leaves', async () => {
    stand(TOLD); await settle()
    open()
    const line = part('li[data-key="burn"]')!
    line.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }))
    await later(200)
    expect(pages!.back()).toBe(true)
    expect(pages!.near, 'one press, whether or not the pointer had closed the viewport in').toBe(false)
  })

  it('wears the evening\'s inks where the room is an evening one, and the day\'s where it is not', async () => {
    stand(TOLD, { evening: () => true }); await settle()
    open()
    expect(screen()!.dataset['look']).toBe('evening')
    pages!.back(); pages!.drop(); pages = null; document.body.replaceChildren()
    stand(TOLD); await settle()
    open()
    expect(screen()!.dataset['look']).toBeUndefined()
  })

  it('is drawn densely while it is seen through the viewport, and as it was made once the band is a band again', async () => {
    const { stage } = stand(TOLD); await settle()
    open()
    expect(stage.sharps.at(-1), 'a phone\'s box: as dense as the rule goes').toBe(3)
    pages!.back()
    expect(stage.sharps.at(-1)).toBeNull()
  })

  it('lies over the strip under the box as well, and says where its fades are', async () => {
    stand(TOLD); await settle()
    open()
    const band = q('smoke')!, node = screen()!
    const strip = parseFloat(node.style.getPropertyValue('--hcs-strip'))
    expect(strip).toBeGreaterThan(0)
    const high = parseFloat(band.style.height)
    // With nothing shown its light goes out through the strip: the fade ends at the band's own foot.
    expect(parseFloat(band.style.getPropertyValue('--hc-through-to'))).toBeCloseTo(high, 0)
    expect(parseFloat(band.style.getPropertyValue('--hc-through-from'))).toBeLessThan(high - strip)
    // With something shown the strip names it: nothing is drawn under the box.
    part('li[data-key="burn"]')!.click()
    expect(parseFloat(band.style.getPropertyValue('--hc-through-to'))).toBeCloseTo(high - strip, 0)
    expect(parseFloat(band.style.height), 'and nothing was sized again').toBe(high)
    pages!.back(); pages!.back()
    expect(band.style.getPropertyValue('--hc-through-to')).toBe('')
  })

  it('tells each third where its strength stands among that thing\'s own answers, so the stroke can be drawn', async () => {
    const thing = (name: string, called: string, names = false, choices: { label: string; id: string }[] = []): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => choices })
    const things = [thing('cigar', 'Cigar', true), thing('strength', 'Strength', false, [{ label: 'Mild', id: 'mild' }, { label: 'Medium', id: 'medium' }, { label: 'Full', id: 'full' }])]
    stand('Oliva\n\nFirst third:\nStrength: Mild\n\nSecond third:\nStrength: Medium\n\nFinal third:\nStrength: Full', { things: () => things }); await settle()
    open(); await settle()
    const strokes = [...document.querySelectorAll<HTMLElement>('.hc-journal-screen [class*="stroke"]')]
    expect(strokes.length, 'a stroke is drawn once the thirds say how strong').toBeGreaterThan(0)
  })
})

// ── the smoke's timeline, mounted (jwize 2026-12-25) ─────────────────────
//
// What is held here is the mount: the entry handed to the screen is made from
// its points, the cigar over the pages is told what the entry tells at the
// place in view once it lies still, and writing at a place goes into the
// entry's own words under that place's heading. The rail itself is the
// screen's (screen/journal-screen-timeline.spec.ts), the language is the
// timeline's (journal/timeline, pages-told-at.spec.ts).

const POINTS = 'Padron 1964\nWrapper: Maduro\nBurn: Even\nStrength: Medium\n\nFirst third:\nPairing: Tea\n\n25 min:\nBurn: Canoed\nIt ran down one side while I was talking.\n\nThe band came off, 60%:\nStrength: Full'
const rail = (): HTMLElement => part('.hc-journal-screen-rail')!
const key = (name: string, on: HTMLElement = rail()): void => { on.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) }
const box = (): HTMLTextAreaElement => q('edit')!.querySelector('textarea')!
const done = (): void => { box().dispatchEvent(new FocusEvent('blur')) }

describe('an entry with no point is handed to the screen exactly as before there was a timeline', () => {
  const thing = (name: string, called: string, names = false): PagesThing => ({ name, called, ways: [called], tells: true, ...(names ? { names } : {}), choices: async () => [] })
  const THINGS = [thing('cigar', 'Cigar', true), thing('wrapper', 'Wrapper'), thing('burn', 'Burn'), thing('strength', 'Strength'), thing('pairing', 'Pairing')]
  const PLAIN = [TOLD, '', 'Robusto', '\nA story on an empty page.', 'Burn:', 'Robusto\nBurn: Canoed, A long run\nStrength: Mild, Full\n\nA slow evening.\nRain on the roof.', 'Retrohale:\nNothing the timeline can place.\nMouthfeel: Oily', 'Robusto\r\nStrength: Full\r\n']
  const THIRDS = 'Oliva\nWrapper: Habano\n\nFirst third:\nStrength: Mild\nIt opened gently.\n\nFinal third:\nStrength: Full\nBurn: Canoed'

  it('its steps are the lines they were, it has no block, and no tick', () => {
    for (const words of PLAIN) {
      const from = { words, parts: THINGS }
      const [whole, ...thirds] = pageThirds(words, THINGS)
      expect(journeyOf([...pageLines(pointText(words, null), THINGS), ...pointOnlyLines(from)]), JSON.stringify(words)).toEqual(journeyOf(whole!.lines))
      expect(thirds).toEqual([])
      expect(screenPointBlocks(from)).toEqual([])
      expect(screenTimeline(from).points).toEqual([])
      // And what the cigar is told with no place in view is what it was told.
      expect([...toldAt(words, THINGS).told]).toEqual([...toldOf(words, THINGS)])
    }
  })

  it('one told in thirds alone has the blocks it had, each now with where it lies and its heading as written', () => {
    const from = { words: THIRDS, parts: THINGS }
    const [whole, ...thirds] = pageThirds(THIRDS, THINGS)
    const blocks = screenPointBlocks(from)
    expect(blocks.map(one => [one.third, one.lines])).toEqual(thirds.map(one => [one.third, one.lines]))
    expect(blocks.map(one => one.said)).toEqual(['First third', 'Final third'])
    // The whole smoke's own lines first, as they were; then a line for each thing only the thirds tell, so no line appears or goes as the place moves.
    const steps = journeyOf([...pageLines(pointText(THIRDS, null), THINGS), ...pointOnlyLines(from)])
    expect(steps.filter(step => step.kind === 'thing').map(step => step.name)).toEqual(['wrapper', 'burn', 'strength'])
    expect(journeyOf(pageLines(pointText(THIRDS, null), THINGS))).toEqual(journeyOf(whole!.lines))
    expect([...toldAt(THIRDS, THINGS).told]).toEqual([...toldOf(THIRDS, THINGS)])
  })

  it('read, it has no rail and nothing to write a moment with; the cigar is never told a burn', async () => {
    const { read } = stand('', { entries: entries({ one: TOLD }) }); await settle(); await settle()
    q('turn[data-by="1"]')?.click(); await settle(); await later(200)
    open()
    expect(screen()!.dataset['whose']).toBe('own')
    expect(part('.hc-journal-screen-rail')?.isConnected && !part('.hc-journal-screen-rail')!.closest('[hidden]') ? 'rail' : 'none').toBe('none')
    expect(read('burn')).toEqual(['Canoed'])
    expect(read(BURNT_WORD)).toEqual([])
    key('ArrowRight', screen()!); key('End', screen()!)
    expect(read(BURNT_WORD), 'no key puts a place in view where there is no timeline').toEqual([])
  })
})

describe('the place in view, and the cigar over the pages', () => {
  it('at rest it is told the whole smoke; settled on a point, what the entry tells there, its burn with it; given up, the whole smoke again', async () => {
    const { read, at } = stand(POINTS); await settle()
    open()
    expect(read('burn')).toEqual(['Even'])
    expect(read(BURNT_WORD), 'no burn is told with the whole smoke in view').toEqual([])
    key('ArrowRight'); await frames()
    expect(rail().getAttribute('aria-valuetext')).toContain('First third')
    expect(read('burn')).toEqual(['Even'])
    expect(read('pairing')).toEqual(['Tea'])
    const first = read(BURNT_WORD)[0] as number
    expect(first).toBeGreaterThan(0)
    key('ArrowRight'); await frames()
    expect(rail().getAttribute('aria-valuetext')).toContain('25 min')
    expect(read('burn'), 'in place of, never joined').toEqual(['Canoed'])
    expect(read('strength')).toEqual(['Medium'])
    expect(read(BURNT_WORD)[0]).toBeGreaterThan(first)
    // Exactly what the language says the entry tells there.
    const told = toldAt(at.words, [], undefined, true, 25 / 60).told
    expect(read(BURNT_WORD)).toEqual(told.get(BURNT_WORD))
    key('ArrowRight'); await frames()
    expect(read('strength')).toEqual(['Full'])
    expect(read('burn'), 'a value carries forward').toEqual(['Canoed'])
    // Back gives the place up before anything else, and the cigar is the whole smoke's again.
    expect(pages!.back()).toBe(true)
    expect(pages!.near).toBe(true)
    expect(read('burn')).toEqual(['Even'])
    expect(read('strength')).toEqual(['Medium'])
    expect(read(BURNT_WORD)).toEqual([])
  })

  it('the next entry starts at rest, and leaving the screen tells the whole smoke', async () => {
    const { at, read } = stand('', { entries: entries({ one: 'One\nStrength: Mild\n\n40%:\nStrength: Full' }) })
    at.words = POINTS
    await settle(); pages!.changed(); await settle()
    open()
    key('End'); await frames()
    expect(read('strength')).toEqual(['Full'])
    expect(read(BURNT_WORD)).toHaveLength(1)
    ;(part('.hc-journal-screen-next') as HTMLButtonElement).click()
    await later(300); await settle()
    expect(read('strength'), 'the entry beside it, whole').toEqual(['Mild'])
    expect(read(BURNT_WORD)).toEqual([])
    // One that is read has its rail where it tells a point, and the cigar follows it too.
    key('ArrowRight'); await frames()
    expect(read('strength')).toEqual(['Full'])
    expect(read(BURNT_WORD)[0]).toBeGreaterThan(0)
    for (let i = 0; i < 3 && pages!.near; i++) pages!.back()
    expect(pages!.near).toBe(false)
    expect(read('strength')).toEqual(['Mild'])
    expect(read(BURNT_WORD)).toEqual([])
  })

  it('an unknown heading, part and answer are on the screen as written', async () => {
    stand('Robusto\nBurn: Even\n\nRetrohale, 40%:\nMouthfeel: Oily\nBurn: Like a fuse\n\nAfterwards:\nWe talked.'); await settle()
    open()
    const said = screen()!.textContent!
    for (const word of ['Retrohale, 40%', 'Mouthfeel: Oily', 'Like a fuse', 'Afterwards:', 'We talked.']) expect(said, word).toContain(word)
  })
})

describe('writing at a place of the smoke', () => {
  const add = (): HTMLElement => part('.hc-journal-screen-here-add') ?? part('.hc-journal-screen-rail-add')!

  it('"Write about this moment" writes that place\u2019s heading where it falls in the order smoked, and puts the pen down under it', async () => {
    const { at } = stand(POINTS); await settle()
    open()
    key('PageUp'); key('PageUp'); key('PageUp')
    expect(rail().getAttribute('aria-valuenow')).toBe('15')
    add().click()
    expect(pages!.near, 'the pen is down on the page').toBe(false)
    // After the first third, which starts to hold at the light, and before the 25 minutes.
    const heading = '\n\n15%:\n'
    expect(box().value).toBe(POINTS.replace('\n\n25 min:', `${heading}\n\n25 min:`))
    expect(box().selectionStart, 'the caret is on the line under it').toBe(box().value.indexOf(heading) + heading.length)
    // Every other letter is as it was.
    expect(box().value.replace('15%:\n\n\n', '')).toBe(POINTS)
    box().setRangeText('The first ash fell.', box().selectionStart, box().selectionStart)
    done()
    expect(at.words).toBe(POINTS.replace('\n\n25 min:', '\n\n15%:\nThe first ash fell.\n\n25 min:'))
  })

  it('on a tick it writes under the point that is there, as its heading stands', async () => {
    stand(POINTS); await settle()
    open()
    key('End')
    expect(rail().getAttribute('aria-valuetext')).toContain('The band came off, 60%')
    add().click()
    expect(box().value, 'no second heading').toBe(POINTS)
    expect(box().selectionStart).toBe(POINTS.length)
  })

  it('put down with nothing written, the heading goes again and nothing is saved', async () => {
    const write = vi.fn()
    stand(POINTS, { write }); await settle()
    open()
    key('PageUp'); key('PageUp'); key('PageUp')
    add().click()
    expect(box().value).not.toBe(POINTS)
    done()
    expect(write).not.toHaveBeenCalled()
    // And with words written elsewhere meanwhile, only the empty heading goes.
    open()
    key('PageUp'); key('PageUp'); key('PageUp')
    add().click()
    box().value = `${box().value}\nA last word.`
    done()
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith(`${POINTS}\nA last word.`)
  })

  it('with the whole smoke in view the pen goes down at the end of the page, as it ever did', async () => {
    stand(POINTS); await settle()
    open()
    add().click()
    expect(box().value).toBe(POINTS)
    expect(box().selectionStart).toBe(POINTS.length)
  })

  it('a line pressed with a place in view opens its picker at the point in view: what is chosen is a change there', async () => {
    const { opened } = stand(POINTS); await settle()
    open()
    part('li[data-key="burn"]')!.click()
    expect(opened, 'at rest: the whole smoke\u2019s').toEqual(['burn'])
    pages!.back()
    key('ArrowRight'); key('ArrowRight')
    part('li[data-key="burn"]')!.click()
    expect(opened).toEqual(['burn', 'burn@min-25'])
    key('End')
    part('li[data-key="strength"]')!.click()
    expect(opened.at(-1)).toBe('strength@pct-60')
    // The cigar's name is the whole smoke's, whatever place is in view.
    part('.hc-journal-screen-name, h1')?.click()
    expect(opened.filter(one => one.startsWith('cigar@'))).toEqual([])
  })
})

// ── the entry's videos and voice notes, on the screen itself (D-55) ──────
//
// What is held here is that the mount and the real screen meet: a clip kept
// under a place makes that point on the rail, the screen is handed each
// clip's own element and keeps it across its draws, and the plus reaches the
// clips' sheet, the screen waiting under it. The mount by itself is held in
// pages-bar-mount.spec.ts, the bar in screen/journal-screen-bar.spec.ts.

describe('an entry\u2019s clips, on the screen', () => {
  const VOICE = 'b'.repeat(64)
  const kept = (clips: () => Record<string, string[]>): Partial<PagesRoom> => ({
    kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [] }, said: new Set<string>(), clips: clips() }),
    clips: {
      read: async sig => ({ sig, type: 'audio/mp4', seconds: 42, bytes: 4, media: 'c'.repeat(64) }),
      media: async () => null, still: async () => null, keep: async () => null,
      keeps: async () => true, forget: () => {}, stays: 'hive',
    },
  })
  const clipsShown = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.hc-journal-screen .hc-journal-clip')]

  it('a voice note kept at 25 minutes alone makes that point: the rail steps to it, and the cigar is told how far it had burned', async () => {
    const { read } = stand(TOLD, kept(() => ({ 'min-25': [VOICE] }))); await settle()
    open()
    expect(read(BURNT_WORD)).toEqual([])
    key('ArrowRight'); await frames()
    expect(rail().getAttribute('aria-valuetext')).toContain('25 min')
    expect(read(BURNT_WORD)[0]).toBeGreaterThan(0)
    expect(read('burn'), 'and what the whole smoke tells stands there still').toEqual(['Canoed'])
  })

  it('the clip\u2019s own element is on the screen once, and is the very same after the screen is drawn again', async () => {
    stand(TOLD, kept(() => ({ whole: [VOICE] }))); await settle()
    open(); await settle()
    const [first, ...more] = clipsShown()
    expect(first, 'its record read, the voice note lies on the screen').toBeDefined()
    expect(more).toEqual([])
    expect(first!.dataset['kind']).toBe('voice')
    pages!.changed(); await settle()
    expect(clipsShown()).toEqual([first])
  })

  it('the plus offers a voice note for the place in view: the sheet stands over the screen while it waits, the entry names the clip at that point, and it lies on the screen after', async () => {
    let clips: Record<string, string[]> = {}
    const names: [string, string[]][] = []
    const room = kept(() => clips)
    const { at } = stand(POINTS, {
      ...room,
      clips: {
        ...room.clips!,
        keep: async () => VOICE,
        keeps: async (place, sigs) => { names.push([place, [...sigs]]); clips = { ...clips, [place]: [...sigs] }; pages?.changed(); return true },
      },
    }); await settle()
    open()
    key('ArrowRight'); key('ArrowRight')
    expect(rail().getAttribute('aria-valuetext')).toContain('25 min')
    part('.hc-journal-screen-rail-add')!.click()
    const ways = [...document.querySelectorAll<HTMLElement>('.hc-journal-screen-bar-way')].map(one => one.dataset['kind'])
    expect(ways, 'a note, a voice note, a video and a picture, at a place as for the whole smoke').toEqual(['note', 'voice', 'video', 'picture'])
    part('.hc-journal-screen-bar-way[data-kind="voice"]')!.click()
    const sheet = (): HTMLElement | null => document.querySelector<HTMLElement>('.hc-journal-clips-take')
    expect(sheet()!.getAttribute('aria-label')).toBe('Voice note, 25 min')
    expect(screen()!.contains(sheet()), 'over the screen, never in it').toBe(false)
    expect(screen()!.inert, 'the screen waits under it').toBe(true)
    const input = sheet()!.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [new Blob([wav().bytes as BlobPart])] })
    input.dispatchEvent(new Event('change'))
    await vi.waitFor(() => expect(sheet()!.dataset['stage']).toBe('kept'))
    expect(names).toEqual([['min-25', [VOICE]]])
    // Back is the sheet's own Done while it is up: the screen under it stays.
    expect(pages!.back()).toBe(true)
    await vi.waitFor(() => expect(sheet()).toBeNull())
    expect(pages!.near).toBe(true)
    expect(screen()!.inert).toBe(false)
    await settle()
    expect(clipsShown().map(one => one.dataset['kind']), 'in range of the place it was added at').toEqual(['voice'])
    expect(at.words, 'and nothing was written for it').toBe(POINTS)
    expect(q('edit')).toBeNull()
  })

  it('an entry with no clip has no clip on the screen, and no clips\u2019 sheet in the page', async () => {
    const { host } = stand(TOLD, kept(() => ({}))); await settle()
    open(); await settle()
    expect(clipsShown()).toEqual([])
    expect(host.querySelector('style[data-journal-sheet="clips"]')).toBeNull()
  })
})
