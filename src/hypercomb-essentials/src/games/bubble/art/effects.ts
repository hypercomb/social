// games/bubble/art/effects.ts
//
// WHAT HAPPENED, SHOWN FOR A MOMENT. The renderer hands every GameEvent here
// once; this turns them into score pop-ups where points were won, droplets
// where bubbles popped, stars where pests were beaten, sparkles where treats
// were taken, wisps behind the smoke, and a short shake when a bee loses a
// life or the wax moth is hit. A bounce on a trampoline squashes a ring out
// from the pad as it dips; a flight starts with a flutter of puffs, a glide
// with one petal twirling down; a stinger shot puffs at its bee's tail (or
// where it set out, when no bee in play shot it), flicks that tail for a
// moment (stingFlick, which the renderer hands the bee's sprite), and
// throws small amber stars from each pest it beats; a pest beaten in a bee's
// wax shield makes that shield flare for a moment (shieldFlare, which the
// renderer hands the bee's sprite too); a raindrop that knocks a bee
// splashes; and a lucky score sparkles round its bee (with no words: it is a
// secret). A powered defeat shows its factor beside its score; a perk raised
// a stage says so with a ring round its bee; a compass volley flashes rays
// along its aims and keeps a reticle on each pest; a range press names the
// range and dots out how far the shot goes; a swarm call sends small bees
// across the screen; and a flourish rims its bee and flashes softly (never
// when flashes are off). Nothing here touches the game: it may use
// Math.random, and it runs on real seconds (update), not game steps.
//
// Everything draws in playfield units (the renderer has moved the origin to
// the playfield's top-left), so it shakes with the scene. In a tall round the
// renderer passes the view's top: what happened at a place in the round moves
// with the view, while the banners across the middle stay on the screen.

import { easeOutBack, easeOutCubic, ParticleField, Shaker } from '../../juice.js'
import {
  FLOURISH_FLASHES, FLOURISH_HOLD, FLOURISH_OUT, LETTER_WORD, PERK_STAGES, POLLEN_SHOTS, SWARM_SWEEP, TROPHY_LADDER, WORLD_HEIGHT, WORLD_WIDTH,
} from '../engine/constants.js'
import { passivePopupText, RANGE_STOP_NAMES, rangeKeyText, STAGED_SHORT_NAMES } from '../engine/task-fit.js'
import type {
  CharmColour, EnemyState, FlourishKind, GameEvent, PlayerSlot, PlayerState, PowerUpKind, ProjectileState, StagedPerk, StingerAim, TreatKind,
} from '../engine/types.js'
import { perkStageOf } from '../engine/world.js'
import type { BeeFlourish } from './bee-sprite.js'
import { formatScore } from './hud.js'
import { drawPowerIcon, FAMILY_RIM_COLOURS, powerFamilyOf, TREAT_FILLS } from './item-sprites.js'
import { BEE_TEXT_COLORS, drawSceneText, EXTREME_TEXT_COLOR, HUSHBELL_COLOURS, POWER_GOLD, SCENE_INK, sceneFont, STIR_VIOLET } from './palette.js'

type MoteKind = 'drop' | 'star' | 'twinkle' | 'wisp' | 'ring' | 'dip' | 'petal' | 'halo' | 'bolt' | 'streak'

interface Mote {
  kind: MoteKind
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  angle: number
  spin: number
  color: string
}

interface Popup {
  x: number
  y: number
  text: string
  color: string
  size: number
  age: number
  life: number
  /** How far it floats up over its life. */
  rise: number
  /** A big line across the middle (HONEY, a perfect bonus, a warp). */
  banner: boolean
  power: PowerUpKind | null
}

const POWER_NAMES: Readonly<Record<PowerUpKind, string>> = {
  nectar: 'Nectar: faster',
  clover: 'Clover: farther',
  mint: 'Mint: quicker',
  'wax-shield': 'Wax shield',
  'thunder-flower': 'Thunder flower',
  dandelion: 'Dandelion',
  shoe: 'Shoe: Shift runs',
  wings: 'Wings: one tank of flight',
  umbrella: 'Umbrella: hold jump to glide',
  thistle: 'Thistle: three bubbles',
  rose: 'Rose: treats come to you',
  'reed-pipe': 'Reed pipe: long range',
  'waggle-compass': 'Compass: stingers seek',
  'swarm-call': 'Swarm call',
  'pollen-burst': 'Pollen burst',
}

const POWER_KINDS = new Set<string>(Object.keys(POWER_NAMES))

/** A flight, a glide or a stinger shot that began, kept until the renderer
 *  says where its bee is. A stinger shot keeps where it set out from, for a
 *  bee no longer in play. */
type Takeoff =
  | { kind: 'fly' | 'glide'; slot: PlayerSlot }
  | { kind: 'sting'; slot: PlayerSlot; x: number; y: number }

/** Pop-up colours climbing with a pest's place in its chain. */
const CHAIN_COLORS = ['#ffffff', '#fff2a0', '#ffd34a', '#ffa64a', '#ff7a8a', '#ff6ad5', '#c69bff']
const DROP_COLORS = ['#ffffff', '#e2f6ff', '#b9e6ff']
const GOLD = ['#fff6c8', '#ffd76a', '#ffb33a']
const SPECIAL_COLORS: Readonly<Record<string, string[]>> = {
  honey: ['#ffe08a', '#ffb52e', '#f08c12'],
  pollen: ['#fff6b0', '#ffe14d', '#f6c21a'],
}
/** A bee's stinger: amber glints and stars, edged in the bee's own black. */
const STING_COLORS = ['#fff0c0', '#ffb21e', '#e07a10']
const STING_DUST = 'rgba(232, 214, 178, 0.75)'
/** A gem taken glints in its own colours; any other treat in gold. */
const GEM_GLINTS: Readonly<Partial<Record<TreatKind, string[]>>> = {
  amber: ['#fff0c0', '#ffb340', '#e07a10'],
  'dew-pearl': ['#ffffff', '#f3f0ff', '#d8e6f5'],
  'leaf-emerald': ['#e8ffe0', '#6fe08a', '#20a050'],
  'sky-sapphire': ['#e8f4ff', '#7fbfff', '#2f6fe0'],
}
const RAIN_COLORS = ['#ffffff', '#cfe9ff', '#9fd0f5']
const LUCKY_COLORS = ['#ffffff', '#fff3a0', '#b8f28a']
const RING_COLOR = 'rgba(255, 255, 255, 0.9)'
const PUFF_COLOR = 'rgba(255, 255, 255, 0.85)'
const PETAL_COLOR = '#ffb3d1'
/** How long a trampoline's pad dips, and its ring spreads. */
const DIP_TIME = 0.15
const RING_TIME = 0.3
/** How long a bee's tail stays flicked after it shoots its stinger. */
const STING_FLICK_TIME = 0.15
/** How long a bee's wax shield flares after it beats a pest in it. */
const SHIELD_FLARE_TIME = 0.4
const MAX_MOTES = 320
const MAX_POPUPS = 32
/** At most this many flights and glides wait for their bees between frames. */
const MAX_TAKEOFFS = 4
const NO_SHAKE: { readonly x: number; readonly y: number } = Object.freeze({ x: 0, y: 0 })
/** How long a range's reach marker shows, how far apart its dots are. */
export const RANGE_MARK_TIME = 0.6
const RANGE_DOT_GAP = 8
/** A compass volley's flash, and how far its rays reach. */
const VOLLEY_FLASH_TIME = 0.3
const VOLLEY_RAY = 26
/** A perk raised a stage: its ring round the bee. */
const STAGE_BURST_TIME = 0.35
/** A flourish's whole length on the screen, and its soft flashes. */
const FLOURISH_TIME = FLOURISH_HOLD + FLOURISH_OUT
const FLOURISH_FLASH_CUES = [0.19, FLOURISH_HOLD].slice(0, FLOURISH_FLASHES)
const FLOURISH_FLASH_TIME = 0.22
const FLOURISH_FLASH_ALPHA = 0.16
const FLOURISH_FLASH_COLOR = '#fff6d8'
/** The swarm's small bees: how many cross the screen. */
const SWARM_BEES = 7
const SWARM_BODY = '#ffd23a'
/** A charm's sparkle, in the charm's own colour (TREAT_FILLS, one table). */
function charmSparkleColour(colour: CharmColour): string {
  return TREAT_FILLS[`charm-${colour}` as const]
}
const HONEY_DRIP = ['#ffe08a', '#ffb52e', '#e08a10']
const BOLT_COLOR = '#fff6a8'

/** What a 'defeat' with a factor shows beside its score: "×2". */
export function factorText(factor: number): string {
  return `\u00d7${factor}`
}

/** What a trophy step shows: "Trophy 3/8", or "Top trophy!" at the top. */
export function trophyText(step: number): string {
  return step >= TROPHY_LADDER.length ? 'Top trophy!' : `Trophy ${step}/${TROPHY_LADDER.length}`
}

/** What a perk raised a stage shows: "Clover II!". */
export function perkStageText(perk: StagedPerk, stage: number): string {
  return `${STAGED_SHORT_NAMES[perk]} ${'I'.repeat(Math.max(1, Math.min(PERK_STAGES, Math.floor(stage))))}!`
}

/** A volley's reticle on one pest, following it until its stinger ends. */
interface Reticle {
  readonly slot: PlayerSlot
  readonly enemyId: number
  readonly volley: { beaten: number; shook: boolean }
  x: number
  y: number
  age: number
}

/** A volley's flash and its rays. */
interface Volley {
  readonly slot: PlayerSlot
  readonly x: number
  readonly y: number
  readonly aims: readonly StingerAim[]
  age: number
}

/** A range's reach marker over its bee's facing. */
interface RangeMark {
  readonly x: number
  readonly y: number
  readonly facing: -1 | 1
  readonly reach: number
  age: number
}

/** A swarm crossing the screen, `way` 1 left to right. */
interface Swarm {
  readonly way: -1 | 1
  age: number
}

/** A flourish on a bee. */
interface Flourish {
  readonly slot: PlayerSlot
  readonly colour: string
  readonly name: string
  readonly kind: FlourishKind
  age: number
}

/** News that needs its bee's place: shown once the renderer anchors the bees. */
type BeeNews =
  | { readonly kind: 'tally'; readonly slot: PlayerSlot; readonly sum: number }
  | { readonly kind: 'charm'; readonly slot: PlayerSlot; readonly colour: CharmColour }
  | { readonly kind: 'swarm'; readonly slot: PlayerSlot }
  | { readonly kind: 'pollen'; readonly slot: PlayerSlot }
/** How far over a bee's head its stir popup starts, and its size, life and rise. */
const STIR_LIFT = 12
const STIR_TEXT_SIZE = 11
const STIR_LIFE = 1.6
const STIR_RISE = 16

/** What the 'stir' popup says: the pests stir (from calm), stir more (a
 *  rise), or calm (back to 0). A fall that leaves them stirred says nothing
 *  (null): it is neither a rise nor a calm. */
export function stirWords(stage: number, from: number): string | null {
  if (stage <= 0) return 'Pests calm'
  if (from <= 0) return 'Pests stir!'
  return stage > from ? 'Pests stir more!' : null
}

/** The thistle stage a bee stirs the pests with: its stage while it plays
 *  with the thistle switched on, else 0 (as in world.ts's stirStageOf). */
function thistleStageOf(player: PlayerState): number {
  return player.phase === 'playing' ? perkStageOf(player, 'thistle') : 0
}

/** A flourish's name in large letters. */
function flourishName(kind: FlourishKind, perk: StagedPerk | undefined): string {
  switch (kind) {
    case 'swarm-call': return POWER_NAMES['swarm-call']
    case 'pollen-burst': return POWER_NAMES['pollen-burst']
    case 'thunder-flower': return POWER_NAMES['thunder-flower']
    case 'perk-stage': return perk ? perkStageText(perk, PERK_STAGES) : 'Stage III!'
    case 'trophy': return trophyText(TROPHY_LADDER.length)
    default: {
      const unhandled: never = kind
      return String(unhandled)
    }
  }
}

/** A flourish's rim colour: its item's family, gold for a trophy. */
function flourishColour(kind: FlourishKind, perk: StagedPerk | undefined): string {
  switch (kind) {
    case 'swarm-call':
    case 'pollen-burst':
    case 'thunder-flower':
      return FAMILY_RIM_COLOURS[powerFamilyOf(kind)]
    case 'perk-stage': return perk ? FAMILY_RIM_COLOURS[powerFamilyOf(perk)] : POWER_GOLD
    case 'trophy': return POWER_GOLD
    default: {
      const unhandled: never = kind
      return String(unhandled)
    }
  }
}

export class BubbleEffects {
  readonly #motes: Mote[] = []
  readonly #spare: Mote[] = []
  readonly #popups: Popup[] = []
  readonly #glints = new ParticleField()
  /** Glints thrown from a banner: they stay on the screen with it. */
  readonly #bannerGlints = new ParticleField()
  readonly #takeoffs: Takeoff[] = []
  /** The last stir change since the last frame, waiting for the renderer to say where its bee is. */
  #stirNews: { readonly stage: number; readonly from: number } | null = null
  /** The bee whose thistle stirred the pests last (-1: none yet), so its calm shows over it too. */
  #stirSlot: PlayerSlot | -1 = -1
  /** The stir popup on screen, replaced by the next one so quick changes never stack. */
  #stirPopup: Popup | null = null
  readonly #shaker = new Shaker(9, 2.2)
  /** Seconds of glow left on each bee's freshly collected letters. */
  readonly #letters = new Float32Array(2 * LETTER_WORD.length)
  /** Seconds of tail flick left on each bee, from the stinger it shot. */
  readonly #flicks: [number, number] = [0, 0]
  /** Seconds of shield flare left on each bee, from the last pest it beat in its wax shield. */
  readonly #flares: [number, number] = [0, 0]
  /** A full-playfield tint that fades: pollen's yellow wash. */
  #flash = 0
  #flashColor = '#fff2a0'
  /** How many bees were last anchored, for the reed's key line. */
  #playerCount = 1
  /** Each bee's range popup on screen, replaced by its next press. */
  readonly #rangePopups: [Popup | null, Popup | null] = [null, null]
  readonly #rangeMarks: [RangeMark | null, RangeMark | null] = [null, null]
  readonly #volleys: Volley[] = []
  readonly #reticles: Reticle[] = []
  /** A volley's aims, kept for its stinger's takeoff puff in the same frame. */
  readonly #volleyAims: [readonly StingerAim[] | null, readonly StingerAim[] | null] = [null, null]
  readonly #swarms: Swarm[] = []
  readonly #beeNews: BeeNews[] = []
  #flourish: Flourish | null = null
  #flourishFlashes = true

  /** How many effects are alive (motes, pop-ups and glints). */
  get count(): number {
    return this.#motes.length + this.#popups.length + this.#glints.count + this.#bannerGlints.count + (this.#flash > 0 ? 1 : 0)
      + this.#volleys.length + this.#reticles.length + this.#swarms.length + (this.#flourish ? 1 : 0)
      + (this.#rangeMarks[0] ? 1 : 0) + (this.#rangeMarks[1] ? 1 : 0)
  }

  /** Whether a flourish flashes (the options' "No flash" turns it off). */
  get flourishFlashes(): boolean { return this.#flourishFlashes }
  set flourishFlashes(on: boolean) { this.#flourishFlashes = on }

  /** The flourish a bee is in, for its sprite: how far in (0..1) and its
   *  family colour; null when it is in none. */
  flourishGlow(slot: PlayerSlot): BeeFlourish | null {
    const flourish = this.#flourish
    if (!flourish || flourish.slot !== slot) return null
    const amount = flourish.age < FLOURISH_HOLD
      ? easeOutCubic(Math.min(1, flourish.age / 0.26))
      : Math.max(0, 1 - (flourish.age - FLOURISH_HOLD) / FLOURISH_OUT)
    return amount > 0 ? { amount, colour: flourish.colour } : null
  }

  /** Whether the screen is still shaking. */
  get shaking(): boolean { return this.#shaker.active }

  /** Turn this frame's events into effects. */
  handle(events: readonly GameEvent[]): void {
    // A perk raised a stage replaces that pickup's name with its own.
    const staged: [StagedPerk | undefined, StagedPerk | undefined] = [undefined, undefined]
    for (const event of events) if (event.type === 'perk-stage') staged[event.player === 1 ? 1 : 0] = event.perk
    const cinematic = events.find(event => event.type === 'flourish')
    for (const event of events) {
      switch (event.type) {
        case 'defeat': {
          const place = Math.max(1, event.chain)
          const score = `+${formatScore(event.score)}`
          const size = 10 + Math.min(place, 6) * 1.3
          this.#popup(event.x, event.y - 6, score, CHAIN_COLORS[Math.min(place, CHAIN_COLORS.length) - 1], size, 1.1, 22)
          // A powered defeat says its factor just right of its score.
          if (event.factor > 1) this.#popup(event.x + (score.length * 0.32 + 1.1) * size, event.y - 6, factorText(event.factor), EXTREME_TEXT_COLOR, size, 1.1, 22)
          this.#stars(event.x, event.y, 4 + Math.min(place, 6))
          // Beaten in a bee's wax shield: that shield flares up, brighter.
          if (event.shielded && event.player !== -1) this.#flares[event.player === 1 ? 1 : 0] = SHIELD_FLARE_TIME
          break
        }
        case 'collect': {
          const power = POWER_KINDS.has(event.item) ? event.item as PowerUpKind : null
          const slot = event.player === 1 ? 1 : 0
          if (power && cinematic?.player === slot && (power === cinematic.kind ||
            (cinematic.kind === 'perk-stage' && staged[slot] === power))) break
          const color = BEE_TEXT_COLORS[event.player === 1 ? 1 : 0]
          if (event.value > 0) this.#popup(event.x, event.y - 8, `+${formatScore(event.value)}`, color, 9.5, 0.95, 18)
          if (power && staged[slot] !== power) {
            const popup = this.#popup(event.x, event.y - 22, POWER_NAMES[power], '#ffffff', 9, 1.6, 14)
            if (popup) popup.power = power
            // The reed says how to change its range, by the keys of this game.
            if (power === 'reed-pipe') this.#popup(event.x, event.y - 12, `${rangeKeyText(this.#playerCount, slot)}: change range`, '#ffffff', 7, 1.6, 14)
          }
          this.#twinkles(event.x, event.y, 6)
          this.#glints.burst(event.x, event.y, { count: 8, speed: 70, size: 1.6, life: 0.45, gravity: -40, color: GEM_GLINTS[event.item as TreatKind] ?? GOLD })
          break
        }
        case 'pop':
          this.#drops(event.x, event.y, event.cargo === 'enemy' ? 9 : 7)
          break
        case 'bounce':
          this.#drops(event.x, event.y, 4)
          break
        case 'trap':
          this.#twinkles(event.x, event.y, 4)
          break
        case 'escape':
          this.#drops(event.x, event.y, 6)
          this.#glints.burst(event.x, event.y, { count: 10, speed: 90, size: 1.8, life: 0.4, gravity: 0, color: ['#ffb0a0', '#ff6a4a', '#ff3a2a'] })
          break
        case 'treat':
          this.#wisps(event.x, event.y, 3, 'rgba(255, 255, 255, 0.7)')
          break
        case 'power-up':
          this.#twinkles(event.x, event.y, 7)
          break
        case 'special':
          if (event.special === 'stinger') {
            // The puff goes at the bee's tail, once the renderer says where the bee is;
            // a stinger no bee shot puffs where it started.
            if (event.player === -1) this.#tailPuff(event.x, event.y, 0)
            else if (this.#takeoffs.length < MAX_TAKEOFFS) this.#takeoffs.push({ kind: 'sting', slot: event.player, x: event.x, y: event.y })
            break
          }
          this.#glints.burst(event.x, event.y, { count: 16, speed: 120, size: 2.2, life: 0.6, gravity: 30, color: SPECIAL_COLORS[event.special] ?? GOLD })
          this.#twinkles(event.x, event.y, 5)
          break
        case 'stinger-hit':
          if (event.target === 'pest') this.#stingStars(event.x, event.y)
          else {
            this.#wisps(event.x, event.y, 2, STING_DUST)
            this.#glints.burst(event.x, event.y, { count: 5, speed: 70, size: 1.3, life: 0.25, gravity: 160, color: STING_COLORS })
          }
          break
        case 'stun':
          this.#flash = 0.45
          this.#flashColor = '#fff2a0'
          break
        case 'chaser':
          this.#wisps(event.x, event.y, 6, 'rgba(210, 205, 220, 0.75)')
          break
        case 'letter':
          this.#letters[(event.player === 1 ? 1 : 0) * LETTER_WORD.length + event.letter] = 1
          break
        case 'word':
          this.#popup(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.36, `${LETTER_WORD}!`, '#ffd34a', 40, 2.2, 10, true)
          this.#bannerGlints.burst(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.36, { count: 30, speed: 160, size: 2.4, life: 0.9, gravity: 40, color: GOLD })
          break
        case 'extra-life': {
          const slot: PlayerSlot = event.player === 1 ? 1 : 0
          this.#popup(slot === 0 ? WORLD_WIDTH * 0.27 : WORLD_WIDTH * 0.73, 34, 'Extra bee!', BEE_TEXT_COLORS[slot], 16, 1.8, 10, true)
          break
        }
        case 'bonus-perfect':
          this.#popup(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.3, `Perfect! +${formatScore(event.score)}`, '#ffd34a', 26, 2.6, 8, true)
          this.#bannerGlints.burst(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.3, { count: 34, speed: 170, size: 2.4, life: 1, gravity: 40, color: GOLD })
          break
        case 'warp':
          this.#popup(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.36, `Off on the wind: ${event.rounds} rounds ahead!`, '#fff6c8', 18, 2.4, 8, true)
          break
        case 'honey':
          // The pots filled: honey drips from where they were won.
          for (let i = 0; i < 3 + Math.min(4, event.pots); i++) {
            this.#mote('drop', event.x + (Math.random() - 0.5) * 10, event.y, (Math.random() - 0.5) * 20, 10 + Math.random() * 30,
              0.5 + Math.random() * 0.3, 1.4 + Math.random(), HONEY_DRIP[i % HONEY_DRIP.length])
          }
          break
        case 'task':
          if (event.phase === 'done') {
            this.#twinkles(event.x, event.y, 8)
            this.#glints.burst(event.x, event.y, { count: 12, speed: 90, size: 1.8, life: 0.6, gravity: -20, color: GOLD })
          }
          break
        case 'boss-attack':
          if (event.attack === 'bolt') {
            this.#mote('bolt', event.x, event.y, 0, 0, 0.25, 70, BOLT_COLOR)
            this.#glints.burst(event.x, event.y, { count: 8, speed: 100, size: 1.6, life: 0.3, gravity: 0, color: ['#ffffff', BOLT_COLOR, '#ffd34a'] })
            this.#shaker.add(0.22)
          } else if (event.attack === 'rain') {
            for (let i = 0; i < 6; i++) {
              this.#mote('streak', event.x + (Math.random() - 0.5) * 60, event.y + Math.random() * 20, -10, 260, 0.35 + Math.random() * 0.2, 7, RAIN_COLORS[i % RAIN_COLORS.length])
            }
          }
          break
        case 'passive':
          if (event.phase === 'grow') {
            this.#twinkles(event.x, event.y, 6)
            this.#glints.burst(event.x, event.y, { count: 8, speed: 60, size: 1.6, life: 0.5, gravity: -30, color: [...HUSHBELL_COLOURS] })
          } else if (event.phase === 'gain') {
            this.#popup(event.x, event.y - 20, passivePopupText(event.kind, event.roundsLeft, event.changed), '#e8f0ff', 9, 1.8, 14)
          }
          break
        case 'perk-stage': {
          if (cinematic?.kind === 'perk-stage' && cinematic.player === event.player && event.stage === PERK_STAGES) break
          const color = BEE_TEXT_COLORS[event.player === 1 ? 1 : 0]
          this.#popup(event.x, event.y - 24, perkStageText(event.perk, event.stage), color, 11, 1.6, 14)
          this.#popup(event.x, event.y - 13, 'this round', color, 7, 1.6, 14)
          const third = event.stage >= PERK_STAGES
          this.#mote('halo', event.x, event.y, 0, 0, STAGE_BURST_TIME, third ? 15 : 10, color)
          for (let i = 0; i < 4; i++) {
            const angle = Math.PI / 4 + (i * Math.PI) / 2
            const reach = third ? 30 : 22
            this.#mote('twinkle', event.x, event.y, Math.cos(angle) * reach / STAGE_BURST_TIME, Math.sin(angle) * reach / STAGE_BURST_TIME,
              STAGE_BURST_TIME, third ? 3.4 : 2.6, i & 1 ? '#ffffff' : POWER_GOLD)
          }
          break
        }
        case 'aimed-stingers': {
          const slot: PlayerSlot = event.player === 1 ? 1 : 0
          this.#volleys.push({ slot, x: event.x, y: event.y, aims: event.aims, age: 0 })
          this.#volleyAims[slot] = event.aims
          const volley = { beaten: 0, shook: false }
          for (const aim of event.aims) this.#reticles.push({ slot, enemyId: aim.enemyId, volley, x: aim.x, y: aim.y, age: 0 })
          break
        }
        case 'range': {
          const slot = event.player === 1 ? 1 : 0
          const before = this.#rangePopups[slot]
          if (before) {
            const at = this.#popups.indexOf(before)
            if (at >= 0) this.#popups.splice(at, 1)
          }
          const words = event.unlocked ? `${RANGE_STOP_NAMES[Math.max(0, Math.min(RANGE_STOP_NAMES.length - 1, event.stop))]} range` : 'Find the reed pipe'
          this.#rangePopups[slot] = this.#popup(event.x, event.y - 22, words, BEE_TEXT_COLORS[slot], 9, 1.2, 12)
          this.#rangeMarks[slot] = event.unlocked && event.reach > 0 && Number.isFinite(event.reach)
            ? { x: event.x, y: event.y, facing: event.facing, reach: event.reach, age: 0 }
            : null
          break
        }
        case 'climb':
          if (event.phase === 'key') this.#popup(event.x, event.y - 20, `Key ${event.count}!`, '#ffe9a0', 10, 1.3, 14)
          else if (event.phase === 'open') this.#popup(event.x, event.y - 20, 'Door open!', '#ffe9a0', 12, 1.8, 14)
          break
        case 'trophy':
          if (cinematic?.kind === 'trophy' && cinematic.player === event.player && event.step >= TROPHY_LADDER.length) break
          this.#popup(event.x, event.y - 20, trophyText(event.step), POWER_GOLD, event.step >= TROPHY_LADDER.length ? 13 : 10, 1.5, 16)
          this.#twinkles(event.x, event.y, 5)
          break
        case 'tally':
          this.#beeNews.push({ kind: 'tally', slot: event.player, sum: event.sum })
          break
        case 'charm':
          this.#beeNews.push({ kind: 'charm', slot: event.player, colour: event.colour })
          break
        case 'swarm':
          if (cinematic?.kind !== 'swarm-call' || cinematic.player !== event.player) this.#beeNews.push({ kind: 'swarm', slot: event.player })
          break
        case 'pollen-burst':
          if (cinematic?.kind !== 'pollen-burst' || cinematic.player !== event.player) this.#beeNews.push({ kind: 'pollen', slot: event.player })
          break
        case 'flourish': {
          const perk = staged[event.player === 1 ? 1 : 0]
          this.#flourish = { slot: event.player, kind: event.kind, colour: flourishColour(event.kind, perk), name: flourishName(event.kind, perk), age: 0 }
          break
        }
        case 'stir':
          // The multi-shot's price, said as it starts and as it ends, over the
          // bee whose thistle stirs it once the renderer says where it is.
          this.#stirNews = { stage: event.stage, from: event.from }
          break
        case 'death':
          this.#shaker.add(0.75)
          this.#stars(event.x, event.y, 6)
          this.#wisps(event.x, event.y, 5, 'rgba(255, 255, 255, 0.8)')
          break
        case 'boss-hit':
          this.#shaker.add(0.34)
          this.#glints.burst(event.x, event.y, { count: 10, speed: 110, size: 2, life: 0.35, gravity: 0, color: ['#ffffff', '#f3e6ff', '#d4b8ff'] })
          this.#drops(event.x, event.y, 5)
          break
        case 'boss-storm':
          this.#shaker.add(0.18)
          break
        case 'boss-defeated':
          this.#shaker.add(1)
          this.#stars(event.x, event.y, 16)
          this.#glints.burst(event.x, event.y, { count: 40, speed: 200, size: 2.6, life: 1.1, gravity: 60, color: GOLD })
          break
        case 'trampoline': {
          // The pad dips and a ring squashes out from it; a pest's or an item's is smaller.
          const bee = event.player !== -1
          this.#mote('dip', event.x, event.y, 0, 0, DIP_TIME, bee ? 9 : 6, SCENE_INK)
          this.#mote('ring', event.x, event.y, 0, 0, RING_TIME, bee ? 7 : 5, RING_COLOR)
          if (bee) this.#drops(event.x, event.y - 2, 2)
          break
        }
        case 'fly':
        case 'glide':
          if (this.#takeoffs.length < MAX_TAKEOFFS) this.#takeoffs.push({ kind: event.type, slot: event.player })
          break
        case 'rain-hit':
          this.#splash(event.x, event.y)
          break
        case 'lucky':
          this.#sparkle(event.x, event.y, event.player)
          break
        case 'transition':
        case 'round-start':
        case 'game-over':
        case 'ending':
          // The places these effects were tied to are leaving the screen.
          this.#clearScene()
          break
        // Shown elsewhere, or not yet: each lane that draws one gives it a body.
        case 'jump':
        case 'blow':
        case 'respawn':
        case 'hurry':
        case 'shoot':
        case 'round-clear':
        case 'gust':
        case 'shop':
        case 'buy':
        case 'buy-refused':
        case 'ladder':
        case 'skill':
        case 'keepsake-grow':
        case 'keepsake':
        case 'keepsake-set':
        case 'boss-shed':
        case 'web-hit':
        case 'maze-gate':
        case 'maze-door':
        case 'maze-nectar':
        case 'maze-treasure':
        case 'maze-tick':
        case 'maze-clear':
        case 'wing':
          break
        default: {
          const unhandled: never = event
          void unhandled
        }
      }
    }
  }

  /** Where the pests and the shots are this frame (the renderer calls it
   *  beside anchor): each volley reticle follows its pest while a stinger
   *  still steers to it; a gold star where its pest is beaten, and a shake
   *  once two of one volley's are. */
  aimAt(enemies: readonly EnemyState[], projectiles: readonly ProjectileState[]): void {
    const reticles = this.#reticles
    for (let i = reticles.length - 1; i >= 0; i--) {
      const reticle = reticles[i]
      const pest = enemies.find(enemy => enemy.id === reticle.enemyId)
      const x = pest ? pest.body.x + pest.body.w / 2 : reticle.x
      const y = pest ? pest.body.y + pest.body.h / 2 : reticle.y
      if (pest && pest.phase === 'defeated') {
        this.#mote('star', x, y, 0, -30, 0.5, 5, POWER_GOLD)
        reticle.volley.beaten++
        if (reticle.volley.beaten >= 2 && !reticle.volley.shook) {
          reticle.volley.shook = true
          this.#shaker.add(0.3)
        }
        reticles.splice(i, 1)
        continue
      }
      const steered = projectiles.some(shot => !shot.spent && shot.aim !== null && shot.aim.enemyId === reticle.enemyId && shot.owner === reticle.slot)
      if (!pest || !steered) {
        reticles.splice(i, 1)
        continue
      }
      reticle.x = x
      reticle.y = y
    }
  }

  /** A puff behind a moving cloud of smoke (the renderer calls it as the smoke drifts). */
  wisp(x: number, y: number): void {
    this.#wisps(x, y, 1, 'rgba(200, 196, 212, 0.55)')
  }

  /** Start the flights, glides and stinger shots that began since the last
   *  frame at their bees (the renderer calls it with the bees, before it draws
   *  them): a flutter of puffs under a flying bee's wings, a petal twirling
   *  down from a gliding bee, a puff at the tail of a bee that shot its
   *  stinger, and that tail's flick. */
  anchor(players: readonly PlayerState[]): void {
    if (players.length > 0) this.#playerCount = players.length
    this.#anchorNews(players)
    for (const takeoff of this.#takeoffs) {
      if (takeoff.kind === 'sting') {
        this.#sting(players, takeoff.slot, takeoff.x, takeoff.y)
        continue
      }
      for (const player of players) {
        if (player.slot !== takeoff.slot) continue
        const x = player.body.x + player.body.w / 2
        if (takeoff.kind === 'fly') this.#flutter(x, player.body.y + player.body.h * 0.45)
        else this.#mote('petal', x + (Math.random() - 0.5) * 8, player.body.y - 4, 0, 22, 1.4, 3.2, PETAL_COLOR)
      }
    }
    this.#takeoffs.length = 0
    this.#volleyAims[0] = null
    this.#volleyAims[1] = null
    this.#handStir(players)
    if (this.#stirNews) this.#sayStir(players, this.#stirNews.stage, this.#stirNews.from)
    this.#stirNews = null
  }

  /** How far a bee's tail is flicked from the stinger it just shot: 1 as it
   *  fires, easing back to 0 over STING_FLICK_TIME. */
  stingFlick(slot: PlayerSlot): number {
    const t = this.#flicks[slot === 1 ? 1 : 0] / STING_FLICK_TIME
    return t > 0 ? Math.min(1, t) ** 2 : 0
  }

  /** How brightly a bee's wax shield flares from the pest it just beat in
   *  it: 1 as the pest is beaten, fading to 0 over SHIELD_FLARE_TIME. */
  shieldFlare(slot: PlayerSlot): number {
    const t = this.#flares[slot === 1 ? 1 : 0] / SHIELD_FLARE_TIME
    return t > 0 ? Math.min(1, t) ** 2 : 0
  }

  /** How freshly a bee collected a letter: 1 just now, 0 long ago. */
  letterGlow(slot: PlayerSlot, letter: number): number {
    if (letter < 0 || letter >= LETTER_WORD.length) return 0
    return this.#letters[(slot === 1 ? 1 : 0) * LETTER_WORD.length + letter]
  }

  /** The shake to add to the playfield this frame, in playfield units. */
  shake(): { readonly x: number; readonly y: number } {
    return this.#shaker.active ? this.#shaker.offset() : NO_SHAKE
  }

  /** Advance everything by real seconds. */
  update(dt: number): void {
    if (!(dt > 0)) return
    const step = Math.min(dt, 0.1)
    this.#shaker.update(step)
    this.#glints.update(step)
    this.#bannerGlints.update(step)
    if (this.#flash > 0) this.#flash = Math.max(0, this.#flash - step)
    for (let i = this.#volleys.length - 1; i >= 0; i--) {
      this.#volleys[i].age += step
      if (this.#volleys[i].age >= VOLLEY_FLASH_TIME) this.#volleys.splice(i, 1)
    }
    for (const reticle of this.#reticles) reticle.age += step
    for (let i = this.#swarms.length - 1; i >= 0; i--) {
      this.#swarms[i].age += step
      if (this.#swarms[i].age >= SWARM_SWEEP) this.#swarms.splice(i, 1)
    }
    for (const slot of [0, 1] as const) {
      const mark = this.#rangeMarks[slot]
      if (mark) {
        mark.age += step
        if (mark.age >= RANGE_MARK_TIME) this.#rangeMarks[slot] = null
      }
    }
    const flourish = this.#flourish
    if (flourish) {
      const before = flourish.age
      flourish.age += step
      if (flourish.kind === 'swarm-call' && before < FLOURISH_HOLD && flourish.age >= FLOURISH_HOLD) {
        this.#beeNews.push({ kind: 'swarm', slot: flourish.slot })
      }
      if (flourish.age >= FLOURISH_TIME) this.#flourish = null
    }
    for (let i = 0; i < this.#letters.length; i++) {
      if (this.#letters[i] > 0) this.#letters[i] = Math.max(0, this.#letters[i] - step)
    }
    for (let i = 0; i < this.#flicks.length; i++) {
      if (this.#flicks[i] > 0) this.#flicks[i] = Math.max(0, this.#flicks[i] - step)
      if (this.#flares[i] > 0) this.#flares[i] = Math.max(0, this.#flares[i] - step)
    }
    const motes = this.#motes
    for (let i = motes.length - 1; i >= 0; i--) {
      const mote = motes[i]
      mote.age += step
      if (mote.age >= mote.life) {
        this.#spare.push(mote)
        motes[i] = motes[motes.length - 1]
        motes.pop()
        continue
      }
      mote.x += mote.vx * step
      mote.y += mote.vy * step
      mote.angle += mote.spin * step
      if (mote.kind === 'drop') mote.vy += 420 * step
      else if (mote.kind === 'star') {
        mote.vy += 260 * step
        mote.vx *= 1 - 1.2 * step
      } else if (mote.kind === 'wisp') {
        mote.vx *= 1 - 1.5 * step
        mote.vy *= 1 - 1.5 * step
      } else if (mote.kind === 'petal') {
        // It sways from side to side as it settles.
        mote.vx = Math.sin(mote.age * 4.2 + mote.size) * 18
      }
    }
    const popups = this.#popups
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].age += step
      if (popups[i].age >= popups[i].life) popups.splice(i, 1)
    }
  }

  /** Draw every effect, in playfield units. `viewTop` is how far down a tall
   *  round the view is: what happened in the round moves up by it, while the
   *  flash and the banners stay on the screen. */
  draw(ctx: CanvasRenderingContext2D, time: number, viewTop = 0): void {
    const top = Number.isFinite(viewTop) ? viewTop : 0
    ctx.save()
    if (this.#flash > 0) {
      ctx.globalAlpha = Math.min(0.32, this.#flash * 0.7)
      ctx.fillStyle = this.#flashColor
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      ctx.globalAlpha = 1
    }
    if (top !== 0) ctx.translate(0, -top)
    this.#drawMotes(ctx)
    this.#glints.draw(ctx)
    this.#drawRangeMarks(ctx)
    this.#drawVolleys(ctx)
    this.#drawReticles(ctx, time)
    if (top !== 0) ctx.translate(0, top)
    this.#drawSwarms(ctx, time)
    this.#bannerGlints.draw(ctx)
    this.#drawPopups(ctx, time, top)
    ctx.restore()
  }

  /** Drop everything (the overlay closed, or the scene changed). */
  clear(): void {
    this.#clearScene()
    this.#stirSlot = -1
    this.#letters.fill(0)
    this.#shaker.update(10)
  }

  // ── making effects ─────────────────────────────────────────────────────

  #clearScene(): void {
    for (const mote of this.#motes) this.#spare.push(mote)
    this.#motes.length = 0
    this.#popups.length = 0
    this.#glints.clear()
    this.#bannerGlints.clear()
    this.#takeoffs.length = 0
    this.#stirNews = null
    this.#stirPopup = null
    this.#flicks.fill(0)
    this.#flares.fill(0)
    this.#flash = 0
    this.#rangePopups.fill(null)
    this.#rangeMarks.fill(null)
    this.#volleys.length = 0
    this.#reticles.length = 0
    this.#volleyAims.fill(null)
    this.#swarms.length = 0
    this.#beeNews.length = 0
    this.#flourish = null
  }

  /** The news that waited for its bee: the tally over it, the charm's
   *  sparkle round it, the swarm from its side, the pollen from it. */
  #anchorNews(players: readonly PlayerState[]): void {
    for (const news of this.#beeNews) {
      const bee = players.find(player => player.slot === news.slot)
      const x = bee ? bee.body.x + bee.body.w / 2 : WORLD_WIDTH / 2
      const y = bee ? bee.body.y + bee.body.h / 2 : WORLD_HEIGHT / 2
      switch (news.kind) {
        case 'tally':
          this.#popup(x, (bee ? bee.body.y : y) - 14, `Tally ${news.sum}!`, BEE_TEXT_COLORS[news.slot === 1 ? 1 : 0], 12, 1.8, 16)
          break
        case 'charm': {
          const colour = charmSparkleColour(news.colour)
          for (let i = 0; i < 10; i++) {
            const angle = (i * Math.PI) / 5
            this.#mote('twinkle', x + Math.cos(angle) * 8, y + Math.sin(angle) * 8, Math.cos(angle) * 40, Math.sin(angle) * 40 - 8,
              0.7, 3 + (i & 1), i & 1 ? '#ffffff' : colour)
          }
          this.#glints.burst(x, y, { count: 14, speed: 100, size: 2, life: 0.7, gravity: -10, color: [colour, '#ffffff'] })
          break
        }
        case 'swarm':
          if (this.#swarms.length < 4) this.#swarms.push({ way: x <= WORLD_WIDTH / 2 ? 1 : -1, age: 0 })
          break
        case 'pollen':
          this.#flash = 0.35
          this.#flashColor = '#fff2a0'
          for (let i = 0; i < POLLEN_SHOTS; i++) {
            const angle = (i * Math.PI * 2) / POLLEN_SHOTS
            this.#mote('twinkle', x, y, Math.cos(angle) * 90, Math.sin(angle) * 90, 0.45, 3, i & 1 ? '#ffe14d' : '#fff6b0')
          }
          break
        default: {
          const unhandled: never = news
          void unhandled
        }
      }
    }
    this.#beeNews.length = 0
  }

  #mote(kind: MoteKind, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (this.#motes.length >= MAX_MOTES) return
    const mote = this.#spare.pop() ?? { kind, x, y, vx, vy, age: 0, life, size, angle: 0, spin: 0, color }
    mote.kind = kind
    mote.x = x
    mote.y = y
    mote.vx = vx
    mote.vy = vy
    mote.age = 0
    mote.life = life
    mote.size = size
    mote.angle = Math.random() * Math.PI * 2
    mote.spin = (Math.random() - 0.5) * 10
    mote.color = color
    this.#motes.push(mote)
  }

  #popup(x: number, y: number, text: string, color: string, size: number, life: number, rise: number, banner = false): Popup | null {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    if (this.#popups.length >= MAX_POPUPS) this.#popups.shift()
    const popup: Popup = { x, y, text, color, size, age: 0, life, rise, banner, power: null }
    this.#popups.push(popup)
    return popup
  }

  /** Soap droplets flung from a burst. */
  #drops(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 50 + Math.random() * 70
      this.#mote('drop', x + Math.cos(angle) * 8, y + Math.sin(angle) * 8, Math.cos(angle) * speed, Math.sin(angle) * speed - 50,
        0.35 + Math.random() * 0.2, 1.3 + Math.random() * 1.1, DROP_COLORS[i % DROP_COLORS.length])
    }
  }

  /** Little gold stars thrown up from a beaten pest. */
  #stars(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const speed = 70 + Math.random() * 90
      this.#mote('star', x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.55 + Math.random() * 0.3, 2.6 + Math.random() * 1.6, GOLD[i % GOLD.length])
    }
  }

  /** Twinkles that hang where something was taken. */
  #twinkles(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const reach = 4 + Math.random() * 10
      this.#mote('twinkle', x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, Math.cos(angle) * 14, Math.sin(angle) * 14 - 10,
        0.4 + Math.random() * 0.35, 2.4 + Math.random() * 1.6, i & 1 ? '#ffffff' : '#ffe27a')
    }
  }

  /** Puffs flung down and back from a bee's wings as it takes to the air. */
  #flutter(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      const side = i & 1 ? 1 : -1
      this.#mote('wisp', x + side * (4 + Math.random() * 5), y, side * (14 + Math.random() * 22), 30 + Math.random() * 35,
        0.3 + Math.random() * 0.2, 1.6 + Math.random() * 1.4, PUFF_COLOR)
    }
  }

  /** A stinger bee `slot` shot, set out from (x, y). A bee in play shot it
   *  itself: the puff goes at its tail, blown behind it, and its tail flicks.
   *  A bee not in play (dying, carried, out, or not drawn) did not: the bubble
   *  shot it, so the puff goes where it set out. */
  #sting(players: readonly PlayerState[], slot: PlayerSlot, x: number, y: number): void {
    const bee = players.find(player => player.slot === slot && player.phase === 'playing')
    if (!bee) {
      this.#tailPuff(x, y, 0)
      return
    }
    const aims = this.#volleyAims[slot === 1 ? 1 : 0]
    if (aims && aims.length > 0) {
      // A compass volley: a puff along each way its stingers set out.
      const x0 = bee.body.x + bee.body.w / 2
      const y0 = bee.body.y + bee.body.h / 2
      for (const aim of aims) {
        for (let i = 0; i < 2; i++) {
          this.#mote('wisp', x0 + aim.dx * 8, y0 + aim.dy * 8, aim.dx * (30 + Math.random() * 20), aim.dy * (30 + Math.random() * 20),
            0.25 + Math.random() * 0.1, 1.4 + Math.random(), PUFF_COLOR)
        }
      }
    } else {
      const back = bee.facing < 0 ? 1 : -1
      this.#tailPuff(bee.body.x + bee.body.w / 2 + back * bee.body.w / 2, bee.body.y + bee.body.h * 0.62, back)
    }
    this.#flicks[slot === 1 ? 1 : 0] = STING_FLICK_TIME
  }

  /** The bee whose stage stirs the pests: the one holding the highest
   *  thistle stage in play, the bee that stirred last breaking a tie;
   *  undefined when no bee holds it. */
  #stirringBee(players: readonly PlayerState[]): PlayerState | undefined {
    let bee: PlayerState | undefined
    let best = 0
    for (const player of players) {
      const stage = thistleStageOf(player)
      if (stage > best || (stage === best && stage > 0 && player.slot === this.#stirSlot)) {
        bee = player
        best = stage
      }
    }
    return bee
  }

  /** The stir belongs to the bee whose stage stirs it: when another bee now
   *  holds the highest stage (the first lost its thistle, or the other holds
   *  more), the stir is that bee's, so its calm (or rise) is said over it.
   *  Runs every frame, news or not, since a thistle passing between bees
   *  changes no stage and sends no event. */
  #handStir(players: readonly PlayerState[]): void {
    if (this.#stirSlot === -1) return
    const bee = this.#stirringBee(players)
    if (bee) this.#stirSlot = bee.slot
  }

  /** The stir's words over the bee whose stage stirs the pests (the
   *  highest stage held, the bee that stirred last breaking a tie), or, for a
   *  calm, over the bee that stirred them; across the middle when no such
   *  bee is found. A fall that leaves them stirred says nothing. */
  #sayStir(players: readonly PlayerState[], stage: number, from: number): void {
    const words = stirWords(stage, from)
    if (words === null) return
    const bee = stage > 0
      ? this.#stirringBee(players)
      : players.find(player => player.slot === this.#stirSlot && player.phase !== 'out')
    if (this.#stirPopup) {
      const at = this.#popups.indexOf(this.#stirPopup)
      if (at >= 0) this.#popups.splice(at, 1)
    }
    this.#stirPopup = bee
      ? this.#popup(bee.body.x + bee.body.w / 2, bee.body.y - STIR_LIFT, words, STIR_VIOLET, STIR_TEXT_SIZE, STIR_LIFE, STIR_RISE)
      : this.#popup(WORLD_WIDTH / 2, WORLD_HEIGHT * 0.24, words, STIR_VIOLET, 16, STIR_LIFE, 10, true)
    if (bee && stage > 0) this.#stirSlot = bee.slot
  }

  /** A puff of air and a few amber glints where a stinger left a bee's tail,
   *  blown `back` (1 right, -1 left, 0 every way). */
  #tailPuff(x: number, y: number, back: number): void {
    for (let i = 0; i < 4; i++) {
      const spread = back === 0 ? (Math.random() - 0.5) * 60 : back * (18 + Math.random() * 26)
      this.#mote('wisp', x, y + (Math.random() - 0.5) * 4, spread, (Math.random() - 0.5) * 16,
        0.25 + Math.random() * 0.15, 1.4 + Math.random() * 1.2, PUFF_COLOR)
    }
    this.#glints.burst(x, y, { count: 5, speed: 60, size: 1.4, life: 0.3, gravity: 40, color: STING_COLORS })
  }

  /** Small amber stars thrown up where a bee's stinger beat a pest. */
  #stingStars(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2
      const speed = 50 + Math.random() * 50
      this.#mote('star', x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.35 + Math.random() * 0.15,
        1.5 + Math.random() * 0.7, STING_COLORS[i % STING_COLORS.length])
    }
  }

  /** A raindrop bursting on a bee: rain-coloured droplets and a small ring. */
  #splash(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6
      const speed = 40 + Math.random() * 60
      this.#mote('drop', x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.3 + Math.random() * 0.2,
        1.1 + Math.random() * 0.9, RAIN_COLORS[i % RAIN_COLORS.length])
    }
    this.#mote('ring', x, y, 0, 0, RING_TIME, 4, RING_COLOR)
  }

  /** Twinkles opening out in a ring round a lucky bee, in its colour and gold, and a few glints. */
  #sparkle(x: number, y: number, slot: PlayerSlot): void {
    const bee = BEE_TEXT_COLORS[slot === 1 ? 1 : 0]
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI / 4) * i
      this.#mote('twinkle', x + Math.cos(angle) * 9, y + Math.sin(angle) * 9, Math.cos(angle) * 34, Math.sin(angle) * 34 - 8,
        0.6 + Math.random() * 0.2, 2.6 + Math.random(), i & 1 ? bee : '#fff3a0')
    }
    this.#glints.burst(x, y, { count: 12, speed: 80, size: 1.8, life: 0.6, gravity: -20, color: LUCKY_COLORS })
  }

  #wisps(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      this.#mote('wisp', x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 30, -8 - Math.random() * 16,
        0.5 + Math.random() * 0.4, 3 + Math.random() * 3, color)
    }
  }

  // ── drawing ────────────────────────────────────────────────────────────

  #drawMotes(ctx: CanvasRenderingContext2D): void {
    if (!this.#motes.length) return
    ctx.lineJoin = 'round'
    for (const mote of this.#motes) {
      const k = 1 - mote.age / mote.life
      switch (mote.kind) {
        case 'drop':
          ctx.globalAlpha = Math.min(1, k * 1.6)
          ctx.fillStyle = mote.color
          ctx.beginPath()
          ctx.arc(mote.x, mote.y, mote.size * (0.5 + k * 0.5), 0, Math.PI * 2)
          ctx.fill()
          ctx.lineWidth = 0.6
          ctx.strokeStyle = 'rgba(40, 90, 130, 0.55)'
          ctx.stroke()
          break
        case 'star':
          ctx.globalAlpha = Math.min(1, k * 2)
          ctx.save()
          ctx.translate(mote.x, mote.y)
          ctx.rotate(mote.angle)
          ctx.beginPath()
          addStar(ctx, mote.size * (0.6 + k * 0.4))
          ctx.fillStyle = mote.color
          ctx.fill()
          ctx.lineWidth = 0.9
          ctx.strokeStyle = SCENE_INK
          ctx.stroke()
          ctx.restore()
          break
        case 'twinkle': {
          const grow = Math.sin(Math.min(1, mote.age / mote.life) * Math.PI)
          ctx.globalAlpha = 0.95
          ctx.fillStyle = mote.color
          ctx.beginPath()
          addTwinkle(ctx, mote.x, mote.y, mote.size * grow)
          ctx.fill()
          break
        }
        case 'wisp':
          ctx.globalAlpha = k * 0.8
          ctx.fillStyle = mote.color
          ctx.beginPath()
          ctx.arc(mote.x, mote.y, mote.size * (1.6 - k * 0.6), 0, Math.PI * 2)
          ctx.fill()
          break
        case 'ring': {
          // A flat ring spreading out along the ground from a bounce.
          const r = mote.size * (1 + (1 - k) * 1.4)
          ctx.globalAlpha = k * 0.9
          ctx.lineWidth = 1.4
          ctx.strokeStyle = mote.color
          ctx.beginPath()
          ctx.ellipse(mote.x, mote.y, r, r * 0.32, 0, 0, Math.PI * 2)
          ctx.stroke()
          break
        }
        case 'dip': {
          // The pad sagging under the bounce and springing back.
          const sag = 2.6 * Math.sin(Math.PI * Math.min(1, mote.age / mote.life))
          ctx.globalAlpha = 0.6
          ctx.lineWidth = 1.3
          ctx.strokeStyle = mote.color
          ctx.beginPath()
          ctx.moveTo(mote.x - mote.size, mote.y)
          ctx.quadraticCurveTo(mote.x, mote.y + sag * 2, mote.x + mote.size, mote.y)
          ctx.stroke()
          break
        }
        case 'halo': {
          // A ring opening out round a bee whose perk rose a stage, inked.
          const r = mote.size * (1 + (1 - k) * 0.8)
          ctx.globalAlpha = k
          ctx.beginPath()
          ctx.arc(mote.x, mote.y, r, 0, Math.PI * 2)
          ctx.lineWidth = 3
          ctx.strokeStyle = SCENE_INK
          ctx.stroke()
          ctx.lineWidth = 1.6
          ctx.strokeStyle = mote.color
          ctx.stroke()
          break
        }
        case 'bolt': {
          // A jagged bolt down from the cloud to where it struck.
          ctx.globalAlpha = k
          ctx.beginPath()
          ctx.moveTo(mote.x - 4, mote.y - mote.size)
          for (let i = 1; i <= 5; i++) ctx.lineTo(mote.x + (i & 1 ? 5 : -5) * (1 - i / 6), mote.y - mote.size + (mote.size * i) / 5)
          ctx.lineWidth = 3.6
          ctx.strokeStyle = SCENE_INK
          ctx.stroke()
          ctx.lineWidth = 1.8
          ctx.strokeStyle = mote.color
          ctx.stroke()
          break
        }
        case 'streak':
          // A raindrop falling slant.
          ctx.globalAlpha = Math.min(1, k * 2)
          ctx.beginPath()
          ctx.moveTo(mote.x, mote.y)
          ctx.lineTo(mote.x + mote.vx * 0.03, mote.y - mote.size)
          ctx.lineWidth = 1.2
          ctx.strokeStyle = mote.color
          ctx.stroke()
          break
        case 'petal':
          ctx.globalAlpha = Math.min(1, k * 2.5)
          ctx.save()
          ctx.translate(mote.x, mote.y)
          ctx.rotate(mote.angle)
          ctx.beginPath()
          addPetal(ctx, mote.size)
          ctx.fillStyle = mote.color
          ctx.fill()
          ctx.lineWidth = 0.7
          ctx.strokeStyle = SCENE_INK
          ctx.stroke()
          ctx.restore()
          break
      }
    }
    ctx.globalAlpha = 1
  }

  /** A range's reach marker: dots along the bee's facing out to its reach,
   *  each the bee's colour over ink, and a tick at the end, fading. */
  #drawRangeMarks(ctx: CanvasRenderingContext2D): void {
    for (const slot of [0, 1] as const) {
      const mark = this.#rangeMarks[slot]
      if (!mark) continue
      ctx.globalAlpha = Math.max(0, 1 - mark.age / RANGE_MARK_TIME)
      ctx.beginPath()
      for (let d = RANGE_DOT_GAP; d < mark.reach; d += RANGE_DOT_GAP) {
        ctx.moveTo(mark.x + mark.facing * d + 1.2, mark.y)
        ctx.arc(mark.x + mark.facing * d, mark.y, 1.2, 0, Math.PI * 2)
      }
      const end = mark.x + mark.facing * mark.reach
      ctx.moveTo(end, mark.y - 4)
      ctx.lineTo(end, mark.y + 4)
      ctx.lineWidth = 2.6
      ctx.strokeStyle = SCENE_INK
      ctx.stroke()
      ctx.lineWidth = 1.2
      ctx.strokeStyle = BEE_TEXT_COLORS[slot]
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  /** A compass volley's flash: a burst at the bee and a ray along each aim, in its colour over ink. */
  #drawVolleys(ctx: CanvasRenderingContext2D): void {
    for (const volley of this.#volleys) {
      const k = 1 - volley.age / VOLLEY_FLASH_TIME
      ctx.globalAlpha = Math.max(0, k)
      ctx.fillStyle = '#fff6d0'
      ctx.beginPath()
      ctx.arc(volley.x, volley.y, 4 + 6 * (1 - k), 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      for (const aim of volley.aims) {
        ctx.moveTo(volley.x + aim.dx * 6, volley.y + aim.dy * 6)
        ctx.lineTo(volley.x + aim.dx * VOLLEY_RAY, volley.y + aim.dy * VOLLEY_RAY)
      }
      ctx.lineCap = 'round'
      ctx.lineWidth = 3.4
      ctx.strokeStyle = SCENE_INK
      ctx.stroke()
      ctx.lineWidth = 1.8
      ctx.strokeStyle = BEE_TEXT_COLORS[volley.slot]
      ctx.stroke()
      ctx.lineCap = 'butt'
    }
    ctx.globalAlpha = 1
  }

  /** A reticle on each pest a volley aimed at: a ring with four ticks, the bee's colour over ink. */
  #drawReticles(ctx: CanvasRenderingContext2D, time: number): void {
    if (!this.#reticles.length) return
    const pulse = 1 + 0.12 * Math.sin((Number.isFinite(time) ? time : 0) * 10)
    for (const reticle of this.#reticles) {
      const r = 8 * pulse * (reticle.age < 0.15 ? 1.6 - reticle.age * 4 : 1)
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.moveTo(reticle.x + r, reticle.y)
      ctx.arc(reticle.x, reticle.y, r, 0, Math.PI * 2)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(reticle.x + dx * (r - 3), reticle.y + dy * (r - 3))
        ctx.lineTo(reticle.x + dx * (r + 3), reticle.y + dy * (r + 3))
      }
      ctx.lineWidth = 3
      ctx.strokeStyle = SCENE_INK
      ctx.stroke()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = BEE_TEXT_COLORS[reticle.slot]
      ctx.stroke()
    }
  }

  /** A swarm call's small bees sweeping across the screen from the taker's side. */
  #drawSwarms(ctx: CanvasRenderingContext2D, time: number): void {
    const t = Number.isFinite(time) ? time : 0
    for (const swarm of this.#swarms) {
      const share = swarm.age / SWARM_SWEEP
      for (let i = 0; i < SWARM_BEES; i++) {
        const along = share * (WORLD_WIDTH + 80) - 40 - (i % 3) * 14
        const x = swarm.way > 0 ? along : WORLD_WIDTH - along
        const y = WORLD_HEIGHT * (0.12 + (0.76 * i) / (SWARM_BEES - 1)) + Math.sin(t * 9 + i * 1.7) * 6
        ctx.globalAlpha = 1
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
        ctx.beginPath()
        ctx.ellipse(x - swarm.way * 1, y - 4, 2.4, 1.6, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(x, y, 4, 2.8, 0, 0, Math.PI * 2)
        ctx.fillStyle = SWARM_BODY
        ctx.fill()
        ctx.lineWidth = 1
        ctx.strokeStyle = SCENE_INK
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  /** The flourish is composed in screen space, independent of the camera zoom. */
  drawFlourish(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const flourish = this.#flourish
    if (!flourish) return
    const age = flourish.age
    const release = Math.max(0, (age - FLOURISH_HOLD) / FLOURISH_OUT)
    const settle = easeOutCubic(Math.min(1, age / 0.26))
    const reveal = easeOutCubic(Math.min(1, Math.max(0, (age - 0.16) / 0.24)))
    const visible = settle * (1 - release)
    const arc = Math.PI * 2
    ctx.save()
    ctx.globalAlpha = visible * 0.88
    ctx.fillStyle = '#071514'
    ctx.fillRect(0, 0, WORLD_WIDTH, 28 * settle)
    ctx.fillRect(0, WORLD_HEIGHT - 36 * settle, WORLD_WIDTH, 36 * settle)

    if (this.#flourishFlashes) {
      for (const onset of FLOURISH_FLASH_CUES) {
        const since = (age - onset) / FLOURISH_FLASH_TIME
        if (since <= 0 || since >= 1) continue
        ctx.globalAlpha = FLOURISH_FLASH_ALPHA * Math.sin(since * Math.PI)
        ctx.fillStyle = FLOURISH_FLASH_COLOR
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      }
    }

    // Suspended pollen traces the slow orbit, then springs outward on release.
    const drift = age * 0.24
    const burst = easeOutCubic(release) * 90
    ctx.globalAlpha = visible * 0.62
    ctx.strokeStyle = flourish.colour
    for (const [radius, tilt, reverse] of [[54, -0.42, 1], [75, 0.34, -1]]) {
      const angle = drift * reverse + radius / 32
      ctx.beginPath()
      ctx.ellipse(x, y, radius + burst, (radius + burst) * 0.58, tilt, angle, angle + 4.4)
      ctx.lineWidth = radius === 54 ? 1.65 : 0.75
      ctx.stroke()
    }
    for (let i = 0; i < 24; i++) {
      const angle = i / 24 * arc + drift
      const radius = 57 + (i * 19) % 59 + burst
      const px = x + Math.cos(angle) * radius
      const py = y + Math.sin(angle) * radius * 0.7
      const size = 1.3 + (i % 4) * 0.55
      const tail = 5 + burst * 0.24
      ctx.globalAlpha = visible * (0.28 + (i % 5) * 0.12)
      ctx.beginPath()
      ctx.moveTo(px - Math.cos(angle) * tail, py - Math.sin(angle) * tail)
      ctx.lineTo(px, py)
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = i % 3 === 0 ? FLOURISH_FLASH_COLOR : flourish.colour
      ctx.fillRect(px - size / 2, py - size / 2, size, size)
    }

    const captionX = WORLD_WIDTH / 2
    const captionY = (y > WORLD_HEIGHT * 0.57 ? 64 : WORLD_HEIGHT - 64) + (1 - reveal) * 10
    const rule = 114 * reveal
    ctx.globalAlpha = reveal * (1 - release)
    ctx.fillStyle = flourish.colour
    ctx.fillRect(captionX - rule, captionY - 22, rule * 2, 1.5)
    ctx.fillRect(captionX - rule * 0.55, captionY + 21, rule * 1.1, 1)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = sceneFont(31)
    drawSceneText(ctx, flourish.name, captionX, captionY, '#fff5dc', SCENE_INK, 5)
    ctx.restore()
  }

  /** Every pop-up: a banner where it was put on the screen, any other `top` higher, with the round. */
  #drawPopups(ctx: CanvasRenderingContext2D, time: number, top: number): void {
    if (!this.#popups.length) return
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const popup of this.#popups) {
      const t = popup.age / popup.life
      const fadeIn = popup.banner ? easeOutBack(Math.min(1, popup.age / 0.3)) : easeOutCubic(Math.min(1, popup.age / 0.12))
      const alpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1
      const y = (popup.banner ? popup.y : popup.y - top) - popup.rise * easeOutCubic(t)
      const x = popup.banner ? popup.x : Math.max(24, Math.min(WORLD_WIDTH - 24, popup.x))
      ctx.globalAlpha = Math.max(0, alpha)
      ctx.save()
      ctx.translate(x, y)
      const scale = popup.banner ? Math.max(0.01, fadeIn) : 0.6 + 0.4 * fadeIn
      ctx.scale(scale, scale)
      if (popup.power) {
        drawPowerIcon(ctx, popup.power, 0, -popup.size - 5, 12)
      }
      ctx.font = sceneFont(popup.size)
      const wobble = popup.banner ? Math.sin(time * 9) * 0.04 : 0
      if (wobble) ctx.rotate(wobble)
      drawSceneText(ctx, popup.text, 0, 0, popup.color, SCENE_INK, popup.banner ? Math.max(3, popup.size * 0.16) : 3)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }
}

function addStar(ctx: CanvasRenderingContext2D, r: number): void {
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (Math.PI / 5) * i
    const radius = i & 1 ? r * 0.45 : r
    if (i === 0) ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    else ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  ctx.closePath()
}

/** A petal around the origin, `r` long, pointed at both ends. */
function addPetal(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.moveTo(0, -r)
  ctx.quadraticCurveTo(r * 0.8, -r * 0.2, 0, r)
  ctx.quadraticCurveTo(-r * 0.8, -r * 0.2, 0, -r)
  ctx.closePath()
}

function addTwinkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const w = r * 0.26
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x + w, y - w, x + r, y)
  ctx.quadraticCurveTo(x + w, y + w, x, y + r)
  ctx.quadraticCurveTo(x - w, y + w, x - r, y)
  ctx.quadraticCurveTo(x - w, y - w, x, y - r)
  ctx.closePath()
}
