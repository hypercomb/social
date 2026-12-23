// revolucionstyle.com/journal/choices/shared-choices.spec.ts
//
// THE READER (W1-11): what the hosts say for a word, joined with its starter
// list by the fold, as the choices panel takes it.

import { describe, expect, it } from 'vitest'
import type { FeedDeps } from '../../../sharing/need-feeds.js'
import { needListKey, needListPoolAddress } from '../../../sharing/need-lists.js'
import { picturesKey, picturesPoolAddress } from '../../../sharing/picture-pools.js'
import type { PoolListing } from '../../../sharing/pool-listing.js'
import { starterListOf, type StarterList } from './choice-list.js'
import {
  COMMUNITY_CHOICES_MAX, joinChoices, readSharedChoices, readStarterList, toDecorChoices,
  type SharedChoices,
} from './shared-choices.js'

const sig = (n: number): string => n.toString(16).padStart(64, '0')

const ALICE = sig(0xa1)
const BOB = sig(0xb0)
const CAROL = sig(0xc0)
const DAVE = sig(0xd0)
const ERIN = sig(0xe0)

const STRENGTH: StarterList = starterListOf({
  kind: 'choice-list', word: 'strength', values: [
    { id: 'mild' },
    { id: 'mild-medium', was: ['Mild to medium'] },
    { id: 'medium' },
    { id: 'full' },
  ],
})!

type Pools = { list?: PoolListing; tile?: PoolListing }

/**
 * Three hosts asked for `word`:
 *   one.test   — Alice and Bob offered lists; Dave filed a record for another
 *                name under this word's key; Erin published a tile of the name
 *                (its children reach the feed as `via: 'tile'`);
 *   two.test   — Carol offered a list;
 *   three.test — never answers.
 */
const world = async (word: string, asked: string[] = []): Promise<FeedDeps> => {
  const listKey = (await needListKey(word))!
  const listAddress = (await needListPoolAddress(word))!
  const tileKey = (await picturesKey(word))!
  const tileAddress = (await picturesPoolAddress(word))!
  const docs: Record<string, Record<string, unknown>> = {
    [sig(1)]: { kind: 'need-list', name: word, values: ['Mild to medium', 'Peppery finish', 'Smooth'], at: 1 },
    [sig(2)]: { kind: 'need-list', name: word, values: ['mild-medium', 'smooth', 'Smooth ', 'Ring\u0007bell'], at: 1 },
    [sig(3)]: { kind: 'need-list', name: word, values: ['smooth', 'Earthy'], at: 1 },
    [sig(4)]: { kind: 'need-list', name: 'humidor', values: ['Stolen'], at: 1 },
    [sig(5)]: { name: word, children: [sig(51)] },
    [sig(51)]: { name: 'Whatever Erin keeps' },
  }
  const indexes: Record<string, Record<string, unknown>> = {
    [`one.test|${ALICE}`]: { [listKey]: sig(1) },
    [`one.test|${BOB}`]: { [listKey]: sig(2) },
    [`one.test|${DAVE}`]: { [listKey]: sig(4) },
    [`one.test|${ERIN}`]: { [tileKey]: sig(5) },
    [`two.test|${CAROL}`]: { [listKey]: sig(3) },
  }
  const hosts: Record<string, Pools> = {
    'one.test': { list: { state: 'listed', text: [ALICE, BOB, DAVE].join('\n') }, tile: { state: 'listed', text: ERIN } },
    'two.test': { list: { state: 'listed', text: CAROL }, tile: { state: 'absent' } },
    'three.test': { list: { state: 'silent' }, tile: { state: 'silent' } },
  }
  return {
    hosts: () => Object.keys(hosts),
    listing: async (host, address) => {
      asked.push(host)
      const pools = hosts[host] ?? {}
      if (address === listAddress) return pools.list ?? { state: 'absent' }
      if (address === tileAddress) return pools.tile ?? { state: 'absent' }
      return { state: 'absent' }
    },
    roots: async (host, pubkey) => indexes[`${host}|${pubkey}`] ?? null,
    readJson: async s => docs[s] ?? null,
    now: () => 0,
  }
}

const shown = (choices: SharedChoices) => choices.values.map(value => ({
  key: value.key,
  ...(value.id !== undefined ? { id: value.id } : {}),
  ...(value.text !== undefined ? { text: value.text } : {}),
  by: value.by.length,
}))

describe('shared choices: the reader', () => {
  it('joins every host\'s offered answers with the starter list by the fold', async () => {
    const choices = await readSharedChoices({ word: 'strength', starter: STRENGTH }, await world('strength'))
    expect(choices.list).toBe('strength')
    expect(shown(choices)).toEqual([
      // the starter first, in its own order; old English text reads as its id
      { key: 'mild', id: 'mild', by: 0 },
      { key: 'mild-medium', id: 'mild-medium', by: 2 },
      { key: 'medium', id: 'medium', by: 0 },
      { key: 'full', id: 'full', by: 0 },
      // then what people offered, most-said first, the spelling most typed
      { key: 'smooth', text: 'smooth', by: 3 },
      { key: 'earthy', text: 'Earthy', by: 1 },
      { key: 'peppery-finish', text: 'Peppery finish', by: 1 },
    ])
    const smooth = choices.values.find(value => value.key === 'smooth')!
    expect(smooth.by).toEqual([ALICE, BOB, CAROL].sort())
  })

  it('believes a record only for the word its key names, and keeps control characters out', async () => {
    const choices = await readSharedChoices({ word: 'strength', starter: STRENGTH }, await world('strength'))
    const keys = choices.values.map(value => value.key)
    expect(keys).not.toContain('stolen')
    expect(keys.some(key => key.includes('bell'))).toBe(false)
  })

  it('leaves the children of a published tile that shares the word out, unless asked', async () => {
    const plain = await readSharedChoices({ word: 'strength', starter: STRENGTH }, await world('strength'))
    expect(plain.values.map(value => value.key)).not.toContain('whatever-erin-keeps')
    const wide = await readSharedChoices({ word: 'strength', starter: STRENGTH, tiles: true }, await world('strength'))
    expect(wide.values.find(value => value.key === 'whatever-erin-keeps')?.by).toEqual([ERIN])
  })

  it('says how the hosts answered', async () => {
    const choices = await readSharedChoices({ word: 'strength', starter: STRENGTH }, await world('strength'))
    expect(choices.hosts).toEqual({ answered: 2, empty: 0, silent: 1 })
  })

  it('"Petit Corona" and "petit-corona" are one answer, with no starter list at all', async () => {
    const deps = await world('vitola')
    const read = deps.readJson
    deps.readJson = async s => s === sig(1)
      ? { kind: 'need-list', name: 'vitola', values: ['Petit Corona'], at: 1 }
      : s === sig(3) ? { kind: 'need-list', name: 'vitola', values: ['petit-corona'], at: 1 } : read(s)
    const choices = await readSharedChoices({ word: 'vitola' }, deps)
    const petit = choices.values.find(value => value.key === 'petit-corona')!
    expect(petit.by).toEqual([ALICE, CAROL].sort())
    expect(choices.values.filter(value => value.key === 'petit-corona')).toHaveLength(1)
  })

  it('counts the participant\'s own answers under their own key', async () => {
    const choices = await readSharedChoices(
      { word: 'strength', starter: STRENGTH, own: { by: DAVE, texts: ['Medium', 'Earthy'] } },
      await world('strength'),
    )
    expect(choices.values.find(value => value.key === 'medium')?.by).toEqual([DAVE])
    expect(choices.values.find(value => value.key === 'earthy')?.by).toEqual([CAROL, DAVE].sort())
  })

  it('hears the join grow as each host answers', async () => {
    const heard: SharedChoices[] = []
    const final = await readSharedChoices({ word: 'strength', starter: STRENGTH, onChange: c => heard.push(c) }, await world('strength'))
    expect(heard).toHaveLength(3)
    expect(heard.at(-1)!.values).toEqual(final.values)
  })

  it('a word that names no list asks no host', async () => {
    const asked: string[] = []
    for (const word of ['', '   ', 'bees']) {
      const choices = await readSharedChoices({ word }, await world('strength', asked))
      expect(choices.list).toBe('')
      expect(choices.values).toEqual([])
    }
    expect(asked).toEqual([])
  })

  it('ignores a starter list written for another word', async () => {
    const choices = await readSharedChoices({ word: 'vitola', starter: STRENGTH }, await world('vitola'))
    expect(choices.values.some(value => value.id !== undefined)).toBe(false)
  })

  it('keeps every starter value and at most COMMUNITY_CHOICES_MAX community ones, the most-said', () => {
    const said = Array.from({ length: COMMUNITY_CHOICES_MAX + 50 }, (_, i) => ({ text: `answer ${i}`, by: ALICE }))
    said.push({ text: 'Answer 249', by: BOB })
    const choices = joinChoices('strength', STRENGTH, said)
    expect(choices.values).toHaveLength(STRENGTH.values.length + COMMUNITY_CHOICES_MAX)
    expect(choices.values[STRENGTH.values.length]!.key).toBe('answer-249')
  })
})

describe('shared choices: as the panel takes them', () => {
  const FLAVOUR: StarterList = starterListOf({
    kind: 'choice-list', word: 'flavour', values: [
      { id: 'black-pepper', group: 'spice' },
      { id: 'cedar', group: 'wood' },
    ],
  })!
  const catalog: Record<string, string> = {
    'journal.choice.flavour.black-pepper': 'Pimienta negra',
    'journal.choice-group.flavour.spice': 'Especias',
    'journal.choices.others': 'Ofrecidas por otros',
  }
  const say = (key: string): string => catalog[key] ?? key

  it('labels a starter value through the catalogs, spells an id no catalog carries, and heads the rest', () => {
    const choices = joinChoices('flavour', FLAVOUR, [{ text: 'Leather', by: ALICE }])
    expect(toDecorChoices(choices, say)).toEqual([
      { label: 'Pimienta negra', id: 'black-pepper', group: 'Especias' },
      { label: 'cedar', id: 'cedar', group: 'wood' },
      { label: 'Leather', group: 'Ofrecidas por otros' },
    ])
  })

  it('puts no heading over answers when there is no starter list', () => {
    const choices = joinChoices('pairing', null, [{ text: 'Rum', by: ALICE }])
    expect(toDecorChoices(choices, say)).toEqual([{ label: 'Rum' }])
  })
})

describe('shared choices: the starter resource', () => {
  const resource = { kind: 'choice-list', word: 'strength', values: [{ id: 'mild' }] }

  it('reads a starter list by signature, for its own word only', async () => {
    const readJson = async (s: string) => (s === sig(9) ? resource : null)
    expect((await readStarterList(sig(9), 'strength', readJson))?.values).toEqual([{ id: 'mild' }])
    expect(await readStarterList(sig(9), 'vitola', readJson)).toBeNull()
    expect(await readStarterList(sig(8), 'strength', readJson)).toBeNull()
    expect(await readStarterList(sig(9), 'strength', async () => { throw new Error('gone') })).toBeNull()
  })
})
