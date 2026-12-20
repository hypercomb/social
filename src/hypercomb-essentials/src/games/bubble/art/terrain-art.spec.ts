// games/bubble/art/terrain-art.spec.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import { GUST_TIME, TILE, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/constants.js'
import type { WeatherState } from '../engine/types.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { MAX_ROUND_ROWS, parseRound, ROUND_COLUMNS, ROUND_ROWS, WORLD_IDS } from '../rounds/round-format.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { WORLD_LOOKS } from './palette.js'
import { kitRound, kitTallRound, kitTrampolines, recordingCanvas } from './scene-kit.test.js'
import type { CanvasCall, RecordingCanvas, RecordingContext } from './scene-kit.test.js'
import {
  drawWorldAmbience, drawWorldWeather, MAX_BACKING, paintWorldBackdrop, paintWorldBlocks, paintWorldScene, sceneLayerScale,
  WorldLayerCache,
} from './terrain-art.js'

afterEach(() => {
  vi.restoreAllMocks()
})

/** A call log with its gradients and canvases left out, so two logs compare by what was drawn. */
function plain(calls: readonly CanvasCall[]): string {
  return JSON.stringify(calls.map(call => [call.name, call.args.map(arg => (typeof arg === 'object' ? typeof arg : arg))]))
}

function paint(definition: RoundDefinition, painter = paintWorldScene): RecordingCanvas {
  const surface = recordingCanvas()
  painter(surface.recording.ctx, parseRound(definition))
  return surface
}

function expectClean(recording: RecordingContext, label: string): void {
  expect(recording.depth, label).toBe(0)
  expect(recording.underflow, label).toBe(false)
  expect(recording.invalidColors, label).toEqual([])
  expect(recording.effectsAsked, label).toEqual([])
}

/** The same map with every trampoline cell turned into `cell`. */
function without(definition: RoundDefinition, cell: string): RoundDefinition {
  return { ...definition, map: definition.map.map(line => line.replaceAll('^', cell)) }
}

/** The lowest y any path or box reaches. */
function deepest(recording: RecordingContext): number {
  let y = Number.NEGATIVE_INFINITY
  for (const call of recording.calls) {
    if (call.name === 'moveTo' || call.name === 'lineTo') y = Math.max(y, call.args[1] as number)
    if (call.name === 'rect' || call.name === 'fillRect') y = Math.max(y, (call.args[1] as number) + (call.args[3] as number))
  }
  return y
}

describe('paintWorldScene', () => {
  it('paints every world\'s scenery as a browser would take it, with no shadows or filters', () => {
    for (const id of WORLD_IDS) {
      const { recording } = paint(kitRound(id))
      expect(recording.depth, id).toBe(0)
      expect(recording.underflow, id).toBe(false)
      expect(recording.invalidColors, id).toEqual([])
      expect(recording.effectsAsked, id).toEqual([])
      expect(recording.count('fill') + recording.count('fillRect'), id).toBeGreaterThan(5)
      expect(recording.count('stroke'), id).toBeGreaterThan(0)
    }
  })

  it('paints every round of the campaign', () => {
    expect(CAMPAIGN.length).toBeGreaterThan(0)
    for (const definition of CAMPAIGN) {
      const { recording } = paint(definition)
      expect(recording.depth, definition.id).toBe(0)
      expect(recording.underflow, definition.id).toBe(false)
      expect(recording.invalidColors, definition.id).toEqual([])
    }
  })

  it('paints the same round the same way every time, with no dice', () => {
    const random = vi.spyOn(Math, 'random')
    for (const id of WORLD_IDS) {
      const first = paint(kitRound(id))
      const second = paint(kitRound(id))
      expect(plain(second.recording.calls), id).toBe(plain(first.recording.calls))
    }
    expect(random).not.toHaveBeenCalled()
  })

  it('paints two rounds of one world differently where their maps differ', () => {
    const open = kitRound('meadow')
    const walled: RoundDefinition = { ...open, id: 'meadow-walled', map: open.map.map((line, row) => (row === 10 ? '################################' : line)) }
    expect(plain(paint(walled).recording.calls)).not.toBe(plain(paint(open).recording.calls))
  })

  it('draws ledges in their own material, apart from the blocks', () => {
    for (const id of WORLD_IDS) expect(WORLD_LOOKS[id].ledge.fill, id).not.toBe(WORLD_LOOKS[id].solid.fill)
    // A map of ledges only and a map of blocks only, in the same places, paint differently.
    const ledges: RoundDefinition = { ...kitRound('orchard'), id: 'ledges', map: kitRound('orchard').map.map((line, row) => (row > 0 && row < 25 ? line.replace(/#(?=.*#)/g, (m, i: number) => (i === 0 ? m : '=')) : line)) }
    const blocks: RoundDefinition = { ...ledges, id: 'blocks', map: ledges.map.map((line, row) => (row > 0 && row < 25 ? line.replace(/=/g, '#') : line)) }
    expect(plain(paint(ledges).recording.calls)).not.toBe(plain(paint(blocks).recording.calls))
  })
})

describe('trampolines', () => {
  it('paints every world\'s trampoline its own way, unlike the air and unlike a ledge', () => {
    for (const id of WORLD_IDS) {
      const bouncy = kitTrampolines(kitRound(id))
      expect(bouncy.map.join('').includes('^'), id).toBe(true)
      const { recording } = paint(bouncy)
      expectClean(recording, id)
      const drawn = plain(recording.calls)
      expect(drawn, id).not.toBe(plain(paint(without(bouncy, '.')).recording.calls))
      expect(drawn, id).not.toBe(plain(paint(without(bouncy, '=')).recording.calls))
      // In the world's own colours: its pad is filled, and only where there is a trampoline.
      const fills = recording.named('=fillStyle').map(call => call.args[0])
      expect(fills, id).toContain(WORLD_LOOKS[id].trampoline.pad)
      expect(paint(without(bouncy, '.')).recording.named('=fillStyle').map(call => call.args[0]), id).not.toContain(WORLD_LOOKS[id].trampoline.pad)
    }
  })

  it('paints no two worlds\' trampolines alike, in shape and not only in colour', () => {
    // The trampolines alone: what a map with them paints past the same map
    // without, every colour (every word) left out, so only the shapes count.
    const shapes = (calls: readonly CanvasCall[]): string =>
      JSON.stringify(calls.map(call => [call.name, call.args.map(arg => (typeof arg === 'object' || typeof arg === 'string' ? typeof arg : arg))]))
    const own = WORLD_IDS.map(id => {
      const bouncy = paint(kitTrampolines(kitRound(id)), paintWorldBlocks).recording.calls
      const bare = paint(without(kitTrampolines(kitRound(id)), '.'), paintWorldBlocks).recording.calls
      return shapes(bouncy.slice(bare.length - 1))
    })
    expect(new Set(own).size).toBe(WORLD_IDS.length)
  })

  it('paints a trampoline the same way every time, with no dice', () => {
    const random = vi.spyOn(Math, 'random')
    for (const id of WORLD_IDS) {
      const bouncy = kitTrampolines(kitRound(id))
      expect(plain(paint(bouncy).recording.calls), id).toBe(plain(paint(bouncy).recording.calls))
    }
    expect(random).not.toHaveBeenCalled()
  })
})

/** Three screens: a wave 1 tall round (MAX_ROUND_ROWS now allows four, §1.169). */
const TALL_ROWS = ROUND_ROWS * 3

describe('a tall round', () => {
  it('paints every row of its blocks, down to its floor', () => {
    const tall = kitTallRound('orchard', TALL_ROWS)
    expect(tall.map).toHaveLength(TALL_ROWS)
    for (const painter of [paintWorldScene, paintWorldBlocks]) {
      const { recording } = paint(tall, painter)
      expectClean(recording, painter.name)
      // The floor is the last row: its blocks reach the round's bottom.
      expect(deepest(recording), painter.name).toBe(TALL_ROWS * TILE)
    }
    // A ledge far down the climb is painted at its own row.
    const ledgeRow = TALL_ROWS - ROUND_ROWS - 5 // a climb row holding a ledge
    expect(tall.map[ledgeRow]).toContain('=')
    expect(paint(tall, paintWorldBlocks).recording.named('moveTo').some(call => call.args[1] === ledgeRow * TILE)).toBe(true)
  })

  it('reads its own rows for a block deep in the climb: its top edge, and whether it lies or stands', () => {
    const line = (blocks: readonly number[] = []): string => {
      let row = `#${'.'.repeat(ROUND_COLUMNS - 2)}#`
      for (const col of blocks) row = `${row.slice(0, col)}#${row.slice(col + 1)}`
      return row
    }
    const map = Array.from({ length: MAX_ROUND_ROWS }, (_, row) => (row === MAX_ROUND_ROWS - 1 ? '#'.repeat(ROUND_COLUMNS) : line()))
    map[60] = line([10, 11]) // a lump two blocks high
    map[61] = line([10, 11])
    map[64] = line([20, 21]) // a branch one block high
    const round: RoundDefinition = { id: 'deep-blocks', name: 'Deep blocks', world: 'orchard', kind: 'normal', map, gather: { col: 15, row: 3 } }
    const { recording } = paint(round, paintWorldBlocks)
    expectClean(recording, 'deep blocks')
    // A block with air above gets its light top edge, however far down the climb.
    const edges = recording.named('fillRect').filter(call => call.args[3] === 1.8)
      .map(call => [call.args[0], Math.floor((call.args[1] as number) / TILE)])
    expect(edges).toContainEqual([10 * TILE, 60])
    expect(edges).toContainEqual([5 * TILE, MAX_ROUND_ROWS - 1])
    expect(edges).not.toContainEqual([10 * TILE, 61])
    // The branch lies along its row (its ridges run the length of each block); the lump stands.
    const lies = (col: number, row: number): boolean => recording.named('bezierCurveTo')
      .some(call => call.args[4] === col * TILE + 14 && Math.floor((call.args[5] as number) / TILE) === row)
    expect(lies(20, 64)).toBe(true)
    expect(lies(10, 60)).toBe(false)
  })

  it('paints its sky and backdrop one screen high, and its blocks over nothing', () => {
    const round = kitTrampolines(kitTallRound('pond'))
    const backdrop = paint(round, paintWorldBackdrop).recording
    const blocks = paint(round, paintWorldBlocks).recording
    expectClean(backdrop, 'backdrop')
    expectClean(blocks, 'blocks')
    expect(backdrop.named('fillRect')[0].args).toEqual([0, 0, WORLD_WIDTH, WORLD_HEIGHT])
    expect(deepest(backdrop)).toBeLessThanOrEqual(WORLD_HEIGHT)
    expect(blocks.count('createLinearGradient')).toBe(0)
    // Together they are the whole scene: the backdrop, then the blocks.
    const scene = paint(round).recording.calls
    expect(plain(scene)).toBe(plain([...backdrop.calls.slice(0, -1), ...blocks.calls.slice(2)]))
  })
})

describe('drawWorldWeather', () => {
  function weather(over: Partial<WeatherState> = {}): WeatherState {
    return { kind: 'storm', gust: 'calm', gustTime: 5, direction: 1, rainTimer: 0.2, drops: [], ...over }
  }

  function drawn(state: WeatherState, viewTop = 0, time = 2): RecordingContext {
    const { recording } = recordingCanvas()
    drawWorldWeather(recording.ctx, state, viewTop, time)
    expectClean(recording, `${state.gust} at ${time}`)
    return recording
  }

  /** Where each gust streak starts, in order. */
  function streakStarts(recording: RecordingContext): number[] {
    const calls = recording.calls
    const from = calls.findIndex(call => call.name === '=strokeStyle' && call.args[0] === '#ffffff')
    if (from < 0) return []
    const to = calls.findIndex((call, i) => i > from && call.name === 'stroke')
    return calls.slice(from, to).filter(call => call.name === 'moveTo').map(call => call.args[0] as number)
  }

  it('draws nothing in still air', () => {
    expect(drawn(weather()).calls).toEqual([])
    expect(drawn(weather({ kind: null })).calls).toEqual([])
  })

  it('stirs a few leaves while a gust warns, and races streaks and leaves while it blows', () => {
    const warn = drawn(weather({ gust: 'warn', gustTime: 1 }))
    expect(warn.count('fill')).toBe(5)
    expect(streakStarts(warn)).toEqual([])
    const blow = drawn(weather({ gust: 'blow', gustTime: 1.2 }))
    expect(streakStarts(blow)).toHaveLength(14)
    expect(blow.count('fill')).toBe(6)
  })

  it('blows the streaks the way the gust blows', () => {
    for (const direction of [1, -1] as const) {
      const before = streakStarts(drawn(weather({ gust: 'blow', gustTime: 1.2, direction }), 0, 2))
      const after = streakStarts(drawn(weather({ gust: 'blow', gustTime: 1.2, direction }), 0, 2.02))
      const along = before.filter((x, i) => Math.sign(after[i] - x) === direction).length
      expect(along, String(direction)).toBeGreaterThanOrEqual(12)
    }
  })

  it('brings a gust up and lets it die down', () => {
    const alphaOf = (gustTime: number): number => {
      const recording = drawn(weather({ gust: 'blow', gustTime }))
      const calls = recording.calls
      const stroke = calls.findIndex(call => call.name === '=strokeStyle' && call.args[0] === '#ffffff')
      for (let i = stroke; i >= 0; i--) if (calls[i].name === '=globalAlpha') return calls[i].args[0] as number
      return Number.NaN
    }
    expect(alphaOf(GUST_TIME)).toBe(0)
    expect(alphaOf(GUST_TIME / 2)).toBeCloseTo(0.55, 9)
    expect(alphaOf(0.15)).toBeCloseTo(0.275, 9)
  })

  it('draws each raindrop where the game holds it, its lowest point on the spot, moved up by the view', () => {
    const drops = [{ id: 1, x: 100, y: 300 }, { id: 2, x: 200, y: 700 }, { id: 3, x: 300, y: 2000 }]
    const flat = drawn(weather({ drops }))
    // In a one-screen view only the first is on it.
    expect(flat.named('arc').map(call => call.args.slice(0, 3))).toEqual([[100, 300 - 2.4, 2.4]])
    // With the view 400 down a tall round, only the second.
    const high = drawn(weather({ drops }), 400)
    expect(high.named('arc').map(call => call.args.slice(0, 3))).toEqual([[200, 300 - 2.4, 2.4]])
    // A drop with no place is left out.
    expect(drawn(weather({ drops: [{ id: 4, x: Number.NaN, y: 10 }] })).count('arc')).toBe(0)
  })

  it('moves with time but rolls no dice', () => {
    const random = vi.spyOn(Math, 'random')
    const state = weather({ gust: 'blow', gustTime: 1, drops: [{ id: 1, x: 50, y: 50 }] })
    expect(plain(drawn(state, 0, 3).calls)).toBe(plain(drawn(state, 0, 3).calls))
    expect(plain(drawn(state, 0, 3).calls)).not.toBe(plain(drawn(state, 0, 3.4).calls))
    expect(random).not.toHaveBeenCalled()
  })
})

describe('drawWorldAmbience', () => {
  it('draws every world\'s ambience at any moment, its saves and restores in pairs', () => {
    for (const id of WORLD_IDS) {
      for (const time of [0, 1.7, 3.65, 7.3, 7.35, 120.5]) {
        const { recording } = recordingCanvas()
        drawWorldAmbience(recording.ctx, id, time)
        expect(recording.depth, `${id} at ${time}`).toBe(0)
        expect(recording.underflow, `${id} at ${time}`).toBe(false)
        expect(recording.invalidColors, `${id} at ${time}`).toEqual([])
        expect(recording.effectsAsked, `${id} at ${time}`).toEqual([])
      }
    }
  })

  it('moves with time but rolls no dice', () => {
    const random = vi.spyOn(Math, 'random')
    const at = (time: number): string => {
      const { recording } = recordingCanvas()
      drawWorldAmbience(recording.ctx, 'night-garden', time)
      return plain(recording.calls)
    }
    expect(at(2)).toBe(at(2))
    expect(at(2)).not.toBe(at(2.5))
    expect(random).not.toHaveBeenCalled()
  })
})

describe('WorldLayerCache', () => {
  function cacheWith(capacity = 3): { cache: WorldLayerCache; made: RecordingCanvas[]; asked: number[][] } {
    const made: RecordingCanvas[] = []
    const asked: number[][] = []
    const cache = new WorldLayerCache((width, height) => {
      asked.push([width, height])
      const layer = recordingCanvas(width, height)
      made.push(layer)
      return layer.canvas
    }, capacity)
    return { cache, made, asked }
  }

  it('paints a layer once and hands it back while nothing changes', () => {
    const { cache, made } = cacheWith()
    const round = parseRound(kitRound('meadow'))
    const first = cache.layerFor(round, 2, 2)
    expect(first).not.toBeNull()
    expect(cache.paints).toBe(1)
    const calls = made[0].recording.calls.length
    expect(cache.layerFor(round, 2, 2)).toBe(first)
    expect(cache.layerFor(round, 2, 2)).toBe(first)
    expect(cache.paints).toBe(1)
    expect(made[0].recording.calls.length).toBe(calls)
  })

  it('sizes the layer to the playfield at the scale, painted in world units', () => {
    const { cache, made } = cacheWith()
    const layer = cache.layerFor(parseRound(kitRound('pond')), 1.37, 1)
    expect(layer?.width).toBe(Math.ceil(WORLD_WIDTH * 1.37))
    expect(layer?.height).toBe(Math.ceil(WORLD_HEIGHT * 1.37))
    expect(made[0].recording.named('setTransform')[0].args).toEqual([1.37, 0, 0, 1.37, 0, 0])
    expect(made[0].recording.depth).toBe(0)
  })

  it('paints again when the scale, the pixel ratio or the round changes', () => {
    const { cache } = cacheWith(6)
    const meadow = parseRound(kitRound('meadow'))
    cache.layerFor(meadow, 1, 1)
    cache.layerFor(meadow, 1.5, 1)
    expect(cache.paints).toBe(2)
    cache.layerFor(meadow, 1.5, 2)
    expect(cache.paints).toBe(3)
    cache.layerFor(parseRound(kitRound('storm')), 1.5, 2)
    expect(cache.paints).toBe(4)
    // The same id from a new definition is a new round (a hive round edited in place).
    cache.layerFor(parseRound({ ...kitRound('meadow') }), 1, 1)
    expect(cache.paints).toBe(5)
    // Rounds already painted at a size come back without painting.
    cache.layerFor(meadow, 1, 1)
    cache.layerFor(meadow, 1.5, 2)
    expect(cache.paints).toBe(5)
  })

  it('keeps the same round across rebuilt worlds (the definition is what it keys on)', () => {
    const { cache } = cacheWith()
    const definition = kitRound('greenhouse')
    cache.layerFor(parseRound(definition), 1, 1)
    cache.layerFor(parseRound(definition), 1, 1)
    expect(cache.paints).toBe(1)
  })

  it('repaints the least recently used layer when it is full', () => {
    const { cache, made } = cacheWith(2)
    const a = parseRound(kitRound('meadow'))
    const b = parseRound(kitRound('orchard'))
    const c = parseRound(kitRound('honeycomb'))
    const layerA = cache.layerFor(a, 1, 1)
    cache.layerFor(b, 1, 1)
    cache.layerFor(a, 1, 1) // a is now the most recent
    expect(cache.layerFor(c, 1, 1)).not.toBe(layerA) // so b's canvas takes c
    expect(made.length).toBe(2)
    expect(cache.paints).toBe(3)
    expect(cache.layerFor(a, 1, 1)).toBe(layerA)
    expect(cache.paints).toBe(3)
    cache.layerFor(b, 1, 1)
    expect(cache.paints).toBe(4)
  })

  it('gives up for good when no canvas can be made, so the caller paints straight', () => {
    let tries = 0
    const cache = new WorldLayerCache(() => {
      tries++
      return null
    })
    const round = parseRound(kitRound('meadow'))
    expect(cache.layerFor(round, 1, 1)).toBeNull()
    expect(cache.layerFor(round, 2, 1)).toBeNull()
    expect(tries).toBe(1)
    expect(cache.paints).toBe(0)
  })

  it('gives up when a canvas has no 2D context', () => {
    const cache = new WorldLayerCache(() => recordingCanvas(1, 1, { context: false }).canvas)
    expect(cache.layerFor(parseRound(kitRound('meadow')), 1, 1)).toBeNull()
    expect(cache.paints).toBe(0)
  })

  it('keeps a tall round in two layers: its backdrop one screen high, its blocks every row', () => {
    const { cache, made } = cacheWith(4)
    const tall = parseRound(kitTallRound('greenhouse'))
    const backdrop = cache.layerFor(tall, 1.5, 1, 'backdrop')
    const blocks = cache.layerFor(tall, 1.5, 1, 'blocks')
    expect(backdrop).not.toBe(blocks)
    expect([backdrop?.width, backdrop?.height]).toEqual([Math.ceil(WORLD_WIDTH * 1.5), Math.ceil(WORLD_HEIGHT * 1.5)])
    expect([blocks?.width, blocks?.height]).toEqual([Math.ceil(WORLD_WIDTH * 1.5), Math.ceil(MAX_ROUND_ROWS * TILE * 1.5)])
    expect(cache.paints).toBe(2)
    // Each part is kept apart, and comes back without painting.
    expect(cache.layerFor(tall, 1.5, 1, 'backdrop')).toBe(backdrop)
    expect(cache.layerFor(tall, 1.5, 1, 'blocks')).toBe(blocks)
    expect(cache.paints).toBe(2)
    for (const layer of made) expect(layer.recording.depth).toBe(0)
    // The blocks' layer holds no sky; the backdrop's holds no blocks.
    expect(made[1].recording.count('createLinearGradient')).toBe(0)
    expect(made[0].recording.count('createLinearGradient')).toBeGreaterThan(0)
  })

  it('never makes a layer past MAX_BACKING: a tall round on a big screen is painted smaller', () => {
    const { cache, made, asked } = cacheWith(4)
    const tall = parseRound(kitTallRound('storm', TALL_ROWS))
    const height = TALL_ROWS * TILE
    for (const scale of [6, 7, 12, 16]) cache.layerFor(tall, scale, 1, 'blocks')
    for (const [width, tallest] of asked) {
      expect(width).toBeLessThanOrEqual(MAX_BACKING)
      expect(tallest).toBeLessThanOrEqual(MAX_BACKING)
    }
    // Below the cap it keeps the screen's scale; past it, the largest that fits.
    expect(made[0].recording.named('setTransform')[0].args).toEqual([6, 0, 0, 6, 0, 0])
    const fitted = MAX_BACKING / height
    expect(made[1].recording.named('setTransform')[0].args).toEqual([fitted, 0, 0, fitted, 0, 0])
    expect(sceneLayerScale(height, 16)).toBe(fitted)
  })

  it('never lowers a one-screen round\'s scale at any size the renderer reaches', () => {
    for (const scale of [0.5, 1, 2.75, 7, 12.5, MAX_BACKING / WORLD_WIDTH]) expect(sceneLayerScale(WORLD_HEIGHT, scale)).toBe(scale)
    const { cache, asked } = cacheWith()
    cache.layerFor(parseRound(kitRound('meadow')), MAX_BACKING / WORLD_WIDTH, 1)
    expect(asked).toEqual([[MAX_BACKING, Math.ceil(WORLD_HEIGHT * (MAX_BACKING / WORLD_WIDTH))]])
  })

  it('makes nothing for a scale that is not a size', () => {
    const { cache, asked } = cacheWith()
    const round = parseRound(kitRound('meadow'))
    expect(cache.layerFor(round, 0, 1)).toBeNull()
    expect(cache.layerFor(round, Number.NaN, 1)).toBeNull()
    expect(asked).toEqual([])
  })

  it('lets its canvases go on clear, and paints afresh after', () => {
    const { cache, made } = cacheWith()
    const round = parseRound(kitRound('meadow'))
    cache.layerFor(round, 1, 1)
    cache.clear()
    expect(made[0].canvas.width).toBe(0)
    expect(made[0].canvas.height).toBe(0)
    const again = cache.layerFor(round, 1, 1)
    expect(again).not.toBe(made[0].canvas)
    expect(cache.paints).toBe(2)
  })
})
