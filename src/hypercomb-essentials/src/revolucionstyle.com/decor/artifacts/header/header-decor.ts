// revolucionstyle.com/decor/artifacts/header/header-decor.ts
//
// THE HEADER — one artifact (kit/decor.ts): the journal's header, the
// entry's title and the day it was smoked, centred, PAINTED INTO THE 3D PASS
// so the cigar's smoke crosses it (jwize, 2026-12-05; plan 7.7, art
// direction 6.3).
//
// WHAT IT IS. Print on the room, not a thing in it: the title in Source Serif
// 4 at the look's `header` style, under it a gilt rule with a small diamond
// at its middle, and under that the date in the `lead` style. The words are
// painted on a canvas, and the canvas is worn by one flat sheet that takes no
// light (the 3D library's unlit material): ink is the ink the look names,
// whatever lamps the room hangs, so the header reads as it was measured. It
// rests nowhere, so it casts no shadow. It cannot be pressed, turned or
// carried: a press on it goes through to whatever is behind it.
//
// THE SMOKE CROSSES IT. The header is drawn among the see-through things of
// the scene, which the library draws farthest first. Its sheet hangs from a
// point well behind the room (`SORT_BACK`) and is drawn forward of that
// point, where it is seen, so it is always counted farther than the smoke and
// is always drawn first: the plume lies over the letters, never under them.
// Nothing else changes: where it is drawn, its size, what a camera sees.
//
// THE INKS (art direction 6.3). The title is `inkLoud`, or `nameRed` where
// its tile asks for red ink and the room's red holds 3:1 under its own smoke
// (daylight: 3.53:1; the evening red does not, and the evening header is
// `inkLoud`). The date is `inkLoud` too, though smaller: it is not large
// text, and `inkLoud` is the one body ink that still holds 4.5:1 under solid
// smoke (4.94:1), so wherever the plume drifts the date stays readable. The
// rule is `hairline`, which decorates; its diamond is `gilt`. Every colour is
// the room's look (`DecorScene.look`), so the evening lounge paints its own.
//
// NOTHING IS CUT. The title is laid out by the journal's one text engine
// (kit/text-layout.ts) to the header's measure, on as many lines as it needs;
// the sheet grows to hold them, and the frame, which fits it to the header's
// room, draws a longer title smaller instead of clipping it. A title is
// never refused for its length or for a line break in it: the scene hands a
// tile's props through `readHeaderProps`, which takes the title as
// `headerTitle` (header-words.ts) does, and `set` takes one the same way,
// so the header never falls back to the journal's name, or keeps an old
// title up, because of the title it was given. Only a title past
// the contract's 240 is cut, at a word, with the cut shown, and the page's
// mirror says it whole.
//
// PAINTED PIXEL FOR PIXEL. Once it stands, the header measures how many
// screen pixels a rem of it covers, paints its words again at that size and
// lays each painted pixel on one pixel of the screen, so thin strokes keep
// their ink instead of being thinned by a reduction on the GPU or shared
// between two pixels (`headerSharpness`, `snap`).
//
// IN THE READER'S LANGUAGE. The date and the journal's name follow the
// page's language as it changes, not only when the room repaints.
//
// THE SAME WORDS IN THE PAGE. What is painted is reported as `spoken`
// (header-words.ts), and header-mirror.ts stands those same words, visually
// hidden, in the page for assistive tools.
//
// MOTION SHOWS STATE. When a title or a date arrives (`set`), the new words
// ink in over the settle time (the state time with reduced motion, when it is
// a plain cross-fade). Made, it shows at once: a still is never half inked.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorProps,
  type DecorArtifactV2,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsRead,
  type DecorPropsSchema,
} from '../../kit/decor.js'
import { blankCanvas, canvasTexture, type Ctx2D } from '../../kit/canvas-texture.js'
import { canvasMeasurer, fontReady, layoutText, textFont, type TextFont, type TextLayout, type TextMeasurer } from '../../kit/text-layout.js'
import { EASE, LOOK, SPACE, TYPE, contrast, easeAt, motionFor, rgba, type Hex, type Look, type Tier, type TypeName, type TypeStyle } from '../../look/journal-look.js'
import {
  HEADER_KEYS,
  HEADER_TITLE_MAX,
  HEADER_WHEN_MAX,
  headerSpoken,
  headerTitle,
  headerWord,
  type HeaderSay,
  type HeaderSpoken,
} from './header-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The header's props. The scene hands it the entry's title (the tile's
 * `title` decoration) and the entry's time; a tile may keep its own ink.
 *
 *   title  the entry's human title; empty, the journal's own name. At most
 *          the contract's own ceiling for words (240); the scene hands a
 *          tile's props over through `readHeaderProps`, which makes the
 *          title one line and shows a cut, so no title is ever refused
 *   when   the smoke's time in whole seconds, as the entry keeps it; 0, none
 *   ink      `loud` (the look's loud ink) or `red` (the Revolución name red,
 *            where the room's red holds under its smoke)
 *   measure  the longest a line of the title runs, in rem. The header cannot
 *            know how wide it will be drawn, so the frame that does says so:
 *            at a phone's width it asks for a shorter measure, and the title
 *            wraps there instead of being drawn too small to read
 */
export const HEADER_SCHEMA = {
  title: { kind: 'text', default: '', max: HEADER_TITLE_MAX },
  when: { kind: 'number', default: 0, min: 0, max: HEADER_WHEN_MAX },
  ink: { kind: 'choice', default: 'loud', options: ['loud', 'red'] },
  measure: { kind: 'number', default: 30, min: 12, max: 48 },
} as const satisfies DecorPropsSchema

export type HeaderProps = DecorPropsOf<typeof HEADER_SCHEMA>

/**
 * THE ONE WAY A TILE'S PROPS BECOME THE HEADER'S, for whoever makes the
 * header with props (`make(context, props)`): the contract's reading
 * (`decorProps`) with the title first taken as the header takes any title
 * (`headerTitle`: one line, a cut shown). The contract refuses words past
 * 240 or with a line break in them, and a refused title is the default, the
 * journal's name; read here, a tile's title is never refused, so the header
 * made says the tile's title as `set` would. Anything else is read, and
 * refused, as the contract reads it.
 */
export function readHeaderProps(given: unknown): DecorPropsRead<typeof HEADER_SCHEMA> {
  if (given && typeof given === 'object' && !Array.isArray(given) && typeof (given as { title?: unknown }).title === 'string') {
    given = { ...(given as Record<string, unknown>), title: headerTitle((given as { title: string }).title) }
  }
  return decorProps(HEADER_SCHEMA, given)
}

// ── its measure ───────────────────────────────────────────────────────

/** The longest a line of the title runs when nobody says otherwise, in rem:
 *  about forty letters of the header style. The sheet is only as wide as its
 *  widest line, so the cigar beside it stands right against the words. */
export const HEADER_MEASURE_REM = HEADER_SCHEMA.measure.default

/** The most canvas pixels a rem is painted at, by quality tier. The sheet is
 *  sized in rem, so the tier changes only how sharp the words can be. It is
 *  painted at this until it has been drawn once. */
const PX_PER_REM: Readonly<Record<Tier, number>> = { high: 32, mid: 24, low: 16 }

/** PAINTED PIXEL FOR PIXEL. Words painted large and drawn smaller come out
 *  thinner and greyer than their ink: the small date painted at 32 pixels to
 *  the rem and drawn at about 12 measured 5.7 to 6.5:1 in ink the look gives
 *  as 13.6:1 (review of round 3). Painted at the drawn size but laid across
 *  the screen's pixels at a fraction of one, every stroke is shared between
 *  two pixels and greys the same way (4.5:1 in round 4). So once it stands,
 *  the header measures how many screen pixels a rem of it covers, paints its
 *  words again at exactly that, and slides its sheet by less than a pixel so
 *  each painted pixel lands on one pixel of the screen: the letters are on
 *  screen exactly as the browser set them for that size. Never fewer than
 *  `PX_MIN` pixels to the rem, never more than its tier paints. */
const PX_MIN = 8
/** How far, in screen pixels, the far edge of the sheet may sit from where a
 *  pixel-for-pixel sheet would put it before the words are painted again.
 *  "Near enough" as a share of the size is not near enough: a sheet 401
 *  pixels wide drawn 0.12% small lands half a pixel short at its far edge,
 *  and every letter between is shared between two pixels on the way (round
 *  12: the date at 8.8:1 where the painted canvas holds 13.6:1). */
const PX_SLIP = 0.05
/** How far the size it is drawn at may move between two frames, as a share,
 *  and still count as settled. While a fit is still moving it is painted
 *  again only when the size has moved by `PX_DRIFT`; once it settles it is
 *  painted once more, at exactly the size it stands at. */
const PX_SETTLED = 1e-4
const PX_DRIFT = 0.01

/** The canvas pixels to the rem the header should be painted at, drawn at
 *  `drawn` screen pixels to the rem, at this tier: exactly the size it is
 *  drawn at, where its tier paints that sharp. */
export function headerSharpness(drawn: number, tier: Tier): number {
  return Math.max(PX_MIN, Math.min(PX_PER_REM[tier], drawn))
}

/** Whether a sheet `across` rem wide (or tall, the longer), painted at
 *  `painted` pixels to the rem, is to be painted again at `sharp`: when its
 *  far edge would slip by more than `PX_SLIP` of a pixel and the size it is
 *  drawn at has settled, or at once when it has moved by `PX_DRIFT`. */
export function headerRepaints(painted: number, sharp: number, across: number, settled: boolean): boolean {
  if (Math.abs(sharp - painted) / painted > PX_DRIFT) return true
  return settled && Math.abs(sharp - painted) * across > PX_SLIP
}

/** The date's style: the look's `lead`, one weight firmer, so its strokes
 *  carry their ink at the size a date is read at. */
const DATE_STYLE: TypeStyle = { ...TYPE.lead, weight: 500 }

/** How far behind the room the sheet is counted from, in rem: farther than
 *  anything see-through the room holds, so it is drawn first (head of file). */
const SORT_BACK = 400

/** The sheet's depth in its extent: it is flat, and a frame wants some. */
const DEPTH_REM = 0.5

// ── paint ─────────────────────────────────────────────────────────────

/** The ink the title is written in, in this room. */
export function headerTitleInk(look: Look, ink: string): Hex {
  const red = look.nameRed
  if (ink === 'red' && contrast(red, look.smoke) >= 3 && contrast(red, look.ground) >= 3) return red
  return look.inkLoud
}

/** One painting of the header: its canvas, the size of the sheet that wears
 *  it pixel for pixel, and the size of the header, in rem. */
interface Painted {
  readonly canvas: HTMLCanvasElement
  /** The sheet: the canvas's whole pixels at the size it was painted. */
  readonly width: number
  readonly height: number
  /** The header as it is laid out, whatever it is painted at: what the frame
   *  fits to its room. It never moves when the header is painted sharper or
   *  softer, so painting at the size it is drawn never changes that size
   *  (round 12: the sheet's whole pixels fed the fit, the fit moved the
   *  size, and the size never quite met the painting). */
  readonly extent: { readonly width: number; readonly height: number }
  /** The fonts it was painted in, so it can be painted again when they land. */
  readonly fonts: readonly string[]
}

/** The header's words laid out at `px` canvas pixels to the rem. */
interface Laid {
  readonly title: TextLayout
  readonly titleFont: TextFont
  readonly date: TextLayout | null
  readonly dateFont: TextFont
  readonly width: number
  readonly height: number
  readonly pad: number
  readonly gap: number
  readonly rule: number
  /** Half the rule's length, from its diamond to the end of either side. */
  readonly half: number
}

/**
 * The title on as few lines as the measure allows, and those lines as even as
 * they can be (as the page's header set itself, `text-wrap: balance`): the
 * narrowest measure that still takes no more lines. A one-line title is as it
 * comes.
 */
export function balancedTitle(title: string, font: TextFont, measure: number, measurer: TextMeasurer): TextLayout {
  const widest = layoutText(title, font, measure, measurer)
  const lines = widest.lines.length
  if (lines < 2) return widest
  let low = widest.width / lines, high = measure, best = widest
  for (let step = 0; step < 14 && high - low > 0.5; step++) {
    const mid = (low + high) / 2
    const tried = layoutText(title, font, mid, measurer)
    if (tried.lines.length > lines || tried.lines.some(line => line.broken) !== widest.lines.some(line => line.broken)) low = mid
    else { high = mid; best = tried }
  }
  return best
}

function lay(spoken: HeaderSpoken, px: number, measureRem: number): Laid {
  const measurer = canvasMeasurer(blankCanvas(1, 1).ctx)
  const measure = measureRem * px
  const titleFont = textFont('header', px)
  const dateFont = textFont(DATE_STYLE, px)
  const title = balancedTitle(spoken.title, titleFont, measure, measurer)
  const date = spoken.date ? layoutText(spoken.date, dateFont, measure, measurer) : null
  const pad = SPACE.md * px
  const gap = SPACE.sm * px
  const rule = SPACE.md * px
  const height = pad + title.height + gap + rule + (date ? gap + date.height : 0) + pad
  // The rule runs about a third of the widest line each way from its middle,
  // never shorter than a short word, never past the measure.
  const widest = Math.max(title.width, date?.width ?? 0)
  const half = Math.min(measure * 0.3, Math.max(SPACE.xxxl * px * 0.75, widest * 0.3))
  const width = Math.max(widest, half * 2) + pad * 2
  return { title, titleFont, date, dateFont, width, height, pad, gap, rule, half }
}

/** The canvas pixels to the rem the words are LAID OUT at, whatever they are
 *  painted at. Where a line breaks, and so how large the sheet is in rem,
 *  never depends on how sharp it is painted: painted sharper or softer, the
 *  same words fill the same sheet (round 6 of the stills: laid out at the
 *  size they were painted, a title that only just filled its measure broke
 *  on one line in one still and on two in the next). */
const LAY_PX = 32

/** Lines centred across the canvas, each in its own direction. */
function paintLines(ctx: Ctx2D, layout: TextLayout, style: TypeName | TypeStyle, px: number, ink: string, top: number, width: number): void {
  // Set at the size it is painted, never laid out large and shrunk by the
  // canvas: text the browser draws at its own size is set for that size,
  // with the contrast it gives small type (round 9 of the stills: set under a
  // half-size transform, the date's stems reached 79 where the ink is 49).
  const scale = px / LAY_PX
  const font = textFont(style, px)
  const tracking = layout.tracking * scale
  ctx.font = font.font
  ctx.letterSpacing = `${tracking}px`
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  layout.lines.forEach((line, i) => {
    ctx.direction = line.direction
    // Letter spacing is added after every letter, the last included: it is
    // left out of what is centred, so the line sits in the middle of what is
    // seen. Set right to left, the last letter is the leftmost. Measured at
    // the size it is painted, so it is centred as painted.
    const seen = ctx.measureText(line.text).width + tracking * ([...line.text].length - 1)
    const left = (width - seen) / 2 - (line.direction === 'rtl' ? tracking : 0)
    // On whole pixels: a line set at half a pixel has every stem shared
    // between two pixels, and thin strokes go grey (round 8: 114 and 103).
    ctx.fillText(line.text, Math.round(left), Math.round(top + (i + 0.5) * font.line))
  })
}

/** A hairline that fades out toward both ends, broken at its middle for a
 *  small gilt diamond. */
function paintRule(ctx: Ctx2D, look: Look, middle: number, y: number, half: number, px: number): void {
  const diamond = SPACE.xs * px
  const thick = Math.max(1, SPACE.hair * px)
  for (const side of [-1, 1] as const) {
    const from = middle + side * diamond * 2
    const to = middle + side * half
    const fade = ctx.createLinearGradient(from, 0, to, 0)
    fade.addColorStop(0, look.hairline)
    fade.addColorStop(1, rgba(look.hairline, 0))
    ctx.fillStyle = fade
    ctx.fillRect(Math.min(from, to), y - thick / 2, Math.abs(to - from), thick)
  }
  ctx.fillStyle = look.gilt
  ctx.beginPath()
  ctx.moveTo(middle, y - diamond)
  ctx.lineTo(middle + diamond, y)
  ctx.lineTo(middle, y + diamond)
  ctx.lineTo(middle - diamond, y)
  ctx.closePath()
  ctx.fill()
}

/** Paint the header's words for this room, at `px` canvas pixels to the rem. */
export function paintHeader(spoken: HeaderSpoken, look: Look, ink: string, px: number, measure: number = HEADER_MEASURE_REM): Painted {
  const laid = lay(spoken, LAY_PX, measure)
  const scale = px / LAY_PX
  const width = Math.max(1, Math.ceil(laid.width * scale))
  const height = Math.max(1, Math.ceil(laid.height * scale))
  const { canvas, ctx } = blankCanvas(width, height)

  let y = laid.pad
  paintLines(ctx, laid.title, 'header', px, headerTitleInk(look, ink), y * scale, width)
  y += laid.title.height + laid.gap
  paintRule(ctx, look, width / 2, (y + laid.rule / 2) * scale, laid.half * scale, px)
  y += laid.rule
  if (laid.date) paintLines(ctx, laid.date, DATE_STYLE, px, look.inkLoud, (y + laid.gap) * scale, width)

  return {
    canvas,
    width: width / px,
    height: height / px,
    extent: { width: laid.width / LAY_PX, height: laid.height / LAY_PX },
    fonts: [textFont('header', px).font, textFont(DATE_STYLE, px).font],
  }
}

// ── the sheet it is worn on ───────────────────────────────────────────

/** A flat sheet `width` by `height`, facing the viewer, its picture the right
 *  way up, drawn `forward` in front of the point it hangs from. */
function sheetArrays(width: number, height: number, forward: number) {
  const x = width / 2, y = height / 2
  return {
    // Top left, top right, bottom left, bottom right.
    positions: new Float32Array([-x, y, forward, x, y, forward, -x, -y, forward, x, -y, forward]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    // The canvas's top is v = 0.
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    // Counter-clockwise seen from the front.
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

/** One drawing of the header: what was made for it, to be let go together. */
interface Drawing {
  readonly mesh: P.Mesh3D
  readonly material: P.BaseMaterial3D
  readonly geometry: P.Geometry3D
  readonly texture: Texture
  /** The sheet, in rem (`Painted.width`, `height`). */
  readonly width: number
  readonly height: number
  /** The header as laid out, in rem (`Painted.extent`). */
  readonly extent: { readonly width: number; readonly height: number }
}

function letGo(drawing: Drawing | null): void {
  if (!drawing) return
  for (const release of [
    () => drawing.mesh.removeFromParent(),
    () => drawing.mesh.destroy(),
    () => drawing.material.destroy(),
    () => drawing.geometry.destroy(),
    () => drawing.texture.destroy(true),
  ]) {
    try { release() } catch { /* already gone */ }
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The header, made: a decoration that also says what it painted. */
export interface HeaderInstance extends DecorInstance<HeaderProps> {
  /** The words it painted, for the page's mirror (header-mirror.ts). */
  readonly spoken: HeaderSpoken
}

const sameSpoken = (a: HeaderSpoken, b: HeaderSpoken): boolean =>
  a.title === b.title && a.date === b.date && a.datetime === b.datetime

/** The language the date is written in: the scene's, once the handle says it
 *  (it does not yet: `CT1` in the package report), else the page's. */
const localeOf = (scene: DecorContext['scene']): string | undefined => {
  const said = (scene as { readonly locale?: unknown } | undefined)?.locale
  if (typeof said === 'string' && said.trim()) return said
  return (typeof document !== 'undefined' && document.documentElement?.lang) || undefined
}

/** What the 3D library offers to say where a point is seen, as far as the
 *  header asks: a node's view, and the point on the surface (in the
 *  surface's own pixels) that a point of the node lands on. */
interface SeenView {
  readonly resolution?: number | 'inherit'
  readonly autoResize?: boolean
  readonly width?: number
  readonly height?: number
  worldToScreen?(at: { x: number; y: number; z: number }): { x: number; y: number } | null
}
interface Seen {
  readonly view3d?: SeenView | null
  toGlobal?(at: { x: number; y: number; z: number }): { x: number; y: number; z: number }
}

/** The size a view is built with when nobody says (the library's own). */
type ViewDefaults = { readonly width?: number; readonly height?: number } | undefined

/** How the sheet lies on the screen now: how many screen pixels a rem of it
 *  covers, and where its top left corner falls, in screen pixels. */
interface Lie {
  readonly px: number
  readonly x: number
  readonly y: number
}

/** How the sheet lies on the screen as it stands now; `unsized` in a view
 *  that follows its screen and has not been drawn yet (it still has the size
 *  it was built with, so where it would put a point is not where the screen
 *  will: the room of a still); null where it cannot be told (in no view, or
 *  seen edge on). */
function lieOf(drawing: Drawing, defaults: ViewDefaults): Lie | 'unsized' | null {
  try {
    const mesh = drawing.mesh as unknown as Seen
    const view = mesh.view3d
    if (!view || typeof view.worldToScreen !== 'function' || typeof mesh.toGlobal !== 'function') return null
    if (view.autoResize && defaults && view.width === defaults.width && view.height === defaults.height) return 'unsized'
    const x = drawing.width / 2, y = drawing.height / 2
    const corner = view.worldToScreen(mesh.toGlobal({ x: -x, y, z: SORT_BACK }))
    const below = view.worldToScreen(mesh.toGlobal({ x: -x, y: -y, z: SORT_BACK }))
    if (!corner || !below || !(drawing.height > 0)) return null
    const resolution = typeof view.resolution === 'number' ? view.resolution : (globalThis.devicePixelRatio || 1)
    const px = (Math.hypot(corner.x - below.x, corner.y - below.y) / drawing.height) * resolution
    if (!(Number.isFinite(px) && px > 0 && Number.isFinite(corner.x) && Number.isFinite(corner.y))) return null
    return { px, x: corner.x * resolution, y: corner.y * resolution }
  } catch {
    return null
  }
}

/** Slide the sheet by less than a pixel so its top left corner, and with it
 *  every painted pixel, lands on a whole pixel of the screen. Only where it
 *  is drawn pixel for pixel: anywhere else there is no grid to land on.
 *  Answers whether it is drawn pixel for pixel. */
function snap(drawing: Drawing, lie: Lie, painted: number): boolean {
  if (Math.abs(lie.px - painted) / painted > PX_DRIFT) return false
  const dx = lie.x - Math.round(lie.x), dy = lie.y - Math.round(lie.y)
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return true
  // The screen's y runs down, the sheet's up.
  const at = drawing.mesh.position
  at.set(at.x - dx / lie.px, at.y + dy / lie.px, at.z)
  return true
}

/** How a header last stood pixel for pixel, by what it was lent (its scene
 *  handle, else its context): the size it was painted at and where its sheet
 *  was slid to, for the words it showed. A still of the scene is a second
 *  header, made fresh in a room that has not been drawn, where nothing can be
 *  measured: it stands as the one on show stands, so the still shows what the
 *  reader sees. */
interface Stood {
  readonly key: string
  readonly px: number
  readonly x: number
  readonly y: number
}
const STOOD = new WeakMap<object, Stood>()

/** How a drawing comes in: inked in over the settle time (new words), shown
 *  at once, or as far inked as the one it replaces (painted sharper, or
 *  again once its fonts landed). */
type Arrival = 'ink' | 'at-once' | 'as-it-was'

function makeHeader(context: DecorContext, given?: HeaderProps): HeaderInstance {
  const { pixi, p3d, scene } = context
  const owner: object = scene ?? context
  const defaults = (p3d as { readonly View3D?: { readonly defaultOptions?: ViewDefaults } }).View3D?.defaultOptions
  const node = new p3d.Container3D()
  node.eventMode = 'none'

  let props: HeaderProps = given ?? decorProps(HEADER_SCHEMA).props
  const say: HeaderSay | undefined = scene ? key => scene.t(key) : undefined
  const lookNow = (): Look => scene?.look ?? LOOK
  const tierNow = (): Tier => scene?.tier ?? 'high'
  let look = lookNow()
  let tier = tierNow()
  let spoken = headerSpoken(props, say, localeOf(scene))
  let ink = props.ink
  let measure = props.measure
  /** Canvas pixels to the rem it is painted at (`headerSharpness`). */
  let px = PX_PER_REM[tier]

  let drawing: Drawing | null = null
  let disposed = false
  /** The words inking in: how far along, of how long, in seconds. */
  let inking: { at: number; of: number } | null = null
  /** The size it was drawn at on the frame before, to tell a fit that has
   *  settled from one still moving. */
  let lastDrawn = 0

  /** What decides how its sheet is painted and how large it is. */
  const standing = (): string => [spoken.title, spoken.date, ink, measure, tier].join(' | ')

  const draw = (arrival: Arrival): void => {
    const painted = paintHeader(spoken, look, ink, px, measure)
    const texture = canvasTexture({ pixi }, painted.canvas, { repeat: false })
    const geometry = new p3d.Geometry3D(sheetArrays(painted.width, painted.height, SORT_BACK))
    const material = new p3d.FlatMaterial({ baseColorTexture: texture, alphaMode: 'blend', fog: false })
    const mesh = new p3d.Mesh3D({ geometry, material, castShadow: false, receiveShadow: false })
    mesh.eventMode = 'none'
    mesh.position.set(0, 0, -SORT_BACK)
    const was = drawing
    letGo(drawing)
    node.addChild(mesh)
    drawing = { mesh, material, geometry, texture, width: painted.width, height: painted.height, extent: painted.extent }
    if (arrival === 'ink') {
      material.alpha = 0
      inking = { at: 0, of: motionFor(!!scene?.calm).settle / 1000 }
    } else if (arrival === 'as-it-was' && inking && was) material.alpha = was.material.alpha
    else inking = null
    // The fonts may still be on their way: paint again once they land, if
    // nothing has been painted since.
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    const waiting = painted.fonts.filter(font => fonts && !fonts.check(font, spoken.title))
    if (waiting.length) {
      const now = drawing
      void Promise.all(waiting.map(font => fontReady(font, spoken.title))).then(ready => {
        if (!disposed && drawing === now && ready.some(Boolean)) draw('as-it-was')
      })
    }
  }
  draw('at-once')

  /** Read again what it shows from what it stands in: the room's look, the
   *  tier, the language (the date, and the journal's name where there is no
   *  title). Painted again only when something changed. */
  const refresh = (): void => {
    if (disposed) return
    const nextLook = lookNow(), nextTier = tierNow()
    const nextSpoken = headerSpoken(props, say, localeOf(scene))
    if (nextLook === look && nextTier === tier && sameSpoken(nextSpoken, spoken)) return
    look = nextLook
    if (nextTier !== tier) px = Math.min(px, PX_PER_REM[nextTier])
    tier = nextTier
    spoken = nextSpoken
    draw('as-it-was')
  }

  // The room's look and the tier can change under it (another setting chosen).
  const unwatch = scene?.watch(refresh)
  // So can the language (`/language ja`), which the scene does not tell of
  // yet: the page's `lang` is where the language service writes it.
  const root = typeof document !== 'undefined' ? document.documentElement : null
  const language = root && typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
      try { refresh() } catch (error) { console.warn('[header] could not paint the header again in the new language:', error) }
    })
    : null
  language?.observe(root!, { attributes: true, attributeFilter: ['lang'] })

  return {
    node,
    get extent() {
      return { x: drawing?.extent.width ?? HEADER_MEASURE_REM, y: drawing?.extent.height ?? 1, z: DEPTH_REM }
    },
    // Print faces the reader squarely, and does not stir.
    rest: { yaw: 0, pitch: 0, sway: 0 },
    get spoken() {
      return spoken
    },
    update(seconds: number): void {
      if (!drawing) return
      // Painted pixel for pixel: the frame has stood it by now.
      let lie = lieOf(drawing, defaults)
      if (lie === 'unsized') {
        const stood = STOOD.get(owner)
        if (stood && stood.key === standing()) {
          if (stood.px !== px) {
            px = stood.px
            draw('as-it-was')
          }
          drawing?.mesh.position.set(stood.x, stood.y, -SORT_BACK)
        }
      } else if (lie) {
        const sharp = headerSharpness(lie.px, tier)
        const settled = lastDrawn > 0 && Math.abs(lie.px - lastDrawn) / lie.px <= PX_SETTLED
        lastDrawn = lie.px
        if (headerRepaints(px, sharp, Math.max(drawing.width, drawing.height), settled)) {
          px = sharp
          draw('as-it-was')
          const again = lieOf(drawing!, defaults)
          lie = again === 'unsized' ? null : again
        }
        if (lie && drawing && snap(drawing, lie, px)) {
          const at = drawing.mesh.position
          STOOD.set(owner, { key: standing(), px, x: at.x, y: at.y })
        }
      }
      if (!inking || !drawing) return
      inking.at += Math.max(0, seconds)
      const t = inking.of > 0 ? inking.at / inking.of : 1
      drawing.material.alpha = easeAt(EASE.arrive, t)
      if (t >= 1) inking = null
    },
    set(next: Partial<HeaderProps>): void {
      if (disposed) return
      const fields = Object.keys(next).filter(field => next[field as keyof HeaderProps] !== undefined)
      const given: Record<string, unknown> = Object.fromEntries(fields.map(field => [field, next[field as keyof HeaderProps]]))
      // A tile's title is taken as the header takes any title: on one line,
      // and cut where it must be with the cut shown. It is never refused, so
      // a long title or one with a line break never leaves the old one up.
      const read = readHeaderProps(given)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const taken = Object.fromEntries(fields.filter(field => !refused.has(field)).map(field => [field, read.props[field as keyof HeaderProps]]))
      props = { ...props, ...taken } as HeaderProps
      const nextSpoken = headerSpoken(props, say, localeOf(scene))
      if (sameSpoken(nextSpoken, spoken) && props.ink === ink && props.measure === measure) return
      const words = !sameSpoken(nextSpoken, spoken)
      spoken = nextSpoken
      ink = props.ink
      measure = props.measure
      // New words ink in; a change of ink or measure alone is shown at once.
      draw(words ? 'ink' : 'at-once')
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      unwatch?.()
      language?.disconnect()
      letGo(drawing)
      drawing = null
      try { node.destroy({ children: true }) } catch { /* already gone */ }
    },
  }
}


export const headerDecor: DecorArtifactV2<typeof HEADER_SCHEMA> = {
  name: 'header',
  label: headerWord(HEADER_KEYS.label),
  labelKey: HEADER_KEYS.label,
  hint: headerWord(HEADER_KEYS.hint),
  hintKey: HEADER_KEYS.hint,
  // The journal's header: centred, the small cigar beside it on its left.
  role: 'header',
  schema: HEADER_SCHEMA,
  // It does not move; the moment it is taken at changes nothing.
  still: { at: 0 },
  make: makeHeader,
}
