// pools/content-gather.ts
//
// One gather for a game's content, by family of meaning: the members a game
// ships, the participant's own, and those offered by the hosts a hive
// follows, each read strictly, verified by signature, deduplicated and kept
// in order. `first` reads this hive alone; `full` waits for the hosts. A stub
// until the gather is written: it reads no zone and admits nothing.

import type { OfferedReadIo } from './offered-pool.js'

export interface ContentFamily<T> {
  /** 'family:name'. */
  readonly meaning: string
  /** The most bytes a member text may have. */
  readonly maxBytes: number
  read(bytes: Uint8Array): { ok: true; value: T; closure: readonly string[] } | { ok: false; code: string }
  complete?(value: T, atoms: ReadonlyMap<string, Uint8Array>): { ok: true; value: T; more?: readonly string[] } | { ok: false; code: string }
  /** For id collisions between members. */
  idOf?(value: T): string | null
}

export type ContentSource = 'shipped' | 'own' | 'offered'

export interface ContentMember<T> { readonly sig: string; readonly value: T; readonly source: ContentSource; readonly hosts: readonly string[] }
export interface ContentRefusal { readonly sig: string; readonly source: ContentSource; readonly host: string | null; readonly code: string }
export interface ContentAnswer<T> {
  readonly meaning: string
  readonly members: readonly ContentMember<T>[]
  readonly refused: readonly ContentRefusal[]
  readonly network: 'none' | 'partial' | 'done'
}

/** What the gather reads the participant's own members through. */
export interface ContentStore {
  openPool(meaning: string): Promise<readonly string[]>
  getResourceLocal(sig: string): Promise<Uint8Array | null>
}

/** The zones content is read from: the hosts this hive follows, less those switched off. */
export function contentZones(): Promise<readonly string[]> {
  return Promise.resolve([])
}

export function gatherContent<T>(family: ContentFamily<T>, _input: {
  readonly shipped: readonly Uint8Array[]
  readonly zones: readonly string[]
  readonly off: ReadonlySet<string>
  readonly io?: OfferedReadIo
  readonly store?: ContentStore
}): { readonly first: Promise<ContentAnswer<T>>; readonly full: Promise<ContentAnswer<T>> } {
  const nothing: ContentAnswer<T> = { meaning: family.meaning, members: [], refused: [], network: 'none' }
  return { first: Promise.resolve(nothing), full: Promise.resolve(nothing) }
}
