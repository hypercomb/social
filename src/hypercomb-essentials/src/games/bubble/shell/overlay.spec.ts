// games/bubble/shell/overlay.spec.ts
//
// The overlay against fakes with the same surface as BubbleGame,
// BubbleRenderer and BubbleSound: the loop's arithmetic, the menu, the
// keyboard capture, the paste and the wheel held off the hive, the best
// score (one for each level), the difficulty and the kept level, the jar, the
// hive's rounds, taps on the title's row, the shop and a maze, the range
// button, the hold on the hive's keymap (the real one), and a clean unmount.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  interface Input { left: boolean; right: boolean; jump: boolean; blow: boolean; run?: boolean }
  interface Event { type: string; [field: string]: unknown }
  interface Settings { switches: Record<string, boolean>; shotDistance: number }
  /** Every call the loop makes, in order, across the fakes. */
  const calls: string[] = []
  const settings = (): Settings => ({
    switches: {
      'high-jump': true, nectar: true, shoe: true, wings: true, umbrella: true, clover: true, mint: true, thistle: true, rose: true,
    },
    shotDistance: 1,
  })

  class Game {
    static made: Game[] = []
    /** Set to make the next construction throw, as the engine does before it is built. */
    static failNext: string | null = null
    state = 'ready'
    stateTime = 0
    transition = null
    players: { score: number }[] = []
    playerCount = 0
    roundIndex = 0
    lap = 1
    rounds: readonly { readonly id?: string }[]
    /** Rounds held back for the next start, as the engine holds them. */
    waiting: readonly { readonly id?: string }[] | null = null
    continueTime = 0
    difficulty = 'normal'
    continuesLeft = Infinity
    honey = 0
    seed = 0
    shop: unknown = null
    detour: string | null = null
    world: { maze: unknown } = { maze: null }
    chosen: string[] = []
    picks: [number, number][] = []
    titleRounds: unknown[] = []
    steps: Input[][] = []
    events: Event[] = []
    starts: [number, number][] = []
    /** What each start was handed besides the bees and the round: seed, honey, plan. */
    runs: unknown[] = []
    continues = 0
    used: (readonly unknown[])[] = []
    /** Each bee's options, as the engine keeps them: one per slot for the game's life. */
    settings: [Settings, Settings] = [settings(), settings()]
    constructor(options: { rounds: readonly { readonly id?: string }[] }) {
      if (Game.failNext) {
        const message = Game.failNext
        Game.failNext = null
        throw new Error(message)
      }
      this.rounds = options.rounds
      Game.made.push(this)
    }
    chooseDifficulty(level: string): boolean {
      if (!['easy', 'normal', 'hard', 'extreme'].includes(level)) return false
      if (this.state === 'gameover' && this.continueTime <= 0) this.state = 'ready'
      if (this.state !== 'ready') return false
      this.chosen.push(level)
      this.difficulty = level
      return true
    }
    shopPick(slot: number, index: number): void { this.picks.push([slot, index]) }
    showTitleRound(definition: unknown): void { this.titleRounds.push(definition) }
    start(count: number, round = 0, run: unknown = undefined): void {
      this.runs.push(run)
      // As the engine: the jar's honey goes into the run.
      this.honey = (run as { honey?: number } | undefined)?.honey ?? 0
      if (this.waiting) {
        this.rounds = this.waiting
        this.waiting = null
      }
      this.starts.push([count, round])
      this.playerCount = count
      this.roundIndex = round
      this.state = 'intro'
    }
    continueGame(): boolean {
      this.continues++
      if (this.continueTime <= 0) return false
      this.state = 'intro'
      return true
    }
    useRounds(rounds: readonly { readonly id?: string }[]): void {
      this.used.push(rounds)
      // As the engine: taken at once on the title, or when they hold the round
      // in play (found by its id); otherwise held for the next start.
      if (this.state !== 'ready') {
        const index = rounds.findIndex(round => round.id === this.rounds[this.roundIndex]?.id)
        if (index < 0) {
          this.waiting = rounds
          return
        }
        this.roundIndex = index
      }
      this.rounds = rounds
      this.waiting = null
    }
    step(inputs: readonly Input[]): void {
      calls.push('step')
      this.steps.push(inputs.map(input => ({ ...input })))
    }
    beeSettings(slot: 0 | 1): Settings { return this.settings[slot] }
    setBeeSwitch(slot: 0 | 1, key: string, on: boolean): void { this.settings[slot].switches[key] = on }
    setShotDistance(slot: 0 | 1, factor: number): void { this.settings[slot].shotDistance = factor }
    drainEvents(): Event[] {
      calls.push('drain')
      const out = this.events
      this.events = []
      return out
    }
  }

  class Renderer {
    static made: Renderer[] = []
    resized: [number, number, number][] = []
    handled: unknown[][] = []
    updates: number[] = []
    draws: { time: number; best: number }[] = []
    disposed = false
    failDraw = false
    constructor(readonly canvas: HTMLCanvasElement) { Renderer.made.push(this) }
    resize(width: number, height: number, ratio: number): void { this.resized.push([width, height, ratio]) }
    // One CSS pixel is one frame unit, and the world sits 32 below the frame's top.
    framePointAt(x: number, y: number): { x: number; y: number } { return { x, y } }
    worldPointAt(x: number, y: number): { x: number; y: number } | null { return { x, y: y - 32 } }
    handle(events: readonly unknown[]): void { calls.push('art.handle'); this.handled.push([...events]) }
    update(dt: number): void { calls.push('art.update'); this.updates.push(dt) }
    draw(_game: unknown, time: number, best: number): void {
      if (this.failDraw) throw new Error('the brush broke')
      calls.push('art.draw')
      this.draws.push({ time, best })
    }
    dispose(): void { this.disposed = true }
  }

  class Sound {
    static made: Sound[] = []
    unlocks = 0
    muted = false
    scenes: string[] = []
    handled: unknown[][] = []
    updates: number[] = []
    disposed = false
    failing = false
    constructor() { Sound.made.push(this) }
    unlock(): void { this.unlocks++ }
    setMuted(muted: boolean): void { this.muted = muted }
    toggleMuted(): boolean { this.muted = !this.muted; return this.muted }
    handle(events: readonly unknown[]): void { calls.push('sound.handle'); this.handled.push([...events]) }
    setScene(scene: string): void {
      if (this.failing) throw new Error('the tune is out of tune')
      calls.push('sound.scene')
      this.scenes.push(scene)
    }
    update(dt: number): void { calls.push('sound.update'); this.updates.push(dt) }
    dispose(): void { this.disposed = true }
  }

  interface Round { id: string; name: string; kind: string }
  /** Transient effects reach whoever listens (the hive's keymap listens for its hold). */
  const listeners = new Map<string, Set<(payload: never) => void>>()

  return {
    calls, Game, Renderer, Sound,
    sceneFor: (game: { state: string }): string => (game.state === 'ready' ? 'title' : 'meadow'),
    // Numbered as the game numbers them: round 1, round 2, a bonus room, round 3 (the last).
    campaign: [
      { id: 'one', name: 'One', kind: 'normal' }, { id: 'two', name: 'Two', kind: 'normal' },
      { id: 'room', name: 'Room', kind: 'bonus' }, { id: 'three', name: 'Three', kind: 'boss' },
    ] as Round[],
    roundNumbered: (rounds: readonly Round[], number: number): number => {
      let count = 0
      for (let i = 0; i < rounds.length; i++) {
        if (rounds[i].kind === 'bonus') continue
        if (++count === number) return i
      }
      return -1
    },
    numberedRoundCount: (rounds: readonly Round[]): number => rounds.filter(round => round.kind !== 'bonus').length,
    readAuthoredRounds: vi.fn(),
    loadBestScore: vi.fn(),
    saveBestScore: vi.fn(),
    loadHoney: vi.fn(),
    saveHoney: vi.fn(),
    /** The charm counts the jar's document holds. */
    loadCharms: vi.fn(),
    chosenFlourishes: vi.fn(),
    keepFlourishes: vi.fn(),
    chosenDifficulty: vi.fn(),
    keepDifficulty: vi.fn(),
    difficultySettled: vi.fn(),
    difficultyAt: vi.fn(),
    inDifficultyBand: vi.fn(),
    mazeTapInput: vi.fn(),
    runLength: vi.fn(),
    composeParts: vi.fn(),
    planCampaign: vi.fn(),
    emit: vi.fn(),
    emitTransient: vi.fn((effect: string, payload: unknown) => {
      for (const listener of listeners.get(effect) ?? []) listener(payload as never)
    }),
    on: (effect: string, listener: (payload: never) => void): (() => void) => {
      const set = listeners.get(effect) ?? new Set()
      listeners.set(effect, set.add(listener))
      return () => { set.delete(listener) }
    },
  }
})

vi.mock('@hypercomb/core', () => ({ EffectBus: { emit: fake.emit, emitTransient: fake.emitTransient, on: fake.on }, isMac: false }))
vi.mock('../engine/game.js', () => ({ BubbleGame: fake.Game }))
vi.mock('../art/renderer.js', () => ({ BubbleRenderer: fake.Renderer }))
vi.mock('../sound/sound-board.js', () => ({ BubbleSound: fake.Sound, sceneFor: fake.sceneFor }))
vi.mock('../rounds/campaign.js', () => ({
  CAMPAIGN: fake.campaign, roundNumbered: fake.roundNumbered, numberedRoundCount: fake.numberedRoundCount,
}))
vi.mock('../hive/round-surface.js', () => ({ readAuthoredRounds: fake.readAuthoredRounds }))
vi.mock('./best-score.js', () => ({ loadBestScore: fake.loadBestScore, saveBestScore: fake.saveBestScore }))
vi.mock('./honey-jar.js', () => ({
  // One read gives the honey and the counts, as the real jar's document does.
  loadJar: () => Promise.resolve(fake.loadHoney()).then((honey: number) => ({ honey, charms: fake.loadCharms() })),
  saveHoney: fake.saveHoney,
  noCharms: () => ({ coral: 0, saffron: 0, jade: 0, azure: 0, violet: 0 }),
  charmNextText: (counts: { coral: number }) => `next ${counts.coral}/10`,
  CHARM_COLOUR_NAMES: { coral: 'coral', saffron: 'saffron', jade: 'jade', azure: 'azure', violet: 'violet' },
}))
vi.mock('./chosen-difficulty.js', () => ({
  chosenDifficulty: fake.chosenDifficulty, keepDifficulty: fake.keepDifficulty, difficultySettled: fake.difficultySettled,
  chosenFlourishes: fake.chosenFlourishes, keepFlourishes: fake.keepFlourishes, FLOURISH_CHOICES: ['full', 'no-flash', 'off'],
}))
vi.mock('../art/screens.js', () => ({ difficultyAt: fake.difficultyAt, inDifficultyBand: fake.inDifficultyBand }))
vi.mock('../engine/maze-geometry.js', () => ({ mazeTapInput: fake.mazeTapInput }))
vi.mock('../engine/campaign-plan.js', async importOriginal => ({ ...(await importOriginal<object>()), runLength: fake.runLength }))
vi.mock('../parts/compose.js', () => ({ composeParts: fake.composeParts }))
vi.mock('../parts/plan.js', () => ({ planCampaign: fake.planCampaign }))
vi.mock('../parts/pack-kit.js', () => ({ packKit: {} }))

import { KeyMapService } from '../../../keyboard/keymap.service.js'
import { SHOP_CARD_GAP, SHOP_CARD_HEIGHT, SHOP_CARD_TOP, SHOP_CARD_WIDTH } from '../art/shop-screen.js'
import { bubbleParts } from '../parts/parts-registry.js'
import { readRunSeed } from '../parts/run-seed.js'
import { BubbleOverlay, type BubbleOverlayOptions } from './overlay.js'

type FakeGame = InstanceType<typeof fake.Game>
type FakeRenderer = InstanceType<typeof fake.Renderer>
type FakeSound = InstanceType<typeof fake.Sound>
interface Opened { overlay: BubbleOverlay; game: FakeGame; renderer: FakeRenderer; sound: FakeSound }

let now = 1000
let nextFrame = 0
const frames = new Map<number, FrameRequestCallback>()
const overlays: BubbleOverlay[] = []
let closes = 0
let visibility: DocumentVisibilityState = 'visible'
let pads: (Gamepad | null)[] = []

/** Run one animation frame, `ms` after the last. */
function frame(ms = 1000 / 60): void {
  now += ms
  const callbacks = [...frames.values()]
  frames.clear()
  for (const callback of callbacks) callback(now)
}

function open(options: BubbleOverlayOptions = {}): Opened {
  const overlay = new BubbleOverlay(() => { closes++ }, options)
  overlays.push(overlay)
  overlay.mount()
  // The first frame only starts the clock.
  frame(16)
  return { overlay, game: fake.Game.made.at(-1)!, renderer: fake.Renderer.made.at(-1)!, sound: fake.Sound.made.at(-1)! }
}

/** Open, and let the parts and the jar settle: a start asked for at the open runs then. */
async function openSettled(options: BubbleOverlayOptions = {}): Promise<Opened> {
  const opened = open(options)
  await settle()
  return opened
}

function stepsDuring(game: FakeGame, run: () => void): number {
  const before = game.steps.length
  run()
  return game.steps.length - before
}

function key(type: 'keydown' | 'keyup', init: KeyboardEventInit, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}
function press(init: KeyboardEventInit): void {
  key('keydown', init)
  key('keyup', init)
}
const ENTER = { key: 'Enter', code: 'Enter' }
const SPACE = { key: ' ', code: 'Space' }
const TWO = { key: '2', code: 'Digit2' }
const P = { key: 'p', code: 'KeyP' }
const M = { key: 'm', code: 'KeyM' }
const UP = { key: 'ArrowUp', code: 'ArrowUp' }

const banner = (): HTMLElement => document.querySelector<HTMLElement>('.bb-paused')!

function setVisibility(state: DocumentVisibilityState): void {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

function pad(pressed: readonly number[] = []): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index), touched: false, value: pressed.includes(index) ? 1 : 0 }))
  return { index: 0, id: 'pad', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0], buttons } as unknown as Gamepad
}

async function settle(): Promise<void> {
  for (let i = 0; i < 8; i++) await Promise.resolve()
}

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  pads = []
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => pads })
  closes = 0
  fake.calls.length = 0
  fake.Game.made.length = 0
  fake.Renderer.made.length = 0
  fake.Sound.made.length = 0
  fake.readAuthoredRounds.mockReset()
  fake.readAuthoredRounds.mockResolvedValue(null)
  fake.loadBestScore.mockReset()
  fake.loadBestScore.mockResolvedValue(0)
  fake.loadHoney.mockReset()
  fake.loadHoney.mockResolvedValue(0)
  fake.composeParts.mockReset()
  fake.composeParts.mockResolvedValue({ rows: [], refused: [] })
  fake.planCampaign.mockReset()
  fake.planCampaign.mockReturnValue({ plan: null, items: [], notes: [] })
  fake.saveBestScore.mockReset()
  fake.saveBestScore.mockResolvedValue(undefined)
  fake.saveHoney.mockReset()
  fake.saveHoney.mockResolvedValue(undefined)
  fake.loadCharms.mockReset()
  fake.loadCharms.mockReturnValue({ coral: 0, saffron: 0, jade: 0, azure: 0, violet: 0 })
  fake.chosenFlourishes.mockReset()
  fake.chosenFlourishes.mockReturnValue('full')
  fake.keepFlourishes.mockReset()
  fake.chosenDifficulty.mockReset()
  fake.chosenDifficulty.mockReturnValue('normal')
  fake.keepDifficulty.mockReset()
  fake.difficultySettled.mockReset()
  fake.difficultySettled.mockResolvedValue('normal')
  fake.difficultyAt.mockReset()
  fake.difficultyAt.mockReturnValue(null)
  fake.inDifficultyBand.mockReset()
  fake.inDifficultyBand.mockReturnValue(false)
  fake.mazeTapInput.mockReset()
  fake.mazeTapInput.mockReturnValue(null)
  fake.runLength.mockReset()
  fake.runLength.mockReturnValue(0)
  fake.emit.mockReset()
  fake.emitTransient.mockClear()
})

afterEach(() => {
  for (const overlay of overlays.splice(0)) overlay.unmount()
  frames.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(document, 'visibilityState')
  Reflect.deleteProperty(navigator, 'getGamepads')
})

describe('the loop', () => {
  it('counts real time out in whole fixed steps, carrying the remainder', () => {
    const { game } = open()
    expect(game.steps).toHaveLength(0)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    expect(stepsDuring(game, () => frame(10))).toBe(0)
    expect(stepsDuring(game, () => frame(10))).toBe(1)
    expect(stepsDuring(game, () => frame(30))).toBe(2)
    expect(stepsDuring(game, () => { for (let i = 0; i < 60; i++) frame(1000 / 60) })).toBe(60)
  })

  it('runs at most five steps a frame and drops the rest of a stall', () => {
    const { game } = open()
    expect(stepsDuring(game, () => frame(1000))).toBe(5)
    expect(stepsDuring(game, () => frame(1000 / 60))).toBe(1)
    expect(stepsDuring(game, () => frame(250))).toBe(5)
    expect(stepsDuring(game, () => frame(20))).toBe(1)
  })

  it('pauses on P, freezing the art and the music, and resumes without catching up', () => {
    const { game, renderer, sound } = open()
    press(P)
    expect(banner().hidden).toBe(false)
    const updates = renderer.updates.length
    expect(stepsDuring(game, () => { frame(50); frame(500); frame(50) })).toBe(0)
    expect(renderer.updates.slice(updates).every(dt => dt === 0)).toBe(true)
    expect(sound.scenes.at(-1)).toBe('silent')
    press(P)
    expect(banner().hidden).toBe(true)
    expect(stepsDuring(game, () => frame(400))).toBe(0)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    expect(sound.scenes.at(-1)).toBe('title')
  })

  it('resumes from the pause button and from a tap on the paused card', () => {
    const { game } = open()
    const pauseButton = document.querySelector<HTMLButtonElement>('.bb-pause')!
    pauseButton.click()
    expect(banner().hidden).toBe(false)
    expect(stepsDuring(game, () => frame(50))).toBe(0)
    banner().click()
    expect(banner().hidden).toBe(true)
    frame(16)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
  })

  it('stops while the tab is hidden and comes back without catching up', () => {
    const { game, sound } = open()
    setVisibility('hidden')
    expect(sound.scenes.at(-1)).toBe('silent')
    expect(stepsDuring(game, () => { frame(50); frame(50) })).toBe(0)
    setVisibility('visible')
    expect(stepsDuring(game, () => frame(5000))).toBe(0)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    // The title was not left paused.
    expect(banner().hidden).toBe(true)
  })

  it('leaves a round under way paused when the tab comes back', () => {
    const { game } = open()
    press(ENTER)
    game.state = 'playing'
    setVisibility('hidden')
    setVisibility('visible')
    expect(banner().hidden).toBe(false)
    expect(stepsDuring(game, () => { frame(50); frame(50) })).toBe(0)
    press(P)
    frame(16)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
  })

  it('each frame: steps, drains the events to the art and the sound, sets the music, advances the effects, draws', () => {
    const { game, renderer, sound } = open()
    game.events.push({ type: 'jump', player: 0 }, { type: 'blow', player: 0 })
    fake.calls.length = 0
    frame(50)
    expect(fake.calls).toEqual([
      'step', 'step', 'step', 'drain', 'art.handle', 'sound.handle', 'sound.scene', 'art.update', 'sound.update', 'art.draw',
    ])
    expect(renderer.handled.at(-1)).toEqual([{ type: 'jump', player: 0 }, { type: 'blow', player: 0 }])
    expect(sound.handled.at(-1)).toEqual(renderer.handled.at(-1))
    expect(sound.scenes.at(-1)).toBe('title')
    expect(renderer.updates.at(-1)).toBeCloseTo(0.05)
    expect(sound.updates.at(-1)).toBeCloseTo(0.05)
    expect(renderer.draws.at(-1)!.time).toBeCloseTo(0.05)
    frame(30)
    expect(renderer.draws.at(-1)!.time).toBeCloseTo(0.08)
  })

  it('counts a tap shorter than a frame in exactly one step, even across a frame with no step', () => {
    const { game } = open()
    press(ENTER)
    key('keydown', UP)
    key('keyup', UP)
    expect(stepsDuring(game, () => frame(5))).toBe(0)
    expect(stepsDuring(game, () => frame(45))).toBe(3)
    expect(game.steps.slice(-3).map(inputs => inputs[0].jump)).toEqual([true, false, false])
  })

  it('gives the keys to the bees as the game has them: all to yellow alone, split between two', async () => {
    const { game } = await openSettled()
    press(TWO)
    key('keydown', { key: 'a', code: 'KeyA' })
    key('keydown', { key: 'ArrowRight', code: 'ArrowRight' })
    frame(20)
    expect(game.steps.at(-1)).toEqual([
      { left: false, right: true, jump: false, blow: false },
      { left: true, right: false, jump: false, blow: false },
    ])
    key('keyup', { key: 'a', code: 'KeyA' })
    key('keyup', { key: 'ArrowRight', code: 'ArrowRight' })
    game.state = 'ready'
    press(ENTER)
    key('keydown', { key: 'a', code: 'KeyA' })
    frame(20)
    expect(game.steps.at(-1)![0].left).toBe(true)
    expect(game.steps.at(-1)![1].left).toBe(false)
  })

  it('reports a failing frame once and keeps the loop going', () => {
    const { renderer } = open()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderer.failDraw = true
    frame(50)
    frame(50)
    expect(error).toHaveBeenCalledTimes(1)
    expect(frames.size).toBe(1)
    renderer.failDraw = false
    const draws = renderer.draws.length
    frame(50)
    expect(renderer.draws.length).toBe(draws + 1)
  })

  it('never lets a fault in the sound stop the play or the art', () => {
    const { game, renderer, sound } = open()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    sound.failing = true
    const draws = renderer.draws.length
    expect(stepsDuring(game, () => { frame(50); frame(50) })).toBe(6)
    expect(renderer.draws.length).toBe(draws + 2)
    expect(error).toHaveBeenCalledTimes(1)
  })
})

describe('the menu', () => {
  it('starts one bee with Enter or Space and two with 2, from the title', async () => {
    const { game } = await openSettled()
    press(ENTER)
    expect(game.starts).toEqual([[1, 0]])
    game.state = 'ready'
    key('keydown', SPACE)
    expect(game.starts.at(-1)).toEqual([1, 0])
    // The Space that started the game is not also a jump, even held down.
    key('keydown', { ...SPACE, repeat: true })
    frame(50)
    expect(game.steps.slice(-3).some(inputs => inputs[0].jump)).toBe(false)
    key('keyup', SPACE)
    game.state = 'ready'
    press(TWO)
    expect(game.starts.at(-1)).toEqual([2, 0])
    expect(game.starts).toHaveLength(3)
  })

  it('does nothing with Enter, 2 or Space in the middle of a round', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'playing'
    press(ENTER)
    press(TWO)
    key('keydown', SPACE)
    frame(20)
    expect(game.starts).toHaveLength(1)
    expect(game.steps.at(-1)![0].jump).toBe(true)
  })

  it('continues after a game over while the countdown lasts, then starts over as the title does', async () => {
    const { game } = await openSettled()
    press(TWO)
    game.state = 'gameover'
    game.continueTime = 4
    press(SPACE)
    press(TWO)
    expect(game.continues).toBe(0)
    expect(game.starts).toHaveLength(1)
    press(ENTER)
    expect(game.continues).toBe(1)
    expect(game.starts).toHaveLength(1)
    game.state = 'gameover'
    game.continueTime = 0
    press(SPACE)
    expect(game.starts).toHaveLength(1)
    press(ENTER)
    expect(game.continues).toBe(1)
    expect(game.starts.at(-1)).toEqual([1, 0])
    game.state = 'gameover'
    press(TWO)
    expect(game.starts.at(-1)).toEqual([2, 0])
  })

  it('answers a pad\'s start: one bee from the first pad, two from the second, continue, pause', async () => {
    const { game } = await openSettled()
    pads = [pad([9])]
    frame()
    expect(game.starts).toEqual([[1, 0]])
    game.state = 'ready'
    pads = [pad(), pad()]
    frame()
    pads = [pad(), pad([9])]
    frame()
    expect(game.starts.at(-1)).toEqual([2, 0])
    game.state = 'gameover'
    game.continueTime = 3
    pads = [pad(), pad()]
    frame()
    pads = [pad([9]), pad()]
    frame()
    expect(game.continues).toBe(1)
    game.state = 'playing'
    pads = [pad(), pad()]
    frame()
    pads = [pad([9]), pad()]
    frame()
    expect(banner().hidden).toBe(false)
    pads = [pad(), pad()]
    frame()
    pads = [pad([9]), pad()]
    frame()
    expect(banner().hidden).toBe(true)
  })

  it('starts or continues on a click or tap on the garden, and unlocks the sound', async () => {
    const { game, sound } = await openSettled()
    const canvas = document.querySelector('canvas')!
    canvas.click()
    expect(game.starts).toEqual([[1, 0]])
    expect(sound.unlocks).toBeGreaterThan(0)
    game.state = 'playing'
    canvas.click()
    expect(game.starts).toHaveLength(1)
    game.state = 'gameover'
    game.continueTime = 2
    canvas.click()
    expect(game.continues).toBe(1)
  })

  it('starts at the round number it was opened with, right away, bonus rooms not counted', async () => {
    expect((await openSettled({ startNumber: 1 })).game.starts).toEqual([[1, 0]])
    expect((await openSettled({ startNumber: 2 })).game.starts).toEqual([[1, 1]])
    expect((await openSettled({ startNumber: 3 })).game.starts).toEqual([[1, 3]])
    expect((await openSettled()).game.starts).toEqual([])
    expect(fake.emit).not.toHaveBeenCalled()
  })

  it('opens the last round when asked for one past it, and says which in one line', async () => {
    expect((await openSettled({ startNumber: 9 })).game.starts).toEqual([[1, 3]])
    expect(fake.emit).toHaveBeenCalledTimes(1)
    const [effect, payload] = fake.emit.mock.calls[0] as [string, { message: string }]
    expect(effect).toBe('activity:log')
    expect(payload.message).toContain('no round 9')
    expect(payload.message).toContain('opened round 3 ("Three")')
    expect(payload.message).not.toContain('\n')
  })

  it('mutes with M and the mute button, and keeps the choice for the session', () => {
    const first = open()
    const muteButton = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.bb-mute')!
    expect(muteButton().getAttribute('aria-pressed')).toBe('false')
    press(M)
    expect(first.sound.muted).toBe(true)
    expect(muteButton().getAttribute('aria-pressed')).toBe('true')
    first.overlay.unmount()
    const second = open()
    expect(second.sound.muted).toBe(true)
    expect(muteButton().getAttribute('aria-pressed')).toBe('true')
    muteButton().click()
    expect(second.sound.muted).toBe(false)
    expect(muteButton().getAttribute('aria-pressed')).toBe('false')
  })

  it('closes on Escape and on the close button, leaving the unmount to its owner', () => {
    const { overlay } = open()
    const escape = key('keydown', { key: 'Escape', code: 'Escape' })
    expect(escape.defaultPrevented).toBe(true)
    expect(closes).toBe(1)
    expect(overlay.isMounted()).toBe(true)
    document.querySelector<HTMLButtonElement>('.bb-close')!.click()
    expect(closes).toBe(2)
  })

  it('unlocks the sound on the first key, click or touch', () => {
    const { sound } = open()
    expect(sound.unlocks).toBe(0)
    key('keydown', { key: 'a', code: 'KeyA' })
    expect(sound.unlocks).toBe(1)
    document.querySelector('.bb-overlay')!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }))
    expect(sound.unlocks).toBe(2)
  })
})

describe('the keyboard while the game is open', () => {
  it('reaches nothing beneath, and keeps the page from scrolling or tabbing away', () => {
    open()
    const heard: string[] = []
    const listen = (event: KeyboardEvent): void => { heard.push(event.key) }
    window.addEventListener('keydown', listen)
    document.addEventListener('keydown', listen)
    try {
      const arrow = key('keydown', { key: 'ArrowDown', code: 'ArrowDown' }, document.body)
      // A key the game has no use for (the slash is the range key since BUILD3 §1.150).
      const slash = key('keydown', { key: 'q', code: 'KeyQ' }, document.body)
      expect(heard).toEqual([])
      expect(arrow.defaultPrevented).toBe(true)
      expect(slash.defaultPrevented).toBe(false)
      // Browser shortcuts keep what the browser does with them, and reach nothing beneath either.
      const reload = key('keydown', { key: 'r', code: 'KeyR', ctrlKey: true }, document.body)
      const paste = key('keydown', { key: 'v', code: 'KeyV', ctrlKey: true }, document.body)
      const alt = key('keydown', { key: 'Alt', code: 'AltLeft', altKey: true }, document.body)
      const meta = key('keydown', { key: 'z', code: 'KeyZ', metaKey: true }, document.body)
      expect(heard).toEqual([])
      for (const shortcut of [reload, paste, alt, meta]) expect(shortcut.defaultPrevented).toBe(false)
      // Tab opens the options rather than walking into the hive.
      const tab = key('keydown', { key: 'Tab', code: 'Tab' }, document.body)
      expect(tab.defaultPrevented).toBe(true)
      expect(heard).toEqual([])
    } finally {
      window.removeEventListener('keydown', listen)
      document.removeEventListener('keydown', listen)
    }
  })

  it('leaves no hive listener holding a modifier it saw go down and never saw come up', () => {
    // As the hive's power key, wand and drop-into listeners track Ctrl.
    let held = false
    const down = (event: KeyboardEvent): void => { if (event.key === 'Control') held = true }
    const up = (event: KeyboardEvent): void => { if (event.key === 'Control') held = false }
    window.addEventListener('keydown', down)
    document.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    document.addEventListener('keyup', up)
    try {
      const { game } = open()
      press(ENTER)
      key('keydown', { key: 'Control', code: 'ControlLeft', ctrlKey: true }, document.body)
      key('keyup', { key: 'Control', code: 'ControlLeft' }, document.body)
      expect(held).toBe(false)
      // Nor does a Ctrl+arrow move the bee.
      key('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', ctrlKey: true }, document.body)
      frame(20)
      expect(game.steps.at(-1)![0].left).toBe(false)
    } finally {
      window.removeEventListener('keydown', down)
      document.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      document.removeEventListener('keyup', up)
    }
  })

  it('keeps Space from scrolling the page, even in a two-bee game where it is nobody\'s key', () => {
    const { game } = open()
    press(TWO)
    expect(key('keydown', SPACE).defaultPrevented).toBe(true)
    key('keyup', SPACE)
    frame(20)
    expect(game.steps.at(-1)!.some(input => input.blow)).toBe(false)
  })

  it('lets go of every key when the window loses focus', () => {
    const { game } = open()
    press(ENTER)
    key('keydown', { key: 'ArrowLeft', code: 'ArrowLeft' })
    frame(20)
    expect(game.steps.at(-1)![0].left).toBe(true)
    window.dispatchEvent(new Event('blur'))
    frame(20)
    expect(game.steps.at(-1)![0].left).toBe(false)
  })

  it('always lets go of a key, even when a modifier is held as it comes up', () => {
    const { game } = open()
    press(ENTER)
    key('keydown', { key: 'ArrowRight', code: 'ArrowRight' })
    frame(20)
    expect(game.steps.at(-1)![0].right).toBe(true)
    key('keyup', { key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true })
    frame(20)
    expect(game.steps.at(-1)![0].right).toBe(false)
  })
})

describe('running', () => {
  it('hands a held Shift to the bee as run, and only while it is held', () => {
    const { game } = open()
    press(ENTER)
    key('keydown', { key: 'Shift', code: 'ShiftLeft', shiftKey: true })
    key('keydown', { key: 'ArrowRight', code: 'ArrowRight', shiftKey: true })
    frame(20)
    expect(game.steps.at(-1)![0]).toEqual({ left: false, right: true, jump: false, blow: false, run: true })
    key('keyup', { key: 'Shift', code: 'ShiftLeft' })
    frame(20)
    expect(game.steps.at(-1)![0]).toEqual({ left: false, right: true, jump: false, blow: false })
  })
})

describe('the options', () => {
  const TAB = { key: 'Tab', code: 'Tab' }
  const ESCAPE = { key: 'Escape', code: 'Escape' }
  const panel = (): HTMLElement | null => document.querySelector<HTMLElement>('.bb-options')
  const switchOf = (slot: 0 | 1, name: string): HTMLButtonElement =>
    panel()!.querySelector<HTMLButtonElement>(`.bb-options-bee[data-slot="${slot}"] [data-switch="${name}"]`)!
  const focused = (): Element => document.activeElement ?? document.body
  /** The panel's first control: the Easy radio since the difficulty row came first (BUILD3 §1.70). */
  const firstControl = (): Element => panel()!.querySelector('[data-difficulty="easy"]')!

  /** A game under way, with the options opened by Tab. */
  function playing(): Opened {
    const opened = open()
    press(ENTER)
    opened.game.state = 'playing'
    opened.game.playerCount = 1
    return opened
  }

  it('opens on Tab in play, pausing the game, with the focus on its first control', () => {
    const { game, sound } = playing()
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    const tab = key('keydown', TAB)
    expect(tab.defaultPrevented).toBe(true)
    expect(panel()).not.toBeNull()
    expect(focused()).toBe(firstControl())
    // The panel covers the play: no paused card behind it.
    expect(banner().hidden).toBe(true)
    expect(document.querySelector('.bb-pause')!.getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.bb-options-button')!.getAttribute('aria-expanded')).toBe('true')
    expect(stepsDuring(game, () => { frame(50); frame(50) })).toBe(0)
    expect(sound.scenes.at(-1)).toBe('silent')
    // Only one bee in this game.
    expect(document.querySelectorAll('.bb-options-bee')).toHaveLength(1)
  })

  it('opens on the title too, with both bees, and starts no game', () => {
    const { game } = open()
    key('keydown', TAB)
    expect(document.querySelectorAll('.bb-options-bee')).toHaveLength(2)
    expect(game.starts).toEqual([])
  })

  it('closes on P and plays on without catching up, the focus back on the game', () => {
    const { game } = playing()
    key('keydown', TAB)
    key('keyup', TAB, focused())
    const p = key('keydown', P, focused())
    expect(p.defaultPrevented).toBe(true)
    key('keyup', P)
    expect(panel()).toBeNull()
    expect(banner().hidden).toBe(true)
    expect(document.activeElement).toBe(document.querySelector('.bb-overlay'))
    expect(stepsDuring(game, () => frame(400))).toBe(0)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
  })

  it('closes the panel on Escape, never the game, and the next Escape closes the game', () => {
    const { overlay, game } = playing()
    key('keydown', TAB)
    const escape = key('keydown', ESCAPE, focused())
    expect(escape.defaultPrevented).toBe(true)
    expect(panel()).toBeNull()
    expect(closes).toBe(0)
    expect(overlay.isMounted()).toBe(true)
    frame(16)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    key('keydown', ESCAPE)
    expect(closes).toBe(1)
  })

  it('never closes the game on the Escape that closed the panel, held down and repeating', () => {
    const { overlay } = playing()
    key('keydown', TAB)
    key('keyup', TAB, focused())
    key('keydown', ESCAPE, focused())
    expect(panel()).toBeNull()
    for (let i = 0; i < 3; i++) {
      const repeat = key('keydown', { ...ESCAPE, repeat: true })
      // Still the game's key: nothing beneath hears it, nothing scrolls.
      expect(repeat.defaultPrevented).toBe(true)
    }
    expect(closes).toBe(0)
    expect(overlay.isMounted()).toBe(true)
    key('keyup', ESCAPE)
    key('keydown', ESCAPE)
    expect(closes).toBe(1)
  })

  it('closes from its "Play on" button, a pad\'s start, and every other way play goes on', () => {
    const ways: [string, () => void][] = [
      ['"Play on"', () => panel()!.querySelector<HTMLButtonElement>('.bb-options-play')!.click()],
      ['a pad\'s start', () => { pads = [pad([9])]; frame(); pads = [] }],
      ['the pause button', () => document.querySelector<HTMLButtonElement>('.bb-pause')!.click()],
      // The panel covers the canvas: the garden a player can tap is the dimmed one around the card.
      ['a tap around the card', () => {
        panel()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }))
        panel()!.click()
      }],
      // No player reaches the canvas past the panel; a click there still ends the pause, and so the panel.
      ['a click on the canvas', () => document.querySelector('canvas')!.click()],
      ['the options button again', () => document.querySelector<HTMLButtonElement>('.bb-options-button')!.click()],
    ]
    for (const [label, way] of ways) {
      const { overlay, game } = playing()
      key('keydown', TAB)
      expect(panel(), label).not.toBeNull()
      way()
      expect(panel(), label).toBeNull()
      expect(banner().hidden, label).toBe(true)
      frame(16)
      expect(stepsDuring(game, () => frame(50)), label).toBe(3)
      overlay.unmount()
    }
  })

  it('opens from the corner button and from a pad\'s options button, which closes it again', () => {
    const { game } = playing()
    document.querySelector<HTMLButtonElement>('.bb-options-button')!.click()
    expect(panel()).not.toBeNull()
    expect(focused()).toBe(firstControl())
    press(P)
    expect(panel()).toBeNull()
    pads = [pad([8])]
    frame()
    expect(panel()).not.toBeNull()
    expect(stepsDuring(game, () => { pads = [pad([8])]; frame(50) })).toBe(0)
    pads = [pad()]
    frame()
    pads = [pad([8])]
    frame()
    expect(panel()).toBeNull()
  })

  it('takes every key while open: no bee moves, no menu key acts, nothing beneath hears', () => {
    const heard: string[] = []
    const listen = (event: KeyboardEvent): void => { heard.push(`${event.type} ${event.key}`) }
    for (const type of ['keydown', 'keyup'] as const) {
      window.addEventListener(type, listen)
      document.addEventListener(type, listen)
      document.addEventListener(type, listen, true)
    }
    try {
      const { game, sound } = open()
      key('keydown', TAB)
      for (const init of [ENTER, TWO, M, SPACE, UP, { key: 'j', code: 'KeyJ' }, { key: 'Shift', code: 'ShiftLeft' }]) {
        key('keydown', init, focused())
        key('keyup', init, focused())
      }
      expect(game.starts).toEqual([])
      expect(sound.muted).toBe(false)
      expect(heard).toEqual([])
      // Closed, nothing pressed while it was open reaches a bee.
      press(P)
      press(ENTER)
      game.state = 'playing'
      frame(16)
      frame(50)
      expect(game.steps.slice(-3).every(([input]) => !input.jump && !input.blow && !input.run)).toBe(true)
    } finally {
      for (const type of ['keydown', 'keyup'] as const) {
        window.removeEventListener(type, listen)
        document.removeEventListener(type, listen)
        document.removeEventListener(type, listen, true)
      }
    }
  })

  it('leaves Space and Enter on a switch to the browser, which presses it, down and up', () => {
    open()
    key('keydown', TAB)
    switchOf(0, 'high-jump').focus()
    const at = focused()
    for (const init of [SPACE, ENTER]) {
      expect(key('keydown', init, at).defaultPrevented, init.key).toBe(false)
      expect(key('keyup', init, at).defaultPrevented, init.key).toBe(false)
    }
    // A key aimed elsewhere while the panel is open does nothing at all.
    expect(key('keydown', SPACE, document.body).defaultPrevented).toBe(true)
  })

  it('walks the focus round inside the panel with Tab and Shift+Tab, never out into the hive', () => {
    open()
    key('keydown', TAB)
    const tab = key('keydown', TAB, focused())
    expect(tab.defaultPrevented).toBe(true)
    expect(focused()).toBe(panel()!.querySelector('[data-difficulty="normal"]'))
    key('keydown', { ...TAB, shiftKey: true }, focused())
    key('keydown', { ...TAB, shiftKey: true }, focused())
    expect(focused()).toBe(panel()!.querySelector('.bb-options-play'))
    key('keydown', TAB, focused())
    expect(focused()).toBe(firstControl())
    expect(panel()).not.toBeNull()
  })

  it('sets the game\'s own options, kept through a new game in the same mount', async () => {
    const { game } = await openSettled()
    key('keydown', TAB)
    switchOf(1, 'wings').click()
    expect(game.beeSettings(1).switches['wings']).toBe(false)
    switchOf(0, 'mint').click()
    press(P)
    press(TWO)
    expect(game.starts).toEqual([[2, 0]])
    key('keydown', TAB)
    expect(switchOf(1, 'wings').getAttribute('aria-checked')).toBe('false')
    expect(switchOf(0, 'mint').getAttribute('aria-checked')).toBe('false')
  })

  it('stays open and paused while the tab is hidden and when it comes back', () => {
    const { game } = playing()
    key('keydown', TAB)
    setVisibility('hidden')
    setVisibility('visible')
    expect(panel()).not.toBeNull()
    expect(stepsDuring(game, () => { frame(50); frame(50) })).toBe(0)
  })

  it('lets the panel scroll under the wheel, while nothing beneath hears it', () => {
    const heard: string[] = []
    const listen = (): void => { heard.push('wheel') }
    window.addEventListener('wheel', listen)
    document.addEventListener('wheel', listen)
    try {
      open()
      key('keydown', TAB)
      const over = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
      panel()!.querySelector('.bb-options-card')!.dispatchEvent(over)
      expect(over.defaultPrevented).toBe(false)
      const corner = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true })
      document.querySelector('.bb-pause')!.dispatchEvent(corner)
      expect(corner.defaultPrevented).toBe(true)
      expect(heard).toEqual([])
    } finally {
      window.removeEventListener('wheel', listen)
      document.removeEventListener('wheel', listen)
    }
  })

  it('goes with the game when it closes, and a new mount starts without it', () => {
    const { overlay } = playing()
    key('keydown', TAB)
    overlay.unmount()
    expect(panel()).toBeNull()
    overlay.mount()
    frame(16)
    expect(panel()).toBeNull()
    key('keydown', TAB)
    expect(panel()).not.toBeNull()
  })

  it('reports a panel that cannot be built once, and plays on', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { game } = playing()
    ;(game as unknown as { beeSettings: unknown }).beeSettings = undefined
    key('keydown', TAB)
    expect(panel()).toBeNull()
    expect(error).toHaveBeenCalledTimes(1)
    expect(banner().hidden).toBe(true)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
  })
})

describe('dragging onto the game', () => {
  const DRAGS = ['dragenter', 'dragover', 'dragleave', 'drop'] as const

  function drag(type: string, target: EventTarget, dataTransfer?: { dropEffect: string }): Event {
    const event = new Event(type, { bubbles: true, cancelable: true })
    if (dataTransfer) Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
    target.dispatchEvent(event)
    return event
  }

  it('lets no file, picture or link dropped on the game reach the hive or open in the browser; a text field keeps its drop', () => {
    // As the hive's file, picture and link drop handlers listen: on the document.
    const heard: string[] = []
    const listen = (event: Event): void => { heard.push(event.type) }
    for (const type of DRAGS) {
      document.addEventListener(type, listen)
      document.addEventListener(type, listen, true)
    }
    const field = document.createElement('textarea')
    try {
      const { overlay } = open()
      const canvas = document.querySelector('.bb-canvas')!
      for (const type of ['dragenter', 'dragover', 'drop']) expect(drag(type, canvas).defaultPrevented, type).toBe(true)
      expect(drag('dragleave', canvas).defaultPrevented).toBe(false)
      expect(heard).toEqual([])

      document.body.appendChild(field)
      expect(drag('drop', field).defaultPrevented).toBe(false)
      expect(heard).toEqual(['drop', 'drop'])

      // Closed, a drop is the hive's again.
      heard.length = 0
      overlay.unmount()
      drag('drop', document.body)
      expect(heard).toEqual(['drop', 'drop'])
    } finally {
      field.remove()
      for (const type of DRAGS) {
        document.removeEventListener(type, listen)
        document.removeEventListener(type, listen, true)
      }
    }
  })

  it('shows a drag over the game that it will not take', () => {
    open()
    const transfer = { dropEffect: 'copy' }
    drag('dragover', document.querySelector('.bb-canvas')!, transfer)
    expect(transfer.dropEffect).toBe('none')
  })
})

describe('the clipboard while the game is open', () => {
  function paste(target: EventTarget): Event {
    const event = new Event('paste', { bubbles: true, cancelable: true })
    target.dispatchEvent(event)
    return event
  }

  it('lets no paste at the game reach the hive, and leaves a text field above it its paste', () => {
    // The hive's paste handler listens on the document, as ImagePasteWorker does.
    const heard: EventTarget[] = []
    const listen = (event: Event): void => { heard.push(event.target!) }
    document.addEventListener('paste', listen)
    document.addEventListener('paste', listen, true)
    const field = document.createElement('input')
    try {
      const { overlay } = open()
      const root = document.querySelector<HTMLElement>('.bb-overlay')!
      expect(document.activeElement).toBe(root)
      const atGame = paste(root)
      expect(heard).toEqual([])
      expect(atGame.defaultPrevented).toBe(true)

      document.body.appendChild(field)
      field.focus()
      const atField = paste(field)
      expect(heard).toEqual([field, field])
      expect(atField.defaultPrevented).toBe(false)

      // Closed, a paste is the hive's again.
      heard.length = 0
      overlay.unmount()
      paste(document.body)
      expect(heard).toEqual([document.body, document.body])
    } finally {
      field.remove()
      document.removeEventListener('paste', listen)
      document.removeEventListener('paste', listen, true)
    }
  })
})

describe('the wheel while the game is open', () => {
  it('moves nothing underneath and never scrolls the page', () => {
    const heard: string[] = []
    const bubble = (event: Event): void => { heard.push(`bubble at ${(event.currentTarget as Node).nodeName}`) }
    // As the hive's capture listeners do (the wave and recents views): a wheel over a marked surface is not theirs.
    const capture = (event: Event): void => {
      if (!(event.target as Element).closest('[data-consumes-wheel]')) heard.push('capture')
    }
    window.addEventListener('wheel', bubble)
    document.addEventListener('wheel', bubble)
    window.addEventListener('wheel', capture, true)
    try {
      open()
      for (const target of [document.querySelector('.bb-canvas')!, document.querySelector('.bb-pause')!]) {
        const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true })
        target.dispatchEvent(wheel)
        expect(wheel.defaultPrevented).toBe(true)
      }
      expect(heard).toEqual([])
    } finally {
      window.removeEventListener('wheel', bubble)
      document.removeEventListener('wheel', bubble)
      window.removeEventListener('wheel', capture, true)
    }
  })
})

describe('rounds from the hive', () => {
  it('plays them when they arrive, without waiting for them', async () => {
    let arrive!: (value: unknown) => void
    fake.readAuthoredRounds.mockReturnValue(new Promise(resolve => { arrive = resolve }))
    const { game } = open()
    press(ENTER)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
    const rounds = [{ id: 'hive-1' }, { id: 'hive-2' }]
    arrive({ rounds, problems: [] })
    await settle()
    expect(game.used).toEqual([rounds])
    expect(fake.emit).not.toHaveBeenCalled()
  })

  it('reports skipped tiles in one line of the activity log', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const rounds = [{ id: 'hive-1' }]
    fake.readAuthoredRounds.mockResolvedValue({
      rounds,
      problems: ['meadow-9: the top row must be open air between the walls', 'meadow-9: a normal round holds 1 to 10 pests, not 0'],
    })
    const { game } = open()
    await settle()
    expect(game.used).toEqual([rounds])
    expect(fake.emit).toHaveBeenCalledTimes(1)
    const [effect, payload] = fake.emit.mock.calls[0] as [string, { message: string; icon: string }]
    expect(effect).toBe('activity:log')
    expect(payload.icon).toBe('🫧')
    expect(payload.message).toContain('meadow-9: the top row must be open air between the walls')
    expect(payload.message).toContain('1 more problem')
    expect(payload.message).not.toContain('\n')
  })

  it('keeps the campaign when there is nothing to read, when the read fails, or when the game has closed', async () => {
    fake.readAuthoredRounds.mockRejectedValue(new Error('no hive'))
    const failed = open()
    fake.readAuthoredRounds.mockResolvedValue({ rounds: [], problems: [] })
    const empty = open()
    let arrive!: (value: unknown) => void
    fake.readAuthoredRounds.mockReturnValue(new Promise(resolve => { arrive = resolve }))
    const late = open()
    late.overlay.unmount()
    arrive({ rounds: [{ id: 'hive-1' }], problems: ['hive-2: bad'] })
    await settle()
    for (const { game } of [failed, empty, late]) expect(game.used).toEqual([])
    expect(fake.emit).not.toHaveBeenCalled()
  })
})

describe('a game opened at a round, when the hive has its own rounds', () => {
  // The hive's campaign: a bonus room early, so its numbers sit at other places than the shipped ones.
  const HIVE = [
    { id: 'h-one', name: 'Hive One', kind: 'normal' }, { id: 'h-room', name: 'Hive Room', kind: 'bonus' },
    { id: 'h-two', name: 'Hive Two', kind: 'normal' }, { id: 'h-three', name: 'Hive Three', kind: 'normal' },
    { id: 'h-four', name: 'Hive Four', kind: 'boss' },
  ]

  /** Open at a round, with the hive's rounds held back until `arrive`. */
  async function openHeld(startNumber: number): Promise<Opened & { arrive(rounds?: readonly unknown[]): Promise<void> }> {
    let resolve!: (value: unknown) => void
    fake.readAuthoredRounds.mockReturnValueOnce(new Promise(done => { resolve = done }))
    const opened = await openSettled({ startNumber })
    return {
      ...opened,
      async arrive(rounds = HIVE) {
        resolve({ rounds, problems: [] })
        await settle()
      },
    }
  }

  /** The name of the round the game is playing. */
  const playing = (game: FakeGame): string => (game.rounds[game.roundIndex] as { name: string }).name

  it('starts the hive\'s round of that number once it arrives, if nobody has pressed anything', async () => {
    // Rounds of the hive's own: the game holds them for this start, the round in play not being among them.
    const own = await openHeld(2)
    expect(own.game.starts).toEqual([[1, 1]])
    frame(50)
    await own.arrive()
    expect(own.game.used).toEqual([HIVE])
    expect(own.game.starts).toEqual([[1, 1], [1, 2]])
    expect(playing(own.game)).toBe('Hive Two')
    own.overlay.unmount()

    // The shipped rounds edited in the hive, a round put in before round 2: taken at once.
    const edited = [fake.campaign[0], { id: 'new', name: 'New', kind: 'normal' }, ...fake.campaign.slice(1)]
    const taken = await openHeld(2)
    await taken.arrive(edited)
    expect(taken.game.starts).toEqual([[1, 1], [1, 1]])
    expect(playing(taken.game)).toBe('New')
    expect(fake.emit).not.toHaveBeenCalled()
  })

  it('counts a held key repeating in as no press', async () => {
    const { game, arrive } = await openHeld(3)
    key('keydown', { key: 'ArrowRight', code: 'ArrowRight', repeat: true })
    frame(50)
    await arrive()
    expect(game.starts).toEqual([[1, 3], [1, 3]])
  })

  it('leaves the game alone once a key, a pad, a touch or a tap has been pressed, or the intro is over', async () => {
    const touch = (): void => {
      const button = document.querySelector('.bb-touch [data-control]')!
      button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 }))
      button.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }))
    }
    const presses: [string, () => void][] = [
      ['a bee\'s key', () => press(UP)],
      ['a key that is not the game\'s', () => press({ key: 'q', code: 'KeyQ' })],
      ['mute', () => press(M)],
      ['a pad\'s button', () => { pads = [pad([0])]; frame(); pads = [] }],
      ['a touch button', touch],
      ['a tap on the garden', () => document.querySelector('canvas')!.click()],
      ['the intro running out', () => { fake.Game.made.at(-1)!.state = 'playing' }],
      ['the next round\'s intro', () => {
        const game = fake.Game.made.at(-1)!
        game.roundIndex = 2
        game.state = 'intro'
      }],
    ]
    for (const [label, run] of presses) {
      const { overlay, game, arrive } = await openHeld(2)
      run()
      await arrive()
      expect(game.used, label).toEqual([HIVE])
      expect(game.starts.filter(([, round]) => round === 2), label).toEqual([])
      overlay.unmount()
    }
  })

  it('past the hive\'s last round, opens that one, with one more line only when it differs', async () => {
    const fewer = await openHeld(9)
    await fewer.arrive(HIVE.slice(0, 3))
    expect(fewer.game.starts).toEqual([[1, 3], [1, 2]])
    expect(playing(fewer.game)).toBe('Hive Two')
    const lines = fake.emit.mock.calls.map(([, payload]) => (payload as { message: string }).message)
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain('opened round 2 ("Hive Two")')
    fewer.overlay.unmount()

    fake.emit.mockClear()
    const same = await openHeld(9)
    await same.arrive(fake.campaign.map(round => ({ ...round })))
    expect(same.game.starts).toEqual([[1, 3], [1, 3]])
    expect(fake.emit).toHaveBeenCalledTimes(1)
  })

  it('opens a round the shipped campaign lacks once the hive brings it, correcting the line it gave', async () => {
    const { game, arrive } = await openHeld(4)
    expect(game.starts).toEqual([[1, 3]])
    await arrive()
    expect(game.starts).toEqual([[1, 3], [1, 4]])
    expect(playing(game)).toBe('Hive Four')
    const lines = fake.emit.mock.calls.map(([, payload]) => (payload as { message: string }).message)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('opened round 3 ("Three")')
    expect(lines[1]).toContain('opened round 4 ("Hive Four")')
  })
})

describe('the parts and the jar', () => {
  it('remembers a press made before the parts and the jar have settled, and starts the run once both have', async () => {
    let fill!: (honey: number) => void
    fake.loadHoney.mockReturnValueOnce(new Promise<number>(done => { fill = done }))
    const { game } = open()
    press(ENTER)
    press(TWO)
    await settle()
    expect(game.starts).toEqual([])
    fill(4)
    await settle()
    // The latest press wins, once.
    expect(game.starts).toEqual([[2, 0]])
    expect(game.runs.at(-1)).toMatchObject({ honey: 4 })
  })

  it('opens at a round only once the parts are composed', async () => {
    let compose!: (catalog: unknown) => void
    fake.composeParts.mockReturnValueOnce(new Promise(done => { compose = done }))
    const { game } = open({ startNumber: 2 })
    await settle()
    expect(game.starts).toEqual([])
    compose({ rows: [], refused: [] })
    await settle()
    expect(game.starts).toEqual([[1, 1]])
  })

  it('starts every run with a fresh seed, the jar\'s honey and the composed plan', async () => {
    const plan = { worlds: [], roaming: [], items: [] }
    fake.loadHoney.mockResolvedValueOnce(12)
    fake.planCampaign.mockReturnValueOnce({ plan, items: [], notes: [] })
    const { game } = await openSettled()
    expect(fake.composeParts).toHaveBeenCalledTimes(1)
    press(ENTER)
    game.state = 'ready'
    press(ENTER)
    const runs = game.runs as { seed: number; honey: number; plan: unknown }[]
    expect(runs).toHaveLength(2)
    for (const run of runs) {
      expect(run.honey).toBe(12)
      expect(run.plan).toBe(plan)
      expect(Number.isInteger(run.seed) && run.seed >= 0 && run.seed < 2 ** 32).toBe(true)
    }
    const seeds = new Set<number>()
    for (let i = 0; i < 8; i++) {
      game.state = 'ready'
      press(ENTER)
      seeds.add((game.runs.at(-1) as { seed: number }).seed)
    }
    expect(seeds.size).toBeGreaterThan(1)
  })

  it('starts with no plan and an empty jar when the parts or the jar fail', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    fake.composeParts.mockRejectedValueOnce(new Error('no parts'))
    fake.loadHoney.mockRejectedValueOnce(new Error('no store'))
    const { game } = await openSettled()
    press(ENTER)
    expect(game.starts).toEqual([[1, 0]])
    expect(game.runs.at(-1)).toMatchObject({ honey: 0, plan: null })
    expect(warn).toHaveBeenCalled()
  })

  // Re-pinned (BUILD3 §1.5, two lists): the hive's rounds always reach the
  // game as its flat list; a composed plan still plays in their place.
  it('hands the game the hive\'s rounds always, and a composed plan plays in their place', async () => {
    const hive = [{ id: 'h-one', name: 'Hive One', kind: 'normal' }]
    fake.readAuthoredRounds.mockResolvedValueOnce({ rounds: hive, problems: [] })
    const plan = { worlds: [], roaming: [], items: [] }
    fake.planCampaign.mockReturnValueOnce({ plan, items: [], notes: [] })
    const planned = await openSettled()
    expect(planned.game.used).toEqual([hive])
    press(ENTER)
    expect(planned.game.runs.at(-1)).toMatchObject({ plan })
    planned.overlay.unmount()

    fake.readAuthoredRounds.mockResolvedValueOnce({ rounds: hive, problems: [] })
    const flat = await openSettled()
    expect(flat.game.used).toEqual([hive])
  })
})

describe('the hive\'s keymap', () => {
  const holds = (): unknown[][] => fake.emitTransient.mock.calls.filter(([effect]) => effect === 'keymap:hold' || effect === 'keymap:release')

  it('is held before the game listens for a key, and let go on close, once each', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const { overlay } = open()
    overlay.mount()
    expect(holds()).toEqual([['keymap:hold', { reason: 'bubblebee' }]])
    const keydown = add.mock.calls.findIndex(([type]) => type === 'keydown')
    expect(fake.emitTransient.mock.invocationCallOrder[0]).toBeLessThan(add.mock.invocationCallOrder[keydown])
    overlay.unmount()
    overlay.unmount()
    expect(holds()).toEqual([['keymap:hold', { reason: 'bubblebee' }], ['keymap:release', { reason: 'bubblebee' }]])
  })

  it('is let go once, too, when the game could not start', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fake.Game.failNext = 'bubble engine: BubbleGame is not built yet'
    const overlay = new BubbleOverlay(() => { closes++ })
    overlays.push(overlay)
    overlay.mount()
    expect(holds()).toEqual([['keymap:hold', { reason: 'bubblebee' }]])
    overlay.unmount()
    overlay.unmount()
    expect(holds()).toEqual([['keymap:hold', { reason: 'bubblebee' }], ['keymap:release', { reason: 'bubblebee' }]])
  })

  it('acts on none of the game\'s keys while the game is up, though it hears them first', () => {
    // As at boot: the keymap's window listener is there before the game's.
    const add = vi.spyOn(window, 'addEventListener')
    new KeyMapService()
    const [, keymapListener] = add.mock.calls.find(([type]) => type === 'keydown')!
    add.mockRestore()
    const invoked = (): unknown[] => fake.emitTransient.mock.calls
      .filter(([effect]) => effect === 'keymap:invoke')
      .map(([, payload]) => (payload as { cmd: string }).cmd)
    try {
      const { overlay } = open()
      for (const init of [
        { key: 'a', code: 'KeyA' }, { key: 'd', code: 'KeyD' }, P, UP, SPACE, { key: '/', code: 'Slash' },
        { key: 'Backspace', code: 'Backspace' }, { key: 'Escape', code: 'Escape' },
      ]) press(init)
      expect(invoked()).toEqual([])
      overlay.unmount()
      // Closed, the keymap is the hive's again.
      press({ key: '/', code: 'Slash' })
      expect(invoked()).toEqual(['ui.shortcutSheet'])
    } finally {
      window.removeEventListener('keydown', keymapListener as EventListener, { capture: true })
    }
  })
})

describe('the best score', () => {
  it('draws the best kept, then the best being made', async () => {
    fake.loadBestScore.mockResolvedValue(5000)
    const { game, renderer } = open()
    await settle()
    frame()
    expect(renderer.draws.at(-1)!.best).toBe(5000)
    game.players = [{ score: 6200 }]
    frame()
    expect(renderer.draws.at(-1)!.best).toBe(6200)
    expect(fake.saveBestScore).not.toHaveBeenCalled()
  })

  it('saves a risen best at a game over, at the ending and on closing, never every frame', async () => {
    const { overlay, game } = open()
    await settle()
    game.players = [{ score: 3000 }]
    for (let i = 0; i < 10; i++) frame()
    expect(fake.saveBestScore).not.toHaveBeenCalled()
    game.events.push({ type: 'game-over' })
    frame()
    for (let i = 0; i < 5; i++) frame()
    game.events.push({ type: 'game-over' })
    frame()
    expect(fake.saveBestScore.mock.calls).toEqual([[3000, 'normal']])
    game.players = [{ score: 4500 }]
    game.events.push({ type: 'ending', lap: 1 })
    frame()
    game.players = [{ score: 4800 }, { score: 4700 }]
    overlay.unmount()
    expect(fake.saveBestScore.mock.calls).toEqual([[3000, 'normal'], [4500, 'normal'], [4800, 'normal']])
  })

  it('does not save a best that has not beaten the one kept', async () => {
    fake.loadBestScore.mockResolvedValue(9000)
    const { overlay, game } = open()
    await settle()
    game.players = [{ score: 8000 }]
    game.events.push({ type: 'game-over' })
    frame()
    overlay.unmount()
    expect(fake.saveBestScore).not.toHaveBeenCalled()
  })

  it('saves when the tab is hidden, in case it never comes back', () => {
    const { game } = open()
    game.players = [{ score: 1200 }]
    setVisibility('hidden')
    expect(fake.saveBestScore.mock.calls).toEqual([[1200, 'normal']])
  })
})

describe('mounting and unmounting', () => {
  it('leave no listener, frame or node behind, and tolerate being done twice', () => {
    const observed: Element[] = []
    let disconnected = 0
    vi.stubGlobal('ResizeObserver', class {
      observe(target: Element): void { observed.push(target) }
      unobserve(): void {}
      disconnect(): void { disconnected++ }
    })
    const spies = [window, document].map(target => ({
      add: vi.spyOn(target, 'addEventListener'),
      remove: vi.spyOn(target, 'removeEventListener'),
    }))
    const nodesBefore = document.body.childElementCount
    const headBefore = document.head.childElementCount

    const { overlay, renderer, sound } = open()
    overlay.mount()
    expect(document.querySelectorAll('.bb-overlay')).toHaveLength(1)
    expect(fake.Game.made).toHaveLength(1)
    expect(overlay.isMounted()).toBe(true)
    overlay.unmount()
    overlay.unmount()

    expect(overlay.isMounted()).toBe(false)
    expect(document.body.childElementCount).toBe(nodesBefore)
    expect(document.head.childElementCount).toBe(headBefore)
    expect(document.querySelector('.bb-overlay')).toBeNull()
    expect(frames.size).toBe(0)
    expect(renderer.disposed).toBe(true)
    expect(sound.disposed).toBe(true)
    expect(observed).toHaveLength(1)
    expect(disconnected).toBe(1)

    const capture = (options: unknown): boolean =>
      typeof options === 'boolean' ? options : !!(options as EventListenerOptions | undefined)?.capture
    for (const { add, remove } of spies) {
      expect(add.mock.calls.length).toBeGreaterThan(0)
      for (const [type, listener, options] of add.mock.calls) {
        const undone = remove.mock.calls.some(([t, l, o]) => t === type && l === listener && capture(o) === capture(options))
        expect(undone, `${String(type)} listener removed`).toBe(true)
      }
    }
  })

  it('listens to nothing once unmounted', () => {
    const { overlay, game, sound } = open()
    overlay.unmount()
    press(ENTER)
    window.dispatchEvent(new Event('resize'))
    setVisibility('hidden')
    expect(game.starts).toEqual([])
    expect(sound.unlocks).toBe(0)
    expect(closes).toBe(0)
  })

  it('opens again after closing, with a fresh game', () => {
    const { overlay } = open()
    overlay.unmount()
    overlay.mount()
    frame(16)
    const game = fake.Game.made.at(-1)!
    expect(fake.Game.made).toHaveLength(2)
    expect(stepsDuring(game, () => frame(50))).toBe(3)
  })

  it('fits the art to the window, and follows resizes and pixel ratio changes', () => {
    const { renderer } = open()
    expect(renderer.resized.at(-1)).toEqual([window.innerWidth, window.innerHeight, 1])
    vi.stubGlobal('innerWidth', 800)
    vi.stubGlobal('innerHeight', 600)
    const draws = renderer.draws.length
    window.dispatchEvent(new Event('resize'))
    expect(renderer.resized.at(-1)).toEqual([800, 600, 1])
    // Resizing clears the canvas, so it is painted again at once.
    expect(renderer.draws.length).toBe(draws + 1)
    vi.stubGlobal('devicePixelRatio', 2)
    frame()
    expect(renderer.resized.at(-1)).toEqual([800, 600, 2])
  })

  it('says why when the game cannot start, and still closes cleanly', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fake.Game.failNext = 'bubble engine: BubbleGame is not built yet'
    const overlay = new BubbleOverlay(() => { closes++ })
    overlays.push(overlay)
    overlay.mount()
    expect(overlay.isMounted()).toBe(true)
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('not built yet')
    expect(frames.size).toBe(0)
    key('keydown', { key: 'Escape', code: 'Escape' })
    expect(closes).toBe(1)
    overlay.unmount()
    expect(document.querySelector('.bb-overlay')).toBeNull()
  })
})

describe('the difficulty', () => {
  const RIGHT = { key: 'ArrowRight', code: 'ArrowRight' }
  const LEFT = { key: 'ArrowLeft', code: 'ArrowLeft' }
  const canvas = (): HTMLCanvasElement => document.querySelector<HTMLCanvasElement>('.bb-canvas')!
  const click = (x = 100, y = 200): void => { canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })) }

  it('steps right and left on the title, never wrapping, and keeps each level chosen', async () => {
    const { game } = await openSettled()
    press(RIGHT)
    frame()
    expect(game.difficulty).toBe('hard')
    expect(fake.keepDifficulty).toHaveBeenLastCalledWith('hard')
    for (let i = 0; i < 4; i++) { press(RIGHT); frame() }
    expect(game.difficulty).toBe('extreme')
    // The opening chooses the kept level (Normal here); a press at the end
    // chooses Extreme again (a gesture, §1.78), never wrapping.
    expect(game.chosen.filter(level => level !== 'normal')).toEqual(['hard', 'extreme', 'extreme', 'extreme', 'extreme'])
    for (let i = 0; i < 5; i++) { press(LEFT); frame() }
    expect(game.difficulty).toBe('easy')
    expect(game.starts).toEqual([])
  })

  it('steps on a finished game over too, and never in play or a counting game over', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'playing'
    press(RIGHT)
    frame()
    expect(game.difficulty).toBe('normal')
    game.state = 'gameover'
    game.continueTime = 5
    press(RIGHT)
    frame()
    expect(game.difficulty).toBe('normal')
    game.continueTime = 0
    // A frame sees the countdown over and lets the presses step the level.
    frame()
    press(RIGHT)
    frame()
    expect(game.difficulty).toBe('hard')
    expect(game.state).toBe('ready')
  })

  it('chooses the level tapped on the title\'s row without starting; beside the row does nothing; elsewhere starts', async () => {
    const { game } = await openSettled()
    fake.difficultyAt.mockReturnValueOnce('extreme')
    click()
    expect(game.difficulty).toBe('extreme')
    expect(fake.keepDifficulty).toHaveBeenLastCalledWith('extreme')
    expect(game.starts).toEqual([])
    fake.inDifficultyBand.mockReturnValueOnce(true)
    click()
    expect(game.starts).toEqual([])
    click()
    expect(game.starts).toEqual([[1, 0]])
    expect(game.runs.at(-1)).toMatchObject({ difficulty: 'extreme' })
  })

  it('holds Hard\'s countdown: with no continues left no press ends it early', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'gameover'
    game.continueTime = 4
    game.continuesLeft = 0
    for (const init of [ENTER, SPACE, TWO]) press(init)
    click()
    expect(game.continues).toBe(0)
    expect(game.starts).toHaveLength(1)
    game.continueTime = 0
    press(ENTER)
    expect(game.starts).toHaveLength(2)
  })

  it('opens on the level kept from last time', () => {
    fake.chosenDifficulty.mockReturnValue('hard')
    fake.difficultySettled.mockReturnValue(new Promise(() => undefined))
    const { game } = open()
    expect(game.difficulty).toBe('hard')
    expect(fake.keepDifficulty).not.toHaveBeenCalled()
  })

  it('applies a kept level read late, unless a level was chosen or a game started since', async () => {
    let answer = (_level: string): void => undefined
    fake.difficultySettled.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    const late = await openSettled()
    answer('extreme')
    await settle()
    expect(late.game.difficulty).toBe('extreme')
    late.overlay.unmount()

    const chose = await openSettled()
    press(LEFT)
    frame()
    answer('extreme')
    await settle()
    expect(chose.game.difficulty).toBe('easy')
    chose.overlay.unmount()

    const started = await openSettled()
    press(ENTER)
    started.game.state = 'ready'
    answer('extreme')
    await settle()
    expect(started.game.difficulty).toBe('normal')
  })

  it('keeps the shown Normal tapped before a late answer, and the late answer does not change it (XE#4)', async () => {
    let answer = (_level: string): void => undefined
    fake.difficultySettled.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    const { game } = await openSettled()
    fake.difficultyAt.mockReturnValueOnce('normal')
    click()
    expect(fake.keepDifficulty).toHaveBeenLastCalledWith('normal')
    answer('extreme')
    await settle()
    expect(game.difficulty).toBe('normal')
    expect(game.starts).toEqual([])
  })

  it('starts once the parts and the jar settle, though the kept level never answers (XE#6)', async () => {
    fake.difficultySettled.mockReturnValue(new Promise(() => undefined))
    const { game } = open()
    press(ENTER)
    await settle()
    expect(game.starts).toHaveLength(1)
  })

  it('ignores a stale mount\'s late answer', async () => {
    const answers: ((level: string) => void)[] = []
    fake.difficultySettled.mockImplementation(() => new Promise(resolve => { answers.push(resolve) }))
    const { overlay } = await openSettled()
    overlay.unmount()
    overlay.mount()
    frame(16)
    await settle()
    const game = fake.Game.made.at(-1)!
    answers[0]('extreme')
    await settle()
    expect(game.difficulty).toBe('normal')
  })

  it('takes a press at an end as a gesture: it keeps the level, and a late answer is then ignored (§1.78)', async () => {
    let answer = (_level: string): void => undefined
    fake.chosenDifficulty.mockReturnValue('extreme')
    fake.difficultySettled.mockImplementation(() => new Promise(resolve => { answer = resolve }))
    const { game } = await openSettled()
    expect(game.difficulty).toBe('extreme')
    press(RIGHT)
    frame()
    expect(fake.keepDifficulty).toHaveBeenLastCalledWith('extreme')
    answer('easy')
    await settle()
    expect(game.difficulty).toBe('extreme')
  })

  it('keeps a radio\'s level from the options, the checked one included', async () => {
    const { game } = await openSettled()
    press({ key: 'Tab', code: 'Tab' })
    document.querySelector<HTMLButtonElement>('[data-difficulty="normal"]')!.click()
    expect(fake.keepDifficulty).toHaveBeenLastCalledWith('normal')
    document.querySelector<HTMLButtonElement>('[data-difficulty="hard"]')!.click()
    expect(game.difficulty).toBe('hard')
    expect(document.querySelector('[data-difficulty="hard"]')!.getAttribute('aria-checked')).toBe('true')
  })

  it('redraws the radios when the level changes under the open panel', async () => {
    const { game } = await openSettled()
    press({ key: 'Tab', code: 'Tab' })
    game.difficulty = 'easy'
    frame()
    expect(document.querySelector('[data-difficulty="easy"]')!.getAttribute('aria-checked')).toBe('true')
  })
})

describe('the best for each level', () => {
  it('reads all four, draws the chosen level\'s on the title and the run\'s in play, and saves under it', async () => {
    fake.loadBestScore.mockImplementation(async (level: string) => ({ easy: 100, normal: 200, hard: 300, extreme: 400 })[level] ?? 0)
    const { overlay, game, renderer } = await openSettled()
    expect(fake.loadBestScore.mock.calls.map(([level]) => level)).toEqual(['easy', 'normal', 'hard', 'extreme'])
    frame()
    expect(renderer.draws.at(-1)!.best).toBe(200)
    press({ key: 'ArrowRight', code: 'ArrowRight' })
    frame()
    expect(renderer.draws.at(-1)!.best).toBe(300)
    press(ENTER)
    game.state = 'playing'
    game.players = [{ score: 350 }]
    frame()
    expect(renderer.draws.at(-1)!.best).toBe(350)
    overlay.unmount()
    expect(fake.saveBestScore.mock.calls).toEqual([[350, 'hard']])
  })
})

describe('opening at a round in a plan', () => {
  it('opens round N of the run\'s length, and names a level other than Normal', async () => {
    fake.chosenDifficulty.mockReturnValue('extreme')
    fake.planCampaign.mockReturnValue({ plan: { worlds: [], roaming: [], items: [] }, items: [], notes: [] })
    fake.runLength.mockReturnValue(30)
    const { game } = await openSettled({ startNumber: 5 })
    expect(game.starts).toEqual([[1, 4]])
    expect(fake.emit).toHaveBeenCalledWith('activity:log', { message: 'Bubblebee — round 5, on Extreme (← → on the title changes it)', icon: '🫧' })
  })

  it('says nothing more on Normal, and opens the last round past the end', async () => {
    fake.planCampaign.mockReturnValue({ plan: { worlds: [], roaming: [], items: [] }, items: [], notes: [] })
    fake.runLength.mockReturnValue(30)
    const within = await openSettled({ startNumber: 5 })
    expect(fake.emit).not.toHaveBeenCalled()
    within.overlay.unmount()
    const past = await openSettled({ startNumber: 31 })
    expect(past.game.starts).toEqual([[1, 29]])
    expect(fake.emit).toHaveBeenCalledWith('activity:log', { message: 'Bubblebee has no round 31, so it opened round 30', icon: '🫧' })
  })
})

describe('the jar', () => {
  it('is never written before a run starts on it', async () => {
    fake.loadHoney.mockResolvedValue(40)
    const { overlay } = await openSettled()
    overlay.unmount()
    expect(fake.saveHoney).not.toHaveBeenCalled()
  })

  it('waits for the jar to be read, saying "Gathering parts…", then saves the run\'s honey at the shop\'s close', async () => {
    let read = (_honey: number): void => undefined
    fake.loadHoney.mockImplementation(() => new Promise(resolve => { read = resolve }))
    const { game, overlay } = open()
    press(ENTER)
    expect(game.starts).toEqual([])
    expect(document.querySelector<HTMLElement>('.bb-gathering')!.hidden).toBe(false)
    read(40)
    await settle()
    expect(document.querySelector<HTMLElement>('.bb-gathering')!.hidden).toBe(true)
    expect(game.runs.at(-1)).toMatchObject({ honey: 40 })
    game.honey = 55
    game.events.push({ type: 'shop', phase: 'close' })
    frame()
    expect(fake.saveHoney.mock.calls).toEqual([[55]])
    game.honey = 120000
    overlay.unmount()
    expect(fake.saveHoney.mock.calls).toEqual([[55], [99999]])
  })
})

describe('the charms (§1.191)', () => {
  const charmsRow = (): HTMLElement => document.querySelector<HTMLElement>('.bb-charms')!
  const count = (colour: string): string =>
    charmsRow().querySelector(`.bb-charm-count[data-colour="${colour}"] .bb-charm-number`)!.textContent ?? ''

  it('counts each charm taken by colour and saves the counts with the jar, at its save moments', async () => {
    fake.loadHoney.mockResolvedValue(10)
    fake.loadCharms.mockReturnValue({ coral: 8, saffron: 0, jade: 1, azure: 0, violet: 0 })
    const { game, overlay } = await openSettled()
    press(ENTER)
    game.state = 'playing'
    game.honey = 10
    game.events.push({ type: 'charm', player: 0, colour: 'coral' }, { type: 'charm', player: 1, colour: 'coral' })
    frame()
    game.events.push({ type: 'charm', player: 0, colour: 'violet' }, { type: 'shop', phase: 'close' })
    frame()
    expect(fake.saveHoney.mock.calls).toEqual([[10, { coral: 10, saffron: 0, jade: 1, azure: 0, violet: 1 }]])
    // Nothing new: the next save moment writes nothing.
    game.events.push({ type: 'game-over' })
    frame()
    expect(fake.saveHoney).toHaveBeenCalledTimes(1)
    game.events.push({ type: 'charm', player: 0, colour: 'jade' })
    frame()
    overlay.unmount()
    expect(fake.saveHoney.mock.calls.at(-1)).toEqual([10, { coral: 10, saffron: 0, jade: 2, azure: 0, violet: 1 }])
  })

  it('shows the Charms row on the title once the jar is read, with the counts and the next unlock, and hides it in play', async () => {
    let read = (_honey: number): void => undefined
    fake.loadHoney.mockImplementation(() => new Promise(resolve => { read = resolve }))
    fake.loadCharms.mockReturnValue({ coral: 3, saffron: 2, jade: 0, azure: 1, violet: 0 })
    const { game } = open()
    expect(charmsRow().hidden).toBe(true)
    read(0)
    await settle()
    frame()
    expect(charmsRow().hidden).toBe(false)
    expect(['coral', 'saffron', 'jade', 'azure', 'violet'].map(count)).toEqual(['3', '2', '0', '1', '0'])
    expect(charmsRow().querySelector('.bb-charms-next')!.textContent).toBe('next 3/10')
    press(ENTER)
    game.state = 'playing'
    game.events.push({ type: 'charm', player: 0, colour: 'coral' })
    frame()
    expect(charmsRow().hidden).toBe(true)
    game.state = 'ready'
    frame()
    expect(charmsRow().hidden).toBe(false)
    expect(count('coral')).toBe('4')
  })
})

describe('the flourishes (§1.195)', () => {
  /** The renderer and the game, with the flourish levers their lanes add. */
  function withLevers(opened: Opened): { art: { flourishFlashes?: boolean }; game: { flourishHolds?: boolean } } {
    return { art: opened.renderer as unknown as { flourishFlashes?: boolean }, game: opened.game as unknown as { flourishHolds?: boolean } }
  }

  it('turns the flashes off for No flash, and the flashes and the hold off for Off', () => {
    fake.chosenFlourishes.mockReturnValue('no-flash')
    const opened = open()
    const levers = withLevers(opened)
    levers.art.flourishFlashes = true
    levers.game.flourishHolds = true
    // The levers exist now; the choice reaches them when it changes.
    fake.chosenFlourishes.mockReturnValue('full')
    frame()
    expect(levers.art.flourishFlashes).toBe(true)
    expect(levers.game.flourishHolds).toBe(true)
    fake.chosenFlourishes.mockReturnValue('no-flash')
    frame()
    expect(levers.art.flourishFlashes).toBe(false)
    expect(levers.game.flourishHolds).toBe(true)
    fake.chosenFlourishes.mockReturnValue('off')
    frame()
    expect(levers.art.flourishFlashes).toBe(false)
    expect(levers.game.flourishHolds).toBe(false)
  })

  it('keeps a choice made on the options panel and applies it at once', () => {
    open()
    let kept = 'full'
    fake.chosenFlourishes.mockImplementation(() => kept)
    fake.keepFlourishes.mockImplementation((choice: string) => { kept = choice })
    const renderer = fake.Renderer.made.at(-1)! as unknown as { flourishFlashes?: boolean }
    renderer.flourishFlashes = true
    press({ key: 'Tab', code: 'Tab' })
    const off = document.querySelector<HTMLButtonElement>('.bb-flourish-radio[data-flourishes="off"]')!
    expect(document.querySelector('.bb-flourish-radio[data-flourishes="full"]')!.getAttribute('aria-checked')).toBe('true')
    off.click()
    expect(fake.keepFlourishes).toHaveBeenCalledWith('off')
    expect(off.getAttribute('aria-checked')).toBe('true')
    expect(renderer.flourishFlashes).toBe(false)
  })
})

describe('taps in play', () => {
  const canvas = (): HTMLCanvasElement => document.querySelector<HTMLCanvasElement>('.bb-canvas')!

  it('picks the shop card tapped for the yellow bee, and a tap off the cards does nothing', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'shop'
    game.shop = { offers: [{ item: {}, price: 2, state: ['open', 'open'] }], cursor: [0, 0], ready: [false, false], timeLeft: 10 }
    // Two cards: the offer and Leave, centred in the 512-unit frame.
    const left = (512 - (2 * SHOP_CARD_WIDTH + SHOP_CARD_GAP)) / 2
    const y = SHOP_CARD_TOP + SHOP_CARD_HEIGHT / 2
    canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: left + 5, clientY: y }))
    canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: left + SHOP_CARD_WIDTH + SHOP_CARD_GAP + 5, clientY: y }))
    canvas().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 2, clientY: 2 }))
    expect(game.picks).toEqual([[0, 0], [0, 1]])
    expect(game.starts).toHaveLength(1)
  })

  it('walks the yellow bee toward a press in a maze', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'playing'
    game.world = { maze: {} }
    fake.mazeTapInput.mockReturnValue({ left: false, right: true, jump: false, blow: false })
    canvas().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 132 }))
    expect(fake.mazeTapInput).toHaveBeenCalledWith(game.world, 0, 300, 100)
    frame(1000 / 60)
    expect(game.steps.at(-1)![0].right).toBe(true)
  })

  it('leaves a press outside a maze alone', async () => {
    const { game } = await openSettled()
    press(ENTER)
    game.state = 'playing'
    canvas().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 132 }))
    expect(fake.mazeTapInput).not.toHaveBeenCalled()
  })
})

describe('the range button', () => {
  it('shows the yellow bee\'s stop letter, locked until it holds the reed pipe', async () => {
    const { game } = await openSettled()
    const range = document.querySelector<HTMLElement>('[data-control="range"]')!
    press(ENTER)
    game.state = 'playing'
    const bee = { slot: 0, score: 0, rangeStop: 2, powers: { 'reed-pipe': false }, settings: { switches: { 'reed-pipe': true } } }
    game.players = [bee] as never
    frame()
    expect(range.classList.contains('bb-locked')).toBe(true)
    bee.powers['reed-pipe'] = true
    frame()
    expect(range.classList.contains('bb-locked')).toBe(false)
    expect(range.querySelector('.bb-touch-letter')!.textContent).toBe('L')
  })
})

describe('the parts, composed again', () => {
  it('composes again when a supplier comes or goes, and says new notes once', async () => {
    fake.planCampaign.mockReturnValue({ plan: null, items: [], notes: ['a row was refused'] })
    const { overlay } = await openSettled()
    expect(fake.composeParts).toHaveBeenCalledTimes(1)
    bubbleParts.dispatchEvent(new CustomEvent('change'))
    await settle()
    expect(fake.composeParts).toHaveBeenCalledTimes(2)
    const said = fake.emit.mock.calls.filter(([effect]) => effect === 'activity:log')
    expect(said).toEqual([['activity:log', { message: 'Bubblebee: a row was refused', icon: '🫧' }]])
    overlay.unmount()
    bubbleParts.dispatchEvent(new CustomEvent('change'))
    await settle()
    expect(fake.composeParts).toHaveBeenCalledTimes(2)
  })

  it('shows the plan\'s first round on the title', async () => {
    const definition = { id: 'first' }
    fake.planCampaign.mockReturnValue({ plan: { worlds: [{ fixed: { 1: { sig: 's', definition } } }], roaming: [], items: [] }, items: [], notes: [] })
    const { game } = await openSettled()
    expect(game.titleRounds).toEqual([definition])
  })

  it('plays a typed seed at the next run, once', async () => {
    const { game } = await openSettled()
    press({ key: 'Tab', code: 'Tab' })
    const field = document.querySelector<HTMLInputElement>('.bb-seed-field')!
    field.value = '0000001'
    document.querySelector<HTMLButtonElement>('.bb-seed-play')!.click()
    press(P)
    press(ENTER)
    expect(game.runs.at(-1)).toMatchObject({ seed: 1 })
    game.state = 'ready'
    press(ENTER)
    expect((game.runs.at(-1) as { seed: number }).seed).not.toBe(1)
  })

  it('shows on the title the seed the next run will play, drawn ahead (D3§1.3)', async () => {
    const { game } = await openSettled()
    press({ key: 'Tab', code: 'Tab' })
    const shown = readRunSeed(document.querySelector<HTMLElement>('.bb-seed-text')!.textContent ?? '')
    expect(shown).not.toBeNull()
    press(P)
    press(ENTER)
    expect((game.runs.at(-1) as { seed: number }).seed).toBe(shown)
  })
})
