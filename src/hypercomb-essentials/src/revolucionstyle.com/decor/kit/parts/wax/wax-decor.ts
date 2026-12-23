// revolucionstyle.com/decor/kit/parts/wax/wax-decor.ts
//
// THE WAX MARK, AS A TRAIT: a pressed seal of wax lying on the desk under its
// own word, `wax`, standing as a PROP (documentation/journal-traits-and-
// units.md, section 3.3; W3-R05). It is the kit's wax mark standing on its
// own: the puddle (wax-shape.ts) with the die's face painted in it
// (wax-paint.ts), the same wax the seals and the stamp are pressed in. It
// imports no artifact and no frame; a tile swaps it by naming another
// module's signature in its decor settings (D-38), like any trait.
//
// WHAT IT LOOKS LIKE. A puddle of the house's red wax with an uneven spread
// edge, a rim raised where the die met it and the die's face pressed in the
// middle: a beaded ring (`beads`) round the house's hexagon, the
// participant's initials, a tick, or nothing (`emblem`, `initials`). The
// face stands in relief where the renderer can carry it, lit from the key.
// Fresh (`pressed`) it shines at its crown; set, it shows its clouds.
//
// HANDLED, NOT A FORM. Under the pointer it rises and tips toward the hand,
// its shadow lengthening; carried, more so. Pressed, it sinks under the
// hand and comes back, as a seal does. With less motion asked for, it lands
// where it goes at once. The keys do the same (`acts`).
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`).

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import {
  decorDefaults, decorProps,
  type DecorAct, type DecorArtifactV2, type DecorContext, type DecorInstance, type DecorSpoken,
} from '../../decor.js'
import { Owned } from '../../dispose.js'
import type { LatheArrays } from '../../lathe.js'
import { blankCanvas, canvasTexture } from '../../canvas-texture.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MOTION, easeAt, mix, toNumber, type Look, type Tier } from '../../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../../look/light.js'
import { MATERIAL_MAP_SIZE, materialSupport, reliefToNormalMap } from '../../../look/materials.js'
import { WAX_SCHEMA, waxEmblemOf, waxLetters, waxSeed, type WaxProps } from './wax.js'
import { paintWaxFace, paintWaxRelief } from './wax-paint.js'
import { waxFace, waxPuddle, type WaxPuddleOptions } from './wax-shape.js'
import { en as ENGLISH } from './words/words.json'

/** The word it is asked for by. */
export const WAX_WORD = 'wax'

/** What it varies by: the wax mark's own description (wax.ts). */
export { WAX_SCHEMA }

/** Every key it says, in its own fragment (words/words.json). */
export const WAX_KEYS = Object.freeze({
  label: 'journal.wax.label',
  short: 'journal.wax.short',
  hint: 'journal.wax.hint',
  press: 'journal.wax.press',
  initials: 'journal.wax.initials',
} as const)

/** The English of a key, from its own fragment. */
export const waxEnglish = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

/** How thick it lies, and the room it takes, centred on its node. */
const PUDDLE: WaxPuddleOptions = Object.freeze({ radius: 1, thick: 0.28 })
const EXTENT = Object.freeze({ x: 2.2, y: 2.2, z: 0.6 })
/** The footprint its shadow is cast from: inside the spread edge, which is
 *  thin and casts almost nothing. */
const SHADOW_FOOT = 1.8
/** Where a shadow lies: a breath behind its back. */
const UNDER = 0.01
/** How far it rises toward the hand, carried, and how far it tips; how deep
 *  a press sinks it, and how long it takes to come back, in seconds. */
const LIFT = Object.freeze({ hover: 0.3, carried: 0.8 })
const TIP = 0.16
const SINK = Object.freeze({ depth: 0.08, span: 0.32 })
/** The most of its strength a lifted shadow is shown at. */
const LIFTED_STRENGTH = 0.7

/** Props as given, every field present: a value its field takes, else the default. */
const readProps = (given?: Partial<WaxProps>): WaxProps =>
  ({ ...decorDefaults(WAX_SCHEMA), ...decorProps(WAX_SCHEMA, given ?? {}).props }) as WaxProps

/** A move of one number toward another over a span of scene time. */
interface Move { readonly from: number; readonly to: number; readonly start: number; readonly span: number }
const at = (move: Move, time: number): number => {
  if (move.span <= 0) return move.to
  const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
  return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
}

/** What it says it painted: its initials where its die carries them, else
 *  what it is called. */
export const waxSpoken = (props: Pick<WaxProps, 'emblem' | 'initials'>, label: string, initials: (letters: string) => string): DecorSpoken => {
  const letters = waxEmblemOf(props) === 'initials' ? waxLetters(props.initials) : ''
  return { title: letters ? initials(letters) : label }
}

/** How finely its face is painted at a tier: never so coarse that its
 *  emblem blurs at desk size. */
const faceSize = (tier: Tier): number => Math.max(128, MATERIAL_MAP_SIZE[tier])

/** A picture held as numbers, as a texture, smoothed, with smaller copies. */
function bytesTexture(pixi: DecorContext['pixi'], bytes: Uint8Array, size: number): Texture {
  return new pixi.Texture({
    source: new pixi.BufferImageSource({
      resource: bytes, width: size, height: size, format: 'rgba8unorm',
      autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'clamp-to-edge',
    }),
  })
}

/** A shadow that fades with the pose. */
interface Fade {
  readonly made: ContactShadow
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}
const fadeOf = (made: ContactShadow): Fade => ({
  made,
  alphas: made.node.children.map(child => { const material = (child as unknown as P.Mesh3D).material; return { material, alpha: material.alpha } }),
  weight: 1,
})
function fadeTo(fade: Fade, weight: number): void {
  const w = Math.max(0, Math.min(1, weight))
  if (Math.abs(fade.weight - w) < 1e-4) return
  fade.weight = w
  fade.made.node.visible = w > 1e-3
  for (const one of fade.alphas) one.material.alpha = one.alpha * w
}

// ── the instance ──────────────────────────────────────────────────────

/** One wax mark, made: a decoration, and what a frame or a spec reads of it. */
export interface WaxInstance extends DecorInstance<WaxProps> {
  readonly showing: WaxProps
  readonly spoken: DecorSpoken
  hovered(on: boolean): void
  carried(on: boolean): void
  tap(part?: P.Container3D): void
  set(props: Partial<WaxProps>): void
}

/** Make one wax mark. */
export function makeWax3d(context: DecorContext, given?: Partial<WaxProps>): WaxInstance {
  const { pixi, p3d, scene } = context
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const say = (key: string, params?: Readonly<Record<string, string>>): string => {
    try { const said = scene?.t(key, params ? { ...params } : undefined); if (said && said !== key) return said } catch { /* the scene went */ }
    return waxEnglish(key).replace(/\{(\w+)\}/g, (_, name: string) => params?.[name] ?? '')
  }
  const support = materialSupport(context)
  const full = support.floatColourBuffer && tier !== 'low'
  const owned = new Owned()
  let props = readProps(given)
  let gone = false

  const node = new p3d.Container3D()
  node.label = 'journal:wax'
  // `body` rises, tips and sinks; the shadows stay where it lies.
  const body = new p3d.Container3D({ parent: node })
  body.label = 'journal:wax:body'

  // Two shadows, one touching and one lifted; the pose weighs them.
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const shadowOf = (level: 'contact' | 'rest', lift: number, index: number): Fade => {
    const made = makeContactShadow(context, { look, fall }, { width: SHADOW_FOOT, depth: SHADOW_FOOT, lift, level, round: true, tier })
    made.node.position.z = UNDER - index * 0.002
    node.addChildAt(made.node, 0)
    shadows.push(made)
    return fadeOf(made)
  }
  const shadows: ContactShadow[] = []
  let touching: Fade
  let lifted: Fade

  let made = new Owned()
  /** The wax and its face, for what it shows now: made again when it changes. */
  const lay = (): void => {
    for (const one of [...body.children]) { try { one.destroy({ children: true }) } catch { /* already gone */ } }
    made.release()
    made = new Owned()
    const seed = waxSeed(`${props.emblem}:${props.initials}`)
    const fresh = props.pressed === 'fresh'
    const S = faceSize(tier)
    const surface = blankCanvas(S, S)
    paintWaxFace(surface.ctx, S, props, { look, seed })
    const picture = made.texture(canvasTexture({ pixi }, surface.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) }))
    const relief = tier === 'low' ? null : paintWaxRelief(S, props)
    const normal = relief ? made.texture(bytesTexture(pixi, reliefToNormalMap(relief, S, 2.6), S)) : undefined
    const sheen = toNumber(mix(look.nameRed, look.lightKey, 0.7))
    const wax: P.BaseMaterial3D = full
      ? new p3d.Material3D({ label: 'journal:wax:full', baseColor: toNumber(look.nameRed), roughness: fresh ? 0.28 : 0.46, metallic: 0 })
      : new p3d.PhongMaterial({ label: 'journal:wax:plain', baseColor: toNumber(look.nameRed), specularColor: sheen, shininess: fresh ? 60 : 32, specularStrength: fresh ? 0.5 : 0.3 })
    const faced = { baseColor: toNumber(MAP_DATA.full), baseColorTexture: picture, normalTexture: normal, alphaMode: 'mask' as const, alphaCutoff: 0.5 }
    const face: P.BaseMaterial3D = full
      ? new p3d.Material3D({ ...faced, label: 'journal:wax:face:full', roughness: fresh ? 0.32 : 0.5, metallic: 0 })
      : new p3d.PhongMaterial({ ...faced, label: 'journal:wax:face:plain', specularColor: sheen, shininess: 30, specularStrength: 0.3 })
    const mesh = (arrays: LatheArrays, material: P.BaseMaterial3D): P.Mesh3D =>
      new p3d.Mesh3D({
        geometry: made.thing(new p3d.Geometry3D(arrays)), material: made.thing(material), parent: body,
        castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
      })
    const puddle = { ...PUDDLE, turns: tier === 'low' ? 24 : 40, seed }
    mesh(waxPuddle(puddle), wax)
    mesh(waxFace(puddle), face)
  }

  // ── how it is handled ──
  let hover = false
  let held = false
  let now = 0
  let pressedAt = -1
  const liftTarget = (): number => (held ? LIFT.carried : hover ? LIFT.hover : 0)
  let liftMove: Move = { from: 0, to: 0, start: 0, span: 0 }
  const place = (): void => {
    const lift = at(liftMove, now)
    const up = Math.min(1, lift / LIFT.carried)
    const since = pressedAt < 0 ? Infinity : now - pressedAt
    const sunk = since < SINK.span ? Math.sin((Math.PI * since) / SINK.span) : 0
    body.position.z = lift - sunk * SINK.depth
    body.rotation.x = -TIP * up
    const s = 1 - sunk * 0.04
    body.scale.set(s, s, 1)
    fadeTo(touching, 1 - up)
    fadeTo(lifted, up * LIFTED_STRENGTH)
  }
  const towards = (ms: number): void => {
    if (gone) return
    const lift = liftTarget()
    if (Math.abs(liftMove.to - lift) > 1e-6) liftMove = { from: at(liftMove, now), to: lift, start: now, span: calm() ? 0 : ms / 1000 }
    place()
  }
  const press = (): void => {
    if (gone || calm()) return
    pressedAt = now
    place()
  }

  try {
    touching = shadowOf('contact', PUDDLE.thick!, 0)
    lifted = shadowOf('rest', PUDDLE.thick! + LIFT.carried, 1)
    lay()
    place()
  } catch (error) {
    for (const one of shadows.splice(0)) { try { one.destroy() } catch { /* already gone */ } }
    made.release()
    owned.release(node)
    throw error
  }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: WAX_KEYS.press, label: waxEnglish(WAX_KEYS.press), run: (): void => { press() } },
  ])

  return {
    node,
    extent: EXTENT,
    rest: Object.freeze({ yaw: 0, pitch: 0.1, sway: 0 }),
    portable: true,
    acts,
    get showing() { return props },
    get spoken() { return waxSpoken(props, say(WAX_KEYS.label), letters => say(WAX_KEYS.initials, { letters })) },
    hovered(on: boolean): void {
      if (gone || hover === on || held) return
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
    tap(): void { press() },
    set(next: Partial<WaxProps>): void {
      if (gone) return
      const asked = readProps({ ...props, ...next })
      const changed = (Object.keys(WAX_SCHEMA) as (keyof WaxProps)[]).some(key => asked[key] !== props[key])
      props = asked
      if (changed) lay()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const one of shadows.splice(0)) { try { one.destroy() } catch { /* already gone */ } }
      try { owned.release(node) } finally { made.release() }
    },
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The wax mark, as an artifact: a prop under its own word, pictured as it rests. */
export const waxDecor: DecorArtifactV2<typeof WAX_SCHEMA> = Object.freeze({
  name: WAX_WORD,
  label: waxEnglish(WAX_KEYS.label),
  labelKey: WAX_KEYS.label,
  shortKey: WAX_KEYS.short,
  hint: waxEnglish(WAX_KEYS.hint),
  hintKey: WAX_KEYS.hint,
  role: 'prop' as const,
  schema: WAX_SCHEMA,
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: WaxProps) => makeWax3d(context, props),
})
