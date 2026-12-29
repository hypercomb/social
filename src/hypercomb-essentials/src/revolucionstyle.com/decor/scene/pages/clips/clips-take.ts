// revolucionstyle.com/decor/scene/pages/clips/clips-take.ts
//
// THE SHEET A CLIP IS MADE ON (D-55): record it now, or choose it from this
// device.
//
//   NOTHING IS ASKED BEFORE START. The sheet may be opened, read and closed
//   and the browser asks for no camera and no microphone. It asks on the
//   press on Start.
//
//   STOPPING KEEPS IT. There is no unsaved take: when a recording stops, by
//   a press, by its time, by Back or by a call, it is cleaned, kept and
//   named by the entry. `stop()` answers when that is done.
//
//   "KEPT." IS SAID ONLY WHEN THE ENTRY NAMES IT. Whoever opened the sheet
//   answers that (`kept`). Until it does, the take is held and "Try again"
//   is offered; nothing is recorded twice for it.
//
//   "RECORD IT AGAIN" REPLACES ONLY WHEN THE NEW ONE IS STOPPED. The clip
//   the entry names stays until another is kept in its place; a second take
//   given up, or one with nothing in it, changes nothing. ONE SHEET IS ONE
//   CLIP: once one is kept, choosing a file again puts it in the first one's
//   place, and the row says so ("Choose another in its place"), never the
//   words that added the first.
//
//   WHERE THE PAGE MAY NOT RECORD, only "Choose from this device" is
//   offered. The page is asked (clips-record.ts), never the site's name.
//
//   A CHOSEN FILE is cleaned of where and when it was made before anything
//   is kept, and refused where it cannot be (clips-clean.ts). Its name is
//   never read.
//
//   A PICTURE IS A CLIP (D-63). It is chosen, never recorded: its chooser is
//   opened by the press that opened the sheet (never for an entry that can
//   take no more: that is said first, and nothing is chosen or photographed
//   to be thrown away). What is chosen is drawn again
//   (clips-picture.ts), so only pixels are kept, and it is kept, named, shown,
//   taken off and let go exactly as a video or a voice note is. It has no
//   length, and none is said of it.
//
//   THE SHEET DOES NOT GO WITH A WORD UNREAD. Done, Escape and Back stop a
//   recording and keep it (`leave()`). When that take did not reach the
//   entry, or could not be kept, the sheet stays with what it says and
//   "Try again"; the next Done puts it away.
//
//   ONE PRESS IS ONE PRESS. The second half of a double press on Start is
//   the same press, not a second thought: it neither gives the recording up
//   nor stops it. A press that does give it up says that nothing was
//   recorded.
//
//   WHAT CAN NO LONGER BE PUT BACK IS LET GO (`gone`). A take another was
//   recorded over, one taken off once its "Undo" has left the sheet, and one
//   kept that the entry never came to name are told to whoever opened the
//   sheet, so that a device does not go on holding what no entry names.
//
// What keeps and reads a clip is handed in: this file holds no store.

import { cleanChosen, cleanClip, clipBytes, clipContainerOf, type CleanRefusal } from './clips-clean.js'
import { clipLimits, clipTime, type ClipKind, type ClipLimits, type ClipPictureRules, type ClipStays } from './clips-limits.js'
import { clipPictureDrawn, type ClipPictureDrawn } from './clips-picture.js'
import { ClipRecording, browserPage, mayRecord, plainType, type Recorded, type RecordedKind, type RecordingPage } from './clips-record.js'
import { TAKE_CLASS, clipsStyled } from './clips-sheet.js'
import { ClipsShown, silenceClips, type ShownAsk, type ShownClip } from './clips-shown.js'
import { clipWord, type ClipWord } from './clips-words.js'

/** What is said of a clip to keep it: what the media is, how long it runs (a picture does not), and a video's picture or a picture's small copy. */
export interface ClipTaken {
  readonly type: string
  readonly seconds?: number
  readonly still?: Blob
}

/** What keeping answers: the signature an entry names, nothing, or how it went. */
export type ClipTakeKept =
  | string | null | undefined
  | { readonly ok: true; readonly sig: string }
  | { readonly ok: false; readonly why?: string; readonly refusal?: string }

export interface ClipTakeAsk<R extends ShownClip = ShownClip> {
  /** Where the sheet is put. It fills it, and is taken out of it when it closes. */
  readonly into: HTMLElement
  readonly kind: ClipKind
  /** What it is added to, as the person knows it: a third, or the entry. Said under the sheet's title. */
  readonly called: string
  /** Where what is kept stays: it picks the limits, and what the sheet says of it. */
  readonly stays: ClipStays
  /** Keep a clip: a video, a voice note, or a picture as it was drawn again. Answers the signature an entry names. */
  keep(clip: ClipTaken, media: Blob): Promise<ClipTakeKept>
  /** Draw a chosen picture again, and its small copy. Left out: the clips' own (clips-picture.ts). */
  draws?(file: Blob, rules: ClipPictureRules): Promise<ClipPictureDrawn>
  /** A clip's record, to show what was kept. */
  read: ShownAsk<R>['read']
  /** A clip's media, when it is played. */
  media: ShownAsk<R>['media']
  /** A video's picture, or a picture's small copy. */
  still?: ShownAsk<R>['still']
  /** The entry is asked to name the clip, in the place of `replaced` where one is given. True: it now does. */
  kept(sig: string, replaced?: string): boolean | Promise<boolean>
  /** The entry is asked to let the clip go. Answering `false`: it still names it. */
  off(sig: string): unknown
  /**
   * These clips were kept through this sheet, the entry does not name them
   * and nothing on the sheet can put them back any more: recorded over,
   * taken off with the "Undo" gone, or never named. Whoever keeps clips lets
   * them go.
   */
  gone?(sigs: readonly string[]): void
  /** The sheet is done with: the person pressed Done. It has already closed. */
  away(): void
  /** How many clips the entry has when it can take no more; 0 while there is room. */
  full?(): number
  /**
   * Whether the entry already names this clip, at the place this sheet adds
   * to or at any other. It is asked only for a clip that is not this sheet's
   * own take. One clip is in an entry once (the entry's own rule), and the
   * same file chosen twice is the same clip: the sheet says so, nothing is
   * said to be kept that was already there, and the entry is not asked for
   * what it would refuse.
   */
  named?(sig: string): boolean
  /** The entry is published: taking a clip off says the copies on the site stay. */
  readonly posted?: boolean
  /** The page and its devices; this browser's where it is left out. */
  readonly page?: RecordingPage
}

export interface ClipTake {
  /** Stop a recording and keep it. Answers when the entry names it, or cannot. */
  stop(): Promise<void>
  /**
   * What Done does, for a Back that is not the sheet's own: stop a recording,
   * keep it, and put the sheet away (`away()` is told). Answers true once it
   * is away. Answers false, and stays, when what was being kept did not reach
   * the entry: the sheet says so, and asking again puts it away.
   */
  leave(): Promise<boolean>
  /** Put the sheet away. A recording under way is stopped and kept all the same. */
  close(): void
}

type Stage = 'ways' | 'ready' | 'asking' | 'recording' | 'busy' | 'kept' | 'held' | 'unkept'

const ACCEPT: Readonly<Record<ClipKind, string>> = Object.freeze({
  picture: 'image/*',
  video: 'video/mp4,video/quicktime,.mp4,.m4v,.mov',
  voice: 'audio/mp4,audio/x-m4a,audio/mpeg,audio/wav,audio/x-wav,.m4a,.mp3,.wav',
})
/** A video's still is no larger than this, its longer side, in pixels. */
const STILL_SIDE = 960
const STILL_WAIT_MS = 4000
/** A press on the ring this soon after Start is the second half of the same press. */
const SAME_PRESS_MS = 400
const SVG = 'http://www.w3.org/2000/svg'

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag)
  made.className = `${TAKE_CLASS}-${part}`
  if (text !== undefined) made.textContent = text
  return made
}

/** What a frame of a video looks like now, as a picture; nothing where it shows none. */
function grab(video: HTMLVideoElement | null): Promise<Blob | null> {
  return new Promise(done => {
    try {
      const wide = video?.videoWidth ?? 0, tall = video?.videoHeight ?? 0
      if (!video || !wide || !tall) { done(null); return }
      const scale = Math.min(1, STILL_SIDE / Math.max(wide, tall))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(wide * scale))
      canvas.height = Math.max(1, Math.round(tall * scale))
      const context = canvas.getContext('2d')
      if (!context) { done(null); return }
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const late = setTimeout(() => done(null), STILL_WAIT_MS)
      canvas.toBlob(blob => { clearTimeout(late); done(blob) }, 'image/jpeg', 0.82)
    } catch { done(null) }
  })
}

/** The opening picture of a chosen video; nothing where this device cannot show it. It is looked at, never played. */
function stillOf(media: Blob, type: string): Promise<Blob | null> {
  return new Promise(done => {
    let url = '', over = false
    const video = document.createElement('video')
    const end = (blob: Blob | null): void => {
      if (over) return
      over = true
      clearTimeout(late)
      try { video.removeAttribute('src'); video.load() } catch { /* nothing was loaded */ }
      if (url) { try { URL.revokeObjectURL(url) } catch { /* already let go */ } }
      done(blob)
    }
    const late = setTimeout(() => end(null), STILL_WAIT_MS)
    try {
      const plays = [type, ...(type === 'video/quicktime' ? ['video/mp4'] : [])].find(one => video.canPlayType(one) !== '')
      if (!plays) { end(null); return }
      video.muted = true
      video.preload = 'auto'
      video.setAttribute('playsinline', '')
      video.addEventListener('loadeddata', () => {
        try { video.currentTime = Math.min(0.1, (Number.isFinite(video.duration) ? video.duration : 1) / 2) } catch { end(null) }
      }, { once: true })
      video.addEventListener('seeked', () => { void grab(video).then(end) }, { once: true })
      video.addEventListener('error', () => end(null), { once: true })
      url = URL.createObjectURL(media.type === plays ? media : new Blob([media], { type: plays }))
      video.src = url
    } catch { end(null) }
  })
}

/** What a recording is, as its record will say: what the recorder said, else what the bytes are. */
function typeOf(kind: RecordedKind, said: string, bytes: Uint8Array): string {
  const family = kind === 'video' ? 'video' : 'audio'
  const plain = plainType(said)
  if (plain) return `${family}/${plain.split('/')[1]}`
  const container = clipContainerOf(bytes)
  return `${family}/${container === 'webm' ? 'webm' : container === 'mp3' ? 'mpeg' : container === 'wav' ? 'wav' : 'mp4'}`
}

const sigOf = (answer: ClipTakeKept): string =>
  typeof answer === 'string' ? answer : answer && answer.ok ? answer.sig : ''
const whyOf = (answer: ClipTakeKept): string =>
  answer && typeof answer === 'object' && !answer.ok ? String(answer.why ?? answer.refusal ?? '') : ''

const KEEP_REFUSED: Readonly<Record<string, ClipWord>> = Object.freeze({ large: 'refused.large', room: 'refused.room', empty: 'refused.empty' })
/** Each says what to choose instead, as every other refusal on the sheet does. */
const PICTURE_REFUSED: Readonly<Record<string, ClipWord>> = Object.freeze({ tooLarge: 'picture.refused.large', notPicture: 'picture.refused.kind', unreadable: 'picture.refused.unreadable' })
const RECORDING_REFUSED: Readonly<Record<string, ClipWord>> = Object.freeze({ blocked: 'blocked', missing: 'missing', inuse: 'inuse', empty: 'refused.empty' })

class Take<R extends ShownClip> implements ClipTake {
  readonly #ask: ClipTakeAsk<R>
  readonly #limits: ClipLimits
  readonly #page: RecordingPage
  readonly #shown = new ClipsShown()
  readonly #root: HTMLElement
  readonly #stageAt: HTMLElement
  readonly #say: HTMLElement
  readonly #waysAt: HTMLElement
  /** The keys rest on the sheet itself, because what was pressed went and nothing to press had come yet. */
  #adrift = false
  /** Watches what was made grow as it is drawn, so that what is said of it stays in sight. */
  #grown: ResizeObserver | null = null
  readonly #notes: HTMLElement
  readonly #file: HTMLInputElement
  readonly #before: Element | null

  #stage: Stage = 'ways'
  /** This page may record: the browser, its policy or the page's own header said so. */
  #can = false
  #facing: 'environment' | 'user' = 'environment'
  #recording: ClipRecording | null = null
  /** The recording under way, until it is kept or let go. */
  #pending: Promise<void> = Promise.resolve()
  /** Everything else that is being kept. */
  #settled: Promise<void> = Promise.resolve()
  /** The clip made here that the entry names. */
  #sig: string | null = null
  /** Kept, and not yet named by the entry. */
  #held: { readonly sig: string; readonly replaced?: string } | null = null
  /** Cleaned, and not yet kept. */
  #unkept: { readonly clip: ClipTaken; readonly media: Blob } | null = null
  #closed = false
  #leaving = false
  /** How many times the sheet has said that something was not kept. */
  #troubles = 0
  /** Taken off, with its "Undo" still on the sheet. */
  #undoable: string | null = null
  /** When Start was last pressed. */
  #startedAt = 0

  #live: HTMLVideoElement | null = null
  #ring: HTMLButtonElement | null = null
  #ringWord: HTMLElement | null = null
  #left: HTMLElement | null = null
  #still: Blob | null = null
  #grabbing = false

  constructor(ask: ClipTakeAsk<R>) {
    this.#ask = ask
    this.#limits = clipLimits(ask.stays)
    this.#page = ask.page ?? browserPage()
    this.#before = document.activeElement
    clipsStyled(ask.into)

    const what = clipWord(ask.kind)
    const root = this.#root = document.createElement('section')
    root.className = TAKE_CLASS
    root.tabIndex = -1
    root.dataset['kind'] = ask.kind
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', ask.called ? `${what}, ${ask.called}` : what)
    // Its own clicks and its own way out: a press here is never a press on the page under it.
    root.addEventListener('click', event => event.stopPropagation())
    root.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      void this.leave()
    })

    this.#stageAt = el('div', 'stage')
    this.#say = el('p', 'say')
    this.#say.setAttribute('role', 'status')
    this.#waysAt = el('div', 'ways')
    this.#notes = el('div', 'notes')
    const foot = el('div', 'foot')
    const done = el('button', 'done', clipWord('done'))
    done.type = 'button'
    done.addEventListener('click', () => { void this.leave() })
    foot.appendChild(done)

    const file = this.#file = document.createElement('input')
    file.type = 'file'
    file.accept = ACCEPT[ask.kind]
    file.hidden = true
    file.tabIndex = -1
    file.setAttribute('aria-hidden', 'true')
    file.addEventListener('change', () => {
      const chosen = file.files?.[0]
      // The same file may be chosen again after a refusal.
      try { file.value = '' } catch { /* it is its own */ }
      if (chosen) this.#run(() => this.#chosen(chosen))
    })

    // What is said stands under what was made, and over what may be done next.
    root.append(el('h2', 'title', what), el('p', 'called', ask.called), this.#stageAt, this.#say, this.#waysAt, this.#notes, foot, file)
    ask.into.appendChild(root)
    if (typeof ResizeObserver === 'function') {
      this.#grown = new ResizeObserver(() => this.#seen())
      this.#grown.observe(this.#stageAt)
    }
    this.#render()
    root.focus({ preventScroll: true })

    if (ask.kind === 'picture') {
      // One way only: it is opened at once, where the press that opened the sheet still counts. An entry that can take no more says so instead: no chooser, and no camera, is opened for a picture that would be thrown away.
      if (this.#room()) { try { file.click() } catch { /* the row is there to press */ } }
    } else {
      void mayRecord(ask.kind, this.#page).then(can => {
        if (this.#closed || !can) return
        this.#can = true
        if (this.#stage === 'ways' || this.#stage === 'kept') this.#render()
      }, () => { /* only the file is offered */ })
    }
  }

  // ── the contract ─────────────────────────────────────────────────────

  async stop(): Promise<void> {
    const recording = this.#recording
    if (recording) {
      const asking = recording.state === 'asking'
      recording.stop()
      if (asking) {
        // Nothing was recorded, and the answer may never come: it is not waited for.
        this.#recording = null
        this.#to(this.#resting())
      } else {
        await this.#pending
      }
    }
    await this.#settled
  }

  close(): void {
    if (this.#closed) return
    // Stopping keeps it: what was recorded still goes where the entry names it.
    this.#recording?.stop()
    this.#closed = true
    // Nothing here can put these back any more: the one whose "Undo" goes with the sheet, the one the entry never named.
    const undoable = this.#undoable
    this.#undoable = null
    if (undoable) this.#lost(undoable)
    if (this.#held) this.#lost(this.#held.sig)
    this.#grown?.disconnect()
    this.#grown = null
    this.#unlive()
    this.#shown.drop()
    const held = this.#root.contains(document.activeElement)
    this.#root.remove()
    const before = this.#before
    if (held && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
  }

  async leave(): Promise<boolean> {
    if (this.#closed) return true
    if (this.#leaving) return false
    this.#leaving = true
    const before = this.#troubles
    try { await this.stop() } catch { /* it leaves all the same */ }
    if (this.#closed) return true
    // What was being kept did not reach the entry: that is read before the sheet goes.
    if (this.#troubles !== before) {
      this.#leaving = false
      return false
    }
    this.close()
    this.#ask.away()
    return true
  }

  /** A clip nothing here can put back any more. */
  #lost(sig: string): void {
    try { this.#ask.gone?.([sig]) } catch { /* whoever keeps it sees to it */ }
  }

  // ── what is on the sheet ─────────────────────────────────────────────

  /** One thing after another: a second file is not cleaned over the first. */
  #run(work: () => Promise<void>): void {
    this.#settled = this.#settled.then(work).catch(() => { /* what failed was said on the sheet */ })
  }

  /** Where the sheet rests when nothing is under way. */
  #resting(): Stage { return this.#sig ? 'kept' : 'ways' }

  #to(stage: Stage): void {
    this.#stage = stage
    this.#render()
  }

  /** Say it, with one thing to press after it where there is one. */
  #tell(words: string, then?: { readonly word: string; act(): void }): void {
    // Whatever is said next takes an "Undo" off the sheet: what it would have put back is let go.
    const undoable = this.#undoable
    this.#undoable = null
    if (undoable) this.#lost(undoable)
    if (this.#closed) return
    this.#say.replaceChildren(...(words ? [document.createTextNode(words)] : []))
    if (then) {
      const act = el('button', 'undo', then.word)
      act.type = 'button'
      act.addEventListener('click', () => then.act())
      this.#say.append(' ', act)
    }
    this.#seen()
  }

  /** Say that something was not kept. A sheet asked to leave while it says so stays to be read. */
  #fail(words: string): void {
    this.#troubles++
    this.#tell(words)
  }

  /** Why a file was refused. What to choose instead is said for the sheet it was chosen on. */
  #refused(refusal: CleanRefusal): string {
    if (refusal !== 'kind') return clipWord(`refused.${refusal}`)
    return clipWord(this.#ask.kind === 'video' ? 'refused.kind.video' : 'refused.kind.voice')
  }

  /**
   * Where the sheet is longer than its room (a small phone, large text), what
   * matters now is brought into sight: while it records, the ring that stops
   * it and the time left; and what the sheet says.
   */
  #seen(): void {
    if (this.#closed) return
    const stage = this.#stage
    const recorder = stage === 'ready' || stage === 'asking' || stage === 'recording' ? this.#ring?.parentElement : null
    try { recorder?.scrollIntoView?.({ block: 'nearest' }) } catch { /* it stays where it is */ }
    if (!this.#say.firstChild) return
    try { this.#say.scrollIntoView?.({ block: 'nearest' }) } catch { /* it stays where it is */ }
  }

  #way(word: string, act: () => void): HTMLButtonElement {
    const way = el('button', 'way', word)
    way.type = 'button'
    way.addEventListener('click', act)
    return way
  }

  #render(): void {
    if (this.#closed) return
    const root = this.#root, stage = this.#stage
    const held = root.contains(document.activeElement)
    const parked = this.#adrift && document.activeElement === root
    root.dataset['stage'] = stage
    const recording = stage === 'ready' || stage === 'asking' || stage === 'recording'
    // From Start to Stop it is the same ring: only what it says changes.
    if (!(recording && this.#ring)) {
      if (!recording) { this.#unlive(); this.#live = null; this.#ring = this.#ringWord = this.#left = null }
      this.#stageAt.replaceChildren(...this.#parts(stage))
    }
    if (recording) this.#recorder()
    this.#noted()
    this.#seen()
    // What was pressed may be gone: the next thing to press is under the same finger, or key. While
    // there is nothing to press (it is being kept) the keys wait on the sheet, and go on from there.
    if (held && (parked || !root.contains(document.activeElement))) {
      const next = this.#ring ?? this.#stageAt.querySelector<HTMLElement>('button') ?? this.#waysAt.querySelector<HTMLElement>('button')
      this.#adrift = !next
      ;(next ?? root).focus({ preventScroll: true })
    }
  }

  #parts(stage: Stage): HTMLElement[] {
    const ask = this.#ask
    const ways = this.#waysAt
    ways.replaceChildren()
    // An entry that can take no more says so at this press: not after a file was chosen, and not after the ring is shown.
    const choose = (word: ClipWord = 'choose'): HTMLButtonElement => this.#way(clipWord(word), () => {
      if (!this.#room()) return
      try { this.#file.click() } catch { /* nothing opened */ }
    })
    const record = (word: ClipWord): HTMLButtonElement => this.#way(clipWord(word), () => { this.#tell(''); if (this.#room()) this.#to('ready') })
    const video = ask.kind === 'video'

    if (stage === 'busy') return []
    if (stage === 'ways') {
      if (this.#can) ways.appendChild(record(video ? 'film' : 'record'))
      ways.appendChild(choose())
      return []
    }
    if (stage === 'ready' || stage === 'asking' || stage === 'recording') {
      const parts: HTMLElement[] = []
      if (video) {
        const live = this.#live = el('video', 'live')
        live.muted = true
        live.autoplay = true
        live.setAttribute('playsinline', '')
        live.hidden = true
        parts.push(live)
      }
      const rec = el('div', 'rec')
      const ring = this.#ring = el('button', 'ring')
      ring.type = 'button'
      const svg = document.createElementNS(SVG, 'svg')
      svg.setAttribute('viewBox', '0 0 100 100')
      svg.setAttribute('aria-hidden', 'true')
      svg.setAttribute('focusable', 'false')
      const shapes: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
        ['circle', { 'cx': '50', 'cy': '50', 'r': '46', 'data-ring': 'track' }],
        ['circle', { 'cx': '50', 'cy': '50', 'r': '46', 'pathLength': '100', 'transform': 'rotate(-90 50 50)', 'data-ring': 'left' }],
        ['circle', { 'cx': '50', 'cy': '50', 'r': '30', 'data-ring': 'start' }],
        ['rect', { 'x': '34', 'y': '34', 'width': '32', 'height': '32', 'rx': '3', 'data-ring': 'stop' }],
      ]
      for (const [tag, attributes] of shapes) {
        const shape = document.createElementNS(SVG, tag)
        for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value)
        svg.appendChild(shape)
      }
      ring.appendChild(svg)
      ring.addEventListener('click', event => this.#ringPressed(event))
      this.#ringWord = el('span', 'ring-word')
      this.#ringWord.setAttribute('aria-hidden', 'true')
      this.#left = el('span', 'left')
      rec.append(ring, this.#ringWord, this.#left)
      parts.push(rec)
      if (video) {
        const turn = this.#way(clipWord('turn'), () => {
          this.#facing = this.#facing === 'environment' ? 'user' : 'environment'
          turn.setAttribute('aria-pressed', String(this.#facing === 'user'))
        })
        turn.setAttribute('aria-pressed', String(this.#facing === 'user'))
        turn.dataset['only'] = 'ready'
        ways.appendChild(turn)
      }
      const other = choose()
      other.dataset['only'] = 'ready'
      ways.appendChild(other)
      return parts
    }

    // Something was made: it is shown, and what may be done with it.
    const shown = el('div', 'shown')
    const sig = stage === 'held' ? this.#held?.sig : this.#sig
    // What was kept, never what was chosen: the clip's own element, whatever it is.
    if (sig) {
      shown.appendChild(this.#shown.node(sig, { read: ask.read, media: ask.media, ...(ask.still ? { still: ask.still } : {}) }))
    }
    if (stage === 'held') {
      const held = this.#held
      ways.appendChild(this.#way(clipWord('retry'), () => { if (held) this.#run(() => this.#name(held.sig, held.replaced)) }))
      return [shown]
    }
    if (stage === 'unkept') {
      const unkept = this.#unkept
      ways.appendChild(this.#way(clipWord('retry'), () => { if (unkept) this.#run(() => this.#keep(unkept.clip, unkept.media)) }))
      return []
    }
    if (this.#can && ask.kind !== 'picture') ways.appendChild(record('again'))
    // One sheet is one clip: what is chosen now takes the place of the one that is kept, and the row says so.
    ways.appendChild(choose('choose.again'))
    ways.appendChild(this.#way(clipWord('off'), () => this.#run(() => this.#takeOff())))
    return [shown]
  }

  /** What the sheet says of what is kept: how long, what is taken out, where it stays. */
  #noted(): void {
    const { kind, stays } = this.#ask
    const said = [clipWord('cleaned')]
    if (kind === 'picture') {
      // It has no length, and nobody is heard in it.
      said.push(clipWord(stays === 'device' ? 'note.device' : 'picture.note.hive'))
    } else {
      const seconds = this.#limits.seconds[kind]
      if (this.#can) {
        said.unshift(seconds % 60 === 0 && seconds >= 120
          ? clipWord('limit.voice', { count: seconds / 60 })
          : clipWord('limit.video', { count: seconds }))
      }
      said.push(clipWord(stays === 'device' ? 'note.device' : 'note.hive'))
    }
    if (this.#notes.childElementCount === said.length && said.every((words, at) => this.#notes.children[at]?.textContent === words)) return
    this.#notes.replaceChildren(...said.map(words => el('p', 'note', words)))
  }

  // ── recording ────────────────────────────────────────────────────────

  /** The ring and its word, as the recording stands. The same button from Start to Stop. */
  #recorder(): void {
    const stage = this.#stage, ring = this.#ring
    if (!ring) return
    const word = clipWord(stage === 'recording' ? 'stop' : stage === 'asking' ? 'busy' : 'start')
    ring.setAttribute('aria-label', word)
    if (this.#ringWord) this.#ringWord.textContent = word
    if (stage !== 'recording') {
      ring.style.removeProperty('--gone')
      if (this.#left) this.#left.textContent = ''
    }
    for (const only of this.#waysAt.querySelectorAll<HTMLElement>('[data-only]')) only.hidden = stage !== only.dataset['only']
  }

  #ringPressed(event?: MouseEvent): void {
    const recording = this.#recording
    if (this.#stage === 'ready') {
      this.#startedAt = Date.now()
      this.#start()
      return
    }
    // The second half of a double press is the press on Start again, not a second thought.
    if ((event?.detail ?? 0) > 1 || Date.now() - this.#startedAt < SAME_PRESS_MS) return
    if (this.#stage === 'asking') {
      // Given up before the browser was answered: whatever arrives is handed straight back.
      recording?.stop()
      this.#recording = null
      this.#to('ready')
      this.#fail(clipWord('refused.empty'))
      return
    }
    if (this.#stage === 'recording') recording?.stop()
  }

  /** The press on Start: here, and nowhere before, the browser asks. */
  #start(): void {
    const kind = this.#ask.kind
    const devices = this.#page.devices
    if (kind === 'picture' || !devices || !this.#room()) return
    this.#tell('')
    // Nothing that plays is heard into the take.
    silenceClips()
    this.#still = null
    const most = this.#limits.seconds[kind]
    const recording: ClipRecording = new ClipRecording({
      kind,
      limits: this.#limits,
      devices,
      facing: this.#facing,
      live: stream => {
        if (this.#recording !== recording || this.#closed) return
        this.#to('recording')
        if (this.#live) {
          this.#live.srcObject = stream
          this.#live.hidden = false
        }
      },
      tick: (run, left) => {
        if (this.#recording !== recording || this.#closed) return
        this.#ring?.style.setProperty('--gone', String(Math.max(0, Math.min(100, (run / most) * 100))))
        if (this.#left) this.#left.textContent = clipWord('left', { time: clipTime(Math.ceil(left)) })
        if (kind === 'video' && !this.#still && !this.#grabbing && run >= 0.4) {
          this.#grabbing = true
          void grab(this.#live).then(still => {
            this.#grabbing = false
            if (this.#recording === recording) this.#still = still
          })
        }
      },
    })
    this.#recording = recording
    this.#to('asking')
    this.#pending = recording.start()
      .then(recorded => this.#recorded(recording, kind, recorded))
      .catch(() => { /* what failed was said on the sheet */ })
  }

  async #recorded(recording: ClipRecording, kind: RecordedKind, recorded: Recorded): Promise<void> {
    const mine = this.#recording === recording
    if (mine) this.#recording = null
    this.#unlive()
    if (!recorded.ok) {
      // Given up before it began: the sheet already stands where it should.
      if (recorded.why === 'stopped' || !mine) return
      this.#to(recorded.why === 'empty' ? 'ready' : this.#resting())
      this.#fail(clipWord(RECORDING_REFUSED[recorded.why] ?? 'refused.empty'))
      return
    }
    const still = this.#still
    this.#still = null
    this.#to('busy')
    this.#tell(clipWord('busy'))
    let bytes: Uint8Array
    try { bytes = await clipBytes(recorded.media) } catch {
      this.#to(this.#resting())
      this.#fail(clipWord('refused.unreadable'))
      return
    }
    const cleaned = cleanClip(bytes, { maxBytes: this.#limits.bytes, recorded: true })
    if (!cleaned.ok) {
      this.#to(this.#resting())
      this.#fail(this.#refused(cleaned.refusal))
      return
    }
    const type = typeOf(kind, recorded.type || cleaned.type, cleaned.bytes)
    const seconds = Math.max(1, Math.min(this.#limits.seconds[kind], Math.round(recorded.seconds)))
    await this.#keep(
      { type, seconds, ...(kind === 'video' && still ? { still } : {}) },
      new Blob([cleaned.bytes as BlobPart], { type }),
    )
  }

  #unlive(): void {
    const live = this.#live
    if (!live) return
    try { live.srcObject = null } catch { /* it showed nothing */ }
    live.hidden = true
  }

  // ── choosing ─────────────────────────────────────────────────────────

  /** Whether the entry can take one more. A take that replaces another always can. */
  #room(): boolean {
    if (this.#sig) return true
    const count = this.#ask.full?.() ?? 0
    if (count <= 0) return true
    this.#fail(clipWord('refused.full', { count }))
    return false
  }

  async #chosen(file: Blob): Promise<void> {
    const kind = this.#ask.kind
    // An entry that can take no more says so before anything is read or drawn.
    if (!this.#room()) return
    this.#to('busy')
    this.#tell(clipWord('busy'))
    if (kind === 'picture') {
      let drawn: ClipPictureDrawn
      try { drawn = await (this.#ask.draws ?? clipPictureDrawn)(file, this.#limits.picture) } catch { drawn = { ok: false, refusal: 'unreadable' } }
      if (!drawn.ok) {
        this.#to(this.#resting())
        this.#fail(clipWord(PICTURE_REFUSED[drawn.refusal] ?? 'picture.refused.unreadable'))
        return
      }
      // What is kept is what was drawn, never the file that was chosen. A picture has no length.
      await this.#keep({ type: drawn.type, ...(drawn.still ? { still: drawn.still } : {}) }, drawn.media)
      return
    }
    const chosen = await cleanChosen(file, { kind, maxBytes: this.#limits.bytes })
    if (!chosen.ok) {
      this.#to(this.#resting())
      this.#fail(this.#refused(chosen.refusal))
      return
    }
    const still = kind === 'video' ? await stillOf(chosen.media, chosen.type) : null
    await this.#keep({ type: chosen.type, seconds: chosen.seconds, ...(still ? { still } : {}) }, chosen.media)
  }

  // ── keeping ──────────────────────────────────────────────────────────

  async #keep(clip: ClipTaken, media: Blob): Promise<void> {
    this.#to('busy')
    this.#tell(clipWord('busy'))
    let answer: ClipTakeKept
    try { answer = await this.#ask.keep(clip, media) } catch { answer = null }
    const sig = sigOf(answer)
    if (!sig) {
      const why = whyOf(answer)
      // A picture that is too large is said as pictures are: there is no shorter one to choose.
      const refused: ClipWord | undefined = why === 'large' && this.#ask.kind === 'picture' ? 'picture.refused.large' : KEEP_REFUSED[why]
      if (refused) {
        this.#unkept = null
        this.#to(this.#resting())
        this.#fail(clipWord(refused))
        return
      }
      // It is still here, cleaned: keeping is tried again, nothing is recorded twice.
      this.#unkept = { clip, media }
      this.#to('unkept')
      this.#fail(clipWord('held'))
      return
    }
    this.#unkept = null
    // The entry names this very one already, here or at another place, and it is not this sheet's own take: it is the entry's, so it is not asked for again (it would refuse, or say yes to nothing new), nothing is said to be kept, and nothing of it is let go.
    let elsewhere = false
    try { elsewhere = sig !== this.#sig && this.#ask.named?.(sig) === true } catch { elsewhere = false }
    if (elsewhere) {
      this.#to(this.#resting())
      this.#fail(clipWord('refused.twice'))
      return
    }
    await this.#name(sig, this.#sig ?? undefined)
  }

  /** Ask the entry to name it. Only its yes is "Kept." */
  async #name(sig: string, replaced?: string): Promise<void> {
    this.#to('busy')
    this.#tell(clipWord('busy'))
    let named = false
    try { named = (await this.#ask.kept(sig, replaced && replaced !== sig ? replaced : undefined)) === true } catch { named = false }
    if (!named) {
      // The sheet went while this was asked: nobody is left to try again, and no entry names it.
      if (this.#closed) { this.#lost(sig); return }
      this.#held = { sig, ...(replaced ? { replaced } : {}) }
      this.#to('held')
      this.#fail(clipWord('held'))
      return
    }
    this.#held = null
    if (replaced && replaced !== sig) {
      this.#shown.forget(replaced)
      // Recorded over: the entry names the new one, and nothing puts the old one back.
      this.#lost(replaced)
    }
    this.#sig = sig
    this.#to('kept')
    this.#tell(clipWord('kept'))
  }

  async #takeOff(): Promise<void> {
    const sig = this.#sig
    if (!sig) return
    this.#shown.stop()
    let answer: unknown
    try { answer = await this.#ask.off(sig) } catch { answer = false }
    // The entry still names it: it stays as it is.
    if (answer === false) return
    this.#sig = null
    this.#to('ways')
    this.#tell(clipWord(this.#ask.posted ? 'off.posted' : 'off.done'), {
      word: clipWord('undo'),
      act: () => {
        // It is being put back: it is not let go.
        this.#undoable = null
        this.#run(() => this.#name(sig))
      },
    })
    this.#undoable = sig
  }
}

/**
 * Open the sheet a clip is made on. It stands in `into` until `close()`, or
 * until the person presses Done (then `away()` is told, after it closed).
 */
export function openClipTake<R extends ShownClip = ShownClip>(ask: ClipTakeAsk<R>): ClipTake {
  return new Take(ask)
}
