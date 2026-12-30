import { describe, expect, it, vi } from 'vitest'
import { commonOptions, foldWords, interviewHeard, interviewTold, optionSaid, sameWords, type InterviewOption } from './interview-options.js'

const OPTIONS: InterviewOption[] = [
  { name: 'change', label: 'Change' },
  { name: 'change-group', label: 'Change group', common: true },
  { name: 'add', label: 'Add someone', ways: ['new person'], common: true, means: 'a person to keep' },
  { name: 'show', label: 'Show everyone' },
]
const FIELDS = [{ name: 'name' }, { name: 'tags', many: true }, { name: 'met', most: 5 }]

describe('commonOptions', () => {
  it('opens with the first five that are common, in the app\u2019s own order', () => {
    const many = Array.from({ length: 9 }, (_, at): InterviewOption => ({ name: `${at}`, label: `${at}`, common: at !== 1 }))
    expect(commonOptions(many).map(one => one.name)).toEqual(['0', '2', '3', '4', '5'])
    expect(commonOptions(OPTIONS).map(one => one.name)).toEqual(['change-group', 'add'])
  })
})

describe('foldWords', () => {
  it('drops accents, capitals and punctuation, and keeps an address whole', () => {
    expect(foldWords('  Padr\u00f3n \u2014 No. 4! ')).toBe('padron no 4')
    expect(foldWords('Yes. Done... ')).toBe('yes done')
    expect(foldWords('S\u00f8ren, \u0141ukasz & Stra\u00dfe')).toBe('soren lukasz strasse')
    expect(foldWords('Ada@Example.com, +1 555')).toBe('ada@example.com +1 555')
  })
  it('never takes one word for another that differs only by a vowel sign', () => {
    expect(foldWords('\u092e\u094c\u0915\u093e')).not.toBe(foldWords('\u092e\u094b\u0915\u093e'))
  })
  it('reads Arabic as it is typed, without its marks', () => {
    expect(foldWords('\u0645\u062f\u0648\u0651\u0646\u0629')).toBe(foldWords('\u0645\u062f\u0648\u0646\u0629'))
  })
  it('reads Turkish the same in capitals', () => {
    expect(foldWords('KAYITLARIMI OKU')).toBe(foldWords('Kay\u0131tlar\u0131m\u0131 oku'))
    expect(foldWords('GER\u0130 D\u00d6N')).toBe(foldWords('Geri d\u00f6n'))
  })
})

describe('sameWords', () => {
  it('compares words, and what has none as it stands', () => {
    expect(sameWords(' MAKERS. ', 'Makers')).toBe(true)
    expect(sameWords('Makers', 'Maker')).toBe(false)
    expect(sameWords('\u{1f680}', '\u{1f680} ')).toBe(true)
    expect(sameWords('\u{1f680}', '\u{1f389}')).toBe(false)
    expect(sameWords('?', '\u{1f389}')).toBe(false)
  })
})

describe('optionSaid', () => {
  it('takes the longest name there is, and hands over the rest as it was typed', () => {
    expect(optionSaid('change group: Paris Friends', OPTIONS)).toEqual({ option: OPTIONS[1], rest: 'Paris Friends' })
    expect(optionSaid('change Paris', OPTIONS)).toEqual({ option: OPTIONS[0], rest: 'Paris' })
  })
  it('has no rest where the whole of it was the name, however it was typed', () => {
    expect(optionSaid('  CHANGE   group! ', OPTIONS)).toEqual({ option: OPTIONS[1], rest: '' })
    expect(optionSaid('New person', OPTIONS)?.option.name).toBe('add')
  })
  it('names nothing where the words only hold one, or begin a longer word', () => {
    expect(optionSaid('please change group', OPTIONS)).toBeNull()
    expect(optionSaid('changed my mind', OPTIONS)).toBeNull()
    expect(optionSaid(' ... ', OPTIONS)).toBeNull()
    expect(optionSaid('', OPTIONS)).toBeNull()
  })
  it('passes over marks that stand between the name and the rest', () => {
    expect(optionSaid('change \u2014 Paris', OPTIONS)).toEqual({ option: OPTIONS[0], rest: 'Paris' })
  })
  it('reads no more of a long story than a name could take', () => {
    const folded = vi.spyOn(String.prototype, 'normalize')
    expect(optionSaid(`change ${'a long evening '.repeat(2000)}`, OPTIONS)?.option).toBe(OPTIONS[0])
    expect(folded.mock.calls.length).toBeLessThan(30)
    folded.mockRestore()
  })
})

describe('interviewTold', () => {
  it('names every option and field, and asks for no question', () => {
    const told = interviewTold({ about: 'You help.', options: OPTIONS, fields: FIELDS })
    expect(told).toContain('- add: a person to keep')
    expect(told).toContain('- show: Show everyone')
    expect(told).toContain('- tags (a list)')
    expect(told, 'what is asked next is the app\u2019s, with its answers under it').not.toContain('"ask"')
  })
})

describe('interviewHeard', () => {
  const heard = (doc: unknown) => interviewHeard(typeof doc === 'string' ? doc : JSON.stringify(doc), { options: OPTIONS, fields: FIELDS })

  it('takes an option there is, and words for fields there are', () => {
    expect(heard('Sure:\n{"option":"add","said":{"name":" Ada\\nLovelace ","tags":["maths","","poetry"],"met":"Parisian"},"ask":"Where?"}')).toEqual({
      option: 'add', said: { name: ['Ada Lovelace'], tags: ['maths', 'poetry'], met: ['Paris'] },
    })
  })
  it('keeps one answer where one is asked for', () => {
    expect(heard({ said: { name: ['Ada', 'Ben'] } })?.said).toEqual({ name: ['Ada'] })
  })
  it('refuses an option and a field nobody has', () => {
    expect(heard({ option: 'delete everything', said: { password: 'x' } })).toEqual({ option: '', said: {} })
  })
  it('refuses the names every object has', () => {
    const one = heard('{"option":"constructor","said":{"__proto__":{"name":"x"},"constructor":"y","toString":"z"}}')!
    expect(one.option).toBe('')
    expect(Object.keys(one.said)).toEqual([])
    expect(Object.getPrototypeOf(one.said)).toBe(Object.prototype)
    // An app may ask for something called that: only what was said is taken.
    expect(interviewHeard('{"said":{}}', { fields: [{ name: 'constructor' }] })?.said).toEqual({})
  })
  it('takes words only, never a number, a list of things or a thing', () => {
    expect(heard({ option: 7, said: { name: 7, tags: [{ a: 1 }, null, 'ok'], met: { a: 1 } } })).toEqual({ option: '', said: { tags: ['ok'] } })
    expect(heard({ said: ['name'] })?.said).toEqual({})
  })
  it('is null for anything that is not the answer asked for', () => {
    for (const junk of ['', 'I cannot', '{broken}', '}{', '[1]']) expect(heard(junk), junk).toBeNull()
  })
})
