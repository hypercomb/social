// @vitest-environment jsdom
// revolucionstyle.com/decor/scene/writing/writing-aids.spec.ts
//
// The writing box's aids (D-45): the rail adds a part's line, the rows offer
// what can be written where the caret is, and the lines are ordered by hand.

import { afterEach, describe, expect, it } from 'vitest'
import {
  AIDS_OFFERS_CLASS, AIDS_RAIL_CLASS, WritingAids, writingLineContext, writingMoveLine, writingOffers, writingOpenPart, writingTake,
  type WritingAid,
} from './writing-aids.js'

const aid = (name: string, part: string, answers: readonly string[], names = false): WritingAid =>
  ({ name, part, label: `the ${name}`, ...(names ? { names: true } : {}), choices: () => answers })

const BURN = aid('burn', 'Burn', ['Razor even', 'Even', 'A little wavy', 'Canoed'])
const STRENGTH = aid('strength', 'Strength', ['Mild', 'Medium', 'Full'])
const FLAVOUR = aid('flavour', 'Flavour', ['Cedar', 'Cocoa', 'Leather'])
const CIGAR = aid('cigar', 'Cigar', ['Revolución Toro', 'Revolución Robusto'], true)
const AIDS = [CIGAR, STRENGTH, BURN, FLAVOUR]
const HEARD = new Map(AIDS.map(one => [one.name, one.choices() as readonly string[]]))
const labels = (text: string, caret = text.length): string[] => writingOffers(text, caret, AIDS, HEARD).map(offer => offer.label)

describe('what is being typed', () => {
  it('reads the caret\'s line, the part it opens with, and what is typed after the last comma', () => {
    const text = 'Revolución Toro\nFlavour: Cedar, co'
    const at = writingLineContext(text, text.length, AIDS)
    expect(at).toMatchObject({ index: 1, line: 'Flavour: Cedar, co', typed: 'co' })
    expect(at.aid).toBe(FLAVOUR)
    expect(text.slice(at.from)).toBe(' co')
    expect(writingLineContext(text, 4, AIDS)).toMatchObject({ index: 0, aid: null, typed: 'Revolución Toro' })
    // A part nothing in the room answers is only a line.
    expect(writingLineContext('Notes: fine', 11, AIDS).aid).toBeNull()
  })
})

describe('what is offered', () => {
  it('on a part\'s line: its answers, narrowed by what is typed, never one the line already says', () => {
    expect(labels('Toro\nBurn: ')).toEqual(['Razor even', 'Even', 'A little wavy', 'Canoed'])
    expect(labels('Toro\nBurn: ev')).toEqual(['Razor even', 'Even'])
    expect(labels('Toro\nFlavour: Cedar, ')).toEqual(['Cocoa', 'Leather'])
    expect(labels('Toro\nFlavour: Cedar, co')).toEqual(['Cocoa'])
  })

  it('on an empty line below the first: every part the page has not said; typed, the parts that begin with it', () => {
    expect(labels('Toro\nBurn: Even\n')).toEqual(['Strength:', 'Flavour:'])
    expect(labels('Toro\nfl')).toEqual(['Flavour:'])
    expect(labels('Toro\nzz')).toEqual([])
  })

  it('on the first line: the cigars that begin with what is typed, and nothing on an empty page', () => {
    expect(labels('')).toEqual([])
    expect(labels('rev')).toEqual(['Revolución Toro', 'Revolución Robusto'])
    expect(labels('Revolución To')).toEqual(['Revolución Toro'])
  })

  it('a part whose answers are not heard yet offers none', () => {
    expect(writingOffers('Toro\nBurn: ', 11, AIDS, new Map())).toEqual([])
  })
})

describe('writing what was offered', () => {
  const take = (text: string, label: string): string => {
    const offer = writingOffers(text, text.length, AIDS, HEARD).find(one => one.label === label)!
    const done = writingTake(text, text.length, offer, AIDS)
    expect(done.caret).toBe(done.text.length)
    return done.text
  }

  it('an answer takes the place of what was typed for it, after the colon or the comma', () => {
    expect(take('Toro\nBurn: ev', 'Even')).toBe('Toro\nBurn: Even')
    expect(take('Toro\nBurn:', 'Canoed')).toBe('Toro\nBurn: Canoed')
    expect(take('Toro\nFlavour: Cedar, co', 'Cocoa')).toBe('Toro\nFlavour: Cedar, Cocoa')
  })

  it('a part opens its line in place of what was typed; a cigar is written on the first line', () => {
    expect(take('Toro\nfl', 'Flavour:')).toBe('Toro\nFlavour: ')
    const offer = writingOffers('rev\nBurn: Even', 3, AIDS, HEARD)[0]!
    expect(writingTake('rev\nBurn: Even', 3, offer, AIDS)).toEqual({ text: 'Revolución Toro\nBurn: Even', caret: 15 })
  })
})

describe('the rail', () => {
  it('goes to a part\'s line where the page has it, ready for another answer', () => {
    expect(writingOpenPart('Toro\nBurn: Even\nnotes', 0, BURN)).toEqual({ text: 'Toro\nBurn: Even, \nnotes', caret: 17 })
    expect(writingOpenPart('Toro\nBurn: ', 0, BURN)).toEqual({ text: 'Toro\nBurn: ', caret: 11 })
  })

  it('opens the line where the caret is: on a blank line, else under the caret\'s line', () => {
    expect(writingOpenPart('Toro\n', 5, BURN)).toEqual({ text: 'Toro\nBurn: ', caret: 11 })
    expect(writingOpenPart('Toro\nnotes', 2, BURN)).toEqual({ text: 'Toro\nBurn: \nnotes', caret: 11 })
    expect(writingOpenPart('', 0, BURN)).toEqual({ text: 'Burn: ', caret: 6 })
  })

  it('the thing that names the cigar goes to the first line', () => {
    expect(writingOpenPart('Toro\nBurn: Even', 12, CIGAR)).toEqual({ text: 'Toro\nBurn: Even', caret: 4 })
  })
})

describe('the order is the writer\'s', () => {
  it('moves the caret\'s line up or down, the caret going with it, and stops at the ends', () => {
    const text = 'Toro\nBurn: Even\nFlavour: Cedar'
    expect(writingMoveLine(text, 8, 1)).toEqual({ text: 'Toro\nFlavour: Cedar\nBurn: Even', caret: 23 })
    expect(writingMoveLine(text, 8, -1)).toEqual({ text: 'Burn: Even\nToro\nFlavour: Cedar', caret: 3 })
    expect(writingMoveLine(text, 2, -1)).toEqual({ text, caret: 2 })
    expect(writingMoveLine(text, text.length, 1)).toEqual({ text, caret: text.length })
  })
})

describe('on the screen', () => {
  afterEach(() => { document.body.replaceChildren() })

  const WORDS = { rail: 'Add to the page', offered: 'Suggestions', up: 'Move up', down: 'Move down', done: 'Done' }
  const setUp = (value = ''): { host: HTMLElement; box: HTMLTextAreaElement; aids: WritingAids; done: { count: number } } => {
    const host = document.createElement('div')
    host.id = 'hc-journal-scene-host'
    const box = document.createElement('textarea')
    box.value = value
    host.appendChild(box)
    document.body.appendChild(host)
    box.focus()
    box.setSelectionRange(value.length, value.length)
    const done = { count: 0 }
    return { host, box, aids: new WritingAids(host, box, AIDS, WORDS, () => { done.count++ }), done }
  }
  const rail = (host: HTMLElement): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(`.${AIDS_RAIL_CLASS} button`)]
  const rows = (host: HTMLElement): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(`.${AIDS_OFFERS_CLASS} button`)]
  /** A press and its click, as a finger or a mouse gives them. */
  const tap = (button: HTMLElement): void => {
    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    button.click()
  }
  const heard = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

  it('stands a button for each thing, then the line moves and done; a press never takes the pen', async () => {
    const { host, box, done } = setUp('Toro\n')
    expect(rail(host).map(button => button.querySelector('span')?.textContent)).toEqual(['Cigar', 'Strength', 'Burn', 'Flavour', '\u2191', '\u2193', 'Done'])
    const burn = rail(host)[2]!
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    burn.dispatchEvent(press)
    expect(press.defaultPrevented).toBe(true)
    let written = 0
    box.addEventListener('input', () => { written++ })
    burn.click()
    expect(box.value).toBe('Toro\nBurn: ')
    expect(written).toBe(1)
    expect(document.activeElement).toBe(box)
    await heard()
    expect(rows(host).map(row => row.textContent)).toEqual(['Razor even', 'Even', 'A little wavy', 'Canoed'])
    tap(rows(host)[1]!)
    expect(box.value).toBe('Toro\nBurn: Even')
    tap(rail(host)[6]!)
    expect(done.count).toBe(1)
  })

  it('a click whose press began elsewhere does nothing: the tap that opened the box cannot press what came up under it', async () => {
    const { host, box, done } = setUp('Toro\n')
    await heard()
    rail(host)[2]!.click()
    rows(host)[0]?.click()
    rail(host)[6]!.click()
    expect(box.value).toBe('Toro\n')
    expect(done.count).toBe(0)
  })

  it('Tab writes the first row; Alt and an arrow move the line; dropped, nothing is left', async () => {
    const { host, box, aids } = setUp('Toro\nfl')
    await heard()
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(box.value).toBe('Toro\nFlavour: ')
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true }))
    expect(box.value).toBe('Flavour: \nToro')
    aids.drop()
    expect(host.querySelector(`.${AIDS_RAIL_CLASS}`)).toBeNull()
    expect(host.querySelector(`.${AIDS_OFFERS_CLASS}`)).toBeNull()
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true }))
    expect(box.value).toBe('Flavour: \nToro')
  })
})

// ── told in thirds (D-55) ─────────────────────────────────────────────

const WRAPPER = aid('wrapper', 'Wrapper', ['Maduro', 'Connecticut'])
const ROOM = [...AIDS, WRAPPER]
const ROOM_HEARD = new Map(ROOM.map(one => [one.name, one.choices() as readonly string[]]))
const offered = (text: string, caret: number): string[] => writingOffers(text, caret, ROOM, ROOM_HEARD).map(offer => offer.label)

describe('what is offered on a page told in thirds', () => {
  const PAGE = 'Toro\nBurn: Even\n\n\nFirst third:\nBurn: Canoed\n\n\nFinal third:\n'

  it('on an empty line of the whole smoke: every part the whole smoke has not said', () => {
    expect(offered(PAGE, PAGE.indexOf('\n\n\nFirst') + 2)).toEqual(['Strength:', 'Flavour:', 'Wrapper:'])
  })

  it('on an empty line under a heading: the parts that change, that this third has not said', () => {
    // The whole smoke says the burn, and so does the first third: the final third has still to say its own.
    expect(offered(PAGE, PAGE.length)).toEqual(['Strength:', 'Burn:', 'Flavour:'])
    expect(offered(PAGE, PAGE.indexOf('\n\n\nFinal') + 2)).toEqual(['Strength:', 'Flavour:'])
  })

  it('typed, finds any part, and a part\u2019s line offers its answers as anywhere', () => {
    expect(offered(`${PAGE}wr`, PAGE.length + 2)).toEqual(['Wrapper:'])
    expect(offered(`${PAGE}Burn: `, PAGE.length + 6)).toEqual(['Razor even', 'Even', 'A little wavy', 'Canoed'])
    // A heading's own line offers nothing.
    expect(offered(PAGE, PAGE.indexOf('First third:') + 4)).toEqual([])
  })
})

describe('the rail on a page told in thirds', () => {
  const PAGE = 'Toro\nBurn: Even\n\nFirst third:\nBurn: Canoed\nSweet.\n\nFinal third:\nHot.'

  it('goes to the part\u2019s line in the caret\u2019s own third', () => {
    const inFirst = PAGE.indexOf('Sweet.') + 2
    expect(writingOpenPart(PAGE, inFirst, BURN)).toEqual({ text: PAGE.replace('Burn: Canoed', 'Burn: Canoed, '), caret: PAGE.indexOf('Burn: Canoed') + 'Burn: Canoed, '.length })
    expect(writingOpenPart(PAGE, 2, BURN)).toEqual({ text: PAGE.replace('Burn: Even', 'Burn: Even, '), caret: 'Toro\nBurn: Even, '.length })
  })

  it('opens the line in the caret\u2019s third where that third has none, whatever another third says', () => {
    expect(writingOpenPart(PAGE, PAGE.length, BURN)).toEqual({ text: `${PAGE}\nBurn: `, caret: PAGE.length + 7 })
    const onHeading = PAGE.indexOf('Final third:') + 3
    expect(writingOpenPart(PAGE, onHeading, STRENGTH).text).toBe(PAGE.replace('Final third:\n', 'Final third:\nStrength: \n'))
    // The thing that names the cigar still goes to the first line.
    expect(writingOpenPart(PAGE, PAGE.length, CIGAR)).toEqual({ text: PAGE, caret: 4 })
  })
})

// The smoke's timeline (jwize 2026-12-25): a third is one point of it; under the heading of any other the box does the same.
describe('on a page told at other points of its smoke', () => {
  const PAGE = 'Toro\nBurn: Even\n\n25 min:\nBurn: Canoed\nIt ran.\n\nThe band came off, 60%:\n'

  it('offers under a point what changes there and that point has not said, and the whole smoke its own', () => {
    expect(offered(PAGE, PAGE.length)).toEqual(['Strength:', 'Burn:', 'Flavour:'])
    expect(offered(`${PAGE.replace('It ran.\n', 'It ran.\n\n')}`, PAGE.indexOf('It ran.') + 8)).toEqual(['Strength:', 'Flavour:'])
    expect(offered(PAGE.replace('Even\n', 'Even\n\n'), PAGE.indexOf('Even') + 5)).toEqual(['Strength:', 'Flavour:', 'Wrapper:'])
  })

  it('goes to the part\u2019s line under the caret\u2019s own point, and opens one there where it has none', () => {
    const inPoint = PAGE.indexOf('It ran.') + 2
    expect(writingOpenPart(PAGE, inPoint, BURN)).toEqual({ text: PAGE.replace('Burn: Canoed', 'Burn: Canoed, '), caret: PAGE.indexOf('Burn: Canoed') + 'Burn: Canoed, '.length })
    expect(writingOpenPart(PAGE, 2, BURN).text).toBe(PAGE.replace('Burn: Even', 'Burn: Even, '))
    // Under the last point, which says no burn: its own line, never the 25 minutes' nor the whole smoke's.
    expect(writingOpenPart(PAGE, PAGE.length, BURN)).toEqual({ text: `${PAGE}Burn: `, caret: PAGE.length + 6 })
  })

  it('a heading nobody can place is no point: the page under it is the page it was', () => {
    const PLAIN = 'Toro\nBurn: Even\n\nRetrohale:\n'
    expect(writingOpenPart(PLAIN, PLAIN.length, BURN).text).toBe(PLAIN.replace('Burn: Even', 'Burn: Even, '))
  })
})

describe('the Thirds button', () => {
  afterEach(() => { document.body.replaceChildren() })

  const WORDS = { rail: 'Add to the page', offered: 'Suggestions', up: 'Move up', down: 'Move down', done: 'Done', thirds: 'Thirds' }
  const OPENED = '\n\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\n'
  const setUp = (value: string, clips?: () => Record<string, readonly string[]> | undefined) => {
    const host = document.createElement('div')
    host.id = 'hc-journal-scene-host'
    const box = document.createElement('textarea')
    box.value = value
    host.appendChild(box)
    document.body.appendChild(host)
    box.focus()
    box.setSelectionRange(value.length, value.length)
    const done: string[] = []
    const aids = new WritingAids(host, box, ROOM, WORDS, () => { done.push(box.value) }, clips)
    const buttons = [...host.querySelectorAll<HTMLButtonElement>(`.${AIDS_RAIL_CLASS} button`)]
    const named = (name: string): HTMLButtonElement => buttons.find(button => button.querySelector('span')?.textContent === name)!
    return { host, box, aids, done, buttons, thirds: named('Thirds'), finish: named('Done') }
  }
  const tap = (button: HTMLElement): void => {
    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    button.click()
  }
  const heard = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))
  const rows = (host: HTMLElement): string[] => [...host.querySelectorAll<HTMLButtonElement>(`.${AIDS_OFFERS_CLASS} button`)].map(row => row.textContent ?? '')
  const thirdAtCaret = (box: HTMLTextAreaElement): string =>
    box.value.slice(0, box.selectionStart).split('\n').filter(line => / third:$/.test(line)).at(-1) ?? 'the whole smoke'

  it('stands between the arrows and Done, where the room gives its word, and nowhere else', () => {
    const { buttons, host } = setUp('Toro\n')
    expect(buttons.map(button => button.querySelector('span')?.textContent)).toEqual(['Cigar', 'Strength', 'Burn', 'Flavour', 'Wrapper', '\u2191', '\u2193', 'Thirds', 'Done'])
    expect(host.querySelector(`.${AIDS_RAIL_CLASS}-thirds`)?.textContent).toBe('Thirds')
  })

  it('writes the three headings and goes under the first, without taking the pen; pressed again, goes to the next', async () => {
    const { host, box, thirds } = setUp('Toro\nBurn: Even')
    let written = 0
    box.addEventListener('input', () => { written++ })
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    thirds.dispatchEvent(press)
    expect(press.defaultPrevented).toBe(true)
    thirds.click()
    expect(box.value).toBe(`Toro\nBurn: Even${OPENED}`)
    expect(written).toBe(1)
    expect(document.activeElement).toBe(box)
    expect(box.selectionStart).toBe(box.value.indexOf('First third:') + 'First third:\n'.length)
    await heard()
    // Under a heading: what changes from third to third, whatever the whole smoke says.
    expect(rows(host)).toEqual(['Strength:', 'Burn:', 'Flavour:'])
    const seen = [thirdAtCaret(box)]
    for (let more = 0; more < 3; more++) { tap(thirds); seen.push(thirdAtCaret(box)) }
    expect(seen).toEqual(['First third:', 'Second third:', 'Final third:', 'First third:'])
    expect(box.value).toBe(`Toro\nBurn: Even${OPENED}`)
  })

  it('pressed and then Done with nothing written, leaves the words exactly as they were', () => {
    for (const words of ['Toro\nBurn: Even', 'Toro\n', '', 'Toro\n\n\n', 'Toro\n\nFirst third:\n', 'Toro\nSecond third:\nBurn: Even\n']) {
      const { box, thirds, finish, done } = setUp(words)
      tap(thirds)
      expect(box.value, words).not.toBe(words)
      tap(thirds)
      tap(finish)
      expect(done, words).toEqual([words])
      document.body.replaceChildren()
    }
  })

  it('Done keeps the headings that were written under, and takes back the rest it wrote', () => {
    const { box, thirds, finish, done } = setUp('Toro\nBurn: Even')
    tap(thirds)
    tap(thirds)
    const at = box.selectionStart
    box.value = `${box.value.slice(0, at)}Flavour: Cedar${box.value.slice(at)}`
    tap(finish)
    expect(done).toEqual(['Toro\nBurn: Even\n\nSecond third:\nFlavour: Cedar'])
  })

  it('never takes a heading the person wrote themselves, with or without words under it (ruling 12)', () => {
    const { box, thirds, finish, done } = setUp('Toro\n\nFinal third:\n')
    tap(thirds)
    expect(box.value).toBe('Toro\n\nFirst third:\n\n\nSecond third:\n\n\nFinal third:\n')
    const at = box.selectionStart
    box.value = `${box.value.slice(0, at)}Sweet.${box.value.slice(at)}`
    tap(finish)
    expect(done).toEqual(['Toro\n\nFirst third:\nSweet.\n\nFinal third:\n'])
  })

  it('keeps a heading it wrote over a clip (ruling 2)', () => {
    const { thirds, finish, done } = setUp('Toro', () => ({ final: ['a clip'] }))
    tap(thirds)
    tap(finish)
    expect(done).toEqual(['Toro\n\nFinal third:\n'])
  })

  it('tidies before whoever keeps the words hears the pen is down, and when the aids are taken away', () => {
    const left = setUp('Toro\nBurn: Even')
    const kept: string[] = []
    left.box.addEventListener('blur', () => { kept.push(left.box.value) })
    tap(left.thirds)
    left.box.blur()
    expect(kept).toEqual(['Toro\nBurn: Even'])
    document.body.replaceChildren()

    const dropped = setUp('Toro\nBurn: Even')
    tap(dropped.thirds)
    dropped.aids.drop()
    expect(dropped.box.value).toBe('Toro\nBurn: Even')
    expect(dropped.host.querySelector(`.${AIDS_RAIL_CLASS}`)).toBeNull()
  })
})
