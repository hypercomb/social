// revolucionstyle.com/decor/scene/pages/journal-pages.ts
//
// THE JOURNAL AS PAGES, on every surface (D-49; at phone width first, D-47,
// jwize 2026-12-23: "the text needs to be larger that's why we need to always
// be in the full view of the journal or in the icon view or the List view",
// "there's no kind of scattered view anymore"). Over the room, taking the
// whole surface, two tabs:
//
//   JOURNAL     the entry, one of three ways:
//     Page      the full scroll and nothing beside it: the words set large to
//               be read. No pen is down until the words are pressed.
//     Icons     a launcher, four across, over the whole surface: every thing
//               the room has. A press opens that thing's own picker. The
//               buttons and the page are never up together (jwize 2026-12-23:
//               "full screen", "mutually exclusive"), nor while it is written.
//     List      everything there is to add, down one scroll, to be ticked.
//               Done comes back to the page.
//   COMMUNITY   everyone's entries, or the chat; whichever was left stands
//     Everyone  the public list, always from its top, under the same icons
//     Waiting   on the owner's hive: what visitors sent, to be read, and
//               published or not (D-52)
//     Chat      an interview: it asks about one part after another, and what
//               is answered is written on the page
//
// The tab, and which of Everyone and Chat, are sticky (pages-keep.ts).
//
// NOTHING IS KEPT HERE. The entry is its words (pages-model.ts); every way of
// adding to them goes through the scene (`PagesRoom`), which writes them as
// the desk does. The pickers are the room's own, opened over this layer. The
// chat answers from the parts and their choices alone; where the participant
// has a model of their own, what they type is read by it (`PagesRoom.hear`).

import { WritingAids, glyphPicture, type WritingAid, type WritingGlyphPart } from '../writing/writing-aids.js'
import { sceneSheet } from '../scene-host.js'
import { keepStanding, standingKept, standingNow } from './pages-keep.js'
import {
  COMMUNITY_VIEWS, JOURNAL_TABS, JOURNAL_VIEWS, interviewNext, pageLines, pageSays, withStory,
  type Heard, type PagePart, type PagesStanding,
} from './pages-model.js'
import { PAGES_ATTRIBUTE, PAGES_CLASS as C, PAGES_CSS } from './pages-sheet.js'
import { pagesQuestion, pagesWord as say, type PagesWord } from './pages-words.js'

/** One answer a thing offers. */
export interface PagesChoice { readonly label: string; readonly id?: string }

/** A thing in the room, as these views offer it. */
export interface PagesThing extends PagePart {
  /** It shows the earlier entries: over the pages, that is their own tab. */
  readonly earlier?: boolean
  /** Its short name, under its icon. */
  readonly called: string
  readonly glyph?: readonly WritingGlyphPart[]
  /** It writes a part, or names the cigar: it has answers to tick, and the chat asks about it. */
  readonly tells: boolean
  /** Its answers are chosen in a picker of its own, never as rows (the flavour wheel). */
  readonly own?: boolean
  choices(): Promise<readonly PagesChoice[]>
}

/** What the entry holds beside its words. */
export interface PagesKept {
  /** Its marks out of `of`; `name`: the thing that sets them. */
  readonly marks: { readonly name: string; readonly of: number; readonly rows: readonly { readonly called: string; readonly mark: number; readonly said: string }[] } | null
  readonly pictures: { readonly name: string; readonly sigs: readonly string[] }
  /** The things that have told the entry something this way. */
  readonly said: ReadonlySet<string>
}

/** One of the participant's entries, as the list shows it. */
export interface PagesEntry {
  readonly entry: readonly string[]
  readonly title: string
  /** Whole seconds since 1970; 0 where it is not known. */
  readonly when: number
  readonly posted: boolean
  readonly open: boolean
  /** Where one sent to the site stands. */
  readonly sent?: PagesSent
}

/** Where an entry sent to the site stands: with its owner; changed here since; looked at by them. */
export type PagesSent = 'waiting' | 'changed' | 'seen'

/** Sending the entry on the page to the site it is written on. */
export interface PagesSends {
  /** The site, and where the entry stands with it; null where there is nothing to send, or nobody to take it. */
  at(): Promise<{ readonly host: string; readonly standing: PagesSent | null } | null>
  send(): Promise<'sent' | 'long' | 'full' | 'closed' | 'unreached'>
}

/** An entry a visitor sent, as its reader sees it. */
export interface PagesWaitingEntry {
  readonly title: string
  readonly when: number
  readonly words: string
  readonly marks: PagesKept['marks']
}

/** `reason`: in words, '' where there is none to give. `kept`: it is in the owner's entries, not published. */
export type PagesDone = { readonly ok: true } | { readonly ok: false; readonly reason: string; readonly kept?: boolean }

/** What visitors sent to the owner's site, and what the owner does with it. */
export interface PagesWaiting<W extends PagesWaitingEntry = PagesWaitingEntry> {
  read(): Promise<{
    readonly state: 'unpublished' | 'unreached' | 'off' | 'open' | 'closed'
    readonly page: string
    /** When it stops by itself, whole seconds. */
    readonly until: number
    readonly entries: readonly W[]
    /** How many this device could not open. */
    readonly closed: number
  }>
  /** Take entries from visitors, or no more. */
  take(): Promise<PagesDone>
  stop(): Promise<PagesDone>
  publish(one: W): Promise<PagesDone>
  /** Whether one waits: false takes it off the list, true puts it back. */
  waits(one: W, on: boolean): Promise<PagesDone>
}

/** The participant's entries, and what is done with one. `G`: what puts one back. */
export interface PagesEntries<G = never> {
  list(): Promise<readonly PagesEntry[]>
  /** Show an entry on the page; null, a new one. Resolves once it is there. */
  open(entry: readonly string[] | null): Promise<void>
  /** Take one off; null where it stayed. `left`: the site it was sent to keeps its copy. */
  remove(entry: readonly string[]): Promise<(G & { readonly left?: boolean }) | null>
  restore(gone: G): Promise<boolean>
  /** Where what is written stays. */
  stays(): 'hive' | 'device' | 'visit'
}

/** What the views need of the scene. */
export interface PagesRoom {
  readonly host: HTMLElement
  /** The place whose entry this is. */
  readonly place: string
  /** The things in the room, once each, in its order. */
  things(): readonly PagesThing[]
  /** The writing box's aids: the answers offered while words are typed. */
  aids(): readonly WritingAid[]
  /** The words are here: until then the page is neither shown as empty nor asked about. */
  readonly ready: Promise<void>
  words(): string
  /** What the entry holds beside them, a picture by its signature, and a way to be told when any of it changes. */
  kept?(): PagesKept
  picture?(sig: string): Promise<Blob | null>
  watch?(change: () => void): () => void
  /** Take a picture out of the entry. */
  takeOff?(sig: string): void
  /** The participant's entries, where they can be looked after. */
  readonly entries?: PagesEntries<any> | undefined
  /** Where the entry on the page can be sent to the site. */
  readonly sends?: PagesSends | undefined
  /** What waits for the participant, on their own site. */
  readonly waiting?: PagesWaiting<any> | undefined
  /** Put words on the page, and keep them. */
  write(words: string): void
  /** Open a thing, as a press on it in the room. */
  open(name: string): void
  /** Write one answer of a thing, or take it off. */
  choose(name: string, choice: PagesChoice, on: boolean): void
  /** Whether the participant may write here. */
  readonly writes: boolean
  /** Whether the frame has a way out in its corner. */
  readonly leaves: boolean
  /** Everyone's entries, put into `parent`; answers the way to take them down. */
  everyone(parent: HTMLElement, write: () => void): Promise<() => void>
  /** Read what was typed with the participant's own model; null where there is none. */
  hear?(typed: string): Promise<Heard | null>
}

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** The most answers shown for one thing before "Show all", and in the chat. */
const ROWS_FIRST = 6
const CHAT_ANSWERS = 8

type Attributes = Record<string, string | undefined>
function make<K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text?: string, attributes: Attributes = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (part) node.className = `${C}-${part}`
  if (text !== undefined) node.textContent = text
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(name, value)
  return node
}

function press(part: string, text: string | undefined, act: (event: MouseEvent) => void, attributes: Attributes = {}): HTMLButtonElement {
  const button = make('button', part, text, attributes)
  button.type = 'button'
  button.addEventListener('click', event => { event.stopPropagation(); act(event) })
  return button
}

export class JournalPages {
  readonly #room: PagesRoom
  readonly #root: HTMLElement
  readonly #top: HTMLElement
  readonly #body: HTMLElement
  readonly #tabs: HTMLElement
  #standing: PagesStanding
  /** Which view is drawn, so words written elsewhere are told only to it. */
  #refresh: (() => void) | null = null
  #everyoneOff: (() => void) | null = null
  /** The box being typed in, and the way to put it down. */
  #editing: { done(): void } | null = null
  #turn = 0
  #ready = false
  #unwatch: (() => void) | null = null
  /** Each picture shown, once read. */
  readonly #pictures = new Map<string, Promise<string | null>>()
  // The chat, for as long as the journal is up.
  readonly #said: { by: 'journal' | 'you'; text: string }[] = []
  readonly #passed = new Set<string>()
  #asked: PagesThing | null = null

  constructor(room: PagesRoom) {
    this.#room = room
    this.#standing = standingNow(room.place)
    sceneSheet(room.host, 'pages', PAGES_CSS)
    const root = this.#root = make('div', '')
    root.className = C
    if (room.leaves) root.dataset['leave'] = ''
    this.#top = make('div', 'top')
    this.#body = make('div', 'body')
    this.#tabs = make('div', 'tabs', undefined, { role: 'tablist' })
    root.append(this.#top, this.#body, this.#tabs)
    // A press on this layer is never the room's beneath it.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove'] as const) {
      root.addEventListener(type, event => event.stopPropagation(), { passive: true })
    }
    room.host.appendChild(root)
    room.host.setAttribute(PAGES_ATTRIBUTE, '')
    this.#draw()
    this.#unwatch = room.watch?.(() => this.#refresh?.()) ?? null
    void room.ready.catch(() => undefined).then(() => {
      this.#ready = true
      if (!root.isConnected) return
      // Only the chat waited to be drawn; anything else is told, and stays as it stands.
      if (this.#standing.tab === 'community' && this.#standing.community === 'chat') this.#draw()
      else this.#refresh?.()
    })
    const first = this.#standing
    void standingKept(room.place).then(kept => {
      if (root.isConnected && this.#standing === first && (kept.tab !== first.tab || kept.community !== first.community)) {
        this.#standing = kept
        this.#draw()
      }
    })
  }

  /** What is on the page changed (a picker wrote, the entry was read). */
  changed(): void { this.#refresh?.() }

  /** One step back: the pen down, else to the page. False where the page already stands. */
  back(): boolean {
    if (this.#editing) { this.#editing.done(); return true }
    if (this.#standing.tab === 'journal' && this.#standing.view === 'page') return false
    this.#stand({ tab: 'journal', view: 'page' })
    return true
  }

  /** Another level is about to lie over these views: the pen is put down, and
   *  they wait as they stand. */
  rest(): void { this.#editing?.done() }

  /** Write on the page: over all of it, in large type. The rail is the bar
   *  over it here (move a line, Done); its icons are the Icons view's. */
  edit(opening?: string): void {
    if (!this.#room.writes || !this.#ready || this.#editing) return
    if (this.#standing.tab !== 'journal' || this.#standing.view !== 'page') this.#stand({ tab: 'journal', view: 'page' })
    const area = make('div', 'edit')
    const box = document.createElement('textarea')
    box.value = opening ?? this.#room.words()
    box.placeholder = say('invite')
    box.setAttribute('aria-label', say('write'))
    area.append(box)
    this.#body.append(area)
    this.#root.dataset['editing'] = ''
    let up = true
    const aids = this.#room.aids()
    let help: WritingAids | null = null
    const done = (): void => {
      if (!up) return
      up = false
      this.#editing = null
      help?.drop()
      const words = box.value.replace(/\s+$/, '')
      area.remove()
      delete this.#root.dataset['editing']
      if (words !== this.#room.words()) this.#room.write(words)
      this.#refresh?.()
    }
    this.#editing = { done }
    help = new WritingAids(area, box, aids, {
      rail: say('add'), offered: say('answers'), up: say('up'), down: say('down'), done: say('done'),
    }, done)
    help.stand(0)
    // Written at the foot of the page: that line stays in sight over the answers offered.
    box.addEventListener('input', () => {
      if (box.selectionEnd !== box.value.length) return
      const foot = box.scrollHeight - (parseFloat(getComputedStyle(box).paddingBottom) || 0)
      box.scrollTop = Math.max(box.scrollTop, foot + 8 - box.clientHeight)
    })
    box.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation() })
    box.addEventListener('blur', done)
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }

  /** Take the views down; what was being typed is kept. */
  drop(): void {
    this.#editing?.done()
    this.#leave()
    this.#unwatch?.()
    for (const shown of this.#pictures.values()) void shown.then(url => { if (url) URL.revokeObjectURL(url) })
    this.#pictures.clear()
    this.#root.remove()
    this.#room.host.removeAttribute(PAGES_ATTRIBUTE)
  }

  // ── which view stands ───────────────────────────────────────────────

  #stand(next: Partial<PagesStanding>): void {
    this.#editing?.done()
    this.#standing = { ...this.#standing, ...next }
    keepStanding(this.#standing, this.#room.place)
    this.#draw()
  }

  #leave(): void {
    this.#turn++
    this.#refresh = null
    this.#everyoneOff?.()
    this.#everyoneOff = null
  }

  #switch<T extends string>(into: HTMLElement, list: readonly T[], now: T, word: (one: T) => PagesWord, chose: (one: T) => void): void {
    into.replaceChildren(...list.map(one =>
      press('', say(word(one)), () => chose(one), { role: 'tab', 'aria-selected': String(one === now), 'data-view': one })))
  }

  #draw(): void {
    this.#leave()
    const { view } = this.#standing
    const community = this.#standing.community === 'waiting' && !this.#room.waiting ? 'everyone' : this.#standing.community
    const tab = this.#standing.tab === 'entries' && !this.#lists ? 'journal' : this.#standing.tab
    this.#switch(this.#tabs, JOURNAL_TABS.filter(one => one !== 'entries' || this.#lists), tab, one => one, one => this.#stand({ tab: one, view: 'page' }))
    const bar = make('div', 'switch', undefined, { role: 'tablist' })
    if (tab === 'journal') this.#switch(bar, JOURNAL_VIEWS, view, one => one, one => this.#stand({ view: one }))
    else this.#switch(bar, COMMUNITY_VIEWS.filter(one => one !== 'waiting' || this.#room.waiting), community, one => one, one => this.#stand({ community: one }))
    // A reader who may not write has one way to see the entry: the page.
    const fresh = press('press', say('new'), () => this.#begin(), { 'data-main': '' })
    this.#top.replaceChildren(...(tab === 'entries' ? [fresh] : tab === 'journal' && !this.#room.writes ? [] : [bar]))
    this.#top.hidden = tab === 'journal' && !this.#room.writes && !this.#room.leaves
    this.#body.replaceChildren()
    if (tab === 'entries') this.#entries()
    else if (tab === 'community') {
      if (community === 'chat') this.#chat()
      else if (community === 'waiting') this.#waits()
      else this.#everyone()
      if (community !== 'waiting' && this.#room.waiting) this.#count()
    }
    else if (view === 'icons' && this.#room.writes) this.#icons()
    else if (view === 'list' && this.#room.writes) this.#list()
    else this.#page()
  }

  // ── icons ───────────────────────────────────────────────────────────

  #icon(thing: PagesThing): HTMLButtonElement {
    const button = press('icon', undefined, () => {
      if (this.#lists && thing.earlier) this.#stand({ tab: 'entries' })
      else this.#room.open(thing.name)
    }, { 'data-name': thing.name })
    const plate = document.createElement('i')
    plate.appendChild(glyphPicture(thing.glyph, thing.called.trim().charAt(0).toUpperCase()))
    button.append(plate, make('span', '', thing.called))
    return button
  }

  /** Mark the icons whose part the page already says. */
  #mark(within: HTMLElement): void {
    const things = this.#room.things(), words = this.#room.words(), kept = this.#room.kept?.().said
    for (const button of within.querySelectorAll<HTMLElement>(`.${C}-icon[data-name]`)) {
      const thing = things.find(one => one.name === button.dataset['name'])
      button.toggleAttribute('data-said', !!thing && (!!kept?.has(thing.name) || thing.tells && pageSays(words, thing, things)))
    }
  }

  #icons(): void {
    const grid = make('div', 'view')
    const cells = make('div', 'grid')
    cells.append(...this.#room.things().map(thing => this.#icon(thing)))
    grid.append(cells)
    this.#body.append(grid)
    this.#refresh = () => this.#mark(grid)
    this.#refresh()
  }

  // ── the participant's entries ───────────────────────────────────────

  get #lists(): boolean { return this.#room.writes && !!this.#room.entries }

  /** Another entry, or a new one, on the page. */
  #begin(entry: readonly string[] | null = null): void {
    const turn = this.#turn
    // What the chat heard was about the entry before it.
    this.#said.length = 0
    this.#passed.clear()
    this.#asked = null
    void this.#room.entries!.open(entry).catch(() => undefined).then(() => {
      if (turn === this.#turn && this.#root.isConnected) this.#stand({ tab: 'journal', view: 'page' })
    })
  }

  #day(when: number): string {
    if (!when) return ''
    const at = new Date(when * 1000)
    try { return at.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'long' }) } catch { return at.toLocaleDateString() }
  }

  #entries(): void {
    const turn = this.#turn, entries = this.#room.entries!
    const view = make('div', 'view')
    view.classList.add(`${C}-entries`)
    this.#body.append(view)
    const row = (one: PagesEntry): HTMLElement => {
      const line = make('div', 'entry', undefined, one.open ? { 'data-open': '' } : {})
      const title = one.title || say('untitled')
      const show = (): void => {
        const read = press('entry-read', undefined, () => this.#begin(one.entry), one.open ? { 'aria-current': 'true' } : {})
        read.append(make('b', '', title), make('em', '', [this.#day(one.when), one.posted ? say('posted') : one.sent ? say(`sent.${one.sent}.short`) : ''].filter(Boolean).join(' · ')))
        line.replaceChildren(read, press('entry-off', '\u00d7', ask, { 'aria-label': `${say('remove')}: ${title}` }))
      }
      const ask = (): void => {
        const keep = press('press', say('keep'), () => { show(); line.querySelector<HTMLElement>('button:last-child')?.focus() })
        line.replaceChildren(
          make('p', '', say(one.posted ? 'remove.posted' : one.sent && one.sent !== 'seen' ? 'remove.sent' : 'remove.ask', { title })),
          press('press', say('remove'), () => { void off() }, { 'data-main': '' }), keep)
        keep.focus()
      }
      const off = async (): Promise<void> => {
        for (const button of line.querySelectorAll('button')) button.disabled = true
        const gone = await entries.remove(one.entry).catch(() => null)
        if (turn !== this.#turn) return
        if (!gone) { line.replaceChildren(make('p', '', say('remove.stayed', { title })), press('press', say('keep'), show)); return }
        const back = press('press', say('undo'), () => {
          back.disabled = true
          void entries.restore(gone).catch(() => false).then(done => { if (turn === this.#turn) { if (done) draw(); else back.disabled = false } })
        })
        line.replaceChildren(make('p', '', say(gone.left ? 'removed.left' : 'removed', { title })), back)
        back.focus()
      }
      show()
      return line
    }
    const draw = (): void => {
      void entries.list().catch(() => null).then(list => {
        if (turn !== this.#turn) return
        const stays = entries.stays()
        view.replaceChildren(
          ...(list === null ? [make('p', 'invite', say('unreached'))] : list.length ? list.map(row) : [make('p', 'invite', say('entries.none'))]),
          ...(stays === 'hive' ? [] : [make('p', 'note', say(stays === 'device' ? 'stays.device' : 'stays.visit'))]))
      })
    }
    draw()
  }

  // ── the page ────────────────────────────────────────────────────────

  #page(): void {
    const view = make('article', 'view')
    const read = make('div', 'read')
    view.append(read)
    view.addEventListener('click', () => { if (!globalThis.getSelection?.()?.toString()) this.edit() })
    this.#body.append(view)
    const sending = this.#room.sends ? this.#sending(this.#room.sends) : null
    this.#refresh = () => {
      read.replaceChildren(...(this.#ready ? this.#set(this.#room.words(), sending?.node) : []))
      if (this.#ready) sending?.look()
    }
    this.#refresh()
  }

  /** Under the entry: send it to the site it was written on, and where it stands there. */
  #sending(sends: PagesSends): { readonly node: HTMLElement; look(): void } {
    const turn = this.#turn
    const node = make('div', 'send', undefined, { 'aria-live': 'polite' })
    node.addEventListener('click', event => event.stopPropagation())
    // While it asks or sends, a change on the page does not redraw it.
    let busy = false, looked = 0
    const look = (): void => {
      if (busy) return
      const mine = ++looked
      void sends.at().catch(() => null).then(at => {
        if (turn !== this.#turn || busy || mine !== looked) return
        if (!at) { node.replaceChildren(); return }
        const { host, standing } = at
        node.replaceChildren(
          ...(standing ? [make('p', '', say(`sent.${standing}`, { host }))] : []),
          ...(standing === 'waiting' || standing === 'seen' ? [] : [
            press('press', standing ? say('send.again') : say('send', { host }), () => ask(host), { 'data-main': '' })]))
      })
    }
    const again = (): void => { busy = false; look() }
    const ask = (host: string): void => {
      busy = true
      const yes = press('press', say('send.yes'), () => { void go(host) }, { 'data-main': '' })
      node.replaceChildren(
        make('p', '', say('send.ask', { host })),
        ...(this.#room.kept?.().pictures.sigs.length ? [make('p', '', say('send.pictures'))] : []),
        yes, press('press', say('send.no'), again))
      yes.focus()
      yes.scrollIntoView?.({ block: 'nearest' })
    }
    const go = async (host: string): Promise<void> => {
      node.replaceChildren(make('p', '', say('send.going')))
      const came = await sends.send().catch(() => 'unreached' as const)
      if (turn !== this.#turn) return
      if (came === 'sent') { again(); return }
      node.replaceChildren(make('p', '', say(`send.${came}`, { host })), press('press', say('send.back'), again))
    }
    return { node, look }
  }

  /** A line of the page that is one thing's: a press opens it. */
  #line(name: string, inside: readonly Node[], fixed = false): HTMLElement {
    const line = this.#room.writes && !fixed ? press('part', undefined, () => this.#room.open(name)) : make('div', 'part')
    line.append(...inside)
    return line
  }

  /** The entry's marks, and its pictures, set among its words. */
  #marks({ marks }: Pick<PagesKept, 'marks'>, fixed = false): HTMLElement[] {
    if (!marks) return []
    const rows = marks.rows.map(row => {
      const said = make('span', 'mark', undefined, { 'aria-label': row.said, role: 'img' })
      const dots = make('i', '')
      dots.append(...Array.from({ length: marks.of }, (_, at) => make('s', '', undefined, at < row.mark ? { 'data-on': '' } : {})))
      said.append(make('em', '', row.called), dots)
      return said
    })
    const called = this.#room.things().find(one => one.name === marks.name)?.called ?? ''
    return [this.#line(marks.name, [...(called ? [make('b', '', called)] : []), ...rows], fixed)]
  }

  #shown(kept: PagesKept): HTMLElement[] {
    const { name, sigs } = kept.pictures
    const read = this.#room.picture
    if (!read) return []
    const called = this.#room.things().find(one => one.name === name)?.called ?? ''
    return sigs.map(sig => {
      const image = make('img', 'picture', undefined, { alt: called })
      let url = this.#pictures.get(sig)
      if (!url) this.#pictures.set(sig, url = read(sig).then(blob => blob ? URL.createObjectURL(blob) : null).catch(() => null))
      const line = make('div', 'photo')
      line.append(this.#line(name, [image]))
      if (this.#room.writes && this.#room.takeOff) {
        line.append(press('photo-off', '\u00d7', () => this.#room.takeOff!(sig), { 'aria-label': `${say('remove')}: ${called}` }))
      }
      void url.then(at => { if (at) image.src = at; else line.remove() })
      return line
    })
  }

  /** The words, set to be read. */
  #set(words: string, sending?: HTMLElement): HTMLElement[] {
    const lines = pageLines(words, this.#room.things())
    const kept = this.#room.kept?.()
    const marks = kept ? this.#marks(kept) : [], pictures = kept ? this.#shown(kept) : []
    if (!lines.length && !marks.length && !pictures.length) {
      if (!this.#room.writes) return [make('p', 'invite', say('nothing'))]
      const ways = make('div', 'ways')
      ways.append(
        press('press', say('ways.chat'), () => this.#stand({ tab: 'community', community: 'chat' }), { 'data-main': '' }),
        press('press', say('ways.list'), () => this.#stand({ view: 'list' })),
        press('press', say('ways.write'), () => this.edit()),
      )
      return [make('p', 'invite', say('begin')), ways]
    }
    const set = this.#told(lines)
    // The name, what it looked like, what is told of it, and its marks last.
    const named = lines[0]?.kind === 'name' ? 1 : 0
    const more = this.#lists ? [press('press', say('new'), () => this.#begin())] : []
    return [...set.slice(0, named), ...pictures, ...set.slice(named), ...marks, ...(sending ? [sending] : []), ...more]
  }

  /** The lines of an entry; `fixed`: to be read only. */
  #told(lines: ReturnType<typeof pageLines>, fixed = false): HTMLElement[] {
    return lines.map(line => {
      if (line.kind === 'name') return make('h1', 'name', line.text)
      if (line.kind === 'prose') return make('p', 'prose', line.text)
      const inside = [make('b', '', line.part), make('em', '', line.answers.join(', ') || '…')]
      return this.#line(line.name, inside, fixed)
    })
  }

  // ── the list ────────────────────────────────────────────────────────

  /** What the page says for a thing, folded. */
  #answered(thing: PagesThing): string[] {
    const lines = pageLines(this.#room.words(), this.#room.things())
    return thing.names
      ? lines.flatMap(line => line.kind === 'name' ? [fold(line.text)] : [])
      : lines.flatMap(line => line.kind === 'part' && line.name === thing.name ? line.answers.map(fold) : [])
  }

  #list(): void {
    const turn = this.#turn
    const view = make('div', 'view')
    view.classList.add(`${C}-list`)
    const refreshes: (() => void)[] = []
    for (const thing of this.#room.things()) {
      if (!thing.tells) continue
      const group = make('section', 'group', undefined, { 'data-name': thing.name })
      const head = make('h2', '')
      head.append(glyphPicture(thing.glyph, thing.called.trim().charAt(0).toUpperCase()), make('span', '', thing.called))
      const rows = make('div', '', undefined, { role: 'group', 'aria-label': thing.called })
      group.append(head, rows)
      view.append(group)
      let offered: readonly PagesChoice[] = []
      let all = false
      const draw = (): void => {
        const on = this.#answered(thing)
        const known = new Set(offered.map(one => fold(one.label)))
        // What was written in the participant's own words stands first, ticked.
        const lines = pageLines(this.#room.words(), this.#room.things())
        const written = (thing.names
          ? lines.flatMap(line => line.kind === 'name' ? [line.text] : [])
          : lines.flatMap(line => line.kind === 'part' && line.name === thing.name ? line.answers : []))
          .filter(label => !known.has(fold(label))).map((label): PagesChoice => ({ label }))
        const shown = thing.own ? [...written, ...offered.filter(one => on.includes(fold(one.label)))]
          : [...written, ...(all ? offered : offered.filter((one, index) => index < ROWS_FIRST || on.includes(fold(one.label))))]
        const made = shown.map(choice => {
          const ticked = on.includes(fold(choice.label))
          const row = press('row', undefined, () => {
            this.#room.choose(thing.name, choice, !ticked)
          }, { role: 'checkbox', ...(thing.names ? { 'data-one': '' } : {}), 'aria-checked': String(ticked) })
          row.append(make('s', '', '\u2713', { 'aria-hidden': 'true' }), make('span', '', choice.label))
          return row
        })
        const more = !thing.own && !all && offered.length > shown.length - written.length
          ? [press('row', say('more', { count: offered.length }), () => { all = true; draw() }, { 'data-more': '' })] : []
        const other = press('row', thing.own ? say('wheel') : say('other'), () => this.#room.open(thing.name), { 'data-more': '' })
        rows.replaceChildren(...made, ...more, other)
      }
      refreshes.push(draw)
      draw()
      void thing.choices().then(heard => {
        if (turn !== this.#turn) return
        // The same answer from two hands is one row.
        const seen = new Set<string>()
        offered = heard.filter(one => { const key = fold(one.label); return !!key && !seen.has(key) && !!seen.add(key) })
        draw()
      }).catch(() => undefined)
    }
    const finish = make('div', 'finish')
    finish.append(press('press', say('done'), () => this.#stand({ view: 'page' }), { 'data-main': '' }))
    view.append(finish)
    this.#body.append(view)
    this.#refresh = () => { for (const draw of refreshes) draw() }
  }

  // ── the community ───────────────────────────────────────────────────

  #everyone(): void {
    const turn = this.#turn
    const view = make('div', 'view')
    view.classList.add(`${C}-community`)
    if (this.#room.writes) {
      const strip = make('nav', 'strip', undefined, { 'aria-label': say('add') })
      strip.append(...this.#room.things().map(thing => this.#icon(thing)))
      view.append(strip)
      this.#refresh = () => this.#mark(strip)
      this.#refresh()
    }
    const list = make('div', 'everyone')
    view.append(list)
    this.#body.append(view)
    void this.#room.everyone(list, () => this.#stand({ tab: 'journal', view: 'page' })).then(off => {
      if (turn !== this.#turn) off()
      else this.#everyoneOff = off
    }).catch(() => { if (turn === this.#turn) list.append(make('p', 'read', say('unreached'))) })
  }

  // ── what waits for the owner ────────────────────────────────────────

  /** How many wait, on the bar. */
  #count(): void {
    const turn = this.#turn
    void this.#room.waiting!.read().then(({ entries }) => {
      const button = this.#top.querySelector<HTMLElement>('[data-view="waiting"]')
      if (turn === this.#turn && button && entries.length) button.textContent = say('waiting.count', { count: entries.length })
    }).catch(() => undefined)
  }

  #waits(): void {
    const turn = this.#turn, waiting = this.#room.waiting!
    const here = (): boolean => turn === this.#turn && this.#root.isConnected
    const view = make('div', 'view')
    view.classList.add(`${C}-entries`)
    this.#body.append(view)

    /** A press that is asked about first, then done: `ask` says all it does. */
    const asked = (into: HTMLElement, ask: string, yes: string, act: () => Promise<PagesDone>, back: () => void): void => {
      const go = press('press', yes, () => {
        into.replaceChildren(make('p', '', say('waiting.busy')))
        void act().catch((): PagesDone => ({ ok: false, reason: '' })).then(done => {
          if (!here()) return
          if (done.ok) { list(); return }
          into.replaceChildren(make('p', '', done.reason || say('waiting.failed')), press('press', say('send.back'), back))
        })
      }, { 'data-main': '' })
      into.replaceChildren(make('p', '', ask), go, press('press', say('send.no'), back))
      go.focus()
    }

    /** One entry, whole, and what is done with it. */
    const read = (one: PagesWaitingEntry): void => {
      const page = make('article', 'read')
      const acts = make('div', 'send', undefined, { 'aria-live': 'polite' })
      const all = press('press', say('waiting.all'), list)
      const off = async (): Promise<void> => {
        acts.replaceChildren(make('p', '', say('waiting.busy')))
        const done = await waiting.waits(one, false).catch((): PagesDone => ({ ok: false, reason: '' }))
        if (!here()) return
        if (!done.ok) { failed(done); return }
        acts.replaceChildren(make('p', '', say('waiting.declined')), press('press', say('undo'), () => {
          acts.replaceChildren(make('p', '', say('waiting.busy')))
          void waiting.waits(one, true).catch((): PagesDone => ({ ok: false, reason: '' })).then(back => { if (here()) { if (back.ok) offer(); else failed(back) } })
        }), all)
      }
      const on = async (): Promise<void> => {
        acts.replaceChildren(make('p', '', say('waiting.publishing')))
        const done = await waiting.publish(one).catch((): PagesDone => ({ ok: false, reason: '' }))
        if (!here()) return
        if (done.ok) acts.replaceChildren(make('p', '', say('waiting.published')), all)
        else failed(done)
      }
      const failed = (done: Extract<PagesDone, { ok: false }>): void => {
        acts.replaceChildren(make('p', '', done.reason || say(done.kept ? 'waiting.kept' : 'waiting.failed')), press('press', say('send.back'), offer))
      }
      const offer = (): void => {
        acts.replaceChildren(
          press('press', say('waiting.publish'), () => { void on() }, { 'data-main': '' }),
          press('press', say('waiting.decline'), () => { void off() }), all)
      }
      offer()
      page.append(make('p', 'note', this.#day(one.when)), ...this.#told(pageLines(one.words, this.#room.things()), true), ...this.#marks(one, true), acts)
      view.replaceChildren(page)
      view.scrollTop = 0
    }

    const list = (): void => {
      view.replaceChildren(make('p', 'note', say('waiting.busy')))
      void waiting.read().catch(() => null).then(now => {
        if (!here()) return
        if (!now || now.state === 'unreached') {
          view.replaceChildren(make('p', 'invite', say('unreached')), press('press', say('send.back'), list))
          return
        }
        const { state, page, entries, closed } = now
        if (state === 'unpublished') { view.replaceChildren(make('p', 'invite', say('waiting.unpublished'))); return }
        const site = page.replace(/^https?:\/\//, ''), until = this.#day(now.until)
        const foot = make('div', 'send')
        const stand = (): void => {
          if (state === 'open') {
            foot.replaceChildren(make('p', '', say('waiting.open', { page: site, until })),
              press('press', say('waiting.stop'), () => asked(foot, say('waiting.stop.ask', { page: site }), say('waiting.stop'), () => waiting.stop(), stand)))
          } else if (state === 'closed' && entries.length) foot.replaceChildren(make('p', '', say('waiting.first')))
          else {
            foot.replaceChildren(press('press', say('waiting.take'), () =>
              asked(foot, say('waiting.take.ask', { page: site }), say('waiting.take'), () => waiting.take(), stand), { 'data-main': '' }))
          }
        }
        stand()
        const rows = entries.map((one: PagesWaitingEntry) => {
          const line = make('div', 'entry')
          const open = press('entry-read', undefined, () => read(one))
          open.append(make('b', '', one.title), make('em', '', this.#day(one.when)))
          line.append(open)
          return line
        })
        view.replaceChildren(
          ...(rows.length ? rows : [make('p', 'invite', say(state === 'open' ? 'waiting.none' : 'waiting.off', { page: site }))]),
          ...(closed ? [make('p', 'note', say('waiting.closed', { count: closed }))] : []), foot)
      })
    }
    list()
  }

  // ── the chat ────────────────────────────────────────────────────────

  #chat(): void {
    const turn = this.#turn
    const view = make('div', 'view')
    view.classList.add(`${C}-chat`)
    const said = make('div', 'said', undefined, { role: 'log', 'aria-live': 'polite' })
    const answers = make('div', 'answers')
    const tell = make('form', 'tell')
    const box = document.createElement('textarea')
    box.rows = 1
    box.placeholder = say('chat.type')
    box.setAttribute('aria-label', say('chat.type'))
    const send = make('button', '', say('chat.send'))
    send.type = 'submit'
    tell.append(box, send)
    view.append(said, answers, ...(this.#room.writes ? [tell] : []))
    this.#body.append(view)

    const paint = (): void => {
      said.replaceChildren(...this.#said.map(line => make('p', '', line.text, { 'data-by': line.by })))
      said.scrollTop = said.scrollHeight
    }
    const tells = (): PagesThing[] => this.#room.things().filter(one => one.tells)
    const journal = (text: string): void => { this.#said.push({ by: 'journal', text }) }
    const you = (text: string): void => { this.#said.push({ by: 'you', text }) }

    /** The answers to what is asked now. */
    const offer = (): void => {
      const thing = this.#asked
      const quiet = { 'data-quiet': '' }
      const read = press('', say('chat.read'), () => this.#stand({ tab: 'journal', view: 'page' }), quiet)
      if (!thing) { answers.replaceChildren(read); return }
      const skip = press('', say('chat.skip'), () => { this.#passed.add(thing.name); ask(); paint() }, quiet)
      const last = [...(thing.own ? [press('', say('wheel'), () => this.#room.open(thing.name))] : []), skip, read]
      answers.replaceChildren(...last)
      if (thing.own) return
      void thing.choices().then(heard => {
        if (turn !== this.#turn || this.#asked !== thing) return
        answers.replaceChildren(...heard.slice(0, CHAT_ANSWERS).map(choice => press('', choice.label, () => {
          you(choice.label)
          this.#room.choose(thing.name, choice, true)
          this.#passed.add(thing.name)
          ask(); paint()
        })), ...last)
        // The answers took room from the talk: what is asked stays in sight.
        said.scrollTop = said.scrollHeight
      }).catch(() => undefined)
    }
    /** Ask about the next thing the page does not say; `ready`: said in place of the plain question. */
    const ask = (ready = ''): void => {
      const things = tells()
      const next = interviewNext(this.#room.words(), things, this.#passed)
      this.#asked = things.find(one => one.name === next?.name) ?? null
      journal(this.#asked ? ready || pagesQuestion(this.#asked.name, this.#asked.called) : say('chat.end'))
      offer()
    }

    if (!this.#room.writes) { answers.replaceChildren(); said.append(make('p', '', say('nothing'), { 'data-by': 'journal' })); return }
    if (!this.#ready) return
    if (!this.#said.length) { journal(say('chat.hello')); ask() }
    else offer()
    paint()

    /** Typed words with no model to read them: the answer to what was asked, else part of the story. */
    const plainly = (text: string): void => {
      const thing = this.#asked
      if (!thing) { this.#room.write(withStory(this.#room.words(), text)); return }
      const parts = thing.names ? [text.replace(/\s+/g, ' ')] : text.split(/[,，、\n]/)
      for (const part of parts.map(one => one.replace(/[:：]/g, ' ').trim()).filter(Boolean)) this.#room.choose(thing.name, { label: part }, true)
      this.#passed.add(thing.name)
    }
    const submit = async (): Promise<void> => {
      const text = box.value.trim()
      if (!text || send.disabled) return
      box.value = ''
      you(text); paint()
      let ready = ''
      if (this.#room.hear) {
        send.disabled = true
        const heard = await this.#room.hear(text).catch(() => null)
        send.disabled = false
        if (!this.#root.isConnected) return
        if (heard && (heard.name || heard.parts.length || heard.story)) {
          const namer = this.#room.things().find(one => one.names)
          if (heard.name && namer) this.#room.choose(namer.name, { label: heard.name }, true)
          for (const { thing, answers: said } of heard.parts) {
            for (const label of said) this.#room.choose(thing.name, { label }, true)
          }
          if (heard.story) this.#room.write(withStory(this.#room.words(), heard.story))
          ready = heard.ask
        } else plainly(text)
      } else plainly(text)
      if (turn !== this.#turn) return
      ask(ready); paint()
    }
    tell.addEventListener('submit', event => { event.preventDefault(); void submit() })
    box.addEventListener('keydown', event => {
      if (event.key !== 'Escape') event.stopPropagation()
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void submit() }
    })
  }
}
