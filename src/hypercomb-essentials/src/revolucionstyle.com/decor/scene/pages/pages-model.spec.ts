import { describe, expect, it } from 'vitest'
import { PAGES_FIRST, askedWords, heardFrom, interviewNext, pageLines, pageSays, standingOf, withStory, type PagePart } from './pages-model.js'

const PARTS: PagePart[] = [
  { name: 'cigar', ways: ['Cigar'], names: true },
  { name: 'strength', ways: ['Strength'] },
  { name: 'flavour', ways: ['Flavour', 'Saveur'] },
]

describe('pageLines', () => {
  it('sets the name, the parts and the prose in the order written', () => {
    expect(pageLines('Partagás No. 4\nStrength: Full\nA slow evening.\nRain on the roof.\n\nSaveur: cocoa, cedar', PARTS)).toEqual([
      { kind: 'name', text: 'Partagás No. 4' },
      { kind: 'part', part: 'Strength', name: 'strength', answers: ['Full'] },
      { kind: 'prose', text: 'A slow evening.\nRain on the roof.' },
      { kind: 'part', part: 'Saveur', name: 'flavour', answers: ['cocoa', 'cedar'] },
    ])
  })
  it('reads a first line that opens a part as that part, and an unknown opener as prose', () => {
    expect(pageLines('Strength: Mild\nNote: bring matches', PARTS)).toEqual([
      { kind: 'part', part: 'Strength', name: 'strength', answers: ['Mild'] },
      { kind: 'prose', text: 'Note: bring matches' },
    ])
  })
  it('says nothing for an empty page', () => expect(pageLines(' \n\n', PARTS)).toEqual([]))
})

describe('interviewNext', () => {
  it('asks in order, past what is said and what was passed over', () => {
    expect(interviewNext('', PARTS, new Set())?.name).toBe('cigar')
    expect(interviewNext('Robusto', PARTS, new Set())?.name).toBe('strength')
    expect(interviewNext('Robusto', PARTS, new Set(['strength']))?.name).toBe('flavour')
    expect(interviewNext('Robusto\nStrength: Mild\nFlavour: cedar', PARTS, new Set())).toBeNull()
  })
  it('a part with no answer is not said', () => expect(pageSays('Robusto\nStrength:', PARTS[1]!, PARTS)).toBe(false))
})

describe('standingOf', () => {
  it('keeps the tab and the community view, and always comes back to the page', () => {
    expect(standingOf({ add: 'app', show: 'mine' })).toEqual({ add: 'app', show: 'mine' })
  })
  it('reads anything else as first opened', () => {
    for (const bad of [null, 3, 'x', { tab: 'community', add: 'admin', show: 7 }]) expect(standingOf(bad)).toEqual(PAGES_FIRST)
  })
})

describe('what a model may write', () => {
  it('names the parts there are', () => expect(askedWords(PARTS)).toContain('Strength, Flavour'))
  it('asks for no question of its own: the chat asks the next, with its answers under it', () => expect(askedWords(PARTS)).not.toContain('"ask"'))
  it('takes answers only for parts the room has, as plain words', () => {
    const heard = heardFrom('Sure: {"name":"Robusto: x","parts":{"Strength":["Full, Flavour: tar"],"Admin":["y"],"saveur":"cedar"},"story":"Good night.","ask":"Then?"}', PARTS)
    expect(heard?.name).toBe('Robusto x')
    expect(heard?.parts.map(one => [one.thing.name, one.answers])).toEqual([['strength', ['Full Flavour tar']], ['flavour', ['cedar']]])
    expect(heard?.story).toBe('Good night.')
    expect(heard, 'a question of its own is dropped').not.toHaveProperty('ask')
  })
  it('is null for anything that is not an answer', () => {
    expect(heardFrom('I cannot', PARTS)).toBeNull()
    // An ask is one of those it was given, and only where nothing was told.
    const asks = [{ name: 'app', label: 'Use the app instead' }]
    expect(askedWords(PARTS, asks)).toContain('- app: Use the app instead')
    expect(askedWords(PARTS)).not.toContain('"do"')
    expect(heardFrom('{"do":"app"}', PARTS, asks)?.does).toBe('app')
    expect(heardFrom('{"do":"constructor"}', PARTS, asks)?.does).toBeUndefined()
    const both = heardFrom('{"do":"app","story":"It rained."}', PARTS, asks)
    expect(both?.does).toBeUndefined()
    expect(both?.story).toBe('It rained.')
    expect(heardFrom('{broken}', PARTS)).toBeNull()
  })
})

describe('withStory', () => {
  it('adds a paragraph, and leaves the name open on an empty page', () => {
    expect(withStory('Robusto\n', 'Lovely.')).toBe('Robusto\n\nLovely.')
    expect(pageLines(withStory('', 'Lovely.'), PARTS)).toEqual([{ kind: 'prose', text: 'Lovely.' }])
    expect(withStory('Robusto', '  ')).toBe('Robusto')
  })
})
