import { beforeAll, describe, expect, it } from 'vitest'
import { pageLines } from '../revolucionstyle.com/decor/scene/pages/pages-model.js'
import { makeCelebrationPage, pageFits, type CelebrationPage } from './celebration-document.js'
import {
  SIGNING_FIELD, entryChoose, entryKinds, entryOpening, entryRead, entryThings, entryTitle, entryType, entryWords,
  type EntryType,
} from './celebration-entry.js'
import { builtInTemplates } from './celebration-kinds.js'

let types: EntryType[]
beforeAll(async () => {
  const [memory, condolence] = await builtInTemplates()
  types = [
    { template: memory!.template, ways: { memory: ['Memory'] } },
    { template: condolence!.template, ways: { message: ['Message'] } },
  ]
})

const names = (words: string): string[] => entryThings(words, types, ['From']).map(thing => thing.name)

describe('a page as its words', () => {
  it('reads the first line as who it is from, the part line and what is told plainly as what it tells', () => {
    const read = entryRead('Tom\nMemory: She taught me to row.\n\nWe laughed all summer.', types)!
    expect(read.type.template.meaning).toBe('life:memory')
    expect(read.values).toEqual({ signature: 'Tom', memory: 'She taught me to row.\n\nWe laughed all summer.' })
    expect(read.lacks).toEqual([])
    expect(read.title).toBe('Tom')
  })

  it('takes words that name no type as the first type', () => {
    const read = entryRead('Tom\nShe taught me to row.', types)!
    expect(read.type.template.meaning).toBe('life:memory')
    expect(read.values).toEqual({ signature: 'Tom', memory: 'She taught me to row.' })
  })

  it('is the type its part line says', () => {
    const read = entryRead('The Okafors\nMessage: We are thinking of you all.', types)!
    expect(read.type.template.meaning).toBe('life:condolence')
    expect(read.values).toEqual({ signature: 'The Okafors', message: 'We are thinking of you all.' })
    expect(entryType('Tom', types)).toBeNull()
  })

  it('says what a page still lacks, in the order it is asked', () => {
    expect(entryRead('Tom', types)!.lacks).toEqual(['memory'])
    expect(entryRead('\nMemory: She taught me to row.', types)!.lacks).toEqual([SIGNING_FIELD])
    expect(entryRead('', types)!.lacks).toEqual(['memory', SIGNING_FIELD])
    expect(entryRead('Tom', [])).toBeNull()
  })

  it('reads a page back from its own words as the same page, so the same signature', async () => {
    const page: CelebrationPage = { of: 'a'.repeat(32), meaning: 'life:memory', values: { memory: 'She taught me to row.\n\nWe laughed, all summer: every day.', signature: 'Tom' }, when: 1_800_000_000, salt: 'b'.repeat(16) }
    const words = entryWords(page, types)
    expect(words).toBe('Tom\nMemory: She taught me to row.\n\nWe laughed, all summer: every day.')
    const read = entryRead(words, types)!
    expect(read.values).toEqual(page.values)
    expect(pageFits({ meaning: read.type.template.meaning, values: read.values }, read.type.template)).toBe(true)
    const [one, other] = await Promise.all([makeCelebrationPage(page), makeCelebrationPage({ ...page, values: read.values })])
    expect(one.ok && other.ok && one.sig === other.sig).toBe(true)
    expect(entryTitle(page, types)).toBe('Tom')
  })

  it('gives a page of a type it has no template for as what it holds', () => {
    expect(entryWords({ meaning: 'life:recipe', values: { dish: 'Plum cake', from: 'Ada' } }, types)).toBe('Plum cake\nAda')
  })

  it('reads a part by its word in the reader\'s language, in English, and by its field\'s own name', () => {
    const french: EntryType[] = [{ template: types[0]!.template, ways: { memory: ['Souvenir', 'Memory'] } }]
    for (const way of ['Souvenir', 'Memory', 'memory', 'SOUVENIR']) {
      expect(entryRead(`Tom\n${way}: Elle m'a appris.`, french)!.values).toEqual({ signature: 'Tom', memory: "Elle m'a appris." })
    }
    expect(entryWords({ meaning: 'life:memory', values: { memory: 'x', signature: 'Tom' } }, french)).toBe('Tom\nSouvenir: x')
  })
})

describe('the types as the chat offers them', () => {
  it('says each as its template does, in the reader\u2019s words where there are some', () => {
    const kinds = entryKinds([{ ...types[0]!, adds: 'Said here' }, ...types.slice(1)])
    expect(kinds.map(kind => kind.add)).toEqual(['Said here', ...types.slice(1).map(type => type.template.description)])
    expect(kinds[0]!.ways).toContain(types[0]!.template.description)
    for (const kind of kinds) expect(kind.things.every(name => name.startsWith(`${kind.name}/`) && !name.endsWith(SIGNING_FIELD))).toBe(true)
  })
})

describe('the things a page offers', () => {
  it('offers every type until the words say which they are, then only that type\'s parts', () => {
    expect(names('')).toEqual(['life:memory/memory', 'life:condolence/message', SIGNING_FIELD])
    expect(names('Tom')).toEqual(['life:memory/memory', 'life:condolence/message', SIGNING_FIELD])
    expect(names('Tom\nMessage: Thinking of you.')).toEqual(['life:condolence/message', SIGNING_FIELD])
  })

  it('reads a line as the pages do', () => {
    const words = 'Tom\nMemory: She taught me to row.\nWe laughed all summer.'
    const things = entryThings(words, types, ['From'])
    expect(pageLines(words, things).map(line => line.kind)).toEqual(['name', 'part', 'prose'])
    expect(pageLines('\nMemory: x', things).map(line => line.kind)).toEqual(['part'])
  })

  it('writes who it is from on the first line and a part on its own line', () => {
    const things = entryThings('', types, ['From'])
    const from = things.find(thing => thing.names)!, memory = things.find(thing => thing.field === 'memory')!
    const told = entryChoose('', memory, 'She taught me to row', true, things)
    expect(told).toBe('\nMemory: She taught me to row')
    const signed = entryChoose(told, from, 'Tom', true, things)
    expect(signed).toBe('Tom\nMemory: She taught me to row')
    expect(entryChoose(signed, memory, 'and to swim', true, things)).toBe('Tom\nMemory: She taught me to row, and to swim')
    expect(entryChoose(signed, from, 'Tom Marsh', true, things)).toBe('Tom Marsh\nMemory: She taught me to row')
    expect(entryChoose(signed, memory, 'She taught me to row', false, things)).toBe('Tom\nMemory: ')
    expect(entryChoose(signed, from, 'Tom', false, things)).toBe('\nMemory: She taught me to row')
  })

  it('begins a part\'s line for a hand to carry on from, and leaves one that is there', () => {
    const things = entryThings('', types, ['From'])
    const memory = things.find(thing => thing.field === 'memory')!
    expect(entryOpening('', memory, things)).toBe('\nMemory: ')
    expect(entryOpening('Tom', memory, things)).toBe('Tom\nMemory: ')
    expect(entryOpening('Tom\nMemory: x', memory, things)).toBe('Tom\nMemory: x')
  })
})
