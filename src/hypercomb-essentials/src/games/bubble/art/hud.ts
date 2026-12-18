// games/bubble/art/hud.ts
//
// THE SCORE BAR across the top of the frame, and a boss's health meter under
// it. The bar is HUD_HEIGHT tall and SCREEN_WIDTH wide, drawn in frame
// units: the yellow bee on the left, the blue bee mirrored on the right, the
// round and the best score between them. Each bee shows its score, its lives
// (one icon a bee), the row of what it holds (its perks, the waggle compass
// and the wax shield, packed against the letters; a perk switched off in the
// options is dimmed) and the letters of HONEY it holds, the collected ones
// lit. A perk at stage II or III wears a numeral tab, the reed pipe its range
// letter; the wings show how much bar is left. While the thistle's fan stirs
// the pests, violet spikes ring the stirring bee's thistle icon. A one-bee
// game leaves the blue side quiet.
//
// Under the bar, at the top of the play area: the round's task line, a goal
// climb's strip, the honey jar and the round's charm mark; and down the left
// wall column, the hive's passive shelf.

import { HUD_HEIGHT, ITEM_BLINK, ITEM_FAMILY, LETTER_WORD, SCREEN_WIDTH, TILE, TIDE_WARN_ROWS } from '../engine/constants.js'
import type {
  BossState, DetourKind, Difficulty, GameReadout, ItemFamily, ItemState, PassiveState, PerkKind, PlayerSlot, PlayerState,
} from '../engine/types.js'
import { PERK_KINDS } from '../engine/types.js'
import type { BossKind } from '../rounds/round-format.js'
import { perkOn, rangeStopOf } from '../engine/world.js'
import { RANGE_STOP_LETTERS, taskCardText } from '../engine/task-fit.js'
import { roundLabel } from '../rounds/campaign.js'
import { drawBeeIcon } from './bee-sprite.js'
import { drawClimbIcon } from './climb-sprites.js'
import type { ClimbIconKind } from './climb-sprites.js'
import { drawPassiveIcon, drawPowerIcon, drawTreatIcon } from './item-sprites.js'
import {
  BEE_TEXT_COLORS, drawSceneText, EXTREME_TEXT_COLOR, lookOfWorld, POWER_GOLD, SCENE_INK, sceneFont, STIR_VIOLET,
} from './palette.js'

/** "1,234,560": whole points, grouped by threes. */
export function formatScore(value: number): string {
  const digits = String(Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)))
  let text = ''
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) text += ','
    text += digits[i]
  }
  return text
}

// Scores change a few times a second, frames sixty: keep the last text of
// each figure so a frame builds no strings. Keyed on the prefix as well, so
// a new level's prefix over the same value is drawn anew.
const memoValues = [-1, -1, -1]
const memoPrefixes = ['', '', '']
const memoTexts = ['', '', '']
function memoScore(index: number, value: number, prefix: string): string {
  if (memoValues[index] !== value || memoPrefixes[index] !== prefix) {
    memoValues[index] = value
    memoPrefixes[index] = prefix
    memoTexts[index] = prefix + formatScore(value)
  }
  return memoTexts[index]
}

/** What the bar reads inside a detour: its name, never a number. A boss
 *  detour on the run's last round reads FINAL_BOSS_LABEL. */
export const DETOUR_LABELS: Readonly<Record<DetourKind, string>> = Object.freeze({
  maze: 'Hive maze', wander: 'Wandering boss', bonus: 'Bonus room', boss: 'World boss', gem: 'Gem room', shop: 'Honey shop',
})
/** The world boss after the run's last round. */
export const FINAL_BOSS_LABEL = 'Final boss'

/** How the round in play is announced. A detour by its name (the boss after
 *  the run's last round as the final boss). Otherwise a round that is not
 *  the campaign's entry there (a flat gem room) by its own kind, matched by
 *  id: the hive can send a fresh copy of the round in play. */
export function roundInPlayLabel(game: GameReadout): string {
  if (game.detour !== null) {
    return game.detour === 'boss' && game.roundIndex === game.rounds.length - 1 ? FINAL_BOSS_LABEL : DETOUR_LABELS[game.detour]
  }
  const definition = game.world.definition
  return game.rounds[game.roundIndex]?.id === definition.id
    ? roundLabel(game.rounds, game.roundIndex)
    : roundLabel([definition], 0)
}

/** Each boss's name, on its health meter. */
export const BOSS_NAMES: Readonly<Record<BossKind, string>> = Object.freeze({
  'wax-moth': 'Wax moth',
  'stag-beetle': 'Stag beetle',
  caterpillar: 'Caterpillar',
  bullfrog: 'Bullfrog',
  mantis: 'Praying mantis',
  'orb-spider': 'Orb spider',
  'storm-cloud': 'Storm cloud',
  'japanese-hornet': 'Giant Japanese hornet',
})

/** The BEST line's words by the level played (or chosen, on the title). Normal's is today's. */
export const BEST_PREFIXES: Readonly<Record<Difficulty, string>> = Object.freeze({
  easy: 'EASY BEST ', normal: 'BEST ', hard: 'HARD BEST ', extreme: 'EXTREME BEST ',
})

/** Each item family's word, for the tooltip's "Weapon: thistle" (§1.183). */
export const FAMILY_WORDS: Readonly<Record<ItemFamily, string>> = Object.freeze({
  weapon: 'Weapon', speed: 'Speed', mobility: 'Mobility', strike: 'Strike',
})

/** What a bee's row of icons may show: its perks, the waggle compass and the wax shield. */
export type HeldPower = PerkKind | 'waggle-compass' | 'wax-shield'

/** The family word of what a row icon shows; null for the dealt items (the compass, the reed pipe). */
export function familyWordOf(power: HeldPower): string | null {
  switch (power) {
    case 'waggle-compass': case 'reed-pipe': return null
    case 'nectar': case 'shoe': case 'wings': case 'umbrella': case 'clover': case 'mint': case 'thistle': case 'rose':
    case 'wax-shield':
      return FAMILY_WORDS[ITEM_FAMILY[power]]
    default: {
      const unhandled: never = power
      return unhandled
    }
  }
}

/** One icon the HUD drew this frame, in frame units (the 512 x 448 screen). */
export interface PerkIconBox {
  readonly slot: PlayerSlot
  readonly power: HeldPower
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** One plate of the passive shelf, in frame units. */
export interface PassiveIconBox {
  readonly passive: Readonly<PassiveState>
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const MAX_LIFE_ICONS = 6
/** The lives row: the yellow bee's first icon, how far apart, how big, and its height. */
const LIFE_START = 15
const LIFE_STEP = 11
const LIFE_SIZE = 10
const LIVES_Y = 24.5
/** How far a bee icon reaches from its centre, for its size (measured from its drawing). */
const LIFE_REACH = 0.55
/** The perk icons share the lives row, a hair lower: small enough to clear
 *  the score above and the edge line below, this far apart, and packed
 *  against PERK_EDGE on the yellow side (mirrored for the blue), which is
 *  where the HONEY letters begin at their widest. A perk icon reaches
 *  PERK_REACH from its centre (the widest, the wings, 10.1 of its 16 units). */
const PERK_SIZE = 7.5
const PERK_Y = 24.9
const PERK_STEP = 9
const PERK_EDGE = 117
const PERK_REACH = PERK_SIZE * 0.64
/** When the lives are counted ("×n" beside one icon), the row keeps right of
 *  this: past the count's widest text, "×99" at sceneFont(9). A row too long
 *  for it is drawn smaller, all of it by one share. */
const ROW_FLOOR = 41
/** A perk switched off in the options is drawn this faint. */
const SWITCHED_OFF_ALPHA = 0.35
/** The wings icon's drained share is shaded in ink this dark, blinking this often while spent. */
const WING_GAUGE_SHADE = 0.6
/** A stage's numeral tab, and the reed's range letter: this size, outlined this wide. */
const TAB_FONT = 6
const TAB_OUTLINE = 1.6
/** The tab's baseline sits this far into the icon's top, so its outline clears
 *  the score above; its room is a step wide, this tall above the icon's top
 *  and this far into it. */
const TAB_SINK = 1
const TAB_RISE = 6.5
const TAB_DROP = 2
/** The glint on a stage-III reed letter: where, past the letter's middle, and how big. */
const TAB_GLINT_X = 2.4
const TAB_GLINT_RADIUS = 0.8
/** The stir's spikes behind the thistle icon: six, pointing up, down and to
 *  the four diagonals (never level, where the neighbours sit), from
 *  STIR_SPIKE_BASE out to STIR_SPIKE_TIP, which grows by STIR_SPIKE_GROW at
 *  the top of the pulse. The tip stays inside PERK_REACH across and above the
 *  bar's edge line below; the base is STIR_SPIKE_WIDTH wide. */
const STIR_SPIKES = 6
const STIR_SPIKE_BASE = 2.4
const STIR_SPIKE_TIP = 3.9
const STIR_SPIKE_GROW = 0.5
const STIR_SPIKE_WIDTH = 1.3
const LETTER_RADIUS = 6.6
const LETTER_STEP = 13.5
/** Where each bee's HONEY row starts: after the yellow score, before the blue. */
const LETTERS_X: readonly [number, number] = [126, SCREEN_WIDTH - 126 - LETTER_STEP * (LETTER_WORD.length - 1)]

/** The passive shelf (§1.109): plates hung from the bar down the left wall column. */
const PASSIVE_X = 8
const PASSIVE_LEFT = 1
const PASSIVE_WIDTH = 14
const PASSIVE_HEIGHT = 34
const PASSIVE_STEP = 38
const PASSIVE_CORNER = 3
/** The plate's hit box: the whole column, and this far under its foot. */
const PASSIVE_BOX_WIDTH = 18
const PASSIVE_BOX_BELOW = 6
/** A plate's rim glints this often (times a second) while a bee is dying. */
const PASSIVE_GLINT_RATE = 4
/** The shelf is drawn this faint on the continue screen. */
const PASSIVE_DIMMED = 0.5

/** The line under the bar: its middle's height. */
const STATUS_Y = HUD_HEIGHT + 9
const STATUS_FONT = 8
const STATUS_TEXT = '#fff4d0'
/** A missed task's line is drawn this faint. */
const TASK_MISSED_ALPHA = 0.4
/** The goal strip's icons: this size, this far apart. */
const STRIP_ICON = 9
const STRIP_GAP = 3
/** The tide's bar: this long and thick, full when the tide is at the feet,
 *  empty at TIDE_BAR_ROWS rows below them. */
const TIDE_BAR_WIDTH = 24
const TIDE_BAR_HEIGHT = 4
const TIDE_BAR_ROWS = TIDE_WARN_ROWS * 4
const TIDE_AMBER = '#ffb32e'
const TIDE_NEAR = '#ff6a4a'
/** The honey jar and the charm mark, at the play area's top right, inside the wall. */
const JAR_RIGHT = SCREEN_WIDTH - TILE - 3
const JAR_POT = 9
const JAR_FONT = 9
const CHARM_SIZE = 9
const CHARM_WAITING_ALPHA = 0.45

function playerIn(players: readonly PlayerState[], slot: PlayerSlot): PlayerState | null {
  for (const player of players) if (player.slot === slot) return player
  return null
}

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

/** A pointy-topped hexagon. */
function addHex(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 6 + (Math.PI / 3) * i
    if (i === 0) ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
    else ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
  }
  ctx.closePath()
}

function drawLetters(ctx: CanvasRenderingContext2D, player: PlayerState, time: number, glow: ((slot: PlayerSlot, letter: number) => number) | null): void {
  const x0 = LETTERS_X[player.slot]
  const y = HUD_HEIGHT / 2 - 0.5
  ctx.font = sceneFont(8.5, 900)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < LETTER_WORD.length; i++) {
    const x = x0 + i * LETTER_STEP
    const lit = player.letters[i] === true
    const fresh = glow ? glow(player.slot, i) : 0
    const r = LETTER_RADIUS * (1 + fresh * 0.35 * Math.abs(Math.sin(time * 14)))
    ctx.beginPath()
    addHex(ctx, x, y, r)
    ctx.fillStyle = lit ? (fresh > 0 ? '#fff3b0' : '#ffc92e') : 'rgba(0, 0, 0, 0.3)'
    ctx.fill()
    ctx.lineWidth = lit ? 1.4 : 1
    ctx.strokeStyle = lit ? SCENE_INK : 'rgba(255, 255, 255, 0.22)'
    ctx.stroke()
    ctx.fillStyle = lit ? '#5a3200' : 'rgba(255, 255, 255, 0.32)'
    ctx.fillText(LETTER_WORD[i], x, y + 0.6)
  }
}

/** Does this bee's thistle stir the round? It holds it switched on while the round is stirred. */
function stirsTheRound(player: PlayerState, stir: number): boolean {
  return stir > 0 && player.phase === 'playing' && perkOn(player, 'thistle')
}

/** Six short violet spikes around a thistle icon at (x, y), pulsing with the
 *  stirred pests' rims (1 + stir times a second), `scale` the row's size.
 *  Drawn behind the icon. */
function drawStirSpikes(ctx: CanvasRenderingContext2D, x: number, y: number, stir: number, time: number, scale: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * (1 + stir))
  const base = STIR_SPIKE_BASE * scale
  const tip = (STIR_SPIKE_TIP + STIR_SPIKE_GROW * pulse) * scale
  const half = (STIR_SPIKE_WIDTH / 2) * scale
  const alpha = ctx.globalAlpha
  ctx.globalAlpha = alpha * (0.6 + 0.4 * pulse)
  ctx.fillStyle = STIR_VIOLET
  ctx.beginPath()
  for (let i = 0; i < STIR_SPIKES; i++) {
    const angle = Math.PI / 6 + (Math.PI * 2 * i) / STIR_SPIKES
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    ctx.moveTo(x + cos * base - sin * half, y + sin * base + cos * half)
    ctx.lineTo(x + cos * tip, y + sin * tip)
    ctx.lineTo(x + cos * base + sin * half, y + sin * base - cos * half)
    ctx.closePath()
  }
  ctx.fill()
  ctx.globalAlpha = alpha
}

// ── the row of what a bee holds ──────────────────────────────────────────

/** What a bee's row shows, left to right: its perks in the options' order,
 *  then the compass (round-only), then the wax shield, always last. */
function heldRow(player: PlayerState): HeldPower[] {
  const row: HeldPower[] = []
  for (const perk of PERK_KINDS) if (player.powers[perk]) row.push(perk)
  if (player.compass !== null) row.push('waggle-compass')
  if (player.shield > 0) row.push('wax-shield')
  return row
}

/** Whether `lives` icons in a row leave room for `perks` icons at full size
 *  (`perks` counts the whole row: the compass and the shield included). */
function livesFitBeside(lives: number, perks: number): boolean {
  if (perks === 0) return true
  const livesEnd = LIFE_START + (lives - 1) * LIFE_STEP + LIFE_SIZE * LIFE_REACH
  const perksStart = PERK_EDGE - 2 * PERK_REACH - (perks - 1) * PERK_STEP
  return livesEnd <= perksStart
}

interface RowLayout {
  readonly powers: readonly HeldPower[]
  /** Each icon's centre x, in the powers' order. */
  readonly xs: readonly number[]
  /** The whole row's size against full size (1, or less for a row too long). */
  readonly scale: number
  /** Whether the lives are shown one icon a bee. */
  readonly livesShown: boolean
}

/** Where a bee's row goes: packed against its letters, at full size while
 *  there is room; a row too long to leave room for the lives' count is drawn
 *  smaller, so it never reaches the count. */
function rowLayout(player: PlayerState): RowLayout {
  const powers = heldRow(player)
  const count = powers.length
  const livesShown = player.lives <= MAX_LIFE_ICONS && livesFitBeside(player.lives, count)
  const scale = livesShown || count === 0 ? 1 : Math.min(1, (PERK_EDGE - ROW_FLOOR) / (2 * PERK_REACH + (count - 1) * PERK_STEP))
  const reach = PERK_REACH * scale
  const step = PERK_STEP * scale
  const right = player.slot === 1
  const xs = powers.map((_, index) => (right
    ? SCREEN_WIDTH - PERK_EDGE + reach + index * step
    : PERK_EDGE - reach - (count - 1 - index) * step))
  return { powers, xs, scale, livesShown }
}

/** The share of the clear gone by: round-only marks wipe away across it. 0 outside 'clear'. */
function clearWipe(game: GameReadout): number {
  if (game.state !== 'clear') return 0
  return game.clearLength > 0 ? clamp01(game.stateTime / game.clearLength) : 1
}

/** A tab ("II", "III", or the reed's "N"/"M"/"L") centred over its icon, its
 *  bottom just inside the icon's top; wiped from the right by `wipe`. */
function drawTab(
  ctx: CanvasRenderingContext2D, text: string, x: number, iconTop: number, scale: number, fill: string, wipe: number, glint: boolean,
): void {
  if (wipe >= 1) return
  const column = PERK_STEP * scale
  ctx.save()
  if (wipe > 0) {
    ctx.beginPath()
    ctx.rect(x - column / 2, iconTop - TAB_RISE * scale, column * (1 - wipe), (TAB_RISE + TAB_DROP) * scale)
    ctx.clip()
  }
  ctx.font = sceneFont(TAB_FONT * scale, 900)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const baseline = iconTop + TAB_SINK * scale
  drawSceneText(ctx, text, x, baseline, fill, SCENE_INK, TAB_OUTLINE * scale)
  if (glint) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x + TAB_GLINT_X * scale, baseline - TAB_FONT * scale * 0.7, TAB_GLINT_RADIUS * scale, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** The numeral of a stage above I. */
const STAGE_NUMERALS: readonly string[] = Object.freeze(['', '', 'II', 'III'])

/** The row of what a bee holds, read left to right in the same order on both
 *  sides. A perk at stage II or III wears its numeral; the reed its range
 *  letter; the wings their bar; a thistle stirring the round its spikes. In
 *  the clear, the round-only marks (the tabs and the compass) wipe away. */
function drawPerks(ctx: CanvasRenderingContext2D, player: PlayerState, layout: RowLayout, game: GameReadout, time: number): void {
  if (layout.powers.length === 0) return
  const stirring = stirsTheRound(player, game.stir)
  const wipe = clearWipe(game)
  const scale = layout.scale
  const size = PERK_SIZE * scale
  const reach = PERK_REACH * scale
  const column = PERK_STEP * scale
  const iconTop = PERK_Y - reach
  const alpha = ctx.globalAlpha
  layout.powers.forEach((power, index) => {
    const x = layout.xs[index]
    switch (power) {
      case 'waggle-compass': {
        // Round-only: wiped from the top through the clear.
        ctx.globalAlpha = alpha
        if (wipe >= 1) break
        if (wipe > 0) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x - column / 2, iconTop + 2 * reach * wipe, column, 2 * reach * (1 - wipe))
          ctx.clip()
          drawPowerIcon(ctx, power, x, PERK_Y, size)
          ctx.restore()
        } else {
          drawPowerIcon(ctx, power, x, PERK_Y, size)
        }
        break
      }
      case 'wax-shield': {
        // It blinks in its last seconds, faster in the last one, as items do.
        ctx.globalAlpha = alpha
        const left = player.shield
        if (left < ITEM_BLINK && Math.floor(left * (left < 1 ? 12 : 6)) % 2 === 1) break
        drawPowerIcon(ctx, power, x, PERK_Y, size)
        break
      }
      default: {
        const on = player.settings.switches[power]
        ctx.globalAlpha = on ? alpha : alpha * SWITCHED_OFF_ALPHA
        if (stirring && power === 'thistle') drawStirSpikes(ctx, x, PERK_Y, game.stir, time, scale)
        drawPowerIcon(ctx, power, x, PERK_Y, size)
        if (power === 'wings' && on && player.wing < 1) {
          const shown = ctx.globalAlpha
          ctx.globalAlpha = shown * WING_GAUGE_SHADE
          ctx.fillStyle = SCENE_INK
          ctx.fillRect(x - column / 2, iconTop, column, 2 * reach * clamp01(1 - player.wing))
          ctx.globalAlpha = shown
        }
        const stage = player.perkStages[power]
        if (power === 'reed-pipe') {
          const letter = RANGE_STOP_LETTERS[rangeStopOf(player)] ?? RANGE_STOP_LETTERS[0]
          // The range outlasts the round, so its letter is never wiped; its gold (the stage) is.
          drawTab(ctx, letter, x, iconTop, scale, stage >= 2 && wipe < 1 ? POWER_GOLD : BEE_TEXT_COLORS[player.slot], 0, stage >= 3 && wipe < 1)
        } else if (stage >= 2) {
          drawTab(ctx, STAGE_NUMERALS[Math.min(stage, STAGE_NUMERALS.length - 1)], x, iconTop, scale, BEE_TEXT_COLORS[player.slot], wipe, false)
        }
      }
    }
  })
  ctx.globalAlpha = alpha
}

function drawLives(ctx: CanvasRenderingContext2D, player: PlayerState, layout: RowLayout): void {
  const right = player.slot === 1
  const y = LIVES_Y
  const step = LIFE_STEP
  const start = right ? SCREEN_WIDTH - LIFE_START : LIFE_START
  const shown = Math.min(player.lives, MAX_LIFE_ICONS)
  if (!layout.livesShown) {
    // Too many bees to show one by one, or no room beside the row: one icon and a count.
    drawBeeIcon(ctx, player.slot, start, y, LIFE_SIZE)
    ctx.font = sceneFont(9)
    ctx.textAlign = right ? 'right' : 'left'
    ctx.textBaseline = 'middle'
    drawSceneText(ctx, `×${player.lives}`, right ? start - 8 : start + 8, y + 0.5, '#ffffff', SCENE_INK, 2.5)
    return
  }
  for (let i = 0; i < shown; i++) drawBeeIcon(ctx, player.slot, right ? start - i * step : start + i * step, y, LIFE_SIZE)
}

function drawBeeSide(ctx: CanvasRenderingContext2D, player: PlayerState, game: GameReadout, time: number, glow: ((slot: PlayerSlot, letter: number) => number) | null): void {
  const right = player.slot === 1
  const out = player.phase === 'out' || player.lives <= 0
  ctx.save()
  if (out) ctx.globalAlpha = 0.45
  ctx.font = sceneFont(15)
  ctx.textAlign = right ? 'right' : 'left'
  ctx.textBaseline = 'alphabetic'
  drawSceneText(ctx, memoScore(player.slot, player.score, ''), right ? SCREEN_WIDTH - 9 : 9, 15.5, BEE_TEXT_COLORS[player.slot], SCENE_INK, 3.2)
  drawLetters(ctx, player, time, glow)
  if (!out) {
    const layout = rowLayout(player)
    drawLives(ctx, player, layout)
    drawPerks(ctx, player, layout, game, time)
  }
  ctx.restore()
}

/** The bees whose sides the bar draws: the yellow, and the blue in a two-bee game. */
function sidesOf(game: GameReadout): PlayerState[] {
  if (game.state === 'ready') return []
  const sides: PlayerState[] = []
  const yellow = playerIn(game.players, 0)
  if (yellow) sides.push(yellow)
  const blue = game.playerCount > 1 ? playerIn(game.players, 1) : null
  if (blue) sides.push(blue)
  return sides
}

/** The row icons the HUD drew this frame, at the positions drawPerks drew
 *  them, in frame units: each box is centred on its icon, a step wide (so
 *  neighbours never overlap) and as tall as the icon reaches. None for a bee
 *  that is out. The shield's box stays while its icon blinks. */
export function perkIconBoxes(game: GameReadout): readonly PerkIconBox[] {
  const boxes: PerkIconBox[] = []
  for (const player of sidesOf(game)) {
    if (player.phase === 'out' || player.lives <= 0) continue
    const layout = rowLayout(player)
    const w = PERK_STEP * layout.scale
    const h = 2 * PERK_REACH * layout.scale
    layout.powers.forEach((power, index) => {
      boxes.push({ slot: player.slot, power, x: layout.xs[index] - w / 2, y: PERK_Y - h / 2, w, h })
    })
  }
  return boxes
}

// ── the passive shelf ────────────────────────────────────────────────────

/** How strongly the shelf is drawn: 1 in play, PASSIVE_DIMMED on the
 *  continue screen, 0 wherever it is not drawn (and with nothing held). */
function shelfAlpha(game: GameReadout): number {
  if (game.passives.length === 0) return 0
  switch (game.state) {
    case 'playing': case 'intro': case 'clear': case 'transition':
      return 1
    case 'gameover':
      return game.continueTime > 0 && game.continuesLeft > 0 ? PASSIVE_DIMMED : 0
    case 'ready': case 'shop': case 'ending':
      return 0
    default: {
      const unhandled: never = game.state
      return unhandled
    }
  }
}

/** The shelf's plates this frame, in frame units: one per held passive, in
 *  grant order; empty whenever the shelf is not drawn. Each is its plate
 *  padded to the whole wall column and PASSIVE_BOX_BELOW under its foot. */
export function passiveIconBoxes(game: GameReadout): readonly PassiveIconBox[] {
  if (shelfAlpha(game) === 0) return []
  return game.passives.map((passive, index) => ({
    passive,
    x: 0,
    y: HUD_HEIGHT + index * PASSIVE_STEP,
    w: PASSIVE_BOX_WIDTH,
    h: PASSIVE_HEIGHT + PASSIVE_BOX_BELOW,
  }))
}

/** A plate's outline: square at the bar, its lower corners rounded. */
function platePath(ctx: CanvasRenderingContext2D, top: number): void {
  const left = PASSIVE_LEFT
  const right = PASSIVE_LEFT + PASSIVE_WIDTH
  const bottom = top + PASSIVE_HEIGHT
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(right, top)
  ctx.lineTo(right, bottom - PASSIVE_CORNER)
  ctx.quadraticCurveTo(right, bottom, right - PASSIVE_CORNER, bottom)
  ctx.lineTo(left + PASSIVE_CORNER, bottom)
  ctx.quadraticCurveTo(left, bottom, left, bottom - PASSIVE_CORNER)
  ctx.closePath()
}

/** The hive's passives, hung from the bar down the left wall column: a plate
 *  each, its stalk of bells, the rounds left, and both bees' dots in a
 *  two-bee game. The rim says the last round once (white in its intro) and
 *  glints while a bee is dying: the passive is kept through a lost life. */
function drawPassiveShelf(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
  const strength = shelfAlpha(game)
  if (strength === 0) return
  const look = lookOfWorld(game.world.definition.world)
  const dying = game.players.some(player => player.phase === 'dying')
  ctx.save()
  ctx.globalAlpha *= strength
  const alpha = ctx.globalAlpha
  game.passives.forEach((passive, index) => {
    const top = HUD_HEIGHT + index * PASSIVE_STEP
    platePath(ctx, top)
    ctx.fillStyle = look.hudBottom
    ctx.fill()
    const lastRound = game.state === 'intro' && passive.roundsLeft === 1 && !passive.fresh
    ctx.lineWidth = 1
    if (dying) {
      ctx.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(time * Math.PI * 2 * PASSIVE_GLINT_RATE))
      ctx.strokeStyle = '#ffffff'
    } else {
      ctx.strokeStyle = lastRound ? '#ffffff' : look.hudEdge
    }
    ctx.stroke()
    ctx.globalAlpha = alpha
    drawPassiveIcon(ctx, passive.kind, passive.rounds, passive.roundsLeft, PASSIVE_X, top + 10, 12, time)
    ctx.font = sceneFont(11)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    drawSceneText(ctx, String(passive.roundsLeft), PASSIVE_X, top + 23, '#f2fbff', SCENE_INK, 2.4)
    if (game.playerCount > 1) {
      ctx.fillStyle = BEE_TEXT_COLORS[0]
      ctx.beginPath()
      ctx.arc(PASSIVE_X - 3, top + 31, 1, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = BEE_TEXT_COLORS[1]
      ctx.beginPath()
      ctx.arc(PASSIVE_X + 3, top + 31, 1, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  ctx.restore()
}

// ── the line under the bar ───────────────────────────────────────────────

/** The round's task: its card, then the whole seconds left on a timed one. */
export function taskLineText(task: NonNullable<GameReadout['world']['task']>): string {
  const card = taskCardText(task)
  if (task.state === 'done') return `Done: ${card}`
  if (task.state === 'open' && Number.isFinite(task.clock)) return `${card}  ${Math.max(0, Math.ceil(task.clock))} s`
  return card
}

function drawTaskLine(ctx: CanvasRenderingContext2D, game: GameReadout): void {
  const task = game.world.task
  if (!task) return
  ctx.save()
  if (task.state === 'missed') ctx.globalAlpha *= TASK_MISSED_ALPHA
  ctx.font = sceneFont(STATUS_FONT)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  drawSceneText(ctx, taskLineText(task), SCREEN_WIDTH / 2, STATUS_Y, task.state === 'done' ? POWER_GOLD : STATUS_TEXT, SCENE_INK, 2.4)
  ctx.restore()
}

/** One piece of the goal strip: an icon, a bar or a word, and its width.
 *  The icon's drawing is named `figure`, never `icon`: the shell's icon-font
 *  subset reads any `icon: '<name>'` as a font glyph (scripts/icon-names.cjs). */
type StripPiece =
  | { readonly kind: 'icon'; readonly figure: ClimbIconKind; readonly lit: boolean; readonly ring: string | null }
  | { readonly kind: 'bar'; readonly share: number }
  | { readonly kind: 'text'; readonly text: string; readonly colour: string }

/** The goal strip's pieces, left to right: keys filled as taken, levers
 *  tipped as pulled, the tide's bar and rows, the jelly, the door. */
function stripPieces(game: GameReadout): StripPiece[] {
  const climb = game.climb
  if (!climb) return []
  const pieces: StripPiece[] = []
  for (let i = 0; i < climb.keys[1]; i++) pieces.push({ kind: 'icon', figure: 'key', lit: i < climb.keys[0], ring: null })
  for (let i = 0; i < climb.levers[1]; i++) pieces.push({ kind: 'icon', figure: 'lever', lit: i < climb.levers[0], ring: null })
  if (climb.tideRows !== null) {
    const rows = Math.max(0, Math.floor(climb.tideRows))
    pieces.push({ kind: 'icon', figure: 'tide', lit: true, ring: null })
    pieces.push({ kind: 'bar', share: clamp01(1 - climb.tideRows / TIDE_BAR_ROWS) })
    pieces.push({ kind: 'text', text: rows === 1 ? '1 row' : `${rows} rows`, colour: climb.tideRows <= TIDE_WARN_ROWS ? TIDE_NEAR : STATUS_TEXT })
  }
  if (climb.jar !== null) {
    const holder = game.world.climb?.jar?.holder ?? -1
    const ring = climb.jar === 'held' && holder !== -1 ? BEE_TEXT_COLORS[holder] : null
    pieces.push({ kind: 'icon', figure: 'jar', lit: climb.jar === 'held' || climb.jar === 'home', ring })
    if (climb.jar === 'dropped') pieces.push({ kind: 'text', text: 'dropped', colour: TIDE_NEAR })
  }
  pieces.push({ kind: 'icon', figure: 'door', lit: climb.doorOpen, ring: null })
  return pieces
}

function pieceWidth(ctx: CanvasRenderingContext2D, piece: StripPiece): number {
  switch (piece.kind) {
    case 'icon': return STRIP_ICON
    case 'bar': return TIDE_BAR_WIDTH
    case 'text': return ctx.measureText(piece.text).width
    default: {
      const unhandled: never = piece
      return unhandled
    }
  }
}

/** A goal climb's strip, centred under the bar. */
function drawGoalStrip(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
  const pieces = stripPieces(game)
  if (pieces.length === 0) return
  ctx.save()
  ctx.font = sceneFont(STATUS_FONT)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const widths = pieces.map(piece => pieceWidth(ctx, piece))
  const total = widths.reduce((sum, width) => sum + width, 0) + STRIP_GAP * (pieces.length - 1)
  let x = SCREEN_WIDTH / 2 - total / 2
  pieces.forEach((piece, index) => {
    const width = widths[index]
    switch (piece.kind) {
      case 'icon':
        drawClimbIcon(ctx, piece.figure, x + width / 2, STATUS_Y, STRIP_ICON, piece.lit, time)
        if (piece.ring) {
          ctx.lineWidth = 1.2
          ctx.strokeStyle = SCENE_INK
          ctx.beginPath()
          ctx.arc(x + width / 2, STATUS_Y, STRIP_ICON * 0.65, 0, Math.PI * 2)
          ctx.stroke()
          ctx.lineWidth = 0.8
          ctx.strokeStyle = piece.ring
          ctx.stroke()
        }
        break
      case 'bar':
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
        ctx.fillRect(x, STATUS_Y - TIDE_BAR_HEIGHT / 2, width, TIDE_BAR_HEIGHT)
        ctx.fillStyle = TIDE_AMBER
        ctx.fillRect(x, STATUS_Y - TIDE_BAR_HEIGHT / 2, width * piece.share, TIDE_BAR_HEIGHT)
        break
      case 'text':
        drawSceneText(ctx, piece.text, x, STATUS_Y, piece.colour, SCENE_INK, 2.4)
        break
      default: {
        const unhandled: never = piece
        void unhandled
      }
    }
    x += width + STRIP_GAP
  })
  ctx.restore()
}

/** The round's charm, if it still lies in the round. */
function charmLying(game: GameReadout): ItemState | null {
  for (const item of game.world.items) if (item.source === 'charm' && item.treat !== null) return item
  return null
}

/** The honey jar's count and its pot, at the play area's top right, with the
 *  round's charm mark left of it in a numbered round: the charm itself, faint
 *  while it still lies in the round, and a gold tick once it is taken. Plan
 *  mode only (the jar is spent in the shop). */
function drawJarAndCharm(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
  if (game.slot === null) return
  ctx.save()
  ctx.font = sceneFont(JAR_FONT)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  const count = formatScore(game.honey)
  drawSceneText(ctx, count, JAR_RIGHT, STATUS_Y, '#ffe08a', SCENE_INK, 2.4)
  const potX = JAR_RIGHT - ctx.measureText(count).width - 2 - JAR_POT / 2
  drawHoneyPot(ctx, potX, STATUS_Y, JAR_POT, time)
  if (game.detour === null && game.world.definition.kind === 'normal') {
    const charmX = potX - JAR_POT / 2 - 4 - CHARM_SIZE / 2
    const lying = charmLying(game)
    if (lying && lying.treat) {
      ctx.globalAlpha *= CHARM_WAITING_ALPHA
      drawTreatIcon(ctx, lying.treat, charmX, STATUS_Y, CHARM_SIZE)
    } else {
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(charmX - 3, STATUS_Y)
      ctx.lineTo(charmX - 1, STATUS_Y + 2.5)
      ctx.lineTo(charmX + 3.5, STATUS_Y - 3)
      ctx.lineWidth = 3
      ctx.strokeStyle = SCENE_INK
      ctx.stroke()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = POWER_GOLD
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** The honey jar's pot, centred on (x, y), `size` units tall: a round amber
 *  pot with a pale shine, a drip down its side, and a wax lid with a knob. */
export function drawHoneyPot(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number): void {
  if (!(size > 0)) return
  const k = size / 16
  const drip = 0.5 + 0.5 * Math.sin((Number.isFinite(time) ? time : 0) * 2)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.lineJoin = 'round'
  // The pot's belly.
  ctx.beginPath()
  ctx.moveTo(-5, -3)
  ctx.quadraticCurveTo(-8, 0, -7, 4)
  ctx.quadraticCurveTo(-6, 8, 0, 8)
  ctx.quadraticCurveTo(6, 8, 7, 4)
  ctx.quadraticCurveTo(8, 0, 5, -3)
  ctx.closePath()
  ctx.fillStyle = '#f0a020'
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  // A drip of honey down its side, and the shine.
  ctx.fillStyle = '#ffc94a'
  ctx.beginPath()
  ctx.moveTo(2, -3)
  ctx.quadraticCurveTo(3.5, 0, 3, 1.5 + drip * 1.5)
  ctx.quadraticCurveTo(2.2, 2.5 + drip * 1.5, 1.6, 1)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.beginPath()
  ctx.ellipse(-3.6, 2.4, 1.2, 2.6, 0.3, 0, Math.PI * 2)
  ctx.fill()
  // The wax lid and its knob.
  ctx.beginPath()
  ctx.rect(-6.5, -6, 13, 3.4)
  ctx.fillStyle = '#c9781a'
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -7.4, 1.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** The score bar, at the top of the frame (frame units), and what hangs under
 *  it: the passive shelf, the task line, a climb's goal strip, the jar and
 *  the charm mark. `best` is the best score kept; a bee beating it shows as
 *  the best while it plays. `glow` says how freshly a letter was collected
 *  (0..1), to make it pulse. */
export function drawScoreBar(
  ctx: CanvasRenderingContext2D, game: GameReadout, best: number, time: number,
  glow: ((slot: PlayerSlot, letter: number) => number) | null,
): void {
  const look = lookOfWorld(game.world.definition.world)
  ctx.save()
  ctx.fillStyle = look.hudBottom
  ctx.fillRect(0, 0, SCREEN_WIDTH, HUD_HEIGHT)
  ctx.fillStyle = look.hudTop
  ctx.fillRect(0, 0, SCREEN_WIDTH, HUD_HEIGHT * 0.45)
  ctx.fillStyle = look.hudEdge
  ctx.globalAlpha = 0.85
  ctx.fillRect(0, HUD_HEIGHT - 2.6, SCREEN_WIDTH, 1.1)
  ctx.globalAlpha = 1
  ctx.fillStyle = SCENE_INK
  ctx.fillRect(0, HUD_HEIGHT - 1.5, SCREEN_WIDTH, 1.5)

  let top = Math.max(0, best)
  const playing = game.state !== 'ready'
  if (playing) {
    for (const player of game.players) top = Math.max(top, player.score)
    for (const player of sidesOf(game)) drawBeeSide(ctx, player, game, time, glow)
  }

  const extreme = game.difficulty === 'extreme'
  const bestColour = extreme ? EXTREME_TEXT_COLOR : '#ffeab0'
  const bestText = memoScore(2, top, BEST_PREFIXES[game.difficulty] ?? BEST_PREFIXES.normal)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (playing) {
    const label = roundInPlayLabel(game)
    if (label) {
      ctx.font = sceneFont(12)
      drawSceneText(ctx, label, SCREEN_WIDTH / 2, 13.5, look.accent, SCENE_INK, 3)
    }
    ctx.font = sceneFont(extreme ? 9 : 10)
    drawSceneText(ctx, bestText, SCREEN_WIDTH / 2, 26.5, bestColour, SCENE_INK, 2.6)
  } else {
    ctx.font = sceneFont(12)
    drawSceneText(ctx, bestText, SCREEN_WIDTH / 2, 20.5, bestColour, SCENE_INK, 3)
  }
  ctx.restore()

  drawPassiveShelf(ctx, game, time)
  if (game.state === 'playing' || game.state === 'clear') {
    drawTaskLine(ctx, game)
    drawGoalStrip(ctx, game, time)
  }
  if (game.state === 'playing' || game.state === 'intro' || game.state === 'clear') drawJarAndCharm(ctx, game, time)
}

/** A boss's health, a meter just under the score bar (frame units), named
 *  for the boss. It fills up as the boss arrives and empties as it is hurt. */
export function drawBossMeter(ctx: CanvasRenderingContext2D, boss: BossState, time: number): void {
  if (boss.defeated) return
  const width = 176
  const x = (SCREEN_WIDTH - width) / 2
  const y = HUD_HEIGHT + 7
  const arriving = boss.phase === 'entering' ? Math.min(1, boss.phaseTime / 1.2) : 1
  const health = boss.maxHp > 0 ? Math.max(0, Math.min(1, boss.hp / boss.maxHp)) : 0
  const shown = health * arriving
  ctx.save()
  ctx.font = sceneFont(9)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  drawSceneText(ctx, BOSS_NAMES[boss.kind] ?? BOSS_NAMES['wax-moth'], x - 6, y + 3.5, '#f2e6ff', SCENE_INK, 2.6)
  ctx.fillStyle = 'rgba(16, 6, 24, 0.7)'
  ctx.fillRect(x, y, width, 7)
  const hot = health < 0.3 && Math.sin(time * 12) > 0
  ctx.fillStyle = health > 0.55 ? '#c58cf0' : health > 0.3 ? '#f0a24a' : hot ? '#ff8a7a' : '#e8483a'
  ctx.fillRect(x, y, width * shown, 7)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
  ctx.fillRect(x, y + 1, width * shown, 1.5)
  if (boss.flash > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
    ctx.fillRect(x, y, width * shown, 7)
  }
  ctx.strokeStyle = 'rgba(22, 12, 4, 0.55)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  for (let i = 1; i < 10; i++) {
    ctx.moveTo(x + (width * i) / 10, y + 1)
    ctx.lineTo(x + (width * i) / 10, y + 6)
  }
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = SCENE_INK
  ctx.strokeRect(x, y, width, 7)
  ctx.restore()
}
