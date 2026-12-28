// revolucionstyle.com/decor/scene/pages/clips/clips-shown.ts
//
// A CLIP WHERE IT IS READ, and how it plays (D-55).
//
//   A voice note is one line in the hand with its length, and the line under
//   it fills as it plays. A video is its still with a play mark, its length
//   under it. A picture is the picture: its small copy, whole and at its
//   own shape, with no mark, no length and no line.
//
//   A PICTURE IS LOOKED AT, NEVER PLAYED (D-63). Drawn, it shows its small
//   copy, believed only when it hashes to the name its record gives it; one
//   that names none shows the picture itself, where that is as light as a
//   small copy is (clips-limits.ts `clipOwnSmallBytes`), and its name alone
//   where it is heavier. A press reads the picture once and shows it as it
//   was kept; pressed again it does nothing. The small copy shows while the
//   picture is on its way, and stays where the picture never comes. It makes
//   no sound, so it is no part of ONE AT A TIME: a voice note that plays,
//   plays on.
//
//   NOTHING PLAYS WITHOUT A PRESS. The one call to `play()` in this file is
//   made by a press on the clip itself. Nothing heavy is fetched before it
//   either: drawing a clip reads its record and its still (a video's
//   picture, a picture's small copy), never its media; but for a picture
//   that names no small copy and is itself no heavier than one.
//
//   A PRESS MADE ELSEWHERE IS HANDED ON (`press`, jwize 2026-12-27: the
//   journal screen's bar holds an icon for each clip in range). Whoever shows
//   the clip passes a person's press on its icon on, and it is then the very
//   press of the clip's own play button: the same one path, the same one
//   `play()`, one at a time, pressed again to pause. It is only ever to be
//   called from a press. `said` answers what the clip is and how long, once
//   its record is read, for the icon to say.
//
//   ONE AT A TIME. A press on a clip silences whichever other one was
//   playing or on its way, in this journal or any other part of the page.
//
//   WHAT IS PLAYED IS WHAT THE RECORD NAMES. The media is believed only when
//   it is as long as its record says and hashes to the name the record gives
//   it. It is then played as the type the record wrote down: no host says
//   what the bytes are.
//
//   THE SAME ELEMENT FOR THE SAME CLIP. `node(sig)` answers the element it
//   answered before, so a page that redraws puts the playing clip back where
//   it was and nothing is interrupted. The element keeps its own clicks: a
//   press on a clip is never a press on the page under it. Keys that rest on
//   it are put back on it when the page takes it out and puts it back.
//
//   IT FALLS SILENT when the page is hidden or left, by itself, and when
//   whoever shows it says `stop()`: another page, the editor, a picker.
//
//   TAKEN OFF IS SAID, NOT ONLY SHOWN. "Taken off." is a status that is
//   written when the clip goes, and "Undo", where the keys land, is named
//   for the clip and described by it: someone who does not see the page
//   hears what happened and what "Undo" would put back.
//
//   NAMED AGAIN, IT IS TAKEN OFF NO MORE (`kept`). A clip taken off here
//   that the entry comes to name again by another way than this "Undo" (the
//   same file chosen again) is shown as it was: never "Taken off." for what
//   the entry holds.
//
//   WHAT CAN NO LONGER BE PUT BACK IS LET GO (`gone`). A clip taken off
//   stays where it was with its "Undo" until whoever shows it lets it go;
//   then it is told, so that a device does not go on holding it.
//
// What reads a clip is handed in (`read`, `media`, `still`): this file holds
// no store and asks no host.

import { SignatureService } from '@hypercomb/core'
import { clipBytes } from './clips-clean.js'
import { clipKindOf, clipOwnSmallBytes, clipTime, type ClipKind } from './clips-limits.js'
import { CLIP_CLASS, clipsStyled } from './clips-sheet.js'
import { clipWord, type ClipWord } from './clips-words.js'

/** A clip's record, as far as showing it asks. The record the journal keeps (journal/clips) is one. */
export interface ShownClip {
  /** `video/mp4`, `audio/mp4`, `audio/mpeg`, `image/webp` … */
  readonly type: string
  /** How long it runs. A picture has none. */
  readonly seconds?: number
  readonly bytes: number
  /** The media, by signature. */
  readonly media: string
  /** A video's picture, or a picture's small copy, by signature. */
  readonly still?: string
}

/** What a reader of media answers: the media, nothing, or why not (`absent`: it was never sent). */
export type ShownMedia =
  | Blob | null | undefined
  | { readonly ok: true; readonly blob: Blob }
  | { readonly ok: false; readonly why: string }

export interface ShownAsk<R extends ShownClip = ShownClip> {
  /** A clip's record by its signature, or nothing. Asked when the clip is drawn. */
  read(sig: string): Promise<R | null | undefined>
  /** Its media. Asked only when the clip is pressed; and when a picture that names no small copy, and is itself as light as one, is drawn. */
  media(record: R, options: { signal?: AbortSignal }): Promise<ShownMedia>
  /** A video's picture, or a picture's small copy. Asked when the clip is drawn. */
  still?(record: R, options: { signal?: AbortSignal }): Promise<Blob | null | undefined>
  /** The record, where whoever shows the clip already holds it: nothing is read then. */
  readonly record?: R
  /** Take the clip off its entry. Given: the clip has its ×. Answering `false`: it is still there. */
  off?(sig: string): unknown
  /** Put it back, after it was taken off. Given: "Undo" is offered. Answering `false`: it is still off. */
  back?(sig: string): unknown
  /**
   * These clips were taken off here and their "Undo" is gone with what
   * showed them: nothing here can put them back. Whoever keeps clips lets
   * them go.
   */
  gone?(sigs: readonly string[]): void
  /** The entry is published: taking a clip off says the copies on the site stay. */
  readonly posted?: boolean
}

/** A clip as far as it is known once its record is read: which of the three it is, and how long it runs. A picture runs no time, and has no `seconds`. */
export interface ShownSaid { readonly kind: ClipKind; readonly seconds?: number }

type State = 'reading' | 'idle' | 'getting' | 'playing' | 'paused' | 'failed' | 'off'
/** Why a clip is not shown or played, as the sentence that says so. */
type Failed = ClipWord

/** What a host gets to send a clip: 15 seconds, and a second for every 100 KB of it. */
const WAIT_MS = 15_000
const WAIT_PER_100KB_MS = 1_000
/** "Getting it…" is not said for what is there at once. */
const SAY_AFTER_MS = 300
const SVG = 'http://www.w3.org/2000/svg'

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  made.className = part ? `${CLIP_CLASS}-${part}` : CLIP_CLASS
  if (text !== undefined) made.textContent = text
  return made
}

const drawn = (box: string, shapes: readonly (readonly [tag: string, attributes: Readonly<Record<string, string>>])[], part: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', box)
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('class', `${CLIP_CLASS}-${part}`)
  for (const [tag, attributes] of shapes) {
    const shape = document.createElementNS(SVG, tag)
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value)
    svg.appendChild(shape)
  }
  return svg
}

/** The play mark and the pause mark: the sheet shows the one that fits. It is never turned round. */
const mark = (): SVGSVGElement => drawn('0 0 16 16', [
  ['path', { 'd': 'M3 1.5v13l11-6.5z', 'data-shows': 'play' }],
  ['path', { 'd': 'M3 2h3.5v12H3zM9.5 2H13v12H9.5z', 'data-shows': 'pause' }],
], 'mark')

const isBlob = (value: unknown): value is Blob =>
  !!value && typeof (value as Blob).size === 'number' && typeof (value as Blob).slice === 'function'

/** Whether these bytes hash to that name. */
async function named(blob: Blob, sig: string): Promise<boolean> {
  try {
    const bytes = await clipBytes(blob)
    const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? bytes.buffer
      : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    return (await SignatureService.sign(whole as ArrayBuffer)) === sig
  } catch { return false }
}

/** What a reader of media answered, as the media; nothing where it answered none. */
const mediaOf = (answer: ShownMedia): Blob | null =>
  isBlob(answer) ? answer : answer && typeof answer === 'object' && answer.ok && isBlob(answer.blob) ? answer.blob : null

/** A picture that names no small copy is shown small from itself only where it is no heavier than this. */
const OWN_SMALL_BYTES = clipOwnSmallBytes()

/** A picture's small copy, and whether it is the picture itself. Nothing heavier than a small copy is read for it: this is asked when a clip is drawn, with no press. */
async function smallOf<R extends ShownClip>(record: R, ask: Pick<ShownAsk<R>, 'media' | 'still'>): Promise<{ readonly blob: Blob; readonly whole: boolean } | null> {
  try {
    if (record.still && ask.still) {
      const blob = (await ask.still(record, {})) ?? null
      return isBlob(blob) && await named(blob, record.still) ? { blob, whole: false } : null
    }
    // Only a picture is its own small copy: a video's media is no picture. And only a light one: a record that says more bytes than a small copy has is not read until it is pressed, whoever wrote it.
    if (clipKindOf(record) !== 'picture' || !(record.bytes <= OWN_SMALL_BYTES)) return null
    const blob = mediaOf(await ask.media(record, {}))
    return blob && blob.size === record.bytes && await named(blob, record.media) ? { blob, whole: true } : null
  } catch { return null }
}

/**
 * A clip's small picture, for wherever it is shown small: the still its
 * record names, believed only when it hashes to that name; for a picture
 * that names none (or where nothing reads stills), the picture itself where
 * it is as light as a small copy (`clipOwnSmallBytes`), believed only at
 * the length and the name its record gives it. Nothing where it cannot be
 * had, is heavier than that, or is not what the record names. It never
 * throws.
 */
export async function clipSmallPicture<R extends ShownClip>(record: R, ask: Pick<ShownAsk<R>, 'media' | 'still'>): Promise<Blob | null> {
  return (await smallOf(record, ask))?.blob ?? null
}

/** The one clip that plays, or is on its way. Pressing another silences it. */
let wanted: Shown | null = null
/** Counts the clips drawn, so that each "Undo" can point at its own "Taken off." */
let drawnClips = 0

/**
 * Silence whichever clip plays, or is on its way, anywhere on the page. A
 * recording asks for it before it starts, so that no clip is heard into a
 * take; a page that knows its own `ClipsShown` says `stop()` to that.
 */
export function silenceClips(): void {
  wanted?.stop()
}

class Shown {
  readonly root: HTMLElement
  readonly #sig: string
  readonly #play: HTMLButtonElement
  readonly #off: HTMLButtonElement
  readonly #say: HTMLElement
  readonly #gone: HTMLElement
  readonly #goneSaid: HTMLElement
  readonly #undo: HTMLButtonElement
  #ask: ShownAsk
  #record: ShownClip | null = null
  #state: State = 'reading'
  #media: HTMLMediaElement | null = null
  #url: string | null = null
  #still: HTMLImageElement | null = null
  #stillUrl: string | null = null
  /** A picture shows as it was kept: there is nothing more to read. */
  #whole = false
  /** Counts what was asked of it: an answer to an older asking is let fall. */
  #asked = 0
  /** The same for its record, which a `stop()` does not give up. */
  #reads = 0
  #asking: AbortController | null = null
  #dropped = false

  constructor(sig: string, ask: ShownAsk) {
    this.#sig = sig
    this.#ask = ask
    const root = this.root = make('span', '')
    root.dataset['kind'] = 'none'
    // Its own clicks: a press here is never a press on the page under it.
    root.addEventListener('click', event => event.stopPropagation())

    this.#play = make('button', 'play')
    this.#play.type = 'button'
    this.#play.addEventListener('click', () => { void this.#press() })

    this.#off = make('button', 'off')
    this.#off.type = 'button'
    // A bin, never a cross: beside a cross that closes what covers the viewport, a second cross that takes the clip off its entry reads as the same press.
    this.#off.appendChild(drawn('0 0 16 16', [['path', { d: 'M2.5 4.5h11M6 4.5V2.75h4V4.5M4 4.5l.6 8.75h6.8L12 4.5M6.75 7v3.75M9.25 7v3.75' }]], 'cross'))
    this.#off.addEventListener('click', () => { void this.#takeOff() })

    this.#say = make('span', 'say')
    this.#say.setAttribute('role', 'status')

    this.#gone = make('span', 'gone')
    // Said, not only shown: it is written when the clip is taken off, and "Undo" is described by it.
    this.#goneSaid = make('span', 'gone-said')
    this.#goneSaid.id = `${CLIP_CLASS}-gone-${++drawnClips}`
    this.#goneSaid.setAttribute('role', 'status')
    this.#undo = make('button', 'undo')
    this.#undo.type = 'button'
    this.#undo.setAttribute('aria-describedby', this.#goneSaid.id)
    this.#undo.addEventListener('click', () => { void this.#bringBack() })
    this.#gone.append(this.#goneSaid, this.#undo)
    root.append(this.#play, this.#say, this.#gone)

    this.#set('reading')
    void this.#read()
  }

  get state(): State { return this.#state }
  get gone(): boolean { return this.#state === 'off' }

  /** What it is and how long it runs, once its record is read. */
  get said(): ShownSaid | undefined {
    const record = this.#record
    return record ? { kind: clipKindOf(record), ...(typeof record.seconds === 'number' ? { seconds: record.seconds } : {}) } : undefined
  }

  /** A press made on it elsewhere: what a press on its own play button does. */
  press(): void { void this.#press() }

  /** Whoever shows it asks again, with what it reads and takes off by now. */
  asked(ask: ShownAsk): void {
    this.#ask = ask
    this.#words()
  }

  /** The entry names it again, by another way than its own "Undo": it is taken off no more, and stands as it was. */
  kept(): void {
    if (this.#state === 'off') this.#set(this.#resting())
  }

  /** How it stands when nothing is asked of it: ready, held where it had begun to play, or unread. */
  #resting(): State {
    const record = this.#record
    return record ? (this.#url && clipKindOf(record) !== 'picture' ? 'paused' : 'idle') : 'failed'
  }

  /** Fall silent, and forget a press that has not played yet. */
  stop(): void {
    this.#asked++
    this.#asking?.abort()
    this.#asking = null
    if (wanted === this) wanted = null
    if (this.#state === 'getting') { this.#said(''); this.#set('idle') }
    if (this.#state === 'playing') {
      try { this.#media?.pause() } catch { /* it was not playing after all */ }
      this.#set('paused')
    }
  }

  /** Let everything go: the media, the pictures, the element. */
  drop(): void {
    this.stop()
    // Taken off, and its "Undo" goes with it now: nothing here can put it back.
    if (this.#state === 'off' && !this.#dropped) {
      try { this.#ask.gone?.([this.#sig]) } catch { /* whoever keeps it sees to it */ }
    }
    this.#dropped = true
    const media = this.#media
    if (media) {
      try { media.removeAttribute('src'); media.load() } catch { /* nothing was loaded */ }
      media.remove()
    }
    for (const url of [this.#url, this.#stillUrl]) if (url) { try { URL.revokeObjectURL(url) } catch { /* already let go */ } }
    this.#media = null
    this.#url = null
    this.#stillUrl = null
    this.root.remove()
  }

  // ── reading and drawing ──────────────────────────────────────────────

  async #read(): Promise<void> {
    const asked = ++this.#reads
    this.#set('reading')
    this.#said('')
    let record: ShownClip | null = this.#ask.record ?? null
    if (!record) {
      try { record = (await this.#ask.read(this.#sig)) ?? null } catch { record = null }
    }
    if (this.#dropped || asked !== this.#reads) return
    if (!record) { this.#fail('unreached'); return }
    this.#record = record
    this.#draw(record)
    this.#set('idle')
    const kind = clipKindOf(record)
    if (kind === 'video' && record.still && this.#ask.still) void this.#picture(record)
    if (kind === 'picture') void this.#small(record)
  }

  #draw(record: ShownClip): void {
    const kind = clipKindOf(record), video = kind === 'video'
    const root = this.root
    root.dataset['kind'] = kind
    if (kind === 'picture') {
      // No mark, no length, no line: the picture is what is pressed, and its name stands for it until it shows.
      for (const part of [...root.children]) if (part !== this.#play) part.remove()
      this.#still = null
      this.#whole = false
      delete root.dataset['picture']
      delete root.dataset['whole']
      this.#play.replaceChildren(make('span', 'name', clipWord('picture')))
      this.#play.after(this.#off, this.#say, this.#gone)
      return
    }
    const time = make('span', 'time', clipTime(record.seconds ?? 0))
    const line = make('span', 'line')
    line.appendChild(document.createElement('i'))
    // The button itself is never taken out: a key resting on it rests on it still.
    for (const part of [...root.children]) if (part !== this.#play) part.remove()
    if (video) {
      this.#play.replaceChildren(mark())
      this.#play.after(line, time, this.#off, this.#say, this.#gone)
    } else {
      this.#play.replaceChildren(make('span', 'name', clipWord('voice')), mark(), time, line)
      this.#play.after(this.#off, this.#say, this.#gone)
    }
  }

  /** A video's still: its picture, once it is known to be the one the record names. */
  async #picture(record: ShownClip): Promise<void> {
    let blob: Blob | null = null
    try { blob = (await this.#ask.still?.(record, {})) ?? null } catch { blob = null }
    if (this.#dropped || !blob || !record.still || this.#record !== record) return
    if (!(await named(blob, record.still)) || this.#dropped) return
    const still = this.#still = make('img', 'still')
    still.alt = ''
    still.decoding = 'async'
    still.addEventListener('load', () => {
      if (still.naturalWidth && still.naturalHeight) this.root.style.setProperty('--shape', `${still.naturalWidth}/${still.naturalHeight}`)
      this.root.dataset['picture'] = ''
    })
    this.#stillUrl = URL.createObjectURL(blob)
    still.src = this.#stillUrl
    still.hidden = !!this.#media && !this.#media.hidden
    this.#play.prepend(still)
  }

  /** A picture's small copy, shown when it is drawn; the picture itself where its record names none. */
  async #small(record: ShownClip): Promise<void> {
    const small = await smallOf(record, this.#ask)
    // The picture itself, where a press came first and it already shows, is not drawn over. While it is only on its way the small copy shows, and stays where the picture never comes.
    if (this.#dropped || !small || this.#record !== record || this.#whole) return
    this.#image(small.blob, small.whole, record)
  }

  /** Show these bytes as the picture: its small copy, or (`whole`) the picture as it was kept. */
  #image(blob: Blob, whole: boolean, record: ShownClip): void {
    const still = make('img', 'still')
    still.alt = ''
    still.decoding = 'async'
    // As the type the record wrote down, where it is the picture itself: no host says what the bytes are.
    const url = URL.createObjectURL(whole && blob.type !== record.type ? new Blob([blob], { type: record.type }) : blob)
    still.addEventListener('load', () => {
      if (this.#dropped || this.#still !== still) return
      if (still.naturalWidth && still.naturalHeight) this.root.style.setProperty('--shape', `${still.naturalWidth}/${still.naturalHeight}`)
      this.root.dataset['picture'] = ''
      if (whole) this.root.dataset['whole'] = ''
      this.#words()
    })
    still.addEventListener('error', () => {
      if (this.#dropped || this.#still !== still) return
      still.remove()
      this.#still = null
      delete this.root.dataset['picture']
      // A small copy that will not show is left out, and a press still reads the picture. The picture itself is said.
      if (!whole) return
      this.#whole = false
      delete this.root.dataset['whole']
      if (this.#state !== 'off') this.#fail('picture.unreadable')
    })
    const before = this.#still
    const old = whole ? this.#url : this.#stillUrl
    if (whole) { this.#url = url; this.#whole = true } else this.#stillUrl = url
    this.#still = still
    still.src = url
    if (before) before.replaceWith(still)
    else this.#play.prepend(still)
    if (old) { try { URL.revokeObjectURL(old) } catch { /* already let go */ } }
  }

  #set(state: State): void {
    this.#state = state
    this.root.dataset['state'] = state
    this.#words()
  }

  #said(words: string): void { if (this.#say.textContent !== words) this.#say.textContent = words }

  /** What each control is called, in the hive's language, as it stands now. */
  #words(): void {
    const record = this.#record, state = this.#state
    const kind = record ? clipKindOf(record) : null
    const what = kind ? clipWord(kind) : ''
    const does = !record ? clipWord(state === 'failed' ? 'retry' : 'getting')
      : state === 'getting' ? clipWord('getting')
      // A picture is looked at: once it shows as it was kept, its name is all there is to say.
      : kind === 'picture' ? (this.#whole ? '' : clipWord('picture.look'))
      : state === 'playing' ? clipWord('pause')
      : clipWord('play', { time: clipTime(record.seconds ?? 0) })
    this.#play.setAttribute('aria-label', what ? (does ? `${what}. ${does}` : what) : does)
    if (!record) this.#play.textContent = state === 'failed' ? clipWord('retry') : ''
    if (state === 'reading' || state === 'getting') this.#play.setAttribute('aria-busy', 'true')
    else this.#play.removeAttribute('aria-busy')
    this.#off.hidden = !this.#ask.off || !record
    this.#off.setAttribute('aria-label', what ? `${clipWord('off')}: ${what}` : clipWord('off'))
    // Written only while it is off: a status says what has just become so.
    const gone = state === 'off' ? clipWord(this.#ask.posted ? 'off.posted' : 'off.done') : ''
    if (this.#goneSaid.textContent !== gone) this.#goneSaid.textContent = gone
    this.#undo.textContent = clipWord('undo')
    // Which clip "Undo" puts back, for someone who hears it and does not see where it stands.
    if (what) this.#undo.setAttribute('aria-label', `${clipWord('undo')}: ${what}`)
    else this.#undo.removeAttribute('aria-label')
    this.#undo.hidden = !this.#ask.back
  }

  #fail(how: Failed): void {
    if (wanted === this) wanted = null
    this.root.style.setProperty('--at', '0')
    this.#set('failed')
    this.#said(clipWord(how))
  }

  // ── playing ──────────────────────────────────────────────────────────

  async #press(): Promise<void> {
    const record = this.#record
    if (!record) { if (this.#state === 'failed') await this.#read(); return }
    if (this.#state === 'off' || this.#state === 'getting') return
    if (clipKindOf(record) === 'picture') { await this.#look(record); return }
    if (this.#state === 'playing') { this.stop(); return }
    // One at a time: whichever other was playing, or on its way, is not any more.
    if (wanted && wanted !== this) wanted.stop()
    wanted = this
    const media = this.#element(record)
    if (this.#url) { this.#start(media); return }
    await this.#get(record, media)
  }

  #element(record: ShownClip): HTMLMediaElement {
    if (this.#media) return this.#media
    const video = clipKindOf(record) === 'video'
    const media = this.#media = document.createElement(video ? 'video' : 'audio')
    media.preload = 'auto'
    if (video) {
      media.className = `${CLIP_CLASS}-video`
      media.setAttribute('playsinline', '')
      media.hidden = true
      media.addEventListener('loadedmetadata', () => {
        const { videoWidth, videoHeight } = media as HTMLVideoElement
        if (videoWidth && videoHeight) this.root.style.setProperty('--shape', `${videoWidth}/${videoHeight}`)
      })
      this.#play.prepend(media)
    }
    media.addEventListener('timeupdate', () => {
      const whole = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : (record.seconds ?? 0)
      this.root.style.setProperty('--at', String(Math.max(0, Math.min(1, media.currentTime / Math.max(0.001, whole)))))
    })
    media.addEventListener('ended', () => {
      if (wanted === this) wanted = null
      try { media.currentTime = 0 } catch { /* it stays where it ended */ }
      this.root.style.setProperty('--at', '0')
      if (this.#state === 'playing') this.#set('idle')
    })
    // Whatever else stops it (a call, the system, a headset taken off) is seen here.
    media.addEventListener('pause', () => { if (this.#state === 'playing' && !media.ended) this.#set('paused') })
    media.addEventListener('error', () => { if (this.#url && this.#state !== 'off') this.#fail('unplayable') })
    return media
  }

  async #get(record: ShownClip, media: HTMLMediaElement): Promise<void> {
    // A phone that cannot play the type is told so before anything is fetched.
    const types = [record.type, ...(record.type === 'video/quicktime' ? ['video/mp4'] : [])]
    const type = types.find(one => { try { return media.canPlayType(one) !== '' } catch { return false } })
    if (!type) { this.#fail('unplayable'); return }

    const blob = await this.#fetch(record, 'unsent')
    if (!blob) return
    this.#url = URL.createObjectURL(blob.type === type ? blob : new Blob([blob], { type }))
    media.src = this.#url
    this.#said('')
    this.#start(media)
  }

  /** A picture pressed: it is read once, believed, and shown as it was kept. Nothing is played, and nothing that plays is stopped. */
  async #look(record: ShownClip): Promise<void> {
    if (this.#whole) return
    const blob = await this.#fetch(record, 'picture.unsent')
    if (!blob) return
    this.#image(blob, true, record)
    this.#said('')
    this.#set('idle')
  }

  /**
   * Read the media a press asked for, and believe it only when it is what the
   * record names. Nothing where it could not be had (that is said), or where
   * the asking was given up meanwhile.
   */
  async #fetch(record: ShownClip, unsent: Failed): Promise<Blob | null> {
    const asked = ++this.#asked
    const stop = this.#asking = new AbortController()
    const late = setTimeout(() => stop.abort(), WAIT_MS + Math.ceil(record.bytes / 100_000) * WAIT_PER_100KB_MS)
    const slow = setTimeout(() => { if (asked === this.#asked && this.#state === 'getting') this.#said(clipWord('getting')) }, SAY_AFTER_MS)
    this.#set('getting')
    this.#said('')
    let answer: ShownMedia
    try { answer = await this.#ask.media(record, { signal: stop.signal }) } catch { answer = null }
    clearTimeout(late)
    clearTimeout(slow)
    if (this.#asking === stop) this.#asking = null
    if (this.#dropped || asked !== this.#asked) return null

    const blob = mediaOf(answer)
    if (!blob) {
      const why = answer && typeof answer === 'object' && !isBlob(answer) && !answer.ok ? answer.why : ''
      this.#fail(why === 'absent' ? unsent : 'unreached')
      return null
    }
    // Believed only when it is what the record names.
    const believed = blob.size === record.bytes && await named(blob, record.media)
    if (this.#dropped || asked !== this.#asked) return null
    if (!believed) { this.#fail('unreached'); return null }
    return blob
  }

  /** Play. Reached only from a press on this clip. */
  #start(media: HTMLMediaElement): void {
    this.#said('')
    if (media.hidden) media.hidden = false
    if (this.#still) this.#still.hidden = true
    if (media instanceof HTMLVideoElement) this.root.dataset['picture'] = ''
    this.#set('playing')
    let begun: Promise<void> | undefined
    try { begun = media.play() } catch (error) { begun = Promise.reject(error) }
    Promise.resolve(begun).catch((error: unknown) => {
      if (this.#dropped || this.#state !== 'playing') return
      const name = String((error as { name?: unknown } | null)?.name ?? '')
      // The press is too long ago for this browser: it is ready, and the next press plays it.
      if (name === 'NotAllowedError' || name === 'AbortError') { if (wanted === this) wanted = null; this.#set('paused'); return }
      this.#fail('unplayable')
    })
  }

  // ── taking it off ────────────────────────────────────────────────────

  async #takeOff(): Promise<void> {
    const off = this.#ask.off
    if (!off || this.#state === 'off') return
    this.stop()
    const before = this.#state
    const held = this.root.contains(document.activeElement)
    this.#set('off')
    if (held && !this.#undo.hidden) this.#undo.focus({ preventScroll: true })
    let answer: unknown
    try { answer = await off(this.#sig) } catch { answer = false }
    // The entry still names it: it is shown as it was.
    if (answer === false && this.gone) {
      this.#set(before)
      if (held) this.#keys(this.#off)
      return
    }
    if (held && this.gone && !this.#undo.hidden) this.#keys(this.#undo)
  }

  async #bringBack(): Promise<void> {
    const back = this.#ask.back
    if (!back || this.#state !== 'off') return
    const held = this.root.contains(document.activeElement)
    let answer: unknown
    try { answer = await back(this.#sig) } catch { answer = false }
    if (answer === false || this.#state !== 'off') {
      if (held && this.gone) this.#keys(this.#undo)
      return
    }
    this.#set(this.#resting())
    if (held) this.#keys(this.#play)
  }

  // ── the keys ─────────────────────────────────────────────────────────

  /** The page is putting the element back: keys that rest on it rest on it after. */
  redrawn(): void {
    const active = document.activeElement
    if (active instanceof HTMLElement && this.root.contains(active)) this.#keys(active)
  }

  /**
   * Put the keys on a part of this clip, and keep them there while the page
   * draws itself again around what was just pressed: an element taken out and
   * put back loses them. Only where they were lost, never where they went.
   */
  #keys(part: HTMLElement): void {
    const again = (): void => {
      if (this.#dropped || !part.isConnected || document.activeElement === part) return
      const active = document.activeElement
      if (active && active !== document.body && !this.root.contains(active)) return
      part.focus({ preventScroll: true })
    }
    again()
    setTimeout(again, 0)
    setTimeout(again, 150)
  }
}

/**
 * The clips of one journal, as they are shown. `node(sig)` is the clip's own
 * element, the same one each time it is asked for; `stop()` silences all of
 * them; `drop()` lets all of them go.
 */
export class ClipsShown {
  readonly #clips = new Map<string, Shown>()
  #listening = false

  readonly #hidden = (): void => { if (document.visibilityState === 'hidden') this.stop() }
  readonly #left = (): void => this.stop()

  /** The clip's element: made the first time, the same one after. What is asked of it follows the latest asking. */
  node<R extends ShownClip>(sig: string, ask: ShownAsk<R>): HTMLElement {
    const held = this.#clips.get(sig)
    if (held) {
      held.asked(ask as unknown as ShownAsk)
      held.redrawn()
      return held.root
    }
    const shown = new Shown(sig, ask as unknown as ShownAsk)
    this.#clips.set(sig, shown)
    if (!this.#listening) {
      this.#listening = true
      document.addEventListener('visibilitychange', this.#hidden)
      window.addEventListener('pagehide', this.#left)
    }
    clipsStyled()
    return shown.root
  }

  /**
   * A press on the clip made elsewhere (its icon in the journal screen's bar):
   * exactly what a press on its own play button does, whatever state it is in.
   * Only ever from a person's press: nothing plays without one. False: no such
   * clip was asked for yet (`node`), and nothing was pressed.
   */
  press(sig: string): boolean {
    const shown = this.#clips.get(sig)
    if (!shown) return false
    shown.press()
    return true
  }

  /**
   * The entry names this clip again, by another way than the clip's own
   * "Undo" (the same file was chosen again on the sheet): one that was taken
   * off here is taken off no more. Nothing for one that was not.
   */
  kept(sig: string): void {
    this.#clips.get(sig)?.kept()
  }

  /** A clip as far as it is known: which of the three it is and how many seconds it runs (a picture runs none), once its record is read. Undefined before that, and for a clip never asked for. */
  said(sig: string): ShownSaid | undefined {
    return this.#clips.get(sig)?.said
  }

  /** The clips taken off here and not put back: they are drawn where they were, with their "Undo", until the page is left. */
  gone(): string[] {
    return [...this.#clips].filter(([, shown]) => shown.gone).map(([sig]) => sig)
  }

  /** Whether any of them is playing. */
  get playing(): boolean {
    return [...this.#clips.values()].some(shown => shown.state === 'playing')
  }

  /** Silence every clip: another page, the editor, a picker, a hidden tab. With one named, only that one: what showed it put it out of sight, and whatever else plays is left to play. */
  stop(sig?: string): void {
    if (sig !== undefined) { this.#clips.get(sig)?.stop(); return }
    for (const shown of this.#clips.values()) shown.stop()
  }

  /** Let one clip go: it is not shown any more. */
  forget(sig: string): void {
    this.#clips.get(sig)?.drop()
    this.#clips.delete(sig)
  }

  /** Let all of them go: the journal is closed, or the entry they were shown in was left. (Asked for again after, a clip is made anew.) */
  drop(): void {
    for (const shown of this.#clips.values()) shown.drop()
    this.#clips.clear()
    if (this.#listening) {
      this.#listening = false
      document.removeEventListener('visibilitychange', this.#hidden)
      window.removeEventListener('pagehide', this.#left)
    }
  }
}
