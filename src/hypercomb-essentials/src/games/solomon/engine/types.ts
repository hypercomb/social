// games/solomon/engine/types.ts
//
// The room engine's plain data. A `RoomWorld` is everything one room is while
// it plays: the systems in this folder read and write it, and the `Engine`
// facade exposes it field by field. Nothing here does any work.

import type {
  Cell, CombatSkillId, EnemyKind, ItemSpawn, LevelDef, MirrorKind, SpellKind, WeaponKind,
} from '../rooms/room-format.js'
import { CLASSIC_CANDLE_BURN, DROP_KILL_TILES, FAIRIES_PER_LIFE, RESONANCE_CELLS, SCROLL_CAP } from './constants.js'
import type { RoomEvent } from './events.js'
import { DEFAULT_SEED, type Random } from './random.js'
import type { BossState, DangerState } from './tower-types.js'

export type GameState = 'playing' | 'won' | 'dead' | 'gameover' | 'complete'

/** A moving box: the hero, a foe. */
export interface Body { x: number; y: number; w: number; h: number; vx: number; vy: number }

/** Each foe's machine uses a few of these. `'stagger'` belongs to the close
 *  fight: a hit that does not kill (or a parry) freezes the foe's own mind for
 *  a beat while gravity keeps pulling, just as `'stun'` does. New words are
 *  only ever appended: a saved room carries them. */
export type EnemyState =
  | 'patrol' | 'chase' | 'scan' | 'windup' | 'punch' | 'attack' | 'recover' | 'flee'
  | 'hover' | 'align' | 'swoop' | 'rise' | 'drift' | 'dart' | 'hunt' | 'stun' | 'stagger'

/** How a foe died: the shells pick sounds and bursts by it; 'expire' scores
 *  nothing; 'blade' and 'spell' are the close fight's own kills. */
export type KillCause = 'crush' | 'drop' | 'fire' | 'expire' | 'blade' | 'spell'

/** Why the hero lost a life. */
export type LifeLostCause = 'candle' | 'fall' | 'foe' | 'shot' | 'hurt'

export interface Enemy extends Body {
  kind: EnemyKind
  dir: 1 | -1
  alive: boolean
  /** Seconds left of the flattened body after a kill. */
  squash: number
  /** Animation phase; moves while the foe moves. */
  anim: number
  /** Attack cadence (shots, charges, swoops by kind). */
  fireCd: number
  /** The imp's rest between punches. */
  smashCd: number
  /** An echo's fade countdown (0 = never fades). */
  ttl: number
  /** Its height when it left the ground, for the drop kill. */
  airY: number | null
  state: EnemyState
  /** Seconds left in the current state. */
  stateT: number
  /** 0..1, how close the next attack is: the art's windup cue. */
  telegraph: number
  /** The locked unit vector of a dart or a swoop. */
  lockX: number
  lockY: number
  /** The owlet's hover height. */
  homeY: number
  /** The fizz's bounce tally toward its charge. */
  bounces: number
  /** Close-fight hits it survives before a kill. */
  guard: number
}

/** The five foe kinds a Hush can mark. Every other kind is untouched by it. */
export const FIGHTERS = new Set<EnemyKind>(['goblin', 'gargoil', 'dragon', 'saramandor', 'neul'])

export type BattlePhase = 'closing' | 'exchange' | 'parting'
export type BattleEnd = 'won' | 'parted' | 'hurt' | 'stalemate'
/** The live Hush: `k` is the 0..1 time lock (eased on the way in, straight on
 *  the way out); `t` is seconds in this phase; `age` is seconds since it
 *  opened; `partedFor` counts seconds beyond HUSH_BREAK toward parting; `end`
 *  is set the moment an ending is decided, one step before `battle` empties. */
export interface Battle { foe: Enemy; phase: BattlePhase; t: number; age: number; k: number; partedFor: number; end: BattleEnd | null }

export interface Item extends ItemSpawn { taken: boolean; reveal: number }

/** A freed wisp: it bobs where it was freed (or drifts toward sleeping magic)
 *  until the hero catches it. */
export interface Fairy { x: number; y: number; phase: number; taken: boolean }

export interface Mirror extends Cell {
  cd: number
  kind: MirrorKind
  /** Spawns so far: the direction alternates. */
  count: number
  /** 0..1 glow before the next spawn. */
  telegraph: number
}

/** An ember: a sideways shot. A plain one dies on the first foe it hits; a
 *  brimming one goes through every foe in its path. */
export interface Fireball { x: number; y: number; vx: number; life: number; super: boolean }

/** A foe's shot. Breaks stones, kills the hero. */
export interface Shot { x: number; y: number; vx: number; life: number }

/** The thrown sling disc: out to its range, then home to the hero. */
export interface Sling { x: number; y: number; vx: number; life: number; hit: Set<Enemy> }

/** The hero's drawn pose, worked out every step. */
export type PlayerAnim = 'idle' | 'run' | 'skid' | 'jump' | 'apex' | 'fall' | 'duck' | 'duckWalk' | 'land'

/** Held input: the shells write it from key events. Jump's press and release
 *  both matter: letting go cuts a rising arc short. */
export interface RoomInput { left: boolean; right: boolean; down: boolean; jump: boolean }

/** How a room plays. Every legacy room plays under CLASSIC_RULES, bit for bit. */
export interface RoomRules {
  /** 1 = classic; 0 = a landing; 0.4..1 in the Tower. */
  readonly candleBurn: number
  /** true: the resonance hum and the wisp drift. */
  readonly dowsing: boolean
  /** true: the Hush slow tempo. false removes ONLY the tempo; duels and soft contact stay. */
  readonly hushSlow: boolean
  /** 2 classic; 3 with the Hazel Fork or a star chart. */
  readonly resonanceCells: number
  readonly foeRules: 'classic' | 'tower'
  /** FAIRIES_PER_LIFE classic; WISPS_PER_LIFE_TOWER in the Tower. */
  readonly wispsPerLife: number
  /** SCROLL_CAP classic; TOWER_EMBER_CAP in the Tower. Never a reader bound. */
  readonly emberCap: number
  /** DROP_KILL_TILES classic; 1 with the Plumb Bob. */
  readonly dropKillTiles: number
  /** Parries banked (Ward Stone, Unsinged Glove). */
  readonly wardCharges: number
  /** Tower pickup bonuses. Multiple charms with the same effect grant it once. */
  readonly keyMoon: boolean
  readonly gemSun: boolean
  readonly purseEmber: boolean
  /** 'leave' = the Vault: a spent candle ends the room, no life lost. */
  readonly candleOut: 'die' | 'leave'
  /** 'crack' classic (two bumps); 'lift' Tower (one bump lifts a laid stone). */
  readonly headBump: 'crack' | 'lift'
  /** Solver and route replay only: water held at its top row. */
  readonly tidePinned: boolean
  /** Specs only: foe, rift and shot time stand still; the candle and dangers run. */
  readonly freezeFoes: boolean
  readonly seed: number
}

/** The rules every legacy room plays by. */
export const CLASSIC_RULES: RoomRules = Object.freeze({
  candleBurn: CLASSIC_CANDLE_BURN,
  dowsing: true,
  hushSlow: true,
  resonanceCells: RESONANCE_CELLS,
  foeRules: 'classic',
  wispsPerLife: FAIRIES_PER_LIFE,
  emberCap: SCROLL_CAP,
  dropKillTiles: DROP_KILL_TILES,
  wardCharges: 0,
  keyMoon: false, gemSun: false, purseEmber: false,
  candleOut: 'die',
  headBump: 'crack',
  tidePinned: false,
  freezeFoes: false,
  seed: DEFAULT_SEED,
})

/** One room while it plays. Every field the `Engine` facade shows keeps the
 *  name, type and starting value it has always had. */
export interface RoomWorld {
  level: LevelDef
  cols: number
  rows: number
  grid: Uint8Array

  player: Body
  facing: 1 | -1
  onGround: boolean
  walking: boolean
  ducking: boolean

  enemies: Enemy[]
  items: Item[]
  fairies: Fairy[]
  fireballs: Fireball[]
  shots: Shot[]
  mirrors: Mirror[]

  /** The ember roll: each slot is a stored ember, `true` = a brimming one.
   *  Fired oldest first. Capped at `ammoCap`. */
  ammo: boolean[]
  ammoCap: number
  fairyCount: number
  doorOpen: boolean

  /** Glyphs (seals) and the two dials (pages) stay across lives; the star
   *  chart and the kite only for this room. */
  sealCount: number
  zodiacHeld: boolean
  wingsHeld: boolean
  pageTime: boolean
  pageSpace: boolean

  life: number
  lives: number
  score: number
  state: GameState

  // Timers the art reads (seconds left).
  conjureFlash: number
  /** True when the last cast lifted a stone (the art draws the lift beat); false after a lay, a secret, a door, a boss crush or an ember. */
  castLift: boolean
  hurtFlash: number
  smashFlash: number
  smashCell: Cell | null
  /** Counters the shells diff after each step for sounds and bursts. */
  fireFlash: number
  pickupFlash: number
  pickupCell: Cell | null

  playerAnim: PlayerAnim
  jumpFlash: number
  landFlash: number
  landVy: number
  coyote: number
  jumpBuffer: number

  killFlash: number
  killCell: Cell | null
  killCause: KillCause
  shotFlash: number
  shotCell: Cell | null
  spawnFlash: number
  spawnCell: Cell | null
  secretFlash: number
  secretCell: Cell | null
  revealFlash: number
  revealCell: Cell | null
  /** The dowsing hum: a cast near a sleeping secret. `resonanceT` fades the
   *  ring; `resonanceHot` = one cell away rather than two. */
  resonanceFlash: number
  resonanceCell: Cell | null
  resonanceT: number
  resonanceHot: boolean

  /** The close fight's kit stays across lives and room changes; only a new
   *  game clears it. `hushEnabled` is the specs' switch, never saved. */
  kit: CombatSkillId[]
  weapon: WeaponKind | null
  spell: SpellKind | null
  hushEnabled: boolean

  // Close-fight state: reset by every spawn, never saved.
  battle: Battle | null
  mercy: number
  hushRest: number
  strikeCd: number
  spellCd: number
  wardT: number
  stillT: number
  holdT: number
  sling: Sling | null

  hushFlash: number
  hushCell: Cell | null
  duelFlash: number
  hushEnd: BattleEnd | null
  strikeFlash: number
  staggerFlash: number
  staggerCell: Cell | null
  parryFlash: number
  wardFlash: number
  emberFlash: number
  emberCell: Cell | null
  batFlash: number
  clangFlash: number
  catchFlash: number
  gotFlash: number
  gotId: CombatSkillId | null
  gotKind: 'read' | 'taken' | 'again' | null
  hurtCount: number

  input: RoomInput

  // The engine's own bookkeeping, never shown by the facade.
  fireCooldown: number
  /** Glyphs taken this game, by cell: they do not come back. */
  collectedSeals: Set<string>
  jumpHeldPrev: boolean
  /** A started jump that a release can still cut short. */
  jumpActive: boolean
  /** The body row of the last grounded step: anchors the airborne cast. */
  groundRow: number

  rules: RoomRules
  /** Chance for the systems that use it; the classic rooms draw nothing. */
  random: Random
  /** Drained by `Engine.drainEvents()`; filled only once someone drains. */
  events: RoomEvent[]
  keepEvents: boolean
  /** A Tower room's own state; null in every other room. */
  tower: TowerState | null
}

/** What a Tower room keeps while it plays, beside everything any room keeps. */
export interface TowerState {
  danger: DangerState | null
  boss: BossState | null
  /** The boss's weak spots open this step. */
  hurtCells: Cell[]
  /** The lantern's radius in tiles; 0 is no darkness. */
  light: number
  /** Parries left (the rules' ward charges at the start). */
  wards: number
  /** Seconds left on the sun dial and the moon dial. */
  sun: number; moon: number
  vaultOpen: boolean
  /** Each foe's speed scale, by spawn index; 1 is as shipped. */
  foeScale: number[]
}

/** A saved room: what changed while it played. Definitions and placements stay
 *  authored data. The shape is persisted: never rename a field. */
export interface EngineSnapshot {
  version: 1
  definitionKey: string
  terrain: [index: number, baseline: number, current: number][]
  runtime: Pick<RoomWorld, 'player' | 'facing' | 'onGround' | 'ducking' | 'doorOpen' | 'ammo' | 'ammoCap'
    | 'fairyCount' | 'sealCount' | 'zodiacHeld' | 'wingsHeld' | 'pageTime' | 'pageSpace'
    | 'life' | 'lives' | 'score' | 'state' | 'coyote' | 'enemies' | 'fairies' | 'fireballs' | 'shots'
    | 'kit' | 'weapon' | 'spell'> & {
    items: { taken: boolean; hidden: boolean; reveal: number }[]
    mirrors: { cd: number; count: number; telegraph: number }[]
  }
  collectedSeals: string[]
  groundRow: number
  fireCooldown: number
}
