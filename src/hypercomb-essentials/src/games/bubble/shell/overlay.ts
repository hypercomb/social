// games/bubble/shell/overlay.ts
//
// THE OVERLAY PEOPLE PLAY IN. The drone mounts it lazily (games/lazy-overlay.ts)
// above the hive, like the other games' overlays, and it takes itself fully
// down again on close. It puts the parts together:
//
//   page.ts          the canvas and the few buttons around it
//   controls.ts      keys, gamepads and touch, one PlayerInput per bee
//   BubbleGame       the simulation, stepped in whole fixed steps
//   BubbleRenderer   the art; BubbleSound the effects and the music
//   best-score.ts    the best score, kept in the store
//   honey-jar.ts     the honey jar and the charms counted beside it, kept in the store
//   parts/           the run's parts: every supplier's rows, composed into a
//                    campaign plan (none: the flat campaign)
//
// A run starts only once the parts are composed and the jar is read: a press
// before then is remembered ("Gathering parts…" shows) and starts the run
// when both have settled, so a save can never write a jar it has not read.
// Each run gets a fresh seed, or the one typed in the options. The parts are
// composed again whenever a supplier comes or goes; a run in play keeps the
// plan it began with. The jar is saved when the shop closes, at a game over
// or the ending, and on close. Each charm a bee takes is counted by colour
// and saved with the jar, at the same moments, in its one document; the
// title's Charms row shows the counts and the next unlock (§1.191).
//
// Flourishes (§1.195): the options choose Full, No flash or Off, kept for
// next time. No flash turns the art's flashes off; Off turns them off and
// asks the game to play no hold.
//
// The difficulty: the left and right presses and a tap on its row step it
// while the title or a finished game over shows (never wrapping, and a tap
// never starts a game); the options panel's radios choose it too. The level
// chosen is kept for next time (chosen-difficulty.ts); a mount shows the kept
// level, and a level read late from the store never overrides a choice made
// since. Each level keeps its own best score.
//
// Real time enters the game only here, counted out as whole STEPs: at most
// five a frame (a long stall is dropped, never replayed), none while paused
// or while the tab is hidden, and a resume restarts the clock instead of
// catching up. The engine stays deterministic; the shell decides when.
//
// Menu: on the title, Enter, Space or a pad's start begins a one-bee game and
// 2 a two-bee game (so does the second pad's start). After a game over, Enter
// or start continues while the countdown lasts, else starts over with as many
// bees. P pauses, M mutes, Escape closes. A click or tap on the garden starts
// or continues too, so a touch screen needs no keys.
//
// Options: Tab, a pad's options button or the corner button pauses the game
// and opens the options panel (shell/options-panel.ts). Open, the panel gets
// every key: P, Escape (the panel only, never the game, even held), a pad's
// start, its "Play on" button or a tap around its card closes it and play goes
// on. The panel is shown exactly while the game is paused for it: whatever
// ends the pause closes it.
//
// While mounted the keyboard belongs to the game, unless a text field above
// the game has the focus. The game hears keys at the window, in the capture
// phase, and stops each one there, so no listener added after it (on the
// document, on the page, in the window's bubble phase) hears a key. Window
// capture listeners added before it still hear keys first. The hive's keymap
// is one of them, so it is held while the game is up. Keys with Ctrl, Alt or
// Meta are stopped the same way, but the browser still does what it does
// with them (reload, zoom, copy). A paste is stopped at the window, before
// the hive's paste handler on the document can put the picture on a tile,
// and so is a file, picture or link dragged onto the game. The wheel over
// the game moves nothing underneath (see #wirePage).

import { EffectBus, SignatureService } from '@hypercomb/core'
import { deepActiveElement, isTyping, TYPING_SELECTOR } from '../../../keyboard/typing-focus.js'
import { BubbleRenderer } from '../art/renderer.js'
import { difficultyAt, inDifficultyBand } from '../art/screens.js'
import { shopOfferAt } from '../art/shop-screen.js'
import { HONEY_JAR_MAX, STEP } from '../engine/constants.js'
import { runLength } from '../engine/campaign-plan.js'
import { BubbleGame } from '../engine/game.js'
import { mazeTapInput } from '../engine/maze-geometry.js'
import { RANGE_STOP_LETTERS } from '../engine/task-fit.js'
import { DIFFICULTIES } from '../engine/types.js'
import type { CharmColour, Difficulty, GameEvent, GameState, PlannedItem, PlayerSlot } from '../engine/types.js'
import { rangeStopOf, rangeUnlockedOf } from '../engine/world.js'
import type { AuthoredRounds } from '../hive/round-surface.js'
import { readAuthoredRounds } from '../hive/round-surface.js'
import { BUBBLE_TITLE } from '../identity.js'
import type { LookContext } from '../look/look.drone.js'
import { BUILT_IN_ITEMS } from '../parts/built-in.js'
import { composeParts, type ComposeContext } from '../parts/compose.js'
import { packKit } from '../parts/pack-kit.js'
import { bubbleParts } from '../parts/parts-registry.js'
import { planCampaign, type PlannedCampaign } from '../parts/plan.js'
import { CAMPAIGN, numberedRoundCount, roundNumbered } from '../rounds/campaign.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { BubbleSound, sceneFor } from '../sound/sound-board.js'
import { loadBestScore, saveBestScore } from './best-score.js'
import { chosenDifficulty, chosenFlourishes, difficultySettled, keepDifficulty, keepFlourishes, type FlourishChoice } from './chosen-difficulty.js'
import { charmNextText, loadJar, noCharms, saveHoney, type CharmCounts } from './honey-jar.js'
import type { BubbleMenuKey } from './controls.js'
import { BubbleControls, menuKeyOf } from './controls.js'
import { OptionsPanel } from './options-panel.js'
import type { BubblePage } from './page.js'
import { buildBubblePage } from './page.js'
import { PerkTooltip, perkTooltipWords } from './perk-tooltip.js'

export interface BubbleOverlayOptions {
  /** Open straight into a one-bee game at this round, as the game numbers
   *  them: from 1, bonus rooms not counted. It is the hive's round when the
   *  hive has its own rounds. */
  readonly startNumber?: number
}

/** The name the game holds the hive's keymap under while it is up. */
const KEYMAP_REASON = 'bubblebee'

/** A frame never runs more steps than this; the rest of a stall is dropped. */
const MAX_STEPS_PER_FRAME = 5
/** CSS pixels of air between the corner buttons and the frame. */
const CORNER_AIR = 6
/** The longest real frame the art's effects and clock advance by. */
const MAX_FRAME_SECONDS = 0.1
/** Summing 1/60 in floating point must never cost a whole step. */
const STEP_TOLERANCE = 1e-6
/** A round under way: hiding the tab leaves it paused, and a pad's start pauses it. */
const IN_PLAY: ReadonlySet<GameState> = new Set<GameState>(['intro', 'playing', 'clear', 'transition', 'shop'])
/** Moments the best score and the jar are saved, besides closing. */
const SAVE_POINTS: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>(['game-over', 'ending'])
/** A drag over the window: none of it reaches the hive while the game is up. */
const DRAG_EVENTS: readonly string[] = ['dragenter', 'dragover', 'dragleave', 'drop']

/** The levers a flourish choice moves, on the art and the game that offer
 *  them (§1.195): the art's soft flashes, and the game's hold. */
interface FlourishLevers {
  flourishFlashes?: boolean
  flourishHolds?: boolean
}

/** The look's IoC key: the Parts button shows only while it answers. */
const LOOK_KEY = '@diamondcoreprocessor.com/BubbleLookDrone'

/** The part of the look the overlay uses. */
interface LookEmbed {
  openEmbedded(host: HTMLElement, context: LookContext): Promise<() => void>
}

/** What a person asked for: a menu key, a pad's start button, a tap on the garden. */
type Intent = BubbleMenuKey | 'start' | 'tap'

/** The bytes of a row's text, as the signature reads them. */
const textBytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer
/** What a composition is handed: the host's signing and the kit. */
const PARTS_CONTEXT: ComposeContext = {
  sign: text => SignatureService.sign(textBytes(text)),
  signMany: texts => SignatureService.signMany(texts.map(textBytes)),
  kit: packKit,
}

/** A run's seed: the shell may draw from crypto; the engine never does. */
function freshSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

/** The mute chosen this session (null: not chosen yet, the board's own default
 *  stands). Module state, so closing and reopening the game keeps it. */
let sessionMuted: boolean | null = null

/** Whether runs play the hive's rounds in order rather than the worlds
 *  (BUILD3 §1.46). Kept while the page lasts, like the mute. */
let sessionHiveRounds = false

/** The look, when its drone is loaded. */
function lookEmbed(): LookEmbed | null {
  const look = (window as unknown as { ioc?: { get?(key: string): unknown } }).ioc?.get?.(LOOK_KEY) as Partial<LookEmbed> | undefined
  return typeof look?.openEmbedded === 'function' ? look as LookEmbed : null
}

/** A count the jar can hold. */
function jarCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(HONEY_JAR_MAX, Math.floor(value))) : 0
}

/** Each level's count, all at zero. */
function levelCounts(): Record<Difficulty, number> {
  return { easy: 0, normal: 0, hard: 0, extreme: 0 }
}

/** True on a touch screen, where the tooltip names the range button. */
function touchScreen(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

export class BubbleOverlay {
  readonly #onClose: () => void
  readonly #startNumber: number | undefined
  /** A game opened at a round that nobody has touched yet: the hive's rounds,
   *  when they arrive, may start it again at their round of that number. */
  #untouched: { readonly number: number; readonly index: number; readonly presses: number } | null = null
  /** The last line said about where an opening at a round went. */
  #startNote = ''
  #page: BubblePage | null = null
  #game: BubbleGame | null = null
  #renderer: BubbleRenderer | null = null
  #sound: BubbleSound | null = null
  #controls = new BubbleControls()
  /** The options panel, while it is open (the game is paused for it). */
  #panel: OptionsPanel | null = null
  #unbindTouch: (() => void) | null = null
  #resizeObserver: ResizeObserver | null = null
  #raf = 0
  /** The last frame's timestamp; null restarts the clock with no catching up. */
  #lastFrame: number | null = null
  /** Real seconds not yet counted out as steps. */
  #owed = 0
  /** Real seconds of play since the overlay opened: the art's clock. */
  #time = 0
  #paused = false
  #hidden = false
  /** Draw on the next frame even while paused (a resize cleared the canvas). */
  #redraw = true
  #pixelRatio = 1
  /** Each level's best, and what was last saved under it. */
  #bests = levelCounts()
  #savedBests = levelCounts()
  /** The level the run in play (or the last one) was started on. */
  #runDifficulty: Difficulty = 'normal'
  /** A level was chosen or a game started since the mount: a kept level read late is not applied. */
  #levelChosen = false
  /** The panel last drew this level. */
  #panelDifficulty: Difficulty | null = null
  /** The tooltip over the HUD's icons. */
  #tooltip: PerkTooltip | null = null
  /** A run started in this mount: only then does the jar hold a run's honey to save. */
  #honeyRun = false
  /** The jar count last saved. */
  #savedHoney = 0
  /** A seed typed in the options, for the next run. */
  #nextSeed: number | null = null
  /** The seed the next run gets when none is typed, drawn ahead so the panel can show it. */
  #drawnSeed = 0
  /** The plan the run in play began with. */
  #runComposed: PlannedCampaign | null = null
  /** The notes last said in the activity log. */
  #notesSaid = ''
  /** The hive's own rounds, once read. */
  #authored: AuthoredRounds | null = null
  /** The state the last frame saw. */
  #lastState: GameState | null = null
  /** The range button's last letter and lock. */
  #rangeShown = ''
  /** The look, while it is open over the options: its closer. */
  #lookClose: (() => void) | null = null
  #lookHost: HTMLElement | null = null
  /** Bumped on every mount and unmount, so a late answer from an old one is ignored. */
  #generation = 0
  #reported = false
  /** The honey the jar held when this mount read it. */
  #honey = 0
  /** Charms taken in all, by colour: what the jar held, and every one taken since. */
  #charms: Record<CharmColour, number> = noCharms()
  /** The counts last saved (or read), as one string. */
  #savedCharms = ''
  /** What the Charms row last showed ('' while hidden). */
  #charmsShown = ''
  /** The flourish choice last applied to the art and the game. */
  #flourishesApplied: FlourishChoice | null = null
  /** The last composition of the parts (null until one lands). */
  #composed: PlannedCampaign | null = null
  /** The parts are composed and the jar is read: a run may start. */
  #settled = false
  /** A start asked for before then, run when they settle (the latest wins). */
  #waiting: (() => void) | null = null

  constructor(onClose: () => void, options: BubbleOverlayOptions = {}) {
    this.#onClose = onClose
    this.#startNumber = options.startNumber
  }

  isMounted(): boolean { return this.#page !== null }

  mount(): void {
    if (this.#page) return
    const generation = ++this.#generation
    this.#paused = false
    this.#hidden = document.visibilityState === 'hidden'
    this.#time = 0
    this.#bests = levelCounts()
    this.#savedBests = levelCounts()
    this.#runDifficulty = 'normal'
    this.#levelChosen = false
    this.#panelDifficulty = null
    this.#honeyRun = false
    this.#savedHoney = 0
    this.#nextSeed = null
    this.#drawnSeed = freshSeed()
    this.#runComposed = null
    this.#notesSaid = ''
    this.#authored = null
    this.#lastState = null
    this.#rangeShown = ''
    this.#redraw = true
    this.#reported = false
    this.#untouched = null
    this.#startNote = ''
    this.#honey = 0
    this.#charms = noCharms()
    this.#savedCharms = ''
    this.#charmsShown = ''
    this.#flourishesApplied = null
    this.#composed = null
    this.#settled = false
    this.#waiting = null
    this.#restartClock()
    this.#controls = new BubbleControls()

    const page = buildBubblePage()
    this.#page = page
    // Let go by unmount(), which acts once for each page put up.
    EffectBus.emitTransient('keymap:hold', { reason: KEYMAP_REASON })
    // A text field left focused under the game would swallow every key.
    ;(deepActiveElement() as HTMLElement | null)?.blur?.()
    document.body.appendChild(page.root)
    page.root.focus({ preventScroll: true })
    this.#wirePage(page)
    window.addEventListener('keydown', this.#onKeyDown, true)
    window.addEventListener('keyup', this.#onKeyUp, true)
    window.addEventListener('paste', this.#onPaste, true)
    for (const type of DRAG_EVENTS) window.addEventListener(type, this.#onDrag, true)
    window.addEventListener('blur', this.#onBlur)
    window.addEventListener('resize', this.#fit)
    document.addEventListener('visibilitychange', this.#onVisibility)
    if (typeof ResizeObserver === 'function') {
      this.#resizeObserver = new ResizeObserver(() => this.#fit())
      this.#resizeObserver.observe(page.root)
    }

    try {
      this.#game = new BubbleGame({ rounds: CAMPAIGN })
      this.#renderer = new BubbleRenderer(page.canvas)
    } catch (error) {
      // Leave the page up, saying why, so the close button still works.
      this.#game = null
      this.#renderer = null
      console.error('[bubblebee] the game could not start', error)
      page.showMessage(error instanceof Error ? error.message : String(error))
      return
    }
    try {
      this.#sound = new BubbleSound()
      if (sessionMuted !== null) this.#sound.setMuted(sessionMuted)
    } catch (error) {
      this.#sound = null
      console.warn('[bubblebee] no sound', error)
    }
    page.setMuted(this.#sound?.muted ?? sessionMuted ?? false)
    try {
      const game = this.#game
      this.#tooltip = new PerkTooltip(
        page, this.#renderer,
        (now, box) => perkTooltipWords(now, box, this.#items(), touchScreen()),
        () => this.#game,
      )
      // The level kept from last time, as far as it is known now; the store's
      // answer follows, and applies only if nobody has chosen since.
      game.chooseDifficulty(chosenDifficulty())
      void difficultySettled().then(level => {
        if (generation !== this.#generation || this.#levelChosen || this.#game?.state !== 'ready') return
        this.#game.chooseDifficulty(level)
        this.#redraw = true
      }, () => undefined)
    } catch (error) {
      this.#report(error)
    }
    this.#fit()
    const startNumber = this.#startNumber
    if (startNumber !== undefined) {
      // Opening at a round is a start: a level read late does not change it.
      this.#levelChosen = true
      this.#whenSettled(() => this.#startNumbered(startNumber))
    }
    bubbleParts.addEventListener('change', this.#onPartsChange)
    this.#settle(generation)

    for (const level of DIFFICULTIES) {
      void loadBestScore(level).then(best => {
        if (generation !== this.#generation) return
        this.#bests[level] = Math.max(this.#bests[level], best)
        this.#savedBests[level] = Math.max(this.#savedBests[level], best)
        this.#redraw = true
      }, () => undefined)
    }
    // Rounds laid out in the hive replace the campaign when they arrive; the
    // game does not wait for them (a start at a round begins on the shipped
    // one, and moves to the hive's round of that number if nobody has
    // touched it yet).
    void readAuthoredRounds().then(authored => this.#useAuthored(generation, authored), () => undefined)

    this.#raf = requestAnimationFrame(this.#frame)
  }

  unmount(): void {
    const page = this.#page
    if (!page) return
    this.#generation++
    this.#waiting = null
    this.#settled = false
    if (this.#raf) cancelAnimationFrame(this.#raf)
    this.#raf = 0
    window.removeEventListener('keydown', this.#onKeyDown, true)
    window.removeEventListener('keyup', this.#onKeyUp, true)
    window.removeEventListener('paste', this.#onPaste, true)
    for (const type of DRAG_EVENTS) window.removeEventListener(type, this.#onDrag, true)
    window.removeEventListener('blur', this.#onBlur)
    window.removeEventListener('resize', this.#fit)
    document.removeEventListener('visibilitychange', this.#onVisibility)
    bubbleParts.removeEventListener('change', this.#onPartsChange)
    EffectBus.emitTransient('keymap:release', { reason: KEYMAP_REASON })
    this.#closeLook()
    this.#panel?.dispose()
    this.#panel = null
    this.#tooltip?.dispose()
    this.#tooltip = null
    this.#resizeObserver?.disconnect()
    this.#resizeObserver = null
    this.#unbindTouch?.()
    this.#unbindTouch = null
    this.#controls.releaseAll()
    this.#saveBest()
    this.#saveJar()
    try { this.#renderer?.dispose() } catch (error) { console.warn('[bubblebee] the art did not close cleanly', error) }
    try { this.#sound?.dispose() } catch (error) { console.warn('[bubblebee] the sound did not close cleanly', error) }
    page.remove()
    this.#page = null
    this.#game = null
    this.#renderer = null
    this.#sound = null
  }

  // ── the page ────────────────────────────────────────────────────────────

  #wirePage(page: BubblePage): void {
    page.closeButton.addEventListener('click', () => this.#onClose())
    page.optionsButton.addEventListener('click', () => {
      this.#unlock()
      this.#act('options')
    })
    page.muteButton.addEventListener('click', () => {
      this.#act('mute')
      page.muteButton.blur()
    })
    page.pauseButton.addEventListener('click', () => {
      this.#act('pause')
      page.pauseButton.blur()
    })
    page.pausedBanner.addEventListener('click', () => this.#setPaused(false))
    page.canvas.addEventListener('click', event => {
      this.#unlock()
      this.#tapCanvas(event.clientX, event.clientY)
    })
    page.canvas.addEventListener('pointerdown', event => this.#tapMaze(event.clientX, event.clientY))
    // Browsers start audio only after a gesture: every press offers one.
    page.root.addEventListener('pointerdown', this.#unlock)
    page.root.addEventListener('pointerup', this.#unlock)
    page.root.addEventListener('contextmenu', event => event.preventDefault())
    // The wheel does nothing in the game and must move nothing underneath.
    // The hive's wheel listeners that come before this one skip a surface
    // marked [data-consumes-wheel], as the page is. The rest never hear it,
    // and the page under the game never scrolls. Only the options panel
    // scrolls, when it is taller than the screen.
    page.root.addEventListener('wheel', event => {
      if (!this.#panel?.holds(event)) event.preventDefault()
      event.stopPropagation()
    }, { passive: false })
    this.#unbindTouch = this.#controls.bindTouchPad(page.touchPad)
  }

  /** Fit the art to the canvas's box and the screen's pixel ratio. */
  #fit = (): void => {
    const page = this.#page, renderer = this.#renderer
    if (!page || !renderer) return
    const box = page.canvas.getBoundingClientRect()
    const width = box.width || window.innerWidth
    const height = box.height || window.innerHeight
    this.#pixelRatio = pixelRatio()
    if (!(width > 0 && height > 0)) return
    // The corner buttons must never sit on the score bar: the frame keeps
    // their box clear, plus a little air.
    const first = page.optionsButton.getBoundingClientRect()
    const last = page.closeButton.getBoundingClientRect()
    const keepClear = last.width > 0
      ? { width: box.right - first.left + CORNER_AIR, height: last.bottom - box.top + CORNER_AIR }
      : undefined
    try {
      renderer.resize(width, height, this.#pixelRatio, keepClear)
      // A resize clears the canvas: paint now rather than a frame late.
      if (this.#game) renderer.draw(this.#game, this.#time, this.#shownBest())
    } catch (error) {
      this.#report(error)
    }
  }

  // ── the loop ────────────────────────────────────────────────────────────

  #frame = (now: number): void => {
    if (!this.#page) return
    this.#raf = requestAnimationFrame(this.#frame)
    const elapsed = this.#lastFrame === null ? 0 : Math.max(0, (now - this.#lastFrame) / 1000)
    this.#lastFrame = now
    try {
      this.#tick(elapsed)
    } catch (error) {
      this.#report(error)
    }
  }

  #tick(elapsed: number): void {
    const game = this.#game, renderer = this.#renderer
    if (!game || !renderer) return
    if (pixelRatio() !== this.#pixelRatio) this.#fit()
    for (const slot of this.#controls.pollGamepads()) {
      this.#unlock()
      this.#act('start', slot)
    }
    if (this.#controls.takeOptionsPress()) {
      this.#unlock()
      this.#act('options')
    }
    const choosing = this.#choosingLevel()
    this.#controls.setDifficultySteps(choosing)
    const step = choosing ? this.#controls.takeDifficultyStep() : 0
    if (step !== 0) {
      const at = DIFFICULTIES.indexOf(game.difficulty)
      const next = DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, at + step))]
      // A press at an end is a gesture too (§1.78): it keeps the level it lands on.
      this.#chooseLevel(next)
    }
    const running = this.#running()
    if (running) {
      this.#controls.setPlayerCount(game.playerCount)
      for (let steps = this.#takeSteps(elapsed); steps > 0; steps--) {
        game.step([this.#controls.read(0), this.#controls.read(1)])
      }
    }
    this.#applyFlourishes()
    const events = game.drainEvents()
    this.#countCharms(events)
    renderer.handle(events)
    this.#withSound(sound => sound.handle(events))
    if (events.some(event => SAVE_POINTS.has(event.type))) {
      this.#saveBest()
      this.#saveJar()
    }
    if (events.some(event => event.type === 'shop' && event.phase === 'close')) this.#saveJar()
    if (game.state !== this.#lastState) {
      // Presses held from the round are not shop picks.
      if (game.state === 'shop') this.#controls.clearLatches()
      this.#lastState = game.state
    }
    this.#showRange(game)
    this.#showCharms(game)
    if (this.#panel && this.#panelDifficulty !== game.difficulty) this.#refreshPanel()
    this.#tooltip?.update(game)
    this.#withSound(sound => sound.setScene(running ? sceneFor(game) : 'silent'))
    const dt = Math.min(elapsed, MAX_FRAME_SECONDS)
    if (running) this.#time += dt
    renderer.update(running ? dt : 0)
    this.#withSound(sound => sound.update(dt))
    this.#noteScores()
    if (running || this.#redraw) {
      this.#redraw = false
      renderer.draw(game, this.#time, this.#shownBest())
    }
  }

  /** How many whole steps the real time owed comes to, spending them. */
  #takeSteps(elapsed: number): number {
    this.#owed += elapsed
    const steps = Math.floor(this.#owed / STEP + STEP_TOLERANCE)
    if (steps > MAX_STEPS_PER_FRAME) {
      this.#owed = 0
      return MAX_STEPS_PER_FRAME
    }
    this.#owed = Math.max(0, this.#owed - steps * STEP)
    return steps
  }

  #running(): boolean { return !this.#paused && !this.#hidden }

  #restartClock(): void {
    this.#lastFrame = null
    this.#owed = 0
  }

  #report(error: unknown): void {
    // One fault must not stop the game, nor flood the console sixty times a second.
    if (this.#reported) return
    this.#reported = true
    console.error('[bubblebee] the game hit an error (reported once)', error)
  }

  /** The sound is a nicety: a fault in it is reported and never stops the play or the art. */
  #withSound(run: (sound: BubbleSound) => void): void {
    const sound = this.#sound
    if (!sound) return
    try {
      run(sound)
    } catch (error) {
      this.#report(error)
    }
  }

  // ── what people ask for ─────────────────────────────────────────────────

  /** Do what this press means now. True when it meant something. */
  #act(intent: Intent, slot: PlayerSlot = 0): boolean {
    this.#untouched = null
    if (intent === 'mute') { this.#toggleMute(); return true }
    const game = this.#game
    if (!game) return false
    if (intent === 'pause') { this.#setPaused(!this.#paused); return true }
    if (intent === 'options') {
      if (this.#panel) this.#setPaused(false)
      else this.#openOptions()
      return true
    }
    if (this.#paused) {
      if (intent !== 'start' && intent !== 'tap') return false
      this.#setPaused(false)
      return true
    }
    if (game.state === 'ready') {
      this.#startGame(intent === 'two' || (intent === 'start' && slot === 1) ? 2 : 1)
      return true
    }
    if (game.state === 'gameover') {
      // Space and 2 are often still held from play: only a deliberate press
      // continues. Once the countdown is over the screen reads as the title
      // does, and so do the keys: Enter is one bee, 2 is two.
      const counting = game.continueTime > 0
      // Hard's hold: with no continues left the countdown shows out, and no press ends it early.
      if (counting && game.continuesLeft === 0) return false
      if (!counting && intent === 'two') { this.#startGame(2); return true }
      if (intent !== 'enter' && intent !== 'start' && intent !== 'tap') return false
      if (counting && game.continueGame()) this.#controls.clearLatches()
      else this.#startGame(intent === 'start' && slot === 1 ? 2 : 1)
      return true
    }
    if (intent === 'start' && IN_PLAY.has(game.state)) { this.#setPaused(true); return true }
    return false
  }

  /** The game keeps `round` within the campaign it starts from. */
  #startGame(count: 1 | 2, round = 0): void {
    const game = this.#game
    if (!game) return
    this.#levelChosen = true
    if (!this.#settled) {
      this.#waiting = () => this.#startGame(count, round)
      this.#page?.setGathering(true)
      return
    }
    // A run already over leaves its honey in the jar before the next begins.
    if (this.#honeyRun) this.#saveJar()
    const seed = this.#nextSeed ?? this.#drawnSeed
    this.#nextSeed = null
    this.#drawnSeed = freshSeed()
    this.#runComposed = this.#composed
    this.#runDifficulty = game.difficulty
    game.start(count, round, { seed, honey: this.#honey, plan: this.#runPlan(), difficulty: game.difficulty })
    this.#honeyRun = true
    this.#controls.setPlayerCount(count)
    this.#controls.clearLatches()
  }

  /** The plan a run plays: the composed one, unless the hive's rounds play in order. */
  #runPlan(): PlannedCampaign['plan'] {
    if (sessionHiveRounds && this.#hasHiveRounds()) return null
    return this.#composed?.plan ?? null
  }

  #hasHiveRounds(): boolean {
    return (this.#authored?.rounds.length ?? 0) > 0
  }

  /** The item rows the words come from: the plan's, or the built-in rows. */
  #items(): readonly PlannedItem[] {
    return this.#composed?.plan ? this.#composed.items : BUILT_IN_ITEMS
  }

  /** The title or a finished game over shows, with nothing over it: the level may change. */
  #choosingLevel(): boolean {
    const game = this.#game
    if (!game || this.#paused || this.#panel) return false
    return game.state === 'ready' || (game.state === 'gameover' && game.continueTime <= 0)
  }

  /** Choose a level (a press, a tap or a radio). When the game takes it, it is kept for next time. */
  #chooseLevel(level: Difficulty): boolean {
    const game = this.#game
    if (!game || !game.chooseDifficulty(level)) return false
    this.#levelChosen = true
    keepDifficulty(level)
    this.#redraw = true
    if (this.#panel) this.#refreshPanel()
    return true
  }

  /** The best the screen shows: the chosen level's on the title, the run's in play. */
  #shownBest(): number {
    const game = this.#game
    const level = !game || game.state === 'ready' ? (game?.difficulty ?? 'normal') : this.#runDifficulty
    return this.#bests[level]
  }

  /** A click or tap on the garden: a level on the title's row, a shop card, or a tap. */
  #tapCanvas(cssX: number, cssY: number): void {
    const game = this.#game, renderer = this.#renderer
    if (!game || !renderer) return
    if (!this.#paused) {
      const point = renderer.framePointAt(cssX, cssY)
      if (this.#choosingLevel()) {
        const level = difficultyAt(game, point.x, point.y)
        if (level) {
          this.#untouched = null
          this.#chooseLevel(level)
          return
        }
        // Beside the row is still the row: no start.
        if (inDifficultyBand(game, point.x, point.y)) return
      }
      if (game.state === 'shop') {
        this.#untouched = null
        const offer = shopOfferAt(game, point.x, point.y)
        if (offer >= 0) game.shopPick(0, offer)
        return
      }
    }
    this.#act('tap')
  }

  /** A press in a maze walks the yellow bee toward it. */
  #tapMaze(cssX: number, cssY: number): void {
    const game = this.#game, renderer = this.#renderer
    if (!game || !renderer || this.#paused || game.state !== 'playing' || !game.world.maze) return
    const point = renderer.worldPointAt(cssX, cssY)
    if (!point) return
    const input = mazeTapInput(game.world, 0, point.x, point.y)
    if (input) this.#controls.latchInput(0, input)
  }

  /** The range button shows the yellow bee's stop, locked until it finds the reed pipe. */
  #showRange(game: BubbleGame): void {
    const page = this.#page
    if (!page) return
    const bee = game.state === 'ready' ? undefined : game.players.find(player => player.slot === 0)
    const locked = !bee || rangeUnlockedOf(bee) === 0
    const letter = bee ? RANGE_STOP_LETTERS[rangeStopOf(bee)] ?? '' : ''
    const shown = `${letter}:${locked}`
    if (shown === this.#rangeShown) return
    this.#rangeShown = shown
    page.setRange(letter, locked)
  }

  /** The title's Charms row: shown while the title is up and the jar is read. */
  #showCharms(game: BubbleGame): void {
    const page = this.#page
    if (!page) return
    const visible = this.#settled && game.state === 'ready'
    const next = visible ? charmNextText(this.#charms) : ''
    const shown = visible ? `${JSON.stringify(this.#charms)}|${next}` : ''
    if (shown === this.#charmsShown) return
    this.#charmsShown = shown
    page.setCharms(visible ? { ...this.#charms } : null, next)
  }

  /** Each charm taken is counted by its colour. */
  #countCharms(events: readonly GameEvent[]): void {
    for (const event of events) if (event.type === 'charm') this.#charms[event.colour]++
  }

  /** Put the kept flourish choice on the art and the game, whenever it changes
   *  (a choice on the panel, or the store's answer arriving). */
  #applyFlourishes(): void {
    const choice = chosenFlourishes()
    if (choice === this.#flourishesApplied) return
    this.#flourishesApplied = choice
    const art = this.#renderer as unknown as FlourishLevers | null
    if (art && 'flourishFlashes' in art) art.flourishFlashes = choice === 'full'
    const game = this.#game as unknown as FlourishLevers | null
    if (game && 'flourishHolds' in game) game.flourishHolds = choice !== 'off'
  }

  /** A one-bee game at round `number` of the campaign the start will play:
   *  the game's own, unless given (rounds the game holds back for its next
   *  start are not in game.rounds yet). Past the last numbered round it opens
   *  that one, and says so in the activity log. */
  #startNumbered(number: number, given?: readonly RoundDefinition[]): void {
    const game = this.#game
    if (!game) return
    const plan = given ? null : this.#runPlan()
    if (plan) {
      // A plan numbers its laid rounds from 1 to the run's length.
      const length = runLength(plan)
      const within = Number.isInteger(number) && number >= 1 && number <= length
      const opened = within ? number : Math.max(1, length)
      const note = within
        ? this.#levelNote(number)
        : `${BUBBLE_TITLE} has no round ${number}, so it opened round ${opened}`
      if (note && note !== this.#startNote) EffectBus.emit('activity:log', { message: note, icon: '🫧' })
      this.#startNote = note
      this.#startGame(1, opened - 1)
      this.#untouched = { number, index: opened - 1, presses: this.#controls.presses }
      return
    }
    const rounds = given ?? game.rounds
    let index = roundNumbered(rounds, number)
    let note = ''
    if (index < 0) {
      const last = numberedRoundCount(rounds)
      index = Math.max(0, roundNumbered(rounds, last))
      const name = rounds[index]?.name ?? ''
      note = last > 0
        ? `${BUBBLE_TITLE} has no round ${number}, so it opened round ${last} ("${name}")`
        : `${BUBBLE_TITLE} has no round ${number}, so it opened "${name}"`
    } else if (this.#startNote) {
      // An earlier line said it opened another round: this one corrects it.
      note = `${BUBBLE_TITLE} — opened round ${number} ("${rounds[index].name}") from the hive's rounds`
    } else {
      note = this.#levelNote(number)
    }
    if (note && note !== this.#startNote) EffectBus.emit('activity:log', { message: note, icon: '🫧' })
    this.#startNote = note
    this.#startGame(1, index)
    this.#untouched = { number, index, presses: this.#controls.presses }
  }

  /** A numbered start on a level other than Normal says so, and how to change it. */
  #levelNote(number: number): string {
    const level = this.#game?.difficulty ?? 'normal'
    if (level === 'normal') return ''
    const name = level.charAt(0).toUpperCase() + level.slice(1)
    return `${BUBBLE_TITLE} — round ${number}, on ${name} (← → on the title changes it)`
  }

  #setPaused(paused: boolean): void {
    // The panel is open only while the game is paused for it.
    if (!paused) this.#closeOptions()
    if (paused === this.#paused) return
    this.#paused = paused
    this.#page?.setPaused(paused)
    this.#restartClock()
    this.#redraw = true
    if (paused) this.#withSound(sound => sound.setScene('silent'))
    // Presses made while paused are not carried into play.
    else this.#controls.clearLatches()
  }

  /** Pause and show the options, the focus on their first control. */
  #openOptions(): void {
    const game = this.#game, page = this.#page
    if (!game || !page || this.#panel) return
    let panel: OptionsPanel
    try {
      const look = lookEmbed()
      panel = new OptionsPanel(game, () => this.#setPaused(false), {
        chooseDifficulty: level => { this.#chooseLevel(level) },
        // A typed seed; else the run's own while one is under way; else the
        // seed drawn ahead for the next run (D3§1.3).
        seed: () => this.#nextSeed ?? (game.state === 'ready' ? this.#drawnSeed : game.seed),
        playSeed: seed => { this.#nextSeed = seed },
        nextSeed: () => this.#nextSeed,
        hiveRounds: () => this.#hasHiveRounds(),
        playsHiveRounds: () => sessionHiveRounds,
        setPlaysHiveRounds: on => { sessionHiveRounds = on },
        partsChanged: () => this.#game !== null && IN_PLAY.has(this.#game.state) && this.#composed !== this.#runComposed,
        openParts: look ? () => this.#openLook(look) : null,
        flourishes: () => chosenFlourishes(),
        chooseFlourishes: choice => {
          keepFlourishes(choice)
          this.#applyFlourishes()
        },
      })
      if (this.#composed?.plan) panel.setItems(this.#composed.items)
    } catch (error) {
      // The options are a nicety: without them the game plays on.
      this.#report(error)
      return
    }
    this.#setPaused(true)
    this.#panel = panel
    this.#panelDifficulty = game.difficulty
    page.setOptions(panel.element)
    panel.focus()
  }

  #refreshPanel(): void {
    const panel = this.#panel
    if (!panel) return
    this.#panelDifficulty = this.#game?.difficulty ?? null
    panel.refresh()
  }

  /** The look's view of the parts, over the options; back returns to them. */
  #openLook(look: LookEmbed): void {
    const page = this.#page
    if (!page || this.#lookHost) return
    const host = document.createElement('div')
    host.className = 'bb-look-host'
    page.root.appendChild(host)
    this.#lookHost = host
    const generation = this.#generation
    const context: LookContext = {
      game: () => this.#game,
      plan: () => this.#composed,
      honey: () => this.#game?.honey ?? this.#honey,
      back: () => this.#closeLook(),
      saveJar: async () => { this.#saveJar() },
    }
    look.openEmbedded(host, context).then(close => {
      if (generation === this.#generation && this.#lookHost === host) this.#lookClose = close
      else close()
    }, error => {
      this.#report(error)
      this.#closeLook()
    })
  }

  #closeLook(): void {
    const close = this.#lookClose
    this.#lookClose = null
    this.#lookHost?.remove()
    this.#lookHost = null
    try { close?.() } catch (error) { this.#report(error) }
    this.#panel?.focus()
  }

  #closeOptions(): void {
    this.#closeLook()
    const panel = this.#panel
    if (!panel) return
    this.#panel = null
    this.#page?.setOptions(null)
    panel.dispose()
    // The keys go on reaching the game, not a control left behind.
    this.#page?.root.focus({ preventScroll: true })
  }

  #toggleMute(): void {
    let muted = !(this.#sound?.muted ?? sessionMuted ?? false)
    this.#withSound(sound => { muted = sound.toggleMuted() })
    sessionMuted = muted
    this.#page?.setMuted(muted)
  }

  #unlock = (): void => {
    this.#withSound(sound => sound.unlock())
  }

  #onKeyDown = (event: KeyboardEvent): void => {
    if (!this.#page) return
    if (this.#panel) {
      this.#onPanelKey(this.#panel, event)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      // A held Escape repeating is no press: the one that just closed the
      // options goes on repeating once they are gone, and must not close the game.
      if (!event.repeat) this.#onClose()
      return
    }
    if (isTyping(event)) return
    event.stopImmediatePropagation()
    // A browser shortcut keeps what the browser does with it, but no hive
    // listener hears it: one that saw Ctrl go down would never see it come
    // up (#onKeyUp stops every key-up), and would stay armed.
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // A key held since before the game opened repeats in: that is no press.
    if (!event.repeat) this.#untouched = null
    this.#unlock()
    const menu = menuKeyOf(event)
    if (menu && menu !== 'space') {
      // Tab among them: left alone it would walk the focus into the hive underneath.
      event.preventDefault()
      if (!event.repeat) this.#act(menu)
      return
    }
    if (menu === 'space') {
      // Space never scrolls the page under the game. It starts a game from the
      // title; in play it is the bee's jump (in a two-bee game, nobody's).
      event.preventDefault()
      if (!event.repeat && this.#act('space')) {
        this.#controls.swallow(event)
        return
      }
    }
    if (this.#controls.keyDown(event)) event.preventDefault()
  }

  /** While the options are open they get every key, and nothing beneath
   *  hears one. P and Escape close them (Escape the panel, never the game).
   *  A key the panel leaves keeps what the browser does with it on the
   *  panel's controls (Space and Enter press a switch), and does nothing
   *  anywhere else: no key reaches a bee or the menu. */
  #onPanelKey(panel: OptionsPanel, event: KeyboardEvent): void {
    event.stopImmediatePropagation()
    if (event.ctrlKey || event.metaKey || event.altKey) return
    this.#unlock()
    if (this.#lookHost) {
      // The look over the options: Escape goes back to them; other keys are the look's.
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!event.repeat) this.#closeLook()
      }
      return
    }
    // A letter typed in the seed field is the field's, P included.
    if (isTyping(event) && event.key !== 'Escape' && event.key !== 'Tab' && event.key !== 'Enter') return
    if (event.key === 'Escape' || menuKeyOf(event) === 'pause') {
      event.preventDefault()
      if (!event.repeat) this.#setPaused(false)
      return
    }
    if (panel.keyDown(event)) return
    if (!panel.holds(event)) event.preventDefault()
  }

  #onKeyUp = (event: KeyboardEvent): void => {
    if (!this.#page) return
    // Letting go always reaches the bee, whatever else is held, so no key sticks.
    const known = this.#controls.keyUp(event)
    if (isTyping(event)) return
    event.stopImmediatePropagation()
    // On the open panel a key let go keeps what the browser does with it (Space presses a switch).
    if (this.#panel?.holds(event)) return
    if (known || menuKeyOf(event)) event.preventDefault()
  }

  /** A paste while the game is up (Ctrl+V, the browser's menu) goes nowhere.
   *  Let through, the hive's paste handler would put the picture on a tile
   *  under the game, or make a new tile and open the editor. A text field
   *  above the game still takes its paste. */
  #onPaste = (event: Event): void => {
    if (!this.#page || isTyping(event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  /** A file, picture or link dragged onto the game goes nowhere. Let through,
   *  the hive's drop handlers on the document would put it on a tile under
   *  the game, and a drop nobody takes makes the browser open the file in
   *  place of the hive. A text field above the game still takes its drop. */
  #onDrag = (event: Event): void => {
    if (!this.#page || aimedAtTextField(event)) return
    event.stopImmediatePropagation()
    if (event.type === 'dragleave') return
    event.preventDefault()
    const transfer = (event as DragEvent).dataTransfer
    if (transfer) transfer.dropEffect = 'none'
  }

  #onBlur = (): void => {
    // Key-ups that happen in another window never arrive.
    this.#controls.releaseAll()
  }

  #onVisibility = (): void => {
    const hidden = document.visibilityState === 'hidden'
    if (hidden === this.#hidden) return
    this.#hidden = hidden
    this.#restartClock()
    this.#redraw = true
    if (!hidden) return
    // Coming back into a round that kept going would cost a life before the
    // player had looked, so a round under way stays paused until asked.
    const state = this.#game?.state
    if (state !== undefined && IN_PLAY.has(state)) this.#setPaused(true)
    this.#withSound(sound => sound.setScene('silent'))
    this.#controls.releaseAll()
    // A hidden tab may never come back: keep the best and the jar now.
    this.#saveBest()
    this.#saveJar()
  }

  // ── the parts and the jar ───────────────────────────────────────────────

  /** Run `start` once the parts are composed and the jar is read: now, or then. */
  #whenSettled(start: () => void): void {
    if (this.#settled) start()
    else this.#waiting = start
  }

  /** Compose the parts and read the jar; when both have settled, a waiting start runs. */
  #settle(generation: number): void {
    const jar = loadJar().then(({ honey, charms }) => {
      if (generation !== this.#generation) return
      this.#honey = honey
      this.#savedHoney = honey
      this.#charms = { ...charms }
      this.#savedCharms = JSON.stringify(this.#charms)
    }, () => undefined)
    void Promise.all([this.#recompose(generation), jar]).then(() => {
      if (generation !== this.#generation) return
      this.#settled = true
      this.#page?.setGathering(false)
      const start = this.#waiting
      this.#waiting = null
      start?.()
    })
  }

  /** Every supplier's rows into a plan. Never rejects: a fault leaves the last composition. */
  async #recompose(generation: number): Promise<void> {
    try {
      const composed = planCampaign(await composeParts(bubbleParts.suppliers(), PARTS_CONTEXT))
      if (generation !== this.#generation) return
      this.#composed = composed
      this.#sayNotes(composed.notes)
      // The title shows the plan's first round (none: the game's own).
      this.#game?.showTitleRound(composed.plan?.worlds[0]?.fixed[1]?.definition ?? null)
      this.#redraw = true
      if (this.#panel) {
        if (composed.plan) this.#panel.setItems(composed.items)
        else this.#panel.setItems(BUILT_IN_ITEMS)
      }
    } catch (error) {
      console.warn('[bubblebee] the parts could not be put together', error)
    }
  }

  /** A supplier came or went: compose again (a run in play keeps its plan). */
  #onPartsChange = (): void => {
    if (this.#page) void this.#recompose(this.#generation)
  }

  /** The composition's notes, once each time they change. */
  #sayNotes(notes: readonly string[]): void {
    const said = notes.join('\n')
    if (said === this.#notesSaid) return
    this.#notesSaid = said
    if (notes.length) EffectBus.emit('activity:log', { message: `${BUBBLE_TITLE}: ${notes.join('; ')}`, icon: '🫧' })
  }

  /** Save the jar: the run's honey, never more than it holds, and the charm
   *  counts when they grew. Only once a run started on the jar read here, so
   *  a jar never read is never written. */
  #saveJar(): void {
    const game = this.#game
    if (!game || !this.#honeyRun) return
    const jar = jarCount(game.honey)
    this.#honey = jar
    const charms = JSON.stringify(this.#charms)
    const charmsGrew = charms !== this.#savedCharms
    if (jar === this.#savedHoney && !charmsGrew) return
    this.#savedHoney = jar
    this.#savedCharms = charms
    if (charmsGrew) void saveHoney(jar, { ...this.#charms } satisfies CharmCounts)
    else void saveHoney(jar)
  }

  // ── the best score and the hive's rounds ────────────────────────────────

  /** The run's scores count toward the best of the level it is played on. */
  #noteScores(): void {
    const game = this.#game
    if (!game) return
    const level = this.#runDifficulty
    try {
      for (const player of game.players) if (player.score > this.#bests[level]) this.#bests[level] = player.score
    } catch {
      // No bees to read yet.
    }
  }

  /** Save each level's best when it has risen since the last save (never every frame). */
  #saveBest(): void {
    this.#noteScores()
    for (const level of DIFFICULTIES) {
      if (this.#bests[level] <= this.#savedBests[level]) continue
      this.#savedBests[level] = this.#bests[level]
      void saveBestScore(this.#bests[level], level)
    }
  }

  #useAuthored(generation: number, authored: AuthoredRounds | null): void {
    if (generation !== this.#generation || !authored) return
    this.#authored = authored
    this.#refreshPanel()
    const game = this.#game
    // The hive's rounds are the flat list (BUILD3 §1.5: two lists): the game
    // keeps them for a run with no plan, or one that plays them in order.
    if (game && authored.rounds.length > 0) {
      // A game opened at a round, still in that round's intro with nothing
      // pressed, starts again at the hive's round of that number. Any other
      // game plays on.
      const start = this.#untouched
      const again = start !== null && start.presses === this.#controls.presses
        && game.state === 'intro' && game.roundIndex === start.index && !this.#runComposed?.plan
      try {
        game.useRounds(authored.rounds)
        if (again) this.#startNumbered(start.number, authored.rounds)
      } catch (error) {
        console.warn('[bubblebee] the rounds from the hive could not be used', error)
      }
    }
    if (authored.problems.length > 0) {
      console.warn('[bubblebee] round tiles skipped', authored.problems)
      EffectBus.emit('activity:log', { message: skippedMessage(authored.problems), icon: '🫧' })
    }
  }
}

/** True when the event is aimed at a place to type (its first target, shadow roots included). */
function aimedAtTextField(event: Event): boolean {
  const origin = (event.composedPath?.()[0] ?? event.target) as HTMLElement | null
  if (!origin || typeof origin.closest !== 'function') return false
  return origin.isContentEditable === true || !!origin.closest(TYPING_SELECTOR)
}

function pixelRatio(): number {
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1
}

/** One line for the activity log: the first problem, in the round's own words. */
function skippedMessage(problems: readonly string[]): string {
  const more = problems.length - 1
  const rest = more > 0 ? ` (and ${more} more ${more === 1 ? 'problem' : 'problems'})` : ''
  return `${BUBBLE_TITLE} skipped round tiles that would not play: ${problems[0]}${rest}`
}
