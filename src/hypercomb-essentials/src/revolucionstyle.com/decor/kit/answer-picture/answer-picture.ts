// revolucionstyle.com/decor/kit/answer-picture/answer-picture.ts
//
// THE PLACE ONE ANSWER'S PICTURE IS SHOWN IN: a chooser's row, a line of the
// journal's screen, a cell of the App. Whoever lays the page out makes the
// place and keeps its room; this fills it from the aspect's own pictures
// (decor.ts `AnswerPictures`) and knows no answer by name.
//
// THE ROOM IS THE CALLER'S AND NEVER MOVES. This adds only layers that lie
// over the place (`position: absolute; inset: 0`): it never sizes the place,
// never adds a word to it, and every layer is hidden from a screen reader,
// so the answer's name is its label alone. A picture that is late leaves the
// plain sheet showing and then comes in over 130 ms; one that never comes
// leaves the sheet. No spinner, no grey box, no jump.
//
// NOTHING IS PAINTED BEFORE THE FIRST FRAME. `show` only remembers the ask;
// the work starts in the next frame, so a chooser's words and rows are on
// screen first.
//
// TWO PICTURES. The STILL is shipped (kit/shipped): read by its signature,
// shown as soon as it has come. The PAINTED one is the entry's own, drawn
// from its seed: it is spent a few milliseconds a frame on THE EASEL, one
// for the whole page, so however many places are open no frame holds more
// than `FRAME_DRAW_MS` of drawing; it comes in over the still in 220 ms.
// The easel never waits on the GPU inside a frame: work that waits says so
// (`waiting`), and the easel leaves it until the next frame. A step is the
// work's own and cannot be cut short, so the easel begins none that, as long
// as its steps have lately been, would carry the frame past the cap.
// With less motion asked for, every change is a 130 ms cross fade.
//
// THE NEWEST ASK WINS. `show` again before a picture has come and the first
// is let go unseen: its work is stopped where it stands.
//
// EVERYTHING IS LET GO ON `dispose`: the layers, the work, the frame asked
// for, and the hold on the GPU's window.

import type { AnswerPictureAsk, AnswerPictures } from '../decor.js'
import type { PaintCanvas } from '../canvas-texture.js'
import type { Spread } from '../spread.js'
import { shippedBytes } from '../shipped/shipped.js'

/** A late picture comes in over this. */
export const LATE_FADE_MS = 130
/** The entry's own picture comes in over the shipped one over this. */
export const CHOSEN_FADE_MS = 220
/** With less motion asked for, every change is a cross fade of this. */
export const LESS_MOTION_FADE_MS = 130
/** The most drawing one frame may hold. */
export const FRAME_DRAW_MS = 8
/** What the easel spends in a frame: under the cap by a step's own length. */
export const EASEL_SPEND_MS = 4
/** A still that has come within this of the first frame is simply there. */
export const AT_ONCE_MS = 34

/** What is shown: the shipped picture and the entry's own over it, or the
 *  shipped one alone (a list's rows, which nobody paints live). */
export type AnswerPictureShows = 'both' | 'still'

/** One place a picture is shown in. */
export interface AnswerPictureSlot {
  /** Show this answer's picture: the shipped one where the pictures have
   *  one, the entry's own painted over it where they paint one. An answer
   *  the pictures do not have shows nothing, and the place keeps its room. */
  show(ask: AnswerPictureAsk, shows?: AnswerPictureShows): void
  /** Show nothing more, and give back everything that was made. */
  dispose(): void
}

/** A decoded picture: something a canvas can draw, with its size. */
export type DecodedPicture = CanvasImageSource & { readonly width: number; readonly height: number; close?(): void }

/** The hands a place needs. Live ones by default; a spec gives its own. */
export interface AnswerPictureHands {
  /** A shipped picture's bytes by signature; null when it cannot be had. */
  bytes(signature: string): Promise<Blob | null>
  decode(bytes: Blob): Promise<DecodedPicture | null>
  frame(run: () => void): number
  cancelFrame(asked: number): void
  now(): number
  lessMotion(): boolean
}

export const liveAnswerPictureHands: AnswerPictureHands = {
  bytes: shippedBytes,
  decode: async bytes => (typeof createImageBitmap === 'function' ? createImageBitmap(bytes).catch(() => null) : null),
  frame: run => requestAnimationFrame(run),
  cancelFrame: asked => cancelAnimationFrame(asked),
  now: () => performance.now(),
  lessMotion: () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
}

/** Pictures that can be made ready and whose window can be held open
 *  (parts/drawn `DrawnPictures`): asked for where they are there. */
interface Readied {
  ready(ask: AnswerPictureAsk): Promise<boolean>
  hold(): () => void
  /** True while a step of its painting would do nothing: it waits on the GPU. */
  waiting?(): boolean
}
const readied = (pictures: AnswerPictures): Readied | null => {
  const more = pictures as Partial<Readied>
  return typeof more.ready === 'function' && typeof more.hold === 'function' ? (more as Readied) : null
}

interface Job {
  readonly work: Spread<PaintCanvas>
  done(made: PaintCanvas | null): void
  /** True while a step of the work would do nothing. */
  readonly waiting?: () => boolean
}

/**
 * THE EASEL: every place's painting, spent a few milliseconds a frame. One
 * for the page, so the cap is the frame's and not a place's.
 */
export class Easel {
  readonly #hands: Pick<AnswerPictureHands, 'frame' | 'cancelFrame' | 'now'>
  readonly #jobs: Job[] = []
  #asked: number | null = null
  #longest = 0
  /** The longest a step has lately been: no step is begun that this would carry past the cap. */
  #step = 0

  constructor(hands: Pick<AnswerPictureHands, 'frame' | 'cancelFrame' | 'now'> = liveAnswerPictureHands) {
    this.#hands = hands
  }

  /** How much work is waiting. */
  get waiting(): number {
    return this.#jobs.length
  }

  /** The longest any frame's drawing has been, milliseconds; `again` starts
   *  the measure afresh. */
  longest(again = false): number {
    const was = this.#longest
    if (again) this.#longest = 0
    return was
  }

  /** Put work on the easel. The answer takes it off again, unfinished.
   *  `waiting`: true while a step of the work would do nothing (it waits on
   *  the GPU); the easel then spends nothing more this frame. */
  put(work: Spread<PaintCanvas>, done: (made: PaintCanvas | null) => void, waiting?: () => boolean): () => void {
    const job: Job = { work, done, waiting }
    this.#jobs.push(job)
    this.#ask()
    return () => {
      const at = this.#jobs.indexOf(job)
      if (at < 0) return
      this.#jobs.splice(at, 1)
      // let the work give back what it holds
      try { work.return(undefined as never) } catch { /* it had nothing to give back */ }
      if (!this.#jobs.length && this.#asked !== null) {
        this.#hands.cancelFrame(this.#asked)
        this.#asked = null
      }
    }
  }

  #ask(): void {
    if (this.#asked !== null || !this.#jobs.length) return
    this.#asked = this.#hands.frame(() => {
      this.#asked = null
      this.#spend()
      this.#ask()
    })
  }

  /** One frame's worth: the first work in line a step at a time, the next
   *  when it is done, until the time is spent or the work waits. One at a
   *  time, in the order they came: they share one window. */
  #spend(): void {
    const began = this.#hands.now()
    for (;;) {
      const job = this.#jobs[0]
      if (!job) break
      const before = this.#hands.now()
      let step: IteratorResult<void, PaintCanvas>
      try {
        step = job.work.next()
      } catch {
        this.#jobs.shift()
        job.done(null)
        continue
      }
      const now = this.#hands.now()
      this.#step = Math.max(this.#step * 0.995, now - before)
      if (step.done) {
        this.#jobs.shift()
        job.done(step.value)
      } else if (job.waiting?.()) break
      // enough for this frame; or a step as long as they have lately been would not fit
      if (now - began >= EASEL_SPEND_MS || now - began + this.#step > FRAME_DRAW_MS) break
    }
    this.#longest = Math.max(this.#longest, this.#hands.now() - began)
  }
}

let shared: Easel | null = null
/** The page's one easel. */
export const pageEasel = (): Easel => (shared ??= new Easel())

/** How a place is made, where the defaults are not wanted. */
export interface AnswerPictureHow {
  readonly hands?: Partial<AnswerPictureHands>
  readonly easel?: Easel
}

interface Layer {
  readonly canvas: HTMLCanvasElement
  /** When it is gone, by the hands' clock; 0 while it stays. */
  goneAt: number
}

// A picture keeps its own proportions in a place of others: whole, and to the right (a roll runs off that edge).
const LAYER = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;opacity:0;object-fit:contain;object-position:100% 50%'

/** A place for one answer's picture, inside `into`. */
export function answerPicture(into: HTMLElement, pictures: AnswerPictures, how: AnswerPictureHow = {}): AnswerPictureSlot {
  const hands: AnswerPictureHands = { ...liveAnswerPictureHands, ...how.hands }
  const easel = how.easel ?? (how.hands ? new Easel(hands) : pageEasel())
  const more = readied(pictures)
  const layers: Layer[] = []
  let turn = 0
  let gone = false
  let asked: number | null = null
  let sweeping: number | null = null
  let takeOff: (() => void) | null = null
  let giveBack: (() => void) | null = null
  let shown = ''
  /** The turn whose own painted picture is in. */
  let ownIn = 0
  /** What was last asked for, so the same ask again starts nothing. */
  let last = ''

  const drop = (layer: Layer): void => {
    layer.canvas.remove()
    layer.canvas.width = layer.canvas.height = 0
  }
  const sweep = (): void => {
    sweeping = null
    const now = hands.now()
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i]
      if (layer.goneAt && layer.goneAt <= now) {
        drop(layer)
        layers.splice(i, 1)
      }
    }
    if (!gone && layers.some(layer => layer.goneAt)) sweeping = hands.frame(sweep)
  }
  /** Everything shown goes out over `ms`. */
  const fadeOut = (ms: number): void => {
    const now = hands.now()
    for (const layer of layers) {
      if (layer.goneAt) continue
      layer.goneAt = now + Math.max(1, ms)
      layer.canvas.style.transition = ms > 0 ? `opacity ${ms}ms linear` : 'none'
      layer.canvas.style.opacity = '0'
    }
    if (sweeping === null && layers.length) sweeping = hands.frame(sweep)
  }
  /** A picture comes in over `ms`, and what was shown goes out under it. */
  const bring = (canvas: HTMLCanvasElement, ms: number): void => {
    fadeOut(ms)
    canvas.setAttribute('aria-hidden', 'true')
    canvas.setAttribute('role', 'presentation')
    canvas.style.cssText = LAYER
    if (typeof getComputedStyle === 'function' && getComputedStyle(into).position === 'static') into.style.position = 'relative'
    into.append(canvas)
    layers.push({ canvas, goneAt: 0 })
    if (ms > 0) {
      // from clear to shown, starting in the frame after it is in the page
      void canvas.offsetWidth
      canvas.style.transition = `opacity ${ms}ms linear`
    }
    canvas.style.opacity = '1'
  }
  const fade = (ms: number): number => (hands.lessMotion() ? LESS_MOTION_FADE_MS : ms)

  const begin = (ask: AnswerPictureAsk, shows: AnswerPictureShows, mine: number): void => {
    const stale = (): boolean => gone || mine !== turn
    if (!pictures.has(ask.id, ask.like)) {
      shown = ''
      fadeOut(fade(LATE_FADE_MS))
      return
    }
    const began = hands.now()
    const signature = pictures.still(ask.id) ?? (ask.like ? pictures.still(ask.like) : null)
    if (!signature) {
      if (shown) fadeOut(fade(LATE_FADE_MS))
      shown = ''
    } else if (signature !== shown) {
      void hands.bytes(signature)
        .then(bytes => (bytes ? hands.decode(bytes) : null))
        .then(picture => {
          if (!picture) return
          // let go unseen: a newer ask came, or the entry's own is already in
          if (stale() || ownIn === mine) {
            picture.close?.()
            return
          }
          const canvas = document.createElement('canvas')
          canvas.width = picture.width
          canvas.height = picture.height
          canvas.getContext('2d')?.drawImage(picture, 0, 0)
          picture.close?.()
          // the shipped picture goes under the entry's own if that is already in
          const late = hands.now() - began > AT_ONCE_MS || layers.some(layer => !layer.goneAt)
          bring(canvas, late ? fade(LATE_FADE_MS) : 0)
          shown = signature
        })
        .catch(() => undefined)
    }
    if (shows !== 'both') return
    const paint = (): void => {
      if (stale()) return
      const waits = more?.waiting ? () => more.waiting?.() ?? false : undefined
      takeOff = easel.put(pictures.paint(ask), made => {
        takeOff = null
        if (!made || made.canvas.width === 0 || stale()) {
          if (made) made.canvas.width = made.canvas.height = 0
          return
        }
        // the entry's own is now what is shown: the shipped one is asked for afresh next time
        shown = ''
        ownIn = mine
        bring(made.canvas, fade(CHOSEN_FADE_MS))
      }, waits)
    }
    if (!more) {
      paint()
      return
    }
    giveBack ??= more.hold()
    void more.ready(ask).then(can => { if (can) paint() }).catch(() => undefined)
  }

  return {
    show(ask, shows = 'both') {
      if (gone) return
      let key: string
      try { key = `${shows}|${JSON.stringify(pictures.source(ask))}` } catch { key = '' }
      if (key && key === last) return
      last = key
      const mine = ++turn
      takeOff?.()
      takeOff = null
      if (asked !== null) hands.cancelFrame(asked)
      asked = hands.frame(() => {
        asked = null
        if (!gone && mine === turn) begin(ask, shows, mine)
      })
    },
    dispose() {
      if (gone) return
      gone = true
      turn++
      if (asked !== null) hands.cancelFrame(asked)
      if (sweeping !== null) hands.cancelFrame(sweeping)
      asked = sweeping = null
      takeOff?.()
      takeOff = null
      for (const layer of layers) drop(layer)
      layers.length = 0
      giveBack?.()
      giveBack = null
      shown = last = ''
    },
  }
}
