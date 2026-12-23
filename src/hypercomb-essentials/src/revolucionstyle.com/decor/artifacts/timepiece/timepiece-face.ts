// revolucionstyle.com/decor/artifacts/timepiece/timepiece-face.ts
//
// THE DIAL, PAINTED: a face that reads at a glance (plan 9.3, W2-04).
//
//   the minute track   a tick for every minute of the dial's span, longer
//                      every five, longest and darkest at every numeral
//   the numerals       twelve, round the track: 10 to 120 on the two-hour
//                      dial, 5 to 60 on the hour dial, the span at twelve,
//                      in the look's figures of one width
//   the burn time      printed in a little window under the hub, `1:07`, in
//                      the loud ink on a well: what the hands say, in figures.
//                      It is below the middle, so the minute hand resting at
//                      nought never lies across it, and the hand is cut to a
//                      hairline wherever it does cross it
//   its word           under the window, in the participant's language; a
//                      word too long for its place breaks onto two lines
//                      rather than shrinking past what reads (`WORD_FLOOR`)
//   the seconds dial   a small sunk dial at nine, ringed in gilt
//
// DRAWN SMALL (`FacePlan.bold`: the room seen whole, a narrow screen) the face
// is the burn time alone: the track and the seconds dial stay, the numerals
// and the word go, and the window is wide with figures as large as it holds.
//
// Paper-light, as the room's plate, darkening a little toward its edge as a
// face under a crystal does. EVERY COLOUR IS THE LOOK'S, as the room has it:
// the face is the plate, the window and the seconds dial the well, ticks and
// figures the look's inks, the rings the gilt, the chapter ring the hairline
// (decoration only, never an edge that must be seen).
//
// Pure apart from the brush it is handed (a canvas's 2D context): no library,
// no page, no store.

import { TYPE, fontOf, mix, type Look, type TypeStyle } from '../../look/journal-look.js'
import { spanMinutes, type TimepieceSpan } from './timepiece-clock.js'
import { DIAL } from './timepiece-shape.js'

/** A canvas's brush, as far as the dial asks of it. */
export type FaceBrush = Pick<CanvasRenderingContext2D,
  'save' | 'restore' | 'beginPath' | 'arc' | 'fill' | 'stroke' | 'moveTo' | 'lineTo' | 'fillRect' | 'fillText' | 'measureText'
  | 'createRadialGradient' | 'closePath' | 'translate' | 'rotate'
> & {
  fillStyle: CanvasRenderingContext2D['fillStyle']
  strokeStyle: CanvasRenderingContext2D['strokeStyle']
  lineWidth: number
  lineCap: CanvasLineCap
  font: string
  textAlign: CanvasTextAlign
  textBaseline: CanvasTextBaseline
}

/** What the dial shows. */
export interface FacePlan {
  readonly look: Look
  readonly span: TimepieceSpan
  /** The burn time in figures (`readout`). */
  readonly reading: string
  /** The word printed under it. */
  readonly word: string
  /** Drawn small: the burn time alone, large (`DIAL.bold`). */
  readonly bold?: boolean
}

/** The smallest the word under the window is printed, as a part of the
 *  picture's size: below it, it breaks onto two lines instead. */
export const WORD_FLOOR = 0.032

/** How large the dial's picture is made, by tier: it is the one picture the
 *  timepiece paints, and it is read close up. */
export const FACE_SIZE = Object.freeze({ high: 512, mid: 384, low: 256 } as const)

/** The dial's colours, from the look of the room it stands in. */
export function faceTones(look: Look) {
  return {
    face: look.plate,
    faceEdge: mix(look.plate, look.sunk, 0.6),
    well: look.sunk,
    ring: look.gilt,
    chapter: look.hairline,
    tickMinor: look.inkQuiet,
    tickFive: look.inkPlain,
    tickMajor: look.inkLoud,
    figures: look.inkLoud,
    word: look.inkPlain,
  }
}

/** The numerals round the dial, from one o'clock round to twelve. */
export function dialNumerals(span: TimepieceSpan): string[] {
  const step = spanMinutes(span) / 12
  return Array.from({ length: 12 }, (_, at) => String(step * (at + 1)))
}

/** Each tick of the track: where round (a part of a turn from twelve), and
 *  which kind it is. */
export function dialTicks(span: TimepieceSpan): { readonly turn: number; readonly kind: 'minor' | 'five' | 'major' }[] {
  const minutes = spanMinutes(span)
  const major = minutes / 12
  return Array.from({ length: minutes }, (_, minute) => ({
    turn: minute / minutes,
    kind: minute % major === 0 ? 'major' : minute % 5 === 0 ? 'five' : 'minor',
  }))
}

/** A style of the look at a size the dial asks, in pixels of its picture. */
const sized = (style: TypeStyle, pixels: number): string => fontOf(style, pixels / style.size)

/** The size words fit `room` across at, from `pixels`: never larger. */
function fitSize(brush: FaceBrush, text: string, style: TypeStyle, pixels: number, room: number): number {
  brush.font = sized(style, pixels)
  const wide = brush.measureText(text).width
  return wide > room && wide > 0 ? Math.max(1, pixels * (room / wide)) : pixels
}

/** Where words break into two lines most evenly: at the space nearest their
 *  middle. Null where they have no space to break at. */
export function twoLines(text: string): [string, string] | null {
  const middle = text.length / 2
  let best = -1
  for (let at = text.indexOf(' '); at >= 0; at = text.indexOf(' ', at + 1)) {
    if (best < 0 || Math.abs(at - middle) < Math.abs(best - middle)) best = at
  }
  return best > 0 ? [text.slice(0, best), text.slice(best + 1)] : null
}

/** Write words centred at a point, made smaller until they fit `room`
 *  across: never cut, never past the room. With a `floor`, words that would
 *  have to be smaller than it break onto two lines about the point, each
 *  as large as both fit; only words with no space to break at go smaller. */
function fitted(brush: FaceBrush, text: string, x: number, y: number, style: TypeStyle, pixels: number, room: number, floor = 0): number {
  let size = fitSize(brush, text, style, pixels, room)
  const lines = size < floor ? twoLines(text) : null
  if (!lines) {
    brush.font = sized(style, size)
    brush.fillText(text, x, y)
    return size
  }
  size = Math.min(...lines.map(line => fitSize(brush, line, style, pixels, room)))
  brush.font = sized(style, size)
  const step = size * 0.56
  brush.fillText(lines[0], x, y - step)
  brush.fillText(lines[1], x, y + step)
  return size
}

/**
 * Paint the dial on a square picture `size` across: the dial's edge is the
 * picture's edge, its middle the picture's middle, twelve at the top.
 */
export function paintFace(brush: FaceBrush, size: number, plan: FacePlan): void {
  const tones = faceTones(plan.look)
  const R = size / 2
  const at = (x: number, y: number): [number, number] => [R + x * R, R - y * R]

  brush.save()
  // The face: the plate, a little deeper toward its edge.
  brush.fillStyle = tones.faceEdge
  brush.fillRect(0, 0, size, size)
  const wash = brush.createRadialGradient(R, R * 0.92, 0, R, R, R)
  wash.addColorStop(0, tones.face)
  wash.addColorStop(0.72, tones.face)
  wash.addColorStop(1, tones.faceEdge)
  brush.fillStyle = wash
  brush.beginPath()
  brush.arc(R, R, R, 0, Math.PI * 2)
  brush.fill()

  // The chapter ring: two fine rules round the track.
  brush.strokeStyle = tones.chapter
  brush.lineWidth = Math.max(1, size * 0.0035)
  for (const ring of [DIAL.track.outer, DIAL.track.inner]) {
    brush.beginPath()
    brush.arc(R, R, ring * R, 0, Math.PI * 2)
    brush.stroke()
  }

  // The minute track.
  brush.lineCap = 'butt'
  for (const tick of dialTicks(plan.span)) {
    const reach = tick.kind === 'major' ? 0.1 : tick.kind === 'five' ? 0.068 : 0.04
    brush.strokeStyle = tick.kind === 'major' ? tones.tickMajor : tick.kind === 'five' ? tones.tickFive : tones.tickMinor
    brush.lineWidth = size * (tick.kind === 'major' ? 0.011 : tick.kind === 'five' ? 0.0075 : 0.004)
    const angle = tick.turn * Math.PI * 2
    const sx = Math.sin(angle), cy = Math.cos(angle)
    const outer = DIAL.track.outer - 0.008, inner = outer - reach
    brush.beginPath()
    brush.moveTo(...at(sx * outer, cy * outer))
    brush.lineTo(...at(sx * inner, cy * inner))
    brush.stroke()
  }

  // The numerals, upright, round the track.
  brush.fillStyle = tones.figures
  brush.textAlign = 'center'
  brush.textBaseline = 'middle'
  const figures = { ...TYPE.number, weight: 600 } as const satisfies TypeStyle
  const numeralPixels = size * 0.078
  if (!plan.bold) {
    dialNumerals(plan.span).forEach((numeral, index) => {
      const angle = ((index + 1) / 12) * Math.PI * 2
      const [x, y] = at(Math.sin(angle) * DIAL.numerals, Math.cos(angle) * DIAL.numerals)
      fitted(brush, numeral, x, y, figures, numeralPixels, size * 0.16)
    })
  }

  // The seconds dial at nine: a sunk disc, a gilt ring, its sixty ticks.
  const seconds = DIAL.seconds
  const [sx, sy] = at(seconds.x, seconds.y)
  brush.fillStyle = tones.well
  brush.beginPath()
  brush.arc(sx, sy, seconds.radius * R, 0, Math.PI * 2)
  brush.fill()
  brush.strokeStyle = tones.ring
  brush.lineWidth = Math.max(1, size * 0.005)
  brush.stroke()
  for (let second = 0; second < 60; second++) {
    const angle = (second / 60) * Math.PI * 2
    const long = second % 15 === 0 ? 0.32 : second % 5 === 0 ? 0.2 : 0.11
    brush.strokeStyle = second % 5 === 0 ? tones.tickMajor : tones.tickMinor
    brush.lineWidth = size * (second % 15 === 0 ? 0.006 : 0.003)
    const outer = seconds.radius * 0.9 * R, inner = outer - long * seconds.radius * R
    brush.beginPath()
    brush.moveTo(sx + Math.sin(angle) * outer, sy - Math.cos(angle) * outer)
    brush.lineTo(sx + Math.sin(angle) * inner, sy - Math.cos(angle) * inner)
    brush.stroke()
  }

  // The burn time, in a window under the hub: a well with a gilt edge.
  const box = plan.bold ? DIAL.bold : DIAL.readout
  const [wx, wy] = at(0, box.y)
  const wide = box.width * R, tall = box.height * R
  const round = tall * 0.24
  brush.beginPath()
  brush.moveTo(wx - wide / 2 + round, wy - tall / 2)
  brush.lineTo(wx + wide / 2 - round, wy - tall / 2)
  brush.arc(wx + wide / 2 - round, wy - tall / 2 + round, round, -Math.PI / 2, 0)
  brush.lineTo(wx + wide / 2, wy + tall / 2 - round)
  brush.arc(wx + wide / 2 - round, wy + tall / 2 - round, round, 0, Math.PI / 2)
  brush.lineTo(wx - wide / 2 + round, wy + tall / 2)
  brush.arc(wx - wide / 2 + round, wy + tall / 2 - round, round, Math.PI / 2, Math.PI)
  brush.lineTo(wx - wide / 2, wy - tall / 2 + round)
  brush.arc(wx - wide / 2 + round, wy - tall / 2 + round, round, Math.PI, Math.PI * 1.5)
  brush.closePath()
  brush.fillStyle = tones.well
  brush.fill()
  brush.strokeStyle = tones.ring
  brush.lineWidth = Math.max(1, size * 0.006)
  brush.stroke()
  brush.fillStyle = tones.figures
  // Drawn small, the figures fill their window: they are all there is to read.
  fitted(brush, plan.reading, wx, wy + tall * 0.04, figures, tall * (plan.bold ? 0.8 : 0.74), wide * (plan.bold ? 0.92 : 0.86))

  // Its word, under the window; drawn small, the window says it alone.
  if (!plan.bold) {
    const [lx, ly] = at(0, DIAL.label.y)
    brush.fillStyle = tones.word
    fitted(brush, plan.word, lx, ly, TYPE.label, size * 0.042, DIAL.label.width * R, size * WORD_FLOOR)
  }
  brush.restore()
}
