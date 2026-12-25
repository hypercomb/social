// pools/note-members.ts
//
// A TILE'S NOTE AS A MEMBER OF A POOL. The plainest way to contribute to any
// application: write the thing as a note on a tile, anywhere in the hive, and
// light the tile. On Publish the note is left as a member of its family's
// pool on the participant's own root domain, and every hive that follows that
// host reads it as one more member (documentation/pools-as-relational-
// database.md, T5, T8, T9). No branch is set aside for it and no tile is
// special: any node may carry a member, and a tile may carry several.
//
// A feature says what a member of its family is, and nothing else:
//
//   - the pool's meaning (`family:name`);
//   - `draft`, which takes a note's words and answers the member's canonical
//     text, or null when the note is not one of its members.
//
// A member's name is the signature of its canonical text, so the same member
// written in two hives is one member (S1). This file knows no family. It adds
// no pool: `noteMemberContribution` hands back a contribution for a behaviour
// file to register (pools/pool-contributions.ts).
//
// A tile that could not be READ is never a tile that holds nothing: the
// contribution throws, and the pool is left as it is published. The same goes
// for a family that could not say whether a note is its own. A note that was
// read and is not a plain one is only skipped.

import { isMetaEnvelope, isSignature, metaPayloadOf, SignatureService } from '@hypercomb/core'
import { mapBounded } from '../sharing/bounded-fetch.js'
import { litTileRoutes, litTiles, liveChildrenOf } from './lit-tiles.js'
import type { PoolContribution } from './pool-contributions.js'

const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'
const STORE_KEY = '@hypercomb.social/Store'
/** The slot a tile keeps its notes in, the one the notes panel reads. */
const NOTES_SLOT = 'notes'
/** A notes entry is an incidence wrapping the note; a few hops is more than any real chain. */
const ENVELOPE_HOPS = 4
/** Lit tiles read at once. */
const ROUTES_AT_ONCE = 8
/** The most members one family takes from the lit tiles of one hive. */
export const NOTE_MEMBERS_MAX = 512

/** One family of members that may be written as notes. */
export interface NoteMemberFamily {
  /** The pool's meaning, `family:name`. */
  readonly meaning: string
  /** A note's words as this family's canonical member text; null when the note is not one. */
  draft(note: string): string | null | Promise<string | null>
}

/** One member found on a tile. */
export interface NoteMember {
  readonly sig: string
  readonly text: string
  readonly route: readonly string[]
}

interface HistoryLike {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  /** `stats.cold` beside a null: the head is known but could not be read just now. */
  currentLayerAt(locationSig: string, stats?: { cold?: boolean }): Promise<Record<string, unknown> | null | undefined>
  getLayerBySig?(sig: string): Promise<object | null>
}
interface StoreLike {
  getResource?(sig: string): Promise<Blob | null>
  putResource?(blob: Blob, options?: { emit?: boolean }): Promise<string>
}

/** What the reading is done with. Every part optional: the hive's own stands in for any left out. */
export interface NoteMemberDeps {
  /** The words of each note the tile at a route keeps; null when the tile could not be read. */
  readonly notes?: (route: readonly string[]) => Promise<readonly string[] | null>
  /** The routes of every lit tile. */
  readonly routes?: () => Promise<readonly (readonly string[])[]>
  /** Keeps bytes and answers the signature they were kept under. */
  readonly keep?: (bytes: Uint8Array) => Promise<string | null>
}

const encoder = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

/** The document kept under a signature; undefined when its bytes are not JSON. Throws when the bytes could not be read. */
async function documentAt(sig: string, history: HistoryLike, store: StoreLike): Promise<unknown> {
  const blob = await store.getResource?.(sig).catch(() => null)
  if (blob) {
    const words = await blob.text()
    try { return JSON.parse(words) } catch { return undefined }
  }
  // The oldest notes were kept as layers, which the store does not hand out as resources.
  const layer = await history.getLayerBySig?.(sig)
  if (!layer) throw new Error('a note could not be read')
  return layer
}

/**
 * A note's words. The slot holds incidences around the note, so they are
 * followed to it. Null when what is there was read and is not a plain note;
 * throws when it could not be read.
 */
async function noteText(entry: string, history: HistoryLike, store: StoreLike): Promise<string | null> {
  let sig = entry.toLowerCase()
  for (let hop = 0; hop < ENVELOPE_HOPS && isSignature(sig); hop++) {
    const parsed = await documentAt(sig, history, store)
    if (isMetaEnvelope(parsed)) {
      const payload = metaPayloadOf(parsed)
      if (payload?.kind !== 'resource' && payload?.kind !== 'layer') return null
      sig = payload.sig
      continue
    }
    const held = parsed as { note?: unknown; body?: unknown } | null | undefined
    if (typeof held?.note === 'string') return held.note
    // The older shape the notes service still reads: `{ name, body: [sig] }`, the words in the body.
    const body = Array.isArray(held?.body) && held.body.length === 1 ? held.body[0] as unknown : null
    if (typeof body !== 'string' || !isSignature(body)) return null
    const words = (await documentAt(body, history, store) as { text?: unknown } | null | undefined)?.text
    return typeof words === 'string' ? words : null
  }
  return null
}

/** The notes of the tile at a route, from the hive itself. Null when the tile, or one of its notes, could not be read. */
async function liveNotes(route: readonly string[]): Promise<readonly string[] | null> {
  const history = live<HistoryLike>(HISTORY_KEY), store = live<StoreLike>(STORE_KEY)
  if (!history?.sign || !history.currentLayerAt || !store?.getResource) return null
  const stats: { cold?: boolean } = {}
  try {
    const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => route }), stats)
    if (!layer) return stats.cold ? null : []
    const slot = layer[NOTES_SLOT]
    if (!Array.isArray(slot)) return []
    const texts: string[] = []
    for (const entry of slot) {
      const text = typeof entry === 'string' ? await noteText(entry, history, store) : null
      if (text !== null) texts.push(text)
    }
    return texts
  } catch { return null }
}

const liveRoutes = async (): Promise<string[][]> => litTileRoutes(await litTiles(), liveChildrenOf())

const liveKeep = async (bytes: Uint8Array): Promise<string | null> => {
  const store = live<StoreLike>(STORE_KEY)
  if (!store?.putResource) return null
  return store.putResource(new Blob([exact(bytes)], { type: 'text/plain' }), { emit: false })
}

/**
 * The members of one family that the tiles at `routes` carry in their notes,
 * each once, in route order. Throws when a tile could not be read, or when
 * the family's draft fails: a member may be in the pool now, and a list made
 * without it would take it back.
 */
export async function noteMembersOf(
  routes: readonly (readonly string[])[], family: NoteMemberFamily, deps: NoteMemberDeps = {},
): Promise<NoteMember[]> {
  const read = deps.notes ?? liveNotes
  const failures: unknown[] = []
  const perRoute = await mapBounded(routes, ROUTES_AT_ONCE, async route => {
    const notes = await read(route).catch(() => null)
    if (notes === null) return null
    const found: string[] = []
    for (const note of notes) {
      try {
        const text = await family.draft(note)
        if (typeof text === 'string' && text) found.push(text)
      } catch (error) { failures.push(error); return null }
    }
    return found
  })
  if (failures.length) throw failures[0]
  if (perRoute.some(found => !found)) throw new Error('a lit tile could not be read')
  const members: NoteMember[] = []
  const seen = new Set<string>()
  for (const [at, found] of perRoute.entries()) {
    for (const text of found ?? []) {
      if (members.length >= NOTE_MEMBERS_MAX) return members
      const sig = await SignatureService.sign(exact(encoder.encode(text)))
      if (seen.has(sig)) continue
      seen.add(sig)
      members.push({ sig, text, route: routes[at]! })
    }
  }
  return members
}

/**
 * The member texts of one family on the participant's own lit tiles, for a
 * feature to use at once, before anything is published. Never throws: a hive
 * that cannot be read just now answers the members it could read, or none.
 */
export async function litNoteMembers(family: NoteMemberFamily, deps: NoteMemberDeps = {}): Promise<string[]> {
  try {
    const routes = await (deps.routes ?? liveRoutes)()
    const read = deps.notes ?? liveNotes
    // A tile that cannot be read, or a note its family fails on, offers nothing here; the publish path is the one that must not guess.
    const lenient: NoteMemberDeps = { ...deps, notes: async route => (await read(route).catch(() => null)) ?? [] }
    const forgiving: NoteMemberFamily = {
      meaning: family.meaning,
      draft: async note => { try { return await family.draft(note) } catch { return null } },
    }
    return (await noteMembersOf(routes, forgiving, lenient)).map(member => member.text)
  } catch { return [] }
}

/**
 * What lit tiles leave in a family's pool when the participant publishes: one
 * member per note that drafts into one. Asking for the members only works
 * them out, so a preview writes nothing; a member's bytes become a resource
 * when its closure is asked for, which is when a publish is about to send it.
 */
export function noteMemberContribution(family: NoteMemberFamily, label: PoolContribution['label'], deps: NoteMemberDeps = {}): PoolContribution {
  let worked = new Map<string, string>()
  return {
    meaning: family.meaning,
    label,
    membersOf: async routes => {
      const members = await noteMembersOf(routes, family, deps)
      worked = new Map(members.map(member => [member.sig, member.text] as const))
      return members.map(member => member.sig)
    },
    closureOf: async members => {
      const keep = deps.keep ?? liveKeep
      // A member is its own bytes and names nothing else: keeping it is all a reader needs.
      for (const sig of members) {
        const text = worked.get(sig)
        if (text !== undefined) await keep(encoder.encode(text)).catch(() => null)
      }
      return []
    },
  }
}
