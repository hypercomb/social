// revolucionstyle.com/decor/artifacts/cigar/cigar-leaf.ts
//
// THE LEAF THE CIGAR WEARS (jwize, 2026-12-24: "requires real world
// photo-perfect cigar wrapper or it just makes it feel generic"). A wrapper
// told is a leaf of the set (kit/parts/leaf): three maps a roll wears, its
// colour, how its surface leans and how it takes the light. This file is what
// the cigar adds to the set: which leaf it has, how that leaf lies on THIS
// entry's roll, how large it is laid, and the numbers it is worn with.
//
// UNTIL A LEAF HAS COME THE CIGAR IS PAINTED AS BEFORE. `CigarLeaves` asks for
// the wanted leaf's maps and says when they are had. While another leaf is on
// its way the last one had is still the one had: the cigar goes on wearing it
// (its numbers already moving to the new one's) and crosses when the new one
// comes. A leaf the set does not hold, or whose maps do not come, is none:
// the painter draws it.
//
// ITS DECODED MAPS ARE HELD ONLY WHILE THEY ARE LAID. A leaf's three maps
// decoded are megabytes the roll does not wear: it wears what was LAID from
// them (its own cards, on the GPU). So they are asked for no wider than the
// cards of this device (`LeafPicturesAsk`), let go once laid (`spare`: the
// leaf is still the one had, its `pictures` null), and asked for again when
// something is to be laid anew (`hold`). A leaf no longer had lets its own
// go at once. `bytes` is what is held of them now.
//
// HOW IT LIES IS THE ENTRY'S OWN (`cigarLeafLie`). The entry's seed turns the
// leaf round the roll and winds it one way or the other (the set's own
// `leafLie`), and moves it ALONG: the maps are longer than any cigar's unburnt
// leaf, so a roll takes a part of them, and which part is the seed's. The
// head keeps the maps' own first rows, where the cap's seams are drawn; the
// two parts meet under the main band (`splice`), where nothing of the leaf is
// seen. The same seed is the same leaf, on every opening and every device.
//
// ONLY THE LEAF NOT YET BURNT IS LAID (`layWorn`, `leafCard`): the card covers
// the roll from its head to where its leaf ends, to scale, and no more.
//
// THE LAP IS THE LEAF'S (`lapOf`). The maps draw the edge where one turn of
// leaf laps the last; the roll's own step winds along that same edge
// (cigar-shapes.ts `leafSurface`), so the two are one lap.
//
// Pure but for `CigarLeaves`, which asks the set's readers.

import type { Ctx2D } from '../../kit/canvas-texture.js'
import { leafLie, leafPictures, leafSkin, type LeafLie, type LeafMapKind, type LeafPicture, type LeafPictures, type LeafPicturesAsk, type LeafRoll, type LeafSkin } from '../../kit/parts/leaf/leaf-pictures.js'
import { leafOf, leafSet, type Leaf, type LeafNear, type LeafSet } from '../../kit/parts/leaf/leaf-set.js'
import { shippedSignature } from '../../kit/shipped/shipped.js'
import { mapData, type Tier } from '../../look/journal-look.js'
import type { PictureSize } from './cigar-pictures.js'
import type { LeafLap } from './cigar-shapes.js'
import type { CigarWrap } from './cigar-told.js'

// ── which leaf ────────────────────────────────────────────────────────

/** How the cigar has its leaves. One object, so a spec stands in for all of it. */
export interface CigarLeafReads {
  set(): Promise<LeafSet>
  /** A leaf's maps, no wider than asked; the asker's until it says `release()`. */
  pictures(leaf: Leaf, ask?: LeafPicturesAsk): Promise<LeafPictures | null>
  skin(near: LeafNear): Promise<LeafSkin | null>
  /** A shipped file's signature by its name, or null. */
  signature(name: string): string | null
}

/** The set's own readers (kit/parts/leaf, kit/shipped). */
export const CIGAR_LEAF_READS: CigarLeafReads = { set: leafSet, pictures: leafPictures, skin: leafSkin, signature: shippedSignature }

/** A leaf whose maps have come. */
export interface LeafHad {
  /** Its id in the set. */
  readonly id: string
  readonly leaf: Leaf
  /** Its maps decoded, while they are at hand; null once they were let go
   *  (`CigarLeaves.spare`), until they have been asked for again (`hold`). */
  readonly pictures: LeafPictures | null
  /** How wide its colour was asked for, in texels (0: as its file is): the
   *  maps at hand lay a card no wider than this. */
  readonly wide: number
  /** What its maps are, as one text: the same text is the same three
   *  pictures over the same leaf, whatever stop names them. */
  readonly maps: string
}

/** What a leaf's maps are: its three files by what they hold, and what they cover. */
export function leafMapsKey(leaf: Leaf, signature: (name: string) => string | null = shippedSignature): string {
  return JSON.stringify([[leaf.colour, leaf.normal, leaf.surface].map(name => signature(name) ?? name), leaf.mm, leaf.apron ?? 0])
}

/** How wide an ask's colour is: 0 where it says nothing (as the file is). */
const wideOf = (ask: LeafPicturesAsk): number => (ask.colour !== undefined && ask.colour > 0 ? ask.colour : 0)

/** What one decoded picture takes, in bytes: four to a texel. */
const decodedBytes = (picture: LeafPicture | undefined): number => (picture ? picture.width * picture.height * 4 : 0)

/** The leaves one cigar asks for, one at a time. */
export class CigarLeaves {
  readonly #reads: CigarLeafReads
  readonly #changed: () => void
  readonly #ask: () => LeafPicturesAsk
  #set: LeafSet | null = null
  #want = ''
  #had: LeafHad | null = null
  /** The leaf whose maps are being asked for again, by its id. */
  #holding = ''
  /** The leaf being asked for the first time, by its id. */
  #fetching = ''
  #skin: LeafSkin | null = null
  #skinAsked = false
  #gone = false
  /** What each row's maps are, worked out once. */
  readonly #keys = new WeakMap<Leaf, string>()

  /** `changed` is told whenever what is had, or known of the set, is
   *  another. `ask` is how wide this cigar lays a leaf's maps now, asked
   *  whenever maps are: they are decoded no wider. */
  constructor(changed: () => void = () => {}, reads: CigarLeafReads = CIGAR_LEAF_READS, ask: () => LeafPicturesAsk = () => ({})) {
    this.#reads = reads
    this.#changed = changed
    this.#ask = ask
  }

  /** The leaf wanted from now on, by its id in the set; '' for none. The
   *  newest asked for wins. None wanted, none is had at once. */
  want(id: string): void {
    if (this.#gone || id === this.#want) return
    this.#want = id
    if (!id) {
      this.#fetching = ''
      if (this.#had) { this.#have(null); this.#changed() }
      return
    }
    if (this.#had?.id === id) { this.#fetching = ''; return }
    void this.#fetch(id)
  }

  /** The id wanted now. */
  get wanted(): string { return this.#want }

  /** Whether the leaf wanted is on its way: asked for, and neither come nor
   *  known not to be had. */
  get pending(): boolean { return !this.#gone && !!this.#want && this.#fetching === this.#want }

  /** The leaf to wear: the one wanted once its maps have come, and until
   *  then the last one that was. Null: the painter's. */
  get had(): LeafHad | null { return this.#had }

  /** Let the decoded maps of the leaf had go: they have been laid. It is
   *  still the leaf had; `hold` asks for them again. */
  spare(): void {
    const had = this.#had
    if (!had?.pictures) return
    had.pictures.release?.()
    this.#had = { ...had, pictures: null }
  }

  /** Whether the maps of the leaf had are at hand, as wide as they are laid
   *  now. A leaf whose file is narrower than asked is as wide as it gets. */
  get held(): boolean {
    const had = this.#had
    return !!had?.pictures && (had.wide === 0 || had.wide >= wideOf(this.#ask()))
  }

  /** The maps of the leaf had are to be laid anew, or wider: ask for them
   *  again, once. `changed` is told when they are at hand; a leaf whose maps
   *  do not come again is none, and the painter draws it. */
  hold(): void {
    const had = this.#had
    if (this.#gone || !had || this.held) return
    const ask = this.#ask(), of = `${had.id}:${wideOf(ask)}`
    if (this.#holding === of) return
    this.#holding = of
    void this.#reads.pictures(had.leaf, ask).catch(() => null).then(pictures => {
      if (this.#holding === of) this.#holding = ''
      // Another leaf since, or none, or these already: what came is nobody's.
      if (this.#gone || this.#had !== had) { pictures?.release?.(); return }
      this.#have(pictures ? { ...had, pictures, wide: wideOf(ask) } : null)
      this.#changed()
    })
  }

  /** What is held of decoded pictures now, in bytes: the maps of the leaf
   *  had while they are at hand, and the grain's tile. */
  get bytes(): number {
    const pictures = this.#had?.pictures
    return decodedBytes(pictures?.colour) + decodedBytes(pictures?.normal) + decodedBytes(pictures?.surface) + (this.#skin?.bytes.byteLength ?? 0)
  }

  /** A leaf's row in the set, once the set is known: its numbers, whether
   *  or not its maps have come. */
  row(id: string): Leaf | null {
    return this.#set && id ? leafOf(this.#set, id) : null
  }

  /** Whether a row's maps are the very maps of the leaf had. A row's numbers
   *  (its tint, how rough it is) are numbers ON ITS OWN MAPS: they belong on
   *  the leaf had only where this is so. */
  wears(row: Leaf): boolean {
    const had = this.#had
    if (!had) return false
    if (row === had.leaf) return true
    let key = this.#keys.get(row)
    if (key === undefined) this.#keys.set(row, key = leafMapsKey(row, name => this.#reads.signature(name)))
    return key === had.maps
  }

  /** The grain finer than a texel, no wider than `most`: asked for the
   *  first time it is wanted, null until it comes and where the set has
   *  none. Only the tile as it is worn is kept. */
  skin(most = Infinity): LeafSkin | null {
    if (this.#skin || this.#skinAsked || this.#gone || !this.#set?.near.tile) return this.#skin
    this.#skinAsked = true
    void this.#reads.skin(this.#set.near).then(skin => {
      this.#skinAsked = false
      // One that did not come is asked for again, the next time it is wanted.
      if (this.#gone || !skin) return
      this.#skin = skinWithin(skin, most)
      this.#changed()
    }, () => { this.#skinAsked = false })
    return null
  }

  /** Let the grain's tile go: it is asked for again the next time it is wanted. */
  spareSkin(): void {
    this.#skin = null
  }

  dispose(): void {
    this.#gone = true
    this.#have(null)
    this.#skin = null
  }

  /** The leaf had from now on: the one it had lets its decoded maps go,
   *  unless they are the new one's own. */
  #have(next: LeafHad | null): void {
    const last = this.#had
    this.#had = next
    if (last?.pictures && last.pictures !== next?.pictures) last.pictures.release?.()
  }

  async #fetch(id: string): Promise<void> {
    let had: LeafHad | null = null
    this.#fetching = id
    try {
      const first = !this.#set
      const set = this.#set ??= await this.#reads.set()
      if (this.#gone) return
      // Its numbers are known before its maps are: what is worn moves to them at once.
      if (first) this.#changed()
      const leaf = leafOf(set, id), ask = this.#ask()
      const pictures = leaf && await this.#reads.pictures(leaf, ask)
      if (leaf && pictures) had = { id, leaf, pictures, wide: wideOf(ask), maps: leafMapsKey(leaf, name => this.#reads.signature(name)) }
    } catch { /* not to be had: the painter's */ }
    // Asked for another since: this one is nobody's.
    if (this.#gone || this.#want !== id) { had?.pictures?.release?.(); return }
    if (this.#fetching === id) this.#fetching = ''
    this.#have(had)
    this.#changed()
  }
}

// ── how it lies ───────────────────────────────────────────────────────

const TAU = Math.PI * 2
const frac = (value: number): number => value - Math.floor(value)

/** A seed as one chance, 0 to 1, apart from the two the set draws of it. */
function chance(seed: number): number {
  let a = ((Number.isFinite(seed) ? Math.trunc(seed) : 0) ^ 0x9e3779b9) >>> 0
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b)
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296
}

/** The roll a leaf is laid on, in millimetres: `radius` where it is widest
 *  and `arc`, its leaf's drawn length from the head, both in centimetres. */
export const leafRollOf = (radius: number, arc: number): LeafRoll => ({ around: TAU * radius * 10, long: arc * 10 })

/** How a leaf lies on one entry's roll. */
export interface CigarLeafLie {
  /** Round the roll: how far turned, which way wound (the set's own). */
  readonly lie: LeafLie
  /** How much of the maps' length the roll's leaf is, at most all of it. */
  readonly long: number
  /** How far along the maps the leaf past the splice begins, as a part of
   *  their length: the entry's own. */
  readonly along: number
  /** Where the head's own part ends, as a part of the roll's length: from
   *  there on the leaf is the part moved along. */
  readonly splice: number
}

/**
 * How `leaf` lies on a roll for the entry of this `seed`. `splice` is where
 * along the roll (0 to 1 of its length) the head's part of the maps gives way
 * to the part the seed moves along: under the band. A roll as long as the
 * maps, or longer, has nowhere to move.
 */
export function cigarLeafLie(leaf: Leaf, roll: LeafRoll, seed: number, splice: number): CigarLeafLie {
  const lie = leafLie(leaf, roll, seed)
  const long = Math.max(1e-6, Math.min(1, lie.long))
  const cut = Math.max(0, Math.min(1, Number.isFinite(splice) ? splice : 0))
  return { lie, long, along: chance(seed) * (1 - long), splice: cut }
}

/** The lap the maps draw, as it lies on the roll, for the roll's own step to
 *  follow (cigar-shapes.ts `leafSurface`); null where the leaf's row draws none. */
export function lapOf(leaf: Leaf, roll: LeafRoll, laid: CigarLeafLie): LeafLap | null {
  const lap = laid.lie.lap
  if (!lap || !(roll.long > 0)) return null
  const moved = laid.along * leaf.mm[1]
  return {
    at: v => lap.atHead + lap.turnsPerMm * (v * roll.long + (v < laid.splice ? 0 : moved)),
    way: lap.turnsPerMm < 0 ? -1 : 1,
  }
}

// ── how large it is laid ──────────────────────────────────────────────

/** How wide the leaf's colour is laid round the roll, small and fine, by
 *  tier (512 everywhere; near, twice that only where there is room to hold
 *  it); the widest its other two maps are laid; and how many times taller
 *  than wide a card may be. A longer roll's is laid a little less finely
 *  along it, never larger. */
export const LEAF_CARD = Object.freeze({
  small: { high: 512, mid: 512, low: 512 },
  fine: { high: 1024, mid: 512, low: 512 },
  maps: 512,
  tall: 2,
} as const satisfies { small: Record<Tier, number>; fine: Record<Tier, number>; maps: number; tall: number })

/** How many seconds a leaf's decoded maps stay at hand after the last card
 *  was laid from them: answers often come several at once, and each lays the
 *  roll anew. Past that they are let go (`CigarLeaves.spare`), and decoded
 *  again from the file's own bytes when they are next wanted. */
export const LEAF_HELD = 1

/** How many seconds a leaf on its way is waited for with what is worn left
 *  as it is. Its files are on the device or on the page's own feed, and come
 *  in a few frames; shown the painter's cigar of that shade meanwhile, the
 *  eye sees one cigar, then another, then the leaf. One longer in coming
 *  than this is not waited for: the painter draws it until it does. */
export const LEAF_WAIT = 1.5

/** The size of a card in texels. */
export interface LeafCardSize { readonly wide: number; readonly tall: number }

/**
 * The grain finer than a texel (`leafSkin`): the widest its tile is worn on
 * a device (0: never there), and how many of the screen's own pixels one of
 * the worn leaf's texels must cover before it is laid, and below which it
 * is let go. Nearer than one pixel a texel the leaf's own maps are as fine
 * as the screen; past it they are stretched, and the grain is what keeps
 * the leaf a leaf.
 */
export const LEAF_GRAIN = Object.freeze({
  side: { high: 1024, mid: 512, low: 0 },
  from: 1,
  until: 0.85,
} as const satisfies { side: Record<Tier, number>; from: number; until: number })

/**
 * The grain's tile no wider than `most`: every other texel of every other
 * row, as often as it takes. It covers the same leaf, so its texels are
 * that much larger; picked, not mixed, so its grain stays as strong, and it
 * still closes on itself. A tile of an odd side is left as it is.
 */
export function skinWithin(skin: LeafSkin, most: number): LeafSkin {
  const kept = WITHIN.get(skin)
  if (kept?.most === most) return kept.made
  let { side, bytes, pxPerMm } = skin
  while (side > most && side % 2 === 0) {
    const half = side / 2, next = new Uint8Array(half * half * 4)
    // A texel is four bytes: moved as one number where the bytes lie so, a
    // byte at a time where they do not. Asked for as a leaf comes, in a frame.
    if (bytes.byteOffset % 4 === 0 && bytes.length >= side * side * 4) {
      const from = new Uint32Array(bytes.buffer, bytes.byteOffset, side * side), to = new Uint32Array(next.buffer)
      for (let y = 0, at = 0; y < half; y++) for (let x = 0, row = y * 2 * side; x < half; x++) to[at++] = from[row + x * 2]!
    } else {
      for (let y = 0, at = 0; y < half; y++) for (let x = 0, of = y * 2 * side * 4; x < half; x++, of += 8) {
        next[at++] = bytes[of]!; next[at++] = bytes[of + 1]!; next[at++] = bytes[of + 2]!; next[at++] = bytes[of + 3]!
      }
    }
    side = half; bytes = next; pxPerMm /= 2
  }
  const made = side === skin.side ? skin : { side, bytes, pxPerMm }
  WITHIN.set(skin, { most, made })
  return made
}

/** A tile's last answer: the same tile is asked for again whenever a leaf is worn anew. */
const WITHIN = new WeakMap<LeafSkin, { readonly most: number; readonly made: LeafSkin }>()

/** The cards a roll's leaf is laid on at a size: its colour, and its normal
 *  and surface. To scale: as tall beside its width as the roll's leaf is long
 *  beside how far round it is. `most` is the longest side the device takes. */
export function leafCard(size: PictureSize, tier: Tier, roll: LeafRoll, most = 4096): { readonly colour: LeafCardSize; readonly maps: LeafCardSize } {
  const wide = Math.max(16, Math.min(LEAF_CARD[size][tier], most))
  const tall = Math.max(16, Math.min(wide * LEAF_CARD.tall, most, Math.round(wide * (roll.long / Math.max(1e-6, roll.around)))))
  const mapsWide = Math.min(wide, LEAF_CARD.maps)
  return { colour: { wide, tall }, maps: { wide: mapsWide, tall: Math.max(16, Math.round(tall * (mapsWide / wide))) } }
}

/** Whether a tier holds the leaf at one size only: near, it is no finer. */
export const leafOneSize = (tier: Tier): boolean => LEAF_CARD.fine[tier] === LEAF_CARD.small[tier]

// ── laid ──────────────────────────────────────────────────────────────

/**
 * One map of a leaf drawn as it lies (`cigarLeafLie`) on a card `width` by
 * `height` that covers the roll: once round across, and down from its head
 * as far as its leaf goes. The head's part is the maps' own first rows; from
 * the splice on, the part the entry's seed moved along. The card's own
 * pixels are replaced.
 */
export function layWorn(ctx: Ctx2D, picture: LeafPicture, laid: CigarLeafLie, width: number, height: number, kind: LeafMapKind = 'colour'): void {
  const { lie, long, along } = laid
  const each = width / Math.max(1, lie.around)
  // A whole pixel, so the two parts meet without a line between them.
  const meet = Math.max(0, Math.min(height, Math.round(laid.splice * height)))
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (lie.mirror) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  const start = -frac(lie.turn) * each
  const part = (from: number, to: number, moved: number): void => {
    if (!(to > from)) return
    const rows = picture.height
    const top = Math.min(rows - 1, ((from / height) * long + moved) * rows)
    const tall = Math.max(1, Math.min(rows - top, ((to - from) / height) * long * rows))
    for (let x = start; x < width - 0.5; x += each) ctx.drawImage(picture, 0, top, picture.width, tall, x, from, each, to - from)
  }
  part(0, meet, 0)
  part(meet, height, along)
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

/** The numbers a leaf is worn with: what its colour is multiplied by (in
 *  linear light), what is added to its roughness, how much more of the light
 *  it gives back, and how strongly its grain finer than a texel shows, in its
 *  brown and in its shine, when it is seen near. */
export interface LeafLook {
  readonly tint: readonly [number, number, number]
  readonly rougher: number
  readonly shine: number
  readonly grain: number
  readonly glint: number
}

/**
 * How much of the light a leaf's wax would give back the roll gives back
 * here. The journal's room is bright all round, and a dark leaf that gave
 * back the whole of a smooth wax's share of it is veiled grey: its brown is
 * a few hundredths of the light, and so is that share. A cured leaf is
 * matt; this keeps its brown, and leaves an oily stop its streak.
 */
export const LEAF_SHEEN = 0.4

/** A leaf nobody has told anything of: its maps as they are, in this room. */
export const LEAF_LOOK_PLAIN: LeafLook = Object.freeze({ tint: Object.freeze([1, 1, 1] as const), rougher: 0, shine: LEAF_SHEEN, grain: 0, glint: 0 })

/** The numbers a wrapper is worn with: its leaf's own row of the set, with
 *  what the cigar's row of it adds (cigar-told.json `wrapper`), its shine as
 *  this room shows it (`LEAF_SHEEN`). */
export function leafLook(leaf: Leaf, wrap: Pick<CigarWrap, 'rough' | 'shine' | 'tooth'>): LeafLook {
  const [, grain, glint] = leaf.skin ?? [1, 0, 0]
  const tint = leaf.tint ?? LEAF_LOOK_PLAIN.tint
  return {
    tint: [tint[0], tint[1], tint[2]],
    rougher: (leaf.rougher ?? 0) + wrap.rough,
    shine: (leaf.shine ?? 1) * wrap.shine * LEAF_SHEEN,
    grain: grain * wrap.tooth,
    glint: glint * wrap.tooth,
  }
}

/** One look `part` of the way to another. */
export function easeLook(from: LeafLook, to: LeafLook, part: number): LeafLook {
  const k = Math.max(0, Math.min(1, part))
  const at = (a: number, b: number): number => a + (b - a) * k
  return {
    tint: [at(from.tint[0], to.tint[0]), at(from.tint[1], to.tint[1]), at(from.tint[2], to.tint[2])],
    rougher: at(from.rougher, to.rougher),
    shine: at(from.shine, to.shine),
    grain: at(from.grain, to.grain),
    glint: at(from.glint, to.glint),
  }
}

/** How near every number of two looks is when they are one to the eye. */
export const LOOK_NEAR = 1 / 2048

/** Whether two looks are one, every number within `near`. Makes nothing. */
export function sameLook(a: LeafLook, b: LeafLook, near: number = LOOK_NEAR): boolean {
  return Math.abs(a.tint[0] - b.tint[0]) <= near && Math.abs(a.tint[1] - b.tint[1]) <= near && Math.abs(a.tint[2] - b.tint[2]) <= near
    && Math.abs(a.rougher - b.rougher) <= near && Math.abs(a.shine - b.shine) <= near
    && Math.abs(a.grain - b.grain) <= near && Math.abs(a.glint - b.glint) <= near
}

/**
 * The numbers a worn leaf has, on their way to what is told (`easeLook`).
 * They are stepped every frame, and every frame but those of a change is a
 * frame at rest: there `step` answers false, having worked nothing out and
 * made nothing. Once they are as near what is told as the eye can tell
 * (`LOOK_NEAR`) they ARE what is told, and at rest.
 */
export class LeafEase {
  #now: LeafLook = LEAF_LOOK_PLAIN
  #aim: LeafLook | null = null
  #there = false

  /** As they stand. */
  get now(): LeafLook { return this.#now }

  /** Have these at once; nothing told (null), as they stand. */
  have(look: LeafLook | null): void {
    if (!look) return
    this.#now = look
    this.#aim = look
    this.#there = true
  }

  /** Bring them `part` of the way to `aim` (nothing told: as they stand).
   *  Whether they moved. */
  step(aim: LeafLook | null, part: number): boolean {
    if (!aim) return false
    if (this.#there && this.#aim && (aim === this.#aim || sameLook(aim, this.#aim, 0))) return false
    this.#aim = aim
    const next = part >= 1 ? aim : easeLook(this.#now, aim, part)
    this.#there = part >= 1 || sameLook(next, aim)
    this.#now = this.#there ? aim : next
    return true
  }
}

