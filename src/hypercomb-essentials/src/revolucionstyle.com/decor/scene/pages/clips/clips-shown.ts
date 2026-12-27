// revolucionstyle.com/decor/scene/pages/clips/clips-shown.ts
//
// A CLIP WHERE IT IS READ, and how it plays (D-55).
//
//   A voice note is one line in the hand with its length, and the line under
//   it fills as it plays. A video is its still with a play mark, its length
//   under it.
//
//   NOTHING PLAYS WITHOUT A PRESS. The one call to `play()` in this file is
//   made by a press on the clip itself. Nothing is fetched before it either:
//   drawing a clip reads its record and a video's still, never its media.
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
//   WHAT CAN NO LONGER BE PUT BACK IS LET GO (`gone`). A clip taken off
//   stays where it was with its "Undo" until whoever shows it lets it go;
//   then it is told, so that a device does not go on holding it.
//
// What reads a clip is handed in (`read`, `media`, `still`): this file holds
// no store and asks no host.

import { SignatureService } from '@hypercomb/core'
import { clipBytes } from './clips-clean.js'
import { clipTime } from './clips-limits.js'
import { CLIP_CLASS, clipsStyled } from './clips-sheet.js'
import { clipWord } from './clips-words.js'

/** A clip's record, as far as showing it asks. The record the journal keeps (journal/clips) is one. */
export interface ShownClip {
  /** `video/mp4`, `audio/mp4`, `audio/mpeg` … */
  readonly type: string
  readonly seconds: number
  readonly bytes: number
  /** The media, by signature. */
  readonly media: string
  /** A video's picture, by signature. */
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
  /** Its media. Asked only when the clip is pressed. */
  media(record: R, options: { signal?: AbortSignal }): Promise<ShownMedia>
  /** A video's picture. Asked when the clip is drawn. */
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

type State = 'reading' | 'idle' | 'getting' | 'playing' | 'paused' | 'failed' | 'off'
type Failed = 'unreached' | 'unsent' | 'unplayable'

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
    this.#off.appendChild(drawn('0 0 16 16', [['path', { d: 'M3 3l10 10M13 3L3 13' }]], 'cross'))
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

  /** Whoever shows it asks again, with what it reads and takes off by now. */
  asked(ask: ShownAsk): void {
    this.#ask = ask
    this.#words()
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
    if (record.type.startsWith('video/') && record.still && this.#ask.still) void this.#picture(record)
  }

  #draw(record: ShownClip): void {
    const video = record.type.startsWith('video/')
    const root = this.root
    root.dataset['kind'] = video ? 'video' : 'voice'
    const time = make('span', 'time', clipTime(record.seconds))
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

  #set(state: State): void {
    this.#state = state
    this.root.dataset['state'] = state
    this.#words()
  }

  #said(words: string): void { if (this.#say.textContent !== words) this.#say.textContent = words }

  /** What each control is called, in the hive's language, as it stands now. */
  #words(): void {
    const record = this.#record, state = this.#state
    const what = record ? clipWord(record.type.startsWith('video/') ? 'video' : 'voice') : ''
    const does = !record ? clipWord(state === 'failed' ? 'retry' : 'getting')
      : state === 'playing' ? clipWord('pause')
      : state === 'getting' ? clipWord('getting')
      : clipWord('play', { time: clipTime(record.seconds) })
    this.#play.setAttribute('aria-label', what ? `${what}. ${does}` : does)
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
    const video = record.type.startsWith('video/')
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
      const whole = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : record.seconds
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
    if (this.#dropped || asked !== this.#asked) return

    const blob = isBlob(answer) ? answer : answer && typeof answer === 'object' && answer.ok ? answer.blob : null
    if (!blob) {
      const why = answer && typeof answer === 'object' && !isBlob(answer) && !answer.ok ? answer.why : ''
      this.#fail(why === 'absent' ? 'unsent' : 'unreached')
      return
    }
    // Believed only when it is what the record names.
    const believed = blob.size === record.bytes && await named(blob, record.media)
    if (this.#dropped || asked !== this.#asked) return
    if (!believed) { this.#fail('unreached'); return }

    this.#url = URL.createObjectURL(blob.type === type ? blob : new Blob([blob], { type }))
    media.src = this.#url
    this.#said('')
    this.#start(media)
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
    this.#set(this.#record ? (this.#url ? 'paused' : 'idle') : 'failed')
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

  /** The clips taken off here and not put back: they are drawn where they were, with their "Undo", until the page is left. */
  gone(): string[] {
    return [...this.#clips].filter(([, shown]) => shown.gone).map(([sig]) => sig)
  }

  /** Whether any of them is playing. */
  get playing(): boolean {
    return [...this.#clips.values()].some(shown => shown.state === 'playing')
  }

  /** Silence every clip: another page, the editor, a picker, a hidden tab. */
  stop(): void {
    for (const shown of this.#clips.values()) shown.stop()
  }

  /** Let one clip go: it is not shown any more. */
  forget(sig: string): void {
    this.#clips.get(sig)?.drop()
    this.#clips.delete(sig)
  }

  /** Let all of them go: the journal is closed. */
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
