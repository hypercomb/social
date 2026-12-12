// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { DOOR_SHAPES, LabyrinthRoomView, doorHue, doorShape } from './labyrinth-view.js'
import { LabyrinthJourney } from '../places/labyrinth-journey.js'
import { LABYRINTHS, ROOMS } from '../rooms/labyrinth-rooms.js'
import type { LoadedTileRoom, NativeGameTile } from '../hive/tile-surface.js'
import { bakeRoomRelic } from '../art/labyrinth-tiles.js'

// The relic bakes are watched, and still made by the art lane's own baker.
vi.mock('../art/labyrinth-tiles.js', async importOriginal => {
  const original = await importOriginal<typeof import('../art/labyrinth-tiles.js')>()
  return { ...original, bakeRoomRelic: vi.fn(original.bakeRoomRelic) }
})

describe('doors', () => {
  it('gives every room a hue and a shape of its own, the same from either side', () => {
    for (const room of ROOMS) {
      const hue = doorHue(room.id)
      expect(hue).toBeGreaterThanOrEqual(0)
      expect(hue).toBeLessThan(360)
      expect(doorHue(room.id)).toBe(hue)
      expect(DOOR_SHAPES).toContain(doorShape(room.id))
    }
    // Within one labyrinth, no two rooms look alike: siblings differ in hue by
    // a clear step, or in shape.
    for (const labyrinth of ['sunseed', 'tideglass', 'starbloom']) {
      const rooms = ROOMS.filter(room => room.labyrinthId === labyrinth)
      for (const a of rooms) for (const b of rooms) {
        if (a === b) continue
        const gap = Math.abs(doorHue(a.id) - doorHue(b.id))
        expect(Math.min(gap, 360 - gap) >= 20 || doorShape(a.id) !== doorShape(b.id), `${a.id} vs ${b.id}`).toBe(true)
      }
    }
    // A room the authored set does not know still gets a stable hue.
    expect(doorHue('someone-elses-shrine')).toBe(doorHue('someone-elses-shrine'))
  })
})

describe('relics', () => {
  it('bakes each wedge in its own point’s colour, and turns it into its place', () => {
    vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const bake = vi.mocked(bakeRoomRelic)
    bake.mockClear()
    try {
      const journey = new LabyrinthJourney(ROOMS, LABYRINTHS.map(labyrinth => ({ ...labyrinth, requires: undefined })))
      expect(journey.enterLabyrinth(LABYRINTHS[0]!.id)).toBe(true)
      const engine = journey.engine!
      const room = { ...journey.room!, relics: [{ id: 'spec-wedge', col: 0, row: 0, kind: 'triangle' as const, point: 3 }] }
      const cols = engine.level.cols
      const tiles: NativeGameTile[] = Array.from(engine.grid, (code, index) => ({
        col: index % cols, row: Math.floor(index / cols), name: `t${index}`, segments: [`t${index}`], code, layer: {},
      }))
      const host = document.createElement('div')
      document.body.append(host)
      const view = new LabyrinthRoomView(host, journey, () => {})
      view.show({ room, level: engine.level, roomSegments: [room.id], tiles })
      view.render(0)
      const wedge = bake.mock.calls.find(call => call[0] === 'triangle')
      expect(wedge?.[2]).toBe(3)
      expect(host.querySelector<HTMLElement>('.sol-relic.triangle')!.style.transform).toBe('rotate(180deg)')
      view.dispose()
      host.remove()
    } finally {
      getContext.mockRestore()
      vi.unstubAllGlobals()
    }
  })
})

describe('the room’s foot', () => {
  it('holds the stats, then what Wren holds as a .sol-held list, then the candle', () => {
    vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    try {
      const host = document.createElement('div')
      document.body.append(host)
      const view = new LabyrinthRoomView(host, new LabyrinthJourney(), () => {})
      const foot = host.querySelector('.sol-room-status')!
      expect([...foot.children].map(child => child.tagName.toLowerCase() + (child.className ? `.${child.className}` : ''))).toEqual(['span', 'ul.sol-held', 'progress'])
      expect(foot.querySelector('.sol-held')!.getAttribute('aria-label')).toBe('Held')
      expect(host.querySelector('[role="tooltip"]')).not.toBeNull()
      expect(foot.querySelector('progress')!.getAttribute('aria-label')).toBe('Candle')
      view.dispose()
      expect(host.querySelector('[role="tooltip"]')).toBeNull()
      host.remove()
    } finally {
      getContext.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('updates what Wren holds as the room runs: the wand, then her embers, each described by the tooltip', () => {
    vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    try {
      const journey = new LabyrinthJourney(ROOMS, LABYRINTHS.map(labyrinth => ({ ...labyrinth, requires: undefined })))
      expect(journey.enterLabyrinth(LABYRINTHS[0]!.id)).toBe(true)
      const engine = journey.engine!, room = journey.room!
      const cols = engine.level.cols
      const tiles: NativeGameTile[] = Array.from(engine.grid, (code, index) => ({
        col: index % cols, row: Math.floor(index / cols), name: `t${index}`, segments: [`t${index}`], code, layer: {},
      }))
      const loaded: LoadedTileRoom = { room, level: engine.level, roomSegments: [room.id], tiles }
      const host = document.createElement('div')
      document.body.append(host)
      const view = new LabyrinthRoomView(host, journey, () => {})
      view.show(loaded)
      const labels = (): (string | null)[] => [...host.querySelectorAll('.sol-held button')].map(button => button.getAttribute('aria-label'))
      expect(labels()).toEqual([])
      engine.ammo = [true, true, true]
      view.render(0)
      expect(labels()).toEqual(['Lantern-wand', 'Embers, 3'])
      const tip = host.querySelector('[role="tooltip"]')!
      for (const button of host.querySelectorAll('.sol-held button')) expect(button.getAttribute('aria-describedby')).toBe(tip.id)
      engine.ammo = [true]
      view.render(1)
      expect(labels()).toEqual(['Lantern-wand', 'Embers, 1'])
      view.dispose()
      host.remove()
    } finally {
      getContext.mockRestore()
      vi.unstubAllGlobals()
    }
  })
})
