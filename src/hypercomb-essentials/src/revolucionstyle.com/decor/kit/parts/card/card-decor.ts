// revolucionstyle.com/decor/kit/parts/card/card-decor.ts
//
// THE CARD, AS A TRAIT: a paper card on thick stock standing in the room,
// under its own word, `card`, as a PROP (documentation/journal-traits-and-
// units.md, section 3.2; W3-R04). It is the journal's one card: the card the
// picker drawer deals (card.ts) and the card that chooses the room
// (settings/pick), here standing on a tile of its own. It imports no
// artifact and no frame; a tile swaps it by naming another module's
// signature in its decor settings (D-38), like any trait.
//
// WHAT IT SHOWS. What its tile keeps (card-words.ts `CARD_SCHEMA`): its
// words printed on it, a line pencilled under them, a picture in a window
// above them (a signature, laid when the hive holds it), and whether it lies
// chosen (framed in gilt, ticked in wax). It comes as large as a card in a
// hand, in a small pile, or on a wall (`size`).
//
// HANDLED, NOT A FORM. Under the pointer it rises, tips toward the hand and
// grows a little, its shadow lengthening; carried, it rises higher; pressed,
// it sinks and comes back, and, where it has a back (`back`), it turns over
// on its upright to show it, and pressed again turns face up. With less
// motion asked for it is where it goes at once. The keys turn it too
// (`acts`).
//
// EVERY COLOUR IS THE LOOK'S (card-face.ts); the shadow is the room's.

import type { Texture } from 'pixi.js'
import {
  decorDefaults, decorProps,
  type DecorAct, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorPropsOf, type DecorSpoken,
} from '../../decor.js'
import { Owned } from '../../dispose.js'
import { blankCanvas, canvasTexture, refreshTexture, type Ctx2D } from '../../canvas-texture.js'
import { drawPicture, pictureBlob, pictureEdgeFor } from '../../pictures.js'
import { LOOK, type Tier } from '../../../look/journal-look.js'
import { makeCardBody, type CardHand, type CardMeasure } from './card-body.js'
import { cardFaceBytes, paintCardBack, paintCardFace } from './card-face.js'
import { CARD_KEYS, CARD_SCHEMA, CARD_WORD, cardEnglish, cardWord, type CardSchema } from './card-words.js'
import type { CardSize } from './card.js'

type PixiLib = typeof import('pixi.js')
export type CardProps = DecorPropsOf<CardSchema>

/** How large a card is, in its own units, for each size: the room card's
 *  proportion (settings/pick), thick stock all alike. */
export const CARD_MEASURE: Readonly<Record<CardSize, CardMeasure>> = Object.freeze({
  hand: Object.freeze({ width: 0.9, height: 1.18, depth: 0.06 }),
  small: Object.freeze({ width: 1.2, height: 1.575, depth: 0.07 }),
  full: Object.freeze({ width: 1.6, height: 2.1, depth: 0.08 }),
})
/** How finely a face is painted at each tier, as px per unit of the card. */
export const CARD_PX_PER_UNIT: Readonly<Record<Tier, number>> = Object.freeze({ high: 200, mid: 140, low: 100 })
/** The room it takes beyond itself, for the rise under the hand. */
const ROOM = Object.freeze({ x: 0.3, y: 0.3, z: 0.42 })

const readProps = (given?: Partial<CardProps>): CardProps =>
  ({ ...decorDefaults(CARD_SCHEMA), ...decorProps(CARD_SCHEMA, given ?? {}).props }) as CardProps

/** A face's size in px, in the card's own proportion. */
const pixelsOf = (size: CardMeasure, tier: Tier): readonly [number, number] => {
  const per = CARD_PX_PER_UNIT[tier]
  return [Math.round(size.width * per), Math.round(size.height * per)]
}

/** One card, made: a decoration, its hand and whether it lies turned. */
export interface CardInstance extends DecorInstance<CardProps> {
  readonly hand: CardHand
  readonly turned: boolean
  readonly showing: CardProps
  readonly spoken: DecorSpoken
  hovered(on: boolean): void
  carried(on: boolean): void
}

/** A side of a card: painted on a canvas where the page has one, else held
 *  as numbers. */
interface Side {
  readonly texture: Texture
  paint(): void
}

function sideOf(context: DecorContext, owned: Owned, W: number, H: number, draw: (ctx: Ctx2D) => void, bytes: () => Uint8Array): Side {
  let made: ReturnType<typeof blankCanvas> | null = null
  if (typeof document !== 'undefined') {
    try { const tried = blankCanvas(W, H); made = tried.ctx ? tried : null } catch { made = null }
  }
  if (made) {
    const { canvas, ctx } = made
    draw(ctx!)
    const texture = owned.texture(canvasTexture(context, canvas, { repeat: false, anisotropy: 4 }))
    return { texture, paint: () => { ctx!.clearRect(0, 0, W, H); draw(ctx!); refreshTexture(texture) } }
  }
  const pixi = context.pixi as PixiLib
  const source = new pixi.BufferImageSource({
    resource: bytes(), width: W, height: H, format: 'rgba8unorm',
    autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'clamp-to-edge',
  })
  const texture = owned.texture(new pixi.Texture({ source }))
  return { texture, paint: () => { source.resource = bytes(); source.update() } }
}

/** Make one card. Exported for the spec and harnesses. */
export function makeCard3d(context: DecorContext, given?: Partial<CardProps>): CardInstance {
  const scene = context.scene
  const tier: Tier = scene?.tier ?? 'high'
  const look = scene?.look ?? LOOK
  const calm = (): boolean => !!scene?.calm
  const node = new context.p3d.Container3D()
  node.label = `journal:${CARD_WORD}`

  // What it was made as stays: its size, and whether it has a back, are its
  // build; a change to either makes it again (`set`).
  let props = readProps(given)
  let gone = false
  let picture: (CanvasImageSource & { width: number; height: number }) | null = null
  let asked = ''
  let built: ReturnType<typeof build> | null = null

  /** One build of the card: its own shapes, pictures and shadows, given
   *  back together when it is made again or let go. */
  function build() {
    const owned = new Owned()
    const size = CARD_MEASURE[props.size]
    const [W, H] = pixelsOf(size, tier)
    let faceBytes: Uint8Array | undefined
    const face = sideOf(context, owned, W, H,
      ctx => { paintCardFace(ctx, W, H, { title: props.title, note: props.note, window: !!props.picture, picture, chosen: props.chosen }, look) },
      () => (faceBytes = cardFaceBytes(W, H, !!props.picture, false, faceBytes)))
    const back = props.back
      ? sideOf(context, owned, W, H, ctx => { paintCardBack(ctx, W, H, look) }, () => cardFaceBytes(W, H, false, true))
      : null
    const body = makeCardBody(context, owned, {
      size, face: face.texture, back: back?.texture ?? null, label: `journal:${CARD_WORD}`, look, tier, calm, seed: 31,
    })
    node.addChild(body.node)
    return { owned, face, body }
  }
  const unbuild = (made: ReturnType<typeof build>): void => {
    try { made.body.dispose() } finally { made.owned.release(made.body.node) }
  }
  built = build()

  /** Bring the picture its tile names, and lay it in the window when it comes. */
  const fetchPicture = (): void => {
    const sig = props.picture
    if (sig === asked) return
    asked = sig
    picture = null
    if (!sig) return
    void (async () => {
      const blob = await pictureBlob(context, sig)
      if (!blob || gone || asked !== sig) return
      let drawn: HTMLCanvasElement | null = null
      try { drawn = await drawPicture(blob, pictureEdgeFor(context)) } catch { drawn = null }
      if (!drawn || gone || asked !== sig) return
      picture = drawn
      built?.face.paint()
    })()
  }
  fetchPicture()

  /** A word of the card's in the participant's language: the scene's where
   *  it says it, else the journal's (`cardWord`). */
  const said = (key: string): string => {
    const inScene = scene?.t?.(key)
    return inScene && inScene !== key ? inScene : cardWord(key)
  }
  const spoken = (): DecorSpoken => ({ title: [props.title, props.note].filter(Boolean).join('. ') || said(CARD_KEYS.label) })
  const turnOver = (): void => {
    if (gone || !built) return
    built.body.press()
    built.body.turn()
  }
  const acts: readonly DecorAct[] = Object.freeze([{
    get key() { return built?.body.turned ? CARD_KEYS.faceUp : CARD_KEYS.turn },
    get label() { return cardEnglish(built?.body.turned ? CARD_KEYS.faceUp : CARD_KEYS.turn) },
    ready: (): boolean => !gone && props.back,
    run: (): void => { turnOver() },
  }])

  return {
    node,
    get extent() {
      const size = CARD_MEASURE[props.size]
      return { x: size.width + ROOM.x, y: size.height + ROOM.y, z: size.depth + ROOM.z }
    },
    rest: Object.freeze({ yaw: 0, pitch: 0.1, sway: 0 }),
    portable: true,
    acts,
    get showing() { return props },
    get spoken() { return spoken() },
    get hand() { return built?.body.hand ?? 'rest' },
    get turned() { return built?.body.turned ?? false },
    hovered: (on: boolean): void => { if (!gone) built?.body.hovered(on) },
    carried: (on: boolean): void => { if (!gone) built?.body.carried(on) },
    update: (seconds: number, time: number): void => { if (!gone) built?.body.update(seconds, time) },
    tap: (): void => {
      if (gone || !built) return
      if (props.back) turnOver()
      else built.body.press()
    },
    set(next: Partial<CardProps>): void {
      if (gone || !built) return
      const before = props
      props = readProps({ ...props, ...next })
      if (props.size !== before.size || props.back !== before.back || !!props.picture !== !!before.picture) {
        // Made again, in the same node, face up. The picture is asked for
        // first, so a face made again never shows the picture of the
        // signature it was named before.
        fetchPicture()
        const old = built
        built = build()
        unbuild(old)
        return
      }
      fetchPicture()
      if (props.title !== before.title || props.note !== before.note || props.chosen !== before.chosen || props.picture !== before.picture) built.face.paint()
    },
    dispose(): void {
      if (gone) return
      gone = true
      try { if (built) unbuild(built) } finally { built = null; node.destroy({ children: true }) }
    },
  }
}

/** The card, as an artifact: a prop under its own word, pictured as it rests. */
export const cardDecor: DecorArtifactV2<CardSchema> = Object.freeze({
  name: CARD_WORD,
  label: cardEnglish(CARD_KEYS.label),
  labelKey: CARD_KEYS.label,
  hint: cardEnglish(CARD_KEYS.hint),
  hintKey: CARD_KEYS.hint,
  role: 'prop' as const,
  schema: CARD_SCHEMA,
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: CardProps) => makeCard3d(context, props),
})
