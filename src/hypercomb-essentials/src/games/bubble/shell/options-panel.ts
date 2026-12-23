// games/bubble/shell/options-panel.ts
//
// THE OPTIONS PANEL, shown over the paused game: the difficulty, how the
// big power-ups' flourishes play (Full, No flash, Off; kept like the level), the run
// (its seed, and which campaign plays), the Parts button when the look is
// on, and each bee's switches (the high jump and every perk) with its shot
// range. Tab, a pad's options button or the corner button opens it; P,
// Escape, a pad's start, its own "Play on" button or a tap on the dimmed
// garden around it closes it and play goes on (the overlay does both).
//
// The switches go straight to the game (setBeeSwitch), which keeps them
// while it is open; they are never saved. The difficulty goes through the
// overlay, which keeps it for next time. Each switch's name and what it does
// come from the item rows (`setItems`), so the panel, the tooltip and the
// look share one description; a passive and the waggle compass have no
// switch. The shot range has no control here: a bee changes it as it plays,
// and the panel only says where it stands. The words are English, like the
// rest of the game's words, which are drawn on the canvas.
//
// On the title nobody plays yet, so both bees are shown; in a game, the bees
// in it. A perk a bee has not found says so, and its switch still works: a
// perk switched off is kept, unused, from the moment it is found.
//
// The panel is modal. While it is open the overlay hands it every key
// (keyDown), since the overlay hears keys at the window before anything else
// can. Tab and Shift+Tab, and the up and down arrows, walk the controls and
// wrap round. Switches and radios are buttons, so Space and Enter work them
// as a click does, and they act on the click only. Enter in the seed field
// plays that seed next.

import { drawEnemyPortrait } from '../art/enemy-sprites.js'
import { chainArrows, FIELD_GUIDE, OPENING_POINTS } from '../engine/pest-tactics.js'
import { ENEMY_KINDS } from '../rounds/round-format.js'
import { BEE_TEXT_COLORS } from '../art/palette.js'
import { DIFFICULTY } from '../engine/constants.js'
import type { BubbleGame } from '../engine/game.js'
import { RANGE_STOP_NAMES, rangeKeyText, STAGED_SHORT_NAMES } from '../engine/task-fit.js'
import { BEE_SWITCHES, DIFFICULTIES } from '../engine/types.js'
import type { BeeSwitch, Difficulty, PlannedItem, PlayerSlot } from '../engine/types.js'
import { rangeStopOf, rangeUnlockedOf } from '../engine/world.js'
import { BUILT_IN_ITEMS } from '../parts/built-in.js'
import { readRunSeed, writeRunSeed } from '../parts/run-seed.js'
import { FLOURISH_CHOICES, type FlourishChoice } from './chosen-difficulty.js'

const BEE_NAMES: Readonly<Record<PlayerSlot, string>> = { 0: 'Yellow bee', 1: 'Blue bee' }

/** In a two-bee game each bee runs on the Shift on its own side. */
const SHOE_KEYS: Readonly<Record<PlayerSlot, string>> = { 0: 'right Shift runs', 1: 'left Shift runs' }

/** Each level's name, as the title row shows it. */
const DIFFICULTY_NAMES: Readonly<Record<Difficulty, string>> = { easy: 'Easy', normal: 'Normal', hard: 'Hard', extreme: 'Extreme' }
/** How each level feels, beside the numbers its row gives. */
const DIFFICULTY_FEEL: Readonly<Record<Difficulty, readonly string[]>> = {
  easy: ['slower pests', 'more time', 'weaker bosses'],
  normal: [],
  hard: ['faster pests', 'less time', 'quicker bosses'],
  extreme: ['fierce pests and bosses', 'less time', 'more specials'],
}

/** Each flourish choice's name, and what it keeps (§1.195). */
const FLOURISH_NAMES: Readonly<Record<FlourishChoice, string>> = { full: 'Full', 'no-flash': 'No flash', off: 'Off' }
export const FLOURISH_LINES: Readonly<Record<FlourishChoice, string>> = {
  full: 'A big power-up holds the garden a moment, zooms in on the bee and flashes softly.',
  'no-flash': 'The hold and the zoom, without the flashes.',
  off: 'Only the item\'s name pops up; the garden never holds.',
}
export const FLOURISH_KEPT_NOTE = 'Kept for next time.'

export const OPTIONS_HINT = 'Tab moves, Space switches. P or Esc plays on. The difficulty is kept for next time; the switches are not.'
export const DIFFICULTY_MID_RUN_NOTE = 'Change it on the title screen, between games.'
export const RUN_CHANGES_NOTE = 'Changes apply at the next run'
export const BAD_SEED_TEXT = 'A seed is seven letters and digits'
const NOT_FOUND = 'not found yet'
const FOCUSABLE = '.bb-radio, .bb-seed-copy, .bb-seed-field, .bb-seed-play, .bb-options-look, .bb-switch, .bb-options-play'

/** One level's line, built from its row: lives, continues, what it feels
 *  like, and what a powered defeat pays. */
export function difficultyLineText(level: Difficulty): string {
  const row = DIFFICULTY[level]
  const parts = [`${row.lives} lives`]
  if (Number.isFinite(row.continues)) parts.push(`${row.continues} continues a world`)
  if (row.keepsPerks) parts.push('perks kept')
  parts.push(...DIFFICULTY_FEEL[level])
  if (parts.length === 1) parts.push('unlimited continues')
  const line = parts.join(', ')
  if (row.poweredScore === 1) return line
  const pays = row.poweredScore === 2 ? 'double' : `×${row.poweredScore}`
  const treat = row.poweredSteps > 0 ? ' and drops a finer treat' : ''
  return `${line}. A pest beaten without a bubble scores ${pays}${treat}.`
}

/** A bee's shot range, in a line: where it stands and how to change it, or how to unlock it. */
export function shotRangeText(game: Pick<BubbleGame, 'players' | 'playerCount'>, slot: PlayerSlot): string {
  const player = game.players.find(candidate => candidate.slot === slot)
  if (!player || rangeUnlockedOf(player) === 0) return 'Shot range: Normal. Find the reed pipe to unlock Medium and Long.'
  const key = rangeKeyText(game.playerCount, slot)
  return `Shot range: ${RANGE_STOP_NAMES[rangeStopOf(player)]}. Change it as you play: ${key}, pad Y or the range button.`
}

/** What the overlay hands the panel besides the game. Every part may be missing. */
export interface OptionsPanelOptions {
  /** A level chosen on the panel; the overlay decides whether it takes. */
  readonly chooseDifficulty?: (level: Difficulty) => void
  /** The seed the panel shows: the run's, or the next run's before one starts. */
  readonly seed?: () => number
  /** A seed typed in, for the next run. */
  readonly playSeed?: (seed: number) => void
  /** A typed seed waiting for the next run, if any. */
  readonly nextSeed?: () => number | null
  /** True when the hive has rounds of its own, so the run may play them in order. */
  readonly hiveRounds?: () => boolean
  /** True when the run plays the hive's rounds in order rather than the worlds. */
  readonly playsHiveRounds?: () => boolean
  readonly setPlaysHiveRounds?: (on: boolean) => void
  /** True when the parts changed after the run in play began. */
  readonly partsChanged?: () => boolean
  /** Open the look's view of the parts; absent while the look is off. */
  readonly openParts?: (() => void) | null
  /** How flourishes play now. */
  readonly flourishes?: () => FlourishChoice
  /** A flourish choice made on the panel; the overlay keeps it. */
  readonly chooseFlourishes?: (choice: FlourishChoice) => void
}

function builtInRow(key: BeeSwitch): PlannedItem | undefined {
  return BUILT_IN_ITEMS.find(item => item.effect === key)
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text) node.textContent = text
  return node
}

function button(className: string, text: string): HTMLButtonElement {
  const node = element('button', className, text)
  node.type = 'button'
  return node
}

/** One bee's controls, found again on every refresh. */
interface BeeControls {
  readonly slot: PlayerSlot
  readonly switches: ReadonlyMap<BeeSwitch, HTMLButtonElement>
  readonly range: HTMLElement
}

export class OptionsPanel {
  readonly #game: BubbleGame
  readonly #onClose: () => void
  readonly #options: OptionsPanelOptions
  #element: HTMLElement | null
  readonly #bees: BeeControls[] = []
  readonly #radios = new Map<Difficulty, HTMLButtonElement>()
  readonly #flourishRadios = new Map<FlourishChoice, HTMLButtonElement>()
  #flourishLine: HTMLElement | null = null
  #difficultyLine: HTMLElement | null = null
  #difficultyNote: HTMLElement | null = null
  #seedText: HTMLElement | null = null
  #seedField: HTMLInputElement | null = null
  #seedSays: HTMLElement | null = null
  #runChoice: HTMLElement | null = null
  #runChanged: HTMLElement | null = null
  #items: readonly PlannedItem[] = BUILT_IN_ITEMS
  /** What the seed row says after a typed seed, until the next refresh that changes it. */
  #seedMessage = ''

  /** `onClose` asks the overlay to close the panel and play on. */
  constructor(game: BubbleGame, onClose: () => void, options: OptionsPanelOptions = {}) {
    this.#game = game
    this.#onClose = onClose
    this.#options = options
    this.#element = this.#build()
    this.refresh()
  }

  /** The game whose bees the panel sets. */
  get game(): BubbleGame { return this.#game }

  /** The panel's element, for the page to show; null once disposed. */
  get element(): HTMLElement | null { return this.#element }

  /** The item rows whose names and words the switches show (the current
   *  plan's, or the built-in rows in flat mode). A row that is no switch
   *  (a passive, the compass) adds none. */
  setItems(items: readonly PlannedItem[]): void {
    this.#items = items
    this.refresh()
  }

  /** Put the focus on the first control. */
  focus(): void {
    this.#focusables()[0]?.focus({ preventScroll: true })
  }

  /** True when this event happened inside the panel. */
  holds(event: Event): boolean {
    const origin = event.composedPath?.()[0] ?? event.target
    return !!this.#element && origin instanceof Node && this.#element.contains(origin)
  }

  /** A key pressed while the panel is open. True when the panel used it (and
   *  kept the browser from doing anything else with it). Keys it leaves, such
   *  as Space and Enter on a switch or letters in the seed field, keep what
   *  the browser does with them. */
  keyDown(event: KeyboardEvent): boolean {
    if (!this.#element) return false
    const key = event.key
    if (key === 'Tab' || key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      this.#moveFocus(key === 'ArrowUp' || (key === 'Tab' && event.shiftKey) ? -1 : 1)
      return true
    }
    if (key === 'Enter' && this.#seedField && document.activeElement === this.#seedField) {
      event.preventDefault()
      this.#playTypedSeed()
      return true
    }
    return false
  }

  /** Show everything as the game has it now. */
  refresh(): void {
    const game = this.#game
    const twoBees = game.state !== 'ready' && game.playerCount === 2
    for (const bee of this.#bees) {
      const settings = game.beeSettings(bee.slot)
      const powers = game.players.find(player => player.slot === bee.slot)?.powers
      for (const [key, control] of bee.switches) {
        const on = settings.switches[key] === true
        control.setAttribute('aria-checked', String(on))
        const state = control.querySelector('.bb-switch-state')
        if (state) state.textContent = on ? 'On' : 'Off'
        const name = control.querySelector('.bb-switch-name')
        if (name) name.textContent = this.#nameOf(key)
        const does = control.querySelector('.bb-switch-does')
        if (does) does.textContent = key === 'shoe' && twoBees ? SHOE_KEYS[bee.slot] : this.#doesOf(key)
        const found = control.querySelector<HTMLElement>('.bb-switch-found')
        if (found) found.hidden = key === 'high-jump' || powers?.[key] === true
      }
      bee.range.textContent = shotRangeText(game, bee.slot)
    }
    this.#refreshDifficulty()
    this.#refreshFlourishes()
    this.#refreshRun()
  }

  /** Ask to close the panel and play on. */
  close(): void {
    this.#onClose()
  }

  /** Take the panel off the page. Harmless twice. */
  dispose(): void {
    this.#element?.remove()
    this.#element = null
  }

  // ── the words of a switch ───────────────────────────────────────────────

  #rowOf(key: BeeSwitch): PlannedItem | undefined {
    return this.#items.find(item => item.effect === key)
  }

  /** A switch whose row is off in this plan keeps the built-in row's words. */
  #nameOf(key: BeeSwitch): string {
    return this.#rowOf(key)?.name ?? builtInRow(key)?.name ?? (key === 'high-jump' ? 'High jump' : STAGED_SHORT_NAMES[key])
  }

  #doesOf(key: BeeSwitch): string {
    return this.#rowOf(key)?.does ?? builtInRow(key)?.does ?? ''
  }

  // ── building ────────────────────────────────────────────────────────────

  #build(): HTMLElement {
    const root = element('div', 'bb-options')
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-label', 'Options')
    const card = element('div', 'bb-options-card')
    const title = element('h2', 'bb-options-title', 'Options')
    const hint = element('p', 'bb-options-hint', OPTIONS_HINT)
    const bees = element('div', 'bb-options-bees')
    const slots = this.#slotsShown()
    for (const slot of slots) bees.appendChild(this.#beeSection(slot))
    // One bee's panel is a narrow one.
    card.dataset['bees'] = String(slots.length)
    const play = button('bb-options-play', 'Play on')
    play.addEventListener('click', () => this.close())
    card.append(title, hint, this.#difficultySection(), this.#flourishSection(), this.#runSection())
    const openParts = this.#options.openParts
    if (openParts) {
      const parts = button('bb-options-look', 'Parts')
      parts.addEventListener('click', () => openParts())
      card.appendChild(parts)
    }
    card.append(bees, this.#guide(), play)
    root.appendChild(card)
    // A tap on the dimmed garden around the card plays on, as "Play on" does
    // (the panel covers the canvas, so the garden itself is never tapped).
    // The press must start there: a drag out of the card closes nothing.
    let pressedOutside = false
    root.addEventListener('pointerdown', event => { pressedOutside = event.target === root })
    root.addEventListener('click', event => {
      if (event.target === root && pressedOutside) this.close()
      pressedOutside = false
    })
    return root
  }

  #guide(): HTMLElement {
    const guide = element('section', 'bb-options-row')
    guide.append(element('h3', 'bb-options-row-name', 'Garden field guide'),
      element('p', 'bb-options-note', 'Catch on the gold star. Pop to reach twice as far along the arrows. Timed catches score a bonus by position in the chain. +' + OPENING_POINTS + ', +200, then +300 each.'))
    for (const kind of ENEMY_KINDS) {
      const [name, tip] = FIELD_GUIDE[kind]
      const line = element('div', 'bb-field-entry')
      line.style.cssText = 'display:flex;align-items:center;gap:10px;margin:10px 0;font-size:.82rem;line-height:1.35'
      const icon = element('canvas', 'bb-field-icon')
      icon.width = icon.height = 112
      icon.style.cssText = 'width:50px;height:50px;background:#b5d9bd;border-radius:50%'
      const ctx = typeof CanvasRenderingContext2D === 'undefined' ? null : icon.getContext('2d')
      if (ctx) drawEnemyPortrait(ctx, kind, 56, 56, 84, 0.1)
      const words = element('div', 'bb-field-tip')
      words.append(element('strong', '', name + '  ' + chainArrows(kind)), element('br', ''), tip)
      line.append(icon, words)
      guide.append(line)
    }
    return guide
  }

  #difficultySection(): HTMLElement {
    const section = element('section', 'bb-options-row bb-difficulty')
    const heading = element('h3', 'bb-options-row-name', 'Difficulty')
    heading.id = 'bb-difficulty-name'
    const group = element('div', 'bb-radios')
    group.setAttribute('role', 'radiogroup')
    group.setAttribute('aria-labelledby', heading.id)
    for (const level of DIFFICULTIES) {
      const radio = button('bb-radio', DIFFICULTY_NAMES[level])
      radio.setAttribute('role', 'radio')
      radio.dataset['difficulty'] = level
      // Even the checked one calls through: choosing it again is a choice to keep.
      radio.addEventListener('click', () => {
        this.#options.chooseDifficulty?.(level)
        this.refresh()
      })
      this.#radios.set(level, radio)
      group.appendChild(radio)
    }
    this.#difficultyLine = element('p', 'bb-options-line')
    this.#difficultyNote = element('p', 'bb-options-note', DIFFICULTY_MID_RUN_NOTE)
    section.append(heading, group, this.#difficultyLine, this.#difficultyNote)
    return section
  }

  #flourishSection(): HTMLElement {
    const section = element('section', 'bb-options-row bb-flourishes')
    const heading = element('h3', 'bb-options-row-name', 'Flourishes')
    heading.id = 'bb-flourishes-name'
    const group = element('div', 'bb-radios')
    group.setAttribute('role', 'radiogroup')
    group.setAttribute('aria-labelledby', heading.id)
    for (const choice of FLOURISH_CHOICES) {
      const radio = button('bb-radio bb-flourish-radio', FLOURISH_NAMES[choice])
      radio.setAttribute('role', 'radio')
      radio.dataset['flourishes'] = choice
      radio.addEventListener('click', () => {
        this.#options.chooseFlourishes?.(choice)
        this.refresh()
      })
      this.#flourishRadios.set(choice, radio)
      group.appendChild(radio)
    }
    this.#flourishLine = element('p', 'bb-options-line')
    section.append(heading, group, this.#flourishLine, element('p', 'bb-options-note', FLOURISH_KEPT_NOTE))
    return section
  }

  #refreshFlourishes(): void {
    const choice = this.#options.flourishes?.() ?? 'full'
    for (const [candidate, radio] of this.#flourishRadios) radio.setAttribute('aria-checked', String(candidate === choice))
    if (this.#flourishLine) this.#flourishLine.textContent = FLOURISH_LINES[choice]
  }

  #runSection(): HTMLElement {
    const section = element('section', 'bb-options-row bb-run')
    const heading = element('h3', 'bb-options-row-name', 'Run')
    const seedLine = element('div', 'bb-seed')
    this.#seedText = element('span', 'bb-seed-text')
    const copy = button('bb-seed-copy', 'Copy')
    copy.addEventListener('click', () => this.#copySeed())
    seedLine.append(this.#seedText, copy)
    const typed = element('div', 'bb-seed-typed')
    const field = element('input', 'bb-seed-field')
    field.type = 'text'
    field.placeholder = 'Play a seed'
    field.setAttribute('aria-label', 'Play a seed')
    field.autocomplete = 'off'
    field.spellcheck = false
    this.#seedField = field
    const playSeed = button('bb-seed-play', 'Play it')
    playSeed.addEventListener('click', () => this.#playTypedSeed())
    typed.append(field, playSeed)
    this.#seedSays = element('p', 'bb-options-note bb-seed-says')
    this.#seedSays.setAttribute('aria-live', 'polite')
    this.#runChoice = element('div', 'bb-radios bb-run-choice')
    this.#runChoice.setAttribute('role', 'radiogroup')
    this.#runChoice.setAttribute('aria-label', 'Which rounds the run plays')
    for (const [hive, words] of [[false, 'Play the worlds'], [true, 'Play my hive\'s rounds in order']] as const) {
      const radio = button('bb-radio bb-run-radio', words)
      radio.setAttribute('role', 'radio')
      radio.dataset['hiveRounds'] = String(hive)
      radio.addEventListener('click', () => {
        this.#options.setPlaysHiveRounds?.(hive)
        this.refresh()
      })
      this.#runChoice.appendChild(radio)
    }
    this.#runChanged = element('p', 'bb-options-note bb-run-changed', RUN_CHANGES_NOTE)
    section.append(heading, seedLine, typed, this.#seedSays, this.#runChoice, this.#runChanged)
    return section
  }

  /** Both bees on the title (nobody plays yet); in a game, the bees in it. */
  #slotsShown(): PlayerSlot[] {
    const game = this.#game
    return game.state === 'ready' || game.playerCount !== 1 ? [0, 1] : [0]
  }

  #beeSection(slot: PlayerSlot): HTMLElement {
    const section = element('section', 'bb-options-bee')
    section.dataset['slot'] = String(slot)
    section.setAttribute('aria-label', BEE_NAMES[slot])
    const heading = element('h3', 'bb-options-bee-name')
    const swatch = element('span', 'bb-options-swatch')
    swatch.style.background = BEE_TEXT_COLORS[slot]
    swatch.setAttribute('aria-hidden', 'true')
    heading.append(swatch, BEE_NAMES[slot])
    section.appendChild(heading)

    const switches = new Map<BeeSwitch, HTMLButtonElement>()
    for (const key of BEE_SWITCHES) {
      const control = button('bb-switch', '')
      control.setAttribute('role', 'switch')
      control.dataset['switch'] = key
      // What it does and whether it is found share a line, so the panel stays short.
      const line = element('span', 'bb-switch-line')
      line.append(element('span', 'bb-switch-does'), element('span', 'bb-switch-found', NOT_FOUND))
      control.append(element('span', 'bb-switch-name'), element('span', 'bb-switch-state'), line)
      control.addEventListener('click', () => this.#toggle(slot, key))
      switches.set(key, control)
      section.appendChild(control)
    }
    const range = element('p', 'bb-range')
    section.appendChild(range)
    this.#bees.push({ slot, switches, range })
    return section
  }

  // ── the difficulty and the run ──────────────────────────────────────────

  #refreshDifficulty(): void {
    const game = this.#game
    // The level changes only on the title or a finished game over.
    const between = game.state === 'ready' || (game.state === 'gameover' && game.continueTime <= 0)
    for (const [level, radio] of this.#radios) {
      radio.setAttribute('aria-checked', String(level === game.difficulty))
      if (between) radio.removeAttribute('aria-disabled')
      else radio.setAttribute('aria-disabled', 'true')
    }
    if (this.#difficultyLine) this.#difficultyLine.textContent = difficultyLineText(game.difficulty)
    if (this.#difficultyNote) this.#difficultyNote.hidden = between
  }

  #refreshRun(): void {
    const options = this.#options
    if (this.#seedText) {
      const seed = options.seed?.()
      this.#seedText.textContent = seed === undefined ? '' : writeRunSeed(seed)
    }
    const waiting = options.nextSeed?.() ?? null
    if (this.#seedSays) {
      const says = waiting !== null ? `The next run plays ${writeRunSeed(waiting)}` : this.#seedMessage
      this.#seedSays.textContent = says
      this.#seedSays.hidden = says === ''
    }
    const hive = options.hiveRounds?.() === true
    if (this.#runChoice) {
      this.#runChoice.hidden = !hive
      const inOrder = options.playsHiveRounds?.() === true
      for (const radio of this.#runChoice.querySelectorAll<HTMLElement>('.bb-run-radio')) {
        radio.setAttribute('aria-checked', String((radio.dataset['hiveRounds'] === 'true') === inOrder))
      }
    }
    if (this.#runChanged) this.#runChanged.hidden = options.partsChanged?.() !== true
  }

  #playTypedSeed(): void {
    const field = this.#seedField
    if (!field) return
    const seed = readRunSeed(field.value)
    if (seed === null) {
      this.#seedMessage = BAD_SEED_TEXT
    } else {
      this.#seedMessage = ''
      this.#options.playSeed?.(seed)
      field.value = ''
    }
    this.refresh()
  }

  #copySeed(): void {
    const text = this.#seedText?.textContent ?? ''
    if (!text) return
    try {
      void navigator.clipboard?.writeText?.(text)?.catch?.(() => undefined)
    } catch {
      // No clipboard here: the seed is still on screen to copy by hand.
    }
  }

  // ── changes ─────────────────────────────────────────────────────────────

  #toggle(slot: PlayerSlot, key: BeeSwitch): void {
    this.#game.setBeeSwitch(slot, key, !this.#game.beeSettings(slot).switches[key])
    this.refresh()
  }

  // ── focus ───────────────────────────────────────────────────────────────

  #focusables(): HTMLElement[] {
    if (!this.#element) return []
    // Controls inside a hidden row are not walked.
    return Array.from(this.#element.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(control => !control.closest('[hidden]'))
  }

  /** The next or previous control, wrapping round; from outside the panel, its first or last. */
  #moveFocus(direction: 1 | -1): void {
    const controls = this.#focusables()
    if (!controls.length) return
    const at = controls.indexOf(document.activeElement as HTMLElement)
    const next = at < 0
      ? (direction > 0 ? 0 : controls.length - 1)
      : (at + direction + controls.length) % controls.length
    controls[next].focus()
  }
}
