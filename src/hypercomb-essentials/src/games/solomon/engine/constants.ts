// games/solomon/engine/constants.ts
//
// EVERY TUNING NUMBER THE ROOM ENGINE USES. Pixels, pixels a second, pixels a
// second squared, seconds and points. Each constant is declared after what it
// derives from, and a derived value keeps the exact expression it has always
// had (`TILE * 0.7`, never a folded 22.4): the rooms replay bit for bit only
// while every number is the same double. `constants.spec.ts` holds every other
// engine file to the plain numbers 0, a half, 1 and 2.

import type { EnemyKind, ItemKind, SpellKind, WeaponKind } from '../rooms/room-format.js'

// ── the grid and the clock ─────────────────────────────────────────────────
export const TILE = 32
/** The fixed simulation step the shells' accumulators feed to `update()`. */
export const SIM_DT = 1 / 60

// ── the candle (life meter) ─────────────────────────────────────────────────
// Drains steadily; empty loses a life. A full wax drop restores LIFE_FULL, a half
// drop sets LIFE_HALF. What is left becomes the room's time bonus.
export const LIFE_FULL = 10000
export const LIFE_HALF = 5000
export const LIFE_DRAIN = 100
/** A full candle's seconds at the plain burn rate. */
export const CANDLE_SECONDS = LIFE_FULL / LIFE_DRAIN
/** Below this the candle reads as low (the HUD's warning). */
export const CANDLE_LOW = LIFE_FULL / 5
/** The classic rooms burn the candle at its plain rate. */
export const CLASSIC_CANDLE_BURN = 1
/** Lives a fresh game starts with. */
export const START_LIVES = 3

// ── the body ────────────────────────────────────────────────────────────────
/** Foes and projectiles fall at this. */
export const GRAVITY = 900
/** The hero falls lighter than everything else: the hang at the top of a hop
 *  is long enough to lay a stone underneath and land on it. */
export const PLAYER_GRAVITY = 660
export const MOVE_SPEED = 105
export const CROUCH_SPEED = 58
export const MAX_FALL = 560
export const PLAYER_W = TILE * 0.7
export const PLAYER_H = TILE
export const DUCK_H = TILE * 0.7
export const STEP_UP = TILE
/** Touchdown speed at or above which a landing reads as heavy (big dust). */
export const LAND_HEAVY_VY = 320

// ── the jump ────────────────────────────────────────────────────────────────
// The arc tops out near 2.25 tiles, the reach the stone puzzles are built
// around. Every grace window is at least four steps at SIM_DT.
export const JUMP_V = 306
export const FERN_BOOT_JUMP_SHARE = 1.3
/** Release while rising: vy is multiplied by this, once. */
export const JUMP_CUT = 0.45
/** Grace after walking off a ledge. */
export const COYOTE_TIME = 0.08
/** A press is remembered this long before landing. */
export const JUMP_BUFFER = 0.12
/** |vy| below this counts as the top of the arc. */
export const APEX_BAND = 40
/** Gravity multiplier at the top of the arc. */
export const APEX_GRAVITY = 0.55

// ── running ─────────────────────────────────────────────────────────────────
export const ACCEL_GROUND = 1500
export const DECEL_GROUND = 2000
/** Reversing against momentum. */
export const SKID_ACCEL = 2600
export const ACCEL_AIR = 1050
export const DECEL_AIR = 700
export const LAND_FLASH_T = 0.15
/** Speed above which the hero reads as running rather than standing. */
export const ANIM_WALK_MIN = 4
/** Speed above which a reversal reads as a skid. */
export const ANIM_SKID_MIN = 30

// ── the wand ────────────────────────────────────────────────────────────────
/** The glow after a cast. */
export const CAST_FLASH_T = 0.18
/** The glow after a shot. */
export const FIRE_FLASH_T = 0.12
/** E reaches a stele or a chest this far. */
export const INTERACT_REACH = TILE * 1.25
/** How long a revealed find pops. */
export const REVEAL_POP_T = 0.4
/** A cast this many cells (or fewer) from a sleeping secret hums. */
export const RESONANCE_CELLS = 2
/** The hum's ring when the cast is one cell away. */
export const RESONANCE_HOT_T = 0.6
/** The hum's ring when it is two cells away. */
export const RESONANCE_WARM_T = 0.35

// ── embers (the hero's shots) ───────────────────────────────────────────────
// At most MAX_AMMO embers by default; a tinder roll widens it up to SCROLL_CAP.
// The hero starts with none.
export const MAX_AMMO = 3
export const SCROLL_CAP = 8
export const FIRE_SPEED = 320
export const FIRE_R = 6
export const FIRE_COOLDOWN = 0.28
export const FIRE_LIFE = 1.6
/** Where an ember leaves, as a share of a tile above the feet: standing. */
export const FIRE_Y_RATIO = 0.5
/** The same, ducking. */
export const FIRE_DUCK_Y_RATIO = 0.3

// ── broken stones ───────────────────────────────────────────────────────────
/** A foe's shot breaks a stone. */
export const SMASH_SHOT_T = 0.16
/** A head bump breaks a cracked stone. */
export const SMASH_HEAD_T = 0.18
/** A head bump cracks a whole stone. */
export const SMASH_HEAD_SOFT_T = 0.1
/** A foe punches or flies through a stone. */
export const SMASH_PUNCH_T = 0.14
/** The imp's rest between punches. */
export const GOBLIN_SMASH_CD = 0.7

// ── falls and kills ─────────────────────────────────────────────────────────
/** A foe that falls this many tiles past where it left the ground dies landing. */
export const DROP_KILL_TILES = 1.6
export const DROP_KILL = TILE * DROP_KILL_TILES
/** How long a crushed foe stays flattened. */
export const SQUASH_CRUSH_T = 0.4
/** How long any other killed foe stays flattened. */
export const SQUASH_T = 0.3
/** The red flash when the hero is hurt or loses a life. */
export const HURT_FLASH_T = 0.5

// ── wisps (fairies) ─────────────────────────────────────────────────────────
export const FAIRIES_PER_LIFE = 10
/** A freed wisp drifts toward sleeping magic this fast: slow enough to follow on
 *  foot, fast enough that following costs only a little candle. */
export const FAIRY_DRIFT = 55
/** A wisp with nothing to seek bobs at this rate… */
export const FAIRY_PHASE_RATE = 3
/** …and this far. */
export const FAIRY_IDLE_BOB = 10
/** Her wander point orbits a little off the secret: across at this rate… */
export const FAIRY_ORBIT_X_RATE = 0.9
/** …this many tiles out… */
export const FAIRY_ORBIT_X = 1.4
/** …up and down at this rate… */
export const FAIRY_ORBIT_Y_RATE = 1.7
/** …this many tiles… */
export const FAIRY_ORBIT_Y = 0.9
/** …and lifted this many tiles above it. */
export const FAIRY_ORBIT_LIFT = 0.5
/** Half the box in which the hero catches a wisp. */
export const FAIRY_PICK_BOX = 12

// ── rifts (mirrors) ─────────────────────────────────────────────────────────
/** Seconds between spawns. */
export const MIRROR_INTERVAL = 2.4
/** A rift's first spawn comes sooner. */
export const MIRROR_FIRST_CD = MIRROR_INTERVAL * 0.6
/** Live spawned foes one rift sustains. */
export const MIRROR_CAP = 3
/** The rift glows this long before it spawns. */
export const MIRROR_TELEGRAPH = 0.9
/** A spawned echo fades after this long. */
export const DEMONHEAD_TTL = 7
export const SHOT_SPEED = 150
export const SHOT_LIFE = 3
/** A foe's shot leaves at this share of its height. */
export const SHOT_HEIGHT = 0.45
/** Half the box in which a foe's shot touches the hero. */
export const SHOT_BOX = 4

// ── foes ────────────────────────────────────────────────────────────────────
/** Each foe's body, its pace and what it scores. */
export const FOE_TUNING = {
  goblin:     { w: TILE * 0.72, h: TILE * 0.84, speed: 62, score: 150 },
  gargoil:    { w: TILE * 0.78, h: TILE * 0.82, speed: 44, score: 350 },
  dragon:     { w: TILE * 0.86, h: TILE * 0.78, speed: 40, score: 800 },
  saramandor: { w: TILE * 0.7,  h: TILE * 0.74, speed: 50, score: 300 },
  ghost:      { w: TILE * 0.74, h: TILE * 0.74, speed: 74, score: 450 },
  neul:       { w: TILE * 0.66, h: TILE * 0.66, speed: 58, score: 550 },
  sparkball:  { w: TILE * 0.58, h: TILE * 0.58, speed: 78, score: 600 },
  demonhead:  { w: TILE * 0.6,  h: TILE * 0.6,  speed: 86, score: 50 },
  panel:      { w: TILE * 0.9,  h: TILE * 0.9,  speed: 0,  score: 0 },
} as const satisfies Readonly<Record<EnemyKind, { readonly w: number; readonly h: number; readonly speed: number; readonly score: number }>>
/** A fresh foe waits this long before its first attack. */
export const FOE_FIRST_FIRE_CD = 1.2
/** The fizz's climb, as a share of its pace. */
export const SPARK_VY_RATIO = 0.6
/** A walker sees the hero only within this many pixels up or down. */
export const SIGHT_BAND = TILE * 1.5
/** A shooter fires only when the hero stands within this of its row. */
export const ROW_BAND = TILE * 1.2

// Every attack is shown before it lands (a windup the art draws from
// `telegraph`). All timers, no chance: the same inputs play out the same way.
export const GOBLIN_SIGHT = TILE * 6
export const GOBLIN_CHARGE_RANGE = TILE * 4
export const GOBLIN_WINDUP = 0.3
/** A locked-direction sprint: it runs off ledges, so it can be baited. */
export const GOBLIN_CHARGE_T = 0.9
export const GOBLIN_CHARGE_MULT = 1.6
export const GOBLIN_CHARGE_CD = 2.5
export const GOBLIN_PUNCH_WINDUP = 0.4
export const GOBLIN_PUNCH_RECOVER = 0.35
export const GOBLIN_RECOVER = 0.5
/** Stands and looks before turning at an edge. */
export const GARGOIL_SCAN_T = 0.6
export const GARGOIL_WINDUP = 0.45
export const GARGOIL_RECOVER = 0.4
export const GARGOIL_FIRE_CD = 2.2
export const DRAGON_WINDUP = 0.6
export const DRAGON_BURST_N = 3
export const DRAGON_BURST_GAP = 0.16
export const DRAGON_RECOVER = 0.8
export const DRAGON_FIRE_CD = 3.2
export const SARA_WINDUP = 0.3
/** Fires, then darts away. */
export const SARA_FLEE_T = 0.7
export const SARA_FLEE_MULT = 1.3
export const SARAMANDOR_FIRE_CD = 1.8
export const GHOST_HUNT_MULT = 1.5
export const GHOST_HUNT_RANGE = TILE * 7
/** Flying through a stone stuns it: walls buy time. */
export const GHOST_STUN_T = 0.35
export const GHOST_BOB_RATE = 0.05
export const GHOST_BOB = 8
export const NEUL_WAKE_RANGE = TILE * 6
/** It gives up aligning beyond this multiple of its waking range. */
export const NEUL_WAKE_MULT = 1.4
export const NEUL_SWOOP_RANGE = TILE * 5
/** It swoops once within this of the hero's height. */
export const NEUL_RISE_BAND = TILE * 0.6
export const NEUL_WINDUP = 0.5
export const NEUL_SWOOP_MULT = 2.2
export const NEUL_SWOOP_T = 1.0
export const NEUL_RISE_T = 0.8
export const NEUL_SWOOP_CD = 2.8
/** Its sideways pace while aligning, as a share of its pace. */
export const NEUL_DRIFT = 0.5
/** Its climb after a swoop, as a share of its pace. */
export const NEUL_RISE = 0.6
export const NEUL_BOB_RATE = 0.045
export const NEUL_BOB = 6
/** Every this many bounces the fizz charges up. */
export const SPARK_BOUNCES = 6
export const SPARK_WINDUP = 0.5
export const SPARK_SUPER_MULT = 1.6
export const SPARK_SUPER_T = 2.2
export const DHEAD_DRIFT_T = 1.4
export const DHEAD_WINDUP = 0.3
export const DHEAD_DART_T = 0.55
export const DHEAD_DART_MULT = 1.9
/** Its creep while winding up, as a share of its pace. */
export const DHEAD_WINDUP_SPEED = 0.4
export const DHEAD_BOB_RATE = 0.06
export const DHEAD_BOB = 14
/** Idle, then the PANEL_WINDUP before each shot. */
export const PANEL_FIRE_CD = 1.7
export const PANEL_WINDUP = 0.5

// ── the Hush (the close fight) ──────────────────────────────────────────────
/** Hits a fighter (and the fragile murk and echo) survives before it dies. The
 *  fizz and the watch glyph never spend guard. */
export const GUARD: Readonly<Partial<Record<EnemyKind, number>>> = { goblin: 2, gargoil: 2, dragon: 4, saramandor: 2, neul: 2, ghost: 1, demonhead: 1 }
/** A Hush opens within this centre-to-centre distance… */
export const HUSH_REACH = TILE * 2.25
/** …and this much height apart (grounded kinds only). */
export const HUSH_BAND = TILE * 1.5
/** Beyond this, distance starts counting toward parting… */
export const HUSH_BREAK = TILE * 3.25
/** …for this many seconds. */
export const HUSH_LINGER = 0.4
/** Seconds for the time lock to close. */
export const TEMPO_IN = 0.25
/** Seconds for it to open again. */
export const TEMPO_OUT = 0.4
/** The world's speed at full lock. */
export const WORLD_TEMPO = 0.25
/** The marked foe's and every shot's speed at full lock. */
export const FOE_TEMPO = 0.65
/** No new Hush opens for this long after a hurt or a stalemate. */
export const HUSH_REST = 1.2
/** An unresolved Hush ends in a stalemate after this long. */
export const HUSH_MAX = 12
/** Points for winning a Hush. */
export const DUEL_BONUS = 500
/** Candle a hurt costs instead of a life. */
export const HURT_SAND = 2500
/** No second hurt for this long. */
export const MERCY_T = 1.2
/** A hit that does not kill staggers the foe this long. */
export const STAGGER_T = 0.9
/** A well-timed parry staggers it this long. */
export const STAGGER_LONG = 1.4
/** A parry at or above this telegraph is well timed. */
export const WARD_PERFECT = 0.75
/** Points for a well-timed parry. */
export const PARRY_BONUS = 200
/** A hurt knocks the hero back this fast… */
export const KNOCK_VX = 200
/** …and up this fast. */
export const KNOCK_VY = 170
/** The sickle's reach ahead of the hero. */
export const STRIKE_REACH = TILE * 1.05
export const STRIKE_CD: Readonly<Record<WeaponKind, number>> = { sickle: 0.45, sling: 0.35 }
/** The sling disc's pace out and back. */
export const SLING_SPEED = 260
/** How far the disc flies before it turns back. */
export const SLING_RANGE = TILE * 3.5
/** The hero catches the disc within this many pixels. */
export const SLING_CATCH = 10
/** The disc touches a foe within this many pixels of its body. */
export const SLING_HIT_PAD = 4
export const SPELL_CD: Readonly<Record<SpellKind, number>> = { ward: 0.8, ember: 0.6, hold: 1.0 }
/** The parry window a ward opens. */
export const WARD_T = 0.3
/** Candle the ember sigil costs. */
export const EMBER_COST = 600
/** Candle the hold costs. */
export const HOLD_COST = 1500
/** The hold stops the world this long… */
export const HOLD_STILL = 2.5
/** …and the marked foe this much longer. */
export const HOLD_FOE = 1.4

// ── points ──────────────────────────────────────────────────────────────────
/** What each pickup scores. A level's own `value` wins for a jewel or a
 *  treasure; these are the defaults when it has none. `princess` is the
 *  saved word for the Keeper. */
export const ITEM_SCORE: Readonly<Record<ItemKind, number>> = {
  key: 750, jewel: 400, treasure: 1500, bell: 150, jar: 150, superjar: 400, scroll: 150,
  hourglass: 450, hourglassHalf: 150, fairy: 0, life: 900, seal: 800, zodiac: 3500, wings: 600,
  pageTime: 2000, pageSpace: 2000, princess: 7500, stele: 0, chest: 0, barrier: 0,
}
/** Points for walking through the open door. */
export const DOOR_BONUS = 750

/** A room's fingerprint prints its hash in hexadecimal. Saved keys are
 *  spelled with it, so it never changes. */
export const FINGERPRINT_RADIX = 16

// ── what a saved room may hold ──────────────────────────────────────────────
// The bounds `restoreState` checks a save against. A save outside them is
// refused whole. They are read bounds: never narrow one.
/** The largest score, candle or count a save may carry. */
export const SNAPSHOT_MAX = 1e9
/** A saved stone change is [index, as authored, as it is now]. */
export const SNAPSHOT_TERRAIN_ENTRY = 3
export const SNAPSHOT_LIVES_MAX = 9999
export const SNAPSHOT_COUNT_MAX = 1e6
export const SNAPSHOT_SPEED_MAX = 4096
export const SNAPSHOT_FIREBALL_CAP = 256
export const SNAPSHOT_SHOT_CAP = 512
export const SNAPSHOT_PROJECTILE_LIFE_MAX = 60
/** A pickup's reveal pop and a foe's guard stay at or under this. */
export const SNAPSHOT_REVEAL_MAX = 10
export const SNAPSHOT_GUARD_MAX = 10
/** Tiles a wisp or a projectile may stray outside the room. */
export const SNAPSHOT_FREE_MARGIN = 4
/** Tiles a foe may have fallen below the room. */
export const SNAPSHOT_FOE_DROP_MARGIN = 3
