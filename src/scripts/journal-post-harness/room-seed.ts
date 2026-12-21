// scripts/journal-post-harness/room-seed.ts
//
// THE STUB HOST'S ROOM, made by the journal's own code (bundled for Node by
// bundle-post.ts): an opening record for the journal, the journal's default
// form, the pool's address and name, and two posts already in the room from
// other phones, each signed with a key of its own. And the one check the stub
// makes of a PUT: that the body is a member of this pool by this name, read
// the way any reader reads it.

import './shim.js'
import { generateSecretKey } from 'nostr-tools/pure'
import {
  entryPoolAddress, entryPoolName, entryRecordBytes, newEntryPage, readEntryMember, signEntryMember,
} from '../../hypercomb-essentials/src/pools/open-entries.js'
import { defaultJournalForm } from '../../hypercomb-essentials/src/revolucionstyle.com/journal/offer/journal-form.js'
import { journalPostEntry, type JournalPostFields } from '../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post-entry.js'

export interface Room {
  readonly title: string
  readonly record: string
  readonly nonce: string
  readonly address: string
  readonly pool: string
  readonly by: string
  readonly until: number
  /** The atoms the host serves at `/<sig>`: the record and the form. */
  readonly atoms: ReadonlyMap<string, Uint8Array>
  /** The members already in the room, by name, in the order they were posted. */
  readonly members: Map<string, Uint8Array>
}

const sha = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer as ArrayBuffer)), b => b.toString(16).padStart(2, '0')).join('')

const SEEDED: readonly (Omit<JournalPostFields, 'name'> & { name: string; ago: number })[] = [
  { name: 'Ben', ago: 1_500, cigar: { brand: 'Padrón', line: '1964 Anniversary', vitola: 'Torpedo' }, aspects: { moment: 'Evening, Close friends', pairing: 'Añejo rum' }, lines: 'Cocoa all the way down.', ratings: { draw: 4, overall: 5 } },
  { name: 'Cleo', ago: 900, cigar: { brand: 'Arturo Fuente', vitola: 'Hemingway' }, aspects: { moment: 'Evening, Patio' }, ratings: { burn: 3, overall: 4 } },
]

export async function makeRoom(nowSeconds: number): Promise<Room> {
  const made = await defaultJournalForm()
  if (!made.ok) throw new Error('journal-post-harness: the default form does not read')
  const by = 'b'.repeat(64)
  const until = nowSeconds + 6 * 3600
  const title = 'Friday at the lounge'
  const recordBytes = entryRecordBytes({ meaning: 'journal:entry', title, template: made.sig, by, until })
  const record = await sha(recordBytes)
  const nonce = '0123456789abcdef0123456789abcdef'
  const address = await entryPoolAddress(record, nonce)
  const pool = await entryPoolName(address, by, until)
  const members = new Map<string, Uint8Array>()
  for (const one of SEEDED) {
    const at = nowSeconds - one.ago
    const built = await journalPostEntry(made.form, one, { when: at, salt: 'f'.repeat(32) })
    if (!built.ok) throw new Error(`journal-post-harness: ${built.reason}`)
    const signed = await signEntryMember({ pool, page: newEntryPage(), name: built.name, title: built.title, content: built.content, createdAt: at }, generateSecretKey())
    if (!signed.ok) throw new Error(`journal-post-harness: ${signed.reason}`)
    members.set(signed.name, signed.body)
  }
  return { title, record, nonce, address, pool, by, until, atoms: new Map([[record, recordBytes], [made.sig, made.bytes]]), members }
}

/** Is `body` a member of `pool` named `name`? The stub keeps nothing else. */
export async function isMemberOf(body: Uint8Array, pool: string, name: string): Promise<boolean> {
  return !!await readEntryMember(body, pool, name)
}
