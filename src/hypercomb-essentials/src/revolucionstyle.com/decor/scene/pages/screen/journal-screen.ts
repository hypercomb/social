// revolucionstyle.com/decor/scene/pages/screen/journal-screen.ts
//
// THE JOURNAL SCREEN (D-59, jwize 2026-12-24: "the full screen view of what
// you created ... this is where we read and interpret, experience the
// journals"; "maximum use of space and clean"). Everything on it that is not
// the cigar: the ground, the name and when, what was told as lines, a place
// for each told thing's picture, the thirds, the person's own words, the ways
// out along the foot, what is highlighted, and the viewport the cigar is seen
// through.
//
//   THE CIGAR IS NOT DRAWN HERE. The screen works out the viewport
//   (cigar-box.ts) and hands it to what stands there (`ScreenStage.show`):
//   its box in CSS pixels, whether it is opened to the whole surface, and
//   what it is to show, nothing or one step with its word and its third.
//   Nothing of the screen is ever drawn in that box.
//
//   THE VIEWPORT IS A MAGNIFIER (jwize 2026-12-24: "have a viewport at the
//   top and it closeups which ever item is hovered or highlighted"). With
//   nothing highlighted it shows the whole cigar. A pointer resting on a
//   line, the keyboard's focus, a tap, or a step made in the viewport itself
//   highlights that thing (screen-highlight.ts): its line carries the gilt
//   line, and the viewport closes in on its place. Scrolling changes nothing.
//
//   COLUMNS COME FROM THE ROOM (screen-columns.ts). With one, the viewport
//   lies across the top and stays in sight while the page scrolls under it.
//   With two or three it is the large cigar across the head.
//
//   A PRESS ON THE VIEWPORT OPENS IT TO THE WHOLE SURFACE: the cigar as large
//   as the surface allows, one told thing at a time beneath it, before and
//   next along the foot. One press leaves, to the page where it was.
//
//   OVER THE PAGES, NEVER IN THEIR PLACE. They wait under it out of reach;
//   leaving is one press, Escape or the way out, and the focus goes back to
//   where it was.
//
//   ONE STEP BACK AT A TIME (`back`): out of the opened viewport, then what
//   a hand highlighted is given up, then the screen closes. Escape here and
//   whoever holds the screen (the scene's Escape, the back gesture) say the
//   same thing by it.
//
//   WHAT IS TOLD AGAIN UNCHANGED IS NOT MADE AGAIN (`draw`). A line, a
//   third, the words keep their very nodes, so a ruler under a line keeps the
//   keyboard and a reader of long words keeps the place.
//
//   THE SMOKE'S TIMELINE (jwize 2026-12-25; screen-timeline.ts). On an entry
//   that has one, a rail lies in the strip where the key lay: time from the
//   foot (the light) to the head, a gilt tick at each point told. Dragging
//   it, its keys, or a press on a block puts a PLACE in view. While a hand
//   drags, only what is cheap follows it: the tick, the heading line, and the
//   viewport's `place`, which what stands there pans to. When the place
//   settles the lines show each answer as it stood then, the ones the point
//   in view changed marked in gilt, and the holder is told (`moved`), once,
//   so the cigar burns to it. No line appears, goes or moves for a place. At
//   rest, and on an entry with no timeline, nothing here differs from before.
//
//   EACH ACT HANDS THE STAGE ONCE. However many things an act settles, what
//   stands in the viewport is told of the last of them, and once.
//
//   THE BAR (jwize 2026-12-27: "when there are items in range they can be
//   added to an icon bar to view the related inputs"; screen-bar.ts,
//   screen-bar-items.ts). On an entry that has a rail and keeps a note, a
//   voice note, a video or a picture, or whose points tell anything, one row
//   lies under the rail: what is in range of the place in view, and at rest
//   everything kept, in the order smoked. Each thing a point tells is an
//   item too (jwize 2026-12-28: "put icons underneath for each of the items
//   that was updated"), but only at a place (jwize 2026-12-29: "Only while
//   scrubbing"): at rest the row holds none of them, and on an entry that
//   keeps nothing it is empty there, in the same room, and fills as the
//   reader scrubs. Its press highlights its own line in the text and puts
//   the timeline on its point, where it is still in the row, marked as the
//   point in view's. A press on words gives up what
//   stands over the viewport, as every other press of the bar does.
//   It is as high at every place, so no line of text moves for a scrub. A
//   press opens a thing by how its kind opens (screen-bar.json `opens`, never
//   by the kind's name): words are read in the text, what plays is the
//   clip's own press, and what covers stands over the viewport, which is
//   then handed with `covered` and handed back when the cover goes. While the
//   bar is on a clip is ONE element: it lives in the bar or the cover, and
//   the blocks and the story do not draw it a second time; a point that
//   keeps nothing but clips has no block in the text at all (nothing is
//   shown that says nothing). A PICTURE KEPT AT A PLACE IS A CLIP: it lives
//   in the bar (its small copy is its icon) and in the cover (the clip's own
//   element, the picture whole). A photograph of the entry's flat list is no
//   clip: it stays in the story, and is in the whole smoke's part of the
//   bar as well. What covers the viewport can be made larger, over the whole
//   surface, and goes when its item is no longer one that covers; where its
//   item turned out to be of another kind that covers (its record was read
//   after the press) it is opened again as what it is. What plays in the bar is silenced only when the bar itself goes
//   out of sight, never for a cover that had nothing to do with it. On a low
//   surface (a phone on its side) the bar lies in the strip beside the rail
//   and takes no room from the page. An entry with nothing for the bar is
//   the screen it always was.
//
// It offers its caller what the close-up it replaces does (pages-close.ts):
// what it draws from, opening on a step, going to a step, saying which is
// shown so the cigar can turn to it, closing, keys, focus kept inside and
// given back, long words read through before the keys move on.
//
// Framework-free DOM; registers nothing.

import { EffectBus } from '@hypercomb/core'
import { MOTION } from '../../../look/journal-look.js'
import { reachCalm } from '../../reach/reach-calm.js'
import { ScreenBar, drawBarMarks, drawBarSeated, openBarChoose, openBarCover, type ScreenBarChoose, type ScreenBarCover } from './screen-bar.js'
import { SCREEN_BAR_SIZES, screenBarFits, screenBarHigh, screenBarInRange, screenBarItems, screenBarKind, screenBarTakes, screenBarTickMarks, screenBarWears, type ScreenBarItem } from './screen-bar-items.js'
import { fitCigar, headPlace, keyBox, keyTick, keyUnder, tickHangs, openedLeast, openedPlace, restThick, topViewport, viewportOf, wholeIn, type AlongCigar, type CigarPlace, type ScreenBox, type ViewportBoxes } from './cigar-box.js'
import { columnWidths, layoutsFor, stripOf, type ScreenLayout, type ScreenSurface } from './screen-columns.js'
import { HIGHLIGHT_REST, NO_HIGHLIGHT, highlightNext, highlighted, type Highlight, type HighlightEvent, type HighlightOrder } from './screen-highlight.js'
import { screenInkVars, screenInks } from './screen-look.js'
import { burntAt } from '../pages-told-at.js'
import { blockSaid, drawClips, drawEnding, drawHead, drawLine, drawOne, drawPhotos, drawProse, drawStroke, drawTastes, drawThird, drawWholeHead, fitHere, hereSig, lineSig, part, setAlts, setChildren, setHere, showAlt, thirdSig, type DrawnStep, type DrawnThird, type HereSaid, type PicturePlace } from './screen-parts.js'
import { keyMove, sightFor, swipeSide, wheelHeld, wheelStep } from './screen-reading.js'
import RULES from './screen-rules.json'
import { SCREEN_CLASS as C, screenStyled } from './screen-sheet.js'
import { blockIsPoint } from './screen-thirds.js'
import { RAIL_THIRDS, TIMELINE_REST, TIMELINE_SETTLE, pointInView, railDrawn, railHeld, railKey, railMoved, railOff, railOn, railSnap, railStep, railStops, railT, railTicks, timelineNext, type RailBox, type RailTick, type ScreenTimeline, type TimelineEvent, type TimelineState } from './screen-timeline.js'
import { rowAt, screenTold, type ReadStep, type ScreenEntry, type ScreenStep, type ScreenTold } from './screen-told.js'
import { ScreenWays, type ScreenWay } from './screen-ways.js'
import { placeSaid, pointHeading, proseMeasure, screenWord, uprightHand, type ScreenWord } from './screen-words.js'

/** What the viewport is to show: one step of the entry. */
export interface ViewportShown {
  /** The step's key; '' for a thing being chosen that has no step yet. */
  readonly key: string
  readonly kind: ReadStep['kind']
  /** The thing whose step it is. */
  readonly name: string
  /** The word it shows under on what stands there. */
  readonly word: string
  /** A third: which one, and how far the smoke had burned by it, 0 to 1. */
  readonly third: string | null
  readonly at: number | null
}

/** The viewport, as it is handed to what stands in it. */
export interface ScreenViewport {
  /** The box the cigar is seen through, in CSS pixels of the surface. Nothing of the screen is drawn in it. */
  readonly box: ScreenBox
  /** Where the whole cigar lies in it: while nothing is shown, and for a step that keeps the whole of it. */
  readonly whole: CigarPlace
  /** It is opened to the whole surface. */
  readonly opened: boolean
  /** What it shows. Null: nothing is highlighted, and it shows the whole cigar. */
  readonly shown: ViewportShown | null
  /** Where the shown thing's pictures lie: in the box across the top of one column, by the name beside wider ones. The cigar stays whole, in `whole`, and out of this. Null: the shown thing has the box. */
  readonly beside: ScreenBox | null
  /** The place of the smoke in view. Left out at rest: the whole smoke, exactly as before there was a timeline. */
  readonly place?: ViewportPlace
  /** Something the bar opened (a video, a picture) stands over the box: what stands in the viewport keeps out of sight until a viewport without this is handed. Left out when nothing covers it, so what is handed at rest is what it always was. */
  readonly covered?: true
}

/** A place of the smoke's timeline, as what stands in the viewport is told of it. */
export interface ViewportPlace {
  /** Where along the smoke: 0 the light, 1 the last of it. */
  readonly t: number
  /** How much of what can burn had burned by then, 0 to 1 (pages-told-at.ts `burntAt`): where the burn line stood, which is where to look. */
  readonly burnt: number
  /** False while a hand is still dragging: follow it and change nothing that costs. True once it lies still, was let go, or was named by a key, a press or the holder. */
  readonly settled: boolean
  /** It was named to be there at once: cut to it, do not travel. */
  readonly still?: true
}

/** What stands in the viewport: the live stage, or a stand-in. */
export interface ScreenStage {
  /** What opened the screen, which the focus is given back to. */
  readonly opener?: HTMLElement | null
  /** The viewport, each time it or what it shows changes. Null: the screen is gone. */
  show(viewport: ScreenViewport | null): void
  /** Where on the cigar a shown thing's place is, along its length, for the key's tick. Null: it has no place of its own, and the tick is the whole of the key. Without this the key has a tick only for a third, whose part of the length the screen knows. */
  where?(shown: ViewportShown): AlongCigar | null
}

/** What a picture is of. */
export interface PictureOf { readonly answer: string; readonly name: string; readonly third: string | null }

type Later<T> = T | Promise<T>

export interface ScreenAsk {
  /** What it is laid over: the journal's own root. Everything else in it waits, out of reach. */
  readonly root: HTMLElement
  /** What it is called, for one who cannot see it. */
  readonly called: string
  /** What it draws from, asked again at every `draw()`. */
  entry(): ScreenEntry
  /** The step it opens on, highlighted; without one, nothing is. */
  readonly at?: string
  /** It opens with the viewport opened to the whole surface. */
  readonly opened?: boolean
  readonly stage?: ScreenStage
  /** It was closed: by its own way out, or by whoever holds it. */
  closed(): void
  /** A told thing's picture: what it is of in, an element or nothing out, now or later. */
  picture?(of: PictureOf): Later<HTMLElement | null | undefined>
  /** A clip's own element (a voice note's, a video's): the same one each time it is asked for, wherever it then stands (its block, the bar, what covers the viewport). The screen holds no media and plays none: a press on a clip's icon is passed on as `clipPress`. */
  clip?(id: string, third: string | null): HTMLElement | null | undefined
  /**
   * A picture's element, by its signature: a photograph of the entry's flat
   * list, or a picture kept at a place (a clip's record). `small` true: the
   * bar's icon, its small copy, a new element each time. Left out: large,
   * for the story's photographs and for what covers the viewport (where a
   * picture kept at a place is the clip's own element, shown whole).
   */
  photo?(id: string, small?: boolean): HTMLElement | null | undefined
  /** One of the end's acts was pressed: `write`, `change`, `publish`, `decline`, `again`, `mine`. */
  act?(what: string): void
  /** The entry before (-1) or the next (1) is asked for. Without it neither way is drawn. */
  turn?(by: -1 | 1): void
  /** Whether there is an entry that way; without it, both are offered. */
  turns?(by: -1 | 1): boolean
  /** A line was pressed, on the entry being written: its picker is the caller's to open. Said only for a step that has no `press` of its own; one that has is pressed by that, and once. */
  pressed?(step: ScreenStep): void
  /** What is highlighted changed: the step, or null for nothing. */
  shown?(step: ReadStep | null): void
  /**
   * The place of the smoke in view changed: 0 (the light) to 1 (the last of
   * it); null, given up for the whole smoke. `settled` false: a hand is
   * dragging through it, and nothing that costs is to be told (the viewport's
   * `place` already says where to look). `settled` true: it lies still. That
   * is said ONCE for each place it settles on, and is when the cigar is told
   * what the entry tells there, its burn with it; `draw()` after, where the
   * cigar's shape changed.
   */
  moved?(at: number | null, settled: boolean): void
  /** "Write about this moment" was pressed, on the entry being written: at the place in view; null where none is. The writing is the caller's. Without it the press is not drawn. */
  comment?(at: number | null): void
  /** A clip as far as it is known: its kind by the bar's names (screen-bar.json `kinds`) and how long it runs. Undefined until its record is read; whoever holds the screen then says `draw()`. */
  clipSaid?(id: string): { readonly kind: string; readonly seconds?: number } | undefined
  /** A press on a clip's icon in the bar is a press on the clip: what its own play press does. */
  clipPress?(id: string): void
  /** What plays stops, because the screen put it out of sight: the one clip named (what covered the viewport went), or, with none named, all of them (the bar itself went out of sight). */
  quiet?(id?: string): void
  /** What covered the viewport for an item was given up: the item's signature (a clip's record, or a photograph). Whoever keeps the clips lets go of one that was taken off there: its "Undo" went with the cover. Told after the cover is out of the page, and it may be told within a `draw()`. */
  uncovered?(id: string): void
  /** What the plus may add at a place, by the bar's kinds; `at` null: the whole smoke. Without it the plus writes a comment, as it always did. */
  takes?(at: number | null): readonly string[]
  /** Add one of them. Never asked for the kind that is read as words: that is `comment(at)`. */
  take?(kind: string, at: number | null): void
  /** The surface, where it is not to be measured. */
  surface?(): ScreenSurface
  /** It paints its own ground. False: what lies under it shows through. */
  readonly ground?: boolean
  /** The evening's look. */
  readonly evening?: boolean
  /** The way it is read, where whoever holds it knows and nothing it stands in says (no `dir` over it): said on its own node, so its first viewport is already laid that way. Left out, it reads as what it stands in does. */
  readonly direction?: 'ltr' | 'rtl'
}

const KEYS = 'journal-screen'
/** The hands that name a step: a tap, the keyboard, a step, an end, the holder. A pointer that only rests names nothing for the timeline. */
const NAMES: ReadonlySet<string> = new Set(['tap', 'focus', 'step', 'end', 'go'])
const OWN_KEYS = 'input,textarea,select,video,audio,[contenteditable]'
const REACH = 'button,[href],input,select,textarea,video[controls],audio[controls],[tabindex]'
/** What has a press of its own on the page, which is never a press on the line it stands in. */
const OWN_PRESS = `a[href],button:not(.${C}-say),input,select,textarea,video,audio,[contenteditable],.${C}-under`
let named = 0

const boxOf = (node: Element | null | undefined): ScreenBox | null => {
  const rect = node?.getBoundingClientRect?.()
  return rect && rect.width > 0 && rect.height > 0 ? { x: rect.left, y: rect.top, width: rect.width, height: rect.height } : null
}

const scrolls = (box: HTMLElement | null | undefined): box is HTMLElement => !!box && box.scrollHeight > box.clientHeight + 1

const moveTo = (box: HTMLElement, top: number, smooth: boolean): void => {
  if (box.scrollTo) box.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' })
  else box.scrollTop = top
}

interface OpenedLayer {
  readonly node: HTMLElement
  readonly box: HTMLElement
  readonly strip: HTMLElement
  readonly one: HTMLElement
  readonly key: HTMLElement
  readonly tick: HTMLElement
  readonly ways: ScreenWays
  /** What is in `one`, so it is drawn again only for another step, or the same one told otherwise. */
  shows: string | null
  /** Where the shown thing's rulers go, on the entry being written. */
  under: HTMLElement | null
  /** What had the focus when it was opened. */
  readonly from: HTMLElement | null
}

export class JournalScreen {
  readonly node: HTMLElement
  /** Where what stands in the viewport may be mounted: under the words, over the ground. */
  readonly stage: HTMLElement
  readonly #ask: ScreenAsk
  readonly #view: HTMLElement
  readonly #open: HTMLElement
  readonly #key: HTMLElement
  readonly #tick: HTMLElement
  readonly #port: HTMLElement
  readonly #keep: HTMLElement
  readonly #rest: HTMLElement
  readonly #ways: ScreenWays
  readonly #before: HTMLElement | null
  readonly #under: HTMLElement[]
  readonly #sized: ResizeObserver | null
  /** What the viewport shows, said by the key; and one rem, to hear the text size change. */
  readonly #shows: HTMLElement
  readonly #rem: HTMLElement
  readonly #lines: HTMLElement
  readonly #zone: HTMLElement
  readonly #toldBox: HTMLElement
  readonly #story: HTMLElement
  readonly #ending: HTMLElement
  readonly #places = new Map<string, PicturePlace>()
  readonly #homes = new Map<string, HTMLElement>()
  readonly #clips = new Map<string, HTMLElement>()
  readonly #photos = new Map<string, HTMLElement>()
  #entry!: ScreenEntry
  #told!: ScreenTold
  #drawn = new Map<string, DrawnStep>()
  #thirds = new Map<string, DrawnThird>()
  /** What each kept part was made from: the same again is the same node. */
  readonly #sigs: Record<'head' | 'story' | 'ending' | 'stroke' | 'bare', string> = { head: '', story: '', ending: '', stroke: '', bare: '' }
  #stroke: HTMLElement | null = null
  #bare: HTMLElement | null = null
  #wholeHead: HTMLElement | null = null
  #order: HighlightOrder = { lines: [], all: [] }
  #state: Highlight = NO_HIGHLIGHT
  #tastes: HTMLElement | null = null
  #head: HTMLElement | null = null
  #opened: OpenedLayer | null = null
  #surface: ScreenSurface | null = null
  #layout: ScreenLayout | null = null
  #viewport: ScreenViewport | null = null
  #handed = ''
  /** An act is under way: the stage is told once, when it ends. */
  #acting = 0
  /** How it is laid, as one word: another one is a crossing, and the pointer means something else. */
  #laid = ''
  /** The surface and the telling it was last laid for: the same again lies as it lay. */
  #laidFor = ''
  /** What is told, as one string. */
  #content = ''
  #widths: { readonly answers: number; readonly words: number; readonly gap: number } = { answers: 0, words: 0, gap: 0 }
  #said: string | null = null
  #up = true
  /** Something is being chosen over it: the word it is chosen for. */
  #about: string | null = null
  #resting: ReturnType<typeof setTimeout> | null = null
  #plain = false
  /** The words are longer than their room beside the answers, and are being read: the cigar has stepped back for them. */
  #long = false
  #deep = false
  #pointer: { x: number; y: number } | null = null
  /** Where the pointer last started to lie still. */
  #anchor: { x: number; y: number } | null = null
  /** Where the pointer lay when another hand named something: it names nothing again until it has travelled from there. */
  #parked: { x: number; y: number } | null = null
  /** The last hand was a pointer's: a focus that follows is its own, not the keyboard's. */
  #byPointer = false
  /** The focus is being given, not taken by a hand. */
  #quiet = 0
  /** When the opened viewport was left: a press that falls on the page's own way out just after is the same press again. */
  #left = -Infinity
  /** What the viewport was opened on: left on the same thing, the page has not moved. */
  #openedOn: string | null = null
  /** What had the focus when something began to be chosen over it. */
  #aboutFrom: HTMLElement | null = null
  /** Whether there is an entry before, and one after: asked when the entry is told, not at every scroll. */
  #turns = { any: false, before: false, next: false }
  readonly #wheel = wheelHeld()
  #touch: { x: number; y: number; top: number; time: number; zone: 'view' | 'page' | 'opened' } | null = null
  /** The rail, its "now" tick, and the press that writes a comment. */
  readonly #rail: HTMLElement
  readonly #now: HTMLElement
  readonly #add: HTMLElement
  /** Where the highlighted thing lies on the cigar, marked on the rail while the rail has the key's strip. */
  readonly #lies: HTMLElement
  /** The entry's timeline, where the rail lies for it; null, it has none and the key is as it was. */
  #timeline: ScreenTimeline | null = null
  #ticks: readonly RailTick[] = []
  #stops: readonly number[] = []
  /** The place in view, and whether a hand is on it. */
  #scrub: TimelineState = TIMELINE_REST
  /** The place the holder was last told is settled. */
  #settledAt: number | null = null
  #settling: ReturnType<typeof setTimeout> | null = null
  /** The next place is to be cut to. */
  #cut = false
  /** Where the rail lies on the surface, in pixels. */
  #railBox: RailBox | null = null
  #railSig = ''
  #hereSig = ''
  #hereWide = -1
  /** The cigar of the whole smoke, as the entry had it when no place was in view. */
  #wholeShape: ScreenEntry['shape'] | null = null
  /** The point whose telling the lines last showed: '' a place before any point, null the whole smoke. */
  #markedIn: string | null = null
  /** The bar: one row under the rail, what the entry keeps in range of the place in view. */
  readonly #bar: ScreenBar
  /** Everything the entry keeps for the bar and everything its points tell, in the order smoked; what the row holds of it is asked of `screenBarInRange` (at rest: what is kept). */
  #items: readonly ScreenBarItem[] = []
  /** The entry has a rail and something for the bar: its room is kept, at rest and at every place. */
  #barOn = false
  /** What the plus may add to the whole smoke, asked when the entry is told. */
  #offers: readonly string[] = []
  /** The room the way it is laid gives the bar, in pixels; and what the chooser needs beyond it while it is up (0: no more). */
  #barRoom = 0
  #chooseHigh = 0
  /** What stands over the viewport, the item it is of and the kind that item had when it was opened, the clip it holds to be quieted (null: its kind is its own picture, and nothing in it plays), and whether it was made larger, over the whole surface. */
  #cover: { readonly cover: ScreenBarCover; readonly key: string; readonly of: string; readonly kind: string; readonly clip: string | null; full: boolean } | null = null
  /** The plus's chooser, while it is up in the bar's row. */
  #chooser: ScreenBarChoose | null = null
  /** The chooser was given up from inside it or by a press elsewhere, in the press that is still under way. */
  #folding = false
  /** That press came down on the plus: the click it ends in has folded the chooser already, and does not unfold it again. */
  #folded = false
  /** Something of the pages stands over the screen: it takes no press and no key. */
  #waiting = false
  #waitFrom: HTMLElement | null = null

  constructor(ask: ScreenAsk) {
    this.#ask = ask
    const { root } = ask
    screenStyled(root.ownerDocument)
    const active = document.activeElement
    this.#before = active instanceof HTMLElement && root.contains(active) ? active : ask.stage?.opener ?? null
    const node = this.node = part('section', '', { role: 'dialog', 'aria-modal': 'true', 'aria-label': ask.called })
    node.className = C
    node.tabIndex = -1
    for (const [name, value] of Object.entries(screenInkVars(screenInks(!!ask.evening)))) node.style.setProperty(name, value)
    if (ask.evening) node.setAttribute('data-look', 'evening')
    if (ask.direction) node.dir = ask.direction
    if (ask.ground !== false) node.append(part('div', 'ground'))
    this.stage = part('div', 'stage')
    const view = this.#view = part('div', 'view')
    this.#open = part('button', 'open', { type: 'button', 'aria-label': screenWord('near') })
    this.#key = part('div', 'key', { 'aria-hidden': 'true' })
    this.#tick = part('i', 'key-tick')
    this.#key.append(this.#tick)
    // The arrows on the viewport step too, so the two halves of the strip are a pointer's and a finger's: they take no Tab.
    const step = (by: -1 | 1, word: ScreenWord): HTMLElement => { const one = part('button', 'step', { type: 'button', 'data-by': String(by), 'aria-label': screenWord(word) }); one.tabIndex = -1; return one }
    // What the viewport shows is said in its strip, and heard when a step is made in it.
    const shows = this.#shows = part('p', 'shows', { id: `${C}-shows-${++named}`, 'aria-live': 'off' })
    this.#open.setAttribute('aria-describedby', shows.id)
    // The smoke's timeline: one slider, in the strip. Hidden until an entry has one.
    const rail = this.#rail = part('div', 'rail', { role: 'slider', 'aria-orientation': 'horizontal', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': screenWord('timeline') })
    rail.tabIndex = 0
    rail.hidden = true
    this.#now = part('i', 'rail-now')
    this.#lies = part('i', 'rail-shown')
    this.#lies.hidden = true
    this.#add = part('button', 'rail-add', { type: 'button', 'aria-label': screenWord('pointAdd') })
    this.#add.hidden = true
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) rail.addEventListener(type, this.#railed as EventListener)
    // The bar: one row under the rail. It is made once, and is in the page (the last thing in the viewport's own element) only while an entry has something for it: an entry that has nothing is the page it always was, to the last node.
    this.#bar = new ScreenBar({
      say: (word, params) => this.#barSay(word, params),
      pointSaid: id => this.#pointSaid(id),
      picture: id => this.#ask.photo?.(id, true) ?? undefined,
      // (Closed, it asks for no clip again: whoever keeps them has let them go.)
      clip: (id, at) => (this.#up ? this.#ask.clip?.(id, at) ?? undefined : undefined),
      clipSaid: id => this.#ask.clipSaid?.(id),
      pressed: (item, by) => this.#barPressed(item, by),
      lost: () => { if (this.#up) this.#focus(this.#rail.hidden ? this.node : this.#rail) },
    })
    view.append(this.#open, this.#key, shows, step(-1, 'stepBefore'), step(1, 'stepNext'), rail, this.#add)
    this.#port = part('div', 'port')
    this.#keep = part('div', 'keep', { 'aria-hidden': 'true' })
    this.#rest = part('div', 'rest')
    this.#lines = part('ol', 'lines')
    this.#zone = part('div', 'thirds')
    this.#toldBox = part('div', 'told')
    this.#toldBox.onscroll = () => this.#ran()
    this.#story = part('div', 'story')
    this.#story.onscroll = this.#storied
    this.#ending = part('div', 'ending')
    this.#rem = part('i', 'rem', { 'aria-hidden': 'true' })
    this.#ways = new ScreenWays(way => this.#way(way))
    // In the order it is read and drawn: the viewport, the page, the ways. Tab goes the same way.
    node.append(this.stage, this.#rem, view, this.#port, this.#ways.node)

    this.#under = [...root.children].filter((one): one is HTMLElement => one instanceof HTMLElement && !one.inert)
    for (const one of this.#under) one.inert = true
    root.append(node)
    EffectBus.emit('keymap:suppress', { reason: KEYS })

    // Told, highlighted and opened as one act: what stands in the viewport is handed where it ends up, once.
    this.#act(() => {
      this.#draw()
      if (ask.opened) this.#send({ type: 'open', ...(ask.at ? { key: ask.at } : {}) })
      else if (ask.at) this.#send({ type: 'go', key: ask.at }, { sight: true, still: true })
    })

    this.#port.onscroll = this.#scrolled
    node.addEventListener('wheel', this.#wheeled, { passive: false })
    node.addEventListener('click', this.#pressed, { capture: true })
    node.addEventListener('click', this.#clicked)
    node.addEventListener('keydown', this.#keyed)
    node.addEventListener('keydown', this.#byKey, { capture: true })
    node.addEventListener('focusin', this.#focused)
    node.addEventListener('pointerdown', this.#down, { capture: true, passive: true })
    node.addEventListener('pointermove', this.#pointed, { passive: true })
    node.addEventListener('pointerleave', this.#pointed, { passive: true })
    node.addEventListener('touchstart', this.#touched, { passive: true })
    node.addEventListener('touchmove', this.#touched, { passive: true })
    node.addEventListener('touchend', this.#touched, { passive: true })
    this.#sized = globalThis.ResizeObserver ? new ResizeObserver(() => this.refit()) : null
    this.#sized?.observe(node)
    // A text size changed while it is up changes the rem and not the surface: one rem is watched too.
    this.#sized?.observe(this.#rem)
    void root.ownerDocument.fonts?.ready?.then(() => this.refit())
    if (!this.#opened) this.#focus(node)
  }

  /** The focus is given to something: that is no hand naming a line. */
  #focus(to: HTMLElement): void {
    this.#quiet++
    try { to.focus({ preventScroll: true }) } finally { this.#quiet-- }
  }

  /** An act: whatever it settles, what stands in the viewport is told once, when it ends. */
  #act(run: () => void): void {
    this.#acting++
    try { run() } finally { if (--this.#acting === 0) this.#hand() }
  }

  #hand(): void {
    const viewport = this.#viewport
    if (!viewport || !this.#up) return
    const handed = JSON.stringify(viewport)
    if (handed === this.#handed) return
    this.#handed = handed
    this.#ask.stage?.show(viewport)
  }

  get up(): boolean { return this.#up }

  /** The step that is highlighted, by its key; null, nothing is, and the viewport shows the whole cigar. */
  get shown(): string | null { return highlighted(this.#state) }

  /** Whether the viewport is opened to the whole surface. */
  get opened(): boolean { return this.#state.opened }

  /** The viewport as it was last handed to what stands in it. Null before there is a surface. */
  get viewport(): ScreenViewport | null { return this.#viewport }

  /** How the surface is laid: its columns, its margin, its ways. Null before there is a surface. */
  get layout(): ScreenLayout | null { return this.#layout }

  /** The steps, in the order they are read. */
  get steps(): readonly ReadStep[] { return this.#told.steps }

  // ── what is told ─────────────────────────────────────────────────

  /** What is told changed: it is drawn again, what was highlighted staying so. What is told unchanged keeps its very nodes. */
  draw(): void {
    if (!this.#up) return
    this.#act(() => this.#draw())
  }

  #draw(): void {
    const given = this.#ask.entry()
    // The page is laid by the cigar of the whole smoke. A place burns the cigar that stands in the viewport, never the page's room: a shape that came with the place would move every line.
    if (this.#scrub.at === null || !this.#wholeShape) this.#wholeShape = given.shape
    const entry = this.#entry = given.shape === this.#wholeShape ? given : { ...given, shape: this.#wholeShape }
    const all = this.#told = screenTold(entry)
    // The timeline: where the entry has one with a point told, or is the one being written (so a first comment can be made).
    const timeline = this.#timeline = entry.timeline && (entry.timeline.points.length > 0 || all.whose === 'writing') ? entry.timeline : null
    this.#ticks = timeline ? railTicks(timeline.points) : []
    this.#stops = railStops(this.#ticks)
    // An entry with no timeline has no place: one that was in view is let go without a word (whoever turned the entry clears its own).
    if (!timeline && this.#scrub.at !== null) this.#rested()
    // The bar: what the entry keeps beside its answers and what each of its points tells, each tied to its point. It is on where the entry has a rail and anything for it, or the plus has more than one thing to offer (its chooser unfolds in the bar's row).
    const items = this.#items = timeline ? screenBarItems({ points: timeline.points, told: all, kindOf: id => this.#ask.clipSaid?.(id)?.kind }) : []
    this.#offers = timeline ? this.#takes(null) : []
    const barred = this.#barOn = !!timeline && (items.length > 0 || this.#offers.length > 1)
    // While it is on a clip is one element, and lives in the bar or the cover: the blocks and the story tell everything else. A picture kept at a place is a clip, and lives there too; the photographs of the entry's flat list stay in the story.
    // What is left is told as an entry without its clips would be, so a point that kept nothing else has no block and is no step: nothing is shown that says nothing. What the entry is (bare, or with nothing at all) is still said of all of it.
    const less = barred ? screenTold({ ...entry, clips: [], ...(entry.thirds ? { thirds: entry.thirds.map(one => (one.clips?.length ? { ...one, clips: [] } : one)) } : {}) }) : all
    const told = this.#told = barred ? { ...all, clips: [], thirds: less.thirds, stroke: less.stroke, steps: less.steps } : all
    if (barred) this.#clips.clear()
    // What stands over the viewport is of an item: taken off the entry, it is given up; and so it is when the item is no longer of a kind that covers (a clip opened before its record was read turned out to play where it lies: the bar's row has its element).
    // Where the item is now of ANOTHER kind that covers (the record read after the press says what it is), the cover is given up too, and opened again as the item now is once the bar is laid (below).
    const covering = this.#cover
    const covers = covering ? items.find(one => one.key === covering.key) : undefined
    let again: { readonly item: ScreenBarItem; readonly held: boolean; readonly full: boolean } | null = null
    if (covering && (!covers || screenBarKind(covers.kind).opens !== 'cover')) this.#uncover(false)
    else if (covering && covers && screenBarKind(covers.kind).kind !== covering.kind) {
      const focused = this.node.ownerDocument.activeElement
      again = { item: covers, held: !!focused && covering.cover.node.contains(focused), full: covering.full }
      this.#uncover(false)
    }
    const node = this.node
    const active = node.ownerDocument.activeElement
    const held = active instanceof HTMLElement && node.contains(active) && active !== node ? active : null
    const heldKey = held?.closest('[data-key]')?.getAttribute('data-key') ?? null

    const used = new Set<string>()
    const places = (answer: string, name: string, third: string | null): PicturePlace => {
      const id = placeId(answer, name, third)
      used.add(id)
      return this.#places.get(id) ?? this.#picture({ id, answer, name, third, node: part('span', 'taste', { 'data-of': answer }) })
    }
    const kept = (all: Map<string, HTMLElement>, name: string, id: string, made: () => HTMLElement | null | undefined): HTMLElement => {
      let one = all.get(id)
      if (!one) {
        one = part('span', name, { 'data-id': id })
        const inside = made()
        if (inside) one.append(inside)
        all.set(id, one)
      }
      return one
    }
    const clip = (id: string, third: string | null): HTMLElement => {
      const one = kept(this.#clips, 'clip', `${third ?? ''}/${id}`, () => this.#ask.clip?.(id, third))
      // Its element was let go by whoever keeps the clips (another entry came into sight): it is asked for again.
      if (!one.firstElementChild) { const inside = this.#ask.clip?.(id, third); if (inside) one.append(inside) }
      return one
    }
    const photo = (id: string): HTMLElement => kept(this.#photos, 'photo', id, () => this.#ask.photo?.(id))
    /** A part is made again only when what it says is another thing. */
    const fresh = (what: 'head' | 'story' | 'ending' | 'stroke' | 'bare', said: unknown): boolean => {
      const sig = JSON.stringify(said)
      if (this.#sigs[what] === sig) return false
      this.#sigs[what] = sig
      return true
    }

    const notice = told.notice ? screenWord(told.notice) : ''
    if (fresh('head', [told.name, told.date, told.by, notice]) || !this.#head) this.#head = drawHead(told, notice)
    const head = this.#head
    this.#view.querySelector(`.${C}-tastes`)?.remove()
    const tastes = this.#tastes = drawTastes(told, places)

    // The whole smoke's lines: one that says what it said keeps its node, and what stands under it.
    const drawn = new Map<string, DrawnStep>()
    const lines: HTMLElement[] = []
    // With a place of the smoke in view the heading line says where that is; at rest it is the whole smoke's, where there are thirds to tell it from.
    const here = this.#hereAt()
    if ((told.thirds.length && told.rows.length) || here) {
      const whole = this.#wholeHead ??= drawWholeHead()
      this.#hereSet(whole, here)
      lines.push(whole)
    }
    for (const row of told.rows) {
      const old = this.#drawn.get(row.key)
      const one: DrawnStep = old?.row && old.sig === lineSig(told, row) ? { ...old, row } : drawLine(told, row)
      drawn.set(row.key, one)
      lines.push(one.node)
    }
    setChildren(this.#lines, lines)

    // The thirds: a block that says what it said keeps its node too.
    const thirds = new Map<string, DrawnThird>()
    const blocks: HTMLElement[] = []
    if (told.thirds.length && told.stroke) {
      if (fresh('stroke', told.stroke) || !this.#stroke) this.#stroke = drawStroke(told.stroke)
      blocks.push(this.#stroke)
    }
    for (const block of told.thirds) {
      const old = this.#thirds.get(block.key)
      const one = old && old.sig === thirdSig(told, block) ? old : drawThird(told, block, places, clip)
      // A kept block's pictures are still in use.
      for (const row of block.rows) if (row.pictured) for (const answer of row.answers) used.add(placeId(answer, row.name, block.third))
      thirds.set(block.key, one)
      blocks.push(one.node)
      for (const step of one.steps) drawn.set(step.key, step)
    }
    this.#thirds = thirds
    setChildren(this.#zone, blocks)

    const box = this.#toldBox
    const bare = told.bare && told.words.length > 0
    if (bare && (fresh('bare', told.words) || !this.#bare)) this.#bare = drawProse(told.words)
    const inside = [...(lines.length ? [this.#lines] : []), ...(blocks.length ? [this.#zone] : []), ...(bare && this.#bare ? [this.#bare] : [])]

    const story = this.#story
    if (fresh('story', told.bare ? null : [told.pictures, told.clips, told.words])) {
      const within: HTMLElement[] = []
      if (!told.bare) {
        if (told.pictures.length) within.push(drawPhotos(told.pictures, photo))
        if (told.clips.length) within.push(drawClips(told.clips, null, clip))
        if (told.words.length) within.push(drawProse(told.words))
      }
      story.replaceChildren(...within)
    }
    const ending = this.#ending
    const acts = told.endings.map(act => screenWord(act as ScreenWord))
    if (fresh('ending', [told.endings, acts])) ending.replaceChildren(...drawEnding(told, RULES.primary, act => screenWord(act as ScreenWord)))
    // What ends the entry stays where the layout put it (`#apply`), until the layout says otherwise.
    const ends = ending.parentElement === box
    setChildren(box, [...inside, ...(ends ? [ending] : [])])
    setChildren(this.#rest, [story, ...(ends ? [] : [ending])])
    setChildren(this.#port, [head, tastes, this.#keep, box, this.#rest])

    for (const id of [...this.#places.keys()]) if (!used.has(id)) this.#places.delete(id)
    this.#homes.clear()
    for (const [id, place] of this.#places) if (place.node.parentElement) this.#homes.set(id, place.node.parentElement)
    this.#drawn = drawn
    this.#alts()

    const set = (name: string, value: string | null): void => { if (value === null) node.removeAttribute(name); else node.setAttribute(name, value) }
    set('data-whose', told.whose)
    // Nothing shown but the name and when: it is composed as the bare one is, the plain cigar and one block.
    this.#plain = !told.bare && !inside.length && !story.childElementCount
    set('data-bare', told.bare || this.#plain ? '' : null)
    set('data-upright', uprightHand(entry.language ?? node.ownerDocument.documentElement.lang ?? '') ? '' : null)
    set('data-story', story.childElementCount ? null : 'none')
    set('data-rows', inside.length ? null : 'none')
    set('data-rest', story.childElementCount || told.endings.length ? null : 'none')
    set('data-ending', told.endings.length ? '' : null)
    if (entry.language) set('lang', entry.language)
    this.#ways.said()
    // Which way there is another entry is asked here, where it can change, and not at every scroll.
    const turns = !!this.#ask.turn
    this.#turns = { any: turns, before: turns && (this.#ask.turns?.(-1) ?? true), next: turns && (this.#ask.turns?.(1) ?? true) }

    const steps = told.steps
    this.#order = {
      lines: steps.filter(step => step.line).map(step => step.key),
      all: steps.filter(step => step.part === null).map(step => step.key),
      part: Object.fromEntries(steps.flatMap(step => step.part === null ? [] : [[step.key, step.part] as const])),
    }
    this.#content = JSON.stringify([told.name, told.date, told.by, notice, [...drawn.values()].map(one => one.sig), told.words, told.pictures, told.clips, told.endings, told.bare, told.whose, entry.language ?? '',
      ...(timeline ? [timeline.points, here ? [here.room, here.writes] : null] : []), ...(barred ? [true] : [])])
    const was = highlighted(this.#state)
    this.#state = highlightNext(this.#state, { type: 'drawn' }, this.#order)
    this.#lay()
    this.#reflect()
    this.#barLay()
    // The cover given up for what its item turned out to be is opened again, by the path a press takes: on the place in view (nothing is scrubbed for it), and never while something of the pages stands over the screen.
    if (again && !this.#cover && !this.#waiting && this.#about === null && this.#barShown()) {
      const cover = this.#covers(again.item, this.#bar.item(again.item.key))
      // As large as it was; and the keyboard is on its way back only where it was in the cover that went.
      if (cover && (again.full || screenBarKind(again.item.kind).whole)) this.#grown(false)
      if (cover && again.held) this.#focus(cover.back)
    }
    if (highlighted(this.#state) !== was) this.#tell()
    // What held the keyboard is gone with what was told: its line has it, where that is drawn again; the page, where nothing else took it.
    if (held && !held.isConnected && !node.contains(node.ownerDocument.activeElement)) this.#focus(heldKey && this.#drawn.get(heldKey)?.say || node)
  }

  // ── the bar ──────────────────────────────────────────────────────

  /** A word of the screen's for the bar; the word itself where the screen has none by it. */
  #barSay(word: string, params?: Readonly<Record<string, string | number>>): string {
    return word in RULES.said ? screenWord(word as ScreenWord, params) : word
  }

  /** A point as it is said, by its id: its heading on the timeline, else its block's; the id itself where neither knows it. */
  #pointSaid(id: string): string {
    const point = this.#timeline?.points.find(one => one.id === id)
    if (point) return pointHeading(point)
    const block = this.#told?.thirds.find(one => one.third === id)
    // (Asked before anything is told, it knows no block.)
    return block ? blockSaid(block) : id
  }

  /** The place in view as it is said: the heading line's own words for it. */
  #placeCalled(): string {
    return this.#hereAt()?.heading || screenWord('whole')
  }

  /** What the plus may add at a place, on the entry being written; the kind that is read as words only where a comment can be written. */
  #takes(at: number | null): readonly string[] {
    if (this.#told.whose !== 'writing' || !this.#ask.takes) return []
    const offered = screenBarTakes(this.#ask.takes(at) ?? [], at)
    return this.#ask.comment ? offered : offered.filter(kind => screenBarKind(kind).opens !== 'words')
  }

  /** The bar lies in the strip beside the rail and has no room of its own: on a low surface, which has one column (a phone on its side). */
  #beside(layout: ScreenLayout): boolean {
    return this.#barOn && layout.columns === 1 && layout.low
  }

  /** The bar is in the page and in sight. */
  #barShown(): boolean {
    return this.#bar.node.isConnected && !this.#bar.node.hidden
  }

  /** The bar holds what is in range of the place in view; at rest, everything kept and nothing a point tells. An item kept is the very element it was. */
  #barLay(): void {
    const bar = this.#bar
    if (!this.#barOn) { bar.lay([], null, true); return }
    const doc = this.node.ownerDocument
    const active = doc.activeElement
    const held = active instanceof HTMLElement && bar.node.contains(active) ? active : null
    const heldKey = held?.closest('[data-key]')?.getAttribute('data-key') ?? null
    const at = this.#scrub.at, points = this.#timeline?.points ?? []
    bar.lay(screenBarInRange(this.#items, points, at), at === null ? null : pointInView(points, at)?.id ?? null, at === null, at === null ? undefined : this.#placeCalled())
    // The press that had the keyboard left the row: where its item is still there (made again as another kind) that has it; else the rail, where the place is.
    if (held && !bar.node.contains(held)) this.#focus((heldKey !== null ? bar.item(heldKey) : null) ?? (this.#rail.hidden ? this.node : this.#rail))
  }

  /** What a place holds, as the slider says it: each kind in range, once, by its rank, then each thing told there by its line's own title. '' at rest and where nothing is in range. */
  #barHolds(at: number | null): string {
    if (at === null || !this.#barOn) return ''
    const held = screenBarInRange(this.#items, this.#timeline?.points ?? [], at).map(item => {
      const kind = screenBarKind(item.kind)
      return { kind: kind.rank, thing: screenBarWears(item).rank, what: item.title || this.#barSay(kind.said) }
    }).sort((a, b) => a.kind - b.kind || a.thing - b.thing)
    // Joined as the language joins a list (the catalogs' own `barList`), never by a comma written here.
    return [...new Set(held.map(one => one.what))].reduce((list, what) => (list ? screenWord('barList', { list, what }) : what), '')
  }

  /** One of the bar's own presses: opened by how its kind opens. What plays where it lies is the clip's own press, and is not told here. */
  #barPressed(item: ScreenBarItem, by: HTMLElement): void {
    if (!this.#up || this.#waiting || this.#about !== null) return
    const kind = screenBarKind(item.kind)
    if (kind.opens === 'words') {
      this.#unchoose(false)
      // What stands over the viewport is given up, as any other press of the bar gives it up: the press asks for the cigar at that place, and whether the place had to move for it is nothing the reader can see.
      this.#uncover(false)
      // Its block, or its own line in it, is highlighted and brought into sight (the timeline goes to its point); the opening words are where the page goes.
      const placed = item.point !== null && this.#layout?.columns === 1
      const step = item.go ? this.#told.steps.find(one => one.key === item.go) : undefined
      const was = highlighted(this.#state)
      if (item.go) this.go(item.go, placed)
      // Pressed while it was already the one read (the reader scrolled or scrubbed away; a note's, which is in the row at rest, also from the whole smoke): nothing was sent, so this press puts its place and its line back.
      if (step?.line && was === item.go) {
        if (item.at !== null && item.point !== this.point) this.scrub(item.at, placed)
        this.#act(() => this.#sight(placed))
      }
      // In one column the place's own telling heads the page, the note first: a step that stands for itself (a note's block) is told by the place's own heading at the head of the page, and there the page goes, at once, never to the same block further down the story (which left only its heading in sight). A line inside a block (`part`) is where the page went, and stays.
      if (placed && step?.part == null && this.point === item.point && this.#port.scrollTop > 0) this.#act(() => { moveTo(this.#port, 0, false); this.#here() })
      // The row was laid again for the place the press went to, from the start of that point's run: what was pressed (the last of a long run, where what is told stands) is still in sight, and the keys are on something seen.
      this.#bar.sight(item.key)
      return
    }
    if (kind.opens !== 'cover' || !item.signature) return
    this.#uncover(false)
    this.#unchoose(false)
    // The reader is put on the item's point first: what covers the viewport is of the place in view.
    if (item.at !== null && item.point !== this.point) this.scrub(item.at, true)
    // (Whoever was told of the place may have told the entry again: the bar is asked once more whether it is there.)
    if (!this.#barShown()) return
    const cover = this.#covers(item, by)
    // A kind that is looked at whole (a picture) is over the whole surface from this one press.
    if (cover && screenBarKind(item.kind).whole) this.#grown(false)
    if (cover) this.#focus(cover.back)
  }

  /**
   * An item is stood over the viewport, as its kind is now. A kind that is
   * its own picture is asked for large (`photo(id)`: a photograph anew, or
   * a picture kept at a place as the clip's own element, shown whole);
   * anything else is a clip's own element, the same one wherever it stands.
   * Null: there was nothing to stand there. The keyboard is the caller's.
   */
  #covers(item: ScreenBarItem, by: HTMLElement | null): ScreenBarCover | null {
    const kind = screenBarKind(item.kind)
    const id = item.signature
    if (!id) return null
    const inside = kind.pictured ? this.#ask.photo?.(id) : this.#ask.clip?.(id, item.point)
    if (!inside) return null
    const called = by?.getAttribute('aria-label') || this.#barSay(kind.said)
    const cover = openBarCover({ item, called, within: inside, say: (word, params) => this.#barSay(word, params), away: () => { this.#uncover(true) }, grown: () => { this.#grown() } })
    this.#cover = { cover, key: item.key, of: id, kind: kind.kind, clip: kind.pictured ? null : id, full: false }
    this.#view.insertBefore(cover.node, this.#bar.node)
    this.#covered()
    // The press that opened it is the clip's own press too, where its kind starts with one.
    if (kind.starts) this.#ask.clipPress?.(id)
    return cover
  }

  /** The viewport is handed again as it is covered now, or no more: nothing is laid again for it. */
  #covered(): void {
    const viewport = this.#viewport
    if (viewport) {
      const { covered: _was, ...rest } = viewport
      this.#viewport = this.#cover ? { ...rest, covered: true } : rest
    }
    if (!this.#acting) this.#hand()
  }

  /** What covers the viewport is made larger, over the whole surface with everything else waiting under it, or put back over the viewport. The node is moved within one act, so what plays in it plays on. `focus` false: the keyboard is left where it is (it was not in the cover). */
  #grown(focus = true): void {
    const held = this.#cover
    if (!held || !this.#up) return
    const full = held.full = !held.full
    held.cover.full(full)
    if (full) this.node.append(held.cover.node)
    else this.#view.insertBefore(held.cover.node, this.#bar.node)
    if (!this.#opened) for (const under of [this.#view, this.#port, this.#ways.node]) under.inert = full
    if (focus) this.#focus(held.cover.grow)
  }

  /** What stands over the viewport is given up: the clip it held stops (nothing else that plays does: a voice note in the bar plays on; a kind that is its own picture holds nothing to quiet), the viewport is handed back, and the keyboard is on the item's icon again (the rail, where that is gone). Answers whether anything stood there. */
  #uncover(focus: boolean): boolean {
    const held = this.#cover
    if (!held) return false
    this.#cover = null
    const active = this.node.ownerDocument.activeElement
    const had = !!active && held.cover.node.contains(active)
    held.cover.close()
    held.cover.node.remove()
    if (held.full && !this.#opened) for (const under of [this.#view, this.#port, this.#ways.node]) under.inert = false
    if (held.clip !== null) this.#ask.quiet?.(held.clip)
    // Whatever it was of: one taken off in it has nothing left to put it back.
    this.#ask.uncovered?.(held.of)
    this.#covered()
    if (this.#up && (focus || had)) {
      const icon = this.#bar.item(held.key)
      this.#focus(icon?.isConnected && this.#barShown() ? icon : this.#rail.hidden ? this.node : this.#rail)
    }
    return true
  }

  /** The plus: with nothing offered beside writing it writes a comment, as it always did; with one thing offered it adds that; with more its chooser unfolds in the bar's row. */
  #plus(): void {
    const folded = this.#folded
    this.#folded = false
    if (this.#chooser) { this.#unchoose(true); return }
    if (folded) return
    const at = this.#scrub.at
    const kinds = this.#takes(at)
    if (kinds.length > 1 && this.#barShown()) { this.#choose(kinds, at); return }
    const only = kinds.length === 1 ? kinds[0]! : null
    if (only !== null && screenBarKind(only).opens !== 'words') this.#ask.take?.(only, at)
    else this.#ask.comment?.(at)
  }

  #choose(kinds: readonly string[], at: number | null): void {
    this.#uncover(false)
    const chooser = openBarChoose({
      kinds,
      called: screenWord('barAdd', { where: this.#placeCalled() }),
      say: (word, params) => this.#barSay(word, params),
      chosen: kind => {
        this.#unchoose(true)
        // What is read as words is written as a comment always was; anything else is the holder's to take.
        if (screenBarKind(kind).opens === 'words') this.#ask.comment?.(at)
        else this.#ask.take?.(kind, at)
      },
      away: () => {
        // Given up by a press that is still coming down: where that press is on the plus, its click is this same giving up.
        this.#folding = true
        setTimeout(() => { this.#folding = false }, 0)
        this.#unchoose(true)
      },
    })
    this.#chooser = chooser
    // The bar puts it in its row, and the keyboard on the first thing offered: that is no hand naming a line.
    this.#quiet++
    try { this.#bar.choosing(chooser.node) } finally { this.#quiet-- }
    this.#add.setAttribute('aria-expanded', 'true')
    this.#chooserRoom()
  }

  /**
   * Every choice of the plus is in sight. Where the chooser's row cannot hold
   * them (a phone, large text, long words) it goes onto more lines (the
   * sheet), and the bar's room is as high as they are for as long as it is
   * up: the page under the bar moves down by as much, and back when the
   * chooser goes. Nothing where the bar has no room of its own (beside the
   * rail it stays one row).
   */
  #chooserRoom(): void {
    const chooser = this.#chooser
    const high = chooser && this.#barRoom > 0 ? chooser.node.getBoundingClientRect().height : 0
    const next = high > this.#barRoom + 1 ? Math.ceil(high) : 0
    if (next === this.#chooseHigh) return
    this.#chooseHigh = next
    this.node.style.setProperty('--hcs-bar', `${Math.max(this.#barRoom, next)}px`)
  }

  /** The chooser is given up, and the keyboard is on the plus again where it was in the chooser. Answers whether it was up. */
  #unchoose(focus: boolean): boolean {
    const chooser = this.#chooser
    if (!chooser) return false
    this.#chooser = null
    const active = this.node.ownerDocument.activeElement
    const had = !!active && chooser.node.contains(active)
    this.#bar.choosing(null)
    chooser.close()
    chooser.node.remove()
    this.#chooserRoom()
    this.#add.setAttribute('aria-expanded', 'false')
    if (this.#up && (focus || had) && !this.#add.hidden) this.#focus(this.#add)
    return true
  }

  /**
   * Something of the pages stands over the screen (the sheet a clip is taken
   * on), or no more. Meanwhile it takes no press and no key; after, the
   * keyboard is back where it was.
   */
  waits(on: boolean): void {
    if (!this.#up || on === this.#waiting) return
    this.#waiting = on
    const node = this.node
    if (on) {
      const active = node.ownerDocument.activeElement
      this.#waitFrom = active instanceof HTMLElement && node.contains(active) && active !== node ? active : null
      // A hand that was dragging lets go where it is.
      if (this.#scrub.dragging) this.#place({ type: 'cancel' })
      node.inert = true
      return
    }
    node.inert = false
    const from = this.#waitFrom
    this.#waitFrom = null
    const laid = (one: HTMLElement | null): one is HTMLElement => !!one?.isConnected && !one.closest('[hidden],[inert]')
    this.#focus(laid(from) ? from : !this.#add.hidden ? this.#add : !this.#rail.hidden ? this.#rail : node)
  }

  /** A place is made once for what it shows, and what fills it is asked for once. */
  #picture(place: PicturePlace): PicturePlace {
    this.#places.set(place.id, place)
    const fill = (inside: HTMLElement | null | undefined): void => {
      if (!inside || !this.#up) return
      place.node.replaceChildren(inside)
      place.node.setAttribute('data-in', '')
    }
    const got = this.#ask.picture?.({ answer: place.answer, name: place.name, third: place.third })
    if (got && typeof (got as Promise<unknown>).then === 'function') void (got as Promise<HTMLElement | null | undefined>).then(fill, () => undefined)
    else fill(got as HTMLElement | null | undefined)
    return place
  }

  // ── where everything lies ────────────────────────────────────────

  /** The surface is another size, or its type another: everything is laid again. */
  refit(): void {
    if (!this.#up) return
    this.#laidFor = ''
    this.#ways.said()
    this.#act(() => { this.#lay(); this.#reflect() })
  }

  #measured(): ScreenSurface | null {
    const given = this.#ask.surface?.()
    if (given) return given
    const node = this.node
    if (!node.clientWidth || !node.clientHeight) return null
    const view = node.ownerDocument.defaultView
    const rem = parseFloat(view?.getComputedStyle(node.ownerDocument.documentElement).fontSize ?? '') || 16
    const way = view?.getComputedStyle(node).direction || node.closest('[dir]')?.getAttribute('dir') || ''
    // A finger presses here: what it presses is given a finger's room.
    const coarse = !!view?.matchMedia?.('(any-pointer: coarse)').matches
    return { width: node.clientWidth, height: node.clientHeight, rem, rtl: way === 'rtl', coarse }
  }

  /**
   * What the room and the entry settle. The surface is tried as the room
   * allows first, then with the thirds one under the other, then in one
   * column, and laid the first way that holds what is told (`#holds`). The
   * place being read stays in sight, however the words were wrapped again.
   */
  #lay(): void {
    const surface = this.#surface = this.#measured()
    if (!surface) { this.#layout = null; this.#laidFor = ''; return }
    const told = this.#told
    const before = this.#layout
    const laidFor = `${JSON.stringify(surface)}|${this.#content}`
    // The same surface and the same telling: it lies as it lay.
    if (before && laidFor === this.#laidFor) { this.#apply(surface, before); return }
    this.#laidFor = laidFor
    // A point that is none of the three thirds has no column of its own: with one told, the blocks lie one under the other.
    const points = told.thirds.some(blockIsPoint)
    const tried = layoutsFor(surface, told.thirds.length > 0)
    const tries = points && tried.some(one => one.thirds !== 'side') ? tried.filter(one => one.thirds !== 'side') : tried
    // What is being read is found before anything moves.
    const place = before ? this.#reading() : null
    const deep = this.#deep
    this.#deep = false
    let layout = tries[0]!
    for (const one of tries) {
      layout = one
      this.#apply(surface, one)
      if (one === tries[tries.length - 1]) break
      this.#fit()
      if (this.#holds(surface, one)) break
    }
    const laid = `${layout.columns}/${told.thirds.length ? layout.thirds : ''}`
    const crossed = !!before && laid !== this.#laid
    this.#laid = laid
    this.#deep = deep && layout.columns > 1
    if (!before) return
    if (crossed) this.#send({ type: 'resize' })
    this.#fit()
    const was = this.#deep
    this.#returned(place)
    // The words were being read in their own room: the cigar steps back for them again, and the place is found once more.
    if (this.#deep !== was) { this.#fit(); this.#returned(place) }
  }

  /**
   * Whether a way of laying it holds what is told. Beside each other nothing
   * scrolls the page, so what stands across the head stays in sight; and the
   * answers have room to be read in: the whole list where it is short, a
   * few lines of it at the least where it is long.
   */
  #holds(surface: ScreenSurface, layout: ScreenLayout): boolean {
    if (layout.columns === 1) return true
    const port = this.#port
    if (port.scrollHeight > port.clientHeight + 1) return false
    const side = layout.thirds === 'side' && this.#told.thirds.length > 0
    const box = this.#toldBox
    if (side || this.#told.bare || this.#plain || !box.getClientRects().length) return true
    return box.clientHeight + 1 >= Math.min(box.scrollHeight, RULES.wide.toldLeast * surface.rem)
  }

  /** One way of laying it is put on: what the style reads, and where the pictures by the whole cigar and the end belong. */
  #apply(surface: ScreenSurface, layout: ScreenLayout): void {
    const node = this.node, told = this.#told
    this.#layout = layout
    const px = (name: string, value: number): void => node.style.setProperty(name, `${Math.round(value * 100) / 100}px`)
    const rem = (name: string, value: number): void => node.style.setProperty(name, `${value}rem`)
    const one = layout.columns === 1
    const side = !one && layout.thirds === 'side' && told.thirds.length > 0
    node.setAttribute('data-columns', String(layout.columns))
    node.toggleAttribute('data-low', layout.low)
    node.toggleAttribute('data-rtl', !!surface.rtl)
    if (told.thirds.length) node.setAttribute('data-thirds', layout.thirds)
    else node.removeAttribute('data-thirds')
    // The words: the size they are set in, and their measure in letters of that size. A hand is wider than an upright face.
    const prose = one ? RULES.type.proseOne : RULES.type.prose
    const measure = proseMeasure(this.#entry.language ?? node.ownerDocument.documentElement.lang ?? '')
    rem('--hcs-prose', prose)
    node.style.setProperty('--hcs-measure', String(measure))
    const widths = this.#widths = columnWidths(layout, surface.rem, measure * prose)
    px('--hcs-col-words', widths.words)
    px('--hcs-gap', widths.gap)
    rem('--hcs-fade', RULES.viewport.fade)
    rem('--hcs-top', RULES.wide.top)
    rem('--hcs-runs-up', RULES.wide.fadeUp)
    rem('--hcs-runs-down', RULES.wide.fadeDown)
    rem('--hcs-fine-strip', RULES.viewport.strip)
    rem('--hcs-caption', RULES.viewport.caption)
    // The timeline's marks, and how much of a comment stands under the heading line: a line less where the surface is low.
    const rail = RULES.timeline
    rem('--hcs-rail-tick', rail.tick)
    rem('--hcs-rail-now', rail.now)
    rem('--hcs-rail-notch', rail.notch)
    rem('--hcs-changed', rail.changed)
    rem('--hcs-here-hand', rail.hand)
    node.style.setProperty('--hcs-preview', String(!one ? rail.previewWide : surface.height <= rail.low * surface.rem ? rail.previewLow : rail.preview))
    px('--hcs-m', layout.margin)
    px('--hcs-ways', layout.ways)
    // The middle of the ways keeps its size: it has the lines its height holds, two at most.
    node.style.setProperty('--hcs-here', String(Math.max(1, Math.min(2, Math.floor(layout.ways / (RULES.ways.line * surface.rem))))))
    const boxes = one ? topViewport(surface, layout) : null
    px('--hcs-view', boxes?.view.height ?? 0)
    px('--hcs-strip', boxes?.strip.height ?? stripOf(surface))
    px('--hcs-rail-strip', stripOf(surface))
    // The bar's room under the rail: kept while the entry has anything for it, the same at rest and at every place; none otherwise, and the screen is as it always was. None on a low surface either, where the bar lies in the strip beside the rail (`#railFit`) and the page keeps its height.
    this.#barRoom = this.#barOn && !this.#beside(layout) ? screenBarHigh({ coarse: !!surface.coarse, rem: surface.rem }) : 0
    px('--hcs-bar', this.#barRoom > 0 ? Math.max(this.#barRoom, this.#chooseHigh) : 0)
    // Opened, the told thing has what the cigar's share of the surface leaves it, and never less than a line or two.
    const least = openedLeast(surface, this.#entry.shape)
    const most = surface.height * RULES.opened.one
    const left = least === null ? most : layout.page.height - RULES.viewport.strip * surface.rem - least
    px('--hcs-one', Math.max(RULES.opened.oneLeast * surface.rem, Math.min(most, left)))
    // By the whole cigar: in the viewport where it lies across the top, beside the name where it lies across the head.
    const tastes = this.#tastes
    if (tastes) {
      const home = one ? this.#view : this.#port
      if (tastes.parentElement !== home) { if (one) home.prepend(tastes); else this.#head?.after(tastes) }
    }
    // What ends the entry is the last thing in the answers' column beside the words; anywhere else it ends the page.
    const box = this.#toldBox, ending = this.#ending
    const answers = box.childElementCount - (ending.parentElement === box ? 1 : 0)
    const ends = !one && !side && !told.bare && !this.#plain && answers > 0 ? box : this.#rest
    if (ending.parentElement !== ends) ends.append(ending)
    if (one) { this.#deep = false; this.#long = false; node.removeAttribute('data-long'); node.removeAttribute('data-deep'); node.removeAttribute('data-runs'); node.removeAttribute('data-flows') }
  }

  /** What is being read: the first thing in sight in a room that has been scrolled, how far down its room it is, and how far into it the reading is. */
  #reading(): ReadingPlace | null {
    for (const room of [this.#story, this.#toldBox, this.#port]) {
      if (room.scrollTop <= 1) continue
      const edge = room.getBoundingClientRect().top
      const fade = room === this.#port ? RULES.viewport.fade * (this.#surface?.rem ?? 16) : 0
      for (const one of room.querySelectorAll<HTMLElement>(`[data-key],.${C}-prose p,.${C}-photo,.${C}-clip`)) {
        const rect = one.getBoundingClientRect()
        if (rect.height <= 0 || rect.bottom <= edge + fade) continue
        // A paragraph longer than its room is read part of the way down: that part of it is the place.
        const into = rect.top < edge ? (edge - rect.top) / rect.height : 0
        return { node: one, off: Math.max(0, rect.top - edge), into }
      }
    }
    return null
  }

  /** It is brought back to where it was in its room, whichever room it is in now. With nothing being read, every room is at its head. */
  #returned(place: ReadingPlace | null): void {
    const rooms = [this.#story, this.#toldBox, this.#port]
    if (!place?.node.isConnected) { for (const room of rooms) if (room.scrollTop > 0) room.scrollTop = 0; return }
    const room = rooms.find(one => scrolls(one) && one.contains(place.node))
    if (!room) return
    const rect = place.node.getBoundingClientRect()
    room.scrollTop += rect.top + place.into * rect.height - room.getBoundingClientRect().top - place.off
    if (room === this.#story && room.scrollTop > 0 && this.#layout && this.#layout.columns > 1) this.#deep = true
  }

  /** The step that is shown, as the viewport is told of it. */
  #showing(): { readonly step: ReadStep | null; readonly shown: ViewportShown | null } {
    const key = highlighted(this.#state)
    const step = key === null ? null : this.#told.steps.find(one => one.key === key) ?? null
    if (step) return { step, shown: { key: step.key, kind: step.kind, name: step.name, word: step.word, third: step.third, at: step.at } }
    // Chosen for a thing nobody has told yet: it has no line, and is shown all the same.
    const about = this.#about
    if (about !== null) return { step: null, shown: { key: '', kind: 'thing', name: about, word: about, third: null, at: null } }
    return { step: null, shown: null }
  }

  /** The viewport for what is shown now, and what follows from it. */
  #fit(): void {
    const surface = this.#surface, layout = this.#layout
    const node = this.node
    if (!surface || !layout) return
    const told = this.#told, cigar = this.#entry.shape
    const view = node.ownerDocument.defaultView
    const px = (name: string, value: number): void => node.style.setProperty(name, `${Math.round(value * 100) / 100}px`)
    const { step, shown } = this.#showing()
    const opened = this.#opened
    const tastes = this.#tastes
    const count = step?.pictured && tastes && !tastes.hidden ? tastes.childElementCount : 0
    let boxes: ViewportBoxes, whole: CigarPlace, beside: ScreenBox | null = null
    if (opened) {
      // The entry's timeline has the opened strip too, as tall as a hand needs: said before the strip is measured.
      opened.node.toggleAttribute('data-rail', !!this.#timeline)
      const strip = boxOf(opened.strip) ?? { x: 0, y: layout.page.height * 0.5, width: surface.width, height: RULES.viewport.strip * surface.rem }
      const box = boxOf(opened.box) ?? { x: 0, y: 0, width: surface.width, height: strip.y }
      boxes = { view: { x: box.x, y: box.y, width: box.width, height: box.height + strip.height }, box, strip }
      whole = openedPlace(box, cigar, { rem: surface.rem, rtl: !!surface.rtl })
    } else if (layout.columns === 1) {
      boxes = topViewport(surface, layout)
      const lies = wholeIn(boxes.box, cigar, { rem: surface.rem, rtl: !!surface.rtl, margin: layout.margin, pictures: count })
      whole = lies.place
      beside = lies.beside
      if (tastes) {
        tastes.toggleAttribute('data-on', !!beside)
        if (beside) Object.assign(tastes.style, { left: `${beside.x - boxes.view.x}px`, top: `${beside.y - boxes.view.y}px`, width: `${beside.width}px`, height: `${beside.height}px` })
      }
    } else {
      const side = layout.thirds === 'side' && told.thirds.length > 0
      const how = { bare: told.bare || this.#plain, thirds: side }
      const thick = restThick(surface, cigar, how, layout)
      px('--hcs-most', thick.most)
      px('--hcs-least', thick.least)
      // Stepped back for the words, it lies over their column.
      px('--hcs-back-thick', fitCigar({ x: 0, y: 0, width: this.#widths.words, height: RULES.wide.long * surface.height }, cigar, { lies: 'across' }).across)
      const long = this.#long && this.#deep
      const head = this.#head
      if (!long && head) {
        // What the answers and the words may take before they scroll in their own room.
        const lead = this.#toldBox.getClientRects().length ? this.#toldBox : this.#story
        const above = parseFloat(view?.getComputedStyle(this.#port).paddingTop ?? '') || 0
        // The room over them holds the strip and the bar: where the style cannot say how much that is, the bar's height is still taken off what the text may have.
        const over = parseFloat(view?.getComputedStyle(lead).marginTop ?? '')
        const gap = Number.isFinite(over) ? over : this.#barOn ? screenBarHigh({ coarse: !!surface.coarse, rem: surface.rem }) : 0
        const air = RULES.wide.air * surface.rem
        px('--hcs-air', air)
        px('--hcs-foot', Math.max(RULES.wide.footLeast * surface.rem, this.#port.clientHeight - above - head.offsetHeight - air - thick.least - gap))
      }
      if (tastes) { tastes.removeAttribute('data-on'); tastes.removeAttribute('style') }
      if (!long) this.#long = this.#story.scrollHeight > this.#story.clientHeight + 1
      node.toggleAttribute('data-long', this.#long)
      node.toggleAttribute('data-deep', this.#deep)
      const strip = stripOf(surface)
      const row = boxOf(this.#keep) ?? { x: layout.margin, y: (layout.page.height - thick.most) / 2, width: layout.room, height: thick.most }
      beside = count ? boxOf(tastes) : null
      if (long) {
        // Stepped back for the words, it has the corner the flow keeps for it and no more.
        boxes = viewportOf(row, 0)
      } else {
        // From under whatever lies over its row to the row's foot: the air over it is the smoke's, and the magnifier's.
        // The pictures by the name give way when it closes in on a place, so the box has their room then.
        const over = [head, side ? this.#lines : null, !shown || beside ? tastes : null]
        const top = over.reduce((most, one) => {
          const box = boxOf(one)
          return box && box.y + box.height <= row.y + 1 ? Math.max(most, box.y + box.height) : most
        }, Math.min(row.y, boxOf(this.#port)?.y ?? 0))
        boxes = viewportOf({ x: 0, y: top, width: surface.width, height: row.y + row.height - top + strip }, strip)
      }
      whole = headPlace(row, cigar, { rtl: !!surface.rtl, thirds: side })
    }
    node.toggleAttribute('data-opened', !!opened)
    if (shown) node.setAttribute('data-shows', step?.pictured ? 'pictured' : 'place')
    else node.removeAttribute('data-shows')

    // The view is the viewport's own element: its box, and the strip under it for the key.
    const at = boxes.view
    Object.assign(this.#view.style, { transform: `translate(${at.x}px,${at.y}px)`, width: `${at.width}px`, height: `${at.height}px` })
    this.#view.toggleAttribute('data-shows', !!shown)
    // Stepped back for the words it has its corner and no strip: no key lies there, nothing steps there, and what it shows is only heard.
    const stripless = !opened && boxes.strip.height < 1
    this.#view.toggleAttribute('data-stripless', stripless)
    // The entry's timeline lies in the strip in the key's place, opened to the whole surface too: where the highlighted thing lies is then a quiet mark on the rail itself.
    const railed = this.#railFit(boxes.strip, opened ? boxes.strip : at, surface, layout, !!opened || !stripless)
    // The bar lies under the rail where the rail has the viewport's own strip: not opened to the whole surface, and not stepped back for the words.
    const barred = this.#barOn && railed && !opened
    if (!barred) { this.#uncover(false); this.#unchoose(false) }
    const bar = this.#bar.node
    const was = this.#barShown()
    if (this.#barOn) {
      if (bar.parentElement !== this.#view || this.#view.lastElementChild !== bar) this.#view.append(bar)
      bar.hidden = !barred
    } else if (bar.parentElement) bar.remove()
    // The bar went out of sight and what plays in it has no press in sight to stop it by: it stops.
    if (was && !this.#barShown()) this.#ask.quiet?.()
    this.#key.hidden = !shown || railed
    const key = opened ? opened.key : this.#key, tick = opened ? opened.tick : this.#tick
    key.hidden = !shown || railed
    this.#railShown(railed ? shown : null)
    let lies: ScreenBox | null = null
    // Under the rail what the viewport shows is only heard: the strip is the timeline's.
    if (shown && railed) this.#says(shown, 0, 'none')
    else if (shown) {
      lies = keyBox(boxes.strip, cigar, surface.rem)
      // What it shows is said before the key; where that has no room and the strip holds both, over it, and the key lies under.
      const line = RULES.viewport.caption * surface.rem
      const room = stripless ? 'none' : keyUnder(boxes.strip, cigar, surface.rem, line) ? 'both' : 'line'
      const over = this.#says(shown, opened ? null : surface.rtl ? at.x + at.width - (lies.x + lies.width) : lies.x - at.x, room)
      if (over) lies = keyBox(boxes.strip, cigar, surface.rem, line)
      const from = opened ? boxes.strip : at
      Object.assign(key.style, { left: `${lies.x - from.x}px`, top: `${lies.y - from.y}px`, width: `${lies.width}px`, height: `${lies.height}px` })
      key.style.setProperty('--hcs-key-round', `${Math.round(lies.height * 40) / 100}px`)
      key.setAttribute('data-foot', surface.rtl ? 'right' : 'left')
      key.toggleAttribute('data-edge', !tickHangs(boxes.strip, lies, surface.rem))
      // Its place along the cigar. Where nothing can say where that is, the key carries no tick: it never points at a place it does not know.
      const along = this.#where(shown)
      tick.hidden = along === undefined
      if (along !== undefined) {
        const mark = keyTick(lies, along, !!surface.rtl)
        // A place too short to be seen as a line is a tick at its middle.
        const wide = Math.min(lies.width, Math.max(RULES.viewport.tick * surface.rem, mark.width))
        const left = Math.max(0, Math.min(lies.width - wide, mark.x - lies.x + (mark.width - wide) / 2))
        Object.assign(tick.style, { left: `${left - 1}px`, width: `${wide}px` })
      }
    }
    if (!shown) this.#says(null, null, 'none')
    if (opened) this.#runs()

    this.#hereFit()
    const place = this.#placeNow()
    this.#viewport = { box: boxes.box, whole, opened: !!opened, shown, beside, ...(place ? { place } : {}), ...(this.#cover ? { covered: true as const } : {}) }
    if (!this.#acting) this.#hand()
  }

  // ── the smoke's timeline ─────────────────────────────────────────

  /** The place of the smoke in view; null, the whole smoke (at rest). */
  get at(): number | null { return this.#scrub.at }

  /** The point in view at that place, by its id; null, none (at rest, or before anything was told). */
  get point(): string | null {
    const at = this.#scrub.at
    return at === null || !this.#timeline ? null : pointInView(this.#timeline.points, at)?.id ?? null
  }

  /**
   * Put a place of the smoke in view, 0 (the light) to 1 (the last of it);
   * null, back to the whole smoke. It is settled at once, and the holder is
   * told as for any hand (`moved`). `still`: what stands in the viewport cuts
   * to it. Nothing happens on an entry that has no timeline.
   */
  scrub(t: number | null, still = false): void {
    if (!this.#up || (!this.#timeline && t !== null)) return
    this.#cut = still
    try { this.#place({ type: 'go', t }) } finally { this.#cut = false }
  }

  /** To another entry: a place is one entry's, and is given up first. */
  #turn(by: 1 | -1): void {
    this.#uncover(false)
    this.#unchoose(false)
    if (this.#scrub.at !== null) this.#place({ type: 'go', t: null })
    this.#ask.turn?.(by)
  }

  /** The place as what stands in the viewport is told of it. */
  #placeNow(): ViewportPlace | null {
    const { at, settled } = this.#scrub
    if (at === null || !this.#timeline) return null
    return { t: at, burnt: burntAt(at, this.#timeline.minutes ?? null), settled, ...(this.#cut ? { still: true as const } : {}) }
  }

  /** At rest again, with nobody told. */
  #rested(): void {
    if (this.#settling) clearTimeout(this.#settling)
    this.#settling = null
    this.#scrub = TIMELINE_REST
    this.#settledAt = null
    this.#rail.removeAttribute('data-drag')
  }

  /** The one way an event reaches the place. */
  #place(event: TimelineEvent): void {
    const was = this.#scrub
    const next = timelineNext(was, event)
    if (next === was) return
    // A scrub gives up what stands over the viewport, then the chooser: both are of the place that was in view.
    if (next.at !== was.at || (next.dragging && !was.dragging)) { this.#uncover(false); this.#unchoose(false) }
    this.#scrub = next
    if (this.#settling) clearTimeout(this.#settling)
    this.#settling = null
    // A hand that lies still for long enough has settled, though it has not let go.
    if (next.dragging && !next.settled) this.#settling = setTimeout(() => { this.#settling = null; this.#place({ type: 'rest' }) }, TIMELINE_SETTLE)
    this.#rail.toggleAttribute('data-drag', next.dragging)
    const crossed = (was.at === null) !== (next.at === null)
    this.#act(() => {
      // To a place from the whole smoke, or back: the heading line is another thing, and everything is laid for it.
      if (crossed) { this.#draw(); return }
      this.#railNow()
      if (this.#wholeHead?.isConnected) this.#hereSet(this.#wholeHead, this.#hereAt())
      // The bar fills and empties with the place; its room does not change, so nothing is laid again.
      this.#barLay()
      // The light path: what stands in the viewport is told where to look, and nothing is laid again.
      const viewport = this.#viewport
      if (viewport) {
        const { place: _was, ...rest } = viewport
        const place = this.#placeNow()
        this.#viewport = place ? { ...rest, place } : rest
      }
      // The lines follow the hand as it crosses into another point (what is told only changes there), and always once settled.
      const inView = next.at === null ? null : pointInView(this.#timeline?.points ?? [], next.at)?.id ?? ''
      if (next.settled || inView !== this.#markedIn) this.#mark()
    })
    if (!next.settled) {
      if (next.at === was.at) return
      // Told of on the way: wherever it settles next is told of too, though it be where it last settled.
      this.#settledAt = Number.NaN
      this.#ask.moved?.(next.at, false)
      return
    }
    // Settled: said once for each place it settles on.
    if (next.at === this.#settledAt) return
    this.#settledAt = next.at
    this.#ask.moved?.(next.at, true)
  }

  /** What the heading line says: for the place in view, or at rest the whole smoke in the same block. Null on an entry with no timeline, whose heading line is as it always was. */
  #hereAt(): HereSaid | null {
    const at = this.#scrub.at, timeline = this.#timeline
    if (!timeline) return null
    const told = this.#told, blocks = told.thirds
    const writes = told.whose === 'writing' && !!this.#ask.comment
    // The slot under the heading is kept at rest and at every place where any point has a comment, so the lines never move from place to place.
    const room = timeline.points.some(one => !!blocks.find(block => block.third === one.id)?.words.length)
    if (at === null) {
      // At rest the slot holds the entry's opening words, where it is kept at all.
      const opening = (room || writes) && !told.bare ? told.words.join(' ') : ''
      return { heading: screenWord('whole'), comment: opening, block: opening ? told.steps.find(step => step.kind === 'words')?.key ?? null : null, room, writes, rest: true }
    }
    const point = pointInView(timeline.points, at)
    const block = point ? blocks.find(one => one.third === point.id) : undefined
    return {
      heading: point ? pointHeading(point) : placeSaid(at, timeline),
      comment: block?.words.join(' ') ?? '',
      block: block?.key ?? null,
      room,
      writes,
    }
  }

  #hereSet(line: HTMLElement, here: HereSaid | null): void {
    const sig = `${hereSig(here)}|${here ? '' : screenWord('whole')}`
    if (sig === this.#hereSig && line.childNodes.length) return
    this.#hereSig = sig
    const held = line.contains(line.ownerDocument.activeElement)
    setHere(line, here)
    this.#hereWide = -1
    this.#hereFit()
    // The press that had the keyboard is gone with what the line said: the rail has it, where the place is.
    if (held && !line.contains(line.ownerDocument.activeElement)) this.#focus(this.#rail.hidden ? this.node : this.#rail)
  }

  /** The comment's first words end at a whole word, for the width the line has now. Asked again only when that is another width. */
  #hereFit(): void {
    const line = this.#wholeHead
    if (!line?.isConnected || !(line.hasAttribute('data-at') || line.hasAttribute('data-rest'))) return
    const wide = line.clientWidth
    if (wide === this.#hereWide) return
    this.#hereWide = wide
    const comment = this.#hereAt()?.comment
    if (comment) fitHere(line, comment)
  }

  /** Each of the whole smoke's lines is given every way it is answered along the smoke, so it is as tall at every place; then it shows the one for the place in view. */
  #alts(): void {
    const timeline = this.#timeline
    const starts = timeline?.told ? [...new Set(timeline.points.map(one => one.from))] : []
    const states = starts.map(from => timeline!.told!(from))
    for (const one of this.#drawn.values()) {
      const row = one.row
      if (row?.kind === 'thing') setAlts(one, states.map(state => rowAt(row, state).answers))
    }
    this.#mark()
  }

  /** The lines as they stood at the place in view: each answer as it was then, a gilt mark on the ones the point in view changed. No line appears, goes or moves. */
  #mark(): void {
    const at = this.#scrub.at
    this.#markedIn = at === null ? null : pointInView(this.#timeline?.points ?? [], at)?.id ?? ''
    const told = at !== null && this.#timeline?.told ? this.#timeline.told(at) : null
    const changed = screenWord('changedHere')
    for (const one of this.#drawn.values()) {
      const row = one.row
      if (row?.kind !== 'thing') continue
      const now = rowAt(row, told)
      one.node.toggleAttribute('data-changed', now.changed)
      one.node.toggleAttribute('data-untold', told !== null && !now.answers.length)
      if (now.from === null) one.node.removeAttribute('data-from')
      else one.node.setAttribute('data-from', now.from)
      // Said for the gilt mark, to one who cannot see it.
      if (now.changed) one.say.setAttribute('aria-description', changed)
      else one.say.removeAttribute('aria-description')
      showAlt(one, told ? now.answers : null)
    }
  }

  /**
   * The rail, laid in the strip inside the margins: the foot end leads (from
   * the right where reading runs that way), and on the entry being written
   * the press that writes a comment stands at its trailing end. Answers
   * whether the rail has the strip.
   */
  #railFit(strip: ScreenBox, view: ScreenBox, surface: ScreenSurface, layout: ScreenLayout, room: boolean): boolean {
    const timeline = this.#timeline
    const rail = this.#rail, add = this.#add
    const on = !!timeline && room
    const opened = this.#opened
    this.#view.toggleAttribute('data-rail', on && !opened)
    // One rail: it lies in the opened strip while the viewport is opened, and in the viewport's own again after.
    if (on && opened) { if (rail.parentElement !== opened.strip) opened.strip.append(rail) }
    else if (rail.parentElement !== this.#view) this.#view.insertBefore(rail, add)
    rail.hidden = !on
    // Opened, the one told thing under the cigar is what is read: a comment is written from the page.
    const writes = on && !opened && this.#told.whose === 'writing' && (!!this.#ask.comment || this.#offers.length > 0)
    add.hidden = !writes
    if (!on) { this.#railBox = null; return false }
    const { rem } = surface, rtl = !!surface.rtl
    const press = writes ? Math.min(RULES.timeline.add * rem, RULES.timeline.addMost) : 0
    const gap = writes ? RULES.timeline.gap * rem : 0
    const inside = { x: strip.x + layout.margin, width: Math.max(0, strip.width - 2 * layout.margin) }
    const whole = Math.max(0, inside.width - press - gap)
    // On a low surface the bar lies in the strip beside the rail: the rail keeps its share from the foot end, the bar has the rest up to the plus.
    const beside = this.#beside(layout) && !opened
    const between = beside ? SCREEN_BAR_SIZES.besideGap * rem : 0
    const width = beside ? Math.max(0, whole * SCREEN_BAR_SIZES.beside - between / 2) : whole
    const x = rtl ? inside.x + press + gap + (whole - width) : inside.x
    this.#railBox = { x, width }
    const bar = this.#bar.node
    bar.toggleAttribute('data-beside', beside)
    if (beside) Object.assign(bar.style, { left: `${(rtl ? inside.x + press + gap : inside.x + width + between) - view.x}px`, width: `${Math.max(0, whole - width - between)}px` })
    else { bar.style.removeProperty('left'); bar.style.removeProperty('width') }
    rail.dir = rtl ? 'rtl' : 'ltr'
    Object.assign(rail.style, { left: `${x - view.x}px`, width: `${width}px` })
    if (writes) Object.assign(add.style, { left: `${(rtl ? inside.x : inside.x + whole + gap) - view.x}px`, width: `${press}px` })
    // Its marks are made again only when they are other marks, or the rail another width.
    const drawn = railDrawn(this.#ticks, width, RULES.timeline.tick * rem)
    // Each drawn mark wears the marks of what is kept at its points (every point that landed on it), by rank, as many as fit over the line, and on the tick itself the mark of what those points tell: where the notes, the clips and what was said are is seen before the place is scrubbed to.
    const fits = screenBarFits(strip.height, rem)
    // A mark left out for want of room is stood for by the one drawn before it, which wears its marks too: nothing kept or told is unseen.
    const worn = railHeld(this.#ticks, drawn).map(ids => (this.#barOn ? screenBarTickMarks(this.#items, ids) : []))
    const sig = JSON.stringify([drawn, Math.round(width), worn, fits])
    if (sig !== this.#railSig || !rail.childElementCount) {
      this.#railSig = sig
      const mark = (name: string, from: number, to?: number): HTMLElement => {
        const one = part('i', name)
        one.style.insetInlineStart = `${Math.round(from * 1e4) / 100}%`
        if (to !== undefined) one.style.inlineSize = `${Math.round((to - from) * 1e4) / 100}%`
        return one
      }
      rail.replaceChildren(
        part('i', 'rail-line'),
        // The three thirds, ready made: where one ends and the next begins.
        ...RAIL_THIRDS.map(at => mark('rail-notch', at)),
        ...drawn.map((tick, nth) => {
          const one = tick.stretch ? mark('rail-third', tick.stretch.from, tick.stretch.to) : mark('rail-tick', tick.at)
          one.setAttribute('data-at', String(tick.at))
          // What stands over it, and what sits on it.
          for (const kinds of [drawBarMarks(worn[nth]!, fits), drawBarSeated(worn[nth]!)]) {
            if (!kinds) continue
            // Over a third's line they stand where a jump to it lands, as over a tick; and on it, there too.
            if (tick.stretch && tick.stretch.to > tick.stretch.from) {
              const along = Math.round(((tick.at - tick.stretch.from) / (tick.stretch.to - tick.stretch.from)) * 1e4) / 100
              Object.assign(kinds.style, { insetInlineStart: `calc(${along}% - .5rem)`, insetInlineEnd: 'auto', inlineSize: '1rem' })
            }
            one.append(kinds)
          }
          return one
        }),
        this.#lies,
        this.#now,
      )
    }
    this.#railNow()
    return true
  }

  /** Where the highlighted thing lies on the cigar, as a quiet mark along the rail: the rail runs under the cigar foot to head, as the key did. Nothing where nothing is highlighted, or nothing can say where it lies. */
  #railShown(shown: ViewportShown | null): void {
    const mark = this.#lies
    const along = shown ? this.#where(shown) : undefined
    mark.hidden = along === undefined
    if (along === undefined) return
    const unit = (value: number): number => Math.max(0, Math.min(1, value))
    const from = along ? unit(Math.min(along.from, along.to)) : 0
    const to = along ? unit(Math.max(along.from, along.to)) : 1
    mark.style.insetInlineStart = `${Math.round(from * 1e4) / 100}%`
    mark.style.inlineSize = `${Math.round((to - from) * 1e4) / 100}%`
  }

  /** The "now" tick and what the slider says, for the place in view. */
  #railNow(): void {
    const rail = this.#rail, now = this.#now, timeline = this.#timeline
    const at = this.#scrub.at
    now.hidden = at === null
    this.node.toggleAttribute('data-at', at !== null)
    if (at !== null) now.style.insetInlineStart = `${Math.round(at * 1e4) / 100}%`
    for (const tick of rail.children) {
      if (!tick.hasAttribute('data-at')) continue
      const on = at !== null && railOn(at, Number(tick.getAttribute('data-at')))
      tick.toggleAttribute('data-now', on)
      // The marks it wears are gilt with it (screen-bar-sheet.ts reads `data-on`).
      for (const kinds of tick.querySelectorAll(`.${C}-rail-kinds`)) kinds.toggleAttribute('data-on', on)
    }
    rail.setAttribute('aria-valuenow', String(Math.round((at ?? 0) * 100)))
    let said = screenWord('whole')
    if (at !== null && timeline) {
      const point = pointInView(timeline.points, at)
      const heading = point ? pointHeading(point) : ''
      // On a point, its heading; between points, the place as it is said and the point still in view.
      said = point && railOn(at, point.at) ? heading : [placeSaid(at, timeline), heading].filter(Boolean).join(' \u00b7 ')
    }
    // What the place holds is said with it: the marks over the ticks and the row under the rail are for the eye.
    const holds = this.#barHolds(at)
    rail.setAttribute('aria-valuetext', holds ? screenWord('barHolds', { where: said, what: holds }) : said)
    // The plus says what it does: it writes, or, with more than one thing to add, it offers them.
    const add = this.#add
    const offers = !add.hidden && this.#takes(at).length > 1
    const called = screenWord(offers ? 'barPlus' : 'pointAdd')
    if (add.getAttribute('aria-label') !== called) add.setAttribute('aria-label', called)
    if (offers) { add.setAttribute('aria-haspopup', 'true'); add.setAttribute('aria-expanded', String(!!this.#chooser)) }
    else { add.removeAttribute('aria-haspopup'); add.removeAttribute('aria-expanded') }
  }

  /** A hand on the rail: down, dragged, let go. */
  readonly #railed = (event: PointerEvent): void => {
    const box = this.#railBox
    if (!this.#up || !box || this.#about !== null || this.#waiting) return
    const rtl = !!this.#surface?.rtl
    const x = event.clientX - this.node.getBoundingClientRect().left
    const t = railT(x, box, rtl)
    if (event.type === 'pointerdown') {
      if (event.button > 0) return
      try { this.#rail.setPointerCapture?.(event.pointerId) } catch { /* a pointer that cannot be held is followed while it is over the rail */ }
      this.#place({ type: 'down', t })
      return
    }
    if (!this.#scrub.dragging) return
    if (event.type === 'pointermove') { this.#place({ type: 'move', t }); return }
    if (event.type === 'pointercancel') { this.#place({ type: 'cancel' }); return }
    // Let go: off the foot end gives the place up; near a tick it is on the tick.
    const off = railOff(x, box, rtl, RULES.timeline.off * (this.#surface?.rem ?? 16))
    this.#place({ type: 'up', t: off ? null : railSnap(t, this.#stops) })
  }

  /** A key on the rail, as a slider's. Answers whether it was the rail's. */
  #railKeyed(event: KeyboardEvent, rtl: boolean): boolean {
    const move = railKey(event.key, event.shiftKey, rtl)
    const writes = !this.#add.hidden && (event.key === 'Enter' || event.key === ' ')
    if (!move && !writes) return false
    event.preventDefault()
    event.stopPropagation()
    if (move) this.scrub(railMoved(this.#scrub.at, move, this.#stops))
    else this.#plus()
    return true
  }

  /**
   * What the viewport shows is said in its strip, before the key: a told
   * thing's own title, so it is plain what the cigar is closed in on with its
   * line out of sight. Always on one line: whole before the key where there
   * is room; where there is not and the strip holds both, over the key,
   * which is answered; shorter where there is less, and where there is
   * none, or no strip, it is only heard.
   */
  #says(shown: ViewportShown | null, before: number | null, room: 'none' | 'line' | 'both'): boolean {
    const shows = this.#shows
    const drawn = shown ? this.#drawn.get(shown.key) : undefined
    const full = drawn?.called ?? '', short = drawn?.short ?? ''
    const say = (text: string): void => { if (shows.textContent !== text) shows.textContent = text }
    shows.removeAttribute('data-tight')
    shows.removeAttribute('data-over')
    if (before === null || !full) { say(full); return false }
    if (room === 'none') { say(full); shows.setAttribute('data-tight', ''); return false }
    this.#view.style.setProperty('--hcs-key-x', `${Math.round(before)}px`)
    const runs = (): boolean => shows.scrollWidth > shows.clientWidth + 1
    say(full)
    if (!runs()) return false
    if (room === 'both') {
      shows.setAttribute('data-over', '')
      if (!runs()) return true
      shows.removeAttribute('data-over')
    }
    if (short && short !== full) { say(short); if (!runs()) return false }
    say(full)
    shows.setAttribute('data-tight', '')
    return false
  }

  /**
   * Where the shown thing's place is along the cigar. What stands there says
   * it; null from it is the whole length. A third's own part of the length is
   * known here. Undefined: nothing can say.
   */
  #where(shown: ViewportShown): AlongCigar | null | undefined {
    const block = shown.third === null ? null : this.#told.thirds.find(one => one.third === shown.third)
    const part = block ? { from: block.slot / 3, to: (block.slot + 1) / 3 } : null
    const where = this.#ask.stage?.where
    if (!where) return part ?? undefined
    return where.call(this.#ask.stage, shown) ?? part
  }

  // ── what is highlighted ──────────────────────────────────────────

  /** The one way an event reaches the highlight. Answers whether anything changed. */
  #send(event: HighlightEvent, how: { sight?: boolean; still?: boolean } = {}): boolean {
    // Another hand names something: a pointer lying where it lay names nothing until it has travelled.
    if (event.type === 'step' || event.type === 'focus' || event.type === 'go' || event.type === 'end') this.#parked = this.#pointer && { ...this.#pointer }
    const was = this.#state
    const next = highlightNext(was, event, this.#order)
    if (next === was) return false
    this.#state = next
    this.#rests()
    if (highlighted(next) === highlighted(was) && next.opened === was.opened) return true
    if (!this.#surface && !this.#told) return true
    if (next.opened && !was.opened) this.#openedOn = highlighted(next)
    // Out of the opened viewport the page is where it was; only where another thing was stepped to in there is its line brought into sight.
    const stepped = was.opened && !next.opened && highlighted(next) !== this.#openedOn
    this.#act(() => {
      this.#reflect()
      if (how.sight || stepped) this.#sight(!!how.still || stepped)
      if (highlighted(next) !== highlighted(was)) this.#tell()
      // A hand that names a point's block, or a line in it, puts the timeline there. A pointer only resting does not: the cigar is not burned for a glance.
      if (NAMES.has(event.type) && highlighted(next) !== highlighted(was)) this.#toPoint(highlighted(next))
    })
    return true
  }

  /** The timeline goes to the point a step is a block of, or a line in one; any other step leaves the place where it is. */
  #toPoint(key: string | null): void {
    const timeline = this.#timeline
    const step = key === null ? null : this.#told.steps.find(one => one.key === key)
    if (!timeline || !step || step.kind !== 'third' || step.third === null) return
    const point = timeline.points.find(one => one.id === step.third)
    if (point) this.#place({ type: 'go', t: point.at })
  }

  /** A pointer that has come somewhere is asked again once it has been there long enough: a clock that rings early is asked once more. */
  #rests(): void {
    if (this.#resting) clearTimeout(this.#resting)
    this.#resting = null
    const { coming } = this.#state
    if (!coming || !this.#up) return
    const wait = Math.max(1, HIGHLIGHT_REST - (performance.now() - coming.since))
    this.#resting = setTimeout(() => {
      this.#resting = null
      if (!this.#send({ type: 'rest', time: performance.now() })) this.#rests()
    }, wait)
  }

  #tell(): void {
    const key = highlighted(this.#state)
    if (key === this.#said) return
    this.#said = key
    this.#ask.shown?.(key === null ? null : this.#told.steps.find(step => step.key === key) ?? null)
  }

  /** Everything that follows from what is highlighted: the gilt line, the rulers, the opened layer, the ways, the viewport. */
  #reflect(): void {
    const now = highlighted(this.#state)
    const writing = this.#told.whose === 'writing'
    const steps = new Map(this.#entry.steps.map(step => [step.key, step]))
    let first = true
    for (const [key, one] of this.#drawn) {
      const on = key === now
      one.node.toggleAttribute('data-now', on)
      // Said on the press itself, where the keyboard and a reader of the screen stand.
      if (on) one.say.setAttribute('aria-current', 'true')
      else one.say.removeAttribute('aria-current')
      if (one.under) {
        const rulers = on && writing && !this.#state.opened ? steps.get(key)?.under ?? [] : []
        // The same rulers again stay where they stand: one that holds the keyboard keeps it.
        setChildren(one.under, rulers)
        one.under.hidden = !rulers.length
      }
      // One line takes the Tab: the one highlighted, or the first where none is.
      one.say.tabIndex = on || (first && (now === null || !this.#drawn.has(now))) ? 0 : -1
      first = false
    }
    if (this.#state.opened && !this.#opened) this.#openLayer()
    else if (!this.#state.opened && this.#opened) this.#closeLayer()
    if (this.#opened) this.#one()
    this.#fit()
    this.#here()
    this.#ran()
  }

  /** What the middle of the ways says: where one is among the entries, and the entry's name once that has gone up out of sight. What its room cannot hold whole gives way to something shorter. */
  #here(): void {
    const told = this.#told
    const head = this.#head, port = this.#port
    const gone = !!head && port.scrollTop > 0 && this.#layout?.columns === 1
      && head.getBoundingClientRect().bottom < port.getBoundingClientRect().top + RULES.viewport.fade * (this.#surface?.rem ?? 16)
    const count = told.count ? screenWord('count', told.count) : ''
    const least = told.count ? screenWord('countShort', told.count) : ''
    const named = (gone || this.#deep) && !!told.name
    const { any, before, next } = this.#turns
    this.#ways.show({ where: named ? told.name : count, short: named ? count : least, least, turns: any, before, next })
  }

  /** The highlighted line is brought into sight: its room holds still while it is, and moves just enough when it is not. */
  #sight(still = false): void {
    const now = highlighted(this.#state), surface = this.#surface
    const one = now === null ? null : this.#drawn.get(now)
    if (!one || !surface || this.#state.opened) return
    const room = this.#layout?.columns === 1 ? this.#port : [this.#toldBox, this.#port].find(scrolls)
    if (!room) return
    const edge = RULES.sight * surface.rem
    // A third's heading stands for its block: the heading is what is brought into sight.
    const line = one.node === one.say.closest(`.${C}-third`) ? one.say : one.node
    const top = line.getBoundingClientRect().top - room.getBoundingClientRect().top + room.scrollTop
    const to = sightFor({ top, height: line.offsetHeight }, room.scrollHeight, room.clientHeight, room.scrollTop, edge)
    this.#bring(room, to, still)
  }

  /**
   * A room is moved so something is in sight. It glides there where that is
   * near (within its own height, as the rules have it), and is there at once
   * where it is far: a step never leaves its line out of sight while the
   * page runs to it.
   */
  #bring(room: HTMLElement, to: number, still: boolean): void {
    const far = Math.abs(to - room.scrollTop)
    if (far > 1) moveTo(room, to, !still && !reachCalm() && far <= RULES.glide * room.clientHeight)
  }

  /** The words are brought to the head of the page, where they lie under the answers. */
  #toWords(still: boolean): void {
    const port = this.#port, story = this.#story
    if (this.#layout?.columns !== 1 || !story.childElementCount) return
    const top = story.getBoundingClientRect().top - port.getBoundingClientRect().top + port.scrollTop - RULES.sight * (this.#surface?.rem ?? 16)
    const to = Math.max(0, Math.min(port.scrollHeight - port.clientHeight, top))
    this.#bring(port, to, still)
  }

  /** Where the list and the words run on past their own room beside each other: they fade there. */
  #ran(): void {
    const more = !!this.#layout && this.#layout.columns > 1
    const said = (box: HTMLElement): string | null => {
      if (!more || !scrolls(box)) return null
      return [box.scrollTop > 1 ? 'up' : '', box.scrollTop < box.scrollHeight - box.clientHeight - 1 ? 'down' : ''].filter(Boolean).join(' ') || null
    }
    for (const [name, box] of [['data-runs', this.#toldBox], ['data-flows', this.#story]] as const) {
      const runs = said(box)
      if (runs === null) this.node.removeAttribute(name)
      else this.node.setAttribute(name, runs)
    }
  }

  /** Highlight a step, and bring its line into sight; null, nothing. A step that has no line (the whole of it, the words) highlights nothing: the page goes to where it is read. `still`: at once. */
  go(key: string | null, still = false): void {
    if (!this.#up) return
    const step = key === null ? null : this.#told.steps.find(one => one.key === key)
    if (step && !step.line && !this.#state.opened) {
      this.#act(() => {
        if (step.kind === 'words') { this.#send({ type: 'go', key: null }); this.#toWords(still) }
        else this.#top()
      })
      return
    }
    this.#send({ type: 'go', key }, { sight: true, still })
  }

  /** Something is being chosen for a thing over it: that thing is the one highlighted, and the words give way; null, back to what was, with the keyboard where it stood. */
  about(word: string | null): void {
    if (!this.#up) return
    const doc = this.node.ownerDocument
    const was = this.#about
    this.#about = word
    if (word !== null && was === null) {
      const active = doc.activeElement
      this.#aboutFrom = active instanceof HTMLElement && this.node.contains(active) ? active : null
    }
    this.node.toggleAttribute('data-under', word !== null)
    const step = word === null ? null : this.#told.steps.find(one => one.part === null && (one.word === word || one.name === word))
    this.#act(() => {
      const changed = this.#send({ type: 'picker', key: step?.key ?? null })
      if (!changed) { this.#fit(); this.#tell() }
    })
    if (word !== null || was === null) return
    // The choosing is over. Where the focus was lost with it, it is given back to where it stood.
    const from = this.#aboutFrom
    this.#aboutFrom = null
    const active = doc.activeElement
    if (from?.isConnected && (!active || active === doc.body)) this.#focus(from)
  }

  // ── opened to the whole surface ──────────────────────────────────

  /** Open the viewport to the whole surface: on a step, any of them, or on whatever is highlighted. Nothing opens while something is being chosen over it. */
  open(key?: string): void {
    if (!this.#up) return
    this.#send(key === undefined ? { type: 'open' } : { type: 'open', key })
  }

  /** Leave the opened viewport: the page is where it was, and the focus on what opened it. */
  leave(): void {
    if (this.#up) this.#send({ type: 'leave' })
  }

  /**
   * One step back, as Escape goes: out of the opened viewport; else what a
   * hand highlighted is given up; else the screen closes. Whoever holds the
   * screen says its own Escape and the back gesture by this. False where it
   * was gone already.
   */
  back(): boolean {
    if (!this.#up) return false
    // What stands over the viewport is given up first, then the plus's chooser.
    if (this.#uncover(true) || this.#unchoose(true)) return true
    if (this.#opened) this.leave()
    // The place of the smoke is given up before anything else is.
    else if (this.#scrub.at !== null) this.scrub(null)
    else if (!this.#send({ type: 'escape' })) this.close()
    return true
  }

  #openLayer(): void {
    this.#uncover(false)
    this.#unchoose(false)
    const active = this.node.ownerDocument.activeElement
    const layer = part('section', 'opened', { role: 'dialog', 'aria-modal': 'true', 'aria-label': screenWord('near') })
    layer.tabIndex = -1
    const box = part('div', 'opened-box'), strip = part('div', 'opened-strip')
    const key = part('div', 'key', { 'aria-hidden': 'true' }), tick = part('i', 'key-tick')
    key.append(tick)
    strip.append(key)
    const one = part('div', 'one', { role: 'group', 'aria-live': 'polite' })
    one.onscroll = () => this.#runs()
    const ways = new ScreenWays(way => this.#openedWay(way), { out: 'back', before: 'stepBefore', next: 'stepNext' })
    layer.append(box, strip, one, ways.node)
    this.#opened = { node: layer, box, strip, one, key, tick, ways, shows: null, under: null, from: active instanceof HTMLElement && this.node.contains(active) ? active : null }
    for (const under of [this.#view, this.#port, this.#ways.node]) under.inert = true
    this.node.setAttribute('data-opened', '')
    this.node.append(layer)
    if (!reachCalm()) layer.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: MOTION.settle, easing: 'ease-out' })
    this.#focus(layer)
  }

  #closeLayer(): void {
    const opened = this.#opened
    if (!opened) return
    this.#opened = null
    this.#home()
    // The rail is the viewport's own again before the opened strip goes.
    if (opened.node.contains(this.#rail)) this.#view.insertBefore(this.#rail, this.#add)
    opened.node.remove()
    for (const under of [this.#view, this.#port, this.#ways.node]) under.inert = false
    this.node.removeAttribute('data-opened')
    // The focus goes back where it was; that is no hand naming a line.
    this.#focus(opened.from?.isConnected ? opened.from : this.#open)
  }

  /** Every picture's place goes back to where the page keeps it. */
  #home(): void {
    for (const [id, place] of this.#places) {
      const home = this.#homes.get(id)
      if (home && place.node.parentElement !== home) home.append(place.node)
    }
  }

  /** The one told thing under the opened cigar is the step shown. Shown again unchanged, it is not made again. */
  #one(): void {
    const opened = this.#opened
    if (!opened) return
    const told = this.#told
    const key = this.#state.picker ?? this.#state.held ?? this.#order.all[0] ?? ''
    const at = Math.max(0, this.#order.all.indexOf(key))
    const step = told.steps.find(one => one.key === key) ?? told.steps[0]
    const drawn = this.#drawn.get(key)
    // It is named by what it shows, so the two dialogs, one inside the other, are never called the same.
    opened.node.setAttribute('aria-label', [drawn?.called, told.name].filter(Boolean).join(' \u00b7 ') || screenWord('near'))
    opened.ways.said()
    // The middle says whose close-up this is, once the name is not what stands under the cigar: a press on it goes back to the whole.
    opened.ways.show({ where: at > 0 ? told.name : '', short: '', turns: this.#order.all.length > 1, before: at > 0, next: at < this.#order.all.length - 1 })
    const own = this.#entry.steps.find(one => one.key === key)
    const writes = told.whose === 'writing' && !!own?.press
    const says = step?.kind === 'whole' ? this.#sigs.head : step?.kind === 'words' ? JSON.stringify(told.words) : drawn?.sig ?? ''
    const shows = `${key}|${writes}|${says}`
    if (opened.shows !== shows) {
      opened.shows = shows
      this.#home()
      const made = step ? drawOne(told, step, placeId) : null
      opened.one.replaceChildren(...(made?.nodes ?? []))
      for (const [id, spot] of made?.spots ?? []) { const place = this.#places.get(id); if (place) spot.append(place.node) }
      opened.under = made?.under ?? null
      opened.one.toggleAttribute('data-press', writes)
      // On the entry being written it is a press, and says so: the keyboard presses it as a hand does.
      opened.one.setAttribute('role', writes ? 'button' : 'group')
      opened.one.setAttribute('data-key', key)
      opened.one.scrollTop = 0
    }
    if (opened.under) setChildren(opened.under, writes ? own?.under ?? [] : [])
    this.#runs()
  }

  /** The opened told thing, where it is longer than its room: it fades where it runs on, and takes the keys to be read through. */
  #runs(): void {
    const one = this.#opened?.one
    if (!one) return
    const long = one.scrollHeight > one.clientHeight + 1
    one.toggleAttribute('data-more', long && one.scrollTop < one.scrollHeight - one.clientHeight - 1)
    one.tabIndex = long || one.hasAttribute('data-press') ? 0 : -1
  }

  #openedWay(way: ScreenWay): void {
    if (way === 'out') { this.#left = performance.now(); this.leave() }
    else if (way === 'where') this.#send({ type: 'end', which: 'first' })
    else this.#send({ type: 'step', by: way === 'next' ? 1 : -1 })
  }

  // ── hands ────────────────────────────────────────────────────────

  readonly #scrolled = (): void => {
    if (!this.#up) return
    this.#send({ type: 'moved' })
    // Where the page itself scrolls beside the cigar across the head, the viewport goes with its row.
    if (this.#layout && this.#layout.columns > 1) this.#fit()
    this.#here()
  }

  /** The words were scrolled in their own room: the cigar steps back for them. Nothing else moves it back or forth. */
  readonly #storied = (): void => {
    const story = this.#story
    this.#ran()
    if (!this.#up || !this.#layout || this.#layout.columns === 1) return
    const deep = story.scrollTop > 0 ? true : this.#deep
    if (deep === this.#deep) return
    this.#deep = deep
    this.#fit()
    this.#here()
  }

  readonly #wheeled = (event: WheelEvent): void => {
    if (!this.#up || this.#waiting || this.#about !== null || event.ctrlKey || !event.deltaY || this.#opened) return
    const target = event.target as Element
    const port = this.#port
    // Over the rail, where everything told is in sight at once, a wheel steps from point to point.
    if (this.#layout && this.#layout.columns > 1 && this.#rail.contains(target)) {
      event.preventDefault()
      const by = wheelStep(this.#wheel, event.deltaY, event.timeStamp)
      if (by) this.scrub(railStep(this.#scrub.at, this.#stops, by))
      return
    }
    if (this.#layout?.columns === 1) {
      // Over the viewport, which does not scroll, the page is still turned.
      if (!port.contains(target)) { port.scrollTop += event.deltaY; event.preventDefault() }
      return
    }
    if (!this.#layout) return
    const story = this.#story, down = event.deltaY > 0
    const lines = this.#order.lines
    const now = highlighted(this.#state)
    const last = !lines.length || now === lines[lines.length - 1]
    const runs = (box: HTMLElement): boolean => scrolls(box) && (down ? box.scrollTop < box.scrollHeight - box.clientHeight - 1 : box.scrollTop > 0)
    // A wheel over the words scrolls them.
    if (story.contains(target)) {
      if (runs(story)) return
      // Back at their head, another turn upward gives the cigar its place again.
      if (!down && this.#deep) { event.preventDefault(); this.#deep = false; this.#fit(); this.#here() }
      return
    }
    event.preventDefault()
    if (!down && runs(port)) { port.scrollTop += event.deltaY; return }
    if (down && last) {
      // After the last line it runs on into the words, and into whatever lies below.
      if (runs(story)) story.scrollTop += event.deltaY
      else if (runs(port)) port.scrollTop += event.deltaY
      return
    }
    if (!down && story.scrollTop > 0) { story.scrollTop += event.deltaY; return }
    const by = wheelStep(this.#wheel, event.deltaY, event.timeStamp)
    if (by) this.#send({ type: 'step', by }, { sight: true })
  }

  /** Whose hand it is: a focus that follows a press is the press's own, and one that follows a key is the keyboard's. */
  readonly #down = (event: PointerEvent): void => {
    this.#byPointer = true
    this.#folded = this.#folding && this.#add.contains(event.target as Node | null)
  }
  readonly #byKey = (): void => { this.#byPointer = false; this.#folded = false }
  readonly #pressed = (event: MouseEvent): void => {
    this.#byPointer = false
    // A press anywhere but in the chooser, or on the plus that folds it, gives the chooser up.
    const target = event.target as Node | null
    if (this.#chooser && target && !this.#chooser.node.contains(target) && !this.#add.contains(target)) this.#unchoose(false)
  }

  /** Words being marked are not a press: where the marking lies in this very line. */
  #marked(line: Element): boolean {
    const marked = this.node.ownerDocument.defaultView?.getSelection?.()
    if (!marked || marked.isCollapsed || !marked.rangeCount) return false
    try { return marked.getRangeAt(0).intersectsNode(line) } catch { return false }
  }

  readonly #clicked = (event: MouseEvent): void => {
    const target = event.target as Element | null
    if (!this.#up || this.#waiting || !target?.closest) return
    // The bar and what stands over the viewport have presses of their own.
    if (this.#bar.node.contains(target) || this.#cover?.cover.node.contains(target)) return
    const act = target.closest(`.${C}-act`)
    if (act) { event.stopPropagation(); this.#ask.act?.(act.getAttribute('data-act') ?? ''); return }
    const by = target.closest(`.${C}-step`)?.getAttribute('data-by')
    if (by) { event.stopPropagation(); this.#send({ type: 'step', by: by === '1' ? 1 : -1 }, { sight: true }); return }
    if (target.closest(`.${C}-open`)) { event.stopPropagation(); this.open(); return }
    // The heading line with a place in view: back to the whole smoke, the comment in full, a comment written here.
    if (target.closest(`.${C}-here-rest`)) { event.stopPropagation(); this.scrub(null); return }
    const more = target.closest(`.${C}-here-more[data-to]`)
    if (more) { event.stopPropagation(); this.#send({ type: 'go', key: more.getAttribute('data-to') }, { sight: true }); return }
    // Under the heading the press writes; the rail's plus writes too, or offers what else can be added here.
    if (target.closest(`.${C}-here-add`)) { event.stopPropagation(); this.#ask.comment?.(this.#scrub.at); return }
    if (target.closest(`.${C}-rail-add`)) { event.stopPropagation(); this.#plus(); return }
    const one = target.closest(`.${C}-one[data-press]`)
    if (one) {
      // What stands under it has presses of its own.
      if (!target.closest(OWN_PRESS)) { event.stopPropagation(); this.#press(one.getAttribute('data-key') ?? '') }
      return
    }
    if (!this.#port.contains(target) || target.closest(OWN_PRESS)) return
    // By the keyboard (no pointer made it) a press stands on the line it names.
    const keys = event.detail === 0
    const line = target.closest('[data-key]')
    const key = line?.getAttribute('data-key') ?? null
    if (!keys && (line ? this.#marked(line) : !this.node.ownerDocument.defaultView?.getSelection?.()?.isCollapsed)) return
    if (!line || key === null) {
      // Off every line: what a hand named is given up.
      this.#send({ type: 'tap', key: null })
      return
    }
    event.stopPropagation()
    const writing = this.#told.whose === 'writing'
    // The whole of a line, and of a third's block, is the press.
    this.#send({ type: 'tap', key, stays: writing || keys })
    if (writing) this.#press(key)
  }

  /** On the entry being written a press on a line opens its picker: by the step's own press where it has one, and said to the caller where it has not. Never both. */
  #press(key: string): void {
    const step = this.#entry.steps.find(one => one.key === key)
    if (!step || this.#told.whose !== 'writing') return
    if (step.press) step.press()
    else this.#ask.pressed?.(step)
  }

  #way(way: ScreenWay): void {
    if (way === 'out') {
      // A press that falls here just after the close-up's own way out was pressed is that press again: it left the close-up, and leaves no more.
      if (performance.now() - this.#left < RULES.opened.spare) return
      this.close()
    } else if (way === 'where') { this.#top(); this.#focus(this.node) }
    else this.#turn(way === 'next' ? 1 : -1)
  }

  /** Back to the head of the page, with nothing highlighted. */
  #top(): void {
    this.#act(() => {
      this.#send({ type: 'go', key: null })
      this.#deep = false
      for (const room of [this.#port, this.#toldBox, this.#story]) if (room.scrollTop > 0) moveTo(room, 0, false)
      this.#fit()
      this.#here()
    })
  }

  /** The keyboard's focus came to a line: that line is highlighted. A focus a press brought, or one given back, is not the keyboard's. */
  readonly #focused = (event: FocusEvent): void => {
    if (!this.#up) return
    const target = event.target as Element | null
    // A step made from inside the viewport is said to one who cannot see it; anywhere else the line itself is what is read.
    this.#shows.setAttribute('aria-live', target && this.#view.contains(target) ? 'polite' : 'off')
    if (this.#quiet || this.#byPointer) return
    const key = target?.closest?.(`.${C}-say`)?.closest('[data-key]')?.getAttribute('data-key')
    if (key) this.#send({ type: 'focus', key }, { sight: true })
  }

  /**
   * A pointer moved: onto a line, or off the list. One that has not moved,
   * while the page moved under it, points at nothing new. One that only
   * trembles where it lay when another hand named something names nothing.
   * And to rest is to lie still: while it travels, its rest starts again.
   */
  readonly #pointed = (event: PointerEvent): void => {
    if (!this.#up || event.pointerType === 'touch') return
    const time = performance.now()
    if (event.type === 'pointerleave') { this.#pointer = this.#anchor = this.#parked = null; this.#send({ type: 'point', key: null, time }); return }
    const at = { x: event.clientX, y: event.clientY }
    const was = this.#pointer
    if (was && was.x === at.x && was.y === at.y) return
    this.#pointer = at
    const parked = this.#parked
    if (parked) {
      if (Math.hypot(at.x - parked.x, at.y - parked.y) < RULES.highlight.travel) return
      this.#parked = null
    }
    const anchor = this.#anchor
    const fresh = !anchor || Math.hypot(at.x - anchor.x, at.y - anchor.y) > RULES.highlight.still
    if (fresh) this.#anchor = at
    const target = event.target as Element | null
    // Over the viewport it points at what the viewport shows already: the way to its key, and to the press that opens it, loses nothing.
    const key = this.#view.contains(target) ? this.#state.hover
      : this.#port.contains(target) ? target?.closest?.('[data-key]')?.getAttribute('data-key') ?? null : null
    this.#send({ type: 'point', key, time, fresh })
  }

  readonly #touched = (event: TouchEvent): void => {
    if (!this.#up || this.#waiting) return
    const touch = event.changedTouches[0]
    if (!touch) return
    if (event.type === 'touchstart') {
      const target = event.target as Node
      const zone = this.#opened ? (this.#opened.one.contains(target) || this.#opened.ways.node.contains(target) || this.#rail.contains(target) ? null : 'opened')
        // The rail is a hand's own: a finger on it scrubs, and is no swipe and no scroll.
        // So is the bar, whose row a finger pans sideways, and what stands over the viewport.
        : this.#rail.contains(target) || this.#add.contains(target) || this.#bar.node.contains(target) || this.#cover?.cover.node.contains(target) ? null
          : this.#view.contains(target) ? 'view' : this.#port.contains(target) ? 'page' : null
      this.#touch = zone && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY, top: this.#port.scrollTop, time: event.timeStamp, zone } : null
      return
    }
    const from = this.#touch
    if (!from) return
    const dx = touch.clientX - from.x, dy = touch.clientY - from.y
    if (event.type === 'touchmove') {
      // A finger drawn down the viewport, which does not scroll, still turns the page.
      if (from.zone === 'view' && this.#layout?.columns === 1 && Math.abs(dy) > Math.abs(dx)) this.#port.scrollTop = from.top - dy
      return
    }
    this.#touch = null
    const side = swipeSide(dx, dy, event.timeStamp - from.time, !!this.#surface?.rtl)
    if (!side) return
    // Sideways on the viewport steps through the told things; on the words it goes to another entry.
    if (from.zone !== 'page') this.#send({ type: 'step', by: side }, { sight: true })
    else if (this.#ask.turn && (side < 0 ? this.#turns.before : this.#turns.next)) this.#turn(side)
  }

  // ── keys and focus ───────────────────────────────────────────────

  readonly #keyed = (event: KeyboardEvent): void => {
    if (!this.#up || this.#waiting) return
    if (event.key === 'Tab') { this.#tab(event); return }
    if (this.#about !== null || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target as Element | null
    const one = this.#opened?.one
    // The opened told thing of the entry being written is a press: the keyboard presses it.
    if (one?.hasAttribute('data-press') && event.target === one && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      event.stopPropagation()
      this.#press(one.getAttribute('data-key') ?? '')
      return
    }
    const rtl = !!this.#surface?.rtl || this.node.closest('[dir]')?.getAttribute('dir') === 'rtl'
    // On the rail the keys are a slider's; Escape, and up and down, stay the screen's.
    if (target && this.#rail.contains(target) && this.#railKeyed(event, rtl)) return
    // In the bar the keys are the bar's own: they go along its row. In it, and in what stands over the viewport, no key but the one that leaves moves the rail, the page or the entry.
    const barred = !!target && this.#bar.node.contains(target)
    if (barred && this.#bar.keyed(event, rtl)) { event.stopPropagation(); return }
    const move = keyMove(event.key, rtl)
    if (!move) return
    if ((barred || (target && this.#cover?.cover.node.contains(target))) && !('leave' in move)) return
    // What has keys of its own keeps them, but for the one that leaves.
    if (!('leave' in move) && target?.closest?.(OWN_KEYS)) return
    event.preventDefault()
    event.stopPropagation()
    // One press leaves the close-up; one gives up what a hand highlighted; with nothing highlighted, one leaves.
    if ('leave' in move) { this.back(); return }
    if (this.#opened) { this.#openedKey(move); return }
    if ('side' in move) {
      // In the viewport, sideways steps through the told things; on the page it goes to another entry.
      if (target && this.#view.contains(target)) this.#send({ type: 'step', by: move.side }, { sight: true })
      else if (this.#ask.turn && (move.side < 0 ? this.#turns.before : this.#turns.next)) this.#turn(move.side)
      return
    }
    if ('page' in move) { this.#page(move.page); return }
    if ('end' in move) {
      if (move.end === 'first') { this.#top(); return }
      const room = this.#words()
      if (room) moveTo(room, room.scrollHeight - room.clientHeight, !reachCalm())
      return
    }
    const lines = this.#order.lines
    const focused = target?.closest?.('[data-key]')?.getAttribute('data-key') ?? null
    const at = lines.indexOf(focused ?? highlighted(this.#state) ?? '')
    const to = at + move.step
    // Before the first line is the head of the page, and the keyboard stands on the page again, so the next step down is the first line; after the last, the words are read through.
    if (to < 0) {
      if (at >= 0) { this.#top(); this.#focus(this.node) } else this.#page(-1)
      return
    }
    if (to >= lines.length || (at < 0 && move.step < 0)) { this.#page(move.step); return }
    const key = lines[to]!
    this.#send({ type: 'focus', key }, { sight: true })
    const say = this.#drawn.get(key)?.say
    if (say) this.#focus(say)
  }

  /** The room the words are read in: the page where there is one column, their own beside the answers. */
  #words(): HTMLElement | null {
    if (this.#layout?.columns === 1) return this.#port
    return [this.#story, this.#port].find(scrolls) ?? null
  }

  /** A page of the words on, or back. */
  #page(by: -1 | 1): void {
    const room = this.#words()
    if (!room) return
    const most = room.scrollHeight - room.clientHeight
    const to = Math.max(0, Math.min(most, room.scrollTop + by * room.clientHeight * RULES.keys.page))
    if (Math.abs(to - room.scrollTop) >= 1) moveTo(room, to, !reachCalm())
  }

  /** The keys of the opened viewport: long words are read through before they move on. */
  #openedKey(move: Exclude<ReturnType<typeof keyMove>, null>): void {
    const opened = this.#opened
    if (!opened) return
    if ('end' in move) { this.#send({ type: 'end', which: move.end }); return }
    const by = 'step' in move ? move.step : 'page' in move ? move.page : 'side' in move ? move.side : 0
    if (!by) return
    const one = opened.one
    if (!('side' in move) && scrolls(one)) {
      const most = one.scrollHeight - one.clientHeight
      const to = Math.max(0, Math.min(most, one.scrollTop + by * one.clientHeight * RULES.keys.page))
      if (Math.abs(to - one.scrollTop) >= 1) { moveTo(one, to, !reachCalm()); return }
    }
    this.#send({ type: 'step', by: by > 0 ? 1 : -1 })
  }

  #reach(within: HTMLElement): HTMLElement[] {
    const laid = within.getClientRects().length > 0
    // While something is chosen over it, what has given way is not reached.
    const away = (one: HTMLElement): boolean => this.#about !== null && (this.#toldBox.contains(one) || this.#rest.contains(one))
    return [...within.querySelectorAll<HTMLElement>(REACH)].filter(one =>
      one.tabIndex >= 0 && !(one as HTMLButtonElement).disabled && !one.closest('[hidden],[inert]') && !away(one) && (!laid || one.getClientRects().length > 0))
  }

  /** The focus stays inside: after the last thing comes the first. */
  #tab(event: KeyboardEvent): void {
    const within = this.#opened?.node ?? this.node
    const all = this.#reach(within)
    const active = this.node.ownerDocument.activeElement
    const inside = !!active && active !== within && within.contains(active)
    const first = all[0], last = all[all.length - 1]
    if (!first || !last) { event.preventDefault(); this.#focus(within); return }
    if (event.shiftKey ? !inside || active === first : !inside || active === last) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus({ preventScroll: true })
    }
  }

  // ── leaving ──────────────────────────────────────────────────────

  /** Leave: the pages are as they were left, and the focus is where it was. `still`: with no parting move. */
  close(still = false): void {
    if (!this.#up) return
    // What stands over the viewport is given up first (whatever plays stops), then the chooser.
    this.#uncover(false)
    this.#unchoose(false)
    this.#up = false
    this.#sized?.disconnect()
    if (this.#resting) clearTimeout(this.#resting)
    if (this.#settling) clearTimeout(this.#settling)
    const node = this.node
    for (const one of this.#under) one.inert = false
    EffectBus.emit('keymap:unsuppress', { reason: KEYS })
    const active = node.ownerDocument.activeElement
    const held = node.contains(active) || active === node.ownerDocument.body
    this.#viewport = null
    this.#handed = ''
    this.#ask.stage?.show(null)
    node.inert = true
    this.#ask.closed()
    const gone = (): void => { this.#bar.drop(); node.remove() }
    if (still || reachCalm() || typeof node.animate !== 'function') gone()
    else {
      const away = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOTION.settle, easing: 'ease-in', fill: 'forwards' })
      away.addEventListener('finish', gone)
      away.addEventListener('cancel', gone)
    }
    const back = this.#before
    if (held && back?.isConnected) back.focus({ preventScroll: true })
  }
}

/** Where a reader is in a room: the thing being read, how far down the room it stands, and how far into it the reading is (0 to 1). */
interface ReadingPlace { readonly node: HTMLElement; readonly off: number; readonly into: number }

/** What a picture's place is known by. */
function placeId(answer: string, name: string, third: string | null): string {
  return `${third ?? ''}/${name}/${answer}`
}
