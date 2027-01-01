// celebration/celebration-list.ts
//
// EVERY PAGE AT ONCE (jwize, 2026-12-24: "list icons or rows for all entries
// mode"). The journal's strip is swiped a page at a time; a celebration may
// hold a great many, so its All entries opens on a list of them: a row each,
// with a small picture of it (its first photograph, else the first letter of
// who signed it), who signed it, a line of what they wrote, and what it is,
// its day and who offers it. A row pressed turns the strip to that page.
//
// The strip says which pages there are and takes the press (its `PagesIndex`);
// what a row says beyond the name is the celebration's own page, asked for by
// signature. Nothing here reads a host: the pages are the ones already read.

import type { PagesIndex, PagesIndexRow } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'

/** What a row says of a page beyond its name. */
export interface ListedPage {
  /** What it is, in the reader's language: Memory, Message. */
  readonly kind: string
  /** What was written, from its start. */
  readonly says: string
  /** Its first picture, by signature, and the hosts that offer it. */
  readonly picture?: string
  readonly hosts?: readonly string[]
}

export interface CelebrationListOptions {
  /** A page by its signature; null where it is not known (a row still says its name and day). */
  about(sig: string): ListedPage | null
  /** A picture as an address to show; '' where it cannot be had. */
  pictureSrc(sig: string, hosts: readonly string[]): Promise<string>
  /** Open what a row names, at a place of its own: the strip then has no page of it. */
  open?(sig: string): void
  /** What takes a row off the list, where the reader may; null for one they may not. */
  off?(sig: string): { readonly label: string; readonly ask: string; act(): Promise<boolean> } | null
  /** The strip's own words for a list with nothing in it, one still asked for, and hosts that did not answer. */
  readonly words: { readonly none: string; readonly busy: string; readonly unreached: string; readonly shared: string; readonly untitled: string }
  readonly locale?: string
}

/** The most of a page a row shows. */
const SAYS_MOST = 160

const day = (when: number, locale: string | undefined): string => {
  if (!when) return ''
  const at = new Date(when * 1000)
  try { return at.toLocaleDateString(locale || undefined, { dateStyle: 'long' }) } catch { return at.toLocaleDateString() }
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = `hc-cel-${part}`
  if (text !== undefined) node.textContent = text
  return node
}

/** The first letter of a name, as a face is marked with it. */
export const initialOf = (title: string): string => [...title.trim()][0]?.toLocaleUpperCase() ?? ''

/** One line of what was written: its start, on one line, no longer than a row holds. */
export function listedSays(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const cut = [...flat]
  return cut.length > SAYS_MOST ? `${cut.slice(0, SAYS_MOST).join('').trimEnd()}\u2026` : flat
}

export function celebrationList(o: CelebrationListOptions): PagesIndex {
  const element = el('div', 'list')
  // A picture is asked for once, however often the list is laid.
  const pictures = new Map<string, Promise<string>>()
  let says = ''

  const face = (title: string, about: ListedPage | null): HTMLElement => {
    const node = el('i', 'face', initialOf(title))
    node.setAttribute('aria-hidden', 'true')
    const sig = about?.picture
    if (!sig) return node
    let asked = pictures.get(sig)
    if (!asked) pictures.set(sig, asked = o.pictureSrc(sig, about.hosts ?? []).catch(() => ''))
    void asked.then(src => {
      if (!src) return
      const img = document.createElement('img')
      img.alt = ''
      img.src = src
      node.replaceChildren(img)
    })
    return node
  }

  const row = (one: PagesIndexRow): HTMLElement => {
    const about = one.sig ? o.about(one.sig) : null
    const title = one.title || o.words.untitled
    const button = el('button', 'entry')
    button.type = 'button'
    button.addEventListener('click', event => { event.stopPropagation(); if (o.open && one.sig) o.open(one.sig); else one.go() })
    const words = el('span', 'entry-words')
    words.append(el('b', 'entry-name', title))
    if (about?.says) words.append(el('em', 'entry-says', listedSays(about.says)))
    const where = [about?.kind ?? '', day(one.when, o.locale), one.by || (one.mine && one.posted ? o.words.shared : '')].filter(Boolean)
    if (where.length) words.append(el('small', 'entry-where', where.join(' \u00b7 ')))
    button.append(face(title, about), words)
    const item = document.createElement('li')
    item.append(button)
    const off = one.sig ? o.off?.(one.sig) : null
    if (off) {
      // Asked first: a second press takes it off.
      const take = el('button', 'entry-off', off.label)
      take.type = 'button'
      take.setAttribute('aria-label', `${off.label}: ${title}`)
      let sure = false
      take.addEventListener('blur', () => { sure = false; take.textContent = off.label })
      take.addEventListener('click', event => {
        event.stopPropagation()
        if (!sure) { sure = true; take.textContent = off.ask; return }
        take.disabled = true
        void off.act().then(gone => { if (gone) item.remove(); else { take.disabled = false; sure = false; take.textContent = off.label } })
      })
      item.append(take)
    }
    return item
  }

  return {
    element,
    lay(rows, state): void {
      const next = JSON.stringify([state, rows.map(one => [one.sig, one.title, one.when, one.by, one.mine, one.posted, one.sig ? o.about(one.sig) : null])])
      if (next === says) return
      says = next
      const held = element.contains(document.activeElement) ? [...element.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1
      const list = document.createElement('ul')
      list.append(...rows.map(row))
      const said = state === 'busy' ? o.words.busy : state === 'unreached' ? o.words.unreached : rows.length ? '' : o.words.none
      element.replaceChildren(...(rows.length ? [list] : []), ...(said ? [el('p', 'list-said', said)] : []))
      // Laid again under a finger or a key, the row that was held is held.
      if (held >= 0) element.querySelectorAll('button')[Math.min(held, rows.length - 1)]?.focus({ preventScroll: true })
    },
  }
}
