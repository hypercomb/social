// revolucionstyle.com/decor/kit/parts/drawn/leaf-maps.ts
//
// A SHIPPED LEAF, OPENED TO NUMBERS. A roll is drawn from numbers
// (roll.ts); the leaves are shipped as pictures (parts/leaf/leaf-set.ts,
// through the delivery, kit/shipped). This is the step between: read a
// leaf's three pictures, bring them down to what a row needs, and open them.
//
// CUT TO THE LEAF. A shipped map is a little wider than the leaf: its apron
// repeats its other side so the codec closes round the roll (leaf-set.ts
// `apron`). It is cut off here as it is for the cigar (leaf-pictures.ts
// `cutOf`): left on, a roll wore the same strip of leaf twice, side by side
// at its seam, and every vein in it showed double there.
//
// SMALL ON PURPOSE. A row's roll is some hundred pixels across; a leaf is
// opened at a few hundred texels round it, never at the size it was shipped
// (that would be many megabytes of numbers for one row). The last few
// opened are kept; an older one is let go.
//
// The only part of `drawn/` that reads the delivery. Its hands can be
// given, so it is tested without a network or a decoder.

import { openLeaf, type OpenedLeaf } from './roll.js'
import { LEAF_AS_HELD, apronOf, cutOf } from '../leaf/leaf-pictures.js'
import { leafKey, leafOf, leafSet, type Leaf } from '../leaf/leaf-set.js'
import { shipped } from '../../shipped/shipped.js'

/** A decoded picture: RGBA bytes. */
export interface LeafTexels {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray | Uint8Array
}

/** The hands this needs. */
export interface LeafMapReads {
  /** A shipped file's bytes by its name; null when it cannot be had. */
  read(name: string): Promise<Blob | null>
  /** A picture's bytes as texels: without the `apron` share of its width at
   *  each side, and what is left exactly `width` wide (its height in
   *  keeping). Null when it cannot be decoded. */
  texels(bytes: Blob, width: number, apron: number): Promise<LeafTexels | null>
}

/** How many texels round the roll a row's leaf is opened at. */
export const ROW_LEAF_TEXELS = 256

/** How many opened leaves are kept. */
export const KEPT_LEAVES = 3

export const liveLeafMapReads: LeafMapReads = {
  read: shipped,
  async texels(bytes, width, apron) {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
    try {
      // As the file holds it: a map is numbers, here as on the cigar.
      const picture = await createImageBitmap(bytes, LEAF_AS_HELD)
      const cut = cutOf(picture.width, apron)
      const own = picture.width - cut * 2
      const wide = Math.max(1, Math.round(width))
      const high = Math.max(1, Math.round((picture.height * wide) / own))
      const canvas = document.createElement('canvas')
      canvas.width = wide
      canvas.height = high
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) { picture.close(); return null }
      ctx.drawImage(picture, cut, 0, own, picture.height, 0, 0, wide, high)
      picture.close()
      const read = ctx.getImageData(0, 0, wide, high)
      canvas.width = canvas.height = 0
      return read
    } catch {
      return null
    }
  },
}

/** Opens shipped leaves and keeps the last few. */
export class OpenedLeaves {
  readonly #reads: LeafMapReads
  readonly #kept = new Map<string, Promise<OpenedLeaf | null>>()

  constructor(reads: LeafMapReads = liveLeafMapReads) {
    this.#reads = reads
  }

  /** The leaf named `id` in the shipped set, opened; null when the set has
   *  no such leaf or its pictures cannot be had. Never rejects. */
  async byId(id: string, texels = ROW_LEAF_TEXELS): Promise<OpenedLeaf | null> {
    const leaf = leafOf(await leafSet(), id)
    return leaf ? this.open(leaf, texels) : null
  }

  /** One leaf of a set, opened. */
  open(leaf: Leaf, texels = ROW_LEAF_TEXELS): Promise<OpenedLeaf | null> {
    const key = `${texels}|${leafKey(leaf)}`
    const had = this.#kept.get(key)
    if (had) {
      // asked for again: the newest
      this.#kept.delete(key)
      this.#kept.set(key, had)
      return had
    }
    const opening = this.#open(leaf, texels).catch(() => null)
    this.#kept.set(key, opening)
    while (this.#kept.size > KEPT_LEAVES) {
      const oldest = this.#kept.keys().next().value
      if (oldest === undefined) break
      this.#kept.delete(oldest)
    }
    // a leaf that could not be opened is asked for afresh next time
    void opening.then(opened => { if (!opened && this.#kept.get(key) === opening) this.#kept.delete(key) })
    return opening
  }

  /** Let every opened leaf go. */
  clear(): void {
    this.#kept.clear()
  }

  async #open(leaf: Leaf, texels: number): Promise<OpenedLeaf | null> {
    // No wider than its colour was grown; its other two maps, shipped at
    // half that, are brought to the same width, so the three are one grid.
    const wide = Math.max(1, Math.min(Math.round(texels), leaf.texels[0]))
    const apron = apronOf(leaf)
    const maps = await Promise.all([leaf.colour, leaf.normal, leaf.surface].map(async name => {
      const bytes = await this.#reads.read(name)
      return bytes ? this.#reads.texels(bytes, wide, apron) : null
    }))
    const [colour, normal, surface] = maps
    if (!colour || !normal || !surface) return null
    if (normal.width !== colour.width || normal.height !== colour.height || surface.width !== colour.width || surface.height !== colour.height) return null
    return openLeaf({
      W: colour.width,
      H: colour.height,
      colour: colour.data,
      normal: normal.data,
      surface: surface.data,
      ring: (leaf.mm[0] * 64) / (Math.PI * 25.4),
      length: leaf.mm[1],
      tint: leaf.tint,
      rougher: leaf.rougher,
      shine: leaf.shine,
    })
  }
}
