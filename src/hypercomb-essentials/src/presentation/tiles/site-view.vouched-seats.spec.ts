// site-view.vouched-seats.spec.ts — a page your voices let run seats a part
// only while it may run on its own (page-safety-gate.ts): reviewing the part
// seats it, and taking the review back takes it out, without leaving the page.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'

const PAGE = 'c'.repeat(64)
const PAGE2 = 'f'.repeat(64)
const HTML = '<h1>Elsewhere</h1><p>a page from elsewhere</p><script>window.__siteRan = true</script>'
const ALICE = '1'.repeat(64)
let segments: string[] = []
let absent = false
const layers: Record<string, Record<string, unknown>> = {
  'business-card': { name: 'business-card', website: [PAGE] },
  'business-card/other': { name: 'other', website: [PAGE2] },
}

const gate = vi.hoisted(() => ({ ask: null as null | ((sig: string, asking?: (requirements: string) => void) => Promise<unknown>) }))
const PART = '9'.repeat(64)
vi.mock('../../website/trait-seat.js', async original => {
  const real = await original<typeof import('../../website/trait-seat.js')>()
  return {
    ...real,
    composeTraits: async (segments: readonly string[], html: string, seats: (route: readonly string[], sig: string) => boolean = () => true) =>
      seats(['business-card', 'part'], PART) ? html + '<p>SEATED-PART-MARKER</p>' : html,
  }
})
vi.mock('../../sharing/page-safety-gate.js', async original => {
  const real = await original<typeof import('../../sharing/page-safety-gate.js')>()
  return {
    ...real,
    askPageSafety: (sig: string, deps?: never, asking?: (requirements: string) => void) =>
      gate.ask ? gate.ask(sig, asking) : real.askPageSafety(sig, deps, asking),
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
    getResource: async (sig: string) => (((sig === PAGE && !absent) || sig === PAGE2) ? { size: HTML.length, text: async () => HTML, arrayBuffer: async () => new TextEncoder().encode(HTML).buffer } : null),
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

const { pageSafetyDecision } = await import('../../sharing/page-safety-gate.js')
const { safetyOf } = await import('../../sharing/safety-of.js')
const { NO_SAFETY_REQUIREMENTS, safetyVoice, withSafetyNeed, withSafetyVoice } = await import('../../sharing/safety-requirements.js')

const settle = async (): Promise<void> => {
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < 40; i++) await Promise.resolve()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}
const walkTo = async (next: string[]): Promise<void> => {
  segments = [...next]
  lineage.dispatchEvent(new CustomEvent('change'))
  await settle()
}
const card = (): HTMLElement | null => document.getElementById('hc-feature-review')
const sealedHost = (): HTMLElement | null => document.querySelector('#hc-site-view-host[data-hc-sealed]')
const answered = (sig: string, under: string, vouches: boolean) => {
  const rule = withSafetyNeed(withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', safetyVoice(ALICE, 'alice.com')!), 'sealed', 1)
  const claims = vouches ? [{
    pubkey: ALICE, record: 'e'.repeat(64), signedAt: 1, hosts: ['one.example'],
    claim: { kind: 'safety-claim' as const, subject: sig, as: 'page' as const, verdict: 'safe' as const, level: 'sealed' as const, powers: [], checked: 'd'.repeat(64), at: 1 },
  }] : []
  return pageSafetyDecision(sig, safetyOf(sig, 'page', claims, rule), under)
}
const deferred = () => {
  let give!: (value: unknown) => void
  const promise = new Promise(resolve => { give = resolve })
  return { promise, give }
}

beforeEach(async () => {
  gate.ask = null
  absent = false
  await walkTo([])
})

describe('the parts of a page your voices let run follow their own standing', () => {
  it('a part seats once reviewed, and leaves once the review is taken back', async () => {
    gate.ask = async (sig, asking) => { asking?.('r1'); return answered(sig, 'r1', true) }
    localStorage.removeItem('hc:feature-verified')
    await walkTo(['business-card'])
    const srcdoc = () => sealedHost()?.querySelector('iframe')?.srcdoc ?? ''
    expect(sealedHost()).not.toBeNull()
    expect(srcdoc().includes('SEATED-PART-MARKER')).toBe(false)
    gate.ask = async (sig) => answered(sig, 'r1', true)
    localStorage.setItem('hc:feature-verified', JSON.stringify([PART]))
    EffectBus.emit('feature:verified', { sig: PART })
    await settle()
    expect(srcdoc().includes('SEATED-PART-MARKER')).toBe(true)
    const frame = sealedHost()?.querySelector('iframe')
    // Nothing changed: the same frame stays.
    await walkTo(['business-card'])
    expect(sealedHost()?.querySelector('iframe')).toBe(frame)
    localStorage.removeItem('hc:feature-verified')
    EffectBus.emit('feature:hidden', { sig: PART })
    await settle()
    expect(srcdoc().includes('SEATED-PART-MARKER')).toBe(false)
  })
})
