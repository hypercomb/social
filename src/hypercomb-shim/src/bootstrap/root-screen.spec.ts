// root-screen.spec.ts — the root screen on the minimal host: what the host hands it, where
// the entry stands it, and how the hosts setup reaches it. (jwize, 2026-12-01: "basically a
// signature install of your choice. Basically it's just another operating system that we
// manage from hosts … we have access to the hosts setup that we can set a new signature as
// the root" · "phase out any angular and add this to our minimal host setup".)
//
// The screen itself — each door, each refusal, the take — is runtime's:
// hypercomb-runtime/src/root-screen.spec.ts.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_FOLLOW_KEY } from '@hypercomb/runtime/host-packages'
import { rootScreenGate } from '@hypercomb/runtime/root-screen'
import { manageRecord } from './manage-record'
import { builtInEntrances, hostRootScreen, hostRootShell } from './root-screen'

vi.mock('@hypercomb/runtime/root-screen', () => ({ rootScreenGate: vi.fn(async () => {}) }))
vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))

const here = dirname(fileURLToPath(import.meta.url))
const KEY = 'f'.repeat(64)

describe('what the minimal host hands the screen', () => {
  beforeEach(() => { localStorage.clear() })

  it('ships no default publisher: the host compiles in no domain and no key', () => {
    expect(hostRootShell().defaultFollow()).toBeNull()
    // Not even when the browser holds a follow record: that is never "the default".
    localStorage.setItem(INSTALL_FOLLOW_KEY, JSON.stringify({ pubkey: KEY, hosts: ['mine.example'] }))
    expect(hostRootShell().defaultFollow()).toBeNull()
  })

  it('offers the participant\'s own follow beside, and nobody when there is none or it is off', () => {
    expect(hostRootShell().ownFollow()).toBeNull()
    localStorage.setItem(INSTALL_FOLLOW_KEY, JSON.stringify({ pubkey: KEY, hosts: ['mine.example'], channel: 'mine' }))
    expect(hostRootShell().ownFollow()).toEqual({ pubkey: KEY, hosts: ['mine.example'], channel: 'mine' })
    localStorage.setItem(INSTALL_FOLLOW_KEY, 'off')
    expect(hostRootShell().ownFollow()).toBeNull()
    localStorage.setItem(INSTALL_FOLLOW_KEY, '{not json')
    expect(hostRootShell().ownFollow()).toBeNull()
  })

  it('refuses an index event that does not verify, and never throws on a malformed one', () => {
    const { verify } = hostRootShell()
    expect(verify({ kind: 30564, pubkey: KEY, content: '{}', tags: [], created_at: 1, id: 'x', sig: 'y' })).toBe(false)
    expect(verify({})).toBe(false)
  })

  it('carries its entrances, mobile and desktop, in its own bytes: a name, a signature or an empty slot, and hosts', () => {
    // jwize, 2026-12-04: "the signatures for these are embedded and always options to go back to from ?root".
    const entrances = builtInEntrances()
    expect(hostRootShell().entrances!()).toBe(entrances)
    expect(entrances.map(entry => entry.name).sort()).toEqual(['desktop', 'mobile'])
    for (const entry of entrances) {
      expect(entry.sig === '' || /^[a-f0-9]{64}$/.test(entry.sig)).toBe(true)
      expect(entry.hosts.length).toBeGreaterThan(0)
    }
    // They are bundled (an import), never fetched: the pin that verified this bundle vouches for them.
    const source = readFileSync(join(here, 'root-screen.ts'), 'utf8')
    expect(source).toMatch(/import ENTRANCES from '\.\/entrances\.json'/)
    expect(source).not.toMatch(/fetch\(/)
  })

  it('passes on the entry\'s import-map cache, and leaves it out when there is none', () => {
    const cache = async (): Promise<void> => {}
    expect(hostRootShell(cache).cacheImportMap).toBe(cache)
  })

  // jwize, 2026-12-08: "fix the root screen naming desktop while on mobile".
  it('says mobile is in effect when the kept view is mobile, and nothing otherwise', async () => {
    const docs = new Map<string, ArrayBuffer>()
    const pool = { name: 'host:view' } as unknown as FileSystemDirectoryHandle
    const store = { openPool: async () => (docs.has('view') ? pool : null), getPoolDoc: async () => docs.get('view') ?? null }
    const keep = (view: string): void => { docs.set('view', new TextEncoder().encode(JSON.stringify({ v: 1, view })).buffer as ArrayBuffer) }
    const holder = globalThis as { ioc?: unknown }
    const before = holder.ioc
    holder.ioc = { get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) }
    try {
      expect(await hostRootShell().viewInEffect!()).toBeNull()
      keep('mobile')
      expect(await hostRootShell().viewInEffect!()).toBe('mobile')
      keep('desktop')
      expect(await hostRootShell().viewInEffect!()).toBeNull()
    } finally { holder.ioc = before }
    expect('cacheImportMap' in hostRootShell()).toBe(false)
  })
})

describe('the gate on the minimal host', () => {
  beforeEach(() => {
    vi.mocked(rootScreenGate).mockClear()
    vi.mocked(manageRecord).mockReturnValue(null)
  })

  it('asks runtime\'s gate with the host\'s own shell', async () => {
    const cache = async (): Promise<void> => {}
    await hostRootScreen(cache)
    expect(rootScreenGate).toHaveBeenCalledTimes(1)
    const shell = vi.mocked(rootScreenGate).mock.calls[0]![0]
    expect(shell.defaultFollow()).toBeNull()
    expect(shell.cacheImportMap).toBe(cache)
  })

  it('stands aside on a managed site door, which runs the package its publisher names', async () => {
    vi.mocked(manageRecord).mockReturnValue({ lineage: 'site', publisher: KEY } as never)
    await hostRootScreen()
    expect(rootScreenGate).not.toHaveBeenCalled()
  })
})

describe('where the entry stands it', () => {
  const MAIN = readFileSync(join(here, '..', 'main.ts'), 'utf8')
  const BOOT = readFileSync(join(here, 'index.ts'), 'utf8')
  const SOURCE = readFileSync(join(here, 'root-screen.ts'), 'utf8')

  it('is awaited after the one-way door and before the host console and every dynamic load', () => {
    const at = MAIN.indexOf('await acquisition.rootScreen?.()')
    expect(at).toBeGreaterThan(MAIN.indexOf('if (await packedStoreBlocksBoot('))
    expect(at).toBeGreaterThan(MAIN.indexOf('acquisition = await loadBootstrap('))
    for (const later of ['acquisition.prompt()', 'await loader?.load?.()', 'loadBootBees?.()', 'await initializeRuntime(', 'await new hypercomb().act()']) {
      expect(MAIN.indexOf(later), later).toBeGreaterThan(at)
    }
    // A pin from before the screen existed has no gate: the call must not throw on it.
    expect(MAIN).not.toMatch(/await acquisition\.rootScreen\(\)/)
  })

  it('answers from the console before boot, with only the asking half in the entry bundle', () => {
    expect(MAIN.indexOf('root: askRootOverride,')).toBeGreaterThan(0)
    expect(MAIN.indexOf('root: askRootOverride,')).toBeLessThan(MAIN.indexOf('const boot = async'))
    expect(MAIN).toMatch(/import \{ askRootOverride \} from '@hypercomb\/runtime\/root-ask'/)
    // The screen is acquisition: it arrives with the pinned bootstrap, never in main.js.
    const code = MAIN.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')
    expect(code).not.toMatch(/runtime\/root-screen|bootstrap\/root-screen|takeRoot/)
  })

  it('finds the visitor\'s language asked for at boot, and the first page waits for it before the splash comes down', () => {
    // jwize, 2026-12-09: "translate the front page and the mobile · desktop switch too".
    const asked = MAIN.indexOf('void loadVisitorWords()')
    expect(asked).toBeGreaterThan(MAIN.indexOf('packedStoreBlocksBoot(await'))
    expect(asked).toBeLessThan(MAIN.indexOf('await loadBootstrap('))
    expect(MAIN).toMatch(/await visitorWordsWithin\(\)\n\s*document\.getElementById\('hc-splash'\)\?\.remove\(\)/)
  })

  it('is handed the import-map cache through the boot context, and carried by the pinned bootstrap', () => {
    // And the visitor's language: the screen stands before initializeRuntime loads any catalog.
    expect(MAIN).toMatch(/loadBootstrap\(\{ reason: 'cold', cacheImportMap, words: loadVisitorWords \}\)/)
    // It notes whether the screen was asked for first: the host's default package stands aside on such a boot.
    const screen = BOOT.slice(BOOT.indexOf('rootScreen: async'), BOOT.indexOf('defaultEntry: async'))
    expect(screen.indexOf('rootAsked = rootIsAsked()')).toBeGreaterThan(0)
    expect(screen.indexOf('rootAsked = rootIsAsked()')).toBeLessThan(screen.indexOf('await hostRootScreen(context.cacheImportMap, context.words)'))
    // The shell hands the language on to the screen.
    expect(SOURCE).toMatch(/\.\.\.\(words \? \{ words \} : \{\}\),/)
    expect(BOOT).toMatch(/rootScreen\?\(\): Promise<void>/)
  })

  it('carries no signer and no publisher of its own', () => {
    const code = SOURCE.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')
    expect(code).toMatch(/defaultFollow: \(\) => null,/)
    expect(code).not.toMatch(/signEvent|finalizeEvent|generateSecretKey/)
    expect(code).not.toMatch(/[a-f0-9]{64}/)
    expect(code).not.toMatch(/acquire\(|applySelection\(|localStorage\.setItem\(/)
  })
})

describe('how the hosts setup reaches it', () => {
  const PANEL = readFileSync(join(here, 'host-panel.ts'), 'utf8')
  const packages = PANEL.slice(PANEL.indexOf('  #packages(zones: string[]): HTMLElement {'), PANEL.indexOf('  /** The first visit to a managed site door'))

  it('is a link in Package replication to this page\'s own address asking for the screen', () => {
    expect(packages).toMatch(/root\.href = rootScreenHref\(location\.href\)/)
    expect(packages).toMatch(/root\.textContent = sig \? sayInLanguage\('host-panel\.set-another-root', 'Set another root…'\)\s*: sayInLanguage\('host-panel\.set-the-root', 'Set the root…'\)/)
    expect(PANEL).toMatch(/import \{ rootScreenHref \} from '@hypercomb\/runtime\/root-ask'/)
  })

  it('takes nothing itself: the take is a press on the screen\'s own form', () => {
    expect(PANEL).not.toMatch(/takeRoot|rootScreenGate/)
    // From the screen's own module it borrows the visitor's words, and nothing else (jwize, 2026-12-09).
    expect([...PANEL.matchAll(/import \{([^}]*)\} from '@hypercomb\/runtime\/root-screen'/g)].map(match => match[1]!.trim())).toEqual(['say as sayInLanguage'])
  })
})
