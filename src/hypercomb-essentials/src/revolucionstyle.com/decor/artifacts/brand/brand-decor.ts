// revolucionstyle.com/decor/artifacts/brand/brand-decor.ts
//
// THE BAND BOOK: the brand picker, the makers people wrote about (package
// W2-11 of documentation/cigar-journal-master-plan.md). It is its own
// artifact under its own word, `brand`, and stands as a PROP: a thing on the
// desk, waiting on the shelf until it is reached for, as the humidor and the
// glass do. It imports no other artifact and no frame.
//
// WHAT IT LOOKS LIKE. A collector's pad of tooled leather (its leather is a
// prop: tan, as the pen's tray is, or cordovan; the look's leather tints),
// its corners rounded and its edge turned down in a roll, the window's light
// falling across its face, with a gilt rule pressed round it. On it lie the
// bands of the cigars people wrote about, slipped off and pressed flat (the
// kit's maker's band, kit/parts/band/band.ts; where they lie, brand-band.ts),
// two to a row, every name in sight. Each band is printed
// in a pen ink or left cream, its name in a paper cartouche on its crest,
// its gilt foil that catches the window. NO MAKER IS SHIPPED (D-25) and no
// real label art is drawn (plan section 12): every band is the maker of a
// cigar someone recorded, its name as they wrote it. With nothing recorded
// yet, the pad holds one blank band. Every band casts a soft shadow on the
// pad (never past its edge); the pad casts its own on the desk.
//
// HANDLED, NOT A FORM (art direction, "Rich interaction, not work UX").
// Under the pointer the bands spread a little and the top one lifts toward
// the hand, its shadow falling further. Pressed, the bands spread open and
// the press asks for what setting it on the page would do (`use`): the scene
// draws the drawer of cards out beside it (scene/seams/choices.ts, the
// picker panel), one card per maker, in the order the bands lie, each
// pencilled with where it came from and how many of its cigars people wrote
// about; "write your own" for a maker nobody has written about yet. Open:
// a press on a band chooses that maker, there on the pad; a press on the pad
// brings the drawer back; a press on the gilt edge closes the book. Carried,
// the bands close together. Once the page says a maker, its band lies on
// top, proud of the rest under a brass clip, and the book closes on it.
// Shown alone, it lies open. With less motion asked for, every change is
// shown where it lands. The keys do all of it: open, the drawer, the next
// band, choose this band, close.
//
// WHAT IT TELLS THE PAGE is its aspect: the maker's line, `Brand: <the maker>`,
// among the makers people wrote about (brand-offer.ts). A maker has no
// starter id (CT6): the entry keeps its words as written on the line, and
// they join across people by the fold, as the cigar record's `brand` does.
// The aspect has more than CT1 asks, for a scene that asks for it (a scene
// that does not leaves the drawer and the entry as they were):
//
//   suggestions  the cards laid nearest: the maker of the cigar this entry
//                already names, then the makers of the cigars the match
//                engine suggests for what this entry says, each a maker of
//                the catalog, labelled by its source. Every band book
//                standing hears them and lays those makers next on its pad.
//   chose        a card chosen (or words written): the entry's maker is
//                these words, under the word `brand` of the draft handed in,
//                so every band book reading that draft lays it on top
//   unchose      a card let go: the words leave the draft
//
// It follows the entry through the scene's draft (`brand`: the line's
// answers; `cigar`: the record the entry names) and the catalog (its
// `change`), and repaints its bands only when what lies on the pad changes.
// A band's picture is kept by what it shows (kit/texture-cache.ts): laid
// again, it is not painted again.
//
// NO PRICE, NO BUY CONTROL, NO STOCK (D-16, D-31).
//
// EVERY COLOUR IS THE LOOK'S: the leather and the brass are the materials'
// own tints; the bands' prints, rules and names are the paper's, the inks'
// and the brass's tints (kit/parts/band/band-maker.ts); the shadows are the room's
// (`DecorScene.look`).

import type * as P from '@pixi/3d'
import type {
  DecorAct, DecorArtifactV2, DecorAsk, DecorAspect, DecorChoice, DecorContext, DecorInstance, DecorPropsOf, DecorValue,
} from '../../kit/decor.js'
import type { DecorDraft } from '../../kit/scene.js'
import { cachedTexture, textureBytes as bytesOf } from '../../kit/texture-cache.js'
import { Owned } from '../../kit/dispose.js'
import { EASE, KEY_FROM, LOOK, MAP_DATA, MATERIAL_TINT, MOTION, TYPE_FAMILY, easeAt, toNumber, type Look, type Tier } from '../../look/journal-look.js'
import { makeContactShadow, shadowFall, type ContactShadow } from '../../look/light.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport } from '../../look/materials.js'
import type { MatchEntry, MatchOptions } from '../../../discovery/match.js'
import { catalogHeld, catalogNow, cigarCatalog, hearOwnCigars, wantSharedCigars, type CatalogView } from '../../../cigar/catalog-view.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { JOURNAL_BAND_WORD } from '../../../journal/entry/journal-document.js'
import {
  OWN_CIGARS_WAIT_MS, cigarOfferWord, houseBeside, journalCigars, type CigarChooserAsk, type CigarChooserDeps,
} from '../../../journal/choices/cigar-chooser.js'
import { CIGAR_OFFER_KEYS } from '../../../journal/choices/cigar-offer.js'
import { houseCigars, houseOffered, type HouseCigar } from '../../../journal/choices/house-cigars.js'
import {
  MAKER_BAND, MAKER_BAND_PAINT, MAKER_BAND_SHAPE, makerBandArrays, paintMakerBand, paintMakerBandGilt,
} from '../../kit/parts/band/band.js'
import { FAN, PAD, bandPlaces, keepInside, padArrays } from './brand-band.js'
import {
  BANDS_MOST, BRAND_CIGAR_WORD, BRAND_WORD, bandsShown, brandCards, brandNearest, brandQuery, brandSaid, brandsOf,
  type BandShown, type BrandCard,
} from './brand-offer.js'
import { BRAND_KEYS, brandEnglish, brandWord } from './brand-words.js'

/** The word it is asked for by. */
export const BRAND_NAME = BRAND_WORD

/** What its pad is made of: the look's leather tints. */
export const BRAND_LEATHERS = Object.freeze(['tan', 'cordovan'] as const)
export type BrandLeather = (typeof BRAND_LEATHERS)[number]

/** What it varies by: its leather, how many bands lie on it, and whether it
 *  lies open. Tan by default: the room stays light (the pen's tray is tan). */
export const BRAND_SCHEMA = Object.freeze({
  leather: Object.freeze({ kind: 'choice' as const, default: 'tan' as BrandLeather, options: BRAND_LEATHERS }),
  bands: Object.freeze({ kind: 'number' as const, default: 4, min: 1, max: BANDS_MOST }),
  spread: Object.freeze({ kind: 'flag' as const, default: false }),
})
export type BrandProps = DecorPropsOf<typeof BRAND_SCHEMA>

/** The room it takes, centred on its node. */
const EXTENT = Object.freeze({ x: PAD.long + 0.5, y: PAD.tall + 0.5, z: 1.2 })
/** How it rests: tipped back a little, so the pad's edge and the bands'
 *  lift are seen. It lies still: nothing loops for attention. */
const REST = Object.freeze({ yaw: 0, pitch: 0.28, sway: 0 })
/** How far apart the bands lie, one over the next, in inches. */
const LAYER = 0.016
/** The gilt rule pressed round the pad: how far in from its edge, how wide. */
const TOOLING = Object.freeze({ inset: 0.3, wide: 0.05, proud: 0.008 })
/** The brass clip on the chosen band's strip end: how wide, how far past
 *  the strip it reaches, how thick, and how far in from the strip's end. */
const CLIP = Object.freeze({ wide: 0.26, over: 0.07, thick: 0.03, inset: 0.34 })
/** How far in from the pad's face edge a band's shadow keeps. */
const SHADOW_KEEP = 0.06

// ── the aspect ────────────────────────────────────────────────────────

/** What a scene that asks for suggestions hands over. */
export interface BrandSuggestionsAsk {
  /** The entries the match engine reads (CT3 shapes). */
  readonly entries: Iterable<MatchEntry>
  /** What the entry holds under a word: the draft's `read`. Left out, the
   *  entry says nothing yet. */
  readonly read?: (word: string) => readonly DecorValue[]
  readonly lists?: MatchOptions['lists']
  readonly limit?: number
}

/** The band book's aspect: the maker's line among the makers people wrote
 *  about, the suggestions it offers a scene that asks, and what a choice
 *  puts in the entry's draft. */
export interface BrandAspect extends DecorAspect {
  /** The makers to choose among. Asked with the journal the entry is in,
   *  the cigars its entries name are heard first (`BrandChoicesAsk`). */
  choices(ask?: BrandChoicesAsk): Promise<BrandCard[]>
  /** The cards laid nearest. Every band book standing lays them next. */
  suggestions(ask: BrandSuggestionsAsk): Promise<BrandCard[]>
  /** A card was chosen, or words were written: the entry's maker is these
   *  words, held under `brand` in the draft handed in. Answers the words
   *  held, or null where there were none. */
  chose(choice: Pick<DecorChoice, 'label'>, draft?: Pick<DecorDraft, 'set'> | null): string | null
  /** A card was let go of: its words, by the fold, leave the draft. */
  unchose(choice: Pick<DecorChoice, 'label'>, draft?: Pick<DecorDraft, 'read' | 'set'> | null): void
  /** The draft's word the band of the cigar itself is held under, a picture
   *  by its signature (jwize 2026-12-25: "the actual band of the real cigar
   *  can be replaced by the participant"). A scene that asks for it offers,
   *  beside the makers, the participant's own picture of the band. */
  readonly wears: string
}

/** Who hears the makers laid nearest, by the folds of their names: every
 *  band book standing. The last laid is kept, so a band book made again (a
 *  still's second cast, a room made again) lays what the drawer last showed. */
const nearestHeard = new Set<(keys: readonly string[]) => void>()
let nearestLast: readonly string[] = Object.freeze([])

/** How long a band book pressed with nothing yet to deal waits for the
 *  catalog to hear what others offered, in milliseconds: the moment the
 *  cigar chooser waits for the participant's own cigars
 *  (journal/choices/cigar-chooser.ts `OWN_CIGARS_WAIT_MS`). */
export const BRAND_SHARED_WAIT_MS = 1200

/** What the aspect asks with besides the catalog and the house's examples:
 *  how it says a chooser is opening, and how long it waits for what that
 *  gathers where it has nothing yet to deal; and, as the cigar chooser asks
 *  them, the participant's own entries of a journal and how long it waits
 *  for them (journal/choices/cigar-chooser.ts `CigarChooserDeps`). */
export interface BrandAspectDeps extends Pick<CigarChooserDeps, 'wanted' | 'own' | 'ownWait'> {
  readonly wait?: number
}

/** What a press may ask the band book's drawer with: the journal the entry
 *  is in, as the cigar chooser's drawer is asked (`CigarChooserAsk`). A
 *  scene that hands it in has the makers of the participant's own entries
 *  dealt the first time, before the cigar chooser was ever opened. The
 *  contract's `choices()` takes nothing yet: until it does, a scene that
 *  asks with nothing is dealt what the catalog holds. */
export type BrandChoicesAsk = Pick<CigarChooserAsk, 'journal'>

/** The catalog said it changed, or the moment is over: whichever is first. */
function heardOrOver(catalog: CatalogView, wait: number): Promise<void> {
  return new Promise(done => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const heard = (): void => {
      clearTimeout(timer)
      try { catalog.removeEventListener?.('change', heard) } catch { /* it went */ }
      done()
    }
    timer = setTimeout(heard, Math.max(0, wait))
    try { catalog.addEventListener?.('change', heard) } catch { heard() }
  })
}

/** The aspect, asking the hive's catalog (or the one handed in, for a
 *  spec), and the house's examples (or those handed in).
 *
 *  PRESSED, IT OPENS ITS DRAWER (MS2). Like the cigar chooser's drawer
 *  (journal/choices/cigar-chooser.ts), a press says a chooser is opening
 *  (`wantSharedCigars`), so the cigars others offered on the hosts the
 *  participant reads are gathered into the catalog, and the makers of every
 *  cigar the catalog holds are dealt: the participant's own and others'.
 *  Where it holds nothing yet, the band book waits a moment for what is
 *  gathered (`BRAND_SHARED_WAIT_MS`). Where the catalog holds nothing but
 *  the house's examples, their maker is dealt as the house's example, by
 *  the chooser's own rule (`houseBeside`): a band book pressed in a new
 *  hive opens a drawer to choose from, never a bare line. */
export function brandAspect(
  catalogOf: () => CatalogView | null = cigarCatalog,
  houseOf: () => Promise<readonly HouseCigar[]> = houseCigars,
  deps: BrandAspectDeps = {},
): BrandAspect {
  const dealt = async (catalog: CatalogView | null): Promise<BrandCard[]> => {
    const held = await catalogNow(catalog)
    let examples: readonly HouseCigar[] = []
    try { examples = catalog ? await houseOf() : [] } catch { examples = [] }
    const beside = houseBeside(held, examples, !!catalog)
    const house = beside.length
      ? { sigs: new Set(examples.map(one => one.sig)), note: cigarOfferWord(CIGAR_OFFER_KEYS.house) }
      : undefined
    return brandCards(brandsOf([...held, ...beside.map(houseOffered)]), brandWord, house)
  }
  /** The cigars the journal's entries name, handed the catalog as the
   *  participant's by the chooser's own reader (`journalCigars`), waited
   *  for the chooser's moment (`OWN_CIGARS_WAIT_MS`) and no longer. */
  const ownHeard = async (catalog: CatalogView, journal: readonly string[] | undefined): Promise<void> => {
    if (!journal || !catalog.hearEntries) return
    const hear = async (): Promise<void> => {
      const own = await (deps.own ?? journalCigars)(journal)
      if (own) await hearOwnCigars(catalog, own)
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const waited = new Promise<void>(done => { timer = setTimeout(done, deps.ownWait ?? OWN_CIGARS_WAIT_MS) })
    await Promise.race([hear().catch(() => undefined), waited])
    clearTimeout(timer)
  }
  return Object.freeze({
    part: brandEnglish(BRAND_KEYS.part),
    partKey: BRAND_KEYS.part,
    wears: JOURNAL_BAND_WORD,
    async choices(ask: BrandChoicesAsk = {}): Promise<BrandCard[]> {
      let catalog: CatalogView | null = null
      try { catalog = catalogOf() } catch { catalog = null }
      if (!catalog) return []
      // A chooser is opening: what others offered is gathered into the catalog.
      try { (deps.wanted ?? wantSharedCigars)() } catch { /* nobody gathers */ }
      await ownHeard(catalog, ask.journal)
      const now = await dealt(catalog)
      if (now.length || typeof catalog.addEventListener !== 'function') return now
      await heardOrOver(catalog, deps.wait ?? BRAND_SHARED_WAIT_MS)
      return dealt(catalog)
    },
    async suggestions(ask: BrandSuggestionsAsk): Promise<BrandCard[]> {
      const brands = brandsOf(await catalogNow(catalogOf()))
      const read = ask.read ?? ((): readonly DecorValue[] => [])
      let held: readonly DecorValue[] = []
      try { held = read(BRAND_CIGAR_WORD) } catch { held = [] }
      const cigar = held.filter((value): value is string => typeof value === 'string').at(-1) ?? null
      const near = brandNearest({
        brands,
        entries: ask.entries,
        query: brandQuery(read),
        cigar,
        ...(ask.lists ? { lists: ask.lists } : {}),
        ...(ask.limit !== undefined ? { limit: ask.limit } : {}),
      }, brandWord)
      const keys = Object.freeze(near.map(one => one.brand.key))
      nearestLast = keys
      for (const hear of [...nearestHeard]) { try { hear(keys) } catch { /* that band book is going */ } }
      return near.map(one => one.card)
    },
    chose(choice: Pick<DecorChoice, 'label'>, draft?: Pick<DecorDraft, 'set'> | null): string | null {
      const words = typeof choice?.label === 'string' ? choice.label.trim().replace(/\s+/g, ' ') : ''
      if (!words) return null
      try { draft?.set(BRAND_WORD, [words]) } catch { /* the scene went */ }
      return words
    },
    unchose(choice: Pick<DecorChoice, 'label'>, draft?: Pick<DecorDraft, 'read' | 'set'> | null): void {
      const fold = foldValue(typeof choice?.label === 'string' ? choice.label : '')
      if (!fold || !draft) return
      try {
        const held = draft.read(BRAND_WORD)
        const left = held.filter(value => typeof value !== 'string' || foldValue(value) !== fold)
        if (left.length !== held.length) draft.set(BRAND_WORD, left)
      } catch { /* the scene went */ }
    },
  })
}

// ── the instance ──────────────────────────────────────────────────────

/** One band book, made: a decoration, and what a frame or a harness reads. */
export interface BrandInstance extends DecorInstance<BrandProps> {
  /** Whether its bands lie open (or are opening). */
  readonly isOpen: boolean
  /** How far its bands are spread now, 0 (shut together) to 1 (open). */
  readonly fan: number
  /** The bands that lie on its pad now, front first. */
  readonly bands: readonly BandShown[]
  /** The band the keys have stepped to, by its place on the pad; null for none. */
  readonly stepped: number | null
  /** Its pictures' memory (its leather and brass, its bands, its shadows), for a bench. */
  readonly textureBytes: number
  hovered(on: boolean): void
  carried(on: boolean): void
  /** A press: shut, it opens; open, a band is chosen, the pad brings the
   *  drawer back, the gilt edge closes it. */
  tap(part?: P.Container3D): DecorAsk | void
  set(props: Partial<BrandProps>): void
  /** The node a band is drawn on, by its place on the pad: what a press on
   *  that band lands on. Null past the last. */
  partOf(index: number): P.Container3D | null
  /** A node of its gilt edge: what a press that closes it lands on. */
  readonly edge: P.Container3D | null
}

/** A tint that changes nothing: what a textured material is tinted with. */
const NEUTRAL = (): number => toNumber(MAP_DATA.full)

/** The tier one step down: what is small on it. */
const lower = (tier: Tier): Tier => (tier === 'high' ? 'mid' : 'low')

/** A move of one number toward another over a span of scene time. */
interface Move { readonly from: number; readonly to: number; readonly start: number; readonly span: number }
const at = (move: Move, time: number): number => {
  if (move.span <= 0) return move.to
  const t = Math.min(1, Math.max(0, (time - move.start) / move.span))
  return move.from + (move.to - move.from) * easeAt(EASE.arrive, t)
}

/** Whether the face a band's name is set in has arrived: part of what its
 *  picture is kept by, so a picture painted before is not kept as the one. */
const faceReady = (): boolean => {
  try {
    const fonts = (globalThis as { document?: { fonts?: { check?: (font: string) => boolean } } }).document?.fonts
    return fonts?.check ? fonts.check(`600 24px ${TYPE_FAMILY.serif}`) : true
  } catch { return true }
}

/** One band on the pad, made: where it is held, its shadow, the band itself. */
interface BandMade {
  readonly holder: P.Container3D
  readonly leaf: P.Container3D
  readonly shadow: P.Container3D
}

/** A shadow made once and drawn under many bands: its nodes' shapes and
 *  materials are shared by every copy. */
interface SharedShadow {
  readonly made: ContactShadow
  /** How far it reaches from the band's middle each way, in inches. */
  readonly reach: { readonly x: number; readonly y: number }
}

/** Make one band book. Exported for the harnesses that ask more of it. */
export function makeBrand(context: DecorContext, given?: Partial<BrandProps>, catalogOf: () => CatalogView | null = cigarCatalog): BrandInstance {
  const { pixi, p3d, scene } = context
  const look: Look = scene?.look ?? LOOK
  const tier: Tier = scene?.tier ?? 'high'
  const calm = (): boolean => !!scene?.calm
  const support: MaterialSupport = materialSupport(context)
  const owned = new Owned()
  const made: MadeMaterial[] = []
  const unhooks: (() => void)[] = []
  const shadows: ContactShadow[] = []
  let props: BrandProps = { ...readProps(given) }
  let gone = false

  const node = new p3d.Container3D()
  node.label = 'journal:brand'
  const body = new p3d.Container3D({ parent: node })
  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D, parent: P.Container3D): P.Mesh3D =>
    new p3d.Mesh3D({ geometry: owned.thing(geometry), material, parent, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
  const cube = (long: number, tall: number, thick: number): P.Geometry3D => new p3d.CubeGeometry({ width: long, height: tall, depth: thick })
  const leatherOf = (tint: BrandLeather): MadeMaterial => {
    // One step down: the bands cover most of it, and its grain is small (CT10).
    const one = makeMaterial(context, 'leather', { support, tint, tier: lower(tier), seed: 17, repeat: [4, 3] })
    // The light's fall across the face is in the pad's vertex colours.
    try { (one.material as { vertexColors?: boolean }).vertexColors = true } catch { /* drawn evenly lit */ }
    made.push(one)
    return one
  }
  const sharedShadow = (width: number, depth: number, round: boolean): SharedShadow => {
    const one = makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, {
      width, depth, lift: 0.04, level: 'rest', round, tier: lower(tier),
    })
    shadows.push(one)
    let x = 0, y = 0
    for (const layer of one.layers) {
      x = Math.max(x, Math.abs(layer.x) + layer.width / 2)
      y = Math.max(y, Math.abs(layer.y) + layer.depth / 2)
    }
    return { made: one, reach: { x, y } }
  }

  let leather: MadeMaterial | undefined
  let padMesh: P.Mesh3D | undefined
  let brass: MadeMaterial | undefined
  const edges = new Set<P.Container3D>()
  let stripShadow: SharedShadow | undefined
  let crestShadow: SharedShadow | undefined
  try {
    // The pad's shadow first, so it is drawn behind everything.
    const padShadow = makeContactShadow(context, { look, fall: height => shadowFall(KEY_FROM, height) }, {
      width: PAD.long, depth: PAD.tall, lift: PAD.thick, level: 'contact', round: false, tier,
    })
    shadows.push(padShadow)
    padShadow.node.position.z = -PAD.thick - 0.02
    node.addChildAt(padShadow.node, 0)
    // The pad: its face is the node's middle, its corners round, its edge
    // turned down in a roll.
    leather = leatherOf(props.leather)
    padMesh = mesh(new p3d.Geometry3D(padArrays()), leather.material, body)
    // The gilt rule pressed round its face.
    brass = makeMaterial(context, 'brass', { support, tier: lower(tier), seed: 5 })
    made.push(brass)
    const inX = PAD.long / 2 - TOOLING.inset, inY = PAD.tall / 2 - TOOLING.inset
    for (const [long, tall, x, y] of [
      [2 * inX + TOOLING.wide, TOOLING.wide, 0, inY], [2 * inX + TOOLING.wide, TOOLING.wide, 0, -inY],
      [TOOLING.wide, 2 * inY, -inX, 0], [TOOLING.wide, 2 * inY, inX, 0],
    ] as const) {
      const strip = mesh(cube(long, tall, TOOLING.proud), brass.material, body)
      strip.position.set(x, y, TOOLING.proud / 2)
      edges.add(strip)
    }
    // One shadow for every band's strip and one for its crest, made once.
    stripShadow = sharedShadow(MAKER_BAND_SHAPE.stripLong * 2 * 0.94, MAKER_BAND_SHAPE.stripTall * 2, false)
    crestShadow = sharedShadow(MAKER_BAND_SHAPE.crestX * 2 * 0.9, MAKER_BAND_SHAPE.crestY * 2 * 0.9, true)
  } catch (error) {
    for (const one of shadows.splice(0)) one.destroy()
    for (const one of made.splice(0)) one.destroy()
    owned.release(node)
    throw error
  }

  // ── the bands ──
  const bandsNode = new p3d.Container3D({ parent: body })
  bandsNode.position.z = TOOLING.proud + 0.004
  const longSide = MAKER_BAND_PAINT[tier]
  const tallSide = Math.round(longSide * (MAKER_BAND.tall / MAKER_BAND.long))
  const anisotropy = Math.min(8, support.anisotropy)
  // The flat piece every band is painted on, and the gilt's mask, shared.
  const quad = owned.thing(new p3d.Geometry3D(makerBandArrays()))
  const giltMask = owned.texture(cachedTexture(context, { painter: 'journal:brand:gilt', version: 1 }, longSide, tallSide, paintMakerBandGilt, { repeat: false, anisotropy }))
  // The clip on a chosen band, shared.
  const clipShape = owned.thing(cube(CLIP.wide, MAKER_BAND_SHAPE.stripTall * 2 + CLIP.over * 2, CLIP.thick))
  let laidOwned = new Owned()
  let laidMade: BandMade[] = []
  let shown: BandShown[] = []
  let leased = 0
  const bandOf = new Map<P.Container3D, number>()

  const draft = scene?.draft
  /** The maker chosen on a band book that is lent no draft. */
  let saidHere: string | null = null
  const read = (word: string): readonly DecorValue[] => {
    if (!draft) return word === BRAND_WORD && saidHere ? [saidHere] : []
    try { return draft.read(word) ?? [] } catch { return [] }
  }
  let nearest: readonly string[] = nearestLast

  /** A copy of a shared shadow, under a band. */
  const shadowCopy = (parent: P.Container3D): P.Container3D => {
    const holder = new p3d.Container3D({ parent })
    for (const shared of [stripShadow, crestShadow]) {
      for (const child of shared?.made.node.children ?? []) {
        const one = child as P.Mesh3D
        const copy = new p3d.Mesh3D({ geometry: one.geometry, material: one.material, parent: holder, castShadow: false, receiveShadow: false })
        copy.eventMode = 'none'
        copy.position.set(one.position.x, one.position.y, one.position.z)
      }
    }
    return holder
  }

  const paintOf = (band: BandShown) => (ctx: CanvasRenderingContext2D, W: number, H: number): void => { paintMakerBand(ctx, W, H, band.label, band.print) }
  const sourceOf = (band: BandShown) => ({
    painter: 'journal:brand:band', version: 2, name: band.label, print: band.print, face: faceReady(),
    paper: [MATERIAL_TINT.paper.sheet, MATERIAL_TINT.paper.fibre, MATERIAL_TINT.ink.sepia, MATERIAL_TINT.brass.bright, MATERIAL_TINT.brass.base, MATERIAL_TINT.brass.shade],
  })

  const lay = (): boolean => {
    if (gone) return false
    const brands = brandsOf(catalogHeld(catalogOf()))
    const next = bandsShown(brands, brandSaid(read, brands), props.bands, nearest)
    if (sameBands(next, shown)) return false
    for (const child of [...bandsNode.children]) { try { child.destroy({ children: true }) } catch { /* already gone */ } }
    bandOf.clear()
    laidOwned.release()
    laidOwned = new Owned()
    laidMade = []
    leased = 0
    shown = next
    if (stepped !== null && stepped >= shown.length) stepped = null
    shown.forEach((band, k) => {
      const holder = new p3d.Container3D({ parent: bandsNode })
      holder.position.z = (shown.length - 1 - k) * LAYER
      const shadow = shadowCopy(holder)
      shadow.position.z = -LAYER * 0.4
      const leaf = new p3d.Container3D({ parent: holder })
      const picture = laidOwned.texture(cachedTexture(context, sourceOf(band), longSide, tallSide, paintOf(band), { repeat: false, anisotropy }))
      leased++
      const paper = laidOwned.thing(new p3d.PhongMaterial({
        label: 'journal:brand:band', baseColor: NEUTRAL(), baseColorTexture: picture.texture, alphaMode: 'mask', alphaCutoff: 0.5,
        // The gilt is foil: its highlight is the brass's, strong where the
        // mask says gilt and faint on the paper.
        specularColor: toNumber(MATERIAL_TINT.brass.bright), shininess: 36, specularStrength: 0.9, specularTexture: giltMask.texture,
      }))
      const face = new p3d.Mesh3D({ geometry: quad, material: paper, parent: leaf, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
      bandOf.set(face, k)
      if (band.chosen && brass) {
        // The chosen band wears a brass clip over its strip's end.
        const clip = new p3d.Mesh3D({ geometry: clipShape, material: brass.material, parent: leaf, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })
        clip.position.set(-MAKER_BAND_SHAPE.stripLong + CLIP.inset, 0, CLIP.thick / 2 + 0.002)
        bandOf.set(clip, k)
      }
      laidMade.push({ holder, leaf, shadow })
    })
    place()
    return true
  }

  // ── how far the bands are spread, and which one is lifted ──
  const atDepth = (scene?.level ?? 0) > 0
  let open = props.spread || atDepth
  let hover = false
  let held = false
  let now = 0
  let stepped: number | null = null
  const fanTarget = (): number => (held ? FAN.shut : open ? FAN.open : hover ? FAN.hover : FAN.rest)
  const liftTarget = (): number => (held ? 0 : open || hover ? 1 : 0)
  let fanMove: Move = { from: fanTarget(), to: fanTarget(), start: 0, span: 0 }
  let liftMove: Move = { from: liftTarget(), to: liftTarget(), start: 0, span: 0 }
  const place = (): void => {
    const places = bandPlaces(laidMade.length, at(fanMove, now), at(liftMove, now), !!shown[0]?.chosen, stepped ?? 0)
    const limitX = PAD.long / 2 - PAD.roll - SHADOW_KEEP, limitY = PAD.tall / 2 - PAD.roll - SHADOW_KEEP
    laidMade.forEach((band, k) => {
      const spot = places[k]!
      band.holder.position.set(spot.x, spot.y, band.holder.position.z)
      band.holder.rotation.z = spot.turn
      band.leaf.position.z = spot.lift
      band.leaf.rotation.x = -spot.tip
      // Lifted, its shadow falls further from it, away from the key; never
      // past the pad's face. Worked out on the pad, then turned with the band.
      const fall = shadowFall(KEY_FROM, spot.lift)
      const c = Math.abs(Math.cos(spot.turn)), s = Math.abs(Math.sin(spot.turn))
      const reach = {
        x: Math.max(stripShadow?.reach.x ?? 0, crestShadow?.reach.x ?? 0),
        y: Math.max(stripShadow?.reach.y ?? 0, crestShadow?.reach.y ?? 0),
      }
      const halfX = reach.x * c + reach.y * s, halfY = reach.x * s + reach.y * c
      const dx = fall.x + keepInside(spot.x + fall.x, halfX, limitX)
      const dy = fall.y + keepInside(spot.y + fall.y, halfY, limitY)
      const cos = Math.cos(-spot.turn), sin = Math.sin(-spot.turn)
      band.shadow.position.set(dx * cos - dy * sin, dx * sin + dy * cos, -LAYER * 0.4)
    })
  }
  const towards = (ms: number): void => {
    if (gone) return
    const span = calm() ? 0 : ms / 1000
    const fan = fanTarget(), lift = liftTarget()
    if (Math.abs(fanMove.to - fan) > 1e-6) fanMove = { from: at(fanMove, now), to: fan, start: now, span }
    if (Math.abs(liftMove.to - lift) > 1e-6) liftMove = { from: at(liftMove, now), to: lift, start: now, span }
    place()
  }
  const openFan = (): void => { open = true; towards(MOTION.depth) }
  const closeFan = (): void => { open = false; stepped = null; towards(MOTION.depth) }

  lay()

  // ── choosing on the pad ──
  const aspect = brandAspect(catalogOf)
  const choose = (band: BandShown | undefined): void => {
    if (gone || !band?.key || band.chosen) return
    if (draft) { aspect.chose({ label: band.label }, draft); return }
    saidHere = band.label
    const before = shown[0]?.chosen ? shown[0].key : ''
    lay()
    if (shown[0]?.key !== before && open && !atDepth) closeFan()
  }

  // ── following the entry, the catalog, and the makers laid nearest ──
  if (draft) {
    try {
      unhooks.push(draft.watch(word => {
        if (gone || (word !== BRAND_WORD && word !== BRAND_CIGAR_WORD)) return
        const before = shown[0]?.chosen ? shown[0].key : ''
        lay()
        const after = shown[0]?.chosen ? shown[0].key : ''
        // A maker was said: the book closes on its band.
        if (after && after !== before && open && !atDepth) closeFan()
      }))
    } catch { /* a draft that cannot be watched is read once */ }
  }
  const catalog = catalogOf()
  if (catalog?.addEventListener) {
    const heard = (): void => { lay() }
    try {
      catalog.addEventListener('change', heard)
      unhooks.push(() => catalog.removeEventListener?.('change', heard))
    } catch { /* a catalog that cannot be listened to is read once */ }
    // What was kept before is read once; what it holds is laid when it has.
    void catalogNow(catalog).then(() => { lay() })
  }
  const hearNearest = (keys: readonly string[]): void => {
    if (gone) return
    if (keys.length === nearest.length && keys.every((key, i) => key === nearest[i])) return
    nearest = Object.freeze([...keys])
    lay()
  }
  nearestHeard.add(hearNearest)
  unhooks.push(() => nearestHeard.delete(hearNearest))

  const textureBytes = (): number =>
    made.reduce((sum, one) => sum + one.textureBytes, 0) + shadows.reduce((sum, one) => sum + one.textureBytes, 0)
    + (leased + 1) * bytesOf(longSide, tallSide)

  const steppable = (): boolean => open && shown.length > 1
  const acts: readonly DecorAct[] = Object.freeze([
    { key: BRAND_KEYS.open, label: brandEnglish(BRAND_KEYS.open), ready: () => !open, run: (): DecorAsk => { openFan(); return 'use' } },
    { key: BRAND_KEYS.choose, label: brandEnglish(BRAND_KEYS.choose), ready: () => open, run: (): DecorAsk => 'use' },
    {
      key: BRAND_KEYS.next, label: brandEnglish(BRAND_KEYS.next), ready: steppable,
      run: (): void => {
        if (!steppable()) return
        stepped = stepped === null ? (shown.length > 1 ? 1 : 0) : (stepped + 1) % shown.length
        place()
      },
    },
    {
      key: BRAND_KEYS.take, label: brandEnglish(BRAND_KEYS.take),
      ready: () => open && stepped !== null && !!shown[stepped]?.key && !shown[stepped]!.chosen,
      run: (): void => { if (open && stepped !== null) choose(shown[stepped]) },
    },
    { key: BRAND_KEYS.close, label: brandEnglish(BRAND_KEYS.close), ready: () => open, run: (): void => { closeFan() } },
  ])

  /** The band a part belongs to, by its place on the pad; else null. */
  const bandAt = (part: P.Container3D | null | undefined): number | null => {
    for (let one = part; one; one = one.parent as P.Container3D | null) {
      const k = bandOf.get(one)
      if (k !== undefined) return k
    }
    return null
  }
  const isEdge = (part: P.Container3D | null | undefined): boolean => {
    for (let one = part; one; one = one.parent as P.Container3D | null) if (edges.has(one)) return true
    return false
  }

  return {
    node,
    extent: EXTENT,
    rest: REST,
    portable: true,
    acts,
    get isOpen() { return open },
    get fan() { return at(fanMove, now) },
    get bands() { return shown },
    get stepped() { return stepped },
    get textureBytes() { return textureBytes() },
    get edge() { return edges.values().next().value ?? null },
    partOf(index: number): P.Container3D | null {
      for (const [part, k] of bandOf) if (k === index) return part
      return null
    },
    hovered(on: boolean): void {
      if (gone || hover === on) return
      hover = on
      towards(MOTION.state)
    },
    carried(on: boolean): void {
      if (gone || held === on) return
      held = on
      if (on) { open = false; hover = false; stepped = null }
      towards(MOTION.settle)
    },
    update(_seconds: number, time: number): void {
      if (gone) return
      now = time
      place()
    },
    tap: (part?: P.Container3D): DecorAsk | void => {
      if (gone) return
      // Shut, any press opens it and brings the drawer.
      if (!open) { openFan(); return 'use' }
      const k = bandAt(part)
      if (k !== null) {
        const band = shown[k]
        // The one the page already says, or a blank band: the drawer.
        if (!band?.key || band.chosen) return 'use'
        choose(band)
        return
      }
      if (isEdge(part)) { closeFan(); return }
      // The pad, open: the drawer again.
      return 'use'
    },
    set(next: Partial<BrandProps>): void {
      if (gone) return
      const asked = readProps({ ...props, ...next })
      if (asked.leather !== props.leather && leather && padMesh) {
        const fresh = leatherOf(asked.leather)
        padMesh.material = fresh.material
        made.splice(made.indexOf(leather), 1)
        leather.destroy()
        leather = fresh
      }
      const before = props
      props = asked
      if (asked.bands !== before.bands) lay()
      if (asked.spread !== before.spread) (asked.spread || atDepth ? openFan : closeFan)()
    },
    dispose(): void {
      if (gone) return
      gone = true
      for (const unhook of unhooks.splice(0)) { try { unhook() } catch { /* already gone */ } }
      try { owned.release(node) } finally {
        laidOwned.release()
        for (const one of shadows.splice(0)) one.destroy()
        for (const one of made.splice(0)) one.destroy()
      }
    },
  }
}

/** Props as given, every field present: a value its field takes, else the
 *  field's default. The number of bands is whole. */
function readProps(given?: Partial<BrandProps>): BrandProps {
  const leather = given?.leather !== undefined && (BRAND_LEATHERS as readonly string[]).includes(given.leather) ? given.leather : BRAND_SCHEMA.leather.default
  const asked = typeof given?.bands === 'number' && Number.isFinite(given.bands) ? given.bands : BRAND_SCHEMA.bands.default
  const bands = Math.max(BRAND_SCHEMA.bands.min, Math.min(BRAND_SCHEMA.bands.max, Math.round(asked)))
  const spread = typeof given?.spread === 'boolean' ? given.spread : BRAND_SCHEMA.spread.default
  return { leather, bands, spread } as BrandProps
}

/** Two layings, the same: the same bands, in the same order, the same one on top. */
function sameBands(a: readonly BandShown[], b: readonly BandShown[]): boolean {
  return a.length === b.length && a.every((one, i) => {
    const other = b[i]!
    return one.key === other.key && one.label === other.label && one.print === other.print && one.chosen === other.chosen
  })
}

// ── the artifact ──────────────────────────────────────────────────────

/** The band book, as an artifact: a prop under its own word, telling the
 *  page which maker this was, pictured as it rests. */
export const brandDecor: DecorArtifactV2<typeof BRAND_SCHEMA> & { readonly aspect: BrandAspect } = Object.freeze({
  name: BRAND_NAME,
  label: brandEnglish(BRAND_KEYS.label),
  labelKey: BRAND_KEYS.label,
  hint: brandEnglish(BRAND_KEYS.hint),
  hintKey: BRAND_KEYS.hint,
  // Its small picture, for an icon and the writing rail.
  glyph: [
    { path: 'M16 42 L34 42 C36 30 64 30 66 42 L84 42 L84 60 L66 60 C64 72 36 72 34 60 L16 60 Z M42 51 L50 60 L58 51 L50 42 Z' },
  ],
  aspect: brandAspect(),
  role: 'prop' as const,
  schema: BRAND_SCHEMA,
  // At rest, its bands lying as they lie: it does nothing until it is pressed.
  still: Object.freeze({ at: 0 }),
  make: (context: DecorContext, props?: BrandProps) => makeBrand(context, props),
})
