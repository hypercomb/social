// revolucionstyle.com/decor/scene/pages/pages-through.ts
//
// THE LIVE CIGAR SEEN THROUGH THE JOURNAL SCREEN'S VIEWPORT (D-59, jwize
// 2026-12-24: "have a viewport at the top and it closeups which ever item is
// hovered or highlighted", "like a magnifier"). The screen works out the
// viewport and hands it over (screen/journal-screen.ts `ScreenViewport`); the
// stage draws the one live cigar (stage/decor-stage.ts `face`). This is the
// sum between the two: how the cigar is to be faced so that what the screen
// asked for is what is seen, inside the box and nowhere else.
//
//   THE BOX IS WIDE AND LOW (about 390 by 152 CSS pixels on a phone). The
//   cigar's own places (`DecorInstance.places`) were written for a tall room
//   and are sized by width alone, so a leaf taken in as its place asks would
//   be thicker than the box is high. Here a place is as near as it asks and
//   NEVER NEARER THAN KEEPS THE ROLL'S WHOLE THICKNESS IN THE BOX, and never
//   further than the whole view.
//   ONE KIND OF PLACE COMES NEARER: one that says it `fills` (nothing but the
//   thing's surface, a cigar's leaf). The box is then all surface, edge to
//   edge, cut clean, with what it was laid against at one side.
//
//   OPENED ON A TALL SURFACE it is laid on a diagonal, foot low and toward the
//   reader, as a thing is laid to have its picture taken (`THROUGH.stand`).
//
//   THE WHOLE CIGAR LIES IN THE BOX THE SCREEN GIVES IT (`whole.box`), end to
//   end, still: its middle at the box's middle, as much across as the roll
//   takes turned as it is.
//
//   THE FOOT LEADS (journal-screen.md, the ruling of 2026-12-24). The artifact
//   lies as it was made; where its turn puts the foot at the other end from
//   the one the screen asks for, it is turned end for end (seen from its other
//   side) and its place with it. An artifact that already leads with its foot
//   is left as it is, so nothing is turned twice.
//
//   A PLACE AT AN END KEEPS THAT END INSIDE: the box never shows more empty
//   ground past an end than a small part of its width.
//
//   A PLACE OFF THE ROLL (the smoke its draw and its strength show in) keeps
//   the roll in the box under it.
//
//   A THIRD HAS NO PLACE OF THE ARTIFACT'S: it is its own part of the WHOLE
//   length, counted from the foot, on what is left of the cigar.
//
//   A PLACE OF THE SMOKE (the timeline, jwize 2026-12-25: "pan across the
//   cigar from left to right"). With nothing shown and a place of the smoke in
//   view, it is closed in on where the burn line stood then, as near as a
//   third is: the line a little toward the foot's side of the box, its ash
//   behind it and the leaf it has yet to burn ahead of it, level. Where the
//   line stood is the thing's own to say (`ThroughLies.burn`): from where it
//   stood when lit to where it stands at the last of the smoke, evenly. The
//   head never moves, so going along the smoke moves only what is looked at.
//   It is the cigar as it stands that is looked at: a place nearer the light
//   than it has burned to lies past its foot, and the foot is then kept in
//   the box as any end is, until it is told the place and burns to it.
//   A thing that says no burn, and one stood on its diagonal, keep the whole.
//
//   A WORD WITH NO PLACE keeps the whole cigar (what shows it otherwise, the
//   glass or the screen's own pictures, stands beside it).
//
// WHERE ALONG THE CIGAR a place is, for the screen's key, comes from the same
// measure and the same places: nothing is typed in for it.
//
// Pure: no page, no stage, nothing kept.

import type { DecorPlace } from '../../kit/decor.js'

/** A part of the surface, in CSS pixels. */
export interface ThroughBox { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** A long thing as it lies in its own space, along its own X. */
export interface ThroughLies {
  /** Where its head is, and where its foot (the end it burns at), along its length, in its own units. */
  readonly head: number
  readonly foot: number
  /** How thick it is. */
  readonly thick: number
  /** How long it was whole, before anything of it burned. */
  readonly whole: number
  /** How it rests when nobody has turned it. */
  readonly rest: { readonly yaw: number; readonly pitch: number }
  /** Where each word shows on it. */
  readonly places: Readonly<Record<string, DecorPlace>>
  /** How it burns, for one that does: where its burn line stands now, where it stood when it was lit and where it stands at the last of its smoke, along its length; and how much of what can burn its whole smoke burns, which a place of the smoke is told as a share of. */
  readonly burn?: ThroughBurn
}

/** How a long thing burns along its length (`ThroughLies.burn`). */
export interface ThroughBurn { readonly at: number; readonly lights: number; readonly ends: number; readonly smokes: number }

/** A thing as its stage says it stands (stage/decor-stage.ts `DecorLies` is one): its room, its rest, its places, and whatever it tells of its own measure. */
export interface ThroughStands {
  readonly extent: { readonly x: number; readonly y: number }
  readonly rest: { readonly yaw: number; readonly pitch: number }
  readonly places: Readonly<Record<string, DecorPlace>>
  readonly measure?: unknown
}

/** What of a thing's room is not the thing itself: the air it keeps along its length and across it (a lit cigar's glow has some). */
export interface ThroughRoom { readonly along: number; readonly across: number }

/**
 * How a thing lies, from what its stage says of it. One that tells its own
 * measure (where its head is, where it ends, how thick it is at its middle:
 * `head`, `end`, `radius`) lies as it tells, and `whole` is how long it was
 * before anything of it burned (never shorter than it is now). One that tells
 * none is taken as lying along its own room, in the middle of it, whole: less
 * `room`, where whoever knows the thing says how much of that room is air.
 * (Seen in the app: a cigar read as thick as its room was laid by the screen
 * as a stub, and closed in on from half as near as it should be.)
 */
export function throughLies(stands: ThroughStands, whole: number | null = null, room: ThroughRoom | null = null): ThroughLies {
  const { extent, rest, places } = stands
  const told = (stands.measure ?? {}) as { readonly head?: unknown; readonly end?: unknown; readonly radius?: unknown } & { readonly burn?: unknown; readonly lights?: unknown; readonly ends?: unknown; readonly smokes?: unknown }
  const { head, end, radius } = told
  const numbers = [told.burn, told.lights, told.ends, told.smokes]
  const burn = numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n))
    ? { burn: { at: numbers[0]!, lights: numbers[1]!, ends: numbers[2]!, smokes: numbers[3]! } } : {}
  if (typeof head !== 'number' || typeof end !== 'number' || typeof radius !== 'number' || !(end > head) || !(radius > 0)) {
    const long = Math.max(1e-6, extent.x - (room?.along ?? 0)), thick = Math.max(1e-6, extent.y - (room?.across ?? 0))
    return { head: -long / 2, foot: long / 2, thick, whole: Math.max(long, whole ?? 0), rest, places }
  }
  return { head, foot: end, thick: radius * 2, whole: Math.max(end - head, whole ?? 0), rest, places, ...burn }
}

/** What the viewport shows: one step of the entry (screen/journal-screen.ts `ViewportShown` is one). */
export interface ThroughShown {
  readonly key: string
  readonly name: string
  readonly word: string
  readonly third: string | null
  readonly at: number | null
}

/** The viewport, as the screen hands it (`ScreenViewport` is one), in the coordinates of what the cigar is drawn on. */
export interface ThroughView {
  readonly box: ThroughBox
  readonly whole: { readonly box: ThroughBox; readonly lies: 'across' | 'up'; readonly foot: 'left' | 'right' | 'top' }
  readonly opened: boolean
  readonly shown: ThroughShown | null
  /** Where the shown thing's pictures lie; the cigar then keeps `whole`. */
  readonly beside: ThroughBox | null
  /** The place of the smoke in view (`ScreenViewport.place`); left out at rest. */
  readonly place?: ThroughPlace
  /**
   * Something of the screen's own lies over the viewport (`ScreenViewport.covered`:
   * a video or a picture opened where the cigar is). What stands there is out
   * of sight until a view without it is handed (pages-smoke.ts), and is faced
   * as it would be uncovered: nothing here reads it. Left out at rest, so what
   * is handed then is what it always was.
   */
  readonly covered?: true
}

/** A place of the smoke's timeline (screen/journal-screen.ts `ViewportPlace` is one). */
export interface ThroughPlace {
  /** 0 (the light) to 1 (the last of it). */
  readonly t: number
  /** How much of what can burn had burned by then, 0 to 1. */
  readonly burnt: number
  /** False while a hand is still dragging. */
  readonly settled: boolean
  /** Cut to it, with no move. */
  readonly still?: true
}

/** How the cigar is to be faced (stage/decor-stage.ts `face`). */
export interface ThroughAim {
  /** What the turn is known by: the same again is followed where it stands, another is a move. */
  readonly key: string
  readonly within: ThroughBox
  readonly place: DecorPlace
  /** It shows the whole of it. */
  readonly whole: boolean
  /** It shows nothing but the thing's surface, edge to edge of the box: nothing there is to fade out, and the box is cut clean. */
  readonly fills?: boolean
  /** How many CSS pixels one of its units is drawn at. */
  readonly pixels: number
}

/** The rules of the frame, as parts of the box or of the roll. */
export const THROUGH = Object.freeze({
  /** The whole cigar is never turned further from broadside than this, so its ends stay at the box's ends. */
  yaw: 0.3,
  /**
   * Asked to stand in a tall box, it is laid as a thing is laid to have its
   * picture taken: on a diagonal, its lit foot low at the side it leads from
   * and toward the reader, its head high at the other side and further off,
   * seen from a little above. So it is large (its length runs up the box, not
   * across it), the lettering of its bands is the right way up (it is printed
   * to be read with the head up; the bands themselves turn their seal to
   * whoever looks, artifacts/cigar/cigar-decor.ts), and its smoke, which
   * rises in its own space, rises straight up the surface from the foot,
   * clear of the roll, with the whole height of the box to thin away in.
   * `swing`: how far round from end-on its length is turned; `pitch`: from
   * how far above it is seen; `air`: how much of the box's height is kept
   * over it; `foot`: how much under it; `clear`: how much of that air the
   * top's fade may take. (Seen in the app before this, 2026-12-25: stood foot
   * up and tipped toward the reader, its bands read upside down, their seam
   * faced out, and its smoke, rising toward the eye, knotted over the ash.)
   */
  stand: Object.freeze({ swing: 0.4, pitch: 0.72, air: 0.1, foot: 0.04, clear: 0.6 }),
  /** What is drawn fades out at the top and the foot of the box, over this much of its height each (pages-through-sheet.ts fades exactly these): long at the top, where the smoke rises to, short at the foot. The roll is kept clear of both, so no edge of it is ever soft (seen in the app: laid at the very foot of a wide box, its underside was fading away). */
  fade: Object.freeze({ top: 0.15, foot: 0.05 }),
  /** Closed in, the roll's thickness takes this much of the box's height: all but nothing of what the two fades leave clear, and it lies in the middle of that. */
  held: 0.78,
  /** A place that says it `fills` (nothing but the thing's surface: a cigar's leaf) comes as near as it asks, till the roll is this many times as thick as the box is high: the box is then all surface, edge to edge, and what is on it is plain. */
  fill: 2.4,
  /** And only where the box then shows no more than this many times what the place asked to have across: a box much wider than it is high would take in the bands and the ends as well, cut through, and is held to the roll's thickness like any other place. */
  filled: 1.5,
  /** Opened to the whole surface, what is drawn thins away over this much of the box's width at each side (pages-through-sheet.ts fades exactly this), and the roll lying across is kept clear of it (seen in the app, 2026-12-25: its head was fading out at the edge). */
  wide: 0.12,
  /** And it never comes more than this many times nearer than the whole of it, however tall the box: nearer, the leaf is paint and no longer a cigar. */
  most: 3,
  /** A place off the roll and the roll under it take this much of the box's height together: the rest is air above the one and under the other. */
  over: 0.74,
  /** The whole of it, lying across: its roll never takes more of the box's height than this, so its smoke has air to rise in (seen in the app on a phone held sideways: laid as wide as its box, the roll filled the height and the smoke was gone a finger above the foot). */
  roll: 0.56,
  /** A third's part of the length lies across this much of the box. */
  span: 0.7,
  /** The most empty ground past an end, as a part of the box's width. */
  edge: 0.08,
  /** A place that takes in this much of what is left is the whole of it. */
  whole: 0.8,
  /** How a third is turned: a little round toward the foot. */
  third: 0.2,
  /**
   * A place of the smoke. `pan`: this much of the whole length lies across
   * `span` of the box, as a third's does; `held`: and its roll never takes
   * more of the box's height than this: a little further off than a third,
   * so the ash behind the line, the leaf ahead of it and its smoke over it
   * are all in the box. `ahead`: the burn line stands this much of what is
   * seen from the middle of the box toward the foot's side, so more of the
   * box is the leaf it has yet to burn; less where its ash would not be in
   * the box whole, and never past the middle. `near`: settled within this
   * much of the way from the light to the last of it of where the line in
   * fact stands, it is the line itself that is looked at (a place is burned
   * to in whole steps).
   */
  burn: Object.freeze({ pan: 0.34, held: 0.5, ahead: 0.12, near: 0.03 }),
  /** The key's tick: this much of the whole length to each side of the place's middle. */
  tick: 0.035,
  /** Opened to the whole surface: the margin at each side. */
  side: 0.05,
  /** The most device pixels to one CSS pixel it is drawn at in a viewport, and the most pixels in all: a small box on a dense phone is drawn at the phone's own density, a whole surface at what the count allows. Never under `least`. */
  sharp: Object.freeze({ most: 3, pixels: 1_600_000, least: 1.5 }),
  /** Stepped back for what stands beside it: how much of its box it keeps, and where the other stands. */
  back: 0.64,
  beside: Object.freeze({ at: 0.85, y: 0.52, high: 0.44 }),
})

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value))

/** How long what is left of it is. */
export const throughLong = (lies: ThroughLies): number => Math.abs(lies.foot - lies.head)

/** Which end of the surface the foot is seen at, turned by `yaw`. */
export function footSeenAt(lies: ThroughLies, yaw: number): 'left' | 'right' {
  // Seen from the front, the far end of its X is at the right.
  return (lies.foot > lies.head) === (Math.cos(yaw) > 0) ? 'right' : 'left'
}

/** A place seen from the other side: turned end for end about its upright, the point as far toward the reader as it was. */
const turned = (place: DecorPlace): DecorPlace => ({
  at: { x: place.at.x, y: place.at.y, z: -place.at.z },
  turn: { yaw: Math.PI - place.turn.yaw, pitch: place.turn.pitch },
  across: place.across,
})

/** A place as it is seen with the foot at `lead`. */
const leading = (lies: ThroughLies, place: DecorPlace, lead: 'left' | 'right'): DecorPlace =>
  footSeenAt(lies, place.turn.yaw) === lead ? place : turned(place)

/** How much of the surface the roll takes end to end, in its own units, turned by `yaw`: its length drawn in, and the round of each end. */
const seenLong = (lies: ThroughLies, yaw: number): number =>
  throughLong(lies) * Math.abs(Math.cos(yaw)) + lies.thick * Math.abs(Math.sin(yaw))

/** How far round the whole of it is turned, lying across. */
const acrossYaw = (lies: ThroughLies): number => clamp(lies.rest.yaw, -THROUGH.yaw, THROUGH.yaw) || THROUGH.yaw

/** How much of the surface it takes, in its own units, laid on its diagonal (`THROUGH.stand`): across, its length as far as it is swung from end-on; up, that length as far as it is seen from above; and the round of the roll each way. */
const stoodTakes = (lies: ThroughLies): { readonly wide: number; readonly high: number } => {
  const { swing, pitch } = THROUGH.stand
  return {
    wide: throughLong(lies) * Math.sin(swing) + lies.thick,
    high: throughLong(lies) * Math.cos(swing) * Math.sin(pitch) + lies.thick,
  }
}

/** The whole of it laid on its diagonal in a room: its foot low at `lead` and toward the reader, as large as the room takes it. */
function stoodAim(lies: ThroughLies, room: ThroughBox, lead: 'left' | 'right', key: string): ThroughAim {
  const takes = stoodTakes(lies)
  const pixels = Math.min(room.height / Math.max(1e-6, takes.high), room.width / Math.max(1e-6, takes.wide))
  // The foot toward the reader (so, seen from above, it is the low end), and swung to the side it leads from.
  const way = lies.foot > lies.head ? 1 : -1, side = lead === 'left' ? -1 : 1
  const place: DecorPlace = {
    at: { x: (lies.head + lies.foot) / 2, y: 0, z: 0 },
    turn: { yaw: way * (Math.PI / 2 - side * way * THROUGH.stand.swing), pitch: THROUGH.stand.pitch },
    across: room.width / pixels,
  }
  return { key, within: room, place, whole: true, pixels }
}

/** The whole of it in a room: its middle at the room's middle, end to end across the room's width. */
function wholeAim(lies: ThroughLies, room: ThroughBox, lead: 'left' | 'right', key: string, stood = false): ThroughAim {
  if (stood) return stoodAim(lies, room, lead, key)
  const yaw = acrossYaw(lies)
  const across = Math.max(1e-6, seenLong(lies, yaw))
  const place = leading(lies, { at: { x: (lies.head + lies.foot) / 2, y: 0, z: 0 }, turn: { yaw, pitch: lies.rest.pitch }, across }, lead)
  return { key, within: room, place, whole: true, pixels: room.width / across }
}

/** A room lifted clear of the foot of the box, where what is drawn fades out: as it is wherever it is clear already. */
function clearOfFoot(room: ThroughBox, box: ThroughBox): ThroughBox {
  const over = room.y + room.height - (box.y + box.height * (1 - THROUGH.fade.foot))
  return over > 0 ? { ...room, y: room.y - over } : room
}

/** The room the whole cigar has in a viewport: the screen's own box for it, or, opened and asked to stand, across the opened box. */
function wholeRoom(view: ThroughView, lies: ThroughLies): ThroughBox {
  const { box, whole } = view
  if (whole.lies === 'across') {
    // It smokes, and the smoke rises: in a box wide and low the screen's own place for it is as thick as the box is high. Brought in, it keeps the line it lay on, so the spare is above, where the smoke is, and lies in the middle of the place it was given. (Kept at its head's end it lay far out from the middle of a wide surface, where a lens draws its nearer end long: seen in the app, its head ran off the box.)
    const thick = (whole.box.width / Math.max(1e-6, seenLong(lies, acrossYaw(lies)))) * lies.thick
    const most = box.height * THROUGH.roll
    // Opened, the sides thin away over more of the box, and its ends are kept clear of that.
    const clear = view.opened ? box.width * (1 - 2 * THROUGH.wide) : Infinity
    if (thick <= most && whole.box.width <= clear) return clearOfFoot(whole.box, box)
    const by = Math.min(1, most / thick, clear / whole.box.width), width = whole.box.width * by, height = whole.box.height * by
    // With nothing beside it, it lies in the middle of the box itself: the screen's place for it keeps the spare at its foot, for pictures and for a smoke that this one sends over its own length instead (seen in the app on a phone held sideways: it lay in the right half, and the left of the box was bare).
    const within = view.beside ? whole.box : { ...whole.box, x: box.x, width: box.width }
    return clearOfFoot({ x: within.x + (within.width - width) / 2, y: whole.box.y + whole.box.height - height, width, height }, box)
  }
  // It is laid on its diagonal in the box (`stoodAim`): all of it but the margins, the air over it for the smoke, and a little under its foot.
  const side = box.width * THROUGH.side
  return {
    x: box.x + side, y: box.y + box.height * THROUGH.stand.air,
    width: Math.max(1, box.width - 2 * side), height: Math.max(1, box.height * (1 - THROUGH.stand.air - THROUGH.stand.foot)),
  }
}

/** Whether the whole of it is laid on its diagonal in a viewport (a tall one) rather than lying across it. */
export const throughStood = (view: ThroughView): boolean => view.whole.lies !== 'across'

/**
 * Where the band's fades lie in a viewport, in pixels down from the box's top:
 * how far the top's reaches, and where the foot's begins. Stood, the top's
 * takes only a part of the air kept over the foot, so the foot is whole.
 */
export function throughFades(view: ThroughView, fills = false): { readonly top: number; readonly from: number } {
  const { height } = view.box
  // Filled with the thing's surface there is no smoke to thin away and no edge of the roll to keep clear: the box is cut clean, as a picture is.
  if (fills) return { top: 0, from: Math.round(height) }
  const top = throughStood(view) ? Math.min(THROUGH.fade.top, THROUGH.stand.air * THROUGH.stand.clear) : THROUGH.fade.top
  return { top: Math.round(height * top), from: Math.round(height * (1 - THROUGH.fade.foot)) }
}

/** How many device pixels to one CSS pixel what stands in a box this size is drawn at (stage/decor-stage.ts `sharp`): the most the count allows, between `least` and `most`. */
export function throughSharp(box: { readonly width: number; readonly height: number }): number {
  const { most, pixels, least } = THROUGH.sharp
  return Math.max(least, Math.min(most, Math.sqrt(pixels / Math.max(1, box.width * box.height))))
}

/** What a closed-in viewport is turned to: a place, and how much of the length it is to take in (null: as the place asks). */
interface ThroughFound {
  readonly place: DecorPlace; readonly span: number | null
  /** How far toward the head from the place the middle of the box is, as a part of what is seen; `behind`: what lies behind the place toward the foot, in the thing's own units, which is kept in the box where that leaves the place this side of the middle; `held`: the most of the box's height the roll takes. */
  readonly ahead?: number; readonly behind?: number; readonly held?: number
}

/** What the turn to a place of the smoke is known by (`ThroughAim.key`). */
export const THROUGH_BURN_KEY = 'place-of-smoke'

/**
 * Where a thing's burn line stood at a place of its smoke, along its length:
 * evenly from where it stood when lit to where it stands at the last of it.
 * Settled as near where the line in fact stands as a step of the burn is, it
 * is the line itself. Null for a thing that says no burn.
 */
export function throughBurnAt(lies: ThroughLies, place: ThroughPlace): number | null {
  const burn = lies.burn
  if (!burn) return null
  const t = burn.smokes > 0 && Number.isFinite(place.burnt) ? clamp(place.burnt / burn.smokes, 0, 1) : 1
  const x = burn.lights + (burn.ends - burn.lights) * t
  return place.settled && Math.abs(x - burn.at) <= Math.abs(burn.ends - burn.lights) * THROUGH.burn.near ? burn.at : x
}

/** The place of the smoke as something to close in on: the burn line, level, a little round toward the foot as a third is. */
function burnFor(lies: ThroughLies, place: ThroughPlace): ThroughFound | null {
  const x = throughBurnAt(lies, place)
  if (x === null) return null
  const toward = lies.foot > lies.head ? THROUGH.third : -THROUGH.third
  const span = lies.whole * THROUGH.burn.pan
  // What is behind the line is its ash, as it stands now.
  const behind = Math.abs(lies.foot - lies.burn!.at)
  return { place: { at: { x, y: 0, z: lies.thick * 0.4 }, turn: { yaw: toward, pitch: lies.rest.pitch }, across: span }, span, ahead: THROUGH.burn.ahead, behind, held: THROUGH.burn.held }
}

/** The place a shown thing has on it: the artifact's own for its word, a third's part of the length, or none. */
function placeFor(lies: ThroughLies, shown: ThroughShown): ThroughFound | null {
  if (shown.third !== null) {
    const part = thirdPart(lies, shown)
    if (!part) return null
    const x = (part.from + part.to) / 2
    const toward = lies.foot > lies.head ? THROUGH.third : -THROUGH.third
    return { place: { at: { x, y: 0, z: lies.thick * 0.4 }, turn: { yaw: toward, pitch: lies.rest.pitch }, across: Math.abs(part.to - part.from) }, span: Math.abs(part.to - part.from) }
  }
  const place = lies.places[shown.word] ?? lies.places[shown.name]
  return place ? { place, span: null } : null
}

/** A third's own part of the whole length, on what is left of the cigar, along its X. Null where nothing says which third. */
function thirdPart(lies: ThroughLies, shown: ThroughShown): { readonly from: number; readonly to: number } | null {
  if (shown.at === null || !Number.isFinite(shown.at)) return null
  const slot = clamp(Math.floor(shown.at * 3), 0, 2)
  const way = lies.foot > lies.head ? 1 : -1
  // Counted from the foot of the whole cigar: what has burned away is no longer there to be shown.
  const gone = 1 - throughLong(lies) / Math.max(1e-6, lies.whole)
  const from = Math.max(slot / 3, gone), to = Math.max((slot + 1) / 3, from + 1 / 6)
  const at = (part: number): number => lies.head + way * (1 - clamp(part, gone, 1)) * lies.whole
  return { from: at(from), to: at(Math.min(1, to)) }
}

/** How much the roll's own middle rises along its length, read off the place on it that lies furthest out; 0 where no place says. */
function rollSlant(lies: ThroughLies): number {
  const half = lies.thick / 2
  let far = 0, slant = 0
  for (const place of Object.values(lies.places)) {
    const out = Math.abs(place.at.x)
    if (out <= Math.max(far, half) || Math.abs(place.at.y) > half) continue
    far = out
    slant = place.at.y / place.at.x
  }
  return slant
}

/**
 * How the cigar is faced for a viewport. `lead`: the end of the surface its
 * foot is to be seen at. `aside`: something else is shown beside it (the
 * glass), so it steps back within its box.
 */
export function throughAim(view: ThroughView, lies: ThroughLies, lead: 'left' | 'right', aside = false): ThroughAim {
  const room = wholeRoom(view, lies)
  const stepped: ThroughBox = aside
    ? { x: lead === 'left' ? room.x : room.x + room.width * (1 - THROUGH.back), y: room.y + room.height * (1 - THROUGH.back), width: room.width * THROUGH.back, height: room.height * THROUGH.back }
    : room
  const key = (box: ThroughBox): string => `whole/${[box.x, box.y, box.width, box.height].map(Math.round).join('/')}`
  const stood = view.whole.lies !== 'across'
  const whole = wholeAim(lies, stepped, lead, `${stood ? 'stood/' : ''}${key(stepped)}`, stood)
  const { shown, box } = view
  // With nothing shown and a place of the smoke in view, it is closed in on where the burn line stood then; stood on its diagonal it is seen whole.
  const burning = !shown && !view.beside && !aside && !stood && view.place ? burnFor(lies, view.place) : null
  if (!burning && (!shown || view.beside || aside)) return whole
  const found = burning ?? placeFor(lies, shown!)
  const long = throughLong(lies)
  if (!found || (found.span === null && found.place.across >= long * THROUGH.whole)) return whole

  const place = leading(lies, found.place, lead)
  const drawn = Math.max(0.05, Math.abs(Math.cos(place.turn.yaw)))
  const half = lies.thick / 2
  // A place whose point is off the roll (its smoke): the roll stays in the box under it. Off the roll is from the roll's own middle there, which may lie a little aslant.
  const lean = rollSlant(lies)
  const above = place.at.y - lean * place.at.x
  const off = Math.abs(above) > half ? Math.abs(above) : 0
  const wanted = found.span === null ? box.width / Math.max(1e-6, place.across) : (box.width * THROUGH.span) / Math.max(1e-6, found.span * drawn)
  // Off the roll, what is taken in runs from the roll's far side to the point: half its thickness and the way out.
  const held = off ? (box.height * THROUGH.over) / (half + off) : (box.height * (found.held ?? THROUGH.held)) / lies.thick
  const broadside = box.width / Math.max(1e-6, seenLong(lies, THROUGH.yaw))
  // The whole never takes more of the height than `roll`, so what the height holds is always nearer than the whole.
  const most = Math.max(held, whole.pixels)
  const near = Math.min(wanted, (box.height * THROUGH.fill) / lies.thick)
  const fills = found.span === null && !off && (found.place as { readonly fills?: unknown }).fills === true && box.width / near <= found.place.across * THROUGH.filled
  const pixels = fills
    ? Math.max(whole.pixels, near)
    : Math.max(whole.pixels, Math.min(wanted, most, Math.max(whole.pixels, broadside * THROUGH.most)))

  // Along its length: the place in the middle, but an end never further in than the edge allows.
  // An end turned toward the reader shows its round, and that lies past the end of the roll's middle line: the edge is kept from there (seen in the app: looked into, a cut was half off the box).
  const round = (half * Math.abs(Math.sin(place.turn.yaw))) / drawn
  const seen = box.width / (pixels * drawn), pad = (box.width * THROUGH.edge) / (pixels * drawn) + round
  const low = Math.min(lies.head, lies.foot) - pad + seen / 2, high = Math.max(lies.head, lies.foot) + pad - seen / 2
  // A filling place shown more of than it asked keeps the side of it that is nearer an end where it was put (what it was laid against stays at the box's edge): the more is taken toward the middle of the thing.
  const middle = (lies.head + lies.foot) / 2
  const more = fills ? Math.max(0, seen - found.place.across) / 2 : 0
  // A place that keeps more of the box ahead of it (the burn line, and the leaf it has yet to burn) is that much from the middle, toward the head.
  // What lies behind it is kept in the box with it, as far as that leaves it this side of the middle.
  const before = clamp(0.5 - ((found.behind ?? 0) / seen + THROUGH.edge), 0, found.ahead ?? 0)
  const ahead = Math.sign(lies.head - lies.foot) * before * seen
  const asked = place.at.x + ahead + Math.sign(middle - place.at.x) * Math.min(more, Math.abs(middle - place.at.x))
  const x = low > high ? middle : clamp(asked, low, high)
  // Across it: on the roll, the roll's own middle there (it may lie a little aslant); off it, the middle of what is taken in, so the roll and the point are both inside.
  // The point faced is on the roll's near side, and the roll is tipped toward the reader: its own middle is seen that much lower, and is what goes in the box's middle.
  const lift = Math.abs(place.at.z * Math.cos(place.turn.yaw)) * Math.tan(place.turn.pitch)
  // And the middle it goes in is the middle of what the fades leave clear, a little under the box's own: the point faced is that much over the roll's middle.
  const drop = (box.height * (THROUGH.fade.top - THROUGH.fade.foot)) / 2 / pixels
  const y = off ? lean * x + Math.sign(above) * ((off - half) / 2) : lean * x + lift + drop
  return {
    key: !shown ? THROUGH_BURN_KEY : `${shown.third === null ? 'place' : 'third'}/${shown.key || shown.word}`,
    within: box,
    place: { at: { x, y, z: place.at.z }, turn: place.turn, across: box.width / pixels },
    whole: false,
    // All surface only if the roll is in fact thicker than the box is high.
    ...(fills && pixels * lies.thick * Math.cos(place.turn.pitch) > box.height ? { fills: true } : {}),
    pixels,
  }
}

/** Where something stands beside a cigar that stepped back for it: its middle and how wide, in the viewport's box, past the cigar's head. */
export function throughBeside(view: ThroughView, lead: 'left' | 'right'): { readonly x: number; readonly y: number; readonly width: number } {
  const { box } = view
  const at = lead === 'left' ? THROUGH.beside.at : 1 - THROUGH.beside.at
  return { x: box.x + box.width * at, y: box.y + box.height * THROUGH.beside.y, width: Math.min(box.height * THROUGH.beside.high, box.width * (1 - THROUGH.back) * 0.7) }
}

/** A place along the cigar: from where to where, as parts of its whole length, 0 at the foot and 1 at the head (screen/cigar-box.ts `AlongCigar`). */
export interface ThroughAlong { readonly from: number; readonly to: number }

/**
 * Where a shown thing's place is along the whole cigar, for the key's tick:
 * the middle of its place, and a little to each side. Null for one that has
 * no place of its own, or whose place is the whole of it.
 */
export function throughAlong(lies: ThroughLies, shown: ThroughShown): ThroughAlong | null {
  const whole = Math.max(1e-6, lies.whole)
  const part = (x: number): number => clamp(1 - Math.abs(clamp(x, Math.min(lies.head, lies.foot), Math.max(lies.head, lies.foot)) - lies.head) / whole, 0, 1)
  if (shown.third !== null) {
    const third = thirdPart(lies, shown)
    return third ? { from: Math.min(part(third.from), part(third.to)), to: Math.max(part(third.from), part(third.to)) } : null
  }
  const place = lies.places[shown.word] ?? lies.places[shown.name]
  if (!place || place.across >= throughLong(lies) * THROUGH.whole) return null
  const middle = clamp(part(place.at.x), THROUGH.tick, 1 - THROUGH.tick)
  return { from: middle - THROUGH.tick, to: middle + THROUGH.tick }
}

/** The cigar as the screen lays it (screen/cigar-box.ts `CigarShape`): its whole length and its thickness in one unit, and what part of the length is gone. */
export function throughShape(lies: ThroughLies): { readonly long: number; readonly across: number; readonly gone: number } {
  const whole = Math.max(1e-6, lies.whole)
  return { long: whole, across: lies.thick, gone: clamp(1 - throughLong(lies) / whole, 0, 0.95) }
}

/** What the screen lays out for until the stage says how its cigar lies: one seven times as long as it is thick, whole. */
export const THROUGH_PLAIN: { readonly long: number; readonly across: number; readonly gone: number } = Object.freeze({ long: 7, across: 1, gone: 0 })

/** The viewport in the coordinates of what the cigar is drawn on: every box moved by `by`. */
export function throughMoved(view: ThroughView, by: { readonly x: number; readonly y: number }): ThroughView {
  const move = (box: ThroughBox): ThroughBox => ({ x: box.x - by.x, y: box.y - by.y, width: box.width, height: box.height })
  return { ...view, box: move(view.box), whole: { ...view.whole, box: move(view.whole.box) }, beside: view.beside && move(view.beside) }
}
