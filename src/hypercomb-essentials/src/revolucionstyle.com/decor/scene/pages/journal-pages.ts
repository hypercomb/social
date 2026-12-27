// revolucionstyle.com/decor/scene/pages/journal-pages.ts
//
// THE JOURNAL AS PAGES, on every surface (D-49), as one strip that is swiped
// (D-53, jwize 2026-12-23: "you should be able to view other entries in the
// gallery by left and right swiping"). Over the room, taking the whole
// surface. The strip's first leaf is where an entry is added, one of two ways,
// each a tab at the top:
//
//   CHAT   the chat every app has (interview/, D-54). It opens on the five
//          things most often done here, then "List all options", one to a
//          line; then it asks about one part after another and writes the
//          answers. An answer offered is a line of its own, never a capsule.
//   APP    a launcher over the whole surface: every thing the room has, each
//          opening its own picker.
//
// After it, a leaf for each entry, every one the scroll it is written on
// (pages-paper.ts, pages-ink.ts): the one being written first, then the rest,
// newest first. At the foot, whose they are: the participant's own, or all;
// and on the owner's hive what visitors sent (D-52). Arrows beside them turn
// a leaf for whoever does not swipe.
//
// Which of Chat and App, and whose entries, are sticky (pages-keep.ts).
//
// ONLY WHAT IS NEAR IS READ. An entry's leaf is written when it is the one
// shown or the next to it. Everyone's entries are asked for when the reader
// first goes to see entries, or at once where only this very site is asked.
//
// NOTHING IS KEPT HERE. The entry is its words (pages-model.ts); every way of
// adding to them goes through the scene (`PagesRoom`), which writes them as
// the desk does. The pickers are the room's own, opened over this layer. The
// chat answers from the parts and their choices alone; where the participant
// has a model of their own, what they type is read by it (`PagesRoom.hear`),
// which is said over the box, with the way to stop it.

import { InterviewChat, type InterviewLine, type InterviewPress } from '../../../../interview/interview-chat.js'
import { commonOptions, optionSaid, sameWords, type InterviewOption } from '../../../../interview/interview-options.js'
import { Interview, type InterviewQuestion } from '../../../../interview/interview.js'
import { WritingAids, glyphPicture, type WritingAid, type WritingGlyphPart } from '../writing/writing-aids.js'
import { sceneSheet } from '../scene-host.js'
import { keepReads, keepStanding, readsKept, standingKept, standingNow } from './pages-keep.js'
import {
  ADD_WAYS, PAGES_SHOWS, interviewNext, pageLines, pageSays, withStory,
  type Heard, type PagePart, type PagesShow, type PagesStanding,
} from './pages-model.js'
import { inkLabel, inkLines } from './pages-ink.js'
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
  /** Its document, by signature, where that is known: the same entry read from a host is not shown twice. */
  readonly sig?: string
  /** Where one sent to the site stands. */
  readonly sent?: PagesSent
}

/** An entry whole, to be read. */
export interface PagesRead {
  readonly words: string
  readonly marks: PagesKept['marks']
  readonly pictures: readonly string[]
  picture(sig: string): Promise<Blob | null>
}

/** Somebody's published entry. */
export interface PagesOther {
  /** Its document, by signature. */
  readonly sig: string
  readonly title: string
  readonly when: number
  /** Who wrote it; '' where nothing says. */
  readonly by: string
  /** The participant's own, read back from a host. */
  readonly mine?: boolean
  read(): Promise<PagesRead | null>
}

/** Everyone's entries. */
export interface PagesOthers {
  /** Asked for at once: only this very site is read. */
  readonly near: boolean
  read(): Promise<{ readonly entries: readonly PagesOther[]; /** Some of them did not answer. */ readonly missing: boolean }>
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
  read(entry: readonly string[]): Promise<PagesRead | null>
  /** Told when what is on the page is first kept as an entry. */
  made?(change: () => void): () => void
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
  /** The place is itself an entry: its page is what is shown first. */
  fixed?(): boolean
  readonly others: PagesOthers
  /** Who `hear` would read with now, as people know them; '' where nobody can. */
  reads?(): Promise<string>
  /** Read what was typed with the participant's own model, once it was said who reads; null where it was not read.
   *  `asks`: what they could be asking for. `words`: the entry it would go on. `asked`: the question it answers. */
  hear?(typed: string, asks: readonly InterviewOption[], words: string, asked: string): Promise<Heard | null>
}

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** A line of the chat that does something, pressed or typed whole. */
type PagesOption = InterviewOption & InterviewPress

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

/** A leaf of the strip. */
interface Leaf {
  readonly key: string
  /** Write it, once, when it is near. */
  fill(node: HTMLElement): void
}

const LEAF_ADD = 'add'
const LEAF_PAGE = 'page'
const LEAF_GONE = 'gone'
const LEAF_WAITING = 'waiting'
const LEAF_LAST = 'last'

export class JournalPages {
  readonly #room: PagesRoom
  readonly #root: HTMLElement
  readonly #top: HTMLElement
  readonly #body: HTMLElement
  readonly #strip: HTMLElement
  readonly #foot: HTMLElement
  #standing: PagesStanding
  /** The leaves as they lie, each with its node, and which one is shown. */
  #leaves: Leaf[] = []
  readonly #nodes = new Map<string, HTMLElement>()
  #now = ''
  /** The strip is on its way there by itself: what it passes is not chosen. */
  #aim = ''
  #moved = false
  /** What each written leaf does when the page's words or marks change. */
  readonly #hears = new Map<string, () => void>()
  /** The page is shown though nothing is on it: it is being written. */
  #wanted = false
  #mine: readonly PagesEntry[] | null = null
  #others: { readonly entries: readonly PagesOther[]; readonly missing: boolean } | null = null
  /** Everyone's entries are being asked for, or were. */
  #asked: Promise<void> | null = null
  #listed = 0
  #gone: { readonly key: string; readonly title: string; readonly back: unknown; readonly left: boolean } | null = null
  /** The box being typed in, and the way to put it down. */
  #editing: { done(): void } | null = null
  #ready = false
  readonly #unwatch: ((() => void) | undefined)[] = []
  /** Each picture shown, once read. */
  readonly #pictures = new Map<string, Promise<string | null>>()
  // The chat, for as long as the journal is up.
  readonly #said: InterviewLine[] = []
  /** What was typed and is still being read: it stays in sight whatever entry is opened. */
  #reading: InterviewLine | null = null
  #interview: Interview<PagesChoice> | null = null
  /** An entry was chosen for the chat to talk about; until then, what is told is a new one's. */
  #asking = false
  /** What the chat can do is on its lines, the few or all of it; null while it asks. */
  #options: 'few' | 'all' | null = 'few'
  #chatDrawn: (() => void) | null = null
  /** How often another entry was asked for, and the one still on its way. */
  #begun = 0
  #opening: Promise<boolean> | null = null

  constructor(room: PagesRoom) {
    this.#room = room
    const first = this.#standing = standingNow()
    sceneSheet(room.host, 'pages', PAGES_CSS)
    const root = this.#root = make('div', '')
    root.className = C
    if (room.leaves) root.dataset['leave'] = ''
    this.#top = make('div', 'top', undefined, { role: 'tablist' })
    this.#body = make('div', 'body')
    this.#strip = make('div', 'strip')
    this.#foot = make('div', 'foot')
    this.#body.append(this.#strip)
    root.append(this.#top, this.#body, this.#foot)
    // A press on this layer is never the room's beneath it.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove'] as const) {
      root.addEventListener(type, event => event.stopPropagation(), { passive: true })
    }
    this.#strip.onscroll = () => this.#swiped()
    for (const type of ['scrollend', 'pointerdown', 'wheel'] as const) this.#strip.addEventListener(type, () => { this.#aim = '' }, { passive: true })
    room.host.appendChild(root)
    room.host.setAttribute(PAGES_ATTRIBUTE, '')
    this.#lay()
    // Posted, or taken back: the list says so too, and with it what removing it would do.
    const said = (): string => [...room.kept?.().said ?? []].sort().join('/')
    let stood = said()
    this.#unwatch.push(room.watch?.(() => {
      this.#told()
      if (stood !== (stood = said())) void this.#list()
    }), room.entries?.made?.(() => { void this.#list() }))
    void room.ready.catch(() => undefined).then(() => {
      this.#ready = true
      if (!root.isConnected) return
      this.#told()
      this.#chatDrawn?.()
      if (room.fixed?.() && !this.#moved) this.#go(LEAF_PAGE)
      void this.#list()
      if (room.others.near) this.#ask()
    })
    void standingKept().then(kept => {
      if (!root.isConnected || this.#standing !== first || (kept.add === first.add && kept.show === first.show)) return
      this.#standing = kept
      this.#told()
    })
  }

  /** What is on the page changed (a picker wrote, the entry was read). */
  changed(): void { this.#told() }

  /** One step back: the pen down, else to where an entry is added. False where that already stands. */
  back(): boolean {
    if (this.#editing) { this.#editing.done(); return true }
    const home = this.#leaves[0]?.key
    if (!home || this.#now === home || this.#room.fixed?.()) return false
    this.#go(home)
    return true
  }

  /** Another level is about to lie over these views: the pen is put down, and
   *  they wait as they stand. */
  rest(): void { this.#editing?.done() }

  /** Write on the page: over all of it, in large type. The rail is the bar
   *  over it here (move a line, Done); its icons are the Icons view's. */
  edit(opening?: string): void {
    // Never on a page that is about to be another's.
    if (!this.#room.writes || !this.#ready || this.#editing || this.#opening) return
    this.#wanted = true
    this.#lay()
    this.#go('page', true)
    const area = make('div', 'edit')
    // The words are typed in the box and read in the inks laid under it, letter on letter.
    const leaf = make('div', 'leaf')
    leaf.classList.add(`${C}-paper`)
    const inks = make('div', 'inks', undefined, { 'aria-hidden': 'true' })
    const inked = make('div', '')
    inks.append(inked)
    const box = document.createElement('textarea')
    box.value = opening ?? this.#room.words()
    box.placeholder = say('invite')
    box.setAttribute('aria-label', say('write'))
    leaf.append(inks, box)
    area.append(leaf)
    this.#body.append(area)
    const ink = (): void => { inked.replaceChildren(...inkLines(box.value, true)) }
    const follow = (): void => {
      inked.style.transform = `translateY(${-box.scrollTop}px)`
      leaf.style.setProperty('--at', `${-box.scrollTop}px`)
    }
    ink()
    box.addEventListener('input', () => { ink(); follow() })
    box.onscroll = follow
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
      sized?.disconnect()
      area.remove()
      delete this.#root.dataset['editing']
      if (words !== this.#room.words()) this.#room.write(words)
      this.#told()
    }
    this.#editing = { done }
    help = new WritingAids(area, box, aids, {
      rail: say('add'), offered: say('answers'), up: say('up'), down: say('down'), done: say('done'),
    }, done)
    help.stand(0)
    // Written at the foot of the page: that line stays in sight over the answers offered.
    const seen = (): void => {
      const offers = area.querySelector<HTMLElement>('.hc-journal-writing-offers')
      leaf.style.bottom = offers?.offsetHeight ? `${area.clientHeight - offers.offsetTop + 8}px` : ''
      if (box.selectionEnd !== box.value.length) return
      const foot = box.scrollHeight - (parseFloat(getComputedStyle(box).paddingBottom) || 0)
      box.scrollTop = Math.max(box.scrollTop, foot + 8 - box.clientHeight)
    }
    box.addEventListener('input', seen)
    // The answers come after the letter that asked for them, and the keyboard after both.
    const sized = globalThis.ResizeObserver ? new ResizeObserver(seen) : null
    sized?.observe(area)
    for (const offers of area.querySelectorAll('.hc-journal-writing-offers')) sized?.observe(offers)
    box.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation() })
    box.addEventListener('blur', done)
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }

  /** Take the views down; what was being typed is kept. */
  drop(): void {
    this.#editing?.done()
    for (const off of this.#unwatch) off?.()
    this.#hears.clear()
    for (const shown of this.#pictures.values()) void shown.then(url => { if (url) URL.revokeObjectURL(url) })
    this.#pictures.clear()
    this.#root.remove()
    this.#room.host.removeAttribute(PAGES_ATTRIBUTE)
  }

  /** The page's words, marks or pictures changed: whatever shows them says so. */
  #told(): void {
    this.#lay()
    for (const hear of this.#hears.values()) hear()
  }

  // ── the strip ───────────────────────────────────────────────────────

  get #lists(): boolean { return this.#room.writes && !!this.#room.entries }

  /** Whose entries are shown: only what there is a list of. */
  get #show(): PagesShow {
    const { show } = this.#standing
    return show === 'mine' && !this.#lists || show === 'waiting' && !this.#room.waiting ? 'all' : show
  }

  #blank(): boolean {
    const kept = this.#room.kept?.()
    return !this.#room.words().trim() && !kept?.marks && !kept?.pictures.sigs.length
  }

  #order(): Leaf[] {
    const show = this.#show, out: Leaf[] = []
    if (this.#room.writes) out.push({ key: LEAF_ADD, fill: node => this.#add(node) })
    if (this.#gone) out.push({ key: LEAF_GONE, fill: node => this.#removed(node) })
    if (show === 'waiting') return [...out, { key: LEAF_WAITING, fill: node => this.#waits(node) }]
    if (this.#ready && (this.#wanted || !this.#blank() || !this.#room.writes && this.#room.fixed?.())) out.push({ key: LEAF_PAGE, fill: node => this.#page(node) })
    const mine = (this.#mine ?? []).filter(one => !one.open)
      .map(one => ({ when: one.when, leaf: { key: `mine/${one.entry.join('/')}`, fill: (node: HTMLElement) => this.#own(node, one) } }))
    // One of their own read back from a host is not shown twice, nor as it was before it was changed.
    const known = new Set((this.#mine ?? []).flatMap(one => [one.sig, one.when]))
    const others = show === 'all' ? (this.#others?.entries ?? []).filter(one => !known.has(one.sig) && !(one.mine && known.has(one.when)))
      .map(one => ({ when: one.when, leaf: { key: `all/${one.sig}`, fill: (node: HTMLElement) => this.#other(node, one) } })) : []
    out.push(...[...mine, ...others].sort((a, b) => b.when - a.when).map(one => one.leaf))
    // Something is always there to swipe to, and what did not answer is said.
    const entries = out.some(one => one.key !== LEAF_ADD && one.key !== LEAF_GONE)
    const waits = show === 'all' ? !this.#others : this.#lists && !this.#mine
    const state = waits ? 'busy' : show === 'all' && this.#others!.missing ? 'unreached' : entries ? '' : 'none'
    if (state) out.push({ key: `${LEAF_LAST}/${show}/${state}`, fill: node => this.#last(node, state) })
    return out
  }

  /** Lay the leaves as they should lie now. A leaf that stays is not touched. */
  #lay(): void {
    const next = this.#order()
    const same = next.length === this.#leaves.length && next.every((one, at) => one.key === this.#leaves[at]!.key)
    if (!same) {
      const was = this.#leaves.findIndex(one => one.key === this.#now)
      this.#leaves = next
      const keys = new Set(next.map(one => one.key))
      for (const [key, node] of this.#nodes) if (!keys.has(key)) { node.remove(); this.#nodes.delete(key); this.#hears.delete(key) }
      next.forEach(({ key }, at) => {
        let node = this.#nodes.get(key)
        if (!node) this.#nodes.set(key, node = make('section', 'view', undefined, { 'data-leaf': key.split('/')[0]! }))
        if (this.#strip.children[at] !== node) this.#strip.insertBefore(node, this.#strip.children[at] ?? null)
      })
      // The one shown stays shown; where it went, the one now in its place is. Where everyone's were waited for, it is the first of those.
      const came = this.#now === `${LEAF_LAST}/all/busy` ? next.find(one => one.key.startsWith('all/')) : undefined
      const now = keys.has(this.#now) ? this.#now : (came ?? next[Math.min(Math.max(was, 0), next.length - 1)])?.key ?? ''
      this.#go(now, true, false)
    } else this.#stand()
  }

  /** Show a leaf. */
  #go(key: string, still = false, moved = true): void {
    // The page is not among what waits: asked for there, the entries are shown again.
    if (key === LEAF_PAGE && this.#show === 'waiting') { this.#standing = { ...this.#standing, show: 'all' }; this.#lay() }
    const node = this.#nodes.get(key)
    if (!node) return
    if (moved) this.#moved = true
    this.#now = key
    this.#stand()
    const calm = still || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    this.#aim = calm ? '' : key
    this.#strip.scrollTo?.({ left: node.offsetLeft, behavior: calm ? 'instant' : 'smooth' })
  }

  /** The strip was swiped: the leaf most in sight is the one shown. */
  #swiped(): void {
    const wide = this.#strip.clientWidth
    const key = wide ? this.#leaves[Math.round(Math.abs(this.#strip.scrollLeft) / wide)]?.key : undefined
    if (key && key === this.#aim) this.#aim = ''
    if (!key || this.#aim || key === this.#now) return
    this.#moved = true
    this.#now = key
    this.#stand()
  }

  #turn(by: -1 | 1): void {
    const next = this.#leaves[this.#leaves.findIndex(one => one.key === this.#now) + by]
    if (next) this.#go(next.key)
  }

  /** What is written and what can be pressed, for the leaf shown now. */
  #stand(): void {
    const at = this.#leaves.findIndex(one => one.key === this.#now)
    this.#leaves.forEach(({ key, fill }, index) => {
      const node = this.#nodes.get(key)!
      node.inert = index !== at
      if (Math.abs(index - at) <= 1 && !node.hasAttribute('data-filled')) { node.setAttribute('data-filled', ''); fill(node) }
    })
    if (at > 0 && this.#show === 'all') this.#ask()

    const { writes, leaves } = this.#room
    const { add } = this.#standing
    const adding = this.#now === LEAF_ADD
    this.#top.hidden = !writes && !leaves
    this.#tabs(this.#top, writes ? ADD_WAYS.map(one => ({ view: one, word: say(one), on: adding && one === add, chose: () => this.#stick({ add: one }, LEAF_ADD) })) : [])
    const shows = PAGES_SHOWS.filter(one => one === 'all' || (one === 'mine' ? this.#lists : !!this.#room.waiting))
    const whose = make('div', 'whose', undefined, { role: 'tablist' })
    this.#tabs(whose, shows.map(one => ({
      view: one, word: say(one === 'mine' ? 'entries' : one), on: one === this.#show, chose: () => this.#see(one),
    })))
    const turn = (by: -1 | 1): HTMLButtonElement => {
      const button = press('turn', undefined, () => this.#turn(by), { 'aria-label': say(by < 0 ? 'before' : 'next'), 'data-by': String(by) })
      button.disabled = !this.#leaves[at + by]
      return button
    }
    // Drawn again only where it says something else, so a press is never pulled from under a finger.
    const says = JSON.stringify([shows, this.#show, at > 0, at < this.#leaves.length - 1])
    if (this.#foot.dataset['says'] !== says) {
      const { by, view } = this.#foot.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : {}
      this.#foot.dataset['says'] = says
      this.#foot.replaceChildren(turn(-1), whose, turn(1))
      // An arrow at its end cannot hold the focus: the other one does.
      if (by || view) (this.#foot.querySelector<HTMLElement>(by ? `[data-by="${by}"]:not(:disabled)` : `[data-view="${view}"]`) ?? this.#foot.querySelector<HTMLElement>('[data-by]:not(:disabled)'))?.focus()
      if (this.#room.waiting) this.#count()
    }
  }

  #tabs(into: HTMLElement, tabs: readonly { view: string; word: string; on: boolean; chose: () => void }[]): void {
    const says = JSON.stringify(tabs)
    if (into.dataset['says'] === says) return
    const held = into.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset['view'] : undefined
    into.dataset['says'] = says
    into.replaceChildren(...tabs.map(({ view, word, on, chose }) => press('', word, chose, { role: 'tab', 'aria-selected': String(on), 'data-view': view })))
    if (held) into.querySelector<HTMLElement>(`[data-view="${held}"]`)?.focus()
  }

  /** Choose one of the sticky two, and go to a leaf. */
  #stick(next: Partial<PagesStanding>, to?: string): void {
    this.#editing?.done()
    this.#standing = { ...this.#standing, ...next }
    keepStanding(this.#standing)
    this.#lay()
    this.#hears.get(LEAF_ADD)?.()
    if (to) this.#go(to)
  }

  /** Go and see entries: the participant's own, everyone's, or what waits.
   *  `others`: those somebody else wrote, past the one on the page. */
  #see(show: PagesShow, others = false): void {
    this.#gone = null
    this.#stick({ show })
    void this.#list()
    if (show === 'all') { this.#asked = null; this.#ask() }
    const from = (key: string): Leaf | undefined => others ? this.#leaves.find(one => one.key.startsWith(key)) : undefined
    this.#go((from('all/') ?? from(`${LEAF_LAST}/`) ?? this.#leaves[this.#room.writes ? 1 : 0])?.key ?? '')
  }

  /** The participant's own entries, read again. */
  async #list(): Promise<void> {
    if (!this.#lists) return
    const turn = ++this.#listed
    await this.#room.entries!.list().catch(() => []).then(list => {
      if (turn !== this.#listed || !this.#root.isConnected) return
      this.#mine = list
      this.#told()
    })
  }

  /** Everyone's entries, asked for once. */
  #ask(): void {
    if (this.#asked) return
    const asked: Promise<void> = this.#asked = this.#room.others.read().catch(() => ({ entries: [], missing: true })).then(read => {
      if (asked !== this.#asked || !this.#root.isConnected) return
      this.#others = read
      this.#lay()
    })
  }

  // ── adding ──────────────────────────────────────────────────────────

  #title(): string { return this.#room.words().split('\n').find(line => line.trim())?.trim() ?? '' }

  /** Another entry on the page, or a new one. False where the page is not it: another was asked for since, or a new
   *  one is on its way already (the second press of a double press). */
  #begin(entry: readonly string[] | null = null): Promise<boolean> {
    if (!entry && this.#opening) return Promise.resolve(false)
    const opening = this.#opening = this.#open(entry).finally(() => { if (this.#opening === opening) this.#opening = null })
    return opening
  }

  /** On an entry's own tile, a page nothing is on is the new one already. */
  async #open(entry: readonly string[] | null): Promise<boolean> {
    const turn = ++this.#begun
    // The pen, and what the chat heard, were the entry's before it.
    this.#editing?.done()
    this.#said.splice(0, this.#said.length, ...(this.#reading ? [this.#reading] : []))
    this.#interview?.stop()
    this.#interview?.passed.clear()
    this.#asking = false
    this.#options = 'few'
    this.#wanted = false
    this.#gone = null
    if (this.#room.entries && (entry || !this.#blank() || !this.#room.fixed?.())) {
      await this.#room.entries.open(entry).catch(() => undefined)
      if (!this.#root.isConnected || turn !== this.#begun) return false
      // The list is read again after this; what is pressed until then is about this entry, not the last.
      const now = entry?.join('/')
      this.#mine = this.#mine?.map(one => ({ ...one, open: one.entry.join('/') === now })) ?? null
      void this.#list()
    }
    this.#told()
    return true
  }

  /** A line that is pressed. */
  #act(text: string, act: () => void, main = false): HTMLButtonElement {
    return press('press', text, act, main ? { 'data-main': '' } : {})
  }

  /** Where an entry is added: the chat or the app, each made once. */
  #add(node: HTMLElement): void {
    const chat = make('div', 'chat'), app = make('div', 'app')
    node.append(chat, app)
    const drawn: { chat?: () => void; app?: () => void } = {}
    const stand = (): void => {
      const { add } = this.#standing
      chat.hidden = add !== 'chat'
      app.hidden = add !== 'app'
      if (add === 'chat') (drawn.chat ??= this.#chat(chat))()
      else (drawn.app ??= this.#app(app))()
    }
    this.#hears.set(LEAF_ADD, stand)
    stand()
  }

  #app(into: HTMLElement): () => void {
    const head = make('div', 'lines'), cells = make('div', 'grid')
    into.append(head, cells)
    const icon = (thing: PagesThing): HTMLButtonElement => {
      const button = press('icon', undefined, () => {
        if (this.#lists && thing.earlier) { this.#stick({ show: 'mine' }); this.#go(this.#leaves[1]?.key ?? '') }
        else this.#room.open(thing.name)
      }, { 'data-name': thing.name })
      const plate = document.createElement('i')
      plate.appendChild(glyphPicture(thing.glyph, thing.called.trim().charAt(0).toUpperCase()))
      button.append(plate, make('span', '', thing.called))
      return button
    }
    let drawn = ''
    return () => {
      const things = this.#room.things(), words = this.#room.words(), kept = this.#room.kept?.().said
      const names = things.map(one => one.name).join('/')
      if (names !== drawn) { drawn = names; cells.replaceChildren(...things.map(icon)) }
      // An icon whose part the page already says is marked.
      for (const button of cells.children as Iterable<HTMLElement>) {
        const thing = things.find(one => one.name === button.dataset['name'])
        button.toggleAttribute('data-said', !!thing && (!!kept?.has(thing.name) || thing.tells && pageSays(words, thing, things)))
      }
      const blank = this.#blank()
      const says = `${blank}/${this.#title()}`
      if (head.dataset['says'] === says) return
      head.dataset['says'] = says
      head.replaceChildren(
        blank ? make('p', 'note', say('adding.new')) : this.#act(say('adding', { title: this.#title() || say('untitled') }), () => this.#go(LEAF_PAGE)),
        this.#act(say('write'), () => this.edit()),
        ...(!blank && this.#lists ? [this.#act(say('start.new'), () => { void this.#begin() })] : []))
    }
  }

  // ── an entry ────────────────────────────────────────────────────────

  /** Who, when, and which one of how many. */
  #note(parts: readonly string[]): HTMLElement { return make('p', 'note', parts.filter(Boolean).join(' \u00b7 ')) }

  #day(when: number): string {
    if (!when) return ''
    const at = new Date(when * 1000)
    try { return at.toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'long' }) } catch { return at.toLocaleDateString() }
  }

  /** The entry being written, live. */
  #page(node: HTMLElement): void {
    const read = make('div', 'read')
    node.append(this.#scroll(read))
    node.addEventListener('click', () => { if (!globalThis.getSelection?.()?.toString()) this.edit() })
    const sending = this.#room.sends ? this.#sending(this.#room.sends) : null
    const acts = make('div', 'send')
    acts.addEventListener('click', event => event.stopPropagation())
    let acting = ''
    const hear = (): void => {
      if (!this.#ready) return
      const lines = pageLines(this.#room.words(), this.#room.things())
      const kept = this.#room.kept?.()
      const row = this.#mine?.find(one => one.open)
      const set = this.#set(lines, kept?.marks ?? null, kept ? this.#shown(kept.pictures, this.#room.picture) : [])
      read.replaceChildren(
        ...(set.length ? set : [make('p', 'invite', say(this.#room.writes ? 'invite' : 'nothing'))]),
        ...(row ? [this.#note(this.#where(row))] : []),
        ...(sending ? [sending.node] : []), acts)
      sending?.look()
      // Asked whether to remove it, what is pressed is not drawn again.
      const says = row ? `${row.entry.join('/')}/${row.posted}/${row.sent ?? ''}/${row.title}` : ''
      if (says !== acting) { acting = says; if (row) this.#off(acts, row); else acts.replaceChildren() }
    }
    this.#hears.set(LEAF_PAGE, hear)
    hear()
  }

  #where(one: PagesEntry): string[] {
    return [this.#day(one.when), one.posted ? say('posted') : one.sent ? say(`sent.${one.sent}.short`) : '']
  }

  /** Another of the participant's own. */
  #own(node: HTMLElement, one: PagesEntry): void {
    const acts = make('div', 'send')
    const change = (): void => {
      void this.#begin(one.entry).then(there => { if (there) this.#go(LEAF_PAGE, true) })
    }
    this.#off(acts, one, this.#act(say('change'), change, true))
    this.#whole(node, one.title, () => this.#room.entries!.read(one.entry), [this.#note(this.#where(one)), acts])
  }

  /** Somebody's. */
  #other(node: HTMLElement, one: PagesOther): void {
    this.#whole(node, one.title, () => one.read(), [this.#note([one.by, this.#day(one.when)])])
  }

  /** An entry to be read: its name at once, the rest as it is heard. */
  #whole(node: HTMLElement, title: string, ask: () => Promise<PagesRead | null>, foot: readonly HTMLElement[]): void {
    const read = make('article', 'read')
    read.dataset['still'] = ''
    node.replaceChildren(this.#scroll(read))
    read.replaceChildren(make('h1', 'name', title || say('untitled')), make('p', 'note', say('waiting.busy')))
    void ask().catch(() => null).then(entry => {
      if (!node.isConnected) return
      if (!entry) {
        read.replaceChildren(make('h1', 'name', title || say('untitled')), make('p', 'invite', say('unreached')),
          this.#act(say('again'), () => this.#whole(node, title, ask, foot)), ...foot)
        return
      }
      const photo = this.#room.kept?.().pictures.name ?? ''
      read.replaceChildren(
        ...this.#set(pageLines(entry.words, this.#room.things()), entry.marks, this.#shown({ name: photo, sigs: entry.pictures }, entry.picture, true), true), ...foot)
    })
  }

  /** Take an entry off, asked about first. */
  #off(into: HTMLElement, one: PagesEntry, ...before: HTMLElement[]): void {
    const entries = this.#room.entries!
    const titled = (): string => one.open && this.#title() || one.title || say('untitled')
    let title = titled()
    const show = (): void => {
      const stays = entries.stays()
      into.replaceChildren(...before, this.#act(say('remove'), ask), ...(stays === 'hive' ? [] : [make('p', 'note', say(stays === 'device' ? 'stays.device' : 'stays.visit'))]))
    }
    const ask = (): void => {
      title = titled()
      const keep = this.#act(say('keep'), show)
      into.replaceChildren(
        make('p', '', say(one.posted ? 'remove.posted' : one.sent && one.sent !== 'seen' ? 'remove.sent' : 'remove.ask', { title })),
        this.#act(say('remove'), () => { void off() }, true), keep)
      keep.focus()
      into.scrollIntoView?.({ block: 'nearest' })
    }
    const off = async (): Promise<void> => {
      for (const button of into.querySelectorAll('button')) button.disabled = true
      const back = await entries.remove(one.entry).catch(() => null)
      if (!this.#root.isConnected) return
      if (!back) { into.replaceChildren(make('p', '', say('remove.stayed', { title })), this.#act(say('keep'), show)); return }
      // Stood on its own tile there is no other page to turn to: a new one would be made, and walked to.
      if (one.open && !this.#room.fixed?.()) await this.#begin()
      this.#nodes.get(LEAF_GONE)?.remove()
      this.#nodes.delete(LEAF_GONE)
      this.#mine = (this.#mine ?? []).filter(each => each.entry.join('/') !== one.entry.join('/'))
      // Taken back from its host too: what was read there before is not somebody else's.
      if (this.#others) this.#others = { ...this.#others, entries: this.#others.entries.filter(each => each.sig !== one.sig && !(each.mine && each.when === one.when)) }
      this.#gone = { key: `mine/${one.entry.join('/')}`, title, back, left: !!back.left }
      this.#lay()
      this.#go(LEAF_GONE, true)
      this.#nodes.get(LEAF_GONE)?.querySelector('button')?.focus({ preventScroll: true })
      void this.#list()
    }
    show()
  }

  /** What was just taken off, and the way to put it back. */
  #removed(node: HTMLElement): void {
    const { key, title, back, left } = this.#gone!
    const read = make('div', 'read')
    read.dataset['still'] = ''
    const undo = this.#act(say('undo'), () => {
      undo.disabled = true
      void this.#room.entries!.restore(back as never).catch(() => false).then(done => {
        if (!this.#root.isConnected) return
        if (!done) { undo.disabled = false; return }
        this.#gone = null
        this.#lay()
        void this.#list().then(() => this.#go(this.#nodes.has(key) ? key : LEAF_PAGE, true))
      })
    }, true)
    read.append(make('p', 'invite', say(left ? 'removed.left' : 'removed', { title })), undo)
    node.append(this.#scroll(read))
  }

  /** The end of the strip: still being asked for, not answered, or nothing yet. */
  #last(node: HTMLElement, state: 'busy' | 'unreached' | 'none'): void {
    const read = make('div', 'read')
    read.dataset['still'] = ''
    read.append(make('p', 'invite', say(state === 'busy' ? 'waiting.busy' : state === 'unreached' ? 'unreached' : this.#show === 'all' ? 'all.none' : 'entries.none')))
    if (state === 'unreached') read.append(this.#act(say('again'), () => { this.#asked = null; this.#others = null; this.#lay(); this.#ask() }))
    node.append(this.#scroll(read))
  }

  /** The scroll an entry is written on: torn down both sides, a roller at its head and its foot. */
  #scroll(read: HTMLElement): HTMLElement {
    const sheet = make('div', 'sheet')
    sheet.classList.add(`${C}-paper`)
    sheet.append(make('i', 'roller', undefined, { 'aria-hidden': 'true' }), read, make('i', 'roller', undefined, { 'aria-hidden': 'true' }))
    return sheet
  }

  /** Under the entry: send it to the site it was written on, and where it stands there. */
  #sending(sends: PagesSends): { readonly node: HTMLElement; look(): void } {
    const node = make('div', 'send', undefined, { 'aria-live': 'polite' })
    node.addEventListener('click', event => event.stopPropagation())
    // While it asks or sends, a change on the page does not redraw it.
    let busy = false, looked = 0
    const look = (): void => {
      if (busy) return
      const mine = ++looked
      void sends.at().catch(() => null).then(at => {
        if (!this.#root.isConnected || busy || mine !== looked) return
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
      if (!this.#root.isConnected) return
      if (came === 'sent') { again(); void this.#list(); return }
      node.replaceChildren(make('p', '', say(`send.${came}`, { host })), press('press', say('send.back'), again))
    }
    return { node, look }
  }

  /** A line of the page that is one thing's: a press opens it. */
  #line(name: string, inside: readonly (Node | string)[], fixed = false): HTMLElement {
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
    return [this.#line(marks.name, [...(called ? [inkLabel(called)] : []), ...rows], fixed)]
  }

  #shown({ name, sigs }: PagesKept['pictures'], read: PagesRoom['picture'], fixed = false): HTMLElement[] {
    if (!read) return []
    const called = this.#room.things().find(one => one.name === name)?.called ?? ''
    return sigs.map(sig => {
      const image = make('img', 'picture', undefined, { alt: called })
      let url = this.#pictures.get(sig)
      if (!url) this.#pictures.set(sig, url = read(sig).then(blob => blob ? URL.createObjectURL(blob) : null).catch(() => null))
      const line = make('div', 'photo')
      line.append(this.#line(name, [image], fixed))
      if (!fixed && this.#room.writes && this.#room.takeOff) {
        line.append(press('photo-off', '\u00d7', () => this.#room.takeOff!(sig), { 'aria-label': `${say('remove')}: ${called}` }))
      }
      void url.then(at => { if (at) image.src = at; else line.remove() })
      return line
    })
  }

  /** The entry, set to be read: the name, what it looked like, what is told of it, and its marks last. */
  #set(lines: ReturnType<typeof pageLines>, marks: PagesKept['marks'], pictures: readonly HTMLElement[], fixed = false): HTMLElement[] {
    const set = this.#lines(lines, fixed)
    const named = lines[0]?.kind === 'name' ? 1 : 0
    return [...set.slice(0, named), ...pictures, ...set.slice(named), ...this.#marks({ marks }, fixed)]
  }

  /** The lines of an entry; `fixed`: to be read only. */
  #lines(lines: ReturnType<typeof pageLines>, fixed = false): HTMLElement[] {
    return lines.map(line => {
      if (line.kind === 'name') return make('h1', 'name', line.text)
      if (line.kind === 'prose') {
        const prose = make('p', 'prose')
        prose.append(...inkLines(line.text))
        return prose
      }
      const inside = [inkLabel(line.part), ' ', make('em', '', line.answers.join(', ') || '…')]
      return this.#line(line.name, inside, fixed)
    })
  }

  // ── what waits for the owner ────────────────────────────────────────

  /** How many wait, on the bar. */
  #count(): void {
    void this.#room.waiting!.read().then(({ entries }) => {
      const button = this.#foot.querySelector<HTMLElement>('[data-view="waiting"]')
      if (button && entries.length) button.textContent = say('waiting.count', { count: entries.length })
    }).catch(() => undefined)
  }

  #waits(view: HTMLElement): void {
    const waiting = this.#room.waiting!
    const here = (): boolean => view.isConnected
    view.classList.add(`${C}-entries`)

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
      page.append(make('p', 'note', this.#day(one.when)), ...this.#lines(pageLines(one.words, this.#room.things()), true), ...this.#marks(one, true), acts)
      view.replaceChildren(this.#scroll(page))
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

  /** Make the chat; answers what draws it again when it is come back to. */
  #chat(view: HTMLElement): () => void {
    const room = this.#room
    // A press here is not one on what lies beneath.
    view.addEventListener('click', event => event.stopPropagation())
    const chat = new InterviewChat(view, {
      mark: C, appMark: 'journal', said: this.#said,
      words: { type: say('chat.type'), send: say('chat.send') },
      tell: text => tell(text).finally(() => { this.#reading = null }),
    })

    // ── what it can do ──
    const act = (name: string, label: string, press: () => void, more: Partial<PagesOption> = {}): PagesOption => ({ name, label, press, ...more })
    /** One that puts something on the entry on the page: what is typed after it is that entry's too. */
    const adds = (name: string, label: string, press: () => void, more: Partial<PagesOption> = {}): PagesOption =>
      act(name, label, () => { this.#asking = true; press() }, more)
    /** The other ways a line may be typed: the words hold them in one text. */
    const ways = (word: PagesWord, ...also: PagesWord[]): Pick<PagesOption, 'ways'> => ({ ways: [...say(word).split('|'), ...also.map(one => say(one))] })
    const quiet = { quiet: true }, common = { common: true }
    const readable = (): boolean => !this.#blank() || this.#nodes.has(LEAF_PAGE)
    const read = (more = {}): PagesOption => act('read', say('chat.read'), () => { if (readable()) this.#go(LEAF_PAGE); else aside(say('nothing')) }, { ...ways('chat.read.ways'), ...more })
    const mine = (): PagesOption => act('mine', say('start.mine'), () => this.#see('mine'), { ...common, ...ways('start.mine.ways', 'entries') })
    const wheel = (thing: PagesThing, more = {}): PagesOption => adds(thing.name, say('wheel'), () => room.open(thing.name), { ...ways('wheel.ways'), ...more })
    const every = (): PagesOption => act('list', say('start.list'), () => show('all'), ways('start.list.ways'))
    const other = (): PagesOption => act('else', say('start.else'), () => show('few'), quiet)
    const title = (): string => this.#title() || say('untitled')
    /** The things with a line of their own above the rest. */
    const known = (things: readonly PagesThing[]): { photo: PagesThing | undefined; own: PagesThing | undefined } =>
      ({ photo: things.find(one => one.name === room.kept?.().pictures.name), own: things.find(one => one.own) })

    /** Everything there is to do now; it opens on the first five of the common ones. */
    const can = (): PagesOption[] => {
      const blank = this.#blank(), { photo, own } = known(room.things())
      return [
        act('new', say('start.new'), () => { void this.#begin().then(there => { if (there) ask() }) }, { ...common, main: true, ...ways('start.new.ways') }),
        ...(blank ? [] : [act('on', say('start.on', { title: title() }), () => {
          // Asked about everything already: what was passed over is asked about again.
          if (!open().length) interview.passed.clear()
          ask()
        }, { ...common, ...ways('start.on.ways'), means: 'go on with the entry on the page' })]),
        // Offered until it is known that there are none: the lines under it would move as someone reaches for one.
        ...(this.#lists && (!blank || !this.#mine || this.#mine.some(one => !one.open)) ? [mine()] : []),
        act('all', say('start.others'), () => this.#see('all', true), { ...common, ...ways('start.others.ways', 'all') }),
        act('app', say('start.app'), () => this.#stick({ add: 'app' }, LEAF_ADD), { ...common, ...ways('start.app.ways', 'app') }),
        ...(photo ? [adds(photo.name, say('start.photo'), () => room.open(photo.name), { ...common, ...ways('start.photo.ways') })] : []),
        ...(own ? [wheel(own, common)] : []),
        ...(readable() ? [read()] : []),
        adds('write', say('write'), () => this.edit(), ways('write.ways')),
        ...(room.waiting ? [act('waiting', say('waiting.all'), () => this.#see('waiting'), { ways: [say('waiting')] })] : []),
      ]
    }
    /** Everything the room has, by its name as on the App tab. */
    const named = (things: readonly PagesThing[]): PagesOption[] => things.map(one => one.earlier
      ? act(one.name, one.called, () => { if (this.#lists) this.#see('mine'); else room.open(one.name) })
      : adds(one.name, one.called, () => room.open(one.name), { means: `open this to add it to the entry: ${one.called}` }))
    /** What of it has no line above. */
    const parts = (): PagesOption[] => {
      const things = room.things(), { photo, own } = known(things)
      return named(things.filter(one => one !== photo && one !== own && !(one.earlier && this.#lists)))
    }
    /** Whether a model reads what is typed: a person's to turn, and never told to the model as something it could do. */
    const reader = (): PagesOption[] => !by ? [] : [reads
      ? act('reader', say('chat.reader.off'), () => letRead(false), ways('chat.reader.stop'))
      : act('reader', say('chat.reader.on'), () => letRead(true))]
    /** Stop, said again once it has stopped: known still, and never an entry. It is no line of its own. */
    const stopped = (): PagesOption[] => by && !reads
      ? [act('reader.stopped', say('chat.reader.off'), () => aside(say('chat.reader.stopped')), ways('chat.reader.stop'))] : []
    const list = (which: 'few' | 'all'): void => {
      interview.stop()
      this.#options = which
      const first = !this.#said.length
      // Everything was asked about: the page that came of it is the first thing to read.
      const told = !first && this.#asking && !this.#blank() && !open().length
      const lines = which === 'all'
        ? [...can(), ...reader(), this.#blank() ? say('adding.new') : say('adding', { title: title() }), ...parts(), act('back', say('send.back'), () => show('few'), quiet)]
        : [...(first ? [say('start')] : []), ...commonOptions([...(told ? [read(common)] : []), ...can()]), every(), ...(first ? [say('start.swipe', { mine: say('entries'), all: say('all') })] : [])]
      const says = (all: readonly (InterviewPress | string)[]): string => JSON.stringify(all.map(one => typeof one === 'string' ? one : one.label))
      // Drawn again only where they say something else, so a press is never pulled from under a finger.
      if (says(lines) !== says(chat.offered)) chat.offer(lines)
    }
    const show = (which: 'few' | 'all'): void => {
      if (!this.#options) chat.app(say('start.what'))
      list(which)
      chat.paint()
    }
    /** Say something in passing: what is asked is asked again after it, and what is offered stays under it. */
    const aside = (text: string): void => {
      chat.app(text)
      if (interview.about) interview.next(); else chat.paint()
    }

    // ── who reads ──
    /** Who there is to read, and whether they do. */
    let by = '', reads = false, noted = ''
    /** Say over the box who reads what is typed, with the way to stop it. True where somebody does. */
    const readBy = async (): Promise<boolean> => {
      const who = room.hear && await room.reads?.().catch(() => '') || '', on = !!who && await readsKept()
      const changed = who !== by || on !== reads
      by = who; reads = on
      const note = reads ? say('chat.reader', { name: by }) : ''
      if (note !== noted) chat.note(noted = note, { label: say('chat.reader.stop'), quiet: true, press: () => letRead(false) })
      if (changed) draw()
      return reads
    }
    const letRead = (on: boolean): void => {
      keepReads(on)
      void readBy().then(() => aside(say(on ? 'chat.reader.started' : 'chat.reader.stopped')))
    }

    // ── what it asks ──
    /** The next thing the page does not say. */
    const open = (): InterviewQuestion<PagesChoice>[] => {
      const tells = room.things().filter(one => one.tells)
      const next = interviewNext(room.words(), tells, interview.passed)
      const thing = tells.find(one => one.name === next?.name)
      return thing ? [{ name: thing.name, ask: pagesQuestion(thing.name, thing.called), ...(thing.own ? {} : { choices: () => thing.choices() }) }] : []
    }
    const interview = this.#interview = new Interview<PagesChoice>(chat, {
      open,
      get skip() { return say('chat.skip') },
      take: (name, answer) => room.choose(name, answer, true),
      last: ({ name }, skip) => {
        const own = room.things().find(one => one.name === name && one.own)
        return [...(own ? [wheel(own, quiet)] : []), skip, ...(this.#blank() ? [] : [read(quiet)]), other()]
      },
      end: () => { chat.app(say('chat.end')); list('few'); chat.paint() },
    })
    /** Ask about the next thing. */
    const ask = (): void => {
      this.#asking = true
      this.#options = null
      interview.next()
    }

    /** Typed words with no model to read them: the answer to what was asked, else part of the story. */
    const plainly = (text: string, name: string | undefined): void => {
      const thing = room.things().find(one => one.name === name)
      if (!thing) { room.write(withStory(room.words(), text)); return }
      const said = thing.names ? [text.replace(/\s+/g, ' ')] : text.split(/[,，、\n]/)
      for (const part of said.map(one => one.replace(/[:：]/g, ' ').trim()).filter(Boolean)) room.choose(thing.name, { label: part }, true)
      interview.passed.add(thing.name)
    }
    const tell = async (text: string): Promise<void> => {
      // What stood over the box when this was typed: nobody it did not name reads it.
      const stood = noted
      const coming: Promise<unknown> | null = this.#ready ? this.#opening : room.ready
      // What is on the page is not known yet, so neither is whether this belongs to it. It waits in sight.
      chat.box.value = text
      if (coming) await coming.catch(() => undefined)
      // Who reads now, before the words are matched: Stop is known as soon as somebody could read.
      if (this.#root.isConnected) await readBy()
      if (!this.#root.isConnected) return
      if (chat.box.value === text) chat.box.value = ''
      else if (chat.box.value.startsWith(text)) chat.box.value = chat.box.value.slice(text.length)
      // A line on offer, said in its own words, is that line.
      const line = chat.offered.find((one): one is InterviewPress => typeof one !== 'string' && sameWords(one.label, text))
      if (line) { line.press(); return }
      // An option typed whole is that option. While something is asked, a thing's bare name is an answer like any other word.
      // What there is nothing of to read is known too: it says so, and is never kept as an entry.
      const typed = optionSaid(text.replace(/\.$/, ''), [
        ...(interview.about ? [] : [...named(room.things()), other()]), ...can(), ...reader(), ...stopped(), ...(this.#lists ? [mine()] : []), read(), every(),
      ])
      if (typed && !typed.rest) { typed.option.press(); return }
      // Told before anything was chosen: it is a new entry's, never an older one's. On an entry's own tile it is that entry's.
      const fresh = !this.#asking && !room.fixed?.(), begun = this.#begun, about = interview.about
      const asks = [...can(), ...(about ? [] : parts()), every()]
      this.#options = null
      chat.you(text); chat.paint()
      this.#reading = chat.said.at(-1)!
      const answer = reads && !!stood && noted === stood ? await room.hear!(text, asks, fresh ? '' : room.words(), about?.ask ?? '').catch(() => null) : null
      if (!this.#root.isConnected) return
      // Stopped while it read: nothing it made of the words is used, and they are taken as typed.
      const heard = reads ? answer : null
      // Gone on to something else meanwhile: another entry, the pen, another question, or this one answered or passed over.
      // The answer is let go, and what was typed is still in the chat. The options alone are no other thing.
      const now = interview.about?.name
      if (begun !== this.#begun || fresh && this.#asking || this.#editing || now && now !== about?.name || about && interview.passed.has(about.name)) {
        if (!this.#options && !now) list('few')
        return
      }
      // Asked for rather than told: it is done, as if its line were pressed, and nothing is written.
      const wanted = heard?.does && [...can(), ...parts(), every()].find(one => one.name === heard.does)
      if (wanted) { this.#options ??= 'few'; list(this.#options); wanted.press(); return }
      if (fresh) {
        const turned: 'few' | 'all' | null = this.#options
        if (!await this.#begin()) return
        this.#options = turned
        if (turned) list(turned)
      }
      this.#asking = true
      const things = room.things()
      // A name the page has already is never written over by what a model took for one.
      const namer = heard?.name ? things.find(one => one.names && !pageSays(room.words(), one, things)) : undefined
      if (heard && (namer || heard.parts.length || heard.story)) {
        const wrote = [...(namer ? [{ thing: namer, answers: [heard.name] }] : []), ...heard.parts]
        for (const { thing, answers } of wrote) for (const label of answers) room.choose(thing.name, { label }, true)
        if (heard.story) room.write(withStory(room.words(), heard.story))
        // Not asked again: what was just written, which is on the page a moment later, and what was asked, wherever its answer went.
        for (const name of [...wrote.map(one => one.thing.name), ...(about ? [about.name] : [])]) interview.passed.add(name)
      } else plainly(text, about?.name)
      // Turned to the options while it was read: what was told is written, and they stay.
      if (!this.#options) ask()
    }

    const draw = (): void => { if (this.#ready && this.#options) { list(this.#options); chat.paint(false) } }
    this.#chatDrawn = draw
    return () => { draw(); void readBy() }
  }
}
