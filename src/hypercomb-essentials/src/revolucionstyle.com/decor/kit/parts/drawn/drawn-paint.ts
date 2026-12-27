// revolucionstyle.com/decor/kit/parts/drawn/drawn-paint.ts
//
// THE PAINTER: a plan (compose.ts) lit by the window (window.ts) onto a
// canvas. Everything that draws is reached from here, and this file is
// reached only by `import()` from drawn-pictures.ts: THE DRAWING LOADS WITH
// THE FIRST PICTURE ASKED FOR, never at start.
//
// LIVE AND BAKED. A picture painted while somebody looks is one shot of 24
// passes, spent a few milliseconds a frame (`LIVE`). A still is four shots
// of 64, drawn where nobody waits (`BAKED`), and only a still holds a
// traced vessel (vessel.ts: a second or more a glass).

import { lendWindow, lentWindowWaits, taken, type DrawnWindow } from './window.js'
import { leafNeeded, planOf, tableOf, type Leaves, type Plan, type PlanAsk, type Vessels } from './compose.js'
import { OpenedLeaves } from './leaf-maps.js'
import { smoked, smokeBytes } from './smoke.js'
import { vessel } from './vessel.js'
import type { OpenedLeaf } from './roll.js'
import type { PictureRows } from './rows.js'
import type { PaintCanvas } from '../../canvas-texture.js'
import type { Spread } from '../../spread.js'
import VESSELS from './vessels.json' with { type: 'json' }

/** How a picture is drawn: how many shots of how many passes, and whether
 *  a vessel is traced. */
export interface PaintHow {
  readonly shots: number
  readonly passes: number
  readonly traced: boolean
  /** Passes of a traced vessel. */
  readonly poured: number
}

export const LIVE: PaintHow = { shots: 1, passes: 24, traced: false, poured: 0 }
export const BAKED: PaintHow = { shots: 4, passes: 64, traced: true, poured: 1600 }

/** The vessels as shipped. */
export const SHIPPED_VESSELS = (VESSELS as unknown as { readonly vessels: Vessels }).vessels

/** A canvas nothing was painted on: what a painter answers where it cannot
 *  paint, so whoever asked keeps what it shows. */
export function nothingPainted(): PaintCanvas {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 0
  return { canvas, ctx: canvas.getContext('2d') as CanvasRenderingContext2D }
}

/** A plan, painted: work that can be put down. Null where it cannot be:
 *  the window is gone, or the plan holds a vessel and `how` does not trace. */
export function* painted(plan: Plan, window: DrawnWindow | null, how: PaintHow = LIVE): Spread<PaintCanvas | null> {
  if (plan.vessel && !how.traced) return null
  const canvas = document.createElement('canvas')
  canvas.width = plan.W
  canvas.height = plan.H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  if (plan.lay.length) {
    if (!window) return null
    const lit = yield* taken(window, canvas, (dx, dy) => tableOf(plan, dx, dy), { ...plan.light, shots: how.shots, passes: how.passes })
    if (!lit) return null
  }
  if (plan.smokes.length) {
    const sum = new Float32Array(plan.W * plan.H)
    for (const one of plan.smokes) {
      const thick = yield* smoked(plan.W, plan.H, one)
      for (let y = 0; y < plan.H; y++) {
        if (y % 24 === 23) yield
        for (let i = y * plan.W; i < (y + 1) * plan.W; i++) sum[i] = 1 - (1 - sum[i]) * (1 - thick[i] * one.weight)
      }
      yield
    }
    const over = document.createElement('canvas')
    over.width = plan.W
    over.height = plan.H
    const brush = over.getContext('2d')
    if (brush) {
      // a band of lines a step
      const band = 24
      for (let y = 0; y < plan.H; y += band) {
        const high = Math.min(band, plan.H - y)
        const picture = brush.createImageData(plan.W, high)
        picture.data.set(smokeBytes(plan.W, high, sum.subarray(y * plan.W, (y + high) * plan.W), plan.smokes[0]))
        brush.putImageData(picture, 0, y)
        yield
      }
      // smoke lies only where the picture is: it fades out with the sheet's border
      ctx.globalCompositeOperation = 'source-atop'
      ctx.drawImage(over, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
    }
    over.width = over.height = 0
  }
  if (plan.vessel) {
    const glass = vessel({ ...plan.vessel, passes: how.poured })
    if (!glass) return plan.lay.length ? { canvas, ctx } : null
    ctx.drawImage(glass, 0, 0)
    glass.width = glass.height = 0
  }
  return { canvas, ctx }
}

/** What drawn-pictures.ts needs of the drawing, once it is loaded. */
/** How many times a picture asks after the one being painted before it gives up. */
const IN_LINE = 900

export class DrawnPainter {
  readonly #leaves: OpenedLeaves
  readonly #opened = new Map<string, OpenedLeaf>()
  #held: { readonly window: DrawnWindow; giveBack(): void } | null = null
  #holders = 0
  #painting = false

  constructor(leaves: OpenedLeaves = new OpenedLeaves()) {
    this.#leaves = leaves
  }

  /** Open what an ask's picture needs. True when `paint` will paint it:
   *  false for an answer with no picture, one whose leaf is not to be had,
   *  one that is only ever shipped drawn, or a machine that cannot light. */
  async ready(rows: PictureRows, ask: PlanAsk): Promise<boolean> {
    const needs = leafNeeded(rows, ask)
    if (needs === null) return false
    if (needs && !this.#opened.has(needs)) {
      const leaf = await this.#leaves.byId(needs)
      if (!leaf) return false
      this.#opened.set(needs, leaf)
      // the opened few are kept by leaf-maps; here only their names, as long
      while (this.#opened.size > 3) {
        const oldest = this.#opened.keys().next().value
        if (oldest === undefined) break
        this.#opened.delete(oldest)
      }
    }
    const plan = planOf(rows, ask, this.leaves, SHIPPED_VESSELS)
    return !!plan && !plan.vessel
  }

  /** The leaves opened so far. */
  readonly leaves: Leaves = { leaf: id => this.#opened.get(id) ?? null };

  /** Paint an ask's own picture. A canvas of no size where it cannot. */
  *paint(rows: PictureRows, ask: PlanAsk): Spread<PaintCanvas> {
    const plan = planOf(rows, ask, this.leaves, SHIPPED_VESSELS)
    if (!plan || plan.vessel) return nothingPainted()
    yield
    // one window, one picture at a time: whoever came first is let finish.
    // One that never ends (dropped half way and never closed) is not waited
    // for for ever: this picture is then not painted, and its still stays.
    for (let asked = 0; this.#painting; asked++) {
      if (asked >= IN_LINE) return nothingPainted()
      yield
    }
    const lent = lendWindow()
    if (!lent) return nothingPainted()
    this.#painting = true
    try {
      return (yield* painted(plan, lent.window, LIVE)) ?? nothingPainted()
    } finally {
      this.#painting = false
      lent.giveBack()
    }
  }

  /** True while a painting waits on the GPU, or on another painting: a step
   *  now would do nothing (window.ts `DrawnWindow.waiting`). */
  waiting(): boolean {
    return lentWindowWaits()
  }

  /** Keep the window open between pictures; the answer gives it back. */
  hold(): () => void {
    if (this.#holders++ === 0) this.#held = lendWindow()
    let given = false
    return () => {
      if (given) return
      given = true
      if (--this.#holders === 0) {
        this.#held?.giveBack()
        this.#held = null
        this.#opened.clear()
        this.#leaves.clear()
      }
    }
  }
}
