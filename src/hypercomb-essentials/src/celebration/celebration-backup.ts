// celebration/celebration-backup.ts
//
// BACKING UP WHAT THE FAMILY APPROVED (jwize 2026-12-24: "their families can
// share the responsibility of curating and backing up and sharing these
// peoples lives").
//
// A page is live where a keeper offers it. A page only one host offers is
// gone from the celebration the day that host is. So each keeper keeps the
// pages the other family hosts approved as tiles of their own, with the
// pictures they name, and offers them from their own host: the same bytes,
// the same signature, the same row (I1, M3). When every family host has done
// so, each carries the whole celebration and any one of them can go.
//
// A press, never a timer: a keeper carries a page because they chose to.
// A page whose tile the keeper already holds is left as it is, lit or not: a
// light put out here is this keeper's own curating, and a back up does not
// undo it.

import type { OfferedReadIo } from '../pools/offered-pool.js'
import { zoneDoor } from '../sharing/zone-door.js'
import { pageTitle, type CelebrationTemplate } from './celebration-document.js'
import { sharedAtom, type SharedPage } from './celebration-pool.js'
import {
  keepPageTile, liveCelebrationHive, sharePages, signatureOf,
  type CelebrationAtom, type CelebrationHive, type PageTile, type PagesPublished,
} from './celebration-store.js'

/** What one picture may weigh when it is carried: the most a host reads through for a carried row. */
export const BACKUP_PICTURE_BYTES = 4 * 1024 * 1024

/** The shared pages this keeper holds no tile of: what a back up would bring. */
export const pagesToBackUp = (shared: readonly SharedPage[], held: readonly Pick<PageTile, 'sig'>[]): SharedPage[] => {
  const mine = new Set(held.map(tile => tile.sig))
  return shared.filter(page => !mine.has(page.sig))
}

/** The family hosts that offer fewer of the shared pages than there are: who still has some to back up. */
export function hostsBehind(shared: readonly SharedPage[], hosts: readonly string[]): { readonly host: string; readonly lacks: number }[] {
  return hosts.map(host => zoneDoor(host)).filter(Boolean)
    .map(host => ({ host, lacks: shared.filter(page => !page.hosts.includes(host)).length }))
    .filter(one => one.lacks > 0)
}

export interface BackedUp {
  /** Pages now held as tiles here that were not before. */
  readonly kept: number
  /** Pages that could not be kept whole: a picture one names was not served. */
  readonly failed: number
  /** What publishing them came to; null where nothing was kept. */
  readonly published: PagesPublished | null
}

/**
 * Keep each page as a tile under the celebration, with its pictures read from
 * a host that offers it and checked by their own hash, then light and publish
 * them all at once. A page whose pictures could not all be read is not kept:
 * a page is carried whole or not at all.
 */
export async function backUpPages(
  celebration: readonly string[], pages: readonly SharedPage[], templates: readonly CelebrationTemplate[],
  options: { readonly io?: OfferedReadIo; readonly hive?: CelebrationHive | null; readonly share?: typeof sharePages; readonly locale?: string } = {},
): Promise<BackedUp> {
  const hive = options.hive === undefined ? liveCelebrationHive() : options.hive
  const routes: (readonly string[])[] = []
  let failed = 0
  for (const page of pages) {
    const atoms: CelebrationAtom[] = []
    let whole = true
    for (const picture of page.page.pictures ?? []) {
      let bytes: Uint8Array | null = null
      for (const host of page.hosts) {
        bytes = await sharedAtom(host, picture, BACKUP_PICTURE_BYTES, options.io)
        if (bytes && await signatureOf(bytes) === picture) break
        bytes = null
      }
      if (!bytes) { whole = false; break }
      atoms.push({ sig: picture, bytes, type: 'application/octet-stream' })
    }
    const template = templates.find(one => one.meaning === page.page.meaning)
    const kept = whole ? await keepPageTile(celebration, page, { atoms, title: pageTitle(page.page, template), quiet: true, ...(options.locale ? { locale: options.locale } : {}) }, hive) : null
    if (kept?.ok) { if (!kept.again) routes.push(kept.segments) } else failed++
  }
  const published = routes.length ? await (options.share ?? sharePages)(routes) : null
  return { kept: routes.length, failed, published }
}
