// revolucionstyle.com/decor/scene/seams/post-press.ts
//
// SEAM (CT11): the stamp's press, answered. Owner: W2-17.
//
// THE STAMP ASKS ON THE BUS (artifacts/stamp/stamp-press.ts holds the whole
// protocol). A press of the participant's own is said, transient, on
// `journal:stamp:press`: `open` (the card was turned up), `post` (let the
// entry be read at a reach, and nowhere wider) or `take` (take back what was
// posted there). This seam is the only thing that answers, on
// `journal:stamp:news`, and every answer it ends a press with is a STANDING
// record: how the entry the scene stands at stands, whole.
//
// WHICH ENTRY. The tile the scene stands at (`stand`, called by the scene
// before a stage is made for it), named by its route joined with `/`. Every
// time it changes a standing record for it is sent at once, from what this
// device knows without asking anyone (whether the tile is lit, whether a room
// is joined, what this seam last learned about the room), so a record kept on
// the bus for another entry is replaced before the card can be read: `stand`
// answers once that record has been told, and the scene waits for it before
// it makes a stage. A press naming another entry is refused (`failed`, then
// the standing).
//
// THE REACHES (D-30), what a post means:
//   · published — the entry tile is LIT and every lit pool is published
//     (pools/pool-contributions.ts `publishLitPools`): the journal's own
//     contribution (journal/offer/) leaves its row in `journal:entry` on the
//     participant's home host, where the wall reads it. Whether the post went
//     is WHAT THE HOST HOLDS (below), never whether every pool went: another
//     pool failing leaves the journal's row where it went, and the press
//     answers posted. When the row did not go the light is put back, and if
//     any pool went meanwhile every lit pool is published again, so the host
//     holds what the lights say: nothing changed.
//   · circle — the entry is shared with the room this tab is joined to
//     (journal/circle/ `shareEntryWithCircle`), signed by the participant's
//     own key. Nothing is taken back before it is known the room can take
//     it (a room is joined, the tile holds an entry). Posting it to the
//     circle while it is published takes the published post back FIRST, so a
//     press never leaves an entry readable wider than the reach pressed; if
//     the room then refuses it, the published post is put back as it was.
//   · take — BACK TO ONLY ME, whatever reach it names (the stamp takes back
//     only when only me is chosen): the share with the room is taken back,
//     then the published post. If the second cannot be taken back the share
//     is made again, so nothing changed. A tile lit by a lit branch above it
//     cannot be taken back from here: that answers `failed`.
// Only me is where an entry posted nowhere stands: never `posted: 'me'`.
// Nothing is posted but by a press made now (D-19): the press is transient,
// and nothing here posts on its own.
//
// THE ANSWER IS WHAT THE HOST HOLDS (W3-R21). A light is kept twice
// (presentation/tiles/tile-public.ts): a read cache written at once, and a
// record in the `public:tiles` pool written behind it and not waited for. A
// Publish reads the POOL (pools/lit-tiles.ts). Lighting a tile and publishing
// in the same breath therefore published a hive whose pool did not hold the
// mark yet: `journal:entry` went without the row, the post was judged failed
// and the light put back, and the publish that followed read the pool with
// the first mark landed and its removal still on its way, and left the row on
// the host. The journal said "not posted" over an entry anyone could read
// (the second contact sheet: the two publishes carried 0 rows, then 1). So:
//   · `light` answers only once the pool a Publish reads says what was asked
//     (the tile's mark is there, or gone). Where it never does, the cache is
//     put back and the press fails with nothing sent.
//   · after each publish the participant's own signed index on the home host
//     is read back (`holds`): the entry is posted exactly when the pool that
//     index names lists the entry's row. How many rows a publish carried says
//     nothing of THIS entry once another entry is lit; it is believed only
//     where the host cannot be asked (no home host, no key, a host that does
//     not answer), and the host is asked once more where the two disagree.
//   · the host has the last word. A row the host still holds after the light
//     was put back is answered posted, and the tile is lit again; a take that
//     leaves the row there answers `failed`, still published. An entry the
//     host holds while its light is out (what the race left behind) is taken
//     off the host by a take, and before it is shared with a room.
//   · the standing says so too. When the card is turned up and after each
//     press, the home host is asked about an entry whose light is out; while
//     it holds the row the entry stands published, so "only you can read it"
//     is never said over a row anyone can read. A lit entry stands published
//     whatever the host holds: where it lacks the newest row it may hold an
//     older one. What a press learns of the host replaces what was learned
//     before it; a learning begun before a press is not kept.
//
// THE CIGAR ON THE SHEET. The sheet's first line is the cigar's name
// (journal/entry/journal-store.ts `readPage`; the humidor writes its cigar's
// name there, decor/kit/decor.ts `writeAspect`). When the stamp is pressed
// (its card turned up, or a post) the name is read by THE ONE PATH that
// chooses a cigar (journal/choices/cigar-chooser.ts `chose`, W3-R13), as it
// reads words written on the humidor's blank card: a cigar offered that the
// words name, else the words read as a cigar's own and kept as a record of
// the participant's (cigar/cigar-record.ts). The entry is set to name it, so
// the row offers it (`cigars:record`, cigar/shared/) and the wall joins the
// entry to everyone else's of that cigar. A name that names the cigar the
// entry has changes nothing; a cigar chosen with more than words on a sheet
// can say (its wrapper, where it was grown) is never replaced, and none is
// ever taken off an entry here. The words on the sheet are not touched: the
// sheet is kept when the pen is put down, which a press may follow at once,
// so the cigar is written only onto an entry nothing has kept for a moment,
// never onto one read before that keep landed. The namings of one entry run
// one after another, never side by side: the card turned up begins a naming
// behind its answer, and a post pressed straight after waits for it to land
// before its own reads the entry and before the row is made. Two side by
// side could each read the entry before the other's keep landed and, where
// they settle on different cigars (a catalog that answered between them),
// both keep: the later keep would change the entry after the post made its
// row, and the host would hold a row the entry no longer has. (Two that
// settle on the same cigar write once: the journal's store keeps nothing it
// already holds.) A shell that only reads writes nothing.
//
// THE ANSWERS ON THE SHEET. Once a post is published, the answers on the
// entry that are the participant's own words are offered to their words'
// shared lists on the home host (./choices.ts `share`), where another
// participant's drawer reads them. They go by the lists' own convention (a
// list record named in the participant's signed index, journal/choices/
// offer-choice.ts), which is what every reader of a word's answers reads:
// never a pool of their own beside the publish. After the press is answered,
// never for a room or for only me, and never without that press.
//
// THE COUNT. How many OTHER people wrote about this entry's cigar is read
// from the wall (journal/wall/wall-read.ts over the followed hosts) when the
// card is turned up and after each press, never at the scene's opening, so a
// room opens without asking any host. Other means not the participant: this
// entry's own card, every card by the same writer, and every card the wall
// marks as the participant's own (a `you` node) are left out, so two smokes
// of one cigar by one person count nobody. It follows the standing it
// amends, in a second standing record; the stamp shows it only above zero.
//
// WHAT A PUBLISH LEFT BEHIND (`left`, D-55). An entry's videos and voice
// notes are sent after its row, one file at a time, and one that does not go
// stops nothing: the entry is published, and the file is named in the
// publish's `left`, or in its `stayed` where it could not go from this
// device at all (pools/lights-contract.ts). Every publish of the journal's
// pool is heard here, the stamp's own and the pools bar's (said on the bus
// as `pools:published`, a last value), and what the last one left behind is
// kept. `left(entry)` answers which of an entry's clips those are, by their
// records, so the page can say under each that it did not go. A publish that
// did not reach the journal's pool says nothing of its clips, and what was
// known before stands.
//   · AFTER A RELOAD THE SITE IS ASKED. What a publish said is in the page's
//     memory and goes with the page, and a tab closed while a video was on
//     its way heard no answer at all. So where this visit has heard no
//     publish of the journal's pool, `left` asks the home host itself
//     whether it holds each file of a PUBLISHED entry (one question a file,
//     once a visit, never for an entry that is not published): the host has
//     the last word here as it has on the row. Where it cannot be asked,
//     nothing is said of a file.
//
// WHAT A ROOM IS NOT SENT (`roomLacks`, D-55). A room is sent an entry's row
// and what the row names to be read: its words, its answers, its pictures and
// each clip's record. A clip's media is never sent to a room. `roomLacks`
// answers the clips of an entry that is in the room this tab is joined to, so
// the page can say so once where they stand (journal/clips/clip-words.ts
// `clipsRoomSaid`); what the stamp and the room's own line say after a share
// is theirs.
//
// A ROW OF THE WALL IN THE ROOM (`offer`). Once the entry is posted, the
// cigar's pile from the wall lies in a corner of the room: up to three of the
// entries' own cards (journal/wall/wall-card.ts, the kit's card, each named
// in the one shape every entry card is, its face printing the day under the
// band that says the cigar), the newest on top and each under it fanned a
// little further, over the cigar's band with its name and how many entries
// and writers it has (counted only above zero). Where the wall has no pile
// for it, an entry PUBLISHED lies there alone on its own card: saying it is
// the first only where the wall was read whole and no one else wrote about
// the cigar, and saying no count at all where the wall could not be read
// whole (a source that did not answer, none to ask, a read that failed), so
// it never claims a first it could not see. An entry only shared with the
// room circle is on no wall: its pile lies there only where the wall has one
// for its cigar, never its own card alone. The wall is one gesture away. A
// card in the pile carries no still: it is a small card under others, and a
// still read from a host for a corner of the room is a cost the room does not
// take (the wall shows them). It lies in the first corner (bottom left, bottom right, top left)
// where it covers nothing else that is pressed or read (an artifact's
// handle, the way out, the writing box, a panel, the header), whole or, where
// only that fits, small (the pile alone, the rest said in its label); where
// no corner is free it waits out of sight rather than cover a thing to press.
// It is laid again whenever the surface is resized or what is on it moves.
// The pile is one handled object: a press, Enter or Space picks it up and
// opens the wall (`journal wall`, said on the bus as the queen says it). Its
// top card lifts under the pointer and the focus, the pile's shadow deepens,
// and nothing moves under reduced motion (the state still shows, at once).
// It is drawn in the look's roles only (look/journal-look.ts), and says only
// the wall's own words (journal/wall/words/), in the hive's language.

import { EffectBus, normalizeCell } from '@hypercomb/core'
import type { LightsPublished } from '../../../../pools/lights-contract.js'
import type { StampCircle, StampNews, StampPostReach } from '../../artifacts/stamp/stamp-press.js'
import type { CatalogCigar } from '../../../cigar/catalog-sources.js'
import type { JournalStore } from '../../../journal/entry/journal-store.js'
import {
  ENTRY_CARD, ENTRY_CARD_CSS, entryBand, entryCard, entryCardName, entryCigar, entryPaper, forTheEye, wallCountWords, wallWriterWords,
} from '../../../journal/wall/wall-card.js'
import type { WallCard, WallGroup } from '../../../journal/wall/wall-read.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import type { DecorAsk } from '../../kit/decor.js'
import { BAND_ROOT, makerBandStyle } from '../../kit/parts/band/band.js'
import { CARD_CLASS, cardSheet } from '../../kit/parts/card/card.js'
import { LIE } from '../../kit/parts/lie.js'
import { LOOK, RADIUS, SPACE, TOUCH_MIN_REM, focusRingCased, fontOf, lookVar, rem, type Look } from '../../look/journal-look.js'
import { PAPER_EDGE, lift } from '../../look/surfaces.js'
import { JOURNAL_FRAME_ID } from '../chrome/chrome-sheet.js'
import { sceneService, sceneSheet } from '../scene-host.js'
import { journalSubWordAt, journalSubWordEffect, type JournalSubWordAsked } from '../sub-words.js'

/** The stamp's word: the artifact whose press is answered here. */
const STAMP = 'stamp'
// The protocol's names, as artifacts/stamp/stamp-press.ts states them. Said
// here as words, not imported, so the scene never loads an artifact's code
// (D-38): the stamp is brought only through the registry.
const PRESS_EFFECT = 'journal:stamp:press'
const NEWS_EFFECT = 'journal:stamp:news'
/** The journal's pool, as journal/entry/journal-row.ts names it
 *  (`JOURNAL_ENTRY_MEANING`; the spec holds the two the same). Said here so
 *  the scene does not load the row's code to read a publish. */
const ENTRY_MEANING = 'journal:entry'
/** A publish of the lit pools, as pools/lights-contract.ts names it
 *  (`LIGHTS_PUBLISHED`; the spec holds the two the same). */
const PUBLISHED_EFFECT = 'pools:published'
/** The wall's sub-word, said as the queen says it. */
const WALL_WORD = 'wall'
/** How many cards of the pile lie in the room. */
const PILE_SHOWN = 3

// ── what it is asked and what it answers ───────────────────────────────

/** A press as it came over the bus, read; anything of the wrong shape is not one. */
interface Press {
  readonly stamp: string
  readonly seq: number
  readonly kind: 'open' | 'post' | 'take'
  readonly reach: 'me' | StampPostReach
  readonly entry: string | null
}

/** The entry's row, where the tile holds an entry this device can read.
 *  `clips`: its videos and voice notes, each record with the media it names;
 *  absent when it names none. */
export type PostPressRow =
  | { readonly ok: true; readonly sig: string; readonly journal: string; readonly clips?: readonly { readonly clip: string; readonly media: string }[] }
  | { readonly ok: false }

/** One card of the pile: what its name is made from (journal/wall/wall-card.ts
 *  `entryCardName`), and who wrote it in words already said. */
export interface PostPressCard {
  readonly sig: string
  /** The name its row came with; '' for none. */
  readonly name: string
  /** Its day, in seconds. */
  readonly when?: number
  /** Its cigar as the card writes it, '' for none. */
  readonly said?: string
  /** Who wrote it, in the wall's words. */
  readonly by: string
}

/** The cigar's pile on the wall, in words already said. */
export interface PostPressPile {
  /** The cigar's record signature: its band's print. '' where the entry names no cigar. */
  readonly cigar: string
  /** The cigar, as the wall heads its pile. */
  readonly label: string
  /** How many entries and writers, in the wall's words; where no one else
   *  wrote about the cigar, that the participant's is the first; '' for none. */
  readonly counts: string
  /** Newest first. */
  readonly cards: readonly PostPressCard[]
  /** The wall has no pile for it: the entry's own card lies alone. */
  readonly alone?: true
}

/** What a publish of every lit pool came to (pools/lights-contract.ts): the
 *  pools that went, each with how many members it holds now (zero: it was
 *  withdrawn) and what its members name that did not go with them (`left`).
 *  `ok` is true only when every pool went. */
export type PostPressPublished = Pick<LightsPublished, 'ok' | 'pools' | 'left' | 'stayed'>

/** What the wall says about the entry's cigar. */
export interface PostPressWall {
  /** People other than the participant who wrote about its cigar. */
  readonly others: number
  /** The cigar's pile; null only where the tile holds no entry. Where the wall
   *  has none, the entry's own card lies alone. */
  readonly pile: PostPressPile | null
}

/** Everything the seam does its work with. The hive's own stands in for any
 *  part a spec or a fixture leaves out. Each answers; none throws. */
export interface PostPressIo {
  /** A shell that only reads posts nothing. */
  visitor(): Promise<boolean>
  /** Whether the tile is lit: published, on its own or by a branch above it. */
  lit(route: readonly string[]): Promise<boolean>
  /** Light the tile or put its light out. False where it does not stand as
   *  asked after (a lit branch above it holds it). */
  light(route: readonly string[], on: boolean): Promise<boolean>
  /** Publish every lit pool, and say what went. */
  publish(): Promise<PostPressPublished>
  /** The row the tile offers: it holds an entry this device can read. */
  row(route: readonly string[]): Promise<PostPressRow>
  /** Where the room circle stands for this tab; null, not known. */
  circle(): Promise<StampCircle | null>
  /** Whether the tile's entry is in the room now: null where it could not be read. */
  inCircle(route: readonly string[]): Promise<boolean | null>
  /** Share the entry with the room, or take it back: true when it was done. */
  share(route: readonly string[], on: boolean): Promise<boolean>
  /** What the wall says about the entry's cigar. */
  wall(route: readonly string[], row: PostPressRow): Promise<PostPressWall>
  /** Whether the participant's home host offers the entry's row under their
   *  own key NOW: read from the host, never from this device. Null where it
   *  cannot be asked (no home host, no key, no entry here, a host that does
   *  not answer); the publish's own word then stands. */
  holds?(route: readonly string[]): Promise<boolean | null>
  /** Let the name on the sheet be the entry's cigar, where it names none. */
  nameCigar?(route: readonly string[]): Promise<void>
  /** Name the entry's cover on its tile before its row is made: the picture
   *  held for what it says now, else one taken now (seams/still.ts
   *  `sceneStill.cover`), waited for at most `STILL_PRESS_WAIT_MS`. A post
   *  that goes on without one posts a row with no cover. Asked on a post
   *  only, never by `holds` or `learn`: naming a cover changes the row. */
  cover?(route: readonly string[]): Promise<void>
  /** Offer the answers on the entry that are the participant's own words to
   *  their words' shared lists on the home host. */
  answers?(route: readonly string[]): Promise<void>
  /** Which of these files the participant's home host serves NOW, each asked
   *  for by its signature and never fetched. Null where it cannot be asked
   *  (no home host, a host that does not answer): nothing is then known. */
  siteHolds?(sigs: readonly string[]): Promise<readonly string[] | null>
}

export interface ScenePostPress {
  /** Whether a press was the stamp's: its meaning was already said on the
   *  bus and is answered here, so the scene does nothing else with it. */
  pressed(name: string, ask: DecorAsk): boolean
  /** The scene stands at this tile now ([] for none): a standing record for
   *  it is sent at once. Called before a stage is made for it, which waits
   *  for the answer: it resolves once the record has been told (or the
   *  scene has walked on meanwhile). Never rejects. */
  stand(at: readonly string[]): Promise<void>
  /** Whether an entry is published, as its own tile says. Never rejects. */
  lit(entry: readonly string[]): Promise<boolean>
  /** Publish an entry, in turn with the stamp's presses, as the stamp's own
   *  post does: true when the host holds it. Never rejects. */
  publish(entry: readonly string[]): Promise<boolean>
  /** Take an entry back from every reach it is posted at, in turn with the
   *  stamp's presses: true when it stands nowhere. Never rejects. */
  takeBack(entry: readonly string[]): Promise<boolean>
  /** The entry's videos and voice notes whose media is not on the site, each
   *  by its record's signature: the entry is published and the file did not
   *  go, as the last publish heard in this visit said; where none was heard
   *  (the page was loaded since), as the home host itself answers. Publishing
   *  again sends every one this device can send. Empty when all went, when
   *  the entry is not published, when it names none, or where nothing is
   *  known. Never rejects. */
  left(entry: readonly string[]): Promise<readonly string[]>
  /** The entry's videos and voice notes where the entry is shared with the
   *  room this tab is joined to, each by its record's signature: a room is
   *  never sent a clip's media. Empty when the entry is not in the room,
   *  when no room is joined, when it names none, or where it cannot be
   *  known. Never rejects. */
  roomLacks(entry: readonly string[]): Promise<readonly string[]>
  /** Lay the row of the wall on the room's surface, in the room's look. It
   *  shows once the entry is posted: the cigar's pile, or the entry's own card alone.
   *  Answers how to take it away. */
  offer(host: HTMLElement, look?: Look): () => void
  /** Be told how the entry stands each time it is said: the entry's route
   *  and the reach it stands posted at, null where nowhere. Answers the way
   *  to stop being told. */
  told(listener: (entry: readonly string[], posted: StampPostReach | null) => void): () => void
  /** Work with other means (a spec, a fixture); null puts the hive's own back. */
  using(io: Partial<PostPressIo> | null): void
  /** Every press said so far is answered, and what each left running after
   *  its answer has ended (what it learns of the room and the wall, the
   *  cigar it makes, the answers it offers). For a spec or a fixture: the
   *  room never waits for it. Never rejects. */
  settled(): Promise<void>
}

// ── the hive's own means ───────────────────────────────────────────────

type StoreShape = {
  getResourceResolvedLocal?(sig: string): Promise<Blob | null>
  getResourceLocal?(sig: string): Promise<Blob | null>
  getResource?(sig: string): Promise<Blob | null>
  /** Opens a pool and never creates it: what a Publish reads the lit marks with. */
  openPool?(meaning: string): Promise<object | null>
}

const STORE_KEY = '@hypercomb.social/Store'
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'
/** How long a light waits for the pool a Publish reads to say what was asked, and how often it looks. */
const MARK_WAIT_MS = 4_000
const MARK_LOOK_MS = 20
/** How long after a publish the host is asked once more, where its answer and
 *  the publish's own disagree: a host may answer a read a moment behind its
 *  last write. */
const HOLDS_AGAIN_MS = 400
/** No page of a pool's list is larger (pools/offered-pool.ts). */
const PAGE_MAX_BYTES = 64 * 1024
/** How long an entry must have stood unchanged before the cigar its sheet
 *  names is written onto it, and how many times that is looked for. */
const NAME_QUIET_MS = 120
const NAME_LOOKS = 4

const pause = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** Where a tile is lit: its page as a location, and its own name. */
const placeOf = (route: readonly string[]): { location: string; label: string } =>
  ({ location: `/${route.slice(0, -1).join('/')}`, label: route[route.length - 1] ?? '' })

const quietly = async <T,>(work: () => Promise<T>, otherwise: T): Promise<T> => {
  try { return await work() } catch { return otherwise }
}

/** A publish that could not be made at all: nothing went. */
const NOTHING_PUBLISHED: PostPressPublished = Object.freeze({ ok: false, pools: Object.freeze([]) })

/** A route as the lit marks fold it (pools/lit-tiles.ts). */
const folded = (route: readonly string[]): string[] => route.map(part => normalizeCell(part) || part)

/**
 * Wait until the pool a Publish reads (pools/lit-tiles.ts) says the tile is
 * lit as asked: its own mark is there (or a lit branch covers it), or no mark
 * covers it. The light's cache is written at once and its record behind it,
 * not waited for (presentation/tiles/tile-public.ts), so a publish made
 * before the record landed would publish without it. False when the pool
 * still says otherwise after MARK_WAIT_MS. True at once where there is no
 * pool to read: a Publish reads none there either.
 */
async function marked(route: readonly string[], on: boolean): Promise<boolean> {
  if (!sceneService<StoreShape>(STORE_KEY)?.openPool) return true
  const { litTiles } = await import('../../../../pools/lit-tiles.js')
  const at = folded(route)
  const covers = (tile: { readonly segments: readonly string[]; readonly branch: boolean }): boolean => {
    const mark = folded(tile.segments)
    return (tile.branch ? mark.length <= at.length : mark.length === at.length) && mark.every((part, index) => part === at[index])
  }
  const until = Date.now() + MARK_WAIT_MS
  for (;;) {
    if ((await litTiles()).some(covers) === on) return true
    if (Date.now() >= until) return false
    await pause(MARK_LOOK_MS)
  }
}

/** The participant's home host as a zone: the public host when one is named,
 *  else the home domain the hosts window names, as a Publish reads it
 *  (pools/pool-contributions.ts). '' where none is named or it takes no publish. */
async function homeHost(): Promise<string> {
  const sync = sceneService<{ publicHostDomain?(): string; ownHostDomain?(): string }>(HOST_SYNC_KEY)
  const named = sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || ''
  if (!named) return ''
  const { isPublishNode, zoneDoor } = await import('../../../../sharing/zone-door.js')
  const host = zoneDoor(named)
  return host && isPublishNode(host) ? host : ''
}

/** The bytes this device holds under a signature, through an envelope where the store follows one. Never a host. */
async function heldBytes(store: StoreShape, sig: string): Promise<Uint8Array | null> {
  const blob = store.getResourceResolvedLocal
    ? await store.getResourceResolvedLocal(sig)
    : await (store.getResourceLocal ? store.getResourceLocal(sig) : store.getResource?.(sig))
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}

/** How many people other than the participant wrote the cards of a cigar's
 *  pile: each writer once, leaving out this entry's own card, every card by
 *  its writer, and every card the wall marks as the participant's own. */
function othersAmong(cards: readonly WallCard[], row: { readonly sig: string; readonly journal: string }): number {
  const entry = (card: WallCard): boolean => card.sig === row.sig || card.journal === row.journal
  const writer = new Set(cards.filter(entry).map(card => card.writer.key).filter(Boolean))
  const yours = (card: WallCard): boolean =>
    entry(card) || writer.has(card.writer.key) || card.nodes.some(node => node.you === true)
  return new Set(cards.filter(card => !yours(card)).map(card => card.writer.key || card.sig)).size
}

/** What this device holds of an entry: its day, and the cigar it names by
 *  signature and in its record's words. Never a host. */
async function entryHere(journal: string): Promise<{ when?: number; cigar: string; said: string }> {
  const store = sceneService<StoreShape>(STORE_KEY)
  const bytes = store ? await heldBytes(store, journal) : null
  if (!store || !bytes) return { cigar: '', said: '' }
  const { parseJournalDocument } = await import('../../../journal/entry/journal-document.js')
  const read = await parseJournalDocument(bytes, journal)
  if (!read.ok) return { cigar: '', said: '' }
  const cigar = read.journal.cigar ?? ''
  if (!cigar) return { when: read.journal.when, cigar: '', said: '' }
  const [{ parseCigarRecord }, { cigarLine }] = await Promise.all([
    import('../../../cigar/cigar-record.js'),
    import('../../../journal/wall/wall-read.js'),
  ])
  const recordBytes = await heldBytes(store, cigar)
  const record = recordBytes ? await parseCigarRecord(recordBytes, cigar) : null
  return { when: read.journal.when, cigar, said: record?.ok ? cigarLine(record.record) : '' }
}

/** What the wall said of the entry's cigar: its pile there, if it has one,
 *  and whether the wall was read whole. Not whole (a read that failed, a
 *  source that did not answer, none to ask), it cannot say that no one else
 *  wrote about the cigar. */
export interface PostPressWallFound {
  readonly group?: WallGroup
  readonly whole: boolean
}

/**
 * The pile that lies in the room for a posted entry: the cigar's pile from
 * the wall, its cards named in the one shape every card is (journal/wall/
 * wall-card.ts); where the wall has none, the entry's own card alone under
 * its cigar's band. It says the entry is the first only where the wall was
 * read whole and no one else wrote about the cigar; read in part, it says
 * what it read and never a first. So the wall is always reachable from the
 * room by picking the pile up, and the pile never says what it could not see.
 */
function pileOf(row: { readonly sig: string; readonly journal: string }, here: { when?: number; cigar: string; said: string }, found: PostPressWallFound): PostPressWall {
  const say = journalWord
  const whole = found.whole
  const group = found.group
  if (group?.cards.length) {
    const others = othersAmong(group.cards, row)
    const counts = others > 0 || !whole
      ? [
        wallCountWords(say, 'journal.wall.count.entries', group.cards.length),
        wallCountWords(say, 'journal.wall.count.writers', group.writers),
      ].filter(Boolean).join(' · ')
      : say('journal.wall.pile.first')
    return {
      others,
      pile: {
        cigar: group.cigar,
        label: group.cigar ? forTheEye({ said: group.label, folded: group.folded === true }) || say('journal.wall.group.unspelled') : say('journal.wall.group.unnamed'),
        counts,
        cards: group.cards.slice(0, PILE_SHOWN).map(card => ({
          sig: card.sig,
          name: card.name,
          ...(card.when !== undefined ? { when: card.when } : {}),
          said: forTheEye(entryCigar(card, group)),
          by: wallWriterWords(say, card),
        })),
      },
    }
  }
  const cigar = forTheEye({ said: here.said, folded: true })
  return {
    others: 0,
    pile: {
      cigar: here.cigar,
      label: here.cigar ? cigar || say('journal.wall.group.unspelled') : say('journal.wall.group.unnamed'),
      counts: here.cigar && whole ? say('journal.wall.pile.first') : '',
      cards: [{ sig: row.sig, name: '', ...(here.when !== undefined ? { when: here.when } : {}), said: cigar, by: '' }],
      alone: true,
    },
  }
}

const HIVE: Required<PostPressIo> = {
  visitor: () => quietly(async () => (await import('../../../../sharing/behavior-enablement.js')).isPublishedVisitorShell()
    || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true, true),
  lit: route => quietly(async () => {
    const { isCellPublic } = await import('../../../../presentation/tiles/tile-public.js')
    const { location, label } = placeOf(route)
    return !!label && isCellPublic(location, label)
  }, false),
  light: (route, on) => quietly(async () => {
    const [{ isCellPublic, setCellPublic }, { LIGHTS_CHANGED }] = await Promise.all([
      import('../../../../presentation/tiles/tile-public.js'),
      import('../../../../pools/lights-contract.js'),
    ])
    const { location, label } = placeOf(route)
    if (!label) return false
    const put = (lit: boolean): void => {
      setCellPublic(location, label, lit)
      EffectBus.emit(LIGHTS_CHANGED, { cell: label, location, public: lit })
    }
    const was = isCellPublic(location, label)
    if (was !== on) {
      put(on)
      // A lit branch above it holds it lit: there is nothing to wait for.
      if (isCellPublic(location, label) !== on) return false
    }
    // The cache says so at once; the mark a Publish reads is written behind
    // it. The light has changed only once that pool says the same.
    if (await marked(route, on)) return true
    if (was !== on) put(was)
    return false
  }, false),
  publish: () => quietly(async () => {
    const [{ publishLitPools }, { LIGHTS_PUBLISHED }] = await Promise.all([
      import('../../../../pools/pool-contributions.js'),
      import('../../../../pools/lights-contract.js'),
    ])
    const published = await publishLitPools()
    // Said as the pools' own Publish says it, so every count of what is lit hears it.
    EffectBus.emit(LIGHTS_PUBLISHED, published)
    return published
  }, NOTHING_PUBLISHED),
  row: route => quietly(async () => {
    const { journalRowOfTile } = await import('../../../journal/offer/journal-offer.js')
    const made = await journalRowOfTile(route)
    if (!made.ok) return { ok: false }
    const clips = (made.clips ?? []).map(({ clip, media }) => ({ clip, media }))
    return { ok: true, sig: made.sig, journal: made.row.journal, ...(clips.length ? { clips } : {}) }
  }, { ok: false }),
  circle: () => quietly(async () => {
    const { journalCircleStanding } = await import('../../../journal/circle/journal-circle.js')
    const standing = journalCircleStanding()
    return standing.joined && standing.room ? { joined: true, room: standing.room } : { joined: false }
  }, null),
  inCircle: route => quietly(async () => {
    const { journalCirclePage, journalCircleStanding, readJournalCircle } = await import('../../../journal/circle/journal-circle.js')
    if (!journalCircleStanding().joined) return false
    const page = await journalCirclePage(route)
    if (!page) return null
    const read = await readJournalCircle()
    return read.cards.some(card => card.circle.you === true && card.circle.page === page)
  }, null),
  share: (route, on) => quietly(async () => {
    const { shareEntryWithCircle, takeEntryFromCircle } = await import('../../../journal/circle/journal-circle.js')
    return (await (on ? shareEntryWithCircle(route) : takeEntryFromCircle(route))).ok
  }, false),
  wall: (_route, row) => quietly(async (): Promise<PostPressWall> => {
    if (!row.ok) return { others: 0, pile: null }
    const here = await entryHere(row.journal)
    // The wall is read only for an entry that names a cigar: the rows that name none are no pile of its.
    let found: PostPressWallFound = { whole: true }
    if (here.cigar) {
      found = await quietly(async (): Promise<PostPressWallFound> => {
        const [{ followedZones, readSourcesOff, sourcesState }, wall] = await Promise.all([
          import('../../../../pools/pool-sources.js'),
          import('../../../journal/wall/wall-read.js'),
        ])
        const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
        const asked = wall.wallZones(sourcesState(zones, off, ''))
        const read = await wall.readJournalWall({ zones: asked })
        const group = wall.wallGroups(read.cards).find(one => one.cigar === here.cigar)
        // Nobody else is seen only where every source was asked and answered.
        const whole = !read.failed && !read.unreached?.length && (asked.length > 0 || read.pools > 0)
        return group ? { group, whole } : { whole }
      }, { whole: false })
    }
    return pileOf(row, here, found)
  }, { others: 0, pile: null }),
  holds: route => quietly(async (): Promise<boolean | null> => {
    const host = await homeHost()
    if (!host) return null
    const row = await HIVE.row(route)
    if (!row.ok) return null
    const [{ publisherKeyHex }, { fetchHiveIndex }, { OFFERED_PAGES_MAX, offeredPageOf, offeredRootKey }, { readEntryAtomAnswer }] = await Promise.all([
      import('../../../../sharing/key-list.client.js'),
      import('../../../../sharing/hive-pointer.js'),
      import('../../../../pools/offered-pool.js'),
      import('../../../../pools/open-entries.js'),
    ])
    const key = await publisherKeyHex({ known: true })
    if (!key) return null
    // The index as the host holds it now, never a copy read a while ago.
    const index = await fetchHiveIndex(host, key, undefined, { fresh: true })
    // No index there: the host holds nothing of this participant's.
    if (!index.ok) return index.reason === 'http' && index.status === 404 ? false : null
    let page = String(index.manifest.roots?.[offeredRootKey(ENTRY_MEANING)] ?? '').trim().toLowerCase()
    // The pool's list, page by page, each read from the host and kept only when it hashes to its name.
    for (let depth = 0; page && depth < OFFERED_PAGES_MAX; depth++) {
      const { bytes } = await readEntryAtomAnswer(host, page, PAGE_MAX_BYTES)
      const read = bytes ? offeredPageOf(bytes, ENTRY_MEANING) : null
      if (!read) return null
      if (read.members.includes(row.sig)) return true
      page = read.older ?? ''
    }
    return false
  }, null),
  cover: route => quietly(async () => {
    const { sceneStill, STILL_PRESS_WAIT_MS } = await import('./still.js')
    await sceneStill.cover(route, { within: STILL_PRESS_WAIT_MS })
  }, undefined),
  nameCigar: route => quietly(async () => {
    const { JOURNAL_STORE_KEY, readPage } = await import('../../../journal/entry/journal-store.js')
    const entries = sceneService<Pick<JournalStore, 'read' | 'keep'>>(JOURNAL_STORE_KEY)
    const store = sceneService<StoreShape>(STORE_KEY)
    if (!entries || !store) return
    const [{ parseCigarRecord }, { cigarChooser, cigarOfferWord }, { cigarNamed, cigarPicked }] = await Promise.all([
      import('../../../cigar/cigar-record.js'),
      import('../../../journal/choices/cigar-chooser.js'),
      import('../../../journal/choices/cigar-offer.js'),
    ])
    // THE ONE PATH reads the name, as it reads words written on the humidor's
    // blank card: a cigar offered that the words name, else the words read
    // as a cigar's own and kept as the participant's (W3-R13).
    const chooser = cigarChooser()
    type Entry = Awaited<ReturnType<JournalStore['read']>>
    /** The cigar the sheet's name gives the entry, kept here: null where its cigar stands as it is. */
    const owed = async (read: Entry): Promise<string | null> => {
      // Only a sheet this device holds: words that are not here yet name nothing.
      if (read.from !== 'journal' || !read.wordsHeld) return null
      const named = readPage(read.text).named
      if (!named) return null
      const present = read.journal.cigar
      if (present) {
        // A cigar this device cannot read stays as it is.
        const bytes = await heldBytes(store, present)
        const now = bytes ? await parseCigarRecord(bytes, present) : null
        if (!now?.ok) return null
        const cigar: CatalogCigar = { sig: present, record: now.record, sources: [], hosts: [] }
        // The name names the cigar the entry has (the humidor writes its
        // cigar's name there): nothing changes.
        if ((cigarPicked({ label: named }, [cigar], cigarOfferWord) ?? cigarNamed(named, [cigar])) === present) return null
        // A cigar chosen with more than words on a sheet can say (its wrapper,
        // where it was grown) is never replaced by them.
        if (now.record.wrapper !== undefined || now.record.origin !== undefined) return null
      }
      const sig = await chooser.chose({ label: named })
      return sig && sig !== present ? sig : null
    }
    // The sheet is kept when the pen is put down, and the press may come right
    // behind it. The cigar is written onto the entry as it stands once nothing
    // has kept it for a moment, never onto the one read before that keep
    // landed: that would put the older words back.
    let read = await entries.read(route)
    for (let look = 0; look < NAME_LOOKS; look++) {
      const cigar = await owed(read)
      if (!cigar) return
      await pause(NAME_QUIET_MS)
      const now = await entries.read(route)
      if (read.from === 'journal' && now.from === 'journal' && now.sig === read.sig) {
        // The fields alone: the words on the sheet stay as they are.
        await entries.keep(route, { fields: { ...now.journal, cigar } })
        return
      }
      read = now
    }
  }, undefined),
  answers: route => quietly(async () => {
    const host = await homeHost()
    if (!host) return
    const { JOURNAL_STORE_KEY } = await import('../../../journal/entry/journal-store.js')
    const read = await sceneService<Pick<JournalStore, 'read'>>(JOURNAL_STORE_KEY)?.read(route)
    if (read?.from !== 'journal' || !read.journal.aspects) return
    const { sceneChoices } = await import('./choices.js')
    await sceneChoices.share(read.journal.aspects, host)
  }, undefined),
  siteHolds: sigs => quietly(async (): Promise<readonly string[] | null> => {
    const host = await homeHost()
    if (!host) return null
    const [{ originOf }, { fetchWithDeadline }] = await Promise.all([
      import('../../../../sharing/zone-door.js'),
      import('../../../../sharing/bounded-fetch.js'),
    ])
    const origin = originOf(host)
    if (!origin) return null
    const held: string[] = []
    for (const sig of sigs) {
      // Asked for, never fetched: a video is megabytes, and the question is only whether it is there.
      const answer = await fetchWithDeadline(`${origin}/${sig}`, { method: 'HEAD', cache: 'no-store', credentials: 'omit' })
      // A page where a file should be is a site's answer for every address: it does not hold the file.
      if (answer.ok) { if (!(answer.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) held.push(sig) }
      // Anything but "not here" is a host that could not say.
      else if (answer.status !== 404 && answer.status !== 410) return null
    }
    return held
  }, null),
}

let io: Required<PostPressIo> = HIVE

/** What presses left running after their answers: learning, and offering. */
const running = new Set<Promise<void>>()

/** Do this after the press is answered, never holding the answer back. */
const later = (work: () => Promise<void>): void => {
  const run = Promise.resolve().then(work).catch(error => {
    console.warn('[journal-scene] what a press of the stamp left to do could not be done:', error)
  })
  running.add(run)
  void run.then(() => { running.delete(run) })
}

// ── where the entry stands ─────────────────────────────────────────────

/** The tile the scene stands at, and its key. */
let at: string[] = []
const keyOf = (route: readonly string[]): string | null => (route.length ? route.join('/') : null)

/** What was last learned, by entry: whether it is in the room, and the wall's word. */
const circled = new Map<string, boolean>()
const walls = new Map<string, PostPressWall>()
/** The entries the home host was last heard to hold. One whose light is out
 *  is published all the same while the host holds it (what a publish that
 *  raced its light left there), so the standing says so until a press takes
 *  it back. The host never makes a lit entry less than published: where it
 *  lacks the newest row it may hold an older one, which anyone can read. */
const onHost = new Set<string>()
/** The media the last publish of the journal's pool left behind, by
 *  signature: what did not go, and what could not go from this device. */
let leftBehind: ReadonlySet<string> = new Set()
/** Whether a publish of the journal's pool was heard in this visit. Until
 *  one is, nothing here knows what the site holds, and the site is asked. */
let publishKnown = false
/** What the home host answered of a file in this visit, while no publish was
 *  heard: whether it holds it. A file it could not answer for is not here. */
const onSite = new Map<string, boolean>()

/** Hear a publish of the lit pools: what the journal's pool left behind
 *  replaces what was known. One that did not reach that pool says nothing. */
function publishHeard(published: unknown): void {
  const pools = (published as { readonly pools?: unknown } | null | undefined)?.pools
  if (!Array.isArray(pools)) return
  const pool = (pools as readonly { readonly meaning?: unknown; readonly left?: unknown; readonly stayed?: unknown }[]).find(one => one?.meaning === ENTRY_MEANING)
  if (!pool) return
  const named = (list: unknown): string[] => Array.isArray(list) ? list.filter((sig): sig is string => typeof sig === 'string') : []
  leftBehind = new Set([...named(pool.left), ...named(pool.stayed)])
  publishKnown = true
  onSite.clear()
}

/** Publish every lit pool, and keep what it left behind. */
async function publishLit(): Promise<PostPressPublished> {
  const published = await io.publish()
  publishHeard(published)
  return published
}
/** How many presses that change where an entry stands were carried, by
 *  entry: what was learned before the latest of them is not kept. */
const changes = new Map<string, number>()
/** The posted reach last said, by entry. */
const said = new Map<string, StampPostReach | null>()

/** Presses are carried out one at a time, in order. */
let queue: Promise<void> = Promise.resolve()
let listening: (() => void) | null = null

/** How the entry at a route stands now, as a whole standing record. */
async function standingOf(route: readonly string[]): Promise<StampNews> {
  const entry = keyOf(route)
  if (!entry) return { posted: null, entry: null }
  const [lit, circle] = await Promise.all([io.lit(route), io.circle()])
  const inRoom = circle?.joined === true && circled.get(entry) === true
  // Published: lit, or held by the home host though its light is out.
  const posted: StampPostReach | null = lit || onHost.has(entry) ? 'published' : inRoom ? 'circle' : null
  said.set(entry, posted)
  const others = walls.get(entry)?.others ?? 0
  return {
    posted,
    entry,
    ...(others > 0 ? { others } : {}),
    circle,
  }
}

/** Who is told how the entry stands, each time it is said (`told`). */
const tellers = new Set<(entry: readonly string[], posted: StampPostReach | null) => void>()

const tell = (news: StampNews): void => {
  EffectBus.emit(NEWS_EFFECT, news)
  if (!news.entry) return
  const entry = news.entry.split('/')
  for (const listener of [...tellers]) {
    try { listener(entry, news.posted ?? null) } catch (error) { console.warn('[journal-scene] a listener to the stamp failed:', error) }
  }
}

/** Say how the entry stands, as the answer to a press when one is given. */
async function answer(route: readonly string[], press?: Press, failed = false): Promise<void> {
  const standing = await standingOf(route)
  // The scene may have walked elsewhere meanwhile: the record is for where it stands.
  if (keyOf(route) !== keyOf(at)) return
  tell({ ...standing, ...(press ? { stamp: press.stamp, seq: press.seq } : {}), ...(failed ? { failed: true } : {}) })
  paint()
}

/** Whether the home host holds the row of an entry whose light is out: null
 *  where it cannot say, and for a lit entry, which is published whatever
 *  version of it the host holds. A host that says it holds the row is asked
 *  once more, a moment later, and believed only when it says so again. */
async function heldInTheDark(route: readonly string[]): Promise<boolean | null> {
  if (await io.lit(route)) return null
  const first = await io.holds(route)
  if (first !== true) return first
  await pause(HOLDS_AGAIN_MS)
  return (await io.holds(route)) === true ? true : null
}

/** Remember what the home host said of an entry's row. */
const heard = (entry: string | null, held: boolean | null): void => {
  if (!entry || held === null) return
  if (held) onHost.add(entry)
  else onHost.delete(entry)
}

/** Learn what is not known without asking a host (the room, the wall, what
 *  the home host holds), then say the standing again. What a press carried
 *  meanwhile knows better: a learning begun before it is not kept. */
async function learn(route: readonly string[]): Promise<void> {
  const entry = keyOf(route)
  if (!entry) return
  const since = changes.get(entry) ?? 0
  const [inRoom, wall, held] = await Promise.all([
    io.inCircle(route),
    io.row(route).then(row => io.wall(route, row)),
    heldInTheDark(route),
  ])
  if ((changes.get(entry) ?? 0) !== since) return
  if (inRoom !== null) circled.set(entry, inRoom)
  walls.set(entry, wall)
  heard(entry, held)
  if (keyOf(at) === entry) await answer(route)
}

const read = (payload: unknown): Press | null => {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  const kind = p['kind'], reach = p['reach'], entry = p['entry']
  if (typeof p['stamp'] !== 'string' || !Number.isInteger(p['seq'])) return null
  if (kind !== 'open' && kind !== 'post' && kind !== 'take') return null
  if (reach !== 'me' && reach !== 'circle' && reach !== 'published') return null
  if (entry !== null && typeof entry !== 'string') return null
  return { stamp: p['stamp'], seq: p['seq'] as number, kind, reach, entry }
}

/** The publish's own word for the journal's pool: it went holding a row
 *  (`posting`), or was published at all, the row left out (taking back). It
 *  says nothing of WHICH rows went, so it stands only where the host cannot
 *  be asked (`went`). */
const journalWent = (published: PostPressPublished, posting: boolean): boolean =>
  published.pools.some(pool => pool.meaning === ENTRY_MEANING && (!posting || pool.count > 0))

/** Ask the home host whether it holds the entry's row, while a press is
 *  carried, and remember its answer: the standing that ends the press says
 *  what the host said last, never what it said before the press. */
async function hostHolds(route: readonly string[]): Promise<boolean | null> {
  const held = await io.holds(route)
  heard(keyOf(route), held)
  return held
}

/**
 * Whether a publish did what the press asked of THIS entry: the host holds
 * its row now (`posting`), or holds it no longer. The host's own answer, read
 * back after the publish; the publish's word only where the host cannot be
 * asked. Where the two disagree the host is asked once more, a moment later.
 */
async function went(route: readonly string[], published: PostPressPublished, posting: boolean): Promise<boolean> {
  const word = journalWent(published, posting)
  let held = await hostHolds(route)
  if (held === null) return word
  if ((held === posting) !== word) {
    await pause(HOLDS_AGAIN_MS)
    held = (await hostHolds(route)) ?? held
  }
  return held === posting
}

/** Put the tile's light as it was, and where any pool went meanwhile publish
 *  every lit pool again, so what the host holds is what the lights say. */
async function lightBack(route: readonly string[], on: boolean, published: PostPressPublished): Promise<void> {
  await io.light(route, on)
  if (published.pools.length) await publishLit()
}

/** Light the tile and publish: true when the host now holds the entry's row.
 *  Otherwise the light is put back and nothing changed; and where the host
 *  holds the row after all, the tile is lit again and the post stands. */
async function publishEntry(route: readonly string[]): Promise<boolean> {
  const was = await io.lit(route)
  if (!was && !(await io.light(route, true))) return false
  const published = await publishLit()
  if (await went(route, published, true)) return true
  if (was) return false
  await lightBack(route, false, published)
  // The host has the last word: a row it holds once the light is back out is
  // a post that went, and the tile says so.
  if ((await hostHolds(route)) !== true) return false
  await io.light(route, true)
  return true
}

/** Put the tile's light out and publish: true when the host no longer holds
 *  the entry's row. Otherwise the light is put back and nothing changed. An
 *  entry whose light is out already is taken off the host where the host
 *  holds it all the same. */
async function unpublishEntry(route: readonly string[]): Promise<boolean> {
  if (!(await io.lit(route))) {
    // Never lit, as far as the host says or can say: nothing to take back.
    if ((await hostHolds(route)) !== true) return true
    // Publishing what the lights say takes its row off the host.
    return went(route, await publishLit(), false)
  }
  if (!(await io.light(route, false))) return false
  const published = await publishLit()
  if (await went(route, published, false)) return true
  await lightBack(route, true, published)
  return false
}

/** Share the entry with the room or take it back, and remember it. */
async function shareEntry(route: readonly string[], on: boolean): Promise<boolean> {
  const done = await io.share(route, on)
  if (done) circled.set(route.join('/'), on)
  return done
}

/** The naming of each entry's cigar under way, by entry: the last one asked (`named`). */
const naming = new Map<string, Promise<void>>()

/** Let the name on the sheet be the entry's cigar: once any naming of the
 *  same entry under way has landed, never beside it. Never rejects. */
function named(route: readonly string[]): Promise<void> {
  const entry = keyOf(route)
  if (!entry) return Promise.resolve()
  const mine = (naming.get(entry) ?? Promise.resolve())
    .then(() => io.nameCigar(route))
    .catch(error => { console.warn('[journal-scene] the name on the sheet could not be made the entry\'s cigar:', error) })
  naming.set(entry, mine)
  void mine.then(() => { if (naming.get(entry) === mine) naming.delete(entry) })
  return mine
}

/** Post the entry at a reach: whatever is wider is taken back first, and
 *  only once the reach is known to take it. */
async function post(route: readonly string[], reach: StampPostReach): Promise<boolean> {
  // The name on the sheet is the entry's cigar before its row is made: after
  // the naming the card's turning up began, never beside it.
  await named(route)
  // Its cover is named before its row is made, so the row carries it (W3-R08).
  await io.cover(route)
  if (!(await io.row(route)).ok) return false
  if (reach === 'published') return publishEntry(route)
  // The room must be there to take it before anything wider is taken back.
  if ((await io.circle())?.joined !== true) return false
  const was = await io.lit(route)
  // Wider than the room: a published post, and a row the host holds though its light is out.
  if ((was || (await hostHolds(route)) === true) && !(await unpublishEntry(route))) return false
  if (await shareEntry(route, true)) return true
  // The room refused it: the published post is put back, so nothing changed.
  if (was) await publishEntry(route)
  return false
}

/** Back to only me, whatever reach the press names: the share with the room
 *  is taken back, then the published post. Where the second cannot be taken
 *  back the share is made again, so nothing changed. */
async function take(route: readonly string[]): Promise<boolean> {
  const key = route.join('/')
  const joined = (await io.circle())?.joined === true
  const shared = joined && (circled.get(key) ?? (await io.inCircle(route)) === true)
  if (shared && !(await shareEntry(route, false))) return false
  if (await unpublishEntry(route)) return true
  if (shared) await shareEntry(route, true)
  return false
}

async function carry(press: Press): Promise<void> {
  const route = [...at]
  const entry = keyOf(route)
  if (press.kind === 'open') {
    await answer(route, press)
    // The name on the sheet makes the entry's cigar (a shell that only reads
    // writes nothing), and the wall is then read by it.
    later(async () => {
      if (!(await io.visitor())) await named(route)
      await learn(route)
    })
    return
  }
  // A press for another entry, or with none to stand at, changes nothing.
  if (!entry || (press.entry !== null && press.entry !== entry) || press.reach === 'me') {
    tell({ stamp: press.stamp, seq: press.seq, failed: true })
    await answer(route)
    return
  }
  tell({ stamp: press.stamp, seq: press.seq, busy: true })
  // What was learned of it before stands no longer: the press asks again.
  changes.set(entry, (changes.get(entry) ?? 0) + 1)
  onHost.delete(entry)
  const done = !(await io.visitor()) && (press.kind === 'post' ? await post(route, press.reach) : await take(route))
  await answer(route, press, !done)
  later(() => learn(route))
  // A published post offers the answers on the sheet that are the
  // participant's own words, once the press is answered.
  if (done && press.kind === 'post' && press.reach === 'published') later(() => io.answers(route))
}

function listen(): void {
  if (listening) return
  const presses = EffectBus.on<unknown>(PRESS_EFFECT, payload => {
    const press = read(payload)
    if (!press) return
    queue = queue.then(() => carry(press)).catch(error => { console.warn('[journal-scene] a press of the stamp could not be answered:', error) })
  })
  // The pools bar publishes too: its word, and the last one said before the room opened.
  // (Held by name, never a bare call at the start of a line: scripts/prepare.ts reads such a
  // line as a module that must load at boot, and this seam loads only with the scene.)
  const publishes = EffectBus.on<unknown>(PUBLISHED_EFFECT, publishHeard)
  listening = () => { presses(); publishes() }
}

// ── the row of the wall in the room ────────────────────────────────────

const ROW = 'hc-journal-scene-wall-row'

/** The corners the pile may lie in, in the order they are tried: beside the
 *  desk's near edge first, then across from it, then above. The top right is
 *  the way out's. */
const CORNERS = ['bottom-left', 'bottom-right', 'top-left'] as const
/** How large it lies: whole (the pile with the cigar and its counts under
 *  it), or small (the pile alone, the rest said in its label). */
const FITS = ['full', 'small'] as const

/** The pile in the room, and what it does while it is there. */
interface Laid {
  readonly host: HTMLElement
  readonly row: HTMLButtonElement
  /** Lay it again once what is on the surface has moved. */
  readonly again: () => void
}
let room: Laid | null = null

/** How far each card under the top one is fanned from it, per card down. */
const FAN = { turn: -3, across: 0.3, up: -0.2 } as const

/** The pile's look: the cards are the kit's (`cardSheet`) laid as the
 *  entry's paper (`ENTRY_CARD_CSS`: not handled one by one, the cigar's words
 *  kept for a reader under the band), the band the band part's
 *  (`makerBandStyle`); this says only how they lie together in a corner of
 *  the room, in the room's look. */
function rowSheet(look: Look): string {
  const scope = `#${JOURNAL_FRAME_ID} .${ROW}`
  const edge = (side: 'top' | 'bottom' | 'left' | 'right', by: number): string => `${side}:calc(${rem(by)} + env(safe-area-inset-${side},0px))`
  return [
    ENTRY_CARD_CSS,
    `${scope}{position:absolute;z-index:4;display:grid;justify-items:center;width:${rem(15)};max-width:calc(100% - ${rem(SPACE.xl * 2)});`
      + `min-height:${rem(TOUCH_MIN_REM)};padding:${rem(SPACE.sm)};margin:0;border:0;background:none;`
      + `color:${lookVar('inkPlain')};font:${fontOf('caption')};text-align:start;cursor:pointer;-webkit-tap-highlight-color:transparent}`,
    `${scope}[hidden],${scope}[data-fit="none"]{display:none}`,
    // Where it lies: a corner with nothing to press under it (`place`).
    `${scope},${scope}[data-corner="bottom-left"]{${edge('left', SPACE.xl)};${edge('bottom', SPACE.xl)};top:auto;right:auto}`,
    `${scope}[data-corner="bottom-right"]{${edge('right', SPACE.xl)};${edge('bottom', SPACE.xl)};top:auto;left:auto}`,
    `${scope}[data-corner="top-left"]{${edge('left', SPACE.xl)};${edge('top', SPACE.xl)};bottom:auto;right:auto}`,
    `${scope}[data-fit="small"]{width:${rem(8.5)};padding:${rem(SPACE.xs)}}`,
    `${scope}[data-fit="small"][data-corner="bottom-left"]{${edge('left', SPACE.md)};${edge('bottom', SPACE.md)}}`,
    `${scope}[data-fit="small"][data-corner="bottom-right"]{${edge('right', SPACE.md)};${edge('bottom', SPACE.md)}}`,
    `${scope}[data-fit="small"][data-corner="top-left"]{${edge('left', SPACE.md)};${edge('top', SPACE.md)}}`,
    `${scope}:focus{outline:none}`,
    `${scope}:focus-visible{${focusRingCased(look)};border-radius:${RADIUS.card}}`,
    // The cards lie in one place, the newest on top (laid last), each under it fanned a little further.
    `${scope} .${ROW}-pile{display:grid;width:100%;padding:${rem(SPACE.sm)} ${rem(SPACE.sm)} 0}`,
    `${scope} .${ROW}-card{grid-area:1/1;display:flex;width:100%;transform-origin:20% 80%;`
      + `rotate:calc(var(--fan,0) * ${FAN.turn}deg);translate:calc(var(--fan,0) * ${rem(FAN.across)}) calc(var(--fan,0) * ${rem(FAN.up)})}`,
    `${scope}:hover .${ROW}-card,${scope}:focus-visible .${ROW}-card{box-shadow:${PAPER_EDGE},${lift('lifted')}}`,
    // The pile picked up: its top card rises, still lying as it lay. Where motion is not welcome the shadow alone says so.
    `@media (prefers-reduced-motion: no-preference){${scope}:hover .${ROW}-card:last-child,${scope}:focus-visible .${ROW}-card:last-child{--hc-rise:${rem(-SPACE.sm)}}}`,
    // The cigar's band across the foot of the pile, its name and counts on the cartouche.
    `${scope} .${ROW}-band{position:relative;z-index:4;width:calc(100% + ${rem(SPACE.md)});margin-top:${rem(-SPACE.md)}}`,
    // In a corner of the room the band is told smaller than on the wall: the cigar's name in a line or two, not a placard.
    `${scope} .${ROW}-band .${BAND_ROOT}-name{font-size:${rem(1)};line-height:1.2}`,
    `${scope}[data-fit="small"] .${ROW}-band{display:none}`,
    // Small, each card is its day alone: who wrote it and the name they gave it are said in the pile's label.
    `${scope}[data-fit="small"] .${ROW}-card :is(.${CARD_CLASS}-note,.${ENTRY_CARD}-own){display:none}`,
    `@media (prefers-reduced-motion: reduce){${scope} .${ROW}-card{transition:none}}`,
    makerBandStyle(),
  ].join('\n')
}

/** Everything else on the surface that is pressed (each artifact's handle,
 *  the way out, the writing box, a card, a panel) or read (the header):
 *  the pile never lies over any of it. */
function inTheWay(host: HTMLElement, row: HTMLElement): DOMRect[] {
  const out: DOMRect[] = []
  for (const element of host.querySelectorAll<HTMLElement>('button,[role="button"],[role="dialog"],[role="listbox"],textarea,input,h1')) {
    if (element === row || row.contains(element) || element.closest('[hidden]')) continue
    const style = getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden' || /inset\(50%/.test(style.clipPath)) continue
    const box = element.getBoundingClientRect()
    if (box.width > 1 && box.height > 1) out.push(box)
  }
  return out
}

const meets = (a: DOMRect, b: DOMRect): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Lay the pile in the first corner, whole or small, where it lies over
 *  nothing else that is pressed or read, and inside the surface. Where there
 *  is none, it waits out of sight rather than cover a thing to press: the
 *  wall is still `journal wall`. */
function place(laid: Laid): void {
  const { host, row } = laid
  if (row.hidden || !host.isConnected) return
  const around = host.getBoundingClientRect()
  const others = inTheWay(host, row)
  row.style.visibility = 'hidden'
  try {
    for (const fit of FITS) {
      for (const corner of CORNERS) {
        row.dataset['fit'] = fit
        row.dataset['corner'] = corner
        const box = row.getBoundingClientRect()
        const inside = box.left >= around.left && box.top >= around.top && box.right <= around.right && box.bottom <= around.bottom
        if (inside && !others.some(other => meets(box, other))) return
      }
    }
    row.dataset['fit'] = 'none'
  } finally {
    row.style.visibility = ''
  }
}

/** The pile to lay for an entry, as the wall last said it: a published
 *  entry's, its own card alone included; an entry only in the room circle is
 *  on no wall, so only the cigar's pile there, never its own card alone. */
function pileFor(entry: string | null): PostPressPile | null {
  if (!entry) return null
  const reach = said.get(entry)
  const pile = walls.get(entry)?.pile ?? null
  if (!pile) return null
  return reach === 'published' || (reach === 'circle' && !pile.alone) ? pile : null
}

/** Lay the pile as the wall last said it, when the entry is posted; hide it otherwise. */
function paint(): void {
  if (!room) return
  const pile = pileFor(keyOf(at))
  const { row } = room
  row.replaceChildren()
  if (!pile || !pile.cards.length) { row.hidden = true; return }
  // The pile is one press: its cards are the entries' cards laid as paper in it, their words said in its label.
  const stack = document.createElement('span')
  stack.className = `${ROW}-pile`
  stack.setAttribute('aria-hidden', 'true')
  const shown = pile.cards.slice(0, PILE_SHOWN)
  for (let index = shown.length - 1; index >= 0; index--) {
    const one = shown[index]!
    // Under the band that says the cigar, each card's face prints its day.
    const card = entryPaper(entryCard({ sig: one.sig, name: one.name, when: one.when }, {
      say: journalWord, cigar: { said: one.said ?? '', folded: false }, size: 'small', lieRange: LIE.pile, by: one.by, banded: true,
    }))
    card.classList.add(`${ROW}-card`)
    card.style.setProperty('--fan', String(index))
    stack.append(card)
  }
  row.append(stack, entryBand(journalWord, { cigar: pile.cigar, label: pile.label }, pile.counts, 'span', `${ROW}-band`))
  const top = shown[0]!
  const topName = entryCardName(journalWord, { name: top.name, when: top.when }, top.said ?? '')
  row.setAttribute('aria-label', [pile.label, pile.counts, [topName, top.by].filter(Boolean).join(', ')].filter(Boolean).join('. '))
  row.hidden = false
  place(room)
  room.again()
}

/** Pick the pile up: the wall opens, as `journal wall` opens it. */
function openWall(): void {
  const asked: JournalSubWordAsked = { word: WALL_WORD, segments: [...at], rest: '', at: journalSubWordAt() }
  EffectBus.emit(journalSubWordEffect(WALL_WORD), asked)
}

// ── the seam ───────────────────────────────────────────────────────────

export const scenePostPress: ScenePostPress = {
  pressed: (name, ask) => name === STAMP && ask === 'use',

  stand(route) {
    listen()
    at = [...route]
    return answer(at).catch(error => { console.warn('[journal-scene] how the entry stands could not be told:', error) })
  },

  offer(host, look = LOOK) {
    cardSheet(host)
    sceneSheet(host, 'wall-row', rowSheet(look))
    const row = document.createElement('button')
    row.type = 'button'
    row.className = ROW
    row.hidden = true
    row.dataset['corner'] = CORNERS[0]
    row.dataset['fit'] = FITS[0]
    row.addEventListener('click', () => openWall())
    host.append(row)
    // What is on the surface settles over its first frames, and moves when
    // the surface is resized or a panel opens: the pile is laid again each
    // time, once a frame at most. Its own changes are not listened to.
    let pending: (() => void) | null = null
    const again = (): void => {
      if (pending || row.hidden) return
      const run = (): void => { pending = null; if (room === mine) place(mine) }
      if (typeof requestAnimationFrame === 'function') {
        const frame = requestAnimationFrame(run)
        pending = () => cancelAnimationFrame(frame)
      } else {
        const timer = setTimeout(run, 16)
        pending = () => clearTimeout(timer)
      }
    }
    const mine: Laid = { host, row, again }
    room = mine
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => again()) : null
    sizes?.observe(host)
    const moves = typeof MutationObserver === 'function'
      ? new MutationObserver(records => { if (records.some(record => !row.contains(record.target))) again() })
      : null
    moves?.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'hidden', 'class'] })
    paint()
    // A posted entry the room opens on has its pile read now; an unposted one asks no host.
    const entry = keyOf(at)
    if (entry && !walls.has(entry)) {
      const route = [...at]
      void standingOf(route).then(standing => { if (standing.posted) void learn(route) })
    }
    return () => {
      pending?.()
      pending = null
      sizes?.disconnect()
      moves?.disconnect()
      row.remove()
      if (room === mine) room = null
    }
  },

  lit: entry => io.lit(entry).catch(() => false),

  publish(entry) {
    const route = [...entry], key = route.join('/')
    const done = queue.then(async () => {
      if (await io.visitor()) return false
      changes.set(key, (changes.get(key) ?? 0) + 1)
      const posted = await post(route, 'published')
      if (posted) later(() => io.answers(route))
      return posted
    }).catch(() => false)
    queue = done.then(() => undefined)
    return done
  },

  takeBack(entry) {
    const route = [...entry], key = route.join('/')
    const done = queue.then(async () => {
      if (await io.visitor()) return true
      if (!(await io.lit(route)) && circled.get(key) !== true) return true
      changes.set(key, (changes.get(key) ?? 0) + 1)
      return take(route)
    }).catch(() => false)
    queue = done.then(() => undefined)
    return done
  },

  async left(entry) {
    listen()
    try {
      const route = [...entry]
      // What a publish heard in this visit said stands: it tried every lit entry's files.
      if (publishKnown && !leftBehind.size) return []
      const row = await io.row(route).catch((): PostPressRow => ({ ok: false }))
      const clips = row.ok ? row.clips ?? [] : []
      if (!clips.length) return []
      if (publishKnown) return clips.filter(one => leftBehind.has(one.media)).map(one => one.clip)
      // None heard: what the page knew went with the page. The site is asked, and only of an entry that is published.
      const key = keyOf(route)
      if (!(await io.lit(route).catch(() => false)) && !(key && onHost.has(key))) return []
      const unasked = [...new Set(clips.map(one => one.media).filter(media => !onSite.has(media)))]
      if (unasked.length) {
        const held = await io.siteHolds(unasked).catch(() => null)
        // A publish heard meanwhile knows better than an answer begun before it.
        if (publishKnown) return clips.filter(one => leftBehind.has(one.media)).map(one => one.clip)
        if (held) { const there = new Set(held); for (const media of unasked) onSite.set(media, there.has(media)) }
      }
      return clips.filter(one => onSite.get(one.media) === false).map(one => one.clip)
    } catch { return [] }
  },

  async roomLacks(entry) {
    try {
      const route = [...entry]
      const row = await io.row(route).catch((): PostPressRow => ({ ok: false }))
      const clips = row.ok ? row.clips ?? [] : []
      if (!clips.length) return []
      if ((await io.circle().catch(() => null))?.joined !== true) return []
      // What a press here did is known; anything else is read from the room.
      const shared = circled.get(route.join('/')) ?? (await io.inCircle(route).catch(() => null)) === true
      return shared ? clips.map(one => one.clip) : []
    } catch { return [] }
  },

  told(listener) {
    tellers.add(listener)
    return () => { tellers.delete(listener) }
  },

  using(next) {
    io = next ? { ...HIVE, ...next } : HIVE
  },

  async settled() {
    // The presses in turn, then what they left running, until neither grew meanwhile.
    for (;;) {
      const turn = queue
      await turn
      await Promise.all([...running])
      if (turn === queue && !running.size) return
    }
  },
}
