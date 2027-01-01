// revolucionstyle.com/journal/desk/desk-send.ts
//
// A VISITOR'S ENTRY, SENT TO THE SITE THEY WROTE IT ON (D-52, jwize
// 2026-12-23: "saves to your own domain or a preview for the hosts domain").
//
// The sending itself is every feature's (pools/waiting-send.ts); this file
// says what a journal entry is when it is sent, and holds how it was sent.
//
// Nothing is sent but by the visitor's own press, one entry at a time, and
// only where the site's owner takes entries (desk-seal.ts DESK_ROOT in their
// index). It goes sealed: the host carries it and cannot read it. The site's
// own origin is the only one asked.
//
// EACH ENTRY HAS A KEY OF ITS OWN, drawn when it is first sent and held with
// it on the device (entry/visitor-entries.ts). It names nobody, and two
// entries by one person cannot be told to be. Held, because only that key can
// send the entry again after a change, or take it back.
//
// WORDS AND ANSWERS ONLY. A pool takes no pictures, and a signature in an
// entry would name something the owner cannot fetch: photos and a kept room
// setting stay on the device, and the page says so.

import { isSignature } from '@hypercomb/core'
import { waitingSender, type SendOutcome, type SentStanding, type TakeBackOutcome } from '../../../pools/waiting-send.js'
import { parseCigarRecord } from '../../cigar/cigar-record.js'
import { liveEntryHive } from '../entry/entry-create.js'
import { makeJournalPost, type MadeJournalPost } from '../entry/journal-document.js'
import { JOURNAL_STORE_KEY, type JournalStore } from '../entry/journal-store.js'
import { visitorEntries } from '../entry/visitor-entries.js'
import { DESK_ROOT, JOURNAL_WAITING } from './desk-seal.js'

export type { SendOutcome, SentStanding, TakeBackOutcome }

/** An entry as the site is sent it. Null where the tile holds none. */
export async function postOf(entry: readonly string[]): Promise<{ readonly sig: string; readonly post: MadeJournalPost } | null> {
  const store = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(JOURNAL_STORE_KEY) as Pick<JournalStore, 'read'> | undefined
  const read = await store?.read([...entry])
  if (read?.from !== 'journal' || !read.wordsHeld) return null
  const { when, cigar, setting, aspects, ratings, minutes, salt } = read.journal
  let words = null
  if (cigar) {
    const blob = await liveEntryHive()?.store.getResource?.(cigar)
    const record = blob ? await parseCigarRecord(new Uint8Array(await blob.arrayBuffer()), cigar) : null
    if (record?.ok) {
      const { brand, line, vitola, wrapper, origin } = record.record
      words = { brand, ...(line ? { line } : {}), ...(vitola ? { vitola } : {}), ...(wrapper ? { wrapper } : {}), ...(origin ? { origin } : {}) }
    }
  }
  const post = await makeJournalPost({
    when, salt,
    ...(words ? { cigar: words } : {}),
    ...(setting && !isSignature(setting) ? { setting } : {}),
    ...(read.text ? { words: { text: read.text } } : {}),
    ...(aspects ? { aspects } : {}), ...(ratings ? { ratings } : {}), ...(minutes ? { minutes } : {}),
  })
  return { sig: read.sig, post }
}

/** The journal's list, sent to as any waiting list is (pools/waiting-send.ts). What the public sees of a member is the same on every one. */
const sender = waitingSender({ kind: JOURNAL_WAITING, root: DESK_ROOT, plain: { name: 'Visitor', title: 'Journal entry' } })

export const deskSend = {
  /** The site's address, where it takes entries now; null anywhere else. Never rejects. */
  takes: (): Promise<string | null> => sender.takes(),

  /** Where the invite link lets the chat ask the site's AI; null where it does not. Never rejects. */
  asks: () => sender.asks(),
  /** The invite link this page was opened by; '' where it was opened by none. */
  link: () => sender.link(),

  /** Where an entry stands with the site; null, never sent. Never rejects. */
  standing: (entry: readonly string[], sig?: string): Promise<SentStanding | null> => sender.standing(visitorEntries.sent(entry), sig),

  async send(entry: readonly string[]): Promise<SendOutcome> {
    try {
      const done = await sender.send(async () => {
        const made = await postOf(entry)
        return made && { sig: made.sig, content: made.post.ok ? made.post.content : null }
      }, visitorEntries.sent(entry))
      if (done.sent) await visitorEntries.keepSent(entry, done.sent)
      return done.outcome
    } catch { return 'unreached' }
  },

  /** Take a sent entry back. One never sent is back already. */
  async takeBack(entry: readonly string[]): Promise<TakeBackOutcome> {
    const sent = visitorEntries.sent(entry)
    if (!sent) return 'back'
    try {
      const outcome = await sender.takeBack(sent)
      if (outcome !== 'unreached') await visitorEntries.keepSent(entry, null)
      return outcome
    } catch { return 'unreached' }
  },

  /** Forget what the site said (a spec). */
  forget(): void { sender.forget() },
}
