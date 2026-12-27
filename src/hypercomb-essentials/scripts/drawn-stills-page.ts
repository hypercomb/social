// hypercomb-essentials/scripts/drawn-stills-page.ts
//
// THE PAGE THE STILLS ARE BAKED ON. Bundled and opened by drawn-stills.ts in
// a headless browser on this machine; it is never shipped. It draws one
// answer's picture with the drawing room's own code (the same composers and
// the same window the journal paints with) and hands back the bytes.
//
// THE LEAVES ARE THE ONES THE PACKAGE SHIPS (parts/leaf/sets), read by the
// drawing room's own opener (leaf-maps.ts): the same files, cut and opened
// the same way, as the journal paints the chosen answer from. The driver
// serves the package's source folder at /shipped, and a shipped file's name
// is its path under it. A still is therefore the picture the journal would
// draw, and a leaf changed in the set is changed in the stills by baking.

import { seedOf } from '../src/revolucionstyle.com/decor/kit/parts/drawn/chance.js'
import { leafNeeded, planOf, tableOf, type PlanAsk } from '../src/revolucionstyle.com/decor/kit/parts/drawn/compose.js'
import { BAKED, LIVE, SHIPPED_VESSELS, painted, type PaintHow } from '../src/revolucionstyle.com/decor/kit/parts/drawn/drawn-paint.js'
import { PICTURE_FILES } from '../src/revolucionstyle.com/decor/kit/parts/drawn/drawn-pictures.js'
import { OpenedLeaves, liveLeafMapReads } from '../src/revolucionstyle.com/decor/kit/parts/drawn/leaf-maps.js'
import type { OpenedLeaf } from '../src/revolucionstyle.com/decor/kit/parts/drawn/roll.js'
import { leafOf, readLeafSet } from '../src/revolucionstyle.com/decor/kit/parts/leaf/leaf-set.js'
import LEAF_RECORD from '../src/revolucionstyle.com/decor/kit/parts/leaf/leaf-set.json' with { type: 'json' }
import { PictureRows } from '../src/revolucionstyle.com/decor/kit/parts/drawn/rows.js'
import { openWindow, type DrawnWindow } from '../src/revolucionstyle.com/decor/kit/parts/drawn/window.js'
import type { Spread } from '../src/revolucionstyle.com/decor/kit/spread.js'

const ROWS = new Map<string, PictureRows>()
for (const file of PICTURE_FILES) {
  const rows = new PictureRows(file)
  ROWS.set(rows.word, rows)
}

/** The set the package ships, every file taken as shipped: here a file is asked for by its name. */
const SET = readLeafSet(LEAF_RECORD, name => name)
/** The drawing room's own opener, its files read from the package's source folder. */
const LEAVES = new OpenedLeaves({
  read: async name => {
    const answer = await fetch(`/shipped/${name}`)
    return answer.ok ? answer.blob() : null
  },
  texels: liveLeafMapReads.texels,
})

/** A leaf of the shipped set by its id, opened `wide` texels round. */
const leafNamed = async (id: string, wide: number): Promise<OpenedLeaf> => {
  const leaf = leafOf(SET, id)
  const opened = leaf ? await LEAVES.open(leaf, wide) : null
  if (!opened) throw new Error(`the shipped set has no leaf ${id}, or its maps are not to be had`)
  return opened
}

/** A still's alpha is kept in steps of this many of 255, where the driver says no other. */
const ALPHA_STEP = 4

/** Give the page a turn: the browser answers what the GPU has done only between turns. */
const turn = (): Promise<void> => new Promise(done => {
  const pipe = new MessageChannel()
  pipe.port1.onmessage = () => { pipe.port1.close(); done() }
  pipe.port2.postMessage(0)
})

/** Work done to its end, the page given a turn whenever the window waits on the GPU. */
async function done<T>(work: Spread<T>, window: DrawnWindow | null): Promise<T> {
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
    if (window?.waiting()) await turn()
  }
}

let lent: DrawnWindow | null = null
const windowNow = (): DrawnWindow | null => (lent && !lent.lost() ? lent : (lent = openWindow()))

export interface Baked {
  readonly bytes: string
  readonly width: number
  readonly height: number
  readonly ms: number
  /** How finely it was encoded, 0..1. */
  readonly quality: number
}

/** The leaf the driver says a still wears, by its id in the shipped set.
 *  Null: the one its rows say (`leafNeeded`). */
export interface BakeLeaf {
  readonly name: string
}

async function drawn(word: string, id: string, scale: number, leaf: BakeLeaf | null, how: PaintHow, seed?: number, dark = false) {
  const rows = ROWS.get(word)
  if (!rows) throw new Error(`no rows for ${word}`)
  const ask: PlanAsk = { id, seed: seed ?? seedOf(`${word}/${id}`), width: Math.round(rows.room[0] * scale), height: Math.round(rows.room[1] * scale), dark }
  const needs = leafNeeded(rows, ask)
  if (needs === null) throw new Error(`no picture for ${word}/${id}`)
  const worn = needs ? await leafNamed(leaf?.name || needs, how === LIVE ? 256 : 1024) : null
  const plan = planOf(rows, ask, { leaf: () => worn }, SHIPPED_VESSELS)
  if (!plan) throw new Error(`no plan for ${word}/${id}`)
  const began = performance.now()
  const window = plan.lay.length ? windowNow() : null
  const made = await done(painted(plan, window, how), window)
  if (!made) throw new Error(`this machine could not draw ${word}/${id}: it needs WebGL2 with float buffers`)
  return { made, ms: performance.now() - began }
}

/** A still's alpha in fewer steps. A shadow's veil is a slow slope, and a
 *  slope kept to the last of 256 steps is most of a still's weight: its
 *  alpha is stored exactly, grain and all. `step` of 255 between two
 *  levels; a point quite clear or quite solid stays so. */
function fewerSteps(made: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }, step: number): void {
  if (step <= 1) return
  const { width, height } = made.canvas
  const picture = made.ctx.getImageData(0, 0, width, height)
  const data = picture.data
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i]
    if (a === 0 || a === 255) continue
    data[i] = Math.min(255, Math.round(a / step) * step)
  }
  made.ctx.putImageData(picture, 0, 0)
}

const base64 = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

const api = {
  /** Every word and its ids. */
  lists: (): Record<string, { ids: readonly string[]; room: readonly [number, number]; draws: string }> =>
    Object.fromEntries([...ROWS].map(([word, rows]) => [word, { ids: rows.ids(), room: rows.room, draws: rows.draws }])),
  /** One answer's still as webp with alpha: drawn once, then encoded as
   *  finely as `most` bytes allow (the coarsest of `qualities` if none does). */
  async bake(word: string, id: string, scale: number, qualities: readonly number[], most: number, leaf: BakeLeaf | null, step = ALPHA_STEP): Promise<Baked> {
    const { made, ms } = await drawn(word, id, scale, leaf, BAKED)
    fewerSteps(made, step)
    let kept: { blob: Blob; quality: number } | null = null
    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>(done => made.canvas.toBlob(done, 'image/webp', quality))
      if (!blob) throw new Error(`could not encode ${word}/${id}`)
      kept = { blob, quality }
      if (blob.size <= most) break
    }
    if (!kept) throw new Error(`no quality to encode ${word}/${id} at`)
    const baked = { bytes: await base64(kept.blob), width: made.canvas.width, height: made.canvas.height, ms, quality: kept.quality }
    made.canvas.width = made.canvas.height = 0
    return baked
  },
  /** What a still weighs encoded this finely: as it is, laid on paper with
   *  no alpha, and its alpha alone. To see where the bytes go. */
  async weigh(word: string, id: string, scale: number, quality: number, leaf: BakeLeaf | null, step = 1): Promise<{ whole: number; flat: number; alpha: number; seen: string; counts: number[] }> {
    const { made } = await drawn(word, id, scale, leaf, BAKED)
    fewerSteps(made, step)
    const size = async (canvas: HTMLCanvasElement): Promise<number> => (await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', quality)))?.size ?? -1
    const whole = await size(made.canvas)
    const other = document.createElement('canvas')
    other.width = made.canvas.width
    other.height = made.canvas.height
    const ctx = other.getContext('2d')!
    ctx.fillStyle = '#f4f1ea'
    ctx.fillRect(0, 0, other.width, other.height)
    ctx.drawImage(made.canvas, 0, 0)
    const flat = await size(other)
    const data = made.ctx.getImageData(0, 0, other.width, other.height)
    for (let i = 0; i < data.data.length; i += 4) data.data[i] = data.data[i + 1] = data.data[i + 2] = 0
    ctx.clearRect(0, 0, other.width, other.height)
    ctx.putImageData(data, 0, 0)
    const alpha = await size(other)
    const counts = [0, 0, 0, 0, 0, 0]
    for (let i = 3; i < data.data.length; i += 4) { const a = data.data[i]; counts[a === 0 ? 0 : a < 16 ? 1 : a < 128 ? 2 : a < 240 ? 3 : a < 255 ? 4 : 5]++ }
    // the alpha alone, as white on black, to look at
    for (let i = 0; i < data.data.length; i += 4) { data.data[i] = data.data[i + 1] = data.data[i + 2] = data.data[i + 3]; data.data[i + 3] = 255 }
    ctx.putImageData(data, 0, 0)
    return { whole, flat, alpha, seen: other.toDataURL('image/png'), counts }
  },
  /** What one live picture costs done in one go, milliseconds: the least of
   *  `times`. (The journal never does it in one go: see `steps`.) */
  async cost(word: string, id: string, scale: number, leaf: BakeLeaf | null, times = 3): Promise<number> {
    let least = Infinity
    for (let i = 0; i < times + 1; i++) {
      const { made, ms } = await drawn(word, id, scale, leaf, LIVE, 4242 + i)
      made.canvas.width = made.canvas.height = 0
      // the first builds the shaders: it is not a picture's cost
      if (i) least = Math.min(least, ms)
    }
    return least
  },
  /** One live picture taken a step at a time: how many steps, how long the
   *  longest were and which they were, and the whole. `fresh`: on a window
   *  just opened, so its shaders are built inside the measure. */
  async steps(word: string, id: string, scale: number, leaf: BakeLeaf | null, fresh = false): Promise<{ steps: number; turns: number; busy: number; whole: number; longest: { at: number; ms: number }[] }> {
    const rows = ROWS.get(word)
    if (!rows) throw new Error(`no rows for ${word}`)
    const ask: PlanAsk = { id, seed: 99, width: Math.round(rows.room[0] * scale), height: Math.round(rows.room[1] * scale) }
    const needs = leafNeeded(rows, ask)
    const worn = needs ? await leafNamed(leaf?.name || needs, 256) : null
    const plan = planOf(rows, ask, { leaf: () => worn }, SHIPPED_VESSELS)
    if (!plan) throw new Error(`no plan for ${word}/${id}`)
    if (fresh) { lent?.close(); lent = null }
    // the laying alone, to tell its steps from the lighting's
    const laying = tableOf(plan)
    let laid = 0
    let longestLaid = 0
    for (;;) { const before = performance.now(); const step = laying.next(); longestLaid = Math.max(longestLaid, performance.now() - before); if (step.done) break; laid++ }
    console.log(word, id, 'laying alone:', laid, 'steps, longest', longestLaid.toFixed(2), 'ms')
    const all: { at: number; ms: number }[] = []
    const began = performance.now()
    const window = windowNow()
    const work = painted(plan, window, LIVE)
    let turns = 0
    let busy = 0
    for (let at = 0; ; at++) {
      const before = performance.now()
      const step = work.next()
      all.push({ at, ms: Math.round((performance.now() - before) * 100) / 100 })
      busy += performance.now() - before
      if (step.done) break
      // as the journal spends it: when the window waits, nothing more until the next frame
      if (window?.waiting()) { turns++; await new Promise(next => requestAnimationFrame(next)) }
    }
    return { steps: all.length, turns, busy: Math.round(busy), whole: Math.round(performance.now() - began), longest: all.sort((a, b) => b.ms - a.ms).slice(0, 8) }
  },
  /** The bytes of one live picture, as a data URL: the same ask, the same bytes. */
  async live(word: string, id: string, scale: number, leaf: BakeLeaf | null, seed: number): Promise<string> {
    const { made } = await drawn(word, id, scale, leaf, LIVE, seed)
    const url = made.canvas.toDataURL('image/png')
    made.canvas.width = made.canvas.height = 0
    return url
  },
}

export type DrawnStillsPage = typeof api
;(globalThis as unknown as { drawnStills: DrawnStillsPage }).drawnStills = api
