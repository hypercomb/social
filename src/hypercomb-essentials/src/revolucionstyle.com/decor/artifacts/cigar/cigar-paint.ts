// revolucionstyle.com/decor/artifacts/cigar/cigar-paint.ts
//
// THE CIGAR'S PICTURES, painted on a canvas when it is made. Every colour is
// the look's (look/journal-look.ts): the leaf is the kit's leaf in the
// wrapper's shade, the ash and the fire are `BURN_TINT`, and a picture that
// is only a mask (a mote of smoke, the glow's halo) is written from
// `MAP_DATA`. Nothing here names a colour of its own. The bands are the band
// part's (decor/kit/parts/band), painted there.
//
// Alpha is not a colour: a stroke laid thinly over the leaf is a look colour
// with some of the leaf showing through, made by the look's own `rgba`
// (imported here as `withAlpha`, for what it does).
//
// A picture painted dot by dot is work that can be put down after any few rows
// of it (kit/spread.ts): painted while somebody looks, it holds up no frame.

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { seeded } from '../../kit/lathe.js'
import type { Spread } from '../../kit/spread.js'
import {
  BURN_TINT,
  MAP_DATA,
  MATERIAL_TINT,
  deepen,
  luminance,
  mapData,
  mix,
  soften,
  toNumber,
  rgba as withAlpha,
  type Hex,
  type Look,
} from '../../look/journal-look.js'
import { CIGAR_UNTOLD, type CigarTold } from './cigar-told.js'
import { CHAR_ROWS, CIGAR_NEAR } from './cigar-burn.js'
import { ASH_SIDE, CIGAR_LAP_START, type AshGrain, type CigarAshGroove, type CigarMeasure } from './cigar-shapes.js'

/** Something a canvas can draw from: the kit's leaf tile, painted once. */
export type CigarTile = CanvasImageSource

// ── the wrapper ───────────────────────────────────────────────────────

/** How many times the kit's leaf tile goes round the cigar. The tile is
 *  square on the leaf, so it is laid down the roll as many times as the
 *  roll is long. */
export const LEAF_TILES_AROUND = 2

/**
 * The wrapper, `u` across (once around), `v` down (head to foot), as the
 * lathe lays its picture. The kit's leaf is laid first, square tiles of it
 * round and down the roll; then what only a rolled cigar has, all of it in
 * the leaf's own shade made darker or lighter the look's way:
 *
 *   · the spiral where one turn of the leaf laps the last: a dark edge, the
 *     lapped side a little in shadow, a thin shine on the upper lip;
 *   · the cap's rounds of leaf pressed over the head;
 *   · how it was lit: soot smeared over the leaf behind the burn (`smudge`),
 *     one side burnt back where it was touched up (`patch`), or a neat
 *     toasted ring (`toast`). The char itself is a strip of its own that
 *     follows the line (`paintChar`), so a line that moves paints nothing.
 *   · or, on a whole cigar (not lit), the roll's own end in the filler's
 *     ground (`footGround`): the foot's face (`paintFootFace`) is laid
 *     over it, and only its rim could ever be seen.
 *
 * `relief` paints the same marks as data: the tile is a normal map, and
 * only the tiles are laid (the lap is a real step in the shape), at two
 * thirds of their depth, or seen near its veins stand like cords; the roll's end is
 * laid flat, no leaf's veins across it. `pores`: the leaf's own fine skin,
 * laid over it when it is seen near (`paintPores`).
 */
export function* paintWrapper(
  ctx: Ctx2D, W: number, H: number,
  tile: CigarTile, measure: CigarMeasure, vOf: (x: number) => number,
  shade: Hex, look: Look, relief = false, told: CigarTold = CIGAR_UNTOLD, pores?: CigarTile,
): Spread {
  const side = W / LEAF_TILES_AROUND
  for (let y = 0; y < H; y += side) {
    for (let x = 0; x < W; x += side) ctx.drawImage(tile, x, y, side, side)
  }
  yield
  const rim = Math.min(H - 1, vOf(measure.burn) * H)
  if (relief) {
    ctx.fillStyle = withAlpha(mapData(0.5, 0.5, 1), 0.34)
    ctx.fillRect(0, 0, W, H)
  }
  if (pores) {
    const each = side / PORES_ACROSS
    for (let y = 0; y < H; y += each) for (let x = 0; x < W - 0.5; x += each) ctx.drawImage(pores, x, y, each, each)
    yield
  }
  if (relief) {
    if (!measure.lit) {
      ctx.fillStyle = mapData(0.5, 0.5, 1)
      ctx.fillRect(0, rim, W, H - rim)
    }
    return
  }

  yield
  const s = W / 1024
  const dark = deepen(shade, 0.7, look)
  const shine = soften(shade, 0.4, look)

  // The lap: straight on the picture, since the spiral turns evenly with v.
  ctx.lineCap = 'round'
  const turns = measure.lapTurns
  for (let k = -Math.ceil(turns) - 1; k <= 1; k++) {
    const x0 = (k + CIGAR_LAP_START) * W, x1 = x0 + turns * W
    const line = (offset: number, width: number, ink: Hex, alpha: number): void => {
      ctx.strokeStyle = withAlpha(ink, alpha)
      ctx.lineWidth = width
      ctx.beginPath(); ctx.moveTo(x0 + offset, 0); ctx.lineTo(x1 + offset, H); ctx.stroke()
    }
    line(12 * s, 22 * s, dark, 0.16)
    line(0, 2.6 * s, dark, 0.62)
    line(-3 * s, 1.6 * s, shine, 0.26)
  }

  // The cap: rounds of leaf pressed over the head.
  for (const along of measure.pointed ? [0.92, 1.08] : [0.55, 0.82]) {
    const y = vOf(measure.head + measure.cap * along) * H
    ctx.strokeStyle = withAlpha(dark, 0.5)
    ctx.lineWidth = 2.4 * s
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()
    ctx.strokeStyle = withAlpha(shine, 0.2)
    ctx.lineWidth = 1.4 * s
    ctx.beginPath(); ctx.moveTo(0, y - 3 * s); ctx.lineTo(W, y - 3 * s); ctx.stroke()
  }

  yield* paintLeafMarks(ctx, W, H, measure, vOf, shade, look, told)
}

/**
 * What only this smoke left on its leaf, over a picture of the leaf that
 * covers the roll from its head: how it was lit (the soot behind the burn),
 * or, whole, the filler's ground past its cut foot. Laid over the painted
 * leaf above, and over a leaf worn from its maps (cigar-leaf.ts), which
 * holds its own lap and cap and is given nothing else.
 */
export function* paintLeafMarks(
  ctx: Ctx2D, W: number, H: number,
  measure: CigarMeasure, vOf: (x: number) => number,
  shade: Hex, look: Look, told: CigarTold = CIGAR_UNTOLD,
): Spread {
  const rim = Math.min(H - 1, vOf(measure.burn) * H)
  // A whole cigar: its foot is cut flat; its face is laid over the roll's
  // end, which is the filler's ground under it.
  if (!measure.lit) {
    ctx.fillStyle = footGround(shade, look)
    ctx.fillRect(0, rim, W, H - rim)
    return
  }

  const cm = rim / Math.max(1, measure.burn - measure.head)
  const char = mix(BURN_TINT.ash.char, look.shadow, 0.55)
  yield* paintLighting(ctx, W, rim, H, cm, shade, char, deepen(shade, 0.7, look), soften(shade, 0.4, look), told)
}

/** How it was lit, behind the burn (`rim`): a smear, a side burnt back, a neat ring. */
function* paintLighting(ctx: Ctx2D, W: number, rim: number, H: number, cm: number, shade: Hex, char: Hex, dark: Hex, shine: Hex, told: CigarTold): Spread {
  const rand = seeded(271)
  // On a leaf as dark as the char, soot shows by its ash: greyer, the darker the leaf.
  const sooty = mix(char, BURN_TINT.ash.mid, 0.9 * Math.max(0, 1 - luminance(shade) / 0.14))
  /** Soot laid soft at `x`, `y`, round the seam too. */
  const soot = (x: number, y: number, rx: number, ry: number, ink: Hex, alpha: number, soft = 0.55): void => {
    for (const at of [x, x - W, x + W]) {
      if (at + rx < 0 || at - rx > W) continue
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, withAlpha(ink, alpha))
      g.addColorStop(0.5, withAlpha(ink, alpha * soft))
      g.addColorStop(1, withAlpha(ink, 0))
      ctx.fillStyle = g
      ctx.save()
      ctx.translate(at, y)
      ctx.scale(1, ry / rx)
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2)
      ctx.restore()
    }
  }
  // Each pass of the flame left a lick of soot, thinner the further back.
  for (let i = 0; i < Math.round(told.smudge * 70); i++) {
    if (!(i % 8)) yield
    const back = rand() ** 1.4 * 2.1
    soot(rand() * W, rim - back * cm, W * (0.03 + rand() * 0.06), (0.3 + rand() * 0.6) * cm, i % 3 ? sooty : dark, 0.8 - back * 0.24)
  }
  if (told.patch) {
    const burnt = mix(sooty, dark, 0.4)
    // The flame held to the one side that lagged: a tongue burnt back.
    const x = (CIGAR_NEAR / (Math.PI * 2)) * W * 0.86
    soot(x, rim - 0.4 * cm, W * 0.17, 1.9 * cm, dark, 1, 0.9)
    for (const [y, rx, ry] of [[0.8, 0.07, 0.9], [0.4, 0.11, 1]] as const) soot(x, rim - y * cm, W * rx, ry * cm, burnt, 1, 0.95)
  }
  if (told.toast) {
    // Browned evenly before the flame touched it: darkest at the burn, and as
    // the heat ran out over the leaf, never stopping at a line.
    const wide = Math.max(1, Math.round(W / 256)), turn = (Math.PI * 2) / W
    for (let x = 0; x < W; x += wide) {
      if (!(x % (wide * 32))) yield
      const reach = (0.8 + 0.07 * Math.sin(x * turn * 3 + 1) + 0.05 * Math.sin(x * turn * 8 + 2) + rand() * 0.07) * cm
      const g = ctx.createLinearGradient(0, rim - reach, 0, rim)
      g.addColorStop(0, withAlpha(dark, 0))
      g.addColorStop(0.3, withAlpha(dark, 0.3))
      g.addColorStop(0.62, withAlpha(dark, 0.62))
      g.addColorStop(1, withAlpha(char, 0.86))
      ctx.fillStyle = g
      ctx.fillRect(x, rim - reach, wide, H - rim + reach)
    }
  }
}

/** The cut foot of a whole cigar seen end on, as parts of its radius in
 *  from its rim: the wrapper's thin ring, then the binder's under it; the
 *  rest is the filler. */
export const CIGAR_FOOT = Object.freeze({ wrapper: 0.045, binder: 0.065 })

/** The filler's own ground: darker than the wrapper and redder, the leaf's
 *  deeper shades. What the roll's own end is painted where the foot's face
 *  covers it, and what the face is laid on. */
export const footGround = (shade: Hex, look: Look): Hex => deepen(mix(shade, MATERIAL_TINT.leaf['colorado-maduro'], 0.5), 0.22, look)

/**
 * THE CUT FOOT of a whole cigar, seen end on: a square picture `S` across
 * whose middle disc is the foot (its rim on the picture's edge). What a cut
 * foot shows: a thin ring of the wrapper's own leaf, the binder's ring under
 * it, and inside them the FILLER, the bunch's leaves folded and packed end
 * on, darker than the wrapper and coarser, mottled in the leaf's own shades
 * (paler toward the rim, the darkest rolled in the middle), its folds dark
 * lines that wander as a folded leaf does, a light edge along each, and
 * specks of broken leaf. It is laid on a face of its own (the roll's sheen
 * would wash a face seen end on to the wrapper's own pale), matte. Every
 * colour is the look's leaf tints, deepened and mixed the look's way.
 */
export function paintFootFace(ctx: Ctx2D, S: number, shade: Hex, look: Look): void {
  if (!(S >= 8)) return
  const R = S / 2, s = S / 256
  const leaf = MATERIAL_TINT.leaf
  const random = seeded(1964)
  const ground = footGround(shade, look)
  const filler = 1 - CIGAR_FOOT.wrapper - CIGAR_FOOT.binder
  ctx.clearRect(0, 0, S, S)
  ctx.save()
  ctx.beginPath()
  ctx.arc(R, R, R, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, S, S)
  // Paler toward its rim, its darkest leaf rolled in the middle.
  const middle = ctx.createRadialGradient(R, R, 0, R, R, R * filler)
  middle.addColorStop(0, withAlpha(deepen(leaf.maduro, 0.3, look), 0.75))
  middle.addColorStop(0.55, withAlpha(ground, 0))
  middle.addColorStop(1, withAlpha(mix(shade, leaf.sumatra, 0.5), 0.4))
  ctx.fillStyle = middle
  ctx.fillRect(0, 0, S, S)
  // Mottled: patches of the bunch's leaves, each its own shade.
  const patches = [leaf.habano, leaf.colorado, leaf['colorado-maduro'], leaf.maduro, leaf.sumatra]
  for (let i = 0; i < 60; i++) {
    const rho = Math.sqrt(random()) * filler * 0.95, a = random() * Math.PI * 2
    const size = (0.05 + random() * 0.1) * R
    ctx.fillStyle = withAlpha(deepen(patches[Math.floor(random() * patches.length)]!, 0.12 + random() * 0.22, look), 0.22 + random() * 0.25)
    ctx.beginPath()
    ctx.ellipse(R + rho * R * Math.cos(a), R + rho * R * Math.sin(a), size, size * (0.5 + random() * 0.5), random() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  // The folds: a dark line where each leaf is folded on itself, wandering
  // back and forth as it goes, and a light edge beside it.
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let i = 0; i < 34; i++) {
    const rho = 0.08 + Math.sqrt(random()) * 0.74, a = random() * Math.PI * 2
    let x = rho * Math.cos(a), y = rho * Math.sin(a)
    let heading = random() * Math.PI * 2
    const wave = 0.6 + random() * 0.9, phase = random() * 6.28, steps = 8 + Math.floor(random() * 14)
    const line: { x: number; y: number }[] = [{ x, y }]
    for (let k = 0; k < steps; k++) {
      heading += Math.sin(k * wave + phase) * 0.6
      x += Math.cos(heading) * 0.04
      y += Math.sin(heading) * 0.04
      if (Math.hypot(x, y) > filler - 0.02) break
      line.push({ x, y })
    }
    const trace = (dx: number, dy: number): void => {
      ctx.beginPath()
      line.forEach((p, k) => (k ? ctx.lineTo : ctx.moveTo).call(ctx, R + p.x * R + dx, R + p.y * R + dy))
      ctx.stroke()
    }
    ctx.strokeStyle = withAlpha(deepen(ground, 0.5, look), 0.8)
    ctx.lineWidth = (1.2 + random() * 1.4) * s
    trace(0, 0)
    ctx.strokeStyle = withAlpha(soften(mix(shade, leaf.sumatra, 0.4), 0.2, look), 0.35)
    ctx.lineWidth = Math.max(1, 0.8 * s)
    trace(-1.2 * s, -1.2 * s)
  }
  // Specks of the broken leaf.
  for (let i = 0; i < 220; i++) {
    const rho = Math.sqrt(random()) * filler, a = random() * Math.PI * 2
    ctx.fillStyle = withAlpha(random() < 0.6 ? deepen(ground, 0.45, look) : soften(ground, 0.25, look), 0.3 + random() * 0.35)
    ctx.fillRect(R + rho * R * Math.cos(a), R + rho * R * Math.sin(a), (0.8 + random() * 1.4) * s, (0.8 + random() * 1.2) * s)
  }
  ctx.restore()
  // The binder's ring, then the wrapper's own thin ring at the rim, the dark
  // hair of the cut between them and the filler.
  const ring = (from: number, to: number, colour: string): void => {
    ctx.beginPath()
    ctx.arc(R, R, R * to, 0, Math.PI * 2)
    ctx.arc(R, R, R * from, 0, Math.PI * 2, true)
    ctx.fillStyle = colour
    ctx.fill()
  }
  ring(filler, 1 - CIGAR_FOOT.wrapper, deepen(mix(leaf.sumatra, shade, 0.45), 0.18, look))
  ring(1 - CIGAR_FOOT.wrapper, 1, mix(shade, soften(shade, 0.3, look), 0.4))
  ctx.strokeStyle = withAlpha(deepen(ground, 0.55, look), 0.85)
  ctx.lineWidth = Math.max(1, 0.9 * s)
  for (const at of [filler, 1 - CIGAR_FOOT.wrapper]) {
    ctx.beginPath()
    ctx.arc(R, R, R * at, 0, Math.PI * 2)
    ctx.stroke()
  }
}

/** How many of the skin's tiles lie across one of the leaf's. */
const PORES_ACROSS = 6

/** The leaf's fine skin, seen only near: its small cells, close and uneven,
 *  drawn out a little along the roll, with a pore here and there. A tile that
 *  meets itself, thin enough to be laid over the leaf's own; as a normal map
 *  too (`relief`). */
export function* paintPores(ctx: Ctx2D, S: number, shade: Hex, look: Look, relief = false): Spread {
  const random = seeded(83)
  const cells = Array.from({ length: 150 }, () => [random() * S, random() * S, random()] as const)
  const image = ctx.createImageData(S, S), data = image.data, high = new Float32Array(S * S)
  const round = (d: number): number => { const a = Math.abs(d) % S; return Math.min(a, S - a) }
  // Each cell's own few neighbours, by a coarse grid.
  const wide = 8, grid: (readonly [number, number, number])[][] = Array.from({ length: wide * wide }, () => [])
  for (const cell of cells) {
    const cx = Math.floor((cell[0] / S) * wide), cy = Math.floor((cell[1] / S) * wide)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) grid[((cy + j + wide) % wide) * wide + ((cx + i + wide) % wide)]!.push(cell)
  }
  const size = S / 12
  for (let y = 0; y < S; y++) {
    if (!(y % 4)) yield
    for (let x = 0; x < S; x++) {
      let one = 9, two = 9, own = 0
      for (const [cx, cy, tone] of grid[Math.floor((y / S) * wide) * wide + Math.floor((x / S) * wide)]!) {
        const dx = round(x - cx) * 1.25, dy = round(y - cy) * 0.8, d = Math.sqrt(dx * dx + dy * dy) / size
        if (d < one) { two = one; one = d; own = tone } else if (d < two) two = d
      }
      const wall = 1 - smooth(0.02, 0.24, two - one), pore = own > 0.86 ? 1 - smooth(0.08, 0.2, one) : 0
      high[y * S + x] = 0.5 * (1 - wall) + 0.18 * own - 0.5 * pore
    }
  }
  const dark = rgbOf(deepen(shade, 0.75, look)), pale = rgbOf(soften(shade, 0.35, look))
  for (let y = 0; y < S; y++) {
    if (!(y % 16)) yield
    for (let x = 0; x < S; x++) {
      const i = y * S + x, at = i * 4
      if (relief) {
        const dx = (high[y * S + (x + 1) % S]! - high[y * S + (x + S - 1) % S]!) * 1.1, dy = (high[((y + 1) % S) * S + x]! - high[((y + S - 1) % S) * S + x]!) * 1.1
        const long = Math.sqrt(dx * dx + dy * dy + 1)
        data[at] = (-dx / long * 0.5 + 0.5) * 255; data[at + 1] = (-dy / long * 0.5 + 0.5) * 255; data[at + 2] = (1 / long * 0.5 + 0.5) * 255
        data[at + 3] = 62
      } else {
        const ink = high[i]! < 0.42 ? dark : pale
        data[at] = ink[0]; data[at + 1] = ink[1]; data[at + 2] = ink[2]
        data[at + 3] = Math.min(1, Math.abs(high[i]! - 0.42)) * 46
      }
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** What a cut opens at the head: the cut foot's own picture, in shadow where
 *  the cut goes in. */
export function paintCutFace(ctx: Ctx2D, S: number, shade: Hex, look: Look, inward: boolean): void {
  paintFootFace(ctx, S, shade, look)
  if (!inward) return
  ctx.fillStyle = withAlpha(deepen(footGround(shade, look), 0.8, look), 0.4)
  ctx.fillRect(0, 0, S, S)
}

/** What of a band is gilt, as light: a mask of its picture, bright where the
 *  print is gold or yellow and nothing elsewhere. */
export function* paintGilt(from: Ctx2D, to: Ctx2D, W: number, H: number): Spread {
  const read = from.getImageData(0, 0, W, H)
  const out = to.createImageData(W, H)
  yield
  for (let i = 0; i < read.data.length; i += 4) {
    if (!(i % (W * 64))) yield
    const gold = Math.max(0, Math.min(1, ((read.data[i]! - read.data[i + 2]!) / 255 - 0.3) * 2.2))
    for (let k = 0; k < 3; k++) out.data[i + k] = read.data[i + k]! * gold
    out.data[i + 3] = 255
  }
  to.putImageData(out, 0, 0)
}

/** A tile held as numbers (the kit's `MaterialMaps`), as something a canvas
 *  draws from. */
export function tileOf(bytes: Uint8Array, size: number, canvas: (w: number, h: number) => { canvas: HTMLCanvasElement; ctx: Ctx2D }): HTMLCanvasElement {
  const made = canvas(size, size)
  const image = made.ctx.createImageData(size, size)
  image.data.set(bytes.subarray(0, size * size * 4))
  made.ctx.putImageData(image, 0, 0)
  return made.canvas
}

// ── the bands ─────────────────────────────────────────────────────────
//
// The bands are not painted here: the house's two bands and a maker's band
// are the band part's (decor/kit/parts/band, W3-R07), one painter for every
// cigar and every page that wears them (W3-R11).

// ── the ash and the fire ──────────────────────────────────────────────

/** Where the ash is ringed in its picture: each draw the smoker took left a
 *  ring, and a good ash stacks in thin uneven leaves. A fraction of the side's
 *  length each, with how dark its edge is. The shape's own grooves are among
 *  them. */
function ashRings(grooves: readonly CigarAshGroove[]): { readonly at: number; readonly dark: number }[] {
  const rand = seeded(616)
  const out: { at: number; dark: number }[] = grooves.map(groove => ({ at: groove.at, dark: Math.min(1, 0.45 + groove.depth * 10) }))
  for (let at = 0.012; at < 0.99; at += 0.014 + rand() ** 2 * 0.05) out.push({ at, dark: 0.12 + rand() ** 2 * 0.5 })
  return out.sort((a, b) => a.at - b.at)
}

/**
 * THE ASH, grain by grain: a warm grey, never a neutral one, white where it
 * burned clean and charcoal where it did not. It lies in thin leaves, one over
 * the last, whose edges break off and start again round the roll and are never
 * a drawn line; the light catches each edge from the lit end. Its flat end is
 * where the last of it broke away: the rolled leaves of the filler, crumbled,
 * its middle no darker than its rim (a dark middle reads as the open end of a
 * tube), and nothing on it drawn round its middle by a compass.
 */
export function* paintAsh(ctx: Ctx2D, W: number, H: number, { round, long }: AshGrain, grooves: readonly CigarAshGroove[], look: Look): Spread {
  const pale = rgbOf(mix(BURN_TINT.ash.pale, look.lightKey, 0.25)), mid = rgbOf(BURN_TINT.ash.mid), char = rgbOf(deepen(BURN_TINT.ash.char, 0.2, look))
  const rand = seeded(4242)
  const image = ctx.createImageData(W, H), data = image.data
  const put = (i: number, light: number, soot: number): void => {
    const up = Math.max(0, Math.min(1, light)), down = Math.max(0, Math.min(1, soot))
    for (let c = 0; c < 3; c++) { const lit = mid[c]! + (pale[c]! - mid[c]!) * (up * 1.5 - 0.5); data[i * 4 + c] = lit + (char[c]! - lit) * down }
    data[i * 4 + 3] = 255
  }
  const sideH = Math.round(ASH_SIDE * H)
  /** Noise with cells `wide` round the roll and `long` down it, in centimetres. */
  const field = (wide: number, tall: number): Spread<Float32Array> => speckle(W, sideH, Math.max(3, Math.round(round / wide)), Math.max(2, Math.round(long / tall)), rand)
  const sway = yield* field(0.9, 0.5), nudge = yield* field(0.2, 0.16), cloud = yield* field(0.7, 0.4), patch = yield* field(0.3, 0.14)
  const torn = yield* field(0.42, 0.045), flake = yield* field(0.13, 0.05), grain = yield* field(0.032, 0.022)
  const rings = ashRings(grooves).map(ring => ({ ...ring, at: ring.at * long, tone: rand() - 0.5, keeps: 0.24 + rand() * 0.42 }))
  const before = new Float32Array(W)
  for (let y = 0, i = 0; y < sideH; y++) {
    if (!(y % 4)) yield
    const down = (y / sideH) * long
    for (let x = 0; x < W; x++, i++) {
      const at = down + (sway[i]! - 0.5) * 0.2 + (nudge[i]! - 0.5) * 0.07
      let r = 0, far = rings.length - 1
      while (r < far) { const half = (r + far + 1) >> 1; if (rings[half]!.at <= at) r = half; else far = half - 1 }
      const ring = rings[r]!, off = Math.max(0, at - ring.at), next = (rings[r + 1]?.at ?? long) - ring.at
      // An edge is there where its leaf broke, and gone where it did not.
      const edge = smooth(ring.keeps, ring.keeps + 0.22, torn[i]!) * (0.35 + 0.65 * ring.dark)
      const rough = flake[i]! - 0.5, fine = grain[i]! - 0.5
      // Each leaf rises from the crack at its foot to its own lip.
      const height = edge * Math.min(1, off / Math.max(0.03, next)) + rough * 0.9 + fine * 0.35
      const lit = y ? (height - before[x]!) * 0.5 * (W / 512) : 0
      before[x] = height
      const clean = cloud[i]! * 0.42 + patch[i]! * 0.58
      const light = 0.56 + ring.tone * 0.2 + (clean - 0.5) * 0.5 + rough * 0.26 + fine * 0.3 + (rand() - 0.5) * 0.07 + Math.max(-0.22, Math.min(0.22, lit))
      const crack = edge * Math.exp(-((off / (0.008 + ring.dark * 0.012)) ** 2)) * 0.62
      const soot = smooth(0.66, 0.95, 1 - clean + rough * 0.4) * 0.34 + smooth(0.8, 0.97, grain[i]! * 0.6 + flake[i]! * 0.4) * 0.5
      // Just off the burn it has not burned clean yet.
      put(i, light, Math.max(crack, soot, (1 - smooth(0, 0.3, at)) * 0.4 * (0.4 + flake[i]!)))
    }
  }

  // The end, painted as the flat thing it is: a row of the picture is a circle on it.
  const faceTall = H - sideH, S = 256, wear = yield* speckle(S, S, 9, 9, rand), chip = yield* speckle(S, S, 34, 34, rand), dot = yield* speckle(S, S, 96, 96, rand)
  const from = (all: Float32Array, a: number, b: number): number => all[Math.min(S - 1, Math.max(0, Math.round((b * 0.49 + 0.5) * S))) * S + Math.min(S - 1, Math.max(0, Math.round((a * 0.49 + 0.5) * S)))]!
  for (let y = sideH, i = sideH * W; y < H; y++) {
    if (!(y % 4)) yield
    const r = 1 - (y - sideH) / Math.max(1, faceTall)
    for (let x = 0; x < W; x++, i++) {
      const turn = (x / W) * Math.PI * 2, a = Math.cos(turn) * r, b = Math.sin(turn) * r
      const clean = from(wear, a, b), rough = from(chip, a, b), fine = from(dot, a, b)
      // The filler's leaves, folded into one another: bands that bend and never close.
      const fold = Math.sin((a * 1.7 + b * 0.9 + clean * 1.5) * 8.5 + Math.sin(b * 5 + clean * 5) * 1.6)
      const gap = smooth(0.9, 1, fold) * smooth(0.55, 0.85, rough)
      put(i, 0.6 + (clean - 0.5) * 0.5 + (rough - 0.5) * 0.42 + (fine - 0.5) * 0.36 + (rand() - 0.5) * 0.08 + fold * 0.05 + smooth(0.9, 1, r) * 0.18,
        Math.max(gap * 0.5, smooth(0.74, 0.95, fine * 0.55 + rough * 0.45) * 0.6))
    }
  }
  ctx.putImageData(image, 0, 0)
}

type Rgb = readonly [number, number, number]
const rgbOf = (hex: Hex): Rgb => { const n = toNumber(hex); return [n >> 16, (n >> 8) & 255, n & 255] }
const smooth = (from: number, to: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t) }

/** Noise over a picture, nought to one, meeting itself round the roll:
 *  `wide` cells across and `tall` down. */
function* speckle(W: number, H: number, wide: number, tall: number, random: () => number): Spread<Float32Array> {
  const cells = Float32Array.from({ length: wide * (tall + 1) }, random), out = new Float32Array(W * H)
  for (let y = 0; y < H; y++) {
    if (!(y % 16)) yield
    const v = (y / H) * tall, r = Math.floor(v), t = smooth(0, 1, v - r)
    for (let x = 0; x < W; x++) {
      const u = (x / W) * wide, c = Math.floor(u), s = smooth(0, 1, u - c), next = (c + 1) % wide
      const a = cells[r * wide + c]! * (1 - s) + cells[r * wide + next]! * s
      const b = cells[(r + 1) * wide + c]! * (1 - s) + cells[(r + 1) * wide + next]! * s
      out[y * W + x] = a + (b - a) * t
    }
  }
  return out
}

/** A broken edge round the roll, nought to one: straight cuts between uneven
 *  points, and here and there a sheer break. */
function chipped(W: number, points: number, random: () => number): Float32Array {
  const wide = Array.from({ length: points }, () => 0.25 + random() ** 2 * 2.6), all = wide.reduce((sum, one) => sum + one, 0)
  const highs = wide.map(() => random()), sheer = wide.map(() => random() < 0.3)
  const out = new Float32Array(W)
  let at = 0, i = 0
  for (let x = 0; x < W; x++) {
    while (i < points - 1 && x > at + (wide[i]! / all) * W) at += (wide[i++]! / all) * W
    const t = Math.min(1, (x - at) / ((wide[i]! / all) * W)), next = highs[(i + 1) % points]!
    out[x] = highs[i]! + (next - highs[i]!) * (sheer[i] ? smooth(0.86, 1, t) : t)
  }
  return out
}

/**
 * THE CHAR along the burn line, laid on its strip (cigar-burn.ts `CHAR_ROWS`):
 * down the picture the scorch, clear at its start and burnt deeper along the
 * leaf's own fibres; the rim, black and cracked, its inner edge broken in
 * shards and never blurred; the leaf's broken edge, dusted with ash; and the
 * last flakes of char on the ash, each with an edge of its own.
 */
export function* paintChar(ctx: Ctx2D, W: number, H: number, shade: Hex, look: Look): Spread {
  const random = seeded(1871)
  const image = ctx.createImageData(W, H), data = image.data
  const [, , RIM, , LIP, FOOT] = CHAR_ROWS
  const black = rgbOf(deepen(mix(BURN_TINT.ash.char, look.shadow, 0.86), 0.68, look)), worn = rgbOf(mix(BURN_TINT.ash.char, look.shadow, 0.6))
  const seared = rgbOf(deepen(mix(shade, look.shadow, 0.55), 0.5, look)), dust = rgbOf(mix(BURN_TINT.ash.mid, BURN_TINT.ash.char, 0.3))
  const fibre = yield* speckle(W, H, Math.round(W / 6), 2, random), blotch = yield* speckle(W, H, 24, 3, random)
  const crack = yield* speckle(W, H, Math.round(W / 9), 12, random), grain = yield* speckle(W, H, Math.round(W / 3), 40, random)
  const inner = chipped(W, 150, random), flakes = chipped(W, 190, random), loose = chipped(W, 240, random), dusted = chipped(W, 90, random)
  // An edge is a pixel or so soft, no more.
  const sharp = 1.1 / H
  const ink = [0, 0, 0]
  const lay = (over: Rgb, light: number, part: number): void => { for (let k = 0; k < 3; k++) ink[k] = ink[k]! + (over[k]! * light - ink[k]!) * part }
  for (let y = 0; y < H; y++) {
    if (!(y % 2)) yield
    const v = (y + 0.5) / H
    for (let x = 0; x < W; x++) {
      const i = y * W + x, at = i * 4
      const grit = grain[i]!, ridge = 1 - smooth(0.02, 0.07, Math.abs(crack[i]! - 0.5))
      let alpha: number
      // The scorch, and where a fibre burnt through it is black before the rim is.
      const deep = v / RIM + (fibre[i]! - 0.5) * 0.7 + (blotch[i]! - 0.5) * 0.55
      const through = smooth(0.96, 1.06, deep) * smooth(0.3, 0.6, v / RIM)
      ink[0] = seared[0]; ink[1] = seared[1]; ink[2] = seared[2]
      lay(black, 1, through)
      alpha = Math.max(0.86 * smooth(0.25, 1.05, deep), 0.95 * through) * smooth(0, 0.3, v / RIM)
      // The rim over it.
      const rim = smooth(-sharp, sharp, v - RIM - (inner[x]! - 0.5) * 0.17)
      if (rim > 0) {
        lay(worn, 0.55 + 0.6 * crack[i]! + 0.35 * (grit - 0.5), rim)
        lay(black, 0.9, rim * ridge)
        lay(dust, 0.7 + 0.5 * grit, rim * 0.5 * smooth(0.78, 0.86, dusted[x]!) * smooth(LIP - 0.05, LIP - 0.02, v))
        alpha = Math.max(alpha, rim)
      }
      if (v > FOOT) {
        // The flakes end where each broke, and a few lie loose past them.
        const out = (v - FOOT) / (1 - FOOT)
        const held = 1 - smooth(-3 * sharp, 3 * sharp, out - 0.16 - flakes[x]! ** 1.7 * 0.62)
        const fell = smooth(0.8, 0.88, loose[x]!) * smooth(0, 0.08, out - 0.42) * (1 - smooth(0, 0.08, out - 0.62 - 0.3 * flakes[x]!))
        alpha = Math.max(held, fell)
        lay(black, 1, 0.5)
      }
      for (let k = 0; k < 3; k++) data[at + k] = Math.max(0, Math.min(255, ink[k]!))
      data[at + 3] = alpha * 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** What glows along the burn line: a thin uneven thread in the crack under
 *  the leaf's broken edge, breaking off and beginning again, and here and
 *  there a crack of the char lit from under. Light, on the char's own strip,
 *  black where there is none. Told razor even it is steady (`crisp`); relit,
 *  much of it is out (`dead`); lit at once it stands open (`flare`). */
export function* paintFire(ctx: Ctx2D, W: number, H: number, told: Pick<CigarTold, 'crisp' | 'dead' | 'flare'> = CIGAR_UNTOLD): Spread {
  const { hot, glow, deep } = BURN_TINT.ember
  const inks = [deep, glow, hot].map(rgbOf) as [Rgb, Rgb, Rgb]
  const { crisp, dead, flare } = told
  const random = seeded(909)
  const image = ctx.createImageData(W, H), data = image.data
  const [, , RIM, , LIP] = CHAR_ROWS
  const wide = yield* speckle(W, 1, 31, 1, random), fine = yield* speckle(W, 1, 140, 1, random), out = yield* speckle(W, 1, 9, 1, random)
  const over = chipped(W, 170, random), under = chipped(W, 150, random)
  const crack = yield* speckle(W, H, Math.round(W / 9), 12, random), lit = yield* speckle(W, H, 46, 2, random)
  const sharp = 1.4 / H
  for (let x = 0; x < W; x++) {
    if (!(x % 32)) yield
    const alive = dead > 0 ? smooth(dead - 0.08, dead + 0.06, 0.16 + out[x]! * 0.84) : 1
    // How hot it is here, and how far the crack stands open.
    const wild = smooth(0.2, 0.85, 0.6 * wide[x]! + 0.4 * fine[x]!)
    const heat = alive * (wild * (1 - crisp) + 0.62 * crisp) * Math.min(1.25, 0.85 + 0.15 * flare)
    const open = alive * flare * ((0.012 + 0.075 * wild) * (1 - crisp) + 0.04 * crisp)
    const from = LIP + 0.012 + 0.03 * (over[x]! ** 2) * (1 - crisp), to = from + open * (0.55 + 0.9 * under[x]! * (1 - crisp) + 0.3 * crisp)
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H, at = (y * W + x) * 4
      const inside = smooth(-sharp, sharp, v - from) * (1 - smooth(-sharp * 2, sharp * 2, v - to))
      // Hottest at the leaf, redder as it goes out over the ash.
      let warm = inside * (0.18 + heat * 0.85) * (1 - 0.45 * Math.max(0, Math.min(1, (v - from) / Math.max(1e-6, to - from))))
      if (v > RIM + 0.07 && v < LIP) {
        const vein = 1 - smooth(0.012, 0.04 * flare, Math.abs(crack[y * W + x]! - 0.5))
        warm = Math.max(warm, 0.3 * vein * smooth(0.6, 0.72, lit[y * W + x]!) * smooth(0.3, 0.6, alive) * (1 - crisp))
      }
      if (warm > 0.01) {
        const [a, b, t] = warm < 0.62 ? [inks[0], inks[1], warm / 0.62] : [inks[1], inks[2], Math.min(1, (warm - 0.62) / 0.45)]
        const bright = Math.min(1, warm * 1.7)
        for (let k = 0; k < 3; k++) data[at + k] = (a[k]! + (b[k]! - a[k]!) * t) * bright
      }
      data[at + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

/** The cherry under the ash: all fire, dulled where ash still clings. */
export function paintCherry(ctx: Ctx2D, W: number, H: number): void {
  const { hot, glow, deep } = BURN_TINT.ember
  const rand = seeded(313)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, deep)
  g.addColorStop(0.55, glow)
  g.addColorStop(1, hot)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const char = BURN_TINT.ash.char
  for (let i = 0; i < 170; i++) {
    const x = rand() * W, y = rand() * H, r = 4 + rand() * 18
    const a = 0.3 + rand() * 0.55
    for (const at of [x, x - W, x + W]) {
      const fleck = ctx.createRadialGradient(at, y, 0, at, y, r)
      fleck.addColorStop(0, withAlpha(char, a))
      fleck.addColorStop(1, withAlpha(char, 0))
      ctx.fillStyle = fleck
      ctx.fillRect(at - r, y - r, r * 2, r * 2)
    }
  }
}

/** The glow in the air round the fire: a soft round mask, tinted where it
 *  is drawn. */
export function paintHalo(ctx: Ctx2D, S: number): void {
  const c = S / 2
  const g = ctx.createRadialGradient(c, c, 0, c, c, c)
  g.addColorStop(0, withAlpha(MAP_DATA.full, 0.9))
  g.addColorStop(0.25, withAlpha(MAP_DATA.full, 0.35))
  g.addColorStop(1, withAlpha(MAP_DATA.full, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
}

/** One mote of smoke: a soft ball, thinner on one side so that a turned
 *  crowd of them reads as wisps and not as dots. A mask: the plume's colour
 *  is the room's smoke, given where each mote is drawn. */
export function paintSmoke(ctx: Ctx2D, S: number): void {
  const rand = seeded(11)
  const c = S / 2
  const body = ctx.createRadialGradient(c, c, 0, c, c, c)
  body.addColorStop(0, withAlpha(MAP_DATA.full, 0.85))
  body.addColorStop(0.35, withAlpha(MAP_DATA.full, 0.42))
  body.addColorStop(0.7, withAlpha(MAP_DATA.full, 0.12))
  body.addColorStop(1, withAlpha(MAP_DATA.full, 0))
  ctx.fillStyle = body
  ctx.fillRect(0, 0, S, S)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2, d = c * (0.35 + rand() * 0.45), r = c * (0.18 + rand() * 0.22)
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d
    const hole = ctx.createRadialGradient(x, y, 0, x, y, r)
    hole.addColorStop(0, withAlpha(MAP_DATA.none, 0.25 + rand() * 0.3))
    hole.addColorStop(1, withAlpha(MAP_DATA.none, 0))
    ctx.fillStyle = hole
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // A fine grain all through it: a mote is laid so thin that its even falloff
  // would show as rings, one for each step of the screen's own colours.
  for (let i = 0; i < 900; i++) {
    const a = rand() * Math.PI * 2, d = c * Math.sqrt(rand()) * 0.94, r = S * (0.014 + rand() * 0.02)
    const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d
    ctx.globalCompositeOperation = i % 2 ? 'destination-out' : 'source-over'
    ctx.fillStyle = withAlpha(MAP_DATA.full, i % 2 ? 0.22 : 0.09 * (1 - d / c))
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.globalCompositeOperation = 'source-over'
}

/** The strands in a sheet of smoke: down the picture the way it was let go,
 *  across it fine uneven threads that part, thin out and run together. A
 *  mask, and it meets itself every way. */
export function paintStrands(ctx: Ctx2D, S: number): void {
  const random = seeded(47)
  const image = ctx.createImageData(S, S), data = image.data
  const threads = Array.from({ length: 34 }, () => ({
    at: random(), wide: 0.004 + random() ** 2 * 0.022, full: 0.25 + random() * 0.6, sway: 0.004 + random() * 0.012, turns: 1 + Math.floor(random() * 3), from: random() * 6.283, ebb: 1 + Math.floor(random() * 4),
  }))
  for (let y = 0; y < S; y++) {
    const v = (y / S) * Math.PI * 2
    const row = new Float32Array(S).fill(0.5)
    for (const one of threads) {
      const at = one.at + one.sway * Math.sin(v * one.turns + one.from), full = one.full * (0.55 + 0.45 * Math.sin(v * one.ebb + one.from * 2))
      const reach = Math.ceil(one.wide * 3 * S)
      for (let d = -reach; d <= reach; d++) {
        const x = Math.round(at * S) + d
        row[((x % S) + S) % S]! += full * Math.exp(-(((x / S - at) / one.wide) ** 2))
      }
    }
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 255
      data[i + 3] = Math.min(255, row[x]! * 190)
    }
  }
  ctx.putImageData(image, 0, 0)
}
