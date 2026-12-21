// games/bubble/art/screens.ts
//
// EVERYTHING DRAWN OVER THE SCENE: the title, the round banner (a gem room's
// framed by its four gems), HURRY, the clear banner, a treat room's clock (a
// gem room's runs shorter and counts gems), GAME OVER with its countdown, and
// the ending. Which one shows follows the game's state; the renderer draws the
// round behind first (the title's wandering pests, the frozen round under
// GAME OVER) and this goes on top, in frame units (the score bar is 0 to
// HUD_HEIGHT; the playfield is below it). The plan's rounds add to these: the
// level row on the title and a finished game over, the level after the
// world's name, a detour's label and lines (task, keepsake, climb goal, how
// long pests sleep), the hive maze's clock and card, each bee's tally on a won
// round's card, and the ending naming the last boss beaten.

import { easeInOutCubic, easeOutBack, easeOutCubic } from '../../juice.js'
import {
  CLEAR_TIME, CONTINUE_TIME, HUD_HEIGHT, INTRO_TIME, MAZE_CLOCK_WARN, PLAYER_HEIGHT, PLAYER_WIDTH,
  SCREEN_WIDTH, WORLD_HEIGHT,
} from '../engine/constants.js'
import { climbGoalText, keepsakeHintText, rangeKeyText, taskCardText } from '../engine/task-fit.js'
import type { Difficulty, GameEvent, GameReadout, KeepsakeKind, KeepsakeSlotView, PlayerSlot, PlayerState, TreatKind, World } from '../engine/types.js'
import { defaultBeeSettings, DIFFICULTIES, GEM_KINDS, noPowers, noSkills, plainPerkStages } from '../engine/types.js'
import { treatRoomTime } from '../engine/world.js'
import { BUBBLE_TAGLINE, BUBBLE_TITLE } from '../identity.js'
import type { EnemyKind } from '../rounds/round-format.js'
import { isTreatRoom } from '../rounds/round-format.js'
import { WORLDS } from '../rounds/worlds.js'
import { drawBee, drawBeeIcon } from './bee-sprite.js'
import { drawBubbleShell } from './bubble-sprite.js'
import { drawEnemyPortrait } from './enemy-sprites.js'
import { BOSS_NAMES, DETOUR_LABELS, formatScore, roundInPlayLabel } from './hud.js'
import { drawTreatIcon } from './item-sprites.js'
import { drawKeepsake } from './keepsake-sprites.js'
import { drawSunCellIcon } from './maze-art.js'
import { drawShopScreen } from './shop-screen.js'
import {
  BEE_TEXT_COLORS, DIFFICULTY_TEXT_COLORS, drawSceneText, lookOfWorld, SCENE_INK, sceneFont, STIR_VIOLET,
} from './palette.js'

const TAU = Math.PI * 2
const MIDDLE_X = SCREEN_WIDTH / 2
/** How long HURRY flashes after the round hurries. */
const HURRY_SHOW = 2.4
/** The intro card's line in a round that starts with a bee's thistle held. */
export const STIR_HELD_TEXT = 'Thistle held: pests are stirred'

/** The ending's parade: each pest followed by a treat. */
const PARADE: readonly (readonly [EnemyKind, TreatKind])[] = [
  ['ant', 'berry'], ['beetle', 'pear'], ['hopper', 'honeycomb'], ['hornet', 'honey-jar'],
  ['wasp', 'sunflower'], ['moth', 'royal-jelly'], ['spider', 'golden-pollen'],
]

/** The title card's rows, one per bee: its name and its keys. */
const CONTROL_ROWS: readonly (readonly [string, string])[] = [
  ['Yellow bee', '← → walk     ↑ jump     ↓ blow'],
  ['Blue bee', 'A D walk     W jump     S blow'],
]

/** The level row's words, and the word a round banner adds after the world's
 *  name (none at Normal, so Normal's banner is as it always was). */
export const DIFFICULTY_WORDS: Readonly<Record<Difficulty, string>> = Object.freeze({
  easy: 'Easy', normal: 'Normal', hard: 'Hard', extreme: 'Extreme',
})
export const BANNER_LEVEL_WORDS: Readonly<Record<Difficulty, string>> = Object.freeze({
  easy: ' · Easy', normal: '', hard: ' · Hard', extreme: ' · Extreme',
})
/** The level row's unlit words and its dimmed end triangle. */
const LEVEL_UNLIT = '#bfb3dc'
const LEVEL_DIM = 'rgba(191, 179, 220, 0.3)'
/** The title's controls card: its top (§1.68 moved it 10 lower) and height. */
const CONTROLS_TOP = 262
const CONTROLS_HEIGHT = 150
/** A maze banner's call, and how a won round's tally reads on the card. */
export const MAZE_BANNER_TEXT = 'Find the Sun Cell!'
/** The tally treats' names, one and many. */
const TALLY_WORDS: Readonly<Partial<Record<TreatKind, readonly [string, string]>>> = Object.freeze({
  'honey-drop': ['honey drop', 'honey drops'],
  berry: ['berry', 'berries'],
  pear: ['pear', 'pears'],
  honeycomb: ['honeycomb', 'honeycombs'],
  'honey-jar': ['honey jar', 'honey jars'],
  sunflower: ['sunflower', 'sunflowers'],
  'royal-jelly': ['royal jelly', 'royal jellies'],
  'golden-pollen': ['golden pollen', 'golden pollens'],
  'crown-cake': ['crown cake', 'crown cakes'],
  'golden-comb': ['golden comb', 'golden combs'],
})

/** A won round's tally as its card reads it: "Tally 20: 2 pears". */
export function tallyCardText(sum: number, kind: TreatKind, count: number): string {
  const words = TALLY_WORDS[kind] ?? [kind.replace(/-/g, ' '), `${kind.replace(/-/g, ' ')}s`]
  return `Tally ${sum}: ${count} ${count === 1 ? words[0] : words[1]}`
}

/** "3 continues left", "1 continue left". */
export function continuesLeftText(left: number): string {
  return left === 1 ? '1 continue left' : `${left} continues left`
}

/** A boss's name inside a sentence: its first letter lower case. */
function bossInSentence(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** The ending's words: in plan mode the last boss fought this lap is named;
 *  flat mode keeps wave 1's line. */
export function endingText(game: GameReadout): string {
  if (game.slot === null) return 'The hive is saved!'
  return game.lastBoss ? `The ${bossInSentence(BOSS_NAMES[game.lastBoss])} is beaten! The hive is safe.` : 'The hive is safe.'
}

/** What a round's banner is called: a detour by its name, never a number. */
export function bannerLabel(game: GameReadout): string {
  const detour = game.detour
  if (detour === null) return roundInPlayLabel(game) || game.world.definition.name
  if (detour === 'boss' && game.roundIndex === game.rounds.length - 1) return 'Final boss'
  return DETOUR_LABELS[detour]
}

/** A line under a round banner's name, and its colour. */
interface BannerLine {
  readonly text: string
  readonly colour: string
}

/** The lines a round's banner carries under its name, in order: what a detour
 *  asks or whom it meets, a treat room's call, a goal climb's goal, the task,
 *  the keepsake's hint, how long pests sleep, and a stir already on. */
export function bannerLines(game: GameReadout): BannerLine[] {
  const world = game.world
  const definition = world.definition
  const lines: BannerLine[] = []
  if (game.detour === 'maze' || definition.kind === 'maze') lines.push({ text: MAZE_BANNER_TEXT, colour: '#ffd84a' })
  if ((game.detour === 'boss' || game.detour === 'wander') && world.boss) lines.push({ text: BOSS_NAMES[world.boss.kind], colour: '#ff9a8a' })
  if (isTreatRoom(definition.kind)) {
    lines.push({ text: definition.kind === 'gem' ? 'Take every gem!' : 'Take every honey drop!', colour: '#ffd84a' })
  }
  if (world.round.climb) lines.push({ text: climbGoalText(world.round.climb), colour: '#ffd84a' })
  if (world.task) lines.push({ text: taskCardText(world.task), colour: '#ffe3b8' })
  if (world.keepsake && !world.keepsake.grown) {
    lines.push({ text: `Keepsake: ${keepsakeHintText(world.keepsake.trigger, world.keepsake.trapsNeeded)}`, colour: '#bfeeff' })
  }
  if (game.trapHoldNote) lines.push({ text: game.trapHoldNote, colour: '#eef6ff' })
  // A round that starts with a bee's thistle held says its pests are stirred.
  if (game.stir > 0 && !isTreatRoom(definition.kind)) lines.push({ text: STIR_HELD_TEXT, colour: STIR_VIOLET })
  return lines
}

/** A line's width, estimated from its length (the card is sized before any text is measured). */
const estimatedWidth = (text: string, size: number): number => text.length * size * 0.56

/** The most a title line may span: the screen less a margin either side. */
const TITLE_SPAN = SCREEN_WIDTH - 16
/** How far easeOutBack swells a card past its size as it comes in. */
const TITLE_OVERSHOOT = 1.1

/** The largest font size, from `size` down, at which `text` with its outline,
 *  swollen by the card's overshoot, fits TITLE_SPAN by the estimate (which
 *  runs wider than the heavy face). */
export function fittedTitleSize(text: string, size: number, outline: number): number {
  let fit = size
  while (fit > 12 && (estimatedWidth(text, fit) + outline) * TITLE_OVERSHOOT > TITLE_SPAN) fit--
  return fit
}

// ── the world's keepsake slots (d§4.3) ───────────────────────────────────

/** The banner's slots, and the clear card's. */
export const BANNER_KEEPSAKE_SIZE = 14
export const CLEAR_KEEPSAKE_SIZE = 20
/** A missing keepsake's outline. */
const KEEPSAKE_SLOT_DIM = 'rgba(255, 236, 190, 0.32)'
const KEEPSAKE_SLOT_HELD = '#ffd84a'

/** The world's keepsake slots a round shows, or null: only a normal round of
 *  the plan (not a detour, a treat room, a boss room or a maze) with a set. */
export function keepsakeSlotsShown(game: GameReadout): readonly KeepsakeSlotView[] | null {
  const slots = game.keepsakeSlots
  if (!slots || slots.length === 0) return null
  if (game.detour !== null || game.world.maze || game.world.definition.kind !== 'normal') return null
  return slots
}

/** A pointy-top hexagon of radius `r` about the origin, as a path. */
function addHex(ctx: CanvasRenderingContext2D, r: number): void {
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
}

/** The slots in a row centred on (0, y), each `size` across: a held keepsake
 *  drawn in a lit hex, a missing one a dim outline. The keepsake `popped`
 *  (grown this round) pops in as `pop` runs 0 to 1 (0: still missing). */
export function drawKeepsakeSlots(
  ctx: CanvasRenderingContext2D, slots: readonly KeepsakeSlotView[], y: number, size: number, time: number,
  popped: KeepsakeKind | null = null, pop = 1,
): void {
  const gap = size * 1.4
  slots.forEach((slot, i) => {
    const popping = slot.held && slot.look === popped
    const held = slot.held && (!popping || pop > 0)
    const grow = popping ? easeOutBack(clamp01(pop)) : 1
    ctx.save()
    ctx.translate((i - (slots.length - 1) / 2) * gap, y)
    ctx.beginPath()
    addHex(ctx, size / 2 + 2)
    ctx.lineWidth = 1.5
    if (held) {
      ctx.fillStyle = 'rgba(255, 216, 74, 0.18)'
      ctx.fill()
      ctx.strokeStyle = KEEPSAKE_SLOT_HELD
      ctx.stroke()
      ctx.scale(Math.max(0.01, grow), Math.max(0.01, grow))
      drawKeepsake(ctx, slot.look, 0, 0, size, time)
    } else {
      ctx.strokeStyle = KEEPSAKE_SLOT_DIM
      ctx.stroke()
    }
    ctx.restore()
  })
}

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value)

/** A bee the screens pose by hand (title, ending): a full PlayerState so the
 *  real sprite draws it, kept and reused frame to frame. */
function posedBee(slot: PlayerSlot): PlayerState {
  return {
    slot,
    body: { x: 0, y: 0, w: PLAYER_WIDTH, h: PLAYER_HEIGHT },
    vx: 0, vy: 0, facing: 1, grounded: false, coyote: 0, jumpBuffer: 0,
    phase: 'playing', phaseTime: 0, invulnerable: 0, shield: 0,
    blowCooldown: 0, blowBuffer: 0, blowPose: 0, heldJump: false, heldBlow: false,
    powers: noPowers(), settings: defaultBeeSettings(),
    jumpHeld: -1, running: false, flying: false, gliding: false, rainStun: 0,
    score: 0, lives: 1, letters: [false, false, false, false, false], nextExtraLife: 0, stride: 0, carry: null,
    skills: noSkills(), strideCounted: 0, perkQueue: [], webbed: 0, perkSources: {}, shieldNext: null, shieldFrom: null,
    wing: 0, wingCapacity: 0, honeyScore: 0, perkStages: plainPerkStages(), compass: null,
    rangeStop: 0, heldRange: false, trophyStep: 0, flourishRest: 0,
  }
}

// ── the level row (the title, and a finished game over) ──────────────────
// Lane G draws the row to these; the overlay's taps read them through difficultyAt.

/** Each word's centre, from the middle, easiest first. */
export const DIFFICULTY_WORD_X: readonly number[] = [-108, -36, 36, 108]
/** The row's centre on the title, and on a finished game over. */
export const DIFFICULTY_TITLE_Y = 238
export const DIFFICULTY_GAME_OVER_Y = HUD_HEIGHT + 240
/** A tap counts from this far above the row's centre to this far below it. */
export const DIFFICULTY_BAND_ABOVE = 12
export const DIFFICULTY_BAND_BELOW = 20
/** Taps on the row count only this far either side of the middle: just past the triangles. */
export const DIFFICULTY_ROW_REACH = 156
/** The quarters split at the middle and this far either side of it. */
export const DIFFICULTY_QUARTER = 72
/** The row's triangles, this far either side of the middle. */
export const DIFFICULTY_ARROW_X = 150

/** The row's centre in this state of the game, or null where it is not drawn:
 *  the title, and a game over whose countdown (or hold) has run out. */
function difficultyRowY(game: GameReadout): number | null {
  if (game.state === 'ready') return DIFFICULTY_TITLE_Y
  if (game.state === 'gameover' && !(game.continueTime > 0)) return DIFFICULTY_GAME_OVER_Y
  return null
}

/** Whether a point (frame units) is in the level row's band, across the whole width. */
export function inDifficultyBand(game: GameReadout, x: number, y: number): boolean {
  const row = difficultyRowY(game)
  if (row === null || !Number.isFinite(x)) return false
  return y >= row - DIFFICULTY_BAND_ABOVE && y < row + DIFFICULTY_BAND_BELOW
}

/** The level whose word a point (frame units) is on, or null: the row is split
 *  into quarters, and answers only near the middle and only where it is drawn. */
export function difficultyAt(game: GameReadout, x: number, y: number): Difficulty | null {
  if (!inDifficultyBand(game, x, y)) return null
  const from = x - MIDDLE_X
  if (Math.abs(from) > DIFFICULTY_ROW_REACH) return null
  const quarter = from < -DIFFICULTY_QUARTER ? 0 : from < 0 ? 1 : from < DIFFICULTY_QUARTER ? 2 : 3
  return DIFFICULTIES[quarter] ?? null
}

function worldName(id: string): string {
  for (const world of WORLDS) if (world.id === id) return world.name
  return ''
}

/** A box with rounded corners, as a path. */
function addPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function dimPlayfield(ctx: CanvasRenderingContext2D, alpha: number): void {
  ctx.fillStyle = `rgba(10, 6, 20, ${alpha.toFixed(3)})`
  ctx.fillRect(0, HUD_HEIGHT, SCREEN_WIDTH, WORLD_HEIGHT)
}

/** The controls card's line for the shot range: one bee's key, or both bees' keys. */
export function rangeLineText(playerCount: number): string {
  if (playerCount >= 2) return `${rangeKeyText(2, 0)} and ${rangeKeyText(2, 1)}: shot range`
  return `${rangeKeyText(1, 0)}: shot range (with the reed pipe)`
}

/** The level row centred on `y`: the four words at difficultyAt's places, the
 *  chosen one lit and underlined, and a triangle at each end, the one at the
 *  end the chosen level stands on dimmed (the arrows stop there). */
function drawLevelRow(ctx: CanvasRenderingContext2D, chosen: Difficulty, y: number): void {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = sceneFont(13)
  DIFFICULTIES.forEach((level, i) => {
    const x = MIDDLE_X + DIFFICULTY_WORD_X[i]
    const lit = level === chosen
    const colour = lit ? DIFFICULTY_TEXT_COLORS[level] : LEVEL_UNLIT
    drawSceneText(ctx, DIFFICULTY_WORDS[level], x, y, colour, SCENE_INK, 3)
    if (lit) {
      ctx.fillStyle = colour
      ctx.fillRect(x - 20, y + 9, 40, 1.5)
    }
  })
  const first = DIFFICULTIES[0]
  const last = DIFFICULTIES[DIFFICULTIES.length - 1]
  for (const side of [-1, 1] as const) {
    const tip = MIDDLE_X + side * DIFFICULTY_ARROW_X + side * 3
    const back = tip - side * 6
    ctx.beginPath()
    ctx.moveTo(tip, y)
    ctx.lineTo(back, y - 4)
    ctx.lineTo(back, y + 4)
    ctx.closePath()
    const stopped = side < 0 ? chosen === first : chosen === last
    ctx.fillStyle = stopped ? LEVEL_DIM : LEVEL_UNLIT
    ctx.fill()
  }
  ctx.restore()
}

export class BubbleScreens {
  readonly #bees: readonly [PlayerState, PlayerState] = [posedBee(0), posedBee(1)]
  /** The tallies the bees earned, and the round they earned them in. */
  #tallies: { slot: PlayerSlot; text: string }[] = []
  #talliedWorld: World | null = null

  /** What happened since the last frame: a tally is kept for the round's clear card. */
  note(events: readonly GameEvent[], world: World | null): void {
    for (const event of events) {
      if (event.type !== 'tally') continue
      if (world !== this.#talliedWorld) {
        this.#talliedWorld = world
        this.#tallies = []
      }
      this.#tallies = this.#tallies.filter(tally => tally.slot !== event.player)
      this.#tallies.push({ slot: event.player, text: tallyCardText(event.sum, event.kind, event.count) })
      this.#tallies.sort((a, b) => a.slot - b.slot)
    }
  }

  /** Draw whatever the game's state shows over the scene, in frame units. */
  draw(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    ctx.save()
    switch (game.state) {
      case 'ready':
        this.#title(ctx, game, time)
        break
      case 'intro':
        this.#roundBanner(ctx, game)
        break
      case 'playing':
        this.#hurry(ctx, game)
        this.#bonusClock(ctx, game, time)
        this.#mazeClock(ctx, game, time)
        break
      case 'clear':
        this.#clear(ctx, game)
        break
      case 'gameover':
        this.#gameOver(ctx, game, time)
        break
      case 'ending':
        this.#ending(ctx, game, time)
        break
      case 'shop':
        drawShopScreen(ctx, game, time)
        break
      case 'transition':
        break
      default: {
        const unhandled: never = game.state
        void unhandled
      }
    }
    ctx.restore()
  }

  // ── the title ──────────────────────────────────────────────────────────

  #title(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    dimPlayfield(ctx, 0.5)
    // Bubbles drifting up behind the wordmark.
    for (let i = 0; i < 9; i++) {
      const rise = (time * (14 + (i % 3) * 5) + i * 53) % 260
      const x = 40 + ((i * 97) % 440) + Math.sin(time * 0.9 + i) * 8
      const y = 300 - rise
      const fade = rise < 30 ? rise / 30 : rise > 220 ? (260 - rise) / 40 : 1
      ctx.globalAlpha = 0.75 * fade
      drawBubbleShell(ctx, x, y, 5 + (i % 4) * 3, time + i)
    }
    ctx.globalAlpha = 1

    const base = 146
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.font = sceneFont(66, 900)
    ctx.lineWidth = 11
    ctx.strokeStyle = SCENE_INK
    ctx.strokeText(BUBBLE_TITLE, MIDDLE_X, base + 6)
    ctx.fillStyle = '#9a4c08'
    ctx.fillText(BUBBLE_TITLE, MIDDLE_X, base + 6)
    ctx.strokeText(BUBBLE_TITLE, MIDDLE_X, base)
    const honey = ctx.createLinearGradient(0, base - 50, 0, base + 4)
    honey.addColorStop(0, '#fff8c8')
    honey.addColorStop(0.45, '#ffd640')
    honey.addColorStop(1, '#f2930f')
    ctx.fillStyle = honey
    ctx.fillText(BUBBLE_TITLE, MIDDLE_X, base)

    // The two bees, each riding a bubble beside the wordmark.
    ctx.save()
    ctx.translate(0, HUD_HEIGHT)
    for (let slot = 0; slot < 2; slot++) {
      const bee = this.#bees[slot]
      bee.phase = 'carried'
      bee.facing = slot === 0 ? 1 : -1
      const x = slot === 0 ? 62 : SCREEN_WIDTH - 62
      const y = 98 + Math.sin(time * 1.6 + slot * 2.2) * 6 - HUD_HEIGHT
      bee.body.x = x - PLAYER_WIDTH / 2
      bee.body.y = y - PLAYER_HEIGHT / 2
      drawBee(ctx, bee, time)
    }
    ctx.restore()

    ctx.font = sceneFont(12, 700)
    drawSceneText(ctx, BUBBLE_TAGLINE, MIDDLE_X, base + 30, '#fff4dc', SCENE_INK, 3)

    // The call to start breathes, but never fades so far that it is hard to read.
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2)
    ctx.save()
    ctx.translate(MIDDLE_X, base + 72)
    const swell = 1 + 0.04 * pulse
    ctx.scale(swell, swell)
    ctx.globalAlpha = 0.82 + 0.18 * pulse
    ctx.font = sceneFont(18)
    drawSceneText(ctx, 'Enter: one bee   2: two bees', 0, 0, '#ffd84a', SCENE_INK, 4)
    ctx.restore()

    // The level, chosen here and on a finished game over.
    drawLevelRow(ctx, game.difficulty, DIFFICULTY_TITLE_Y)

    // The controls, on a dark card.
    const top = CONTROLS_TOP
    ctx.beginPath()
    addPanel(ctx, 58, top, SCREEN_WIDTH - 116, CONTROLS_HEIGHT, 6)
    ctx.fillStyle = 'rgba(12, 8, 24, 0.7)'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255, 226, 140, 0.45)'
    ctx.stroke()
    ctx.textBaseline = 'middle'
    for (let slot = 0; slot < CONTROL_ROWS.length; slot++) {
      const [name, keys] = CONTROL_ROWS[slot]
      const y = top + 22 + slot * 26
      drawBeeIcon(ctx, slot as PlayerSlot, 86, y, 18)
      ctx.textAlign = 'left'
      ctx.font = sceneFont(13)
      drawSceneText(ctx, name, 102, y, BEE_TEXT_COLORS[slot], SCENE_INK, 3)
      ctx.font = sceneFont(12, 700)
      drawSceneText(ctx, keys, 196, y, '#ffffff', SCENE_INK, 3)
    }
    ctx.textAlign = 'center'
    ctx.font = sceneFont(11, 700)
    drawSceneText(ctx, 'One bee: Space or K jumps, J blows', MIDDLE_X, top + 76, '#e8e0ff', SCENE_INK, 2.6)
    // The title lists both bees, so it gives both ranges' keys: no game is on yet.
    drawSceneText(ctx, rangeLineText(1), MIDDLE_X, top + 92, '#e8e0ff', SCENE_INK, 2.6)
    drawSceneText(ctx, rangeLineText(2), MIDDLE_X, top + 108, '#e8e0ff', SCENE_INK, 2.6)
    drawSceneText(ctx, 'Gamepads and touch play too', MIDDLE_X, top + 124, '#e8e0ff', SCENE_INK, 2.6)
    drawSceneText(ctx, 'P pause    M mute    Tab options    Esc close', MIDDLE_X, top + 140, '#bfb3dc', SCENE_INK, 2.6)
  }

  // ── a round begins ─────────────────────────────────────────────────────

  #roundBanner(ctx: CanvasRenderingContext2D, game: GameReadout): void {
    const t = game.stateTime
    const world = game.world
    const definition = world.definition
    const look = lookOfWorld(definition.world)
    const appear = easeOutBack(clamp01(t / 0.42))
    const leaving = clamp01((t - (INTRO_TIME - 0.32)) / 0.32)
    const label = bannerLabel(game)
    const centerY = HUD_HEIGHT + 170
    const lines = bannerLines(game)
    let width = 300
    for (const line of lines) width = Math.max(width, Math.ceil(estimatedWidth(line.text, 11)) + 28)
    width = Math.min(width, SCREEN_WIDTH - 88)
    const slots = keepsakeSlotsShown(game)
    // The slots sit under the round's name; the lines follow them.
    const linesTop = 47 + (slots ? 22 : 0)
    const bottom = lines.length > 0 ? linesTop + (lines.length - 1) * 16 + 12 : slots ? 66 : 46
    const height = bottom * 2
    ctx.save()
    ctx.globalAlpha = 1 - leaving
    ctx.translate(MIDDLE_X + easeInOutCubic(leaving) * 140, centerY)
    ctx.scale(Math.max(0.01, appear), Math.max(0.01, appear))
    // A ribbon with notched tails behind a dark card.
    ctx.fillStyle = look.hudTop
    ctx.strokeStyle = SCENE_INK
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    for (let side = -1; side <= 1; side += 2) {
      ctx.beginPath()
      ctx.moveTo(side * (width / 2 - 10), -14)
      ctx.lineTo(side * (width / 2 + 34), -14)
      ctx.lineTo(side * (width / 2 + 22), 4)
      ctx.lineTo(side * (width / 2 + 34), 22)
      ctx.lineTo(side * (width / 2 - 10), 22)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    ctx.beginPath()
    addPanel(ctx, -width / 2, -height / 2, width, height, 8)
    ctx.fillStyle = 'rgba(14, 9, 26, 0.9)'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = look.hudEdge
    ctx.stroke()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = SCENE_INK
    ctx.beginPath()
    addPanel(ctx, -width / 2 - 2, -height / 2 - 2, width + 4, height + 4, 9)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = sceneFont(12)
    const place = worldName(definition.world)
    const level = BANNER_LEVEL_WORDS[game.difficulty]
    if (level) {
      // Away from Normal the level follows the world's name on the top line.
      // Measured, so the level word meets the place name; the estimate only where nothing measures.
      const measure = (text: string): number => {
        const width = typeof ctx.measureText === 'function' ? ctx.measureText(text)?.width : undefined
        return typeof width === 'number' && Number.isFinite(width) ? width : estimatedWidth(text, 12)
      }
      const placeWidth = measure(place)
      const levelWidth = measure(level)
      const left = -(placeWidth + levelWidth) / 2
      ctx.textAlign = 'left'
      drawSceneText(ctx, place, left, -height / 2 + 17, look.accent, SCENE_INK, 3)
      drawSceneText(ctx, level, left + placeWidth, -height / 2 + 17, DIFFICULTY_TEXT_COLORS[game.difficulty], SCENE_INK, 3)
      ctx.textAlign = 'center'
    } else {
      drawSceneText(ctx, place, 0, -height / 2 + 17, look.accent, SCENE_INK, 3)
    }
    ctx.font = sceneFont(32, 900)
    const shine = ctx.createLinearGradient(0, -12, 0, 18)
    shine.addColorStop(0, '#ffffff')
    shine.addColorStop(1, definition.kind === 'boss' ? '#ff9a8a' : definition.kind === 'gem' ? '#bfeeff' : '#ffe08a')
    drawSceneText(ctx, label, 0, 2, shine, SCENE_INK, 6)
    if (definition.kind === 'gem') {
      // The four gems to be had, two either side of the name.
      for (let i = 0; i < GEM_KINDS.length; i++) {
        const side = i < 2 ? -1 : 1
        const x = side * (i % 2 === 0 ? 124 : 101)
        drawTreatIcon(ctx, GEM_KINDS[i], x, 2, 18)
      }
    }
    ctx.font = sceneFont(14, 700)
    drawSceneText(ctx, definition.name, 0, 31, '#fff2d8', SCENE_INK, 3)
    if (slots) drawKeepsakeSlots(ctx, slots, 49, BANNER_KEEPSAKE_SIZE, t)
    lines.forEach((line, i) => {
      ctx.font = sceneFont(11, 700)
      drawSceneText(ctx, line.text, 0, linesTop + i * 16, line.colour, SCENE_INK, 2.6)
    })
    ctx.restore()
  }

  // ── during play ────────────────────────────────────────────────────────

  #hurry(ctx: CanvasRenderingContext2D, game: GameReadout): void {
    const hurry = game.world.hurry
    if (!hurry.triggered) return
    const since = game.world.playTime - hurry.at
    if (!(since >= 0 && since < HURRY_SHOW)) return
    const on = Math.floor(since * 8) % 2 === 0
    const pop = easeOutBack(clamp01(since / 0.25))
    const fade = since > HURRY_SHOW - 0.3 ? (HURRY_SHOW - since) / 0.3 : 1
    ctx.save()
    ctx.globalAlpha = clamp01(fade)
    ctx.translate(MIDDLE_X, HUD_HEIGHT + 150)
    const s = Math.max(0.01, pop) * (1 + Math.sin(since * 20) * 0.04)
    ctx.scale(s, s)
    ctx.rotate(Math.sin(since * 13) * 0.04)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = sceneFont(52, 900)
    drawSceneText(ctx, 'HURRY!', 0, 0, on ? '#ff5236' : '#ffd84a', SCENE_INK, 9)
    ctx.restore()
  }

  #bonusClock(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    const bonus = game.world.bonus
    if (!bonus) return
    const kind = game.world.definition.kind
    const gems = kind === 'gem'
    // The clock runs from the room's own time: a gem room's is shorter.
    const roomTime = treatRoomTime(kind)
    const left = Math.max(0, bonus.timer)
    const fraction = clamp01(left / roomTime)
    const x = MIDDLE_X + 8
    const y = HUD_HEIGHT + 24
    const r = 14
    const urgent = left < roomTime / 3
    const throb = urgent ? 1 + Math.max(0, Math.sin(time * 10)) * 0.08 : 1
    ctx.save()
    ctx.beginPath()
    addPanel(ctx, x - 90, y - 18, 160, 36, 8)
    ctx.fillStyle = 'rgba(12, 8, 24, 0.62)'
    ctx.fill()
    ctx.translate(x, y)
    ctx.scale(throb, throb)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.fillStyle = '#fffaf0'
    ctx.fill()
    if (fraction > 0) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r - 2.5, -Math.PI / 2, -Math.PI / 2 + fraction * TAU)
      ctx.closePath()
      ctx.fillStyle = fraction > 0.34 ? '#6cc94a' : fraction > 0.16 ? '#ffb52e' : '#ff5236'
      ctx.fill()
    }
    ctx.strokeStyle = SCENE_INK
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      ctx.moveTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1))
      ctx.lineTo(Math.cos(a) * (r - 3.5), Math.sin(a) * (r - 3.5))
    }
    ctx.stroke()
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.stroke()
    ctx.restore()

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = sceneFont(20, 900)
    drawSceneText(ctx, String(Math.ceil(left)), x + r + 8, y + 1, urgent ? '#ff6a4a' : '#ffffff', SCENE_INK, 4)
    // A gem room's counter shows each of its gems in turn.
    const counted = gems ? GEM_KINDS[Math.floor(Math.max(0, time) * 1.5) % GEM_KINDS.length] : 'honey-drop'
    drawTreatIcon(ctx, counted, x - 70, y, 16)
    ctx.font = sceneFont(14)
    drawSceneText(ctx, `${bonus.collected}/${bonus.total}`, x - 58, y + 1, '#ffd84a', SCENE_INK, 3)
  }

  /** A hive maze's clock: the treat rooms' clock with the Sun Cell and the
   *  nectar taken; it throbs and its count turns red in the last seconds. */
  #mazeClock(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    const maze = game.world.maze
    if (!maze) return
    const left = Math.max(0, maze.clock)
    const fraction = maze.total > 0 ? clamp01(left / maze.total) : 0
    const x = MIDDLE_X + 8
    const y = HUD_HEIGHT + 24
    const r = 14
    const urgent = left < MAZE_CLOCK_WARN
    const throb = urgent ? 1 + Math.max(0, Math.sin(time * 10)) * 0.08 : 1
    ctx.save()
    ctx.beginPath()
    addPanel(ctx, x - 90, y - 18, 160, 36, 8)
    ctx.fillStyle = 'rgba(12, 8, 24, 0.62)'
    ctx.fill()
    ctx.translate(x, y)
    ctx.scale(throb, throb)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.fillStyle = '#fffaf0'
    ctx.fill()
    if (fraction > 0) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r - 2.5, -Math.PI / 2, -Math.PI / 2 + fraction * TAU)
      ctx.closePath()
      ctx.fillStyle = urgent ? '#ff5236' : fraction > 0.34 ? '#6cc94a' : '#ffb52e'
      ctx.fill()
    }
    ctx.lineWidth = 2.2
    ctx.strokeStyle = SCENE_INK
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, TAU)
    ctx.stroke()
    ctx.restore()

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = sceneFont(20, 900)
    drawSceneText(ctx, String(Math.ceil(left)), x + r + 8, y + 1, urgent ? '#ff6a4a' : '#ffffff', SCENE_INK, 4)
    drawSunCellIcon(ctx, x - 70, y, 18, time)
    ctx.font = sceneFont(14)
    drawSceneText(ctx, `${maze.nectarTaken}/${maze.parsed.nectar.length}`, x - 58, y + 1, '#ffd84a', SCENE_INK, 3)
  }

  // ── a round is won ─────────────────────────────────────────────────────

  #clear(ctx: CanvasRenderingContext2D, game: GameReadout): void {
    const t = game.stateTime
    const world = game.world
    const kind = world.definition.kind
    const bonus = world.bonus
    const maze = world.maze
    const length = game.clearLength > 0 ? game.clearLength : CLEAR_TIME
    let title = 'Clear!'
    let note = 'Grab the treats!'
    let tallies: readonly { slot: PlayerSlot; text: string }[] = []
    if (maze) {
      title = maze.finder !== -1 ? 'Treasure!' : 'Time!'
      note = `${maze.nectarTaken} of ${maze.parsed.nectar.length} nectar`
    } else if (isTreatRoom(kind) && bonus) {
      const perfect = bonus.total > 0 && bonus.collected >= bonus.total
      title = perfect ? 'Perfect!' : 'Time!'
      note = `${bonus.collected} of ${bonus.total} ${kind === 'gem' ? 'gems' : 'honey drops'}`
    } else if (kind === 'boss') {
      // In the plan's boss rooms the card names the boss; flat mode's moth keeps its line.
      const boss = world.boss
      title = game.detour !== null && boss ? `The ${bossInSentence(BOSS_NAMES[boss.kind])} is beaten!` : 'The wax moth is beaten!'
      note = ''
    } else if (this.#talliedWorld === world) {
      tallies = this.#tallies
    }
    const appear = easeOutBack(clamp01(t / 0.4))
    const fade = clamp01((length - t) / 0.4)
    ctx.save()
    ctx.globalAlpha = fade
    ctx.translate(MIDDLE_X, HUD_HEIGHT + 110)
    ctx.scale(Math.max(0.01, appear), Math.max(0.01, appear))
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // A boss's name may run long: its line steps down until it fits the screen.
    ctx.font = sceneFont(kind === 'boss' ? fittedTitleSize(title, 30, 8) : 48, 900)
    const gold = ctx.createLinearGradient(0, -24, 0, 22)
    gold.addColorStop(0, '#fffbe0')
    gold.addColorStop(0.5, '#ffd640')
    gold.addColorStop(1, '#f29312')
    drawSceneText(ctx, title, 0, 0, gold, SCENE_INK, 8)
    if (note && t < length - 0.6) {
      ctx.font = sceneFont(14, 700)
      drawSceneText(ctx, note, 0, 36, '#ffffff', SCENE_INK, 3.4)
    }
    // The world's keepsake slots under the note, one grown this round popping
    // in; then each bee's tally, in its own colour.
    const slots = keepsakeSlotsShown(game)
    if (t < length - 0.6) {
      if (slots) {
        const grown = world.keepsake && world.keepsake.grown ? world.keepsake.kind : null
        drawKeepsakeSlots(ctx, slots, 62, CLEAR_KEEPSAKE_SIZE, t, grown, clamp01((t - 0.45) / 0.35))
      }
      tallies.forEach((tally, i) => {
        ctx.font = sceneFont(13, 700)
        drawSceneText(ctx, tally.text, 0, (slots ? 88 : 58) + i * 18, BEE_TEXT_COLORS[tally.slot], SCENE_INK, 3)
      })
    }
    ctx.restore()
  }

  // ── every bee is out ───────────────────────────────────────────────────

  #gameOver(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    const t = game.stateTime
    dimPlayfield(ctx, 0.62 * clamp01(t / 0.5))
    const drop = easeOutBack(clamp01(t / 0.6))
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.translate(MIDDLE_X, HUD_HEIGHT + 130 - (1 - drop) * 40)
    ctx.globalAlpha = clamp01(t / 0.3)
    ctx.font = sceneFont(52, 900)
    const red = ctx.createLinearGradient(0, -26, 0, 24)
    red.addColorStop(0, '#ffd2b8')
    red.addColorStop(0.5, '#ff7a4a')
    red.addColorStop(1, '#d8361e')
    drawSceneText(ctx, 'GAME OVER', 0, 0, red, SCENE_INK, 9)
    ctx.restore()

    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const left = game.continueTime
    const pulse = 0.7 + 0.3 * Math.sin(time * 4)
    if (left > 0 && game.continuesLeft === 0) {
      // None left: the hold before the screen reads as the title.
      ctx.font = sceneFont(18)
      drawSceneText(ctx, 'No continues left', MIDDLE_X, HUD_HEIGHT + 186, '#ffffff', SCENE_INK, 4)
    } else if (left > 0) {
      const y = HUD_HEIGHT + 230
      ctx.font = sceneFont(18)
      drawSceneText(ctx, 'Continue?', MIDDLE_X, HUD_HEIGHT + 186, '#ffffff', SCENE_INK, 4)
      const fraction = clamp01(left / CONTINUE_TIME)
      ctx.lineCap = 'round'
      ctx.lineWidth = 7
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
      ctx.beginPath()
      ctx.arc(MIDDLE_X, y, 28, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = fraction > 0.3 ? '#ffd84a' : '#ff6a4a'
      ctx.beginPath()
      ctx.arc(MIDDLE_X, y, 28, -Math.PI / 2, -Math.PI / 2 + fraction * TAU)
      ctx.stroke()
      ctx.lineCap = 'butt'
      ctx.font = sceneFont(34, 900)
      drawSceneText(ctx, String(Math.ceil(left)), MIDDLE_X, y + 1, '#ffffff', SCENE_INK, 6)
      ctx.globalAlpha = pulse
      ctx.font = sceneFont(15)
      drawSceneText(ctx, 'Enter: continue', MIDDLE_X, y + 52, '#ffd84a', SCENE_INK, 3.4)
      // A level with a few continues a world says how many are left.
      if (Number.isFinite(game.continuesLeft)) {
        ctx.globalAlpha = 1
        ctx.font = sceneFont(12)
        drawSceneText(ctx, continuesLeftText(game.continuesLeft), MIDDLE_X, HUD_HEIGHT + 306, '#e8e0ff', SCENE_INK, 3)
      }
    } else {
      ctx.globalAlpha = pulse
      ctx.font = sceneFont(17)
      drawSceneText(ctx, 'Enter: one bee   2: two bees', MIDDLE_X, HUD_HEIGHT + 212, '#ffd84a', SCENE_INK, 4)
      ctx.globalAlpha = 1
      drawLevelRow(ctx, game.difficulty, DIFFICULTY_GAME_OVER_Y)
    }
    ctx.restore()
  }

  // ── the garden is saved ────────────────────────────────────────────────

  #ending(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
    const t = game.stateTime
    const top = HUD_HEIGHT
    const ground = top + WORLD_HEIGHT - 44
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, top, SCREEN_WIDTH, WORLD_HEIGHT)
    ctx.clip()
    ctx.globalAlpha = clamp01(t / 0.6)
    const sky = ctx.createLinearGradient(0, top, 0, top + WORLD_HEIGHT)
    sky.addColorStop(0, '#fff3c8')
    sky.addColorStop(0.55, '#ffc76e')
    sky.addColorStop(1, '#f39a4a')
    ctx.fillStyle = sky
    ctx.fillRect(0, top, SCREEN_WIDTH, WORLD_HEIGHT)

    // Slow rays behind the hive.
    const hiveX = MIDDLE_X
    const hiveBase = ground + 6
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
    ctx.beginPath()
    for (let i = 0; i < 12; i++) {
      const a = time * 0.12 + (i / 12) * TAU
      ctx.moveTo(hiveX, hiveBase - 70)
      ctx.arc(hiveX, hiveBase - 70, 420, a, a + 0.14)
      ctx.closePath()
    }
    ctx.fill()

    ctx.fillStyle = '#8fcf62'
    ctx.beginPath()
    ctx.moveTo(0, top + WORLD_HEIGHT)
    for (let x = 0; x <= SCREEN_WIDTH; x += 16) ctx.lineTo(x, ground - 4 + Math.sin(x * 0.03) * 4)
    ctx.lineTo(SCREEN_WIDTH, top + WORLD_HEIGHT)
    ctx.closePath()
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#3d7a2a'
    ctx.stroke()

    // The bees circle the hive: behind it on the far side, in front on the near.
    let dancers = 0
    for (const player of game.players) {
      if (player.phase === 'out' && game.players.length > 1) continue
      dancers |= 1 << player.slot
    }
    if (!dancers) dancers = 1
    this.#circle(ctx, dancers, time, hiveX, hiveBase, false)
    drawHive(ctx, hiveX, hiveBase, time)
    this.#circle(ctx, dancers, time, hiveX, hiveBase, true)

    // The parade along the ground.
    const spacing = 36
    const loop = PARADE.length * 2 * spacing + 80
    for (let i = 0; i < PARADE.length * 2; i++) {
      const x = ((t * 38 + i * spacing) % loop) - 40
      if (x < -30 || x > SCREEN_WIDTH + 30) continue
      const [kind, treat] = PARADE[i >> 1]
      if (i & 1) {
        drawTreatIcon(ctx, treat, x, ground + 14 - Math.abs(Math.sin(time * 5 + i)) * 3, 15)
      } else {
        drawEnemyPortrait(ctx, kind, x, ground + 10 - Math.abs(Math.sin(time * 6 + i)) * 4, 24, time)
      }
    }

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const title = easeOutBack(clamp01(t / 0.6))
    ctx.save()
    ctx.translate(MIDDLE_X, top + 46)
    ctx.scale(Math.max(0.01, title), Math.max(0.01, title))
    const gold = ctx.createLinearGradient(0, -18, 0, 16)
    gold.addColorStop(0, '#fffbe0')
    gold.addColorStop(0.5, '#ffd640')
    gold.addColorStop(1, '#f08a0c')
    const words = endingText(game)
    const beaten = words.indexOf('! ')
    if (beaten < 0) {
      ctx.font = sceneFont(34, 900)
      drawSceneText(ctx, words, 0, 0, gold, SCENE_INK, 7)
    } else {
      // The boss beaten on a line of its own over the hive made safe.
      ctx.font = sceneFont(16, 800)
      drawSceneText(ctx, words.slice(0, beaten + 1), 0, -16, '#fff4dc', SCENE_INK, 4)
      ctx.font = sceneFont(30, 900)
      drawSceneText(ctx, words.slice(beaten + 2), 0, 8, gold, SCENE_INK, 7)
    }
    ctx.restore()

    const score = topScore(game.players)
    if (score > 0) {
      ctx.globalAlpha = clamp01((t - 1) / 0.5)
      ctx.font = sceneFont(13, 700)
      drawSceneText(ctx, `Score ${formatScore(score)}`, MIDDLE_X, top + 76, '#ffffff', SCENE_INK, 3)
    }
    const announce = clamp01((t - 3.5) / 0.6)
    if (announce > 0) {
      ctx.globalAlpha = announce
      ctx.save()
      ctx.translate(MIDDLE_X, top + 104)
      const s = 0.8 + 0.2 * easeOutCubic(announce)
      ctx.scale(s, s)
      ctx.font = sceneFont(20, 900)
      drawSceneText(ctx, `Lap ${game.lap + 1} next`, 0, 0, '#fff4dc', SCENE_INK, 4.5)
      ctx.font = sceneFont(12, 700)
      drawSceneText(ctx, 'The pests come back faster', 0, 21, '#ffe3b8', SCENE_INK, 3)
      ctx.restore()
    }
    ctx.restore()
  }

  /** The bees (a bit per slot) on one side of their orbit round the hive, in frame units. */
  #circle(ctx: CanvasRenderingContext2D, dancers: number, time: number, hiveX: number, hiveBase: number, near: boolean): void {
    for (let slot = 0; slot < 2; slot++) {
      if (!(dancers & (1 << slot))) continue
      const angle = time * 1.1 + slot * Math.PI
      const depth = Math.sin(angle)
      if (depth > 0 !== near) continue
      const bee = this.#bees[slot]
      const bob = Math.sin(time * 4.2 + slot * 1.3)
      const x = hiveX + Math.cos(angle) * 124
      const y = hiveBase - 96 + depth * 38 - Math.abs(bob) * 10
      bee.phase = 'playing'
      bee.facing = depth >= 0 ? -1 : 1
      bee.grounded = false
      bee.vy = bob > 0 ? -90 : 90
      bee.vx = bee.facing * 60
      bee.stride += 0.6
      bee.blowPose = (time + slot * 0.7) % 1.6 < 0.16 ? 0.1 : 0
      bee.body.x = x - PLAYER_WIDTH / 2
      bee.body.y = y - HUD_HEIGHT - PLAYER_HEIGHT / 2
      ctx.save()
      ctx.translate(0, HUD_HEIGHT)
      // The far side of the orbit is a little smaller and paler.
      if (!near) ctx.globalAlpha = 0.85
      drawBee(ctx, bee, time)
      ctx.restore()
    }
  }
}

function topScore(players: readonly PlayerState[]): number {
  let best = 0
  for (const player of players) best = Math.max(best, player.score)
  return best
}

/** The hive's dome as a fresh path: wide at its foot, round on top. */
function addDome(ctx: CanvasRenderingContext2D, x: number, base: number, halfWidth: number, height: number): void {
  ctx.beginPath()
  ctx.moveTo(x - halfWidth, base)
  ctx.bezierCurveTo(x - halfWidth - 4, base - height * 0.58, x - halfWidth * 0.62, base - height, x, base - height)
  ctx.bezierCurveTo(x + halfWidth * 0.62, base - height, x + halfWidth + 4, base - height * 0.58, x + halfWidth, base)
  ctx.closePath()
}

/** The saved hive: a woven straw dome on a board, a doorway, and a little crown. */
function drawHive(ctx: CanvasRenderingContext2D, x: number, base: number, time: number): void {
  const halfWidth = 78
  const height = 124
  const top = base - height
  ctx.save()
  // A soft glow behind it, breathing slowly.
  const glow = ctx.createRadialGradient(x, base - 60, 20, x, base - 60, 168 + Math.sin(time * 1.7) * 6)
  glow.addColorStop(0, 'rgba(255, 255, 240, 0.62)')
  glow.addColorStop(1, 'rgba(255, 255, 240, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, base - 60, 180, 0, TAU)
  ctx.fill()

  // The board it stands on.
  ctx.lineJoin = 'round'
  ctx.beginPath()
  addPanel(ctx, x - halfWidth - 16, base - 3, (halfWidth + 16) * 2, 10, 3)
  ctx.fillStyle = '#9a5a26'
  ctx.fill()
  ctx.lineWidth = 2.2
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.fillStyle = '#c47d3e'
  ctx.fillRect(x - halfWidth - 13, base - 1, (halfWidth + 13) * 2, 2)

  // The dome.
  addDome(ctx, x, base, halfWidth, height)
  ctx.fillStyle = '#f0b440'
  ctx.fill()
  ctx.save()
  ctx.clip()
  // Coils of straw, each a rolled band bowed toward the viewer.
  const coils = 7
  const step = height / coils
  for (let i = 1; i < coils; i++) {
    const y = base - i * step
    const bow = 7 * (1 - i / coils)
    ctx.beginPath()
    ctx.moveTo(x - halfWidth - 8, y)
    ctx.quadraticCurveTo(x, y + bow * 2, x + halfWidth + 8, y)
    ctx.lineWidth = 2
    ctx.strokeStyle = '#b87414'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x - halfWidth - 8, y + 2.6)
    ctx.quadraticCurveTo(x, y + 2.6 + bow * 2, x + halfWidth + 8, y + 2.6)
    ctx.lineWidth = 1.4
    ctx.strokeStyle = '#ffe08a'
    ctx.stroke()
  }
  // A few stitches binding the coils.
  ctx.lineWidth = 1.3
  ctx.strokeStyle = '#c98a24'
  ctx.beginPath()
  for (let i = 0; i < coils; i++) {
    const y = base - (i + 1) * step
    for (let k = -3; k <= 3; k++) {
      const sx = x + k * 22 + (i & 1 ? 11 : 0)
      ctx.moveTo(sx - 2, y + 5 + 7 * (1 - i / coils) * (1 - (k / 4) * (k / 4)))
      ctx.lineTo(sx + 2, y + step - 3)
    }
  }
  ctx.stroke()
  // Light from the upper left, shade to the lower right.
  const shade = ctx.createLinearGradient(x - halfWidth, top, x + halfWidth, base)
  shade.addColorStop(0, 'rgba(255, 250, 220, 0.35)')
  shade.addColorStop(0.5, 'rgba(255, 250, 220, 0)')
  shade.addColorStop(1, 'rgba(130, 60, 0, 0.32)')
  ctx.fillStyle = shade
  ctx.fillRect(x - halfWidth - 8, top, halfWidth * 2 + 16, height)
  ctx.restore()
  addDome(ctx, x, base, halfWidth, height)
  ctx.lineWidth = 2.6
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()

  // The doorway, with a lip of wax.
  ctx.beginPath()
  ctx.moveTo(x - 15, base)
  ctx.lineTo(x - 15, base - 11)
  ctx.arc(x, base - 11, 15, Math.PI, 0)
  ctx.lineTo(x + 15, base)
  ctx.closePath()
  ctx.fillStyle = '#3a1d05'
  ctx.fill()
  ctx.lineWidth = 2.4
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, base - 11, 11, Math.PI * 1.15, Math.PI * 1.6)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#7a4210'
  ctx.stroke()

  // The crown on top.
  const crownY = top + 3
  ctx.beginPath()
  ctx.moveTo(x - 16, crownY)
  ctx.lineTo(x - 19, crownY - 17)
  ctx.lineTo(x - 8, crownY - 8)
  ctx.lineTo(x, crownY - 21)
  ctx.lineTo(x + 8, crownY - 8)
  ctx.lineTo(x + 19, crownY - 17)
  ctx.lineTo(x + 16, crownY)
  ctx.closePath()
  ctx.fillStyle = '#ffd640'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.fillStyle = '#c23a8a'
  ctx.beginPath()
  ctx.arc(x, crownY - 6, 2.6, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#fff6c8'
  ctx.beginPath()
  ctx.arc(x - 11, crownY - 3, 1.3, 0, TAU)
  ctx.moveTo(x + 12.3, crownY - 3)
  ctx.arc(x + 11, crownY - 3, 1.3, 0, TAU)
  ctx.fill()
  ctx.restore()
}
