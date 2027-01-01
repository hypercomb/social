// pools/waiting-seal.ts
//
// A WAITING LIST'S TWO SHAPES: how a published place says it takes what
// visitors send, and how one thing sent is closed so that only the place's
// owner reads it. First built for the cigar journal (D-52, jwize 2026-12-23:
// "a list of not yet approved cigar items that the owner can look at in the
// viewer and publish"); here it is the same for any feature, which says only
// what its own words are (`WaitingKind`).
//
// The list itself is an open entry pool (pools/open-entries.ts), whose code is
// handed to people in a link. Whoever holds the link may post, and nobody
// else (documentation/invite-links.md). The owner's signed index names the
// list under a root key of the feature's own, with the code closed to the
// owner's devices, so that each of them can read the list and give the link:
//
//   { "<kind.desk>": 1, record, sealed: [<NIP-44 payload>, ...], sealTo: [<key>, ...] }
//
// `sealed` is the code once for each key of `sealTo`, by the first of them. A
// list from before there were links says its code in the open, as `nonce`, and
// is still read: every visitor may post to it until it ends.
//
// Whoever has the link can list the pool, so nothing readable may lie in it. A member
// carries neutral words in its public name and title, and as its content:
//
//   { "<kind.meaning>": 1, to: [<NIP-44 payload>, ...], body: <base64> }
//
// `body` is the feature's words-only document, deflated and sealed with a key
// drawn for this one sealing; `to` is that key, sealed to each of the desk's
// keys in the desk's order (the owner's devices).
//
// Both readers are strict and never throw. What is sent is a stranger's: what
// is inflated is capped at what the feature says one may hold.

import { SignatureService, isSignature } from '@hypercomb/core'

/** What one feature's waiting list is called. */
export interface WaitingKind {
  /** The mark of the desk document: `journal:desk`. */
  readonly desk: string
  /** What a member of the list is, and the mark of its closed content: `journal:waiting`. Never the meaning of
   *  what is published, so nothing that reads published members draws one that only waits. */
  readonly meaning: string
  /** The most bytes one opened document may hold. */
  readonly openBytes: number
}

export const WAITING_DESK_BYTES = 1024
/** The owner's devices a thing is sealed to: each costs it about 180 of a member's 4096 bytes. */
export const WAITING_DESK_KEYS = 3

export interface WaitingDesk {
  /** The pool's opening record, by signature. */
  readonly record: string
  /** With the record, the pool's address; '' where only the link says it. */
  readonly nonce: string
  readonly sealTo: readonly string[]
  /** The nonce, closed to each of `sealTo` in its order, by the first of them. */
  readonly sealed?: readonly string[]
}

const NONCE = /^[0-9a-f]{32}$/
/** A NIP-44 payload of something as short as a nonce. */
const SEALED = /^[A-Za-z0-9+/=]{40,200}$/
const utf8 = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

export const waitingDeskBytes = (kind: WaitingKind, desk: WaitingDesk): Uint8Array =>
  utf8.encode(JSON.stringify({ [kind.desk]: 1, record: desk.record, ...(desk.sealed ? { sealed: desk.sealed } : { nonce: desk.nonce }), sealTo: desk.sealTo }))

export async function parseWaitingDesk(kind: WaitingKind, bytes: Uint8Array | null, sig: string): Promise<WaitingDesk | null> {
  try {
    if (!bytes || bytes.byteLength > WAITING_DESK_BYTES || await SignatureService.sign(exact(bytes)) !== sig) return null
    const doc = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> | null
    const { record, nonce, sealed, sealTo } = doc ?? {}
    if (doc?.[kind.desk] !== 1 || !isSignature(record)) return null
    if (!Array.isArray(sealTo) || !sealTo.length || sealTo.length > WAITING_DESK_KEYS || !sealTo.every(key => isSignature(key))) return null
    if (sealed !== undefined) {
      const good = nonce === undefined && Array.isArray(sealed) && sealed.length === sealTo.length && sealed.every(one => typeof one === 'string' && SEALED.test(one))
      return good ? { record, nonce: '', sealTo: sealTo as string[], sealed: sealed as string[] } : null
    }
    return typeof nonce === 'string' && NONCE.test(nonce) ? { record, nonce, sealTo: sealTo as string[] } : null
  } catch { return null }
}

/** The nonce a desk closes, opened by the device whose key is `own`; '' where it is not one of the desk's. */
export async function openDeskNonce(desk: WaitingDesk, own: string, decrypt: (peer: string, payload: string) => Promise<string | null>): Promise<string> {
  try {
    const mine = desk.sealed?.[desk.sealTo.indexOf(own)]
    const nonce = mine ? await decrypt(desk.sealTo[0]!, mine) : ''
    return nonce && NONCE.test(nonce) ? nonce : ''
  } catch { return '' }
}

const to64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
const from64 = (text: string): Uint8Array => Uint8Array.from(atob(text), char => char.charCodeAt(0))

/** Pass bytes through a stream; null once more than `most` come out. */
async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, most: number): Promise<Uint8Array | null> {
  const writer = stream.writable.getWriter()
  // A refused write is heard by the read below.
  void writer.write(bytes as Uint8Array<ArrayBuffer>).catch(() => undefined)
  void writer.close().catch(() => undefined)
  const reader = stream.readable.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > most) { void reader.cancel().catch(() => undefined); return null }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.byteLength }
  return out
}

// The key is drawn for one sealing and never used again, so the counter starts at nothing.
const ONCE = { name: 'AES-GCM', iv: new Uint8Array(12) }

/** Close a document's text to the desk's keys, by the key that will post it. */
export async function sealWaiting(kind: WaitingKind, content: string, sealTo: readonly string[], secret: Uint8Array): Promise<string> {
  const { encrypt, getConversationKey } = await import('nostr-tools/nip44')
  const raw = crypto.getRandomValues(new Uint8Array(32))
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt'])
  const small = (await through(utf8.encode(content), new CompressionStream('deflate-raw'), Infinity))!
  const body = new Uint8Array(await crypto.subtle.encrypt(ONCE, key, small as Uint8Array<ArrayBuffer>))
  return JSON.stringify({ [kind.meaning]: 1, to: sealTo.map(one => encrypt(to64(raw), getConversationKey(secret, one))), body: to64(body) })
}

/** Open what was sealed to the desk's key at `index`; null where it is not one, or not for this key. */
export async function openWaiting(kind: WaitingKind, text: string, index: number, decrypt: (payload: string) => Promise<string | null>): Promise<string | null> {
  try {
    const doc = JSON.parse(text) as { to?: unknown; body?: unknown; [mark: string]: unknown } | null
    const mine = Array.isArray(doc?.to) ? doc.to[index] : null
    if (doc?.[kind.meaning] !== 1 || typeof mine !== 'string' || typeof doc.body !== 'string') return null
    const raw = await decrypt(mine)
    if (!raw) return null
    const key = await crypto.subtle.importKey('raw', from64(raw) as Uint8Array<ArrayBuffer>, 'AES-GCM', false, ['decrypt'])
    const small = new Uint8Array(await crypto.subtle.decrypt(ONCE, key, from64(doc.body) as Uint8Array<ArrayBuffer>))
    const bytes = await through(small, new DecompressionStream('deflate-raw'), kind.openBytes)
    return bytes && new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch { return null }
}
