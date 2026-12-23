// games/bubble/art/renderer.ts
//
// DRAWS WHOLE FRAMES. The shell makes one renderer per canvas, tells it the
// canvas's size, hands it each frame's events, ages the effects in real
// seconds and asks for a frame. A frame is a fixed logical picture of
// SCREEN_WIDTH x SCREEN_HEIGHT (the score bar over the playfield), scaled to
// fit the canvas and centred, with the margin filled in the world's colour.
//
// The playfield is drawn back to front: the sky, backdrop and blocks (one
// cached layer, terrain-art.ts), the world's ambience, items, honey floods,
// pests that are not trapped, the bees, each trapped pest with its bubble
// straight over it, the other bubbles, projectiles, the wax moth, the smoke,
// and the effects. The score bar, the moth's meter and the screens go on top.
// A bee that has just shot its stinger is drawn flicking its tail; the effects
// keep how far, and start it before the bees are drawn so it shows at once.
// A bee that has just beaten a pest in its wax shield is drawn with the
// shield flaring, as brightly as the effects say.
// During a transition the old round scrolls up as the new one rises from
// below, and the bees, riding their bubbles, float over both; at the top of a
// climb (transition.rise) it keeps going up: the old round sinks away and the
// next comes down from above.
// A hive maze room is drawn by maze-art.ts in place of the terrain layer and
// ambience. A goal climb's back goes after the scenery and its front after
// every actor, its door and keys marked at the view's edges while out of
// view. A compass holder's locks go over the pests its stinger would seek,
// and a flourish zooms the playfield on its bee and dims the rest
// (framePointAt maps a tap through the zoom).
//
// A tall round shows one screen of itself at a time, from world.viewTop down.
// Its sky, backdrop and ambience stay put on the screen; its blocks (their own
// cached layer), everything in it and the effects scroll with the view, moved
// in whole device pixels so they never drift apart. A bee in play that the
// view has lost gets a small arrow in its colour on the edge it left by. Over
// everything in a round go its wind and its raindrops.

import { aimStingers } from '../engine/compass.js'
import {
  BUBBLE_RADIUS, FLOURISH_HOLD, FLOURISH_OUT, FLOURISH_ZOOM, HUD_HEIGHT, SCREEN_HEIGHT, SCREEN_WIDTH, WORLD_HEIGHT, WORLD_WIDTH,
} from '../engine/constants.js'
import type { BubbleState, EnemyState, GameEvent, GameReadout, PlayerSlot, PlayerState, World } from '../engine/types.js'
import { trapTimeOf, wouldStageOf } from '../engine/world.js'
import { drawBee } from './bee-sprite.js'
import { drawBoss } from './boss-sprite.js'
import { drawBubble } from './bubble-sprite.js'
import { drawChaser } from './chaser-sprite.js'
import { drawClimbBack, drawClimbFront, drawClimbIcon } from './climb-sprites.js'
import { BubbleEffects } from './effects.js'
import { drawEnemy, drawStirGlow } from './enemy-sprites.js'
import { drawBossMeter, drawScoreBar } from './hud.js'
import { drawCompassLock, drawFlood, drawItem, drawProjectile } from './item-sprites.js'
import { drawMazeBees, drawMazeGate, drawMazeRoom } from './maze-art.js'
import { BEE_TEXT_COLORS, lookOfWorld, mixColors, SCENE_INK } from './palette.js'
import { BubbleScreens } from './screens.js'
import {
  drawWorldAmbience, drawWorldWeather, MAX_BACKING, paintWorldBackdrop, paintWorldBlocks, paintWorldScene, sceneLayerScale,
  WorldLayerCache,
} from './terrain-art.js'

/** Real seconds between the wisps a puff of smoke leaves behind. */
const WISP_EVERY = 0.11
/** Layers kept: two tall rounds at once (a backdrop and blocks each) during a transition. */
const LAYER_CAPACITY = 4
/** The arrow at a lost bee: its tip's distance from the edge, its depth, half
 *  its width, and how far it keeps from the side walls. */
const LOST_TIP = 3
const LOST_DEPTH = 8
const LOST_HALF = 6
const LOST_SIDE = 12
/** A goal climb's markers on the view's edge: the door icon's size and its
 *  centre's distance from the edge; a key glint's size. */
const EDGE_DOOR_SIZE = 14
const EDGE_DOOR_INSET = 10
const EDGE_GLINT = 4
/** Camera push timing, pan and the spotlight around the bee. */
const FLOURISH_EASE_IN = 0.26
const FLOURISH_PAN = 0.62
const FLOURISH_DIM = 0.74
const FLOURISH_CLEAR = 39

/** The scroll between rounds: slow away, slow in. */
const gentle = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)))

/** Is a stinger bubble showing (not popping)? The compass's locks show only then. */
function stingerBubbleShows(bubbles: readonly BubbleState[]): boolean {
  return bubbles.some(bubble => bubble.cargo.type === 'special' && bubble.cargo.special === 'stinger' && bubble.phase !== 'popping')
}

/** A small four-point glint, centred at (x, y). */
function drawGlint(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number): void {
  const s = size * (0.75 + 0.25 * Math.sin(time * 6 + x))
  ctx.beginPath()
  ctx.moveTo(x, y - s)
  ctx.lineTo(x + s * 0.3, y - s * 0.3)
  ctx.lineTo(x + s, y)
  ctx.lineTo(x + s * 0.3, y + s * 0.3)
  ctx.lineTo(x, y + s)
  ctx.lineTo(x - s * 0.3, y + s * 0.3)
  ctx.lineTo(x - s, y)
  ctx.lineTo(x - s * 0.3, y - s * 0.3)
  ctx.closePath()
  ctx.fillStyle = '#fff4b0'
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
}

function bubbleHolding(bubbles: readonly BubbleState[], enemyId: number): boolean {
  for (const bubble of bubbles) {
    if (bubble.cargo.type === 'enemy' && bubble.cargo.enemyId === enemyId) return true
  }
  return false
}

function enemyById(enemies: readonly EnemyState[], id: number): EnemyState | null {
  for (const enemy of enemies) if (enemy.id === id) return enemy
  return null
}

/** Whether a round is taller than the screen, so the view moves over it. */
function isTall(world: World): boolean {
  return world.terrain.height > WORLD_HEIGHT
}

/** A small arrow on the playfield's top or bottom edge, pointing out at a bee
 *  there, in the bee's colour. */
function drawLostBee(ctx: CanvasRenderingContext2D, x: number, above: boolean, color: string): void {
  const tip = above ? LOST_TIP : WORLD_HEIGHT - LOST_TIP
  const base = above ? tip + LOST_DEPTH : tip - LOST_DEPTH
  ctx.beginPath()
  ctx.moveTo(x, tip)
  ctx.lineTo(x + LOST_HALF, base)
  ctx.lineTo(x - LOST_HALF, base)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.5
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
}

/** A box in the canvas's top-right corner, in CSS pixels, kept free of the frame. */
export interface KeepClear {
  readonly width: number
  readonly height: number
}

export class BubbleRenderer {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #layers: WorldLayerCache
  readonly #effects = new BubbleEffects()
  readonly #screens = new BubbleScreens()
  readonly #glow: (slot: PlayerSlot, letter: number) => number
  /** Device pixels per logical unit, and where the frame's top-left lands. */
  #scale = 1
  #originX = 0
  #originY = 0
  #pixelRatio = 1
  /** The view's top (world units) in the last frame drawn, for worldPointAt. */
  #drawnViewTop = 0
  #wispTick = -1
  /** A flourish's zoom in the last frame drawn: how far (1: none) and about
   *  which frame point; and, after its hold, when the ease out began and how
   *  far in it was then. */
  #zoom = 1
  #zoomX = 0
  #zoomY = 0
  #focusX = 0
  #focusY = 0
  #zoomIn = 0
  #zoomOutFrom: number | null = null
  /** The round in the last frame drawn: the events that follow are its. */
  #lastWorld: World | null = null
  /** A bee in play, its tail flicked for a moment after it shoots its
   *  stinger, its wax shield flaring after it beats a pest in it. */
  readonly #bee = (ctx: CanvasRenderingContext2D, player: PlayerState, time: number): void =>
    drawBee(ctx, player, time, this.#effects.stingFlick(player.slot), this.#effects.shieldFlare(player.slot), this.#effects.flourishGlow(player.slot))

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    const doc = canvas.ownerDocument ?? (typeof document === 'undefined' ? null : document)
    this.#layers = new WorldLayerCache((width, height) => {
      const layer = doc?.createElement('canvas') ?? null
      if (!layer) return null
      layer.width = width
      layer.height = height
      return layer
    }, LAYER_CAPACITY)
    this.#glow = (slot, letter) => this.#effects.letterGlow(slot, letter)
    this.#fit(canvas.width, canvas.height)
  }

  /** Flourishes Full (true) or No flash and Off (false, §1.195): the
   *  overlay's lever on the effects' flash. */
  get flourishFlashes(): boolean { return this.#effects.flourishFlashes }
  set flourishFlashes(on: boolean) { this.#effects.flourishFlashes = on }

  /** Fit the drawing to the canvas's box: its size in CSS pixels and the
   *  device pixel ratio. `keepClear` is a box in the top-right corner, in CSS
   *  pixels, that the frame stays out of (the page's buttons). */
  resize(cssWidth: number, cssHeight: number, pixelRatio: number, keepClear?: KeepClear): void {
    const boxWidth = Number.isFinite(cssWidth) ? Math.max(0, cssWidth) : 0
    const boxHeight = Number.isFinite(cssHeight) ? Math.max(0, cssHeight) : 0
    // A side past the cap lowers the ratio of both, so the backing keeps the
    // box's shape and the browser never stretches the frame on one axis.
    const ratio = Math.min(
      Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1,
      MAX_BACKING / Math.max(1, boxWidth),
      MAX_BACKING / Math.max(1, boxHeight),
    )
    const width = Math.max(1, Math.min(MAX_BACKING, Math.round(boxWidth * ratio)))
    const height = Math.max(1, Math.min(MAX_BACKING, Math.round(boxHeight * ratio)))
    if (this.#canvas.width !== width) this.#canvas.width = width
    if (this.#canvas.height !== height) this.#canvas.height = height
    this.#pixelRatio = ratio
    const clear = (size: number | undefined): number => (size !== undefined && size > 0 && Number.isFinite(size) ? Math.round(size * ratio) : 0)
    this.#fit(width, height, clear(keepClear?.width), clear(keepClear?.height))
  }

  /** What happened since the last frame (particles, score pop-ups, shakes). */
  handle(events: readonly GameEvent[]): void {
    this.#effects.handle(events)
    // The screens keep a won round's tallies for its card (the round last drawn).
    this.#screens.note(events, this.#lastWorld)
  }

  /** Advance the effects by real seconds. */
  update(dt: number): void {
    this.#effects.update(dt)
  }

  /** Draw one frame. `time` is real seconds since the overlay opened; `best` the best score kept. */
  draw(game: GameReadout, time: number, best: number): void {
    const ctx = this.#ctx
    if (!ctx) return
    const world = game.world
    ctx.save()
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = this.#marginColor(game)
      ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height)
      if (!world) return
      this.#lastWorld = world

      this.#drawPlayfield(ctx, game, time)

      const s = this.#scale
      ctx.setTransform(s, 0, 0, s, this.#originX, this.#originY)
      drawScoreBar(ctx, game, best, time, this.#glow)
      if (world.boss && (game.state === 'playing' || game.state === 'intro' || game.state === 'clear')) {
        drawBossMeter(ctx, world.boss, time)
      }
      this.#screens.draw(ctx, game, time)
    } finally {
      ctx.restore()
    }
  }

  /** A CSS pixel on the canvas, as a point on the frame (the score bar and
   *  playfield, SCREEN_WIDTH x SCREEN_HEIGHT), through the same scale and
   *  origin the frame is drawn with. A point off the frame maps outside it.
   *  While a flourish zooms the playfield, a point on the playfield is taken
   *  back through the zoom, so it names what is drawn under it. */
  framePointAt(cssX: number, cssY: number): { x: number; y: number } {
    const x = (cssX * this.#pixelRatio - this.#originX) / this.#scale
    const y = (cssY * this.#pixelRatio - this.#originY) / this.#scale
    const z = this.#zoom
    if (z === 1 || !(y >= HUD_HEIGHT)) return { x, y }
    return { x: this.#zoomX + (x - this.#zoomX) / z, y: this.#zoomY + (y - this.#zoomY) / z }
  }

  /** A CSS pixel on the canvas, as a point in the round in world units (the
   *  playfield's top-left at 0, 0, moved down by the view of the last frame
   *  drawn); null when it is off the playfield. */
  worldPointAt(cssX: number, cssY: number): { x: number; y: number } | null {
    const frame = this.framePointAt(cssX, cssY)
    const x = frame.x
    const y = frame.y - HUD_HEIGHT
    if (!(x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT)) return null
    return { x, y: y + this.#drawnViewTop }
  }

  dispose(): void {
    this.#layers.clear()
    this.#effects.clear()
  }

  // ── the frame ──────────────────────────────────────────────────────────

  /** The largest centred frame that stays out of the top-right box: either
   *  narrow enough for the box to sit in the side margin, or under a strip as
   *  tall as the box. A screen with margin to spare loses nothing. */
  #fit(width: number, height: number, clearWidth = 0, clearHeight = 0): void {
    let scale = Math.min(width / SCREEN_WIDTH, height / SCREEN_HEIGHT)
    let top = 0
    if (clearWidth > 0 && clearHeight > 0) {
      const beside = Math.min((width - 2 * clearWidth) / SCREEN_WIDTH, height / SCREEN_HEIGHT)
      const below = Math.min(width / SCREEN_WIDTH, (height - clearHeight) / SCREEN_HEIGHT)
      if (below > beside && below > 0) { scale = below; top = clearHeight } else if (beside > 0) scale = beside
    }
    this.#scale = scale > 0 ? scale : 1
    this.#originX = Math.round((width - SCREEN_WIDTH * this.#scale) / 2)
    this.#originY = Math.round(top + (height - top - SCREEN_HEIGHT * this.#scale) / 2)
  }

  #marginColor(game: GameReadout): string {
    const transition = game.transition
    if (transition) {
      const from = lookOfWorld(transition.from.definition.world).margin
      const to = lookOfWorld(transition.to.definition.world).margin
      return from === to ? to : mixColors(from, to, gentle(transition.progress))
    }
    return game.world ? lookOfWorld(game.world.definition.world).margin : '#000000'
  }

  #drawPlayfield(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    const s = this.#scale
    ctx.save()
    ctx.setTransform(s, 0, 0, s, this.#originX, this.#originY)
    ctx.beginPath()
    ctx.rect(0, HUD_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT)
    ctx.clip()
    const transition = game.transition
    if (transition) {
      this.#zoom = 1
      this.#zoomIn = 0
      this.#zoomOutFrom = null
      // The old round leaves upward while the new one rises into place, each
      // at its own view; at the top of a climb into a boss's room the view
      // keeps going up, so the old round sinks away and the room comes down
      // from above. The carried bees are in the arriving round's units.
      const eased = gentle(transition.progress)
      const way = transition.rise ? -1 : 1
      this.#drawnViewTop = this.#viewShift(transition.to) / this.#scale
      this.#drawWorld(ctx, transition.from, -way * eased * WORLD_HEIGHT, 0, 0, null, time)
      this.#drawWorld(ctx, transition.to, way * (1 - eased) * WORLD_HEIGHT, 0, 0, null, time)
      this.#toPlayfield(ctx, -this.#viewShift(transition.to) / this.#scale, 0, 0)
      for (const player of game.players) this.#sprite(ctx, drawBee, player, time)
    } else {
      const world = game.world
      const shake = this.#effects.shake()
      const top = this.#viewShift(world) / this.#scale
      this.#drawnViewTop = top
      this.#frameZoom(world, game.players, top, time)
      // Before the bees are drawn, so a bee that just shot its stinger flicks its tail in this frame.
      this.#effects.anchor(game.players)
      // The compass's reticles follow their pests: the effects learn where they are each frame.
      this.#effects.aimAt(world.enemies, world.projectiles)
      this.#drawWorld(ctx, world, 0, shake.x, shake.y, game.players, time)
      this.#trailSmoke(world, time)
      // Back to the screen: the weather and the banners stay put; the effects
      // take the view's top to put the round's places on it.
      if (top !== 0) this.#toPlayfield(ctx, 0, shake.x, shake.y)
      drawWorldWeather(ctx, world.weather, top, time)
      this.#effects.draw(ctx, time, top)
      if (isTall(world)) this.#pointToLostBees(ctx, game.players, top)
      if (world.climb && isTall(world)) this.#markClimbEdges(ctx, world, top, time)
      if (this.#zoom !== 1) this.#drawFlourish(ctx)
    }
    ctx.restore()
  }

  /** A flourish's zoom for this frame: it eases in on the bee over the first
   *  part of the hold, stays, and after the hold eases back out over
   *  FLOURISH_OUT real seconds. */
  #frameZoom(world: World, players: readonly PlayerState[], top: number, time: number): void {
    const flourish = world.flourish
    let amount = 0
    if (flourish && flourish.left > 0) {
      const spent = FLOURISH_HOLD - flourish.left
      amount = gentle(spent / FLOURISH_EASE_IN)
      const bee = players.find(player => player.slot === flourish.player)
      if (bee) {
        const x = bee.body.x + bee.body.w / 2
        const y = HUD_HEIGHT + bee.body.y + bee.body.h / 2 - top
        if (Number.isFinite(x) && Number.isFinite(y)) {
          this.#focusX = x
          this.#focusY = y
          const pivot = FLOURISH_PAN / (FLOURISH_ZOOM - 1)
          this.#zoomX = Math.max(0, Math.min(WORLD_WIDTH, x + (x - WORLD_WIDTH / 2) * pivot))
          const middleY = HUD_HEIGHT + WORLD_HEIGHT * 0.48
          this.#zoomY = Math.max(HUD_HEIGHT, Math.min(HUD_HEIGHT + WORLD_HEIGHT, y + (y - middleY) * pivot))
        }
      }
      this.#zoomIn = amount
      this.#zoomOutFrom = null
    } else if (this.#zoomIn > 0) {
      if (this.#zoomOutFrom === null) this.#zoomOutFrom = time
      const left = 1 - (time - this.#zoomOutFrom) / FLOURISH_OUT
      if (left > 0) amount = this.#zoomIn * gentle(left)
      else {
        this.#zoomIn = 0
        this.#zoomOutFrom = null
      }
    }
    this.#zoom = amount > 0 ? 1 + (FLOURISH_ZOOM - 1) * amount : 1
  }

  /** Darken the stage around the spotlight, then compose the effects over it. */
  #drawFlourish(ctx: CanvasRenderingContext2D): void {
    const amount = (this.#zoom - 1) / (FLOURISH_ZOOM - 1)
    const s = this.#scale
    const x = (this.#deviceX(this.#focusX) - this.#originX) / s
    const y = (this.#deviceY(this.#focusY) - this.#originY) / s - HUD_HEIGHT
    const radius = FLOURISH_CLEAR * this.#zoom
    ctx.setTransform(s, 0, 0, s, this.#originX, this.#originY + HUD_HEIGHT * s)
    const spotlight = ctx.createRadialGradient(x, y, radius * 0.38, x, y, radius * 1.32)
    spotlight.addColorStop(0, 'rgba(5, 18, 17, 0)')
    spotlight.addColorStop(0.48, 'rgba(5, 18, 17, ' + (FLOURISH_DIM * amount * 0.18).toFixed(3) + ')')
    spotlight.addColorStop(1, 'rgba(5, 18, 17, ' + (FLOURISH_DIM * amount).toFixed(3) + ')')
    ctx.fillStyle = spotlight
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
    this.#effects.drawFlourish(ctx, x, y)
  }

  /** A device pixel for a frame point, through the flourish's zoom. */
  #deviceX(frameX: number): number {
    const z = this.#zoom
    return z === 1 ? this.#originX + frameX * this.#scale : this.#originX + (this.#zoomX + (frameX - this.#zoomX) * z) * this.#scale
  }

  #deviceY(frameY: number): number {
    const z = this.#zoom
    return z === 1 ? this.#originY + frameY * this.#scale : this.#originY + (this.#zoomY + (frameY - this.#zoomY) * z) * this.#scale
  }

  /** How far down a tall round the view is, in whole device pixels, so the
   *  blocks and the sprites move together; 0 in a one-screen round. */
  #viewShift(world: World): number {
    const travel = world.terrain.height - WORLD_HEIGHT
    if (!(travel > 0) || !(world.viewTop > 0)) return 0
    return Math.min(Math.round(world.viewTop * this.#scale), Math.floor(travel * this.#scale))
  }

  /** Put the playfield's top-left at the origin, in world units, on whole device pixels. */
  #toPlayfield(ctx: CanvasRenderingContext2D, offsetY: number, shakeX: number, shakeY: number): void {
    const s = this.#scale
    if (this.#zoom === 1) {
      ctx.setTransform(s, 0, 0, s, Math.round(this.#originX + shakeX * s), Math.round(this.#originY + (HUD_HEIGHT + offsetY + shakeY) * s))
      return
    }
    const zs = s * this.#zoom
    ctx.setTransform(zs, 0, 0, zs, Math.round(this.#deviceX(shakeX)), Math.round(this.#deviceY(HUD_HEIGHT + offsetY + shakeY)))
  }

  /** One round's scene, at its own view; the bees too when `players` is given. */
  #drawWorld(
    ctx: CanvasRenderingContext2D, world: World, offsetY: number, shakeX: number, shakeY: number,
    players: readonly PlayerState[] | null, time: number,
  ): void {
    if (world.maze) {
      // A hive maze is drawn whole in place of the terrain and the ambience.
      this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
      drawMazeRoom(ctx, world, time)
      if (players) drawMazeBees(ctx, world, players, time, this.#bee)
      return
    }
    const s = this.#scale
    const z = this.#zoom
    const shift = this.#viewShift(world)
    if (isTall(world)) this.#tallScenery(ctx, world, offsetY, shakeX, shakeY, shift)
    else {
      const layer = this.#layers.layerFor(world.round, s, this.#pixelRatio)
      if (layer) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        const x = Math.round(this.#deviceX(shakeX))
        const y = Math.round(this.#deviceY(HUD_HEIGHT + offsetY + shakeY))
        if (z === 1) ctx.drawImage(layer, x, y)
        else ctx.drawImage(layer, x, y, layer.width * z, layer.height * z)
        this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
      } else {
        this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
        paintWorldScene(ctx, world.round)
      }
    }
    drawWorldAmbience(ctx, world.definition.world, time)
    // The round's things move with the view; the sky and the ambience stay put.
    if (shift !== 0) this.#toPlayfield(ctx, offsetY - shift / s, shakeX, shakeY)

    // A goal climb's door, keys and levers stand behind everything that moves.
    if (world.climb) this.#sprite(ctx, drawClimbBack, world, time)
    // Prizes lie under every flood, pest, bee, bubble, shot, boss and puff of smoke.
    for (const item of world.items) this.#sprite(ctx, (c, it: typeof item, t) => drawItem(c, it, t, wouldStageOf(world, it)), item, time)
    if (world.mazeGate) this.#sprite(ctx, drawMazeGate, world.mazeGate, time)
    for (const flood of world.floods) this.#sprite(ctx, drawFlood, flood, time)
    for (const enemy of world.enemies) {
      if (enemy.phase === 'trapped' && bubbleHolding(world.bubbles, enemy.id)) continue
      // A stirred pest that is loose or stunned wears the stir's rim under it
      // (drawStirGlow keeps the context).
      if (world.stir > 0 && (enemy.phase === 'active' || enemy.phase === 'stunned')) drawStirGlow(ctx, enemy, world.stir, time)
      // A caught pest whose bubble has gone struggles toward the nap of the moment.
      this.#sprite(ctx, (c, pest: EnemyState, t) => drawEnemy(c, pest, t, trapTimeOf(world, pest.kind)), enemy, time)
    }
    if (players) for (const player of players) this.#sprite(ctx, this.#bee, player, time)
    // Each trapped pest, then its bubble over it; then every other bubble.
    for (const bubble of world.bubbles) {
      if (bubble.cargo.type !== 'enemy') continue
      const enemy = enemyById(world.enemies, bubble.cargo.enemyId)
      if (enemy && enemy.phase === 'trapped') {
        // It struggles toward its own bubble's nap, which the stir may have cut.
        ctx.save()
        try {
          drawEnemy(ctx, enemy, time, bubble.escapeAt > 0 ? bubble.escapeAt : undefined)
        } finally {
          ctx.restore()
        }
      }
      this.#sprite(ctx, drawBubble, bubble, time)
    }
    for (const bubble of world.bubbles) {
      if (bubble.cargo.type !== 'enemy') this.#sprite(ctx, drawBubble, bubble, time)
    }
    for (const projectile of world.projectiles) this.#sprite(ctx, drawProjectile, projectile, time)
    if (world.boss) this.#sprite(ctx, drawBoss, world.boss, time)
    for (const chaser of world.chasers) this.#sprite(ctx, drawChaser, chaser, time)
    // The honey tide and the carried jelly go over every actor.
    if (world.climb) this.#sprite(ctx, drawClimbFront, world, time)
    if (players) this.#lockCompassTargets(ctx, world, players, time)
  }

  /** While a bee in play holds the waggle compass and a stinger bubble shows,
   *  lock brackets on each pest its stingers would reach: on the pest, or on
   *  its bubble while it sleeps. One aim a frame for each holder. */
  #lockCompassTargets(ctx: CanvasRenderingContext2D, world: World, players: readonly PlayerState[], time: number): void {
    if (!stingerBubbleShows(world.bubbles)) return
    for (const holder of players) {
      if (holder.phase !== 'playing' || holder.compass === null) continue
      for (const aim of aimStingers(world, holder)) {
        const pest = enemyById(world.enemies, aim.enemyId)
        if (!pest) continue
        let box = pest.body
        if (pest.phase === 'trapped') {
          const bubble = world.bubbles.find(candidate => candidate.cargo.type === 'enemy' && candidate.cargo.enemyId === pest.id)
          if (bubble) box = { x: bubble.x - BUBBLE_RADIUS, y: bubble.y - BUBBLE_RADIUS, w: BUBBLE_RADIUS * 2, h: BUBBLE_RADIUS * 2 }
        }
        ctx.save()
        try {
          drawCompassLock(ctx, box.x, box.y, box.w, box.h, holder.slot, time)
        } finally {
          ctx.restore()
        }
      }
    }
  }

  /** A goal climb's markers on the view's edge, in screen units: the hive
   *  door's icon at the top, at its column, while it is above the view; a
   *  glint at the top or bottom edge for each key not taken out of view. */
  #markClimbEdges(ctx: CanvasRenderingContext2D, world: World, top: number, time: number): void {
    const climb = world.climb
    if (!climb) return
    const bottom = top + WORLD_HEIGHT
    const column = (x: number): number => Math.max(LOST_SIDE, Math.min(WORLD_WIDTH - LOST_SIDE, x))
    const door = climb.door
    if (door.y + door.h < top) {
      ctx.save()
      try {
        drawClimbIcon(ctx, 'door', column(door.x + door.w / 2), EDGE_DOOR_INSET, EDGE_DOOR_SIZE, climb.doorOpen, time)
      } finally {
        ctx.restore()
      }
    }
    climb.keys.forEach((key, i) => {
      if (climb.keysTaken[i]) return
      const above = key.y + key.h < top
      if (!above && !(key.y > bottom)) return
      ctx.save()
      try {
        drawGlint(ctx, column(key.x + key.w / 2), above ? EDGE_GLINT + 1 : WORLD_HEIGHT - EDGE_GLINT - 1, EDGE_GLINT, time)
      } finally {
        ctx.restore()
      }
    })
  }

  /** A tall round's scenery: its backdrop fixed to the screen, then the slice
   *  of its blocks the view shows, `shift` device pixels down. */
  #tallScenery(ctx: CanvasRenderingContext2D, world: World, offsetY: number, shakeX: number, shakeY: number, shift: number): void {
    const s = this.#scale
    const backdrop = this.#layers.layerFor(world.round, s, this.#pixelRatio, 'backdrop')
    const blocks = backdrop ? this.#layers.layerFor(world.round, s, this.#pixelRatio, 'blocks') : null
    if (backdrop && blocks) {
      const z = this.#zoom
      const x = Math.round(this.#deviceX(shakeX))
      const y = Math.round(this.#deviceY(HUD_HEIGHT + offsetY + shakeY))
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (z === 1) ctx.drawImage(backdrop, x, y)
      else ctx.drawImage(backdrop, x, y, backdrop.width * z, backdrop.height * z)
      // A layer painted below the screen's scale (past MAX_BACKING) is stretched back up.
      const stretch = s / sceneLayerScale(world.terrain.height, s)
      const sourceTop = shift / stretch
      const sourceHeight = Math.min(WORLD_HEIGHT * s / stretch, blocks.height - sourceTop)
      if (sourceHeight > 0) {
        ctx.drawImage(blocks, 0, sourceTop, blocks.width, sourceHeight, x, y, blocks.width * stretch * z, sourceHeight * stretch * z)
      }
      this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
    } else {
      this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
      paintWorldBackdrop(ctx, world.round)
      this.#toPlayfield(ctx, offsetY - shift / s, shakeX, shakeY)
      paintWorldBlocks(ctx, world.round)
      this.#toPlayfield(ctx, offsetY, shakeX, shakeY)
    }
  }

  /** In a tall round, an arrow on the edge for each bee in play the view has
   *  lost, under it or over it. Drawn in screen units. */
  #pointToLostBees(ctx: CanvasRenderingContext2D, players: readonly PlayerState[], top: number): void {
    for (const player of players) {
      if (player.phase !== 'playing') continue
      const body = player.body
      const above = body.y + body.h < top
      if (!above && !(body.y > top + WORLD_HEIGHT)) continue
      const x = Math.max(LOST_SIDE, Math.min(WORLD_WIDTH - LOST_SIDE, body.x + body.w / 2))
      if (!Number.isFinite(x)) continue
      drawLostBee(ctx, x, above, BEE_TEXT_COLORS[player.slot === 1 ? 1 : 0])
    }
  }

  /** One sprite, fenced in save/restore so whatever state it leaves behind stays with it. */
  #sprite<T>(ctx: CanvasRenderingContext2D, draw: (ctx: CanvasRenderingContext2D, thing: T, time: number) => void, thing: T, time: number): void {
    ctx.save()
    try {
      draw(ctx, thing, time)
    } finally {
      ctx.restore()
    }
  }

  /** Puffs of smoke leave wisps as they drift, a few times a second. */
  #trailSmoke(world: World, time: number): void {
    if (!world.chasers.length) return
    const tick = Math.floor(time / WISP_EVERY)
    if (tick === this.#wispTick) return
    this.#wispTick = tick
    for (const chaser of world.chasers) {
      if (chaser.presence > 0.2) this.#effects.wisp(chaser.x - chaser.vx * 0.08, chaser.y - chaser.vy * 0.08)
    }
  }
}
