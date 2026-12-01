// pools/entry-parts-tray.ts
//
// THE PARTS AN ENTRY MAY HOLD, AS A RAIL OF ICONS BESIDE AN EMPTY SURFACE
// (jwize, 2026-11-30: "a vertical side bar with icons that can be dragged onto
// the surface ... The main pane starts empty and then the user interface is
// added when the item is dragged onto the surface ... You get more details by
// clicking perhaps and include an add link in those expanded options. put the
// expanded options and description on the right side bar and have three
// columns").
//
// Three columns, and this file is the two outer ones:
//
//   THE RAIL     every part the form offers, one icon each, top to bottom. A
//                part is DRAGGED from here onto the surface, which is how it
//                joins the entry. Pressing it instead chooses it.
//   THE DETAILS  what the chosen part is, how it is written, and one press
//                that adds it (or takes it out again): the same act as the
//                drag, for a keyboard, a screen reader, or a hand that would
//                rather not drag.
//
// The middle column, the surface, is the page's own: this file is handed it
// only to know where a drag may be let go.
//
// In the hive's own words (documentation/traits.md): what a form offers are
// the traits an entry may wear, each named part is one of them, and putting
// one on the surface is choosing to fill it. This file knows none of that. It
// is given labels and says which part was added, so any feature's posting
// form can stand it beside its surface.
//
// Pure DOM, built once and updated in place. It carries no style: the page
// that mounts it styles `.hc-parts*` in its own tokens. Every word reaches the
// page as text. It registers nothing.

/** One part the form offers: its key, the words a person reads, and whether it is in the entry now. */
export interface EntryPart {
  readonly key: string
  readonly label: string
  /** What the part is for. */
  readonly description?: string
  /** How its words are written. */
  readonly how?: string
  /** It is on the surface now. */
  readonly in?: boolean
}

/** Where a dragged part was let go, in the window's own measure. */
export interface EntryPartDrop { readonly x: number; readonly y: number }

export interface EntryPartsTrayOptions {
  /** The rail's name, for a reader that cannot see it. */
  readonly title: string
  /** What the details say before a part is chosen. */
  readonly pick: string
  /** The press that adds the chosen part. */
  readonly add: string
  /** The press that takes the chosen part out again. */
  readonly remove: string
  /** What the details say of a part that is on the surface. */
  readonly inEntry: string
  /** The press that puts the details away. */
  readonly close: string
  /** The part's icon; none draws its first letter. */
  draw?(key: string): Node | null
  /** Where a dragged part may be let go. */
  readonly surface: HTMLElement
  /** A part was added: dragged onto the surface (`drop` says where) or added from the details. */
  onAdd(key: string, drop?: EntryPartDrop): void
  /** The chosen part was taken out from the details. */
  onRemove(key: string): void
}

export interface EntryPartsTrayHandle {
  /** The left column: the icons. */
  readonly rail: HTMLElement
  /** The right column: what the chosen part is, and its add press. */
  readonly details: HTMLElement
  /** Every part the form offers, in the order to show them. */
  update(parts: readonly EntryPart[]): void
  /** Show a part in the details, or none (null). */
  choose(key: string | null): void
  /** Put focus on a part's icon, or on the first one; false when there is none to take it. */
  focus(key?: string): boolean
  /** One sentence in the details, as an alert ('' takes it away): what a press could not go on without. */
  say(words: string): void
  dispose(): void
}

/** How far a pressed icon moves before it is being dragged. */
const DRAG_STARTS_AT = 6

let traysMade = 0

export function entryPartsTray(options: EntryPartsTrayOptions): EntryPartsTrayHandle {
  const doc = document
  const serial = `hc-parts-${++traysMade}`
  let disposed = false
  let parts: readonly EntryPart[] = []
  let chosen: string | null = null
  const presses = new Map<string, HTMLButtonElement>()
  const offs: (() => void)[] = []
  const on = (target: EventTarget, type: string, handler: (event: Event) => void): void => {
    target.addEventListener(type, handler)
    offs.push(() => target.removeEventListener(type, handler))
  }
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const made = doc.createElement(tag)
    made.className = className
    if (text !== undefined) made.textContent = text
    return made
  }

  // ── the rail ────────────────────────────────────────────────────────────

  const rail = el('nav', 'hc-parts')
  rail.setAttribute('aria-label', options.title)
  const list = el('ul', 'hc-parts-list')
  rail.append(list)

  // ── the details ─────────────────────────────────────────────────────────

  const details = el('aside', 'hc-parts-details')
  const heading = el('h2', 'hc-parts-title')
  heading.id = `${serial}-title`
  details.setAttribute('aria-labelledby', heading.id)
  const shut = el('button', 'hc-parts-close', '×')
  shut.type = 'button'
  shut.title = options.close
  shut.setAttribute('aria-label', options.close)
  const top = el('div', 'hc-parts-top')
  top.append(heading, shut)
  const about = el('p', 'hc-parts-about')
  const how = el('p', 'hc-parts-how')
  const standing = el('p', 'hc-parts-in', options.inEntry)
  const act = el('button', 'hc-parts-add')
  act.type = 'button'
  const said = el('p', 'hc-parts-said')
  said.setAttribute('role', 'alert')
  said.hidden = true
  details.append(top, about, how, standing, act, said)

  const drawDetails = (): void => {
    const part = parts.find(one => one.key === chosen) ?? null
    if (part) details.dataset['chosen'] = part.key
    else delete details.dataset['chosen']
    heading.textContent = part ? part.label : options.title
    shut.hidden = !part
    about.textContent = part ? part.description ?? '' : options.pick
    about.hidden = !about.textContent
    how.textContent = part?.how ?? ''
    how.hidden = !how.textContent
    standing.hidden = !part?.in
    act.hidden = !part
    act.textContent = part?.in ? options.remove : options.add
    for (const [key, press] of presses) press.setAttribute('aria-pressed', String(key === chosen))
  }

  const choose = (key: string | null): void => {
    if (disposed) return
    chosen = key !== null && parts.some(part => part.key === key) ? key : null
    drawDetails()
  }

  on(act, 'click', () => {
    const part = parts.find(one => one.key === chosen)
    if (disposed || !part) return
    if (part.in) options.onRemove(part.key)
    else options.onAdd(part.key)
  })
  on(shut, 'click', () => {
    const back = chosen ? presses.get(chosen) : undefined
    choose(null)
    back?.focus({ preventScroll: true })
  })

  // ── the drag ────────────────────────────────────────────────────────────
  //
  // Pointer events, so a finger drags as a mouse does (a touch never starts
  // the browser's own drag). The icon pressed stays where it is; a copy of it
  // follows the pointer, and the surface says it will take it.

  let drag: { key: string; x: number; y: number; ghost: HTMLElement | null; press: HTMLButtonElement } | null = null
  /** The click that ends a drag is the drag's, never a choice. */
  let dragged = false
  const point = (event: Event): EntryPartDrop => ({ x: Number((event as MouseEvent).clientX) || 0, y: Number((event as MouseEvent).clientY) || 0 })
  const over = (at: EntryPartDrop): boolean => {
    const box = options.surface.getBoundingClientRect()
    return at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom
  }
  const endDrag = (): void => {
    drag?.ghost?.remove()
    drag?.press.classList.remove('is-dragging')
    options.surface.classList.remove('is-target', 'is-over')
    drag = null
  }
  offs.push(endDrag)

  on(list, 'pointerdown', event => {
    const press = (event.target as Element | null)?.closest?.('button.hc-parts-offer') as HTMLButtonElement | null
    const key = press?.dataset['part']
    if (disposed || !press || !key || (event as MouseEvent).button > 0) return
    dragged = false
    if (parts.find(part => part.key === key)?.in) return
    drag = { key, ...point(event), ghost: null, press }
    try { press.setPointerCapture?.((event as PointerEvent).pointerId) } catch { /* a pointer that cannot be held still moves over the list */ }
  })
  on(list, 'pointermove', event => {
    if (!drag) return
    const at = point(event)
    if (!drag.ghost) {
      if (Math.hypot(at.x - drag.x, at.y - drag.y) < DRAG_STARTS_AT) return
      const ghost = drag.press.cloneNode(true) as HTMLElement
      ghost.classList.add('hc-parts-ghost')
      ghost.removeAttribute('data-part')
      ghost.setAttribute('aria-hidden', 'true')
      ghost.tabIndex = -1
      ghost.style.position = 'fixed'
      ghost.style.pointerEvents = 'none'
      rail.append(ghost)
      drag.ghost = ghost
      drag.press.classList.add('is-dragging')
      options.surface.classList.add('is-target')
    }
    drag.ghost.style.left = `${at.x}px`
    drag.ghost.style.top = `${at.y}px`
    options.surface.classList.toggle('is-over', over(at))
    event.preventDefault()
  })
  on(list, 'pointerup', event => {
    if (!drag) return
    const { key, ghost } = drag
    const at = point(event)
    endDrag()
    if (!ghost) return
    dragged = true
    if (over(at)) options.onAdd(key, at)
  })
  on(list, 'pointercancel', endDrag)
  on(list, 'click', event => {
    const press = (event.target as Element | null)?.closest?.('button.hc-parts-offer') as HTMLButtonElement | null
    const key = press?.dataset['part']
    if (disposed || !key) return
    if (dragged) { dragged = false; return }
    choose(key)
  })

  drawDetails()

  return {
    rail,
    details,
    update: next => {
      if (disposed) return
      parts = next
      presses.clear()
      const rows = parts.map(part => {
        const press = el('button', 'hc-parts-offer')
        press.type = 'button'
        press.dataset['part'] = part.key
        press.title = part.label
        press.classList.toggle('is-in', !!part.in)
        const mark = el('span', 'hc-parts-mark')
        mark.setAttribute('aria-hidden', 'true')
        const drawn = options.draw?.(part.key) ?? null
        if (drawn) mark.append(drawn)
        else mark.textContent = [...part.label.trim()][0] ?? ''
        const words = el('span', 'hc-parts-words', part.label)
        press.append(mark, words)
        presses.set(part.key, press)
        const row = el('li', 'hc-parts-row')
        row.append(press)
        return row
      })
      list.replaceChildren(...rows)
      if (chosen !== null && !parts.some(part => part.key === chosen)) chosen = null
      drawDetails()
    },
    choose,
    focus: key => {
      const press = (key ? presses.get(key) : undefined) ?? presses.values().next().value
      if (disposed || !press) return false
      press.focus({ preventScroll: true })
      return true
    },
    say: words => {
      said.textContent = words
      said.hidden = !words
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      for (const off of offs.splice(0)) off()
      presses.clear()
    },
  }
}
