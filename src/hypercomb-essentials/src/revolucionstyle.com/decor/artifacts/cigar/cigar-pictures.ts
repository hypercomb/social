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
// Pure: no canvas and no renderer.

import { spend, whole, type Spread } from '../../kit/spread.js'

export type PictureSize = 'small' | 'fine'

/** One painted picture, and how it is let go. */
export interface Picture { release(): void }

/** One kind of picture: the leaf's, the ash's, a band's. */
export interface PictureKind<P extends Picture = Picture> {
  /** Everything it is painted from, as a text; '' where none is wanted, and what is worn stays. */
  key(size: PictureSize): string
  paint(size: PictureSize): Spread<P>
  wear(picture: P): void
  /** Whether the small one is to be shown first: the fine one is long in coming. */
  slow?(): boolean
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
    this.#work = null
    let next: Work | null = null
    for (const kind of this.#kinds) {
      const size = this.#owed(kind), kept = kind.kept[this.#size]
      if (size) next ??= { kind, size, key: kind.of.key(size), paint: kind.of.paint(size) }
      else if (kept && kept !== kind.worn && kind.of.key(this.#size) === kept.key) this.#wear(kind, kept)
    }
    return this.#work = next
  }

  /** Which size of it is to be painted, if any. */
  #owed(kind: Kind): PictureSize | null {
    const right = (size: PictureSize): boolean => kind.kept[size]?.key === kind.of.key(size)
    if (!kind.of.key(this.#size) || right(this.#size)) return null
    return this.#size === 'fine' && kind.of.slow?.() && !right('small') ? 'small' : this.#size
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
