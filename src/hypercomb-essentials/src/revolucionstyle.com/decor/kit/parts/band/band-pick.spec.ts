// @vitest-environment jsdom
//
// THE ROW THAT CHOOSES THE CIGAR'S OWN BAND: what it says with nothing worn
// and with a band worn, that a picture comes only from a file input the
// participant presses, that the picture chosen is taken and worn at once,
// that the band comes off there in the row, and that a picture that cannot
// be kept is said and nothing is worn.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TOUCH_MIN_REM } from '../../../look/journal-look.js'
import { BAND_PICK_CLASS, BAND_PICK_KEYS, bandPick, type BandPick, type BandPickAsk } from './band-pick.js'
import WORDS from './words/words.json'

const EN = WORDS.en as Readonly<Record<string, string>>
const SIG = 'a'.repeat(64), OTHER = 'b'.repeat(64)
let made: BandPick | null = null
afterEach(() => { made?.dispose(); made = null; document.body.replaceChildren(); vi.restoreAllMocks() })

function row(start: string | null = null, more: Partial<BandPickAsk> = {}) {
  let worn = start
  const wears: (string | null)[] = [], taken: Blob[] = []
  const host = document.createElement('div')
  document.body.append(host)
  made = bandPick(host, {
    worn: () => worn,
    picture: async () => new Blob(['x'], { type: 'image/webp' }),
    take: async picture => { taken.push(picture); return OTHER },
    wear: sig => { worn = sig; wears.push(sig) },
    ...more,
  })
  host.append(made.element)
  const q = <T extends HTMLElement = HTMLElement>(part: string): T => made!.element.querySelector<T>(`.${BAND_PICK_CLASS}-${part}`)!
  const file = made.element.querySelector<HTMLInputElement>('input[type="file"]')!
  const choose = async (picture: Blob | null): Promise<void> => {
    Object.defineProperty(file, 'files', { configurable: true, value: picture ? [picture] : [] })
    file.dispatchEvent(new Event('change'))
    for (let i = 0; i < 6; i++) await Promise.resolve()
  }
  return { host, q, file, choose, wears, taken, set: (sig: string | null) => { worn = sig } }
}

describe('the row that chooses the cigar\'s own band', () => {
  it('says every word it says in the band\'s own fragment, in every language', () => {
    for (const [locale, words] of Object.entries(WORDS as Record<string, Record<string, string>>)) {
      for (const key of Object.values(BAND_PICK_KEYS)) expect(words[key], `${locale} ${key}`).toBeTruthy()
    }
  })

  it('with nothing worn is one press that asks for a photo, and no way to take one off', () => {
    const it_ = row()
    expect(it_.q('press').textContent).toBe(EN[BAND_PICK_KEYS.pick])
    expect([it_.q('off').hidden, it_.q('preview').hidden]).toEqual([true, true])
  })

  it('takes a picture only from a file input the participant presses: pictures, never a camera asked of the page', () => {
    const it_ = row()
    expect([it_.file.type, it_.file.accept, it_.file.hasAttribute('capture'), it_.file.hidden]).toEqual(['file', 'image/*', false, true])
    const opened = vi.spyOn(it_.file, 'click').mockImplementation(() => {})
    it_.q('press').click()
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('keeps the picture chosen and wears it at once: a small picture of it, and a way to take it off', async () => {
    const it_ = row()
    const picture = new Blob(['band'], { type: 'image/png' })
    await it_.choose(picture)
    expect([it_.taken, it_.wears]).toEqual([[picture], [OTHER]])
    expect(it_.q('press').textContent).toBe(EN[BAND_PICK_KEYS.worn])
    expect(it_.q('press').getAttribute('aria-description')).toBe(EN[BAND_PICK_KEYS.change])
    expect([it_.q('off').hidden, it_.q('off').textContent, it_.q('preview').hidden]).toEqual([false, EN[BAND_PICK_KEYS.remove], false])
    // The same picture can be chosen again.
    expect(it_.file.value).toBe('')
  })

  it('takes the band off there in the row', async () => {
    const it_ = row(SIG)
    expect([it_.q('off').hidden, it_.q('press').textContent]).toEqual([false, EN[BAND_PICK_KEYS.worn]])
    it_.q('off').click()
    expect(it_.wears).toEqual([null])
    expect([it_.q('off').hidden, it_.q('preview').hidden, it_.q('press').textContent]).toEqual([true, true, EN[BAND_PICK_KEYS.pick]])
  })

  it('says so where a picture cannot be kept, and wears nothing', async () => {
    const it_ = row(null, { take: async () => null })
    await it_.choose(new Blob(['not a picture']))
    expect(it_.wears).toEqual([])
    expect([it_.q('note').hidden, it_.q('note').textContent, it_.q('note').getAttribute('role')]).toEqual([false, EN[BAND_PICK_KEYS.refused], 'status'])
    expect(it_.q('off').hidden).toBe(true)
  })

  it('says it is busy while a picture is being kept, and takes no second one meanwhile', async () => {
    let done: (sig: string | null) => void = () => {}
    const it_ = row(null, { take: () => new Promise<string | null>(resolve => { done = resolve }) })
    const opened = vi.spyOn(it_.file, 'click').mockImplementation(() => {})
    await it_.choose(new Blob(['band']))
    expect([it_.q('press').getAttribute('aria-busy'), it_.q('press').textContent]).toEqual(['true', EN[BAND_PICK_KEYS.taking]])
    it_.q('press').click()
    expect(opened).not.toHaveBeenCalled()
    done(OTHER)
    for (let i = 0; i < 6; i++) await Promise.resolve()
    expect([it_.q('press').getAttribute('aria-busy'), it_.wears]).toEqual(['false', [OTHER]])
  })

  it('shows what is worn again when it changed from outside', () => {
    const it_ = row()
    it_.set(SIG)
    made!.refresh()
    expect([it_.q('off').hidden, it_.q('press').textContent]).toEqual([false, EN[BAND_PICK_KEYS.worn]])
  })

  it('is a row a hand can press: a touch tall at least, by its sheet', () => {
    const it_ = row()
    const css = it_.host.querySelector('style[data-journal-sheet="band-pick"]')!.textContent!
    expect(css).toContain(`min-height:${Math.max(TOUCH_MIN_REM, 3)}rem`)
    expect(css).toContain(`min-width:${TOUCH_MIN_REM}rem`)
  })
})
