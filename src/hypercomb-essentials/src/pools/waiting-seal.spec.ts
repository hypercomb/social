import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { decrypt, getConversationKey } from 'nostr-tools/nip44'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { openWaiting, parseWaitingDesk, sealWaiting, waitingDeskBytes, type WaitingKind } from './waiting-seal.js'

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
    expect(await parseWaitingDesk(LETTERS, bytes, await sign(bytes))).toBeNull()
    expect(await parseWaitingDesk(GUESTS, bytes, 'd'.repeat(64))).toBeNull()
  })
})
