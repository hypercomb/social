// WHAT THE BAR UNDER THE TIMELINE HOLDS, with no page in sight: the items an
// entry keeps and their order, what is in range of a place, the kinds a tick
// wears, how high the bar is, how many marks fit a tick, and what the plus
// may offer.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { ASPECT_WORDS } from '../../../../journal/choices/choice-list.js'
import DATA from './screen-bar.json'
import {
  SCREEN_BAR_KINDS, SCREEN_BAR_SIZES, SCREEN_BAR_STAYS, SCREEN_BAR_TELLS, screenBarFits, screenBarGroups, screenBarHigh, screenBarInRange, screenBarItems,
  screenBarKind, screenBarTakes, screenBarTickKinds, type ScreenBarFrom, type ScreenBarItem,
} from './screen-bar-items.js'
import { TIMELINE_SNAP, type ScreenPoint } from './screen-timeline.js'
import type { ThirdBlock } from './screen-thirds.js'
import WORDS from './words/words.json'

const point = (id: string, from: number, to = from, at = (from + to) / 2, third: string | null = null): ScreenPoint => ({ id, from, to, at, said: id, third })
const block = (third: string, more: Partial<ThirdBlock> = {}): ThirdBlock =>
  ({ key: `third/${third}`, third, slot: 0, at: null, rows: [], words: [], clips: [], level: null, ...more })
const told = (more: Partial<ScreenBarFrom['told']> = {}): ScreenBarFrom['told'] => ({ thirds: [], words: [], pictures: [], clips: [], ...more })
const keys = (items: readonly ScreenBarItem[]): string[] => items.map(one => one.key)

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
    // What the json says a clip not read yet is, and what words and pictures are, are kinds it holds.
    for (const name of [DATA.unread, DATA.tells.words, DATA.tells.pictures, ...DATA.takes]) expect(Object.keys(DATA.kinds)).toContain(name)
    expect(screenBarKind(DATA.tells.words).opens).toBe('words')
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

  it('answers are never items, and a block that says no words and keeps no clip gives none', () => {
    const rows = [{ name: 'flavour-of', title: 'Flavour', answers: ['Cedar'], pictured: false }]
    const items = screenBarItems({ points: [point('first', 0, 0.3333, 0.2, 'first')], told: told({ thirds: [block('first', { rows })] }) })
    expect(items).toEqual([])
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
    // Its tick wears the picture's kind, last by rank.
    expect(screenBarTickKinds(items).get('min-10')).toEqual([DATA.tells.words, kinds['k-voice'], kinds['k-video'], DATA.tells.pictures])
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
    expect(screenBarTickKinds(items).size).toBe(0)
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

  it('at rest it is everything, in the same order', () => {
    expect(screenBarInRange(items, POINTS, null)).toBe(items)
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

  it('keeps the order of the items, and answers nothing for a place that is no number', () => {
    const shown = screenBarInRange(items, POINTS, 0.5)
    expect(keys(shown)).toEqual(keys(items).filter(key => keys(shown).includes(key)))
    expect(screenBarInRange(items, POINTS, Number.NaN)).toEqual([])
  })
})

describe('the kinds a tick wears', () => {
  it('are the kinds kept at each point, each once, by rank; the whole smoke makes no tick', () => {
    const items = screenBarItems({
      points: POINTS,
      told: told({ words: ['Opening.'], clips: ['w'], pictures: ['p'], thirds: [block('min-10', { words: ['A note.'], clips: ['v-1', 'a-1', 'v-2', 'a-2', 'u-1'] })] }),
      kindOf: sig => (sig.startsWith('v') ? 'video' : sig.startsWith('a') ? 'voice' : undefined),
    })
    const ticks = screenBarTickKinds(items)
    expect([...ticks.keys()]).toEqual(['min-10'])
    expect(ticks.get('min-10')).toEqual(['note', 'voice', 'video', DATA.unread])
    expect(screenBarTickKinds(screenBarItems(ENTRY)).get('second')).toEqual(['note', 'voice', 'video'])
    expect(screenBarTickKinds([]).size).toBe(0)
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

  it('are twelve, written in all fourteen languages, the same keys in each', () => {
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
      called: 'Notes and clips: {where}', note: 'Note', clip: 'Clip', item: '{what}, {where}', nth: '{what} {n}, {where}',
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

  it('every kind\'s word, and every other the bar asks for, is one the plan names', () => {
    const named = ['barNote', 'barVoice', 'barVideo', 'barPicture', 'barClip', 'barCalled', 'barItem', 'barNth', 'barHolds', 'barBack', 'barPlus', 'barAdd', 'barList', 'barLarger', 'barSmaller']
    for (const one of SCREEN_BAR_KINDS) expect(named, one.kind).toContain(one.said)
    // What the bar's own file asks for by a written word.
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'screen-bar.ts'), 'utf8')
    const asked = [...source.matchAll(/say\('([A-Za-z]+)'/g)].map(one => one[1]!)
    expect(asked.length).toBeGreaterThan(3)
    for (const word of asked) expect([...named, 'whole'], word).toContain(word)
  })
})
