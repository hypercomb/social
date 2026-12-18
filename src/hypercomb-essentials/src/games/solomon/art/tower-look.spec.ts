// @vitest-environment jsdom
//
// The Tower's worlds as they look: each world's stone in its own colours,
// the water rising and falling on the game's own clock, the draught calm,
// gathering and blowing, every danger drawn over a room, and the marks a
// room carries shown only while they should be.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TILE } from '../engine/constants.js'
import type { RoomWorld } from '../engine/types.js'
import { EMPTY, WALL, WORLD_LOOKS, type Cell, type LevelDef, type TowerLevel, type TowerMarks, type WorldLook } from '../rooms/room-format.js'
import { themePal } from './palette.js'
import {
  drawDanger, drawGlint, drawTowerAmbience, drawTowerMarks, gustNow, levelLookWord, lookPalette, paintTowerBackdrop,
  towerPalette, waterSurface, type TowerPaintWorld,
} from './tower-look.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder } from './canvas-recorder.test.js'

const COLS = 16, ROWS = 12

function marks(extra: Partial<TowerMarks> = {}): TowerMarks {
  return {
    rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
    trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [], ...extra,
  } as TowerMarks
}

function level(tower: Partial<TowerLevel> = {}): LevelDef {
  const tiles = new Array<number>(COLS * ROWS).fill(EMPTY)
  for (let c = 0; c < COLS; c++) { tiles[c] = WALL; tiles[(ROWS - 1) * COLS + c] = WALL }
  return {
    name: 'test room', cols: COLS, rows: ROWS, tiles, player: { col: 2, row: 10 }, door: { col: 13, row: 10 },
    enemies: [], items: [], mirrors: [],
    tower: { look: 'cellar', danger: 'roots', marks: marks(), foes: [], ...tower } as TowerLevel,
  } as LevelDef
}

function world(def: LevelDef, danger: Record<string, unknown> | null, extra: Record<string, unknown> = {}): RoomWorld {
  return {
    level: def, cols: def.cols, rows: def.rows, grid: Uint8Array.from(def.tiles),
    player: { x: 64, y: 320, w: 22, h: 28 }, enemies: [], rules: {},
    tower: { danger, boss: null, hurtCells: [], light: 3, wards: 0, sun: 0, moon: 0, vaultOpen: false, foeScale: [] },
    ...extra,
  } as unknown as RoomWorld
}

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => recorder.restore())

describe('the five worlds\' stone', () => {
  const EXPECTED: Record<WorldLook, readonly string[]> = {
    cellar: ['#0b0705', '#130c07', '#2a1a0e', '#5a4030', '#8c6646', '#24170f', '#170e07', '#b58a5c'],
    kiln: ['#0d0504', '#170806', '#3a120a', '#6b3a2a', '#a35a3c', '#2a120c', '#1a0907', '#d0845a'],
    tide: ['#03090c', '#061117', '#0b2630', '#2f4f58', '#56818a', '#0f1e23', '#08131a', '#8fbcc0'],
    loft: ['#070604', '#0e0b07', '#1d170e', '#4a3d2c', '#7a6646', '#1c160e', '#120e08', '#a8916a'],
    crown: ['#060818', '#0c1030', '#1f2550', '#5d6178', '#9a9fb8', '#23253a', '#14162a', '#d3d6e6'],
  }

  it('wears each world\'s own colours', () => {
    for (const look of WORLD_LOOKS) {
      const pal = towerPalette(look)
      expect([pal.bgTop, pal.bgMid, pal.bgBot, pal.rock, pal.rockLite, pal.rockDark, pal.mortar, pal.stoneLite], look).toEqual(EXPECTED[look])
    }
  })

  it('gives an unknown world the default stone, and a level its world\'s stone by word', () => {
    expect(towerPalette('nowhere' as WorldLook)).toEqual(themePal(undefined))
    const kiln = level({ look: 'kiln' })
    expect(levelLookWord(kiln)).toBe('tower:kiln')
    expect(lookPalette(levelLookWord(kiln))).toBe(towerPalette('kiln'))
    const plain = { ...kiln, tower: undefined, theme: 'moss' } as LevelDef
    expect(lookPalette(levelLookWord(plain))).toEqual(themePal('moss'))
  })

  it('paints every world\'s backdrop and its moving ambience', () => {
    for (const look of WORLD_LOOKS) {
      const { ctx, calls } = recordingContext()
      paintTowerBackdrop(ctx, 512, 384, look)
      drawTowerAmbience(ctx, look, 512, 384, 3.3, 1)
      expect(calls.length, look).toBeGreaterThan(10)
    }
  })
})

describe('the water', () => {
  const tide = level({ look: 'tide', danger: 'water', water: { start: 10, top: 6 } })
  const at = (t: number, extra: Record<string, unknown> = {}): number | null =>
    waterSurface(world(tide, { word: 'water', t }, extra))

  it('rises a row every six seconds to its top, holds, drains a row every three, and holds low', () => {
    expect(at(0)).toBe(10)
    expect(at(6)).toBeCloseTo(9)
    expect(at(24)).toBeCloseTo(6)
    expect(at(29)).toBeCloseTo(6)
    expect(at(33)).toBeCloseTo(7)
    expect(at(42)).toBeCloseTo(10)
    expect(at(47)).toBeCloseTo(10)
    expect(at(48)).toBeCloseTo(10)
    expect(at(54)).toBeCloseTo(9)
  })

  it('stays at its top while the tide is pinned, and follows the danger\'s own surface when it gives one', () => {
    expect(at(3, { rules: { tidePinned: true } })).toBe(6)
    expect(waterSurface(world(tide, { word: 'water', t: 3, surface: 7.5 }))).toBe(7.5)
    expect(waterSurface(world(tide, { word: 'dark', t: 3 }))).toBeNull()
  })
})

describe('the draught', () => {
  const at = (gust: 'l' | 'r' | 'alt', t: number) => gustNow(world(level({ look: 'crown', danger: 'draught', gust }), { word: 'draught', t }))

  it('is calm for three seconds, gathers for one and blows for two, its way set by the room', () => {
    expect(at('r', 1).dir).toBe(0)
    expect(at('r', 3.5)).toMatchObject({ dir: 1, warn: true })
    expect(at('l', 4.5)).toMatchObject({ dir: -1, warn: false })
    expect(at('alt', 4.5).dir).toBe(1)
    expect(at('alt', 10.5).dir).toBe(-1)
  })
})

describe('the dangers drawn over a room', () => {
  it('draws the water, the gusts and the dark, and nothing for a room with no danger', () => {
    const water = recordingContext()
    drawDanger(water.ctx, world(level({ look: 'tide', danger: 'water', water: { start: 10, top: 6 } }), { word: 'water', t: 2 }), 2)
    expect(water.colors()).toContain('rgba(191,239,255,0.85)')

    const gust = recordingContext()
    drawDanger(gust.ctx, world(level({ look: 'crown', danger: 'draught', gust: 'r' }), { word: 'draught', t: 4.6 }), 4.6)
    expect(gust.count('quadraticCurveTo')).toBeGreaterThan(5)

    const dark = recordingContext()
    const sconce: Cell = { col: 5, row: 4 }
    const loft = level({ look: 'loft', danger: 'dark', marks: marks({ sconces: [sconce] }) })
    const foe = { x: 400, y: 300, w: 22, h: 26, alive: true, kind: 'goblin', dir: 1 }
    drawDanger(dark.ctx, world(loft, { word: 'dark', t: 1, lit: [sconce] }, { enemies: [foe] }), 1)
    expect(dark.count('drawImage')).toBe(1)
    const mask = recorder.made[recorder.made.length - 1]
    expect(mask.colors()).toContain('rgba(4,3,8,0.92)')
    // the lantern's hole and the lit sconce's
    expect(mask.count('createRadialGradient')).toBe(2)
    // the foe far off in the dark shows two eyes
    expect(dark.count('fillRect')).toBe(2)

    const none = recordingContext()
    drawDanger(none.ctx, world(level(), null), 0)
    expect(none.calls).toHaveLength(0)
  })
})

describe('the marks', () => {
  const glint: Cell = { col: 4, row: 5 }
  const door: Cell = { col: 9, row: 3 }
  const keep: Cell = { col: 11, row: 6 }
  const def = level({ look: 'crown', marks: marks({ glints: [glint], vaultDoor: door, keepsake: keep }) })
  const painted = (paintWorld: TowerPaintWorld, taken: boolean, keepsake: string | null) => {
    const r = recordingContext()
    drawTowerMarks(r.ctx, paintWorld, 0, 1, { taken: () => taken, keepsake })
    return r
  }

  it('shows a glint until it is taken', () => {
    expect(painted(world(def, null), false, null).colors()).toContain('#ffd166')
    expect(painted(world(def, null), true, null).colors()).not.toContain('#ffd166')
  })

  it('opens the vault\'s arch only once the vault is open, and lights the keepsake only while it shows', () => {
    const shut = painted(world(def, null), true, null)
    expect(shut.colors()).not.toContain('#1c1206')
    const open = painted(world(def, null, { tower: { danger: null, vaultOpen: true } }), true, null)
    expect(open.colors()).toContain('#1c1206')
    const closed = painted(world(def, null), true, null).count('drawImage')
    expect(painted(world(def, null), true, 'seed-tin').count('drawImage')).toBe(closed + 1)
  })

  it('draws roots, their stubs, crumbling stone and its returning outline from the danger\'s state', () => {
    const bud: Cell = { col: 3, row: 4 }, stub: Cell = { col: 6, row: 4 }, rock: Cell = { col: 8, row: 8 }, gone: Cell = { col: 10, row: 8 }
    const roots = level({ look: 'cellar', danger: 'roots', marks: marks({ rootBuds: [bud, stub], crumble: [rock, gone] }) })
    roots.tiles[bud.row * COLS + bud.col] = WALL
    roots.tiles[rock.row * COLS + rock.col] = WALL
    const danger = { word: 'roots', t: 9, stubs: [{ cell: stub, t: 3.5, warned: true }], burnt: [], crumbling: [{ cell: rock, held: true, t: 0.7 }, { cell: gone, held: false, t: 0, gone: 0.2 }], lit: [] }
    const r = recordingContext()
    drawTowerMarks(r.ctx, world(roots, danger), 1, 1)
    expect(r.colors()).toContain('#7a3b2a')
    expect(r.colors()).toContain('#c4703f')
    expect(r.colors()).toContain('#2a120c')
    expect(r.count('setLineDash')).toBe(2)
  })

  it('draws Quill\'s stall at the trader\'s mark, and the freed Keeper there at the summit', () => {
    const landing = world(level({ look: 'kiln', danger: 'none' as never, marks: marks({ trader: { col: 7, row: 9 } }) }), null)
    const stall = recordingContext()
    drawTowerMarks(stall.ctx, landing, 0.5, 1, {})
    expect(stall.colors()).toEqual(expect.arrayContaining(['#e9dcc0', '#4e6b7a']))
    expect(stall.colors()).not.toContain('#3f5b4a')
    const summit = recordingContext()
    drawTowerMarks(summit.ctx, landing, 0.5, 1, { keeper: true })
    // her green oilskin coat and white braid, and no awning
    expect(summit.colors()).toEqual(expect.arrayContaining(['#3f5b4a', '#ecebe4']))
    expect(summit.colors()).not.toContain('#4e6b7a')
  })

  it('draws a glint as a six-sided spark that turns a sixth of a turn each half second', () => {
    const turns = [0, 0.5, 1].map(t => {
      const r = recordingContext()
      drawGlint(r.ctx, TILE, TILE, t, 1)
      return r.calls.find(call => call.name === 'rotate')?.args[0] as number
    })
    expect(turns[1] - turns[0]).toBeCloseTo(Math.PI / 3)
    expect(turns[2] - turns[1]).toBeCloseTo(Math.PI / 3)
  })
})
