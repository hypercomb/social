// games/bubble/hive/round-surface.ts
//
// THE ROUNDS AS TILES IN THE HIVE. One branch at the hive's root,
// bubblebee-v1, holds a tile per round, and each tile's note is the round
// written out as text (hive/round-tiles.ts). Opening a round's tile shows
// the round; editing that note edits the round the game plays.
//
// readAuthoredRounds reads the branch whenever the game opens and never
// writes. A tall round's tile holds all its rows. A gem room is never a tile:
// the game opens each world's gem room itself (rounds/gem-rooms.ts), so a
// tile holding one is skipped and said. writeRoundTiles runs only when a
// person asks (`/bubble rounds`) and lays rounds out as tiles, adding only
// what the branch lacks: a round the hive already holds keeps the hive's
// text, edited or not, so writing again never undoes an edit and never makes
// a second copy.
//
// The hive is reached through IoC alone (HistoryService for heads, Store for
// note bytes, LayerCommitter for the one write), never the shell. Nothing
// here writes outside the branch: another branch at the root, such as a
// hive's old bubble-bobble-dos-v1, belongs to its owner.

import { childLayersOf, isMetaEnvelope, isSignature, metaPayloadOf, type RosterLayer } from '@hypercomb/core'
import type { RoundDefinition } from '../rounds/round-format.js'
import { ROUND_BRANCH, decodeRoundText, encodeRoundText, roundTileName } from './round-tiles.js'

export interface AuthoredRounds {
  /** The valid rounds under the branch, in tile order. */
  readonly rounds: readonly RoundDefinition[]
  /** What was wrong with the tiles that were skipped, in words. */
  readonly problems: readonly string[]
}

// The hive services, narrowed to the calls made here.
type Layer = RosterLayer
type Lineage = { domain?: unknown; explorerSegments: () => readonly string[] }
interface HistoryLike {
  sign(lineage: Lineage): Promise<string>
  currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Layer | null>
  getLayerBySig(sig: string): Promise<Layer | null>
  childrenManifestFor?(layer: Layer): Promise<Array<{ sig: string; layer: Layer }> | null>
  readonly previewActive?: boolean
}
interface StoreLike {
  getResource(sig: string): Promise<Blob | null>
  putResource(blob: Blob): Promise<string>
  putArtifactMeta?(kind: 'resource', artifactSig: string, incidence?: Record<string, unknown>): Promise<string>
}
interface CommitterLike {
  importTree(
    updates: { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }[],
    nameSlots?: ReadonlySet<string>,
  ): Promise<void>
}
interface Hive {
  readonly history: HistoryLike
  readonly store: StoreLike
}

const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
const COMMITTER_KEY = '@diamondcoreprocessor.com/LayerCommitter'
const LINEAGE_KEY = '@hypercomb.social/Lineage'
/** The slot a tile keeps its notes in, the one the notes panel reads. */
const NOTES_SLOT = 'notes'
/** A notes entry is an incidence wrapping the note; a few hops is more than any real chain. */
const ENVELOPE_HOPS = 4
/** A note that holds a round has a map: line; any other note on the tile is the owner's own. */
const MAP_LINE = /^[ \t]*map[ \t]*:/im
const ID_LINE = /^[ \t]*id[ \t]*:[ \t]*(\S.*?)[ \t]*$/im

function iocGet<T>(key: string): T | undefined {
  const ioc = (globalThis as unknown as { window?: { ioc?: { get<V>(key: string): V | undefined } } }).window?.ioc
  try { return ioc?.get<T>(key) } catch { return undefined }
}

function hiveToRead(): Hive | null {
  const history = iocGet<HistoryLike>(HISTORY_KEY)
  const store = iocGet<StoreLike>(STORE_KEY)
  if (typeof history?.sign !== 'function' || typeof history.currentLayerAt !== 'function'
    || typeof history.getLayerBySig !== 'function' || typeof store?.getResource !== 'function') return null
  return { history, store }
}

/** How a location's own bag stands: a head, no head at all, or a head whose bytes have not arrived. */
type Own = 'head' | 'none' | 'cold'

async function headAt(history: HistoryLike, segments: readonly string[]): Promise<{ layer: Layer | null; own: Own }> {
  const path = [...segments]
  const stats: { cold?: boolean } = { cold: false }
  const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => path }), stats)
  return { layer, own: layer ? 'head' : stats.cold ? 'cold' : 'none' }
}

interface TileRead {
  readonly name: string
  /** Where the branch lists it: the last tie-break when two tiles sort alike. */
  readonly index: number
  /** Its own head, or the copy the branch carries when it has none of its own. */
  readonly layer: Layer
  readonly own: Own
  /** The words of each of its notes, in the order the tile keeps them. */
  readonly texts: readonly string[]
  /** Why it could not be read, when it could not. */
  readonly problem?: string
}

interface BranchRead {
  /** The root lists the branch. A branch taken off the root is gone, though its bag remembers it. */
  readonly listed: boolean
  readonly layer: Layer | null
  readonly own: Own
  readonly tiles: readonly TileRead[]
}

/** The branch and its tiles as they stand; null while the root cannot be read. */
async function readBranch(hive: Hive): Promise<BranchRead | null> {
  const root = await headAt(hive.history, [])
  if (root.own === 'cold') return null
  const listed = root.layer
    ? (await childLayersOf(root.layer, hive.history, hive.store)).find(child => child.name === ROUND_BRANCH)
    : undefined
  // History is kept per page: the branch's own head is the truth, and the copy
  // the root carries is only a fallback for a branch never opened here.
  const branch = await headAt(hive.history, [ROUND_BRANCH])
  const layer = branch.layer ?? listed?.layer ?? null
  const children = layer ? await childLayersOf(layer, hive.history, hive.store) : []
  const tiles = await Promise.all(children.map(async (child, index): Promise<TileRead> => {
    try {
      const own = await headAt(hive.history, [ROUND_BRANCH, child.name])
      const tileLayer = own.layer ?? child.layer
      return { name: child.name, index, layer: tileLayer, own: own.own, texts: await noteTexts(tileLayer, hive.store) }
    } catch (error) {
      return { name: child.name, index, layer: child.layer, own: 'cold', texts: [], problem: `could not be read (${messageOf(error)})` }
    }
  }))
  return { listed: !!listed, layer, own: branch.own, tiles }
}

async function noteTexts(layer: Layer, store: StoreLike): Promise<string[]> {
  const slot = layer[NOTES_SLOT]
  const texts: string[] = []
  if (!Array.isArray(slot)) return texts
  for (const entry of slot) {
    const text = typeof entry === 'string' ? await noteText(entry, store) : null
    if (text !== null) texts.push(text)
  }
  return texts
}

/** A note's words. The slot holds incidences around the note, so they are followed to it. */
async function noteText(entry: string, store: StoreLike): Promise<string | null> {
  let sig = entry.toLowerCase()
  for (let hop = 0; hop < ENVELOPE_HOPS && isSignature(sig); hop++) {
    const blob = await store.getResource(sig).catch(() => null)
    if (!blob) return null
    let parsed: unknown
    try { parsed = JSON.parse(await blob.text()) } catch { return null }
    if (isMetaEnvelope(parsed)) {
      const payload = metaPayloadOf(parsed)
      if (payload?.kind !== 'resource') return null
      sig = payload.sig
      continue
    }
    const note = (parsed as { note?: unknown } | null)?.note
    return typeof note === 'string' ? note : null
  }
  return null
}

interface TileRound {
  readonly definition: RoundDefinition | null
  /** The id its round text gives, even when the text does not play. */
  readonly id: string | null
  /** It has a note with round text, good or bad. */
  readonly hasText: boolean
  readonly problems: readonly string[]
}

/** The round a tile holds: the first of its notes that plays, else what is wrong with the first. */
function roundOf(tile: TileRead): TileRound {
  if (tile.problem) return { definition: null, id: null, hasText: false, problems: [`${tile.name}: ${tile.problem}`] }
  const candidates = tile.texts.filter(text => MAP_LINE.test(text))
  if (candidates.length === 0) {
    return { definition: null, id: null, hasText: false, problems: [`${tile.name}: has no round in its notes (a note with the round's settings and a map: line)`] }
  }
  let first: string[] | null = null
  for (const text of candidates) {
    const decoded = decodeRoundText(text)
    if (decoded.definition) return { definition: decoded.definition, id: decoded.definition.id, hasText: true, problems: [] }
    first ??= decoded.problems
  }
  const id = ID_LINE.exec(candidates[0])?.[1] ?? null
  return { definition: null, id, hasText: true, problems: (first ?? []).map(problem => `${tile.name}: ${problem}`) }
}

/** The place number a round's tile name starts with; a tile without one comes after every numbered tile. */
const placeOf = (name: string): number => {
  const digits = /^\d+/.exec(name)
  return digits ? Number(digits[0]) : Number.POSITIVE_INFINITY
}

/** Tiles in play order: by place number, then by name, then by where the branch lists them.
 *  The name decides rather than the order tiles are drawn in, which only settles once a page is shown. */
function inPlayOrder(tiles: readonly TileRead[]): TileRead[] {
  return [...tiles].sort((a, b) => {
    const place = placeOf(a.name) - placeOf(b.name)
    if (place) return place
    if (a.name !== b.name) return a.name < b.name ? -1 : 1
    return a.index - b.index
  })
}

/** The rounds authored under the branch; null when there is no branch or no hive to read. */
export async function readAuthoredRounds(): Promise<AuthoredRounds | null> {
  try {
    const hive = hiveToRead()
    if (!hive) return null
    const branch = await readBranch(hive)
    if (!branch?.listed) return null
    const rounds: RoundDefinition[] = []
    const problems: string[] = []
    // A round id names one round: the first tile to hold it wins, a later one is skipped and said.
    const holderOf = new Map<string, string>()
    for (const tile of inPlayOrder(branch.tiles)) {
      const found = roundOf(tile)
      if (!found.definition) { problems.push(...found.problems); continue }
      // A gem room is never a round in the list: the game opens a world's own
      // gem room after the world is played without a life lost.
      if (found.definition.kind === 'gem') {
        problems.push(`${tile.name}: round ${found.definition.id} is a gem room, which the game opens by itself, so this tile was skipped`)
        continue
      }
      const holder = holderOf.get(found.definition.id)
      if (holder) {
        problems.push(`${tile.name}: round ${found.definition.id} is already the round in ${holder}, so this tile was skipped`)
        continue
      }
      holderOf.set(found.definition.id, tile.name)
      rounds.push(found.definition)
    }
    return { rounds, problems }
  } catch {
    // Reading never stops a game: with no readable branch the shipped rounds play.
    return null
  }
}

/** Write one tile per round under the branch, in order. Returns how many tiles were written. */
export async function writeRoundTiles(rounds: readonly RoundDefinition[]): Promise<number> {
  const hive = hiveToRead()
  const committer = iocGet<CommitterLike>(COMMITTER_KEY)
  if (!hive || typeof hive.store.putResource !== 'function' || typeof committer?.importTree !== 'function' || !iocGet<unknown>(LINEAGE_KEY)) {
    throw new Error('the hive is not ready (its history, store or committer has not loaded)')
  }
  // The committer would quietly skip a write during a preview; say so instead.
  if (hive.history.previewActive) throw new Error('a preview of another hive is open; adopt it or dismiss it first')
  if (rounds.length === 0) return 0
  const branch = await readBranch(hive)
  if (!branch) throw new Error('the hive\'s root is still loading; try again in a moment')

  // What the branch already holds. A round it has, under any tile and in any
  // state, stays as the hive has it; a tile that already carries round text
  // is never written over.
  const held = new Set<string>()
  const tileNamed = new Map<string, TileRead>()
  for (const tile of branch.tiles) {
    tileNamed.set(tile.name, tile)
    const id = roundOf(tile).id
    if (id) held.add(id)
  }

  const updates: { segments: readonly string[]; layer: { name: string; [slot: string]: unknown } }[] = []
  const written: { name: string; id: string }[] = []
  for (const [position, definition] of rounds.entries()) {
    if (held.has(definition.id)) continue
    held.add(definition.id)
    const name = roundTileName(position, definition)
    const tile = tileNamed.get(name)
    if (tile && (tile.problem || roundOf(tile).hasText)) continue
    const note = await putRoundNote(hive.store, encodeRoundText(definition))
    // A tile with no bag of its own is only the copy the branch carries: the
    // write starts from that copy, or the committer would begin it empty.
    const carried = tile && tile.own === 'none' ? tile.layer : {}
    const notes = tile && tile.own === 'none' && Array.isArray(tile.layer[NOTES_SLOT]) ? tile.layer[NOTES_SLOT] as unknown[] : []
    updates.push({ segments: [ROUND_BRANCH, name], layer: { ...carried, name, [NOTES_SLOT]: [...notes, note] } })
    written.push({ name, id: definition.id })
  }
  // A branch taken off the root goes back on it even when its bag already
  // holds every round: asking for the rounds is asking to see them.
  if (updates.length === 0 && branch.listed) return 0

  // The branch itself is written only when the root lacks it (the root then
  // gains it) or when it is a carried copy with no bag of its own.
  if (!branch.listed || branch.own === 'none') {
    const carried = branch.own === 'none' && branch.layer ? branch.layer : {}
    updates.unshift({ segments: [ROUND_BRANCH], layer: { ...carried, name: ROUND_BRANCH } })
  }

  try {
    // One import: every tile and the branch land together. No slot here holds
    // names, so children carried over stay the signatures they are.
    await committer.importTree(updates, new Set())
  } catch (error) {
    throw refusal(error)
  }

  const after = await readBranch(hive)
  const landed = written.filter(({ name, id }) => {
    const tile = after?.tiles.find(each => each.name === name)
    return !!tile && roundOf(tile).definition?.id === id
  }).length
  if (!after?.listed || (written.length > 0 && landed === 0)) {
    throw new Error(`the hive kept none of them; nothing under ${ROUND_BRANCH} changed`)
  }
  return landed
}

/** The note for a round, filed the way a notes slot files one: the note's bytes
 *  as NotesService writes a plain note (the same words are the same note), in
 *  an incidence without a time, so the same round always files the same way. */
async function putRoundNote(store: StoreLike, text: string): Promise<string> {
  const note = await store.putResource(new Blob(
    [JSON.stringify({ children: [], mark: null, note: text, shape: null })],
    { type: 'application/json' },
  ))
  if (typeof store.putArtifactMeta !== 'function') return note
  return store.putArtifactMeta('resource', note, { relation: NOTES_SLOT })
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function refusal(error: unknown): Error {
  const name = (error as { name?: unknown } | null)?.name
  if (name === 'RewoundCommitError') return new Error('you are viewing the past; step forward in history and try again')
  if (name === 'ColdHeadError') return new Error('part of the branch is still arriving from a host; try again in a moment')
  return new Error(`the hive did not take them (${messageOf(error)})`)
}
