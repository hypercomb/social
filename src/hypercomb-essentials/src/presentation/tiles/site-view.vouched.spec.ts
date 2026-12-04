// site-view.vouched.spec.ts — the website view's third way through
// (sharing/page-safety-gate.ts): a page held for review runs SEALED on the
// word of the voices your requirements name, only while that word stands, and
// the "vouched by" line takes a row of its own below the page.
//
// The second review of the gate (2026-12-03) found the view kept a page
// running while your voices were asked again, even under requirements that
// no longer let it run; dropped the card before the page stood; and laid the
// line over the bottom of the page.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'

const PAGE = 'c'.repeat(64)
const HTML = '<h1>Elsewhere</h1><p>a page from elsewhere</p><script>window.__siteRan = true</script>'
const ALICE = '1'.repeat(64)
let segments: string[] = []
/** The layer at each route: only /business-card holds a website page. */
const layers: Record<string, Record<string, unknown>> = { 'business-card': { name: 'business-card', website: [PAGE] } }

/** What the page gate answers, as the test says (page-safety-gate.ts askPageSafety). */
const gate = vi.hoisted(() => ({ ask: null as null | ((sig: string, asking?: (requirements: string) => void) => Promise<unknown>) }))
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
    // The page's bytes as the store hands them (jsdom's Blob has no text()).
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

// The page sits under an adopted root, unreviewed: the review gate holds it.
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

/** The gate's answer for PAGE under the requirements `under`: Alice vouched, or did not. */
const answered = (under: string, vouches: boolean) => {
  const rule = withSafetyNeed(withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', safetyVoice(ALICE, 'alice.com')!), 'sealed', 1)
  const claims = vouches ? [{
    pubkey: ALICE, record: 'e'.repeat(64), signedAt: 1, hosts: ['one.example'],
    claim: { kind: 'safety-claim' as const, subject: PAGE, as: 'page' as const, verdict: 'safe' as const, level: 'sealed' as const, powers: [], checked: 'd'.repeat(64), at: 1 },
  }] : []
  return pageSafetyDecision(PAGE, safetyOf(PAGE, 'page', claims, rule), under)
}
/** An answer the test hands over when it chooses. */
const deferred = () => {
  let give!: (value: unknown) => void
  const promise = new Promise(resolve => { give = resolve })
  return { promise, give }
}

beforeEach(async () => {
  gate.ask = null
  await walkTo([])
})

describe('a page your voices let run', () => {
  it('stays behind the card while they are asked, runs sealed once they vouch, and the card goes only once it stands', async () => {
    const answer = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answer.promise }
    await walkTo(['business-card'])
    expect(sealedHost()).toBeNull()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toContain('Asking the voices you named')
    answer.give(answered('r1', true))
    await settle()
    const host = sealedHost()
    expect(host).not.toBeNull()
    expect(card()).toBeNull()
    expect(host?.querySelector('iframe')?.getAttribute('sandbox')).toBe('allow-scripts')
    expect((window as { __siteRan?: boolean }).__siteRan).toBeUndefined()
    // The line takes a row of its own below the page.
    const line = host?.querySelector(':scope > .hc-vouched-by')
    expect(line?.textContent).toBe('Runs sealed: vouched for by alice.com, which meets your rule of 1 of your 1 voices for sealed.')
    expect(line?.previousElementSibling?.tagName).toBe('IFRAME')
    expect(host?.style.display).toBe('flex')
    expect((line as HTMLElement | null)?.style.position).toBe('')
  })

  it('stays up while they are asked again under the same requirements, and comes down first under others', async () => {
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
    await walkTo(['business-card'])
    const frame = sealedHost()?.querySelector('iframe')
    expect(frame).toBeTruthy()

    const same = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return same.promise }
    await walkTo(['business-card'])
    expect(sealedHost()?.querySelector('iframe')).toBe(frame)
    expect(card()).toBeNull()
    same.give(answered('r1', true))
    await settle()
    expect(sealedHost()?.querySelector('iframe')).toBe(frame)

    // Other requirements: the page is down before they answer, and stays down when they say no.
    const other = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r2'); return other.promise }
    await walkTo(['business-card'])
    expect(sealedHost()).toBeNull()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toContain('Asking the voices you named')
    other.give(answered('r2', false))
    await settle()
    expect(sealedHost()).toBeNull()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    // With a line to show, the card no longer says nothing can run until you review it.
    expect(card()?.textContent).toContain('Until you do, it runs only when the voices you named vouch for it')
  })

  it('a held card keeps its line while they are asked again under the same requirements', async () => {
    gate.ask = async () => answered('r1', false)
    await walkTo(['business-card'])
    const line = card()?.querySelector('.hc-vouched-by')
    expect(line?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    const again = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return again.promise }
    await walkTo(['business-card'])
    expect(card()?.querySelector('.hc-vouched-by')).toBe(line)
    expect(line?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    again.give(answered('r1', false))
    await settle()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
  })

  it('a hive that set nothing sees the card it always saw: no line, and nothing runs until it reviews', async () => {
    gate.ask = async () => ({ subject: PAGE, level: 'shown', runs: false, powers: [], why: 'no-requirements', answer: null, requirements: '', unread: [] })
    await walkTo(['business-card'])
    expect(sealedHost()).toBeNull()
    expect((card()?.querySelector('.hc-vouched-by') as HTMLElement | null)?.hidden).toBe(true)
    expect(card()?.textContent).toContain('nothing runs until you do')
  })

  it('a page that ran on your review comes down before your voices are asked, once it is held', async () => {
    const asked: string[] = []
    gate.ask = async sig => { asked.push(sig); return answered('r1', true) }
    localStorage.setItem('hc:feature-verified', JSON.stringify([PAGE]))
    try {
      await walkTo(['business-card'])
      // Reviewed: it runs sealed on your review, not on anyone's word, and nobody is asked.
      expect(sealedHost()?.querySelector('iframe')).toBeTruthy()
      expect(sealedHost()?.querySelector(':scope > .hc-vouched-by')).toBeNull()
      expect(asked).toEqual([])
    } finally {
      localStorage.removeItem('hc:feature-verified')
    }
    // An answer the gate reuses never tells the surface it is asking: the page
    // that ran on your review is down before it comes, all the same.
    const answer = deferred()
    gate.ask = async () => answer.promise
    await walkTo(['business-card'])
    expect(sealedHost()).toBeNull()
    expect(card()).not.toBeNull()
    answer.give(answered('r1', true))
    await settle()
    expect(sealedHost()?.querySelector(':scope > .hc-vouched-by')?.textContent).toContain('Runs sealed: vouched for by alice.com')
  })

  it('an answer that comes after you left the page changes nothing', async () => {
    for (const vouches of [false, true]) {
      const answer = deferred()
      gate.ask = async (_sig, asking) => { asking?.('r1'); return answer.promise }
      await walkTo(['business-card'])
      expect(card()).not.toBeNull()
      await walkTo([])
      expect(card()).toBeNull()
      answer.give(answered('r1', vouches))
      await settle()
      expect(sealedHost()).toBeNull()
      expect(card()).toBeNull()
    }
  })

  it('asks again when what you require changes, and the page comes down first', async () => {
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
    await walkTo(['business-card'])
    expect(sealedHost()).not.toBeNull()
    const after = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r2'); return after.promise }
    // The `safety` word says so when a require or drop line keeps a change.
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle()
    expect(sealedHost()).toBeNull()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toContain('Asking the voices you named')
    after.give(answered('r2', false))
    await settle()
    expect(card()?.querySelector('.hc-vouched-by')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
  })
})
