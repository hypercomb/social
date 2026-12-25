// revolucionstyle.com/decor/kit/parts/drawn/rows.ts
//
// THE ROWS: every answer's picture as data. One file for a list
// (`<word>-pictures.json`, kind 'answer-pictures'):
//
//   word    the list's word
//   draws   which composer draws its rows (compose.ts `COMPOSERS`)
//   room    the room a row's picture is composed for, CSS pixels: wide, high
//   wears   the word under which an entry says the leaf it wears
//   leaf    the leaf it wears where the entry has not said one
//   reads   how an answer of one's own is read where it says what it is
//           (`READERS`): a size, a number of minutes
//   rows    id -> what is drawn for it
//
// A ROW MAY NAME ANOTHER WITH `of`: it is that row, changing only what it
// lists. A stop is its answer's row so; so is a moment drawn as another.
//
// AN ANSWER SOMEONE ADDED has a picture only where they said what it is:
// the shipped answer it is like (that row, drawn with the new name's own
// seed), or words a reader understands. Nothing said: no row, no picture.
//
// Small and pure: this is the part of the drawing room a start bundle may
// hold. It draws nothing.

export const ANSWER_PICTURES_KIND = 'answer-pictures'

export type RowValue = string | number | boolean | null | readonly RowValue[] | { readonly [field: string]: RowValue | undefined }

/** What is drawn for one answer: whatever its composer reads. */
export type PictureRow = { readonly [field: string]: RowValue | undefined }

const FRACTIONS: Readonly<Record<string, number>> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 }
const SIZE = /^\s*(\d{1,2})(?:\s*([½¼¾⅛⅜⅝⅞])|[.,](\d{1,3})|\s+(\d)\s*\/\s*(\d{1,2}))?\s*(?:in(?:ch(?:es)?)?|")?\s*(?:x|×|\*|by)\s*(\d{2})\s*$/i
const MINUTES = /^\s*(\d{1,3})\s*(?:min(?:ute)?s?|m|')?\s*$/i

/** How an answer of one's own is read, by the name a file gives in `reads`.
 *  Null where the words do not say it. */
export const READERS: Readonly<Record<string, (said: string) => PictureRow | null>> = {
  /** "5½ × 46", "6 1/8 x 52", "5.5 by 50": inches long by ring gauge. */
  size(said) {
    const m = SIZE.exec(said)
    if (!m) return null
    const part = m[2] ? (FRACTIONS[m[2]] ?? 0) : m[3] ? Number(`0.${m[3]}`) : m[4] && m[5] && Number(m[5]) > 0 ? Number(m[4]) / Number(m[5]) : 0
    const inches = Number(m[1]) + part
    const ring = Number(m[6])
    if (!(inches >= 3 && inches <= 10) || !(ring >= 20 && ring <= 80)) return null
    return { mm: Math.round(inches * 254) / 10, ring }
  },
  /** "70", "70 min": a number of minutes. */
  minutes(said) {
    const m = MINUTES.exec(said)
    if (!m) return null
    const minutes = Number(m[1])
    return minutes >= 1 && minutes <= 600 ? { minutes } : null
  },
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** One list's rows, read. A file that is not rows reads as no rows. */
export class PictureRows {
  readonly word: string
  readonly draws: string
  /** The room a row's picture is composed for, CSS pixels. */
  readonly room: readonly [wide: number, high: number]
  /** The leaf its pictures wear where the entry has not said one. */
  readonly leaf: string
  /** The word under which an entry says the leaf it wears. */
  readonly wears: string
  readonly reads: string
  /** How something that stands beside its picture's cigar is placed (a
   *  moment's drink): what the file says under `beside`, or nothing. */
  readonly beside: PictureRow
  readonly #own = new Map<string, PictureRow>()
  readonly #whole = new Map<string, PictureRow | null>()

  constructor(file: unknown) {
    const told = isRecord(file) && file['kind'] === ANSWER_PICTURES_KIND ? file : {}
    const text = (value: unknown): string => (typeof value === 'string' ? value : '')
    this.word = text(told['word'])
    this.draws = text(told['draws'])
    this.leaf = text(told['leaf'])
    this.wears = text(told['wears'])
    this.reads = text(told['reads'])
    this.beside = isRecord(told['beside']) ? (told['beside'] as PictureRow) : {}
    const room = told['room']
    const size = Array.isArray(room) && room.length === 2 && room.every(side => typeof side === 'number' && side > 0) ? (room as number[]) : [198, 58]
    this.room = [size[0], size[1]]
    if (isRecord(told['rows'])) for (const [id, row] of Object.entries(told['rows'])) if (isRecord(row)) this.#own.set(id, row as PictureRow)
  }

  /** Every id that has a row, as written. */
  ids(): readonly string[] {
    return [...this.#own.keys()]
  }

  /** An id's row as it is written: only what it lists. Null for an id with no row. */
  written(id: string): PictureRow | null {
    return this.#own.get(id) ?? null
  }

  /** The row another names with `of`, or '' for a row of its own. */
  of(id: string): string {
    const of = this.#own.get(id)?.['of']
    return typeof of === 'string' ? of : ''
  }

  /** An id's row, whole: what it names with `of` under what it lists.
   *  Null for an id with no row, or one whose `of` leads nowhere. */
  row(id: string): PictureRow | null {
    const had = this.#whole.get(id)
    if (had !== undefined) return had
    const made = this.#resolve(id, new Set())
    this.#whole.set(id, made)
    return made
  }

  /** The row for an answer: its own, or for one somebody added, what they
   *  said it is. Null: nobody described it, and it has no picture. */
  rowFor(id: string, like?: string): PictureRow | null {
    const own = this.row(id)
    if (own) return own
    const read = READERS[this.reads]
    if (like) {
      const liked = this.row(like) ?? read?.(like)
      if (liked) return liked
    }
    return read?.(id) ?? null
  }

  #resolve(id: string, seen: Set<string>): PictureRow | null {
    const own = this.#own.get(id)
    if (!own || seen.has(id)) return null
    seen.add(id)
    const { of, ...lists } = own
    if (of === undefined) return lists
    const under = typeof of === 'string' ? this.#resolve(of, seen) : null
    return under ? { ...under, ...lists } : null
  }
}
