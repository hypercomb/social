// revolucionstyle.com/decor/scene/seams/chrome.ts
//
// SEAM (CT11): the frame, and what the scene says when it cannot be shown.
// Owner once its stage starts: W1-05.
//
// The frame in daylight (scene/chrome/): a pale warm surface between the
// rails, the room's light washed across it; the journal's header, and under
// it the scene. THE PAGE IS BARE ON PURPOSE (jwize, 2026-12-05): no hint
// line, no panel. What a press does is found by pressing. The header lies
// BEHIND the scene (the canvas is clear where nothing is drawn), so the smoke
// crosses in front of the words and the two read as one picture.
//
// While the scene is being set out the frame says so (after a moment, so a
// quick scene never flashes it), with the way out already on the surface
// when the scene hands it one: a slow or stuck load is never a dead end. It
// can also show, on the surface, that the journal's parts have not loaded
// here, or that the scene could not be drawn: each with what is missing, the
// words that try again and the way back (`state`).
//
// ONE HEADER (W2-CT; plan 7.7). Where the room paints a header of its own (an
// artifact in the `header` role, painted into the 3D pass so the smoke
// crosses it), the page's heading is not shown beside it: it keeps its
// place and its size, so the layout still measures the header by it
// (seams/layout.ts), but it is clipped out of sight and out of the reading
// order, and the painted header's own words are mirrored in the page for
// assistive tools (artifacts/header/header-mirror.ts), again whenever the
// language changes. The painted header is handed the tile's title; an
// entry's always with its day on the header's own line, and where its title
// is the one it was made with (the cigar and the day), the cigar alone, so
// the day is never said twice. A title handed in one language and missing in
// the next is taken back: the header says its own name in that one. Only
// where nothing paints a header is the page's heading seen.
//
// A TILE IS NAMED IN WORDS. A tile is headed by its title in the hive's
// language. An entry with none there (`2026-12-11-ac8483`, a name made to be
// an address, journal/entry/entry-name.ts) is headed by what its name holds:
// the cigar, and the day as the hive's language writes it, never the suffix.
// Any other tile with no title is read from its name.

import { I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { activeTitleLocale, titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { mirrorHeader, unmirrorHeader } from '../../artifacts/header/header-mirror.js'
import type { DecorProps } from '../../kit/decor.js'
import { LOOK, type Look } from '../../look/journal-look.js'
import { JOURNAL_FRAME_ID, chromeSheet, paintFrame } from '../chrome/chrome-sheet.js'
import { OPEN_JOURNAL_COMMAND, backMark, closeMark, showState, type SceneState } from '../chrome/chrome-states.js'
import { chromeWord } from '../chrome/chrome-words.js'
import { sceneService, sceneSheet } from '../scene-host.js'
import { stageOn, type StageSpeaking } from '../../stage/stage-on.js'

/** Why there is no scene: nothing to draw (none of the journal's parts has
 *  loaded here: the registry knows no word the view declares, and the tile
 *  asks for none it knows), no way to draw it here, or no WebGL. */
export type SceneEmpty = 'nothing' | 'renderer' | 'webgl'

/** The way out the frame offers: a press runs it. Where it steps one level
 *  up rather than out (the stamp's level back to its entry, W3-12 owed 1),
 *  `to` names the level it steps to, and the button says so ("Back to the
 *  entry", an arrow) instead of "Leave the journal" (a cross). */
export interface SceneWayOut {
  (): void
  readonly to?: readonly string[] | null
}

export interface SceneChrome {
  /** The surface the stage draws into: the whole viewport between the rails,
   *  in the look given (daylight when none is), behind a transparent canvas.
   *  It says it is loading until `dress` is called. Given the way out, it
   *  shows it at once, so the participant can leave while it loads. */
  frame(look?: Look, leave?: SceneWayOut): HTMLElement
  /** The page's own words on the surface: the journal's header above the
   *  scene, and a way out. The header is the tile's title, or its name in
   *  words; standing nowhere, it is the view's. Where the stage standing on
   *  the surface (`stage`, else the one `stage/stage-on.ts` knows) paints a
   *  header, that header is handed the tile's title and the page's heading
   *  only keeps its place (see the head of this file). Whatever state was
   *  shown goes; a way out `frame` already showed is kept, and leaves by the
   *  `leave` given here. With no `leave` there is no way out on the surface
   *  (the root of a published door offers none: `sceneLifecycle.closable()`). */
  dress(host: HTMLElement, at: readonly string[], leave?: SceneWayOut, stage?: StageSpeaking | null): void
  /** The header `dress` put on the surface. */
  header(host: HTMLElement): HTMLElement | null
  /** What is said on going back to the hexagons with no scene: what happened
   *  and the words to type next. */
  empty(why: SceneEmpty): string
  /** Show a designed state on the surface (loading, nothing to show, could
   *  not be drawn), in place of any shown before; null takes it away. */
  state(host: HTMLElement, state: SceneState | null): void
}

/** The way out's class: one on the surface, from `frame` or `dress`. */
const CLOSE_CLASS = 'hc-journal-scene-close'

export const sceneChrome: SceneChrome = {
  frame(look = LOOK, leave) {
    const host = document.createElement('div')
    host.id = JOURNAL_FRAME_ID
    host.setAttribute('data-consumes-wheel', '')
    paintFrame(host, look)
    sceneSheet(host, 'chrome', chromeSheet(look))
    showState(host, { kind: 'loading' })
    if (leave) host.appendChild(wayOut(leave))
    document.body.appendChild(host)
    return host
  },

  dress(host, at, leave, stage) {
    showState(host, null)

    const name = headedBy(at)
    const header = document.createElement('h1')
    header.className = 'hc-journal-scene-header'
    header.textContent = headingFor(name)

    const shown = host.querySelector<HTMLButtonElement>(`:scope > .${CLOSE_CLASS}`)
    if (!leave) {
      shown?.remove()
      host.append(header)
    } else if (shown) {
      const fresh = wayOut(leave)
      shown.replaceWith(fresh)
      host.insertBefore(header, fresh)
    } else host.append(header, wayOut(leave))

    speak(host, header, name, stage === undefined ? stageOn(host) : stage)
  },

  header: host => host.querySelector<HTMLElement>('.hc-journal-scene-header'),

  empty: why => why === 'nothing'
    ? chromeWord('journal.chrome.empty.said', { command: OPEN_JOURNAL_COMMAND })
    : why === 'renderer'
      ? chromeWord('journal.chrome.renderer.said', { command: OPEN_JOURNAL_COMMAND })
      : chromeWord('journal.chrome.webgl.said'),

  state: (host, state) => { showState(host, state) },
}


/** The way out: a round button in the corner, its mark drawn and its words
 *  its label. Where it steps one level up, it says where to, with an arrow:
 *  every label it wears is what a press does. */
function wayOut(leave: SceneWayOut): HTMLButtonElement {
  const close = document.createElement('button')
  close.type = 'button'
  close.className = CLOSE_CLASS
  const to = leave.to
  close.title = to ? chromeWord('journal.chrome.up', { place: headingFor(to.at(-1) ?? '') }) : chromeWord('journal.chrome.leave')
  close.setAttribute('aria-label', close.title)
  close.appendChild(to ? backMark() : closeMark())
  close.onclick = () => leave()
  return close
}

// ── what the tile is called ─────────────────────────────────────────────

/** What an entry's name holds (journal/entry/entry-name.ts: the cigar's
 *  slug where one was chosen, the day, a suffix): the cigar in words, and
 *  the day at noon where the writer is, in whole seconds. Null for a name
 *  that is not an entry's. */
function entryNamed(name: string): { readonly cigar: string; readonly when: number } | null {
  const parts = /^(?:(.+)-)?(\d{4})-(\d{2})-(\d{2})-[0-9a-f]{6}$/.exec(name)
  if (!parts) return null
  const [year, month, day] = [Number(parts[2]), Number(parts[3]), Number(parts[4])]
  const noon = new Date(year, month - 1, day, 12)
  if (noon.getFullYear() !== year || noon.getMonth() !== month - 1 || noon.getDate() !== day) return null
  return { cigar: (parts[1] ?? '').replace(/-+/g, ' ').trim(), when: Math.floor(noon.getTime() / 1000) }
}

/** An entry named in words, in a language: the cigar and the day, joined as
 *  that language joins two things (as entry-create.ts titles an entry), by
 *  the platform's own formats, so the words carry none of ours. */
function entryWords(entry: { readonly cigar: string; readonly when: number }, locale: string): string {
  const day = new Date(entry.when * 1000)
  let date: string
  try { date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(day) } catch { date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(day) }
  if (!entry.cigar) return date
  try { return new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format([entry.cigar, date]) } catch { return `${entry.cigar} · ${date}` }
}

/** The tile a surface is headed by: the one it stands at, except an
 *  artifact's own level in an entry (one press in, the stamp with its card
 *  up), which is headed by its entry, never by the artifact's tile word
 *  (milestone MS3: the stamp's level read "stamp"). A tile with a title of
 *  its own keeps it. */
function headedBy(at: readonly string[]): string {
  const name = at.at(-1) ?? ''
  const above = at.at(-2) ?? ''
  if (!name || !above || entryNamed(name) || !entryNamed(above)) return name
  return titleForLabel(name, activeTitleLocale()) ? name : above
}

/** The page's heading for a tile: its title in the hive's language, an
 *  entry's name in words, any other name read from its name (cigar-journal
 *  is "cigar journal"); standing nowhere, the view's name. */
function headingFor(name: string): string {
  if (name) {
    const locale = activeTitleLocale()
    const titled = titleForLabel(name, locale)
    if (titled) return titled
    const entry = entryNamed(name)
    if (entry) return entryWords(entry, locale)
    const read = name.replace(/[-_]+/g, ' ').trim()
    if (read) return read
  }
  const view = sceneService<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
  return view && view !== 'view.journal' ? view : chromeWord('journal.chrome.header')
}

/** Text matched as it is written, in a pattern. */
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The words before the day in an entry's title, where the title is the one
 *  an entry is made with (journal/entry/entry-create.ts `entryTitle`: the
 *  cigar and the day joined as the language joins two things, the time of
 *  day added where a sibling had the same): the cigar as it was written, ''
 *  for a title that is the day alone. Null for a title the writer gave it. */
function cigarOfTitle(title: string, when: number, locale: string): string | null {
  const day = new Date(when * 1000)
  const format = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
    try { return new Intl.DateTimeFormat(locale, options) } catch { return new Intl.DateTimeFormat(undefined, options) }
  }
  // The day, and the day with any time of it: the day's own parts as they
  // are, the hour, the minute and the part of the day as whatever is
  // written, and any space as any space (the platform writes a narrow one
  // in one place and a plain one in another).
  const pattern = (options: Intl.DateTimeFormatOptions): RegExp => new RegExp(`^${format(options).formatToParts(day).map(part =>
    part.type === 'hour' || part.type === 'minute' ? '\\p{N}{1,2}'
      : part.type === 'dayPeriod' ? '.+?'
        : escaped(part.value).replace(/\s+/gu, '\\s+')).join('')}$`, 'u')
  const days = [pattern({ dateStyle: 'medium' }), pattern({ dateStyle: 'medium', timeStyle: 'short' })]
  const isDay = (said: string): boolean => days.some(one => one.test(said))
  if (isDay(title)) return ''
  let joined: string
  try { joined = new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format(['\u0001', '\u0002']) } catch { joined = '\u0001 · \u0002' }
  const [before = '', rest = ''] = joined.split('\u0001')
  const [between = '', after = ''] = rest.split('\u0002')
  if (!title.startsWith(before) || !title.endsWith(after)) return null
  const inner = title.slice(before.length, title.length - after.length)
  for (let at = inner.indexOf(between); at > 0; at = inner.indexOf(between, at + 1)) {
    if (isDay(inner.slice(at + between.length))) return inner.slice(0, at).trim() || null
  }
  return null
}

/** What the painted header is handed for a tile. An entry: always its day,
 *  on the header's own line, under what the entry is about: the title the
 *  writer gave it, else the cigar its title was made with, else the cigar
 *  its name holds (none, the header's own name), so an entry is headed the
 *  same way whether or not it has a title in this language. Any other tile:
 *  its title where it has one; none, nothing is handed and the header keeps
 *  the words its own settings give it. */
function headerPropsFor(name: string): DecorProps | null {
  if (!name) return null
  const locale = activeTitleLocale()
  const titled = titleForLabel(name, locale)
  const entry = entryNamed(name)
  if (entry) {
    const made = titled ? cigarOfTitle(titled, entry.when, locale) : null
    return { title: titled ? made ?? titled : entry.cigar, when: entry.when }
  }
  return titled ? { title: titled, when: 0 } : null
}

// ── one header ─────────────────────────────────────────────────────────

/** The page's heading where something else is the header: in its place and
 *  its size, for the layout to measure, but clipped out of sight and out of
 *  the reading order. */
const KEPT_FOR_MEASURE = 'inset(50%)'

/** Who listens for the language on each surface. */
const listening = new WeakMap<HTMLElement, MutationObserver>()

/** The painted header each surface handed a title to, and on which stage. */
const handed = new WeakMap<HTMLElement, { readonly stage: StageSpeaking; readonly painter: string }>()

/** What a header is handed to say its own name again: no title, no day. */
const OWN_NAME: DecorProps = Object.freeze({ title: '', when: 0 })

/**
 * Make the surface say its header once. Where the stage paints a header,
 * hand it the tile's title, clip the page's heading out of sight (it keeps
 * its place for the layout), and mirror the painted header's words for
 * assistive tools; again whenever the language changes. Where nothing paints
 * one, the page's heading is the header, seen and read.
 */
function speak(host: HTMLElement, heading: HTMLElement, name: string, stage: StageSpeaking | null): void {
  listening.get(host)?.disconnect()
  listening.delete(host)
  const painter = stage?.names.find(word => stage.role(word) === 'header') ?? null
  if (!stage || !painter) {
    handed.delete(host)
    unmirrorHeader(host)
    heading.style.removeProperty('clip-path')
    heading.removeAttribute('aria-hidden')
    delete heading.dataset['painted']
    return
  }
  const say = (): void => {
    const props = headerPropsFor(name)
    const was = handed.get(host)
    if (props) {
      stage.set(painter, props)
      handed.set(host, { stage, painter })
    } else if (was?.stage === stage && was.painter === painter) {
      // A title handed in another language and none in this one: the
      // header says its own name again in this one, as the page's heading
      // would, never the other language's words.
      stage.set(painter, OWN_NAME)
      handed.delete(host)
    }
    const spoken = stage.spoken(painter)
    heading.style.setProperty('clip-path', KEPT_FOR_MEASURE)
    heading.dataset['painted'] = painter
    if (!spoken) {
      // A header that does not say what it painted: the page's heading is
      // its words for assistive tools, out of sight.
      heading.removeAttribute('aria-hidden')
      unmirrorHeader(host)
      return
    }
    // The heading is measured by the words painted, and read only from the mirror.
    if (heading.textContent !== spoken.title) heading.textContent = spoken.title
    heading.setAttribute('aria-hidden', 'true')
    mirrorHeader(host, spoken, typeof props?.['title'] === 'string' ? props['title'] : undefined)
  }
  say()
  if (typeof MutationObserver !== 'function') return
  const language = new MutationObserver(() => {
    if (!host.isConnected || !heading.isConnected) { language.disconnect(); listening.delete(host); return }
    say()
  })
  language.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  listening.set(host, language)
}
