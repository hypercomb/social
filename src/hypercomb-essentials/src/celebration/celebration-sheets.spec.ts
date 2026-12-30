// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EVENING_LOOK, LOOK } from '../revolucionstyle.com/decor/look/journal-look.js'
import { PAGES_CSS } from '../revolucionstyle.com/decor/scene/pages/pages-sheet.js'
import { celebrationFrame, type CelebrationFrame, type CelebrationFrameOptions, type FamilyState } from './celebration-sheets.js'
import { CELEBRATION_PAGES_ID, PLAIN_PAGE_CSS, forCelebration, layPagesSheets, lookStyle } from './celebration-style.js'

let frame: CelebrationFrame | null = null
afterEach(() => { frame?.dispose(); frame = null; document.body.replaceChildren() })

const said = async (): Promise<{ ok: boolean; words: string }> => ({ ok: true, words: 'Done.' })
const make = (over: Partial<CelebrationFrameOptions> = {}): CelebrationFrame => {
  frame = celebrationFrame({
    title: 'Ada Marsh', words: '1931 to 2026\nA gardener.', picture: '', keeper: true,
    looks: [{ sig: '1'.repeat(64), name: 'Day' }, { sig: '2'.repeat(64), name: 'Evening' }], lookSig: '1'.repeat(64),
    waitingWord: 'Waiting', pictureSrc: async () => '',
    onClose: () => undefined, onEscape: () => undefined, onBegin: said,
    ...over,
  })
  document.body.append(frame.element)
  return frame
}
const q = <T extends Element = HTMLElement>(selector: string): T | null => document.querySelector<T>(selector)
const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)]
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

const FAMILY: FamilyState = {
  invite: { link: 'https://ada.example/ada', until: 1_800_000_000 },
  keepers: { own: 'tom.example', shared: false, others: ['ines.example'], behind: [{ host: 'ines.example', lacks: 2 }] },
  unshared: 3, backup: 1, address: 'ada.example',
}

describe('the celebration\'s frame', () => {
  it('says whose life it is over the place the pages are laid, and nothing else', () => {
    const at = make()
    expect(q('.hc-cel-name')?.textContent).toBe('Ada Marsh')
    expect(q('.hc-cel-line')?.textContent).toBe('1931 to 2026')
    expect(at.pages.childElementCount).toBe(0)
    expect(q('.hc-cel-tool')?.textContent).toBe('Family')
  })

  it('gives a visitor no family sheet, and tells them how to keep a copy', () => {
    make({ keeper: false, door: 'ada.example' })
    expect(q('.hc-cel-tool')).toBeNull()
    q<HTMLButtonElement>('.hc-cel-who')!.click()
    expect(q('.hc-cel-over')?.textContent).toContain('follow ada.example')
    expect(q('.hc-cel-over form')).toBeNull()
  })

  it('begins a celebration only once it has a name', async () => {
    const onBegin = vi.fn(said)
    make({ title: '', words: '', begin: true, onBegin, onFollow: said, onFollowHost: said })
    const form = q<HTMLFormElement>('.hc-cel-over form.hc-cel-sheet')!
    form.requestSubmit()
    expect(onBegin).not.toHaveBeenCalled()
    expect(q('.hc-cel-said')?.textContent).toBe('Write their name first.')
    form.querySelector<HTMLInputElement>('input[type="text"]')!.value = '  Ada   Marsh '
    form.requestSubmit()
    expect(onBegin).toHaveBeenCalledWith({ title: 'Ada Marsh', words: '', picture: null })
    // It is the whole page: there is nothing under it to go back to.
    expect(frame!.back()).toBe(false)
  })

  it('lists what the people followed already share on the sheet a celebration is begun on', async () => {
    const onFollow = vi.fn(said)
    const at = make({ title: '', words: '', begin: true, onFollow, onFollowHost: said })
    at.setFound([{ sig: '3'.repeat(64), title: 'Ada Marsh', words: 'A gardener.', hosts: ['ines.example'] }])
    expect(q('.hc-cel-found-name')?.textContent).toBe('Ada Marsh')
    q<HTMLButtonElement>('.hc-cel-found-one button')!.click()
    expect(onFollow).toHaveBeenCalledWith(expect.objectContaining({ sig: '3'.repeat(64) }))
  })

  it('shows the family who keeps it, what is not shared or backed up yet, and the link people are invited with', async () => {
    const onSharePages = vi.fn(said), onFamilyOpen = vi.fn()
    const at = make({ onSharePages, onShare: said, onBackUp: said, onFollowHost: said, onFamilyOpen })
    q<HTMLButtonElement>('.hc-cel-tool')!.click()
    expect(onFamilyOpen).toHaveBeenCalled()
    at.setFamily(FAMILY)
    const sheet = q('.hc-cel-over')!
    expect(sheet.querySelector<HTMLInputElement>('input[readonly]')?.value).toBe('https://ada.example/ada')
    expect(sheet.textContent).toContain('3 pages are kept here and not shared yet.')
    expect(sheet.textContent).toContain('ines.example has not backed up 2 pages yet.')
    expect(sheet.textContent).toContain('1 page approved on another family host is not on yours yet.')
    all('.hc-cel-over button').find(button => button.textContent === 'Share 3 pages')!.click()
    expect(onSharePages).toHaveBeenCalled()
    await settle()
    // Drawn again with what the press changed, what it came to is still said.
    at.setFamily({ ...FAMILY, unshared: 0 })
    expect(q('.hc-cel-said')?.textContent).toBe('Done.')
    expect(at.back()).toBe(true)
    expect(at.back()).toBe(false)
  })

  it('points to the pages\' own waiting list while nobody is invited', () => {
    const at = make()
    q<HTMLButtonElement>('.hc-cel-tool')!.click()
    at.setFamily({ ...FAMILY, invite: { link: '', until: 0 } })
    expect(q('.hc-cel-over')?.textContent).toContain('open “Waiting” at the foot of the pages')
  })

  it('lets a keeper change the look, and hands Escape to whoever made it', async () => {
    const onLook = vi.fn(said), onEscape = vi.fn()
    make({ onLook, onEscape })
    q<HTMLButtonElement>('.hc-cel-who')!.click()
    const evening = all('.hc-cel-over button').find(button => button.textContent === 'Evening')!
    evening.click()
    await settle()
    expect(onLook).toHaveBeenCalledWith('2'.repeat(64))
    expect(evening.getAttribute('aria-pressed')).toBe('true')
    q('.hc-cel-frame')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('a visitor can hand the celebration on: its address, by a whole row under what is told', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    make({ keeper: false, link: 'https://ada.example/' })
    q<HTMLButtonElement>('.hc-cel-who')!.click()
    const share = all('.hc-cel-over button').find(button => button.textContent === 'Share the link')!
    share.click()
    await settle()
    expect(writeText).toHaveBeenCalledWith('https://ada.example/')
    expect(share.textContent).toBe('Copied.')
    vi.unstubAllGlobals()
  })
})

describe('the journal\'s look, on the celebration', () => {
  it('lays the strip\'s own sheets under this frame\'s id, written once in the journal', () => {
    expect(PAGES_CSS).toContain('#hc-journal-scene-host')
    expect(forCelebration(PAGES_CSS)).not.toContain('#hc-journal-scene-host')
    const pages = document.createElement('div')
    layPagesSheets(pages)
    layPagesSheets(pages)
    expect(pages.id).toBe(CELEBRATION_PAGES_ID)
    expect(pages.querySelectorAll('style')).toHaveLength(2)
    // The strip asks for its sheet by this name and leaves one that is there alone.
    expect(pages.querySelector('style[data-journal-sheet="pages"]')?.textContent).toContain(`#${CELEBRATION_PAGES_ID} .hc-journal-pages`)
  })

  it('leaves the scroll to the journal: no rollers, no torn sides, a plain sheet', () => {
    const laid = forCelebration(PAGES_CSS + PLAIN_PAGE_CSS)
    const plain = forCelebration(PLAIN_PAGE_CSS)
    expect(plain).toContain(`#${CELEBRATION_PAGES_ID} .hc-journal-pages-roller{display:none}`)
    expect(plain).toContain('::before{mask:none;')
    expect(plain).toContain('::after{content:none}')
    // Over the strip's own rules, so after them; and the journal's sheet says nothing of it.
    expect(laid.endsWith(plain)).toBe(true)
    expect(PAGES_CSS).not.toContain('mask:none')
    const pages = document.createElement('div')
    layPagesSheets(pages)
    expect(pages.querySelector('style[data-journal-sheet="pages"]')?.textContent).toContain('-roller{display:none}')
  })

  it('wears a look as the journal\'s colours with the look\'s own laid over them', () => {
    expect(lookStyle(null)).toContain(`--journal-plate:${LOOK.plate}`)
    expect(lookStyle({ colours: { ...EVENING_LOOK } })).toContain(`--journal-plate:${EVENING_LOOK.plate}`)
    expect(lookStyle({ colours: { plate: 'url(x)', nothing: '#ffffff' } })).toContain(`--journal-plate:${LOOK.plate}`)
  })
})
