// dub/dub-recorder.ts
//
// THE RECORDER: one sentence, the microphone, and a cursor that walks the words.
//
// It opens when a sentence is pressed (dub.drone.ts), CENTERED ABOVE THE
// VIEWER and never over it (jwize, 2026-11-11: "this is in the way of the
// presentation ... when a host is editing it should be centered above the
// viewer"): a compact strip pinned to the top centre of the window, over the
// page's menus, so the figure and the words stay in full view while a take is
// made. It is pinned and not placed in the page's flow because a presentation
// page is a fixed grid that fills the window: anything added to it lands in a
// new row under the scene and squeezes the picture (seen in a real page). It
// is not a dialog: the page behind it stays usable. The
// sentence is laid out a word at a time; while a take is being recorded the
// cursor moves through the words at reading pace, karaoke style, so reading
// with it gives a take about as long as the scene expects. A press on any word
// puts the cursor there. The words themselves can be edited in place (jwize,
// 2026-11-11: "we should also be able to edit the text inline"): the sentence
// then shows and reads the new words. Nothing is kept until it is asked for.
//
// DICTATE, ADD, VOICE (jwize, 2026-12-02: "edit the lines ... dictate and
// record our voice to potentially use our own audio or voiceover"; "use our
// audio API and be able to update the sounds to our new text changes as well
// or add our own recordings"):
//   - Dictate, while editing the words: what you say is written into them.
//   - A take is heard while it is recorded; when you said other words than
//     the line's, Use what I said makes them the line's words, take and all.
//   - Add a recording: a file of your own is the take in hand.
//   - Voice it: the words said through the audio API in your voice
//     (dub-voice.ts), cloned from your voice sample. Use as my voice sample
//     keeps a take of yours as that sample.
//   - Voice the changed sentences: every sentence whose words you changed and
//     whose sound is older than them, voiced and kept in one press.
//
// Framework-free DOM, loaded on the first press (never at boot).

import { foldSentence, karaoke, readingSeconds, wordAt, type KaraokeWord } from './dub-bank.js'
import { secondsOf, type VoicedAll, type VoiceOutcome } from './dub-voice.js'

export interface DubRecorderAsk {
  /** The sentence as the page shows it now. */
  readonly say: string
  /** The words the page was built with (the same as `say` unless reworded). */
  readonly original: string
  /** Where the sentence stands in its scene, for the heading. */
  readonly at: number
  readonly of: number
  /** A take already kept for this sentence, to hear before replacing it. */
  readonly kept: string
  /** The take that plays for this sentence now (it changes when the changed sentences are voiced). */
  readonly current?: () => string
  /** The scene that asked. The editor closes when it leaves the page. */
  readonly above: Element | null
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
  /** How many of your sentences have changed words and no sound of them. */
  readonly unvoiced?: () => Promise<number>
  /** Voice and keep every one of those. */
  readonly voiceUnvoiced?: (progress: (done: number, of: number) => void) => Promise<VoicedAll>
}

const STYLE_ID = 'hc-dub-style'
const STYLE = `
.hc-dub{position:fixed;top:.5rem;left:0;right:0;z-index:2147483000;display:flex;justify-content:center;padding:0 .75rem;pointer-events:none;font:.95rem/1.45 system-ui,sans-serif;color:#e8eef3;text-align:left}
.hc-dub-card{pointer-events:auto;box-sizing:border-box;width:min(46rem,100%);max-height:42vh;overflow:auto;padding:.7rem 1rem;background:#0d141c;border:1px solid rgba(126,182,214,.35);border-radius:4px;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.hc-dub-head{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;margin:0 0 .3rem;font-size:.8rem;color:#9fb4c4}
.hc-dub-words{margin:0 0 .4rem;font-size:1.2rem;line-height:1.45}
.hc-dub-word{cursor:pointer;border-radius:3px;padding:0 .08em;color:#7d8f9d;transition:color .12s,background .12s}
.hc-dub-word.said{color:#e8eef3}
.hc-dub-word.now{color:#0d141c;background:#f2b84b}
.hc-dub-word:focus-visible{outline:2px solid #7eb6d6;outline-offset:1px}
.hc-dub-edit{box-sizing:border-box;display:block;width:100%;min-height:4.5rem;margin:0 0 .75rem;padding:.6rem .7rem;font:inherit;font-size:1.25rem;line-height:1.5;color:#e8eef3;background:#070b10;border:1px solid #47617a;border-radius:4px;resize:vertical}
.hc-dub-edit:focus-visible{outline:2px solid #7eb6d6;outline-offset:1px}
.hc-dub-state{min-height:1.45em;margin:0 0 .5rem;font-size:.85rem;color:#9fb4c4}
.hc-dub-state.error{color:#ff9d8a}
.hc-dub-acts{display:flex;flex-wrap:wrap;gap:.45rem}
.hc-dub-acts button{font:inherit;padding:.35rem .75rem;border-radius:4px;border:1px solid #47617a;background:#16222e;color:#e8eef3;cursor:pointer}
.hc-dub-acts button:disabled{opacity:.4;cursor:default}
.hc-dub-acts button[hidden]{display:none}
.hc-dub-acts button.lead{border-color:#f2b84b;background:#f2b84b;color:#0d141c}
.hc-dub-acts button.live{border-color:#ff6b57;background:#ff6b57;color:#0d141c}
.hc-dub-acts .hc-dub-gap{flex:1}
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

// ── hearing words (the browser's own speech recognition) ───────────────────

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

let open: (() => void) | null = null

/** Open the recorder for one sentence. A second ask replaces the first. */
export const openDubRecorder = (ask: DubRecorderAsk): void => {
  open?.()
  installStyle()
  const { t } = ask

  const root = document.createElement('div')
  root.className = 'hc-dub'
  root.setAttribute('role', 'region')
  root.setAttribute('aria-label', t('dub.title', 'Edit this sentence'))
  const card = document.createElement('div')
  card.className = 'hc-dub-card'

  const head = document.createElement('p')
  head.className = 'hc-dub-head'
  const title = document.createElement('span')
  title.textContent = t('dub.title', 'Edit this sentence')
  const where = document.createElement('span')
  where.textContent = t('dub.where', 'Sentence {at} of {of}', { at: ask.at + 1, of: ask.of })
  head.append(title, where)

  /** The words as they stand now, and the pace a take of them is guided at. */
  let text = foldSentence(ask.say)
  let words: KaraokeWord[] = []
  let spans: HTMLSpanElement[] = []
  const line = document.createElement('p')
  line.className = 'hc-dub-words'
  const edit = document.createElement('textarea')
  edit.className = 'hc-dub-edit'
  edit.hidden = true
  edit.setAttribute('aria-label', t('dub.edit', 'Edit the words'))

  /** Lay the sentence out a word at a time, timed across `seconds`. */
  const layout = (seconds: number): void => {
    words = karaoke(text, seconds)
    line.replaceChildren()
    spans = words.map((word, index) => {
      const span = document.createElement('span')
      span.className = 'hc-dub-word'
      span.textContent = word.word
      span.tabIndex = 0
      span.setAttribute('role', 'button')
      const put = (): void => { moveTo(index) }
      span.addEventListener('click', put)
      span.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); put() } })
      line.append(span, document.createTextNode(' '))
      return span
    })
  }

  const state = document.createElement('p')
  state.className = 'hc-dub-state'
  state.setAttribute('role', 'status')

  const acts = document.createElement('div')
  acts.className = 'hc-dub-acts'
  const button = (label: string, cls = ''): HTMLButtonElement => {
    const made = document.createElement('button')
    made.type = 'button'
    made.textContent = label
    if (cls) made.className = cls
    return made
  }
  const record = button(t('dub.record', 'Record'), 'lead')
  const voiceIt = button(t('dub.voice', 'Voice it'))
  voiceIt.title = t('dub.voice-hint', 'Say these words in your voice through the audio API (OpenRouter, your key)')
  const addFile = button(t('dub.add', 'Add a recording'))
  const hear = button(t('dub.hear', 'Hear it'))
  const keep = button(t('dub.keep', 'Keep this take'))
  const asSample = button(t('dub.as-sample', 'Use as my voice sample'))
  asSample.title = t('dub.as-sample-hint', 'Voice it speaks in the voice of this recording')
  const useHeard = button(t('dub.use-heard', 'Use what I said'))
  const reword = button(t('dub.edit', 'Edit the words'))
  const saveWords = button(t('dub.save-words', 'Save the words'), 'lead')
  const dictate = button(t('dub.dictate', 'Dictate'))
  const pageWords = button(t('dub.page-words', 'Use the page\'s words'))
  const cancelWords = button(t('dub.cancel', 'Cancel'))
  const voiceAll = button('')
  const original = button(t('dub.original', 'Use the original voice'))
  const close = button(t('dub.close', 'Close'))
  const gap = document.createElement('span')
  gap.className = 'hc-dub-gap'
  acts.append(record, voiceIt, addFile, hear, keep, asSample, useHeard, reword, saveWords, dictate, pageWords, cancelWords, gap, voiceAll, original, close)

  // A recording of your own, from a file: it is the take in hand.
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = 'audio/*'
  picker.hidden = true

  card.append(head, line, edit, state, acts, picker)
  root.append(card)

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
    frame = requestAnimationFrame(tick)
  }
  const run = (from: () => number): void => { cancelAnimationFrame(frame); clock = from; frame = requestAnimationFrame(tick) }
  const rest = (): void => { cancelAnimationFrame(frame); clock = null }
  /** Put the cursor on a word. While a take is running the walk carries on
   *  from there; at rest it only marks where a take would be read from. */
  const moveTo = (index: number): void => {
    if (!words.length) return
    cursor = Math.max(0, Math.min(words.length - 1, index))
    if (player && !player.paused) { try { player.currentTime = words[cursor]!.from } catch { /* not seekable yet */ } }
    else if (recorder) { clockFrom = words[cursor]!.from; clockAt = performance.now() }
    paint(cursor)
  }

  // ── the take ──────────────────────────────────────────────────────────────
  let stream: MediaStream | null = null
  let recorder: MediaRecorder | null = null
  let take: Blob | null = null
  let takeSeconds = 0
  let takeUrl = ''
  /** Who made the take in hand: '' for you (recorded or added), else the audio API. */
  let takeMade = ''
  /** What was heard while the take was recorded. */
  let heard = ''
  let hearing: Recognition | null = null
  let dictation: Recognition | null = null
  /** Whether a take is kept for this sentence — it goes when the kept take is put down. */
  let kept = ask.kept
  let player: HTMLAudioElement | null = null
  let busy = false
  let editing = false
  /** How many of your sentences have changed words with no sound of them. */
  let unvoicedCount = 0

  const say = (message: string, error = false): void => { state.textContent = message; state.classList.toggle('error', error) }
  const sync = (): void => {
    const recording = !!recorder
    const listening = !!dictation
    record.textContent = recording ? t('dub.stop', 'Stop') : take ? t('dub.again', 'Record again') : t('dub.record', 'Record')
    record.className = recording ? 'live' : take || editing ? '' : 'lead'
    record.disabled = busy || editing
    voiceIt.hidden = editing || !ask.voice
    voiceIt.disabled = recording || busy
    addFile.hidden = editing
    addFile.disabled = recording || busy
    hear.hidden = editing
    hear.disabled = recording || busy || !(take || kept)
    keep.hidden = editing
    keep.disabled = recording || busy || !take
    keep.className = take && !recording && !editing ? 'lead' : ''
    asSample.hidden = editing || recording || !take || !!takeMade || !ask.setSample
    asSample.disabled = busy
    useHeard.hidden = editing || recording || !take || !heard || sameWords(heard, text)
    useHeard.disabled = busy
    reword.hidden = editing
    reword.disabled = recording || busy
    saveWords.hidden = cancelWords.hidden = !editing
    saveWords.disabled = cancelWords.disabled = busy || listening
    dictate.hidden = !editing || !canDictate()
    dictate.textContent = listening ? t('dub.dictate-stop', 'Stop dictating') : t('dub.dictate', 'Dictate')
    dictate.className = listening ? 'live' : ''
    dictate.disabled = busy
    pageWords.hidden = !editing || foldSentence(ask.original) === text
    pageWords.disabled = busy || listening
    voiceAll.hidden = editing || !unvoicedCount || !ask.voiceUnvoiced
    voiceAll.textContent = t('dub.voice-all', unvoicedCount === 1 ? 'Voice 1 changed sentence' : 'Voice {count} changed sentences', { count: unvoicedCount })
    voiceAll.disabled = recording || busy
    original.disabled = recording || busy || editing || !kept
    line.hidden = editing
    edit.hidden = !editing
  }
  const stopPlayer = (): void => { if (player) { player.pause(); player = null } }
  const letGo = (): void => {
    for (const track of stream?.getTracks() ?? []) track.stop()
    stream = null
  }
  /** A take belongs to the words it was read from: new words, no take in hand. */
  const dropTake = (): void => {
    take = null
    takeSeconds = 0
    takeMade = ''
    heard = ''
    if (takeUrl) URL.revokeObjectURL(takeUrl)
    takeUrl = ''
  }
  /** Put a take in hand (recorded, added, or voiced) and lay the words across it. */
  const hold = (held: Blob, seconds: number, made = ''): void => {
    dropTake()
    take = held
    takeSeconds = seconds
    takeMade = made
    takeUrl = URL.createObjectURL(held)
    layout(seconds || readingSeconds(text))
    cursor = 0
    paint(-1)
  }
  const refreshUnvoiced = (): void => {
    void (ask.unvoiced?.() ?? Promise.resolve(0)).catch(() => 0).then(count => { unvoicedCount = count; if (open === dismiss) sync() })
  }
  const missingSays = (missing: 'key' | 'sample' | undefined, error: string): string =>
    missing === 'key' ? t('dub.no-key', 'Voice it uses your OpenRouter key, the one the chat uses. Add it under providers, then press Voice it again.')
      : missing === 'sample' ? t('dub.no-sample', 'Voice it copies your voice from a sample: record or add about 20 seconds of you speaking, then press Use as my voice sample.')
        : t('dub.voice-failed', 'It was not voiced: {error}', { error })

  const start = async (): Promise<void> => {
    stopPlayer()
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      say(t('dub.no-mic', 'This browser cannot record from a microphone here.'), true)
      return
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch {
      say(t('dub.mic-refused', 'The microphone was not allowed. Allow it for this site and press Record again.'), true)
      return
    }
    const type = takeType(candidate => MediaRecorder.isTypeSupported(candidate))
    const chunks: Blob[] = []
    const made = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const began = performance.now()
    // The words are heard while they are read, so a take can bring its words
    // with it. Whichever ends last, the take or the listening, offers them.
    let saidNow = ''
    let taken = false
    let listened = false
    const offerHeard = (): void => {
      if (open !== dismiss || !take || takeMade || !saidNow) return
      heard = saidNow
      if (!sameWords(heard, text)) say(t('dub.heard', 'Take recorded: {seconds} s. You said "{heard}" Use what I said makes those the words.', { seconds: takeSeconds.toFixed(1), heard }))
      sync()
    }
    const listening = listen(said => { saidNow = said }, () => { listened = true; if (hearing === listening) hearing = null; if (taken) offerHeard() })
    hearing = listening
    made.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    made.onstop = () => {
      recorder = null
      letGo()
      rest()
      // The cursor now walks the take as it was read, not the guide.
      hold(new Blob(chunks, { type: made.mimeType || type || 'audio/webm' }), (performance.now() - began) / 1000)
      say(t('dub.taken', 'Take recorded: {seconds} s. Hear it, keep it, or record again.', { seconds: takeSeconds.toFixed(1) }))
      sync()
      taken = true
      if (listened) offerHeard(); else listening?.stop()
    }
    recorder = made
    const from = cursor
    layout(readingSeconds(text))
    cursor = Math.min(from, Math.max(0, words.length - 1))
    clockFrom = words[cursor]?.from ?? 0
    clockAt = performance.now()
    made.start()
    run(() => clockFrom + (performance.now() - clockAt) / 1000)
    say(t('dub.recording', 'Recording. Read with the cursor, then press Stop.'))
    sync()
  }

  const stop = (): void => { if (recorder && recorder.state !== 'inactive') recorder.stop() }

  const play = (): void => {
    const url = takeUrl || kept
    if (!url) return
    stopPlayer()
    const audio = new Audio(url)
    player = audio
    if (!take) {
      layout(readingSeconds(text))
      audio.onloadedmetadata = () => { if (Number.isFinite(audio.duration) && audio.duration > 0) layout(audio.duration) }
    }
    audio.onended = () => { if (player === audio) { player = null; rest(); paint(-1) } }
    run(() => audio.currentTime)
    void audio.play().catch(() => { if (player === audio) { player = null; rest() } })
  }

  /** Run one save, and say so when it did not hold. */
  const save = (work: () => Promise<boolean>, then: () => void): void => {
    if (busy) return
    busy = true
    sync()
    void work().catch(() => false).then(ok => {
      busy = false
      if (ok) then()
      else { say(t('dub.not-kept', 'It could not be kept. Nothing changed.'), true); sync() }
    })
  }

  // ── the audio API ─────────────────────────────────────────────────────────
  const voiceNow = (): void => {
    const voice = ask.voice
    if (busy || !voice) return
    stopPlayer()
    busy = true
    say(t('dub.voicing', 'Voicing these words in your voice…'))
    sync()
    void voice(text).catch((error: unknown): VoiceOutcome => ({ ok: false, error: String(error) })).then(async outcome => {
      if (open !== dismiss) return
      if (!outcome.ok) {
        busy = false
        say(missingSays('missing' in outcome ? outcome.missing : undefined, outcome.error), true)
        sync()
        return
      }
      const seconds = await secondsOf(outcome.take)
      busy = false
      if (open !== dismiss) return
      hold(outcome.take, seconds, ask.made ?? 'openrouter')
      say(t('dub.voiced', 'Voiced: {seconds} s. Hear it, keep it, or voice it again.', { seconds: seconds.toFixed(1) }))
      sync()
      play()
    })
  }

  const voiceChanged = (): void => {
    const voiceAllOf = ask.voiceUnvoiced
    if (busy || !voiceAllOf) return
    stopPlayer()
    busy = true
    sync()
    void voiceAllOf((done, of) => say(t('dub.voicing-all', 'Voicing the changed sentences: {done} of {of}…', { done, of })))
      .catch((error: unknown): VoicedAll => ({ voiced: 0, of: unvoicedCount, error: String(error) }))
      .then(result => {
        busy = false
        if (open !== dismiss) return
        kept = ask.current?.() ?? kept
        if (result.error) say(result.voiced
          ? t('dub.voiced-some', 'Voiced {voiced} of {of}, then stopped: {why}', { voiced: result.voiced, of: result.of, why: missingSays(result.missing, result.error) })
          : missingSays(result.missing, result.error), true)
        else say(t('dub.voiced-all', result.voiced === 1
          ? 'Voiced 1 changed sentence. It plays in your voice in place of the old one.'
          : 'Voiced {count} changed sentences. Each plays in your voice in place of the old one.', { count: result.voiced }))
        sync()
        refreshUnvoiced()
      })
  }

  const addRecording = async (): Promise<void> => {
    const file = picker.files?.[0]
    picker.value = ''
    if (!file) return
    stopPlayer()
    const seconds = await secondsOf(file)
    if (open !== dismiss) return
    hold(file, seconds)
    say(t('dub.added', 'Recording added: {name}, {seconds} s. Hear it, keep it, or use it as your voice sample.', { name: file.name, seconds: seconds.toFixed(1) }))
    sync()
  }

  // ── the words ─────────────────────────────────────────────────────────────
  const stopDictation = (): void => { dictation?.stop() }
  const beginDictation = (): void => {
    const from = edit.selectionStart ?? edit.value.length
    const to = edit.selectionEnd ?? from
    const before = edit.value.slice(0, from)
    const after = edit.value.slice(to)
    const join = (a: string, b: string): string => a && b && !/\s$/.test(a) && !/^\s/.test(b) ? `${a} ${b}` : a + b
    dictation = listen(said => {
      const upTo = join(before, said)
      edit.value = join(upTo, after)
      edit.setSelectionRange(upTo.length, upTo.length)
    }, error => {
      dictation = null
      if (open !== dismiss) return
      if (error && error !== 'no-speech' && error !== 'aborted') say(t('dub.dictate-failed', 'Dictation stopped: {error}', { error }), true)
      else say(t('dub.dictated', 'Read the words over, then save them.'))
      sync()
      edit.focus()
    })
    if (!dictation) { say(t('dub.no-dictation', 'This browser cannot take dictation here.'), true); return }
    say(t('dub.dictating', 'Listening. Say the words, then press Stop dictating.'))
    sync()
  }
  const beginEdit = (): void => {
    stopPlayer()
    rest()
    editing = true
    edit.value = text
    say(t('dub.editing', 'Change the words, or dictate them, then save them. A take is read from the words as they stand.'))
    sync()
    edit.focus()
    edit.select()
  }
  const endEdit = (): void => { dictation?.abort(); dictation = null; editing = false; sync(); record.focus() }
  const setWords = (next: string): void => {
    const folded = foldSentence(next)
    if (!folded) { say(t('dub.no-words', 'A sentence needs at least one word.'), true); return }
    if (folded === text) { endEdit(); return }
    save(() => ask.reword(folded), () => {
      text = folded
      dropTake()
      layout(readingSeconds(text))
      cursor = 0
      paint(-1)
      endEdit()
      say(kept
        ? t('dub.words-saved-take', 'Words saved. The kept take says the old words: record them, or press Voice it.')
        : t('dub.words-saved', 'Words saved. Record them, or press Voice it to hear them in your voice.'))
      refreshUnvoiced()
    })
  }

  record.addEventListener('click', () => { if (recorder) stop(); else void start() })
  voiceIt.addEventListener('click', voiceNow)
  addFile.addEventListener('click', () => picker.click())
  picker.addEventListener('change', () => { void addRecording() })
  hear.addEventListener('click', play)
  keep.addEventListener('click', () => {
    const held = take
    if (held) save(() => ask.keep(held, takeSeconds, text, takeMade || undefined), () => { refreshUnvoiced(); dismiss() })
  })
  asSample.addEventListener('click', () => {
    const held = take
    const setSample = ask.setSample
    if (!held || takeMade || !setSample) return
    save(() => setSample(held, takeSeconds), () => {
      say(takeSeconds && takeSeconds < 10
        ? t('dub.sample-short', 'This is your voice sample now. A longer one, about 20 seconds, copies your voice better.')
        : t('dub.sample-set', 'This is your voice sample now: Voice it speaks in it.'))
      sync()
    })
  })
  useHeard.addEventListener('click', () => {
    if (!heard) return
    text = foldSentence(heard)
    heard = ''
    layout(takeSeconds || readingSeconds(text))
    paint(-1)
    say(t('dub.heard-used', 'The words are what you said. Keep this take to keep the words with it.'))
    sync()
  })
  reword.addEventListener('click', beginEdit)
  saveWords.addEventListener('click', () => setWords(edit.value))
  dictate.addEventListener('click', () => { if (dictation) stopDictation(); else beginDictation() })
  pageWords.addEventListener('click', () => setWords(ask.original))
  cancelWords.addEventListener('click', () => { say(''); endEdit() })
  voiceAll.addEventListener('click', voiceChanged)
  original.addEventListener('click', () => save(() => ask.originalVoice(), () => {
    kept = ''
    say(t('dub.put-down', 'This sentence plays its original voice again'))
    sync()
  }))

  const keys = (event: KeyboardEvent): void => {
    // A key pressed inside the editor is the editor's and stops here: the page
    // steps scenes on the arrows and plays on space. A key pressed anywhere
    // else is the page's, as always — the editor is beside it, not over it.
    event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      if (dictation) stopDictation()
      else if (editing) { say(''); endEdit() } else dismiss()
      return
    }
    if (editing) {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); setWords(edit.value) }
      return
    }
    if (event.key === 'ArrowRight') { event.preventDefault(); moveTo(cursor + 1) }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); moveTo(cursor - 1) }
    else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement) && !(event.target as Element | null)?.classList?.contains('hc-dub-word')) {
      event.preventDefault()
      if (recorder) stop(); else void start()
    }
  }
  const dismiss = (): void => {
    if (open !== dismiss) return
    open = null
    if (recorder && recorder.state !== 'inactive') { recorder.onstop = null; recorder.stop() }
    recorder = null
    hearing?.abort()
    hearing = null
    dictation?.abort()
    dictation = null
    letGo()
    rest()
    stopPlayer()
    if (takeUrl) URL.revokeObjectURL(takeUrl)
    watch.disconnect()
    root.remove()
  }
  close.addEventListener('click', dismiss)
  root.addEventListener('keydown', keys)
  // The page it sits in went away (another tile, the hive): it goes with it.
  const watch = new MutationObserver(() => { if (!root.isConnected || (ask.above && !ask.above.isConnected)) dismiss() })
  open = dismiss

  layout(readingSeconds(text))
  say(kept
    ? t('dub.has-take', 'This sentence has a take of yours. Hear it, or record a new one.')
    : t('dub.ready', 'Press Record and read with the cursor, or press Voice it. Press a word to start from it.'))
  sync()
  paint(-1)
  document.body.append(root)
  watch.observe(document.body, { childList: true, subtree: true })
  record.focus({ preventScroll: true })
  refreshUnvoiced()
}

/** Close the recorder if it is open (the page went away). */
export const closeDubRecorder = (): void => { open?.() }
