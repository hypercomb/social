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
