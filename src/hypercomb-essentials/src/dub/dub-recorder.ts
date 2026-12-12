// dub/dub-recorder.ts
//
// THE MANAGE EDITOR: one sentence, its words, and its voice.
//
// It opens when a sentence is pressed in Manage (dub.drone.ts), CENTERED ABOVE
// THE VIEWER and never over it (jwize, 2026-11-11: "this is in the way of the
// presentation ... when a host is editing it should be centered above the
// viewer"): a compact strip pinned to the top centre of the window, over the
// page's menus, so the figure and the words stay in full view while a take is
// made. It is pinned and not placed in the page's flow because a presentation
// page is a fixed grid that fills the window: anything added to it lands in a
// new row under the scene and squeezes the picture (seen in a real page). It
// is not a dialog: the page behind it stays usable.
//
// OBVIOUS BY ITS SHAPE (jwize, 2026-12-08: "make it incredibly user friendly
// and obvious how to use when you're in manage mode"). Top to bottom:
//   - where you are: ‹ Sentence 3 of 9 ›, and Done, the one way out of Manage;
//   - the words, with Edit words (or press them);
//   - what plays now: the page's voice, your recording, a take the audio API
//     made in your voice, or a soundbank's, and whether it still says the
//     words shown;
//   - one filled button, the next thing to do (Record, Stop, Keep and next,
//     Save the words...), and the other choices as plain words.
// Nothing is shown disabled: what cannot be done here is not shown. No line
// tells you how to use it; a line speaks only to say what happened.
//
// NOTHING IS THROWN AWAY BY ACCIDENT. A take you have not kept, or words you
// have not saved, hold every way out (Done, the arrows, another sentence,
// Escape, `dub off`): the strip asks, and only the plain words Throw away
// discard. Escape takes the question away and leaves the work in hand.
//
// Keys inside the strip are its own (the page steps scenes on the arrows and
// plays on space): Space records and stops; the arrows step sentences, or move
// the cursor while a take is read or heard; Escape unwinds one level at a time
// and, at rest, is Done. The strip is `data-escape-local`, so the hive's own
// Escape (leave the website, close what covers the hive) stands aside.
//
// While a take is recorded the cursor moves through the words at reading
// pace, karaoke style, so reading with it gives a take about as long as the
// scene expects; a press on a word puts the cursor there.
//
// DICTATE, ADD, VOICE (jwize, 2026-12-02: "edit the lines ... dictate and
// record our voice to potentially use our own audio or voiceover"; "use our
// audio API and be able to update the sounds to our new text changes as well
// or add our own recordings"). Dictation listens only while Dictate is on;
// nothing listens to a recording (the browser's recognizer may send what it
// hears to its maker, so it runs only when asked).
//
// Framework-free DOM, loaded on the first press (never at boot).

import { foldSentence, karaoke, readingSeconds, wordAt, type KaraokeWord } from './dub-bank.js'
import { secondsOf, type VoicedAll, type VoiceOutcome } from './dub-voice.js'

/** What plays for the sentence now. `none`: the page has no voice for it and
 *  no take answers it. */
export interface SoundNow {
  readonly sound: 'page' | 'none' | 'yours' | 'ai' | 'bank'
  readonly seconds: number
  readonly stale: boolean
}

export interface DubRecorderAsk {
  /** The sentence's name: an ask for the sentence already open changes nothing. */
  readonly key: string
  /** The sentence as the page shows it now. */
  readonly say: string
  /** The words the page was built with (the same as `say` unless reworded). */
  readonly original: string
  /** Where the sentence stands in its scene. */
  readonly at: number
  readonly of: number
  /** The page moved by itself (its arrows, its ticks) while managing: followed
   *  at rest only, and never takes the focus. */
  readonly follow?: boolean
  /** Whether the page has a voice of its own for this sentence (false: a take
   *  put down leaves it silent). */
  readonly voiced?: boolean
  /** The take that plays for this sentence when the editor opened ('' for none). */
  readonly kept: string
  /** The take that plays for this sentence now (it changes when one is kept). */
  readonly current?: () => string
  /** What plays for the sentence now, and whether it says the words shown. */
  readonly sound?: () => SoundNow
  /** The scene that asked. The editor closes when it leaves the page. */
  readonly above: Element | null
  /** Move to the sentence `delta` away, through the page's own sentence
   *  buttons (the page moves, then asks again). `step(0)` puts the page back
   *  on this sentence. */
  readonly step?: (delta: number) => void
  /** Leave Manage. */
  readonly done?: () => void
  /** Whether the audio API can be asked (your OpenRouter key is here). */
  readonly canVoice?: () => boolean
  readonly t: (key: string, fallback: string, params?: Record<string, string | number>) => string
  /** Keep a take, with the words it was read from, and who made it when it was not you. */
  readonly keep: (take: Blob, seconds: number, text: string, made?: string) => Promise<boolean>
  /** Keep new words for the sentence (the page's own words put them down). */
  readonly reword: (text: string) => Promise<boolean>
  /** Put the kept take down: the page plays the voice it was built with. */
  readonly originalVoice: () => Promise<boolean>
  /** Say the words through the audio API in your voice. Nothing is kept. */
  readonly voice?: (text: string) => Promise<VoiceOutcome>
  /** What a voiced take is kept as made by. */
  readonly made?: string
  /** Keep a recording of yours as the voice the audio API speaks in. */
  readonly setSample?: (take: Blob, seconds: number) => Promise<boolean>
  /** How many sentences of this scene have changed words and no sound of them. */
  readonly unvoiced?: () => Promise<number>
  /** Voice and keep every one of those; `stop` is asked between sentences. */
  readonly voiceUnvoiced?: (progress: (done: number, of: number) => void, stop: () => boolean) => Promise<VoicedAll>
}

const STYLE_ID = 'hc-dub-style'
// Cold and quiet: a steel hairline, one honey control at a time, plain words
// for the rest. Radii from the shape ladder (control 2, floating 4).
const STYLE = `
.hc-dub{position:fixed;top:.5rem;left:0;right:0;z-index:2147483000;display:flex;justify-content:center;padding:0 .75rem;pointer-events:none;font:.95rem/1.45 system-ui,sans-serif;color:#e8eef3;text-align:left}
.hc-dub-card{pointer-events:auto;box-sizing:border-box;width:min(46rem,100%);max-height:34vh;overflow:auto;padding:.55rem 1rem .7rem;background:#11161c;border:1px solid rgba(255,255,255,.14);border-radius:var(--hc-radius-floating,4px);box-shadow:0 12px 40px rgba(0,0,0,.5)}
.hc-dub-card:focus{outline:none}
.hc-dub button{font:inherit;color:inherit;cursor:pointer}
.hc-dub button[hidden],.hc-dub [hidden]{display:none!important}
.hc-dub button:focus-visible,.hc-dub textarea:focus-visible,.hc-dub-word:focus-visible{outline:2px solid #7eb6d6;outline-offset:1px}
.hc-dub-head{display:flex;align-items:center;gap:.75rem;margin:0 0 .35rem;font:.75rem/1.4 ui-monospace,"Cascadia Code",Consolas,monospace;letter-spacing:.04em;color:#8b94a1}
.hc-dub-nav{display:flex;align-items:center;gap:.15rem}
.hc-dub-arrow{width:1.7rem;height:1.5rem;padding:0;border:1px solid transparent;border-radius:var(--hc-radius-control,2px);background:none;color:#b4bcc6;font-size:1rem;line-height:1}
.hc-dub-arrow:hover{border-color:rgba(255,255,255,.14);color:#e8eef3}
.hc-dub-arrow.end{visibility:hidden}
.hc-dub-where{padding:0 .3rem;white-space:nowrap}
.hc-dub-fill{flex:1}
.hc-dub-link{padding:.15rem .1rem;border:0;background:none;color:#b4bcc6;text-decoration:none;white-space:nowrap}
.hc-dub-link:hover{color:#e8eef3;text-decoration:underline;text-underline-offset:3px}
.hc-dub-head .hc-dub-link{font:inherit;letter-spacing:inherit}
.hc-dub-head .hc-dub-done{color:#f0c050}
.hc-dub-say{display:flex;align-items:baseline;gap:.75rem;margin:0 0 .45rem;padding:.1rem 0 .1rem .65rem;border-left:2px solid #e0a520}
.hc-dub-words{flex:1;margin:0;font-size:1.2rem;line-height:1.45;border-radius:var(--hc-radius-control,2px)}
.hc-dub-words.editable{cursor:text}
.hc-dub-words.editable:hover{box-shadow:0 0 0 1px rgba(255,255,255,.14)}
.hc-dub-word{border-radius:var(--hc-radius-control,2px);color:#eef1f4;transition:color .12s}
.hc-dub-words.walking .hc-dub-word{color:#7d8f9d;cursor:pointer}
.hc-dub-words.walking .hc-dub-word.said{color:#eef1f4}
.hc-dub-words.walking .hc-dub-word.now{color:#f0c050}
.hc-dub-edit{box-sizing:border-box;display:block;width:100%;min-height:4.5rem;margin:0 0 .6rem;padding:.55rem .7rem;font:inherit;font-size:1.2rem;line-height:1.45;color:#eef1f4;background:#0a0e12;border:1px solid rgba(255,255,255,.2);border-radius:var(--hc-radius-control,2px);resize:vertical}
.hc-dub-sound{display:flex;align-items:baseline;flex-wrap:wrap;gap:.2rem .6rem;margin:0 0 .55rem;padding-top:.45rem;border-top:1px solid rgba(255,255,255,.1);font-size:.85rem;color:#b4bcc6}
.hc-dub-label{font:.7rem/1.4 ui-monospace,"Cascadia Code",Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:#8b94a1}
.hc-dub-value{color:#eef1f4}
.hc-dub-stale{color:#f0c050}
.hc-dub-faint{color:#8b94a1}
.hc-dub-dot{display:inline-block;width:.55em;height:.55em;margin-right:.35em;border-radius:var(--hc-radius-round,50%);background:#d9605a}
.hc-dub-time{font-variant-numeric:tabular-nums}
.hc-dub-acts{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem}
.hc-dub-lead{padding:.32rem .85rem;border:1px solid #e0a520;border-radius:var(--hc-radius-control,2px);background:#e0a520;color:#15181c!important;font-weight:500}
.hc-dub-lead:hover{background:#f0c050;border-color:#f0c050}
.hc-dub-lead.live{background:#d9605a;border-color:#d9605a}
.hc-dub-state{margin:.45rem 0 0;font-size:.85rem;color:#b4bcc6}
.hc-dub-state:empty{margin:0}
.hc-dub-state.held{color:#f0c050}
.hc-dub-state.error{color:#ff9d8a}
@media (max-width:36rem){.hc-dub-head{flex-wrap:wrap;row-gap:.2rem}.hc-dub-head [data-role=voice-all],.hc-dub-head [data-role=stop-all]{order:5;flex-basis:100%;white-space:normal;text-align:left}}
@media (prefers-reduced-motion: reduce){.hc-dub-word{transition:none}}
`

const installStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLE
  document.head.append(style)
}

/** The first container the browser can record sound into, or '' for its own. */
export const takeType = (supports: (type: string) => boolean): string =>
  ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => supports(type)) ?? ''

/** Words compared as said: case, punctuation and spacing aside. */
export const sameWords = (a: string, b: string): boolean => {
  const plain = (text: string): string => foldSentence(text).toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, '').replace(/\s+/g, ' ').trim()
  return plain(a) === plain(b)
}

/** A recording of your own long enough to copy your voice from. */
export const SAMPLE_MIN_SECONDS = 10

// ── hearing words (the browser's own speech recognition, for Dictate only) ──

type Heard = { readonly transcript: string }
type HeardResult = ArrayLike<Heard> & { readonly isFinal: boolean }
type Recognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: { readonly results: ArrayLike<HeardResult> }) => void) | null
  onerror: ((event: { readonly error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

const recognitionType = (): (new () => Recognition) | null => {
  const scope = globalThis as unknown as Record<string, unknown>
  return (scope['SpeechRecognition'] ?? scope['webkitSpeechRecognition'] ?? null) as (new () => Recognition) | null
}

/** Whether this browser can turn speech into words here. */
export const canDictate = (): boolean => !!recognitionType()

/** Whether this browser can record from a microphone here. */
const canMic = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

/** Listen until stopped. `heard` gets everything said so far, the words still
 *  being made out included; `ended` is called once, when listening is over. */
const listen = (heard: (text: string) => void, ended: (error: string) => void): Recognition | null => {
  const Type = recognitionType()
  if (!Type) return null
  const recognition = new Type()
  recognition.continuous = true
  recognition.interimResults = true
  recognition.lang = document.documentElement.lang || navigator.language || 'en-US'
  let error = ''
  recognition.onresult = event => {
    let said = ''
    for (let index = 0; index < event.results.length; index++) said += ` ${event.results[index]?.[0]?.transcript ?? ''}`
    heard(foldSentence(said))
  }
  recognition.onerror = event => { error = String(event?.error ?? 'error') }
  recognition.onend = () => ended(error)
  try { recognition.start() } catch { return null }
  return recognition
}

/** The voice-start event every presentation player answers by stopping: a
 *  take heard or recorded here hushes the page's own voice, and the page's
 *  voice starting hushes a take heard here. */
const VOICE_START = 'hc-voice-start'
const hub = (): Window => { try { return window.top && window.top.document ? window.top : window } catch { return window } }

/** The editor that is open, if any. */
type Strip = {
  /** Show this ask: changes nothing for the sentence already open, holds a
   *  move while work is in hand, and otherwise re-seats the strip in place. */
  readonly adopt: (ask: DubRecorderAsk) => void
  /** Leave, or hold while work is in hand: false means it asked, and `then`
   *  runs once the question is answered with Keep or Throw away. */
  readonly leave: (then: () => void) => boolean
  readonly dismiss: () => void
  /** Show the first ask, once the strip is the one open. */
  readonly open: () => void
}
let strip: Strip | null = null

/** Open the editor on one sentence, or move the open one to it. */
export const openDubRecorder = (ask: DubRecorderAsk): void => {
  if (strip) { strip.adopt(ask); return }
  strip = makeStrip(ask)
  strip.open()
}

/** Leave Manage's editor. True when it closed (or none was open); false when
 *  it holds a take not kept or words not saved and is asking about them —
 *  `then` runs once the answer lets it leave. */
export const leaveDubRecorder = (then: () => void): boolean => {
  if (!strip) return true
  if (!strip.leave(then)) return false
  strip.dismiss()
  return true
}

/** Close the editor if it is open (the page went away). Work in hand goes with it. */
export const closeDubRecorder = (): void => { strip?.dismiss() }

const makeStrip = (first: DubRecorderAsk): Strip => {
  installStyle()
  let ask = first
  const t = (key: string, fallback: string, params?: Record<string, string | number>): string => ask.t(key, fallback, params)

  const root = document.createElement('div')
  root.className = 'hc-dub'
  root.setAttribute('role', 'region')
  root.setAttribute('data-escape-local', '')
  const card = document.createElement('div')
  card.className = 'hc-dub-card'
  // Where the focus rests when nothing in the strip can take it.
  card.tabIndex = -1

  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
    const made = document.createElement(tag)
    made.className = className
    if (text) made.textContent = text
    return made
  }
  const button = (className: string, role: string): HTMLButtonElement => {
    const made = element('button', className)
    made.type = 'button'
    made.dataset['role'] = role
    return made
  }

  // ── where you are, and the way out ────────────────────────────────────────
  const head = element('div', 'hc-dub-head')
  const nav = element('div', 'hc-dub-nav')
  const previous = button('hc-dub-arrow', 'previous')
  previous.textContent = '‹'
  const where = element('span', 'hc-dub-where')
  const next = button('hc-dub-arrow', 'next')
  next.textContent = '›'
  nav.append(previous, where, next)
  const voiceAll = button('hc-dub-link', 'voice-all')
  const stopAll = button('hc-dub-link', 'stop-all')
  const done = button('hc-dub-link hc-dub-done', 'done')
  head.append(nav, element('span', 'hc-dub-fill'), voiceAll, stopAll, done)

  // ── the words ─────────────────────────────────────────────────────────────
  const sayRow = element('div', 'hc-dub-say')
  const line = element('p', 'hc-dub-words')
  const editWords = button('hc-dub-link', 'edit-words')
  sayRow.append(line, editWords)
  const edit = element('textarea', 'hc-dub-edit')

  // ── what plays now ────────────────────────────────────────────────────────
  const soundRow = element('p', 'hc-dub-sound')
  const soundLabel = element('span', 'hc-dub-label')
  const soundValue = element('span', 'hc-dub-value')
  const soundTail = element('span', '')
  const dot = element('span', 'hc-dub-dot')
  dot.setAttribute('aria-hidden', 'true')
  const time = element('span', 'hc-dub-time')
  const play = button('hc-dub-link', 'play')
  soundRow.append(soundLabel, soundValue, soundTail, play)

  // ── the next thing to do, and the other choices ───────────────────────────
  const acts = element('div', 'hc-dub-acts')
  const lead = button('hc-dub-lead', 'lead')
  const recordWord = button('hc-dub-link', 'record')
  const addFile = button('hc-dub-link', 'add')
  const voiceIt = button('hc-dub-link', 'voice')
  const original = button('hc-dub-link', 'original')
  const throwAway = button('hc-dub-link', 'throw-away')
  /** The question's own way back: the work stays in hand (Escape does the same). */
  const stayWord = button('hc-dub-link', 'stay')
  const asSample = button('hc-dub-link', 'as-sample')
  const dictate = button('hc-dub-link', 'dictate')
  const pageWords = button('hc-dub-link', 'page-words')
  const cancelWords = button('hc-dub-link', 'cancel')
  acts.append(lead, recordWord, addFile, voiceIt, original, asSample, dictate, pageWords, cancelWords, throwAway, stayWord)

  const state = element('p', 'hc-dub-state')
  state.setAttribute('role', 'status')

  // A recording of your own, from a file: it is the take in hand.
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = 'audio/*'
  picker.hidden = true

  card.append(head, sayRow, edit, soundRow, acts, state, picker)
  root.append(card)

  // ── the sentence's state ──────────────────────────────────────────────────
  /** The words as they stand now, and the pace a take of them is guided at. */
  let text = ''
  let words: KaraokeWord[] = []
  let spans: HTMLSpanElement[] = []
  /** A take kept for this sentence, as the page plays it ('' for none). */
  let kept = ''
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let recordingFrom = 0
  let take: Blob | null = null
  let takeSeconds = 0
  let takeUrl = ''
  /** Who made the take in hand: '' for you, else the audio API. */
  let takeMade = ''
  /** The file a take in hand was added from, for its name. */
  let takeFile = ''
  let dictation: Recognition | null = null
  let player: HTMLAudioElement | null = null
  let editing = false
  /** A save is under way: presses wait for it. */
  let busy = false
  /** The audio API is voicing this sentence, or every changed one. */
  let voicingOne = false
  let voicingAll = false
  let stopVoicingAll = false
  /** How many of this scene's sentences have changed words and no sound of them. */
  let unvoicedCount = 0
  /** A way out: what runs once it may go, whether the page already moved to
   *  another sentence (put back if you stay), and whether it leaves Manage (a
   *  later press on a sentence never turns that into a move). */
  type Way = { readonly then: () => void; readonly moved: boolean; readonly leaving: boolean }
  /** A way out asked for while work is in hand: the question is showing. */
  let held: (Way & { readonly kind: 'take' | 'words' }) | null = null
  /** A way out asked for while a take was being made (recorded, or voiced by
   *  the audio API): asked about once the take is in hand. */
  let afterTake: Way | null = null
  /** A way out of Manage asked for while a save was under way: it goes, or
   *  asks, once the save is done. */
  let afterSave: Way | null = null
  /** The microphone is being asked for: another press waits for it. */
  let starting = false
  let hadFocus = false

  const me = {}
  const say = (message: string, kind: '' | 'held' | 'error' = ''): void => {
    state.textContent = message
    state.classList.toggle('held', kind === 'held')
    state.classList.toggle('error', kind === 'error')
  }
  const hasNext = (): boolean => !!ask.step && ask.at < ask.of - 1
  const walking = (): boolean => !!recorder || !!(player && !player.paused)
  const dirtyWords = (): boolean => editing && foldSentence(edit.value) !== text
  const secondsText = (seconds: number): string => t('dub.seconds', '{seconds} s', { seconds: seconds.toFixed(1) })
  const soundNow = (): SoundNow => ask.sound?.() ?? { sound: kept ? 'yours' : 'page', seconds: 0, stale: false }

  // ── the cursor ────────────────────────────────────────────────────────────
  let cursor = 0
  let frame = 0
  /** Seconds into the sentence the cursor's clock started from, and when. */
  let clockFrom = 0
  let clockAt = 0
  let clock: (() => number) | null = null
  const paint = (now: number): void => {
    spans.forEach((span, index) => {
      span.classList.toggle('said', index < now)
      span.classList.toggle('now', index === now)
    })
  }
  const tick = (): void => {
    if (!clock) return
    cursor = wordAt(words, clock())
    paint(cursor)
    if (recorder) time.textContent = clockText()
    frame = requestAnimationFrame(tick)
  }
  const run = (from: () => number): void => { cancelAnimationFrame(frame); clock = from; frame = requestAnimationFrame(tick) }
  const rest = (): void => { cancelAnimationFrame(frame); clock = null }
  const clockText = (): string => {
    const seconds = Math.max(0, Math.floor((performance.now() - recordingFrom) / 1000))
    return t('dub.recording-now', 'Recording {time}', { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` })
  }
  /** Put the cursor on a word. While a take is running the walk carries on from there. */
  const moveTo = (index: number): void => {
    if (!words.length) return
    cursor = Math.max(0, Math.min(words.length - 1, index))
    if (player && !player.paused) { try { player.currentTime = words[cursor]!.from } catch { /* not seekable yet */ } }
    else if (recorder) { clockFrom = words[cursor]!.from; clockAt = performance.now() }
    paint(cursor)
  }
  /** Lay the sentence out a word at a time, timed across `seconds`. */
  const layout = (seconds: number): void => {
    words = karaoke(text, seconds)
    line.replaceChildren()
    spans = words.map((word, index) => {
      const span = document.createElement('span')
      span.className = 'hc-dub-word'
      span.textContent = word.word
      span.addEventListener('click', () => { if (walking()) moveTo(index) })
      line.append(span, document.createTextNode(' '))
      return span
    })
  }
  // At rest the words are the way to change them; while a take walks, a press
  // on a word puts the cursor there.
  line.addEventListener('click', () => { if (!walking() && canEditWords()) beginEdit() })

  // ── what is shown ─────────────────────────────────────────────────────────
  type Lead = { readonly label: string; readonly live?: boolean; readonly record?: boolean; readonly add?: boolean; readonly act: () => void } | null
  const canEditWords = (): boolean => !editing && !take && !recorder && !dictation && !busy && !voicingOne && !voicingAll && !held
  const leadOf = (): Lead => {
    // The question's answer: the way out it holds is read once the save is
    // done, so a Done or a move asked for meanwhile is the one that goes.
    if (held) return held.kind === 'take'
      ? { label: t('dub.keep', 'Keep this take'), act: () => keepTake() }
      : { label: t('dub.save-words', 'Save the words'), act: () => setWords(edit.value) }
    if (recorder) return { label: t('dub.stop', 'Stop'), live: true, act: stop }
    if (dictation) return { label: t('dub.dictate-stop', 'Stop dictating'), live: true, act: stopDictation }
    if (voicingOne || voicingAll) return null
    if (editing) return { label: t('dub.save-words', 'Save the words'), act: () => setWords(edit.value) }
    if (take) return hasNext()
      ? { label: t('dub.keep-next', 'Keep and next'), act: () => keepTake(() => ask.step?.(1)) }
      : { label: t('dub.keep', 'Keep this take'), act: () => keepTake() }
    const now = soundNow()
    if ((now.sound === 'yours' || now.sound === 'ai') && !now.stale) return hasNext()
      ? { label: t('dub.next', 'Next sentence'), act: () => ask.step?.(1) }
      : { label: t('dub.done', 'Done'), act: leaveManage }
    return canMic()
      ? { label: t('dub.record', 'Record'), record: true, act: () => { void start() } }
      : { label: t('dub.add', 'Add a recording'), add: true, act: () => picker.click() }
  }
  let leadAct: (() => void) | null = null

  const render = (): void => {
    const focusWasIn = hadFocus && root.contains(document.activeElement)
    const resting = !recorder && !dictation && !voicingOne && !voicingAll && !held
    const now = soundNow()
    const mic = canMic()
    const ai = !!ask.voice && (ask.canVoice?.() ?? true)

    // where you are
    root.setAttribute('aria-label', t('dub.title', 'Edit this sentence'))
    where.textContent = t('dub.where', 'Sentence {at} of {of}', { at: ask.at + 1, of: ask.of })
    nav.hidden = false
    previous.hidden = next.hidden = !ask.step || !resting || editing
    previous.classList.toggle('end', ask.at <= 0)
    next.classList.toggle('end', !hasNext())
    previous.setAttribute('aria-label', t('dub.previous', 'Previous sentence'))
    next.setAttribute('aria-label', t('dub.next', 'Next sentence'))
    voiceAll.hidden = !resting || editing || !!take || !unvoicedCount || !ask.voiceUnvoiced || !ai
    voiceAll.textContent = t('dub.voice-all', unvoicedCount === 1 ? 'Voice 1 changed sentence with AI' : 'Voice {count} changed sentences with AI', { count: unvoicedCount })
    stopAll.hidden = !voicingAll
    stopAll.textContent = t('dub.stop', 'Stop')
    // The way out stays while a voice is made (it finishes, then asks); while
    // a take is recorded or words dictated, Stop comes first.
    done.hidden = !!recorder || !!dictation
    done.textContent = t('dub.done', 'Done')

    // the words
    sayRow.hidden = editing
    edit.hidden = !editing
    line.classList.toggle('walking', walking())
    line.classList.toggle('editable', canEditWords())
    editWords.hidden = !canEditWords()
    editWords.textContent = t('dub.edit', 'Edit words')
    edit.setAttribute('aria-label', t('dub.words-label', 'The words of sentence {at}', { at: ask.at + 1 }))

    // what plays now
    soundRow.hidden = editing
    soundTail.className = ''
    soundTail.textContent = ''
    play.hidden = true
    if (recorder) {
      soundLabel.textContent = ''
      time.textContent = clockText()
      soundValue.replaceChildren(dot, time)
    } else if (take) {
      soundLabel.textContent = t('dub.new-take', 'New take')
      const who = takeMade ? t('dub.sound.ai', 'AI, in your voice') : takeFile || t('dub.sound.yours', 'Your recording')
      soundValue.textContent = takeSeconds ? `${who} · ${secondsText(takeSeconds)}` : who
      soundTail.className = 'hc-dub-faint'
      soundTail.textContent = t('dub.not-kept-yet', 'not kept yet')
      play.hidden = false
    } else {
      soundLabel.textContent = t('dub.now-plays', 'Now plays')
      const names: Record<SoundNow['sound'], string> = {
        page: t('dub.sound.page', 'The page\'s voice'),
        none: t('dub.sound.none', 'No voice yet'),
        yours: t('dub.sound.yours', 'Your recording'),
        ai: t('dub.sound.ai', 'AI, in your voice'),
        bank: t('dub.sound.bank', 'A soundbank'),
      }
      soundValue.textContent = now.seconds ? `${names[now.sound]} · ${secondsText(now.seconds)}` : names[now.sound]
      if (now.stale && now.sound !== 'none') { soundTail.className = 'hc-dub-stale'; soundTail.textContent = t('dub.stale', 'says the earlier words') }
      play.hidden = !kept || voicingOne || voicingAll
    }
    play.textContent = player && !player.paused ? t('dub.stop', 'Stop') : t('dub.play', 'Play')

    // the next thing to do
    const chosen = leadOf()
    leadAct = chosen?.act ?? null
    lead.hidden = !chosen
    lead.textContent = chosen?.label ?? ''
    lead.classList.toggle('live', !!chosen?.live)
    const atRest = resting && !editing && !take
    const ownTake = (now.sound === 'yours' || now.sound === 'ai') && !!kept
    recordWord.hidden = !mic || !((atRest && !chosen?.record) || (take && !held))
    recordWord.textContent = take || ownTake ? t('dub.again', 'Record again') : t('dub.record', 'Record')
    // Hidden only where it is the filled button already.
    addFile.hidden = !atRest || !!chosen?.add
    addFile.textContent = t('dub.add', 'Add a recording')
    voiceIt.hidden = !atRest || !ai
    voiceIt.textContent = t('dub.voice', 'Voice it with AI')
    voiceIt.title = t('dub.voice-hint', 'Your words, said in your voice through the audio API (OpenRouter, your key)')
    original.hidden = !atRest || !kept
    original.textContent = ask.voiced === false ? t('dub.remove-take', 'Remove this take') : t('dub.original', "Use the page's voice")
    asSample.hidden = !take || !!held || !!takeMade || !ask.setSample || !ai || takeSeconds < SAMPLE_MIN_SECONDS
    asSample.textContent = t('dub.as-sample', 'Use as my voice sample')
    asSample.title = t('dub.as-sample-hint', 'Voice it with AI speaks in the voice of this recording')
    dictate.hidden = !editing || !!dictation || !!held || !canDictate()
    dictate.textContent = t('dub.dictate', 'Dictate')
    pageWords.hidden = !editing || !!dictation || !!held || foldSentence(ask.original) === foldSentence(edit.value)
    pageWords.textContent = t('dub.page-words', 'Use the page\'s words')
    // Cancel puts the text box away while nothing in it is new; new words
    // are only ever thrown away by name.
    cancelWords.hidden = !editing || !!dictation || !!held || dirtyWords()
    cancelWords.textContent = t('dub.cancel', 'Cancel')
    throwAway.hidden = busy || !(held || (take && !recorder) || (dirtyWords() && !dictation))
    throwAway.textContent = t('dub.throw-away', 'Throw away')
    stayWord.hidden = !held || busy
    stayWord.textContent = t('dub.cancel', 'Cancel')

    // The focus never falls out of the strip because what held it went away.
    const active = document.activeElement
    if (focusWasIn && (!(active instanceof HTMLElement) || !root.contains(active) || active.hidden || active.closest('[hidden]'))) {
      const shown = (target: HTMLElement | null): target is HTMLElement => !!target && !target.hidden && !target.closest('[hidden]')
      const target = [editing && !held ? edit : null, lead, stopAll, done].find(shown) ?? card
      target.focus({ preventScroll: true })
    }
  }

  // ── playing ───────────────────────────────────────────────────────────────
  const stopPlayer = (): void => {
    if (!player) return
    player.pause()
    player = null
    rest()
    paint(-1)
  }
  const hush = (): void => {
    const top = hub()
    try { top.dispatchEvent(new (top as Window & typeof globalThis).CustomEvent(VOICE_START, { detail: me })) } catch { window.dispatchEvent(new CustomEvent(VOICE_START, { detail: me })) }
  }
  /** Another voice started (the page's): this one stops. */
  const others = (event: Event): void => { if ((event as CustomEvent).detail !== me) { stopPlayer(); render() } }
  const hear = (): void => {
    const url = takeUrl || kept
    if (!url) return
    stopPlayer()
    const audio = new Audio(url)
    player = audio
    if (!take) {
      layout(readingSeconds(text))
      audio.onloadedmetadata = () => { if (Number.isFinite(audio.duration) && audio.duration > 0) layout(audio.duration) }
    }
    audio.onended = () => { if (player === audio) { stopPlayer(); render() } }
    run(() => audio.currentTime)
    hush()
    void audio.play().catch(() => { if (player === audio) { stopPlayer(); render() } })
    render()
  }
  play.addEventListener('click', () => { if (player && !player.paused) { stopPlayer(); render() } else hear() })

  // ── the take ──────────────────────────────────────────────────────────────
  const letGo = (): void => {
    for (const track of stream?.getTracks() ?? []) track.stop()
    stream = null
  }
  /** A take belongs to the words it was read from: new words, no take in hand. */
  const dropTake = (): void => {
    take = null
    takeSeconds = 0
    takeMade = ''
    takeFile = ''
    if (takeUrl) URL.revokeObjectURL(takeUrl)
    takeUrl = ''
  }
  /** Put a take in hand (recorded, added, or voiced) and lay the words across it. */
  const hold = (inHand: Blob, seconds: number, made = '', file = ''): void => {
    dropTake()
    take = inHand
    takeSeconds = seconds
    takeMade = made
    takeFile = file
    takeUrl = URL.createObjectURL(inHand)
    layout(seconds || readingSeconds(text))
    cursor = 0
    paint(-1)
  }
  const refreshUnvoiced = (): void => {
    void (ask.unvoiced?.() ?? Promise.resolve(0)).catch(() => 0).then(count => { unvoicedCount = count; if (strip === self) render() })
  }
  const missingSays = (missing: 'key' | 'sample' | undefined, error: string): string =>
    missing === 'key' ? t('dub.no-key', 'Voice it with AI uses your OpenRouter key, the one the chat uses. Add it under providers, then try again.')
      : missing === 'sample' ? t('dub.no-sample', 'Voice it with AI needs to hear you first: keep a recording of your own, then try again.')
        : t('dub.voice-failed', 'It was not voiced: {error}', { error })

  const start = async (): Promise<void> => {
    if (starting || recorder) return
    stopPlayer()
    if (!canMic()) { say(t('dub.no-mic', 'This browser cannot record here. Add a recording instead.'), 'error'); render(); return }
    starting = true
    const asked = ask
    const had = take
    let got: MediaStream | null = null
    try {
      got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      say(t('dub.mic-refused', 'The microphone was not allowed. Allow it for this site and press Record again.'), 'error')
      render()
      return
    } finally {
      starting = false
    }
    // Gone, already recording, or the participant moved on while the browser
    // asked (a question, another sentence, the words, a voice, a save): this
    // microphone is given back at once and the take in hand stays.
    if (strip !== self || recorder || held || ask !== asked || take !== had || editing || dictation || voicingOne || voicingAll || busy) {
      for (const track of got.getTracks()) track.stop()
      return
    }
    // A take heard while the browser asked stops: nothing plays over a recording.
    stopPlayer()
    stream = got
    dropTake()
    const type = takeType(candidate => MediaRecorder.isTypeSupported(candidate))
    const chunks: Blob[] = []
    const made = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    recordingFrom = performance.now()
    made.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    made.onstop = () => {
      recorder = null
      letGo()
      rest()
      // The cursor now walks the take as it was read, not the guide.
      hold(new Blob(chunks, { type: made.mimeType || type || 'audio/webm' }), (performance.now() - recordingFrom) / 1000)
      say('')
      const asked = afterTake
      afterTake = null
      if (asked) { askFirst(asked.then, asked.moved, asked.leaving); return }
      render()
      // Heard back once, by itself: a take is kept only after it was heard.
      hear()
    }
    recorder = made
    // A take is guided from its first word, wherever a take heard before stopped.
    layout(readingSeconds(text))
    cursor = 0
    clockFrom = 0
    clockAt = performance.now()
    hush()
    made.start()
    run(() => clockFrom + (performance.now() - clockAt) / 1000)
    say('')
    render()
  }
  const stop = (): void => { if (recorder && recorder.state !== 'inactive') recorder.stop() }

  /** Run one save, and say so when it did not hold. */
  const save = (work: () => Promise<boolean>, then: () => void): void => {
    if (busy) return
    busy = true
    render()
    void work().catch(() => false).then(ok => {
      busy = false
      if (strip !== self) return
      if (ok) then()
      else say(t('dub.not-kept', 'It could not be kept. Nothing changed.'), 'error')
      if (strip !== self) return
      render()
      // A way out of Manage asked for meanwhile goes now, or asks.
      const queued = afterSave
      afterSave = null
      if (queued && mayLeave(queued.then, queued.moved, queued.leaving)) queued.then()
    })
  }
  const keepTake = (then?: () => void): void => {
    const inHand = take
    if (!inHand) return
    stopPlayer()
    save(() => ask.keep(inHand, takeSeconds, text, takeMade || undefined), () => {
      const way = held
      held = null
      dropTake()
      kept = ask.current?.() ?? kept
      layout(readingSeconds(text))
      paint(-1)
      say(t('dub.kept-now', 'Kept.'))
      refreshUnvoiced()
      ;(way ? way.then : then)?.()
    })
  }

  // ── the audio API ─────────────────────────────────────────────────────────
  const voiceNow = (): void => {
    const voice = ask.voice
    if (busy || voicingOne || !voice) return
    stopPlayer()
    voicingOne = true
    say(t('dub.voicing', 'Voicing with AI…'))
    render()
    const asked = ask
    void voice(text).catch((error: unknown): VoiceOutcome => ({ ok: false, error: String(error) })).then(async outcome => {
      if (strip !== self || ask !== asked) { voicingOne = false; return }
      if (!outcome.ok) {
        voicingOne = false
        say(missingSays('missing' in outcome ? outcome.missing : undefined, outcome.error), 'missing' in outcome && outcome.missing === 'sample' ? 'held' : 'error')
        render()
        const asked = afterTake
        afterTake = null
        asked?.then()
        return
      }
      const seconds = await secondsOf(outcome.take)
      voicingOne = false
      if (strip !== self || ask !== asked) return
      hold(outcome.take, seconds, ask.made ?? 'openrouter')
      say('')
      const waiting = afterTake
      afterTake = null
      if (waiting) { askFirst(waiting.then, waiting.moved, waiting.leaving); return }
      render()
      if (root.contains(document.activeElement)) lead.focus({ preventScroll: true })
      hear()
    })
  }

  const voiceChanged = (): void => {
    const voiceAllOf = ask.voiceUnvoiced
    if (busy || voicingAll || !voiceAllOf) return
    stopPlayer()
    voicingAll = true
    stopVoicingAll = false
    render()
    void voiceAllOf(
      (done, of) => say(t('dub.voicing-all', 'Voicing the changed sentences: {done} of {of}…', { done, of })),
      () => stopVoicingAll,
    )
      .catch((error: unknown): VoicedAll => ({ voiced: 0, of: unvoicedCount, error: String(error) }))
      .then(result => {
        voicingAll = false
        if (strip !== self) return
        kept = ask.current?.() ?? kept
        if (result.error) say(result.voiced
          ? t('dub.voiced-some', 'Voiced {voiced} of {of}, then stopped: {why}', { voiced: result.voiced, of: result.of, why: missingSays(result.missing, result.error) })
          : missingSays(result.missing, result.error), 'error')
        else if (result.voiced < result.of) say(t('dub.voiced-stopped', 'Stopped after {voiced} of {of}.', { voiced: result.voiced, of: result.of }))
        else say(t('dub.voiced-all', result.voiced === 1
          ? 'Voiced 1 changed sentence. It plays in your voice in place of the old one.'
          : 'Voiced {count} changed sentences. Each plays in your voice in place of the old one.', { count: result.voiced }))
        render()
        refreshUnvoiced()
        const asked = afterTake
        afterTake = null
        asked?.then()
      })
  }

  const addRecording = async (): Promise<void> => {
    const file = picker.files?.[0]
    picker.value = ''
    if (!file) return
    stopPlayer()
    const seconds = await secondsOf(file)
    if (strip !== self) return
    hold(file, seconds, '', file.name)
    say('')
    render()
    hear()
  }

  // ── the words ─────────────────────────────────────────────────────────────
  const stopDictation = (): void => { dictation?.stop() }
  const beginDictation = (): void => {
    const from = edit.selectionStart ?? edit.value.length
    const to = edit.selectionEnd ?? from
    const before = edit.value.slice(0, from)
    const after = edit.value.slice(to)
    const join = (a: string, b: string): string => a && b && !/\s$/.test(a) && !/^\s/.test(b) ? `${a} ${b}` : a + b
    // Only the dictation still running writes: one put down (another sentence,
    // the words saved) says nothing more, late as its last words may come.
    const mine: Recognition | null = listen(said => {
      if (dictation !== mine) return
      const upTo = join(before, said)
      edit.value = join(upTo, after)
      edit.setSelectionRange(upTo.length, upTo.length)
    }, error => {
      if (dictation !== mine) return
      dictation = null
      if (strip !== self) return
      if (error && error !== 'no-speech' && error !== 'aborted') say(t('dub.dictate-failed', 'Dictation stopped: {error}', { error }), 'error')
      else if (!held) say('')
      render()
      if (editing && !held) edit.focus()
    })
    dictation = mine
    if (!dictation) { say(t('dub.no-dictation', 'This browser cannot take dictation here.'), 'error'); render(); return }
    say(t('dub.dictating', 'Listening…'))
    render()
  }
  const beginEdit = (): void => {
    stopPlayer()
    editing = true
    edit.value = text
    say('')
    render()
    edit.focus()
    edit.select()
  }
  const endEdit = (): void => { dictation?.abort(); dictation = null; editing = false; render(); lead.focus({ preventScroll: true }) }
  const setWords = (draft: string, then?: () => void): void => {
    const folded = foldSentence(draft)
    if (!folded) { say(t('dub.no-words', 'A sentence needs at least one word.'), 'error'); return }
    if (folded === text) { const way = held; held = null; endEdit(); (way ? way.then : then)?.(); return }
    save(() => ask.reword(folded), () => {
      const way = held
      held = null
      text = folded
      dropTake()
      layout(readingSeconds(text))
      cursor = 0
      paint(-1)
      endEdit()
      say(t('dub.words-saved', 'Words saved.'))
      refreshUnvoiced()
      ;(way ? way.then : then)?.()
    })
  }

  // ── leaving, and the question it may ask ──────────────────────────────────
  /** Hold a way out while work is in hand: ask, and run `then` once answered. */
  const askFirst = (then: () => void, moved: boolean, leaving: boolean): void => {
    if (dictation) stopDictation()
    held = { kind: take ? 'take' : 'words', then, moved, leaving }
    stopPlayer()
    say(held.kind === 'take'
      ? t('dub.held-take', 'This take is not kept yet.')
      : t('dub.held-words', 'Your new words are not saved yet.'), 'held')
    render()
    lead.focus({ preventScroll: true })
  }
  /** Whether a way out may go now; when it may not, it is asked about. */
  const mayLeave = (then: () => void, moved: boolean, leaving = false): boolean => {
    // Done already asked for is never turned into a move by a later press on
    // a sentence (an older page presses one after its Done): the page comes
    // back to the sentence the editor holds instead.
    if (!leaving && (held ?? afterTake ?? afterSave)?.leaving) { if (moved) ask.step?.(0); return false }
    if (held) { held = { ...held, then, moved: held.moved || moved, leaving }; return false }
    // A save under way finishes in a moment: Done waits for it, a move is put back.
    if (busy) { if (leaving) afterSave = { then, moved, leaving }; else if (moved) ask.step?.(0); return false }
    // A way out waiting on a take carries a move the page already made, as the
    // question does, so staying still puts the page back.
    const waited = moved || !!afterTake?.moved
    if (recorder) { afterTake = { then, moved: waited, leaving }; stop(); return false }
    // A voice the audio API is making is already paid for: it is finished,
    // then asked about like any take.
    // Done a second time does not wait: the voice is let go.
    if ((voicingOne || voicingAll) && leaving && afterTake?.leaving) return true
    if (voicingOne) { afterTake = { then, moved: waited, leaving }; say(t('dub.finishing', 'Finishing the voice it is making…'), 'held'); return false }
    if (voicingAll) { afterTake = { then, moved: waited, leaving }; stopVoicingAll = true; say(t('dub.stopping', 'Stopping after this sentence…'), 'held'); return false }
    if (take || dirtyWords()) { askFirst(then, moved, leaving); return false }
    return true
  }
  /** Stay: the question goes, the work stays in hand, and a page that already
   *  moved to another sentence comes back to this one. */
  const stay = (): void => {
    if (busy) return
    const moved = held?.moved
    held = null
    say('')
    render()
    if (moved) ask.step?.(0)
  }
  const discard = (): void => {
    if (busy) return
    const then = held?.then
    held = null
    stopPlayer()
    dropTake()
    if (editing) endEdit()
    layout(readingSeconds(text))
    paint(-1)
    say('')
    render()
    then?.()
  }
  const leaveManage = (): void => {
    if (!mayLeave(() => leaveManage(), false, true)) return
    if (ask.done) ask.done(); else dismiss()
  }

  // ── a new ask ─────────────────────────────────────────────────────────────
  /** Tell the page which of its sentences the editor holds (-1: none), so its
   *  list lights that one and never one the editor did not move to. */
  const tellPage = (at: number): void => {
    try { ask.above?.dispatchEvent(new CustomEvent('hc-dub-open', { bubbles: true, detail: { at } })) } catch { /* the page went away */ }
  }
  const seat = (next: DubRecorderAsk, takeFocus: boolean): void => {
    stopPlayer()
    // Dictation belongs to the sentence it was started on.
    dictation?.abort()
    dictation = null
    ask = next
    text = foldSentence(ask.say)
    kept = ask.kept
    editing = false
    held = null
    dropTake()
    cursor = 0
    layout(readingSeconds(text))
    paint(-1)
    say(canMic() ? '' : t('dub.no-mic', 'This browser cannot record here. Add a recording instead.'))
    render()
    if (takeFocus) lead.focus({ preventScroll: true })
    tellPage(ask.at)
    refreshUnvoiced()
  }
  const adopt = (next: DubRecorderAsk): void => {
    // The sentence already open: nothing moves (the page's own Manage button
    // asks again after a held Done, and a stay puts the page back this way).
    if (next.key === ask.key && next.at === ask.at && next.above === ask.above) {
      // The page came back to this sentence: a move it asked for is withdrawn
      // (a Done stays asked for).
      if (afterTake && !afterTake.leaving) afterTake = null
      if (held && !held.leaving) { held = null; say(''); render() }
      return
    }
    // The page's own arrows are followed like a press on a sentence: at rest
    // at once (without taking the focus), and with work in hand by asking,
    // where staying puts the page back.
    const focusWasIn = root.contains(document.activeElement)
    if (!mayLeave(() => seat(next, true), true)) return
    seat(next, !next.follow || focusWasIn)
  }

  // ── presses ───────────────────────────────────────────────────────────────
  lead.addEventListener('click', () => { if (!busy) leadAct?.() })
  previous.addEventListener('click', () => ask.step?.(-1))
  next.addEventListener('click', () => ask.step?.(1))
  done.addEventListener('click', leaveManage)
  voiceAll.addEventListener('click', voiceChanged)
  stopAll.addEventListener('click', () => { stopVoicingAll = true; say(t('dub.stopping', 'Stopping after this sentence…')) })
  editWords.addEventListener('click', beginEdit)
  recordWord.addEventListener('click', () => { if (!busy) void start() })
  addFile.addEventListener('click', () => picker.click())
  picker.addEventListener('change', () => { void addRecording() })
  voiceIt.addEventListener('click', voiceNow)
  original.addEventListener('click', () => {
    stopPlayer()
    save(() => ask.originalVoice(), () => {
      kept = ''
      say(ask.voiced === false ? t('dub.removed', 'This sentence has no voice now') : t('dub.put-down', "The page's voice plays again"))
      // New words over the page's voice need a new voice again.
      refreshUnvoiced()
    })
  })
  throwAway.addEventListener('click', discard)
  stayWord.addEventListener('click', stay)
  asSample.addEventListener('click', () => {
    const inHand = take
    const setSample = ask.setSample
    if (!inHand || takeMade || !setSample) return
    save(() => setSample(inHand, takeSeconds), () => say(t('dub.sample-set', 'This is your voice sample now: Voice it with AI speaks in it.')))
  })
  dictate.addEventListener('click', beginDictation)
  pageWords.addEventListener('click', () => { edit.value = foldSentence(ask.original); render(); edit.focus() })
  cancelWords.addEventListener('click', () => { say(''); endEdit() })
  edit.addEventListener('input', render)

  const keys = (event: KeyboardEvent): void => {
    // A key pressed inside the editor is the editor's and stops here: the page
    // steps scenes on the arrows and plays on space. A key pressed anywhere
    // else is the page's, as always — the editor is beside it, not over it.
    event.stopPropagation()
    const inText = event.target === edit
    if (event.key === 'Escape') {
      event.preventDefault()
      // One level at a time, and never a discard: only Throw away throws away.
      if (held) stay()
      else if (player && !player.paused) { stopPlayer(); render() }
      else if (dictation) stopDictation()
      else if (recorder) stop()
      else if (voicingOne) say(t('dub.finishing', 'Finishing the voice it is making…'), 'held')
      else if (voicingAll) { stopVoicingAll = true; say(t('dub.stopping', 'Stopping after this sentence…')) }
      else if (editing) { if (dirtyWords()) askFirst(() => endEdit(), false, false); else { say(''); endEdit() } }
      else leaveManage()
      return
    }
    if (inText) {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); setWords(edit.value) }
      return
    }
    if (event.key === ' ') {
      // Space records and stops, and hears a take in hand. It never presses
      // the focused button, so a habit never keeps a take nobody heard.
      event.preventDefault()
      if (event.repeat || busy || held) return
      if (recorder) stop()
      else if (take) { if (player && !player.paused) { stopPlayer(); render() } else hear() }
      else if (!editing && !dictation && !voicingOne && !voicingAll && canMic()) void start()
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const delta = event.key === 'ArrowRight' ? 1 : -1
      if (walking()) { event.preventDefault(); moveTo(cursor + delta) }
      else if (!take && !editing && !held && !voicingOne && !voicingAll && ask.step) {
        const to = ask.at + delta
        if (to >= 0 && to < ask.of) { event.preventDefault(); ask.step(delta) }
      }
    }
  }
  // The keyup of a Space must not press the focused button either.
  const keysUp = (event: KeyboardEvent): void => {
    event.stopPropagation()
    if (event.key === ' ' && event.target !== edit) event.preventDefault()
  }
  root.addEventListener('keydown', keys)
  root.addEventListener('keyup', keysUp)
  root.addEventListener('focusin', () => { hadFocus = true })
  root.addEventListener('focusout', event => { if (!root.contains(event.relatedTarget as Node | null)) hadFocus = false })
  /** A take kept, a bank read, every changed sentence voiced: what plays changed. */
  const changed = (): void => {
    if (strip !== self) return
    // The bank hands out a new address for a take when it reads again: hold the new one.
    kept = ask.current?.() ?? kept
    if (!take) render()
  }

  /** The page's own Manage switch, where the focus goes back to when the editor closes. */
  const pageSwitch = (): HTMLElement | null => {
    for (let node = ask.above?.parentElement ?? null; node; node = node.parentElement) {
      const found = node.querySelector('.ib.manage')
      if (found instanceof HTMLElement) return found.hidden ? null : found
    }
    return null
  }
  const dismiss = (): void => {
    if (strip !== self) return
    strip = null
    const focusWasIn = root.contains(document.activeElement)
    if (recorder && recorder.state !== 'inactive') { recorder.onstop = null; recorder.stop() }
    recorder = null
    dictation?.abort()
    dictation = null
    letGo()
    rest()
    stopPlayer()
    if (takeUrl) URL.revokeObjectURL(takeUrl)
    watch.disconnect()
    window.removeEventListener('hc-dubs-changed', changed)
    try { hub().removeEventListener(VOICE_START, others) } catch { /* another document */ }
    window.removeEventListener(VOICE_START, others)
    tellPage(-1)
    root.remove()
    if (focusWasIn && ask.above?.isConnected) pageSwitch()?.focus({ preventScroll: true })
  }
  // The page it sits in went away (another tile, the hive): it goes with it.
  const watch = new MutationObserver(() => { if (!root.isConnected || (ask.above && !ask.above.isConnected)) dismiss() })

  const self: Strip = {
    adopt,
    leave: then => mayLeave(then, false, true),
    dismiss,
    open: () => seat(first, !first.follow),
  }
  window.addEventListener('hc-dubs-changed', changed)
  try { hub().addEventListener(VOICE_START, others) } catch { /* another document */ }
  if (hub() !== window) window.addEventListener(VOICE_START, others)
  document.body.append(root)
  watch.observe(document.body, { childList: true, subtree: true })
  return self
}
