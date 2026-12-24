import { describe, expect, it } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import { decrypt, getConversationKey } from 'nostr-tools/nip44'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { WAITING_MEANING, deskBytes, openEntry, parseDesk, sealEntry } from './desk-seal.js'

const opener = (secret: Uint8Array, peer: string) => async (payload: string): Promise<string | null> => decrypt(payload, getConversationKey(secret, peer))
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer)

describe('an entry closed to the desk', () => {
  const owner = generateSecretKey(), other = generateSecretKey(), writer = generateSecretKey()
  const to = [getPublicKey(owner), getPublicKey(other)], by = getPublicKey(writer)

  it('opens with either device\'s key, at its own place, and with no other', async () => {
    const said = '{"words":"Céder et cacao, 雪茄"}', sealed = await sealEntry(said, to, writer)
    expect(sealed).not.toContain('cacao')
    expect(await openEntry(sealed, 0, opener(owner, by))).toBe(said)
    expect(await openEntry(sealed, 1, opener(other, by))).toBe(said)
    expect(await openEntry(sealed, 0, opener(other, by))).toBeNull()
    expect(await openEntry(sealed, 2, opener(owner, by))).toBeNull()
  })

  it('answers null for what is not one, or was changed', async () => {
    const sealed = JSON.parse(await sealEntry('words', to, writer)) as { body: string }
    const cut = JSON.stringify({ ...sealed, body: `${sealed.body.slice(0, -8)}AAAAAAA=` })
    for (const text of ['', 'null', '[]', '{}', `{"${WAITING_MEANING}":1,"to":[1],"body":""}`, cut]) expect(await openEntry(text, 0, opener(owner, by))).toBeNull()
  })

  it('does not inflate past what an entry may hold', async () => {
    const sealed = await sealEntry('a'.repeat(5_000_000), to, writer)
    expect(sealed.length).toBeLessThan(20_000)
    expect(await openEntry(sealed, 0, opener(owner, by))).toBeNull()
  })
})

describe('the desk an owner names', () => {
  const desk = { record: 'a'.repeat(64), nonce: 'b'.repeat(32), sealTo: ['c'.repeat(64)] }

  it('reads back what was written, under its own name only', async () => {
    const bytes = deskBytes(desk)
    expect(await parseDesk(bytes, await sign(bytes))).toEqual(desk)
    expect(await parseDesk(bytes, 'd'.repeat(64))).toBeNull()
    expect(await parseDesk(null, 'd'.repeat(64))).toBeNull()
  })

  it('refuses one that seals to nobody, to too many, or to what is no key', async () => {
    for (const sealTo of [[], Array(4).fill('c'.repeat(64)), ['nobody']]) {
      const bytes = deskBytes({ ...desk, sealTo })
      expect(await parseDesk(bytes, await sign(bytes))).toBeNull()
    }
  })
})
