// @vitest-environment jsdom
//
// The room renderer: the designer draws a foe whose word the shipped tuning
// does not know at a goblin's size instead of failing, a Tower room is baked
// in its world's stone, a room's thumbnail is a real small picture of it, a
// stone's flourish plays only when a stone really came or went, and a dark
// room drops the wall torches even when its walls match the last room's.
// A boss and its bolts are drawn among the actors, each rift in its own
// kind, and Wren in the look the participant chose.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY, BRICK, CRACKED, WALL, type LevelDef, type TowerLevel, type TowerMarks } from '../rooms/room-format.js'
import { Engine } from '../engine/engine.js'
import { Renderer, drawRoomThumb } from './renderer.js'
import { fx_lay, fx_lift } from './effects.js'
import { actor_boss, actor_bossBolt } from './boss-sprites.js'
import { prop_mirror } from './foe-sprites.js'
import { actor_wren, heroLook } from './hero-sprite.js'
import { installCanvasRecorder, recordingContext, type CanvasRecorder } from './canvas-recorder.test.js'

vi.mock('./effects.js', async importOriginal => {
  const real = await importOriginal<typeof import('./effects.js')>()
  return { ...real, fx_lay: vi.fn(real.fx_lay), fx_lift: vi.fn(real.fx_lift) }
})
vi.mock('./boss-sprites.js', async importOriginal => {
  const real = await importOriginal<typeof import('./boss-sprites.js')>()
  return { ...real, actor_boss: vi.fn(real.actor_boss), actor_bossBolt: vi.fn(real.actor_bossBolt) }
})
vi.mock('./foe-sprites.js', async importOriginal => {
  const real = await importOriginal<typeof import('./foe-sprites.js')>()
  return { ...real, prop_mirror: vi.fn(real.prop_mirror) }
})
vi.mock('./hero-sprite.js', async importOriginal => {
  const real = await importOriginal<typeof import('./hero-sprite.js')>()
  return { ...real, actor_wren: vi.fn(real.actor_wren) }
})

const COLS = 16, ROWS = 12

function room(extra: Partial<LevelDef> = {}): LevelDef {
  const tiles = new Array<number>(COLS * ROWS).fill(EMPTY)
  for (let c = 0; c < COLS; c++) { tiles[c] = WALL; tiles[(ROWS - 1) * COLS + c] = WALL }
  tiles[8 * COLS + 6] = BRICK
  return {
    name: 'test room', cols: COLS, rows: ROWS, tiles, player: { col: 2, row: 10 }, door: { col: 13, row: 10 },
    enemies: [], items: [{ col: 7, row: 7, kind: 'key' }], mirrors: [], ...extra,
  } as LevelDef
}

function towerRoom(look: TowerLevel['look'], danger = 'roots'): LevelDef {
  const marks = {
    rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [{ col: 4, row: 4 }],
    trader: null, plinths: [], lectern: null, exit: { col: 14, row: 10 }, boss: null, keySpawn: null, stands: [],
  } as unknown as TowerMarks
  return room({ tower: { look, danger, marks, foes: [] } as unknown as TowerLevel })
}

let recorder: CanvasRecorder
beforeEach(() => { recorder = installCanvasRecorder() })
afterEach(() => {
  recorder.restore()
  for (const fn of [fx_lay, fx_lift, actor_boss, actor_bossBolt, prop_mirror, actor_wren]) vi.mocked(fn).mockClear()
})

describe('the designer view', () => {
  it('draws a foe whose word the tuning does not know at a goblin\'s size', () => {
    const { ctx } = recordingContext()
    const renderer = new Renderer(ctx)
    const level = room({ enemies: [{ col: 5, row: 10, kind: 'not-a-foe' as never, dir: 1 }] })
    expect(() => renderer.drawEditor(level, null, 0.5)).not.toThrow()
  })

  it('bakes a Tower room in its world\'s stone, its glints and stair drawn', () => {
    const { ctx, colors } = recordingContext()
    new Renderer(ctx).drawEditor(towerRoom('kiln'), { col: 3, row: 3 }, 0.5)
    const baked = recorder.made.flatMap(made => made.colors())
    expect(baked).toContain('rgba(22,8,5,0.85)')
    expect(colors()).toContain('#ffd166')
  })
})

describe('the room thumbnail', () => {
  it('paints the room\'s stone, its laid stones, its key and where Wren starts', () => {
    const { ctx, colors, count } = recordingContext(64, 64)
    drawRoomThumb(ctx, room(), 64)
    expect(colors()).toEqual(expect.arrayContaining(['#e9c98a', '#d9a441', '#c4572e']))
    expect(count('fillRect')).toBeGreaterThan(COLS * 2)
  })

  it('wears a Tower room\'s world colours', () => {
    const { ctx, colors } = recordingContext(48, 48)
    drawRoomThumb(ctx, towerRoom('tide'), 48)
    expect(colors()).toEqual(expect.arrayContaining(['#2f4f58', '#ffd166']))
  })
})

describe('the laid and lifted stone flourish', () => {
  // the flourishes fired this frame, fresh (their fade at full)
  const fresh = (fx: typeof fx_lay) => vi.mocked(fx).mock.calls.filter(call => call[2] === 1).map(call => call[1])

  function play(): { e: Engine; renderer: Renderer; frame: () => void } {
    const { ctx } = recordingContext()
    const e = new Engine(room())
    const renderer = new Renderer(ctx)
    let time = 1
    return { e, renderer, frame: () => { renderer.drawActors(e, time); time += 1 / 60 } }
  }

  it('plays nothing for a flash that moved no stone (an ember thrown, a secret, a boss struck)', () => {
    const { e, frame } = play()
    const cell = e.targetCell()
    e.setTile(cell.col, cell.row, EMPTY)
    frame()
    e.conjureFlash = 0.3
    frame()
    expect(fresh(fx_lay)).toEqual([])
    expect(fresh(fx_lift)).toEqual([])
  })

  it('plays nothing when the stone the wand points at stays put', () => {
    const { e, frame } = play()
    const cell = e.targetCell()
    e.setTile(cell.col, cell.row, BRICK)
    frame()
    e.conjureFlash = 0.3
    frame()
    expect(fresh(fx_lay)).toEqual([])
    expect(fresh(fx_lift)).toEqual([])
  })

  it('traces the hexagon of a stone just laid', () => {
    const { e, frame } = play()
    const cell = e.targetCell()
    e.setTile(cell.col, cell.row, EMPTY)
    frame()
    e.setTile(cell.col, cell.row, BRICK)
    e.conjureFlash = 0.3
    frame()
    expect(fresh(fx_lay)).toEqual([{ col: cell.col, row: cell.row }])
    expect(fresh(fx_lift)).toEqual([])
  })

  it('throws the chips of a stone just lifted', () => {
    const { e, frame } = play()
    const cell = e.targetCell()
    e.setTile(cell.col, cell.row, CRACKED)
    frame()
    e.setTile(cell.col, cell.row, EMPTY)
    e.conjureFlash = 0.3
    frame()
    expect(fresh(fx_lift)).toEqual([{ col: cell.col, row: cell.row }])
    expect(fresh(fx_lay)).toEqual([])
  })

  it('throws chips for a stone a blow broke, never for one it only cracked', () => {
    const { e, frame } = play()
    frame()
    // a blow breaks the stone at (6,8): the engine names the cell afresh
    e.setTile(6, 8, EMPTY)
    e.smashCell = { col: 6, row: 8 }
    e.smashFlash = 0.3
    frame()
    expect(fresh(fx_lift)).toEqual([{ col: 6, row: 8 }])
    vi.mocked(fx_lift).mockClear()
    // later a head bump only cracks a stone: the flash rises, the cell is the old one
    e.smashFlash = 0
    frame()
    e.setTile(9, 8, CRACKED)
    e.smashFlash = 0.1
    frame()
    expect(fresh(fx_lift)).toEqual([])
  })
})

describe('the wall torches', () => {
  it('go out when a dark room follows a room with the same look and walls', () => {
    const { ctx } = recordingContext()
    const renderer = new Renderer(ctx)
    const lit = towerRoom('kiln')
    // a lone wall stone at (3,3) carries a torch on each open face
    lit.tiles[3 * COLS + 3] = WALL
    const dark = towerRoom('kiln', 'dark')
    dark.tiles = [...lit.tiles]
    renderer.drawEditor(lit, null, 0.5)
    const fresh = recordingContext()
    const darkRenderer = new Renderer(fresh.ctx)
    darkRenderer.drawEditor(dark, null, 0.5)
    const darkAlone = fresh.calls.length
    const again = recordingContext()
    const reused = new Renderer(again.ctx)
    reused.drawEditor(lit, null, 0.5)
    again.calls.length = 0
    reused.drawEditor(dark, null, 0.5)
    expect(again.calls.length).toBe(darkAlone)
  })
})

describe('a boss in its room', () => {
  // a boss as the engine keeps it, with two things it has thrown
  function withBoss(): { e: Engine; boss: Record<string, unknown> } {
    const e = new Engine(room())
    const boss = {
      word: 'kiln-mother', body: { x: 200, y: 200, w: 64, h: 64 }, facing: -1, hp: 4, maxHp: 6, phase: 1, mercy: 0,
      mode: 'idle', t: 0, crushCell: { col: 7, row: 6 }, emberCell: null, armoured: false, flying: false, wind: 0, rest: 0, down: false,
      bolts: [
        { x: 120, y: 140, vx: 60, vy: 0, life: 1, kind: 'coal' },
        { x: 160, y: 150, vx: -40, vy: 20, life: 1, kind: 'spark' },
      ],
    }
    ;(e.world as { tower: unknown }).tower = { boss }
    return { e, boss }
  }

  it('draws the boss and everything it has thrown', () => {
    const { ctx } = recordingContext()
    const { e, boss } = withBoss()
    new Renderer(ctx).drawWorld(e, 1)
    expect(vi.mocked(actor_boss).mock.calls.map(call => call[1])).toEqual([boss])
    expect(vi.mocked(actor_bossBolt).mock.calls.map(call => call[1])).toEqual(boss['bolts'])
  })

  it('draws the boss in the actor pass of a square surface too', () => {
    const { ctx } = recordingContext()
    const { e, boss } = withBoss()
    new Renderer(ctx).drawActors(e, 1)
    expect(vi.mocked(actor_boss).mock.calls.map(call => call[1])).toEqual([boss])
  })

  it('draws no boss in a room that has none', () => {
    const { ctx } = recordingContext()
    new Renderer(ctx).drawWorld(new Engine(room()), 1)
    expect(actor_boss).not.toHaveBeenCalled()
    expect(actor_bossBolt).not.toHaveBeenCalled()
  })
})

describe('the rifts', () => {
  const rifts = (): LevelDef => room({ mirrors: [{ col: 3, row: 5, kind: 'saramandor' }, { col: 10, row: 5, kind: 'demonhead' }] })
  const kinds = (): unknown[] => vi.mocked(prop_mirror).mock.calls.map(call => call[6])

  it('draws each rift as its own kind in play, in the actor pass and in the designer', () => {
    const { ctx } = recordingContext()
    new Renderer(ctx).drawWorld(new Engine(rifts()), 1)
    expect(kinds()).toEqual(['saramandor', 'demonhead'])
    vi.mocked(prop_mirror).mockClear()
    new Renderer(ctx).drawActors(new Engine(rifts()), 1)
    expect(kinds()).toEqual(['saramandor', 'demonhead'])
    vi.mocked(prop_mirror).mockClear()
    new Renderer(ctx).drawEditor(rifts(), null, 1)
    expect(kinds()).toEqual(['saramandor', 'demonhead'])
  })
})

describe('Wren\'s look', () => {
  const looks = (): unknown[] => vi.mocked(actor_wren).mock.calls.map(call => call[5])

  it('draws Wren in her own look until a look is chosen, then in the chosen one', () => {
    const { ctx } = recordingContext()
    const renderer = new Renderer(ctx)
    const e = new Engine(room())
    renderer.drawWorld(e, 1)
    renderer.setHeroLook('kiln-red-scarf')
    renderer.drawWorld(e, 1.1)
    expect(looks()).toEqual([heroLook('wren'), heroLook('kiln-red-scarf')])
    expect(heroLook('kiln-red-scarf')).not.toEqual(heroLook('wren'))
  })

  it('leaves the scarf spring to the room', () => {
    const { ctx } = recordingContext()
    new Renderer(ctx).drawWorld(new Engine(room()), 1)
    expect(vi.mocked(actor_wren).mock.calls[0]).toHaveLength(6)
  })
})
