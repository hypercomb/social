// games/bubble/shell/options-panel.spec.ts
//
// The options panel against a real BubbleGame: the bees it shows, a row per
// switch in BEE_SWITCHES order with its words from the item rows, "not found
// yet" for a perk a bee has not found (its switch still works), switches
// acting on a click only, each bee's range line (no slider: the range is
// changed in play), the difficulty radios and their lines, the run's seed
// row and campaign choice, the Parts button, the focus walking round, and
// closing from "Play on" or a tap around the card.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { arenaRound } from '../engine/arena.test.js'
import { DIFFICULTY } from '../engine/constants.js'
import { BubbleGame } from '../engine/game.js'
import { BEE_SWITCHES, DIFFICULTIES, PERK_KINDS } from '../engine/types.js'
import type { BeeSwitch, Difficulty, PlannedItem, PlayerSlot } from '../engine/types.js'
import { writeRunSeed } from '../parts/run-seed.js'
import { FLOURISH_CHOICES, type FlourishChoice } from './chosen-difficulty.js'
import { BAD_SEED_TEXT, FLOURISH_KEPT_NOTE, FLOURISH_LINES, OptionsPanel, type OptionsPanelOptions } from './options-panel.js'

interface Opened {
  readonly panel: OptionsPanel
  readonly game: BubbleGame
  readonly onClose: ReturnType<typeof vi.fn>
  readonly root: HTMLElement
}

const panels: OptionsPanel[] = []

function newGame(): BubbleGame {
  return new BubbleGame({ rounds: [arenaRound()] })
}

function open(game: BubbleGame = newGame(), options: OptionsPanelOptions = {}): Opened {
  const onClose = vi.fn()
  const panel = new OptionsPanel(game, onClose, options)
  panels.push(panel)
  const root = panel.element!
  document.body.appendChild(root)
  return { panel, game, onClose, root }
}

afterEach(() => {
  for (const panel of panels.splice(0)) panel.dispose()
})

const sections = (root: HTMLElement): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>('.bb-options-bee'))
const switchOf = (root: HTMLElement, slot: PlayerSlot, key: BeeSwitch): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`.bb-options-bee[data-slot="${slot}"] [data-switch="${key}"]`)!
const notFound = (button: HTMLElement): boolean => !button.querySelector<HTMLElement>('.bb-switch-found')!.hidden
const rangeLine = (root: HTMLElement, slot: PlayerSlot): string =>
  root.querySelector<HTMLElement>(`.bb-options-bee[data-slot="${slot}"] .bb-range`)!.textContent ?? ''
const radioOf = (root: HTMLElement, level: Difficulty): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`[data-difficulty="${level}"]`)!
const row = (id: string, name: string, does: string, effect: string): PlannedItem =>
  ({ id, name, does, effect, look: effect, weight: 0 }) as PlannedItem

/** A key handed to the panel, as the overlay hands it. */
function key(panel: OptionsPanel, init: KeyboardEventInit): { used: boolean; event: KeyboardEvent } {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  return { used: panel.keyDown(event), event }
}

describe('the bees shown', () => {
  // Re-pinned (BUILD3 §1.152): ten switches and a range line, where nine switches and a distance slider were.
  it('shows both bees on the title, each with ten switches in order, no slider and a range line', () => {
    const { root } = open()
    const shown = sections(root)
    expect(shown.map(section => section.getAttribute('aria-label'))).toEqual(['Yellow bee', 'Blue bee'])
    for (const section of shown) {
      const switches = Array.from(section.querySelectorAll<HTMLButtonElement>('[role="switch"]'))
      expect(switches.map(button => button.dataset['switch'])).toEqual([...BEE_SWITCHES])
      for (const button of switches) {
        expect(button.tagName).toBe('BUTTON')
        expect(button.type).toBe('button')
        expect(button.getAttribute('aria-checked')).toBe('true')
      }
      expect(switches).toHaveLength(10)
      expect(section.querySelector('[role="slider"]')).toBeNull()
      expect(section.querySelector('.bb-range')!.textContent).toBe('Shot range: Normal. Find the reed pipe to unlock Medium and Long.')
    }
    // The seed field is the panel's one text field.
    expect(Array.from(root.querySelectorAll('input')).map(input => input.className)).toEqual(['bb-seed-field'])
    expect(root.getAttribute('role')).toBe('dialog')
    expect(root.getAttribute('aria-modal')).toBe('true')
  })

  it('shows only the bees in the game once one is under way', () => {
    const one = newGame()
    one.start(1)
    expect(sections(open(one).root).map(section => section.dataset['slot'])).toEqual(['0'])
    const two = newGame()
    two.start(2)
    expect(sections(open(two).root).map(section => section.dataset['slot'])).toEqual(['0', '1'])
  })

  it('says which Shift each bee runs on in a two-bee game, and plain Shift otherwise', () => {
    const shoeWords = (root: HTMLElement, slot: PlayerSlot): string =>
      switchOf(root, slot, 'shoe').querySelector('.bb-switch-does')!.textContent ?? ''
    const title = open().root
    expect(shoeWords(title, 0)).toBe('Shift runs')
    const two = newGame()
    two.start(2)
    const root = open(two).root
    expect(shoeWords(root, 0)).toBe('right Shift runs')
    expect(shoeWords(root, 1)).toBe('left Shift runs')
  })
})

describe('the switches', () => {
  it('says "not found yet" for every perk on the title, never for the high jump, and the switches still work', () => {
    const { root, game } = open()
    expect(notFound(switchOf(root, 0, 'high-jump'))).toBe(false)
    for (const perk of PERK_KINDS) {
      expect(notFound(switchOf(root, 0, perk)), perk).toBe(true)
      expect(switchOf(root, 0, perk).getAttribute('aria-disabled')).toBeNull()
    }
    switchOf(root, 1, 'wings').click()
    expect(game.beeSettings(1).switches.wings).toBe(false)
    expect(switchOf(root, 1, 'wings').getAttribute('aria-checked')).toBe('false')
    expect(switchOf(root, 1, 'wings').textContent).toContain('Off')
  })

  it('drops "not found yet" for a perk the bee holds', () => {
    const game = newGame()
    game.start(1)
    game.players[0].powers.clover = true
    const { root } = open(game)
    expect(notFound(switchOf(root, 0, 'clover'))).toBe(false)
    expect(notFound(switchOf(root, 0, 'wings'))).toBe(true)
  })

  it('switches on a click and back on the next, for that bee only, reaching the bee in play', () => {
    const game = newGame()
    game.start(2)
    const { root } = open(game)
    const nectar = switchOf(root, 0, 'nectar')
    nectar.click()
    expect(game.beeSettings(0).switches.nectar).toBe(false)
    expect(game.players[0].settings.switches.nectar).toBe(false)
    expect(game.beeSettings(1).switches.nectar).toBe(true)
    expect(nectar.getAttribute('aria-checked')).toBe('false')
    nectar.click()
    expect(game.beeSettings(0).switches.nectar).toBe(true)
    expect(nectar.getAttribute('aria-checked')).toBe('true')
    expect(nectar.textContent).toContain('On')
    switchOf(root, 0, 'high-jump').click()
    expect(game.beeSettings(0).switches['high-jump']).toBe(false)
  })

  it('acts on the click only: Space and Enter are left to the button, which clicks', () => {
    const { panel, root, game } = open()
    const mint = switchOf(root, 0, 'mint')
    mint.focus()
    for (const init of [{ key: ' ', code: 'Space' }, { key: 'Enter', code: 'Enter' }]) {
      const { used, event } = key(panel, init)
      expect(used).toBe(false)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(game.beeSettings(0).switches.mint).toBe(true)
  })
})

describe('the words from the item rows', () => {
  it('names each switch and says what it does from the rows, the high jump included', () => {
    const { panel, root } = open()
    panel.setItems([row('hj', 'High jump', 'hold jump to rise higher', 'high-jump'), row('m', 'Mint', 'blow quicker', 'mint')])
    expect(switchOf(root, 0, 'mint').querySelector('.bb-switch-name')!.textContent).toBe('Mint')
    expect(switchOf(root, 0, 'mint').querySelector('.bb-switch-does')!.textContent).toBe('blow quicker')
    expect(switchOf(root, 1, 'high-jump').querySelector('.bb-switch-does')!.textContent).toBe('hold jump to rise higher')
    panel.setItems([row('m2', 'Peppermint', 'blows quicker still', 'mint')])
    expect(switchOf(root, 0, 'mint').querySelector('.bb-switch-name')!.textContent).toBe('Peppermint')
    expect(switchOf(root, 0, 'mint').querySelector('.bb-switch-does')!.textContent).toBe('blows quicker still')
  })

  it('names a switch with no row in the plan by the built-in row', () => {
    const { panel, root } = open()
    panel.setItems([])
    expect(switchOf(root, 0, 'reed-pipe').querySelector('.bb-switch-name')!.textContent).toBe('Reed pipe')
    expect(switchOf(root, 0, 'high-jump').querySelector('.bb-switch-name')!.textContent).toBe('High jump')
  })

  it('adds no switch for the hushbell row or the waggle compass row', () => {
    const { panel, root } = open()
    panel.setItems([row('bell', 'Hushbell', 'Trapped pests sleep far longer', 'hushbell'), row('compass', 'Waggle compass', 'aims', 'waggle-compass')])
    for (const section of sections(root)) expect(section.querySelectorAll('[role="switch"]')).toHaveLength(BEE_SWITCHES.length)
    expect(root.textContent).not.toContain('Hushbell')
    expect(root.textContent).not.toContain('Waggle compass')
  })
})

describe('the shot range', () => {
  it('says how to unlock it without the reed, and the stop and keys with it', () => {
    const game = newGame()
    game.start(1)
    const { panel, root } = open(game)
    expect(rangeLine(root, 0)).toBe('Shot range: Normal. Find the reed pipe to unlock Medium and Long.')
    game.players[0].powers['reed-pipe'] = true
    game.players[0].rangeStop = 2
    panel.refresh()
    expect(rangeLine(root, 0)).toBe('Shot range: Long. Change it as you play: L, pad Y or the range button.')
    game.players[0].rangeStop = 1
    panel.refresh()
    expect(rangeLine(root, 0)).toContain('Shot range: Medium.')
    switchOf(root, 0, 'reed-pipe').click()
    expect(rangeLine(root, 0)).toBe('Shot range: Normal. Find the reed pipe to unlock Medium and Long.')
  })

  it('names each bee\'s own key in a two-bee game', () => {
    const game = newGame()
    game.start(2)
    for (const player of game.players) {
      player.powers['reed-pipe'] = true
      player.rangeStop = 1
    }
    const { root } = open(game)
    expect(rangeLine(root, 0)).toBe('Shot range: Medium. Change it as you play: /, pad Y or the range button.')
    expect(rangeLine(root, 1)).toBe('Shot range: Medium. Change it as you play: E, pad Y or the range button.')
  })

  it('has a hint with no "← →" sentence, and says the difficulty is kept and the switches are not', () => {
    const hint = open().root.querySelector('.bb-options-hint')!.textContent ?? ''
    expect(hint).toBe('Tab moves, Space switches. P or Esc plays on. The difficulty is kept for next time; the switches are not.')
    expect(hint).not.toContain('←')
  })
})

describe('the difficulty', () => {
  it('is a radio group of four, the game\'s level checked, with that level\'s line', () => {
    const { root } = open()
    const group = root.querySelector('[role="radiogroup"]')!
    const radios = Array.from(group.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
    expect(radios.map(radio => radio.textContent)).toEqual(['Easy', 'Normal', 'Hard', 'Extreme'])
    expect(radios.map(radio => radio.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
    expect(root.querySelector('.bb-difficulty .bb-options-line')!.textContent).toBe('3 lives, unlimited continues')
  })

  it('builds each line from the level\'s row, Extreme\'s included', () => {
    const lines: Record<Difficulty, string> = {
      easy: '5 lives, perks kept, slower pests, more time, weaker bosses',
      normal: '3 lives, unlimited continues',
      hard: '2 lives, 3 continues a world, faster pests, less time, quicker bosses',
      extreme: '2 lives, 3 continues a world, fierce pests and bosses, less time, more specials. A pest beaten without a bubble scores double and drops a finer treat.',
    }
    for (const level of DIFFICULTIES) {
      const game = newGame()
      game.chooseDifficulty(level)
      const { root } = open(game)
      expect(root.querySelector('.bb-difficulty .bb-options-line')!.textContent).toBe(lines[level])
      expect(lines[level]).toContain(`${DIFFICULTY[level].lives} lives`)
    }
  })

  it('hands a click to the overlay, the checked radio included, and shows what the game took', () => {
    const game = newGame()
    const chooseDifficulty = vi.fn((level: Difficulty) => { game.chooseDifficulty(level) })
    const { root } = open(game, { chooseDifficulty })
    radioOf(root, 'normal').click()
    expect(chooseDifficulty).toHaveBeenLastCalledWith('normal')
    radioOf(root, 'extreme').click()
    expect(chooseDifficulty).toHaveBeenLastCalledWith('extreme')
    expect(radioOf(root, 'extreme').getAttribute('aria-checked')).toBe('true')
    expect(radioOf(root, 'normal').getAttribute('aria-checked')).toBe('false')
  })

  it('follows the game\'s level when it changes outside the panel', () => {
    const { panel, root, game } = open()
    game.chooseDifficulty('hard')
    panel.refresh()
    expect(radioOf(root, 'hard').getAttribute('aria-checked')).toBe('true')
    expect(root.querySelector('.bb-difficulty .bb-options-line')!.textContent).toContain('quicker bosses')
  })

  it('is aria-disabled mid-run, with the note, and enabled on the title', () => {
    const title = open().root
    expect(radioOf(title, 'hard').getAttribute('aria-disabled')).toBeNull()
    expect(title.querySelector<HTMLElement>('.bb-difficulty .bb-options-note')!.hidden).toBe(true)
    const game = newGame()
    game.start(1)
    const { root } = open(game)
    for (const level of DIFFICULTIES) expect(radioOf(root, level).getAttribute('aria-disabled')).toBe('true')
    const note = root.querySelector<HTMLElement>('.bb-difficulty .bb-options-note')!
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Change it on the title screen, between games.')
  })
})

describe('the run', () => {
  it('shows the seed in its written form, and copies it', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      const { root } = open(newGame(), { seed: () => 123456789 })
      expect(root.querySelector('.bb-seed-text')!.textContent).toBe(writeRunSeed(123456789))
      root.querySelector<HTMLButtonElement>('.bb-seed-copy')!.click()
      expect(writeText).toHaveBeenCalledWith(writeRunSeed(123456789))
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('plays a typed seed next, by Enter or the button, and says so', () => {
    let next: number | null = null
    const playSeed = vi.fn((seed: number) => { next = seed })
    const { panel, root } = open(newGame(), { seed: () => 1, playSeed, nextSeed: () => next })
    const field = root.querySelector<HTMLInputElement>('.bb-seed-field')!
    field.value = '37q-3mzp'
    field.focus()
    const { used, event } = key(panel, { key: 'Enter', code: 'Enter' })
    expect(used).toBe(true)
    expect(event.defaultPrevented).toBe(true)
    expect(playSeed).toHaveBeenCalledTimes(1)
    expect(writeRunSeed(playSeed.mock.calls[0][0])).toBe('37Q-3MZP')
    expect(root.querySelector('.bb-seed-says')!.textContent).toBe('The next run plays 37Q-3MZP')
    field.value = '0000001'
    root.querySelector<HTMLButtonElement>('.bb-seed-play')!.click()
    expect(playSeed).toHaveBeenLastCalledWith(1)
  })

  it('says what a seed is when a typed one is not one, and plays nothing', () => {
    const playSeed = vi.fn()
    const { root } = open(newGame(), { playSeed })
    const field = root.querySelector<HTMLInputElement>('.bb-seed-field')!
    field.value = 'nope'
    root.querySelector<HTMLButtonElement>('.bb-seed-play')!.click()
    expect(playSeed).not.toHaveBeenCalled()
    expect(root.querySelector('.bb-seed-says')!.textContent).toBe(BAD_SEED_TEXT)
    expect(BAD_SEED_TEXT).toBe('A seed is seven letters and digits')
  })

  it('leaves letters typed in the seed field to the field', () => {
    const { panel, root } = open()
    const field = root.querySelector<HTMLInputElement>('.bb-seed-field')!
    field.focus()
    for (const init of [{ key: 'k', code: 'KeyK' }, { key: ' ', code: 'Space' }, { key: 'ArrowLeft', code: 'ArrowLeft' }]) {
      const { used, event } = key(panel, init)
      expect(used).toBe(false)
      expect(event.defaultPrevented).toBe(false)
    }
  })

  it('offers the hive\'s rounds in order only when the hive has rounds, the worlds by default', () => {
    const without = open(newGame(), { hiveRounds: () => false }).root
    expect(without.querySelector<HTMLElement>('.bb-run-choice')!.hidden).toBe(true)
    let inOrder = false
    const setPlaysHiveRounds = vi.fn((on: boolean) => { inOrder = on })
    const { root } = open(newGame(), { hiveRounds: () => true, playsHiveRounds: () => inOrder, setPlaysHiveRounds })
    const choice = root.querySelector<HTMLElement>('.bb-run-choice')!
    expect(choice.hidden).toBe(false)
    const [worlds, hive] = Array.from(choice.querySelectorAll<HTMLButtonElement>('[role="radio"]'))
    expect([worlds.textContent, hive.textContent]).toEqual(['Play the worlds', 'Play my hive\'s rounds in order'])
    expect(worlds.getAttribute('aria-checked')).toBe('true')
    hive.click()
    expect(setPlaysHiveRounds).toHaveBeenLastCalledWith(true)
    expect(hive.getAttribute('aria-checked')).toBe('true')
    expect(worlds.getAttribute('aria-checked')).toBe('false')
  })

  it('says changes apply at the next run when the parts changed mid-run', () => {
    let changed = false
    const { panel, root } = open(newGame(), { partsChanged: () => changed })
    const note = root.querySelector<HTMLElement>('.bb-run-changed')!
    expect(note.hidden).toBe(true)
    changed = true
    panel.refresh()
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Changes apply at the next run')
  })

  it('shows the Parts button only while the look is on, and opens it', () => {
    expect(open().root.querySelector('.bb-options-look')).toBeNull()
    const openParts = vi.fn()
    const { root } = open(newGame(), { openParts })
    const parts = root.querySelector<HTMLButtonElement>('.bb-options-look')!
    expect(parts.textContent).toBe('Parts')
    parts.click()
    expect(openParts).toHaveBeenCalledTimes(1)
  })
})

describe('the keys and the focus', () => {
  // Re-pinned (BUILD3 §1.152): the walk runs over the controls that remain:
  // the four radios, the seed row, each bee's ten switches and "Play on".
  // Re-pinned again (§1.195): the three Flourishes radios join the walk.
  it('puts the focus on the first control, and walks the controls with Tab and the arrows, wrapping round', () => {
    const { panel, root } = open()
    const controls = Array.from(root.querySelectorAll<HTMLElement>('.bb-radio, .bb-seed-copy, .bb-seed-field, .bb-seed-play, .bb-switch, .bb-options-play'))
      .filter(control => !control.closest('[hidden]'))
    const last = DIFFICULTIES.length + FLOURISH_CHOICES.length + 3 + 2 * BEE_SWITCHES.length
    expect(controls).toHaveLength(last + 1)
    panel.focus()
    expect(document.activeElement).toBe(radioOf(root, 'easy'))
    const tab = key(panel, { key: 'Tab' })
    expect(tab.used).toBe(true)
    expect(tab.event.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(controls[1])
    key(panel, { key: 'ArrowUp' })
    key(panel, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(controls[last])
    expect(controls[last].textContent).toBe('Play on')
    key(panel, { key: 'Tab' })
    expect(document.activeElement).toBe(controls[0])
    for (let i = 0; i < DIFFICULTIES.length + FLOURISH_CHOICES.length + 3; i++) key(panel, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(switchOf(root, 0, 'high-jump'))
  })

  it('never walks into the run choice while it is hidden', () => {
    const { panel, root } = open(newGame(), { hiveRounds: () => false })
    panel.focus()
    for (let i = 0; i < 40; i++) {
      key(panel, { key: 'Tab' })
      expect(root.querySelector('.bb-run-choice')!.contains(document.activeElement)).toBe(false)
    }
  })

  it('brings the focus in from outside on Tab: forward to the first control, back to the last', () => {
    const { panel, root } = open()
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    try {
      outside.focus()
      key(panel, { key: 'Tab' })
      expect(document.activeElement).toBe(radioOf(root, 'easy'))
      outside.focus()
      key(panel, { key: 'Tab', shiftKey: true })
      expect(document.activeElement).toBe(root.querySelector('.bb-options-play'))
    } finally {
      outside.remove()
    }
  })

  it('knows the events that happen inside it', () => {
    const { panel, root } = open()
    const inside = new Event('wheel', { bubbles: true })
    switchOf(root, 0, 'thistle').dispatchEvent(inside)
    expect(panel.holds(inside)).toBe(true)
    const outside = new Event('wheel', { bubbles: true })
    document.body.dispatchEvent(outside)
    expect(panel.holds(outside)).toBe(false)
  })
})

describe('closing', () => {
  it('asks to close from "Play on", and from close()', () => {
    const { panel, root, onClose } = open()
    root.querySelector<HTMLButtonElement>('.bb-options-play')!.click()
    expect(onClose).toHaveBeenCalledTimes(1)
    panel.close()
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('asks to close from a tap on the dimmed garden around the card, never from one on the card or a drag out of it', () => {
    const { root, onClose } = open()
    const card = root.querySelector<HTMLElement>('.bb-options-card')!
    const tap = (down: Element, click: Element): void => {
      down.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }))
      click.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }
    tap(card, card)
    tap(switchOf(root, 0, 'rose'), switchOf(root, 0, 'rose'))
    // A press on the card let go over the garden clicks the panel itself.
    tap(switchOf(root, 0, 'mint'), root)
    tap(card, root)
    expect(onClose).not.toHaveBeenCalled()
    tap(root, root)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the page when disposed, harmlessly twice, and takes no more keys', () => {
    const { panel, root } = open()
    panel.dispose()
    panel.dispose()
    expect(root.isConnected).toBe(false)
    expect(panel.element).toBeNull()
    expect(key(panel, { key: 'Tab' }).used).toBe(false)
  })
})

describe('the flourishes (§1.195)', () => {
  const flourishRadio = (root: HTMLElement, choice: FlourishChoice): HTMLButtonElement =>
    root.querySelector<HTMLButtonElement>(`.bb-flourish-radio[data-flourishes="${choice}"]`)!

  it('is a radio group of Full, No flash and Off, the choice checked, with its line and a kept note', () => {
    const { root } = open(newGame(), { flourishes: () => 'no-flash' })
    const section = root.querySelector<HTMLElement>('.bb-flourishes')!
    expect(section.querySelector('.bb-options-row-name')!.textContent).toBe('Flourishes')
    const radios = Array.from(section.querySelectorAll<HTMLButtonElement>('[role="radiogroup"] [role="radio"]'))
    expect(radios.map(radio => radio.textContent)).toEqual(['Full', 'No flash', 'Off'])
    expect(radios.map(radio => radio.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(section.querySelector('.bb-options-line')!.textContent).toBe(FLOURISH_LINES['no-flash'])
    expect(section.querySelector('.bb-options-note')!.textContent).toBe(FLOURISH_KEPT_NOTE)
  })

  it('hands a click to the overlay and shows the choice it kept', () => {
    let kept: FlourishChoice = 'full'
    const chooseFlourishes = vi.fn((choice: FlourishChoice) => { kept = choice })
    const { root } = open(newGame(), { flourishes: () => kept, chooseFlourishes })
    flourishRadio(root, 'off').click()
    expect(chooseFlourishes).toHaveBeenLastCalledWith('off')
    expect(flourishRadio(root, 'off').getAttribute('aria-checked')).toBe('true')
    expect(flourishRadio(root, 'full').getAttribute('aria-checked')).toBe('false')
    expect(root.querySelector('.bb-flourishes .bb-options-line')!.textContent).toBe(FLOURISH_LINES.off)
  })
})
