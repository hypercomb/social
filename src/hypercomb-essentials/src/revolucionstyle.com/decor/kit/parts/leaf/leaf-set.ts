// revolucionstyle.com/decor/kit/parts/leaf/leaf-set.ts
//
// THE LEAVES A WRAPPER MAY BE, AS A SET OF MAPS. Each wrapper answer, and
// each of its stops, has three pictures a roll wears: its colour, how its
// surface leans (the normal), and how it takes the light (green its
// roughness, blue its shine, red its shade). The set is DATA: one record
// (leaf-set.json) says, for every leaf, which shipped files they are
// (kit/shipped), how many millimetres they cover and how many texels they
// are. No code names a file, a size or a shade's colour, so better
// photographs replace the files and their rows and nothing else.
//
// LENGTHS ARE TRUE. `mm` is what the maps cover on the leaf itself, around
// the roll and along it from the head (the pictures' first row is the head),
// so a set of any size lies true to scale on a cigar of any length and ring
// (leaf-pictures.ts `leafLie`).
//
// A STOP THAT IS ITS ANSWER IN OTHER NUMBERS SHIPS NO PICTURE. Most stops of
// a wrapper differ from the plain answer by colour and roughness alone. Such
// a row names its answer's three pictures and says the numbers (`tint`,
// `rougher`), which the material applies (look/materials.ts
// `makeLeafMaterial`). Only a stop whose veins, tooth, folds or mottle are
// its own has pictures of its own, and only those that differ: a stop may
// take its colour and normal from its own files and its surface from its
// answer's.
//
// A LEAF THE SET DOES NOT HOLD is painted as before: whoever wears a leaf
// keeps its painter as the plain version, for a leaf with no row here, for a
// row whose pictures the package does not ship, and for a device that has
// none. A row is whole or absent: one that names a picture that is not
// shipped, or has no true size, holds nothing.
//
// NOTHING IS FETCHED HERE. The record rides with this module (some 11 KB);
// reading it asks the shipped table, which is in memory. A leaf's pictures
// are fetched when something wears it (leaf-pictures.ts), one leaf an entry.

import { shippedSignature } from '../../shipped/shipped.js'
import RECORD from './leaf-set.json' with { type: 'json' }

/** What a set says it is. */
export const LEAF_SET_KIND = 'leaf-set'

/** One leaf's maps, and the numbers it is worn with. */
export interface Leaf {
  /** Its colour: a shipped file's name (kit/shipped `shipped`). */
  readonly colour: string
  /** How its surface leans, as a normal map, green up the picture: a
   *  shipped file's name. */
  readonly normal: string
  /** How it takes the light: green roughness, blue shine (128 is plain), red
   *  shade. A shipped file's name. */
  readonly surface: string
  /** What the maps cover on the leaf, in millimetres: around the roll, and
   *  along it from the head. */
  readonly mm: readonly [around: number, long: number]
  /** The colour map's size in texels: across (around the roll), and down.
   *  Its file is wider by its `apron`. */
  readonly texels: readonly [width: number, height: number]
  /** How many columns at each side of the colour map's FILE repeat its
   *  other side, and are not the leaf (the other maps', in proportion).
   *  A lossy picture is smoothed between neighbours but not across its own
   *  edge, so a map that closes round the roll is shipped a little wider
   *  than it is and cut to size when it is decoded (leaf-pictures.ts): what
   *  is left joins as any two neighbours do. Left out, none. */
  readonly apron?: number
  /** Where it came from: grown by the drawing code, or a photograph. */
  readonly from: 'grown' | 'photograph'
  /** The terms it is used under: the photograph's licence, or the package's
   *  own for a leaf that was grown. */
  readonly licence: string
  /** What its colour map is multiplied by, red, green and blue in linear
   *  light: a stop that is its answer's pictures in another shade. Left out,
   *  the pictures are its own colour. */
  readonly tint?: readonly [number, number, number]
  /** How much rougher than its surface map says (less than nothing: oilier). */
  readonly rougher?: number
  /** How much more of the light it gives back than its maps say: 1 is plain. */
  readonly shine?: number
  /** The lap drawn in the maps: millimetres along the roll for one turn of
   *  it, and how far round (0 to 1) its edge is at the head. From the head
   *  it winds toward the pictures' left. */
  readonly lap?: readonly [mmATurn: number, atHead: number]
  /** How the grain finer than a texel lies on it (`LeafNear`): how fine (1:
   *  as photographed, more is finer), how strongly its brown is specked, how
   *  unevenly it shines. */
  readonly skin?: readonly [pore: number, grain: number, glint: number]
}

/** The grain finer than a texel, laid over a leaf seen from near. */
export interface LeafNear {
  /** The tile of grain: a shipped file's name; '' where the set has none.
   *  One grey picture twice as tall as wide: how much brown each point has
   *  over how it gives the light back, each about a middle of 128, and only
   *  what is finer than four of its own pixels (leaf-pictures.ts `leafSkin`). */
  readonly tile: string
  /** How many of the tile's pixels cover one millimetre of leaf. */
  readonly pxPerMm: number
}

/** Every leaf by the id of its answer or stop (`maduro`, `maduro-oily`).
 *  Ask it with `leafOf`: an id is any word someone typed. */
export interface LeafSet {
  readonly kind: typeof LEAF_SET_KIND
  readonly leaves: Readonly<Record<string, Leaf>>
  readonly near: LeafNear
}

/** The set with no leaf in it: every wrapper is painted as before. */
export const EMPTY_LEAF_SET: LeafSet = Object.freeze({
  kind: LEAF_SET_KIND,
  leaves: Object.freeze({}),
  near: Object.freeze({ tile: '', pxPerMm: 0 }),
})

const NO_NEAR: LeafNear = EMPTY_LEAF_SET.near

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const amount = (value: unknown, least: number, most: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most ? value : null
const amounts = <N extends number>(value: unknown, count: N, least: number, most: number): number[] | null =>
  Array.isArray(value) && value.length === count && value.every(one => amount(one, least, most) !== null) ? [...value] as number[] : null

/** One row as a leaf, or null where it is not whole. */
function readLeaf(row: unknown, folder: string, shippedAs: (name: string) => string | null): Leaf | null {
  if (typeof row !== 'object' || row === null) return null
  const told = row as Record<string, unknown>
  const names = (['colour', 'normal', 'surface'] as const).map(map => (text(told[map]) ? folder + text(told[map]) : ''))
  if (names.some(name => !name || shippedAs(name) === null)) return null
  const mm = amounts(told['mm'], 2, 1e-6, 1e6), texels = amounts(told['texels'], 2, 1, 1 << 16)
  if (!mm || !texels || !texels.every(Number.isInteger)) return null
  const from = told['from'], licence = text(told['licence']).trim()
  if ((from !== 'grown' && from !== 'photograph') || !licence) return null
  const tint = amounts(told['tint'], 3, 0, 8), rougher = amount(told['rougher'], -1, 1), shine = amount(told['shine'], 0, 8)
  const lap = amounts(told['lap'], 2, 0, 1e6), skin = amounts(told['skin'], 3, 0, 64)
  const apron = amount(told['apron'], 1, texels[0]!)
  return Object.freeze({
    colour: names[0]!, normal: names[1]!, surface: names[2]!,
    mm: Object.freeze([mm[0]!, mm[1]!] as const),
    texels: Object.freeze([texels[0]!, texels[1]!] as const),
    from, licence,
    ...(apron !== null && Number.isInteger(apron) ? { apron } : {}),
    ...(tint ? { tint: Object.freeze([tint[0]!, tint[1]!, tint[2]!] as const) } : {}),
    ...(rougher !== null && rougher !== 0 ? { rougher } : {}),
    ...(shine !== null && shine !== 1 ? { shine } : {}),
    ...(lap && lap[0]! > 0 && lap[1]! <= 1 ? { lap: Object.freeze([lap[0]!, lap[1]!] as const) } : {}),
    ...(skin && skin[0]! > 0 ? { skin: Object.freeze([skin[0]!, skin[1]!, skin[2]!] as const) } : {}),
  })
}

/**
 * A record as a set: every row that is whole and whose three pictures the
 * package ships (`shippedAs` answers a name's signature, or null). Anything
 * that is not a set is the empty one. A row's names are under the record's
 * `folder`.
 */
export function readLeafSet(record: unknown, shippedAs: (name: string) => string | null = shippedSignature): LeafSet {
  if (typeof record !== 'object' || record === null) return EMPTY_LEAF_SET
  const told = record as Record<string, unknown>
  if (told['kind'] !== LEAF_SET_KIND || typeof told['leaves'] !== 'object' || told['leaves'] === null) return EMPTY_LEAF_SET
  const folder = text(told['folder'])
  // No leaf is called by a word every object has: an id is whatever was typed.
  const leaves: Record<string, Leaf> = Object.create(null) as Record<string, Leaf>
  for (const [id, row] of Object.entries(told['leaves'])) {
    const leaf = readLeaf(row, folder, shippedAs)
    if (leaf) leaves[id] = leaf
  }
  const near = told['near'] as { tile?: unknown; pxPerMm?: unknown } | null | undefined
  const tile = text(near?.tile) ? folder + text(near?.tile) : '', pxPerMm = amount(near?.pxPerMm, 1e-6, 1e6)
  return Object.freeze({
    kind: LEAF_SET_KIND,
    leaves: Object.freeze(leaves),
    near: tile && pxPerMm !== null && shippedAs(tile) !== null ? Object.freeze({ tile, pxPerMm }) : NO_NEAR,
  })
}

/** The leaf an answer or a stop is in a set; null where the set holds none,
 *  and the wearer paints it. */
export function leafOf(set: LeafSet, id: string): Leaf | null {
  return typeof id === 'string' && Object.hasOwn(set.leaves, id) ? set.leaves[id]! : null
}

/**
 * Everything a leaf's look depends on, as one text: its three pictures by
 * what they are (their signatures), and its numbers. What a wearer keeps a
 * painted picture under, with its own seed and size: the same text is the
 * same leaf, and swapping a file is another.
 */
export function leafKey(leaf: Leaf, shippedAs: (name: string) => string | null = shippedSignature): string {
  return JSON.stringify([
    [leaf.colour, leaf.normal, leaf.surface].map(name => shippedAs(name) ?? name),
    leaf.mm, leaf.tint ?? 1, leaf.rougher ?? 0, leaf.shine ?? 1, leaf.skin ?? 0,
  ])
}

let read: LeafSet | null = null

/** The set the package ships. Never rejects: where it cannot be had, the
 *  empty set. */
export function leafSet(): Promise<LeafSet> {
  try { read ??= readLeafSet(RECORD) } catch { read = EMPTY_LEAF_SET }
  return Promise.resolve(read)
}
