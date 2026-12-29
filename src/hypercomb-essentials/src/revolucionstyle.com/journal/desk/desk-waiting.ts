// revolucionstyle.com/journal/desk/desk-waiting.ts
//
// THE OWNER'S SIDE OF THE WAITING LIST (D-52, jwize 2026-12-23: "a list of
// not yet approved cigar items that the owner can look at in the viewer and
// publish"). In the owner's own hive, where the key that opens the entries is.
//
//   take    open the list at the page this journal is published on. A pool
//           lasts 31 days at most (the host's rule), then it is begun again
//           by another press; never by itself (D-19), and never while an entry
//           waits, since beginning again lets the last list go.
//   stop    take no more. What waits stays readable for 30 days.
//   read    what waits, opened by this device's key. Nothing is kept here.
//   publish one entry: kept as a tile of the owner's journal under its
//           writer's own signature (journal/keep/), lit and published as any
//           of theirs, then taken off the list. Each step finds the one before
//           it done, so a press that stopped half way is finished by the next.
//   decline take one off the list without keeping it; it can be put back.
//
// The list itself is every feature's (pools/waiting-owner.ts); this file says
// what a journal's is: its name, its template, how one entry reads, and what
// publishing one keeps.
//
// Off the list is the pool's own hidden list, named in the owner's index, so
// every one of their devices sees the same entries waiting.

import type { EntryRow } from '../../../pools/open-entries.js'
import {
  followWaitingHost, readWaitingList, setHostSeen, setWaitingAi, setWaitingOne, stopWaiting, takeWaiting,
  type WaitingDone, type WaitingHost, type WaitingListRead, type WaitingOne, type WaitingOwnerPlace,
} from '../../../pools/waiting-owner.js'
import type { EntryCreateDeps } from '../entry/entry-create.js'
import { announceEntry } from '../entry/entry-open.js'
import { parseJournalPost, type JournalPostDocument } from '../entry/journal-document.js'
import { bringJournalPosts } from '../keep/journal-keep.js'
import { journalFormTemplates } from '../offer/journal-form.js'
import { DESK_ROOT, JOURNAL_WAITING } from './desk-seal.js'

/** One entry waiting, opened: its row, the words-only document as its writer's page spelled it, and what it says. */
export type WaitingEntry = WaitingOne<JournalPostDocument>
export type WaitingRead = WaitingListRead<JournalPostDocument>

/** What a press came to: a reason in words where the pool gave one, '' where it did not. */
export type DeskDone = WaitingDone
export type PublishDone = { readonly ok: true } | { readonly ok: false; readonly kept: boolean; readonly reason: string }

/** A journal's list, as the shared waiting list is told it. */
const placeOf = (journal: readonly string[]): WaitingOwnerPlace<JournalPostDocument> => ({
  kind: JOURNAL_WAITING,
  root: DESK_ROOT,
  route: journal,
  parse: async content => {
    const post = await parseJournalPost(content)
    return post.ok ? post.said : null
  },
  template: async () => (await journalFormTemplates())[0] ?? null,
})

/** What waits; the list as it stands. Never rejects. */
export const readWaiting = (journal: readonly string[]): Promise<WaitingRead> => readWaitingList(placeOf(journal))

/** Make the link people send entries by, good from now for 31 days. */
export const takeEntries = (journal: readonly string[], title: string): Promise<DeskDone> => takeWaiting(placeOf(journal), title)

/** Let that link open the host's AI chat, or no more. */
export const letEntriesAsk = (journal: readonly string[], on: boolean): Promise<DeskDone> => setWaitingAi(placeOf(journal), on)

/** Somebody replied with a host of their own: follow it, once it says it is theirs; or take the reply off the list. */
export const followHost = (journal: readonly string[], one: WaitingHost): ReturnType<typeof followWaitingHost> => followWaitingHost(placeOf(journal), one)
export const leaveHost = (journal: readonly string[], one: WaitingHost): Promise<DeskDone> => setHostSeen(placeOf(journal), one)

/** Take no more. */
export const stopEntries = (journal: readonly string[]): Promise<DeskDone> => stopWaiting(placeOf(journal))

/** Take an entry off the list, or put it back on. */
export const setWaiting = (journal: readonly string[], row: Pick<EntryRow, 'signer' | 'page'>, waits: boolean): Promise<DeskDone> =>
  setWaitingOne(placeOf(journal), row, waits)

/** Keep one in the owner's journal and publish it. `post`: light and publish the tile, as the stamp does. */
export async function publishWaiting(
  journal: readonly string[], one: WaitingEntry, title: string,
  post: (entry: readonly string[]) => Promise<boolean>,
  create: EntryCreateDeps = {},
): Promise<PublishDone> {
  const kept = await bringJournalPosts([{ ...one.row, title, content: one.content }], undefined, {
    standing: () => journal,
    // One kept by an earlier press is found again by its tile, so it is asked for as if it were not here.
    held: async () => false,
    create: { announce: announceEntry, ...create },
  })
  const tile = kept.kept.find(each => each.home)
  if (!tile) return { ok: false, kept: false, reason: kept.reason ?? '' }
  if (!(await post(tile.segments).catch(() => false))) return { ok: false, kept: true, reason: '' }
  const off = await setWaiting(journal, one.row, false)
  return off.ok ? { ok: true } : { ok: false, kept: true, reason: off.reason }
}
