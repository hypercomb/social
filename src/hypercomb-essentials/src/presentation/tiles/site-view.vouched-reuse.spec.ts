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

// The hive's requirements, in memory. `docHold` holds every read of the
// document; `waiting` counts the reads it has held, so a test knows a pass is
// inside the read instead of guessing how many turns that takes.
const state = { document: null as Uint8Array | null, heap: new Map<string, Uint8Array>(), docHold: null as null | Promise<void>, waiting: 0 }
const store = {
  document: async () => { if (state.docHold) { state.waiting++; await state.docHold } return state.document },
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

// Each step waits for what it asserts, never for a number of turns. A pass
// reads and signs the requirements (crypto.subtle.digest, which completes on
// Node's thread pool) before it can know they changed, so the turns that takes
// depend on the machine: six timer turns were ~90 ms on a Windows desktop,
// whose timers tick in ~15 ms steps, and ~6 ms on a loaded four-core Linux
// runner, where the pass had not yet read R2 when the page was looked for (CI,
// 2026-12-09). A wait that never comes fails the test, as the old count did.
const until = (check: () => void): Promise<void> => vi.waitFor(check, { timeout: 10_000, interval: 5 })
const walkTo = (next: string[]): void => {
  segments = [...next]
  lineage.dispatchEvent(new CustomEvent('change'))
}
const sealedHost = (): HTMLElement | null => document.querySelector('#hc-site-view-host[data-hc-sealed]')
const lineText = (): string => sealedHost()?.querySelector(':scope > .hc-vouched-by')?.textContent
  ?? document.getElementById('hc-feature-review')?.querySelector('.hc-vouched-by')?.textContent ?? ''
// The line a pass sets last, once the page stands on Alice's word under R1.
// Waiting for it waits out that whole pass, so the page up is the one kept
// under R1's signature, and a later change meets it there.
const RUNS_UNDER_R1 = /^Runs sealed: vouched for by alice\.com, which meets your rule of 1 of your 1 voices for sealed\.$/
// The line R2's answer leaves: Alice alone is short of the two it needs.
const HELD_UNDER_R2 = /^Held: 1 of the 2 voices you require for sealed\.$/

// Off every page, then onto the business card under R1, up on Alice's word.
const upUnderR1 = async (): Promise<void> => {
  walkTo([])
  await until(() => expect(document.getElementById('hc-feature-review')).toBeNull())
  await keepSafetyRequirements(R1, store)
  walkTo(['business-card'])
  await until(() => expect(lineText()).toMatch(RUNS_UNDER_R1))
  expect(sealedHost()).not.toBeNull()
}

describe('a pass that joins a pending ask under other requirements', () => {
  it('R1 → R2 → R1 → R2 while R2 is still being asked: the page comes down under R2', async () => {
    forgetPageSafety()
    await upUnderR1()

    // R2 (Bob too, need 2): the hosts are slow to answer.
    let release!: () => void
    hold.index = new Promise<void>(resolve => { release = resolve })
    // A failed step still lets the ask go, or its passes wait on into the next test.
    try {
      const r2 = (await keepSafetyRequirements(R2, store))!
      const askedAtR2 = gate.asked.length
      EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
      await until(() => expect(gate.asked.slice(askedAtR2)).toEqual([r2]))
      expect(sealedHost()).toBeNull()   // asking fired: down first

      // Back to R1 within the minute: the R1 answer is reused, and the page is up again.
      await keepSafetyRequirements(R1, store)
      EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
      await until(() => expect(lineText()).toMatch(RUNS_UNDER_R1))
      expect(sealedHost()).not.toBeNull()
      expect(gate.asked.slice(askedAtR2)).toEqual([r2])   // reused: nobody was asked again

      // R2 again, its ask still pending: this pass joins it, `asking` is told
      // once, and the page up under R1 comes down.
      const askedBefore = gate.asked.length
      await keepSafetyRequirements(R2, store)
      EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
      await until(() => expect(gate.asked.length - askedBefore).toBe(1))
      expect(gate.asked.at(-1)).toBe(r2)
      expect(sealedHost()).toBeNull()

      // The hosts answer R2: held, and the page stays down.
      release()
      hold.index = null
      await until(() => expect(lineText()).toMatch(HELD_UNDER_R2))
      expect(sealedHost()).toBeNull()
      expect(gate.asked.length - askedBefore).toBe(1)
    } finally {
      release()
      hold.index = null
    }
  })

  it('two passes meet inside the requirements read: the newer one joins the older ask, and the page comes down', async () => {
    forgetPageSafety()
    hold.index = null
    state.docHold = null
    await upUnderR1()

    let release!: () => void
    hold.index = new Promise<void>(resolve => { release = resolve })
    let open = (): void => {}
    try {
      await keepSafetyRequirements(R2, store)
      state.docHold = new Promise<void>(resolve => { open = resolve })
      state.waiting = 0
      const askedBefore = gate.asked.length
      // A: the `safety` word's change. It reaches the requirements read and waits there.
      EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
      await until(() => expect(state.waiting).toBe(1))
      // B: any other pass (a lineage change on the same page) starts while A
      // waits, and waits in the same read.
      lineage.dispatchEvent(new CustomEvent('change'))
      await until(() => expect(state.waiting).toBe(2))
      expect(sealedHost()).not.toBeNull()   // neither has read R2 yet
      state.docHold = null
      open()
      // One of them asks the hosts and the other joins that ask, and each is
      // told R2: counted here, so a join left untold fails whichever pass
      // finished signing the requirements first. The newer pass takes the page down.
      await until(() => expect(gate.asked.length - askedBefore).toBe(2))
      expect(sealedHost()).toBeNull()

      release()
      hold.index = null
      await until(() => expect(lineText()).toMatch(HELD_UNDER_R2))
      expect(sealedHost()).toBeNull()
    } finally {
      state.docHold = null
      open()
      release()
      hold.index = null
    }
  })
})
