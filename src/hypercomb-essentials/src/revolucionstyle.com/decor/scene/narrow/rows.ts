// revolucionstyle.com/decor/scene/narrow/rows.ts
//
// THE ONE ROW ARITHMETIC (W3-R10). Things of one size laid in rows: as many
// to a row as the width holds at a pitch apart, never more than asked; the
// rows as even as rows can be (eight in two rows is four and four, the first
// rows taking the odd one); a shorter last row centred under the full ones,
// or, staggered, each row after the first half a pitch along, as things
// tipped into a box lie; the group in the middle of where it is laid.
//
// Pure, and in the caller's units: CSS pixels on a phone's surface (the
// narrow plan's rows under the sheet and under the pen), metres in a room
// (a setting's shelf, laid in a band of the room), any length on the page
// (the page's shelf, one to a row). Three copies of this were kept (the
// desk's box rows, the page's shelf, the phone's rows); there is one now.

/** What is asked of the rows. */
export interface RowsAsked {
  /** How many things are laid. */
  readonly count: number
  /** How large one thing is drawn, both ways. */
  readonly thing: number
  /** From one thing's middle to the next along a row. */
  readonly pitch: number
  /** From one row's middle to the next; left out, the pitch. */
  readonly rowPitch?: number
  /** How wide the rows may be, thing edge to thing edge. */
  readonly across: number
  /** The most to a row, whatever the width holds. */
  readonly perRowMost?: number
  /** Each row after the first half a pitch along. */
  readonly stagger?: boolean
}

/** How the rows lie. */
export interface RowsLaid {
  readonly rows: number
  /** How many lie in a full row. */
  readonly perRow: number
  /** How many lie in each row, the first first. */
  readonly counts: readonly number[]
  /** The group, thing edge to thing edge: across, and down. */
  readonly wide: number
  readonly tall: number
  /** Each thing's middle from the group's middle, along the first row and
   *  then the next: `x` across, `down` from the top (a room's y is up, so it
   *  takes `-down`). */
  readonly places: readonly { readonly x: number; readonly down: number }[]
}

/** How many of a thing fit in a run this long at this pitch. */
export const inRun = (run: number, thing: number, pitch: number): number =>
  run >= thing && pitch > 0 ? Math.floor((run - thing) / pitch + 1e-9) + 1 : run >= thing ? 1 : 0

/** How many lie in each of `rows` rows, `count` in them: as even as they can
 *  be, the first rows taking the odd ones. */
export function evenCounts(count: number, rows: number): number[] {
  const n = Math.max(0, Math.floor(count)), r = Math.max(1, Math.floor(rows))
  const most = Math.ceil(n / r)
  return Array.from({ length: r }, (_, row) => Math.max(0, Math.min(most, n - row * most)))
}

/** Lay `count` things in rows. Null where not one fits across. */
export function layRows(asked: RowsAsked): RowsLaid | null {
  const count = Math.max(0, Math.floor(asked.count))
  const { thing, pitch } = asked
  const rowPitch = asked.rowPitch ?? pitch
  const stagger = !!asked.stagger
  // A staggered group is half a pitch wider than its rows.
  const fits = inRun(asked.across - (stagger && count > 1 ? pitch / 2 : 0), thing, pitch)
  const most = Math.max(0, Math.min(fits, asked.perRowMost ?? Infinity))
  if (!count) return { rows: 0, perRow: 0, counts: [], wide: 0, tall: 0, places: [] }
  if (!most) return null
  const rows = Math.ceil(count / most)
  const counts = evenCounts(count, rows).filter(n => n > 0)
  const perRow = counts[0] ?? 0
  const staggered = stagger && counts.length > 1
  const wide = thing + (perRow - 1) * pitch + (staggered ? pitch / 2 : 0)
  const tall = thing + (counts.length - 1) * rowPitch
  const places: { x: number; down: number }[] = []
  counts.forEach((inRow, row) => {
    // Staggered, a row starts half a pitch along every other row; else a
    // shorter row is centred under the full ones.
    const start = staggered ? (row % 2 ? pitch / 2 : 0) : ((perRow - inRow) * pitch) / 2
    for (let column = 0; column < inRow; column++) {
      places.push({ x: -wide / 2 + thing / 2 + start + column * pitch, down: -tall / 2 + thing / 2 + row * rowPitch })
    }
  })
  return { rows: counts.length, perRow, counts, wide, tall, places }
}

/**
 * Lay `count` things in a band `across` wide and `tall` deep, each as large
 * as the band allows and never larger than `most`: as many rows as draw
 * them largest, `apart` of a thing's size between neighbours both ways.
 * Null where nothing can be laid (no band, or nothing to lay).
 */
export function fitRows(count: number, band: { readonly across: number; readonly tall: number }, apart: number, most: number): (RowsLaid & { readonly thing: number }) | null {
  const n = Math.max(0, Math.floor(count))
  if (!n || !(band.across > 0) || !(band.tall > 0) || !(most > 0)) return null
  const share = 1 + Math.max(0, apart)
  let best: { rows: number; thing: number } | null = null
  for (let rows = 1; rows <= n; rows++) {
    const perRow = Math.ceil(n / rows)
    const along = band.across / (1 + (perRow - 1) * share)
    const down = band.tall / (1 + (rows - 1) * share)
    const thing = Math.min(most, along, down)
    if (!best || thing > best.thing + 1e-12) best = { rows, thing }
    // More rows only ever make the depth the tighter of the two.
    if (down < along) break
  }
  if (!best) return null
  const thing = best.thing
  const laid = layRows({ count: n, thing, pitch: thing * share, across: band.across + 1e-9, perRowMost: Math.ceil(n / best.rows) })
  return laid ? { ...laid, thing } : null
}
