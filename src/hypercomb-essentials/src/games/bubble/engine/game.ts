// games/bubble/engine/game.ts
//
// THE GAME FROM START TO ENDING. A state machine over rounds:
//
//   ready → intro → playing → clear → transition → intro → … → ending → (next lap)
//                       ↘ gameover (continue within CONTINUE_TIME, or start over)
//
// It owns the campaign, the bees and the round in play, runs every system in
// a fixed order once per step, and collects what happened for the shell.
// Same seed, same inputs: same game.
//
// Two secrets ride along. A world played clean (entered at its first round,
// no life lost since), or one a gem key was found in, opens its gem room on
// the way out: a detour between two campaign rounds, never one of them. And a
// bee that leaves a normal round with a lucky score (luckySecretOf) finds its
// secret waiting at the start of the next round that is not a treat room.

import { GEM_ROOMS } from '../rounds/gem-rooms.js'
import { mazeRoom } from '../rounds/maze-format.js'
import type { BossKind, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { isTreatRoom, ROUND_ROWS, specialKindOf } from '../rounds/round-format.js'
import { bossDefeated, bossKindOf, createBoss, updateBoss } from './boss.js'
import { spawnLetterBubble, spawnRisingBubble, updateBubbles } from './bubbles.js'
import type { CampaignPlan, LaidRound, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign } from './campaign-plan.js'
import { dismissChasers, spawnChaser, updateChasers } from './chaser.js'
import { tendClimb } from './climb.js'
import { tendCompass } from './compass.js'
import {
  BONUS_PERFECT_SCORE, CHARM_DRAWN, CHASER_EVERY, CLEAR_TIME, CONTINUE_TIME, DIFFICULTY, ENDING_TIME, EXTRA_LIFE_FIRST,
  FLOURISH_OUT, GEM_PERFECT_SCORE, INTRO_TIME, ITEM_SIZE, LETTER_CHANCE, LETTER_EVERY, MAX_CHASERS, MAX_SPECIAL_BUBBLES, MAZE_GATE_TIME,
  NO_CONTINUE_HOLD, POWER_UP_CHANCE, POWER_UP_DELAY, POWER_UP_KINDS, ROUND_STREAM, SHOT_DISTANCE_MAX, SHOT_DISTANCE_MIN,
  STEP, TILE, TRANSITION_TIME, WARP_ROUNDS, WAX_SHIELD_TIME,
} from './constants.js'
import { enrageEnemies, spawnRoundEnemies, updateEnemies } from './enemies.js'
import { resolveInteractions } from './interactions.js'
import { growPending, payTallyLeftovers, rainTally, spawnBonusDrops, spawnCharm, spawnPowerUp, updateItems } from './items.js'
import { keepsakeChanceFor, watchKeepsake } from './keepsakes.js'
import { finishLadder, leaveLadder, tickLadder } from './ladder.js'
import { createMaze, mazeFinished, placeMazeBees, updateMaze } from './maze.js'
import { closeMazeGate, openMazeGate, touchMazeGate, updateMazeGate } from './maze-gate.js'
import { countPassives, tendPassives } from './passives.js'
import { carryPlayer, createPlayer, endRoundPowers, placePlayerAtStart, updatePlayer } from './player.js'
import { updateFloods, updateProjectiles } from './projectiles.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { DEFAULT_SEED, mixSeed } from './random.js'
import { tendReed } from './reed.js'
import { addScore, keepsakeKey, luckySecretOf, tallyOf } from './scoring.js'
import type { ShopNext } from './shop.js'
import { openShop, shopBuy, shopReadout, stepShop } from './shop.js'
import { growQueuedPerks, tallySkills } from './skills.js'
import { finishTask, watchTask } from './tasks.js'
import { trapHoldNoteText } from './task-fit.js'
import type {
  BeeSettings, BeeSwitch, BossAppearance, CharmColour, ClimbReadout, DetourKind, Difficulty, GameEvent, GameReadout, GameState,
  KeepsakeSlotView, LadderState, LuckySecret, PassiveState, PlannedItem, PlannedOffer, PlayerInput, PlayerSlot, PlayerState, RunState,
  ShopReadout, ShopState, SlotView, TaskState, TaskWord, TransitionView, World,
} from './types.js'
import { defaultBeeSettings, DIFFICULTIES, IDLE_INPUT, newRun, noPowers } from './types.js'
import { frameView, updateView } from './view.js'
import { updateWeather } from './weather.js'
import {
  createWorld, emitEvent, plainTrapTime, playerInSlot, specialEvery, stirStageOf, tendStir, trapHoldNow, treatRoomTime,
} from './world.js'

/** The order detours play in after the campaign round they follow: each is
 *  checked when its turn comes, from the one after the detour just left. */
export const DETOUR_ORDER: readonly DetourKind[] = Object.freeze(['maze', 'wander', 'bonus', 'boss', 'gem', 'shop'] as const)

/** A detour in play: its kind, its room (null for the shop, a screen), and
 *  how a boss room's boss appears (null in every other room). */
interface Detour {
  readonly kind: DetourKind
  readonly definition: RoundDefinition | null
  readonly appearance: BossAppearance | null
}

/** A world as the gem room, its key and the continues count it: the world
 *  look in flat mode, the section index in plan mode. */
type WorldKey = WorldId | number

/** The gem room of each world that has one. */
export type GemRooms = Readonly<Partial<Record<WorldId, RoundDefinition>>>

export interface BubbleGameOptions {
  /** The campaign, in order. At least one round. */
  readonly rounds: readonly RoundDefinition[]
  /** Seeds every round's generator. Default: a fixed seed. */
  readonly seed?: number
  /** The gem rooms a clean world opens, by world. Default: the built-in
   *  GEM_ROOMS, whatever campaign is played. */
  readonly gemRooms?: GemRooms
}

/** How a run starts: its seed, the honey in the jar, the campaign plan (none:
 *  the flat campaign) and the level (none: the level already chosen). */
export interface RunStart {
  readonly seed?: number
  readonly honey?: number
  readonly plan?: CampaignPlan | null
  readonly difficulty?: Difficulty
}

/** Does a task word run on a clock? The rest are judged when the round is won. */
function taskIsTimed(word: TaskWord): boolean {
  switch (word) {
    case 'chain':
    case 'quick-clear':
    case 'letters':
    case 'trap':
    case 'treats':
    case 'bounces':
    case 'specials':
      return true
    case 'no-floor':
    case 'few-blows':
    case 'unhurt':
      return false
    default: {
      const unhandled: never = word
      throw new Error(`unknown task word ${String(unhandled)}`)
    }
  }
}

/** A laid round's task as it starts: nothing counted, its clock full
 *  (Infinity for a word judged at the clear), open. */
function taskStateOf(laid: LaidRound): TaskState | null {
  const task = laid.task
  if (!task) return null
  return {
    row: task.id,
    word: task.word,
    count: task.count,
    seconds: task.seconds,
    pest: task.pest,
    reward: task.reward,
    progress: 0,
    clock: taskIsTimed(task.word) ? task.seconds : Infinity,
    state: 'open',
    floorArmed: [false, false],
    missedAt: null,
  }
}

/** The points item a laid round grows, by the world's ladder and the climb so
 *  far: the large item on the world's last slot, else the climb's step. */
function ladderStateOf(laid: LaidRound, planned: PlannedWorld, climb: number): LadderState | null {
  const ladder = planned.ladder
  if (!ladder || !ladder.steps.length) return null
  if (laid.slot === planned.layout.slots) {
    return {
      row: ladder.id, look: ladder.large.look, value: ladder.large.base + ladder.large.perClimb * climb,
      step: climb, large: true, grown: false, taken: false,
    }
  }
  const step = Math.min(climb, ladder.steps.length - 1)
  return {
    row: ladder.id, look: ladder.steps[step].look, value: ladder.steps[step].value,
    step, large: false, grown: false, taken: false,
  }
}

/** A goal climb as the HUD reads it; null outside one. */
function climbReadout(world: World): ClimbReadout | null {
  const climb = world.climb
  if (!climb) return null
  const feet = world.players
    .filter(player => player.phase === 'playing')
    .map(player => player.body.y + player.body.h)
  const lowest = feet.length ? Math.max(...feet) : climb.door.y + climb.door.h
  const jar = climb.jar
  // A free jar off its layout column, or above its cell, was taken and
  // dropped: one never taken only ever falls straight down from its cell.
  const start = world.round.climb?.jar
  const moved = !!jar && !!start
    && (jar.body.x !== (start.col + 0.5) * TILE - ITEM_SIZE / 2 || jar.body.y < (start.row + 1) * TILE - ITEM_SIZE)
  return {
    goal: climb.goal,
    keys: [climb.keysTaken.filter(Boolean).length, climb.keys.length],
    levers: [climb.leversPulled.filter(Boolean).length, climb.levers.length],
    jar: !jar ? null : jar.home ? 'home' : jar.holder !== -1 ? 'held' : moved ? 'dropped' : 'waiting',
    tideRows: climb.goal === 'tide' ? (climb.tide - lowest) / TILE : null,
    doorOpen: climb.doorOpen,
    doorRows: Math.max(0, (lowest - (climb.door.y + climb.door.h)) / TILE),
  }
}

/** A secret a bee's lucky score earned, waiting for the next round it may be given in. */
interface WaitingSecret {
  readonly slot: PlayerSlot
  readonly secret: LuckySecret
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

/** A bee's presses during a flourish's hold, and what it held a step ago. */
interface Latch {
  jump: boolean
  blow: boolean
  range: boolean
  heldJump: boolean
  heldBlow: boolean
  heldRange: boolean
}

export class BubbleGame implements GameReadout {
  #rounds: readonly RoundDefinition[]
  /** The flat campaign: the title's and a flat run's. During a plan run
   *  useRounds writes only this, and #rounds stays the laid rounds. */
  #flatRounds: readonly RoundDefinition[]
  /** A campaign that came while a round not in it was in play: the next start or lap uses it. */
  #waiting: readonly RoundDefinition[] | null = null
  /** The round the title backdrop shows (showTitleRound); null: the flat campaign's first. */
  #titleRound: RoundDefinition | null = null
  #seed: number
  #worldsMade = 0
  /** The run in play: the jar, keepsakes, passives. A new one at each start. */
  #run: RunState = newRun()
  /** The campaign plan the run follows; null in flat mode. */
  #plan: CampaignPlan | null = null
  /** The plan laid out, once a lap. */
  readonly #laidByLap = new Map<number, readonly LaidRound[]>()
  /** Points items taken in a row in this world (the ladder). */
  #climb = 0
  #difficulty: Difficulty = 'normal'
  /** Continues left in this world; refilled when a new world is armed. */
  #continuesLeft = Infinity
  /** Laid indices whose dealt passive has grown this lap: a retry is dealt none. */
  readonly #dealsSpent = new Set<number>()
  /** The honey shop while it is open. */
  #shop: ShopState | null = null
  /** The shop opened after the ending: when it closes the next lap begins. */
  #shopThenLap = false
  #state: GameState = 'ready'
  #stateTime = 0
  #world: World
  /** The round scrolling away during a transition. */
  #leaving: World | null = null
  /** The transition in play rises: a tall round goes on to a boss. */
  #rise = false
  #players: PlayerState[] = []
  #playerCount = 0
  #roundIndex = 0
  #lap = 1
  #continueTime = 0
  /** Rounds a dandelion asked to skip ahead, used when the round is left. */
  #warpRounds = 0
  #events: GameEvent[] = []
  /** The presses each bee made while a flourish held the world (§1.194), by
   *  slot, kept for the first step after it; and the world they were made in. */
  readonly #latched = new Map<PlayerSlot, Latch>()
  #latchedIn: World | null = null
  /** Each bee's options, by slot. They last as long as this game, through
   *  every new start and continue, and are never saved. */
  readonly #settings: readonly [BeeSettings, BeeSettings] = [defaultBeeSettings(), defaultBeeSettings()]
  readonly #gemRooms: GemRooms
  /** The world played clean so far: entered at its first round in this run,
   *  with no life lost since. Its gem room opens when the bees leave it. */
  #cleanWorld: WorldKey | null = null
  /** The world a gem key was found in: its gem room opens even with a life lost. */
  #gemKey: WorldKey | null = null
  /** The detour in play; the anchor (roundIndex) stays the campaign round it follows. */
  #detour: Detour | null = null
  /** The world row id whose maze gate a bee went into: its maze is the next detour. */
  #mazeTaken: string | null = null
  /** The last boss fought this lap, in plan mode. */
  #lastBoss: BossKind | null = null
  /** Continues of the room in play (it seeds the room); 0 when the room changes. */
  #attempt = 0
  /** The intro's words on the trap hold; the hold of the last numbered round;
   *  whether a "Sleepy pests" line has shown this run. */
  #trapHoldNote: string | null = null
  #lastNumberedHold: number | null = null
  #sleepyShown = false
  /** Secrets earned on leaving a normal round, given when the next round
   *  that is not a treat room begins. */
  #secrets: WaitingSecret[] = []
  /** False when the player chose flourishes Off (§1.195): no hold plays. */
  #flourishHolds = true

  constructor(options: BubbleGameOptions) {
    if (!options.rounds.length) throw new Error('Bubblebee needs at least one round')
    this.#flatRounds = [...options.rounds]
    this.#rounds = this.#flatRounds
    this.#seed = (options.seed ?? DEFAULT_SEED) >>> 0
    this.#gemRooms = options.gemRooms ?? GEM_ROOMS
    this.#world = this.#makeTitle()
  }

  /** What the game is doing. 'ready' is the title screen, with round 1's pests wandering behind it. */
  get state(): GameState { return this.#state }
  /** Seconds since the state began. */
  get stateTime(): number { return this.#stateTime }
  /** The round in play (during a transition, the round arriving). */
  get world(): World { return this.#world }
  /** During a transition: both rounds and how far the scroll has gone. */
  get transition(): TransitionView | null {
    if (this.#state !== 'transition' || !this.#leaving) return null
    return { progress: Math.min(1, this.#stateTime / TRANSITION_TIME), from: this.#leaving, to: this.#world, rise: this.#rise }
  }
  get players(): readonly PlayerState[] { return this.#players }
  get playerCount(): number { return this.#playerCount }
  /** The bees' place in game.rounds. In a detour it stays at the round the
   *  bees came from: world.definition is the detour's room. */
  get roundIndex(): number { return this.#roundIndex }
  /** 1 on the first time through the campaign. */
  get lap(): number { return this.#lap }
  /** The campaign in play. One that useRounds holds back is not here until
   *  the next start or lap, so count a restart's round in the list given. */
  get rounds(): readonly RoundDefinition[] { return this.#rounds }
  get continueTime(): number { return this.#continueTime }
  get stir(): number { return this.#world.stir }
  /** The detour in play, if any. */
  get detour(): DetourKind | null { return this.#detour?.kind ?? null }
  /** Honey pots in the jar. */
  get honey(): number { return this.#run.honey }
  get seed(): number { return this.#seed }
  get shop(): ShopReadout | null {
    return this.#shop ? shopReadout(this.#shop, this.#run, this.#players) : null
  }
  /** Where the bees are in the plan: the laid round at roundIndex, which
   *  stays their place through a detour. Null in flat mode. */
  get slot(): SlotView | null {
    const laid = this.#plan ? this.#laidAt(this.#roundIndex) : null
    const planned = laid ? this.#plan?.worlds[laid.world] : undefined
    if (!laid || !planned) return null
    return { world: planned.id, worldName: planned.name, slot: laid.slot, slots: planned.layout.slots, tier: laid.tier }
  }
  /** The last boss fought this lap (a world boss or a wanderer); null in flat mode. */
  get lastBoss(): BossKind | null { return this.#lastBoss }
  get difficulty(): Difficulty { return this.#difficulty }
  /** Continues left in this world (Infinity: no limit). */
  get continuesLeft(): number { return this.#continuesLeft }
  get passives(): readonly Readonly<PassiveState>[] { return this.#run.passives }
  /** Words on how long trapped pests sleep here, set at a numbered round's intro; null: nothing to say. */
  get trapHoldNote(): string | null { return this.#trapHoldNote }
  /** Seconds the clear lasts: longer while the maze gate stands open. */
  get clearLength(): number { return this.#world.mazeGate ? MAZE_GATE_TIME : CLEAR_TIME }
  get climb(): ClimbReadout | null { return climbReadout(this.#world) }
  get charm(): GameReadout['charm'] { return this.#world.charm }
  get keepsakeSlots(): readonly KeepsakeSlotView[] | null { return this.#keepsakeSlots() }

  /** Flourishes Full or No flash (true) or Off (false, §1.195): with Off no
   *  hold ever plays, so the world never stops; the item's popup stays. */
  get flourishHolds(): boolean { return this.#flourishHolds }
  set flourishHolds(on: boolean) {
    this.#flourishHolds = on
    this.#world.flourishHolds = on
  }

  /** Choose the level on the title screen, or on a game over whose time to
   *  continue has run out (which first returns to the title); false anywhere
   *  else, or for no level. */
  chooseDifficulty(level: Difficulty): boolean {
    if (!DIFFICULTIES.includes(level)) return false
    if (this.#state === 'gameover' && this.#continueTime <= 0) this.#toTitle()
    if (this.#state !== 'ready') return false
    this.#difficulty = level
    return true
  }

  /** The round the title backdrop shows (null: the flat campaign's first).
   *  On the title screen it is rebuilt at once; otherwise the next title shows it. */
  showTitleRound(definition: RoundDefinition | null): void {
    this.#titleRound = definition
    if (this.#state === 'ready') this.#world = this.#makeTitle()
  }

  /** A tap on shop offer `index` (offers.length: Leave) for bee `slot`: it
   *  moves the cursor there, and buys (or leaves) when it is there already. */
  shopPick(slot: PlayerSlot, index: number): void {
    const shop = this.#shop
    const player = this.#players.find(candidate => candidate.slot === slot)
    if (this.#state !== 'shop' || !shop || !player || player.phase === 'out') return
    const at = Math.max(0, Math.min(shop.offers.length, Math.floor(index) || 0))
    if (shop.cursor[slot] !== at) {
      shop.cursor[slot] = at
      return
    }
    if (at === shop.offers.length) shop.ready[slot] = true
    else shopBuy(this.#world, shop, player)
  }

  /** Bee `slot` is ready to leave the shop. */
  shopReady(slot: PlayerSlot): void {
    if (this.#state !== 'shop' || !this.#shop) return
    this.#shop.ready[slot] = true
  }

  /** A bee's options: the live object its bee plays by (read it, do not change it). */
  beeSettings(slot: PlayerSlot): BeeSettings {
    return this.#settings[slot]
  }

  /** Switch the high jump or a perk on or off for a bee, from its next step. */
  setBeeSwitch(slot: PlayerSlot, key: BeeSwitch, on: boolean): void {
    const switches = this.#settings[slot]?.switches
    if (switches && Object.prototype.hasOwnProperty.call(switches, key)) switches[key] = on === true
  }

  /** How far a bee's bubbles go, as a factor on the plain shot, kept within
   *  SHOT_DISTANCE_MIN and SHOT_DISTANCE_MAX. Not a number: ignored. */
  setShotDistance(slot: PlayerSlot, factor: number): void {
    const settings = this.#settings[slot]
    if (!settings || !Number.isFinite(factor)) return
    settings.shotDistance = Math.min(SHOT_DISTANCE_MAX, Math.max(SHOT_DISTANCE_MIN, factor))
  }

  /** Start a new game for one or two bees at a round (default the first) of
   *  the newest campaign given, kept within that campaign. `run` may give the
   *  seed, the jar's honey, a campaign plan (its laid rounds are then the
   *  campaign) and the level. */
  start(playerCount: 1 | 2, roundIndex = 0, run: RunStart = {}): void {
    this.#takeWaitingRounds()
    // A seed given replays its run: flat rooms count from the first again.
    if (run.seed !== undefined && Number.isFinite(run.seed)) {
      this.#seed = run.seed >>> 0
      this.#worldsMade = 0
    }
    if (run.difficulty !== undefined && DIFFICULTIES.includes(run.difficulty)) this.#difficulty = run.difficulty
    this.#run = newRun(run.honey ?? 0)
    this.#plan = run.plan ?? null
    this.#laidByLap.clear()
    this.#dealsSpent.clear()
    this.#climb = 0
    this.#shop = null
    this.#shopThenLap = false
    this.#detour = null
    this.#mazeTaken = null
    this.#lastBoss = null
    this.#attempt = 0
    this.#trapHoldNote = null
    this.#lastNumberedHold = null
    this.#sleepyShown = false
    this.#lap = 1
    this.#rounds = this.#flatRounds
    this.#followPlan()
    this.#continuesLeft = DIFFICULTY[this.#difficulty].continues
    this.#playerCount = playerCount === 2 ? 2 : 1
    this.#players = []
    for (let slot = 0; slot < this.#playerCount; slot++) {
      const player = createPlayer(slot as PlayerSlot, this.#settings[slot])
      player.lives = DIFFICULTY[this.#difficulty].lives
      this.#players.push(player)
    }
    this.#continueTime = 0
    this.#warpRounds = 0
    this.#events = []
    this.#forgetSecrets()
    const index = this.#clampIndex(roundIndex)
    this.#arrive(index)
    this.#beginRound(index)
  }

  /** After a game over, within CONTINUE_TIME and with a continue left in this
   *  world: fresh bees (scores start over at the level's lives, letters and
   *  the honey in progress kept). A boss room is fought again from its own
   *  start; a boss already beaten goes on to the next stop; any other room
   *  plays the campaign round again. False when it is too late or none is left. */
  continueGame(): boolean {
    if (this.#state !== 'gameover' || this.#continueTime <= 0 || this.#continuesLeft <= 0) return false
    this.#continuesLeft -= 1
    for (const player of this.#players) {
      player.score = 0
      player.lives = DIFFICULTY[this.#difficulty].lives
      player.nextExtraLife = EXTRA_LIFE_FIRST
      player.powers = noPowers()
      player.perkSources = {}
      player.wing = 0
      player.perkQueue.length = 0
      player.shield = 0
      player.shieldFrom = null
      player.webbed = 0
      player.invulnerable = 0
      player.phase = 'playing'
      player.phaseTime = 0
      endRoundPowers(player)
    }
    this.#continueTime = 0
    this.#warpRounds = 0
    // A continue draws its next family afresh (§1.181).
    this.#run.lastFamily = null
    // Fresh bees, but the world was not played clean: its gem room stays shut.
    this.#forgetSecrets()
    const detour = this.#detour
    const index = this.#clampIndex(this.#roundIndex)
    if (this.#world.boss?.defeated) {
      this.#goOnFrom(index, null, [])
      return true
    }
    if (detour && (detour.kind === 'boss' || detour.kind === 'wander')) {
      this.#beginRound(index, detour, this.#attempt + 1)
      return true
    }
    this.#beginRound(index, null, detour ? 0 : this.#attempt + 1)
    return true
  }

  /** Play from a different campaign (rounds authored in the hive). On the
   *  title screen the backdrop changes at once. During a plan run the list is
   *  kept for the title and the next flat run, and the laid rounds play on.
   *  Otherwise the round in play (while the bees float on, the round
   *  arriving) finishes as it is, and the game finds it in the new campaign
   *  by its id: the next round, a continue and a dandelion follow the new
   *  campaign from there. A campaign without that round waits for the next
   *  start, or the next lap. */
  useRounds(rounds: readonly RoundDefinition[]): void {
    if (!rounds.length) return
    if (this.#state === 'ready') {
      this.#flatRounds = [...rounds]
      this.#rounds = this.#flatRounds
      this.#waiting = null
      this.#world = this.#makeTitle()
      return
    }
    if (this.#planRun()) {
      this.#flatRounds = [...rounds]
      this.#waiting = null
      return
    }
    // In a detour, the round the bees came from is their place.
    const playing = this.#detour ? this.#rounds[this.#roundIndex] : this.#world.definition
    const index = rounds.findIndex(round => round.id === playing?.id)
    if (index < 0) {
      this.#waiting = [...rounds]
      return
    }
    this.#flatRounds = [...rounds]
    this.#rounds = this.#flatRounds
    this.#waiting = null
    this.#roundIndex = index
    // The new list may put the boss nearer or farther: what is drawn from now on follows it.
    this.#world.warpAllowed = !this.#detour && this.#warpRounds === 0 && !this.#world.climb && this.#warpAllowed()
  }

  /** Advance one fixed STEP. `inputs[slot]` is that bee's controls; a missing one is idle. */
  step(inputs: readonly PlayerInput[]): void {
    if (this.#holdFlourish(inputs)) {
      this.#collectEvents()
      return
    }
    inputs = this.#releaseLatched(inputs)
    this.#tendFlourishClocks()
    this.#stateTime += STEP
    switch (this.#state) {
      case 'ready': this.#stepReady(); break
      case 'intro': this.#stepIntro(); break
      case 'playing': this.#stepPlaying(inputs); break
      case 'clear': this.#stepClear(inputs); break
      case 'transition': this.#stepTransition(); break
      case 'gameover': this.#stepGameOver(); break
      case 'ending': this.#stepEnding(inputs); break
      case 'shop': this.#stepShop(inputs); break
      default: {
        const unhandled: never = this.#state
        throw new Error(`unknown game state ${String(unhandled)}`)
      }
    }
    this.#collectEvents()
  }

  /** A flourish holds the round (§1.194): while its `left` is above 0 the
   *  step advances that timer and nothing else, not even the state's clock, so
   *  both bees and every pest wait and the hold is the same on every machine.
   *  What a bee presses meanwhile is latched, never lost. */
  #holdFlourish(inputs: readonly PlayerInput[]): boolean {
    if (this.#state !== 'playing' && this.#state !== 'clear') return false
    const world = this.#world
    const flourish = world.flourish
    if (!flourish) return false
    if (flourish.left <= 0) {
      world.flourish = null
      world.flourishOut = FLOURISH_OUT
      return false
    }
    if (this.#latchedIn !== world) {
      this.#latched.clear()
      this.#latchedIn = world
    }
    for (const player of this.#players) {
      const input = inputs[player.slot] ?? IDLE_INPUT
      const range = input.range === true
      const latch = this.#latched.get(player.slot) ?? {
        jump: false, blow: false, range: false,
        heldJump: player.heldJump, heldBlow: player.heldBlow, heldRange: player.heldRange,
      }
      latch.jump ||= input.jump && !latch.heldJump
      latch.blow ||= input.blow && !latch.heldBlow
      latch.range ||= range && !latch.heldRange
      latch.heldJump = input.jump
      latch.heldBlow = input.blow
      latch.heldRange = range
      this.#latched.set(player.slot, latch)
    }
    flourish.left -= STEP
    // Half a step's slack: the sum of steps never lands on 0 exactly.
    if (flourish.left < STEP * 0.5) {
      world.flourish = null
      world.flourishOut = FLOURISH_OUT
    }
    return true
  }

  /** Outside a hold, the ease out after one runs down, and so does each
   *  bee's rest before its next flourish (FLOURISH_REST). */
  #tendFlourishClocks(): void {
    const world = this.#world
    if (world.flourishOut > 0) world.flourishOut = Math.max(0, world.flourishOut - STEP)
    if (this.#state !== 'playing' && this.#state !== 'clear') return
    for (const player of this.#players) {
      if (player.flourishRest > 0) player.flourishRest = Math.max(0, player.flourishRest - STEP)
    }
  }

  /** The first step after a hold: every press latched during it arrives now,
   *  as a fresh press (the bee's held key is let go first, so it fires). */
  #releaseLatched(inputs: readonly PlayerInput[]): readonly PlayerInput[] {
    if (!this.#latched.size) return inputs
    const latched = this.#latchedIn === this.#world ? [...this.#latched] : []
    this.#latched.clear()
    this.#latchedIn = null
    if (!latched.length) return inputs
    const merged = [...inputs]
    for (const [slot, latch] of latched) {
      const player = this.#players.find(candidate => candidate.slot === slot)
      if (!player || !(latch.jump || latch.blow || latch.range)) continue
      const input = inputs[slot] ?? IDLE_INPUT
      if (latch.jump) player.heldJump = false
      if (latch.blow) player.heldBlow = false
      if (latch.range) player.heldRange = false
      merged[slot] = {
        ...input,
        jump: input.jump || latch.jump,
        blow: input.blow || latch.blow,
        ...(input.range === true || latch.range ? { range: true } : {}),
      }
    }
    return merged
  }

  /** Everything that happened since the last drain, oldest first — what
   *  start() and continueGame() announced included. */
  drainEvents(): GameEvent[] {
    this.#collectEvents()
    const events = this.#events
    this.#events = []
    return events
  }

  // ── rounds ─────────────────────────────────────────────────────────────

  #clampIndex(index: number): number {
    return Math.max(0, Math.min(this.#rounds.length - 1, Math.floor(index) || 0))
  }

  /** A campaign waiting for a fresh start becomes the flat campaign. */
  #takeWaitingRounds(): void {
    if (!this.#waiting) return
    this.#flatRounds = this.#waiting
    this.#waiting = null
  }

  /** Is the run in play following a plan (its laid rounds are the campaign)? */
  #planRun(): boolean {
    return this.#plan !== null && this.#laidFor(this.#lap).length > 0
  }

  /** The title backdrop: the round showTitleRound gave, else the flat
   *  campaign's first, laid out as a round of its own. */
  #makeTitle(): World {
    return this.#makeWorld(0, [], null, this.#titleRound ?? this.#flatRounds[0], false)
  }

  /** A room laid out with its pests, boss or honey drops, and the bees at
   *  their starts (in a maze, on its start hex), the view framed on them,
   *  knowing whether a warp is allowed from it. A detour's room is laid out
   *  at the index of the round the bees came from. The campaign room in plan
   *  mode also takes its laid round's hold, dealt items, keepsake (on the
   *  first lap only), task and ladder item; a detour room takes none of them,
   *  and its boss appears as the detour says. */
  #makeWorld(
    index: number, players: PlayerState[], detour: Detour | null = null,
    definition: RoundDefinition = detour?.definition ?? this.#rounds[index], campaign = detour === null,
  ): World {
    const anchor = campaign || detour ? this.#laidAt(index) : null
    const laid = campaign ? anchor : null
    const world = createWorld({
      index,
      definition,
      lap: this.#lap,
      seed: this.#roomSeed(index, anchor, detour),
      players,
      // A goal climb is never skipped: no dandelion grows in it, nor in a detour.
      warpAllowed: !detour && definition.goal === undefined && this.#warpAllowed(index),
      run: this.#run,
      growable: this.#growable(),
      difficulty: this.#difficulty,
      trapHold: laid?.trapHold,
      passive: laid && !this.#dealsSpent.has(index) ? laid.passive : null,
      compass: laid?.compass ?? null,
      reed: laid?.reed ?? null,
    })
    if (world.climb) world.warpAllowed = false
    world.flourishHolds = this.#flourishHolds
    // Every round starts each bee's trophies at the ladder's foot (§1.173).
    for (const player of players) player.trophyStep = 0
    spawnRoundEnemies(world)
    if (definition.kind === 'boss' && world.round.boss) createBoss(world, detour?.appearance ?? undefined)
    if (isTreatRoom(definition.kind)) spawnBonusDrops(world, INTRO_TIME + treatRoomTime(definition.kind) + 1)
    for (const player of players) placePlayerAtStart(world, player)
    if (definition.kind === 'maze') createMaze(world)
    if (laid && this.#plan && definition.kind === 'normal') {
      const planned = this.#plan.worlds[laid.world]
      // A set pays once a run: on later laps no keepsake grows.
      if (planned && this.#lap === 1) world.keepsake = keepsakeChanceFor(laid, planned, this.#run)
      world.task = laid.task ? taskStateOf(laid) : null
      world.ladder = planned ? ladderStateOf(laid, planned, this.#climb) : null
    }
    const charm = definition.kind === 'normal' ? world.round.charm : null
    if (charm) {
      const colour = this.#charmColour(index, laid)
      world.charm = { colour, taken: false }
      spawnCharm(world, colour, charm)
    }
    frameView(world)
    return world
  }

  /** The colour of a round's charm (§1.190): a fixed slot's is dear (violet on
   *  the section's last slot, azure on the others) except the section's first
   *  fixed slot, the teaching round, which cycles like a drawn slot; a drawn
   *  slot, and every flat round, cycles CHARM_DRAWN by its place. */
  #charmColour(index: number, laid: LaidRound | null): CharmColour {
    if (!laid) return CHARM_DRAWN[index % CHARM_DRAWN.length]
    const drawn = CHARM_DRAWN[laid.slot % CHARM_DRAWN.length]
    if (laid.tier !== 'fixed') return drawn
    const planned = this.#plan?.worlds[laid.world]
    if (!planned) return drawn
    if (laid.slot <= Math.min(...planned.layout.fixed)) return drawn
    return laid.slot >= planned.layout.slots ? 'violet' : 'azure'
  }

  /** The keepsake slots of the campaign round in play (d§4.3): its world's
   *  set and which the run holds; null in flat mode, in a detour and in a
   *  world with no set. */
  #keepsakeSlots(): readonly KeepsakeSlotView[] | null {
    if (!this.#plan || this.#detour) return null
    const laid = this.#laidAt(this.#roundIndex)
    const planned = laid ? this.#plan.worlds[laid.world] : undefined
    const set = planned?.keepsakes
    if (!planned || !set) return null
    return set.map((look, index) => ({ look, held: this.#run.keepsakes.includes(keepsakeKey(planned.id, index)) }))
  }

  /** The seed of the next room laid out at campaign index `index`. In plan
   *  mode a room's own: the run's seed, the lap, the anchor, the detour's
   *  place in DETOUR_ORDER (0: the campaign room) and the continues of it, so
   *  a detour taken or not never moves another room's stream. In flat mode
   *  (and for the title) the rooms made so far count. */
  #roomSeed(index: number, anchor: LaidRound | null, detour: Detour | null): number {
    if (!anchor) return mixSeed(this.#seed, this.#worldsMade++, index, this.#lap)
    const ordinal = detour ? DETOUR_ORDER.indexOf(detour.kind) + 1 : 0
    return mixSeed(this.#seed, ROUND_STREAM, this.#lap, index, ordinal, this.#attempt)
  }

  /** The plan's items a round may grow by weight, in the power-ups' order; null in flat mode. */
  #growable(): readonly PlannedItem[] | null {
    if (!this.#plan) return null
    const order = (item: PlannedItem): number => POWER_UP_KINDS.indexOf(item.effect as (typeof POWER_UP_KINDS)[number])
    return this.#plan.items
      .filter(item => item.weight > 0 && order(item) >= 0)
      .sort((a, b) => order(a) - order(b))
  }

  /** The plan laid out for a lap, laid once and kept. */
  #laidFor(lap: number): readonly LaidRound[] {
    const plan = this.#plan
    if (!plan) return []
    let laid = this.#laidByLap.get(lap)
    if (!laid) {
      laid = layOutCampaign(plan, this.#seed, lap)
      this.#laidByLap.set(lap, laid)
    }
    return laid
  }

  /** The laid round at a campaign index this lap, while the campaign is the plan's. */
  #laidAt(index: number): LaidRound | null {
    const laid = this.#laidFor(this.#lap)[index]
    return laid && laid.definition === this.#rounds[index] ? laid : null
  }

  /** In plan mode the campaign is this lap's laid rounds. */
  #followPlan(): void {
    const laid = this.#laidFor(this.#lap)
    if (laid.length) this.#rounds = laid.map(round => round.definition)
  }

  #setState(state: GameState): void {
    this.#state = state
    this.#stateTime = 0
  }

  /** Back to the title screen after a finished game over: no bees, the
   *  title's backdrop, nothing to continue; the plan and the level kept. */
  #toTitle(): void {
    this.#players = []
    this.#playerCount = 0
    this.#continueTime = 0
    this.#warpRounds = 0
    this.#detour = null
    this.#shop = null
    this.#shopThenLap = false
    this.#mazeTaken = null
    this.#leaving = null
    this.#rise = false
    this.#trapHoldNote = null
    this.#takeWaitingRounds()
    this.#rounds = this.#flatRounds
    this.#roundIndex = 0
    this.#world = this.#makeTitle()
    this.#setState('ready')
  }

  /** A room begins at once, with no float: a start, a continue, the lap's
   *  first round. `detour` is the detour it is (null: the campaign round at
   *  `index`); `attempt` counts the continues of this very room. */
  #beginRound(index: number, detour: Detour | null = null, attempt = 0): void {
    this.#roundIndex = index
    this.#detour = detour
    this.#attempt = attempt
    this.#leaving = null
    this.#rise = false
    this.#trapHoldNote = null
    this.#world = this.#makeWorld(index, this.#players, detour)
    for (const player of this.#players) player.invulnerable = 0
    this.#setState('intro')
    emitEvent(this.#world, { type: 'round-start', index })
    this.#giveSecrets(this.#world)
    this.#noteTrapHold()
  }

  /** The world a campaign index belongs to: its section in plan mode, its look in flat mode. */
  #worldKeyOf(index: number): WorldKey | null {
    const laid = this.#laidAt(index)
    if (laid) return laid.world
    return this.#rounds[index]?.world ?? null
  }

  /** Is this campaign round the first of its world's run of rounds? */
  #opensWorld(index: number): boolean {
    const key = this.#worldKeyOf(index)
    return key !== null && (index === 0 || this.#worldKeyOf(index - 1) !== key)
  }

  /** The bees arrive at a campaign round (a start, a step or a warp, never a
   *  continue): a world's first round arms its gem room and refills the
   *  continues; a round of another world drops what was kept for the last
   *  one, a maze owed included. */
  #arrive(index: number): void {
    const key = this.#worldKeyOf(index)
    const opens = this.#opensWorld(index)
    // The ladder's climb starts over in each new world.
    if (opens || this.#worldKeyOf(this.#roundIndex) !== key) this.#climb = 0
    if (this.#gemKey !== key) this.#gemKey = null
    if (opens) {
      this.#cleanWorld = key
      this.#continuesLeft = DIFFICULTY[this.#difficulty].continues
    } else if (this.#cleanWorld !== key) {
      this.#cleanWorld = null
    }
    const laid = this.#laidAt(index)
    const id = laid ? this.#plan?.worlds[laid.world]?.id : undefined
    if (this.#run.mazeOwed !== null && this.#run.mazeOwed !== id) this.#run.mazeOwed = null
  }

  /** Flat mode: the gem room the bees take on leaving this campaign round,
   *  if any: only from the last round of a world played clean (or with its gem key). */
  #gemRoomAfter(index: number): RoundDefinition | null {
    const round = this.#rounds[index]
    if (!round || this.#rounds[index + 1]?.world === round.world) return null
    if (this.#cleanWorld !== round.world && this.#gemKey !== round.world) return null
    return this.#gemRooms[round.world] ?? null
  }

  /** The next detour due after the room in play (scanning DETOUR_ORDER from
   *  the kind after the detour in play, from the first after a campaign
   *  room); null when none is: the bees go on to the next round. */
  #nextStop(): Detour | null {
    const index = this.#roundIndex
    const from = this.#detour ? DETOUR_ORDER.indexOf(this.#detour.kind) + 1 : 0
    for (let i = from; i < DETOUR_ORDER.length; i++) {
      const detour = this.#detourFor(DETOUR_ORDER[i], index)
      if (detour) return detour
    }
    return null
  }

  /** The detour of this kind due after the campaign round at `index`, if it is. */
  #detourFor(kind: DetourKind, index: number): Detour | null {
    const plan = this.#plan
    const laid = this.#laidAt(index)
    const planned = laid ? plan?.worlds[laid.world] : undefined
    if (!plan || !laid || !planned) {
      // Flat mode: only wave 1's gem room is ever due.
      const room = kind === 'gem' ? this.#gemRoomAfter(index) : null
      return room ? { kind, definition: room, appearance: null } : null
    }
    const layout = planned.layout
    const last = laid.slot === layout.slots
    switch (kind) {
      case 'maze': {
        const maze = this.#mazeTaken === null ? null : plan.worlds.find(world => world.id === this.#mazeTaken)?.maze
        return maze ? { kind, definition: mazeRoom(maze), appearance: null } : null
      }
      case 'wander':
        return laid.slot === layout.wander && laid.wander
          ? { kind, definition: laid.wander.room, appearance: { health: laid.wander.health, wandering: true } }
          : null
      case 'bonus':
        return laid.slot === layout.bonus && laid.bonus ? { kind, definition: laid.bonus.definition, appearance: null } : null
      case 'boss':
        return last && planned.boss
          ? { kind, definition: planned.boss.room, appearance: { health: planned.boss.health, wandering: false } }
          : null
      case 'gem':
        return last && planned.gem && (this.#cleanWorld === laid.world || this.#gemKey === laid.world)
          ? { kind, definition: planned.gem.definition, appearance: null }
          : null
      case 'shop':
        // The last world's shop opens after the ending (§1.11).
        return last && laid.shop.length > 0 && index + 1 < this.#rounds.length
          ? { kind, definition: null, appearance: null }
          : null
      default: {
        const unhandled: never = kind
        throw new Error(`unknown detour ${String(unhandled)}`)
      }
    }
  }

  /** The bees take a detour: what entering it means for the run. */
  #enterDetour(detour: Detour): void {
    switch (detour.kind) {
      case 'maze':
        if (this.#mazeTaken !== null) this.#run.mazesEntered.push(this.#mazeTaken)
        this.#mazeTaken = null
        break
      case 'wander':
      case 'boss':
        if (this.#plan && detour.definition) this.#lastBoss = bossKindOf(detour.definition)
        break
      case 'gem':
        this.#cleanWorld = null
        this.#gemKey = null
        break
      case 'bonus':
      case 'shop':
        break
      default: {
        const unhandled: never = detour.kind
        throw new Error(`unknown detour ${String(unhandled)}`)
      }
    }
  }

  /** On from the room in play to the next stop: the next detour due, else
   *  the next campaign round, else the ending (a campaign boss room always
   *  ends the lap). `from` is the room the bees float out of; null: the next
   *  room begins at once (a continue past a beaten boss). */
  #goOnFrom(index: number, from: World | null, inputs: readonly PlayerInput[]): void {
    if (!this.#detour && this.#world.definition.kind === 'boss') {
      this.#beginEnding()
      return
    }
    const detour = this.#nextStop()
    if (detour) {
      this.#enterDetour(detour)
      if (detour.kind === 'shop') {
        this.#detour = detour
        this.#openShop(this.#laidAt(index)?.shop ?? [], inputs)
        return
      }
      if (from) this.#floatOn(from, index, index, detour)
      else this.#beginRound(index, detour)
      return
    }
    this.#goTo(index + 1, from)
  }

  /** On to campaign round `next` (or the ending past the last), skipping every detour. */
  #goTo(next: number, from: World | null): void {
    if (next >= this.#rounds.length) {
      this.#detour = null
      this.#beginEnding()
      return
    }
    this.#arrive(next)
    if (from) this.#floatOn(from, this.#roundIndex, next, null)
    else this.#beginRound(next)
  }

  /** The shop opens over the room just left: its offers, the bees' keys as they are. */
  #openShop(offers: readonly PlannedOffer[], inputs: readonly PlayerInput[]): void {
    this.#shop = openShop(offers, this.#players, inputs, this.#shopNext())
    this.#setState('shop')
    emitEvent(this.#world, { type: 'shop', phase: 'open' })
  }

  /** The world the bees go on to from the shop, for the keepsake map. */
  #shopNext(): ShopNext | null {
    const plan = this.#plan
    if (!plan) return null
    const ending = this.#shopThenLap
    const laid = this.#laidFor(this.#lap)
    const first = laid[ending ? 0 : this.#roundIndex + 1]
    const planned = first ? plan.worlds[first.world] : undefined
    if (!first || !planned) return null
    // A set pays once a run: on later laps nothing grows to show.
    const showable = !ending && this.#lap === 1
      && laid.some(round => round.world === first.world && round.keepsake >= 0 && keepsakeChanceFor(round, planned, this.#run) !== null)
    return { world: planned.id, showable }
  }

  /** A new game or a continue: no world played clean, no key, no secret waiting. */
  #forgetSecrets(): void {
    this.#cleanWorld = null
    this.#gemKey = null
    this.#secrets = []
  }

  /** The bees leave a normal round: each lucky score earns its bee a secret. */
  #noteSecrets(): void {
    for (const player of this.#players) {
      if (player.phase === 'out') continue
      const secret = luckySecretOf(player.score)
      this.#secrets = this.#secrets.filter(waiting => waiting.slot !== player.slot)
      if (secret) this.#secrets.push({ slot: player.slot, secret })
    }
  }

  /** The world a gem key found now opens: the anchor's section when its plan
   *  world has a gem room (plan mode), else this room's look when the gem
   *  rooms hold one (flat mode); null when it opens none. */
  #gemKeyWorld(world: World): WorldKey | null {
    if (this.#plan) {
      const laid = this.#laidAt(this.#roundIndex)
      return laid && this.#plan.worlds[laid.world]?.gem ? laid.world : null
    }
    const id = world.definition.world
    return this.#gemRooms[id] ? id : null
  }

  /** A round begins: the secrets waiting are given, unless it is a treat room
   *  or a maze (they wait on through it). A power-up of the secret's kind
   *  grows beside its bee; a gem key opens this world's gem room (one key a world). */
  #giveSecrets(world: World): void {
    if (isTreatRoom(world.definition.kind) || world.definition.kind === 'maze') return
    for (const { slot, secret } of this.#secrets) {
      const player = playerInSlot(world, slot)
      if (!player || player.phase === 'out') continue
      if (secret === 'gem-key') {
        const key = this.#gemKeyWorld(world)
        if (key === null || this.#gemKey === key) continue
        this.#gemKey = key
      } else if (!spawnPowerUp(world, { kind: secret, near: player })) {
        continue
      }
      emitEvent(world, { type: 'lucky', player: slot, secret, x: boxCenterX(player.body), y: boxCenterY(player.body) })
    }
    this.#secrets = []
    growQueuedPerks(world)
    // A wax shield bought in the shop goes up now.
    for (const player of world.players) {
      if (!player.shieldNext || player.phase === 'out') continue
      player.shield = WAX_SHIELD_TIME
      player.shieldFrom = player.shieldNext
      player.shieldNext = null
    }
  }

  /** The intro's words on the trap hold (§1.110): only at a numbered round,
   *  and only when its pests sleep longer than plain and either a passive is
   *  held, no "Sleepy pests" line has shown this run, or the hold changed
   *  since the last numbered round. */
  #noteTrapHold(): void {
    const world = this.#world
    this.#trapHoldNote = null
    if (this.#detour || world.definition.kind !== 'normal') return
    const hold = trapHoldNow(world)
    const changed = hold !== this.#lastNumberedHold
    this.#lastNumberedHold = hold
    if (!(hold > 1)) return
    const passive = this.#run.passives[0] ?? null
    if (!passive && this.#sleepyShown && !changed) return
    this.#trapHoldNote = trapHoldNoteText(Math.floor(plainTrapTime(world)), !this.#sleepyShown, passive)
    if (!passive) this.#sleepyShown = true
  }

  /** Could a dandelion at this campaign index (default the bees' place)
   *  carry them WARP_ROUNDS ahead without leaving the world's slots (plan
   *  mode) or reaching the boss (flat mode)? */
  #warpAllowed(index = this.#roundIndex): boolean {
    const laid = this.#laidAt(index)
    const layout = laid ? this.#plan?.worlds[laid.world]?.layout : undefined
    if (laid && layout) return laid.slot + WARP_ROUNDS <= layout.slots
    for (let i = index + 1; i <= index + WARP_ROUNDS; i++) {
      const round = this.#rounds[i]
      if (!round || round.kind === 'boss') return false
    }
    return true
  }

  // ── each state's step ──────────────────────────────────────────────────

  /** The title screen: round 1's pests wander, and nothing they do is heard. */
  #stepReady(): void {
    const world = this.#world
    world.time += STEP
    world.playTime += STEP
    updateBubbles(world, STEP)
    updateEnemies(world, STEP)
    if (world.boss) updateBoss(world, STEP)
    updateProjectiles(world, STEP)
    updateFloods(world, STEP)
    updateItems(world, STEP)
  }

  /** The banner: pests drop in, the bees wait at their starts. */
  #stepIntro(): void {
    const world = this.#world
    world.time += STEP
    updateEnemies(world, STEP)
    if (world.boss) updateBoss(world, STEP)
    updateItems(world, STEP)
    if (this.#stateTime >= INTRO_TIME) this.#setState('playing')
  }

  #stepPlaying(inputs: readonly PlayerInput[]): void {
    const world = this.#world
    world.time += STEP
    world.playTime += STEP
    // A maze runs in place of every other system; only its end is checked.
    if (world.maze) {
      this.#moveEverything(world, inputs)
      this.#roundWon(world)
      return
    }
    tendStir(world)
    this.#moveEverything(world, inputs)
    resolveInteractions(world)
    tallySkills(world)
    watchKeepsake(world)
    watchTask(world, STEP)
    tickLadder(world, STEP)
    tendPassives(world)
    if (world.passiveDue?.pushed) this.#dealsSpent.add(world.index)
    tendCompass(world)
    tendReed(world)
    if (world.climb) tendClimb(world, STEP)
    growPending(world)
    this.#runTimers(world)
    this.#checkOutcome(world)
  }

  /** The round is won: the bees roam and collect what is left (everything
   *  still waiting grows, one a step), then float on. A dandelion picked up
   *  now still carries them ahead, and shuts an open maze gate. While the
   *  gate stands open the clear waits for it; a bee going in takes both bees
   *  to the maze at once. */
  #stepClear(inputs: readonly PlayerInput[]): void {
    const world = this.#world
    world.time += STEP
    this.#moveEverything(world, inputs)
    if (!world.maze) {
      resolveInteractions(world)
      tallySkills(world)
      growPending(world)
    }
    if (this.#takeWarp(world)) closeMazeGate(world)
    if (this.#allOut()) {
      this.#gameOver()
      return
    }
    const gate = world.mazeGate
    if (gate) {
      updateMazeGate(world, STEP)
      if (world.mazeGate && touchMazeGate(world)) {
        this.#mazeTaken = gate.world
        this.#leaveRound(inputs)
        return
      }
    }
    if (!world.mazeGate && this.#stateTime >= this.clearLength) this.#leaveRound(inputs)
  }

  #stepTransition(): void {
    const progress = Math.min(1, this.#stateTime / TRANSITION_TIME)
    const eased = easeInOut(progress)
    for (const player of this.#players) if (player.phase === 'carried') carryPlayer(player, eased)
    if (progress < 1) return
    for (const player of this.#players) {
      if (player.phase === 'carried') placePlayerAtStart(this.#world, player)
      player.invulnerable = 0
    }
    placeMazeBees(this.#world)
    this.#leaving = null
    this.#rise = false
    this.#setState('intro')
    emitEvent(this.#world, { type: 'round-start', index: this.#roundIndex })
    this.#giveSecrets(this.#world)
    this.#noteTrapHold()
  }

  /** After a game over the round plays on behind the screen, silently. */
  #stepGameOver(): void {
    this.#continueTime = Math.max(0, this.#continueTime - STEP)
    const world = this.#world
    world.time += STEP
    world.playTime += STEP
    updateBubbles(world, STEP)
    updateEnemies(world, STEP)
    if (world.boss) updateBoss(world, STEP)
    updateProjectiles(world, STEP)
    updateFloods(world, STEP)
    updateItems(world, STEP)
    updateChasers(world, STEP)
    world.events.length = 0
  }

  /** The garden is saved; then the last world's shop, when it has offers,
   *  and the next, harder lap from round one. */
  #stepEnding(inputs: readonly PlayerInput[]): void {
    this.#world.time += STEP
    if (this.#stateTime < ENDING_TIME) return
    const offers = this.#planRun() ? this.#laidAt(this.#rounds.length - 1)?.shop ?? [] : []
    if (offers.length) {
      this.#shopThenLap = true
      this.#detour = { kind: 'shop', definition: null, appearance: null }
      this.#openShop(offers, inputs)
      return
    }
    this.#turnLap()
  }

  /** The next lap, from its first round. */
  #turnLap(): void {
    this.#lap += 1
    this.#shopThenLap = false
    this.#detour = null
    this.#lastBoss = null
    this.#takeWaitingRounds()
    if (!this.#plan) this.#rounds = this.#flatRounds
    this.#dealsSpent.clear()
    this.#followPlan()
    this.#arrive(0)
    this.#beginRound(0)
  }

  /** The honey shop, between worlds. When it closes the bees go on to the
   *  next world's first round (after the ending, the next lap). */
  #stepShop(inputs: readonly PlayerInput[]): void {
    const shop = this.#shop
    if (shop && !stepShop(this.#world, shop, inputs, STEP)) return
    this.#shop = null
    emitEvent(this.#world, { type: 'shop', phase: 'close' })
    if (this.#shopThenLap) {
      this.#turnLap()
      return
    }
    this.#goOnFrom(this.#roundIndex, this.#world, inputs)
  }

  // ── what happens inside a round ────────────────────────────────────────

  /** Every system, in the brief's order. */
  #moveEverything(world: World, inputs: readonly PlayerInput[]): void {
    if (world.maze) {
      updateMaze(world, inputs, STEP)
      return
    }
    for (const player of this.#players) updatePlayer(world, player, inputs[player.slot] ?? IDLE_INPUT, STEP)
    updateBubbles(world, STEP)
    updateEnemies(world, STEP)
    if (world.boss) updateBoss(world, STEP)
    updateProjectiles(world, STEP)
    updateFloods(world, STEP)
    updateItems(world, STEP)
    updateChasers(world, STEP)
    updateWeather(world, STEP)
    updateView(world, STEP)
  }

  /** Hurry and the smoke, letters, specials, the power-up and the bonus clock. */
  #runTimers(world: World): void {
    const hurry = world.hurry
    if (!hurry.triggered && world.playTime >= hurry.at) {
      hurry.triggered = true
      emitEvent(world, { type: 'hurry' })
      enrageEnemies(world)
    }
    if (hurry.triggered && world.playTime >= hurry.nextChaser) {
      if (world.chasers.filter(chaser => !chaser.leaving).length < MAX_CHASERS) spawnChaser(world)
      hurry.nextChaser += CHASER_EVERY
    }

    world.letterTimer -= STEP
    if (world.letterTimer <= 0) {
      world.letterTimer = LETTER_EVERY
      if (world.random.chance(LETTER_CHANCE)) spawnLetterBubble(world)
    }

    world.specialTimer -= STEP
    if (world.specialTimer <= 0) {
      world.specialTimer = specialEvery(world.difficulty)
      // A round that still says the retired 'spark' sends up stinger bubbles.
      const special = specialKindOf(world.definition.special)
      const showing = world.bubbles.filter(bubble => bubble.cargo.type === 'special' && bubble.phase !== 'popping').length
      if (special && showing < MAX_SPECIAL_BUBBLES) {
        // A compass may have said where the next one rises.
        if (world.specialRiseX !== null) spawnRisingBubble(world, { type: 'special', special }, world.specialRiseX)
        else spawnRisingBubble(world, { type: 'special', special })
      }
      world.specialRiseX = null
    }

    if (!world.powerUpDone && world.playTime >= POWER_UP_DELAY) {
      world.powerUpDone = true
      // A dandelion only where the round allows a warp (world.warpAllowed).
      if (world.random.chance(POWER_UP_CHANCE)) spawnPowerUp(world)
    }

    if (world.bonus) world.bonus.timer = Math.max(0, world.bonus.timer - STEP)
  }

  #allOut(): boolean {
    return this.#players.length > 0 && this.#players.every(player => player.phase === 'out')
  }

  /** In the brief's order: a completed word, a warp, a cleared round, all bees
   *  out. A word cuts only a normal round short: the bonus room and the wax
   *  moth play on (the word's extra bee is already given). */
  #checkOutcome(world: World): void {
    if (world.wordComplete) {
      world.wordComplete = false
      // A goal climb ends only at its door: the word gives its bee and play goes on.
      if (world.definition.kind === 'normal' && !world.climb) {
        this.#clearRound(world, true)
        return
      }
    }
    if (this.#takeWarp(world)) {
      this.#clearRound(world, true)
      return
    }
    if (this.#roundWon(world)) return
    if (this.#allOut()) this.#gameOver()
  }

  /** A dandelion was picked up: keep its warp for when the round is left, if
   *  it would not reach the boss. True when it was kept. */
  #takeWarp(world: World): boolean {
    const rounds = world.warp
    world.warp = 0
    // Warps are kept only in campaign rounds: a detour's room never carries the bees on.
    if (!(rounds > 0) || this.#detour || this.#warpRounds > 0 || !this.#warpAllowed()) return false
    this.#warpRounds = rounds
    // Warps do not add up: no dandelion grows in this round from now on.
    world.warpAllowed = false
    emitEvent(world, { type: 'warp', rounds })
    return true
  }

  /** Clear the round if it has been won; true when it was. */
  #roundWon(world: World): boolean {
    switch (world.definition.kind) {
      case 'normal':
        if (!(world.climb ? world.climb.entered >= 0 : world.enemies.length === 0)) return false
        finishTask(world)
        finishLadder(world)
        // A climb's pests still standing vanish, as in a round cut short.
        this.#clearRound(world, world.climb !== null)
        this.#rainTallies(world)
        return true
      case 'bonus':
      case 'gem': {
        const bonus = world.bonus
        if (!bonus) return false
        if (bonus.total > 0 && bonus.collected >= bonus.total) {
          const perfect = world.definition.kind === 'gem' ? GEM_PERFECT_SCORE : BONUS_PERFECT_SCORE
          emitEvent(world, { type: 'bonus-perfect', score: perfect })
          for (const player of this.#players) {
            if (player.phase !== 'out') addScore(world, player.slot, perfect)
          }
        } else if (bonus.timer > 0) {
          return false
        }
        this.#clearRound(world, false)
        return true
      }
      case 'boss':
        if (!bossDefeated(world)) return false
        this.#clearRound(world, false)
        return true
      case 'maze':
        if (!mazeFinished(world)) return false
        this.#clearRound(world, false)
        return true
      default: {
        const unhandled: never = world.definition.kind
        throw new Error(`unknown round kind ${String(unhandled)}`)
      }
    }
  }

  /** A won numbered round's tally (§1.171): each bee in play whose score's
   *  digits add up to a multiple of TALLY_EVERY rains its treats in the clear. */
  #rainTallies(world: World): void {
    for (const player of this.#players) {
      if (player.phase === 'out') continue
      const tally = tallyOf(player.score)
      if (tally) rainTally(world, player.slot, tally)
    }
  }

  /** The round is over. Cut short (a completed word or a warp) or with the
   *  wax moth beaten, the pests still standing simply vanish; those already
   *  defeated still land. A campaign round's clear may open its world's maze
   *  gate. */
  #clearRound(world: World, cutShort: boolean): void {
    dismissChasers(world)
    world.projectiles = []
    if (cutShort || world.definition.kind === 'boss') {
      world.enemies = world.enemies.filter(enemy => enemy.phase === 'defeated')
      world.bubbles = world.bubbles.filter(bubble => bubble.cargo.type !== 'enemy')
    }
    if (world.bonus) world.items = world.items.filter(item => !item.floating)
    this.#setState('clear')
    emitEvent(world, { type: 'round-clear', index: this.#roundIndex })
    this.#openGate(world)
  }

  /** Plan mode: the gate to the world's maze opens at the clear of a
   *  campaign 'normal' round with no warp kept (a word cut still opens it),
   *  at the section's gate slot on every lap, or wherever the world's maze is
   *  owed. An owed maze is paid only by a gate that really opens. */
  #openGate(world: World): void {
    const laid = this.#laidAt(this.#roundIndex)
    const planned = laid ? this.#plan?.worlds[laid.world] : undefined
    if (!laid || !planned?.maze || this.#detour || world.definition.kind !== 'normal' || this.#warpRounds !== 0) return
    const owed = this.#run.mazeOwed === planned.id
    if (laid.slot !== planned.layout.gate && !owed) return
    if (openMazeGate(world, planned.id) && owed) this.#run.mazeOwed = null
  }

  /** Float the bees, each in a bubble, from where they are to the next stop:
   *  a kept warp's round past every detour, else the next detour due, else
   *  the next round; after the last, the ending. */
  #leaveRound(inputs: readonly PlayerInput[]): void {
    const from = this.#world
    // The round's ladder, passives and round-long powers settle first, so
    // what they say is collected with the rest.
    this.#climb = leaveLadder(from, this.#climb)
    // A tally treat still lying is paid, so a short clear never loses one (§1.172).
    payTallyLeftovers(from)
    if (from.definition.kind === 'normal') countPassives(from)
    for (const player of this.#players) endRoundPowers(player)
    // A life lost this very step still counts against the world.
    this.#collectEvents()
    // A bee still tumbling leaves with a life if it has one left, otherwise it is out.
    for (const player of this.#players) {
      if (player.phase === 'dying') player.phase = player.lives > 0 ? 'playing' : 'out'
    }
    if (!this.#detour && from.definition.kind === 'normal') this.#noteSecrets()
    const index = this.#roundIndex
    // A campaign that came during the clear may have put the boss within reach of a warp.
    const ahead = this.#warpRounds > 0 && !this.#detour && this.#warpAllowed() ? this.#warpRounds : 0
    this.#warpRounds = 0
    if (ahead > 0) {
      // A warp skips every detour on its way.
      this.#mazeTaken = null
      this.#detour = null
      this.#goTo(index + ahead, from)
      return
    }
    this.#goOnFrom(index, from, inputs)
  }

  /** Lay out the room arriving and carry each bee in play to its start
   *  there. A bee leaves from where it shows on screen, so in a tall round
   *  its way is kept in the arriving round's own units (body is always in the
   *  units of the round in play). A tall round going on to a boss rises. */
  #floatOn(from: World, fromIndex: number, toIndex: number, detour: Detour | null): void {
    const leavingFrom = this.#players.map(player => ({ x: player.body.x, y: player.body.y - from.viewTop }))
    this.#roundIndex = toIndex
    this.#detour = detour
    this.#attempt = 0
    this.#trapHoldNote = null
    const to = this.#makeWorld(toIndex, this.#players, detour)
    // A round arriving with the stir the bees bring starts stirred at it, so
    // its first step of play says nothing new (no 'stir', no popup, no buzz).
    // Asked here, while the bees stand at their starts in play.
    if (from.stir > 0 && stirStageOf(to) === from.stir) to.stir = from.stir
    this.#players.forEach((player, i) => {
      if (player.phase === 'out') return
      const fromX = leavingFrom[i].x
      const fromY = leavingFrom[i].y + to.viewTop
      player.carry = { fromX, fromY, toX: player.body.x, toY: player.body.y }
      player.body.x = fromX
      player.body.y = fromY
      player.phase = 'carried'
      player.phaseTime = 0
    })
    this.#rise = from.definition.map.length > ROUND_ROWS && (detour?.kind === 'boss' || detour?.kind === 'wander')
    this.#leaving = from
    this.#world = to
    this.#setState('transition')
    emitEvent(from, { type: 'transition', from: fromIndex, to: toIndex })
  }

  #beginEnding(): void {
    this.#setState('ending')
    emitEvent(this.#world, { type: 'ending', lap: this.#lap })
  }

  /** Every bee is out. With a continue left in this world the countdown runs;
   *  with none, the short hold before the title. */
  #gameOver(): void {
    this.#collectEvents()
    this.#setState('gameover')
    this.#continueTime = this.#continuesLeft > 0 ? CONTINUE_TIME : NO_CONTINUE_HOLD
    this.#events.push({ type: 'game-over' })
  }

  // ── events ─────────────────────────────────────────────────────────────

  #collectEvents(): void {
    const world = this.#world
    if (this.#state === 'ready') {
      world.events.length = 0
      return
    }
    if (this.#leaving) this.#take(this.#leaving.events)
    this.#take(world.events)
  }

  /** Move a round's events into the game's buffer. A life lost means the
   *  world is no longer played clean. */
  #take(events: GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'death') this.#cleanWorld = null
      this.#events.push(event)
    }
    events.length = 0
  }
}
