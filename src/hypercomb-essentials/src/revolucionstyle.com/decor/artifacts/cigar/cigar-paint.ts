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

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { seeded } from '../../kit/lathe.js'
import {
  BURN_TINT,
  MAP_DATA,
  MATERIAL_TINT,
  deepen,
  luminance,
  mapData,
  mix,
  soften,
  rgba as withAlpha,
  type Hex,
  type Look,
} from '../../look/journal-look.js'
import { CIGAR_UNTOLD, type CigarTold } from './cigar-told.js'
import { CIGAR_LAP_START, CIGAR_NEAR, ashSide, type CigarAshGroove, type CigarMeasure } from './cigar-shapes.js'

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
 *     that is never straight, unless the burn is told razor even (`crisp`).
 *     How it was lit is read here: how far the char reaches (`soot`), soot
 *     smeared over the leaf behind it (`smudge`), one side burnt back where
 *     it was touched up (`patch`), or a neat toasted ring (`toast`).
 *   · or, on a whole cigar (not lit), the roll's own end in the filler's
 *     ground (`footGround`): the foot's face (`paintFootFace`) is laid
 *     over it, and only its rim could ever be seen.
 *
 * `relief` paints the same marks as data: the tile is a normal map, and
 * only the tiles are laid (the lap is a real step in the shape); the roll's
 * end is laid flat, no leaf's veins across it.
 */
export function paintWrapper(
  ctx: Ctx2D, W: number, H: number,
  tile: CigarTile, measure: CigarMeasure, vOf: (x: number) => number,
  shade: Hex, look: Look, relief = false, told: CigarTold = CIGAR_UNTOLD,
): void {
  const side = W / LEAF_TILES_AROUND
  for (let y = 0; y < H; y += side) {
    for (let x = 0; x < W; x += side) ctx.drawImage(tile, x, y, side, side)
  }
  const rim = Math.min(H - 1, vOf(measure.burn) * H)
  if (relief) {
    if (!measure.lit) {
      ctx.fillStyle = mapData(0.5, 0.5, 1)
      ctx.fillRect(0, rim, W, H - rim)
    }
    return
  }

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

  // A whole cigar: its foot is cut flat; its face is laid over the roll's
  // end, which is the filler's ground under it.
  if (!measure.lit) {
    ctx.fillStyle = footGround(shade, look)
    ctx.fillRect(0, rim, W, H - rim)
    return
  }

  // The burn: about a third of a centimetre of scorch, then char.
  const rand = seeded(1959)
  const phase = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28]
  const cm = H / Math.max(1, measure.burn - measure.head)
  const reach = Math.max(8, 0.38 * cm * told.soot)
  const uneven = 1 - told.crisp
  const char = mix(BURN_TINT.ash.char, look.shadow, 0.55)
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const edge = H - reach * 0.22 + uneven * reach * (0.08 * Math.sin(a * 2 + phase[0]) + 0.05 * Math.sin(a * 5 + phase[1])
      + 0.04 * Math.sin(a * 11 + phase[2]) + 0.03 * Math.sin(a * 23 + phase[3]))
    const g = ctx.createLinearGradient(0, edge - reach, 0, edge)
    g.addColorStop(0, withAlpha(dark, 0))
    g.addColorStop(0.55, withAlpha(dark, 0.5))
    g.addColorStop(0.82, withAlpha(char, 0.96))
    g.addColorStop(1, withAlpha(char, 1))
    ctx.fillStyle = g
    ctx.fillRect(x, edge - reach, 2, H - edge + reach)
  }
  paintLighting(ctx, W, H, cm, shade, char, dark, shine, told)
}

/** How it was lit, over the burn: a smear, a side burnt back, a neat ring. */
function paintLighting(ctx: Ctx2D, W: number, H: number, cm: number, shade: Hex, char: Hex, dark: Hex, shine: Hex, told: CigarTold): void {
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
    const back = rand() ** 1.4 * 2.1
    soot(rand() * W, H - back * cm, W * (0.03 + rand() * 0.06), (0.3 + rand() * 0.6) * cm, i % 3 ? sooty : dark, 0.8 - back * 0.24)
  }
  if (told.patch) {
    const burnt = mix(sooty, dark, 0.4)
    // The flame held to the one side that lagged: a tongue burnt back.
    const x = (CIGAR_NEAR / (Math.PI * 2)) * W * 0.86
    soot(x, H - 0.4 * cm, W * 0.17, 1.9 * cm, dark, 1, 0.9)
    for (const [y, rx, ry] of [[0.8, 0.07, 0.9], [0.4, 0.11, 1]] as const) soot(x, H - y * cm, W * rx, ry * cm, burnt, 1, 0.95)
  }
  if (told.toast) {
    // A ring browned evenly before the flame, a pale line where it stops.
    const from = H - 0.62 * cm
    ctx.fillStyle = withAlpha(dark, 0.55)
    ctx.fillRect(0, from, W, H - from)
    ctx.fillStyle = withAlpha(char, 0.8)
    ctx.fillRect(0, from, W, 0.07 * cm)
    ctx.fillStyle = withAlpha(shine, 0.8)
    ctx.fillRect(0, from - 0.1 * cm, W, 0.1 * cm)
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

/** What a cut opens at the head: the cut foot's own picture, in shadow where
 *  the cut goes in. */
export function paintCutFace(ctx: Ctx2D, S: number, shade: Hex, look: Look, inward: boolean): void {
  paintFootFace(ctx, S, shade, look)
  if (!inward) return
  ctx.fillStyle = withAlpha(deepen(footGround(shade, look), 0.8, look), 0.72)
  ctx.fillRect(0, 0, S, S)
}

/** What of a band is gilt, as light: a mask of its picture, bright where the
 *  print is gold or yellow and nothing elsewhere. */
export function paintGilt(from: Ctx2D, to: Ctx2D, W: number, H: number): void {
  const read = from.getImageData(0, 0, W, H)
  const out = to.createImageData(W, H)
  for (let i = 0; i < read.data.length; i += 4) {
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
 *  of fire through the cracks. An emission map: dark gives no light. Told
 *  razor even it is one thin steady line (`crisp`); relit, much of it has
 *  gone out (`dead`). */
export function paintEmberGlow(ctx: Ctx2D, W: number, H: number, told: Pick<CigarTold, 'crisp' | 'dead' | 'flare'> = CIGAR_UNTOLD): void {
  const { hot, glow, deep } = BURN_TINT.ember
  const rand = seeded(909)
  const { crisp, dead, flare } = told
  /** How much of the fire still burns at an angle: all of it, or patches. */
  const alive = (a: number): number =>
    dead ? Math.max(0, Math.min(1, (Math.sin(a * 2 + 0.6) + 0.6 * Math.sin(a * 5 + 1.1) - 2.6 * (dead - 0.5)) * 3)) : 1
  ctx.fillStyle = MAP_DATA.none
  ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'lighter'
  for (let x = 0; x < W; x += 2) {
    const a = (x / W) * Math.PI * 2
    const y = H * (0.5 + (1 - crisp) * (0.1 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 8 + 2)))
    const wild = Math.max(0.12, 0.55 + 0.3 * Math.sin(a * 5 + 0.4) + 0.25 * Math.sin(a * 13 + 2.2))
    const open = (wild + (0.8 - wild) * crisp) * alive(a)
    if (!open) continue
    const reach = Math.min(H * 0.5, H * 0.3 * open * flare)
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
    const y = H * (0.5 + (rand() - 0.5) * 0.5 * (1 - crisp))
    const rx = 4 + rand() * 14, ry = (2 + rand() * 6) * flare
    const spark = mix(glow, hot, rand())
    const a = (0.4 + rand() * 0.5) * alive((x / W) * Math.PI * 2)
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
