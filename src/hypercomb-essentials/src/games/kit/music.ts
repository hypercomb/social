// games/kit/music.ts
//
// One sequencer for every game's tunes, written as data: a tempo, a bar
// shape and a few parts, each written one bar to a string of `pitch:steps`
// tokens. The checks, the compiled score and the player are all here, and
// nothing in this file knows which game it plays for.
//
// The player schedules a little ahead on the audio clock (a lookahead
// window topped up by a timer), so notes land on time even when a frame is
// late. It plays into whatever node its output names; with no output yet
// (sound not unlocked) it waits and starts when one appears.

export const TUNE_INSTRUMENTS = ['reed', 'flute', 'whistle', 'pluck', 'glass', 'brass', 'buzz', 'round', 'thump'] as const
export type TuneInstrument = typeof TUNE_INSTRUMENTS[number]

/** k kick, s snare, h hat, t tick, x shaker, o tom. */
export const TUNE_DRUMS = ['k', 's', 'h', 't', 'x', 'o'] as const
export type TuneDrum = typeof TUNE_DRUMS[number]

/** One voice of a tune. */
export interface TuneVoice {
  readonly instrument: TuneInstrument
  /** One string per bar of `pitch:steps` tokens (`C5:2`, `F#4:1`); `-:2` is a rest. */
  readonly bars: readonly string[]
  /** Loudness against the instrument's own (1: as it is). */
  readonly level?: number
  /** How much of each written note sounds, 0..1. */
  readonly gate?: number
  /** Sent through the tune's echo as well. */
  readonly echo?: boolean
}

/** The light percussion: k kick, s snare, h hat, t tick, x shaker, o tom, `-` a rest. */
export interface TuneBeat {
  readonly bars: readonly string[]
  readonly level?: number
}

export interface TuneEcho {
  /** Seconds between repeats. */
  readonly delay: number
  /** 0..0.9: how much of each repeat comes round again. */
  readonly feedback: number
  /** 0..1: how loud the repeats are. */
  readonly mix: number
}

/** A tune as written. The melody's bar count is the tune's length. */
export interface TuneSpec {
  /** Beats a minute. */
  readonly tempo: number
  readonly beatsPerBar: number
  /** The grid a beat is split into. */
  readonly stepsPerBeat: number
  /** Starts again from the top, or plays once. */
  readonly loop: boolean
  readonly melody: TuneVoice
  readonly bass: TuneVoice
  readonly harmony?: TuneVoice
  readonly drums: TuneBeat
  readonly echo?: TuneEcho
  /** 0..0.5: how late the second half of each beat falls, in half-beats. */
  readonly swing?: number
}

/** The bounds a readable tune keeps. Every reader of tune text uses these. */
export const TUNE_LIMITS = Object.freeze({
  tempoMin: 40,
  tempoMax: 240,
  beatsPerBarMax: 8,
  stepsPerBeatMax: 6,
  barsMax: 32,
  octaveMin: 1,
  octaveMax: 7,
  swingMax: 0.5,
  echoDelayMin: 0.05,
  echoDelayMax: 1,
  echoFeedbackMax: 0.9,
  gateMin: 0.05,
})

export type TunePartName = 'melody' | 'harmony' | 'bass' | 'drums'

/** One thing wrong with a tune. `bar` counts from 0; null for the whole part
 *  or the whole tune. `kind` says whether a number or a word is at fault. */
export interface TuneProblem {
  readonly part: TunePartName | 'tune'
  readonly bar: number | null
  readonly kind: 'number' | 'word'
  readonly what: string
}

const LETTER_SEMITONES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const PITCH_WORD = /^([A-G])(#|b)?([0-9])$/
const A4_HZ = 440
const A4_NOTE = 69
const SEMITONES_PER_OCTAVE = 12

/** The frequency a pitch word names (`A4` is 440 Hz, equal temperament), or
 *  null for a word that is not a pitch inside the tune bounds. */
export function pitchHz(word: string): number | null {
  const match = PITCH_WORD.exec(word)
  if (!match) return null
  const octave = Number(match[3])
  if (octave < TUNE_LIMITS.octaveMin || octave > TUNE_LIMITS.octaveMax) return null
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  const note = LETTER_SEMITONES[match[1]] + accidental + SEMITONES_PER_OCTAVE * (octave + 1)
  return A4_HZ * 2 ** ((note - A4_NOTE) / SEMITONES_PER_OCTAVE)
}

const isDrum = (word: string): word is TuneDrum => (TUNE_DRUMS as readonly string[]).includes(word)
const isInstrument = (word: string): word is TuneInstrument => (TUNE_INSTRUMENTS as readonly string[]).includes(word)
const STEPS_WORD = /^[1-9][0-9]*$/
const REST = '-'

/** One token of a bar: a pitch or drum word (null for a rest) held for some steps. */
export interface BarToken {
  readonly word: string | null
  readonly steps: number
}

export type BarReading =
  | { readonly ok: true; readonly tokens: readonly BarToken[]; readonly steps: number }
  | { readonly ok: false; readonly kind: 'number' | 'word'; readonly what: string }

/** Reads one bar. A token is `word:steps`, tokens split by one space. */
export function readBar(bar: string, drums: boolean): BarReading {
  if (bar === '') return { ok: false, kind: 'word', what: 'an empty bar' }
  const tokens: BarToken[] = []
  let steps = 0
  for (const token of bar.split(' ')) {
    const colon = token.lastIndexOf(':')
    if (colon <= 0) return { ok: false, kind: 'word', what: `"${token}" is not word:steps` }
    const word = token.slice(0, colon)
    const held = token.slice(colon + 1)
    if (!STEPS_WORD.test(held)) return { ok: false, kind: 'number', what: `"${token}" holds no whole number of steps` }
    if (word !== REST && (drums ? !isDrum(word) : pitchHz(word) === null)) {
      return { ok: false, kind: 'word', what: drums ? `"${word}" is not a drum` : `"${word}" is not a pitch` }
    }
    tokens.push({ word: word === REST ? null : word, steps: Number(held) })
    steps += Number(held)
  }
  return { ok: true, tokens, steps }
}

const within = (value: number, min: number, max: number): boolean => Number.isFinite(value) && value >= min && value <= max
const isWhole = (value: number, min: number, max: number): boolean => Number.isInteger(value) && value >= min && value <= max

/** Everything wrong with a tune, in a fixed order; empty when it plays. */
export function tuneProblems(spec: TuneSpec): TuneProblem[] {
  const problems: TuneProblem[] = []
  const tune = (kind: 'number' | 'word', what: string): void => { problems.push({ part: 'tune', bar: null, kind, what }) }
  if (!isWhole(spec.tempo, TUNE_LIMITS.tempoMin, TUNE_LIMITS.tempoMax)) tune('number', `tempo ${spec.tempo} is not a whole ${TUNE_LIMITS.tempoMin}..${TUNE_LIMITS.tempoMax}`)
  if (!isWhole(spec.beatsPerBar, 1, TUNE_LIMITS.beatsPerBarMax)) tune('number', `beatsPerBar ${spec.beatsPerBar} is not a whole 1..${TUNE_LIMITS.beatsPerBarMax}`)
  if (!isWhole(spec.stepsPerBeat, 1, TUNE_LIMITS.stepsPerBeatMax)) tune('number', `stepsPerBeat ${spec.stepsPerBeat} is not a whole 1..${TUNE_LIMITS.stepsPerBeatMax}`)
  if (spec.swing !== undefined && !within(spec.swing, 0, TUNE_LIMITS.swingMax)) tune('number', `swing ${spec.swing} is outside 0..${TUNE_LIMITS.swingMax}`)
  if (spec.echo) {
    if (!within(spec.echo.delay, TUNE_LIMITS.echoDelayMin, TUNE_LIMITS.echoDelayMax)) tune('number', `echo delay ${spec.echo.delay} is outside ${TUNE_LIMITS.echoDelayMin}..${TUNE_LIMITS.echoDelayMax}`)
    if (!within(spec.echo.feedback, 0, TUNE_LIMITS.echoFeedbackMax)) tune('number', `echo feedback ${spec.echo.feedback} is outside 0..${TUNE_LIMITS.echoFeedbackMax}`)
    if (!within(spec.echo.mix, 0, 1)) tune('number', `echo mix ${spec.echo.mix} is outside 0..1`)
  }
  const barSteps = spec.beatsPerBar * spec.stepsPerBeat
  const melodyBars = spec.melody.bars.length
  const part = (name: TunePartName, bars: readonly string[], level: number | undefined, drums: boolean): void => {
    if (bars.length < 1 || bars.length > TUNE_LIMITS.barsMax) {
      problems.push({ part: name, bar: null, kind: 'number', what: `${bars.length} bars; a part has 1..${TUNE_LIMITS.barsMax}` })
    } else if (melodyBars > 0 && melodyBars % bars.length !== 0) {
      problems.push({ part: name, bar: null, kind: 'number', what: `${bars.length} bars do not divide the melody's ${melodyBars}` })
    }
    if (level !== undefined && !within(level, 0, 1)) problems.push({ part: name, bar: null, kind: 'number', what: `level ${level} is outside 0..1` })
    bars.forEach((bar, index) => {
      const read = readBar(bar, drums)
      if (!read.ok) problems.push({ part: name, bar: index, kind: read.kind, what: read.what })
      else if (read.steps !== barSteps) problems.push({ part: name, bar: index, kind: 'number', what: `${read.steps} steps; a bar holds ${barSteps}` })
    })
  }
  const voice = (name: TunePartName, value: TuneVoice): void => {
    if (!isInstrument(value.instrument)) problems.push({ part: name, bar: null, kind: 'word', what: `"${value.instrument}" is not an instrument` })
    if (value.gate !== undefined && !within(value.gate, TUNE_LIMITS.gateMin, 1)) problems.push({ part: name, bar: null, kind: 'number', what: `gate ${value.gate} is outside ${TUNE_LIMITS.gateMin}..1` })
    if (value.echo && !spec.echo) problems.push({ part: name, bar: null, kind: 'word', what: 'it sends to an echo the tune does not have' })
    part(name, value.bars, value.level, false)
  }
  voice('melody', spec.melody)
  if (spec.harmony) voice('harmony', spec.harmony)
  voice('bass', spec.bass)
  part('drums', spec.drums.bars, spec.drums.level, true)
  return problems
}

/** One note of a compiled tune, on the step grid of one pass. */
export interface ScoreNote {
  readonly voice: 'melody' | 'harmony' | 'bass'
  readonly at: number
  readonly steps: number
  readonly pitch: string
  readonly hz: number
}

export interface ScoreHit {
  readonly at: number
  readonly drum: TuneDrum
}

/** A tune laid out on its step grid: one pass, every note and hit by step. */
export interface TuneScore {
  readonly spec: TuneSpec
  readonly barSteps: number
  /** Steps in one pass: the melody's bars. */
  readonly length: number
  readonly stepSeconds: number
  /** Sorted by step, then voice order (melody, harmony, bass). */
  readonly notes: readonly ScoreNote[]
  readonly hits: readonly ScoreHit[]
}

const SECONDS_PER_MINUTE = 60

/** Lays a tune out step by step; null when it has a problem. Shorter parts
 *  repeat to the melody's length. */
export function compileTune(spec: TuneSpec): TuneScore | null {
  if (tuneProblems(spec).length > 0) return null
  const barSteps = spec.beatsPerBar * spec.stepsPerBeat
  const length = spec.melody.bars.length * barSteps
  const lay = <T>(bars: readonly string[], drums: boolean, make: (token: BarToken, at: number) => T): T[] => {
    const out: T[] = []
    for (let bar = 0; bar < spec.melody.bars.length; bar++) {
      let at = bar * barSteps
      const read = readBar(bars[bar % bars.length], drums)
      for (const token of read.ok ? read.tokens : []) {
        if (token.word !== null) out.push(make(token, at))
        at += token.steps
      }
    }
    return out
  }
  const voices: ['melody' | 'harmony' | 'bass', TuneVoice | undefined][] = [['melody', spec.melody], ['harmony', spec.harmony], ['bass', spec.bass]]
  const notes = voices.flatMap(([voice, value]) => (value
    ? lay(value.bars, false, (token, at): ScoreNote => ({ voice, at, steps: token.steps, pitch: token.word!, hz: pitchHz(token.word!)! }))
    : []))
  notes.sort((a, b) => a.at - b.at)
  const hits = lay(spec.drums.bars, true, (token, at): ScoreHit => ({ at, drum: token.word as TuneDrum }))
  return { spec, barSteps, length, stepSeconds: SECONDS_PER_MINUTE / spec.tempo / spec.stepsPerBeat, notes, hits }
}

/** How late a step's onset falls for swing: only the step on the half-beat,
 *  when a beat splits evenly, held back by `swing` of a half-beat. In seconds. */
export function swingDelay(score: TuneScore, at: number): number {
  const { stepsPerBeat, swing } = score.spec
  if (!swing || stepsPerBeat % 2 !== 0) return 0
  return at % stepsPerBeat === stepsPerBeat / 2 ? swing * (stepsPerBeat / 2) * score.stepSeconds : 0
}

/** Seconds one pass of a tune lasts. */
export function tuneSeconds(score: TuneScore): number {
  return score.length * score.stepSeconds
}

// ── Sound ───────────────────────────────────────────────────────────────────

/** Where a player's sound goes: a context and the node it plays into. */
export interface TuneOutput {
  readonly context: AudioContext
  readonly destination: AudioNode
}

/** The timers a player uses; a spec hands in its own. */
export interface TuneTimer {
  every(milliseconds: number, run: () => void): () => void
  after(milliseconds: number, run: () => void): () => void
}

const WINDOW_TIMER: TuneTimer = {
  every: (milliseconds, run) => { const handle = setInterval(run, milliseconds); return () => clearInterval(handle) },
  after: (milliseconds, run) => { const handle = setTimeout(run, milliseconds); return () => clearTimeout(handle) },
}

/** How an instrument sounds: a wave (and overtones at a ratio and level), an
 *  envelope, how much of a written note it holds, and an optional low-pass
 *  and wobble (vibrato, in cents). */
interface Voicing {
  readonly wave: OscillatorType
  readonly overtones?: readonly (readonly [ratio: number, level: number])[]
  readonly peak: number
  readonly attack: number
  readonly decay: number
  readonly hold: number
  readonly release: number
  readonly gate: number
  readonly lowpass?: number
  readonly wobble?: number
}

const VOICINGS: Readonly<Record<TuneInstrument, Voicing>> = {
  reed: { wave: 'square', peak: 0.05, attack: 0.012, decay: 0.1, hold: 0.65, release: 0.06, gate: 0.85, lowpass: 2200 },
  flute: { wave: 'triangle', peak: 0.1, attack: 0.03, decay: 0.15, hold: 0.8, release: 0.1, gate: 0.92, wobble: 10 },
  whistle: { wave: 'sine', peak: 0.085, attack: 0.035, decay: 0.2, hold: 0.85, release: 0.1, gate: 0.9, wobble: 14 },
  pluck: { wave: 'triangle', overtones: [[2, 0.25]], peak: 0.09, attack: 0.002, decay: 0.12, hold: 0, release: 0.05, gate: 0.7, lowpass: 3000 },
  glass: { wave: 'sine', overtones: [[3, 0.3], [5.4, 0.12]], peak: 0.07, attack: 0.002, decay: 0.35, hold: 0, release: 0.25, gate: 1 },
  brass: { wave: 'sawtooth', peak: 0.075, attack: 0.04, decay: 0.25, hold: 0.7, release: 0.08, gate: 0.9, lowpass: 1600 },
  buzz: { wave: 'sawtooth', overtones: [[1.01, 0.5]], peak: 0.06, attack: 0.008, decay: 0.12, hold: 0.6, release: 0.05, gate: 0.8, lowpass: 1300 },
  round: { wave: 'triangle', overtones: [[2, 0.35]], peak: 0.15, attack: 0.005, decay: 0.18, hold: 0.7, release: 0.06, gate: 0.9 },
  thump: { wave: 'square', peak: 0.07, attack: 0.003, decay: 0.07, hold: 0.4, release: 0.04, gate: 0.7, lowpass: 420 },
}

/** A drum: a swept tone or a filtered noise burst. */
type DrumSound =
  | { readonly sound: 'tone'; readonly wave: OscillatorType; readonly from: number; readonly to: number; readonly seconds: number; readonly peak: number }
  | { readonly sound: 'noise'; readonly filter: BiquadFilterType; readonly hz: number; readonly q: number; readonly seconds: number; readonly peak: number; readonly attack: number }

const DRUM_SOUNDS: Readonly<Record<TuneDrum, readonly DrumSound[]>> = {
  k: [{ sound: 'tone', wave: 'sine', from: 140, to: 48, seconds: 0.11, peak: 0.3 }],
  s: [
    { sound: 'noise', filter: 'bandpass', hz: 1800, q: 0.7, seconds: 0.13, peak: 0.12, attack: 0.002 },
    { sound: 'tone', wave: 'triangle', from: 180, to: 170, seconds: 0.05, peak: 0.08 },
  ],
  h: [{ sound: 'noise', filter: 'highpass', hz: 6500, q: 0.7, seconds: 0.035, peak: 0.05, attack: 0.001 }],
  t: [{ sound: 'tone', wave: 'square', from: 2600, to: 2600, seconds: 0.012, peak: 0.03 }],
  x: [{ sound: 'noise', filter: 'bandpass', hz: 4200, q: 1.2, seconds: 0.07, peak: 0.045, attack: 0.015 }],
  o: [{ sound: 'tone', wave: 'sine', from: 210, to: 120, seconds: 0.2, peak: 0.18 }],
}

/** How far ahead notes are put on the audio clock, and how often the window is topped up. */
const AHEAD_SECONDS = 0.25
const TOP_UP_MS = 60
/** A start a little after now, so the first notes are not late. */
const LEAD_SECONDS = 0.05
/** A note missed by more than this (a sleeping tab) is dropped, never played late. */
const LATE_SECONDS = 0.5
const FADE_SECONDS = 0.03
const FADE_MS = 150
const SILENT = 0.0001
const WOBBLE_HZ = 5
const NOISE_SECONDS = 1
const NOISE_SEED = 0x2545f491
const ECHO_DELAY_MAX = 2
/** An echo counts as gone once its repeats fall below this share, and its
 *  tail is never waited on longer than the cap. */
const ECHO_GONE = 0.01
const ECHO_TAIL_MAX = 3

/** The nodes one playing tune owns; all are let go together. */
interface Bus {
  readonly context: AudioContext
  readonly gain: GainNode
  readonly voices: Readonly<Record<'melody' | 'harmony' | 'bass', AudioNode | null>>
  readonly drums: GainNode
  readonly echo: AudioNode | null
  readonly noise: AudioBuffer
  readonly all: AudioNode[]
}

/** Plays one tune at a time, on loop or once. */
export class TunePlayer {
  readonly #output: () => TuneOutput | null
  readonly #timer: TuneTimer
  #score: TuneScore | null = null
  #bus: Bus | null = null
  #stopTimer: (() => void) | null = null
  /** Audio time the current pass starts, and the next note and hit to place. */
  #passStart = 0
  #nextNote = 0
  #nextHit = 0
  #endsAt = Infinity
  /** Audio time the last sound placed so far has fully let go. */
  #tailEnd = 0

  constructor(output: () => TuneOutput | null = () => null, timer: TuneTimer = WINDOW_TIMER) {
    this.#output = output
    this.#timer = timer
  }

  /** True from play until stop, or until a tune that plays once has ended. */
  get playing(): boolean { return this.#score !== null }
  /** The tune now playing, as written. */
  get tune(): TuneSpec | null { return this.#score?.spec ?? null }

  /** Plays a tune from its top. The tune already playing (the same object)
   *  carries on, so a caller hands the same spec for the same tune; a tune
   *  with a problem plays nothing. The music's level is the channel it plays
   *  into, never the player. */
  play(spec: TuneSpec): void {
    if (this.#score?.spec === spec) return
    this.stop()
    const score = compileTune(spec)
    if (!score) return
    this.#score = score
    this.#stopTimer = this.#timer.every(TOP_UP_MS, () => this.#topUp())
    this.#topUp()
  }

  stop(): void {
    this.#stopTimer?.()
    this.#stopTimer = null
    this.#score = null
    this.#endsAt = Infinity
    this.#tailEnd = 0
    const bus = this.#bus
    this.#bus = null
    if (!bus) return
    bus.gain.gain.setTargetAtTime(0, bus.context.currentTime, FADE_SECONDS)
    this.#timer.after(FADE_MS, () => { for (const node of bus.all) node.disconnect() })
  }

  #topUp(): void {
    const score = this.#score
    if (!score) return
    const output = this.#output()
    if (this.#bus && output?.context !== this.#bus.context) {
      // The sound it played into is gone or made anew: start again there.
      for (const node of this.#bus.all) node.disconnect()
      this.#bus = null
    }
    if (!this.#bus) {
      if (!output) return
      this.#bus = this.#openBus(output, score.spec)
      this.#passStart = output.context.currentTime + LEAD_SECONDS
      this.#nextNote = 0
      this.#nextHit = 0
      // End times from an old sound's clock mean nothing on the new one.
      this.#tailEnd = 0
      this.#endsAt = Infinity
    }
    const bus = this.#bus
    const now = bus.context.currentTime
    if (now >= this.#endsAt) { this.stop(); return }
    const passSeconds = tuneSeconds(score)
    const horizon = now + AHEAD_SECONDS
    for (;;) {
      const note = score.notes[this.#nextNote]
      const hit = score.hits[this.#nextHit]
      if (!note && !hit) {
        // A tune that plays once ends when its last sound has let go and its
        // echo has died away, so the fade never cuts a closing note short.
        if (!score.spec.loop) { this.#endsAt = Math.max(this.#passStart + passSeconds, this.#tailEnd + echoTail(score.spec)); return }
        this.#passStart += passSeconds
        this.#nextNote = 0
        this.#nextHit = 0
        if (this.#passStart > horizon) return
        continue
      }
      const takeNote = note !== undefined && (hit === undefined || note.at <= hit.at)
      const at = takeNote ? note.at : hit.at
      const time = this.#passStart + at * score.stepSeconds + swingDelay(score, at)
      if (time > horizon) return
      // A note missed by more than a moment is dropped, so a late timer never
      // sounds a burst of catch-up notes.
      const sounds = time >= now - LATE_SECONDS
      if (takeNote) {
        if (sounds) this.#sound(bus, score, note, Math.max(time, now))
        this.#nextNote++
      } else {
        if (sounds) this.#drum(bus, hit.drum, Math.max(time, now))
        this.#nextHit++
      }
    }
  }

  #openBus(output: TuneOutput, spec: TuneSpec): Bus {
    const context = output.context
    const all: AudioNode[] = []
    const gain = context.createGain()
    gain.gain.value = 1
    gain.connect(output.destination)
    all.push(gain)
    let echo: Bus['echo'] = null
    if (spec.echo) {
      const delay = context.createDelay(ECHO_DELAY_MAX)
      delay.delayTime.value = spec.echo.delay
      const feedback = context.createGain()
      feedback.gain.value = spec.echo.feedback
      const mix = context.createGain()
      mix.gain.value = spec.echo.mix
      delay.connect(feedback)
      feedback.connect(delay)
      delay.connect(mix)
      mix.connect(gain)
      all.push(delay, feedback, mix)
      echo = delay
    }
    const voiceBus = (value: TuneVoice | undefined): AudioNode | null => {
      if (!value) return null
      const voicing = VOICINGS[value.instrument]
      const level = context.createGain()
      level.gain.value = value.level ?? 1
      level.connect(gain)
      if (value.echo && echo) level.connect(echo)
      all.push(level)
      if (voicing.lowpass === undefined) return level
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = voicing.lowpass
      filter.connect(level)
      all.push(filter)
      return filter
    }
    const drums = context.createGain()
    drums.gain.value = spec.drums.level ?? 1
    drums.connect(gain)
    all.push(drums)
    return {
      context, gain, drums, echo, all,
      voices: { melody: voiceBus(spec.melody), harmony: voiceBus(spec.harmony), bass: voiceBus(spec.bass) },
      noise: noiseBuffer(context),
    }
  }

  #sound(bus: Bus, score: TuneScore, note: ScoreNote, when: number): void {
    const into = bus.voices[note.voice]
    const value = score.spec[note.voice]
    if (!into || !value) return
    const voicing = VOICINGS[value.instrument]
    const held = note.steps * score.stepSeconds * (value.gate ?? voicing.gate)
    // A note held shorter than its attack still rises to the peak, then lets go.
    const peakAt = when + voicing.attack
    const end = Math.max(when + held, peakAt)
    const envelope = bus.context.createGain()
    envelope.gain.setValueAtTime(0, when)
    envelope.gain.linearRampToValueAtTime(voicing.peak, peakAt)
    if (end > peakAt) envelope.gain.setTargetAtTime(voicing.peak * voicing.hold, peakAt, voicing.decay / 3)
    envelope.gain.setTargetAtTime(0, end, voicing.release / 3)
    envelope.connect(into)
    const stopAt = end + voicing.release * 2
    this.#tailEnd = Math.max(this.#tailEnd, stopAt)
    const partials: (readonly [number, number])[] = [[1, 1], ...(voicing.overtones ?? [])]
    let ended = 0
    for (const [ratio, level] of partials) {
      const oscillator = bus.context.createOscillator()
      oscillator.type = voicing.wave
      oscillator.frequency.value = note.hz * ratio
      let head: AudioNode = oscillator
      if (level !== 1) {
        const partial = bus.context.createGain()
        partial.gain.value = level
        oscillator.connect(partial)
        head = partial
      }
      head.connect(envelope)
      const wobble: AudioNode[] = []
      if (voicing.wobble) {
        const swing = bus.context.createOscillator()
        swing.frequency.value = WOBBLE_HZ
        const depth = bus.context.createGain()
        depth.gain.value = voicing.wobble
        swing.connect(depth)
        depth.connect(oscillator.detune)
        swing.start(when)
        swing.stop(stopAt)
        wobble.push(swing, depth)
      }
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect()
        if (head !== oscillator) head.disconnect()
        for (const node of wobble) node.disconnect()
        if (++ended === partials.length) envelope.disconnect()
      })
      oscillator.start(when)
      oscillator.stop(stopAt)
    }
  }

  #drum(bus: Bus, drum: TuneDrum, when: number): void {
    for (const part of DRUM_SOUNDS[drum]) {
      const envelope = bus.context.createGain()
      envelope.connect(bus.drums)
      const end = when + part.seconds
      this.#tailEnd = Math.max(this.#tailEnd, end)
      let source: AudioScheduledSourceNode
      if (part.sound === 'tone') {
        const oscillator = bus.context.createOscillator()
        oscillator.type = part.wave
        oscillator.frequency.setValueAtTime(part.from, when)
        if (part.to !== part.from) oscillator.frequency.exponentialRampToValueAtTime(part.to, end)
        oscillator.connect(envelope)
        envelope.gain.setValueAtTime(part.peak, when)
        source = oscillator
      } else {
        const noise = bus.context.createBufferSource()
        noise.buffer = bus.noise
        const filter = bus.context.createBiquadFilter()
        filter.type = part.filter
        filter.frequency.value = part.hz
        filter.Q.value = part.q
        noise.connect(filter)
        filter.connect(envelope)
        envelope.gain.setValueAtTime(SILENT, when)
        envelope.gain.linearRampToValueAtTime(part.peak, when + part.attack)
        source = noise
        source.addEventListener('ended', () => filter.disconnect())
      }
      envelope.gain.exponentialRampToValueAtTime(SILENT, end)
      source.addEventListener('ended', () => { source.disconnect(); envelope.disconnect() })
      source.start(when)
      source.stop(end)
    }
  }
}

/** How long a tune's echo rings on after its last sound: repeats until they
 *  fall below ECHO_GONE, never longer than ECHO_TAIL_MAX. */
export function echoTail(spec: TuneSpec): number {
  const echo = spec.echo
  if (!echo) return 0
  const repeats = echo.feedback > 0 ? Math.ceil(Math.log(ECHO_GONE) / Math.log(echo.feedback)) : 1
  return Math.min(echo.delay * Math.max(1, repeats), ECHO_TAIL_MAX)
}

/** One second of steady noise, the same every time. */
function noiseBuffer(context: AudioContext): AudioBuffer {
  const length = Math.round(context.sampleRate * NOISE_SECONDS)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const data = buffer.getChannelData(0)
  let state = NOISE_SEED
  for (let index = 0; index < length; index++) {
    // xorshift: a cheap steady hiss with no call on the platform's randomness
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    data[index] = (state >>> 0) / 0x80000000 - 1
  }
  return buffer
}
