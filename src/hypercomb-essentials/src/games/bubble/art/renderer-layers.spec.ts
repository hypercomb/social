// games/bubble/art/renderer-layers.spec.ts
//
// The playfield's layers, back to front. The sprites are stood in for by
// stubs that only say what they were asked to draw (in a list, and as a
// `sprite` call in the canvas's log, so a spec can see the transform each was
// drawn under), so the order is the renderer's and nothing else's.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { arenaMaze } from '../engine/arena.test.js'
import { aimStingers } from '../engine/compass.js'
import { BUBBLE_RADIUS, FLOURISH_HOLD, FLOURISH_OUT, FLOURISH_ZOOM, HUD_HEIGHT, WORLD_HEIGHT } from '../engine/constants.js'
import type { Box, ClimbState, PlayerState, World } from '../engine/types.js'
import { createWorld, escapeTimeOf, trapTimeOf, wouldStageOf } from '../engine/world.js'
import { BubbleEffects } from './effects.js'
import { MAX_ROUND_ROWS } from '../rounds/round-format.js'
import { BubbleRenderer } from './renderer.js'
import {
  kitBee, kitBubble, kitFlood, kitMoth, kitPest, kitPower, kitReadout, kitRound, kitShot, kitSmoke, kitTallRound, kitTrap,
  kitTreat, kitWorld, recordingCanvas,
} from './scene-kit.test.js'
import type { CanvasCall, KitReadout, RecordingCanvas } from './scene-kit.test.js'
import { MAX_BACKING, sceneLayerScale } from './terrain-art.js'

const drawn = vi.hoisted(() => [] as string[])
/** Each pest drawn and the nap it was handed (undefined: the sprite's own default). */
const naps = vi.hoisted(() => [] as [number, number | undefined][])
/** Each item drawn and the stage its glint was handed; each compass lock's box and bee. */
const stages = vi.hoisted(() => [] as [number, number | undefined][])
const locks = vi.hoisted(() => [] as [number, number, number, number, number][])

/** Note a sprite in the list and in the canvas's own log. */
const mark = vi.hoisted(() => (ctx: unknown, name: string): void => {
  drawn.push(name)
  ;(ctx as { sprite(name: string): void }).sprite(name)
})

vi.mock('./bee-sprite.js', () => ({
  drawBee: (ctx: unknown, bee: { slot: number; phase: string }) => mark(ctx, `bee ${bee.slot}`),
  drawBeeIcon: () => undefined,
}))
vi.mock('./enemy-sprites.js', () => ({
  drawEnemy: (ctx: unknown, pest: { id: number }, _time: number, escape?: number) => {
    naps.push([pest.id, escape])
    mark(ctx, `pest ${pest.id}`)
  },
  drawStirGlow: (ctx: unknown, pest: { id: number }, stir: number) => mark(ctx, `stir ${pest.id} ${stir}`),
  drawEnemyPortrait: () => undefined,
}))
vi.mock('./bubble-sprite.js', () => ({
  drawBubble: (ctx: unknown, bubble: { id: number }) => mark(ctx, `bubble ${bubble.id}`),
  drawBubbleShell: () => undefined,
}))
vi.mock('./item-sprites.js', () => ({
  drawItem: (ctx: unknown, item: { id: number }, _time: number, wouldStage?: number) => {
    stages.push([item.id, wouldStage])
    mark(ctx, `item ${item.id}`)
  },
  drawCompassLock: (ctx: unknown, x: number, y: number, w: number, h: number, slot: number) => {
    locks.push([x, y, w, h, slot])
    mark(ctx, `lock ${slot}`)
  },
  drawFlood: (ctx: unknown, flood: { id: number }) => mark(ctx, `flood ${flood.id}`),
  drawProjectile: (ctx: unknown, shot: { id: number }) => mark(ctx, `shot ${shot.id}`),
  drawTreatIcon: () => undefined,
  drawPowerIcon: () => undefined,
}))
vi.mock('./boss-sprite.js', () => ({
  drawBoss: (ctx: unknown) => mark(ctx, 'boss'),
}))
vi.mock('./chaser-sprite.js', () => ({
  drawChaser: (ctx: unknown, smoke: { id: number }) => mark(ctx, `smoke ${smoke.id}`),
}))
vi.mock('./climb-sprites.js', () => ({
  drawClimbBack: (ctx: unknown) => mark(ctx, 'climb back'),
  drawClimbFront: (ctx: unknown) => mark(ctx, 'climb front'),
  drawClimbIcon: (ctx: unknown, kind: string, x: number, y: number) => mark(ctx, `icon ${kind} ${x} ${y}`),
}))
// The sky's motion only says it was drawn (in the canvas's log), so a spec can see where.
vi.mock('./terrain-art.js', async importOriginal => ({
  ...await importOriginal<typeof import('./terrain-art.js')>(),
  drawWorldAmbience: (ctx: unknown, world: string) => (ctx as { ambience(world: string): void }).ambience(world),
}))

beforeEach(() => {
  drawn.length = 0
  naps.length = 0
  stages.length = 0
  locks.length = 0
})

function draw(world: World, over: KitReadout = {}, size: readonly [number, number, number] = [512, 448, 1]): RecordingCanvas {
  const surface = recordingCanvas()
  const renderer = new BubbleRenderer(surface.canvas)
  renderer.resize(...size)
  renderer.draw(kitReadout(world, over), 1, 0)
  expect(surface.recording.depth).toBe(0)
  expect(surface.recording.underflow).toBe(false)
  return surface
}

/** The transform each sprite was drawn under, by name. */
function spriteTransforms(calls: readonly CanvasCall[]): Map<string, readonly unknown[]> {
  const under = new Map<string, readonly unknown[]>()
  let transform: readonly unknown[] = []
  for (const call of calls) {
    if (call.name === 'setTransform') transform = call.args
    if (call.name === 'sprite') under.set(String(call.args[0]), transform)
  }
  return under
}

/** A tall round in play, the view `viewTop` down it, with a bee, a pest, an item and a bubble in it. */
function tallWorld(viewTop: number): World {
  const world = kitWorld(kitTallRound('meadow'))
  world.viewTop = viewTop
  world.players.push(kitBee(0, 160, viewTop + 300))
  world.enemies.push(kitPest('ant', 300, viewTop + 200))
  world.items.push(kitTreat('berry', 100, viewTop + 380))
  world.bubbles.push(kitBubble(250, viewTop + 100))
  return world
}

describe('the playfield\'s layers', () => {
  it('go back to front: items, floods, free pests, bees, each caught pest under its bubble, other bubbles, shots, the moth, the smoke', () => {
    const world = kitWorld(kitRound('meadow'))
    const item = kitTreat('berry', 100, 400)
    const power = kitPower('mint', 140, 400)
    const flood = kitFlood(200, 400)
    const walker = kitPest('ant', 60, 400)
    world.items.push(item, power)
    world.floods.push(flood)
    world.enemies.push(walker)
    const first = kitTrap(world, 'wasp', 250, 120)
    const plain = kitBubble(300, 80)
    world.bubbles.push(plain)
    const flier = kitPest('moth', 300, 300)
    world.enemies.push(flier)
    const second = kitTrap(world, 'beetle', 380, 140)
    const letter = kitBubble(330, 90, { type: 'letter', letter: 3 })
    world.bubbles.push(letter)
    const shot = kitShot('stinger', 330, 300, -150)
    world.projectiles.push(shot)
    world.boss = kitMoth(256, 150)
    const smoke = kitSmoke(60, 60)
    world.chasers.push(smoke)
    world.players.push(kitBee(0, 160, 400), kitBee(1, 420, 400))

    draw(world)
    expect(drawn).toEqual([
      `item ${item.id}`, `item ${power.id}`,
      `flood ${flood.id}`,
      `pest ${walker.id}`, `pest ${flier.id}`,
      'bee 0', 'bee 1',
      `pest ${first.pest.id}`, `bubble ${first.bubble.id}`,
      `pest ${second.pest.id}`, `bubble ${second.bubble.id}`,
      `bubble ${plain.id}`, `bubble ${letter.id}`,
      `shot ${shot.id}`,
      'boss',
      `smoke ${smoke.id}`,
    ])
  })

  it('draw a caught pest whose bubble has gone with the free pests, and an empty catch bubble on its own', () => {
    const world = kitWorld(kitRound('pond'))
    const loose = kitPest('ant', 100, 400, { phase: 'trapped' })
    world.enemies.push(loose)
    const hollow = kitBubble(200, 200, { type: 'enemy', enemyId: 999999 })
    world.bubbles.push(hollow)
    world.players.push(kitBee(0, 300, 400))
    draw(world)
    expect(drawn).toEqual([`pest ${loose.id}`, 'bee 0', `bubble ${hollow.id}`])
  })

  it('draw each round once while they scroll, and the bees once, over both', () => {
    const from = kitWorld(kitRound('greenhouse'))
    const to = kitWorld(kitRound('night-garden'))
    const oldTreat = kitTreat('pear', 100, 400)
    const oldPest = kitPest('hopper', 200, 400)
    from.items.push(oldTreat)
    from.enemies.push(oldPest)
    const newPest = kitPest('spider', 300, 100, { phase: 'entering' })
    to.enemies.push(newPest)
    const bees = [kitBee(0, 150, 300, { phase: 'carried' }), kitBee(1, 350, 260, { phase: 'carried' })]
    // The game hands the same bees to both rounds; they must still be drawn once.
    from.players.push(...bees)
    to.players.push(...bees)
    draw(to, { state: 'transition', transition: { progress: 0.4, from, to, rise: false }, players: bees })
    expect(drawn).toEqual([`item ${oldTreat.id}`, `pest ${oldPest.id}`, `pest ${newPest.id}`, 'bee 0', 'bee 1'])
  })

  it('draw the bees that are out too, for their sprite to decide', () => {
    const world = kitWorld(kitRound('storm'))
    world.players.push(kitBee(0, 100, 400, { phase: 'out', lives: 0 }), kitBee(1, 300, 400))
    draw(world, { state: 'gameover', continueTime: 4 })
    expect(drawn).toEqual(['bee 0', 'bee 1'])
  })

  it('move a tall round\'s things up with its view, and leave the sky\'s motion on the screen', () => {
    const top = 200
    const surface = draw(tallWorld(top))
    const calls = surface.recording.calls
    const under = spriteTransforms(calls)
    expect(under.size).toBe(4)
    for (const [name, transform] of under) expect(transform, name).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT - top])
    // After the scenery, the ambience goes on at the screen's place, then the view moves.
    const blit = calls.findIndex(call => call.name === 'drawImage' && call.args.length === 9)
    expect(blit).toBeGreaterThan(-1)
    const after = calls.slice(blit).filter(call => call.name === 'setTransform').map(call => call.args)
    expect(after.slice(0, 2)).toEqual([[1, 0, 0, 1, 0, HUD_HEIGHT], [1, 0, 0, 1, 0, HUD_HEIGHT - top]])
    const ambience = calls.findIndex(call => call.name === 'ambience')
    expect(ambience).toBeGreaterThan(blit)
    const transform = calls.slice(0, ambience).filter(call => call.name === 'setTransform').at(-1)
    expect(transform?.args).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT])
  })

  it('move nothing while a tall round\'s view is at its top, and nothing in a one-screen round whatever its view says', () => {
    for (const world of [tallWorld(0), kitWorld(kitRound('pond'))]) {
      world.players.push(kitBee(1, 300, 380))
      const label = `${world.terrain.height}`
      const under = spriteTransforms(draw(world).recording.calls)
      expect(under.size, label).toBeGreaterThan(0)
      for (const [name, transform] of under) expect(transform, `${label}: ${name}`).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT])
    }
    const flat = kitWorld(kitRound('pond'))
    flat.players.push(kitBee(0, 300, 380))
    // Compared by what was drawn (each frame has its own scenery canvas).
    const plain = (calls: readonly CanvasCall[]): string =>
      JSON.stringify(calls.map(call => [call.name, call.args.map(arg => (typeof arg === 'object' ? typeof arg : arg))]))
    const before = plain(draw(flat).recording.calls)
    flat.viewTop = 150
    expect(plain(draw(flat).recording.calls)).toBe(before)
  })

  it('carry the bees over a transition in the units of the round they arrive in', () => {
    const from = kitWorld(kitRound('greenhouse'))
    const to = kitWorld(kitTallRound('night-garden'))
    to.viewTop = MAX_ROUND_ROWS * 16 - WORLD_HEIGHT
    const bees = [kitBee(0, 150, to.viewTop + 300, { phase: 'carried' }), kitBee(1, 350, to.viewTop + 260, { phase: 'carried' })]
    const under = spriteTransforms(draw(to, { state: 'transition', transition: { progress: 0.4, from, to, rise: false }, players: bees }).recording.calls)
    expect(under.get('bee 0')).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT - to.viewTop])
    expect(under.get('bee 1')).toEqual([1, 0, 0, 1, 0, HUD_HEIGHT - to.viewTop])
  })

  it('keep a 78-row round\'s layer within MAX_BACKING at a high device pixel ratio, stretched back to the screen', () => {
    // 4096 x 3584 at 2 is a backing of 8192 x 7168: 16 device pixels to a unit.
    const surface = draw(tallWorld(300), {}, [4096, 3584, 2])
    expect([surface.canvas.width, surface.canvas.height]).toEqual([8192, 7168])
    expect(surface.made.length).toBeGreaterThanOrEqual(2)
    for (const layer of surface.made) {
      expect(layer.canvas.width).toBeLessThanOrEqual(MAX_BACKING)
      expect(layer.canvas.height).toBeLessThanOrEqual(MAX_BACKING)
    }
    const blocks = surface.recording.named('drawImage').find(call => call.args.length === 9)!
    const painted = sceneLayerScale(MAX_ROUND_ROWS * 16, 16)
    expect(painted).toBeLessThan(16)
    const [, sx, sy, sw, sh, , , dw, dh] = blocks.args as number[]
    expect(sx).toBe(0)
    expect(sy).toBeCloseTo((300 * 16) * (painted / 16), 6)
    expect(sh).toBeCloseTo(WORLD_HEIGHT * painted, 6)
    expect(dh).toBeCloseTo(WORLD_HEIGHT * 16, 6)
    expect(dw).toBeCloseTo(sw * (16 / painted), 6)
  })

  it('put the stir\'s rim under each loose or stunned pest while the round is stirred, and none while it is calm', () => {
    const world = kitWorld(kitRound('meadow'))
    const walker = kitPest('ant', 60, 400)
    const dazed = kitPest('beetle', 140, 400, { phase: 'stunned' })
    const arriving = kitPest('spider', 220, 100, { phase: 'entering' })
    const loose = kitPest('hopper', 300, 400, { phase: 'trapped' })
    world.enemies.push(walker, dazed, arriving, loose)
    const caught = kitTrap(world, 'wasp', 380, 140)
    world.players.push(kitBee(0, 450, 400))
    world.stir = 2
    draw(world)
    expect(drawn).toEqual([
      `stir ${walker.id} 2`, `pest ${walker.id}`,
      `stir ${dazed.id} 2`, `pest ${dazed.id}`,
      `pest ${arriving.id}`, `pest ${loose.id}`,
      'bee 0',
      `pest ${caught.pest.id}`, `bubble ${caught.bubble.id}`,
    ])
    drawn.length = 0
    world.stir = 0
    draw(world)
    expect(drawn.filter(name => name.startsWith('stir'))).toEqual([])
  })

  it('draw a caught pest with its own bubble\'s nap, and one whose bubble has gone with the nap of the moment', () => {
    const world = kitWorld(kitRound('pond'))
    const caught = kitTrap(world, 'wasp', 250, 120)
    caught.bubble.escapeAt = 5.5
    const loose = kitPest('ant', 100, 400, { phase: 'trapped' })
    world.enemies.push(loose)
    world.stir = 3
    draw(world)
    const stirred = trapTimeOf(world, 'ant')
    // The stir cuts the nap, so the loose pest's is not the sprite's calm default.
    expect(stirred).toBeLessThan(escapeTimeOf('ant'))
    expect(naps).toEqual([[loose.id, stirred], [caught.pest.id, 5.5]])
    naps.length = 0
    world.stir = 0
    draw(world)
    expect(naps).toEqual([[loose.id, escapeTimeOf('ant')], [caught.pest.id, 5.5]])
  })

  it('let the title\'s pests wander with no bees in the round', () => {
    const world = kitWorld(kitRound('meadow'))
    const pest = kitPest('ant', 100, 400)
    world.enemies.push(pest)
    draw(world, { state: 'ready', players: [], playerCount: 0 })
    // The round's pest, then the title's own two bees riding their bubbles.
    expect(drawn).toEqual([`pest ${pest.id}`, 'bee 0', 'bee 1'])
  })
})

// ── wave 3: prizes, the compass, climbs, the maze, the rise, the flourish ─

/** A goal climb's state, by hand: a door at the top of the round, two keys, no levers. */
function handClimb(world: World, door: Box, keys: readonly Box[]): ClimbState {
  return {
    goal: 'keys', door, doorOpen: false, keys, keysTaken: keys.map(() => false), levers: [], leversPulled: [],
    bandsOpen: [], bandOpenedAt: [], tide: world.terrain.height + 100, jar: null, footholds: [null, null], entered: -1, tideWarned: false,
  }
}

describe('wave 3\'s layers', () => {
  it('draw every item before every flood, pest, bee, bubble, shot, boss and puff of smoke, with the maze gate just after the items', () => {
    const world = kitWorld(kitRound('meadow'))
    world.players.push(kitBee(0, 160, 400))
    world.enemies.push(kitPest('ant', 60, 400))
    kitTrap(world, 'wasp', 250, 120)
    world.bubbles.push(kitBubble(300, 80))
    world.items.push(kitTreat('berry', 100, 400), kitPower('mint', 140, 400), kitTreat('pear', 400, 400))
    world.floods.push(kitFlood(200, 400))
    world.projectiles.push(kitShot('stinger', 330, 300, -150))
    world.boss = kitMoth(256, 150)
    world.chasers.push(kitSmoke(60, 60))
    world.mazeGate = { world: 'meadow', body: { x: 300, y: 360, w: 32, h: 32 }, timer: 5, takenBy: -1 }
    draw(world)
    const lastItem = Math.max(...drawn.map((name, i) => (name.startsWith('item') ? i : -1)))
    const firstOther = drawn.findIndex(name => !name.startsWith('item'))
    expect(lastItem).toBe(2)
    expect(firstOther).toBe(3)
    for (const kind of ['flood', 'pest', 'bee', 'bubble', 'shot', 'boss', 'smoke']) {
      expect(drawn.some(name => name.startsWith(kind)), kind).toBe(true)
    }
  })

  it('hand each item the stage a pickup would raise a bee to: 2 for clover while a bee holds clover I, 0 once the round is won', () => {
    const world = kitWorld(kitRound('meadow'))
    const bee = kitBee(0, 160, 400)
    bee.powers.clover = true
    world.players.push(bee)
    const clover = kitPower('clover', 300, 400)
    const berry = kitTreat('berry', 100, 400)
    world.items.push(clover, berry)
    world.enemies.push(kitPest('ant', 60, 400))
    draw(world)
    expect(stages).toEqual([[clover.id, 2], [berry.id, 0]])
    expect(wouldStageOf(world, clover)).toBe(2)
    stages.length = 0
    world.enemies[0].phase = 'defeated'
    draw(world)
    expect(stages).toEqual([[clover.id, 0], [berry.id, 0]])
  })

  it('lock the compass on each target once a frame while a holder plays and a stinger bubble shows, and never otherwise', () => {
    const world = kitWorld(kitRound('meadow'))
    const holder = kitBee(0, 100, 400, { compass: 'waggle-compass' })
    world.players.push(holder)
    const ahead = kitPest('ant', 300, 400)
    world.enemies.push(ahead)
    const sleeper = kitTrap(world, 'wasp', 110, 140)
    const stinger = kitBubble(400, 100, { type: 'special', special: 'stinger' })
    world.bubbles.push(stinger)
    const aims = aimStingers(world, holder)
    expect(aims.length).toBeGreaterThan(0)
    draw(world)
    expect(locks).toHaveLength(aims.length)
    const expected = aims.map(aim => {
      if (aim.enemyId === sleeper.pest.id) {
        const r = BUBBLE_RADIUS
        return [sleeper.bubble.x - r, sleeper.bubble.y - r, r * 2, r * 2, 0]
      }
      const pest = world.enemies.find(candidate => candidate.id === aim.enemyId)!
      return [pest.body.x, pest.body.y, pest.body.w, pest.body.h, 0]
    })
    expect(locks).toEqual(expected)
    // The locks go over every actor.
    expect(drawn.indexOf(`bubble ${stinger.id}`)).toBeLessThan(drawn.findIndex(name => name.startsWith('lock')))
    const none = (): void => {
      locks.length = 0
      draw(world)
      expect(locks).toEqual([])
    }
    stinger.phase = 'popping'
    none()
    stinger.phase = 'float'
    holder.compass = null
    none()
    holder.compass = 'waggle-compass'
    holder.phase = 'dying'
    none()
  })

  it('tell the effects where the pests and shots are on each frame', () => {
    const aimAt = vi.spyOn(BubbleEffects.prototype, 'aimAt')
    try {
      const world = kitWorld(kitRound('meadow'))
      world.enemies.push(kitPest('ant', 60, 400))
      world.projectiles.push(kitShot('stinger', 330, 300, -150))
      const surface = recordingCanvas()
      const renderer = new BubbleRenderer(surface.canvas)
      renderer.resize(512, 448, 1)
      for (let frame = 0; frame < 3; frame++) renderer.draw(kitReadout(world), frame, 0)
      expect(aimAt).toHaveBeenCalledTimes(3)
      expect(aimAt).toHaveBeenLastCalledWith(world.enemies, world.projectiles)
    } finally {
      aimAt.mockRestore()
    }
  })

  it('draw a goal climb\'s back after the scenery and before the items, and its front after every actor', () => {
    const world = kitWorld(kitRound('meadow'))
    world.climb = handClimb(world, { x: 240, y: 20, w: 32, h: 32 }, [])
    const item = kitTreat('berry', 100, 400)
    world.items.push(item)
    world.players.push(kitBee(0, 160, 400))
    world.enemies.push(kitPest('ant', 60, 400))
    world.bubbles.push(kitBubble(300, 80))
    world.chasers.push(kitSmoke(60, 60))
    world.boss = kitMoth(256, 150)
    const surface = draw(world)
    expect(drawn[0]).toBe('climb back')
    expect(drawn[1]).toBe(`item ${item.id}`)
    expect(drawn.at(-1)).toBe('climb front')
    const calls = surface.recording.calls
    const ambience = calls.findIndex(call => call.name === 'ambience')
    const back = calls.findIndex(call => call.name === 'sprite' && call.args[0] === 'climb back')
    expect(ambience).toBeGreaterThan(-1)
    expect(back).toBeGreaterThan(ambience)
  })

  it('mark a tall climb\'s door at the view\'s top edge while it is out of view, and glint each key out of view', () => {
    const top = 600
    const world = tallWorld(top)
    world.climb = handClimb(world, { x: 240, y: 32, w: 32, h: 32 }, [
      { x: 100, y: 100, w: 16, h: 16 }, { x: 400, y: top + WORLD_HEIGHT + 40, w: 16, h: 16 }, { x: 300, y: top + 100, w: 16, h: 16 },
    ])
    const glints = (surface: RecordingCanvas): number => surface.recording.named('=fillStyle').filter(call => call.args[0] === '#fff4b0').length
    let surface = draw(world)
    expect(drawn).toContain('icon door 256 10')
    expect(glints(surface)).toBe(2)
    world.climb.keysTaken[0] = true
    drawn.length = 0
    surface = draw(world)
    expect(glints(surface)).toBe(1)
    // Once the door is in view, no icon.
    world.viewTop = 0
    drawn.length = 0
    draw(world)
    expect(drawn.some(name => name.startsWith('icon'))).toBe(false)
  })

  it('give a trapped pest drawn without its bubble the round\'s nap: 27 s in a ×3 round', () => {
    const world = createWorld({ index: 0, definition: kitRound('pond'), lap: 1, seed: 11, players: [], trapHold: 3 })
    const loose = kitPest('ant', 100, 400, { phase: 'trapped' })
    world.enemies.push(loose)
    draw(world)
    expect(trapTimeOf(world, 'ant')).toBe(27)
    expect(naps).toEqual([[loose.id, 27]])
  })

  it('keep a 104-row round\'s layer within MAX_BACKING at a ratio of 4', () => {
    const world = kitWorld(kitTallRound('meadow', 104))
    world.viewTop = 104 * 16 - WORLD_HEIGHT
    world.players.push(kitBee(0, 160, world.viewTop + 300))
    // 512 x 448 CSS pixels at 4: a backing of 2048 x 1792, 4 device pixels to a unit, a layer 6,656 tall.
    const surface = draw(world, {}, [512, 448, 4])
    expect(104 * 16 * 4).toBe(6656)
    expect(surface.made.length).toBeGreaterThanOrEqual(2)
    for (const layer of surface.made) expect(layer.canvas.height).toBeLessThanOrEqual(MAX_BACKING)
    expect(surface.made.some(layer => layer.canvas.height === 6656)).toBe(true)
    expect(sceneLayerScale(104 * 16, 4)).toBe(4)
  })
})

describe('a hive maze room', () => {
  const MAP = ['@..*', ' .*.', '..$.']

  it('draws the maze and its bees, and no terrain layer and no ambience', () => {
    const { world } = arenaMaze(MAP, { playerCount: 2 })
    const surface = draw(world)
    expect(surface.made).toEqual([])
    expect(surface.recording.calls.some(call => call.name === 'ambience')).toBe(false)
    expect(surface.recording.calls.some(call => call.name === 'drawImage')).toBe(false)
    expect(drawn).toEqual(['bee 0', 'bee 1'])
  })

  it('scrolls to and from a maze like any room', () => {
    const { world: maze } = arenaMaze(MAP)
    const round = kitWorld(kitRound('meadow'))
    const bees = [kitBee(0, 150, 300, { phase: 'carried' })]
    for (const [from, to] of [[round, maze], [maze, round]] as const) {
      drawn.length = 0
      const surface = draw(to, { state: 'transition', transition: { progress: 0.5, from, to, rise: false }, players: bees })
      expect(surface.made.length).toBe(1)
      expect(surface.recording.calls.filter(call => call.name === 'ambience')).toHaveLength(1)
      expect(drawn).toEqual(['bee 0'])
    }
  })
})

describe('the rising transition', () => {
  /** The transform each round's ambience was drawn under, old round first. */
  function ambienceAt(rise: boolean, progress: number): number[] {
    const from = kitWorld(kitRound('greenhouse'))
    const to = kitWorld(kitRound('night-garden', 'boss'))
    const calls = draw(to, { state: 'transition', transition: { progress, from, to, rise }, players: [] }).recording.calls
    const ys: number[] = []
    let transform: readonly unknown[] = []
    for (const call of calls) {
      if (call.name === 'setTransform') transform = call.args
      if (call.name === 'ambience') ys.push(Number(transform[5]))
    }
    return ys
  }

  it('slides the old round up and the new one in from below when it does not rise', () => {
    expect(ambienceAt(false, 0.5)).toEqual([HUD_HEIGHT - WORLD_HEIGHT / 2, HUD_HEIGHT + WORLD_HEIGHT / 2])
  })

  it('keeps going up at the top of a climb: the old round sinks away and the boss\'s room comes down from above', () => {
    expect(ambienceAt(true, 0.5)).toEqual([HUD_HEIGHT + WORLD_HEIGHT / 2, HUD_HEIGHT - WORLD_HEIGHT / 2])
    expect(ambienceAt(true, 0)).toEqual([HUD_HEIGHT, HUD_HEIGHT - WORLD_HEIGHT])
    expect(ambienceAt(true, 1)).toEqual([HUD_HEIGHT + WORLD_HEIGHT, HUD_HEIGHT])
  })
})

describe('a flourish', () => {
  function flourishing(left: number): { world: World; bee: PlayerState } {
    const world = kitWorld(kitRound('meadow'))
    const bee = kitBee(1, 200, 300)
    world.players.push(kitBee(0, 400, 400), bee)
    world.enemies.push(kitPest('ant', 60, 400))
    world.flourish = { player: 1, kind: 'swarm-call', left }
    return { world, bee }
  }

  it('zooms the playfield in on the bee, dims the rest, and maps a tap on it back to it', () => {
    const { world, bee } = flourishing(FLOURISH_HOLD / 2)
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    renderer.draw(kitReadout(world), 1, 0)
    const under = spriteTransforms(surface.recording.calls)
    const transform = under.get('bee 1') as number[]
    expect(transform[0]).toBeCloseTo(FLOURISH_ZOOM, 9)
    expect(transform[3]).toBeCloseTo(FLOURISH_ZOOM, 9)
    expect(surface.recording.named('createRadialGradient').some(call => Number(call.args[5]) > 100)).toBe(true)
    // The bee's middle, where it is drawn, maps back to its place in the frame.
    const cx = bee.body.x + bee.body.w / 2
    const cy = HUD_HEIGHT + bee.body.y + bee.body.h / 2
    const drawnX = transform[4] + cx * transform[0]
    const drawnY = transform[5] + (cy - HUD_HEIGHT) * transform[3]
    const point = renderer.framePointAt(drawnX, drawnY)
    expect(point.x).toBeCloseTo(cx, 0)
    expect(point.y).toBeCloseTo(cy, 0)
    // The score bar is never zoomed.
    expect(renderer.framePointAt(100, 10)).toEqual({ x: 100, y: 10 })
  })

  it('eases back out over FLOURISH_OUT once the hold is over, then draws as before', () => {
    const { world } = flourishing(FLOURISH_HOLD / 2)
    const surface = recordingCanvas()
    const renderer = new BubbleRenderer(surface.canvas)
    renderer.resize(512, 448, 1)
    const zoomAt = (time: number): number => {
      surface.recording.forget()
      drawn.length = 0
      renderer.draw(kitReadout(world), time, 0)
      return Number((spriteTransforms(surface.recording.calls).get('bee 1') as number[])[0])
    }
    expect(zoomAt(1)).toBeCloseTo(FLOURISH_ZOOM, 9)
    world.flourish = null
    const first = zoomAt(2)
    const middle = zoomAt(2 + FLOURISH_OUT / 2)
    expect(first).toBeCloseTo(FLOURISH_ZOOM, 9)
    expect(middle).toBeGreaterThan(1)
    expect(middle).toBeLessThan(first)
    expect(zoomAt(2 + FLOURISH_OUT)).toBe(1)
    expect(surface.recording.named('createRadialGradient').some(call => Number(call.args[5]) > 100)).toBe(false)
    expect(renderer.framePointAt(300, 300)).toEqual({ x: 300, y: 300 })
  })
})
