// celebration/celebration-view-state.ts
//
// WHAT THE VIEW IS OPENED ON, worked out from what was pressed.
//
// Pure: no DOM, no network, no storage, no IoC.

export const CELEBRATION_VIEW_OWNER = 'celebration-view'
/** How old a stamped press may be and still be the press that just happened: older is the bus replaying it. */
export const CELEBRATION_FRESH_MS = 5_000

export const celebrationFresh = (at: unknown, now: number): boolean =>
  typeof at === 'number' && Number.isFinite(at) && Math.abs(now - at) <= CELEBRATION_FRESH_MS

const names = (segments: Iterable<unknown>): string[] => [...segments].map(part => String(part ?? '').trim()).filter(Boolean)

/** The tile the word opens: the one selected tile when exactly one is selected, else the place stood in. */
export function celebrationTarget(selected: Iterable<string>, here: readonly string[]): string[] {
  const place = names(here), chosen = names(selected)
  return chosen.length === 1 ? [...place, chosen[0]!] : place
}

/** The address of the place, as a visitor's line reads it. */
export const celebrationAddress = (segments: readonly string[]): string => `/${segments.join('/')}`
