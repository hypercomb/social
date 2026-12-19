// revolucionstyle.com/decor/scroll-decor.ts
//
// THE SCROLL — a parchment between two rollers, where the cigar's notes are
// written.
//
// One artifact (decor.ts): two rollers with gilt ends, and a sheet of
// parchment hung between them with a torn edge down each side. Every surface
// is painted here on a canvas; the 3D library is lent. The words it carries
// are painted into the sheet itself, so they turn and roll with it.
//
// A press on a roller rolls it up or lets it down. A press on the sheet asks
// the frame to let the participant write (`DecorAsk` 'write'); the frame
// hands the words back with `write`.
//
// The rollers lie along X. The top roller stays where it is; the bottom one
// rides up the sheet as it is rolled.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifact, DecorAsk, DecorContext, DecorInstance } from './decor.js'
import { lathe, seeded, type LatheArrays, type LatheRing } from './lathe.js'

// ── the scroll's measure ──────────────────────────────────────────────

const SHEET_WIDE = 9.6
const SHEET_TALL = 11
const TOP = SHEET_TALL / 2
const ROLLER = 0.6
/** Half the length of the parchment-wound barrel, then the gilt collar, then
 *  the knob at the very end. */
const BARREL = 5.3
const COLLAR = 5.78
const KNOB = 6.5
/** The sheet leaves the rollers at their front. */
const SHEET_FRONT = ROLLER * 0.5
/** How much of the sheet shows when it is rolled up. */
const ROLLED = 0.1
const EXTENT = { x: KNOB * 2, y: SHEET_TALL + 2.6, z: 2.4 }

/** The sheet's picture, and where on it the words go. */
const PAGE_W = 1024
const PAGE_H = 1176
const MARGIN_SIDE = 104
const MARGIN_TOP = 132
const MARGIN_BOTTOM = 124
const INK = '#3b2410'
/** The first line is the cigar's name. */
const TITLE_INK = '#7a1616'
/** A line that opens `Part:` wears that part's colour on the word. The same
 *  word always gets the same ink, whatever the word is: nothing here knows
 *  what the parts are called. */
const PART_INKS = ['#1f5673', '#4d6418', '#a8580a', '#5b2f78', '#0f6257', '#34408f', '#6b4a12']
const FAINT = 'rgba(92,58,24,.5)'
const SIZE = 38
const HAND = `italic ${SIZE}px "Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT",cursive`
/** Open, unhurried writing: room between the letters and between the lines. */
const SPACING = 2.5
const LINE = 74

type Ctx2D = CanvasRenderingContext2D

function canvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: Ctx2D } {
  const made = document.createElement('canvas')
  made.width = width
  made.height = height
  return { canvas: made, ctx: made.getContext('2d')! }
}

// ── paint ─────────────────────────────────────────────────────────────

/** The torn outline of the sheet: straight across the top and bottom (the
 *  rollers hide them), ragged down both sides. */
function tornOutline(ctx: Ctx2D, W: number, H: number): void {
  const random = seeded(4417)
  const side = (x: number, inward: number, from: number, to: number): void => {
    const steps = 46
    let drift = 0
    for (let i = 1; i <= steps; i++) {
      const y = from + ((to - from) * i) / steps
      drift = drift * 0.6 + (random() - 0.5) * 16
      const bite = random() < 0.12 ? random() * 16 : 0
      ctx.lineTo(x + inward * (12 + drift + bite + Math.sin(i * 0.5) * 5), y)
    }
  }
  ctx.beginPath()
  ctx.moveTo(14, 0)
  ctx.lineTo(W - 14, 0)
  side(W - 6, -1, 0, H)
  ctx.lineTo(14, H)
  side(6, 1, H, 0)
  ctx.closePath()
}

/** Aged parchment: pale in the middle, toasted toward the edges, stained and
 *  faintly fibrous. Outside the torn outline it is clear. */
function paintParchment(ctx: Ctx2D, W: number, H: number): void {
  const random = seeded(90210)
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  tornOutline(ctx, W, H)
  ctx.clip()

  const glow = ctx.createRadialGradient(W / 2, H / 2, H * 0.12, W / 2, H / 2, H * 0.72)
  glow.addColorStop(0, '#f8efd6')
  glow.addColorStop(0.55, '#efdfb6')
  glow.addColorStop(0.85, '#d9b97c')
  glow.addColorStop(1, '#b98a48')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // Stains: big soft blotches, a few darker spots.
  for (let i = 0; i < 70; i++) {
    const x = random() * W, y = random() * H, r = 30 + random() * 150
    const edge = Math.min(x, W - x, y, H - y) / (W / 2)
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r)
    stain.addColorStop(0, `rgba(150,105,48,${0.05 + (1 - edge) * 0.07})`)
    stain.addColorStop(1, 'rgba(150,105,48,0)')
    ctx.fillStyle = stain
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(110,72,30,${0.05 + random() * 0.1})`
    ctx.beginPath()
    ctx.arc(random() * W, random() * H, 0.6 + random() * 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  // Fibre: fine lines down and across, as laid paper has.
  ctx.lineWidth = 1
  for (let i = 0; i < 520; i++) {
    const x = random() * W, y = random() * H, long = 30 + random() * 160
    ctx.strokeStyle = `rgba(${random() < 0.5 ? '255,250,230' : '120,84,40'},${0.03 + random() * 0.05})`
    ctx.beginPath()
    ctx.moveTo(x, y)
    if (random() < 0.7) ctx.lineTo(x + (random() - 0.5) * 6, y + long)
    else ctx.lineTo(x + long, y + (random() - 0.5) * 6)
    ctx.stroke()
  }
  // The torn edge is the darkest thing on it: scorched in from the outline.
  for (const [wide, alpha] of [[110, 0.1], [56, 0.14], [22, 0.2], [7, 0.34]] as const) {
    tornOutline(ctx, W, H)
    ctx.lineWidth = wide
    ctx.strokeStyle = `rgba(112,70,24,${alpha})`
    ctx.stroke()
  }
  // Under each roller the sheet is in its shadow.
  for (const [from, to] of [[0, 90], [H, H - 90]] as const) {
    const shade = ctx.createLinearGradient(0, from, 0, to)
    shade.addColorStop(0, 'rgba(70,42,14,.55)')
    shade.addColorStop(1, 'rgba(70,42,14,0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, Math.min(from, to), W, 90)
  }
  ctx.restore()
}

/** One run of a line: a word, and the ink it is written in. */
interface Run { readonly word: string; readonly ink: string }

/** The ink a part's name is written in: the same name, the same ink. */
function partInk(part: string): string {
  let sum = 0
  for (const letter of part.trim().toLowerCase()) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0
  return PART_INKS[sum % PART_INKS.length]
}

/** Lay runs out as wrapped lines from `y` down, and say where the next line
 *  starts. What does not fit above `bottom` is left off. */
function layLines(ctx: Ctx2D, runs: readonly Run[], y: number, bottom: number): number {
  const wide = PAGE_W - MARGIN_SIDE * 2
  const space = ctx.measureText(' ').width
  let x = 0
  for (const run of runs) {
    const long = ctx.measureText(run.word).width
    if (x > 0 && x + long > wide) { x = 0; y += LINE }
    if (y > bottom) return y
    ctx.fillStyle = run.ink
    ctx.fillText(run.word, MARGIN_SIDE + x, y)
    x += long + space
  }
  return y + LINE
}

/** A small flourish under the cigar's name: a rule that thins to both ends,
 *  with a diamond at its middle. */
function flourish(ctx: Ctx2D, y: number, wide: number): void {
  const from = MARGIN_SIDE, to = MARGIN_SIDE + wide
  const rule = ctx.createLinearGradient(from, 0, to, 0)
  rule.addColorStop(0, 'rgba(122,22,22,.75)')
  rule.addColorStop(1, 'rgba(122,22,22,0)')
  ctx.strokeStyle = rule
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(from, y)
  ctx.lineTo(to, y)
  ctx.stroke()
  ctx.fillStyle = 'rgba(138,90,12,.9)'
  ctx.beginPath()
  ctx.moveTo(from + 18, y - 6)
  ctx.lineTo(from + 26, y)
  ctx.lineTo(from + 18, y + 6)
  ctx.lineTo(from + 10, y)
  ctx.closePath()
  ctx.fill()
}

function hand(ctx: Ctx2D): void {
  ctx.font = HAND
  ctx.letterSpacing = `${SPACING}px`
  ctx.textBaseline = 'alphabetic'
}

/**
 * The words, in an open hand, wrapped to the page, every line on the same
 * ruling the writing box uses. The first line is the cigar's name, in its own
 * ink over a flourish; a line that opens `Part:` has that word in the part's
 * colour. What does not fit is left off.
 */
function paintWords(ctx: Ctx2D, words: string): void {
  hand(ctx)
  let y = MARGIN_TOP + LINE * 0.66
  const bottom = PAGE_H - MARGIN_BOTTOM
  let named = false
  for (const paragraph of words.split(/\r?\n/)) {
    if (y > bottom) return
    const pieces = paragraph.split(/\s+/).filter(Boolean)
    if (!pieces.length) { y += LINE; continue }
    if (!named) {
      named = true
      const top = y
      y = layLines(ctx, pieces.map(word => ({ word, ink: TITLE_INK })), y, bottom)
      // Only a name that kept to one line gets the flourish under it.
      if (y === top + LINE) flourish(ctx, top + LINE * 0.3, Math.min(PAGE_W - MARGIN_SIDE * 2, ctx.measureText(paragraph.trim()).width + 40))
      continue
    }
    const part = /^([^:：]{1,28})[:：]/.exec(paragraph.trim())
    const ink = part ? partInk(part[1]) : ''
    // The part's name runs up to and including its colon.
    let inPart = !!part
    y = layLines(ctx, pieces.map(word => {
      const run = { word, ink: inPart ? ink : INK }
      if (inPart && /[:：]/.test(word)) inPart = false
      return run
    }), y, bottom)
  }
}

/** What an empty page says, faintly: come and write. */
function paintInvitation(ctx: Ctx2D, invitation: string): void {
  hand(ctx)
  const runs = invitation.split(/\s+/).filter(Boolean).map(word => ({ word, ink: FAINT }))
  layLines(ctx, runs, MARGIN_TOP + LINE * 0.66, PAGE_H - MARGIN_BOTTOM)
}

/** The barrel: parchment wound tight, darker toward its ends and its
 *  underside, grained along its length. `u` runs around, `v` along. */
function paintBarrel(ctx: Ctx2D, W: number, H: number): void {
  const random = seeded(733)
  const along = ctx.createLinearGradient(0, 0, 0, H)
  along.addColorStop(0, '#8d6630')
  along.addColorStop(0.1, '#d3ad6a')
  along.addColorStop(0.5, '#e6c98c')
  along.addColorStop(0.9, '#d3ad6a')
  along.addColorStop(1, '#8d6630')
  ctx.fillStyle = along
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 900; i++) {
    const x = random() * W, y = random() * H
    ctx.strokeStyle = `rgba(${random() < 0.5 ? '255,244,214' : '104,70,28'},${0.04 + random() * 0.08})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (random() - 0.5) * 3, y + 20 + random() * 90)
    ctx.stroke()
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * W, y = random() * H, r = 14 + random() * 50
    const stain = ctx.createRadialGradient(x, y, 0, x, y, r)
    stain.addColorStop(0, 'rgba(120,80,30,.16)')
    stain.addColorStop(1, 'rgba(120,80,30,0)')
    ctx.fillStyle = stain
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

/** Gilt, chased with scrollwork: curls cut a little darker into the gold. */
function paintGilt(ctx: Ctx2D, W: number, H: number): void {
  const random = seeded(1618)
  const gold = ctx.createLinearGradient(0, 0, W, H)
  gold.addColorStop(0, '#f1c860')
  gold.addColorStop(0.5, '#d9a233')
  gold.addColorStop(1, '#efc257')
  ctx.fillStyle = gold
  ctx.fillRect(0, 0, W, H)
  ctx.lineCap = 'round'
  for (let i = 0; i < 34; i++) {
    const cx = random() * W, cy = random() * H, turns = 1.2 + random() * 1.4
    const grow = 2.2 + random() * 2.4, spin = random() < 0.5 ? 1 : -1, start = random() * 6.28
    for (const [ink, width] of [['rgba(108,66,8,.75)', 3.2], ['rgba(255,236,170,.6)', 1]] as const) {
      ctx.strokeStyle = ink
      ctx.lineWidth = width
      ctx.beginPath()
      for (let a = 0; a < turns * Math.PI * 2; a += 0.2) {
        const r = 2 + a * grow
        const x = cx + Math.cos(start + a * spin) * r + (width < 2 ? -1 : 0)
        const y = cy + Math.sin(start + a * spin) * r + (width < 2 ? -1 : 0)
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
}

// ── shape ─────────────────────────────────────────────────────────────

/** The barrel of a roller, end to end. */
function barrelProfile(): LatheRing[] {
  const rings: LatheRing[] = []
  for (let x = -BARREL; x <= BARREL + 1e-6; x += BARREL / 12) rings.push({ x, r: ROLLER })
  return rings
}

/** One gilt end, on the +X side: a ridged collar over the barrel's end, a
 *  waist, and a rounded knob closing to a point. */
function finialProfile(): LatheRing[] {
  const rings: LatheRing[] = [{ x: BARREL - 0.16, r: ROLLER * 0.98 }]
  // Three ridges on the collar.
  const ridges = 3
  for (let i = 0; i <= ridges * 8; i++) {
    const t = i / (ridges * 8)
    const x = BARREL - 0.14 + t * (COLLAR - BARREL + 0.14)
    rings.push({ x, r: ROLLER * 1.2 + Math.abs(Math.sin(t * Math.PI * ridges)) * 0.11 })
  }
  // Waist, then the knob.
  rings.push({ x: COLLAR + 0.02, r: ROLLER * 0.92 })
  rings.push({ x: COLLAR + 0.1, r: ROLLER * 0.88 })
  const long = KNOB - COLLAR - 0.1
  for (let i = 1; i <= 14; i++) {
    const t = i / 14
    rings.push({ x: COLLAR + 0.1 + t * long, r: ROLLER * (0.88 + 0.34 * Math.sin(t * Math.PI * 0.62)) * Math.sqrt(Math.max(0, 1 - t ** 6)) })
  }
  rings.push({ x: KNOB, r: 0 })
  return rings
}

/** The sheet: a flat hanging page, its top edge at y = 0, bowed a breath
 *  toward the viewer in the middle so the light finds it. */
function sheetArrays(): LatheArrays {
  const across = 8, down = 28
  const cols = across + 1, rows = down + 1
  const positions = new Float32Array(cols * rows * 3)
  const normals = new Float32Array(cols * rows * 3)
  const uvs = new Float32Array(cols * rows * 2)
  const indices = new Uint32Array(across * down * 6)
  const bow = (v: number): number => Math.sin(v * Math.PI) * 0.16
  for (let j = 0; j < rows; j++) {
    const v = j / down
    // The slope of the bow, for the light.
    const slope = (Math.cos(v * Math.PI) * 0.16 * Math.PI) / SHEET_TALL
    const length = Math.hypot(slope, 1)
    for (let i = 0; i < cols; i++) {
      const u = i / across
      const at = (j * cols + i) * 3
      positions[at] = (u - 0.5) * SHEET_WIDE
      positions[at + 1] = -v * SHEET_TALL
      positions[at + 2] = bow(v)
      normals[at] = 0
      normals[at + 1] = slope / length
      normals[at + 2] = 1 / length
      uvs[(j * cols + i) * 2] = u
      uvs[(j * cols + i) * 2 + 1] = v
    }
  }
  let k = 0
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * cols + i, b = a + cols
      // Counter-clockwise seen from the front.
      indices[k++] = a; indices[k++] = b; indices[k++] = a + 1
      indices[k++] = a + 1; indices[k++] = b; indices[k++] = b + 1
    }
  }
  return { positions, normals, uvs, indices }
}

// ── the artifact ──────────────────────────────────────────────────────

function makeScroll({ pixi, p3d }: DecorContext): DecorInstance {
  const owned: { destroy(...args: never[]): void }[] = []
  const textures: Texture[] = []

  const texture = (surface: HTMLCanvasElement, repeat: boolean): Texture => {
    const out = new pixi.Texture({
      source: new pixi.CanvasSource({
        resource: surface,
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
        mipmapFilter: 'linear',
        maxAnisotropy: 8,
        addressMode: repeat ? 'repeat' : 'clamp-to-edge',
      }),
    })
    textures.push(out)
    return out
  }
  const painted = (width: number, height: number, paint: (ctx: Ctx2D, W: number, H: number) => void): Texture => {
    const made = canvas(width, height)
    paint(made.ctx, width, height)
    return texture(made.canvas, true)
  }
  const geometry = (arrays: LatheArrays): P.Geometry3D => {
    const made = new p3d.Geometry3D(arrays)
    owned.push(made)
    return made
  }
  const mesh = (shape: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({
      geometry: shape, material, parent,
      castShadow: false, receiveShadow: false,
      eventMode: 'static', hitVolume: 'geometry',
    })

  const node = new p3d.Container3D()

  // ── the sheet ──
  // The blank parchment is painted once; the page is that plus the words.
  const blank = canvas(PAGE_W, PAGE_H)
  paintParchment(blank.ctx, PAGE_W, PAGE_H)
  const page = canvas(PAGE_W, PAGE_H)
  const pageTexture = texture(page.canvas, false)
  let invite = ''
  const repaint = (words: string, invitation?: string): void => {
    if (invitation !== undefined) invite = invitation
    page.ctx.clearRect(0, 0, PAGE_W, PAGE_H)
    page.ctx.drawImage(blank.canvas, 0, 0)
    if (words) paintWords(page.ctx, words)
    else if (invite) paintInvitation(page.ctx, invite)
    pageTexture.source.update()
  }
  repaint('')

  const unrolled = new pixi.Matrix()
  const sheetMat = new p3d.Material3D({
    baseColorTexture: pageTexture,
    roughness: 0.94,
    metallic: 0,
    alphaMode: 'mask',
    alphaCutoff: 0.5,
    doubleSided: true,
    uvTransform: unrolled,
  })
  owned.push(sheetMat)
  const sheet = mesh(geometry(sheetArrays()), sheetMat, node)
  sheet.position.set(0, TOP, SHEET_FRONT)

  // ── the rollers ──
  const barrelMat = new p3d.Material3D({
    baseColorTexture: painted(256, 1024, paintBarrel),
    roughness: 0.9,
    metallic: 0,
  })
  const giltMat = new p3d.Material3D({
    baseColorTexture: painted(512, 256, paintGilt),
    roughness: 0.34,
    metallic: 0.72,
  })
  owned.push(barrelMat, giltMat)
  const barrelShape = geometry(lathe(barrelProfile(), 40))
  const finialShape = geometry(lathe(finialProfile(), 40))

  const roller = (): P.Container3D => {
    const made = new p3d.Container3D({ parent: node })
    mesh(barrelShape, barrelMat, made)
    mesh(finialShape, giltMat, made)
    // The other end is the same shape turned about.
    const other = mesh(finialShape, giltMat, made)
    other.rotation.y = Math.PI
    return made
  }
  const upper = roller()
  upper.position.set(0, TOP, 0)
  const lower = roller()

  // ── rolling ──
  let open = ROLLED
  let toOpen = 1
  const hang = (): void => {
    sheet.scale.set(1, open, 1)
    // The page stays where it is on the parchment; less of it shows.
    unrolled.set(1, 0, 0, open, 0, 0)
    sheetMat.uvTransform = unrolled
    lower.position.set(0, TOP - SHEET_TALL * open, 0)
    // The lower roller turns as it takes the sheet up.
    lower.rotation.x = (1 - open) * SHEET_TALL / ROLLER
  }
  hang()

  const update = (seconds: number): void => {
    if (Math.abs(toOpen - open) < 0.0005) return
    open += (toOpen - open) * (1 - Math.exp(-seconds * 4.5))
    if (Math.abs(toOpen - open) < 0.0005) open = toOpen
    hang()
  }

  const tap = (part: P.Container3D): DecorAsk | void => {
    // A press on the page, once it hangs open, is a wish to write on it.
    if (part === sheet && toOpen === 1 && open > 0.9) return 'write'
    toOpen = toOpen === 1 ? ROLLED : 1
  }

  return {
    node,
    extent: EXTENT,
    // It faces the front, and barely stirs.
    rest: { yaw: 0, pitch: 0, sway: 0.05 },
    page: {
      left: 0.5 - (SHEET_WIDE / 2) * (1 - (MARGIN_SIDE * 2) / PAGE_W) / EXTENT.x,
      right: 0.5 + (SHEET_WIDE / 2) * (1 - (MARGIN_SIDE * 2) / PAGE_W) / EXTENT.x,
      top: 0.5 - (TOP - SHEET_TALL * (MARGIN_TOP / PAGE_H)) / EXTENT.y,
      bottom: 0.5 + (TOP - SHEET_TALL * (MARGIN_BOTTOM / PAGE_H)) / EXTENT.y,
      lines: (PAGE_H - MARGIN_TOP - MARGIN_BOTTOM) / LINE,
      spacing: SPACING / SIZE,
    },
    update,
    tap,
    write: repaint,
    dispose(): void {
      node.destroy({ children: true })
      for (const thing of owned) { try { thing.destroy() } catch { /* already gone */ } }
      for (const made of textures) { try { made.destroy(true) } catch { /* already gone */ } }
    },
  }
}

export const scrollDecor: DecorArtifact = {
  name: 'scroll',
  label: 'a parchment scroll',
  hint: 'Press the page to write on it; press a roller to roll it up.',
  make: makeScroll,
}
