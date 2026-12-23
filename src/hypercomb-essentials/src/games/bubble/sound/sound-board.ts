// games/bubble/sound/sound-board.ts
//
// THE SOUND BOARD. The shell makes one, unlocks it on the first key or touch,
// and every frame hands it the game's events and the music scene. Effects are
// GameAudio one-shots (games/audio.ts); the music is the sequencer in
// sound/music.ts playing the tunes in sound/tunes.ts.
//
// Two things reach past GameAudio, and why:
// - The music has an AudioContext of its own (music.ts says why): GameAudio
//   has no clock to book a tune against and cannot take a note back.
// - The mute is the board's own. GameAudio's mute writes the choice to the
//   browser's storage, which this game must not do (the shell keeps the
//   choice for the session). So GameAudio gets a storage key nothing ever
//   writes, and so always starts unmuted; a muted board starts no effect; and
//   the effects still ringing when the mute comes are silenced by holding
//   GameAudio's duck all the way down.
//
// Nothing here may throw. With no Web Audio (tests, old browsers) the board
// stays silent, and a fault inside it is reported once and never stops play.

import { GameAudio } from '../../audio.js'
import type { NoiseOpts, ToneOpts } from '../../audio.js'
import {
  FLOURISH_HOLD, KEEPSAKE_VALUE_FIRST, KEEPSAKE_VALUE_STEP, RANGE_STOP_OF, SWARM_SWEEP, TALLY_GAP, TROPHY_LADDER,
} from '../engine/constants.js'
import { GEM_KINDS } from '../engine/types.js'
import type {
  BossAttack, BubbleCargo, ClimbPhase, GameEvent, GameReadout, PassiveKind, PlayerSlot, PowerUpKind, ProjectileKind,
  TreatKind, World,
} from '../engine/types.js'
import { WORLD_IDS, isTreatRoom } from '../rounds/round-format.js'
import type { EnemyKind, SpecialKind, WorldId } from '../rounds/round-format.js'
import { compileTune, MusicSequencer } from './music.js'
import type { CompiledTune } from './music.js'
import { TUNE_BOOK } from './tunes.js'
import type { TuneId } from './tunes.js'

export type MusicScene =
  | 'silent' | 'title' | WorldId | 'bonus' | 'maze' | 'boss' | 'final' | 'shop' | 'hurry' | 'clear' | 'gameover' | 'ending'

/** The music a game in this state should be playing. Through the clear and
 *  the scroll to the next round the round's own music carries on (the clear
 *  jingle plays over it, from the round-clear event), so 'clear' is a scene
 *  the shell may set but this never picks. */
export function sceneFor(game: GameReadout): MusicScene {
  switch (game.state) {
    case 'ready': return 'title'
    case 'intro':
    case 'playing':
    case 'clear': return roundScene(game.world)
    // The world arriving is not heard until its banner: the round just won keeps playing.
    case 'transition': return roundScene(game.transition?.from ?? game.world)
    case 'gameover': return 'gameover'
    case 'ending': return 'ending'
    case 'shop': return 'shop'
    default: {
      const unhandled: never = game.state
      void unhandled
      return 'silent'
    }
  }
}

function roundScene(world: World): MusicScene {
  const definition = world.definition
  if (definition.kind === 'maze') return 'maze'
  if (isTreatRoom(definition.kind)) return 'bonus'
  if (definition.kind === 'boss') {
    // Once a boss is beaten its tune stops, so its fall, the fanfare and the
    // clear jingle are heard on their own.
    const boss = world.boss
    if (boss && (boss.defeated || boss.phase === 'dying')) return 'silent'
    // The final fight plays the boss tune a step faster.
    return boss?.kind === FINAL_BOSS ? 'final' : 'boss'
  }
  return world.hurry.triggered ? 'hurry' : definition.world
}

function isWorldScene(scene: MusicScene): scene is WorldId {
  return (WORLD_IDS as readonly string[]).includes(scene)
}

/** A hurrying round plays its world's tune this much faster. */
const HURRY_SPEED = 1.25
/** The boss whose fight ends the run. */
const FINAL_BOSS = 'japanese-hornet'
/** The final fight plays the boss tune this much faster: a whole step. */
const FINAL_SPEED = 2 ** (2 / 12)
/** A storage key nothing writes, so GameAudio never starts muted by a choice saved elsewhere. */
const EFFECTS_STORAGE_KEY = 'hc:bubblebee-effects-unsaved'
/** Held this long, GameAudio's duck is a mute that is never saved. */
const MUTE_HOLD_SECONDS = 86400

type Priority = 0 | 1 | 2
/** How many effect voices may ring at once before a sound of each priority
 *  is left out. Busy small sounds (pops, puffs, jumps) give way first, so a
 *  long chain never piles up into a roar; the big moments always play. */
const VOICE_LIMITS: Readonly<Record<Priority, number>> = { 0: 7, 1: 10, 2: Infinity }
/** In one frame's events: at most this many chained pops, loose pops and defeats are heard. */
const MAX_CHAIN_POPS = 3
const MAX_LOOSE_POPS = 2
const MAX_DEFEATS = 3
/** Chains older than this many are forgotten. */
const MAX_CHAINS = 32

// Pitches, in hertz.
/** A defeat climbs an A major arpeggio with its place in the chain, and tops out. */
const DEFEAT_LADDER: readonly number[] = [440, 554.37, 659.26, 880, 1108.73, 1318.51, 1760]
/** A treat sounds higher the more it is worth. */
const TREAT_NOTES: Readonly<Record<TreatKind, number>> = {
  berry: 1046.5, pear: 1174.66, honeycomb: 1318.51, 'honey-jar': 1567.98, sunflower: 1760,
  'royal-jelly': 2093, 'golden-pollen': 2349.32, 'crown-cake': 2637.02, 'honey-drop': 1567.98,
  amber: 1318.51, 'dew-pearl': 1567.98, 'leaf-emerald': 2093, 'sky-sapphire': 2637.02,
  'golden-comb': 2793.83,
  // The points ladders' looks: a step look on one note, its large look an octave up.
  'clover-bun': 1174.66, 'meadow-hamper': 2349.32, 'cherry-tart': 1174.66, 'apple-crate': 2349.32,
  'comb-square': 1174.66, 'honey-barrel': 2349.32, 'lily-cake': 1174.66, 'lotus-platter': 2349.32,
  'fig-bun': 1174.66, 'fig-basket': 2349.32, 'moon-biscuit': 1174.66, 'moon-tower': 2349.32,
  'raindrop-candy': 1174.66, 'thunder-jar': 2349.32, 'royal-tart': 1174.66, 'royal-feast': 2349.32,
  // The trophy ladder climbs a step a trophy.
  acorn: 1174.66, hazelnut: 1318.51, rosehip: 1396.91, fig: 1567.98,
  plum: 1760, peach: 1975.53, 'amber-honey': 2093, 'star-blossom': 2349.32,
  // The charms, dearer and higher.
  'charm-coral': 1318.51, 'charm-saffron': 1567.98, 'charm-jade': 1760, 'charm-azure': 2093, 'charm-violet': 2637.02,
}
/** Honey drops in a bonus room climb this ladder a rung at a time, and start over at the top. */
const DROP_LADDER: readonly number[] = [783.99, 880, 987.77, 1174.66, 1318.51, 1567.98, 1760, 1975.53, 2349.32, 2637.02]
/** A letter's note by its place in the word. */
const LETTER_NOTES: readonly number[] = [1046.5, 1174.66, 1318.51, 1567.98, 1760]
/** Each pest sounds a little different as a bubble closes round it. */
const TRAP_PITCH: Readonly<Record<EnemyKind, number>> = {
  ant: 1, beetle: 0.9, hopper: 1.1, hornet: 1.05, wasp: 1.15, moth: 0.95, spider: 0.85, 'giant-hornet': 0.75,
}
/** The note a power-up lands on at the end of its sweep. */
const POWER_NOTES: Readonly<Record<PowerUpKind, number>> = {
  nectar: 1318.51, clover: 1567.98, mint: 1760, 'wax-shield': 1046.5, 'thunder-flower': 2093, dandelion: 2349.32,
  shoe: 1975.53, wings: 2637.02, umbrella: 1174.66, thistle: 1396.91, rose: 2793.83,
  'waggle-compass': 2217.46, 'reed-pipe': 1479.98, 'swarm-call': 1661.22, 'pollen-burst': 1864.66,
}
/** The note every event without a sound of its own plays, until its lane gives it one. */
const PLACEHOLDER_NOTE = 880
/** A shielded defeat's treat chimes a whole step (two semitones) brighter. */
const SHIELDED_TREAT_STEP = 2 ** (2 / 12)
/** The second bee sounds a little higher, so two players can tell their own sounds. */
const SLOT_PITCH: Readonly<Record<PlayerSlot, number>> = { 0: 1, 1: 1.12 }
/** Pests and treats bouncing on trampolines closer together than this are heard as one. */
const TRAMPOLINE_GAP = 0.08
/** A whole step (two semitones), the climb of the ladders and the tally. */
const WHOLE_STEP = 2 ** (2 / 12)
/** A powered defeat (Extreme's double) rings an accent this far over its note: two octaves. */
const POWERED_ACCENT = 4
/** The hushbell's chime: its first note, and the thirds it climbs, in semitones above it. */
const HUSHBELL_NOTE = 1318.51
const HUSHBELL_THIRDS: readonly number[] = [0, 4, 7, 11, 14, 17, 21, 24]
/** A perk's stages ring its note, then a fifth, then an octave over it. */
const STAGE_CHORD: readonly number[] = [1, 1.5, 2]
/** Seconds between a stage's notes, and between a compass volley's chimes. */
const STAGE_GAP = 0.06
const AIM_GAP = 0.04
/** The lowest trophy's note; each step up the ladder rings a whole step higher. */
const TROPHY_NOTE = 1046.5
/** A pollen key's first note: each key taken rings a whole step higher. */
const KEY_NOTE = 1567.98
/** A ladder's first step; each step rings a whole step higher, up to the last. */
const LADDER_NOTE = 1174.66
const LADDER_STEPS = 12
/** A jar clink's note at the lowest price, and the most semitones a price lifts it. */
const BUY_NOTE = 1567.98
const BUY_STEPS = 12
/** A bell's partial sits off the harmonics: that is what makes it ring. */
const BELL_PARTIAL = 2.76

function isPower(item: TreatKind | PowerUpKind): item is PowerUpKind {
  return Object.prototype.hasOwnProperty.call(POWER_NOTES, item)
}

/** What a frame's events hold, so the sounds in it can make room for each other. */
interface Batch {
  /** A fanfare plays: the clear jingle waits for it. */
  readonly fanfare: boolean
  readonly warp: boolean
  readonly letter: boolean
  readonly word: boolean
  /** A stinger special: its zip stands for the bee's stinger shot too. */
  readonly stinger: boolean
  /** A compass volley aimed its stingers: its chimes stand for the stinger special's zip. */
  readonly aimed: boolean
}

function readBatch(events: readonly GameEvent[]): Batch {
  let fanfare = false, warp = false, letter = false, word = false, stinger = false, aimed = false
  for (const event of events) {
    switch (event.type) {
      case 'word': word = true; fanfare = true; break
      case 'extra-life':
      case 'boss-defeated':
      case 'bonus-perfect': fanfare = true; break
      case 'keepsake-set':
      case 'maze-treasure': fanfare = true; break
      case 'ladder': if (event.phase === 'take' && event.large) fanfare = true; break
      case 'climb': if (event.phase === 'open') fanfare = true; break
      case 'warp': warp = true; break
      case 'letter': letter = true; break
      case 'special': if (event.special === 'stinger') stinger = true; break
      case 'aimed-stingers': if (event.aims.length > 0) aimed = true; break
      case 'round-start': case 'jump': case 'blow': case 'bounce': case 'trap': case 'pop': case 'escape':
      case 'defeat': case 'treat': case 'power-up': case 'collect': case 'death': case 'respawn': case 'hurry':
      case 'chaser': case 'stun': case 'shoot': case 'boss-hit': case 'boss-storm': case 'round-clear':
      case 'transition': case 'game-over': case 'ending': case 'trampoline': case 'fly': case 'glide': case 'gust':
      case 'rain-hit': case 'stir': case 'flourish': case 'tally': case 'trophy': case 'lucky': case 'stinger-hit':
      case 'honey': case 'shop': case 'buy': case 'buy-refused': case 'task': case 'skill':
      case 'keepsake-grow': case 'keepsake': case 'boss-attack': case 'boss-shed': case 'web-hit': case 'maze-gate':
      case 'maze-door': case 'maze-nectar': case 'maze-tick': case 'maze-clear': case 'wing': case 'passive':
      case 'perk-stage': case 'range': case 'swarm': case 'pollen-burst': case 'charm':
        break
      default: {
        const unhandled: never = event
        void unhandled
      }
    }
  }
  return { fanfare, warp, letter, word, stinger, aimed }
}

type CargoType = BubbleCargo['type']
/** Which cargo flavours a frame's chained pop when several burst together. */
const CARGO_RANK: Readonly<Record<CargoType, number>> = { empty: 0, enemy: 1, letter: 2, special: 3 }

export class BubbleSound {
  readonly #effects: GameAudio | null
  #ctx: AudioContext | null = null
  #music: MusicSequencer | null = null
  readonly #tunes = new Map<TuneId, CompiledTune>()
  #scene: MusicScene = 'silent'
  /** The last world whose tune played: hurry plays it faster. */
  #world: WorldId = 'meadow'
  #muted = false
  /** Unlock was asked for where Web Audio exists. */
  #unlocked = false
  #disposed = false
  #faulted = false
  /** Seconds of updates so far: the clock the effect budget is kept on. */
  #clock = 0
  /** When each effect voice now ringing ends, on that clock. */
  readonly #ledger: number[] = []
  readonly #lastPlayed = new Map<string, number>()
  /** Pops heard so far in each live chain. */
  readonly #chains = new Map<number, number>()
  /** Honey drops collected this round. */
  #drops = 0
  /** Nectar gathered in this maze. */
  #nectar = 0
  /** A small fixed-seed generator for a touch of variety in repeated sounds. */
  #seed = 0x2f6b1d3

  constructor() {
    let effects: GameAudio | null = null
    try { effects = new GameAudio(EFFECTS_STORAGE_KEY) } catch { /* no storage, no effects */ }
    this.#effects = effects
  }

  /** Resume audio after a user gesture (browsers start it suspended). */
  unlock(): void {
    if (this.#disposed) return
    this.#quietly(() => {
      this.#unlocked = typeof AudioContext === 'function'
      if (!this.#unlocked) return
      this.#effects?.unlock()
      if (!this.#ctx) this.#openMusic()
      this.#resume()
    })
  }

  get muted(): boolean { return this.#muted }

  setMuted(muted: boolean): void {
    const next = muted === true
    if (next === this.#muted) return
    this.#muted = next
    if (this.#disposed) return
    this.#quietly(() => {
      if (next) this.#effects?.duck(1, MUTE_HOLD_SECONDS)
      else this.#effects?.duck(0, 0.05)
      this.#music?.setMuted(next)
    })
  }

  /** Flip the mute and return the new state. */
  toggleMuted(): boolean {
    this.setMuted(!this.#muted)
    return this.#muted
  }

  /** Sound effects for what happened. */
  handle(events: readonly GameEvent[]): void {
    if (this.#disposed || !events.length) return
    this.#quietly(() => this.#hear(events))
  }

  /** Switch the music (no change when it is already this scene). */
  setScene(scene: MusicScene): void {
    if (this.#disposed || scene === this.#scene) return
    this.#scene = scene
    if (isWorldScene(scene)) this.#world = scene
    this.#quietly(() => this.#startScene())
  }

  /** Keep the music scheduled; real seconds since the last call. */
  update(dt: number): void {
    if (this.#disposed) return
    if (dt > 0 && Number.isFinite(dt)) this.#clock += Math.min(dt, 1)
    const music = this.#music
    if (music) this.#quietly(() => music.update())
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    const music = this.#music
    const ctx = this.#ctx
    this.#music = null
    this.#ctx = null
    if (music) this.#quietly(() => music.dispose())
    if (ctx) this.#quietly(() => { Promise.resolve(ctx.close()).catch(() => { /* already closed */ }) })
    const effects = this.#effects
    if (effects) this.#quietly(() => effects.dispose())
    if (typeof document !== 'undefined') this.#quietly(() => document.removeEventListener('visibilitychange', this.#onVisibility))
    this.#ledger.length = 0
    this.#chains.clear()
    this.#lastPlayed.clear()
  }

  // ── the music ──────────────────────────────────────────────────────────

  #openMusic(): void {
    let ctx: AudioContext
    try { ctx = new AudioContext() } catch { return }
    this.#ctx = ctx
    const music = new MusicSequencer(ctx)
    this.#music = music
    music.setMuted(this.#muted)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.#onVisibility)
    // A scene set before the first gesture starts now.
    this.#startScene()
  }

  #resume(): void {
    const ctx = this.#ctx
    if (!ctx || ctx.state !== 'suspended') return
    try {
      Promise.resolve(ctx.resume()).catch(() => { /* the browser still wants a gesture */ })
    } catch { /* an old browser with no promise here */ }
  }

  #onVisibility = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') this.#quietly(() => this.#resume())
  }

  #startScene(): void {
    const music = this.#music
    if (!music) return
    const scene = this.#scene
    if (scene === 'silent') {
      music.stop()
      return
    }
    const hurry = scene === 'hurry'
    const final = scene === 'final'
    const tune = this.#tune(hurry ? this.#world : final ? 'boss' : scene)
    const speed = hurry ? HURRY_SPEED : final ? FINAL_SPEED : 1
    // A world's tune and its hurry are the same tune (so are the boss's and
    // the final fight's): change its pace, do not start it over.
    if (music.current === tune) music.setSpeed(speed)
    else music.play(tune, speed)
  }

  #tune(id: TuneId): CompiledTune {
    let tune = this.#tunes.get(id)
    if (!tune) {
      tune = compileTune(TUNE_BOOK[id])
      this.#tunes.set(id, tune)
    }
    return tune
  }

  // ── the effects ────────────────────────────────────────────────────────

  #hear(events: readonly GameEvent[]): void {
    const batch = readBatch(events)
    // Chained pops, by chain: how far up the chain it has come, and the most telling cargo.
    const pops = new Map<number, { link: number; cargo: CargoType }>()
    const defeats: { place: number; powered: boolean }[] = []
    const shots = new Set<ProjectileKind>()
    let loosePops = 0
    for (const event of events) {
      switch (event.type) {
        case 'round-start':
          this.#chains.clear()
          this.#drops = 0
          this.#nectar = 0
          this.#sound(1, [{ freq: 783.99, dur: 0.09, vol: 0.06 }, { freq: 1174.66, dur: 0.16, vol: 0.06, delay: 0.1 }])
          break
        case 'jump': {
          const k = SLOT_PITCH[event.player] * this.#vary(0.03)
          this.#sound(0, [{ freq: 330 * k, endFreq: 660 * k, type: 'triangle', dur: 0.1, vol: 0.05 }])
          break
        }
        case 'blow': {
          const k = SLOT_PITCH[event.player] * this.#vary(0.04)
          this.#sound(0, [{ freq: 520 * k, endFreq: 880 * k, dur: 0.09, vol: 0.05 }],
            [{ dur: 0.05, vol: 0.02, filter: 'bandpass', freq: 1800 * k, q: 1.5 }])
          break
        }
        case 'bounce': {
          const k = SLOT_PITCH[event.player]
          this.#sound(0, [
            { freq: 200 * k, endFreq: 520 * k, type: 'triangle', dur: 0.14, vol: 0.06 },
            { freq: 400 * k, endFreq: 1040 * k, dur: 0.1, vol: 0.025 },
          ])
          break
        }
        case 'trap': {
          const k = TRAP_PITCH[event.kind] ?? 1
          this.#sound(0, [
            { freq: 900 * k, endFreq: 420 * k, dur: 0.16, vol: 0.07 },
            { freq: 1400 * k, endFreq: 1800 * k, type: 'triangle', dur: 0.08, vol: 0.025, delay: 0.06 },
          ])
          if (event.kind === 'giant-hornet') this.#hornetDrone()
          break
        }
        case 'pop':
          if (event.chain > 0) {
            const link = (this.#chains.get(event.chain) ?? 0) + 1
            this.#chains.set(event.chain, link)
            const heard = pops.get(event.chain)
            const cargo = heard && CARGO_RANK[heard.cargo] > CARGO_RANK[event.cargo] ? heard.cargo : event.cargo
            pops.set(event.chain, { link, cargo })
          } else if (loosePops++ < MAX_LOOSE_POPS) {
            // A bubble that burst by itself: a soft deflating phut.
            this.#sound(0, [{ freq: 700, endFreq: 300, dur: 0.1, vol: 0.04 }],
              [{ dur: 0.04, vol: 0.02, filter: 'highpass', freq: 3000 }])
          }
          break
        case 'escape':
          this.#sound(1, [
            { freq: 300, endFreq: 180, type: 'triangle', dur: 0.14, vol: 0.06 },
            { freq: 240, endFreq: 150, type: 'triangle', dur: 0.14, vol: 0.04, delay: 0.05 },
          ], [{ dur: 0.12, vol: 0.035, filter: 'bandpass', freq: 1200, q: 1 }])
          if (event.kind === 'giant-hornet') this.#hornetDrone()
          break
        case 'defeat':
          defeats.push({ place: Math.max(1, Math.floor(event.chain) || 1), powered: event.factor > 1 })
          break
        case 'treat':
          if (this.#since('treat', 0.05)) this.#treatChime(event.shielded)
          break
        case 'power-up':
          this.#sound(1, [660, 880, 1320].map((freq, i) => ({ freq, dur: 0.08, vol: 0.04, delay: i * 0.06 })))
          break
        case 'collect':
          this.#collect(event.item)
          break
        case 'letter': {
          const f = LETTER_NOTES[Math.max(0, Math.min(LETTER_NOTES.length - 1, Math.floor(event.letter) || 0))]
          this.#sound(2, [
            { freq: f, dur: 0.14, vol: 0.07 },
            { freq: f * 2, dur: 0.12, vol: 0.025, delay: 0.03 },
            { freq: f * 3, dur: 0.1, vol: 0.012, delay: 0.05 },
          ])
          break
        }
        case 'word': {
          // After the last letter's own note.
          const at = batch.letter ? 0.2 : 0
          this.#sound(2, [1046.5, 1318.51, 1567.98, 2093].map((freq, i) => (
            { freq, type: 'triangle' as const, dur: i === 3 ? 0.35 : 0.1, vol: 0.07, delay: at + i * 0.09 }
          )), [{ dur: 0.45, vol: 0.02, filter: 'highpass', freq: 6000, delay: at + 0.27, attack: 0.05 }])
          break
        }
        case 'extra-life': {
          // After the word's fanfare when the word earned it.
          const at = batch.word ? 0.75 : 0
          this.#sound(2, [880, 1108.73, 1318.51, 1760].map((freq, i) => (
            { freq, dur: i === 3 ? 0.25 : 0.09, vol: 0.06, delay: at + i * 0.07 }
          )))
          break
        }
        case 'death':
          this.#sound(2, [
            { freq: 880, endFreq: 220, type: 'triangle', dur: 0.5, vol: 0.09 },
            { freq: 880, endFreq: 220, type: 'triangle', dur: 0.5, vol: 0.03, delay: 0.12 },
          ], [{ dur: 0.15, vol: 0.05, filter: 'lowpass', freq: 300 }])
          if (this.#audible()) this.#music?.dip(0.65, 1.4)
          break
        case 'respawn': {
          const k = SLOT_PITCH[event.player]
          this.#sound(1, [
            { freq: 523.25 * k, endFreq: 1046.5 * k, dur: 0.25, vol: 0.04 },
            { freq: 783.99 * k, endFreq: 1567.98 * k, dur: 0.25, vol: 0.03, delay: 0.08 },
          ])
          break
        }
        case 'hurry':
          this.#sound(2, [988, 784, 988, 784].map((freq, i) => ({ freq, type: 'triangle' as const, dur: 0.1, vol: 0.07, delay: i * 0.12 })))
          break
        case 'chaser':
          this.#sound(1, [{ freq: 110, endFreq: 165, dur: 0.5, vol: 0.05, attack: 0.08 }],
            [{ dur: 0.6, vol: 0.04, filter: 'lowpass', freq: 400, endFreq: 900, attack: 0.15 }])
          break
        case 'special':
          this.#special(event.special, event.player, batch)
          break
        case 'stun':
          // A dizzy wobble.
          this.#sound(1, [[600, 500], [500, 600], [600, 500], [500, 600]].map(([freq, endFreq], i) => (
            { freq, endFreq, dur: 0.08, vol: 0.04, delay: i * 0.08 }
          )))
          break
        case 'shoot':
          shots.add(event.projectile)
          break
        case 'boss-hit':
          if (event.hp <= 0) {
            this.#sound(2, [
              { freq: 220, endFreq: 55, type: 'triangle', dur: 0.6, vol: 0.09 },
              { freq: 110, endFreq: 40, dur: 0.8, vol: 0.06 },
            ], [{ dur: 0.6, vol: 0.08, filter: 'lowpass', freq: 1200, endFreq: 200 }])
          } else {
            // Higher as the wax moth weakens.
            const f = Math.min(600, 160 + Math.max(0, 40 - event.hp) * 8)
            this.#sound(1, [{ freq: f, endFreq: f * 0.7, type: 'triangle', dur: 0.12, vol: 0.08 }],
              [{ dur: 0.06, vol: 0.05, filter: 'bandpass', freq: 900, q: 1 }])
          }
          break
        case 'boss-storm':
          this.#sound(1, [
            { freq: 90, endFreq: 70, type: 'triangle', dur: 0.12, vol: 0.06 },
            { freq: 90, endFreq: 70, type: 'triangle', dur: 0.12, vol: 0.05, delay: 0.15 },
          ], [{ dur: 0.4, vol: 0.05, filter: 'bandpass', freq: 600, endFreq: 2400, q: 1.2, attack: 0.05 }])
          break
        case 'boss-defeated':
          this.#sound(2, [
            ...[523.25, 659.26, 783.99, 1046.5].map((freq, i) => (
              { freq, type: 'triangle' as const, dur: i === 3 ? 0.4 : 0.12, vol: 0.07, delay: i * 0.1 }
            )),
            { freq: 2093, dur: 0.4, vol: 0.02, delay: 0.4 },
          ], [{ dur: 0.6, vol: 0.02, filter: 'highpass', freq: 7000, delay: 0.3, attack: 0.1 }])
          break
        case 'round-clear':
          this.#clearJingle(batch)
          break
        case 'bonus-perfect':
          this.#sound(2, [2093, 2637.02, 3135.96, 4186.01].map((freq, i) => ({ freq, dur: 0.1, vol: 0.035, delay: i * 0.05 })),
            [{ dur: 0.5, vol: 0.02, filter: 'highpass', freq: 8000, attack: 0.05 }])
          break
        case 'warp':
          this.#sound(2, [
            { freq: 300, endFreq: 2400, dur: 0.6, vol: 0.05, attack: 0.05 },
            { freq: 450, endFreq: 3600, dur: 0.6, vol: 0.03, delay: 0.1, attack: 0.05 },
          ], [{ dur: 0.7, vol: 0.025, filter: 'bandpass', freq: 800, endFreq: 5000, q: 1, attack: 0.1 }])
          break
        case 'transition':
          // The bees float off: three soft rising bloops.
          this.#sound(1, [[392, 523.25], [523.25, 659.26], [659.26, 783.99]].map(([freq, endFreq], i) => (
            { freq, endFreq, dur: 0.12, vol: 0.04, delay: i * 0.18 }
          )))
          break
        case 'game-over':
          this.#sound(2, [
            { freq: 440, endFreq: 220, dur: 0.6, vol: 0.06 },
            { freq: 330, endFreq: 165, type: 'triangle', dur: 0.6, vol: 0.03, delay: 0.1 },
          ])
          break
        case 'ending':
          this.#sound(2, [1567.98, 2093, 2637.02, 3135.96].map((freq, i) => ({ freq, dur: i === 3 ? 0.4 : 0.12, vol: 0.04, delay: i * 0.08 })),
            [{ dur: 0.5, vol: 0.015, filter: 'highpass', freq: 7000, delay: 0.24, attack: 0.05 }])
          break
        case 'trampoline':
          this.#trampoline(event.player)
          break
        case 'fly': {
          // Three quick wing beats, low and soft, as the bee takes to the air.
          const k = SLOT_PITCH[event.player]
          this.#sound(0, [0, 0.055, 0.11].map(delay => (
            { freq: 140 * k, endFreq: 175 * k, type: 'triangle' as const, dur: 0.045, vol: 0.04, delay }
          )), [{ dur: 0.16, vol: 0.012, filter: 'bandpass', freq: 420 * k, q: 3 }])
          break
        }
        case 'glide': {
          // A breath of air as the petal parasol opens.
          const k = SLOT_PITCH[event.player]
          this.#sound(0, [], [{ dur: 0.25, vol: 0.04, filter: 'bandpass', freq: 1100 * k, endFreq: 600 * k, q: 0.9, attack: 0.06 }])
          break
        }
        case 'gust':
          this.#gust(event.phase)
          break
        case 'rain-hit': {
          // A plip: a raindrop on a wing.
          const k = SLOT_PITCH[event.player]
          this.#sound(0, [{ freq: 1900 * k, endFreq: 950 * k, dur: 0.05, vol: 0.045 }],
            [{ dur: 0.03, vol: 0.015, filter: 'highpass', freq: 4500 }])
          break
        }
        case 'stir':
          this.#stir(event.stage, event.from)
          break
        case 'lucky':
          this.#lucky(event.player)
          break
        case 'stinger-hit':
          // A pest it beats is heard in the defeat's own note; a block takes it with a thunk.
          if (event.target === 'block') this.#thunk()
          break
        case 'passive':
          this.#passive(event)
          break
        case 'climb':
          this.#climb(event.phase, event.player, event.count)
          break
        case 'honey': {
          // Two drops of honey into the jar.
          const k = SLOT_PITCH[event.player]
          this.#sound(1, [0, 0.13].map(delay => ({ freq: 620 * k, endFreq: 1450 * k, dur: 0.06, vol: 0.045, delay })))
          break
        }
        case 'shop':
          if (event.phase === 'open') this.#sound(1, this.#bell(2093, 0))
          else {
            // The shop door shutting.
            this.#sound(1, [{ freq: 120, endFreq: 60, type: 'triangle', dur: 0.14, vol: 0.08 }],
              [{ dur: 0.08, vol: 0.04, filter: 'lowpass', freq: 500 }])
          }
          break
        case 'buy': {
          // A jar's clink, higher the dearer the buy.
          const lift = Math.min(BUY_STEPS, Math.max(0, Math.round(event.price) || 0))
          const f = BUY_NOTE * 2 ** (lift / 12) * SLOT_PITCH[event.player]
          this.#sound(1, [{ freq: f, dur: 0.07, vol: 0.05 }, { freq: f * 2.4, dur: 0.05, vol: 0.02, delay: 0.01 }])
          break
        }
        case 'buy-refused':
          this.#sound(0, [{ freq: 160, type: 'triangle', dur: 0.05, vol: 0.06 }])
          break
        case 'task':
          // A task done sparkles; one missed passes in silence.
          if (event.phase === 'done') {
            const k = this.#voiceOf(event.player)
            this.#sound(1, [2093, 2637.02, 3135.96].map((freq, i) => ({ freq: freq * k, dur: 0.08, vol: 0.035, delay: i * 0.06 })),
              [{ dur: 0.25, vol: 0.012, filter: 'highpass', freq: 7000, delay: 0.1 }])
          }
          break
        case 'ladder':
          this.#ladder(event.phase, event.step, event.large)
          break
        case 'skill': {
          const k = SLOT_PITCH[event.player]
          this.#sound(1, [1567.98, 1975.53, 2349.32].map((freq, i) => ({ freq: freq * k, dur: 0.09, vol: 0.04, delay: i * 0.07 })))
          break
        }
        case 'keepsake-grow':
          // A music box's single ding.
          this.#sound(1, [{ freq: 2637.02, dur: 0.4, vol: 0.035 }, { freq: 2637.02 * 3, dur: 0.15, vol: 0.008 }])
          break
        case 'keepsake': {
          // A two-note twinkle, a third higher for each later keepsake of its set.
          const place = Math.min(2, Math.max(0, Math.round((event.value - KEEPSAKE_VALUE_FIRST) / KEEPSAKE_VALUE_STEP) || 0))
          const f = 1567.98 * 2 ** ((4 * place) / 12) * SLOT_PITCH[event.player]
          this.#sound(1, [{ freq: f, dur: 0.18, vol: 0.04 }, { freq: f * 1.5, dur: 0.25, vol: 0.035, delay: 0.09 }])
          break
        }
        case 'keepsake-set':
          this.#sound(2, [1046.5, 1318.51, 1567.98, 2093, 2637.02].map((freq, i) => (
            { freq, type: 'triangle' as const, dur: i === 4 ? 0.45 : 0.1, vol: 0.06, delay: i * 0.08 }
          )), [{ dur: 0.5, vol: 0.018, filter: 'highpass', freq: 7000, delay: 0.32, attack: 0.05 }])
          break
        case 'boss-attack':
          this.#bossAttack(event.attack)
          break
        case 'boss-shed':
          // A plump pluck.
          this.#sound(0, [{ freq: 330, endFreq: 250, type: 'triangle', dur: 0.08, vol: 0.06 }])
          break
        case 'web-hit':
          // A sticky splat.
          this.#sound(1, [{ freq: 240, endFreq: 110, type: 'triangle', dur: 0.12, vol: 0.06 }],
            [{ dur: 0.14, vol: 0.05, filter: 'lowpass', freq: 900, endFreq: 300 }])
          break
        case 'maze-gate':
          this.#mazeGate(event.phase)
          break
        case 'maze-door':
          this.#mazeDoor(event.door)
          break
        case 'maze-nectar': {
          // Each nectar a rung higher, like a bonus room's honey drops.
          const f = DROP_LADDER[this.#nectar % DROP_LADDER.length]
          this.#nectar++
          this.#sound(0, [{ freq: f, dur: 0.06, vol: 0.045 }])
          break
        }
        case 'maze-treasure':
          this.#sound(2, [783.99, 987.77, 1174.66, 1567.98].map((freq, i) => (
            { freq, type: 'triangle' as const, dur: i === 3 ? 0.4 : 0.1, vol: 0.065, delay: i * 0.09 }
          )), [{ dur: 0.5, vol: 0.018, filter: 'highpass', freq: 7000, delay: 0.27, attack: 0.05 }])
          break
        case 'maze-tick': {
          // A clock's tick, higher in the last three seconds.
          const f = event.seconds <= 3 ? 2093 : 1318.51
          this.#sound(1, [{ freq: f, type: 'triangle', dur: 0.03, vol: 0.05 }], [{ dur: 0.02, vol: 0.02, filter: 'highpass', freq: 5000 }])
          break
        }
        case 'maze-clear':
          // Time up: a falling two-note "time". The treasure's fanfare says the rest.
          if (event.result === 'time') {
            this.#sound(1, [{ freq: 880, dur: 0.16, vol: 0.06 }, { freq: 659.26, dur: 0.28, vol: 0.06, delay: 0.18 }])
          }
          break
        case 'wing':
          this.#wing(event.player)
          break
        case 'perk-stage': {
          // Rising: the perk's note and a fifth at II, and the octave too at III.
          const f = POWER_NOTES[event.perk] * SLOT_PITCH[event.player]
          const notes = STAGE_CHORD.slice(0, Math.min(STAGE_CHORD.length, Math.max(1, Math.floor(event.stage) || 1)))
          this.#sound(2, notes.map((step, i) => ({ freq: f * step, dur: 0.14, vol: 0.05, delay: i * STAGE_GAP })))
          break
        }
        case 'aimed-stingers': {
          // One bright rising chime for each pest a stinger is aimed at, and no zip:
          // zips are the hornet's warning, and a reward must not sound like harm.
          const f = POWER_NOTES['waggle-compass'] * SLOT_PITCH[event.player]
          this.#sound(2, event.aims.map((_, i) => ({ freq: f, endFreq: f * WHOLE_STEP, dur: 0.07, vol: 0.035, delay: i * AIM_GAP })))
          break
        }
        case 'range':
          this.#range(event.player, event.stop, event.unlocked)
          break
        case 'flourish':
          this.#flourish(event.player)
          break
        case 'tally': {
          // A rising chime for each treat as it drops, TALLY_GAP apart.
          const f = (TREAT_NOTES[event.kind] ?? TREAT_NOTES.berry) * SLOT_PITCH[event.player]
          const count = Math.max(0, Math.floor(event.count) || 0)
          this.#sound(2, Array.from({ length: count }, (_, i) => ({ freq: f * WHOLE_STEP ** i, dur: 0.12, vol: 0.045, delay: i * TALLY_GAP })))
          break
        }
        case 'trophy': {
          // A step up the trophy ladder rings a whole step higher.
          const step = Math.min(TROPHY_LADDER.length, Math.max(1, Math.floor(event.step) || 1))
          const f = TROPHY_NOTE * WHOLE_STEP ** (step - 1) * SLOT_PITCH[event.player]
          this.#sound(1, [{ freq: f, type: 'triangle', dur: 0.16, vol: 0.06 }, { freq: f * 2, dur: 0.1, vol: 0.02, delay: 0.03 }])
          break
        }
        case 'swarm': {
          // The hive's swarm rushing across the screen.
          const k = SLOT_PITCH[event.player]
          this.#sound(2, [220, 247, 277].map(freq => (
            { freq: freq * k, endFreq: freq * k * 1.06, type: 'square' as const, dur: SWARM_SWEEP, vol: 0.012, attack: 0.2 }
          )), [{ dur: SWARM_SWEEP, vol: 0.05, filter: 'bandpass', freq: 600, endFreq: 3000, q: 1.2, attack: 0.2 }])
          break
        }
        case 'pollen-burst': {
          // A pollen pop: a burst, and a sparkle as the shots leave.
          const k = SLOT_PITCH[event.player]
          this.#sound(1, [{ freq: 400 * k, endFreq: 1600 * k, dur: 0.07, vol: 0.06 }, { freq: 2637.02 * k, dur: 0.12, vol: 0.02, delay: 0.05 }],
            [{ dur: 0.08, vol: 0.035, filter: 'highpass', freq: 4000 }])
          break
        }
        // The charm's own sound waits for its lane; until then a plain tone.
        case 'charm':
          this.#placeholder()
          break
        default: {
          const unhandled: never = event
          void unhandled
        }
      }
    }
    // The highest places first: they claim the voices before the pops around them.
    for (const heard of defeats.sort((a, b) => b.place - a.place).slice(0, MAX_DEFEATS)) this.#defeat(heard.place, heard.powered)
    // The furthest links of the frame's chains, highest first.
    for (const pop of [...pops.values()].sort((a, b) => b.link - a.link).slice(0, MAX_CHAIN_POPS)) this.#chainPop(pop.link, pop.cargo)
    // Many shots in one frame (a thunder flower's sparks, a storm of scales) are one sound.
    for (const shot of shots) this.#shoot(shot, batch)
    this.#forgetOldChains()
  }

  /** A pop in a chain: higher with every link, flavoured by what the bubble held. */
  #chainPop(link: number, cargo: CargoType): void {
    const f = 620 * 2 ** (Math.min(link - 1, 7) / 6) * this.#vary(0.02)
    switch (cargo) {
      case 'enemy':
        this.#sound(0, [{ freq: f * 0.6, endFreq: f * 1.1, type: 'triangle', dur: 0.09, vol: 0.075 }])
        break
      case 'letter':
        this.#sound(1, [{ freq: f * 1.6, endFreq: f * 1.15, dur: 0.12, vol: 0.05 }, { freq: f * 3.2, dur: 0.1, vol: 0.02, delay: 0.01 }])
        break
      case 'special':
        this.#sound(1, [{ freq: f * 0.8, endFreq: f * 1.6, dur: 0.07, vol: 0.06 }, { freq: 1800, endFreq: 2400, dur: 0.12, vol: 0.025, delay: 0.03 }])
        break
      default:
        this.#sound(0, [{ freq: f * 0.8, endFreq: f * 1.6, dur: 0.06, vol: 0.065 }],
          [{ dur: 0.02, vol: 0.015, filter: 'highpass', freq: 3500 }])
    }
  }

  /** A pest defeated: one rung up the ladder for each place in the chain. A
   *  powered defeat (its points doubled) rings a bright accent over its note. */
  #defeat(place: number, powered: boolean): void {
    const f = DEFEAT_LADDER[Math.min(place, DEFEAT_LADDER.length) - 1]
    const tones: ToneOpts[] = [
      { freq: f, type: 'triangle', dur: 0.18, vol: 0.08 },
      { freq: f * 2, dur: 0.12, vol: 0.03 },
    ]
    if (place >= 4) tones.push({ freq: f * 1.5, dur: 0.16, vol: 0.03, delay: 0.04 })
    if (powered) tones.push({ freq: f * POWERED_ACCENT, type: 'square', dur: 0.07, vol: 0.018, delay: 0.05 })
    this.#sound(1, tones)
  }

  /** A treat appears: a little rising chime. A shielded defeat's treat rings
   *  a whole step higher, with a glint of an overtone over it. */
  #treatChime(shielded: boolean): void {
    if (!shielded) {
      this.#sound(0, [{ freq: 1320, endFreq: 1760, dur: 0.07, vol: 0.03 }])
      return
    }
    const k = SHIELDED_TREAT_STEP
    this.#sound(0, [
      { freq: 1320 * k, endFreq: 1760 * k, dur: 0.07, vol: 0.03 },
      { freq: 3520 * k, dur: 0.06, vol: 0.012, delay: 0.03 },
    ])
  }

  #collect(item: TreatKind | PowerUpKind): void {
    if (isPower(item)) {
      // Power on: a sweep up, landing on the power's own note.
      this.#sound(1, [
        { freq: 400, endFreq: 1200, type: 'triangle', dur: 0.2, vol: 0.05 },
        { freq: 800, endFreq: 2400, dur: 0.2, vol: 0.025, delay: 0.05 },
        { freq: POWER_NOTES[item], dur: 0.22, vol: 0.05, delay: 0.2 },
      ])
      return
    }
    if (item === 'crown-cake') {
      this.#sound(2, [1046.5, 1318.51, 1567.98, 2093, 2637.02].map((freq, i) => (
        { freq, type: 'triangle' as const, dur: i === 4 ? 0.4 : 0.09, vol: 0.06, delay: i * 0.07 }
      )), [{ dur: 0.5, vol: 0.02, filter: 'highpass', freq: 7000, delay: 0.28, attack: 0.05 }])
      return
    }
    if (item === 'honey-drop') {
      const f = DROP_LADDER[this.#drops % DROP_LADDER.length]
      this.#drops++
      this.#sound(1, [{ freq: f, dur: 0.07, vol: 0.05 }, { freq: f * 2, type: 'triangle', dur: 0.05, vol: 0.015 }])
      return
    }
    const f = TREAT_NOTES[item] ?? TREAT_NOTES.berry
    const note: ToneOpts[] = [{ freq: f, dur: 0.08, vol: 0.06 }, { freq: f * 1.5, dur: 0.1, vol: 0.04, delay: 0.05 }]
    if (GEM_KINDS.includes(item)) {
      // A gem glints: a bright twinkle over its note.
      this.#sound(1, [...note, { freq: f * 3, dur: 0.12, vol: 0.015, delay: 0.09 }],
        [{ dur: 0.18, vol: 0.012, filter: 'highpass', freq: 8000, delay: 0.06 }])
      return
    }
    this.#sound(1, note)
  }

  /** A bee's bounce is a springy boing in its own voice. A pest's or a
   *  treat's is smaller, and bounces close together are heard once. */
  #trampoline(player: PlayerSlot | -1): void {
    if (player === -1) {
      if (this.#since('trampoline', TRAMPOLINE_GAP)) {
        this.#sound(0, [{ freq: 150, endFreq: 420, type: 'triangle', dur: 0.12, vol: 0.03 }])
      }
      return
    }
    const k = SLOT_PITCH[player]
    this.#sound(1, [
      { freq: 180 * k, endFreq: 540 * k, type: 'triangle', dur: 0.18, vol: 0.06 },
      { freq: 360 * k, endFreq: 1080 * k, dur: 0.12, vol: 0.02, delay: 0.02 },
      // The spring wobbling after the bee has gone.
      { freq: 300 * k, endFreq: 470 * k, type: 'triangle', dur: 0.08, vol: 0.025, delay: 0.14 },
    ])
  }

  /** Wind: a rustle of leaves gives warning, a whoosh as it blows, a sigh as it drops. */
  #gust(phase: 'warn' | 'start' | 'end'): void {
    switch (phase) {
      case 'warn':
        this.#sound(1, [], [0, 0.09, 0.2].map((delay, i) => (
          { dur: 0.07, vol: 0.025 - i * 0.004, delay, filter: 'bandpass' as const, freq: 3200 + i * 600, q: 1.4 }
        )))
        break
      case 'start':
        this.#sound(1, [{ freq: 90, endFreq: 140, type: 'triangle', dur: 1, vol: 0.02, attack: 0.25 }],
          [{ dur: 1.2, vol: 0.05, filter: 'bandpass', freq: 400, endFreq: 1500, q: 0.7, attack: 0.3 }])
        break
      case 'end':
        this.#sound(0, [], [{ dur: 0.6, vol: 0.03, filter: 'lowpass', freq: 1200, endFreq: 250, attack: 0.05 }])
        break
    }
  }

  /** The stir: a low rising buzz when the pests stir or stir more, a major
   *  third higher for each stage; a falling sigh when they calm. */
  #stir(stage: number, from: number): void {
    if (stage > from) {
      const k = Math.pow(2, (4 * (stage - 1)) / 12)
      this.#sound(1, [{ freq: 110 * k, endFreq: 165 * k, type: 'sawtooth', dur: 0.45, vol: 0.03, attack: 0.08 }])
    } else {
      this.#sound(0, [], [{ dur: 0.5, vol: 0.025, filter: 'lowpass', freq: 900, endFreq: 200, attack: 0.04 }])
    }
  }

  /** A lucky score: two bell strikes and a sparkle. What it brings is a
   *  secret, so every secret sounds the same. */
  #lucky(player: PlayerSlot): void {
    const k = SLOT_PITCH[player]
    const bell = (freq: number, delay: number): ToneOpts[] => [
      { freq: freq * k, dur: 0.45, vol: 0.045, delay },
      // A bell's partial sits off the harmonics: that is what makes it ring.
      { freq: freq * k * 2.76, dur: 0.25, vol: 0.015, delay },
    ]
    this.#sound(2, [...bell(1567.98, 0), ...bell(2093, 0.12)],
      [{ dur: 0.35, vol: 0.015, filter: 'highpass', freq: 7500, delay: 0.1, attack: 0.04 }])
  }

  /** The giant hornet's angry drone: a low buzz with a growl under it. */
  #hornetDrone(): void {
    this.#sound(1, [
      { freq: 92, endFreq: 104, type: 'square', dur: 0.4, vol: 0.022, attack: 0.04 },
      { freq: 46, endFreq: 52, type: 'sawtooth', dur: 0.4, vol: 0.018, attack: 0.04 },
    ], [{ dur: 0.35, vol: 0.02, filter: 'bandpass', freq: 260, q: 4 }])
  }

  #special(kind: SpecialKind, player: PlayerSlot | -1, batch: Batch): void {
    switch (kind) {
      case 'stinger':
        // A compass volley's chimes stand for it: harm zips, a reward chimes.
        if (!batch.aimed) this.#zip(player)
        break
      case 'honey':
        // Glug, glug, glug.
        this.#sound(1, [[300, 180], [260, 160], [230, 140]].map(([freq, endFreq], i) => (
          { freq, endFreq, dur: 0.09, vol: 0.07 - i * 0.01, delay: i * 0.12 }
        )))
        break
      case 'pollen':
        this.#sound(1, [1567.98, 2093, 2637.02].map((freq, i) => ({ freq, dur: 0.06, vol: 0.025, delay: i * 0.05 })),
          [{ dur: 0.25, vol: 0.03, filter: 'bandpass', freq: 3000, endFreq: 6000, q: 1 }])
        break
    }
  }

  /** A bee's stinger leaving: a quick rising zip, in that bee's voice. */
  #zip(player: PlayerSlot | -1): void {
    const k = player === -1 ? 1 : SLOT_PITCH[player]
    this.#sound(1, [{ freq: 700 * k, endFreq: 2800 * k, type: 'triangle', dur: 0.09, vol: 0.05 }],
      [{ dur: 0.07, vol: 0.015, filter: 'bandpass', freq: 2500 * k, endFreq: 6000 * k, q: 1.5 }])
  }

  /** A bell struck: its note and the partial that makes it ring. */
  #bell(freq: number, delay: number, vol = 0.045): ToneOpts[] {
    return [
      { freq, dur: 0.45, vol, delay },
      { freq: freq * BELL_PARTIAL, dur: 0.25, vol: vol / 3, delay },
    ]
  }

  /** A bee's own voice; a sound no bee made is in the yellow bee's. */
  #voiceOf(player: PlayerSlot | -1): number {
    return player === -1 ? 1 : SLOT_PITCH[player]
  }

  /** A falling sputter as the Wings tank runs out. */
  #wing(player: PlayerSlot): void {
    const k = SLOT_PITCH[player]
    this.#sound(1, [[520, 430], [430, 340], [340, 240]].map(([freq, endFreq], i) => (
      { freq: freq * k, endFreq: endFreq * k, type: 'square' as const, dur: 0.05, vol: 0.022, delay: i * 0.07 }
    )))
  }

  /** A passive item, by its kind. */
  #passive(event: Extract<GameEvent, { type: 'passive' }>): void {
    const kind: PassiveKind = event.kind
    switch (kind) {
      case 'hushbell':
        this.#hushbell(event)
        break
      default: {
        const unhandled: never = kind
        void unhandled
      }
    }
  }

  /** The hushbell: a tink as it grows; on the take, a bell for each round it
   *  holds, rising by thirds (the first left out when nothing changed); a
   *  soft note a step down as a round counts; a low muted bell when it ends. */
  #hushbell(event: Extract<GameEvent, { type: 'passive' }>): void {
    const phase = event.phase
    switch (phase) {
      case 'grow':
        this.#sound(1, [{ freq: HUSHBELL_NOTE * 2, dur: 0.18, vol: 0.03 }])
        break
      case 'gain': {
        const k = SLOT_PITCH[event.player]
        const count = Math.min(HUSHBELL_THIRDS.length, Math.max(0, Math.floor(event.roundsLeft) || 0))
        const notes: ToneOpts[] = []
        for (let i = event.changed ? 0 : 1; i < count; i++) {
          notes.push({ freq: HUSHBELL_NOTE * 2 ** (HUSHBELL_THIRDS[i] / 12) * k, dur: 0.3, vol: 0.04, delay: i * 0.07 })
        }
        this.#sound(2, notes)
        break
      }
      case 'count':
        this.#sound(0, [{ freq: HUSHBELL_NOTE / WHOLE_STEP, dur: 0.3, vol: 0.025 }])
        break
      case 'expire':
        this.#sound(0, [{ freq: HUSHBELL_NOTE / 1.5, type: 'triangle', dur: 0.6, vol: 0.03 }])
        break
      default: {
        const unhandled: never = event
        void unhandled
      }
    }
  }

  /** A range press: with the reed, a toot on its stop (root, fifth, octave);
   *  without it, a short low click that does not rise. */
  #range(player: PlayerSlot, stop: number, unlocked: boolean): void {
    const k = SLOT_PITCH[player]
    if (!unlocked) {
      this.#sound(0, [{ freq: 150, type: 'triangle', dur: 0.035, vol: 0.05 }])
      return
    }
    const at = Math.min(RANGE_STOP_OF.length - 1, Math.max(0, Math.floor(stop) || 0))
    this.#sound(1, [{ freq: POWER_NOTES['reed-pipe'] * RANGE_STOP_OF[at] * k, type: 'square', dur: 0.14, vol: 0.025, attack: 0.02 }])
  }

  /** A flourish: a whoosh rising through the hold, and a hit as play resumes. */
  #flourish(player: PlayerSlot): void {
    const k = SLOT_PITCH[player]
    this.#sound(2, [
      { freq: 220 * k, endFreq: 880 * k, type: 'triangle', dur: FLOURISH_HOLD, vol: 0.03, attack: FLOURISH_HOLD * 0.7 },
      { freq: 330 * k, endFreq: 495 * k, type: 'sine', dur: 0.41, vol: 0.024, delay: FLOURISH_HOLD * 0.27 },
      { freq: 160, endFreq: 55, type: 'triangle', dur: 0.25, vol: 0.09, delay: FLOURISH_HOLD },
      { freq: 1760 * k, dur: 0.15, vol: 0.025, delay: FLOURISH_HOLD },
    ], [
      { dur: FLOURISH_HOLD, vol: 0.04, filter: 'bandpass', freq: 300, endFreq: 4000, q: 1, attack: FLOURISH_HOLD * 0.7 },
      { dur: 0.2, vol: 0.06, filter: 'lowpass', freq: 900, delay: FLOURISH_HOLD },
    ])
  }

  /** A points ladder: a chime a whole step higher each step; its large
   *  item's take is a short fanfare. A missed step passes in silence. */
  #ladder(phase: 'grow' | 'take' | 'miss', step: number, large: boolean): void {
    const f = LADDER_NOTE * WHOLE_STEP ** (Math.min(LADDER_STEPS, Math.max(1, Math.floor(step) || 1)) - 1)
    switch (phase) {
      case 'grow':
        this.#sound(0, [{ freq: large ? f * 2 : f, dur: 0.1, vol: 0.035 }])
        break
      case 'take':
        if (large) {
          this.#sound(2, [1046.5, 1318.51, 1567.98, 2093].map((freq, i) => (
            { freq, type: 'triangle' as const, dur: i === 3 ? 0.3 : 0.08, vol: 0.06, delay: i * 0.07 }
          )))
        } else {
          this.#sound(1, [{ freq: f, dur: 0.1, vol: 0.05 }, { freq: f * 1.5, dur: 0.12, vol: 0.035, delay: 0.06 }])
        }
        break
      case 'miss':
        break
      default: {
        const unhandled: never = phase
        void unhandled
      }
    }
  }

  /** The hive maze's gate: a shimmer as it opens, a whoosh up as the bees go in, a soft fall as it closes. */
  #mazeGate(phase: 'open' | 'enter' | 'close'): void {
    switch (phase) {
      case 'open':
        this.#sound(2, [1318.51, 1567.98, 1975.53, 2637.02].map((freq, i) => ({ freq, dur: 0.12, vol: 0.035, delay: i * 0.05 })),
          [{ dur: 0.4, vol: 0.015, filter: 'highpass', freq: 7000, delay: 0.1, attack: 0.05 }])
        break
      case 'enter':
        this.#sound(1, [{ freq: 300, endFreq: 900, type: 'triangle', dur: 0.3, vol: 0.04 }],
          [{ dur: 0.35, vol: 0.04, filter: 'bandpass', freq: 400, endFreq: 2400, q: 1, attack: 0.05 }])
        break
      case 'close':
        this.#sound(0, [{ freq: 660, endFreq: 330, type: 'triangle', dur: 0.25, vol: 0.04 }])
        break
      default: {
        const unhandled: never = phase
        void unhandled
      }
    }
  }

  /** A maze door's whoosh: a two-way door up then down, a one-way door up, a drift wobbling. */
  #mazeDoor(door: 'two-way' | 'one-way' | 'drift'): void {
    const up = { dur: 0.2, vol: 0.04, filter: 'bandpass' as const, freq: 500, endFreq: 2000, q: 1 }
    switch (door) {
      case 'two-way':
        this.#sound(1, [], [up, { ...up, freq: 2000, endFreq: 500, delay: 0.2 }])
        break
      case 'one-way':
        this.#sound(1, [], [up])
        break
      case 'drift':
        this.#sound(1, [[600, 750], [750, 600], [600, 750]].map(([freq, endFreq], i) => (
          { freq, endFreq, type: 'triangle' as const, dur: 0.1, vol: 0.035, delay: i * 0.1 }
        )), [{ ...up, dur: 0.3 }])
        break
      default: {
        const unhandled: never = door
        void unhandled
      }
    }
  }

  /** What a goal climb sounds like, phase by phase. A key's chime climbs with the keys taken. */
  #climb(phase: ClimbPhase, player: PlayerSlot | -1, count: number): void {
    const k = this.#voiceOf(player)
    switch (phase) {
      case 'key': {
        const f = KEY_NOTE * WHOLE_STEP ** (Math.min(LADDER_STEPS, Math.max(1, Math.floor(count) || 1)) - 1) * k
        this.#sound(1, [{ freq: f, dur: 0.1, vol: 0.045 }, { freq: f * 2 ** (5 / 12), dur: 0.16, vol: 0.045, delay: 0.08 }])
        break
      }
      case 'lever':
        // A clunk.
        this.#sound(1, [{ freq: 180, endFreq: 90, type: 'triangle', dur: 0.08, vol: 0.07 }],
          [{ dur: 0.05, vol: 0.04, filter: 'lowpass', freq: 700 }])
        break
      case 'gate':
        // The wax gates' low slide.
        this.#sound(1, [{ freq: 90, endFreq: 70, type: 'triangle', dur: 0.4, vol: 0.03 }],
          [{ dur: 0.4, vol: 0.04, filter: 'bandpass', freq: 300, endFreq: 150, q: 1.5, attack: 0.05 }])
        break
      case 'open':
        // The hive door opens: a fanfare.
        this.#sound(2, [783.99, 1046.5, 1318.51, 1567.98, 2093].map((freq, i) => (
          { freq, type: 'triangle' as const, dur: i === 4 ? 0.45 : 0.1, vol: 0.065, delay: i * 0.09 }
        )), [{ dur: 0.5, vol: 0.018, filter: 'highpass', freq: 7000, delay: 0.36, attack: 0.05 }])
        break
      case 'enter':
        // A warm chord as a bee goes in.
        this.#sound(2, [523.25, 659.26, 783.99, 1046.5].map(freq => (
          { freq: freq * k, type: 'triangle' as const, dur: 0.7, vol: 0.035, attack: 0.06 }
        )))
        break
      case 'take':
        // The royal jelly picked up: a pop.
        this.#sound(1, [{ freq: 500 * k, endFreq: 1100 * k, dur: 0.06, vol: 0.055 }])
        break
      case 'drop':
        // The jar set down: a thud.
        this.#sound(1, [{ freq: 140, endFreq: 60, type: 'triangle', dur: 0.12, vol: 0.08 }],
          [{ dur: 0.08, vol: 0.04, filter: 'lowpass', freq: 400 }])
        break
      case 'tide':
        // The honey tide starts: a slow swell.
        this.#sound(1, [{ freq: 98, endFreq: 131, type: 'triangle', dur: 1.2, vol: 0.035, attack: 0.5 }],
          [{ dur: 1.2, vol: 0.03, filter: 'lowpass', freq: 300, endFreq: 700, attack: 0.5 }])
        break
      case 'tide-near':
        // The tide close below a bee: bubbling.
        this.#sound(1, [300, 420, 360, 480].map((freq, i) => (
          { freq, endFreq: freq * 1.4, dur: 0.05, vol: 0.035, delay: i * 0.07 }
        )))
        break
      case 'wash':
        // A pest or a bee caught in the tide: a wash.
        this.#sound(1, [{ freq: 200, endFreq: 120, type: 'triangle', dur: 0.4, vol: 0.03 }],
          [{ dur: 0.5, vol: 0.05, filter: 'bandpass', freq: 1200, endFreq: 300, q: 0.8, attack: 0.04 }])
        break
      default: {
        const unhandled: never = phase
        void unhandled
      }
    }
  }

  /** What each boss's attack sounds like as it starts. The giant Japanese
   *  hornet's volley announces itself with three zips: they are its warning. */
  #bossAttack(attack: BossAttack): void {
    switch (attack) {
      case 'charge':
        // A low growl rising.
        this.#sound(1, [{ freq: 70, endFreq: 140, type: 'sawtooth', dur: 0.5, vol: 0.03, attack: 0.1 }],
          [{ dur: 0.5, vol: 0.03, filter: 'lowpass', freq: 400, endFreq: 800 }])
        break
      case 'hop':
        // A thump.
        this.#sound(1, [{ freq: 120, endFreq: 50, type: 'triangle', dur: 0.12, vol: 0.08 }])
        break
      case 'climb':
        // A soft stretch.
        this.#sound(1, [{ freq: 300, endFreq: 420, type: 'triangle', dur: 0.35, vol: 0.03, attack: 0.1 }])
        break
      case 'call':
        // A buzzing swell.
        this.#sound(1, [{ freq: 180, endFreq: 220, type: 'square', dur: 0.6, vol: 0.02, attack: 0.3 }],
          [{ dur: 0.6, vol: 0.02, filter: 'bandpass', freq: 500, q: 3, attack: 0.3 }])
        break
      case 'tongue':
        // A fast slurp sweep.
        this.#sound(1, [{ freq: 1200, endFreq: 300, dur: 0.15, vol: 0.05 }],
          [{ dur: 0.15, vol: 0.03, filter: 'bandpass', freq: 3000, endFreq: 800, q: 2 }])
        break
      case 'leap':
      case 'puff':
        // A whoosh.
        this.#sound(1, [], [{ dur: attack === 'puff' ? 0.5 : 0.3, vol: 0.05, filter: 'bandpass', freq: 500, endFreq: 2500, q: 0.9, attack: 0.05 }])
        break
      case 'slash':
        // A bandpass swish.
        this.#sound(1, [], [{ dur: 0.15, vol: 0.05, filter: 'bandpass', freq: 3000, endFreq: 1200, q: 2 }])
        break
      case 'drop':
        // A silk zip, down.
        this.#sound(1, [{ freq: 2400, endFreq: 600, type: 'triangle', dur: 0.2, vol: 0.04 }])
        break
      case 'spit':
        // Two short "pt"s.
        this.#sound(1, [0, 0.12].map(delay => ({ freq: 900, endFreq: 500, dur: 0.04, vol: 0.05, delay })),
          [0, 0.12].map(delay => ({ dur: 0.03, vol: 0.03, filter: 'highpass' as const, freq: 3000, delay })))
        break
      case 'rain':
        // A soft hiss.
        this.#sound(1, [], [{ dur: 0.8, vol: 0.025, filter: 'highpass', freq: 4000, attack: 0.2 }])
        break
      case 'aim':
        // A crackle.
        this.#sound(1, [], [0, 0.05, 0.13, 0.2].map(delay => (
          { dur: 0.03, vol: 0.035, filter: 'highpass' as const, freq: 3500, delay }
        )))
        break
      case 'bolt':
        // A crack, with a rumble under it.
        this.#sound(2, [{ freq: 90, endFreq: 40, type: 'triangle', dur: 0.4, vol: 0.08 }],
          [{ dur: 0.25, vol: 0.08, filter: 'highpass', freq: 2000 }])
        break
      case 'fly':
        // A low wing thrum.
        this.#sound(1, [{ freq: 90, endFreq: 100, type: 'triangle', dur: 0.4, vol: 0.03 }],
          [{ dur: 0.4, vol: 0.02, filter: 'bandpass', freq: 200, q: 3 }])
        break
      case 'dive':
        // A falling whine.
        this.#sound(1, [{ freq: 1800, endFreq: 500, dur: 0.5, vol: 0.035 }])
        break
      case 'rally':
        // A deep swelling buzz.
        this.#sound(1, [
          { freq: 70, endFreq: 90, type: 'square', dur: 0.8, vol: 0.02, attack: 0.5 },
          { freq: 35, endFreq: 45, type: 'sawtooth', dur: 0.8, vol: 0.018, attack: 0.5 },
        ])
        break
      case 'volley':
        // Three zips, before the stingers leave.
        this.#sound(2, [0, 0.12, 0.24].map(delay => (
          { freq: 700, endFreq: 2800, type: 'triangle' as const, dur: 0.09, vol: 0.05, delay }
        )))
        break
      default: {
        const unhandled: never = attack
        void unhandled
      }
    }
  }

  /** The plain tone of an event that has no sound of its own yet. */
  #placeholder(): void {
    this.#sound(1, [{ freq: PLACEHOLDER_NOTE, dur: 0.08, vol: 0.04 }])
  }

  /** A bee's stinger ending in a block: a short, low thunk. */
  #thunk(): void {
    this.#sound(0, [{ freq: 170, endFreq: 75, type: 'triangle', dur: 0.08, vol: 0.06 }],
      [{ dur: 0.04, vol: 0.03, filter: 'lowpass', freq: 700 }])
  }

  #shoot(kind: ProjectileKind, batch: Batch): void {
    switch (kind) {
      case 'stinger':
        this.#sound(0, [{ freq: 1500, endFreq: 800, type: 'square', dur: 0.07, vol: 0.022 }])
        break
      case 'bee-stinger':
        // The stinger special's zip is this shot's sound.
        if (!batch.stinger) this.#zip(-1)
        break
      case 'spark':
        this.#sound(0, [{ freq: 2000, endFreq: 2600, type: 'triangle', dur: 0.06, vol: 0.03 }],
          [{ dur: 0.04, vol: 0.015, filter: 'highpass', freq: 6000 }])
        break
      case 'scale':
        this.#sound(0, [], [{ dur: 0.12, vol: 0.03, filter: 'bandpass', freq: 2500, endFreq: 900, q: 2 }])
        break
      // A web fires no 'shoot'; the boss's spit is its sound (B2#15).
      case 'web':
        break
      // The pollen burst's own pop is its sound (the take's 'pollen-burst').
      case 'pollen':
        break
      default: {
        const unhandled: never = kind
        void unhandled
      }
    }
  }

  /** The round-clear jingle, once, over the round's music. A warp has its own sound and
   *  skips it; after a fanfare it waits its turn; as the scene itself it is already playing. */
  #clearJingle(batch: Batch): void {
    if (batch.warp || this.#scene === 'clear') return
    this.#music?.sting(this.#tune('clear'), batch.fanfare ? 0.9 : 0.15)
  }

  #forgetOldChains(): void {
    for (const id of this.#chains.keys()) {
      if (this.#chains.size <= MAX_CHAINS) return
      this.#chains.delete(id)
    }
  }

  // ── voices ─────────────────────────────────────────────────────────────

  #audible(): boolean {
    return this.#unlocked && !this.#muted && this.#effects !== null
  }

  /** Play a few voices as one sound, or none of them when there is no room at its priority. */
  #sound(priority: Priority, tones: readonly ToneOpts[], noises: readonly NoiseOpts[] = []): void {
    const effects = this.#effects
    if (!effects || !this.#audible()) return
    this.#pruneLedger()
    if (this.#ledger.length + tones.length + noises.length > VOICE_LIMITS[priority]) return
    for (const tone of tones) {
      effects.tone(tone)
      this.#booked(tone.dur, tone.delay)
    }
    for (const noise of noises) {
      effects.noise(noise)
      this.#booked(noise.dur, noise.delay)
    }
  }

  #booked(dur: number, delay = 0): void {
    // GameAudio lets a voice ring 50 ms past its length.
    this.#ledger.push(this.#clock + delay + dur + 0.05)
  }

  #pruneLedger(): void {
    const now = this.#clock
    let kept = 0
    for (const end of this.#ledger) {
      if (end > now) this.#ledger[kept++] = end
    }
    this.#ledger.length = kept
  }

  /** True (and noted) when `key` last played at least `seconds` ago. */
  #since(key: string, seconds: number): boolean {
    const last = this.#lastPlayed.get(key)
    if (last !== undefined && this.#clock - last < seconds) return false
    this.#lastPlayed.set(key, this.#clock)
    return true
  }

  /** A factor near 1, so a sound heard many times in a row is never quite the same. */
  #vary(amount: number): number {
    let seed = this.#seed
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    this.#seed = seed >>> 0
    return 1 + ((this.#seed / 4294967296) * 2 - 1) * amount
  }

  /** The sound is a nicety: a fault in it is reported once and never reaches the game. */
  #quietly(run: () => void): void {
    try {
      run()
    } catch (error) {
      if (this.#faulted) return
      this.#faulted = true
      console.warn('[bubblebee] the sound stumbled; it carries on', error)
    }
  }
}
