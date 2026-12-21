// revolucionstyle.com/decor/kit/parts/tag/tag-page.ts
//
// THE PAPER TAG ON A PAGE (W3-R03): the tag of tag.ts as page elements. One
// look and one set of manners for every page that deals answers as tags: the
// flavour wheel's fan, the offer tag, the flat page's answers and its ledge,
// the phone's post page, the wall's chips when it has them. Before this file
// the cut outline was drawn three times, the punched hole and the three-step
// tilt twice, the brass eyelet twice and the fly-away twice.
//
// WHAT IT IS. A slip of manila (the daylight plate in the manila stock, with
// paper's own edge), its leading corners die-cut (or its corners
// rounded), a hole punched clean through it at its leading end with paper's
// reinforcing ring round it (or a brass eyelet set in it, `BRASS_HEAD`), its
// words in the loud ink and its note under them in the plain. It hangs at a
// small turn worked out from its words (`tagHang`), and throws a shadow that
// follows its cut, in the setting's shadow.
//
// HOW IT IS HANDLED (rich interaction, never a row of chips):
//
//   under the pointer  it lifts and tips toward the pointer, the side under
//                      it dipping (`handleTag`), its shadow longer
//   pressed            it sits down onto the surface
//   chosen             it stands up off the surface and wears the gilt foil
//                      at its far end
//   moved              it flies from where it was to where it settles,
//                      lifted on the way (`flyTagFrom`); taken away, a picture
//                      of it lifts off and flies to where it goes, or up and
//                      off (`flyTagAway`)
//
// Every gesture keeps its keyboard (a tag is a button or a label the page
// makes), touch (no lean on a coarse pointer; the press is the same) and
// less-motion road (nothing travels; every change is a state, at once).
//
// Its own look is laid at the least weight a rule can have (`:where`), so a
// page's own rule for its tags (their size, their place, their direction)
// always wins, whichever sheet comes first.
//
// HOW A PAGE USES IT. Give its root the sheet once (`tagSheet`, or `TAG_CSS`
// in the page's own sheet), then make a tag (`makeTag`) or dress an element it
// already builds (`dressTag`: a label with its checkbox, a button with its
// handler). A host that throws the shadow itself sets `--hc-tag-shadow:none`;
// one with its own paper sets `--hc-tag-paper` (and `--hc-tag-stock:none`),
// `--hc-tag-fibre`, `--hc-tag-ink`, `--hc-tag-note`, `--hc-tag-ring`, `--hc-tag-foil`.
//
// THE PAPER IS ALWAYS PAPER (art direction 2.4), the same as the painted
// form (tag-paint.ts): its manila, its fibre and its words are the daylight
// look's in every room, the evening lounge included, so a tag on a page and
// the same tag laid in the room are one tag. Only what lies round it is the
// room's: its shadow, and the plate its focus ring is cased in (art direction
// 7: it hangs over the scene, which is not one of the five surfaces). A hued
// tag wears its family's hue as a printed rule only; its words stay in the
// loud ink, painted or on a page.
//
// Every colour is the base look's by name, a role of the look through the
// scene's variables with the daylight value behind it, or one of the look's
// material recipes (look/surfaces.ts). No colour and no word is written here.

import { blend, veil } from '../colour-mix.js'
import { tagHang, tagOf, type TagDescription } from './tag.js'
import { BRASS_HEAD, PAPER_STOCK, len, role, shade } from '../../../look/surfaces.js'
import {
  EASE, ELEVATION, FOCUS, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, fontOf, type ElevationName,
} from '../../../look/journal-look.js'

/** The class every page tag wears, and its parts'. */
export const TAG_CLASS = 'hc-journal-tag'
export const TAG_WORDS_CLASS = `${TAG_CLASS}-words`
export const TAG_NOTE_CLASS = `${TAG_CLASS}-note`

const T = `.${TAG_CLASS}`

/** How far a tag tips toward the pointer at the most, in degrees. */
export const TAG_LEAN = Object.freeze({ across: 7, down: 6 })

/** A tag's measure on a page, in rem: the cut of its leading corners, its
 *  hole's (and eyelet's) size and where it lies from the leading edge, the
 *  room the words keep from the mark, the foil at its far end, the printed
 *  rule of a hued tag, how far it stands up when chosen. */
export const TAG_PAGE = Object.freeze({
  cut: SPACE.sm + SPACE.hair * 2,
  hole: SPACE.sm,
  eyelet: SPACE.md,
  holeAt: SPACE.sm,
  markRoom: SPACE.xl,
  foil: SPACE.sm,
  rule: SPACE.hair * 3,
  chosen: SPACE.xs * 0.75,
  hovered: SPACE.xs * 0.5,
})

// ── the sheet ─────────────────────────────────────────────────────────

/** An elevation as a `drop-shadow` filter, so the tag's cut outline throws it,
 *  unless the host throws the shadow itself (`--hc-tag-shadow`). A host
 *  that lifts a tag in a state of its own (the offer tag while it is sent)
 *  throws the same. */
export const tagDrop = (level: ElevationName): string =>
  `var(--hc-tag-shadow,${ELEVATION[level].map(layer => `drop-shadow(${len(layer.x)} ${len(layer.y)} ${len(layer.blur / 2)} ${shade(layer.alpha)})`).join(' ')})`
const drop = tagDrop

/** The daylight paper a tag is cut from, in every look: manila in the
 *  window's light (`PAPER_STOCK.manila` over the daylight plate), its fibre,
 *  and its own edge, lit along its top and left. */
const MANILA = PAPER_STOCK.manila
const DAY_STOCK = `linear-gradient(160deg,${LOOK.plate} 0%,${LOOK.plate} ${MANILA.lit}%,${blend(LOOK.plate, LOOK.sunk, MANILA.deep)} 100%)`
const DAY_FIBRE = `repeating-linear-gradient(112deg,transparent 0 ${len(0.4375)},${veil(LOOK.sunk, 40)} ${len(0.4375)} ${len(0.5)})`
const DAY_EDGE = `inset ${len(SPACE.hair)} ${len(SPACE.hair)} 0 ${LOOK.plate},inset -${len(SPACE.hair)} -${len(SPACE.hair)} 0 ${shade(0.18)}`

/** The focus ring, cased (`focusRingCased`, read through the scene's
 *  variables): gilt with the room's plate on both sides of it, so it holds
 *  over whatever the tag hangs on. */
const FOCUS_CASED = `outline:${len(FOCUS.width)} solid ${role('gilt')};outline-offset:${len(FOCUS.offset)};box-shadow:0 0 0 ${len(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${role('plate')}`

/** What can be pressed now: a tag a page made pressable, not refused and not busy. */
const PRESSABLE = ':is(button,label,[role=button],[tabindex]):not([aria-disabled=true],[aria-busy=true])'

const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const ARRIVE = easeCss(EASE.arrive)
const CUT = len(TAG_PAGE.cut)
/** Anything opaque, for a mask: only its alpha is read. */
const SOLID = role('inkLoud')
const HOLE_R = TAG_PAGE.hole / 2
const HOLE_X = len(TAG_PAGE.holeAt + HOLE_R)
/** The hole, punched through the face: clear inside its radius. */
const punched = (x: string): string =>
  `radial-gradient(circle at ${x} 50%,transparent 0 ${len(HOLE_R)},${SOLID} ${len(HOLE_R + SPACE.hair / 2)})`
/** The die-cut outline, its leading corners cut. */
const CUT_LTR = `polygon(${CUT} 0,100% 0,100% 100%,${CUT} 100%,0 calc(100% - ${CUT}),0 ${CUT})`
const CUT_RTL = `polygon(0 0,calc(100% - ${CUT}) 0,100% ${CUT},100% calc(100% - ${CUT}),calc(100% - ${CUT}) 100%,0 100%)`
/** The foil a chosen tag wears at its far end, cased in the loud ink. */
const foil = (toward: 'left' | 'right'): string =>
  `linear-gradient(to ${toward},var(--hc-tag-foil,${MATERIAL_TINT.brass.bright}) 0 ${len(TAG_PAGE.foil)},var(--hc-tag-ink,${LOOK.inkLoud}) ${len(TAG_PAGE.foil)} ${len(TAG_PAGE.foil + SPACE.hair * 2)},transparent ${len(TAG_PAGE.foil + SPACE.hair * 2)})`
/** A hued tag's printed rule along its leading end. */
const rule = (toward: 'left' | 'right'): string =>
  `linear-gradient(to ${toward},var(--hc-tag-hue,transparent) 0 ${len(TAG_PAGE.rule)},transparent ${len(TAG_PAGE.rule)})`
/** The face's layers, top first: the foil (when chosen), the hue's rule,
 *  the fibre, the stock. `ltr`: its leading end on the left. */
const layers = (way: 'ltr' | 'rtl'): string =>
  `var(--hc-tag-foil-${way},linear-gradient(transparent,transparent)),${rule(way === 'ltr' ? 'right' : 'left')},var(--hc-tag-fibre,${DAY_FIBRE}),var(--hc-tag-stock,${DAY_STOCK})`

/** The tag's look and manners, given to a page once. */
export const TAG_CSS = `
:where(${T}){--hc-tag-rise:0rem;--hc-tag-lean-x:0deg;--hc-tag-lean-y:0deg;position:relative;isolation:isolate;box-sizing:border-box;display:inline-flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:${len(SPACE.hair * 2)};min-height:${len(TOUCH_MIN_REM)};max-width:100%;margin:0;padding:${len(SPACE.xs)} ${len(SPACE.lg)} ${len(SPACE.xs)} ${len(TAG_PAGE.markRoom)};border:0;border-radius:0;background:none;box-shadow:none;color:var(--hc-tag-ink,${LOOK.inkLoud});font:${fontOf('control')};text-align:start;text-transform:none;overflow-wrap:anywhere;appearance:none;-webkit-tap-highlight-color:transparent;transform:perspective(14rem) rotate(var(--hc-tag-hang,0deg)) rotateX(var(--hc-tag-lean-x)) rotateY(var(--hc-tag-lean-y));transform-origin:${len(TAG_PAGE.holeAt + HOLE_R)} 50%;translate:0 var(--hc-tag-rise);filter:${drop('rest')};transition:transform ${STATE} ${ARRIVE},translate ${SETTLE} ${ARRIVE},filter ${STATE} ease}
:where(${T}:dir(rtl)){padding:${len(SPACE.xs)} ${len(TAG_PAGE.markRoom)} ${len(SPACE.xs)} ${len(SPACE.lg)};transform-origin:calc(100% - ${len(TAG_PAGE.holeAt + HOLE_R)}) 50%}
:where(${T}[data-mark=none]){padding-inline-start:${len(SPACE.md + SPACE.xs)}}
${T}::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background-color:var(--hc-tag-paper,${LOOK.plate});background-image:${layers('ltr')};background-size:auto,auto,var(--hc-tag-fibre-size,auto),auto;box-shadow:${DAY_EDGE};clip-path:${CUT_LTR};-webkit-mask:${punched(HOLE_X)};mask:${punched(HOLE_X)}}
${T}:dir(rtl)::before{background-image:${layers('rtl')};clip-path:${CUT_RTL};-webkit-mask:${punched(`calc(100% - ${HOLE_X})`)};mask:${punched(`calc(100% - ${HOLE_X})`)}}
${T}[data-cut=round]::before{clip-path:none;border-start-start-radius:${RADIUS.control};border-end-start-radius:${RADIUS.control};border-start-end-radius:${RADIUS.card};border-end-end-radius:${RADIUS.card}}
${T}:is([data-mark=eyelet],[data-mark=none])::before{-webkit-mask:none;mask:none}
${T}::after{content:'';position:absolute;z-index:0;top:50%;inset-inline-start:${len(TAG_PAGE.holeAt)};width:${len(TAG_PAGE.hole)};height:${len(TAG_PAGE.hole)};margin-top:-${len(HOLE_R)};border-radius:${RADIUS.round};background:transparent;box-shadow:inset ${len(SPACE.hair / 2)} ${len(SPACE.hair)} ${len(SPACE.hair)} ${shade(0.3)},0 0 0 ${len(SPACE.hair * 2)} var(--hc-tag-ring,${MATERIAL_TINT.paper.edge});pointer-events:none}
${T}[data-mark=eyelet]::after{inset-inline-start:${len(TAG_PAGE.holeAt - (TAG_PAGE.eyelet - TAG_PAGE.hole) / 2)};width:${len(TAG_PAGE.eyelet)};height:${len(TAG_PAGE.eyelet)};margin-top:-${len(TAG_PAGE.eyelet / 2)};background:${BRASS_HEAD};box-shadow:inset 0 0 0 ${len(SPACE.hair * 3)} ${veil(MATERIAL_TINT.brass.shade, 80)},0 0 0 ${len(SPACE.hair)} ${veil(LOOK.plate, 90)}}
${T}[data-mark=none]::after{display:none}
${T}[data-chosen=true]{--hc-tag-rise:-${len(TAG_PAGE.chosen)};--hc-tag-foil-ltr:${foil('left')};--hc-tag-foil-rtl:${foil('right')};filter:${drop('lifted')}}
${T}[data-near=true]{--hc-tag-rise:-${len(TAG_PAGE.hovered)};filter:${drop('lifted')}}
${T}[data-chosen=true][data-near=true]{--hc-tag-rise:-${len(TAG_PAGE.chosen + TAG_PAGE.hovered)}}
@media (hover:hover){${T}${PRESSABLE}:hover{--hc-tag-rise:-${len(TAG_PAGE.hovered * 2)};filter:${drop('lifted')};cursor:pointer}${T}[data-chosen=true]${PRESSABLE}:hover{--hc-tag-rise:-${len(TAG_PAGE.chosen + TAG_PAGE.hovered)}}}
${T}:is(button,label,[role=button],[tabindex]){cursor:pointer}
${T}${PRESSABLE}:active{--hc-tag-rise:0rem;filter:${drop('contact')};transition-duration:${Math.round(MOTION.state / 2)}ms}
${T}[aria-disabled=true]{cursor:default}
${T}:focus{outline:none}
${T}:focus-visible{${FOCUS_CASED}}
${T} .${TAG_WORDS_CLASS}{position:relative;z-index:1;color:inherit;font:inherit}
${T}[data-at=true] .${TAG_WORDS_CLASS}{font-weight:600}
${T} .${TAG_NOTE_CLASS}{position:relative;z-index:1;font:${fontOf('caption')};font-size:${len(TYPE.caption.size * 0.93)};color:var(--hc-tag-note,${LOOK.inkPlain})}
@media (pointer:coarse){${T}{--hc-tag-lean-x:0deg;--hc-tag-lean-y:0deg}}
@media (prefers-reduced-motion:reduce){${T}{--hc-tag-lean-x:0deg;--hc-tag-lean-y:0deg;transition:filter ${STATE} linear}}
`

/** Where a page's tags are given their sheet: an element, a shadow root, a document. */
export type TagSheetRoot = HTMLElement | ShadowRoot | Document

/** Give a page's root the tag's sheet, once. */
export function tagSheet(root: TagSheetRoot): void {
  const into = 'head' in root ? (root.head ?? root.documentElement) : root
  if (!into || into.querySelector('style[data-journal-sheet="tag"]')) return
  const doc = 'createElement' in root ? root : root.ownerDocument
  if (!doc) return
  const style = doc.createElement('style')
  style.dataset['journalSheet'] = 'tag'
  style.textContent = TAG_CSS
  into.appendChild(style)
}

// ── making one ────────────────────────────────────────────────────────

/** The family hues a page may print a tag for: the look's, read through the
 *  scene's variable. A tag printed for none wears no rule. */
export interface TagPageOptions {
  /** What it is: a `button` (pressed), a `label` (around a checkbox), or a
   *  plain `span` (only shown). Default: a button. */
  readonly as?: 'button' | 'label' | 'span'
  /** The hue a family is printed in, as CSS; the tag's `hue` names the family. */
  readonly hueOf?: (family: string) => string
  /** The turn it hangs at, in degrees; left out, its words' own (`tagHang`). */
  readonly hang?: number
}

/**
 * Dress an element a page already made as a tag: its class, its mark, its
 * cut, whether it is chosen, its hue and the turn it hangs at. Its content is
 * the page's; `makeTag` fills one.
 */
export function dressTag<E extends HTMLElement>(element: E, given: Partial<TagDescription>, options: Omit<TagPageOptions, 'as'> = {}): E {
  const tag = tagOf({ words: given.words ?? '', ...given })
  element.classList.add(TAG_CLASS)
  element.dataset['mark'] = tag.mark
  element.dataset['cut'] = tag.cut
  setTagChosen(element, tag.chosen)
  const hang = options.hang ?? tagHang(tag.words)
  element.style.setProperty('--hc-tag-hang', `${Math.round(hang * 100) / 100}deg`)
  if (tag.hue && options.hueOf) element.style.setProperty('--hc-tag-hue', options.hueOf(tag.hue))
  else element.style.removeProperty('--hc-tag-hue')
  return element
}

/** Make a tag in `document`: its words, and its note under them. */
export function makeTag(document: Document, given: TagDescription, options: TagPageOptions = {}): HTMLElement {
  const tag = tagOf(given)
  const element = document.createElement(options.as ?? 'button')
  if (element instanceof HTMLButtonElement) element.type = 'button'
  const words = document.createElement('span')
  words.className = TAG_WORDS_CLASS
  words.textContent = tag.words
  element.append(words)
  if (tag.note) {
    const note = document.createElement('span')
    note.className = TAG_NOTE_CLASS
    note.textContent = tag.note
    element.append(note)
  }
  return dressTag(element, tag, options)
}

/** Chosen, or not: it stands up and wears the foil. */
export function setTagChosen(element: HTMLElement, chosen: boolean): void {
  if (chosen) element.dataset['chosen'] = 'true'
  else delete element.dataset['chosen']
}

/** Pointed at from elsewhere (its slice on the disc under the pointer), or not. */
export function setTagNear(element: HTMLElement, near: boolean): void {
  if (near) element.dataset['near'] = 'true'
  else delete element.dataset['near']
}

/** Where its words are said loudest (the one at the wheel's notch), or not. */
export function setTagAt(element: HTMLElement, at: boolean): void {
  if (at) element.dataset['at'] = 'true'
  else delete element.dataset['at']
}

// ── handled ───────────────────────────────────────────────────────────

const asks = (query: string): boolean => {
  try { return typeof matchMedia === 'function' && !!matchMedia(query)?.matches } catch { return false }
}
/** Whether a page draws moves: not where less motion was asked for, nor where nothing animates. */
export const tagMoves = (element: Element): boolean =>
  typeof (element as HTMLElement).animate === 'function' && !asks('(prefers-reduced-motion: reduce)')

/**
 * Tip a tag toward a pointer over it, the side under it dipping: `across` and
 * `down` from -1 to 1 across its box. Nothing on a touch screen, nowhere less
 * motion was asked for.
 */
export function leanTag(element: HTMLElement, event: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>): void {
  if (event.pointerType === 'touch' || asks('(pointer: coarse)') || asks('(prefers-reduced-motion: reduce)')) return
  const box = element.getBoundingClientRect()
  if (!box.width || !box.height) return
  const clamp = (value: number): number => Math.max(-1, Math.min(1, value))
  const across = clamp(((event.clientX - box.left) / box.width) * 2 - 1)
  const down = clamp(((event.clientY - box.top) / box.height) * 2 - 1)
  element.style.setProperty('--hc-tag-lean-y', `${(across * TAG_LEAN.across).toFixed(2)}deg`)
  element.style.setProperty('--hc-tag-lean-x', `${(-down * TAG_LEAN.down).toFixed(2)}deg`)
}

/** Let a tag hang still again. */
export function stillTag(element: HTMLElement): void {
  element.style.removeProperty('--hc-tag-lean-x')
  element.style.removeProperty('--hc-tag-lean-y')
}

/** Let a tag be handled: it tips toward the pointer over it while `when`
 *  says it may. Answers the way to stop. */
export function handleTag(element: HTMLElement, when: () => boolean = () => true): () => void {
  const move = (event: PointerEvent): void => { if (when()) leanTag(element, event); else stillTag(element) }
  const leave = (): void => stillTag(element)
  element.addEventListener('pointermove', move)
  element.addEventListener('pointerleave', leave)
  return () => {
    element.removeEventListener('pointermove', move)
    element.removeEventListener('pointerleave', leave)
    stillTag(element)
  }
}

// ── moved ─────────────────────────────────────────────────────────────

/**
 * A tag that moved flies from where it was (`from`) to where it is now,
 * lifted and turned on the way, and settles. Nothing travels where less
 * motion was asked for. Answers the flight, or null where there is none.
 */
export function flyTagFrom(element: HTMLElement | null, from: DOMRect | null): Animation | null {
  if (!element || !from || !tagMoves(element)) return null
  const to = element.getBoundingClientRect()
  const dx = from.left - to.left, dy = from.top - to.top
  if (!dx && !dy) return null
  return element.animate(
    [{ transform: `translate(${dx}px,${dy}px) rotate(-4deg) scale(1.06)` }, { transform: 'translate(0,0) rotate(0) scale(1)' }],
    { duration: MOTION.settle + MOTION.state, easing: ARRIVE, composite: 'add' },
  )
}

/**
 * A tag taken away: a picture of it lifts off where it lies, in `layer` (a
 * positioned element over it), and flies to `toward` (where it goes, a
 * drawer, the lists) or up and off, fading, and is gone. The tag itself is
 * the caller's to take down or keep. Nothing travels where less motion was
 * asked for. Answers when the flight is over.
 */
export function flyTagAway(element: HTMLElement, layer: HTMLElement, toward: DOMRect | null = null): Promise<void> {
  if (!tagMoves(element) || !element.isConnected || !layer.isConnected) return Promise.resolve()
  const box = element.getBoundingClientRect()
  const frame = layer.getBoundingClientRect()
  if (!box.width) return Promise.resolve()
  const ghost = element.cloneNode(true) as HTMLElement
  for (const named of [ghost, ...ghost.querySelectorAll<HTMLElement>('[id],[data-key]')]) {
    named.removeAttribute('id')
    named.removeAttribute('data-key')
  }
  ghost.setAttribute('aria-hidden', 'true')
  ghost.tabIndex = -1
  ghost.dataset['near'] = 'true'
  Object.assign(ghost.style, {
    position: 'absolute', zIndex: '6', margin: '0', pointerEvents: 'none',
    left: `${box.left - frame.left + layer.scrollLeft}px`, top: `${box.top - frame.top + layer.scrollTop}px`, width: `${box.width}px`,
  })
  layer.append(ghost)
  const dx = toward ? toward.left + toward.width / 2 - (box.left + box.width / 2) : box.width * 0.4
  const dy = toward ? toward.top + toward.height / 2 - (box.top + box.height / 2) : -Math.max(box.height * 4, 96)
  const flight = ghost.animate([
    { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.08}px,${Math.min(-8, dy * 0.2)}px) rotate(-6deg) scale(1.04)`, opacity: 1, offset: 0.3 },
    { transform: `translate(${dx}px,${dy}px) rotate(-14deg) rotateX(24deg) scale(0.7)`, opacity: 0 },
  ], { duration: MOTION.depth * 2, easing: ARRIVE, fill: 'forwards', composite: 'add' })
  return new Promise(resolve => {
    let done = false
    const gone = (): void => { if (done) return; done = true; ghost.remove(); resolve() }
    flight.finished.then(gone, gone)
    setTimeout(gone, MOTION.depth * 2 + 160)
  })
}
