// revolucionstyle.com/decor/scene/seams/entries.spec.ts
//
// THE LIST OF THE PARTICIPANT'S ENTRIES, where an entry cannot be read by
// this build (D-55): it is listed and says it needs a newer version of the
// journal, it is never left out, and a visitor's own is never opened. And
// what a visitor's entry named goes from their device only for good.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sigOf = (n: number): string => n.toString(16).padStart(64, '0')
const NEEDS = 'This one needs a newer version of the journal.'
const HOME = ['cigars']

const world = vi.hoisted(() => ({
  visitor: false,
  open: null as readonly string[] | null,
  asks: [] as unknown[],
  sheets: [] as Record<string, unknown>[],
  lit: new Set<string>(),
  desk: [] as { at: string[] }[],
  onDesk: new Set<string>(),
  newer: [] as { sig: string; at: number }[],
  reads: new Map<string, unknown>(),
  turned: [] as unknown[],
  dropped: [] as string[][],
  forgotten: [] as string[],
}))

vi.mock('../../artifacts/sheaf/sheaf-source.js', () => ({
  liveSheafHive: () => ({ store: { read: async (at: readonly string[]) => world.reads.get(at.join('/')) ?? { from: 'none' } }, locale: () => 'en' }),
  readSheaf: async (_hive: unknown, ask: unknown) => { world.asks.push(ask); return { sheets: world.sheets, count: world.sheets.length } },
  cigarOf: async () => 'a cigar',
}))
vi.mock('./post-press.js', () => ({ scenePostPress: { lit: async (entry: readonly string[]) => world.lit.has(entry.join('/')), takeBack: async () => true } }))
vi.mock('./entry.js', () => ({ sceneEntry: { open: vi.fn(), begin: vi.fn() } }))
vi.mock('../scene-host.js', () => ({ sceneService: () => ({ read: async (at: readonly string[]) => world.reads.get(at.join('/')) ?? { from: 'none' } }) }))
vi.mock('../../../../commands/remove-tiles.js', () => ({ removeTilesAt: async () => true }))
vi.mock('../../../journal/door/door-reads.js', () => ({ journalVisitorsDesk: () => world.visitor }))
vi.mock('../../../journal/entry/entry-open.js', () => ({
  announceEntry: () => undefined,
  openEntries: {
    settle: async () => undefined,
    at: () => ({ fixed: false, entry: world.open }),
    turn: (...given: unknown[]) => { world.turned.push(given) },
    hears: () => () => undefined,
    kept: () => undefined,
    make: async () => undefined,
  },
}))
vi.mock('../../../journal/entry/visitor-desk.js', () => ({
  visitorDesk: {
    under: () => world.desk,
    has: (entry: readonly string[]) => world.onDesk.has(entry.join('/')),
    take: (entry: readonly string[]) => { world.onDesk.delete(entry.join('/')); return { at: [...entry], layer: {} } },
    put: (desk: { at: string[] }) => { world.onDesk.add(desk.at.join('/')) },
  },
}))
vi.mock('../../../journal/entry/visitor-entries.js', () => ({
  visitorEntries: {
    newer: () => world.newer,
    drop: async () => undefined,
    dropClips: async (sigs: readonly string[]) => { world.dropped.push([...sigs]); return sigs.slice(0, 1) },
  },
}))
vi.mock('../../../journal/desk/desk-send.js', () => ({ deskSend: { standing: async () => null, takeBack: async () => 'none', takes: async () => null, send: async () => 'unreached' } }))
vi.mock('../../../journal/clips/clip-store.js', () => ({ forgetClip: (sig: string) => { world.forgotten.push(sig) } }))

const { sceneEntries } = await import('./entries.js')

beforeEach(() => {
  world.visitor = false
  world.open = null
  world.asks.length = 0
  world.sheets = []
  world.lit.clear()
  world.desk = []
  world.onDesk.clear()
  world.newer = []
  world.reads.clear()
  world.turned.length = 0
  world.dropped.length = 0
  world.forgotten.length = 0
})

describe('the entries of a hive', () => {
  it('a hive keeps its own clips: a take taken off there lets go of nothing', async () => {
    await sceneEntries.forgetClips([sigOf(31)])
    expect(world.dropped).toEqual([])
    expect(world.forgotten).toEqual([])
  })

  it('asks for the entries this build cannot read too, and lists each saying it needs a newer version', async () => {
    const read = ['cigars', 'padron-2026-11-30-0a0b0c'], newer = ['cigars', 'oliva-2026-12-05-c0ffee']
    world.sheets = [
      { segments: newer, sig: sigOf(2), when: 1_796_472_000, cigar: '', text: '', wordsHeld: false, newer: true },
      { segments: read, sig: sigOf(1), when: 1_796_000_000, cigar: 'Padrón 1964', text: '\nCedar, then cocoa.\nA long finish.', wordsHeld: true },
    ]
    world.lit.add(newer.join('/'))
    world.open = read
    const rows = await sceneEntries.list(HOME)
    expect(world.asks).toEqual([{ order: 'newest', shown: 10_000, newer: true }])
    expect(rows).toEqual([
      { entry: newer, sig: sigOf(2), title: NEEDS, when: 1_796_472_000, posted: true, open: false, newer: true },
      // An entry read as ever is listed exactly as it was: no mark at all.
      { entry: read, sig: sigOf(1), title: 'Cedar, then cocoa.', when: 1_796_000_000, posted: false, open: true },
    ])
  })

  it('never titles an entry by a third\'s heading: the first line that is none, else its cigar (D-55)', async () => {
    const sheet = (n: number, text: string, cigar = ''): Record<string, unknown> =>
      ({ segments: ['cigars', `e${n}`], sig: sigOf(n), when: 1_796_000_000 - n, cigar, text, wordsHeld: true })
    world.sheets = [
      // Named, then told in thirds: its name, as ever.
      sheet(1, 'Padrón 1964\n\nFirst third:\nFlavour: Cedar'),
      // Told in thirds with nothing over the first heading: the first line under it.
      sheet(2, '\nFirst third:\nFlavour: Cedar\nIt opened sweet.'),
      // Headings in another language, a full-width colon, and nothing else: its cigar.
      sheet(3, 'Erstes Drittel:\n\nLetztes Drittel：\n', 'Oliva Serie V'),
      // A line that only looks like a heading is a line like any other.
      sheet(4, 'First third: cedar all the way'),
    ]
    expect((await sceneEntries.list(HOME)).map(row => row.title)).toEqual(['Padrón 1964', 'Flavour: Cedar', 'Oliva Serie V', 'First third: cedar all the way'])
  })
})

describe('the entries on a visitor\'s desk', () => {
  beforeEach(() => { world.visitor = true })

  it('lists the ones held on the device that this build cannot read, by their documents, and opens none of them', async () => {
    const mine = ['cigars', 'mine']
    world.desk = [{ at: mine }]
    world.reads.set(mine.join('/'), { from: 'journal', sig: sigOf(1), text: 'Mine.', wordsHeld: true, journal: { when: 1_796_000_000 } })
    world.newer = [{ sig: sigOf(7), at: 1_796_900_000_000 }]
    const rows = await sceneEntries.list(HOME)
    expect(rows).toEqual([
      { sig: sigOf(7), entry: ['cigars', sigOf(7)], title: NEEDS, when: 1_796_900_000, posted: false, open: false, newer: true },
      { sig: sigOf(1), entry: mine, title: 'Mine.', when: 1_796_000_000, posted: false, open: false },
    ])
    await sceneEntries.open(HOME, ['cigars', sigOf(7)])
    expect(world.turned).toEqual([])
    await sceneEntries.open(HOME, mine)
    expect(world.turned).toEqual([[HOME, mine]])
  })

  it('titles a visitor\'s entry told in thirds by its first line that is no heading (D-55)', async () => {
    const mine = ['cigars', 'mine']
    world.desk = [{ at: mine }]
    world.reads.set(mine.join('/'), { from: 'journal', sig: sigOf(1), text: '\nFinal third:\nLeather to the end.', wordsHeld: true, journal: { when: 1_796_000_000 } })
    expect((await sceneEntries.list(HOME)).map(row => row.title)).toEqual(['Leather to the end.'])
  })

  it('an entry taken off keeps its clips on the device until it is gone for good', async () => {
    const mine = ['cigars', 'mine']
    world.onDesk.add(mine.join('/'))
    world.reads.set(mine.join('/'), { from: 'journal', sig: sigOf(1), text: 'Mine.', wordsHeld: true, journal: { when: 1, clips: { final: [sigOf(21)], whole: [sigOf(22)] } } })
    const gone = await sceneEntries.remove(HOME, mine)
    expect(new Set(gone?.clips)).toEqual(new Set([sigOf(21), sigOf(22)]))
    // Taking it off let go of nothing.
    expect(world.dropped).toEqual([])

    // Put back: forgetting does nothing.
    expect(await sceneEntries.restore(gone!)).toBe(true)
    await sceneEntries.forget(gone!)
    expect(world.dropped).toEqual([])

    // Taken off again and the undo has passed: its clips are asked for by name, and only the ones that went are forgotten.
    const again = await sceneEntries.remove(HOME, mine)
    await sceneEntries.forget(again!)
    expect(world.dropped).toHaveLength(1)
    expect(new Set(world.dropped[0])).toEqual(new Set([sigOf(21), sigOf(22)]))
    expect(world.forgotten).toEqual([world.dropped[0]![0]])
  })

  it('a take taken off or recorded again is let go by name, and only the ones that went are forgotten', async () => {
    await sceneEntries.forgetClips([sigOf(31), sigOf(32)])
    expect(world.dropped).toEqual([[sigOf(31), sigOf(32)]])
    expect(world.forgotten).toEqual([sigOf(31)])
    // Nothing named: nothing asked.
    await sceneEntries.forgetClips([])
    expect(world.dropped).toHaveLength(1)
  })

  it('an entry with no clips, or one from a hive, has nothing to forget', async () => {
    await sceneEntries.forget({ home: HOME, entry: ['cigars', 'mine'], desk: { at: ['cigars', 'mine'], layer: {} } as never })
    await sceneEntries.forget({ home: HOME, entry: ['cigars', 'mine'], sig: sigOf(3), clips: [sigOf(21)] })
    expect(world.dropped).toEqual([])
  })
})
