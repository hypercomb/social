// A tile's note as a member of a pool: any lit tile may carry members of any
// family; each is offered once, under the signature of its canonical text;
// a tile that could not be read is never read as a tile that holds nothing.

import { SignatureService } from '@hypercomb/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { litNoteMembers, noteMemberContribution, noteMembersOf, type NoteMemberFamily } from './note-members.js'

/** A family whose members are notes that start `fruit:` and name one word; the canonical text is lowercased. */
const FRUIT: NoteMemberFamily = {
  meaning: 'test:fruit',
  draft: note => {
    const found = /^fruit:\s*([A-Za-z]+)\s*$/.exec(note)
    return found ? `fruit:${found[1]!.toLowerCase()}\n` : null
  },
}
const LABEL = { key: 'test.fruit.count', one: '{count} fruit', other: '{count} fruits' }
const sigOf = (text: string): Promise<string> => SignatureService.sign(new TextEncoder().encode(text).buffer as ArrayBuffer)

const NOTES: Record<string, readonly string[] | null> = {
  'orchard': ['fruit: Apple', 'water the trees on Tuesday'],
  'orchard/far-row': ['fruit:pear', 'fruit:  APPLE'],
  'shed': [],
  'cellar': null,
}
const notes = async (route: readonly string[]): Promise<readonly string[] | null> => (route.join('/') in NOTES ? NOTES[route.join('/')]! : [])

describe('notes as pool members', () => {
  it('takes every member the tiles carry, once each, from any tile', async () => {
    const members = await noteMembersOf([['orchard'], ['orchard', 'far-row'], ['shed']], FRUIT, { notes })
    expect(members.map(member => member.text)).toEqual(['fruit:apple\n', 'fruit:pear\n'])
    expect(members[0]!.sig).toBe(await sigOf('fruit:apple\n'))
    expect(members[0]!.route).toEqual(['orchard'])
  })

  it('never answers when a tile could not be read', async () => {
    await expect(noteMembersOf([['orchard'], ['cellar']], FRUIT, { notes })).rejects.toThrow('could not be read')
  })

  it('offers the members on Publish, and keeps each one only when it is about to be sent', async () => {
    const kept: string[] = []
    const contribution = noteMemberContribution(FRUIT, LABEL, {
      notes,
      keep: async bytes => { const text = new TextDecoder().decode(bytes); kept.push(text); return sigOf(text) },
    })
    expect(contribution.meaning).toBe('test:fruit')
    const members = await contribution.membersOf([['orchard'], ['orchard', 'far-row']])
    expect(members).toEqual([await sigOf('fruit:apple\n'), await sigOf('fruit:pear\n')])
    expect(kept).toEqual([])
    expect(await contribution.closureOf!(members)).toEqual([])
    expect(kept).toEqual(['fruit:apple\n', 'fruit:pear\n'])
    await expect(contribution.membersOf([['cellar']])).rejects.toThrow()
  })

  it('hands a feature its own lit members at once, and never throws', async () => {
    const routes = async (): Promise<string[][]> => [['orchard'], ['cellar'], ['orchard', 'far-row']]
    expect(await litNoteMembers(FRUIT, { notes, routes })).toEqual(['fruit:apple\n', 'fruit:pear\n'])
    expect(await litNoteMembers(FRUIT, { notes, routes: async () => { throw new Error('no hive') } })).toEqual([])
  })

  it('lets a failing draft out on the publish path, so the pool is left as published', async () => {
    const broken: NoteMemberFamily = { meaning: 'test:fruit', draft: async () => { throw new Error('the reader would not load') } }
    await expect(noteMembersOf([['orchard']], broken, { notes })).rejects.toThrow('the reader would not load')
    await expect(noteMemberContribution(broken, LABEL, { notes }).membersOf([['orchard']])).rejects.toThrow('the reader would not load')
  })

  it('passes over a note whose draft fails when only this hive is asking', async () => {
    const touchy: NoteMemberFamily = {
      meaning: 'test:fruit',
      draft: note => { if (note.includes('Apple')) throw new Error('no'); return FRUIT.draft(note) },
    }
    const routes = async (): Promise<string[][]> => [['orchard'], ['orchard', 'far-row']]
    expect(await litNoteMembers(touchy, { notes, routes })).toEqual(['fruit:pear\n', 'fruit:apple\n'])
  })
})

describe('the notes a tile really keeps', () => {
  const sig = (letter: string): string => letter.repeat(64)
  /** A hive of one tile: its notes slot, the resources held, and the layers only history hands out. */
  function hive(slot: readonly unknown[], held: Record<string, unknown>, layers: Record<string, object> = {}): void {
    const blobOf = (value: unknown): Blob => ({ text: async () => (typeof value === 'string' ? value : JSON.stringify(value)) }) as Blob
    const parts: Record<string, unknown> = {
      '@diamondcoreprocessor.com/HistoryService': {
        sign: async () => sig('9'),
        currentLayerAt: async () => ({ name: 'tile', notes: slot }),
        getLayerBySig: async (at: string) => layers[at] ?? null,
      },
      '@hypercomb.social/Store': { getResource: async (at: string) => (at in held ? blobOf(held[at]) : null) },
    }
    vi.stubGlobal('ioc', { get: (key: string) => parts[key] })
  }
  const texts = async (): Promise<string[]> => (await noteMembersOf([['tile']], FRUIT)).map(member => member.text)
  afterEach(() => { vi.unstubAllGlobals() })

  it('skips an entry that was read and is not a plain note, and keeps the rest', async () => {
    hive(['not a signature', 7, sig('a'), sig('b'), sig('c'), sig('d')],
      { [sig('a')]: 'plain words, not JSON', [sig('b')]: { something: 'else' }, [sig('c')]: null, [sig('d')]: { note: 'fruit: Fig' } })
    expect(await texts()).toEqual(['fruit:fig\n'])
  })

  it('reads the older note, whose words are in its body, as a resource or as a layer', async () => {
    const words = { id: 'one', text: 'fruit: Plum', createdAt: 1, tags: [] }
    hive([sig('a')], { [sig('a')]: { name: 'one', body: [sig('b')] }, [sig('b')]: words })
    expect(await texts()).toEqual(['fruit:plum\n'])
    hive([sig('a')], { [sig('b')]: words }, { [sig('a')]: { name: 'one', body: [sig('b')] } })
    expect(await texts()).toEqual(['fruit:plum\n'])
  })

  it('does not answer when a note, or the body of an older one, is missing', async () => {
    hive([sig('a'), sig('b')], { [sig('a')]: { note: 'fruit: Fig' } })
    await expect(texts()).rejects.toThrow('could not be read')
    hive([sig('a')], { [sig('a')]: { name: 'one', body: [sig('b')] } })
    await expect(texts()).rejects.toThrow('could not be read')
  })
})
