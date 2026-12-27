// revolucionstyle.com/decor/kit/parts/leaf/leaf-pictures.ts
//
// A LEAF'S PICTURES, FETCHED WHEN IT IS WORN, AND HOW IT LIES ON A ROLL.
//
//   leafPictures(leaf, ask)
//                        its three maps, decoded: colour, normal, surface.
//                        All three or null. Read through the delivery
//                        (kit/shipped): the device, or the page's own feed,
//                        and no other host. The asker's until it says
//                        `release()`.
//   leafSkin(near)       the grain finer than a texel, as the bytes of a
//                        tile: red how much brown, green how it shines.
//   leafPicturesHeld()   how many bytes of decoded pictures are held now.
//   leafLie(leaf, roll, seed)
//                        where the leaf lies on a roll of this size, as
//                        numbers: how many times round, how far turned,
//                        which way wound, how much of its length. Pure.
//   layLeaf(ctx, …)      one map drawn as it lies, onto a canvas that covers
//                        the roll: for a wearer that paints over the leaf.
//   leafTexture(lent, picture)
//                        a map as a texture a material wears, as it came.
//   leafNearLie(leaf, skin, roll, lie, seed)
//                        how the grain finer than a texel lies over the
//                        pictures a roll wears: whole round the roll.
//
// TWO WAYS TO WEAR A LEAF, and both are to scale. As it came: the three maps
// are the textures, and `leafLie(…).uv` says where they lie on the roll
// (look/materials.ts `LeafWorn.uv`). Or laid: each map is drawn with
// `layLeaf` onto the wearer's own canvas over the whole roll, which the
// wearer may then paint on (soot, a toasted ring) and wears with no `uv`.
//
// NULL IS AN ANSWER, as it is for a shipped file: the wearer keeps its
// painter while the pictures are on their way and where there are none.
//
// CUT TO SIZE. A map's file is a little wider than the map: its `apron`
// (leaf-set.ts) is cut off as it is decoded (`cutOf`), so the picture
// answered is the leaf alone and closes round the roll without a join.
//
// NO LARGER THAN IT IS WANTED. A decoded picture is four bytes a texel: a
// colour map 1024 by 3188 is 13 MB, on a cigar that lays it 512 round. The
// asker says how wide it lays each (`LeafPicturesAsk`), and a wider file is
// brought down to that as it is decoded.
//
// HELD WHILE SOMEBODY HOLDS THEM, AND THEN CLOSED. A decoded picture is
// shared by what it is (its file's signature, its cut, its size), so a stop
// that is its answer in other numbers decodes nothing, and two askers share
// one decode. Each asker holds what it was answered until it says
// `release()`; a picture nobody holds any more is CLOSED at once and
// forgotten (`LeafReads.close`). Nothing decoded outlives its askers: the
// bytes of the file stay with the delivery, and decoding them again is
// cheap. `LeafMaps.bytes` is what is held now.
//
// ONE ENTRY, ONE LEAF. Nothing here asks for a leaf nobody wears.

import { mapData } from '../../../look/journal-look.js'
import type { Texture } from 'pixi.js'
import { blankCanvas, canvasTexture, type Ctx2D, type LentPixi } from '../../canvas-texture.js'
import { shipped, shippedSignature } from '../../shipped/shipped.js'
import type { Leaf, LeafNear } from './leaf-set.js'

/** A decoded picture: something a canvas draws, with its size. */
export type LeafPicture = CanvasImageSource & { readonly width: number; readonly height: number }

/** A leaf's three maps, decoded, and the asker's until it lets them go. */
export interface LeafPictures {
  readonly colour: LeafPicture
  readonly normal: LeafPicture
  readonly surface: LeafPicture
  /** The asker is done with them: a picture nobody else holds is closed,
   *  and must not be drawn again. A second call does nothing. Left out by a
   *  stand-in that holds nothing. */
  readonly release?: () => void
}

/** How wide the asker lays a leaf's maps: a wider file is decoded no wider. */
export interface LeafPicturesAsk {
  /** The widest its colour is laid, in texels. Left out, as its file is. */
  readonly colour?: number
  /** The widest its normal and its surface are laid. Left out, as their files are. */
  readonly maps?: number
}

/** The grain's tile as bytes, four to a texel: red how much brown each point
 *  has, green how it gives the light back, each about a middle of 128. */
export interface LeafSkin {
  readonly side: number
  readonly bytes: Uint8Array
  /** How many of its texels cover one millimetre of leaf. */
  readonly pxPerMm: number
}

/** How pictures are had. */
export interface LeafReads {
  /** A shipped file's signature by its name, or null. */
  signature(name: string): string | null
  /** A shipped file's bytes by its name, or null. */
  bytes(name: string): Promise<Blob | null>
  /** The bytes as a picture, or null. `apron` is the share of its width, at
   *  each side, that repeats its other side (leaf-set.ts `Leaf.apron`): the
   *  picture answered is without it. `most` is the widest it is wanted (0:
   *  as it is): a wider one is brought down to it, as tall in proportion. */
  decode(blob: Blob, apron: number, most: number): Promise<LeafPicture | null>
  /** A picture's texels, four bytes each, or null. */
  texels(picture: LeafPicture): Uint8ClampedArray | Uint8Array | null
  /** Nobody holds this picture any more: let its memory go. */
  close(picture: LeafPicture): void
}

/** The share of a leaf's files, at each side, that is apron: the same share
 *  of every map, since a half-size map has half the columns of it. 0 where
 *  its row says none. */
export function apronOf(leaf: Leaf): number {
  return leaf.apron ? leaf.apron / (leaf.texels[0] + 2 * leaf.apron) : 0
}

/** The columns cut from each side of a file `width` wide whose `apron` is
 *  this share of it; 0 where there is none, or nothing would be left. */
export function cutOf(width: number, apron: number): number {
  const cut = Math.round(width * apron)
  return cut > 0 && cut * 2 < width ? cut : 0
}

/** The size a picture `width` by `height` is decoded at where it is wanted
 *  no wider than `most` (0, or not narrower: as it is). */
export function fitOf(width: number, height: number, most: number): { readonly width: number; readonly height: number } {
  if (!(most > 0) || !(width > most)) return { width, height }
  const wide = Math.max(1, Math.round(most))
  return { width: wide, height: Math.max(1, Math.round(height * (wide / width))) }
}

/** The grain's tile out of its picture: the upper half is red, the lower
 *  green. Null for a picture that is not twice as tall as wide. */
export function skinTile(texels: Uint8ClampedArray | Uint8Array, width: number, height: number, pxPerMm: number): LeafSkin | null {
  if (!(width > 0) || height !== width * 2 || texels.length !== width * height * 4 || !(pxPerMm > 0)) return null
  const bytes = new Uint8Array(width * width * 4), half = width * width * 4
  for (let i = 0; i < width * width; i++) {
    const at = i * 4
    bytes[at] = texels[at]!
    bytes[at + 1] = texels[half + at]!
    bytes[at + 2] = 128
    bytes[at + 3] = 255
  }
  return { side: width, bytes, pxPerMm }
}

/** One decoded picture, shared by its askers. */
interface Held {
  readonly made: Promise<LeafPicture | null>
  /** How many askers hold it. */
  holders: number
  /** What it takes once it has come, in bytes. */
  bytes: number
}

/** The pictures of the leaves of one set of readers. */
export class LeafMaps {
  readonly #reads: LeafReads
  /** Decoded or being decoded, by what they are: only what somebody holds. */
  readonly #held = new Map<string, Held>()
  #skin: { readonly of: string; readonly made: Promise<LeafSkin | null> } | null = null

  constructor(reads: LeafReads) {
    this.#reads = reads
  }

  /** How many bytes of decoded pictures are held now, four to a texel. */
  get bytes(): number {
    let sum = 0
    for (const held of this.#held.values()) sum += held.bytes
    return sum
  }

  /** How many decoded pictures are held, or on their way to somebody. */
  get count(): number { return this.#held.size }

  /**
   * A leaf's three maps, no wider than they are asked for; null where any
   * of them is not to be had. Never rejects. They are the asker's until it
   * says `release()`: then a picture nobody else holds is closed.
   */
  async pictures(leaf: Leaf, ask: LeafPicturesAsk = {}): Promise<LeafPictures | null> {
    const apron = apronOf(leaf)
    const wanted = [[leaf.colour, ask.colour ?? 0], [leaf.normal, ask.maps ?? 0], [leaf.surface, ask.maps ?? 0]] as const
    // Held at once, before anything is awaited: an asker that lets go meanwhile closes nothing this one waits for.
    const keys = wanted.map(([name, most]) => this.#hold(name, apron, most))
    let gone = false
    const release = (): void => {
      if (gone) return
      gone = true
      for (const key of keys) if (key) this.#letGo(key)
    }
    const [colour, normal, surface] = await Promise.all(keys.map(key => (key ? this.#held.get(key)!.made : null)))
    if (colour && normal && surface) return { colour, normal, surface, release }
    release()
    return null
  }

  /** The grain's tile; null where the set has none or it is not to be had.
   *  Never rejects. Two askers at once share one read; the tile is the
   *  asker's to keep, and is not kept here. */
  skin(near: LeafNear): Promise<LeafSkin | null> {
    const of = near.tile ? this.#reads.signature(near.tile) : null
    if (!of) return Promise.resolve(null)
    if (this.#skin?.of === of) return this.#skin.made
    const made = this.#reads.bytes(near.tile)
      .then(blob => (blob ? this.#reads.decode(blob, 0, 0) : null))
      .then(picture => {
        const texels = picture ? this.#reads.texels(picture) : null
        const skin = picture && texels ? skinTile(texels, picture.width, picture.height, near.pxPerMm) : null
        // Its bytes are what is answered: the picture they were read off is done with.
        if (picture) this.#reads.close(picture)
        return skin
      })
      .catch(() => null)
      .then(skin => {
        if (this.#skin?.made === made) this.#skin = null
        return skin
      })
    this.#skin = { of, made }
    return made
  }

  /** Hold one file's picture, decoding it if nobody holds it yet. Its key,
   *  or null where the package ships no such file. */
  #hold(name: string, apron: number, most: number): string | null {
    const signature = this.#reads.signature(name)
    if (!signature) return null
    // A file is one picture however it is cut and sized; another way it is another.
    const key = `${signature}:${apron > 0 ? apron : 0}:${most > 0 ? Math.round(most) : 0}`
    const held = this.#held.get(key)
    if (held) {
      held.holders++
      return key
    }
    const one: Held = {
      holders: 1,
      bytes: 0,
      made: this.#reads.bytes(name)
        .then(blob => (blob ? this.#reads.decode(blob, apron, most) : null))
        .catch(() => null)
        .then(picture => {
          if (!picture) {
            // A picture that did not come is asked for again.
            if (this.#held.get(key) === one) this.#held.delete(key)
          } else if (this.#held.get(key) !== one) {
            // Let go by everyone while it was on its way: nobody's.
            this.#close(picture)
            return null
          } else one.bytes = picture.width * picture.height * 4
          return picture
        }),
    }
    this.#held.set(key, one)
    return key
  }

  /** One asker fewer holds a picture: the last one's leaving closes it. */
  #letGo(key: string): void {
    const held = this.#held.get(key)
    if (!held || --held.holders > 0) return
    this.#held.delete(key)
    void held.made.then(picture => { if (picture) this.#close(picture) })
  }

  #close(picture: LeafPicture): void {
    try { this.#reads.close(picture) } catch { /* gone already */ }
  }
}

/** How a map's file is decoded: as the file holds it. A map is numbers, and
 *  no screen's colours are its; converted, its roughness and its normals
 *  would be other numbers on a screen of another gamut. */
export const LEAF_AS_HELD: ImageBitmapOptions = Object.freeze({ colorSpaceConversion: 'none' } as const)

/** The readers of the page this module runs in. */
export const liveLeafReads: LeafReads = {
  signature: shippedSignature,
  bytes: shipped,
  decode: async (blob, apron, most) => {
    if (typeof createImageBitmap !== 'function') return null
    try {
      const whole = await createImageBitmap(blob, LEAF_AS_HELD)
      const cut = cutOf(whole.width, apron), wide = whole.width - cut * 2
      const fit = fitOf(wide, whole.height, most)
      if (!cut && fit.width === wide) return whole
      try {
        return await createImageBitmap(whole, cut, 0, wide, whole.height, {
          ...LEAF_AS_HELD,
          ...(fit.width === wide ? {} : { resizeWidth: fit.width, resizeHeight: fit.height, resizeQuality: 'high' as const }),
        })
      } finally { whole.close() }
    } catch { return null }
  },
  texels: picture => {
    try {
      const made = blankCanvas(picture.width, picture.height)
      made.ctx.drawImage(picture, 0, 0)
      return made.ctx.getImageData(0, 0, picture.width, picture.height).data
    } catch { return null }
  },
  close: picture => { (picture as Partial<ImageBitmap>).close?.() },
}

const LIVE = new LeafMaps(liveLeafReads)

/** A leaf's three maps, decoded no wider than asked; null where they are
 *  not to be had. Never rejects. The asker's until it says `release()`. */
export const leafPictures = (leaf: Leaf, ask?: LeafPicturesAsk): Promise<LeafPictures | null> => LIVE.pictures(leaf, ask)

/** How many bytes of decoded leaf pictures this page holds now. */
export const leafPicturesHeld = (): number => LIVE.bytes

/** The grain finer than a texel, as a tile's bytes; null where there is none. Never rejects. */
export const leafSkin = (near: LeafNear): Promise<LeafSkin | null> => LIVE.skin(near)

// ── how it lies ───────────────────────────────────────────────────────

/** The roll a leaf is laid on: how far round it is where it is widest, and
 *  how long the leaf on it is from the head, in millimetres. */
export interface LeafRoll {
  readonly around: number
  readonly long: number
}

/** How a leaf lies on a roll. `u` is round the roll and `v` along it from
 *  the head, each 0 to 1 over the roll; the maps' own are 0 to 1 over what
 *  they cover. */
export interface LeafLie {
  /** How many times the maps go round the roll: a whole number, so they
   *  close on themselves. One for every cigar there is and the set as baked. */
  readonly around: number
  /** How far round the roll the leaf is turned, 0 to 1. */
  readonly turn: number
  /** Wound the other way: the other half of a leaf. */
  readonly mirror: boolean
  /** How much of the maps' length the roll's length is: more than 1 where
   *  the roll is longer than the maps, which then repeat. */
  readonly long: number
  /** The maps' place for a place on the roll, as a matrix's six numbers
   *  (a, b, c, d, tx, ty): mapsU = a * u + tx, mapsV = d * v + ty. */
  readonly uv: readonly [a: number, b: number, c: number, d: number, tx: number, ty: number]
  /** Where the lap drawn in the maps lies on the roll: how far round (0 to
   *  1) its edge is at the head, and how many turns it makes for a
   *  millimetre toward the foot (less than nothing: toward lesser `u`). Null
   *  where the leaf's row does not say. */
  readonly lap: { readonly atHead: number; readonly turnsPerMm: number } | null
}

/** What may be asked of how a leaf lies. Left out, the seed says. */
export interface LeafLieAsk {
  readonly turn?: number
  readonly mirror?: boolean
}

const frac = (value: number): number => value - Math.floor(value)

/** A seed as two chances, 0 to 1: the same seed, the same two. */
function chances(seed: number): [number, number] {
  let a = (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return [next(), next()]
}

/**
 * How a leaf lies on a roll, to scale. Its length is true: a roll takes the
 * part of the maps from the head that is as long as it is. Round the roll
 * the maps go a whole number of times, the nearest to true, so they close.
 * The entry's seed turns the leaf round the roll and says which way it is
 * wound, so two entries of one wrapper are two leaves; the head stays at the
 * head, where the maps hold the cap's seams.
 */
export function leafLie(leaf: Leaf, roll: LeafRoll, seed: number, ask: LeafLieAsk = {}): LeafLie {
  const around = Math.max(1, Math.round((roll.around > 0 ? roll.around : leaf.mm[0]) / leaf.mm[0]))
  const [first, second] = chances(seed)
  const turn = frac(ask.turn ?? first), mirror = ask.mirror ?? second < 0.5
  const long = (roll.long > 0 ? roll.long : leaf.mm[1]) / leaf.mm[1]
  const a = mirror ? -around : around
  // Where the maps' own lap lands: mapsU = a * u + turn, so u = (mapsU - turn) / a.
  const lap = leaf.lap
    ? { atHead: frac((leaf.lap[1] - turn) / a), turnsPerMm: -1 / (leaf.lap[0] * a) }
    : null
  return { around, turn, mirror, long, uv: [a, 0, 0, long, turn, 0], lap }
}

/** Which of a leaf's maps is being laid: a normal map's red is turned when
 *  the leaf is wound the other way. */
export type LeafMapKind = 'colour' | 'normal' | 'surface'

/**
 * One map drawn as it lies (`leafLie`) over a canvas `width` by `height`
 * that covers the roll: its whole way round across, and from the head down
 * the length `lie` was asked for. For a wearer that paints over the leaf and
 * wears the canvas with a plain UV. The canvas's part is replaced.
 */
export function layLeaf(ctx: Ctx2D, picture: LeafPicture, lie: LeafLie, width: number, height: number, kind: LeafMapKind = 'colour'): void {
  const rows = Math.max(1, Math.min(picture.height, picture.height * lie.long))
  // A roll longer than the maps: they are drawn again below.
  const tall = lie.long > 1 ? height / lie.long : height
  const each = width / lie.around
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (lie.mirror) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  // mapsU = around * u' + turn (u' the mirrored u): the picture's left edge is at u' = -turn / around.
  const start = -frac(lie.turn) * each
  for (let y = 0; y < height - 0.5; y += tall) {
    for (let x = start; x < width - 0.5; x += each) ctx.drawImage(picture, 0, 0, picture.width, rows, x, y, each, tall)
  }
  ctx.restore()
  if (kind === 'normal' && lie.mirror) {
    // Wound the other way, what leaned left leans right: red is turned about its middle.
    ctx.save()
    ctx.globalCompositeOperation = 'difference'
    ctx.fillStyle = mapData(1, 0, 0)
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}

// ── worn ──────────────────────────────────────────────────────────────

/** What may be asked of a map's texture. */
export interface LeafTextureAsk {
  /** How sharp it stays seen edge on, 1 (not at all) to 16. Left out, 8. */
  readonly anisotropy?: number
  /** The longest side the device takes (look/materials.ts
   *  `MaterialSupport.maxTextureSize`). A longer map is made smaller to fit.
   *  Left out, 4096. */
  readonly most?: number
}

/**
 * One map as a texture a material wears (look/materials.ts
 * `makeLeafMaterial`): smoothed, repeating, with smaller copies. The
 * wearer's to release (`texture.destroy(true)`); the picture under it stays
 * the keeper's (`LeafMaps`), so two textures of one picture are two.
 */
export function leafTexture(lent: LentPixi, picture: LeafPicture, ask: LeafTextureAsk = {}): Texture {
  const most = Math.max(64, ask.most ?? 4096), longest = Math.max(picture.width, picture.height)
  if (longest > most || (typeof HTMLCanvasElement === 'function' && picture instanceof HTMLCanvasElement)) {
    let surface = picture as unknown as HTMLCanvasElement
    if (longest > most) {
      const fit = most / longest
      const made = blankCanvas(Math.max(1, Math.round(picture.width * fit)), Math.max(1, Math.round(picture.height * fit)))
      made.ctx.imageSmoothingQuality = 'high'
      made.ctx.drawImage(picture, 0, 0, made.canvas.width, made.canvas.height)
      surface = made.canvas
    }
    return canvasTexture(lent, surface, { repeat: true, anisotropy: ask.anisotropy })
  }
  return new lent.pixi.Texture({
    source: new lent.pixi.ImageSource({
      resource: picture as unknown as ImageBitmap,
      autoGenerateMipmaps: true,
      scaleMode: 'linear',
      mipmapFilter: 'linear',
      maxAnisotropy: ask.anisotropy ?? 8,
      addressMode: 'repeat',
    }),
  })
}

/** How the grain finer than a texel lies over the pictures a roll wears:
 *  the numbers of look/materials.ts `LeafWornNear`, less its tile. */
export interface LeafNearLie {
  readonly repeat: readonly [number, number]
  readonly shift: readonly [number, number]
  readonly grain: number
  readonly glint: number
}

/**
 * How the grain lies on a roll that wears `leaf`. The tile covers its true
 * size on the leaf (finer where the leaf's skin is finer), brought to the
 * nearest whole number of times round the roll so it closes, and starts
 * where the seed says. `lie` is how the leaf's own maps are worn
 * (`leafLie`); null where the wearer laid them on a canvas over the whole
 * roll (`layLeaf`). A leaf whose row says nothing of its skin has none: its
 * grain and glint are 0.
 */
export function leafNearLie(leaf: Leaf, skin: Pick<LeafSkin, 'side' | 'pxPerMm'>, roll: LeafRoll, lie: LeafLie | null, seed: number): LeafNearLie {
  const [pore, grain, glint] = leaf.skin ?? [1, 0, 0]
  const tile = skin.side / skin.pxPerMm / (pore > 0 ? pore : 1)
  const around = roll.around > 0 ? roll.around : leaf.mm[0], long = roll.long > 0 ? roll.long : leaf.mm[1]
  const times = Math.max(1, Math.round(around / tile))
  const [first, second] = chances((Number.isFinite(seed) ? Math.trunc(seed) : 0) ^ 0x5bd1e995)
  return {
    repeat: lie ? [times / lie.around, leaf.mm[1] / tile] : [times, long / tile],
    shift: [first, second],
    grain, glint,
  }
}
