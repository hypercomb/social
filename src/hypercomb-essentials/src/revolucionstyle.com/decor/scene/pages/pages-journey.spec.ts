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
})
