// games/bubble/engine/types.ts
//
// EVERY SHAPE THE SIMULATION KEEPS. Plain data, no classes and no DOM, so the
// art, the sound, the shell and the tests can read a running game without
// reaching into behaviour. The systems (player.ts, bubbles.ts, enemies.ts, …)
// change these objects in place, one fixed step at a time.
//
// Positions are world units with the origin at the playfield's top-left; y
// grows downward. A Box's x,y is its top-left corner. Bubbles and smoke are
// circles held by their centre.

import type { HexDirection, ParsedMaze } from '../rounds/maze-format.js'
import type { BossKind, EnemyKind, Facing, GoalKind, ParsedRound, RoundDefinition, SpecialKind, WeatherKind } from '../rounds/round-format.js'
import type { Random } from './random.js'
import type { Terrain } from './terrain.js'

export type PlayerSlot = 0 | 1

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** One bee's controls for one step. `jump` and `blow` are true while held, or
 *  when pressed since the last frame: the shell latches a tap so a press
 *  shorter than a frame is never lost. `run` is present only while held. */
export interface PlayerInput {
  readonly left: boolean
  readonly right: boolean
  readonly jump: boolean
  readonly blow: boolean
  readonly run?: boolean
  /** Present only while held: the range key, which switches the shot's range. */
  readonly range?: boolean
}

export const IDLE_INPUT: PlayerInput = Object.freeze({ left: false, right: false, jump: false, blow: false })

/** A perk a bee keeps until it loses a life; the options can switch each one off. */
export type PerkKind = 'nectar' | 'shoe' | 'wings' | 'umbrella' | 'clover' | 'mint' | 'thistle' | 'rose' | 'reed-pipe'
/** The perks that change how a bee moves, in the options' order. */
export const ABILITY_PERKS: readonly PerkKind[] = Object.freeze(['nectar', 'shoe', 'wings', 'umbrella'] as const)
/** The perks that change how a bee blows, in the options' order. */
export const SHOT_PERKS: readonly PerkKind[] = Object.freeze(['clover', 'mint', 'thistle', 'rose', 'reed-pipe'] as const)
export const PERK_KINDS: readonly PerkKind[] = Object.freeze([...ABILITY_PERKS, ...SHOT_PERKS])

/** The perks that climb stages when taken again: every perk. */
export type StagedPerk = PerkKind
export const STAGED_PERKS: readonly StagedPerk[] = PERK_KINDS

/** Power-ups the plan deals, which the round's draw never grows. */
export type DealtPowerUp = 'waggle-compass' | 'reed-pipe'
export const DEALT_POWER_UPS: readonly DealtPowerUp[] = Object.freeze(['waggle-compass', 'reed-pipe'] as const)
/** The swarm call and the pollen burst are strike items: each acts once, at the touch (§1.182). */
export type PowerUpKind = PerkKind | 'wax-shield' | 'thunder-flower' | 'dandelion' | 'swarm-call' | 'pollen-burst' | DealtPowerUp
/** Power-ups the round's draw grows: POWER_UP_WEIGHTS' keys. */
export type DrawnPowerUp = Exclude<PowerUpKind, DealtPowerUp>

/** Is this power-up a perk that climbs stages? */
export function isStagedPerk(kind: PowerUpKind): kind is StagedPerk {
  return (STAGED_PERKS as readonly string[]).includes(kind)
}

/** Every perk at stage 1: what a bee holds when nothing is staged. */
export function plainPerkStages(): Record<StagedPerk, number> {
  return { nectar: 1, shoe: 1, wings: 1, umbrella: 1, clover: 1, mint: 1, thistle: 1, rose: 1, 'reed-pipe': 1 }
}

/** What a special item does, by its family (§1.180): changes the shot, the
 *  pace, the way a bee moves, or strikes once at the touch. */
export type ItemFamily = 'weapon' | 'speed' | 'mobility' | 'strike'
export const ITEM_FAMILIES: readonly ItemFamily[] = Object.freeze(['weapon', 'speed', 'mobility', 'strike'] as const)

/** Is this power-up one the plan deals, which the round's draw never grows? */
export function isDealtPowerUp(kind: PowerUpKind): kind is DealtPowerUp {
  return (DEALT_POWER_UPS as readonly string[]).includes(kind)
}

export type TreatKind =
  | 'berry' | 'pear' | 'honeycomb' | 'honey-jar' | 'sunflower'
  | 'royal-jelly' | 'golden-pollen' | 'crown-cake' | 'honey-drop'
  | 'amber' | 'dew-pearl' | 'leaf-emerald' | 'sky-sapphire'
  /** A world boss's treasure. */
  | 'golden-comb'
  /** The points ladders' looks: a step look, then its large look, by world. */
  | 'clover-bun' | 'meadow-hamper' | 'cherry-tart' | 'apple-crate'
  | 'comb-square' | 'honey-barrel' | 'lily-cake' | 'lotus-platter'
  | 'fig-bun' | 'fig-basket' | 'moon-biscuit' | 'moon-tower'
  | 'raindrop-candy' | 'thunder-jar' | 'royal-tart' | 'royal-feast'
  /** The trophy ladder's looks, a step each, for defeats without a pop (§1.173). */
  | 'acorn' | 'hazelnut' | 'rosehip' | 'fig' | 'plum' | 'peach' | 'amber-honey' | 'star-blossom'
  /** The round's charms, one colour each (§1.190). */
  | 'charm-coral' | 'charm-saffron' | 'charm-jade' | 'charm-azure' | 'charm-violet'
/** The gems of a gem room, least worth first. */
export const GEM_KINDS: readonly TreatKind[] = Object.freeze(['amber', 'dew-pearl', 'leaf-emerald', 'sky-sapphire'] as const)

/** A charm's colour (§1.190), cheapest first. */
export type CharmColour = 'coral' | 'saffron' | 'jade' | 'azure' | 'violet'
export const CHARM_COLOURS: readonly CharmColour[] = Object.freeze(['coral', 'saffron', 'jade', 'azure', 'violet'] as const)
/** What enough charms of a colour unlock for good (§1.191). */
export type CharmUnlock = 'shop-slot' | 'second-look' | 'gem-key' | 'climb-practice' | 'extreme-keepsake'
/** One unlock: `count` charms of `colour` taken in all. */
export interface CharmUnlockRow {
  readonly colour: CharmColour
  readonly count: number
  readonly unlock: CharmUnlock
}

/** What a lucky score brings the next round: a power-up of that kind growing
 *  near the bee, or the key to the world's gem room. */
export type LuckySecret = 'shoe' | 'wings' | 'umbrella' | 'thistle' | 'rose' | 'clover' | 'mint' | 'wax-shield' | 'gem-key'

// ── the bees ─────────────────────────────────────────────────────────────

export type PlayerPhase = 'playing' | 'dying' | 'carried' | 'out'

/** Powers a bee keeps until it loses a life. */
export type PlayerPowers = Record<PerkKind, boolean>

/** No perk held. */
export function noPowers(): PlayerPowers {
  return {
    nectar: false, shoe: false, wings: false, umbrella: false, clover: false, mint: false, thistle: false, rose: false, 'reed-pipe': false,
  }
}

/** What the options switch on a bee: the high jump every bee has, and each perk. */
export type BeeSwitch = 'high-jump' | PerkKind
export const BEE_SWITCHES: readonly BeeSwitch[] = Object.freeze(['high-jump' as const, ...PERK_KINDS])

/** One bee's options. The game keeps one per slot for as long as it is open;
 *  nothing is saved. */
export interface BeeSettings {
  /** Off: the bee plays as if it never had it (a held perk is kept, unused). */
  readonly switches: Record<BeeSwitch, boolean>
  /** How far this bee's bubbles go, as a factor on the plain shot
   *  (SHOT_DISTANCE_MIN to SHOT_DISTANCE_MAX); the clover multiplies on top. */
  shotDistance: number
}

/** Every switch on, the plain shot distance. */
export function defaultBeeSettings(): BeeSettings {
  return {
    switches: {
      'high-jump': true, nectar: true, shoe: true, wings: true, umbrella: true,
      clover: true, mint: true, thistle: true, rose: true, 'reed-pipe': true,
    },
    shotDistance: 1,
  }
}

// ── skills ───────────────────────────────────────────────────────────────

export type SkillKind = 'blows' | 'pops' | 'jumps' | 'traps' | 'chains' | 'bounces' | 'walk'
export const SKILL_KINDS: readonly SkillKind[] = Object.freeze(['blows', 'pops', 'jumps', 'traps', 'chains', 'bounces', 'walk'] as const)
/** What a bee has done since its last perk of each kind. 'walk' is in tiles. */
export type SkillCounts = Record<SkillKind, number>

/** Every count 0. */
export function noSkills(): SkillCounts {
  return { blows: 0, pops: 0, jumps: 0, traps: 0, chains: 0, bounces: 0, walk: 0 }
}

// ── keepsakes ────────────────────────────────────────────────────────────

/** A keepsake's look. Which world's set holds it is a row's to say. */
export type KeepsakeKind =
  | 'buttercup-locket' | 'grass-whistle' | 'ladybird-button'
  | 'cherry-pip-bead' | 'blossom-brooch' | 'acorn-thimble'
  | 'wax-seal' | 'pollen-basket' | 'hive-bell'
  | 'reed-flute' | 'pebble-frog' | 'snail-shell'
  | 'seed-packet' | 'brass-trowel' | 'glass-marble'
  | 'firefly-lantern' | 'owl-feather' | 'star-anise'
  | 'weather-vane' | 'kite-ribbon' | 'storm-glass'
  | 'royal-signet' | 'jelly-spoon' | 'gilded-quill'
/** What makes a round's keepsake grow (constants.ts KEEPSAKE_TRIGGERS says which). */
export type KeepsakeTrigger = 'chain-2' | 'traps' | 'chain-3'
/** The keepsake a round may grow, and how near it is. */
export interface KeepsakeChance {
  readonly kind: KeepsakeKind
  readonly trigger: KeepsakeTrigger
  /** Pests trapped so far this round (the 'traps' trigger). */
  traps: number
  /** Traps it takes: min(KEEPSAKE_TRAPS, the round's pests). */
  readonly trapsNeeded: number
  grown: boolean
}

// ── passive items ────────────────────────────────────────────────────────

export type PassiveKind = 'hushbell'
export const PASSIVE_KINDS: readonly PassiveKind[] = Object.freeze(['hushbell'] as const)
/** An item the hive holds, not a bee: it counts numbered rounds down and
 *  ends on schedule, whatever happens to the bees. */
export interface PassiveState {
  readonly kind: PassiveKind
  /** The item row it grew from (its words), or null. */
  row: string | null
  /** The rounds it was granted with: its colour and its stalk of bells. */
  rounds: number
  /** Numbered rounds it still covers. */
  roundsLeft: number
  /** Taken after its round was won: that round's leave does not count it. */
  fresh: boolean
}
/** A passive the plan dealt to this round, waiting to grow. */
export interface PassiveDue {
  readonly kind: PassiveKind
  readonly row: string
  readonly rounds: number
  /** Seconds of play before it grows. */
  readonly at: number
  pushed: boolean
}

// ── the run (everything per run, never saved) ────────────────────────────

export interface RunState {
  /** The keepsakes the bees hold (their looks), in the order found. Both bees share them. */
  readonly keepsakes: string[]
  /** World row ids whose hive maze the bees have entered this run. */
  readonly mazesEntered: string[]
  /** A world row id whose set was completed before its maze was entered: its
   *  next cleared normal round opens the maze gate, once. */
  mazeOwed: string | null
  /** Honey pots in the jar, earned this run, and spent in the shop. */
  honey: number
  honeyEarned: number
  honeySpent: number
  /** A world row id whose keepsakes are shown (a bought hint). */
  hint: string | null
  /** The hive's passives, one per kind, in the order first taken. */
  readonly passives: PassiveState[]
  /** The family the last numbered round grew; null at a run's start and after a continue (§1.181). */
  lastFamily: ItemFamily | null
}

/** A new run, with the jar's honey carried in. */
export function newRun(honey = 0): RunState {
  return { keepsakes: [], mazesEntered: [], mazeOwed: null, honey, honeyEarned: 0, honeySpent: 0, hint: null, passives: [], lastFamily: null }
}

// ── difficulty ───────────────────────────────────────────────────────────

export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme'
export const DIFFICULTIES: readonly Difficulty[] = Object.freeze(['easy', 'normal', 'hard', 'extreme'] as const)
export interface DifficultyRow {
  /** Lives each bee starts a run and every continue with. */
  readonly lives: number
  /** Continues in each world (Infinity: no limit). */
  readonly continues: number
  /** Does a lost life keep the bee's perks? A continue never does. */
  readonly keepsPerks: boolean
  /** Pest speed, on top of anger and the lap. */
  readonly pestPace: number
  /** Seconds before a round hurries, and so before its pests turn angry. */
  readonly hurry: number
  /** Seconds a trapped pest stays in its bubble. */
  readonly escape: number
  /** A boss's full health, rounded up. Never above 1. */
  readonly bossHealth: number
  /** The waits between a boss's attacks and its minion calls; never its warning. */
  readonly bossTempo: number
  /** A hive maze's clock. */
  readonly mazeClock: number
  /** The waits between a pest's attacks (a hornet's shots, a beetle's rest,
   *  an ant's jump); never its aim, and never a hopper's wait. */
  readonly pestTempo: number
  /** How far a pest sees a bee (the hornet and the beetle along their row,
   *  the spider's ambush). */
  readonly pestSight: number
  /** The speed of every shot fired at the bees (SHOT_AT_BEES); the bees'
   *  own never change. */
  readonly shotPace: number
  /** Shots a boss adds to a volley of more than one. */
  readonly bossVolley: number
  /** The wait between a round's special bubbles. */
  readonly specialWait: number
  /** The share of that wait before a round's first special. */
  readonly specialFirst: number
  /** A powered defeat's points, times its chain place's DEFEAT_SCORES step. */
  readonly poweredScore: number
  /** Rungs of TREAT_LADDER a powered defeat's treat climbs. */
  readonly poweredSteps: number
}

// ── where a bee's perk came from ─────────────────────────────────────────

export interface PerkSource {
  readonly how: 'power-up' | 'lucky' | 'skill' | 'task' | 'shop' | 'dealt'
  /** The item, task or ladder row it came from, or null. */
  readonly row: string | null
  readonly skill?: SkillKind
}

export interface PlayerState {
  readonly slot: PlayerSlot
  body: Box
  vx: number
  vy: number
  facing: Facing
  grounded: boolean
  /** Seconds left in which a jump still counts after walking off an edge. */
  coyote: number
  /** Seconds left on a jump pressed just before landing. */
  jumpBuffer: number
  phase: PlayerPhase
  /** Seconds since the phase began. */
  phaseTime: number
  /** Seconds of blinking after a respawn, when nothing can hurt the bee. */
  invulnerable: number
  /** Seconds left of the wax shield. */
  shield: number
  blowCooldown: number
  blowBuffer: number
  /** Seconds left of the blowing pose (art). */
  blowPose: number
  /** Whether jump / blow were held on the previous step, to tell a press from a hold. */
  heldJump: boolean
  heldBlow: boolean
  powers: PlayerPowers
  /** This bee's options: the game's own object for its slot, so a change
   *  reaches the bee on its next step. */
  readonly settings: BeeSettings
  /** Seconds jump has been held since this take-off; -1 when no held jump is going. */
  jumpHeld: number
  /** What the bee is doing this step, for the art and the sound. */
  running: boolean
  flying: boolean
  gliding: boolean
  /** Seconds left in which rain has knocked the bee out of the air: no flying or gliding. */
  rainStun: number
  score: number
  /** Bees left, the one in play included. 0: out of the game. */
  lives: number
  /** One flag per letter of LETTER_WORD. */
  letters: boolean[]
  /** The score at which the next extra bee comes. */
  nextExtraLife: number
  /** Distance walked, for the walk cycle (art). */
  stride: number
  /** While carried to the next round: where the bee floats from and to (body top-left). */
  carry: { fromX: number; fromY: number; toX: number; toY: number } | null
  /** Counts toward the skill perks: kept through a lost life and a continue,
   *  new with a new game. */
  skills: SkillCounts
  /** How much of `stride` the walk count has taken in already. */
  strideCounted: number
  /** Perks earned by skill, waiting to grow at the next normal round's start, oldest first. */
  readonly perkQueue: PerkKind[]
  /** Seconds left stuck in web: walking slowly, no flying or gliding. */
  webbed: number
  /** Where each held perk came from; cleared with the perks on a lost life. */
  perkSources: Partial<Record<PerkKind, PerkSource>>
  /** A wax shield bought in the shop, raised at the next round's start; null: none. */
  shieldNext: PerkSource | null
  /** Where the shield up now came from; null: no shield. */
  shieldFrom: PerkSource | null
  /** The share of a full flight left, 1 (full) down to 0. */
  wing: number
  /** Flight seconds in this tank when it was granted, even after a stage resets. */
  wingCapacity: number
  /** Every award this bee earned, the points honey is counted from; never reset by a continue. */
  honeyScore: number
  /** Each perk's stage: 1 when plain, up to PERK_STAGES. */
  perkStages: Record<StagedPerk, number>
  /** The row id of the waggle compass held this round; null: none. */
  compass: string | null
  /** The chosen shot range: an index into RANGE_STOP_OF. */
  rangeStop: number
  /** Whether the range key was held on the previous step. */
  heldRange: boolean
  /** The next trophy's step on TROPHY_LADDER this round: 0 at every round's start (§1.173). */
  trophyStep: number
  /** Seconds before this bee may set off another flourish (FLOURISH_REST, §1.193). */
  flourishRest: number
}

// ── the pests ────────────────────────────────────────────────────────────

export type EnemyPhase = 'entering' | 'active' | 'trapped' | 'stunned' | 'defeated'
export type EnemyAction =
  | 'walk' | 'jump' | 'fall'              // ground pests
  | 'aim' | 'charge' | 'rest'             // beetle and hornet (aim is the telegraph)
  | 'wait' | 'hop'                         // hopper
  | 'fly'                                  // wasp, moth and giant hornet
  | 'drop' | 'hang' | 'climb' | 'crawl'    // spider

export interface EnemyState {
  readonly id: number
  readonly kind: EnemyKind
  body: Box
  /** Giant hornet: its heading times its speed. */
  vx: number
  vy: number
  facing: Facing
  grounded: boolean
  phase: EnemyPhase
  phaseTime: number
  action: EnemyAction
  /** Seconds left in the current action. */
  actionTime: number
  angry: boolean
  /** Seconds before the pest may jump, fire or charge again. */
  cooldown: number
  /** Where the pest stands on the map: an entering pest drops to here. */
  home: { x: number; y: number }
  /** Spider: the point its silk hangs from. Moth: the height it weaves around. */
  anchor: { x: number; y: number }
  /** Moth: the phase of its weave. */
  wave: number
  /** While trapped: the bubble holding it. */
  bubbleId: number
  /** A timed catch, paid only when this bubble is popped. */
  timedCatch?: boolean
  /** While defeated: its place in the chain that defeated it (1-based). */
  chain: number
  /** While defeated: the bee whose chain it was (-1: no bee). */
  defeatedBy: PlayerSlot | -1
  /** While defeated: that bee had its wax shield up as it beat the pest (a
   *  shielded defeat), so the pest lands as a dearer treat. */
  shielded: boolean
  /** While stunned: seconds left. */
  stun: number
  /** While stunned: the pop chain a bee's touch defeats it in. */
  stunChain: number
  /** Spawned by the boss rather than placed on the map. */
  readonly minion: boolean
  /** An Extreme pest made fiercer: its defeat scores and drops more. */
  powered: boolean
  /** While defeated: how it was beaten. A pop lands its treat; any other
   *  cause lands a trophy (§1.173). */
  defeatCause: DefeatCause
}

/** How a pest was beaten: popped out of its bubble, or anything else (a
 *  stinger, the honey, a shield's bump, a stunned touch, a hazard). */
export type DefeatCause = 'pop' | 'other'

/** A won round's tally for one score (§1.171): its digit sum, the treat its
 *  tens digit names, and how many rain. */
export interface Tally {
  readonly sum: number
  readonly kind: TreatKind
  readonly count: number
}

// ── bubbles ──────────────────────────────────────────────────────────────

export type BubblePhase = 'shot' | 'float' | 'popping'
export type BubbleCargo =
  | { readonly type: 'empty' }
  | { readonly type: 'enemy'; readonly enemyId: number }
  | { readonly type: 'letter'; readonly letter: number }
  | { readonly type: 'special'; readonly special: SpecialKind }

export interface BubbleState {
  readonly id: number
  /** The centre. */
  x: number
  y: number
  vx: number
  vy: number
  phase: BubblePhase
  phaseTime: number
  /** Seconds since it was blown or sent up. */
  age: number
  /** Seconds it lives in all; then it bursts by itself. */
  life: number
  /** The bee that blew it; -1 for the letters and specials the round sends up. */
  readonly owner: PlayerSlot | -1
  cargo: BubbleCargo
  /** Seconds the pest inside has been trapped. */
  trapped: number
  /** The pop chain this bubble bursts in (0: not bursting). */
  chainId: number
  /** Who set the burst off (-1: nobody). */
  poppedBy: PlayerSlot | -1
  /** Seconds until a chained burst happens. */
  popDelay: number
  /** Seconds trapped before the pest inside breaks out: set when it is trapped. */
  escapeAt: number
  /** A shot slows to a float: its speed when blown, and how long the slowing lasts. */
  shotSpeed: number
  shotTime: number
  /** Radians above level along the shot's way: 0 is the level shot, more is upward. */
  readonly shotAngle: number
  /** Blown in the boss round: stronger, and it hurts the boss. */
  readonly bossShot: boolean
  /** 0..1 squash from a bee bouncing on it (art). */
  squash: number
  /** Still rising in from below the floor: passes through everything until it is clear. */
  rising: boolean
  /** How many times longer the pest inside sleeps: set when it is trapped (1: the plain nap). */
  trapHold: number
}

// ── items ────────────────────────────────────────────────────────────────

/** How an item came to be in the round. */
export type ItemSource = 'drop' | 'power-up' | 'lucky' | 'skill' | 'task' | 'ladder' | 'keepsake' | 'boss' | 'dealt' | 'tally' | 'trophy' | 'charm'

export interface ItemState {
  readonly id: number
  readonly kind: 'treat' | 'power' | 'keepsake' | 'passive'
  readonly treat: TreatKind | null
  readonly power: PowerUpKind | null
  /** A keepsake item's keepsake; null for every other item. */
  readonly keepsake: KeepsakeKind | null
  /** A passive item's kind and rounds; null for every other item. */
  readonly passive: { readonly kind: PassiveKind; readonly rounds: number } | null
  /** The item, task or ladder row it grew from, or null. */
  readonly row: string | null
  readonly source: ItemSource
  /** A ladder's large prize: drawn bigger. */
  readonly large: boolean
  readonly value: number
  body: Box
  vy: number
  grounded: boolean
  age: number
  readonly life: number
  /** Bonus-room drops hang where the map put them instead of falling. */
  readonly floating: boolean
  /** Dropped by a pest beaten in a shielded defeat: it lands with a wax-gold glint (art). */
  readonly shielded: boolean
}

// ── projectiles and specials ─────────────────────────────────────────────

/** A hornet's stinger and the boss's scales hurt bees; a bee's own stinger
 *  (shot when it pops a stinger bubble), the thunder flower's sparks and the
 *  pollen burst's shots beat pests. A pollen shot is spent on the first pest
 *  it beats (§1.182). */
export type ProjectileKind = 'stinger' | 'scale' | 'spark' | 'web' | 'bee-stinger' | 'pollen'

/** A swarm call's swarm (§1.182): a band of small bees the height of the
 *  view crossing it from the taker's side. Its leading edge sets out at that
 *  side's edge and reaches the other side in SWARM_SWEEP. Each step it sweeps
 *  the strip between `from` and `x` (interactions.sweepWithSwarm). The world
 *  holds it in `swarms` until it is spent. */
export interface SwarmSweep {
  readonly owner: PlayerSlot
  readonly chainId: number
  readonly direction: Facing
  /** Where the leading edge set out: the edge of the taker's side. */
  readonly start: number
  /** The leading edge now, and where it was a step ago. */
  x: number
  from: number
  age: number
  /** Set once it has hit a wandering boss (SWARM_BOSS_SOAK hits, once). */
  soaked: boolean
  /** Set on the step it reaches the far edge (that step's strip is still swept). */
  spent: boolean
}

export interface ProjectileState {
  readonly id: number
  readonly kind: ProjectileKind
  body: Box
  vx: number
  vy: number
  age: number
  /** A bee's stinger and sparks belong to the bee whose chain or flower sent
   *  them (-1: no bee); a hornet's stingers and scales to nobody (-1). */
  readonly owner: PlayerSlot | -1
  /** A bee's stinger and sparks: the chain their defeats score in (0 for a hornet's stingers and scales). */
  readonly chainId: number
  /** Set when it is done; removed at the end of the step. */
  spent: boolean
  /** An aimed bee stinger: the pest it steers to, and how far it has turned
   *  in all. Null for every other projectile. */
  aim: { readonly enemyId: number; turned: number } | null
}

/** One aimed stinger: the way it sets out (one of dx, dy is 0), its pest,
 *  and that pest's centre when aimed. */
export interface StingerAim {
  readonly dx: -1 | 0 | 1
  readonly dy: -1 | 0 | 1
  readonly enemyId: number
  readonly x: number
  readonly y: number
}

export interface FloodState {
  readonly id: number
  readonly owner: PlayerSlot | -1
  readonly chainId: number
  direction: Facing
  /** The leading point of the honey. */
  head: { x: number; y: number }
  falling: boolean
  /** Recent head positions, newest first: the honey's body. */
  trail: { x: number; y: number }[]
  age: number
  /** Seconds left before it drains away. */
  life: number
  spent: boolean
}

export interface ChaserState {
  readonly id: number
  /** The centre. */
  x: number
  y: number
  vx: number
  vy: number
  age: number
  speed: number
  /** 0..1: fades in when it arrives and out when it is dismissed. */
  presence: number
  leaving: boolean
}

/** 'flying' and 'telegraph' stay the wax moth's own; every world boss plays in 'active'. */
export type BossPhase = 'entering' | 'flying' | 'telegraph' | 'active' | 'dying'
/** What a world boss is doing while active. The wax moth keeps 'fly'. */
export type BossMove =
  | 'walk' | 'aim' | 'charge' | 'rest' | 'hop'      // stag beetle, bullfrog, mantis
  | 'crawl' | 'climb'                                // caterpillar, orb spider
  | 'fly' | 'call'                                   // the hornet
  | 'wait' | 'tongue'                                // bullfrog
  | 'leap' | 'slash'                                 // mantis
  | 'drop' | 'hang'                                  // orb spider
  | 'drift' | 'puff' | 'rain' | 'bolt'               // storm cloud
  | 'dive' | 'rally' | 'volley'                      // the hornet
/** An attack a world boss announces (sound and effects). The wax moth keeps 'boss-storm'. */
export type BossAttack =
  | 'charge' | 'hop' | 'climb' | 'call' | 'tongue' | 'leap' | 'slash' | 'drop' | 'spit'
  | 'puff' | 'rain' | 'aim' | 'bolt' | 'fly' | 'dive' | 'rally' | 'volley'

export interface BossState {
  readonly kind: BossKind
  body: Box
  vx: number
  vy: number
  hp: number
  readonly maxHp: number
  phase: BossPhase
  phaseTime: number
  /** Seconds to its next timed attack: the wax moth's storm. */
  stormTimer: number
  /** Seconds to its next minion: the wax moth's moth, the hornet's call. */
  spawnTimer: number
  /** Seconds of the white flash after a hit. */
  flash: number
  facing: Facing
  defeated: boolean
  /** A world boss's move while active, and seconds left in it (0: decide now). */
  move: BossMove
  moveTime: number
  /** Seconds before it may use its main attack again. */
  cooldown: number
  /** Standing on a block (ground bosses). */
  grounded: boolean
  /** The caterpillar's body segments behind its head, nearest first. Empty for every other boss. */
  parts: Box[]
  /** Points the caterpillar's head passed, newest first. */
  trail: { x: number; y: number }[]
  /** A blow that hurts a bee while it lasts (the frog's tongue, the mantis's slash); null otherwise. */
  strike: Box | null
  /** The orb spider's silk point on the lid. */
  anchor: { x: number; y: number }
  /** Where an attack is aimed: a bee's centre when it began. */
  target: { x: number; y: number }
  /** The hornet's stage; 1 for every other boss. */
  stage: number
  /** A wandering boss: it leaves at half health instead of falling. */
  wandering: boolean
}

/** How a boss detour sets its boss up: its health (null: the boss's own), and whether it wanders. */
export interface BossAppearance {
  readonly health: number | null
  readonly wandering: boolean
}

/** A box that hurts a bee, drawn in by `inset` on each side. */
export interface BossHazard {
  readonly box: Box
  readonly inset: number
}

// ── the maze gate (in a cleared normal round) ────────────────────────────

export interface MazeGateState {
  /** The world row id whose maze it opens. */
  readonly world: string
  /** MAZE_GATE_SIZE square, standing on a resting spot. */
  readonly body: Box
  /** Seconds left before it closes. */
  timer: number
  /** The bee that went in, or -1. */
  takenBy: PlayerSlot | -1
}

// ── the maze ─────────────────────────────────────────────────────────────

export interface MazeWalker {
  readonly slot: PlayerSlot
  /** The hex it stands on, or is stepping from. */
  col: number
  row: number
  /** The hex it is stepping to; equal to col,row when it stands still. */
  toCol: number
  toRow: number
  /** 0..1 along the step. */
  progress: number
  facing: Facing
  /** A step pressed while another was under way: taken when it ends. */
  queued: HexDirection | null
  /** The way its keys asked last step, to tell a press from a hold. */
  wanted: HexDirection | null
  /** Keys held when the maze began move nothing until they are let go. */
  waitRelease: boolean
  /** Seconds left going through a door: it sinks into one and rises from the other. */
  doorTime: number
  /** Where the door it is in sends it. */
  doorCol: number
  doorRow: number
}

export interface MazeState {
  readonly parsed: ParsedMaze
  /** Seconds left; it stops when the maze is done. */
  clock: number
  /** The clock it started with. */
  readonly total: number
  /** Seconds since play began in the maze: drifting doors cycle on it. */
  time: number
  readonly walkers: MazeWalker[]
  /** Per hex (hexKey): nectar still lying there. */
  readonly nectar: boolean[]
  nectarTaken: number
  /** Per hex (hexKey): seen by a bee. Only a dark maze reads it. */
  readonly seen: boolean[]
  /** Who reached the treasure; -1 while nobody has. */
  finder: PlayerSlot | -1
  /** Over: the treasure found or the clock run out. */
  done: boolean
  /** The whole second the last tick sounded at (0: none yet). */
  lastTick: number
}

// ── the campaign plan's shapes (here, so the engine never imports parts/) ──

export type SlotTier = 'easy' | 'hard'
export interface SectionLayout {
  readonly id: string
  readonly name: string
  readonly slots: number
  readonly fixed: readonly number[]
  readonly tall: readonly number[]
  readonly easy: readonly number[]
  readonly hard: readonly number[]
  readonly gate: number | null
  readonly challenge: number | null
  readonly wander: number | null
  readonly bonus: number | null
  readonly keepsakes: readonly [number, number, number] | null
  readonly tasks: readonly number[]
}
export type BossClass = 'main' | 'intermittent'
/** What an item row does. */
export type ItemEffect = BeeSwitch | PowerUpKind | PassiveKind | 'extra-bee' | 'keepsake-hint'
/** Every item effect. Specs test membership, never an index. */
export const ITEM_EFFECTS: readonly ItemEffect[] = Object.freeze([
  ...BEE_SWITCHES.filter(effect => effect !== 'reed-pipe'),
  'wax-shield', 'thunder-flower', 'dandelion', 'extra-bee', 'keepsake-hint',
  'hushbell', 'waggle-compass', 'reed-pipe', 'swarm-call', 'pollen-burst',
] as ItemEffect[])
/** What the shop may sell: the eight first perks, the wax shield, an extra bee and a keepsake hint. */
export const SHOP_EFFECTS: readonly ItemEffect[] = Object.freeze([
  'nectar', 'shoe', 'wings', 'umbrella', 'clover', 'mint', 'thistle', 'rose', 'wax-shield', 'extra-bee', 'keepsake-hint',
] as ItemEffect[])

export interface PlannedItem {
  readonly id: string
  readonly name: string
  readonly does: string
  readonly effect: ItemEffect
  readonly look: ItemEffect
  readonly weight: number
}
export interface PlannedOffer {
  readonly item: PlannedItem
  readonly price: number
}
export interface KeepsakeEntry {
  readonly look: KeepsakeKind
  readonly name: string
}
export interface KeepsakeSetRow {
  readonly id: string
  readonly keepsakes: readonly [KeepsakeEntry, KeepsakeEntry, KeepsakeEntry]
}
export interface LadderStep {
  readonly look: TreatKind
  readonly value: number
}
export interface LadderLarge {
  readonly look: TreatKind
  readonly base: number
  readonly perClimb: number
}
export interface LadderRow {
  readonly id: string
  readonly steps: readonly LadderStep[]
  readonly large: LadderLarge
}

// ── round tasks and the points ladder ────────────────────────────────────

export type TaskWord = 'chain' | 'quick-clear' | 'no-floor' | 'letters' | 'trap' | 'few-blows' | 'treats' | 'bounces' | 'unhurt' | 'specials'
export const TASK_WORDS: readonly TaskWord[] = Object.freeze([
  'chain', 'quick-clear', 'no-floor', 'letters', 'trap', 'few-blows', 'treats', 'bounces', 'unhurt', 'specials',
] as const)
export type TaskReward =
  | { readonly kind: 'item'; readonly item: string; readonly effect: DrawnPowerUp }
  | { readonly kind: 'points'; readonly look: TreatKind; readonly value: number }
export interface TaskState {
  readonly row: string
  readonly word: TaskWord
  readonly count: number
  readonly seconds: number
  readonly pest: EnemyKind | null
  readonly reward: TaskReward
  progress: number
  clock: number
  state: 'open' | 'done' | 'missed'
  /** Per bee: set the first time it is airborne or stands off the floor row. */
  floorArmed: [boolean, boolean]
  /** The round's playTime when it was missed; null while open or done. */
  missedAt: number | null
}
export interface LadderState {
  readonly row: string
  readonly look: TreatKind
  readonly value: number
  readonly step: number
  readonly large: boolean
  grown: boolean
  taken: boolean
}
/** An in-play growth waiting its turn: at most one grows a step. */
export type Growth =
  | { readonly kind: 'keepsake'; readonly keepsake: KeepsakeKind; readonly x: number; readonly y: number }
  | { readonly kind: 'reward'; readonly reward: TaskReward; readonly row: string; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  | { readonly kind: 'ladder' }
  | { readonly kind: 'passive'; readonly passive: PassiveKind; readonly row: string; readonly rounds: number }
  | { readonly kind: 'compass'; readonly row: string }
  | { readonly kind: 'reed'; readonly row: string }
export type DetourKind = 'maze' | 'wander' | 'bonus' | 'boss' | 'gem' | 'shop'

// ── goal climbs ──────────────────────────────────────────────────────────

export interface ClimbState {
  readonly goal: GoalKind
  /** The hive door's box, an actor box at its cell. */
  readonly door: Box
  /** True once a bee may enter (keys: every key taken; the rest: from the start). */
  doorOpen: boolean
  readonly keys: readonly Box[]
  readonly keysTaken: boolean[]
  readonly levers: readonly Box[]
  readonly leversPulled: boolean[]
  /** One flag a band, top band first: its gates are open. */
  readonly bandsOpen: boolean[]
  readonly bandOpenedAt: (number | null)[]
  /** The tide's surface (world y); below the floor until it rises. */
  tide: number
  /** The royal jelly: where it is, its fall, and who carries it (-1: nobody). */
  readonly jar: { readonly body: Box; vy: number; holder: PlayerSlot | -1; droppedBy: PlayerSlot | -1; home: boolean } | null
  /** Each bee's last standing place, for its respawn. */
  readonly footholds: [{ x: number; y: number } | null, { x: number; y: number } | null]
  /** The slot of the bee that entered the door, or -1. */
  entered: PlayerSlot | -1
  /** Has the tide's warning sounded for this approach? */
  tideWarned: boolean
}
export type ClimbPhase = 'key' | 'open' | 'lever' | 'gate' | 'take' | 'drop' | 'tide' | 'tide-near' | 'wash' | 'enter'
/** What set off a flourish (§1.193): a strike item that acts at once, a perk
 *  raised to stage III, or the round's first top trophy. */
export type FlourishKind = 'swarm-call' | 'pollen-burst' | 'thunder-flower' | 'perk-stage' | 'trophy'
/** A flourish's hold (§1.194): while `left` is above 0 the step advances
 *  nothing but `left`, and the bees' presses are latched for the step after. */
export interface FlourishState {
  readonly player: PlayerSlot
  readonly kind: FlourishKind
  /** Seconds of the hold still to run. */
  left: number
}
/** A goal climb as the HUD reads it. */
export interface ClimbReadout {
  readonly goal: GoalKind
  /** Taken, needed. */
  readonly keys: readonly [number, number]
  /** Pulled, in all. */
  readonly levers: readonly [number, number]
  readonly jar: 'waiting' | 'held' | 'dropped' | 'home' | null
  /** Rows between the tide and the lowest playing bee's feet; null outside a tide climb. */
  readonly tideRows: number | null
  readonly doorOpen: boolean
  /** Rows from the lowest playing bee up to the door. */
  readonly doorRows: number
}

// ── one round in play ────────────────────────────────────────────────────

export interface HurryState {
  /** The play time at which the round hurries. */
  readonly at: number
  triggered: boolean
  /** The play time of the next puff of smoke. */
  nextChaser: number
}

/** A treat room's clock and count (a bonus room or a gem room). */
export interface BonusState {
  /** Seconds left. */
  timer: number
  readonly total: number
  collected: number
}

/** Where a round's gusts are: still, warning (the leaves stir), or blowing. */
export type GustPhase = 'calm' | 'warn' | 'blow'

/** One raindrop, held by the tip it falls on. */
export interface RainDrop {
  readonly id: number
  x: number
  y: number
}

/** A round's wind and rain. Without weather it stays calm with no drops. */
export interface WeatherState {
  /** The round's weather; null: still air. */
  readonly kind: WeatherKind | null
  gust: GustPhase
  /** Seconds left in this gust phase. */
  gustTime: number
  /** Which way the gust blows, or will once its warning is over. */
  direction: Facing
  /** Seconds to the next raindrop (a storm only). */
  rainTimer: number
  drops: RainDrop[]
}

export interface World {
  /** This round's place in the campaign it was laid out from. Once useRounds
   *  brings another campaign, the game's roundIndex (not this) is its place. */
  readonly index: number
  readonly definition: RoundDefinition
  readonly round: ParsedRound
  /** Not readonly: a goal climb's opened band swaps it. */
  terrain: Terrain
  /** 1 on the first time through the campaign, 2 on the second… */
  readonly lap: number
  readonly random: Random
  /** The top of the part of the round on screen, in world units: always 0 in
   *  a one-screen round. */
  viewTop: number
  weather: WeatherState
  players: PlayerState[]
  enemies: EnemyState[]
  bubbles: BubbleState[]
  projectiles: ProjectileState[]
  floods: FloodState[]
  items: ItemState[]
  chasers: ChaserState[]
  boss: BossState | null
  /** Seconds since the world was made (the intro included). */
  time: number
  /** Seconds of play (intro, clear and transition excluded). */
  playTime: number
  hurry: HurryState
  bonus: BonusState | null
  /** Seconds to the next letter chance and the next special bubble. */
  letterTimer: number
  specialTimer: number
  powerUpDone: boolean
  /** Defeats so far in each live chain, by chain id. */
  chains: Map<number, number>
  nextChainId: number
  nextId: number
  /** Would a dandelion picked up here carry the bees ahead? False where a
   *  warp would reach the boss or the campaign's end, and once a warp is
   *  kept in the round (warps do not add up). The game keeps it in
   *  step with its campaign; a power-up drawn by weight is a dandelion only
   *  where it is true. */
  warpAllowed: boolean
  /** Requests the game acts on after the step: rounds to warp ahead, a word completed. */
  warp: number
  wordComplete: boolean
  /** The stir: the highest thistle stage a bee in play holds switched on, in
   *  a normal room; 0 when none does. The pests walk faster and nap shorter
   *  while it is above 0 (STIR_PACE_OF, STIR_NAP_OF). Set by tendStir. */
  stir: number
  /** The run this round belongs to: the game's own object, shared by every round. */
  readonly run: RunState
  /** The keepsake this round may grow; null in most rounds. */
  keepsake: KeepsakeChance | null
  /** The glowing gate to the world's hive maze, open during a clear; null otherwise. */
  mazeGate: MazeGateState | null
  /** The hive maze, in a 'maze' room; null in every other room. */
  maze: MazeState | null
  task: TaskState | null
  ladder: LadderState | null
  /** In-play growths waiting their turn: at most one grows a step. */
  readonly growths: Growth[]
  /** The plan's growable items, or null (flat mode: POWER_UP_WEIGHTS). */
  readonly growable: readonly PlannedItem[] | null
  readonly difficulty: Difficulty
  /** How many times longer a trapped pest sleeps in this round (1: the plain nap). */
  readonly trapHold: number
  passiveDue: PassiveDue | null
  compassDue: { readonly row: string; readonly at: number; pushed: boolean } | null
  /** Where the next special bubble rises (a compass brought it); null: drawn as always. */
  specialRiseX: number | null
  reedDue: { readonly row: string; readonly at: number; pushed: boolean } | null
  /** A goal climb's state; null in every other round. */
  climb: ClimbState | null
  /** A flourish holding the world still (§1.194); null when none plays. */
  flourish: FlourishState | null
  /** Seconds of the ease out after a hold (FLOURISH_OUT): no pest hurts a bee
   *  while it runs (§1.194). */
  flourishOut: number
  /** False when the player chose flourishes Off (§1.195): no hold plays. */
  flourishHolds: boolean
  /** True once this round's top trophy has set off its flourish (§1.193). */
  topTrophyFlourished: boolean
  /** The swarm calls' swarms crossing the round (§1.182). */
  swarms: SwarmSweep[]
  /** The round's charm (§1.190): its colour and whether a bee took it; null
   *  in a round with none. */
  charm: { readonly colour: CharmColour; taken: boolean } | null
  /** What happened this step, for the sound and the art. */
  events: GameEvent[]
}

// ── what happened ────────────────────────────────────────────────────────

export type GameEvent =
  /** `index`, here and on round-clear and transition, is a place in game.rounds. */
  | { readonly type: 'round-start'; readonly index: number }
  | { readonly type: 'jump'; readonly player: PlayerSlot }
  | { readonly type: 'blow'; readonly player: PlayerSlot }
  | { readonly type: 'bounce'; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  /** `player`: the bubble's owner. */
  | { readonly type: 'trap'; readonly kind: EnemyKind; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number }
  /** `player`: the bee that set the burst off. */
  | { readonly type: 'pop'; readonly cargo: BubbleCargo['type']; readonly chain: number; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number }
  | { readonly type: 'escape'; readonly kind: EnemyKind; readonly x: number; readonly y: number }
  /** `shielded`: the bee had its wax shield up as it beat the pest. `factor`:
   *  what a powered defeat multiplied its points by (1: none). */
  | { readonly type: 'defeat'; readonly kind: EnemyKind; readonly chain: number; readonly score: number; readonly player: PlayerSlot | -1; readonly shielded: boolean; readonly factor: number; readonly x: number; readonly y: number }
  /** `shielded`: the treat of a shielded defeat. */
  | { readonly type: 'treat'; readonly treat: TreatKind; readonly shielded: boolean; readonly x: number; readonly y: number }
  | { readonly type: 'power-up'; readonly power: PowerUpKind; readonly x: number; readonly y: number }
  | { readonly type: 'collect'; readonly player: PlayerSlot; readonly item: TreatKind | PowerUpKind; readonly value: number; readonly source: ItemSource; readonly x: number; readonly y: number }
  | { readonly type: 'letter'; readonly player: PlayerSlot; readonly letter: number }
  | { readonly type: 'word'; readonly player: PlayerSlot }
  | { readonly type: 'extra-life'; readonly player: PlayerSlot }
  | { readonly type: 'death'; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  | { readonly type: 'respawn'; readonly player: PlayerSlot }
  | { readonly type: 'hurry' }
  | { readonly type: 'chaser'; readonly x: number; readonly y: number }
  /** A special was released for `player` (-1: no bee). x, y is where it
   *  started: for a stinger, the popping bee's middle (the bubble's when no
   *  bee in play shot it). */
  | { readonly type: 'special'; readonly special: SpecialKind; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number }
  | { readonly type: 'stun' }
  | { readonly type: 'shoot'; readonly projectile: ProjectileKind; readonly x: number; readonly y: number }
  | { readonly type: 'boss-hit'; readonly hp: number; readonly x: number; readonly y: number }
  | { readonly type: 'boss-storm'; readonly x: number; readonly y: number }
  | { readonly type: 'boss-defeated'; readonly x: number; readonly y: number }
  | { readonly type: 'round-clear'; readonly index: number }
  | { readonly type: 'bonus-perfect'; readonly score: number }
  | { readonly type: 'warp'; readonly rounds: number }
  | { readonly type: 'transition'; readonly from: number; readonly to: number }
  | { readonly type: 'game-over' }
  | { readonly type: 'ending'; readonly lap: number }
  /** Something bounced off a trampoline: a bee, or (player -1) a pest or an item. */
  | { readonly type: 'trampoline'; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number }
  /** A bee's flight (wings) or glide (umbrella) began this step. */
  | { readonly type: 'fly'; readonly player: PlayerSlot }
  | { readonly type: 'glide'; readonly player: PlayerSlot }
  /** A gust warns, starts to blow or dies down; `direction` is the way it blows. */
  | { readonly type: 'gust'; readonly phase: 'warn' | 'start' | 'end'; readonly direction: Facing }
  /** A raindrop knocked a flying or gliding bee down; x, y is where it hit. */
  | { readonly type: 'rain-hit'; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  /** The stir changed: `stage` is the new one, `from` the one before (0: calm). */
  | { readonly type: 'stir'; readonly stage: number; readonly from: number }
  /** A flourish began: the world holds still around this bee (§1.194). */
  | { readonly type: 'flourish'; readonly player: PlayerSlot; readonly kind: FlourishKind }
  /** A won round's tally for a bee (§1.171): its score's digit sum, and the treats it rains. */
  | { readonly type: 'tally'; readonly player: PlayerSlot; readonly sum: number; readonly kind: TreatKind; readonly count: number }
  /** A defeat without a pop dropped a trophy: `step` is its place on TROPHY_LADDER, from 1 (§1.173). */
  | { readonly type: 'trophy'; readonly player: PlayerSlot; readonly step: number; readonly x: number; readonly y: number }
  /** A bee's lucky score brought its secret into this round; x, y is the bee. */
  | { readonly type: 'lucky'; readonly player: PlayerSlot; readonly secret: LuckySecret; readonly x: number; readonly y: number }
  /** A bee's stinger struck: a pest it beat (x, y the pest's middle), or the
   *  solid block it ended on (x, y its point). `player` is the bee it was. */
  | { readonly type: 'stinger-hit'; readonly player: PlayerSlot | -1; readonly target: 'pest' | 'block'; readonly x: number; readonly y: number }
  /** A bee's points filled honey pots: `pots` new, the jar now holds `jar`. */
  | { readonly type: 'honey'; readonly player: PlayerSlot; readonly pots: number; readonly jar: number; readonly x: number; readonly y: number }
  | { readonly type: 'shop'; readonly phase: 'open' | 'close' }
  | { readonly type: 'buy'; readonly player: PlayerSlot; readonly item: string; readonly effect: ItemEffect; readonly price: number; readonly jar: number }
  | { readonly type: 'buy-refused'; readonly player: PlayerSlot; readonly item: string }
  | { readonly type: 'task'; readonly phase: 'done' | 'missed'; readonly word: TaskWord; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number }
  | { readonly type: 'ladder'; readonly phase: 'grow' | 'take' | 'miss'; readonly step: number; readonly value: number; readonly large: boolean; readonly x: number; readonly y: number }
  /** A skill count passed its milestone: its perk grows next normal round. x, y is the bee. */
  | { readonly type: 'skill'; readonly player: PlayerSlot; readonly skill: SkillKind; readonly perk: PerkKind; readonly x: number; readonly y: number }
  | { readonly type: 'keepsake-grow'; readonly keepsake: KeepsakeKind; readonly x: number; readonly y: number }
  | { readonly type: 'keepsake'; readonly player: PlayerSlot; readonly keepsake: KeepsakeKind; readonly value: number; readonly x: number; readonly y: number }
  /** A world's three keepsakes are held. `world` is its row id; x, y the bee that found the last. */
  | { readonly type: 'keepsake-set'; readonly world: string; readonly x: number; readonly y: number }
  | { readonly type: 'boss-attack'; readonly boss: BossKind; readonly attack: BossAttack; readonly x: number; readonly y: number }
  /** The caterpillar shed a segment. */
  | { readonly type: 'boss-shed'; readonly x: number; readonly y: number }
  | { readonly type: 'web-hit'; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  | { readonly type: 'maze-gate'; readonly phase: 'open' | 'enter' | 'close'; readonly x: number; readonly y: number }
  | { readonly type: 'maze-door'; readonly player: PlayerSlot; readonly door: 'two-way' | 'one-way' | 'drift'; readonly x: number; readonly y: number; readonly toX: number; readonly toY: number }
  | { readonly type: 'maze-nectar'; readonly player: PlayerSlot; readonly value: number; readonly x: number; readonly y: number }
  | { readonly type: 'maze-treasure'; readonly player: PlayerSlot; readonly value: number; readonly x: number; readonly y: number }
  /** In the maze's last seconds, each whole second (seconds left, rounded up). */
  | { readonly type: 'maze-tick'; readonly seconds: number }
  | { readonly type: 'maze-clear'; readonly result: 'treasure' | 'time'; readonly bonus: number }
  /** The wing tank ran out. */
  | { readonly type: 'wing'; readonly player: PlayerSlot }
  | { readonly type: 'passive'; readonly phase: 'grow'; readonly kind: PassiveKind; readonly rounds: number; readonly x: number; readonly y: number }
  | { readonly type: 'passive'; readonly phase: 'gain'; readonly kind: PassiveKind; readonly rounds: number; readonly roundsLeft: number; readonly changed: boolean; readonly player: PlayerSlot; readonly x: number; readonly y: number }
  | { readonly type: 'passive'; readonly phase: 'count'; readonly kind: PassiveKind; readonly roundsLeft: number }
  | { readonly type: 'passive'; readonly phase: 'expire'; readonly kind: PassiveKind }
  /** A repeat pickup raised a perk's stage. */
  | { readonly type: 'perk-stage'; readonly player: PlayerSlot; readonly perk: StagedPerk; readonly stage: number; readonly x: number; readonly y: number }
  /** A compass volley: after its 'shoot's, before 'special'. */
  | { readonly type: 'aimed-stingers'; readonly player: PlayerSlot; readonly x: number; readonly y: number; readonly aims: readonly StingerAim[] }
  /** A range press: the stop now chosen, whether any range is unlocked, and the reach. */
  | { readonly type: 'range'; readonly player: PlayerSlot; readonly stop: number; readonly unlocked: boolean; readonly reach: number; readonly facing: -1 | 1; readonly x: number; readonly y: number }
  | { readonly type: 'climb'; readonly phase: ClimbPhase; readonly player: PlayerSlot | -1; readonly x: number; readonly y: number; readonly count: number }
  /** A bee took a swarm call: the hive's swarm sets out from its side (§1.182). */
  | { readonly type: 'swarm'; readonly player: PlayerSlot }
  /** A bee took a pollen burst: its shots leave it (§1.182). */
  | { readonly type: 'pollen-burst'; readonly player: PlayerSlot }
  /** A bee took the round's charm (§1.190). */
  | { readonly type: 'charm'; readonly player: PlayerSlot; readonly colour: CharmColour }

// ── the game as a reader sees it ─────────────────────────────────────────

export type GameState = 'ready' | 'intro' | 'playing' | 'clear' | 'transition' | 'gameover' | 'ending' | 'shop'

/** Where the bees are in the campaign plan. */
export interface SlotView {
  readonly world: string
  readonly worldName: string
  readonly slot: number
  readonly slots: number
  readonly tier: SlotTier | 'fixed'
}

export interface ShopState {
  readonly offers: readonly PlannedOffer[]
  /** Each bee's cursor: an offer index, or offers.length for "Leave". */
  readonly cursor: [number, number]
  /** What each bee bought this visit (item ids). */
  readonly bought: [string[], string[]]
  readonly ready: [boolean, boolean]
  time: number
  /** Each bee's input on the step before, so a key held on entry is not a press. */
  prev: [PlayerInput | null, PlayerInput | null]
}
export type ShopOfferState = 'open' | 'bought' | 'held' | 'full' | 'dear' | 'off'
export interface ShopOfferView {
  readonly item: PlannedItem
  readonly price: number
  /** Per bee. */
  readonly state: readonly ShopOfferState[]
}
export interface ShopReadout {
  readonly offers: readonly ShopOfferView[]
  readonly cursor: readonly [number, number]
  readonly ready: readonly [boolean, boolean]
  readonly timeLeft: number
}

export interface TransitionView {
  /** 0 when the old round starts to leave, 1 when the new one has arrived. */
  readonly progress: number
  readonly from: World
  readonly to: World
  /** A tall round going straight on to a boss or wander detour: the view keeps scrolling up. */
  readonly rise: boolean
}

/** Everything the art, the sound and the shell read off a running game. */
export interface GameReadout {
  readonly state: GameState
  /** Seconds since the state began. */
  readonly stateTime: number
  readonly world: World
  readonly transition: TransitionView | null
  readonly players: readonly PlayerState[]
  readonly playerCount: number
  readonly roundIndex: number
  readonly lap: number
  readonly rounds: readonly RoundDefinition[]
  /** After a game over: seconds left to continue (0 once it has run out). */
  readonly continueTime: number
  /** The world's stir (World.stir): 0 when the pests are calm. */
  readonly stir: number
  /** The detour in play, if any; roundIndex is then the campaign round it follows. */
  readonly detour: DetourKind | null
  /** Honey pots in the jar. */
  readonly honey: number
  /** The run's seed. */
  readonly seed: number
  readonly shop: ShopReadout | null
  /** Null in flat mode. */
  readonly slot: SlotView | null
  /** The last boss fought this lap. */
  readonly lastBoss: BossKind | null
  readonly difficulty: Difficulty
  /** Continues left in this world (Infinity: no limit). */
  readonly continuesLeft: number
  readonly passives: readonly Readonly<PassiveState>[]
  /** Words on how long trapped pests sleep here; null: the plain nap. */
  readonly trapHoldNote: string | null
  /** Seconds the clear lasts. */
  readonly clearLength: number
  readonly climb: ClimbReadout | null
  /** The round's charm (World.charm); null in a round with none. */
  readonly charm: { readonly colour: CharmColour; readonly taken: boolean } | null
  /** Plan mode, a campaign round of a world with a keepsake set: its three
   *  keepsakes and which the run holds (d§4.3). Null otherwise. */
  readonly keepsakeSlots: readonly KeepsakeSlotView[] | null
}

/** One keepsake slot under a banner or a clear card (d§4.3). */
export interface KeepsakeSlotView {
  readonly look: KeepsakeKind
  readonly held: boolean
}
