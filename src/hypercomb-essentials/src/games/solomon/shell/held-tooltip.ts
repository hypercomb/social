// games/solomon/shell/held-tooltip.ts
//
// The tooltip over a held item: its part's name and note (the one text the
// look view shows), its switch, where it came from and how long it has
// left. One per overlay. Showing it never pauses play: it touches nothing
// but its own element.

import { partText } from '../hive/catalog.js'
import type { HeldItem } from './held-items.js'

/** The first tooltip's element id: what each held button is described by.
 *  A second tooltip alive at the same time gets `sol-held-tip-2`, and so on,
 *  so no two elements ever share an id. */
export const HELD_TIP_ID = 'sol-held-tip'
/** The ids of the tooltips alive now. */
const liveIds = new Set<string>()

function takeTipId(): string {
  let id = HELD_TIP_ID
  for (let n = 2; liveIds.has(id); n++) id = `${HELD_TIP_ID}-${n}`
  liveIds.add(id)
  return id
}
/** Clear space between the tooltip and its box, and between it and the host's edge. */
const TIP_GAP = 6

const SOURCE_WORDS: Readonly<Record<HeldItem['source'], string>> = {
  start: 'From: the start',
  found: 'From: found in a room',
  shop: 'From: the shop',
  skill: 'From: a skill earned',
  secret: 'From: a hidden find',
  set: 'From: a whole keepsake set',
}

/** An item's name as the player reads it: its part's name, or its id when no
 *  part is known yet. */
export function heldName(item: HeldItem): string {
  return partText(item.id)?.name ?? item.id
}

/** The tooltip's lines for one item: name (with its count), what it does,
 *  its switch, where it came from, and the time it has left. */
export function heldLines(item: HeldItem): string[] {
  const text = partText(item.id)
  const lines = [item.count !== undefined ? `${heldName(item)} ×${item.count}` : heldName(item)]
  if (text) lines.push(text.note)
  lines.push(item.switchable ? `${item.on ? 'On' : 'Off'} (switch in Options, Tab)` : 'Always on')
  lines.push(SOURCE_WORDS[item.source])
  if (item.timeLeft !== undefined && item.timeLeft > 0) lines.push(`${Math.ceil(item.timeLeft)} s left`)
  return lines
}

export class HeldTooltip {
  readonly #host: HTMLElement
  readonly #element: HTMLDivElement
  #hideTimer: ReturnType<typeof setTimeout> | null = null

  constructor(host: HTMLElement) {
    this.#host = host
    this.#element = document.createElement('div')
    this.#element.id = takeTipId()
    this.#element.className = 'sol-held-tip'
    this.#element.setAttribute('role', 'tooltip')
    this.#element.hidden = true
    host.append(this.#element)
  }

  get host(): HTMLElement { return this.#host }
  get element(): HTMLDivElement { return this.#element }
  /** The element id held buttons are described by. */
  get id(): string { return this.#element.id }
  get isShown(): boolean { return !this.#element.hidden }

  /** Shows `item`'s text (or, for a folded box, every item's name) above
   *  `anchor`, a rect in client pixels, kept inside the host. */
  showFor(item: HeldItem | readonly HeldItem[], anchor: DOMRect): void {
    this.#cancelHide()
    const lines = Array.isArray(item) ? (item as readonly HeldItem[]).map(heldName) : heldLines(item as HeldItem)
    this.#element.replaceChildren(...lines.map((line, index) => {
      const row = document.createElement(index === 0 ? 'strong' : 'span')
      row.textContent = line
      return row
    }))
    this.#element.hidden = false
    const host = this.#host.getBoundingClientRect()
    const width = this.#element.offsetWidth, height = this.#element.offsetHeight
    const left = anchor.left + anchor.width / 2 - width / 2 - host.left
    const above = anchor.top - host.top - height - TIP_GAP
    const top = above >= 0 ? above : anchor.bottom - host.top + TIP_GAP
    this.#element.style.left = `${Math.max(0, Math.min(left, host.width - width))}px`
    this.#element.style.top = `${Math.max(0, Math.min(top, host.height - height))}px`
  }

  /** Shows `item`'s text at the point (x, y) of the host. */
  show(item: HeldItem, x: number, y: number): void {
    const host = this.#host.getBoundingClientRect()
    this.showFor(item, new DOMRect(host.left + x, host.top + y, 0, 0))
  }

  hide(): void {
    this.#cancelHide()
    this.#element.hidden = true
  }

  /** Hides after `ms`, unless it is shown again first. */
  hideSoon(ms: number): void {
    this.#cancelHide()
    this.#hideTimer = setTimeout(() => { this.#hideTimer = null; this.#element.hidden = true }, ms)
  }

  dispose(): void {
    this.#cancelHide()
    liveIds.delete(this.#element.id)
    this.#element.remove()
  }

  #cancelHide(): void {
    if (this.#hideTimer !== null) clearTimeout(this.#hideTimer)
    this.#hideTimer = null
  }
}

export const HELD_TIP_CSS = `
.sol-held-tip{position:absolute;z-index:30;max-width:220px;display:flex;flex-direction:column;gap:2px;padding:6px 9px;border-radius:4px;background:rgba(14,18,30,.94);border:1px solid rgba(255,224,138,.35);color:#f3ead8;font:500 11px/1.35 system-ui,sans-serif;box-shadow:0 6px 16px rgba(0,0,0,.4);pointer-events:none}
.sol-held-tip[hidden]{display:none}
.sol-held-tip strong{font-size:12px;color:#ffe08a}
.sol-held-tip span{color:#d9d4c8}
@media(forced-colors:active){.sol-held-tip{border-color:CanvasText}}
`
