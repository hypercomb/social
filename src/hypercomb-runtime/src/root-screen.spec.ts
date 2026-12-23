// root-screen.spec.ts — the root screen every shell draws: which roots may be taken, by
// which door, what the list shows first, and that the screen keeps no record and no
// signer of its own. (jwize, 2026-11-13: "a place where we can do an override and set a
// new signature root so that we can host any os" · "before dynamic loads so that we have
// an injection point to save a corrupted or compromised build". 2026-12-01: "phase out
// any angular and add this to our minimal host setup".)
//
// Where each shell stands the screen is that shell's own ratchet:
// hypercomb-web/src/setup/root-override.spec.ts and
// hypercomb-shim/src/bootstrap/root-screen.spec.ts.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { acquire, applySelection, forgetPreviousRoot, layersIoFor, previousRoots, rootHolder, trustedHere } from './acquire'
import { headPackage, offeredPackages, type ChannelRead } from './host-packages'
import { INSTALLED_KEY } from './installed-package'
import {
  ROOT_ASK_KEY, WORDS_WAIT_MS, askRootOverride, askedInAddress, planOverride, usableEntrances, readsAsPackageRoot, recentOrder, rootForWord, rootScreenGate, rootScreenHref, takeRoot,
  waitForWords, type RootScreenShell, type Vouch,
} from './root-screen'
import { putAwayRoots, removeFromHistory } from './root-history'

vi.mock('./acquire', () => ({
  acquire: vi.fn(), applySelection: vi.fn(), forgetPreviousRoot: vi.fn(() => true), layersIoFor: vi.fn(), previousRoots: vi.fn(() => []), rootHolder: vi.fn(), trustedHere: vi.fn(),
}))
// What this domain and each carried host offer is a read of that host: none is made here.
vi.mock('./host-packages', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  headPackage: vi.fn(async () => null),
  offeredPackages: vi.fn(async () => []),
}))
vi.mock('./host-zones', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listHostZones: vi.fn(async () => ['carried.example']),
}))

const RUNNING = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const SIGNED = 'c'.repeat(64)
const base = { running: RUNNING, held: false, signed: null as string | null, forged: false, origin: false }
const vouch = (read: ChannelRead, kind: Vouch['kind'] = 'default', hosts: string[] = ['publisher.example']): Vouch =>
  ({ kind, read, hosts, pubkey: 'f'.repeat(64) })
const named: Vouch[] = [vouch({ state: 'named', packageSig: SIGNED, zone: 'publisher.example', createdAt: 1 })]
const unreachable: Vouch[] = [vouch({ state: 'unreachable' })]
const rootRecord = (record: unknown) => ({ read: async () => new TextEncoder().encode(JSON.stringify(record)) })

describe('planOverride', () => {
  it('takes a root that ran here before from what is held — the rollback', () => {
    expect(planOverride({ ...base, asked: OTHER, held: true })).toEqual({ take: true, by: 'held' })
    // Held wins over every other door: no host is asked for a rollback.
    expect(planOverride({ ...base, asked: OTHER, held: true, signed: OTHER, origin: true })).toEqual({ take: true, by: 'held' })
  })

  it('takes the root the followed publisher signed, and only that one, by the signed door', () => {
    expect(planOverride({ ...base, asked: SIGNED, signed: SIGNED })).toEqual({ take: true, by: 'signed' })
    expect(planOverride({ ...base, asked: OTHER, signed: SIGNED })).toEqual({ take: false, why: 'unvouched' })
  })

  it('takes a root this domain itself serves', () => {
    expect(planOverride({ ...base, asked: OTHER, origin: true })).toEqual({ take: true, by: 'origin' })
  })

  it('refuses what nothing vouches for, what already runs, and what is no signature', () => {
    expect(planOverride({ ...base, asked: OTHER })).toEqual({ take: false, why: 'unvouched' })
    expect(planOverride({ ...base, asked: RUNNING, held: true })).toEqual({ take: false, why: 'running' })
    for (const bad of ['', 'xyz', 'A'.repeat(63), `${OTHER}0`]) expect(planOverride({ ...base, asked: bad, held: true })).toEqual({ take: false, why: 'not-a-signature' })
    // Case and edges are folded, as a pasted signature needs.
    expect(planOverride({ ...base, asked: `  ${OTHER.toUpperCase()} `, held: true })).toEqual({ take: true, by: 'held' })
  })

  it('takes nothing on the word of a substituted index — a root that ran here is still a rollback', () => {
    expect(planOverride({ ...base, asked: SIGNED, signed: SIGNED, forged: true })).toEqual({ take: false, why: 'forged' })
    expect(planOverride({ ...base, asked: OTHER, origin: true, forged: true })).toEqual({ take: false, why: 'forged' })
    expect(planOverride({ ...base, asked: OTHER, held: true, forged: true })).toEqual({ take: true, by: 'held' })
  })
})

describe('what a word on the line means', () => {
  // jwize, 2026-12-02: "create a named Package and that package can be switched between from other packages like
  // the current package which is the dashboard" · "some sort of command line … we just go back to a previous
  // package or go to a new".
  const named = new Map([['dashboard', RUNNING], ['mobile', OTHER]])

  it('is the root itself for a signature, whatever is known here', () => {
    expect(rootForWord(SIGNED, { before: [], named: new Map() })).toEqual({ sig: SIGNED })
    expect(rootForWord(` ${SIGNED.toUpperCase()} `, { before: [OTHER], named })).toEqual({ sig: SIGNED })
  })

  it('is the package known here under that name', () => {
    expect(rootForWord('mobile', { before: [], named })).toEqual({ sig: OTHER })
    expect(rootForWord('Dashboard', { before: [], named })).toEqual({ sig: RUNNING })
    expect(rootForWord('minimal', { before: [], named })).toEqual({ why: 'no-such-name', name: 'minimal' })
  })

  it('goes back to the root that ran here before this one, and says so when none did', () => {
    expect(rootForWord('previous', { before: [OTHER, SIGNED], named })).toEqual({ sig: OTHER })
    expect(rootForWord('back', { before: [OTHER], named })).toEqual({ sig: OTHER })
    expect(rootForWord('previous', { before: [], named })).toEqual({ why: 'no-previous' })
    // The word wins over a package saved under it: that one is reached by its signature.
    expect(rootForWord('previous', { before: [OTHER], named: new Map([['previous', SIGNED]]) })).toEqual({ sig: OTHER })
  })

  it('is nothing for anything else', () => {
    for (const other of ['', 'two words', '9lives', 'a'.repeat(41), `${OTHER}0`, '../x']) expect(rootForWord(other, { before: [OTHER], named })).toEqual({ why: 'not-a-signature' })
  })
})

describe('what reads as a package root', () => {
  it('is a layer with packages under it and the bundles they import', () => {
    expect(readsAsPackageRoot({ name: 'essentials', cells: ['x'], dependencies: ['y.js'] })).toBe(true)
  })

  it('is never a branch of a package, a draft record, or anything else the store trusts', () => {
    expect(readsAsPackageRoot({ name: 'games', cells: ['x'] })).toBe(false)
    expect(readsAsPackageRoot({ name: 'leaf', bees: ['b.js'], dependencies: [] })).toBe(false)
    expect(readsAsPackageRoot({ draft: { of: RUNNING }, dependencies: ['y'], cells: ['x'] })).toBe(false)
    for (const bad of [null, undefined, 'x', 3, [], {}]) expect(readsAsPackageRoot(bad)).toBe(false)
  })
})

describe('what the address asks', () => {
  it('opens the screen, and fills the field only with a signature or one word', () => {
    expect(askedInAddress('')).toBeNull()
    expect(askedInAddress('?hive=abc')).toBeNull()
    expect(askedInAddress('?root')).toBe('')
    expect(askedInAddress('?root=')).toBe('')
    expect(askedInAddress(`?x=1&root=${OTHER.toUpperCase()}`)).toBe(OTHER)
    // A package's name, or the word that goes back: text for the field, nothing more.
    expect(askedInAddress('?root=Dashboard')).toBe('dashboard')
    expect(askedInAddress('?root=previous')).toBe('previous')
    // Anything else opens the screen empty.
    for (const other of ['two words', '9lives', '<script>', 'a'.repeat(41), `${OTHER}0`]) expect(askedInAddress(`?root=${encodeURIComponent(other)}`)).toBe('')
  })

  it('is this page\'s own address with the question added — what the hosts setup links to', () => {
    const href = rootScreenHref('https://host.example/hosts?x=1#top')
    expect(href).toBe('/hosts?x=1&root=#top')
    // …and that address opens the screen without filling it.
    expect(askedInAddress(new URL(href, 'https://host.example').search)).toBe('')
    expect(rootScreenHref('https://host.example/')).toBe('/?root=')
  })
})

describe('the take', () => {
  beforeEach(() => {
    vi.mocked(acquire).mockReset()
    vi.mocked(applySelection).mockReset()
    vi.mocked(layersIoFor).mockReset()
    vi.mocked(rootHolder).mockReset()
    vi.mocked(trustedHere).mockReset()
    localStorage.clear()
    localStorage.setItem(INSTALLED_KEY, RUNNING)
  })

  it('rolls back to a held root alone — no pick laid over it, and no host asked', async () => {
    vi.mocked(trustedHere).mockReturnValue(true)
    vi.mocked(layersIoFor).mockResolvedValue(rootRecord({ cells: ['x'], dependencies: ['y'] }) as never)
    vi.mocked(applySelection).mockResolvedValue({ ok: true })
    expect(await takeRoot(OTHER, unreachable)).toEqual({ ok: true, by: 'held' })
    expect(applySelection).toHaveBeenCalledWith(OTHER, [], {})
    expect(acquire).not.toHaveBeenCalled()
    expect(rootHolder).not.toHaveBeenCalled()
  })

  it('does not take a trusted signature that is only a branch or a draft record as the root', async () => {
    vi.mocked(trustedHere).mockReturnValue(true)
    vi.mocked(layersIoFor).mockResolvedValue(rootRecord({ name: 'games', cells: ['x'] }) as never)
    vi.mocked(rootHolder).mockResolvedValue(null)
    expect(await takeRoot(OTHER, unreachable)).toEqual({ ok: false, why: 'unvouched' })
    expect(applySelection).not.toHaveBeenCalled()
  })

  it('takes the signed root through the gate\'s override door, alone, from the publisher\'s hosts and the carried ones', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: SIGNED, fetched: 3, present: 0, holes: [], refused: [] })
    expect(await takeRoot(SIGNED, named)).toEqual({ ok: true, by: 'signed' })
    expect(acquire).toHaveBeenCalledWith(SIGNED, ['publisher.example', 'carried.example'], { alone: true, override: true })
    // The signed root needs no question to the origin.
    expect(rootHolder).not.toHaveBeenCalled()
  })

  it('never passes the override door for a root no signed record names — this domain\'s own goes by the self door', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(rootHolder).mockResolvedValue({ zone: 'localhost:3000', base: '', packageSig: OTHER, label: '', at: '', generation: null, layers: [], bees: [], dependencies: [] })
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: OTHER, fetched: 1, present: 0, holes: [], refused: [] })
    expect(await takeRoot(OTHER, named)).toEqual({ ok: true, by: 'origin' })
    const [, zones, options] = vi.mocked(acquire).mock.calls[0]!
    expect(zones).toHaveLength(1)
    expect(options).toEqual({ alone: true })
  })

  it('takes what this domain serves with no publisher at all — the minimal host, which ships none', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(rootHolder).mockResolvedValue({ zone: 'localhost:3000', base: '', packageSig: OTHER, label: '', at: '', generation: null, layers: [], bees: [], dependencies: [] })
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: OTHER, fetched: 1, present: 0, holes: [], refused: [] })
    expect(await takeRoot(OTHER, [])).toEqual({ ok: true, by: 'origin' })
    expect(vi.mocked(acquire).mock.calls[0]![2]).toEqual({ alone: true })
    // …and with nobody to vouch, a root this domain does not serve is refused untouched.
    vi.mocked(acquire).mockClear()
    vi.mocked(rootHolder).mockResolvedValue(null)
    expect(await takeRoot(SIGNED, [])).toEqual({ ok: false, why: 'unvouched' })
    expect(acquire).not.toHaveBeenCalled()
  })

  it('refuses what nothing vouches for without fetching or changing anything', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(rootHolder).mockResolvedValue(null)
    expect(await takeRoot(OTHER, named)).toEqual({ ok: false, why: 'unvouched' })
    expect(await takeRoot('nope', named)).toEqual({ ok: false, why: 'not-a-signature' })
    expect(await takeRoot(RUNNING, named)).toEqual({ ok: false, why: 'running' })
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
  })

  it('asks nobody when an index was substituted', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    expect(await takeRoot(OTHER, [vouch({ state: 'forged', door: 'bad.example' })])).toEqual({ ok: false, why: 'forged' })
    expect(rootHolder).not.toHaveBeenCalled()
    expect(acquire).not.toHaveBeenCalled()
  })

  it('still takes the default when another publisher\'s index was substituted', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: SIGNED, fetched: 1, present: 0, holes: [], refused: [] })
    const both = [...named, vouch({ state: 'forged', door: 'bad.example' }, 'followed', ['mine.example'])]
    expect(await takeRoot(SIGNED, both)).toEqual({ ok: true, by: 'signed' })
    // And nothing else is taken on the substituted one's word.
    expect(await takeRoot(OTHER, both)).toEqual({ ok: false, why: 'forged' })
  })

  it('takes what a publisher you follow signed from that publisher\'s hosts, not the default\'s', async () => {
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: OTHER, fetched: 1, present: 0, holes: [], refused: [] })
    const mine = vouch({ state: 'named', packageSig: OTHER, zone: 'mine.example', createdAt: 2 }, 'followed', ['mine.example'])
    expect(await takeRoot(OTHER, [...named, mine])).toEqual({ ok: true, by: 'signed' })
    expect(acquire).toHaveBeenCalledWith(OTHER, ['mine.example', 'carried.example'], { alone: true, override: true })
  })

  it('says why when the root could not be composed or had, and changes nothing', async () => {
    vi.mocked(trustedHere).mockReturnValue(true)
    vi.mocked(layersIoFor).mockResolvedValue(rootRecord({ cells: ['x'], dependencies: ['y'] }) as never)
    vi.mocked(applySelection).mockResolvedValue({ ok: false, error: 'aaaa… is not held here' })
    expect(await takeRoot(OTHER, unreachable)).toEqual({ ok: false, why: 'failed', detail: 'aaaa… is not held here' })
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(acquire).mockResolvedValue({ ok: false, packageSig: SIGNED, fetched: 0, present: 0, holes: ['h1', 'h2'], refused: [] })
    expect(await takeRoot(SIGNED, named)).toEqual({ ok: false, why: 'failed', detail: '2 file(s) could not be had' })
  })
})

describe('the order of the list', () => {
  const entry = (sig: string, from: 'before' | 'default' | 'signed' | 'saved' | 'here' | 'host', label = '') => ({ sig, from, label })
  const D = 'd'.repeat(64), H = 'e'.repeat(64), B = '1'.repeat(64), F = '2'.repeat(64), S = '3'.repeat(64), C = '4'.repeat(64)

  it('is the default, then what this domain offers, then what ran before, the followed one, the saved, the carried hosts', () => {
    const rows = recentOrder({
      signed: [entry(F, 'signed'), entry(D, 'default')],
      here: [entry(H, 'here')],
      before: [entry(B, 'before')],
      saved: [entry(S, 'saved')],
      hosts: [entry(C, 'host')],
    })
    expect(rows.map(row => row.from)).toEqual(['default', 'here', 'before', 'signed', 'saved', 'host'])
  })

  it('leads with what this domain offers where the shell ships no publisher — the minimal host', () => {
    const rows = recentOrder({ signed: [], here: [entry(H, 'here')], before: [entry(B, 'before')], saved: [], hosts: [entry(C, 'host')] })
    expect(rows.map(row => row.sig)).toEqual([H, B, C])
  })

  it('is one line per root, and a root that ran before says what else it is', () => {
    const rows = recentOrder({
      signed: [entry(D, 'default')],
      // The domain offers the very root the default names: one line, the default's.
      here: [entry(D, 'here')],
      // One that ran before is also a saved package: it wears the saved name, in the ran-before place.
      before: [entry(S, 'before')],
      saved: [entry(S, 'saved', 'mine')],
      hosts: [entry(D, 'host')],
    })
    expect(rows).toEqual([entry(D, 'default'), entry(S, 'saved', 'mine')])
  })
})

describe('the console door', () => {
  it('only leaves a note for the next boot — it takes nothing', () => {
    vi.useFakeTimers()
    sessionStorage.clear()
    vi.mocked(acquire).mockReset()
    expect(askRootOverride()).toMatch(/root screen/)
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('1')
    askRootOverride(OTHER.toUpperCase())
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe(OTHER)
    // A package's name, or the word that goes back, is kept for the screen's line; anything else is not.
    askRootOverride('Dashboard')
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('dashboard')
    askRootOverride('previous')
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('previous')
    askRootOverride('two words')
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('1')
    expect(acquire).not.toHaveBeenCalled()
    vi.clearAllTimers()
    vi.useRealTimers()
  })
})

describe('the gate', () => {
  const shell: RootScreenShell = { defaultFollow: () => null, ownFollow: () => null, verify: () => true }

  beforeEach(() => {
    vi.mocked(acquire).mockReset()
    vi.mocked(applySelection).mockReset()
    sessionStorage.clear()
    document.body.replaceChildren()
    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  })

  it('resolves at once, drawing nothing, when nobody asked', async () => {
    await rootScreenGate(shell)
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
  })

  it('draws the screen when the console asked, fills the field, and goes on untouched on Continue', async () => {
    sessionStorage.setItem(ROOT_ASK_KEY, OTHER)
    const gate = rootScreenGate(shell)
    await Promise.resolve()
    const screen = document.querySelector('[data-hc-root-screen]')!
    expect(screen).not.toBeNull()
    expect(screen.querySelector('input')!.value).toBe(OTHER)
    // The note is spent: a restart does not land back here.
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBeNull()
    ;[...screen.querySelectorAll('button')].find(button => button.type === 'button' && !button.closest('li'))!.click()
    await gate
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
  })

  it('waits for the language the shell hands in, then draws in it', async () => {
    // The minimal host draws the screen before the runtime loads any catalog: the shell's `words` loads the visitor's.
    sessionStorage.setItem(ROOT_ASK_KEY, OTHER)
    const catalog: Record<string, string> = {}
    ;(globalThis as { ioc?: unknown }).ioc = {
      get: (key: string) => key === '@hypercomb.social/I18n' ? { t: (word: string) => catalog[word] ?? word } : undefined,
    }
    try {
      let land!: () => void
      const words = (): Promise<void> => new Promise<void>(resolve => { land = () => { catalog['root.title'] = 'Paketwurzel'; resolve() } })
      const gate = rootScreenGate({ ...shell, words })
      await Promise.resolve()
      // Nothing is drawn while the language is on its way.
      expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
      land()
      await vi.waitFor(() => expect(document.querySelector('[data-hc-root-screen] h1')?.textContent).toBe('Paketwurzel'))
      // A line the catalog lacks still reads in English.
      const screen = document.querySelector('[data-hc-root-screen]')!
      const goOn = [...screen.querySelectorAll('button')].find(button => button.type === 'button' && !button.closest('li'))!
      expect(goOn.textContent).toBe('Continue without changing')
      goOn.click()
      await gate
    } finally {
      delete (globalThis as { ioc?: unknown }).ioc
    }
  })

  it('a language that never comes holds the screen no longer than the wait, and one that fails holds it not at all', async () => {
    const started = Date.now()
    await waitForWords(() => new Promise<void>(() => { /* never */ }), 30)
    expect(Date.now() - started).toBeLessThan(1000)
    await waitForWords(() => Promise.reject(new Error('offline')), 30)
    await waitForWords(() => { throw new Error('no service') }, 30)
    await waitForWords(undefined)
    // A slow link gets the English soon, never a screen that does not come.
    expect(WORDS_WAIT_MS).toBeLessThanOrEqual(2000)
  })

  it('stands aside on a published website', async () => {
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    await rootScreenGate(shell)
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
    // It read nothing: the note is still there for a page that may show the screen.
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('1')
  })
})

describe('the address takes the root it names, and nothing else starts', () => {
  // jwize, 2026-12-04: "You open by ?root and then nothing should load accept the root you provide
  // unless it is invalid. If invalid you should go to the ?root screen next refresh."
  const shell: RootScreenShell = { defaultFollow: () => null, ownFollow: () => null, verify: () => true }
  const settle = async (): Promise<void> => { for (let turn = 0; turn < 25; turn++) await new Promise(resolve => setTimeout(resolve, 0)) }
  const at = (search: string): void => history.replaceState(null, '', `/${search}`)
  /** The gate, watched: has it let the boot go on (the shell's next step is package code)? */
  const watch = (): { passed: () => boolean } => {
    let passed = false
    void rootScreenGate(shell).then(() => { passed = true })
    return { passed: () => passed }
  }

  beforeEach(() => {
    vi.mocked(acquire).mockReset()
    vi.mocked(applySelection).mockReset()
    vi.mocked(rootHolder).mockReset().mockResolvedValue(null)
    vi.mocked(trustedHere).mockReset().mockReturnValue(false)
    vi.mocked(headPackage).mockReset().mockResolvedValue(null)
    vi.mocked(offeredPackages).mockReset().mockResolvedValue([])
    sessionStorage.clear()
    localStorage.clear()
    localStorage.setItem(INSTALLED_KEY, RUNNING)
    document.body.replaceChildren()
    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  })
  afterEach(() => at(''))

  it('takes a signature on the address at once, with no press, and holds the boot while it does', async () => {
    vi.mocked(rootHolder).mockResolvedValue({ zone: 'localhost:3000', base: '', packageSig: OTHER, label: 'desktop', at: '', generation: null, layers: [], bees: [], dependencies: [] })
    // The take is still arriving: what ran here before must not start meanwhile.
    vi.mocked(acquire).mockReturnValue(new Promise(() => {}))
    at(`?root=${OTHER}`)
    const gate = watch()
    await settle()
    expect(acquire).toHaveBeenCalledTimes(1)
    expect(vi.mocked(acquire).mock.calls[0]![0]).toBe(OTHER)
    expect(vi.mocked(acquire).mock.calls[0]![2]).toEqual({ alone: true })
    expect(gate.passed()).toBe(false)
    expect(document.querySelector('[data-hc-root-screen]')).not.toBeNull()
    // The address stops asking, so the restart onto the new root does not take it twice.
    expect(location.search).toBe('')
  })

  it('takes a name on the address: the newest package this domain offers under it', async () => {
    const offer = (sig: string, label: string) => ({ zone: 'localhost:3000', base: '', packageSig: sig, label, at: '', generation: null, layers: [], bees: [], dependencies: [] })
    vi.mocked(offeredPackages).mockResolvedValue([offer(SIGNED, 'desktop'), offer(OTHER, 'mobile')] as never)
    vi.mocked(rootHolder).mockResolvedValue(offer(SIGNED, 'desktop') as never)
    vi.mocked(acquire).mockReturnValue(new Promise(() => {}))
    at('?root=desktop')
    const gate = watch()
    await settle()
    expect(vi.mocked(acquire).mock.calls.map(call => call[0])).toEqual([SIGNED])
    expect(gate.passed()).toBe(false)
  })

  it('refused, it runs nothing: the screen stands with the reason, and a refresh comes back to it', async () => {
    // Nobody vouches for it: not held, no publisher, and this domain does not serve it.
    vi.mocked(rootHolder).mockResolvedValue(null)
    at(`?root=${SIGNED}`)
    const gate = watch()
    await settle()
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
    expect(gate.passed()).toBe(false)
    const screen = document.querySelector('[data-hc-root-screen]')!
    expect(screen.querySelector('.hc-root-status')!.getAttribute('data-bad')).toBe('true')
    expect(screen.querySelector('.hc-root-status')!.textContent).toMatch(/Not taken/)
    // The address asks for the screen again — empty, so the refresh takes nothing either.
    expect(location.search).toBe('?root=')
    expect(askedInAddress(location.search)).toBe('')
  })

  it('a failed take is the same: nothing runs, and the address asks again', async () => {
    vi.mocked(rootHolder).mockResolvedValue({ zone: 'localhost:3000', base: '', packageSig: OTHER, label: '', at: '', generation: null, layers: [], bees: [], dependencies: [] })
    vi.mocked(acquire).mockResolvedValue({ ok: false, packageSig: OTHER, fetched: 0, present: 0, holes: ['h1'], refused: [] })
    at(`?root=${OTHER}`)
    const gate = watch()
    await settle()
    expect(gate.passed()).toBe(false)
    expect(location.search).toBe('?root=')
  })

  it('goes on when the address names exactly what runs here — that is the root asked for', async () => {
    at(`?root=${RUNNING}`)
    const gate = watch()
    await settle()
    expect(gate.passed()).toBe(true)
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
  })

  it('tells the shell a root was chosen, when the address names what runs and when a take lands', async () => {
    // The minimal host keeps the desktop view then (host-view.ts): a root asked for is a package to run.
    const chose = vi.fn(async () => {})
    at(`?root=${RUNNING}`)
    await rootScreenGate({ ...shell, chose })
    expect(chose).toHaveBeenCalledTimes(1)
    const refused = vi.fn(async () => {})
    vi.mocked(rootHolder).mockResolvedValue(null)
    at(`?root=${SIGNED}`)
    void rootScreenGate({ ...shell, chose: refused })
    await settle()
    expect(refused).not.toHaveBeenCalled()
  })

  it('a bare ?root and a note from the console only open the screen', async () => {
    at('?root')
    const bare = watch()
    await settle()
    expect(bare.passed()).toBe(false)
    expect(acquire).not.toHaveBeenCalled()
    document.body.replaceChildren()
    at('')
    sessionStorage.setItem(ROOT_ASK_KEY, OTHER)
    const noted = watch()
    await settle()
    expect(noted.passed()).toBe(false)
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
  })
})

describe('the entrances the shell carries', () => {
  // jwize, 2026-12-04: "the first time you are guided to the need either mobile or desktop the signatures for
  // these are embedded and always options to go back to from ?root even if you divide the packages into other
  // named items."
  const DESKTOP = 'd'.repeat(64)
  const MOBILE = 'e'.repeat(64)
  const ENTRANCES = [
    { name: 'desktop', sig: DESKTOP, hosts: ['machine.example'] },
    { name: 'mobile', sig: MOBILE, hosts: ['machine.example'] },
  ]
  const shell: RootScreenShell = { defaultFollow: () => null, ownFollow: () => null, verify: () => true, entrances: () => ENTRANCES }
  const settle = async (): Promise<void> => { for (let turn = 0; turn < 25; turn++) await new Promise(resolve => setTimeout(resolve, 0)) }
  const offer = (sig: string, label: string) => ({ zone: 'localhost:3000', base: '', packageSig: sig, label, at: '', generation: null, layers: [], bees: [], dependencies: [] })
  const open = async (fill = '1'): Promise<HTMLElement> => {
    sessionStorage.setItem(ROOT_ASK_KEY, fill)
    void rootScreenGate(shell)
    await settle()
    return document.querySelector<HTMLElement>('[data-hc-root-screen]')!
  }
  const lines = (screen: HTMLElement): HTMLLIElement[] => [...screen.querySelectorAll<HTMLLIElement>('.hc-root-card > .hc-root-list > li')]

  beforeEach(() => {
    vi.mocked(acquire).mockReset()
    vi.mocked(applySelection).mockReset()
    vi.mocked(rootHolder).mockReset().mockResolvedValue(null)
    vi.mocked(trustedHere).mockReset().mockReturnValue(false)
    vi.mocked(previousRoots).mockReset().mockReturnValue([])
    vi.mocked(headPackage).mockReset().mockResolvedValue(null)
    vi.mocked(offeredPackages).mockReset().mockResolvedValue([])
    sessionStorage.clear()
    localStorage.clear()
    localStorage.setItem(INSTALLED_KEY, RUNNING)
    document.body.replaceChildren()
  })

  it('offers only a named entry with a signature, each name once', () => {
    expect(usableEntrances([
      { name: 'Desktop', sig: DESKTOP.toUpperCase(), hosts: ['a'] },
      { name: 'mobile', sig: '', hosts: [] },
      { name: 'desktop', sig: MOBILE, hosts: [] },
      { name: '', sig: MOBILE, hosts: [] },
    ])).toEqual([{ name: 'desktop', sig: DESKTOP, hosts: ['a'] }])
    expect(usableEntrances(undefined)).toEqual([])
  })

  it('keeps both names when one build is published as desktop and mobile, and lists that root once', async () => {
    const shared = [
      { name: 'desktop', sig: DESKTOP, hosts: [] },
      { name: 'mobile', sig: DESKTOP, hosts: [] },
    ]
    expect(usableEntrances(shared).map(entry => entry.name)).toEqual(['desktop', 'mobile'])
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    void rootScreenGate({ ...shell, entrances: () => shared })
    await settle()
    const rows = [...document.querySelectorAll('.hc-root-back li')]
    expect(rows).toHaveLength(1)
    expect(rows[0].textContent).toContain('desktop, mobile')
  })

  it("lists the shell's own views as the way back, and opens one by its name without taking a root", async () => {
    // jwize, 2026-12-05: mobile is "just the host and the commmunity" — no package, so nothing to check or take.
    const open = vi.fn()
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    void rootScreenGate({ ...shell, entrances: () => [{ name: 'desktop', sig: DESKTOP, hosts: [] }], views: () => [{ name: 'mobile', open }] })
    await settle()
    const rows = [...document.querySelectorAll('.hc-root-back li')]
    expect(rows.map(row => row.textContent)).toEqual([expect.stringContaining('desktop'), expect.stringContaining('mobile')])
    rows[1]!.querySelector('button')!.click()
    const field = document.querySelector<HTMLInputElement>('[data-hc-root-screen] input')!
    expect(field.value).toBe('mobile')
    field.form!.requestSubmit()
    await settle()
    expect(open).toHaveBeenCalledTimes(1)
    expect(acquire).not.toHaveBeenCalled()
  })

  // jwize, 2026-12-08: "fix the root screen naming desktop while on mobile". On the minimal host's mobile
  // view no package code runs, so the package it holds is not what runs.
  it('names the view in effect as running, not the package it stands in front of, and choosing that package goes on into it', async () => {
    const chose = vi.fn(async () => {})
    localStorage.setItem(INSTALLED_KEY, DESKTOP)
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    let passed = false
    void rootScreenGate({
      ...shell, chose,
      entrances: () => [{ name: 'desktop', sig: DESKTOP, hosts: [] }],
      views: () => [{ name: 'mobile', open: vi.fn() }],
      viewInEffect: async () => 'mobile',
    }).then(() => { passed = true })
    await settle()
    const screen = document.querySelector<HTMLElement>('[data-hc-root-screen]')!
    const now = screen.querySelector<HTMLElement>('.hc-root-name')!.parentElement!
    expect(now.hidden).toBe(false)
    expect(now.textContent).toBe('Running here now: mobile')
    const rows = [...screen.querySelectorAll('.hc-root-back li')]
    expect(rows[0]!.textContent).toContain('desktop')
    expect(rows[0]!.querySelector('.mark')).toBeNull()
    expect(rows[1]!.querySelector('.mark')?.textContent).toBe('running')
    // Desktop is held here and not running: taking it is going on into it, with nothing fetched.
    rows[0]!.querySelector('button')!.click()
    screen.querySelector<HTMLInputElement>('input')!.form!.requestSubmit()
    await settle()
    expect(chose).toHaveBeenCalledTimes(1)
    expect(passed).toBe(true)
    expect(acquire).not.toHaveBeenCalled()
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
  })

  it('names the installed package as running when no view is in effect, and taking it again is refused', async () => {
    const chose = vi.fn(async () => {})
    localStorage.setItem(INSTALLED_KEY, DESKTOP)
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    void rootScreenGate({
      ...shell, chose,
      entrances: () => [{ name: 'desktop', sig: DESKTOP, hosts: [] }],
      views: () => [{ name: 'mobile', open: vi.fn() }],
      viewInEffect: async () => null,
    })
    await settle()
    const screen = document.querySelector<HTMLElement>('[data-hc-root-screen]')!
    const now = screen.querySelector<HTMLElement>('.hc-root-name')!.parentElement!
    expect(now.textContent).toBe(`Running here now: desktop${DESKTOP}`)
    const rows = [...screen.querySelectorAll('.hc-root-back li')]
    expect(rows[0]!.querySelector('.mark')?.textContent).toBe('running')
    expect(rows[1]!.querySelector('.mark')).toBeNull()
    rows[0]!.querySelector('button')!.click()
    screen.querySelector<HTMLInputElement>('input')!.form!.requestSubmit()
    await settle()
    expect(chose).not.toHaveBeenCalled()
    expect(screen.querySelector('.hc-root-status')!.textContent).toBe('That root is what runs here now.')
  })

  it('takes an entrance by the shell\'s own word: no index, no pool, and a substituted index does not stop it', () => {
    expect(planOverride({ ...base, asked: DESKTOP, builtIn: true })).toEqual({ take: true, by: 'built-in' })
    expect(planOverride({ ...base, asked: DESKTOP, builtIn: true, forged: true })).toEqual({ take: true, by: 'built-in' })
    // What runs is still not taken again, and a rollback to what is held still goes first.
    expect(planOverride({ ...base, asked: RUNNING, builtIn: true })).toEqual({ take: false, why: 'running' })
    expect(planOverride({ ...base, asked: DESKTOP, builtIn: true, held: true })).toEqual({ take: true, by: 'held' })
  })

  it('fetches an entrance from this domain first, then the hosts it names, through the override door', async () => {
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: MOBILE, fetched: 1, present: 0, holes: [], refused: [] })
    expect(await takeRoot(MOBILE, [vouch({ state: 'forged', door: 'evil.example' })], ENTRANCES)).toEqual({ ok: true, by: 'built-in' })
    const [sig, zones, options] = vi.mocked(acquire).mock.calls[0]!
    expect(sig).toBe(MOBILE)
    expect(zones).toEqual([location.host, 'machine.example'])
    expect(options).toEqual({ alone: true, override: true })
    // No pool was asked whether it holds it: the shell's own bytes vouch.
    expect(rootHolder).not.toHaveBeenCalled()
  })

  it('heads the list on every screen, says it is built in, and can never be removed', async () => {
    vi.mocked(previousRoots).mockReturnValue([OTHER])
    vi.mocked(offeredPackages).mockResolvedValue([offer(SIGNED, 'desktop')] as never)
    vi.mocked(headPackage).mockResolvedValue(offer(SIGNED, 'desktop') as never)
    const screen = await open()
    const rows = lines(screen)
    expect(rows.map(row => row.querySelector('.hc-root-sig')?.textContent).slice(0, 2)).toEqual([DESKTOP, MOBILE])
    expect(rows[0]!.textContent).toContain('Built into this host: desktop')
    expect(rows[1]!.textContent).toContain('Built into this host: mobile')
    for (const row of rows.slice(0, 2)) expect([...row.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Use'])
    // Offered, never run: drawing the list took nothing.
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
  })

  it('a name the domain moved on to keeps its word; the entrance stays the way back, and its word reaches it when nothing else does', async () => {
    // The domain divided its packages: `desktop` now names a newer one. The word follows the domain.
    vi.mocked(offeredPackages).mockResolvedValue([offer(SIGNED, 'desktop')] as never)
    vi.mocked(rootHolder).mockResolvedValue(offer(SIGNED, 'desktop') as never)
    vi.mocked(acquire).mockReturnValue(new Promise(() => {}))
    let screen = await open('desktop')
    screen.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(vi.mocked(acquire).mock.calls.map(call => call[0])).toEqual([SIGNED])
    // Nobody else names `mobile`: the word reaches the entrance.
    vi.mocked(acquire).mockClear()
    document.body.replaceChildren()
    screen = await open('mobile')
    screen.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(vi.mocked(acquire).mock.calls.map(call => call[0])).toEqual([MOBILE])
  })

  it('reads as the way back: its own heading over the built-in rows, and one line saying how to come here again', async () => {
    // jwize, 2026-12-04: "also make sure the way back is clear" · "should be a command line option and url address option".
    const screen = await open()
    const back = screen.querySelector<HTMLElement>('.hc-root-back')!
    expect(back.hidden).toBe(false)
    expect(back.previousElementSibling!.textContent).toBe('The way back, built into this host')
    expect([...back.querySelectorAll('.hc-root-sig')].map(sig => sig.textContent)).toEqual([DESKTOP, MOBILE])
    // The rest of the list stands apart, under its own heading.
    expect(screen.querySelector('.hc-root-list:not(.hc-root-back) .hc-root-sig')?.textContent ?? null).not.toBe(DESKTOP)
    expect(screen.querySelector('.hc-root-how-back')!.textContent).toBe('Come back here any time: type root on the command line, or add ?root to the address.')
  })

  it('a shell that carries none draws no such row', async () => {
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    void rootScreenGate({ defaultFollow: () => null, ownFollow: () => null, verify: () => true })
    await settle()
    expect(document.querySelector('[data-hc-root-screen]')!.textContent).not.toContain('Built into this host')
    expect(document.querySelector<HTMLElement>('.hc-root-back')!.hidden).toBe(true)
  })
})

describe('removing an install from the list', () => {
  // jwize, 2026-12-01: "remove installs from the install history as well."
  const shell: RootScreenShell = { defaultFollow: () => null, ownFollow: () => null, verify: () => true }
  const SAVED = 'd'.repeat(64)
  const settle = async (): Promise<void> => { for (let turn = 0; turn < 25; turn++) await new Promise(resolve => setTimeout(resolve, 0)) }
  const open = async (): Promise<HTMLElement> => {
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    void rootScreenGate(shell)
    await settle()
    return document.querySelector<HTMLElement>('[data-hc-root-screen]')!
  }
  const lines = (screen: HTMLElement): HTMLLIElement[] => [...screen.querySelectorAll<HTMLLIElement>('.hc-root-card > .hc-root-list > li')]
  const sigs = (screen: HTMLElement): (string | null | undefined)[] => lines(screen).map(line => line.querySelector('.hc-root-sig')?.textContent)
  const word = (line: Element, text: string): HTMLButtonElement | undefined => [...line.querySelectorAll('button')].find(button => button.textContent === text)
  /** This hive's saved packages pool, as the screen reads it: marker files, newest last. */
  const savedPool = (members: Record<string, string>): { removeEntry: ReturnType<typeof vi.fn> } => {
    const removeEntry = vi.fn()
    const dir = {
      keys: async function* (): AsyncGenerator<string> { yield* Object.keys(members) },
      getFileHandle: async (name: string) => {
        if (!(name in members)) throw new Error('no such member')
        return { getFile: async () => ({ text: async () => members[name], lastModified: 0 }) }
      },
      removeEntry,
    }
    // What was put away is a document in its own pool, written through the Store (root-history.ts).
    let putAway: ArrayBuffer | null = null
    const awayPool = { name: 'root:put-away' }
    const store = {
      initialize: async () => {}, hypercombRoot: { getDirectoryHandle: async () => dir },
      openPool: async () => (putAway ? awayPool : null), getPool: async () => awayPool,
      getPoolDoc: async () => putAway, putPoolDoc: async (_pool: unknown, bytes: ArrayBuffer) => { putAway = bytes; return 'written' },
    }
    ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/Store' ? store : undefined }
    return { removeEntry }
  }

  beforeEach(() => {
    vi.mocked(acquire).mockReset()
    vi.mocked(applySelection).mockReset()
    vi.mocked(forgetPreviousRoot).mockReset()
    vi.mocked(previousRoots).mockReset().mockReturnValue([])
    vi.mocked(headPackage).mockReset().mockResolvedValue(null)
    vi.mocked(offeredPackages).mockReset().mockResolvedValue([])
    sessionStorage.clear()
    localStorage.clear()
    localStorage.setItem(INSTALLED_KEY, RUNNING)
    document.body.replaceChildren()
    delete (globalThis as { ioc?: unknown }).ioc
    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  })
  afterEach(() => {
    vi.mocked(previousRoots).mockReset().mockReturnValue([])
    delete (globalThis as { ioc?: unknown }).ioc
    localStorage.clear()
  })

  it('forgets a root that ran here before: the line goes, its files stay, and nothing is taken', async () => {
    let ran = [OTHER, SIGNED]
    vi.mocked(previousRoots).mockImplementation(() => ran)
    vi.mocked(forgetPreviousRoot).mockImplementation(sig => { ran = ran.filter(other => other !== sig); return true })
    const screen = await open()
    expect(sigs(screen)).toEqual([OTHER, SIGNED])
    word(lines(screen)[0]!, 'Remove')!.click()
    await settle()
    expect(forgetPreviousRoot).toHaveBeenCalledWith(OTHER)
    expect(sigs(screen)).toEqual([SIGNED])
    // It was only ever a line: nothing is put away, and there is nothing to put back.
    expect(await putAwayRoots()).toEqual([])
    expect(screen.querySelector<HTMLElement>('.hc-root-away')!.hidden).toBe(true)
    expect(screen.querySelector('[role="status"]')!.textContent).toMatch(/files stay held here/)
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
    expect(localStorage.getItem(INSTALLED_KEY)).toBe(RUNNING)
  })

  it('puts a saved package away instead of deleting it, names it under the list, and puts it back', async () => {
    const { removeEntry } = savedPool({ '00000000': `${SAVED}\nminimal`, '00000001': `${OTHER}\nfull` })
    const screen = await open()
    expect(sigs(screen)).toEqual([OTHER, SAVED])
    word(lines(screen)[1]!, 'Remove')!.click()
    await settle()
    expect(sigs(screen)).toEqual([OTHER])
    expect(await putAwayRoots()).toEqual([SAVED])
    const fold = screen.querySelector<HTMLElement>('.hc-root-away')!
    expect(fold.hidden).toBe(false)
    expect(fold.querySelector('summary')!.textContent).toBe('Removed from this list (1)')
    expect(fold.querySelector('.hc-root-sig')!.textContent).toBe(SAVED)
    expect(fold.querySelector('li')!.textContent).toContain('minimal')
    // The pool is append-only: the member is still there.
    expect(removeEntry).not.toHaveBeenCalled()

    word(fold.querySelector('li')!, 'Put back')!.click()
    await settle()
    expect(sigs(screen)).toEqual([OTHER, SAVED])
    expect(fold.hidden).toBe(true)
    expect(await putAwayRoots()).toEqual([])
    expect(removeEntry).not.toHaveBeenCalled()
    expect(acquire).not.toHaveBeenCalled()
    expect(applySelection).not.toHaveBeenCalled()
  })

  it('offers Remove only on a line this device keeps, and never on the root that runs', async () => {
    savedPool({ '00000000': `${RUNNING}\nrunning-one`, '00000001': `${SAVED}\nminimal` })
    vi.mocked(headPackage).mockImplementation(async zone => ({ packageSig: zone === 'carried.example' ? SIGNED : OTHER, label: 'essentials', zone, at: '' }) as never)
    const screen = await open()
    const line = (sig: string): HTMLLIElement => lines(screen).find(row => row.querySelector('.hc-root-sig')?.textContent === sig)!
    // What this domain offers and what a carried host lists are not this device's to remove.
    expect(word(line(OTHER), 'Remove')).toBeUndefined()
    expect(word(line(SIGNED), 'Remove')).toBeUndefined()
    expect(word(line(RUNNING), 'Remove')).toBeUndefined()
    expect(word(line(SAVED), 'Remove')).toBeDefined()
    for (const sig of [OTHER, SIGNED, RUNNING, SAVED]) expect(word(line(sig), 'Use')).toBeDefined()
  })

  it('puts a removed package back by itself once it was taken again, so it never stands in both places', async () => {
    savedPool({ '00000000': `${SAVED}\nminimal`, '00000001': `${OTHER}\nfull` })
    await removeFromHistory(SAVED, true)
    // It was taken by its signature after it was removed, ran, and was left again.
    vi.mocked(previousRoots).mockReturnValue([SAVED])
    const screen = await open()
    expect(sigs(screen)).toEqual([SAVED, OTHER])
    expect(lines(screen)[0]!.textContent).toContain('minimal')
    expect(screen.querySelector<HTMLElement>('.hc-root-away')!.hidden).toBe(true)
    expect(await putAwayRoots()).toEqual([])
  })

  describe('switching by name', () => {
    const held = (): void => {
      vi.mocked(trustedHere).mockReturnValue(true)
      vi.mocked(layersIoFor).mockResolvedValue(rootRecord({ cells: ['x'], dependencies: ['y'] }) as never)
      // The take is refused at the very end, so the page is not restarted under the test.
      vi.mocked(applySelection).mockResolvedValue({ ok: false, error: 'stopped by the test' } as never)
    }
    const enter = async (screen: HTMLElement, typed?: string): Promise<void> => {
      const field = screen.querySelector('input')!
      if (typed !== undefined) field.value = typed
      screen.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await settle()
    }
    afterEach(() => {
      vi.mocked(trustedHere).mockReset()
      vi.mocked(layersIoFor).mockReset()
    })

    it('takes the package saved here under the name the console gave, on Enter', async () => {
      savedPool({ '00000000': `${SAVED}\ndashboard`, '00000001': `${OTHER}\nmobile` })
      held()
      sessionStorage.setItem(ROOT_ASK_KEY, 'dashboard')
      void rootScreenGate(shell)
      await settle()
      const screen = document.querySelector<HTMLElement>('[data-hc-root-screen]')!
      // The word only fills the line: nothing is taken until the press.
      expect(screen.querySelector('input')!.value).toBe('dashboard')
      expect(applySelection).not.toHaveBeenCalled()
      await enter(screen)
      expect(applySelection).toHaveBeenCalledTimes(1)
      expect(applySelection).toHaveBeenCalledWith(SAVED, [], {})
      expect(acquire).not.toHaveBeenCalled()
    })

    it('goes back to the root that ran before this one on `previous`', async () => {
      held()
      vi.mocked(previousRoots).mockReturnValue([OTHER, SIGNED])
      const screen = await open()
      await enter(screen, 'previous')
      expect(applySelection).toHaveBeenCalledWith(OTHER, [], {})
    })

    it('lists every named package this domain offers, and enters either by its name', async () => {
      // jwize, 2026-12-02: "mobile is the default for mobile and desktop for desktop" — a host sets both, and the
      // one that is not this device's default is still one word away.
      held()
      const row = (packageSig: string, label: string) => ({ packageSig, label, zone: 'localhost:3000', at: '' })
      vi.mocked(headPackage).mockResolvedValue(row(OTHER, 'mobile') as never)
      vi.mocked(offeredPackages).mockResolvedValue([row(OTHER, 'mobile'), row(SAVED, 'desktop')] as never)
      const screen = await open()
      expect(lines(screen).map(line => line.querySelector('.what')!.firstChild!.textContent)).toEqual([
        'This domain offers: mobile', 'This domain offers: desktop',
      ])
      await enter(screen, 'desktop')
      // Held here, so it is composed from what is held; a root not held would go by the origin door.
      expect(applySelection).toHaveBeenCalledWith(SAVED, [], {})
    })

    it('enters a root offered under two names by either, on one line', async () => {
      held()
      const row = (packageSig: string, label: string) => ({ packageSig, label, zone: 'localhost:3000', at: '' })
      vi.mocked(headPackage).mockResolvedValue(row(SAVED, 'desktop') as never)
      vi.mocked(offeredPackages).mockResolvedValue([row(SAVED, 'desktop'), row(SAVED, 'essentials')] as never)
      const screen = await open()
      expect(sigs(screen)).toEqual([SAVED])
      await enter(screen, 'essentials')
      expect(applySelection).toHaveBeenCalledWith(SAVED, [], {})
    })

    it('says the name of the package that runs', async () => {
      savedPool({ '00000000': `${RUNNING}\ndashboard`, '00000001': `${SAVED}\nmobile` })
      const screen = await open()
      expect(screen.querySelector('.hc-root-name')!.textContent).toBe('dashboard')
    })

    it('takes nothing for a name nobody saved or offered, or when nothing ran before, and says which', async () => {
      savedPool({ '00000000': `${SAVED}\ndashboard` })
      held()
      const screen = await open()
      await enter(screen, 'mobile')
      expect(screen.querySelector('[role="status"]')!.textContent).toMatch(/No package named mobile/)
      expect(screen.querySelector('input')!.getAttribute('aria-invalid')).toBe('true')
      await enter(screen, 'previous')
      expect(screen.querySelector('[role="status"]')!.textContent).toMatch(/No root ran here before/)
      expect(applySelection).not.toHaveBeenCalled()
      expect(acquire).not.toHaveBeenCalled()
    })
  })

  it('lists a package saved more than once as one line, its newest name', async () => {
    savedPool({ '00000000': `${SAVED}\nfirst`, '00000001': `${OTHER}\nfull`, '00000002': `${SAVED}\nminimal` })
    const screen = await open()
    expect(sigs(screen)).toEqual([SAVED, OTHER])
    expect(lines(screen)[0]!.textContent).toContain('minimal')
  })
})

describe('what the screen is made of', () => {
  const SOURCE = readFileSync(join(__dirname, 'root-screen.ts'), 'utf8')
  const ASK = readFileSync(join(__dirname, 'root-ask.ts'), 'utf8')

  it('takes on a press on its own form, or at once for what the address names — a note can only open it', () => {
    // The one call of the take is the screen's attempt: the form's submit and the address both reach it.
    expect([...SOURCE.matchAll(/takeRoot\(/g)]).toHaveLength(1)
    const attempt = SOURCE.slice(SOURCE.indexOf('const attempt = (): void => {'))
    expect(attempt).toMatch(/await takeRoot\(word\.sig, await vouches, entrances\)/)
    expect(SOURCE).toMatch(/form\.addEventListener\('submit', event => \{\s+event\.preventDefault\(\)\s+attempt\(\)/)
    expect(SOURCE).toMatch(/if \(atOnce\) attempt\(\)/)
    // Only the ADDRESS takes at once: the gate compares what the request read to what the address named.
    expect(SOURCE).toMatch(/await showRootScreen\(asked, shell, !!named && asked === named\)/)
    // A name or `previous` only names a root; the doors still decide whether it is taken.
    expect(SOURCE.slice(SOURCE.indexOf('export const rootForWord'), SOURCE.indexOf('// ── what is known here'))).not.toMatch(/takeRoot|acquire\(|applySelection\(|localStorage|fetch\(/)
    expect(SOURCE.slice(SOURCE.indexOf('export const rootScreenGate'))).not.toMatch(/takeRoot|acquire\(|applySelection\(/)
    // The asking half reaches nothing that could take one.
    expect(ASK).not.toMatch(/^import /m)
    expect(ASK).not.toMatch(/acquire|applySelection|takeRoot/)
  })

  it('keeps no record of its own, and stands aside on a published website and a sandbox door', () => {
    expect(SOURCE).not.toMatch(/localStorage\.setItem\(|createWritable\(|removeEntry\(/)
    expect(ASK).not.toMatch(/localStorage\.setItem\(|createWritable\(|removeEntry\(/)
    const gate = SOURCE.slice(SOURCE.indexOf('export const rootScreenGate'))
    expect(gate).toMatch(/__HC_READONLY__\?: boolean \}\)\.__HC_READONLY__ === true \|\| isSandboxDoor\(\)\) return/)
  })

  it('reads the default from the publisher the shell hands in, and its own follow only beside it', () => {
    const read = SOURCE.slice(SOURCE.indexOf('const readVouches = async'), SOURCE.indexOf('/** Where an activation leaves'))
    expect(read).toMatch(/ask\('default', standard\)/)
    expect(read).toMatch(/const standard = shell\.defaultFollow\(\)/)
    // The participant's own follow is offered beside it only when it names somebody else.
    expect(read).toMatch(/another \? ask\('followed', own\) : Promise\.resolve\(null\)/)
    // The screen itself never reads a follow record out of browser storage.
    expect(SOURCE).not.toMatch(/INSTALL_FOLLOW_KEY|hc:install-follow|readInstallFollow/)
    // There is no override record and no signing step to forge.
    expect(SOURCE + ASK).not.toMatch(/signEvent|finalizeEvent|nostr-tools/)
  })

  it('removes a line through the history module, and only where the device keeps the line', () => {
    expect([...SOURCE.matchAll(/removeFromHistory\(/g)]).toHaveLength(1)
    expect(SOURCE).toMatch(/if \(\(entry\.from === 'before' \|\| entry\.from === 'saved'\) && entry\.sig !== running\) \{/)
    expect(SOURCE).toMatch(/removeFromHistory\(entry\.sig, entry\.from === 'saved'\)/)
    // Removing and putting back never reach the take.
    const removing = SOURCE.slice(SOURCE.indexOf('// REMOVE: only a line'), SOURCE.indexOf('// What others say is asked ONCE'))
    expect(removing).not.toMatch(/takeRoot|acquire\(|applySelection\(|location\.reload/)
  })

  it('draws itself: no Angular, no package surface, no shell', () => {
    expect(SOURCE + ASK).not.toMatch(/@angular|registerShellSurface|@hypercomb\/essentials|@hypercomb\/shared|hypercomb-web|hypercomb-shim/)
  })
})
