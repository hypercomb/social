// revolucionstyle.com/decor/look/finish/finish.ts
//
// THE TOP TIER'S FINISH (plan 9.4 W3-04; art direction section 5: only what
// the renderer supports, detected as it runs, with a plain fallback).
//
// WHAT IT IS. One thing laid over a room after the room is drawn: contact
// occlusion. Where two surfaces of the room meet (a pen in its tray, a tool
// on the box's lining, the sheet under its roller) the crease is shaded a
// little, read from the depth the room already drew. A painted contact
// shadow (look/light.ts) seats an object on the ground behind it; this
// seats the parts of the room on each other, which no painted mask can.
//
// IT ONLY ADDS. The finish runs on the developed picture
// (`afterToneMapping`), the one the lower tiers show as it is. So the room
// under it is the same room, and letting the finish go leaves exactly the
// plain room. Nothing here runs before the tone curve. An effect there makes
// the library draw the whole room as light and develop it afterwards, which
// blends every painted shadow and the smoke another way: measured on the
// full desk at 1440x900 with an effect that does nothing, 1.4% of the frame
// moved and painted shadows came out up to 0.44 lighter. That is another
// room, not a finish. It is also the one place a float colour buffer is
// needed, and the one place a glint can be told from paper, so bloom is left
// out and the finish asks nothing optional of the device. The library's
// other effects are left out for what they cost the page: edge smoothing
// softens the handwriting on a canvas the top tier already multisamples, a
// tint darkens, a tilt blur and a motion blur take the words.
//
// IT NEVER DARKENS THE ROOM. Occlusion multiplies, so it cannot lighten, and
// how far it may go is stated (`finishFloor`): a wholly shut-in point keeps
// that share of what it showed. It reaches only what the room drew with
// depth; the ground a setting paints behind the canvas is not touched.
//
// DETECTED AS IT RUNS, PLAIN OTHERWISE. Three things decide, in this order:
//   the tier:   below the top tier nothing is asked of anything, not even
//               the extended library;
//   the page:   the extended library (`@pixi/3d/extras`) is lent, or loaded
//               here lazily, and what it makes must be a post effect OF THE
//               3D LIBRARY THE ROOM IS DRAWN WITH. A second copy of the
//               library fails the view's own check on its first frame, and
//               that throw would be the stage's;
//   the frames: with the finish on, the frames are watched (`FINISH_WATCH`).
//               A device that does not hold them loses the finish for as
//               long as this stage stands. It does not come back, so nothing
//               flickers.
// In each case the room is drawn as the tier below draws it.
//
// HOW IT IS LAID. A stage makes every room (the one on show, the one after a
// lost context, the one a still is taken in) with its setting's rig
// (stage/decor-stage.ts `DecorStageRig.view`). `rig()` gives that rig back
// with its rooms dressed, so the three cannot come to differ and the stage is
// not touched. The types are structural, as look/light.ts's are: the look
// does not import the stage.

import type * as P from '@pixi/3d'
import { TIERS, type Tier } from '../journal-look.js'

type Pixi3D = typeof import('@pixi/3d')

/** What of the extended library the finish is made with. */
export type FinishExtras = Pick<typeof import('@pixi/3d/extras'), 'SsaoEffect'>

/** The one tier the finish is on at: the top one. */
export const FINISH_TIER: Tier = TIERS[TIERS.length - 1]

/**
 * The contact occlusion. Lengths are in the stage's world unit, a 128th of a
 * metre. It looks seven millimetres around a point, and counts what stands
 * between one millimetre and a centimetre and a half nearer than it: so the
 * box's wall shades its lining and a thing held up over the desk shades
 * nothing, and the shallow hollow a glint sits in on turned brass keeps its
 * glint (nine tenths of it; with no such gap it kept less). Worked at one
 * texel a CSS pixel whatever the screen's density, from the depth alone:
 * asking the room for its normals would turn the canvas's multisampling off
 * on WebGL.
 */
export const FINISH_OCCLUSION = Object.freeze({
  stage: 'afterToneMapping',
  radius: 0.9,
  maxDistance: 2,
  bias: 0.12,
  intensity: 0.7,
  power: 1,
  samples: 12,
  resolution: 1,
  sceneNormals: false,
} as const)

/**
 * The share of what it showed that a wholly shut-in point keeps: the
 * library darkens by `(1 - occluded * intensity) ^ power`, and a point is
 * never more than wholly occluded.
 */
export const finishFloor = (occlusion: { readonly intensity: number; readonly power: number } = FINISH_OCCLUSION): number =>
  Math.max(0, 1 - occlusion.intensity) ** occlusion.power

/** How the frames are watched while the finish is on, in milliseconds. */
export interface FinishWatch {
  /** Frames passed over after the finish comes on: its shaders are made on the first of them. */
  readonly settle: number
  /** How much of drawn frames is judged at a time. */
  readonly span: number
  /** What the middle frame of a span may take. Longer, and the finish is let go. */
  readonly budget: number
  /** A gap this long is a pause (a hidden tab, a still being taken), not a frame. */
  readonly pause: number
}

/** The watch. The budget is the frame the rubric's bench allows 95 in 100
 *  to take (V12), so a 50 Hz screen holds it and a device drawing every
 *  other refresh of a 60 Hz one does not. */
export const FINISH_WATCH: FinishWatch = Object.freeze({ settle: 600, span: 2000, budget: 22, pause: 1000 })

/** Whether a run of frame gaps holds its frames: the middle gap is within the budget. */
export function holdsFrames(gaps: readonly number[], budget: number): boolean {
  if (!gaps.length) return true
  const ordered = [...gaps].sort((a, b) => a - b)
  return ordered[Math.floor(ordered.length / 2)] <= budget
}

/**
 * Where a finish stands: `waiting` for the extended library, `on`, or plain
 * and why. The `tier` is below the top; the page lends no `extras` that
 * build on the room's 3D library; the device did not hold its `frames`; or
 * the finish was let go (`gone`).
 */
export type FinishState = 'waiting' | 'on' | 'tier' | 'extras' | 'frames' | 'gone'

export interface FinishOptions {
  /** The 3D library the rooms are drawn with. */
  readonly p3d: Pick<Pixi3D, 'PostEffect'>
  /** The tier the stage draws at. Left out, the top tier, as the stage reads it. */
  readonly tier?: Tier
  /** Lends the extended library: asked once, and only at the top tier. It
   *  may answer nothing and may fail; the room is then plain. Left out, the
   *  library is loaded here, lazily. Either way, loading it makes Pixi ask
   *  once whether it may eval (the particle spawner's question:
   *  presentation/tiles/pixi3d-no-eval.ts). On a page that may not, that is
   *  one refused string, caught inside Pixi; nothing of the finish evals. */
  readonly extras?: () => Promise<FinishExtras | undefined>
  /** Whether the frames are watched (`Finish.watching`). Left out, they are. */
  readonly watch?: boolean
  /** The clock, in milliseconds. Left out, the page's. */
  readonly now?: () => number
}

/** A stage's rig, as far as the finish reads it (stage/decor-stage.ts `DecorStageRig` is one). */
export interface FinishRig<Lit, Canvas> {
  canvas(lit: Lit): Canvas
  view(lit: Lit): P.View3D
  lamps(lit: Lit, view: P.View3D): void
}

/** What of a stage's setup the finish reads (stage/decor-stage.ts `DecorStageSetup` is one). */
export interface FinishSetup {
  readonly p3d: FinishOptions['p3d']
  readonly tier?: Tier
  readonly rig: FinishRig<never, unknown>
}

const finishes = new WeakMap<object, Finish>()

/** The finish a rig's rooms are dressed with; null for a rig no finish dressed. */
export const finishOf = (rig: object): Finish | null => finishes.get(rig) ?? null

/**
 * One stage's finish. It tells of every change of `state` with a `change`
 * event, and `settled` answers once it is known whether the page lends what
 * the finish is made with.
 */
export class Finish extends EventTarget {
  /** Where the finish stood once it stopped waiting. Never rejects. */
  readonly settled: Promise<FinishState>
  #state: FinishState
  /** The one pass, shared by every room this finish dresses. */
  #pass: P.Pass3D | null = null
  /** The rooms dressed while the extended library was waited for. */
  readonly #waiting = new Set<P.View3D>()
  /** Every room dressed, so one dressed twice is heard once. */
  readonly #dressed = new WeakSet<P.View3D>()
  readonly #now: () => number
  #watching: boolean
  /** When the last frame was heard; no number before the first, and after a pause in the watch. */
  #heard = NaN
  #settled = 0
  #gaps: number[] = []
  #span = 0

  constructor(options: FinishOptions) {
    super()
    this.#now = options.now ?? (() => performance.now())
    this.#watching = options.watch !== false
    if ((options.tier ?? FINISH_TIER) !== FINISH_TIER) {
      this.#state = 'tier'
      this.settled = Promise.resolve(this.#state)
      return
    }
    this.#state = 'waiting'
    const lend = options.extras ?? (() => import('@pixi/3d/extras'))
    this.settled = Promise.resolve().then(() => lend()).then(
      extras => this.#arrive(options.p3d, extras),
      () => this.#arrive(options.p3d, undefined),
    )
  }

  get state(): FinishState {
    return this.#state
  }

  /** Whether the frames are watched. A lane that draws on a software
   *  renderer to take stills says no, and the finish then stays as it is;
   *  the frames such a renderer draws say nothing of a device. */
  get watching(): boolean {
    return this.#watching
  }

  set watching(on: boolean) {
    this.#watching = !!on
    this.#heard = NaN
    this.#gaps = []
    this.#span = 0
  }

  /** A rig whose rooms are dressed: the same canvas and lamps, and every
   *  view it makes handed through `dress`. `finishOf` finds this finish by it. */
  rig<Lit, Canvas>(rig: FinishRig<Lit, Canvas>): FinishRig<Lit, Canvas> {
    const dressed: FinishRig<Lit, Canvas> = {
      canvas: lit => rig.canvas(lit),
      view: lit => this.dress(rig.view(lit)),
      lamps: (lit, view) => rig.lamps(lit, view),
    }
    finishes.set(dressed, this)
    return dressed
  }

  /** Dress a room: the finish is laid over it now if it is on, and when it
   *  comes on if it is waited for; its frames are heard. A plain finish
   *  leaves the view as it came. The same view comes back. */
  dress<View extends P.View3D>(view: View): View {
    if ((this.#state !== 'waiting' && this.#state !== 'on') || this.#dressed.has(view)) return view
    this.#dressed.add(view)
    const heard = view.onRender
    view.onRender = renderer => {
      heard?.call(view, renderer)
      this.#frame()
    }
    if (this.#state === 'on') this.#lay(view)
    else this.#waiting.add(view)
    return view
  }

  /** Let the finish go: it comes off every room, and no room is dressed again. */
  dispose(): void {
    if (this.#state === 'gone') return
    this.#waiting.clear()
    this.#drop('gone')
    this.#pass?.destroy()
    this.#pass = null
  }

  /** The extended library came, or did not. */
  #arrive(p3d: FinishOptions['p3d'], extras: FinishExtras | undefined): FinishState {
    if (this.#state !== 'waiting') return this.#state
    const waiting = [...this.#waiting]
    this.#waiting.clear()
    try {
      const made = extras ? new extras.SsaoEffect({ ...FINISH_OCCLUSION }) : null
      // The view's own test of a post effect, made here, where failing it costs a finish and not a frame.
      if (!(made instanceof p3d.PostEffect)) return this.#become('extras')
      this.#pass = made
      for (const view of waiting) this.#lay(view)
      return this.#become('on')
    } catch (error) {
      console.warn('[finish] the finish could not be made; the room is drawn plain:', error)
      return this.#drop('extras')
    }
  }

  /** The pass, after whatever the rig laid itself. A list is replaced, never edited: the view copies it. */
  #lay(view: P.View3D): void {
    const pass = this.#pass
    if (!pass || view.destroyed || view.passes.includes(pass)) return
    view.passes = [...view.passes, pass]
  }

  /** Plain from here on. A pass that is not enabled is skipped by every view that lists it. */
  #drop(why: FinishState): FinishState {
    if (this.#pass) this.#pass.enabled = false
    return this.#become(why)
  }

  #become(state: FinishState): FinishState {
    if (state === this.#state) return state
    this.#state = state
    this.dispatchEvent(new CustomEvent('change'))
    return state
  }

  /** A dressed room began a frame. */
  #frame(): void {
    if (this.#state !== 'on' || !this.#watching) return
    const now = this.#now()
    const gap = now - this.#heard
    this.#heard = now
    if (!(gap > 0) || gap >= FINISH_WATCH.pause) return
    if (this.#settled < FINISH_WATCH.settle) { this.#settled += gap; return }
    this.#gaps.push(gap)
    this.#span += gap
    if (this.#span < FINISH_WATCH.span) return
    const held = holdsFrames(this.#gaps, FINISH_WATCH.budget)
    this.#gaps = []
    this.#span = 0
    if (!held) this.#drop('frames')
  }
}

/**
 * A stage's setup with the top tier's finish over its rig: what
 * `DecorStage.create` is handed in place of the setup. Below the top tier it
 * is the same rooms, plain. It dresses whichever setting's rig it is handed:
 * measured in the daylight desk and in the evening lounge alike.
 *
 * Hand it the stage's setup only where the page's no-eval Pixi answers
 * `unsafeEvalSupported` itself (false): otherwise the extended library's
 * question at load (see `FinishOptions.extras`) is one refused eval on every
 * top-tier load of a page without 'unsafe-eval'.
 */
export function finishedSetup<Setup extends FinishSetup>(setup: Setup, options: Omit<FinishOptions, 'p3d' | 'tier'> = {}): Setup {
  const finish = new Finish({ ...options, p3d: setup.p3d, tier: setup.tier })
  return { ...setup, rig: finish.rig(setup.rig) }
}
