// revolucionstyle.com/decor/artifacts/cigar/cigar-paint.ts
//
// THE CIGAR'S PICTURES, painted on a canvas when it is made. Every colour is
// the look's (look/journal-look.ts): the leaf is the kit's leaf in the
// wrapper's shade, the bands are their own printed colours (`BAND_TINT`,
// unchanged since 2026-12-05, owner decision D-7), the ash and the fire are
// `BURN_TINT`, and a picture that is only a mask (a mote of smoke, the glow's
// halo) is written from `MAP_DATA`. Nothing here names a colour of its own.
//
// Alpha is not a colour: a stroke laid thinly over the leaf is a look colour
// with some of the leaf showing through, made by the look's own `rgba`
// (imported here as `withAlpha`, for what it does).

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { seeded } from '../../kit/lathe.js'
import {
  BAND_TINT,
  BURN_TINT,
  MAP_DATA,
  deepen,
  mix,
  soften,
  rgba as withAlpha,
  type Hex,
  type Look,
} from '../../look/journal-look.js'
import { CIGAR_LAP_START, ashSide, type CigarAshGroove, type CigarMeasure } from './cigar-shapes.js'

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
 *   · the burn: the last of the leaf scorched, then charred, along an edge
 *     that is never straight.
 *
 * `relief` paints the same marks as data: the tile is a normal map, and
 * only the tiles are laid (the lap is a real step in the shape).
 */
export function paintWrapper(
  ctx: Ctx2D, W: number, H: number,
  tile: CigarTile, measure: CigarMeasure, vOf: (x: number) => number,
  shade: Hex, look: Look, relief = false,
): void {
  const side = W / LEAF_TILES_AROUND
  for (let y = 0; y < H; y += side) {
    for (let x = 0; x < W; x += side) ctx.drawImage(tile, x, y, side, side)
  }
  if (relief) return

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

  // The burn: about a third of a centimetre of scorch, then char.
  const rand = seeded(1959)
  const phase = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28]
  const reach = Math.max(8, H * (0.38 / Math.max(1, measure.burn - measure.head)))
  const char = mix(BURN_TINT.ash.char, look.shadow, 0.55)
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const edge = H - reach * 0.22 + reach * (0.08 * Math.sin(a * 2 + phase[0]) + 0.05 * Math.sin(a * 5 + phase[1])
      + 0.04 * Math.sin(a * 11 + phase[2]) + 0.03 * Math.sin(a * 23 + phase[3]))
    const g = ctx.createLinearGradient(0, edge - reach, 0, edge)
    g.addColorStop(0, withAlpha(dark, 0))
    g.addColorStop(0.55, withAlpha(dark, 0.5))
    g.addColorStop(0.82, withAlpha(char, 0.96))
    g.addColorStop(1, withAlpha(char, 1))
    ctx.fillStyle = g
    ctx.fillRect(x, edge - reach, 2, H - edge + reach)
  }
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

const LETTERS = '"Helvetica Neue", Arial, sans-serif'

function hexagon(ctx: Ctx2D, x: number, y: number, r: number): void {
  // Pointy-top, as the Hypercomb mark stands.
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
}

/** The band's gold: pale to deep down a strip, as foil catches the light. */
function gold(ctx: Ctx2D, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, BAND_TINT.hive.goldPale)
  g.addColorStop(0.5, BAND_TINT.hive.gold)
  g.addColorStop(1, BAND_TINT.hive.goldDeep)
  return g
}

/** How the band's word is set, in the band's picture (`W` once round, `H`
 *  head to foot): the strip either side of the seal it stands on, how far
 *  round from the seal's middle that strip's middle is, the letters' size,
 *  the run of them, and each letter's advance. */
export interface BandWordSetting {
  /** From the middle of the picture (the seal) to each strip's middle,
   *  across: a part of `W` is a part of the way round. */
  readonly offset: number
  readonly size: number
  readonly run: number
  readonly strip: number
  readonly advances: readonly number[]
}

/** The space between letters, as a part of their size. */
const TRACK = 0.12
/** The size letters are measured at before they are set. */
const MEASURED_AT = 100

/**
 * Where the band's word goes, and how large. It is SEEN: on the face of the
 * band beside the seal, one strip either side of it as tight as the seal's
 * paper allows, so with the seal facing the viewer both copies lie on the
 * side of the band that faces them, about an eighth of a turn round from
 * its middle (they once stood a quarter round, on the band's very edge,
 * where nobody could read them). It is set ACROSS the band, head to foot,
 * so on a cigar lying head left, as the journal stands it, it reads left to
 * right with its letters upright; the mark and the Revolución band keep the
 * way they were printed (D-7). Its size is the most that keeps the whole
 * word between the band's inner gold rules: a longer word (up to the
 * schema's 14 letters) is set smaller, never cut.
 */
export function bandWordAt(ctx: Ctx2D, W: number, H: number, word: string): BandWordSetting {
  const k = H / 304
  const letters = [...word.toLocaleUpperCase()]
  ctx.font = `700 ${MEASURED_AT}px ${LETTERS}`
  const widths = letters.map(letter => ctx.measureText(letter).width / MEASURED_AT)
  // The word's length in letter-sizes, with the space between letters.
  const em = widths.reduce((sum, width) => sum + width, 0) + TRACK * Math.max(0, letters.length - 1)
  const across = H - 2 * 36 * k
  const size = Math.min(34 * k, across / Math.max(em, 1e-6))
  const strip = size * 1.3
  // The seal's paper, half its width across: a pointy-top hexagon's flats.
  const seal = (H * 0.34 + 12 * k) * Math.cos(Math.PI / 6)
  return {
    offset: Math.min(W * 0.2, seal + 7 * k + strip / 2),
    size,
    run: em * size,
    strip,
    advances: widths.map(width => (width + TRACK) * size),
  }
}

/**
 * THE MAIN BAND — Hypercomb: near-black paper, a honeycomb pressed into it
 * in dull gold, the mark (a solid gold hexagon with the H cut out of it) as
 * the seal, and the band's word either side of it, where it is seen
 * (`bandWordAt`). The word is the cigar's `band` prop, HYPERCOMB unless a
 * tile says otherwise; a longer word is set smaller so it keeps to its strip.
 */
export function paintHiveBand(ctx: Ctx2D, W: number, H: number, word: string): void {
  const paper = BAND_TINT.hive.paper
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  const k = H / 304

  // The comb: every cell an outline, brighter toward the middle of the band.
  const cell = 21 * k
  const stepX = cell * Math.sqrt(3), stepY = cell * 1.5
  ctx.lineWidth = 2 * k
  for (let row = -1; row * stepY < H + cell; row++) {
    for (let col = -1; col * stepX < W + stepX; col++) {
      const x = col * stepX + (row % 2 ? stepX / 2 : 0), y = row * stepY
      const near = 1 - Math.min(1, Math.abs(y - H / 2) / (H / 2))
      ctx.strokeStyle = withAlpha(BAND_TINT.hive.goldDeep, 0.16 + near * 0.34)
      hexagon(ctx, x, y, cell - 1.5 * k)
      ctx.stroke()
    }
  }

  // Gold edges, a fine rule inside each.
  for (const [y, h] of [[0, 18], [H / k - 18, 18], [26, 3], [H / k - 29, 3]] as const) {
    ctx.fillStyle = gold(ctx, y * k, (y + h) * k)
    ctx.fillRect(0, y * k, W, h * k)
  }

  // The word, on a clear strip of paper either side of the seal, on the
  // face of the band where it is seen (`bandWordAt`).
  const { offset, size, run, strip, advances } = bandWordAt(ctx, W, H, word)
  const letters = [...word.toLocaleUpperCase()]
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${size.toFixed(1)}px ${LETTERS}`
  for (const side of [1, -1]) {
    ctx.save()
    // Across the band, head to foot: text that runs down the picture.
    ctx.translate(W / 2 + side * offset, H / 2)
    ctx.rotate(Math.PI / 2)
    const pad = 6 * k
    ctx.fillStyle = paper
    ctx.fillRect(-run / 2 - pad, -strip / 2, run + pad * 2, strip)
    ctx.fillStyle = gold(ctx, -strip / 2 - k, strip / 2 + k)
    ctx.fillRect(-run / 2 - pad, -strip / 2 - k, run + pad * 2, 2 * k)
    ctx.fillRect(-run / 2 - pad, strip / 2 - k, run + pad * 2, 2 * k)
    ctx.fillStyle = gold(ctx, -size / 2, size / 2)
    let x = -run / 2
    letters.forEach((letter, i) => {
      ctx.fillText(letter, x, size * 0.05)
      x += advances[i] ?? 0
    })
    ctx.restore()
  }
  for (const x of [W * 0.01, W * 0.99]) {
    ctx.fillStyle = gold(ctx, H / 2 - 10 * k, H / 2 + 10 * k)
    hexagon(ctx, x, H / 2, 10 * k)
    ctx.fill()
  }

  // The seal: the mark itself.
  const cx = W / 2, cy = H / 2, r = H * 0.34
  ctx.fillStyle = paper
  hexagon(ctx, cx, cy, r + 12 * k)
  ctx.fill()
  ctx.strokeStyle = gold(ctx, cy - r, cy + r)
  ctx.lineWidth = 3 * k
  hexagon(ctx, cx, cy, r + 7 * k)
  ctx.stroke()
  ctx.fillStyle = gold(ctx, cy - r, cy + r)
  hexagon(ctx, cx, cy, r - 2 * k)
  ctx.fill()
  // The H is cut out: the paper shows through it.
  ctx.fillStyle = paper
  const bar = r * 0.2, tall = r * 0.92, wide = r * 0.72
  ctx.fillRect(cx - wide / 2, cy - tall / 2, bar, tall)
  ctx.fillRect(cx + wide / 2 - bar, cy - tall / 2, bar, tall)
  ctx.fillRect(cx - wide / 2, cy - bar / 2, wide, bar)
}

function star(ctx: Ctx2D, x: number, y: number, r: number, fill: Hex): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
    const reach = i % 2 ? r * 0.42 : r
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach)
  }
  ctx.closePath()
  ctx.fill()
}

/** The Revolución band's name, as the house writes it. It is the label's
 *  artwork (D-7), not a word of the journal, so no language changes it. */
export const HOUSE_NAME = 'REVOLUCIÓN'

/** THE SECOND BAND — Revolución: a narrow ribbon under the main one in the
 *  house colours. White paper, a black edge, a yellow line inside it, the
 *  name in black repeated round it between yellow stars. Its artwork is the
 *  label's, as ruled on 2026-12-05 (D-7): what it shows and how wide it is
 *  are not the journal's to change. At the size the desk draws the cigar
 *  the name is too small to read (about 2.5 px a letter at 1440 wide), and
 *  whether that is to change is jwize's decision under D-7 (W2-DESK). */
export function paintSecondBand(ctx: Ctx2D, W: number, H: number): void {
  const { black, white, yellow } = BAND_TINT.house
  const k = H / 102
  ctx.fillStyle = white
  ctx.fillRect(0, 0, W, H)
  for (const [y, h, ink] of [[0, 13, black], [102 - 13, 13, black], [13, 8, yellow], [102 - 21, 8, yellow]] as const) {
    ctx.fillStyle = ink
    ctx.fillRect(0, y * k, W, h * k)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `800 ${(40 * k).toFixed(1)}px ${LETTERS}`
  // The word is set as one piece, so its letters keep their own widths.
  ;(ctx as Ctx2D & { letterSpacing?: string }).letterSpacing = `${(3 * k).toFixed(1)}px`
  ctx.fillStyle = black
  for (let n = 0; n < 3; n++) ctx.fillText(HOUSE_NAME, W * (n + 0.5) / 3, H / 2 + 2 * k)
  // A star between each name: black behind, yellow in front, so it holds
  // its edge on white.
  for (let n = 0; n <= 3; n++) {
    star(ctx, W * n / 3, H / 2, 15 * k, black)
    star(ctx, W * n / 3, H / 2, 10.5 * k, yellow)
  }
}

// ── the ash and the fire ──────────────────────────────────────────────

/** Where the ash is ringed in its picture: each draw the smoker took left a
 *  ring, and a good ash stacks like coins. A fraction of the side's length
 *  each, with how dark its edge is. The shape's own grooves are among them. */
function ashRings(grooves: readonly CigarAshGroove[]): { readonly at: number; readonly dark: number }[] {
  const rand = seeded(616)
  const out: { at: number; dark: number }[] = grooves.map(groove => ({ at: groove.at, dark: Math.min(1, 0.55 + groove.depth * 10) }))
  for (let at = 0.05; at < 0.95; at += 0.028 + rand() * 0.03) out.push({ at, dark: 0.25 + rand() * 0.3 })
  return out.sort((a, b) => a.at - b.at)
}

/** The ash: a warm grey, never a neutral one, ringed where the smoker drew in
 *  close bands like stacked coins, its darkest a thin char line right behind
 *  the ember's ring where it meets the leaf, and a flat end face that broke
 *  unevenly: pale grey going to white, a crumbled rim, and dark flecks
 *  scattered over all of it, its middle no darker than its rim (W2-DESK,
 *  from Milestone 1 and its judges). */
export function paintAsh(ctx: Ctx2D, W: number, H: number, measure: CigarMeasure, grooves: readonly CigarAshGroove[], look: Look): void {
  const { pale, mid, char } = BURN_TINT.ash
  const rand = seeded(4242)
  const k = W / 512
  ctx.fillStyle = mid
  ctx.fillRect(0, 0, W, H)

  for (let i = 0; i < 220; i++) {
    const x = rand() * W, y = rand() * H, r = (6 + rand() * 34) * k
    const light = rand() < 0.55
    const a = 0.06 + rand() * 0.14
    // Round the roll it meets itself: a blotch over the seam is drawn again
    // on the far side, and only then.
    for (const at of [x, ...(x - r < 0 ? [x + W] : []), ...(x + r > W ? [x - W] : [])]) {
      const g = ctx.createRadialGradient(at, y, 0, at, y, r)
      g.addColorStop(0, withAlpha(light ? pale : char, a))
      g.addColorStop(1, withAlpha(light ? pale : char, 0))
      ctx.fillStyle = g
      ctx.fillRect(at - r, y - r, r * 2, r * 2)
    }
  }

  // The rings: each band between two rings a shade of its own, each ring a
  // dark edge with a pale lip over it, never level all the way round.
  const sideH = ashSide(measure) * H
  const rings = ashRings(grooves)
  const wobble = (x: number, v: number): number => (Math.sin((x / W) * Math.PI * 6 + v * 40) * 2.4 + Math.sin((x / W) * Math.PI * 14 + v * 90) * 1.2) * k
  const ringPath = (v: number, shift: number): void => {
    ctx.beginPath()
    for (let x = 0; x <= W; x += 8) {
      const y = v * sideH + wobble(x, v) + shift
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  rings.forEach((ring, index) => {
    const next = rings[index + 1]?.at ?? 1
    // The band under this ring: a little paler or a little darker.
    ctx.fillStyle = withAlpha(index % 2 ? pale : mix(mid, char, 0.35), 0.16 + rand() * 0.12)
    ctx.fillRect(0, ring.at * sideH, W, (next - ring.at) * sideH)
  })
  ctx.lineCap = 'round'
  for (const ring of rings) {
    ringPath(ring.at, 0)
    ctx.strokeStyle = withAlpha(deepen(char, 0.35, look), 0.34 + ring.dark * 0.56)
    ctx.lineWidth = (1.4 + ring.dark * 2.2) * k
    ctx.stroke()
    ringPath(ring.at, -2.4 * k)
    ctx.strokeStyle = withAlpha(pale, 0.36 + ring.dark * 0.22)
    ctx.lineWidth = 1.2 * k
    ctx.stroke()
  }

  // Flakes and cracks.
  for (let i = 0; i < 60; i++) {
    let x = rand() * W, y = rand() * sideH
    ctx.strokeStyle = withAlpha(deepen(char, 0.25, look), 0.12 + rand() * 0.22)
    ctx.lineWidth = (0.6 + rand() * 0.9) * k
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let s = 0; s < 3 + rand() * 4; s++) {
      x += (rand() - 0.5) * 26 * k
      y += (rand() - 0.5) * 14 * k
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  // The grain: specks in a few shades, each shade set once.
  const specks = [pale, char, mix(char, mid, 0.25), mix(char, mid, 0.5)]
  for (const [n, shade] of specks.entries()) {
    for (const a of [0.18, 0.3]) {
      ctx.fillStyle = withAlpha(shade, n === 0 ? a : a * 1.1)
      for (let i = 0; i < 400; i++) ctx.fillRect(rand() * W, rand() * H, (1 + rand() * 1.8) * k, (1 + rand() * 1.8) * k)
    }
  }

  // The char line right behind the ember's ring, where it meets the leaf:
  // the darkest of the ash, thin and never level, then fading up the ash.
  const burnt = mix(char, look.shadow, 0.6)
  const line = H * 0.018
  ctx.fillStyle = burnt
  for (let x = 0; x < W; x += 2) {
    const wander = (0.55 + 0.45 * Math.sin((x / W) * Math.PI * 10 + 0.8) * Math.sin((x / W) * Math.PI * 3 + 2.1)) * line
    ctx.fillRect(x, 0, 2, line + wander)
  }
  const base = ctx.createLinearGradient(0, line, 0, line + H * 0.05)
  base.addColorStop(0, withAlpha(char, 0.8))
  base.addColorStop(1, withAlpha(char, 0))
  ctx.fillStyle = base
  ctx.fillRect(0, line, W, H * 0.05)

  // The end face, from its rim (sideH) to its middle (H), where the last ash
  // broke away (W2-DESK, from Milestone 1's judges: a dark middle read as
  // the open end of a tube). Compacted ash is pale, grey going to white, and
  // no darker in its middle than at its rim: a pale crumbled rim, a few
  // faint rings where it broke, and dark flecks scattered over the whole
  // face, as many to each part of it, never gathered at its middle. A row
  // of the picture near the middle is a small circle on the face, so a
  // fleck there is drawn wider across and placed by area.
  const faceTop = sideH - H * 0.01, faceTall = H - faceTop
  ctx.fillStyle = mix(pale, mid, 0.3)
  ctx.fillRect(0, faceTop, W, faceTall)
  const face = ctx.createLinearGradient(0, faceTop, 0, H)
  face.addColorStop(0, withAlpha(mid, 0.28))
  face.addColorStop(0.25, withAlpha(pale, 0.22))
  face.addColorStop(1, withAlpha(pale, 0.3))
  ctx.fillStyle = face
  ctx.fillRect(0, faceTop, W, faceTall)
  for (let x = 0; x < W; x += 4 * k) {
    const crumb = (0.03 + 0.04 * Math.abs(Math.sin((x / W) * Math.PI * 9 + 0.6)) + rand() * 0.03) * faceTall
    ctx.fillStyle = withAlpha(pale, 0.45 + rand() * 0.25)
    ctx.fillRect(x, faceTop, 4 * k + 1, crumb)
  }
  for (let i = 0; i < 4; i++) {
    const v = faceTop + faceTall * (0.2 + i * 0.17 + rand() * 0.05)
    ctx.beginPath()
    for (let x = 0; x <= W; x += 8) {
      const y = v + (Math.sin((x / W) * Math.PI * (4 + i) + i) * 3 + (rand() - 0.5) * 2) * k
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = withAlpha(i % 2 ? pale : mix(mid, char, 0.4), 0.16 + rand() * 0.12)
    ctx.lineWidth = (1 + rand() * 1.2) * k
    ctx.stroke()
  }
  // The flecks: by area, so as many lie near the rim as near the middle.
  for (let i = 0; i < 160; i++) {
    const r = Math.sqrt(rand())
    const y = H - r * faceTall
    const tall = (1 + rand() * 2.2) * k
    const wide = Math.min(W * 0.05, tall / Math.max(0.12, r))
    ctx.fillStyle = withAlpha(rand() < 0.7 ? deepen(char, 0.2, look) : mix(char, mid, 0.4), 0.35 + rand() * 0.4)
    ctx.fillRect(rand() * W, y - tall / 2, wide, tall)
  }
}

/** What glows at the burn line: nothing (no light) except an uneven thread
 *  of fire through the cracks. An emission map: dark gives no light. */
export function paintEmberGlow(ctx: Ctx2D, W: number, H: number): void {
  const { hot, glow, deep } = BURN_TINT.ember
  const rand = seeded(909)
  ctx.fillStyle = MAP_DATA.none
  ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'lighter'
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const y = H * (0.5 + 0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 8 + 2))
    const open = Math.max(0.12, 0.55 + 0.3 * Math.sin(a * 5 + 0.4) + 0.25 * Math.sin(a * 13 + 2.2))
    const reach = H * 0.3 * open
    const core = mix(glow, hot, Math.min(1, open))
    const g = ctx.createLinearGradient(0, y - reach, 0, y + reach)
    g.addColorStop(0, withAlpha(deep, 0))
    g.addColorStop(0.3, withAlpha(deep, 0.55 * open))
    g.addColorStop(0.5, withAlpha(core, Math.min(1, 0.5 + open)))
    g.addColorStop(0.7, withAlpha(deep, 0.55 * open))
    g.addColorStop(1, withAlpha(deep, 0))
    ctx.fillStyle = g
    ctx.fillRect(x, y - reach, 2, reach * 2)
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * W
    const y = H * (0.5 + (rand() - 0.5) * 0.5)
    const rx = 4 + rand() * 14, ry = 2 + rand() * 6
    const spark = mix(glow, hot, rand())
    const a = 0.4 + rand() * 0.5
    for (const at of [x, x - W, x + W]) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, withAlpha(spark, a))
      g.addColorStop(1, withAlpha(deep, 0))
      ctx.fillStyle = g
      ctx.save()
      ctx.translate(at, y)
      ctx.scale(1, ry / rx)
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2)
      ctx.restore()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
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
  ctx.globalCompositeOperation = 'source-over'
}
