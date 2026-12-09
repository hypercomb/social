// revolucionstyle.com/journal/choices/live-choices.ts
//
// THE LIVE READS AND WRITES the shared choices use (shared-choices.ts,
// offer-choice.ts), taken from what the hive already runs: the feed reads of
// sharing/need-feeds.ts and the host offer of sharing/host-offer.ts. Nothing
// here is new protocol; it only adds the one read the offerer needs that no
// one else makes: the list record this person's OWN index names on a host,
// and the one stamp it writes with: `setHiveRoot` expecting the root it read
// (ROOT_MOVED when another tab or device moved it meanwhile).
//
// Exports; registers nothing.

import { fetchHiveIndex, ROOT_MOVED, setHiveRoot } from '../../../sharing/hive-pointer.js'
import { hostOfferDeps } from '../../../sharing/host-offer.js'
import { liveFeedDeps, type FeedDeps } from '../../../sharing/need-feeds.js'
import { needListOf } from '../../../sharing/need-lists.js'
import type { ChoiceOfferDeps, ChoiceStampResult, OfferedHere } from './offer-choice.js'

const SIG_RE = /^[0-9a-f]{64}$/

/** The reads a word's shared answers are read with, over `hosts` when named,
 *  else every host this hive knows. */
export const liveChoiceReadDeps = (hosts?: readonly string[]): FeedDeps => {
  const deps = liveFeedDeps()
  return hosts ? { ...deps, hosts: () => hosts } : deps
}

/** This hive's publishing key: the anchor it publishes for, else its own. */
const ownKey = async (): Promise<string> =>
  String(await (await import('../../../sharing/key-list.client.js')).publisherKeyHex()).trim().toLowerCase()

/**
 * What this person's own index names under `key` on `host`, read fresh. Only
 * a host that answers "no index here" or an index that names nothing is
 * `none`; an unreachable or forged index, or a record that does not read as a
 * list for `molecule`, is `unread`, so the offerer writes nothing over it.
 */
export const offeredHere = async (
  host: string,
  key: string,
  molecule: string,
  readJson: FeedDeps['readJson'] = liveFeedDeps().readJson,
  pubkey: () => Promise<string> = ownKey,
  fetchIndex: typeof fetchHiveIndex = fetchHiveIndex,
): Promise<OfferedHere> => {
  try {
    const me = await pubkey()
    if (!SIG_RE.test(me)) return { state: 'unread' }
    const read = await fetchIndex(host, me, undefined, { fresh: true })
    if (!read.ok) return read.reason === 'http' && read.status === 404 ? { state: 'none' } : { state: 'unread' }
    const sig = String(read.manifest.roots?.[key] ?? '').trim().toLowerCase()
    if (!sig) return { state: 'none' }
    if (!SIG_RE.test(sig)) return { state: 'unread' }
    const record = await needListOf(await readJson(sig, host), molecule)
    return record ? { state: 'held', values: record.values, sig } : { state: 'unread' }
  } catch {
    return { state: 'unread' }
  }
}

/** Name `sig` under `key` in this person's own index on `host` only while
 *  it still names `expect` (null: nothing). */
export const stampExpecting = async (
  host: string,
  key: string,
  sig: string,
  expect: string | null,
  setRoot: typeof setHiveRoot = setHiveRoot,
): Promise<ChoiceStampResult> => {
  const done = await setRoot(host, key, sig, {}, { expect })
  if (done.ok) return { ok: true }
  return done.reason === ROOT_MOVED ? { ok: false, reason: done.reason, moved: true } : { ok: false, reason: done.reason }
}

/** What this hive offers an answer with; null when the store or the host
 *  service is not loaded. The host offer's unguarded stamp is not carried. */
export const liveChoiceOfferDeps = (): ChoiceOfferDeps | null => {
  const offer = hostOfferDeps()
  if (!offer) return null
  return {
    put: offer.put,
    publish: offer.publish,
    now: offer.now,
    offered: (host, key, molecule) => offeredHere(host, key, molecule),
    stampExpecting: (host, key, sig, expect) => stampExpecting(host, key, sig, expect),
  }
}
