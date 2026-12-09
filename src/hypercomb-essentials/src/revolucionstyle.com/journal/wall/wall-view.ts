// revolucionstyle.com/journal/wall/wall-view.ts
//
// THE WALL, DRAWN (W1-10). A table of entries you can lift and turn over, not
// a grid (documentation/journal-art-direction.md, section 1: rich interaction,
// not work UX). Each smoke is a card of paper lying loose on the table, a
// little turned, with a soft shadow under it, gathered under the cigar it was
// (wall-read.ts `wallGroups`), whose name is a paper label set on the table.
// Until the artifacts give stills, a card's face carries its words; a card is
// never live 3D.
//
//   - Under the pointer a card rises, its shadow lengthens and it tilts toward
//     the pointer; let go, it settles back where it lay.
//   - Pressed (a click, a tap, Enter or Space) it turns over. Its back says
//     where it came from, and, on a row of a pool this reader opened, offers
//     to hide it from the pool's readers, saying in visible words what that
//     does. Escape or "Turn back" turns it face up again. One card is turned
//     at a time.
//   - The table is left by Escape or by a quiet "Close" mark; sources are
//     chosen through a quiet "Choose sources" mark, never a row of chips.
//   - A Hide just done can be taken back ("Undo"); a source that did not
//     answer is named, with "Try again"; an empty table is one blank card
//     inviting the first entry, with one press to write it.
//   - Reduced motion: nothing travels or tilts; a card turning over is a
//     cross-fade, and a lift is its shadow alone.
//
// And as everywhere in the journal: a count is said only above zero; nothing is
// cut silently (a long name wraps); focus is always visible and never lost (a
// redraw puts it back where it was, or on the nearest thing that is still
// there); anything pressed is at least 2.75rem each way; every colour, size,
// space and time is a role of the look (decor/look/journal-look.ts); every
// word is a key under `journal.wall.`.
//
// Framework-free and pure DOM: it owns its own listeners and nothing else. It
// reads nothing and registers nothing; wall-mount.ts hands it what to show.

import {
  EASE,
  MOTION,
  RADIUS,
  SPACE,
  TOUCH_MIN_REM,
  easeCss,
  elevation,
  focusRing,
  focusRingCased,
  fontOf,
  lookVar,
  lookVars,
  rem,
} from '../../decor/look/journal-look.js'
import { journalWord } from '../words/journal-words.js'
import type { WallCard, WallGroup } from './wall-read.js'

export const JOURNAL_WALL_STYLE_ID = 'hc-journal-wall-style'
const ROOT = 'hc-journal-wall'

/** What the wall shows. */
export interface WallViewState {
  readonly groups: readonly WallGroup[]
  /** True while a source is still being read, or the sources are not yet known. */
  readonly loading: boolean
  /** No domain is on and no pool was opened for posts: the invitation says how to get some. */
  readonly unsourced: boolean
  /** The cards a Hide is running for, by signature. */
  readonly hiding?: ReadonlySet<string>
  /** One sentence after an act, '' for none. */
  readonly said?: string
  /** The sources that did not answer, as zones. */
  readonly unreached?: readonly string[]
  /** The read failed as a whole. */
  readonly failed?: boolean
  /** The last Hide can be taken back. */
  readonly undoable?: boolean
}

export interface WallViewActions {
  close(): void
  /** Hide a row of a pool this device opened. Offered only on such a row. */
  hide?(card: WallCard): void
  /** Take the last Hide back. */
  undo?(): void
  /** Read every source again. */
  retry?(): void
  /** Put the domain shelf up, to choose sources. */
  sources?(): void
  /** Begin an entry: the empty table's invitation. */
  write?(): void
}

export interface WallViewHandle {
  readonly element: HTMLElement
  update(state: WallViewState): void
  dispose(): void
}

type Say = (key: string, params?: Record<string, string | number>) => string

/** The words a participant types, named in the invitation as they are typed: never translated. */
export const WALL_WORDS = Object.freeze({ new: 'journal new', follow: 'follow <domain>', posts: 'journal posts' })

/** A count in words, or '' when there is none to say. Never "0 entries". */
export function wallCountWords(say: Say, key: string, count: number): string {
  return Number.isFinite(count) && count > 0 ? say(key, { count }) : ''
}

/** Who a card is by, in one line: the profile name, else the name a poster typed (said as typed), else where it came from. */
export function wallWriterWords(say: Say, card: WallCard): string {
  const writer = card.writer
  if (writer.name) return say('journal.wall.card.by', { name: writer.name })
  if (writer.typed) return say('journal.wall.card.typed', { name: writer.typed })
  const host = card.hosts[0] ?? writer.host
  return writer.domain ? say('journal.wall.card.from', { host }) : say('journal.wall.card.someone', { host })
}

/** How a card lies on the table: a small turn and a small nudge, the same for every reader of the same row. */
export function wallLie(sig: string): { turn: number; nudge: number } {
  const at = (from: number): number => {
    const value = parseInt(String(sig ?? '').slice(from, from + 4), 16)
    return Number.isFinite(value) ? value / 0xffff * 2 - 1 : 0
  }
  return { turn: Math.round(at(0) * 240) / 100, nudge: Math.round(at(4) * 50) / 100 }
}

const lang = (): string | undefined => (typeof document !== 'undefined' && document.documentElement.lang) || undefined

const dateOf = (seconds: number | undefined): string => {
  if (!Number.isSafeInteger(seconds) || (seconds as number) <= 0) return ''
  try {
    return new Intl.DateTimeFormat(lang(), { dateStyle: 'medium' }).format(new Date((seconds as number) * 1000))
  } catch { return '' }
}

/** Several hosts in one phrase, as the language joins a list. */
const listOf = (items: readonly string[]): string => {
  try { return new Intl.ListFormat(lang(), { style: 'long', type: 'conjunction' }).format(items) } catch { return items.join(', ') }
}

const reducedMotion = (): boolean => {
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true } catch { return false }
}

const TILT_DEG = 7
const PRESS = `font:${fontOf('control')};min-width:${rem(TOUCH_MIN_REM)};min-height:${rem(TOUCH_MIN_REM)};cursor:pointer;`
const STATE = `${MOTION.state}ms ${easeCss(EASE.arrive)}`

const STYLE = `
.${ROOT}{position:absolute;inset:0;overflow:auto;box-sizing:border-box;
  background:radial-gradient(120% 90% at 12% 0%,${lookVar('groundLit')} 0%,${lookVar('ground')} 55%,${lookVar('groundFar')} 100%);
  color:${lookVar('inkPlain')};font:${fontOf('body')};
  padding:${rem(SPACE.xl)} ${rem(SPACE.xl)} ${rem(SPACE.xxxl)};--sway:1;}
.${ROOT} *{box-sizing:border-box;}
.${ROOT}:focus-visible{${focusRing()};outline-offset:${rem(-SPACE.xs)};}
.${ROOT}-head{display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.sm)} ${rem(SPACE.lg)};max-width:76rem;margin:0 auto ${rem(SPACE.lg)};}
.${ROOT}-heading{flex:1 1 18rem;min-width:0;}
.${ROOT}-title{margin:0;font:${fontOf('header')};color:${lookVar('inkLoud')};overflow-wrap:anywhere;}
.${ROOT}-lead{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('caption')};color:${lookVar('inkQuiet')};}
.${ROOT}-total{margin:${rem(SPACE.sm)} 0 0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${lookVar('inkQuiet')};}
.${ROOT}-total:empty{display:none;}
.${ROOT}-marks{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)};margin-inline-start:auto;}
.${ROOT}-mark{${PRESS}padding:0 ${rem(SPACE.sm)};background:transparent;border:0;border-radius:${RADIUS.control};
  color:${lookVar('inkQuiet')};text-decoration:underline;text-decoration-color:transparent;text-underline-offset:${rem(SPACE.xs)};
  transition:color ${STATE},text-decoration-color ${STATE};}
.${ROOT}-mark:hover{color:${lookVar('inkLoud')};text-decoration-color:currentColor;}
.${ROOT}-mark:focus-visible{${focusRingCased()};}
.${ROOT}-notice{max-width:76rem;margin:0 auto ${rem(SPACE.lg)};display:flex;flex-direction:column;gap:${rem(SPACE.xs)};}
.${ROOT}-notice-row{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)} ${rem(SPACE.md)};}
.${ROOT}-notice-row[hidden]{display:none;}
.${ROOT}-said{margin:0;font:${fontOf('control')};color:${lookVar('inkLoud')};}
.${ROOT}-said:focus-visible{${focusRingCased()};}
.${ROOT}-trouble{margin:0;font:${fontOf('control')};color:${lookVar('alert')};display:flex;align-items:center;gap:${rem(SPACE.sm)};}
.${ROOT}-trouble-icon{flex:none;display:inline-grid;place-items:center;width:${rem(1.375)};height:${rem(1.375)};
  border:${rem(0.125)} solid currentColor;border-radius:${RADIUS.round};font:${fontOf('label')};}
.${ROOT}-press{${PRESS}padding:0 ${rem(SPACE.md)};border-radius:${RADIUS.control};
  background:${lookVar('plate')};color:${lookVar('inkLoud')};border:${rem(0.125)} solid ${lookVar('gilt')};box-shadow:${elevation('contact')};
  transition:background-color ${STATE},box-shadow ${STATE};}
.${ROOT}-press:hover{background:${lookVar('sunk')};}
.${ROOT}-press:active{box-shadow:none;}
.${ROOT}-press[aria-disabled="true"]{cursor:progress;color:${lookVar('inkQuiet')};}
.${ROOT}-press:focus-visible{${focusRingCased()};}
.${ROOT}-primary{${PRESS}padding:0 ${rem(SPACE.lg)};border:0;border-radius:${RADIUS.control};
  background:${lookVar('accentFill')};color:${lookVar('accentInk')};box-shadow:${elevation('rest')};
  transition:box-shadow ${STATE},transform ${MOTION.settle}ms ${easeCss(EASE.arrive)};}
.${ROOT}-primary:hover{box-shadow:${elevation('lifted')};transform:translateY(${rem(-0.125)});}
.${ROOT}-primary:active{box-shadow:${elevation('contact')};transform:none;}
.${ROOT}-primary:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${ROOT}-loading{margin:${rem(SPACE.lg)} auto 0;max-width:76rem;font:${fontOf('caption')};color:${lookVar('inkQuiet')};}
.${ROOT}-loading:empty{display:none;}
.${ROOT}-groups{max-width:76rem;margin:0 auto;display:flex;flex-direction:column;gap:${rem(SPACE.xxxl)};}
.${ROOT}-group-head{margin:0 0 ${rem(SPACE.xl)};}
.${ROOT}-tag{display:inline-flex;flex-direction:column;gap:${rem(SPACE.xs)};max-width:100%;
  padding:${rem(SPACE.md)} ${rem(SPACE.xl)};background:${lookVar('plate')};border-radius:${RADIUS.card};
  box-shadow:inset 0 0 0 ${rem(SPACE.xs)} ${lookVar('plate')},inset 0 0 0 ${rem(SPACE.xs + SPACE.hair)} ${lookVar('hairline')},${elevation('contact')};
  transform:rotate(calc(-0.6deg * var(--sway)));}
.${ROOT}-group-name{margin:0;font:${fontOf('title')};color:${lookVar('inkLoud')};overflow-wrap:anywhere;}
.${ROOT}-group-name[data-unnamed]{font-style:italic;color:${lookVar('inkPlain')};}
.${ROOT}-group-name[data-folded]{text-transform:capitalize;}
.${ROOT}-counts{margin:0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${lookVar('inkQuiet')};}
.${ROOT}-spread{list-style:none;margin:0;padding:${rem(SPACE.sm)} 0 0;display:flex;flex-wrap:wrap;align-items:flex-start;gap:${rem(SPACE.xxl)} ${rem(SPACE.xl)};}
.${ROOT}-place{flex:0 1 16rem;min-width:0;max-width:100%;perspective:60rem;}
.${ROOT}-card{position:relative;transform-style:preserve-3d;
  transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));
  transition:transform ${MOTION.settle}ms ${easeCss(EASE.arrive)};}
.${ROOT}-card:hover,.${ROOT}-card:focus-within{
  transform:translateY(calc(var(--nudge,0rem) - ${rem(0.375)})) rotate(0deg) rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));
  transition-duration:${MOTION.state}ms;}
.${ROOT}-leaf{display:grid;transform-style:preserve-3d;transition:transform ${MOTION.depth}ms ${easeCss(EASE.camera)};}
.${ROOT}-card.is-turned .${ROOT}-leaf{transform:rotateY(180deg);}
.${ROOT}-face{grid-area:1/1;position:relative;display:flex;flex-direction:column;min-height:11rem;
  backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:${RADIUS.card};
  background:${lookVar('plate')};box-shadow:${elevation('rest')};transition:box-shadow ${STATE},opacity ${STATE};}
.${ROOT}-card:hover .${ROOT}-face,.${ROOT}-card:focus-within .${ROOT}-face{box-shadow:${elevation('lifted')};}
.${ROOT}-card:active .${ROOT}-face{box-shadow:${elevation('contact')};}
.${ROOT}-card:not(.is-turned) .${ROOT}-back,.${ROOT}-card.is-turned .${ROOT}-front{pointer-events:none;}
.${ROOT}-front::after{content:'';position:absolute;inset-inline-end:0;bottom:0;width:${rem(1.375)};height:${rem(1.375)};pointer-events:none;
  border-start-start-radius:${RADIUS.card};background:linear-gradient(315deg,${lookVar('ground')} 50%,${lookVar('sunk')} 50%);}
.${ROOT}-front:dir(rtl)::after{background:linear-gradient(45deg,${lookVar('ground')} 50%,${lookVar('sunk')} 50%);}
.${ROOT}-turn{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};flex:1;width:100%;min-height:11rem;margin:0;
  padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xl)};text-align:start;background:transparent;border:0;border-radius:${RADIUS.card};
  color:inherit;font:inherit;cursor:pointer;}
.${ROOT}-turn:focus-visible{${focusRingCased(undefined, elevation('lifted'))};}
.${ROOT}-card-name{display:block;font:${fontOf('lead')};font-weight:600;color:${lookVar('inkLoud')};overflow-wrap:anywhere;}
.${ROOT}-card-rule{display:block;height:0;margin:${rem(SPACE.xs)} 0;border-top:${rem(SPACE.hair)} solid ${lookVar('hairline')};width:3rem;}
.${ROOT}-card-by{display:block;font:${fontOf('body')};color:${lookVar('inkPlain')};overflow-wrap:anywhere;}
.${ROOT}-card-when{display:block;font:${fontOf('caption')};color:${lookVar('inkQuiet')};}
.${ROOT}-card-when:empty{display:none;}
.${ROOT}-card-hint{display:block;margin-top:auto;padding-top:${rem(SPACE.sm)};font:${fontOf('caption')};color:${lookVar('inkQuiet')};
  opacity:0;transition:opacity ${STATE};}
.${ROOT}-card:hover .${ROOT}-card-hint,.${ROOT}-turn:focus-visible .${ROOT}-card-hint{opacity:1;}
@media (hover:none){.${ROOT}-card-hint{opacity:1;}}
.${ROOT}-back{transform:rotateY(180deg);background:${lookVar('sunk')};padding:${rem(SPACE.lg)};gap:${rem(SPACE.sm)};}
.${ROOT}-back-name{margin:0;font:${fontOf('caption')};color:${lookVar('inkQuiet')};overflow-wrap:anywhere;}
.${ROOT}-back-where{margin:0;font:${fontOf('body')};color:${lookVar('inkPlain')};overflow-wrap:anywhere;}
.${ROOT}-back-note{margin:0;font:${fontOf('caption')};color:${lookVar('inkPlain')};overflow-wrap:anywhere;}
.${ROOT}-back-acts{margin-top:auto;padding-top:${rem(SPACE.sm)};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:${rem(SPACE.xs)};}
.${ROOT}-note{max-width:34rem;margin:${rem(SPACE.xxl)} auto 0;padding:${rem(SPACE.xl)};text-align:center;
  background:${lookVar('plate')};border-radius:${RADIUS.card};box-shadow:${elevation('rest')};transform:rotate(calc(-0.8deg * var(--sway)));}
.${ROOT}-note-title{margin:0 0 ${rem(SPACE.sm)};font:${fontOf('title')};color:${lookVar('inkLoud')};}
.${ROOT}-note-body{margin:0;font:${fontOf('lead')};color:${lookVar('inkPlain')};}
.${ROOT}-note-act{margin:${rem(SPACE.xl)} 0 0;}
@media (max-width:30rem){
  .${ROOT}{padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxl)};--sway:0.5;}
  .${ROOT}-title{font:${fontOf('title')};}
  .${ROOT}-place{flex-basis:100%;}
  .${ROOT}-face,.${ROOT}-turn{min-height:8rem;}
}
@media (prefers-reduced-motion:reduce){
  .${ROOT}-card,.${ROOT}-card:hover,.${ROOT}-card:focus-within{
    transform:translateY(var(--nudge,0rem)) rotate(calc(var(--turn,0deg) * var(--sway)));transition:none;}
  .${ROOT}-leaf,.${ROOT}-card.is-turned .${ROOT}-leaf,.${ROOT}-back{transform:none;transition:none;}
  .${ROOT}-back{opacity:0;}
  .${ROOT}-card.is-turned .${ROOT}-front{opacity:0;}
  .${ROOT}-card.is-turned .${ROOT}-back{opacity:1;}
  .${ROOT}-primary,.${ROOT}-primary:hover{transform:none;}
}
`

/** Put the wall's sheet in the document once. */
export function ensureWallStyle(doc: Document = document): void {
  if (doc.getElementById(JOURNAL_WALL_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = JOURNAL_WALL_STYLE_ID
  style.textContent = STYLE
  doc.head.appendChild(style)
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const button = (className: string, text: string, part: string): HTMLButtonElement => {
  const node = make('button', className, text)
  node.type = 'button'
  node.dataset['part'] = part
  return node
}

/** Where focus was before a redraw: on a card (which part of it), or on one of the table's own controls. */
interface Held { readonly sig?: string; readonly part: string; readonly order: readonly string[] }

let described = 0

/**
 * The wall as an element. `update` draws it again from what it is handed;
 * `dispose` takes its listeners off. Escape, or the close mark, asks to close.
 */
export function journalWall(actions: WallViewActions, say: Say = journalWord): WallViewHandle {
  ensureWallStyle()
  const root = make('section', ROOT)
  root.setAttribute('style', `${lookVars()};font-size:1rem;`)
  root.setAttribute('aria-label', say('journal.wall.label'))
  root.setAttribute('data-consumes-wheel', '')
  root.tabIndex = -1

  const head = make('header', `${ROOT}-head`)
  const heading = make('div', `${ROOT}-heading`)
  const title = make('h1', `${ROOT}-title`, say('journal.wall.title'))
  const lead = make('p', `${ROOT}-lead`, say('journal.wall.lead'))
  const total = make('p', `${ROOT}-total`)
  heading.append(title, lead, total)
  const marks = make('div', `${ROOT}-marks`)
  if (actions.sources) {
    const sources = button(`${ROOT}-mark ${ROOT}-sources`, say('journal.wall.sources'), 'sources')
    sources.addEventListener('click', () => actions.sources?.())
    marks.append(sources)
  }
  const close = button(`${ROOT}-mark ${ROOT}-close`, say('journal.wall.close'), 'close')
  close.addEventListener('click', () => actions.close())
  marks.append(close)
  head.append(heading, marks)

  // The table's notices: what an act did (and Undo), and what did not answer (and Try again).
  const notice = make('div', `${ROOT}-notice`)
  const saidRow = make('div', `${ROOT}-notice-row`)
  const said = make('p', `${ROOT}-said`)
  said.setAttribute('role', 'status')
  said.tabIndex = -1
  said.dataset['part'] = 'said'
  const undo = button(`${ROOT}-press ${ROOT}-undo`, say('journal.wall.hide.undo'), 'undo')
  undo.addEventListener('click', () => actions.undo?.())
  saidRow.append(said, undo)
  const troubleRow = make('div', `${ROOT}-notice-row`)
  const trouble = make('p', `${ROOT}-trouble`)
  trouble.setAttribute('role', 'alert')
  const icon = make('span', `${ROOT}-trouble-icon`, '!')
  icon.setAttribute('aria-hidden', 'true')
  const troubleText = make('span', `${ROOT}-trouble-text`)
  trouble.append(icon, troubleText)
  const retry = button(`${ROOT}-press ${ROOT}-retry`, say('journal.wall.error.retry'), 'retry')
  retry.addEventListener('click', () => actions.retry?.())
  troubleRow.append(trouble, retry)
  notice.append(saidRow, troubleRow)

  const loading = make('p', `${ROOT}-loading`)
  loading.setAttribute('aria-live', 'polite')
  const body = make('div', `${ROOT}-body`)
  root.append(head, notice, loading, body)

  /** The card a reader has turned over, by signature: one at a time, kept across redraws. */
  let turned: string | null = null
  let hiding: ReadonlySet<string> = new Set<string>()

  const cardOf = (sig: string): HTMLElement | null => {
    for (const one of body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)) if (one.dataset['sig'] === sig) return one
    return null
  }
  const partOf = (scope: ParentNode, part: string): HTMLElement | null => scope.querySelector<HTMLElement>(`[data-part="${part}"]`)

  /** Lay a card face up or face down. The face that cannot be seen cannot be reached. */
  const lay = (card: HTMLElement, over: boolean): void => {
    card.classList.toggle('is-turned', over)
    const front = card.querySelector<HTMLElement>(`.${ROOT}-front`)
    const back = card.querySelector<HTMLElement>(`.${ROOT}-back`)
    front?.toggleAttribute('inert', over)
    front?.setAttribute('aria-hidden', over ? 'true' : 'false')
    back?.toggleAttribute('inert', !over)
    back?.setAttribute('aria-hidden', over ? 'false' : 'true')
  }

  /** Turn a card over (or back), the one turned before laid face up again; focus follows to the face now up. */
  const turn = (sig: string, over: boolean): void => {
    if (over && turned && turned !== sig) {
      const before = cardOf(turned)
      if (before) lay(before, false)
    }
    if (over) turned = sig
    else if (turned === sig) turned = null
    const card = cardOf(sig)
    if (!card) return
    lay(card, over)
    const target = over ? partOf(card, 'hide') ?? partOf(card, 'turn-back') : partOf(card, 'front')
    target?.focus()
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    actions.close()
  }
  root.addEventListener('keydown', onKey)

  const card = (row: WallCard): HTMLLIElement => {
    const place = make('li', `${ROOT}-place`)
    const lie = wallLie(row.sig)
    const item = make('div', `${ROOT}-card`)
    item.dataset['sig'] = row.sig
    item.style.setProperty('--turn', `${lie.turn}deg`)
    item.style.setProperty('--nudge', `${lie.nudge}rem`)
    const leaf = make('div', `${ROOT}-leaf`)

    // The face: the whole of it is the press that turns the card over.
    const front = make('div', `${ROOT}-face ${ROOT}-front`)
    const press = button(`${ROOT}-turn`, '', 'front')
    press.append(
      make('span', `${ROOT}-card-name`, row.name),
      make('span', `${ROOT}-card-rule`),
      make('span', `${ROOT}-card-by`, wallWriterWords(say, row)),
      make('span', `${ROOT}-card-when`, dateOf(row.when)),
      make('span', `${ROOT}-card-hint`, say('journal.wall.card.turn')),
    )
    press.querySelector(`.${ROOT}-card-rule`)?.setAttribute('aria-hidden', 'true')
    press.addEventListener('click', () => turn(row.sig, true))
    front.append(press)

    // The back: where it came from, and on a row of the reader's own pool, Hide with what it does.
    const back = make('div', `${ROOT}-face ${ROOT}-back`)
    back.setAttribute('role', 'group')
    back.setAttribute('aria-label', row.name)
    back.append(
      make('p', `${ROOT}-back-name`, row.name),
      make('p', `${ROOT}-back-where`, say('journal.wall.card.where', { hosts: listOf(row.hosts.length ? row.hosts : [row.writer.host]) })),
    )
    const acts = make('div', `${ROOT}-back-acts`)
    if (row.posted && actions.hide) {
      const noteId = `${ROOT}-note-${++described}`
      const note = make('p', `${ROOT}-back-note`, say('journal.wall.card.hide-note', { page: row.hosts[0] ?? row.posted.page }))
      note.id = noteId
      back.append(note)
      const busy = hiding.has(row.sig)
      const hide = button(`${ROOT}-press ${ROOT}-hide`, say(busy ? 'journal.wall.card.hiding' : 'journal.wall.card.hide'), 'hide')
      hide.setAttribute('aria-describedby', noteId)
      // Busy, it keeps its focus: marked, not disabled, and a second press does nothing.
      if (busy) hide.setAttribute('aria-disabled', 'true')
      hide.addEventListener('click', () => { if (!hiding.has(row.sig)) actions.hide?.(row) })
      acts.append(hide)
    }
    const turnBack = button(`${ROOT}-mark ${ROOT}-turn-back`, say('journal.wall.card.turn-back'), 'turn-back')
    turnBack.addEventListener('click', () => turn(row.sig, false))
    acts.append(turnBack)
    back.append(acts)

    leaf.append(front, back)
    item.append(leaf)
    lay(item, turned === row.sig)

    // Escape on a turned card turns it back; the table is left only from a card face up.
    item.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !item.classList.contains('is-turned')) return
      event.preventDefault()
      event.stopPropagation()
      turn(row.sig, false)
    })
    // Under the pointer it tilts toward it; let go, it settles. Never with reduced motion, never for a finger.
    item.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || reducedMotion()) return
      const box = item.getBoundingClientRect()
      if (!box.width || !box.height) return
      const x = (event.clientX - box.left) / box.width - 0.5
      const y = (event.clientY - box.top) / box.height - 0.5
      item.style.setProperty('--tilt-x', `${(-y * TILT_DEG).toFixed(2)}deg`)
      item.style.setProperty('--tilt-y', `${(x * TILT_DEG).toFixed(2)}deg`)
    })
    item.addEventListener('pointerleave', () => {
      item.style.removeProperty('--tilt-x')
      item.style.removeProperty('--tilt-y')
    })

    place.append(item)
    return place
  }

  const group = (one: WallGroup): HTMLElement => {
    const section = make('section', `${ROOT}-group`)
    const top = make('header', `${ROOT}-group-head`)
    const tag = make('div', `${ROOT}-tag`)
    const name = make('h2', `${ROOT}-group-name`, one.cigar ? one.label || say('journal.wall.group.unspelled') : say('journal.wall.group.unnamed'))
    if (!one.cigar) name.dataset['unnamed'] = ''
    // A label all in lowercase is set in capitals for the eye; the words themselves are untouched.
    else if (one.folded && one.label) name.dataset['folded'] = ''
    tag.append(name)
    const counts = [
      wallCountWords(say, 'journal.wall.count.entries', one.cards.length),
      wallCountWords(say, 'journal.wall.count.writers', one.writers),
    ].filter(Boolean).join(' · ')
    if (counts) tag.append(make('p', `${ROOT}-counts`, counts))
    top.append(tag)
    const spread = make('ul', `${ROOT}-spread`)
    for (const row of one.cards) spread.append(card(row))
    section.append(top, spread)
    return section
  }

  const note = (heading: string, text: string): HTMLElement => {
    const box = make('div', `${ROOT}-note`)
    box.append(make('h2', `${ROOT}-note-title`, heading), make('p', `${ROOT}-note-body`, text))
    if (actions.write) {
      const act = make('p', `${ROOT}-note-act`)
      const write = button(`${ROOT}-primary ${ROOT}-write`, say('journal.wall.empty.write'), 'write')
      write.addEventListener('click', () => actions.write?.())
      act.append(write)
      box.append(act)
    }
    return box
  }

  /** Where focus is now, so a redraw can put it back. */
  const held = (): Held | null => {
    const active = document.activeElement as HTMLElement | null
    if (!active || active === root || !root.contains(active)) return null
    const order = [...body.querySelectorAll<HTMLElement>(`.${ROOT}-card`)].map(one => one.dataset['sig'] ?? '')
    const sig = active.closest<HTMLElement>(`.${ROOT}-card`)?.dataset['sig']
    return { ...(sig ? { sig } : {}), part: active.dataset['part'] ?? '', order }
  }

  /** Can this take focus now? Shown, not inert, not hidden. */
  const reachable = (node: HTMLElement | null): node is HTMLElement =>
    !!node && node.isConnected && !node.closest('[inert]') && !node.closest('[hidden]')

  /**
   * Put focus back after a redraw: on the same part of the same card; else that
   * card's face that is up; else the next card that is still there, else the
   * one before; else the line that says what happened; else the table itself,
   * so Escape still reaches it and a keyboard reader is never stranded.
   */
  const restore = (was: Held | null): void => {
    if (!was) return
    const active = document.activeElement as HTMLElement | null
    if (active && active !== root && root.contains(active) && reachable(active)) return
    const tryFocus = (node: HTMLElement | null): boolean => {
      if (!reachable(node)) return false
      node.focus()
      return document.activeElement === node
    }
    if (was.sig) {
      const card = cardOf(was.sig)
      if (card) {
        const up = card.classList.contains('is-turned') ? partOf(card, 'hide') ?? partOf(card, 'turn-back') : partOf(card, 'front')
        if (tryFocus(partOf(card, was.part)) || tryFocus(up)) return
      } else {
        const at = was.order.indexOf(was.sig)
        const after = was.order.slice(at + 1)
        const before = was.order.slice(0, Math.max(0, at)).reverse()
        for (const sig of [...after, ...before]) {
          const other = cardOf(sig)
          if (other && tryFocus(partOf(other, 'front'))) return
        }
      }
    } else if (was.part && tryFocus(partOf(root, was.part))) return
    if (said.textContent && tryFocus(said)) return
    root.focus()
  }

  const update = (state: WallViewState): void => {
    const groups = state.groups ?? []
    hiding = state.hiding ?? new Set<string>()
    const count = groups.reduce((sum, one) => sum + one.cards.length, 0)
    const was = held()

    total.textContent = wallCountWords(say, 'journal.wall.count.entries', count)
    said.textContent = state.said ?? ''
    undo.hidden = !(state.undoable && actions.undo)
    saidRow.hidden = !said.textContent && undo.hidden
    const unreached = state.unreached ?? []
    troubleText.textContent = state.failed
      ? say('journal.wall.error.failed')
      : unreached.length ? say('journal.wall.error.unreached', { hosts: listOf(unreached) }) : ''
    troubleRow.hidden = !troubleText.textContent
    retry.hidden = !actions.retry
    loading.textContent = state.loading ? say('journal.wall.loading') : ''
    root.setAttribute('aria-busy', state.loading ? 'true' : 'false')

    const shown = new Set(groups.flatMap(one => one.cards.map(row => row.sig)))
    if (turned && !shown.has(turned)) turned = null
    body.replaceChildren()
    if (count > 0) {
      const list = make('div', `${ROOT}-groups`)
      for (const one of groups) if (one.cards.length) list.append(group(one))
      body.append(list)
    } else if (!state.loading && !state.failed && !unreached.length) {
      // Empty only when every source answered: then the table invites the first entry.
      body.append(note(
        say('journal.wall.empty.title'),
        state.unsourced ? say('journal.wall.empty.unsourced', { ...WALL_WORDS }) : say('journal.wall.empty.body'),
      ))
    }
    restore(was)
  }

  return {
    element: root,
    update,
    dispose: () => {
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
