// revolucionstyle.com/decor/scene/pages/screen/screen-parts.ts
//
// THE PARTS OF THE JOURNAL SCREEN, AS THEY ARE SET (journal-screen.md
// sections 1, 5 and 6). Each function here makes one part from what is told
// (screen-told.ts) and nothing else: the name and when, the answers as
// lines, the marks, a third's block, the person's own words, what the end
// offers, and the one told thing that stands under the cigar when the
// viewport is opened to the whole surface.
//
//   A LINE is a title at the left in its word's ink and the answers after it
//   on the same line, in the hand (D-53). The whole line is the press.
//
//   EVERY THING A THIRD TELLS IS A LINE TOO: its heading, what it tasted of,
//   and each of its answers can be highlighted by itself.
//
//   A PART IS MADE ONCE FOR WHAT IT SAYS (`sig`). Told again unchanged, the
//   very node stays where it is, with whatever stands under it and the focus
//   it holds; only what changed is made again (journal-screen.ts `draw`).
//
//   A PICTURE'S PLACE is made empty and keeps its room; what fills it comes
//   later, from whoever was asked (journal-screen.ts).
//
//   WORDS TAKE THEIR OWN DIRECTION, paragraph by paragraph.
//
// Framework-free DOM. Nothing here listens or measures.

import { titleSlot } from './screen-look.js'
import { SCREEN_CLASS as C } from './screen-sheet.js'
import type { ReadStep, ScreenMarks, ScreenTold, ToldRow } from './screen-told.js'
import { blockIsPoint, thirdRowKey, type ThirdBlock, type ThirdRow } from './screen-thirds.js'
import { pointHeading, screenWord, thirdSaid } from './screen-words.js'

/** A block's heading: a third's as the screen says a third, any other point's as its heading says (screen-words.ts `pointHeading`). */
export const blockSaid = (block: ThirdBlock): string => (blockIsPoint(block) ? pointHeading({ id: block.third, said: block.said }) : thirdSaid(block.third))

export const part = (tag: string, name: string, attributes: Readonly<Record<string, string>> = {}): HTMLElement => {
  const node = document.createElement(tag)
  node.className = `${C}-${name}`
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  return node
}

const said = (tag: string, name: string, text: string, attributes: Readonly<Record<string, string>> = {}): HTMLElement => {
  const node = part(tag, name, attributes)
  node.textContent = text
  return node
}

/** A step as it is drawn on the page: what is pressed, and what stands under it. */
export interface DrawnStep {
  readonly key: string
  /** The whole of it: what is marked, and what is kept in sight. */
  readonly node: HTMLElement
  /** What takes the press and the focus. */
  readonly say: HTMLElement
  /** Where its rulers go while it is highlighted; null for a step that has none. */
  readonly under: HTMLElement | null
  readonly row: ToldRow | null
  /** What it says, as one string: the same again is the same node. */
  readonly sig: string
  /** What the viewport says it shows: in full, and where there is less room. */
  readonly called: string
  readonly short: string
}

/** A picture's place, and what it is the picture of. */
export interface PicturePlace {
  readonly id: string
  readonly answer: string
  readonly name: string
  readonly third: string | null
  readonly node: HTMLElement
}

/** What keeps the places from one drawing to the next: a place is made once for what it shows. */
export type PlaceKeeper = (answer: string, name: string, third: string | null) => PicturePlace

/** The name and when. With no name the date stands alone; nothing is written for having none. */
export function drawHead(told: ScreenTold, notice: string): HTMLElement {
  const head = part('header', 'head')
  if (told.name) head.append(said('h1', 'name', told.name, { dir: 'auto' }))
  else head.setAttribute('data-nameless', '')
  const when = [told.date, told.by].filter(Boolean).join(' \u00b7 ')
  if (when) head.append(said('p', 'date', when))
  if (notice) head.append(said('p', 'notice', notice))
  return head
}

const dots = (mark: number, of: number, label: string): HTMLElement => {
  const row = part('span', 'dots', { role: 'img', 'aria-label': label })
  for (let at = 1; at <= of; at++) {
    const dot = document.createElement('i')
    if (at <= mark) dot.setAttribute('data-on', '')
    row.append(dot)
  }
  return row
}

const marksSet = (marks: ScreenMarks): HTMLElement => {
  const set = part('span', 'marks')
  for (const row of marks.rows) {
    const one = part('span', 'mark')
    one.append(said('span', 'mark-word', row.called), dots(row.mark, marks.of, row.said ?? `${row.mark}/${marks.of}`))
    set.append(one)
  }
  return set
}

const titled = (title: string): HTMLElement => said('b', 'title', title, { 'data-ink': String(titleSlot(title)) })

/** A title and its answers, as one run. */
const run = (title: string, answers: readonly string[]): HTMLElement => {
  const line = part('span', 'run'), ink = part('span', 'ink')
  if (title) ink.append(titled(title), ' ')
  ink.append(said('i', 'answers', answers.join(', '), { dir: 'auto' }))
  line.append(ink)
  return line
}

/** What a line of the whole smoke says, as one string. */
export const lineSig = (told: ScreenTold, row: ToldRow): string =>
  JSON.stringify([row.kind, row.title, row.answers, row.kind === 'marks' ? told.marks : null, !!row.step.press])

/** One of the whole smoke's answers, as a line. */
export function drawLine(told: ScreenTold, row: ToldRow): DrawnStep {
  const node = part('li', 'line', { 'data-key': row.key, 'data-kind': row.kind })
  const say = part('button', 'say', { type: 'button', ...(row.step.press ? { 'aria-haspopup': 'dialog' } : {}) })
  say.tabIndex = -1
  if (row.kind === 'marks' && told.marks) say.append(marksSet(told.marks))
  else say.append(run(row.title, row.answers))
  const under = part('div', 'under')
  under.hidden = true
  node.append(say, under)
  return { key: row.key, node, say, under, row, sig: lineSig(told, row), called: row.title, short: row.title }
}

/** Told in thirds, the whole smoke's lines are headed as the whole smoke's. */
export const drawWholeHead = (): HTMLElement => said('li', 'whole', screenWord('whole'))

/** What the heading line says with a place of the smoke in view, or at rest on an entry that has a timeline. */
export interface HereSaid {
  /** The heading of the point in view, or the place as it is said where none is; at rest, the whole smoke. */
  readonly heading: string
  /** The comment of the point in view, whole; at rest, the entry's opening words. '' where there are none. */
  readonly comment: string
  /** The block the comment is read in full in. */
  readonly block: string | null
  /** The slot under the heading is kept though nothing stands in it here: so nothing under the line moves from place to place. */
  readonly room: boolean
  /** The entry is being written: a comment can be written at this place. */
  readonly writes: boolean
  /** No place is in view: the whole smoke, in the same block a place has, so nothing under it moves when one is. */
  readonly rest?: boolean
}

/** What the heading line was made from, as one string. */
export const hereSig = (here: HereSaid | null): string => (here ? JSON.stringify(here) : '')

/**
 * The heading line over the whole smoke's lines. On an entry with no
 * timeline it says the whole smoke, as it always did. On one that has a
 * timeline it is ONE BLOCK OF ONE HEIGHT at rest and at every place: the
 * heading (the whole smoke; a point's heading with the way back to the whole
 * smoke), and under it one slot that holds the first words of the comment in
 * the hand (a press on them brings the whole of it into sight), or, with no
 * comment here on the entry being written, the press that writes one, or
 * nothing. The same node is kept; only what stands in it changes.
 */
export function setHere(line: HTMLElement, here: HereSaid | null): void {
  line.toggleAttribute('data-at', !!here && !here.rest)
  line.toggleAttribute('data-rest', !!here?.rest)
  if (!here) {
    line.replaceChildren(screenWord('whole'))
    return
  }
  const head = part('span', 'here-head')
  head.append(said('b', 'here-said', here.heading, { dir: 'auto' }))
  if (!here.rest) head.append(said('button', 'here-rest', screenWord('whole'), { type: 'button' }))
  const within: HTMLElement[] = [head]
  if (here.comment) {
    // Its first words; the whole of it is what the press is called, and one press away.
    const more = part('button', 'here-more', { type: 'button', 'aria-label': here.comment, ...(here.block ? { 'data-to': here.block } : {}) })
    more.append(said('span', 'here-text', here.comment, { dir: 'auto' }))
    within.push(more)
  } else if (here.writes) within.push(said('button', 'here-add', screenWord('pointAdd'), { type: 'button' }))
  else if (here.room) within.push(part('span', 'here-more', { 'aria-hidden': 'true' }))
  line.replaceChildren(...within)
}

/**
 * The comment's first words end at a whole word: where all of it does not
 * fit the lines it has, as many whole words as do, and "…". Measured, so it
 * is asked again when the line is another width. Words with no room between
 * them (a language written without spaces) are left to the style to end.
 */
export function fitHere(line: HTMLElement, comment: string): void {
  const text = line.querySelector<HTMLElement>(`.${C}-here-text`)
  if (!text || !comment) return
  text.textContent = comment
  const style = getComputedStyle(text)
  const most = (Number(style.getPropertyValue('--hcs-preview')) || 2) * parseFloat(style.lineHeight)
  if (!(most > 0)) return
  // Measured as it would lie with nothing ending it: the style's own ending hides how tall the words are.
  text.setAttribute('data-fit', '')
  const fits = (): boolean => text.getBoundingClientRect().height <= most + 1
  try {
    if (fits()) return
    const words = comment.split(/\s+/)
    const cut = (count: number): string => `${words.slice(0, count).join(' ')}\u2026`
    let low = 1, high = words.length - 1, best = 0
    while (low <= high) {
      const middle = (low + high) >> 1
      text.textContent = cut(middle)
      if (fits()) { best = middle; low = middle + 1 } else high = middle - 1
    }
    text.textContent = best ? cut(best) : comment
  } finally { text.removeAttribute('data-fit') }
}

const sigOf = (answers: readonly string[]): string => JSON.stringify(answers)
const runsOf = (one: DrawnStep): HTMLElement[] => [...one.say.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains(`${C}-run`))

/**
 * A line is given every way it is answered along the smoke (`lists`), each a
 * run of its own lying where its own answer lies, out of sight: the line is
 * then as tall as its tallest answer whatever place is in view, so nothing
 * under it moves when the place does. The same ways again change nothing.
 */
export function setAlts(one: DrawnStep, lists: readonly (readonly string[])[]): void {
  const row = one.row
  if (!row || row.kind !== 'thing') return
  const own = sigOf(row.answers)
  const want = [...new Set(lists.map(sigOf))].filter(sig => sig !== own)
  const have = runsOf(one).filter(alt => alt.hasAttribute('data-alt'))
  if (have.length === want.length && have.every((alt, at) => alt.getAttribute('data-alt') === want[at])) return
  for (const alt of have) alt.remove()
  for (const sig of want) {
    const alt = run(row.title, JSON.parse(sig) as string[])
    alt.setAttribute('data-alt', sig)
    alt.setAttribute('aria-hidden', 'true')
    one.say.append(alt)
  }
  one.node.toggleAttribute('data-alts', want.length > 0)
}

/** The answer a line shows: one of the ways it is answered along the smoke, or its own (null). */
export function showAlt(one: DrawnStep, answers: readonly string[] | null): void {
  const row = one.row
  if (!row || row.kind !== 'thing') return
  const sig = answers === null || sigOf(answers) === sigOf(row.answers) ? null : sigOf(answers)
  const runs = runsOf(one)
  if (sig !== null && !runs.some(alt => alt.getAttribute('data-alt') === sig)) {
    setAlts(one, [...runs.flatMap(alt => (alt.hasAttribute('data-alt') ? [JSON.parse(alt.getAttribute('data-alt')!) as string[]] : [])), answers!])
    return showAlt(one, answers)
  }
  for (const alt of runs) {
    const mine = alt.hasAttribute('data-alt')
    const on = mine ? alt.getAttribute('data-alt') === sig : sig === null
    if (mine) alt.toggleAttribute('data-on', on)
    else alt.toggleAttribute('data-off', !on)
    if (on) alt.removeAttribute('aria-hidden')
    else alt.setAttribute('aria-hidden', 'true')
  }
}

/** The places of the whole smoke's pictured answers, together: by the whole cigar. */
export function drawTastes(told: ScreenTold, places: PlaceKeeper): HTMLElement {
  const zone = part('div', 'tastes', { 'aria-hidden': 'true' })
  const all = told.thirds.length ? [] : told.rows.filter(row => row.pictured).flatMap(row => row.answers.map(answer => places(answer, row.name, null)))
  zone.setAttribute('data-n', String(all.length))
  zone.append(...all.map(place => place.node))
  if (!all.length) zone.hidden = true
  return zone
}

const pen = (thick: number | null, name: string): HTMLElement => {
  const step = part('i', name)
  if (thick === null) step.style.visibility = 'hidden'
  else step.style.setProperty('--hcs-thick', `${thick}px`)
  return step
}

/** Side by side, one strength stroke runs along the three thirds. */
export function drawStroke(stroke: readonly (number | null)[]): HTMLElement {
  const node = part('div', 'stroke', { 'aria-hidden': 'true' })
  node.append(...stroke.map(thick => pen(thick, 'stroke-step')))
  return node
}

/** A third as it is drawn: its block, and every line in it that can be highlighted, its heading first. */
export interface DrawnThird {
  readonly key: string
  readonly sig: string
  readonly node: HTMLElement
  readonly steps: DrawnStep[]
}

/** What a third says, as one string. */
export const thirdSig = (told: ScreenTold, block: ThirdBlock): string =>
  JSON.stringify([block, told.stroke ? told.stroke[block.slot] ?? null : 'none'])

/** A line inside a third: what is pressed is the whole of it. */
const thirdLine = (tag: string, name: string, block: ThirdBlock, row: ThirdRow, steps: DrawnStep[], sig: string): HTMLElement => {
  const key = thirdRowKey(block, row)
  const node = part(tag, name, { 'data-key': key })
  const say = part('button', 'say', { type: 'button' })
  say.tabIndex = -1
  say.append(run(row.pictured ? '' : row.title, row.answers))
  node.append(say)
  steps.push({ key, node, say, under: null, row: null, sig, called: [blockSaid(block), row.title].filter(Boolean).join(' \u00b7 '), short: row.title || blockSaid(block) })
  return node
}

/** One third told, as a block: its heading, its own step of the strength stroke, what it tasted of, its answers, its words. */
export function drawThird(told: ScreenTold, block: ThirdBlock, places: PlaceKeeper, clip: (id: string, third: string | null) => HTMLElement): DrawnThird {
  const sig = thirdSig(told, block)
  const point = blockIsPoint(block)
  const node = part('section', 'third', { 'data-key': block.key, ...(point ? { 'data-point': '' } : { 'data-slot': String(block.slot) }) })
  node.style.setProperty('--hcs-slot', String(block.slot))
  const heading = part('h2', 'third-title')
  const say = part('button', 'say', { type: 'button' })
  say.tabIndex = -1
  const line = part('span', 'run'), ink = part('span', 'ink')
  ink.append(said('span', 'third-head', blockSaid(block)))
  line.append(ink)
  say.append(line)
  heading.append(say)
  node.append(heading)
  const steps: DrawnStep[] = [{ key: block.key, node, say, under: null, row: null, sig, called: blockSaid(block), short: blockSaid(block) }]
  // One under the other, each has its own step of the stroke, beside its own part of the length.
  if (!point && told.stroke && told.stroke[block.slot] !== null) node.append(pen(told.stroke[block.slot]!, 'third-stroke'))
  for (const row of block.rows.filter(one => one.pictured)) {
    const tastes = part('div', 'third-tastes', { 'aria-hidden': 'true' })
    tastes.append(...row.answers.map(answer => places(answer, row.name, block.third).node))
    node.append(tastes, thirdLine('p', 'tasted', block, row, steps, sig))
  }
  const plain = block.rows.filter(row => !row.pictured)
  if (plain.length) {
    const rows = part('ul', 'third-rows')
    rows.append(...plain.map(row => thirdLine('li', 'third-row', block, row, steps, sig)))
    node.append(rows)
  }
  if (block.words.length) node.append(drawProse(block.words))
  if (block.clips.length) node.append(drawClips(block.clips, block.third, clip))
  return { key: block.key, sig, node, steps }
}

const thirdRows = (block: ThirdBlock): HTMLElement | null => {
  const plain = block.rows.filter(row => !row.pictured)
  if (!plain.length) return null
  const rows = part('ul', 'third-rows')
  for (const row of plain) {
    const one = document.createElement('li')
    one.append(titled(row.title), ' ', said('i', 'answers', row.answers.join(', '), { dir: 'auto' }))
    rows.append(one)
  }
  return rows
}

/** The person's own words, a paragraph each, every letter kept. */
export function drawProse(words: readonly string[]): HTMLElement {
  const prose = part('div', 'prose')
  prose.append(...words.map(text => said('p', 'said', text, { dir: 'auto' })))
  return prose
}

export function drawClips(clips: readonly string[], third: string | null, clip: (id: string, third: string | null) => HTMLElement): HTMLElement {
  const set = part('div', 'clips')
  set.append(...clips.map(id => clip(id, third)))
  return set
}

/** The photographs: one at full measure, more in rows of two. */
export function drawPhotos(pictures: readonly string[], photo: (id: string) => HTMLElement): HTMLElement {
  const set = part('div', 'photos', { 'data-n': String(pictures.length) })
  if (pictures.length % 2) set.setAttribute('data-odd', '')
  set.append(...pictures.map(photo))
  return set
}

/** What the end offers, each a press that says its act. */
export function drawEnding(told: ScreenTold, primary: readonly string[], say: (act: string) => string): HTMLElement[] {
  return told.endings.map(act => {
    const one = said('button', 'act', say(act), { type: 'button', 'data-act': act })
    if (primary.includes(act)) one.setAttribute('data-primary', '')
    return one
  })
}

/**
 * A part's children are made to be exactly these, in this order, moving as
 * little as can be: what is already in its place is not touched, so it keeps
 * its focus and whatever scrolls in it.
 */
export function setChildren(into: HTMLElement, wanted: readonly HTMLElement[]): void {
  const keep = new Set<Element>(wanted)
  for (const one of [...into.children]) if (!keep.has(one)) one.remove()
  wanted.forEach((one, at) => { if (into.children[at] !== one) into.insertBefore(one, into.children[at] ?? null) })
}

/** One told thing as it stands under the cigar, large, and where its pictures go. */
export interface DrawnOne {
  readonly nodes: HTMLElement[]
  /** Where each of its answers' pictures stands, by the place's id. */
  readonly spots: ReadonlyMap<string, HTMLElement>
  /** Where its rulers go, on the entry being written. */
  readonly under: HTMLElement | null
}

/**
 * One step, as the opened viewport shows it beneath the cigar: the entry's
 * name for the whole of it, a title and its answers for a thing told, a
 * third's own answers and words, the person's words.
 */
export function drawOne(told: ScreenTold, step: ReadStep, placeId: (answer: string, name: string, third: string | null) => string): DrawnOne {
  const spots = new Map<string, HTMLElement>()
  // A thing's pictures lie in a row, and what they are of is said in one line under them: as on the page, no picture carries a caption a long name could push into its neighbour.
  const pictures = (answers: readonly string[], name: string, third: string | null): HTMLElement[] => {
    const set = part('div', 'one-tastes', { 'aria-hidden': 'true' })
    for (const answer of answers) {
      const spot = part('span', 'one-spot')
      spots.set(placeId(answer, name, third), spot)
      set.append(spot)
    }
    return [set, said('p', 'one-answers', answers.join(', '), { dir: 'auto' })]
  }
  if (step.kind === 'whole') {
    const nodes: HTMLElement[] = []
    if (told.name) nodes.push(said('h2', 'one-name', told.name, { dir: 'auto' }))
    const when = [told.date, told.by].filter(Boolean).join(' \u00b7 ')
    if (when) nodes.push(said('p', 'one-date', when))
    if (told.notice) nodes.push(said('p', 'notice', screenWord(told.notice)))
    return { nodes, spots, under: null }
  }
  if (step.kind === 'words') return { nodes: told.words.length ? [drawProse(told.words)] : [], spots, under: null }
  if (step.kind === 'third') {
    const block = told.thirds.find(one => one.key === step.key)
    if (!block) return { nodes: [], spots, under: null }
    const nodes: HTMLElement[] = [said('h2', 'one-title', blockSaid(block))]
    const pictured = block.rows.filter(row => row.pictured)
    for (const row of pictured) nodes.push(...pictures(row.answers, row.name, block.third))
    const rows = thirdRows(block)
    if (rows) nodes.push(rows)
    if (block.words.length) nodes.push(drawProse(block.words))
    return { nodes, spots, under: null }
  }
  const row = told.rows.find(one => one.key === step.key)
  if (!row) return { nodes: [], spots, under: null }
  if (row.kind === 'marks' && told.marks) return { nodes: [marksSet(told.marks)], spots, under: null }
  const nodes: HTMLElement[] = [said('h2', 'one-title', row.title, { 'data-ink': String(titleSlot(row.title)) })]
  if (row.pictured) nodes.push(...pictures(row.answers, row.name, null))
  else nodes.push(said('p', 'one-answers', row.answers.join(', '), { dir: 'auto' }))
  const under = part('div', 'under')
  nodes.push(under)
  return { nodes, spots, under }
}
