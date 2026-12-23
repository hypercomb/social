// games/solomon/art/island-features.ts
//
// The ways in that the island painter bakes into the ground itself: cave
// mouths set into rock faces or under a grassy knoll, a stair climbing into
// the mountains, a trail tunnelling into a wood, the trodden gaps into a
// grove, a burrow, a well, a lantern by a door and the paving at the Tower's
// foot. A door whose look is baked has no sprite of its own; every other
// look is drawn as a sprite on the place layer.
//
// One honest rule holds every picture here: a feature may cover solid cells
// freely, but it never paints over open ground more than half a cell above
// its own way-in cell. Each feature carries its footprint, and every stroke
// is clipped to it, so the rule holds whatever ground it stands on.

import { isWalkableTerrain, type IslandPoint, type IslandTerrain } from '../places/island.js'
import type { WorldDefinition } from '../places/rpg-overworld.js'
import { WORLD_PALETTE, paletteInkWidth } from './world-palette.js'

/** The looks whose picture is painted into the ground, not drawn as a sprite. */
export const BAKED_LOOKS: ReadonlySet<string> = new Set<string>(['cave', 'pass', 'trail', 'hole', 'well', 'door'])

/** What a baked way in looks like. `tower` is only the paving at its foot
 *  (its sprite stands on the place layer); `grove` is a trodden gap into an
 *  area of old trees. */
export type FeatureLook = 'cave' | 'pass' | 'trail' | 'hole' | 'well' | 'door' | 'tower' | 'grove'
/** Which pass of the bake: under the tree crowns and houses, over them, or
 *  the part that rises into the row behind (drawn above the people). */
export type FeaturePass = 'under' | 'over' | 'above'
/** A cell as it is now. */
export type FeatureTerrain = (col: number, row: number) => IslandTerrain
/** A piece of a footprint, in cells. */
export interface FeatureRect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/** Where a way into an area opens on its edge, and which way leads in. */
export interface FeatureMouth { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number }

export interface IslandFeature {
  /** The place it belongs to (an area's gaps add their side: `<area>:<n>`). */
  readonly id: string
  /** The place whose own sprite this picture replaces, when it does. */
  readonly place: string
  readonly look: FeatureLook
  /** Where the way in stands on the island. */
  readonly x: number
  readonly y: number
  /** The way-in cell: open ground more than half a cell above its top edge is never painted. */
  readonly col: number
  readonly row: number
  /** Set into something solid above it: a cave cut into a rock face rather
   *  than under a knoll on open ground, or a door's lantern hung on a wall. */
  readonly inFace: boolean
  /** Into an area: where it opens and which way is in. */
  readonly mouth: FeatureMouth | null
  /** How far into the area the way runs, in cells. */
  readonly depth: number
  /** For the Tower's paving: the row of the road its worn path runs down to, or -1. */
  readonly roadRow: number
  /** A trail's area cells: the only ground its canopy shade darkens. */
  readonly cells: readonly (readonly [number, number])[]
  /** A pass: where its stair meets the ridge crest and the crest breaks
   *  into a notch, or null when no crest stands above it. */
  readonly notch: IslandPoint | null
  /** Everything it may paint, cell by cell. */
  readonly footprint: readonly FeatureRect[]
  /** True when the ground draws it and the place's own sprite stays hidden. */
  readonly baked: boolean
}

const P = WORLD_PALETTE
const TAU = Math.PI * 2
const HIGH: ReadonlySet<IslandTerrain> = new Set<IslandTerrain>(['rock', 'snow'])
/** How far the Tower's worn path looks for a road below its door. */
const ROAD_SEARCH = 8
const ROADS: ReadonlySet<IslandTerrain> = new Set<IslandTerrain>(['path', 'plaza', 'bridge'])
/** Every look a door may carry that a feature here paints. */
const DOOR_FEATURES: ReadonlySet<string> = new Set<string>([...BAKED_LOOKS, 'tower'])
/** How far the knoll and the mouth spread either side of the way in, in cells. */
const KNOLL_HALF = 0.85
/** Open ground above the way-in cell may be covered only this far. */
const HONEST_REACH = 0.5
/** How far a pass looks sideways and up for the crest its stair climbs to, in cells. */
const PASS_CREST_SIDE = 0.95
const PASS_CREST_RISE = 6
/** How high a pass's stair climbs when no crest stands above it, in cells. */
const PASS_PLAIN_RISE = 2.45
/** How far either side of a pass's notch the crest line breaks, in cells. */
const NOTCH_HALF_WIDTH = 0.36
const NOTCH_HALF_HEIGHT = 0.6

function hashText(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 16777619) >>> 0 }
  return hash / 4294967296
}

/** The parts of `reach` a feature may paint: whole cells where the ground
 *  is solid or level with its way in or below it; over open ground above
 *  it, only the band within half a cell of its top edge. */
export function featureFootprint(reach: FeatureRect, row: number, terrainAt: FeatureTerrain): FeatureRect[] {
  const rects: FeatureRect[] = []
  const limit = row - HONEST_REACH
  for (let r = Math.floor(reach.y0); r < reach.y1; r++) for (let c = Math.floor(reach.x0); c < reach.x1; c++) {
    const x0 = Math.max(reach.x0, c), x1 = Math.min(reach.x1, c + 1)
    let y0 = Math.max(reach.y0, r)
    const y1 = Math.min(reach.y1, r + 1)
    if (r < row && isWalkableTerrain(terrainAt(c, r))) y0 = Math.max(y0, limit)
    if (x1 > x0 && y1 > y0) rects.push({ x0, y0, x1, y1 })
  }
  return rects
}

function feature(id: string, place: string, look: FeatureLook, x: number, y: number, reach: FeatureRect, terrainAt: FeatureTerrain, extra: Partial<Pick<IslandFeature, 'inFace' | 'mouth' | 'depth' | 'roadRow' | 'col' | 'row' | 'cells' | 'notch'>> = {}): IslandFeature {
  const col = extra.col ?? Math.floor(x), row = extra.row ?? Math.floor(y)
  return {
    id, place, look, x, y, col, row,
    inFace: extra.inFace ?? false, mouth: extra.mouth ?? null, depth: extra.depth ?? 0, roadRow: extra.roadRow ?? -1,
    cells: extra.cells ?? [], notch: extra.notch ?? null,
    footprint: featureFootprint(reach, row, terrainAt),
    baked: BAKED_LOOKS.has(look),
  }
}

function caveFeature(id: string, x: number, y: number, terrainAt: FeatureTerrain): IslandFeature {
  const row = Math.floor(y)
  const left = Math.floor(x - 0.01), right = Math.floor(x + 0.01)
  const inFace = HIGH.has(terrainAt(left, row - 1)) && HIGH.has(terrainAt(right, row - 1))
  const reach = { x0: x - KNOLL_HALF - 0.1, y0: row - (inFace ? 1.6 : HONEST_REACH), x1: x + KNOLL_HALF + 0.1, y1: row + 1 }
  return feature(id, id, 'cave', x, y, reach, terrainAt, { inFace })
}

/** The crest sample a pass at (x, y) climbs to: above it, within its
 *  stair's width, the nearest across; null when none stands there. */
export function passNotch(x: number, y: number, crest: readonly (readonly IslandPoint[])[]): IslandPoint | null {
  let best: IslandPoint | null = null
  for (const line of crest) for (const point of line) {
    if (point.y >= y || y - point.y > PASS_CREST_RISE || Math.abs(point.x - x) > PASS_CREST_SIDE) continue
    if (!best || Math.abs(point.x - x) < Math.abs(best.x - x)) best = point
  }
  return best ? { x: best.x, y: best.y } : null
}

/** The crest lines with a gap where each pass's notch breaks them; a piece
 *  left with fewer than two points is dropped. */
export function breakCrest(lines: readonly (readonly IslandPoint[])[], features: readonly IslandFeature[]): IslandPoint[][] {
  const notches = features.flatMap(feature => feature.look === 'pass' && feature.notch ? [feature.notch] : [])
  const out: IslandPoint[][] = []
  for (const line of lines) {
    let piece: IslandPoint[] = []
    for (const point of line) {
      if (notches.some(notch => Math.abs(point.x - notch.x) < NOTCH_HALF_WIDTH && Math.abs(point.y - notch.y) < NOTCH_HALF_HEIGHT)) {
        if (piece.length >= 2) out.push(piece)
        piece = []
        continue
      }
      piece.push(point)
    }
    if (piece.length >= 2) out.push(piece)
  }
  return out
}

function doorFeature(id: string, look: string, x: number, y: number, terrainAt: FeatureTerrain, crest: readonly (readonly IslandPoint[])[]): IslandFeature | null {
  const row = Math.floor(y)
  if (look === 'cave') return caveFeature(id, x, y, terrainAt)
  if (look === 'pass') {
    const notch = passNotch(x, y, crest)
    const top = notch ? notch.y - 0.4 : y - PASS_PLAIN_RISE - 0.4
    return feature(id, id, 'pass', x, y, { x0: x - 0.95, y0: top, x1: x + 0.95, y1: y + 0.6 }, terrainAt, { notch })
  }
  if (look === 'hole') return feature(id, id, 'hole', x, y, { x0: x - 0.65, y0: row, x1: x + 0.65, y1: row + 1.05 }, terrainAt)
  if (look === 'well') return feature(id, id, 'well', x, y, { x0: x - 0.65, y0: row - HONEST_REACH, x1: x + 0.65, y1: row + 1.05 }, terrainAt)
  if (look === 'door') {
    const inFace = !isWalkableTerrain(terrainAt(Math.floor(x), row - 1))
    return feature(id, id, 'door', x, y, { x0: x - 0.2, y0: row - 1, x1: x + 0.75, y1: row + 0.8 }, terrainAt, { inFace })
  }
  if (look === 'tower') {
    const col = Math.floor(x)
    let roadRow = -1
    for (let r = row + 1; r <= row + ROAD_SEARCH; r++) if (ROADS.has(terrainAt(col, r))) { roadRow = r; break }
    const bottom = roadRow >= 0 ? roadRow + 0.5 : y + 0.6
    return feature(id, id, 'tower', x, y, { x0: x - 0.8, y0: y - 0.45, x1: x + 0.8, y1: bottom }, terrainAt, { roadRow })
  }
  return null
}

/** Where each landing of an area meets its edge, and which way is in. */
function areaMouths(cells: readonly (readonly [number, number])[], landings: readonly { readonly x: number; readonly y: number }[]): FeatureMouth[] {
  const mouths: FeatureMouth[] = []
  for (const landing of landings) {
    let best: readonly [number, number] | null = null, bestDistance = Infinity
    for (const cell of cells) {
      const distance = Math.hypot(cell[0] + 0.5 - landing.x, cell[1] + 0.5 - landing.y)
      if (distance < bestDistance) { bestDistance = distance; best = cell }
    }
    if (!best) continue
    const ax = best[0] + 0.5 - landing.x, ay = best[1] + 0.5 - landing.y
    const horizontal = Math.abs(ax) >= Math.abs(ay)
    const dx = horizontal ? Math.sign(ax) : 0, dy = horizontal ? 0 : Math.sign(ay)
    if (!dx && !dy) continue
    const mouth = { x: best[0] + 0.5 - dx * 0.5, y: best[1] + 0.5 - dy * 0.5, dx, dy }
    if (!mouths.some(other => other.x === mouth.x && other.y === mouth.y && other.dx === dx && other.dy === dy)) mouths.push(mouth)
  }
  return mouths
}

/** How far an area runs from a mouth along its way in. */
function areaDepth(cells: readonly (readonly [number, number])[], mouth: FeatureMouth): number {
  let depth = 0
  for (const [c, r] of cells) {
    const along = mouth.dx ? (mouth.dx > 0 ? c + 1 - mouth.x : mouth.x - c) : (mouth.dy > 0 ? r + 1 - mouth.y : mouth.y - r)
    depth = Math.max(depth, along)
  }
  return depth
}

/** Every baked way in of a world, with its footprint on the ground as it
 *  is. `crest` is the range's ridge (island-relief's ridgeCrest): a pass's
 *  stair climbs to it and breaks it with a notch. */
export function islandFeatures(world: WorldDefinition, terrainAt: FeatureTerrain, crest: readonly (readonly IslandPoint[])[] = []): IslandFeature[] {
  const features: IslandFeature[] = []
  for (const dungeon of world.dungeons) features.push(caveFeature(dungeon.id, dungeon.x, dungeon.y, terrainAt))
  for (const door of world.doors) {
    if (!door.look || !DOOR_FEATURES.has(door.look)) continue
    const made = doorFeature(door.id, door.look, door.x, door.y, terrainAt, crest)
    if (made) features.push(made)
  }
  for (const area of world.areas) {
    const mouths = areaMouths(area.cells, Object.values(area.landings))
    if (!mouths.length) continue
    if (area.look === 'trail') {
      // One trail: the side most of its landings face, its mouth between them.
      const groups = new Map<string, FeatureMouth[]>()
      for (const mouth of mouths) {
        const key = `${mouth.dx},${mouth.dy}`
        groups.set(key, [...(groups.get(key) ?? []), mouth])
      }
      const side = [...groups.values()].sort((a, b) => b.length - a.length)[0]!
      const mouth = {
        x: side.reduce((sum, m) => sum + m.x, 0) / side.length, y: side.reduce((sum, m) => sum + m.y, 0) / side.length,
        dx: side[0]!.dx, dy: side[0]!.dy,
      }
      const depth = areaDepth(area.cells, mouth)
      const col = Math.floor(mouth.x - mouth.dx * 0.5), row = Math.floor(mouth.y - mouth.dy * 0.5)
      const xs = area.cells.map(([c]) => c), ys = area.cells.map(([, r]) => r)
      const outX = mouth.x - mouth.dx * 0.95, outY = mouth.y - mouth.dy * 0.95
      const reach = {
        x0: Math.min(Math.min(...xs), outX - 0.6), y0: Math.min(Math.min(...ys), outY - 0.6),
        x1: Math.max(Math.max(...xs) + 1, outX + 0.6), y1: Math.max(Math.max(...ys) + 1, outY + 0.6),
      }
      features.push(feature(area.id, area.id, 'trail', mouth.x, mouth.y, reach, terrainAt, { mouth, depth, col, row, cells: area.cells }))
      continue
    }
    mouths.forEach((mouth, index) => {
      const col = Math.floor(mouth.x - mouth.dx * 0.5), row = Math.floor(mouth.y - mouth.dy * 0.5)
      const xs = [mouth.x - mouth.dx * 0.6, mouth.x + mouth.dx * 0.7], ys = [mouth.y - mouth.dy * 0.6, mouth.y + mouth.dy * 0.7]
      const reach = { x0: Math.min(...xs) - 0.35, y0: Math.min(...ys) - 0.35, x1: Math.max(...xs) + 0.35, y1: Math.max(...ys) + 0.35 }
      features.push(feature(`${area.id}:${index}`, area.id, 'grove', mouth.x, mouth.y, reach, terrainAt, { mouth, col, row }))
    })
  }
  return features
}

/** The cells a feature's picture can reach, for finding which chunks hold it. */
export function featureBounds(feature: IslandFeature): FeatureRect {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const rect of feature.footprint) {
    x0 = Math.min(x0, rect.x0); y0 = Math.min(y0, rect.y0); x1 = Math.max(x1, rect.x1); y1 = Math.max(y1, rect.y1)
  }
  return { x0, y0, x1, y1 }
}

// ── painting ───────────────────────────────────────────────

/** Paints one pass of a feature. `ox`, `oy` place the island's origin in
 *  the canvas; `tile` is one cell. Everything is clipped to the footprint. */
export function drawFeature(ctx: CanvasRenderingContext2D, feature: IslandFeature, pass: FeaturePass, ox: number, oy: number, tile: number): boolean {
  const painter = PAINTERS[feature.look][pass]
  if (!painter || !feature.footprint.length) return false
  ctx.save()
  ctx.beginPath()
  for (const rect of feature.footprint) ctx.rect(ox + rect.x0 * tile, oy + rect.y0 * tile, (rect.x1 - rect.x0) * tile, (rect.y1 - rect.y0) * tile)
  ctx.clip()
  painter(new Pen(ctx, ox, oy, tile), feature)
  ctx.restore()
  return true
}

/** The light a feature gives off, each frame: a flicker in a cave mouth, a
 *  warm pool under a lantern, a lit window at the Tower. `still` holds it
 *  steady (reduced motion). `ox`, `oy` place the island's origin on screen. */
export function drawFeatureBreath(ctx: CanvasRenderingContext2D, feature: IslandFeature, ox: number, oy: number, tile: number, time: number, still: boolean): void {
  let x: number, y: number, radius: number, alpha: number, color: readonly [number, number, number]
  if (feature.look === 'cave') {
    const k = hashText(feature.id) * TAU
    x = feature.x; y = caveBase(feature) - 0.14; radius = 0.5; color = [255, 157, 60]
    alpha = still ? 0.28 : 0.28 + 0.06 * Math.sin(7.3 * time + k) + 0.04 * Math.sin(13.1 * time)
  } else if (feature.look === 'door') {
    const lamp = lanternAt(feature)
    x = lamp.x; y = lamp.y + 0.2; radius = 0.55; alpha = 0.2; color = [255, 210, 130]
  } else if (feature.look === 'tower') {
    x = feature.x; y = feature.y - 1; radius = 0.45; alpha = 0.16; color = [255, 214, 140]
  } else return
  const cx = ox + x * tile, cy = oy + y * tile, r = radius * tile
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
  glow.addColorStop(0, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`)
  glow.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`)
  ctx.fillStyle = glow
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
}

/** Island coordinates to canvas pixels, and the ink widths at this size. */
class Pen {
  readonly ctx: CanvasRenderingContext2D
  readonly #ox: number
  readonly #oy: number
  readonly tile: number
  constructor(ctx: CanvasRenderingContext2D, ox: number, oy: number, tile: number) { this.ctx = ctx; this.#ox = ox; this.#oy = oy; this.tile = tile }
  x(value: number): number { return this.#ox + value * this.tile }
  y(value: number): number { return this.#oy + value * this.tile }
  size(value: number): number { return value * this.tile }
  ink(px: number): number { return paletteInkWidth(px, this.tile) }
  ellipse(color: string | CanvasGradient, x: number, y: number, rx: number, ry: number): void {
    const ctx = this.ctx
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(this.x(x), this.y(y), this.size(rx), this.size(ry), 0, 0, TAU)
    ctx.fill()
  }
  stroke(width: number, color: string = P.ink): void {
    this.ctx.strokeStyle = color
    this.ctx.lineWidth = this.ink(width)
    this.ctx.lineJoin = 'round'
    this.ctx.lineCap = 'round'
    this.ctx.stroke()
  }
  /** An arch: straight sides from the base up, a half circle on top. */
  arch(cx: number, base: number, width: number, height: number): void {
    const half = width / 2, spring = base - Math.max(0, height - half)
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(this.x(cx - half), this.y(base))
    ctx.lineTo(this.x(cx - half), this.y(spring))
    ctx.arc(this.x(cx), this.y(spring), this.size(half), Math.PI, TAU)
    ctx.lineTo(this.x(cx + half), this.y(base))
    ctx.closePath()
  }
  /** A small hexagon outline: the island's carved mark. */
  hexagon(cx: number, cy: number, r: number): void {
    const ctx = this.ctx
    ctx.beginPath()
    for (let k = 0; k < 6; k++) {
      const angle = -Math.PI / 2 + k * Math.PI / 3
      const px = this.x(cx + Math.cos(angle) * r), py = this.y(cy + Math.sin(angle) * r)
      if (k) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    }
    ctx.closePath()
  }
}

type Painter = (pen: Pen, feature: IslandFeature) => void
const PAINTERS: Readonly<Record<FeatureLook, Partial<Record<FeaturePass, Painter>>>> = {
  cave: { under: paintCave },
  pass: { under: paintPass },
  trail: { under: paintTrailFloor, over: paintTrailTunnel, above: paintTrailArch },
  grove: { over: paintGroveGap },
  hole: { under: paintHole },
  well: { under: paintWellGround, over: (pen, feature) => paintWellFrame(pen, feature, false), above: (pen, feature) => paintWellFrame(pen, feature, true) },
  door: { over: paintLantern },
  tower: { under: paintTowerApron },
}

/** Where a cave mouth's floor meets the ground. */
function caveBase(feature: IslandFeature): number { return feature.inFace ? feature.row + 0.14 : feature.row + 0.42 }

/** A dark arch with its floor glowing faintly brown toward the bottom. */
function mouth(pen: Pen, cx: number, base: number, width: number, height: number): void {
  const ctx = pen.ctx
  pen.arch(cx, base, width, height)
  const fade = ctx.createLinearGradient(0, pen.y(base - height / 3), 0, pen.y(base))
  fade.addColorStop(0, P.cave.mouth)
  fade.addColorStop(1, P.cave.floor)
  ctx.fillStyle = fade
  ctx.fill()
  pen.stroke(1.2)
}

function paintCave(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const cx = feature.x, base = caveBase(feature)
  // The dirt worn into a fan where the way in meets the ground.
  ctx.globalAlpha = 0.8
  pen.ellipse(P.road.base, cx, base + 0.14, 0.44, 0.16)
  ctx.globalAlpha = 1
  pen.ellipse('rgba(18, 14, 28, 0.3)', cx + 0.08, base + 0.05, 0.62, 0.12)
  if (feature.inFace) {
    // A lip cut into the face above, lit on its upper left.
    pen.arch(cx, base, 0.86, 1.02)
    ctx.fillStyle = P.rock.base
    ctx.fill()
    pen.stroke(1.2)
    ctx.beginPath()
    ctx.arc(pen.x(cx), pen.y(base - 0.59), pen.size(0.36), Math.PI * 1.05, Math.PI * 1.45)
    pen.stroke(1.6, P.rock.lit)
    ctx.beginPath()
    ctx.arc(pen.x(cx), pen.y(base - 0.59), pen.size(0.37), Math.PI * 1.6, Math.PI * 1.95)
    pen.stroke(1.4, P.rock.shade)
    mouth(pen, cx, base, 0.58, 0.78)
  } else {
    // A low grassy knoll with the mouth at its foot.
    const top = feature.row - HONEST_REACH, knollBase = base + 0.02
    const knoll = new Path2D()
    knoll.moveTo(pen.x(cx - KNOLL_HALF), pen.y(knollBase))
    knoll.bezierCurveTo(pen.x(cx - 0.78), pen.y(top + 0.2), pen.x(cx - 0.36), pen.y(top), pen.x(cx), pen.y(top))
    knoll.bezierCurveTo(pen.x(cx + 0.4), pen.y(top), pen.x(cx + 0.8), pen.y(top + 0.24), pen.x(cx + KNOLL_HALF), pen.y(knollBase))
    knoll.closePath()
    ctx.fillStyle = P.rock.base
    ctx.fill(knoll)
    ctx.save()
    ctx.clip(knoll)
    ctx.fillStyle = P.rock.shade
    ctx.globalAlpha = 0.55
    ctx.beginPath()
    ctx.moveTo(pen.x(cx + 0.2), pen.y(top))
    ctx.lineTo(pen.x(cx + 1), pen.y(top))
    ctx.lineTo(pen.x(cx + 1), pen.y(knollBase))
    ctx.lineTo(pen.x(cx + 0.42), pen.y(knollBase))
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
    pen.ellipse(P.rock.lit, cx - 0.42, top + 0.42, 0.18, 0.08)
    // Grass over the crown: three lobes.
    ctx.fillStyle = P.grass.base
    ctx.beginPath()
    for (const [dx, dy, r] of [[-0.34, 0.2, 0.2], [0, 0.16, 0.24], [0.32, 0.22, 0.19]] as const) {
      ctx.moveTo(pen.x(cx + dx + r), pen.y(top + dy))
      ctx.arc(pen.x(cx + dx), pen.y(top + dy), pen.size(r), 0, TAU)
    }
    ctx.fill()
    pen.stroke(1.2)
    pen.ellipse(P.grass.lit, cx - 0.12, top + 0.08, 0.1, 0.05)
    ctx.restore()
    ctx.beginPath()
    ctx.lineWidth = pen.ink(1.2)
    ctx.strokeStyle = P.ink
    ctx.stroke(knoll)
    mouth(pen, cx, base, 0.56, 0.5)
  }
  // Two lintel stones over the mouth and moss at its feet.
  const lintel = feature.inFace ? base - 0.92 : base - 0.58
  for (const [dx, lift] of [[-0.3, 0], [0.03, 0.03]] as const) {
    ctx.beginPath()
    ctx.rect(pen.x(cx + dx), pen.y(lintel - lift), pen.size(0.27), pen.size(0.11))
    ctx.fillStyle = P.stone.lit
    ctx.fill()
    pen.stroke(0.8)
  }
  for (const side of [-1, 1]) pen.ellipse(P.grass.shade, cx + side * 0.3, base - 0.02, 0.09, 0.05)
}

function paintPass(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const cx = feature.x, foot = feature.y + 0.15
  const notch = feature.notch
  // The stair in three flights, zig-zagging up the face to the crest (or,
  // with no crest above it, a little way up the rock).
  const topX = notch ? notch.x : cx + 0.24, topY = notch ? notch.y + 0.25 : feature.y - PASS_PLAIN_RISE
  const start = foot - 0.12, flight = (start - topY) / 3
  const turns = [[cx + 0.04, start], [cx + 0.4, start - flight], [cx - 0.34, start - flight * 2], [topX, topY]] as const
  const half = 0.14
  for (let k = 1; k < turns.length; k++) {
    const [ax, ay] = turns[k - 1]!, [bx, by] = turns[k]!
    const length = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / length, uy = (by - ay) / length
    const nx = -uy * half, ny = ux * half
    ctx.beginPath()
    ctx.moveTo(pen.x(ax + nx), pen.y(ay + ny))
    ctx.lineTo(pen.x(bx + nx), pen.y(by + ny))
    ctx.lineTo(pen.x(bx - nx), pen.y(by - ny))
    ctx.lineTo(pen.x(ax - nx), pen.y(ay - ny))
    ctx.closePath()
    ctx.fillStyle = P.stone.lit
    ctx.fill()
    pen.stroke(1)
    ctx.beginPath()
    for (let t = 0.12; t < length; t += 0.12) {
      const sx = ax + ux * t, sy = ay + uy * t
      ctx.moveTo(pen.x(sx + nx), pen.y(sy + ny))
      ctx.lineTo(pen.x(sx - nx), pen.y(sy - ny))
    }
    pen.stroke(0.6, P.stone.shade)
    // The parapet on the downhill side.
    const side = ny > 0 ? 1 : -1
    ctx.beginPath()
    ctx.moveTo(pen.x(ax + nx * side * 1.25), pen.y(ay + ny * side * 1.25))
    ctx.lineTo(pen.x(bx + nx * side * 1.25), pen.y(by + ny * side * 1.25))
    pen.stroke(1.4, P.stone.shade)
  }
  for (const [tx, ty] of turns.slice(1, 3)) {
    pen.ellipse(P.stone.base, tx, ty, 0.19, 0.1)
    ctx.beginPath()
    ctx.ellipse(pen.x(tx), pen.y(ty), pen.size(0.19), pen.size(0.1), 0, 0, TAU)
    pen.stroke(0.8)
  }
  // Where the stair meets the crest, the ridge line breaks (the painter
  // leaves the gap) and a pale V-notch fills it.
  if (notch) {
    const fill = ctx.createLinearGradient(0, pen.y(notch.y - 0.3), 0, pen.y(notch.y + 0.25))
    fill.addColorStop(0, 'rgba(233, 238, 242, 0.8)')
    fill.addColorStop(1, 'rgba(233, 238, 242, 0)')
    ctx.beginPath()
    ctx.moveTo(pen.x(notch.x - NOTCH_HALF_WIDTH), pen.y(notch.y - 0.3))
    ctx.lineTo(pen.x(notch.x), pen.y(notch.y + 0.25))
    ctx.lineTo(pen.x(notch.x + NOTCH_HALF_WIDTH), pen.y(notch.y - 0.3))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  // A cobbled landing at the foot, and a cairn of three stones on its left.
  pen.ellipse('rgba(18, 14, 28, 0.25)', cx + 0.06, foot + 0.07, 0.6, 0.24)
  pen.ellipse(P.stone.base, cx, foot, 0.58, 0.24)
  ctx.beginPath()
  ctx.ellipse(pen.x(cx), pen.y(foot), pen.size(0.58), pen.size(0.24), 0, 0, TAU)
  pen.stroke(1)
  ctx.beginPath()
  for (const dx of [-0.3, -0.05, 0.2]) {
    ctx.moveTo(pen.x(cx + dx), pen.y(foot - 0.16))
    ctx.lineTo(pen.x(cx + dx + 0.06), pen.y(foot + 0.16))
  }
  pen.stroke(0.6, P.stone.shade)
  for (const [dy, r] of [[0, 0.13], [-0.13, 0.1], [-0.23, 0.07]] as const) {
    pen.ellipse(P.stone.shade, cx - 0.62, foot + dy + 0.02, r, r * 0.7)
    pen.ellipse(P.stone.lit, cx - 0.64, foot + dy, r, r * 0.68)
    ctx.beginPath()
    ctx.ellipse(pen.x(cx - 0.64), pen.y(foot + dy), pen.size(r), pen.size(r * 0.68), 0, 0, TAU)
    pen.stroke(0.8)
  }
}

/** The area's cells, darkened where the trees close over the trail. */
function paintTrailFloor(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  ctx.fillStyle = 'rgba(18, 36, 14, 0.45)'
  for (const [col, row] of feature.cells) ctx.fillRect(pen.x(col), pen.y(row), pen.size(1), pen.size(1))
}

/** The trail itself, cut through the crowns: dirt at the road's edge fading
 *  into the dark of the wood, flecked with light, and a carved post beside it. */
function paintTrailTunnel(pen: Pen, feature: IslandFeature): void {
  const mouth = feature.mouth
  if (!mouth) return
  const ctx = pen.ctx
  const px = -mouth.dy, py = mouth.dx
  const start = { x: mouth.x - mouth.dx * 0.35, y: mouth.y - mouth.dy * 0.35 }
  const end = { x: mouth.x + mouth.dx * (feature.depth - 0.2), y: mouth.y + mouth.dy * (feature.depth - 0.2) }
  const fade = ctx.createLinearGradient(pen.x(start.x), pen.y(start.y), pen.x(end.x), pen.y(end.y))
  fade.addColorStop(0, 'rgba(198, 180, 126, 0.7)')
  fade.addColorStop(0.35, 'rgba(90, 70, 40, 0.75)')
  fade.addColorStop(1, 'rgba(10, 20, 10, 0.8)')
  const strip = (half: number, taper: number): void => {
    ctx.beginPath()
    ctx.moveTo(pen.x(start.x + px * half), pen.y(start.y + py * half))
    ctx.lineTo(pen.x(end.x + px * half * taper), pen.y(end.y + py * half * taper))
    ctx.lineTo(pen.x(end.x - px * half * taper), pen.y(end.y - py * half * taper))
    ctx.lineTo(pen.x(start.x - px * half), pen.y(start.y - py * half))
    ctx.closePath()
  }
  // The dark of the wood around the trail, so it reads as a way in.
  strip(0.38, 0.75)
  ctx.fillStyle = 'rgba(10, 20, 10, 0.5)'
  ctx.fill()
  strip(0.25, 0.6)
  ctx.fillStyle = fade
  ctx.fill()
  pen.stroke(0.7, 'rgba(28, 18, 10, 0.4)')
  for (let k = 0; k < 3; k++) {
    const t = 0.2 + k * 0.28, side = (k % 2 ? 0.1 : -0.08)
    pen.ellipse('rgba(255, 240, 190, 0.3)', start.x + (end.x - start.x) * t + px * side, start.y + (end.y - start.y) * t + py * side, 0.07, 0.04)
  }
  // A wooden post on the road side, a small hexagon carved into it.
  const postX = mouth.x - mouth.dx * 0.62 + px * 0.42, postY = mouth.y - mouth.dy * 0.62 + py * 0.42
  pen.ellipse('rgba(18, 14, 28, 0.3)', postX + 0.06, postY + 0.14, 0.1, 0.04)
  ctx.beginPath()
  ctx.rect(pen.x(postX - 0.045), pen.y(postY - 0.3), pen.size(0.09), pen.size(0.44))
  ctx.fillStyle = P.wood.base
  ctx.fill()
  pen.stroke(1)
  ctx.fillStyle = P.wood.shade
  ctx.fillRect(pen.x(postX + 0.01), pen.y(postY - 0.3), pen.size(0.035), pen.size(0.44))
  pen.hexagon(postX, postY - 0.18, 0.035)
  pen.stroke(0.6, P.wood.lit)
}

/** Two crowns lean over the trail's mouth: a green arch over the way in. */
function paintTrailArch(pen: Pen, feature: IslandFeature): void {
  const mouth = feature.mouth
  if (!mouth) return
  const ctx = pen.ctx
  const px = -mouth.dy, py = mouth.dx
  const lobes = [-1, 1].map(side => ({ x: mouth.x + mouth.dx * 0.3 + px * side * 0.34, y: mouth.y + mouth.dy * 0.3 + py * side * 0.34 - 0.18 }))
  for (const [color, scale, lift] of [[P.forest.canopyDark, 1, 0.04], [P.forest.canopy, 0.9, 0]] as const) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const lobe of lobes) {
      ctx.moveTo(pen.x(lobe.x + 0.3 * scale), pen.y(lobe.y + lift))
      ctx.arc(pen.x(lobe.x), pen.y(lobe.y + lift), pen.size(0.3 * scale), 0, TAU)
    }
    ctx.fill()
    if (scale === 1) pen.stroke(1.3)
  }
  for (const lobe of lobes) pen.ellipse(P.forest.canopyLit, lobe.x - 0.08, lobe.y - 0.1, 0.09, 0.06)
}

/** A trodden gap into a grove: the trees part a little where its way in is. */
function paintGroveGap(pen: Pen, feature: IslandFeature): void {
  const mouth = feature.mouth
  if (!mouth) return
  const ctx = pen.ctx
  const px = -mouth.dy, py = mouth.dx
  const near = { x: mouth.x - mouth.dx * 0.05, y: mouth.y - mouth.dy * 0.05 }
  const far = { x: mouth.x + mouth.dx * 0.55, y: mouth.y + mouth.dy * 0.55 }
  ctx.globalAlpha = 0.5
  pen.ellipse(P.road.base, mouth.x - mouth.dx * 0.3, mouth.y - mouth.dy * 0.3, mouth.dx ? 0.26 : 0.22, mouth.dx ? 0.18 : 0.14)
  ctx.globalAlpha = 1
  const fade = ctx.createLinearGradient(pen.x(near.x), pen.y(near.y), pen.x(far.x), pen.y(far.y))
  fade.addColorStop(0, 'rgba(30, 40, 20, 0.35)')
  fade.addColorStop(1, 'rgba(10, 20, 10, 0.75)')
  ctx.beginPath()
  ctx.moveTo(pen.x(near.x + px * 0.2), pen.y(near.y + py * 0.2))
  ctx.quadraticCurveTo(pen.x(far.x + px * 0.24), pen.y(far.y + py * 0.24), pen.x(far.x), pen.y(far.y))
  ctx.quadraticCurveTo(pen.x(far.x - px * 0.24), pen.y(far.y - py * 0.24), pen.x(near.x - px * 0.2), pen.y(near.y - py * 0.2))
  ctx.closePath()
  ctx.fillStyle = fade
  ctx.fill()
  pen.stroke(0.7, 'rgba(28, 18, 10, 0.45)')
}

function paintHole(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const cx = feature.x, cy = feature.row + 0.55
  for (let k = 0; k < 7; k++) {
    const angle = k / 7 * TAU + 0.4
    ctx.fillStyle = k % 2 ? P.road.base : P.road.edge
    ctx.fillRect(pen.x(cx + Math.cos(angle) * 0.5), pen.y(cy + Math.sin(angle) * 0.3), pen.size(0.05), pen.size(0.04))
  }
  pen.ellipse(P.road.edge, cx, cy, 0.42, 0.22)
  ctx.beginPath()
  ctx.ellipse(pen.x(cx), pen.y(cy), pen.size(0.42), pen.size(0.22), 0, 0, TAU)
  pen.stroke(1)
  pen.ellipse(P.cave.mouth, cx, cy + 0.02, 0.33, 0.15)
  ctx.beginPath()
  for (const [angle, bend] of [[0.3, 0.1], [1.9, -0.08], [3.4, 0.12], [4.9, -0.1]] as const) {
    const ex = cx + Math.cos(angle) * 0.4, ey = cy + Math.sin(angle) * 0.2
    const ix = cx + Math.cos(angle) * 0.18, iy = cy + Math.sin(angle) * 0.08
    ctx.moveTo(pen.x(ex), pen.y(ey))
    ctx.quadraticCurveTo(pen.x((ex + ix) / 2 + bend), pen.y((ey + iy) / 2 - bend), pen.x(ix), pen.y(iy))
  }
  pen.stroke(1.1, P.wood.shade)
}

function paintWellGround(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const cx = feature.x, cy = feature.row + 0.55
  pen.ellipse('rgba(18, 14, 28, 0.3)', cx + 0.05, cy + 0.06, 0.46, 0.26)
  pen.ellipse(P.stone.base, cx, cy, 0.42, 0.25)
  ctx.beginPath()
  ctx.ellipse(pen.x(cx), pen.y(cy), pen.size(0.42), pen.size(0.25), 0, 0, TAU)
  pen.stroke(1.2)
  ctx.beginPath()
  for (let k = 0; k < 8; k++) {
    const angle = k / 8 * TAU
    ctx.moveTo(pen.x(cx + Math.cos(angle) * 0.3), pen.y(cy + Math.sin(angle) * 0.18))
    ctx.lineTo(pen.x(cx + Math.cos(angle) * 0.42), pen.y(cy + Math.sin(angle) * 0.25))
  }
  pen.stroke(0.6, P.stone.shade)
  pen.ellipse(P.sea.deep, cx, cy, 0.27, 0.15)
  ctx.beginPath()
  ctx.ellipse(pen.x(cx), pen.y(cy), pen.size(0.27), pen.size(0.15), 0, 0, TAU)
  pen.stroke(0.8)
  pen.ellipse('rgba(255, 255, 255, 0.7)', cx - 0.08, cy - 0.04, 0.06, 0.025)
}

/** The crank frame over a well: two posts and a crossbar. The part within
 *  the well's own row stands on the ground; the part rising into the row
 *  behind it is drawn above whoever walks there. */
function paintWellFrame(pen: Pen, feature: IslandFeature, rising: boolean): void {
  const ctx = pen.ctx
  const cx = feature.x, cy = feature.row + 0.55, top = cy - 0.92
  const split = pen.y(feature.row)
  ctx.beginPath()
  if (rising) ctx.rect(pen.x(cx - 1), split - pen.size(2), pen.size(2), pen.size(2))
  else ctx.rect(pen.x(cx - 1), split, pen.size(2), pen.size(2))
  ctx.clip()
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.rect(pen.x(cx + side * 0.36 - 0.04), pen.y(top), pen.size(0.08), pen.size(cy - top))
    ctx.fillStyle = P.wood.base
    ctx.fill()
    pen.stroke(1)
  }
  ctx.beginPath()
  ctx.rect(pen.x(cx - 0.42), pen.y(top - 0.02), pen.size(0.84), pen.size(0.08))
  ctx.fillStyle = P.wood.lit
  ctx.fill()
  pen.stroke(1)
  ctx.beginPath()
  ctx.moveTo(pen.x(cx), pen.y(top + 0.06))
  ctx.lineTo(pen.x(cx), pen.y(cy - 0.12))
  pen.stroke(0.7, P.wood.shade)
}

/** Where a door's lantern hangs: on the house wall beside the door, or on a
 *  post of its own where no wall stands above the door. */
function lanternAt(feature: IslandFeature): { x: number; y: number; post: boolean } {
  return feature.inFace ? { x: feature.x + 0.34, y: feature.row - 0.78, post: false } : { x: feature.x + 0.5, y: feature.row - 0.1, post: true }
}

function paintLantern(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const lamp = lanternAt(feature)
  if (lamp.post) {
    ctx.beginPath()
    ctx.rect(pen.x(lamp.x - 0.03), pen.y(lamp.y + 0.12), pen.size(0.06), pen.size(0.5))
    ctx.fillStyle = P.wood.base
    ctx.fill()
    pen.stroke(0.8)
  } else {
    ctx.beginPath()
    ctx.moveTo(pen.x(lamp.x - 0.12), pen.y(lamp.y - 0.04))
    ctx.lineTo(pen.x(lamp.x), pen.y(lamp.y - 0.04))
    ctx.lineTo(pen.x(lamp.x), pen.y(lamp.y))
    pen.stroke(0.8, P.wood.shade)
  }
  ctx.beginPath()
  ctx.rect(pen.x(lamp.x - 0.06), pen.y(lamp.y), pen.size(0.12), pen.size(0.16))
  ctx.fillStyle = P.wood.shade
  ctx.fill()
  pen.stroke(0.9)
  pen.ellipse(P.cave.torch, lamp.x, lamp.y + 0.09, 0.035, 0.055)
  pen.ellipse(P.cave.ember, lamp.x, lamp.y + 0.1, 0.018, 0.03)
}

function paintTowerApron(pen: Pen, feature: IslandFeature): void {
  const ctx = pen.ctx
  const cx = feature.x, cy = feature.y + 0.12
  if (feature.roadRow >= 0) {
    // A worn path down to the road.
    ctx.globalAlpha = 0.55
    ctx.fillStyle = P.road.base
    ctx.beginPath()
    ctx.moveTo(pen.x(cx - 0.16), pen.y(cy + 0.2))
    ctx.quadraticCurveTo(pen.x(cx - 0.24), pen.y((cy + feature.roadRow) / 2), pen.x(cx - 0.2), pen.y(feature.roadRow + 0.3))
    ctx.lineTo(pen.x(cx + 0.2), pen.y(feature.roadRow + 0.3))
    ctx.quadraticCurveTo(pen.x(cx + 0.14), pen.y((cy + feature.roadRow) / 2), pen.x(cx + 0.16), pen.y(cy + 0.2))
    ctx.closePath()
    ctx.fill()
    ctx.globalAlpha = 1
  }
  pen.ellipse('rgba(18, 14, 28, 0.3)', cx + 0.08, cy + 0.08, 0.76, 0.3)
  pen.ellipse(P.stone.base, cx, cy, 0.7, 0.3)
  ctx.beginPath()
  ctx.ellipse(pen.x(cx), pen.y(cy), pen.size(0.7), pen.size(0.3), 0, 0, TAU)
  pen.stroke(1)
  ctx.beginPath()
  for (const ring of [0.24, 0.46]) ctx.ellipse(pen.x(cx), pen.y(cy), pen.size(ring), pen.size(ring * 0.43), 0, Math.PI * 0.1, Math.PI * 0.9)
  for (let k = 0; k < 6; k++) {
    const angle = k / 6 * Math.PI + 0.25
    ctx.moveTo(pen.x(cx + Math.cos(angle) * 0.24), pen.y(cy + Math.sin(angle) * 0.1))
    ctx.lineTo(pen.x(cx + Math.cos(angle) * 0.68), pen.y(cy + Math.sin(angle) * 0.28))
  }
  pen.stroke(0.6, P.stone.shade)
}
