// revolucionstyle.com/decor/kit/parts/drawn/compose.ts
//
// FROM A ROW TO A PICTURE'S PLAN. A list's file names its composer with
// `draws` (rows.ts); a composer reads one row and says what lies where in
// the room the picture has: which things (roll, end, taste, watch …), at
// what scale, under which light. It draws nothing itself: the plan is laid
// on a table (`tableOf`) and lit by the window (drawn-paint.ts).
//
// NO COMPOSER KNOWS AN ANSWER. It reads its row's numbers. A new answer is
// a row; a new KIND of picture is a composer here and its name in a file.
//
// THE SAME ASK IS THE SAME PLAN: everything that varies comes from the
// ask's seed (chance.ts). Nothing reads a clock or `Math.random`.
//
// Pure but for nothing: no page, no GPU. Lengths in millimetres on the
// table, CSS pixels in the room, device pixels on the canvas.

import type { Rgb } from './chance.js'
import { Table, SHEET, type Lay, type Thing } from './table.js'
import { roll, type Burn, type Lick, type OpenedLeaf, type Scorch, type Shape } from './roll.js'
import { endOf, type CutShape, type Filler, type FootLight } from './ends.js'
import { taste, type TasteRow } from './tastes.js'
import { match, watch, TOOLS } from './pieces.js'
import { momentLook, momentVeil, type MomentLight, type Veil, type VeilHow } from './moment.js'
import type { Drink, VesselOptions, VesselShape } from './vessel.js'
import type { LightOptions } from './window.js'
import { DIM_SMOKE, type SmokeOptions, type SmokeTone } from './smoke.js'
import type { PictureRow, PictureRows, RowValue } from './rows.js'
import type { Spread } from '../../spread.js'

/** What a plan is asked for. */
export interface PlanAsk {
  readonly id: string
  readonly like?: string
  readonly seed: number
  /** The room, device pixels. */
  readonly width: number
  readonly height: number
  /** The sheet it is shown on is a dark one (the evening's). */
  readonly dark?: boolean
  /** The leaf the entry wears: a wrapper's id. */
  readonly wears?: string
}

/** The leaves already opened, by id. Null: not to be had. */
export interface Leaves {
  leaf(id: string): OpenedLeaf | null
}

/** The vessels a drink may stand in, by name (vessels.json). */
export type Vessels = Readonly<Record<string, VesselShape>>

/** One thing of a plan: where its middle lies on the table (device
 *  pixels) and how it is laid. */
export type Laid = readonly [thing: Thing, x: number, y: number, how: Lay]

/** Light a thing lets through onto the sheet, about (x, y) table pixels. */
export interface PlanCast {
  readonly x: number
  readonly y: number
  readonly reach: number
  fn(u: number, v: number): Rgb | null
}

/** Smoke laid over the lit picture. */
export interface PlanSmoke extends SmokeOptions, SmokeTone {
  readonly weight: number
}

/** A picture's plan. */
export interface Plan {
  /** The canvas, device pixels. */
  readonly W: number
  readonly H: number
  /** Table pixels to the millimetre. */
  readonly S: number
  /** Device pixels to a CSS pixel. */
  readonly D: number
  readonly sheet: Rgb
  /** How much of the sheet's own felt shows: 0 where the sheet is cut away. */
  readonly deep: number
  readonly lay: readonly Laid[]
  readonly casts: readonly PlanCast[]
  readonly veil: Veil | null
  readonly light: LightOptions
  readonly smokes: readonly PlanSmoke[]
  /** A vessel traced on its own and laid over (vessel.ts): slow, so a plan
   *  with one is drawn only where the stills are baked. */
  readonly vessel: VesselOptions | null
}

/** The evening sheet, as light. */
export const EVENING_SHEET: Rgb = [0.0112, 0.0078, 0.0052]

/** The leaf worn where neither the entry nor the file says one. */
export const PLAIN_LEAF = 'maduro'

// ── reading a row ─────────────────────────────────────────────────────

const num = (value: RowValue | undefined, or: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : or)
const opt = (value: RowValue | undefined): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
const text = (value: RowValue | undefined): string => (typeof value === 'string' ? value : '')
const flag = (value: RowValue | undefined): boolean => value === true || value === 1
const record = (value: RowValue | undefined): PictureRow | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as PictureRow) : null
const numbers = (value: RowValue | undefined): number[] =>
  Array.isArray(value) ? value.filter((one): one is number => typeof one === 'number' && Number.isFinite(one)) : []
const triple = (value: RowValue | undefined): readonly [number, number, number] | undefined => {
  const all = numbers(value)
  return all.length === 3 ? [all[0], all[1], all[2]] : undefined
}
const pair = (value: RowValue | undefined): readonly [number, number] | undefined => {
  const all = numbers(value)
  return all.length === 2 ? [all[0], all[1]] : undefined
}

const shapeOf = (row: PictureRow): Shape => ({
  taper: opt(row['taper']), bow: opt(row['bow']), blunt: opt(row['blunt']),
  belly: flag(row['belly']), low: flag(row['low']), twist: flag(row['twist']),
})
const burnOf = (row: PictureRow): Burn => ({
  rag: num(row['rag'], 1), sway: opt(row['sway']), lobes: opt(row['lobes']), run: opt(row['run']),
  side: opt(row['side']), char: opt(row['char']), relit: opt(row['relit']), ember: opt(row['ember']),
})
const cutOf = (row: PictureRow): CutShape => {
  const wedge = record(row['wedge'])
  const hole = record(row['hole'])
  return {
    off: opt(row['off']),
    wedge: wedge ? { half: num(wedge['half'], 1.75), slope: num(wedge['slope'], 0.62), deep: num(wedge['deep'], 4.4) } : undefined,
    hole: hole ? { wide: num(hole['wide'], 3.9), deep: num(hole['deep'], 7) } : undefined,
    well: opt(row['well']), lip: opt(row['lip']),
  }
}
const footLightOf = (row: PictureRow): FootLight | null =>
  opt(row['char']) === undefined ? null : {
    char: num(row['char'], 1), ash: num(row['ash'], 0.5), fire: num(row['fire'], 0.5),
    patch: opt(row['patch']), late: opt(row['late']), rim: opt(row['rim']),
    run: num(row['run'], 1), runPatch: opt(row['runPatch']), runLate: opt(row['runLate']),
  }
/** What a light's row says the flame left on the wrapper, seen from above. */
export const scorchOf = (row: PictureRow): Scorch => {
  const toast = record(row['toast'])
  const licks: Lick[] = []
  if (Array.isArray(row['licks']))
    for (const one of row['licks']) {
      const lick = record(one)
      if (lick) licks.push({ at: num(lick['at'], 0), wide: num(lick['wide'], 0.4), long: num(lick['long'], 5), much: num(lick['much'], 0.7) })
    }
  return { licks, toast: toast ? { long: num(toast['long'], 3.6), much: num(toast['much'], 0.45) } : undefined }
}
const fillerOf = (row: PictureRow): Filler | undefined => {
  const told = row['filler']
  return Array.isArray(told) && told.length === 3 && told.every(one => typeof one === 'string' && /^#[0-9a-f]{6}$/i.test(one))
    ? [told[0] as string, told[1] as string, told[2] as string]
    : undefined
}
const drinkOf = (row: PictureRow | null): Drink | null =>
  row && text(row['vessel']) && /^#[0-9a-f]{6}$/i.test(text(row['left']))
    ? {
        vessel: text(row['vessel']), left: text(row['left']), deep: num(row['deep'], 30), fill: opt(row['fill']),
        top: text(row['top']) || undefined, crust: text(row['crust']) || undefined, crema: opt(row['crema']), fizz: opt(row['fizz']),
      }
    : null
const momentLightOf = (row: PictureRow | null): MomentLight =>
  row ? { from: triple(row['from']), pane: pair(row['pane']), sun: opt(row['sun']), winTint: triple(row['winTint']), room: opt(row['room']), roomTint: triple(row['roomTint']) } : {}
const veilOf = (row: PictureRow | null): VeilHow | null =>
  row ? { kind: text(row['kind']), big: opt(row['big']), much: opt(row['much']), lean: opt(row['lean']), at: pair(row['at']), r: opt(row['r']) } : null

// ── the composers ─────────────────────────────────────────────────────

/** What a composer is given. `w`, `h` the room in CSS pixels; `k` device
 *  pixels to a CSS pixel; `leaf` the leaf it wears, already opened. */
interface Composing {
  readonly row: PictureRow
  readonly rows: PictureRows
  readonly ask: PlanAsk
  readonly w: number
  readonly h: number
  readonly k: number
  readonly leaf: OpenedLeaf | null
  readonly vessels: Vessels
}

/** What a composer answers: everything of a plan it does not leave plain.
 *  `S` CSS pixels to the millimetre; `lay` in CSS pixels. */
interface Composed {
  readonly S: number
  readonly lay?: readonly Laid[]
  readonly casts?: readonly PlanCast[]
  readonly veil?: Veil | null
  readonly light?: LightOptions
  readonly smokes?: readonly PlanSmoke[]
  readonly vessel?: Omit<VesselOptions, 'W' | 'H'> | null
  readonly deep?: number
}

interface Composer {
  /** Which leaf it wears: the row's own (`row`), the entry's (`entry`), none. */
  readonly wears: 'row' | 'entry' | 'none'
  compose(c: Composing): Composed | null
}

/** A cigar's half thickness at ring 50, millimetres. */
const R50 = (50 / 128) * 25.4
const TILT = 0.52
/** How far an end leans to us in a row, radians: enough to see into it, and
 *  little enough that the roll behind it runs off the edge on the leaf it has. */
const END_LEAN = 0.78

/** A vessel as it is seen stood, in millimetres: how tall, its rim and its
 *  foot (the saucer, where it has one), how far it reaches either side of
 *  its middle (its handle too), and how tall it is seen leaning to us. */
function sizeOf(shape: VesselShape, tilt: number): { readonly tall: number; readonly foot: number; readonly reach: number; readonly seen: number } {
  const tall = shape.out[shape.out.length - 1][1] + (shape.saucer ? 6 : 0)
  const rim = shape.out[shape.out.length - 1][0]
  const foot = Math.max(shape.saucer ?? 0, ...shape.out.slice(0, 3).map(p => p[0]))
  const widest = Math.max(foot, ...shape.out.map(p => p[0]), shape.handle ? shape.handle[0] + shape.handle[2] + shape.handle[3] : 0)
  return { tall, foot, reach: widest, seen: tall * Math.cos(tilt) + (rim + foot) * Math.sin(tilt) }
}

/** A vessel stood in a room: its foot's middle at (fx, fy) CSS pixels, as
 *  large as `high` CSS pixels let it be (and, where `wide` is said, no wider
 *  than that), never larger than life allows. */
function stood(drink: Drink, shape: VesselShape, w: number, h: number, fx: number, fy: number, high: number, seed: number, wide = Infinity): Omit<VesselOptions, 'W' | 'H'> {
  const { tall, foot, reach, seen } = sizeOf(shape, TILT)
  const scale = Math.max(1e-3, Math.min(0.55, high / seen, wide / (2 * reach)))
  return {
    drink, shape, mm: h / scale, tilt: TILT, seed,
    x: (w / 2 - fx) / scale,
    y: (fy - foot * Math.sin(TILT) * scale - h / 2) / (scale * Math.cos(TILT)) - tall / 2,
  }
}

/** Where a stood vessel is on its picture, in the picture's own pixels: the
 *  box it is seen in, lip to the near edge of its foot. */
export function vesselBox(vessel: VesselOptions): { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number } {
  const tilt = vessel.tilt ?? TILT, scale = vessel.H / vessel.mm
  const { tall, foot, reach, seen } = sizeOf(vessel.shape, tilt)
  const middle = vessel.W / 2 - (vessel.x ?? 0) * scale
  const bottom = ((vessel.y ?? 0) + tall / 2) * scale * Math.cos(tilt) + vessel.H / 2 + foot * Math.sin(tilt) * scale
  return { left: middle - reach * scale, right: middle + reach * scale, top: bottom - seen * scale, bottom }
}

/** How many millimetres a ring-50 roll is across, half of it: what a moment's cigar is. */
export const MOMENT_ROLL_RADIUS = R50

/** A drink stood beside a roll whose near side is `under` CSS pixels down
 *  the picture: its foot where the file's `beside` says (`foot`, parts of
 *  the picture across and down), as tall as the room under the roll lets it
 *  be less `clear` pixels, and no wider than `wide` of the picture. */
function besideIt(drink: Drink, shape: VesselShape, w: number, h: number, beside: PictureRow, under: number, seed: number): Omit<VesselOptions, 'W' | 'H'> {
  const foot = pair(beside['foot']) ?? [0.74, 0.95]
  const high = Math.max(8, h * foot[1] - under - num(beside['clear'], 4))
  return stood(drink, shape, w, h, w * foot[0], h * foot[1], high, seed, w * num(beside['wide'], 0.4))
}

/** Every composer a file can name with `draws`. */
export const COMPOSERS: Readonly<Record<string, Composer>> = {
  /** A wrapper: a roll in its own leaf, running off the edge. */
  leaf: {
    wears: 'row',
    compose({ ask, w, h, leaf }) {
      if (!leaf) return null
      const high = Math.min(0.8 * h, 46 + (h - 58) * 0.39)
      const S = high / (2 * R50)
      const o = roll({ leaf, seed: ask.seed, turn: 0.4 + (ask.seed % 7) * 0.9 })
      o.box[2] = (w + 6) / S
      return { S, lay: [[o, 3, h / 2 - 1, {}]] }
    },
  },
  /** A shape: the whole roll, true to scale beside the others. */
  shape: {
    wears: 'entry',
    compose({ row, rows, ask, w, h, leaf }) {
      if (!leaf) return null
      const S = 1.13 * (w / rows.room[0])
      const length = num(row['mm'], 124)
      const o = roll({ leaf, seed: ask.seed, turn: 1.1 + (ask.seed % 5), length, ring: num(row['ring'], 50), how: shapeOf(row) })
      return { S, lay: [[o, w - 4 - length * S, h / 2 - 0.5, {}]] }
    },
  },
  /** A burn: the roll at its fire line. */
  burn: {
    wears: 'entry',
    compose({ row, ask, w, h, leaf }) {
      if (!leaf) return null
      const S = 2.1 * Math.min(1.5, Math.max(1, h / 58))
      const at = 41
      const ash = 14
      const o = roll({ leaf, seed: ask.seed, turn: 0.3 + (ask.seed % 3), fire: { at, burn: burnOf(row), ash } })
      o.box[2] = Math.min(o.L, at - ash + (w + 6) / S)
      return { S, lay: [[o, 5 - (at - ash - 1.2) * S, h / 2 - 1, {}]] }
    },
  },
  /** A foot, unlit (how it draws, how strong) or as the flame left it. */
  foot: {
    wears: 'entry',
    compose({ row, ask, w, h, leaf }) {
      if (!leaf) return null
      const S = 2.4 * Math.min(1.6, Math.max(1, h / 58))
      const tip = END_LEAN
      const foot = endOf({
        leaf, seed: ask.seed, turn: 0.5, end: 'foot', tip, long: Math.min(leaf.lengthMm - 2, (w / S + 4) / Math.cos(tip)),
        pack: opt(row['pack']), filler: fillerOf(row), light: footLightOf(row),
      })
      const lay: Laid[] = [[foot, 4 + (R50 * Math.sin(tip) + 1.5) * S, Math.min(h / 2, 30 * (S / 2.4)), { turn: Math.PI }]]
      // the matches it took, where the room is tall enough to lay them under it
      const burned = numbers(row['burned'])
      if (h >= 100) burned.forEach((mm, i) => lay.push([match(mm, ask.seed + 7 * i), w * 0.46 + 9 * i, h - 12 - 11 * (burned.length - 1 - i), { size: 1 / S, turn: 0.05 * (i - 1) }]))
      return { S, lay }
    },
  },
  /** A head as it was cut. */
  head: {
    wears: 'entry',
    compose({ row, ask, w, h, leaf }) {
      if (!leaf) return null
      const S = 2.4 * Math.min(1.6, Math.max(1, h / 58))
      const tip = END_LEAN
      const head = endOf({ leaf, seed: ask.seed, turn: 0.5, end: 'head', tip, long: Math.min(leaf.lengthMm - 2, (w / S + 4) / Math.cos(tip)), cut: cutOf(row) })
      const lay: Laid[] = [[head, 4 + (R50 * Math.sin(tip) + 1.5) * S, Math.min(h / 2, 30 * (S / 2.4)), { turn: Math.PI }]]
      const tool = h >= 100 ? TOOLS[text(row['tool'])] : undefined
      if (tool) lay.push([tool({ blade: text(row['blade']), open: opt(row['open']) }, ask.seed), w * 0.5, h - 24, { size: 0.82 / S }])
      return { S, lay }
    },
  },
  /** A drink in its vessel. */
  vessel: {
    wears: 'none',
    compose({ row, ask, w, h, vessels }) {
      const drink = drinkOf(row)
      const shape = drink ? vessels[drink.vessel] : undefined
      if (!drink || !shape) return null
      return { S: 1, vessel: stood(drink, shape, w, h, w * 0.58, h - 4, h - 8, ask.seed) }
    },
  },
  /** A moment: the light that was on it, on the sheet itself. */
  moment: {
    wears: 'entry',
    compose({ row, rows, ask, w, h, leaf, vessels }) {
      if (!leaf) return null
      const f = w / (2 * rows.room[0])
      const others = Math.max(0, Math.min(5, Math.round(num(row['others'], 0))))
      const pitch = 2 * R50 + 3
      const S = Math.min(3.35 * f, (h - 16) / ((others + 1) * pitch))
      const own = Math.floor(others / 2)
      const drink = drinkOf(record(row['drink']))
      const shape = drink ? vessels[drink.vessel] : undefined
      // A DRINK STANDS BESIDE THE CIGAR, NEVER OVER IT. With one, the roll
      // lies higher on the sheet and the vessel stands nearer us, under it:
      // its lip stays clear of the leaf and of the band (the file's `beside`).
      const beside = drink && shape ? rows.beside : null
      const x0 = 20 * f
      const yOf = (i: number): number => (others ? h / 2 + (i - others / 2) * pitch * S : beside ? num(beside['lay'], 0.34) * h : (178 / 330) * h)
      const lay: Laid[] = []
      for (let i = 0; i <= others; i++) {
        const mine = i === own
        const o = roll({
          leaf, seed: ask.seed + 17 * i, turn: 0.3 + 1.7 * i, shift: 2.1 * i, cut: 2.2,
          band: { at: 97, print: 'revolucion', face: 0.12 + 0.2 * (i - own) },
          fire: mine ? { at: 41, burn: { rag: 1.2, sway: 1.5, lobes: 1.1 }, ash: 20 } : null,
        })
        lay.push([o, x0 + (mine ? 0 : ((ask.seed + i * 5) % 7) - 3) * S, yOf(i), {}])
      }
      const g = S / 3.35
      const fx = x0 + 41 * S
      const top = yOf(own) - R50 * S
      // how the smoke shows under this light: thinner, and dim, where the room is dark
      const told = record(row['plume'])
      const tone = flag(told?.['dim']) ? DIM_SMOKE : undefined
      const smokes: PlanSmoke[] = [{
        from: [[fx - 12 * g, top - 5 * g], [fx, top + 9 * g]], to: [0.45, -0.85], long: 260, wide: 18, scale: 2 * g,
        seed: 31 + (ask.seed % 1000), still: 0.2, weight: 0.8, most: num(told?.['most'], 0.6), ...(tone ? { tone } : {}),
      }]
      return {
        S, lay, smokes, deep: 1,
        veil: momentVeil(veilOf(record(row['veil'])), ask.seed),
        light: { ...momentLook(momentLightOf(record(row['light']))), cut: 'sheet', border: 0 },
        vessel: drink && shape && beside ? besideIt(drink, shape, w, h, beside, yOf(own) + R50 * S, ask.seed) : null,
      }
    },
  },
  /** A burn time: the watch, its hand at the minute. */
  watch: {
    wears: 'none',
    compose({ row, ask, w, h }) {
      const S = Math.min((h - 6) / 71, (w - 8) / 58)
      return { S, lay: [[watch(num(row['minutes'], 60), ask.seed), w / 2, h / 2 + 6.5 * S, {}]] }
    },
  },
  /** A flavour: the thing itself. */
  taste: {
    wears: 'none',
    compose({ row, ask, w, h }) {
      const made = taste(row as TasteRow, ask.seed)
      if (!made) return null
      const S = 2.6
      const told = num(row['size'], 0.95)
      const size = told * Math.min(1, (w - 8) / (made.wide * S * told), (h - 4) / (made.tall * S * told))
      const x = w / 2
      const y = h / 2 - 1 + num(row['drop'], 0) * S * size
      return {
        S,
        lay: made.lay.map(([thing, u, v, how]): Laid => [thing, x + u * size * S, y + v * size * S, { ...how, size: size * (how?.size ?? 1) }]),
        casts: (made.casts ?? []).map(cast => ({ x: x + cast.x * size * S, y: y + cast.y * size * S, reach: cast.reach * size, fn: (u: number, v: number) => cast.fn(u / size, v / size) })),
      }
    },
  },
}

/** The leaf an answer's picture must have opened before it can be drawn:
 *  its id, or '' where it wears none. Null where there is no picture. */
export function leafNeeded(rows: PictureRows, ask: Pick<PlanAsk, 'id' | 'like' | 'wears'>): string | null {
  const composer = COMPOSERS[rows.draws]
  const row = rows.rowFor(ask.id, ask.like)
  if (!composer || !row) return null
  if (composer.wears === 'none') return ''
  if (composer.wears === 'row') return text(row['leaf']) || rows.leaf || PLAIN_LEAF
  return ask.wears || rows.leaf || PLAIN_LEAF
}

/** The plan of an answer's picture. Null: no such answer, no composer, or
 *  its leaf is not to be had. */
export function planOf(rows: PictureRows, ask: PlanAsk, leaves: Leaves, vessels: Vessels = {}): Plan | null {
  const composer = COMPOSERS[rows.draws]
  const row = rows.rowFor(ask.id, ask.like)
  const W = Math.round(ask.width)
  const H = Math.round(ask.height)
  if (!composer || !row || !(W > 0) || !(H > 0)) return null
  const needs = leafNeeded(rows, ask)
  const leaf = needs ? leaves.leaf(needs) : null
  // the room keeps the proportions the file composed for; the canvas is the room
  const k = W / rows.room[0]
  const made = composer.compose({ row, rows, ask, w: W / k, h: H / k, k, leaf, vessels })
  if (!made) return null
  const at = (px: number): number => px * k
  return {
    W, H, D: k, S: made.S * k,
    sheet: ask.dark ? EVENING_SHEET : SHEET,
    deep: made.deep ?? 0,
    lay: (made.lay ?? []).map(([thing, x, y, how]): Laid => [thing, at(x), at(y), how]),
    casts: (made.casts ?? []).map(cast => ({ ...cast, x: at(cast.x), y: at(cast.y) })),
    veil: made.veil ?? null,
    light: made.light ?? {},
    smokes: (made.smokes ?? []).map(smoke => ({
      ...smoke,
      from: [[at(smoke.from[0][0]), at(smoke.from[0][1])], [at(smoke.from[1][0]), at(smoke.from[1][1])]],
      // its lengths are the design's, at two table pixels to a CSS pixel
      scale: ((smoke.scale ?? 1) * k) / 2,
    })),
    vessel: made.vessel ? { ...made.vessel, W, H } : null,
  }
}

/** A plan laid on a table, moved by part of a pixel: work that stops every
 *  few rows. */
export function* tableOf(plan: Plan, dx = 0, dy = 0): Spread<Table> {
  const table = new Table(plan.W, plan.H, plan.S, plan.light.cut !== 'sheet' && plan.light.cut !== 'whole')
  yield* table.papered(plan.D, { colour: plan.sheet, deep: plan.deep })
  for (const cast of plan.casts) yield* table.casted(cast.x + dx, cast.y + dy, cast.reach, cast.fn)
  for (const [thing, x, y, how] of plan.lay) yield* table.laid(thing, x + dx, y + dy, how)
  if (plan.veil) yield* table.shaded(plan.veil)
  return table
}
