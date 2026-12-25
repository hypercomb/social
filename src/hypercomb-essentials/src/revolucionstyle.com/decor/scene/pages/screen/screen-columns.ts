// revolucionstyle.com/decor/scene/pages/screen/screen-columns.ts
//
// COLUMNS COME FROM THE ROOM (jwize 2026-12-24: "remember on mobile this text
// will be unreadable with three columns"; journal-screen.md, the ruling of
// that day, points 34 to 37). How many columns the text has is never read
// off the surface's shape. It is read off the room inside the margins, in
// rem, so a narrow window, a tablet and larger text all follow one rule:
//
//   A COLUMN IS NEVER NARROWER THAN IT CAN BE READ. An answers column keeps
//   at least 18rem, the person's own words at least 26rem, with 1.5rem
//   between.
//
//   ONE COLUMN under 45.5rem of room (18 + 1.5 + 26). TWO from there
//   (answers | words). THREE only from 65rem (18 + 1.5 + 18 + 1.5 + 26).
//
//   A PHONE HAS ONE, ALWAYS, upright or on its side: a surface lower than
//   34rem and wider than it is high has one column whatever its width.
//   (Upright it is too narrow for two by the rule of the room.)
//
//   THIRDS lie side by side only when each keeps 18rem (57rem of room);
//   otherwise they are blocks one under the other.
//
//   THE ROOM IS WHAT THE COLUMNS' MARGIN LEAVES (3rem a side). So any
//   surface narrower than 51.5rem across has one column, whatever its height
//   (the ruling's own sentence): 768x1024 and 800x600 have one.
//
//   WHAT THE ROOM ALLOWS, WHAT IS TOLD MAY STILL NOT FIT. The screen tries
//   the layout the room allows and, where what is told cannot be read in it
//   (a name so long the answers are left a slit; thirds side by side so long
//   the page would carry the cigar away), the next one down: thirds one
//   under the other, then one column (`limit`). Text is never made smaller.
//
//   THE ROOM IS CUT IN TWELVE, and the words have a whole number of those:
//   at most half, the cut nearest their measure that keeps both parts their
//   least (with three columns an even number, so the answers' two stand on
//   the twelve too). At 1440 that is half, as drawn; at 1920 a third, so the
//   words still end where their column ends. Where no cut of the twelve
//   keeps the leasts, the leasts win.
//
// With it come the margin and the one line of ways along the foot. Every
// number is data (screen-rules.json), and nothing here makes type smaller.
//
// Pure.

import RULES from './screen-rules.json'

/** A surface: CSS pixels, and how many of them a rem is. */
export interface ScreenSurface {
  readonly width: number
  readonly height: number
  readonly rem: number
  /** Read from right to left: the foot leads from the right. */
  readonly rtl?: boolean
  /** A finger presses here: what is pressed is at least 44 pixels. */
  readonly coarse?: boolean
}

/** What a layout may not be, because what is told does not fit it: no more than one column, thirds never side by side. */
export interface LayoutLimit {
  readonly columns?: 1
  readonly thirds?: 'stack'
}

export type ScreenColumns = 1 | 2 | 3

export interface ScreenLayout {
  /** How many columns the text has. */
  readonly columns: ScreenColumns
  /** One column because the surface is low and lies on its side: a phone turned over. */
  readonly low: boolean
  /** From 112.5rem across: larger margins and type. */
  readonly large: boolean
  /** The margin, in pixels. */
  readonly margin: number
  /** The room inside the margins, in pixels. */
  readonly room: number
  /** The one line of ways along the foot: how high it is, in pixels. */
  readonly ways: number
  /** What the ways leave: the page. */
  readonly page: { readonly width: number; readonly height: number }
  /** Thirds side by side under the cigar, or blocks one under the other. */
  readonly thirds: 'side' | 'stack'
}

export const SCREEN_RULES = RULES

const { answers: ANSWERS, words: WORDS, gap: GAP } = RULES.columns

/** The least room, in rem, that two columns need, that three need, and that thirds side by side need. */
export const COLUMN_ROOMS = Object.freeze({
  two: ANSWERS + GAP + WORDS,
  three: ANSWERS + GAP + ANSWERS + GAP + WORDS,
  thirds: 3 * ANSWERS + 2 * GAP,
})

/** How many columns a room holds. `room`: what is inside the margins, in rem. */
export function columnsFor(room: number): ScreenColumns {
  return room < COLUMN_ROOMS.two ? 1 : room < COLUMN_ROOMS.three ? 2 : 3
}

/** How a surface is laid: its columns, its margin, its ways. `limit`: what it may not be, because what is told does not fit it. */
export function screenLayout(surface: ScreenSurface, limit: LayoutLimit = {}): ScreenLayout {
  const { width, height, rem } = surface
  const across = width / rem
  const low = height / rem < RULES.shape.highLeast && width > height
  const large = !low && across >= RULES.shape.large
  // The room is what the columns' margin leaves: under 51.5rem across there is one column, whatever the one-column margin would leave.
  const more = large ? RULES.margin.large : RULES.margin.more
  const columns: ScreenColumns = low || limit.columns === 1 ? 1 : columnsFor(across - 2 * more)
  const margin = rem * (columns === 1 ? RULES.margin.one : more)
  const room = Math.max(0, width - 2 * margin)
  // The ways stop growing: at 200 percent text they are not twice the room.
  const ways = Math.max(RULES.ways.least, Math.min(rem * (low ? RULES.ways.low : RULES.ways.foot), RULES.ways.most))
  return {
    columns, low, large: large && columns > 1, margin, room, ways,
    page: { width, height: Math.max(0, height - ways) },
    thirds: columns > 1 && limit.thirds !== 'stack' && room / rem >= COLUMN_ROOMS.thirds ? 'side' : 'stack',
  }
}

/** The layouts a surface is tried in, in order: what the room allows, then thirds one under the other, then one column. The last always holds. */
export function layoutsFor(surface: ScreenSurface, thirds: boolean): ScreenLayout[] {
  const first = screenLayout(surface)
  const out = [first]
  if (thirds && first.thirds === 'side') out.push(screenLayout(surface, { thirds: 'stack' }))
  if (first.columns > 1) out.push(screenLayout(surface, { columns: 1 }))
  return out
}

/** How high the strip under the viewport is, in pixels: the key's, and under a finger what a press needs. */
export function stripOf(surface: ScreenSurface): number {
  const { viewport } = RULES
  if (!surface.coarse) return viewport.strip * surface.rem
  return Math.max(viewport.stripLeast, Math.min(viewport.stripCoarse * surface.rem, viewport.stripMost))
}

/**
 * How wide the two parts of the room are, in pixels. The room is cut in
 * twelve with the gap between, and the words have a whole number of those:
 * at most half, and of the cuts that keep both parts their least the one
 * nearest the words' measure (`measure`, in rem). With three columns the
 * answers run in two inside their part, so both parts are an even number of
 * the twelve. Where no cut keeps the leasts, the leasts win over the twelve:
 * the words have their least, or their measure where the room has it to give.
 */
export function columnWidths(layout: ScreenLayout, rem: number, measure: number): { readonly answers: number; readonly words: number; readonly gap: number } {
  const gap = GAP * rem
  if (layout.columns === 1) return { answers: layout.room, words: layout.room, gap }
  const least = columnTracks(layout.columns).answers * rem
  const cuts = RULES.columns.grid
  const part = (layout.room - (cuts - 1) * gap) / cuts
  const by = layout.columns === 3 ? 2 : 1
  let words = 0
  for (let count = by; count * 2 <= cuts; count += by) {
    const wide = count * part + (count - 1) * gap
    if (wide < WORDS * rem - 1e-6 || layout.room - gap - wide < least - 1e-6) continue
    // Of two as near, the wider.
    if (!words || Math.abs(wide - measure * rem) <= Math.abs(words - measure * rem)) words = wide
  }
  if (!words) words = Math.max(WORDS * rem, Math.min(measure * rem, (layout.room - gap) / 2, layout.room - gap - least))
  return { answers: Math.max(0, layout.room - gap - words), words, gap }
}

/** The least each column of a layout is wide, in rem: the answers', and the words'. One column is the room itself. */
export function columnLeasts(layout: ScreenLayout, rem: number): { readonly answers: number; readonly words: number } {
  if (layout.columns === 1) return { answers: layout.room / rem, words: layout.room / rem }
  return { answers: ANSWERS, words: WORDS }
}

/**
 * How the columns are cut, for the style: the answers' part and the words'
 * part of the room, in rem. With three, the answers run in two columns inside
 * their part.
 */
export function columnTracks(columns: ScreenColumns): { readonly answers: number; readonly words: number; readonly gap: number } {
  return { answers: columns === 3 ? ANSWERS + GAP + ANSWERS : ANSWERS, words: WORDS, gap: GAP }
}
