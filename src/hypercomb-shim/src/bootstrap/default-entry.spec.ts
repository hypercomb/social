// default-entry.spec.ts — the host's default package for this device (jwize, 2026-12-02:
// "Perhaps you should have mobile and desktop views named signatures that are installed by
// default whichever we choose." · "mobile is the default for mobile and desktop for
// desktop."). A first visit to a host that offers a package under the device's name enters
// it; a host that names none keeps its front page; and a browser that runs anything is
// never moved.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { manageRecord } from './manage-record'
import {
  DEFAULT_ENTRY, DEFAULT_ENTRY_TRIED_KEY, askFirst, builtInAs, choiceOrder, defaultEntryName, enterDefault, enterDesktop, mayEnterDefault, offeredAs,
  type DefaultEntryDeps,
} from './default-entry'
import type { HostPackage, InstallOutcome } from './replicate'

vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))
// The entry is handed everything it reaches for; these are only what its module imports.
vi.mock('./replicate', () => ({ acquire: vi.fn(), installPackage: vi.fn(), installedPackageSig: vi.fn(() => null) }))
vi.mock('./root-screen', () => ({ builtInEntrances: vi.fn(() => []) }))
vi.mock('./host-view', () => ({ writeHostView: vi.fn(async () => true) }))
vi.mock('@hypercomb/runtime/host-packages', () => ({ offeredPackages: vi.fn(async () => []) }))

const here = dirname(fileURLToPath(import.meta.url))
const DESKTOP = 'a'.repeat(64)
const MOBILE = 'b'.repeat(64)
const OTHER = 'c'.repeat(64)
const offer = (packageSig: string, label: string): HostPackage =>
  ({ zone: 'host.example', base: 'https://host.example', packageSig, label, at: '', generation: null, layers: [], bees: [], dependencies: [] })
const ok: InstallOutcome = { ok: true, packageSig: DESKTOP, fetched: 3, present: 0, holes: [], refused: [] }
const refused: InstallOutcome = { ok: false, packageSig: DESKTOP, fetched: 0, present: 0, holes: ['x'], refused: [], error: 'a file could not be had' }

const world = (over: Partial<DefaultEntryDeps> & { offers?: HostPackage[]; outcome?: InstallOutcome } = {}) => {
  let installed: string | null = null
  const said: (string | null)[] = []
  const install = vi.fn(async (pkg: HostPackage, onHeld: (file: string) => void) => {
    onHeld('one'); onHeld('two')
    const outcome = over.outcome ?? ok
    if (outcome.ok) installed = pkg.packageSig
    return outcome
  })
  const deps: DefaultEntryDeps = {
    installed: () => installed,
    phone: () => false,
    zone: () => 'host.example',
    offered: vi.fn(async () => over.offers ?? [offer(MOBILE, 'mobile'), offer(DESKTOP, 'desktop'), offer(OTHER, 'essentials')]),
    install,
    // The visitor answers the question by picking the first name offered (this device's own).
    choose: vi.fn(async (names: readonly string[]) => names[0] ?? null),
    say: text => { said.push(text) },
    cacheImportMap: vi.fn(async () => {}),
    restart: vi.fn(),
    rootAsked: false,
    keep: vi.fn(async () => true),
    onHost: vi.fn(),
    ...over,
  }
  return { deps, install, said, setInstalled: (sig: string | null) => { installed = sig } }
}

const cold = { installed: null, pathname: '/', search: '', rootAsked: false, managed: false, readonly: false, sandbox: false }

beforeEach(() => {
  sessionStorage.clear()
  vi.mocked(manageRecord).mockReturnValue(null)
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
  history.replaceState(null, '', '/')
})

describe('which entrance a device takes', () => {
  it('is mobile on a phone and desktop on everything else', () => {
    expect(defaultEntryName(true)).toBe('mobile')
    expect(defaultEntryName(false)).toBe('desktop')
    expect(DEFAULT_ENTRY).toEqual({ phone: 'mobile', desktop: 'desktop' })
  })

  it('is the newest package the domain offers under that name, and nothing when it offers none', () => {
    const offers = [offer(MOBILE, 'Mobile'), offer(DESKTOP, 'desktop'), offer(OTHER, 'desktop')]
    expect(offeredAs(offers, 'mobile')?.packageSig).toBe(MOBILE)
    expect(offeredAs(offers, 'desktop')?.packageSig).toBe(DESKTOP)
    expect(offeredAs([offer(OTHER, 'essentials')], 'desktop')).toBeNull()
    expect(offeredAs([], 'mobile')).toBeNull()
  })
})

describe('when a default may be entered', () => {
  it('is a first visit to the host\'s bare address', () => {
    expect(mayEnterDefault(cold)).toBe(true)
    expect(mayEnterDefault({ ...cold, pathname: '' })).toBe(true)
  })

  it('never moves a browser that already runs a package', () => {
    expect(mayEnterDefault({ ...cold, installed: OTHER })).toBe(false)
  })

  it('stands aside for a path, a question, the root screen, a managed door, a published site and a sandbox', () => {
    expect(mayEnterDefault({ ...cold, pathname: '/hosts' })).toBe(false)
    expect(mayEnterDefault({ ...cold, pathname: '/@hypercomb' })).toBe(false)
    expect(mayEnterDefault({ ...cold, search: '?add=x' })).toBe(false)
    expect(mayEnterDefault({ ...cold, rootAsked: true })).toBe(false)
    expect(mayEnterDefault({ ...cold, managed: true })).toBe(false)
    expect(mayEnterDefault({ ...cold, readonly: true })).toBe(false)
    expect(mayEnterDefault({ ...cold, sandbox: true })).toBe(false)
  })
})

describe('entering it', () => {
  it('takes desktop on a desktop: installs this domain\'s package, caches the map, and starts the page again', async () => {
    const w = world()
    expect(await enterDefault(w.deps)).toBe('entered')
    expect(w.install).toHaveBeenCalledTimes(1)
    expect(w.install.mock.calls[0]![0].packageSig).toBe(DESKTOP)
    expect(w.deps.offered).toHaveBeenCalledWith('host.example')
    expect(w.deps.cacheImportMap).toHaveBeenCalledTimes(1)
    expect(w.deps.restart).toHaveBeenCalledTimes(1)
    expect(w.said[0]).toBe('Opening desktop…')
  })

  it('keeps mobile on a phone as the host\'s own view: nothing installed, nothing restarted', async () => {
    // jwize, 2026-12-05: "We need the host mobile with the commmunity not some broken version."
    const w = world({ phone: () => true })
    expect(await enterDefault(w.deps)).toBe('host')
    expect(w.install).not.toHaveBeenCalled()
    expect(w.deps.restart).not.toHaveBeenCalled()
    expect(w.deps.keep).toHaveBeenCalledWith('mobile')
    expect(w.deps.onHost).toHaveBeenCalledTimes(1)
    expect(w.said).toEqual([])
  })

  it('keeps desktop when desktop is picked, then installs it', async () => {
    const w = world()
    expect(await enterDefault(w.deps)).toBe('entered')
    expect(w.deps.keep).toHaveBeenCalledWith('desktop')
    expect(w.deps.onHost).not.toHaveBeenCalled()
  })

  it('never asks a browser that chose a view before', async () => {
    // jwize, 2026-12-05: "even when I click the mobile the switch comes up every refresh."
    for (const chosen of ['mobile', 'desktop'] as const) {
      const w = world({ chosen })
      expect(await enterDefault(w.deps)).toBe('not-now')
      expect(w.deps.choose).not.toHaveBeenCalled()
      expect(w.install).not.toHaveBeenCalled()
    }
  })

  it('does not ask again in a session where a pick already ran, even one that would not install', async () => {
    const w = world({ outcome: refused })
    expect(await enterDefault(w.deps)).toBe('failed')
    const again = world()
    expect(await enterDefault(again.deps)).toBe('not-now')
    expect(again.deps.choose).not.toHaveBeenCalled()
  })

  it('asks nothing over a front page that is a staged presentation, and still asks where there is none', async () => {
    const shown = world()
    let asked = 0
    const choose = async (): Promise<string | null> => { asked += 1; return null }
    expect(await enterDefault({ ...shown.deps, choose, presents: async () => true })).toBe('not-now')
    expect(asked).toBe(0)
    expect(await enterDefault({ ...world().deps, choose, presents: async () => false })).toBe('declined')
    // A card that cannot be read is no presentation: the question stands as before.
    expect(await enterDefault({ ...world().deps, choose, presents: async () => { throw new Error('offline') } })).toBe('declined')
    expect(asked).toBe(2)
  })

  it('leaves the front page alone on a host that names neither entrance', async () => {
    const w = world({ offers: [offer(OTHER, 'essentials')] })
    expect(await enterDefault(w.deps)).toBe('no-default')
    expect(w.deps.choose).not.toHaveBeenCalled()
    expect(w.install).not.toHaveBeenCalled()
    expect(w.deps.restart).not.toHaveBeenCalled()
    expect(w.said).toEqual([])
    expect(sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY)).toBeNull()
  })

  describe('the host\'s built-in entrance is the floor', () => {
    // jwize, 2026-12-04: "the first time you are guided to the need either mobile or desktop the signatures for
    // these are embedded". The domain's newest under the name is preferred; the built-in one is the floor.
    const BUILT_DESKTOP = 'd'.repeat(64)
    const BUILT_MOBILE = 'e'.repeat(64)
    const builtIn = () => [
      { name: 'desktop', sig: BUILT_DESKTOP, hosts: ['machine.example'] },
      { name: 'mobile', sig: BUILT_MOBILE, hosts: ['machine.example'] },
    ]
    const floor = (over: Partial<DefaultEntryDeps> & { offers?: HostPackage[]; outcome?: InstallOutcome } = {}) => {
      const w = world({ builtIn, ...over })
      const installBuiltIn = vi.fn(async (entry: { sig: string }, onHeld: (file: string) => void) => {
        onHeld('one')
        const outcome = over.outcome ?? ok
        if (outcome.ok) w.setInstalled(entry.sig)
        return outcome
      })
      ;(w.deps as { installBuiltIn?: unknown }).installBuiltIn = installBuiltIn
      return { ...w, installBuiltIn }
    }

    it('names the entrance under the device\'s name, and nothing for a name it does not carry', () => {
      expect(builtInAs(builtIn(), 'mobile')?.sig).toBe(BUILT_MOBILE)
      expect(builtInAs(builtIn(), 'essentials')).toBeNull()
      expect(builtInAs([{ name: 'mobile', sig: '', hosts: [] }], 'mobile')).toBeNull()
    })

    it('prefers what the domain offers under the name', async () => {
      const w = floor()
      expect(await enterDefault(w.deps)).toBe('entered')
      expect(w.install.mock.calls[0]![0].packageSig).toBe(DESKTOP)
      expect(w.installBuiltIn).not.toHaveBeenCalled()
    })

    it('enters the built-in one when the domain offers none under the name', async () => {
      const w = floor({ offers: [offer(OTHER, 'essentials')] })
      expect(await enterDefault(w.deps)).toBe('entered')
      expect(w.install).not.toHaveBeenCalled()
      expect(w.installBuiltIn.mock.calls[0]![0].sig).toBe(BUILT_DESKTOP)
      expect(w.said[0]).toBe('Opening desktop…')
      expect(w.deps.restart).toHaveBeenCalledTimes(1)
    })

    it('is still a first visit\'s default: never over a running package, never when the root screen was asked', async () => {
      const running = floor({ offers: [] })
      running.setInstalled(OTHER)
      expect(await enterDefault(running.deps)).toBe('not-now')
      const asked = floor({ offers: [], rootAsked: true })
      expect(await enterDefault(asked.deps)).toBe('not-now')
      expect(running.installBuiltIn).not.toHaveBeenCalled()
      expect(asked.installBuiltIn).not.toHaveBeenCalled()
    })

    it('a floor that will not install leaves the front page, and is not tried again this session', async () => {
      const w = floor({ offers: [], outcome: refused })
      expect(await enterDefault(w.deps)).toBe('failed')
      expect(sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY)).toBe(BUILT_DESKTOP)
      expect(await enterDefault(w.deps)).toBe('not-now')
      expect(w.installBuiltIn).toHaveBeenCalledTimes(1)
    })
  })

  describe('ask first', () => {
    // jwize, 2026-12-04: "Ask first" — a first visit runs nothing and asks mobile or desktop; a package starts
    // only when the visitor picks one. These fail if a first visit ever starts a package without a pick.
    const settle = async (): Promise<void> => { for (let turn = 0; turn < 10; turn++) await new Promise(resolve => setTimeout(resolve, 0)) }

    it('asks with this device\'s own name first, and never picks on its own', async () => {
      expect(choiceOrder(false)).toEqual(['desktop', 'mobile'])
      expect(choiceOrder(true)).toEqual(['mobile', 'desktop'])
      const desk = world()
      await enterDefault(desk.deps)
      expect(desk.deps.choose).toHaveBeenCalledWith(['desktop', 'mobile'])
      sessionStorage.clear()
      const phone = world({ phone: () => true })
      await enterDefault(phone.deps)
      expect(phone.deps.choose).toHaveBeenCalledWith(['mobile', 'desktop'])
    })

    it('starts nothing while the question stands', async () => {
      const w = world({ choose: vi.fn(() => new Promise<string | null>(() => {})) })
      void enterDefault(w.deps)
      await settle()
      expect(w.deps.choose).toHaveBeenCalledTimes(1)
      expect(w.install).not.toHaveBeenCalled()
      expect(w.deps.restart).not.toHaveBeenCalled()
      expect(w.said).toEqual([])
      expect(sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY)).toBeNull()
    })

    it('declined, it runs nothing and the front page stands', async () => {
      const w = world({ choose: vi.fn(async () => null) })
      expect(await enterDefault(w.deps)).toBe('declined')
      expect(w.install).not.toHaveBeenCalled()
      expect(w.deps.restart).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(DEFAULT_ENTRY_TRIED_KEY)).toBeNull()
    })

    it('opens what the visitor picked, not what the device would have', async () => {
      const w = world({ phone: () => true, choose: vi.fn(async () => 'desktop') })
      expect(await enterDefault(w.deps)).toBe('entered')
      expect(w.install.mock.calls.map(call => call[0].packageSig)).toEqual([DESKTOP])
      expect(w.said[0]).toBe('Opening desktop…')
      sessionStorage.clear()
      const host = world({ choose: vi.fn(async () => 'mobile') })
      expect(await enterDefault(host.deps)).toBe('host')
      expect(host.install).not.toHaveBeenCalled()
    })

    it('offers only the names this host can open, and ignores an answer it did not offer', async () => {
      const w = world({ offers: [offer(DESKTOP, 'desktop')], choose: vi.fn(async () => 'essentials') })
      expect(await enterDefault(w.deps)).toBe('declined')
      expect(w.deps.choose).toHaveBeenCalledWith(['desktop', 'mobile'])
      expect(w.install).not.toHaveBeenCalled()
    })

    it('draws one button per name, this device\'s first, says how to come back, and Escape declines', async () => {
      document.body.replaceChildren()
      const picked = askFirst(['mobile', 'desktop'])
      const card = document.getElementById('hc-default-entry-choice')!
      expect([...card.querySelectorAll('button')].map(button => button.dataset['name'])).toEqual(['mobile', 'desktop'])
      expect(card.textContent).toContain('type root mobile or root desktop, or add ?root to the address')
      card.querySelector<HTMLButtonElement>('button[data-name="desktop"]')!.click()
      expect(await picked).toBe('desktop')
      expect(document.getElementById('hc-default-entry-choice')).toBeNull()
      const declined = askFirst(['desktop'])
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(await declined).toBeNull()
    })
  })

  describe('in the visitor\'s language', () => {
    // jwize, 2026-12-08: "Yes, translate them" — the question and its lines stand before the runtime loads any
    // catalog, so the entry asks for the visitor's language first (main.ts's locales.ts) and speaks it.
    const GERMAN: Record<string, string> = {
      'default-entry.open-as': 'Diesen Host öffnen als',
      'default-entry.switch-back': 'Zum späteren Wechseln tippe root mobile oder root desktop, oder hänge ?root an die Adresse an.',
      'default-entry.view.desktop': 'Desktop',
      'default-entry.view.mobile': 'Mobil',
      'default-entry.opening': '{name} wird geöffnet…',
      'default-entry.opening-files': '{name} wird geöffnet… {files} Dateien',
    }
    const catalog: Record<string, string> = {}
    const speak = (): void => {
      for (const key of Object.keys(catalog)) delete catalog[key]
      ;(globalThis as { ioc?: unknown }).ioc = {
        get: (key: string) => key === '@hypercomb.social/I18n'
          ? { t: (word: string, params: Record<string, string> = {}) => (catalog[word] ?? word).replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? '') }
          : undefined,
      }
    }
    const silence = (): void => { delete (globalThis as { ioc?: unknown }).ioc }
    const words = vi.fn(async () => { Object.assign(catalog, GERMAN) })

    it('loads the language before it asks, and says its lines in it', async () => {
      speak()
      try {
        const order: string[] = []
        const w = world({
          words: vi.fn(async () => { order.push('words'); Object.assign(catalog, GERMAN) }),
          choose: vi.fn(async () => { order.push('choose'); return 'desktop' }),
        })
        expect(await enterDefault(w.deps)).toBe('entered')
        expect(order.indexOf('words')).toBeGreaterThanOrEqual(0)
        expect(order.indexOf('words')).toBeLessThan(order.indexOf('choose'))
        expect(w.said[0]).toBe('desktop wird geöffnet…')
        expect(w.said.every(line => line === null || line.startsWith('desktop wird geöffnet…'))).toBe(true)
      } finally { silence() }
    })

    it('draws the question and its buttons in it, and a press still answers the name', async () => {
      speak()
      try {
        await words()
        document.body.replaceChildren()
        const picked = askFirst(['desktop', 'mobile'])
        const card = document.getElementById('hc-default-entry-choice')!
        expect(card.querySelector('p')!.textContent).toBe('Diesen Host öffnen als')
        expect(card.textContent).toContain('Zum späteren Wechseln tippe root mobile oder root desktop')
        // jwize, 2026-12-09: the buttons speak it too, in the switch's own words; what they answer is the name `root` takes.
        const buttons = [...card.querySelectorAll('button')]
        expect(buttons.map(button => button.textContent)).toEqual(['Desktop', 'Mobil'])
        buttons[1]!.click()
        expect(await picked).toBe('mobile')
      } finally { silence() }
    })

    it('the switch\'s desktop press loads it before its first line too', async () => {
      speak()
      try {
        const w = world({ words })
        expect(await enterDesktop(w.deps)).toBe('entered')
        expect(w.said[0]).toBe('desktop wird geöffnet…')
      } finally { silence() }
    })

    it('without a language handed in, or with no catalog, it speaks English as before', async () => {
      const w = world()
      expect(await enterDefault(w.deps)).toBe('entered')
      expect(w.said[0]).toBe('Opening desktop…')
      document.body.replaceChildren()
      const picked = askFirst(['desktop'])
      expect(document.getElementById('hc-default-entry-choice')!.querySelector('p')!.textContent).toBe('Open this host as')
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(await picked).toBeNull()
    })
  })

  it('asks nobody and installs nothing when something already runs here', async () => {
    const w = world()
    w.setInstalled(OTHER)
    expect(await enterDefault(w.deps)).toBe('not-now')
    expect(w.deps.offered).not.toHaveBeenCalled()
    expect(w.install).not.toHaveBeenCalled()
  })

  it('stands aside at /hosts, with a question in the address, when the root screen was asked for, and on a managed door', async () => {
    history.replaceState(null, '', '/hosts')
    const atHosts = world()
    expect(await enterDefault(atHosts.deps)).toBe('not-now')
    history.replaceState(null, '', '/?select=1')
    const asked = world()
    expect(await enterDefault(asked.deps)).toBe('not-now')
    history.replaceState(null, '', '/')
    const choosing = world({ rootAsked: true })
    expect(await enterDefault(choosing.deps)).toBe('not-now')
    vi.mocked(manageRecord).mockReturnValue({ lineage: 'site', publisher: 'f'.repeat(64) } as never)
    const managed = world()
    expect(await enterDefault(managed.deps)).toBe('not-now')
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    vi.mocked(manageRecord).mockReturnValue(null)
    const published = world()
    expect(await enterDefault(published.deps)).toBe('not-now')
    for (const w of [atHosts, asked, choosing, managed, published]) {
      expect(w.deps.offered).not.toHaveBeenCalled()
      expect(w.install).not.toHaveBeenCalled()
    }
  })

  it('leaves the front page standing when the package will not install, and does not try it again this session', async () => {
    const w = world({ outcome: refused })
    expect(await enterDefault(w.deps)).toBe('failed')
    expect(w.deps.restart).not.toHaveBeenCalled()
    expect(w.deps.cacheImportMap).not.toHaveBeenCalled()
    // The line it drew is taken down again.
    expect(w.said.at(-1)).toBeNull()
    const again = world({ outcome: refused })
    expect(await enterDefault(again.deps)).toBe('not-now')
    expect(again.install).not.toHaveBeenCalled()
  })

  describe('the switch\'s desktop press', () => {
    it('opens the desktop package without asking', async () => {
      const w = world()
      expect(await enterDesktop(w.deps)).toBe('entered')
      expect(w.deps.choose).not.toHaveBeenCalled()
      expect(w.install.mock.calls[0]![0].packageSig).toBe(DESKTOP)
    })

    it('only starts the page again when a package is already here', async () => {
      const w = world()
      w.setInstalled(OTHER)
      expect(await enterDesktop(w.deps)).toBe('entered')
      expect(w.install).not.toHaveBeenCalled()
      expect(w.deps.restart).toHaveBeenCalledTimes(1)
    })

    it('says so when the host has no desktop to open', async () => {
      const w = world({ offers: [] })
      expect(await enterDesktop(w.deps)).toBe('no-default')
      expect(w.install).not.toHaveBeenCalled()
    })
  })

  it('never throws on a host that cannot be read', async () => {
    const w = world({ offered: vi.fn(async () => { throw new Error('offline') }) })
    expect(await enterDefault(w.deps)).toBe('no-default')
    expect(w.install).not.toHaveBeenCalled()
  })
})

describe('where the entry stands', () => {
  const MAIN = readFileSync(join(here, '..', 'main.ts'), 'utf8')
  const BOOT = readFileSync(join(here, 'index.ts'), 'utf8')
  const SOURCE = readFileSync(join(here, 'default-entry.ts'), 'utf8')
  const code = SOURCE.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')

  it('starts after the root screen and the console, and is never awaited: the front page stands meanwhile', () => {
    const at = MAIN.indexOf('void acquisition.defaultEntry?.()')
    expect(at).toBeGreaterThan(MAIN.indexOf('await acquisition.rootScreen?.()'))
    expect(at).toBeGreaterThan(MAIN.indexOf('acquisition.prompt()'))
    expect(MAIN).not.toMatch(/await acquisition\.defaultEntry/)
    // The acquisition stays out of the entry bundle.
    const main = MAIN.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')
    expect(main).not.toMatch(/bootstrap\/default-entry|enterDefault/)
  })

  it('knows whether the root screen was asked for before the screen spends the question', () => {
    const screen = BOOT.slice(BOOT.indexOf('rootScreen: async'), BOOT.indexOf('defaultEntry: async'))
    expect(screen.indexOf('rootAsked = rootIsAsked()')).toBeLessThan(screen.indexOf('await hostRootScreen(context.cacheImportMap, context.words)'))
    expect(BOOT).toMatch(/await hostDefaultEntry\(rootAsked, await view\(\),/)
    // The question is handed the visitor's language as the screen is: both stand before the runtime.
    expect(BOOT).toMatch(/await hostDefaultEntry\([^\n]*context\.cacheImportMap, context\.words\)/)
    // No switch stands on the page (jwize, 2026-12-20), so the bootstrap presses nothing itself.
    expect(BOOT).not.toMatch(/hostEnterDesktop/)
  })

  it('asks before it installs: no install call stands before the question', () => {
    const body = code.slice(code.indexOf('export const enterDefault'), code.indexOf('export const enterDesktop'))
    const asked = body.indexOf('await deps.choose(names)')
    expect(asked).toBeGreaterThan(0)
    for (const call of ['open(deps', 'deps.keep?.(', 'deps.onHost?.(']) {
      expect(body.indexOf(call)).toBeGreaterThan(asked)
    }
    for (const call of ['deps.install(', 'deps.installBuiltIn!(', 'deps.restart(', 'deps.say(']) expect(body).not.toContain(call)
    // The card only answers: it installs nothing itself.
    const card = code.slice(code.indexOf('export const askFirst'), code.indexOf('const liveDeps'))
    expect(card).not.toMatch(/install|acquire\(|restart|location\./)
    expect(code).toMatch(/choose: askFirst,/)
  })

  it('opens no door of its own: the same install the console\'s Replicate makes, and the built-in floor by the root screen\'s door', () => {
    expect(code).toMatch(/install: \(pkg, onHeld\) => installPackage\(pkg, \[\], \{ onHeld \}\),/)
    // The one override: an entrance the host's own pinned bytes name, exactly as the root screen's built-in door takes it.
    expect([...code.matchAll(/override: true/g)]).toHaveLength(1)
    expect(code).toMatch(/installBuiltIn: \(entry, onHeld\) => acquire\(entry\.sig, .*\{ override: true, onHeld \}\),/)
    expect(code).toMatch(/builtIn: builtInEntrances,/)
    expect(code).not.toMatch(/floor: true|byHand|applySelection\(|localStorage\.setItem\(/)
    expect(code).not.toMatch(/[a-f0-9]{64}/)
    expect(code).not.toMatch(/@angular|@hypercomb\/essentials|@hypercomb\/shared/)
  })

  it('asks one way which device this is', () => {
    const SHOWCASE = readFileSync(join(here, 'showcase.ts'), 'utf8')
    expect(SHOWCASE).toMatch(/import \{ onPhone \} from '\.\/device'/)
    expect(SHOWCASE).not.toMatch(/const onPhone =/)
    expect(SOURCE).toMatch(/import \{ onPhone \} from '\.\/device'/)
  })
})
