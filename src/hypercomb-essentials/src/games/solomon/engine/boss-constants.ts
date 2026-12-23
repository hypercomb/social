// games/solomon/engine/boss-constants.ts
//
// The numbers the Tower's bosses use, named once. Each number is declared
// after what it derives from. Sizes are in room pixels, times in seconds,
// speeds in pixels a second.

import { GRAVITY, MAX_FALL, MOVE_SPEED, TILE } from './constants.js'

// ── every boss ──────────────────────────────────────────────────────────────
/** What each verb takes off: an ember on the open weak spot, a stone laid into it, a drop. */
export const BOSS_EMBER_HIT = 1
export const BOSS_CRUSH_HIT = 2
export const BOSS_DROP_HIT = 3
/** A fall of at least this many tiles, once every stone under it is gone, is a drop. */
export const BOSS_DROP_TILES = 2
export const BOSS_DROP_FALL = TILE * BOSS_DROP_TILES
/** After a hit it cannot be hurt this long, and flashes. */
export const BOSS_MERCY_S = 1.0
/** At half its hits its cycle runs at this share of its length. */
export const BOSS_PHASE2_RATE = 0.8
/** A boss falls as the foes do. */
export const BOSS_GRAVITY = GRAVITY
export const BOSS_MAX_FALL = MAX_FALL
/** After a drop it lies where it fell this long, then climbs back home and its stones come back. */
export const BOSS_REST_S = 3
/** After a ward takes its blow, its body cannot hurt her for this long. */
export const BOSS_SPARE_S = 1.0
/** Half the box of a coal, a spark or a feather. */
export const BOSS_BOLT_HALF = TILE * 0.2
/** A bolt runs out after this long whatever it meets. */
export const BOSS_BOLT_LIFE = 3

// ── Old Taproot (Root Cellars) ──────────────────────────────────────────────
export const TAPROOT_W = TILE * 2
export const TAPROOT_H = TILE * 2
/** It walks toward her at this share of her pace. */
export const TAPROOT_SPEED = MOVE_SPEED * 0.7
/** It walks this long before it plants itself… */
export const TAPROOT_WALK_S = 4.0
/** …its legs dig in this long… */
export const TAPROOT_PLANT_S = 0.6
/** …then root stones sprout toward her, one this often… */
export const TAPROOT_SPROUT_GAP_S = 0.25
/** …this many (more at half its hits)… */
export const TAPROOT_SPROUTS = 3
export const TAPROOT_SPROUTS_PHASE2 = 4
/** …and its crown lifts this long, the heart-knot open. */
export const TAPROOT_OPEN_S = 1.5

// ── Mother Kiln (Kiln Halls) ────────────────────────────────────────────────
export const KILN_MOTHER_W = TILE * 2
export const KILN_MOTHER_H = TILE * 3
/** She swells this long before each breath out (less at half her hits)… */
export const KILN_MOTHER_INHALE_S = 0.8
export const KILN_MOTHER_INHALE_PHASE2_S = 0.6
/** …and breathes out this many coals, this far apart… */
export const KILN_MOTHER_COALS = 3
export const KILN_MOTHER_COAL_GAP_S = 0.3
/** …that roll along the floor this fast, falling off ledges. */
export const KILN_MOTHER_COAL_SPEED = TILE * 4
/** After this many breaths (fewer at half her hits) she vents… */
export const KILN_MOTHER_EXHALES = 3
export const KILN_MOTHER_EXHALES_PHASE2 = 2
/** …her chimney rattling this long… */
export const KILN_MOTHER_VENT_S = 1.0
/** …then her door hangs open this long. */
export const KILN_MOTHER_OPEN_S = 2.0

// ── Saltjaw (Tide Galleries) ────────────────────────────────────────────────
export const SALTJAW_W = TILE * 2
export const SALTJAW_H = TILE * 2
/** Under the water it fixes on her this long (bubbles, eye stalks pointing)… */
export const SALTJAW_AIM_S = 0.5
/** …swims at her this fast (faster at half its hits), for at most this long… */
export const SALTJAW_SWIM = MOVE_SPEED * 1.4
export const SALTJAW_SWIM_PHASE2 = MOVE_SPEED * 1.6
export const SALTJAW_SWIM_S = 2.0
/** …then hangs in the water this long. */
export const SALTJAW_HANG_S = 1.0
/** Stranded on its shelf it hides in its jar this long, then peeks out this long. */
export const SALTJAW_HIDE_S = 2.0
export const SALTJAW_PEEK_S = 1.5
/** Sitting in shallow water it raises a claw this long when she comes this close, then snaps. */
export const SALTJAW_SNAP_S = 0.4
export const SALTJAW_SNAP_REACH = TILE
/** It rests its claw this long after a snap. */
export const SALTJAW_SNAP_REST_S = 1.0
/** Close enough to a spot to call it reached. */
export const SALTJAW_ARRIVE = TILE * 0.125

// ── the Mainspring (Clock Loft) ─────────────────────────────────────────────
export const MAINSPRING_W = TILE * 1.5
export const MAINSPRING_H = TILE * 2
/** Its dial hand sweeps once round this long before each hop (less at half its hits)… */
export const MAINSPRING_SWEEP_S = 3.0
export const MAINSPRING_SWEEP_PHASE2_S = 2.2
/** …taking aim at where she stood this long before the hop. */
export const MAINSPRING_AIM_LAG_S = 0.5
/** A hop reaches at most this many tiles along and this many up. */
export const MAINSPRING_HOP_TILES = 3
export const MAINSPRING_HOP_REACH = TILE * MAINSPRING_HOP_TILES
export const MAINSPRING_HOP_HIGH_TILES = 2
export const MAINSPRING_HOP_VY = Math.sqrt(2 * BOSS_GRAVITY * TILE * MAINSPRING_HOP_HIGH_TILES)
export const MAINSPRING_HOP_TIME = 2 * MAINSPRING_HOP_VY / BOSS_GRAVITY
/** Each landing sends two sparks running this far along the floor, this fast. */
export const MAINSPRING_SPARK_TILES = 3
export const MAINSPRING_SPARK_SPEED = TILE * 6
export const MAINSPRING_SPARK_LIFE = TILE * MAINSPRING_SPARK_TILES / MAINSPRING_SPARK_SPEED
/** After this many hops it hops home and unwinds this long, its key open. */
export const MAINSPRING_HOPS = 3
export const MAINSPRING_UNWIND_S = 2.0
/** At half its hits each landing shrinks her lantern to this many tiles for this long. */
export const MAINSPRING_DIM_TILES = 2
export const MAINSPRING_DIM_S = 2
/** Close enough to home to call it there. */
export const MAINSPRING_HOME_NEAR = TILE * 0.125

// ── the Weathercock (Lantern Crown) ─────────────────────────────────────────
export const WEATHERCOCK_W = TILE * 2
export const WEATHERCOCK_H = TILE * 2
/** It creaks round this long before each gust… */
export const WEATHERCOCK_TURN_S = 0.8
/** …which blows this long, this hard (harder at half its hits)… */
export const WEATHERCOCK_GUST_S = 3.0
export const WEATHERCOCK_WIND = TILE * 1.5
export const WEATHERCOCK_WIND_PHASE2 = TILE * 2.0
/** …while it sheds this many tin feathers, this far apart, sailing this fast… */
export const WEATHERCOCK_FEATHERS = 2
export const WEATHERCOCK_FEATHER_GAP_S = 1.0
export const WEATHERCOCK_FEATHER_SPEED = TILE * 3
/** …at head height: a feather passes over her when she ducks. */
export const WEATHERCOCK_FEATHER_LIFT = TILE * 0.15
export const WEATHERCOCK_FEATHER_HALF = TILE * 0.08
/** Then it crows this long, its comb open. */
export const WEATHERCOCK_CROW_S = 1.5
/** Every this many cycles it comes down and struts along the floor this many tiles… */
export const WEATHERCOCK_STRUT_EVERY = 3
export const WEATHERCOCK_STRUT_TILES = 4
export const WEATHERCOCK_STRUT_SPEED = MOVE_SPEED * 1.0
/** …flying down and back up this fast, its wings spread this long before it rises. */
export const WEATHERCOCK_FLY_SPEED = TILE * 4
export const WEATHERCOCK_RISE_S = 1.0
