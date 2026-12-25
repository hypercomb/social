// revolucionstyle.com/decor/scene/pages/screen/screen-ways.ts
//
// THE WAYS OUT, on one line along the foot (journal-screen.md section 3): at
// the leading side the way back to the pages; in the middle where one is,
// "4 of 12" at rest and the entry's name while it is read (on one line, and
// on a second where one cannot hold it); at the trailing side the entry
// before and the next. Nothing floats over the page.
//
// The middle is a press too: it returns to the opening. Where neither a
// count nor a name is known it says nothing. It is never cut short and never
// runs under the ways beside it: what its room cannot hold whole gives way
// to something shorter (`short`, then `least`), and a word longer than the
// room breaks inside it.
//
// The same line serves the viewport opened to the whole surface: there the
// way out leaves the close-up, and the two at the trailing side go to the
// told thing before and the next. Which words it says is its caller's.
//
// Framework-free DOM. It says what was pressed and does nothing itself.

import { part } from './screen-parts.js'
import { screenWord, type ScreenWord } from './screen-words.js'

export type ScreenWay = 'out' | 'where' | 'before' | 'next'

const ICON: Readonly<Record<Exclude<ScreenWay, 'where'>, string>> = {
  out: 'M4 4l12 12M16 4L4 16',
  before: 'M12.5 4l-6 6 6 6',
  next: 'M7.5 4l6 6-6 6',
}

const NS = 'http://www.w3.org/2000/svg'

const drawn = (path: string): SVGElement => {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 20 20')
  svg.setAttribute('aria-hidden', 'true')
  const line = document.createElementNS(NS, 'path')
  line.setAttribute('d', path)
  svg.append(line)
  return svg
}

export interface WaysShown {
  /** What the middle says; '' for nothing. */
  readonly where: string
  /** What it says instead where it cannot hold that whole: nothing in the middle is ever cut short. */
  readonly short?: string
  /** What it says where it cannot hold that either. */
  readonly least?: string
  readonly before: boolean
  readonly next: boolean
  /** There is another entry to go to at all: without one the two ways are not drawn. */
  readonly turns: boolean
}

/** What each way is called, for one who cannot see it. */
export interface WaysWords { readonly out: ScreenWord; readonly before: ScreenWord; readonly next: ScreenWord }

const PAGE_WAYS: WaysWords = { out: 'out', before: 'before', next: 'next' }

export class ScreenWays {
  readonly node: HTMLElement
  readonly #where: HTMLButtonElement
  readonly #here: HTMLElement
  readonly #before: HTMLButtonElement
  readonly #next: HTMLButtonElement
  readonly #turn: HTMLElement
  readonly #words: WaysWords
  /** What it was last asked to show, and in what room: the same again is not laid again. */
  #last = ''

  constructor(pressed: (way: ScreenWay) => void, words: WaysWords = PAGE_WAYS) {
    this.#words = words
    const node = this.node = part('nav', 'ways')
    const button = (way: ScreenWay, name: string): HTMLButtonElement => {
      const one = part('button', name, { type: 'button', 'data-way': way }) as HTMLButtonElement
      one.addEventListener('click', event => { event.stopPropagation(); if (!one.disabled) pressed(way) })
      return one
    }
    const out = button('out', 'out')
    out.append(drawn(ICON.out))
    this.#where = button('where', 'where')
    this.#here = part('span', 'here')
    this.#where.append(this.#here)
    const turn = this.#turn = part('div', 'turn')
    this.#before = button('before', 'before')
    this.#before.append(drawn(ICON.before))
    this.#next = button('next', 'next')
    this.#next.append(drawn(ICON.next))
    turn.append(this.#before, this.#next)
    node.append(out, this.#where, turn)
    this.said()
  }

  /** The words are said again, in the language of now. */
  said(): void {
    this.#last = ''
    this.node.querySelector('[data-way="out"]')!.setAttribute('aria-label', screenWord(this.#words.out))
    this.#before.setAttribute('aria-label', screenWord(this.#words.before))
    this.#next.setAttribute('aria-label', screenWord(this.#words.next))
  }

  show(shown: WaysShown): void {
    const last = `${JSON.stringify(shown)}/${this.node.clientWidth}x${this.node.clientHeight}`
    if (last === this.#last) return
    this.#last = last
    const here = this.#here
    const say = (text: string): void => { if (here.textContent !== text) here.textContent = text }
    const runs = (): boolean => here.scrollHeight > here.clientHeight + 1 || here.scrollWidth > here.clientWidth + 1
    say(shown.where)
    for (const shorter of [shown.short, shown.least]) if (shorter !== undefined && shorter !== here.textContent && runs()) say(shorter)
    const said = !!here.textContent
    this.#where.toggleAttribute('data-none', !said)
    this.#where.tabIndex = said ? 0 : -1
    this.#turn.hidden = !shown.turns
    this.#before.disabled = !shown.before
    this.#next.disabled = !shown.next
  }
}
