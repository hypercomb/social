// revolucionstyle.com/journal/desk/desk-seal.ts
//
// THE JOURNAL'S WAITING LIST, BY NAME (D-52): what the site's desk and a
// visitor's closed entry are called. The two shapes themselves, and the
// sealing, are every feature's (pools/waiting-seal.ts):
//
//   { "journal:desk": 1, record, sealed: [<NIP-44 payload>, ...], sealTo: [<key>, ...] }
//   { "journal:waiting": 1, to: [<NIP-44 payload>, ...], body: <base64> }
//
// `body` is the entry's words-only document (journal-document.ts).

import {
  WAITING_DESK_BYTES, WAITING_DESK_KEYS, openWaiting, parseWaitingDesk, sealWaiting, waitingDeskBytes,
  type WaitingDesk, type WaitingKind,
} from '../../../pools/waiting-seal.js'
import { JOURNAL_LIMITS } from '../entry/journal-document.js'

/** What a member of the waiting list is. Not `journal:entry`: nothing that reads entries may draw one. */
export const WAITING_MEANING = 'journal:waiting'
/** The key of the owner's index that names the desk, and the document's own mark. */
export const DESK_ROOT = 'journal:desk'
export const DESK_BYTES = WAITING_DESK_BYTES
/** The owner's devices an entry is sealed to: each costs the entry about 180 of its 4096 bytes. */
export const DESK_KEYS = WAITING_DESK_KEYS

export type JournalDesk = WaitingDesk

/** The journal's list, as the shared waiting list is told it. */
export const JOURNAL_WAITING: WaitingKind = Object.freeze({ desk: DESK_ROOT, meaning: WAITING_MEANING, openBytes: JOURNAL_LIMITS.postBytes })

export const deskBytes = (desk: JournalDesk): Uint8Array => waitingDeskBytes(JOURNAL_WAITING, desk)

export const parseDesk = (bytes: Uint8Array | null, sig: string): Promise<JournalDesk | null> => parseWaitingDesk(JOURNAL_WAITING, bytes, sig)

/** Close an entry's text to the desk's keys, by the key that will post it. */
export const sealEntry = (content: string, sealTo: readonly string[], secret: Uint8Array): Promise<string> =>
  sealWaiting(JOURNAL_WAITING, content, sealTo, secret)

/** Open an entry sealed to the desk's key at `index`; null where it is not one, or not for this key. */
export const openEntry = (text: string, index: number, decrypt: (payload: string) => Promise<string | null>): Promise<string | null> =>
  openWaiting(JOURNAL_WAITING, text, index, decrypt)
