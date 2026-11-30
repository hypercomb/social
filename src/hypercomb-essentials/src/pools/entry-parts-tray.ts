// pools/entry-parts-tray.ts
//
// THE PARTS AN ENTRY MAY HOLD, OFFERED BESIDE IT (jwize, 2026-11-29: "a
// compact view where you can pull on artifacts from a sidebar and then when
// you add them then they become part of your menu rather than this fixed menu
// ... a pattern that we would follow for all application posts").
//
// A posting form used to draw every section its template names, in the
// template's order, whether the poster wanted it or not. Now the form opens
// small and this tray stands beside it: one press for each part still on
// offer. A part pulled in leaves the tray and joins the entry; taken out of
// the entry, it is on offer again.
//
// In the hive's own words (documentation/traits.md): what a form offers are
// the traits an entry may wear, each named part is one of them, and pulling
// one in is choosing to fill it. This file knows none of that. It is given
// labels and says which was pressed, so any feature's posting form can stand
// it beside its fields.
//
// Pure DOM, built once and updated in place. It carries no style: the page
// that mounts it styles `.hc-parts*` in its own tokens. Every word reaches the
// page as text. It registers nothing.

/** One part on offer: its key, the words a person reads, and what it is for. */
export interface EntryPart {
  readonly key: string
  readonly label: string
  readonly hint?: string
}

export interface EntryPartsTrayOptions {
  /** The tray's heading. */
  readonly title: string
  /** What stands in the tray once every part is in the entry. */
  readonly allIn: string
  /** The press's name for a reader that cannot see it: "Add The story". */
  addWords(label: string): string
  /** A part was pulled in. */
  onAdd(key: string): void
}

export interface EntryPartsTrayHandle {
  readonly element: HTMLElement
  /** The parts still on offer, in the order to show them. */
  update(parts: readonly EntryPart[]): void
  /** Put focus on a part's press, or on the first one; false when there is none to take it. */
  focus(key?: string): boolean
  /** One sentence under the offers, as an alert ('' takes it away): what a press could not go on without. */
  say(words: string): void
  dispose(): void
}

let traysMade = 0

export function entryPartsTray(options: EntryPartsTrayOptions): EntryPartsTrayHandle {
  const doc = document
  const serial = `hc-parts-${++traysMade}`
  let disposed = false
  const presses = new Map<string, HTMLButtonElement>()

  const root = doc.createElement('aside')
  root.className = 'hc-parts'
  const title = doc.createElement('h2')
  title.className = 'hc-parts-title'
  title.id = `${serial}-title`
  title.textContent = options.title
  root.setAttribute('aria-labelledby', title.id)
  const list = doc.createElement('ul')
  list.className = 'hc-parts-list'
  const allIn = doc.createElement('p')
  allIn.className = 'hc-parts-all'
  allIn.textContent = options.allIn
  allIn.hidden = true
  const said = doc.createElement('p')
  said.className = 'hc-parts-said'
  said.setAttribute('role', 'alert')
  said.hidden = true
  root.append(title, list, allIn, said)

  const onPress = (event: Event): void => {
    if (disposed) return
    const press = (event.target as Element | null)?.closest?.('button.hc-parts-offer') as HTMLButtonElement | null
    const key = press?.dataset['part']
    if (key) options.onAdd(key)
  }
  list.addEventListener('click', onPress)

  return {
    element: root,
    update: parts => {
      if (disposed) return
      presses.clear()
      const rows = parts.map(part => {
        const press = doc.createElement('button')
        press.type = 'button'
        press.className = 'hc-parts-offer'
        press.dataset['part'] = part.key
        press.setAttribute('aria-label', options.addWords(part.label))
        if (part.hint) press.title = part.hint
        const mark = doc.createElement('span')
        mark.className = 'hc-parts-mark'
        mark.setAttribute('aria-hidden', 'true')
        mark.textContent = '+'
        const words = doc.createElement('span')
        words.className = 'hc-parts-words'
        words.textContent = part.label
        press.append(mark, words)
        presses.set(part.key, press)
        const row = doc.createElement('li')
        row.append(press)
        return row
      })
      list.replaceChildren(...rows)
      list.hidden = !rows.length
      allIn.hidden = rows.length > 0
    },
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
      disposed = true
      list.removeEventListener('click', onPress)
      presses.clear()
    },
  }
}
