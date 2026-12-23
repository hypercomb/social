// revolucionstyle.com/journal/door/door-open.spec.ts
//
// A card on a door, opened where it can be read (W3-10): the tile on this door
// that holds the card's entry is found by the document's signature (directly,
// or through the history's envelope, by the bytes it reaches), never by name;
// found, it is asked to open as the journal's view, stamped; a card whose
// entry no tile here holds walks nowhere and says so, on the card and where
// the hive says what happened, in the journal's words, in every language; an
// entry (or a trait of one) is told from the journal by the entry seam's own
// answer (`entryHome`); and nothing is written.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SignatureService, type RosterHistory, type RosterLayer } from '@hypercomb/core'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { fragmentProblems, paths, shippedLocales } from '../words/assemble-words.mjs'
import type { WallCard } from '../wall/wall-read.js'
import { JOURNAL_DOOR_OPEN, journalDoorEntryTile, journalDoorHeld, journalDoorIsEntry, openJournalDoorCard } from './door-open.js'

const here = dirname(fileURLToPath(import.meta.url))
const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const key = (c: string): string => c.repeat(64)
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/**
 * A door's tree: the journal and its children, as the history answers them.
 * `deeper` stands more places by path (a trait under an entry, say), read by
 * their own bag only.
 */
function door(entries: Record<string, unknown>, deeper: Record<string, RosterLayer> = {}) {
  const children: Record<string, RosterLayer> = {}
  let n = 0
  for (const [name, slot] of Object.entries(entries)) children[key(String(++n))] = { name, ...(slot === undefined ? {} : { journal: slot }) }
  const journal: RosterLayer = { name: 'cigar-journal', cells: Object.keys(children) }
  const at: Record<string, RosterLayer> = { '["cigar-journal"]': journal }
  for (const layer of Object.values(children)) at[JSON.stringify(['cigar-journal', layer.name])] = layer
  for (const [place, layer] of Object.entries(deeper)) at[JSON.stringify(place.split('/'))] = layer
  const reads: string[] = []
  const history: RosterHistory = {
    sign: async lineage => JSON.stringify([...lineage.explorerSegments()]),
    currentLayerAt: async sig => { reads.push(sig); return at[sig] ?? null },
    getLayerBySig: async sig => children[sig] ?? null,
  }
  return { history, reads }
}

const card = (journal: string): WallCard => ({
  sig: key('a'), name: 'By the window', journal, cigar: key('c'), cigarSaid: 'Padrón 1964 Torpedo', when: 1_800_000_000,
  writer: { key: key('1'), host: 'door.example', domain: true }, nodes: [{ kind: 'domain', id: 'door.example' }], hosts: ['door.example'],
})

const noBytes = { getResource: async () => null }

describe('opening a card on a door', () => {
  it('finds the tile that holds the card\'s entry by its document, and asks it to open as the journal', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')], 'opus-x-2026-12-18-b2': key('d'), notes: undefined })
    const emitted: Array<{ effect: string; payload: any }> = []
    const before = Date.now()
    const opened = await openJournalDoorCard(['cigar-journal'], card(key('d')), {
      history, bytes: noBytes, emit: (effect, payload) => emitted.push({ effect, payload }),
      notice: () => { throw new Error('nothing to say') }, refused: () => { throw new Error('nothing refused') },
    })
    expect(opened).toBe(true)
    expect(emitted).toHaveLength(1)
    expect(emitted[0]!.effect).toBe(JOURNAL_DOOR_OPEN)
    expect(emitted[0]!.payload).toMatchObject({ view: JOURNAL_VIEW, segments: ['cigar-journal', 'opus-x-2026-12-18-b2'] })
    expect(emitted[0]!.payload.at).toBeGreaterThanOrEqual(before)
  })

  it('follows the history\'s envelope to the bytes it reaches: a slot that names the document through one still holds it', async () => {
    const entryBytes = new TextEncoder().encode('{"journal":1}')
    const sig = await sha(entryBytes)
    const envelope = key('e')
    const { history } = door({ 'padron-2026-12-16-a1': [envelope] })
    const bytes = {
      getResource: async () => null,
      // The bytes as the store hands them (jsdom's own Blob cannot be read back).
      getResourceResolvedLocal: async (held: string) => held === envelope ? ({ arrayBuffer: async () => entryBytes.slice().buffer } as unknown as Blob) : null,
    }
    expect(await journalDoorEntryTile(['cigar-journal'], { journal: sig }, { history, bytes })).toEqual(['cigar-journal', 'padron-2026-12-16-a1'])
  })

  it('a card whose entry no tile here holds walks nowhere, and says why on the card and in the hive, in the journal\'s words', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')] })
    const emitted: unknown[] = []
    const said: string[] = []
    const onCard: Array<{ sig: string; message: string }> = []
    const guest = card(key('9'))
    const opened = await openJournalDoorCard(['cigar-journal'], guest, {
      history, bytes: noBytes, emit: (...args) => emitted.push(args), notice: text => said.push(text),
      refused: (which, message) => onCard.push({ sig: which.sig, message }),
      say: word => WORDS['en']![word] ?? word,
    })
    expect(opened).toBe(false)
    expect(emitted).toEqual([])
    expect(said).toEqual([WORDS['en']!['journal.door.elsewhere']])
    expect(onCard).toEqual([{ sig: guest.sig, message: WORDS['en']!['journal.door.elsewhere'] }])
  })

  it('a card that cannot be told still has its reason said in the hive', async () => {
    const { history } = door({})
    const said: string[] = []
    await openJournalDoorCard(['cigar-journal'], card(key('9')), {
      history, bytes: noBytes, notice: text => said.push(text), refused: () => { throw new Error('the wall went') }, say: word => word,
    })
    expect(said).toEqual(['journal.door.elsewhere'])
  })

  it('nothing is found where the hive cannot be asked, or the card names no document', async () => {
    expect(await journalDoorEntryTile(['cigar-journal'], { journal: key('b') }, { history: null, bytes: noBytes })).toBeNull()
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')] })
    expect(await journalDoorEntryTile(['cigar-journal'], { journal: 'not a signature' }, { history, bytes: noBytes })).toBeNull()
    expect(await journalDoorEntryTile(['nowhere'], { journal: key('b') }, { history, bytes: noBytes })).toBeNull()
  })
})

describe('what this door holds, read once', () => {
  it('every document a child of the journal names, to its tile: directly, or through the envelope to the bytes it reaches', async () => {
    const entryBytes = new TextEncoder().encode('{"journal":2}')
    const reached = await sha(entryBytes)
    const envelope = key('e')
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')], 'opus-x-2026-12-18-b2': [envelope], notes: undefined })
    const bytes = {
      getResource: async () => null,
      getResourceResolvedLocal: async (held: string) => held === envelope ? ({ arrayBuffer: async () => entryBytes.slice().buffer } as unknown as Blob) : null,
    }
    const held = await journalDoorHeld(['cigar-journal'], { history, bytes })
    expect(held.get(key('b'))).toEqual(['cigar-journal', 'padron-2026-12-16-a1'])
    expect(held.get(reached)).toEqual(['cigar-journal', 'opus-x-2026-12-18-b2'])
    // A tile that names no document holds none; a guest's document is not here.
    expect([...held.values()].map(tile => tile.join('/'))).not.toContain('cigar-journal/notes')
    expect(held.has(key('9'))).toBe(false)
  })

  it('the first child naming a document holds it, as opening a card finds it', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')], 'padron-again': [key('b')] })
    expect((await journalDoorHeld(['cigar-journal'], { history, bytes: noBytes })).get(key('b'))).toEqual(['cigar-journal', 'padron-2026-12-16-a1'])
    expect(await journalDoorEntryTile(['cigar-journal'], { journal: key('b') }, { history, bytes: noBytes })).toEqual(['cigar-journal', 'padron-2026-12-16-a1'])
  })

  it('a read that fails still names what the slot holds last; a hive that cannot be asked holds nothing', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')] })
    const failing = { getResource: async (): Promise<Blob | null> => { throw new Error('offline') } }
    expect((await journalDoorHeld(['cigar-journal'], { history, bytes: failing })).get(key('b'))).toEqual(['cigar-journal', 'padron-2026-12-16-a1'])
    expect((await journalDoorHeld(['cigar-journal'], { history: null, bytes: noBytes })).size).toBe(0)
    expect((await journalDoorHeld(['nowhere'], { history, bytes: noBytes })).size).toBe(0)
  })
})

describe('an entry, or the journal (the entry seam\'s entryHome)', () => {
  const ENTRY = ['cigar-journal', 'padron-2026-12-16-a1']

  it('a place whose own layer names a journal document is an entry; the journal and the journal\'s own traits are not', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')], sheaf: undefined })
    expect(await journalDoorIsEntry(ENTRY, { history })).toBe(true)
    expect(await journalDoorIsEntry(['cigar-journal'], { history })).toBe(false)
    expect(await journalDoorIsEntry(['cigar-journal', 'sheaf'], { history })).toBe(false)
    expect(await journalDoorIsEntry([], { history })).toBe(false)
    expect(await journalDoorIsEntry(['cigar-journal'], { history: null })).toBe(false)
  })

  it('a trait under an entry is the entry\'s, not the journal: it gets no face', async () => {
    const { history } = door({ 'padron-2026-12-16-a1': [key('b')] }, {
      'cigar-journal/padron-2026-12-16-a1/cigar': { name: 'cigar' },
      'cigar-journal/padron-2026-12-16-a1/cigar/band': { name: 'band' },
    })
    expect(await journalDoorIsEntry([...ENTRY, 'cigar'], { history })).toBe(true)
    expect(await journalDoorIsEntry([...ENTRY, 'cigar', 'band'], { history })).toBe(true)
  })

  it('a place never visited is read by the walk down from the root, as the level roster reads it', async () => {
    // Only the root's bag answers: every place below is found by walking its children.
    const entry: RosterLayer = { name: 'padron-2026-12-16-a1', journal: [key('b')] }
    const journal: RosterLayer = { name: 'cigar-journal', children: [key('2')] }
    const root: RosterLayer = { name: '', children: [key('1')] }
    const bySig: Record<string, RosterLayer> = { [key('1')]: journal, [key('2')]: entry }
    const history: RosterHistory = {
      sign: async lineage => JSON.stringify([...lineage.explorerSegments()]),
      currentLayerAt: async sig => (sig === '[]' ? root : null),
      getLayerBySig: async sig => bySig[sig] ?? null,
    }
    expect(await journalDoorIsEntry(ENTRY, { history })).toBe(true)
    expect(await journalDoorIsEntry(['cigar-journal'], { history })).toBe(false)
  })

  it('a layer that cannot be read on the way is not taken for the journal', async () => {
    const history: RosterHistory = {
      sign: async lineage => JSON.stringify([...lineage.explorerSegments()]),
      currentLayerAt: async () => { throw new Error('the store is gone') },
      getLayerBySig: async () => null,
    }
    await expect(journalDoorIsEntry(ENTRY, { history })).rejects.toThrow()
  })
})

describe('the door\'s words', () => {
  it('every key is the journal\'s, in all fourteen languages, each translated', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales.length).toBe(14)
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    for (const locale of locales.filter(one => one !== 'en')) {
      for (const [word, english] of Object.entries(WORDS['en']!)) expect(WORDS[locale]![word], `${locale} ${word}`).not.toBe(english)
    }
  })
})
