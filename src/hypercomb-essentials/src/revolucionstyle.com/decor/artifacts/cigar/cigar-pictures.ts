// revolucionstyle.com/decor/artifacts/cigar/cigar-pictures.ts
//
// THE PICTURES THE CIGAR WEARS, each kept at the two sizes it is seen at:
// small as it stands in its band, fine once it is brought near (D-57).
//
// Each kind says what its picture is of (`key`) and how it is painted; this
// says when. A picture whose key is what it was is never painted again, so
// going near and back only changes which one is worn. What is owed is painted
// a few milliseconds a frame (kit/spread.ts) beside the one that is worn, and
// put on when it is done, one in a frame, so nothing is seen half painted and
// no frame waits.
//
// A KIND NO FINER NEAR says so (`sized`): it is painted once, at the size it
// names, and worn at both. A device that holds the leaf at one size only
// keeps one picture of it, never two alike.
//
// A KIND THAT CANNOT BE PAINTED YET says so (`ready`): what it is painted
// from is not at hand (a leaf's maps, let go once they were laid). It is
// passed over, what is worn of it stays, and it is asked again at every
// step; the other kinds are painted meanwhile. `owes` says whether a kind
// has anything left to paint.
//
// WHAT IS HELD IS COUNTED (`bytes`): each picture says what its textures take,
// and this adds up every one kept, worn or not.
//
// Pure: no canvas and no renderer.

import { spend, whole, type Spread } from '../../kit/spread.js'

export type PictureSize = 'small' | 'fine'

/** One painted picture, and how it is let go. */
export interface Picture {
  release(): void
  /** The memory its textures take, in bytes. Left out, none that is counted. */
  readonly bytes?: number
}

/** One kind of picture: the leaf's, the ash's, a band's. */
export interface PictureKind<P extends Picture = Picture> {
  /** Everything it is painted from, as a text; '' where none is wanted, and what is worn stays. */
  key(size: PictureSize): string
  paint(size: PictureSize): Spread<P>
  wear(picture: P): void
  /** Whether the small one is to be shown first: the fine one is long in coming. */
  slow?(): boolean
  /** The size it is painted at while `size` is worn. Left out, that size. */
  sized?(size: PictureSize): PictureSize
  /** Whether what it is painted from at `size` is at hand. Asked only when a
   *  picture of it is owed, and again at every step until it is; false, it
   *  is not painted yet and what is worn stays. Left out, always. */
  ready?(size: PictureSize): boolean
}

interface Kept { readonly key: string; readonly picture: Picture }
interface Kind { readonly of: PictureKind; readonly kept: Partial<Record<PictureSize, Kept>>; worn: Kept | null }
interface Work { readonly kind: Kind; readonly size: PictureSize; readonly key: string; readonly paint: Spread<Picture> }

export class Pictures {
  readonly #kinds: readonly Kind[]
  #size: PictureSize = 'small'
  #work: Work | null = null

  /** In the order they are painted in. */
  constructor(kinds: readonly PictureKind[]) {
    this.#kinds = kinds.map(of => ({ of, kept: {}, worn: null }))
  }

  /** The size they are worn at from now on. */
  get size(): PictureSize { return this.#size }
  set size(size: PictureSize) { this.#size = size }

  /** What is worn of one kind now. */
  worn(kind: PictureKind): Picture | null {
    return this.#kinds.find(one => one.of === kind)?.worn?.picture ?? null
  }

  /** Whether a picture of this kind is still to be painted at the size worn now. */
  owes(kind: PictureKind): boolean {
    const one = this.#kinds.find(known => known.of === kind)
    return !!one && this.#owed(one) !== null
  }

  /** The memory every picture kept takes, in bytes: the worn and the others. */
  get bytes(): number {
    let sum = 0
    for (const kind of this.#kinds) for (const kept of new Set(Object.values(kind.kept))) sum += kept?.picture.bytes ?? 0
    return sum
  }

  /** Paint everything owed, now: before anyone has looked. */
  whole(): void {
    for (let work = this.#next(); work; work = this.#next()) this.#done(work, whole(work.paint))
  }

  /** Paint for `ms` milliseconds, and never past the end of one picture. */
  step(ms: number, clock?: () => number): void {
    const work = this.#next()
    if (!work) return
    const done = spend(work.paint, ms, clock)
    if (done) this.#done(work, done.made)
  }

  /** Let the fine ones go, all that are not worn. */
  spare(): void {
    for (const kind of this.#kinds) this.#drop(kind, 'fine')
  }

  release(): void {
    if (this.#work) this.#leave(this.#work)
    this.#work = null
    for (const kind of this.#kinds) {
      kind.worn = null
      this.#drop(kind, 'small')
      this.#drop(kind, 'fine')
    }
  }

  /** The picture being painted, or the next one owed. What is kept already is put on in passing. */
  #next(): Work | null {
    const at = this.#work
    if (at && this.#owed(at.kind) === at.size && at.kind.of.key(at.size) === at.key) return at
    if (at) this.#leave(at)
    this.#work = null
    let next: Work | null = null
    for (const kind of this.#kinds) {
      const at = this.#at(kind), size = this.#owed(kind), kept = kind.kept[at]
      if (size) {
        // One that cannot be painted yet is passed over: the next is painted meanwhile.
        if (!next && kind.of.ready?.(size) !== false) next = { kind, size, key: kind.of.key(size), paint: kind.of.paint(size) }
      } else if (kept && kept !== kind.worn && kind.of.key(at) === kept.key) this.#wear(kind, kept)
    }
    return this.#work = next
  }

  /** A picture half painted is not wanted any more: tell its painter, so
   *  what it had made already (a card put up early) is let go in its
   *  `finally`. One that never began has made nothing. */
  #leave(work: Work): void {
    try { work.paint.return(undefined as never) } catch { /* its own trouble */ }
  }

  /** The size a kind is worn at now. */
  #at(kind: Kind): PictureSize {
    return kind.of.sized?.(this.#size) ?? this.#size
  }

  /** Which size of it is to be painted, if any. */
  #owed(kind: Kind): PictureSize | null {
    const at = this.#at(kind)
    const right = (size: PictureSize): boolean => kind.kept[size]?.key === kind.of.key(size)
    if (!kind.of.key(at) || right(at)) return null
    return at === 'fine' && kind.of.slow?.() && !right('small') ? 'small' : at
  }

  #done({ kind, size, key }: Work, picture: Picture): void {
    this.#work = null
    const old = kind.kept[size], made: Kept = { key, picture }
    kind.kept[size] = made
    this.#wear(kind, made)
    if (old) old.picture.release()
    // The other size is of something it no longer is.
    const other: PictureSize = size === 'fine' ? 'small' : 'fine'
    if (kind.kept[other] && kind.kept[other]!.key !== kind.of.key(other)) this.#drop(kind, other)
  }

  #wear(kind: Kind, kept: Kept): void {
    kind.worn = kept
    kind.of.wear(kept.picture)
  }

  #drop(kind: Kind, size: PictureSize): void {
    const kept = kind.kept[size]
    if (!kept || kept === kind.worn) return
    delete kind.kept[size]
    kept.picture.release()
  }
}
