// revolucionstyle.com/journal/post/stamp-page.ts
//
// THE STAMP SET OUT ON A PAGE (W3-R17; documentation/journal-traits-and-
// units.md 4, "Stamp: wherever something is posted"). The flat page, the
// phone's post page and the wall each posted by a control of their own; now
// each sets out this one stamp, and what it posts with is the stamp's own
// press (stamp-page-press.ts speaks the stamp's protocol on the bus; the
// phone's page hands it its own pool's post).
//
// WHAT IT IS. The room's own stamp, as its artifact's still shows it (`face`:
// the picture the page is handed, decor/artifacts/stamp, role `press`, taken
// by the flat page's still-taker, journal/flat/flat-journal-stills.ts), the
// same lift, press and rock on it; until a still has come, or where none can
// be drawn, a desk seal drawn here stands in (a turned wooden knob on a
// waisted neck, a brass collar and a brass die). It stands on the paper with
// its contact shadow; beside it, in words, what it posts (`about`, where the
// page says so: the wall names the entry, as nothing else on it does), how
// the entry stands and what a press does now. It is handled, never a form's
// button:
//
//   under the pointer  it lifts and leans toward the pointer
//   pressed            it goes down onto the paper; while a press is carried
//                      out it rocks on the die, as a seal is worked into wax
//   first press        THE CARD turns up beside it: who can read this, the
//                      reaches as the kit's paper tags (decor/kit/parts/tag),
//                      the chosen standing up in its foil, the sentence for
//                      the reach in focus, how many others wrote about this
//                      cigar (above zero only), and that a post stays until
//                      it is taken back
//   second press       posts at the chosen reach (or takes the post back,
//                      where only me is chosen over a post)
//   posted             the wax lands on the token it is posted at: the wax
//                      part's own drawing (decor/kit/parts/wax/wax-page.ts
//                      `makeWaxArt`), never a page's own drop; pressing the
//                      wax takes the post back
//   the dog-ear        the card's turned corner, pressed (or Escape), turns
//                      the card down again: the card's own corner cut away
//                      (the page behind shows through) and folded over onto
//                      its face in the card's darker back stock, a crease
//                      along the fold and its short shadow cast on the face,
//                      at least 3:1 against the card, so it reads as a corner
//                      to turn on a touch screen too
//
// Where the page asks (`float`, the wall), the card turns up as a layer over
// what is below the stamp, hinged from it as a lid lifts, held inside the
// window, so a press never lays the page out again; elsewhere it stands in
// the page's flow, at the sheet's foot.
//
// Every move has its keyboard path (each part is a button; Escape turns the
// card down and puts the focus back on the stamp; the arrow keys walk the
// reaches), its touch path (no lean on a coarse pointer; the press is the
// same), and its reduced-motion form (nothing travels, rocks or turns; every
// state is still shown, at once). The status is a live region, so what a
// press came to is heard; a failure is said in the alert ink beside the alert
// sign, never by colour alone.
//
// PURE DOM. It holds no state of its own beyond what it was last handed
// (`update`), says no word of its own (every word is handed in), reads no
// store and speaks on no bus. Every colour is a role of the look through the
// scene's variable with the daylight value behind it (look/surfaces.ts
// `role`), or one of the look's material tints and recipes.

import { blend, veil } from '../../decor/kit/parts/colour-mix.js'
import { handleTag, makeTag, setTagChosen, tagSheet } from '../../decor/kit/parts/tag/tag-page.js'
import { WAX_CLASS, makeWaxArt } from '../../decor/kit/parts/wax/wax-page.js'
import { EASE, FOCUS, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, easeCss, fontOf } from '../../decor/look/journal-look.js'
import { BRASS_BAR, FIBRE, len, lift, paper, printed, role, shade } from '../../decor/look/surfaces.js'

/** The class the stamp's root wears; its parts wear it as a prefix. */
export const STAMP_PAGE_CLASS = 'hc-jstamp'
const S = STAMP_PAGE_CLASS

/** Where the card stands. */
export type StampPageStage = 'shut' | 'open' | 'pressing'

/** One reach on the card, as a token. */
export interface StampPageLine {
  /** Its own key: what `choose` is answered with. */
  readonly key: string
  readonly label: string
  readonly chosen: boolean
  /** It can be chosen now. */
  readonly open: boolean
  /** The entry is posted here: the wax lies on it. */
  readonly posted: boolean
}

/** Everything the stamp shows, every word already said. */
export interface StampPageView {
  readonly stage: StampPageStage
  /** The card's question: who can read this. */
  readonly title: string
  readonly lines: readonly StampPageLine[]
  /** The sentence for the reach in focus. */
  readonly sentence: string
  /** How many others wrote about this cigar; '' at zero. */
  readonly others: string
  /** What a press does now, or what the last came to. */
  readonly status: string
  /** The status is a failure: said beside the alert sign. */
  readonly alert: boolean
  /** That a post stays until it is taken back; '' where it is not said. */
  readonly stays: string
  /** How the entry stands, beside the stamp; '' for none. */
  readonly stands: string
  /** What the stamp posts, beside it, where the page names it (the wall); '' or left out for none. */
  readonly about?: string
  /** What a press of the stamp does now, as it is said aloud. */
  readonly act: string
  /** What a press of the wax does. */
  readonly take: string
  /** What a press of the dog-ear does. */
  readonly fold: string
  /** A press of the stamp does something now. */
  readonly ready: boolean
  /** A press of the wax can take the post back now. Left out, it can (while no press is carried out). */
  readonly takeable?: boolean
}

/** What a press asks. */
export interface StampPageActions {
  /** The stamp itself. */
  stamp(): void
  /** A reach's token. */
  choose(key: string): void
  /** The wax lying on a posted token: take the post back. */
  take(): void
  /** The dog-ear, or Escape: turn the card down. */
  fold(): void
}

export interface StampPageHandle {
  readonly element: HTMLElement
  update(view: StampPageView): void
  /** Show the stamp artifact's own still as the stamp's face; null, the drawn stand-in. */
  face(url: string | null): void
  /** Put the focus on the stamp. */
  focus(): void
  dispose(): void
}

/** How a page sets the stamp out. */
export interface StampPageOptions {
  /** The card turns up as a layer over what is below the stamp (the wall), not in the page's flow. */
  readonly float?: boolean
}

// ── the sheet ─────────────────────────────────────────────────────────

const WOOD = MATERIAL_TINT.wood
const BRASS = MATERIAL_TINT.brass
const ARRIVE = easeCss(EASE.arrive)
const STATE = `${MOTION.state}ms ${ARRIVE}`
const TOUCH = len(TOUCH_MIN_REM)
/** How far the stamp leans toward the pointer at the most, in degrees. */
export const STAMP_PAGE_LEAN = Object.freeze({ across: 8, down: 6 })
const CASED = `outline:${len(FOCUS.width)} solid ${role('gilt')};outline-offset:${len(FOCUS.offset)};box-shadow:0 0 0 ${len(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${role('plate')}`
/** The turned corner, each way, in rem: at rest, and under the pointer or the keys. */
export const STAMP_PAGE_FOLD = Object.freeze({ rest: 1.375, near: 1.75 })
/** How far the card's shadow may reach past its edge: kept by the cut that takes the corner away. */
const REACH = len(4)
/** The card with its turned corner cut away, at the inline end (the start, written right to left). */
const NOTCH_END = `polygon(-${REACH} -${REACH},calc(100% - var(--fold)) -${REACH},calc(100% - var(--fold)) 0,100% var(--fold),calc(100% + ${REACH}) var(--fold),calc(100% + ${REACH}) calc(100% + ${REACH}),-${REACH} calc(100% + ${REACH}))`
const NOTCH_START = `polygon(calc(100% + ${REACH}) -${REACH},var(--fold) -${REACH},var(--fold) 0,0 var(--fold),-${REACH} var(--fold),-${REACH} calc(100% + ${REACH}),calc(100% + ${REACH}) calc(100% + ${REACH}))`
/** The corner folded over: the card's back stock, darker than its face (at least 3:1 against the plate), lit at the crease. */
const UNDER_NEAR = blend(role('sunk'), role('inkQuiet'), 34)
const UNDER_FAR = blend(role('sunk'), role('inkQuiet'), 24)
const flap = (toward: 'left' | 'right'): string =>
  `linear-gradient(to bottom ${toward},transparent calc(50% - ${len(0.0625)}),${role('inkQuiet')} calc(50% - ${len(0.0625)}) calc(50% + ${len(0.03125)}),${UNDER_NEAR} calc(50% + ${len(0.03125)}),${UNDER_FAR} 100%)`

/** The stamp's look and manners, given to a page once. */
export const STAMP_PAGE_CSS = `
.${S}{position:relative;display:flex;flex-direction:column;align-items:flex-end;gap:${len(SPACE.sm)};max-width:100%;min-width:0;font:${fontOf('body')};color:${role('inkPlain')}}
.${S} [hidden]{display:none !important}
.${S}-foot{display:flex;align-items:flex-end;justify-content:flex-end;gap:${len(SPACE.md)};max-width:100%;min-width:0}
.${S}-words{display:flex;flex-direction:column;align-items:flex-end;gap:${len(SPACE.xs)};min-width:0;max-width:24rem;text-align:end}
.${S}-about{margin:0;font:${fontOf('caption')};font-style:normal;font-weight:600;color:${role('inkLoud')};overflow-wrap:anywhere}
.${S}-stands{margin:0;font:${fontOf('caption')};font-style:normal;color:${role('inkPlain')};overflow-wrap:anywhere}
.${S}-status{margin:0;display:flex;align-items:flex-start;justify-content:flex-end;gap:${len(SPACE.xs)};font:${fontOf('caption')};color:${role('inkQuiet')};overflow-wrap:anywhere}
.${S}-status.is-alert{color:${role('alert')};font-style:normal}
.${S}-sign{flex:none;width:1.125rem;height:1.125rem;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.${S}-press{--tilt-x:0deg;--tilt-y:0deg;--down:0rem;appearance:none;position:relative;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;
  width:3.5rem;height:5.25rem;margin:0;padding:0 0 ${len(SPACE.xs)};border:0;border-radius:${RADIUS.card};background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;
  transform:perspective(16rem) translateY(var(--down)) rotateX(var(--tilt-x)) rotateY(var(--tilt-y));transform-origin:50% 100%;transition:transform ${STATE},filter ${STATE};
  filter:drop-shadow(${len(0.0625)} ${len(0.25)} ${len(0.25)} ${shade(0.22)})}
.${S}-press::after{content:'';position:absolute;z-index:-1;left:12%;right:12%;bottom:0;height:${len(0.4375)};border-radius:${RADIUS.round};
  background:radial-gradient(closest-side,${shade(0.34)},${veil(role('shadow'), 0)});pointer-events:none}
.${S}-knob{display:block;width:1.75rem;height:1.75rem;border-radius:${RADIUS.round};
  background:radial-gradient(circle at 35% 30%,${WOOD.pale} 0%,${WOOD.honey} 46%,${WOOD.walnut} 100%);
  box-shadow:inset -${len(0.0625)} -${len(0.125)} ${len(0.1875)} ${shade(0.3)}}
.${S}-neck{display:block;width:0.875rem;height:1.375rem;margin-top:-${len(0.125)};border-radius:0 0 ${len(0.25)} ${len(0.25)};
  background:linear-gradient(90deg,${WOOD.walnut} 0%,${WOOD.honey} 34%,${WOOD.pale} 50%,${WOOD.honey} 66%,${WOOD.walnut} 100%)}
.${S}-collar{display:block;width:1.5rem;height:0.375rem;border-radius:${len(0.1875)};background:${BRASS_BAR}}
.${S}-die{display:block;width:2.75rem;height:0.75rem;border-radius:${len(0.1875)} ${len(0.1875)} ${len(0.375)} ${len(0.375)};background:${BRASS_BAR};
  box-shadow:inset 0 -${len(0.125)} 0 ${BRASS.shade}}
.${S}-face{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 100%;pointer-events:none;user-select:none}
/* Wearing the room's stamp's still (flat-journal-stills.ts FLAT_STILL_CARD.stamp): it lies as it rests in the room, so the box lies too; the picture brings its own shadow. */
.${S}[data-face] .${S}-press{width:6rem;height:${TOUCH};padding:0}
.${S}[data-face] .${S}-press::after{display:none}
.${S}[data-face] :is(.${S}-knob,.${S}-neck,.${S}-collar,.${S}-die){display:none}
@media (hover:hover){.${S}-press:not([aria-disabled=true]):hover{--down:-${len(0.1875)};filter:drop-shadow(${len(0.125)} ${len(0.5)} ${len(0.375)} ${shade(0.3)})}}
.${S}-press:not([aria-disabled=true]):active{--down:${len(0.25)};filter:drop-shadow(${len(0.03125)} ${len(0.0625)} ${len(0.0625)} ${shade(0.2)});transition-duration:${Math.round(MOTION.state / 2)}ms}
.${S}-press[aria-disabled=true]{cursor:default}
.${S}-press:focus{outline:none}
.${S}-press:focus-visible{${CASED}}
.${S}[data-stage=pressing] .${S}-press{animation:${S}-work ${MOTION.depth * 2}ms ${ARRIVE} infinite alternate}
@keyframes ${S}-work{from{translate:0 0;rotate:0deg}to{translate:0 ${len(0.375)};rotate:-2deg}}
.${S}-card{--fold:${len(STAMP_PAGE_FOLD.rest)};position:relative;box-sizing:border-box;width:min(100%,21rem);padding:${len(SPACE.lg)} ${len(SPACE.lg)} ${len(SPACE.md)};text-align:start;
  border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${FIBRE},${paper('card')};box-shadow:${printed(0.25)},${lift('rest')};
  rotate:-0.6deg;transform-origin:50% 100%;clip-path:${NOTCH_END};transition:clip-path ${STATE}}
.${S}-card:dir(rtl){clip-path:${NOTCH_START}}
@media (hover:hover){.${S}-card:has(.${S}-fold:hover){--fold:${len(STAMP_PAGE_FOLD.near)}}}
.${S}-card:has(.${S}-fold:focus-visible){--fold:${len(STAMP_PAGE_FOLD.near)}}
.${S}-card[data-turning]{animation:${S}-turn ${MOTION.depth}ms ${ARRIVE}}
@keyframes ${S}-turn{from{transform:perspective(30rem) rotateX(-72deg);opacity:0}to{transform:none;opacity:1}}
.${S}[data-float]{z-index:8}
.${S}[data-float] .${S}-card{position:absolute;z-index:8;top:calc(100% + ${len(SPACE.sm)});inset-inline-end:0;width:min(21rem,calc(100vw - ${len(SPACE.lg * 2)}));
  translate:var(--shift,0px) 0;transform-origin:50% 0;box-shadow:${printed(0.25)},${lift('lifted')}}
.${S}-fold{appearance:none;position:absolute;top:0;inset-inline-end:0;width:${TOUCH};height:${TOUCH};margin:0;padding:0;border:0;background:none;cursor:pointer}
.${S}-fold::before{content:'';position:absolute;top:0;inset-inline-end:0;width:var(--fold);height:var(--fold);border-end-start-radius:${len(0.25)};
  background:${flap('left')};filter:drop-shadow(-${len(0.0625)} ${len(0.125)} ${len(0.09375)} ${shade(0.34)});
  transition:width ${STATE},height ${STATE}}
.${S}-fold:dir(rtl)::before{background:${flap('right')};filter:drop-shadow(${len(0.0625)} ${len(0.125)} ${len(0.09375)} ${shade(0.34)})}
.${S}-fold:focus{outline:none}
.${S}-fold:focus-visible{${CASED}}
.${S}-title{margin:0;padding-inline-end:${TOUCH};font:${fontOf('lead')};font-weight:600;color:${role('inkLoud')};overflow-wrap:anywhere}
.${S}-reaches{list-style:none;margin:${len(SPACE.md)} 0;padding:${len(SPACE.xs)} 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:${len(SPACE.md)} ${len(SPACE.lg)}}
.${S}-reach{position:relative;max-width:100%}
/* Room at the tag's tail for the wax: it lies on the tag's end, never over its words. */
.${S}-reach[data-posted]{padding-inline-end:${len(1.25)}}
.${S}-reach .hc-journal-tag[aria-disabled=true]{--hc-tag-ink:${role('inkQuiet')}}
.${S}-seal{appearance:none;position:absolute;z-index:2;top:-${len(SPACE.md)};inset-inline-end:-${len(SPACE.md)};width:${TOUCH};height:${TOUCH};margin:0;padding:${len(SPACE.xs)};
  border:0;border-radius:${RADIUS.round};background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.${S}-seal .${WAX_CLASS}{display:block;width:100%;height:100%;filter:drop-shadow(${len(0.03125)} ${len(0.0625)} ${len(0.0625)} ${shade(0.3)});transition:transform ${STATE}}
@media (hover:hover){.${S}-seal:hover .${WAX_CLASS}{transform:scale(1.08) rotate(-6deg)}}
.${S}-seal:focus{outline:none}
.${S}-seal:focus-visible{${CASED}}
.${S}-seal[data-fresh] .${WAX_CLASS}{animation:${S}-seal ${MOTION.depth}ms ${ARRIVE}}
@keyframes ${S}-seal{from{transform:scale(0.35) rotate(-28deg);opacity:0}to{transform:none;opacity:1}}
.${S}-sentence{margin:0;font:${fontOf('body')};color:${role('inkPlain')};overflow-wrap:anywhere}
.${S}-others{margin:${len(SPACE.sm)} 0 0;font:${fontOf('caption')};font-style:normal;color:${role('inkPlain')};overflow-wrap:anywhere}
.${S}-stays{margin:${len(SPACE.sm)} 0 0;font:${fontOf('caption')};color:${role('inkQuiet')};overflow-wrap:anywhere}
@media (pointer:coarse){.${S}-press{--tilt-x:0deg;--tilt-y:0deg}}
@media (prefers-reduced-motion:reduce){.${S}-press{--tilt-x:0deg;--tilt-y:0deg;transition:none}.${S} *{animation:none !important}.${S}-card,.${S}-fold::before,.${S}-seal .${WAX_CLASS}{transition:none}}
`

/** Give a document the stamp's sheet (and the tag's, which its tokens wear), once. */
export function stampPageSheet(doc: Document): void {
  tagSheet(doc)
  const into = doc.head ?? doc.documentElement
  if (!into || into.querySelector('style[data-journal-sheet="stamp-page"]')) return
  const style = doc.createElement('style')
  style.dataset['journalSheet'] = 'stamp-page'
  style.textContent = STAMP_PAGE_CSS
  into.appendChild(style)
}

// ── making it ─────────────────────────────────────────────────────────

const SVG = 'http://www.w3.org/2000/svg'
const ALERT = ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z', 'M12 8v4.6', 'M12 16h.01']

let made = 0

const asks = (query: string): boolean => {
  try { return typeof matchMedia === 'function' && !!matchMedia(query)?.matches } catch { return false }
}

/**
 * The stamp, set out. `update` draws it from what it is handed; a press asks
 * through `actions`; `dispose` takes it down with its listeners.
 */
export function stampPage(actions: StampPageActions, doc: Document = document, options: StampPageOptions = {}): StampPageHandle {
  stampPageSheet(doc)
  const serial = `${S}-${++made}`
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const made = doc.createElement(tag)
    made.className = className
    if (text !== undefined) made.textContent = text
    return made
  }
  const offs: (() => void)[] = []
  const on = (target: EventTarget, type: string, handler: (event: Event) => void): void => {
    target.addEventListener(type, handler)
    offs.push(() => target.removeEventListener(type, handler))
  }
  let view: StampPageView | null = null
  let disposed = false
  /** The tokens drawn now, and the stops of their leaning. */
  let tokenOffs: (() => void)[] = []

  const root = el('div', S)
  root.dataset['stage'] = 'shut'
  if (options.float) root.dataset['float'] = ''

  // The stamp, and beside it how the entry stands and what a press does now.
  const press = el('button', `${S}-press`)
  press.type = 'button'
  press.dataset['key'] = 'stamp'
  press.setAttribute('aria-describedby', `${serial}-status`)
  for (const part of ['knob', 'neck', 'collar', 'die']) {
    const piece = el('span', `${S}-${part}`)
    piece.setAttribute('aria-hidden', 'true')
    press.append(piece)
  }
  // The stamp artifact's own still, once the page is handed one (`face`).
  let face: HTMLImageElement | null = null
  const about = el('p', `${S}-about`)
  about.hidden = true
  const stands = el('p', `${S}-stands`)
  const status = el('p', `${S}-status`)
  status.id = `${serial}-status`
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.setAttribute('aria-atomic', 'true')
  const words = el('div', `${S}-words`)
  words.append(about, stands, status)
  const foot = el('div', `${S}-foot`)
  foot.append(words, press)

  // The card, turned down until the first press.
  const card = el('div', `${S}-card`)
  card.id = `${serial}-card`
  card.hidden = true
  card.setAttribute('role', 'group')
  card.setAttribute('aria-labelledby', `${serial}-title`)
  const fold = el('button', `${S}-fold`)
  fold.type = 'button'
  fold.dataset['key'] = 'stamp-fold'
  const title = el('h3', `${S}-title`)
  title.id = `${serial}-title`
  const reaches = el('ul', `${S}-reaches`)
  reaches.setAttribute('role', 'radiogroup')
  reaches.setAttribute('aria-labelledby', `${serial}-title`)
  const sentence = el('p', `${S}-sentence`)
  sentence.setAttribute('aria-live', 'polite')
  const others = el('p', `${S}-others`)
  const stays = el('p', `${S}-stays`)
  card.append(fold, title, reaches, sentence, others, stays)
  press.setAttribute('aria-controls', card.id)

  root.append(card, foot)

  on(press, 'click', () => {
    if (!view || press.getAttribute('aria-disabled') === 'true') return
    actions.stamp()
  })
  on(fold, 'click', () => { actions.fold(); press.focus({ preventScroll: true }) })
  // Leaning toward the pointer; nothing on a touch screen or where less motion was asked for.
  on(press, 'pointermove', event => {
    const pointer = event as PointerEvent
    if (pointer.pointerType === 'touch' || asks('(pointer: coarse)') || asks('(prefers-reduced-motion: reduce)')) return
    const box = press.getBoundingClientRect()
    if (!(box.width > 0) || !(box.height > 0)) return
    const clamp = (value: number): number => Math.max(-1, Math.min(1, value))
    const across = clamp(((pointer.clientX - box.left) / box.width) * 2 - 1)
    const down = clamp(((pointer.clientY - box.top) / box.height) * 2 - 1)
    press.style.setProperty('--tilt-y', `${(across * STAMP_PAGE_LEAN.across).toFixed(2)}deg`)
    press.style.setProperty('--tilt-x', `${(-down * STAMP_PAGE_LEAN.down).toFixed(2)}deg`)
  })
  on(press, 'pointerleave', () => { press.style.removeProperty('--tilt-x'); press.style.removeProperty('--tilt-y') })
  // Escape turns the card down and gives the focus back to the stamp; the page behind hears it only when the card is down.
  on(root, 'keydown', event => {
    const key = (event as KeyboardEvent).key
    if (key === 'Escape' && view && view.stage !== 'shut' && !event.defaultPrevented) {
      event.preventDefault()
      event.stopPropagation()
      actions.fold()
      press.focus({ preventScroll: true })
      return
    }
    // The arrow keys walk the reaches that can be chosen, as a group of radios does.
    const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0
    if (!step || !reaches.contains(event.target as Node)) return
    const tokens = [...reaches.querySelectorAll<HTMLElement>('[role="radio"]')]
    const at = tokens.indexOf(event.target as HTMLElement)
    if (at < 0) return
    event.preventDefault()
    const rtl = (root.closest('[dir]')?.getAttribute('dir') ?? doc.documentElement.dir) === 'rtl'
    const by = (key === 'ArrowRight' || key === 'ArrowLeft') && rtl ? -step : step
    tokens[(at + by + tokens.length) % tokens.length]?.focus()
  })

  /** A card turned up as a layer is held inside the window: moved along its line just enough, never off the screen. */
  const hold = (): void => {
    card.style.removeProperty('--shift')
    if (card.hidden || typeof card.getBoundingClientRect !== 'function') return
    const box = card.getBoundingClientRect()
    const room = doc.documentElement.clientWidth || (doc.defaultView?.innerWidth ?? 0)
    if (!(box.width > 0) || !(room > 0)) return
    const margin = 8
    const shift = box.left < margin ? margin - box.left : box.right > room - margin ? room - margin - box.right : 0
    if (shift) card.style.setProperty('--shift', `${Math.round(shift)}px`)
  }

  const sign = (): SVGSVGElement => {
    const svg = doc.createElementNS(SVG, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('class', `${S}-sign`)
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    for (const d of ALERT) {
      const path = doc.createElementNS(SVG, 'path')
      path.setAttribute('d', d)
      svg.append(path)
    }
    return svg
  }

  const drawTokens = (next: StampPageView, was: StampPageView | null): void => {
    for (const off of tokenOffs.splice(0)) off()
    const focused = doc.activeElement instanceof HTMLElement && reaches.contains(doc.activeElement) ? doc.activeElement.dataset['key'] ?? '' : ''
    const items = next.lines.map(line => {
      const item = el('li', `${S}-reach`)
      item.dataset['reach'] = line.key
      // Every token is the same tag; only the chosen one wears the lit eyelet, with its foil and its lift, so the
      // dot and the foil say one thing: never a lit dot on a reach that is not chosen.
      const token = makeTag(doc, { words: line.label, mark: line.chosen ? 'eyelet' : 'hole', cut: line.posted ? 'round' : 'cut' })
      token.dataset['key'] = `stamp-reach-${line.key}`
      token.setAttribute('role', 'radio')
      token.setAttribute('aria-checked', String(line.chosen))
      token.tabIndex = line.chosen || (!next.lines.some(one => one.chosen) && line === next.lines[0]) ? 0 : -1
      setTagChosen(token, line.chosen)
      if (!line.open) token.setAttribute('aria-disabled', 'true')
      // A token that cannot be chosen now is still pressed: the card then says why.
      token.addEventListener('click', () => { if (next.stage !== 'pressing') actions.choose(line.key) })
      tokenOffs.push(handleTag(token, () => line.open && next.stage !== 'pressing'))
      item.append(token)
      if (line.posted) {
        item.dataset['posted'] = ''
        // The wax lies where the entry is posted: the wax part's own mark. Pressed, it takes the post back.
        const seal = el('button', `${S}-seal`)
        seal.type = 'button'
        seal.dataset['key'] = `stamp-seal-${line.key}`
        seal.setAttribute('aria-label', next.take)
        seal.title = next.take
        if (next.stage === 'pressing' || next.takeable === false) seal.setAttribute('aria-disabled', 'true')
        seal.append(makeWaxArt({}, { spread: true, seed: line.key.length, doc }))
        if (!was?.lines.some(one => one.key === line.key && one.posted)) seal.dataset['fresh'] = ''
        seal.addEventListener('click', () => { if (seal.getAttribute('aria-disabled') !== 'true') actions.take() })
        item.append(seal)
      }
      return item
    })
    reaches.replaceChildren(...items)
    if (focused) reaches.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({ preventScroll: true })
  }

  return {
    element: root,
    update(next) {
      if (disposed) return
      const was = view
      view = next
      root.dataset['stage'] = next.stage
      press.setAttribute('aria-label', next.act)
      press.title = next.act
      press.setAttribute('aria-expanded', String(next.stage !== 'shut'))
      if (next.ready) press.removeAttribute('aria-disabled')
      else press.setAttribute('aria-disabled', 'true')
      about.textContent = next.about ?? ''
      about.hidden = !next.about
      stands.textContent = next.stands
      stands.hidden = !next.stands
      status.replaceChildren(...(next.status ? [...(next.alert ? [sign()] : []), el('span', '', next.status)] : []))
      status.classList.toggle('is-alert', next.alert && !!next.status)
      const opening = next.stage !== 'shut' && (!was || was.stage === 'shut')
      card.hidden = next.stage === 'shut'
      const still = asks('(prefers-reduced-motion: reduce)')
      // The card turned up on a page that scrolls: the card and the stamp under it are brought into sight, once
      // the card stands at its full size (after its turn, where it turns).
      const bring = (): void => {
        if (disposed) return
        if (options.float) { hold(); return }
        if (typeof root.scrollIntoView === 'function') root.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
      }
      if (opening && options.float) hold()
      if (opening && !still) {
        card.dataset['turning'] = ''
        card.addEventListener('animationend', () => { delete card.dataset['turning']; bring() }, { once: true })
      } else if (next.stage === 'shut') delete card.dataset['turning']
      fold.setAttribute('aria-label', next.fold)
      fold.title = next.fold
      title.textContent = next.title
      drawTokens(next, was)
      sentence.textContent = next.sentence
      sentence.hidden = !next.sentence
      others.textContent = next.others
      others.hidden = !next.others
      stays.textContent = next.stays
      stays.hidden = !next.stays
      if (opening && still) bring()
    },
    face(url) {
      if (disposed) return
      if (!url) {
        face?.remove()
        face = null
        delete root.dataset['face']
        return
      }
      if (face?.getAttribute('src') === url) return
      const picture = face ?? el('img', `${S}-face`)
      picture.alt = ''
      picture.draggable = false
      picture.setAttribute('aria-hidden', 'true')
      // A picture that cannot be shown gives the stamp back to its drawn stand-in.
      picture.onerror = () => { if (face === picture) { picture.remove(); face = null; delete root.dataset['face'] } }
      picture.src = url
      if (!face) press.append(picture)
      face = picture
      root.dataset['face'] = ''
    },
    focus() { if (!disposed) press.focus({ preventScroll: true }) },
    dispose() {
      if (disposed) return
      disposed = true
      for (const off of tokenOffs.splice(0)) off()
      for (const off of offs.splice(0)) off()
      root.remove()
    },
  }
}
