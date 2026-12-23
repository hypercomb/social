// sharing/session.queen.spec.ts
//
// `session <domain>` asks a domain for an invitation in one signed request,
// and hands on only a link that is an invitation on that domain.

import { beforeAll, describe, expect, it } from 'vitest'

const registry = new Map<string, unknown>()
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registry.set(key, value) },
  get: (key: string) => registry.get(key),
  whenReady: () => void 0,
}

let askInvitation: typeof import('./session.queen.js').askInvitation
let invitationOn: typeof import('./session.queen.js').invitationOn
beforeAll(async () => { ({ askInvitation, invitationOn } = await import('./session.queen.js')) })

const PASS = 'f4abe791-ed2c-4e12-b834-7dc7e20a0392.1829200982960.8.b22c33d3aa'
type Call = { url: string; init: RequestInit }

const door = (answer: unknown, status = 200) => {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status })
  }
  return { calls, fetch }
}

describe('session', () => {
  it('asks the domain once, signing the exact address and numbers', async () => {
    const signed: Array<{ url: string; body: string }> = []
    const d = door({ link: `https://example.com/session#${PASS}`, expires: 123, seats: 8 })
    const made = await askInvitation('Example.com', 8, 4, { fetch: d.fetch, sign: async (url, body) => { signed.push({ url, body }); return 'Nostr signed' } })
    expect(made).toEqual({ ok: true, link: `https://example.com/session#${PASS}`, people: 8, expires: 123 })
    expect(d.calls).toHaveLength(1)
    expect(d.calls[0].url).toBe('https://example.com/session/invite')
    expect(signed).toEqual([{ url: 'https://example.com/session/invite', body: '{"seats":8,"hours":4}' }])
    const init = d.calls[0].init
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"seats":8,"hours":4}')
    expect((init.headers as Record<string, string>).Authorization).toBe('Nostr signed')
    // The signed request never follows the host elsewhere and carries no cookie.
    expect(init.redirect).toBe('error')
    expect(init.credentials).toBe('omit')
  })

  it('travels in the clear only to this machine itself', async () => {
    const d = door({ link: `http://localhost:4270/session#${PASS}` })
    expect((await askInvitation('localhost:4270', 1, 1, { fetch: d.fetch, sign: async () => 'Nostr x' })).ok).toBe(true)
    expect(d.calls[0].url).toBe('http://localhost:4270/session/invite')
  })

  it('asks nobody when the domain or the numbers are not sayable', async () => {
    const d = door({})
    const sign = async () => 'Nostr x'
    for (const [host, people, hours] of [['not a host', 8, 4], ['example.com', 0, 4], ['example.com', 51, 4], ['example.com', 8, 25], ['example.com', 1.5, 4]] as const) {
      expect(await askInvitation(host, people, hours, { fetch: d.fetch, sign })).toEqual({ ok: false, reason: 'say' })
    }
    expect(d.calls).toHaveLength(0)
  })

  it('asks nobody without a signer', async () => {
    const d = door({})
    expect(await askInvitation('example.com', 8, 4, { fetch: d.fetch, sign: async () => null })).toEqual({ ok: false, reason: 'no-signer' })
    expect(d.calls).toHaveLength(0)
  })

  it("says the domain's refusal as it was given", async () => {
    const d = door('only the keys that host meetings here issue invitations', 403)
    expect(await askInvitation('example.com', 8, 4, { fetch: d.fetch, sign: async () => 'Nostr x' }))
      .toEqual({ ok: false, reason: 'refused', status: 403, said: 'only the keys that host meetings here issue invitations' })
  })

  it('says when the domain does not answer', async () => {
    const made = await askInvitation('example.com', 8, 4, { fetch: async () => { throw new Error('offline') }, sign: async () => 'Nostr x' })
    expect(made).toEqual({ ok: false, reason: 'unreachable', said: 'offline' })
  })

  it('hands on only an invitation on the domain that was asked', async () => {
    const sign = async () => 'Nostr x'
    for (const link of [
      `https://evil.example/session#${PASS}`,
      `http://example.com/session#${PASS}`,
      `https://example.com.evil.example/session#${PASS}`,
      `https://example.com@evil.example/session#${PASS}`,
      `https://example.com/elsewhere#${PASS}`,
      `https://example.com/session?next=https://evil.example#${PASS}`,
      'https://example.com/session',
      'https://example.com/session#<img src=x onerror=alert(1)>',
      `javascript:alert(1)//example.com/session#${PASS}`,
      `https://example.com/session#${PASS}${'a'.repeat(700)}`,
      42, null, undefined,
    ]) {
      expect(invitationOn('https://example.com', link)).toBeNull()
      expect(await askInvitation('example.com', 8, 4, { fetch: door({ link }).fetch, sign })).toEqual({ ok: false, reason: 'not-an-invitation' })
    }
    expect(await askInvitation('example.com', 8, 4, { fetch: door('<html>not json').fetch, sign })).toEqual({ ok: false, reason: 'not-an-invitation' })
    expect(invitationOn('https://example.com', `https://example.com/session#${PASS}`)).toBe(`https://example.com/session#${PASS}`)
  })

  it('registers the word, and it is not another behaviour word', () => {
    const queen = registry.get('@diamondcoreprocessor.com/SessionQueenBee') as { command: string; descriptionKey: string }
    expect(queen.command).toBe('session')
    expect(queen.descriptionKey).toBe('slash.session')
  })
})
