// games/bubble/engine/scoring.ts
//
// POINTS, EXTRA BEES, HONEY POTS, THE LETTERS OF HONEY, KEEPSAKE SETS AND
// THE SCORE'S SECRETS. Every point any system awards goes through addScore,
// so the extra-bee thresholds and the jar's pots are checked in one place.

import {
  DECIMAL_BASE, EXTRA_LIFE_EVERY, HONEY_JAR_MAX, HONEY_POINTS, KEEPSAKE_SET_BONUS, KEEPSAKE_TRIGGERS, LETTER_SCORE,
  LETTER_WORD, LUCKY_SECRETS, MAX_LIVES, SCORE_UNIT, TALLY_EVERY, TALLY_MOST, TALLY_TREATS, WORLD_WIDTH,
} from './constants.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import type { LuckySecret, PlayerSlot, RunState, Tally, World } from './types.js'
import { emitEvent, playerInSlot } from './world.js'

/** The score at which the extra bee after the one at `threshold` comes: the
 *  first is at EXTRA_LIFE_FIRST, then one at each multiple of EXTRA_LIFE_EVERY
 *  above it. */
export function nextExtraLifeAfter(threshold: number): number {
  return (Math.floor(threshold / EXTRA_LIFE_EVERY) + 1) * EXTRA_LIFE_EVERY
}

/** Add points to a bee's score, and as many to its honeyScore, the count the
 *  jar's pots are paid on (a continue never resets it). Each threshold
 *  crossed gives an extra bee. Each multiple of HONEY_POINTS the honeyScore
 *  passes puts a pot in the run's one jar, the same at every level; the jar
 *  holds HONEY_JAR_MAX at most, and honeyEarned counts only the pots it took.
 *  A bee that is out of the game scores nothing. */
export function addScore(world: World, slot: PlayerSlot, points: number): void {
  const player = playerInSlot(world, slot)
  // Infinite points would cross a threshold forever and never return.
  if (!player || player.phase === 'out' || !(points > 0) || !Number.isFinite(points)) return
  const before = player.honeyScore
  player.score += Math.round(points)
  player.honeyScore += Math.round(points)
  while (player.score >= player.nextExtraLife) {
    grantExtraLife(world, slot)
    player.nextExtraLife = nextExtraLifeAfter(player.nextExtraLife)
  }
  const pots = Math.floor(player.honeyScore / HONEY_POINTS) - Math.floor(before / HONEY_POINTS)
  if (pots <= 0) return
  const run = world.run
  const added = Math.max(0, Math.min(pots, HONEY_JAR_MAX - run.honey))
  run.honey += added
  run.honeyEarned += added
  emitEvent(world, { type: 'honey', player: slot, pots, jar: run.honey, x: boxCenterX(player.body), y: boxCenterY(player.body) })
}

/** Is every keepsake of the set `set` held this run? A held keepsake is
 *  written `<set>#<index>`, and a set has three. */
export function setHeld(run: RunState, set: string): boolean {
  return KEEPSAKE_TRIGGERS.every((_, index) => run.keepsakes.includes(keepsakeKey(set, index)))
}

/** How a held keepsake is written in the run: its set's id and its place in the set. */
export function keepsakeKey(set: string, index: number): string {
  return `${set}#${index}`
}

/** The bees hold a world's whole set (`set`, its world row id): each bee in
 *  the game gets an extra bee and KEEPSAKE_SET_BONUS, 'keepsake-set' is said
 *  at the bee that found the last, and the world's maze is owed when the bees
 *  have not been in it this run. A held keepsake never grows again, so this
 *  pays once a run. */
export function payKeepsakeSet(world: World, set: string, finder: PlayerSlot): void {
  for (const player of world.players) {
    if (player.phase === 'out') continue
    grantExtraLife(world, player.slot)
    addScore(world, player.slot, KEEPSAKE_SET_BONUS)
  }
  const bee = playerInSlot(world, finder)
  const x = bee ? boxCenterX(bee.body) : WORLD_WIDTH / 2
  const y = bee ? boxCenterY(bee.body) : world.viewTop
  emitEvent(world, { type: 'keepsake-set', world: set, x, y })
  if (!world.run.mazesEntered.includes(set)) world.run.mazeOwed = set
}

/** One more bee for this player (never more than MAX_LIVES). Announced only
 *  when a bee was really added, so nothing celebrates a full hive. */
export function grantExtraLife(world: World, slot: PlayerSlot): void {
  const player = playerInSlot(world, slot)
  if (!player || player.phase === 'out' || player.lives >= MAX_LIVES) return
  player.lives += 1
  emitEvent(world, { type: 'extra-life', player: slot })
}

/** The secret a score holds: when its tens and hundreds digits are alike and
 *  not 0 (…110, …220, … …990), the one LUCKY_SECRETS keeps at that digit;
 *  otherwise none. Every award is a multiple of SCORE_UNIT, so the digits
 *  read are the two above the score's last. */
export function luckySecretOf(score: number): LuckySecret | null {
  if (!Number.isFinite(score) || score < 0) return null
  const tens = Math.floor(score / SCORE_UNIT) % DECIMAL_BASE
  const hundreds = Math.floor(score / (SCORE_UNIT * DECIMAL_BASE)) % DECIMAL_BASE
  return tens === hundreds ? LUCKY_SECRETS[tens] ?? null : null
}

/** A won round's tally for a score (§1.171): when the sum of its decimal
 *  digits is above 0 and a multiple of TALLY_EVERY, the treat its tens digit
 *  names in TALLY_TREATS, sum / TALLY_EVERY of them, at most TALLY_MOST;
 *  otherwise none. Pure: no draw. */
export function tallyOf(score: number): Tally | null {
  if (!Number.isFinite(score) || score < 0) return null
  let sum = 0
  for (let rest = Math.floor(score); rest > 0; rest = Math.floor(rest / DECIMAL_BASE)) sum += rest % DECIMAL_BASE
  if (sum === 0 || sum % TALLY_EVERY !== 0) return null
  const tens = Math.floor(score / SCORE_UNIT) % DECIMAL_BASE
  return { sum, kind: TALLY_TREATS[tens], count: Math.min(sum / TALLY_EVERY, TALLY_MOST) }
}

/** A bee popped a letter bubble. The fifth different letter completes the
 *  word: an extra bee and the letters start over. In a normal round the round
 *  also ends at once (the game reads world.wordComplete after the step); the
 *  bonus room and the final round play on. */
export function collectLetter(world: World, slot: PlayerSlot, letter: number): void {
  const player = playerInSlot(world, slot)
  if (!player || player.phase === 'out' || !Number.isInteger(letter) || letter < 0 || letter >= LETTER_WORD.length) return
  player.letters[letter] = true
  emitEvent(world, { type: 'letter', player: slot, letter })
  addScore(world, slot, LETTER_SCORE)
  if (player.letters.every(Boolean)) {
    player.letters = player.letters.map(() => false)
    emitEvent(world, { type: 'word', player: slot })
    grantExtraLife(world, slot)
    world.wordComplete = true
  }
}
