// revolucionstyle.com/decor/kit/parts/drawn/drawn-pictures.ts
//
// THE PICTURES OF A LIST'S ANSWERS (decor.ts `AnswerPictures`), for every
// list the drawing room has rows for. This is the door to the drawing
// room and the only file of it anything else needs:
//
//   const pictures = drawnPictures('flavour')      // null: no such list
//   pictures.has('cedar')                          // true
//   pictures.has('my own', 'cedar')                // true: it is like cedar
//   pictures.has('my own')                         // false: words only
//   pictures.still('cedar')                        // the shipped picture's signature
//   answerPicture(box, pictures).show(ask)         // kit/answer-picture
//
// SMALL, AND IT LOADS NOTHING THAT DRAWS. It holds the rows (data) and
// knows the stills by name. The drawing itself (the table, the window,
// every thing) is in drawn-paint.ts and comes by `import()` the first time
// `ready` is asked: with the first chooser, never at start. Until it has
// come, `paint` answers a canvas of no size and the still stays.

import type { AnswerPictureAsk, AnswerPictures } from '../../decor.js'
import type { PaintCanvas } from '../../canvas-texture.js'
import type { Spread } from '../../spread.js'
import type { DecorSource } from '../../texture-cache.js'
import { shippedSignature } from '../../shipped/shipped.js'
import { PictureRows } from './rows.js'
import type { PlanAsk } from './compose.js'
import type { DrawnPainter } from './drawn-paint.js'
import BURN from './burn-pictures.json' with { type: 'json' }
import CUT from './cut-pictures.json' with { type: 'json' }
import DRAW from './draw-pictures.json' with { type: 'json' }
import FLAVOUR from './flavour-pictures.json' with { type: 'json' }
import LIGHT from './light-pictures.json' with { type: 'json' }
import MOMENT from './moment-pictures.json' with { type: 'json' }
import PAIRING from './pairing-pictures.json' with { type: 'json' }
import STRENGTH from './strength-pictures.json' with { type: 'json' }
import TIMEPIECE from './timepiece-pictures.json' with { type: 'json' }
import VITOLA from './vitola-pictures.json' with { type: 'json' }
import WRAPPER from './wrapper-pictures.json' with { type: 'json' }

/** Counted up when what is painted for the same row changes. */
export const DRAWN_VERSION = 1

/** Where the stills lie, as the delivery names them (kit/shipped). */
export const STILLS = 'revolucionstyle.com/decor/kit/parts/drawn/stills'

/** A still's name in the delivery. */
export const stillName = (word: string, id: string): string => `${STILLS}/${word}/${id}.webp`

/** Every list's rows, as shipped. */
export const PICTURE_FILES: readonly unknown[] = [WRAPPER, VITOLA, BURN, LIGHT, CUT, DRAW, STRENGTH, PAIRING, MOMENT, TIMEPIECE, FLAVOUR]

/** An aspect's pictures, and what the slot (kit/answer-picture) asks of
 *  them beyond the contract. */
export interface DrawnPictures extends AnswerPictures {
  readonly word: string
  /** The room a row's picture is composed for, CSS pixels: ask in these
   *  proportions and the picture is as it was designed. */
  readonly room: readonly [wide: number, high: number]
  /** Every id that has a row. */
  ids(): readonly string[]
  /** Bring the drawing and what this ask's picture needs. True when
   *  `paint(ask)` will paint; false where only the still is ever shown. */
  ready(ask: AnswerPictureAsk): Promise<boolean>
  /** Keep the GPU's window open between pictures while a chooser is open;
   *  the answer gives it back. */
  hold(): () => void
  /** True while a painting waits on the GPU: a step of it now would do
   *  nothing, so whoever spends it a frame at a time stops for this frame. */
  waiting(): boolean
}

/** Whether pictures are the drawing room's: they can be made ready and held. */
export const isDrawnPictures = (pictures: unknown): pictures is DrawnPictures =>
  typeof pictures === 'object' && pictures !== null
  && typeof (pictures as Partial<DrawnPictures>).ready === 'function' && typeof (pictures as Partial<DrawnPictures>).hold === 'function'

/** How the drawing is brought. Given in a spec; live, an `import()`. */
export type BringPainter = () => Promise<DrawnPainter>

let bringing: Promise<DrawnPainter> | null = null
const bringLive: BringPainter = () => (bringing ??= import('./drawn-paint.js').then(drawing => new drawing.DrawnPainter()))

function* nothing(): Spread<PaintCanvas> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 0
  return { canvas, ctx: canvas.getContext('2d') as CanvasRenderingContext2D }
}

/** One list's pictures over its rows. */
export function picturesOver(rows: PictureRows, bring: BringPainter = bringLive, signatureOf: (name: string) => string | null = shippedSignature): DrawnPictures {
  let painter: DrawnPainter | null = null
  const wears = (ask: AnswerPictureAsk): string | undefined => {
    const said = rows.wears ? ask.read?.(rows.wears) : undefined
    const first = said?.find(one => typeof one === 'string' && one.length > 0)
    return typeof first === 'string' ? first : undefined
  }
  const dark = (ask: AnswerPictureAsk): boolean => {
    const c = /^#[0-9a-f]{6}$/i.test(ask.look.ground) ? ask.look.ground : '#ffffff'
    return parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16) < 300
  }
  const planAsk = (ask: AnswerPictureAsk): PlanAsk => ({
    id: ask.id, like: ask.like, seed: ask.seed >>> 0, width: ask.width, height: ask.height, dark: dark(ask), wears: wears(ask),
  })
  return {
    word: rows.word,
    room: rows.room,
    ids: () => rows.ids(),
    has: (id, like) => rows.rowFor(id, like) !== null,
    still: id => (rows.row(id) ? signatureOf(stillName(rows.word, id)) : null),
    source: ask => ({
      painter: 'drawn', version: DRAWN_VERSION, word: rows.word, draws: rows.draws,
      row: (rows.rowFor(ask.id, ask.like) ?? null) as DecorSource,
      seed: ask.seed >>> 0, width: ask.width, height: ask.height, dark: dark(ask), wears: wears(ask) ?? rows.leaf,
    }),
    paint: ask => (painter ? painter.paint(rows, planAsk(ask)) : nothing()),
    waiting: () => painter?.waiting() ?? false,
    async ready(ask) {
      if (rows.rowFor(ask.id, ask.like) === null) return false
      try {
        painter ??= await bring()
        return await painter.ready(rows, planAsk(ask))
      } catch {
        return false
      }
    },
    hold() {
      let giveBack: (() => void) | null = null
      let given = false
      void bring().then(brought => {
        painter ??= brought
        if (!given) giveBack = brought.hold()
      }).catch(() => undefined)
      return () => {
        given = true
        giveBack?.()
        giveBack = null
      }
    },
  }
}

const BY_WORD = new Map<string, DrawnPictures>()
for (const file of PICTURE_FILES) {
  const rows = new PictureRows(file)
  if (rows.word && rows.draws) BY_WORD.set(rows.word, picturesOver(rows))
}

/** The words the drawing room has pictures for. */
export const drawnWords = (): readonly string[] => [...BY_WORD.keys()]

/** A list's pictures by its word; null for a word nobody drew. */
export const drawnPictures = (word: string): DrawnPictures | null => BY_WORD.get(word) ?? null
