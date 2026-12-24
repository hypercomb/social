// revolucionstyle.com/decor/scene/pages/pages-smoke.ts
//
// THE CIGAR OVER THE PAGES (D-54, jwize 2026-12-23: "it should show the cigar
// cuz each attribute explained the experience ... it has to be taking on the
// attributes of the person's experience dynamically"). A band of its own
// between the tabs and the strip, with one small live stage in it: the cigar
// of the entry in sight, and beside it the drink that entry tells of.
//
// ONE STAGE for as long as the pages are up. It is made once there is room for
// it and the pages stand, never before, and swiping makes nothing: the draft
// it was lent is switched (pages-told.ts) and the things in it follow. Where
// it cannot be made the band goes, and takes no room.
//
// IT IS SEEN TO ANSWER. A picker opens under the band (pages-sheet.ts), and
// the cigar changes over it as each answer is pressed.
//
// IT DRAWS NOTHING UNSEEN. A level over the pages, the wall, the page being
// written on, a surface too short for it: each is read off the surface
// itself, and the stage rests until it is gone.
//
// ITS HANDS ARE ITS OWN. A drag turns what stands here and a press puffs on
// it; neither swipes the strip, and nothing is opened from here.

import type { DecorSpot } from '../../stage/decor-stage.js'
import { PAGES_CLASS } from './pages-sheet.js'
import { UNTOLD, toldDraft, type Told } from './pages-told.js'
import type { DecorDraft } from '../../kit/scene.js'

/** The stage in the band, as the band uses it. */
export interface PagesSmokeStage {
  spot(name: string, spot: DecorSpot): void
  aside(name: string): void
  rest(resting: boolean): void
  dispose(): void
  onLost: (() => void) | null
}

/** What was made for the band. */
export interface PagesSmokeMade {
  readonly stage: PagesSmokeStage
  /** What stands there always, by its word, and what it is called. */
  readonly name: string
  readonly called: string
  /** What stands beside it while the entry tells one it knows. */
  readonly beside?: { readonly name: string; told(told: Told): boolean }
}

/** Make the stage in the band, the entry in sight read through `draft`; null where it cannot be. */
export type PagesSmokeMaking = (band: HTMLElement, draft: DecorDraft) => Promise<PagesSmokeMade | null>

/** How the two stand, as parts of the band's height, or its width where that
 *  is less. By the band alone, never by the shape: another vitola is another
 *  shape at the same place, whenever its record comes. */
const CIGAR = Object.freeze({ long: 2.3, across: 0.74, at: 0.63 })
const GLASS = Object.freeze({ wide: 0.62, apart: 0.1, edge: 0.2, at: 0.56 })

/** Where each stands on a band this large. Pure. */
export function smokeSpots(band: { readonly width: number; readonly height: number }, beside: boolean): { readonly main: DecorSpot; readonly beside: DecorSpot | null } {
  const { width, height } = band
  const glass = beside ? height * GLASS.wide : 0
  const apart = beside ? height * GLASS.apart : 0
  // Beside a drink on a phone the cigar gives way, so the glass stays clear of the faded edge.
  const room = beside ? width - glass - apart - 2 * height * GLASS.edge : width
  const long = Math.min(width * CIGAR.across, height * CIGAR.long, room)
  const left = (width - long - apart - glass) / 2
  return {
    main: { x: left + long / 2, y: height * CIGAR.at, width: long },
    beside: beside ? { x: left + long + apart + glass / 2, y: height * GLASS.at, width: glass } : null,
  }
}

export class PagesSmoke {
  readonly node: HTMLElement
  readonly #surface: HTMLElement
  readonly #pages: HTMLElement
  readonly #making: PagesSmokeMaking
  readonly #label: (called: string, told: Told) => string
  readonly #draft = toldDraft()
  #told: Told = UNTOLD
  #made: PagesSmokeMade | null = null
  #asked = false
  #ready = false
  #gone = false
  readonly #seen: MutationObserver
  readonly #sized: ResizeObserver | null

  /** `surface`: what the pages lie on; `pages`: the pages themselves. */
  constructor(surface: HTMLElement, pages: HTMLElement, making: PagesSmokeMaking, label: (called: string, told: Told) => string) {
    this.#surface = surface
    this.#pages = pages
    this.#making = making
    this.#label = label
    const node = this.node = document.createElement('div')
    node.className = `${PAGES_CLASS}-smoke`
    // The strip under it scrolls, and nothing here does: a wheel turned over the band is nobody's.
    node.addEventListener('wheel', event => event.stopPropagation(), { capture: true, passive: true })
    this.#seen = new MutationObserver(() => this.#look())
    this.#seen.observe(surface, { attributes: true, attributeFilter: ['style'] })
    this.#seen.observe(pages, { attributes: true, attributeFilter: ['data-editing'] })
    this.#sized = globalThis.ResizeObserver ? new ResizeObserver(() => { this.#look(); this.#place() }) : null
    this.#sized?.observe(node)
  }

  /** The pages stand: the stage may be made. */
  begin(): void {
    this.#ready = true
    this.#look()
  }

  /** Show this entry. */
  show(told: Told): void {
    this.#told = told
    this.#draft.show(told)
    this.#place()
  }

  drop(): void {
    if (this.#gone) return
    this.#gone = true
    this.#seen.disconnect()
    this.#sized?.disconnect()
    const made = this.#made
    this.#made = null
    if (made) { made.stage.onLost = null; made.stage.dispose() }
    this.node.remove()
  }

  /** Whether anybody can see it. */
  get #sight(): boolean {
    return this.#surface.style.visibility !== 'hidden' && this.#pages.dataset['editing'] === undefined
      && this.node.clientHeight > 0 && this.node.clientWidth > 0
  }

  #look(): void {
    if (this.#gone) return
    const sight = this.#sight
    this.#made?.stage.rest(!sight)
    if (this.#asked || !this.#ready || !sight) return
    this.#asked = true
    void this.#making(this.node, this.#draft).catch(error => {
      console.warn('[journal-pages] nothing could be stood over the pages:', error)
      return null
    }).then(made => {
      if (this.#gone) { made?.stage.dispose(); return }
      if (!made) { this.drop(); return }
      this.#made = made
      // The context was taken away for good: the pages are read without it.
      made.stage.onLost = () => this.drop()
      this.node.setAttribute('role', 'img')
      this.node.dataset['up'] = ''
      this.#place()
      this.#look()
    })
  }

  /** Stand them where they belong on the band as it is, and say what is shown. */
  #place(): void {
    const made = this.#made
    if (!made) return
    this.node.setAttribute('aria-label', this.#label(made.called, this.#told))
    const { stage, name, beside } = made
    const width = this.node.clientWidth, height = this.node.clientHeight
    if (!width || !height) return
    const spots = smokeSpots({ width, height }, !!beside?.told(this.#told))
    stage.spot(name, spots.main)
    if (!beside) return
    if (spots.beside) stage.spot(beside.name, spots.beside)
    else stage.aside(beside.name)
  }
}
