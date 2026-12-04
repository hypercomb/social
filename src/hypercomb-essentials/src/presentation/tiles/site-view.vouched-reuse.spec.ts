// site-view.vouched-reuse.spec.ts — a page up on your voices' word under one
// set of requirements comes down when a pass joins an ask, still waiting on the
// hosts, under other requirements (page-safety-gate.ts askPageSafety `asking`).

import { describe, expect, it, vi } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'

const PAGE = 'c'.repeat(64)
const HTML = '<h1>Elsewhere</h1><p>a page from elsewhere</p><script>window.__siteRan = true</script>'
const ALICE = '1'.repeat(64)
const BOB = '2'.repeat(64)
let segments: string[] = []
const layers: Record<string, Record<string, unknown>> = { 'business-card': { name: 'business-card', website: [PAGE] } }

const gate = vi.hoisted(() => ({ deps: null as unknown, asked: [] as string[] }))
vi.mock('../../sharing/page-safety-gate.js', async original => {
  const real = await original<typeof import('../../sharing/page-safety-gate.js')>()
  return {
    ...real,
    askPageSafety: (sig: string, _deps?: never, asking?: (requirements: string) => void) =>
      real.askPageSafety(sig, gate.deps as never, asking && ((r: string) => { gate.asked.push(r); asking(r) })),
  }
})

class FakeLineage extends EventTarget {
  explorerSegments = (): string[] => segments
}
const lineage = new FakeLineage()

const registered = new Map<string, unknown>()
const services = new Map<string, unknown>([
  ['@hypercomb.social/Lineage', lineage],
  ['@hypercomb.social/Store', {
    hypercombRoot: {},
    getResource: async (sig: string) => (sig === PAGE ? { size: HTML.length, text: async () => HTML, arrayBuffer: async () => new TextEncoder().encode(HTML).buffer } : null),
  }],
  ['@diamondcoreprocessor.com/HistoryService', {
    sign: async (at: { explorerSegments?: () => readonly string[] }) => (at.explorerSegments?.() ?? []).join('/'),
    currentLayerAt: async (where: string) => layers[where] ?? null,
  }],
])
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered.set(key, value) },
  get: (key: string): unknown => services.get(key) ?? registered.get(key),
  whenReady: () => {},
}
localStorage.setItem('hc:adopted-roots', JSON.stringify([['business-card']]))

await import('./site-view.drone.js')
const drone = registered.get('@diamondcoreprocessor.com/SiteViewDrone') as { pulse(g: string): Promise<void> }
await drone.pulse('')

const { forgetPageSafety } = await import('../../sharing/page-safety-gate.js')
const { NO_SAFETY_REQUIREMENTS, keepSafetyRequirements, safetyVoice, withSafetyNeed, withSafetyVoice } = await import('../../sharing/safety-requirements.js')

const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
const signBytes = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)

// The hive's requirements, in memory. `docHold` holds every read of the document.
const state = { document: null as Uint8Array | null, heap: new Map<string, Uint8Array>(), docHold: null as null | Promise<void> }
const store = {
  document: async () => { if (state.docHold) await state.docHold; return state.document },
  keepDocument: async (bytes: Uint8Array) => { state.document = bytes; return true },
  resource: async (sig: string) => state.heap.get(sig) ?? null,
  keepResource: async (bytes: Uint8Array) => { const sig = await signBytes(bytes); state.heap.set(sig, bytes); return sig },
}

// One host: Alice vouched for PAGE. Bob said nothing. `indexHold` holds every index read.
const claim = JSON.stringify({ kind: 'safety-claim', subject: PAGE, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: 'd'.repeat(64), at: 1 })
const claimSig = await signBytes(encode(claim))
const hold = { index: null as null | Promise<void> }
const read = {
  address: (meaning: string) => signBytes(encode(meaning)),
  listing: async () => null,
  index: async (_host: string, pubkey: string) => {
    if (hold.index) await hold.index
    return pubkey === ALICE ? { roots: { [`safety:${PAGE}`]: claimSig }, createdAt: 10 } : null
  },
  bytes: async (_host: string, sig: string) => (sig === claimSig ? encode(claim) : null),
}
gate.deps = { store, read, hosts: async () => ['one.example'], now: () => Date.now() }

const R1 = withSafetyNeed(withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', safetyVoice(ALICE, 'alice.com')!), 'sealed', 1)
const R2 = withSafetyNeed(withSafetyVoice(R1, 'sealed', safetyVoice(BOB, 'bob.com')!), 'sealed', 2)

const settle = async (): Promise<void> => {
  for (let round = 0; round < 6; round++) {
    for (let i = 0; i < 40; i++) await Promise.resolve()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}
const walkTo = async (next: string[]): Promise<void> => {
  segments = [...next]
  lineage.dispatchEvent(new CustomEvent('change'))
  await settle()
}
const sealedHost = (): HTMLElement | null => document.querySelector('#hc-site-view-host[data-hc-sealed]')
const lineText = (): string => sealedHost()?.querySelector(':scope > .hc-vouched-by')?.textContent
  ?? document.getElementById('hc-feature-review')?.querySelector('.hc-vouched-by')?.textContent ?? ''

describe('a pass that joins a pending ask under other requirements', () => {
  it('R1 → R2 → R1 → R2 while R2 is still being asked: the page comes down under R2', async () => {
    forgetPageSafety()
    await walkTo([])
    const r1 = (await keepSafetyRequirements(R1, store))!
        await walkTo(['business-card'])
    expect(sealedHost()).not.toBeNull()   // runs on Alice's word under R1

    // R2 (Bob too, need 2): the hosts are slow to answer.
    let release!: () => void
    hold.index = new Promise<void>(resolve => { release = resolve })
    await keepSafetyRequirements(R2, store)
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle()
    expect(sealedHost()).toBeNull()   // asking fired: down first

    // Back to R1 within the minute: the R1 answer is reused, and the page is up again.
    await keepSafetyRequirements(R1, store)
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle()
    expect(sealedHost()).not.toBeNull()

    // R2 again, its ask still pending: reused, `asking` never called.
    const askedBefore = gate.asked.length
    await keepSafetyRequirements(R2, store)
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle()
    expect(sealedHost()).toBeNull()
    expect(gate.asked.length - askedBefore).toBe(1)

    release()
    hold.index = null
    await settle()
    expect(sealedHost()).toBeNull()
    void r1
  })

  it('two passes meet inside the requirements read: the newer one joins the older ask, and the page comes down', async () => {
    forgetPageSafety()
    hold.index = null
    state.docHold = null
    await walkTo([])
    await keepSafetyRequirements(R1, store)
    await walkTo(['business-card'])
    expect(sealedHost()).not.toBeNull()

    let release!: () => void
    hold.index = new Promise<void>(resolve => { release = resolve })
    await keepSafetyRequirements(R2, store)
    let open!: () => void
    state.docHold = new Promise<void>(resolve => { open = resolve })
    const askedBefore = gate.asked.length
    // A: the `safety` word's change. It reaches the requirements read and waits there.
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle()
    // B: any other pass (a lineage change on the same page) starts while A waits.
    lineage.dispatchEvent(new CustomEvent('change'))
    await settle()
    state.docHold = null
    open()
    await settle()
    expect(sealedHost()).toBeNull()

    release()
    hold.index = null
    await settle()
    expect(sealedHost()).toBeNull()
  })
})
