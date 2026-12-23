// revolucionstyle.com/journal/wall/wall-covers.ts
//
// THE STILLS ON A TABLE OF ENTRY CARDS (W3-R12), the wall's and a published
// door's alike: one queue, so the wall shows the covers the door shows, asked
// the same way.
//
//   - A still is wanted when its card comes near the window (the table watches
//     each card, wall-table.ts `want`), and no more than HOST_CONCURRENCY are
//     asked at once, as the wall's own reader asks hosts (wall-read.ts,
//     mapBounded). A wall of hundreds of entries asks for the few on show, a
//     few at a time.
//   - Each is read by its signature (door/door-face-read.ts
//     `JournalDoorCovers`): from what this device holds first where it holds
//     anything (a hive's own posted entries), then from the hosts that offered
//     the row, believed only when the bytes hash to it and are a picture.
//   - A cover that got no answer is asked again after `forgetMisses` (the
//     table's "Try again"); one whose bytes were served and were not its
//     picture is not.
//   - Every object URL it made is let go by `dispose`.
//
// Nothing registers, nothing is kept, nothing throws.

import { HOST_CONCURRENCY } from '../../../sharing/bounded-fetch.js'
import { JournalDoorCovers, type JournalDoorIo } from './door/door-face-read.js'
import type { WallCard } from './wall-read.js'

/** Where a still that arrived, or did not, is shown. */
export interface WallCoverShown {
  picture(cover: string, url: string): void
  missing(cover: string): void
}

/** The stills of one table while it is up. */
export class WallCovers {
  readonly #covers: JournalDoorCovers
  readonly #shown: () => WallCoverShown | null
  readonly #pictures = new Map<string, string>()
  /** Covers wanted and not yet asked, oldest first; every one queued or asked, by signature. */
  #queue: WallCard[] = []
  readonly #wanted = new Set<string>()
  #asking = 0
  #done = false

  /** `io`: how a still is read. `shown`: the table on screen now, or null. */
  constructor(io: JournalDoorIo, shown: () => WallCoverShown | null) {
    this.#covers = new JournalDoorCovers(io)
    this.#shown = shown
  }

  /** The pictures known, by cover signature. */
  get pictures(): ReadonlyMap<string, string> { return this.#pictures }

  /** How many stills are being asked for now. For a spec. */
  get asking(): number { return this.#asking }

  /** A card came near the window: ask for its still, once, behind at most HOST_CONCURRENCY others. */
  want(card: WallCard): void {
    const sig = card.cover
    if (!sig || this.#done || this.#pictures.has(sig) || this.#wanted.has(sig)) return
    this.#wanted.add(sig)
    this.#queue.push(card)
    this.#pump()
  }

  /** Let the stills that got no answer be asked again. A definite miss stays one. */
  forgetMisses(): void {
    this.#covers.forgetMisses()
  }

  /** Let every picture go; a late answer is never shown. */
  dispose(): void {
    this.#done = true
    this.#covers.dispose()
    this.#queue = []
    this.#wanted.clear()
    this.#asking = 0
    this.#pictures.clear()
  }

  #pump(): void {
    while (!this.#done && this.#asking < HOST_CONCURRENCY && this.#queue.length) {
      const card = this.#queue.shift()!
      const sig = card.cover ?? ''
      this.#asking++
      void this.#covers.urlFor(card).catch(() => null).then(url => {
        if (this.#done) return
        this.#asking--
        this.#wanted.delete(sig)
        if (url) {
          this.#pictures.set(sig, url)
          this.#shown()?.picture(sig, url)
        } else {
          this.#shown()?.missing(sig)
        }
        this.#pump()
      })
    }
  }
}
