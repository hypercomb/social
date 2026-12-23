// revolucionstyle.com/journal/flat/flat-journal-page.spec.ts
//
// The flat journal as it is drawn: one sheet, nearly empty, every choice a
// thing handled and never a form's control; the header centred with the
// cigar hanging off the title; the band a paper band, written on in its well
// and put on with a wax seal; the sheet written on and kept when the pen is
// laid down, and kept when the focus moves on without losing that move;
// answers are tags that fly off at a press, while a flavour is never taken
// off here; marks are the room's board drawn flat, a mark taken back by a
// second press on it; burn time is the timepiece's watch turned by the keys; focus kept across a redraw; a
// reader sees nothing to press but the way out; no colour that is not the
// look's; every side logical; and every word is a key of this fragment, in
// all fourteen languages.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TAG_CSS } from '../../decor/kit/parts/tag/tag-page.js'
import { flatJournalPage, keyed, type FlatPageActions, type FlatSheet } from './flat-journal-page.js'
import { FLAT_JOURNAL_STYLE_ID, flatJournalStyle } from './flat-journal-style.js'
import { flatEnglish } from './flat-journal-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
const say = (key: string, params?: Record<string, string | number>): string => flatEnglish(key, params)

afterEach(() => { document.body.replaceChildren(); document.getElementById(FLAT_JOURNAL_STYLE_ID)?.remove() })

const tick = (): Promise<void> => new Promise(done => setTimeout(done, 0))

const sheet = (over: Partial<FlatSheet> = {}): FlatSheet => ({
  name: 'Cigar Journal',
  title: 'Padrón 1964 Torpedo, 11 Dec 2026',
  when: '11 Dec 2026, 21:40',
  cigar: { line: 'padron 1964 torpedo', detail: ['maduro'], wrapper: 'maduro', vitola: 'torpedo' },
  text: 'A slow, even burn.',
  wordsHeld: true,
  lines: [
    { word: 'strength', part: 'Strength', wheel: false, answers: [{ stored: 'full', label: 'Full' }] },
    { word: 'flavour', part: 'Flavour', wheel: true, answers: [{ stored: 'cedar', label: 'Cedar' }] },
  ],
  ratings: [{ word: 'draw', label: 'Draw', mark: 3 }, { word: 'burn', label: 'Burn', mark: null }],
  minutes: 75,
  photos: 0,
  shelf: [{ key: 'aspect:pairing', label: 'Pairing' }],
  editable: true,
  ...over,
})

const actions = (): FlatPageActions & Record<string, ReturnType<typeof vi.fn>> => ({
  leave: vi.fn(), begin: vi.fn(), retry: vi.fn(), write: vi.fn(), cigar: vi.fn(), band: vi.fn(), line: vi.fn(),
  takeOff: vi.fn(), rate: vi.fn(), minutes: vi.fn(), shelf: vi.fn(), again: vi.fn(),
}) as FlatPageActions & Record<string, ReturnType<typeof vi.fn>>

const mount = (acts: FlatPageActions = actions()) => {
  const page = flatJournalPage(acts, say)
  document.body.append(page.element)
  return page
}

const press = (root: ParentNode, key: string): void => {
  const found = keyed(root, key)
  if (!found) throw new Error(`nothing drawn under ${key}`)
  found.click()
}

const key = (target: Element, name: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}

describe('states', () => {
  it('says it is opening, then lays a blank sheet on the desk that is pressed to begin', () => {
    const acts = actions()
    const page = mount(acts)
    expect(page.element.textContent).toContain('Opening the entry')
    page.update({ kind: 'none', canBegin: true })
    const blank = keyed(page.element, 'begin')!
    expect(blank.classList.contains('hc-jflat-sheet')).toBe(true)
    expect(blank.getAttribute('aria-label')).toBe('Begin an entry')
    expect(blank.textContent).toContain('No entry on this tile yet')
    expect(blank.textContent).toContain('Press the sheet to begin an entry.')
    // The cigar without its band, the pen and a wax seal lie on it; no web button.
    expect(blank.querySelector('.hc-jflat-cigar-art')).toBeTruthy()
    expect(blank.querySelector('.hc-jflat-pen-art')).toBeTruthy()
    expect(blank.querySelector('.hc-jflat-seal-art')).toBeTruthy()
    expect(page.element.querySelectorAll('button')).toHaveLength(2)
    blank.click()
    expect(acts.begin).toHaveBeenCalledOnce()
    // While the entry is begun, the sheet says so and is not pressed twice.
    page.update({ kind: 'none', canBegin: true, beginning: true })
    expect(keyed(page.element, 'begin')!.getAttribute('aria-disabled')).toBe('true')
    expect(page.element.textContent).toContain('Beginning an entry')
    press(page.element, 'begin')
    expect(acts.begin).toHaveBeenCalledOnce()
  })

  it('offers a reader no way to begin', () => {
    const page = mount()
    page.update({ kind: 'none', canBegin: false })
    expect(keyed(page.element, 'begin')).toBeNull()
    expect(page.element.textContent).toContain('This tile holds no entry to read.')
  })

  it('says an entry that has not arrived was left as it is, and reads again on a press', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'unread' })
    expect(page.element.textContent).toContain('Nothing on it has been changed')
    press(page.element, 'retry')
    expect(acts.retry).toHaveBeenCalledOnce()
  })
})

describe('the header and the band', () => {
  it('centres the title on the sheet\'s axis, the small cigar hanging off its left', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    const row = page.element.querySelector('.hc-jflat-title-row')!
    const [cigar, title, balance] = [...row.children] as HTMLElement[]
    expect(cigar!.classList.contains('hc-jflat-cigar')).toBe(true)
    expect(cigar!.querySelector('svg.hc-jflat-cigar-art')).toBeTruthy()
    expect(title!.tagName).toBe('H1')
    expect(title!.textContent).toBe('Padrón 1964 Torpedo, 11 Dec 2026')
    expect(balance!.getAttribute('aria-hidden')).toBe('true')
    // Three columns, the two outer ones equal, so the middle one (the title) is the sheet's middle.
    const css = flatJournalStyle()
    expect(css).toMatch(/\.hc-jflat-title-row\{[^}]*grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/)
    expect(css).toMatch(/\.hc-jflat-title\{[^}]*text-align:center/)
    expect(page.element.getAttribute('role')).toBe('dialog')
  })

  it('draws the cigar in its shape, wearing the house\'s two bands once it is known', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    const art = page.element.querySelector('.hc-jflat-cigar-art')!
    // Until its still comes: the house bands as the band part lays them, on the vitola's one outline.
    expect(art.querySelector('.hc-jflat-cigar-bands .hc-band-house')).toBeTruthy()
    const outline = (): string => page.element.querySelector('.hc-jflat-cigar-art > path')!.getAttribute('d') ?? ''
    const torpedo = outline()
    // The cigar form's outline: straight runs only (cigar/cigar-form.ts `cigarPath`), a torpedo's not a robusto's.
    expect(torpedo).toMatch(/^M[\d.,\sLZ-]+Z$/)
    page.update({ kind: 'sheet', sheet: sheet({ cigar: { line: 'robusto', detail: [], vitola: 'robusto' } }) })
    expect(outline()).not.toBe(torpedo)
  })

  it('shows the cigar and the pen themselves once their stills have come, and says the same as before', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    const said = keyed(page.element, 'cigar')!.getAttribute('aria-label')
    page.update({ kind: 'sheet', sheet: sheet({ stills: { cigar: 'blob:the-cigar', pen: 'blob:the-pen' } }) })
    const cigar = keyed(page.element, 'cigar')!
    const still = cigar.querySelector<HTMLImageElement>('img.hc-jflat-cigar-art.is-still')!
    expect(still.getAttribute('src')).toBe('blob:the-cigar')
    expect(still.getAttribute('alt')).toBe('')
    expect(still.getAttribute('aria-hidden')).toBe('true')
    expect(cigar.querySelector('svg')).toBeNull()
    expect(cigar.getAttribute('aria-label')).toBe(said)
    expect(page.element.querySelector<HTMLImageElement>('.hc-jflat-pen.is-resting img.hc-jflat-pen-art')!.getAttribute('src')).toBe('blob:the-pen')
    // The blank sheet knows no cigar: the pen is its picture, the cigar its stand-in without a band.
    page.update({ kind: 'none', canBegin: true, stills: { cigar: 'blob:the-cigar', pen: 'blob:the-pen' } })
    const blank = keyed(page.element, 'begin')!
    expect([...blank.querySelectorAll('img.is-still')].map(image => image.getAttribute('src'))).toEqual(['blob:the-pen'])
    expect(blank.querySelector('svg.hc-jflat-cigar-art')).toBeTruthy()
    expect(blank.querySelector('.hc-jflat-cigar-bands')).toBeNull()
    // Asking which cigar it was, the stand-in keeps its dashed edge where the band goes.
    page.update({ kind: 'sheet', sheet: sheet({ cigar: null, stills: { cigar: 'blob:the-cigar' } }) })
    expect(keyed(page.element, 'cigar')!.querySelector('svg.hc-jflat-cigar-art [stroke-dasharray]')).toBeTruthy()
    // A sheet read that names no cigar shows no cigar's picture either: the bare stand-in.
    page.update({ kind: 'sheet', sheet: sheet({ cigar: null, editable: false, stills: { cigar: 'blob:the-cigar' } }) })
    const bare = page.element.querySelector('.hc-jflat-cigar')!
    expect(bare.querySelector('img')).toBeNull()
    expect(bare.querySelector('svg.hc-jflat-cigar-art')).toBeTruthy()
    expect(bare.querySelector('.hc-jflat-cigar-bands, [stroke-dasharray]')).toBeNull()
  })

  it('lays the pen\'s mark, until its picture comes, lying where the picture goes and as large', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    const mark = page.element.querySelector('.hc-jflat-pen.is-resting svg.hc-jflat-pen-art')!
    // Drawn lying (its own turn and shadow inside the drawing), never the small square glyph the quiet presses wear.
    expect(mark.classList.contains('is-lying')).toBe(true)
    expect(mark.getAttribute('viewBox')).toBe('0 0 48 24')
    expect(mark.querySelector('g[transform^="rotate("] ellipse')).toBeTruthy()
    // The still's footprint: as wide, and as tall as the still's card is for that width (360 by 180).
    const css = flatJournalStyle()
    expect(css).toMatch(/\.hc-jflat-pen-art\{[^}]*width:7\.5rem;height:3\.75rem/)
    expect(css).toMatch(/\.hc-jflat-pen-art\.is-still\{width:7\.5rem;height:auto;\}/)
  })

  it('opens the cigar drawer from the band and from the cigar, each saying what it changes', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const band = keyed(page.element, 'band')!
    expect(band.getAttribute('aria-label')).toBe('Change the cigar: padron 1964 torpedo, maduro')
    // The maker's band, the band part's, its name in its cartouche.
    const ring = band.querySelector<HTMLElement>('.hc-jflat-band-ring.hc-band')!
    expect(ring.querySelector('.hc-band-crest .hc-band-cartouche .hc-band-name')!.textContent).toBe('padron 1964 torpedo')
    expect(ring.dataset['print']).toBeTruthy()
    band.click()
    expect(acts.cigar).toHaveBeenCalledWith(band)
    const cigar = keyed(page.element, 'cigar')!
    expect(cigar.getAttribute('aria-label')).toBe('Change the cigar: padron 1964 torpedo, maduro')
    cigar.click()
    expect(acts.cigar).toHaveBeenLastCalledWith(cigar)
  })

  it('asks which cigar it was, quietly, with a dashed edge on the cigar where its band goes', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet({ cigar: null }) })
    const ask = keyed(page.element, 'band')!
    expect(ask.textContent).toBe('Which cigar was it?')
    expect(ask.getAttribute('aria-label')).toBe('Choose the cigar')
    expect(ask.classList.contains('hc-jflat-band-ask')).toBe(true)
    const art = page.element.querySelector('.hc-jflat-cigar-art')!
    expect(art.querySelector('.hc-jflat-cigar-bands')).toBeNull()
    expect(art.querySelector('[stroke-dasharray]')).toBeTruthy()
    expect(keyed(page.element, 'cigar')!.getAttribute('aria-label')).toBe('Choose the cigar')
  })

  it('lays the band in a well to be written on: no boxes, no labels over them, a wax seal to put it on', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet({ band: { brand: '' } }) })
    const card = page.element.querySelector('.hc-jflat-band-card')!
    expect(card.querySelector('label')).toBeNull()
    expect(card.querySelector('.hc-jflat-well, .hc-jflat-band-well .hc-jflat-band-ribbon')).toBeTruthy()
    const brand = keyed(page.element, 'band-brand') as HTMLInputElement
    expect(brand.getAttribute('aria-label')).toBe('Brand')
    expect(brand.placeholder).toBe('The brand, as the band says it')
    expect(keyed(page.element, 'band-keep')!.querySelector('.hc-jflat-seal-art')).toBeTruthy()
    expect(keyed(page.element, 'band-keep')!.textContent).toBe('Put this band on')
    expect(card.querySelector('.is-solid, .hc-jflat-btn')).toBeNull()
    // The brand is asked for when it is missing.
    press(page.element, 'band-keep')
    expect(acts.band).not.toHaveBeenCalled()
    expect(page.element.textContent).toContain('A band needs at least the brand.')
    const again = keyed(page.element, 'band-brand') as HTMLInputElement
    expect(again.getAttribute('aria-invalid')).toBe('true')
    again.value = '  Padrón '
    ;(keyed(page.element, 'band-vitola') as HTMLInputElement).value = 'Torpedo'
    press(page.element, 'band-keep')
    expect(acts.band).toHaveBeenCalledWith({ brand: 'Padrón', vitola: 'Torpedo' })
  })

  it('lays one maker in one print: the band written for it, the band put on, and every cigar of that maker', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet({ cigar: null, band: { brand: 'Padrón', line: '1964', vitola: 'Torpedo' } }) })
    const written = page.element.querySelector<HTMLElement>('.hc-jflat-band-face')!.dataset['print']
    expect(written).toBeTruthy()
    const ringOf = (line: string): string | undefined => {
      page.update({ kind: 'sheet', sheet: sheet({ cigar: { line, detail: [], brand: 'padrón', vitola: 'torpedo' } }) })
      return page.element.querySelector<HTMLElement>('.hc-jflat-band-ring')!.dataset['print']
    }
    // Put on, it keeps its print: the maker chooses it, never the whole line.
    expect(ringOf('Padrón 1964 Torpedo')).toBe(written)
    expect(ringOf('Padrón 1964 Anniversary Robusto')).toBe(written)
  })

  it('turns the band over for its wrapper and origin, keeping what is written on its face', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet({ band: { brand: 'Padrón' } }) })
    const face = keyed(page.element, 'band-brand')!.closest('.hc-jflat-band-face') as HTMLElement
    const wrapper = keyed(page.element, 'band-wrapper')!
    expect(face.hidden).toBe(false)
    expect((wrapper.closest('.hc-jflat-band-face') as HTMLElement).hidden).toBe(true)
    ;(keyed(page.element, 'band-line') as HTMLInputElement).value = '1964'
    press(page.element, 'band-turn')
    expect((keyed(page.element, 'band-wrapper')!.closest('.hc-jflat-band-face') as HTMLElement).hidden).toBe(false)
    expect(document.activeElement).toBe(keyed(page.element, 'band-wrapper'))
    ;(keyed(page.element, 'band-wrapper') as HTMLInputElement).value = 'Maduro'
    // Enter on a line puts the band on.
    key(keyed(page.element, 'band-wrapper')!, 'Enter')
    expect(acts.band).toHaveBeenCalledWith({ brand: 'Padrón', line: '1964', wrapper: 'Maduro' })
  })

  it('puts the band away on Escape, or on its quiet "not now", without leaving the page', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet({ band: { brand: 'Padrón' } }) })
    key(keyed(page.element, 'band-brand')!, 'Escape')
    expect(acts.band).toHaveBeenCalledWith(null)
    expect(acts.leave).not.toHaveBeenCalled()
    expect(keyed(page.element, 'band-cancel')!.classList.contains('hc-jflat-quiet')).toBe(true)
  })
})

describe('the sheet', () => {
  it('is written on at a press, the pen lifted, and keeps the words when the pen is laid down', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    press(page.element, 'sheet')
    expect(page.writing).toBe(true)
    const box = keyed(page.element, 'box') as HTMLTextAreaElement
    expect(box.tagName).toBe('TEXTAREA')
    expect(document.activeElement).toBe(box)
    expect(box.value).toBe('A slow, even burn.')
    const pen = keyed(page.element, 'pen-down')!
    expect(pen.classList.contains('is-lifted')).toBe(true)
    expect(pen.querySelector('.hc-jflat-pen-art')).toBeTruthy()
    expect(pen.textContent).toBe('Set the pen down')
    box.value = 'A slow, even burn.\nCedar at the end.'
    // A redraw while writing keeps every letter.
    page.update({ kind: 'sheet', sheet: sheet() })
    expect((keyed(page.element, 'box') as HTMLTextAreaElement).value).toBe('A slow, even burn.\nCedar at the end.')
    press(page.element, 'pen-down')
    expect(acts.write).toHaveBeenCalledWith('A slow, even burn.\nCedar at the end.')
    expect(page.writing).toBe(false)
  })

  it('keeps what is under the pen on Escape, and does not leave the page for it', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet({ text: '' }) })
    expect(keyed(page.element, 'sheet')?.textContent).toBe('Press here and write about this smoke.')
    press(page.element, 'sheet')
    const box = keyed(page.element, 'box') as HTMLTextAreaElement
    box.value = 'Toasty.'
    key(box, 'Escape')
    expect(acts.write).toHaveBeenCalledWith('Toasty.')
    expect(acts.leave).not.toHaveBeenCalled()
  })

  it('keeps the words when the focus moves to another control, and the focus lands on it as it is drawn again', async () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    press(page.element, 'sheet')
    const box = keyed(page.element, 'box') as HTMLTextAreaElement
    box.value = 'Cedar, then cocoa.'
    keyed(page.element, 'rate-draw-3')!.focus()
    await tick()
    expect(acts.write).toHaveBeenCalledWith('Cedar, then cocoa.')
    expect(page.writing).toBe(false)
    expect(keyed(page.element, 'box')).toBeNull()
    const now = document.activeElement as HTMLElement
    expect(now.dataset['key']).toBe('rate-draw-3')
    expect(page.element.contains(now)).toBe(true)
  })

  it('writes nothing when nothing changed', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    press(page.element, 'sheet')
    press(page.element, 'pen-down')
    expect(acts.write).not.toHaveBeenCalled()
  })

  it('says when the words have not arrived, and offers no pen for them', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet({ text: '', wordsHeld: false }) })
    expect(keyed(page.element, 'sheet')).toBeNull()
    expect(page.element.querySelector('.hc-jflat-pen')).toBeNull()
    expect(page.element.textContent).toContain('have not arrived on this device yet')
  })
})

describe('the lines, marks and burn time', () => {
  it('opens a line\'s drawer from its tab or anywhere on the line, and a tag flies off at a press', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const part = keyed(page.element, 'line-strength')!
    expect(part.getAttribute('aria-label')).toBe('Change Strength')
    expect(keyed(page.element, 'line-flavour')!.getAttribute('aria-label')).toBe('Choose Flavour on the flavour wheel')
    part.click()
    expect(acts.line).toHaveBeenCalledWith('strength', part)
    ;(part.closest('li') as HTMLElement).click()
    expect(acts.line).toHaveBeenCalledTimes(2)
    const tag = keyed(page.element, 'off-strength-full')!
    expect(tag.getAttribute('aria-label')).toBe('Take Full off Strength')
    // No close glyph: the tag itself is lifted off.
    expect(tag.querySelector('svg')).toBeNull()
    tag.click()
    expect(acts.takeOff).toHaveBeenCalledWith('strength', 'full')
    expect(acts.line).toHaveBeenCalledTimes(2)
  })

  it('never offers to take a flavour off: its tags are read, and pressing one opens the wheel', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    expect(keyed(page.element, 'off-flavour-cedar')).toBeNull()
    const line = keyed(page.element, 'line-flavour')!.closest('li')!
    const tag = line.querySelector<HTMLElement>('.hc-jflat-tag')!
    expect(tag.tagName).toBe('SPAN')
    // The kit's tag, its family printed as its rule: the wheel's own flavour tag (wheel/flavour-tag.ts, W3-R16), the
    // same tag a flavour is chosen as on the post page and shown as on the wall, never one this page dresses itself.
    expect(tag.classList.contains('hc-journal-tag')).toBe(true)
    expect(tag.classList.contains('hc-flavour-tag')).toBe(true)
    expect(tag.dataset['flavour']).toBe('cedar')
    expect(tag.style.getPropertyValue('--hc-tag-hue')).not.toBe('')
    expect(tag.textContent).toContain('Cedar')
    tag.click()
    expect(acts.line).toHaveBeenCalledWith('flavour', keyed(page.element, 'line-flavour'))
    expect(acts.takeOff).not.toHaveBeenCalled()
  })

  it('lays the entry\'s pictures as prints on the sheet, the count still what a reader hears', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet({ photos: 2 }) })
    expect(page.element.querySelector('.hc-jflat-photos')!.textContent).toBe('2 pictures of this smoke')
    expect(page.element.querySelector('.hc-jflat-print')).toBeNull()
    const first = 'a'.repeat(64), second = 'b'.repeat(64)
    page.update({ kind: 'sheet', sheet: sheet({ photos: 2, prints: [{ sig: first, url: 'blob:first' }, { sig: second, url: 'blob:second' }] }) })
    const pile = page.element.querySelector<HTMLElement>('.hc-jflat-prints')!
    expect(pile.getAttribute('aria-hidden')).toBe('true')
    expect([...pile.querySelectorAll('.hc-jflat-print img')].map(image => image.getAttribute('src'))).toEqual(['blob:first', 'blob:second'])
    // Each lies at the turn its signature gives it: the same print, the same turn.
    const turns = [...pile.querySelectorAll<HTMLElement>('.hc-jflat-print')].map(print => print.style.getPropertyValue('--hc-jflat-lie'))
    expect(turns.every(turn => /^-?\d+(\.\d+)?deg$/.test(turn))).toBe(true)
    const count = page.element.querySelector('.hc-jflat-photos')!
    expect(count.textContent).toBe('2 pictures of this smoke')
    expect(count.classList.contains('is-heard')).toBe(true)
  })

  it('cuts nothing silently: where the pile does not hold every picture, the count stays in sight under it', () => {
    const page = mount()
    const laid = ['a', 'b', 'c'].map(letter => ({ sig: letter.repeat(64), url: `blob:${letter}` }))
    page.update({ kind: 'sheet', sheet: sheet({ photos: 5, prints: laid }) })
    expect(page.element.querySelectorAll('.hc-jflat-print')).toHaveLength(3)
    const count = page.element.querySelector('.hc-jflat-photos')!
    expect(count.textContent).toBe('5 pictures of this smoke')
    expect(count.classList.contains('is-heard')).toBe(false)
    // Two pictures, one held here: one print, and the count in sight.
    page.update({ kind: 'sheet', sheet: sheet({ photos: 2, prints: laid.slice(0, 1) }) })
    expect(page.element.querySelectorAll('.hc-jflat-print')).toHaveLength(1)
    expect(page.element.querySelector('.hc-jflat-photos')!.classList.contains('is-heard')).toBe(false)
    // Only what is visually hidden is the count every print already shows.
    expect(flatJournalStyle()).toMatch(/\.hc-jflat-photos\.is-heard\{[^}]*clip-path:inset\(50%\)/)
  })

  it('sets a mark with the board\'s pegs, by a press and by the arrow keys; the mark pressed again is taken back; Backspace clears', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const four = keyed(page.element, 'rate-draw-4')!
    expect(four.getAttribute('role')).toBe('radio')
    expect(four.getAttribute('aria-label')).toBe('Draw: 4 of 5')
    expect(keyed(page.element, 'rate-draw-3')!.getAttribute('aria-checked')).toBe('true')
    expect(keyed(page.element, 'rate-draw-3')!.tabIndex).toBe(0)
    // Three pegs drawn up and two sitting in their holes; nothing else says the count.
    const row = four.closest('.hc-jflat-mark-row')!
    expect(row.querySelectorAll('.hc-marks-hole.is-up')).toHaveLength(3)
    expect(row.querySelectorAll('.hc-marks-hole:not(.is-up)')).toHaveLength(2)
    expect(row.textContent).toBe('Draw')
    four.click()
    expect(acts.rate).toHaveBeenCalledWith('draw', 4)
    // The mark held, pressed again, is taken back, as on the board.
    keyed(page.element, 'rate-draw-3')!.click()
    expect(acts.rate).toHaveBeenLastCalledWith('draw', null)
    key(keyed(page.element, 'rate-draw-3')!, 'ArrowLeft')
    expect(acts.rate).toHaveBeenLastCalledWith('draw', 2)
    key(keyed(page.element, 'rate-draw-3')!, 'ArrowRight')
    expect(acts.rate).toHaveBeenLastCalledWith('draw', 4)
    key(keyed(page.element, 'rate-draw-3')!, 'Backspace')
    expect(acts.rate).toHaveBeenLastCalledWith('draw', null)
    expect(keyed(page.element, 'clear-draw')).toBeNull()
  })

  it('turns the watch by the arrow keys, and takes the minutes written on a rule, refusing what they cannot be', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const dial = keyed(page.element, 'minutes-dial')!
    expect(dial.getAttribute('role')).toBe('slider')
    expect(dial.getAttribute('aria-valuetext')).toBe('75 minutes')
    expect(dial.querySelector('.hc-marks-watch-art')).toBeTruthy()
    // The timepiece's face: the burn time in figures, by the room's clock.
    expect(dial.querySelector('.hc-marks-watch-figures')!.textContent).toBe('1:15')
    // No stepper buttons: the watch is the object turned.
    expect(keyed(page.element, 'minutes-more')).toBeNull()
    key(dial, 'ArrowUp')
    expect(acts.minutes).toHaveBeenLastCalledWith(80)
    key(keyed(page.element, 'minutes-dial')!, 'ArrowDown')
    expect(acts.minutes).toHaveBeenLastCalledWith(70)
    key(keyed(page.element, 'minutes-dial')!, 'PageUp')
    expect(acts.minutes).toHaveBeenLastCalledWith(90)
    press(page.element, 'minutes-write')
    const line = keyed(page.element, 'minutes-box') as HTMLInputElement
    expect(document.activeElement).toBe(line)
    line.value = 'an hour'
    key(line, 'Enter')
    expect(page.element.textContent).toContain('Write a whole number of minutes, from 1 to 1440.')
    ;(keyed(page.element, 'minutes-box') as HTMLInputElement).value = '95'
    key(keyed(page.element, 'minutes-box')!, 'Enter')
    expect(acts.minutes).toHaveBeenLastCalledWith(95)
  })

  it('reads an untimed smoke as not timed yet, and does not go below it', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet({ minutes: null }) })
    expect(page.element.textContent).toContain('Not timed yet')
    key(keyed(page.element, 'minutes-dial')!, 'ArrowDown')
    expect(acts.minutes).not.toHaveBeenCalled()
  })

  it('leaves out a part the entry does not hold', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet({ lines: [], ratings: null, minutes: undefined, shelf: [] }) })
    expect(page.element.querySelector('.hc-jflat-lines')).toBeNull()
    expect(page.element.querySelector('.hc-jflat-marks')).toBeNull()
    expect(page.element.querySelector('.hc-jflat-minutes')).toBeNull()
    expect(page.element.querySelector('.hc-jflat-shelf')).toBeNull()
  })

  it('brings a part from the shelf at a press, and steps the shelf aside while a drawer is out', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const tag = keyed(page.element, 'shelf-aspect:pairing')!
    tag.click()
    expect(acts.shelf).toHaveBeenCalledWith('aspect:pairing', tag)
    page.drawer(true)
    expect(page.element.classList.contains('has-drawer')).toBe(true)
    expect(flatJournalStyle()).toMatch(/\.hc-jflat\.has-drawer \.hc-jflat-shelf\{[^}]*opacity:0/)
    expect(page.surface.classList.contains('hc-jflat-drawers')).toBe(true)
  })
})

describe('reach', () => {
  it('keeps the focus on the same control across a redraw', () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    keyed(page.element, 'rate-burn-1')!.focus()
    page.update({ kind: 'sheet', sheet: sheet({ ratings: [{ word: 'draw', label: 'Draw', mark: 3 }, { word: 'burn', label: 'Burn', mark: 2 }] }) })
    expect((document.activeElement as HTMLElement).dataset['key']).toBe('rate-burn-1')
  })

  it('never redraws a press away while the pointer is still down on it', async () => {
    const page = mount()
    page.update({ kind: 'sheet', sheet: sheet() })
    const dab = keyed(page.element, 'rate-burn-2')!
    dab.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    page.update({ kind: 'sheet', sheet: sheet({ ratings: [{ word: 'draw', label: 'Draw', mark: 4 }, { word: 'burn', label: 'Burn', mark: null }] }) })
    expect(dab.isConnected).toBe(true)
    window.dispatchEvent(new Event('pointerup'))
    await tick()
    expect(dab.isConnected).toBe(false)
    expect(keyed(page.element, 'rate-draw-4')!.getAttribute('aria-checked')).toBe('true')
  })

  it('leaves on Escape and from the way out', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    key(page.element, 'Escape')
    press(page.element, 'leave')
    expect(acts.leave).toHaveBeenCalledTimes(2)
  })

  it('gives a reader nothing to press but the way out', () => {
    const page = mount({ leave: vi.fn() })
    page.update({ kind: 'sheet', sheet: sheet({ editable: false, shelf: [] }) })
    const buttons = [...page.element.querySelectorAll('button')].map(button => button.dataset['key'])
    expect(buttons).toEqual(['leave'])
    expect(page.element.querySelector('[role="slider"], [role="radio"], input, textarea')).toBeNull()
    expect(page.element.textContent).toContain('Draw: 3 of 5')
    expect(page.element.textContent).toContain('75 minutes')
    expect(page.element.textContent).toContain('A slow, even burn.')
  })

  it('says what was kept with a tick, and a failure in words beside its sign, with a way to try again', () => {
    const acts = actions()
    const page = mount(acts)
    page.update({ kind: 'sheet', sheet: sheet() })
    const region = page.element.querySelector('[role="status"]')!
    page.say({ tone: 'kept', words: 'Kept on this entry.' })
    expect(region.textContent).toBe('Kept on this entry.')
    expect(region.querySelector('svg')).toBeTruthy()
    page.say({ tone: 'failed', words: 'That change was not kept.', again: true })
    expect(region.classList.contains('is-failed')).toBe(true)
    press(page.element, 'again')
    expect(acts.again).toHaveBeenCalledOnce()
  })

  it('makes every press at least the touch size', () => {
    const css = flatJournalStyle()
    for (const name of [
      'hc-jflat-leave', 'hc-jflat-tag', 'hc-jflat-part', 'hc-jflat-quiet', 'hc-jflat-band', 'hc-jflat-band-ask',
      'hc-jflat-cigar', 'hc-jflat-pen', 'hc-jflat-seal', 'hc-jflat-band-line', 'hc-jflat-rule-input',
    ]) {
      const rule = new RegExp(`\\.${name}\\{[^}]*(min-height|height):2\\.75rem`)
      expect(css, name).toMatch(rule)
    }
  })

  it('draws nothing that reads as a form: no bordered field, no bordered or filled button', () => {
    const css = flatJournalStyle()
    expect(css).not.toMatch(/hc-jflat-btn|is-solid|hc-jflat-field|hc-jflat-step|hc-jflat-clear/)
    expect(css).not.toMatch(/border:[^;}]*solid/)
    expect(css).not.toMatch(/var\(--journal-accent-fill\)/)
  })

  it('keeps every move to motion that reduced motion takes away', () => {
    const css = flatJournalStyle()
    const still = css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'))
    for (const name of ['.hc-jflat-part', '.hc-jflat-blank:hover', '.hc-jflat-ghost', '.hc-jflat-cigar-bands.is-settling']) {
      expect(still, name).toContain(name)
    }
    // The tags' moves are the tag part's, and so is their stillness: no lean, and nothing flies (`tagMoves`).
    expect(TAG_CSS.slice(TAG_CSS.indexOf('@media (prefers-reduced-motion:reduce)'))).toContain('--hc-tag-lean-x:0deg')
  })

  it('lays out by logical sides, so a right-to-left language mirrors the page', () => {
    const css = flatJournalStyle()
    expect(css).not.toMatch(/[{;](left|right|padding-left|padding-right|margin-left|margin-right):/)
    // The tag's hole is the tag part's, set by a logical side.
    expect(TAG_CSS).toMatch(/\.hc-journal-tag::after\{[^}]*inset-inline-start:/)
    expect(TAG_CSS).not.toMatch(/[{;](left|right|padding-left|padding-right|margin-left|margin-right):/)
  })
})

describe('the look and the words', () => {
  it('writes no colour of its own in any file here', () => {
    for (const file of readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))) {
      const text = readFileSync(join(here, file), 'utf8')
      expect(text, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![-\w])/)
      expect(text, file).not.toMatch(/\brgba?\(\s*\d/)
      expect(text, file).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/)
    }
  })

  it('says every key it uses from its own fragment', () => {
    const english = FRAGMENT['en']!
    const stems = new Set(Object.keys(english).map(key => key.replace(/\.(one|other)$/, '')))
    for (const file of readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))) {
      const text = readFileSync(join(here, file), 'utf8')
      for (const [key] of text.matchAll(/journal\.flat\.[a-zA-Z.]+[a-zA-Z]/g)) {
        expect(english[key] !== undefined || stems.has(key), `${file}: ${key}`).toBe(true)
      }
    }
  })

  it('is whole in all fourteen languages, every hole kept', () => {
    const locales = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
    expect(Object.keys(FRAGMENT).sort()).toEqual([...locales].sort())
    const english = FRAGMENT['en']!
    const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]!).sort()
    for (const locale of locales) {
      const words = FRAGMENT[locale]!
      expect(Object.keys(words).sort(), locale).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(words)) {
        expect(key.startsWith('journal.flat.'), key).toBe(true)
        expect(text.trim(), `${locale} ${key}`).not.toBe('')
        expect(holes(text), `${locale} ${key}`).toEqual(holes(english[key]!))
      }
    }
  })
})
