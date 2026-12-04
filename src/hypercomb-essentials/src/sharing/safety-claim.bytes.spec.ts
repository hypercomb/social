// safety-claim.bytes.spec.ts — readSafetyBytes, the live `bytes` reader: it
// takes bytes only when they are the signature's, asks the other shape when one
// answers with something else, and reads no further than SAFETY_BYTES_MAX
// whatever length the host says or leaves out.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'

vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async () => ({ ok: true }),
}))
vi.mock('./network-hosts.js', () => ({ networkHosts: async () => [] }))
vi.mock('./community-hosts.js', () => ({ listCommunityHosts: async () => [], listZoneBindings: async () => [] }))
vi.mock('./publish-branch.js', () => ({ nodesFor: async () => [] }))

;(window as unknown as { ioc: unknown }).ioc = { register: () => void 0, get: () => undefined }

const { liveSafetyReadDeps, readSafetyClaims } = await import('./safety-claim.js')
type SafetyReadDeps = import('./safety-claim.js').SafetyReadDeps

const SUBJECT = 'a'.repeat(64)
const CHECKED = 'c'.repeat(64)
const ALICE = '1'.repeat(64)
const KEY = `safety:${SUBJECT}`
const claimText = (fields: Record<string, unknown> = {}): string => JSON.stringify({
  kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1_764_300_000_000, ...fields,
})
const signText = (text: string): Promise<string> => SignatureService.sign(new TextEncoder().encode(text).buffer as ArrayBuffer)

let calls: string[] = []
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(() => { calls = [] })

describe('readSafetyBytes', () => {
  it('asks the other shape when one answers with a page of its own, and reads the vouch there', async () => {
    const record = claimText()
    const sig = await signText(record)
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url))
      if (String(url).includes('/content/')) return new Response('<!doctype html><html>the site page</html>', { status: 200, headers: { 'content-type': 'text/html' } })
      return new Response(record, { status: 200 })
    })
    expect(new TextDecoder().decode((await liveSafetyReadDeps.bytes('one.example', sig))!)).toBe(record)
    expect(calls).toHaveLength(2)
    const deps: SafetyReadDeps = {
      address: meaning => signText(meaning),
      listing: async () => null,
      index: async (name, pubkey) => (name === 'one.example' && pubkey === ALICE ? { roots: { [KEY]: sig }, createdAt: 10 } : null),
      bytes: liveSafetyReadDeps.bytes,
    }
    const reading = await readSafetyClaims(SUBJECT, ['one.example'], deps, [ALICE], { voicesOnly: true })
    expect(reading.claims).toHaveLength(1)
    expect(reading.unread).toEqual([])
  })

  it('a host that serves neither shape whole could not be read', async () => {
    const sig = await signText(claimText())
    vi.stubGlobal('fetch', async () => new Response('<!doctype html><html>the site page</html>', { status: 200 }))
    await expect(liveSafetyReadDeps.bytes('one.example', sig)).rejects.toThrow()
  })

  it('stops reading a body with no length once it passes the cap', async () => {
    const sig = 'd'.repeat(64)
    let pulled = 0
    const CHUNK = 64 * 1024
    const TOTAL = 16 * 1024 * 1024
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled >= TOTAL) { controller.close(); return }
        pulled += CHUNK
        controller.enqueue(new Uint8Array(CHUNK))
      },
    }), { status: 200 }))
    expect(await liveSafetyReadDeps.bytes('one.example', sig)).toBeNull()
    // The stream may pull a few pieces ahead of the reader; never the rest.
    expect(pulled).toBeLessThan(TOTAL / 8)
  })
})
