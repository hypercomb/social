// revolucionstyle.com/decor/scene/pages/screen/screen-highlight.ts
//
// WHAT IS HIGHLIGHTED (jwize 2026-12-24: "have a viewport at the top and it
// closeups which ever item is hovered or highlighted ... like a magnifier";
// "You can highlight each aspect in the top viewport"; journal-screen.md,
// the ruling of that day, points 40 to 46). One small state, worked out with
// no page in sight: the viewport shows what it says, and the line it names
// carries the gilt line.
//
//   A THING IS HIGHLIGHTED BY a pointer resting on its line for 120 ms, by
//   the keyboard's focus coming to its line, by a tap on its line, or by a
//   step made in the viewport (its key, a sideways swipe, the arrow keys).
//
//   NOTHING IS HIGHLIGHTED AGAIN when the pointer leaves the list, at
//   Escape, at a tap on the highlighted line, at a tap off the lines, or at
//   a step back from the first. The viewport then shows the whole cigar.
//
//   SCROLLING ALONE CHANGES NOTHING. A pointer crossing the list changes
//   nothing, quickly or slowly: it has to REST, which is to lie still for
//   120 ms. One that is still travelling (`fresh`) starts its rest again,
//   so the way from a low line up to the viewport arrives with that line
//   still highlighted.
//
//   THE NEWEST HAND WINS. What the keyboard, a tap or a step named is HELD;
//   what a resting pointer names lies over that until the pointer leaves, and
//   is forgotten the moment another hand names something.
//
//   OPENED TO THE WHOLE SURFACE, the steps are all of the entry: the whole
//   of it first, the person's own words last. It opens on a step that is
//   named, any of them, or on what is highlighted; a line that is part of a
//   larger step (a third's own answer) opens on that step. Left again, what
//   is held stays if it has a line on the page. What was only a resting
//   pointer's (`lent`) is given back: nothing is held for it afterwards.
//
//   WHILE A PICKER IS OPEN OVER IT, the line it chooses for is the one
//   highlighted, whatever else was, and nothing opens.
//
// ONE WAY IN AND ONE WAY OUT: every event comes through `highlightNext`, and
// what it leaves highlighted is read with `highlighted`. An event that changes
// nothing answers the very state it was given.
//
// Pure.

import RULES from './screen-rules.json'

/** The steps a highlight moves among. */
export interface HighlightOrder {
  /** Those with a line on the page, in the order they are read. */
  readonly lines: readonly string[]
  /** Every step of the entry in the order it is read: the whole of it first. */
  readonly all: readonly string[]
  /** A line that is part of a larger step (a third's own answer): the step it is part of. */
  readonly part?: Readonly<Record<string, string>>
}

export interface Highlight {
  /** Named by the keyboard, a tap or a step; null, nothing. */
  readonly held: string | null
  /** Named by a pointer that rested; null, none does. */
  readonly hover: string | null
  /** A pointer has come to this line, or left the list (`key` null), and has not rested yet. */
  readonly coming: { readonly key: string | null; readonly since: number } | null
  /** The line a picker is open for. */
  readonly picker: string | null
  /** The viewport is opened to the whole surface. */
  readonly opened: boolean
  /** What the opened viewport took from a pointer that only rested: left again, it is not held. */
  readonly lent?: string | null
}

export type HighlightEvent =
  /** A pointer moved onto a line, or off the list (`key` null). `fresh`: it is still travelling, so its rest starts again. */
  | { readonly type: 'point'; readonly key: string | null; readonly time: number; readonly fresh?: boolean }
  /** Time passed: a pointer that has been where it is long enough has rested. */
  | { readonly type: 'rest'; readonly time: number }
  /** The keyboard's focus came to a line. */
  | { readonly type: 'focus'; readonly key: string }
  /** A line was tapped, or the page off every line (`key` null). `stays`: a tap on the highlighted line does not give it up (the entry being written; the keyboard's press on the line it stands on). */
  | { readonly type: 'tap'; readonly key: string | null; readonly stays?: boolean }
  /** A step in the viewport: its key, a swipe, an arrow. */
  | { readonly type: 'step'; readonly by: -1 | 1 }
  /** To an end of the steps. */
  | { readonly type: 'end'; readonly which: 'first' | 'last' }
  /** Whoever holds the screen names a step; null, nothing. */
  | { readonly type: 'go'; readonly key: string | null }
  | { readonly type: 'moved' }
  /** The viewport is opened to the whole surface: on a step (`key`), or on what is highlighted. */
  | { readonly type: 'open'; readonly key?: string }
  | { readonly type: 'leave' }
  /** The surface crossed a column threshold. */
  | { readonly type: 'resize' }
  /** A picker opened for a line, or closed (`key` null). */
  | { readonly type: 'picker'; readonly key: string | null }
  | { readonly type: 'escape' }
  /** The entry was told again: what is gone is let go. */
  | { readonly type: 'drawn' }

/** How long a pointer rests on a line before it is highlighted, in milliseconds. */
export const HIGHLIGHT_REST: number = RULES.highlight.rest

export const NO_HIGHLIGHT: Highlight = Object.freeze({ held: null, hover: null, coming: null, picker: null, opened: false, lent: null })

/** What is highlighted: the step's key; null, nothing, and the whole cigar is shown. */
export function highlighted(state: Highlight): string | null {
  if (state.picker !== null) return state.picker
  if (state.opened) return state.held
  return state.hover ?? state.held
}

/** How the state is highlighted: for the line's mark to say whose hand it was. */
export function highlightedBy(state: Highlight): 'picker' | 'pointer' | 'held' | null {
  if (state.picker !== null) return 'picker'
  if (!state.opened && state.hover !== null) return 'pointer'
  return state.held === null ? null : 'held'
}

const same = (a: Highlight, b: Highlight): boolean =>
  a.held === b.held && a.hover === b.hover && a.picker === b.picker && a.opened === b.opened && (a.lent ?? null) === (b.lent ?? null)
  && (a.coming === b.coming || (!!a.coming && !!b.coming && a.coming.key === b.coming.key && a.coming.since === b.coming.since))

/** The one way in: a hand names a step. */
const take = (state: Highlight, key: string | null): Highlight => ({ ...state, held: key, hover: null, coming: null })
/** The one way out: nothing is highlighted. */
const give = (state: Highlight): Highlight => take(state, null)

/** The steps the state moves among now, the whole of it first where it is opened. */
const among = (state: Highlight, order: HighlightOrder): readonly string[] => state.opened ? order.all : order.lines

/** The step a key stands for in the opened viewport: itself, or the step it is part of; null where it is neither. */
const stepOf = (key: string | null, order: HighlightOrder): string | null =>
  key === null ? null : order.all.includes(key) ? key : order.part?.[key] ?? null

function stepped(state: Highlight, by: -1 | 1, order: HighlightOrder): Highlight {
  const steps = among(state, order)
  if (!steps.length) return state
  const now = highlighted(state)
  if (state.opened) {
    // The whole of it is the first step, and is nothing held.
    const at = Math.max(0, now === null ? 0 : steps.indexOf(now))
    const to = Math.max(0, Math.min(steps.length - 1, at + by))
    return take(state, to === 0 ? null : steps[to]!)
  }
  const at = now === null ? -1 : steps.indexOf(now)
  const to = Math.min(steps.length - 1, at + by)
  // A step back from the first, or with nothing highlighted, is the whole cigar.
  return to < 0 ? give(state) : take(state, steps[to]!)
}

/** The state after an event. An event that changes nothing answers `state` itself. */
export function highlightNext(state: Highlight, event: HighlightEvent, order: HighlightOrder): Highlight {
  const next = after(state, event, order)
  return same(state, next) ? state : next
}

function after(state: Highlight, event: HighlightEvent, order: HighlightOrder): Highlight {
  switch (event.type) {
    case 'point': {
      // Under an opened viewport or a picker the page is out of reach.
      if (state.opened || state.picker !== null) return state
      const key = event.key !== null && order.lines.includes(event.key) ? event.key : null
      // Still coming to the same line: it goes on resting from when it came, or from now where it is still travelling.
      if (state.coming?.key === key) return event.fresh ? { ...state, coming: { key, since: event.time } } : state
      // Where it rested already, or back there before resting anywhere else.
      if (state.hover === key) return state.coming ? { ...state, coming: null } : state
      return { ...state, coming: { key, since: event.time } }
    }
    case 'rest': {
      const { coming } = state
      if (!coming || event.time - coming.since < HIGHLIGHT_REST) return state
      return { ...state, hover: coming.key, coming: null }
    }
    case 'focus':
      if (state.opened || state.picker !== null || !order.lines.includes(event.key)) return state
      return take(state, event.key)
    case 'tap': {
      if (state.opened || state.picker !== null) return state
      // Off every line: what a hand named is given up, as it is when a pointer leaves the list.
      if (event.key === null) return state.held === null ? state : give(state)
      if (!order.lines.includes(event.key)) return state
      // A tap on the line a hand already named gives it up; on any other, or on one a pointer only rests on, it names it.
      if (!event.stays && state.held === event.key && highlighted(state) === event.key) return give(state)
      return take(state, event.key)
    }
    // Under a picker the page is out of reach: no hand moves it.
    case 'step': return state.picker !== null ? state : stepped(state, event.by, order)
    case 'end': {
      const steps = among(state, order)
      if (!steps.length || state.picker !== null) return state
      if (event.which === 'first') return state.opened ? give(state) : take(state, steps[0]!)
      return take(state, steps[steps.length - 1]!)
    }
    case 'go': {
      if (event.key === null) return give(state)
      const key = state.opened ? stepOf(event.key, order) : event.key
      if (key === null || !among(state, order).includes(key)) return state
      // The whole of it is nothing held.
      return state.opened && key === order.all[0] ? give(state) : take(state, key)
    }
    // The page moved under a pointer that did not: what came under it was not pointed at.
    case 'moved': return state.coming ? { ...state, coming: null } : state
    case 'open': {
      // Under a picker nothing opens: the first press there closes only the picker.
      if (state.opened || state.picker !== null) return state
      if (event.key !== undefined) {
        // On a step that is named: any of them, a line or not. The whole of it is nothing held.
        const key = stepOf(event.key, order)
        if (key === null) return state
        return { ...take(state, key === order.all[0] ? null : key), opened: true, lent: null }
      }
      // On whatever a hand or a resting pointer highlighted, or on the whole cigar. What was only the pointer's is lent.
      const key = stepOf(state.hover ?? state.held, order)
      return { ...take(state, key), opened: true, lent: state.hover !== null ? key : null }
    }
    case 'leave': {
      if (!state.opened) return state
      const stays = state.held !== null && state.held !== (state.lent ?? null) && order.lines.includes(state.held)
      return { ...take(state, stays ? state.held : null), opened: false, lent: null }
    }
    // Where the pointer is means something else now.
    case 'resize': return state.hover === null && !state.coming ? state : { ...state, hover: null, coming: null }
    case 'picker':
      if (event.key !== null && !order.all.includes(event.key)) return state
      return { ...state, picker: event.key, hover: null, coming: null }
    case 'escape':
      // What a hand named is given up; a pointer only resting there is not what Escape is for.
      return state.held === null ? state : give(state)
    case 'drawn': {
      const steps = among(state, order)
      const kept = (key: string | null, within: readonly string[]): string | null => key !== null && within.includes(key) ? key : null
      const coming = state.coming && state.coming.key !== null && !order.lines.includes(state.coming.key) ? null : state.coming
      return { ...state, held: kept(state.held, steps), hover: kept(state.hover, order.lines), picker: kept(state.picker, order.all), lent: kept(state.lent ?? null, order.all), coming }
    }
  }
}

/** Every event leaves the state inside these: for proving it after any sequence. */
export function highlightSound(state: Highlight, order: HighlightOrder): boolean {
  const within = (key: string | null, steps: readonly string[]): boolean => key === null || steps.includes(key)
  return within(state.held, state.opened ? order.all : order.lines)
    && (!state.opened || state.held !== order.all[0])
    && within(state.hover, order.lines)
    && within(state.picker, order.all)
    && (!state.opened || (state.hover === null && state.coming === null))
    && ((state.lent ?? null) === null || (state.opened && order.all.includes(state.lent!)))
}
