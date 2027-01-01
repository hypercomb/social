// WHAT THE BAR UNDER THE TIMELINE HOLDS, with no page in sight: the items an
// entry keeps and what each of its points tells, their order, what a told
// thing wears, what is in range of a place, the marks a tick wears, how high
// the bar is, how many marks fit a tick, and what the plus may offer.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { ASPECT_WORDS } from '../../../../journal/choices/choice-list.js'
import { THIRD_CHANGES } from '../../../../journal/thirds/page-thirds.js'
import JOURNEY from '../pages-journey.json'
import DATA from './screen-bar.json'
import RULES from './screen-rules.json'
import {
  SCREEN_BAR_KINDS, SCREEN_BAR_SEATED, SCREEN_BAR_SIZES, SCREEN_BAR_STAYS, SCREEN_BAR_TELLS, screenBarAtRest, screenBarFits, screenBarGroups, screenBarHigh, screenBarInRange, screenBarItems,
  screenBarKind, screenBarSaid, screenBarTakes, screenBarTickMarks, screenBarWears, type ScreenBarFrom, type ScreenBarItem,
} from './screen-bar-items.js'
import { TIMELINE_SNAP, type ScreenPoint } from './screen-timeline.js'
import { thirdRowKey, type ThirdBlock, type ThirdRow } from './screen-thirds.js'
import WORDS from './words/words.json'

const point = (id: string, from: number, to = from, at = (from + to) / 2, third: string | null = null): ScreenPoint => ({ id, from, to, at, said: id, third })
const block = (third: string, more: Partial<ThirdBlock> = {}): ThirdBlock =>
  ({ key: `third/${third}`, third, slot: 0, at: null, rows: [], words: [], clips: [], level: null, ...more })
const told = (more: Partial<ScreenBarFrom['told']> = {}): ScreenBarFrom['told'] => ({ thirds: [], words: [], pictures: [], clips: [], ...more })
const keys = (items: readonly ScreenBarItem[]): string[] => items.map(one => one.key)
/** One thing a point tells: a line of its block. */
const row = (name: string, title: string, answers: string[] = ['Said.']): ThirdRow => ({ name, title, answers, pictured: false })
/** The kind each thing a point tells is an item of. */
const TOLD = DATA.tells.rows
const markOf = (kind: string): string => screenBarKind(kind).mark

/** An entry that tells its second third, a point before it, one in it, and one long after. */
const POINTS: ScreenPoint[] = [
  point('min-10', 0.1),
  point('second', 0.3333, 0.6667, 0.5, 'second'),
  point('halfway', 0.5),
  point('min-90', 0.9),
]
const ENTRY: ScreenBarFrom = {
  points: POINTS,
  told: told({
    words: ['Lit on the porch.', 'More later.'],
    clips: ['w-clip'],
    pictures: ['p-1', 'p-2'],
    thirds: [
      block('min-90', { words: ['The nub.'] }),
      block('second', { slot: 1, words: ['Cocoa came in.'], clips: ['s-video', 's-voice'] }),
      block('min-10', { clips: ['m-voice'] }),
      block('halfway', { words: ['Halfway there.'] }),
    ],
  }),
  kindOf: sig => ({ 's-video': 'video', 's-voice': 'voice', 'm-voice': 'voice', 'w-clip': 'video' } as Record<string, string>)[sig],
}

describe('a kind is data', () => {
  it('every kind is read from the json, in rank order, with all a kind says', () => {
    expect(SCREEN_BAR_KINDS.map(one => one.kind)).toEqual(Object.entries(DATA.kinds).sort((a, b) => a[1].rank - b[1].rank).map(([kind]) => kind))
    expect(new Set(SCREEN_BAR_KINDS.map(one => one.rank)).size).toBe(SCREEN_BAR_KINDS.length)
    for (const one of SCREEN_BAR_KINDS) {
      expect(['words', 'plays', 'cover'], one.kind).toContain(one.opens)
      expect(one.said.startsWith('bar'), one.kind).toBe(true)
      expect(one.glyph.startsWith('M'), one.kind).toBe(true)
      expect(typeof one.placed, one.kind).toBe('boolean')
      expect(typeof one.starts, one.kind).toBe('boolean')
      expect(typeof one.pictured, one.kind).toBe('boolean')
      // Only a picture is looked at whole from its first press: a video opens in the viewport, beside the cigar's place.
      expect(one.whole, one.kind).toBe(one.kind === 'picture')
      expect(one.mark.length, one.kind).toBeGreaterThan(0)
      expect(Object.isFrozen(one)).toBe(true)
    }
    expect(Object.isFrozen(SCREEN_BAR_KINDS)).toBe(true)
  })

  it('a kind is found by its name, and a name the json does not hold is the unread kind', () => {
    for (const one of SCREEN_BAR_KINDS) expect(screenBarKind(one.kind)).toBe(one)
    expect(screenBarKind('hologram').kind).toBe(DATA.unread)
    expect(screenBarKind('').kind).toBe(DATA.unread)
    // What the json says a clip not read yet is, and what words, pictures and the things a point tells are, are kinds it holds.
    for (const name of [DATA.unread, DATA.tells.words, DATA.tells.pictures, DATA.tells.rows, ...DATA.takes]) expect(Object.keys(DATA.kinds)).toContain(name)
    expect(screenBarKind(DATA.tells.words).opens).toBe('words')
    // A thing a point tells is read as words are, at its point; and it is nothing the plus adds.
    expect([screenBarKind(DATA.tells.rows).kind, screenBarKind(DATA.tells.rows).opens, screenBarKind(DATA.tells.rows).placed]).toEqual([DATA.tells.rows, 'words', true])
    expect(DATA.takes).not.toContain(DATA.tells.rows)
    expect(SCREEN_BAR_TELLS.rows).toBe(DATA.tells.rows)
    expect(SCREEN_BAR_STAYS).toEqual(DATA.stays)
    expect(SCREEN_BAR_SIZES).toEqual(DATA.sizes)
  })
})

describe('everything the entry keeps, in the order the bar shows it at rest', () => {
  it('the whole smoke first, then each point in the order smoked, by rank inside a point', () => {
    const items = screenBarItems(ENTRY)
    expect(keys(items)).toEqual([
      // The whole smoke: its words, its video, its two pictures in the entry's own order.
      '/note', '/w-clip', '/p-1', '/p-2',
      // 10 min, then the second third and halfway (both land at 0.5: the entry's own order), then 90 min.
      'min-10/m-voice',
      'second/note', 'second/s-voice', 'second/s-video',
      'halfway/note',
      'min-90/note',
    ])
    expect(items.map(one => one.kind)).toEqual(['note', 'video', 'picture', 'picture', 'voice', 'note', 'voice', 'video', 'note', 'note'])
    expect(Object.isFrozen(items)).toBe(true)
  })

  it('an item says its point and where that lies; the whole smoke\'s say neither', () => {
    const items = screenBarItems(ENTRY)
    for (const one of items.filter(item => item.key.startsWith('/'))) expect([one.point, one.at]).toEqual([null, null])
    expect(items.find(one => one.key === 'min-10/m-voice')).toMatchObject({ point: 'min-10', at: 0.1, signature: 'm-voice' })
    expect(items.find(one => one.key === 'second/s-video')).toMatchObject({ point: 'second', at: 0.5, signature: 's-video' })
    expect(items.find(one => one.key === 'min-90/note')).toMatchObject({ point: 'min-90', at: 0.9 })
  })

  it('a note carries its first words and the step it is read at, and never a signature; a clip never carries words', () => {
    const items = screenBarItems(ENTRY)
    const opening = items.find(one => one.key === '/note')!
    expect(opening).toMatchObject({ text: 'Lit on the porch.', go: 'words' })
    expect(items.find(one => one.key === 'second/note')).toMatchObject({ text: 'Cocoa came in.', go: 'third/second' })
    for (const one of items) {
      if (one.kind === 'note') expect(one.signature, one.key).toBeUndefined()
      else { expect(one.text, one.key).toBeUndefined(); expect(one.go, one.key).toBeUndefined(); expect(one.signature, one.key).toBeTruthy() }
    }
  })

  it('a note\'s first words end on a whole word, at the most the json says', () => {
    const long = 'Nutty and sweet on the retrohale, then a long dry cedar that stayed with me until the band came off'
    const [note] = screenBarItems({ points: [], told: told({ words: [long] }) })
    expect(note!.text!.endsWith('\u2026')).toBe(true)
    const said = note!.text!.slice(0, -1)
    expect(said.length).toBeLessThanOrEqual(DATA.sizes.noteMost)
    expect(long.startsWith(said)).toBe(true)
    // Whole words: what follows the last one kept is a space.
    expect(long[said.length]).toBe(' ')
    // Few words are all said, with nothing after them.
    expect(screenBarItems({ points: [], told: told({ words: ['Short and sweet.'] }) })[0]!.text).toBe('Short and sweet.')
    // Words with no room between them end where the room does.
    const packed = '\u8336'.repeat(DATA.sizes.noteMost + 20)
    expect([...screenBarItems({ points: [], told: told({ words: [packed] }) })[0]!.text!]).toHaveLength(DATA.sizes.noteMost + 1)
  })

  it('each thing a point tells is an item', () => {
    const rows = [{ name: 'flavour-of', title: 'Flavour', answers: ['Cedar'], pictured: false }]
    const first = block('first', { rows })
    const items = screenBarItems({ points: [point('first', 0, 0.3333, 0.2, 'first')], told: told({ thirds: [first] }) })
    expect(items).toEqual([{
      key: `first/${DATA.tells.rows}/flavour-of`, kind: DATA.tells.rows, point: 'first', at: 0.2,
      thing: 'flavour-of', title: 'Flavour', answers: ['Cedar'], go: thirdRowKey(first, rows[0]!),
    }])
    expect([items[0]!.signature, items[0]!.text]).toEqual([undefined, undefined])
    expect([Object.isFrozen(items[0]), Object.isFrozen(items[0]!.answers)]).toEqual([true, true])
    // Its answers are its own: the line's are not handed out to be changed.
    expect(items[0]!.answers).not.toBe(rows[0]!.answers)
  })

  it('the whole smoke\'s own answers are never items, and a block that tells nothing, says no words and keeps no clip gives none', () => {
    // (What is handed in of the whole smoke has no lines at all: only its words, its pictures and its clips.)
    expect(screenBarItems({ points: [point('first', 0, 0.3333, 0.2, 'first')], told: told({ thirds: [block('first')] }) })).toEqual([])
    expect(screenBarItems(ENTRY).filter(one => one.point === null).every(one => one.thing === undefined && one.kind !== TOLD)).toBe(true)
  })

  it('at a point the things told stand after its note, its clips and its pictures, in the json\'s order; one the json does not name after them, as written', () => {
    const kinds: Record<string, string> = { 'k-voice': SCREEN_BAR_TELLS.clips['voice']!, 'k-picture': SCREEN_BAR_TELLS.clips['picture']! }
    const rows = [row('flavour', 'Flavour'), row('pairing-of', 'Pairing'), row('burn', 'Burn'), row('strength', 'Strength'), row('draw', 'Draw')]
    const items = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { rows, words: ['A note.'], clips: ['k-picture', 'k-voice'] })] }), kindOf: sig => kinds[sig] })
    expect(keys(items)).toEqual([
      'min-10/note', 'min-10/k-voice', 'min-10/k-picture',
      'min-10/told/burn', 'min-10/told/draw', 'min-10/told/strength', 'min-10/told/flavour', 'min-10/told/pairing-of',
    ])
    // Two the json does not name keep the order they were written in.
    const more = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { rows: [row('zeta', 'Zeta'), row('flavour', 'Flavour'), row('alpha', 'Alpha')] })] }) })
    expect(keys(more)).toEqual(['min-10/told/flavour', 'min-10/told/zeta', 'min-10/told/alpha'])
  })

  it('the same thing told twice under one heading is one item, which says every answer given for it there', () => {
    // (Found 2026-12-29: the item said the first line's answer and its press went to the last line, which said another.)
    const ten = block('min-10', { rows: [row('burn', 'Burn', ['Even']), row('draw', 'Draw', ['Easy']), row('burn', 'Burn', ['Wavy', 'Even'])] })
    const items = screenBarItems({ points: POINTS, told: told({ thirds: [ten] }) })
    // One item for the burn, where the first of its lines stood; each answer once, in the order written.
    expect(items.map(one => [one.key, one.title, one.answers])).toEqual([['min-10/told/burn', 'Burn', ['Even', 'Wavy']], ['min-10/told/draw', 'Draw', ['Easy']]])
    // Its press goes to the one step the lines share: whichever line the text marks for it, the item said what that line says.
    expect(items[0]!.go).toBe(thirdRowKey(ten, ten.rows[0]!))
    expect(thirdRowKey(ten, ten.rows[2]!)).toBe(items[0]!.go)
    for (const line of ten.rows.filter(one => one.name === 'burn')) for (const answer of line.answers) expect(items[0]!.answers, answer).toContain(answer)
    expect(Object.isFrozen(items[0]!.answers)).toBe(true)
    // A line with no title takes the title of the next line of its thing that has one.
    const untitled = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { rows: [row('burn', '', ['Even']), row('burn', 'Burn', ['Wavy'])] })] }) })
    expect(untitled.map(one => [one.title, one.answers])).toEqual([['Burn', ['Even', 'Wavy']]])
  })

  it('a thing the json draws no mark for says its title beside the mark every such thing wears; one with a mark of its own says nothing', () => {
    // (Found 2026-12-29: two things the json does not name, told at one point, were two presses no eye could tell apart.)
    for (const name of Object.keys(DATA.things)) expect(screenBarSaid({ thing: name, title: 'Its title' }), name).toBe('')
    expect(screenBarSaid({ thing: 'pairing-of', title: ' Pairing ' })).toBe('Pairing')
    expect(screenBarSaid({ thing: 'aroma-of', title: 'Aroma' })).toBe('Aroma')
    // (Names every object answers to are no thing of the json's either.)
    expect(screenBarSaid({ thing: 'constructor', title: 'Constructor' })).toBe('Constructor')
    // No title, nothing to say; and what is kept is no thing, and says nothing here.
    expect([screenBarSaid({ thing: 'pairing-of' }), screenBarSaid({ thing: 'pairing-of', title: '' }), screenBarSaid({ title: 'A note' }), screenBarSaid({})]).toEqual(['', '', '', ''])
    // Two such things at one point wear the same mark and say different words.
    const items = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { rows: [row('pairing-of', 'Pairing'), row('aroma-of', 'Aroma')] })] }) })
    expect(new Set(items.map(one => screenBarWears(one).glyph)).size).toBe(1)
    expect(items.map(screenBarSaid)).toEqual(['Pairing', 'Aroma'])
  })

  it('what a thing wears is the json\'s by its name; a thing the json does not name wears its kind\'s and stands last', () => {
    for (const [name, worn] of Object.entries(DATA.things)) expect(screenBarWears({ kind: TOLD, thing: name }), name).toEqual(worn)
    const kind = DATA.kinds[TOLD as keyof typeof DATA.kinds]
    // (Names every object answers to are no thing of the json's either.)
    for (const name of ['pairing-of', 'constructor', 'toString', 'note']) {
      expect(screenBarWears({ kind: TOLD, thing: name }), name).toEqual({ rank: Number.MAX_SAFE_INTEGER, mark: kind.mark, glyph: kind.glyph })
    }
    // Anything that is no thing wears its kind's own.
    for (const one of SCREEN_BAR_KINDS) expect(screenBarWears({ kind: one.kind }), one.kind).toEqual({ rank: 0, mark: one.mark, glyph: one.glyph })
    // A thing named as a kind is at a point that also has words: two items, two keys.
    const items = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { words: ['A note.'], rows: [row('note', 'Note')] })] }) })
    expect(keys(items)).toEqual(['min-10/note', 'min-10/told/note'])
    expect(items.map(one => one.kind)).toEqual([DATA.tells.words, TOLD])
  })

  it('the things are the journal\'s own: what a point is asked, in the order the journey asks it, each with a picture of its own', () => {
    expect(Object.keys(DATA.things).sort()).toEqual([...THIRD_CHANGES].sort())
    const byRank = Object.entries(DATA.things).sort((a, b) => a[1].rank - b[1].rank).map(([name]) => name)
    expect(byRank).toEqual(JOURNEY.order.filter(name => name in DATA.things))
    const ranks = Object.values(DATA.things).map(one => one.rank)
    expect(ranks.every(one => Number.isFinite(one))).toBe(true)
    expect(new Set(ranks).size).toBe(ranks.length)
    // Path data, stroked in the 20 by 20 box as every glyph is; and no two of them, a kind's or a thing's, are the same picture.
    const glyphs = [...Object.values(DATA.things), ...Object.values(DATA.kinds)].map(one => one.glyph)
    for (const glyph of glyphs) expect(glyph).toMatch(/^M[0-9MmLlHhVvCcSsQqTtAaZz .,-]+$/)
    expect(new Set(glyphs).size).toBe(glyphs.length)
    for (const one of Object.values(DATA.things)) expect(one.mark.length).toBeGreaterThan(0)
  })

  it('the burn\'s picture is a flame and no drop: its outline has two tongues, with a notch between them that one pixel to the unit still shows', () => {
    // (Found 2026-12-29: its one flame feature was a notch about 2 units wide inside one curve; where a unit is a pixel the 1.5 stroke closed it and the picture was a plain teardrop, the opposite of what it stands for.)
    const first = JOURNEY.order.find(name => name in DATA.things)!
    const glyph = (DATA.things as Record<string, { glyph: string }>)[first]!.glyph
    // Where each stretch of the outline ends (absolute M, C and A: all this picture is drawn with).
    const ends = [...glyph.matchAll(/([MCA])([^MCAZ]*)/g)].map(one => {
      const numbers = one[2]!.trim().split(/[\s,]+/).map(Number)
      return { x: numbers[numbers.length - 2]!, y: numbers[numbers.length - 1]! }
    })
    expect(glyph.endsWith('Z')).toBe(true)
    expect(ends.length).toBeGreaterThan(4)
    for (const one of ends) for (const value of [one.x, one.y]) expect(value >= 0 && value <= 20, glyph).toBe(true)
    // The tip is the highest point; somewhere along the outline another tongue rises, and between the two the outline dips.
    const tip = ends.reduce((a, b) => (b.y < a.y ? b : a))
    const notches = ends.flatMap((valley, at) => {
      const before = ends[(at - 1 + ends.length) % ends.length]!, after = ends.slice(at + 1).find(one => one.y < valley.y) ?? tip
      // (A tongue is a peak of its own: the outline rises to it and falls from it. The side of a drop is none.)
      const rises = ends[(at - 2 + ends.length) % ends.length]!.y > before.y
      const tongue = rises && before.y < valley.y && after.y < valley.y ? before : null
      return tongue && tongue !== tip ? [{ deep: valley.y - tongue.y, wide: Math.abs(valley.x - tongue.x), under: valley.y - tip.y }] : []
    })
    expect(notches.length, glyph).toBeGreaterThan(0)
    const notch = notches.reduce((a, b) => (b.deep > a.deep ? b : a))
    // Wider and deeper than the stroke that draws it (1.5), with room left open; and well under the tip, in the body of the flame.
    expect(notch.deep).toBeGreaterThanOrEqual(2.5)
    expect(notch.wide).toBeGreaterThanOrEqual(2)
    expect(notch.under).toBeGreaterThanOrEqual(5)
  })

  it('a clip not read yet is the unread kind, and becomes a voice note or a video with the very same key', () => {
    const from = (kindOf?: ScreenBarFrom['kindOf']): ScreenBarFrom => ({ points: POINTS, told: told({ clips: ['c-1'], thirds: [block('min-10', { clips: ['c-2'] })] }), kindOf })
    const unread = screenBarItems(from())
    expect(unread.map(one => [one.key, one.kind])).toEqual([['/c-1', DATA.unread], ['min-10/c-2', DATA.unread]])
    const read = screenBarItems(from(sig => (sig === 'c-1' ? 'voice' : 'video')))
    expect(read.map(one => [one.key, one.kind])).toEqual([['/c-1', 'voice'], ['min-10/c-2', 'video']])
    // A kind nobody here knows is shown as one not read.
    expect(screenBarItems(from(() => 'hologram')).map(one => one.kind)).toEqual([DATA.unread, DATA.unread])
  })

  it('a picture kept at a point is a clip whose record says it is a picture: an item of that kind there, after the video', () => {
    // What the pages name a clip's kind by: the picture's is the json's own.
    expect(SCREEN_BAR_TELLS.clips).toEqual(DATA.tells.clips)
    expect(SCREEN_BAR_TELLS.clips['picture']).toBe(DATA.tells.pictures)
    expect(screenBarKind(SCREEN_BAR_TELLS.clips['picture']!).pictured).toBe(true)
    const kinds: Record<string, string> = { 'k-voice': SCREEN_BAR_TELLS.clips['voice']!, 'k-video': SCREEN_BAR_TELLS.clips['video']!, 'k-picture': SCREEN_BAR_TELLS.clips['picture']! }
    // Kept in another order than the row shows them: the rank is the kind's, read off the json.
    const items = screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { words: ['A note.'], clips: ['k-picture', 'k-video', 'k-voice'] })] }), kindOf: sig => kinds[sig] })
    expect(items.map(one => [one.key, one.kind])).toEqual([
      ['min-10/note', DATA.tells.words], ['min-10/k-voice', kinds['k-voice']], ['min-10/k-video', kinds['k-video']], ['min-10/k-picture', DATA.tells.pictures],
    ])
    const picture = items[items.length - 1]!
    expect([picture.point, picture.at, picture.signature, picture.text, picture.go]).toEqual(['min-10', 0.1, 'k-picture', undefined, undefined])
    expect(screenBarKind(picture.kind).rank).toBeGreaterThan(screenBarKind(kinds['k-video']!).rank)
    // It is in range of its point as anything kept there is, and never at another.
    expect(keys(screenBarInRange(items, POINTS, 0.1))).toContain('min-10/k-picture')
    expect(keys(screenBarInRange(items, POINTS, 0.9))).not.toContain('min-10/k-picture')
    // Its tick wears the picture's mark, last by rank.
    expect(screenBarTickMarks(items, ['min-10'])).toEqual([DATA.tells.words, kinds['k-voice']!, kinds['k-video']!, DATA.tells.pictures].map(markOf))
    // Before its record is read it is the unread kind, with the very same key.
    expect(screenBarItems({ points: POINTS, told: told({ thirds: [block('min-10', { clips: ['k-picture'] })] }) }).map(one => [one.key, one.kind])).toEqual([['min-10/k-picture', DATA.unread]])
  })

  it('for the whole smoke a picture kept as a clip and a photograph of the flat list are both pictures: the clip first, as the entry is read', () => {
    const items = screenBarItems({
      points: POINTS,
      told: told({ clips: ['w-picture', 'w-voice'], pictures: ['flat-1', 'flat-2'] }),
      kindOf: sig => (sig === 'w-picture' ? SCREEN_BAR_TELLS.clips['picture'] : SCREEN_BAR_TELLS.clips['voice']),
    })
    expect(items.map(one => [one.key, one.kind])).toEqual([
      ['/w-voice', SCREEN_BAR_TELLS.clips['voice']], ['/w-picture', DATA.tells.pictures], ['/flat-1', DATA.tells.pictures], ['/flat-2', DATA.tells.pictures],
    ])
    for (const one of items) expect([one.point, one.at]).toEqual([null, null])
    // The whole smoke makes no tick, whatever it keeps.
    expect(screenBarTickMarks(items, POINTS.map(one => one.id))).toEqual([])
  })

  it('a block that is no point keeps its own place, and the same thing named twice is one item', () => {
    const items = screenBarItems({
      points: [point('min-30', 0.3)],
      told: told({ thirds: [block('min-30', { clips: ['a', 'a'] }), block('final', { at: 0.85, slot: 2, clips: ['b'] }), block('first', { slot: 0, clips: ['c'] })] }),
    })
    expect(items.map(one => [one.key, one.at])).toEqual([['first/c', 0.5 / 3], ['min-30/a', 0.3], ['final/b', 0.85]])
  })
})

describe('what is in range of a place', () => {
  const items = screenBarItems(ENTRY)
  const at = (t: number | null, snap?: number): string[] => keys(screenBarInRange(items, POINTS, t, snap))

  it('at rest it is everything, in the same order where nothing is told', () => {
    expect(screenBarInRange(items, POINTS, null)).toEqual(items)
    expect(Object.isFrozen(screenBarInRange(items, POINTS, null))).toBe(true)
  })

  it('at rest nothing a point tells is in the row: it holds what is kept, as it stood; every thing told is there at its own point', () => {
    // (Found 2026-12-29 at 390 px: a smoke told every five minutes, four things each, put a voice note kept at 30 min 1,700 px along the row and a picture at 45 min 2,700 px along, with only the end mark to say so. jwize, 2026-12-29: "Only while scrubbing".)
    const four = [row('burn', 'Burn'), row('draw', 'Draw'), row('strength', 'Strength'), row('flavour', 'Flavour')]
    const minutes = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]
    const every: ScreenBarFrom = {
      points: minutes.map(m => point(`min-${m}`, m / 60)),
      told: told({
        words: ['Lit on the porch.'],
        thirds: minutes.map(m => block(`min-${m}`, { rows: four, ...(m === 30 ? { words: ['Half way.'], clips: ['k-voice'] } : {}), ...(m === 45 ? { clips: ['k-picture'] } : {}) })),
      }),
      kindOf: sig => ({ 'k-voice': 'voice', 'k-picture': 'picture' } as Record<string, string>)[sig],
    }
    const all = screenBarItems(every)
    const rest = screenBarInRange(all, every.points, null)
    // Everything is an item still: the four kept, and four things at each of eleven points.
    expect(all).toHaveLength(4 + 11 * 4)
    const things = all.filter(one => one.thing !== undefined)
    expect(things).toHaveLength(11 * 4)
    expect(things.every(one => one.kind === TOLD)).toBe(true)
    // At rest the row is what is kept, as it stood, and that is all of it: nothing told among, before or after them.
    expect(keys(rest)).toEqual(['/note', 'min-30/note', 'min-30/k-voice', 'min-45/k-picture'])
    expect(rest.some(one => one.thing !== undefined || one.kind === TOLD)).toBe(false)
    expect(rest).toEqual(all.filter(one => one.thing === undefined))
    expect(screenBarAtRest(all)).toEqual(rest)
    expect(Object.isFrozen(rest)).toBe(true)
    // A point has one run at rest: what it keeps.
    expect(screenBarGroups(rest).filter(group => group.point === 'min-30').map(group => keys(group.items))).toEqual([['min-30/note', 'min-30/k-voice']])
    // Every thing told is in the row at its own point, in the order smoked and its own order there.
    for (const one of things) expect(keys(screenBarInRange(all, every.points, one.at)), one.key).toContain(one.key)
    expect(keys(screenBarInRange(all, every.points, 5 / 60))).toEqual(['min-5/told/burn', 'min-5/told/draw', 'min-5/told/strength', 'min-5/told/flavour'])
    // At a place the point's run is whole: what it keeps, then what it tells.
    expect(keys(screenBarInRange(all, every.points, 0.5))).toEqual(['min-30/note', 'min-30/k-voice', 'min-30/told/burn', 'min-30/told/draw', 'min-30/told/strength', 'min-30/told/flavour'])
  })

  it('a place never shows what belongs to the whole smoke', () => {
    for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) expect(at(t).some(key => key.startsWith('/')), String(t)).toBe(false)
  })

  it('(a) the point the reader is on is in range, however far past it the place is', () => {
    // Past 10 min and before the second third starts: 10 min is still the point in view.
    expect(at(0.2)).toEqual(['min-10/m-voice'])
    // Before the first point: none is in view, and none is near.
    expect(at(0)).toEqual([])
    // At the last of the smoke the last point told is the one in view.
    expect(at(1)).toEqual(['min-90/note'])
  })

  it('(b) a point is in range within the snap either side of it: exactly at the snap, and not just outside', () => {
    expect(TIMELINE_SNAP).toBe(0.04)
    // 90 min starts at 0.9. Exactly 0.04 before it, it is in range; a little further off, it is not.
    expect(at(0.9 - 0.04)).toContain('min-90/note')
    expect(at(0.9 - 0.04 - 0.001)).not.toContain('min-90/note')
    // 10 min, from before the light's side: the same.
    expect(at(0.1 - 0.04)).toEqual(['min-10/m-voice'])
    expect(at(0.1 - 0.04 - 0.001)).toEqual([])
    // The snap is the caller's to say.
    expect(at(0.8, 0.1)).toContain('min-90/note')
    expect(at(0.8)).not.toContain('min-90/note')
  })

  it('(b) holds after a point too, where another has come into view since', () => {
    const points = [point('min-10', 0.1), point('min-12', 0.12)]
    const both = screenBarItems({ points, told: told({ thirds: [block('min-10', { clips: ['a'] }), block('min-12', { clips: ['b'] })] }) })
    // At 0.14 the point in view is 12 min; 10 min is exactly 0.04 behind, and still in range.
    expect(keys(screenBarInRange(both, points, 0.1 + 0.04))).toEqual(['min-10/a', 'min-12/b'])
    expect(keys(screenBarInRange(both, points, 0.1 + 0.04 + 0.001))).toEqual(['min-12/b'])
  })

  it('(c) inside a third the entry tells, everything in that third is in range', () => {
    // 0.36 is inside the second third, far from halfway (0.5): halfway is shown because it lies in that third.
    expect(at(0.36)).toEqual(['second/note', 'second/s-voice', 'second/s-video', 'halfway/note'])
    // The other end of the third: the same.
    expect(at(0.66)).toEqual(['second/note', 'second/s-voice', 'second/s-video', 'halfway/note'])
    // Out of the third, past the snap of everything in it: only the point in view is left.
    expect(at(0.75)).toEqual(['halfway/note'])
  })

  it('(c) a point that lies where one third ends and the next begins is in both, though the thirds are written to four places', () => {
    // An hour's smoke told in thirds as the journal writes them (timeline.json: 0.3333, 0.6667), with notes at 20 and 40 minutes: a hair off both lines.
    const points = [
      point('first', 0, 0.3333, 0.2, 'first'), point('min-20', 20 / 60), point('second', 0.3333, 0.6667, 0.5, 'second'),
      point('min-40', 40 / 60), point('final', 0.6667, 1, 0.9, 'final'),
    ]
    const items = screenBarItems({
      points,
      told: told({ thirds: [
        block('first', { slot: 0, words: ['One.'] }), block('min-20', { at: 20 / 60, words: ['Two.'] }), block('second', { slot: 1, words: ['Three.'] }),
        block('min-40', { at: 40 / 60, words: ['Four.'] }), block('final', { slot: 2, words: ['Five.'] }),
      ] }),
    })
    const at = (t: number): string[] => keys(screenBarInRange(items, points, t)).map(key => key.split('/')[0]!)
    // The final third's own tick: 40 min is where it begins, and is shown with it.
    expect(at(0.9)).toEqual(['min-40', 'final'])
    // The first third's: 20 min is where it ends.
    expect(at(0.2)).toEqual(['first', 'min-20'])
    // The middle holds both its ends.
    expect(at(0.5)).toEqual(['min-20', 'second', 'min-40'])
    // And a place exactly on the line is inside both thirds it lies between.
    expect(at(40 / 60)).toEqual(['min-20', 'second', 'min-40', 'final'])
    // The edge is data, and far smaller than anything a point is told apart by: a minute of a day's smoke.
    expect(DATA.edge).toBeGreaterThanOrEqual(0.00005)
    expect(DATA.edge).toBeLessThan(1 / 1440)
    // A point a minute short of the line is not in the next third.
    const near = [...points, point('min-39', 39 / 60)]
    const more = screenBarItems({ points: near, told: told({ thirds: [block('min-39', { at: 39 / 60, words: ['Near.'] }), block('final', { slot: 2, words: ['Five.'] })] }) })
    expect(keys(screenBarInRange(more, near, 0.9))).toEqual(['final/note'])
  })

  it('(c) does not hold inside a third the entry does not tell', () => {
    // The same places with no third told: 0.36 is in nobody's range but the point in view's.
    const points = POINTS.filter(one => one.third === null)
    const plain = screenBarItems({ ...ENTRY, points, told: { ...ENTRY.told, thirds: ENTRY.told.thirds.filter(one => one.third !== 'second') } })
    expect(keys(screenBarInRange(plain, points, 0.36))).toEqual(['min-10/m-voice'])
    // And the first third, which this entry does not tell, widens nothing: at 0.2, 10 min is in view and that is all.
    expect(at(0.2)).toEqual(['min-10/m-voice'])
  })

  it('a thing told is in range exactly as what is kept at its point', () => {
    const tells: ScreenBarFrom = { ...ENTRY, told: { ...ENTRY.told, thirds: ENTRY.told.thirds.map(one => (one.third === 'min-10' || one.third === 'second' ? { ...one, rows: [row('burn', 'Burn')] } : one)) } }
    const all = screenBarItems(tells)
    const there = (t: number | null): string[] => keys(screenBarInRange(all, POINTS, t))
    const [ten, second] = ['min-10/told/burn', 'second/told/burn']
    // (a) Past 10 min and before the second third: 10 min is the point in view, and what it tells is in range with what it keeps.
    expect(there(0.2)).toEqual(['min-10/m-voice', ten])
    // (b) Exactly at the snap before it, and not just outside.
    expect(there(0.1 - 0.04)).toEqual(['min-10/m-voice', ten])
    expect(there(0.1 - 0.04 - 0.001)).toEqual([])
    // (c) Inside the second third, far from where a jump to it lands.
    expect(there(0.36)).toEqual(['second/note', 'second/s-voice', 'second/s-video', second, 'halfway/note'])
    // At rest neither is in the row, which holds everything kept and no more; and what 10 min tells is never in range of 90 min.
    expect(there(null)).toEqual(keys(all.filter(one => one.thing === undefined)))
    expect(there(null).filter(key => key === ten || key === second)).toEqual([])
    expect(there(0.9)).not.toContain(ten)
    // No place shows what belongs to the whole smoke, and nothing told is the whole smoke's.
    expect(all.filter(one => one.kind === TOLD).every(one => one.point !== null)).toBe(true)
  })

  it('keeps the order of the items, and answers nothing for a place that is no number', () => {
    const shown = screenBarInRange(items, POINTS, 0.5)
    expect(keys(shown)).toEqual(keys(items).filter(key => keys(shown).includes(key)))
    expect(screenBarInRange(items, POINTS, Number.NaN)).toEqual([])
  })
})

describe('the marks a tick wears', () => {
  it('are the marks of the kinds kept at its points, each kind once, by rank; the whole smoke makes no tick', () => {
    const items = screenBarItems({
      points: POINTS,
      told: told({ words: ['Opening.'], clips: ['w'], pictures: ['p'], thirds: [block('min-10', { words: ['A note.'], clips: ['v-1', 'a-1', 'v-2', 'a-2', 'u-1'] })] }),
      kindOf: sig => (sig.startsWith('v') ? 'video' : sig.startsWith('a') ? 'voice' : undefined),
    })
    // A voice note and a clip not read yet wear the same shape: two kinds, two marks, as ever.
    expect(screenBarTickMarks(items, ['min-10'])).toEqual(['note', 'voice', 'video', DATA.unread].map(markOf))
    expect(screenBarTickMarks(screenBarItems(ENTRY), ['second'])).toEqual(['note', 'voice', 'video'].map(markOf))
    expect(screenBarTickMarks(items, ['min-90'])).toEqual([])
    expect(screenBarTickMarks([], ['min-10'])).toEqual([])
    // Nothing of the whole smoke's makes a tick, whatever points are asked of.
    expect(screenBarTickMarks(items.filter(one => one.point === null), POINTS.map(one => one.id))).toEqual([])
    expect(Object.isFrozen(screenBarTickMarks(items, ['min-10']))).toBe(true)
  })

  it('a tick wears one mark for everything told there, after what is kept; joined across points each once', () => {
    const rows = [row('flavour', 'Flavour'), row('burn', 'Burn'), row('strength', 'Strength'), row('draw', 'Draw')]
    const items = screenBarItems({
      points: POINTS,
      told: told({ words: ['Opening.'], thirds: [block('min-10', { words: ['A note.'], rows }), block('second', { slot: 1, rows: [row('burn', 'Burn'), row('pairing-of', 'Pairing')] })] }),
    })
    // Four things and a note: the note's mark, then one for the four.
    expect(screenBarTickMarks(items, ['min-10'])).toEqual([markOf('note'), markOf(TOLD)])
    // A drawn tick that stands for two points, each telling things: still one.
    expect(screenBarTickMarks(items, ['min-10', 'second'])).toEqual([markOf('note'), markOf(TOLD)])
    expect(screenBarTickMarks(items, ['second'])).toEqual([markOf(TOLD)])
    // A thing whose data says another mark is told apart on the tick, in the things' own order (strength stands after burn and draw).
    const wears = (item: ScreenBarItem) => (item.thing === 'strength' ? { ...screenBarWears(item), mark: markOf('picture') } : screenBarWears(item))
    expect(screenBarTickMarks(items, ['min-10'], wears)).toEqual([markOf('note'), markOf(TOLD), markOf('picture')])
    // The whole smoke's words make no tick.
    expect(screenBarTickMarks(items, [])).toEqual([])
  })

  it('the mark of what is told sits on the tick itself, by the json; no kept kind\'s mark does', () => {
    // (Found 2026-12-29: among the marks over the tick it made every column wider, so marks reached a neighbouring tick they had not reached before, and its own place changed with how many things were kept.)
    expect(SCREEN_BAR_SEATED).toEqual(DATA.seated)
    expect(Object.isFrozen(SCREEN_BAR_SEATED)).toBe(true)
    expect(SCREEN_BAR_SEATED).toContain(markOf(TOLD))
    for (const one of Object.values(DATA.things)) expect(SCREEN_BAR_SEATED).toContain(one.mark)
    for (const one of SCREEN_BAR_KINDS.filter(kind => kind.kind !== TOLD)) expect(SCREEN_BAR_SEATED, one.kind).not.toContain(one.mark)
    // The seat is a size of the json's, a little larger than a mark over the tick and no wider than the least room between two ticks.
    expect(DATA.sizes.seat).toBeGreaterThan(DATA.sizes.mark)
    expect(DATA.sizes.seat).toBeLessThan(RULES.timeline.tick)
  })
})

describe('the items in runs of one point each', () => {
  it('are in order, the whole smoke\'s first', () => {
    const groups = screenBarGroups(screenBarItems(ENTRY))
    expect(groups.map(one => [one.point, one.items.length])).toEqual([[null, 4], ['min-10', 1], ['second', 3], ['halfway', 1], ['min-90', 1]])
    expect(screenBarGroups([])).toEqual([])
  })
})

describe('how high the bar is', () => {
  it('under a fine pointer it is 2.5rem, and never over 56 pixels', () => {
    expect(screenBarHigh({ coarse: false, rem: 16 })).toBe(40)
    expect(screenBarHigh({ coarse: false, rem: 32 })).toBe(56)
  })

  it('under a finger it is 2.75rem, never under 44 pixels and never over 56', () => {
    expect(screenBarHigh({ coarse: true, rem: 16 })).toBe(44)
    expect(screenBarHigh({ coarse: true, rem: 32 })).toBe(56)
    expect(screenBarHigh({ coarse: true, rem: 12 })).toBe(44)
  })

  it('every one of those numbers is the json\'s', () => {
    expect([DATA.sizes.high, DATA.sizes.highCoarse, DATA.sizes.least, DATA.sizes.most]).toEqual([2.5, 2.75, 44, 56])
  })
})

describe('how many marks fit over a tick', () => {
  it('a fine pointer\'s 1.5rem strip has room for one, a 44 pixel strip for two', () => {
    // The marks are 6 pixels (they were 4, too small to tell apart on a phone: 2026-12-28), so two stand over a tick and the rest beside them.
    expect(screenBarFits(24, 16)).toBe(1)
    expect(screenBarFits(44, 16)).toBe(2)
  })

  it('is never none, and grows with the strip', () => {
    expect(screenBarFits(0, 16)).toBe(1)
    expect(screenBarFits(Number.NaN, 16)).toBe(1)
    expect(screenBarFits(56, 16)).toBeGreaterThan(screenBarFits(44, 16))
    // Twice the text size in the same strip: larger marks, fewer of them.
    expect(screenBarFits(56, 32)).toBeLessThan(screenBarFits(56, 16))
  })
})

describe('what the plus offers at a place', () => {
  it('is what the json takes that is also offered, in the json\'s order', () => {
    expect(screenBarTakes(['picture', 'video', 'voice', 'note'], null)).toEqual(DATA.takes)
    expect(screenBarTakes(['video', 'note'], null)).toEqual(['note', 'video'])
    expect(screenBarTakes([], null)).toEqual([])
    expect(screenBarTakes(['hologram', DATA.unread], null)).toEqual([])
  })

  it('at a place, a kind that cannot be kept at a point is not offered: none is unplaced now, so a place is offered what the whole smoke is', () => {
    // The rule stands (a kind whose json says `placed` false is left out at a place), and today no kind says so: a picture has a place too.
    const unplaced = SCREEN_BAR_KINDS.filter(one => !one.placed).map(one => one.kind)
    expect(unplaced).toEqual([])
    expect(screenBarTakes(DATA.takes, 0.4)).toEqual(DATA.takes)
    expect(screenBarTakes(DATA.takes, 0)).toEqual(DATA.takes)
    expect(screenBarTakes(DATA.takes, null)).toEqual(DATA.takes)
    expect(screenBarTakes(DATA.takes, 0.4)).toContain(DATA.tells.pictures)
    // Still only what is offered, in the json's order, at a place as for the whole smoke.
    expect(screenBarTakes([DATA.tells.pictures, DATA.tells.words], 0.4)).toEqual([DATA.tells.words, DATA.tells.pictures])
  })
})

describe('the scene names no word of the vocabulary', () => {
  it('no string in the bar\'s files is one of the aspect words', () => {
    const words = new Set<string>(ASPECT_WORDS)
    for (const name of ['screen-bar-items.ts', 'screen-bar.ts', 'screen-bar-sheet.ts']) {
      const path = join(dirname(fileURLToPath(import.meta.url)), name)
      const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true)
      const found: string[] = []
      const visit = (node: ts.Node): void => {
        if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && words.has(node.text)) found.push(node.text)
        node.forEachChild(visit)
      }
      visit(file)
      expect(found, name).toEqual([])
    }
  })
})

describe('the bar\'s own sentences', () => {
  const LANGUAGES = ['en', 'ja', 'zh', 'es', 'ar', 'pt', 'fr', 'de', 'ko', 'ru', 'hi', 'id', 'tr', 'it']
  const fragment = WORDS as Readonly<Record<string, Readonly<Record<string, string>>>>
  const holes = (said: string): string[] => [...said.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(one => one[1]!).sort()
  /** Each sentence, and what it has to fill in. */
  const BAR: Readonly<Record<string, readonly string[]>> = {
    'journal.screen.bar.called': ['where'],
    'journal.screen.bar.note': [],
    'journal.screen.bar.clip': [],
    'journal.screen.bar.told': [],
    'journal.screen.bar.item': ['what', 'where'],
    'journal.screen.bar.nth': ['n', 'what', 'where'],
    'journal.screen.bar.holds': ['what', 'where'],
    'journal.screen.bar.back': [],
    'journal.screen.bar.plus': [],
    'journal.screen.bar.add': ['where'],
    'journal.screen.bar.list': ['list', 'what'],
    'journal.screen.bar.larger': [],
    'journal.screen.bar.smaller': [],
  }

  it('are thirteen, written in all fourteen languages, the same keys in each', () => {
    expect(Object.keys(fragment).sort()).toEqual([...LANGUAGES].sort())
    for (const language of LANGUAGES) {
      expect(Object.keys(fragment[language]!).filter(key => key.startsWith('journal.screen.bar.')).sort(), language).toEqual(Object.keys(BAR).sort())
      expect(Object.keys(fragment[language]!).sort(), language).toEqual(Object.keys(fragment['en']!).sort())
    }
  })

  it('say something in each, with exactly the same things to fill in', () => {
    for (const [key, fills] of Object.entries(BAR)) for (const language of LANGUAGES) {
      const said = fragment[language]![key]!
      expect(said.trim().length, `${language} ${key}`).toBeGreaterThan(0)
      expect(holes(said), `${language} ${key}`).toEqual(fills)
    }
  })

  it('the English is the plan\'s own', () => {
    expect(Object.fromEntries(Object.keys(BAR).map(key => [key.slice('journal.screen.bar.'.length), fragment['en']![key]]))).toEqual({
      called: 'Notes, clips and answers: {where}', note: 'Note', clip: 'Clip', told: 'Answer', item: '{what}, {where}', nth: '{what} {n}, {where}',
      holds: '{where}: {what}', back: 'Back to the cigar', plus: 'Add to this moment', add: 'Add to {where}',
      list: '{list}, {what}', larger: 'Larger', smaller: 'Smaller',
    })
  })

  it('are translated, not left in English; and in Portuguese an entry is never a "registro"', () => {
    for (const language of LANGUAGES.filter(one => one !== 'en')) for (const [key, fills] of Object.entries(BAR)) {
      if (!fills.length) expect(fragment[language]![key], `${language} ${key}`).not.toBe(fragment['en']![key])
    }
    // A list is joined by each language's own mark: the ones that write another comma say so in their catalog.
    expect(['ja', 'zh', 'ar'].map(language => fragment[language]!['journal.screen.bar.list'])).toEqual(['{list}、{what}', '{list}、{what}', '{list}، {what}'])
    for (const said of Object.values(fragment['pt']!)) expect(/registro/i.test(said)).toBe(false)
  })

  it('the row is named for all it holds, and the kind of what a point tells has a word of its own that claims no change', () => {
    // (Found 2026-12-29: the row was still "Notes and clips" though it held what a point tells and could hold nothing else; and a line with no title was said by "Changed here", which is only true of an answer that differs from the one before.)
    expect(RULES.said.barTold).toBe('journal.screen.bar.told')
    expect(RULES.said.barTold).not.toBe(RULES.said.changedHere)
    expect(screenBarKind(TOLD).said).toBe('barTold')
    for (const language of LANGUAGES) {
      const words = fragment[language]!
      // The kind's word is one of the row's own name's: the row says it holds answers, in the word an item of it is said by.
      expect(words['journal.screen.bar.called']!.toLowerCase(), language).toContain(words['journal.screen.bar.told']!.toLowerCase().slice(0, 4))
      expect(new Set([words['journal.screen.bar.note'], words['journal.screen.bar.clip'], words['journal.screen.bar.told']]).size, language).toBe(3)
    }
  })

  it('every kind\'s word, and every other the bar asks for, is one the plan names', () => {
    const named = ['barNote', 'barVoice', 'barVideo', 'barPicture', 'barClip', 'barTold', 'barCalled', 'barItem', 'barNth', 'barHolds', 'barBack', 'barPlus', 'barAdd', 'barList', 'barLarger', 'barSmaller']
    for (const one of SCREEN_BAR_KINDS) expect(named, one.kind).toContain(one.said)
    // What the bar's own file asks for by a written word.
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'screen-bar.ts'), 'utf8')
    const asked = [...source.matchAll(/say\('([A-Za-z]+)'/g)].map(one => one[1]!)
    expect(asked.length).toBeGreaterThan(3)
    for (const word of asked) expect([...named, 'whole'], word).toContain(word)
  })
})
