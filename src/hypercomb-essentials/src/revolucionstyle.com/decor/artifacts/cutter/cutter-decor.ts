// revolucionstyle.com/decor/artifacts/cutter/cutter-decor.ts
//
// THE CUTTER: the `cut` aspect, how the cigar was cut.
//
// A double-guillotine cigar cutter lying on the desk (plan 8, the props): a
// brass body with the cigar's hole through it and panels set into its top,
// one blade coming in from each side, each ending in a finger loop. It is
// its own artifact (kit/decor.ts): it carries everything it is and depends
// on no other artifact and on no frame. It stands as a PROP, so the
// setting's prop anchor places it and no setting is edited for it, and it
// registers its own word (cutter.drone.ts), so the view's trait list asks for
// it with no list edited.
//
// WHAT IT TELLS THE PAGE is its aspect (cutter-words.ts): the line that
// opens `Cut:`, and the answers it ships as a starter list (straight, V-cut,
// punch, pierce), each by its id. Pressed, or carried and set down on the
// page, the scene offers those answers through the choices seam
// (scene/seams/choices.ts) and writes the one chosen: the cutter itself
// never writes, lists or chooses.
//
// WHAT IT SHOWS (motion shows state, cutter-pose.ts):
//
//   at rest     it lies still, touching the desk, with its contact shadow
//   hovered     it rises toward the hand and tips; its shadow lengthens
//   carried     higher and tipped further, its shadow soft under it
//   pressed     it snips: both arms come in, the blades cross in the hole,
//               and part again (`use`: the scene offers the answers)
//   cut         once the page says how it was cut (the scene's draft, under
//               the cutter's word), the blades snip and what was cut off
//               tumbles into the hole and lies there: a domed disc of leaf
//               for a straight cut, a wedge for a V, a little plug for a
//               punch, nothing for a pierce (cut-caps.json). Its leaf is the
//               wrapper the page says, where it says one.
//
// With less motion asked for nothing travels: a press is not a snip, a pose
// is taken at once, a cap is simply there.
//
// WHAT IT IS MADE OF. Brass, the only metal the look has (art direction 4:
// there is no silver, chrome or steel): its body and loops in the brass's
// own tint and its lower blade with them, its upper blade polished bright,
// so two blades crossed read as two plates. Its cheeks are walnut, leather or
// none (all brass), a prop of its own tile (`CUTTER_SCHEMA`), as its blades
// are straight or notched in a V. Every colour is the look's: the materials
// are the kit's presets (look/materials.ts), the shadows the look's shadow
// (look/light.ts, cast from its own shape: cutter-shadow.ts), the cap the
// look's leaf tint for its wrapper, and a punch's filler a few shades lighter.
//
// HOW IT LIES. Turned in the desk's plane (cutter-shape.ts `LIES_TURN`), as
// a thing set down lies, and looked at a little from the side and above
// (`CUTTER_REST`), so the key light rakes along its arms and over its body's top
// and runs a highlight down each chamfer. Its shadow is its own shape: the
// body's a ring, so the desk shows lit through the hole, and each arm's moves
// with its arm.

import type * as P from '@pixi/3d'
import type {
  DecorArtifactV2, DecorAsk, DecorAspect, DecorContext, DecorInstance, DecorPropsOf, DecorPropsSchema, DecorValue,
} from '../../kit/decor.js'
import { Owned } from '../../kit/dispose.js'
import { KEY_FROM, LOOK, MATERIAL_TINT, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import { CIGAR_DEFAULT_SHADE, shadeOf } from '../../../cigar/cigar-form.js'
import type { StarterList } from '../../../journal/choices/choice-list.js'
import {
  CUTTER_POSES, handSpan, poseAt, snipAt, capAt, SNIP_SPAN, type CutterHand, type CutterMove, type CutterPose,
} from './cutter-pose.js'
import {
  BLADE, BODY, CAP_HIGH, CAP_LIES, CUTTER_BLADES, CUTTER_CHEEKS, CUTTER_EXTENT, LIES_TURN,
  bladeShape, bodyShape, capShape, cheekShape, edgeAt, loopShape,
  type CapSkin, type CutterBlade, type CutterCap, type CutterCheeks, type ShapeArrays,
} from './cutter-shape.js'
import { armFootprint, bodyFootprint, makeFootprintShadow } from './cutter-shadow.js'
import {
  CUTTER_KEYS, CUTTER_NAME, capLeftBy, cutAspect, cutCaps, cutStarter, cutterEnglish, type CutCaps,
} from './cutter-words.js'

/**
 * The cutter's props, kept on its own tile (kit/settings/):
 *
 *   blade   its blades' edges: straight across, or notched in a V
 *   cheeks  what is set into its body: walnut, leather, or nothing (brass)
 */
export const CUTTER_SCHEMA = {
  blade: { kind: 'choice', default: 'straight', options: CUTTER_BLADES },
  cheeks: { kind: 'choice', default: 'walnut', options: CUTTER_CHEEKS },
} as const satisfies DecorPropsSchema

export type CutterProps = DecorPropsOf<typeof CUTTER_SCHEMA>

/** The word whose answer says what leaf a cut cap is: the wrapper the page
 *  says the cigar wore. */
export const CAP_LEAF_WORD = 'wrapper'
/** The leaf a cap is when the page says no wrapper the look has a tint for:
 *  the cigar's own default shade, as every other reader of a wrapper has it. */
export const CAP_LEAF_DEFAULT = CIGAR_DEFAULT_SHADE

/** How it likes to be looked at: a little from the side and from above, so
 *  the key light rakes along its arms and its body's top and its chamfers
 *  catch it, and the depth of its hole shows. Nothing sways: nothing loops
 *  for attention. */
export const CUTTER_REST = Object.freeze({ yaw: 0.28, pitch: 0.3, sway: 0 })
/** Where its shadows lie: a breath under the desk's own level. */
const ON_DESK = -0.012
/** How long it is with its blades open, loops and all, along its own length
 *  (before it is turned on the desk). */
const OPEN_LENGTH = 2 * (BLADE.open + BLADE.loop + BLADE.loopOuter)
/** The footprint each cut cap lies on, a little inside its outline: how
 *  wide and deep, and how far its middle is from where it lies. */
const CAP_FEET: Readonly<Record<CutterCap, { readonly width: number; readonly depth: number; readonly y: number }>> = Object.freeze({
  disc: { width: 1.16, depth: 1.16, y: 0 },
  plug: { width: 0.7, depth: 0.7, y: 0 },
  wedge: { width: 1.1, depth: 0.6, y: 0.04 },
})
/** The most of its strength a lifted cutter's shadow is shown at. */
const LIFTED_STRENGTH = 0.8
/** How far a cap turns as it tumbles into place, in radians. */
export const CAP_TUMBLE = 0.7
/** How large a cap first shows as it tumbles in, against its size at rest. */
export const CAP_FROM = 0.6
/** How many shades lighter than its wrapper a punch's filler is, along the
 *  look's leaf tints (lightest first); a wrapper too light for that has a
 *  filler a shade or two darker. */
const FILLER_LIGHTER = 3

/** The tier one step down: what is seen small (its bright blade, a cap). */
const lower = (tier: Tier): Tier => (tier === 'high' ? 'mid' : 'low')

/** The leaf the look has a tint for, from a wrapper's words: THE ONE
 *  WRAPPER-TO-LEAF READER (cigar/cigar-form.ts `shadeOf`), which reads
 *  `Maduro San Andrés` too (W3-12 F8). */
const leafOf = (word: unknown): string => shadeOf(word) ?? CAP_LEAF_DEFAULT

/** The filler under a wrapper: a few shades lighter along the look's leaf
 *  tints, or darker under a wrapper already near the lightest. */
export const fillerOf = (leaf: string): string => {
  const shades = Object.keys(MATERIAL_TINT.leaf)
  const at = Math.max(0, shades.indexOf(leaf))
  return shades[at >= FILLER_LIGHTER ? at - FILLER_LIGHTER : Math.min(shades.length - 1, at + 2)]!
}

/** The last words held under a word, as text. */
const lastText = (values: readonly DecorValue[]): string | undefined => {
  for (let i = values.length - 1; i >= 0; i--) if (typeof values[i] === 'string' && values[i]) return values[i] as string
  return undefined
}

/** A point on the desk turned by `turn` in its plane. */
const turned = (p: { readonly x: number; readonly y: number }, turn: number): { x: number; y: number } => {
  const c = Math.cos(turn), s = Math.sin(turn)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

/** One cutter, made: a decoration, the notices it takes, and what a harness
 *  or a spec reads off it. */
export interface CutterInstance extends DecorInstance<CutterProps> {
  /** What the hand is doing with it now. */
  readonly hand: CutterHand
  /** How far its blades are shut now (0 open, 1 crossed). */
  readonly shut: number
  /** What lies in its hole now, and its leaf; null for nothing. */
  readonly cap: { readonly shape: CutterCap; readonly leaf: string } | null
  /** Its pictures' memory now, with a third more for their smaller copies. */
  readonly textureBytes: number
  hovered(on: boolean): void
  carried(on: boolean): void
  set(props: Partial<CutterProps>): void
}

/** A shadow, made: what the kit or the cutter's own footprints cast. */
interface Cast {
  readonly node: P.Container3D
  readonly textureBytes: number
  destroy(): void
}

/** A shadow that fades in and out with the pose. */
interface Fade {
  readonly made: Cast
  readonly alphas: readonly { readonly material: P.BaseMaterial3D; readonly alpha: number }[]
  weight: number
}

function fadeOf(made: Cast): Fade {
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

const isBlade = (value: unknown): value is CutterBlade => (CUTTER_BLADES as readonly unknown[]).includes(value)
const isCheeks = (value: unknown): value is CutterCheeks => (CUTTER_CHEEKS as readonly unknown[]).includes(value)

/** Make one cutter. Exported for the frames and harnesses that ask more of
 *  it than a decoration is asked. */
export function makeCutter(
  context: DecorContext,
  given?: Partial<CutterProps>,
  answers: { readonly list: StarterList; readonly caps: CutCaps } = { list: cutStarter(), caps: cutCaps() },
): CutterInstance {
  const { p3d, scene } = context
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(context)
  const word = scene?.word || CUTTER_NAME
  let props: CutterProps = {
    blade: isBlade(given?.blade) ? given.blade : CUTTER_SCHEMA.blade.default,
    cheeks: isCheeks(given?.cheeks) ? given.cheeks : CUTTER_SCHEMA.cheeks.default,
  }

  const owned = new Owned()
  const made: MadeMaterial[] = []
  const shadows: Fade[] = []
  const unhooks: (() => void)[] = []
  let gone = false

  const material = (name: 'brass' | 'wood' | 'leather' | 'leaf', options: Parameters<typeof makeMaterial>[2]): MadeMaterial => {
    const one = makeMaterial(context, name, { support, ...options })
    made.push(one)
    return one
  }
  const shape = (arrays: ShapeArrays): P.Geometry3D => owned.thing(new p3d.Geometry3D(arrays))
  const mesh = (geometry: P.Geometry3D, with_: P.BaseMaterial3D, parent: P.Container3D, label: string): P.Mesh3D => {
    const one = new p3d.Mesh3D({
      geometry, material: with_, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
    one.label = `journal:cutter:${label}`
    return one
  }

  const node = new p3d.Container3D()
  node.label = 'journal:cutter'
  // Everything it is lies turned on the desk, its shadows with it.
  const lies = new p3d.Container3D({ parent: node })
  lies.rotation.z = LIES_TURN
  // What rises and tips: the cutter. Its shadows and what it cut stay on the desk.
  const body = new p3d.Container3D({ parent: lies })
  const left = new p3d.Container3D({ parent: body })
  const right = new p3d.Container3D({ parent: body })
  const lying = new p3d.Container3D({ parent: lies })
  lying.position.set(CAP_LIES.x, CAP_LIES.y, 0)

  // Where a shadow falls on the desk, in the frame turned by `by` (the
  // turned frame it lies in, and a cap's own turn within it).
  const rigTurned = (by: number) => ({
    look,
    fall: (height: number): { x: number; y: number } => turned(shadowFall(KEY_FROM, height), -by),
  })
  const rig = rigTurned(LIES_TURN)

  // ── what never changes: its body and its loops, in the brass's own tint ──
  let brass: MadeMaterial
  let bright: MadeMaterial
  let arms: { left: Fade; right: Fade }
  try {
    brass = material('brass', { tier, seed: 17, repeat: [3, 1] })
    bright = material('brass', { tint: 'bright', tier: lower(tier), seed: 29, repeat: [2, 1] })
    mesh(shape(bodyShape(tier)), brass.material, body, 'body')
    const loop = shape(loopShape(tier))
    mesh(loop, brass.material, left, 'loop').position.set(-BLADE.loop, 0, 0)
    mesh(loop, brass.material, right, 'loop').position.set(BLADE.loop, 0, 0)

    // Shadows on the desk, touching and lifted; the pose weighs them. All
    // fall away from the key, worked out in the turned frame it lies in.
    // Touching, the shadow is its shape: its body's ring and each arm with
    // its loop, cast once each, the arms' moving with the arms; lifted, one
    // soft oval, as a thing held up casts.
    const layShadow = (cast: Cast): Fade => {
      cast.node.position.z = ON_DESK - shadows.length * 0.002
      lies.addChildAt(cast.node, 0)
      const fade = fadeOf(cast)
      shadows.push(fade)
      return fade
    }
    const lift = BODY.thick * 2
    layShadow(makeFootprintShadow(context, rig, bodyFootprint(), { lift, tier }))
    arms = {
      left: layShadow(makeFootprintShadow(context, rig, armFootprint('left'), { lift: BLADE.loopThick * 2, tier })),
      right: layShadow(makeFootprintShadow(context, rig, armFootprint('right'), { lift: BLADE.loopThick * 2, tier })),
    }
    layShadow(makeContactShadow(context, rig, {
      width: OPEN_LENGTH - 1, depth: BODY.halfHeight * 2, lift: lift + CUTTER_POSES.carried.lift * 0.5, level: 'rest', round: true, tier,
    }))
  } catch (error) {
    for (const fade of shadows.splice(0)) fade.made.destroy()
    for (const one of made.splice(0)) one.destroy()
    owned.release(node)
    throw error
  }
  const touching = shadows.slice(0, 3)
  const lifted = shadows[3]!

  // ── what its props choose: its blades and its cheeks ──
  let dressed: { meshes: P.Mesh3D[]; owned: Owned; made: MadeMaterial[] } = { meshes: [], owned: new Owned(), made: [] }
  const dress = (): void => {
    for (const one of dressed.meshes) { try { one.destroy() } catch { /* already gone */ } }
    dressed.owned.release()
    for (const one of dressed.made) one.destroy()
    const next: typeof dressed = { meshes: [], owned: new Owned(), made: [] }
    dressed = next
    const put = (arrays: ShapeArrays, with_: P.BaseMaterial3D, parent: P.Container3D, label: string): void => {
      next.meshes.push(mesh(next.owned.thing(new p3d.Geometry3D(arrays)), with_, parent, label))
    }
    // The lower blade in the body's own brass, the upper one polished: two
    // plates, each with its chamfer catching the light along its edge.
    put(bladeShape(props.blade, 'left'), brass.material, left, 'blade')
    put(bladeShape(props.blade, 'right'), bright.material, right, 'blade')
    if (props.cheeks !== 'brass') {
      // The cheeks are the largest thing on it that is not brass: drawn at
      // the scene's tier, the grain repeated so the walnut's rings and figure
      // run across the panel. Leather's pebbling is fine and costly to
      // paint: it is drawn a tier down, where it still reads as hide.
      const panel = props.cheeks === 'walnut'
        ? makeMaterial(context, 'wood', { tint: 'walnut', tier, seed: 31, repeat: [2, 4], support })
        : makeMaterial(context, 'leather', { tint: 'cordovan', tier: lower(tier), seed: 37, repeat: [3, 2], support })
      next.made.push(panel)
      put(cheekShape(tier), panel.material, body, 'cheeks')
    }
  }
  dress()

  // ── what it cut: the cap in its hole ──
  let cap: { shape: CutterCap; leaf: string; meshes: P.Mesh3D[]; owned: Owned; made: MadeMaterial[]; shadow: Cast } | null = null
  const uncap = (): void => {
    if (!cap) return
    cap.shadow.destroy()
    for (const one of cap.meshes) { try { one.destroy() } catch { /* already gone */ } }
    cap.owned.release()
    for (const one of cap.made) one.destroy()
    cap = null
  }
  const lay = (shapeOf: CutterCap, leaf: string): void => {
    uncap()
    const capOwned = new Owned()
    const capMade: MadeMaterial[] = []
    const capMeshes: P.Mesh3D[] = []
    const skins = new Map<CapSkin, MadeMaterial>()
    const skin = (of: CapSkin): MadeMaterial => {
      const known = skins.get(of)
      if (known) return known
      const one = of === 'wrapper'
        ? makeMaterial(context, 'leaf', { tint: leaf, tier: lower(tier), seed: 13, repeat: [1, 1], support })
        : makeMaterial(context, 'leaf', { tint: fillerOf(leaf), tier: 'low', seed: 41, repeat: [3, 3], support })
      skins.set(of, one)
      capMade.push(one)
      return one
    }
    const formed = capShape(shapeOf, lower(tier))
    for (const part of formed.parts) {
      const piece = mesh(capOwned.thing(new p3d.Geometry3D(part.arrays)), skin(part.skin).material, lying, part.skin === 'wrapper' ? 'cap' : 'cap:face')
      // A disc and a plug are turned on a lathe about x: stood up, face to the viewer.
      if (formed.turned) piece.rotation.y = -Math.PI / 2
      capMeshes.push(piece)
    }
    // It lies on the desk: a little shadow of its own under it, falling
    // away from the key as it lies turned.
    const foot = CAP_FEET[shapeOf]
    const shadow = makeContactShadow(context, rigTurned(LIES_TURN + CAP_LIES.turn), {
      width: foot.width, depth: foot.depth, lift: CAP_HIGH, level: 'contact', round: true, tier: lower(tier),
    })
    shadow.node.position.set(0, foot.y, ON_DESK)
    lying.addChildAt(shadow.node, 0)
    cap = { shape: shapeOf, leaf, meshes: capMeshes, owned: capOwned, made: capMade, shadow }
  }

  // ── its motion ──
  let now = 0
  let hand: CutterHand = 'rest'
  let move: CutterMove = { from: CUTTER_POSES.rest, to: CUTTER_POSES.rest, start: 0, span: 0 }
  let snipped = -Infinity
  let fell = -Infinity
  let shut = 0

  const stand = (pose: CutterPose): void => {
    body.scale.set(pose.grow, pose.grow, pose.grow)
    body.position.set(0, 0, pose.lift)
    // Its top edge tips toward the viewer.
    body.rotation.x = -pose.tip
    for (const one of touching) fadeTo(one, 1 - pose.shadow)
    fadeTo(lifted, pose.shadow * LIFTED_STRENGTH)
  }
  const show = (): void => {
    stand(poseAt(move, now))
    shut = snipAt(now - snipped, calm())
    const edge = edgeAt(shut)
    left.position.set(edge, 0, 0)
    right.position.set(-edge, 0, 0)
    // Each arm's shadow goes where its arm goes.
    arms.left.made.node.position.x = edge
    arms.right.made.node.position.x = -edge
    const came = cap ? capAt(now - fell, calm()) : 0
    lying.visible = came > 0
    const grow = CAP_FROM + (1 - CAP_FROM) * came
    lying.scale.set(grow, grow, grow)
    lying.rotation.z = CAP_LIES.turn + (1 - came) * CAP_TUMBLE
  }
  const handTo = (next: CutterHand): void => {
    if (gone || next === hand) return
    move = { from: poseAt(move, now), to: CUTTER_POSES[next], start: now, span: handSpan(hand, next, calm()) }
    hand = next
    show()
  }
  const snip = (): void => {
    // A snip already under way is not begun again until its blades part.
    if (now - snipped < SNIP_SPAN && snipAt(now - snipped, calm()) > 0) return
    snipped = now
  }

  // ── following the page ──
  const draft = scene?.draft
  const read = (under: string): string | undefined => {
    try { return lastText(draft?.read(under) ?? []) } catch { return undefined }
  }
  /** What the page says was cut, and with what leaf: laid at once when it is
   *  read as the cutter is made, and snipped and tumbled in when it changes. */
  const follow = (arriving: boolean): void => {
    if (gone) return
    const shapeOf = capLeftBy(answers.list, answers.caps, read(word))
    const leaf = leafOf(read(CAP_LEAF_WORD))
    if (!shapeOf) { uncap(); show(); return }
    if (cap && cap.shape === shapeOf && cap.leaf === leaf) return
    const fresh = !cap || cap.shape !== shapeOf
    lay(shapeOf, leaf)
    if (arriving && fresh) {
      snip()
      fell = snipped
    }
    show()
  }
  follow(false)
  if (draft) {
    try {
      unhooks.push(draft.watch(changed => {
        if (changed === word) follow(true)
        else if (changed === CAP_LEAF_WORD && cap) follow(false)
      }))
    } catch { /* a draft that cannot be watched is read once */ }
  }
  show()

  const textureBytes = (): number =>
    [...made, ...dressed.made, ...(cap?.made ?? [])].reduce((sum, one) => sum + one.textureBytes, 0)
    + (cap?.shadow.textureBytes ?? 0)
    + shadows.reduce((sum, one) => sum + one.made.textureBytes, 0)

  return {
    node,
    extent: CUTTER_EXTENT,
    rest: CUTTER_REST,
    portable: true,
    get hand() { return hand },
    get shut() { return shut },
    get cap() { return cap ? { shape: cap.shape, leaf: cap.leaf } : null },
    get textureBytes() { return textureBytes() },
    hovered(on: boolean): void {
      if (hand === 'carried') return
      handTo(on ? 'hover' : 'rest')
    },
    carried(on: boolean): void {
      handTo(on ? 'carried' : 'rest')
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },
    tap: (): DecorAsk => {
      if (!gone) {
        snip()
        show()
      }
      return 'use'
    },
    set(next: Partial<CutterProps>): void {
      if (gone) return
      const blade = isBlade(next.blade) ? next.blade : props.blade
      const cheeks = isCheeks(next.cheeks) ? next.cheeks : props.cheeks
      if (blade === props.blade && cheeks === props.cheeks) return
      props = { blade, cheeks }
      dress()
      show()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const unhook of unhooks.splice(0)) { try { unhook() } catch { /* already gone */ } }
      for (const fade of shadows.splice(0)) fade.made.destroy()
      uncap()
      try { owned.release(node) } finally {
        dressed.owned.release()
        for (const one of dressed.made.splice(0)) one.destroy()
        for (const one of made.splice(0)) one.destroy()
      }
    },
  }
}


/** The cutter's aspect: the line that opens `Cut:`, with its starter answers. */
const ASPECT: DecorAspect = cutAspect()

/** The cutter, as an artifact: it stands as a prop under the word `cut`,
 *  tells the page how the cigar was cut, and is pictured at rest, open. */
export const cutterDecor: DecorArtifactV2<typeof CUTTER_SCHEMA> = Object.freeze({
  name: CUTTER_NAME,
  label: cutterEnglish(CUTTER_KEYS.label),
  labelKey: CUTTER_KEYS.label,
  hint: cutterEnglish(CUTTER_KEYS.hint),
  hintKey: CUTTER_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M21 50 C21 42.8 26.8 37 34 37 C41.2 37 47 42.8 47 50 C47 57.2 41.2 63 34 63 C26.8 63 21 57.2 21 50 Z', line: 5 },
    { path: 'M53 50 C53 42.8 58.8 37 66 37 C73.2 37 79 42.8 79 50 C79 57.2 73.2 63 66 63 C58.8 63 53 57.2 53 50 Z', line: 5 },
    { path: 'M50 32 L50 68', line: 5 },
  ],
  aspect: ASPECT,
  role: 'prop' as const,
  schema: CUTTER_SCHEMA,
  // It lies still until it is pressed.
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: CutterProps) => makeCutter(context, props),
})
