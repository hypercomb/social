// games/bubble/art/scene-kit.test.ts
//
// A RECORDING CANVAS AND A SCENE KIT for the art specs. Not a test itself:
// vitest collects only *.spec.ts, and the build leaves *.test.ts out of the
// package.
//
// jsdom has no canvas, so the specs draw into a context that remembers every
// call and every property set. It is strict where a browser is: a negative
// radius, a gradient stop outside 0..1 or a colour a gradient cannot read
// throws, as it would on a page, and drawing a canvas with no pixels throws
// too. A fill or stroke colour a browser would quietly ignore is noted, and so
// is any use of shadows or filters, so a spec can refuse them.
//
// The kit builds rounds and readouts by hand: the art must draw any state the
// game can be in, without waiting for the engine to reach it.

import { CLEAR_TIME, ESCAPE_TIME, PLAYER_HEIGHT, PLAYER_WIDTH } from '../engine/constants.js'
import { createPlayer } from '../engine/player.js'
import type {
  BossState, BubbleCargo, BubbleState, ChaserState, EnemyState, FloodState, GameReadout, GameState, ItemState,
  PlayerSlot, PlayerState, PowerUpKind, ProjectileKind, ProjectileState, TransitionView, TreatKind, World,
} from '../engine/types.js'
import { createWorld } from '../engine/world.js'
import type { EnemyKind, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { MAX_ROUND_ROWS, ROUND_COLUMNS } from '../rounds/round-format.js'

// ── the recording context ─────────────────────────────────────────────────

export interface CanvasCall {
  readonly name: string
  readonly args: readonly unknown[]
}

const DEFAULT_STATE: Readonly<Record<string, unknown>> = {
  fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
  lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0,
  font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', direction: 'ltr',
  letterSpacing: '0px', wordSpacing: '0px', fontKerning: 'auto', fontStretch: 'normal', fontVariantCaps: 'normal',
  textRendering: 'auto', imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
  shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0, filter: 'none',
}

const NAMED_COLORS = new Set(['transparent', 'white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'gold'])

/** Whether a browser would read this as a colour (the forms the art uses). */
export function isReadableColor(value: string): boolean {
  const text = value.trim().toLowerCase()
  if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(text)) return true
  const fn = /^(rgba?|hsla?)\(([^()]*)\)$/.exec(text)
  if (fn) {
    const parts = fn[2].split(/[\s,/]+/).filter(Boolean)
    return parts.length >= 3 && parts.length <= 4 && parts.every(part => /^-?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(part))
  }
  return NAMED_COLORS.has(text)
}

function fontSize(font: unknown): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(String(font))
  return match ? Number(match[1]) : 10
}

function radiusCheck(name: string, ...radii: unknown[]): void {
  for (const radius of radii) {
    if (typeof radius === 'number' && radius < 0) {
      throw new DOMException(`${name}: the radius provided (${radius}) is negative.`, 'IndexSizeError')
    }
  }
}

function finiteCheck(name: string, values: readonly unknown[]): void {
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${name}: the provided double value is non-finite.`)
  }
}

/** A gradient that checks its stops as a browser does. */
function recordingGradient(calls: CanvasCall[]): CanvasGradient {
  return {
    addColorStop(offset: number, color: string): void {
      calls.push({ name: 'addColorStop', args: [offset, color] })
      if (!(offset >= 0 && offset <= 1)) throw new DOMException(`addColorStop: offset ${offset} is outside 0..1.`, 'IndexSizeError')
      if (!isReadableColor(color)) throw new DOMException(`addColorStop: "${color}" is not a colour.`, 'SyntaxError')
    },
  }
}

export class RecordingContext {
  readonly calls: CanvasCall[] = []
  /** How deep save() nests now, the deepest it went, and whether a restore() came without a save(). */
  depth = 0
  maxDepth = 0
  underflow = false
  /** Fill and stroke colours a browser would have ignored. */
  readonly invalidColors: string[] = []
  /** Every shadow or filter the drawing asked for (the art may use none). */
  readonly effectsAsked: string[] = []
  /** How wide measureText says a text is at a font size (a spec may swap it for glyph-true widths). */
  textWidth: (text: string, size: number) => number = (text, size) => text.length * size * 0.56
  readonly ctx: CanvasRenderingContext2D
  readonly #state: Record<string, unknown> = { ...DEFAULT_STATE }
  readonly #stack: Record<string, unknown>[] = []

  constructor(canvas: unknown) {
    const calls = this.calls
    const methods: Record<string, (...args: never[]) => unknown> = {
      save: () => {
        this.#stack.push({ ...this.#state })
        this.depth++
        this.maxDepth = Math.max(this.maxDepth, this.depth)
      },
      restore: () => {
        const saved = this.#stack.pop()
        if (!saved) {
          this.underflow = true
          return
        }
        Object.assign(this.#state, saved)
        this.depth--
      },
      arc: (_x: number, _y: number, radius: number) => radiusCheck('arc', radius),
      arcTo: (_x1: number, _y1: number, _x2: number, _y2: number, radius: number) => radiusCheck('arcTo', radius),
      ellipse: (_x: number, _y: number, rx: number, ry: number) => radiusCheck('ellipse', rx, ry),
      roundRect: (_x: number, _y: number, _w: number, _h: number, radii?: number | readonly number[]) => {
        const list = Array.isArray(radii) ? radii : [radii]
        for (const radius of list) {
          if (typeof radius === 'number' && radius < 0) throw new RangeError(`roundRect: radius ${radius} is negative.`)
        }
      },
      createLinearGradient: (...args: number[]) => {
        finiteCheck('createLinearGradient', args)
        return recordingGradient(calls)
      },
      createRadialGradient: (...args: number[]) => {
        finiteCheck('createRadialGradient', args)
        radiusCheck('createRadialGradient', args[2], args[5])
        return recordingGradient(calls)
      },
      createConicGradient: (...args: number[]) => {
        finiteCheck('createConicGradient', args)
        return recordingGradient(calls)
      },
      createPattern: () => ({ setTransform: () => undefined }),
      drawImage: (image: { width?: number; height?: number }) => {
        if (image && (image.width === 0 || image.height === 0)) {
          throw new DOMException('drawImage: the image argument is a canvas element with a width or height of 0.', 'InvalidStateError')
        }
      },
      measureText: (text: string) => {
        const size = fontSize(this.#state.font)
        return { width: this.textWidth(String(text), size), actualBoundingBoxAscent: size * 0.75, actualBoundingBoxDescent: size * 0.2 }
      },
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      getLineDash: () => [],
      isPointInPath: () => false,
      isPointInStroke: () => false,
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) }),
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) }),
    }
    const state = this.#state
    this.ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, key) => {
        if (typeof key === 'symbol' || key === 'then') return undefined
        if (key === 'canvas') return canvas
        const method = methods[key] as ((...args: unknown[]) => unknown) | undefined
        if (method) {
          return (...args: unknown[]) => {
            calls.push({ name: key, args })
            return method(...args)
          }
        }
        if (key in state) return state[key]
        return (...args: unknown[]) => {
          calls.push({ name: key, args })
        }
      },
      set: (_target, key, value: unknown) => {
        if (typeof key === 'symbol') return false
        calls.push({ name: `=${key}`, args: [value] })
        if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string' && !isReadableColor(value)) {
          this.invalidColors.push(value)
          return true
        }
        if (key === 'shadowBlur' || key === 'filter' || key === 'shadowColor') {
          if (!(value === 0 || value === 'none' || value === 'rgba(0, 0, 0, 0)' || value === 'transparent')) this.effectsAsked.push(`${key}=${String(value)}`)
        }
        state[key] = value
        return true
      },
    })
  }

  /** How many times a method was called (`=name` counts property sets). */
  count(name: string): number {
    let n = 0
    for (const call of this.calls) if (call.name === name) n++
    return n
  }

  /** The calls to one method, in order. */
  named(name: string): CanvasCall[] {
    return this.calls.filter(call => call.name === name)
  }

  /** Every text filled, in order. */
  texts(): string[] {
    return this.named('fillText').map(call => String(call.args[0]))
  }

  /** Forget the calls so far (the save depth and the flags stay). */
  forget(): void {
    this.calls.length = 0
  }
}

export interface RecordingCanvas {
  readonly canvas: HTMLCanvasElement
  readonly recording: RecordingContext
  /** Every canvas the code under test made through this one's document, in order. */
  readonly made: RecordingCanvas[]
}

export interface RecordingCanvasOptions {
  /** Whether the canvas's document can make more canvases (default yes). */
  readonly offscreen?: boolean
  /** Whether getContext('2d') answers (default yes). */
  readonly context?: boolean
}

/** A canvas element that draws into a RecordingContext. */
export function recordingCanvas(width = 512, height = 448, options: RecordingCanvasOptions = {}, made: RecordingCanvas[] = []): RecordingCanvas {
  const element: Record<string, unknown> = { width, height, tagName: 'CANVAS' }
  const recording = new RecordingContext(element)
  element.getContext = (kind: string) => (kind === '2d' && options.context !== false ? recording.ctx : null)
  element.ownerDocument = {
    createElement: (tag: string) => {
      if (tag !== 'canvas' || options.offscreen === false) return null
      const child = recordingCanvas(300, 150, options, made)
      made.push(child)
      return child.canvas
    },
  }
  return { canvas: element as unknown as HTMLCanvasElement, recording, made }
}

// ── the scene kit ─────────────────────────────────────────────────────────

let nextId = 5000

/** A test round in any world: blocks, ledges, a pit, the two starts. */
export const KIT_MAP: readonly string[] = [
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#..........########............#',
  '#..........#...................#',
  '#..........#...................#',
  '#..........#.......=======.....#',
  '#..............................#',
  '#..............................#',
  '#======.................=======#',
  '#..............................#',
  '#..............................#',
  '#.....###..............#.......#',
  '#.....###..............#.......#',
  '#.....###.......=====..#...#...#',
  '#......................#.......#',
  '#..............................#',
  '#.........======.......#.......#',
  '#......................#.......#',
  '#......................#.......#',
  '#..##..................#.......#',
  '#..##....1.............#.2.....#',
  '#############....###############',
]

/** The kit map as a round of `world`; a bonus room gets ten honey drops across an open row. */
export function kitRound(world: WorldId, kind: RoundDefinition['kind'] = 'normal', id = `${world}-kit`): RoundDefinition {
  const map = [...KIT_MAP]
  if (kind === 'bonus') map[11] = `#${Array.from({ length: 30 }, (_, i) => (i % 3 === 1 ? '*' : '.')).join('')}#`
  return { id, name: `Kit ${world}`, world, kind, map, gather: { col: 15, row: 4 } }
}

/** The rows a tall kit round climbs through, top first, repeating: open air,
 *  a ledge with a trampoline beside it, a ledge on the other side. */
const KIT_CLIMB: readonly string[] = [
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#.....======........^^.........#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '#.........^.......=======......#',
]

/** A tall test round, `rows` rows high (up to 78): the kit map on its bottom
 *  screen standing on a solid floor, and above it the climb, a ledge every
 *  few rows and a trampoline on some of them. */
export function kitTallRound(world: WorldId, rows = MAX_ROUND_ROWS, id = `${world}-tall-kit`): RoundDefinition {
  const map: string[] = []
  for (let row = 0; row < rows - KIT_MAP.length; row++) map.push(KIT_CLIMB[row % KIT_CLIMB.length])
  map.push(...KIT_MAP.slice(0, -1), '#'.repeat(ROUND_COLUMNS))
  return { id, name: `Tall kit ${world}`, world, kind: 'normal', map, gather: { col: 15, row: 4 } }
}

/** The same round with trampolines added on its bottom screen: two cells on
 *  the floor right of the yellow bee's start, and two floating in the open. */
export function kitTrampolines(definition: RoundDefinition): RoundDefinition {
  const map = [...definition.map]
  const put = (row: number, from: number, to: number): void => {
    const line = map[row]
    if (!line) return
    let next = line
    for (let col = from; col <= to; col++) if (next[col] === '.') next = `${next.slice(0, col)}^${next.slice(col + 1)}`
    map[row] = next
  }
  put(map.length - 2, 18, 19)
  put(map.length - 7, 3, 4)
  return { ...definition, id: `${definition.id}-trampolines`, map }
}

export function kitWorld(definition: RoundDefinition, index = 0, players: PlayerState[] = []): World {
  return createWorld({ index, definition, lap: 1, seed: 11, players })
}

/** A bee standing with its feet at `bottom`, centred on `centerX`. */
export function kitBee(slot: PlayerSlot, centerX: number, bottom: number, over: Partial<PlayerState> = {}): PlayerState {
  const bee = createPlayer(slot)
  bee.body = { x: centerX - PLAYER_WIDTH / 2, y: bottom - PLAYER_HEIGHT, w: PLAYER_WIDTH, h: PLAYER_HEIGHT }
  bee.phase = 'playing'
  bee.grounded = true
  return Object.assign(bee, over)
}

export function kitPest(kind: EnemyKind, centerX: number, bottom: number, over: Partial<EnemyState> = {}): EnemyState {
  const pest: EnemyState = {
    id: nextId++, kind, body: { x: centerX - 12, y: bottom - 24, w: 24, h: 24 }, vx: 0, vy: 0, facing: -1, grounded: true,
    phase: 'active', phaseTime: 2, action: kind === 'wasp' || kind === 'moth' ? 'fly' : kind === 'spider' ? 'hang' : 'walk',
    actionTime: 1, angry: false, cooldown: 0, home: { x: centerX - 12, y: bottom - 24 }, anchor: { x: centerX, y: 0 },
    wave: 0, bubbleId: 0, chain: 0, defeatedBy: -1, shielded: false, stun: 0, stunChain: 0, minion: false,
    powered: false, defeatCause: 'other',
  }
  return Object.assign(pest, over)
}

export function kitBubble(x: number, y: number, cargo: BubbleCargo = { type: 'empty' }, over: Partial<BubbleState> = {}): BubbleState {
  const bubble: BubbleState = {
    id: nextId++, x, y, vx: 0, vy: -20, phase: 'float', phaseTime: 1, age: 2, life: 14, owner: 0, cargo, trapped: 0,
    escapeAt: ESCAPE_TIME, chainId: 0, poppedBy: -1, popDelay: 0, shotSpeed: 0, shotTime: 0, shotAngle: 0, bossShot: false,
    squash: 0, rising: false, trapHold: 1,
  }
  return Object.assign(bubble, over)
}

/** A pest caught in a bubble, both added to the world. */
export function kitTrap(world: World, kind: EnemyKind, x: number, y: number, seconds = 2): { pest: EnemyState; bubble: BubbleState } {
  const pest = kitPest(kind, x, y + 12, { phase: 'trapped' })
  const bubble = kitBubble(x, y, { type: 'enemy', enemyId: pest.id }, { trapped: seconds })
  pest.bubbleId = bubble.id
  world.enemies.push(pest)
  world.bubbles.push(bubble)
  return { pest, bubble }
}

export function kitTreat(treat: TreatKind, centerX: number, bottom: number, over: Partial<ItemState> = {}): ItemState {
  const item: ItemState = {
    id: nextId++, kind: 'treat', treat, power: null, value: 500, body: { x: centerX - 8, y: bottom - 16, w: 16, h: 16 },
    vy: 0, grounded: true, age: 1, life: 10, floating: false, shielded: false,
    keepsake: null, passive: null, row: null, source: 'drop', large: false,
  }
  return Object.assign(item, over)
}

export function kitPower(power: PowerUpKind, centerX: number, bottom: number): ItemState {
  return {
    id: nextId++, kind: 'power', treat: null, power, value: 100, body: { x: centerX - 8, y: bottom - 16, w: 16, h: 16 },
    vy: 0, grounded: true, age: 1, life: 12, floating: false, shielded: false,
    keepsake: null, passive: null, row: null, source: 'drop', large: false,
  }
}

export function kitShot(kind: ProjectileKind, x: number, y: number, vx: number, vy = 0): ProjectileState {
  const w = kind === 'stinger' ? 12 : kind === 'spark' ? 14 : 10
  const h = kind === 'stinger' ? 4 : kind === 'spark' ? 14 : 10
  return { id: nextId++, kind, body: { x: x - w / 2, y: y - h / 2, w, h }, vx, vy, age: 0.5, owner: kind === 'spark' ? 0 : -1, chainId: 0, spent: false, aim: null }
}

export function kitFlood(x: number, y: number, direction: 1 | -1 = 1): FloodState {
  const trail: { x: number; y: number }[] = []
  for (let i = 0; i < 12; i++) trail.push({ x: x - direction * i * 8, y })
  return { id: nextId++, owner: 0, chainId: 1, direction, head: { x, y }, falling: false, trail, age: 1, life: 6, spent: false }
}

export function kitSmoke(x: number, y: number, presence = 1): ChaserState {
  return { id: nextId++, x, y, vx: 30, vy: 10, age: 3, speed: 40, presence, leaving: false }
}

export function kitMoth(centerX: number, centerY: number, over: Partial<BossState> = {}): BossState {
  const boss: BossState = {
    body: { x: centerX - 32, y: centerY - 26, w: 64, h: 52 }, vx: 40, vy: 30, hp: 30, maxHp: 40, phase: 'flying',
    phaseTime: 3, stormTimer: 2, spawnTimer: 5, flash: 0, facing: 1, defeated: false,
    kind: 'wax-moth', move: 'fly', moveTime: 0, cooldown: 0, grounded: false, parts: [], trail: [], strike: null,
    anchor: { x: centerX, y: 0 }, target: { x: centerX, y: centerY }, stage: 1, wandering: false,
  }
  return Object.assign(boss, over)
}

export interface KitReadout {
  state?: GameState
  stateTime?: number
  transition?: TransitionView | null
  players?: readonly PlayerState[]
  playerCount?: number
  roundIndex?: number
  lap?: number
  rounds?: readonly RoundDefinition[]
  continueTime?: number
  stir?: number
  detour?: GameReadout['detour']
  difficulty?: GameReadout['difficulty']
  continuesLeft?: number
  trapHoldNote?: string | null
  slot?: GameReadout['slot']
  lastBoss?: GameReadout['lastBoss']
  clearLength?: number
  shop?: GameReadout['shop']
  /** The world's keepsake slots (d§4.3); left off the readout when not given. */
  keepsakeSlots?: GameReadout['keepsakeSlots']
  charm?: GameReadout['charm']
}

/** A readout of `world` as the game would hand it over (playing, unless told otherwise). */
export function kitReadout(world: World, over: KitReadout = {}): GameReadout {
  const players = over.players ?? world.players
  const readout: GameReadout = {
    state: over.state ?? 'playing',
    stateTime: over.stateTime ?? 1,
    world,
    transition: over.transition ?? null,
    players,
    playerCount: over.playerCount ?? Math.max(1, players.length),
    roundIndex: over.roundIndex ?? world.index,
    lap: over.lap ?? 1,
    rounds: over.rounds ?? [world.definition],
    continueTime: over.continueTime ?? 0,
    stir: over.stir ?? world.stir,
    detour: over.detour ?? null, honey: 0, seed: 0, shop: over.shop ?? null, slot: over.slot ?? null, lastBoss: over.lastBoss ?? null,
    difficulty: over.difficulty ?? 'normal', continuesLeft: over.continuesLeft ?? Infinity, passives: [],
    trapHoldNote: over.trapHoldNote ?? null, clearLength: over.clearLength ?? CLEAR_TIME, climb: null,
    charm: over.charm ?? world.charm, keepsakeSlots: over.keepsakeSlots ?? null,
  }
  return readout
}

/** A world with something of every kind in it: the busiest frame the art draws. */
export function busyWorld(definition: RoundDefinition, index = 0, bees: 1 | 2 = 2): World {
  const world = kitWorld(definition, index)
  world.players.push(kitBee(0, 160, 400, { score: 48210, lives: 4, letters: [true, true, false, true, false] }))
  if (bees === 2) world.players.push(kitBee(1, 420, 400, { score: 31900, lives: 2, grounded: false, vy: -200 }))
  world.enemies.push(kitPest('ant', 60, 368, { angry: true }), kitPest('beetle', 300, 400), kitPest('spider', 200, 120))
  kitTrap(world, 'wasp', 250, 120, 3)
  kitTrap(world, 'hornet', 380, 140, 8)
  world.bubbles.push(
    kitBubble(280, 80),
    kitBubble(306, 84, { type: 'letter', letter: 2 }),
    kitBubble(330, 90, { type: 'special', special: 'honey' }),
    kitBubble(300, 200, { type: 'empty' }, { phase: 'shot', vx: 300 }),
  )
  world.items.push(kitTreat('honey-jar', 230, 400), kitPower('clover', 300, 400))
  world.projectiles.push(kitShot('stinger', 330, 300, -150), kitShot('spark', 200, 360, 280))
  world.floods.push(kitFlood(140, 400))
  world.chasers.push(kitSmoke(60, 60))
  return world
}
