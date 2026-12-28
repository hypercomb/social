// WHAT THE JOURNAL SCREEN SHOWS OF AN ENTRY (journal-screen.md points 21 to
// 23): only what was told, every word the entry's own, and the end by whose
// it is.
import { describe, expect, it } from 'vitest'
import { cigarOf } from './cigar-box.js'
import RULES from './screen-rules.json'
import { screenTold, toldWords, type ScreenEntry, type ScreenStep } from './screen-told.js'
import type { ScreenThird } from './screen-thirds.js'

const shape = cigarOf(5, 50, 0.16)
const whole = (text: string): ScreenStep => ({ key: 'whole', kind: 'whole', name: '', word: '', part: '', answers: [], text })
const thing = (name: string, part: string, answers: string[], word = name): ScreenStep => ({ key: name, kind: 'thing', name, word, part, answers, text: '' })
const marksStep: ScreenStep = { key: 'ratings', kind: 'marks', name: 'ratings', word: 'ratings', part: '', answers: [], text: '' }
const words = (text: string): ScreenStep => ({ key: 'words', kind: 'words', name: '', word: '', part: '', answers: [], text })
const entry = (steps: ScreenStep[], more: Partial<ScreenEntry> = {}): ScreenEntry => ({ steps, shape, ...more })

const ORDINARY = [
  whole('Kept for the first snow'),
  thing('wrapper', 'Wrapper', ['Maduro', 'rustic']), thing('brand', 'Brand', ['Revolución']), thing('burn', 'Burn', ['A little wavy']),
  thing('flavour', 'Flavour', ['Cedar', 'Black Pepper', 'Cocoa']), thing('minutes', 'Burn time', ['70 minutes'], 'burn'),
  words('It sulked for ten minutes after I lit it.\n\nThe last inch was all cocoa.'),
]
const THIRDS: ScreenThird[] = [
  { third: null, lines: [{ kind: 'part', part: 'Wrapper', name: 'wrapper', answers: ['Maduro'] }] },
  { third: 'first', at: 0.2, lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['Cedar'] }, { kind: 'part', part: 'Strength', name: 'strength', answers: ['Mild to medium'], level: 0.25 }], words: 'Dry and clean.' },
  { third: 'second', at: 0.55, lines: [] },
  { third: 'final', at: 0.9, lines: [{ kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'], level: 1 }], clips: ['voice-1'] },
]

describe('only what was told is shown', () => {
  it('an ordinary entry: its name, a row for each thing answered, its words by the paragraph', () => {
    const told = screenTold(entry(ORDINARY, { date: 'Saturday, December 19, 2026', count: { at: 4, of: 12 } }))
    expect(told.name).toBe('Kept for the first snow')
    expect(told.date).toBe('Saturday, December 19, 2026')
    expect(told.rows.map(row => [row.title, row.answers])).toEqual([
      ['Wrapper', ['Maduro', 'rustic']], ['Brand', ['Revolución']], ['Burn', ['A little wavy']], ['Flavour', ['Cedar', 'Black Pepper', 'Cocoa']], ['Burn time', ['70 minutes']],
    ])
    expect(told.words).toEqual(['It sulked for ten minutes after I lit it.', 'The last inch was all cocoa.'])
    expect([told.bare, told.notice, told.marks, told.stroke, told.thirds, told.count]).toEqual([false, '', null, null, [], { at: 4, of: 12 }])
  })

  it('a thing with no answer has no row, and nothing says it is missing (point 21)', () => {
    const told = screenTold(entry([whole('Monday'), thing('wrapper', 'Wrapper', []), thing('burn', 'Burn', ['Even']), words('')]))
    expect(told.rows.map(row => row.name)).toEqual(['burn'])
    expect(told.steps.map(step => step.key)).toEqual(['whole', 'burn'])
    expect(told.words).toEqual([])
    expect(toldWords(told)).toEqual(['Monday', 'Burn', 'Even'])
  })

  it('every word shown is the entry\'s own, its date or its writer (point 22)', () => {
    const given = entry(ORDINARY, { date: 'Saturday', by: 'Inés', whose: 'other', thirds: THIRDS, marks: { of: 5, rows: [{ called: 'Draw', mark: 4, said: '4 of 5' }, { called: 'Burn', mark: 0 }] } })
    const told = screenTold(given)
    const own = new Set([
      'Saturday', 'Inés',
      ...given.steps.flatMap(step => [step.part, ...step.answers, ...step.text.split(/\n\s*\n/)]),
      ...THIRDS.flatMap(one => [...one.lines.flatMap(line => line.kind === 'part' ? [line.part, ...line.answers] : [line.text]), one.words ?? '']),
      'Draw', '4 of 5',
    ])
    const shown = toldWords(told)
    expect(shown.length).toBeGreaterThan(12)
    for (const one of shown) expect(own.has(one), one).toBe(true)
  })

  it('a mark is there because it was given; none given, no marks', () => {
    const given = { of: 5, rows: [{ called: 'Draw', mark: 4 }, { called: 'Burn', mark: 0 }] }
    const told = screenTold(entry([whole('A'), thing('burn', 'Burn', ['Even']), marksStep, words('')], { marks: given }))
    expect(told.marks).toEqual({ of: 5, rows: [{ called: 'Draw', mark: 4 }] })
    expect(told.rows.map(row => row.kind)).toEqual(['thing', 'marks'])
    const none = screenTold(entry([whole('A'), marksStep], { marks: { of: 5, rows: [] } }))
    expect([none.marks, none.rows]).toEqual([null, []])
  })

  it('which things have a place for each answer\'s picture is data', () => {
    const told = screenTold(entry(ORDINARY))
    expect(told.rows.filter(row => row.pictured).map(row => row.name)).toEqual(RULES.pictured)
  })

  it('the writer is said only on somebody else\'s entry', () => {
    expect(screenTold(entry(ORDINARY, { by: 'Inés', whose: 'other' })).by).toBe('Inés')
    expect(screenTold(entry(ORDINARY, { by: 'Inés', whose: 'own' })).by).toBe('')
    expect(screenTold(entry(ORDINARY, { by: 'Inés' })).whose).toBe('own')
  })

  it('where it is among the entries is said only when it is known', () => {
    expect(screenTold(entry(ORDINARY, { count: { at: 0, of: 0 } })).count).toBeNull()
    expect(screenTold(entry(ORDINARY)).count).toBeNull()
  })
})

describe('thirds (point 23)', () => {
  it('a third told is a block; one that says nothing is not there and is not named', () => {
    const told = screenTold(entry(ORDINARY, { thirds: THIRDS }))
    expect(told.thirds.map(one => one.third)).toEqual(['first', 'final'])
    expect(told.stroke).toEqual([3, null, 8])
    expect(told.clips).toEqual([])
    expect(told.thirds[1]!.clips).toEqual(['voice-1'])
  })

  it('the stroke is not drawn when fewer than two thirds tell their strength', () => {
    const told = screenTold(entry(ORDINARY, { thirds: THIRDS.slice(0, 3) }))
    expect(told.stroke).toBeNull()
  })

  it('the thirds are read after the whole smoke\'s answers, before its words, in the order smoked', () => {
    const told = screenTold(entry(ORDINARY, { thirds: THIRDS }))
    expect(told.steps.filter(step => step.part === null).map(step => step.key)).toEqual(['whole', 'wrapper', 'brand', 'burn', 'flavour', 'minutes', 'third/first', 'third/final', 'words'])
    // A third is shown as itself: which one, and how far the smoke had burned by it.
    expect(told.steps.filter(step => step.kind === 'third' && step.part === null).map(step => [step.word, step.third, step.at, step.line])).toEqual([[RULES.third.word, 'first', 0.2, true], [RULES.third.word, 'final', 0.9, true]])
    expect(told.steps.filter(step => step.kind !== 'third').every(step => step.third === null && step.at === null && step.part === null)).toBe(true)
  })

  it('each thing a third tells is a line of its own, read after the third\'s heading: what is pictured first (each aspect can be highlighted)', () => {
    const told = screenTold(entry(ORDINARY, { thirds: THIRDS }))
    expect(told.steps.map(step => step.key)).toEqual([
      'whole', 'wrapper', 'brand', 'burn', 'flavour', 'minutes',
      'third/first', 'third/first/flavour', 'third/first/strength', 'third/final', 'third/final/strength', 'words',
    ])
    // It is a step of its third: shown under its own word, on the cigar as that third left it.
    expect(told.steps.filter(step => step.part !== null).map(step => [step.key, step.kind, step.name, step.word, step.third, step.at, step.line, step.part, step.pictured])).toEqual([
      ['third/first/flavour', 'third', 'flavour', 'flavour', 'first', 0.2, true, 'third/first', false],
      ['third/first/strength', 'third', 'strength', 'strength', 'first', 0.2, true, 'third/first', false],
      ['third/final/strength', 'third', 'strength', 'strength', 'final', 0.9, true, 'third/final', false],
    ])
    // Every line there is has a step, and no step is told twice.
    const keys = told.steps.map(step => step.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const block of told.thirds) for (const row of block.rows) expect(keys, row.name).toContain(`${block.key}/${row.name}`)
  })
})

describe('the order of the steps, and what the viewport is told of each', () => {
  it('is the journey\'s: the whole of it, each thing told, then the words', () => {
    const told = screenTold(entry(ORDINARY))
    // The whole of it and the person's words have no line of their own to highlight; everything told between them has.
    expect(told.steps.map(step => [step.key, step.kind, step.line])).toEqual([
      ['whole', 'whole', false], ['wrapper', 'thing', true], ['brand', 'thing', true], ['burn', 'thing', true],
      ['flavour', 'thing', true], ['minutes', 'thing', true], ['words', 'words', false],
    ])
    expect(told.steps.filter(step => step.line).map(step => step.key)).toEqual(told.rows.map(row => row.key))
    expect(told.steps.find(step => step.key === 'minutes')!.word).toBe('burn')
  })

  it('which things have pictures that lie by the whole cigar is data', () => {
    expect(RULES.pictured.length).toBeGreaterThan(0)
    for (const name of RULES.pictured) {
      const told = screenTold(entry([whole('A'), thing(name, 'Its title', ['told']), thing('burn', 'Burn', ['Even'])]))
      expect(told.steps.map(step => step.pictured), name).toEqual([false, true, false])
      expect(told.rows.map(row => row.pictured), name).toEqual([true, false])
    }
  })

  it('always opens on the whole of it, even where the entry has no name', () => {
    const told = screenTold(entry([thing('burn', 'Burn', ['Even'])]))
    expect(told.steps.map(step => step.key)).toEqual(['whole', 'burn'])
    expect(told.name).toBe('')
  })

  it('photographs or clips with no words are still the end of the reading', () => {
    const told = screenTold(entry([whole('A'), thing('burn', 'Burn', ['Even'])], { pictures: ['p1'] }))
    expect(told.steps.map(step => step.key)).toEqual(['whole', 'burn', 'words'])
  })
})

describe('an entry told very little', () => {
  it('is one block: three answers or fewer and hardly a word', () => {
    const told = screenTold(entry([whole(''), thing('wrapper', 'Wrapper', ['Habano']), thing('burn', 'Burn', ['Even']), words('Better than the first one from this box.')], { date: 'Tuesday' }))
    expect([told.bare, told.name, told.notice]).toEqual([true, '', ''])
    expect(told.steps.map(step => step.key)).toEqual(['whole', 'wrapper', 'burn', 'words'])
  })

  it('is not, with a fourth answer, a long word, marks, a photograph or a third', () => {
    const few = [whole(''), thing('wrapper', 'Wrapper', ['Habano']), thing('burn', 'Burn', ['Even'])]
    expect(screenTold(entry(few)).bare).toBe(true)
    expect(screenTold(entry([...few, thing('cut', 'Cut', ['Straight']), thing('draw', 'Draw', ['Firm'])])).bare).toBe(false)
    expect(screenTold(entry([...few, words('x'.repeat(RULES.bare.letters + 1))])).bare).toBe(false)
    expect(screenTold(entry([...few, words('one\n\ntwo')])).bare).toBe(false)
    expect(screenTold(entry(few, { pictures: ['p'] })).bare).toBe(false)
    expect(screenTold(entry(few, { thirds: THIRDS })).bare).toBe(false)
    expect(screenTold(entry([...few, marksStep], { marks: { of: 5, rows: [{ called: 'Draw', mark: 3 }] } })).bare).toBe(false)
  })

  it('with nothing told at all says one sentence: an invitation on your own, a plain one on another\'s', () => {
    const nothing = [whole(''), words('')]
    expect(screenTold(entry(nothing, { whose: 'writing' })).notice).toBe('invite')
    expect(screenTold(entry(nothing, { whose: 'own' })).notice).toBe('invite')
    expect(screenTold(entry(nothing, { whose: 'other' })).notice).toBe('nothing')
    expect(screenTold(entry(nothing, { whose: 'other' })).bare).toBe(false)
    expect(toldWords(screenTold(entry(nothing)))).toEqual([])
  })
})

describe('what ends an entry, by whose it is', () => {
  it('writing: go on writing; your own: change it; another\'s: nothing; one that waits: publish or not', () => {
    const endings = (whose: ScreenEntry['whose']): readonly string[] => screenTold(entry(ORDINARY, { whose })).endings
    expect(endings('writing')).toEqual(['write'])
    expect(endings('own')).toEqual(['change'])
    expect(endings('other')).toEqual([])
    expect(endings('waiting')).toEqual(['publish', 'decline'])
    expect(RULES.primary).toEqual(['publish'])
  })

  it('another\'s says so when you have an entry of the same cigar', () => {
    expect(screenTold(entry(ORDINARY, { whose: 'other', mine: true })).endings).toEqual(['mine'])
  })

  it('words that are late offer nothing; words that never came offer trying again', () => {
    const late = screenTold(entry([whole('A')], { whose: 'other', waits: 'late' }))
    expect([late.notice, late.endings]).toEqual(['late', []])
    const lost = screenTold(entry([whole('A')], { whose: 'other', waits: 'lost' }))
    expect([lost.notice, lost.endings]).toEqual(['lost', ['again']])
  })

  it('one that waits for its owner shows no picture and plays nothing', () => {
    const told = screenTold(entry(ORDINARY, { whose: 'waiting', pictures: ['p1'], clips: ['c1'], thirds: THIRDS }))
    expect([told.pictures, told.clips, told.thirds.flatMap(one => one.clips)]).toEqual([[], [], []])
  })
})
