// sharing/package-switch.spec.ts — THE ONE PACKAGE SWITCH (BUILD3 §1.48).
//
// Every door that turns a package path on or off goes through one service: the
// hosts desk's bulb and menu, and a program's own view of its packages (the
// game's look, through IoC). Pinned here: each refusal and its sentence, a
// failed apply that puts the off set back, the lock that lets one switch run at
// a time, and what it says when it is done (`packages:changed`, the activity
// line) — never a reload; a hive that cannot take it while it runs answers
// `live: false` with the preloader's word.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EffectBus, INSTALL_IOC_KEY, type InstallNode } from '@hypercomb/core'
import { PACKAGE_SWITCH_IOC_KEY, PackageSwitch, switchRefusal, type SwitchFacts } from './package-switch'

// A layer signature for a path: SHA-256 over its UTF-8 text, as
// SignatureService.sign gives for text.
const sigOf = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')

const node = (path: string, bees: string[] = [], children: string[] = []): InstallNode =>
  ({ path, name: path.slice(path.lastIndexOf('/') + 1), layerSig: sigOf(`layer:${path}`), bees, children, description: `${path} described`, base: sigOf(`layer:${path}`) })

const HOSTS_BEE = sigOf('bee:hosts')
const MEADOW_BEE = sigOf('bee:meadow')
const NODES: InstallNode[] = [
  node('games', [], ['games/bubble']),
  node('games/bubble', [sigOf('bee:bubble')], ['games/bubble/packs']),
  node('games/bubble/packs', [], ['games/bubble/packs/bubble-meadow']),
  node('games/bubble/packs/bubble-meadow', [MEADOW_BEE]),
  node('sharing', [HOSTS_BEE]),
]
/** The layer text a node's docs are read from: only the sharing layer answers a way-back word. */
const LAYERS = new Map<string, string>([
  [sigOf('layer:sharing'), JSON.stringify({ docs: { bees: { [HOSTS_BEE]: { className: 'HostsDrone', kind: 'drone', command: 'hosts' } } } })],
  [sigOf('layer:games/bubble/packs/bubble-meadow'), JSON.stringify({ docs: { bees: { [MEADOW_BEE]: { className: 'BubbleMeadowPackDrone', kind: 'drone' } } } })],
])

interface Harness {
  off: Set<string>
  trunk: string | null
  applies: boolean | 'throws'
  recompose: boolean
  refusal: string
  registered: Map<string, unknown>
  applyCalls: number
  recomposeCalls: number
}

const h: Harness = {
  off: new Set(), trunk: sigOf('trunk'), applies: true, recompose: true, refusal: '',
  registered: new Map(), applyCalls: 0, recomposeCalls: 0,
}

const install = {
  installedSig: () => h.trunk,
  selection: async () => ({ trunk: h.trunk, picks: {}, applied: [], eclipsed: [], nodes: h.trunk ? NODES : [] }),
  pick: async () => ({ ok: false }),
  nodesOf: async () => NODES,
  offUnits: () => new Set(h.off),
  setOffUnits: (names: Iterable<string>) => { h.off = new Set(names) },
  applyUnits: async (): Promise<boolean> => {
    h.applyCalls++
    if (h.applies === 'throws') throw new Error('broken record')
    return h.applies === true
  },
}

beforeEach(() => {
  EffectBus.clear()
  h.off = new Set()
  h.trunk = sigOf('trunk')
  h.applies = true
  h.recompose = true
  h.refusal = ''
  h.applyCalls = 0
  h.recomposeCalls = 0
  h.registered = new Map<string, unknown>([
    [INSTALL_IOC_KEY, install],
    ['@hypercomb.social/ScriptPreloader', {
      get refusal() { return h.refusal },
      recompose: async () => { h.recomposeCalls++; return h.recompose },
    }],
    ['@hypercomb.social/Store', {
      // A blob as the store hands one back: its text, read once.
      getResourceLocal: async (sig: string) => LAYERS.has(sig) ? { text: async () => LAYERS.get(sig)! } : null,
    }],
  ])
  ;(window as unknown as { ioc: unknown }).ioc = {
    get: (key: string) => h.registered.get(key),
    list: () => [...h.registered.keys()],
    register: (key: string, value: unknown) => { if (!h.registered.has(key)) h.registered.set(key, value) },
  }
})

afterEach(() => { vi.restoreAllMocks() })

const said = (effect: string): unknown[] => {
  const heard: unknown[] = []
  EffectBus.on(effect, payload => { heard.push(payload) })
  heard.length = 0
  return heard
}

describe('the switch rule', () => {
  const facts = (over: Partial<SwitchFacts> = {}): SwitchFacts => ({
    path: 'games/bubble/packs/bubble-meadow', fromSource: false, off: new Set(), wayBack: { words: [], unread: [] },
    busy: false, trunk: sigOf('trunk'), held: true, notHeld: 'only a host', ...over,
  })

  it('lets a held path with nothing against it switch', () => {
    expect(switchRefusal(facts())).toBeNull()
  })

  it('refuses in its order: from source, a parent off, the way back, busy, no trunk, only a host', () => {
    const all = facts({ fromSource: true, off: new Set(['games/bubble']), wayBack: { words: ['hosts'], unread: ['x'] }, busy: true, trunk: null, held: false })
    expect(switchRefusal(all)).toMatch(/loads its packages from source/)
    expect(switchRefusal({ ...all, fromSource: false })).toBe('Turn on games/bubble first')
    expect(switchRefusal({ ...all, fromSource: false, off: new Set() })).toBe('games/bubble/packs/bubble-meadow carries the way back (hosts), so it stays on')
    expect(switchRefusal({ ...all, fromSource: false, off: new Set(), wayBack: { words: [], unread: ['x'] } })).toBe('Reading what games/bubble/packs/bubble-meadow carries…')
    const quiet = { ...all, fromSource: false, off: new Set<string>(), wayBack: { words: [], unread: [] } }
    expect(switchRefusal(quiet)).toBe('Another package is switching; try again in a moment')
    expect(switchRefusal({ ...quiet, busy: false })).toBe('Nothing is installed here, so there is nothing to switch')
    expect(switchRefusal({ ...quiet, busy: false, trunk: sigOf('trunk') })).toBe('only a host')
    // A caller that takes a package from a host itself passes no sentence for it.
    expect(switchRefusal({ ...quiet, busy: false, trunk: sigOf('trunk'), notHeld: '' })).toBeNull()
  })

  it('names the nearest branch above that is off, never the path itself', () => {
    expect(switchRefusal(facts({ off: new Set(['games/bubble/packs/bubble-meadow']) }))).toBeNull()
    expect(switchRefusal(facts({ off: new Set(['games', 'games/bubble/packs']) }))).toBe('Turn on games/bubble/packs first')
  })
})

describe('PackageSwitch.switchable', () => {
  it('answers null for a held package with nothing against it', async () => {
    expect(await new PackageSwitch().switchable('games/bubble/packs/bubble-meadow')).toBeNull()
  })

  it('refuses on a shell that runs its working tree', async () => {
    h.registered.set('@hypercomb.social/DevSourceCatalog', {})
    expect(await new PackageSwitch().switchable('games/bubble/packs/bubble-meadow')).toMatch(/loads its packages from source/)
  })

  it('refuses under a branch that is off', async () => {
    h.off = new Set(['games/bubble'])
    expect(await new PackageSwitch().switchable('games/bubble/packs/bubble-meadow')).toBe('Turn on games/bubble first')
  })

  it('reads the way back from the layer docs, and keeps the desk\'s own word on', async () => {
    expect(await new PackageSwitch().switchable('sharing')).toBe('sharing carries the way back (hosts), so it stays on')
    // Off already: turning it back on is always allowed.
    h.off = new Set(['sharing'])
    expect(await new PackageSwitch().switchable('sharing')).toBeNull()
  })

  it('reads a layer nobody holds as no docs, never as "still reading"', async () => {
    h.registered.set('@hypercomb.social/Store', { getResourceLocal: async () => null, getResource: async () => null })
    expect(await new PackageSwitch().switchable('sharing')).toBeNull()
  })

  it('refuses with nothing installed, or with no install port at all', async () => {
    h.trunk = null
    expect(await new PackageSwitch().switchable('games/bubble')).toBe('Nothing is installed here, so there is nothing to switch')
    h.registered.delete(INSTALL_IOC_KEY)
    expect(await new PackageSwitch().switchable('games/bubble')).toBe('Nothing is installed here, so there is nothing to switch')
  })

  it('leaves a package only a host carries to the desk', async () => {
    expect(await new PackageSwitch().switchable('games/solomon')).toBe('Only a host carries games/solomon: take it on the hosts desk')
  })
})

describe('PackageSwitch.toggle', () => {
  it('flips the path in the off set, applies, recomposes, and says so', async () => {
    const changed = said('packages:changed')
    const logged = said('activity:log')
    const outcome = await new PackageSwitch().toggle('games/bubble/packs/bubble-meadow')
    expect(outcome).toEqual({ ok: true, live: true, reason: null })
    expect([...h.off]).toEqual(['games/bubble/packs/bubble-meadow'])
    expect(h.applyCalls).toBe(1)
    expect(h.recomposeCalls).toBe(1)
    expect(changed).toEqual([{ off: ['games/bubble/packs/bubble-meadow'] }])
    expect(logged).toEqual([{ message: 'games/bubble/packs/bubble-meadow is off' }])

    // And back on: the path leaves the off set.
    const back = await new PackageSwitch().toggle('games/bubble/packs/bubble-meadow')
    expect(back).toEqual({ ok: true, live: true, reason: null })
    expect([...h.off]).toEqual([])
    expect(changed.at(-1)).toEqual({ off: [] })
    expect(logged.at(-1)).toEqual({ message: 'games/bubble/packs/bubble-meadow is on' })
  })

  it('puts the off set back when apply fails, and changes nothing else', async () => {
    h.off = new Set(['sharing'])
    const changed = said('packages:changed')
    h.applies = false
    const outcome = await new PackageSwitch().toggle('games/bubble/packs/bubble-meadow')
    expect(outcome).toEqual({ ok: false, live: false, reason: 'what runs here could not be read back, so nothing changed' })
    expect([...h.off]).toEqual(['sharing'])
    expect(h.recomposeCalls).toBe(0)
    expect(changed).toEqual([])

    h.applies = 'throws'
    expect((await new PackageSwitch().toggle('games/bubble/packs/bubble-meadow')).ok).toBe(false)
    expect([...h.off]).toEqual(['sharing'])
  })

  it('answers live: false with the preloader\'s word when the hive cannot take it while it runs — and never reloads', async () => {
    h.recompose = false
    h.refusal = 'holds'
    const changed = said('packages:changed')
    const logged = said('activity:log')
    const door = new PackageSwitch()
    const outcome = await door.toggle('games/bubble/packs/bubble-meadow')
    expect(outcome).toEqual({ ok: true, live: false, reason: null })
    expect(door.refusal).toBe('holds')
    // The record is rewritten, so the switch is said; the restart is the caller's.
    expect(changed).toEqual([{ off: ['games/bubble/packs/bubble-meadow'] }])
    expect(logged).toEqual([{ message: 'games/bubble/packs/bubble-meadow goes off after a restart' }])
    const SOURCE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'package-switch.ts'), 'utf8')
    expect(SOURCE).not.toMatch(/location\.reload|\.reload\(/)
  })

  it('refuses what the rule refuses, touching nothing', async () => {
    h.off = new Set(['games/bubble'])
    const outcome = await new PackageSwitch().toggle('games/bubble/packs/bubble-meadow')
    expect(outcome).toEqual({ ok: false, live: false, reason: 'Turn on games/bubble first' })
    expect([...h.off]).toEqual(['games/bubble'])
    expect(h.applyCalls).toBe(0)
    expect((await new PackageSwitch().toggle('sharing')).reason).toBe('sharing carries the way back (hosts), so it stays on')
    expect(h.applyCalls).toBe(0)
  })

  it('runs one switch at a time: a second ask while one is under way is refused, and the lock lets go after', async () => {
    const settled = install.applyUnits
    let release!: (value: boolean) => void
    install.applyUnits = async () => { h.applyCalls++; return new Promise<boolean>(resolve => { release = resolve }) }
    try {
      const door = new PackageSwitch()
      const first = door.toggle('games/bubble/packs/bubble-meadow')
      await vi.waitFor(() => expect(h.applyCalls).toBe(1))
      expect(door.busy).toBe(true)
      expect(await door.switchable('games/bubble')).toBe('Another package is switching; try again in a moment')
      const second = await door.toggle('games/bubble')
      expect(second).toEqual({ ok: false, live: false, reason: 'Another package is switching; try again in a moment' })
      expect(h.applyCalls).toBe(1)
      release(true)
      expect(await first).toEqual({ ok: true, live: true, reason: null })
      expect(door.busy).toBe(false)
      expect([...h.off]).toEqual(['games/bubble/packs/bubble-meadow'])
      install.applyUnits = settled
      expect((await door.toggle('games/bubble')).ok).toBe(true)
    } finally {
      install.applyUnits = settled
    }
  })

  it('lets go of the lock when a switch is refused or fails', async () => {
    const door = new PackageSwitch()
    h.applies = false
    await door.toggle('games/bubble/packs/bubble-meadow')
    expect(door.busy).toBe(false)
    h.applies = true
    expect((await door.toggle('games/bubble/packs/bubble-meadow')).ok).toBe(true)
  })

  it('is spelled at one key the look can name without importing it', () => {
    expect(PACKAGE_SWITCH_IOC_KEY).toBe('@diamondcoreprocessor.com/PackageSwitch')
  })
})
