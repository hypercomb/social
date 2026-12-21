// revolucionstyle.com/decor/artifacts/drawer/drawer-decor.ts
//
// THE DRAWER — a holder (W3-R09, documentation/journal-traits-and-units.md
// §3.6): a drawer in a wooden case, its front a panel with a brass pull. It
// holds many things, and pages when it must. One artifact (kit/decor.ts): it
// stands on its own, carries its own look, and depends on no other artifact.
//
// SHUT, IT SHOWS ITS CASE: honey wood, its top's front edge a moulded lip,
// and, where the tile gives it one, a card in a brass frame saying what it
// holds (the tile's `label`, in the look's label type and loud ink). With
// no label there is no card: nothing on it waits to be written in (art
// direction §1: nothing reads as an empty field). PULLED OUT, it shows its
// rows: the drawer slides out of the case toward the viewer over the depth
// time, and everything in it comes with it. It is pulled out by a press, by
// its act, by its tile (`open`), and wherever it is shown one press in from
// the room (its depth is its own word: the drawer alone and whole, pulled
// out). Under the pointer, a shut drawer slides out a crack. HOLDING
// SOMETHING, IT PEEKS (the closing pass): a shut drawer with a guest in it
// rests a little way out (`DRAWER_PEEK`), so the front of its page shows
// over the lip and a closed blank box is never all there is to see; it
// invites the press that pulls it the rest of the way. Empty, it rests shut.
// The whole stays
// in the room it takes: as the drawer comes out, the case gives way behind,
// so the frame never fits it again.
//
// ITS PLACES. `places` squares, each made for a card, a wheel or a print,
// `rows` deep and as many across as it takes, never more than `across`
// (three as it comes, drawer-shape.ts). Each is a seat called `place-1`,
// `place-2`, … page by page, its room the square less a little, so what
// lies there is drawn as large as the square allows and never smaller.
// Every guest lies on the lining by its underside (`by.z = -1`). WHAT A
// PLACE TAKES is the tile's (`takes`, as the box's and the tray's); as it
// comes, anything.
//
// ITS PAGES. What does not fit in its rows lies on the next page. The seats
// of the page that shows lie in the drawer; the others lie inside the case,
// under its top, where nothing of them is seen. On the case's top, a row of
// BRASS TABS, one a page, each a finger's press: the bright one is the page
// that shows, and a press on another turns to it (the drawer slides shut,
// that page comes to the front, and it slides out again). Its acts turn to
// the next page and the one before, for a route with no pointer. Which page
// shows is reported in what it shows (`leaf`), so a still, or the drawer
// made again when a context is got back, shows the page the reader left it
// at; the tile may also say where it opens.
//
// WHAT A PRESS DOES (W3-R09 fix round). Its front or its pull pulls it out
// or pushes it shut; a tab turns to its page (pulling it out, if shut); a
// press on its case pulls a shut drawer out, and is nothing when it is out;
// a press on its lining or its walls, beside what it holds, is nothing: a
// finger that just misses a guest never shuts it.
//
// EVERY COLOUR IS THE LOOK'S, as the room has it (`DecorScene.look`): the
// case honey wood, the drawer pale wood lined with paper, the pull, the
// frame and the tabs brass, every shadow the look's shadow.

import type * as P from '@pixi/3d'
import {
  DECOR_ROLES,
  decorProps,
  type DecorAct,
  type DecorArtifactV2,
  type DecorContext,
  type DecorInstance,
  type DecorPropsOf,
  type DecorPropsSchema,
  type DecorRole,
  type DecorSeat,
} from '../../kit/decor.js'
import { canvasTexture } from '../../kit/canvas-texture.js'
import { Owned } from '../../kit/dispose.js'
import { flatQuad } from '../../kit/parts/flat-quad.js'
import { letterCount } from '../../kit/parts/letters.js'
import { paintHeldSlip, type HeldSlip } from '../../kit/parts/tag/tag-paint.js'
import type { DecorScene } from '../../kit/scene.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MOTION, easeAt, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import {
  DRAWER, DRAWER_ACROSS, DRAWER_CASE_TOP, DRAWER_COLUMNS_MOST, DRAWER_LINING_TOP, DRAWER_PLACES_MOST, DRAWER_ROWS_MOST, DRAWER_WALL_TOP,
  PLAIN_PICTURE,
  caseSlabs, drawerLayout, drawerSlabs, frameSlabs, pullSlabs, slabsArrays, tabSlabs,
  type DrawerLayout, type ShapeArrays,
} from './drawer-shape.js'
import { DRAWER_KEYS, drawerEnglish } from './drawer-words.js'

// ── what it varies by ─────────────────────────────────────────────────

/**
 * The drawer's props, kept on its own tile (kit/settings/):
 *
 *   places  how many things it holds, 1 to 48
 *   rows    how many rows deep it is: what shows at once is as many rows,
 *           up to `across` wide; the rest is on later pages
 *   across  how many across at the most, 1 to 5
 *   label   the words on the card on its case; none, no card
 *   open    whether it stands pulled out
 *   leaf    which page shows, from 0 (`page` is the contract's writing page)
 *   takes   what its places take: words and roles; empty, anything
 */
export const DRAWER_SCHEMA = {
  places: { kind: 'number', default: 12, min: 1, max: DRAWER_PLACES_MOST },
  rows: { kind: 'number', default: 2, min: 1, max: DRAWER_ROWS_MOST },
  across: { kind: 'number', default: DRAWER_ACROSS, min: 1, max: DRAWER_COLUMNS_MOST },
  label: { kind: 'text', default: '', max: 32, oneLine: true, cut: true },
  open: { kind: 'flag', default: false },
  leaf: { kind: 'number', default: 0, min: 0, max: DRAWER_PLACES_MOST - 1 },
  takes: { kind: 'text', default: '', max: 160, oneLine: true, cut: true },
} as const satisfies DecorPropsSchema

export type DrawerProps = DecorPropsOf<typeof DRAWER_SCHEMA>

/** How it likes to be looked at: straight down, as the desk is. */
export const DRAWER_REST = Object.freeze({ yaw: 0, pitch: 0, sway: 0 })

/** The tier its grain is painted at, for each tier it is drawn at: its
 *  case's top is most of what it looks like, so at the finest its grain is
 *  too. */
export const DRAWER_TIER: Readonly<Record<Tier, Tier>> = Object.freeze({ high: 'high', mid: 'mid', low: 'low' })

/** Under the pointer, how far a shut drawer slides out, as a part of the way. */
export const DRAWER_CRACK = 0.06

/** Shut but holding something, how far it rests out, as a part of the way:
 *  enough that the front of its page shows over the lip. */
export const DRAWER_PEEK = 0.3

// ── its seats ─────────────────────────────────────────────────────────

const WORD = /^[a-z][a-z0-9-]*$/

// SHARED-PART DEBT (D-40): this reading of a takes line is the box's and
// the tray's word for word. Its one home is beside `seatTakes` in
// kit/decor.ts (asked of the kit's owner in W3-R09's integrator notes);
// when it lands there, the three copies are deleted.
/** What a place takes, read from a line of words and roles: a role is taken
 *  by its role, anything else by its word. Nothing readable, anything. */
export function drawerTakes(line: string): Pick<DecorSeat, 'words' | 'roles'> {
  const tokens = [...new Set(String(line ?? '').toLowerCase().split(/[\s,;]+/).filter(token => WORD.test(token)))]
  const roles = tokens.filter(token => (DECOR_ROLES as readonly string[]).includes(token)) as DecorRole[]
  const words = tokens.filter(token => !(DECOR_ROLES as readonly string[]).includes(token))
  return { ...(words.length ? { words } : {}), ...(roles.length ? { roles } : {}) }
}

/** Where its parts are, `out` of the way pulled out (0 shut, 1 out): the
 *  case moved back half the pull, the drawer forward half of it, so the
 *  whole keeps to its room. In the case's frame, from where it stands shut. */
export const drawerAt = (layout: DrawerLayout, out: number): { readonly caseY: number; readonly drawerY: number } =>
  ({ caseY: (out * layout.pull) / 2, drawerY: -out * layout.pull })

/** Every place, as a seat, `out` of the way pulled out with `page` showing,
 *  said from the node (whose middle is `centre` of the case's frame). The
 *  page that shows lies in the drawer; every other lies inside the case. */
export function drawerSeats(layout: DrawerLayout, takes: string, centre: { readonly x: number; readonly y: number; readonly z: number }, out: number, page: number): DecorSeat[] {
  const room = { x: DRAWER.cell - DRAWER.gap, y: DRAWER.cell - DRAWER.gap }
  const taking = drawerTakes(takes)
  const at = drawerAt(layout, out)
  return layout.cells.map((cell, index) => ({
    name: `place-${index + 1}`,
    at: {
      x: cell.x - centre.x,
      y: at.caseY + (cell.page === page ? at.drawerY : 0) + layout.inside.y / 2 + cell.y - centre.y,
      z: DRAWER_LINING_TOP - centre.z,
    },
    room,
    by: { z: -1 },
    ...taking,
    // The pages that do not show lie inside the case, where the page that
    // shows lies when it is pushed in: what sits there is not drawn, so a
    // second page never stands over the first.
    ...(cell.page === page ? {} : { stowed: true }),
  }))
}

/** A page asked for, as a page the drawer has: from 0 to its last. */
export const drawerLeaf = (layout: DrawerLayout, leaf: number): number =>
  Math.max(0, Math.min(layout.pages - 1, Math.round(Number.isFinite(leaf) ? leaf : 0)))

// ── its label ─────────────────────────────────────────────────────────

/** How its card is painted: how fine, how large its words are on it, and how
 *  far its edges run under the frame's rim (a part of the rim). */
export const DRAWER_CARD = Object.freeze({ px: 160, letter: 0.42, under: 0.6 })

/** The card in its frame, its window `wide` by `tall`, with the label on it:
 *  the kit's tag (kit/parts/tag `paintHeldSlip`) cut to fill the window, its
 *  edges run under the rim; the drawer's own painter, which shrank a long
 *  word with no floor, is gone (W3-12 F9). A word too long for one line
 *  breaks onto two, and the card is set into the window whole. Null where
 *  there is no label. `drawn`: CSS pixels a unit is drawn across, if known. */
export function drawerCard(label: string, look: Look, wide: number, tall: number, drawn?: number): HeldSlip | null {
  const under = DRAWER.frame.rim * DRAWER_CARD.under
  const high = tall + 2 * under
  return paintHeldSlip(label, look, {
    tall: high, tuck: under / high, most: wide + 2 * under, sides: under, fill: true, letter: DRAWER_CARD.letter * tall / high, pad: 0.06 * wide / high,
    px: DRAWER_CARD.px / high, seed: letterCount(label.trim()) + 3, ...(drawn ? { drawn } : {}),
  })
}

// ── making it ─────────────────────────────────────────────────────────

const NEUTRAL = (): number => toNumber(MAP_DATA.full)
const ON_DESK = 0.02
const SHADOW_ROOM = 0.6

interface Placement {
  readonly look: Look
  readonly tier: Tier
  readonly support: MaterialSupport
}

/** Which part of it a press landed on, as far as a press means anything
 *  different: its case, its front (and pull), what it holds things on
 *  (its lining and walls), or one of its page tabs. */
export type DrawerPart = 'case' | 'front' | 'inside' | 'tab'

/** One making of everything the drawer draws. */
interface Built {
  readonly body: P.Container3D
  readonly owned: Owned
  readonly layout: DrawerLayout
  readonly centre: { readonly x: number; readonly y: number; readonly z: number }
  readonly extent: { readonly x: number; readonly y: number; readonly z: number }
  readonly caseNode: P.Container3D
  readonly drawerNode: P.Container3D
  readonly parts: Map<P.Container3D, DrawerPart>
  /** Its page tabs, left to right, a page each. */
  readonly tabs: readonly P.Mesh3D[]
  readonly brass: { readonly bright: P.BaseMaterial3D; readonly shade: P.BaseMaterial3D }
}

function build(context: DecorContext, props: DrawerProps, placement: Placement): Built {
  const { pixi, p3d } = context
  const { look, tier, support } = placement
  const owned = new Owned()
  const parts = new Map<P.Container3D, DrawerPart>()
  const layout = drawerLayout(props.places, props.rows, props.across)
  const body = new p3d.Container3D()
  body.label = 'journal:drawer'
  try {
    const mesh = (arrays: ShapeArrays, material: P.BaseMaterial3D, label: string, parent: P.Container3D, part: DrawerPart): P.Mesh3D => {
      const geometry = owned.thing(new p3d.Geometry3D(arrays))
      const made = new p3d.Mesh3D({ geometry, material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
      made.label = `journal:drawer:${label}`
      parts.set(made, part)
      return made
    }
    const fall = (height: number): { x: number; y: number } => shadowFall(KEY_FROM, height)
    const wood: MadeMaterial = owned.thing(makeMaterial(context, 'wood', { tint: 'honey', support, tier: DRAWER_TIER[tier], repeat: [1, 1] }))
    const pale: MadeMaterial = owned.thing(makeMaterial(context, 'wood', { tint: 'pale', support, tier: DRAWER_TIER[tier], repeat: [1, 1], seed: 7 }))
    const paper: MadeMaterial = owned.thing(makeMaterial(context, 'paper', { tint: 'fibre', support, tier: DRAWER_TIER[tier], repeat: [1, 1] }))
    const bright: MadeMaterial = owned.thing(makeMaterial(context, 'brass', { tint: 'bright', support, tier }))
    const shade: MadeMaterial = owned.thing(makeMaterial(context, 'brass', { tint: 'shade', support, tier }))

    // The case, and what is on its top.
    const caseNode = new p3d.Container3D()
    caseNode.label = 'journal:drawer:case-node'
    body.addChild(caseNode)
    const caseShadow = owned.thing(makeContactShadow(context, { look, fall }, {
      width: layout.caseLength, depth: layout.caseDepth, lift: DRAWER_CASE_TOP, level: 'contact', round: false, tier,
    }))
    caseShadow.node.position.set(0, layout.caseDepth / 2, ON_DESK / 2)
    caseNode.addChild(caseShadow.node)
    mesh(slabsArrays(caseSlabs(layout)), wood.material, 'case', caseNode, 'case')
    const tabs = tabSlabs(layout).map((slab, index) => mesh(slabsArrays([slab]), shade.material, `tab-${index + 1}`, caseNode, 'tab'))
    // Its label, only where it has one: a card in a brass frame.
    const frame = frameSlabs(layout)
    const card = drawerCard(props.label, look, frame.card.wide, frame.card.tall, context.scene?.pixelsPerUnit)
    if (props.label.trim()) mesh(slabsArrays(frame.edges), bright.material, 'frame', caseNode, 'case')
    // Its card, where its words can be read at the size it is drawn.
    if (card) {
      const picture = card.picture ? owned.texture(canvasTexture({ pixi }, card.picture.canvas, { repeat: false, anisotropy: Math.min(4, support.anisotropy) })) : undefined
      const cardPaper = owned.thing(new p3d.PhongMaterial({
        label: 'journal:drawer:card',
        baseColor: picture ? NEUTRAL() : toNumber(look.plate),
        ...(picture ? { baseColorTexture: picture } : {}),
        specularColor: NEUTRAL(), shininess: 6, specularStrength: 0.06,
        // Its shadow is the picture's own: drawn through.
        ...(picture ? { alphaMode: 'blend' as const } : {}),
      }))
      // Set into the window whole: a card of two lines is set a little smaller, never past the rim.
      const reach = { wide: frame.card.wide + 2 * card.under, tall: frame.card.tall + 2 * card.under }
      const k = Math.min(1, reach.tall / card.tall, reach.wide / card.slip)
      const laid = mesh(flatQuad(card.width * k, card.height * k), cardPaper, 'card', caseNode, 'case')
      // The slip's middle on the window's: its top runs `under` beneath the rim, as do its sides and its foot.
      laid.position.set(frame.card.x + card.offset.x * k, frame.card.y + card.offset.y * k, DRAWER_CASE_TOP + DRAWER.frame.rise / 2)
    }

    // The drawer, which slides out of the case's front.
    const drawerNode = new p3d.Container3D()
    drawerNode.label = 'journal:drawer:drawer-node'
    caseNode.addChild(drawerNode)
    const slabs = drawerSlabs(layout)
    const reach = layout.inside.y + DRAWER.wall + DRAWER.front.thick
    const drawerShadow = owned.thing(makeContactShadow(context, { look, fall }, {
      width: layout.inside.x + 2 * DRAWER.wall, depth: reach, lift: DRAWER_WALL_TOP, level: 'contact', round: false, tier,
    }))
    drawerShadow.node.position.set(0, reach / 2 - DRAWER.front.thick, ON_DESK / 2)
    drawerNode.addChild(drawerShadow.node)
    mesh(slabsArrays(slabs.body), pale.material, 'inside', drawerNode, 'inside')
    mesh(slabsArrays(slabs.lining, PLAIN_PICTURE), paper.material, 'lining', drawerNode, 'inside')
    mesh(slabsArrays(slabs.front), wood.material, 'front', drawerNode, 'front')
    mesh(slabsArrays(pullSlabs()), bright.material, 'pull', drawerNode, 'front')

    const nearest = -DRAWER.front.thick - DRAWER.pull.reach
    const highest = Math.max(DRAWER_CASE_TOP + DRAWER.lip.rise, DRAWER_CASE_TOP + DRAWER.tab.rise, DRAWER.front.tall)
    const centre = { x: 0, y: (nearest + layout.caseDepth) / 2, z: highest / 2 }
    const extent = {
      x: layout.caseLength + DRAWER.lip.over + 2 * SHADOW_ROOM,
      y: layout.caseDepth - nearest + layout.pull + 2 * SHADOW_ROOM,
      z: 2 * centre.z,
    }
    body.position.set(-centre.x, -centre.y, -centre.z)
    return { body, owned, layout, centre, extent, caseNode, drawerNode, parts, tabs, brass: { bright: bright.material, shade: shade.material } }
  } catch (error) {
    owned.release(body)
    throw error
  }
}

function placementOf(scene: DecorScene | undefined, support: MaterialSupport): Placement {
  return { look: scene?.look ?? LOOK, tier: scene?.tier ?? 'high', support }
}

// SHARED-PART DEBT (D-40): this tween is the box's word for word; its home
// is the kit, beside the look's easing, when its owner takes it.
interface Tween { from: number; to: number; start: number; span: number }

const valueOf = (tween: Tween, time: number): number => {
  if (tween.span <= 0 || time >= tween.start + tween.span) return tween.to
  return tween.from + (tween.to - tween.from) * easeAt(EASE.arrive, Math.max(0, (time - tween.start) / tween.span))
}

/** The drawer, made: a decoration, and what more a harness may ask of it. */
export interface DrawerInstance extends DecorInstance<DrawerProps> {
  readonly layout: DrawerLayout
  readonly seats: readonly DecorSeat[]
  /** Which of its places hold something now, by seat, with the guest's word. */
  readonly holding: ReadonlyMap<string, string>
  /** Whether it is pulled out, how far now (0 to 1), and which of its
   *  pages of places shows, from 0 (`page` is the contract's writing page). */
  readonly opened: boolean
  readonly out: number
  readonly leaf: number
  /** Pull it out (true) or push it shut (false), as a press would. */
  open(on: boolean): void
  /** Turn to the next page, to the one before, or to one page, as a press on its tab would. */
  next(): void
  previous(): void
  turnTo(leaf: number): void
  /** Show other props: its schema has fields, so it always has this. */
  set(props: Partial<DrawerProps>): void
}

/** Make one drawer. Exported for the frames and harnesses that ask more of it. */
export function makeDrawer(context: DecorContext, given?: Partial<DrawerProps>): DrawerInstance {
  const scene = context.scene
  const support = materialSupport(context)
  let props: DrawerProps = decorProps(DRAWER_SCHEMA, given).props
  let placement = placementOf(scene, support)
  const node = new context.p3d.Container3D()
  node.label = 'journal:drawer:node'
  let built = build(context, props, placement)
  node.addChild(built.body)
  const holding = new Map<string, string>()
  let now = 0
  let hover = false
  let gone = false
  let page = drawerLeaf(built.layout, props.leaf)
  let pending: number | null = null
  const deep = (): boolean => (scene?.level ?? 0) > 0
  let opened = props.open || deep()
  const motion: Tween = { from: opened ? 1 : 0, to: opened ? 1 : 0, start: 0, span: 0 }

  const travel = (): number => (scene?.calm ? 0 : MOTION.depth / 1000)
  const outNow = (): number => {
    const out = valueOf(motion, now)
    const rests = !opened && pending === null ? (holding.size ? DRAWER_PEEK : 0) + (hover ? DRAWER_CRACK : 0) : 0
    return Math.min(1, out + rests * (1 - out))
  }
  const aim = (to: number, span: number): void => {
    motion.from = valueOf(motion, now)
    motion.to = to
    motion.start = now
    motion.span = span
  }
  const show = (): void => {
    // A page turn: once the drawer is in, the page asked for comes to the front and it slides out again.
    if (pending !== null && valueOf(motion, now) <= 1e-6 && (motion.span <= 0 || now >= motion.start + motion.span)) {
      page = pending
      pending = null
      aim(1, travel() / 2)
    }
    const at = drawerAt(built.layout, outNow())
    built.caseNode.position.y = at.caseY
    built.drawerNode.position.y = at.drawerY
    // The bright tab is the page that shows, or, while it turns, the page it turns to.
    const lit = pending ?? page
    built.tabs.forEach((tab, index) => { tab.material = index === lit ? built.brass.bright : built.brass.shade })
  }
  const openTo = (on: boolean): void => {
    // A turn under way when it is pushed in or pulled out lands where it was going.
    if (pending !== null) { page = pending; pending = null }
    if (on === opened && motion.to === (on ? 1 : 0)) return
    opened = on
    aim(on ? 1 : 0, travel())
    show()
  }
  /** Turn to a page: shut, it is that page that comes out when it is
   *  pulled; out, it slides in, the page comes to the front, and out again. */
  const turnTo = (leaf: number): void => {
    const to = drawerLeaf(built.layout, leaf)
    if (!opened) { page = to; pending = null; show(); return }
    if (to === (pending ?? page)) return
    // Asked back to the page that shows while it turns away: it comes out again.
    if (to === page) { pending = null; aim(1, travel() / 2); show(); return }
    if (travel() <= 0) { page = to; pending = null; aim(1, 0); show(); return }
    pending = to
    aim(0, travel() / 2)
    show()
  }
  const step = (by: number): void => {
    const pages = built.layout.pages
    if (!opened || pages < 2) return
    turnTo(((pending ?? page) + by + pages) % pages)
  }
  const rebuild = (): void => {
    const next = build(context, props, placement)
    const was = built
    built = next
    node.addChild(next.body)
    was.owned.release(was.body)
    // Fewer pages than it had: what showed, or was being turned to, is a page it still has.
    page = drawerLeaf(built.layout, page)
    if (pending !== null) pending = drawerLeaf(built.layout, pending)
    if (pending === page) { pending = null; aim(opened ? 1 : 0, travel() / 2) }
    show()
  }
  /** Whether a seat of that name is one of its places now. */
  const isPlace = (name: string): boolean => /^place-[1-9][0-9]*$/.test(name) && Number(name.slice('place-'.length)) <= built.layout.cells.length
  const forget = (): void => {
    for (const name of [...holding.keys()]) if (!isPlace(name)) holding.delete(name)
  }
  /** Which part of it a press landed on, and, for a tab, its page. */
  const partOf = (part: P.Container3D | null | undefined): { readonly which: DrawerPart; readonly tab: number } | null => {
    for (let at: P.Container3D | null = part ?? null; at && at !== node; at = at.parent as P.Container3D | null) {
      const which = built.parts.get(at)
      if (which) return { which, tab: which === 'tab' ? built.tabs.indexOf(at as P.Mesh3D) : -1 }
    }
    return null
  }
  show()

  let level = scene?.level ?? 0
  const stop = scene?.watch(() => {
    if (gone) return
    if ((scene?.level ?? 0) !== level) {
      level = scene?.level ?? 0
      openTo(props.open || deep())
    }
    const next = placementOf(scene, support)
    if (next.look === placement.look && next.tier === placement.tier) return
    placement = next
    rebuild()
  })

  const instance: DrawerInstance = {
    node,
    get extent() { return built.extent },
    rest: DRAWER_REST,
    portable: false,
    get layout() { return built.layout },
    get seats() { return gone ? [] : drawerSeats(built.layout, props.takes, built.centre, outNow(), page) },
    get holding() { return holding },
    // What it shows now: pulled out or not, and at which page, so a second
    // making (a still, a context got back) is the first as it stands.
    get showing() { return { ...props, open: opened, leaf: pending ?? page } },
    get opened() { return opened },
    get out() { return outNow() },
    get leaf() { return page },

    get acts(): readonly DecorAct[] {
      if (gone) return []
      const key = opened ? DRAWER_KEYS.shut : DRAWER_KEYS.open
      const acts: DecorAct[] = [{ key, label: drawerEnglish(key), run: () => { instance.open(!opened) } }]
      if (built.layout.pages > 1) {
        acts.push({ key: DRAWER_KEYS.previous, label: drawerEnglish(DRAWER_KEYS.previous), ready: () => opened && !gone, run: () => { instance.previous() } })
        acts.push({ key: DRAWER_KEYS.next, label: drawerEnglish(DRAWER_KEYS.next), ready: () => opened && !gone, run: () => { instance.next() } })
      }
      return acts
    },

    open(on: boolean): void {
      if (gone) return
      openTo(on)
    },

    next(): void {
      if (gone) return
      step(1)
    },

    previous(): void {
      if (gone) return
      step(-1)
    },

    turnTo(leaf: number): void {
      if (gone) return
      turnTo(leaf)
    },

    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      show()
    },

    tap(part: P.Container3D): void {
      if (gone) return
      // A press on the whole (a route with no pointer) is a press on its pull.
      const pressed = part === node ? { which: 'front' as const, tab: -1 } : partOf(part)
      if (!pressed) return
      if (pressed.which === 'front') { openTo(!opened); return }
      if (pressed.which === 'tab') {
        turnTo(pressed.tab)
        if (!opened) openTo(true)
        return
      }
      // Its case pulls a shut drawer out; beside what it holds, a press is nothing.
      if (pressed.which === 'case' && !opened) openTo(true)
    },

    hovered(on: boolean): void {
      if (gone) return
      hover = on
      show()
    },

    seated(seat: string, guest: string | null): void {
      if (gone || !isPlace(seat)) return
      const had = holding.size
      if (guest) holding.set(seat, guest)
      else holding.delete(seat)
      if (!had !== !holding.size) show()
    },

    set(next: Partial<DrawerProps>): void {
      if (gone) return
      const was = props
      props = decorProps(DRAWER_SCHEMA, { ...props, ...next }).props
      if (props.places !== was.places || props.rows !== was.rows || props.across !== was.across || props.label !== was.label) rebuild()
      forget()
      if (props.leaf !== was.leaf) turnTo(props.leaf)
      if (props.open !== was.open) openTo(props.open || deep())
      show()
    },

    dispose(): void {
      if (gone) return
      gone = true
      stop?.()
      holding.clear()
      built.owned.release(built.body)
      try { node.destroy({ children: true }) } catch { /* already gone */ }
    },
  }
  return instance
}

export const drawerDecor: DecorArtifactV2<typeof DRAWER_SCHEMA> = {
  name: 'drawer',
  label: drawerEnglish(DRAWER_KEYS.label),
  labelKey: DRAWER_KEYS.label,
  hint: drawerEnglish(DRAWER_KEYS.hint),
  hintKey: DRAWER_KEYS.hint,
  // A holder stands where a prop stands; the contract has no holder role (W3-R09).
  role: 'prop',
  schema: DRAWER_SCHEMA,
  // One press deeper it is shown alone and whole, pulled out.
  depth: 'drawer',
  // Its picture for the wall: as it stands, at once.
  still: { at: 1 },
  make: (context, props) => makeDrawer(context, props),
}
