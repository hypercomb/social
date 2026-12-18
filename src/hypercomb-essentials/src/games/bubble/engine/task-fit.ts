// games/bubble/engine/task-fit.ts
//
// WHICH TASK FITS WHICH ROUND, AND THE WORDS THE GAME SHOWS. The fits are
// derived from the constants, so a retune moves them with it. The texts live
// here once, so the HUD, the intro card, the look and the tooltip share them.
// In-game text stays English; a reader may translate it.

import type { ClimbLayout, EnemyKind, RoundDefinition } from '../rounds/round-format.js'
import { floorRowOf, parseRound, specialKindOf, standableSpans } from '../rounds/round-format.js'
import { LETTER_EVERY, QUICK_CLEAR_BASE, QUICK_CLEAR_PER_PEST, SPECIAL_EVERY } from './constants.js'
import type { KeepsakeTrigger, PassiveKind, PassiveState, PlayerSlot, StagedPerk, TaskWord } from './types.js'

/** What a task asks, as a card reads it. */
export interface TaskCardFields {
  readonly word: TaskWord
  readonly count: number
  readonly seconds: number
  readonly pest: EnemyKind | null
}

/** Each word's card: {count}, {seconds} and {pest} are filled in. */
export const TASK_CARDS: Readonly<Record<TaskWord, string>> = Object.freeze({
  chain: 'Chain {count} pests in {seconds} s',
  'quick-clear': 'Clear the round in {seconds} s',
  'no-floor': 'Clear it without touching the floor',
  letters: 'Catch {count} letters in {seconds} s',
  trap: 'Trap {count} {pest} in {seconds} s',
  'few-blows': 'Clear it with {count} blows or fewer',
  treats: 'Collect {count} treats in {seconds} s',
  bounces: 'Bounce on {count} bubbles in {seconds} s',
  unhurt: 'Clear it without a scratch',
  specials: 'Pop {count} special bubbles in {seconds} s',
})

/** A pest's name on a card, one and many. */
const PEST_NAMES: Readonly<Record<EnemyKind, readonly [string, string]>> = Object.freeze({
  ant: ['ant', 'ants'],
  beetle: ['beetle', 'beetles'],
  hopper: ['hopper', 'hoppers'],
  hornet: ['hornet', 'hornets'],
  wasp: ['wasp', 'wasps'],
  moth: ['moth', 'moths'],
  spider: ['spider', 'spiders'],
  'giant-hornet': ['giant hornet', 'giant hornets'],
})

/** Does this task fit this round? */
export function taskFits(task: TaskCardFields, definition: RoundDefinition): boolean {
  const round = parseRound(definition)
  const pests = round.enemies.length
  switch (task.word) {
    case 'chain': return pests >= task.count
    case 'quick-clear': return task.seconds >= QUICK_CLEAR_BASE + QUICK_CLEAR_PER_PEST * pests
    case 'no-floor': {
      const floor = floorRowOf(round.cells)
      return standableSpans(round.cells).some(span => span.row < floor)
    }
    case 'letters': return task.seconds >= LETTER_EVERY * (task.count + 1)
    case 'trap': return task.pest !== null && round.enemies.filter(enemy => enemy.kind === task.pest).length >= task.count
    case 'few-blows': return task.count >= pests + 2
    case 'treats': return task.count <= pests
    case 'bounces': return true
    case 'unhurt': return true
    case 'specials': return specialKindOf(definition.special) !== undefined && task.seconds >= SPECIAL_EVERY * task.count
    default: {
      const unhandled: never = task.word
      return unhandled
    }
  }
}

/** A task's card, its numbers filled in. */
export function taskCardText(task: TaskCardFields): string {
  const pest = task.pest ? PEST_NAMES[task.pest][task.count === 1 ? 0 : 1] : 'pests'
  return TASK_CARDS[task.word]
    .replace('{count}', String(task.count))
    .replace('{seconds}', String(task.seconds))
    .replace('{pest}', pest)
}

/** What makes a keepsake grow, as a hint reads it: {n} is the traps it takes. */
export const KEEPSAKE_HINTS: Readonly<Record<KeepsakeTrigger, string>> = Object.freeze({
  'chain-2': 'chain two pests',
  traps: 'trap {n} pests',
  'chain-3': 'chain three pests',
})

/** A keepsake's hint, with the traps it takes. */
export function keepsakeHintText(trigger: KeepsakeTrigger, traps: number): string {
  return KEEPSAKE_HINTS[trigger].replace('{n}', String(traps))
}

// ── passives ─────────────────────────────────────────────────────────────

/** Each passive's name, when no item row names it. */
export const PASSIVE_NAMES: Readonly<Record<PassiveKind, string>> = Object.freeze({ hushbell: 'Hushbell' })
export const PASSIVE_KEPT_TEXT = 'Kept through a lost life'
export const PASSIVE_SHARED_TEXT = 'Shared by both bees'

const rounds = (count: number): string => (count === 1 ? '1 round' : `${count} rounds`)

/** The intro note for a round whose pests sleep longer. `seconds` is a plain
 *  pest's nap, whole; `first`: the run's first such line; `passive`: the
 *  passive held, if any. */
export function trapHoldNoteText(seconds: number, first: boolean, passive: Readonly<PassiveState> | null): string {
  if (passive) {
    const more = passive.fresh ? passive.roundsLeft : passive.roundsLeft - 1
    const left = more <= 0 ? 'last round' : more === 1 ? '1 more round' : `${more} more rounds`
    return `${PASSIVE_NAMES[passive.kind]}: ${seconds} s naps, ${left}`
  }
  return first ? `Sleepy pests: ${seconds} s to gather a chain` : `Sleepy pests: ${seconds} s in a bubble`
}

/** How long a passive still lasts, as the tooltip says it. `roundInPlay`:
 *  the bees are in a numbered round, which counts it. */
export function passiveLeftText(passive: Readonly<PassiveState>, roundInPlay: boolean): string {
  if (roundInPlay && !passive.fresh) {
    const more = passive.roundsLeft - 1
    return more <= 0 ? 'This round only' : `This round and ${more} more`
  }
  return passive.roundsLeft === 1 ? 'The next round only' : `The next ${passive.roundsLeft} rounds`
}

/** The popup when a passive is taken; `changed` false says it did not lengthen. */
export function passivePopupText(kind: PassiveKind, roundsLeft: number, changed: boolean): string {
  return `${PASSIVE_NAMES[kind]}: ${changed ? '' : 'still '}${rounds(roundsLeft)}`
}

// ── perk stages and the shot range ───────────────────────────────────────

/** A staged perk's short name, for "Clover II!". */
export const STAGED_SHORT_NAMES: Readonly<Record<StagedPerk, string>> = Object.freeze({
  nectar: 'Nectar',
  shoe: 'Shoe',
  wings: 'Wings',
  umbrella: 'Umbrella',
  clover: 'Clover',
  mint: 'Mint',
  thistle: 'Thistle',
  rose: 'Rose',
  'reed-pipe': 'Reed pipe',
})

/** The shot ranges' names and letters, by stop. */
export const RANGE_STOP_NAMES: readonly string[] = Object.freeze(['Normal', 'Medium', 'Long'])
export const RANGE_STOP_LETTERS: readonly string[] = Object.freeze(['N', 'M', 'L'])

/** The key that changes a bee's range: L for one bee; / and E for two. */
export function rangeKeyText(playerCount: number, slot: PlayerSlot): string {
  if (playerCount < 2) return 'L'
  return slot === 0 ? '/' : 'E'
}

// ── goal climbs ──────────────────────────────────────────────────────────

/** A goal climb's line on its intro card. */
export function climbGoalText(climb: ClimbLayout): string {
  switch (climb.goal) {
    case 'keys': return `Gather the ${climb.keys.length} pollen keys, then climb to the hive door`
    case 'levers': return 'Pull the levers to open the wax gates. The hive door is at the top'
    case 'tide': return 'The honey tide is rising! Climb to the hive door'
    case 'carry': return 'Carry the royal jelly up to the hive door'
    default: {
      const unhandled: never = climb.goal
      return unhandled
    }
  }
}
