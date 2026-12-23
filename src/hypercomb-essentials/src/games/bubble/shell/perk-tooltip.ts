// games/bubble/shell/perk-tooltip.ts
//
// THE PERK TOOLTIP. Hovering a held perk's icon in the score bar (or
// pressing and holding it on a touch screen) shows its name, what it does,
// how far it has climbed this round, its switch and where it came from. The
// passive shelf's plates answer the same way, with how long the passive
// lasts. The words come from the current plan's item rows (the built-in rows
// in flat mode), so the tooltip, the options panel and the look share one
// description; the numbers come from the tables the engine plays by, so they
// stay true when the numbers are retuned.
//
// One `div.bb-tooltip` with role="tooltip", over the page; its styles are the
// page's (shell/page.ts). Hovering never pauses: the overlay calls `update`
// from its frame loop while the tooltip shows, so a timed power counts down
// live. The words are English, like the rest of the game's words.

import type { PassiveIconBox, PerkIconBox } from '../art/hud.js'
import { passiveIconBoxes, perkIconBoxes } from '../art/hud.js'
import {
  CLOVER_RANGE_OF, FLY_STRIDE_OF, GLIDE_FALL_OF, MINT_SHOT_PACE_OF, NECTAR_SPEED_OF, REED_LONG_OF, ROSE_REACH_OF,
  RUN_SPEED_OF, STIR_NAP_OF, STIR_PACE_OF, THISTLE_FAN_OF, TILE, WING_TIME_OF,
} from '../engine/constants.js'
import {
  PASSIVE_KEPT_TEXT, PASSIVE_NAMES, PASSIVE_SHARED_TEXT, passiveLeftText, RANGE_STOP_NAMES, rangeKeyText, STAGED_SHORT_NAMES,
} from '../engine/task-fit.js'
import type { GameReadout, ItemEffect, PerkSource, PlannedItem, PlayerState, SkillKind, StagedPerk } from '../engine/types.js'
import { perkStageOf, rangeStopOf } from '../engine/world.js'

/** A touch held this long on an icon shows its tooltip. */
export const PRESS_HOLD_MS = 450
/** A tooltip a touch showed stays this long after the finger lifts. */
export const HOLD_LINGER_MS = 1500
/** A touch that moves farther than this (CSS pixels) is no hold. */
const HOLD_SLOP = 10
const PERCENT = 100
const TOOLTIP_ID = 'bb-tooltip'
/** CSS pixels between the tooltip and the icon it is about. */
const TOOLTIP_AIR = 6

/** The boxes a tooltip answers for: the perk row's icons and the passive shelf's plates. */
export type TooltipBox = PerkIconBox | PassiveIconBox
/** A tooltip's lines, its name first. */
export type TooltipWords = readonly string[]

/** The slice of the page the tooltip uses. */
export interface TooltipPage {
  readonly root: HTMLElement
  readonly canvas: HTMLCanvasElement
}
/** The slice of the renderer the tooltip uses: a canvas point on the frame. */
export interface TooltipRenderer {
  framePointAt(cssX: number, cssY: number): { x: number; y: number }
}

const NUMERALS: readonly string[] = ['', 'I', 'II', 'III']
const SOURCE_WORDS: Readonly<Record<Exclude<PerkSource['how'], 'skill' | 'dealt'>, string>> = {
  'power-up': 'From a power-up',
  shop: 'Bought in the shop',
  lucky: 'A lucky secret',
  task: 'A task\'s reward',
}
const SKILL_WORDS: Readonly<Record<SkillKind, string>> = {
  blows: 'blowing bubbles',
  pops: 'popping bubbles',
  jumps: 'jumping',
  traps: 'trapping pests',
  chains: 'chain pops',
  bounces: 'bouncing on bubbles',
  walk: 'walking',
}
const FALLBACK_NAMES: Readonly<Record<'wax-shield' | 'waggle-compass', string>> = {
  'wax-shield': 'Wax shield',
  'waggle-compass': 'Waggle compass',
}
export const COMPASS_ROUND_TEXT = 'This round only: gone when the round ends or you lose a bee'

const percentOf = (share: number): number => Math.round(share * PERCENT)

/** The row an item names: by its id, else the row whose effect is `effect`. */
function rowFor(items: readonly PlannedItem[], id: string | null | undefined, effect: ItemEffect): PlannedItem | null {
  return (id ? items.find(item => item.id === id) : undefined) ?? items.find(item => item.effect === effect) ?? null
}

/** The thistle's stir line at a thistle stage: how much faster the pests
 *  move and how much sooner a trapped pest wakes while a bee holds it. Null
 *  for a stage that does not stir (0: not held, or switched off). */
export function thistleStirLineText(stage: number): string | null {
  if (!Number.isInteger(stage) || stage < 1 || stage >= STIR_PACE_OF.length || stage >= STIR_NAP_OF.length) return null
  const faster = percentOf(STIR_PACE_OF[stage] - 1)
  const sooner = percentOf(1 - STIR_NAP_OF[stage])
  return `While you hold it, pests move ${faster}% faster and wake ${sooner}% sooner`
}

/** What a perk does at stage II or III this round, measured against stage I,
 *  ending with when it goes back. Null at stage I. */
export function stageLineText(perk: StagedPerk, stage: number): string | null {
  if (!Number.isInteger(stage) || stage < 2 || stage >= NUMERALS.length) return null
  const name = STAGED_SHORT_NAMES[perk]
  let what: string
  switch (perk) {
    case 'nectar':
      what = `${percentOf(NECTAR_SPEED_OF[stage] / NECTAR_SPEED_OF[1] - 1)}% faster than ${name} I`
      break
    case 'shoe':
      what = `runs ${percentOf(RUN_SPEED_OF[stage] / RUN_SPEED_OF[1] - 1)}% faster than ${name} I`
      break
    case 'wings': {
      const across = percentOf(FLY_STRIDE_OF[stage] / FLY_STRIDE_OF[1] - 1)
      what = `a ${WING_TIME_OF[stage].toFixed(1)} s tank, flying across ${across}% faster`
      break
    }
    case 'umbrella':
      what = `falls ${percentOf(1 - GLIDE_FALL_OF[stage] / GLIDE_FALL_OF[1])}% slower than ${name} I`
      break
    case 'clover':
      what = `${percentOf(CLOVER_RANGE_OF[stage] / CLOVER_RANGE_OF[1] - 1)}% farther than ${name} I`
      break
    case 'mint':
      what = `${stage === 2 ? 'hold to keep blowing' : 'hold to keep blowing, faster'}; bubbles fly out ${percentOf(MINT_SHOT_PACE_OF[stage] / MINT_SHOT_PACE_OF[1] - 1)}% faster`
      break
    case 'thistle':
      what = `up to ${1 + THISTLE_FAN_OF[stage]} bubbles a blow`
      break
    case 'rose':
      what = `pulls treats from ${ROSE_REACH_OF[stage] / TILE} tiles`
      break
    case 'reed-pipe':
      what = `Long flies ${REED_LONG_OF[stage]} shots`
      break
    default: {
      const unhandled: never = perk
      return unhandled
    }
  }
  return `${name} ${NUMERALS[stage]} this round: ${what}. Back to ${name} I when the round ends.`
}

/** Flight remaining in the current tank. */
export function wingLineText(player: Pick<PlayerState, 'wing'>): string {
  if (player.wing >= 1) return 'Flight tank: full'
  return 'Flight tank: ' + percentOf(Math.max(0, player.wing)) + '%'
}

/** Where a power came from, in a line; null when it says nothing (a dealt one). */
function sourceText(source: PerkSource | null | undefined): string | null {
  if (!source) return null
  switch (source.how) {
    case 'skill': return source.skill ? `Earned by skill: ${SKILL_WORDS[source.skill]}` : 'Earned by skill'
    case 'dealt': return null
    case 'power-up':
    case 'shop':
    case 'lucky':
    case 'task':
      return SOURCE_WORDS[source.how]
    default: {
      const unhandled: never = source.how
      return unhandled
    }
  }
}

/** What the tooltip says over a box. `items`: the current plan's item rows
 *  (the built-in rows in flat mode); `touch`: the screen is a touch screen,
 *  so the range button is worth naming. */
export function perkTooltipWords(game: GameReadout, box: TooltipBox, items: readonly PlannedItem[], touch = false): TooltipWords {
  if ('passive' in box) {
    const passive = box.passive
    const row = rowFor(items, passive.row, passive.kind)
    const lines = [row?.name ?? PASSIVE_NAMES[passive.kind]]
    if (row) lines.push(row.does)
    lines.push(passiveLeftText(passive, game.detour === null), PASSIVE_KEPT_TEXT)
    if (game.playerCount === 2) lines.push(PASSIVE_SHARED_TEXT)
    return lines
  }
  const player = game.players.find(candidate => candidate.slot === box.slot)
  const power = box.power
  if (power === 'wax-shield') {
    const row = rowFor(items, player?.shieldFrom?.row, 'wax-shield')
    const lines = [row?.name ?? FALLBACK_NAMES['wax-shield']]
    if (row) lines.push(row.does)
    lines.push(`${Math.max(0, Math.ceil(player?.shield ?? 0))} s left`)
    const source = sourceText(player?.shieldFrom)
    if (source) lines.push(source)
    return lines
  }
  if (power === 'waggle-compass') {
    const row = rowFor(items, player?.compass, 'waggle-compass')
    const lines = [row?.name ?? FALLBACK_NAMES['waggle-compass']]
    if (row) lines.push(row.does)
    lines.push(COMPASS_ROUND_TEXT)
    return lines
  }
  const source = player?.perkSources[power]
  const row = rowFor(items, source?.row, power)
  const stage = player ? perkStageOf(player, power) : 0
  const lines = [`${row?.name ?? STAGED_SHORT_NAMES[power]}${stage >= 2 ? ` ${NUMERALS[stage]}` : ''}`]
  if (row) lines.push(row.does)
  const staged = stageLineText(power, stage)
  if (staged) lines.push(staged)
  if (power === 'thistle') {
    const stir = thistleStirLineText(stage)
    if (stir) lines.push(stir)
  }
  if (power === 'reed-pipe' && player) {
    const key = rangeKeyText(game.playerCount, player.slot)
    lines.push(`Range now: ${RANGE_STOP_NAMES[rangeStopOf(player)]}. Change it as you play: ${key}, pad Y${touch ? ' or the range button' : ''}.`)
  }
  lines.push(player?.settings.switches[power] === false ? 'Off in the options' : 'On')
  if (power === 'wings' && player) lines.push(wingLineText(player))
  // The reed pipe is dealt; its one source is not worth a line.
  const from = power === 'reed-pipe' ? null : sourceText(source)
  if (from) lines.push(from)
  return lines
}

/** Two boxes are the same icon: the same bee's power, or the same passive. */
function sameBox(a: TooltipBox, b: TooltipBox): boolean {
  if ('passive' in a || 'passive' in b) return 'passive' in a && 'passive' in b && a.passive.kind === b.passive.kind
  return a.slot === b.slot && a.power === b.power
}

/** The boxes on screen now, perks first; none on the title. */
export function tooltipBoxesOf(game: GameReadout): readonly TooltipBox[] {
  if (game.state === 'ready') return []
  return [...perkIconBoxes(game), ...passiveIconBoxes(game)]
}

export class PerkTooltip {
  readonly #page: TooltipPage
  readonly #renderer: TooltipRenderer
  readonly #words: (game: GameReadout, box: TooltipBox) => TooltipWords
  readonly #readout: () => GameReadout | null
  #element: HTMLDivElement | null
  /** The icon the tooltip is about, while it shows. */
  #box: TooltipBox | null = null
  /** A touch held on an icon, waiting to become a tooltip. */
  #hold: { readonly pointer: number; readonly x: number; readonly y: number; readonly timer: ReturnType<typeof setTimeout> } | null = null
  #linger: ReturnType<typeof setTimeout> | null = null
  /** A hold just showed the tooltip: the click that follows is not a tap. */
  #swallowClick = false
  readonly #unbind: (() => void)[] = []

  /** `readout` gives the game to hit-test against when a pointer moves. */
  constructor(page: TooltipPage, renderer: TooltipRenderer, words: (game: GameReadout, box: TooltipBox) => TooltipWords, readout: () => GameReadout | null) {
    this.#page = page
    this.#renderer = renderer
    this.#words = words
    this.#readout = readout
    const element = document.createElement('div')
    element.className = 'bb-tooltip'
    element.id = TOOLTIP_ID
    element.setAttribute('role', 'tooltip')
    element.hidden = true
    page.root.appendChild(element)
    this.#element = element
    const canvas = page.canvas
    this.#listen(canvas, 'pointermove', this.#onMove)
    this.#listen(canvas, 'pointerleave', this.#onLeave)
    this.#listen(canvas, 'pointerdown', this.#onDown)
    this.#listen(canvas, 'pointerup', this.#onUp)
    this.#listen(canvas, 'pointercancel', this.#onCancel)
    // Before the canvas's own listeners: the click a hold leaves behind is no tap.
    this.#listen(page.root, 'click', this.#onClick, true)
  }

  /** Is the tooltip showing? */
  get showing(): boolean { return this.#box !== null }

  /** The element, while the tooltip lives. */
  get element(): HTMLDivElement | null { return this.#element }

  /** Say the words again for the icon shown, as the game has it now. */
  update(game: GameReadout): void {
    const shown = this.#box
    if (!shown) return
    const box = tooltipBoxesOf(game).find(candidate => sameBox(candidate, shown))
    if (box) this.#show(game, box)
    else this.hide()
  }

  hide(): void {
    this.#box = null
    if (this.#element) this.#element.hidden = true
    this.#page.canvas.removeAttribute('aria-describedby')
  }

  dispose(): void {
    this.#cancelHold()
    if (this.#linger) clearTimeout(this.#linger)
    this.#linger = null
    for (const unbind of this.#unbind.splice(0)) unbind()
    this.hide()
    this.#element?.remove()
    this.#element = null
  }

  // ── pointers ────────────────────────────────────────────────────────────

  #listen<E extends Event>(target: EventTarget, type: string, listener: (event: E) => void, capture = false): void {
    const handler = listener as EventListener
    target.addEventListener(type, handler, capture)
    this.#unbind.push(() => target.removeEventListener(type, handler, capture))
  }

  #onMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      const hold = this.#hold
      if (hold && hold.pointer === event.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > HOLD_SLOP) this.#cancelHold()
      return
    }
    const game = this.#readout()
    const box = game ? this.#boxAt(game, event.clientX, event.clientY) : null
    if (game && box) this.#show(game, box)
    else this.hide()
  }

  #onLeave = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') this.hide()
  }

  #onDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return
    this.#cancelHold()
    const game = this.#readout()
    const box = game ? this.#boxAt(game, event.clientX, event.clientY) : null
    if (!box) return
    const timer = setTimeout(() => {
      this.#hold = null
      const now = this.#readout()
      if (!now) return
      this.#swallowClick = true
      if (this.#linger) clearTimeout(this.#linger)
      this.#linger = null
      this.#show(now, box)
    }, PRESS_HOLD_MS)
    this.#hold = { pointer: event.pointerId, x: event.clientX, y: event.clientY, timer }
  }

  #onUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return
    this.#cancelHold()
    if (!this.#box) return
    if (this.#linger) clearTimeout(this.#linger)
    this.#linger = setTimeout(() => {
      this.#linger = null
      this.hide()
    }, HOLD_LINGER_MS)
  }

  #onCancel = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') this.#cancelHold()
  }

  #onClick = (event: Event): void => {
    if (!this.#swallowClick || event.target !== this.#page.canvas) return
    this.#swallowClick = false
    event.stopPropagation()
    event.preventDefault()
  }

  #cancelHold(): void {
    if (this.#hold) clearTimeout(this.#hold.timer)
    this.#hold = null
  }

  // ── showing ─────────────────────────────────────────────────────────────

  /** The first box holding a viewport point, or null. */
  #boxAt(game: GameReadout, clientX: number, clientY: number): TooltipBox | null {
    const canvas = this.#page.canvas.getBoundingClientRect()
    const point = this.#renderer.framePointAt(clientX - canvas.left, clientY - canvas.top)
    return tooltipBoxesOf(game).find(box =>
      Math.abs(point.x - box.x) <= box.w / 2 && Math.abs(point.y - box.y) <= box.h / 2) ?? null
  }

  #show(game: GameReadout, box: TooltipBox): void {
    const element = this.#element
    if (!element) return
    this.#box = box
    const lines = this.#words(game, box)
    element.replaceChildren(...lines.map((line, index) => {
      const node = document.createElement(index === 0 ? 'strong' : 'span')
      node.className = index === 0 ? 'bb-tooltip-name' : 'bb-tooltip-line'
      node.textContent = line
      return node
    }))
    element.hidden = false
    this.#page.canvas.setAttribute('aria-describedby', TOOLTIP_ID)
    this.#place(box)
  }

  /** Above the icon, its centre mapped back to CSS through the frame's own
   *  scale, kept inside the page. */
  #place(box: TooltipBox): void {
    const element = this.#element
    if (!element) return
    // The frame transform is a scale and a shift: two points give both.
    const origin = this.#renderer.framePointAt(0, 0)
    const unit = this.#renderer.framePointAt(1, 1)
    const scaleX = unit.x - origin.x, scaleY = unit.y - origin.y
    if (!(scaleX > 0 && scaleY > 0)) return
    const canvas = this.#page.canvas.getBoundingClientRect()
    const root = this.#page.root.getBoundingClientRect()
    const centreX = (box.x - origin.x) / scaleX + canvas.left - root.left
    const iconTop = (box.y - box.h / 2 - origin.y) / scaleY + canvas.top - root.top
    const width = element.offsetWidth
    const height = element.offsetHeight
    const left = Math.max(0, Math.min(root.width - width, centreX - width / 2))
    const above = iconTop - height - TOOLTIP_AIR
    // No room above: under the icon instead.
    const top = above >= 0 ? above : (box.y + box.h / 2 - origin.y) / scaleY + canvas.top - root.top + TOOLTIP_AIR
    element.style.left = `${Math.max(0, left)}px`
    element.style.top = `${Math.max(0, Math.min(Math.max(0, root.height - height), top))}px`
  }
}
