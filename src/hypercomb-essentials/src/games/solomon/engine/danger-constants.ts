// games/solomon/engine/danger-constants.ts
//
// The numbers the Tower's dangers use, named once. Every danger keeps time on
// one common beat of a few seconds, so a room's danger repeats often and the
// solver's clock stays small. Each number is declared after what it derives from.

import { TILE } from './constants.js'

// ── the common beat ─────────────────────────────────────────────────────────
/** Every danger's cycle divides this many seconds (the draught's is exactly it). */
export const DANGER_PERIOD_S = 6
/** A clock this close to a mark has reached it: sixtieths of a second never add up exactly. */
export const DANGER_EPSILON = 1e-9

// ── roots (Root Cellars) ────────────────────────────────────────────────────
/** A lifted root stone's stub sprouts this long after it was lifted… */
export const ROOT_WARN_S = 3
/** …and is a whole stone again at this. */
export const ROOT_REGROW_S = 4

// ── crumble (Kiln Halls) ────────────────────────────────────────────────────
/** A crumbling stone holds this long after a body lands on it… */
export const CRUMBLE_HOLD_S = 1.0
/** …shaking from this far into the hold… */
export const CRUMBLE_SHAKE_S = 0.4
/** …then it is gone this long… */
export const CRUMBLE_GONE_S = 5
/** …and its outline shows for this long before it forms again. */
export const CRUMBLE_OUTLINE_S = 0.5

// ── water (Tide Galleries) ──────────────────────────────────────────────────
/** The tide rises one row this often… */
export const WATER_RISE_S = 6
/** …holds at its top this long… */
export const WATER_HOLD_S = 6
/** …drains one row this often… */
export const WATER_DRAIN_S = 3
/** …and holds low this long before it rises again. */
export const WATER_LOW_S = 6
/** The warning that the tide is about to turn comes this long before it does. */
export const WATER_WARN_S = 1
/** In the water a walker moves at this share of its pace. */
export const WATER_SLOW_SHARE = 0.6

// ── dark (Clock Loft) ───────────────────────────────────────────────────────
/** The lantern lights this many tiles around her… */
export const LIGHT_TILES = 3
/** …and a lit sconce this many around itself. */
export const SCONCE_LIGHT_TILES = 1.5

// ── draught (Lantern Crown) ─────────────────────────────────────────────────
/** Each gust's cycle: calm this long… */
export const GUST_CALM_S = 3
/** …the dust stirs this long… */
export const GUST_WARN_S = 1
/** …and the gust blows this long. */
export const GUST_BLOW_S = 2
export const GUST_PERIOD_S = GUST_CALM_S + GUST_WARN_S + GUST_BLOW_S
/** A gust pushes a body in the air this many tiles a second. */
export const GUST_TILES_S = 1.5
export const GUST_PX_S = GUST_TILES_S * TILE
