// revolucionstyle.com/decor/artifacts/sheaf/sheaf-source.newer.spec.ts
//
// AN ENTRY A NEWER VERSION OF THE JOURNAL WROTE (D-55): this build refuses it
// for its version or for a field it does not know. The sheaf passes it over,
// as it passes over every sheet it cannot read. A reader that asks for them
// (the list of the participant's entries) is given it marked, by its tile.
import { describe, expect, it } from 'vitest'
import type { EntryRead } from '../../../journal/entry/journal-store.js'
import { readSheaf, type SheafHive } from './sheaf-source.js'

const sigOf = (n: number): string => n.toString(16).padStart(64, '0')

const ENTRIES = [
  { name: 'padron-2026-11-30-0a0b0c', when: 1_796_000_000, text: 'Cedar, then cocoa.' },
  { name: 'oliva-2026-12-05-c0ffee', refused: 'unknownField' },
  { name: 'davidoff-2026-12-07-123abc', when: 1_796_700_000, text: 'Hay and white pepper.' },
  { name: 'arturo-2026-12-08-fedcba', refused: 'unread' },
  { name: 'partagas-2026-12-09-abcdef', refused: 'version' },
  { name: 'cohiba-2026-12-10-778899', refused: 'spelling' },
] as const

function journal(): { hive: SheafHive; reads: string[] } {
  const bySig = new Map<string, Record<string, unknown>>()
  const byPath = new Map<string, Record<string, unknown>>()
  const kids: string[] = []
  ENTRIES.forEach((entry, at) => {
    const layer = { name: entry.name, journal: [sigOf(100 + at)] }
    bySig.set(sigOf(10 + at), layer)
    byPath.set(`cigars/${entry.name}`, layer)
    kids.push(sigOf(10 + at))
  })
  byPath.set('cigars', { name: 'cigars', children: kids })
  byPath.set('', { children: [sigOf(8)] })
  bySig.set(sigOf(8), byPath.get('cigars')!)
  const reads: string[] = []
  const hive: SheafHive = {
    here: () => ['cigars'],
    history: {
      sign: async lineage => `path:${lineage.explorerSegments().join('/')}`,
      currentLayerAt: async sig => byPath.get(sig.slice('path:'.length)) ?? null,
      getLayerBySig: async sig => bySig.get(sig) ?? null,
    },
    bytes: { getResource: async () => null },
    store: {
      read: async (at): Promise<EntryRead> => {
        reads.push(at.join('/'))
        const index = ENTRIES.findIndex(one => `cigars/${one.name}` === at.join('/'))
        const entry = ENTRIES[index]
        if (!entry) return { from: 'none' }
        if ('refused' in entry) {
          return { from: 'unread', sig: sigOf(200 + index), refusal: { code: entry.refused, key: `journal.refusal.${entry.refused}`, params: {} } } as EntryRead
        }
        return { from: 'journal', sig: sigOf(300 + index), text: entry.text, wordsHeld: true, journal: { when: entry.when, salt: '0'.repeat(32), sig: sigOf(300 + index) } } as EntryRead
      },
    },
    catalog: { cigars: () => [] },
    emit: () => undefined,
    locale: () => 'en',
  }
  return { hive, reads }
}

const names = (sheets: readonly { readonly segments: readonly string[] }[]): string[] => sheets.map(sheet => String(sheet.segments.at(-1)))

describe('an entry this build cannot read because a newer version wrote it', () => {
  it('is passed over by the sheaf, as before: only sheets that can be read are shown', async () => {
    const { hive } = journal()
    const read = await readSheaf(hive, { order: 'newest', shown: 10 })
    expect(names(read.sheets)).toEqual(['davidoff-2026-12-07-123abc', 'padron-2026-11-30-0a0b0c'])
    expect(read.sheets.every(sheet => !('newer' in sheet))).toBe(true)
    expect(read.count).toBe(6)
  })

  it('is listed for a reader that asks, marked, by its tile and the day in its name, with nothing read from it', async () => {
    const { hive } = journal()
    const read = await readSheaf(hive, { order: 'newest', shown: 10, newer: true })
    expect(names(read.sheets)).toEqual([
      'partagas-2026-12-09-abcdef', 'davidoff-2026-12-07-123abc', 'oliva-2026-12-05-c0ffee', 'padron-2026-11-30-0a0b0c',
    ])
    const newer = read.sheets.filter(sheet => sheet.newer)
    expect(names(newer)).toEqual(['partagas-2026-12-09-abcdef', 'oliva-2026-12-05-c0ffee'])
    expect(newer[0]).toEqual({
      segments: ['cigars', 'partagas-2026-12-09-abcdef'], sig: sigOf(204), when: Date.UTC(2026, 11, 9, 12) / 1000,
      cigar: '', text: '', wordsHeld: false, newer: true,
    })
    // A sheet read as ever carries no mark.
    expect(read.sheets.filter(sheet => !sheet.newer).every(sheet => !('newer' in sheet))).toBe(true)
  })

  it('an entry that cannot be read for any other reason is still passed over', async () => {
    const { hive } = journal()
    const read = await readSheaf(hive, { order: 'newest', shown: 10, newer: true })
    expect(names(read.sheets)).not.toContain('arturo-2026-12-08-fedcba')
    expect(names(read.sheets)).not.toContain('cohiba-2026-12-10-778899')
  })
})
