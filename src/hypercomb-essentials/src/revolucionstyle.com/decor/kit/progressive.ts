// revolucionstyle.com/decor/kit/progressive.ts
//
// THE ROOM LIT FIRST, THEN EACH THING MADE IN TURN.
//
// A frame makes every artifact before it draws anything (stage `#seat`, in
// its constructor), so the first frame waits for the slowest of them all: the
// paper painted, the leaf turned, the words laid out. Progressive making
// draws the room at once with a SIMPLE STAND-IN where each thing will be, and
// makes the things themselves one turn at a time after it, each giving way to
// its thing without a visible jump.
//
// NOTHING IS EDITED TO USE IT. It wraps the artifacts a frame is handed
// (`ProgressiveMaking.wrap`): what the frame gets is the same artifact (its
// word, its role, its schema, its aspect, all of it, as its own fields, so
// a copy spread from it keeps them), whose `make` answers at once with an
// instance that stands in for the one to come and becomes it. A frame reads,
// calls and disposes it like any instance; it never learns the difference.
// An artifact is never edited for it, and never knows. Wrap LAST, just
// before the frame is handed the artifacts: a copy spread from a wrapped one
// keeps its fields and its progressive `make`, but forgets what it wraps.
//
// ONE TURN, ONE THING. A turn is one step of the frame's clock (`update`). On
// the first step only the stand-ins are drawn: that is the first lit frame.
// From the next step on, the artifacts are made in the order of their roles
// (`PROGRESSIVE_ORDER`: the header, then the sheet, then the cigar beside the
// header, the tools, the seals, ...), `perTurn` a step. Which step makes which
// is settled the first time any of them is stepped, from the order alone, and
// counted in steps, never read off a clock: the same cast stepped the same way
// is made on the same steps, so a still (stage `debug.frame`, which makes a
// second cast and steps it at a fixed sixtieth of a second) is the same
// picture every time it is taken.
//
// A CAST is everything made in one go: a frame makes its artifacts in one
// task (the stage seats them all in its constructor) and then draws. A cast
// closes at the end of the task that opened it, or when the first of it is
// stepped if that comes sooner; what is made after begins a cast of its own.
// So the second cast a still is taken of is never queued behind the cast on
// show, even when the still is taken before the room's first frame.
//
// WITHOUT A VISIBLE JUMP. A stand-in is a plain box of the room the thing
// will take, in a quiet colour of the room's look, half seen. When its thing
// is made it is kept out of sight while the box grows opaque and takes the
// thing's own size (`veil`, a state change's time); then the thing is shown
// inside the box and the box fades away from round it (`reveal`, a settling's
// time). What is see-through in the thing (a contact shadow, a glow) can
// reach past the box, so it fades in as the box fades out. The size a frame
// reads (`extent`) moves smoothly from the guess to the thing's own, so
// whatever the frame lays out by it glides there too.
//
// THE GUESS. Before a thing is made nobody knows the room it takes. The best
// guess is what it took the last time it was made with the same props in
// this page (it is remembered), then a hint the caller gave, then a likely
// shape for its role (`ROLE_EXTENT`). The remembered guess also knows how it
// rests, whether it is carried, and where on it words go, so a frame that
// reads those at once reads them right from the second making on.
//
// WHAT A STAND-IN DOES. Words it is handed, a notice that it is hovered or
// carried, and props it is set to are kept and handed to its thing once
// made. A press on it before then does nothing; it offers no acts. It takes
// part in being carried like anything else.
//
// A THING THAT CANNOT BE MADE: its stand-in fades away and its place is KEPT
// BUT EMPTY (a frame that seats nothing for an artifact that throws has no
// place for it; here the frame already seated the stand-in). An empty place
// offers nothing: no page to write on, it is not carried, it has no rest.
//
// WHAT IT SAYS. `change` when a thing has been made, or could not be (its
// size may still be the guess). `shown` (with the thing's name) when a thing
// stands at its own size: lay a page out again on this, never on `change`.
// `whole` (and `whole()`) when no box is left anywhere: every thing shown,
// faded in, at its own size. `finish()` brings that about at once.
//
// Less motion asked for (`DecorScene.calm`): the box does not grow; the
// thing is shown at its own size the moment the box is opaque, and the box
// fades. A cross-fade, never a glide.

import type * as P from '@pixi/3d'
import { LOOK, MOTION, toNumber, type Look, type LookToken } from '../look/journal-look.js'
import {
  DECOR_ROLES, decorRole, type DecorArtifact, type DecorAsk, type DecorContext, type DecorInstance, type DecorPropsOf,
  type DecorPropsSchema, type DecorRole,
} from './decor.js'
import { Owned } from './dispose.js'

type Extent = DecorInstance['extent']

/** The order the roles are made in, first to last: what is read first (the
 *  header, the sheet), then what is reached for. A role not listed is made
 *  after every listed one. */
export const PROGRESSIVE_ORDER: readonly DecorRole[] = Object.freeze([
  'header', 'surface', 'beside-header', 'tool', 'seal', 'press', 'stack', 'frame', 'prop',
] as const satisfies readonly DecorRole[])

/** A likely shape for a thing of each role, before anything better is known:
 *  only its proportions matter, since a frame draws an artifact as large as
 *  its place allows. */
export const ROLE_EXTENT: Readonly<Record<DecorRole, Extent>> = Object.freeze({
  header: Object.freeze({ x: 4, y: 0.8, z: 0.05 }),
  'beside-header': Object.freeze({ x: 3, y: 0.45, z: 0.45 }),
  surface: Object.freeze({ x: 3, y: 4, z: 0.08 }),
  tool: Object.freeze({ x: 3, y: 0.3, z: 0.3 }),
  seal: Object.freeze({ x: 1, y: 1, z: 0.35 }),
  prop: Object.freeze({ x: 1, y: 1, z: 1 }),
  stack: Object.freeze({ x: 3, y: 4, z: 0.5 }),
  press: Object.freeze({ x: 1.2, y: 1.2, z: 0.8 }),
  frame: Object.freeze({ x: 3, y: 4, z: 0.3 }),
})

/** What is guessed of a thing before it is made. */
export interface ProgressiveHint {
  readonly extent: Extent
  readonly rest?: DecorInstance['rest']
  readonly portable?: boolean
  readonly page?: DecorInstance['page']
}

export interface ProgressiveOptions {
  /** How many things are made in one turn. Left out, one. */
  readonly perTurn?: number
  /** The order roles are made in. Left out, `PROGRESSIVE_ORDER`. */
  readonly order?: readonly DecorRole[]
  /** Roles made at once, as without this file: what a frame must have whole
   *  from the start. Left out, none. */
  readonly atOnce?: readonly DecorRole[]
  /** A guess at each word's thing, used where none is remembered. */
  readonly hints?: Readonly<Record<string, ProgressiveHint>>
  /** The colour of the look a stand-in is drawn in. Left out, `sunk`: the
   *  room's own well colour, quiet on its ground. */
  readonly standIn?: LookToken
  /** How much of a stand-in is seen while it waits, 0 to 1. Left out, a half. */
  readonly standInAlpha?: number
  /** Seconds the box takes to grow opaque and take the thing's size. Left
   *  out, a state change's time (look `MOTION.state`). */
  readonly veil?: number
  /** Seconds the box takes to fade from round the thing. Left out, a
   *  settling's time (look `MOTION.settle`). */
  readonly reveal?: number
}

// ── what was learned of each thing in this page ───────────────────────

const REMEMBERED_MOST = 256
const remembered = new Map<string, ProgressiveHint>()

const propsKey = (name: string, props: unknown): string => {
  const record = (props && typeof props === 'object' ? props : {}) as Record<string, unknown>
  return `${name}\u0000${JSON.stringify(Object.keys(record).sort().map(field => [field, record[field]]))}`
}

const copyExtent = (extent: Extent): Extent => ({ x: extent.x, y: extent.y, z: extent.z })

const fitsExtent = (extent: unknown): extent is Extent => {
  const e = extent as Extent | undefined
  return !!e && [e.x, e.y, e.z].every(side => typeof side === 'number' && Number.isFinite(side) && side > 0)
}

function remember(name: string, props: unknown, made: DecorInstance): void {
  if (!fitsExtent(made.extent)) return
  const key = propsKey(name, props)
  remembered.delete(key)
  remembered.set(key, {
    extent: copyExtent(made.extent),
    rest: made.rest ? { ...made.rest } : undefined,
    portable: made.portable,
    page: made.page ? { ...made.page } : undefined,
  })
  if (remembered.size > REMEMBERED_MOST) remembered.delete(remembered.keys().next().value as string)
}

/** What is remembered of a word's thing made with these props in this page:
 *  the guess its next stand-in starts from. */
export const rememberedHint = (name: string, props?: unknown): ProgressiveHint | undefined => remembered.get(propsKey(name, props))

/** Forget everything remembered (a spec starts clean). */
export const forgetHints = (): void => remembered.clear()

// ── the making ────────────────────────────────────────────────────────

const WHOLE = Symbol('progressive.whole')
/** Room round a thing for the box that hides it. */
const PAD = 1.04
const ease = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const seconds = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback

/** The artifact a progressive one stands for; any other artifact is its own. */
export function wholeOf<S extends DecorPropsSchema>(artifact: DecorArtifact<S>): DecorArtifact<S> {
  return ((artifact as unknown as Record<symbol, DecorArtifact<S> | undefined>)[WHOLE]) ?? artifact
}

/** Whether an artifact is one this file wrapped. */
export const isProgressive = (artifact: DecorArtifact): boolean => wholeOf(artifact) !== artifact

/** One cast: everything made before the first of it was stepped. */
type Cast = Member[]

/** A surface blended over what is behind it: what a box cannot hide. */
interface SeeThrough { alpha: number; readonly alphaMode: string }
const isSeeThrough = (material: unknown): material is SeeThrough =>
  typeof material === 'object' && material !== null
  && (material as SeeThrough).alphaMode === 'blend' && typeof (material as SeeThrough).alpha === 'number'

/**
 * PROGRESSIVE MAKING FOR ONE FRAME'S ARTIFACTS. See the head of this file.
 *
 * It says `change` each time a thing has been made, or could not be;
 * `shown` (detail `{ name }`) each time a thing stands at its own size; and
 * `whole` (once more) each time no box is left: every thing shown at its own
 * size, or let go.
 */
export class ProgressiveMaking extends EventTarget {
  readonly #perTurn: number
  readonly #rank: (role: DecorRole) => number
  readonly #atOnce: ReadonlySet<DecorRole>
  readonly #hints: Readonly<Record<string, ProgressiveHint>>
  /** The cast still taking members: made in this task, none stepped yet. */
  #open: Cast | null = null
  /** Members whose thing is not made yet. */
  readonly #waiting = new Set<Member>()
  /** Members not yet whole: a box of theirs is still drawn. */
  readonly #inFlight = new Set<Member>()
  readonly #wholeWaiters: (() => void)[] = []
  readonly settings: {
    readonly standIn: LookToken
    readonly standInAlpha: number
    readonly veil: number
    readonly reveal: number
  }

  constructor(options: ProgressiveOptions = {}) {
    super()
    const per = options.perTurn
    this.#perTurn = typeof per === 'number' && Number.isFinite(per) && per >= 1 ? Math.floor(per) : 1
    const order = options.order ?? PROGRESSIVE_ORDER
    this.#rank = role => {
      const at = order.indexOf(role)
      return at < 0 ? order.length + DECOR_ROLES.indexOf(role) : at
    }
    this.#atOnce = new Set(options.atOnce ?? [])
    this.#hints = options.hints ?? {}
    const token = options.standIn && Object.prototype.hasOwnProperty.call(LOOK, options.standIn) ? options.standIn : 'sunk'
    const alpha = options.standInAlpha
    this.settings = Object.freeze({
      standIn: token,
      standInAlpha: typeof alpha === 'number' && Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 0.5,
      veil: seconds(options.veil, MOTION.state / 1000),
      reveal: seconds(options.reveal, MOTION.settle / 1000),
    })
  }

  /** The same artifact, made progressively. A wrapped one is wrapped once. */
  wrap<S extends DecorPropsSchema>(artifact: DecorArtifact<S>): DecorArtifact<S> {
    const whole = wholeOf(artifact)
    const make = (context: DecorContext, props?: DecorPropsOf<S>): DecorInstance<DecorPropsOf<S>> =>
      this.#make(whole as unknown as DecorArtifact, context, props) as unknown as DecorInstance<DecorPropsOf<S>>
    // Its own fields copied as its own (a spread keeps them), what it
    // inherits still read through it, and `make` its own.
    const own: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(whole)
    return Object.create(whole, {
      ...own,
      make: { value: make, enumerable: true },
      [WHOLE]: { value: whole },
    }) as DecorArtifact<S>
  }

  /** Every one of them, wrapped, in the same order. */
  wrapAll(artifacts: readonly DecorArtifact[]): DecorArtifact[] {
    return artifacts.map(artifact => this.wrap(artifact))
  }

  /** How many things are still to be made. */
  get pending(): number {
    return this.#waiting.size
  }

  /** How many things are not yet whole: still to be made, or made and still
   *  giving way to (or a box still fading where one could not be made). */
  get unsettled(): number {
    return this.#inFlight.size
  }

  /** The room whole, now: every thing still waiting is made, in the order of
   *  their roles, and every one not yet whole is shown at once at its own
   *  size, faded in, with no box: for whoever must have the room whole. */
  finish(): void {
    const all = [...this.#inFlight].sort((one, other) => one.rank - other.rank || one.arrived - other.arrived)
    for (const member of all) member.finishNow()
  }

  /** Answers once no box is left: every thing shown at its own size. */
  whole(): Promise<void> {
    if (!this.#inFlight.size) return Promise.resolve()
    return new Promise(resolve => { this.#wholeWaiters.push(resolve) })
  }

  #arrivals = 0

  #make(artifact: DecorArtifact, context: DecorContext, props: unknown): DecorInstance {
    const role = decorRole(artifact)
    if (this.#atOnce.has(role)) {
      const made = artifact.make(context, props as never)
      remember(artifact.name, props, made)
      return made
    }
    const hint = rememberedHint(artifact.name, props) ?? this.#hints[artifact.name]
    const guess: ProgressiveHint = hint && fitsExtent(hint.extent) ? hint : { extent: ROLE_EXTENT[role] ?? ROLE_EXTENT.prop }
    let cast = this.#open
    if (!cast) {
      const opened: Cast = []
      cast = this.#open = opened
      // A frame makes a cast in one go: the cast closes at the end of this
      // task, if no step closed it first.
      queueMicrotask(() => { if (this.#open === opened) this.#open = null })
    }
    const member = new Member(this, artifact, context, props, guess, this.#rank(role), this.#arrivals++, cast)
    cast.push(member)
    this.#waiting.add(member)
    this.#inFlight.add(member)
    return member
  }

  /** A member of a cast was stepped for the first time: the cast is closed
   *  if it is still open, and each member learns the turn it is made on. */
  stepped(cast: Cast): void {
    if (this.#open === cast) this.#open = null
    if (cast.length && cast[0]!.turn >= 0) return
    const ordered = [...cast].sort((one, other) => one.rank - other.rank || one.arrived - other.arrived)
    ordered.forEach((member, at) => { member.turn = 1 + Math.floor(at / this.#perTurn) })
  }

  /** A member's thing was made, or could not be, or it was let go first. */
  settled(member: Member, said: boolean): void {
    if (!this.#waiting.delete(member)) return
    if (said) this.dispatchEvent(new CustomEvent('change', { detail: { name: member.name } }))
  }

  /** A member's thing stands at its own size. */
  shown(member: Member): void {
    this.dispatchEvent(new CustomEvent('shown', { detail: { name: member.name } }))
  }

  /** A member has no box left: whole, an empty place, or let go. What is
   *  let go shows nothing new, so letting go of the last one answers who
   *  waits for `whole()` but does not say `whole` (a still let go after its
   *  one picture changes nothing in the room on show). */
  cleared(member: Member, letGo = false): void {
    if (!this.#inFlight.delete(member) || this.#inFlight.size) return
    if (!letGo) this.dispatchEvent(new CustomEvent('whole'))
    for (const resolve of this.#wholeWaiters.splice(0)) resolve()
  }
}

/** Where a stand-in is in giving way to its thing. */
type Phase = 'waiting' | 'veiling' | 'revealing' | 'whole' | 'gone' | 'disposed'

/** A stand-in, and in time the thing it stands for: what a frame is handed. */
class Member implements DecorInstance {
  readonly node: P.Container3D
  readonly name: string
  /** The turn it is made on; -1 until its cast is first stepped. */
  turn = -1
  #steps = 0
  #phase: Phase = 'waiting'
  /** Seconds into the phase it is in. */
  #into = 0
  #made: DecorInstance | null = null
  #shown: Extent
  #from: Extent
  readonly #holder: P.Container3D
  readonly #owned = new Owned()
  #veil: P.Mesh3D | null = null
  #veilMaterial: P.BaseMaterial3D | null = null
  /** What the frame said before the thing was made, handed to it once it is. */
  #said: { words: string; invitation: string | undefined } | null = null
  #hovered: boolean | null = null
  #carried: boolean | null = null
  #set: Record<string, unknown> | null = null
  /** How much of its thing is shown while the box fades from round it. */
  #shownBy = 0
  /** Its thing's see-through surfaces, faded in with it: each one's own
   *  opacity, and what it was faded to. */
  readonly #fades = new Map<SeeThrough, { base: number; set: number }>()

  constructor(
    readonly making: ProgressiveMaking,
    readonly artifact: DecorArtifact,
    readonly context: DecorContext,
    readonly props: unknown,
    readonly guess: ProgressiveHint,
    readonly rank: number,
    readonly arrived: number,
    readonly cast: Cast,
  ) {
    this.name = artifact.name
    const { p3d } = context
    this.#shown = copyExtent(guess.extent)
    this.#from = this.#shown
    this.node = new p3d.Container3D()
    this.#holder = new p3d.Container3D({ parent: this.node })
    this.#holder.visible = false
    this.#makeVeil()
  }

  // ── what a frame reads ───────────────────────────────────────────────

  get extent(): Extent {
    if (this.#phase === 'whole' && this.#made) return this.#made.extent
    return this.#shown
  }

  // A place kept empty (its thing could not be made) offers nothing.

  get rest(): DecorInstance['rest'] {
    if (this.#made) return this.#made.rest
    return this.#phase === 'gone' ? undefined : this.guess.rest
  }

  get portable(): boolean | undefined {
    if (this.#made) return this.#made.portable
    return this.#phase === 'gone' ? false : this.guess.portable
  }

  get page(): DecorInstance['page'] {
    if (this.#made) return this.#made.page
    return this.#phase === 'gone' ? undefined : this.guess.page
  }

  get acts(): DecorInstance['acts'] {
    return this.#made ? this.#made.acts : []
  }

  /** Where a viewer may be turned to on the artifact. A stand-in has no places: the whole of it is shown. */
  get places(): DecorInstance['places'] {
    return this.#made?.places
  }

  /** The artifact's own measure, where it tells one (a thing with a length: where its head is, where it ends, how thick it is), read as it stands now. A frame that lays it by its measure (the journal screen's viewport, scene/pages/pages-through.ts) reads it here as it would off the artifact itself. A stand-in tells none, nor does an artifact that has none. */
  get measure(): unknown {
    return (this.#made as { readonly measure?: unknown } | null | undefined)?.measure
  }

  // ── what a frame tells it ────────────────────────────────────────────

  update(seconds: number, time: number): void {
    if (this.#phase === 'disposed') return
    if (this.#steps === 0) this.making.stepped(this.cast)
    const step = this.#steps++
    if (this.#phase === 'waiting' && this.turn >= 0 && step >= this.turn) this.makeNow(false)
    else this.#into += seconds
    this.#advance()
    this.#made?.update(seconds, time)
    // After its own step, so what it set this step is what is faded.
    if (this.#phase === 'revealing') this.#seeThrough(this.#shownBy)
    else if (this.#fades.size) this.#unfade()
  }

  tap(part: P.Container3D): DecorAsk | void {
    return this.#made?.tap?.(part)
  }

  hovered(on: boolean): void {
    this.#hovered = on
    this.#made?.hovered?.(on)
  }

  carried(on: boolean): void {
    this.#carried = on
    this.#made?.carried?.(on)
  }

  write(words: string, invitation?: string): void {
    this.#said = { words, invitation: invitation ?? this.#said?.invitation }
    this.#made?.write?.(words, invitation)
  }

  set(props: Partial<Record<string, unknown>>): void {
    if (this.#made) { this.#made.set?.(props as never); return }
    this.#set = { ...this.#set, ...props }
  }

  dispose(): void {
    if (this.#phase === 'disposed') return
    const made = this.#made
    this.#phase = 'disposed'
    this.#made = null
    this.making.settled(this, false)
    this.making.cleared(this, true)
    try { made?.dispose() } finally {
      // Its thing let go of its own node; it is not let go twice.
      if (made && made.node.parent === this.#holder) this.#holder.removeChild(made.node)
      this.#owned.release(this.node)
    }
  }

  // ── its own ──────────────────────────────────────────────────────────

  /** Make its thing now. `atOnce`: shown at its own size at once, the box
   *  gone (`finish`); otherwise the box veils it and gives way. */
  makeNow(atOnce: boolean): void {
    if (this.#phase !== 'waiting') return
    let made: DecorInstance
    try {
      made = this.artifact.make(this.context, this.props as never)
    } catch (error) {
      console.warn(`[decor-progressive] ${this.name} could not be made:`, error)
      this.#phase = 'gone'
      this.#into = 0
      this.making.settled(this, true)
      if (atOnce) this.#dropVeil()
      return
    }
    this.#made = made
    remember(this.name, this.props, made)
    this.#holder.addChild(made.node)
    if (this.#set) made.set?.(this.#set as never)
    if (this.#said) made.write?.(this.#said.words, this.#said.invitation)
    if (this.#hovered !== null) made.hovered?.(this.#hovered)
    if (this.#carried !== null) made.carried?.(this.#carried)
    this.#from = this.#shown
    this.#into = 0
    this.#phase = 'veiling'
    if (atOnce) this.#settle()
    this.making.settled(this, true)
    if (atOnce) this.#clear()
  }

  /** Whole now, whatever it is in the middle of (`ProgressiveMaking.finish`):
   *  made if it waits; shown at its own size, faded in, with no box if it
   *  is giving way; its box gone if its thing could not be made. */
  finishNow(): void {
    switch (this.#phase) {
      case 'waiting':
        this.makeNow(true)
        break
      case 'veiling':
      case 'revealing':
        this.#settle()
        this.#clear()
        break
      case 'gone':
        this.#dropVeil()
        break
      default:
        break
    }
  }

  /** Its thing whole, at its own size, everything see-through as the thing
   *  set it; its box still there until `#clear`. */
  #settle(): void {
    this.#phase = 'whole'
    this.#glide(1)
    this.#holder.visible = true
    this.#unfade()
    this.#fit()
  }

  /** Say it stands at its own size (if not said yet), then drop its box. */
  #clear(): void {
    this.#sayShown()
    this.#dropVeil()
  }

  #saidShown = false

  #sayShown(): void {
    if (this.#saidShown) return
    this.#saidShown = true
    this.making.shown(this)
  }

  #calm(): boolean {
    return !!this.context.scene?.calm
  }

  /** Move on through the phases by the seconds gone into the one it is in. */
  #advance(): void {
    const { standInAlpha, veil, reveal } = this.making.settings
    switch (this.#phase) {
      case 'veiling': {
        const t = veil > 0 ? this.#into / veil : 1
        this.#alpha(lerp(standInAlpha, 1, ease(t)))
        if (!this.#calm()) this.#glide(ease(t))
        if (t >= 1) {
          this.#phase = 'revealing'
          this.#into = 0
          this.#glide(1)
          this.#holder.visible = true
        }
        this.#fit()
        // Its size is its thing's own from here on.
        if (t >= 1) this.#sayShown()
        break
      }
      case 'revealing': {
        const t = reveal > 0 ? this.#into / reveal : 1
        this.#alpha(1 - ease(t))
        this.#shownBy = ease(t)
        if (t >= 1) { this.#settle(); this.#clear() }
        break
      }
      case 'gone': {
        const t = reveal > 0 ? this.#into / reveal : 1
        this.#alpha(standInAlpha * (1 - ease(t)))
        if (t >= 1) this.#dropVeil()
        break
      }
      default:
        break
    }
  }

  /** The size it says it takes, `t` of the way from the guess to its thing's. */
  #glide(t: number): void {
    const to = this.#made?.extent
    if (!to || !fitsExtent(to)) return
    this.#shown = {
      x: lerp(this.#from.x, to.x, t), y: lerp(this.#from.y, to.y, t), z: lerp(this.#from.z, to.z, t),
    }
    this.#veil?.scale.set(this.#shown.x * PAD, this.#shown.y * PAD, this.#shown.z * PAD)
  }

  /** Its thing, drawn as large as fits the size it says it takes. */
  #fit(): void {
    const made = this.#made
    if (!made) return
    const own = made.extent
    if (this.#phase === 'whole' || !fitsExtent(own)) { this.#holder.scale.set(1, 1, 1); return }
    const shown = this.#shown
    const size = Math.min(shown.x / own.x, shown.y / own.y, shown.z / own.z)
    this.#holder.scale.set(size, size, size)
  }

  /**
   * WHAT THE BOX CANNOT HIDE. Whatever is solid in its thing is inside the
   * box, so the box fading is the thing appearing. What is see-through (a
   * contact shadow, a glow, a plume) may reach past the box, and would
   * appear at once; so for as long as the box fades, every see-through
   * surface of its thing (a material blended over what is behind it) is
   * shown only `by` of its own opacity. Its own opacity is whatever the
   * thing last set: a surface it fades itself is read again each step, and
   * one it left alone keeps the opacity it had. Nothing else is touched,
   * and everything is as the thing set it once the box is gone.
   */
  #seeThrough(by: number): void {
    const made = this.#made
    if (!made) return
    const walk = (node: unknown): void => {
      const material = (node as { material?: unknown }).material
      if (isSeeThrough(material)) {
        const was = this.#fades.get(material)
        const base = was && Math.abs(material.alpha - was.set) < 1e-6 ? was.base : material.alpha
        const set = base * by
        material.alpha = set
        this.#fades.set(material, { base, set: material.alpha })
      }
      for (const child of (node as { children?: readonly unknown[] }).children ?? []) walk(child)
    }
    walk(made.node)
  }

  /** Every see-through surface back at the opacity its thing gave it,
   *  where the thing has not set another since. */
  #unfade(): void {
    for (const [material, { base, set }] of this.#fades) {
      if (Math.abs(material.alpha - set) < 1e-6) material.alpha = base
    }
    this.#fades.clear()
  }

  #alpha(alpha: number): void {
    if (this.#veilMaterial) this.#veilMaterial.alpha = Math.min(1, Math.max(0, alpha))
  }

  #makeVeil(): void {
    const { p3d } = this.context
    const look: Look = this.context.scene?.look ?? LOOK
    const { standIn, standInAlpha } = this.making.settings
    const geometry = this.#owned.thing(new p3d.CubeGeometry({ width: 1, height: 1, depth: 1 }))
    const material = this.#owned.thing(new p3d.PhongMaterial({
      label: 'journal:progressive:stand-in',
      baseColor: toNumber(look[standIn] ?? LOOK[standIn]),
      alphaMode: 'blend',
      alpha: standInAlpha,
      shininess: 8,
      specularStrength: 0.06,
    }))
    const veil = new p3d.Mesh3D({ geometry, material, castShadow: false, receiveShadow: false })
    veil.scale.set(this.#shown.x * PAD, this.#shown.y * PAD, this.#shown.z * PAD)
    this.node.addChild(veil)
    this.#veil = veil
    this.#veilMaterial = material
  }

  #dropVeil(): void {
    const veil = this.#veil
    if (!veil) return
    this.#veil = null
    this.#veilMaterial = null
    veil.parent?.removeChild(veil)
    try { veil.destroy() } catch { /* already gone */ }
    this.making.cleared(this)
  }
}

/**
 * A frame's artifacts made progressively: the making that steps them, and
 * the artifacts to hand the frame in their place.
 *
 *   const { artifacts, making } = progressive(gathered)
 *   const stage = await DecorStage.create(setup, host, artifacts)
 */
export function progressive(
  artifacts: readonly DecorArtifact[], options?: ProgressiveOptions,
): { readonly making: ProgressiveMaking; readonly artifacts: DecorArtifact[] } {
  const making = new ProgressiveMaking(options)
  return { making, artifacts: making.wrapAll(artifacts) }
}
