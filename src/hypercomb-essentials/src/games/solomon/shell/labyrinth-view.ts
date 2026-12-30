import type { Engine } from '../engine/engine.js'
import { TILE } from '../engine/constants.js'
import { WALL, BRICK, CRACKED, type Cell, type LevelDef } from '../rooms/room-format.js'
import { SKILL_NAMES } from '../places/skill-names.js'
import { bakeRoomRelic, bakeRoomTile, ROOM_GATE_SHIMMER_CSS, ROOM_RELIC_FALLBACK, ROOM_TILE_FALLBACK, ROOM_TILE_VARIANTS, type RoomTileKind } from '../art/labyrinth-tiles.js'
import { LABYRINTHS, ROOMS, describeRequirement, squareEntrance, type RoomDef } from '../rooms/labyrinth-rooms.js'
import { LabyrinthJourney } from '../places/labyrinth-journey.js'
import type { PlaceSeed } from '../places/place.js'
import { PlaceVeil, VEIL_ZOOM, veilGridPicture, type VeilDirection, type VeilLeg, type VeilRgb } from './place-veil.js'
import { Renderer } from '../art/renderer.js'
import { type LoadedTileRoom, syncTerrain } from '../hive/tile-surface.js'
import { DEFAULT_OPTIONS } from '../hive/options-doc.js'
import { NOTHING_OFF } from '../parts/parts-switch.js'
import { drawItemIcon } from '../art/item-sprites.js'
import { HELD_CSS, heldItems, mountHeldRow, type HeldRow } from './held-items.js'
import { HeldTooltip } from './held-tooltip.js'

// ── a door is WHERE IT LEADS ─────────────────────────────────────────────
//
// Jaime, 2026-09-11: "there's not like a right or left up or down … there's
// just a door that you go through. Remove the symbols and keep the door; you
// can change the colours … and even the shapes so we can add some elements
// that make it easier to navigate." So a door wears no glyph. Its colour and
// its shape are hashed from the room it leads TO, and the same room's own
// door back wears the colour of where IT leads — so "the green round door"
// always means the same place, from either side.

/** A place's seed as a canvas, one pixel per square. */
function seedCanvas(seed: PlaceSeed): HTMLCanvasElement | null {
  if (seed.cols < 1 || seed.rows < 1 || seed.rgb.length < seed.cols * seed.rows * 3) return null
  const canvas = document.createElement('canvas')
  canvas.className = 'sol-door-seed'
  canvas.width = seed.cols
  canvas.height = seed.rows
  canvas.setAttribute('aria-hidden', 'true')
  let context: CanvasRenderingContext2D | null = null
  try { context = canvas.getContext('2d') } catch { context = null }
  if (!context) return canvas
  const image = context.createImageData(seed.cols, seed.rows)
  for (let cell = 0; cell < seed.cols * seed.rows; cell++) {
    image.data[cell * 4] = seed.rgb[cell * 3]!
    image.data[cell * 4 + 1] = seed.rgb[cell * 3 + 1]!
    image.data[cell * 4 + 2] = seed.rgb[cell * 3 + 2]!
    image.data[cell * 4 + 3] = 255
  }
  context.putImageData(image, 0, 0)
  return canvas
}

export const DOOR_SHAPES = ['arch', 'round', 'peak', 'gate', 'keyhole'] as const
export type DoorShape = typeof DOOR_SHAPES[number]

const hashWord = (word: string): number => {
  let h = 2166136261
  for (let i = 0; i < word.length; i++) { h ^= word.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return h
}
const hexHue = (hex: string): number => {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (!d) return 0
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return Math.round(h * 60) % 360
}
/** Every authored room's hue: its labyrinth's own colour, turned by the
 *  room's place among its siblings, so no two doors of one labyrinth can
 *  look alike. A room the authored set does not know is hashed instead. */
const ROOM_HUES = new Map<string, number>()
for (const labyrinth of LABYRINTHS) {
  const siblings = ROOMS.filter(room => room.labyrinthId === labyrinth.id)
  siblings.forEach((room, index) => ROOM_HUES.set(room.id, Math.round(hexHue(labyrinth.color) + index * 360 / siblings.length) % 360))
}
/** A hue in [0, 360) for the room a door leads to. */
export const doorHue = (targetRoomId: string): number =>
  ROOM_HUES.get(targetRoomId) ?? Math.round((hashWord(targetRoomId) % 360 + (hashWord(targetRoomId) >>> 9) * 137.508) % 360)
export const doorShape = (targetRoomId: string): DoorShape => DOOR_SHAPES[(hashWord(targetRoomId) >>> 4) % DOOR_SHAPES.length]!

// ── the room as the veil sees it ─────────────────────────────────────────
//
// Warps between rooms go through the shell's PlaceVeil (place-veil.ts), the
// one way into any place. A room describes itself to it as one colour per
// tile: its terrain as it stands now, its doors in their own hues, its
// uncollected relics gold. The same colours seed the doors.

type VeilTile = { readonly col: number; readonly row: number; readonly color: VeilRgb }
const rgb = (hex: string): VeilRgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const AIR = rgb('#263b5c'), STONE = rgb('#c9d3e6'), CLAY = rgb('#e9b56c'), GOLD = rgb('#ffe599')
const hslToRgb = (h: number, s: number, l: number): VeilRgb => {
  const k = (n: number): number => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}
const mix = (a: VeilRgb, b: VeilRgb, t: number): VeilRgb => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]
const doorOrigin = (door: Cell | undefined, level: LevelDef): readonly [number, number] =>
  door ? [(door.col + 0.5) / level.cols, (door.row + 0.5) / level.rows] : [0.5, 0.5]

/** One plate per native child layer. The transparent canvas contains actors
 *  only; collision and plate terrain share the hydrated room's tile grid. */
export class LabyrinthRoomView {
  readonly element = document.createElement('section')
  readonly #board = document.createElement('div')
  readonly #hall = document.createElement('canvas')
  readonly #hallCtx = this.#hall.getContext('2d')
  readonly #canvas = document.createElement('canvas')
  readonly #caption = document.createElement('div')
  readonly #hint = document.createElement('div')
  readonly #depths = document.createElement('div')
  readonly #meter = document.createElement('progress')
  readonly #stats = document.createElement('span')
  readonly #prompt = document.createElement('div')
  readonly #journey: LabyrinthJourney
  /** What the traveller holds, between the stats and the candle. */
  readonly #held: HeldRow
  /** The tooltip this view made for itself, when it was handed none. */
  readonly #ownTooltip: HeldTooltip | null
  readonly #observer: ResizeObserver
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #renderer: Renderer | null
  #loaded: LoadedTileRoom | null = null
  #tiles: HTMLDivElement[] = []
  #descriptions: string[] = []
  /** Whether a square leads somewhere, and the map of where — null when it
   *  does not. */
  readonly #inside: (entrance: string) => { readonly seed: PlaceSeed | null } | null
  /** The seated squares of the room last drawn, by square index. */
  #insideRoom = ''
  #insideSquares = new Map<number, { readonly entrance: string; readonly seed: PlaceSeed | null }>()
  #scale = 1
  #frameKey = ''
  #promptKey = ''
  #tilePx = TILE

  constructor(
    host: HTMLElement, journey: LabyrinthJourney, onDoor: (id: string) => void,
    inside: (entrance: string) => { readonly seed: PlaceSeed | null } | null = () => null, tooltip?: HeldTooltip,
  ) {
    this.#journey = journey
    this.#inside = inside
    this.element.className = 'sol-native-room'
    const head = document.createElement('div')
    head.className = 'sol-room-heading'
    this.#caption.className = 'sol-room-caption'
    this.#depths.className = 'sol-room-depths'
    this.#depths.setAttribute('aria-label', 'Chambers and depths')
    head.append(this.#caption, this.#depths)
    const viewport = document.createElement('div')
    viewport.className = 'sol-room-viewport'
    this.#board.className = 'sol-room-board'
    this.#board.setAttribute('role', 'grid')
    this.#board.addEventListener('click', event => {
      const door = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-door]')
      if (door?.dataset['door']) onDoor(door.dataset['door'])
    })
    this.#canvas.className = 'sol-room-actors'
    this.#canvas.setAttribute('aria-hidden', 'true')
    this.#hall.className = 'sol-room-hall'
    this.#hall.setAttribute('aria-hidden', 'true')
    this.#board.append(this.#hall, this.#canvas)
    this.#prompt.className = 'sol-room-prompt'
    this.#prompt.hidden = true
    this.#board.append(this.#prompt)
    viewport.append(this.#board)
    const foot = document.createElement('div')
    foot.className = 'sol-room-status'
    this.#meter.max = 10000
    this.#meter.setAttribute('aria-label', 'Candle')
    this.#ownTooltip = tooltip ? null : new HeldTooltip(this.element)
    foot.append(this.#stats)
    this.#held = mountHeldRow(foot, { tooltip: tooltip ?? this.#ownTooltip!, paint: drawItemIcon })
    foot.append(this.#meter)
    this.#hint.className = 'sol-room-hint'
    this.element.append(head, viewport, foot, this.#hint)
    host.append(this.element)
    this.#ctx = this.#canvas.getContext('2d')
    this.#renderer = this.#ctx ? new Renderer(this.#ctx) : null
    this.#observer = new ResizeObserver(() => this.#fit())
    this.#observer.observe(this.#board)
  }

  /** The board: what the veil scales when a warp leaves or arrives here. */
  get board(): HTMLElement { return this.#board }

  /** The leg that leaves the room on show, scaled around the door Wren took
   *  (the journey has already moved: its arrival door is that door's far
   *  side). Coming out by another way, the room shrinks about its centre. */
  leaveLeg(direction: VeilDirection): VeilLeg | null {
    const loaded = this.#loaded
    if (!loaded) return null
    const next = this.#journey.room
    const taken = next ? loaded.room.doors.find(door => door.targetRoomId === next.id && door.targetDoorId === this.#journey.arrivalDoor) : undefined
    return { element: this.#board, picture: this.picture(loaded.room), origin: doorOrigin(taken, loaded.level), scale: VEIL_ZOOM[direction].leave }
  }

  /** The leg that arrives in a room, settling from around the door Wren arrives by. */
  arriveLeg(loaded: LoadedTileRoom, direction: VeilDirection): VeilLeg {
    const arrival = loaded.room.doors.find(door => door.id === this.#journey.arrivalDoor)
    return { element: this.#board, picture: this.picture(loaded.room), origin: doorOrigin(arrival, loaded.level), scale: VEIL_ZOOM[direction].arrive }
  }

  /** Warps from the room on show to `loaded` through the veil; the board
   *  changes rooms at the swap. */
  warp(veil: PlaceVeil, loaded: LoadedTileRoom, direction: VeilDirection = 'in'): void {
    const leave = this.leaveLeg(direction) ?? { element: this.#board, picture: null, origin: [0.5, 0.5] as const, scale: 1 }
    veil.play({ leave, arrive: this.arriveLeg(loaded, direction), onSwap: () => this.show(loaded) })
  }

  show(loaded: LoadedTileRoom): void {
    this.#board.style.transform = ''
    this.#loaded = loaded
    this.#frameKey = ''
    const { level, room } = loaded
    this.#board.style.setProperty('--cols', String(level.cols))
    this.#board.style.setProperty('--rows', String(level.rows))
    this.#board.style.aspectRatio = `${level.cols} / ${level.rows}`
    this.#board.style.setProperty('--room-ratio', String(level.cols / level.rows))
    this.#board.dataset['room'] = room.id
    this.#board.dataset['depth'] = String(room.depth)
    this.#board.dataset['cell'] = loaded.roomSegments.join('/')
    this.#board.setAttribute('aria-label', `${level.name}, ${level.cols} by ${level.rows} tiles`)
    this.#board.setAttribute('aria-colcount', String(level.cols))
    this.#board.setAttribute('aria-rowcount', String(level.rows))
    for (const tile of this.#tiles) tile.remove()
    this.#tiles = []
    this.#descriptions = []
    for (const tile of loaded.tiles) {
      const plate = document.createElement('div')
      plate.className = 'sol-game-tile'
      plate.dataset['cell'] = tile.segments.join('/')
      plate.setAttribute('role', 'gridcell')
      plate.setAttribute('aria-colindex', String(tile.col + 1))
      plate.setAttribute('aria-rowindex', String(tile.row + 1))
      plate.style.gridColumn = String(tile.col + 1)
      plate.style.gridRow = String(tile.row + 1)
      this.#board.insertBefore(plate, this.#canvas)
      this.#tiles.push(plate)
    }
    this.#caption.textContent = `${level.name} · Depth ${room.depth}`
    this.#depths.replaceChildren()
    for (const known of this.#journey.rooms.values()) {
      if (known.labyrinthId !== room.labyrinthId) continue
      const card = document.createElement('span')
      card.textContent = `${known.depth} · ${this.#journey.visited.has(known.id) ? known.level.name : 'Unexplored'}`
      card.className = known.id === room.id ? 'current' : ''
      card.style.setProperty('--depth', String(known.depth))
      this.#depths.append(card)
    }
    this.#fit()
  }

  /** The room as the veil sees it: one colour per tile. */
  picture(room: RoomDef): ReturnType<typeof veilGridPicture> {
    const tiles = this.#roomTiles(room), { cols, rows } = room.level
    return veilGridPicture(cols, rows, (col, row) => tiles[row * cols + col]?.color ?? AIR)
  }

  /** The tile colours a room pixelates from, one per tile: its terrain as it
   *  stands now (laid stones included), its doors in their own colours,
   *  its uncollected relics gold. */
  #roomTiles(room: RoomDef): VeilTile[] {
    const { cols, rows } = room.level
    const grid = this.#journey.engines.get(room.id)?.grid ?? room.level.tiles
    return Array.from({ length: cols * rows }, (_, index) => {
      const col = index % cols, row = Math.floor(index / cols), code = grid[index] ?? 0
      const door = room.doors.find(d => d.col === col && d.row === row)
      const relic = room.relics.find(r => r.col === col && r.row === row && !this.#journey.collected(r.id))
      const color = door ? hslToRgb(doorHue(door.targetRoomId), 0.6, 0.5)
        : relic ? GOLD
        : code === WALL ? STONE
        : code === BRICK || code === CRACKED ? CLAY
        : AIR
      return { col, row, color }
    })
  }

  /** THE SEED. Jaime: "an entrance shows a seed of its inside before you
   *  enter, so what you zoom toward is what you arrive in." A door carries a
   *  pixel map of the room beyond, one pixel per tile, tinted its own hue. */
  #seed(room: RoomDef): HTMLCanvasElement {
    const seed = document.createElement('canvas')
    seed.className = 'sol-door-seed'
    seed.width = room.level.cols
    seed.height = room.level.rows
    seed.setAttribute('aria-hidden', 'true')
    const ctx = seed.getContext('2d')
    if (ctx) {
      const tint = hslToRgb(doorHue(room.id), 0.55, 0.45)
      for (const tile of this.#roomTiles(room)) {
        const [r, g, b] = mix(tile.color, tint, 0.3)
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
        ctx.fillRect(tile.col, tile.row, 1, 1)
      }
    }
    return seed
  }

  render(time: number): void {
    const loaded = this.#loaded, engine = this.#journey.engine
    if (!loaded || !engine || this.#journey.room?.id !== loaded.room.id) return
    const room = loaded.room
    syncTerrain(loaded, engine.grid)
    if (this.#insideRoom !== room.id) {
      this.#insideRoom = room.id
      this.#insideSquares.clear()
      loaded.tiles.forEach((cell, index) => {
        const entrance = squareEntrance(room.id, cell), inside = this.#inside(entrance)
        if (inside) this.#insideSquares.set(index, { entrance, seed: inside.seed })
      })
    }
    for (let i = 0; i < loaded.tiles.length; i++) {
      const cell = loaded.tiles[i], plate = this.#tiles[i]
      const inside = this.#insideSquares.get(i)
      const door = room.doors.find(d => d.col === cell.col && d.row === cell.row)
      const relic = room.relics.find(r => r.col === cell.col && r.row === cell.row && !this.#journey.collected(r.id))
      const gate = room.gates?.find(g => g.col === cell.col && g.row === cell.row)
      const terrain = cell.code === WALL ? 'wall' : cell.code === BRICK ? 'brick' : cell.code === CRACKED ? 'cracked' : 'air'
      const locked = !!door && !this.#journey.canPass(door)
      const gateLocked = !!gate && !this.#journey.has(gate.requires)
      const variant = (cell.col * 7 + cell.row * 13) % ROOM_TILE_VARIANTS
      const description = `${terrain}|${door?.id ?? ''}|${locked}|${door ? this.#journey.visited.has(door.targetRoomId) : ''}|${relic?.id ?? ''}|${gateLocked}|${this.#tilePx}|${variant}|${inside ? 'in' : ''}`
      if (description === this.#descriptions[i]) continue
      this.#descriptions[i] = description
      plate.dataset['terrain'] = terrain
      plate.classList.toggle('is-gate', gateLocked)
      plate.replaceChildren()
      // The whole wall is one drawing. Keep interactive plates above it.
      const bakeKind: RoomTileKind | null = gateLocked ? 'gate' : terrain === 'brick' || terrain === 'cracked' ? terrain : null
      if (bakeKind) {
        const bg = bakeRoomTile(bakeKind, variant, this.#tilePx)
        plate.style.backgroundImage = bg ? `url(${bg})` : ''
        plate.style.backgroundColor = bg ? '' : ROOM_TILE_FALLBACK[bakeKind]
      } else {
        plate.style.backgroundImage = ''
        plate.style.backgroundColor = terrain === 'wall' && !this.#hallCtx ? ROOM_TILE_FALLBACK.wall : ''
      }
      let label = terrain === 'air' ? 'Open tile' : terrain === 'wall' ? 'Stone tile' : 'Wright-stone'
      if (gateLocked && gate) {
        const mark = document.createElement('span')
        mark.className = 'sol-gate-mark'
        const markPx = Math.max(8, Math.round(this.#tilePx * 0.6))
        const markUrl = bakeRoomTile('gate', variant, markPx)
        mark.style.backgroundImage = markUrl ? `url(${markUrl})` : ''
        mark.style.backgroundColor = markUrl ? '' : ROOM_TILE_FALLBACK.gate
        plate.append(mark)
        label = `Shrine barrier: ${describeRequirement(gate.requires)}`
      }
      if (door) {
        const target = this.#journey.rooms.get(door.targetRoomId)
        const delta = (target?.depth ?? room.depth) - room.depth
        const known = this.#journey.visited.has(door.targetRoomId)
        const passage = document.createElement('button')
        // No glyph: the door IS its colour and shape (see the header). A door
        // whose far side you have already stood in glows a little — you know
        // that one.
        passage.className = `sol-passage ${delta < 0 ? 'out' : delta === 0 ? 'across' : 'in'}${locked ? ' locked' : ''}${known ? ' known' : ''}`
        passage.dataset['door'] = door.id
        passage.dataset['shape'] = doorShape(door.targetRoomId)
        passage.style.setProperty('--door-h', String(doorHue(door.targetRoomId)))
        label = `Door to ${target?.level.name ?? 'a chamber'}, depth ${target?.depth ?? room.depth}${locked ? ` — needs ${this.#journey.has(door.requires) ? 'this room’s key' : describeRequirement(door.requires)}` : known ? ' — you have been there' : ''}`
        passage.title = label
        passage.setAttribute('aria-label', label)
        if (target) passage.append(this.#seed(target))
        plate.append(passage)
      }
      if (inside && !door) {
        // A square the story made lead elsewhere: look into it and see a map
        // of where, then step into it (or walk against it, if it is stone).
        const opening = document.createElement('span')
        opening.className = 'sol-passage in sol-seated'
        opening.dataset['shape'] = doorShape(inside.entrance)
        opening.style.setProperty('--door-h', String(doorHue(inside.entrance)))
        const map = inside.seed ? seedCanvas(inside.seed) : null
        if (map) opening.append(map)
        plate.append(opening)
        label += terrain === 'air' ? ' — a way into another place: step in' : ' — a way into another place: walk into it'
      }
      if (relic) {
        const gem = document.createElement('span')
        gem.className = `sol-relic ${relic.kind}`
        const relicUrl = bakeRoomRelic(relic.kind, this.#tilePx, relic.point ?? 0)
        gem.style.backgroundImage = relicUrl ? `url(${relicUrl})` : ''
        gem.style.backgroundColor = relicUrl ? '' : ROOM_RELIC_FALLBACK[relic.kind]
        if (relic.kind === 'triangle') gem.style.transform = `rotate(${(relic.point ?? 0) * 60}deg)`
        plate.append(gem)
        label += `, ${relic.kind === 'triangle' ? `wedge ${Number(relic.point) + 1}` : relic.kind === 'hexagon' ? 'heart cell' : 'the Hexagon'}`
      }
      plate.title = label
      plate.setAttribute('aria-label', label)
    }
    if (this.#ctx && this.#renderer) {
      this.#ctx.setTransform(1, 0, 0, 1, 0, 0)
      this.#ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height)
      this.#ctx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
      if (this.#hallCtx) {
        this.#hallCtx.setTransform(this.#scale, 0, 0, this.#scale, 0, 0)
        this.#renderer.drawHall(this.#hallCtx, engine, time)
      }
      this.#renderer.drawActors(engine, time)
    }
    this.#meter.max = engine.level.lifeStart ?? 10000
    this.#meter.value = engine.life
    const door = this.#journey.nearDoor()
    const doorTarget = door ? this.#journey.rooms.get(door.targetRoomId) : undefined
    const text = engine.state === 'gameover' ? 'Try again with R. Your knowledge and collected pieces stay with you.'
      : door && door.id === this.#journey.arrivalDoor ? 'Step away from this door, and back into it, to return.'
      : door ? (this.#journey.canPass(door) ? `A door to ${doorTarget?.level.name ?? 'another chamber'} — walk through.` : this.#journey.lockMessage(door))
      : 'Arrows / WASD move · Space jump · Z lay / lift stone · X ember · walk into a door to pass through · M world'
    const gear = [engine.weapon, engine.spell].filter((skill): skill is NonNullable<typeof skill> => !!skill).map(skill => SKILL_NAMES[skill]).join(' / ')
    const stats = `Lives ${engine.lives} · Score ${engine.score.toLocaleString()} · Embers ${engine.ammo.length}${gear ? ` · ${gear}` : ''}`
    const frameKey = `${text}|${stats}`
    if (frameKey !== this.#frameKey) {
      this.#frameKey = frameKey
      this.#stats.textContent = stats
      this.#hint.textContent = text
    }
    this.#updatePrompt(engine)
    this.#held.update(heldItems(engine, this.#journey, null, DEFAULT_OPTIONS, NOTHING_OFF))
  }

  /** The beside-prompt for a stele/chest/barrier — the same visual and
   *  interaction contract as `.sol-chamber-cue`/`.sol-rpg-cue` across the
   *  island and chambers (M9): a bubble beside the target's cell, no key hint
   *  on a tag, "E to <verb>" on an act. Anchored from `engine.nearInteractable()`
   *  or, off reach of one, from a sealed barrier under Wren's own wand target.
   *  Never a second tile-bake glyph (M24) — this is the ONE place any of the
   *  three gets words. */
  #updatePrompt(engine: Engine): void {
    const near = engine.nearInteractable()
    let cell: Cell | null = null, text = '', action: 'act' | 'tag' = 'act'
    if (near && near.gives) {
      cell = near
      text = `${SKILL_NAMES[near.gives]} · E to ${near.kind === 'chest' ? 'take' : 'read'}`
      action = 'act'
    } else {
      const target = engine.targetCell()
      const barrier = engine.items.find(it => it.kind === 'barrier' && it.col === target.col && it.row === target.row && engine.solidAt(it.col, it.row))
      if (barrier?.needs) {
        cell = barrier
        text = `Sealed stone · it knows the ${SKILL_NAMES[barrier.needs]}`
        action = 'tag'
      }
    }
    const key = cell ? `${cell.col}/${cell.row}|${text}|${action}` : ''
    if (key === this.#promptKey) return
    this.#promptKey = key
    this.#prompt.hidden = !cell
    if (!cell) return
    this.#prompt.textContent = text
    this.#prompt.dataset['action'] = action
    this.#prompt.style.left = `${(cell.col + 0.5) * this.#tilePx}px`
    this.#prompt.style.top = `${cell.row * this.#tilePx}px`
    this.#prompt.classList.toggle('is-below', cell.row * this.#tilePx < this.#board.getBoundingClientRect().height * 0.3)
  }

  #fit(): void {
    const loaded = this.#loaded
    if (!loaded) return
    const width = this.#board.getBoundingClientRect().width || loaded.level.cols * TILE
    this.#scale = width / (loaded.level.cols * TILE) * Math.min(window.devicePixelRatio || 1, 2)
    this.#hall.width = this.#canvas.width = Math.max(1, Math.round(loaded.level.cols * TILE * this.#scale))
    this.#hall.height = this.#canvas.height = Math.max(1, Math.round(loaded.level.rows * TILE * this.#scale))
    // Bucketed to the nearest 4px so a 1px resize jitter doesn't thrash the bake cache.
    this.#tilePx = Math.round(Math.round(width / loaded.level.cols) / 4) * 4
  }

  dispose(): void {
    this.#board.style.transform = ''
    this.#observer.disconnect()
    this.#held.dispose()
    this.#ownTooltip?.dispose()
    this.element.remove()
  }
}

export const LABYRINTH_ROOM_CSS = `
.sol-native-room{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;gap:12px;color:#e8edff}
.sol-room-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.sol-room-caption{font-size:18px;font-weight:600}
.sol-room-depths{display:flex;gap:7px;font-size:11px;flex-wrap:wrap;perspective:400px}
.sol-room-depths span{padding:6px 9px;border:1px solid #7895ca44;border-radius:4px;background:#28426355;transform:translateY(calc(var(--depth)*2px));color:#c1d2e9}
.sol-room-depths .current{border-color:#6ee8cb;background:#255c65;color:#fff}
.sol-room-viewport{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:14px 24px;container-type:size;overflow:hidden}
.sol-room-board{position:relative;isolation:isolate;display:grid;grid-template-columns:repeat(var(--cols),1fr);grid-template-rows:repeat(var(--rows),1fr);width:min(100cqw,calc(100cqh * var(--room-ratio)));flex-shrink:0;background:#111522;border:1px solid #a98655;border-radius:4px;box-shadow:0 14px 42px #03071299}
.sol-room-hall{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1}
.sol-game-tile{position:relative;min-width:0;min-height:0;background:transparent;border:0;box-sizing:border-box}
.sol-game-tile[data-terrain=brick],.sol-game-tile[data-terrain=cracked]{background-size:100% 100%;background-repeat:no-repeat;border:1px solid #1c123022}
.sol-game-tile.is-gate{background-size:100% 100%;background-repeat:no-repeat;box-shadow:inset 0 0 10px #81dded}
${ROOM_GATE_SHIMMER_CSS}
.sol-gate-mark{position:absolute;inset:0;display:grid;place-items:center;background-size:60% 60%;background-repeat:no-repeat;background-position:center}
.sol-room-actors{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
.sol-room-prompt{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% - 6px));width:max-content;max-width:200px;padding:4px 9px;border-radius:4px;background:rgba(14,22,26,.86);border:1px solid rgba(255,240,200,.3);color:#fff4d6;font-size:11px;font-weight:600;text-align:center;box-shadow:0 4px 10px rgba(0,0,0,.35);pointer-events:none;z-index:4}
.sol-room-prompt[data-action=tag]{font-weight:500;color:#d9e6df;border-style:dashed}
.sol-room-prompt.is-below{transform:translate(-50%,14px)}
.sol-passage{--door-h:180;position:absolute;inset:4% 11% 0!important;width:78%;height:96%;overflow:hidden;border:2px solid hsl(var(--door-h) 75% 66%)!important;border-radius:50% 50% 3px 3px!important;background:radial-gradient(ellipse at 50% 40%,hsl(var(--door-h) 45% 42%),hsl(var(--door-h) 55% 12%) 78%)!important;color:transparent!important;padding:0!important;box-shadow:inset 0 0 8px hsl(var(--door-h) 80% 70% / .55),0 0 7px hsl(var(--door-h) 80% 60% / .35);cursor:pointer;font-size:0!important}
.sol-door-seed{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;opacity:.85;z-index:0;pointer-events:none}
.sol-passage:hover .sol-door-seed,.sol-passage.known .sol-door-seed{opacity:1}
.sol-passage[data-shape=round]{inset:6% 13% 2%!important;width:74%;height:92%;border-radius:50%!important}
.sol-passage[data-shape=peak]{border-radius:0!important;clip-path:polygon(50% 0,100% 34%,100% 100%,0 100%,0 34%);border-width:0!important;box-shadow:none;background:radial-gradient(ellipse at 50% 55%,hsl(var(--door-h) 45% 42%),hsl(var(--door-h) 55% 12%) 78%),hsl(var(--door-h) 75% 66%)!important;background-clip:content-box,border-box!important;padding:2px!important}
.sol-passage[data-shape=gate]{border-radius:4px!important;background:repeating-linear-gradient(90deg,transparent 0 22%,hsl(var(--door-h) 70% 62% / .55) 22% 30%),radial-gradient(ellipse at 50% 40%,hsl(var(--door-h) 45% 42%),hsl(var(--door-h) 55% 12%) 78%)!important}
.sol-passage[data-shape=keyhole]{inset:2% 16% 0!important;width:68%;height:98%;border-radius:50% 50% 4px 4px!important}
.sol-passage[data-shape=keyhole]:before{content:'';position:absolute;left:50%;top:44%;width:26%;height:44%;transform:translateX(-50%);background:hsl(var(--door-h) 60% 8%);border-radius:50% 50% 4px 4px;z-index:1}
.sol-passage.known{box-shadow:inset 0 0 8px hsl(var(--door-h) 80% 70% / .55),0 0 14px hsl(var(--door-h) 85% 65% / .7)}
.sol-passage.locked{filter:saturate(.35);opacity:.8;border-style:dashed!important}
.sol-passage.locked:after{content:'';position:absolute;inset:0;z-index:2;background:repeating-linear-gradient(-45deg,transparent 0 7px,hsl(var(--door-h) 30% 80% / .28) 7px 9px)}
.sol-relic{position:absolute;inset:0;display:grid;place-items:center;background-size:68% 68%;background-repeat:no-repeat;background-position:center;pointer-events:none}
.sol-room-status{display:flex;justify-content:space-between;gap:20px;align-items:center;font-size:13px;color:#bfcee5;padding:0 10px}
.sol-room-status progress{height:8px;width:30%;accent-color:#88dac1}
.sol-room-hint{font-size:12px;text-align:center;color:#b5c7dd;padding-bottom:4px}
${HELD_CSS}
@media(max-width:650px){.sol-room-heading{gap:7px}.sol-room-caption{font-size:15px}.sol-room-depths{font-size:9px}.sol-room-viewport{padding:10px}.sol-room-hint{font-size:10px}.sol-native-room{gap:8px}}
`
