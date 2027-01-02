// celebration/celebration-line.ts
//
// THE LINE: what people wrote of somebody, as one line of writing that winds
// outward from them. Each voice goes on from where the last one stopped, and
// past the last the line is bare, waiting for whoever is next. It is made of
// nothing but words, so there is no picture of anybody here that nobody gave.
//
// The words are written once, on a canvas of their own (`WrittenLine`), from
// the middle out and a little in each frame, so a phone is never held up. What
// is shown is that canvas laid wherever it is wanted, as large as it is
// wanted, as far along the line as it is wanted (`drawLines`). Nothing is
// written again while it moves.
//
// A line of text is bent by cutting it into slices thinner than a letter and
// laying each along the curve. The browser shapes the text before it is cut,
// so joined scripts stay joined. A language read from the right winds the
// other way.
//
// It draws and measures. It reads nothing, and holds no colour of its own.

/** From one turn of the line to the next. */
const PITCH = 25
const SIZE = 16.5
/** How much of the line each slice carries, and how far apart they lie. */
const STEP = 2.5
/** The bare line between two voices. */
const GAP = 30
/** The most text laid out at once: a canvas is only so wide. */
const CHUNK = 90
const TURN = Math.PI * 2

/** How far round, and how far out, a place on the line is. */
interface Spot { readonly x: number; readonly y: number }
export interface VoiceAt { readonly from: number; readonly to: number; readonly voice: number }

/** What one person wrote, and who they are: their name stands upright after their words. */
export interface LineVoice { readonly words: string; readonly by?: string }

export interface LineOptions {
  readonly voices: readonly LineVoice[]
  /** How far from the middle it starts, and how far it goes. */
  readonly inner: number
  readonly outer: number
  /** Say the voices over again until the line is full. */
  readonly fill: boolean
  readonly rtl: boolean
  readonly family: string
  /** Canvas dots to one dot of the page. */
  readonly grain: number
}

/** One line of writing, kept as a picture of itself. */
export class WrittenLine {
  readonly #o: LineOptions
  readonly #canvas = document.createElement('canvas')
  readonly #ink: CanvasRenderingContext2D | null
  readonly #strip = document.createElement('canvas')
  readonly #ends: VoiceAt[] = []
  /** What is still to be written, a chunk at a time. */
  readonly #writing: Generator<void> | null
  /** Written this far round. */
  #to = 0
  #done = false

  constructor(o: LineOptions) {
    this.#o = o
    this.#canvas.width = this.#canvas.height = Math.ceil(o.outer * 2 * o.grain)
    this.#ink = this.#canvas.getContext?.('2d') ?? null
    this.#writing = this.#ink && o.voices.length ? this.#write(this.#ink) : null
    if (!this.#writing) this.#done = true
  }

  get voices(): readonly VoiceAt[] { return this.#ends }
  get whole(): boolean { return this.#done }
  /** The end of the line, written or bare. */
  get end(): number { return Math.max(0, this.#o.outer - this.#o.inner - PITCH / 2) / PITCH * TURN }
  /** As far round as it is written. */
  get written(): number { return this.#to }

  /** Write some more, for about this many milliseconds. */
  work(ms: number): void {
    const until = performance.now() + ms
    while (!this.#done && performance.now() < until) if (this.#writing!.next().done) this.#done = true
  }

  /** The length of the line up to a place, near enough to move along it evenly. */
  along(round: number): number { return this.#o.inner * round + PITCH * round * round / (2 * TURN) }
  /** The place that far along it. */
  place(length: number): number {
    const a = PITCH / (2 * TURN), b = this.#o.inner
    return (Math.sqrt(b * b + 4 * a * Math.max(0, length)) - b) / (2 * a)
  }

  #far(round: number, aside = 0): number {
    const out = this.#o.inner + PITCH * round / TURN + aside
    // A hand never draws a true circle. The same unevenness every time round, so no turn crosses another.
    const give = Math.min(1, Math.max(0, out - this.#o.inner) / 140)
    const at = round + 0.7
    return out * (1 + give * (0.020 * Math.sin(2 * at) + 0.014 * Math.sin(3 * at + 1.9) + 0.006 * Math.sin(7 * at)))
  }
  #spot(round: number, aside = 0): Spot {
    const far = this.#far(round, aside), angle = (this.#o.rtl ? -round : round) - Math.PI / 2
    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far }
  }

  *#write(ink: CanvasRenderingContext2D): Generator<void> {
    const { voices, rtl, family, grain, outer } = this.#o
    const strip = this.#strip.getContext('2d')
    if (!strip) return
    ink.setTransform(grain, 0, 0, grain, outer * grain, outer * grain)
    ink.imageSmoothingQuality = 'high'
    ink.lineWidth = 0.9
    ink.globalAlpha = 1
    const tall = PITCH + 6, end = this.end
    for (let at = 0; ; at++) {
      if (at >= voices.length && !this.#o.fill) return
      const from = this.#to
      let out = false
      const { words: said, by = '' } = voices[at % voices.length]!
      const parts = [...chunks(said).map(words => ({ words, font: `italic 400 ${SIZE}px ${family}` })), ...chunks(by).map(words => ({ words, font: `600 ${SIZE - 3}px ${family}` }))]
      for (const [part, { words, font }] of parts.entries()) {
        // A name stands a little off from what was said.
        if (part && font !== parts[part - 1]!.font) this.#to += 10 / this.#far(this.#to)
        strip.font = font
        const wide = Math.ceil(strip.measureText(words).width)
        if (!wide) continue
        this.#strip.width = Math.ceil((wide + 8) * grain); this.#strip.height = Math.ceil(tall * grain)
        strip.setTransform(grain, 0, 0, grain, 0, 0)
        strip.font = font; strip.textBaseline = 'middle'; strip.direction = rtl ? 'rtl' : 'ltr'; strip.textAlign = rtl ? 'right' : 'left'
        strip.fillText(words, rtl ? wide + 4 : 4, tall / 2)
        for (let x = 0; x < wide; x += STEP) {
          if (this.#to >= end) { out = true; break }
          const here = this.#spot(this.#to), next = this.#to + STEP / Math.max(8, this.#far(this.#to)), there = this.#spot(next)
          const cut = rtl ? wide + 4 - x - STEP : 4 + x
          ink.save()
          ink.translate(here.x, here.y)
          ink.rotate(rtl ? Math.atan2(here.y - there.y, here.x - there.x) : Math.atan2(there.y - here.y, there.x - here.x))
          // A little over its own width: the outside of a bend is longer than its middle.
          ink.drawImage(this.#strip, Math.max(0, cut - 0.3) * grain, 0, (STEP + 0.6) * grain, tall * grain, rtl ? -STEP - 0.3 : -0.3, -tall / 2, STEP + 0.6, tall)
          ink.restore()
          this.#to = next
        }
        if (out) break
        yield
      }
      this.#ends.push({ from, to: this.#to, voice: at % voices.length })
      if (out) return
      const last = at === voices.length - 1 && !this.#o.fill
      if (last) return
      // The line goes on to the next voice.
      const gap = this.#to + GAP / this.#far(this.#to), clear = 6 / this.#far(this.#to)
      if (gap >= end) return
      ink.globalAlpha = 0.55
      ink.stroke(this.#run(this.#to + clear, gap - clear))
      ink.globalAlpha = 1
      this.#to = gap
    }
  }

  /** The bare line, from one place to another. */
  #run(from: number, to: number): Path2D {
    const path = new Path2D()
    for (let at = from, first = true; ; at = Math.min(to, at + 0.09)) {
      const { x, y } = this.#spot(at)
      if (first) path.moveTo(x, y); else path.lineTo(x, y)
      first = false
      if (at >= to) return path
    }
  }
  /** Everything between two places on the line, as wide as a turn of it. */
  #band(from: number, to: number): Path2D {
    const path = new Path2D(), steps = Math.max(2, Math.ceil((to - from) / 0.12))
    for (let at = 0; at <= steps; at++) { const { x, y } = this.#spot(from + (to - from) * at / steps, PITCH / 2); if (at) path.lineTo(x, y); else path.moveTo(x, y) }
    for (let at = steps; at >= 0; at--) { const { x, y } = this.#spot(from + (to - from) * at / steps, -PITCH / 2); path.lineTo(x, y) }
    path.closePath()
    return path
  }

  /**
   * Lay it with its middle where the context stands. `to`: as far round as it
   * is shown written. `bare`: how plainly the rest of the line shows. `lit`:
   * the one voice that is, the others standing back.
   */
  lay(ink: CanvasRenderingContext2D, scale: number, to: number, bare: number, lit: number | null): void {
    const { outer } = this.#o, shown = Math.min(to, this.#to), full = ink.globalAlpha
    const picture = (): void => ink.drawImage(this.#canvas, -outer, -outer, outer * 2, outer * 2)
    if (shown > 0.001) {
      ink.save()
      if (shown < this.#to) ink.clip(this.#band(0, shown))
      const one = lit === null ? undefined : this.#ends.find(each => each.voice === lit)
      ink.globalAlpha = full * (one ? 0.3 : 1)
      picture()
      if (one) { ink.globalAlpha = full; ink.clip(this.#band(one.from, one.to)); picture() }
      ink.restore()
    }
    if (bare > 0.01 && shown < this.end) {
      ink.save()
      ink.globalAlpha = full * bare
      ink.lineWidth = 0.9 / scale
      ink.stroke(this.#run(Math.min(this.end, shown + (shown ? 18 / this.#far(shown) : 0)), this.end))
      ink.restore()
    }
  }

  /** Where the pen is, at a place. */
  pen(round: number): Spot { const at = Math.min(round, this.#to); return this.#spot(at + 9 / this.#far(at)) }

  /** The voice at a point from the middle; null where none is. */
  hit(x: number, y: number): number | null {
    const turned = ((Math.atan2(y, x) + Math.PI / 2) * (this.#o.rtl ? -1 : 1) % TURN + TURN) % TURN
    let best: VoiceAt | null = null, near = PITCH * 0.75
    for (let round = turned; round <= this.#to; round += TURN) {
      const off = Math.abs(Math.hypot(x, y) - this.#far(round))
      // Between two voices is the one before: a finger is wider than the gap.
      const one = off < near ? [...this.#ends].reverse().find(each => round >= each.from) : undefined
      if (one) { best = one; near = off }
    }
    return best?.voice ?? null
  }

  drop(): void { this.#canvas.width = this.#canvas.height = this.#strip.width = this.#strip.height = 0; this.#done = true }
}

/** Text in lengths a canvas can hold, cut only between words where there are any. */
export function chunks(text: string): string[] {
  const out: string[] = []
  let rest = text.replace(/\s+/g, ' ').trim()
  while (rest.length > CHUNK) {
    const space = rest.lastIndexOf(' ', CHUNK)
    const at = space > 0 ? space + 1 : [...rest.slice(0, CHUNK)].join('').length
    // Never through the middle of one character.
    const cut = /[\uD800-\uDBFF]$/.test(rest.slice(0, at)) ? at - 1 : at
    out.push(rest.slice(0, cut)); rest = rest.slice(cut)
  }
  if (rest) out.push(rest)
  return out
}

// ── what is shown ───────────────────────────────────────────────────────────

/** One laying of the line. */
export interface LinePose {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly alpha: number
  /** How much of it is written, 0 to 1, along its length. */
  readonly written: number
  /** How plainly the rest of it shows. */
  readonly bare: number
}

/** The colour of the writing at a part of the way out (0 to 1) across `reach` dots, and of the pen. */
export interface LineInk { readonly reach: number; at(out: number): string; readonly pen: string }
/** Where the writing gives way to what is read over it: clear at the first place, gone at the second. */
export interface LineClear { readonly from: Spot; readonly to: Spot }

export function drawLines(
  ink: CanvasRenderingContext2D, size: { readonly w: number; readonly h: number; readonly grain: number },
  line: WrittenLine, poses: readonly LinePose[], turned: number, inks: LineInk, clear: LineClear | null, lit: number | null = null,
): void {
  const { w, h, grain } = size
  ink.setTransform(grain, 0, 0, grain, 0, 0)
  ink.clearRect(0, 0, w, h)
  ink.imageSmoothingQuality = 'high'
  const pens: (Spot & { alpha: number })[] = []
  const total = line.along(line.whole ? line.written : line.end)
  for (const pose of poses) {
    if (pose.alpha < 0.01 || pose.scale < 0.01) continue
    const to = line.place(total * pose.written)
    ink.save()
    ink.translate(pose.x, pose.y); ink.rotate(turned); ink.scale(pose.scale, pose.scale)
    ink.globalAlpha = pose.alpha
    line.lay(ink, pose.scale, to, pose.bare, lit)
    ink.restore()
    if (to > 0.01 && (pose.written < 0.999 || pose.bare > 0.01)) {
      const at = line.pen(to), cos = Math.cos(turned), sin = Math.sin(turned)
      pens.push({ x: pose.x + (at.x * cos - at.y * sin) * pose.scale, y: pose.y + (at.x * sin + at.y * cos) * pose.scale, alpha: pose.alpha })
    }
  }
  const main = poses[0]!
  // The writing is ink of whatever colour falls there: warm near the middle, quiet far from it.
  const light = ink.createRadialGradient(main.x, main.y, 0, main.x, main.y, inks.reach)
  for (let out = 0; out <= 10; out++) light.addColorStop(out / 10, inks.at(out / 10))
  ink.globalCompositeOperation = 'source-in'
  ink.fillStyle = light
  ink.fillRect(0, 0, w, h)
  ink.globalCompositeOperation = 'source-over'
  ink.fillStyle = inks.pen
  for (const pen of pens) { ink.globalAlpha = pen.alpha; ink.beginPath(); ink.arc(pen.x, pen.y, 3.5, 0, TURN); ink.fill() }
  ink.globalAlpha = 1
  if (!clear) return
  const fade = ink.createLinearGradient(clear.from.x, clear.from.y, clear.to.x, clear.to.y)
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)')
  ink.globalCompositeOperation = 'destination-out'
  ink.fillStyle = fade
  ink.fillRect(0, 0, w, h)
  ink.globalCompositeOperation = 'source-over'
}
