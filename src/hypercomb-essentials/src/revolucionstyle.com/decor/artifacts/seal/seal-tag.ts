// revolucionstyle.com/decor/artifacts/seal/seal-tag.ts
//
// THE PAPER TAG A SEAL WEARS (W2-DESK, from Milestone 1, W1-MS1.20: eight
// discs in a straight row read as an icon toolbar, each told only by a
// glyph). A slip of card tucked under the seal, its word in the look's label
// type and loudest ink, in the participant's language: the seal is told by
// its word where it lies, as a stationer's box tags what lies in it. The face
// stays the die's alone (seal-decor.ts): no seal's face carries a letter in
// any language, and this file is the only one of the seal's that paints a
// word.
//
// A WORD IS NEVER SMALLER THAN THE LOOK'S SMALLEST TEXT (W2-DESK fix round,
// from its judges: tags at 3 to 7 px are clutter, not words). The word is
// always set at the tag's one size (`SEAL_TAG.font`), never shrunk to fit:
// a word too long for one line is broken onto two, at a space, or where a
// word of the scripts that hyphenate breaks well, with a hyphen; one that
// still does not fit is set as wide as it is, and whoever lays the slip
// decides whether there is room for it. Whether that size is 13 px or more
// on the screen is asked twice: by the maker, as the room steps (seal-decor.ts),
// and by the painter when told how big it is drawn (`drawn`); where it is
// not (`SEAL_TAG_FLOOR_PX`), no word is shown.
//
// A SLIP OF CARD, NOT A CAPTION (W2-DESK fix round: pure white slips level
// with the screen read as captions under toolbar icons). It is the look's
// card, a shade under its brightest white, cut at its free corners and a
// little rough along its free edges, its tucked edge straight where it runs
// under the wax; whoever lays it turns it with its seal and a little of its
// own, and shifts it a little off the seal's middle.
//
// Painted once for a word and a way of lying, and laid on a flat quad
// (seal-decor.ts `makeSeal`); every colour is the look's.

import { blankCanvas, type Ctx2D } from '../../kit/canvas-texture.js'
import { seeded, type LatheArrays } from '../../kit/lathe.js'
import { SMALLEST_TEXT_REM, TYPE, TYPE_FAMILY, deepen, mix, rgba, type Look, type Tier } from '../../look/journal-look.js'

/** The tag, in the seal's own units (a seal is 2.2 across, its wax about 1
 *  from its middle). */
export const SEAL_TAG = Object.freeze({
  /** Tucked under a seal in the box: where the slip's top edge lies, from
   *  the seal's middle, and how far down the wax reaches over it at the
   *  most (the puddle's edge wanders), so the word is set below that. */
  top: -0.8,
  wax: 1.12,
  /** The word's one size: the look's label type where the desk draws a seal
   *  at full size (19 to 20 px to a unit at 1440 wide, so 13 px and more).
   *  Never smaller. */
  font: 0.68,
  /** A line, in the word's size, and the paper above and below the lines. */
  line: 1.05,
  rise: 0.04,
  /** The paper either side of the word. */
  pad: 0.16,
  /** The widest a tag lies in the box (the box lays its seals this far apart
   *  and more), and beside a seal set out. */
  most: 3.6,
  beside: 4.8,
  /** How far the near end of a tag laid beside its seal runs under the wax,
   *  and where the wax's edge is from the seal's middle. */
  tuck: 0.3,
  rim: 1.04,
  /** Below the seal, clear of it, where a tag unfolds when the seal is
   *  hovered and its tag cannot lie at rest. */
  below: 1.16,
  /** How far it is turned of its own, beside its seal's turn, at the most
   *  (about four degrees); how far a tag in the box lies lower than the
   *  rest, at the most, so a row of them is never one strip; and how far
   *  one beside its seal lies off the seal's middle. */
  turn: 0.07,
  drop: 0.12,
  shift: 0.12,
  /** How much of its seal's turn a tag in the box takes: lying under the
   *  seal it settled flatter than the wax did. */
  follow: 0.25,
  /** The air kept between one slip and the next, at the least: a hairline. */
  air: 0.1,
})

/** How tall a tag in the box is with one line: what the box keeps clear
 *  under it before the next row (daylight-desk.ts, `SHELF_ROW_STEP`). */
export const SEAL_TAG_ONE_LINE = SEAL_TAG.wax + SEAL_TAG.top + SEAL_TAG.font * SEAL_TAG.line + 2 * SEAL_TAG.rise

/** The least a tag's word is shown at on the screen, in CSS pixels: the
 *  look's smallest text. Below it, no word is shown. */
export const SEAL_TAG_FLOOR_PX = SMALLEST_TEXT_REM * 16

/** The word a tag carries: the seal's name as the scene says it in the
 *  participant's language, or, where nobody has the word yet (the scene
 *  answers the key itself, or nothing), the seal's own English. */
export const sealTagWord = (said: string, key: string, english: string): string =>
  said && said !== key ? said : english

/** How many canvas pixels a seal's unit is painted at on its tag, by tier:
 *  about twice what the widest desk draws a unit at (some 25 px at 1920
 *  wide), so the word stays sharp and the slip weighs little. */
export const SEAL_TAG_PX: Readonly<Record<Tier, number>> = { high: 48, mid: 40, low: 32 }
/** The room its picture keeps round the slip for the slip's own shadow,
 *  in seal units: a little on the right and below (away from the key), a
 *  hair above and to the left. */
export const SEAL_TAG_SHADOW = Object.freeze({ far: 0.14, near: 0.04 })

// ── its lines ─────────────────────────────────────────────────────────

const VOWEL = /^[aeiouyàáâãäåæèéêëìíîïòóôõöøùúûüýÿœаеёиоуыэюяіїєαεηιουω]$/iu
/** Letters that close a syllable and never open one. */
const CLOSING = /^[ьъй]$/iu
/** What a syllable may open with, where a word is broken: one consonant, a
 *  consonant and l or r, or the clusters that are written for one sound. */
const OPENING = /^(?:[^aeiouyàáâãäåæèéêëìíîïòóôõöøùúûüýÿœаеёиоуыэюяіїєαεηιουω]|[bcfgkpv][lr]|[dt]r|[бвгкпф][лр]|[дт]р|s?ch|sch[lmnrw]|[stp]h)$/iu
/** Scripts that break a word with a hyphen, and scripts that break anywhere. */
const HYPHENATES = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}'’-]+$/u
const ANYWHERE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー・]+$/u

/** Where a word of a script that hyphenates may be broken: before the
 *  consonants a syllable opens with (`Com-bus-tión`, `Har-mo-ni-za-ção`,
 *  `Kre-post'`), never inside the clusters written for one sound, never
 *  leaving fewer than two letters before the break or three after it. */
export function sealTagBreaks(word: string): readonly number[] {
  const letters = [...word.toLowerCase()]
  const vowel = (i: number): boolean => VOWEL.test(letters[i] ?? '')
  const breaks: number[] = []
  for (let i = 2; i <= letters.length - 3; i++) {
    if (vowel(i) || CLOSING.test(letters[i]!) || !/\p{L}/u.test(letters[i]!)) continue
    if (!letters.slice(0, i).some((_, k) => vowel(k))) continue
    let j = i
    while (j < letters.length && !vowel(j)) j++
    if (j >= letters.length) continue
    if (!OPENING.test(letters.slice(i, j).join(''))) continue
    // Not inside a cluster written for one sound, nor between a consonant
    // and the l or r it opens a syllable with (`Be-gleitung`, not `Beg-`).
    if (i > 0 && !vowel(i - 1) && j - i === 1 && OPENING.test(letters[i - 1]! + letters[i]!) && letters[i - 1] !== letters[i]) continue
    if (/^(?:[cs]h|ck|[tp]h|s?ch)$/.test(letters.slice(Math.max(0, i - 1), i + 1).join(''))) continue
    breaks.push(i)
  }
  return breaks
}

/**
 * A word in lines no wider than `room` (each line's width by `wide`): one
 * line if it fits; else two, at the space that leaves the two lines most
 * alike (even where one is still too wide: words are never broken where a
 * space can break them); else a single word broken in two where a syllable opens, with a
 * hyphen, in the scripts that write one (`sealTagBreaks`), or anywhere in
 * the scripts that need none, the two lines as alike as can be. What cannot
 * be made to fit is left as it is, on one line: never cut, never smaller.
 */
export function sealTagLines(word: string, wide: (text: string) => number, room: number, most: 1 | 2 = 2): readonly string[] {
  const one = word.trim().replace(/\s+/g, ' ')
  if (!one || wide(one) <= room || most < 2) return [one]
  let best: readonly string[] | null = null
  let bestWide = Infinity
  for (const at of [...one.matchAll(/ /g)].map(m => m.index!)) {
    const two = [one.slice(0, at), one.slice(at + 1)]
    const w = Math.max(...two.map(wide))
    if (w < bestWide) { best = two; bestWide = w }
  }
  // Words apart keep whole: two lines at a space, even a little wide.
  if (best) return best
  const letters = [...one]
  const at = HYPHENATES.test(one)
    ? sealTagBreaks(one).map(i => [letters.slice(0, i).join('') + '-', letters.slice(i).join('')])
    : ANYWHERE.test(one)
      ? letters.slice(1).map((_, i) => [letters.slice(0, i + 1).join(''), letters.slice(i + 1).join('')])
      : []
  let broken: readonly string[] | null = null
  let brokenWide = Infinity
  for (const two of at) {
    const w = Math.max(...two.map(wide))
    if (w <= room && w < brokenWide) { broken = two; brokenWide = w }
  }
  return broken ?? [one]
}

// ── its picture ───────────────────────────────────────────────────────

/** How a slip lies against its seal: under it, its top edge tucked under
 *  the wax (in the box); beside it, one end tucked under the wax (set
 *  out); or loose, clear of it (unfolded on a hover). */
export type SealTagLie = 'tucked' | 'left' | 'right' | 'loose'

/** A tag's picture, and its slip's measure. */
export interface SealTagPicture {
  readonly canvas: HTMLCanvasElement
  /** The picture's size in seal units, shadow room and all. */
  readonly width: number
  readonly height: number
  /** The slip alone, in seal units: across, and from its top to its foot. */
  readonly slip: number
  readonly tall: number
  /** The lines its word was set in, and the size they were set at. */
  readonly lines: readonly string[]
  readonly font: number
  /** From the slip's middle to the picture's middle (the shadow room). */
  readonly offset: { readonly x: number; readonly y: number }
}

/** How a tag is painted: `px` canvas pixels to a seal's unit (`SEAL_TAG_PX`),
 *  how it lies, the widest its word is set to if it can be, the seed its
 *  rough edge wanders by, and how many CSS pixels a seal's unit is drawn
 *  across where it will lie, if that is known. */
export interface SealTagPaint {
  readonly px: number
  readonly lie?: SealTagLie
  readonly most?: number
  readonly seed?: number
  readonly drawn?: number
}

/** The paper a tag is: the look's card, a shade under its brightest white. */
export const tagCard = (look: Look): string => mix(look.plate, look.sunk, 0.55)

/**
 * Paint a seal's tag for a word, lying as `lie` says, no wider than `most`
 * if its word can be set so: a slip of the look's card cut at its free
 * corners and a little rough along its free edges, a hairline edge, a soft
 * shadow off its lower right, the word in the look's label type in its
 * loudest ink, in the part of the slip the wax does not cover, on one line
 * or two (`sealTagLines`). Null where there is nothing to paint with, and
 * where it would be drawn too small to read: told how many CSS pixels a
 * seal's unit is drawn across (`drawn`), a word under the look's smallest
 * text (`SEAL_TAG_FLOOR_PX`) is not painted, and no slip without its word.
 */
export function paintSealTag(word: string, look: Look, options: SealTagPaint): SealTagPicture | null {
  const { px, lie = 'tucked', most = SEAL_TAG.most, seed = 1, drawn } = options
  if (!word.trim()) return null
  if (drawn !== undefined && !(SEAL_TAG.font * drawn >= SEAL_TAG_FLOOR_PX)) return null
  const style = TYPE.label
  const font = SEAL_TAG.font
  const fontAt = `${style.weight} ${(font * px).toFixed(1)}px ${TYPE_FAMILY[style.family]}`
  const spacing = `${((style.tracking ?? 0) * font * px).toFixed(2)}px`
  const probe = blankCanvas(1, 1).ctx
  if (!probe) return null
  probe.font = fontAt
  ;(probe as Ctx2D & { letterSpacing?: string }).letterSpacing = spacing
  const wide = (text: string): number => probe.measureText(text).width / px
  const coverTop = lie === 'tucked' ? SEAL_TAG.wax + SEAL_TAG.top : 0
  const coverEnd = lie === 'left' || lie === 'right' ? SEAL_TAG.tuck : 0
  const room = most - 2 * SEAL_TAG.pad - coverEnd
  const lines = sealTagLines(word, wide, room)
  const text = Math.max(0, ...lines.map(wide))
  const lineTall = font * SEAL_TAG.line
  const tall = coverTop + lines.length * lineTall + 2 * SEAL_TAG.rise
  const slip = Math.max(tall * 1.3, text + 2 * SEAL_TAG.pad + coverEnd)
  const { far, near } = SEAL_TAG_SHADOW
  const width = slip + far + near, height = tall + far + near
  const surface = blankCanvas(Math.ceil(width * px), Math.ceil(height * px))
  const ctx = surface.ctx
  if (!ctx) return null

  // The slip's outline, from its top left, clockwise, in canvas pixels: its
  // free corners cut, its free edges a little rough; the edge that runs
  // under the wax is straight.
  const x0 = near * px, y0 = near * px, w = slip * px, h = tall * px
  const cut = 0.12 * px
  const random = seeded(seed * 7 + 3)
  const rough = (ax: number, ay: number, bx: number, by: number, free: boolean): void => {
    const steps = free ? Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / (0.11 * px))) : 1
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const jitter = free && i < steps ? (random() - 0.5) * 0.045 * px : 0
      // Across the edge: an edge along x wanders in y, one along y in x.
      const alongX = Math.abs(bx - ax) >= Math.abs(by - ay)
      ctx.lineTo(ax + (bx - ax) * t + (alongX ? 0 : jitter), ay + (by - ay) * t + (alongX ? jitter : 0))
    }
  }
  const topFree = coverTop === 0
  const leftFree = lie !== 'right', rightFree = lie !== 'left'
  const slipPath = (): void => {
    ctx.beginPath()
    const tl = topFree && leftFree ? cut : 0, tr = topFree && rightFree ? cut : 0
    const br = rightFree ? cut : 0, bl = leftFree ? cut : 0
    ctx.moveTo(x0 + tl, y0)
    rough(x0 + tl, y0, x0 + w - tr, y0, topFree)
    ctx.lineTo(x0 + w, y0 + tr)
    rough(x0 + w, y0 + tr, x0 + w, y0 + h - br, rightFree)
    ctx.lineTo(x0 + w - br, y0 + h)
    rough(x0 + w - br, y0 + h, x0 + bl, y0 + h, true)
    ctx.lineTo(x0, y0 + h - bl)
    rough(x0, y0 + h - bl, x0, y0 + tl, leftFree)
    ctx.closePath()
  }
  ctx.clearRect(0, 0, surface.canvas.width, surface.canvas.height)
  const card = tagCard(look)
  // The slip, with its shadow falling away from the key.
  ctx.save()
  ctx.shadowColor = rgba(look.shadow, 0.28)
  ctx.shadowBlur = 0.07 * px
  ctx.shadowOffsetX = 0.04 * px
  ctx.shadowOffsetY = 0.06 * px
  slipPath()
  ctx.fillStyle = card
  ctx.fill()
  ctx.restore()
  slipPath()
  ctx.strokeStyle = rgba(deepen(card, 0.3, look), 0.7)
  ctx.lineWidth = Math.max(1, 0.022 * px)
  ctx.stroke()
  // The word, in the part of the slip the wax leaves.
  ctx.font = fontAt
  ;(ctx as Ctx2D & { letterSpacing?: string }).letterSpacing = spacing
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = look.inkLoud
  const left = lie === 'right' ? coverEnd : 0
  const across = x0 + (left + (slip - coverEnd) / 2) * px
  lines.forEach((line, i) => {
    ctx.fillText(line, across, y0 + (coverTop + SEAL_TAG.rise + (i + 0.5) * lineTall) * px)
  })
  return {
    canvas: surface.canvas, width, height, slip, tall, lines, font,
    // The picture runs `near` before the slip and `far` after it, both ways
    // (and down the picture is down the slip).
    offset: { x: (far - near) / 2, y: -(far - near) / 2 },
  }
}

/** A flat quad facing +Z, `w` by `h`, its picture upright: what a tag is
 *  laid on. */
export function sealTagArrays(w: number, h: number): LatheArrays {
  const x = w / 2, y = h / 2
  return {
    positions: new Float32Array([-x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/**
 * Where a tag's slip lies from its seal's middle, in the seal's units, as it
 * lies: tucked under the seal, its top edge under the wax (`off` lower);
 * beside it, on the left or the right, its near end under the wax (`off`
 * up or down); loose, clear below it.
 */
export function tagMiddle(lie: SealTagLie, slip: number, tall: number, off = 0): { x: number; y: number } {
  if (lie === 'tucked') return { x: 0, y: SEAL_TAG.top - Math.abs(off) - tall / 2 }
  if (lie === 'loose') return { x: 0, y: -SEAL_TAG.below - tall / 2 }
  const near = SEAL_TAG.rim - SEAL_TAG.tuck
  return { x: lie === 'left' ? -near - slip / 2 : near + slip / 2, y: off }
}
