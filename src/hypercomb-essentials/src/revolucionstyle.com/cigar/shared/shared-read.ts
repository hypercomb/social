// revolucionstyle.com/cigar/shared/shared-read.ts
//
// THE SHARED CATALOG, GATHERED (W2-23; CT5; the "Gather" and "Keep it clean"
// steps of the community loop, documentation/cigar-journal-master-plan.md 10).
//
// The shared catalog is the table `cigars:record` as the union of what the
// sources the participant has switched on offer of it: the same reader the
// journal's wall uses (pools/offered-pool.ts `readOfferedPools`), asked for
// another meaning. Each host's ledger and listing name the keys, each key's
// signed index names its list, and every row is kept only when its bytes hash
// to its name (S3); the catalog then reads each row strictly
// (catalog-sources.ts `cigarsOfRows`), so a salted, misspelled or mismatched
// row never becomes a cigar.
//
// WHOM IT ASKS. Exactly the domains the domain shelf says are on (`zones` of
// its SourcesState). With no shelf, the hosts the hive follows less those it
// keeps switched off, as the wall reads them (journal/wall/wall-mount.ts). A
// source switched off is never asked, and the rows it offered leave the
// catalog at the next gathering, because the catalog's shared half is
// replaced, never added to (cigar-catalog.service.ts `hearShared`).
//
// WHOM IT HEARS. A domain that is on is asked, but a guest it hosts that the
// node shelf has switched off is not heard: the second gate, the same one the
// wall applies to its cards (journal/wall/wall-read.ts `wallOffKeys`). A row
// is kept only for the offers left after that gate, and with none left it
// leaves the catalog. A guest's offer is the participant node of its key;
// every other offer is its domain's node.
//
// WHAT IT KEEPS. Nothing. The rows go to the catalog, which is derived; no
// list is written and no host is told anything. Every bound is the reader's
// own (`OFFERED_*`), and a row is never larger than a record may be.
//
// Nothing registers here; nothing throws.

import { readOfferedPools, type OfferedBy, type OfferedReadIo } from '../../../pools/offered-pool.js'
import type { SourcesState } from '../../../pools/lights-contract.js'
import { poolNodeKey, type PoolNode } from '../../../pools/pool-node.js'
import { zoneDoor } from '../../../sharing/zone-door.js'
import { CIGAR_RECORD_LIMITS, CIGAR_RECORD_MEANING } from '../cigar-record.js'
import type { SharedCigarRow } from '../catalog-sources.js'

const CATALOG_KEY = '@revolucionstyle.com/CigarCatalogService'

/** The catalog as far as gathering feeds it. */
export interface SharedCatalog {
  hearShared(rows: readonly SharedCigarRow[]): Promise<number>
}

/** What a gathering does its work with. Every part optional: the hive's own stands in for any left out. */
export interface SharedReadIo {
  /** How the offered pools are read (pools/offered-pool.ts). */
  readonly offered?: OfferedReadIo
  /** The sources as kept, for a shell with no domain shelf. */
  sources?(): Promise<SourcesState>
  /** The catalog the rows are heard into. */
  catalog?(): SharedCatalog | undefined
}

/** A row of the table as read: who offered it on each host it came from. */
export interface SharedOfferedRow extends SharedCigarRow {
  readonly host: string
  readonly hosts: readonly string[]
  readonly offers: readonly OfferedBy[]
}

/** What one gathering found. */
export interface SharedGathered {
  /** The domains asked, as zones, in the shelf's order. */
  readonly zones: readonly string[]
  /** Rows read, verified by their bytes, and offered by a node that is on. */
  readonly rows: number
  /** Of those, the ones the catalog read as cigars. */
  readonly cigars: number
  /** No catalog was there to hear them. */
  readonly unheard?: true
}

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

const liveSources = async (): Promise<SourcesState> => {
  const { followedZones, readSourcesOff, sourcesState } = await import('../../../pools/pool-sources.js')
  const [zones, off] = await Promise.all([followedZones().catch((): string[] => []), readSourcesOff().catch((): string[] => [])])
  return sourcesState(zones, off, '')
}

/** The domains a shelf state says are on, as zones, once each, in its order. */
export const sharedZones = (state: SourcesState | undefined): string[] =>
  [...new Set((Array.isArray(state?.zones) ? state.zones : []).map(zone => zoneDoor(String(zone ?? ''))).filter(Boolean))]

/**
 * The nodes the shelf shows and has switched off, by `poolNodeKey`: every node
 * of `allNodes` not in `nodes`, and every followed domain not on. Empty when
 * the shelf carries no nodes and every domain is on. Built as the wall builds
 * its own (wall-read.ts `wallOffKeys`), never imported from it. Pure.
 */
export function sharedOffKeys(state: SourcesState | undefined): Set<string> {
  const all = Array.isArray(state?.allNodes) ? state.allNodes : []
  const on = new Set((Array.isArray(state?.nodes) ? state.nodes : []).map(poolNodeKey))
  const off = new Set(all.map(poolNodeKey).filter(key => !on.has(key)))
  const zonesOn = new Set(sharedZones(state))
  for (const zone of Array.isArray(state?.all) ? state.all : []) {
    const door = zoneDoor(String(zone ?? ''))
    if (door && !zonesOn.has(door)) off.add(poolNodeKey({ kind: 'domain', id: door }))
  }
  return off
}

/**
 * What a gathering depends on, as one string: the domains that are on and the
 * nodes that are off, each sorted. Two states with the same one gather the
 * same rows; the search words are not part of it. Pure.
 */
export function sharedSourcesKey(state: SourcesState | undefined): string {
  return JSON.stringify([[...sharedZones(state)].sort(), [...sharedOffKeys(state)].sort()])
}

/** The node an offer comes from: a guest's key, else the domain that offered it. */
const offerNode = (by: OfferedBy): Pick<PoolNode, 'kind' | 'id'> =>
  by.guest ? { kind: 'participant', id: by.pubkey } : { kind: 'domain', id: by.host }

/**
 * The rows that keep an offer from a node that is on, with `host` and `hosts`
 * taken from the offers left. A row with none left is dropped. Pure.
 */
export function sharedRowsOn(rows: readonly SharedOfferedRow[], off: ReadonlySet<string>): SharedOfferedRow[] {
  if (!off.size) return [...rows]
  const kept: SharedOfferedRow[] = []
  for (const row of rows) {
    const offers = row.offers.filter(by => !off.has(poolNodeKey(offerNode(by))))
    if (!offers.length) continue
    if (offers.length === row.offers.length) { kept.push(row); continue }
    const hosts = [...new Set(offers.map(by => by.host))]
    kept.push(Object.freeze({ sig: row.sig, bytes: row.bytes, host: hosts[0] as string, hosts: Object.freeze(hosts), offers: Object.freeze(offers) }))
  }
  return kept
}

/**
 * The rows of `cigars:record` these domains offer: one per signature, with
 * every host that offered it and who offered it on each. Never throws.
 */
export async function readSharedCigars(zones: readonly string[], io: SharedReadIo = {}): Promise<SharedOfferedRow[]> {
  try {
    const members = await readOfferedPools(zones, CIGAR_RECORD_MEANING, {
      ...(io.offered ? { io: io.offered } : {}),
      maxMemberBytes: CIGAR_RECORD_LIMITS.bytes,
    })
    return members.map(member => {
      const offers = member.offers?.length ? member.offers : [{ host: member.host, pubkey: member.pubkey, ...(member.guest ? { guest: true as const } : {}) }]
      return Object.freeze({
        sig: member.sig,
        bytes: member.bytes,
        host: member.host,
        hosts: Object.freeze([...member.hosts]),
        offers: Object.freeze(offers.map(by => Object.freeze({ ...by }))),
      })
    })
  } catch { return [] }
}

/**
 * Gather the shared catalog from the sources that are on (`state`, else the
 * kept sources) and hear it into the catalog, in place of the last
 * gathering. Rows offered only by nodes the shelf has switched off are not
 * heard. With no source on, the catalog's shared half is emptied. Never
 * throws.
 */
export async function gatherSharedCatalog(state: SourcesState | undefined, io: SharedReadIo = {}): Promise<SharedGathered> {
  let sources: SourcesState | undefined
  try { sources = state ?? await (io.sources ?? liveSources)() } catch { sources = undefined }
  const zones = sharedZones(sources)
  const read = zones.length ? await readSharedCigars(zones, io) : []
  const rows = sharedRowsOn(read, sharedOffKeys(sources))
  const catalog = (io.catalog ?? (() => live<SharedCatalog>(CATALOG_KEY)))()
  if (!catalog?.hearShared) return { zones, rows: rows.length, cigars: 0, unheard: true }
  let cigars = 0
  try { cigars = await catalog.hearShared(rows) } catch { cigars = 0 }
  return { zones, rows: rows.length, cigars }
}
