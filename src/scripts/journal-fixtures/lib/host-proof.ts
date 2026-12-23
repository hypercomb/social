// scripts/journal-fixtures/lib/host-proof.ts
//
// "A ROW POSTED TO ONE FIXTURE HOST IS READ FROM THE OTHER ORIGIN."
//
// What that honestly means, read against the plan and the two hosts' code:
//
//   THE READING PROVED HERE (host to host, the relay's carry):
//     ben, the publisher bound to the worker's zone, posts a `journal:entry`
//     row to the WORKER and nowhere else (the row, the list that names it,
//     his signed index that names the list). ana, the relay's writer, signs
//     the standing act on the RELAY: she follows the worker's zone and lists
//     `pool:journal:entry`. Asked for that pool, the relay then picks the row
//     up from the worker by itself (relay.js pickUpOffered, "a machine host
//     carries what its writers follow"). A reader who asks ONLY the relay's
//     origin gets ben's row: his key in the relay's listing, his index held
//     unchanged, the list, and the row's bytes hashing to their name.
//     Nobody pushed anything to the relay, and ben never spoke to it.
//
//   WHAT IS NOT PROVED, and cannot be on loopback:
//     the other direction. The worker's own pickup reads a followed zone over
//     https only (worker.js pickUpOffered), so a row posted to the relay is
//     never carried to the worker here. It stays where it was posted, which
//     the last checks show.
//
//   WHAT A READER STILL NEEDS:
//     the relay carries a row, not what the row names (B3 is the worker's).
//     The journal document a row points at stays on the host it was posted
//     to; a reader gets it by asking that origin too (the union of hosts).
//     A check records what the relay answers for it.

import { keyNamed, strangerKey, type FixtureKey } from './keys.js'
import {
  JOURNAL_ENTRY_MEANING, fixtureJournalRow, offerRows, offeredRootKey, putAtom, putIndex,
  readAtom, readIndex, readOffered, readOfferers, sha256Hex,
} from './protocol.js'

export interface ProofCheck { readonly name: string; readonly ok: boolean; readonly detail: string }

export interface ProofResult {
  readonly ok: boolean
  readonly checks: readonly ProofCheck[]
  /** Facts worth knowing that are not a pass or a fail. */
  readonly notes: readonly string[]
  readonly row: string
  readonly journal: string
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const short = (sig: string): string => `${sig.slice(0, 8)}…`
const text = (bytes: Uint8Array | null): string => bytes ? new TextDecoder().decode(bytes) : ''

export async function proveRowAcrossHosts(hosts: {
  readonly relay: { readonly origin: string; readonly zone: string }
  readonly worker: { readonly origin: string; readonly zone: string }
}, keys: readonly FixtureKey[], options: { label?: string } = {}): Promise<ProofResult> {
  const ana = keyNamed(keys, 'ana')
  const ben = keyNamed(keys, 'ben')
  const relay = hosts.relay.origin
  const worker = hosts.worker.origin
  const meaning = JOURNAL_ENTRY_MEANING
  const checks: ProofCheck[] = []
  const notes: string[] = []
  const check = (name: string, ok: boolean, detail: string): boolean => { checks.push({ name, ok, detail }); return ok }

  // A row no earlier run made: the label keeps two proofs on one pair of hosts apart.
  const label = options.label ?? new Date().toISOString()
  const journalDoc = new TextEncoder().encode(JSON.stringify({ fixture: 'journal document', cigar: 'Fixture Robusto', label }))
  const journalSig = sha256Hex(journalDoc)
  const row = fixtureJournalRow({ name: 'fixture-robusto', journal: journalSig })
  const rowSig = sha256Hex(row)

  // 1. Before anything is posted, neither origin has the row.
  check('before: the worker does not hold the row', (await readAtom(worker, rowSig)) === null, `GET ${worker}/${short(rowSig)}`)
  check('before: the relay does not hold the row', (await readAtom(relay, rowSig)) === null, `GET ${relay}/${short(rowSig)}`)

  // 2. ben posts the row to the worker, and only there.
  const offered = await offerRows(worker, ben, meaning, [row], { closure: [journalDoc] })
  check('ben posts the row to the worker', offered.ok, offered.ok ? `row ${short(rowSig)}, list ${short(offered.list)}, index signed by ${short(ben.pubkey)}` : offered.said)
  const workerListing = await readOfferers(worker, meaning)
  check('the worker lists ben as offering journal:entry', workerListing.includes(ben.pubkey), `listing: ${workerListing.map(short).join(', ') || 'nobody'}`)
  check('the relay still does not hold the row', (await readAtom(relay, rowSig)) === null, 'nothing was pushed to the relay')

  // 3. The fixture worker is no open door: its people store there, a key it does not know does not.
  const said = (put: { status: number; reason: string }): string => `PUT answered ${put.status}${put.reason ? ` ${put.reason}` : ''}`
  const friend = await putAtom(worker, ana, new TextEncoder().encode(`a friend's note ${label}`))
  check('ana, a friend of the worker, may store there', friend.ok, said(friend))
  const stranger = await putAtom(worker, strangerKey(), new TextEncoder().encode(`a stranger's note ${label}`))
  check('a key the worker does not know is refused there', !stranger.ok, said(stranger))

  // 4. ana signs the standing act on the relay: follow the worker's zone, list the pool.
  const followDoc = new TextEncoder().encode(JSON.stringify({ fixture: 'follow', zone: hosts.worker.zone }))
  const followPut = await putAtom(relay, ana, followDoc)
  check('ana, the relay writer, may store on the relay', followPut.ok, said(followPut))
  const refusedBen = await putAtom(relay, ben, new TextEncoder().encode(`not a writer ${label}`))
  check('ben, no writer of the relay and not live on its socket, is refused there', !refusedBen.ok, said(refusedBen))
  const actAt = Math.floor(Date.now() / 1000)
  const act = await putIndex(relay, ana, {
    roots: { [`follow:${hosts.worker.zone}`]: followPut.sig },
    listed: [offeredRootKey(meaning)],
  }, actAt)
  check(`ana follows ${hosts.worker.zone} and lists pool:journal:entry on the relay`, act.ok, `PUT index answered ${act.status}${act.reason ? ` ${act.reason}` : ''}`)

  // 5. Asked for the pool, the relay picks the row up from the worker. One ask is enough when the
  //    pickup runs inside it; a few more are allowed for a slow first pass.
  let relayListing: string[] = []
  for (let tries = 0; tries < 20; tries++) {
    relayListing = await readOfferers(relay, meaning)
    if (relayListing.includes(ben.pubkey)) break
    await sleep(300)
  }
  check('the relay now lists ben as offering journal:entry', relayListing.includes(ben.pubkey), `listing at ${relay}: ${relayListing.map(short).join(', ') || 'nobody'}`)

  // 6. THE READ: only the relay's origin is asked.
  const carriedIndex = await readIndex(relay, ben.pubkey)
  const ownIndex = await readIndex(worker, ben.pubkey)
  check("the relay serves ben's signed index unchanged", !!carriedIndex && !!ownIndex && carriedIndex.id === ownIndex.id && carriedIndex.sig === ownIndex.sig,
    carriedIndex ? `index ${short(carriedIndex.id)} verifies and is the one he signed for the worker` : 'no verified index at the relay')
  const fromRelay = await readAtom(relay, rowSig)
  check('the row is read back from the relay origin, and hashes to its name', !!fromRelay && Buffer.from(fromRelay).equals(Buffer.from(row)), `GET ${relay}/${short(rowSig)} gave ${fromRelay ? `${fromRelay.byteLength} bytes` : 'nothing'}`)
  const rows = await readOffered(relay, meaning)
  const mine = rows.find(one => one.sig === rowSig)
  check('a reader walking the relay alone (listing, index, list, row) arrives at the row', !!mine && mine.pubkey === ben.pubkey && text(mine.bytes) === text(row),
    `${rows.length} row(s) offered at ${relay}; ours ${mine ? `is there, under ${short(mine.pubkey)}` : 'is missing'}`)
  let parsed: Record<string, unknown> = {}
  try { parsed = JSON.parse(text(fromRelay)) as Record<string, unknown> } catch { parsed = {} }
  check('what came back is the journal:entry row that was posted', parsed[meaning] === 1 && parsed['name'] === 'fixture-robusto' && parsed['journal'] === journalSig, text(fromRelay).slice(0, 120))

  // 7. What the row names stays where it was posted.
  const namedAtRelay = await readAtom(relay, journalSig)
  const namedAtWorker = await readAtom(worker, journalSig)
  check('the journal document the row names is on the worker, where it was posted', !!namedAtWorker, `GET ${worker}/${short(journalSig)}`)
  notes.push(namedAtRelay
    ? `the relay also holds the journal document the row names (${short(journalSig)})`
    : `the relay carried the row but NOT the journal document it names (${short(journalSig)}): relay.js carries members only, so a reader asks the worker's origin for it`)

  // 8. The other direction does not happen on loopback, and the proof says so by showing it.
  const anaRow = fixtureJournalRow({ name: 'fixture-corona', journal: journalSig })
  const anaOffer = await offerRows(relay, ana, meaning, [anaRow], {
    index: { roots: { [`follow:${hosts.worker.zone}`]: followPut.sig }, listed: [offeredRootKey(meaning)] },
    // Her index is replaced by a newer one: a second later than the standing act, never the same second.
    createdAt: actAt + 1,
  })
  check('ana posts a row of her own to the relay', anaOffer.ok, anaOffer.said)
  await readOfferers(worker, meaning)
  const anaAtWorker = await readAtom(worker, sha256Hex(anaRow))
  check('NOT PROVED, shown: a row posted to the relay is not carried to the worker on loopback', anaAtWorker === null,
    anaAtWorker ? 'the worker holds it: read worker.js again, something changed' : `the worker reads a followed zone over https only; ${worker} does not hold ${short(sha256Hex(anaRow))}`)
  const union = new Map<string, string>()
  for (const origin of [relay, worker]) for (const one of await readOffered(origin, meaning)) union.set(one.sig, one.pubkey)
  check('a reader asking BOTH origins sees both rows (the union across hosts)', union.has(rowSig) && union.has(sha256Hex(anaRow)), `${union.size} row(s) in the union`)

  return { ok: checks.every(one => one.ok), checks, notes, row: rowSig, journal: journalSig }
}
