// games/solomon/engine/rules-constants.ts
//
// The numbers the Tower's rules use, named once. Every one of them is read
// only in a Tower room (foeRules 'tower', or a room with Tower state), so the
// classic rooms never see them. Each is declared after what it derives from.

import { GRAVITY, SHOT_SPEED, TILE } from './constants.js'

// ── the room's own rules ────────────────────────────────────────────────────
/** Wisps that make a spare candle in the Tower (six wedges and the heart). */
export const WISPS_PER_LIFE_TOWER = 7
/** The most embers a tinder roll can widen the roll to in the Tower. */
export const TOWER_EMBER_CAP = 6

// ── the Tower's finds ───────────────────────────────────────────────────────
/** The star chart widens the dowsing hum to this many cells. */
export const STAR_CHART_RESONANCE_CELLS = 3
/** The sun dial stops the candle, and the moon dial slows the foes, this long. */
export const DIAL_SECONDS = 8
/** A charm wakes a dial briefly. A full dial always wins. */
export const KEY_MOON_SECONDS = 4
export const GEM_SUN_SECONDS = 3
/** Under the moon dial every foe moves at this share of its pace. */
export const MOON_DIAL_SHARE = 0.5

// ── water, where the hero meets it ──────────────────────────────────────────
/** A jump from the water reaches this share of its height's speed. */
export const WADE_JUMP_SHARE = 0.75
/** The candle burns this much faster while her head is under. */
export const HEAD_UNDER_BURN = 1.5

// ── R1 the imp ──────────────────────────────────────────────────────────────
/** It crouches this long before it hops up onto a single stone. */
export const IMP_HOP_CROUCH = 0.25
/** The hop lifts its feet this many tiles: clear over one stone. */
export const IMP_HOP_TILES = 1.25
export const IMP_HOP_V = Math.sqrt(2 * GRAVITY * TILE * IMP_HOP_TILES)
/** Turned back by a stack while chasing, it walks away this long before it may chase again. */
export const IMP_GIVE_UP_T = 1.5

// ── R2 the kiln face ────────────────────────────────────────────────────────
export const COAL_WINDUP = 0.5
export const COAL_CD = 2.6
/** The coal's arc tops out this many tiles over where it left… */
export const COAL_APEX_TILES = 1.5
/** …and comes down onto the kiln face's own floor this many tiles ahead. */
export const COAL_REACH_TILES = 3
/** A landed coal burns on the floor this long. */
export const COAL_BURN_T = 0.5
export const COAL_VY = Math.sqrt(2 * GRAVITY * TILE * COAL_APEX_TILES)
/** A coal that never lands is gone after this long. */
export const COAL_LIFE = 3

// ── R3 the slag tortoise ────────────────────────────────────────────────────
export const SLAG_WINDUP = 0.6
/** Balls rolled each time it rears up… */
export const SLAG_BALLS = 2
/** …this many seconds apart. */
export const SLAG_GAP = 1.0
export const SLAG_CD = 3.6
export const SLAG_SPEED = TILE * 3
/** A ball that has stopped against stone cools into a stone after this long. */
export const SLAG_COOL_T = 3
/** Half a ball's box. */
export const SLAG_HALF = TILE * 0.25
/** A ball that never stops is gone after this long. */
export const SLAG_LIFE = 12

// ── R4 the flint hare ───────────────────────────────────────────────────────
/** Seconds on the ground between hops. */
export const HARE_HOP_GAP = 0.35
/** Each hop's arc tops out this many tiles up… */
export const HARE_HOP_TILES = 0.5
export const HARE_HOP_VY = Math.sqrt(2 * GRAVITY * TILE * HARE_HOP_TILES)
/** …and carries it one tile along. */
export const HARE_HOP_VX = TILE / (2 * HARE_HOP_VY / GRAVITY)
/** Its feet thump this long before the spark runs. */
export const HARE_THUMP_WINDUP = 0.3
/** The spark runs this many tiles along the floor, then dies. */
export const HARE_SPARK_TILES = 3
export const HARE_SPARK_LIFE = TILE * HARE_SPARK_TILES / SHOT_SPEED
/** The spark runs this far above the floor. */
export const HARE_SPARK_LIFT = TILE * 0.2
/** Hops it bounds away after a thump. */
export const HARE_BOUND_HOPS = 2
export const HARE_CD = 2.0

// ── R5 the murk ─────────────────────────────────────────────────────────────
export const MURK_HUNT_MULT = 1.3
/** Its pace while it seeps through a stone, as a share. */
export const MURK_STONE_SHARE = 0.5

// ── R6 the dusk owlet ───────────────────────────────────────────────────────
/** It dives at where the hero stood this long ago (its windup). */
export const OWLET_AIM_DELAY = 0.4
/** It perches on the first stone it meets this long. */
export const OWLET_PERCH_T = 1.0
export const OWLET_DIVE_CD = 2.8

// ── R7 the fizz ─────────────────────────────────────────────────────────────
/** Each bounce leaves it this share of its speed. */
export const FIZZ_BOUNCE_SHARE = 0.88
/** After this many bounces its fuse is out. */
export const FIZZ_BOUNCES = 5
/** It sputters on the floor this long, then pops back at full speed. */
export const FIZZ_SPUTTER_T = 1.5

// ── R8 the echo ─────────────────────────────────────────────────────────────
/** It replays the hero's path from this many seconds ago… */
export const ECHO_DELAY = 2.0
/** …and fades after this long. */
export const ECHO_TTL = 6

// ── R9 the watch glyph ──────────────────────────────────────────────────────
/** Its eye opens this long… */
export const GLYPH_OPEN_T = 1.2
/** …in every this many seconds… */
export const GLYPH_CYCLE_T = 3.0
export const GLYPH_SHUT_T = GLYPH_CYCLE_T - GLYPH_OPEN_T
/** …and its lid lifts over this long before it is open. */
export const GLYPH_LID_T = 0.5

// ── R10 the rifts ───────────────────────────────────────────────────────────
/** A stone laid or lifted this many cells from an echo rift stirs it. */
export const RIFT_STIR_CELLS = 3
/** The rift's crack widens this long before an echo steps out. */
export const RIFT_OPEN_T = 0.9
export const RIFT_CD = 3
/** Echoes (or hares) out at once, at most. */
export const RIFT_CAP = 2
/** A warren lets a hare out this often while the hero is near… */
export const WARREN_INTERVAL = 3.5
/** …within this many tiles. */
export const WARREN_REACH = TILE * 6
/** The ears show this long before a hare pops up. */
export const WARREN_PEEK_T = 0.9
/** A stone laid on the hole seals it this long. */
export const WARREN_SEAL_T = 10
