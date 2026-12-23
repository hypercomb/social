// games/bubble/engine/constants.ts
//
// EVERY NUMBER THE GAME PLAYS BY. World units: one tile is TILE units across;
// time is in seconds; speeds are units per second. A tuning number belongs
// here and nowhere else in the engine (constants.spec.ts checks every file
// it does not list as pending). A change of feel is a change here.

import type { BossKind, EnemyKind } from '../rounds/round-format.js'
import { FLOOR_ROW, HOLD_RANGE_MAX, JUMP_ROWS, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import type {
  CharmColour, CharmUnlockRow, Difficulty, DifficultyRow, DrawnPowerUp, ItemFamily, KeepsakeTrigger, LuckySecret, PassiveKind, PerkKind,
  ProjectileKind, SkillKind, TreatKind,
} from './types.js'

// ── the screen ───────────────────────────────────────────────────────────
export const TILE = 16
export const WORLD_WIDTH = ROUND_COLUMNS * TILE          // 512
export const WORLD_HEIGHT = ROUND_ROWS * TILE            // 416
/** The score bar drawn above the playfield. */
export const HUD_HEIGHT = 32
export const SCREEN_WIDTH = WORLD_WIDTH                  // 512
export const SCREEN_HEIGHT = WORLD_HEIGHT + HUD_HEIGHT   // 448
/** One fixed simulation step. The shell runs as many as real time asks for. */
export const STEP = 1 / 60

// ── bodies and gravity ───────────────────────────────────────────────────
export const GRAVITY = 1000
export const MAX_FALL_SPEED = 210
export const PLAYER_WIDTH = 22
export const PLAYER_HEIGHT = 26
export const ENEMY_WIDTH = 24
export const ENEMY_HEIGHT = 24
/** A foot must overlap a block by more than this to stand on it (no ledge-corner snagging). */
export const FOOT_INSET = 3

// ── the bee ──────────────────────────────────────────────────────────────
export const WALK_SPEED = 84
/** Jump speed: the apex is 76 units, so a ledge four rows up is reachable and five is not. */
export const JUMP_SPEED = 390
/** After walking off an edge a jump is still allowed for this long. */
export const COYOTE_TIME = 0.08
/** A jump pressed this long before landing still happens on landing. */
export const JUMP_BUFFER = 0.1
export const BLOW_COOLDOWN = 0.28
/** A blow pressed during the cooldown fires when it ends, if it was this recent. */
export const BLOW_BUFFER = 0.12
export const BLOW_POSE_TIME = 0.16
/** Landing on a floating bubble with jump held bounces at this speed. */
export const BUBBLE_BOUNCE_SPEED = 380
export const START_LIVES = 3
export const MAX_LIVES = 9
/** Bodies must overlap by more than this on every side to touch (forgiving hits). */
export const HIT_INSET = 4
export const DEATH_TIME = 1.6
export const RESPAWN_INVULNERABLE = 2.5
/** The first extra bee comes at this score, then one at each multiple of EXTRA_LIFE_EVERY above it. */
export const EXTRA_LIFE_FIRST = 30000
export const EXTRA_LIFE_EVERY = 100000
/** How high a carried bee's bubble arcs on its way to the next round. */
export const CARRY_ARC = 24
/** The word whose letters, all collected, give an extra bee. */
export const LETTER_WORD = 'HONEY'

// ── running, the high jump, flying, gliding ──────────────────────────────
/** The shoe: a running bee goes this much faster, 134.4 a second (181.4 with
 *  nectar too): under 3.1 units a step, far under a tile, so nothing tunnels. */
export const RUN_SPEED_FACTOR = 1.6
/** A jump held no longer than this rises exactly like a tap: holds of 1 to 7
 *  steps all peak at the tap's 72.83 units. */
export const HIGH_JUMP_DELAY = 0.11
/** ...after it, while jump is still held and the bee still rising, the lift lasts this long. */
export const HIGH_JUMP_TIME = 0.3
/** Gravity during the lift. A full hold rises 102.58 units (6.4 rows) and is
 *  1.133 s in the air; a hold of 8 steps rises 75.06, of 10 steps 79.33. */
export const HIGH_JUMP_GRAVITY = GRAVITY / 2
/** More than a full held jump rises (102.58): 6.5 rows, 104 units. */
export const HIGH_JUMP_RISE = TILE * 6.5
/** Wings: a bee holding jump in the air climbs at this speed. */
export const FLY_SPEED = 90
/** How fast a flight turns the bee's way toward the climb (units a second,
 *  each second): a full-speed fall turns upward in 0.3 s. */
export const FLY_LIFT = GRAVITY

// ── the wing bar ─────────────────────────────────────────────────────────
/** Flight reach in open air, with five times the previous twelve-row tank. */
export const WING_CLIMB_ROWS = JUMP_ROWS * 3 * 5
/** Seconds of powered flight in a new Wings I tank. */
export const WING_TIME = WING_CLIMB_ROWS * TILE / FLY_SPEED
/** Umbrella: a gliding bee falls no faster than this (52.5). */
export const GLIDE_FALL_SPEED = MAX_FALL_SPEED / 4

// ── trampolines ──────────────────────────────────────────────────────────
/** A bee landing on a trampoline leaves at this speed and rises 104.25 units
 *  (6 rows cleared, not 7). */
export const TRAMPOLINE_SPEED = 465
/** ...and at this one with jump held: 136.06 units (8 rows cleared, not 9). */
export const TRAMPOLINE_HELD_SPEED = 530

// ── power-ups ────────────────────────────────────────────────────────────
export const NECTAR_SPEED_FACTOR = 1.35
export const CLOVER_RANGE_FACTOR = 1.5
export const MINT_COOLDOWN_FACTOR = 0.55
/** Thistle: the angle between the bubbles of its fan (radians, about 17 degrees). */
export const THISTLE_FAN_ANGLE = 0.3
/** Rose: a treat this near a bee (centre to centre) drifts to it at ROSE_PULL_SPEED. */
export const ROSE_REACH = TILE * 6
export const ROSE_PULL_SPEED = WALK_SPEED / 2
/** The options' bubble distance, a factor on the plain shot: half to double, in tenths. */
export const SHOT_DISTANCE_MIN = 0.5
export const SHOT_DISTANCE_MAX = 2
export const SHOT_DISTANCE_STEP = 0.1

// ── shot range ───────────────────────────────────────────────────────────
/** The shot ranges a bee switches between in play: Normal, Medium, Long. */
export const RANGE_STOPS = 3
/** Each range's factor on the plain shot. Normal is 1, the plain shot exactly
 *  (about four tiles); Long is the old slider's far end, SHOT_DISTANCE_MAX
 *  (2, about eight tiles); Medium is halfway (1.5, about six). */
export const RANGE_STOP_OF: readonly number[] = Object.freeze([1, (1 + SHOT_DISTANCE_MAX) / 2, SHOT_DISTANCE_MAX])
export const REED_LONG_STEP = 0.5
/** The Long stop by the reed's stage: 2, 2.5, 3 plain shots. Normal and Medium never change. */
export const REED_LONG_OF: readonly number[] = Object.freeze([
  RANGE_STOP_OF[2], RANGE_STOP_OF[2], RANGE_STOP_OF[2] + REED_LONG_STEP, RANGE_STOP_OF[2] + 2 * REED_LONG_STEP,
])
export const WAX_SHIELD_TIME = 8
/** A pest a bee beats with its wax shield up lands as the treat this many
 *  rungs higher on the treat ladder than its place in the chain gives, the
 *  top rung at most: a lone pest drops a honeycomb (1000), not a berry (500). */
export const WAX_SHIELD_TREAT_STEPS = 2
/** ...and this share of those pests also drops a power-up (one in four),
 *  drawn by POWER_UP_WEIGHTS but never another wax shield. */
export const WAX_SHIELD_ITEM_SHARE = 1 / 4
/** A dandelion carries the bees this many rounds ahead (never past the boss). */
export const WARP_ROUNDS = 3
export const POWER_UP_DELAY = 6
/** A normal round grows its power-up this often: nineteen rounds in twenty,
 *  so a round without one is odd (§1.179). */
export const POWER_UP_CHANCE = 0.95
/** Every prize waits this much longer before it vanishes than it did before
 *  wave 3 (the owner: "stay slightly longer"): a quarter. */
export const PRIZE_LIFE_FACTOR = 1.25
export const POWER_UP_LIFE = 12 * PRIZE_LIFE_FACTOR   // 15 s

// ── the reed pipe ────────────────────────────────────────────────────────
/** Seconds of play before a dealt reed pipe grows: half the power-up's wait. */
export const REED_DELAY = POWER_UP_DELAY / 2
/** Seconds a grown reed pipe waits to be taken; it blinks its last ITEM_BLINK. */
export const REED_LIFE = POWER_UP_LIFE * 2
export const POWER_UP_SCORE = 200
/** How often each power-up the round's draw grows comes, relative to the others. */
export const POWER_UP_WEIGHTS: Readonly<Record<DrawnPowerUp, number>> = Object.freeze({
  nectar: 3,
  clover: 3,
  mint: 3,
  'wax-shield': 2,
  'thunder-flower': 2,
  dandelion: 1,
  shoe: 2,
  wings: 1,
  umbrella: 2,
  thistle: 2,
  rose: 2,
  /** The strike items of §1.182: the swarm call is rare. */
  'swarm-call': 1,
  'pollen-burst': 2,
})
/** The power-ups the round's draw grows, in POWER_UP_WEIGHTS' order. */
export const POWER_UP_KINDS: readonly DrawnPowerUp[] = Object.freeze(Object.keys(POWER_UP_WEIGHTS) as DrawnPowerUp[])
/** Each drawn power-up's family (§1.180): what it changes. */
export const ITEM_FAMILY: Readonly<Record<DrawnPowerUp, ItemFamily>> = Object.freeze({
  nectar: 'speed',
  clover: 'weapon',
  mint: 'weapon',
  'wax-shield': 'strike',
  'thunder-flower': 'strike',
  dandelion: 'strike',
  shoe: 'speed',
  wings: 'mobility',
  umbrella: 'mobility',
  thistle: 'weapon',
  rose: 'weapon',
  'swarm-call': 'strike',
  'pollen-burst': 'strike',
})
/** How often each family is drawn, among the three the last round did not grow (§1.181). */
export const FAMILY_WEIGHTS: Readonly<Record<ItemFamily, number>> = Object.freeze({ weapon: 3, speed: 2, mobility: 2, strike: 2 })
/** Seconds the swarm call's swarm takes to sweep the screen. */
export const SWARM_SWEEP = 1.2
/** Hits a wandering boss on screen takes from one swarm. */
export const SWARM_BOSS_SOAK = 3
/** Pollen shots a pollen burst sends out, one each compass point. */
export const POLLEN_SHOTS = 8
/** A power-up grows on the farthest from the bees of this many resting spots drawn at random. */
export const POWER_UP_SPOT_DRAWS = 6
/** The thunder flower sends this many sparks out in a ring. */
export const THUNDER_SPARKS = 8

// ── perk stages ──────────────────────────────────────────────────────────
// Each table is indexed by stage. Index 0: not held, or switched off; index 1
// is the plain perk's constant, the same binding.
/** The top stage a perk climbs to in one round. Stage 1 is the plain perk,
 *  kept until a life is lost; stages 2 and 3 last only for the round they
 *  were gained in. */
export const PERK_STAGES = 3
/** Clover's shot reach by stage. Each stage adds what the first adds, half a
 *  plain shot: 1.5, 2, 2.5. Times the bubble-distance setting. */
export const CLOVER_RANGE_OF: readonly number[] = Object.freeze([
  1, CLOVER_RANGE_FACTOR, 2 * CLOVER_RANGE_FACTOR - 1, 3 * CLOVER_RANGE_FACTOR - 2,
])
/** Mint's blow cooldown factor by stage. Each stage takes off the same share
 *  again: 0.55, 0.408, 0.3025, so BLOW_COOLDOWN 0.28 s becomes 0.154, 0.114
 *  and 0.085 s (10, 7 and 6 steps). From stage 2 a held blow repeats at this pace. */
export const MINT_COOLDOWN_OF: readonly number[] = Object.freeze([
  1, MINT_COOLDOWN_FACTOR, MINT_COOLDOWN_FACTOR * Math.sqrt(MINT_COOLDOWN_FACTOR), MINT_COOLDOWN_FACTOR * MINT_COOLDOWN_FACTOR,
])
/** Thistle's fan bubbles beside the level one, by stage: 3, 4 and 5 a blow. In the air the odd one goes up. */
export const THISTLE_FAN_OF: readonly number[] = Object.freeze([0, 2, 3, 4])
/** A fan bubble's reach, as a share of the level bubble's, by stage. */
export const THISTLE_FAN_REACH_OF: readonly number[] = Object.freeze([1, 1, 0.8, 0.65])
/** Wings II and III grant a tank a quarter larger than Wings I. */
export const WING_STAGE_CLIMB_ROWS = WING_CLIMB_ROWS * 5 / 4
export const WING_TIME_OF: readonly number[] = Object.freeze([
  WING_TIME, WING_TIME, WING_STAGE_CLIMB_ROWS * TILE / FLY_SPEED, WING_STAGE_CLIMB_ROWS * TILE / FLY_SPEED,
])
export const NECTAR_STAGE_STEP = 0.1
/** Nectar's walking speed by stage: 1.35, 1.45, 1.55. */
export const NECTAR_SPEED_OF: readonly number[] = Object.freeze([
  1, NECTAR_SPEED_FACTOR, NECTAR_SPEED_FACTOR + NECTAR_STAGE_STEP, NECTAR_SPEED_FACTOR + 2 * NECTAR_STAGE_STEP,
])
export const RUN_STAGE_STEP = 0.15
/** The shoe's running speed by stage: 1.6, 1.75, 1.9. */
export const RUN_SPEED_OF: readonly number[] = Object.freeze([
  1, RUN_SPEED_FACTOR, RUN_SPEED_FACTOR + RUN_STAGE_STEP, RUN_SPEED_FACTOR + 2 * RUN_STAGE_STEP,
])
/** A flying bee's sideways speed by Wings stage. */
export const FLY_STRIDE_OF: readonly number[] = Object.freeze([1, 1, 1.15, 1.25])
/** The umbrella's glide by stage: it falls no faster than 52.5, 42, 35. */
export const GLIDE_FALL_OF: readonly number[] = Object.freeze([
  GLIDE_FALL_SPEED, GLIDE_FALL_SPEED, MAX_FALL_SPEED / 5, MAX_FALL_SPEED / 6,
])
/** The rose's pull by stage: 6, 7.5, 9 tiles, under a third of the screen. */
export const ROSE_REACH_OF: readonly number[] = Object.freeze([ROSE_REACH, ROSE_REACH, ROSE_REACH * 5 / 4, ROSE_REACH * 3 / 2])
/** Mint's shot by stage: the bubble leaves this much faster and slows in as
 *  much less time, so it reaches as far, sooner. */
export const MINT_SHOT_PACE_OF: readonly number[] = Object.freeze([1, 1, 1.2, 1.4])
/** The most a shot may reach, in plain shots: the old slider's end with clover III (5). */
export const SHOT_REACH_MOST = SHOT_DISTANCE_MAX * CLOVER_RANGE_OF[PERK_STAGES]
/** Row lookups stay this far inside a body's own edges. */
export const BODY_EPSILON = 0.001

// ── bubbles ──────────────────────────────────────────────────────────────
export const BUBBLE_RADIUS = 13
/** How far ahead of the bee's centre a new bubble appears: half a bee plus
 *  most of a bubble, so it starts just clear of the bee's face. */
export const MOUTH_REACH = PLAYER_WIDTH / 2 + BUBBLE_RADIUS - 6
/** The bee's mouth, as a fraction of its height from the top. */
export const MOUTH_HEIGHT = 0.45
export const SHOT_SPEED = 360
/** A shot slows to a float over this long (about four tiles of travel). */
export const SHOT_TIME = 0.36
/** In the boss round the bees' shots fly faster and farther. */
export const BOSS_SHOT_FACTOR = 1.3
export const FLOAT_RISE_SPEED = 34
export const FLOAT_SLIDE_SPEED = 40
export const GATHER_SPEED = 30
/** A bubble this close to the gathering point slows as it arrives, so the cluster settles. */
export const GATHER_SLOW_RADIUS = TILE * 2
export const STREAM_SPEED = 46
/** How quickly a floating bubble's velocity turns toward the current (per second). */
export const FLOAT_STEER = 3.2
/** How far along a ledge's underside a bubble looks for the open end (tiles). */
export const SLIDE_SCAN_TILES = 12
/** How much of the overlap between two floating bubbles is pushed apart each step. */
export const BUBBLE_PUSH = 0.5
export const BUBBLE_LIFE = 14
/** The last seconds of a bubble's life, when it flashes. */
export const BUBBLE_FLASH = 2.5
export const MAX_FLOATING_BUBBLES = 28
export const POP_TIME = 0.18
/** Each link of a pop chain waits this long before it bursts. */
export const CHAIN_DELAY = 0.06
/** Bubbles within this distance beyond touching burst together. */
export const CHAIN_REACH = 3
export const OPENING_POINTS = 100
export const OPENING_CAP = 3
export const HOPPER_OPENING = 0.35
export const MOTH_OPENING = 0.72
export const HUNTER_SLOPE = 1.5
export const RAY_ANGLE = Math.PI / 4
// Eighth-turns clockwise from east. Each ray is a short corridor, wide
// enough for the rim of the next bubble to cross its centre line.
export const CHAIN_RAYS: Record<EnemyKind, readonly number[]> = {
  ant: [6], beetle: [0, 4], hopper: [5, 7], hornet: [0, 2, 4],
  wasp: [1, 3], moth: [1, 3, 5, 7], spider: [2, 6], 'giant-hornet': [0, 2, 4, 6],
}

export const RISING_BUBBLE_SPEED = 30
export const LETTER_LIFE = 20
export const SPECIAL_LIFE = 18
export const LETTER_EVERY = 24
export const LETTER_CHANCE = 0.5
/** A chain that defeats this many pests sends up a letter. */
export const LETTER_CHAIN = 3

// ── skill perks ──────────────────────────────────────────────────────────
/** A skill perk should take about this many normal rounds of steady play to earn. */
export const SKILL_ROUNDS = 4
/** What one bee does in a normal round at a steady pace (our own estimates;
 *  retune the numbers, never the rule). 'walk' is tiles. */
export const SKILL_PACE: Readonly<Record<SkillKind, number>> = Object.freeze({
  blows: 30, pops: 20, jumps: 36, traps: 7, chains: 1, bounces: 3, walk: 100,
})
/** Each count's milestone, SKILL_ROUNDS rounds at that pace: 120 blows, 80 pops,
 *  144 jumps, 28 traps, 4 chains, 12 bounces, 400 tiles. */
export const SKILL_MILESTONES: Readonly<Record<SkillKind, number>> = Object.freeze({
  blows: SKILL_PACE.blows * SKILL_ROUNDS, pops: SKILL_PACE.pops * SKILL_ROUNDS,
  jumps: SKILL_PACE.jumps * SKILL_ROUNDS, traps: SKILL_PACE.traps * SKILL_ROUNDS,
  chains: SKILL_PACE.chains * SKILL_ROUNDS, bounces: SKILL_PACE.bounces * SKILL_ROUNDS,
  walk: SKILL_PACE.walk * SKILL_ROUNDS,
})
/** The perk each count grows. */
export const SKILL_PERKS: Readonly<Record<SkillKind, PerkKind>> = Object.freeze({
  blows: 'mint', pops: 'thistle', jumps: 'wings', traps: 'rose', chains: 'clover', bounces: 'umbrella', walk: 'shoe',
})
/** A chain counts once it defeats this many: the chain that sends up a letter. */
export const SKILL_CHAIN = LETTER_CHAIN
/** At most this many earned perks grow near one bee at a round's start; the rest wait. */
export const SKILL_GROWTH_PER_ROUND = 2
export const SPECIAL_EVERY = 17
export const MAX_SPECIAL_BUBBLES = 2
/** A bee touches a floating bubble when within its radius less this much. */
export const BUBBLE_TOUCH_INSET = 2
/** A bubble bounced on is pushed down at this speed, then drifts back up. */
export const BOUNCE_PUSH = 24
/** A bee touching a floating bubble from the side pushes it away at this
 *  speed (56): two thirds of a walk, so a walking bee gains 28 a second on
 *  it and bursts it once its middle is inside the bee, about 1.4 tiles and
 *  0.4 s on (running, half a tile and 0.15 s). Faster than any current
 *  (STREAM_SPEED, 46), so a bubble carried into a bee standing still bumps off.
 *  A bubble a current already carries away is shoved only by what it still
 *  lacks of this speed, so a walking bee always catches it. */
export const BUBBLE_SHOVE_SPEED = WALK_SPEED * 2 / 3
/** How fast a bounced bubble's squash springs back, per second (a full squash is 1). */
export const BUBBLE_SQUASH_RECOVERY = 4
/** How far a bubble stuck in a block looks for room to move into. */
export const UNSTICK_REACH = TILE * 3

// ── trapped pests ────────────────────────────────────────────────────────
/** A trapped pest breaks free after this long. */
export const ESCAPE_TIME = 9
/** From here the bubble turns orange. */
export const ESCAPE_WARN = 6
/** From here it turns red and shakes. */
export const ESCAPE_ALARM = 8

// ── the giant hornet ─────────────────────────────────────────────────────
/** A big flier that hunts the nearest bee. Calm, it is slower than a bee
 *  walks (50.4); anger and later laps speed it up, as for every other pest. */
export const GIANT_HORNET_SPEED = WALK_SPEED * 0.6
/** How fast it turns toward its bee (radians a second): a bee that dodges gains a moment. */
export const GIANT_HORNET_TURN = 1.8
/** Its body, bigger than any other pest's (36 by 32). */
export const GIANT_HORNET_WIDTH = TILE * 2.25
export const GIANT_HORNET_HEIGHT = TILE * 2
/** It breaks out of a bubble in half the time any other pest takes. */
export const GIANT_HORNET_ESCAPE_TIME = ESCAPE_TIME / 2

// ── trap holds: how long a trapped pest sleeps ──────────────────────────
/** The engine's cap on a trap hold: 27 s at Normal. It may be retuned down,
 *  never above HOLD_RANGE_MAX, the tile format's bound (round-format.ts). */
export const HOLD_MOST = HOLD_RANGE_MAX
/** 22.5 s at Normal: the first world from its first tall climb on, the
 *  second world's opening, and slot 1 of every later world. */
export const HOLD_LONG = 2.5
/** 18 s at Normal: the second world from its climb on, and the third world's opening. */
export const HOLD_MIDDLE = 2
/** A laid round's default hold, by its section's place in the run (plan
 *  index 0, 1, 2): [the slots before the section's first tall slot, that slot
 *  and the rest]. The level and the lap never change it. */
export const HOLD_CURVE: readonly (readonly [number, number])[] = Object.freeze([
  Object.freeze([HOLD_MOST, HOLD_LONG] as const),
  Object.freeze([HOLD_LONG, HOLD_MIDDLE] as const),
  Object.freeze([HOLD_MIDDLE, 1] as const),
])
/** Slot 1's hold in every section past HOLD_CURVE: each world opens with a
 *  breather in which to learn its pests and bank a chain. */
export const HOLD_OPENING = HOLD_LONG
/** Seconds a bee needs, once the bubbles are home, to reach them and pop:
 *  about five jumps of 1.2 s from the floor to the gathering rows. */
export const HOLD_REACH = 6

// ── passive items ────────────────────────────────────────────────────────
/** A hushbell makes every nap the longest: it multiplies the trap hold of
 *  every pest trapped while it is held, and re-hushes those already trapped,
 *  up to HOLD_MOST (27 s at Normal). */
export const HUSHBELL_HOLD = HOLD_MOST
/** What each passive multiplies a trap hold by (1: it does not touch holds). */
export const PASSIVE_TRAP_HOLDS: Readonly<Record<PassiveKind, number>> = Object.freeze({ hushbell: HUSHBELL_HOLD })
/** The rounds a hushbell lasts, by colour: dawn, dusk, night. */
export const HUSHBELL_ROUNDS: readonly number[] = Object.freeze([1, 3, 5])
/** Their weights in the deal: dawn is the common bell, night the rare one. */
export const HUSHBELL_ROUND_WEIGHTS: readonly number[] = Object.freeze([3, 2, 1])
/** Seconds of play before a dealt hushbell grows: half the power-up's wait. */
export const HUSHBELL_DELAY = POWER_UP_DELAY / 2
/** Seconds a grown hushbell waits to be taken; it blinks its last ITEM_BLINK. */
export const HUSHBELL_LIFE = POWER_UP_LIFE * 2
/** A dealt passive never grows this near a gathering point (4 tiles):
 *  taking it must never mean popping a forming cluster. */
export const PASSIVE_GATHER_CLEAR = 4 * TILE

// ── pests ────────────────────────────────────────────────────────────────
export const ENEMY_SPEED: Readonly<Record<EnemyKind, number>> = Object.freeze({
  ant: 48, beetle: 34, hopper: 62, hornet: 42, wasp: 58, moth: 46, spider: 44, 'giant-hornet': GIANT_HORNET_SPEED,
})
export const ANGRY_SPEED_FACTOR = 1.6
/** Each lap after the first speeds every pest up by this much. */
export const LAP_SPEED_STEP = 0.15
/** Pests drop into place during the round's intro over this long. */
export const ENTER_TIME = 1.2
export const ENEMY_JUMP_SPEED = 390
/** An active ground pest landing on a trampoline bounces as high as its own jump. */
export const TRAMPOLINE_PEST_SPEED = ENEMY_JUMP_SPEED
/** The little hop of a pest breaking out of its bubble: a quarter of a full jump's height. */
export const ESCAPE_HOP_SPEED = ENEMY_JUMP_SPEED / 2
/** A treat or power-up landing on a trampoline hops like a pest breaking out. */
export const TRAMPOLINE_ITEM_SPEED = ESCAPE_HOP_SPEED
/** Feet within half a tile of each other are on the same level. */
export const LEVEL_TOLERANCE = TILE / 2
/** A bee this many rows higher is worth jumping or hopping up to. */
export const HIGHER_ROWS = 2
export const ANT_JUMP_COOLDOWN = 1.4
export const ANT_EDGE_DROP_CHANCE = 0.5
/** An ant on a bee's level decides again which way to face at most this often. */
export const ANT_FACE_EVERY = 0.5
/** An ant that chose to walk off an edge keeps going this far before it
 *  decides about an edge again: twice its width, so it is surely over it. */
export const WALK_OFF_LENGTH = 2 * ENEMY_WIDTH
export const BEETLE_SIGHT_TILES = 10
export const BEETLE_AIM_TIME = 0.45
export const BEETLE_CHARGE_SPEED = 170
export const BEETLE_CHARGE_TIME = 1.6
export const BEETLE_REST_TIME = 0.8
export const HOPPER_WAIT_MIN = 0.45
export const HOPPER_WAIT_MAX = 0.9
/** An angry hopper waits this fraction as long. */
export const HOPPER_ANGRY_WAIT = 0.5
export const HOPPER_SMALL_HOP = 300
export const HOPPER_BIG_HOP = 420
export const HORNET_SIGHT_TILES = 12
export const HORNET_AIM_TIME = 0.35
export const HORNET_FIRE_COOLDOWN = 2.2
export const HORNET_ANGRY_COOLDOWN = 1.4
export const STINGER_SPEED = 150
export const STINGER_WIDTH = 12
export const STINGER_HEIGHT = 4
export const MOTH_WAVE_AMPLITUDE = 18
export const MOTH_WAVE_PERIOD = 2.4
export const MOTH_DRIFT_SPEED = 12
export const SPIDER_DROP_SPEED = 70
export const SPIDER_CLIMB_SPEED = 45
export const SPIDER_PAUSE = 0.8
export const SPIDER_MAX_DROP_TILES = 10
export const SPIDER_CRAWL_MIN_TILES = 2
export const SPIDER_CRAWL_MAX_TILES = 4
/** A dropping spider stops level with a bee within this many tiles across. */
export const SPIDER_SIGHT_TILES = 3
/** Pollen stuns every pest this long; touching a stunned pest defeats it. */
export const STUN_TIME = 4.5

// ── defeat, treats and score ─────────────────────────────────────────────
export const DEFEAT_LAUNCH_SPEED = 360
export const DEFEAT_SPREAD_MIN = 40
export const DEFEAT_SPREAD_MAX = 120
export const DEFEAT_GRAVITY = 900
/** A defeated pest cannot land until it has flown this long. */
export const DEFEAT_LAND_AFTER = 0.55
/** ...and lands wherever it is after this long. */
export const DEFEAT_MAX_FLIGHT = 3
export const ITEM_SIZE = 16
export const TREAT_LIFE = 10 * PRIZE_LIFE_FACTOR      // 12.5 s
/** The crown cake waits twice as long as any other treat. */
export const CROWN_CAKE_LIFE = TREAT_LIFE * 2
/** The last seconds of an item's life, when it blinks. */
export const ITEM_BLINK = 2.5
/** What each treat is worth. */
export const TREAT_VALUES: Readonly<Record<TreatKind, number>> = Object.freeze({
  berry: 500,
  pear: 700,
  honeycomb: 1000,
  'honey-jar': 2000,
  sunflower: 3000,
  'royal-jelly': 4000,
  'golden-pollen': 6000,
  'crown-cake': 10000,
  'honey-drop': 500,
  amber: 1000,
  'dew-pearl': 2000,
  'leaf-emerald': 3000,
  'sky-sapphire': 5000,
  /** A world boss's treasure: one and a half crown cakes. */
  'golden-comb': 15000,
  // The points ladders' looks: a ladder row sets what each step pays; these
  // are the values a look is worth anywhere else.
  'clover-bun': 300,
  'meadow-hamper': 5000,
  'cherry-tart': 300,
  'apple-crate': 5000,
  'comb-square': 300,
  'honey-barrel': 5000,
  'lily-cake': 300,
  'lotus-platter': 5000,
  'fig-bun': 300,
  'fig-basket': 5000,
  'moon-biscuit': 300,
  'moon-tower': 5000,
  'raindrop-candy': 300,
  'thunder-jar': 5000,
  'royal-tart': 300,
  'royal-feast': 5000,
  // The trophy ladder's looks (§1.173), a step dearer each.
  acorn: 800,
  hazelnut: 1200,
  rosehip: 1800,
  fig: 2500,
  plum: 3500,
  peach: 5000,
  'amber-honey': 7000,
  'star-blossom': 10000,
  // The round's charms (§1.190), dearer by the slot's tier.
  'charm-coral': 1000,
  'charm-saffron': 2000,
  'charm-jade': 3000,
  'charm-azure': 5000,
  'charm-violet': 8000,
})
/** Each charm colour's treat. */
export const CHARM_TREATS: Readonly<Record<CharmColour, TreatKind>> = Object.freeze({
  coral: 'charm-coral', saffron: 'charm-saffron', jade: 'charm-jade', azure: 'charm-azure', violet: 'charm-violet',
})
/** The charms a drawn slot cycles through by its place (§1.190); fixed
 *  slots carry the dearer azure and violet. */
export const CHARM_DRAWN: readonly CharmColour[] = Object.freeze(['coral', 'saffron', 'jade'] as const)
/** What charms taken in all unlock for good (§1.191); a pack may add rows. */
export const CHARM_UNLOCKS: readonly CharmUnlockRow[] = Object.freeze([
  { colour: 'coral', count: 10, unlock: 'shop-slot' },
  { colour: 'saffron', count: 10, unlock: 'second-look' },
  { colour: 'jade', count: 10, unlock: 'gem-key' },
  { colour: 'azure', count: 5, unlock: 'climb-practice' },
  { colour: 'violet', count: 5, unlock: 'extreme-keepsake' },
] as const)
/** A defeat without a pop drops the bee's next trophy, a step up this ladder
 *  each time in a round; the top one repeats (§1.173). */
export const TROPHY_LADDER: readonly TreatKind[] = Object.freeze([
  'acorn', 'hazelnut', 'rosehip', 'fig', 'plum', 'peach', 'amber-honey', 'star-blossom',
] as const)

// ── keepsakes ────────────────────────────────────────────────────────────
/** What makes each of a world's keepsakes grow, in order: the round's first
 *  chain of two, KEEPSAKE_TRAPS pests trapped, the round's first chain of three. */
export const KEEPSAKE_TRIGGERS: readonly KeepsakeTrigger[] = Object.freeze(['chain-2', 'traps', 'chain-3'] as const)
/** The traps the second keepsake takes (never more than the round's pests). */
export const KEEPSAKE_TRAPS = 5
/** It grows on the resting spot whose distance from the bee that earned it
 *  is nearest this: a short dash away. */
export const KEEPSAKE_DISTANCE = TILE * 6
/** A keepsake is worth 2,000 in the first world and 1,000 more each world after. */
export const KEEPSAKE_VALUE_FIRST = 2000
export const KEEPSAKE_VALUE_STEP = 1000
/** A world's set held: each bee in the game gets an extra bee and the score
 *  the first extra bee comes at. */
export const KEEPSAKE_SET_BONUS = EXTRA_LIFE_FIRST
export const POP_SCORE = 10
/** What the nth pest of one chain scores: the nth step, and the last one
 *  for every pest past the top. */
export const DEFEAT_SCORES: readonly number[] = Object.freeze([600, 1500, 3000, 5000, 8000, 12000, 20000])
export const LETTER_SCORE = 100
export const BONUS_PERFECT_SCORE = 20000
/** Every gem of a gem room collected: twice a perfect bonus room. */
export const GEM_PERFECT_SCORE = BONUS_PERFECT_SCORE * 2
export const BOSS_HIT_SCORE = 100
export const BOSS_DEFEAT_SCORE = 50000
/** A world boss that does not close a main world pays half what the wax moth pays (25,000). */
export const WORLD_BOSS_DEFEAT_SCORE = BOSS_DEFEAT_SCORE / 2
/** A main world's boss pays half again the moth's (75,000). */
export const MAIN_BOSS_DEFEAT_SCORE = BOSS_DEFEAT_SCORE * 1.5
/** The final hornet pays twice the moth's (100,000). */
export const JAPANESE_HORNET_DEFEAT_SCORE = BOSS_DEFEAT_SCORE * 2

// ── honey ────────────────────────────────────────────────────────────────
/** A bee's points fill a honey pot each time they pass a multiple of this. */
export const HONEY_POINTS = 50000
/** The jar holds at most this many pots. */
export const HONEY_JAR_MAX = 99999
/** The HUD's pot blinks this long on each 'honey' event. */
export const HONEY_BLINK = 0.6

// ── score-digit secrets ──────────────────────────────────────────────────
/** Every award is a whole multiple of this, so a score's last digit is always 0. */
export const SCORE_UNIT = 10
/** Scores are written in tens. */
export const DECIMAL_BASE = 10
/** A round cleared with a bee's tens and hundreds digits alike (…110, …220,
 *  … …990) starts the next round with the secret at that digit; 00 holds
 *  nothing. A power-up of that kind grows near the bee, or the gem key opens
 *  the world's gem room. */
export const LUCKY_SECRETS: readonly (LuckySecret | null)[] = Object.freeze([
  null, 'shoe', 'wings', 'umbrella', 'thistle', 'rose', 'clover', 'mint', 'wax-shield', 'gem-key',
] as const)
/** A won round's tally (§1.171): a score whose digits sum to a multiple of
 *  this (and more than 0) rains treats. */
export const TALLY_EVERY = 10
/** The most tally treats one round's tally rains. */
export const TALLY_MOST = 4
/** Seconds between one tally treat and the next as they rain in the clear. */
export const TALLY_GAP = 0.35
/** A tally's treat, by the score's tens digit (one per digit, 0 to 9). */
export const TALLY_TREATS: readonly TreatKind[] = Object.freeze([
  'honey-drop', 'berry', 'pear', 'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen', 'crown-cake', 'golden-comb',
] as const)
/** A flourish (§1.194): seconds the world holds still. */
export const FLOURISH_HOLD = 1.15
/** How far the camera eases in on the bee during a flourish. */
export const FLOURISH_ZOOM = 2.35
/** Soft flashes in one flourish (never more than three a second, §1.195). */
export const FLOURISH_FLASHES = 2
/** Seconds the camera eases back out after the hold, while play runs. */
export const FLOURISH_OUT = 0.46
/** Seconds before the same bee may set off another flourish. */
export const FLOURISH_REST = 8

// ── hurry and the smoke ──────────────────────────────────────────────────
export const HURRY_BASE = 32
export const HURRY_PER_ENEMY = 2
export const HURRY_MAX = 60
/** Each lap after the first hurries this fraction sooner (never below HURRY_FLOOR of the time). */
export const LAP_HURRY_STEP = 0.15
export const HURRY_FLOOR = 0.6

// ── goal climbs ──────────────────────────────────────────────────────────
/** A goal climb hurries at this many seconds a screen, unless its tile says `hurry:`. */
export const CLIMB_HURRY_PER_BAND = 45
export const CLIMB_KEY_SCORE = 500
export const CLIMB_LEVER_SCORE = 500
export const CLIMB_JAR_SCORE = 2000
export const CLIMB_DOOR_SCORE_PER_BAND = 2000
/** Seconds of play before the honey tide rises. */
export const TIDE_DELAY = 6
/** The tide's rise at Normal, lap 1: 0.6 rows a second (9.6 units). */
export const TIDE_RISE = TILE * 0.6
/** The tide stops this many rows below the door's row. */
export const TIDE_STOP_ROWS = 4
/** The tide warns once it is this many rows from the lowest playing bee's feet. */
export const TIDE_WARN_ROWS = 4
/** A bee comes back to life at least this many rows above the tide. */
export const TIDE_CLEAR_ROWS = 3
/** The first puff of smoke comes this long after the hurry. */
export const CHASER_DELAY = 12
export const CHASER_EVERY = 20
export const MAX_CHASERS = 3
export const CHASER_RADIUS = 14
export const CHASER_SPEED = 38
export const CHASER_MAX_SPEED = 62
export const CHASER_ACCELERATION = 2
/** How quickly the smoke turns toward its bee (per second). */
export const CHASER_TURN = 3
/** A puff's centre starts this far across and down from a top corner of the screen. */
export const CHASER_CORNER_INSET = TILE * 2.5
/** How quickly a puff fades in as it arrives and out as it leaves (its presence per second). */
export const CHASER_FADE_RATE = 2
/** A leaving puff drifts up at this speed. */
export const CHASER_LEAVE_DRIFT = 20
/** The smoke touches a bee when within its radius less this much. */
export const CHASER_HIT_INSET = 2

// ── specials ─────────────────────────────────────────────────────────────
/** The thunder flower's sparks. */
export const SPARK_SPEED = 280
export const SPARK_SIZE = 14
/** The stinger a bee shoots when it pops a stinger bubble flies as fast as
 *  the spark the stinger bubble replaced (280 u/s), and sweeps the same
 *  14-unit square, so it catches the pests a spark would have. */
export const BEE_STINGER_SPEED = SPARK_SPEED
export const BEE_STINGER_SIZE = SPARK_SIZE

// ── the waggle compass ───────────────────────────────────────────────────
/** Seconds of play before a dealt compass grows: half the power-up's wait. */
export const COMPASS_DELAY = POWER_UP_DELAY / 2
/** Seconds a grown compass waits to be taken; it blinks its last ITEM_BLINK. */
export const COMPASS_LIFE = POWER_UP_LIFE * 2
/** How fast an aimed stinger turns toward its pest: the widest correction
 *  a quadrant asks (45°), made within two tiles of flight. About 6.9 rad/s. */
export const COMPASS_TURN = (Math.PI / 4) / (2 * TILE / BEE_STINGER_SPEED)
/** The most an aimed stinger turns in all, a quarter turn: it bends onto a
 *  pest and never loops. */
export const COMPASS_TURN_MOST = Math.PI / 2
/** The longest a guided stinger stays in view: its headings all lie within an
 *  eighth turn of one direction, so it leaves the view within
 *  √2 × (WORLD_WIDTH + WORLD_HEIGHT) / BEE_STINGER_SPEED. Twice that, to spare: 6.63 s. */
export const COMPASS_TRACE_TIME = 2 * (WORLD_WIDTH + WORLD_HEIGHT) / BEE_STINGER_SPEED
export const FLOOD_FLOW_SPEED = 120
export const FLOOD_FALL_SPEED = 200
/** How many trail points a honey flood keeps (one per FLOOD_SPACING units). */
export const FLOOD_LENGTH = 14
export const FLOOD_SPACING = 8
export const FLOOD_LIFE = 7
/** The part of a flood that sweeps: a box this wide and tall over each trail point. */
export const FLOOD_REACH_WIDTH = 14
export const FLOOD_REACH_HEIGHT = 12
/** Stingers and scales hurt a bee only when they overlap it by more than this on every side. */
export const PROJECTILE_HIT_INSET = 2
/** Which shots are fired AT the bees, by a pest or a boss: shotPace speeds
 *  them up, and hitWithProjectiles lets them hurt a bee. The bees' own shots
 *  never change. Exhaustive, so a new kind fails tsc until it is classified. */
export const SHOT_AT_BEES: Readonly<Record<ProjectileKind, boolean>> = Object.freeze({
  stinger: true, scale: true, web: true, spark: false, 'bee-stinger': false, pollen: false,
})

// ── the boss ─────────────────────────────────────────────────────────────
export const BOSS_WIDTH = 64
export const BOSS_HEIGHT = 52
/** The lowest the wax moth's body flies: one tile above the floor. */
export const BOSS_FLIGHT_FLOOR = (FLOOR_ROW - 1) * TILE
/** In a round with no @ it rests centred this far down (the middle of the upper half). */
export const BOSS_REST_Y = WORLD_HEIGHT / 4
/** Its body hurts a bee only when they overlap by more than this on every side. */
export const BOSS_HIT_INSET = HIT_INSET * 2
export const BOSS_HP = 40
export const BOSS_HP_PER_LAP = 10
export const BOSS_SPEED = 70
export const BOSS_MAX_SPEED = 120
export const BOSS_STORM_EVERY = 3.6
export const BOSS_TELEGRAPH = 0.55
export const BOSS_SCALES = 5
/** A storm's fan: from SCALE_FAN_START degrees below level on the right,
 *  SCALE_FAN_SPAN degrees round to the left (90 is straight down), each scale
 *  turned by up to SCALE_FAN_JITTER radians either way at random. */
export const SCALE_FAN_START = 20
export const SCALE_FAN_SPAN = 140
export const SCALE_FAN_JITTER = 0.12
export const SCALE_SPEED_MIN = 80
export const SCALE_SPEED_MAX = 140
export const SCALE_SIZE = 10
export const BOSS_SPAWN_EVERY = 10
export const BOSS_MINIONS_MAX = 4
/** How far from its centre a minion may appear: its own half-width and a tile more. */
export const BOSS_MINION_REACH = BOSS_WIDTH / 2 + TILE
export const BOSS_FLASH = 0.12
export const BOSS_DYING_TIME = 2.6

// ── the view (tall rounds) ───────────────────────────────────────────────
/** The bees' middle sits this far down the view (a share of its height). */
export const VIEW_FOCUS = 0.55
/** The view stays put while the bees' middle is within this of where it
 *  wants it: a plain jump's height by the formula (76.05), so a jump from a
 *  view just framed never scrolls it. */
export const VIEW_SLACK = JUMP_SPEED ** 2 / (2 * GRAVITY)
/** How fast the view closes the gap to where it wants to be, a second: each
 *  step it closes VIEW_FOLLOW * STEP of it (a fifteenth). */
export const VIEW_FOLLOW = 4
/** No bee comes nearer an edge of the view than this. */
export const VIEW_MARGIN = TILE * 3

// ── wind and rain ────────────────────────────────────────────────────────
/** Between gusts the air is calm this long, plus up to GUST_JITTER more at random. */
export const GUST_EVERY = 7
export const GUST_JITTER = 4
/** Before a gust blows, the leaves stir this long. */
export const GUST_WARNING = 1.2
/** A gust blows this long. */
export const GUST_TIME = 2.5
/** A gust pushes a flying or gliding bee sideways at this speed (a walk, so
 *  a bee walking into it stands still)... */
export const GUST_PUSH = WALK_SPEED
/** ...any other bee in the air at this share of it; a bee on the ground not at all. */
export const GUST_AIR_SHARE = 0.5
/** In a storm a raindrop starts at the top of the view this often, and falls at this speed. */
export const RAIN_EVERY = 0.25
export const RAIN_SPEED = 260
/** A drop that hits a flying or gliding bee knocks it down at this speed... */
export const RAIN_KNOCK = 120
/** ...and keeps it from flying or gliding this long. Rain never costs a life. */
export const RAIN_STUN = 1.2

// ── the world bosses ─────────────────────────────────────────────────────
/** A world boss's health: 14 in the first world, 2 more each world after. */
export const WORLD_BOSS_HP_FIRST = 14
export const WORLD_BOSS_HP_STEP = 2
/** The final hornet: half again the wax moth's health (60). */
export const JAPANESE_HORNET_HP = BOSS_HP * 1.5
export const BOSS_HP_OF: Readonly<Record<BossKind, number>> = Object.freeze({
  'wax-moth': BOSS_HP,
  'stag-beetle': WORLD_BOSS_HP_FIRST,
  caterpillar: WORLD_BOSS_HP_FIRST + WORLD_BOSS_HP_STEP,
  bullfrog: WORLD_BOSS_HP_FIRST + WORLD_BOSS_HP_STEP * 3,
  mantis: WORLD_BOSS_HP_FIRST + WORLD_BOSS_HP_STEP * 4,
  'orb-spider': WORLD_BOSS_HP_FIRST + WORLD_BOSS_HP_STEP * 5,
  'storm-cloud': WORLD_BOSS_HP_FIRST + WORLD_BOSS_HP_STEP * 6,
  'japanese-hornet': JAPANESE_HORNET_HP,
})
/** Each lap after the first adds half of the wax moth's step (5). */
export const WORLD_BOSS_HP_PER_LAP = BOSS_HP_PER_LAP / 2
/** A world boss quickens as it weakens: at no health it moves this share faster (1.5 times). */
export const WORLD_BOSS_RAGE = 0.5
/** Each boss's body. */
export const BOSS_BOXES: Readonly<Record<BossKind, { readonly w: number; readonly h: number }>> = Object.freeze({
  'wax-moth': { w: BOSS_WIDTH, h: BOSS_HEIGHT },          // 64 x 52
  'stag-beetle': { w: TILE * 3.5, h: TILE * 2.5 },       // 56 x 40
  caterpillar: { w: TILE * 1.75, h: TILE * 1.5 },        // 28 x 24, the head
  bullfrog: { w: TILE * 4, h: TILE * 2.75 },             // 64 x 44
  mantis: { w: TILE * 2.75, h: TILE * 3.5 },             // 44 x 56
  'orb-spider': { w: TILE * 3.25, h: TILE * 2.75 },      // 52 x 44
  'storm-cloud': { w: TILE * 5, h: TILE * 2.5 },         // 80 x 40
  'japanese-hornet': { w: TILE * 5, h: TILE * 3.5 },     // 80 x 56
})
/** What beating each boss pays every bee in the game. */
export const BOSS_DEFEAT_SCORE_OF: Readonly<Record<BossKind, number>> = Object.freeze({
  'wax-moth': BOSS_DEFEAT_SCORE,
  'stag-beetle': WORLD_BOSS_DEFEAT_SCORE,
  caterpillar: WORLD_BOSS_DEFEAT_SCORE,
  bullfrog: MAIN_BOSS_DEFEAT_SCORE,
  mantis: MAIN_BOSS_DEFEAT_SCORE,
  'orb-spider': MAIN_BOSS_DEFEAT_SCORE,
  'storm-cloud': MAIN_BOSS_DEFEAT_SCORE,
  'japanese-hornet': JAPANESE_HORNET_DEFEAT_SCORE,
})
/** The treat each boss leaves. */
export const BOSS_PRIZE_OF: Readonly<Record<BossKind, TreatKind>> = Object.freeze({
  'wax-moth': 'crown-cake',
  'stag-beetle': 'golden-comb',
  caterpillar: 'golden-comb',
  bullfrog: 'golden-comb',
  mantis: 'golden-comb',
  'orb-spider': 'golden-comb',
  'storm-cloud': 'golden-comb',
  'japanese-hornet': 'crown-cake',
})
/** A world's wander slot meets a roaming boss this often. */
export const INTERMITTENT_BOSS_SHARE = 0.5
/** A wandering boss comes with this share of its health, and pays this share. */
export const MID_BOSS_HEALTH_SHARE = 0.5
// stag beetle
/** Half again a beetle's pace (51). */
export const STAG_WALK_SPEED = ENEMY_SPEED.beetle * 1.5
/** It sees a bee on its level this far ahead (14 tiles). */
export const STAG_SIGHT_TILES = BEETLE_SIGHT_TILES * 1.4
/** Its mandibles open this long before a charge: half again a beetle's aim (0.675 s). */
export const STAG_AIM_TIME = BEETLE_AIM_TIME * 1.5
/** A quarter faster than a beetle's charge (212.5), for as long. */
export const STAG_CHARGE_SPEED = BEETLE_CHARGE_SPEED * 1.25
export const STAG_CHARGE_TIME = BEETLE_CHARGE_TIME
/** A charge into a wall dazes it this long: the bees' best moment. */
export const STAG_DAZE_TIME = 1.2
/** After a charge that runs out or meets an edge it stands this long. */
export const STAG_REST_TIME = BEETLE_REST_TIME
/** Its hop: a tenth over a pest's jump (429), up 92 units, so a ledge five rows up. */
export const STAG_HOP_SPEED = ENEMY_JUMP_SPEED * 1.1
export const STAG_HOP_ROWS = 5
export const STAG_HOP_COOLDOWN = 2.5
// caterpillar
/** A little slower than an ant (40.8), quicker as it shortens (rage). */
export const CATERPILLAR_SPEED = ENEMY_SPEED.ant * 0.85
/** Each body segment's box (16 by 16) and the trail distance between segments (12). */
export const CATERPILLAR_SEGMENT = TILE
export const CATERPILLAR_SPACING = TILE * 0.75
/** It rears up onto a ledge like a pest's jump: four rows. */
export const CATERPILLAR_CLIMB_SPEED = ENEMY_JUMP_SPEED
export const CATERPILLAR_CLIMB_COOLDOWN = ANT_JUMP_COOLDOWN * 1.5
/** On a bee's level it decides again which way to face at most this often. */
export const CATERPILLAR_TURN_EVERY = 1.5
// bullfrog
/** It sits this long between hops (shorter as it weakens). */
export const FROG_WAIT_TIME = 1
/** A big hop rises 115 units (seven rows), a small one 54 (three rows). */
export const FROG_BIG_HOP = 480
export const FROG_SMALL_HOP = 330
export const FROG_HOP_DRIFT = 110
/** Its tongue reaches nine tiles along its row, half a tile thick. */
export const FROG_TONGUE_REACH = TILE * 9
export const FROG_TONGUE_HEIGHT = TILE / 2
/** Its throat swells this long first; the lash goes out and back in this long. */
export const FROG_TONGUE_AIM = 0.5
export const FROG_TONGUE_TIME = 0.45
export const FROG_TONGUE_COOLDOWN = 2.2
// mantis
export const MANTIS_WALK_SPEED = 46
/** A leap rises 80 units (five rows), carrying it forward. */
export const MANTIS_LEAP_SPEED = 400
export const MANTIS_LEAP_DRIFT = 150
export const MANTIS_LEAP_RANGE = TILE * 10
export const MANTIS_LEAP_COOLDOWN = 3
/** Its slash reaches three tiles in front; claws raised this long, the cut this long, then a rest. */
export const MANTIS_SLASH_REACH = TILE * 3
export const MANTIS_SLASH_AIM = 0.4
export const MANTIS_SLASH_TIME = 0.25
export const MANTIS_REST_TIME = 0.7
// orb spider
export const ORB_CRAWL_SPEED = 70
/** It crawls the lid toward a bee for at most this long before it drops. */
export const ORB_CRAWL_TIME = 3
export const ORB_DROP_SPEED = 160
export const ORB_CLIMB_SPEED = 100
export const ORB_HANG_TIME = 1.1
export const ORB_REST_TIME = 0.6
/** On reaching a bee's level it spits this many web balls, this far apart (radians), at this speed. */
export const ORB_WEBS = 3
export const ORB_WEB_FAN = 0.3
export const ORB_WEB_SPEED = 120
export const WEB_SIZE = 12
/** A web ball stuck to a bee: it walks at this share of its pace, and cannot fly or glide, this long. */
export const WEB_SLOW = 0.5
export const WEB_TIME = 2.5
// storm cloud
export const STORM_CLOUD_SPEED = 55
/** It drifts with its body's top this far down, bobbing this much over this long. */
export const STORM_CLOUD_CRUISE_Y = TILE * 1.5
export const STORM_CLOUD_BOB = 4
export const STORM_CLOUD_BOB_PERIOD = 2
/** The lowest its body rests. */
export const STORM_CLOUD_LOWEST = TILE * 8
/** It puffs a gust this often, hovering while the gust warns and blows. */
export const STORM_CLOUD_PUFF_EVERY = 8
export const STORM_CLOUD_PUFF_TIME = GUST_WARNING + GUST_TIME
/** It rains this often, for this long. */
export const STORM_CLOUD_RAIN_EVERY = 7
export const STORM_CLOUD_RAIN_TIME = 3
/** A bolt: this often, aimed this long, striking this long, a column this wide. */
export const STORM_CLOUD_BOLT_EVERY = 3.5
export const STORM_CLOUD_BOLT_AIM = 0.9
export const STORM_CLOUD_BOLT_TIME = 0.2
export const STORM_CLOUD_BOLT_WIDTH = TILE
/** Its gust carries floating bubbles at this share of GUST_PUSH. */
export const STORM_CLOUD_BUBBLE_DRIFT = GUST_AIR_SHARE
// the giant Japanese hornet
export const JAPANESE_HORNET_STAGES = 3
export const JAPANESE_HORNET_SPEED = BOSS_SPEED * 1.1
/** Its body's bottom never goes below this, out of a floor bee's full high jump (270), except in a dive. */
export const JAPANESE_HORNET_LOWEST = FLOOR_ROW * TILE - PLAYER_HEIGHT - HIGH_JUMP_RISE
export const JAPANESE_HORNET_RALLY_TIME = 1
export const JAPANESE_HORNET_DIVE_EVERY = 4.5
export const JAPANESE_HORNET_DIVE_AIM = 0.7
export const JAPANESE_HORNET_DIVE_SPEED = 300
export const JAPANESE_HORNET_CLIMB_SPEED = 110
export const JAPANESE_HORNET_CALL_EVERY = 9
export const JAPANESE_HORNET_CALL_TIME = BOSS_TELEGRAPH * 1.5
export const JAPANESE_HORNET_GUARDS_MAX = 2
export const JAPANESE_HORNET_VOLLEY_EVERY = 6
export const JAPANESE_HORNET_VOLLEY_TIME = 0.6
export const JAPANESE_HORNET_STINGERS = 3
export const JAPANESE_HORNET_FAN = 0.35
export const JAPANESE_HORNET_STINGER_SPEED = 140

// ── round flow ───────────────────────────────────────────────────────────
export const INTRO_TIME = 1.8
export const CLEAR_TIME = 3.5
export const TRANSITION_TIME = 1.8
export const BONUS_TIME = 15
/** A gem room's clock: two thirds of a bonus room's (10 s). */
export const GEM_ROOM_TIME = BONUS_TIME * 2 / 3
export const ENDING_TIME = 9
/** After a game over, the bees may continue for this long. */
export const CONTINUE_TIME = 10
/** With no continue left, the game over holds this long before the title. */
export const NO_CONTINUE_HOLD = 3

// ── the shop ─────────────────────────────────────────────────────────────
/** The shop closes this long after it opens, or once every bee is ready. */
export const SHOP_TIME = 30
/** At most this many offers in one shop. */
export const SHOP_OFFERS_MAX = 6

// ── round tasks and the points ladder ────────────────────────────────────
/** A task slot holds a task this often. */
export const TASK_SHARE = 2 / 3
/** A quick-clear task fits when its seconds are at least this, plus this a pest. */
export const QUICK_CLEAR_BASE = 10
export const QUICK_CLEAR_PER_PEST = 5
/** Seconds of play before a round's ladder item grows. */
export const LADDER_DELAY = 10
/** How long a ladder step waits to be taken, and the large item. */
export const LADDER_LIFE = POWER_UP_LIFE
export const LADDER_LARGE_LIFE = CROWN_CAKE_LIFE
/** The large item's body, in item sizes. */
export const LADDER_LARGE_BODY = 2
/** The large item is drawn this much bigger for each step climbed. */
export const LADDER_LARGE_GROWTH = 0.05

// ── the campaign draw's streams ──────────────────────────────────────────
/** Each draw of the plan on its own random stream, so one never moves another. */
export const DRAW_STREAMS = Object.freeze({
  pool: 1, tasks: 2, roaming: 3, bonus: 4, shop: 5, hushbell: 6, compass: 7, reed: 8,
})
/** The plan's draws and a round's own are seeded in separate domains. */
export const PLAN_STREAM = 101
export const ROUND_STREAM = 202

// ── the hive maze ────────────────────────────────────────────────────────
/** The gate stays open half again a clear (5.25 s), and the clear waits for it. */
export const MAZE_GATE_TIME = CLEAR_TIME * 1.5
/** It opens on a resting spot at least this far from every bee. */
export const MAZE_GATE_AWAY = TILE * 3
/** One hex the height of a bee on a block (32 by 32). */
export const MAZE_GATE_SIZE = TILE * 2
export const SQRT_3 = Math.sqrt(3)
/** One sixth of a turn: the angle between hex directions. */
export const HEX_SECTOR = Math.PI / 3
/** A hex, pointy on top: a tile from its centre to a corner, 27.71 across,
 *  32 tall, rows 24 apart. 17 across and 15 rows fill the play area below MAZE_TOP. */
export const MAZE_HEX_RADIUS = TILE
export const MAZE_HEX_WIDTH = MAZE_HEX_RADIUS * SQRT_3
export const MAZE_HEX_HEIGHT = MAZE_HEX_RADIUS * 2
export const MAZE_ROW_STEP = MAZE_HEX_RADIUS * 1.5
/** The band at the top of a maze for its clock: three tiles. */
export const MAZE_TOP = TILE * 3
/** Five steps a second: quick enough that a held key glides, slow enough to steer hex by hex. */
export const MAZE_STEP_TIME = 0.2
/** Within this share of a step a new way turns the step. */
export const MAZE_TURN_SHARE = 0.3
/** Going through a door takes two steps' time: sink, then rise. */
export const MAZE_DOOR_TIME = MAZE_STEP_TIME * 2
/** A drifting door changes where it leads this often. */
export const MAZE_DRIFT_PERIOD = 3
/** In a dark maze a bee lights the hexes this many steps around it. */
export const MAZE_SIGHT = 2
/** A tap this near the centre of the bee's own hex is no step. */
export const MAZE_TAP_DEAD = MAZE_HEX_RADIUS * 0.75
/** The clock ticks each second for its last ten. */
export const MAZE_CLOCK_WARN = 10
/** Nectar: half a berry. */
export const MAZE_NECTAR_SCORE = TREAT_VALUES.berry / 2
/** The treasure: 20,000 in the first world and 5,000 more each world after. */
export const MAZE_TREASURE_FIRST = 20000
export const MAZE_TREASURE_STEP = 5000
/** Each whole second left when the treasure is found pays every bee in the game this. */
export const MAZE_SECOND_SCORE = 500

// ── difficulty ───────────────────────────────────────────────────────────
/** One step between difficulties: Easy gives a quarter more of every helping
 *  time and takes a fifth off every hardship; Hard does the reverse. 5/4 is
 *  exact in binary. */
export const DIFFICULTY_EASE = 1.25
/** Hard's continues in each world: as many as a Normal bee has lives. */
export const HARD_CONTINUES = START_LIVES
/** Extreme's waits: two steps of DIFFICULTY_EASE past Normal (0.64), where
 *  Hard's boss waits are one (0.8). A warning never scales. */
export const EXTREME_TEMPO = 1 / (DIFFICULTY_EASE * DIFFICULTY_EASE)
/** Extreme's continues in each world: Hard's. Extreme is fiercer pests and
 *  richer rewards, not a shorter rope. */
export const EXTREME_CONTINUES = HARD_CONTINUES
/** Shots an Extreme boss adds to a volley of more than one. */
export const EXTREME_VOLLEY_EXTRA = 2
/** A powered defeat's points at Extreme. Whole, so every award stays a
 *  multiple of SCORE_UNIT. */
export const EXTREME_POWERED_SCORE_FACTOR = 2
/** Rungs a powered defeat's treat climbs at Extreme: a shielded defeat's. */
export const EXTREME_POWERED_TREAT_STEPS = WAX_SHIELD_TREAT_STEPS
/** The share of the wait before a round's first special at Extreme: half. */
export const EXTREME_FIRST_SPECIAL = 1 / 2
/** What each difficulty changes. Normal is the game as it plays with no difficulty at all. */
export const DIFFICULTY: Readonly<Record<Difficulty, DifficultyRow>> = Object.freeze({
  easy: Object.freeze({
    lives: Math.min(MAX_LIVES, START_LIVES + 2),   // 5
    continues: Infinity,
    keepsPerks: true,
    pestPace: 1 / DIFFICULTY_EASE,                 // 0.8: an angry lap-1 pest is slower than a walking bee
    hurry: DIFFICULTY_EASE,
    escape: DIFFICULTY_EASE,
    bossHealth: 1 / DIFFICULTY_EASE,
    bossTempo: DIFFICULTY_EASE,
    mazeClock: DIFFICULTY_EASE,
    pestTempo: 1, pestSight: 1, shotPace: 1, bossVolley: 0, specialWait: 1, specialFirst: 1, poweredScore: 1, poweredSteps: 0,
  }),
  normal: Object.freeze({
    lives: START_LIVES, continues: Infinity, keepsPerks: false, pestPace: 1, hurry: 1, escape: 1,
    bossHealth: 1, bossTempo: 1, mazeClock: 1,
    pestTempo: 1, pestSight: 1, shotPace: 1, bossVolley: 0, specialWait: 1, specialFirst: 1, poweredScore: 1, poweredSteps: 0,
  }),
  hard: Object.freeze({
    lives: Math.max(1, START_LIVES - 1),           // 2
    continues: HARD_CONTINUES,                     // 3 in each world
    keepsPerks: false,
    pestPace: 1 + LAP_SPEED_STEP,                  // 1.15: lap 1 walks as Normal's lap 2
    hurry: 1 / DIFFICULTY_EASE,
    escape: 1 / DIFFICULTY_EASE,
    bossHealth: 1,
    bossTempo: 1 / DIFFICULTY_EASE,
    mazeClock: 1 / DIFFICULTY_EASE,
    pestTempo: 1, pestSight: 1, shotPace: 1, bossVolley: 0, specialWait: 1, specialFirst: 1, poweredScore: 1, poweredSteps: 0,
  }),
  extreme: Object.freeze({
    lives: Math.max(1, START_LIVES - 1),           // 2, as Hard
    continues: EXTREME_CONTINUES,                  // 3 in each world, as Hard
    keepsPerks: false,
    pestPace: 1 + 2 * LAP_SPEED_STEP,              // 1.3: lap 1 walks as Normal's lap 3
    hurry: EXTREME_TEMPO,                          // 0.64 on lap 1; HURRY_FLOOR from lap 2
    escape: 1 / DIFFICULTY_EASE,                   // Hard's: the giant hornet's 3.6 s is the floor
    bossHealth: 1,
    bossTempo: EXTREME_TEMPO,
    mazeClock: 1 / DIFFICULTY_EASE,                // Hard's
    pestTempo: EXTREME_TEMPO,
    pestSight: DIFFICULTY_EASE,                    // a quarter farther
    shotPace: DIFFICULTY_EASE,                     // a quarter faster
    bossVolley: EXTREME_VOLLEY_EXTRA,
    specialWait: EXTREME_TEMPO,                    // a special every 10.88 s
    specialFirst: EXTREME_FIRST_SPECIAL,           // the first at 5.44 s
    poweredScore: EXTREME_POWERED_SCORE_FACTOR,
    poweredSteps: EXTREME_POWERED_TREAT_STEPS,
  }),
})

// ── the stir: what the thistle's fan costs ───────────────────────────────
/** Pest speed while a bee holds the thistle, by its stage. */
export const STIR_PACE_OF: readonly number[] = Object.freeze([1, 1.1, 1.15, 1.2])
/** A trapped pest's nap while a bee holds the thistle, by its stage. */
export const STIR_NAP_OF: readonly number[] = Object.freeze([1, 0.85, 0.75, 0.65])
/** No stirred nap is shorter than Hard's giant hornet's, 3.6 s. */
export const STIR_NAP_FLOOR = GIANT_HORNET_ESCAPE_TIME / DIFFICULTY_EASE
