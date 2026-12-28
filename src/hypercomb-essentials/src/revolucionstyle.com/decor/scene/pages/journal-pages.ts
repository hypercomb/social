// revolucionstyle.com/decor/scene/pages/journal-pages.ts
//
// THE JOURNAL AS PAGES, on every surface (D-49), as one strip that is swiped
// (D-53, jwize 2026-12-23: "you should be able to view other entries in the
// gallery by left and right swiping"). Over the room, taking the whole
// surface. The strip's first leaf is where an entry is added, one of two ways,
// each a tab at the top:
//
//   CHAT   says first how it all works, a line for each thing there is to do,
//          then asks about one part after another and writes the answers. An
//          answer offered is a line of its own, never a capsule.
//   APP    a launcher over the whole surface: every thing the room has, each
//          opening its own picker.
//
// After it, a leaf for each entry, every one the scroll it is written on
// (pages-paper.ts, pages-ink.ts): the one being written first, then the rest,
// newest first. At the foot, whose they are: the participant's own, or all;
// and on the owner's hive what visitors sent (D-52). Arrows beside them turn
// a leaf for whoever does not swipe.
//
// Over the strip stands the cigar of the entry in sight, live (D-54,
// pages-smoke.ts): it follows what that entry says as it is said, and the
// next one's as the strip is swiped. Pressed, it comes forward to fill the
// surface with that entry's story beside it (D-57, pages-close.ts); the pages
// wait under it as they were.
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
// has a model of their own, what they type is read by it (`PagesRoom.hear`).

import { WritingAids, glyphPicture, type WritingAid, type WritingGlyphPart } from '../writing/writing-aids.js'
import { tunedTo } from '../../../journal/choices/choice-tuning.js'
import { headingFor, openPoint, pointText, pointTitleOf, tidyPoints } from '../../../journal/timeline/smoke-points.js'
import { answerRuler, type AnswerRuler, type RulerStop } from '../../kit/picker-panel/answer-ruler.js'
import { sceneSheet } from '../scene-host.js'
import { journeyOf, journeyWord } from './pages-journey.js'
import { keepStanding, standingKept, standingNow } from './pages-keep.js'
import {
  ADD_WAYS, PAGES_SHOWS, interviewNext, pageLines, pageSays, withStory,
  type Heard, type PagePart, type PagesShow, type PagesStanding,
} from './pages-model.js'
import { endLine, endNode, endPress, linkPress, pageEnd, type PageEnd } from './pages-finish.js'
import { inkLabel, inkLines } from './pages-ink.js'
import { PAGES_ATTRIBUTE, PAGES_CLASS as C, PAGES_CSS } from './pages-sheet.js'
import { toldPictures, type ToldPictures } from './pages-screen-pictures.js'
import { PagesSmoke, type PagesSmokeMaking } from './pages-smoke.js'
import { THROUGH_PLAIN, throughShape } from './pages-through.js'
import { THROUGH_CSS } from './pages-through-sheet.js'
import { JournalScreen } from './screen/journal-screen.js'
import SCREEN_RULES from './screen/screen-rules.json'
import { pointOnlyLines, screenPointBlocks, screenTimeline, type TimelineFrom } from './screen/screen-points.js'
import { levelOn } from './screen/screen-thirds.js'
import type { ScreenEntry, ScreenStep } from './screen/screen-told.js'
import { UNTOLD, answerOf, toldSaid, type Told } from './pages-told.js'
import { toldAt } from './pages-told-at.js'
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
  /** Everything it holds, by word. */
  readonly held?: Told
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
  /** What it holds in its own fields, by word. */
  readonly held?: Told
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

/** An entry as a list of them names it: enough to say which it is, and the way to its page. */
export interface PagesIndexRow {
  readonly title: string
  readonly when: number
  /** Who offers it; '' for one the participant keeps. */
  readonly by: string
  readonly mine: boolean
  readonly posted: boolean
  /** Its document, by signature; '' where that is not known. */
  readonly sig: string
  /** Turn the strip to its page. */
  go(): void
}

/** A leaf of the room's own at the head of everyone's entries: all of them at once, drawn by the room. */
export interface PagesIndex {
  readonly element: HTMLElement
  /** The entries as they lie now, newest first. `state`: still asked for, some did not answer, or neither. */
  lay(rows: readonly PagesIndexRow[], state: '' | 'busy' | 'unreached'): void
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
  readonly held?: Told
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
  /** The things the page still lacks before it is one that can be sent, by name; none while the page is bare. */
  lacks?(): readonly string[]
  /** What waits for the participant, on their own site. */
  readonly waiting?: PagesWaiting<any> | undefined
  /** Put words on the page, and keep them. */
  write(words: string): void
  /** Open a thing, as a press on it in the room. With a `point` (a point of the smoke's timeline, by its id), what is chosen is written under that point's heading: a change at that place. Without one, into the whole smoke's words. */
  open(name: string, point?: string | null): void
  /** Write one answer of a thing, or take it off. */
  choose(name: string, choice: PagesChoice, on: boolean): void
  /** The stops one answer of a thing comes in, and which of them its line (`held`) says; null for one that comes in none (D-56). */
  stops?(name: string, answer: string, held: readonly string[]): { readonly stops: readonly RulerStop[]; readonly at: number } | null
  /** Stand an answer the page gives at one of its stops. */
  tune?(name: string, answer: string, stop: RulerStop): void
  /** Whether the participant may write here. */
  readonly writes: boolean
  /** Whether the frame has a way out in its corner. */
  readonly leaves: boolean
  /** The place is itself an entry: its page is what is shown first. */
  fixed?(): boolean
  readonly others: PagesOthers
  /** Everyone's entries open on a list of them. Absent, they are only swiped through, as the journal's are. */
  readonly index?: PagesIndex | undefined
  /** Read what was typed with the participant's own model; null where there is none. */
  hear?(typed: string): Promise<Heard | null>
  /** Stand the cigar over the pages. */
  readonly smoke?: PagesSmokeMaking
  /** Whether the room the journal stands in is an evening one: what is read over it wears the evening's inks. */
  evening?(): boolean
}

const fold = (text: string): string => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** The most answers the chat offers for one thing. */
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

/** The entry in sight, whole, for its close-up. */
interface InSight {
  readonly title: string
  /** Who and when. */
  readonly note: string
  readonly words: string
  readonly marks: PagesKept['marks']
  readonly pictures: readonly string[]
  readonly picture?: PagesRoom['picture']
  /** Everything it holds, by word: read again when one third of it is in sight. */
  readonly held?: Told
  /** It is still being read. */
  readonly busy?: boolean
}
const UNREAD: InSight = { title: '', note: '', words: '', marks: null, pictures: [] }

/** A leaf of the strip. */
interface Leaf {
  readonly key: string
  /** Write it, once, when it is near. */
  fill(node: HTMLElement): void
}

const LEAF_ADD = 'add'
/** How long the strip has stood still when it is at rest, in milliseconds. */
const STRIP_RESTS = 140
const LEAF_PAGE = 'page'
const LEAF_GONE = 'gone'
const LEAF_INDEX = 'index'
const LEAF_WAITING = 'waiting'
const LEAF_LAST = 'last'
/** A language read from the right is known by its own letters: the first letter of one of the journal's words in it. */
const READ_FROM_RIGHT = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u
/** Whether a leaf is an entry: the one being written, one of the participant's own, or somebody's. */
const isEntry = (key: string): boolean => key === LEAF_PAGE || key.startsWith('mine/') || key.startsWith('all/')

export class JournalPages {
  readonly #room: PagesRoom
  readonly #root: HTMLElement
  readonly #top: HTMLElement
  readonly #body: HTMLElement
  readonly #strip: HTMLElement
  readonly #foot: HTMLElement
  /** The row over the bar where a page is finished, and what stands there for each leaf (pages-finish.ts). */
  readonly #finish: HTMLElement
  readonly #ends = new Map<string, HTMLElement>()
  readonly #sending: PageEnd | null
  #standing: PagesStanding
  /** The leaves as they lie, each with its node, and which one is shown. */
  #leaves: Leaf[] = []
  readonly #nodes = new Map<string, HTMLElement>()
  #now = ''
  /** The strip is on its way there by itself: what it passes is not chosen. */
  #aim = ''
  /** Set while the strip moves; and whether the cigar is owed the leaf it rests on. */
  #moving: ReturnType<typeof setTimeout> | undefined
  #dim = false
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
  readonly #smoke: PagesSmoke | null
  /** What each entry that was read says, by its leaf; null where it could not be read. */
  readonly #tells = new Map<string, Told | null>()
  /** The same entries whole, for their close-up. */
  readonly #reads = new Map<string, InSight>()
  /** The journal screen, while the entry in sight is read on it (D-59); and its rulers, each by the answer it is of. */
  #close: JournalScreen | null = null
  /** The place of the smoke it has in view, 0 (the light) to 1 (the last of it): the cigar over it is told as the entry stood then (pages-told-at.ts). Null: the whole smoke. */
  #at: number | null = null
  /** How the cigar lay with the whole smoke in view, and whose it was: the screen is laid for the whole cigar whatever place is in view. */
  #rested: { readonly of: string; readonly shape: ScreenEntry['shape'] } | null = null
  /** The frame the cigar is next told in (`#lightNext`); 0, none asked for. */
  #lighting = 0
  /** Whether the screen is to be drawn again after it. */
  #drawing = false
  /** The pictures of the answers it shows, let go of with it. */
  #drawn: ToldPictures | null = null
  /** The answers of the thing a third's stroke is drawn by, least to most, each as every way it is said: asked for once, the first time the screen stands. */
  #scale: readonly (readonly string[])[] | null = null
  readonly #rulers = new Map<string, AnswerRuler>()
  /** An answer whose ruler is being moved: it is seen there before it is kept. */
  #trying: { readonly name: string; readonly answer: string; readonly stop: string } | null = null
  /** Each picture shown, once read. */
  readonly #pictures = new Map<string, Promise<string | null>>()
  // The chat, for as long as the journal is up.
  readonly #said: { by: 'journal' | 'you'; text: string }[] = []
  readonly #passed = new Set<string>()
  #about: PagesThing | null = null
  /** The chat has turned the cigar to what it asks about. */
  #facing = false
  /** The chat is asking about an entry; until then it says how to begin. */
  #asking = false
  #chatDrawn: (() => void) | null = null
  #chatAsks: (() => void) | null = null

  constructor(room: PagesRoom) {
    this.#room = room
    const first = this.#standing = standingNow()
    sceneSheet(room.host, 'pages', PAGES_CSS)
    sceneSheet(room.host, 'pages-through', THROUGH_CSS)
    const root = this.#root = make('div', '')
    root.className = C
    if (room.leaves) root.dataset['leave'] = ''
    this.#top = make('div', 'top', undefined, { role: 'tablist' })
    this.#body = make('div', 'body')
    this.#strip = make('div', 'strip')
    this.#foot = make('div', 'foot')
    this.#finish = make('div', 'finish')
    this.#sending = room.sends ? this.#sendsPage(room.sends) : null
    if (this.#sending) this.#ends.set(LEAF_PAGE, this.#sending.node)
    this.#body.append(this.#strip)
    this.#smoke = room.smoke ? new PagesSmoke(room.host, root, room.smoke, {
      label: (called, told) => [called, ...toldSaid(told, count => say('waiting.minutes', { count }))].join(', '),
      near: say('near'),
    }) : null
    root.append(this.#top, ...(this.#smoke ? [this.#smoke.node] : []), this.#body, this.#finish, this.#foot)
    if (this.#smoke) {
      this.#smoke.onNear = () => this.comeNear()
      this.#smoke.onGone = () => { this.#close?.close(true); short.remove() }
    }
    // On a surface too short for the band, the close-up is still one press away.
    const short = press('short', undefined, () => this.comeNear(), { 'aria-label': say('near'), 'aria-haspopup': 'dialog' })
    if (this.#smoke) root.append(short)
    // A press on this layer is never the room's beneath it.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove'] as const) {
      root.addEventListener(type, event => event.stopPropagation(), { passive: true })
    }
    this.#strip.onscroll = () => { this.#moves(); this.#swiped() }
    this.#strip.addEventListener('scrollend', () => this.#settled(), { passive: true })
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
      short.append(glyphPicture(room.things().find(one => one.names)?.glyph, ''))
      this.#smoke?.begin()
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

  /** One step back: out of the screen as its own Escape goes, the pen down, else to where an entry is added. False where that already stands. */
  back(): boolean {
    const screen = this.#close
    if (screen) {
      // The journal's Escape is heard before the screen's own keys, so the step is the screen's own to take (`back`): out of the opened viewport, else what a hand highlighted is given up, else the screen closes. A pointer only resting on a line is not what Escape is for, and the screen knows which it is.
      screen.back()
      return true
    }
    if (this.#editing) { this.#editing.done(); return true }
    const home = this.#leaves[0]?.key
    if (!home || this.#now === home || this.#room.fixed?.()) return false
    this.#go(home)
    return true
  }

  /** The close-up is up. */
  get near(): boolean { return !!this.#close }

  /** Something is being chosen for a thing, or no more: what stands over the pages is turned to where it shows. */
  about(name: string | null): void {
    if (name === null) this.#trying = null
    const word = name === null ? null : journeyWord(name)
    if (this.#close) this.#close.about(word)
    else this.#smoke?.face(word)
    this.#light()
  }

  /** An answer is being moved along its stops; `stop` null: no more, what the page says stands. */
  tries(name: string, answer: string, stop: string | null): void {
    this.#trying = stop === null ? null : { name, answer: answerOf(name, answer), stop }
    this.#light()
  }

  /** Another level is about to lie over these views: the pen is put down, and
   *  they wait as they stand. */
  rest(): void { this.#editing?.done() }

  /** Write on the page: over all of it, in large type. The rail is the bar
   *  over it here (move a line, Done); its icons are the Icons view's. */
  edit(opening?: string, at?: { readonly caret: number; readonly wrote?: readonly string[] }): void {
    if (!this.#room.writes || !this.#ready || this.#editing) return
    this.#close?.close(true)
    this.#wanted = true
    this.#lay()
    this.#go('page', true)
    const area = make('div', 'edit')
    // The box and its aids; under them, over the keyboard, the row that finishes the writing.
    const pen = make('div', 'pen'), put = make('div', 'put')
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
    pen.append(leaf)
    area.append(pen, put)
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
      // A heading the press wrote for this writing that still has nothing under it goes again; words nobody touched since are exactly what they were.
      const words = at?.wrote?.length && box.value === opening ? this.#room.words() : tidyPoints(box.value.replace(/\s+$/, ''), at?.wrote ?? [])
      sized?.disconnect()
      view?.removeEventListener('resize', over)
      if (view?.onscroll === over) view.onscroll = null
      area.remove()
      delete this.#root.dataset['editing']
      if (words !== this.#room.words()) this.#room.write(words)
      this.#told()
    }
    this.#editing = { done }
    help = new WritingAids(pen, box, aids, {
      rail: say('add'), offered: say('answers'), up: say('up'), down: say('down'), done: say('done'),
    }, done)
    help.stand(0)
    const finish = pen.querySelector('.hc-journal-writing-rail-done')
    if (finish) put.append(finish)
    // A keyboard that lies over the page, not beside it: the row stands on it.
    const view = globalThis.visualViewport
    const over = (): void => {
      const under = view ? this.#body.getBoundingClientRect().bottom - view.offsetTop - view.height : 0
      area.style.bottom = under > 1 ? `${under}px` : ''
    }
    view?.addEventListener('resize', over)
    if (view) view.onscroll = over
    over()
    // Written at the foot of the page: that line stays in sight over the answers offered.
    const seen = (): void => {
      const offers = area.querySelector<HTMLElement>('.hc-journal-writing-offers')
      leaf.style.bottom = offers?.offsetHeight ? `${pen.clientHeight - offers.offsetTop + 8}px` : ''
      // The empty paper under the words is half of what shows: a box is never lower than its own padding, and would run on under the keyboard.
      if (leaf.clientHeight) leaf.style.setProperty('--under', `${leaf.clientHeight / 2}px`)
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
    const caret = Math.max(0, Math.min(at?.caret ?? box.value.length, box.value.length))
    box.setSelectionRange(caret, caret)
    // Written in the middle of the page: that line is brought into sight.
    if (caret < box.value.length) {
      const lines = box.value.split('\n').length, line = box.value.slice(0, caret).split('\n').length
      box.scrollTop = Math.max(0, box.scrollHeight * (line / lines) - box.clientHeight / 2)
      follow()
    }
  }

  /** Take the views down; what was being typed is kept. */
  drop(): void {
    clearTimeout(this.#moving)
    this.#editing?.done()
    this.#close?.close(true)
    this.#smoke?.drop()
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
    if (this.#ready) this.#sending?.look()
    this.#close?.draw()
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
    const index = show === 'all' ? this.#room.index : undefined
    if (index) out.push({ key: LEAF_INDEX, fill: node => { node.append(index.element) } })
    if (this.#gone) out.push({ key: LEAF_GONE, fill: node => this.#removed(node) })
    if (show === 'waiting') return [...out, { key: LEAF_WAITING, fill: node => this.#waits(node) }]
    if (this.#ready && (this.#wanted || !this.#blank() || !this.#room.writes && this.#room.fixed?.())) out.push({ key: LEAF_PAGE, fill: node => this.#page(node) })
    const mine = (this.#mine ?? []).filter(one => !one.open)
      .map(one => ({ when: one.when, row: this.#row(one), leaf: { key: `mine/${one.entry.join('/')}`, fill: (node: HTMLElement) => this.#own(node, one) } }))
    // One of their own read back from a host is not shown twice, nor as it was before it was changed.
    const known = new Set((this.#mine ?? []).flatMap(one => [one.sig, one.when]))
    const others = show === 'all' ? (this.#others?.entries ?? []).filter(one => !known.has(one.sig) && !(one.mine && known.has(one.when)))
      .map(one => ({ when: one.when, row: { title: one.title, by: one.by, mine: !!one.mine, posted: true, sig: one.sig }, leaf: { key: `all/${one.sig}`, fill: (node: HTMLElement) => this.#other(node, one) } })) : []
    const laid = [...mine, ...others].sort((a, b) => b.when - a.when)
    out.push(...laid.map(one => one.leaf))
    if (index) this.#adds(LEAF_INDEX)
    // Something is always there to swipe to, and what did not answer is said.
    const entries = out.some(one => one.key !== LEAF_ADD && one.key !== LEAF_GONE)
    const waits = show === 'all' ? !this.#others : this.#lists && !this.#mine
    const state = waits ? 'busy' : show === 'all' && this.#others!.missing ? 'unreached' : entries ? '' : 'none'
    if (state) out.push({ key: `${LEAF_LAST}/${show}/${state}`, fill: node => this.#last(node, state) })
    if (index) {
      // The one on the page is an entry too, and is listed where its day puts it.
      const open = out.some(one => one.key === LEAF_PAGE) ? (this.#mine ?? []).filter(one => one.open) : []
      const rows = [...open.map(one => ({ when: one.when, row: this.#row(one), leaf: { key: LEAF_PAGE } })), ...laid].sort((a, b) => b.when - a.when)
      index.lay(rows.map(({ when, row, leaf }) => ({ ...row, when, go: () => this.#go(leaf.key, true) })), state === 'none' ? '' : state)
    }
    return out
  }

  #row(one: PagesEntry): Omit<PagesIndexRow, 'when' | 'go'> {
    return { title: one.title, by: '', mine: true, posted: one.posted, sig: one.sig ?? '' }
  }

  /** Lay the leaves as they should lie now. A leaf that stays is not touched. */
  #lay(): void {
    const next = this.#order()
    const same = next.length === this.#leaves.length && next.every((one, at) => one.key === this.#leaves[at]!.key)
    if (!same) {
      const was = this.#leaves.findIndex(one => one.key === this.#now)
      this.#leaves = next
      const keys = new Set(next.map(one => one.key))
      for (const [key, node] of this.#nodes) if (!keys.has(key)) { node.remove(); this.#nodes.delete(key); this.#hears.delete(key); if (key !== LEAF_PAGE) this.#ends.delete(key); this.#tells.delete(key); this.#reads.delete(key) }
      next.forEach(({ key }, at) => {
        let node = this.#nodes.get(key)
        if (!node) this.#nodes.set(key, node = make('section', 'view', undefined, { 'data-leaf': key.split('/')[0]! }))
        if (this.#strip.children[at] !== node) this.#strip.insertBefore(node, this.#strip.children[at] ?? null)
      })
      // The one shown stays shown; where it went, the one now in its place is.
      const now = keys.has(this.#now) ? this.#now : next[Math.min(Math.max(was, 0), next.length - 1)]?.key ?? ''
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
    const calm = still || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!calm && Math.abs(this.#strip.scrollLeft - node.offsetLeft) > 1) this.#moves()
    this.#stand()
    this.#aim = calm ? '' : key
    this.#strip.scrollTo?.({ left: node.offsetLeft, behavior: calm ? 'instant' : 'smooth' })
  }

  /** The strip moves: the cigar over it waits for the leaf it comes to rest on. */
  #moves(): void {
    clearTimeout(this.#moving)
    this.#moving = setTimeout(() => this.#settled(), STRIP_RESTS)
  }

  #settled(): void {
    if (this.#moving === undefined) return
    clearTimeout(this.#moving)
    this.#moving = undefined
    if (this.#dim) { this.#dim = false; this.#light() }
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
    if ((at > 0 || this.#now === LEAF_INDEX) && this.#show === 'all') this.#ask()
    this.#light()

    const { writes, leaves } = this.#room
    const { add } = this.#standing
    const adding = this.#now === LEAF_ADD
    this.#top.hidden = !writes && !leaves
    this.#tabs(this.#top, writes ? ADD_WAYS.map(one => ({ view: one, word: say(one), on: adding && one === add, chose: () => this.#stick({ add: one }, LEAF_ADD) })) : [])
    const shows = PAGES_SHOWS.filter(one => one === 'all' || (one === 'mine' ? this.#lists : !!this.#room.waiting))
    const whose = make('div', 'whose', undefined, { role: 'tablist' })
    this.#tabs(whose, shows.map(one => ({
      view: one, word: say(one === 'mine' ? 'entries' : one), on: one === this.#show, chose: () => {
        this.#gone = null
        this.#stick({ show: one })
        void this.#list()
        if (one === 'all') { this.#asked = null; this.#ask() }
        this.#go(this.#leaves[this.#room.writes ? 1 : 0]?.key ?? '')
      },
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
    this.#ending()
  }

  /** What finishes the leaf in sight stands on the row over the bar. While the chat is asking, nothing is finished yet. */
  #ending(): void {
    const adding = this.#now === LEAF_ADD
    const chat = adding && this.#standing.add === 'chat'
    const node = chat && !this.#asking ? this.#ends.get(LEAF_ADD) : chat && this.#about ? undefined : this.#ends.get(adding ? LEAF_PAGE : this.#now)
    if (this.#finish.firstChild !== (node ?? null)) this.#finish.replaceChildren(...(node ? [node] : []))
  }

  #unface(): void {
    if (!this.#facing) return
    this.#facing = false
    this.about(null)
  }

  /** `#light`, in the next frame, once however often it is asked; `draw`: and the screen drawn again in the frame after. At once where no frame is coming. */
  #lightNext(draw = false): void {
    if (typeof requestAnimationFrame !== 'function' || document.hidden) { this.#light(); if (draw) this.#close?.draw(); return }
    if (draw) this.#drawing = true
    if (this.#lighting) return
    this.#lighting = requestAnimationFrame(() => {
      this.#lighting = 0
      this.#light()
      if (!this.#drawing) return
      this.#drawing = false
      requestAnimationFrame(() => this.#close?.draw())
    })
  }

  /** The cigar over the pages is the one of the entry in sight. */
  #light(): void {
    if (!this.#smoke) return
    if (this.#moving !== undefined) { this.#dim = true; return }
    const now = this.#now
    if (this.#facing && (now !== LEAF_ADD || this.#standing.add !== 'chat')) { this.#unface(); return }
    if (now === LEAF_ADD || now === LEAF_PAGE) {
      if (!this.#ready) return
      const told = toldAt(this.#room.words(), this.#room.things(), this.#room.kept?.().held, true, this.#at).told, trying = this.#trying
      const said = trying && told.get(trying.name)?.filter((one): one is string => typeof one === 'string')
      this.#smoke.show(said?.includes(trying!.answer) ? new Map([...told, [trying!.name, tunedTo(trying!.name, trying!.answer, trying!.stop, said)] as const]) : told)
      return
    }
    // Still being read, the last one stays over the strip; close up it would be read as this one's. Where there is no entry, it is the plain cigar.
    const entry = now.startsWith('mine/') || now.startsWith('all/')
    // A place of its smoke in view on the screen: it is told as it stood then.
    const read = this.#at !== null ? this.#reads.get(now) : undefined
    const told = read && !read.busy && this.#tells.get(now) ? toldAt(read.words, this.#room.things(), read.held, false, this.#at).told : this.#tells.get(now)
    if (told !== undefined || !entry || this.#close) this.#smoke.show(told ?? UNTOLD)
  }

  #leafOf(node: HTMLElement): string | undefined { return [...this.#nodes].find(([, one]) => one === node)?.[0] }

  /** What an entry on a leaf says, once it is read. */
  #tell(node: HTMLElement, entry: { readonly words: string; readonly held?: Told; readonly marks?: PagesKept['marks']; readonly pictures?: readonly string[]; readonly picture?: PagesRoom['picture'] } | null, title = '', note = ''): void {
    const leaf = this.#leafOf(node)
    if (!leaf) return
    this.#tells.set(leaf, entry && toldAt(entry.words, this.#room.things(), entry.held).told)
    this.#reads.set(leaf, { title, note, words: entry?.words ?? '', marks: entry?.marks ?? null, pictures: entry?.pictures ?? [], ...(entry?.picture ? { picture: entry.picture } : {}), ...(entry?.held ? { held: entry.held } : {}) })
    if (leaf !== this.#now) return
    this.#light()
    this.#close?.draw()
  }

  // ── close up ────────────────────────────────────────────────────────

  /**
   * The entry in sight is read on the journal screen (D-59, screen/journal-screen.ts):
   * one column of large words on a phone, and across its top a viewport the very
   * cigar that stands over the pages is seen through (pages-smoke.ts `through`).
   * Nothing under it is made again: the pages wait as they stand.
   */
  comeNear(): void {
    if (this.#close || !this.#smoke?.stands || !this.#ready) return
    this.#editing?.done()
    this.#settled()
    const smoke = this.#smoke
    this.#drawn = toldPictures()
    let screen: JournalScreen | null = null
    const called = say('near.called')
    this.#close = screen = new JournalScreen({
      root: this.#root, called,
      ...(this.#room.evening?.() ? { evening: true } : {}),
      // The hive's language is read from the right and nothing the journal stands in says so: the screen is told, so its foot leads from the right from its first viewport on.
      ...(READ_FROM_RIGHT.test(called) && !this.#root.closest('[dir]') ? { direction: 'rtl' as const } : {}),
      // It says its first viewport while it is being made: the band sees it once the screen stands (`refit`, below).
      // Under the viewport's box lies the screen's own strip (what its style reads as `--hcs-strip`), on every surface: nothing of the page is read there while nothing is shown, so what the cigar gives off may fade out through it.
      stage: smoke.through(() => screen?.stage ?? null, () => {
        const node = screen?.node
        return node ? parseFloat(node.style.getPropertyValue('--hcs-strip')) || 0 : 0
      }),
      entry: () => this.#entry(),
      picture: of => this.#drawn?.of(of.name, answerOf(of.name, of.answer)) ?? null,
      photo: sig => this.#photo(sig),
      act: what => this.#ended(what),
      turn: by => {
        const next = this.#beside(by)
        if (!next) return
        this.#at = null
        this.#go(next, true)
        this.#close?.draw()
      },
      turns: by => !!this.#beside(by),
      // The place in view: while a hand drags through it nothing is told (the viewport already says where to look); once it lies still the cigar is told what the entry tells there, once.
      moved: (at, settled) => {
        if (!settled || at === this.#at) return
        const rested = this.#at === null
        this.#at = at
        // At a place of the smoke, the cigar is told in the frame after the screen has marked its own lines, and the screen drawn again (below) in the one after that: the three together were one long frame on a slow phone (seen in the app, 2026-12-25). Back to the whole smoke, at once.
        const again = rested !== (at === null) && !!this.#room.writes
        if (at === null) this.#light()
        else this.#lightNext(again)
        // The rulers under a line are the whole smoke's: they stand only while the whole smoke is in view.
        if (again && at === null) this.#close?.draw()
      },
      ...(this.#room.writes ? { comment: (at: number | null) => this.#comment(at) } : {}),
      // A ruler still held is let go of with it: the cigar stands as the entry says.
      closed: () => {
        this.#close = null
        this.#rulers.clear()
        this.#trying = null
        this.#at = null
        this.#rested = null
        this.#drawn?.drop()
        this.#drawn = null
        this.#light()
      },
    })
    smoke.refit()
    this.#light()
    // What a third's stroke is drawn by has its answers in order, least to most: asked for once, and the thirds are told again with where each stands.
    const scaled = this.#scale ? undefined : this.#room.things().find(one => one.name === SCREEN_RULES.stroke.of)
    void scaled?.choices().then(all => {
      this.#scale = all.map(one => [one.label, ...(one.id ? [one.id] : [])])
      this.#close?.draw()
    }).catch(() => undefined)
  }

  /** The entry before (-1) or after (1) the one in sight, among the leaves that are entries. */
  #beside(by: -1 | 1): string | undefined {
    const entries = this.#leaves.map(one => one.key).filter(isEntry)
    const at = entries.indexOf(this.#now === LEAF_ADD ? LEAF_PAGE : this.#now)
    return at < 0 ? (by > 0 ? entries[0] : undefined) : entries[at + by]
  }

  /** One of the acts the screen ends an entry with was pressed. */
  #ended(what: string): void {
    const now = this.#now
    if (what === 'write') { this.edit(); return }
    if (what === 'change') {
      const one = this.#mine?.find(own => `mine/${own.entry.join('/')}` === now)
      if (!one) return
      this.#close?.close(true)
      void this.#begin(one.entry).then(() => { if (this.#root.isConnected) this.#go(LEAF_PAGE, true) })
      return
    }
    // It never came: it is asked for again, as its own leaf asks.
    if (what === 'again') {
      const node = this.#nodes.get(now)
      if (node) this.#leaves.find(one => one.key === now)?.fill(node)
    }
  }

  /** A photograph the entry in sight holds, for the screen. */
  #photo(sig: string): HTMLElement | null {
    const now = this.#now
    const read = now === LEAF_ADD || now === LEAF_PAGE ? this.#room.picture : this.#reads.get(now)?.picture
    if (!read) return null
    const name = this.#room.kept?.().pictures.name ?? ''
    const image = make('img', 'picture', undefined, { alt: this.#room.things().find(one => one.name === name)?.called ?? '' })
    let url = this.#pictures.get(sig)
    if (!url) this.#pictures.set(sig, url = read(sig).then(blob => blob ? URL.createObjectURL(blob) : null).catch(() => null))
    void url.then(at => { if (at) image.src = at; else image.remove() })
    return image
  }

  /** The entry in sight, as the screen reads it: what it tells, in the order it is read, and nothing it does not. */
  #entry(): ScreenEntry {
    const now = this.#now, here = now === LEAF_ADD || now === LEAF_PAGE
    const writes = here && this.#room.writes
    const kept = here ? this.#room.kept?.() : undefined
    const own = here ? this.#mine?.find(one => one.open) : this.#mine?.find(one => `mine/${one.entry.join('/')}` === now)
    const other = here ? undefined : this.#others?.entries.find(one => `all/${one.sig}` === now)
    const seen: InSight = here
      ? { title: '', note: '', words: this.#room.words(), marks: kept?.marks ?? null, pictures: kept?.pictures.sigs ?? [], picture: this.#room.picture }
      : this.#reads.get(now) ?? UNREAD
    const things = this.#room.things(), namer = things.find(one => one.names)?.name
    // Told at points of its smoke (the thirds are three of them), the whole smoke's lines are its steps, with a line for each thing only points tell, and each point is a block after them; told as one smoke, these are all its lines.
    const from = this.#from(here, seen, kept?.held)
    const timeline = screenTimeline(from)
    const steps = journeyOf([...pageLines(pointText(seen.words, null), things), ...pointOnlyLines(from)], { ...(seen.marks ? { marks: seen.marks.name } : {}), pictures: !!seen.pictures.length && !!seen.picture })
    const open = (name?: string): { press?: () => void } => writes && name ? { press: () => this.#room.open(name) } : {}
    // With a place in view, what is chosen for a thing is a change at the point in view there.
    const change = (name: string): { press?: () => void } => writes ? { press: () => { const point = this.#close?.point ?? null; if (point === null) this.#room.open(name); else this.#room.open(name, point) } } : {}
    // One with no name of its own is listed by its first line, and goes by that; never by a word for having none.
    const listed = seen.title && !seen.words.includes(seen.title) ? seen.title : ''
    const entries = this.#leaves.map(one => one.key).filter(isEntry), at = entries.indexOf(now === LEAF_ADD ? LEAF_PAGE : now)
    const lies = this.#smoke?.lies
    // The whole smoke's cigar, whatever place is in view: how it lay the last time nothing was.
    const lying = lies ? throughShape(lies) : THROUGH_PLAIN
    if (this.#at === null || this.#rested?.of !== now) this.#rested = { of: now, shape: lying }
    const shape = this.#rested.shape
    const when = this.#day((own ?? other)?.when ?? 0)
    const language = document.documentElement.lang
    return {
      steps: steps.map((step): ScreenStep => {
        if (step.kind === 'whole') return { ...step, text: step.text || listed, ...open(namer) }
        if (step.kind === 'marks') return { ...step, ...open(step.name) }
        if (step.kind !== 'thing') return step
        // The ruler under an answer says its stop, so the line does not.
        const stops = writes ? step.answers.flatMap(answer => this.#room.stops?.(step.name, answer, step.answers)?.stops.filter(one => one.id !== answerOf(step.name, answer)) ?? []) : []
        const answers = step.answers.filter(answer => !stops.some(one => one.id === answerOf(step.name, answer)))
        // With a place in view the line says what stood then, which is not what these rulers move: they wait for the whole smoke.
        return { ...step, answers, ...change(step.name), ...(writes && this.#at === null ? { under: this.#stops(step.name, step.answers, this.#rulers) } : {}) }
      }),
      thirds: screenPointBlocks(from).map(one => ({
        ...one,
        // The line the stroke is drawn by says where its answer stands among that thing's own, least to most.
        lines: one.lines.map(line => {
          if (line.kind !== 'part' || line.name !== SCREEN_RULES.stroke.of || !this.#scale) return line
          const level = levelOn([...line.answers, ...line.answers.map(answer => answerOf(line.name, answer))], this.#scale)
          return level === null ? line : { ...line, level }
        }),
      })),
      // The rail lies under the cigar where the entry tells a point, and always on the one being written, so a first can be made.
      ...(timeline.points.length || writes ? { timeline } : {}),
      ...(when ? { date: when } : {}),
      ...(other?.by ? { by: other.by } : {}),
      // Their own only where it is one of their own that is in sight: a leaf that is no entry (one just removed, the end of the strip) is nobody's, and is offered no act.
      whose: writes ? 'writing' : !here && own ? 'own' : 'other',
      marks: seen.marks,
      pictures: seen.picture ? seen.pictures : [],
      ...(at >= 0 ? { count: { at: at + 1, of: entries.length } } : {}),
      shape,
      // Still being read, its words are late; one that could not be read never came.
      ...(seen.busy ? { waits: 'late' as const } : !here && this.#tells.get(now) === null ? { waits: 'lost' as const } : {}),
      ...(language ? { language } : {}),
    }
  }

  /** What an entry's timeline is made from: its words, the room's things and what it holds in its own fields. */
  #from(here: boolean, seen: Pick<InSight, 'words' | 'held'>, held?: Told): TimelineFrom {
    const holds = here ? held : seen.held
    return { words: seen.words, parts: this.#room.things(), ...(holds ? { held: holds } : {}), writing: here }
  }

  /**
   * "Write about this moment", pressed on the entry being written with a place
   * in view: the heading for that place is written into the words where it
   * falls in the order smoked, if it is not there already, and the pen goes
   * down on the line under it. On a tick, the point that is there is written
   * under, as its heading stands. With no place in view, the pen goes down at
   * the end of the page. Nothing else in the words changes, and a heading
   * nothing is written under goes again with the pen.
   */
  #comment(at: number | null): void {
    if (!this.#room.writes || !this.#ready) return
    const words = this.#room.words()
    if (at === null) { this.edit(); return }
    const timeline = screenTimeline(this.#from(true, { words }, this.#room.kept?.().held))
    const minutes = timeline.minutes ?? null
    const on = timeline.points.find(point => Math.abs(point.at - at) <= SCREEN_RULES.timeline.on)
    const id = on?.id ?? headingFor(at, { minutes }).id
    const opened = openPoint(words, id, words.length, minutes)
    this.edit(opened.text, { caret: opened.caret, wrote: opened.wrote ? [id] : [] })
  }

  /** The rulers of the answers on a line that come in stops: the same one for the same answer, for as long as it is said. */
  #stops(name: string, answers: readonly string[], held: Map<string, AnswerRuler>): HTMLElement[] {
    const out: HTMLElement[] = []
    for (const [key] of held) if (key.startsWith(`${name}/`) && !answers.some(answer => key === `${name}/${answerOf(name, answer)}`)) held.delete(key)
    for (const answer of answers) {
      const tuning = this.#room.stops?.(name, answer, answers)
      if (!tuning) continue
      const key = `${name}/${answerOf(name, answer)}`
      let ruler = held.get(key)
      if (!ruler) {
        held.set(key, ruler = answerRuler({
          host: this.#room.host, called: answer, ...tuning,
          moving: stop => this.tries(name, answer, stop.id),
          settled: stop => { this.#room.tune?.(name, answer, stop); this.tries(name, answer, null) },
        }))
      } else if (this.#trying?.name !== name) ruler.stand(tuning.at)
      out.push(ruler.node)
    }
    return out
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

  /** What the entry being written goes by: its first line that is not the heading of a third or of any other point of its smoke (D-55). */
  #title(): string { return pointTitleOf(this.#room.words()) }

  /** Another entry on the page, or a new one. On an entry's own tile, a page nothing is on is the new one already. */
  async #begin(entry: readonly string[] | null = null): Promise<void> {
    // What the chat heard was about the entry before it.
    this.#said.length = 0
    this.#passed.clear()
    this.#about = null
    this.#asking = false
    this.#wanted = false
    this.#gone = null
    if (this.#room.entries && (entry || !this.#blank() || !this.#room.fixed?.())) {
      await this.#room.entries.open(entry).catch(() => undefined)
      if (!this.#root.isConnected) return
      // The list is read again after this; what is pressed until then is about this entry, not the last.
      const now = entry?.join('/')
      this.#mine = this.#mine?.map(one => ({ ...one, open: one.entry.join('/') === now })) ?? null
      void this.#list()
    }
    this.#told()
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
        acts)
      // Asked whether to remove it, what is pressed is not drawn again.
      const says = row ? `${row.entry.join('/')}/${row.posted}/${row.sent ?? ''}/${row.title}` : ''
      if (says !== acting) { acting = says; if (row) this.#off(acts, row); else acts.replaceChildren() }
    }
    this.#hears.set(LEAF_PAGE, hear)
    hear()
  }

  #where(one: PagesEntry): string[] {
    return [this.#day(one.when), one.posted ? say('posted') : one.sent ? say(`sent.${one.sent}.short`) : this.#room.sends ? say('sent.not.short') : '']
  }

  /** Another of the participant's own. */
  #own(node: HTMLElement, one: PagesEntry): void {
    const acts = make('div', 'send')
    const change = (): void => {
      void this.#begin(one.entry).then(() => { if (this.#root.isConnected) this.#go(LEAF_PAGE, true) })
    }
    this.#off(acts, one, this.#act(say('change'), change, true))
    if (this.#sending && !one.posted && (!one.sent || one.sent === 'changed')) {
      const end = endNode()
      end.append(endPress(say('send.this'), () => {
        void this.#begin(one.entry).then(() => { if (this.#root.isConnected) { this.#go(LEAF_PAGE, true); this.#sending!.ask() } })
      }, true))
      this.#ends.set(`mine/${one.entry.join('/')}`, end)
      this.#ending()
    }
    this.#whole(node, one.title, () => this.#room.entries!.read(one.entry), [this.#note(this.#where(one)), acts], this.#where(one))
  }

  /** Somebody's. */
  #other(node: HTMLElement, one: PagesOther): void {
    const by = [one.by, this.#day(one.when)]
    this.#whole(node, one.title, () => one.read(), [this.#note(by)], by)
  }

  /** An entry to be read: its name at once, the rest as it is heard. */
  #whole(node: HTMLElement, title: string, ask: () => Promise<PagesRead | null>, foot: readonly HTMLElement[], note: readonly string[]): void {
    const read = make('article', 'read')
    read.dataset['still'] = ''
    node.replaceChildren(this.#scroll(read))
    read.replaceChildren(make('h1', 'name', title || say('untitled')), make('p', 'note', say('waiting.busy')))
    const leaf = this.#leafOf(node)
    if (leaf) { this.#tells.delete(leaf); this.#reads.set(leaf, { ...UNREAD, title, note: say('waiting.busy'), busy: true }) }
    void ask().catch(() => null).then(entry => {
      if (!node.isConnected) return
      this.#tell(node, entry, title, note.filter(Boolean).join(' \u00b7 '))
      if (!entry) {
        read.replaceChildren(make('h1', 'name', title || say('untitled')), make('p', 'invite', say('unreached')),
          this.#act(say('again'), () => this.#whole(node, title, ask, foot, note)), ...foot)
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
    if (state === 'none') { this.#adds(`${LEAF_LAST}/${this.#show}/none`); this.#ending() }
  }

  /** Where entries are read and one can be added and sent, adding one is what the row is for. */
  #adds(leaf: string): void {
    if (!this.#sending || !this.#lists || this.#ends.has(leaf)) return
    const end = endNode()
    end.append(endPress(say('start.new'), () => this.#another(), true))
    this.#ends.set(leaf, end)
  }

  /** The scroll an entry is written on: torn down both sides, a roller at its head and its foot. */
  #scroll(read: HTMLElement): HTMLElement {
    const sheet = make('div', 'sheet')
    sheet.classList.add(`${C}-paper`)
    sheet.append(make('i', 'roller', undefined, { 'aria-hidden': 'true' }), read, make('i', 'roller', undefined, { 'aria-hidden': 'true' }))
    return sheet
  }

  /** The end of the page being written: send it to the site it was written on, and where it stands there. */
  #sendsPage(sends: PagesSends): PageEnd {
    return pageEnd({
      sends,
      here: () => this.#root.isConnected,
      pictures: () => !!this.#room.kept?.().pictures.sigs.length,
      lacks: () => {
        const thing = this.#lacking()
        return thing && { called: thing.called, open: () => this.#room.open(thing.name) }
      },
      sent: () => { void this.#list() },
      another: this.#room.entries ? () => this.#another() : undefined,
    })
  }

  /** The first thing the page needs before it can be sent. */
  #lacking(): PagesThing | null {
    const lacks = this.#room.lacks?.() ?? []
    return this.#room.things().find(one => lacks.includes(one.name)) ?? null
  }

  /** A new entry, begun where the participant last added one. */
  #another(): void {
    void this.#begin().then(() => {
      if (!this.#root.isConnected) return
      this.#stick({}, LEAF_ADD)
      if (this.#standing.add === 'chat') this.#chatAsks?.()
    })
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
    return [this.#line(marks.name, this.#rows(marks), fixed)]
  }

  #rows(marks: NonNullable<PagesKept['marks']>): HTMLElement[] {
    const rows = marks.rows.map(row => {
      const said = make('span', 'mark', undefined, { 'aria-label': row.said, role: 'img' })
      const dots = make('i', '')
      dots.append(...Array.from({ length: marks.of }, (_, at) => make('s', '', undefined, at < row.mark ? { 'data-on': '' } : {})))
      said.append(make('em', '', row.called), dots)
      return said
    })
    const called = this.#room.things().find(one => one.name === marks.name)?.called ?? ''
    return [...(called ? [inkLabel(called)] : []), ...rows]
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
    const end = endNode()
    this.#ends.set(LEAF_WAITING, end)
    this.#ending()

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
      this.#tell(view, one, one.title, this.#day(one.when))
      const page = make('article', 'read')
      const acts = end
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
        if (done.ok) acts.replaceChildren(make('p', '', say('waiting.published'), { 'data-done': '' }), all)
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
      page.append(make('p', 'note', this.#day(one.when)), ...this.#lines(pageLines(one.words, this.#room.things()), true), ...this.#marks(one, true))
      view.replaceChildren(this.#scroll(page))
      view.scrollTop = 0
    }

    const list = (): void => {
      this.#tell(view, null)
      end.replaceChildren()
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
        const foot = end
        const stand = (): void => {
          if (state === 'open') {
            foot.replaceChildren(endLine(say('waiting.open', { page: site, until })),
              linkPress(say('waiting.invite'), say('waiting.invited'), page, say('waiting.title'), true),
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
          ...(closed ? [make('p', 'note', say('waiting.closed', { count: closed }))] : []))
      })
    }
    list()
  }

  // ── the chat ────────────────────────────────────────────────────────

  /** Make the chat; answers what draws it again when it is come back to. */
  #chat(view: HTMLElement): () => void {
    const said = make('div', 'said')
    const log = make('div', 'log', undefined, { role: 'log', 'aria-live': 'polite' })
    const answers = make('div', 'lines')
    said.append(log, answers)
    const tell = make('form', 'tell')
    const box = document.createElement('textarea')
    box.rows = 1
    box.placeholder = say('chat.type')
    box.setAttribute('aria-label', say('chat.type'))
    const send = make('button', '', say('chat.send'))
    send.type = 'submit'
    tell.append(box, send)
    view.append(said, tell)

    const tells = (): PagesThing[] => this.#room.things().filter(one => one.tells)
    const journal = (text: string): void => { this.#said.push({ by: 'journal', text }) }
    const you = (text: string): void => { this.#said.push({ by: 'you', text }) }
    const paint = (): void => {
      log.replaceChildren(...this.#said.map(line => make('p', '', line.text, { 'data-by': line.by })))
      // What was asked last stands at the top of what is seen, with its answers under it.
      const last = log.lastElementChild as HTMLElement | null
      if (this.#asking && last) said.scrollTop = Math.max(0, last.offsetTop - said.offsetTop - 16)
    }

    /** How to begin, and what else there is: a line for each. */
    const start = (): void => {
      const blank = this.#blank()
      const go = (fresh: boolean): void => {
        void (fresh ? this.#begin() : Promise.resolve()).then(() => {
          if (!this.#root.isConnected) return
          this.#asking = true
          ask(); paint()
        })
      }
      const ways: readonly (readonly [string, () => void, boolean?])[] = [
        [say('start.new'), () => go(true), true],
        ...(blank ? [] : [[say('start.on', { title: this.#title() || say('untitled') }), () => go(false)] as const]),
        [say('start.app'), () => this.#stick({ add: 'app' }, LEAF_ADD)],
      ]
      // Where an entry is sent, beginning one stands on the row it is finished on.
      const end = this.#sending ? endNode() : null
      end?.append(...ways.map(([text, act, main]) => endPress(text, act, main)))
      if (end) this.#ends.set(LEAF_ADD, end)
      answers.replaceChildren(
        make('p', '', say('start')),
        ...(end ? [] : ways.map(([text, act, main]) => this.#act(text, act, main))),
        make('p', '', say('start.swipe', { mine: say('entries'), all: say('all') })))
      this.#ending()
    }

    /** The answers to what is asked now. */
    const offer = (): void => {
      const thing = this.#about
      this.#unface()
      const read = this.#act(say('chat.read'), () => this.#go(this.#nodes.has(LEAF_PAGE) || !this.#blank() ? LEAF_PAGE : LEAF_ADD))
      if (!thing) { answers.replaceChildren(read, ...(this.#sending ? [] : [this.#act(say('start.new'), () => this.#another())])); return }
      const needed = this.#lacking()?.name === thing.name && this.#passed.has(thing.name)
      const skip = this.#act(say('chat.skip'), () => { this.#passed.add(thing.name); ask(); paint() })
      const last = [...(thing.own ? [this.#act(say('wheel'), () => this.#room.open(thing.name))] : []), ...(needed ? [] : [skip]), ...(this.#blank() ? [] : [read])]
      for (const one of last) one.dataset['quiet'] = ''
      answers.replaceChildren(...last)
      if (thing.own) return
      void thing.choices().then(heard => {
        if (this.#about !== thing || !view.isConnected) return
        answers.replaceChildren(...heard.slice(0, CHAT_ANSWERS).map(choice => this.#act(choice.label, () => {
          you(choice.label)
          this.#room.choose(thing.name, choice, true)
          this.#passed.add(thing.name)
          // One that comes in stops is set on its ruler before the next thing is asked.
          const rulers = this.#stops(thing.name, [choice.label], new Map())
          if (!rulers.length) { ask(); paint(); return }
          this.about(thing.name)
          this.#facing = true
          answers.replaceChildren(...rulers, this.#act(say('chat.next'), () => {
            // Where it was left is said as one more answer, unless it is the answer itself.
            const held = pageLines(this.#room.words(), this.#room.things()).flatMap(one => one.kind === 'part' && one.name === thing.name ? one.answers : [])
            const at = this.#room.stops?.(thing.name, choice.label, held), stop = at?.stops[at.at]
            if (stop && stop.id !== answerOf(thing.name, choice.label)) you(stop.label)
            ask(); paint()
          }, true))
          paint()
          rulers[0]!.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true })
        })), ...last)
        paint()
      }).catch(() => undefined)
    }
    /** Ask about the next thing the page does not say; `ready`: said in place of the plain question. */
    const ask = (ready = ''): void => {
      const things = tells()
      const next = interviewNext(this.#room.words(), things, this.#passed)
      // Passed over, a part the page cannot go without is asked for once more: there would be nothing to send.
      this.#about = things.find(one => one.name === next?.name) ?? this.#lacking()
      const needs = !next && this.#about ? say('chat.needs') + '\n' : ''
      const end = say('chat.end')
      journal(this.#about ? needs + (ready || pagesQuestion(this.#about.name, this.#about.called)) : this.#said.some(one => one.text === end) ? say('chat.added') : end)
      offer()
      this.#ending()
    }

    /** Typed words with no model to read them: the answer to what was asked, else part of the story. */
    const plainly = (text: string): void => {
      const thing = this.#about
      if (!thing) { this.#room.write(withStory(this.#room.words(), text)); return }
      const parts = thing.names ? [text.replace(/\s+/g, ' ')] : text.split(/[,，、\n]/)
      for (const part of parts.map(one => one.replace(/[:：]/g, ' ').trim()).filter(Boolean)) this.#room.choose(thing.name, { label: part }, true)
      this.#passed.add(thing.name)
    }
    const submit = async (): Promise<void> => {
      const text = box.value.trim()
      if (!text || send.disabled) return
      if (!this.#ready) {
        // What is on the page is not known yet, so neither is whether this belongs to it.
        send.disabled = true
        await this.#room.ready.catch(() => undefined)
        send.disabled = false
        if (!this.#root.isConnected) return
      }
      box.value = ''
      // Told before anything was chosen: it is a new entry's, never an older one's. On an entry's own tile it is that entry's.
      if (!this.#asking && !this.#room.fixed?.()) await this.#begin()
      this.#asking = true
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
      ask(ready); paint()
    }
    tell.addEventListener('submit', event => { event.preventDefault(); void submit() })
    box.addEventListener('keydown', event => {
      if (event.key !== 'Escape') event.stopPropagation()
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void submit() }
    })
    const draw = (): void => { if (this.#ready && !this.#asking) { start(); paint() } }
    this.#chatDrawn = draw
    this.#chatAsks = () => { this.#asking = true; ask(); paint() }
    return draw
  }
}
