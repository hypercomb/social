// commands/awaited-face.ts
//
// A PLACE THAT NAMES ITS VIEW WAITS FOR THE VIEW TO LOAD.
//
// Arriving is decided once (view.bee #openDefaultView), and a small published
// tile can be arrived at before the module that owns its view has registered.
// Decided then, the answer is "no such view", and it stands: the visitor is
// left on an empty grid (memorial.hypercomb.com, 2026-12-30).
//
// So an arrival whose view is not registered YET is held open, for a while. A
// view that never comes is given up on once, not at every tile that names it,
// and one that comes later still opens for whoever is standing there.

export const FACE_WAIT_MS = 10_000

export class AwaitedFace {
  readonly #again: () => void
  readonly #ms: number
  readonly #givenUp = new Set<string>()
  #at: { key: string; view: string } | null = null
  #timer: ReturnType<typeof setTimeout> | null = null

  constructor(again: () => void, ms = FACE_WAIT_MS) {
    this.#again = again
    this.#ms = ms
  }

  /** The view being waited for, or given up on where somebody still stands. */
  get view(): string { return this.#at?.view ?? '' }

  /** True while the arrival at `key` should stay undecided for `view`. */
  holds(key: string, view: string): boolean {
    if (this.#at?.key !== key || this.#at.view !== view) {
      this.drop()
      this.#at = { key, view }
      if (!this.#givenUp.has(view)) {
        this.#timer = setTimeout(() => {
          this.#timer = null
          this.#givenUp.add(view)
          this.#again()
        }, this.#ms)
      }
    }
    return !this.#givenUp.has(view)
  }

  /** The place at `key` can be decided. True when it had been given up on and its view has come since. */
  settles(key: string, view: string): boolean {
    const late = !!view && this.#at?.key === key && this.#at.view === view && this.#givenUp.has(view)
    this.drop()
    if (view) this.#givenUp.delete(view)
    return late
  }

  drop(): void {
    if (this.#timer !== null) clearTimeout(this.#timer)
    this.#timer = null
    this.#at = null
  }
}
