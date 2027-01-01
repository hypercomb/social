import { afterEach, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'

vi.mock('../sharing/key-list.client.js', () => ({ listedKeys: async (_host: string, anchor: string) => anchor === 'a'.repeat(64) ? new Set(['e'.repeat(64)]) : null }))

import { hostVouches, readHostReply, readInvite } from './waiting-host.js'

const POOL = '1'.repeat(64), OTHER = '2'.repeat(64)
const secret = generateSecretKey(), key = getPublicKey(secret)
const reply = (said: unknown, kind = 27236): string =>
  JSON.stringify({ 'waiting:host': 1, event: finalizeEvent({ kind, created_at: 1_800_000_000, tags: [], content: JSON.stringify(said) }, secret) })

describe('a reply with a host of one\'s own', () => {
  it('is read only as it was signed, and only for the list it was signed for', async () => {
    const said = reply({ host: 'ines.example', pool: POOL })
    expect(await readHostReply(said, POOL)).toEqual({ host: 'ines.example', key })
    expect(await readHostReply(said, OTHER), 'one overheard elsewhere').toBeNull()
    expect(await readHostReply(said.replace('ines.example', 'ada.example'), POOL), 'one changed on the way').toBeNull()
    expect(await readHostReply(reply({ host: 'ines.example', pool: POOL }, 27235), POOL), 'a signature made for something else').toBeNull()
    for (const host of ['https://ines.example/path', '', 'INES.example', null, 'ines example']) expect(await readHostReply(reply({ host, pool: POOL }), POOL)).toBeNull()
    for (const text of ['', 'null', '{"waiting:host":1}', '{"waiting:host":1,"event":{"kind":27236}}', 'x'.repeat(5000)]) expect(await readHostReply(text, POOL)).toBeNull()
  })
})

describe('whose a domain is', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const serves = (files: Record<string, unknown>): ReturnType<typeof vi.fn> => {
    const fetched = vi.fn(async (url: string) => {
      const path = new URL(url).pathname
      if (files === null || !(path in files)) throw new Error('down')
      return Response.json(files[path])
    })
    vi.stubGlobal('fetch', fetched)
    return fetched
  }
  const ledger = (host: string, pubkey: string): unknown => ({ sites: [{ host, publishers: [{ pubkey }] }] })

  it('is said by the domain itself, which is the only one asked', async () => {
    const fetched = serves({ '/publications.json': ledger('ines.example', key) })
    expect(await hostVouches({ host: 'ines.example', key })).toBe('theirs')
    for (const [url] of fetched.mock.calls) expect(new URL(String(url)).host).toBe('ines.example')
  })

  it('is not whoever says so', async () => {
    serves({ '/publications.json': ledger('ines.example', 'b'.repeat(64)) })
    expect(await hostVouches({ host: 'ines.example', key })).toBe('not')
    serves({ '/publications.json': ledger('somebody.example', key) })
    expect(await hostVouches({ host: 'ines.example', key }), 'a publisher there, of another site').toBe('not')
    serves({ '/publications.json': 'nonsense' })
    expect(await hostVouches({ host: 'ines.example', key })).toBe('not')
  })

  it('may be said by its name record, or by its publisher\'s list of devices', async () => {
    serves({ '/.well-known/nostr.json': { names: { _: key } } })
    expect(await hostVouches({ host: 'ines.example', key })).toBe('theirs')
    serves({ '/publications.json': ledger('ines.example', 'a'.repeat(64)) })
    expect(await hostVouches({ host: 'ines.example', key: 'e'.repeat(64) })).toBe('theirs')
  })

  it('is not known where it does not answer', async () => {
    serves({})
    expect(await hostVouches({ host: 'ines.example', key })).toBe('unreached')
  })
})

describe('an invite link', () => {
  const code = `#post=${'a'.repeat(64)}~${'b'.repeat(32)}`
  it('is told from a domain and from any other address', () => {
    expect(readInvite(` https://ada.example/rose${code} `)).toEqual({ origin: 'https://ada.example', host: 'ada.example', record: 'a'.repeat(64), nonce: 'b'.repeat(32) })
    for (const text of ['ada.example', 'https://ada.example/rose', `http://ada.example/${code}`, `javascript:1${code}`, code, '', null]) expect(readInvite(text)).toBeNull()
  })
})
