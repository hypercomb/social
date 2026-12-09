// revolucionstyle.com/decor/scene/seams/layout.ts
//
// SEAM (CT11): each role to its place, and the shelf. Owner once its stage
// starts: W1-01.
//
// Today's spots. THE PAGE: the journal's words centred on the page, and the
// artifact that stands beside the header (CT1 role `beside-header`), small, to
// their left as the journal's symbol (jwize, 2026-12-05); under the line, the
// rest take what is left. Every artifact shares the one surface, so smoke is
// never cut off and crosses in front of the words. A lone artifact (a tile
// that IS a decoration) is left to fill the room.
//
// Laid out in two steps: `arrange` measures and says where everything goes,
// `show` puts it there. Between the two the narrow seam may rearrange it.

import type { DecorRole } from '../../kit/decor.js'
import type { DecorSpot, DecorStage } from '../../stage/decor-stage.js'
import { sceneSheet } from '../scene-host.js'

export type SceneSpot = DecorSpot

/** What the layout reads and writes: the surface, the header on it, the
 *  stage, and what the registry says of each artifact. */
export interface SceneRoom {
  readonly host: HTMLElement
  readonly header: HTMLElement
  readonly stage: Pick<DecorStage, 'names' | 'shape' | 'portable' | 'spot'>
  /** Where an artifact belongs in a room. */
  roleOf(name: string): DecorRole | undefined
  /** What an artifact is called, and what a press on it does. */
  named(name: string): { readonly label: string; readonly hint?: string } | undefined
}

/** Where one artifact goes, and where its name is shown beside it on the
 *  shelf when there is room for names. */
export interface ScenePlacement {
  readonly name: string
  readonly spot: SceneSpot
  readonly label?: { readonly x: number; readonly y: number; readonly size: number }
}

export interface SceneArrangement {
  /** The header's left edge. */
  readonly headerLeft: number
  /** Every artifact placed, in the order it is put down. */
  readonly placements: readonly ScenePlacement[]
  /** The shelf's names are this arrangement's: a name shown that it does not
   *  place is taken away. A lone artifact has no shelf and leaves them. */
  readonly shelved: boolean
}

export interface SceneLayout {
  /** Where everything goes on the surface as it measures now; nothing while
   *  it has no size. */
  arrange(room: SceneRoom): SceneArrangement | null
  /** Put everything where the arrangement says, keeping each artifact's spot
   *  in `spots` so a writing box or a panel can be laid beside it. */
  show(room: SceneRoom, arrangement: SceneArrangement, spots: Map<string, SceneSpot>): void
}

export const sceneLayout: SceneLayout = {
  arrange(room) {
    const { host, header, stage } = room
    const width = host.clientWidth, height = host.clientHeight
    if (!width || !height) return null
    const names = stage.names
    if (names.length < 2) {
      const headerLeft = Math.max(8, (width - header.offsetWidth) / 2)
      // Alone, it fills the room; its spot is still known, so a writing box
      // can be laid over it.
      const only = names[0], shape = only ? stage.shape(only) : null
      const placements = only && shape
        ? [{ name: only, spot: { x: width / 2, y: height / 2, width: Math.min(width * 0.8, height * 0.8 * (shape.x / shape.y)) } }]
        : []
      return { headerLeft, placements, shelved: false }
    }

    const placements: ScenePlacement[] = []
    const under = header.offsetTop + header.offsetHeight
    // The header's companion is found by the role it stands in, never by its
    // word.
    const beside = names.find(name => room.roleOf(name) === 'beside-header')
    let headerLeft: number
    if (beside) {
      const size = Math.max(96, Math.min(230, width * 0.15))
      const gap = size * 0.16
      // The words sit in the middle of the page; the companion stands to
      // their left and does not push them off centre. Only a page too narrow
      // for both moves the words over.
      const words = Math.max(8 + size + gap, (width - header.offsetWidth) / 2)
      const left = words - gap - size
      headerLeft = words
      // Level with the words, not with the rule under them.
      placements.push({ name: beside, spot: { x: left + size / 2, y: header.offsetTop + header.offsetHeight * 0.4, width: size } })
    } else headerLeft = Math.max(8, (width - header.offsetWidth) / 2)

    // What is carried about stands on a SHELF down the right side, each with
    // its name beside it; whatever else came up shares the room that is left.
    const shelf = names.filter(name => name !== beside && stage.portable(name))
    const rest = names.filter(name => name !== beside && !stage.portable(name))
    const top = under + height * 0.035, bottom = height - height * 0.035
    const tall = Math.max(40, bottom - top)
    const seal = shelf.length ? Math.max(30, Math.min(58, (tall / shelf.length) * 0.8)) : 0
    // The shelf's width: the seal, and its name when there is room for names.
    const named = width > 620
    const shelfWide = shelf.length ? seal + (named ? seal * 2.6 : 0) + seal * 0.6 : 0
    const spare = width - shelfWide
    const column = spare / Math.max(1, rest.length)
    let edge = spare
    rest.forEach((name, index) => {
      const shape = stage.shape(name)
      if (!shape) return
      const wide = Math.min(column * 0.92, tall * (shape.x / shape.y))
      placements.push({ name, spot: { x: column * (index + 0.5), y: (top + bottom) / 2, width: wide } })
      if (index === rest.length - 1) edge = column * (index + 0.5) + wide / 2
    })
    // The shelf keeps close to what it is carried to, not out at the wall.
    const shelfX = Math.min(width - shelfWide + seal * 0.8, edge + seal * 1.1)
    const step = Math.min(seal * 1.5, tall / Math.max(1, shelf.length))
    const first = (top + bottom) / 2 - (step * (shelf.length - 1)) / 2
    shelf.forEach((name, index) => {
      const y = first + step * index
      placements.push({
        name,
        spot: { x: shelfX, y, width: seal },
        ...(named ? { label: { x: shelfX + seal * 0.75, y, size: Math.max(11, seal * 0.3) } } : {}),
      })
    })
    return { headerLeft, placements, shelved: true }
  },

  show(room, arrangement, spots) {
    const { host, header, stage } = room
    sceneSheet(host, 'layout', LAYOUT_CSS)
    spots.clear()
    header.style.left = `${arrangement.headerLeft}px`
    const labels = new Set<string>()
    for (const { name, spot, label: at } of arrangement.placements) {
      spots.set(name, spot)
      stage.spot(name, spot)
      if (!at) continue
      labels.add(name)
      let label = host.querySelector<HTMLElement>(`.hc-journal-scene-aspect[data-name="${name}"]`)
      if (!label) {
        label = document.createElement('div')
        label.className = 'hc-journal-scene-aspect'
        label.dataset['name'] = name
        const artifact = room.named(name)
        label.textContent = artifact?.label ?? name
        if (artifact?.hint) label.title = artifact.hint
        host.appendChild(label)
      }
      label.style.left = `${at.x}px`
      label.style.top = `${at.y}px`
      label.style.fontSize = `${at.size}px`
    }
    if (!arrangement.shelved) return
    for (const label of host.querySelectorAll<HTMLElement>('.hc-journal-scene-aspect')) {
      if (!labels.has(label.dataset['name'] ?? '')) label.remove()
    }
  },
}

/** Each name on the shelf, dim beside what it names. */
const LAYOUT_CSS = `
#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:#d9c79a;font-family:Georgia,"Times New Roman",serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}
`
