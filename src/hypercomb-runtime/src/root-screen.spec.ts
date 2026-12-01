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
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acquire, applySelection, layersIoFor, rootHolder, trustedHere } from './acquire'
import type { ChannelRead } from './host-packages'
import { INSTALLED_KEY } from './installed-package'
import {
  ROOT_ASK_KEY, askRootOverride, askedInAddress, planOverride, readsAsPackageRoot, recentOrder, rootScreenGate, rootScreenHref, takeRoot,
  type RootScreenShell, type Vouch,
} from './root-screen'

vi.mock('./acquire', () => ({
  acquire: vi.fn(), applySelection: vi.fn(), layersIoFor: vi.fn(), previousRoots: vi.fn(() => []), rootHolder: vi.fn(), trustedHere: vi.fn(),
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
  it('opens the screen, and fills the field only with a signature', () => {
    expect(askedInAddress('')).toBeNull()
    expect(askedInAddress('?hive=abc')).toBeNull()
    expect(askedInAddress('?root')).toBe('')
    expect(askedInAddress('?root=')).toBe('')
    expect(askedInAddress('?root=not-a-sig')).toBe('')
    expect(askedInAddress(`?x=1&root=${OTHER.toUpperCase()}`)).toBe(OTHER)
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
    askRootOverride('garbage')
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

  it('stands aside on a published website', async () => {
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    await rootScreenGate(shell)
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
    // It read nothing: the note is still there for a page that may show the screen.
    expect(sessionStorage.getItem(ROOT_ASK_KEY)).toBe('1')
  })
})

describe('what the screen is made of', () => {
  const SOURCE = readFileSync(join(__dirname, 'root-screen.ts'), 'utf8')
  const ASK = readFileSync(join(__dirname, 'root-ask.ts'), 'utf8')

  it('takes only on a press on its own form — an address or a note can only open it', () => {
    // The one call of the take is inside the form's submit.
    expect([...SOURCE.matchAll(/takeRoot\(/g)]).toHaveLength(1)
    const submit = SOURCE.slice(SOURCE.indexOf("form.addEventListener('submit'"))
    expect(submit).toMatch(/await takeRoot\(asked, await vouches\)/)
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

  it('draws itself: no Angular, no package surface, no shell', () => {
    expect(SOURCE + ASK).not.toMatch(/@angular|registerShellSurface|@hypercomb\/essentials|@hypercomb\/shared|hypercomb-web|hypercomb-shim/)
  })
})
