// revolucionstyle.com/decor/scene/seams/choices.ts
//
// SEAM (CT11): offer an aspect's answers. Owner once its stage starts: W1-07.
//
// Today's decisions panel. An aspect is an artifact that tells a page
// something (kit/decor.ts `DecorAspect`). Set down on a page it offers its
// decisions, near where it was set down and beside the page it writes on;
// the one chosen is written into the page's words as that part's line.

import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { childNamesAt } from '../../../../commands/trait-read.js'
import type { DecorAspect, DecorChoice } from '../../kit/decor.js'
import type { DecorSpot } from '../../stage/decor-stage.js'
import { sceneSheet } from '../scene-host.js'

export type SceneChoice = DecorChoice

/** What the panel is asked to offer. */
export interface SceneChoicesAsk {
  readonly host: HTMLElement
  /** The aspect's artifact: what it is called, and what a press does. */
  readonly artifact: { readonly label: string; readonly hint?: string }
  readonly choices: readonly DecorChoice[]
  /** The spot of the page it writes on, when known. */
  readonly beside: DecorSpot | undefined
  /** Where on the surface it was set down. */
  readonly at: { readonly x: number; readonly y: number } | null
  /** A decision was pressed. */
  chose(choice: DecorChoice): void
  /** A press anywhere else: "that will do". */
  away(): void
}

/** A panel that is up. */
export interface SceneChoicesPanel {
  close(): void
}

export interface SceneChoices {
  /** Every decision an aspect offers: the tiles under its own tile first,
   *  then the ones it came with. `carried` names it in a warning; `tile` is
   *  its own tile, asked for once its own decisions are in. */
  answers(carried: string, aspect: DecorAspect, tile: () => readonly string[]): Promise<DecorChoice[]>
  /** Put the panel up. */
  offer(ask: SceneChoicesAsk): SceneChoicesPanel
}

export const sceneChoices: SceneChoices = {
  async answers(carried, aspect, tile) {
    let choices: readonly DecorChoice[] = []
    try { choices = await aspect.choices() } catch (error) { console.warn(`[journal-scene] ${carried} has nothing to offer:`, error) }
    // THE CHOICES ARE TILES TOO: every tile under the aspect's own tile is a
    // decision it offers, ahead of the ones it came with. Add one among the
    // hexagons and it is here the next time the seal is set down.
    const own = await childNamesAt(tile()).catch(() => [] as string[])
    const have = new Set(choices.map(choice => choice.label.trim().toLowerCase()))
    const mine = own
      .map(name => titleForLabel(name) || name.replace(/[-_]+/g, ' '))
      .filter(label => label.trim() && !have.has(label.trim().toLowerCase()))
      .map(label => ({ label }))
    return [...mine, ...choices]
  },

  offer(ask) {
    const { host, artifact, choices, beside, at } = ask
    sceneSheet(host, 'choices', CHOICES_CSS)
    const panel = document.createElement('div')
    panel.className = 'hc-journal-scene-choices'
    panel.setAttribute('role', 'listbox')
    panel.setAttribute('aria-label', artifact.label)
    const title = document.createElement('div')
    title.className = 'hc-journal-scene-choices-title'
    title.textContent = artifact.hint ?? artifact.label
    panel.appendChild(title)
    let group: string | undefined
    let row: HTMLElement | null = null
    for (const choice of choices) {
      if (!row || choice.group !== group) {
        group = choice.group
        if (group) {
          const heading = document.createElement('div')
          heading.className = 'hc-journal-scene-choices-group'
          heading.textContent = group
          panel.appendChild(heading)
        }
        row = document.createElement('div')
        row.className = 'hc-journal-scene-choices-row'
        panel.appendChild(row)
      }
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('role', 'option')
      button.textContent = choice.label
      button.onclick = () => {
        button.classList.add('chosen')
        ask.chose(choice)
      }
      row.appendChild(button)
    }
    host.appendChild(panel)
    // Beside the page it writes on, not over it: the line can be watched as
    // it fills. With no room beside, it keeps to the surface's right edge.
    const wide = panel.offsetWidth, tall = panel.offsetHeight
    const edge = beside ? beside.x + beside.width / 2 + 12 : host.clientWidth
    const x = Math.max(8, Math.min(host.clientWidth - wide - 8, edge))
    const y = Math.max(8, Math.min(host.clientHeight - tall - 8, (at?.y ?? host.clientHeight / 2) - tall / 2))
    panel.style.left = `${x}px`
    panel.style.top = `${y}px`
    // A press anywhere else is "that will do".
    const away = (event: PointerEvent): void => {
      if (panel.contains(event.target as Node)) return
      ask.away()
      window.removeEventListener('pointerdown', away, true)
    }
    window.addEventListener('pointerdown', away, true)
    return { close: () => panel.remove() }
  },
}

/** The panel's manners: the lounge's brass, a pill for each decision. */
const CHOICES_CSS = `
#hc-journal-scene-host .hc-journal-scene-choices{position:absolute;z-index:4;box-sizing:border-box;width:min(22rem,86vw);max-height:70%;overflow:auto;padding:.9rem 1rem 1rem;border-radius:var(--hc-radius-floating,4px);background:rgba(24,15,9,.96);border:1px solid rgba(212,175,55,.5);box-shadow:0 18px 50px rgba(0,0,0,.6);color:#e8d9ae;font-family:Georgia,"Times New Roman",serif}
#hc-journal-scene-host .hc-journal-scene-choices-title{font-size:1rem;font-style:italic;margin-bottom:.6rem;color:#f0e2b8}
#hc-journal-scene-host .hc-journal-scene-choices-group{margin:.7rem 0 .35rem;font-size:.72rem;letter-spacing:.16em;text-transform:uppercase;color:#b89a55}
#hc-journal-scene-host .hc-journal-scene-choices-row{display:flex;flex-wrap:wrap;gap:.4rem}
#hc-journal-scene-host .hc-journal-scene-choices button{font:inherit;font-size:.92rem;padding:.32rem .7rem;border-radius:999px;border:1px solid rgba(212,175,55,.4);background:rgba(212,175,55,.06);color:#e8d9ae;cursor:pointer;transition:background .14s ease,border-color .14s ease}
#hc-journal-scene-host .hc-journal-scene-choices button:hover,#hc-journal-scene-host .hc-journal-scene-choices button:focus-visible{background:rgba(212,175,55,.2);border-color:rgba(212,175,55,.85);outline:0}
#hc-journal-scene-host .hc-journal-scene-choices button.chosen{background:rgba(212,175,55,.85);border-color:#d4af37;color:#1c120a}
`
