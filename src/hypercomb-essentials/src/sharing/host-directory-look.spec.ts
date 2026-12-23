// sharing/host-directory-look.spec.ts — the hosts desk and the programs that
// draw their own view of a package (DESIGN3 §5.2; BUILD3 §1.48, §1.52).
//
// Driven through the element itself, on a small install tree:
// - "Open its view" is in a row's menu only when a bee in IoC answers for that
//   path or a root above it, and it calls that bee's `openLook(path)`;
// - `packages:open { at }` opens the desk on the list that holds `at`'s row;
// - the desk follows a switch made through the one package switch elsewhere;
// - the desk's own bulb goes through that same switch.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { EffectBus, INSTALL_IOC_KEY, MODULE_DRAFTS_IOC_KEY, parkWindows, resetWindowSession, type InstallNode } from '@hypercomb/core'

vi.mock('./package-attestation.js', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  // No host is asked who the publisher names: the desk shows what runs here.
  attestPackage: async () => null,
  readWitnessed: () => ({}),
}))

// A layer signature for a path: SHA-256 over its UTF-8 text, as
// SignatureService.sign gives for text.
const sigOf = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')

const node = (path: string, children: string[] = [], bees: string[] = []): InstallNode =>
  ({ path, name: path.slice(path.lastIndexOf('/') + 1), layerSig: sigOf(`layer:${path}`), bees, children, description: '', base: sigOf(`layer:${path}`) })

const MEADOW = 'games/bubble/packs/bubble-meadow'
const NODES: InstallNode[] = [
  node('games', ['games/bubble', 'games/bubblebee-notes']),
  node('games/bubble', ['games/bubble/packs'], [sigOf('bee:bubble')]),
  node('games/bubble/packs', [MEADOW, 'games/bubble/packs/bubble-mazes']),
  node(MEADOW, [], [sigOf('bee:meadow')]),
  node('games/bubble/packs/bubble-mazes', [], [sigOf('bee:mazes')]),
  node('games/bubblebee-notes', [], [sigOf('bee:notes')]),
]

const registered = new Map<string, unknown>()
let off = new Set<string>()
const install = {
  installedSig: () => sigOf('trunk'),
  selection: async () => ({ trunk: sigOf('trunk'), picks: {}, applied: [], eclipsed: [], nodes: NODES }),
  pick: async () => ({ ok: false }),
  nodesOf: async () => NODES,
  unitsOf: async () => [],
  headOf: async () => null,
  movedUnits: async () => [],
  movedPaths: async () => [],
  revisionsOf: async () => [],
  revisionNodes: async () => [],
  unpick: async () => ({ ok: false }),
  acquire: async () => ({ ok: false }),
  applyUnits: async () => true,
  offUnits: () => new Set(off),
  setOffUnits: (names: Iterable<string>) => { off = new Set(names) },
}

/** Where the desk reads your Home Domain (host-directory.view.ts). */
const OWN_HOST_KEY = 'hc:nostrmesh:self-domain'
const TAG = 'hc-host-directory'
const UNREADY = Symbol('unready')
let desk: HTMLElement | null = null

beforeAll(async () => {
  ;(window as unknown as { ioc: unknown }).ioc = {
    // A key whose value cannot be had yet throws, as a lazy registration may.
    get: (key: string) => { const value = registered.get(key); if (value === UNREADY) throw new Error('not ready'); return value },
    has: (key: string) => registered.has(key),
    list: () => [...registered.keys()],
    register: (key: string, value: unknown) => { if (!registered.has(key)) registered.set(key, value) },
    unregister: (key: string) => { registered.delete(key) },
    whenReady: () => undefined,
  }
  // jsdom has no CSS.escape; the desk finds a row's menu anchor with it.
  const css = globalThis as unknown as { CSS?: { escape?: (text: string) => string } }
  if (!css.CSS?.escape) css.CSS = { ...css.CSS, escape: (text: string) => text.replace(/["\\]/g, '\\$&') }
  const { HostDirectoryElement } = await import('./host-directory.view')
  if (!customElements.get(TAG)) customElements.define(TAG, HostDirectoryElement)
})

beforeEach(async () => {
  EffectBus.clear()
  registered.clear()
  off = new Set()
  registered.set(INSTALL_IOC_KEY, install)
  registered.set('@hypercomb.social/ScriptPreloader', { recompose: async () => true })
  const { PackageSwitch, PACKAGE_SWITCH_IOC_KEY } = await import('./package-switch')
  registered.set(PACKAGE_SWITCH_IOC_KEY, new PackageSwitch())
  desk = document.createElement(TAG)
  document.body.append(desk)
})

afterEach(() => {
  EffectBus.emit('hosts:render', { open: false, zones: [], loaded: true })
  desk?.remove()
  desk = null
  resetWindowSession()
  document.body.replaceChildren()
})

const rowOf = (path: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`li[data-key="${path}"]`)

/** The desk, open on the list that holds `at`'s row, as a program's door opens it. */
const openAt = async (at: string): Promise<HTMLElement> => {
  // A program's door rides the transient channel (doctrine: a command is never replayed).
  EffectBus.emitTransient('packages:open', { at })
  EffectBus.emit('hosts:render', { open: true, zones: [], loaded: true })
  await vi.waitFor(() => expect(rowOf(at)).not.toBeNull())
  return rowOf(at)!
}

const menuOf = async (path: string): Promise<HTMLElement[]> => {
  const manage = rowOf(path)!.querySelector<HTMLButtonElement>('.hd-manage')!
  manage.click()
  await vi.waitFor(() => expect(document.querySelector('.hd-menu')).not.toBeNull())
  return [...document.querySelectorAll<HTMLElement>('.hd-menu [role="menuitem"]')]
}

const lookItem = (items: readonly HTMLElement[]): HTMLElement | undefined =>
  items.find(item => item.textContent?.includes('Open its view'))

describe('"Open its view" in a row\'s menu', () => {
  it('is there when a bee answers for a root above the path, and opens that path', async () => {
    const openLook = vi.fn()
    registered.set('@diamondcoreprocessor.com/BubbleLookDrone', { lookPaths: ['games/bubble'], openLook })
    await openAt(MEADOW)
    const item = lookItem(await menuOf(MEADOW))
    expect(item).toBeDefined()
    // It sits right after "Look at the code".
    const items = [...document.querySelectorAll<HTMLElement>('.hd-menu [role="menuitem"]')]
    expect(items[items.indexOf(item!) - 1]?.textContent).toContain('Look at the code')
    item!.click()
    expect(openLook).toHaveBeenCalledTimes(1)
    expect(openLook).toHaveBeenCalledWith(MEADOW)
  })

  it('is there on the root itself', async () => {
    const openLook = vi.fn()
    registered.set('@diamondcoreprocessor.com/BubbleLookDrone', { lookPaths: ['games/bubble'], openLook })
    await openAt('games/bubble')
    lookItem(await menuOf('games/bubble'))!.click()
    expect(openLook).toHaveBeenCalledWith('games/bubble')
  })

  it('is not there when no bee answers', async () => {
    await openAt(MEADOW)
    expect(lookItem(await menuOf(MEADOW))).toBeUndefined()
  })

  it('is not there for a path beside the root that only starts with its name, nor for a bee without both halves', async () => {
    registered.set('@diamondcoreprocessor.com/BubbleLookDrone', { lookPaths: ['games/bubble'], openLook: vi.fn() })
    registered.set('@x.com/HalfLook', { lookPaths: ['games'] })
    registered.set('@x.com/OtherHalf', { openLook: vi.fn() })
    registered.set('@x.com/Throws', UNREADY)
    await openAt('games/bubblebee-notes')
    expect(lookItem(await menuOf('games/bubblebee-notes'))).toBeUndefined()
  })
})

describe('a door that names a package', () => {
  it('opens the desk on the list that holds the package\'s row', async () => {
    const row = await openAt(MEADOW)
    expect(row.querySelector('.hd-bulb')).not.toBeNull()
    // Its siblings are listed with it; what is above it is not.
    expect(rowOf('games/bubble/packs/bubble-mazes')).not.toBeNull()
    expect(rowOf('games')).toBeNull()
  })

  it('without one, opens on this hive\'s top list, as before', async () => {
    EffectBus.emit('packages:open', {})
    EffectBus.emit('hosts:render', { open: true, zones: [], loaded: true })
    await vi.waitFor(() => expect(rowOf('games')).not.toBeNull())
    expect(rowOf(MEADOW)).toBeNull()
  })

  it('moves a desk already open to the package', async () => {
    await openAt('games/bubble')
    expect(rowOf(MEADOW)).toBeNull()
    EffectBus.emitTransient('packages:open', { at: `/${MEADOW}/` })
    await vi.waitFor(() => expect(rowOf(MEADOW)).not.toBeNull())
  })

  it('brings back a desk put away under another window, on the package', async () => {
    await openAt('games/bubble')
    expect(parkWindows()).toBeGreaterThan(0)
    expect(rowOf('games/bubble')).toBeNull()
    EffectBus.emitTransient('packages:open', { at: MEADOW })
    await vi.waitFor(() => expect(rowOf(MEADOW)).not.toBeNull())
  })
})

describe('a door sent before the desk was here', () => {
  it('opens on the package when the hosts bee hands it over', async () => {
    const { hostDirectoryFacade } = await import('./host-directory.view')
    hostDirectoryFacade.door({ at: MEADOW })
    EffectBus.emit('hosts:render', { open: true, zones: [], loaded: true })
    await vi.waitFor(() => expect(rowOf(MEADOW)).not.toBeNull())
  })
})

describe('one switch', () => {
  it('the desk follows a switch made through the package switch elsewhere', async () => {
    await openAt(MEADOW)
    // The desk has finished its own reading: nothing of its own repaints it after this.
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(rowOf(MEADOW)!.classList.contains('off')).toBe(false)
    const door = registered.get('@diamondcoreprocessor.com/PackageSwitch') as { toggle(path: string): Promise<{ ok: boolean }> }
    expect((await door.toggle(MEADOW)).ok).toBe(true)
    await vi.waitFor(() => expect(rowOf(MEADOW)?.classList.contains('off')).toBe(true))
    expect(rowOf(MEADOW)!.querySelector('.hd-bulb')!.getAttribute('aria-pressed')).toBe('false')
  })

  it('the desk\'s bulb switches through the same switch', async () => {
    const door = registered.get('@diamondcoreprocessor.com/PackageSwitch') as { toggle(path: string): Promise<unknown> }
    const toggle = vi.spyOn(door, 'toggle')
    const row = await openAt(MEADOW)
    row.querySelector<HTMLButtonElement>('.hd-bulb')!.click()
    await vi.waitFor(() => expect(toggle).toHaveBeenCalledWith(MEADOW))
    await vi.waitFor(() => expect(rowOf(MEADOW)?.classList.contains('off')).toBe(true))
    expect([...off]).toEqual([MEADOW])
  })

  it('a bulb under a branch that is off says to turn the branch on first', async () => {
    off = new Set(['games/bubble/packs'])
    const row = await openAt(MEADOW)
    const bulb = row.querySelector<HTMLButtonElement>('.hd-bulb')!
    expect(bulb.disabled).toBe(true)
    expect(bulb.title).toContain('Turn on games/bubble/packs first')
  })
})

// jwize, 2026-12-09: "There's some light bulbs that don't do anything. There's
// some grayed out menu items that don't do anything. … It should be dead. Simple."
describe('nothing on the desk is a control that cannot act', () => {
  const notes = (): string => [...document.querySelectorAll('.hd-note')].map(note => note.textContent).join('\n')

  it('a shaded menu item says why in the menu itself, not only in a title', async () => {
    off = new Set(['games/bubble/packs'])
    await openAt(MEADOW)
    const [bulb] = await menuOf(MEADOW)
    expect((bulb as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('.hd-menu .hd-menu-why')?.textContent).toBe('Turn on games/bubble/packs first')
  })

  it('a menu whose items press gives no reason', async () => {
    await openAt(MEADOW)
    const items = await menuOf(MEADOW)
    expect(items.some(item => (item as HTMLButtonElement).disabled)).toBe(false)
    expect(document.querySelector('.hd-menu-why')).toBeNull()
  })

  it('with no tool that runs packages, the list says so once', async () => {
    registered.delete(INSTALL_IOC_KEY)
    EffectBus.emitTransient('packages:open', {})
    EffectBus.emit('hosts:render', { open: true, zones: [], loaded: true })
    await vi.waitFor(() => expect(notes()).toContain('it has not loaded the tool that runs packages'))
  })

  it('a shell that runs its working tree says that instead', async () => {
    registered.delete(INSTALL_IOC_KEY)
    registered.set('@hypercomb.social/DevSourceCatalog', {})
    EffectBus.emitTransient('packages:open', {})
    EffectBus.emit('hosts:render', { open: true, zones: [], loaded: true })
    await vi.waitFor(() => expect(notes()).toContain('loads its packages from source'))
    expect(notes()).not.toContain('it has not loaded the tool')
  })

  it('a saved package is served by name, says where it runs, and offers no take of what already runs', async () => {
    const root = sigOf('mini')
    const shell = globalThis as { hypercomb?: unknown }
    const before = shell.hypercomb
    shell.hypercomb = { root: vi.fn() }
    localStorage.setItem(OWN_HOST_KEY, 'jwize.com')
    registered.set(MODULE_DRAFTS_IOC_KEY, { commit: async () => ({ ok: true, rootSig: root, index: 1, atoms: [], files: [root], drafts: [], off: [], changes: [] }) })
    try {
      await openAt('games')
      document.querySelector<HTMLButtonElement>('.hd-package-open')!.click()
      const field = await vi.waitFor(() => { const found = document.querySelector<HTMLInputElement>('#hd-package-name'); expect(found).not.toBeNull(); return found! })
      field.value = 'mini'
      field.dispatchEvent(new Event('input'))
      field.form!.dispatchEvent(new Event('submit', { cancelable: true }))
      await vi.waitFor(() => expect(document.querySelector('.hd-package-root')?.textContent).toBe(root))
      const acts = [...document.querySelectorAll('.hd-package-acts button')].map(act => act.textContent)
      // Save already made it what runs here, and the root screen refuses a root that runs (planOverride 'running').
      expect(acts).toEqual(['Serve from jwize.com as mini', 'Done'])
      expect(document.querySelector('.hd-package')!.textContent).toContain('It runs at mini.jwize.com once a creation named mini is published there.')
    } finally {
      shell.hypercomb = before
      localStorage.removeItem(OWN_HOST_KEY)
    }
  })
})
