// revolucionstyle.com/decor/kit/picker-panel/answer-ruler.ts
//
// THE RULER UNDER AN ANSWER THAT COMES IN DEGREES (D-56): a cigar's line drawn
// in ink, with an ember on it to slide. What is burned lies behind it as ash,
// what is not is leaf still, and the stop it stands at is written under it by
// name. Moving it says so at once (`moving`), so whatever shows the answer
// follows the hand; letting go settles it (`settled`). A press that is taken
// away puts it back.
//
// It is a slider to whoever cannot see it: the arrows move it a stop at a
// time, Home and End to its ends, and it reads out the stop's name. It lies the
// other way where the words run the other way.
//
// Which answers have one, and their stops, is the caller's (choice-tuning.ts):
// nothing here knows an answer. Framework-free, registers nothing.

import { BURN_TINT, EASE, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TYPE_FAMILY, easeCss, focusRing, lookVar, rem } from '../../look/journal-look.js'
import { shade } from '../../look/surfaces.js'
import { veil } from '../parts/colour-mix.js'

/** One stop, as it is kept and as it is called. */
export interface RulerStop { readonly id: string; readonly label: string }

export interface AnswerRulerAsk {
  /** The surface it lies on: its sheet is given to it once. */
  readonly host: HTMLElement
  /** The answer it is of, in the reader's words. */
  readonly called: string
  /** The stops, from the least to the most. */
  readonly stops: readonly RulerStop[]
  /** Which of them it stands at. */
  readonly at: number
  /** It passes over a stop, not let go of yet. */
  moving(stop: RulerStop): void
  /** It was let go of at a stop, or put back where it stood. */
  settled(stop: RulerStop): void
}

export interface AnswerRuler {
  readonly node: HTMLElement
  /** Stand it at a stop, saying nothing. */
  stand(at: number): void
}

const C = 'hc-journal-ruler'

const NS = 'http://www.w3.org/2000/svg'
const drawn = (name: string, attributes: Record<string, string>): SVGElement => {
  const node = document.createElementNS(NS, name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  return node
}

/** The line, drawn once by hand: its upper and lower edge never quite even. */
const BODY = 'M3 9.4C38 7.2 74 8.6 112 7.4S190 7.8 226 7S280 7.6 297 9.2C299.4 11 299 14 296.6 15.6C268 17.2 232 16 194 16.9S120 15.8 82 16.8S28 16 3.4 15.2C.6 13.6.8 10.8 3 9.4Z'
/** Where the ash has set in rings. */
const RINGS = [14, 25, 39, 51, 66, 79, 95, 108, 124, 139, 153, 168, 181, 197, 211, 226, 240, 255, 268, 283]

function picture(part: 'leaf' | 'ash'): SVGElement {
  const svg = drawn('svg', { viewBox: '0 0 300 24', preserveAspectRatio: 'none', 'aria-hidden': 'true', class: `${C}-${part}` })
  svg.append(drawn('path', { d: BODY }))
  if (part === 'ash') {
    svg.append(drawn('path', { class: `${C}-rings`, d: RINGS.map((x, at) => `M${x} ${8.4 + (at % 3) * 0.3}Q${x + (at % 2 ? 1.6 : -1.2)} 12 ${x + 0.4} ${15.9 - (at % 2) * 0.4}`).join('') }))
  }
  return svg
}

export function answerRuler(ask: AnswerRulerAsk): AnswerRuler {
  const { stops } = ask
  rulerSheet(ask.host)
  const node = document.createElement('div')
  node.className = C
  const track = document.createElement('div')
  track.className = `${C}-track`
  track.tabIndex = 0
  track.setAttribute('role', 'slider')
  track.setAttribute('aria-label', ask.called)
  track.setAttribute('aria-valuemin', '1')
  track.setAttribute('aria-valuemax', String(stops.length))
  const line = document.createElement('div')
  line.className = `${C}-line`
  const ember = document.createElement('i')
  ember.className = `${C}-ember`
  const ticks = stops.map((_, at) => {
    const tick = document.createElement('s')
    tick.style.setProperty('--tick', String(stops.length > 1 ? at / (stops.length - 1) : 0))
    return tick
  })
  line.append(picture('leaf'), picture('ash'), ...ticks, ember)
  track.append(line)
  const name = document.createElement('div')
  name.className = `${C}-name`
  name.setAttribute('aria-hidden', 'true')
  node.append(track, name)

  let now = -1
  /** Where it was last let go of. */
  let set = Math.max(0, Math.min(stops.length - 1, ask.at))

  const show = (at: number, part = stops.length > 1 ? at / (stops.length - 1) : 0): void => {
    line.style.setProperty('--at', String(Math.round(part * 1000) / 1000))
    if (at === now) return
    now = at
    name.textContent = stops[at]!.label
    track.setAttribute('aria-valuenow', String(at + 1))
    track.setAttribute('aria-valuetext', stops[at]!.label)
  }
  show(set)

  /** How far along the line a point is, from where its words begin. */
  const partAt = (x: number): number => {
    const box = line.getBoundingClientRect()
    if (!box.width) return 0
    const part = Math.max(0, Math.min(1, (x - box.left) / box.width))
    return getComputedStyle(track).direction === 'rtl' ? 1 - part : part
  }
  const follow = (x: number): void => {
    const part = partAt(x), was = now
    show(Math.round(part * (stops.length - 1)), part)
    if (now !== was) ask.moving(stops[now]!)
  }
  const settle = (at: number): void => {
    set = at
    show(at)
    ask.settled(stops[at]!)
  }

  let finger: number | null = null
  track.addEventListener('pointerdown', event => {
    if (event.button !== 0 || finger !== null) return
    event.stopPropagation()
    finger = event.pointerId
    try { track.setPointerCapture?.(event.pointerId) } catch { /* it is followed while it is over the line */ }
    node.dataset['held'] = ''
    follow(event.clientX)
  })
  track.addEventListener('pointermove', event => {
    if (event.pointerId !== finger) return
    event.stopPropagation()
    follow(event.clientX)
  })
  const release = (event: PointerEvent, kept: boolean): void => {
    if (event.pointerId !== finger) return
    event.stopPropagation()
    finger = null
    delete node.dataset['held']
    // Taken away by a scroll: it stands where it stood, and whatever followed it is told so.
    if (kept) settle(now)
    else settle(set)
  }
  track.addEventListener('pointerup', event => release(event, true))
  track.addEventListener('pointercancel', event => release(event, false))
  node.addEventListener('click', event => event.stopPropagation())

  track.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const on = getComputedStyle(track).direction === 'rtl' ? -1 : 1
    const by = ({ ArrowRight: on, ArrowLeft: -on, ArrowUp: 1, ArrowDown: -1, PageUp: 1, PageDown: -1 } as Record<string, number>)[event.key]
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? stops.length - 1 : by === undefined ? -1 : Math.max(0, Math.min(stops.length - 1, now + by))
    if (to < 0) return
    event.preventDefault()
    event.stopPropagation()
    if (to !== now) settle(to)
  })

  return { node, stand: at => { if (stops[at]) { set = at; show(at) } } }
}

// ── how it looks ──────────────────────────────────────────────────────

const R = `.${C}`
const { leaf } = MATERIAL_TINT
const { ash, ember } = BURN_TINT
const v = lookVar
/** The ember's own size: what is seen of it; the finger's room is the track's. */
const EMBER = 1.625
const eased = `${MOTION.settle}ms ${easeCss(EASE.arrive)}`

export const ANSWER_RULER_CSS = `
${R}{display:block;box-sizing:border-box;width:100%;padding:0 ${rem(SPACE.sm)} ${rem(SPACE.sm)}}
${R}-track{position:relative;box-sizing:border-box;height:3.25rem;padding:0 ${rem(EMBER / 2 + 0.125)};border-radius:${RADIUS.floating};cursor:grab;touch-action:pan-y;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
${R}[data-held] ${R}-track{cursor:grabbing}
${R}-track:focus{outline:none}
${R}-track:focus-visible{${focusRing(LOOK)};outline-offset:-.125rem}
${R}-line{--at:0;position:relative;height:100%}
${R}-line svg{position:absolute;inset-inline:0;top:50%;width:100%;height:1.25rem;margin-top:-.625rem;overflow:visible;pointer-events:none}
[dir="rtl"] ${R}-line svg{transform:scaleX(-1)}
${R}-leaf path{fill:${leaf['colorado']};stroke:${leaf['maduro']};stroke-width:1.1;vector-effect:non-scaling-stroke}
${R}-ash{clip-path:inset(-20% calc(100% - var(--at)*100%) -20% -2%)}
${R}-ash path{fill:${ash.pale};stroke:${ash.char};stroke-width:1.1;vector-effect:non-scaling-stroke}
${R}-ash ${R}-rings{fill:none;stroke:${ash.mid};stroke-width:.9}
${R}-line s{position:absolute;top:calc(50% + .75rem);inset-inline-start:calc(var(--tick)*100%);width:.125rem;height:.4375rem;margin-inline-start:-.0625rem;border-radius:1px;background:${v('inkQuiet')};transform:rotate(5deg);pointer-events:none}
${R}-line s:nth-of-type(even){transform:rotate(-6deg);height:.5rem}
${R}-ember{position:absolute;top:50%;inset-inline-start:calc(var(--at)*100%);width:${rem(EMBER)};height:${rem(EMBER)};margin-top:${rem(-EMBER / 2)};margin-inline-start:${rem(-EMBER / 2)};border-radius:47% 53% 50% 50%/52% 48% 54% 46%;background:radial-gradient(circle at 42% 38%,${ember.hot} 0 12%,${ember.glow} 36%,${ember.deep} 64%,${leaf['maduro']} 96%);box-shadow:0 0 .875rem .1875rem ${veil(ember.glow, 50)},${rem(0.0625)} .125rem .25rem ${shade(0.4)};pointer-events:none}
${R}-name{margin:0;min-height:1.35em;font:italic 400 1.3125rem/1.35 ${TYPE_FAMILY.hand};letter-spacing:.03em;color:${v('nameRed')};text-align:center;overflow-wrap:anywhere;text-wrap:balance}
@media (hover:hover){${R}-track:hover ${R}-ember{box-shadow:0 0 1.125rem .3125rem ${veil(ember.glow, 60)},${rem(0.0625)} .125rem .25rem ${shade(0.4)}}}
@media (prefers-reduced-motion:no-preference){
${R}:not([data-held]) ${R}-ember{transition:inset-inline-start ${eased}}
${R}:not([data-held]) ${R}-ash{transition:clip-path ${eased}}
${R}{animation:hc-journal-ruler-in ${eased} backwards}
}
@keyframes hc-journal-ruler-in{from{opacity:0;transform:translateY(-.375rem)}}
@media (forced-colors:active){${R}-ember{background:Highlight;forced-color-adjust:none}${R}-line svg path{stroke:CanvasText}}
`

function rulerSheet(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="ruler"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'ruler'
  style.textContent = ANSWER_RULER_CSS
  host.appendChild(style)
}
