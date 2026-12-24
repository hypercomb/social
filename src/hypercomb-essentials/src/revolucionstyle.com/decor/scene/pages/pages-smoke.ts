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

import type { DecorSpot } from '../../stage/decor-stage.js'
import { BURN_TINT, LOOK, MOTION } from '../../look/journal-look.js'
import { veil } from '../../kit/parts/colour-mix.js'
import { reachCalm } from '../reach/reach-calm.js'
import { CHOOSING_ATTRIBUTE, NEAR_ATTRIBUTE, PAGES_CLASS } from './pages-sheet.js'
import { UNTOLD, toldDraft, type Told } from './pages-told.js'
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
  /** Turn a thing to where a word shows on it, and bring it near; null: back as it stood. False where the whole of it is shown. */
  face?(name: string, word: string | null, within?: SmokeRoom): boolean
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
    this.#draft.show(told)
    this.#place()
  }

  /** Whether anything stands here to be seen close up, or may yet. */
  get stands(): boolean { return !this.#gone }

  /** What opens it, which the focus is given back to. */
  get opener(): HTMLElement { return this.#open }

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
      && this.node.clientHeight > 0 && this.node.clientWidth > 0 && !this.#covered
  }

  /** Something happens to it: it is drawn every frame, and in its band only until it has been left alone a while. */
  #stir(): void {
    clearTimeout(this.#alone)
    this.#made?.stage.pace?.(0)
    this.#alone = setTimeout(() => { if (!this.#room) this.#made?.stage.pace?.(ALONE.apart) }, ALONE.after)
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
      this.#open.hidden = !!this.#room
      this.#stir()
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
