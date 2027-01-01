// revolucionstyle.com/decor/scene/pages/screen/screen-bar.ts
//
// THE BAR UNDER THE TIMELINE, on a page (jwize 2026-12-27: "when there are
// items in range they can be added to an icon bar to view the related
// inputs"). One row of small marks: the words written at a point, each voice
// note, each video, each picture (one kept at a place, which is a clip, as
// much as a photograph of the whole smoke), and each thing a point tells
// (jwize 2026-12-28: "put icons underneath for each of the items that was
// updated"), which wears its thing's own icon and is called by its line's
// own title. A thing the data draws no icon for wears its kind's, as every
// other such thing does: its title is written beside the mark, so two of
// them at one point are told apart by eye. It is handed what is in range of
// the place the reader is on (screen-bar-items.ts) and shows exactly that.
//
//   THE SAME ELEMENT FOR THE SAME ITEM. The row is laid again at every place
//   the reader scrubs through; an item that stays is the very element it
//   was, with the keys it holds, and only what came or went is touched.
//
//   A KIND IS NEVER NAMED HERE, NOR A THING. What an item looks like and how
//   it opens is read off its kind, and what a thing a point tells wears off
//   its name (screen-bar.json). The one thing decided is `opens`:
//   a kind that PLAYS is the clip's own element, drawn small by the bar's
//   sheet, and its press is the clip's own; any other is a press of the
//   bar's, and whoever holds the bar is told (`pressed`).
//
//   WHAT PLAYS STAYS. An item whose clip is playing, or on its way, is kept
//   in the row when its point leaves range: first, with its point's name.
//   When it plays no more it leaves, and the keys it held go to the press
//   the row keeps for them, or to whoever holds the bar (`lost`): never to
//   nothing.
//
//   ONE ROW. It never wraps. What is in view is brought into sight by the
//   row's own offset, its point's name with it, so the page under the cigar
//   is never moved for it; at rest the row is at its start. A clip that grows
//   wider where it lies (it plays, it was taken off) is brought whole into
//   sight, and the row's ends are marked again.
//
//   AT REST THE ROW STARTS WITH WHAT IS PRESSED. The whole smoke's own lead
//   it unnamed (the heading under the bar says "the whole smoke"); each
//   point's run after them has its name before it. The screen hands the row
//   nothing a point tells at rest (screen-bar-items.ts `screenBarAtRest`), so
//   a point has one run there; handed a point in two runs all the same, the
//   row gives each its own name.
//
//   ONE STOP FOR THE KEYS. One press of the row takes the Tab; left and
//   right go between them (turned round where reading runs from the right),
//   Home and End to the ends.
//
// Every word is asked for (`say`, `pointSaid`): none is written here.
//
// Framework-free DOM. It says what was pressed and does nothing itself.

import { clipTime } from '../clips/clips-limits.js'
import {
  SCREEN_BAR_GLYPHS, SCREEN_BAR_KINDS, SCREEN_BAR_SEATED, SCREEN_BAR_SIGHTS, SCREEN_BAR_STAYS, screenBarGroups, screenBarKind, screenBarSaid, screenBarWears, type ScreenBarItem, type ScreenBarKind,
} from './screen-bar-items.js'
import { part } from './screen-parts.js'

type Say = (word: string, params?: Readonly<Record<string, string | number>>) => string

export interface ScreenBarAsk {
  /** A word of the screen's, in the hive's language (the screen passes screenWord). */
  say(word: string, params?: Readonly<Record<string, string | number>>): string
  /** A point as it is said: "25 min", "Second third". */
  pointSaid(id: string): string
  /** A picture small, for its icon: a flat photograph's, or the small copy of a picture kept at a place (its record's signature). A new element each time it is asked. */
  picture?(signature: string): HTMLElement | undefined
  /** A clip's own element (the same one each time). */
  clip?(signature: string, point: string | null): HTMLElement | undefined
  /** A clip as far as it is known. A picture's record says no `seconds`: no length is drawn for it. */
  clipSaid?(signature: string): { readonly kind: string; readonly seconds?: number } | undefined
  /** One of the bar's own buttons was pressed (never told for a kind that `plays`). */
  pressed(item: ScreenBarItem, by: HTMLElement): void
  /** The press that held the keys left the row by itself (a clip that stayed fell silent) and the row has none to give them to: whoever holds the bar puts them somewhere. */
  lost?(): void
}

const NS = 'http://www.w3.org/2000/svg'

/** A mark, drawn as the ways' are (screen-ways.ts): a stroked path in a 20 by 20 box. */
const drawn = (path: string): SVGElement => {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 20 20')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const line = document.createElementNS(NS, 'path')
  line.setAttribute('d', path)
  svg.append(line)
  return svg
}

/** A part's children are made to be exactly these, in this order, moving as little as can be: what is in its place keeps its keys. */
const setRow = (into: HTMLElement, wanted: readonly HTMLElement[]): void => {
  const keep = new Set<Element>(wanted)
  for (const one of [...into.children]) if (!keep.has(one)) one.remove()
  wanted.forEach((one, at) => { if (into.children[at] !== one) into.insertBefore(one, into.children[at] ?? null) })
}

const plays = (kind: ScreenBarKind): boolean => kind.opens === 'plays'

/**
 * A thumbnail says `data-shown` once its picture is there to see: an image
 * when it has loaded, anything else at once. Until then the kind's own mark
 * stands in its place (the sheet), so the press is never a blank while a
 * picture is on its way. An image whose bytes came and will not draw takes
 * itself out, as one that never came does, and the mark stands for good.
 */
const thumbShown = (thumb: HTMLElement, picture: HTMLElement): void => {
  const shown = (): void => { if (picture.parentElement === thumb) thumb.setAttribute('data-shown', '') }
  if (!(picture instanceof HTMLImageElement)) { shown(); return }
  if (picture.complete && picture.naturalWidth > 0) shown()
  else picture.addEventListener('load', shown, { once: true })
  picture.addEventListener('error', () => { thumb.removeAttribute('data-shown'); picture.remove() }, { once: true })
}

/** One item as it lies in the row. */
interface Laid {
  item: ScreenBarItem
  readonly node: HTMLElement
  /** Whether it is the clip's own element in a holder, or a press of the bar's. */
  readonly plays: boolean
  /** What takes its press and the keys; null while a clip's element is not there. */
  press: HTMLElement | null
  /** The clip's own element, where it plays. */
  clip: HTMLElement | null
  /** What it was last made from: the same again is not made again. */
  sig: string
  /** Something it should show was not there yet (a clip's element, a picture): it is asked for again. */
  lacks: boolean
}

export class ScreenBar {
  /** div.C-bar. The same node for the screen's life. */
  readonly node: HTMLElement
  readonly #row: HTMLElement
  readonly #ask: ScreenBarAsk
  readonly #laid = new Map<string, Laid>()
  readonly #wheres = new Map<string, HTMLElement>()
  #order: Laid[] = []
  #last = ''
  #on: string | null = null
  /** The item that takes the Tab. */
  #held: string | null = null
  #choose: HTMLElement | null = null
  readonly #watch: ResizeObserver | null
  /** What was last laid, for laying it again when a clip that stayed falls silent. */
  #items: readonly ScreenBarItem[] = []
  #rest = true
  /** The place in view as whoever holds the bar says it; undefined at rest. */
  #said: string | undefined
  readonly #heard: MutationObserver | null

  constructor(ask: ScreenBarAsk) {
    this.#ask = ask
    this.node = part('div', 'bar', { role: 'toolbar' })
    this.#row = part('div', 'bar-row')
    this.node.append(this.#row)
    // As the row moves under a finger, its ends are marked again.
    this.#row.onscroll = this.#more
    this.#row.addEventListener('focusin', this.#focused)
    this.#watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#more())
    this.#watch?.observe(this.#row)
    // Every clip in the row is heard: one that stayed because it played leaves when it plays no more, and one that grew wider where it lies is brought into sight.
    this.#heard = typeof MutationObserver === 'undefined' ? null : new MutationObserver(records => this.#changed(records))
  }

  /** A clip in the row came to another state by itself. */
  #changed(records: readonly MutationRecord[]): void {
    const doc = this.node.ownerDocument
    const active = doc.activeElement
    const had = !!active && this.#row.contains(active)
    const turned = new Set(records.map(record => record.target))
    // A clip that stayed because it played leaves the row when it plays no more.
    if (this.#order.some(one => one.node.hasAttribute('data-stays'))) this.lay(this.#items, this.#on, this.#rest, this.#said)
    // What grew wider where it lies changed how long the row is: its ends are marked again, and it is brought whole into sight.
    this.#more()
    for (const one of this.#order) {
      if (one.clip && turned.has(one.clip) && one.node.isConnected && SCREEN_BAR_SIGHTS.includes(one.clip.getAttribute('data-state') ?? '')) this.#sight(one.node, one.node)
    }
    // The press that held the keys left with its item: the row's own press for the Tab has them, and where the row has none, whoever holds the bar.
    if (!had || this.node.contains(doc.activeElement)) return
    const next = this.#order.find(one => one.item.key === this.#held)?.press ?? null
    if (next?.isConnected) next.focus({ preventScroll: true })
    else this.#ask.lost?.()
  }

  /**
   * Lay what is in range. `on`: the point in view (its items wear the mark),
   * null for none. `rest`: nothing is scrubbed (the whole smoke). `said`: the
   * place in view as it is said (the heading line's own words for it), which
   * the row is named by; without it, by the point in view. Keyed: an item
   * kept is the same element. True: something changed.
   */
  lay(items: readonly ScreenBarItem[], on: string | null, rest: boolean, said?: string): boolean {
    const say: Say = (word, params) => this.#ask.say(word, params)
    const wasRest = this.#rest
    this.#items = items
    this.#rest = rest
    this.#said = said
    const wanted = new Set(items.map(item => item.key))
    // What plays stays, though its point left range: first in the row.
    const stays = this.#order
      .filter(one => !wanted.has(one.item.key) && one.clip !== null && SCREEN_BAR_STAYS.includes(one.clip.getAttribute('data-state') ?? ''))
      .map(one => one.item)
    const groups = [
      ...screenBarGroups(stays).map(group => ({ ...group, stays: true })),
      ...screenBarGroups(items).map(group => ({ ...group, stays: false })),
    ]
    const named = groups.length > 1
    const where = (point: string | null): string => (point === null ? say('whole') : this.#ask.pointSaid(point))

    // Two of a kind at one point are told apart by their number; things a point tells are each their own, told apart by their titles.
    const tally = (item: ScreenBarItem): string => `${item.point ?? ''}/${screenBarKind(item.kind).kind}/${item.thing ?? ''}`
    const of = new Map<string, number>()
    for (const group of groups) for (const item of group.items) of.set(tally(item), (of.get(tally(item)) ?? 0) + 1)
    const nth = new Map<string, number>()

    // At rest the whole smoke's own lead the row and are not named: the row starts with what is pressed.
    const leads = (group: { readonly point: string | null; readonly stays: boolean }, place: number): boolean => rest && place === 0 && !group.stays && group.point === null
    // A point handed in two runs (its items not side by side in what was handed) has a name of its own before each: two runs never share one element.
    const runs = new Map<string, number>()
    const run = (group: { readonly point: string | null; readonly stays: boolean }): string => {
      const first = `${group.stays ? 'stays' : ''}/${group.point ?? ''}`
      const nth = runs.get(first) ?? 0
      runs.set(first, nth + 1)
      return nth ? `${first}//${nth}` : first
    }
    const plan = groups.map((group, place) => ({
      key: run(group),
      said: (named || group.stays) && !leads(group, place) ? where(group.point) : '',
      stays: group.stays,
      items: group.items.map(item => {
        const kind = screenBarKind(item.kind)
        const n = (nth.get(tally(item)) ?? 0) + 1
        nth.set(tally(item), n)
        // A thing a point tells is called by its line's own title; anything else, and a line with no title, by its kind's word.
        const what = item.title || say(kind.said)
        const name = (of.get(tally(item)) ?? 1) > 1 ? say('barNth', { what, n, where: where(item.point) }) : say('barItem', { what, where: where(item.point) })
        const seconds = item.signature ? this.#ask.clipSaid?.(item.signature)?.seconds : undefined
        // Words written there are said with their first words; a thing told, with its answers, joined as the language joins a list.
        const holds = item.text ?? (item.answers ?? []).reduce((list, one) => (list ? say('barList', { list, what: one }) : one), '')
        return {
          item, kind, seconds,
          called: holds ? say('barHolds', { where: name, what: holds }) : name,
          on: on !== null && item.point === on,
        }
      }),
    }))
    const first = plan.find(group => !group.stays)?.items[0]?.item ?? null
    // Named for the place in view, as the rail and the heading line say it: the whole smoke only at rest.
    const called = say('barCalled', { where: rest ? where(null) : said ?? where(on ?? first?.point ?? null) })
    const sig = JSON.stringify([called, on, rest, plan.map(group => [group.key, group.said, group.items.map(one => [one.item.key, one.kind.kind, one.item.signature ?? '', one.called, one.seconds ?? null, one.on])])])
    // (A clip's element that is no longer in its holder was let go by whoever keeps it: it is lacking, and asked for again.)
    const lacked = [...this.#laid.values()].some(one => one.lacks || (one.plays && one.clip?.parentElement !== one.node))
    if (sig === this.#last && !lacked) return false

    const row: HTMLElement[] = [], order: Laid[] = []
    const keptWheres = new Set<string>()
    // What the point in view did not hold a moment ago: just added there.
    const fresh: HTMLElement[] = []
    let found = false
    for (const group of plan) {
      if (group.said) {
        keptWheres.add(group.key)
        let node = this.#wheres.get(group.key)
        if (!node) this.#wheres.set(group.key, node = part('span', 'bar-where', { 'aria-hidden': 'true', dir: 'auto' }))
        if (node.textContent !== group.said) node.textContent = group.said
        row.push(node)
      }
      for (const one of group.items) {
        const before = this.#laid.get(one.item.key)
        const lacking = before?.lacks ?? false
        const laid = this.#dress(before, one.item, one.kind, one.called, one.seconds)
        if (lacking && !laid.lacks) found = true
        laid.node.toggleAttribute('data-on', one.on)
        laid.node.toggleAttribute('data-stays', group.stays)
        this.#laid.set(one.item.key, laid)
        if (!before && one.on) fresh.push(laid.node)
        row.push(laid.node)
        order.push(laid)
      }
    }
    const kept = new Set(order)
    for (const [key, one] of [...this.#laid]) if (!kept.has(one)) { this.#release(one); this.#laid.delete(key) }
    for (const [key, node] of [...this.#wheres]) if (!keptWheres.has(key)) { node.remove(); this.#wheres.delete(key) }
    setRow(this.#row, row)
    this.#order = order
    if (this.node.getAttribute('aria-label') !== called) this.node.setAttribute('aria-label', called)
    this.node.toggleAttribute('data-rest', rest)
    this.#rove()
    this.#more()
    this.#heard?.disconnect()
    for (const one of order) if (one.clip) this.#heard?.observe(one.clip, { attributes: true, attributeFilter: ['data-state'] })

    const moved = on !== this.#on || rest !== wasRest
    this.#on = on
    if (moved) {
      const mine = order.filter(one => one.node.hasAttribute('data-on')).map(one => one.node)
      // The point in view comes into sight with its name before it; with no point in view (at rest above all) the row is at its start.
      const lead = on === null ? undefined : this.#wheres.get(`/${on}`)
      if (mine.length) this.#sight(lead?.parentElement === this.#row ? lead : mine[0]!, mine[mine.length - 1]!)
      else this.#home()
    } else if (fresh.length) {
      // The place is the same and something was added to it: what was added is what comes into sight.
      this.#sight(fresh[0]!, fresh[fresh.length - 1]!)
    }
    const changed = sig !== this.#last || found
    this.#last = sig
    return changed
  }

  /** An item's press, for focus to come back to. */
  item(key: string): HTMLElement | null {
    return this.#laid.get(key)?.press ?? null
  }

  /** An item is brought into sight by the row's own offset, moved as little as can be: what was pressed is never left past the row's edge by what the press laid. */
  sight(key: string): void {
    const node = this.#laid.get(key)?.node
    if (node?.parentElement === this.#row) this.#sight(node, node)
  }

  /** A key that came while focus was in the bar. True: it was the bar's. */
  keyed(event: KeyboardEvent, rtl: boolean): boolean {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false
    const target = event.target instanceof Element ? event.target : null
    if (!target || !this.node.contains(target)) return false
    const key = event.key
    // A press is the button's own: nothing else is to take the key.
    if (key === 'Enter' || key === ' ' || key === 'Spacebar') return target.closest('button') !== null && this.node.contains(target.closest('button'))
    const within = this.#choose && this.#choose.contains(target) ? this.#choose : null
    const presses = within ? [...within.querySelectorAll<HTMLElement>('button')] : this.#order.flatMap(one => (one.press ? [one.press] : []))
    let at = presses.findIndex(one => one === target || one.contains(target))
    if (at < 0 && !within) at = presses.indexOf(this.#order.find(one => one.node.contains(target))?.press as HTMLElement)
    let to: number
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const by = (key === 'ArrowRight') !== rtl ? 1 : -1
      to = at < 0 ? (by > 0 ? 0 : presses.length - 1) : Math.max(0, Math.min(presses.length - 1, at + by))
    } else if (key === 'Home') to = 0
    else if (key === 'End') to = presses.length - 1
    else return false
    event.preventDefault()
    const next = presses[to]
    if (!next) return true
    if (!within) {
      this.#held = this.#order.find(one => one.press === next)?.item.key ?? this.#held
      this.#rove()
    }
    next.focus({ preventScroll: true })
    this.#sight(next, next)
    return true
  }

  /** The chooser is up in the row, or no more. It is a row as the bar's own is: what it cannot hold moves under a finger, and its ends are marked while there is more that way. */
  choosing(node: HTMLElement | null): void {
    const before = this.#choose
    if (before && before !== node) {
      before.onscroll = null
      this.#watch?.unobserve(before)
      if (before.parentElement === this.node) before.remove()
    }
    this.#choose = node
    this.node.toggleAttribute('data-choosing', !!node)
    if (!node) return
    if (node.parentElement !== this.node) this.node.append(node)
    node.onscroll = this.#more
    this.#watch?.observe(node)
    this.#more()
    node.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }

  drop(): void {
    this.#watch?.disconnect()
    this.#heard?.disconnect()
    this.#items = []
    this.#row.onscroll = null
    this.#row.removeEventListener('focusin', this.#focused)
    for (const one of this.#laid.values()) this.#release(one)
    this.#laid.clear()
    this.#wheres.clear()
    this.#order = []
    this.#last = ''
    this.#row.replaceChildren()
    if (this.#choose) this.#choose.onscroll = null
    if (this.#choose?.parentElement === this.node) this.#choose.remove()
    this.#choose = null
    this.node.remove()
  }

  // ── an item ──────────────────────────────────────────────────────────

  /** An item made, or made again where what it shows changed: the same element wherever it can be. */
  #dress(before: Laid | undefined, item: ScreenBarItem, kind: ScreenBarKind, called: string, seconds: number | undefined): Laid {
    const holds = plays(kind)
    // Its icon: its thing's own where it is a thing the json names, else its kind's.
    const glyph = screenBarWears(item).glyph
    let one = before && before.plays === holds ? before : undefined
    if (before && !one) this.#release(before)
    if (!one) one = holds ? this.#holder(item) : this.#button(item)
    one.item = item
    const node = one.node
    for (const [name, value] of [['data-kind', kind.kind], ['data-key', item.key], ['data-opens', kind.opens], ['aria-label', called]] as const) {
      if (node.getAttribute(name) !== value) node.setAttribute(name, value)
    }
    // What it says beside its mark: the title of a thing the data draws no mark for.
    const says = holds ? '' : screenBarSaid(item)
    const sig = JSON.stringify([kind.kind, item.signature ?? '', seconds ?? null, glyph, says])
    // (A clip's element that is no longer in its holder was let go, or stands elsewhere: it is asked for again.)
    if (sig === one.sig && !one.lacks && (!holds || one.clip?.parentElement === node)) return one
    const picture = !holds && kind.pictured && item.signature ? this.#ask.picture?.(item.signature) : undefined
    // What it lacked is still not there: it is left as it stands.
    if (sig === one.sig && !holds && !picture) return one
    one.sig = sig
    if (holds) {
      // The kind's own mark first, then the clip itself: the very element whoever keeps the clips answers.
      const mark = node.firstElementChild
      if (!(mark instanceof SVGElement)) node.prepend(drawn(glyph))
      else if (mark.firstElementChild?.getAttribute('d') !== glyph) mark.replaceWith(drawn(glyph))
      const clip = (one.clip?.parentElement === node ? one.clip : item.signature ? this.#ask.clip?.(item.signature, item.point) : undefined) ?? null
      if (clip && clip.parentElement !== node) node.append(clip)
      one.clip = clip
      one.press = clip?.querySelector<HTMLElement>('button') ?? null
      one.lacks = !clip
      return one
    }
    const shown: (Element | string)[] = []
    if (picture) {
      const thumb = part('span', 'bar-thumb', { 'aria-hidden': 'true' })
      thumb.append(picture)
      thumbShown(thumb, picture)
      shown.push(thumb)
    }
    // The kind's own mark, always: under a picture it is out of sight (the sheet), and it stands for one that never comes, so the press is never a blank.
    shown.push(drawn(glyph))
    if (says) {
      // Seen, not said twice: the item's own name says its title already.
      const said = part('span', 'bar-said', { 'aria-hidden': 'true', dir: 'auto' })
      said.textContent = says
      shown.push(said)
    }
    if (typeof seconds === 'number' && Number.isFinite(seconds)) {
      // A length reads the same way everywhere.
      const time = part('span', 'bar-time', { dir: 'ltr', 'aria-hidden': 'true' })
      time.textContent = clipTime(seconds)
      shown.push(time)
    }
    node.replaceChildren(...shown)
    one.lacks = kind.pictured && !!item.signature && !!this.#ask.picture && !picture
    return one
  }

  /** A press of the bar's own. */
  #button(item: ScreenBarItem): Laid {
    const node = part('button', 'bar-item', { type: 'button' })
    const one: Laid = { item, node, plays: false, press: node, clip: null, sig: '', lacks: false }
    node.tabIndex = -1
    node.addEventListener('click', event => {
      event.stopPropagation()
      this.#ask.pressed(one.item, node)
    })
    return one
  }

  /** What holds a clip's own element: the press is the clip's, never the bar's. */
  #holder(item: ScreenBarItem): Laid {
    const node = part('span', 'bar-item', { role: 'group' })
    return { item, node, plays: true, press: null, clip: null, sig: '', lacks: true }
  }

  /** An item leaves the row. A clip's own element is handed back as it came. */
  #release(one: Laid): void {
    if (one.plays && one.press) one.press.removeAttribute('tabindex')
    one.node.remove()
  }

  // ── the keys ─────────────────────────────────────────────────────────

  /** One press takes the Tab: the one the keys were last on, else the first. */
  #rove(): void {
    const held = this.#order.find(one => one.item.key === this.#held && one.press) ?? this.#order.find(one => one.press)
    this.#held = held?.item.key ?? null
    for (const one of this.#order) if (one.press) one.press.tabIndex = one === held ? 0 : -1
  }

  readonly #focused = (event: FocusEvent): void => {
    const target = event.target instanceof Node ? event.target : null
    const one = target && this.#order.find(laid => laid.press !== null && (laid.press === target || laid.press.contains(target)))
    if (!one || one.item.key === this.#held) return
    this.#held = one.item.key
    this.#rove()
  }

  // ── the row's own sight ──────────────────────────────────────────────

  /** A row's ends are marked while it has more that way: the bar's own row, and the chooser's while it is up. */
  readonly #more = (): void => {
    for (const row of [this.#row, this.#choose]) {
      if (!row) continue
      const over = row.scrollWidth - row.clientWidth
      const gone = Math.abs(row.scrollLeft)
      const more = over > 1 ? [gone > 1 ? 'start' : '', over - gone > 1 ? 'end' : ''].filter(Boolean).join(' ') : ''
      if (!more) row.removeAttribute('data-more')
      else if (row.getAttribute('data-more') !== more) row.setAttribute('data-more', more)
    }
  }

  /** The row is at its start again. */
  #home(): void {
    if (this.#row.scrollLeft !== 0) this.#row.scrollLeft = 0
    this.#more()
  }

  /** A run of the row, `from` to `to`, is brought into sight by the row's own offset: nothing else on the page is moved for it. */
  #sight(from: HTMLElement, to: HTMLElement): void {
    const row = from.parentElement === this.#row || this.#row.contains(from) ? this.#row : this.#choose
    if (!row) return
    const box = row.getBoundingClientRect()
    if (!(box.width > 0)) return
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect()
    const left = Math.min(a.left, b.left), right = Math.max(a.right, b.right)
    const style = getComputedStyle(row)
    const rtl = style.direction === 'rtl'
    const pad = parseFloat(style.paddingInlineStart) || 0
    const low = box.left + pad, high = box.right - pad
    const wide = right - left > high - low
    // Where it cannot all be in sight, its start is: the left where reading starts there, the right where it starts there.
    const toLeft = left - low, toRight = right - high
    let by = 0
    if (rtl) by = toRight > 0 || wide ? toRight : toLeft < 0 ? toLeft : 0
    else by = toLeft < 0 || wide ? toLeft : toRight > 0 ? toRight : 0
    if (by) row.scrollLeft += by
    this.#more()
  }
}

const seated = (mark: string): boolean => SCREEN_BAR_SEATED.includes(mark)

/** The marks, as the sheet draws them: span.C-rail-kinds, seen and not said (whoever cannot see them hears what a place holds from the rail itself). */
const marked = (marks: readonly string[]): HTMLElement => {
  const node = part('span', 'rail-kinds', { 'aria-hidden': 'true' })
  for (const one of marks) {
    const mark = document.createElement('i')
    mark.setAttribute('data-mark', one)
    node.append(mark)
  }
  return node
}

/**
 * The marks that stand OVER a tick, or null for none: the marks handed in,
 * in order, every one of them that is not seated on the tick itself (which
 * they are, each once and by rank, is worked out with no page in sight:
 * screen-bar-items.ts `screenBarTickMarks`). `fits` is how many stand one
 * over another above the rail's line before the next stands beside them:
 * where the strip is low (a fine pointer, large text) they lie side by side,
 * so a voice note or a video kept with a note is still seen before the
 * reader scrubs to it. None where there is no room at all. span.C-rail-kinds.
 */
export function drawBarMarks(marks: readonly string[], fits: number): HTMLElement | null {
  const most = Number.isFinite(fits) ? Math.max(0, Math.floor(fits)) : 0
  const over = marks.filter(one => !seated(one))
  if (!over.length || most < 1) return null
  const node = marked(over)
  // How many stand in one column (the sheet reads it).
  node.style.setProperty('--hcs-bar-fits', String(Math.min(most, over.length)))
  return node
}

/**
 * The marks that sit ON a tick, where it crosses the rail's line, or null
 * for none: those handed in that the data seats there (screen-bar.json
 * `seated`; what a point tells). They take no room among the marks over the
 * tick, so those are as wide as they ever were and never reach a neighbour
 * they did not reach before; and the seat is the same on every tick, alone
 * or under a column of other marks. span.C-rail-kinds[data-seat].
 */
export function drawBarSeated(marks: readonly string[]): HTMLElement | null {
  const on = marks.filter(seated)
  if (!on.length) return null
  const node = marked(on)
  node.setAttribute('data-seat', '')
  return node
}

export interface ScreenBarChoose { readonly node: HTMLElement; close(): void }

/**
 * What the plus offers, unfolded in the bar's row (`ScreenBar.choosing`):
 * a press for each kind, its mark and its word. `chosen` is told the kind
 * pressed. `away` is told, once, when it is given up from inside (Escape) or
 * by a press anywhere else; never after `close()`.
 */
export function openBarChoose(ask: {
  readonly kinds: readonly string[]; readonly called: string
  say(word: string, params?: Readonly<Record<string, string | number>>): string
  chosen(kind: string): void; away(): void
}): ScreenBarChoose {
  const say: Say = ask.say
  const node = part('div', 'bar-choose', { role: 'group', 'aria-label': ask.called })
  const said = part('span', 'bar-choose-said', { 'aria-hidden': 'true', dir: 'auto' })
  said.textContent = ask.called
  node.append(said)
  let done = false
  const giveUp = (): void => {
    if (done) return
    done = true
    ask.away()
  }
  for (const kind of SCREEN_BAR_KINDS.filter(one => ask.kinds.includes(one.kind)).sort((a, b) => ask.kinds.indexOf(a.kind) - ask.kinds.indexOf(b.kind))) {
    const way = part('button', 'bar-way', { type: 'button', 'data-kind': kind.kind })
    const word = document.createElement('span')
    word.textContent = say(kind.said)
    way.append(drawn(kind.glyph), word)
    way.addEventListener('click', event => {
      event.stopPropagation()
      if (!done) ask.chosen(kind.kind)
    })
    node.append(way)
  }
  const keyed = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || done) return
    event.preventDefault()
    event.stopPropagation()
    giveUp()
  }
  const elsewhere = (event: Event): void => {
    if (done || !node.isConnected) return
    if (event.target instanceof Node && node.contains(event.target)) return
    giveUp()
  }
  node.addEventListener('keydown', keyed)
  document.addEventListener('pointerdown', elsewhere, true)
  return {
    node,
    close(): void {
      done = true
      node.removeEventListener('keydown', keyed)
      document.removeEventListener('pointerdown', elsewhere, true)
      node.remove()
    },
  }
}

export interface ScreenBarCover {
  readonly node: HTMLElement
  readonly back: HTMLElement
  /** The press that makes it larger, and smaller again. */
  readonly grow: HTMLElement
  /** It is said to be over the whole surface, or over the viewport again: its press says the other way. Where it stands is its holder's. */
  full(on: boolean): void
  close(): void
}

/**
 * What stands over the viewport while a video or a picture is looked at:
 * `within` (the clip's own element whole, which for a picture kept at a
 * place is the picture whole; or a flat photograph large), the one
 * press back to the cigar, and one that makes it larger: over the whole
 * surface, which its holder sees to (`grown`, then `full`). `away` is told,
 * once, when the press or Escape inside it gives it up, or when what it
 * holds is gone from it (a picture that never came, a clip that went to
 * stand elsewhere): it never stands empty. Never after `close()`. Closing
 * takes the cover out and leaves `within` as it was handed in, for whoever
 * keeps it.
 */
export function openBarCover(ask: {
  readonly item: ScreenBarItem; readonly called: string; readonly within: HTMLElement
  say(word: string, params?: Readonly<Record<string, string | number>>): string
  away(): void
  grown?(): void
}): ScreenBarCover {
  const kind = screenBarKind(ask.item.kind)
  const node = part('div', 'cover', { role: 'group', 'aria-label': ask.called, 'data-kind': kind.kind, 'data-key': ask.item.key })
  const back = part('button', 'cover-back', { type: 'button', 'aria-label': ask.say('barBack') })
  back.append(drawn(SCREEN_BAR_GLYPHS.back))
  const grow = part('button', 'cover-grow', { type: 'button', 'aria-label': ask.say('barLarger') })
  grow.append(drawn(SCREEN_BAR_GLYPHS.larger))
  const within = part('div', 'cover-within')
  within.append(ask.within)
  node.append(back, within, grow)
  let done = false
  const giveUp = (): void => {
    if (done) return
    done = true
    ask.away()
  }
  const pressed = (event: Event): void => {
    event.stopPropagation()
    giveUp()
  }
  const keyed = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || done) return
    event.preventDefault()
    event.stopPropagation()
    giveUp()
  }
  const grew = (event: Event): void => {
    event.stopPropagation()
    if (!done) ask.grown?.()
  }
  back.addEventListener('click', pressed)
  grow.addEventListener('click', grew)
  node.addEventListener('keydown', keyed)
  // What it holds went out of it by itself: it is given up, never left standing empty.
  const emptied = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => { if (!within.childElementCount) giveUp() })
  emptied?.observe(within, { childList: true })
  return {
    node, back, grow,
    full(on: boolean): void {
      node.toggleAttribute('data-full', on)
      grow.setAttribute('aria-label', ask.say(on ? 'barSmaller' : 'barLarger'))
      grow.replaceChildren(drawn(on ? SCREEN_BAR_GLYPHS.smaller : SCREEN_BAR_GLYPHS.larger))
    },
    close(): void {
      done = true
      emptied?.disconnect()
      back.removeEventListener('click', pressed)
      grow.removeEventListener('click', grew)
      node.removeEventListener('keydown', keyed)
      node.remove()
    },
  }
}
