// revolucionstyle.com/journal/follow/journal-interest-offer.ts
//
// HOW AN INTEREST TRAVELS (W3-09): by the convention every other row of the
// journal already leaves by, and no second protocol (plan section 10).
//
// A recommendation or a follow is kept on this device the moment it is said
// (journal-interest-keep.ts). It reaches anyone else only when the
// participant PUBLISHES: this contribution (pools/pool-contributions.ts)
// hands Publish the signed records that stand, and Publish leaves them as the
// members of the offered pool `pheromones:deposits` at the participant's own
// root domain (pools/offered-pool.ts): the records, a list of them, and one
// key in the participant's own signed index. A reader gathers that pool from
// the hosts they read (journal-interest-read.ts) and verifies every record
// for themselves.
//
// THE POOL IS THE DEPOSITS' OWN. documentation/pheromones.md names the
// transport a deposit will cross a hive boundary by as a handler scoped to
// `pheromones:deposits`; the offered pool of that meaning is that scope, said
// with what is built today. The journal invents no table of its own, so a
// later general deposits contribution replaces this one by registering under
// the same meaning (a later contribution takes an earlier one's place), and
// every reader keeps reading the same address.
//
// WHAT IS NAMED. Only what stands: a record taken back is no longer named,
// and with none standing the key is cleared, which is how an offered pool is
// withdrawn. The record that takes a word back is never sent: nothing is left
// on a host for it to answer.
//
// NOT A TILE'S ROW. A recommendation is not a tile, so the lit routes are not
// read: what the participant said travels with their Publish whichever tiles
// are lit. The Publish preview counts them before anything is sent.
//
// UNREAD IS NOT NONE. When the participant's own buckets could not be read,
// `membersOf` throws: Publish then leaves the pool as the host holds it,
// never shorter and never withdrawn (the contract in pool-contributions.ts).
// The same when the participant's key is a signer extension's and nothing has
// asked it yet this session, while this device keeps journal interests under
// some key: which of them are this device's is not known, and counting them
// is no reason to ask (the preview calls `membersOf` too). The pool is left
// as it is until anything has asked the key, which every other pool's stamp
// or withdrawal in the same Publish does.
//
// WHOSE INDEX. Publish stamps the index of the key the participant publishes
// under (sharing/key-list.client.ts `publisherKeyHex`): the anchor's, for a
// device bound to one, while the records are signed by the device's own key.
// A reader counts them as the anchor's when that host's key list for the
// anchor names the device (journal-interest-read.ts).
//
// Pure of side effects at import: it registers nothing. The bee
// (journal-follow.drone.ts) hands the contribution in.

import type { PoolContribution } from '../../../pools/pool-contributions.js'
import { followWord } from './journal-follow-words.js'
import { JOURNAL_INTEREST_POOL_MEANING } from './journal-interest.js'
import type { InterestKeepDeps } from './journal-interest-keep.js'

/** The count's words, read when the bar draws them, so they are in the language spoken then. */
const COUNT_LABEL: PoolContribution['label'] = Object.freeze({
  key: 'journal.follow.count',
  get one(): string { return followWord('journal.follow.count.one') },
  get other(): string { return followWord('journal.follow.count.other') },
})

/**
 * The journal's interests as a pool contribution: the records that stand,
 * newest first. The keeping is brought only when Publish asks, never at load.
 */
export function journalInterestContribution(deps: InterestKeepDeps = {}): PoolContribution {
  return {
    meaning: JOURNAL_INTEREST_POOL_MEANING,
    label: COUNT_LABEL,
    membersOf: async () => (await import('./journal-interest-keep.js')).standingOwnMembers(deps),
  }
}
