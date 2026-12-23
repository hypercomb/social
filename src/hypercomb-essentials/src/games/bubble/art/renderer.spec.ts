// games/bubble/art/renderer.spec.ts
//
// Whole frames, with the real sprites: every state the game can be in, the
// letterbox, the cached scenery, the shake and the effects.

import { describe, expect, it, vi } from 'vitest'
import { HUD_HEIGHT, SCREEN_HEIGHT, SCREEN_WIDTH, TILE, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/constants.js'
import type { GameEvent, GameReadout, PlayerSlot, World } from '../engine/types.js'
import { MAX_ROUND_ROWS, WORLD_IDS } from '../rounds/round-format.js'
import { BEE_TEXT_COLORS, lookOfWorld, mixColors } from './palette.js'
import { BubbleRenderer } from './renderer.js'
import {
  busyWorld, kitBee, kitMoth, kitPest, kitReadout, kitRound, kitShot, kitSmoke, kitTallRound, kitTrampolines, kitTreat, kitWorld,
  recordingCanvas,
} from './scene-kit.test.js'
import type { CanvasCall, RecordingCanvas, RecordingContext } from './scene-kit.test.js'

/** How far down a tall kit round its view can go. */
const TRAVEL = MAX_ROUND_ROWS * TILE - WORLD_HEIGHT

/** A call log with its gradients and canvases left out, so two logs compare by what was drawn. */
function plain(calls: readonly CanvasCall[]): string {
  return JSON.stringify(calls.map(call => [call.name, call.args.map(arg => (typeof arg === 'object' ? typeof arg : arg))]))
}

/** A busy tall round (trampolines and all), its view `viewTop` down, in the weather given. */
function tallWorld(viewTop: number, weather: Partial<World['weather']> = {}): World {
  const world = busyWorld(kitTrampolines(kitTallRound('pond')))
  world.viewTop = viewTop
  Object.assign(world.weather, weather)
  return world
}

const EVENTS: GameEvent[] = [
  { type: 'defeat', kind: 'ant', chain: 3, score: 3000, player: 0, shielded: false, factor: 1, x: 120, y: 200 },
  { type: 'collect', player: 1, item: 'mint', value: 100, source: 'drop', x: 330, y: 380 },
  { type: 'pop', cargo: 'enemy', chain: 1, player: 0, x: 200, y: 100 },
  { type: 'letter', player: 0, letter: 1 },
  { type: 'word', player: 0 },
  { type: 'death', player: 1, x: 400, y: 380 },
  { type: 'stun' },
]

function expectClean(recording: RecordingContext, label: string): void {
  expect(recording.depth, label).toBe(0)
  expect(recording.underflow, label).toBe(false)
  expect(recording.invalidColors, label).toEqual([])
  expect(recording.effectsAsked, label).toEqual([])
}

/** The last value a property was set to before call `index`. */
function setBefore(calls: readonly CanvasCall[], index: number, property: string): unknown {
  for (let i = index - 1; i >= 0; i--) if (calls[i].name === `=${property}`) return calls[i].args[0]
  return undefined
}

function frameOf(game: GameReadout, cssWidth = SCREEN_WIDTH, cssHeight = SCREEN_HEIGHT, ratio = 1, options = {}): RecordingCanvas {
  const surface = recordingCanvas(300, 150, options)
  const renderer = new BubbleRenderer(surface.canvas)
  renderer.resize(cssWidth, cssHeight, ratio)
  renderer.draw(game, 2.5, 1000)
  return surface
}

function everyState(): [string, GameReadout][] {
  const states: [string, GameReadout][] = []
  const title = kitWorld(kitRound('meadow'))
  title.enemies.push(kitPest('ant', 100, 400), kitPest('wasp', 300, 200))
  states.push(['title', kitReadout(title, { state: 'ready', players: [], playerCount: 0 })])

  for (const bees of [1, 2] as const) {
    const busy = busyWorld(kitRound('honeycomb'), 4, bees)
    states.push([`intro, ${bees} bee(s)`, kitReadout(busy, { state: 'intro', stateTime: 0.6 })])
    states.push([`playing, ${bees} bee(s)`, kitReadout(busy)])
    const hurried = busyWorld(kitRound('storm'), 30, bees)
    hurried.hurry.triggered = true
    hurried.playTime = hurried.hurry.at + 0.4
    hurried.chasers.push(kitSmoke(400, 120, 0.5))
    states.push([`hurry, ${bees} bee(s)`, kitReadout(hurried)])
    states.push([`clear, ${bees} bee(s)`, kitReadout(busy, { state: 'clear', stateTime: 1.2 })])
    states.push([`game over, ${bees} bee(s)`, kitReadout(busy, { state: 'gameover', stateTime: 2, continueTime: 6.5 })])
  }

  const bonus = kitWorld(kitRound('orchard', 'bonus'), 7)
  bonus.players.push(kitBee(0, 100, 400), kitBee(1, 400, 400))
  for (const at of [100, 200, 300]) bonus.items.push(kitTreat('honey-drop', at, 200, { floating: true }))
  states.push(['bonus clock', kitReadout(bonus)])
  states.push(['bonus clear', kitReadout(bonus, { state: 'clear', stateTime: 0.4 })])

  const boss = kitWorld(kitRound('royal-chamber', 'boss'), 40)
  boss.players.push(kitBee(0, 100, 400, { score: 512000 }), kitBee(1, 400, 400, { lives: 0, phase: 'out' }))
  boss.boss = kitMoth(256, 150, { hp: 9, flash: 0.1 })
  boss.projectiles.push(kitShot('scale', 230, 220, -40, 120), kitShot('scale', 280, 230, 40, 120))
  boss.enemies.push(kitPest('moth', 100, 200, { minion: true }))
  states.push(['boss', kitReadout(boss)])
  boss.boss = kitMoth(256, 150, { hp: 0, phase: 'dying', phaseTime: 0.5 })
  states.push(['boss dying', kitReadout(boss)])
  states.push(['boss clear', kitReadout(boss, { state: 'clear', stateTime: 2 })])
  states.push(['game over, run out', kitReadout(boss, { state: 'gameover', stateTime: 11, continueTime: 0 })])
  states.push(['ending', kitReadout(boss, { state: 'ending', stateTime: 1 })])
  states.push(['ending, lap next', kitReadout(boss, { state: 'ending', stateTime: 6, lap: 3 })])

  const from = busyWorld(kitRound('greenhouse'), 20)
  const to = busyWorld(kitRound('night-garden'), 21)
  const carried = [kitBee(0, 150, 300, { phase: 'carried' }), kitBee(1, 350, 260, { phase: 'carried' })]
  for (const progress of [0, 0.5, 1]) {
    states.push([`transition ${progress}`, kitReadout(to, { state: 'transition', stateTime: progress * 1.8, transition: { progress, from, to, rise: false }, players: carried })])
  }

  // Tall rounds: part way up, at the top, at the bottom, a bee lost, in a storm, and scrolling in and out.
  for (const viewTop of [0, 333.3, TRAVEL]) states.push([`tall, view at ${viewTop}`, kitReadout(tallWorld(viewTop))])
  const lost = tallWorld(TRAVEL)
  lost.players[0].body.y = 40
  states.push(['tall, a bee lost above', kitReadout(lost)])
  const storm = tallWorld(500, { kind: 'storm', gust: 'blow', gustTime: 1, direction: -1, drops: [{ id: 1, x: 120, y: 640 }, { id: 2, x: 300, y: 820 }] })
  states.push(['tall, in a storm', kitReadout(storm)])
  states.push(['tall, a gust coming', kitReadout(tallWorld(200, { kind: 'gusts', gust: 'warn', gustTime: 1 }))])
  const climbed = tallWorld(TRAVEL)
  const below = busyWorld(kitRound('orchard'), 11)
  for (const progress of [0.3, 0.8]) {
    states.push([`into a tall round ${progress}`, kitReadout(climbed, { state: 'transition', transition: { progress, from, to: climbed, rise: false }, players: carried })])
    states.push([`out of a tall round ${progress}`, kitReadout(below, { state: 'transition', transition: { progress, from: climbed, to: below, rise: false }, players: carried })])
  }
  return states
}

describe('BubbleRenderer', () => {
  it('keeps the surface the shell calls', () => {
    const renderer = new BubbleRenderer(recordingCanvas().canvas) as unknown as Record<string, unknown>
    for (const name of ['resize', 'handle', 'update', 'draw', 'dispose']) expect(typeof renderer[name], name).toBe('function')
  })

  it('carries the overlay\'s flourish flash lever through to its effects (§1.195)', () => {
    const renderer = new BubbleRenderer(recordingCanvas().canvas)
    expect('flourishFlashes' in renderer).toBe(true)
    expect(renderer.flourishFlashes).toBe(true)
    renderer.flourishFlashes = false
    expect(renderer.flourishFlashes).toBe(false)
  })

  it('draws every state, with one bee and two, its saves and restores in pairs', () => {
    for (const [label, game] of everyState()) {
      for (const [w, h, ratio] of [[512, 448, 1], [700, 400, 2], [333, 777, 1.5]] as const) {
        const surface = recordingCanvas()
        const renderer = new BubbleRenderer(surface.canvas)
        renderer.resize(w, h, ratio)
        renderer.handle(EVENTS)
        renderer.update(0.05)
        renderer.draw(game, 3.3, 5000)
        renderer.draw(game, 3.4, 5000)
        expectClean(surface.recording, `${label} at ${w}x${h}@${ratio}`)
        for (const layer of surface.made) expectClean(layer.recording, `${label}: its scenery`)
      }
    }
  })

  it('draws every world', () => {
    for (const id of WORLD_IDS) {
      const surface = frameOf(kitReadout(busyWorld(kitRound(id))))
      expectClean(surface.recording, id)
      expect(surface.made.length, id).toBe(1)
    }
  })

  it('fits the frame to the box, centred, with the margin in the world\'s colour', () => {
    const cases: [number, number, number][] = [
      [512, 448, 1], [1024, 448, 1], [512, 896, 1], [256, 224, 2], [300, 600, 1.5], [800, 600, 1.25], [1366, 641, 1],
    ]
    const world = busyWorld(kitRound('pond'))
    for (const [cssWidth, cssHeight, ratio] of cases) {
      const surface = frameOf(kitReadout(world), cssWidth, cssHeight, ratio)
      const width = Math.round(cssWidth * ratio)
      const height = Math.round(cssHeight * ratio)
      expect(surface.canvas.width).toBe(width)
      expect(surface.canvas.height).toBe(height)
      const scale = Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT)
      const originX = Math.round((width - SCREEN_WIDTH * scale) / 2)
      const originY = Math.round((height - SCREEN_HEIGHT * scale) / 2)
      const calls = surface.recording.calls
      // The first thing drawn is the whole canvas, in the margin colour.
      const first = calls.findIndex(call => call.name === 'fillRect')
      expect(calls[first].args).toEqual([0, 0, width, height])
      expect(setBefore(calls, first, 'fillStyle')).toBe(lookOfWorld('pond').margin)
      // The playfield is clipped to its place under the score bar.
      const clip = calls.findIndex(call => call.name === 'clip')
      expect(calls[clip - 1]).toEqual({ name: 'rect', args: [0, HUD_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT] })
      const transforms = surface.recording.named('setTransform').map(call => call.args)
      expect(transforms).toContainEqual([scale, 0, 0, scale, originX, originY])
      // The scenery lands on whole device pixels at the playfield's corner.
      const blit = surface.recording.named('drawImage')[0]
      expect(blit.args.slice(1)).toEqual([originX, Math.round(originY + HUD_HEIGHT * scale)])
      // The frame never spills past the canvas.
      expect(originX).toBeGreaterThanOrEqual(0)
      expect(originY).toBeGreaterThanOrEqual(0)
      expect(originX * 2 + SCREEN_WIDTH * scale).toBeLessThanOrEqual(width + 1)
      expect(originY * 2 + SCREEN_HEIGHT * scale).toBeLessThanOrEqual(height + 1)
    }
  })

  it('keeps the box of the corner buttons clear, and costs a roomy screen nothing', () => {
    const world = busyWorld(kitRound('meadow'))
    const box = { width: 132, height: 56 }
    const cases: [number, number, number][] = [[1024, 800, 1], [1920, 1080, 1], [390, 844, 3], [800, 448, 1], [700, 400, 2], [512, 448, 1]]
    for (const [cssWidth, cssHeight, ratio] of cases) {
      const label = `${cssWidth}x${cssHeight}@${ratio}`
      const surface = recordingCanvas(300, 150)
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(cssWidth, cssHeight, ratio, box)
      renderer.draw(kitReadout(world), 2.5, 1000)
      const width = Math.round(cssWidth * ratio), height = Math.round(cssHeight * ratio)
      const [scale, , , , originX, originY] = surface.recording.named('setTransform').map(call => call.args as number[])
        // the frame's transform: uniform, and not the identity the scenery blit uses
        .find(args => args[0] === args[3] && args[0] > 0 && args[1] === 0 && args[2] === 0 && !(args[0] === 1 && args[4] === 0 && args[5] === 0))!
      const right = originX + SCREEN_WIDTH * scale, bottom = originY + SCREEN_HEIGHT * scale
      const clearLeft = width - box.width * ratio, clearBottom = box.height * ratio
      // The frame and the box never overlap, and the frame stays on the canvas.
      expect(right <= clearLeft + 1 || originY >= clearBottom - 1, label).toBe(true)
      expect(originX, label).toBeGreaterThanOrEqual(0)
      expect(bottom, label).toBeLessThanOrEqual(height + 1)
      // A screen whose side margin already holds the box keeps the whole fit.
      const whole = Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT)
      if ((width - SCREEN_WIDTH * whole) / 2 >= box.width * ratio) expect(scale, label).toBe(whole)
      // Otherwise it loses as little as it can: never less than the strip below costs.
      else expect(scale, label).toBeGreaterThanOrEqual(Math.min(width / SCREEN_WIDTH, (height - clearBottom) / SCREEN_HEIGHT) - 1e-9)
    }
  })

  it('keeps the backing store to a size a browser allows', () => {
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    const game = kitReadout(busyWorld(kitRound('meadow')))
    renderer.resize(100000, 50, 1)
    expect([surface.canvas.width, surface.canvas.height]).toEqual([8192, 4])
    renderer.resize(0, 0, 1)
    expect([surface.canvas.width, surface.canvas.height]).toEqual([1, 1])
    renderer.draw(game, 1, 0)
    renderer.resize(Number.NaN, 300, Number.NaN)
    expect([surface.canvas.width, surface.canvas.height]).toEqual([1, 300])
    renderer.resize(300, 200, -2)
    expect([surface.canvas.width, surface.canvas.height]).toEqual([300, 200])
    renderer.draw(game, 1, 0)
    expectClean(surface.recording, 'odd sizes')
  })

  it('keeps the box\'s shape when a side reaches the cap, so the frame never stretches', () => {
    const cases: [number, number, number, [number, number]][] = [
      [4800, 1000, 2, [8192, 1707]], [1000, 4800, 2, [1707, 8192]], [3000, 3000, 3, [8192, 8192]], [9000, 100, 0.5, [4500, 50]],
    ]
    for (const [cssWidth, cssHeight, ratio, backing] of cases) {
      const label = `${cssWidth}x${cssHeight}@${ratio}`
      const surface = recordingCanvas()
      new BubbleRenderer(surface.canvas).resize(cssWidth, cssHeight, ratio)
      expect([surface.canvas.width, surface.canvas.height], label).toEqual(backing)
      // The browser shows the backing in the box: one stretch for both sides, to within a pixel.
      const stretchX = (cssWidth * ratio) / surface.canvas.width
      const stretchY = (cssHeight * ratio) / surface.canvas.height
      expect(Math.abs(stretchX - stretchY) * Math.min(surface.canvas.width, surface.canvas.height), label).toBeLessThanOrEqual(stretchX)
    }
  })

  it('measures the corner box in the same lowered ratio as the backing', () => {
    // 2800x2400 at 3 is 8400 device pixels wide: both sides drop to 8192 / 2800.
    const surface = recordingCanvas(300, 150)
    const renderer = new BubbleRenderer(surface.canvas)
    const box = { width: 132, height: 56 }
    renderer.resize(2800, 2400, 3, box)
    renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 2.5, 1000)
    const ratio = 8192 / 2800
    const width = surface.canvas.width, height = surface.canvas.height
    expect([width, height]).toEqual([8192, Math.round(2400 * ratio)])
    const [scale, , , , , originY] = surface.recording.named('setTransform').map(call => call.args as number[])
      .find(args => args[0] === args[3] && args[0] > 0 && args[1] === 0 && args[2] === 0 && !(args[0] === 1 && args[4] === 0 && args[5] === 0))!
    // The frame sits under a strip exactly as tall as the box, no taller.
    const strip = Math.round(box.height * ratio)
    expect(scale).toBeCloseTo(Math.min(width / SCREEN_WIDTH, (height - strip) / SCREEN_HEIGHT), 9)
    expect(originY).toBe(Math.round(strip + (height - strip - SCREEN_HEIGHT * scale) / 2))
  })

  it('fits the canvas it was given before the first resize', () => {
    const surface = recordingCanvas(1024, 896)
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 0, 0)
    expect(surface.recording.named('setTransform').map(call => call.args)).toContainEqual([2, 0, 0, 2, 0, 0])
  })

  it('blends the margin from one world to the next as the rounds scroll', () => {
    const from = kitWorld(kitRound('meadow'))
    const to = kitWorld(kitRound('storm'))
    for (const [progress, expected] of [
      [0, lookOfWorld('meadow').margin],
      [0.5, mixColors(lookOfWorld('meadow').margin, lookOfWorld('storm').margin, 0.5)],
      [1, lookOfWorld('storm').margin],
    ] as const) {
      const surface = frameOf(kitReadout(to, { state: 'transition', transition: { progress, from, to, rise: false }, players: [] }))
      const calls = surface.recording.calls
      expect(setBefore(calls, calls.findIndex(call => call.name === 'fillRect'), 'fillStyle'), String(progress)).toBe(expected)
    }
  })

  it('scrolls the old round up as the new one rises from below', () => {
    const from = kitWorld(kitRound('meadow'))
    const to = kitWorld(kitRound('storm'))
    const surface = frameOf(kitReadout(to, { state: 'transition', transition: { progress: 0.5, from, to, rise: false }, players: [] }))
    const blits = surface.recording.named('drawImage').map(call => call.args[2])
    expect(blits).toEqual([HUD_HEIGHT - WORLD_HEIGHT / 2, HUD_HEIGHT + WORLD_HEIGHT / 2])
  })

  it('paints a round\'s scenery once, and again only when the size or the round changes', () => {
    // Each paint of a layer starts by setting its scale, and nothing else on a layer sets a transform.
    const paints = (surface: RecordingCanvas): number => surface.made.reduce((n, made) => n + made.recording.count('setTransform'), 0)
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    const definition = kitRound('orchard')
    const game = kitReadout(busyWorld(definition))
    renderer.draw(game, 0, 0)
    expect(surface.made).toHaveLength(1)
    expect(paints(surface)).toBe(1)
    const layer = surface.made[0]
    renderer.draw(game, 0.5, 0)
    renderer.draw(kitReadout(busyWorld(definition)), 1, 0) // the same round, a rebuilt world
    expect(paints(surface)).toBe(1)
    expect(surface.recording.named('drawImage').map(call => call.args[0])).toEqual([layer.canvas, layer.canvas, layer.canvas])
    renderer.resize(1024, 896, 1) // a new size
    renderer.draw(game, 1.5, 0)
    expect(paints(surface)).toBe(2)
    expect(surface.made.some(made => made.canvas.width === 1024 && made.canvas.height === 832)).toBe(true)
    renderer.resize(512, 448, 2) // the same backing size from a different pixel ratio
    renderer.draw(game, 2, 0)
    expect(paints(surface)).toBe(3)
    renderer.draw(kitReadout(busyWorld(kitRound('honeycomb'))), 2.5, 0) // a new round
    expect(paints(surface)).toBe(4)
    renderer.draw(game, 3, 0) // back to a round already painted at this size
    expect(paints(surface)).toBe(4)
  })

  it('paints the scenery straight onto the canvas when it cannot make another', () => {
    const surface = frameOf(kitReadout(busyWorld(kitRound('meadow'))), 512, 448, 1, { offscreen: false })
    expect(surface.made).toHaveLength(0)
    expect(surface.recording.count('drawImage')).toBe(0)
    expect(surface.recording.count('fill')).toBeGreaterThan(20)
    expectClean(surface.recording, 'straight')
  })

  it('draws nothing, and does not fail, without a 2D context', () => {
    const surface = recordingCanvas(512, 448, { context: false })
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    renderer.handle(EVENTS)
    renderer.update(0.1)
    expect(() => renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 0, 0)).not.toThrow()
    renderer.dispose()
  })

  it('shakes the playfield after a lost bee, and never the score bar', () => {
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    const game = kitReadout(busyWorld(kitRound('meadow')))
    renderer.handle([{ type: 'death', player: 0, x: 100, y: 380 }])
    renderer.update(1 / 60)
    renderer.draw(game, 1, 0)
    const blit = surface.recording.named('drawImage')[0]
    expect(blit.args[1] !== 0 || blit.args[2] !== HUD_HEIGHT).toBe(true)
    // The score bar starts with its band across the top, under the frame's own transform.
    const calls = surface.recording.calls
    const band = calls.findIndex(call => call.name === 'fillRect' && call.args.join() === [0, 0, SCREEN_WIDTH, HUD_HEIGHT].join())
    expect(band).toBeGreaterThan(0)
    let transform: readonly unknown[] = []
    for (let i = band - 1; i >= 0; i--) {
      if (calls[i].name === 'setTransform') {
        transform = calls[i].args
        break
      }
    }
    expect(transform).toEqual([1, 0, 0, 1, 0, 0])
    // Once settled, the scenery sits still again.
    for (let i = 0; i < 120; i++) renderer.update(1 / 60)
    surface.recording.forget()
    renderer.draw(game, 3, 0)
    expect(surface.recording.named('drawImage')[0].args.slice(1)).toEqual([0, HUD_HEIGHT])
  })

  it('shows the effects it was handed until they are done', () => {
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    const game = kitReadout(busyWorld(kitRound('meadow')))
    renderer.handle([{ type: 'defeat', kind: 'ant', chain: 1, score: 600, player: 0, shielded: false, factor: 1, x: 120, y: 200 }])
    renderer.draw(game, 1, 0)
    expect(surface.recording.texts()).toContain('+600')
    for (let i = 0; i < 180; i++) renderer.update(1 / 60)
    surface.recording.forget()
    renderer.draw(game, 4, 0)
    expect(surface.recording.texts()).not.toContain('+600')
  })

  it('shows the best score kept, or a bee\'s if it is higher', () => {
    const world: World = busyWorld(kitRound('meadow'))
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    renderer.draw(kitReadout(world), 1, 999999)
    expect(surface.recording.texts()).toContain('BEST 999,999')
    surface.recording.forget()
    renderer.draw(kitReadout(world), 1, 10)
    expect(surface.recording.texts()).toContain('BEST 48,210')
  })

  it('draws a one-screen round as it always has, whatever its view says', () => {
    // The smoke's wisps roll dice; hold them still so two frames can be compared.
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    for (const [w, h, ratio] of [[512, 448, 1], [700, 400, 2]] as const) {
      const world = busyWorld(kitRound('storm'))
      const before = frameOf(kitReadout(world), w, h, ratio)
      world.viewTop = 150
      const after = frameOf(kitReadout(world), w, h, ratio)
      expect(plain(after.recording.calls), `${w}x${h}`).toBe(plain(before.recording.calls))
      // One layer, copied whole to the playfield's corner.
      expect(after.recording.named('drawImage').map(call => call.args.length)).toEqual([3])
    }
    vi.restoreAllMocks()
  })

  it('draws a tall round at its view: the backdrop fixed to the screen, the blocks from the view\'s top down', () => {
    for (const [w, h, ratio] of [[512, 448, 1], [700, 400, 2], [333, 777, 1.5]] as const) {
      const label = `${w}x${h}@${ratio}`
      const surface = frameOf(kitReadout(tallWorld(200)), w, h, ratio)
      expectClean(surface.recording, label)
      const width = Math.round(w * ratio)
      const height = Math.round(h * ratio)
      const scale = Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT)
      const x = Math.round((width - SCREEN_WIDTH * scale) / 2)
      const y = Math.round(Math.round((height - SCREEN_HEIGHT * scale) / 2) + HUD_HEIGHT * scale)
      const [backdrop, blocks] = surface.recording.named('drawImage').map(call => call.args)
      expect(backdrop.slice(1), label).toEqual([x, y])
      const shift = Math.round(200 * scale)
      const layer = blocks[0] as HTMLCanvasElement
      expect(blocks.slice(1), label).toEqual([0, shift, layer.width, WORLD_HEIGHT * scale, x, y, layer.width, WORLD_HEIGHT * scale])
      expect(layer.height, label).toBe(Math.ceil(MAX_ROUND_ROWS * TILE * scale))
      // The two layers are the round's backdrop (one screen) and its blocks (every row).
      expect((backdrop[0] as HTMLCanvasElement).height, label).toBe(Math.ceil(WORLD_HEIGHT * scale))
    }
  })

  it('keeps the view on whole device pixels, and never past the round\'s bottom', () => {
    const surface = frameOf(kitReadout(tallWorld(123.456)), 700, 400, 2)
    const scale = Math.min(1400 / SCREEN_WIDTH, 800 / SCREEN_HEIGHT)
    expect(surface.recording.named('drawImage')[1].args[2]).toBe(Math.round(123.456 * scale))
    const deep = frameOf(kitReadout(tallWorld(TRAVEL + 50)), 700, 400, 2)
    const [, , top, , tall] = deep.recording.named('drawImage')[1].args as number[]
    expect(top).toBe(Math.floor(TRAVEL * scale))
    expect(top + tall).toBeLessThanOrEqual((deep.recording.named('drawImage')[1].args[0] as HTMLCanvasElement).height)
  })

  it('points at a bee the view has lost, in its colour, on the edge it left by', () => {
    const arrows = (world: World): [number, number, unknown][] => {
      const calls = frameOf(kitReadout(world)).recording.calls
      const found: [number, number, unknown][] = []
      calls.forEach((call, i) => {
        if (call.name !== 'moveTo' || (call.args[1] !== 3 && call.args[1] !== WORLD_HEIGHT - 3)) return
        const fill = calls.slice(i).find(later => later.name === '=fillStyle')
        found.push([call.args[0] as number, call.args[1] as number, fill?.args[0]])
      })
      return found
    }
    const world = tallWorld(400)
    world.players[0].body.y = 1000 // under the view
    world.players[1].body.y = 300 - world.players[1].body.h // just over it
    world.players[1].body.x = -5
    expect(arrows(world)).toEqual([[160, WORLD_HEIGHT - 3, BEE_TEXT_COLORS[0]], [12, 3, BEE_TEXT_COLORS[1]]])
    // A bee only partly over the edge still shows: no arrow for it.
    world.players[1].body.y = 400 - world.players[1].body.h / 2
    expect(arrows(world)).toEqual([[160, WORLD_HEIGHT - 3, BEE_TEXT_COLORS[0]]])
    // A bee in view, or one not in play, gets none.
    world.players[0].body.y = 600
    world.players[1].phase = 'dying'
    expect(arrows(world)).toEqual([])
    // Nor does a bee dropping through a pit in a one-screen round, over the top for a moment.
    const flat = busyWorld(kitRound('meadow'))
    flat.players[0].body.y = -40
    expect(arrows(flat)).toEqual([])
  })

  it('starts a flight\'s flutter and a glide\'s petal at the bee, in the frame drawn after the event', () => {
    const frame = (events: GameEvent[]): RecordingCanvas => {
      const world = kitWorld(kitRound('meadow'))
      world.players.push(kitBee(0, 200, 300))
      const surface = recordingCanvas()
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(512, 448, 1)
      renderer.handle(events)
      renderer.draw(kitReadout(world), 1, 0)
      return surface
    }
    const bee = kitBee(0, 200, 300)
    const wingHeight = bee.body.y + bee.body.h * 0.45
    const puffs = frame([{ type: 'fly', player: 0 }]).recording.named('arc')
      .filter(call => call.args[1] === wingHeight && Math.abs((call.args[0] as number) - 200) <= 9)
    expect(puffs).toHaveLength(5)
    expect(frame([]).recording.named('arc').filter(call => call.args[1] === wingHeight)).toHaveLength(0)
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      expect(plain(frame([{ type: 'glide', player: 0 }]).recording.calls)).not.toBe(plain(frame([]).recording.calls))
    } finally {
      random.mockRestore()
    }
  })

  it('flicks the tail of the bee that shot its stinger in the frame drawn after it, and draws it as before once the flick is over', () => {
    /** For each bee drawn, the turn given to its stinger (0: at rest). */
    const stingers = (surface: RecordingCanvas): number[] => {
      const calls = surface.recording.calls
      const turns: number[] = []
      calls.forEach((call, at) => {
        if (call.name !== 'moveTo' || call.args[0] !== -9.4 || call.args[1] !== -12.4) return
        let turn = 0
        for (let i = at - 1; i >= Math.max(0, at - 4); i--) if (calls[i].name === 'rotate') turn = calls[i].args[0] as number
        turns.push(turn)
      })
      return turns
    }
    const world = kitWorld(kitRound('meadow'))
    world.players.push(kitBee(0, 120, 400), kitBee(1, 380, 400, { facing: -1 }))
    const game = kitReadout(world)
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const surface = recordingCanvas()
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(512, 448, 1)
      const quiet = recordingCanvas()
      const unshot = new BubbleRenderer(quiet.canvas)
      unshot.resize(512, 448, 1)
      unshot.draw(game, 1, 0)
      expect(stingers(quiet)).toEqual([0, 0])

      // Bee 1 shoots: only its tail flicks, in the very next frame.
      renderer.handle([{ type: 'special', special: 'stinger', player: 1, x: 380, y: 387 }])
      renderer.update(1 / 60)
      renderer.draw(game, 1, 0)
      const [still, flicked] = stingers(surface)
      expect(still).toBe(0)
      expect(flicked).toBeGreaterThan(0.5)
      // Easing back while it lasts.
      surface.recording.forget()
      renderer.update(0.08)
      renderer.draw(game, 1, 0)
      expect(stingers(surface)[1]).toBeGreaterThan(0)
      expect(stingers(surface)[1]).toBeLessThan(flicked)
      // Over in a sixth of a second; once the puff is gone too, the frame is as if it never fired.
      surface.recording.forget()
      renderer.update(0.08)
      renderer.draw(game, 1, 0)
      expect(stingers(surface)).toEqual([0, 0])
      for (let i = 0; i < 60; i++) renderer.update(1 / 60)
      surface.recording.forget()
      quiet.recording.forget()
      renderer.draw(game, 1, 0)
      unshot.draw(game, 1, 0)
      expect(plain(surface.recording.calls)).toBe(plain(quiet.recording.calls))
    } finally {
      random.mockRestore()
    }
  })

  it('flares the wax shield of the bee that beat a pest in it in the frame drawn after, and draws it as before once the flare is over', () => {
    const SHIELD_WAX = 'rgba(255, 210, 84, 0.2)'
    const WARM_WAX = 'rgba(255, 214, 92, 0.5)'
    /** For each shield drawn, in the order the bees are drawn: is it flaring? */
    const flares = (surface: RecordingCanvas): boolean[] => {
      const calls = surface.recording.calls
      const shields = calls.flatMap((call, at) => (call.name === '=fillStyle' && call.args[0] === SHIELD_WAX ? [at] : []))
      return shields.map((at, i) => calls.slice(at, shields[i + 1]).some(call => call.name === '=fillStyle' && call.args[0] === WARM_WAX))
    }
    const shielded = { shield: 6 }
    const world = kitWorld(kitRound('meadow'))
    world.players.push(kitBee(0, 120, 400, shielded), kitBee(1, 380, 400, { facing: -1, ...shielded }))
    const game = kitReadout(world)
    const defeat = (player: PlayerSlot | -1, isShielded: boolean): GameEvent =>
      ({ type: 'defeat', kind: 'ant', chain: 1, score: 500, player, shielded: isShielded, factor: 1, x: 250, y: 380 })
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const surface = recordingCanvas()
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(512, 448, 1)
      const quiet = recordingCanvas()
      const unflared = new BubbleRenderer(quiet.canvas)
      unflared.resize(512, 448, 1)
      unflared.draw(game, 1, 0)
      expect(flares(quiet)).toEqual([false, false])

      // A plain defeat, and one for no bee, flare nothing.
      renderer.handle([defeat(0, false), defeat(-1, true)])
      renderer.update(1 / 60)
      renderer.draw(game, 1, 0)
      expect(flares(surface)).toEqual([false, false])
      // Bee 1 beats one in its shield: only its shield flares, in the very next frame.
      surface.recording.forget()
      renderer.handle([defeat(1, true)])
      renderer.update(1 / 60)
      renderer.draw(game, 1, 0)
      expect(flares(surface)).toEqual([false, true])
      // Over within half a second; once the stars are gone too, the frame is as if it never happened.
      surface.recording.forget()
      for (let i = 0; i < 27; i++) renderer.update(1 / 60)
      renderer.draw(game, 1, 0)
      expect(flares(surface)).toEqual([false, false])
      for (let i = 0; i < 300; i++) renderer.update(1 / 60)
      for (let i = 0; i < 300; i++) unflared.update(1 / 60)
      surface.recording.forget()
      quiet.recording.forget()
      renderer.draw(game, 1, 0)
      unflared.draw(game, 1, 0)
      expect(plain(surface.recording.calls)).toBe(plain(quiet.recording.calls))
    } finally {
      random.mockRestore()
    }
  })

  it('puts what happened in a tall round where it happened, moved up by the view', () => {
    const popupY = (viewTop: number): number => {
      const surface = recordingCanvas()
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(512, 448, 1)
      renderer.handle([{ type: 'defeat', kind: 'ant', chain: 1, score: 600, player: 0, shielded: false, factor: 1, x: 200, y: 500 }])
      renderer.draw(kitReadout(tallWorld(viewTop)), 1, 0)
      const calls = surface.recording.calls
      const text = calls.findIndex(call => call.name === 'fillText' && call.args[0] === '+600')
      expect(text).toBeGreaterThan(-1)
      for (let i = text - 1; i >= 0; i--) if (calls[i].name === 'translate') return calls[i].args[1] as number
      return Number.NaN
    }
    expect(popupY(0) - popupY(200)).toBeCloseTo(200, 9)
  })

  it('keeps both rounds\' layers while one tall round scrolls in after another, painting each once', () => {
    const paints = (surface: RecordingCanvas): number => surface.made.reduce((n, made) => n + made.recording.count('setTransform'), 0)
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    const from = tallWorld(TRAVEL)
    const to = busyWorld(kitTallRound('night-garden'))
    for (const [time, progress] of [[0, 0.2], [0.5, 0.5], [1, 0.8]] as const) {
      renderer.draw(kitReadout(to, { state: 'transition', transition: { progress, from, to, rise: false }, players: [] }), time, 0)
      // A backdrop and the blocks for each round.
      expect(paints(surface), `at ${progress}`).toBe(4)
    }
  })

  it('slides a tall round away at its own view, and the next one in at its own', () => {
    const leaving = tallWorld(600)
    const arriving = busyWorld(kitRound('honeycomb'))
    const surface = frameOf(kitReadout(arriving, { state: 'transition', transition: { progress: 0.5, from: leaving, to: arriving, rise: false }, players: [] }))
    const blits = surface.recording.named('drawImage').map(call => call.args.slice(1))
    expect(blits).toEqual([
      [0, HUD_HEIGHT - WORLD_HEIGHT / 2],
      [0, 600, WORLD_WIDTH, WORLD_HEIGHT, 0, HUD_HEIGHT - WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT],
      [0, HUD_HEIGHT + WORLD_HEIGHT / 2],
    ])
  })

  it('paints a tall round straight, at its view, when it cannot make a canvas', () => {
    const surface = frameOf(kitReadout(tallWorld(300)), 512, 448, 1, { offscreen: false })
    expect(surface.made).toHaveLength(0)
    expect(surface.recording.count('drawImage')).toBe(0)
    expectClean(surface.recording, 'straight')
    // The backdrop at the screen's place, the blocks moved up by the view, then back.
    const transforms = surface.recording.named('setTransform').map(call => call.args)
    const at = transforms.findIndex(args => args.join() === [1, 0, 0, 1, 0, HUD_HEIGHT - 300].join())
    expect(transforms[at - 1]).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT])
    expect(transforms[at + 1]).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT])
    expect(surface.recording.count('fill')).toBeGreaterThan(20)
  })

  it('draws the round\'s raindrops where the game holds them, and its wind, over the scene', () => {
    const world = tallWorld(500, { kind: 'storm', gust: 'blow', gustTime: 1, drops: [{ id: 1, x: 120, y: 640 }] })
    const surface = frameOf(kitReadout(world))
    expectClean(surface.recording, 'storm')
    const calls = surface.recording.calls
    const drop = calls.findIndex(call => call.name === 'arc' && call.args[0] === 120 && call.args[1] === 640 - 500 - 2.4)
    expect(drop).toBeGreaterThan(-1)
    // Over the scene, under the screen's own transform, not the view's.
    let transform: readonly unknown[] = []
    for (let i = drop - 1; i >= 0; i--) {
      if (calls[i].name === 'setTransform') {
        transform = calls[i].args
        break
      }
    }
    expect(transform).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT])
    // Calm between gusts adds nothing to a round with no weather.
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const calm = busyWorld(kitRound('meadow'))
      const before = plain(frameOf(kitReadout(calm)).recording.calls)
      Object.assign(calm.weather, { kind: 'gusts', gust: 'calm', gustTime: 3 })
      expect(plain(frameOf(kitReadout(calm)).recording.calls)).toBe(before)
    } finally {
      random.mockRestore()
    }
  })

  it('lets its scenery canvases go when it is disposed', () => {
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 0, 0)
    renderer.draw(kitReadout(busyWorld(kitRound('storm'))), 0, 0)
    expect(surface.made).toHaveLength(2)
    renderer.dispose()
    for (const layer of surface.made) expect([layer.canvas.width, layer.canvas.height]).toEqual([0, 0])
    // Drawn again after dispose (the overlay reopened), it makes its scenery afresh.
    renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 0, 0)
    expect(surface.made).toHaveLength(3)
    expectClean(surface.recording, 'after dispose')
  })
})

describe('a point on the canvas', () => {
  const SIZES: [number, number][] = [[512, 448], [1024, 600], [390, 844]]
  const RATIOS = [1, 2]

  it('maps a CSS pixel to the frame through the transform the frame is drawn with', () => {
    for (const [cssWidth, cssHeight] of SIZES) {
      for (const ratio of RATIOS) {
        const label = `${cssWidth}x${cssHeight}@${ratio}`
        const surface = recordingCanvas(300, 150)
        const renderer = new BubbleRenderer(surface.canvas)
        renderer.resize(cssWidth, cssHeight, ratio)
        renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 2.5, 1000)
        // The frame's transform, as the fit test reads it, and drawn so.
        const width = Math.round(cssWidth * ratio)
        const height = Math.round(cssHeight * ratio)
        const scale = Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT)
        const originX = Math.round((width - SCREEN_WIDTH * scale) / 2)
        const originY = Math.round((height - SCREEN_HEIGHT * scale) / 2)
        expect(surface.recording.named('setTransform').map(call => call.args), label).toContainEqual([scale, 0, 0, scale, originX, originY])
        for (const [x, y] of [[0, 0], [SCREEN_WIDTH, SCREEN_HEIGHT], [123.5, 301.25], [SCREEN_WIDTH / 2, HUD_HEIGHT]]) {
          // The device pixel the frame point is drawn at, back in CSS pixels.
          const cssX = (originX + x * scale) / ratio
          const cssY = (originY + y * scale) / ratio
          const back = renderer.framePointAt(cssX, cssY)
          expect(back.x, `${label} x ${x}`).toBeCloseTo(x, 9)
          expect(back.y, `${label} y ${y}`).toBeCloseTo(y, 9)
        }
      }
    }
  })

  it('maps the playfield to the round, its corners and middle, and nothing outside it', () => {
    for (const [cssWidth, cssHeight] of SIZES) {
      for (const ratio of RATIOS) {
        const label = `${cssWidth}x${cssHeight}@${ratio}`
        const surface = recordingCanvas(300, 150)
        const renderer = new BubbleRenderer(surface.canvas)
        renderer.resize(cssWidth, cssHeight, ratio)
        renderer.draw(kitReadout(busyWorld(kitRound('meadow'))), 2.5, 1000)
        // The CSS pixel of a frame point, read back through framePointAt's inverse.
        const origin = renderer.framePointAt(0, 0)
        const unit = renderer.framePointAt(1, 1)
        const cssOf = (x: number, y: number): [number, number] => [(x - origin.x) / (unit.x - origin.x), (y - origin.y) / (unit.y - origin.y)]
        const near = 0.25
        for (const [x, y] of [[near, near], [WORLD_WIDTH - near, near], [near, WORLD_HEIGHT - near], [WORLD_WIDTH - near, WORLD_HEIGHT - near], [WORLD_WIDTH / 2, WORLD_HEIGHT / 2]]) {
          const point = renderer.worldPointAt(...cssOf(x, y + HUD_HEIGHT))
          expect(point, `${label} ${x},${y}`).not.toBeNull()
          expect(point?.x, `${label} ${x},${y}`).toBeCloseTo(x, 6)
          expect(point?.y, `${label} ${x},${y}`).toBeCloseTo(y, 6)
        }
        for (const [x, y] of [[-1, 10], [WORLD_WIDTH + 1, 10], [10, -1], [10, WORLD_HEIGHT + 1], [10, -HUD_HEIGHT / 2]]) {
          expect(renderer.worldPointAt(...cssOf(x, y + HUD_HEIGHT)), `${label} ${x},${y}`).toBeNull()
        }
      }
    }
  })

  it('moves the point down a tall round by the view drawn last', () => {
    const surface = recordingCanvas(300, 150)
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(SCREEN_WIDTH, SCREEN_HEIGHT, 1)
    renderer.draw(kitReadout(tallWorld(TRAVEL)), 2.5, 1000)
    const point = renderer.worldPointAt(100, HUD_HEIGHT + 50)
    expect(point?.x).toBeCloseTo(100, 9)
    expect(point?.y).toBeCloseTo(50 + TRAVEL, 0)
    renderer.draw(kitReadout(tallWorld(0)), 2.6, 1000)
    expect(renderer.worldPointAt(100, HUD_HEIGHT + 50)?.y).toBeCloseTo(50, 9)
  })
})
