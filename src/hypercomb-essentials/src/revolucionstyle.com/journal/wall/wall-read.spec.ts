// revolucionstyle.com/journal/wall/wall-read.spec.ts
//
// The wall as a reader (W1-10): what reaches it, what never does, and how it
// is gathered. Every host here is a stand-in that serves bytes by signature;
// the offered-pool reader and the open-entry reader underneath are the real
// ones. Bounds are read from the readers' exported constants, never numbers.

import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { OFFERED_MAX_MEMBERS, offeredListBytes, offeredRootKey, type OfferedReadIo } from '../../../pools/offered-pool.js'
import {
  ENTRY_LISTING_HEADERS,
  emptyHiddenList,
  entryPoolName,
  hiddenListBytes,
  readEntryPool,
  signEntryMember,
  withHiddenLine,
  type EntryPoolRead,
} from '../../../pools/open-entries.js'
import type { OpenedSource } from '../../../pools/open-entries-leader.js'
import { sourcesState, sourcesStateOf } from '../../../pools/pool-sources.js'
import { makeCigarRecord, type CigarWords } from '../../cigar/cigar-record.js'
import { makeJournalDocument, makeJournalPost, newJournalSalt } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, journalRowOfPost, makeJournalRow } from '../entry/journal-row.js'
import {
  readJournalWall,
  wallCounts,
  wallGroups,
  wallOffKeys,
  wallPeople,
  wallShown,
  wallZones,
  type WallCard,
} from './wall-read.js'

const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const key = (c: string): string => c.repeat(64)

const PADRON: CigarWords = { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }
const OPUS: CigarWords = { brand: 'Arturo Fuente', line: 'Opus X', vitola: 'Robusto' }

/** One smoke as its writer keeps it: the cigar's record, the entry document and the row that offers it. */
const smoke = async (name: string, cigar: CigarWords | null, when = 1_800_000_000) => {
  const record = cigar ? await makeCigarRecord(cigar) : null
  if (record && !record.ok) throw new Error(record.refusal.code)
  const doc = await makeJournalDocument({ when, ...(record?.ok ? { cigar: record.sig } : {}), salt: newJournalSalt() })
  if (!doc.ok) throw new Error(doc.refusal.code)
  const row = await makeJournalRow({ name, journal: doc.sig })
  if (!row.ok) throw new Error(row.refusal.code)
  const atoms: Uint8Array[] = [doc.bytes, row.bytes, ...(record?.ok ? [record.bytes] : [])]
  return { name, row: row.sig, rowBytes: row.bytes, journal: doc.sig, cigar: record?.ok ? record.sig : '', atoms }
}
type Smoke = Awaited<ReturnType<typeof smoke>>

/** Followed hosts as a reader sees them: per host its ledger keys and guests, per key its roots, the atoms it serves. */
const hosts = () => {
  const keys = new Map<string, string[]>()
  const guests = new Map<string, string[]>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const asked: string[] = []
  const io: OfferedReadIo = {
    keysOf: async host => { asked.push(host); return keys.get(host) ?? [] },
    offerersOf: async host => guests.get(host) ?? [],
    indexOf: async (host, pubkey) => roots.get(`${host}|${pubkey}`) ?? null,
    atom: async (host, sig) => { asked.push(`${host}|${sig}`); return atoms.get(`${host}|${sig}`) ?? null },
    own: async () => null,
  }
  const serve = async (host: string, bytes: Uint8Array): Promise<string> => {
    const sig = await sha(bytes)
    atoms.set(`${host}|${sig}`, bytes)
    return sig
  }
  /** Hold a smoke's bytes on a host, offered or not (a backup holds them all). */
  const hold = async (host: string, one: Smoke): Promise<void> => { for (const bytes of one.atoms) await serve(host, bytes) }
  /** A key's offer of the table on a host: its list, named in its signed index. `guest`: only the host's listing names the key. */
  const offer = async (host: string, pubkey: string, smokes: readonly Smoke[], options: { guest?: boolean } = {}): Promise<void> => {
    for (const one of smokes) await hold(host, one)
    const into = options.guest ? guests : keys
    into.set(host, [...new Set([...(into.get(host) ?? []), pubkey])])
    const list = offeredListBytes(JOURNAL_ENTRY_MEANING, smokes.map(one => one.row))
    roots.set(`${host}|${pubkey}`, { [offeredRootKey(JOURNAL_ENTRY_MEANING)]: await serve(host, list) })
  }
  /** Withdraw a key's offer: the index no longer names a list (a withdrawal, never a delete). */
  const withdraw = (host: string, pubkey: string): void => { roots.set(`${host}|${pubkey}`, {}) }
  /** The host no longer serves these bytes. */
  const drop = (host: string, sig: string): void => { atoms.delete(`${host}|${sig}`) }
  return { io, asked, offer, hold, withdraw, serve, drop, roots, keys }
}

const read = (world: ReturnType<typeof hosts>, zones: readonly string[], extra: Parameters<typeof readJournalWall>[1] = {}) =>
  readJournalWall({ zones, posted: false }, { offered: world.io, profileName: async () => null, ownHost: () => '', ...extra })

const names = (cards: readonly WallCard[]): string[] => cards.map(card => card.name).sort()

// ── an open entry pool, as a leader's host serves it ───────────────────────

const ORIGIN = 'https://lounge.example'

/** A pool for posts, its posters' members, and the leader's Hide list, served by a stand-in for the page's host. */
const postsPool = async (posts: readonly { secret: Uint8Array; page: string; title: string; label: string; cigar?: CigarWords; aspects?: Readonly<Record<string, readonly string[]>> }[], options: { hide?: readonly { key: string; page?: string }[]; hiddenServed?: boolean } = {}) => {
  const address = key('a')
  const by = key('b')
  const until = 1_900_000_000
  const pool = await entryPoolName(address, by, until)
  const served = new Map<string, { bytes: Uint8Array; headers?: Record<string, string> }>()
  const names: string[] = []
  const contents: string[] = []
  for (const post of posts) {
    const made = await makeJournalPost({ when: 1_800_000_100, ...(post.cigar ? { cigar: post.cigar } : {}), ...(post.aspects ? { aspects: post.aspects } : {}), words: { text: `${post.title}, slowly.` }, salt: newJournalSalt() })
    if (!made.ok) throw new Error(made.refusal.code)
    contents.push(made.content)
    const signed = await signEntryMember({ pool, page: post.page, name: post.label, title: post.title, content: made.content, createdAt: 1_800_000_100 }, post.secret)
    if (!signed.ok) throw new Error(signed.reason)
    names.push(signed.name)
    served.set(`/${address}/${signed.name}`, { bytes: signed.body })
  }
  let hidden = ''
  if (options.hide?.length) {
    let list = emptyHiddenList()
    for (const line of options.hide) list = withHiddenLine(list, line, true)
    const bytes = hiddenListBytes(list)
    hidden = await sha(bytes)
    if (options.hiddenServed !== false) served.set(`/${hidden}`, { bytes })
  }
  served.set(`/${address}/`, {
    bytes: new TextEncoder().encode(names.join('\n')),
    headers: {
      [ENTRY_LISTING_HEADERS.state]: 'open',
      [ENTRY_LISTING_HEADERS.hostTime]: '1800000200',
      ...(hidden ? { [ENTRY_LISTING_HEADERS.hidden]: hidden } : {}),
    },
  })
  const fetch = async (url: string): Promise<Response> => {
    const at = new URL(url)
    const one = served.get(at.pathname)
    return one ? new Response(one.bytes.slice(), { status: 200, headers: one.headers ?? {} }) : new Response(null, { status: 404 })
  }
  const readPool: EntryPoolRead = await readEntryPool({ page: ORIGIN, address, by, until }, pool, { fetch, now: () => 1_800_000_200_000 })
  const source: OpenedSource = {
    pool, record: key('c'), host: 'leader.example', page: ORIGIN, title: 'Tonight', meaning: JOURNAL_ENTRY_MEANING, template: key('d'), read: readPool,
  }
  return { source, pool, hidden, contents }
}

// ── what never reaches the wall ────────────────────────────────────────────

describe('an "only me" entry never appears', () => {
  it('a smoke in nobody\'s offered list is not on the wall, even when the host holds its bytes as a backup', async () => {
    const world = hosts()
    const offered = await smoke('Shared after dinner', PADRON)
    const mine = await smoke('Kept to myself', OPUS)
    await world.offer('a.example', key('1'), [offered])
    await world.hold('a.example', mine)

    const wall = await read(world, ['a.example'])

    expect(names(wall.cards)).toEqual(['Shared after dinner'])
    expect(wall.cards.some(card => card.sig === mine.row || card.journal === mine.journal)).toBe(false)
    // Nothing about the private smoke was even asked for: the wall reads lists, never the heap.
    expect(world.asked.some(line => line.endsWith(mine.row) || line.endsWith(mine.journal))).toBe(false)
  })

  it('never looks in the participant\'s own store: a hive holding only private smokes shows an empty wall', async () => {
    const asked: string[] = []
    const store = { getResource: async (sig: string) => { asked.push(sig); return null }, getResourceLocal: async (sig: string) => { asked.push(sig); return null } }
    const ioc = { get: (k: string) => (k === '@hypercomb.social/Store' ? store : undefined), register: () => undefined, has: () => false, whenReady: () => undefined }
    const before = (globalThis as { ioc?: unknown }).ioc
    ;(globalThis as { ioc?: unknown }).ioc = ioc
    try {
      const world = hosts()
      const mine = await smoke('Kept to myself', OPUS)
      await world.hold('a.example', mine)
      const wall = await readJournalWall({ zones: ['a.example'], posted: false }, { offered: world.io, profileName: async () => null, ownHost: () => '' })
      expect(wall.cards).toEqual([])
      expect(asked).toEqual([])
    } finally {
      ;(globalThis as { ioc?: unknown }).ioc = before
    }
  })

  it('a smoke whose offer was withdrawn leaves the wall', async () => {
    const world = hosts()
    const one = await smoke('Posted, then taken back', PADRON)
    await world.offer('a.example', key('1'), [one])
    expect(names((await read(world, ['a.example'])).cards)).toEqual(['Posted, then taken back'])
    world.withdraw('a.example', key('1'))
    expect((await read(world, ['a.example'])).cards).toEqual([])
  })
})

describe('a switched-off source does not appear', () => {
  it('a domain switched off on the shelf is not asked, and none of its rows are on the wall', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [await smoke('From A', PADRON)])
    await world.offer('b.example', key('2'), [await smoke('From B', OPUS)])
    const state = sourcesState(['a.example', 'b.example'], ['b.example'], '')

    const wall = await read(world, wallZones(state))

    expect(names(wall.cards)).toEqual(['From A'])
    expect(world.asked.some(line => line.startsWith('b.example'))).toBe(false)
  })

  it('a guest switched off is not shown, while their host stays on', async () => {
    const world = hosts()
    const guestKey = key('3')
    await world.offer('a.example', key('1'), [await smoke('The publisher\'s', PADRON)])
    await world.offer('a.example', guestKey, [await smoke('A guest\'s', OPUS)], { guest: true })
    const wall = await read(world, ['a.example'])
    expect(names(wall.cards)).toEqual(['A guest\'s', 'The publisher\'s'])

    const guest = wallPeople(wall.cards)
    expect(guest).toEqual([{ kind: 'participant', id: guestKey, host: 'a.example' }])
    const state = sourcesStateOf([{ kind: 'domain', id: 'a.example' }], guest, [`participant:${guestKey}`], '')
    expect(names(wallShown(wall.cards, { off: wallOffKeys(state) }))).toEqual(['The publisher\'s'])
  })

  it('a row offered by an on source and an off one stays, under the source that is on', () => {
    const card = (nodes: WallCard['nodes']): WallCard => ({
      sig: key('e'), name: 'Both', journal: key('f'), cigar: '', writer: { key: key('1'), host: 'a.example' }, nodes, hosts: ['a.example'],
    })
    const off = new Set(['domain:b.example'])
    expect(wallShown([card([{ kind: 'domain', id: 'a.example' }, { kind: 'domain', id: 'b.example' }])], { off })).toHaveLength(1)
    expect(wallShown([card([{ kind: 'domain', id: 'b.example' }])], { off })).toHaveLength(0)
  })

  it('the shelf\'s off list names every domain it carries and does not show as on', () => {
    const state = sourcesState(['a.example', 'b.example'], ['b.example'], '')
    expect([...wallOffKeys(state)]).toEqual(['domain:b.example'])
    expect([...wallOffKeys(undefined)]).toEqual([])
  })
})

describe('a hidden row does not appear', () => {
  const ana = generateSecretKey()
  const ben = generateSecretKey()
  const ANA_PAGE = key('5')
  const BEN_PAGE = key('6')

  it('the pool\'s Hide list is applied: a poster\'s hidden page is not drawn, the others are', async () => {
    const { source } = await postsPool([
      { secret: ana, page: ANA_PAGE, title: 'Ana by the window', label: 'Ana', cigar: PADRON },
      { secret: ben, page: BEN_PAGE, title: 'Ben, too loud', label: 'Ben', cigar: PADRON },
    ], { hide: [{ key: getPublicKey(ben), page: BEN_PAGE }] })

    const wall = await readJournalWall({ zones: [] }, { posted: async () => [source], profileName: async () => null, ownHost: () => '' })

    expect(names(wall.cards)).toEqual(['Ana by the window'])
    expect(wall.pools).toBe(1)
    const [card] = wall.cards
    expect(card?.writer).toMatchObject({ key: getPublicKey(ana), typed: 'Ana' })
    expect(card?.posted).toMatchObject({ pool: source.pool, signer: getPublicKey(ana), line: ANA_PAGE, page: ORIGIN })
  })

  it('a poster hidden by key is not drawn at all', async () => {
    const { source } = await postsPool([
      { secret: ana, page: ANA_PAGE, title: 'Ana by the window', label: 'Ana' },
      { secret: ben, page: BEN_PAGE, title: 'Ben, too loud', label: 'Ben' },
    ], { hide: [{ key: getPublicKey(ben) }] })
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [source], profileName: async () => null, ownHost: () => '' })
    expect(names(wall.cards)).toEqual(['Ana by the window'])
  })

  it('a Hide list that is named and cannot be read draws nothing from that pool', async () => {
    const { source } = await postsPool([
      { secret: ana, page: ANA_PAGE, title: 'Ana by the window', label: 'Ana' },
    ], { hide: [{ key: getPublicKey(ben) }], hiddenServed: false })
    expect(source.read.why).toBe('hidden-unread')
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [source], profileName: async () => null, ownHost: () => '' })
    expect(wall.cards).toEqual([])
  })

  it('the wall applies the list itself too: a row the list names is never drawn, whatever a reader handed it', async () => {
    const { source } = await postsPool([
      { secret: ana, page: ANA_PAGE, title: 'Ana by the window', label: 'Ana' },
      { secret: ben, page: BEN_PAGE, title: 'Ben, too loud', label: 'Ben' },
    ])
    expect(source.read.rows).toHaveLength(2)
    const list = withHiddenLine(emptyHiddenList(), { key: getPublicKey(ben), page: BEN_PAGE }, true)
    const handed: OpenedSource = { ...source, read: { ...source.read, hidden: { named: key('7'), list } } }
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [handed], profileName: async () => null, ownHost: () => '' })
    expect(names(wall.cards)).toEqual(['Ana by the window'])
  })

  it('a shell that only reads asks no pool of its own', async () => {
    let asked = 0
    const wall = await readJournalWall({ zones: [], posted: false }, { posted: async () => { asked++; return [] }, profileName: async () => null, ownHost: () => '' })
    expect(asked).toBe(0)
    expect(wall).toEqual({ cards: [], pools: 0 })
  })

  it('a pool of another table is not this wall\'s', async () => {
    const { source } = await postsPool([{ secret: ana, page: ANA_PAGE, title: 'Ana by the window', label: 'Ana' }])
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [{ ...source, meaning: 'recipe:entry' }], profileName: async () => null, ownHost: () => '' })
    expect(wall).toEqual({ cards: [], pools: 0 })
  })
})

// ── gathered by cigar ──────────────────────────────────────────────────────

describe('grouped by cigar record signature', () => {
  it('two writers on two hosts and a phone post of the same cigar are one group; a smoke with no cigar comes last', async () => {
    const world = hosts()
    const first = await smoke('First Padrón', PADRON, 1_800_000_000)
    const second = await smoke('Second Padrón', PADRON, 1_800_000_500)
    const other = await smoke('An Opus', OPUS, 1_800_000_900)
    const bare = await smoke('Just the evening', null, 1_800_001_000)
    await world.offer('a.example', key('1'), [first, other, bare])
    await world.offer('b.example', key('2'), [second])
    const { source } = await postsPool([{ secret: generateSecretKey(), page: key('8'), title: 'Padrón at the lounge', label: 'Cy', cigar: PADRON }])

    const wall = await readJournalWall({ zones: ['a.example', 'b.example'] }, { offered: world.io, posted: async () => [source], profileName: async () => null, ownHost: () => '' })
    const groups = wallGroups(wall.cards)

    expect(groups.map(group => group.cards.map(card => card.name))).toEqual([
      ['Second Padrón', 'Padrón at the lounge', 'First Padrón'],
      ['An Opus'],
      ['Just the evening'],
    ])
    expect(groups[0]).toMatchObject({ cigar: first.cigar, writers: 3, hosts: 3 })
    // The cigar as the phone wrote it, before any record's folded spelling.
    expect(groups[0]?.label).toBe('Padrón 1964 Anniversary Torpedo')
    expect(groups[0]?.folded).toBeUndefined()
    expect(groups[1]).toMatchObject({ label: 'arturo fuente opus x robusto', folded: true })
    expect(groups[2]).toMatchObject({ cigar: '', label: '' })
  })

  it('one row read from a domain that served no document and from a pool that posted it keeps what it tasted of, under the wheel\'s filter too (W3-R16)', async () => {
    const world = hosts()
    const title = 'Cedar at the lounge'
    const { source, contents } = await postsPool([{ secret: generateSecretKey(), page: key('8'), title, label: 'Cy', cigar: PADRON, aspects: { flavour: ['cedar', 'leather'] } }])
    // The same row offered on a domain whose host holds the row and not the entry it names.
    const row = await journalRowOfPost({ title, content: contents[0]! })
    if (!row.ok) throw new Error(row.refusal.code)
    await world.offer('a.example', key('1'), [{ name: title, row: row.sig, rowBytes: row.bytes, journal: row.row.journal, cigar: '', atoms: [row.bytes] }])

    const wall = await readJournalWall({ zones: ['a.example'] }, { offered: world.io, posted: async () => [source], profileName: async () => null, ownHost: () => '' })
    expect(wall.cards).toHaveLength(1)
    const card = wall.cards[0]!
    expect(card.hosts).toEqual(expect.arrayContaining(['a.example']))
    expect(card.posted).toBeDefined()
    expect(card.flavours).toEqual(['cedar', 'leather'])
    expect(wallShown(wall.cards, { flavours: ['leather'] }).map(one => one.name)).toEqual([title])
  })

  it('a row whose entry cannot be read stays on the wall, among those that name no cigar', async () => {
    const world = hosts()
    const one = await smoke('Its entry went missing', PADRON)
    await world.offer('a.example', key('1'), [one])
    // The host lost the entry document: only the row and its list remain.
    world.drop('a.example', one.journal)
    const wall = await read(world, ['a.example'])
    expect(wallGroups(wall.cards)).toEqual([expect.objectContaining({ cigar: '', cards: [expect.objectContaining({ name: 'Its entry went missing' })] })])
  })

  it('the writer is named by their own profile, asked once per key and host', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [await smoke('One', PADRON), await smoke('Two', OPUS)])
    const asked: string[] = []
    const wall = await read(world, ['a.example'], { profileName: async (host, pubkey) => { asked.push(`${host} ${pubkey}`); return 'Jev\n the  host ' } })
    expect(asked).toEqual([`a.example ${key('1')}`])
    expect(wall.cards.map(card => card.writer.name)).toEqual(['Jev the host', 'Jev the host'])
  })

  it('the shelf is told how many rows each source offers, never a zero', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [await smoke('One', PADRON), await smoke('Two', OPUS)])
    await world.offer('b.example', key('2'), [])
    const wall = await read(world, ['a.example', 'b.example'])
    expect(wallCounts(wall.cards)).toEqual({ 'a.example': 2 })
  })

  it('a heading is never decided by whoever typed in lowercase first', () => {
    const at = (n: number, over: Partial<WallCard>): WallCard => ({
      sig: n.toString(16).padStart(64, '0'), name: `Smoke ${n}`, journal: key('f'), cigar: key('c'), when: 1_800_000_000 - n,
      writer: { key: key(String(n)), host: 'a.example' }, nodes: [{ kind: 'domain', id: 'a.example' }], hosts: ['a.example'], ...over,
    })
    // The newest wrote it in lowercase; a later one with capitals; a record folds it.
    const lower = at(1, { cigarSaid: 'arturo fuente opus x robusto' })
    const cased = at(2, { cigarSaid: 'Arturo Fuente Opus X Robusto' })
    const folded = at(3, { cigarSaid: 'arturo fuente opus x robusto', cigarFolded: true })
    expect(wallGroups([lower, cased, folded])[0]).toMatchObject({ label: 'Arturo Fuente Opus X Robusto' })
    expect(wallGroups([lower, cased, folded])[0]?.folded).toBeUndefined()
    // No one wrote it with capitals: the record's folded words, set in capitals for the eye.
    expect(wallGroups([lower, folded])[0]).toMatchObject({ label: 'arturo fuente opus x robusto', folded: true })
    expect(wallGroups([at(4, { cigarSaid: 'padron 1964 torpedo' }), at(5, { cigarSaid: 'padrón 1964', cigarFolded: true })])[0])
      .toMatchObject({ label: 'padrón 1964', folded: true })
    // Only a lowercase spelling: it is the heading, and it is marked folded too.
    expect(wallGroups([lower])[0]).toMatchObject({ label: 'arturo fuente opus x robusto', folded: true })
  })

  it('the search keeps only the cards that say every word', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [await smoke('Rain on the porch', PADRON), await smoke('After the wedding', OPUS)])
    const wall = await read(world, ['a.example'])
    expect(names(wallShown(wall.cards, { query: 'porch padrón' }))).toEqual(['Rain on the porch'])
  })
})

describe('what did not answer is said', () => {
  it('a domain that gave nothing and did not answer is named; one that answered with nothing is not', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [await smoke('One', PADRON)])
    await world.offer('b.example', key('2'), [])
    const asked: string[] = []
    const wall = await read(world, ['a.example', 'b.example', 'c.example'], { reach: async zone => { asked.push(zone); return zone === 'b.example' } })
    expect(names(wall.cards)).toEqual(['One'])
    // Only the quiet ones are asked; a domain that gave rows plainly answered.
    expect(asked.sort()).toEqual(['b.example', 'c.example'])
    expect(wall.unreached).toEqual(['c.example'])
  })

  it('every domain answering leaves no list at all', async () => {
    const world = hosts()
    await world.offer('a.example', key('1'), [])
    const wall = await read(world, ['a.example'], { reach: async () => true })
    expect(wall).toEqual({ cards: [], pools: 0 })
  })

  it('a page for posts that did not answer, or would not serve its Hide list, is named', async () => {
    const { source } = await postsPool([{ secret: generateSecretKey(), page: key('8'), title: 'At the lounge', label: 'Cy' }], { hide: [{ key: key('9') }], hiddenServed: false })
    const silent: OpenedSource = { ...source, page: 'https://quiet.example', read: { ...source.read, reached: false, rows: [] } }
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [source, silent], profileName: async () => null, ownHost: () => '' })
    expect(wall.cards).toEqual([])
    expect(wall.pools).toBe(2)
    expect([...(wall.unreached ?? [])].sort()).toEqual(['lounge.example', 'quiet.example'])
  })

  it('a read that fails as a whole says so', async () => {
    const wall = await readJournalWall({ zones: [] }, { posted: async () => [null as unknown as OpenedSource], profileName: async () => null, ownHost: () => '' })
    expect(wall).toEqual({ cards: [], pools: 0, failed: true })
  })
})

describe('the readers\' own bounds', () => {
  it('a key that lists more than one key may offer is not read at all', async () => {
    const world = hosts()
    const fine = await smoke('Within bounds', PADRON)
    await world.offer('a.example', key('1'), [fine])
    // A list one past the bound, named in a second key's index.
    const many = Array.from({ length: OFFERED_MAX_MEMBERS + 1 }, (_, at) => at.toString(16).padStart(64, '0'))
    world.keys.set('a.example', [key('1'), key('2')])
    world.roots.set(`a.example|${key('2')}`, { [offeredRootKey(JOURNAL_ENTRY_MEANING)]: await world.serve('a.example', offeredListBytes(JOURNAL_ENTRY_MEANING, many)) })
    const wall = await read(world, ['a.example'])
    expect(names(wall.cards)).toEqual(['Within bounds'])
  })

})
