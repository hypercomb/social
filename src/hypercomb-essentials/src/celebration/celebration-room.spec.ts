// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WaitingSender } from '../pools/waiting-send.js'
import { CELEBRATION_SLOT, makeCelebrationPage, type CelebrationDocument, type CelebrationPage } from './celebration-document.js'
import { SIGNING_FIELD, type EntryThing, type EntryType } from './celebration-entry.js'
import { fakeHive, type FakeHive } from './celebration-fake-hive.js'
import { celebrationKind } from './celebration-kinds.js'
import type { SharedPage } from './celebration-pool.js'
import { PICTURE_THING, celebrationRoom, type CelebrationRoom, type CelebrationRoomOptions } from './celebration-room.js'

const ID = 'a'.repeat(32)
const ROUTE = ['family', 'ada']
const MEMORY = 'Tom\nMemory: She taught me to row.'

let hive: FakeHive
let doc: CelebrationDocument
let types: EntryType[]

beforeEach(async () => {
  hive = fakeHive()
  hive.layers.set('family', { name: 'family', children: ['family/ada'] })
  hive.layers.set('family/ada', { name: 'Ada Marsh' })
  const kind = await celebrationKind()
  doc = { id: ID, title: 'Ada Marsh', words: 'A gardener.', templates: kind.templates.map(one => one.sig) }
  types = [
    { template: kind.templates[0]!.template, ways: { memory: ['Memory'] } },
    { template: kind.templates[1]!.template, ways: { message: ['Message'] } },
  ]
})

const room = (over: Partial<CelebrationRoomOptions> = {}): CelebrationRoom => celebrationRoom({
  host: document.createElement('div'), route: ROUTE, celebration: doc, types, reads: false, writes: true, hive,
  called: (thing: EntryThing | typeof PICTURE_THING) => thing === PICTURE_THING ? 'Photograph' : thing.field === SIGNING_FIELD ? 'From' : thing.field === 'memory' ? 'Memory' : 'Message',
  shared: async () => [], ownHost: async () => '', fetched: async () => null, edit: () => undefined, pick: async () => null,
  ...over,
})

const tiles = (): string[] => [...hive.layers.keys()].filter(key => key.startsWith('family/ada/'))
const slotOf = (key: string): string => (hive.layers.get(key)![CELEBRATION_SLOT] as string[]).at(-1)!

describe('a keeper\'s page', () => {
  it('is a draft until its words are a page, then a tile, then the same tile changed', async () => {
    const at = room()
    at.write('Tom')
    await at.settled()
    expect(tiles()).toEqual([])
    expect(at.lacks!()).toEqual(['life:memory/memory'])

    const made = vi.fn()
    at.entries.made!(made)
    at.write(MEMORY)
    await at.settled()
    expect(tiles()).toHaveLength(1)
    expect(made).toHaveBeenCalledTimes(1)
    expect(at.lacks!()).toEqual([])
    const first = slotOf(tiles()[0]!)

    at.write(`${MEMORY}\n\nWe laughed all summer.`)
    await at.settled()
    expect(tiles()).toHaveLength(1)
    expect(slotOf(tiles()[0]!)).not.toBe(first)
    expect(made).toHaveBeenCalledTimes(1)

    const list = await at.entries.list()
    expect(list).toMatchObject([{ title: 'Tom', open: true, posted: false }])
    expect((await at.entries.read(list[0]!.entry))?.words).toBe(`${MEMORY}\n\nWe laughed all summer.`)
  })

  it('keeps what was kept when the words stop being a page', async () => {
    const at = room()
    at.write(MEMORY)
    await at.settled()
    const kept = slotOf(tiles()[0]!)
    at.write('Memory: She taught me to row.')
    await at.settled()
    expect(slotOf(tiles()[0]!)).toBe(kept)
    expect(at.lacks!()).toEqual([SIGNING_FIELD])
  })

  it('begins a new page beside the one before, and opens one again as its words', async () => {
    const at = room()
    at.write(MEMORY)
    await at.settled()
    await at.entries.open(null)
    expect(at.words()).toBe('')
    at.write('The Okafors\nMessage: We are thinking of you all.')
    await at.settled()
    expect(tiles()).toHaveLength(2)
    const list = await at.entries.list()
    expect(list.filter(one => one.open).map(one => one.title)).toEqual(['The Okafors'])
    await at.entries.open(list.find(one => one.title === 'Tom')!.entry)
    expect(at.words()).toBe(MEMORY)
    // Opened and written as it was: nothing is kept again.
    hive.frozen = true
    at.write(`${MEMORY} `)
    at.write(MEMORY)
    await at.settled()
    expect(tiles()).toHaveLength(2)
  })

  it('offers the celebration\'s types of page as its things, and a picture', () => {
    const at = room()
    expect(at.things().map(thing => [thing.name, thing.called, thing.tells])).toEqual([
      ['life:memory/memory', 'Memory', true], ['life:condolence/message', 'Message', true], [SIGNING_FIELD, 'From', true], [PICTURE_THING, 'Photograph', false],
    ])
    at.choose('life:memory/memory', { label: 'She taught me to row.' }, true)
    at.choose(SIGNING_FIELD, { label: 'Tom' }, true)
    expect(at.words()).toBe(MEMORY)
    expect(at.things().map(thing => thing.name)).toEqual(['life:memory/memory', SIGNING_FIELD, PICTURE_THING])
    expect(at.aids().map(aid => [aid.part, aid.names ?? false])).toEqual([['Memory', false], ['From', true]])
  })

  it('opens a part by putting the pen to its line', () => {
    const edit = vi.fn()
    const at = room({ edit })
    at.write('Tom')
    at.open('life:memory/memory')
    expect(edit).toHaveBeenCalledWith('Tom\nMemory: ', 'Tom\nMemory: '.length)
  })

  it('puts the pen where a name goes, never at the end of the memory', () => {
    const edit = vi.fn()
    const at = room({ edit })
    at.write('Memory: Her plum cake.')
    at.open(SIGNING_FIELD)
    expect(edit).toHaveBeenLastCalledWith('\nMemory: Her plum cake.', 0)
    at.write('Tom\nMemory: Her plum cake.\nAnd her laugh.')
    at.open(SIGNING_FIELD)
    expect(edit).toHaveBeenLastCalledWith('Tom\nMemory: Her plum cake.\nAnd her laugh.', 3)
    at.open('life:memory/memory')
    expect(edit).toHaveBeenLastCalledWith('Tom\nMemory: Her plum cake.\nAnd her laugh.', 'Tom\nMemory: Her plum cake.\nAnd her laugh.'.length)
  })

  it('opens on the page its own tile asked for', async () => {
    const first = room()
    first.write(MEMORY)
    await first.settled()
    const entry = (await first.entries.list())[0]!.entry
    const at = room({ reveal: entry })
    expect(at.fixed?.()).toBe(true)
    await at.ready
    expect(at.words()).toBe(MEMORY)
    await new Promise(done => setTimeout(done, 5))
    expect(at.fixed?.()).toBe(false)
  })
})

describe('everyone\'s pages', () => {
  it('are what the hosts followed offer, each read as its words, this keeper\'s own marked', async () => {
    const page: CelebrationPage = { of: ID, meaning: 'life:memory', values: { memory: 'Her plum cake.', signature: 'Ines' }, when: 1_800_000_000, salt: 'c'.repeat(16) }
    const made = await makeCelebrationPage(page)
    if (!made.ok) throw new Error('refused')
    const shared: SharedPage[] = [{ sig: made.sig, bytes: made.bytes, page: made.page, hosts: ['tom.example', 'ines.example'] }]
    const at = room({ shared: async () => shared, ownHost: async () => 'tom.example' })
    const { entries, missing } = await at.others.read()
    expect(missing).toBe(false)
    expect(entries).toMatchObject([{ sig: made.sig, title: 'Ines', when: 1_800_000_000, by: 'tom.example, ines.example', mine: true }])
    expect((await entries[0]!.read())?.words).toBe('Ines\nMemory: Her plum cake.')
    expect(at.others.near).toBe(false)
  })
})

describe('a visitor\'s page', () => {
  const sender = (): WaitingSender & { sent: string[] } => {
    const sent: string[] = []
    return {
      sent,
      takes: async () => 'https://ada.example',
      asks: async () => null,
      link: () => '',
      standing: async (was, sig) => !was ? null : sent.at(-1) === sig ? 'waiting' : 'changed',
      send: async make => {
        const made = await make()
        if (!made) return { outcome: 'unreached' }
        sent.push(made.sig)
        return { outcome: 'sent', sent: { at: 1 } as never }
      },
      takeBack: async () => 'back',
      forget: () => undefined,
    }
  }

  it('has what they type read only where something reads it, and says when that is the host', async () => {
    expect(room({ reads: true, sender: sender() }).hear).toBeUndefined()
    const read = vi.fn(async () => null)
    const at = room({ reads: true, sender: sender(), locale: 'fr', reader: Promise.resolve({ by: () => '', read, byLink: true }) })
    at.write(MEMORY)
    await at.hear!('She sang.', [], '', 'What do you remember?')
    expect(read).toHaveBeenCalledExactlyOnceWith('She sang.', MEMORY, expect.any(Array), [], 'What do you remember?', 'fr')
    expect(await at.reads!()).toBe('')
    expect(await at.hearsByLink!()).toBe(true)
    expect(await room({ reads: true, reader: Promise.resolve(null) }).hear!('She sang.', [], '', '')).toBeNull()
  })

  it('is kept on their device, is words alone, and is sent to the door\'s keeper', async () => {
    const door = sender()
    const at = room({ reads: true, sender: door, celebration: { ...doc, id: 'd'.repeat(32) } })
    expect(at.things().map(thing => thing.name)).not.toContain(PICTURE_THING)
    expect(at.others.near).toBe(true)
    expect(await at.sends!.at()).toBeNull()

    at.write(MEMORY)
    await at.settled()
    expect(tiles()).toEqual([])
    expect(await at.sends!.at()).toEqual({ host: 'ada.example', standing: null })
    expect(await at.sends!.send()).toBe('sent')
    expect(await at.sends!.at()).toEqual({ host: 'ada.example', standing: 'waiting' })
    expect(await at.entries.list()).toMatchObject([{ title: 'Tom', open: true, sent: 'waiting' }])

    at.write(`${MEMORY}\nAnd to swim.`)
    await at.settled()
    expect(await at.entries.list()).toMatchObject([{ title: 'Tom', sent: 'changed' }])

    const gone = await at.entries.remove((await at.entries.list())[0]!.entry)
    expect(gone).toBeTruthy()
    expect(await at.entries.list()).toEqual([])
    expect(at.words()).toBe('')
    expect(await at.entries.restore(gone!)).toBe(true)
    expect(await at.entries.list()).toMatchObject([{ title: 'Tom', open: false }])
  })
})

describe('finishing a page', () => {
  it('a keeper shares the page just written, by itself', async () => {
    const share = vi.fn(async (_routes: readonly (readonly string[])[]) => ({ ok: true as const, host: 'tom.example' }))
    const at = room({ share, cannot: () => '', ownHost: async () => 'tom.example' })
    expect(await at.sends!.at(), 'nothing is written').toBeNull()
    at.write('Tom')
    expect(await at.sends!.at(), 'it is not a page yet').toBeNull()
    expect(at.lacks!()).toEqual(['life:memory/memory'])
    at.write(MEMORY)
    expect(at.lacks!()).toEqual([])
    expect(await at.sends!.at()).toEqual({ host: 'tom.example', standing: null })
    expect(await at.sends!.send()).toBe('sent')
    expect(share.mock.calls[0]![0].map(route => route.join('/'))).toEqual(tiles())
  })

  it('where nothing can be shared from here, says so and shares nothing', async () => {
    const share = vi.fn(async () => ({ ok: true as const, host: '' }))
    const at = room({ share, cannot: () => 'Name your home domain first.' })
    at.write(MEMORY)
    expect(await at.sends!.send()).toBe('closed')
    expect(share).not.toHaveBeenCalled()
  })

  it('a visitor who takes a needed part off again is not offered the page as it was before', async () => {
    const at = room({ reads: true, sender: { takes: async () => 'https://ada.example', standing: async () => null } as never })
    at.write(MEMORY)
    expect(await at.sends!.at()).toEqual({ host: 'ada.example', standing: null })
    at.write('Memory: She taught me to row.')
    expect(await at.sends!.at()).toBeNull()
    expect(at.lacks!()).toEqual([SIGNING_FIELD])
  })
})
