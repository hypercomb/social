// view-switch.spec.ts — the three words a host keeps on every page of its own address (jwize,
// 2026-12-03, on a laptop that showed the front page: "my laptop shows the community view not
// the desktop view" · "Maybe if we put a way to change views in the search that might work? or
// some easy way to switch between the two" · "or the hosts view we talked about"). community is
// the front page, the package is what runs (or what this domain offers this device), hosts is
// where what runs is chosen. The word you are on does nothing; the others are one press away.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { offeredPackages } from '@hypercomb/runtime/host-packages'
import { manageRecord } from './manage-record'
import { installedPackageSig, type HostPackage } from './replicate'
import {
  UNNAMED_PACKAGE, frontViewSwitch, hideViewCorner, packageSlot, pressTypedView, pressView, showViewCorner, viewWords,
  type PackageSlot, type PressDeps,
} from './view-switch'

vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))
vi.mock('./replicate', () => ({ installPackage: vi.fn(), installedPackageSig: vi.fn(() => null) }))
vi.mock('@hypercomb/runtime/host-packages', () => ({ offeredPackages: vi.fn(async () => []) }))

const here = dirname(fileURLToPath(import.meta.url))
const TAG = 'hc-shim-views'
const DESKTOP = 'a'.repeat(64)
const MOBILE = 'b'.repeat(64)
const OTHER = 'c'.repeat(64)
const offer = (packageSig: string, label: string): HostPackage =>
  ({ zone: 'host.example', base: 'https://host.example', packageSig, label, at: '', generation: null, layers: [], bees: [], dependencies: [] })
const OFFERS = [offer(MOBILE, 'mobile'), offer(DESKTOP, 'desktop')]

const deps = (over: Partial<PressDeps> = {}): PressDeps & { go: ReturnType<typeof vi.fn>; enter: ReturnType<typeof vi.fn> } => ({
  go: vi.fn(),
  pressHosts: vi.fn(() => 'desk' as const),
  enter: vi.fn(),
  rootHref: () => '/?root=',
  ...over,
}) as never

const words = (element: Element): string[] => [...element.shadowRoot!.querySelectorAll('button')].map(button => button.textContent ?? '')
const button = (element: Element, word: string): HTMLButtonElement =>
  [...element.shadowRoot!.querySelectorAll('button')].find(entry => entry.textContent === word)!
/** Let the switch finish reading what this domain offers. */
const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve() }

let stops: (() => void)[] = []
beforeEach(() => {
  document.body.replaceChildren()
  vi.mocked(manageRecord).mockReturnValue(null)
  vi.mocked(installedPackageSig).mockReturnValue(null)
  vi.mocked(offeredPackages).mockResolvedValue([])
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
})
afterEach(() => {
  for (const stop of stops) stop()
  stops = []
  // The bus replays the last value to a new listener: leave the desk closed.
  EffectBus.emit('hosts:render', { open: false })
})

describe('what the package word stands for', () => {
  it('is the name the running root wears on this domain', () => {
    expect(packageSlot({ installed: DESKTOP, offers: OFFERS, phone: false })).toEqual({ state: 'running', word: 'desktop' })
    // The name is the root's, not the device's: a phone that took desktop runs desktop.
    expect(packageSlot({ installed: DESKTOP, offers: OFFERS, phone: true })).toEqual({ state: 'running', word: 'desktop' })
  })

  it('is a plain word for a root this domain offers under no name', () => {
    expect(packageSlot({ installed: OTHER, offers: OFFERS, phone: false })).toEqual({ state: 'running', word: UNNAMED_PACKAGE })
    expect(packageSlot({ installed: OTHER, offers: [offer(OTHER, 'Not A Word!')], phone: false })).toEqual({ state: 'running', word: UNNAMED_PACKAGE })
  })

  it('is what this domain offers this device while nothing runs: desktop, or mobile on a phone', () => {
    expect(packageSlot({ installed: null, offers: OFFERS, phone: false })).toEqual({ state: 'offered', word: 'desktop', pkg: OFFERS[1] })
    expect(packageSlot({ installed: null, offers: OFFERS, phone: true })).toEqual({ state: 'offered', word: 'mobile', pkg: OFFERS[0] })
  })

  it('is nothing on a host that offers no package for the device', () => {
    expect(packageSlot({ installed: null, offers: [], phone: false })).toEqual({ state: 'none' })
    expect(packageSlot({ installed: null, offers: [offer(MOBILE, 'mobile')], phone: false })).toEqual({ state: 'none' })
  })
})

describe('the words', () => {
  const running: PackageSlot = { state: 'running', word: 'desktop' }
  const offered: PackageSlot = { state: 'offered', word: 'desktop', pkg: OFFERS[1]! }

  it('are community, the package and hosts, in that order on every page', () => {
    expect(viewWords('inline', running).map(word => word.word)).toEqual(['community', 'desktop', 'hosts'])
    expect(viewWords('corner', running).map(word => word.word)).toEqual(['community', 'desktop', 'hosts'])
    expect(viewWords('inline', offered).map(word => word.word)).toEqual(['community', 'desktop', 'hosts'])
  })

  it('mark the one you are on: community on the front page, the package over a package', () => {
    expect(viewWords('inline', running).filter(word => word.current).map(word => word.view)).toEqual(['community'])
    expect(viewWords('corner', running).filter(word => word.current).map(word => word.view)).toEqual(['package'])
    // A package that is only offered is not where you are.
    expect(viewWords('inline', offered).filter(word => word.current).map(word => word.view)).toEqual(['community'])
  })

  it('leave the package out where nothing runs and nothing is offered, and never over a package', () => {
    expect(viewWords('inline', { state: 'none' }).map(word => word.word)).toEqual(['community', 'hosts'])
    expect(viewWords('corner', { state: 'none' }).map(word => word.word)).toEqual(['community', UNNAMED_PACKAGE, 'hosts'])
  })
})

describe('a press', () => {
  const running: PackageSlot = { state: 'running', word: 'desktop' }
  const offered: PackageSlot = { state: 'offered', word: 'desktop', pkg: OFFERS[1]! }

  it('does nothing on the word you are on', () => {
    const live = deps()
    expect(pressView('community', 'inline', running, live)).toBe('stay')
    expect(pressView('package', 'corner', running, live)).toBe('stay')
    expect(live.go).not.toHaveBeenCalled()
    expect(live.enter).not.toHaveBeenCalled()
  })

  it('goes from a package to the front page, and from the front page back to the package', () => {
    const live = deps()
    expect(pressView('community', 'corner', running, live)).toBe('community')
    expect(live.go).toHaveBeenLastCalledWith('/hosts')
    expect(pressView('package', 'inline', running, live)).toBe('package')
    expect(live.go).toHaveBeenLastCalledWith('/')
    expect(live.enter).not.toHaveBeenCalled()
  })

  it('enters the package this domain offers, where nothing runs yet', () => {
    const live = deps()
    expect(pressView('package', 'inline', offered, live)).toBe('entering')
    expect(live.enter).toHaveBeenCalledWith(OFFERS[1], 'desktop')
    expect(live.go).not.toHaveBeenCalled()
  })

  it('opens hosts as the running package\'s desk, and as the root screen from the front page', () => {
    const live = deps()
    expect(pressView('hosts', 'corner', running, live)).toBe('desk')
    expect(live.pressHosts).toHaveBeenCalledTimes(1)
    expect(live.go).not.toHaveBeenCalled()
    // The front page stands before any package code: no desk can be asked there.
    expect(pressView('hosts', 'inline', running, live)).toBe('root')
    expect(live.pressHosts).toHaveBeenCalledTimes(1)
    expect(live.go).toHaveBeenLastCalledWith('/?root=')
  })
})

describe('the switch on the front page', () => {
  it('says community and hosts on a host that offers nothing, and adds the package when the domain offers one', async () => {
    const bare = frontViewSwitch()!
    document.body.append(bare)
    await settle()
    expect(words(bare)).toEqual(['community', 'hosts'])
    expect(button(bare, 'community').getAttribute('aria-current')).toBe('page')

    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    const offering = frontViewSwitch()!
    document.body.append(offering)
    await settle()
    expect(words(offering)).toEqual(['community', 'desktop', 'hosts'])
    expect(button(offering, 'desktop').hasAttribute('aria-current')).toBe(false)
  })

  it('names what runs here once a package is installed', async () => {
    vi.mocked(installedPackageSig).mockReturnValue(DESKTOP)
    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    const standing = frontViewSwitch()!
    document.body.append(standing)
    // Before the domain is read, a running package still has its place on the switch.
    expect(words(standing)).toEqual(['community', UNNAMED_PACKAGE, 'hosts'])
    await settle()
    expect(words(standing)).toEqual(['community', 'desktop', 'hosts'])
  })

  it('takes a typed word as a press, and nothing else', async () => {
    vi.mocked(installedPackageSig).mockReturnValue(DESKTOP)
    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    const standing = frontViewSwitch()!
    document.body.append(standing)
    await settle()
    // The word you are on is on the switch, so the line is taken, and it goes nowhere.
    expect(pressTypedView(standing, '  Community ')).toBe(true)
    expect(pressTypedView(standing, 'desk')).toBe(false)
    expect(pressTypedView(standing, 'desktop computers')).toBe(false)
    expect(pressTypedView(null, 'community')).toBe(false)
  })

  it('is buttons, never links: a link invites a second tab on the same hive', async () => {
    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    const standing = frontViewSwitch()!
    document.body.append(standing)
    await settle()
    expect(standing.shadowRoot!.querySelector('a')).toBeNull()
    expect(standing.shadowRoot!.querySelectorAll('button')).toHaveLength(3)
    expect(standing.shadowRoot!.querySelector('nav')!.getAttribute('aria-label')).toBe('Views')
  })
})

describe('the switch over a package', () => {
  const corner = (): HTMLElement | null => document.querySelector<HTMLElement>(`${TAG}[place="corner"]`)

  it('is put up once, names the package, and is taken down for the front page', async () => {
    vi.mocked(installedPackageSig).mockReturnValue(DESKTOP)
    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    showViewCorner()
    showViewCorner()
    expect(document.querySelectorAll(TAG)).toHaveLength(1)
    await settle()
    expect(words(corner()!)).toEqual(['community', 'desktop', 'hosts'])
    expect(button(corner()!, 'desktop').getAttribute('aria-current')).toBe('page')
    hideViewCorner()
    expect(corner()).toBeNull()
  })

  it('opens the desk on hosts when the package answers', async () => {
    const opened = vi.fn()
    stops.push(EffectBus.on('hosts:open', opened))
    opened.mockClear()
    vi.mocked(installedPackageSig).mockReturnValue(DESKTOP)
    vi.mocked(offeredPackages).mockResolvedValue(OFFERS)
    showViewCorner()
    await settle()
    button(corner()!, 'hosts').click()
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('steps aside while the desk is up, and comes back when it closes', () => {
    showViewCorner()
    expect(corner()!.hidden).toBe(false)
    EffectBus.emit('hosts:render', { open: true })
    expect(corner()!.hidden).toBe(true)
    EffectBus.emit('hosts:render', { open: false })
    expect(corner()!.hidden).toBe(false)
  })

  it('never stands on a managed site door or a published website, in either place', () => {
    vi.mocked(manageRecord).mockReturnValue({ lineage: 'site', publisher: 'f'.repeat(64) } as never)
    showViewCorner()
    expect(corner()).toBeNull()
    expect(frontViewSwitch()).toBeNull()

    vi.mocked(manageRecord).mockReturnValue(null)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    showViewCorner()
    expect(corner()).toBeNull()
    expect(frontViewSwitch()).toBeNull()
  })
})

describe('what the switch is made of', () => {
  const SOURCE = readFileSync(join(here, 'view-switch.ts'), 'utf8')
  const BOOT = readFileSync(join(here, 'index.ts'), 'utf8')
  const PANEL = readFileSync(join(here, 'host-panel.ts'), 'utf8')
  const FRONT = readFileSync(join(here, 'showcase.ts'), 'utf8')
  const ENTRY = readFileSync(join(here, 'default-entry.ts'), 'utf8')
  const code = SOURCE.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')

  it('goes when it is hidden: a reset host style would otherwise keep it on the page over the desk', () => {
    expect(SOURCE).toMatch(/:host \{ all: initial \}\n:host\(\[hidden\]\) \{ display: none \}/)
  })

  it('opens no door of its own: a press enters by the install a first visit makes, and keeps nothing in the browser', () => {
    expect(code).not.toMatch(/acquire\(|installPackage\(|applySelection\(|takeRoot|localStorage|sessionStorage/)
    expect(code).not.toMatch(/@angular|@hypercomb\/essentials|@hypercomb\/shared/)
    expect(code).toMatch(/enter: \(pkg, name\) => enterByHand\(pkg, name, cacheImportMap\)/)
    // The package it enters is this domain's own offer for this device, read the way the default entry reads it.
    expect(code).toMatch(/offeredAs\(q\.offers, name\)/)
    expect(ENTRY).toMatch(/export const enterByHand = [\s\S]*?install: \(asked, onHeld\) => installPackage\(asked, \[\], \{ onHeld \}\),[\s\S]*?restart: \(\) => location\.assign\('\/'\),/)
  })

  it('is the host\'s: in the corner when the front page steps aside for a package, and in the front page itself otherwise', () => {
    expect(BOOT).toMatch(/prompt: \(\) => \{ hideViewCorner\(\); showHostPanel\(\) \},/)
    expect(BOOT).toMatch(/dismiss: \(\) => \{ hideHostPanel\(\); showViewCorner\(\) \},/)
    expect(PANEL).toMatch(/const views = frontViewSwitch\(\)/)
    expect(PANEL).toMatch(/\.\.\.\(views \? \{ views, onViewWord: \(line: string\) => pressTypedView\(views, line\) \} : \{\}\),/)
    // Under the search, in the page's own flow.
    expect(FRONT).toMatch(/hero\.append\(brand, searchBox, \.\.\.\(options\.views \? \[options\.views\] : \[\]\), searchAdd\)/)
  })

  it('lets the search take a view\'s word at Enter, and only while it offers no domain to add', () => {
    expect(FRONT).toMatch(/if \(event\.key !== 'Enter'\) return\n[^\n]*\n\s*if \(!offered && options\.onViewWord\?\.\(search\.value\)\) \{/)
  })
})
