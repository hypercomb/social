// revolucionstyle.com/decor/stage/decor-stage.ts
//
// THE FRAME a decoration is shown in (CT2 in
// documentation/cigar-journal-master-plan.md, section 6).
//
// It owns the renderer, the camera and where each artifact stands. It knows
// nothing about any artifact's insides (kit/decor.ts): one cigar in a strip
// above a journal entry and a dozen decorations gathered on the whole screen
// are the same stage, given one artifact or many.
//
// THE ROOM IS THE SETTING'S. The stage holds no light, no air, no exposure,
// no tone and no background of its own. It is made IN a setting (kit/decor.ts
// `DecorSettingRecord`: light, ground, exposure, anchors, look) and with that
// setting's RIG (`DecorStageRig`), which makes the view the room is (its tone,
// its exposure, its air), hangs its lamps, and says how the canvas is cleared
// where nothing is drawn. Every colour reaches the rig through the room's look
// (journal-look `lookWith`: the base look with the setting's overrides laid
// over it). What a setting draws of itself (a desk, a rail) stands in every
// room the stage makes and is let go with it.
//
// METRES. The setting's anchors are in metres, and so is everything the stage
// says about the room (stage-room.ts, which also says why the world's own unit
// is a 128th of one). An artifact is placed one of two ways:
//
//   - at a SPOT on the surface: where its middle goes and how wide it is
//     drawn, in CSS pixels. The page is laid out this way (scene/seams/
//     layout.ts), as it always has been;
//   - at an ANCHOR of the setting (`stand`): the place its role has in the
//     room, the n-th of a row, drawn as large as the anchor's room allows.
//
// An artifact nobody placed is given its share of the surface. The camera
// either reads the PAGE (straight on, a reader's distance back: what the
// stage has always been) or is fitted to the ROOM, so that whatever stands at
// an anchor is on the surface whatever its size (`DecorStageFraming`).
//
// THREE TIERS (`STAGE_TIERS`): how many device pixels a CSS pixel is drawn
// with, and whether edges are smoothed. The top tier is what the stage has
// always drawn.
//
// ONE CONTEXT. Pixi's 3D joins a renderer when the renderer is made, so the
// stage makes its own small application and never draws on the hive's: the
// one WebGL context it adds to the page. It asks for no other, not even to
// look whether WebGL is there; a still is drawn on the same one; and when the
// context is lost the stage lets it go before it asks for another.
//
// A LOST CONTEXT is got back. The browser may take the context away (a GPU
// reset, too many contexts on the page). The stage stops drawing, asks for it
// back, and when it is given back, or when it has not been after a moment,
// lets go of everything it made and makes it again on a new surface: every
// artifact as it stood (its spot or its anchor, its words, how it was turned
// and held). A context lost again and again is given up on (`onLost`).
//
// Hands: an artifact that is PORTABLE is carried by a drag and set down on
// whatever it is let go over (`onDrop`), then goes home. Otherwise: drag an
// artifact to turn it, the wheel (or a pinch) over it brings it closer. A
// press that did not drag is handed to the artifact it landed on, and what
// the artifact asks back (kit/decor.ts `DecorAsk`) is passed on.
//
// WHAT IT LENDS (contract version 4, W2-CT). Every artifact it makes is lent
// the renderer it draws with (so nothing asks the browser for a context of
// its own), the props it is shown with, and a scene handle of its own
// (kit/scene.ts): its word and anchor, the tier, the room's look, the
// language, calm, where the header is drawn and how large it is drawn
// itself, the journal's words, and a press's two asks. What only the scene
// can lend (the entry in progress, keeping, content by signature, the level
// and the way in and out) the scene lends through `DecorStageSetup.lend`;
// where it lends none the stage keeps an entry of its own, shared by every
// artifact it makes, its stills included.
//
// CALM. Less motion asked for (`prefers-reduced-motion`, or `calm` set by
// whoever reads that for the scene) is told to every artifact: the cigar's
// smoke holds still. The sway is the stage's own, so the stage holds every
// sway still itself, whether or not an artifact reads calm.
//
// BROUGHT NEARER (`bring`). A sheet drawn too small to write on is brought
// toward the reader while it is written on: the sheet itself, drawn larger
// in front of the room, never a second sheet laid over it. Where it stands
// is unchanged; it goes back when it is let go.
//
// THE NOTICES. What a hand does is said to what it does it to: a pointer
// over an artifact (`hovered`), a drag that carries one and the moment it is
// let go (`carried`). `carried(name, false)` says it for the scene, when a
// writing box a tool asked for closes.
//
// The stage lets go of what it made: every artifact, what the setting drew,
// the application and its context (`dispose`).
//
// A STILL (`debug.frame`) is taken of a SECOND CAST, never of the one on
// show. What stands in the room has lived through whatever frames this
// machine gave it and whatever a hand did to it, and none of that can be run
// again. So the same artifacts are made a second time, stood where the first
// stand in a second room lit by the same rig, handed the same words, stepped
// from their first frame to the time asked for at a fixed sixtieth of a
// second, drawn once, and let go, room and all. The same time asked twice is
// the same picture, byte for byte. The cast on show is never stepped, written
// on or moved for it: its room is only out of sight for the one draw, and the
// surface is drawn back as it was before the still returns. The second cast
// is made with the props each artifact shows NOW (`DecorInstance.showing`,
// else what the stage was told to show), lent the very scene handle the
// first was lent (so what an artifact keeps by its handle, as the header
// keeps the size it was drawn at pixel for pixel, is the one on show's),
// carried as the first is carried and brought as near, so a still shows the
// cigar that was chosen and a seal held over the sheet.

import * as PIXI from 'pixi.js'
import type * as P from '@pixi/3d'
import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { bridgeNoEvalPixi } from '../../../presentation/tiles/pixi3d-no-eval.js'
import { journalWord } from '../../journal/words/journal-words.js'
import { DECOR_CONTRACT_VERSION, decorProps, decorRole } from '../kit/decor.js'
import type {
  DecorAnchorName, DecorArtifact, DecorAsk, DecorContext, DecorInstance, DecorProps, DecorRole, DecorScenery, DecorSetting,
  DecorSettingRecord, DecorSpoken, DecorTier, DecorValue,
} from '../kit/decor.js'
import type { DecorDraft, DecorScene } from '../kit/scene.js'
import { EASE, MOTION, easeAt, lookWith, type Look } from '../look/journal-look.js'
import {
  STAGE_FOV, WORLD_PER_METRE, anchorPoint, anchorWidth, onSurface, pageLens, roomLens,
  type StageBox, type StageLens, type StageStanding,
} from './stage-room.js'
import { leaveFrom, standOn } from './stage-on.js'

type Pixi3D = typeof import('@pixi/3d')

export type DecorStageResult =
  | { ok: true; stage: DecorStage }
  | { ok: false; reason: 'webgl' | 'renderer' }

const PITCH_LIMIT = 1.35
/** A press that travels less than this is a press, not a turn. */
const TAP_REACH = 6
/** The steps in a second that a still is reached by: what a good screen draws. */
const STILL_RATE = 60
/** How long a lost context is waited for before the stage makes a new one. */
const RESTORE_WAIT_MS = 1500
/** A context lost this many times within `LOSS_WINDOW_MS` is given up on. */
const LOSSES_ENDURED = 3
const LOSS_WINDOW_MS = 60_000
/** How the stage's canvas lies over the surface it is made on. */
const CANVAS_STYLE = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab'
/** How far in front of the room a thing brought toward the reader is held
 *  (`bring`), as a part of the camera's distance: in front of anything that
 *  stands at an anchor. */
const BROUGHT_FORWARD = 0.12
/** What the browser answers when less motion is asked for. */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

type MotionList = { readonly matches: boolean; addEventListener?(type: 'change', listener: () => void): void; removeEventListener?(type: 'change', listener: () => void): void }

/** The browser's answer to whether less motion is asked for; null where it
 *  cannot be asked. */
const motionList = (): MotionList | null => {
  try { return typeof matchMedia === 'function' ? matchMedia(REDUCED_MOTION) as MotionList : null } catch { return null }
}

/** The language the hive speaks, as the app keys it, else the page's. */
const currentLocale = (): string | undefined => {
  const said = (globalThis as { ioc?: { get?: <T>(key: string) => T | undefined } }).ioc?.get?.<I18nProvider>(I18N_IOC_KEY)?.locale
  if (typeof said === 'string' && said.trim()) return said
  return (typeof document !== 'undefined' && document.documentElement?.lang) || undefined
}

/** An entry in progress kept by the stage itself, where the scene lends
 *  none: values under words, in the order they were put there. */
function stageDraft(): DecorDraft {
  const held = new Map<string, DecorValue[]>()
  const listeners = new Set<(word: string) => void>()
  const told = (word: string): void => {
    for (const listener of [...listeners]) {
      try { listener(word) } catch (error) { console.warn('[decor-stage] a listener to the entry failed:', error) }
    }
  }
  return {
    read: word => [...(held.get(word) ?? [])],
    add(word, value) {
      const values = held.get(word) ?? []
      if (values.includes(value)) return
      held.set(word, [...values, value])
      told(word)
    },
    remove(word, value) {
      const values = held.get(word) ?? []
      if (!values.includes(value)) return
      held.set(word, values.filter(one => one !== value))
      told(word)
    },
    set(word, values) {
      const unique = values.filter((value, at) => values.indexOf(value) === at)
      const before = held.get(word) ?? []
      if (before.length === unique.length && before.every((value, at) => value === unique[at])) return
      held.set(word, unique)
      told(word)
    },
    watch(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

/** Where an artifact is drawn: its middle, and how wide, in CSS pixels. */
export interface DecorSpot {
  readonly x: number
  readonly y: number
  readonly width: number
}

/** One step of a scene's clock: `seconds` gone since the step before, and
 *  the `time` it lands on. */
export interface DecorStep {
  readonly seconds: number
  readonly time: number
}

/**
 * The steps a still at scene time `at` is reached by: the frame a scene opens
 * on (time 0, no time gone), then a sixtieth of a second at a time, the last
 * step cut short so it lands on `at` exactly. It reads no clock, so the same
 * `at` is always the same steps. A time that is no time (below zero, or not a
 * number) is the opening frame.
 */
export function* stillSteps(at = 0): Generator<DecorStep, void, void> {
  const end = Number.isFinite(at) && at > 0 ? at : 0
  yield { seconds: 0, time: 0 }
  const whole = Math.floor(end * STILL_RATE + 1e-9)
  for (let step = 1; step <= whole; step++) yield { seconds: 1 / STILL_RATE, time: step / STILL_RATE }
  const over = end - whole / STILL_RATE
  if (over > 1e-9) yield { seconds: over, time: end }
}

/** What a harness may ask of a stage. Nothing in the scene calls it. */
export interface DecorStageDebug {
  /**
   * One frame of the scene as it stands at scene time `at` (seconds since its
   * first frame; left out, the first frame), as a PNG data URL of the canvas.
   * It shows the scene as it was arranged (spots, anchors, words, what is
   * held to the front, the props each shows now) and what is held up now
   * (carried, and where to), and never what a hand did before (a turn, a
   * pinch, a press, a carry let go): those are not a matter of the time
   * asked for. The
   * running scene is left as it was: its clock, its artifacts, and what the
   * surface shows.
   */
  frame(at?: number): string
}

// ── what a stage is made in ───────────────────────────────────────────

/** How much a quality tier draws: the most device pixels one CSS pixel is
 *  drawn with, and whether edges are smoothed. */
export interface DecorStageTier {
  readonly resolution: number
  readonly antialias: boolean
}

/** The three tiers (the look's `TIERS`). The top tier is what the stage has
 *  always drawn; a low tier holds its frames on a small, slow device. */
export const STAGE_TIERS: Readonly<Record<DecorTier, DecorStageTier>> = Object.freeze({
  high: Object.freeze({ resolution: 2, antialias: true }),
  mid: Object.freeze({ resolution: 1.5, antialias: true }),
  low: Object.freeze({ resolution: 1, antialias: false }),
})

/** What a rig is handed: the 3D library, the setting, and the room's look
 *  (the base look with the setting's overrides laid over it). */
export interface DecorStageLit {
  readonly lib: Pixi3D
  readonly setting: DecorSettingRecord
  readonly look: Look
}

/**
 * WHAT LIGHTS A ROOM: the setting's side of the stage. Everything that is
 * light, air, exposure, tone or background is made here, from the setting's
 * record, never by the stage.
 */
export interface DecorStageRig {
  /** How the canvas is cleared where nothing is drawn: how much it covers
   *  (0, it is clear and the frame behind it shows) and in which colour. */
  canvas(lit: DecorStageLit): { readonly backgroundAlpha: number; readonly background?: number }
  /** The view a room is: its tone, its exposure and its air. */
  view(lit: DecorStageLit): P.View3D
  /** The lamps, hung in a view whose camera stands. They hang from the view
   *  and go with it. */
  lamps(lit: DecorStageLit, view: P.View3D): void
}

/** The setting a stage stands in: its record, and what it draws of itself
 *  where it draws anything. */
export type DecorStageSetting = DecorSettingRecord & Partial<Pick<DecorSetting, 'make'>>

/** How the camera stands: reading the PAGE (a reader's distance back,
 *  straight on, as the stage always has), or fitted to the ROOM, so that
 *  whatever stands at an anchor is on the surface. */
export type DecorStageFraming = 'page' | 'room'

/** What only the scene can lend an artifact through the stage's handle
 *  (kit/scene.ts), asked once for each artifact the stage makes, by its
 *  word: the entry in progress, keeping, content by signature, how many
 *  presses in it is shown, and the way in and out. What it leaves out the
 *  stage lends as a bare stage has it. */
export type DecorStageLent = Partial<Pick<DecorScene, 'level' | 'draft' | 'keep' | 'resource' | 'enter' | 'back'>>
export type DecorStageLending = (word: string) => DecorStageLent | undefined

/** Everything a stage is made with besides its surface and its artifacts. */
export interface DecorStageSetup {
  /** The 3D library, lent to every artifact. */
  readonly p3d: Pixi3D
  readonly setting: DecorStageSetting
  readonly rig: DecorStageRig
  /** Left out, the top tier. */
  readonly tier?: DecorTier
  /** Left out, the page. */
  readonly framing?: DecorStageFraming
  /** What the scene lends each artifact that the stage cannot. Left out,
   *  the stage keeps an entry of its own and nothing is kept. */
  readonly lend?: DecorStageLending
}

/** Makes the application a stage draws with, on its surface. The stage makes
 *  its own (`openStageApplication`); a spec hands it another. */
export type DecorStageOpener = (host: HTMLElement, setup: DecorStageSetup, look: Look) => Promise<PIXI.Application>

/** Why no application was made: no WebGL 2 to draw with, or a renderer that
 *  would not start. */
export class DecorStageRefusal extends Error {
  constructor(readonly reason: 'webgl' | 'renderer', override readonly cause?: unknown) {
    super(reason === 'webgl' ? 'the 3D stage needs WebGL 2' : 'the 3D stage could not start its renderer')
  }
}

const destroyApplication = (app: PIXI.Application): void => {
  try { app.destroy(true, { children: true }) } catch { /* never initialised, or already gone */ }
}

/** The WebGL version an application draws with; 0 where it is not WebGL. */
const webGLVersion = (app: PIXI.Application): number =>
  (app.renderer as unknown as { context?: { webGLVersion?: number } } | undefined)?.context?.webGLVersion ?? 0

/**
 * The stage's own application: one WebGL 2 context on a new canvas, drawn at
 * the setup's tier and cleared as its rig says. Nothing else is asked of the
 * browser first. One that is not WebGL 2 is let go (and its context with it)
 * and refused as `webgl`.
 */
export const openStageApplication: DecorStageOpener = async (host, setup, look) => {
  const tier = STAGE_TIERS[setup.tier ?? 'high'] ?? STAGE_TIERS.high
  const app = new PIXI.Application()
  try {
    await app.init({
      preference: 'webgl',
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      resolution: Math.min(tier.resolution, window.devicePixelRatio || 1),
      autoDensity: true,
      antialias: tier.antialias,
      ...setup.rig.canvas({ lib: setup.p3d, setting: setup.setting, look }),
      autoStart: false,
      sharedTicker: false,
    })
  } catch (error) {
    destroyApplication(app)
    throw new DecorStageRefusal(typeof WebGL2RenderingContext === 'undefined' ? 'webgl' : 'renderer', error)
  }
  if (webGLVersion(app) !== 2) {
    destroyApplication(app)
    throw new DecorStageRefusal('webgl')
  }
  return app
}

// ── the stage ─────────────────────────────────────────────────────────

/** One artifact standing in the room. */
interface Seated {
  readonly name: string
  /** What it was made from, so it can be made again (a still, a context got
   *  back). */
  readonly artifact: DecorArtifact
  made: DecorInstance
  /** Tips it toward the viewer (pitch), carries its place and size. */
  tilt: P.Container3D
  /** Turns it about its own upright (yaw). */
  turn: P.Container3D
  /** Whether `made` is still to be let go. */
  live: boolean
  /** Where on the surface it was put, if it was put on the surface. */
  spot: DecorSpot | null
  /** Where in the room it stands, if it was stood at an anchor. */
  stand: StageStanding | null
  /** The words it was last handed, and the invitation that still stands. */
  said: { readonly words: string; readonly invitation: string | undefined } | null
  yaw: number
  pitch: number
  toYaw: number
  toPitch: number
  close: number
  toClose: number
  /** Until someone takes hold of it, it sways on its own. */
  touched: boolean
  /** Held facing the front, as while it is written on. */
  still: boolean
  /** How far it has been carried from its spot, in CSS pixels. */
  carry: { x: number; y: number }
  carried: boolean
  /** A pointer is over it (`hovered` was said). */
  hovered: boolean
  /** It was last told it is carried (`carried(true)`), by a hand of the
   *  stage's or for one of the scene's. */
  heldUp: boolean
  /** The props the stage was told to show it with (`set`), every one of
   *  them since it was made; null for none. */
  props: DecorProps | null
  /** What its scene handle tells: who listens to it. */
  told: Told
  /** The scene handle it was lent. A still's second cast is lent the same
   *  handle as the one on show (see `#still`). */
  handle: Handle
  /** Brought toward the reader (`bring`): drawn at `spot`, `amount` of the
   *  way there from where it stands, easing from `from` to `toward` over
   *  `of` seconds, `at` of them gone. Null where it stands as placed. */
  near: Near | null
}

/** One artifact's scene handle, from the stage's side: who is listening for
 *  a change, and the seat it is about, once it is seated. */
interface Told {
  readonly listeners: Set<() => void>
  seat: Seated | null
}

/** A scene handle lent, and whose seat it speaks for now: its own seat's,
 *  or for the length of a still, the second cast's. */
interface Handle {
  readonly scene: DecorScene
  told: Told
}

/** An artifact brought toward the reader (`bring`). */
interface Near {
  spot: DecorSpot
  amount: number
  from: number
  toward: number
  at: number
  of: number
}

/** A room the stage made: the view, and what the setting drew in it. */
interface Room {
  readonly view: P.View3D
  readonly scenery: DecorScenery | null
}

export class DecorStage {
  readonly #host: HTMLElement
  readonly #setup: DecorStageSetup
  readonly #setting: DecorStageSetting
  readonly #rig: DecorStageRig
  readonly #look: Look
  readonly #tier: DecorTier
  readonly #framing: DecorStageFraming
  readonly #open: DecorStageOpener
  readonly #lib: Pixi3D
  /** What the scene lends each artifact, where it lends anything. */
  readonly #lend: DecorStageLending | undefined
  /** The entry in progress where the scene lends none: one for the stage,
   *  read by every artifact it makes, its stills' included. */
  readonly #draft: DecorDraft = stageDraft()
  readonly #seated: Seated[] = []
  readonly #observer: ResizeObserver | null
  #app: PIXI.Application
  #canvas: HTMLCanvasElement
  #room: Room

  /** What an artifact asked for when pressed. */
  onAsk: ((name: string, ask: DecorAsk) => void) | null = null
  /** A carried artifact was let go: over which artifact (if any), and where
   *  on the surface. */
  onDrop: ((carried: string, onto: string | null, at: { x: number; y: number }) => void) | null = null
  /** The context was lost too often to be got back. The stage has let go of
   *  everything by the time this is called. */
  onLost: (() => void) | null = null

  /** For a harness that takes stills. Nothing in the scene calls it. */
  readonly debug: DecorStageDebug = { frame: (at = 0) => this.#still(at) }

  #pointers = new Map<number, { x: number; y: number }>()
  #press: { x: number; y: number; moved: boolean } | null = null
  #held: Seated | null = null
  #pinch = 0
  /** The artifact a pointer with no button down is over. */
  #hovering: Seated | null = null

  /** Less motion is asked for; told to every artifact. */
  #calm = false
  readonly #motion: MotionList | null = motionList()
  /** The language the handle says, as it was when last told. */
  #locale: string | undefined = currentLocale()
  #language: MutationObserver | null = null

  #raf = 0
  #last = 0
  #time = 0
  /** Whether the scene has drawn a frame of its own yet. */
  #drawn = false
  #disposed = false
  /** The context is lost: nothing is drawn until it is got back. */
  #dark = false
  #recovering = false
  /** Whether the application on hand is still to be let go. */
  #holding = false
  #waiting: ReturnType<typeof setTimeout> | undefined
  /** When the context was lost lately. */
  #losses: number[] = []

  /**
   * Make a stage on `host` and stand `artifacts` in it. Answers why not where
   * the browser cannot draw it: no WebGL 2 (`webgl`), or a renderer that
   * would not start (`renderer`).
   */
  static async create(
    setup: DecorStageSetup,
    host: HTMLElement,
    artifacts: readonly DecorArtifact[],
    open: DecorStageOpener = openStageApplication,
  ): Promise<DecorStageResult> {
    // A Pixi that may not eval needs the 3D package's uniform parsers handed
    // to it as functions before the first draw (pixi3d-no-eval.ts).
    if (bridgeNoEvalPixi(PIXI) === 'unknown-parser') return { ok: false, reason: 'renderer' }
    let app: PIXI.Application
    try {
      app = await open(host, setup, lookWith(setup.setting.look))
    } catch (error) {
      const reason = error instanceof DecorStageRefusal ? error.reason : 'renderer'
      console.warn('[decor-stage] the 3D stage could not be made:', error instanceof DecorStageRefusal ? error.cause ?? error.message : error)
      return { ok: false, reason }
    }
    try {
      return { ok: true, stage: new DecorStage(setup, host, app, artifacts, open) }
    } catch (error) {
      console.warn('[decor-stage] the 3D stage could not be made:', error)
      destroyApplication(app)
      return { ok: false, reason: 'renderer' }
    }
  }

  constructor(
    setup: DecorStageSetup,
    host: HTMLElement,
    app: PIXI.Application,
    artifacts: readonly DecorArtifact[],
    open: DecorStageOpener = openStageApplication,
  ) {
    this.#host = host
    this.#setup = setup
    this.#setting = setup.setting
    this.#rig = setup.rig
    this.#look = lookWith(setup.setting.look)
    this.#tier = setup.tier ?? 'high'
    this.#framing = setup.framing ?? 'page'
    this.#open = open
    this.#lib = setup.p3d
    this.#lend = setup.lend
    this.#calm = !!this.#motion?.matches
    this.#app = app
    this.#canvas = app.canvas
    this.#install(app)
    // Told before anything is made, so every artifact is made calm or not,
    // and in the language it will be read in.
    this.#motion?.addEventListener?.('change', this.#motionChanged)
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
      this.#language = new MutationObserver(() => this.#languageChanged())
      this.#language.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
    }

    try {
      this.#room = this.#makeRoom()
      for (const artifact of artifacts) {
        const seat = this.#seat(artifact, this.#room.view)
        if (seat) this.#seated.push(seat)
      }
    } catch (error) {
      // A room that cannot be made lets go of what it had, so the one who
      // asked for it has nothing to clear up but the error.
      this.#disposed = true
      this.#unseat(this.#seated)
      this.#unhear()
      this.#letGo()
      throw error
    }

    document.addEventListener('visibilitychange', this.#visibility)
    this.#observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#resize()) : null
    this.#observer?.observe(host)
    this.#resize()
    this.#raf = requestAnimationFrame(this.#frame)
    standOn(host, this)
  }

  /** Less motion is asked for: the smoke and every sway hold still. It
   *  follows the browser's `prefers-reduced-motion` until it is set, and
   *  every artifact is told (its handle's `calm`, `watch`). */
  get calm(): boolean {
    return this.#calm
  }

  set calm(on: boolean) {
    const calm = !!on
    if (calm === this.#calm) return
    this.#calm = calm
    this.#tellAll()
  }

  /** How many artifacts came up. A frame with none should not stay open. */
  get count(): number {
    return this.#seated.length
  }

  /** The artifacts that came up, by the word each is asked for. */
  get names(): string[] {
    return this.#seated.map(seat => seat.name)
  }

  /** The setting the stage stands in. */
  get setting(): DecorStageSetting {
    return this.#setting
  }

  /** The room's look: the base look with the setting's overrides laid over it. */
  get look(): Look {
    return this.#look
  }

  /** How much the stage draws. */
  get tier(): DecorTier {
    return this.#tier
  }

  /** Whether the camera reads the page or is fitted to the room. */
  get framing(): DecorStageFraming {
    return this.#framing
  }

  /** The room an artifact takes, so a spot can be cut to its shape. */
  shape(name: string): { x: number; y: number; z: number } | null {
    const made = this.#named(name)?.made
    return made ? { ...made.extent } : null
  }

  /** Whether an artifact is one that is carried about. */
  portable(name: string): boolean {
    return !!this.#named(name)?.made.portable
  }

  /** Where on itself an artifact is written, as a part of its extent. */
  page(name: string): DecorInstance['page'] | null {
    return this.#named(name)?.made.page ?? null
  }

  /** Give an artifact its spot: where its middle goes on the surface and how
   *  wide it is drawn, in CSS pixels. */
  spot(name: string, spot: DecorSpot): void {
    const seat = this.#named(name)
    if (!seat) return
    seat.spot = { x: spot.x, y: spot.y, width: Math.max(1, spot.width) }
    seat.stand = null
  }

  /** Stand an artifact at an anchor of the setting: the `index`th of its row
   *  there, as large as the anchor's room allows. An anchor the setting does
   *  not have leaves it where it was. */
  stand(name: string, anchor: DecorAnchorName, index = 0): void {
    const seat = this.#named(name)
    if (!seat || !this.#setting.anchors[anchor]) return
    const was = this.#anchorOf(seat)
    seat.stand = { anchor, index: Math.max(0, Math.floor(index)) }
    seat.spot = null
    // Its handle says where it stands: told when that is somewhere else.
    if (anchor !== was) this.#tell(seat.told)
  }

  /** Where an artifact is drawn on the surface now, as a spot: the one it was
   *  given, or where its anchor falls. Null for one nobody placed. */
  spotOf(name: string): DecorSpot | null {
    const seat = this.#named(name)
    return seat ? this.#spotOf(seat, this.#lens(this.#seated)) : null
  }

  /** Where each artifact would be drawn on the surface, as a spot, were it
   *  stood as given (and everything else stood nowhere): what a layout lays
   *  a writing box or a name beside before it stands them. */
  foresee(standings: ReadonlyMap<string, StageStanding>): Map<string, DecorSpot> {
    const stood: { seat: Seated; stand: StageStanding }[] = []
    for (const [name, stand] of standings) {
      const seat = this.#named(name)
      if (seat && this.#setting.anchors[stand.anchor]) stood.push({ seat, stand })
    }
    const lens = this.#framing === 'room'
      ? roomLens(stood.map(({ seat, stand }) => this.#boxAt(seat, stand)), this.#surface())
      : pageLens(this.#surface().height)
    return new Map(stood.map(({ seat, stand }) => [seat.name, this.#projected(seat, stand, lens)]))
  }

  /** Hand an artifact its words. */
  write(name: string, words: string, invitation?: string): void {
    const seat = this.#named(name)
    if (!seat) return
    // An invitation left out leaves the one already standing, as an artifact
    // that is written on keeps it; a still hands its second cast both.
    seat.said = { words, invitation: invitation ?? seat.said?.invitation }
    // While the context is being got back there is nothing to write on; the
    // artifact made again is handed what was said.
    if (seat.live) seat.made.write?.(words, invitation)
  }

  /** Hold an artifact facing the front (while it is written on), or let it go. */
  still(name: string, held: boolean): void {
    const seat = this.#named(name)
    if (seat) seat.still = held
  }

  /** Show an artifact with other props without making it again (its `set`):
   *  the fields given change, the rest stay. The stage keeps them, so a still
   *  and an artifact made again after a lost context show them too. */
  set(name: string, props: DecorProps): void {
    const seat = this.#named(name)
    if (!seat || !props || typeof props !== 'object') return
    seat.props = { ...(seat.props ?? {}), ...props }
    if (!seat.live) return
    try { seat.made.set?.({ ...props }) } catch (error) { console.warn(`[decor-stage] ${name} could not be shown otherwise:`, error) }
  }

  /** Where an artifact belongs (its role, else what its aspect makes it);
   *  null for a word not standing. */
  role(name: string): DecorRole | null {
    const seat = this.#named(name)
    return seat ? decorRole(seat.artifact) : null
  }

  /** The words an artifact painted (`DecorInstance.spoken`), for the page's
   *  mirror; null where it paints none. */
  spoken(name: string): DecorSpoken | null {
    const seat = this.#named(name)
    if (!seat?.live) return null
    try {
      const spoken = seat.made.spoken
      return spoken && typeof spoken.title === 'string' ? spoken : null
    } catch { return null }
  }

  /** Press an artifact by name, as a pointer's press on it that did not
   *  drag would, and answer what it asked (and pass that on, `onAsk`). For
   *  a route with no pointer: the keys, an assistive tool. */
  press(name: string): DecorAsk | null {
    const seat = this.#named(name)
    if (!seat?.live || typeof seat.made.tap !== 'function') return null
    let ask: DecorAsk | void
    try { ask = seat.made.tap(seat.made.node) } catch (error) { console.warn(`[decor-stage] a press on ${name} failed:`, error); return null }
    if (!ask) return null
    this.onAsk?.(seat.name, ask)
    return ask
  }

  /** Tell an artifact it was picked up or set down (`carried`) for a hand
   *  the stage does not hold: the writing box a tool asked for closed, a
   *  route with no pointer set it down. The stage lifts only what its own
   *  hands carry, so this moves nothing. */
  carried(name: string, on: boolean): void {
    const seat = this.#named(name)
    if (seat) this.#notice(seat, 'carried', on)
  }

  /**
   * Bring an artifact toward the reader: drawn at `to` on the surface (its
   * middle and how wide, in CSS pixels), in front of everything else in the
   * room; null sends it back to where it stands. What a writing box asks of
   * a sheet drawn too small to write on (scene/writing/writing-desk.ts):
   * the sheet itself comes nearer, never a second sheet over it. It comes
   * and goes over the look's time for a step into depth, in the look's
   * arriving ease (journal-look `MOTION.depth`, `EASE.arrive`), so whatever
   * the page moves with it moves in step; at once where less motion is asked
   * for, or `now`. Where it stands is not changed: `spotOf`, `foresee` and
   * a press still find it at its own place, and nothing else moves.
   */
  bring(name: string, to: DecorSpot | null, now = false): void {
    const seat = this.#named(name)
    if (!seat) return
    const of = now || this.#calm ? 0 : MOTION.depth / 1000
    if (!to) {
      if (seat.near) Object.assign(seat.near, { from: seat.near.amount, toward: 0, at: 0, of })
      if (seat.near && of === 0) seat.near = null
      return
    }
    const spot = { x: to.x, y: to.y, width: Math.max(1, to.width) }
    const from = seat.near?.amount ?? 0
    seat.near = { spot, amount: of === 0 ? 1 : from, from, toward: 1, at: 0, of }
  }

  /** Let go of everything the stage made: every artifact, what the setting
   *  drew, the application and its context. A second call does nothing. */
  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    cancelAnimationFrame(this.#raf)
    clearTimeout(this.#waiting)
    this.#observer?.disconnect()
    document.removeEventListener('visibilitychange', this.#visibility)
    this.#unhear()
    leaveFrom(this.#host, this)
    this.#hovering = null
    this.#unseat(this.#seated)
    this.#seated.length = 0
    this.#letGo()
  }

  #named(name: string): Seated | undefined {
    return this.#seated.find(seat => seat.name === name)
  }

  // ── what it lends ────────────────────────────────────────────────────

  /** Stop listening to the browser for less motion and the language. */
  #unhear(): void {
    this.#motion?.removeEventListener?.('change', this.#motionChanged)
    this.#language?.disconnect()
    this.#language = null
  }

  readonly #motionChanged = (): void => {
    if (this.#disposed) return
    this.calm = !!this.#motion?.matches
  }

  #languageChanged(): void {
    if (this.#disposed) return
    const locale = currentLocale()
    if (locale === this.#locale) return
    this.#locale = locale
    this.#tellAll()
  }

  /** Tell whoever listens to one artifact's handle that something changed. */
  #tell(told: Told): void {
    for (const listener of [...told.listeners]) {
      try { listener() } catch (error) { console.warn('[decor-stage] a listener to the scene failed:', error) }
    }
  }

  /** Tell every artifact on show. */
  #tellAll(): void {
    for (const seat of [...this.#seated]) if (seat.live) this.#tell(seat.told)
  }

  /** Where an artifact stands: its anchor, else its role's own. */
  #anchorOf(seat: Pick<Seated, 'stand' | 'artifact'>): DecorAnchorName {
    return seat.stand?.anchor ?? decorRole(seat.artifact)
  }

  /** The props to make an artifact with a second time: what it shows now,
   *  else what the stage was told to show it with, in its schema's fields;
   *  none where there is neither. */
  #propsToRemake(seat: Seated): DecorProps | undefined {
    let showing: DecorProps | undefined
    try { showing = seat.live ? seat.made.showing : undefined } catch { showing = undefined }
    const given = showing ?? seat.props ?? undefined
    if (!given) return undefined
    const schema = seat.artifact.schema
    return schema ? decorProps(schema, given).props : undefined
  }

  /**
   * The scene handle an artifact is lent (kit/scene.ts), its own: what the
   * stage has of its own (its word, anchor, tier, look, calm, language,
   * where the header is drawn and how large it is drawn itself, the words,
   * a press's asks), with what the scene lends laid over the rest.
   */
  #handle(artifact: DecorArtifact, told: Told): Handle {
    const stage = this
    const lent: DecorStageLent = (() => {
      try { return this.#lend?.(artifact.name) ?? {} } catch (error) { console.warn(`[decor-stage] what the scene lends ${artifact.name} could not be had:`, error); return {} }
    })()
    // Read through the holder every time: for the length of a still the
    // handle speaks for the second cast's seat (`#still`).
    const holder: { told: Told } = { told }
    const seatOf = (): Seated | null => holder.told.seat
    const scene: DecorScene = {
      version: DECOR_CONTRACT_VERSION,
      word: artifact.name,
      get anchor() { return stage.#anchorOf(holder.told.seat ?? { stand: null, artifact }) },
      level: lent.level ?? 0,
      get tier() { return stage.#tier },
      get calm() { return stage.#calm },
      get look() { return stage.#look },
      get locale() { return stage.#locale },
      get headerSpan() { return stage.#headerSpan() },
      get pixelsPerUnit() { return stage.#pixelsPerUnit(seatOf()) },
      t: (key, params) => journalWord(key, params),
      ask: ask => {
        if (ask === 'write' || ask === 'use') stage.onAsk?.(artifact.name, ask)
      },
      hold: held => {
        const seat = seatOf()
        if (seat) seat.still = !!held
      },
      enter: () => lent.enter?.() ?? false,
      back: () => { lent.back?.() },
      draft: lent.draft ?? this.#draft,
      keep: props => { lent.keep?.(props) },
      resource: signature => lent.resource?.(signature) ?? Promise.resolve(null),
      watch: listener => {
        const heard = holder.told
        heard.listeners.add(listener)
        return () => { heard.listeners.delete(listener) }
      },
    }
    return {
      scene,
      get told() { return holder.told },
      set told(next: Told) { holder.told = next },
    }
  }

  /** What an artifact is lent to make itself with. */
  #contextFor(handle: Handle): DecorContext {
    return { pixi: PIXI, p3d: this.#lib, renderer: this.#app.renderer, scene: handle.scene }
  }

  /** Where the room's header is drawn, in world units: the first artifact
   *  standing in the header's role. */
  #headerSpan(): DecorScene['headerSpan'] {
    const header = this.#seated.find(seat => seat.live && decorRole(seat.artifact) === 'header')
    if (!header) return undefined
    const lens = this.#lens(this.#seated)
    if (header.stand && this.#setting.anchors[header.stand.anchor]) {
      const box = this.#boxAt(header, header.stand)
      return { x: box.x, y: box.y, width: box.width, height: box.height }
    }
    const index = this.#seated.indexOf(header)
    const spot = header.spot ?? this.#share(this.#seated, index)
    const { width, height } = this.#surface()
    const across = spot.width * lens.unit
    return {
      x: (spot.x - width / 2) * lens.unit + lens.x,
      y: (height / 2 - spot.y) * lens.unit + lens.y,
      width: across,
      height: across * (header.made.extent.y / header.made.extent.x),
    }
  }

  /** CSS pixels across one of an artifact's own units, as it is drawn now;
   *  0 before it is seated. */
  #pixelsPerUnit(seat: Seated | null): number {
    if (!seat?.live) return 0
    const index = this.#seated.indexOf(seat)
    const spot = this.#spotOf(seat, this.#lens(this.#seated)) ?? (index >= 0 ? this.#share(this.#seated, index) : null)
    if (!spot) return 0
    return (spot.width / Math.max(1e-6, seat.made.extent.x)) * seat.close
  }

  /** Give an artifact a notice it takes (`hovered`, `carried`). */
  #notice(seat: Seated, notice: 'hovered' | 'carried', on: boolean): void {
    if (notice === 'hovered') seat.hovered = on
    else seat.heldUp = on
    if (!seat.live) return
    try { seat.made[notice]?.(on) } catch (error) { console.warn(`[decor-stage] ${seat.name} could not be told it is ${notice}:`, error) }
  }

  /** The surface's size in CSS pixels, never nothing. */
  #surface(): { width: number; height: number } {
    return { width: Math.max(1, this.#host.clientWidth), height: Math.max(1, this.#host.clientHeight) }
  }

  // ── the surface and the rooms ────────────────────────────────────────

  /** Draw with this application: its canvas on the surface, listened to. */
  #install(app: PIXI.Application): void {
    this.#app = app
    this.#canvas = app.canvas
    this.#holding = true
    this.#canvas.style.cssText = CANVAS_STYLE
    this.#host.appendChild(this.#canvas)
    this.#canvas.addEventListener('pointerdown', this.#down)
    this.#canvas.addEventListener('pointermove', this.#move)
    this.#canvas.addEventListener('pointerup', this.#up)
    this.#canvas.addEventListener('pointercancel', this.#cancel)
    this.#canvas.addEventListener('pointerleave', this.#leave)
    this.#canvas.addEventListener('wheel', this.#wheel, { passive: false })
    this.#canvas.addEventListener('webglcontextlost', this.#lost)
    this.#canvas.addEventListener('webglcontextrestored', this.#restored)
  }

  /** Stop listening to the surface, take it away, and let the application
   *  and its context go, with what the setting drew in the room on show. */
  #letGo(): void {
    if (!this.#holding) return
    this.#holding = false
    const canvas = this.#canvas
    canvas.removeEventListener('pointerdown', this.#down)
    canvas.removeEventListener('pointermove', this.#move)
    canvas.removeEventListener('pointerup', this.#up)
    canvas.removeEventListener('pointercancel', this.#cancel)
    canvas.removeEventListener('pointerleave', this.#leave)
    canvas.removeEventListener('wheel', this.#wheel)
    canvas.removeEventListener('webglcontextlost', this.#lost)
    canvas.removeEventListener('webglcontextrestored', this.#restored)
    this.#dropScenery(this.#room)
    canvas.remove()
    destroyApplication(this.#app)
  }

  /** A room on the surface: the view artifacts stand in, where its camera
   *  stands, the setting's light and what the setting draws of itself. The
   *  room on show and the room of a still are both made here, so they cannot
   *  come to be lit differently. */
  #makeRoom(): Room {
    const lit: DecorStageLit = { lib: this.#lib, setting: this.#setting, look: this.#look }
    const view = this.#rig.view(lit)
    this.#app.stage.addChild(view)
    const camera = view.camera
    camera.fov = STAGE_FOV
    this.#aim(camera, pageLens(this.#surface().height))
    this.#rig.lamps(lit, view)
    let scenery: DecorScenery | null = null
    if (typeof this.#setting.make === 'function') {
      try {
        scenery = this.#setting.make({ pixi: PIXI, p3d: this.#lib, renderer: this.#app.renderer })
        view.root.addChild(scenery.node)
      } catch (error) {
        console.warn(`[decor-stage] what ${this.#setting.name} draws of itself could not be made:`, error)
        scenery = null
      }
    }
    return { view, scenery }
  }

  #dropScenery(room: Room | undefined): void {
    try { room?.scenery?.dispose() } catch (error) { console.warn('[decor-stage] what the setting drew did not let go cleanly:', error) }
  }

  /** Stand the camera as a lens says: straight on, at its distance. */
  #aim(camera: P.View3D['camera'], lens: StageLens): void {
    camera.near = lens.distance / 100
    camera.far = lens.distance * 4
    camera.position.set(lens.x, lens.y, lens.distance)
    camera.lookAt({ x: lens.x, y: lens.y, z: 0 })
  }

  /** Make one artifact and stand it in a room, turned the way it rests:
   *  lent the renderer, its scene handle and, where they are given, the
   *  props to show. Where it was told where it stands, its handle says so
   *  from the first. Lent a handle already made (a still's second cast is
   *  lent the one on show's), that handle speaks for this seat from now
   *  until whoever lent it says otherwise. */
  #seat(artifact: DecorArtifact, view: P.View3D, props?: DecorProps, stand: StageStanding | null = null, lent?: Handle): Seated | null {
    const told: Told = { listeners: new Set(), seat: null }
    const handle = lent ?? this.#handle(artifact, told)
    handle.told = told
    let made: DecorInstance
    try { made = props ? artifact.make(this.#contextFor(handle), props as never) : artifact.make(this.#contextFor(handle)) }
    catch (error) { console.warn(`[decor-stage] ${artifact.name} could not be made:`, error); return null }
    const tilt = new this.#lib.Container3D({ parent: view.root })
    const turn = new this.#lib.Container3D({ parent: tilt })
    turn.addChild(made.node)
    const yaw = made.rest?.yaw ?? 0, pitch = made.rest?.pitch ?? 0
    const seat: Seated = {
      name: artifact.name, artifact, made, tilt, turn, live: true, spot: null, stand, said: null,
      yaw, pitch, toYaw: yaw, toPitch: pitch, close: 1, toClose: 1,
      touched: false, still: false, carry: { x: 0, y: 0 }, carried: false, hovered: false, heldUp: false, props: null, told,
      handle, near: null,
    }
    told.seat = seat
    return seat
  }

  /** Make a seated artifact again in a new room, as it stood: made as it
   *  comes (a hosted trait reads its tile again, and the entry it reads is
   *  the one it read before), then shown with what the stage was told. */
  #reseat(seat: Seated, view: P.View3D): boolean {
    const again = this.#seat(seat.artifact, view, undefined, seat.stand)
    if (!again) return false
    // Whoever listened to the handle of the one that was lost is gone with
    // it; the handle of the one made again speaks for the seat now.
    seat.told.listeners.clear()
    seat.told = again.told
    seat.handle = again.handle
    again.told.seat = seat
    seat.made = again.made
    seat.tilt = again.tilt
    seat.turn = again.turn
    seat.live = true
    seat.carried = false
    seat.hovered = false
    seat.heldUp = false
    seat.carry = { x: 0, y: 0 }
    if (seat.props) {
      try { seat.made.set?.({ ...seat.props }) } catch (error) { console.warn(`[decor-stage] ${seat.name} could not be shown as it was:`, error) }
    }
    if (seat.said) seat.made.write?.(seat.said.words, seat.said.invitation)
    return true
  }

  /** Let every artifact of a cast go, each once; one that will not does not
   *  keep the rest. */
  #unseat(seats: readonly Seated[]): void {
    for (const seat of seats) {
      if (!seat.live) continue
      seat.live = false
      try { seat.made.dispose() } catch (error) { console.warn('[decor-stage] an artifact did not let go cleanly:', error) }
      seat.told.listeners.clear()
    }
  }

  // ── places ───────────────────────────────────────────────────────────

  #resize(): void {
    if (this.#dark || this.#disposed) return
    const { width, height } = this.#surface()
    this.#app.renderer.resize(width, height)
  }

  /** How the camera sees a cast: the page, or the room fitted to whatever in
   *  it stands at an anchor. */
  #lens(seats: readonly Seated[]): StageLens {
    const surface = this.#surface()
    if (this.#framing !== 'room') return pageLens(surface.height)
    const boxes: StageBox[] = []
    for (const seat of seats) if (seat.stand) boxes.push(this.#boxAt(seat, seat.stand))
    return roomLens(boxes, surface)
  }

  /** Where at an anchor an artifact stands and how much of the room it takes
   *  there, in world units, before any hand brings it closer. */
  #boxAt(seat: Seated, stand: StageStanding): StageBox & { readonly z: number } {
    const anchor = this.#setting.anchors[stand.anchor]
    const at = anchorPoint(anchor, stand.index)
    const width = anchorWidth(anchor, seat.made.extent) * WORLD_PER_METRE
    return {
      x: at.x * WORLD_PER_METRE, y: at.y * WORLD_PER_METRE, z: at.z * WORLD_PER_METRE,
      width, height: width * (seat.made.extent.y / seat.made.extent.x),
    }
  }

  /** The spot an anchor's artifact falls on, through a lens. */
  #projected(seat: Seated, stand: StageStanding, lens: StageLens): DecorSpot {
    const box = this.#boxAt(seat, stand)
    const at = onSurface(lens, this.#surface(), box)
    return { x: at.x, y: at.y, width: box.width * at.scale }
  }

  #spotOf(seat: Seated, lens: StageLens): DecorSpot | null {
    if (seat.spot) return seat.spot
    return seat.stand && this.#setting.anchors[seat.stand.anchor] ? this.#projected(seat, seat.stand, lens) : null
  }

  /** The spot of an artifact nobody placed: its share of the surface, side
   *  by side, as large as fits. */
  #share(seats: readonly Seated[], index: number): DecorSpot {
    const { width, height } = this.#surface()
    const unplaced = seats.filter(seat => !seat.spot && !seat.stand)
    const column = width / Math.max(1, unplaced.length)
    const seat = seats[index]
    const at = unplaced.indexOf(seat)
    const { x, y } = seat.made.extent
    return { x: column * (at + 0.5), y: height / 2, width: Math.min(column * 0.8, height * 0.8 * (x / y)) }
  }

  /** Stand every artifact of a cast where it was placed, turned as it is
   *  turned now; a room fitted to its anchors has its camera stood again. */
  #place(seats: readonly Seated[], view: P.View3D): void {
    const { width, height } = this.#surface()
    const lens = this.#lens(seats)
    if (this.#framing === 'room') this.#aim(view.camera, lens)
    // World units to one CSS pixel, on the plane the artifacts stand on.
    const unit = lens.unit
    seats.forEach((seat, index) => {
      // In the hand it is lifted off the table and held a little larger.
      const lift = seat.carried ? 1.25 : 1
      const raised = seat.carried ? 6 : 0
      if (seat.stand && this.#setting.anchors[seat.stand.anchor]) {
        const box = this.#boxAt(seat, seat.stand)
        const size = (box.width / seat.made.extent.x) * seat.close
        seat.tilt.position.set(box.x + seat.carry.x * unit, box.y - seat.carry.y * unit, box.z + raised)
        seat.tilt.scale.set(size * lift, size * lift, size * lift)
      } else {
        const spot = seat.spot ?? this.#share(seats, index)
        const size = ((spot.width * unit) / seat.made.extent.x) * seat.close
        seat.tilt.position.set(
          (spot.x + seat.carry.x - width / 2) * unit + lens.x,
          (height / 2 - spot.y - seat.carry.y) * unit + lens.y,
          raised,
        )
        seat.tilt.scale.set(size * lift, size * lift, size * lift)
      }
      if (seat.near) this.#bringOn(seat, seat.near, lens, { width, height })
      seat.tilt.rotation.x = seat.pitch
      seat.turn.rotation.y = -seat.yaw
    })
  }

  /** Stand a brought artifact `near.amount` of the way from where it stood
   *  (as `#place` just stood it) to its brought spot. Held forward of the
   *  room, it is drawn smaller to match, so the spot is exactly where it
   *  falls on the surface. */
  #bringOn(seat: Seated, near: Near, lens: StageLens, surface: { width: number; height: number }): void {
    const forward = lens.distance * BROUGHT_FORWARD
    const nearer = (lens.distance - forward) / lens.distance
    const { spot } = near
    const size = ((spot.width * lens.unit * nearer) / seat.made.extent.x)
    const to = {
      x: (spot.x - surface.width / 2) * lens.unit * nearer + lens.x,
      y: (surface.height / 2 - spot.y) * lens.unit * nearer + lens.y,
      z: forward,
    }
    const k = Math.max(0, Math.min(1, near.amount))
    const at = seat.tilt.position, scale = seat.tilt.scale
    at.set(at.x + (to.x - at.x) * k, at.y + (to.y - at.y) * k, at.z + (to.z - at.z) * k)
    const grown = scale.x + (size - scale.x) * k
    scale.set(grown, grown, grown)
  }

  // ── the frame loop ───────────────────────────────────────────────────

  readonly #frame = (now: number): void => {
    if (this.#disposed || this.#dark) return
    this.#raf = requestAnimationFrame(this.#frame)
    // Taken out of the page: the frame that mounted it is gone.
    if (!this.#canvas.isConnected) { this.dispose(); return }
    const seconds = this.#last ? Math.min(0.1, (now - this.#last) / 1000) : 0
    this.#last = now
    this.#time += seconds

    this.#step(this.#seated, this.#room, seconds, this.#time)
    this.#app.render()
    this.#drawn = true
  }

  /** One step of a cast: each artifact eases toward how it is to stand, is
   *  stood there, and steps its own motion, and so does what the setting
   *  drew. The cast on show and the second cast of a still are stepped by
   *  this and nothing else, so a still cannot come to look unlike the scene. */
  #step(seats: readonly Seated[], room: Room, seconds: number, time: number): void {
    const ease = 1 - Math.exp(-seconds * 9)
    for (const seat of seats) {
      const rest = seat.made.rest
      let toYaw = seat.toYaw, toPitch = seat.toPitch
      if (seat.still) { toYaw = 0; toPitch = 0 }
      // Calm, nothing sways, whether or not the artifact reads calm itself.
      else if (!seat.touched) toYaw = (rest?.yaw ?? 0) + Math.sin(time * 0.16) * (this.#calm ? 0 : rest?.sway ?? 0)
      seat.yaw += (toYaw - seat.yaw) * ease
      seat.pitch += (toPitch - seat.pitch) * ease
      seat.close += (seat.toClose - seat.close) * ease
      // Let go, it slides home.
      if (!seat.carried) { seat.carry.x -= seat.carry.x * ease; seat.carry.y -= seat.carry.y * ease }
      // Brought toward the reader, or sent back: by the look's time and ease.
      const near = seat.near
      if (near) {
        near.at += seconds
        const t = near.of > 0 ? Math.min(1, near.at / near.of) : 1
        near.amount = near.from + (near.toward - near.from) * easeAt(EASE.arrive, t)
        if (t >= 1 && near.toward === 0) seat.near = null
      }
    }
    this.#place(seats, room.view)

    for (const seat of seats) seat.made.update(seconds, time)
    room.scenery?.update?.(seconds, time)
  }

  readonly #visibility = (): void => {
    // A hidden tab gets no frames; do not let the gap arrive as one long step.
    this.#last = 0
  }

  // ── a lost context ───────────────────────────────────────────────────

  /** The browser took the context away. Ask for it back, and stop drawing
   *  until it is here; if it is not given back soon, make a new one. */
  readonly #lost = (event: Event): void => {
    event.preventDefault()
    if (this.#disposed || this.#dark) return
    this.#dark = true
    cancelAnimationFrame(this.#raf)
    clearTimeout(this.#waiting)
    this.#waiting = setTimeout(() => { void this.#recover() }, RESTORE_WAIT_MS)
  }

  readonly #restored = (): void => {
    if (this.#disposed || !this.#dark) return
    clearTimeout(this.#waiting)
    void this.#recover()
  }

  /** Make everything again on a new surface, as it stood: the old context is
   *  let go before a new one is asked for, so the stage never holds two. */
  async #recover(): Promise<void> {
    if (this.#disposed || this.#recovering) return
    const now = Date.now()
    this.#losses = [...this.#losses.filter(when => now - when < LOSS_WINDOW_MS), now]
    if (this.#losses.length > LOSSES_ENDURED) { this.#giveUp(); return }
    this.#recovering = true
    this.#unseat(this.#seated)
    this.#letGo()
    this.#pointers.clear()
    this.#press = null
    this.#held = null
    this.#pinch = 0
    this.#hovering = null
    let app: PIXI.Application
    try {
      app = await this.#open(this.#host, this.#setup, this.#look)
    } catch (error) {
      console.warn('[decor-stage] the 3D stage could not be made again:', error instanceof DecorStageRefusal ? error.cause ?? error.message : error)
      this.#recovering = false
      this.#giveUp()
      return
    }
    this.#recovering = false
    if (this.#disposed) { destroyApplication(app); return }
    this.#install(app)
    try {
      this.#room = this.#makeRoom()
      const kept = this.#seated.filter(seat => this.#reseat(seat, this.#room.view))
      this.#seated.splice(0, this.#seated.length, ...kept)
    } catch (error) {
      console.warn('[decor-stage] the room could not be made again:', error)
      this.#giveUp()
      return
    }
    this.#dark = false
    this.#drawn = false
    this.#last = 0
    this.#resize()
    this.#raf = requestAnimationFrame(this.#frame)
  }

  #giveUp(): void {
    const lost = this.onLost
    this.dispose()
    // Whoever made the stage is to take the participant somewhere that still
    // draws; one that never said how is told here, at least.
    if (!lost) console.warn('[decor-stage] the context is gone for good, and nothing that made the stage listens (onLost)')
    lost?.()
  }

  // ── a still ──────────────────────────────────────────────────────────

  /** One frame at scene time `at`, as a PNG data URL (see the head of this
   *  file, and `DecorStageDebug.frame`). */
  #still(at: number): string {
    if (this.#disposed) throw new Error('[decor-stage] no still: the stage is gone')
    if (this.#dark) throw new Error('[decor-stage] no still: the context is lost and not back yet')
    // The second cast stands in a second room, not in the one on show. A
    // view draws from lists it keeps and edits between frames, so how a
    // guest in the room on show was drawn on its one frame would rest on
    // what that room had drawn before. A room made for the one draw has no
    // before, and letting it go takes nothing from the room on show.
    const shownView = this.#room.view
    const room = this.#makeRoom()
    const cast: Seated[] = []
    shownView.visible = false
    try {
      for (const shown of this.#seated) {
        // Made as it shows now (`showing`, else what the stage was told),
        // lent the SAME handle as the one on show, speaking for this seat
        // until the still is taken. What an artifact keeps by its handle
        // (the header: the size it was last drawn at, pixel for pixel) is
        // then the one on show's, so the still draws it as the reader sees
        // it, not as a header that was never drawn.
        const seat = this.#seat(shown.artifact, room.view, this.#propsToRemake(shown), shown.stand, shown.handle)
        if (!seat) continue
        cast.push(seat)
        seat.spot = shown.spot
        seat.still = shown.still
        seat.props = shown.props
        if (shown.said) seat.made.write?.(shown.said.words, shown.said.invitation)
        // Held up as the first is held: lifted where it is carried to, and
        // told it is carried, so a seal shows held over the sheet.
        seat.carried = shown.carried
        seat.carry = shown.carried ? { x: shown.carry.x, y: shown.carry.y } : { x: 0, y: 0 }
        if (shown.heldUp) this.#notice(seat, 'carried', true)
        // Brought toward the reader as the first is now, already there.
        seat.near = shown.near ? { ...shown.near, spot: { ...shown.near.spot }, amount: shown.near.toward, from: shown.near.toward, at: 0, of: 0 } : null
      }
      for (const { seconds, time } of stillSteps(at)) this.#step(cast, room, seconds, time)
      this.#app.render()
      return this.#canvas.toDataURL('image/png')
    } finally {
      this.#unseat(cast)
      // Each handle speaks for the seat on show again.
      for (const shown of this.#seated) shown.handle.told = shown.told
      this.#dropScenery(room)
      room.view.destroy({ children: true })
      // The surface goes back to what it showed: bare before the scene's own
      // first frame, the scene as it stands after. Nothing is stepped, and
      // the loop's clock is not touched: the time a still took reaches the
      // scene as any stall does, as one short step.
      shownView.visible = this.#drawn
      try { this.#app.render() }
      finally { shownView.visible = true }
    }
  }

  // ── hands ────────────────────────────────────────────────────────────

  /** The artifact under a point of the surface; alone in the room, it is
   *  the one meant wherever the hand lands. */
  #under(x: number, y: number): { seat: Seated; part: P.Container3D | null } | null {
    const hit = this.#room.view.raycast({ x, y })
    const part = (hit?.target ?? null) as P.Container3D | null
    for (const seat of this.#seated) {
      for (let at: P.Container3D | null = part; at; at = at.parent as P.Container3D | null) {
        if (at === seat.made.node) return { seat, part }
      }
    }
    return this.#seated.length === 1 ? { seat: this.#seated[0], part: null } : null
  }

  /** The standing artifact whose spot a point of the surface falls in:
   *  what a carried one is set down on. */
  #over(x: number, y: number, except: Seated): Seated | null {
    const lens = this.#lens(this.#seated)
    for (const seat of this.#seated) {
      if (seat === except || seat.made.portable) continue
      const spot = this.#spotOf(seat, lens)
      if (!spot) continue
      const tall = spot.width * (seat.made.extent.y / seat.made.extent.x)
      if (Math.abs(x - spot.x) <= spot.width / 2 && Math.abs(y - spot.y) <= tall / 2) return seat
    }
    return null
  }

  #local(event: { clientX: number; clientY: number }): { x: number; y: number } {
    const box = this.#canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  readonly #down = (event: PointerEvent): void => {
    this.#canvas.setPointerCapture(event.pointerId)
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (this.#pointers.size === 1) {
      this.#press = { x: event.clientX, y: event.clientY, moved: false }
      const at = this.#local(event)
      this.#held = this.#under(at.x, at.y)?.seat ?? null
    } else this.#press = null
    this.#pinch = this.#spread()
    this.#canvas.style.cursor = 'grabbing'
  }

  readonly #move = (event: PointerEvent): void => {
    const held = this.#pointers.get(event.pointerId)
    if (!held) {
      // No button down: only what it is over changes.
      if (!this.#pointers.size && event.pointerType !== 'touch') this.#hover(this.#local(event))
      return
    }
    const dx = event.clientX - held.x, dy = event.clientY - held.y
    held.x = event.clientX
    held.y = event.clientY

    if (this.#pointers.size >= 2) {
      const spread = this.#spread()
      if (this.#pinch > 0 && spread > 0) this.#closer(this.#held, this.#pinch / spread)
      this.#pinch = spread
      return
    }
    const press = this.#press
    if (press && !press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < TAP_REACH) return
    if (press) press.moved = true
    const seat = this.#held
    if (!seat || seat.still) return
    if (seat.made.portable) {
      // Picked up: it is told once, as the drag first carries it.
      if (!seat.carried) {
        seat.carried = true
        this.#notice(seat, 'carried', true)
      }
      seat.carry.x += dx
      seat.carry.y += dy
      return
    }
    seat.touched = true
    seat.toYaw -= dx * 0.008
    seat.toPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, seat.toPitch + dy * 0.008))
  }

  readonly #up = (event: PointerEvent): void => {
    const press = this.#press
    const carried = this.#held?.carried ? this.#held : null
    this.#cancel(event)
    const at = this.#local(event)
    if (carried) {
      this.onDrop?.(carried.name, this.#over(at.x, at.y, carried)?.name ?? null, at)
      return
    }
    if (!press || press.moved || event.button !== 0) return
    const under = this.#under(at.x, at.y)
    if (!under?.part) return
    const ask = under.seat.made.tap?.(under.part)
    if (ask) this.onAsk?.(under.seat.name, ask)
  }

  /** What a pointer with no button down is over: told when it comes over
   *  an artifact and when it leaves it. Only a part of it counts, so a lone
   *  artifact is not hovered wherever the pointer is. */
  #hover(at: { x: number; y: number } | null): void {
    let over: Seated | null = null
    if (at) {
      const hit = this.#room.view.raycast({ x: at.x, y: at.y })
      const part = (hit?.target ?? null) as P.Container3D | null
      over = part ? this.#seated.find(seat => {
        for (let up: P.Container3D | null = part; up; up = up.parent as P.Container3D | null) if (up === seat.made.node) return true
        return false
      }) ?? null : null
    }
    if (over === this.#hovering) return
    const was = this.#hovering
    this.#hovering = over
    if (was) this.#notice(was, 'hovered', false)
    if (over) this.#notice(over, 'hovered', true)
  }

  readonly #leave = (): void => {
    if (!this.#pointers.size) this.#hover(null)
  }

  readonly #cancel = (event: PointerEvent): void => {
    this.#pointers.delete(event.pointerId)
    this.#press = null
    this.#pinch = this.#spread()
    if (!this.#pointers.size) {
      this.#canvas.style.cursor = 'grab'
      const held = this.#held
      this.#held = null
      // Set down: told before whoever made the stage hears where (onDrop).
      if (held?.carried) {
        held.carried = false
        this.#notice(held, 'carried', false)
      }
    }
  }

  readonly #wheel = (event: WheelEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    const at = this.#local(event)
    this.#closer(this.#under(at.x, at.y)?.seat ?? null, Math.exp(event.deltaY * 0.0012))
  }

  /** Bring one artifact closer or set it back, within reason. */
  #closer(seat: Seated | null, by: number): void {
    if (!seat || seat.still) return
    seat.toClose = Math.max(0.5, Math.min(3, seat.toClose / by))
  }

  #spread(): number {
    if (this.#pointers.size < 2) return 0
    const [a, b] = [...this.#pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
}
