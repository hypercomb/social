import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { decrypt, encrypt, getConversationKey } from 'nostr-tools/nip44'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { openDeskNonce, openWaiting, parseWaitingDesk, sealWaiting, waitingDeskBytes, type WaitingKind } from './waiting-seal.js'

// The waiting list is one part many features use. Two features' lists must
// never read as each other's: what was sent to a guest book is not a journal
// entry, whatever key opens it.

const GUESTS: WaitingKind = { desk: 'guests:desk', meaning: 'guests:waiting', openBytes: 4096 }
const LETTERS: WaitingKind = { desk: 'letters:desk', meaning: 'letters:waiting', openBytes: 64 }

const opener = (secret: Uint8Array, peer: string) => async (payload: string): Promise<string | null> => decrypt(payload, getConversationKey(secret, peer))
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer)

describe('a waiting list, for any feature', () => {
  const owner = generateSecretKey(), writer = generateSecretKey()
  const to = [getPublicKey(owner)], by = getPublicKey(writer)

  it('opens what was sealed for its own kind, and only that', async () => {
    const sealed = await sealWaiting(GUESTS, 'We were neighbours for thirty years.', to, writer)
    expect(sealed).not.toContain('neighbours')
    expect(await openWaiting(GUESTS, sealed, 0, opener(owner, by))).toBe('We were neighbours for thirty years.')
    expect(await openWaiting(LETTERS, sealed, 0, opener(owner, by))).toBeNull()
  })

  it('opens no more than its kind may hold', async () => {
    const sealed = await sealWaiting(LETTERS, 'a'.repeat(65), to, writer)
    expect(await openWaiting(LETTERS, sealed, 0, opener(owner, by))).toBeNull()
    expect(await openWaiting(LETTERS, await sealWaiting(LETTERS, 'a'.repeat(64), to, writer), 0, opener(owner, by))).toBe('a'.repeat(64))
  })

  it('reads a desk under its own kind and its own name only', async () => {
    const desk = { record: 'a'.repeat(64), nonce: 'b'.repeat(32), sealTo: ['c'.repeat(64)] }
    const bytes = waitingDeskBytes(GUESTS, desk)
    expect(await parseWaitingDesk(GUESTS, bytes, await sign(bytes))).toEqual(desk)
    expect(new TextDecoder().decode(bytes)).toContain(desk.nonce)
    expect(await parseWaitingDesk(LETTERS, bytes, await sign(bytes))).toBeNull()
    expect(await parseWaitingDesk(GUESTS, bytes, 'd'.repeat(64))).toBeNull()
  })

  it('says a link\'s code to the owner\'s devices alone', async () => {
    const other = generateSecretKey(), nonce = '0123456789abcdef'.repeat(2)
    const sealTo = [getPublicKey(owner), getPublicKey(other)]
    const sealed = sealTo.map(key => encrypt(nonce, getConversationKey(owner, key)))
    const bytes = waitingDeskBytes(GUESTS, { record: 'a'.repeat(64), nonce, sealTo, sealed })
    expect(new TextDecoder().decode(bytes), 'not in the open, though it was handed in').not.toContain(nonce)
    const desk = (await parseWaitingDesk(GUESTS, bytes, await sign(bytes)))!
    expect(desk).toEqual({ record: 'a'.repeat(64), nonce: '', sealTo, sealed })
    const as = (secret: Uint8Array) => async (peer: string, payload: string): Promise<string | null> => decrypt(payload, getConversationKey(secret, peer))
    expect(await openDeskNonce(desk, sealTo[0]!, as(owner))).toBe(nonce)
    expect(await openDeskNonce(desk, sealTo[1]!, as(other))).toBe(nonce)
    expect(await openDeskNonce(desk, by, as(writer))).toBe('')
    expect(await openDeskNonce(desk, sealTo[0]!, as(writer)), 'a key that is not the one it says').toBe('')
  })

  it('refuses a desk that says its code both ways, or to fewer devices than it names', async () => {
    const key = getPublicKey(owner), sealed = [encrypt('b'.repeat(32), getConversationKey(owner, key))]
    for (const odd of [{ sealed, nonce: 'b'.repeat(32), sealTo: [key] }, { sealed, sealTo: [key, by] }, { sealed: ['no'], sealTo: [key] }, { sealTo: [key] }]) {
      const bytes = new TextEncoder().encode(JSON.stringify({ 'guests:desk': 1, record: 'a'.repeat(64), ...odd }))
      expect(await parseWaitingDesk(GUESTS, bytes, await sign(bytes))).toBeNull()
    }
  })
})
