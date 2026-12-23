// revolucionstyle.com/decor/kit/parts/tag/tag-decor.ts
//
// THE PAPER TAG, AS A TRAIT: a tag lying on the desk under its own word,
// `tag`, standing as a PROP (documentation/journal-traits-and-units.md,
// section 3.1; W3-R03). It is the kit's tag (tag.ts) in its painted form
// (tag-paint.ts) standing on its own: the same slip the seals wear in their
// box and the sheaf hangs from its pin. It imports no artifact and no frame;
// a tile swaps it by naming another module's signature in its decor settings
// (D-38), like any trait.
//
// WHAT IT LOOKS LIKE. A slip of manila with its words (`words`) and the note
// under them (`note`), printed for a flavour family (`hue`) or plain, hung by
// a punched hole, a brass eyelet or nothing (`mark`), its free corners
// die-cut or rounded (`cut`), lying at the small turn its words give it. Its
// shadow is painted with it, falling away from the key in the room's shadow.
// With no words it is a blank tag.
//
// HANDLED, NOT A FORM. Under the pointer it lifts toward the hand and tips
// toward the reader. Pressed, it stands up as chosen and wears the gilt foil
// at its far end; pressed again, it lies down. Carried, it rises higher.
// With less motion asked for, it lands where it goes at once. The keys do
// the same (`acts`).
//
// EVERY COLOUR IS THE LOOK'S: the painted form's paper, inks and brass; the
// shadow is the room's (`DecorScene.look`).

import type * as P from '@pixi/3d'
import {
  decorDefaults, decorProps,
  type DecorAct, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorSpoken,
} from '../../decor.js'
import { Owned } from '../../dispose.js'
import { canvasTexture } from '../../canvas-texture.js'
import { EASE, LOOK, MAP_DATA, MOTION, easeAt, toNumber, type Look, type Tier } from '../../../look/journal-look.js'
import { flatQuad } from '../flat-quad.js'
import { TAG_SCHEMA, tagHang, type TagProps } from './tag.js'
import { paintTag, type TagPicture } from './tag-paint.js'
import { en as ENGLISH } from './words/words.json'

/** The word it is asked for by. */
export const TAG_WORD = 'tag'

/** What it varies by: the tag's own description (tag.ts). */
export { TAG_SCHEMA }

/** Every key it says, in its own fragment (words/words.json). */
export const TAG_KEYS = Object.freeze({
  label: 'journal.tag.label',
  short: 'journal.tag.short',
  hint: 'journal.tag.hint',
  choose: 'journal.tag.choose',
} as const)

/** The English of a key, from its own fragment. */
export const tagEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** How many canvas pixels it is painted at to one centimetre, by tier. */
export const TAG_PAINT_PX: Readonly<Record<Tier, number>> = Object.freeze({ high: 160, mid: 120, low: 80 })

/** The widest a tag lies on its own, in centimetres, and how far it lifts
 *  toward the hand, and carried; how far it stands up when chosen; how far it
 *  tips toward the reader lifted, in radians. */
const MOST = 5.2
const LIFT = Object.freeze({ hover: 0.25, carried: 0.8, chosen: 0.12 })
const TIP = 0.14

/** Props as given, every field present: a value its field takes, else the default. */
const readProps = (given?: Partial<TagProps>): TagProps =>
  ({ ...decorDefaults(TAG_SCHEMA), ...decorProps(TAG_SCHEMA, given ?? {}).props }) as TagProps

/** A move of one number toward another over a span of scene time. */
interface Move { readonly from: number; readonly to: number; readonly start: number; readonly span: number }
const at = (move: Move, time: number): number => {
  if (move.span <= 0) return move.to
  const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
  return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
}

/** What it says it painted: its words, else what it is called. */
export const tagSpoken = (props: Pick<TagProps, 'words' | 'note'>, label: string): DecorSpoken => {
  const words = props.words.trim()
  const note = props.note.trim()
  return { title: words ? (note ? `${words}, ${note}` : words) : label }
}

// ── the instance ──────────────────────────────────────────────────────

/** One tag, made: a decoration, and what a frame or a spec reads of it. */
export interface TagInstance extends DecorInstance<TagProps> {
  readonly showing: TagProps
  readonly spoken: DecorSpoken
  /** The picture it wears now, for a bench or a spec. */
  readonly picture: TagPicture | null
  hovered(on: boolean): void
  carried(on: boolean): void
  tap(part?: P.Container3D): void
  set(props: Partial<TagProps>): void
}

/** Make one tag. */
export function makeTag3d(context: DecorContext, given?: Partial<TagProps>): TagInstance {
  const { pixi, p3d, scene } = context
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const label = (): string => {
    try { const said = scene?.t(TAG_KEYS.label); if (said && said !== TAG_KEYS.label) return said } catch { /* the scene went */ }
    return tagEnglish(TAG_KEYS.label)
  }
  const owned = new Owned()
  let props = readProps(given)
  let gone = false

  const node = new p3d.Container3D()
  node.label = 'journal:tag'
  // `lifter` rises and tips toward the hand; `body` hangs at its turn.
  const lifter = new p3d.Container3D({ parent: node })
  const body = new p3d.Container3D({ parent: lifter })

  let made = new Owned()
  let picture: TagPicture | null = null
  let extent = { x: 2, y: 1, z: 0.4 }

  const lay = (): void => {
    for (const one of [...body.children]) { try { one.destroy({ children: true }) } catch { /* already gone */ } }
    made.release()
    made = new Owned()
    picture = paintTag(props, look, { px: TAG_PAINT_PX[tier], most: MOST, type: 'label', seed: 7, blank: true })
    if (!picture) return
    const texture = made.texture(canvasTexture({ pixi }, picture.canvas, { repeat: false }))
    const material = made.thing(new p3d.FlatMaterial({ baseColor: toNumber(MAP_DATA.full), baseColorTexture: texture, alphaMode: 'blend', fog: false }))
    const mesh = new p3d.Mesh3D({
      geometry: made.thing(new p3d.Geometry3D(flatQuad(picture.width, picture.height))), material, parent: body,
      castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
    mesh.position.set(picture.offset.x, picture.offset.y, 0)
    body.rotation.z = (-tagHang(props.words) * Math.PI) / 180
    extent = { x: picture.width + 0.3, y: picture.height + 0.3, z: 0.4 }
  }

  // ── how it is handled ──
  let hover = false
  let held = false
  let now = 0
  const liftTarget = (): number => (held ? LIFT.carried : hover ? LIFT.hover : 0) + (props.chosen ? LIFT.chosen : 0)
  let liftMove: Move = { from: liftTarget(), to: liftTarget(), start: 0, span: 0 }
  const place = (): void => {
    const lift = at(liftMove, now)
    lifter.position.z = lift
    lifter.rotation.x = -TIP * Math.min(1, lift / LIFT.carried)
  }
  const towards = (ms: number): void => {
    if (gone) return
    const lift = liftTarget()
    if (Math.abs(liftMove.to - lift) > 1e-6) liftMove = { from: at(liftMove, now), to: lift, start: now, span: calm() ? 0 : ms / 1000 }
    place()
  }
  const choose = (): void => {
    if (gone) return
    props = { ...props, chosen: !props.chosen }
    lay()
    towards(MOTION.settle)
  }

  try { lay(); place() } catch (error) {
    made.release()
    owned.release(node)
    throw error
  }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: TAG_KEYS.choose, label: tagEnglish(TAG_KEYS.choose), run: (): void => { choose() } },
  ])

  return {
    node,
    get extent() { return extent },
    rest: Object.freeze({ yaw: 0, pitch: 0.18, sway: 0 }),
    portable: true,
    acts,
    get showing() { return props },
    get spoken() { return tagSpoken(props, label()) },
    get picture() { return picture },
    hovered(on: boolean): void {
      if (gone || hover === on) return
      hover = on
      towards(MOTION.state)
    },
    carried(on: boolean): void {
      if (gone || held === on) return
      held = on
      if (on) hover = false
      towards(MOTION.settle)
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      place()
    },
    tap(): void { choose() },
    set(next: Partial<TagProps>): void {
      if (gone) return
      const asked = readProps({ ...props, ...next })
      const changed = (Object.keys(TAG_SCHEMA) as (keyof TagProps)[]).some(key => asked[key] !== props[key])
      props = asked
      if (!changed) return
      lay()
      towards(MOTION.settle)
    },
    dispose(): void {
      if (gone) return
      gone = true
      try { owned.release(node) } finally { made.release() }
    },
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The tag, as an artifact: a prop under its own word, pictured as it rests. */
export const tagDecor: DecorArtifactV2<typeof TAG_SCHEMA> = Object.freeze({
  name: TAG_WORD,
  label: tagEnglish(TAG_KEYS.label),
  labelKey: TAG_KEYS.label,
  shortKey: TAG_KEYS.short,
  hint: tagEnglish(TAG_KEYS.hint),
  hintKey: TAG_KEYS.hint,
  role: 'prop' as const,
  schema: TAG_SCHEMA,
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: TagProps) => makeTag3d(context, props),
})
