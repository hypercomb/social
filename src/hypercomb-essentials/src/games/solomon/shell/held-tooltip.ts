// games/solomon/shell/held-tooltip.ts
//
// The tooltip over a held item: its part's name and note, shown on hover and
// on a long press; hovering never pauses play. A stub until it is written:
// it shows nothing.

import type { HeldItem } from './held-items.js'

export class HeldTooltip {
  readonly #host: HTMLElement

  constructor(host: HTMLElement) { this.#host = host }

  get host(): HTMLElement { return this.#host }
  get isShown(): boolean { return false }
  /** Shows `item`'s text beside the point (x, y) of the host. */
  show(_item: HeldItem, _x: number, _y: number): void {}
  hide(): void {}
  dispose(): void {}
}
