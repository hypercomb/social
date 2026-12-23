// games/bubble/sound/sound-board.spec.ts
//
// The sound board: the scene for every state of the game; every event heard
// without a fault, with Web Audio and without it; defeats, pops, drops and
// letters climbing; a big chain kept within its voices; the mute (at once,
// nothing new, nothing saved); the scenes switching; the clear jingle; the
// unlock; and a clean dispose. GameAudio is the real one, on the stand-in
// AudioContext of fake-audio.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FLOURISH_HOLD, LUCKY_SECRETS, RANGE_STOP_OF, TALLY_GAP, TROPHY_LADDER } from '../engine/constants.js'
import { GEM_KINDS } from '../engine/types.js'
import type { BossAttack, BossPhase, ClimbPhase, GameEvent, GameReadout, GameState, PowerUpKind, TreatKind } from '../engine/types.js'
import { ENEMY_KINDS, SPECIAL_KINDS, WORLD_IDS } from '../rounds/round-format.js'
import type { BossKind, RoundKind, WorldId } from '../rounds/round-format.js'
import { FakeAudioContext, FakeBrokenAudioContext, FakeCompressor, FakeGain } from './fake-audio.test.js'
import { MusicSequencer } from './music.js'
import { BubbleSound, sceneFor } from './sound-board.js'
import type { MusicScene } from './sound-board.js'
import { TUNE_BOOK } from './tunes.js'

// ── a game as the board reads it ─────────────────────────────────────────

interface RoundShape {
  readonly world?: WorldId
  readonly kind?: RoundKind
  readonly hurry?: boolean
  readonly boss?: { readonly phase: BossPhase; readonly defeated: boolean; readonly kind?: BossKind } | null
}

/** The parts of a World that sceneFor reads. */
function round(shape: RoundShape = {}): object {
  return {
    definition: { world: shape.world ?? 'meadow', kind: shape.kind ?? 'normal' },
    hurry: { triggered: shape.hurry ?? false },
    boss: shape.boss ?? null,
  }
}

function game(state: GameState, world: object = round(), transition: object | null = null): GameReadout {
  return { state, world, transition } as unknown as GameReadout
}

const STATES: readonly GameState[] = ['ready', 'intro', 'playing', 'clear', 'transition', 'gameover', 'ending']
const SCENES: readonly MusicScene[] = ['silent', 'title', ...WORLD_IDS, 'bonus', 'maze', 'boss', 'final', 'shop', 'hurry', 'clear', 'gameover', 'ending']

// ── one of every event, and the variations that sound different ──────────

const at = { x: 100, y: 100 }
const SAMPLES: { readonly [K in GameEvent['type']]: Extract<GameEvent, { type: K }> } = {
  'round-start': { type: 'round-start', index: 0 },
  jump: { type: 'jump', player: 0 },
  blow: { type: 'blow', player: 1 },
  bounce: { type: 'bounce', player: 0, ...at },
  trap: { type: 'trap', kind: 'ant', player: 0, ...at },
  pop: { type: 'pop', cargo: 'empty', chain: 1, player: 0, ...at },
  escape: { type: 'escape', kind: 'beetle', ...at },
  defeat: { type: 'defeat', kind: 'hopper', chain: 1, score: 600, player: 0, shielded: false, factor: 1, ...at },
  treat: { type: 'treat', treat: 'berry', shielded: false, ...at },
  'power-up': { type: 'power-up', power: 'nectar', ...at },
  collect: { type: 'collect', player: 0, item: 'pear', value: 700, source: 'drop', ...at },
  letter: { type: 'letter', player: 0, letter: 2 },
  word: { type: 'word', player: 0 },
  'extra-life': { type: 'extra-life', player: 1 },
  death: { type: 'death', player: 0, ...at },
  respawn: { type: 'respawn', player: 1 },
  hurry: { type: 'hurry' },
  chaser: { type: 'chaser', ...at },
  special: { type: 'special', special: 'honey', player: 0, ...at },
  stun: { type: 'stun' },
  shoot: { type: 'shoot', projectile: 'stinger', ...at },
  'boss-hit': { type: 'boss-hit', hp: 12, ...at },
  'boss-storm': { type: 'boss-storm', ...at },
  'boss-defeated': { type: 'boss-defeated', ...at },
  'round-clear': { type: 'round-clear', index: 0 },
  'bonus-perfect': { type: 'bonus-perfect', score: 20000 },
  warp: { type: 'warp', rounds: 3 },
  transition: { type: 'transition', from: 0, to: 1 },
  'game-over': { type: 'game-over' },
  ending: { type: 'ending', lap: 1 },
  trampoline: { type: 'trampoline', player: 0, ...at },
  fly: { type: 'fly', player: 1 },
  glide: { type: 'glide', player: 0 },
  gust: { type: 'gust', phase: 'warn', direction: 1 },
  'rain-hit': { type: 'rain-hit', player: 0, ...at },
  stir: { type: 'stir', stage: 1, from: 0 },
  lucky: { type: 'lucky', player: 0, secret: 'gem-key', ...at },
  'stinger-hit': { type: 'stinger-hit', player: 0, target: 'block', ...at },
  honey: { type: 'honey', player: 0, pots: 1, jar: 3, ...at },
  shop: { type: 'shop', phase: 'open' },
  buy: { type: 'buy', player: 0, item: 'shop-nectar', effect: 'nectar', price: 2, jar: 1 },
  'buy-refused': { type: 'buy-refused', player: 1, item: 'shop-nectar' },
  task: { type: 'task', phase: 'done', word: 'chain', player: 0, ...at },
  ladder: { type: 'ladder', phase: 'grow', step: 1, value: 300, large: false, ...at },
  skill: { type: 'skill', player: 0, skill: 'pops', perk: 'mint', ...at },
  'keepsake-grow': { type: 'keepsake-grow', keepsake: 'hive-bell', ...at },
  keepsake: { type: 'keepsake', player: 0, keepsake: 'hive-bell', value: 2000, ...at },
  'keepsake-set': { type: 'keepsake-set', world: 'meadow', ...at },
  'boss-attack': { type: 'boss-attack', boss: 'bullfrog', attack: 'tongue', ...at },
  'boss-shed': { type: 'boss-shed', ...at },
  'web-hit': { type: 'web-hit', player: 0, ...at },
  'maze-gate': { type: 'maze-gate', phase: 'open', ...at },
  'maze-door': { type: 'maze-door', player: 0, door: 'two-way', ...at, toX: 200, toY: 200 },
  'maze-nectar': { type: 'maze-nectar', player: 0, value: 250, ...at },
  'maze-treasure': { type: 'maze-treasure', player: 1, value: 5000, ...at },
  'maze-tick': { type: 'maze-tick', seconds: 3 },
  'maze-clear': { type: 'maze-clear', result: 'time', bonus: 0 },
  wing: { type: 'wing', player: 0 },
  passive: { type: 'passive', phase: 'grow', kind: 'hushbell', rounds: 3, ...at },
  'perk-stage': { type: 'perk-stage', player: 0, perk: 'mint', stage: 2, ...at },
  'aimed-stingers': { type: 'aimed-stingers', player: 0, ...at, aims: [{ dx: 0, dy: -1, enemyId: 3, x: 100, y: 40 }] },
  range: { type: 'range', player: 0, stop: 1, unlocked: true, reach: 1.5, facing: 1, ...at },
  climb: { type: 'climb', phase: 'key', player: 0, ...at, count: 1 },
  flourish: { type: 'flourish', player: 0, kind: 'swarm-call' },
  tally: { type: 'tally', player: 0, sum: 10, kind: 'pear', count: 1 },
  trophy: { type: 'trophy', player: 0, step: 1, ...at },
  swarm: { type: 'swarm', player: 0 },
  'pollen-burst': { type: 'pollen-burst', player: 1 },
  charm: { type: 'charm', player: 0, colour: 'jade' },
}

const TREATS: readonly TreatKind[] = [
  'berry', 'pear', 'honeycomb', 'honey-jar', 'sunflower', 'royal-jelly', 'golden-pollen', 'crown-cake', 'honey-drop',
  'amber', 'dew-pearl', 'leaf-emerald', 'sky-sapphire',
]
const POWERS: readonly PowerUpKind[] = [
  'nectar', 'clover', 'mint', 'wax-shield', 'thunder-flower', 'dandelion', 'shoe', 'wings', 'umbrella', 'thistle', 'rose',
]

function variants(): GameEvent[] {
  const events: GameEvent[] = []
  for (const cargo of ['empty', 'enemy', 'letter', 'special'] as const) {
    for (const chain of [0, 4]) events.push({ type: 'pop', cargo, chain, player: 0, ...at })
  }
  for (const kind of ENEMY_KINDS) events.push({ type: 'trap', kind, player: 0, ...at }, { type: 'escape', kind, ...at })
  for (const chain of [0, 2, 5, 9]) events.push({ type: 'defeat', kind: 'wasp', chain, score: 0, player: -1, shielded: false, factor: 1, ...at })
  events.push({ type: 'defeat', kind: 'ant', chain: 1, score: 600, player: 1, shielded: true, factor: 1, ...at })
  for (const item of [...TREATS, ...POWERS]) events.push({ type: 'collect', player: 1, item, value: 500, source: 'drop', ...at })
  for (const treat of TREATS) {
    for (const shielded of [false, true]) events.push({ type: 'treat', treat, shielded, ...at })
  }
  for (const power of POWERS) events.push({ type: 'power-up', power, ...at })
  for (const special of SPECIAL_KINDS) {
    for (const player of [0, 1, -1] as const) events.push({ type: 'special', special, player, ...at })
  }
  for (const projectile of ['stinger', 'bee-stinger', 'spark', 'scale'] as const) events.push({ type: 'shoot', projectile, ...at })
  for (const target of ['pest', 'block'] as const) {
    for (const player of [0, 1, -1] as const) events.push({ type: 'stinger-hit', player, target, ...at })
  }
  for (const letter of [0, 4, 9, -1]) events.push({ type: 'letter', player: 1, letter })
  for (const hp of [40, 1, 0, -3]) events.push({ type: 'boss-hit', hp, ...at })
  for (const player of [0, 1, -1] as const) events.push({ type: 'trampoline', player, ...at })
  for (const player of [0, 1] as const) {
    events.push({ type: 'fly', player }, { type: 'glide', player }, { type: 'rain-hit', player, ...at })
  }
  for (const phase of ['warn', 'start', 'end'] as const) {
    for (const direction of [-1, 1] as const) events.push({ type: 'gust', phase, direction })
  }
  for (const secret of LUCKY_SECRETS) if (secret) events.push({ type: 'lucky', player: 1, secret, ...at })
  events.push({ type: 'wing', player: 1 })
  events.push(
    { type: 'passive', phase: 'gain', kind: 'hushbell', rounds: 3, roundsLeft: 3, changed: true, player: 0, ...at },
    { type: 'passive', phase: 'count', kind: 'hushbell', roundsLeft: 2 },
    { type: 'passive', phase: 'expire', kind: 'hushbell' },
  )
  events.push({ type: 'range', player: 1, stop: 0, unlocked: false, reach: 1, facing: -1, ...at })
  events.push({ type: 'stir', stage: 0, from: 1 }, { type: 'stir', stage: 3, from: 2 })
  for (const phase of ['key', 'open', 'lever', 'gate', 'take', 'drop', 'tide', 'tide-near', 'wash', 'enter'] as const) {
    events.push({ type: 'climb', phase, player: -1, ...at, count: 0 })
  }
  for (const kind of ['swarm-call', 'pollen-burst', 'thunder-flower', 'perk-stage', 'trophy'] as const) events.push({ type: 'flourish', player: 1, kind })
  for (const attack of BOSS_ATTACKS) events.push({ type: 'boss-attack', boss: 'japanese-hornet', attack, ...at })
  events.push({ type: 'defeat', kind: 'wasp', chain: 2, score: 0, player: 0, shielded: false, factor: 2, ...at })
  events.push({ type: 'shop', phase: 'close' }, { type: 'task', phase: 'done', word: 'trap', player: -1, ...at })
  for (const phase of ['grow', 'take'] as const) {
    for (const large of [false, true]) events.push({ type: 'ladder', phase, step: 9, value: 300, large, ...at })
  }
  for (const phase of ['enter', 'close'] as const) events.push({ type: 'maze-gate', phase, ...at })
  for (const door of ['one-way', 'drift'] as const) events.push({ type: 'maze-door', player: 1, door, ...at, toX: 0, toY: 0 })
  events.push({ type: 'maze-tick', seconds: 9 }, { type: 'keepsake', player: 1, keepsake: 'hive-bell', value: 4000, ...at })
  events.push({ type: 'passive', phase: 'gain', kind: 'hushbell', rounds: 5, roundsLeft: 5, changed: false, player: 1, ...at })
  events.push({ type: 'perk-stage', player: 1, perk: 'reed-pipe', stage: 3, ...at })
  for (const stop of [0, 2]) events.push({ type: 'range', player: 0, stop, unlocked: true, reach: 1, facing: 1, ...at })
  events.push({ type: 'tally', player: 1, sum: 30, kind: 'golden-comb', count: 3 }, { type: 'trophy', player: 1, step: 12, ...at })
  events.push({ type: 'wing', player: 0 }, { type: 'wing', player: 1 })
  return events
}

const BOSS_ATTACKS: readonly BossAttack[] = [
  'charge', 'hop', 'climb', 'call', 'tongue', 'leap', 'slash', 'drop', 'spit',
  'puff', 'rain', 'aim', 'bolt', 'fly', 'dive', 'rally', 'volley',
]

/** Events that are heard as nothing, on purpose. */
const SILENT: readonly GameEvent[] = [
  { type: 'task', phase: 'missed', word: 'chain', player: 0, ...at },
  { type: 'ladder', phase: 'miss', step: 2, value: 300, large: false, ...at },
  { type: 'maze-clear', result: 'treasure', bonus: 5000 },
  { type: 'aimed-stingers', player: 0, ...at, aims: [] },
  { type: 'passive', phase: 'gain', kind: 'hushbell', rounds: 1, roundsLeft: 1, changed: false, player: 0, ...at },
  { type: 'tally', player: 0, sum: 10, kind: 'pear', count: 0 },
]

const EVERY_EVENT: readonly GameEvent[] = [...Object.values(SAMPLES), ...variants()]

const defeat = (chain: number): GameEvent => ({ type: 'defeat', kind: 'ant', chain, score: 600, player: 0, shielded: false, factor: 1, ...at })
const pop = (chain: number): GameEvent => ({ type: 'pop', cargo: 'empty', chain, player: 0, ...at })
const drop: GameEvent = { type: 'collect', player: 0, item: 'honey-drop', value: 500, source: 'drop', ...at }

// ── the stand-in audio ───────────────────────────────────────────────────

let boards: BubbleSound[] = []
let warn: ReturnType<typeof vi.spyOn>

function board(): BubbleSound {
  const sound = new BubbleSound()
  boards.push(sound)
  return sound
}

/** A board unlocked on the stand-in: GameAudio's context first, then the music's. */
function withAudio(): { sound: BubbleSound; effects: FakeAudioContext; music: FakeAudioContext } {
  vi.stubGlobal('AudioContext', FakeAudioContext)
  const sound = board()
  sound.unlock()
  const [effects, music] = FakeAudioContext.made
  return { sound, effects, music }
}

/** Run both clocks and the board in frames. */
function frames(sound: BubbleSound, contexts: readonly FakeAudioContext[], seconds: number): void {
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) {
    for (const ctx of contexts) ctx.advance(1 / 60)
    sound.update(1 / 60)
  }
}

/** Let everything ringing end. */
function settle(sound: BubbleSound, contexts: readonly FakeAudioContext[]): void {
  for (let i = 0; i < 3; i++) {
    for (const ctx of contexts) ctx.advance(1)
    sound.update(1)
  }
}

/** A context's master level: the gain feeding its compressor. */
function masterOf(ctx: FakeAudioContext): FakeGain {
  const gain = ctx.nodes.find((node): node is FakeGain => node instanceof FakeGain && [...node.outputs].some(target => target instanceof FakeCompressor))
  if (!gain) throw new Error('no master gain')
  return gain
}

/** The pitch of the first tone a call made. */
function firstPitch(effects: FakeAudioContext, run: () => void): number {
  const before = effects.oscillators.length
  run()
  const made = effects.oscillators.slice(before)
  if (!made.length) throw new Error('nothing sounded')
  return made[0].pitch
}

beforeEach(() => {
  FakeAudioContext.reset()
  boards = []
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  for (const sound of boards) sound.dispose()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  FakeAudioContext.reset()
})

// ── the scenes ───────────────────────────────────────────────────────────

describe('sceneFor', () => {
  it('plays the title tune on the title screen', () => {
    expect(sceneFor(game('ready'))).toBe('title')
  })

  it.each(['intro', 'playing', 'clear'] as const)('plays each world\'s own tune in %s', state => {
    for (const world of WORLD_IDS) expect(sceneFor(game(state, round({ world })))).toBe(world)
  })

  it('hurries once the round hurries, and keeps hurrying through its clear', () => {
    expect(sceneFor(game('playing', round({ world: 'pond' })))).toBe('pond')
    expect(sceneFor(game('playing', round({ world: 'pond', hurry: true })))).toBe('hurry')
    expect(sceneFor(game('clear', round({ world: 'pond', hurry: true })))).toBe('hurry')
  })

  it('plays the bonus tune in a bonus room, and in a gem room', () => {
    expect(sceneFor(game('intro', round({ world: 'orchard', kind: 'bonus' })))).toBe('bonus')
    expect(sceneFor(game('playing', round({ world: 'orchard', kind: 'bonus' })))).toBe('bonus')
    expect(sceneFor(game('clear', round({ world: 'orchard', kind: 'bonus' })))).toBe('bonus')
    expect(sceneFor(game('playing', round({ world: 'pond', kind: 'gem' })))).toBe('bonus')
  })

  it('plays the boss tune in the final round until the wax moth is beaten', () => {
    const boss = (phase: BossPhase, defeated = false): object => round({ world: 'royal-chamber', kind: 'boss', boss: { phase, defeated } })
    expect(sceneFor(game('intro', boss('entering')))).toBe('boss')
    expect(sceneFor(game('playing', boss('flying')))).toBe('boss')
    expect(sceneFor(game('playing', boss('telegraph')))).toBe('boss')
    expect(sceneFor(game('playing', round({ kind: 'boss' })))).toBe('boss')
    expect(sceneFor(game('playing', boss('dying')))).toBe('silent')
    expect(sceneFor(game('clear', boss('dying', true)))).toBe('silent')
  })

  it('keeps the round just won playing while the next one scrolls in', () => {
    const to = round({ world: 'storm' })
    const transition = (from: object): object => ({ progress: 0.5, from, to })
    expect(sceneFor(game('transition', to, transition(round({ world: 'orchard' }))))).toBe('orchard')
    expect(sceneFor(game('transition', to, transition(round({ world: 'orchard', hurry: true }))))).toBe('hurry')
    expect(sceneFor(game('transition', to, transition(round({ kind: 'bonus' }))))).toBe('bonus')
    // with no view of the scroll, the round in play
    expect(sceneFor(game('transition', to))).toBe('storm')
  })

  it('plays the maze\'s own tune in a hive maze', () => {
    for (const state of ['intro', 'playing', 'clear'] as const) {
      expect(sceneFor(game(state, round({ world: 'honeycomb', kind: 'maze' })))).toBe('maze')
      // a hurried maze is still the maze
      expect(sceneFor(game(state, round({ world: 'honeycomb', kind: 'maze', hurry: true })))).toBe('maze')
    }
  })

  it('plays the final fight, against the giant Japanese hornet, as its own scene, and every other boss as the boss', () => {
    const fight = (kind: BossKind, phase: BossPhase = 'flying', defeated = false): object =>
      round({ world: 'royal-chamber', kind: 'boss', boss: { phase, defeated, kind } })
    expect(sceneFor(game('playing', fight('japanese-hornet')))).toBe('final')
    expect(sceneFor(game('intro', fight('japanese-hornet', 'entering')))).toBe('final')
    for (const kind of ['wax-moth', 'stag-beetle', 'caterpillar', 'bullfrog', 'mantis', 'orb-spider', 'storm-cloud'] as const) {
      expect(sceneFor(game('playing', fight(kind))), kind).toBe('boss')
    }
    expect(sceneFor(game('playing', fight('japanese-hornet', 'dying')))).toBe('silent')
    expect(sceneFor(game('clear', fight('japanese-hornet', 'dying', true)))).toBe('silent')
  })

  it('plays the game-over phrase and the ending waltz', () => {
    expect(sceneFor(game('gameover', round({ hurry: true })))).toBe('gameover')
    expect(sceneFor(game('ending', round({ kind: 'boss' })))).toBe('ending')
  })

  it('never picks the clear scene itself: the jingle comes from the round-clear event', () => {
    for (const state of STATES) expect(sceneFor(game(state))).not.toBe('clear')
  })
})

// ── every event ──────────────────────────────────────────────────────────

describe('the effects', () => {
  it('stays silent, and never throws, with no Web Audio at all', () => {
    vi.stubGlobal('AudioContext', undefined)
    const sound = board()
    sound.handle(EVERY_EVENT)
    sound.unlock()
    sound.handle(EVERY_EVENT)
    for (const scene of SCENES) {
      sound.setScene(scene)
      sound.update(1 / 60)
    }
    expect(sound.toggleMuted()).toBe(true)
    expect(sound.muted).toBe(true)
    sound.setMuted(false)
    sound.handle([])
    sound.update(Number.NaN)
    sound.update(-1)
    sound.dispose()
    sound.handle(EVERY_EVENT)
    sound.update(1)
    sound.setScene('title')
    sound.unlock()
    sound.dispose()
    expect(warn).not.toHaveBeenCalled()
  })

  it('stays silent, and never throws, when the browser will not open audio', () => {
    vi.stubGlobal('AudioContext', FakeBrokenAudioContext)
    const sound = board()
    sound.unlock()
    sound.setScene('meadow')
    sound.handle(EVERY_EVENT)
    sound.update(1 / 60)
    sound.unlock()
    sound.dispose()
    expect(warn).not.toHaveBeenCalled()
  })

  it('hears nothing, on purpose, for a task missed, a ladder step missed, a maze left with its treasure, a volley with no aim, an unchanged one-round bell and an empty tally', () => {
    const { sound, effects, music } = withAudio()
    for (const event of SILENT) {
      const before = effects.sources.length
      sound.handle([event])
      expect(effects.sources.length, JSON.stringify(event)).toBe(before)
      settle(sound, [effects, music])
    }
  })

  it('hears every event, every variation, without a fault', () => {
    const { sound, effects, music } = withAudio()
    for (const event of EVERY_EVENT) {
      // A pest a bee's stinger beats is heard by its defeat, not twice.
      if (event.type === 'stinger-hit' && event.target === 'pest') continue
      const before = effects.sources.length + music.nodes.length
      sound.handle([event])
      expect(effects.sources.length + music.nodes.length, JSON.stringify(event)).toBeGreaterThan(before)
      settle(sound, [effects, music])
    }
    // every effect went through GameAudio, so its context holds them all
    expect(effects.oscillators.length).toBeGreaterThan(EVERY_EVENT.length)
    expect(warn).not.toHaveBeenCalled()
  })

  it('climbs a ladder of pitch with each defeat\'s place in its chain, and tops out', () => {
    const { sound, effects, music } = withAudio()
    const pitchOf = (place: number): number => {
      const pitch = firstPitch(effects, () => sound.handle([defeat(place)]))
      settle(sound, [effects, music])
      return pitch
    }
    const pitches = [1, 2, 3, 4, 5, 6, 7].map(pitchOf)
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).toBeGreaterThan(pitches[i - 1])
    expect(pitchOf(12)).toBe(pitches[6])
    expect(pitchOf(0)).toBe(pitches[0])
  })

  it('climbs with each pop of a chain, and hears a frame\'s burst of one chain as one pop', () => {
    const { sound, effects, music } = withAudio()
    const first = firstPitch(effects, () => sound.handle([pop(5)]))
    settle(sound, [effects, music])
    const second = firstPitch(effects, () => sound.handle([pop(5)]))
    settle(sound, [effects, music])
    expect(second).toBeGreaterThan(first)
    const before = effects.sources.length
    sound.handle(Array.from({ length: 6 }, () => pop(9)))
    // one pop: its tone and its click
    expect(effects.sources.length - before).toBe(2)
  })

  it('starts the chains over each round', () => {
    const { sound, effects, music } = withAudio()
    const pitches: number[] = []
    for (let i = 0; i < 4; i++) {
      pitches.push(firstPitch(effects, () => sound.handle([pop(3)])))
      settle(sound, [effects, music])
    }
    sound.handle([SAMPLES['round-start']])
    settle(sound, [effects, music])
    const fresh = firstPitch(effects, () => sound.handle([pop(3)]))
    // the first link again (within its touch of variety), well below the fourth
    expect(fresh).toBeLessThan(pitches[3] * 0.8)
    expect(Math.abs(fresh / pitches[0] - 1)).toBeLessThan(0.05)
  })

  it('keeps a long chain within its voices, and the furthest defeat is always heard', () => {
    const { sound, effects } = withAudio()
    const burst: GameEvent[] = []
    for (let i = 0; i < 40; i++) burst.push({ type: 'pop', cargo: i % 4 ? 'empty' : 'enemy', chain: 1 + (i % 20), player: 0, ...at })
    for (let place = 1; place <= 20; place++) burst.push(defeat(place))
    for (let i = 0; i < 10; i++) burst.push(SAMPLES.treat)
    for (let i = 0; i < 8; i++) burst.push({ type: 'shoot', projectile: 'spark', ...at })
    const before = effects.oscillators.length
    sound.handle(burst)
    const made = effects.oscillators.slice(before)
    expect(made.some(osc => osc.pitch === 1760)).toBe(true)
    // frame after frame of such bursts never rings more than the budget at once
    let loudest = 0
    for (let i = 0; i < 90; i++) {
      sound.handle(burst)
      effects.advance(1 / 60)
      sound.update(1 / 60)
      loudest = Math.max(loudest, effects.soundingAt(effects.currentTime + 0.001).length)
    }
    expect(loudest).toBeGreaterThan(0)
    expect(loudest).toBeLessThanOrEqual(10)
  })

  it('lets the big moments through however busy the frame', () => {
    const { sound, effects } = withAudio()
    const busy: GameEvent[] = Array.from({ length: 30 }, (_, i) => defeat(1 + (i % 7)))
    sound.handle(busy)
    const pitch = firstPitch(effects, () => sound.handle([SAMPLES.word]))
    expect(pitch).toBeCloseTo(1046.5, 6)
  })

  it('gives the second bee a slightly higher voice', () => {
    const { sound, effects, music } = withAudio()
    const one = firstPitch(effects, () => sound.handle([{ type: 'bounce', player: 0, ...at }]))
    settle(sound, [effects, music])
    const two = firstPitch(effects, () => sound.handle([{ type: 'bounce', player: 1, ...at }]))
    expect(two / one).toBeCloseTo(1.12, 9)
  })

  it('climbs a ladder with the honey drops of a bonus room, from the bottom each round', () => {
    const { sound, effects, music } = withAudio()
    const climb: number[] = []
    for (let i = 0; i < 3; i++) {
      climb.push(firstPitch(effects, () => sound.handle([drop])))
      settle(sound, [effects, music])
    }
    expect(climb[1]).toBeGreaterThan(climb[0])
    expect(climb[2]).toBeGreaterThan(climb[1])
    sound.handle([SAMPLES['round-start']])
    settle(sound, [effects, music])
    expect(firstPitch(effects, () => sound.handle([drop]))).toBe(climb[0])
  })

  it('sounds each letter of the word a step higher', () => {
    const { sound, effects, music } = withAudio()
    const pitches = [0, 1, 2, 3, 4].map(letter => {
      const pitch = firstPitch(effects, () => sound.handle([{ type: 'letter', player: 0, letter }]))
      settle(sound, [effects, music])
      return pitch
    })
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]).toBeGreaterThan(pitches[i - 1])
  })

  it('dips the music for a lost life', () => {
    const dip = vi.spyOn(MusicSequencer.prototype, 'dip')
    const { sound } = withAudio()
    sound.handle([SAMPLES.death])
    expect(dip).toHaveBeenCalledWith(0.65, 1.4)
  })
})

// ── the new moves, the weather, the secrets, the gems, the giant hornet ───

describe('the sounds of the new things', () => {
  /** How many voices one call starts (tones and noises). */
  function voices(effects: FakeAudioContext, run: () => void): number {
    const before = effects.sources.length
    run()
    return effects.sources.length - before
  }
  /** The tones one call starts, by pitch. */
  function pitches(effects: FakeAudioContext, run: () => void): number[] {
    const before = effects.oscillators.length
    run()
    return effects.oscillators.slice(before).map(osc => osc.pitch)
  }
  const trampoline = (player: 0 | 1 | -1): GameEvent => ({ type: 'trampoline', player, ...at })

  it('bounces a bee off a trampoline with a springy rise in its own voice, every time', () => {
    const { sound, effects, music } = withAudio()
    const one = pitches(effects, () => sound.handle([trampoline(0)]))
    expect(one).toHaveLength(3)
    expect(one[0]).toBeCloseTo(180, 9)
    expect(voices(effects, () => sound.handle([trampoline(0)]))).toBe(3)
    settle(sound, [effects, music])
    expect(firstPitch(effects, () => sound.handle([trampoline(1)])) / one[0]).toBeCloseTo(1.12, 9)
  })

  it('bounces pests and treats more quietly, and hears those close together once', () => {
    const { sound, effects, music } = withAudio()
    expect(voices(effects, () => sound.handle([trampoline(-1), trampoline(-1), trampoline(-1)]))).toBe(1)
    frames(sound, [effects, music], 0.05)
    expect(voices(effects, () => sound.handle([trampoline(-1)]))).toBe(0)
    // A bee's own bounce is never held back by a pest's.
    expect(voices(effects, () => sound.handle([trampoline(0)]))).toBe(3)
    frames(sound, [effects, music], 0.05)
    expect(voices(effects, () => sound.handle([trampoline(-1)]))).toBe(1)
  })

  it('flutters three wing beats once per flight, and breathes once per glide', () => {
    const { sound, effects, music } = withAudio()
    const flight = pitches(effects, () => sound.handle([{ type: 'fly', player: 0 }]))
    expect(flight).toHaveLength(3)
    for (const pitch of flight) expect(pitch).toBeCloseTo(140, 9)
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([{ type: 'fly', player: 1 }]))).toBe(4)
    settle(sound, [effects, music])
    // A glide is air alone: a noise, no tone.
    expect(pitches(effects, () => sound.handle([{ type: 'glide', player: 0 }]))).toEqual([])
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([{ type: 'glide', player: 1 }]))).toBe(1)
  })

  it('rustles before a gust, whooshes as it blows and sighs as it drops', () => {
    const { sound, effects, music } = withAudio()
    const gust = (phase: 'warn' | 'start' | 'end'): GameEvent => ({ type: 'gust', phase, direction: 1 })
    expect(pitches(effects, () => sound.handle([gust('warn')]))).toEqual([])
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([gust('warn')]))).toBe(3)
    settle(sound, [effects, music])
    const blowing = pitches(effects, () => sound.handle([gust('start')]))
    expect(blowing).toHaveLength(1)
    expect(blowing[0]).toBeLessThan(150)
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([gust('end')]))).toBe(1)
  })

  it('buzzes low and rising as the pests stir, a major third higher each stage, and sighs as they calm', () => {
    const { sound, effects, music } = withAudio()
    const stir = (stage: number, from: number): GameEvent => ({ type: 'stir', stage, from })
    /** The one tone a stir starts: where it starts and where it ends. */
    const buzz = (event: GameEvent): { start: number; end: number } => {
      const before = effects.oscillators.length
      sound.handle([event])
      const made = effects.oscillators.slice(before)
      expect(made).toHaveLength(1)
      const ramp = made[0].frequency.events.find(e => e.method === 'exponentialRampToValueAtTime')
      settle(sound, [effects, music])
      return { start: made[0].pitch, end: ramp?.value ?? made[0].pitch }
    }
    const first = buzz(stir(1, 0))
    // Low, and rising.
    expect(first.start).toBeLessThan(150)
    expect(first.end).toBeGreaterThan(first.start)
    const second = buzz(stir(2, 1))
    const third = buzz(stir(3, 2))
    expect(second.start / first.start).toBeCloseTo(2 ** (4 / 12), 9)
    expect(third.start / second.start).toBeCloseTo(2 ** (4 / 12), 9)
    expect(third.end).toBeGreaterThan(third.start)
    // A stir straight to a later stage starts at that stage's pitch.
    expect(buzz(stir(2, 0)).start).toBeCloseTo(second.start, 9)
    // The calm: air alone, no tone, its filter falling.
    const before = effects.nodes.length
    expect(pitches(effects, () => sound.handle([stir(0, 3)]))).toEqual([])
    const sighs = effects.nodes.slice(before).filter(node => node.kind === 'filter') as unknown as { frequency: { events: readonly { method: string; value: number }[] } }[]
    expect(sighs).toHaveLength(1)
    const set = sighs[0].frequency.events.find(e => e.method === 'setValueAtTime')
    const fall = sighs[0].frequency.events.find(e => e.method === 'exponentialRampToValueAtTime')
    expect(set && fall && fall.value < set.value).toBe(true)
  })

  it('chimes the treat of a shielded defeat a whole step brighter, with a glint over it, and a plain treat as ever', () => {
    const { sound, effects, music } = withAudio()
    const treat = (shielded: boolean): GameEvent => ({ type: 'treat', treat: 'honeycomb', shielded, ...at })
    const plain = pitches(effects, () => sound.handle([treat(false)]))
    expect(plain).toHaveLength(1)
    expect(plain[0]).toBeCloseTo(1320, 9)
    settle(sound, [effects, music])
    const bright = pitches(effects, () => sound.handle([treat(true)]))
    expect(bright).toHaveLength(2)
    expect(bright[0] / plain[0]).toBeCloseTo(2 ** (2 / 12), 9)
    expect(bright[1]).toBeGreaterThan(bright[0] * 2)
    settle(sound, [effects, music])
    // Treats landing close together are heard once, shielded or not.
    expect(pitches(effects, () => sound.handle([treat(true), treat(false), treat(true)]))).toEqual(bright)
    settle(sound, [effects, music])
    expect(pitches(effects, () => sound.handle([treat(false), treat(true)]))).toEqual(plain)
  })

  it('plips when rain knocks a bee down, in its own voice', () => {
    const { sound, effects, music } = withAudio()
    const one = firstPitch(effects, () => sound.handle([{ type: 'rain-hit', player: 0, ...at }]))
    expect(one).toBeCloseTo(1900, 9)
    settle(sound, [effects, music])
    expect(firstPitch(effects, () => sound.handle([{ type: 'rain-hit', player: 1, ...at }])) / one).toBeCloseTo(1.12, 9)
  })

  it('chimes the same for every lucky secret, so the sound gives none away, and is heard however busy the frame', () => {
    const { sound, effects, music } = withAudio()
    const chimes = LUCKY_SECRETS.filter(secret => secret !== null).map(secret => {
      const heard = pitches(effects, () => sound.handle([{ type: 'lucky', player: 0, secret, ...at }]))
      settle(sound, [effects, music])
      return heard
    })
    expect(chimes).toHaveLength(9)
    for (const chime of chimes) expect(chime).toEqual(chimes[0])
    expect(chimes[0][0]).toBeCloseTo(1567.98, 9)
    sound.handle(Array.from({ length: 30 }, (_, i) => defeat(1 + (i % 7))))
    expect(firstPitch(effects, () => sound.handle([SAMPLES.lucky]))).toBeCloseTo(1567.98, 9)
  })

  it('plays each gem on its own note with a glint over it, and a treat without one', () => {
    const { sound, effects, music } = withAudio()
    const collect = (item: TreatKind): GameEvent => ({ type: 'collect', player: 0, item, value: 1000, source: 'drop', ...at })
    const notes = GEM_KINDS.map(gem => {
      const heard = pitches(effects, () => sound.handle([collect(gem)]))
      settle(sound, [effects, music])
      return heard[0]
    })
    expect(notes[0]).toBeCloseTo(1318.51, 9)
    expect(notes[3]).toBeCloseTo(2637.02, 9)
    // Higher the more a gem is worth.
    for (let i = 1; i < notes.length; i++) expect(notes[i]).toBeGreaterThan(notes[i - 1])
    expect(voices(effects, () => sound.handle([collect('amber')]))).toBe(4)
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([collect('berry')]))).toBe(2)
  })

  it('lands each new perk on its own note', () => {
    const { sound, effects, music } = withAudio()
    const landing = (item: PowerUpKind): number => {
      const heard = pitches(effects, () => sound.handle([{ type: 'collect', player: 0, item, value: 0, source: 'drop', ...at }]))
      settle(sound, [effects, music])
      return heard[2]
    }
    const notes = (['shoe', 'wings', 'umbrella', 'thistle', 'rose'] as const).map(landing)
    expect(new Set(notes).size).toBe(5)
    expect(notes[0]).toBeCloseTo(1975.53, 9)
  })

  it('zips up when a bee shoots its stinger, in its own voice, once for the shot and the special together', () => {
    const { sound, effects, music } = withAudio()
    const stinger = (player: 0 | 1 | -1): GameEvent => ({ type: 'special', special: 'stinger', player, ...at })
    const shot: GameEvent = { type: 'shoot', projectile: 'bee-stinger', ...at }
    const before = effects.oscillators.length
    sound.handle([shot, stinger(0)])
    const made = effects.oscillators.slice(before)
    expect(made).toHaveLength(1)
    // A quick rise, never the old falling zap.
    expect(made[0].frequency.heading).toBeGreaterThan(made[0].pitch * 2)
    settle(sound, [effects, music])
    const second = firstPitch(effects, () => sound.handle([stinger(1)]))
    expect(second / made[0].pitch).toBeCloseTo(1.12, 9)
    settle(sound, [effects, music])
    // A stinger no bee shot, and a shot heard on its own, zip in the plain voice.
    expect(firstPitch(effects, () => sound.handle([stinger(-1)]))).toBeCloseTo(made[0].pitch, 9)
    settle(sound, [effects, music])
    expect(firstPitch(effects, () => sound.handle([shot]))).toBeCloseTo(made[0].pitch, 9)
  })

  it('thunks when a bee\'s stinger strikes a block, and leaves a pest it beats to the defeat\'s note', () => {
    const { sound, effects, music } = withAudio()
    const thunk = pitches(effects, () => sound.handle([{ type: 'stinger-hit', player: 0, target: 'block', ...at }]))
    expect(thunk).toHaveLength(1)
    expect(thunk[0]).toBeLessThan(200)
    settle(sound, [effects, music])
    expect(voices(effects, () => sound.handle([{ type: 'stinger-hit', player: 0, target: 'pest', ...at }]))).toBe(0)
  })

  it('keeps the thunder flower\'s spark sound: its sparks are heard, once a frame', () => {
    const { sound, effects } = withAudio()
    const sparks = Array.from({ length: 8 }, (): GameEvent => ({ type: 'shoot', projectile: 'spark', ...at }))
    const heard = pitches(effects, () => sound.handle(sparks))
    expect(heard).toEqual([2000])
  })

  it('gives the giant hornet a low drone when it is caught and when it breaks out', () => {
    const { sound, effects, music } = withAudio()
    const caught = (kind: 'ant' | 'giant-hornet', type: 'trap' | 'escape'): number[] => {
      const heard = pitches(effects, () => sound.handle([type === 'trap' ? { type, kind, player: 0, ...at } : { type, kind, ...at }]))
      settle(sound, [effects, music])
      return heard
    }
    for (const type of ['trap', 'escape'] as const) {
      const ant = caught('ant', type)
      const hornet = caught('giant-hornet', type)
      expect(hornet.length, type).toBe(ant.length + 2)
      expect(Math.min(...hornet), type).toBeLessThan(110)
      expect(Math.min(...ant), type).toBeGreaterThan(110)
    }
  })
})

// ── wave 3: the shop, the bosses, the maze, the bar, the bell, the stages, the range, the climbs ──

describe('the sounds of wave 3', () => {
  /** The tones one call starts: pitch, where each heads, and when each starts. */
  function made(effects: FakeAudioContext, run: () => void): { pitch: number; heading: number; start: number }[] {
    const before = effects.oscillators.length
    run()
    return effects.oscillators.slice(before).map(osc => ({ pitch: osc.pitch, heading: osc.frequency.heading, start: osc.startTime ?? Number.NaN }))
  }
  const pitchesOf = (tones: readonly { pitch: number }[]): number[] => tones.map(tone => tone.pitch)
  /** Seconds between each tone's start and the next's. */
  const gaps = (tones: readonly { start: number }[]): number[] => tones.slice(1).map((tone, i) => tone.start - tones[i].start)

  it('plays a falling sputter when a tank runs out, pitched for the bee', () => {
    const { sound, effects, music } = withAudio()
    const hear = (player: 0 | 1): number[] => {
      const tones = pitchesOf(made(effects, () => sound.handle([{ type: 'wing', player }])))
      settle(sound, [effects, music])
      return tones
    }
    const yellow = hear(0)
    expect(yellow).toEqual([520, 430, 340])
    expect(hear(1)[0] / yellow[0]).toBeCloseTo(1.12, 9)
  })

  it('rings a bright accent over a powered defeat, and a plain defeat as ever', () => {
    const { sound, effects, music } = withAudio()
    const defeatBy = (factor: number): number[] => {
      const tones = pitchesOf(made(effects, () => sound.handle([{ ...defeat(2), factor } as GameEvent])))
      settle(sound, [effects, music])
      return tones
    }
    const plain = defeatBy(1)
    expect(plain).toEqual([554.37, 554.37 * 2])
    const powered = defeatBy(2)
    expect(powered.slice(0, 2)).toEqual(plain)
    expect(powered).toHaveLength(3)
    expect(powered[2]).toBeCloseTo(554.37 * 4, 6)
  })

  it('tinks as a hushbell grows, rings a bell for each round it holds, counts a round down and dies away', () => {
    const { sound, effects, music } = withAudio()
    const hear = (event: GameEvent): { pitch: number; start: number }[] => {
      const tones = made(effects, () => sound.handle([event]))
      settle(sound, [effects, music])
      return tones
    }
    const gain = (roundsLeft: number, player: 0 | 1, changed: boolean): GameEvent =>
      ({ type: 'passive', phase: 'gain', kind: 'hushbell', rounds: roundsLeft, roundsLeft, changed, player, ...at })
    expect(hear({ type: 'passive', phase: 'grow', kind: 'hushbell', rounds: 3, ...at })).toHaveLength(1)
    const bells: number[][] = []
    for (const left of [1, 3, 5]) {
      const tones = hear(gain(left, 0, true))
      expect(tones).toHaveLength(left)
      for (const gap of gaps(tones)) expect(gap).toBeCloseTo(0.07, 6)
      for (let i = 1; i < tones.length; i++) expect(tones[i].pitch).toBeGreaterThan(tones[i - 1].pitch)
      bells.push(pitchesOf(tones))
    }
    // the blue bee's a little higher
    expect(hear(gain(3, 1, true))[0].pitch / bells[1][0]).toBeCloseTo(1.12, 9)
    // a take that changes nothing leaves the first bell out
    expect(pitchesOf(hear(gain(3, 0, false)))).toEqual(bells[1].slice(1))
    const count = hear({ type: 'passive', phase: 'count', kind: 'hushbell', roundsLeft: 2 })
    expect(count).toHaveLength(1)
    expect(count[0].pitch).toBeLessThan(bells[0][0])
    const expire = hear({ type: 'passive', phase: 'expire', kind: 'hushbell' })
    expect(expire).toHaveLength(1)
    expect(expire[0].pitch * 1.5).toBeCloseTo(bells[0][0], 6)
  })

  it('climbs a perk\'s note and its fifth at stage II, and the octave too at III, 60 ms apart', () => {
    const { sound, effects, music } = withAudio()
    const stage = (stage: number, player: 0 | 1 = 0): { pitch: number; start: number }[] => {
      const tones = made(effects, () => sound.handle([{ type: 'perk-stage', player, perk: 'mint', stage, ...at }]))
      settle(sound, [effects, music])
      return tones
    }
    const two = stage(2)
    expect(pitchesOf(two)).toEqual([1760, 1760 * 1.5])
    expect(gaps(two)[0]).toBeCloseTo(0.06, 6)
    const three = stage(3)
    expect(pitchesOf(three)).toEqual([1760, 1760 * 1.5, 1760 * 2])
    for (const gap of gaps(three)) expect(gap).toBeCloseTo(0.06, 6)
    expect(stage(2, 1)[0].pitch).toBeCloseTo(1760 * 1.12, 6)
  })

  it('chimes once for each aimed stinger, 40 ms apart, and lets no zip through in that frame', () => {
    const { sound, effects, music } = withAudio()
    const aims = [0, 1, 2].map(i => ({ dx: 0 as const, dy: -1 as const, enemyId: i, x: 50 * i, y: 40 }))
    const volley: GameEvent[] = [
      { type: 'shoot', projectile: 'bee-stinger', ...at },
      { type: 'aimed-stingers', player: 0, ...at, aims },
      { type: 'special', special: 'stinger', player: 0, ...at },
    ]
    const tones = made(effects, () => sound.handle(volley))
    expect(pitchesOf(tones)).toEqual([2217.46, 2217.46, 2217.46])
    for (const gap of gaps(tones)) expect(gap).toBeCloseTo(0.04, 6)
    // each chime rises
    for (const tone of tones) expect(tone.heading).toBeGreaterThan(tone.pitch)
    settle(sound, [effects, music])
    expect(made(effects, () => sound.handle([{ type: 'aimed-stingers', player: 1, ...at, aims }]))[0].pitch).toBeCloseTo(2217.46 * 1.12, 6)
    settle(sound, [effects, music])
    // a stinger bubble with no compass behind it zips as ever
    const zip = made(effects, () => sound.handle([volley[0], volley[2]]))
    expect(zip).toHaveLength(1)
    expect(zip[0].heading).toBeGreaterThan(zip[0].pitch * 2)
  })

  it('toots the reed on its stop, root, fifth and octave, and clicks low when there is no reed', () => {
    const { sound, effects, music } = withAudio()
    const range = (stop: number, unlocked: boolean, player: 0 | 1 = 0): { pitch: number; heading: number }[] => {
      const tones = made(effects, () => sound.handle([{ type: 'range', player, stop, unlocked, reach: 1, facing: 1, ...at }]))
      settle(sound, [effects, music])
      return tones
    }
    for (const stop of [0, 1, 2]) {
      const toot = range(stop, true)
      expect(toot).toHaveLength(1)
      expect(toot[0].pitch).toBeCloseTo(1479.98 * RANGE_STOP_OF[stop], 6)
      expect(range(stop, true, 1)[0].pitch).toBeCloseTo(1479.98 * RANGE_STOP_OF[stop] * 1.12, 6)
    }
    const click = range(0, false)
    expect(click).toHaveLength(1)
    expect(click[0].pitch).toBeLessThan(200)
    // no rise
    expect(click[0].heading).toBe(click[0].pitch)
  })

  it('sounds every phase of a goal climb, a key higher with each taken, and holds the clear jingle for the door\'s fanfare', () => {
    const sting = vi.spyOn(MusicSequencer.prototype, 'sting')
    const { sound, effects, music } = withAudio()
    const climb = (phase: ClimbPhase, count = 1): GameEvent => ({ type: 'climb', phase, player: 0, ...at, count })
    for (const phase of ['key', 'open', 'lever', 'gate', 'take', 'drop', 'tide', 'tide-near', 'wash', 'enter'] as const) {
      expect(made(effects, () => sound.handle([climb(phase)])).length, phase).toBeGreaterThan(0)
      settle(sound, [effects, music])
    }
    const keys = [1, 2, 3].map(count => {
      const tones = made(effects, () => sound.handle([climb('key', count)]))
      settle(sound, [effects, music])
      // two notes, the second higher
      expect(tones).toHaveLength(2)
      expect(tones[1].pitch).toBeGreaterThan(tones[0].pitch)
      return tones[0].pitch
    })
    expect(keys[1]).toBeGreaterThan(keys[0])
    expect(keys[2]).toBeGreaterThan(keys[1])
    sound.setScene('meadow')
    sound.handle([climb('open'), SAMPLES['round-clear']])
    expect(sting.mock.calls.at(-1)?.[1]).toBe(0.9)
  })

  it('announces the giant Japanese hornet\'s volley with three rising zips, however busy the frame', () => {
    const { sound, effects } = withAudio()
    sound.handle(Array.from({ length: 30 }, (_, i) => defeat(1 + (i % 7))))
    const zips = made(effects, () => sound.handle([{ type: 'boss-attack', boss: 'japanese-hornet', attack: 'volley', ...at }]))
    expect(zips).toHaveLength(3)
    for (const zip of zips) expect(zip.heading).toBeGreaterThan(zip.pitch * 2)
    for (const gap of gaps(zips)) expect(gap).toBeGreaterThan(0.05)
  })

  it('gives every boss attack a sound of its own', () => {
    const { sound, effects, music } = withAudio()
    const heard = new Set<string>()
    for (const attack of BOSS_ATTACKS) {
      const before = effects.nodes.length
      sound.handle([{ type: 'boss-attack', boss: 'storm-cloud', attack, ...at }])
      const nodes = effects.nodes.slice(before) as unknown as { kind: string; frequency?: { events: readonly { value: number }[] } }[]
      expect(nodes.length, attack).toBeGreaterThan(0)
      heard.add(JSON.stringify(nodes.map(node => [node.kind, node.frequency?.events.map(e => e.value)])))
      settle(sound, [effects, music])
    }
    // 'leap' and 'puff' are both whooshes, a puff the longer
    expect(heard.size).toBeGreaterThanOrEqual(BOSS_ATTACKS.length - 1)
  })

  it('rings a little bell for the shop and shuts its door low, clinks higher the dearer a buy, and ticks a refusal', () => {
    const { sound, effects, music } = withAudio()
    const hear = (event: GameEvent): number[] => {
      const tones = pitchesOf(made(effects, () => sound.handle([event])))
      settle(sound, [effects, music])
      return tones
    }
    expect(hear({ type: 'shop', phase: 'open' })[0]).toBeGreaterThan(1000)
    expect(hear({ type: 'shop', phase: 'close' })[0]).toBeLessThan(200)
    const buy = (price: number): number => hear({ type: 'buy', player: 0, item: 'x', effect: 'nectar', price, jar: 9 })[0]
    expect(buy(4)).toBeGreaterThan(buy(1))
    expect(buy(20)).toBe(buy(40))
    expect(hear({ type: 'buy-refused', player: 0, item: 'x' })[0]).toBeLessThan(200)
  })

  it('climbs the points ladder a step at a time, and gives its large item\'s take a fanfare the clear jingle waits for', () => {
    const sting = vi.spyOn(MusicSequencer.prototype, 'sting')
    const { sound, effects, music } = withAudio()
    const ladder = (phase: 'grow' | 'take', step: number, large = false): number[] => {
      const tones = pitchesOf(made(effects, () => sound.handle([{ type: 'ladder', phase, step, value: 300, large, ...at }])))
      settle(sound, [effects, music])
      return tones
    }
    expect(ladder('grow', 2)[0]).toBeGreaterThan(ladder('grow', 1)[0])
    expect(ladder('take', 3)[0]).toBeGreaterThan(ladder('take', 2)[0])
    expect(ladder('take', 8, true)).toHaveLength(4)
    sound.setScene('meadow')
    sound.handle([{ type: 'ladder', phase: 'take', step: 8, value: 9000, large: true, ...at }, SAMPLES['round-clear']])
    expect(sting.mock.calls.at(-1)?.[1]).toBe(0.9)
    sound.handle([{ type: 'ladder', phase: 'take', step: 2, value: 600, large: false, ...at }, SAMPLES['round-clear']])
    expect(sting.mock.calls.at(-1)?.[1]).toBe(0.15)
  })

  it('twinkles a keepsake higher for the later ones of its set, and sparkles a task done', () => {
    const { sound, effects, music } = withAudio()
    const keepsake = (value: number): number => {
      const tones = pitchesOf(made(effects, () => sound.handle([{ type: 'keepsake', player: 0, keepsake: 'hive-bell', value, ...at }])))
      settle(sound, [effects, music])
      return tones[0]
    }
    const [first, second, third] = [2000, 3000, 4000].map(keepsake)
    expect(second).toBeGreaterThan(first)
    expect(third).toBeGreaterThan(second)
    expect(made(effects, () => sound.handle([SAMPLES.task]))).toHaveLength(3)
  })

  it('ticks the maze\'s clock higher in its last three seconds, plinks its nectar up a ladder from the bottom each round, and sighs "time"', () => {
    const { sound, effects, music } = withAudio()
    const hear = (event: GameEvent): number[] => {
      const tones = pitchesOf(made(effects, () => sound.handle([event])))
      settle(sound, [effects, music])
      return tones
    }
    expect(hear({ type: 'maze-tick', seconds: 3 })[0]).toBeGreaterThan(hear({ type: 'maze-tick', seconds: 4 })[0])
    const nectar: GameEvent = { type: 'maze-nectar', player: 0, value: 250, ...at }
    const rungs = [hear(nectar)[0], hear(nectar)[0], hear(nectar)[0]]
    expect(rungs[1]).toBeGreaterThan(rungs[0])
    expect(rungs[2]).toBeGreaterThan(rungs[1])
    hear(SAMPLES['round-start'])
    expect(hear(nectar)[0]).toBe(rungs[0])
    const time = hear({ type: 'maze-clear', result: 'time', bonus: 0 })
    expect(time).toHaveLength(2)
    expect(time[1]).toBeLessThan(time[0])
  })

  it('rings a rising chime for each tally treat, TALLY_GAP apart', () => {
    const { sound, effects, music } = withAudio()
    const tones = made(effects, () => sound.handle([{ type: 'tally', player: 0, sum: 30, kind: 'pear', count: 3 }]))
    expect(tones).toHaveLength(3)
    expect(tones[0].pitch).toBeCloseTo(1174.66, 6)
    for (let i = 1; i < tones.length; i++) expect(tones[i].pitch).toBeGreaterThan(tones[i - 1].pitch)
    for (const gap of gaps(tones)) expect(gap).toBeCloseTo(TALLY_GAP, 6)
    settle(sound, [effects, music])
    expect(made(effects, () => sound.handle([{ type: 'tally', player: 1, sum: 10, kind: 'pear', count: 1 }]))[0].pitch).toBeCloseTo(1174.66 * 1.12, 6)
  })

  it('rings each trophy a step higher up the ladder, and the top one again past it', () => {
    const { sound, effects, music } = withAudio()
    const trophy = (step: number): number => {
      const tones = made(effects, () => sound.handle([{ type: 'trophy', player: 0, step, ...at }]))
      settle(sound, [effects, music])
      return tones[0].pitch
    }
    const notes = TROPHY_LADDER.map((_, i) => trophy(i + 1))
    for (let i = 1; i < notes.length; i++) expect(notes[i] / notes[i - 1]).toBeCloseTo(2 ** (2 / 12), 9)
    expect(trophy(TROPHY_LADDER.length + 3)).toBe(notes[notes.length - 1])
  })

  it('whooshes up through a flourish\'s hold and hits as play resumes', () => {
    const { sound, effects } = withAudio()
    const tones = made(effects, () => sound.handle([{ type: 'flourish', player: 0, kind: 'swarm-call' }]))
    const now = effects.currentTime
    expect(tones.some(tone => tone.start === now && tone.heading > tone.pitch)).toBe(true)
    expect(tones.some(tone => Math.abs(tone.start - now - FLOURISH_HOLD) < 1e-9)).toBe(true)
  })

  it('rushes with the swarm and pops with the pollen, each in the bee\'s own voice', () => {
    const { sound, effects, music } = withAudio()
    for (const type of ['swarm', 'pollen-burst'] as const) {
      const one = made(effects, () => sound.handle([{ type, player: 0 }]))
      settle(sound, [effects, music])
      const two = made(effects, () => sound.handle([{ type, player: 1 }]))
      settle(sound, [effects, music])
      expect(one.length, type).toBeGreaterThan(0)
      expect(two[0].pitch / one[0].pitch, type).toBeCloseTo(1.12, 9)
    }
  })
})

// ── the mute ─────────────────────────────────────────────────────────────

describe('the mute', () => {
  it('silences everything at once, starts nothing new, keeps the music\'s place, and saves nothing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const { sound, effects, music } = withAudio()
    sound.setScene('meadow')
    frames(sound, [effects, music], 1)
    sound.handle([SAMPLES.jump])
    expect(sound.toggleMuted()).toBe(true)
    expect(sound.muted).toBe(true)
    const soon = (ctx: FakeAudioContext): number => ctx.currentTime + 0.5
    expect(masterOf(effects).gain.targetAt(soon(effects))).toBe(0)
    expect(masterOf(music).gain.targetAt(soon(music))).toBe(0)
    const effectsMade = effects.sources.length
    sound.handle(EVERY_EVENT)
    expect(effects.sources.length).toBe(effectsMade)
    const musicMade = music.sources.length
    frames(sound, [effects, music], 2)
    expect(music.sources.length).toBe(musicMade)
    expect(sound.toggleMuted()).toBe(false)
    expect(masterOf(effects).gain.targetAt(soon(effects))).toBeCloseTo(0.9, 9)
    expect(masterOf(music).gain.targetAt(soon(music))).toBeCloseTo(0.45, 9)
    sound.handle([SAMPLES.jump])
    expect(effects.sources.length).toBeGreaterThan(effectsMade)
    frames(sound, [effects, music], 1)
    expect(music.sources.length).toBeGreaterThan(musicMade)
    expect(setItem).not.toHaveBeenCalled()
  })

  it('holds a mute chosen before the first gesture', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const sound = board()
    sound.setMuted(true)
    sound.setScene('title')
    sound.unlock()
    const [effects, music] = FakeAudioContext.made
    sound.handle(EVERY_EVENT)
    frames(sound, [effects, music], 2)
    expect(effects.sources).toHaveLength(0)
    expect(music.sources).toHaveLength(0)
    expect(sound.muted).toBe(true)
  })

  it('takes the same answer from setMuted twice running', () => {
    const sound = board()
    sound.setMuted(true)
    sound.setMuted(true)
    expect(sound.muted).toBe(true)
    sound.setMuted(false)
    expect(sound.muted).toBe(false)
  })
})

// ── the music ────────────────────────────────────────────────────────────

describe('the music', () => {
  it('starts a scene, ignores the same scene again, and hurries a world\'s tune in place', () => {
    const play = vi.spyOn(MusicSequencer.prototype, 'play')
    const setSpeed = vi.spyOn(MusicSequencer.prototype, 'setSpeed')
    const stop = vi.spyOn(MusicSequencer.prototype, 'stop')
    const { sound } = withAudio()
    // unlocking set the silent scene it began with: nothing to hear yet
    expect(play).not.toHaveBeenCalled()
    stop.mockClear()
    sound.setScene('meadow')
    expect(play).toHaveBeenCalledTimes(1)
    expect(play.mock.calls[0][0].spec).toBe(TUNE_BOOK.meadow)
    expect(play.mock.calls[0][1]).toBe(1)
    sound.setScene('meadow')
    expect(play).toHaveBeenCalledTimes(1)
    sound.setScene('hurry')
    expect(play).toHaveBeenCalledTimes(1)
    expect(setSpeed).toHaveBeenLastCalledWith(1.25)
    sound.setScene('meadow')
    expect(setSpeed).toHaveBeenLastCalledWith(1)
    sound.setScene('orchard')
    expect(play).toHaveBeenCalledTimes(2)
    expect(play.mock.calls[1][0].spec).toBe(TUNE_BOOK.orchard)
    sound.setScene('silent')
    expect(stop).toHaveBeenCalledTimes(1)
    // the last world heard is the one that hurries
    sound.setScene('hurry')
    expect(play.mock.calls[2][0].spec).toBe(TUNE_BOOK.orchard)
    expect(play.mock.calls[2][1]).toBe(1.25)
    for (const scene of ['title', 'bonus', 'maze', 'boss', 'shop', 'clear', 'gameover', 'ending'] as const) {
      sound.setScene(scene)
      expect(play.mock.calls.at(-1)?.[0].spec).toBe(TUNE_BOOK[scene])
    }
  })

  it('plays the final fight on the boss tune a whole step faster, in place when the boss tune is already playing', () => {
    const play = vi.spyOn(MusicSequencer.prototype, 'play')
    const setSpeed = vi.spyOn(MusicSequencer.prototype, 'setSpeed')
    const { sound } = withAudio()
    sound.setScene('final')
    expect(play).toHaveBeenCalledTimes(1)
    expect(play.mock.calls[0][0].spec).toBe(TUNE_BOOK.boss)
    expect(play.mock.calls[0][1]).toBeCloseTo(2 ** (2 / 12), 9)
    sound.setScene('boss')
    expect(play).toHaveBeenCalledTimes(1)
    expect(setSpeed).toHaveBeenLastCalledWith(1)
    sound.setScene('final')
    expect(play).toHaveBeenCalledTimes(1)
    expect(setSpeed.mock.calls.at(-1)?.[0]).toBeCloseTo(2 ** (2 / 12), 9)
  })

  it('keeps the music booked as the clock runs', () => {
    const { sound, effects, music } = withAudio()
    sound.setScene('honeycomb')
    frames(sound, [effects, music], 2)
    const booked = music.sources.filter(source => source.startTime !== null)
    expect(booked.length).toBeGreaterThan(20)
    // never further ahead than the lookahead
    for (const source of booked) expect(source.startTime ?? 0).toBeLessThan(music.currentTime + 0.25)
  })

  it('starts a scene chosen before the first gesture as soon as audio unlocks', () => {
    const play = vi.spyOn(MusicSequencer.prototype, 'play')
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const sound = board()
    sound.setScene('title')
    expect(play).not.toHaveBeenCalled()
    sound.unlock()
    expect(play).toHaveBeenCalledTimes(1)
    expect(play.mock.calls[0][0].spec).toBe(TUNE_BOOK.title)
    sound.unlock()
    sound.unlock()
    expect(FakeAudioContext.made).toHaveLength(2)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('plays the clear jingle once over the round, after a fanfare, and never on a warp', () => {
    const sting = vi.spyOn(MusicSequencer.prototype, 'sting')
    const { sound } = withAudio()
    sound.setScene('meadow')
    sound.handle([SAMPLES['round-clear']])
    expect(sting).toHaveBeenCalledTimes(1)
    expect(sting.mock.calls[0][0].spec).toBe(TUNE_BOOK.clear)
    expect(sting.mock.calls[0][1]).toBe(0.15)
    sound.handle([SAMPLES.letter, SAMPLES.word, SAMPLES['round-clear']])
    expect(sting.mock.calls[1][1]).toBe(0.9)
    sound.handle([SAMPLES['boss-defeated'], SAMPLES['round-clear']])
    expect(sting.mock.calls[2][1]).toBe(0.9)
    sound.handle([SAMPLES.warp, SAMPLES['round-clear']])
    expect(sting).toHaveBeenCalledTimes(3)
    sound.setScene('clear')
    sound.handle([SAMPLES['round-clear']])
    expect(sting).toHaveBeenCalledTimes(3)
  })

  it('resumes suspended audio on unlock, and again when the tab comes back', () => {
    FakeAudioContext.startSuspended = true
    const { sound, effects, music } = withAudio()
    expect(effects.resumes).toBe(1)
    expect(music.resumes).toBe(1)
    music.state = 'suspended'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      expect(music.resumes).toBe(2)
      sound.dispose()
      music.state = 'suspended'
      document.dispatchEvent(new Event('visibilitychange'))
      expect(music.resumes).toBe(2)
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
    }
  })
})

// ── the end ──────────────────────────────────────────────────────────────

describe('dispose', () => {
  it('closes both contexts, lets go of the music, and does nothing after', () => {
    const { sound, effects, music } = withAudio()
    sound.setScene('meadow')
    frames(sound, [effects, music], 1)
    sound.handle([SAMPLES.jump, SAMPLES['round-clear']])
    sound.dispose()
    expect(effects.closes).toBe(1)
    expect(music.closes).toBe(1)
    for (const node of music.nodes) expect(node.outputs.size).toBe(0)
    const made = effects.nodes.length + music.nodes.length
    sound.handle(EVERY_EVENT)
    sound.update(1)
    sound.setScene('boss')
    sound.unlock()
    sound.setMuted(true)
    sound.dispose()
    expect(effects.nodes.length + music.nodes.length).toBe(made)
    expect(FakeAudioContext.made).toHaveLength(2)
    expect(sound.muted).toBe(true)
    expect(warn).not.toHaveBeenCalled()
  })

  it('reports a fault inside it once and never lets it reach the game', () => {
    const { sound, music } = withAudio()
    music.createGain = (): never => { throw new Error('the device went away') }
    expect(() => {
      sound.setScene('meadow')
      sound.setScene('title')
      sound.handle([SAMPLES['round-clear']])
      sound.update(1 / 60)
    }).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
