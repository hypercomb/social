// games/solomon/engine/random.ts
//
// THE ENGINE'S ONLY SOURCE OF CHANCE. A seeded generator (mulberry32), so the
// same seed and the same inputs always play out the same way: a spec can pin a
// room, and a run seen once can be replayed. Never Math.random in the engine.
// The classic rooms draw nothing from it; new systems draw only from it.

/** The seed a room uses when it is given none. */
export const DEFAULT_SEED = 0x5eed1e

/** One well-mixed 32-bit seed from several numbers (FNV-1a with a final
 *  avalanche): a run, a storey and a purpose each get their own generator. */
export function mixSeed(...parts: number[]): number {
  let hash = 0x811c9dc5
  for (const part of parts) {
    hash ^= part >>> 0
    hash = Math.imul(hash, 0x01000193) >>> 0
    hash ^= hash >>> 13
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0
  return (hash ^ (hash >>> 13)) >>> 0
}

export class Random {
  #state: number

  constructor(seed: number) {
    this.#state = (Math.floor(seed) >>> 0) || 0x9e3779b9
  }

  /** The generator's whole state, for a saved run to carry. */
  get state(): number { return this.#state }

  /** A generator that continues exactly where a saved state left off. */
  static fromState(state: number): Random {
    const random = new Random(1)
    random.#state = state >>> 0
    return random
  }

  /** The next number in [0, 1). */
  next(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0
    let t = this.#state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** A number in [low, high). */
  range(low: number, high: number): number {
    return low + (high - low) * this.next()
  }

  /** A whole number from low to high, both included. */
  integer(low: number, high: number): number {
    return low + Math.floor((high - low + 1) * this.next())
  }

  /** True with the given probability. */
  chance(probability: number): boolean {
    return this.next() < probability
  }

  /** One element, evenly. Throws on an empty list. */
  pick<T>(items: readonly T[]): T {
    if (!items.length) throw new Error('Random.pick needs at least one item')
    return items[Math.floor(items.length * this.next())]!
  }

  /** A seed for a new generator, drawn from this one. */
  fork(): number {
    return Math.floor(this.next() * 4294967296) >>> 0
  }
}
