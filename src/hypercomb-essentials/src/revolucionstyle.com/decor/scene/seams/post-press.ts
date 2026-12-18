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
//     is whether THAT pool went, never whether every pool did: another pool
//     failing leaves the journal's row where it went, and the press answers
//     posted. When the journal's pool did not go the light is put back, and
//     if any other pool went meanwhile every lit pool is published again, so
//     the host holds what the lights say: nothing changed.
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
// THE COUNT. How many OTHER people wrote about this entry's cigar is read
// from the wall (journal/wall/wall-read.ts over the followed hosts) when the
// card is turned up and after each press, never at the scene's opening, so a
// room opens without asking any host. Other means not the participant: this
// entry's own card, every card by the same writer, and every card the wall
// marks as the participant's own (a `you` node) are left out, so two smokes
// of one cigar by one person count nobody. It follows the standing it
// amends, in a second standing record; the stamp shows it only above zero.
//
// A ROW OF THE WALL IN THE ROOM (`offer`). Once the entry is posted, the
// cigar's pile from the wall lies in a corner of the room: up to three cards,
// the newest on top and each under it turned a little further, over the
// cigar's name and how many entries and writers it has (counted only above
// zero). It lies in the first corner (bottom left, bottom right, top left)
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

import { EffectBus } from '@hypercomb/core'
import type { LightsPublished } from '../../../../pools/lights-contract.js'
import type { StampCircle, StampNews, StampPostReach } from '../../artifacts/stamp/stamp-press.js'
import type { WallCard } from '../../../journal/wall/wall-read.js'
import type { DecorAsk } from '../../kit/decor.js'
import { EASE, LOOK, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, easeCss, elevation, focusRingCased, fontOf, lookVar, rem, type Look } from '../../look/journal-look.js'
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

/** The entry's row, where the tile holds an entry this device can read. */
export type PostPressRow =
  | { readonly ok: true; readonly sig: string; readonly journal: string }
  | { readonly ok: false }

/** One card of the pile, in words already said. */
export interface PostPressCard {
  readonly sig: string
  readonly name: string
  /** Who wrote it, in the wall's words. */
  readonly by: string
}

/** The cigar's pile on the wall, in words already said. */
export interface PostPressPile {
  /** The cigar, as the wall heads its pile. */
  readonly label: string
  /** How many entries and writers, in the wall's words; '' for none. */
  readonly counts: string
  /** Newest first. */
  readonly cards: readonly PostPressCard[]
}

/** What a publish of every lit pool came to (pools/lights-contract.ts): the
 *  pools that went, each with how many members it holds now (zero: it was
 *  withdrawn). `ok` is true only when every pool went. */
export type PostPressPublished = Pick<LightsPublished, 'ok' | 'pools'>

/** What the wall says about the entry's cigar. */
export interface PostPressWall {
  /** People other than the participant who wrote about its cigar. */
  readonly others: number
  /** The cigar's pile; null where the entry names no cigar or the wall has none. */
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
  /** Lay the row of the wall on the room's surface, in the room's look. It
   *  shows once the entry is posted and the wall has its cigar's pile.
   *  Answers how to take it away. */
  offer(host: HTMLElement, look?: Look): () => void
  /** Work with other means (a spec, a fixture); null puts the hive's own back. */
  using(io: Partial<PostPressIo> | null): void
}

// ── the hive's own means ───────────────────────────────────────────────

type StoreShape = {
  getResourceResolvedLocal?(sig: string): Promise<Blob | null>
  getResourceLocal?(sig: string): Promise<Blob | null>
  getResource?(sig: string): Promise<Blob | null>
}

/** Where a tile is lit: its page as a location, and its own name. */
const placeOf = (route: readonly string[]): { location: string; label: string } =>
  ({ location: `/${route.slice(0, -1).join('/')}`, label: route[route.length - 1] ?? '' })

const quietly = async <T,>(work: () => Promise<T>, otherwise: T): Promise<T> => {
  try { return await work() } catch { return otherwise }
}

/** A publish that could not be made at all: nothing went. */
const NOTHING_PUBLISHED: PostPressPublished = Object.freeze({ ok: false, pools: Object.freeze([]) })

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

/** The cigar an entry names: read from the entry document this device holds. */
async function cigarOf(journal: string): Promise<string> {
  const store = sceneService<StoreShape>('@hypercomb.social/Store')
  if (!store) return ''
  const blob = store.getResourceResolvedLocal
    ? await store.getResourceResolvedLocal(journal)
    : await (store.getResourceLocal ? store.getResourceLocal(journal) : store.getResource?.(journal))
  if (!blob) return ''
  const { parseJournalDocument } = await import('../../../journal/entry/journal-document.js')
  const read = await parseJournalDocument(new Uint8Array(await blob.arrayBuffer()), journal)
  return read.ok ? read.journal.cigar ?? '' : ''
}

const HIVE: PostPressIo = {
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
    if (isCellPublic(location, label) === on) return true
    setCellPublic(location, label, on)
    EffectBus.emit(LIGHTS_CHANGED, { cell: label, location, public: on })
    return isCellPublic(location, label) === on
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
    return made.ok ? { ok: true, sig: made.sig, journal: made.row.journal } : { ok: false }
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
    const cigar = await cigarOf(row.journal)
    if (!cigar) return { others: 0, pile: null }
    const [{ followedZones, readSourcesOff, sourcesState }, wall, view, { journalWord }] = await Promise.all([
      import('../../../../pools/pool-sources.js'),
      import('../../../journal/wall/wall-read.js'),
      import('../../../journal/wall/wall-view.js'),
      import('../../../journal/words/journal-words.js'),
    ])
    const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
    const read = await wall.readJournalWall({ zones: wall.wallZones(sourcesState(zones, off, '')) })
    const group = wall.wallGroups(read.cards).find(one => one.cigar === cigar)
    if (!group) return { others: 0, pile: null }
    const others = othersAmong(group.cards, row)
    const counts = [
      view.wallCountWords(journalWord, 'journal.wall.count.entries', group.cards.length),
      view.wallCountWords(journalWord, 'journal.wall.count.writers', group.writers),
    ].filter(Boolean).join(' · ')
    return {
      others,
      pile: {
        label: group.label || journalWord('journal.wall.group.unnamed'),
        counts,
        cards: group.cards.slice(0, PILE_SHOWN).map(card => ({ sig: card.sig, name: card.name, by: view.wallWriterWords(journalWord, card) })),
      },
    }
  }, { others: 0, pile: null }),
}

let io: PostPressIo = HIVE

// ── where the entry stands ─────────────────────────────────────────────

/** The tile the scene stands at, and its key. */
let at: string[] = []
const keyOf = (route: readonly string[]): string | null => (route.length ? route.join('/') : null)

/** What was last learned, by entry: whether it is in the room, and the wall's word. */
const circled = new Map<string, boolean>()
const walls = new Map<string, PostPressWall>()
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
  const posted: StampPostReach | null = lit ? 'published' : inRoom ? 'circle' : null
  said.set(entry, posted)
  const others = walls.get(entry)?.others ?? 0
  return {
    posted,
    entry,
    ...(others > 0 ? { others } : {}),
    circle,
  }
}

const tell = (news: StampNews): void => { EffectBus.emit(NEWS_EFFECT, news) }

/** Say how the entry stands, as the answer to a press when one is given. */
async function answer(route: readonly string[], press?: Press, failed = false): Promise<void> {
  const standing = await standingOf(route)
  // The scene may have walked elsewhere meanwhile: the record is for where it stands.
  if (keyOf(route) !== keyOf(at)) return
  tell({ ...standing, ...(press ? { stamp: press.stamp, seq: press.seq } : {}), ...(failed ? { failed: true } : {}) })
  paint()
}

/** Learn what is not known without asking a host (the room, the wall), then
 *  say the standing again if anything it says changed. */
async function learn(route: readonly string[]): Promise<void> {
  const entry = keyOf(route)
  if (!entry) return
  const [inRoom, wall] = await Promise.all([
    io.inCircle(route),
    io.row(route).then(row => io.wall(route, row)),
  ])
  if (inRoom !== null) circled.set(entry, inRoom)
  walls.set(entry, wall)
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

/** The journal's pool went with this publish: it holds the entry's row now
 *  (`posting`), or was published at all, the row left out (taking back). */
const journalWent = (published: PostPressPublished, posting: boolean): boolean =>
  published.pools.some(pool => pool.meaning === ENTRY_MEANING && (!posting || pool.count > 0))

/** Put the tile's light as it was, and where any pool went meanwhile publish
 *  every lit pool again, so what the host holds is what the lights say. */
async function lightBack(route: readonly string[], on: boolean, published: PostPressPublished): Promise<void> {
  await io.light(route, on)
  if (published.pools.length) await io.publish()
}

/** Light the tile and publish: true when the journal's pool now holds its
 *  row. Otherwise the light is put back and nothing changed. */
async function publishEntry(route: readonly string[]): Promise<boolean> {
  const was = await io.lit(route)
  if (!was && !(await io.light(route, true))) return false
  const published = await io.publish()
  if (journalWent(published, true)) return true
  if (!was) await lightBack(route, false, published)
  return false
}

/** Put the tile's light out and publish: true when the journal's pool went
 *  without its row (or it was never lit). Otherwise the light is put back
 *  and nothing changed. */
async function unpublishEntry(route: readonly string[]): Promise<boolean> {
  if (!(await io.lit(route))) return true
  if (!(await io.light(route, false))) return false
  const published = await io.publish()
  if (journalWent(published, false)) return true
  await lightBack(route, true, published)
  return false
}

/** Share the entry with the room or take it back, and remember it. */
async function shareEntry(route: readonly string[], on: boolean): Promise<boolean> {
  const done = await io.share(route, on)
  if (done) circled.set(route.join('/'), on)
  return done
}

/** Post the entry at a reach: whatever is wider is taken back first, and
 *  only once the reach is known to take it. */
async function post(route: readonly string[], reach: StampPostReach): Promise<boolean> {
  if (!(await io.row(route)).ok) return false
  if (reach === 'published') return publishEntry(route)
  // The room must be there to take it before anything wider is taken back.
  if ((await io.circle())?.joined !== true) return false
  const was = await io.lit(route)
  if (was && !(await unpublishEntry(route))) return false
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
    void learn(route)
    return
  }
  // A press for another entry, or with none to stand at, changes nothing.
  if (!entry || (press.entry !== null && press.entry !== entry) || press.reach === 'me') {
    tell({ stamp: press.stamp, seq: press.seq, failed: true })
    await answer(route)
    return
  }
  tell({ stamp: press.stamp, seq: press.seq, busy: true })
  const done = !(await io.visitor()) && (press.kind === 'post' ? await post(route, press.reach) : await take(route))
  await answer(route, press, !done)
  void learn(route)
}

function listen(): void {
  if (listening) return
  listening = EffectBus.on<unknown>(PRESS_EFFECT, payload => {
    const press = read(payload)
    if (!press) return
    queue = queue.then(() => carry(press)).catch(error => { console.warn('[journal-scene] a press of the stamp could not be answered:', error) })
  })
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

/** How a card lies: the top one nearly square, each under it turned a little
 *  further, with a small turn of its own, the same for every reader of the
 *  same row (as the wall lays it). */
function lie(sig: string, index: number): string {
  const seed = parseInt(sig.slice(0, 8), 16) || index * 7919
  const turn = ((seed % 9) - 4) * 0.3 - index * 3.2
  const nudge = (((seed >>> 4) % 7) - 3) * 0.04
  return `translate(${rem(nudge + index * 0.3)},${rem(-index * 0.2)}) rotate(${turn.toFixed(2)}deg)`
}

function rowSheet(look: Look): string {
  const scope = `#${JOURNAL_FRAME_ID} .${ROW}`
  const lift = `${MOTION.state}ms ${easeCss(EASE.arrive)}`
  const edge = (side: 'top' | 'bottom' | 'left' | 'right', by: number): string => `${side}:calc(${rem(by)} + env(safe-area-inset-${side},0px))`
  return [
    `${scope}{position:absolute;z-index:4;display:grid;gap:${rem(SPACE.sm)};justify-items:start;`
      + `min-width:${rem(TOUCH_MIN_REM * 4)};min-height:${rem(TOUCH_MIN_REM)};padding:${rem(SPACE.sm)};margin:0;border:0;background:none;`
      + `color:${lookVar('inkPlain')};font:${fontOf('caption')};text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}`,
    `${scope}[hidden],${scope}[data-fit="none"]{display:none}`,
    // Where it lies: a corner with nothing to press under it (`place`).
    `${scope},${scope}[data-corner="bottom-left"]{${edge('left', SPACE.xl)};${edge('bottom', SPACE.xl)};top:auto;right:auto}`,
    `${scope}[data-corner="bottom-right"]{${edge('right', SPACE.xl)};${edge('bottom', SPACE.xl)};top:auto;left:auto;justify-items:end;text-align:right}`,
    `${scope}[data-corner="top-left"]{${edge('left', SPACE.xl)};${edge('top', SPACE.xl)};bottom:auto;right:auto}`,
    `${scope}[data-fit="small"]{min-width:${rem(TOUCH_MIN_REM)};padding:${rem(SPACE.xs)}}`,
    `${scope}[data-fit="small"][data-corner="bottom-left"]{${edge('left', SPACE.md)};${edge('bottom', SPACE.md)}}`,
    `${scope}[data-fit="small"][data-corner="bottom-right"]{${edge('right', SPACE.md)};${edge('bottom', SPACE.md)}}`,
    `${scope}[data-fit="small"][data-corner="top-left"]{${edge('left', SPACE.md)};${edge('top', SPACE.md)}}`,
    `${scope}:focus-visible{${focusRingCased(look)};border-radius:${RADIUS.card}}`,
    `${scope} .${ROW}-pile{position:relative;width:${rem(11)};height:${rem(4.5)}}`,
    `${scope}[data-fit="small"] .${ROW}-pile{width:${rem(7.5)};height:${rem(3.25)}}`,
    // How each card lies is its own (`--lie`, set as it is laid), so the
    // sheet can lift the top one without losing how it lies. Each card
    // catches the room's light along its top (`groundLit` to `plate`: one
    // value by day, a raised edge in a dark room, where no shadow shows).
    `${scope} .${ROW}-card{position:absolute;inset:0;display:grid;align-content:center;gap:${rem(SPACE.hair * 2)};padding:${rem(SPACE.sm)} ${rem(SPACE.md)};`
      + `background-color:${lookVar('plate')};background-image:linear-gradient(to bottom,${lookVar('groundLit')},${lookVar('plate')} 70%);`
      + `border-radius:${RADIUS.card};box-shadow:${elevation('rest', look)};transform:var(--lie,none);transform-origin:20% 80%;transition:transform ${lift},box-shadow ${lift}}`,
    `${scope}[data-fit="small"] .${ROW}-card{padding:${rem(SPACE.xs)} ${rem(SPACE.sm)}}`,
    `${scope} .${ROW}-name{color:${lookVar('inkLoud')};font:${fontOf('label')};overflow:hidden;white-space:nowrap;text-overflow:ellipsis}`,
    `${scope} .${ROW}-by{color:${lookVar('inkQuiet')};overflow:hidden;white-space:nowrap;text-overflow:ellipsis}`,
    `${scope} .${ROW}-heading{color:${lookVar('inkLoud')};font:${fontOf('label')}}`,
    `${scope} .${ROW}-counts{color:${lookVar('inkQuiet')}}`,
    `${scope}[data-fit="small"] .${ROW}-heading,${scope}[data-fit="small"] .${ROW}-counts{display:none}`,
    `${scope}:hover .${ROW}-card,${scope}:focus-visible .${ROW}-card{box-shadow:${elevation('lifted', look)}}`,
    // The top card is the one laid last: it rises straight up, still lying as it lay.
    `${scope}:hover .${ROW}-card:last-child,${scope}:focus-visible .${ROW}-card:last-child{transform:translateY(${rem(-SPACE.sm)}) var(--lie,none)}`,
    `@media (prefers-reduced-motion: reduce){${scope} .${ROW}-card{transition:none}}`,
  ].join('\n')
}

function element(tag: string, part: string, text?: string): HTMLElement {
  const made = document.createElement(tag)
  made.className = `${ROW}-${part}`
  if (text !== undefined) made.textContent = text
  return made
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

/** Lay the pile as the wall last said it, when the entry is posted; hide it otherwise. */
function paint(): void {
  if (!room) return
  const entry = keyOf(at)
  const pile = entry && said.get(entry) ? walls.get(entry)?.pile ?? null : null
  const { row } = room
  row.replaceChildren()
  if (!pile || !pile.cards.length) { row.hidden = true; return }
  const stack = element('div', 'pile')
  stack.setAttribute('aria-hidden', 'true')
  // The newest lies on top: drawn last.
  const shown = pile.cards.slice(0, PILE_SHOWN)
  for (let index = shown.length - 1; index >= 0; index--) {
    const card = shown[index]!
    const face = element('div', 'card')
    face.style.setProperty('--lie', lie(card.sig, index))
    face.append(element('span', 'name', card.name), element('span', 'by', card.by))
    stack.append(face)
  }
  const heading = element('span', 'heading', pile.label)
  const counts = element('span', 'counts', pile.counts)
  row.append(stack, heading, ...(pile.counts ? [counts] : []))
  const top = shown[0]!
  row.setAttribute('aria-label', [pile.label, pile.counts, `${top.name}, ${top.by}`].filter(Boolean).join('. '))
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

  using(next) {
    io = next ? { ...HIVE, ...next } : HIVE
  },
}
