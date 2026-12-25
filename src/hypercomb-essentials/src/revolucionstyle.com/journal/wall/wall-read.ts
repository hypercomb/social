// revolucionstyle.com/journal/wall/wall-read.ts
//
// EVERYONE'S ENTRIES IN ONE PLACE (W1-10, documentation/cigar-journal-master-plan.md 9.2).
//
// The wall is a READER. It is the union of what the sources the participant
// chose offer of the table `journal:entry` (journal/entry/journal-row.ts), the
// same table on every host, one row per signature (T9, M3):
//
//   OFFERED  each followed domain that is switched on, through the offered-pool
//            reader (pools/offered-pool.ts `readOfferedPools`): the keys its
//            ledger and its listing name, each key's signed index, each key's
//            list, each member verified by its bytes. A row is there only
//            because its writer put it in their list on Publish.
//   POSTED   each pool this device opened for posts (pools/open-entries-leader.ts
//            `readOpenedSources`), as an honest reader draws it: the pool's Hide
//            list applied (pools/open-entries.ts `foldEntryMembers`), and nothing
//            at all when the list is named and cannot be read. A posted member's
//            content is a words-only entry; it is the same row a room entry of
//            that smoke would be (`journalRowOfPost`).
//
// WHAT NEVER REACHES THE WALL. An entry starts "only me" (D-19) and is posted
// only by a deliberate press, so the wall never looks at the participant's own
// store or tiles: a row that is in nobody's offered list and in no pool is not
// on the wall, wherever its bytes happen to be held, a host's backup included.
// A source switched off on the domain shelf is not asked; a node switched off
// there (a guest, a poster) is not shown (`wallShown`). A row the pool's leader
// hid is not drawn.
//
// GROUPED BY CIGAR. Each row's entry document is read for its cigar, by the
// cigar record's signature (CT5): two people who smoked the same cigar name the
// same record, wherever they are hosted. The groups are joined the way every
// other list of values is merged across hosts (sharing/need-feeds.ts
// `mergeFeeds`): one feed per host, one value per row, the cigar's signature as
// the value and the writer as who gave it, so a group knows how many people and
// hosts it rests on. A row whose entry or cigar could not be read stands in the
// group of entries that name no cigar, never dropped.
//
// WHO WROTE IT. The writer's name is the profile their own key's signed index
// names (sharing/profile.ts `readProfile`, believed only when it verifies), on
// the host the row came from. Without one, a poster's typed name is said as
// typed and never as proof, and a domain's row says the domain.
//
// WHAT DID NOT ANSWER. A domain that gave nothing is asked once whether it
// answered at all, and a page for posts that did not answer (or named a Hide
// list it would not serve) is noted: the read says which, so the wall can say
// what is missing instead of inviting the reader to post on a wall that only
// looks empty. A read that fails as a whole says so (`failed`).
//
// Every read is bounded in time, size and count by the readers it stands on;
// the bounds are theirs (`OFFERED_*`, `ENTRY_LIMITS`, `JOURNAL_ROW_LIMITS`),
// never a number here. Nothing is kept, nothing registers, nothing throws.

import { SignatureService, get } from '@hypercomb/core'
import { readOfferedPools, type OfferedReadIo } from '../../../pools/offered-pool.js'
import { entryRowNode, isHidden, type EntryRow } from '../../../pools/open-entries.js'
import type { OpenedSource } from '../../../pools/open-entries-leader.js'
import type { SourcesState } from '../../../pools/lights-contract.js'
import { poolNodeKey, poolNodeTitle, uniquePoolNodes, type PoolNode } from '../../../pools/pool-node.js'
import { readBodyCapped } from '../../../pools/bounded-body.js'
import { HOST_CONCURRENCY, fetchWithDeadline, isSlowHost, mapBounded } from '../../../sharing/bounded-fetch.js'
import { mergeFeeds, type Feed, type FeedValue } from '../../../sharing/need-feeds.js'
import { originOf, zoneDoor } from '../../../sharing/zone-door.js'
import { CIGAR_RECORD_LIMITS, parseCigarRecord, type CigarWords } from '../../cigar/cigar-record.js'
import { JOURNAL_LIMITS, parseJournalDocument, type JournalPostDocument } from '../entry/journal-document.js'
import { JOURNAL_ENTRY_MEANING, JOURNAL_ROW_LIMITS, journalRowOfPost, parseJournalRow } from '../entry/journal-row.js'
import { valueKey } from '../choices/choice-list.js'
import { foldValue } from '../../cigar/cigar-words.js'
import { FLAVOUR_STARTER, FLAVOUR_WORD, flavourOf } from '../../wheel/flavor-data.js'

const SIG = /^[0-9a-f]{64}$/
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'

// ── shapes ──────────────────────────────────────────────────────────────────

/** Who wrote a row: the key that offered or signed it, where their index is read, and what they are called. */
export interface WallWriter {
  /** The key: a publisher's on a domain, a guest's, or a poster's. */
  readonly key: string
  /** The host the row came from: where the key's signed index is asked for its profile. */
  readonly host: string
  /** The name the key's own profile gives, verified. */
  readonly name?: string
  /** What a poster typed as their name: what someone typed, never proof. */
  readonly typed?: string
  /** True when only a domain stands behind the row (its publisher), not a person. */
  readonly domain?: true
}

/** A row drawn from a pool this device opened: what the leader's Hide acts on. */
export interface WallPosted {
  /** H: the pool. */
  readonly pool: string
  /** The host the leader's index is kept on. */
  readonly host: string
  /** The page the pool's code opens: where readers read its Hide list. */
  readonly page: string
  /** The poster's key and the page of theirs this row stands for: one line of the Hide list. */
  readonly signer: string
  readonly line: string
  /** The post as its writer sent it: no host serves its document. */
  readonly said?: JournalPostDocument
}

/** One row on the wall: a smoke someone offered. */
export interface WallCard {
  /** The row's signature: its key in the table. */
  readonly sig: string
  /** The entry's title. */
  readonly name: string
  /** The entry document, by signature. */
  readonly journal: string
  /** The picture the row offers, by signature. A still, once stills land. */
  readonly cover?: string
  /** The cigar record's signature: the group the row stands in. '' when no cigar is known. */
  readonly cigar: string
  /** The cigar as written (a post) or as its record spells it. */
  readonly cigarSaid?: string
  /** True when `cigarSaid` is the record's folded words (lowercase, as the join keeps them), not a person's spelling. */
  readonly cigarFolded?: true
  /** The smoke's time, whole seconds. */
  readonly when?: number
  readonly writer: WallWriter
  /** Every node it came from, the first named. */
  readonly nodes: readonly PoolNode[]
  /** Every host that offered it, or the page it was posted to. */
  readonly hosts: readonly string[]
  /** Present when it was drawn from a pool this device opened. */
  readonly posted?: WallPosted
  /** What it tasted of: the entry's flavours as it keeps them (the wheel's ids, or words as written), in its order. Left out for none. */
  readonly flavours?: readonly string[]
}

/** One cigar's rows. */
export interface WallGroup {
  /** The cigar record's signature; '' for the rows that name no cigar. */
  readonly cigar: string
  /** The cigar as a person wrote it with capitals, else as its record folds it, else as a person wrote it in lowercase (`groupLabel`). */
  readonly label: string
  /** True when the label is all in lowercase (a record's folded words, or a person's): a reader may set it in capitals, the words stay as they are. */
  readonly folded?: true
  /** Newest first. */
  readonly cards: readonly WallCard[]
  /** People who wrote about it: the writers' keys, once each. */
  readonly writers: number
  /** Hosts its rows came from. */
  readonly hosts: number
}

/** What the wall reads with. Every part optional: the hive's own stands in for any left out. */
export interface WallIo {
  /** How the offered pools are read (pools/offered-pool.ts). */
  readonly offered?: OfferedReadIo
  /** Bytes a host serves under a signature, no larger than `limit`, or null. Believed only when they hash to it. */
  atom?(host: string, sig: string, limit: number): Promise<Uint8Array | null>
  /** The profile name a key's own signed index names on a host, verified, or null. */
  profileName?(host: string, pubkey: string): Promise<string | null>
  /** The pools this device opened for posts, read as a reader reads them. */
  posted?(): Promise<readonly OpenedSource[]>
  /** The participant's own named host, '' for none: their own rows are marked `you`. */
  ownHost?(): string
  /** The participant's own key, '' for none: their own posts are marked `you`. */
  ownKey?(): string
  /**
   * Whether a domain that gave the wall nothing answered at all. Asked only of
   * a domain with no row on the wall. A reader that brings its own offered
   * reader (`offered`) knows its own hosts, so each is taken as answering
   * unless this is given too.
   */
  reach?(zone: string): Promise<boolean>
}

/** What the wall asks: the domains that are switched on. The posted pools are always asked, unless `posted` is false. */
export interface WallSources {
  readonly zones: readonly string[]
  /** False on a shell that only reads: a visitor has no pools of its own. */
  readonly posted?: boolean
}

export interface WallRead {
  readonly cards: readonly WallCard[]
  /** How many pools for posts were read, whether or not they drew a row. */
  readonly pools: number
  /** The domains and the pages for posts that did not answer, as zones, once each. Absent when every one did. */
  readonly unreached?: readonly string[]
  /** The read itself failed: nothing on the wall can be trusted to be all there is. */
  readonly failed?: true
}

// ── the live parts ──────────────────────────────────────────────────────────

const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const signatureOf = (bytes: Uint8Array): Promise<string> => SignatureService.sign(exact(bytes))

/** `/<sig>`, then the legacy `/content/<sig>`, at the host's own origin. */
const liveAtom = async (host: string, sig: string, limit: number): Promise<Uint8Array | null> => {
  const origin = originOf(host)
  if (!origin) return null
  for (const path of [`/${sig}`, `/content/${sig}`]) {
    try {
      const response = await fetchWithDeadline(`${origin}${path}`, { credentials: 'omit' })
      if (!response.ok) continue
      if ((response.headers?.get?.('content-type') ?? '').toLowerCase().includes('text/html')) continue
      const bytes = await readBodyCapped(response, limit)
      if (bytes?.byteLength) return bytes
    } catch { /* the other spelling, then nothing */ }
  }
  return null
}

/** The profile a key's own index names, through the profile word's own reader. Loaded only when asked. */
const liveProfileName = async (host: string, pubkey: string): Promise<string | null> => {
  try {
    const [{ readProfile }, { liveDeps }] = await Promise.all([import('../../../sharing/profile.js'), import('../../../sharing/profile-live.js')])
    const read = await readProfile(host, pubkey, liveDeps())
    return read.state === 'ok' ? read.profile.fields.name ?? null : null
  } catch { return null }
}

const livePosted = async (): Promise<readonly OpenedSource[]> => {
  try {
    const { readOpenedSources } = await import('../../../pools/open-entries-leader.js')
    return await readOpenedSources()
  } catch { return [] }
}

/**
 * Did a domain answer at all? A host whose last ask ran out of time did not.
 * Otherwise one opaque ask of its root: any answer, even a refusal, is an
 * answer; only a network failure or the deadline is not.
 */
const liveReach = async (zone: string): Promise<boolean> => {
  if (isSlowHost(zone)) return false
  const origin = originOf(zone)
  if (!origin) return false
  try {
    await fetchWithDeadline(`${origin}/`, { method: 'HEAD', mode: 'no-cors', credentials: 'omit', cache: 'no-store' })
    return true
  } catch { return false }
}

const liveOwnHost = (): string => {
  try {
    const sync = get<{ publicHostDomain?(): string; ownHostDomain?(): string }>(HOST_SYNC_KEY)
    return zoneDoor(sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || '')
  } catch { return '' }
}

// ── reading ─────────────────────────────────────────────────────────────────

/** The bytes named `sig`, from the first of `hosts` that serves bytes hashing to it. */
async function heldBy(hosts: readonly string[], sig: string, limit: number, atom: NonNullable<WallIo['atom']>): Promise<Uint8Array | null> {
  for (const host of hosts) {
    const bytes = await atom(host, sig, limit).catch(() => null)
    if (bytes && bytes.byteLength <= limit && await signatureOf(bytes) === sig) return bytes
  }
  return null
}

/** A cigar's words as one line: brand, line and vitola, in the order a person says them. A record's folded words read with spaces. */
export function cigarLine(words: Partial<CigarWords> | undefined): string {
  if (!words) return ''
  return [words.brand, words.line, words.vitola]
    .map(word => String(word ?? '').replace(/-/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
}

/** What an offered row's entry says beside the row: its time and its cigar. Absent parts were not read. */
async function entryOf(
  journal: string,
  hosts: readonly string[],
  atom: NonNullable<WallIo['atom']>,
): Promise<{ when?: number; cigar: string; cigarSaid?: string; cigarFolded?: true; flavours?: readonly string[] }> {
  const bytes = await heldBy(hosts, journal, JOURNAL_LIMITS.documentBytes, atom)
  const read = bytes ? await parseJournalDocument(bytes, journal) : null
  if (!read?.ok) return { cigar: '' }
  const tasted = flavoursOf(read.journal.aspects)
  const flavours = tasted.length ? { flavours: tasted } : {}
  const cigar = read.journal.cigar ?? ''
  if (!cigar) return { when: read.journal.when, cigar: '', ...flavours }
  const recordBytes = await heldBy(hosts, cigar, CIGAR_RECORD_LIMITS.bytes, atom)
  const record = recordBytes ? await parseCigarRecord(recordBytes, cigar) : null
  const said = record?.ok ? cigarLine(record.record) : ''
  return { when: read.journal.when, cigar, ...(said ? { cigarSaid: said, cigarFolded: true as const } : {}), ...flavours }
}

/**
 * What an entry tasted of: the answers under the wheel's word (`flavour`,
 * however the entry spelled the word), as it keeps them, each once by the
 * wheel's own key, in its order. Empty for none.
 */
export function flavoursOf(aspects: Readonly<Record<string, readonly string[]>> | undefined): string[] {
  const wheel = foldValue(FLAVOUR_WORD)
  const out: string[] = []
  const seen = new Set<string>()
  for (const [word, answers] of Object.entries(aspects ?? {})) {
    if (foldValue(word) !== wheel || !Array.isArray(answers)) continue
    for (const answer of answers) {
      const key = typeof answer === 'string' ? valueKey(FLAVOUR_STARTER, answer) : ''
      if (!key || seen.has(key)) continue
      seen.add(key)
      out.push(answer)
    }
  }
  return out
}

/** A card's entry whole, from the hosts that offered it, every part believed
 *  only when it hashes to its name. Null where no host serves its document.
 *  `clips`: the videos and voice notes it names, by place, each the signature
 *  of its record (journal/clips/); absent when it names none. Nothing of a
 *  clip is fetched here: its record is read when it is drawn, its media only
 *  when someone asks for it. An entry posted as words names none. */
export async function readWallEntry(
  card: Pick<WallCard, 'journal' | 'hosts' | 'posted'>, io: Pick<WallIo, 'atom'> = {},
): Promise<{
  readonly said: Omit<JournalPostDocument, 'salt'>
  readonly photos: readonly string[]
  readonly clips?: Readonly<Record<string, readonly string[]>>
} | null> {
  if (card.posted?.said) return { said: card.posted.said, photos: [] }
  const atom = io.atom ?? liveAtom
  const bytes = await heldBy(card.hosts, card.journal, JOURNAL_LIMITS.documentBytes, atom)
  const read = bytes ? await parseJournalDocument(bytes, card.journal) : null
  if (!read?.ok) return null
  const { when, words, aspects, ratings, setting, minutes, photos, clips } = read.journal
  const written = words ? await heldBy(card.hosts, words, JOURNAL_LIMITS.text * 4, atom) : null
  if (words && !written) return null
  return {
    said: {
      when, ...(written ? { words: { text: new TextDecoder().decode(written) } } : {}), ...(aspects ? { aspects } : {}),
      ...(ratings ? { ratings } : {}), ...(setting ? { setting } : {}), ...(minutes ? { minutes } : {}),
    },
    photos: photos ?? [],
    ...(clips ? { clips } : {}),
  }
}

/** One row from a pool this device opened, as a card. Null for a member that is not a journal post. */
async function postedCard(row: EntryRow, source: OpenedSource, ownKey: string): Promise<WallCard | null> {
  const made = await journalRowOfPost({ title: row.title, content: row.content })
  if (!made.ok) return null
  const page = zoneDoor(source.page) || source.page
  const said = cigarLine(made.entry.said.cigar)
  const tasted = flavoursOf(made.entry.journal.aspects)
  return {
    sig: made.sig,
    name: made.row.name,
    journal: made.row.journal,
    cigar: made.entry.journal.cigar ?? '',
    ...(said ? { cigarSaid: said } : {}),
    when: made.entry.journal.when,
    ...(tasted.length ? { flavours: tasted } : {}),
    writer: { key: row.signer, host: page, ...(row.label ? { typed: row.label } : {}) },
    nodes: [entryRowNode(row, ownKey)],
    hosts: [page],
    posted: { pool: source.pool, host: source.host, page: source.page, signer: row.signer, line: row.page, said: made.entry.said },
  }
}

/**
 * Read the wall: every row of `journal:entry` the switched-on domains offer,
 * and every row drawn from the pools this device opened for posts, one card
 * per row signature with every node it came from. Each offered row's entry is
 * read for its time and cigar; then each writer's profile name. Never throws:
 * a source that cannot be read gives nothing, and is named in `unreached`.
 */
export async function readJournalWall(sources: WallSources, io: WallIo = {}): Promise<WallRead> {
  try {
    const atom = io.atom ?? io.offered?.atom ?? liveAtom
    const own = zoneDoor((io.ownHost ?? liveOwnHost)() || '')
    const ownKey = String(io.ownKey?.() ?? '').toLowerCase()
    const found = new Map<string, WallCard>()
    const unreached = new Set<string>()

    const zones = [...new Set((Array.isArray(sources?.zones) ? sources.zones : []).map(zone => zoneDoor(zone)).filter(Boolean))]
    if (zones.length) {
      const members = await readOfferedPools(zones, JOURNAL_ENTRY_MEANING, {
        ...(io.offered ? { io: io.offered } : {}),
        maxMemberBytes: JOURNAL_ROW_LIMITS.bytes,
      }).catch(() => [])
      const rows = await mapBounded(members, HOST_CONCURRENCY, async member => {
        const parsed = await parseJournalRow(member.bytes, member.sig)
        if (!parsed.ok) return null
        const entry = await entryOf(parsed.row.journal, member.hosts, atom)
        const first = member.offers[0] ?? { host: member.host, pubkey: member.pubkey }
        // A guest's row is theirs, under the domain that hosts them; every other row is the domain's.
        const nodes = member.offers.map((by): PoolNode => by.guest
          ? { kind: 'participant', id: by.pubkey, host: by.host }
          : { kind: 'domain', id: by.host, ...(own && by.host === own ? { you: true } : {}) })
        const card: WallCard = {
          sig: parsed.sig,
          name: parsed.row.name,
          journal: parsed.row.journal,
          ...(parsed.row.cover ? { cover: parsed.row.cover } : {}),
          ...entry,
          writer: { key: first.pubkey, host: first.host, ...(first.guest ? {} : { domain: true as const }) },
          nodes: uniquePoolNodes(nodes),
          hosts: [...member.hosts],
        }
        return card
      })
      for (const card of rows) if (card) found.set(card.sig, card)
      // A domain that gave nothing either offers nothing or did not answer: only the second is said.
      const gave = new Set(members.flatMap(member => member.hosts))
      const quiet = zones.filter(zone => !gave.has(zone))
      const reach = io.reach ?? (io.offered ? async () => true : liveReach)
      const answered = await mapBounded(quiet, HOST_CONCURRENCY, zone => reach(zone))
      quiet.forEach((zone, at) => { if (answered[at] !== true) unreached.add(zone) })
    }

    let pools = 0
    if (sources?.posted !== false) {
      const opened = await (io.posted ?? livePosted)().catch(() => [] as readonly OpenedSource[])
      for (const source of opened) {
        if (source.meaning !== JOURNAL_ENTRY_MEANING) continue
        pools++
        const read = source.read
        // The page did not answer, or named a Hide list it would not serve: what it holds is missing, and that is said.
        if (!read?.reached || read.why === 'hidden-unread') unreached.add(zoneDoor(source.page) || source.page)
        // A reader never draws around a Hide list it could not read, nor from a pool the host no longer keeps.
        if (!read?.reached || read.why || (read.state !== 'open' && read.state !== 'closed')) continue
        if (read.hidden.named && !read.hidden.list) continue
        for (const row of read.rows) {
          if (isHidden(read.hidden.list, row.signer, row.page)) continue
          const card = await postedCard(row, source, ownKey)
          if (!card) continue
          const held = found.get(card.sig)
          // One row from two sources: what it tasted of is the zone's, or the pool's where the zone's host served no document.
          const tasted = held?.flavours?.length ? {} : card.flavours?.length ? { flavours: card.flavours } : {}
          found.set(card.sig, held
            ? { ...held, ...tasted, nodes: uniquePoolNodes([...held.nodes, ...card.nodes]), hosts: [...new Set([...held.hosts, ...card.hosts])], posted: card.posted ?? held.posted }
            : card)
        }
      }
    }

    const cards = [...found.values()]
    const named = await namesOf(cards, io.profileName ?? liveProfileName)
    return { cards: cards.map(card => named(card)), pools, ...(unreached.size ? { unreached: [...unreached] } : {}) }
  } catch {
    return { cards: [], pools: 0, failed: true }
  }
}

/** Each writer's profile name, asked once per key and host, a few at a time. */
async function namesOf(cards: readonly WallCard[], profileName: NonNullable<WallIo['profileName']>): Promise<(card: WallCard) => WallCard> {
  const asked = [...new Map(cards
    .filter(card => SIG.test(card.writer.key) && card.writer.host)
    .map(card => [`${card.writer.host} ${card.writer.key}`, card.writer] as const)).values()]
  const answers = await mapBounded(asked, HOST_CONCURRENCY, writer => profileName(writer.host, writer.key))
  const names = new Map<string, string>()
  asked.forEach((writer, at) => {
    const name = oneLine(answers[at])
    if (name) names.set(`${writer.host} ${writer.key}`, name)
  })
  return card => {
    const name = names.get(`${card.writer.host} ${card.writer.key}`)
    return name ? { ...card, writer: { ...card.writer, name } } : card
  }
}

const oneLine = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim() : ''

// ── what the shelf says ─────────────────────────────────────────────────────

/** The domains the shelf says are on, as zones, once each, in its order. */
export function wallZones(state: SourcesState | undefined): string[] {
  const zones = Array.isArray(state?.zones) ? state.zones : []
  return [...new Set(zones.map(zone => zoneDoor(zone)).filter(Boolean))]
}

/** The nodes the shelf shows and has switched off, by `poolNodeKey`. Empty when it carries no nodes. */
export function wallOffKeys(state: SourcesState | undefined): Set<string> {
  const all = Array.isArray(state?.allNodes) ? state.allNodes : []
  const on = new Set((Array.isArray(state?.nodes) ? state.nodes : []).map(poolNodeKey))
  const offZones = new Set((Array.isArray(state?.all) ? state.all : []).map(zone => zoneDoor(zone)))
  for (const zone of wallZones(state)) offZones.delete(zone)
  const off = new Set(all.map(poolNodeKey).filter(key => !on.has(key)))
  for (const zone of offZones) if (zone) off.add(poolNodeKey({ kind: 'domain', id: zone }))
  return off
}

/** The shelf's search: lowercase words, every one of which a card must say. */
const wordsOf = (query: string | undefined): string[] => String(query ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean)

/** What a card says, for the search: its name, its cigar, its writer, where it came from, and what it tasted of in the reader's language. */
const saidBy = (card: WallCard): string =>
  [card.name, card.cigarSaid ?? '', card.writer.name ?? '', card.writer.typed ?? '', ...card.nodes.map(poolNodeTitle),
    ...(card.flavours ?? []).map(one => flavourOf(one).label)].join('\n').toLocaleLowerCase()

/**
 * The cards the wall shows: none whose every node is switched off (a guest or
 * poster turned off on the shelf, or a domain that is off), and with a search,
 * only those that say every word; with flavours chosen on the wheel (the
 * wall's filter), only those that tasted of every one. A domain that is off
 * was never asked; this is the second gate, for the nodes that are not
 * domains. Pure.
 */
export function wallShown(
  cards: readonly WallCard[],
  options: { off?: ReadonlySet<string>; query?: string; flavours?: readonly string[] } = {},
): WallCard[] {
  const off = options.off ?? new Set<string>()
  const wanted = wordsOf(options.query)
  // The wheel's filter: a card shows when it tasted of EVERY flavour chosen
  // on the wheel (as every word searched for must be said), each read by the
  // wheel's own key, so an id and the words it reads as are one flavour.
  const tastes = [...new Set((options.flavours ?? []).map(one => valueKey(FLAVOUR_STARTER, one)).filter(Boolean))]
  return cards.filter(card => {
    if (card.nodes.length && card.nodes.every(node => off.has(poolNodeKey(node)))) return false
    if (tastes.length) {
      const tasted = new Set((card.flavours ?? []).map(one => valueKey(FLAVOUR_STARTER, one)))
      if (!tastes.every(one => tasted.has(one))) return false
    }
    if (!wanted.length) return true
    const said = saidBy(card)
    return wanted.every(word => said.includes(word))
  })
}

/** Newest first; a card with no time after those with one; then by name, then by signature: one order for every reader. */
const byNewest = (a: WallCard, b: WallCard): number =>
  (b.when ?? -1) - (a.when ?? -1) || a.name.localeCompare(b.name) || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0)

/**
 * What a group is headed with. A post keeps the cigar as a person wrote it; a
 * record holds only its folded words. So: the first person's spelling that has
 * capitals in it; else the record's folded words; else a person's spelling all
 * in lowercase. Either of the last two is marked folded, so a reader may set it
 * in capitals for the eye while the words stay as they are: no one who typed
 * in lowercase first decides how the heading looks to everyone.
 */
function groupLabel(rows: readonly WallCard[]): { text: string; folded: boolean } {
  const lower = (text: string): boolean => text === text.toLocaleLowerCase()
  const person = rows.find(card => card.cigarSaid && !card.cigarFolded && !lower(card.cigarSaid))
  if (person?.cigarSaid) return { text: person.cigarSaid, folded: false }
  const said = rows.find(card => card.cigarSaid && card.cigarFolded) ?? rows.find(card => card.cigarSaid)
  return said?.cigarSaid ? { text: said.cigarSaid, folded: true } : { text: '', folded: false }
}

/**
 * The cards as one group per cigar record signature, joined across hosts as
 * every merged list is (`mergeFeeds`): a feed per host, a value per row (the
 * cigar's signature, given by its writer). Groups run by how many people wrote
 * about the cigar, then how many hosts, then how many entries, then the newest;
 * the rows that name no cigar come last. Pure.
 */
export function wallGroups(cards: readonly WallCard[]): WallGroup[] {
  const byHost = new Map<string, FeedValue[]>()
  for (const card of cards) {
    if (!card.cigar) continue
    for (const host of card.hosts.length ? card.hosts : ['']) {
      const values = byHost.get(host) ?? []
      values.push({ text: card.cigar, by: card.writer.key, via: 'offer' })
      byHost.set(host, values)
    }
  }
  const feeds: Feed[] = [...byHost].map(([host, values]) => ({ host, state: 'answered', values, publishers: new Set(values.map(value => value.by)).size, ms: 0 }))
  const groups: WallGroup[] = mergeFeeds(feeds).map(merged => {
    const rows = cards.filter(card => card.cigar === merged.text).sort(byNewest)
    const label = groupLabel(rows)
    return { cigar: merged.text, label: label.text, ...(label.folded ? { folded: true as const } : {}), cards: rows, writers: merged.by.length, hosts: merged.hosts.filter(Boolean).length }
  }).filter(group => group.cards.length > 0)
  groups.sort((a, b) =>
    b.writers - a.writers || b.hosts - a.hosts || b.cards.length - a.cards.length
    || (b.cards[0]?.when ?? -1) - (a.cards[0]?.when ?? -1) || a.label.localeCompare(b.label) || (a.cigar < b.cigar ? -1 : 1))
  const unnamed = cards.filter(card => !card.cigar).sort(byNewest)
  if (unnamed.length) {
    groups.push({
      cigar: '', label: '', cards: unnamed,
      writers: new Set(unnamed.map(card => card.writer.key)).size,
      hosts: new Set(unnamed.flatMap(card => card.hosts).filter(Boolean)).size,
    })
  }
  return groups
}

/**
 * How many rows each source offers of the table, for the shelf's chips
 * (`SOURCES_COUNTED`): a domain by its zone, any other node by `poolNodeKey`.
 * Only counts above zero are said. Pure.
 */
export function wallCounts(cards: readonly WallCard[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const card of cards) {
    for (const node of card.nodes) {
      const key = node.kind === 'domain' ? node.id : poolNodeKey(node)
      counts[key] = (counts[key] ?? 0) + 1
    }
  }
  return counts
}

/** The people the wall found (guests of a domain, posters to a pool), for the shelf to carry as chips that switch. Pure. */
export function wallPeople(cards: readonly WallCard[]): PoolNode[] {
  return uniquePoolNodes(cards.flatMap(card => card.nodes).filter(node => node.kind === 'participant'))
}
