// @vitest-environment node
// messages/message-document.spec.ts : the formats and the sealing, with real keys.

import { describe, expect, it } from 'vitest'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import * as nip44 from 'nostr-tools/nip44'
import {
  MESSAGE_LIMITS, boxBytes, boxOf, cardBytes, cardOf, cleanName, cleanWords, grown, inviteBytes, keptBytes, keptOf, listBytes, listLocator, listOf,
  newConversation, openInvite, openMessage, sealMessage, type OpenSealed,
} from './message-document.js'

const device = () => {
  const secret = generateSecretKey()
  const open: OpenSealed = async (peer, payload) => { try { return nip44.decrypt(payload, nip44.getConversationKey(secret, peer)) } catch { return null } }
  return { key: getPublicKey(secret), open }
}
const ana = device(), ben = device(), eve = device()
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)
const sig = (letter: string): string => letter.repeat(64)
const people = [{ key: ana.key, host: 'ana.example' }, { key: ben.key, host: 'ben.example' }]
const talk = async () => (await newConversation(people, 1_700_000_000_000))!

describe('a name and words', () => {
  it('lose what cannot be seen and what turns the text around it', () => {
    expect(cleanName('  Ana\u202e  \n Lee\u0000 ')).toBe('Ana Lee')
    expect(cleanName('x'.repeat(200))).toHaveLength(MESSAGE_LIMITS.name)
    expect(cleanWords(' one\r\ntwo\u2066 \u0007')).toBe('one\ntwo')
    // Joined emoji are one picture, and stay one.
    expect(cleanWords('👩‍👧')).toBe('👩‍👧')
  })
})

describe('a card', () => {
  it('reads back, and is none without a name or a device', () => {
    expect(cardOf(cardBytes({ name: 'Ana', sealTo: [ana.key, ana.key] }))).toEqual({ name: 'Ana', sealTo: [ana.key] })
    expect(cardOf(cardBytes({ name: ' ', sealTo: [ana.key] }))).toBeNull()
    expect(cardOf(cardBytes({ name: 'Ana', sealTo: [] }))).toBeNull()
    expect(cardOf(new TextEncoder().encode('not json'))).toBeNull()
  })
})

describe('an invite', () => {
  it('opens for each device it was sealed to, on the very same conversation, and for nobody else', async () => {
    const conversation = await talk()
    const bytes = await inviteBytes(conversation, [ana.key, ben.key])
    for (const one of [ana, ben]) {
      const invite = await openInvite(bytes, one.open)
      expect(invite?.conversation).toEqual(conversation)
      expect([...invite!.covers].sort()).toEqual([ana.key, ben.key].sort())
    }
    expect(await openInvite(bytes, eve.open)).toBeNull()
  })

  it('says nothing in the clear about who it is for or where they are', async () => {
    const conversation = await talk()
    const shown = text(await inviteBytes(conversation, [ana.key, ben.key]))
    for (const hidden of [ana.key, ben.key, 'ana.example', 'ben.example', conversation.id, conversation.secret]) expect(shown).not.toContain(hidden)
  })

  it('is refused where the secret that opened it is not the conversation\'s own', async () => {
    const [one, other] = [await talk(), await talk()]
    const real = JSON.parse(text(await inviteBytes(one, [ana.key]))) as Record<string, unknown>
    const swapped = JSON.parse(text(await inviteBytes(other, [ana.key]))) as Record<string, unknown>
    expect(await openInvite(new TextEncoder().encode(JSON.stringify({ ...real, body: swapped['body'] })), ana.open)).toBeNull()
  })

  it('fits in one document for the most people with the most devices', async () => {
    const many = Array.from({ length: MESSAGE_LIMITS.people }, () => ({ key: getPublicKey(generateSecretKey()), host: `${'h'.repeat(60)}.example` }))
    const devices = many.flatMap(() => Array.from({ length: MESSAGE_LIMITS.devices }, () => getPublicKey(generateSecretKey())))
    const bytes = await inviteBytes((await newConversation(many, 1, 'g'.repeat(60)))!, [...devices.slice(1), ana.key])
    expect(bytes.byteLength).toBeLessThanOrEqual(MESSAGE_LIMITS.bytes)
    expect((await openInvite(bytes, ana.open))?.covers).toHaveLength(devices.length)
  })
})

describe('a conversation', () => {
  it('is between two and sixteen different people', async () => {
    expect(await newConversation([people[0]!], 1)).toBeNull()
    expect(await newConversation([people[0]!, people[0]!], 1)).toBeNull()
    expect(await newConversation(Array.from({ length: 17 }, (_, at) => ({ key: at.toString(16).padStart(64, '0'), host: 'a.example' })), 1)).toBeNull()
    expect(await newConversation([people[0]!, { key: ben.key, host: 'https://evil.example/x' }], 1)).toBeNull()
  })

  it('files each author\'s list under a name that is theirs, there, and tells nothing', async () => {
    const [one, other] = [await talk(), await talk()]
    const names = await Promise.all([listLocator(one, ana.key), listLocator(one, ben.key), listLocator(other, ana.key)])
    expect(new Set(names).size).toBe(3)
    expect(names.every(name => /^[0-9a-f]{32}$/.test(name))).toBe(true)
    expect(await listLocator(one, ana.key)).toBe(names[0])
  })
})

describe('a message', () => {
  it('opens in its own conversation and in no other, and shows nothing of itself', async () => {
    const [one, other] = [await talk(), await talk()]
    const said = { by: ana.key, at: 5, words: 'See you at eight 🐝\nBring the lamp' }
    const bytes = await sealMessage(one, said)
    expect(await openMessage(bytes, one)).toEqual(said)
    expect(await openMessage(bytes, other)).toBeNull()
    expect(text(bytes)).not.toMatch(/eight|lamp/)
    expect(text(bytes)).not.toContain(ana.key)
  })

  it('is two different atoms when it is said twice', async () => {
    const one = await talk(), said = { by: ana.key, at: 5, words: 'yes' }
    expect(text(await sealMessage(one, said))).not.toBe(text(await sealMessage(one, said)))
  })

  it('is refused once a byte of it was changed, from a stranger to the conversation, or too long', async () => {
    const one = await talk()
    const sealed = JSON.parse(text(await sealMessage(one, { by: ana.key, at: 5, words: 'yes' }))) as { body: string }
    const middle = sealed.body.length >> 1
    const changed = sealed.body.slice(0, middle) + (sealed.body[middle] === 'A' ? 'B' : 'A') + sealed.body.slice(middle + 1)
    expect(await openMessage(new TextEncoder().encode(JSON.stringify({ ...sealed, body: changed })), one)).toBeNull()
    expect(await openMessage(await sealMessage(one, { by: eve.key, at: 5, words: 'yes' }), one)).toBeNull()
    expect(await openMessage(await sealMessage(one, { by: ana.key, at: 5, words: 'x'.repeat(8_001) }), one)).toBeNull()
    expect((await openMessage(await sealMessage(one, { by: ana.key, at: 5, words: '漢'.repeat(8_000) }), one))?.words).toHaveLength(8_000)
  })
})

describe('a list and a box', () => {
  it('grow in place, then begin another that names the full one', () => {
    let list = grown(null, null, sig('a'))
    expect(grown(list, sig('9'), sig('a'))).toBe(list)
    for (let at = 1; at < MESSAGE_LIMITS.members; at++) list = grown(list, sig('9'), at.toString(16).padStart(64, '0'))
    expect(list).toMatchObject({ before: null })
    expect(list.members).toHaveLength(64)
    expect(grown(list, sig('9'), sig('b'))).toEqual({ members: [sig('b')], before: sig('9') })
    expect(listOf(listBytes(list))).toEqual(list)
    expect(listOf(new TextEncoder().encode(JSON.stringify({ 'message:list': 1, members: ['x'], before: null })))).toBeNull()
  })

  it('read back, whatever order they were filled in, and refuse what is not theirs', () => {
    const one = { invites: sig('a'), lists: { [`${'b'.repeat(32)}`]: sig('b'), [`${'a'.repeat(32)}`]: sig('c') } }
    const other = { invites: sig('a'), lists: { [`${'a'.repeat(32)}`]: sig('c'), [`${'b'.repeat(32)}`]: sig('b') } }
    expect(text(boxBytes(one))).toBe(text(boxBytes(other)))
    expect(boxOf(boxBytes(one))).toEqual(one)
    expect(boxOf(new TextEncoder().encode(JSON.stringify({ 'message:box': 1, invites: null, lists: { nope: sig('a') } })))).toBeNull()
  })

  it('a full box still fits in one document', () => {
    const lists = Object.fromEntries(Array.from({ length: MESSAGE_LIMITS.lists }, (_, at) => [at.toString(16).padStart(32, '0'), sig('a')]))
    expect(boxOf(boxBytes({ invites: sig('b'), lists }))?.lists).toEqual(lists)
  })
})

describe('what a device keeps', () => {
  it('reads back, and what is wrong in it takes nothing else with it', () => {
    const kept = { authors: { [ana.key]: { invites: [sig('a')], lists: { ['c'.repeat(32)]: [sig('b')] } } }, seen: { x: 4 }, reads: true }
    expect(keptOf(keptBytes(kept))).toEqual(kept)
    expect(keptOf(keptBytes({ ...kept, seen: { x: 4, y: -1 } }))?.seen).toEqual({ x: 4 })
    expect(keptOf(new TextEncoder().encode('{'))).toBeNull()
  })
})
