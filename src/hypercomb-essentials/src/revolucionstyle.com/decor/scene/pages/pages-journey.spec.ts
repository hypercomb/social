import { describe, expect, it } from 'vitest'
import { journeyOf } from './pages-journey.js'
import type { PageLine } from './pages-model.js'

const part = (name: string, ...answers: string[]): PageLine => ({ kind: 'part', name, part: name, answers }) as PageLine
const keys = (lines: PageLine[], has = {}): string[] => journeyOf(lines, has).map(one => one.key)

describe('the steps of a close-up', () => {
  it('is the whole cigar alone while nothing is told', () => {
    expect(journeyOf([])).toMatchObject([{ kind: 'whole', name: '', word: '', text: '' }])
  })

  it('goes from the leaf to the last ash however it was written, then the words', () => {
    const lines = [{ kind: 'name', text: 'A quiet evening' }, { kind: 'prose', text: 'One.' }, part('timepiece', '90 minutes'), part('flavour', 'Cedar'), part('burn', 'Canoed'), part('wrapper', 'Maduro'), { kind: 'prose', text: 'Two.' }] as PageLine[]
    const steps = journeyOf(lines)
    expect(steps.map(one => one.key)).toEqual(['whole', 'wrapper', 'burn', 'flavour', 'timepiece', 'words'])
    expect(steps[0]!.text).toBe('A quiet evening')
    expect(steps.at(-1)!.text).toBe('One.\n\nTwo.')
    expect(steps.at(-2)!.word, 'the time shows where it is told on the cigar').toBe('minutes')
  })

  it('has one step for a thing said twice, none for one said empty, and takes in what it does not know before the marks', () => {
    expect(journeyOf([part('burn', 'Even'), part('burn', 'Even', 'Canoed'), part('draw')])[1]).toMatchObject({ key: 'burn', answers: ['Even', 'Canoed'] })
    expect(journeyOf([part('burn', 'Even'), part('draw')])).toHaveLength(2)
    expect(keys([part('timepiece', '9'), part('someday', 'x'), part('pairing', 'Tea')], { marks: 'ratings' })).toEqual(['whole', 'pairing', 'someday', 'ratings', 'timepiece'])
    expect(keys([], { pictures: true })).toEqual(['whole', 'words'])
  })

  it('an entry told in thirds: a heading stands over the words under it, never by itself (D-55)', () => {
    const prose = (text: string): PageLine => ({ kind: 'prose', text }) as PageLine
    const lines = [
      { kind: 'name', text: 'Padrón 1964' } as PageLine, part('wrapper', 'Maduro'),
      prose('First third:'), part('flavour', 'Cedar'), prose('Sweet and easy.'),
      prose('Second third:'), part('flavour', 'Cocoa'),
      prose('Letztes Drittel：'), prose('It got hot.'), prose('And then it was over.'),
    ]
    const steps = journeyOf(lines)
    expect(steps.map(one => one.key)).toEqual(['whole', 'wrapper', 'flavour', 'words'])
    expect(steps[2]!.answers, 'an answer said in two thirds is one step').toEqual(['Cedar', 'Cocoa'])
    expect(steps.at(-1)!.text).toBe('First third:\n\nSweet and easy.\n\nLetztes Drittel：\n\nIt got hot.\n\nAnd then it was over.')
    // Headings and answers only: there are no words of the person's own, so there is no step for them.
    expect(keys([prose('First third:'), part('flavour', 'Cedar'), prose('Final third:')])).toEqual(['whole', 'flavour'])
    // A line that only looks like one is the person's own, as it ever was.
    expect(journeyOf([prose('Note to self:'), prose('First third: cedar')]).at(-1)!.text).toBe('Note to self:\n\nFirst third: cedar')
  })
})
