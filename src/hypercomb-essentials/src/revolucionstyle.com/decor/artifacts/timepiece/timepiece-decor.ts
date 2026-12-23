// revolucionstyle.com/decor/artifacts/timepiece/timepiece-decor.ts
//
// THE TIMEPIECE: start, stop, burn time (plan 9.3, W2-04). One artifact
// (kit/decor.ts): it stands on its own, carries its own look, and depends on
// no other artifact. Its role is `prop`, so the room's prop anchor places it,
// or the shelf while another prop holds that place.
//
// WHAT IT IS. A brass stopwatch of a real one's size, lying on its back on
// the desk with its face up (timepiece-shape.ts): a turned brass case with a
// domed back and a stepped bezel, a low glass crystal over a paper-light
// face, a knurled crown at twelve with the bow round it, lying flat and
// dipping to the desk, and a small pusher at two o'clock. The face reads at a
// glance (timepiece-face.ts): a minute track round a two-hour (or one-hour)
// dial, twelve numerals, the burn time printed in figures in a window under
// the hub, and a little seconds dial at nine. Drawn small (the room seen
// whole, a narrow screen: `DecorScene.pixelsPerUnit`), the face is the burn
// time alone, large. Brass and glass are the kit's (look/materials.ts),
// brass in the scroll's own tint, so the two on the desk are one metal.
//
// WHAT A PRESS DOES, IN THE ROOM ITSELF. A press on it, anywhere but the
// pusher, is a press on its crown: the crown goes in under the thumb, and it
// starts, or stops. A press on the pusher (heard across a finger's width
// round it) sets it back to nought, and the hands fly back. It has no depth:
// one press cannot both go in and start a watch, and starting is what a
// press on a stopwatch is for. The same are its named acts (kit/decor.ts
// `DecorAct`), for a route with no pointer: start, stop, set back, and write
// the burn time on the sheet, which asks the frame to `use` it, as setting
// it down on the sheet does.
//
// WHAT IT KEEPS, AND WHERE.
//   - THE BURN TIME IS THE ENTRY'S, AND ONLY THERE (CT3 `minutes`): a stop
//     writes the whole minutes the face showed into the entry through the
//     scene's draft, under the word `minutes` (timepiece-clock.ts
//     `TIMEPIECE_MINUTES_WORD`); a set-back takes them out. What the entry
//     holds there is what the stopped face shows, wherever it was written
//     from. A burn time chosen on the sheet is the same fact: where the
//     entry holds the timepiece's answer under its word (`burn-90`), the
//     timepiece makes it the entry's minutes, and reads it as them.
//   - ITS ONE SETTING IS ITS DIAL (`span`), on its own tile (kit/settings/).
//   - A RUN IS THE ROOM'S, NEVER THE TILE'S. While it runs, it holds one
//     number (the moment it would have been started to show what it shows),
//     beside the entry the room was lent (`RUNS`, keyed by the scene's
//     draft), in this page only: a frame that makes it again in the same room
//     (a still, a context got back) finds the run going on; another entry,
//     another page, another device never does. Nothing of it is committed:
//     no tile history toggles with the watch, and no time of a smoke travels
//     with a published journal. While it runs, the entry's minutes changed
//     from anywhere else (a burn time chosen on the sheet, another device)
//     end the run without writing: the entry's word wins. A run left a day
//     or more is stale: it shows stopped, and writes nothing.
//
// SET DOWN ON THE SHEET it is an aspect (`Burn time`): the drawer deals the
// time it measured first, then the burn times most smokes come to (its
// starter list, burn-starter.json); the one chosen is written as the sheet's
// `Burn time:` line, under an id that keeps the number (`burn-75`,
// timepiece-clock.ts `burnMinutesOf`).
//
// IN THE HAND. A pointer over it lifts it a little; taken up (`carried`), it
// rises, tips its lower edge up toward the viewer and turns a little toward
// the writing hand, and its shadow lets go of it: a held shadow, as light as
// the photo's, thrown once by the kit from under the case. Let go, it lies
// down again.
//
// WHAT IT SAYS. The burn time and how it stands (`spoken`, "timing, 0:42 so
// far"), so the page can mirror what is painted only into the 3D pass.
//
// MADE QUICKLY. Making it builds its shapes and materials and nothing more:
// the dial is painted on its first step, and the held shadow is made the
// first time it is lifted.
//
// MOTION SHOWS STATE, AND NOTHING LOOPS. Stopped, nothing moves. Running, the
// small seconds hand beats round (in fifths of a second, as a watch's beat
// does) and the minute hand creeps: that motion is the timepiece running.
// With less motion asked for (`DecorScene.calm`) the seconds hand moves in
// whole seconds, and every lift, press and fly-back arrives at once.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`): the
// face its plate, wells and inks; the minute hand the loud ink; the seconds
// hand the house red (`nameRed`); the case, crown and bow the kit's brass;
// the crystal the kit's glass; every shadow the look's shadow, falling away
// from the look's key.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorProps,
  type DecorAct,
  type DecorArtifactV2,
  type DecorAsk,
  type DecorChoice,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
  type DecorSpoken,
} from '../../kit/decor.js'
import { canvasTexture, refreshTexture } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import type { DecorScene } from '../../kit/scene.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MOTION, easeAt, motionFor, toNumber, type Ease, type Look, type Tier } from '../../look/journal-look.js'
import { makeMaterial, materialSupport, type MaterialSupport } from '../../look/materials.js'
import { SHADOW_MASK_SIZE, makeContactShadow, paintShadowMask, shadowFall, type ContactShadow, type ContactShadowOptions } from '../../look/light.js'
import {
  TIMEPIECE_MINUTES_WORD, TIMEPIECE_SPANS,
  burnId, burnMinutes, elapsedMs, handTurns, isStale, minutesOfAnswers, readingOf, readout, shownMinutes, startedFor,
  type TimepieceSpan,
} from './timepiece-clock.js'
import { FACE_SIZE, paintFace, type FaceBrush } from './timepiece-face.js'
import {
  AROUND, BOW, CASE, CROWN, DIAL, FACE_BOLD_BELOW, HANDS, LIFT, TIMEPIECE_REST,
  bowArrays, bowFromHinge, bowPose, caseArrays, crownArrays, crystalArrays, crystalSheenArrays, faceDisc, handArrays, hubArrays, pendantArrays,
  pinArrays, pusherArrays, pusherReachArrays, pusherTurn, timepiecePose, timepieceRoom,
  type Point3, type ShapeArrays,
} from './timepiece-shape.js'
import {
  BURN_STARTERS, TIMEPIECE_KEYS, TIMEPIECE_WORD, burnWords, timepieceActKey, timepieceDescribed, timepieceEnglish, timepieceWord,
  type TimepieceActName, type TimepieceSay,
} from './timepiece-words.js'

type Pixi3D = typeof import('@pixi/3d')

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The timepiece's props, kept on its own tile (kit/settings/): its one
 * setting, a matter of looks.
 *
 *   span     the dial: the minute hand goes round once in two hours (the
 *            length of a long smoke) or once an hour
 *
 * Whether it runs is no prop: a run is the room's (`RUNS`), the burn time
 * the entry's.
 */
export const TIMEPIECE_SCHEMA = {
  span: { kind: 'choice', default: 'two-hours', options: TIMEPIECE_SPANS },
} as const satisfies DecorPropsSchema

export type TimepieceProps = DecorPropsOf<typeof TIMEPIECE_SCHEMA>

/** The part of it a press landed on, as far as a press means anything different. */
export type TimepiecePart = 'body' | 'crown' | 'pusher'

/** Each mesh is labelled by the part it is (`journal:timepiece:part:crown`),
 *  so a frame or a harness can find a part to press. */
export const TIMEPIECE_PART_LABEL = 'journal:timepiece:part:'

/** What a timepiece is told besides its props: the clock it reads, in
 *  milliseconds, given its own time (seconds since it was made). Left out,
 *  the wall clock where a scene hosts it, and the frame's own time where
 *  none does (a bare stage, a still, a contact sheet), so what it shows
 *  there never rests on the day it is looked at. */
export interface TimepieceOptions {
  readonly clock?: (time: number) => number
}

/** The clock of a timepiece nothing hosts: its own time, in milliseconds,
 *  from one (nought would read as stopped). */
export const frameClock = (time: number): number => 1 + Math.max(0, Number.isFinite(time) ? time : 0) * 1000

/** The timepiece, made: a decoration, and what more a frame may ask of it. */
export interface TimepieceInstance extends DecorInstance<TimepieceProps> {
  /** Whether it is running. */
  readonly running: boolean
  /** The whole minutes it shows now. */
  readonly minutes: number
  /** How it stands, in the participant's words ("timing, 0:42 so far"). */
  readonly described: string
  /** The same, as the page mirrors it for assistive tools. */
  readonly spoken: DecorSpoken
  /** Its one setting as it shows it now. */
  readonly showing: TimepieceProps
  /** Whether its face shows the burn time alone, drawn small. */
  readonly bold: boolean
  /** The memory its pictures take, with their smaller copies. */
  readonly textureBytes: number
  /** Its named acts; it always has them. */
  readonly acts: readonly DecorAct[]
  hovered(on: boolean): void
  carried(on: boolean): void
  set(props: Partial<TimepieceProps>): void
  /** Start it, stop it, set it back: what a press on its crown or its pusher does. */
  start(): void
  stop(): void
  reset(): void
}

// ── its colours, from the look ────────────────────────────────────────

/** Every colour the timepiece paints that is not its dial's or its brass's. */
export function timepieceTones(look: Look) {
  return {
    minuteHand: look.inkLoud,
    secondHand: look.nameRed,
    face: look.plate,
  }
}

/** How strongly the key lies across the crystal, at the middle of its sheen. */
const SHEEN_ALPHA = 0.85

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

// ── the time it measured, for the sheet ───────────────────────────────

/** A timepiece standing somewhere now, as its aspect asks it. */
interface Live {
  /** The whole minutes it shows now; nought at nought. */
  minutes(): number
  readonly say?: TimepieceSay
}

/** Every timepiece standing now, newest last. The aspect asks the newest
 *  that measured anything what it measured. */
const LIVE: Live[] = []

/**
 * The runs going on in this page, each beside the entry it times: keyed by
 * the draft the room lent (`DecorScene.draft`), holding the moment it runs
 * from. Never written anywhere: a run does not outlive the page, and never
 * reaches another entry's draft.
 */
const RUNS = new WeakMap<object, number>()

/** What the timepiece offers the sheet: the time it measured first, if it
 *  measured one, then the burn times most smokes come to; each in the
 *  participant's words, under an id that keeps the number. */
export function timepieceChoices(): DecorChoice[] {
  const measured = [...LIVE].reverse().find(live => live.minutes() > 0)
  const say = measured?.say ?? LIVE[LIVE.length - 1]?.say
  const first = measured ? Math.max(1, measured.minutes()) : 0
  const minutes = first ? [first, ...BURN_STARTERS.filter(starter => starter !== first)] : [...BURN_STARTERS]
  return minutes.map(each => ({ label: burnWords(each, say), id: burnId(each) }))
}

// ── materials ─────────────────────────────────────────────────────────

function handMaterial(p3d: Pixi3D, colour: string, label: string): P.BaseMaterial3D {
  return new p3d.PhongMaterial({ label, baseColor: toNumber(colour), specularColor: NEUTRAL(), shininess: 60, specularStrength: 0.35 })
}

/** The face: its painted picture where a canvas can be painted, the plate
 *  alone where none can (a still with no page). Matte, as paper under glass. */
function faceMaterial(p3d: Pixi3D, picture: Texture | null, plate: string): P.BaseMaterial3D {
  return new p3d.PhongMaterial({
    label: picture ? 'journal:timepiece:face' : 'journal:timepiece:face:plain',
    baseColor: picture ? NEUTRAL() : toNumber(plate),
    ...(picture ? { baseColorTexture: picture } : {}),
    specularColor: NEUTRAL(), shininess: 24, specularStrength: 0.08,
  })
}

// ── shadows ───────────────────────────────────────────────────────────

/** A shadow that fades in and out with the pose. */
interface Fade {
  readonly made: ContactShadow
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}

function fadeOf(made: ContactShadow): Fade {
  const alphas = made.node.children.map(child => {
    const material = (child as unknown as P.Mesh3D).material
    return { material, alpha: material.alpha }
  })
  return { made, alphas, weight: 1 }
}

function fadeTo(fade: Fade, weight: number): void {
  if (Math.abs(fade.weight - weight) < 1e-4) return
  fade.weight = weight
  fade.made.node.visible = weight > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * weight
}

/** Where a shadow lies: a breath above the desk. */
const ON_DESK = 0.01

// ── the dial's picture ────────────────────────────────────────────────

/** The dial's canvas and its picture, where a page can paint one. */
interface Dial {
  readonly canvas: HTMLCanvasElement
  readonly brush: FaceBrush
  readonly picture: Texture
  readonly size: number
  shown: string
}

function dialFor(context: DecorContext, tier: Tier, support: MaterialSupport): Dial | null {
  if (typeof document === 'undefined') return null
  const size = Math.min(FACE_SIZE[tier], support.maxTextureSize)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  let brush: CanvasRenderingContext2D | null = null
  try { brush = canvas.getContext('2d') } catch { brush = null }
  if (!brush) return null
  const picture = canvasTexture(context, canvas, { repeat: false, anisotropy: Math.min(8, support.anisotropy) })
  return { canvas, brush, picture, size, shown: '' }
}

// ── making it ─────────────────────────────────────────────────────────

/** Where it stands, as far as what it is made of goes. */
interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
}

/** One making of everything it draws, at one look and tier. */
interface Built {
  readonly desk: P.Container3D
  readonly body: P.Container3D
  readonly owned: Owned
  readonly parts: Map<P.Container3D, TimepiecePart>
  readonly minuteHand: P.Container3D
  readonly secondHand: P.Container3D
  readonly crown: P.Container3D
  readonly pusher: P.Container3D
  readonly dial: Dial | null
  readonly shadows: Shadows
  textureBytes: number
}

/** Its shadows: lying, the bow's where it touches the desk, and taken up,
 *  made the first time it is (`makeUp`). */
interface Shadows {
  readonly rest: Fade
  readonly bow: Fade
  up: Fade | null
  readonly makeUp: () => Fade
}

/** Its shadow taken up: as light as the photo's held shadow (photo-decor.ts
 *  `HELD_SHADOW`), and thrown by the kit from a little over half the height
 *  it is lifted to, so it starts under the case and stays near it. */
export const HELD_SHADOW = Object.freeze({ shade: 0.45, lift: LIFT.carried * 0.55 })

function add<T extends P.Container3D>(parent: P.Container3D, child: T): T {
  parent.addChild(child)
  return child
}

/** The memory a square picture takes, with a third more for its smaller copies. */
const pictureBytes = (size: number): number => Math.round(size * size * 4 * (4 / 3))

function build(context: DecorContext, placement: Placement): Built {
  const { p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, TimepiecePart>()
  const room = timepieceRoom()
  const desk = new p3d.Container3D()
  desk.label = 'journal:timepiece'
  desk.position.set(-room.centre.x, -room.centre.y, -room.centre.z)
  let textureBytes = 0

  try {
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, parent: P.Container3D, part: TimepiecePart): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({
        geometry, material, parent,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
      made.label = `${TIMEPIECE_PART_LABEL}${part}`
      parts.set(made, part)
      return made
    }
    const tones = timepieceTones(look)

    // What it is made of: brass in the scroll's own tint (one metal on the
    // desk), its pictures at the size a thing this small is seen at; on the
    // plain road of the lowest tier, in its deeper tint, so it keeps the
    // amber of turned brass rather than reading as gilt.
    const brass = owned.thing(makeMaterial(context, 'brass', { support, tier: tier === 'high' ? 'mid' : tier, ...(tier === 'low' ? { tint: 'shade' } : {}) }))
    textureBytes += brass.textureBytes
    const glass = owned.thing(makeMaterial(context, 'glass', { support, tier }))
    const dial = dialFor(context, tier, support)
    if (dial) {
      owned.texture(dial.picture)
      textureBytes += pictureBytes(dial.size)
    }
    const face = owned.thing(faceMaterial(p3d, dial?.picture ?? null, tones.face))
    const minuteInk = owned.thing(handMaterial(p3d, tones.minuteHand, 'journal:timepiece:hand:minute'))
    const secondInk = owned.thing(handMaterial(p3d, tones.secondHand, 'journal:timepiece:hand:second'))

    // Its shadows: lying, taken up, and the bow's where it touches the desk.
    const shade = (options: Omit<ContactShadowOptions, 'tier'>): Fade => {
      const made = owned.thing(makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, { ...options, tier }))
      desk.addChild(made.node)
      return fadeOf(made)
    }
    const across = CASE.radius * 2
    const rest = shade({ width: across, depth: across, lift: CASE.middle, level: 'contact' })
    const bowShadow = shade({ width: BOW.major * 2, depth: BOW.major * 0.9, lift: BOW.minor, level: 'contact', shade: 0.7 })
    textureBytes += rest.made.textureBytes + bowShadow.made.textureBytes
    const shadows: Shadows = {
      rest,
      bow: bowShadow,
      up: null,
      // Taken up, the kit throws its shadow once, from under the case.
      makeUp: () => {
        const up = shade({ width: across, depth: across, lift: HELD_SHADOW.lift, level: 'lifted', shade: HELD_SHADOW.shade })
        up.made.node.position.set(0, 0, ON_DESK * 2)
        fadeTo(up, 0)
        return up
      },
    }
    shadows.rest.made.node.position.set(0, 0, ON_DESK)
    shadows.bow.made.node.position.set(0, BOW.centre.y + BOW.major * 0.55, ON_DESK)

    // The body: everything that is lifted with it, about the case's middle.
    const body = add(desk, new p3d.Container3D())
    body.label = 'journal:timepiece:body'
    mesh(caseArrays(tier), brass.material, body, 'body')
    mesh(faceDisc(CASE.face, CASE.faceAt, AROUND[tier]), face, body, 'body')

    // The hands, each on its own pivot.
    const minuteHand = add(body, new p3d.Container3D())
    minuteHand.position.set(0, 0, CASE.faceAt + HANDS.minute.lift)
    mesh(handArrays(HANDS.minute), minuteInk, minuteHand, 'body')
    const hub = mesh(hubArrays(HANDS.hub.radius, HANDS.hub.rise, tier), brass.material, body, 'body')
    hub.position.set(0, 0, CASE.faceAt + HANDS.minute.lift + HANDS.minute.thick * 0.5)
    const secondHand = add(body, new p3d.Container3D())
    secondHand.position.set(DIAL.seconds.x * CASE.face, DIAL.seconds.y * CASE.face, CASE.faceAt + HANDS.second.lift)
    mesh(handArrays(HANDS.second), secondInk, secondHand, 'body')
    const secondHub = mesh(hubArrays(HANDS.secondHub.radius, HANDS.secondHub.rise, tier), secondInk, body, 'body')
    secondHub.position.set(DIAL.seconds.x * CASE.face, DIAL.seconds.y * CASE.face, CASE.faceAt + HANDS.second.lift)

    // The crown at twelve, on its pendant, with the bow round it.
    mesh(pendantArrays(tier), brass.material, body, 'crown')
    mesh(pinArrays(tier), brass.material, body, 'crown')
    const crown = add(body, new p3d.Container3D())
    mesh(crownArrays(tier), brass.material, crown, 'crown')
    const hinge = bowPose()
    const bowNode = add(body, new p3d.Container3D())
    bowNode.position.set(hinge.at.x, hinge.at.y, hinge.at.z)
    bowNode.rotation.x = -hinge.dip
    const bow = mesh(bowArrays(tier), brass.material, bowNode, 'crown')
    bow.position.set(0, bowFromHinge(), 0)

    // The pusher at two o'clock.
    const pusher = add(body, new p3d.Container3D())
    pusher.rotation.z = pusherTurn()
    const pusherMesh = mesh(pusherArrays(tier), brass.material, pusher, 'pusher')
    pusherMesh.position.set(0, 0, CASE.middle)
    // Heard across a finger's width round its cap, not only on its brass.
    pusherMesh.hitVolume = owned.thing(new p3d.Geometry3D(pusherReachArrays(tier)))

    // The crystal last: it is seen through, so it is drawn over what it covers.
    mesh(crystalArrays(tier), glass.material, body, 'body')
    // And the key lying across its dome: one soft crescent of the lamp's own
    // colour, faded at every edge.
    const sheenSize = SHADOW_MASK_SIZE[tier]
    const sheenMask = owned.texture(new context.pixi.Texture({
      source: new context.pixi.BufferImageSource({
        resource: paintShadowMask(sheenSize, { x: 0.45, y: 0.2 }, true), width: sheenSize, height: sheenSize, format: 'rgba8unorm',
        autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'clamp-to-edge',
      }),
    }))
    textureBytes += pictureBytes(sheenSize)
    const sheen = owned.thing(new p3d.FlatMaterial({
      label: 'journal:timepiece:sheen', baseColor: toNumber(look.lightKey), baseColorTexture: sheenMask, alphaMode: 'blend', alpha: SHEEN_ALPHA, fog: false,
    }))
    const sheenMesh = mesh(crystalSheenArrays(tier), sheen, body, 'body')
    sheenMesh.eventMode = 'none'

    return { desk, body, owned, parts, minuteHand, secondHand, crown, pusher, dial, shadows, textureBytes }
  } catch (error) {
    owned.release(desk)
    throw error
  }
}

// ── its motion ────────────────────────────────────────────────────────

/** One value on its way from one place to another, from `start` for `span` seconds. */
interface Tween { from: number; to: number; start: number; span: number; readonly ease: Ease }

const held = (value: number, ease: Ease): Tween => ({ from: value, to: value, start: 0, span: 0, ease })

function valueOf(tween: Tween, time: number): number {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(tween.ease, Math.max(0, (time - tween.start) / tween.span))
}

function aim(tween: Tween, to: number, time: number, span: number): void {
  tween.from = valueOf(tween, time)
  tween.to = to
  tween.start = time
  tween.span = span
}

/** Where it stands now, as far as what it is made of goes. */
function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support }
}

const isPart = (value: unknown): value is TimepiecePart => value === 'body' || value === 'crown' || value === 'pusher'

/** Make one timepiece. Exported for the frames and harnesses that ask more
 *  of it than a decoration is asked (`TimepieceInstance`). */
export function makeTimepiece(context: DecorContext, given?: TimepieceProps, options: TimepieceOptions = {}): TimepieceInstance {
  const scene = context.scene
  const support = materialSupport(context)
  const clock = options.clock ?? (scene ? (): number => Date.now() : frameClock)
  let props: TimepieceProps = decorProps(TIMEPIECE_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:timepiece:node'
  let built = build(context, placement)
  node.addChild(built.desk)

  const say: TimepieceSay | undefined = scene ? (key, params) => scene.t(key, params) : undefined
  /** The entry the room was lent, and the word its answers are held under. */
  const draft = ((): DecorScene['draft'] | undefined => { try { return scene?.draft } catch { return undefined } })()
  const answersWord = scene?.word || TIMEPIECE_WORD
  const read = (word: string): readonly unknown[] => { try { return draft?.read(word) ?? [] } catch { return [] } }
  const write = (word: string, values: readonly number[]): void => {
    try { draft?.set(word, values) } catch { /* the entry says why, where it can */ }
  }
  /** The burn time the entry holds: its minutes. */
  const draftMinutes = (): number => readingOf(read(TIMEPIECE_MINUTES_WORD))

  let now = 0
  let gone = false
  /** Whether it has been stepped: the dial is painted from its first step. */
  let stepped = false
  /** The burn time it shows while stopped: the entry's, and its own last
   *  stop. An entry that holds only a burn time chosen on the sheet holds
   *  that (the same fact, until the scene keeps it as the minutes). */
  let reading = draftMinutes() || minutesOfAnswers(read(answersWord))
  /** The run, where no room lends an entry to keep it beside. */
  let ownRun = 0
  /** Drawn small: the face shows the burn time alone. */
  let bold = false
  /** Where the hands flew back from, on a set-back, and when. */
  let fly: { readonly minute: number; readonly second: number; readonly at: number } | null = null
  let pressAt = -1
  let pressed: 'crown' | 'pusher' = 'crown'
  const motion = { carried: held(0, EASE.arrive), hovered: held(0, EASE.arrive) }

  /** The moment it runs from: beside the entry where the room lent one, so
   *  every making of it over that entry sees the same run; nought, stopped. */
  const started = (): number => (draft ? RUNS.get(draft) ?? 0 : ownRun)
  const hold = (from: number): void => {
    if (!draft) { ownRun = from; return }
    if (from > 0) RUNS.set(draft, from)
    else RUNS.delete(draft)
  }
  /** A run left a day or more is no burn time: it ends, and writes nothing. */
  const dropStale = (): void => {
    const from = started()
    if (from > 0 && isStale(from, clock(now))) {
      hold(0)
      reading = draftMinutes()
    }
  }
  dropStale()

  const running = (): boolean => started() > 0
  const shownMs = (): number => running() ? elapsedMs(started(), clock(now)) : reading * 60_000
  const shown = (): number => shownMinutes(shownMs())
  const calm = (): boolean => !!scene?.calm
  /** How long a move takes now, in seconds: nothing, when less motion is asked for. */
  const travel = (span: number): number => (motionFor(calm()).moves ? span / 1000 : 0)
  const described = (): string => timepieceDescribed({ running: running(), minutes: shown() }, say)

  const live: Live = { minutes: () => (gone ? 0 : shown()), ...(say ? { say } : {}) }
  LIVE.push(live)

  /** Whether the face is drawn small enough to show the burn time alone. */
  const drawnSmall = (): boolean => {
    let perUnit = 0
    try { perUnit = scene?.pixelsPerUnit ?? 0 } catch { perUnit = 0 }
    if (!(Number.isFinite(perUnit) && perUnit > 0)) return bold
    const across = perUnit * CASE.face * 2
    return bold ? across < FACE_BOLD_BELOW.leave : across < FACE_BOLD_BELOW.enter
  }

  /** Paint the dial again where what it prints has changed. */
  const paint = (): void => {
    const dial = built.dial
    if (!dial || !stepped) return
    const printed = readout(shown())
    const word = timepieceWord(TIMEPIECE_KEYS.face, say)
    const key = `${props.span}|${printed}|${word}|${bold}|${placement.look.plate}|${placement.look.inkLoud}`
    if (dial.shown === key) return
    dial.shown = key
    paintFace(dial.brush, dial.size, { look: placement.look, span: props.span as TimepieceSpan, reading: printed, word, bold })
    refreshTexture(dial.picture)
  }

  const show = (): void => {
    dropStale()
    bold = drawnSmall()
    paint()
    // The hands, flying back where they were set back.
    const turns = handTurns(shownMs(), props.span as TimepieceSpan, calm())
    let minute = turns.minute, second = turns.second
    if (fly) {
      const span = travel(MOTION.settle)
      const t = span > 0 ? (now - fly.at) / span : 1
      if (t >= 1) fly = null
      else {
        const left = 1 - easeAt(EASE.arrive, Math.max(0, t))
        minute = minute + (fly.minute - minute) * left
        second = second + (fly.second - second) * left
      }
    }
    built.minuteHand.rotation.z = -minute * Math.PI * 2
    built.secondHand.rotation.z = -second * Math.PI * 2

    // The crown or the pusher, in under the thumb and out again.
    const span = travel(MOTION.state * 2)
    const push = pressAt >= 0 && span > 0 && now - pressAt < span ? Math.sin((Math.PI * (now - pressAt)) / span) : 0
    built.crown.position.y = pressed === 'crown' ? -CROWN.travel * push : 0
    const by = pressed === 'pusher' ? -CROWN.travel * 0.8 * push : 0
    built.pusher.position.set(-Math.sin(pusherTurn()) * by, Math.cos(pusherTurn()) * by, 0)

    // Lifted, and its shadow letting go: the kit has thrown the held shadow
    // already, so it only fades in as the one lying fades out.
    const pose = timepiecePose(valueOf(motion.carried, now), valueOf(motion.hovered, now))
    built.body.position.set(0, 0, pose.z)
    built.body.rotation.x = -pose.tip
    built.body.rotation.z = pose.turn
    const up = Math.min(1, pose.z / LIFT.carried)
    if (up > 1e-3 && !built.shadows.up) {
      built.shadows.up = built.shadows.makeUp()
      built.textureBytes += built.shadows.up.made.textureBytes
    }
    fadeTo(built.shadows.rest, 1 - up)
    if (built.shadows.up) fadeTo(built.shadows.up, up)
    fadeTo(built.shadows.bow, 1 - up)
  }

  const rebuild = (): void => {
    const next = build(context, placement)
    const was = built
    built = next
    node.addChild(next.desk)
    was.owned.release(was.desk)
    show()
  }

  const press = (part: 'crown' | 'pusher'): void => {
    pressed = part
    pressAt = now
  }

  const start = (): void => {
    dropStale()
    if (gone || running()) return
    hold(startedFor(reading, clock(now)))
    show()
  }
  const stop = (): void => {
    dropStale()
    if (gone || !running()) return
    // What the face showed, never less than a minute: one rule for both.
    const minutes = burnMinutes(elapsedMs(started(), clock(now)))
    reading = minutes
    hold(0)
    write(TIMEPIECE_MINUTES_WORD, [minutes])
    show()
  }
  const reset = (): void => {
    dropStale()
    if (gone) return
    const turns = handTurns(shownMs(), props.span as TimepieceSpan, calm())
    if (running()) hold(startedFor(0, clock(now)))
    else {
      if (reading <= 0) return
      reading = 0
      write(TIMEPIECE_MINUTES_WORD, [])
    }
    fly = travel(MOTION.settle) > 0 ? { ...turns, at: now } : null
    show()
  }

  /** The part of it a press landed on. */
  const partOf = (part: P.Container3D | null | undefined): TimepiecePart | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (isPart(which)) return which
    }
    return null
  }

  const act = (name: TimepieceActName, ready: () => boolean, run: () => DecorAsk | void): DecorAct => ({
    key: timepieceActKey(name), label: timepieceEnglish(timepieceActKey(name)), ready, run,
  })
  const acts: readonly DecorAct[] = Object.freeze([
    act('start', () => !gone && !running(), () => { press('crown'); start() }),
    act('stop', () => !gone && running(), () => { press('crown'); stop() }),
    act('reset', () => !gone && (running() || reading > 0), () => { press('pusher'); reset() }),
    // As setting it down on the sheet does: the sheet asks for its burn time.
    act('write', () => !gone, () => 'use'),
  ])

  const stopWatchingScene = scene?.watch(() => {
    if (gone) return
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier) return
    placement = next
    rebuild()
  })
  let stopWatchingDraft: (() => void) | undefined
  try {
    stopWatchingDraft = draft?.watch(word => {
      if (gone) return
      if (word === answersWord) {
        // A burn time chosen for the entry on the sheet is its minutes.
        const chosen = minutesOfAnswers(read(answersWord))
        if (chosen && chosen !== readingOf(read(TIMEPIECE_MINUTES_WORD))) write(TIMEPIECE_MINUTES_WORD, [chosen])
        return
      }
      if (word !== TIMEPIECE_MINUTES_WORD) return
      // The entry's word wins: a burn time set from anywhere else while it
      // runs ends the run, and nothing is written over it.
      if (running()) hold(0)
      reading = draftMinutes()
      show()
    })
  } catch { stopWatchingDraft = undefined }

  const room = timepieceRoom()
  const instance: TimepieceInstance = {
    node,
    extent: room.extent as Point3,
    rest: TIMEPIECE_REST,
    portable: true,
    acts,
    get running() { return running() },
    get minutes() { return shown() },
    get described() { return described() },
    get spoken(): DecorSpoken { return { title: described() } },
    get showing(): TimepieceProps { return { ...props } },
    get bold() { return bold },
    get textureBytes() { return built.textureBytes },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      stepped = true
      show()
    },

    tap(part: P.Container3D): DecorAsk | void {
      if (gone) return
      if (partOf(part) === 'pusher') {
        press('pusher')
        reset()
        return
      }
      press('crown')
      if (running()) stop()
      else start()
    },

    hovered(on: boolean): void {
      if (gone) return
      aim(motion.hovered, on ? 1 : 0, now, travel(MOTION.state))
      show()
    },

    carried(on: boolean): void {
      if (gone) return
      aim(motion.carried, on ? 1 : 0, now, travel(MOTION.depth))
      if (!on) aim(motion.hovered, 0, now, travel(MOTION.state))
      show()
    },

    set(next: Partial<TimepieceProps>): void {
      if (gone) return
      // Only the fields given change; a value its field refuses changes nothing.
      const read = decorProps(TIMEPIECE_SCHEMA, next)
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const given: object = next && typeof next === 'object' ? next : {}
      const pick = <K extends keyof TimepieceProps>(field: K): TimepieceProps[K] =>
        Object.hasOwn(given, field) && !refused.has(field) && !refused.has('') ? read.props[field] : props[field]
      props = { span: pick('span') }
      show()
    },

    start, stop, reset,

    dispose(): void {
      if (gone) return
      gone = true
      const at = LIVE.indexOf(live)
      if (at >= 0) LIVE.splice(at, 1)
      stopWatchingScene?.()
      stopWatchingDraft?.()
      try { built.owned.release(built.desk) } finally {
        try { node.destroy({ children: true }) } catch { /* already gone */ }
      }
    },
  }
  show()
  return instance
}

// ── the artifact ──────────────────────────────────────────────────────

export const timepieceDecor: DecorArtifactV2<typeof TIMEPIECE_SCHEMA> = {
  name: 'timepiece',
  label: timepieceEnglish(TIMEPIECE_KEYS.label),
  labelKey: TIMEPIECE_KEYS.label,
  hint: timepieceEnglish(TIMEPIECE_KEYS.hint),
  hintKey: TIMEPIECE_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M23 54 C23 39.1 35.1 27 50 27 C64.9 27 77 39.1 77 54 C77 68.9 64.9 81 50 81 C35.1 81 23 68.9 23 54 Z', line: 5 },
    { path: 'M50 38 L50 54 L61 60', line: 5 },
    { path: 'M43 18 L57 18', line: 6 },
  ],
  role: 'prop',
  schema: TIMEPIECE_SCHEMA,
  // Set down on the sheet, it writes the burn time as the sheet's line.
  aspect: {
    part: timepieceEnglish(TIMEPIECE_KEYS.part),
    partKey: TIMEPIECE_KEYS.part,
    choices: () => timepieceChoices(),
  },
  // Its picture for the wall: at rest, showing the entry's burn time.
  still: { at: 2 },
  make: (context, props) => makeTimepiece(context, props),
}
