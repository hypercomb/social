// games/solomon/shell/held-items.ts
//
// What the traveller holds, as one list for every place: glints, the wand,
// embers, the key, the Stand, a weapon, a spell, charms, keepsakes and timed
// effects, in that order. Each row is a part, so its text is the
// one the look view shows. The same list feeds a canvas strip under a room
// (hit-tested through `heldBoxes`) and a DOM row a screen reader reads.
// Neither ever pauses play.

import type { Engine } from '../engine/engine.js'
import type { LabyrinthJourney } from '../places/labyrinth-journey.js'
import { towerWallet, type TowerRunDoc } from '../places/tower-run.js'
import type { SolomonsKingdomOptions } from '../hive/options-doc.js'
import { partLook } from '../hive/catalog.js'
import type { PartsSwitch } from '../parts/parts-switch.js'
import type { HeldBox } from '../art/hud.js'
import { drawItemIcon } from '../art/item-sprites.js'
import { HELD_TIP_CSS, HeldTooltip, heldName } from './held-tooltip.js'

export interface HeldItem {
  /** The part id: the same row the look view shows. */
  readonly id: string
  /** The art look. */
  readonly look: string
  /** Embers, glints. */
  readonly count?: number
  /** Seconds left, for a timed effect. */
  readonly timeLeft?: number
  /** Charms: it has an options switch. */
  readonly switchable: boolean
  readonly on: boolean
  readonly source: 'start' | 'found' | 'shop' | 'skill' | 'secret' | 'set'
}

/** The dials are the items that set them running: their kind words are persisted. */
const SUN_DIAL = 'pageTime'
const MOON_DIAL = 'pageSpace'

/** A held offer is shown while it applies: these only for the world they were bought for. */
const WORLD_BOUND_OFFERS = new Set(['slow-sand', 'key-finder', 'chime'])

const item = (id: string, source: HeldItem['source'], extra: Partial<HeldItem> = {}): HeldItem =>
  ({ id, look: partLook(id), switchable: false, on: true, source, ...extra })

/** Everything held now. `engine` is the room under way (null on the island
 *  and in chambers); `journey` carries the kit between rooms; `run` is the
 *  climb when there is one. Charms show their switch from `options`. */
export function heldItems(
  engine: Engine | null, journey: LabyrinthJourney | null, run: TowerRunDoc | null, options: SolomonsKingdomOptions, _parts: PartsSwitch,
): HeldItem[] {
  const items: HeldItem[] = []
  const climb = run?.active ? run : null
  if (climb) {
    const score = engine ? engine.score : climb.score
    items.push(item('glint', 'found', { count: Math.max(0, towerWallet({ ...climb, score })) }))
  }
  items.push(item('wand', 'start'))
  if (engine && engine.ammo.length > 0) items.push(item('embers', 'found', { count: engine.ammo.length }))
  if (engine?.items.some(found => found.kind === 'key' && found.taken)) items.push(item('key', 'found'))
  const kit = engine?.kit ?? journey?.kit ?? []
  if (kit.includes('stand')) items.push(item('stand', 'found'))
  const weapon = engine ? engine.weapon : journey?.weapon ?? null
  if (weapon) items.push(item(weapon, 'found'))
  const spell = engine ? engine.spell : journey?.spell ?? null
  if (spell) {
    const running = spell === 'hold' ? engine?.holdT : spell === 'ward' ? engine?.wardT : 0
    items.push(item(spell, 'found', running && running > 0 ? { timeLeft: running } : {}))
  }
  if (climb) {
    for (const charm of climb.charms) {
      items.push(item(charm.id, charm.from, { switchable: true, on: options.charms[charm.id] !== false }))
    }
    for (const piece of climb.pieces) items.push(item(piece, 'secret'))
    // A held offer has no clock of its own: the wax drop is armed until the
    // candle first runs low, slow sand lasts the world. Holding it is the state.
    const world = climb.phase.world
    for (const held of climb.held) {
      if (WORLD_BOUND_OFFERS.has(held.effect) && held.world !== world) continue
      items.push(item(held.offer, 'shop'))
    }
  }
  const tower = engine?.world.tower
  if (tower && tower.sun > 0) items.push(item(SUN_DIAL, 'found', { timeLeft: tower.sun }))
  if (tower && tower.moon > 0) items.push(item(MOON_DIAL, 'found', { timeLeft: tower.moon }))
  return items
}

// ── pointing at a held item ─────────────────────────────────────────────

/** How long a touch must rest on an item before its tooltip shows. */
export const HELD_PRESS_MS = 450
/** A touch that moves further than this, in CSS px, is a drag, not a press. */
export const HELD_PRESS_SLOP = 8
/** How long a tooltip stays after the touch that showed it lifts. */
export const HELD_LINGER_MS = 1500

/** Where a held item sits, for a strip drawn on a canvas. */
export interface HeldStripSource {
  items(): readonly HeldItem[]
  /** The boxes, in the strip's own pixels (`heldBoxes`). */
  boxes(): readonly HeldBox[]
  /** A client point in the strip's own pixels; null when the strip is not shown. */
  toStrip(clientX: number, clientY: number): { readonly x: number; readonly y: number } | null
  /** A box's rect in client pixels. */
  toClient(box: HeldBox): DOMRect
}

/** What a pointer over the strip is on: one item, or the folded rest. */
function itemsAt(source: HeldStripSource, clientX: number, clientY: number): { target: HeldItem | HeldItem[]; rect: DOMRect } | null {
  const point = source.toStrip(clientX, clientY)
  if (!point) return null
  const boxes = source.boxes()
  const index = boxes.findIndex(box => point.x >= box.x && point.x < box.x + box.w && point.y >= box.y && point.y < box.y + box.h)
  if (index < 0) return null
  const box = boxes[index]!, items = source.items()
  const target = box.more ? items.slice(index) : items[index]
  if (!target) return null
  return { target, rect: source.toClient(box) }
}

/** Shows `tooltip` for what the pointer rests on, over `target`: on hover
 *  with a mouse, and after a press of `HELD_PRESS_MS` with a touch. A long
 *  press is held from the page's back gesture. Returns the release. */
export function watchHeld(target: HTMLElement, at: (event: PointerEvent) => { target: HeldItem | HeldItem[]; rect: DOMRect } | null, tooltip: HeldTooltip): () => void {
  let press: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | null = null
  let pressed = false
  const cancel = (): void => { if (press) clearTimeout(press.timer); press = null }
  const show = (found: { target: HeldItem | HeldItem[]; rect: DOMRect } | null): void => {
    if (found) tooltip.showFor(found.target, found.rect)
    else tooltip.hide()
  }
  const move = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > HELD_PRESS_SLOP) cancel()
      return
    }
    show(at(event))
  }
  const down = (event: PointerEvent): void => {
    cancel()
    pressed = false
    if (event.pointerType !== 'touch') return
    const found = at(event)
    if (!found) return
    press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => { press = null; pressed = true; show(found) }, HELD_PRESS_MS) }
  }
  const up = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') return
    cancel()
    if (tooltip.isShown) tooltip.hideSoon(HELD_LINGER_MS)
  }
  const leave = (event: PointerEvent): void => { if (event.pointerType !== 'touch') tooltip.hide() }
  // A long press on a phone also raises a context menu, which the overlay
  // reads as "go back": the press that showed a tooltip keeps it.
  const menu = (event: Event): void => {
    if (!press && !pressed) return
    pressed = false
    event.preventDefault()
    event.stopPropagation()
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerdown', down)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
  target.addEventListener('pointerleave', leave)
  target.addEventListener('contextmenu', menu)
  return () => {
    cancel()
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerdown', down)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
    target.removeEventListener('pointerleave', leave)
    target.removeEventListener('contextmenu', menu)
  }
}

/** Hover and long-press tooltips for a strip drawn on `canvas`. */
export function watchHeldStrip(canvas: HTMLElement, source: HeldStripSource, tooltip: HeldTooltip): () => void {
  return watchHeld(canvas, event => itemsAt(source, event.clientX, event.clientY), tooltip)
}

// ── the DOM row ─────────────────────────────────────────────────────────

/** A row of held items in a place's DOM: a list a screen reader reads. */
export interface HeldRow {
  readonly element: HTMLUListElement
  /** The tooltip that describes the row: the one it was given, or its own,
   *  so a place can hand the same one to every other held view it holds. */
  readonly tooltip: HeldTooltip
  update(items: readonly HeldItem[]): void
  dispose(): void
}

/** Draws one held item's icon into a square of `size` CSS px. */
export type HeldPainter = (ctx: CanvasRenderingContext2D, look: string, size: number, time: number) => void

export interface HeldRowOptions {
  /** The tooltip to show; without one the row makes its own in `root`. */
  readonly tooltip?: HeldTooltip
  /** Paints each icon; without one the row paints the game's own item icons. */
  readonly paint?: HeldPainter
  /** Read by a screen reader only: for a strip already drawn on a canvas. */
  readonly visuallyHidden?: boolean
}

/** The CSS px of an icon in the row. */
const ICON_PX = 20
/** The canvas pixels behind each CSS px of an icon. */
const ICON_DENSITY = 2

/** What changes a row's look: redrawn only when it does. */
const rowKey = (items: readonly HeldItem[]): string =>
  items.map(held => `${held.id}:${held.look}:${held.count ?? ''}:${held.timeLeft === undefined ? '' : Math.ceil(held.timeLeft)}:${held.on}`).join('|')

/** Mounts a `.sol-held` list in `root`: one button per item, each described
 *  by the tooltip, which shows on hover, on focus and on a long press. */
export function mountHeldRow(root: HTMLElement, options: HeldRowOptions = {}): HeldRow {
  const list = document.createElement('ul')
  list.className = options.visuallyHidden ? 'sol-held sol-held-hidden' : 'sol-held'
  list.setAttribute('role', 'list')
  list.setAttribute('aria-label', 'Held')
  root.append(list)
  const owned = options.tooltip ? null : new HeldTooltip(root)
  const tooltip = options.tooltip ?? owned!
  let items: readonly HeldItem[] = []
  let key = ''
  const at = (event: Event): { target: HeldItem; rect: DOMRect } | null => {
    const button = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('.sol-held-item')
    const index = button ? Number(button.dataset['index']) : -1
    const found = items[index]
    return found && button ? { target: found, rect: button.getBoundingClientRect() } : null
  }
  const release = watchHeld(list, at, tooltip)
  const focus = (event: FocusEvent): void => { const found = at(event); if (found) tooltip.showFor(found.target, found.rect) }
  const blur = (): void => tooltip.hide()
  list.addEventListener('focusin', focus)
  list.addEventListener('focusout', blur)
  return {
    element: list,
    tooltip,
    update: next => {
      items = next
      const nextKey = rowKey(next)
      if (nextKey === key) return
      key = nextKey
      list.replaceChildren(...next.map((held, index) => {
        const row = document.createElement('li')
        row.dataset['part'] = held.id
        const button = document.createElement('button')
        button.type = 'button'
        button.className = held.on ? 'sol-held-item' : 'sol-held-item is-off'
        button.dataset['index'] = String(index)
        button.setAttribute('aria-label', held.count !== undefined ? `${heldName(held)}, ${held.count}` : heldName(held))
        button.setAttribute('aria-describedby', tooltip.id)
        // A list mirrored from a canvas strip is read, never tabbed onto:
        // a keyboard user cannot see where it is.
        if (options.visuallyHidden) button.tabIndex = -1
        else {
          const icon = document.createElement('canvas')
          icon.width = ICON_PX * ICON_DENSITY
          icon.height = ICON_PX * ICON_DENSITY
          icon.setAttribute('aria-hidden', 'true')
          paintIcon(icon, held.look, options.paint ?? drawItemIcon)
          button.append(icon)
        }
        if (held.count !== undefined) {
          const count = document.createElement('span')
          count.className = 'sol-held-count'
          count.textContent = String(held.count)
          button.append(count)
        }
        row.append(button)
        return row
      }))
    },
    dispose: () => {
      release()
      list.removeEventListener('focusin', focus)
      list.removeEventListener('focusout', blur)
      tooltip.hide()
      owned?.dispose()
      list.remove()
    },
  }
}

function paintIcon(canvas: HTMLCanvasElement, look: string, paint: HeldPainter): void {
  let ctx: CanvasRenderingContext2D | null = null
  try { ctx = canvas.getContext('2d') } catch { ctx = null }
  if (!ctx) return
  ctx.setTransform(ICON_DENSITY, 0, 0, ICON_DENSITY, 0, 0)
  paint(ctx, look, ICON_PX, 0)
}

export const HELD_CSS = `
.sol-held{display:flex;gap:4px;flex:1;margin:0;padding:0;list-style:none;min-width:0;flex-wrap:wrap}
.sol-held-item{position:relative;display:grid;place-items:center;min-width:24px;height:24px;padding:2px;border:1px solid rgba(255,224,138,.3);border-radius:4px;background:rgba(14,18,30,.55);color:#f3ead8;font:600 10px system-ui,sans-serif;cursor:help}
.sol-held-item canvas{width:${ICON_PX}px;height:${ICON_PX}px;display:block}
.sol-held-item.is-off{opacity:.5}
.sol-held-item:focus-visible{outline:2px solid #ffe08a;outline-offset:1px}
.sol-held-count{position:absolute;right:-3px;bottom:-4px;padding:0 2px;border-radius:4px;background:#1c1230;color:#ffe08a;font-size:9px;line-height:12px}
.sol-held-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(forced-colors:active){.sol-held-item{border-color:ButtonText}}
${HELD_TIP_CSS}
`
