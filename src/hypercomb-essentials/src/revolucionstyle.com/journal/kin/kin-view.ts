// revolucionstyle.com/journal/kin/kin-view.ts
//
// YOUR KIND, DRAWN (W3-07). A card case slides out from the edge of the wall
// or the room, its cedar frame round a paper lining, and in it:
//
//   - THE KINDRED, a hand of calling cards (the kit's card,
//     decor/kit/parts/card/card.ts), one per person whose smokes share yours,
//     dealt into the case one after another. Each card is printed with the
//     person's name and pencilled with what you share (a cigar, a flavour, a
//     moment), and says at rest that it turns over, as the wall's own cards
//     do. Under the pointer it is picked up and tips toward it; pressed
//     it turns over, and its back lays out everything you share: the cigars
//     by name, the flavours as the wheel's own tags (wheel/flavour-tag.ts),
//     the other answers as the kit's paper tags, how many of their smokes are
//     on the wall and where they write. One card is turned at a time.
//   - THE PAIRINGS, under the band of each cigar (the band part, through the
//     wall's `entryBand`): what people had with it, each drink a tag on a
//     brass eyelet with how many people had it pencilled on it. Pressed, a
//     drink stands up and a slip is tucked under the row saying which other
//     cigars people smoked with it; pressed again it settles back.
//
// A count is said only above zero. Nothing to show is a pinned slip that says
// why: still reading, the wall could not be read (with "Try again"), nothing
// of yours to compare yet, or nobody shares it yet. Escape turns a card back
// before it puts the case away; the close is a tag too ("Put away"). Focus is
// always visible and never lost on a redraw. Reduced motion: nothing slides,
// is dealt or tips; a card turning over is a cross-fade (the card's own).
//
// Every word is said through `journalWord` (journal.kin.*, words/words.json),
// every colour is a role of the look laid in the look's recipes. It reads
// nothing and registers nothing: kin-mount.ts hands it what to show.

import { CARD_CLASS, CARD_TURNED, cardSheet, leanCards, makeCard, type PageCard } from '../../decor/kit/parts/card/card.js'
import { makerBandStyle } from '../../decor/kit/parts/band/band.js'
import { handleTag, makeTag, setTagChosen, tagSheet, TAG_CLASS, TAG_WORDS_CLASS } from '../../decor/kit/parts/tag/tag-page.js'
import {
  EASE, MATERIAL_TINT, MOTION, RADIUS, SPACE, TYPE,
  easeCss, focusRing, fontOf, lookVar, rem, type LookToken, type TypeStyle,
} from '../../decor/look/journal-look.js'
import { BRASS_HEAD, FIBRE, PAPER_EDGE, lift, paper, printed, shade, woodGrain } from '../../decor/look/surfaces.js'
import { veil } from '../../decor/kit/parts/colour-mix.js'
import type { Suggestion } from '../../discovery/match.js'
import { choiceLabelKey } from '../choices/choice-list.js'
import { foldValue, isValueId } from '../../cigar/cigar-words.js'
import { ENTRY_CARD, entryBand, forTheEye, wallCountWords, wallList, type WallSay } from '../wall/wall-card.js'
import { journalWord } from '../words/journal-words.js'
import { FLAVOUR_WORD, flavourOf } from '../../wheel/flavor-data.js'
import { flavourTag } from '../../wheel/flavour-tag.js'
import { KIN_WORDS, type CigarPairings, type KinPairing, type Kindred } from './kin-read.js'

/** The board's class; its parts are named under it. */
export const KIN_CLASS = 'hc-journal-kin'
export const KIN_STYLE_ID = 'hc-journal-kin-style'

/** Where the board is opened: over the wall, or in the room. */
export type KinPlace = 'wall' | 'room'

/** A cigar as the board names it: the wall's group label for it. */
export interface KinCigarName {
  readonly label: string
  readonly folded?: boolean
}

/** What the board shows. */
export interface KinBoardState {
  readonly place: KinPlace
  /** Still reading the wall or its entries. */
  readonly loading: boolean
  /** The wall could not be read. */
  readonly failed?: boolean
  /** Your side says something a person could share. */
  readonly known: boolean
  /** The people dealt as cards: the first few, most alike first. */
  readonly kindred: readonly Kindred[]
  /** How many people share your smokes in all, dealt or not; `kindred.length` where not given. */
  readonly total?: number
  readonly pairings: readonly CigarPairings[]
  /** Each cigar's name, by its record's signature. */
  readonly cigars: ReadonlyMap<string, KinCigarName>
}

export interface KinBoardActions {
  /** Put the case away. */
  close(): void
  /** Read the wall again. */
  retry?(): void
  /** With one drink, the other cigars people smoked with it. */
  also?(cigar: string, stored: string): readonly Suggestion[]
}

export interface KinBoardHandle {
  readonly element: HTMLElement
  update(state: KinBoardState): void
  /** The cards on the board, by key: for a spec and a still. */
  readonly cards: ReadonlyMap<string, PageCard>
  dispose(): void
}

// ── words ───────────────────────────────────────────────────────────────────

/** A person's name in one line: their profile's, else what they typed (said as typed), else where they write. */
export function kinName(say: WallSay, kin: Pick<Kindred, 'writer' | 'hosts'>): string {
  const writer = kin.writer
  if (writer?.name) return writer.name
  if (writer?.typed) return say('journal.kin.person.typed', { name: writer.typed })
  const host = writer?.host || kin.hosts[0] || ''
  return writer?.domain ? host : say('journal.kin.person.someone', { host })
}

/** A cigar's name for the eye, '' when the wall gave it none. */
export function kinCigarWords(cigars: ReadonlyMap<string, KinCigarName>, cigar: string): string {
  const name = cigars.get(cigar)
  return name?.label ? forTheEye({ said: name.label, folded: name.folded === true }) : ''
}

/** An answer under a word, as the reader's language says it: a starter id by its catalog label, else as it was written. */
export function kinValueWords(say: WallSay, word: string, stored: string): string {
  if (foldValue(word) === foldValue(FLAVOUR_WORD)) return stored
  const id = foldValue(stored)
  if (isValueId(id)) {
    const key = choiceLabelKey(word, id)
    const said = key ? say(key) : ''
    if (said && said !== key) return said
    if (id === stored) return id.replace(/-/g, ' ')
  }
  return stored
}

/** How many shared things the face of a card names before it says how many more. */
export const KIN_FACE_THINGS = 3

/**
 * A name kept apart from the words round it (U+2068 ... U+2069), so a Latin
 * cigar name keeps its own order inside a right-to-left sentence.
 */
export const kinIsolate = (text: string): string => `\u2068${text}\u2069`

/**
 * What you share with a person, in a few words for the face of their card.
 * With more than a few, how many more is the list's last item, and the whole
 * is joined once by the wall's list (the reader's language's own): its one
 * 'and', or its 、 and ，, falls where that language puts it.
 */
export function kinShares(say: WallSay, kin: Kindred, cigars: ReadonlyMap<string, KinCigarName>, flavourLabel: (stored: string) => string): string {
  const things: string[] = []
  for (const cigar of kin.cigars) { const name = kinCigarWords(cigars, cigar); if (name) things.push(name) }
  for (const word of KIN_WORDS.kindred) {
    for (const stored of kin.because[word] ?? []) {
      things.push(foldValue(word) === foldValue(FLAVOUR_WORD) ? flavourLabel(stored) : kinValueWords(say, word, stored))
    }
  }
  const shown = things.slice(0, KIN_FACE_THINGS).map(kinIsolate)
  if (!shown.length) return ''
  const more = things.length - shown.length
  return wallList(more > 0 ? [...shown, say('journal.kin.person.others', { count: more })] : shown)
}

// ── the sheet ───────────────────────────────────────────────────────────────

const K = KIN_CLASS
const v = (token: LookToken): string => lookVar(token)
const ARRIVE = easeCss(EASE.arrive)
const WOOD = MATERIAL_TINT.wood
/** Small words on paper, a little heavier than the caption so they hold on the lining. */
const SMALL: TypeStyle = { ...TYPE.caption, weight: 500 }
/** What is written on a card's back: the hand, smaller. */
const BACK: TypeStyle = { ...TYPE.hand, size: 1, line: 1.45, tracking: 0.03 }
/** The lining: a sheet in the window's light, with its fibre. */
const LINING = `${FIBRE},${paper('sheet')}`
/** A brass head through a slip into the lining. */
const PIN = `content:'';position:absolute;top:${rem(SPACE.sm)};left:50%;width:${rem(0.625)};height:${rem(0.625)};margin-left:${rem(-0.3125)};`
  + `border-radius:${RADIUS.round};background-image:${BRASS_HEAD};box-shadow:${rem(0.0625)} ${rem(0.125)} ${rem(0.125)} ${shade(0.35)};`
/** How far apart the cards are dealt, in milliseconds. */
const DEAL_STEP = 70
/** How wide the case is on a wide page, in rem. */
const CASE_WIDE = 36

export const KIN_CSS = `
.${K}{position:absolute;inset:0;z-index:1;display:flex;justify-content:flex-end;align-items:stretch;box-sizing:border-box;background:${shade(0.16)};color:${v('inkPlain')};font:${fontOf('body')};}
/* In the room the case is one more thing on the desk: the veil only hushes the desk, it never greys its cream. */
.${K}[data-place="room"]{background:${shade(0.07)};}
.${K} *{box-sizing:border-box;}
.${K}-case{position:relative;display:flex;flex-direction:column;width:min(${rem(CASE_WIDE)},100%);max-height:100%;padding:${rem(SPACE.md)};
  border-start-start-radius:${RADIUS.floating};border-end-start-radius:${RADIUS.floating};
  background-color:${WOOD.honey};background-image:${woodGrain('drawer')};box-shadow:${lift('lifted')};animation:${K}-in ${MOTION.depth}ms ${ARRIVE} both;}
.${K}-case:dir(rtl){animation-name:${K}-in-rtl;}
.${K}-lining{position:relative;flex:1 1 auto;min-height:0;overflow:auto;padding:${rem(SPACE.lg)} ${rem(SPACE.lg)} ${rem(SPACE.xxl)};
  border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${LINING};box-shadow:${PAPER_EDGE},inset 0 ${rem(SPACE.xs)} ${rem(SPACE.sm)} ${veil(WOOD.walnut, 30)};}
.${K}-lining:focus-visible{${focusRing()};outline-offset:${rem(-SPACE.xs)};}
.${K}-head{display:flex;flex-wrap:nowrap;align-items:flex-start;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};margin:0 0 ${rem(SPACE.lg)};}
.${K}-heading{flex:1 1 auto;min-width:0;}
.${K}-title{margin:0;font:${fontOf('title')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${K}-lead{margin:${rem(SPACE.xs)} 0 0;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${K}-count{margin:${rem(SPACE.sm)} 0 0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${K}-count:empty{display:none;}
.${K}-close{flex:0 0 auto;margin-inline-start:auto;}
.${K}-hand{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(13rem,100%),1fr));align-items:start;gap:${rem(SPACE.md)} ${rem(SPACE.sm)};margin:0;padding:${rem(SPACE.xs)} 0 ${rem(SPACE.lg)};list-style:none;}
.${K}-hand:empty{display:none;}
.${K}-hand>li{position:relative;min-width:0;animation:${K}-deal ${MOTION.settle + MOTION.state}ms ${ARRIVE} both;animation-delay:calc(var(--hc-kin-at,0) * ${DEAL_STEP}ms);}
.${K}-hand>li>.${CARD_CLASS}-turn,.${K}-hand>li>.${CARD_CLASS}-turn .${CARD_CLASS}-front{width:100%;}
/* Front and back share one cell; a card turned over is as tall as its back, so nothing on it is cut, and the others keep their own height. */
.${K}-hand .${CARD_CLASS}-leaf{display:grid;}
.${K}-hand .${CARD_CLASS}-leaf>*{grid-area:1/1;}
.${K}-hand .${CARD_CLASS}-turn.${CARD_TURNED} .${CARD_CLASS}-back{position:relative;inset:auto;}
.${K}-person{--hc-lie-scale:0.6;display:flex;width:100%;min-height:6.5rem;align-content:flex-start;}
.${K}-person .${CARD_CLASS}-note{color:${v('inkPlain')};}
/* It says at rest that it turns, as the wall's cards do: a quiet line on the face, underlined on the back. */
.${K}-hint{display:block;flex-basis:100%;margin-top:${rem(SPACE.xs)};font:${fontOf(SMALL)};font-style:italic;color:${v('inkPlain')};}
.${K}-back-hint{display:block;align-self:flex-end;margin-top:auto;padding-top:${rem(SPACE.xs)};font:${fontOf(SMALL)};color:${v('inkPlain')};
  text-decoration:underline ${rem(SPACE.hair)} ${v('hairline')};text-underline-offset:${rem(0.25)};}
.${K}-back{overflow:auto;}
.${K}-back-title{display:block;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${K}-back-line{display:block;font:${fontOf(BACK)};letter-spacing:${rem(BACK.size * (BACK.tracking ?? 0))};color:${v('inkLoud')};overflow-wrap:anywhere;}
.${K}-back-small{display:block;font:${fontOf(SMALL)};color:${v('inkPlain')};overflow-wrap:anywhere;}
.${K}-tags{display:flex;flex-wrap:wrap;gap:${rem(SPACE.xs)} ${rem(SPACE.sm)};padding:${rem(SPACE.xs)} 0;}
.${K}-tags>.${TAG_CLASS}{min-height:${rem(2)};font:${fontOf('label')};}
.${K}-slip{position:relative;margin:${rem(SPACE.md)} 0 ${rem(SPACE.lg)};padding:${rem(SPACE.xl)} ${rem(SPACE.lg)} ${rem(SPACE.lg)};border-radius:${RADIUS.card};
  background-color:${v('plate')};background-image:${paper('card')};box-shadow:${PAPER_EDGE},${lift('rest')};transform:rotate(-0.6deg);}
.${K}-slip::before{${PIN}}
.${K}-slip-title{margin:0;font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};}
.${K}-slip-body{margin:${rem(SPACE.xs)} 0 0;font:${fontOf(SMALL)};color:${v('inkPlain')};}
.${K}-slip .${TAG_CLASS}{margin-top:${rem(SPACE.sm)};}
.${K}-pairings{margin:${rem(SPACE.lg)} 0 0;padding:${rem(SPACE.lg)} 0 0;box-shadow:inset 0 ${rem(SPACE.hair)} 0 ${v('hairline')};}
.${K}-pairings-title{margin:0;font:${fontOf('label')};letter-spacing:0.05rem;text-transform:uppercase;color:${v('inkPlain')};}
.${K}-pairings-lead{margin:${rem(SPACE.xs)} 0 ${rem(SPACE.md)};font:${fontOf(SMALL)};color:${v('inkPlain')};}
.${K}-cigar{margin:0 0 ${rem(SPACE.lg)};}
.${K}-cigar .${ENTRY_CARD}-group-name{margin:0;}
.${K}-cigar .${ENTRY_CARD}-group-name[data-folded]{text-transform:capitalize;}
.${K}-drinks{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};padding:${rem(SPACE.sm)} 0 0;}
.${K}-also{position:relative;margin:${rem(SPACE.sm)} 0 0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};border-radius:${RADIUS.card};background-color:${v('plate')};background-image:${paper('card')};
  box-shadow:${PAPER_EDGE},${printed(SPACE.xs)},${lift('rest')};animation:${K}-tuck ${MOTION.settle}ms ${ARRIVE} both;}
.${K}-also[hidden]{display:none;}
.${K}-also-title{margin:0;font:${fontOf(SMALL)};color:${v('inkPlain')};}
.${K}-also-list{margin:${rem(SPACE.xs)} 0 0;padding:0;list-style:none;font:${fontOf(BACK)};letter-spacing:${rem(BACK.size * (BACK.tracking ?? 0))};color:${v('inkLoud')};}
.${K}-also-list>li{overflow-wrap:anywhere;}
@keyframes ${K}-in{from{transform:translateX(104%);}to{transform:none;}}
@keyframes ${K}-in-rtl{from{transform:translateX(-104%);}to{transform:none;}}
@keyframes ${K}-deal{from{opacity:0;transform:translate(${rem(SPACE.xxl)},${rem(-SPACE.lg)}) rotate(7deg);}to{opacity:1;transform:none;}}
@keyframes ${K}-tuck{from{opacity:0;transform:translateY(${rem(-SPACE.md)});}to{opacity:1;transform:none;}}
@media (max-width:40rem){.${K}-case{width:100%;padding:${rem(SPACE.sm)};border-radius:0;}.${K}-lining{padding:${rem(SPACE.md)} ${rem(SPACE.md)} ${rem(SPACE.xxl)};}}
@media (prefers-reduced-motion:reduce){.${K}-case,.${K}-hand>li,.${K}-also{animation:none;}}
`

/** Give the document the board's sheets once: the card's, the tag's, the band's, then its own. */
function sheets(root: HTMLElement): void {
  cardSheet(root)
  tagSheet(root)
  if (root.querySelector(`#${KIN_STYLE_ID}`)) return
  const style = document.createElement('style')
  style.id = KIN_STYLE_ID
  style.textContent = `${makerBandStyle()}\n${KIN_CSS}`
  root.appendChild(style)
}

const make = <T extends keyof HTMLElementTagNameMap>(tag: T, className: string, text?: string): HTMLElementTagNameMap[T] => {
  const element = document.createElement(tag)
  element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

// ── the board ───────────────────────────────────────────────────────────────

/**
 * The board as an element. `update` draws it again from what it is handed;
 * `dispose` takes its listeners off. Escape turns a card back, then asks to
 * close; so does the close tag, and a press on the shade beside the case.
 */
export function kinBoard(actions: KinBoardActions, say: WallSay = journalWord): KinBoardHandle {
  const root = make('div', K)
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  sheets(root)
  const box = make('div', `${K}-case`)
  const lining = make('div', `${K}-lining`)
  lining.tabIndex = -1
  box.appendChild(lining)
  root.appendChild(box)

  const head = make('div', `${K}-head`)
  const heading = make('div', `${K}-heading`)
  const title = make('h2', `${K}-title`)
  title.id = `${K}-title`
  root.setAttribute('aria-labelledby', title.id)
  const lead = make('p', `${K}-lead`)
  const count = make('p', `${K}-count`)
  heading.append(title, lead, count)
  const close = makeTag(document, { words: say('journal.kin.close'), mark: 'eyelet' }, { as: 'button' })
  close.classList.add(`${K}-close`)
  close.addEventListener('click', () => actions.close())
  const offs: (() => void)[] = [handleTag(close)]
  head.append(heading, close)

  const hand = make('ul', `${K}-hand`)
  const note = make('div', `${K}-slip`)
  const pairings = make('section', `${K}-pairings`)
  lining.append(head, hand, note, pairings)
  offs.push(leanCards(hand))

  const cards = new Map<string, PageCard>()
  /** People already dealt: a redraw deals only someone not seen before. */
  const dealt = new Set<string>()
  /** The drink tucked open under each cigar, by cigar. */
  const open = new Map<string, string>()
  /** What the last drawing of the slip and the pairings handed out: let go at the next. */
  const drawn: (() => void)[] = []

  const turnAllBack = (except?: string): boolean => {
    let any = false
    for (const [key, card] of cards) if (key !== except && card.turned) { turnCard(card, false); any = true }
    return any
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    event.preventDefault()
    if (turnAllBack()) return
    actions.close()
  }
  root.addEventListener('keydown', onKey)
  const onShade = (event: MouseEvent): void => { if (event.target === root) actions.close() }
  root.addEventListener('click', onShade)

  const flavourLabelOf = (stored: string): string => flavourOf(stored).label

  /** The back of a person's card: everything you share with them. */
  const writeBack = (back: HTMLElement, kin: Kindred, cigars: ReadonlyMap<string, KinCigarName>): void => {
    back.replaceChildren()
    back.classList.add(`${K}-back`)
    back.append(make('span', `${K}-back-title`, say('journal.kin.person.shared')))
    for (const cigar of kin.cigars) {
      const name = kinCigarWords(cigars, cigar)
      if (name) {
        // A Latin name keeps its own order on a right-to-left back.
        const line = make('span', `${K}-back-line`)
        line.append(make('bdi', '', name))
        back.append(line)
      }
    }
    for (const word of KIN_WORDS.kindred) {
      const values = kin.because[word] ?? []
      if (!values.length) continue
      const tags = make('span', `${K}-tags`)
      for (const stored of values) {
        tags.append(foldValue(word) === foldValue(FLAVOUR_WORD)
          ? flavourTag(document, stored)
          : makeTag(document, { words: kinValueWords(say, word, stored), mark: 'hole' }, { as: 'span' }))
      }
      back.append(tags)
    }
    const smokes = wallCountWords(say, 'journal.kin.person.entries', kin.entries)
    if (smokes) back.append(make('span', `${K}-back-small`, smokes))
    if (kin.hosts.length) back.append(make('span', `${K}-back-small`, say('journal.kin.person.where', { hosts: wallList(kin.hosts.map(kinIsolate)) })))
    back.append(make('span', `${K}-back-hint`, say('journal.kin.person.turn-back')))
  }

  /** Turn a card, and say on its face whether it is turned. */
  const turnCard = (card: PageCard, over: boolean): void => {
    card.turn(over)
    card.face.setAttribute('aria-expanded', String(card.turned))
  }

  const drawHand = (now: KinBoardState): void => {
    const focusedKey = (document.activeElement as HTMLElement | null)?.closest?.('[data-kin]')?.getAttribute('data-kin') ?? ''
    const turned = [...cards].find(([, card]) => card.turned)?.[0] ?? ''
    cards.clear()
    hand.replaceChildren()
    let fresh = 0
    for (const kin of now.kindred) {
      const card = makeCard({
        title: kinName(say, kin),
        note: kinShares(say, kin, now.cigars, flavourLabelOf),
        back: true,
        size: 'small',
        lie: kin.key,
        className: `${K}-person`,
      })
      card.face.append(make('span', `${K}-hint`, say('journal.kin.person.turn')))
      card.face.setAttribute('aria-expanded', 'false')
      if (card.back) writeBack(card.back, kin, now.cigars)
      card.element.setAttribute('data-kin', kin.key)
      card.face.addEventListener('click', () => { turnAllBack(kin.key); turnCard(card, true) })
      card.back?.addEventListener('click', () => turnCard(card, false))
      const item = make('li', '')
      if (!dealt.has(kin.key)) { item.style.setProperty('--hc-kin-at', String(fresh++)); dealt.add(kin.key) } else item.style.animation = 'none'
      item.appendChild(card.element)
      hand.appendChild(item)
      cards.set(kin.key, card)
      if (kin.key === turned) turnCard(card, true)
    }
    if (focusedKey) {
      const card = cards.get(focusedKey)
      ;(card?.turned ? card.back : card?.face)?.focus({ preventScroll: true })
    }
  }

  const drawNote = (now: KinBoardState): void => {
    note.replaceChildren()
    const slip = (heading: string, body: string): void => {
      note.append(make('p', `${K}-slip-title`, heading), make('p', `${K}-slip-body`, body))
    }
    if (now.loading) slip(say('journal.kin.loading'), say('journal.kin.loading.body'))
    else if (now.failed) {
      slip(say('journal.kin.failed.title'), say('journal.kin.failed'))
      if (actions.retry) {
        const again = makeTag(document, { words: say('journal.kin.retry'), mark: 'eyelet' }, { as: 'button' })
        again.addEventListener('click', () => actions.retry?.())
        drawn.push(handleTag(again))
        note.append(again)
      }
    } else if (!now.known) slip(say('journal.kin.unknown.title'), say(now.place === 'room' ? 'journal.kin.unknown.room' : 'journal.kin.unknown.body'))
    else if (!now.kindred.length) slip(say('journal.kin.none.title'), say('journal.kin.none.body'))
    note.hidden = !note.childElementCount
  }

  const drawPairings = (now: KinBoardState): void => {
    pairings.replaceChildren()
    const shown = now.pairings.filter(one => one.pairings.length)
    if (now.loading || now.failed || (!shown.length && now.place === 'wall')) { pairings.hidden = true; return }
    pairings.hidden = false
    pairings.append(
      make('h3', `${K}-pairings-title`, say('journal.kin.pairings.title')),
      make('p', `${K}-pairings-lead`, say(now.place === 'room' ? 'journal.kin.pairings.lead.room' : 'journal.kin.pairings.lead.wall')),
    )
    if (!shown.length) {
      pairings.append(make('p', `${K}-slip-body`, say('journal.kin.pairings.none')))
      return
    }
    for (const one of shown) {
      const row = make('div', `${K}-cigar`)
      const name = now.cigars.get(one.cigar)
      const band = entryBand(say, { cigar: one.cigar, label: name?.label ?? '', ...(name?.folded ? { folded: true as const } : {}) },
        wallCountWords(say, 'journal.kin.pairing.people', one.people), 'header', `${K}-band`)
      const drinks = make('div', `${K}-drinks`)
      const also = make('div', `${K}-also`)
      also.hidden = true
      also.setAttribute('aria-live', 'polite')
      const tags = new Map<string, HTMLElement>()
      const show = (pairing: KinPairing | null): void => {
        for (const [key, tag] of tags) {
          setTagChosen(tag, key === pairing?.key)
          tag.setAttribute('aria-expanded', String(key === pairing?.key))
        }
        if (!pairing) { open.delete(one.cigar); also.hidden = true; also.replaceChildren(); return }
        open.set(one.cigar, pairing.key)
        const drink = kinValueWords(say, KIN_WORDS.pairing, pairing.stored)
        const others = (actions.also?.(one.cigar, pairing.stored) ?? []).map(suggestion => kinCigarWords(now.cigars, suggestion.cigar)).filter(Boolean)
        also.replaceChildren()
        if (others.length) {
          const list = make('ul', `${K}-also-list`)
          for (const other of others) list.append(make('li', '', other))
          also.append(make('p', `${K}-also-title`, say('journal.kin.pairing.also', { drink })), list)
        } else also.append(make('p', `${K}-also-title`, say('journal.kin.pairing.also.none', { drink })))
        also.hidden = false
      }
      for (const pairing of one.pairings) {
        const tag = makeTag(document, {
          words: kinValueWords(say, KIN_WORDS.pairing, pairing.stored),
          note: wallCountWords(say, 'journal.kin.pairing.people', pairing.people),
          mark: 'eyelet',
        }, { as: 'button' })
        tag.dataset['pairing'] = pairing.key
        tag.setAttribute('aria-expanded', 'false')
        tag.addEventListener('click', () => show(open.get(one.cigar) === pairing.key ? null : pairing))
        drawn.push(handleTag(tag))
        tags.set(pairing.key, tag)
        drinks.append(tag)
      }
      row.append(band, drinks, also)
      pairings.append(row)
      const was = open.get(one.cigar)
      const again = was ? one.pairings.find(pairing => pairing.key === was) : undefined
      if (again) show(again)
      else open.delete(one.cigar)
    }
  }

  const update = (now: KinBoardState): void => {
    for (const off of drawn.splice(0)) { try { off() } catch { /* already gone */ } }
    title.textContent = say('journal.kin.title')
    root.dataset['place'] = now.place
    lead.textContent = say(now.place === 'room' ? 'journal.kin.lead.room' : 'journal.kin.lead.wall')
    const total = Number.isSafeInteger(now.total) && (now.total as number) >= now.kindred.length ? now.total as number : now.kindred.length
    count.textContent = now.loading || now.failed ? '' : wallCountWords(say, now.place === 'room' ? 'journal.kin.count.room' : 'journal.kin.count', total)
    const closeWords = close.querySelector<HTMLElement>(`.${TAG_WORDS_CLASS}`)
    if (closeWords) closeWords.textContent = say('journal.kin.close')
    drawHand(now)
    drawNote(now)
    drawPairings(now)
    if (!root.contains(document.activeElement)) lining.focus({ preventScroll: true })
  }

  return {
    element: root,
    update,
    get cards() { return cards },
    dispose: () => {
      for (const off of offs.splice(0)) { try { off() } catch { /* already gone */ } }
      root.removeEventListener('keydown', onKey)
      root.removeEventListener('click', onShade)
      for (const off of drawn.splice(0)) { try { off() } catch { /* already gone */ } }
    },
  }
}

// ── the way in ──────────────────────────────────────────────────────────────

/**
 * The way in, for a surface that offers your kind (the wall's head, the
 * room's pile): the kit's paper tag on a brass eyelet, "Your kind", pressed as
 * a whole. Its surface gives it the tag's sheet (`tagSheet`) and decides what
 * a press does (kin-mount.ts `askKin`). Answers the tag and how to let it go.
 */
export function kinOpener(press: (from: HTMLElement) => void, say: WallSay = journalWord): { readonly element: HTMLElement; dispose(): void } {
  const element = makeTag(document, { words: say('journal.kin.open'), mark: 'eyelet' }, { as: 'button' })
  element.classList.add(`${K}-opener`)
  const onPress = (): void => press(element)
  element.addEventListener('click', onPress)
  const still = handleTag(element)
  return { element, dispose: () => { element.removeEventListener('click', onPress); still() } }
}
