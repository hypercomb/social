// AN ENTRY TOLD IN THIRDS, and the strength stroke (journal-screen.md
// section 5; point 23).
import { describe, expect, it } from 'vitest'
import { levelOn, strengthStroke, thirdBlocks, type ScreenLine, type ScreenThird } from './screen-thirds.js'

const part = (name: string, title: string, answers: string[], level?: number): ScreenLine => ({ kind: 'part', part: title, name, answers, ...(level === undefined ? {} : { level }) })
const third = (id: string | null, lines: ScreenLine[], more: Partial<ScreenThird> = {}): ScreenThird => ({ third: id, lines, ...more })
const strong = (level: number): ScreenLine => part('strength', 'Strength', ['said'], level)

describe('thirds as blocks', () => {
  it('each third told is a block, in the order smoked, with only what it tells', () => {
    const blocks = thirdBlocks([
      third(null, [part('wrapper', 'Wrapper', ['Maduro'])]),
      third('first', [part('flavour', 'Flavour', ['Cedar']), strong(0.25), { kind: 'prose', text: 'Dry and clean.' }], { at: 0.2 }),
      third('second', [part('flavour', 'Flavour', [])], { at: 0.55 }),
      third('final', [part('flavour', 'Flavour', ['Cocoa'])], { at: 0.9, clips: ['a'] }),
    ])
    expect(blocks.map(one => [one.key, one.third, one.slot])).toEqual([['third/first', 'first', 0], ['third/final', 'final', 2]])
    expect(blocks[0]!.rows.map(row => [row.title, row.answers, row.pictured])).toEqual([['Flavour', ['Cedar'], true], ['Strength', ['said'], false]])
    expect(blocks[0]!.words).toEqual(['Dry and clean.'])
    expect(blocks[1]!.clips).toEqual(['a'])
  })

  it('a third that says nothing has no block, and the whole smoke is never one', () => {
    expect(thirdBlocks([third('first', []), third(null, [strong(1)])])).toEqual([])
    expect(thirdBlocks(undefined)).toEqual([])
  })

  it('stands by the order given where nothing says how far it had burned, and takes its own words over its prose lines', () => {
    const blocks = thirdBlocks([third('a', [strong(0)]), third('b', [strong(0), { kind: 'prose', text: 'one' }], { words: 'two\n\nthree' })])
    expect(blocks.map(one => one.slot)).toEqual([0, 1])
    expect(blocks[1]!.words).toEqual(['two', 'three'])
  })
})

describe('the strength stroke', () => {
  const blocks = (levels: (number | null)[]) => thirdBlocks(levels.map((level, at) =>
    third(['first', 'second', 'final'][at]!, level === null ? [part('flavour', 'Flavour', ['Cedar'])] : [strong(level)], { at: [0.2, 0.55, 0.9][at]! })))

  it('is drawn only when two thirds or more tell their strength', () => {
    expect(strengthStroke(blocks([0.5, null, null]))).toBeNull()
    expect(strengthStroke(blocks([null, null, null]))).toBeNull()
    expect(strengthStroke([])).toBeNull()
    expect(strengthStroke(blocks([0.5, 1, null]))).not.toBeNull()
  })

  it('is 1.5, 3, 4.5, 6 or 8 px from mild to full, stepped at each third', () => {
    expect(strengthStroke(blocks([0, 0.25, 0.5]))).toEqual([1.5, 3, 4.5])
    expect(strengthStroke(blocks([0.75, 1, 1]))).toEqual([6, 8, 8])
  })

  it('leaves a gap where a third does not tell its strength', () => {
    expect(strengthStroke(blocks([0.25, null, 1]))).toEqual([3, null, 8])
    expect(strengthStroke(blocks([null, 0.5, 0.75]))).toEqual([null, 4.5, 6])
  })

  it('reads where an answer stands on its scale from whoever knows the scale', () => {
    const scale = [['Mild'], ['Mild to medium', 'mild-medium'], ['Medium'], ['Medium to full'], ['Full']]
    expect(levelOn(['Medium to full'], scale)).toBe(0.75)
    expect(levelOn(['mild medium'], scale)).toBe(0.25)
    expect(levelOn(['Suave'], scale)).toBeNull()
    expect(levelOn(['Full'], [['Full']])).toBeNull()
  })
})
