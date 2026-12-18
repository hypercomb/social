// games/bubble/parts/run-seed.ts
//
// THE RUN SEED AS TEXT: seven Crockford base-32 characters grouped 3-4
// (K7Q-3MZP), so a person can read a run's seed aloud and play it again.
// Pure.

/** The 32 characters, without I, L, O and U. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
/** Characters in a seed, and how many go before the dash. */
const SEED_LENGTH = 7
const FIRST_GROUP = 3
/** Bits a character holds, and the seeds a run can have (a whole 32 bits). */
const BASE = 32
const SEED_LIMIT = 2 ** 32
/** Letters a reader misreads, read as the digit they look like. */
const LOOK_ALIKES: Readonly<Record<string, string>> = Object.freeze({ I: '1', L: '1', O: '0' })

/** The seed as text a person can copy; '' for a value no run can have. */
export function writeRunSeed(seed: number): string {
  if (!Number.isInteger(seed) || seed < 0 || seed >= SEED_LIMIT) return ''
  let rest = seed
  let text = ''
  for (let index = 0; index < SEED_LENGTH; index++) {
    text = ALPHABET[rest % BASE] + text
    rest = Math.floor(rest / BASE)
  }
  return `${text.slice(0, FIRST_GROUP)}-${text.slice(FIRST_GROUP)}`
}

/** The seed a text names, or null when it names none. Case, spaces and
 *  dashes are ignored; I and L read as 1 and O as 0; U and anything else is
 *  refused, and so is any length but seven. */
export function readRunSeed(text: string): number | null {
  if (typeof text !== 'string') return null
  const plain = text.toUpperCase().replace(/[\s-]+/g, '')
  if (plain.length !== SEED_LENGTH) return null
  let seed = 0
  for (const character of plain) {
    const digit = ALPHABET.indexOf(LOOK_ALIKES[character] ?? character)
    if (digit < 0) return null
    seed = seed * BASE + digit
  }
  return seed < SEED_LIMIT ? seed : null
}
