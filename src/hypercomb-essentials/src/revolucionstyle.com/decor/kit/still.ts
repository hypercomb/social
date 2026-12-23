// revolucionstyle.com/decor/kit/still.ts
//
// A STILL FOR THE WALL (W2-15 in documentation/cigar-journal-master-plan.md,
// section 9.3). Any artifact, or a whole entry, drawn ONCE to a picture.
// Wall cards are stills, never live 3D (section 7): a wall of forty posts
// is forty pictures, not forty rooms.
//
// HOW IT IS TAKEN. A stage of its own (stage/decor-stage.ts) is made on a
// surface the size of the card, out of sight, in the setting the caller
// hands, lit by that setting's rig; what is to be in the picture is put on
// it; ONE frame is taken with the stage's capture hook
// (`stage.debug.frame(at)`); the stage is let go, context and all. The light,
// the artifacts and how each one steps to its moment are the stage's and the
// setting's, exactly as in the room.
//
// WHAT STANDS FOR A WORD. Nothing here picks an artifact (kit/decor.ts D-38:
// a trait is replaced by swapping the tile's code). A part is handed in as
// the scene resolved it, or is resolved here by the scene's own rule
// (`stillParts`: kit/trait-code/trait-code.ts `resolveTraitCode`, the module
// the filling tile names first, then the package's artifact, each shown with
// the tile's own settings).
//
// THE CARD IS COMPOSED FOR THE CARD, not the room at card size. The room's
// anchors are laid out for a screen: at 480 by 600 the header's title came
// out ten pixels tall and the seals were specks in a box. So a still is
// always drawn reading the page (framing `page`), and each part is given a
// spot on the card by its role (`stillCardSpots`): the header across the top,
// the small thing beside it under it on the left (so the cigar's smoke has
// the card to drift across), the sheet filling the middle, and everything
// else (the seals, a tool, a prop) in one row of tokens along the foot.
// Alone, a part is given the whole card. No anchor is stood at, and what the
// setting draws of itself (the desk's box, which is the room's furniture and
// read as an empty field on a card) is left out of the picture.
//
// NOTHING IS CUT BY THE CARD'S EDGE (V6). Smoke and shadows reach past what
// an artifact says its extent is, so the picture itself is read back (on a
// 2D canvas, never a second WebGL context): where anything drawn touches the
// edge, the part it comes from is drawn smaller, its far side kept, so what
// runs past it has the card to run across, and the frame is taken again
// (`stillCuts`, `stillRefit`), at most `STILL_REFITS` times. The rest of the
// card stays as laid out. A browser that cannot read a picture back keeps
// the first.
//
// HOW IT SITS. At the moment its artifact states (kit/decor.ts `DecorStill`
// `at`; for several, the latest of theirs, so every one has settled), turned
// as its still says (`yaw`, `pitch`) and held there without its sway. One
// that states no turn sits as it rests.
//
// WHAT IT IS LENT. A still is lent a handle of its own (`stillScene`): the
// setting's look (so the evening lounge's header is written in the lounge's
// ink, not daylight ink on a dark ground), calm (a picture holds still), the
// hive's words, the entry as the caller hands it (read only), and the store
// to read a signature from. Everything a still cannot do (ask, hold, step
// in, keep) does nothing. The frame is drawn of a second cast the stage
// makes in the same breath (`debug.frame`), so what an artifact reads by
// signature arrives after the picture is taken: a still shows its plain
// version of it, as the room does before it arrives.
//
// FONTS FIRST. The artifacts that write (the header, the sheet) start their
// fonts loading when they are made; the frame is taken once the page's fonts
// are ready, or after `STILL_FONT_WAIT_MS`, so a cold page does not bake a
// fallback typeface into a signed picture.
//
// THE GROUND IS IN THE PICTURE. In the room the canvas is clear and the
// frame around it shows the setting's ground; a card on the wall has no such
// frame. So the still's stage clears its canvas in the setting's own ground
// colour (`DecorSettingRecord.ground`, read through the room's look) and the
// picture stands alone. Its light is the setting's rig, untouched.
//
// ONE CONTEXT AT A TIME. Every still waits for the one before it
// (`takeStill`), and for any open scene that holds them (`holdStills`): the
// page never holds a still's WebGL context beside a scene's.
//
// HELD BY SIGNATURE. The picture is a PNG; its signature is the SHA-256 of
// its bytes (`SignatureService.sign`), and it is kept as a resource of its
// own (`keepStill`, `Store.putResource`). A post row carries that signature
// as its cover (CT4); nothing carries the bytes. The same parts at the same
// size on the same machine and GPU backend give the same bytes, so the same
// signature (the stage's own promise for `debug.frame`); another backend
// may differ in the last bit of a pixel, and is another picture.
//
// WHAT FAILS SAYS SO. Every way a still can fail answers `{ ok: false }` with
// a reason, and lets go of everything it made; nothing rejects.

import { SignatureService } from '@hypercomb/core'
import {
  DECOR_CONTRACT_VERSION, decorProps, decorRole,
  type DecorArtifact, type DecorInstance, type DecorRegistry, type DecorRole, type DecorTier, type DecorValue,
} from './decor.js'
import type { DecorDraft, DecorScene } from './scene.js'
import { HIVE_TRAIT_RESOLVE, resolveTraitCode, type TraitResolveServices } from './trait-code/trait-code.js'
import { colourOf } from '../look/light.js'
import { lookWith, toNumber, type Look } from '../look/journal-look.js'
import type { DecorSpot, DecorStage, DecorStageOpener, DecorStageRig, DecorStageSetup } from '../stage/decor-stage.js'
import { journalWord } from '../../journal/words/journal-words.js'

// ── what a still is asked for ─────────────────────────────────────────

/** One thing in a still. */
export interface StillPart {
  /** The artifact, as the scene resolved it for its word (`stillParts`). */
  readonly artifact: DecorArtifact
  /** The props it shows; checked against its schema, the rest its defaults. */
  readonly props?: unknown
  /** The words it carries, when it is something that is written on. */
  readonly words?: string
  /** Where on the card it stands, in CSS pixels; left out, the card's own
   *  layout (`stillCardSpots`). A part given its spot is never refitted. */
  readonly spot?: DecorSpot
}

/** A picture read back into pixels: RGBA, row by row. */
export interface StillRaster {
  readonly width: number
  readonly height: number
  readonly data: ArrayLike<number>
}

export interface StillOptions {
  /** The card's size in CSS pixels; left out, `STILL_CARD`. The picture has
   *  as many device pixels as the setup's tier draws a CSS pixel with. */
  readonly width?: number
  readonly height?: number
  /** The moment of the scene's own motion it is taken at, in seconds; left
   *  out, the parts' own (`stillAt`). Never later than `STILL_LATEST`. */
  readonly at?: number
  /** Clear the canvas in the setting's ground colour (the default), or leave
   *  it clear where nothing is drawn, as the room's own canvas is. */
  readonly ground?: boolean
  /** The entry the parts read from (`DecorScene.draft`), read only. Left
   *  out, they read nothing and show their defaults. */
  readonly draft?: Pick<DecorDraft, 'read'>
  /** Whether the parts are told less motion was asked for (`DecorScene.calm`):
   *  left out, they are, as a picture holds still (no sway, a held plume). */
  readonly calm?: boolean
  /** How the stage's application is made: the stage's own, unless a spec
   *  hands another. */
  readonly open?: DecorStageOpener
  /** How a picture is read back to see whether anything is cut by the edge:
   *  the browser's own (a 2D canvas, never a WebGL context), unless a spec
   *  hands another. Null where it cannot be read. */
  readonly read?: (bytes: Uint8Array) => Promise<StillRaster | null>
}

/** A still, taken: the picture's bytes and the signature they are held by. */
export interface WallStill {
  /** The PNG. */
  readonly bytes: Uint8Array
  /** The SHA-256 of `bytes`: what a post row's cover names. */
  readonly signature: string
  /** Its size in pixels, as the PNG says. */
  readonly width: number
  readonly height: number
  /** The moment it was taken at. */
  readonly at: number
  /** Where each part stood on the card, by its word, in CSS pixels: what a
   *  judge measures against, and what takes the same picture again. */
  readonly spots: Readonly<Record<string, DecorSpot>>
}

export type WallStillResult =
  | { readonly ok: true; readonly still: WallStill }
  /** `webgl`, `renderer`: the stage could not be made (as `DecorStage.create`
   *  says), or what makes it could not be brought. `empty`: nothing asked for
   *  came up. `capture`: the frame could not be taken, or was not a picture. */
  | { readonly ok: false; readonly reason: 'webgl' | 'renderer' | 'empty' | 'capture' }

/** A wall card: four wide by five tall, as a photograph on a pinboard. */
export const STILL_CARD = Object.freeze({ width: 480, height: 600 })

/** The latest moment a still is taken at. A still is reached by stepping
 *  the scene a sixtieth of a second at a time, so a moment far off would
 *  hold the page for nothing a wall card needs. */
export const STILL_LATEST = 30

/** How long the frame waits for the page's fonts, at the most. */
export const STILL_FONT_WAIT_MS = 1500

/** How many frames more than the first a still may take to keep everything
 *  inside the card. */
export const STILL_REFITS = 5

// ── when, and how it sits ─────────────────────────────────────────────

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const within = (at: number): number => Math.min(STILL_LATEST, Math.max(0, at))

/** The moment a still of these parts is taken at: the latest any of them
 *  states, so every one has settled; none stated, the first frame. */
export function stillAt(parts: readonly Pick<StillPart, 'artifact'>[]): number {
  let at = 0
  for (const { artifact } of parts) {
    const own = artifact.still?.at
    if (finite(own) && own > at) at = own
  }
  return within(at)
}

/** What a still lends every part besides its word and its place. */
export interface StillLent {
  readonly look: Look
  readonly tier: DecorTier
  readonly draft?: Pick<DecorDraft, 'read'>
  /** Left out, calm. */
  readonly calm?: boolean
}

const STORE_KEY = '@hypercomb.social/Store'
const SIGNATURE = /^[0-9a-f]{64}$/

type ResourceStore = { getResource?(signature: string): Promise<Blob | null> }
const hiveStore = <T>(): T | undefined =>
  (globalThis as { ioc?: { get?<U>(key: string): U | undefined } }).ioc?.get?.<T>(STORE_KEY)

const nothing = (): void => undefined

/**
 * THE HANDLE A STILL LENDS ONE PART (kit/scene.ts `DecorScene`): the
 * setting's look, its quality, calm, the hive's words, the entry read only,
 * and the store to read a signature from. A still asks nothing and keeps
 * nothing, so asking, holding, stepping in and keeping do nothing.
 */
export function stillScene(artifact: Pick<DecorArtifact, 'name' | 'role' | 'aspect'>, lent: StillLent): DecorScene {
  const read = (word: string): readonly DecorValue[] => {
    try {
      const held = lent.draft?.read(word)
      return Array.isArray(held) ? Object.freeze([...held]) : []
    } catch { return [] }
  }
  const draft: DecorDraft = Object.freeze({
    read, add: nothing, remove: nothing, set: nothing,
    watch: () => nothing,
  })
  return Object.freeze({
    version: DECOR_CONTRACT_VERSION,
    word: artifact.name,
    anchor: decorRole(artifact),
    level: 0,
    tier: lent.tier,
    calm: lent.calm !== false,
    look: lent.look,
    t: (key: string, params?: Record<string, string | number>) => journalWord(key, params),
    ask: nothing,
    hold: nothing,
    enter: () => false,
    back: nothing,
    draft,
    keep: nothing,
    resource: async (signature: string): Promise<Blob | null> => {
      if (typeof signature !== 'string' || !SIGNATURE.test(signature)) return null
      try { return (await hiveStore<ResourceStore>()?.getResource?.(signature)) ?? null } catch { return null }
    },
    watch: () => nothing,
  } satisfies DecorScene)
}

/** An artifact's own instance, answered for as it is but for `rest`. The
 *  target is a neutral object, never the instance, so an instance that is
 *  frozen (or holds private fields) is read through untouched. */
function resting(made: DecorInstance, rest: NonNullable<DecorInstance['rest']>): DecorInstance {
  const bound = new Map<PropertyKey, unknown>()
  const target = Object.create(Object.getPrototypeOf(made) as object | null) as object
  return new Proxy(target, {
    get(_, key) {
      if (key === 'rest') return rest
      const value: unknown = Reflect.get(made, key, made)
      if (typeof value !== 'function') return value
      if (!bound.has(key)) bound.set(key, (value as (...args: unknown[]) => unknown).bind(made))
      return bound.get(key)
    },
    has: (_, key) => key === 'rest' || key in made,
  }) as DecorInstance
}

/**
 * The artifact as it sits for its picture: made with its part's props
 * (checked, as the scene checks them), lent `scene` where one is handed,
 * and, where its still states a turn, resting at that turn without its sway.
 * Everything else about what it makes is its own, untouched: the stage steps
 * it, writes on it and lets it go as it would any artifact.
 */
export function posed(part: Pick<StillPart, 'artifact' | 'props'>, scene?: DecorScene): DecorArtifact {
  const { artifact } = part
  const props = decorProps(artifact.schema, part.props).props
  const still = artifact.still
  const turned = !!still && (finite(still.yaw) || finite(still.pitch))
  return Object.freeze({
    name: artifact.name,
    label: artifact.label,
    role: decorRole(artifact),
    schema: artifact.schema,
    still,
    make(context) {
      const made = artifact.make(scene ? { ...context, scene } : context, props)
      if (!turned) return made
      return resting(made, Object.freeze({
        yaw: finite(still?.yaw) ? still.yaw : made.rest?.yaw ?? 0,
        pitch: finite(still?.pitch) ? still.pitch : made.rest?.pitch ?? 0,
        sway: 0,
      }))
    },
  } satisfies DecorArtifact)
}

/** The rig of the setup, clearing the canvas in the setting's ground. Its
 *  light is the rig's own: only how the canvas is cleared is said here. */
function groundedRig(rig: DecorStageRig): DecorStageRig {
  const grounded: DecorStageRig = {
    canvas: lit => ({ backgroundAlpha: 1, background: toNumber(colourOf(lit.look, lit.setting.ground?.color, 'ground')) }),
    view: lit => rig.view(lit),
    lamps: (lit, view) => rig.lamps(lit, view),
  }
  return Object.freeze(grounded)
}

// ── the card ──────────────────────────────────────────────────────────

/** One part as the card lays it out: its word, its role, and its shape
 *  (`DecorStage.shape`: only how wide it is against how tall counts). */
export interface StillCardShape {
  readonly name: string
  readonly role: DecorRole
  readonly shape: { readonly x: number; readonly y: number }
}

/** The card's own margins, gaps and bands, as parts of its size. */
const CARD = Object.freeze({
  /** Alone, the most of the card a part takes. */
  alone: 0.8,
  /** Kept clear above the first band and below the last. */
  margin: 0.05,
  /** Between two bands. */
  gap: 0.025,
  /** The header: as wide as the card allows, never taller than this. */
  headerWide: 0.9, headerTall: 0.22,
  /** The small thing beside the header, under it on the left. */
  leadWide: 0.42, leadTall: 0.11, leadLeft: 0.06,
  /** The sheet: what is left, never wider than this. */
  surfaceWide: 0.88,
  /** The row of tokens along the foot: each this tall at the most, a
   *  quarter of a token apart. */
  tokenTall: 0.11, tokenRoom: 1.25, rowWide: 0.9,
})

/**
 * WHERE EACH PART STANDS ON A CARD of `card` CSS pixels, by its role: the
 * header across the top; the thing beside the header under it, at the left;
 * the sheet filling what is left; everything else in one row of tokens along
 * the foot. The bands are stacked in the card's middle. Alone, a part is as
 * large as fits, in the middle. Pure.
 */
export function stillCardSpots(shapes: readonly StillCardShape[], card: { readonly width: number; readonly height: number }): Map<string, DecorSpot> {
  const W = Math.max(1, card.width), H = Math.max(1, card.height)
  const out = new Map<string, DecorSpot>()
  const aspect = (one: StillCardShape): number => Math.max(1e-6, one.shape.x) / Math.max(1e-6, one.shape.y)
  /** As large as fits a box `wide` by `tall`. */
  const fit = (one: StillCardShape, wide: number, tall: number): { width: number; height: number } => {
    const width = Math.max(1, Math.min(wide, tall * aspect(one)))
    return { width, height: width / aspect(one) }
  }
  if (!shapes.length) return out
  if (shapes.length === 1) {
    const one = shapes[0]!
    out.set(one.name, { x: W / 2, y: H / 2, width: fit(one, W * CARD.alone, H * CARD.alone).width })
    return out
  }

  const header = shapes.find(one => one.role === 'header')
  const lead = shapes.find(one => one.role === 'beside-header')
  const surface = shapes.find(one => one.role === 'surface')
  const row = shapes.filter(one => one !== header && one !== lead && one !== surface)

  const head = header ? fit(header, W * CARD.headerWide, H * CARD.headerTall) : null
  const beside = lead ? fit(lead, W * CARD.leadWide, H * CARD.leadTall) : null
  const token = row.length ? Math.min(H * CARD.tokenTall, (W * CARD.rowWide) / (row.length * CARD.tokenRoom)) : 0
  const bands = [head, beside, surface ? 1 : null, row.length ? 1 : null].filter(band => band !== null).length
  const fixed = (head?.height ?? 0) + (beside?.height ?? 0) + token + H * CARD.gap * Math.max(0, bands - 1)
  const sheet = surface ? fit(surface, W * CARD.surfaceWide, Math.max(H * 0.2, H * (1 - 2 * CARD.margin) - fixed)) : null

  const tall = fixed + (sheet?.height ?? 0)
  let y = Math.max(H * CARD.margin, (H - tall) / 2)
  const gap = H * CARD.gap
  if (header && head) { out.set(header.name, { x: W / 2, y: y + head.height / 2, width: head.width }); y += head.height + gap }
  if (lead && beside) { out.set(lead.name, { x: W * CARD.leadLeft + beside.width / 2, y: y + beside.height / 2, width: beside.width }); y += beside.height + gap }
  if (surface && sheet) { out.set(surface.name, { x: W / 2, y: y + sheet.height / 2, width: sheet.width }); y += sheet.height + gap }
  if (row.length) {
    const room = token * CARD.tokenRoom
    const first = W / 2 - (room * row.length) / 2 + room / 2
    row.forEach((one, index) => {
      out.set(one.name, { x: first + room * index, y: y + token / 2, width: fit(one, token, token).width })
    })
  }
  return out
}

// ── nothing cut by the edge ───────────────────────────────────────────

/** How far a channel may differ from the ground and still be ground, of 255. */
const GROUND_SLACK = 6

/** How much smaller a part is drawn each time its picture is cut. */
export const STILL_SHRINK = 0.7

/** The ground of a picture: the colour its border mostly is (the median of
 *  each channel round the edge), as RGBA. */
export function stillGround(raster: StillRaster): readonly [number, number, number, number] {
  const { width, height, data } = raster
  const channels: number[][] = [[], [], [], []]
  const take = (x: number, y: number): void => {
    const at = (y * width + x) * 4
    for (let c = 0; c < 4; c++) channels[c]!.push(data[at + c] ?? 0)
  }
  for (let x = 0; x < width; x++) { take(x, 0); if (height > 1) take(x, height - 1) }
  for (let y = 1; y < height - 1; y++) { take(0, y); if (width > 1) take(width - 1, y) }
  const median = (values: number[]): number => {
    if (!values.length) return 0
    const ordered = [...values].sort((a, b) => a - b)
    return ordered[Math.floor(ordered.length / 2)]!
  }
  return [median(channels[0]!), median(channels[1]!), median(channels[2]!), median(channels[3]!)]
}

/** Where along one edge of a picture something drawn is cut, in its pixels. */
export interface StillSpan {
  readonly from: number
  readonly to: number
}

/** The edges of a picture something drawn is cut by, each with where along
 *  it. */
export type StillCuts = Partial<Record<'left' | 'right' | 'top' | 'bottom', StillSpan>>

/**
 * WHERE WHAT IS DRAWN IS CUT BY THE PICTURE'S EDGE: along each edge, the span
 * of pixels that are not the ground (two at the least, so one stray pixel is
 * not a cut). Null when nothing is cut. Pure.
 */
export function stillCuts(raster: StillRaster, ground = stillGround(raster)): StillCuts | null {
  const { width, height, data } = raster
  const drawn = (x: number, y: number): boolean => {
    const at = (y * width + x) * 4
    for (let c = 0; c < 4; c++) if (Math.abs((data[at + c] ?? 0) - ground[c]!) > GROUND_SLACK) return true
    return false
  }
  const along = (length: number, at: (i: number) => boolean): StillSpan | undefined => {
    let from = -1, to = -1, count = 0
    for (let i = 0; i < length; i++) {
      if (!at(i)) continue
      if (from < 0) from = i
      to = i
      count++
    }
    return count >= 2 ? { from, to } : undefined
  }
  const cuts: { -readonly [K in keyof StillCuts]: StillSpan } = {}
  const left = along(height, y => drawn(0, y)), right = along(height, y => drawn(width - 1, y))
  const top = along(width, x => drawn(x, 0)), bottom = along(width, x => drawn(x, height - 1))
  if (left) cuts.left = left
  if (right) cuts.right = right
  if (top) cuts.top = top
  if (bottom) cuts.bottom = bottom
  return Object.keys(cuts).length ? cuts : null
}

/**
 * THE SPOTS AGAIN, WITH WHAT WAS CUT DRAWN SMALLER. Each cut is laid to the
 * part it most likely comes from: of the parts in `spots`, the one whose box lies most along the cut (across a left or
 * right edge, the rows; across a top or bottom edge, the columns), or else the
 * nearest. That part is drawn `STILL_SHRINK` as large, its side away from the
 * cut kept where it was (or brought to the card's margin, where it stood in
 * from it), so what runs past it (smoke, a shadow) has the card to run
 * across. Cut on both sides, it shrinks about its middle. A part named in
 * `fixed` (placed by the caller) is never changed; the rest are left as
 * they were. Pure.
 */
export function stillRefit(
  spots: ReadonlyMap<string, DecorSpot>,
  shapes: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  cuts: StillCuts,
  picture: { readonly width: number; readonly height: number },
  card: { readonly width: number; readonly height: number },
  fixed: ReadonlySet<string> = new Set(),
): Map<string, DecorSpot> {
  const W = Math.max(1, card.width), H = Math.max(1, card.height)
  const px = picture.width / W, py = picture.height / H
  const boxes = [...spots].map(([name, spot]) => {
    const shape = shapes.get(name)
    const tall = shape ? spot.width * (Math.max(1e-6, shape.y) / Math.max(1e-6, shape.x)) : spot.width
    return { name, spot, left: spot.x - spot.width / 2, right: spot.x + spot.width / 2, top: spot.y - tall / 2, bottom: spot.y + tall / 2, tall }
  })
  type Box = (typeof boxes)[number]
  const blamed = new Map<string, Set<keyof StillCuts>>()
  for (const edge of Object.keys(cuts) as (keyof StillCuts)[]) {
    const span = cuts[edge]!
    const across = edge === 'left' || edge === 'right'
    const from = across ? span.from / py : span.from / px, to = across ? (span.to + 1) / py : (span.to + 1) / px
    const lies = (box: Box): number => across
      ? Math.min(box.bottom, to) - Math.max(box.top, from)
      : Math.min(box.right, to) - Math.max(box.left, from)
    const near = (box: Box): number => edge === 'left' ? box.left : edge === 'right' ? W - box.right : edge === 'top' ? box.top : H - box.bottom
    let best: Box | null = null
    for (const box of boxes) {
      if (!best) { best = box; continue }
      const a = lies(box), b = lies(best)
      if (a > b + 1e-9 || (Math.abs(a - b) <= 1e-9 && near(box) < near(best))) best = box
    }
    if (!best) continue
    const edges = blamed.get(best.name) ?? new Set<keyof StillCuts>()
    edges.add(edge)
    blamed.set(best.name, edges)
  }
  const mx = W * CARD.margin, my = H * CARD.margin
  const out = new Map(spots)
  for (const box of boxes) {
    const edges = blamed.get(box.name)
    if (!edges || fixed.has(box.name)) continue
    const width = Math.max(1, box.spot.width * STILL_SHRINK), tall = box.tall * STILL_SHRINK
    let x = box.spot.x, y = box.spot.y
    if (edges.has('right') && !edges.has('left')) x = Math.min(box.left, mx) + width / 2
    else if (edges.has('left') && !edges.has('right')) x = Math.max(box.right, W - mx) - width / 2
    if (edges.has('bottom') && !edges.has('top')) y = Math.min(box.top, my) + tall / 2
    else if (edges.has('top') && !edges.has('bottom')) y = Math.max(box.bottom, H - my) - tall / 2
    out.set(box.name, { x, y, width })
  }
  return out
}

/** A picture read back by the browser: decoded and drawn on a 2D canvas (no
 *  WebGL context), then read. Null where the browser cannot. */
async function readBack(bytes: Uint8Array): Promise<StillRaster | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(new Blob([exact(bytes)], { type: 'image/png' }))
    try {
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) return null
      context.drawImage(bitmap, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      return { width: canvas.width, height: canvas.height, data }
    } finally { bitmap.close() }
  } catch { return null }
}

// ── the picture ───────────────────────────────────────────────────────

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** The bytes of a `data:image/png;base64,` URL, or null if it is not one. */
export function pngBytes(dataUrl: string): Uint8Array | null {
  const head = 'data:image/png;base64,'
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(head)) return null
  let text: string
  try { text = atob(dataUrl.slice(head.length)) } catch { return null }
  const bytes = new Uint8Array(text.length)
  for (let at = 0; at < text.length; at++) bytes[at] = text.charCodeAt(at)
  // A PNG opens with its eight bytes, then its header chunk (`IHDR`), which
  // says how wide and how tall.
  if (bytes.length < 24 || PNG_HEAD.some((byte, at) => bytes[at] !== byte)) return null
  if (String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!) !== 'IHDR') return null
  return bytes
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** A PNG's bytes, signed, as a still taken at `at`. */
export async function stillOf(bytes: Uint8Array, at: number, spots: ReadonlyMap<string, DecorSpot> = new Map()): Promise<WallStill> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Object.freeze({
    bytes,
    signature: await SignatureService.sign(exact(bytes)),
    width: view.getUint32(16),
    height: view.getUint32(20),
    at,
    spots: Object.freeze(Object.fromEntries([...spots].map(([name, spot]) => [name, Object.freeze({ ...spot })]))),
  })
}

// ── one at a time, and never beside a scene ───────────────────────────

/** The still before this one: every still waits for it. */
let line: Promise<unknown> = Promise.resolve()

/** How many open scenes hold the stills, and what they are waiting on. */
let holding = 0
let freed: Promise<void> = Promise.resolve()
let free: (() => void) | null = null

/**
 * HOLD THE STILLS while a scene's stage is open, so the page never holds a
 * still's WebGL context beside the scene's (W1-01: one extra context at
 * most per open scene). A still asked for meanwhile waits, and is taken once
 * every hold is let go. Answers the way to let go; letting go twice does
 * nothing.
 */
export function holdStills(): () => void {
  if (holding++ === 0) freed = new Promise<void>(done => { free = done })
  let gone = false
  return () => {
    if (gone) return
    gone = true
    if (--holding > 0) return
    const release = free
    free = null
    release?.()
  }
}

/** Whether a scene holds the stills now. */
export const stillsHeld = (): boolean => holding > 0

/** The page's fonts are ready, or long enough has passed. */
async function fontsSettled(): Promise<void> {
  const ready = (typeof document !== 'undefined' ? (document as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready : undefined)
  if (!ready) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([ready.then(nothing, nothing), new Promise<void>(done => { timer = setTimeout(done, STILL_FONT_WAIT_MS) })])
  } finally { clearTimeout(timer) }
}

// ── taking one ────────────────────────────────────────────────────────

/**
 * Take one still of `parts` in the setting of `setup` (the setup the scene
 * makes its own stage with: `daylightDeskSetup`, the evening lounge's), and
 * sign it. It is not kept: `keepStill` keeps it.
 *
 * Parts are told apart by their artifact's word; a word given twice is in the
 * picture once, as it was first given.
 */
export function takeStill(setup: DecorStageSetup, parts: readonly StillPart[], options: StillOptions = {}): Promise<WallStillResult> {
  const taken = line.then(() => take(setup, parts, options))
  line = taken.catch(() => undefined)
  return taken
}

async function take(setup: DecorStageSetup, given: readonly StillPart[], options: StillOptions): Promise<WallStillResult> {
  const seen = new Set<string>()
  const parts = given.filter(part => !!part?.artifact && !seen.has(part.artifact.name) && !!seen.add(part.artifact.name))
  if (!parts.length) return { ok: false, reason: 'empty' }
  const card = {
    width: Math.max(1, Math.round(finite(options.width) ? options.width : STILL_CARD.width)),
    height: Math.max(1, Math.round(finite(options.height) ? options.height : STILL_CARD.height)),
  }
  const at = finite(options.at) ? within(options.at) : stillAt(parts)

  let host: HTMLElement | null = null
  let stage: DecorStage | null = null
  let failing: 'renderer' | 'capture' = 'renderer'
  try {
    await freed
    host = document.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    // Out of sight, but laid out: the stage reads its surface's size.
    host.style.cssText = `position:fixed;left:-${card.width + 4096}px;top:0;width:${card.width}px;height:${card.height}px;`
      + 'overflow:hidden;pointer-events:none;contain:strict'
    document.body.appendChild(host)

    const { DecorStage: Stage, openStageApplication } = await import('../stage/decor-stage.js')
    // The card reads the page, and draws none of the room's furniture.
    const { make: _furniture, ...setting } = setup.setting
    const ready: DecorStageSetup = {
      ...setup,
      setting,
      rig: options.ground === false ? setup.rig : groundedRig(setup.rig),
      framing: 'page',
    }
    const lent: StillLent = { look: lookWith(setting.look), tier: setup.tier ?? 'high', draft: options.draft, calm: options.calm }
    const made = await Stage.create(ready, host, parts.map(part => posed(part, stillScene(part.artifact, lent))), options.open ?? openStageApplication)
    if (!made.ok) return { ok: false, reason: made.reason }
    stage = made.stage
    if (!stage.count) return { ok: false, reason: 'empty' }
    failing = 'capture'

    // Where each part stands: where it was told, else the card's own layout.
    const came = parts.filter(part => stage!.names.includes(part.artifact.name))
    const shapes: StillCardShape[] = []
    for (const part of came) {
      const shape = stage.shape(part.artifact.name)
      if (shape) shapes.push({ name: part.artifact.name, role: decorRole(part.artifact), shape })
    }
    const laid = stillCardSpots(shapes, card)
    const told = new Map<string, DecorSpot>()
    for (const part of came) {
      if (part.spot) { told.set(part.artifact.name, part.spot); laid.delete(part.artifact.name) }
      if (typeof part.words === 'string') stage.write(part.artifact.name, part.words)
    }
    await fontsSettled()

    const read = options.read ?? readBack
    const shaped = new Map(shapes.map(one => [one.name, one.shape]))
    const fixed = new Set(told.keys())
    let spots = new Map<string, DecorSpot>([...laid, ...told])
    let bytes: Uint8Array | null = null
    for (let round = 0; ; round++) {
      for (const [name, spot] of spots) stage.spot(name, spot)
      bytes = pngBytes(stage.debug.frame(at))
      if (!bytes) return { ok: false, reason: 'capture' }
      // Only what the card laid out is drawn again; nothing past the last.
      if (!laid.size || round >= STILL_REFITS) break
      const raster = await read(bytes)
      const cuts = raster ? stillCuts(raster) : null
      if (!raster || !cuts) break
      const again = stillRefit(spots, shaped, cuts, raster, card, fixed)
      // What is cut is a part the caller placed: it is drawn as asked.
      if ([...again].every(([name, spot]) => spots.get(name) === spot)) break
      spots = again
    }
    return { ok: true, still: await stillOf(bytes, at, spots) }
  } catch (error) {
    console.warn('[decor-still] the still could not be taken:', error)
    return { ok: false, reason: failing }
  } finally {
    try { stage?.dispose() } catch (error) { console.warn('[decor-still] the still\'s stage did not let go cleanly:', error) }
    host?.remove()
  }
}

// ── keeping one ───────────────────────────────────────────────────────

/** What keeping a still asks of a store. */
export interface StillStore {
  putResource(blob: Blob): Promise<string>
}

/**
 * Keep a still as a resource of its own, and answer its signature, or null
 * where the store is not there, would not keep it, or kept it under another
 * signature (then nothing may name it by the one it was taken with). Left
 * out, the store is the hive's.
 */
export async function keepStill(still: WallStill, store?: StillStore): Promise<string | null> {
  const into = store ?? hiveStore<StillStore>()
  if (typeof into?.putResource !== 'function') return null
  const kept = await into.putResource(new Blob([exact(still.bytes)], { type: 'image/png' })).catch(() => '')
  return kept === still.signature ? kept : null
}

// ── the parts of an entry, as the scene resolves them ─────────────────

/** One thing wanted in a still: the word, the words it carries, and where
 *  on the card it stands if not by the card's layout. */
export interface StillWanted {
  readonly word: string
  readonly words?: string
  readonly spot?: DecorSpot
}

/**
 * THE PARTS FOR THESE WORDS ON THE TILE AT `at`, resolved by the scene's own
 * rule (kit/trait-code/trait-code.ts `resolveTraitCode`, D-38): what is on
 * offer for the words is brought (`DecorRegistry.load`); then for each word
 * the module the filling tile names stands where it is admitted, else the
 * package's artifact, and either is shown with the tile's own settings. A
 * word nothing answers to is left out, as the scene leaves it out. Never
 * rejects: a registry that cannot bring answers no parts.
 */
export async function stillParts(
  registry: Pick<DecorRegistry, 'load' | 'named' | 'module'>,
  at: readonly string[],
  wanted: readonly StillWanted[],
  services: TraitResolveServices = HIVE_TRAIT_RESOLVE,
): Promise<StillPart[]> {
  try { await registry.load(wanted.map(one => one.word)) } catch { return [] }
  const parts: StillPart[] = []
  for (const one of wanted) {
    const fallback = registry.named(one.word)
    if (!fallback) continue
    const resolved = await resolveTraitCode(registry, fallback, at, services)
    parts.push({
      artifact: resolved.artifact,
      props: resolved.props,
      ...(typeof one.words === 'string' ? { words: one.words } : {}),
      ...(one.spot ? { spot: one.spot } : {}),
    })
  }
  return parts
}
