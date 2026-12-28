// celebration/celebration-pool.ts
//
// SHARING AND FOLLOWING. A celebration and its pages are members of pools,
// the same word and so the same address on every host (P1, T9). Nothing is
// posted INTO anybody's host from here, and no copy names another:
//
//   SHARING    a keeper lights a tile and publishes; from then on their own
//              signed index on their own host names what it holds: the
//              celebration itself in `life:celebration`, a page in the pool
//              its template names (`life:memory`). That is the whole of
//              "approved": a page is live where a keeper offers it.
//   FOLLOWING  whom a hive reads is its participant's own choice (T5): their
//              own host, then the hosts they follow, less any they switched
//              off (pools/content-gather.ts `contentZones`, every app's).
//              A celebration somebody they follow shares is one they can
//              keep a copy of, the same id on another tile.
//   THE FAMILY is therefore never a list anyone keeps: it is whoever, among
//              the hosts a keeper follows, offers a celebration of this id.
//              A page is read from all of them, one row per signature, kept
//              only when its bytes read as a page of THIS celebration (the
//              mark it wears, `of`) and fit one of its templates.
//   BACKING UP a keeper keeps the pages another keeper approved as tiles of
//              their own and offers them too (celebration-backup.ts), so
//              every keeper carries the whole of it.
//
// On a published door only the door's own zone is asked (no other host hears
// of the visit): a door shows what its keeper carries.

import { get } from '@hypercomb/core'
import { liveOfferedReadIo, readOfferedPools, type OfferedReadIo } from '../pools/offered-pool.js'
import type { PoolContribution } from '../pools/pool-contributions.js'
import { contentZones } from '../pools/content-gather.js'
import { addCommunityHost } from '../sharing/community-hosts.js'
import { isPublishedVisitorShell } from '../sharing/behavior-enablement.js'
import { zoneDoor } from '../sharing/zone-door.js'
import {
  CELEBRATION_LIMITS, pageFits, parseCelebration, parseCelebrationPage,
  type CelebrationDocument, type CelebrationPage, type CelebrationTemplate,
} from './celebration-document.js'
import { LIFE_CELEBRATION_MEANING } from './celebration-kinds.js'
import { liveCelebrationHive, readCelebrationTile, type CelebrationHive } from './celebration-store.js'

/** A shell that only reads: a published door's visitor, or a hive opened read-only. */
export const celebrationReadsOnly = (): boolean => {
  try { return isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true } catch { return true }
}

/** The zone of the published door this page is; '' anywhere else. */
export function celebrationDoor(): string {
  try { return isPublishedVisitorShell() ? zoneDoor(location.host) : '' } catch { return '' }
}

// ── offering ────────────────────────────────────────────────────────────────

/**
 * What lit tiles leave in one page pool when their keeper publishes: the
 * signature of every page of that meaning a lit tile holds, and beside them
 * the pictures those pages name. A tile that could not be READ is never a
 * tile that holds nothing: the contribution throws, and the pool is left as
 * it is published.
 */
export function celebrationPageContribution(meaning: string, hive: () => CelebrationHive | null = liveCelebrationHive): PoolContribution {
  let worked = new Map<string, CelebrationPage>()
  return {
    meaning,
    label: { key: 'celebration.pool.pages', one: '{count} page', other: '{count} pages' },
    membersOf: async routes => {
      const found = new Map<string, CelebrationPage>()
      const from = hive()
      for (const route of routes) {
        const tile = await readCelebrationTile(route, from)
        if (tile.state === 'unread') throw new Error('a lit tile could not be read')
        if (tile.state === 'page' && tile.page.meaning === meaning) found.set(tile.sig, tile.page)
      }
      worked = found
      return [...found.keys()]
    },
    closureOf: async members => [...new Set(members.flatMap(sig => worked.get(sig)?.pictures ?? []))],
  }
}

/**
 * What lit tiles leave in the pool of celebrations: each celebration a lit
 * tile holds, and beside it what it names (its templates, its look, its
 * picture), so somebody who keeps a copy can have it whole from this host.
 */
export function celebrationContribution(hive: () => CelebrationHive | null = liveCelebrationHive): PoolContribution {
  let worked = new Map<string, CelebrationDocument>()
  return {
    meaning: LIFE_CELEBRATION_MEANING,
    label: { key: 'celebration.pool.places', one: '{count} celebration', other: '{count} celebrations' },
    membersOf: async routes => {
      const found = new Map<string, CelebrationDocument>()
      const from = hive()
      for (const route of routes) {
        const tile = await readCelebrationTile(route, from)
        if (tile.state === 'unread') throw new Error('a lit tile could not be read')
        if (tile.state === 'celebration') found.set(tile.sig, tile.celebration)
      }
      worked = found
      return [...found.keys()]
    },
    closureOf: async members => [...new Set(members.flatMap(sig => {
      const doc = worked.get(sig)
      return doc ? [...doc.templates, ...(doc.look ? [doc.look] : []), ...(doc.picture ? [doc.picture] : [])] : []
    }))],
  }
}

// ── reading ─────────────────────────────────────────────────────────────────

/** One page as the family's hosts offer it. */
export interface SharedPage {
  readonly sig: string
  readonly bytes: Uint8Array
  readonly page: CelebrationPage
  /** Every host that offers it, the first it was read from first. */
  readonly hosts: readonly string[]
}

/** The keeper's own host as a zone; '' where none is named. */
export async function celebrationOwnHost(io: OfferedReadIo = {}): Promise<string> {
  try { return zoneDoor((await (io.own ?? liveOfferedReadIo().own)())?.host ?? '') } catch { return '' }
}

/**
 * The hosts this reader takes from: on a published door that door alone; in a
 * hive the hive's own shelf, which is the keeper's own host, then the hosts
 * they follow, less those they switched off.
 */
export async function celebrationReadHosts(): Promise<string[]> {
  const door = celebrationDoor()
  if (door) return [door]
  try { return [...await contentZones()] } catch { return [] }
}

/** Begin following a host. Its zone, or '' when the text names none or it could not be kept. */
export async function followCelebrationHost(typed: unknown): Promise<string> {
  try { return await addCommunityHost(String(typed ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '')) } catch { return '' }
}

/** One celebration as the hosts read offer it. */
export interface SharedCelebration {
  readonly sig: string
  readonly bytes: Uint8Array
  readonly celebration: CelebrationDocument
  /** Every host that offers this very document. */
  readonly hosts: readonly string[]
}

/** Every celebration the given hosts offer, one row per signature, by name. Never throws. */
export async function readSharedCelebrations(hosts: readonly string[], io?: OfferedReadIo): Promise<SharedCelebration[]> {
  const out: SharedCelebration[] = []
  try {
    const members = await readOfferedPools(hosts, LIFE_CELEBRATION_MEANING, { maxMemberBytes: CELEBRATION_LIMITS.documentBytes, ...(io ? { io } : {}) })
    for (const member of members) {
      const parsed = await parseCelebration(member.bytes, member.sig)
      if (parsed.ok) out.push({ sig: parsed.sig, bytes: parsed.bytes, celebration: parsed.celebration, hosts: member.hosts })
    }
  } catch { /* what was read stands */ }
  return out.sort((a, b) => a.celebration.title.localeCompare(b.celebration.title) || (a.sig < b.sig ? -1 : 1))
}

/**
 * Who keeps a celebration: every host that offers one of this id, whatever
 * each keeper has since changed on their own copy.
 */
export const celebrationKeepers = (id: string, shared: readonly SharedCelebration[]): string[] =>
  [...new Set(shared.filter(one => one.celebration.id === id).flatMap(one => one.hosts))]

/**
 * The celebrations there are to keep a copy of: one for each id, the copy the
 * most hosts offer, with every host that keeps that id. `held`: ids this hive
 * has a tile of already, which are left out.
 */
export function celebrationsToFollow(shared: readonly SharedCelebration[], held: ReadonlySet<string> = new Set()): SharedCelebration[] {
  const byId = new Map<string, SharedCelebration>()
  for (const one of shared) {
    if (held.has(one.celebration.id)) continue
    const best = byId.get(one.celebration.id)
    if (!best || one.hosts.length > best.hosts.length) byId.set(one.celebration.id, one)
  }
  return [...byId.values()].map(one => ({ ...one, hosts: celebrationKeepers(one.celebration.id, shared) }))
}

/**
 * Every page of this celebration the given hosts offer, newest first, one row
 * per signature. A member that does not read as a page, belongs to another
 * celebration, or does not fit its template is left out. Never throws.
 */
export async function readSharedPages(
  celebration: Pick<CelebrationDocument, 'id'>, templates: readonly CelebrationTemplate[], hosts: readonly string[],
  io?: OfferedReadIo,
): Promise<SharedPage[]> {
  const pages = new Map<string, SharedPage>()
  try {
    const byMeaning = new Map(templates.map(template => [template.meaning, template] as const))
    const read = await Promise.all([...byMeaning.keys()].map(meaning =>
      readOfferedPools(hosts, meaning, { maxMemberBytes: CELEBRATION_LIMITS.pageBytes, ...(io ? { io } : {}) }).catch(() => [])))
    for (const members of read) {
      for (const member of members) {
        const parsed = await parseCelebrationPage(member.bytes, member.sig)
        if (!parsed.ok || parsed.page.of !== celebration.id) continue
        const template = byMeaning.get(parsed.page.meaning)
        if (!template || !pageFits(parsed.page, template)) continue
        pages.set(parsed.sig, { sig: parsed.sig, bytes: parsed.bytes, page: parsed.page, hosts: member.hosts })
      }
    }
  } catch { /* what was read stands */ }
  return [...pages.values()].sort((a, b) => b.page.when - a.page.when)
}

/** The bytes a host serves under a signature, checked by their own hash; null where it has none that small. */
export const sharedAtom = (host: string, sig: string, limit: number, io: OfferedReadIo = {}): Promise<Uint8Array | null> =>
  (io.atom ?? liveOfferedReadIo().atom)(host, sig, limit).catch(() => null)

/** Is there a host this hive may publish to: without one a page is kept and cannot be shared. */
export const celebrationCanPublish = (): boolean => {
  try {
    const sync = get<{ publicHostDomain?(): string; ownHostDomain?(): string }>('@diamondcoreprocessor.com/HostSyncService')
    return !!zoneDoor(sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || '')
  } catch { return false }
}
