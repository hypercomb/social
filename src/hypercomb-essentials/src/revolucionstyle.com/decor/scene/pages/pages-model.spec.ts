import { describe, expect, it } from 'vitest'
import {
  PAGES_FIRST, askedWords, heardFrom, interviewNext, pageLines, pageSays, pageThirds, passedKey, passedOver, saidBefore, sameAsBefore,
  standingOf, withStory, type PagePart,
} from './pages-model.js'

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

// ── told in thirds (D-55) ─────────────────────────────────────────────

const WRAPPER: PagePart = { name: 'wrapper', ways: ['Wrapper'] }
const BURN: PagePart = { name: 'burn', ways: ['Burn'] }
const PAIRING: PagePart = { name: 'pairing', ways: ['Pairing'] }
const [CIGAR, STRENGTH, FLAVOUR] = PARTS as [PagePart, PagePart, PagePart]
/** A room in its order: the cigar, a part of the whole smoke, three that change, and one more of the whole smoke. */
const ROOM: PagePart[] = [CIGAR, WRAPPER, STRENGTH, FLAVOUR, BURN, PAIRING]
const ALL = ['first', 'second', 'final']

const SPLIT = [
  'Padr\u00f3n 1964', 'Strength: Mild', '',
  'First third:', 'Flavour: cedar', 'Sweet at the light.', '',
  'Final third:', 'Saveur: leather',
].join('\n')

describe('a page told in thirds, set to be read', () => {
  it('sets a heading by itself, and never as the cigar\u2019s name', () => {
    expect(pageLines('First third:\nFlavour: cedar\nSweet.', ROOM)).toEqual([
      { kind: 'prose', text: 'First third:' },
      { kind: 'part', part: 'Flavour', name: 'flavour', answers: ['cedar'] },
      { kind: 'prose', text: 'Sweet.' },
    ])
    expect(pageLines('Robusto\nA slow evening.\nFinal third:\nHot.', ROOM)).toEqual([
      { kind: 'name', text: 'Robusto' }, { kind: 'prose', text: 'A slow evening.' }, { kind: 'prose', text: 'Final third:' }, { kind: 'prose', text: 'Hot.' },
    ])
  })

  it('gives the whole smoke first, then each third that has words, in the order smoked', () => {
    expect(pageThirds(SPLIT, ROOM)).toEqual([
      { third: null, lines: [{ kind: 'name', text: 'Padr\u00f3n 1964' }, { kind: 'part', part: 'Strength', name: 'strength', answers: ['Mild'] }] },
      { third: 'first', lines: [{ kind: 'part', part: 'Flavour', name: 'flavour', answers: ['cedar'] }, { kind: 'prose', text: 'Sweet at the light.' }] },
      { third: 'final', lines: [{ kind: 'part', part: 'Saveur', name: 'flavour', answers: ['leather'] }] },
    ])
    // Written out of order, read in order; a heading with nothing under it is no third.
    expect(pageThirds('Robusto\n\nFinal third:\nHot.\n\nSecond third:\n\nFirst third:\nSweet.', ROOM).map(one => one.third)).toEqual([null, 'first', 'final'])
  })

  it('never reads a third\u2019s first line as the cigar\u2019s name', () => {
    expect(pageThirds('\nSecond third:\nA quiet stretch.', ROOM)).toEqual([
      { third: null, lines: [] },
      { third: 'second', lines: [{ kind: 'prose', text: 'A quiet stretch.' }] },
    ])
  })

  it('has a third whose only content is a clip (ruling 2)', () => {
    expect(pageThirds('Robusto', ROOM, { final: ['a clip'] })).toEqual([
      { third: null, lines: [{ kind: 'name', text: 'Robusto' }] },
      { third: 'final', lines: [] },
    ])
    expect(pageThirds('Robusto', ROOM, { whole: ['a clip'], final: [] })).toHaveLength(1)
    expect(pageThirds(SPLIT, ROOM, { second: ['a clip'] }).map(one => one.third)).toEqual([null, 'first', 'second', 'final'])
  })

  it('says a part of one third only where that third says it', () => {
    expect(pageSays(SPLIT, FLAVOUR, ROOM)).toBe(true)
    expect(pageSays(SPLIT, FLAVOUR, ROOM, 'first')).toBe(true)
    expect(pageSays(SPLIT, FLAVOUR, ROOM, 'second')).toBe(false)
    expect(pageSays(SPLIT, STRENGTH, ROOM, 'first')).toBe(false)
    expect(pageSays(SPLIT, CIGAR, ROOM, 'final')).toBe(true)
  })
})

describe('the interview, told in thirds', () => {
  const next = (words: string, passed: string[] = [], thirds: string[] = ALL): string => {
    const ask = interviewNext(words, ROOM, new Set(passed), thirds)
    return ask ? `${ask.thing.name}${ask.third ? ` of the ${ask.third}` : ''}` : 'nothing'
  }

  it('asks the whole smoke\u2019s parts once, and the ones that change of each third in turn', () => {
    const asked: string[] = []
    let words = ''
    for (let turn = 0; turn < 20; turn++) {
      const ask = interviewNext(words, ROOM, new Set(), ALL)
      if (!ask) break
      asked.push(`${ask.thing.name}${ask.third ? ` of the ${ask.third}` : ''}`)
      words = ask.thing.names ? 'Robusto' : withStory(words, `${ask.thing.ways[0]}: yes`, ask.third)
    }
    expect(asked).toEqual([
      'cigar', 'wrapper',
      'strength of the first', 'flavour of the first', 'burn of the first',
      'strength of the second', 'flavour of the second', 'burn of the second',
      'strength of the final', 'flavour of the final', 'burn of the final',
      'pairing',
    ])
    expect(next(words)).toBe('nothing')
  })

  it('keeps what was passed over by third and part', () => {
    const page = 'Robusto\nWrapper: Maduro'
    expect(passedKey('strength')).toBe('strength')
    expect(passedKey('strength', 'first')).not.toBe(passedKey('strength', 'second'))
    expect(next(page, [passedKey('strength', 'first')])).toBe('flavour of the first')
    // Passed over for the whole smoke is not passed over for a third.
    expect(next(page, ['strength'])).toBe('strength of the first')
    // "On to the next third" passes over everything a third is asked.
    expect(passedOver(ROOM, 'first')).toEqual(['strength', 'flavour', 'burn'].map(name => passedKey(name, 'first')))
    expect(next(page, passedOver(ROOM, 'first'))).toBe('strength of the second')
    expect(next(page, ALL.flatMap(third => passedOver(ROOM, third)))).toBe('pairing')
  })

  it('asks only of the thirds it is told, and of none where it is told none', () => {
    const page = 'Robusto\nWrapper: Maduro'
    expect(next(page, [], ['final'])).toBe('strength of the final')
    expect(next(page, [], [])).toBe('strength')
    expect(next(page, ['strength', 'flavour', 'burn', 'pairing'], [])).toBe('nothing')
    expect(next(page, [], ['fourth'])).toBe('strength')
  })

  it('ends each third, and then the whole smoke, with what it is told comes last', () => {
    const clip: PagePart = { name: 'clip', ways: ['Clip'] }
    const told = { thirds: ['first', 'final'], last: clip }
    const ask = (words: string, passed: string[]): string => {
      const found = interviewNext(words, ROOM, new Set(passed), told)
      return found ? `${found.thing.name}${found.third ? ` of the ${found.third}` : ''}` : 'nothing'
    }
    const page = 'Robusto\nWrapper: Maduro\nPairing: Rum'
    const first = ['strength', 'flavour', 'burn'].map(name => passedKey(name, 'first'))
    expect(ask(page, first)).toBe('clip of the first')
    expect(passedOver(ROOM, 'first', told)).toEqual([...first, passedKey('clip', 'first')])
    const thirds = [...passedOver(ROOM, 'first', told), ...passedOver(ROOM, 'final', told)]
    expect(ask(page, thirds)).toBe('clip')
    expect(ask(page, [...thirds, 'clip'])).toBe('nothing')
  })

  it('asked as before thirds, answers as before thirds: one part, said anywhere on the page', () => {
    expect(interviewNext(SPLIT, ROOM, new Set())?.name).toBe('wrapper')
    expect(interviewNext(SPLIT, ROOM, new Set(['wrapper']))?.name).toBe('burn')
  })

  it('"Same as before" copies the third before it, every answer and the stop it stood at', () => {
    const page = 'Robusto\n\nFirst third:\nBurn: Canoed, A long run\nFlavour: cedar'
    expect(saidBefore(page, BURN, ROOM, 'second')).toEqual({ third: 'first', part: 'Burn', answers: ['Canoed', 'A long run'] })
    expect(saidBefore(page, BURN, ROOM, 'first')).toBeNull()
    expect(saidBefore(page, STRENGTH, ROOM, 'final')).toBeNull()
    const second = sameAsBefore(page, BURN, ROOM, 'second')
    expect(second).toBe(`${page}\n\nSecond third:\nBurn: Canoed, A long run`)
    // The nearest third before it that says the part, which is not always the one right before.
    expect(sameAsBefore(page, FLAVOUR, ROOM, 'final')).toBe(`${page}\n\nFinal third:\nFlavour: cedar`)
    const moved = second.replace('Second third:\nBurn: Canoed, A long run', 'Second third:\nBurn: Even')
    expect(sameAsBefore(moved, BURN, ROOM, 'final')).toBe(`${moved}\n\nFinal third:\nBurn: Even`)
    // Nothing before it says the part: nothing is written.
    expect(sameAsBefore(page, BURN, ROOM, 'first')).toBe(page)
    expect(sameAsBefore(page, STRENGTH, ROOM, 'second')).toBe(page)
    // The first third's answer stays where it was.
    expect(second.startsWith(page)).toBe(true)
  })
})

describe('a story, told of one third', () => {
  it('goes at the end of that third\u2019s words, with its heading where it has none yet', () => {
    expect(withStory(SPLIT, 'Pepper on the nose.', 'first')).toBe(SPLIT.replace('Sweet at the light.', 'Sweet at the light.\n\nPepper on the nose.'))
    expect(withStory(SPLIT, 'A quiet stretch.', 'second')).toBe(SPLIT.replace('Final third:', 'Second third:\nA quiet stretch.\n\nFinal third:'))
    expect(withStory('Robusto', 'It got hot.', 'final')).toBe('Robusto\n\nFinal third:\nIt got hot.')
  })
  it('without a third, goes at the end of the whole smoke\u2019s words, before the first heading', () => {
    expect(withStory(SPLIT, 'A slow evening.')).toBe(SPLIT.replace('Strength: Mild', 'Strength: Mild\n\nA slow evening.'))
    // The whole smoke of a page that opens with a heading keeps its first line for the cigar's name.
    expect(withStory('First third:\nSweet.', 'A slow evening.')).toBe('\nA slow evening.\n\nFirst third:\nSweet.')
  })
  it('a point that is no third is a point all the same: the whole smoke\u2019s story goes before it, and its own under it', () => {
    const POINTED = 'Robusto\nBurn: Even\n\n25 min:\nBurn: Canoed\n\nThe band came off, 60%:\nStrength: Full'
    expect(withStory(POINTED, 'A slow evening.')).toBe(POINTED.replace('Burn: Even', 'Burn: Even\n\nA slow evening.'))
    expect(withStory(POINTED, 'It ran down one side.', 'min-25')).toBe(POINTED.replace('Burn: Canoed', 'Burn: Canoed\n\nIt ran down one side.'))
    expect(withStory(POINTED, 'It woke up.', 'pct-60')).toBe(`${POINTED}\n\nIt woke up.`)
    expect(withStory('Robusto', 'Half gone.', 'halfway')).toBe('Robusto\n\nHalfway:\nHalf gone.')
    // A heading nobody can place is a line of the page like any other.
    expect(withStory('Robusto\n\nRetrohale:\nOily', 'A slow evening.')).toBe('Robusto\n\nRetrohale:\nOily\n\nA slow evening.')
  })
})

describe('what a model may write, told in thirds', () => {
  const ASKED_BEFORE = [
    'You interview someone about a cigar they smoked, to fill in their journal page.',
    'The page has these parts: Strength, Flavour.',
    'Read what they say and take from it only what they said. Never invent an answer.',
    'Answer with one JSON object and nothing else:',
    '{"name": "what the cigar is called, or empty", "parts": {"<part, exactly as listed>": ["short answer"]}, "story": "anything else worth keeping, in their own words, or empty"}',
  ].join('\n')

  it('is asked exactly as before where it is not asked by thirds', () => {
    expect(askedWords(PARTS)).toBe(ASKED_BEFORE)
    expect(askedWords(PARTS, [], [])).toBe(ASKED_BEFORE)
    // A room with no part that changes has nothing to tell by third.
    expect(askedWords([CIGAR, WRAPPER], [], ALL)).toBe(ASKED_BEFORE.replace('Strength, Flavour', 'Wrapper'))
  })

  it('asked by thirds, is told which parts may be told of each', () => {
    const asked = askedWords(ROOM, [], ALL)
    expect(asked).toContain('for these parts alone: Strength, Flavour, Burn;')
    expect(asked).toContain('"thirds": {"first": {')
    expect(asked).toContain('"final": {')
    expect(asked.split('\n').at(-1)).toContain('"thirds": {"first": {')
  })

  it('takes what it tells of a third only for the parts that change, and gives the rest to the whole smoke', () => {
    const answer = JSON.stringify({
      name: 'Robusto', parts: { Wrapper: ['Maduro'] }, story: 'A slow evening.', ask: 'And then?',
      thirds: {
        first: { Flavour: ['cedar', 'pepper: hot'], Wrapper: ['Oscuro'], Admin: ['x'], story: 'Sweet at the light.' },
        fourth: { Flavour: ['tar'] },
        second: { story: '' },
        final: { Strength: 'Full' },
      },
    })
    const heard = heardFrom(answer, ROOM, [], ALL)!
    expect(heard.parts.map(one => [one.thing.name, one.answers])).toEqual([['wrapper', ['Maduro', 'Oscuro']]])
    expect(heard.thirds?.map(one => [one.third, one.parts.map(part => [part.thing.name, part.answers]), one.story])).toEqual([
      ['first', [['flavour', ['cedar', 'pepper hot']]], 'Sweet at the light.'],
      ['final', [['strength', ['Full']]], ''],
    ])
    expect(heard.story).toBe('A slow evening.')
    // Not asked by thirds, it is not heard by thirds.
    expect(heardFrom(answer, ROOM)?.thirds).toBeUndefined()
    expect(heardFrom(answer, ROOM)?.parts.map(one => [one.thing.name, one.answers])).toEqual([['wrapper', ['Maduro']]])
    expect(heardFrom('{"name":"Robusto","parts":{}}', ROOM, [], ALL)?.thirds).toBeUndefined()
  })

  it('takes nothing told of a third for an ask: anything told is kept', () => {
    const asks = [{ name: 'app', label: 'Use the app instead' }]
    expect(heardFrom('{"do":"app"}', ROOM, asks, ALL)?.does).toBe('app')
    for (const told of [{ Flavour: ['cedar'] }, { story: 'Sweet at the light.' }]) {
      const heard = heardFrom(JSON.stringify({ do: 'app', thirds: { first: told } }), ROOM, asks, ALL)!
      expect(heard.does).toBeUndefined()
      expect(heard.thirds).toHaveLength(1)
    }
  })
})
