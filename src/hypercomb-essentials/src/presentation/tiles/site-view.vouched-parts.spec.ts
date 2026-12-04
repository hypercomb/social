// site-view.vouched-parts.spec.ts — a page your voices let run seats only the
// parts that may run on their own (page-safety-gate.ts, community-safety-index.md
// step 3). A filler chosen by a mark (`fill`) names its layer and not where its
// tile stands, so where it may run is not known: it stays out of such a page,
// and the page's own version of that hole shows.

import { describe, expect, it, vi } from 'vitest'

const PAGE = 'c'.repeat(64)        // held: under the adopted root business-card
const PAGE2 = 'f'.repeat(64)       // held: at my-page (not adopted), attributed to a foreign domain
const HEADER = 'a1'.padEnd(64, '0') // a child filler under the adopted root, unreviewed
const FOOTER = 'a2'.padEnd(64, '0') // a child filler under the adopted root, reviewed
const NAV = 'a3'.padEnd(64, '0')    // a `fill` filler (no route): its tile sits under the adopted root peer-branch, unreviewed
const L_NAV = 'b3'.padEnd(64, '0')
const HTML = '<h1>Elsewhere</h1><header data-hc-trait="header">own header</header><footer data-hc-trait="footer">own footer</footer><nav data-hc-trait="nav">own nav</nav><script>window.__siteRan = true</script>'
const parts: Record<string, string> = {
  [PAGE]: HTML, [PAGE2]: HTML,
  [HEADER]: '<b>HEADER-PART</b><script>window.__header = 1</script>',
  [FOOTER]: '<b>FOOTER-PART</b>',
  [NAV]: '<b>NAV-PART</b><script>window.__nav = 1</script>',
}
let segments: string[] = []
const layers: Record<string, Record<string, unknown>> = {
  'business-card': { name: 'business-card', website: [PAGE] },
  'business-card/header': { name: 'header', website: [HEADER] },
  'business-card/footer': { name: 'footer', website: [FOOTER] },
  'peer-branch/nav': { name: 'nav', website: [NAV] },
  'my-page': { name: 'my-page', website: [PAGE2] },
}
const byLayerSig: Record<string, Record<string, unknown>> = { [L_NAV]: layers['peer-branch/nav']! }

const gate = vi.hoisted(() => ({ requirements: 'r1' }))
vi.mock('../../sharing/page-safety-gate.js', async original => {
  const real = await original<typeof import('../../sharing/page-safety-gate.js')>()
  const { safetyOf } = await import('../../sharing/safety-of.js')
  const { NO_SAFETY_REQUIREMENTS, safetyVoice, withSafetyNeed, withSafetyVoice } = await import('../../sharing/safety-requirements.js')
  const rule = withSafetyNeed(withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', safetyVoice('1'.repeat(64), 'alice.com')!), 'sealed', 1)
  return {
    ...real,
    askPageSafety: async (sig: string, _deps?: never, asking?: (r: string) => void) => {
      asking?.(gate.requirements)
      const claims = [{ pubkey: '1'.repeat(64), record: 'e'.repeat(64), signedAt: 1, hosts: ['one.example'],
        claim: { kind: 'safety-claim' as const, subject: sig, as: 'page' as const, verdict: 'safe' as const, level: 'sealed' as const, powers: [], checked: 'd'.repeat(64), at: 1 } }]
      return real.pageSafetyDecision(sig, safetyOf(sig, 'page', claims, rule), gate.requirements)
    },
  }
})

class FakeLineage extends EventTarget {
  explorerSegments = (): string[] => segments
}
const lineage = new FakeLineage()
const blobOf = (html: string) => ({ size: html.length, text: async () => html, arrayBuffer: async () => new TextEncoder().encode(html).buffer, slice: () => ({ text: async () => html.slice(0, 64) }) })

const registered = new Map<string, unknown>()
const services = new Map<string, unknown>([
  ['@hypercomb.social/Lineage', lineage],
  ['@hypercomb.social/Store', {
    hypercombRoot: {},
    getResource: async (sig: string) => (parts[sig] !== undefined ? blobOf(parts[sig]!) : null),
  }],
  ['@diamondcoreprocessor.com/HistoryService', {
    sign: async (at: { explorerSegments?: () => readonly string[] }) => (at.explorerSegments?.() ?? []).join('/'),
    currentLayerAt: async (where: string) => layers[where] ?? null,
    getLayerBySig: async (sig: string) => byLayerSig[sig] ?? null,
  }],
  ['@hypercomb/Traits', {
    resolveAt: async (at: readonly string[]) => [
      { word: 'header', rung: 'child', sig: 'd1'.padEnd(64, '0'), route: [...at, 'header'] },
      { word: 'footer', rung: 'child', sig: 'd2'.padEnd(64, '0'), route: [...at, 'footer'] },
      // Chosen with `fill`: a trait:fill record names the filler's layer, and no route.
      { word: 'nav', rung: 'fill', sig: L_NAV },
    ],
  }],
  ['@diamondcoreprocessor.com/ContentBrokerDrone', { getKnownDomains: (sig: string) => (sig === PAGE2 ? ['evil.example'] : []) }],
])
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered.set(key, value) },
  get: (key: string): unknown => services.get(key) ?? registered.get(key),
  whenReady: () => {},
}
localStorage.setItem('hc:adopted-roots', JSON.stringify([['business-card'], ['peer-branch']]))
localStorage.setItem('hc:feature-verified', JSON.stringify([FOOTER]))

await import('./site-view.drone.js')
const drone = registered.get('@diamondcoreprocessor.com/SiteViewDrone') as { pulse(g: string): Promise<void> }
await drone.pulse('')
const { mayRunPage } = await import('./page-run-gate.js')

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
const frameDoc = (): string => (document.querySelector('#hc-site-view-host[data-hc-sealed] iframe') as HTMLIFrameElement | null)?.srcdoc ?? ''

describe('the parts a page your voices let run seats', () => {
  it('under an adopted root: the reviewed child filler seats, the unreviewed one and the chosen filler do not', async () => {
    await walkTo(['business-card'])
    const doc = frameDoc()
    expect(doc).not.toBe('')
    expect(doc.includes('FOOTER-PART')).toBe(true)
    expect(doc.includes('HEADER-PART')).toBe(false)
    expect(doc.includes('NAV-PART')).toBe(false)
    expect(doc.includes('own nav')).toBe(true)
  })

  it('held for its domain at a place not adopted: a filler chosen by a mark is not judged where the page stands', async () => {
    await walkTo([])
    await walkTo(['my-page'])
    const doc = frameDoc()
    expect(mayRunPage(['my-page'], PAGE2)).toBe(false)
    expect(doc).not.toBe('')
    expect(mayRunPage(['peer-branch', 'nav'], NAV)).toBe(false)
    expect(doc.includes('NAV-PART')).toBe(false)
    expect(doc.includes('own nav')).toBe(true)
  })
})
