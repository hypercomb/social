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
// CLOSE UP (D-57, jwize 2026-12-24: "if you click we can join the full close up
// view"). A press on the band asks for it (`onNear`). The very same band and
// stage are then laid over the whole surface (`near`): the things leave their
// place in the band and come forward to stand in the room they are given, and
// go back the way they came. Nothing is made again.
//
// IT TURNS TO WHAT IS SPOKEN OF (`face`): the cigar to the part of it a word
// shows on, the drink forward when it is the drink; the band does so too while
// an answer is being chosen under it.
//
// IT IS SEEN TO ANSWER. A picker opens under the band (pages-sheet.ts), and
// the cigar changes over it as each answer is pressed.
//
// IT DRAWS NOTHING UNSEEN. A level over the pages, the wall, the page being
// written on, a picker lying over the whole band, a surface too short for it:
// each is read off the surface itself, and the stage rests until it is gone.
// Left alone in its band for a few seconds, it is drawn half as often.
//
// ITS HANDS ARE ITS OWN. A drag turns what stands here and never swipes the
// strip; close up, a press puffs on it.
//
// SEEN THROUGH THE JOURNAL SCREEN'S VIEWPORT (D-59, `through`). The screen
// works out a box and what it is to show; the very same band, with its one
// stage, is taken out of the pages and laid exactly on that box, in the place
// the screen keeps for it, over its ground and under its words. A holder keeps
// the band's room among the pages, and leaving puts the same node back. In the
// box the cigar is faced by a place worked out for that box (pages-through.ts):
// the whole of it end to end, foot leading, or closed in on what is shown,
// never past the box. Nothing is made again, and no hand there is the stage's:
// a press, a swipe and the keys are the screen's.
//
// OUT OF SIGHT UNDER WHAT THE SCREEN OPENS OVER IT (`ThroughView.covered`,
// jwize 2026-12-27: a video or a picture opened where the cigar is). While the
// view handed says so the band is hidden as it lies: nothing is taken out,
// nothing is laid or faced again for it, and what stands in it rests, since
// nobody sees it. A view handed without it shows the band again at once,
// standing as it stood.

import type { DecorSpot } from '../../stage/decor-stage.js'
import { BURN_TINT, LOOK, MOTION } from '../../look/journal-look.js'
import { veil } from '../../kit/parts/colour-mix.js'
import { reachCalm } from '../reach/reach-calm.js'
import { CHOOSING_ATTRIBUTE, NEAR_ATTRIBUTE, PAGES_CLASS } from './pages-sheet.js'
import { UNTOLD, toldDraft, type Told } from './pages-told.js'
import {
  THROUGH_BURN_KEY, throughAim, throughAlong, throughBeside, throughFades, throughMoved, throughSharp,
  type ThroughAlong, type ThroughLies, type ThroughShown, type ThroughView,
} from './pages-through.js'
import { THROUGH_ATTRIBUTE, THROUGH_FADES, THROUGH_FILLED, THROUGH_FOOT, THROUGH_HELD, THROUGH_WIDE } from './pages-through-sheet.js'
import type { DecorPlace } from '../../kit/decor.js'
import type { DecorDraft } from '../../kit/scene.js'

/** A part of the surface, in CSS pixels. */
export interface SmokeRoom { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** The stage in the band, as the band uses it. */
export interface PagesSmokeStage {
  spot(name: string, spot: DecorSpot): void
  aside(name: string): void
  rest(resting: boolean): void
  /** Draw no more often than this many seconds apart; 0, every frame. */
  pace?(apart: number): void
  dispose(): void
  onLost: (() => void) | null
  /** Turn a thing to where a word shows on it, and bring it near; null: back as it stood. False where the whole of it is shown.
   *  `place`: what it is turned to instead of its own place for the word; `now`: with no move. */
  face?(name: string, word: string | null, within?: SmokeRoom, place?: DecorPlace | null, now?: boolean): boolean
  /** Draw at up to this many device pixels to one CSS pixel; null: as it was made to. */
  sharp?(most: number | null): void
}

/** What stands in the journal screen's viewport (screen/journal-screen.ts `ScreenStage` is this): the band's own stage, seen through it. */
export interface SmokeThrough {
  /** What opened the screen, which the focus is given back to. */
  readonly opener: HTMLElement
  /** The viewport, each time it or what it shows changes; null: the screen is gone, and the band is a band again. */
  show(view: ThroughView | null): void
  /** Where a shown thing's place is along what stands there, for the screen's key; null where it has none of its own. */
  where(shown: ThroughShown): ThroughAlong | null
}

/** The light a moment casts: how much of it, cool to warm, and how low it leaves the rest; each a part of 1. */
export interface SmokeLight { readonly air: number; readonly warm: number; readonly dim: number }

/** What was made for the band. */
export interface PagesSmokeMade {
  readonly stage: PagesSmokeStage
  /** What stands there always, by its word, and what it is called. */
  readonly name: string
  readonly called: string
  /** What stands beside it while the entry tells one it knows. */
  readonly beside?: { readonly name: string; told(told: Told): boolean }
  /** The light of the moment an entry tells. */
  light?(told: Told): SmokeLight
  /** How what stands there lies now, and where each word shows on it: read each time, for the journal screen's viewport. Null while it cannot say. */
  lies?(): ThroughLies | null
}

/** Make the stage in the band, the entry in sight read through `draft`; null where it cannot be. */
export type PagesSmokeMaking = (band: HTMLElement, draft: DecorDraft) => Promise<PagesSmokeMade | null>

/** What the band says of itself: what is shown, and what a press on it does. */
export interface PagesSmokeWords { label(called: string, told: Told): string; readonly near: string }

/** How the two stand, as parts of the band's height, or its width where that
 *  is less; the drink by the cigar's own length, as the two are in a hand. By
 *  the band alone, never by the shape: another vitola is another shape at the
 *  same place, whenever its record comes. */
const CIGAR = Object.freeze({ long: 2.3, across: 0.74, at: 0.63 })
const GLASS = Object.freeze({ wide: 0.33, most: 0.5, apart: 0.1, edge: 0.14, at: 0.58 })
/** How the two stand close up, as parts of the room they are given. */
const NEAR = Object.freeze({ across: 0.9, high: 1.7, at: 0.62, glass: 0.42, apart: 0.05 })
/** On a tall room the drink stands behind the cigar instead, so neither is small. */
const BEHIND = Object.freeze({ under: 1.35, at: 0.74, glass: 0.46, high: 0.36, x: 0.7, y: 0.36 })
/** The drink come forward, when it is what is spoken of: never as wide as the cigar is long. */
const FORWARD = Object.freeze({ glass: 0.6, high: 0.48, x: 0.6, y: 0.4, at: 0.84 })

export interface SmokeSpots { readonly main: DecorSpot; readonly beside: DecorSpot | null }

/** Where each stands on a band this large. Pure. */
export function smokeSpots(band: { readonly width: number; readonly height: number }, beside: boolean): SmokeSpots {
  const { width, height } = band
  const apart = beside ? height * GLASS.apart : 0
  // Beside a drink on a phone the cigar gives way, so the glass stays clear of the faded edge.
  const room = beside ? (width - apart - 2 * height * GLASS.edge) / (1 + GLASS.wide) : width
  const long = Math.min(width * CIGAR.across, height * CIGAR.long, room)
  const glass = beside ? Math.min(long * GLASS.wide, height * GLASS.most) : 0
  const left = (width - long - apart - glass) / 2
  return {
    main: { x: left + long / 2, y: height * CIGAR.at, width: long },
    beside: beside ? { x: left + long + apart + glass / 2, y: height * GLASS.at, width: glass } : null,
  }
}

/** Where each stands close up, in the room it is given. `forward`: the drink is what is spoken of. Pure. */
export function nearSpots(room: SmokeRoom, beside: boolean, forward = false): SmokeSpots {
  const { width, height } = room
  const most = Math.min(width * NEAR.across, height * NEAR.high)
  if (beside && width < height * BEHIND.under) {
    const how = forward ? FORWARD : BEHIND
    const glass = Math.min(most * how.glass, height * how.high)
    return {
      main: { x: room.x + width / 2, y: room.y + height * how.at, width: most },
      beside: { x: room.x + width * how.x, y: room.y + height * how.y, width: glass },
    }
  }
  const part = forward ? FORWARD.glass : NEAR.glass
  const long = beside ? most / (1 + part + NEAR.apart) : most
  const glass = beside ? long * part : 0, apart = beside ? long * NEAR.apart : 0
  const left = room.x + (width - long - glass - apart) / 2
  const y = room.y + height * NEAR.at
  return {
    main: { x: left + long / 2, y, width: long },
    beside: beside ? { x: left + long + apart + glass / 2, y: y - glass * 0.2, width: glass } : null,
  }
}

const between = (a: DecorSpot, b: DecorSpot, part: number): DecorSpot => ({
  ...b, x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, width: a.width + (b.width - a.width) * part,
})
/** Off at once, set down softly. */
const eased = (part: number): number => part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2

/** How far a press may stray and still be a press, in CSS pixels. */
const TAP = 6
/** What is faced in the band is seen this much of its width across, in its heights. */
const BAND_FACE = 2.1
/** Left alone this many milliseconds in its band, it is drawn this many seconds apart. */
const ALONE = Object.freeze({ after: 4000, apart: 1 / 30 })
/** How often what stands in the screen's viewport is asked how it lies, in milliseconds: its measure changes as it is told more. */
const FOLLOW = 250
/** How often a picker is looked at to see whether it lies over the band, in milliseconds, and where along the band. */
const COVER = Object.freeze({ every: 400, at: [0.1, 0.3, 0.5, 0.7, 0.9] })

export class PagesSmoke {
  readonly node: HTMLElement
  /** The band was pressed: its close-up is asked for. */
  onNear: (() => void) | null = null
  /** The stage is gone for good. */
  onGone: (() => void) | null = null
  readonly #surface: HTMLElement
  readonly #pages: HTMLElement
  readonly #making: PagesSmokeMaking
  readonly #says: PagesSmokeWords
  readonly #open: HTMLButtonElement
  readonly #draft = toldDraft()
  #told: Told = UNTOLD
  #aired: Told | null = null
  #made: PagesSmokeMade | null = null
  #asked = false
  #ready = false
  #gone = false
  /** Close up: the room the things are given on the whole surface. */
  #room: (() => SmokeRoom) | null = null
  /** The word spoken of; null for the whole. */
  #word: string | null = null
  /** Where the things stand now, and how far they are on their way. */
  #spots: SmokeSpots | null = null
  #way: { readonly from: SmokeSpots; readonly since: number; readonly long: number; readonly done: () => void; frame: number } | null = null
  /** A picker lies over the whole band. */
  #covered = false
  #covering: ReturnType<typeof setInterval> | undefined
  #alone: ReturnType<typeof setTimeout> | undefined
  readonly #seen: MutationObserver
  readonly #sized: ResizeObserver | null
  /** Seen through the journal screen's viewport: what it is to show, where the band stands while it does, and what keeps its room among the pages. */
  #view: ThroughView | null = null
  #into: (() => HTMLElement | null) | null = null
  /** How far under the viewport's box the screen keeps room nothing is read in, in CSS pixels. */
  #spare: (() => number) | null = null
  #held: HTMLElement | null = null
  /** The viewport is filled with the thing's surface now (`ThroughAim.fills`): the band is cut clean there. */
  #filled = false
  /** The end of the surface the foot leads at, as the screen last said it of a cigar lying across. */
  #lead: 'left' | 'right' = 'left'
  /** The box the band was last laid on, and how what stands in it was last faced. */
  #laid = ''
  #faced = ''
  /** Turned to a place of the smoke: how many times it has set off for one, and whether a hand was still on the last. */
  #pans = 0
  #followed = false
  #following: ReturnType<typeof setInterval> | undefined
  /** The screen has something of its own over the viewport (`ThroughView.covered`): the band is out of sight there. */
  #hidden = false

  /** `surface`: what the pages lie on; `pages`: the pages themselves. */
  constructor(surface: HTMLElement, pages: HTMLElement, making: PagesSmokeMaking, says: PagesSmokeWords) {
    this.#surface = surface
    this.#pages = pages
    this.#making = making
    this.#says = says
    const node = this.node = document.createElement('div')
    node.className = `${PAGES_CLASS}-smoke`
    const open = this.#open = document.createElement('button')
    open.type = 'button'
    open.className = `${PAGES_CLASS}-near`
    open.hidden = true
    open.setAttribute('aria-haspopup', 'dialog')
    open.addEventListener('click', event => { event.stopPropagation(); this.onNear?.() })
    node.append(open)
    // The strip under it scrolls, and nothing here does: a wheel turned over the band is nobody's.
    node.addEventListener('wheel', event => event.stopPropagation(), { capture: true, passive: true })
    this.#hands()
    this.#seen = new MutationObserver(() => this.#look())
    this.#seen.observe(surface, { attributes: true, attributeFilter: ['style', CHOOSING_ATTRIBUTE] })
    this.#seen.observe(pages, { attributes: true, attributeFilter: ['data-editing'] })
    this.#sized = globalThis.ResizeObserver ? new ResizeObserver(() => { this.#look(); this.refit() }) : null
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
    this.#stir()
    this.#tell()
    this.#place()
    // In the screen's viewport, what it is told may be another place of its smoke: it is faced as it lies now, in the same moment it is told.
    if (this.#view && this.#held) this.#see()
  }

  /** The draft is told the entry, as it is in every view: the light of its moment lies behind the thing however it is turned (the thing's own to see to), so what colour it is never depends on how it is laid. */
  #tell(): void {
    this.#draft.show(this.#told)
  }

  /** Whether anything stands here to be seen close up, or may yet. */
  get stands(): boolean { return !this.#gone }

  /** What opens it, which the focus is given back to. */
  get opener(): HTMLElement { return this.#open }

  /**
   * What the journal screen is handed to show its viewport through (D-59).
   * `into` answers the screen's own place for it, once the screen stands: the
   * screen says its first viewport while it is still being made, so what it
   * said is kept, and seen as soon as there is somewhere to stand (`refit`).
   */
  through(into: () => HTMLElement | null, under: (() => number) | null = null): SmokeThrough {
    return {
      opener: this.#open,
      show: view => {
        if (this.#gone) return
        if (!view) { this.#back(); return }
        this.#into = into
        this.#spare = under
        this.#view = view
        this.#hide(view.covered === true)
        this.#stir()
        this.#see()
      },
      where: shown => {
        const lies = this.#made?.lies?.()
        return lies ? throughAlong(lies, shown) : null
      },
    }
  }

  /**
   * The screen laid something of its own over the viewport, or took it away
   * (`ThroughView.covered`). The band is put out of sight as it lies, by its
   * visibility alone: it keeps its place, its box and how it was faced, so
   * with the cover gone it is seen again at once. What stands in it rests
   * meanwhile (`#sight`).
   */
  #hide(hidden: boolean): void {
    if (hidden === this.#hidden) return
    this.#hidden = hidden
    if (hidden) this.node.style.visibility = 'hidden'
    else this.node.style.removeProperty('visibility')
    this.#look()
  }

  /** Whether it stands in the journal screen's viewport. */
  get seen(): boolean { return !!this.#held }

  /** How what stands here lies now; null until it stands, and where it cannot say. */
  get lies(): ThroughLies | null { return this.#made?.lies?.() ?? null }

  /** Lay the band on the viewport's box, in the screen's place for it, and face what stands there as the viewport says. */
  #see(): void {
    const view = this.#view, into = this.#into?.()
    if (!view || !into || this.#gone) return
    const { node } = this
    const first = !this.#held
    if (first) {
      // Out of the pages: a holder keeps its room, so nothing under the screen moves.
      const held = this.#held = document.createElement('div')
      held.className = THROUGH_HELD
      held.style.height = `${node.offsetHeight}px`
      node.before(held)
      this.#open.hidden = true
      // The screen says what is read from here on: a word the band was turned to is let go.
      this.#word = null
      node.setAttribute(THROUGH_ATTRIBUTE, '')
      this.#following = setInterval(() => this.#see(), FOLLOW)
    }
    if (node.parentElement !== into) into.append(node)
    const box = { x: Math.round(view.box.x), y: Math.round(view.box.y), width: Math.max(1, Math.round(view.box.width)), height: Math.max(1, Math.round(view.box.height)) }
    // Under the box, where the screen keeps room nothing is read in, what it gives off fades out instead of ending on the box's edge. The band lies over that room too, always, so nothing is sized again when the viewport closes in; how far down it is seen is the mask's (below).
    const tail = view.opened ? 0 : Math.max(0, Math.round(this.#spare?.() ?? 0))
    const laid = JSON.stringify([box, tail])
    const moved = laid !== this.#laid
    if (moved) {
      this.#laid = laid
      Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height + tail}px` })
      this.#fade(view, this.#filled)
      // Opened to the whole surface there is room at its sides, and what drifts to them thins away over more of it.
      node.toggleAttribute(THROUGH_WIDE, view.opened)
      // While something is chosen over it the page is dimmed from under the viewport down, and the cigar stays lit.
      this.#pages.style.setProperty(THROUGH_FOOT, `${box.y + box.height}px`)
      // On a small box it is what is looked at, beside type drawn at the device's own density: it is drawn as densely as the count of pixels allows.
      this.#made?.stage.sharp?.(throughSharp({ width: box.width, height: box.height + tail }))
      this.#look()
    }
    // With nothing shown the room under the box is bare, and the light it gives off goes out through it; with something shown that room says what, and nothing is drawn under the box.
    node.style.setProperty(THROUGH_FADES.to, `${box.height + (view.shown ? 0 : tail)}px`)
    const made = this.#made
    if (!made) return
    if (view.whole.lies === 'across') this.#lead = view.whole.foot === 'right' ? 'right' : 'left'
    const { stage, name, beside } = made
    // Everything from here is in the band's own coordinates: it lies on the box.
    const local = throughMoved(view, box)
    const lies = made.lies?.() ?? null
    const shown = view.shown
    const forward = !!beside && !!shown && !view.beside && (shown.word === beside.name || shown.name === beside.name) && beside.told(this.#told)
    const aim = lies ? throughAim(local, lies, this.#lead, forward) : null
    if (!!aim?.fills !== this.#filled) this.#fade(view, this.#filled = !!aim?.fills)
    // A place of the smoke settled on is another thing to have faced than the same place under a hand: what comes after it is travelled to.
    const faced = JSON.stringify([aim, forward, local.box, shown?.word ?? null, aim?.key === THROUGH_BURN_KEY && !!view.place?.settled])
    if (faced === this.#faced) return
    const now = first || moved || !this.#faced
    this.#faced = faced
    if (aim?.key === THROUGH_BURN_KEY) {
      // A PLACE OF THE SMOKE. Under a hand it is followed where it goes: the same turn again, which the stage follows with no move of its own. Settled on, and set off for the first time, it is another turn, which the stage travels to from however it stands.
      const place = view.place
      const follows = !!place && !place.settled && this.#followed
      if (!follows) this.#pans++
      this.#followed = !!place && !place.settled
      stage.face?.(name, `${aim.key}/${this.#pans}`, aim.within, aim.place, now || !!place?.still)
    } else if (aim) {
      this.#followed = false
      stage.face?.(name, aim.key, aim.within, aim.place, now)
    }
    // It cannot say how it lies: turned to its own place for the word, in the box.
    else stage.face?.(name, shown?.word ?? null, local.box, null, now)
    if (!beside) return
    if (forward) stage.spot(beside.name, throughBeside(local, this.#lead))
    else stage.aside(beside.name)
  }

  /** Where the band fades out in the viewport: softly at its edges, or, filled with the thing's surface, nowhere. */
  #fade(view: ThroughView, filled: boolean): void {
    const { node } = this, fades = throughFades(view, filled)
    node.style.setProperty(THROUGH_FADES.top, `${fades.top}px`)
    node.style.setProperty(THROUGH_FADES.from, `${fades.from}px`)
    node.toggleAttribute(THROUGH_FILLED, filled)
  }

  /** The screen is gone: the same band is put back among the pages, and what stands in it stands as it did. */
  #back(): void {
    this.#view = null
    this.#into = null
    this.#spare = null
    clearInterval(this.#following)
    this.#following = undefined
    // Whatever lay over the viewport went with the screen: a band among the pages is never left out of sight.
    this.#hide(false)
    const held = this.#held
    if (!held) return
    this.#held = null
    this.#laid = this.#faced = ''
    this.#followed = false
    const { node } = this
    node.removeAttribute(THROUGH_ATTRIBUTE)
    node.removeAttribute(THROUGH_WIDE)
    node.removeAttribute(THROUGH_FILLED)
    this.#filled = false
    for (const side of ['left', 'top', 'width', 'height', ...Object.values(THROUGH_FADES)]) node.style.removeProperty(side)
    this.#made?.stage.sharp?.(null)
    this.#pages.style.removeProperty(THROUGH_FOOT)
    if (held.isConnected) held.replaceWith(node)
    else node.remove()
    const made = this.#made
    made?.stage.face?.(made.name, null, undefined, null, true)
    this.#open.hidden = !made
    this.#stir()
    this.#look()
    this.#place()
  }

  /** Lie over the whole surface, the things in the room `room` gives them; null: back in the band. */
  near(room: (() => SmokeRoom) | null): void {
    if (!!room === !!this.#room) return
    const from = this.#spots
    const top = room ? this.node.offsetTop : 0
    this.#stir()
    delete this.#pages.dataset['far']
    this.#word = null
    this.#made?.stage.face?.(this.#made.name, null)
    if (room) {
      this.#room = room
      this.#pages.dataset['near'] = ''
      // Said of the surface too until it is the band again: what leaves the journal stands under what closes this.
      this.#pages.parentElement?.setAttribute(NEAR_ATTRIBUTE, '')
      this.#open.hidden = true
      this.#look()
      this.#go(from && move(from, top), MOTION.depth + MOTION.settle)
      return
    }
    this.#room = null
    this.#edges(null)
    this.#pages.dataset['far'] = ''
    // The band is where it was; the things go back to it over the whole surface, and then it is the band again.
    this.#go(from, MOTION.depth, () => {
      this.#lower()
      this.#open.hidden = !this.#made
      this.#look()
      this.#place()
    })
  }

  /** It is a band among the pages, and they are under nothing. */
  #lower(): void {
    delete this.#pages.dataset['near']
    delete this.#pages.dataset['far']
    this.#pages.parentElement?.removeAttribute(NEAR_ATTRIBUTE)
  }

  /** The room they have is another: they stand, and are turned, in what it is now. */
  refit(): void {
    // A viewport said before the screen stood is seen now that it does.
    if (this.#view) { this.#see(); return }
    this.#place()
    const word = this.#word
    if (!word || !this.#made) return
    this.#word = null
    this.face(word)
  }

  /** Turn to what a word is of; null: the whole of it again. */
  face(word: string | null): void {
    const was = this.#word
    this.#word = word
    if (was === word || !this.#made) return
    this.#stir()
    const { stage, name } = this.#made
    const forward = this.#forward
    // The drink stands aside while a part of the cigar is near, and comes forward when it is the drink.
    if (this.#room) this.#go(this.#spots, MOTION.depth)
    const node = this.node, height = node.clientHeight, width = Math.min(node.clientWidth, height * BAND_FACE)
    stage.face?.(name, forward ? null : word, word && !forward
      ? this.#room ? reading(this.#room(), node.clientWidth) : { x: (node.clientWidth - width) / 2, y: 0, width, height }
      : undefined)
  }

  drop(): void {
    if (this.#gone) return
    this.#gone = true
    clearTimeout(this.#alone)
    clearInterval(this.#covering)
    clearInterval(this.#following)
    this.#view = null
    this.#held?.remove()
    this.#held = null
    this.#pages.style.removeProperty(THROUGH_FOOT)
    this.#seen.disconnect()
    this.#sized?.disconnect()
    if (this.#way) cancelAnimationFrame(this.#way.frame)
    this.#way = null
    const made = this.#made
    this.#made = null
    // Lost while it was near: the pages under it are whole, with no place kept for a band.
    this.#room = null
    this.#lower()
    if (made) { made.stage.onLost = null; made.stage.dispose() }
    this.node.remove()
    this.onGone?.()
  }

  /** Whether anybody can see it. */
  get #sight(): boolean {
    return this.#surface.style.visibility !== 'hidden' && this.#pages.dataset['editing'] === undefined
      && this.node.clientHeight > 0 && this.node.clientWidth > 0 && !this.#covered && !this.#hidden
  }

  /** Something happens to it: it is drawn every frame, and in its band only until it has been left alone a while. */
  #stir(): void {
    clearTimeout(this.#alone)
    this.#made?.stage.pace?.(0)
    // In the screen's viewport it is what is looked at: it is never drawn more seldom there.
    this.#alone = setTimeout(() => { if (!this.#room && !this.#held) this.#made?.stage.pace?.(ALONE.apart) }, ALONE.after)
  }

  /** Watch whether what is being chosen from lies over the whole band, for as long as it is up. */
  #watch(): void {
    const choosing = this.#surface.hasAttribute(CHOOSING_ATTRIBUTE)
    if (choosing === (this.#covering !== undefined)) return
    clearInterval(this.#covering)
    this.#covering = undefined
    this.#covered = false
    if (choosing) this.#covering = setInterval(() => {
      const covered = this.#under()
      if (covered === this.#covered) return
      this.#covered = covered
      this.#look()
    }, COVER.every)
  }

  /** Whether something else is what is seen all along the band. A layer as large as the surface is what a thing lies on, and seen through. */
  #under(): boolean {
    const band = this.node.getBoundingClientRect(), all = this.#surface.getBoundingClientRect()
    return !this.#room && !!document.elementFromPoint && COVER.at.every(part => {
      const over = document.elementFromPoint(band.x + band.width * part, band.y + band.height / 2)
      const box = over?.getBoundingClientRect()
      return !!box && !this.#pages.contains(over) && (box.width < all.width || box.height < all.height)
    })
  }

  /** The drink is what is spoken of. */
  get #forward(): boolean {
    const beside = this.#made?.beside
    return !!beside && this.#word === beside.name && beside.told(this.#told)
  }

  /** A press in the band asks for the close-up, and is not the stage's: it
   *  would knock its ash off. A drag is the stage's, there as close up. */
  #hands(): void {
    const { node } = this
    let press: { id: number; x: number; y: number } | null = null, tapped = false
    const on = (type: string, act: (event: PointerEvent) => void): void => node.addEventListener(type, act as EventListener, { capture: true, passive: true })
    on('pointerdown', event => { this.#stir(); tapped = false; press = !press && !this.#room && this.#pages.dataset['far'] === undefined && event.button === 0 && event.target !== this.#open ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null })
    on('pointermove', event => { if (event.buttons) this.#stir(); if (press && (event.pointerId !== press.id || Math.hypot(event.clientX - press.x, event.clientY - press.y) >= TAP)) press = null })
    on('pointercancel', () => { press = null })
    on('pointerup', event => {
      if (!press || event.pointerId !== press.id || !this.#made) { press = null; return }
      press = null
      event.stopPropagation()
      event.target?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId, bubbles: true }))
      tapped = true
    })
    // Once the press is over and has moved the focus, so the close-up's own focus stays.
    on('click', event => { if (tapped && event.target !== this.#open) { tapped = false; event.stopPropagation(); this.onNear?.() } })
    // Turned or puffed on close up, the keys stay with the story.
    node.addEventListener('mousedown', event => { if (this.#room) event.preventDefault() })
  }

  #look(): void {
    if (this.#gone) return
    this.#watch()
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
      this.node.setAttribute('role', 'group')
      this.node.dataset['up'] = ''
      this.#open.setAttribute('aria-label', this.#says.near)
      this.#open.hidden = !!this.#room || !!this.#held
      this.#stir()
      // Made after the band was laid in the viewport (a surface too short for a band among the pages): it is laid again, so the stage is told its density and where to face.
      if (this.#held) this.#laid = this.#faced = ''
      this.#place()
      this.#look()
      const word = this.#word
      if (word) { this.#word = null; this.face(word) }
    })
  }

  /** Where they belong on the surface as it is. */
  #aim(): SmokeSpots | null {
    const beside = !!this.#made?.beside?.told(this.#told)
    if (this.#room) {
      const room = this.#room()
      if (!room.width || !room.height) return null
      this.#edges(room)
      const spots = nearSpots(room, beside, this.#forward)
      // A part of the cigar is near: the drink is out of its way.
      return this.#word && !this.#forward && spots.beside
        ? { ...spots, beside: { ...spots.beside, x: room.x + room.width + spots.beside.width * 1.2 } } : spots
    }
    const { width, height, top } = this.#band()
    return width && height ? move(smokeSpots({ width, height }, beside), top) : null
  }

  /** Beside the paper, what is near goes softly out of sight under it, and never comes out on its other side. */
  #edges(room: SmokeRoom | null): void {
    const { style, clientWidth } = this.node
    const before = room ? room.x : 0, after = room ? clientWidth - room.x - room.width : 0
    for (const [name, side] of [['--before', before], ['--after', after]] as const) {
      if (side > 1) style.setProperty(name, `${Math.round(side)}px`)
      else style.removeProperty(name)
    }
  }

  /** The band as it lies among the pages, whether or not it is lifted out of them. */
  #band(): { width: number; height: number; top: number } {
    const { node } = this
    if (this.#pages.dataset['near'] === undefined) return { width: node.clientWidth, height: node.clientHeight, top: 0 }
    const before = node.previousElementSibling as HTMLElement | null, after = node.nextElementSibling as HTMLElement | null
    const top = before ? before.offsetTop + before.offsetHeight : 0
    return { width: node.clientWidth, height: Math.max(0, (after?.offsetTop ?? top) - top), top }
  }

  /** Go from where they stand to where they belong. */
  #go(from: SmokeSpots | null, long: number, done: () => void = () => {}): void {
    if (this.#way) { cancelAnimationFrame(this.#way.frame); this.#way = null }
    if (!from || reachCalm() || document.hidden || typeof requestAnimationFrame !== 'function') { done(); this.#place(); return }
    const step = (now: number): void => {
      const way = this.#way
      if (!way) return
      this.#place(now)
      if (now - way.since < way.long) { way.frame = requestAnimationFrame(step); return }
      this.#way = null
      way.done()
      this.#place()
    }
    this.#way = { from, since: performance.now(), long, done, frame: requestAnimationFrame(step) }
    this.#place(this.#way.since)
  }

  /** Stand them where they belong, or as far on their way there as they are, and say what is shown. */
  #place(now = performance.now()): void {
    const made = this.#made
    if (!made) return
    // Said and lit once for what is told, not at every step of the way.
    if (this.#aired !== this.#told) {
      this.#aired = this.#told
      this.node.setAttribute('aria-label', this.#says.label(made.called, this.#told))
      this.#air()
    }
    // In the screen's viewport they stand as it says, never at a spot of the band's.
    if (this.#held) { this.#see(); return }
    const aim = this.#aim()
    if (!aim) return
    const { stage, name, beside } = made
    const way = this.#way
    const part = way ? eased(Math.max(0, Math.min(1, (now - way.since) / way.long))) : 1
    // One that was not there comes from where it will stand.
    const spots: SmokeSpots = way
      ? { main: between(way.from.main, aim.main, part), beside: aim.beside && between(way.from.beside ?? { ...aim.beside, width: 1 }, aim.beside, part) }
      : aim
    this.#spots = spots
    stage.spot(name, spots.main)
    if (!beside) return
    if (spots.beside && !(part === 1 && this.#room && this.#word && !this.#forward)) stage.spot(beside.name, spots.beside)
    else stage.aside(beside.name)
  }

  /** The light the moment casts on the ground behind them. */
  #air(): void {
    const { air, warm, dim } = this.#made?.light?.(this.#told) ?? { air: 0, warm: 0, dim: 0 }
    const { style } = this.node
    style.setProperty('--lit', veil(warm < 0 ? LOOK.smoke : warm > 0.6 ? BURN_TINT.ember.glow : LOOK.accentFill, Math.round(air * (warm < 0 ? 34 : 26 + 12 * warm))))
    style.setProperty('--dusk', veil(LOOK.shadow, Math.round(dim * 62)))
  }
}

const move = (spots: SmokeSpots, by: number): SmokeSpots => ({
  main: { ...spots.main, y: spots.main.y + by }, beside: spots.beside && { ...spots.beside, y: spots.beside.y + by },
})
/** What of a room `across` a surface is filled by a part come near: all but its edges, and well clear of a paper lying at its side. Pure. */
export function reading({ x, y, width, height }: SmokeRoom, across: number): SmokeRoom {
  const before = x > 1 ? 0.15 : 0.04, after = across - x - width > 1 ? 0.15 : 0.04
  return { x: x + width * before, y: y + height * 0.06, width: width * (1 - before - after), height: height * 0.88 }
}
