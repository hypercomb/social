// games/solomon/solomon.drone.spec.ts
//
// What the drone registers when it loads, what it tells the launcher and the
// roster about the game, and where `/solomons-kingdom tower` takes the player. The
// game's overlay is a stand-in here: only its go and its mount are watched.

import { describe, expect, it, vi } from 'vitest'
import { TOWER_PLACE } from './places/places.js'
import { SOLOMONS_KINGDOM_CATALOG_KEY } from './identity.js'
import { SOLOMONS_KINGDOM_PARTS_KEY } from './parts/parts-registry.js'
import type { CatalogFamily, GameCatalog } from './hive/catalog.js'

const went: string[] = []
vi.mock('./shell/overlay.js', () => ({
  SolomonLabyrinthOverlay: class {
    #mounted = false
    constructor(_onClose: () => void) { /* the stand-in needs nothing */ }
    mount(): void { this.#mounted = true }
    unmount(): void { this.#mounted = false }
    isMounted(): boolean { return this.#mounted }
    goTo(place: string): void { went.push(place) }
    showDesigner(): void { /* not watched */ }
  },
  openShellLook: (): void => { went.push('look') },
}))

const held = new Map<string, unknown>()
const waiting = new Map<string, ((value: unknown) => void)[]>()
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => {
    if (held.has(key)) return
    held.set(key, value)
    for (const ready of waiting.get(key) ?? []) ready(value)
    waiting.delete(key)
  },
  get: (key: string) => held.get(key),
  list: () => [...held.keys()],
  whenReady: (key: string, ready: (value: unknown) => void) => {
    if (held.has(key)) ready(held.get(key))
    else waiting.set(key, [...(waiting.get(key) ?? []), ready])
  },
  onRegister: () => () => { /* not watched */ },
}

await import('./solomon.drone.js')
type Drone = InstanceType<typeof import('./solomon.drone.js').SolomonDrone>
const drone = held.get('@diamondcoreprocessor.com/SolomonDrone') as Drone

/** A catalog of one family that can say it changed. */
const fakeCatalog = (name: string, switchable: boolean): GameCatalog & { switched: string[] } => {
  const catalog = new EventTarget() as GameCatalog & { switched: string[] }
  const families: readonly CatalogFamily[] = [{ id: 'foes', name, rows: [] }]
  catalog.switched = []
  catalog.families = () => families
  if (switchable) catalog.toggle = (id: string, on: boolean) => { catalog.switched.push(`${id}:${on}`) }
  return catalog
}

describe('what the drone registers', () => {
  it('both queens, the parts registry and the catalog holder', () => {
    expect((held.get('@diamondcoreprocessor.com/SolomonQueenBee') as { command: string }).command).toBe('solomon')
    expect((held.get('@diamondcoreprocessor.com/SolomonsKingdomQueenBee') as { command: string }).command).toBe('solomons-kingdom')
    expect(held.has(SOLOMONS_KINGDOM_PARTS_KEY)).toBe(true)
    expect(held.has(SOLOMONS_KINGDOM_CATALOG_KEY)).toBe(true)
  })

  it("the look view's shell surface, once the shell's registry is there", () => {
    const added: unknown[] = []
    ;(window as unknown as { ioc: { register(key: string, value: unknown): void } }).ioc
      .register('@hypercomb.social/ShellSurfaceRegistry', { add: (surface: unknown) => { added.push(surface) } })
    expect(added).toEqual([{ name: 'hc-game-look', owner: '@diamondcoreprocessor.com/SolomonDrone', element: 'hc-game-look', order: 520 }])
  })
})

describe('what the drone says about the game', () => {
  it('keeps one launcher entry under the solomon game id and uses the Kingdom title', () => {
    expect(drone.gameId).toBe('solomon')
    expect(drone.gameLabel).toBe("Solomon's Kingdom")
    expect(drone.gameWords).toEqual(['solomons-kingdom'])
    expect(drone.description.startsWith("Solomon's Kingdom — ")).toBe(true)
  })
})

describe('/solomons-kingdom tower', () => {
  it('opens the game and goes straight to the Tower place', async () => {
    went.length = 0
    drone.openTower()
    await vi.waitFor(() => expect(went).toEqual([TOWER_PLACE.id]))
    expect(drone.isActive()).toBe(true)
    drone.openTower()
    expect(went).toEqual([TOWER_PLACE.id, TOWER_PLACE.id])
    drone.close()
    expect(drone.isActive()).toBe(false)
  })
})

describe('/solomons-kingdom look', () => {
  it("opens the shell's look view through the game's lazy shell, without opening the game", async () => {
    went.length = 0
    await drone.openLook()
    expect(went).toEqual(['look'])
    expect(drone.isActive()).toBe(false)
  })
})

describe('the catalog holder', () => {
  const holder = held.get(SOLOMONS_KINGDOM_CATALOG_KEY) as GameCatalog & { hold(catalog: GameCatalog | null): void }

  it('lists nothing and offers no switch until the game hands in its catalog', () => {
    expect(holder.families()).toEqual([])
    expect(holder.toggle).toBeUndefined()
  })

  it("reads the held catalog, relays its 'change', and stops relaying a catalog it let go", () => {
    let changes = 0
    holder.addEventListener('change', () => { changes++ })
    const first = fakeCatalog('first', true)
    holder.hold(first)
    expect(changes).toBe(1)
    expect(holder.families().map(family => family.name)).toEqual(['first'])
    holder.toggle?.('imp', false)
    expect(first.switched).toEqual(['imp:false'])
    first.dispatchEvent(new CustomEvent('change'))
    expect(changes).toBe(2)

    const second = fakeCatalog('second', false)
    holder.hold(second)
    expect(changes).toBe(3)
    expect(holder.families().map(family => family.name)).toEqual(['second'])
    expect(holder.toggle).toBeUndefined()
    first.dispatchEvent(new CustomEvent('change'))
    expect(changes).toBe(3)
    holder.hold(second)
    expect(changes).toBe(3)

    holder.hold(null)
    expect(changes).toBe(4)
    expect(holder.families()).toEqual([])
  })
})
