// @vitest-environment jsdom
// What the adventure hands out while it is up: the Tower's services (the save
// slot in use and the tunes it plays), the island's tune, and the look view's
// catalog, held by the drone's holder until the adventure closes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoomDef } from '../rooms/labyrinth-rooms.js'
import type { LoadedTileRoom } from '../hive/tile-surface.js'
import { SAVE_SLOTS_KEY } from '../hive/save-slots.js'
import { SOLOMONS_KINGDOM_CATALOG_KEY } from '../identity.js'
import type { GameCatalog } from '../hive/catalog.js'
import { BUILT_IN_TUNES } from '../sound/tunes.js'
import { readTune, readTuneMember, tuneFor } from '../sound/tune-member.js'
import type { TowerServices } from './tower-runtime.js'
import { SolomonLabyrinthOverlay } from './overlay.js'

const seen = vi.hoisted(() => ({
  services: [] as unknown[],
  played: [] as unknown[],
  stopped: 0,
}))
vi.mock('../hive/tile-surface.js', async importOriginal => {
  const real = await importOriginal<typeof import('../hive/tile-surface.js')>()
  return {
    ...real,
    createSolomonTileSurface: () => ({ ensureRoom: async (room: RoomDef): Promise<LoadedTileRoom> => ({ room, level: room.level, roomSegments: [], tiles: [] }) }),
  }
})
vi.mock('../../audio.js', () => ({
  GameAudio: class {
    muted = true
    unlock(): void {}
    tone(): void {}
    noise(): void {}
    duck(): void {}
    toggleMuted(): boolean { return this.muted = !this.muted }
    startAmbience(): void {}
    stopAmbience(): void {}
    level(): void {}
    output(): null { return null }
    dispose(): void {}
  },
}))
vi.mock('../sound/sound-board.js', async importOriginal => {
  const real = await importOriginal<typeof import('../sound/sound-board.js')>()
  return {
    ...real,
    musicPlayer: () => ({
      play: (spec: unknown) => { seen.played.push(spec) },
      stop: () => { seen.stopped++ },
    }),
  }
})
vi.mock('./tower-runtime.js', async importOriginal => {
  const real = await importOriginal<typeof import('./tower-runtime.js')>()
  class Watched extends real.TowerRuntime {
    constructor(...args: ConstructorParameters<typeof real.TowerRuntime>) {
      seen.services.push(args[2])
      super(...args)
    }
  }
  return { ...real, TowerRuntime: Watched }
})

type Services = TowerServices & { readonly music?: (text: string | null) => void }

let time = 0, nextFrame = 0
const pendingFrames = new Map<number, FrameRequestCallback>()
let overlay: SolomonLabyrinthOverlay | null = null
let held: (GameCatalog | null)[] = []

function frame(): void {
  time += 50
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(time)
}
async function settle(): Promise<void> { for (let i = 0; i < 12; i++) await Promise.resolve() }
function mount(): SolomonLabyrinthOverlay {
  const opened: SolomonLabyrinthOverlay = new SolomonLabyrinthOverlay(() => opened.unmount())
  overlay = opened
  opened.mount()
  frame()
  return opened
}
async function climbTo(opened: SolomonLabyrinthOverlay): Promise<Services> {
  opened.goTo('solomons-kingdom-tower')
  await settle()
  frame()
  await settle()
  const services = seen.services.at(-1) as Services | undefined
  expect(services, 'the Tower was built').toBeTruthy()
  return services!
}
/** The score of the built-in tune that answers `cue`. */
function scoreFor(cue: string): string {
  for (const text of BUILT_IN_TUNES) {
    const reading = readTuneMember(text)
    if (reading.ok && reading.member.for === cue) return reading.member.text
  }
  throw new Error(`no built-in tune for ${cue}`)
}

beforeEach(() => {
  localStorage.clear()
  time = nextFrame = 0
  pendingFrames.clear()
  seen.services.length = 0
  seen.played.length = 0
  seen.stopped = 0
  held = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pendingFrames.set(++nextFrame, callback); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id))
  vi.stubGlobal('ioc', {
    get: (key: string) => (key === SOLOMONS_KINGDOM_CATALOG_KEY ? { hold: (catalog: GameCatalog | null) => { held.push(catalog) } } : undefined),
  })
})

afterEach(() => {
  if (overlay?.isMounted()) overlay.unmount()
  overlay = null
  pendingFrames.clear()
  document.body.replaceChildren()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the Tower’s services', () => {
  it('name the save slot in use, so each slot keeps its own climb', async () => {
    localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify({ version: 2, activeSlot: 2, slots: { 1: null, 2: null, 3: null } }))
    const services = await climbTo(mount())
    expect(services.slot?.()).toBe(2)
  })

  it('play the tune whose score the Tower hands in, and stop on none', async () => {
    const services = await climbTo(mount())
    const score = scoreFor('shop')
    seen.played.length = 0
    services.music?.(score)
    expect(seen.played).toEqual([readTune(score)])
    const stopped = seen.stopped
    services.music?.(null)
    expect(seen.stopped).toBe(stopped + 1)
  })
})

describe('the held-items tooltip in the Tower', () => {
  it('is the overlay’s one tooltip: the Tower is handed it and makes none of its own', async () => {
    const opened = mount()
    const services = await climbTo(opened)
    frame()
    await settle()
    expect(services.tooltip, 'the Tower is handed the overlay’s tooltip').toBeTruthy()
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
  })
})

describe('the island’s tune', () => {
  it('plays on the island and stops when the adventure closes', () => {
    const opened = mount()
    expect(seen.played).toContain(tuneFor(BUILT_IN_TUNES, 'island'))
    const stopped = seen.stopped
    opened.unmount()
    expect(seen.stopped).toBeGreaterThan(stopped)
  })
})

describe('the look view’s catalog', () => {
  it('is handed to the drone’s holder while the adventure is up, and let go when it closes', () => {
    const opened = mount()
    expect(held).toHaveLength(1)
    const catalog = held[0]
    expect(typeof catalog?.families).toBe('function')
    opened.unmount()
    expect(held).toEqual([catalog, null])
  })
})
