// revolucionstyle.com/decor/scene/reach/reach-layer.ts
//
// THE ROUTES OVER THE STAGE: keyboard, touch and less motion for the whole
// scene (package W1-26 of documentation/cigar-journal-master-plan.md).
//
// The scene is turned, pressed, carried and set down by a pointer on the
// stage's canvas (stage/decor-stage.ts), which nothing else can reach. This
// layer ADDS routes to what is there and replaces none of it: every press it
// makes is the stage's own, handed to the scene exactly as a pointer's would
// be, so the answers still open through the choices seam and the pen through
// the writing seam.
//
// THE KEYS. Each thing a press reaches gets a HANDLE: a clear button laid
// over it, in the order things belong in a room (reach-routes.ts). Tab and
// the arrow keys go from one to the next, and the one in focus wears the
// cased ring along its outline. Enter or Space presses it:
//
//   - the sheet: the pen goes to it (`write`); Escape puts the pen down and
//     the keys are back on the sheet;
//   - a thing that is carried to the page (a seal): it is PICKED UP. It
//     lifts, every place it can go lights with the dashed gilt edge, and a
//     paper tag on each says what setting it down does ("Write on the
//     sheet"); the keys go to that tag. The second press sets it down there,
//     exactly as a drop: the answers come up beside the sheet. Escape, or the
//     keys going elsewhere, puts it back. This is the plan's "focus the
//     object, press, choose write on the sheet";
//   - anything else (the cigar, the pen): the press is HANDED TO THE STAGE at
//     the thing's middle, as a pointer's press with no travel, so the stage
//     hands it to the artifact's own `tap` and it does exactly what a
//     pointer's press does: the cigar draws, the pen asks to write. A stage
//     that can be asked to press a thing by name (`press`) is asked instead.
//
// WHAT A THING OFFERS TO DO BY NAME (kit/decor.ts `DecorAct`: choose a reach
// on the stamp's card, take a puff) is offered to the keys as it says it
// should be: while the keys are on a thing, the acts it can do now hang under
// it as paper tags, in its own words, the next stops after it. Enter does
// one, as the press it stands for would; an act that can no longer be done
// is taken away, and the keys go back to the thing.
//
// Escape otherwise steps back, as it always has (seams/lifecycle.ts): the
// answers close, the pen is put down, or the scene is left. Wherever the keys
// were when a panel or the pen took them, they come back there.
//
// TOUCH. The stage already takes a finger as it takes a pointer: a press is a
// press, a drag carries. What it cannot do is give a small thing a finger's
// room. A thing drawn smaller than 2.75rem either way gets a PAD instead of a
// clear handle: 2.75rem at least, kept on the surface, that takes the touch
// and hands it to the stage at the thing's own middle, moved by the same
// amount the finger moves, so a press, a turn and a carry all work as if the
// finger had landed on the thing itself.
//
// WHERE THINGS STAND is read again on every frame the layer is up, and
// written only where it changed, so a pad and a ring follow a thing the room
// moves without the surface changing size (the room stepping back and
// arriving, the layout settling); and at once after every press and every
// hand that lets go.
//
// WHERE THINGS CAN GO LIGHTS for every hand: while a thing carried to the
// page is held by the keys, and while one is dragged by a pointer or a
// finger, the places it can be set down wear the dashed gilt edge and the
// tag that names what a drop there does. Only for a thing a drop there does
// something with: dragging the pen lights nothing. A thing that can be
// carried lifts, its shadow lengthening, while the pointer is over it.
//
// LESS MOTION (reach-calm.ts): the page's parts only fade; the stage is told
// to be calm where it can be told, and the layer says whether it was
// (`data-calm`: `held`, or `unheld` while the stage cannot be told).
//
// While the keys are on the desk the hive's own shortcuts are held
// (`keymap:suppress`), so an arrow never moves the hive's selection behind the
// scene.
//
// Framework-free DOM. Registers nothing; the scene holds what it opens and
// lets it go when the scene goes.

import { EffectBus } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, type DecorAsk, type DecorRole } from '../../kit/decor.js'
import { LOOK, SPACE, TOUCH_MIN_REM, lookVar, lookWith, type Look, type LookToken } from '../../look/journal-look.js'
import { sceneService, sceneSheet } from '../scene-host.js'
import { calmStage, reachCalm, watchReachCalm } from './reach-calm.js'
import { isReachMade, reachLastInput, reachMade, takeEscape } from './reach-escape.js'
import {
  artifactBox, atLeast, grown, inside, middle, needsPad, keptOnSurface, outlineOf, pageBox, sameBox,
  type ReachBox, type ReachPage, type ReachSpot,
} from './reach-geometry.js'
import {
  REACH_KEYS, pressableByRole, reachOrder, reachRoute, reachStep, type ReachKey, type ReachRoute,
} from './reach-routes.js'
import {
  ACTS_CLASS, ACT_CLASS, DROP_CLASS, HANDLE_CLASS, LIFTS_CLASS, LIFT_CLASS, QUIET_CLASS, REACH_CLASS, TARGET_CLASS, TARGET_WORDS_CLASS,
  reachSheet,
} from './reach-sheet.js'
import { reachSaid, reachWord, type ReachWordKey } from './reach-words.js'

/** The stage, as far as the routes need it. The scene's stage fits it. */
export interface ReachStage {
  readonly names: readonly string[]
  shape(name: string): { readonly x: number; readonly y: number } | null
  page(name: string): ReachPage | null | undefined
  portable(name: string): boolean
  spotOf(name: string): ReachSpot | null
  onAsk: ((name: string, ask: DecorAsk) => void) | null
  onDrop: ((carried: string, onto: string | null, at: { x: number; y: number }) => void) | null
  /** Whether a press reaches a thing: the stage hands it to the thing's
   *  `tap`. Today's stage cannot say (CT1); the reach then reads the role. */
  pressable?(name: string): boolean
  /** Press a thing by name, as a pointer's press on it would (the stage's
   *  `press`). A stage with no such door is handed a press at the thing's
   *  middle instead. */
  press?(name: string): unknown
  /** Less motion (the stage's settable `calm`, reach-calm.ts). */
  calm?: boolean
  /** What a thing offers to do by name (kit/decor.ts `DecorAct`), which a
   *  frame offers to whoever has no pointer. A stage that cannot say offers
   *  none. */
  acts?(name: string): readonly ReachAct[]
  /** Do one of them, by its key, as the press it stands for would. */
  act?(name: string, key: string): unknown
}

/** One thing an artifact offers to do by name, as far as the routes need it. */
export interface ReachAct {
  readonly key: string
  readonly label: string
  ready?(): boolean
}

/** What the registry says of an artifact, as far as the routes need it. */
export interface ReachNamed {
  readonly label: string
  readonly labelKey?: string
  readonly shortKey?: string
  readonly aspect?: { readonly part?: string; readonly partKey?: string }
  readonly depth?: string
  readonly role?: DecorRole
}

/** The registry, as far as the routes need it. */
export interface ReachRegistry {
  named(name: string): ReachNamed | undefined
  roleOf?(name: string): DecorRole | undefined
}

/** What the routes are laid over. */
export interface ReachRoom {
  readonly host: HTMLElement
  readonly stage: ReachStage
  /** Left out, the hive's decoration registry. */
  readonly registry?: ReachRegistry | null
}

/**
 * The look the surface wears: the one the frame painted on it as its roles
 * (chrome-sheet.ts `frameStyle`, `lookVars`), read back, so the rings and
 * the drop edge are the frame's own and agree with its way out and its
 * answers. A role the surface does not say is the base look's.
 */
export function surfaceLook(host: HTMLElement): Look {
  const said: Record<string, string> = {}
  const computed = typeof getComputedStyle === 'function' ? getComputedStyle(host) : null
  for (const token of Object.keys(LOOK) as LookToken[]) {
    const property = lookVar(token).slice('var('.length, -1)
    const value = (host.style.getPropertyValue(property) || computed?.getPropertyValue(property) || '').trim()
    if (value) said[token] = value
  }
  return lookWith(said)
}

/** Why the hive's shortcuts are held while the keys are on the desk. */
export const REACH_KEYMAP_REASON = 'journal-reach'

/** A press that travels less than this is a press, not a drag: the stage's own
 *  measure (decor-stage.ts `TAP_REACH`). */
const TAP_REACH = 6

/** The pointer a press by the keys is handed to the stage as: one no hand
 *  is using, so the stage never takes it for a second finger. */
export const KEYS_POINTER_ID = 2 ** 30

/** One thing the keys can reach. */
interface Reached {
  readonly name: string
  readonly route: ReachRoute
  readonly label: string
  readonly role: DecorRole | undefined
  readonly portable: boolean
  readonly handle: HTMLButtonElement
  readonly lift: HTMLElement | null
  /** The acts it offers, hung under it while the keys are on it. */
  readonly acts: HTMLElement
  /** The keys of the acts hung there now, joined. */
  hung: string
  /** Where it is drawn now, when it is drawn at all. */
  box: ReachBox | null
  /** Where its handle was last laid. */
  laid: ReachBox | null
}

/** One place a held thing can be set down. */
interface Place {
  readonly name: string
  readonly edge: HTMLElement
  box: ReachBox | null
  target: HTMLButtonElement | null
}

/** Whether a stage says enough to lay routes over: where each thing stands,
 *  in what shape, and what it is. A stage that cannot say (a stand-in) gets
 *  none, and the scene goes on as it was. */
export function reachable(stage: unknown): stage is ReachStage {
  const s = stage as Partial<Record<keyof ReachStage, unknown>> | null
  return !!s && Array.isArray(s.names) && typeof s.spotOf === 'function' && typeof s.shape === 'function'
    && typeof s.page === 'function' && typeof s.portable === 'function'
}

/** Lay the routes over a scene that is up. Answers the way to take them
 *  away. A layer that could not be laid whole takes away what it laid
 *  before it throws. */
export function openReach(room: ReachRoom): () => void {
  if (!reachable(room.stage) || typeof document === 'undefined') return () => undefined
  const layer = new ReachLayer(room)
  return () => layer.close()
}

let made = 0

export class ReachLayer {
  readonly #host: HTMLElement
  readonly #stage: ReachStage
  readonly #registry: ReachRegistry | null
  readonly #look: Look
  readonly #id = `hc-journal-reach-${++made}`
  readonly #root: HTMLElement
  readonly #lifts: HTMLElement
  readonly #status: HTMLElement
  readonly #reached = new Map<string, Reached>()
  readonly #places = new Map<string, Place>()
  /** What the keys hold, picked up and not yet set down. */
  #held: Reached | null = null
  /** A press by a pointer or a finger on a thing that can be carried. */
  #pressing: { id: number; name: string; x: number; y: number; lit: boolean } | null = null
  /** The pointer is over this thing that can be carried. */
  #hover: string | null = null
  /** The keys are on this thing. */
  #focused: string | null = null
  /** The thing whose acts hang under it. */
  #actsFor: string | null = null
  /** Touches a pad hands to the stage, and how far each is moved to land on
   *  the thing's middle. */
  readonly #forwarded = new Map<number, { x: number; y: number }>()
  /** Where the keys go back to when a panel or the pen gives them up. */
  #returnTo: HTMLElement | null = null
  /** The keys are, or were last, in something of the scene's own that is not
   *  the desk (the pen's box, the answers), which may go away with them. */
  #awayInside = false
  #suppressed = false
  #open = true
  /** One rem in CSS pixels, read when the surface changes size. */
  #remPx = 16
  /** The next frame's measure, and the way to call it off. */
  #pending: (() => void) | null = null
  readonly #offs: (() => void)[] = []

  constructor(room: ReachRoom) {
    this.#host = room.host
    this.#stage = room.stage
    this.#registry = room.registry !== undefined
      ? room.registry
      : sceneService<ReachRegistry>(DECOR_REGISTRY_KEY) ?? null
    this.#look = surfaceLook(room.host)

    this.#root = document.createElement('div')
    this.#root.className = REACH_CLASS
    this.#root.setAttribute('role', 'group')
    this.#root.setAttribute('aria-label', reachWord('journal.reach.desk'))
    this.#root.setAttribute('aria-describedby', `${this.#id}-keys`)
    this.#status = document.createElement('p')
    this.#lifts = document.createElement('div')

    try {
      sceneSheet(this.#host, 'reach', reachSheet(this.#look))
      this.#root.append(
        this.#quiet(`${this.#id}-keys`, 'journal.reach.keys'),
        this.#quiet(`${this.#id}-write`, 'journal.reach.write'),
        this.#quiet(`${this.#id}-carry`, 'journal.reach.carry'),
        this.#quiet(`${this.#id}-press`, 'journal.reach.use'),
      )
      this.#status.className = QUIET_CLASS
      this.#status.setAttribute('role', 'status')
      this.#status.setAttribute('aria-live', 'polite')
      this.#root.appendChild(this.#status)

      this.#lifts.className = LIFTS_CLASS
      this.#lifts.setAttribute('aria-hidden', 'true')

      this.#build()
      // The keys reach the desk before the way out: the layer stands before
      // the frame's close control where it has one.
      const close = this.#host.querySelector(':scope > .hc-journal-scene-close')
      this.#host.insertBefore(this.#root, close)
      this.#host.insertBefore(this.#lifts, this.#root)
      this.#remPx = this.#rem()
      this.#measure()
      this.#listen()
    } catch (error) {
      // Laid in part: take away whatever was laid, then say why.
      this.close()
      throw error
    }
  }

  /** Take the routes away. Whatever is held is put back, quietly. */
  close(): void {
    if (!this.#open) return
    this.#open = false
    this.#pending?.()
    this.#pending = null
    this.#unlight()
    this.#held = null
    this.#pressing = null
    this.#forwarded.clear()
    this.#hold(false)
    for (const off of this.#offs.splice(0)) {
      try { off() } catch { /* one that will not let go does not keep the rest */ }
    }
    this.#root.remove()
    this.#lifts.remove()
  }

  // ── what is reached ─────────────────────────────────────────────────

  #quiet(id: string, key: ReachWordKey): HTMLElement {
    const words = document.createElement('span')
    words.id = id
    words.className = QUIET_CLASS
    words.textContent = reachWord(key)
    return words
  }

  #build(): void {
    const stage = this.#stage
    const names = [...stage.names]
    const pages = names.filter(name => !!stage.page(name))
    const found: Reached[] = []
    for (const name of names) {
      const named = this.#registry?.named(name)
      const role = this.#registry?.roleOf?.(name) ?? named?.role
      const portable = stage.portable(name)
      const route = reachRoute({
        page: !!stage.page(name),
        portable,
        aspect: !!named?.aspect,
        pressable: typeof stage.pressable === 'function' ? stage.pressable(name) : pressableByRole(role),
      }, pages.some(page => page !== name))
      if (!route) continue
      const label = reachSaid(named?.labelKey, named?.label ?? name)
      const handle = document.createElement('button')
      handle.type = 'button'
      handle.className = HANDLE_CLASS
      handle.dataset['name'] = name
      handle.dataset['route'] = route
      if (portable) handle.dataset['portable'] = ''
      if (role) handle.dataset['role'] = role
      handle.setAttribute('aria-label', label)
      // Its name, shown on a small tag while the pointer, the keys or a finger are on it.
      handle.dataset['said'] = label
      // Its short name, drawn under it where the surface names what waits (a
      // phone): the part it writes, else its own short word, else its label.
      handle.dataset['tag'] = named?.aspect
        ? reachSaid(named.aspect.partKey, named.aspect.part ?? label)
        : reachSaid(named?.shortKey, label)
      handle.setAttribute('aria-describedby', `${this.#id}-${route}`)
      let lift: HTMLElement | null = null
      if (portable) {
        lift = document.createElement('span')
        lift.className = LIFT_CLASS
        lift.dataset['name'] = name
        this.#lifts.appendChild(lift)
      }
      const acts = document.createElement('span')
      acts.className = ACTS_CLASS
      acts.dataset['name'] = name
      acts.setAttribute('role', 'group')
      acts.setAttribute('aria-label', label)
      acts.hidden = true
      found.push({ name, route, label, portable, handle, lift, acts, hung: '', role, box: null, laid: null })
    }
    // In the order the keys reach them, as they stand now.
    const placed = found.map(one => {
      const box = artifactBox(stage.spotOf(one.name), stage.shape(one.name))
      const at = box ? middle(box) : { x: 0, y: 0 }
      return { ...at, name: one.name, role: one.role, one }
    })
    for (const { one } of reachOrder(placed)) {
      this.#reached.set(one.name, one)
      // Its acts are the next stops after it.
      this.#root.append(one.handle, one.acts)
    }
    for (const name of pages) {
      const edge = document.createElement('div')
      edge.className = DROP_CLASS
      edge.dataset['name'] = name
      this.#places.set(name, { name, edge, box: null, target: null })
      this.#root.appendChild(edge)
    }
  }

  /** One rem, in CSS pixels, as the page is set now. */
  #rem(): number {
    const size = parseFloat(getComputedStyle(document.documentElement).fontSize)
    return Number.isFinite(size) && size > 0 ? size : 16
  }

  /** The part of a thing that is written on, with the paper's margin round
   *  it: where its edge and its ring are drawn, clear of every word. */
  #margined(box: ReachBox, page: ReachPage): ReachBox {
    return grown(pageBox(box, page), SPACE.md * this.#remPx, box)
  }

  /** Where everything is drawn, measured again, and laid again where it
   *  moved: every handle over its thing (on a page, round its writing), every
   *  pad a finger wide, every drop place round its page's writing. */
  #measure(): void {
    if (!this.#open) return
    const stage = this.#stage
    const finger = TOUCH_MIN_REM * this.#remPx
    const wide = this.#host.clientWidth, tall = this.#host.clientHeight
    for (const one of this.#reached.values()) {
      const box = artifactBox(stage.spotOf(one.name), stage.shape(one.name))
      one.box = box
      if (!box) {
        one.handle.hidden = true
        one.laid = null
        if (one.name === this.#actsFor) this.#hang(one)
        continue
      }
      one.handle.hidden = false
      const page = one.route === 'write' ? stage.page(one.name) : null
      const pad = !page && needsPad(box, finger)
      const over = page ? this.#margined(box, page)
        : pad ? keptOnSurface(atLeast(box, finger), wide || Infinity, tall || Infinity) : box
      if (one.name === this.#actsFor) this.#hang(one, over)
      if (sameBox(over, one.laid)) continue
      one.laid = over
      place(one.handle, over)
      // The outline is the thing's own, read from its box, also on a pad.
      one.handle.dataset['outline'] = page ? 'card' : outlineOf(box, one.role === 'seal' || one.portable)
      if (pad) one.handle.dataset['pad'] = ''
      else delete one.handle.dataset['pad']
      if (one.lift) place(one.lift, { x: box.x + box.width * 0.08, y: box.y + box.height * 0.1, width: box.width * 0.84, height: box.height * 0.84 })
    }
    for (const spot of this.#places.values()) {
      const box = artifactBox(stage.spotOf(spot.name), stage.shape(spot.name))
      const page = stage.page(spot.name)
      const edge = box && page ? this.#margined(box, page) : null
      spot.edge.hidden = !edge
      if (sameBox(edge, spot.box)) continue
      spot.box = edge
      if (edge) place(spot.edge, edge)
    }
  }

  /** Call `run` on the next frame. Answers the way to call it off, with the
   *  canceller that matches the scheduler that took it. */
  #schedule(run: () => void): () => void {
    if (typeof requestAnimationFrame === 'function') {
      const frame = requestAnimationFrame(run)
      return () => cancelAnimationFrame(frame)
    }
    const timer = setTimeout(run, 16)
    return () => clearTimeout(timer)
  }

  /** Measure on every frame while the layer is up. */
  readonly #tick = (): void => {
    this.#pending = null
    if (!this.#open) return
    this.#measure()
    this.#pending = this.#schedule(this.#tick)
  }

  // ── listening ───────────────────────────────────────────────────────

  #listen(): void {
    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement, type: K, listener: (event: HTMLElementEventMap[K]) => void, capture = false,
    ): void => {
      target.addEventListener(type, listener, capture)
      this.#offs.push(() => target.removeEventListener(type, listener, capture))
    }
    const host = this.#host
    on(this.#root, 'click', this.#clicked)
    on(this.#root, 'keydown', this.#key)
    on(host, 'focusin', this.#focusIn)
    on(host, 'focusout', this.#focusOut)
    on(host, 'pointerdown', this.#down, true)
    on(host, 'pointermove', this.#move, true)
    on(host, 'pointerup', this.#up, true)
    on(host, 'pointercancel', this.#up, true)
    on(host, 'pointerleave', this.#leave)

    this.#offs.push(takeEscape(() => this.#putBack(true)))

    this.#calm(reachCalm())
    this.#offs.push(watchReachCalm(calm => { this.#calm(calm) }))

    if (typeof ResizeObserver === 'function') {
      const sizes = new ResizeObserver(() => { this.#remPx = this.#rem(); this.#measure() })
      sizes.observe(host)
      this.#offs.push(() => sizes.disconnect())
    }
    if (typeof MutationObserver === 'function') {
      const gone = new MutationObserver(records => {
        if (records.some(record => record.removedNodes.length)) this.#recover()
      })
      gone.observe(host, { childList: true })
      this.#offs.push(() => gone.disconnect())
    }
    this.#pending = this.#schedule(this.#tick)
  }

  /** Less motion asked for, or not: the stage told where it can be, and the
   *  layer saying whether it was. */
  #calm(calm: boolean): void {
    const told = calmStage(this.#stage, calm)
    if (calm) this.#root.dataset['calm'] = told ? 'held' : 'unheld'
    else delete this.#root.dataset['calm']
  }

  // ── the keys ────────────────────────────────────────────────────────

  /** A handle or a tag was pressed. Only a press the keys or an assistive
   *  tool made (one with no pointer behind it) is taken: a pointer's press
   *  on a pad has already gone to the stage. */
  readonly #clicked = (event: MouseEvent): void => {
    const pressed = (event.target as Element | null)?.closest?.('button') as HTMLButtonElement | null
    if (!pressed || !this.#root.contains(pressed)) return
    if (pressed.classList.contains(TARGET_CLASS)) {
      const onto = pressed.dataset['onto']
      if (this.#held && onto) this.#setDown(this.#held, onto)
      return
    }
    if (pressed.classList.contains(ACT_CLASS)) {
      const owner = this.#reached.get(pressed.dataset['name'] ?? '')
      const act = pressed.dataset['act']
      if (owner && act) this.#act(owner, act)
      return
    }
    if (event.detail !== 0) return
    const one = this.#reached.get(pressed.dataset['name'] ?? '')
    if (one) this.#press(one)
  }

  /** Do one act of a thing, as the press it stands for would. Whatever it
   *  opens gives the keys back to the thing. */
  #act(one: Reached, key: string): void {
    this.#returnTo = one.handle
    try { this.#stage.act?.(one.name, key) } catch (error) { console.warn(`[journal-reach] the act ${key} of ${one.name} failed:`, error) }
    this.#measure()
  }

  /**
   * Hang the acts a thing can do now under it, while the keys are on it: one
   * paper tag each, in its own words, laid under the thing (over it where the
   * surface ends first). Built again only when what can be done changed; the
   * keys stay on the act they were on while it can still be done, and go
   * back to the thing when it cannot.
   */
  #hang(one: Reached, over: ReachBox | null = one.laid): void {
    const offered = this.#actsFor === one.name && over && typeof this.#stage.acts === 'function'
      ? this.#readyActs(one.name) : []
    const hung = offered.map(act => act.key).join('\n')
    if (hung !== one.hung) {
      const active = document.activeElement as HTMLElement | null
      const was = active && one.acts.contains(active) ? active.dataset['act'] ?? null : null
      one.acts.replaceChildren(...offered.map(act => {
        const tag = document.createElement('button')
        tag.type = 'button'
        tag.className = ACT_CLASS
        tag.dataset['name'] = one.name
        tag.dataset['act'] = act.key
        tag.textContent = reachSaid(act.key, act.label)
        return tag
      }))
      one.hung = hung
      if (was !== null) {
        const again = [...one.acts.children].find(tag => (tag as HTMLElement).dataset['act'] === was) as HTMLElement | undefined
        ;(again ?? one.handle).focus({ preventScroll: true })
      }
    }
    one.acts.hidden = !offered.length
    if (!offered.length || !over) return
    const tall = one.acts.offsetHeight
    const room = this.#host.clientHeight || Infinity
    const below = over.y + over.height
    const top = tall && below + tall > room ? Math.max(0, over.y - tall) : below
    one.acts.style.left = `${over.x}px`
    one.acts.style.top = `${top}px`
    one.acts.style.minWidth = `${over.width}px`
  }

  /** The acts a thing can do now. One that cannot say whether it can is
   *  taken to be able to. */
  #readyActs(name: string): readonly ReachAct[] {
    let acts: readonly ReachAct[] = []
    try { acts = this.#stage.acts?.(name) ?? [] } catch { acts = [] }
    return acts.filter(act => {
      try { return typeof act.ready !== 'function' || act.ready() } catch { return false }
    })
  }

  /** The keys came to a thing, or to one of its acts: its acts hang, and
   *  whatever hung under another thing is taken away. */
  #hangFor(name: string | null): void {
    if (name === this.#actsFor) return
    const was = this.#actsFor ? this.#reached.get(this.#actsFor) : undefined
    this.#actsFor = name
    if (was) this.#hang(was)
    const now = name ? this.#reached.get(name) : undefined
    if (now) this.#hang(now)
  }

  /** What a press does to one thing. */
  #press(one: Reached): void {
    this.#measure()
    if (one.route === 'carry') { this.#pickUp(one); return }
    this.#returnTo = one.handle
    if (one.route === 'write') this.#stage.onAsk?.(one.name, 'write')
    else this.#pressThrough(one)
    this.#measure()
  }

  /**
   * Press a thing as a pointer would: the stage's own door where it has one,
   * else a press with no travel handed to the stage's canvas at the thing's
   * middle, which the stage gives to the artifact's `tap` and so to whatever
   * it answers. The press has no pointer behind it to hold on to, so the
   * canvas is lent a capture that holds nothing for as long as the press
   * takes.
   */
  #pressThrough(one: Reached): void {
    const stage = this.#stage
    if (typeof stage.press === 'function') { stage.press(one.name); return }
    const canvas = this.#canvas()
    const box = one.box
    if (!canvas || !box) return
    const around = this.#host.getBoundingClientRect()
    const at = middle(box)
    const x = around.left + at.x, y = around.top + at.y
    const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
    const send = (type: 'pointerdown' | 'pointerup', buttons: number): void => {
      const event = new Made(type, {
        bubbles: true, cancelable: true, composed: true,
        clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons,
        pointerId: KEYS_POINTER_ID, pointerType: 'mouse', isPrimary: true,
      } as PointerEventInit)
      reachMade(event)
      canvas.dispatchEvent(event)
    }
    const own = Object.getOwnPropertyDescriptor(canvas, 'setPointerCapture')
    Object.defineProperty(canvas, 'setPointerCapture', { value: () => undefined, configurable: true, writable: true })
    try {
      send('pointerdown', 1)
      send('pointerup', 0)
    } finally {
      if (own) Object.defineProperty(canvas, 'setPointerCapture', own)
      else Reflect.deleteProperty(canvas, 'setPointerCapture')
    }
  }

  readonly #key = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!(REACH_KEYS as readonly string[]).includes(event.key)) return
    const at = event.target as HTMLElement | null
    if (at?.classList.contains(TARGET_CLASS)) {
      // Among the places a held thing can go.
      const targets = [...this.#places.values()].map(spot => spot.target).filter((t): t is HTMLButtonElement => !!t)
      const from = targets.indexOf(at as HTMLButtonElement)
      const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
      const to = event.key === 'Home' ? 0 : event.key === 'End' ? targets.length - 1 : from + (back ? -1 : 1)
      event.preventDefault()
      targets[Math.max(0, Math.min(targets.length - 1, to))]?.focus({ preventScroll: true })
      return
    }
    const name = at?.classList.contains(HANDLE_CLASS) ? at.dataset['name'] : undefined
    if (!name) return
    const shown = [...this.#reached.values()].filter(one => !one.handle.hidden && one.box)
    const places = shown.map(one => ({ name: one.name, role: one.role, ...middle(one.box!) }))
    const from = places.findIndex(place => place.name === name)
    if (from < 0) return
    event.preventDefault()
    const to = reachStep(places, from, event.key as ReachKey)
    shown[to]?.handle.focus({ preventScroll: true })
  }

  /** Pick a thing up: it lifts, the places it can go light, and the keys go
   *  to the first of them. */
  #pickUp(one: Reached): void {
    if (this.#held) this.#putBack(false)
    const places = [...this.#places.values()].filter(spot => spot.name !== one.name && spot.box)
    if (!places.length) return
    this.#held = one
    one.handle.dataset['held'] = ''
    this.#light(one, true)
    this.#paintLifts()
    this.#say(reachWord('journal.reach.lifted', { object: one.label }))
    places[0]?.target?.focus({ preventScroll: true })
  }

  /** Set what is held down on a place, as a drop there, at the point of the
   *  place nearest its tag: the keys go back to the thing first, so whatever
   *  opens from it gives them back to it. */
  #setDown(one: Reached, onto: string): void {
    const spot = this.#places.get(onto)
    const tag = spot?.target ? this.#centreOf(spot.target) : null
    const at = spot?.box
      ? tag ? nearestIn(spot.box, tag) : middle(spot.box)
      : tag
    one.handle.focus({ preventScroll: true })
    this.#drop()
    this.#returnTo = one.handle
    if (at) this.#stage.onDrop?.(one.name, onto, at)
    this.#measure()
  }

  /** Put back what is held, if anything is. With `keys`, the keys go back to
   *  it and it is said. Answers whether anything was held. */
  #putBack(keys: boolean): boolean {
    const one = this.#held
    if (!one) return false
    this.#drop()
    if (keys) {
      one.handle.focus({ preventScroll: true })
      this.#say(reachWord('journal.reach.put-back', { object: one.label }))
    }
    return true
  }

  /** Let go of what is held, as it is. */
  #drop(): void {
    const one = this.#held
    this.#held = null
    if (one) delete one.handle.dataset['held']
    this.#unlight()
    this.#paintLifts()
  }

  #say(words: string): void {
    // Emptied first, so the same words said twice are said twice.
    this.#status.textContent = ''
    this.#status.textContent = words
  }

  /** The middle of an element, on the surface. Null where it is not laid
   *  out (it has no size). */
  #centreOf(element: HTMLElement): { x: number; y: number } | null {
    const box = element.getBoundingClientRect(), around = this.#host.getBoundingClientRect()
    if (!box.width && !box.height) return null
    return { x: box.left - around.left + box.width / 2, y: box.top - around.top + box.height / 2 }
  }

  // ── where a held thing can go ───────────────────────────────────────

  /** Light every place a thing carried to the page can be set down: its
   *  edge, and a tag that says what a drop there does. Pressable by the keys
   *  only when the keys hold it; a pointer's drag only shows the way. */
  #light(one: Reached, keys: boolean): void {
    if (one.route !== 'carry') return
    for (const spot of this.#places.values()) {
      if (spot.name === one.name || !spot.box) continue
      spot.edge.dataset['lit'] = ''
      spot.target?.remove()
      const target = document.createElement('button')
      target.type = 'button'
      target.className = TARGET_CLASS
      target.dataset['onto'] = spot.name
      const words = document.createElement('span')
      words.className = TARGET_WORDS_CLASS
      words.textContent = reachWord('journal.reach.target')
      target.appendChild(words)
      target.setAttribute('aria-label', reachWord('journal.reach.target-for', { object: one.label }))
      if (keys) target.dataset['pressable'] = ''
      else {
        target.tabIndex = -1
        target.setAttribute('aria-hidden', 'true')
      }
      spot.edge.appendChild(target)
      spot.target = target
    }
  }

  #unlight(): void {
    for (const spot of this.#places.values()) {
      delete spot.edge.dataset['lit']
      spot.target?.remove()
      spot.target = null
    }
  }

  /** Every lift shadow up or down: up under the thing the pointer is over,
   *  the keys are on, the keys hold, or a hand is dragging. */
  #paintLifts(): void {
    for (const one of this.#reached.values()) {
      const up = one.name === this.#hover || one.name === this.#focused
        || one.name === this.#held?.name || one.name === this.#pressing?.name
      // The thing's name tag is up with it, whether or not it has a shadow to lift.
      if (up) one.handle.dataset['over'] = ''
      else delete one.handle.dataset['over']
      if (!one.lift) continue
      if (up) one.lift.dataset['up'] = ''
      else delete one.lift.dataset['up']
    }
  }

  // ── focus ───────────────────────────────────────────────────────────

  readonly #focusIn = (event: FocusEvent): void => {
    const at = event.target as HTMLElement | null
    if (!at) return
    if (!this.#root.contains(at)) { this.#awayInside = true; return }
    this.#awayInside = false
    this.#hold(true)
    // The ring is laid where the thing is now.
    if (at.classList.contains(HANDLE_CLASS)) this.#measure()
    const name = at.classList.contains(HANDLE_CLASS) ? at.dataset['name'] ?? null : this.#focused
    if (name !== this.#focused) { this.#focused = name; this.#paintLifts() }
    if (at.classList.contains(HANDLE_CLASS) || at.classList.contains(ACT_CLASS)) this.#hangFor(at.dataset['name'] ?? null)
  }

  readonly #focusOut = (event: FocusEvent): void => {
    const from = event.target as HTMLElement | null
    const to = event.relatedTarget as Node | null
    if (!from) return
    if (this.#root.contains(from)) {
      const stays = !!to && this.#root.contains(to)
      if (!stays) this.#hold(false)
      // The keys left the desk: nothing hangs.
      if (!stays) this.#hangFor(null)
      // The keys went anywhere but to a place it can go, with something
      // held: it is put back.
      if (this.#held && !(to instanceof HTMLElement && to.classList.contains(TARGET_CLASS))) this.#putBack(false)
      if (from.classList.contains(HANDLE_CLASS) && this.#focused === from.dataset['name']) {
        this.#focused = null
        this.#paintLifts()
      }
      return
    }
    // The keys were in something of the scene's own (the answers, the pen)
    // and are going nowhere: that thing may be on its way out. Only once it
    // is gone are they given back: Tab past the frame's last control (the
    // way out) also goes nowhere, and pulling the keys back there made a
    // ring of the things after the last press (milestone MS3, N1: after the
    // humidor's drawer the sheet, the cigar and the seals were never reached).
    if (!to) this.#recover(from)
  }

  /** The hive's shortcuts held while the keys are on the desk, and let go. */
  #hold(on: boolean): void {
    if (on === this.#suppressed) return
    this.#suppressed = on
    EffectBus.emit(on ? 'keymap:suppress' : 'keymap:unsuppress', { reason: REACH_KEYMAP_REASON })
  }

  /** Give the keys back where they were before a panel or the pen took them,
   *  once that has gone and left them nowhere. Only for the keys: a hand that
   *  pressed elsewhere is not followed. */
  #recover(from?: HTMLElement): void {
    if (!this.#awayInside) return
    const timer = setTimeout(() => {
      off()
      if (!this.#open || !this.#awayInside) return
      // What the keys left is still there and still shown: they left the
      // page on purpose, and are not followed.
      if (from && from.isConnected && !from.hidden && !from.closest('[hidden]')) return
      const active = document.activeElement
      const nowhere = !active || active === document.body || active === document.documentElement || active === this.#host
      if (!nowhere) return
      // Gone, and the keys are nowhere: given back only when it was the keys
      // that sent it away. A hand that pressed elsewhere is not followed.
      this.#awayInside = false
      const back = this.#returnTo
      if (back?.isConnected && !back.hidden && reachLastInput() === 'keys') back.focus({ preventScroll: true })
    }, 0)
    const off = (): void => {
      clearTimeout(timer)
      const at = this.#offs.indexOf(off)
      if (at >= 0) this.#offs.splice(at, 1)
    }
    this.#offs.push(off)
  }

  // ── a hand ──────────────────────────────────────────────────────────

  /** A point of an event on the surface. */
  #local(event: { clientX: number; clientY: number }): { x: number; y: number } {
    const around = this.#host.getBoundingClientRect()
    return { x: event.clientX - around.left, y: event.clientY - around.top }
  }

  /** The thing that can be carried under a point, if any. */
  #portableAt(x: number, y: number): Reached | null {
    for (const one of this.#reached.values()) {
      if (!one.portable || !one.box) continue
      const inset = Math.min(one.box.width, one.box.height) * 0.1
      if (inside(one.box, x, y, inset)) return one
    }
    return null
  }

  readonly #down = (event: PointerEvent): void => {
    if (isReachMade(event)) return
    const at = event.target as HTMLElement | null
    // A press anywhere but on a place to set it down puts back what the keys
    // hold.
    if (this.#held && !at?.classList?.contains(TARGET_CLASS)) this.#putBack(false)

    // A finger on the stage is the stage's alone. The browser follows a touch
    // with the mouse's press, AFTER the finger has lifted, and by then the
    // press may have opened the pen's box over the very spot: the late mouse
    // press lands on the box's lines and takes the keys out of it, so the box
    // closes as it opens. The mouse's press is not sent for a finger on the
    // stage, and what it would have done at once (the keys leave whatever had
    // them) is done here, at the moment a mouse's press would have done it.
    if (event.pointerType !== 'mouse' && at === this.#canvas()) {
      event.preventDefault()
      const active = document.activeElement as HTMLElement | null
      if (active && active !== document.body && typeof active.blur === 'function') active.blur()
    }

    const pad = at?.classList?.contains(HANDLE_CLASS) && at.dataset['pad'] !== undefined ? at : null
    const one = pad ? this.#reached.get(pad.dataset['name'] ?? '') ?? null : null
    if (pad && one?.box) {
      // The touch is handed to the stage at the thing's own middle.
      event.preventDefault()
      event.stopPropagation()
      const local = this.#local(event)
      const centre = middle(one.box)
      const shift = { x: centre.x - local.x, y: centre.y - local.y }
      this.#forwarded.set(event.pointerId, shift)
      this.#forward(event, shift)
    }
    const local = this.#local(event)
    const carried = one?.portable ? one : this.#portableAt(local.x, local.y)
    this.#pressing = carried ? { id: event.pointerId, name: carried.name, x: local.x, y: local.y, lit: false } : null
    // Taken in hand, it lifts.
    if (carried) this.#paintLifts()
  }

  readonly #move = (event: PointerEvent): void => {
    if (isReachMade(event)) return
    const shift = this.#forwarded.get(event.pointerId)
    if (shift) {
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#forward(event, shift)
    }
    const local = this.#local(event)
    const pressing = this.#pressing
    if (pressing && pressing.id === event.pointerId) {
      if (!pressing.lit && Math.hypot(local.x - pressing.x, local.y - pressing.y) >= TAP_REACH) {
        // Only a thing a drop there does something with lights the places
        // it can go: dragging the pen shows no promise the drop cannot keep.
        const one = this.#reached.get(pressing.name)
        if (one?.route === 'carry') { pressing.lit = true; this.#light(one, false); this.#paintLifts() }
      }
      return
    }
    if (event.pointerType !== 'mouse' || event.buttons) return
    const over = this.#portableAt(local.x, local.y)?.name ?? null
    if (over !== this.#hover) { this.#hover = over; this.#paintLifts() }
  }

  readonly #up = (event: PointerEvent): void => {
    if (isReachMade(event)) return
    const shift = this.#forwarded.get(event.pointerId)
    if (shift) {
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#forwarded.delete(event.pointerId)
      this.#forward(event, shift)
    }
    if (this.#pressing?.id === event.pointerId) {
      const lit = this.#pressing.lit
      this.#pressing = null
      if (lit && !this.#held) this.#unlight()
      this.#paintLifts()
    }
    // A hand let go: whatever it moved, the pads and rings follow.
    this.#measure()
  }

  readonly #leave = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || this.#hover === null) return
    this.#hover = null
    this.#paintLifts()
  }

  /** The stage's canvas on the surface. */
  #canvas(): HTMLCanvasElement | null {
    return this.#host.querySelector<HTMLCanvasElement>(':scope > canvas')
  }

  /** Hand a pointer's event to the stage's canvas, moved by `shift`. */
  #forward(event: PointerEvent, shift: { x: number; y: number }): void {
    const canvas = this.#canvas()
    if (!canvas) return
    const Made = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent
    const init: PointerEventInit = {
      bubbles: true, cancelable: true, composed: true,
      clientX: event.clientX + shift.x, clientY: event.clientY + shift.y,
      screenX: event.screenX + shift.x, screenY: event.screenY + shift.y,
      button: event.button, buttons: event.buttons,
      pointerId: event.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary,
      pressure: event.pressure, width: event.width, height: event.height,
    }
    const copy = new Made(event.type, init)
    reachMade(copy)
    canvas.dispatchEvent(copy)
  }
}

/** Put an element over a box on the surface. */
function place(element: HTMLElement, box: ReachBox): void {
  element.style.left = `${box.x}px`
  element.style.top = `${box.y}px`
  element.style.width = `${box.width}px`
  element.style.height = `${box.height}px`
}

/** The point of a box nearest a point. */
function nearestIn(box: ReachBox, at: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.max(box.x, Math.min(box.x + box.width, at.x)),
    y: Math.max(box.y, Math.min(box.y + box.height, at.y)),
  }
}
