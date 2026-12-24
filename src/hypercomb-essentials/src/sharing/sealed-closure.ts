// sharing/sealed-closure.ts
//
// A PRIVATE VERSION OF A BRANCH, AS BYTES (documentation/sealed-audiences.md, items 4 and 5; jwize 2026-10-25: "we can
// send the encrypted information there … and then the participants get the key to view it").
//
// The closure is every atom the branch's head reaches. Each atom is sealed convergently (content-cipher `sealAtom`), so
// the ciphertext has a signature of its own and a host carries it like any bytes. The KEY INDEX maps each plaintext
// signature to its ciphertext signature and key; it is itself sealed under the DOOR SECRET (`sealToSecret`), and the door
// secret reaches participants in an envelope (sealed-envelope.ts). Reading reverses it: secret → key index → for any
// plaintext signature a layer names, fetch the ciphertext, open it, and CHECK that the plaintext hashes to the signature
// asked for before handing it on. Plaintext is never written under the ciphertext's signature.
//
// Pure: bytes in, bytes out; fetching and uploading are injected.

import { SignatureService, openAtom, openWithSecret, sealAtom, sealToSecret } from '@hypercomb/core'
import { collectSigsDeep } from './decoration-closure.js'

const SIG = /^[0-9a-f]{64}$/
const KEY = /^[0-9a-f]{64}$/
export const CLOSURE_ATOMS_MAX = 20_000
export const KEY_INDEX_VERSION = 1

export type KeyIndex = {
  readonly v: 1
  /** The plaintext signature of the branch's head. */
  readonly head: string
  /** Per plaintext signature: the ciphertext's signature and the key that opens it. */
  readonly atoms: Readonly<Record<string, { readonly c: string; readonly k: string }>>
}

const hex = (bytes: Uint8Array): string => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
const unhex = (text: string): Uint8Array => Uint8Array.from(text.match(/../g)!.map(pair => parseInt(pair, 16)))
const toBuffer = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
export const signBytes = (bytes: Uint8Array): Promise<string> => SignatureService.sign(toBuffer(bytes))

/** Every atom `head` reaches that `getBytes` holds, by presence: JSON atoms are searched for the signatures they name.
 *  `limit` stops the walk at that many atoms (a shared branch); a whole-hive backup passes Infinity. */
export async function collectClosure(
  head: string,
  getBytes: (sig: string) => Promise<Uint8Array | null>,
  limit: number = CLOSURE_ATOMS_MAX,
): Promise<Map<string, Uint8Array>> {
  const found = new Map<string, Uint8Array>()
  if (!SIG.test(head)) return found
  const queue = [head]
  const seen = new Set<string>(queue)
  let at = 0
  while (at < queue.length && found.size < limit) {
    const sig = queue[at++]!
    const bytes = await getBytes(sig)
    if (!bytes) continue
    found.set(sig, bytes)
    let parsed: unknown
    try { parsed = JSON.parse(new TextDecoder().decode(bytes)) } catch { continue }
    for (const next of collectSigsDeep(parsed)) if (!seen.has(next)) { seen.add(next); queue.push(next) }
  }
  return found
}

/** How many atoms are sealed at once.
 *
 *  Sealing an atom is five trips to the platform's crypto (a hash to check it, a hash and a derivation for its key, the
 *  cipher, a hash of what it made), and each trip leaves this thread and comes back as a task: the work is
 *  microseconds, the wait for the answer is not, and that wait grows with how busy the machine is. One atom after
 *  another, a whole hive is a hundred thousand of those waits end to end. Measured 2026-12-08 on two cores kept busy:
 *  two thousand atoms took 159 seconds to seal one at a time, four to eight seconds sixteen at a time, and two seconds
 *  thirty-two at a time — and a tab that is also drawing is a busy machine. With several atoms in flight their answers
 *  come back together and share one wait. Every sealed atom is held until the upload anyway, so the lanes only bound
 *  how much crypto is in flight, not what is kept. */
const SEAL_LANES = 32

/** An atom of a closure that did not seal: refused, or `threw` when the platform's crypto gave out on it. */
type SealFailure = { readonly at: number; readonly threw?: { readonly error: unknown } }

/** Seal a closure atom by atom. Refuses an atom whose bytes are not what its signature says.
 *
 *  Many atoms are in flight at once (SEAL_LANES), and the answer is still the one sealing them in order gave: the first
 *  atom in the closure's order that fails decides — null when it was refused, its error thrown when the crypto gave out
 *  on it — whichever lane happens to find out first, and every lane has stopped before the answer is given, so nothing
 *  is sealed or said after it. `onSealed(done, total)` says that the closure's first `done` atoms are sealed: (0, total)
 *  first, then each time that run grows, up to (total, total). The run cannot pass an atom still in flight or one that
 *  failed, and once any atom has failed nothing more is said — so a refused closure never reports an atom past the
 *  refused one, as one atom at a time never did. */
export async function sealClosure(
  atoms: ReadonlyMap<string, Uint8Array>,
  head: string,
  options: { salt?: Uint8Array; onSealed?: (done: number, total: number) => void } = {},
): Promise<{ keyIndex: KeyIndex; sealed: Map<string, Uint8Array> } | null> {
  if (!SIG.test(head) || !atoms.has(head)) return null
  const entries = [...atoms]
  // Kept by position, so the key index and the upload keep the closure's own order however the lanes finish.
  const results: { cipherSig: string; bytes: Uint8Array; key: string }[] = new Array(entries.length)
  // Atoms are taken in the closure's order, so every atom before a failed one was taken before it and is waited for
  // below: the earliest failure among them is the one sealing in order would have met first.
  let failed = null as SealFailure | null
  const fail = (at: number, threw?: { error: unknown }): void => {
    if (!failed || at < failed.at) failed = threw ? { at, threw } : { at }
  }
  let next = 0
  let sealedRun = 0
  options.onSealed?.(0, entries.length)
  const lane = async (): Promise<void> => {
    while (!failed && next < entries.length) {
      const at = next++
      const [sig, bytes] = entries[at]!
      try {
        // One atom that is not what its signature says refuses the whole closure, and no lane takes another.
        if (!SIG.test(sig) || (await signBytes(bytes)) !== sig) { fail(at); return }
        const atom = await sealAtom(bytes, options.salt ? { secret: options.salt } : undefined)
        results[at] = { cipherSig: await signBytes(atom.bytes), bytes: atom.bytes, key: hex(atom.key) }
        // A lane that finishes its atom after another atom failed says nothing: the closure is already lost.
        if (failed) return
        const from = sealedRun
        while (sealedRun < entries.length && results[sealedRun]) sealedRun++
        if (sealedRun > from) options.onSealed?.(sealedRun, entries.length)
      } catch (error) {
        // Caught here, never let out of the lane: a lane that rejected would end the wait below while the others were
        // still sealing, and the answer would be whichever error came first in time.
        fail(at, { error })
        return
      }
    }
  }
  // No lane rejects, so this waits for every atom in flight.
  await Promise.all(Array.from({ length: Math.min(SEAL_LANES, entries.length) }, lane))
  if (failed) {
    if (failed.threw) throw failed.threw.error
    return null
  }
  const sealed = new Map<string, Uint8Array>()
  const index: Record<string, { c: string; k: string }> = {}
  for (let at = 0; at < entries.length; at++) {
    const result = results[at]!
    sealed.set(result.cipherSig, result.bytes)
    index[entries[at]![0]] = { c: result.cipherSig, k: result.key }
  }
  return { keyIndex: { v: KEY_INDEX_VERSION, head, atoms: index }, sealed }
}

/** The key index sealed under the door secret: its bytes and its signature (what an envelope's `door` names). */
export async function sealKeyIndex(keyIndex: KeyIndex, secretHex: string): Promise<{ bytes: Uint8Array; sig: string } | null> {
  if (!KEY.test(secretHex)) return null
  const bytes = await sealToSecret(new TextEncoder().encode(JSON.stringify(keyIndex)), unhex(secretHex))
  return { bytes, sig: await signBytes(bytes) }
}

/** The key index a door secret opens, believed only as far as its shape; null for anything else. */
export async function openKeyIndex(doorBytes: Uint8Array, secretHex: string): Promise<KeyIndex | null> {
  if (!KEY.test(secretHex)) return null
  const plain = await openWithSecret(doorBytes, unhex(secretHex))
  if (!plain) return null
  let raw: Record<string, unknown>
  try { raw = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown> } catch { return null }
  if (raw?.['v'] !== KEY_INDEX_VERSION || !SIG.test(String(raw['head'] ?? ''))) return null
  const given = raw['atoms']
  if (!given || typeof given !== 'object' || Array.isArray(given)) return null
  const atoms: Record<string, { c: string; k: string }> = {}
  for (const [sig, value] of Object.entries(given as Record<string, unknown>)) {
    const entry = value as { c?: unknown; k?: unknown } | null
    if (!SIG.test(sig) || !entry || !SIG.test(String(entry.c ?? '')) || !KEY.test(String(entry.k ?? ''))) return null
    atoms[sig] = { c: String(entry.c), k: String(entry.k) }
  }
  return { v: KEY_INDEX_VERSION, head: String(raw['head']), atoms }
}

/** One plaintext atom, by the signature a layer names it with: fetch the ciphertext, open it, and hand it over only if
 *  it hashes to that signature. Null for an atom the index does not hold, a ciphertext that is missing, tampered or does
 *  not open, or plaintext that is not what was asked for. */
export async function openFromIndex(
  keyIndex: KeyIndex,
  plainSig: string,
  fetchBytes: (sig: string) => Promise<Uint8Array | null>,
): Promise<Uint8Array | null> {
  const entry = keyIndex.atoms[plainSig]
  if (!entry) return null
  const cipher = await fetchBytes(entry.c)
  if (!cipher || (await signBytes(cipher)) !== entry.c) return null
  const plain = await openAtom(cipher, unhex(entry.k))
  if (!plain || (await signBytes(plain)) !== plainSig) return null
  return plain
}
