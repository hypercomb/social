// revolucionstyle.com/journal/post/journal-post-flavour.spec.ts
//
// THE POST PAGE'S FLAVOUR, ON THE ONE WHEEL (W3-R16).
//
// What is proved here, in jsdom, on the page itself:
//   - the flavour part wears the wheel, small; pressed, the one wheel is asked
//     for (the page's \`wheel\` option, the shared hold), rising from the press,
//     on what the part already says;
//   - what the wheel holds lies on the part as the wheel's own tags, posted by
//     their ids; a chosen flavour's tag brings the wheel up again;
//   - the room's flavour chips are gone from the part (the wheel offers every
//     flavour); the room's other answers are the kit's paper tags;
//   - with no wheel to be had, the part answers as any other: the room's tags
//     and the words behind "Write your own";
//   - the page keeps no chip look and no fly-away of its own.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flavourOf } from '../../wheel/flavor-data.js'
import type { FlavourWheelAsk, FlavourWheelOpener } from '../../wheel/flavour-wheel-hold.js'
import { journalPostPage, type JournalPostPageHandle, type RoomView } from './journal-post-page.js'

const here = dirname(fileURLToPath(import.meta.url))
const ENGLISH = (JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as { en: Record<string, string> }).en

let page: JournalPostPageHandle | null = null
afterEach(() => { page?.dispose(); page = null; document.body.replaceChildren() })

const made = (wheel?: FlavourWheelOpener): JournalPostPageHandle => {
  page = journalPostPage({
    title: 'Friday at the lounge', onClose: () => undefined, onInput: () => undefined, onPost: () => undefined, onTakeBack: () => undefined,
    ...(wheel ? { wheel } : {}),
  })
  document.body.append(page.element)
  page.setForm({ aspects: ['moment', 'flavour'], ratings: [] })
  return page
}
const putOn = (key: string): void => {
  page!.element.querySelector<HTMLButtonElement>(`.hc-parts-offer[data-part="${key}"]`)!.click()
  page!.element.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
}
const part = (word: string): HTMLElement => page!.element.querySelector<HTMLElement>(`.hc-jpost-part[data-part="aspect:${word}"]`)!
const ROOM: RoomView = {
  tonight: [], same: { asked: false, cards: [] }, note: '', offered: true,
  choices: [
    { word: 'moment', chips: [{ label: 'Evening', stored: 'evening', count: 2 }] },
    { word: 'flavour', chips: [{ label: 'Cedar', stored: 'cedar', count: 3 }, { label: 'Oak', stored: 'oak', count: 1 }] },
  ],
}

describe('the post page\'s flavour part', () => {
  it('wears the wheel, small, and asks for the one wheel from it, on what the part says', () => {
    const asks: FlavourWheelAsk[] = []
    made(ask => { asks.push(ask); return { close: vi.fn() } })
    putOn('aspect:flavour')
    const opener = part('flavour').querySelector<HTMLButtonElement>('.hc-jpost-wheel')!
    expect(opener.hidden).toBe(false)
    expect(opener.textContent).toBe(ENGLISH['journal.post.flavour.wheel'])
    expect(opener.querySelector('.hc-flavour-wheel-mark')).not.toBeNull()
    expect(opener.getAttribute('aria-haspopup')).toBe('dialog')
    // Put on the surface, the part's first stop is the wheel.
    expect(document.activeElement).toBe(opener)
    opener.click()
    expect(asks).toHaveLength(1)
    expect(asks[0]!.chosen).toEqual([])
    expect(asks[0]!.from).toBeTruthy()
    // What the wheel holds lies on the part as its own tags, and is posted by the ids.
    asks[0]!.changed(['cedar', 'black-pepper'])
    const tags = [...part('flavour').querySelectorAll<HTMLButtonElement>('.hc-jpost-tokens.is-picked button')]
    expect(tags.map(tag => tag.dataset['flavour'])).toEqual(['cedar', 'black-pepper'])
    expect(tags.every(tag => tag.classList.contains('hc-flavour-tag') && tag.dataset['chosen'] === 'true')).toBe(true)
    expect(tags.map(tag => tag.textContent)).toEqual([flavourOf('cedar').label, flavourOf('black-pepper').label])
    expect(tags[0]!.getAttribute('aria-label')).toBe(ENGLISH['journal.post.flavour.change']!.replace('{value}', flavourOf('cedar').label))
    expect(page!.fields().aspects['flavour']).toBe('cedar, black-pepper')
    // A chosen flavour brings the wheel up again, rising from its tag, on the whole selection.
    tags[1]!.click()
    expect(asks).toHaveLength(2)
    expect(asks[1]!.chosen).toEqual(['cedar', 'black-pepper'])
    // Let go in the wheel: gone from the part.
    asks[1]!.changed(['black-pepper'])
    expect(page!.fields().aspects['flavour']).toBe('black-pepper')
  })

  it('lays none of the room\'s flavour chips on the part; the room\'s other answers are the kit\'s paper tags', () => {
    made(() => ({ close: vi.fn() }))
    putOn('aspect:moment')
    putOn('aspect:flavour')
    page!.setRoom(ROOM)
    expect(part('flavour').querySelectorAll('.hc-jpost-used button')).toHaveLength(0)
    expect(part('flavour').querySelector<HTMLElement>('.hc-jpost-used')!.hidden).toBe(true)
    const moment = part('moment').querySelector<HTMLButtonElement>('.hc-jpost-used button')!
    expect(moment.classList.contains('hc-journal-tag')).toBe(true)
    expect(moment.textContent).toBe('Evening (2)')
    // The room's choices read back: a flavour as the wheel's own tag, shown.
    const shown = [...page!.element.querySelectorAll<HTMLElement>('.hc-jpost-choice .hc-jpost-token')]
    expect(shown.map(one => one.textContent)).toEqual(['Evening (2)', `${flavourOf('cedar').label} (3)`, `${flavourOf('oak').label} (1)`])
    expect(shown.slice(1).every(one => one.classList.contains('hc-flavour-tag') && one.tagName === 'SPAN')).toBe(true)
  })

  it('with no wheel to be had, answers as any other part: the room\'s tags and the words behind "Write your own"', () => {
    made(() => null)
    putOn('aspect:flavour')
    page!.setRoom(ROOM)
    part('flavour').querySelector<HTMLButtonElement>('.hc-jpost-wheel')!.click()
    expect(part('flavour').querySelector<HTMLElement>('.hc-jpost-wheel')!.hidden).toBe(true)
    expect(part('flavour').querySelector('.hc-jpost-write')!.getAttribute('aria-expanded')).toBe('true')
    const offered = [...part('flavour').querySelectorAll<HTMLButtonElement>('.hc-jpost-used button')]
    expect(offered.map(one => one.dataset['flavour'])).toEqual(['cedar', 'oak'])
    offered[0]!.click()
    expect(page!.fields().aspects['flavour']).toBe('cedar')
  })

  it('puts the wheel away when the page goes', () => {
    const close = vi.fn()
    made(() => ({ close }))
    putOn('aspect:flavour')
    part('flavour').querySelector<HTMLButtonElement>('.hc-jpost-wheel')!.click()
    page!.dispose()
    page = null
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('keeps no chip look and no fly-away of its own: every answer is the kit\'s tag', () => {
    const code = readFileSync(join(here, 'journal-post-page.ts'), 'utf8')
    expect(code).not.toMatch(/const fly = |tag\.animate\(/)
    const style = readFileSync(join(here, 'journal-post-style.ts'), 'utf8')
    expect(style).not.toMatch(/\.hc-jpost-token[^{]*\{[^}]*(background|box-shadow|border-radius)/)
  })
})
