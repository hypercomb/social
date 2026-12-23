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
import { EffectBus, INSTALL_IOC_KEY, parkWindows, resetWindowSession, type InstallNode } from '@hypercomb/core'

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
