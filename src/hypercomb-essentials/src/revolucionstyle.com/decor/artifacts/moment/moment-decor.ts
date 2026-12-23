// revolucionstyle.com/decor/artifacts/moment/moment-decor.ts
//
// THE MOMENT: where the smoke happened, when, with whom and over what, told
// in the experience vocabulary the Revolucion site speaks (package W2-12 of
// documentation/cigar-journal-master-plan.md, the experience picker; its
// words are W1-13's, experience/moment-words.ts).
//
// WHAT IT LOOKS LIKE. A little stack of gilt-edged paper cards lying on the
// desk, cascaded like index cards (moment-cards.ts): in front the MOMENT
// CARD, with the sentence the entry's moment composes written on it in the
// hand (moment-sentence.ts, the site's sentence for the same words); behind
// it the six family cards, each a little higher than the one in front, so
// the top of each shows like a tab: its family's heading and the words told
// in it. A contact shadow under the stack, and one under the moment card
// where it lies on the others, both falling away from the key.
//
// HANDLED, NOT A FORM (art direction, "Rich interaction, not work UX").
// Under the pointer the cards lift a little off each other and the moment
// card tips up at its foot, as a thumb lifts it. Pressed, the stack SPREADS:
// the family cards slide up and fan a degree or two either way, the moment
// card lifts toward the viewer, and the press asks for what setting it on
// the page would do (`use`): the scene draws the drawer out beside it
// (scene/seams/choices.ts, the picker panel), the forty-one words dealt as
// cards in their six families and what others offered after them, a blank
// card for one's own words. Every press asks for the drawer; the cards
// gather again when the drawer is put away (the scene runs the gather act),
// when they are picked up, or by the gather act itself. IT IS CARRIED
// (`portable`): dragged, it is picked up, gathers tight in the hand, its
// shadow falls further and softer under it, and set down on the sheet it
// does what a press does. Shown alone, one press in from the room, or where
// its tile says it stands open, it stands spread, and a press there asks for
// the drawer at once. With less motion asked for, every change is where it
// goes at once. Each press has its act (spread, gather), so the keys and an
// assistive tool do the same.
//
// WHAT IT TELLS THE PAGE is its aspect (moment-offer.ts): a word of the
// moment, chosen among the starter words and what others offered, written
// on the page as the `Moment:` line; the draft keeps the entry's `moment`
// values by id where the word is a starter word. The cards follow the entry
// through the draft the scene lends (`DecorDraft.read('moment')`): every
// word told is on its family's tab, and the sentence on the moment card is
// composed again. With no scene, it stands at its defaults: the invitation
// on the moment card, and every tab waiting for its words. What the cards
// say is said for the page's mirror too (`spoken`), whole.
//
// IN THE ROOM'S LANGUAGE AND LIGHT. It says its words through the scene
// (`DecorScene.t`), in the scene's language (`locale`), and is told when
// either changes (`watch`): the cards are written again in the new language,
// and when the room changes its look its shadows are cast again in it.
//
// IT HAS NO PAGE. It writes on the sheet through the drawer, never on
// itself, so the scene never takes it for the surface that is written on.
//
// ITS MAKING IS CHEAP. A canvas meets the first letters of a script the
// first time it paints them, and a language whose letters come from a
// fallback face (Japanese) paid for that in the making (W2-12 review: 137
// to 161 ms against 120). So it is made with plain paper on every card, and
// writes the moment card on its first step and the six tabs on its second:
// the scene draws no frame of it before both.
//
// EVERY COLOUR IS THE LOOK'S. The cards are paper in every room and are
// written in the daylight inks (moment-cards.ts); their gilt is the look's
// brass, painted; only their shadows are the room's (`DecorScene.look`).

import type * as P from '@pixi/3d'
import type { DecorAct, DecorArtifactV2, DecorAsk, DecorContext, DecorInstance, DecorPropsOf, DecorSpoken, DecorValue } from '../../kit/decor.js'
import { blankCanvas, canvasTexture, refreshTexture, type PaintCanvas } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { fontReady } from '../../kit/text-layout.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, TYPE, easeAt, fontOf, toNumber, type Hex, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import {
  MOMENT_CARD, MOMENT_FAMILY_CARDS, MOMENT_LAYER, MOMENT_PAPERS, MOMENT_PICTURE, MOMENT_STRIP, MOMENT_TAB,
  cardFace, paintBlankCard, paintMomentFace, paintMomentTab, tabPicture, wholePicture, type CardArrays, type MomentPaper,
} from './moment-cards.js'
import { MOMENT_WORD, momentAspect, momentFamilies, momentListOf, momentSentence, type MomentAspect, type MomentFamily } from './moment-offer.js'
import type { MomentSentence } from './moment-sentence.js'
import { MOMENT_KEYS, momentEnglish, momentLocale, momentWord, type MomentSay } from './moment-words.js'

/** The word it is asked for by: the aspect word of the moment (CT6). */
export const MOMENT_NAME = MOMENT_WORD

/** What it varies by: the paper its cards are cut from, and whether it
 *  stands spread. */
export const MOMENT_SCHEMA = Object.freeze({
  paper: Object.freeze({ kind: 'choice' as const, default: 'sheet' as MomentPaper, options: MOMENT_PAPERS }),
  open: Object.freeze({ kind: 'flag' as const, default: false }),
})
export type MomentProps = DecorPropsOf<typeof MOMENT_SCHEMA>

/** The room it takes, centred on its node, spread: the stack at its tallest
 *  and its cards fanned. */
const EXTENT = Object.freeze({
  x: MOMENT_CARD.wide + 1.2,
  y: MOMENT_CARD.tall + MOMENT_FAMILY_CARDS * MOMENT_STRIP.spread + 0.5,
  z: 3,
})

/** How each card fans when the stack is spread, in radians, the moment card
 *  first and then the families from the front: about a degree, either way.
 *  Two cards fanned against each other by two degrees each rose a third of
 *  a centimetre over the next at their ends and hid its second line. */
const FAN = Object.freeze([-0.018, 0.015, -0.013, 0.017, -0.015, 0.013, -0.011])

/** The moment of its own motion its picture is taken at: after its first
 *  steps, which write its cards. */
const STILL_AT = 0.05

// ── where each card stands ────────────────────────────────────────────

/** Where one card stands: its middle, how far it is tipped up at its foot
 *  (`tilt`, about its width, below 0 lifting the foot) and turned in its
 *  own plane (`turn`). */
export interface MomentPose {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly tilt: number
  readonly turn: number
}

const mixed = (a: number, b: number, t: number): number => a + (b - a) * t

/** How far each card stands above the one in front of it, at a spread and
 *  a hold (each 0 to 1). */
export const momentStrip = (spread: number, held: number): number =>
  mixed(mixed(MOMENT_STRIP.gathered, MOMENT_STRIP.spread, spread), MOMENT_STRIP.held, held)

/**
 * Where card `depth` stands (0 the moment card, then the families from the
 * front, 6 the farthest), at `spread` (gathered 0, spread 1), `hover` and
 * `held`. The stack stays centred on its node however far it is spread.
 * A card is tipped about its top edge, as a thumb lifts a card by its foot:
 * its top stays where it lay, on the card behind it, and its foot comes up
 * toward the viewer, so no card ever dips behind the one it lies on. Pure.
 */
export function momentPose(depth: number, spread: number, hover: number, held: number): MomentPose {
  const strip = momentStrip(spread, held)
  const middle = (MOMENT_FAMILY_CARDS / 2) * strip
  const front = depth === 0
  const z = -depth * MOMENT_LAYER
    + hover * (0.22 - depth * 0.02)
    + spread * (front ? 0.55 : 0.12 * (1 - depth / (MOMENT_FAMILY_CARDS + 1)))
  const turn = spread * (FAN[depth] ?? 0) + hover * 0.012 * (depth % 2 ? 1 : -1)
  const tilt = front ? -(spread * 0.07 + hover * 0.035) : -spread * 0.02
  const half = MOMENT_CARD.tall / 2
  return { x: 0, y: -middle + depth * strip + half * (1 - Math.cos(tilt)), z: z - half * Math.sin(tilt), tilt, turn }
}

/** The shadow the stack throws in the hand, as the pen's in the hand
 *  (artifacts/pen, HELD_SHADOW): cast softer (from higher) and wider than
 *  its shadow at rest, and fainter. */
export const MOMENT_HELD_SHADOW = Object.freeze({ softness: 1.4, spread: 1.12, shade: 0.75, lift: 0.6 })

/**
 * How the stack's shadows lie under it, at a spread, a hover and a hold.
 * `lift` is how high the stack stands off the desk at rest (its resting
 * shadow is thrown that much from under it, away from the key); `held` how
 * high it is held in the hand (its shadow in the hand is thrown further);
 * `rest` and `hand` how strongly each is drawn: picked up, the resting
 * shadow gives way to the hand's, which falls further, wider, softer and
 * fainter (plan 7.6: "it lifts, casts a longer shadow and follows"). Pure.
 */
export function momentShade(spread: number, hover: number, held: number): {
  readonly lift: number; readonly held: number; readonly rest: number; readonly hand: number
} {
  const lift = hover * 0.22 + spread * 0.12
  return { lift, held: lift + held * MOMENT_HELD_SHADOW.lift, rest: 1 - held, hand: held * MOMENT_HELD_SHADOW.shade }
}

// ── the instance ──────────────────────────────────────────────────────

/** One moment, made: a decoration, and what a frame or a harness reads. */
export interface MomentInstance extends DecorInstance<MomentProps> {
  /** Whether it stands spread (or is spreading). */
  readonly isOpen: boolean
  /** How far it is spread now, 0 to 1. */
  readonly spread: number
  /** The sentence on the moment card now. */
  readonly sentence: MomentSentence
  /** The families on the tabs now, in the list's order. */
  readonly families: readonly MomentFamily[]
  /** What is written on its cards so far: the moment card (and how many told
   *  words it left off), and how many lines each tab took and words it left
   *  off. Null for a card not yet written. */
  readonly written: {
    readonly face: { readonly left: number } | null
    readonly tabs: readonly ({ readonly lines: number; readonly left: number } | null)[]
  }
  /** What its cards say, for the page's mirror: the sentence, or the
   *  invitation while nothing is told. */
  readonly spoken: DecorSpoken
  /** What it stands as now: its paper, and whether it stands spread. */
  readonly showing: MomentProps
  /** Its pictures' memory (its cards, its shadows), for a bench. */
  readonly textureBytes: number
  hovered(on: boolean): void
  carried(on: boolean): void
  set(next: Partial<MomentProps>): void
}

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** How finely a card's corners are turned, by tier. */
const CORNER_STEPS: Readonly<Record<Tier, number>> = { high: 6, mid: 4, low: 2 }

/** A moving value: where it was, where it goes, from when and for how long. */
interface Move { from: number; to: number; start: number; span: number }
const still = (value: number): Move => ({ from: value, to: value, start: 0, span: 0 })
const at = (move: Move, time: number): number => {
  if (move.span <= 0) return move.to
  const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
  return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
}

/** A shadow's layers and how strong each was cast, so it can be faded. */
interface Faded { readonly shadow: ContactShadow; readonly alphas: readonly { readonly material: { alpha: number }; readonly alpha: number }[] }
const fadedOf = (shadow: ContactShadow): Faded => ({
  shadow,
  alphas: shadow.node.children
    .map(child => (child as unknown as { material?: { alpha: number } }).material)
    .filter((material): material is { alpha: number } => !!material && typeof material.alpha === 'number')
    .map(material => ({ material, alpha: material.alpha })),
})

/** Make one moment. Exported for the harnesses that ask more of it. */
export function makeMoment(context: DecorContext, given?: Partial<MomentProps>): MomentInstance {
  const { pixi, p3d, scene } = context
  let look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  /** A word in the scene's language, through the scene; the English of the
   *  fragment that owns it where nobody has it. */
  const say: MomentSay = scene
    ? (key, params) => {
      let said = ''
      try { said = scene.t(key, params ? { ...params } : undefined) } catch { said = '' }
      return said && said !== key ? said : momentEnglish(key, params)
    }
    : momentWord
  const locale = (): string => {
    const said = scene?.locale
    return typeof said === 'string' && said.trim() ? said.trim() : momentLocale()
  }
  const owned = new Owned()
  const unhooks: (() => void)[] = []
  const size = MOMENT_PICTURE[tier]
  const steps = CORNER_STEPS[tier]
  let props: MomentProps = {
    paper: MOMENT_SCHEMA.paper.default, open: MOMENT_SCHEMA.open.default, ...given,
  } as MomentProps
  if (!(MOMENT_PAPERS as readonly string[]).includes(props.paper)) props = { ...props, paper: MOMENT_SCHEMA.paper.default }
  let gone = false
  const paperTint = (): Hex => MATERIAL_TINT.paper[props.paper]

  const node = new p3d.Container3D()
  node.label = 'journal:moment'
  const deck = new p3d.Container3D({ parent: node })

  // ── what it is made of ──
  const paperMaterial = (): P.BaseMaterial3D => owned.thing(new p3d.PhongMaterial({
    baseColor: toNumber(paperTint()), specularColor: toNumber(MATERIAL_TINT.paper.sheet), shininess: 4, specularStrength: 0.04,
  }))
  let underside = paperMaterial()
  const pictured = (canvas: PaintCanvas): { texture: ReturnType<typeof canvasTexture>; material: P.BaseMaterial3D } => {
    const texture = owned.texture(canvasTexture({ pixi }, canvas.canvas, { repeat: false, anisotropy: 4 }))
    const material = owned.thing(new p3d.PhongMaterial({
      baseColor: NEUTRAL(), baseColorTexture: texture, specularColor: toNumber(MATERIAL_TINT.paper.sheet), shininess: 4, specularStrength: 0.04,
    }))
    return { texture, material }
  }
  const face = blankCanvas(size.wide, size.face)
  const tabs = Array.from({ length: MOMENT_FAMILY_CARDS }, () => blankCanvas(size.wide, size.tab + size.foot))
  // Plain paper on every card until its words are written on it.
  for (const one of [face, ...tabs]) paintBlankCard(one.ctx, one.canvas.width, one.canvas.height, paperTint())
  const facePicture = pictured(face)
  const tabPictures = tabs.map(pictured)
  const bytesOf = (canvas: PaintCanvas): number => Math.round(canvas.canvas.width * canvas.canvas.height * 4 * (4 / 3))
  const pictureBytes = bytesOf(face) + tabs.reduce((sum, one) => sum + bytesOf(one), 0)

  // ── the cards ──
  const mesh = (arrays: CardArrays, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({ geometry: owned.thing(new p3d.Geometry3D(arrays)), material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
  const undersides: P.Mesh3D[] = []
  const card = (depth: number): P.Container3D => {
    const holder = new p3d.Container3D()
    holder.label = depth === 0 ? 'journal:moment:card' : `journal:moment:family-${depth}`
    const top = depth === 0
      ? cardFace(1, steps, wholePicture())
      : cardFace(1, steps, tabPicture(tier), [MOMENT_CARD.tall / 2 - MOMENT_TAB])
    mesh(top, depth === 0 ? facePicture.material : tabPictures[MOMENT_FAMILY_CARDS - depth]!.material, holder)
    undersides.push(mesh(cardFace(-1, steps), underside, holder))
    return holder
  }
  const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
  const restTall = MOMENT_CARD.tall + MOMENT_FAMILY_CARDS * MOMENT_STRIP.gathered
  let cards: P.Container3D[] = []
  let under: Faded | null = null
  let inHand: Faded | null = null
  let onStack: ContactShadow | null = null
  /** The two shadows, cast in the room's look: the stack's first, so it is
   *  drawn behind everything, and the moment card's own on the family card
   *  it lies on, after the cards, so it is laid over that card's face. */
  const castShadows = (): void => {
    const stack = makeContactShadow(context, { look, fall }, { width: MOMENT_CARD.wide, depth: restTall, lift: 0.6, level: 'rest', round: false, tier })
    stack.node.position.z = -MOMENT_FAMILY_CARDS * MOMENT_LAYER - MOMENT_CARD.thick / 2 - 0.03
    deck.addChildAt(stack.node, 0)
    under = fadedOf(stack)
    const hand = makeContactShadow(context, { look, fall }, {
      width: MOMENT_CARD.wide * MOMENT_HELD_SHADOW.spread, depth: restTall * MOMENT_HELD_SHADOW.spread,
      lift: MOMENT_HELD_SHADOW.softness, level: 'rest', round: false, tier,
    })
    hand.node.position.z = stack.node.position.z + 0.004
    deck.addChildAt(hand.node, 1)
    inHand = fadedOf(hand)
    onStack = makeContactShadow(context, { look, fall }, { width: MOMENT_CARD.wide, depth: MOMENT_CARD.tall, lift: 0.2, level: 'rest', round: false, tier })
    deck.addChild(onStack.node)
  }
  const dropShadows = (): void => {
    const was = [under?.shadow, inHand?.shadow, onStack]
    under = null
    inHand = null
    onStack = null
    for (const shadow of was) { try { shadow?.destroy() } catch { /* already gone */ } }
  }
  try {
    // Back to front, so each is drawn before the one lying on it.
    cards = Array.from({ length: MOMENT_FAMILY_CARDS + 1 }, (_, i) => card(i))
    for (let depth = MOMENT_FAMILY_CARDS; depth >= 0; depth--) deck.addChild(cards[depth]!)
    castShadows()
  } catch (error) {
    dropShadows()
    owned.release(node)
    throw error
  }

  // ── what is written on them ──
  const draft = scene?.draft
  const readValues = (): readonly DecorValue[] => {
    try { return draft?.read(MOMENT_WORD) ?? [] } catch { return [] }
  }
  let values: readonly DecorValue[] = readValues()
  let sentence: MomentSentence = { runs: [], text: '', count: 0 }
  let families: MomentFamily[] = []
  let words = ''
  let spoken = ''
  const more = (count: number): string => say(MOMENT_KEYS.more, { count })
  let join: (words: readonly string[]) => string = momentListOf(say, locale())
  let faceWords = { part: '', invite: '', tally: '', locale: 'en' }
  /** Compose what the cards say from the entry, in the scene's language. */
  const reword = (): void => {
    const language = locale()
    sentence = momentSentence(values, say, language)
    families = momentFamilies(values, say, language)
    join = momentListOf(say, language)
    const invite = say(MOMENT_KEYS.invite)
    faceWords = {
      part: say(MOMENT_KEYS.part),
      invite,
      tally: sentence.count ? say(MOMENT_KEYS.tally, { count: sentence.count }) : '',
      locale: language,
    }
    spoken = sentence.text || invite
    words = JSON.stringify([language, faceWords, sentence.text, families.map(one => [one.label, one.words])])
  }
  reword()

  /** What each card was last written with; empty while it is plain paper. */
  let faceKey = ''
  let tabsKey = ''
  let faceDone: { left: number } | null = null
  let tabsDone: ({ lines: number; left: number } | null)[] = tabs.map(() => null)
  /** How many lines a tab shows: two while the cards stand spread. */
  let tabLinesShown: 1 | 2 = 1
  const writeFace = (force = false): void => {
    if (gone) return
    const key = `${words}|${props.paper}`
    if (key === faceKey && !force) return
    faceKey = key
    const painted = paintMomentFace(face.ctx, face.canvas.width, face.canvas.height, { ...faceWords, sentence, more }, paperTint())
    faceDone = { left: painted.left }
    refreshTexture(facePicture.texture)
  }
  const writeTabs = (force = false): void => {
    if (gone) return
    const key = `${words}|${props.paper}|${tabLinesShown}`
    if (key === tabsKey && !force) return
    tabsKey = key
    const part = faceWords.part
    tabsDone = families.map((family, i) => {
      const tab = tabs[i]!
      const laid = paintMomentTab(tab.ctx, tab.canvas.width, tab.canvas.height, size.tab, {
        label: family.label, words: family.words, join, more, part, locale: faceWords.locale, lines: tabLinesShown,
      }, paperTint(), 31 + i * 7)
      refreshTexture(tabPictures[i]!.texture)
      return { lines: laid.lines.length, left: laid.left }
    })
  }
  /** Write again whichever cards have been written, as they say now. */
  const rewrite = (force = false): void => {
    if (faceKey) writeFace(force)
    if (tabsKey) writeTabs(force)
  }
  // A webfont arriving after the first writing: written again in it.
  void fontReady(fontOf(TYPE.hand, 16), 'Moment').then(ready => { if (ready && !gone) rewrite(true) })
  if (draft) {
    try {
      unhooks.push(draft.watch(word => {
        if (word !== MOMENT_WORD || gone) return
        values = readValues()
        reword()
        rewrite()
      }))
    } catch { /* a draft that cannot be watched is read once */ }
  }

  // ── its motion ──
  const atDepth = (scene?.level ?? 0) > 0
  /** It stands spread at rest: one press in from the room, or its tile says so. */
  const restsOpen = (): boolean => atDepth || props.open
  let open = restsOpen()
  let holding = false
  let now = 0
  let spread: Move = still(open ? 1 : 0)
  let hovering: Move = still(0)
  let held: Move = still(0)
  const toward = (move: Move, to: number, ms: number): Move => {
    const from = at(move, now)
    if (Math.abs(from - to) < 1e-6 && Math.abs(move.to - to) < 1e-6) return move
    return { from, to, start: now, span: calm() ? 0 : ms / 1000 }
  }
  const stand = (): void => {
    if (gone) return
    const s = at(spread, now), h = at(hovering, now), c = at(held, now)
    cards.forEach((one, depth) => {
      const pose = momentPose(depth, s, h, c)
      one.position.set(pose.x, pose.y, pose.z)
      one.rotation.x = pose.tilt
      one.rotation.z = pose.turn
    })
    const strip = momentStrip(s, c)
    const shade = momentShade(s, h, c)
    // Each shadow as long as the stack stands, thrown as high as it is,
    // and as strong as it is drawn now; one not drawn at all is hidden.
    const tall = (MOMENT_CARD.tall + MOMENT_FAMILY_CARDS * strip) / restTall
    const lay = (shadow: Faded | null, lift: number, weight: number): void => {
      if (!shadow) return
      const reach = fall(lift)
      const node = shadow.shadow.node
      node.scale.set(1, tall, 1)
      node.position.set(reach.x, reach.y, node.position.z)
      node.visible = weight > 0.001
      for (const one of shadow.alphas) one.material.alpha = one.alpha * weight
    }
    lay(under, shade.lift, shade.rest)
    lay(inHand, shade.held, shade.hand)
    const front = momentPose(0, s, h, c)
    const behind = momentPose(1, s, h, c)
    const above = front.z - behind.z
    const cast = fall(Math.max(0, above - MOMENT_LAYER))
    onStack?.node.position.set(front.x + cast.x, front.y + cast.y, behind.z + MOMENT_CARD.thick / 2 + 0.006)
    // Spread, each tab shows a second line's worth of itself.
    const shown: 1 | 2 = s > 0.5 ? 2 : 1
    if (shown !== tabLinesShown) {
      tabLinesShown = shown
      if (tabsKey) writeTabs()
    }
  }
  const spreadTo = (to: number): void => { if (!gone) { spread = toward(spread, to, MOTION.depth); stand() } }
  const openIt = (): void => { open = true; spreadTo(1) }
  const closeIt = (): void => { open = false; spreadTo(0) }
  /** A press: spread, if it is not, and ask for the drawer. Every press asks
   *  for it: the cards gather when the drawer is put away, not by a press. */
  const press = (): DecorAsk | void => {
    if (gone) return
    if (!open) openIt()
    return 'use'
  }
  stand()

  // The room's language or look changed: the cards are written again in
  // the language, the shadows cast again in the look.
  if (scene) {
    try {
      unhooks.push(scene.watch(() => {
        if (gone) return
        const seen = scene.look ?? LOOK
        if (seen !== look) {
          look = seen
          dropShadows()
          castShadows()
          stand()
        }
        reword()
        rewrite()
      }))
    } catch { /* a scene that cannot be watched is read once */ }
  }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: MOMENT_KEYS.open, label: momentEnglish(MOMENT_KEYS.open), ready: () => !gone, run: (): DecorAsk | void => press() },
    // Gathered by hand, it no longer stands spread where its tile said it
    // stood open; one press in from the room it always stands spread.
    { key: MOMENT_KEYS.close, label: momentEnglish(MOMENT_KEYS.close), ready: () => open && !atDepth, run: (): void => { if (atDepth || gone) return; props = { ...props, open: false }; closeIt() } },
  ])

  const shadowBytes = (): number => (under?.shadow.textureBytes ?? 0) + (inHand?.shadow.textureBytes ?? 0) + (onStack?.textureBytes ?? 0)
  let stepped = 0

  return {
    node,
    extent: EXTENT,
    get rest() { return { yaw: 0, pitch: 0.1, sway: calm() ? 0 : 0.04 } },
    portable: true,
    acts,
    get textureBytes() { return pictureBytes + shadowBytes() },
    get isOpen() { return open },
    get spread() { return at(spread, now) },
    get sentence() { return sentence },
    get families() { return families },
    get written() { return { face: faceDone, tabs: [...tabsDone] } },
    get spoken(): DecorSpoken { return { title: spoken } },
    // As it stands: spread or gathered now, so a still or a context got
    // back makes it as the reader sees it.
    get showing(): MomentProps { return { ...props, open } as MomentProps },
    hovered(on: boolean): void {
      if (gone) return
      hovering = toward(hovering, on && !holding ? 1 : 0, MOTION.state)
      stand()
    },
    carried(on: boolean): void {
      if (gone) return
      holding = on
      if (on) { open = false; spread = toward(spread, 0, MOTION.settle); hovering = toward(hovering, 0, MOTION.settle) }
      held = toward(held, on ? 1 : 0, MOTION.settle)
      // Set down where it stands spread at rest, it stands spread again.
      if (!on && restsOpen()) openIt()
      stand()
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      // The moment card on its first step, the tabs on its second.
      if (stepped < 2) {
        stepped++
        if (stepped === 1) writeFace()
        else writeTabs()
      }
      stand()
    },
    tap: (): DecorAsk | void => press(),
    set(next: Partial<MomentProps>): void {
      if (gone) return
      const paper = next.paper !== undefined && (MOMENT_PAPERS as readonly string[]).includes(next.paper) ? next.paper : props.paper
      const opened = typeof next.open === 'boolean' ? next.open : props.open
      const repaper = paper !== props.paper
      props = { ...props, paper, open: opened } as MomentProps
      if (repaper) {
        const fresh = paperMaterial()
        for (const one of undersides) one.material = fresh
        underside = fresh
        rewrite(true)
      }
      if (typeof next.open === 'boolean') (restsOpen() ? openIt : closeIt)()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const unhook of unhooks.splice(0)) { try { unhook() } catch { /* already gone */ } }
      dropShadows()
      owned.release(node)
    },
  }
}

// ── the artifact ──────────────────────────────────────────────────────

/** The moment, as an artifact: it stands as a prop, tells the page the
 *  moment of the smoke, and is pictured gathered. */
export const momentDecor: DecorArtifactV2<typeof MOMENT_SCHEMA> & { readonly aspect: MomentAspect } = Object.freeze({
  name: MOMENT_NAME,
  label: momentEnglish(MOMENT_KEYS.label),
  labelKey: MOMENT_KEYS.label,
  hint: momentEnglish(MOMENT_KEYS.hint),
  hintKey: MOMENT_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M24 30 L76 30 L76 78 L24 78 Z M31 45 L31 71 L69 71 L69 45 Z' },
    { path: 'M37 22 L37 34 M63 22 L63 34', line: 6 },
    { dot: [50, 58, 6] as const },
  ],
  aspect: momentAspect(),
  role: 'prop' as const,
  schema: MOMENT_SCHEMA,
  // Gathered, at rest, its cards written: it does nothing until it is pressed.
  still: Object.freeze({ at: STILL_AT }),
  make: (context: DecorContext, props?: MomentProps) => makeMoment(context, props),
})
