// revolucionstyle.com/decor/kit/parts/card/card.ts
//
// THE CARD, ON A PAGE: a paper card you handle.
//
// One card, cut once, for every surface that deals cards: the picker drawer
// (kit/picker-panel/) deals its answers as these, the room chooser deals the
// rooms as these with a window onto each (settings/pick/setting-chooser.ts),
// and the wall, a published door, the room's pile and the phone's slips are
// to deal entries as these (journal-traits-and-units.md 3.2, unit W3-R12).
// The same card stands in the room as the `card` trait (card-decor.ts), drawn
// in 3D from the same description.
//
// WHAT IT IS. A paper card with nothing printed round it: its edge is the
// paper's own, lit at the upper left where the window is and showing its
// thickness at the lower right, with a soft shadow under it (look/surfaces.ts
// `paper`, `PAPER_EDGE`, `lift`). It carries a TITLE, printed; an optional
// NOTE, pencilled under it in the hand; an optional PICTURE WINDOW above the
// title, cut into the card the width of it; and an optional BACK you can turn
// it over to (a gilt lattice on the deeper paper, `LATTICE`, with whatever
// the caller writes on it).
//
// HOW IT IS HANDLED (art direction, "Rich interaction, not work UX"). It lies
// as it was put down: a small turn and a nudge worked out from what it is
// (kit/parts/lie.ts), so the same card lies the same way for every reader.
// Under the pointer it is picked up: it straightens, rises toward the eye,
// grows a little and tips toward the pointer, the side that dips shaded as
// far as it is tipped, its shadow longer (`leanCards`). Pressed, it sits
// down. Chosen, it is pressed into what it lies on: a gilt frame printed
// inside its edge and a wax tick on its corner (`waxDrop('seal')`). Turned,
// it flips over on its long edge. With reduced motion nothing rises, tips or
// flips: it lies as it was dealt, a state is a change of shadow, and a turn
// is a fade from one side to the other.
//
// WHAT IT IS NOT. It never decides what a press does: the surface it is dealt
// on does (the drawer chooses, a wall turns it over). It holds no words of its
// own: the title, the note and the back's words are the caller's.
//
// A PICTURE is an image the page can lay: an object URL for a picture held by
// signature (kit/pictures.ts `hivePictureUrls`), or one painted as numbers
// and turned into a data URL (the room chooser). It is laid on the card under
// one custom property (`CARD_PICTURE_PROPERTY`), so a surface whose picture
// cannot be made can draw one under it from its own colours.
//
// PAPER IN EVERY ROOM. A card is paper wherever it lies, as the card that
// stands in the room is (card-face.ts) and as art direction 2.4 asks of every
// printed thing: its own surfaces, inks and edges are the daylight look's
// (`ON_PAPER`), so in the evening lounge it is the same warm card on the
// dark felt, written in the daylight inks. The shadow it throws and the
// light on it are the room's.
//
// ONE SIDE IS ALWAYS PRESSED. A card with a back is two buttons on one
// leaf, and only the side shown is live: turning it hands the focus to the
// side that comes up, so a keyboard or a reader is never left on a side that
// has gone. A press on either side reaches `element`, which is where its
// surface listens.
//
// EVERY COLOUR IS A LOOK'S: a role through the scene's variable with the
// daylight value behind it, laid in the look's recipes (look/surfaces.ts).
// No colour is written here.
//
// Framework-free DOM. Registers nothing.

import {
  EASE, FOCUS, LOOK, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, focusRingCased, fontOf, lookVar, type Look, type LookToken, type TypeStyle,
} from '../../../look/journal-look.js'
import {
  LATTICE, PAPER_EDGE, len, lift, paper, printed, role, shade, waxDrop, WAX_OUTLINE,
} from '../../../look/surfaces.js'
import { veil } from '../colour-mix.js'
import { LIE, lie, type LieRange } from '../lie.js'

/** The card's class; `-note`, `-window`, `-back` on its parts. */
export const CARD_CLASS = 'hc-journal-card'

/** The custom property a card's picture is laid under. */
export const CARD_PICTURE_PROPERTY = '--hc-card-picture'

/** The state a chosen card wears: pressed in, framed in gilt, ticked in wax. */
export const CARD_CHOSEN = 'chosen'

/** The state a card with a back wears when it is turned over. */
export const CARD_TURNED = 'is-turned'

/**
 * How large a card is dealt. `hand`: a card in a hand, the drawer's; `small`:
 * a card in a small pile; `full`: a card on a wall, room for a picture and a
 * few lines.
 */
export const CARD_SIZES = ['hand', 'small', 'full'] as const
export type CardSize = typeof CARD_SIZES[number]

/** What a card is dealt with. */
export interface CardSpec {
  /** Its printed words. */
  readonly title: string
  /** A pencilled line under the title, or none. */
  readonly note?: string | undefined
  /**
   * A window onto a picture, above the title. Left out: no window. `null`: a
   * window with no picture laid in it yet (or one the surface draws under it
   * from its own colours). A string: the image to lay, as a URL.
   */
  readonly picture?: string | null | undefined
  /** Whether it has a back to turn it over to. */
  readonly back?: boolean | undefined
  /** Whether it comes up chosen. */
  readonly chosen?: boolean | undefined
  /** How large it is dealt. Left out: `hand`. */
  readonly size?: CardSize | undefined
  /** What it lies by: its identity (an id, a word, a signature). Left out:
   *  its title. */
  readonly lie?: string | undefined
  /** How far it may lie from square. Left out: a card in a hand. */
  readonly lieRange?: LieRange | undefined
  /** Extra class names on the card (the pressable side). */
  readonly className?: string | undefined
  /** Extra class names on its note. */
  readonly noteClass?: string | undefined
}

/** A card, dealt. */
export interface PageCard {
  /** What is laid on the surface: the card, or (with a back) the card and
   *  its back on one leaf. */
  readonly element: HTMLElement
  /** The side that is pressed: the card itself, its title its first child. */
  readonly face: HTMLButtonElement
  /** Its picture window, if it has one. */
  readonly window: HTMLElement | null
  /** Its back, for the caller to write on, if it has one: the side pressed
   *  while it lies turned over. */
  readonly back: HTMLButtonElement | null
  /** Whether it is chosen. */
  readonly chosen: boolean
  /** Whether it lies turned over. */
  readonly turned: boolean
  /** Choose it, or let it go. */
  choose(on: boolean): void
  /** Lay a picture in its window (a URL), or none. A card dealt with no
   *  window is given one. */
  picture(url: string | null): void
  /** Turn it over (or back face up). Nothing for a card with no back. */
  turn(over?: boolean): void
}

/**
 * What a card is printed in, whatever room it lies in: the paper's own
 * surfaces, inks and edges. Paper stays paper in the evening and carries the
 * daylight inks (art direction 2.4); the shadow it throws and the light on it
 * are the room's, so they are not among them.
 */
export const PAPER_ROLES = Object.freeze(['plate', 'sunk', 'inkLoud', 'inkPlain', 'inkQuiet', 'hairline', 'gilt', 'nameRed', 'alert'] as const satisfies readonly LookToken[])

/** The paper's roles set to the daylight look's, as CSS declarations, for
 *  anything on a page that is paper: the card, its back, a drawer's label. */
export const ON_PAPER = PAPER_ROLES.map(token => `${lookVar(token).slice(4, -1)}:${LOOK[token]}`).join(';')

/** The look's colours as a page reads them, for the look's focus ring. */
const ROLE_RING = { gilt: role('gilt'), plate: role('plate') } as unknown as Look

/** The focus ring, cased in plate so it holds on paper, felt and wood alike,
 *  the thing's own edge and height kept under it. */
export const cardRing = (beneath?: string): string => focusRingCased(ROLE_RING, beneath)

/** A picture as a CSS image. */
const imageOf = (url: string): string => `url("${url.replace(/["\\\n]/g, encodeURIComponent)}")`

/**
 * Deal one card. It is laid nowhere: the caller puts `element` where it
 * belongs, and gives the surface the card's sheet once (`cardSheet`).
 */
export function makeCard(spec: CardSpec): PageCard {
  const face = document.createElement('button')
  face.type = 'button'
  face.className = `${CARD_CLASS}${spec.className ? ` ${spec.className}` : ''}`
  if (spec.size && spec.size !== 'hand') face.dataset['size'] = spec.size
  face.appendChild(document.createTextNode(spec.title))

  if (spec.note) {
    const note = document.createElement('span')
    note.className = `${CARD_CLASS}-note${spec.noteClass ? ` ${spec.noteClass}` : ''}`
    note.textContent = spec.note
    face.appendChild(note)
  }

  let window: HTMLElement | null = null
  const opening = (): HTMLElement => {
    if (window) return window
    window = document.createElement('span')
    window.className = `${CARD_CLASS}-window`
    window.setAttribute('aria-hidden', 'true')
    face.appendChild(window)
    return window
  }
  const lay = (url: string | null): void => {
    opening()
    if (url) face.style.setProperty(CARD_PICTURE_PROPERTY, imageOf(url))
    else face.style.removeProperty(CARD_PICTURE_PROPERTY)
  }
  if (spec.picture !== undefined) lay(spec.picture)

  // It lies as it always lies.
  const lying = lie(spec.lie ?? spec.title, spec.lieRange ?? LIE.hand)

  let element: HTMLElement = face
  let back: HTMLButtonElement | null = null
  if (spec.back) {
    element = document.createElement('div')
    element.className = `${CARD_CLASS}-turn`
    if (spec.size && spec.size !== 'hand') element.dataset['size'] = spec.size
    const leaf = document.createElement('div')
    leaf.className = `${CARD_CLASS}-leaf`
    face.classList.add(`${CARD_CLASS}-front`)
    back = document.createElement('button')
    back.type = 'button'
    back.className = `${CARD_CLASS}-back`
    back.setAttribute('aria-hidden', 'true')
    back.inert = true
    leaf.append(face, back)
    element.appendChild(leaf)
  }
  // On the card, and on its leaf's holder too where it has a back, so the
  // back lies as the card does.
  for (const one of new Set([face, element])) {
    one.style.setProperty('--hc-lie', `${lying.turn}deg`)
    one.style.setProperty('--hc-nudge', `${lying.nudge}rem`)
  }

  let chosen = false
  let turned = false
  const card: PageCard = {
    element,
    face,
    get window() { return window },
    back,
    get chosen() { return chosen },
    get turned() { return turned },
    choose(on: boolean): void {
      chosen = on
      face.classList.toggle(CARD_CHOSEN, on)
    },
    picture: lay,
    turn(over?: boolean): void {
      if (!back) return
      turned = over ?? !turned
      const [shown, gone] = turned ? [back, face] : [face, back]
      // Where the focus was on the side going away, it goes to the side
      // coming up: the card stays the one thing pressed.
      const held = typeof document !== 'undefined' && !!document.activeElement && element.contains(document.activeElement)
      element.classList.toggle(CARD_TURNED, turned)
      gone.inert = true
      gone.setAttribute('aria-hidden', 'true')
      shown.inert = false
      shown.removeAttribute('aria-hidden')
      // A back the caller wrote nothing on is still called by the card's title.
      if (turned && !back.textContent?.trim()) back.setAttribute('aria-label', spec.title)
      else back.removeAttribute('aria-label')
      if (held) shown.focus({ preventScroll: true })
    },
  }
  if (spec.chosen) card.choose(true)
  return card
}

// ── the hand: a card picked up tips toward the pointer ────────────────
//
// The side under the pointer dips, as a card held at that corner does: up to
// `CARD_LEAN` degrees each way, seen from `CARD_NEAR_BY` of its own width so
// the tip reads on a small card and a large one alike, and the side that
// dips is shaded as far as it is tipped (`CARD_TIP_SHADE`). A finger never
// tips one, and with reduced motion nothing does.

/** How far a card picked up tips toward the pointer, in degrees: about its
 *  upright (across) and about its level (down). */
export const CARD_LEAN = Object.freeze({ across: 6, down: 5 } as const)
/** How far off a card picked up is seen from, in widths of itself. */
export const CARD_NEAR_BY = 1.5
/** How deep the shade on the side of a card that dips goes, at the most, in
 *  percent of the setting's shadow. */
export const CARD_TIP_SHADE = 16

const LEANING = ['--hc-lean-y', '--hc-lean-x', '--hc-near', '--hc-tip', '--hc-tip-at'] as const

/** The participant asked for less motion. */
const reduced = (): boolean => typeof matchMedia === 'function' && !!matchMedia('(prefers-reduced-motion: reduce)')?.matches

/** Set a card down flat. */
export function straightenCard(card: HTMLElement): void {
  for (const name of LEANING) card.style.removeProperty(name)
}

/** Tip a card toward a pointer at `x`, `y` (client pixels). */
export function tipCard(card: HTMLElement, x: number, y: number): void {
  const box = card.getBoundingClientRect()
  if (!box.width || !box.height) return
  const across = Math.max(-1, Math.min(1, (x - box.left) / box.width * 2 - 1))
  const down = Math.max(-1, Math.min(1, (y - box.top) / box.height * 2 - 1))
  card.style.setProperty('--hc-lean-y', `${(across * CARD_LEAN.across).toFixed(2)}deg`)
  card.style.setProperty('--hc-lean-x', `${(-down * CARD_LEAN.down).toFixed(2)}deg`)
  card.style.setProperty('--hc-near', `${Math.round(card.offsetWidth * CARD_NEAR_BY) || 192}px`)
  // Shaded toward where it dips: the way the pointer is from its middle.
  card.style.setProperty('--hc-tip-at', `${Math.round(Math.atan2(across, -down) * 180 / Math.PI)}deg`)
  card.style.setProperty('--hc-tip', `${Math.round(Math.min(1, Math.hypot(across, down)) * CARD_TIP_SHADE)}%`)
}

/**
 * Let every card dealt inside `container` be picked up by the pointer: it
 * tips toward a mouse moving over it, lies flat again when the mouse leaves,
 * and sits down when pressed. Answers how to stop.
 */
export function leanCards(container: HTMLElement, selector = `button.${CARD_CLASS}`): () => void {
  const cardAt = (event: Event): HTMLElement | null =>
    (event.target as Element | null)?.closest?.(selector) as HTMLElement | null
  const move = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || reduced()) return
    const card = cardAt(event)
    if (card) tipCard(card, event.clientX, event.clientY)
  }
  const out = (event: PointerEvent): void => {
    const card = cardAt(event)
    if (!card || card.contains(event.relatedTarget as Node | null)) return
    straightenCard(card)
  }
  const down = (event: PointerEvent): void => { const card = cardAt(event); if (card) straightenCard(card) }
  container.addEventListener('pointermove', move)
  container.addEventListener('pointerout', out)
  container.addEventListener('pointerdown', down)
  return () => {
    container.removeEventListener('pointermove', move)
    container.removeEventListener('pointerout', out)
    container.removeEventListener('pointerdown', down)
  }
}

// ── the sheet ─────────────────────────────────────────────────────────

/** A card's printed word: the look's answer type. */
const WORD: TypeStyle = TYPE.control
/** The hand, small: a note pencilled on a card. */
export const CARD_NOTE: TypeStyle = { ...TYPE.hand, size: 0.9375, line: 1.4, tracking: 0.03 }

const TOUCH = len(TOUCH_MIN_REM)
const STATE = `${MOTION.state}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
/** How far a card rises toward the eye when it is picked up. */
export const CARD_RISE = SPACE.md
/** How much larger a card lifted toward the eye looks. */
export const CARD_GROW = 1.04
/** How near a card is seen from until the pointer says (a card picked up is
 *  seen from about its own width and a half, `--hc-near`), so a card tipped
 *  toward the pointer reads as tipped whatever its size. */
const NEAR = len(12)

/** The card's paper, lit from the window at the upper left. */
export const CARD_PAPER = paper('card')
/** The frame printed on a card once it is chosen, past a margin of plate:
 *  gilt marks the chosen card, and focus, nothing else. */
export const CARD_FRAME_CHOSEN = printed(SPACE.xs, 'gilt', FOCUS.width)
/** The side of a card picked up that dips toward the pointer, turned from
 *  the window's light: shaded as far as it is tipped (`--hc-tip`, toward
 *  `--hc-tip-at`). */
export const CARD_TIPPED = `linear-gradient(var(--hc-tip-at,180deg),transparent 30%,color-mix(in srgb,${role('shadow')} var(--hc-tip,0%),transparent) 100%)`
/** A chosen card's paper, pressed in: the card's own stock, a shade deeper,
 *  so it is still a card under its gilt frame and never a hole in it. */
export const CARD_PRESSED = `linear-gradient(${veil(role('sunk'), 60)},${veil(role('sunk'), 60)}),${CARD_PAPER}`
/** The back's own edge: a gilt line round the deeper paper. */
const BACK_EDGE = `inset 0 0 0 ${len(SPACE.hair)} ${veil(role('gilt'), 45)}`
/** How tall its window is, in rem, at each size. */
export const CARD_WINDOW = Object.freeze({ hand: SPACE.xxl * 1.75, small: SPACE.xxl * 1.25, full: SPACE.xxl * 2.75 })

const C = `.${CARD_CLASS}`
/** The card turned by its turn of the hand: its lie (halved where a surface
 *  lays it apart, `--hc-lie-scale`), its nudge, how far it is risen, and its
 *  tip toward the pointer. */
export const CARD_LIES = 'calc(var(--hc-lie,0deg) * var(--hc-lie-scale,1))'
const LIES = CARD_LIES

/** The card's manners, given to its surface once (`cardSheet`). */
export const CARD_CSS = `
${C},${C}-turn{${ON_PAPER}}
${C}{--hc-turn:${LIES};--hc-nudge:0rem;--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;position:relative;box-sizing:border-box;display:inline-flex;flex-flow:row wrap;align-items:center;min-height:${TOUCH};min-width:${TOUCH};max-width:100%;margin:0;padding-block:${len(SPACE.sm + SPACE.xs)};padding-inline:${len(SPACE.md)};border:0;border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${CARD_PAPER};box-shadow:${PAPER_EDGE},${lift('rest')};color:${role('inkLoud')};font:${fontOf(WORD)};text-align:start;overflow-wrap:anywhere;cursor:pointer;-webkit-tap-highlight-color:transparent;transform:perspective(var(--hc-near,${NEAR})) translateY(calc(var(--hc-nudge) + var(--hc-rise))) rotate(var(--hc-turn)) rotateX(var(--hc-lean-x)) rotateY(var(--hc-lean-y));transition:transform ${STATE} ${ARRIVE},scale ${STATE} ${ARRIVE},box-shadow ${STATE} ease,background-color ${STATE} ease}
${C}[data-size="small"]{padding-block:${len(SPACE.sm)};padding-inline:${len(SPACE.md)};font:${fontOf('label')}}
${C}[data-size="full"]{align-content:flex-start;min-height:${len(11.5)};padding:${len(SPACE.lg + SPACE.xs)};font:${fontOf('lead')};font-weight:600}
@media (hover:hover){${C}:hover{--hc-turn:0deg;--hc-rise:-${len(CARD_RISE)};scale:${CARD_GROW};z-index:3;background-image:${CARD_TIPPED},${CARD_PAPER};box-shadow:${PAPER_EDGE},${lift('lifted')}}}
${C}:active{--hc-rise:0rem;scale:1;box-shadow:${PAPER_EDGE},${lift('contact')};transition-duration:${Math.round(MOTION.state / 2)}ms}
${C}.${CARD_CHOSEN}{--hc-rise:${len(SPACE.hair)};z-index:2;background-color:${role('sunk')};background-image:${CARD_PRESSED};box-shadow:${CARD_FRAME_CHOSEN},${lift('contact')}}
@media (hover:hover){${C}.${CARD_CHOSEN}:hover{z-index:3}}
${C}.${CARD_CHOSEN}::before{content:"\\2713";position:absolute;z-index:1;top:-${len(SPACE.md)};inset-inline-start:-${len(SPACE.sm)};display:grid;place-items:center;width:${len(1.625)};height:${len(1.625)};border-radius:${WAX_OUTLINE};background-image:${waxDrop('seal')};box-shadow:0 0 0 ${len(0.125)} ${veil(role('nameRed'), 35)},${lift('contact')};color:${role('plate')};font:${fontOf('label')};font-style:normal;line-height:1}
${C}:focus{outline:none}
${C}:focus-visible{z-index:3;${cardRing(`${PAPER_EDGE},${lift('lifted')}`)}}
${C}.${CARD_CHOSEN}:focus-visible{${cardRing(`${CARD_FRAME_CHOSEN},${lift('contact')}`)}}
${C}-note{display:block;flex-basis:100%;margin-top:${len(SPACE.xs)};padding-top:${len(SPACE.xs)};border-top:${len(SPACE.hair)} dotted ${role('hairline')};font:${fontOf(CARD_NOTE)};letter-spacing:${len(CARD_NOTE.size * (CARD_NOTE.tracking ?? 0))};color:${role('inkLoud')}}
${C}-window{order:-1;flex-basis:100%;box-sizing:border-box;height:${len(CARD_WINDOW.hand)};margin-block-end:${len(SPACE.sm)};border-radius:${RADIUS.control};background-color:${role('sunk')};background-image:var(${CARD_PICTURE_PROPERTY},none);background-repeat:no-repeat;background-position:50% 50%;background-size:cover;box-shadow:inset 0 0 0 ${len(SPACE.hair)} ${shade(0.22)}}
${C}[data-size="small"] ${C}-window{height:${len(CARD_WINDOW.small)}}
${C}[data-size="full"] ${C}-window{height:${len(CARD_WINDOW.full)}}
${C}-turn{position:relative;display:inline-block;max-width:100%;perspective:${len(60)}}
${C}-leaf{position:relative;transform-style:preserve-3d;transition:transform ${DEPTH} ${easeCss(EASE.camera)}}
${C}-turn.${CARD_TURNED} ${C}-leaf{transform:rotateY(180deg)}
${C}-front{width:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden}
${C}-back{position:absolute;inset:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:${len(SPACE.xs)};width:100%;margin:0;padding:${len(SPACE.sm + SPACE.xs)} ${len(SPACE.md)};border:0;border-radius:${RADIUS.card};text-align:start;cursor:pointer;-webkit-tap-highlight-color:transparent;background-color:${role('sunk')};background-image:${LATTICE};box-shadow:${BACK_EDGE},${lift('rest')};color:${role('inkLoud')};font:${fontOf(CARD_NOTE)};overflow-wrap:anywhere;backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:rotateY(180deg) translateY(var(--hc-nudge,0rem)) rotate(calc(-1 * var(--hc-lie,0deg)))}
${C}-turn.${CARD_TURNED} ${C}-front,${C}-turn:not(.${CARD_TURNED}) ${C}-back{pointer-events:none}
${C}-back:focus{outline:none}
${C}-back:focus-visible{${cardRing(`${BACK_EDGE},${lift('lifted')}`)}}
@media (prefers-reduced-motion:reduce){${C},${C}:hover,${C}:active{--hc-turn:${LIES};--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none}${C}{transition:box-shadow ${STATE} linear,background-color ${STATE} linear}${C}-leaf,${C}-turn.${CARD_TURNED} ${C}-leaf{transform:none;transition:none}${C}-front,${C}-back{transition:opacity ${STATE} linear}${C}-back{opacity:0;transform:translateY(var(--hc-nudge,0rem)) rotate(calc(-1 * var(--hc-lie,0deg)))}${C}-turn.${CARD_TURNED} ${C}-front{opacity:0}${C}-turn.${CARD_TURNED} ${C}-back{opacity:1}}
`

/** The card's sheet's mark on its surface. */
export const CARD_SHEET = 'card'

/** Give a surface the card's sheet, once. Put it before any sheet that
 *  dresses the card further, so that one has the last word. */
export function cardSheet(host: ParentNode): void {
  if (host.querySelector(`style[data-journal-sheet="${CARD_SHEET}"]`)) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = CARD_SHEET
  style.textContent = CARD_CSS
  host.appendChild(style)
}
