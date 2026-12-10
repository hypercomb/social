// games/solomon/shell/held-items.ts
//
// What the traveller holds, as one list for every place: the glint purse,
// the wand, embers, the key, the Stand, a weapon, a spell, charms, keepsakes
// and timed effects, in that order. Each row is a part, so its text is the
// one the look view shows. A stub until the list is written: it is empty.

import type { Engine } from '../engine/engine.js'
import type { LabyrinthJourney } from '../places/labyrinth-journey.js'
import type { TowerRunDoc } from '../places/tower-run.js'
import type { HexwrightOptions } from '../hive/options-doc.js'
import type { PartsSwitch } from '../parts/parts-switch.js'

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

export function heldItems(
  _engine: Engine, _journey: LabyrinthJourney | null, _run: TowerRunDoc | null, _options: HexwrightOptions, _parts: PartsSwitch,
): HeldItem[] {
  return []
}

/** A row of held items in a place's DOM: a list a screen reader reads. */
export interface HeldRow {
  update(items: readonly HeldItem[]): void
  dispose(): void
}

/** Mounts a `.sol-held` list in `root`. */
export function mountHeldRow(root: HTMLElement): HeldRow {
  const list = document.createElement('ul')
  list.className = 'sol-held'
  list.setAttribute('role', 'list')
  list.setAttribute('aria-label', 'Held')
  root.append(list)
  return {
    update: items => {
      list.replaceChildren(...items.map(item => {
        const row = document.createElement('li')
        row.dataset['part'] = item.id
        row.textContent = item.id
        return row
      }))
    },
    dispose: () => list.remove(),
  }
}
