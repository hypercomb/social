// postit-view.drone.spec.ts — an opened post is rebuilt only when what it
// shows changed, and a rebuild never lets go of the surface.
//
// arkanoid.pluginthematrix.com, 2026-10-24: a published postit face. Every
// reconcile tore the post down and mounted it again, flapping `view:active`
// 1 → 0 → 1. view-back.ts reads a 1 → 0 as the view closing and drops its
// history entry with history.back(); the pop came back as a `navigate`
// (Navigation turns every popstate into one), the navigate reconciled the
// post, and the post flapped again — ~15 turns a second from the first
// background pulse on, re-running the page's scripts each time.
//
// The world is real where the loop lives — the shipped ModeRegistry and
// ViewBack over a session history whose back() lands later as a popstate,
// the way the browser's does — and fake only at the decoration reads.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { _resetAdoptedRootsCache } from '../../sharing/adopted-roots.js'
import { markAuthored } from '../../sharing/authored-sigs.js'
import type { HistoryLike, ViewBack as ViewBackType } from '../../navigation/view-back.js'
import type { ModeRegistry as ModeRegistryType } from '../../navigation/mode-registry.service.js'

type Payload = { version: 1; title?: string; htmlSig?: string; text?: string }
let payload: Payload
const pages = new Map<string, string>()

vi.mock('../../commands/decoration-manifest.js', async original => ({
  ...(await original<typeof import('../../commands/decoration-manifest.js')>()),
  listDecorations: async () => [{ record: { payload } }],
}))
vi.mock('../../sharing/feature-hidden.js', async original => ({
  ...(await original<typeof import('../../sharing/feature-hidden.js')>()),
  isFeatureHidden: async () => false,
}))
vi.mock('../../sharing/behavior-enablement.js', async original => ({
  ...(await original<typeof import('../../sharing/behavior-enablement.js')>()),
  isBehaviorDormant: () => false,
  isPublishedVisitorShell: () => true,
}))
vi.mock('./scroll-gutter.js', () => ({ trackScrollGutter: () => () => {} }))
/** What the page gate answers, when a test says (page-safety-gate.ts); the real ask otherwise. */
const gate = vi.hoisted(() => ({ ask: null as null | ((sig: string, asking?: (requirements: string) => void) => Promise<unknown>), asked: 0 }))
vi.mock('../../sharing/page-safety-gate.js', async original => {
  const real = await original<typeof import('../../sharing/page-safety-gate.js')>()
  return {
    ...real,
    askPageSafety: (sig: string, deps?: never, asking?: (requirements: string) => void) => {
      gate.asked += 1
      return gate.ask ? gate.ask(sig, asking) : real.askPageSafety(sig, deps, asking)
    },
  }
})

/** A session history like the browser's: back() traverses on a later TASK,
 *  after the microtasks of whatever called it (a remount's awaits) are done. */
class FakeHistory implements HistoryLike {
  entries: unknown[] = [{}]
  index = 0
  backs = 0
  get state(): unknown { return this.entries[this.index] }
  get length(): number { return this.entries.length }
  pushState = (state: unknown): void => {
    this.entries.length = this.index + 1
    this.entries.push(state)
    this.index++
  }
  back = (): void => {
    this.backs++
    setTimeout(() => {
      if (this.index === 0) return
      this.index--
      window.dispatchEvent(new Event('popstate'))
    }, 0)
  }
}

const services = new Map<string, unknown>()
const strays: Array<{ markDisposed?: () => void }> = []
;(globalThis as unknown as { ioc: unknown }).ioc = {
  get: (key: string) => services.get(key),
  register: (_key: string, value: unknown) => { strays.push(value as { markDisposed?: () => void }) },
  whenReady: () => void 0,
}

const { ModeRegistry } = await import('../../navigation/mode-registry.service.js')
const { ViewBack } = await import('../../navigation/view-back.js')
const { PostitViewDrone } = await import('./postit-view.drone.js')
while (strays.length) strays.pop()?.markDisposed?.()

class ViewModeStub extends EventTarget {
  mode = 'postit'
  setMode(next: string): void {
    if (next === this.mode) return
    this.mode = next
    this.dispatchEvent(new Event('change'))
  }
}

/** Navigation.onPopState: every popstate is a `navigate`. */
const popToNavigate = (): void => { window.dispatchEvent(new Event('navigate')) }
const settle = (ms = 100): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
const post = (): HTMLElement | null => document.querySelector('.hc-postit-view')
const pageText = (): string => post()?.querySelector('.postit-page')?.shadowRoot?.textContent ?? ''

let history: FakeHistory
let modes: ModeRegistryType
let viewBack: ViewBackType
let drone: InstanceType<typeof PostitViewDrone>
let claims: Array<boolean>

beforeEach(async () => {
  vi.useFakeTimers()
  EffectBus.clear()
  gate.ask = null
  gate.asked = 0
  pages.clear()
  pages.set('a'.repeat(64), '<h1>Arkanoid</h1>')
  pages.set('b'.repeat(64), '<h1>Arkanoid II</h1>')
  // This hive's own pages: authored here, so they run in the page itself
  // (a page this hive did not author runs sealed — feature-availability.ts runsSealed).
  localStorage.removeItem('hc:authored-sigs')
  for (const own of ['a', 'b']) markAuthored(own.repeat(64))
  payload = { version: 1, title: 'Arkanoid', htmlSig: 'a'.repeat(64) }
  modes = new ModeRegistry()
  services.set('@diamondcoreprocessor.com/ModeRegistry', modes)
  services.set('@hypercomb.social/ViewMode', new ViewModeStub())
  services.set('@hypercomb.social/Lineage', { explorerSegments: () => ['games', 'arkanoid'] })
  services.set('@hypercomb.social/Store', {
    // The page's bytes as the store hands them (jsdom's Blob has no text()).
    getResource: async (sig: string) => {
      const html = pages.get(sig)
      return html === undefined ? null : { size: html.length, text: async () => html }
    },
  })
  history = new FakeHistory()
  viewBack = new ViewBack(history, window)
  window.addEventListener('popstate', popToNavigate)
  claims = []
  EffectBus.on<{ active?: boolean }>('view:active', p => claims.push(p?.active === true))
  drone = new PostitViewDrone()
  await drone.pulse('')
  await settle()
})

afterEach(() => {
  localStorage.removeItem('hc:adopted-roots')
  _resetAdoptedRootsCache()
  drone.markDisposed()
  viewBack.dispose()
  window.removeEventListener('popstate', popToNavigate)
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('the opened post — a pass that changes nothing leaves it alone', () => {
  it('mounts the page once and claims the surface once', () => {
    expect(pageText()).toContain('Arkanoid')
    expect(claims).toEqual([true])
    expect(history.length).toBe(2)            // view-back armed its one trap
  })

  it('a background pulse, a synchronize and a navigate keep the same post', async () => {
    const first = post()
    await drone.pulse('')
    window.dispatchEvent(new Event('synchronize'))
    window.dispatchEvent(new Event('navigate'))
    await settle(500)
    expect(post()).toBe(first)
    expect(claims).toEqual([true])
  })

  it('the first background pulse no longer starts the back/navigate loop', async () => {
    await drone.pulse('')                     // what the visitor's idle wake does at ~10 s
    for (let i = 0; i < 20; i++) await settle(100)
    expect(history.backs).toBe(0)
    expect(history.length).toBe(2)
    expect(claims).toEqual([true])
  })
})

describe('the opened post — a change swaps in place', () => {
  it('a new page replaces the old one without letting go of the surface', async () => {
    const first = post()
    payload = { version: 1, title: 'Arkanoid II', htmlSig: 'b'.repeat(64) }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    expect(post()).not.toBe(first)
    expect(pageText()).toContain('Arkanoid II')
    expect(document.querySelectorAll('.hc-postit-view').length).toBe(1)
    expect(claims).toEqual([true])
    expect(history.backs).toBe(0)
  })

  it('a page that had not arrived mounts once it does, and only then', async () => {
    payload = { version: 1, title: 'Late', htmlSig: 'c'.repeat(64) }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    const waiting = post()
    expect(pageText()).toContain('has not arrived yet')

    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(post()).toBe(waiting)              // still missing: nothing to rebuild

    pages.set('c'.repeat(64), '<h1>Late page</h1>')
    markAuthored('c'.repeat(64))
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(pageText()).toContain('Late page')
    expect(claims).toEqual([true])
  })
})

describe('the gate — a page from elsewhere that has not been reviewed renders inert (page-run-gate.ts)', () => {
  const FOREIGN = 'c'.repeat(64)
  const FOREIGN_PAGE = '<h1>Foreign</h1><p>hello from elsewhere</p><script>window.__postitRan = true</script><style>h1{color:red}</style>'

  it('shows the page as text, runs nothing, and is never blank', async () => {
    pages.set(FOREIGN, FOREIGN_PAGE)
    // Under an adopted root, with no domain attributed and nothing reviewed:
    // foreign by position, unverified — exactly the page the site view gates.
    localStorage.setItem('hc:adopted-roots', JSON.stringify([['games']]))
    _resetAdoptedRootsCache()
    payload = { version: 1, title: 'Foreign', htmlSig: FOREIGN }
    EffectBus.emit('decorations:changed', {})
    await settle(500)

    const inert = post()?.querySelector('.postit-inert')
    expect(inert).toBeTruthy()
    expect(inert?.textContent).toContain('hello from elsewhere')
    expect(inert?.textContent).toContain('shown as text and nothing in it runs')
    expect(inert?.textContent).not.toContain('__postitRan')
    expect(inert?.textContent).not.toContain('color:red')
    expect(post()?.querySelector('.postit-page')).toBeNull()
    expect(post()?.querySelector('script')).toBeNull()
    expect((window as { __postitRan?: boolean }).__postitRan).toBeUndefined()
    expect(claims).toEqual([true])                // the surface is held, not blanked
  })

  it('the same page runs where it is your own — authored here, no adopted root over it', async () => {
    pages.set(FOREIGN, FOREIGN_PAGE)
    markAuthored(FOREIGN)
    payload = { version: 1, title: 'Foreign', htmlSig: FOREIGN }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    const page = post()?.querySelector('.postit-page')
    expect(page?.shadowRoot?.querySelector('script')).toBeTruthy()
    expect(post()?.querySelector('.postit-inert')).toBeNull()
  })

  // A review lets it run; it never lets it run as you (2026-11-16): someone
  // else's page runs in a sealed frame of its own origin, never in the hive's
  // document (page-run-gate.ts pageRunsSealed).
  it('a review that lands flips the post from inert to live in place — sealed, in a frame of its own', async () => {
    pages.set(FOREIGN, FOREIGN_PAGE)
    localStorage.setItem('hc:adopted-roots', JSON.stringify([['games']]))
    _resetAdoptedRootsCache()
    payload = { version: 1, title: 'Foreign', htmlSig: FOREIGN }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    expect(post()?.querySelector('.postit-inert')).toBeTruthy()

    // The participant reviewed and accepted it (the shared writer's record).
    localStorage.setItem('hc:feature-verified', JSON.stringify([{ sig: FOREIGN }]))
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(post()?.querySelector('.postit-inert')).toBeNull()
    const frame = post()?.querySelector<HTMLIFrameElement>('.postit-apart iframe')
    expect(frame?.getAttribute('sandbox')).toBe('allow-scripts')
    expect(frame?.srcdoc).toContain('hello from elsewhere')
    expect(post()?.querySelector('.postit-page')?.shadowRoot).toBeFalsy()
    expect((window as { __postitRan?: boolean }).__postitRan).toBeUndefined()
    localStorage.removeItem('hc:feature-verified')
  })
})

describe('the third way through — your voices\' word (page-safety-gate.ts)', () => {
  const FOREIGN = 'c'.repeat(64)
  const FOREIGN_PAGE = '<h1>Foreign</h1><p>hello from elsewhere</p><script>window.__postitRan = true</script>'
  const ALICE = '1'.repeat(64)

  /** The gate's answer for FOREIGN under the requirements `under`: Alice vouched, or did not. */
  const answered = async (under: string, vouches: boolean) => {
    const { pageSafetyDecision } = await import('../../sharing/page-safety-gate.js')
    const { safetyOf } = await import('../../sharing/safety-of.js')
    const { NO_SAFETY_REQUIREMENTS, safetyVoice, withSafetyNeed, withSafetyVoice } = await import('../../sharing/safety-requirements.js')
    const rule = withSafetyNeed(withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', safetyVoice(ALICE, 'alice.com')!), 'sealed', 1)
    const claims = vouches ? [{
      pubkey: ALICE, record: 'e'.repeat(64), signedAt: 1, hosts: ['one.example'],
      claim: { kind: 'safety-claim' as const, subject: FOREIGN, as: 'page' as const, verdict: 'safe' as const, level: 'sealed' as const, powers: [], checked: 'd'.repeat(64), at: 1 },
    }] : []
    return pageSafetyDecision(FOREIGN, safetyOf(FOREIGN, 'page', claims, rule), under)
  }
  /** An answer the test hands over when it chooses. */
  const deferred = () => {
    let settle!: (value: unknown) => void
    const promise = new Promise(resolve => { settle = resolve })
    return { promise, settle }
  }
  const held = (): void => {
    pages.set(FOREIGN, FOREIGN_PAGE)
    localStorage.setItem('hc:adopted-roots', JSON.stringify([['games']]))
    _resetAdoptedRootsCache()
    payload = { version: 1, title: 'Foreign', htmlSig: FOREIGN }
  }

  it('is text while your voices are asked, then runs sealed with the line in a row of its own', async () => {
    held()
    const answer = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answer.promise }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    // Asked: the page is text, and says your voices are being asked.
    expect(post()?.querySelector('.postit-inert')).toBeTruthy()
    expect(post()?.querySelector('.postit-vouched-held')?.textContent).toContain('Asking the voices you named')
    answer.settle(await answered('r1', true))
    await settle(500)
    expect(post()?.querySelector('.postit-inert')).toBeNull()
    expect(post()?.classList.contains('postit-host-apart')).toBe(true)
    const frame = post()?.querySelector<HTMLIFrameElement>('.postit-apart iframe')
    expect(frame?.getAttribute('sandbox')).toBe('allow-scripts')
    const strip = post()?.querySelector('.postit-vouched-by')
    expect(strip?.textContent).toBe('Runs sealed: vouched for by alice.com, which meets your rule of 1 of your 1 voices for sealed.')
    // Its own row, after the page, a child of the post: never laid over the page.
    expect(strip?.parentElement).toBe(post())
    expect(strip?.previousElementSibling?.classList.contains('postit-apart')).toBe(true)
    expect((window as { __postitRan?: boolean }).__postitRan).toBeUndefined()
    expect(claims).toEqual([true])
  })

  it('a running page stays up while your voices are asked again under the same requirements, and comes down first under others', async () => {
    held()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    const frame = post()?.querySelector('.postit-apart iframe')
    expect(frame).toBeTruthy()

    // Asked again under the same requirements: the page is not touched while they answer.
    const same = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return same.promise }
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(post()?.querySelector('.postit-apart iframe')).toBe(frame)
    same.settle(await answered('r1', true))
    await settle(500)
    expect(post()?.querySelector('.postit-apart iframe')).toBe(frame)

    // Under other requirements it is text again before they answer, and stays text when they say no.
    const other = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r2'); return other.promise }
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(post()?.querySelector('iframe')).toBeNull()
    expect(post()?.querySelector('.postit-vouched-held')?.textContent).toContain('Asking the voices you named')
    other.settle(await answered('r2', false))
    await settle(500)
    expect(post()?.querySelector('iframe')).toBeNull()
    expect(post()?.querySelector('.postit-vouched-held')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    expect(claims).toEqual([true])
  })

  it('a held line stays as it is while your voices are asked again under the same requirements', async () => {
    held()
    gate.ask = async () => answered('r1', false)
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    const first = post()
    expect(first?.querySelector('.postit-vouched-held')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    const again = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return again.promise }
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    expect(post()).toBe(first)
    expect(first?.querySelector('.postit-vouched-held')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
    again.settle(await answered('r1', false))
    await settle(500)
    expect(post()).toBe(first)
  })

  it('runs sealed on your voices\' word even where a reviewed page would run in the page itself', async () => {
    held()
    // On a managed site door, the owner's own replica runs in the page once
    // reviewed (feature-availability.ts runsSealed: isOwnReplicaAt), though
    // the review gate holds it until then. On your voices' word it never does.
    const record = document.createElement('script')
    record.type = 'application/json'
    record.id = 'hc-manage'
    record.textContent = JSON.stringify({ lineage: 'games' })
    document.head.appendChild(record)
    try {
      const { pageRunsSealed, mayRunPage } = await import('./page-run-gate.js')
      expect([mayRunPage(['games'], FOREIGN), pageRunsSealed(['games'], FOREIGN)]).toEqual([false, false])
      gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
      EffectBus.emit('decorations:changed', {})
      await settle(500)
      expect(post()?.querySelector('.postit-apart iframe')?.getAttribute('sandbox')).toBe('allow-scripts')
      expect((window as { __postitRan?: boolean }).__postitRan).toBeUndefined()
    } finally {
      record.remove()
    }
  })

  it('asks again when what you require changes, and the page is text first', async () => {
    held()
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    expect(post()?.querySelector('.postit-apart iframe')).toBeTruthy()
    const after = deferred()
    gate.ask = async (_sig, asking) => { asking?.('r2'); return after.promise }
    // The `safety` word says so when a require or drop line keeps a change.
    EffectBus.emit('safety:requirements-changed', { level: 'sealed' })
    await settle(500)
    expect(post()?.querySelector('iframe')).toBeNull()
    expect(post()?.querySelector('.postit-vouched-held')?.textContent).toContain('Asking the voices you named')
    after.settle(await answered('r2', false))
    await settle(500)
    expect(post()?.querySelector('.postit-vouched-held')?.textContent).toBe('Held: 0 of the 1 voices you require for sealed.')
  })

  it('a vouched page whose bytes are not here is drawn once a pass, never as text under the last line', async () => {
    held()
    pages.delete(FOREIGN)
    gate.ask = async (_sig, asking) => { asking?.('r1'); return answered('r1', true) }
    EffectBus.emit('decorations:changed', {})
    await settle(500)
    expect(post()?.querySelector('.postit-page')?.shadowRoot?.textContent).toContain('has not arrived yet')
    const drawn: { inert: boolean }[] = []
    const watch = new MutationObserver(records => {
      for (const record of records) for (const node of Array.from(record.addedNodes)) {
        if (node instanceof HTMLElement && node.classList.contains('hc-postit-view')) drawn.push({ inert: !!node.querySelector('.postit-inert') })
      }
    })
    watch.observe(document.body, { childList: true })
    gate.ask = async () => answered('r1', true)
    window.dispatchEvent(new Event('synchronize'))
    await settle(500)
    watch.disconnect()
    expect(drawn.filter(each => each.inert)).toEqual([])
    expect(post()?.querySelector('.postit-page')?.shadowRoot?.textContent).toContain('has not arrived yet')
  })
})
