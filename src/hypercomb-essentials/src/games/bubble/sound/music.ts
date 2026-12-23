// games/bubble/sound/music.ts
//
// THE SEQUENCER. A tune is note data (sound/tunes.ts): a tempo, a bar shape
// and a few parts, each written one bar to a string of `pitch:steps` tokens.
// This file reads that data, works out when every note falls, and plays it.
//
// The timing is pure functions (a note's time, bar math, which notes start in
// a window), so it is tested with no audio at all. Playing is a lookahead
// scheduler: every frame, update() books the notes of the next fraction of a
// second against the audio clock. The beat stays steady however the frames
// fall, and a note booked a moment early can still be taken back when the
// scene changes or the sound is muted.
//
// The music runs on its own AudioContext instead of going through
// games/audio.ts. GameAudio keeps its context, clock and output to itself,
// books a sound only relative to "now", and cannot take one back. A tune
// needs all three: a clock to book against, a bus to fade, notes to cancel.

type MusicInstrument =
  | 'reed' | 'flute' | 'whistle' | 'pluck' | 'glass' | 'brass' | 'buzz' | 'round' | 'thump'
type MusicDrum = 'kick' | 'snare' | 'hat' | 'tick' | 'shaker' | 'tom'

/** One voice of a tune. */
interface TunePart {
  readonly instrument: MusicInstrument
  /** One string per bar of `pitch:steps` tokens (`C5:2`, `F#4:1`, `Bb3:4`); `-:2` is a rest. */
  readonly bars: readonly string[]
  /** Loudness against the instrument's own (1: as it is). */
  readonly level?: number
  /** How much of each written note sounds, 0..1 (the instrument's own when absent). */
  readonly gate?: number
  /** Sent through the tune's echo as well. */
  readonly echo?: boolean
}

/** The light percussion: k kick, s snare, h hat, t tick, x shaker, o tom, `-` a rest. */
interface TuneDrums {
  readonly bars: readonly string[]
  readonly level?: number
}

interface TuneEcho {
  /** Seconds between repeats. */
  readonly delay: number
  /** 0..0.9: how much of each repeat comes round again. */
  readonly feedback: number
  /** 0..1: how loud the repeats are. */
  readonly mix: number
}

/** A tune as written. The melody's bar count is the tune's length; any part
 *  with fewer bars repeats under it (its bar count must divide the melody's). */
export interface TuneSpec {
  /** Beats a minute. */
  readonly tempo: number
  readonly beatsPerBar: number
  /** The grid a beat is split into: 4 writes sixteenths of a quarter beat. */
  readonly stepsPerBeat: number
  /** Starts again from the top (a scene), or plays once (a jingle). */
  readonly loop: boolean
  readonly melody: TunePart
  readonly bass: TunePart
  /** A second voice: arpeggios, twinkles, the after-beats of a waltz. */
  readonly harmony?: TunePart
  readonly drums: TuneDrums
  readonly echo?: TuneEcho
  /** 0..0.5: how late the second half of each beat falls, in half-beats (a lilt). */
  readonly swing?: number
}

interface TimedNote {
  /** The step it starts on, within its part's own cycle. */
  readonly step: number
  readonly steps: number
  /** MIDI note number (60 is middle C). */
  readonly pitch: number
}

interface TimedHit {
  readonly step: number
  readonly drum: MusicDrum
}

interface CompiledVoice {
  readonly instrument: MusicInstrument
  readonly level: number
  readonly gate: number | null
  readonly echo: boolean
  /** Steps after which the part repeats. */
  readonly cycle: number
  readonly notes: readonly TimedNote[]
}

/** A tune turned into timed notes, ready to schedule. */
export interface CompiledTune {
  readonly spec: TuneSpec
  readonly barSteps: number
  /** Steps in one pass of the tune. */
  readonly length: number
  /** The melody, the bass, then the harmony when there is one. */
  readonly voices: readonly CompiledVoice[]
  readonly drums: { readonly level: number; readonly cycle: number; readonly hits: readonly TimedHit[] }
}

// ── instruments ──────────────────────────────────────────────────────────

interface InstrumentSpec {
  readonly wave: OscillatorType
  /** Harmonic levels, the note itself first, for a wave the four built-in
   *  shapes do not offer. `wave` stands in where a browser cannot make one. */
  readonly partials?: readonly number[]
  /** Peak gain of one note. */
  readonly level: number
  /** Seconds to the peak. */
  readonly attack: number
  /** Time constant of the fall from the peak to the sustain. */
  readonly decay: number
  /** Share of the peak held while the note lasts. */
  readonly sustain: number
  /** Time constant of the fade once the note lets go. */
  readonly release: number
  /** Share of each written note that sounds. */
  readonly gate: number
  /** A low-pass on the part, so the square and saw voices stay mellow. */
  readonly cutoff?: number
  /** Vibrato depth in cents. */
  readonly vibrato?: number
}

// The levels allow for how loud each wave is at the same peak (a square is
// louder than a sine), so every lead sits at about the same loudness, under
// the effects.
const INSTRUMENTS: Readonly<Record<MusicInstrument, InstrumentSpec>> = {
  // a bright lead with its edge taken off
  reed: { wave: 'square', level: 0.06, attack: 0.008, decay: 0.12, sustain: 0.6, release: 0.05, gate: 0.85, cutoff: 2600 },
  // a soft round lead that breathes
  flute: { wave: 'triangle', level: 0.11, attack: 0.02, decay: 0.2, sustain: 0.75, release: 0.08, gate: 0.9, vibrato: 9 },
  // a pure, airy lead
  whistle: { wave: 'sine', level: 0.09, attack: 0.04, decay: 0.3, sustain: 0.8, release: 0.12, gate: 0.92, vibrato: 12 },
  // short and bright, for busy lines
  pluck: { wave: 'square', level: 0.065, attack: 0.003, decay: 0.07, sustain: 0, release: 0.04, gate: 0.6, cutoff: 2400 },
  // a struck glass: a ring two octaves over the note, dying away
  glass: { wave: 'sine', partials: [1, 0, 0, 0.35], level: 0.08, attack: 0.002, decay: 0.25, sustain: 0, release: 0.2, gate: 1 },
  // a warm horn for fanfares and processions
  brass: { wave: 'sawtooth', level: 0.1, attack: 0.03, decay: 0.2, sustain: 0.7, release: 0.08, gate: 0.88, cutoff: 1800 },
  // a reedy edge for storms and battles
  buzz: { wave: 'sawtooth', level: 0.085, attack: 0.01, decay: 0.15, sustain: 0.55, release: 0.05, gate: 0.8, cutoff: 1500 },
  // the round bass: a few overtones, so it is heard on a laptop's small speakers too
  round: { wave: 'triangle', partials: [1, 0.5, 0.28, 0.12, 0.06], level: 0.16, attack: 0.006, decay: 0.2, sustain: 0.7, release: 0.05, gate: 0.9 },
  // a punchy bass for driving tunes
  thump: { wave: 'square', level: 0.075, attack: 0.004, decay: 0.08, sustain: 0.45, release: 0.04, gate: 0.7, cutoff: 480 },
}

interface DrumShape {
  /** Filtered noise, or a pitched blip. */
  readonly noise: boolean
  readonly wave: OscillatorType
  /** Pitch (or filter frequency) at the hit and where it sweeps to. */
  readonly from: number
  readonly to: number
  readonly sweep: number
  readonly filter: BiquadFilterType
  readonly q: number
  readonly peak: number
  readonly attack: number
  /** Time constant of the fall after the hit. */
  readonly decay: number
}

const DRUMS: Readonly<Record<MusicDrum, DrumShape>> = {
  kick: { noise: false, wave: 'sine', from: 150, to: 48, sweep: 0.09, filter: 'lowpass', q: 0.7, peak: 0.35, attack: 0.002, decay: 0.07 },
  tom: { noise: false, wave: 'triangle', from: 220, to: 110, sweep: 0.14, filter: 'lowpass', q: 0.7, peak: 0.22, attack: 0.002, decay: 0.09 },
  tick: { noise: false, wave: 'triangle', from: 2100, to: 2100, sweep: 0, filter: 'lowpass', q: 0.7, peak: 0.06, attack: 0.001, decay: 0.012 },
  snare: { noise: true, wave: 'sine', from: 1800, to: 1800, sweep: 0, filter: 'bandpass', q: 0.8, peak: 0.18, attack: 0.001, decay: 0.045 },
  hat: { noise: true, wave: 'sine', from: 7200, to: 7200, sweep: 0, filter: 'highpass', q: 0.7, peak: 0.06, attack: 0.001, decay: 0.016 },
  shaker: { noise: true, wave: 'sine', from: 5200, to: 5200, sweep: 0, filter: 'bandpass', q: 1.2, peak: 0.05, attack: 0.012, decay: 0.03 },
}

const NOTE_LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const DRUM_LETTERS: Readonly<Record<string, MusicDrum>> = { k: 'kick', s: 'snare', h: 'hat', t: 'tick', x: 'shaker', o: 'tom' }
/** Where a lead or harmony voice may go: high enough for small speakers, below a shrill top. */
const LEAD_RANGE: readonly [number, number] = [48, 96]
/** Where a bass may go: above the rumble nothing plays back. */
const BASS_RANGE: readonly [number, number] = [28, 64]

// ── timing, as plain arithmetic ──────────────────────────────────────────

/** Seconds of music booked ahead of the audio clock: enough to ride out a slow frame. */
const LOOKAHEAD = 0.2
/** After a stall the music picks up this soon after now. */
const RESUME_LEAD = 0.05
/** A tune leaving fades over this long; the next starts this long after the switch. */
const SCENE_FADE = 0.3
const SCENE_GAP = 0.35
/** The first tune after silence starts almost at once. */
const FIRST_LEAD = 0.06
/** A tune picked up where it stopped fades in over this long. */
const RESUME_FADE = 0.25
/** How long a one-shot's last notes are given to ring out. */
const TAIL = 0.6
/** A note's oscillator runs this many release time constants past its let-go (by then it is silent). */
const RELEASE_SPAN = 5
/** The music's share of the output, and the backdrop's level under a jingle. */
const MUSIC_LEVEL = 0.45
const STING_DUCK = 0.25
/** No window spans more passes of a part than this (a guard against a bad clock). */
const MAX_WINDOW_LAPS = 64
const NOISE_SECONDS = 0.5

/** The MIDI number of a note name (C4 is 60), or null when it is not one. */
export function noteNumber(name: string): number | null {
  const match = /^([A-G])([#b]?)(\d)$/.exec(name)
  if (!match) return null
  const shift = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  return (Number(match[3]) + 1) * 12 + NOTE_LETTERS[match[1]] + shift
}

/** Hertz of a MIDI note (A4, 69, is 440). */
export function noteFrequency(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12)
}

/** Steps in one bar. */
export function barSteps(spec: Pick<TuneSpec, 'beatsPerBar' | 'stepsPerBeat'>): number {
  return spec.beatsPerBar * spec.stepsPerBeat
}

/** Seconds one step lasts at a speed (1: as written). */
export function stepSeconds(spec: Pick<TuneSpec, 'tempo' | 'stepsPerBeat'>, speed = 1): number {
  return 60 / (spec.tempo * spec.stepsPerBeat * speed)
}

/** Seconds one pass of a tune lasts. */
export function tuneSeconds(spec: TuneSpec, speed = 1): number {
  return spec.melody.bars.length * barSteps(spec) * stepSeconds(spec, speed)
}

/** When a step sounds on a timeline whose step 0 falls at `start`. Swing
 *  holds back the second half of each beat by `swing` of a half-beat. */
export function stepTime(step: number, start: number, stepDuration: number, swing = 0, stepsPerBeat = 1): number {
  const time = start + step * stepDuration
  if (!(swing > 0) || stepsPerBeat % 2 !== 0 || !Number.isInteger(step)) return time
  const half = stepsPerBeat / 2
  return ((step % stepsPerBeat) + stepsPerBeat) % stepsPerBeat === half ? time + swing * half * stepDuration : time
}

/** The events of a repeating part that start in the window [from, to) of the
 *  tune's timeline, in order, with the timeline step each falls on. The part
 *  repeats every `cycle` steps; nothing starts at or after `end` (a tune that
 *  plays once). `events` must be in step order. */
export function startsInWindow<T extends { readonly step: number }>(
  events: readonly T[], cycle: number, from: number, to: number, end = Infinity,
): { readonly at: number; readonly event: T }[] {
  const found: { at: number; event: T }[] = []
  const upper = Math.min(to, end)
  if (!(cycle > 0) || !events.length || !(upper > from)) return found
  let lap = Math.max(0, Math.floor(from / cycle))
  for (let laps = 0; lap * cycle < upper && laps < MAX_WINDOW_LAPS; lap++, laps++) {
    for (const event of events) {
      const at = lap * cycle + event.step
      if (at >= upper) break
      if (at >= from) found.push({ at, event })
    }
  }
  return found
}

/** Where a timeline's step 0 must move when its speed changes at `cursor`, so
 *  the cursor's moment stays put and only what follows speeds up or slows. */
export function retimeStart(cursor: number, start: number, oldStep: number, newStep: number): number {
  return start + cursor * (oldStep - newStep)
}

/** A timeline that fell behind the clock (a stalled frame, a sleeping tab)
 *  picks up where it stopped: when the cursor's moment has passed, everything
 *  not yet played moves later, to just after now. */
export function catchUpStart(cursor: number, start: number, stepDuration: number, now: number, lead = RESUME_LEAD): number {
  const due = start + cursor * stepDuration
  return due < now ? start + (now + lead - due) : start
}

// ── reading the notation ─────────────────────────────────────────────────

interface Token {
  readonly symbol: string
  readonly steps: number
}

function readBar(text: string): { readonly tokens: Token[]; readonly problem: string | null } {
  const tokens: Token[] = []
  for (const word of String(text).trim().split(/\s+/)) {
    if (!word) continue
    const match = /^([^:\s]+):(\d+)$/.exec(word)
    if (!match || Number(match[2]) < 1) return { tokens, problem: `cannot read "${word}"` }
    tokens.push({ symbol: match[1], steps: Number(match[2]) })
  }
  return { tokens, problem: null }
}

/** Walk a part's bars, handing each sounding token its step. Tokens that
 *  spill past their bar are dropped (tuneProblems reports them). */
function walkBars(bars: readonly string[], bar: number, visit: (symbol: string, step: number, steps: number) => void): void {
  bars.forEach((text, index) => {
    const end = (index + 1) * bar
    let step = index * bar
    for (const token of readBar(text).tokens) {
      if (step + token.steps > end) break
      if (token.symbol !== '-') visit(token.symbol, step, token.steps)
      step += token.steps
    }
  })
}

function compileVoice(part: TunePart, bar: number): CompiledVoice {
  const notes: TimedNote[] = []
  walkBars(part.bars, bar, (symbol, step, steps) => {
    const pitch = noteNumber(symbol)
    if (pitch !== null) notes.push({ step, steps, pitch })
  })
  return {
    instrument: part.instrument,
    level: part.level ?? 1,
    gate: part.gate ?? null,
    echo: part.echo === true,
    cycle: part.bars.length * bar,
    notes,
  }
}

/** A tune's notes laid out on its grid. Unreadable tokens are skipped. */
export function compileTune(spec: TuneSpec): CompiledTune {
  const bar = barSteps(spec)
  const parts = spec.harmony ? [spec.melody, spec.bass, spec.harmony] : [spec.melody, spec.bass]
  const hits: TimedHit[] = []
  walkBars(spec.drums.bars, bar, (symbol, step) => {
    const drum = DRUM_LETTERS[symbol]
    if (drum) hits.push({ step, drum })
  })
  return {
    spec,
    barSteps: bar,
    length: spec.melody.bars.length * bar,
    voices: parts.map(part => compileVoice(part, bar)),
    drums: { level: spec.drums.level ?? 1, cycle: spec.drums.bars.length * bar, hits },
  }
}

/** Everything wrong with a tune, in words. An empty list means it plays. */
export function tuneProblems(spec: TuneSpec): string[] {
  const problems: string[] = []
  const say = (text: string): void => { problems.push(text) }
  if (!(spec.tempo >= 40 && spec.tempo <= 240)) say(`the tempo ${spec.tempo} is outside 40-240`)
  if (!Number.isInteger(spec.beatsPerBar) || spec.beatsPerBar < 1 || spec.beatsPerBar > 12) say('a bar holds 1 to 12 beats')
  if (!Number.isInteger(spec.stepsPerBeat) || spec.stepsPerBeat < 1 || spec.stepsPerBeat > 8) say('a beat holds 1 to 8 steps')
  if (spec.swing !== undefined && !(spec.swing >= 0 && spec.swing <= 0.5)) say('swing is 0 to 0.5')
  if (spec.echo && !(spec.echo.delay >= 0.05 && spec.echo.delay <= 1
    && spec.echo.feedback >= 0 && spec.echo.feedback <= 0.9 && spec.echo.mix >= 0 && spec.echo.mix <= 1)) {
    say('the echo needs a delay of 0.05-1 s, feedback 0-0.9 and mix 0-1')
  }
  const bar = barSteps(spec)
  const melodyBars = spec.melody.bars.length

  const checkBars = (label: string, bars: readonly string[], drums: boolean, range: readonly [number, number]): void => {
    if (!bars.length) { say(`${label} has no bars`); return }
    if (melodyBars && melodyBars % bars.length !== 0) say(`${label}'s ${bars.length} bars do not repeat evenly under ${melodyBars}`)
    bars.forEach((text, index) => {
      const where = `${label}, bar ${index + 1}`
      const { tokens, problem } = readBar(text)
      if (problem) { say(`${where}: ${problem}`); return }
      const total = tokens.reduce((sum, token) => sum + token.steps, 0)
      if (total !== bar) say(`${where} adds up to ${total} steps, not ${bar}`)
      for (const { symbol } of tokens) {
        if (symbol === '-') continue
        if (drums) {
          if (!DRUM_LETTERS[symbol]) say(`${where}: "${symbol}" is not a drum`)
          continue
        }
        const pitch = noteNumber(symbol)
        if (pitch === null) say(`${where}: "${symbol}" is not a note`)
        else if (pitch < range[0] || pitch > range[1]) say(`${where}: ${symbol} is out of range`)
      }
    })
  }
  const checkPart = (label: string, part: TunePart, range: readonly [number, number]): void => {
    if (!INSTRUMENTS[part.instrument]) say(`${label} names no instrument this sequencer has`)
    if (part.level !== undefined && !(part.level >= 0 && part.level <= 2)) say(`${label}'s level is 0 to 2`)
    if (part.gate !== undefined && !(part.gate >= 0.05 && part.gate <= 1)) say(`${label}'s gate is 0.05 to 1`)
    if (part.echo && !spec.echo) say(`${label} asks for an echo the tune does not have`)
    checkBars(label, part.bars, false, range)
  }
  checkPart('the melody', spec.melody, LEAD_RANGE)
  checkPart('the bass', spec.bass, BASS_RANGE)
  if (spec.harmony) checkPart('the harmony', spec.harmony, LEAD_RANGE)
  if (spec.drums.level !== undefined && !(spec.drums.level >= 0 && spec.drums.level <= 2)) say('the drums\' level is 0 to 2')
  checkBars('the drums', spec.drums.bars, true, LEAD_RANGE)
  return problems
}

// ── playing ──────────────────────────────────────────────────────────────

interface Voice {
  readonly source: AudioScheduledSourceNode
  readonly nodes: readonly AudioNode[]
  /** The vibrato feeding this note's detune, to unhook when it ends. */
  readonly vibrato: AudioNode | null
  readonly detune: AudioParam | null
  /** When it stops of its own accord: a cut never moves that later. */
  readonly stopAt: number
}

function stopSource(source: AudioScheduledSourceNode, at?: number): void {
  try { if (at === undefined) source.stop(); else source.stop(at) } catch { /* already stopped, or the context is gone */ }
}

function unhook(voice: Voice): void {
  for (const node of voice.nodes) {
    try { node.disconnect() } catch { /* already */ }
  }
  if (voice.vibrato && voice.detune) {
    try { voice.vibrato.disconnect(voice.detune) } catch { /* already */ }
  }
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * NOISE_SECONDS))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  // A fixed seed: the same hiss every time.
  let seed = 0x9e3779b9
  for (let i = 0; i < length; i++) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    data[i] = ((seed >>> 0) / 4294967296) * 2 - 1
  }
  return buffer
}

function makeWaves(ctx: AudioContext): ReadonlyMap<MusicInstrument, PeriodicWave> {
  const waves = new Map<MusicInstrument, PeriodicWave>()
  for (const name of Object.keys(INSTRUMENTS) as MusicInstrument[]) {
    const partials = INSTRUMENTS[name].partials
    if (!partials) continue
    try {
      const imag = new Float32Array(partials.length + 1)
      partials.forEach((level, index) => { imag[index + 1] = level })
      waves.set(name, ctx.createPeriodicWave(new Float32Array(partials.length + 1), imag))
    } catch { /* the plain wave stands in */ }
  }
  return waves
}

/** What every playback shares: the hiss the drums are cut from, the made waves. */
interface Sounds {
  readonly noise: AudioBuffer
  readonly waves: ReadonlyMap<MusicInstrument, PeriodicWave>
}

/** One tune sounding: its own bus, its voices, and where it has booked to. */
class Playback {
  readonly tune: CompiledTune
  readonly #ctx: AudioContext
  readonly #sounds: Sounds
  readonly #bus: GainNode
  /** Where each voice's notes go in (its filter, or its level). */
  readonly #inputs: AudioNode[] = []
  readonly #vibratos: (AudioNode | null)[] = []
  readonly #drums: GainNode
  readonly #lfos: OscillatorNode[] = []
  readonly #built: AudioNode[] = []
  readonly #live = new Set<Voice>()
  #start: number
  #stepDuration: number
  /** Every step before this one is booked. */
  #cursor: number
  /** When it is finished: ended (a one-shot) or faded out. */
  #closeAt = Infinity
  #hits = 0

  constructor(ctx: AudioContext, tune: CompiledTune, destination: AudioNode, begin: number, speed: number, sounds: Sounds, from = 0) {
    this.tune = tune
    this.#ctx = ctx
    this.#sounds = sounds
    this.#stepDuration = stepSeconds(tune.spec, speed)
    this.#cursor = from
    this.#start = begin - from * this.#stepDuration
    this.#bus = this.#node(ctx.createGain())
    if (from > 0) {
      this.#bus.gain.setValueAtTime(0, begin)
      this.#bus.gain.linearRampToValueAtTime(1, begin + RESUME_FADE)
    }
    this.#bus.connect(destination)

    let echo: AudioNode | null = null
    const echoSpec = tune.spec.echo
    if (echoSpec && tune.voices.some(voice => voice.echo)) {
      const delay = this.#node(ctx.createDelay(1))
      delay.delayTime.value = echoSpec.delay
      const feedback = this.#node(ctx.createGain())
      feedback.gain.value = echoSpec.feedback
      const wet = this.#node(ctx.createGain())
      wet.gain.value = echoSpec.mix
      delay.connect(feedback)
      feedback.connect(delay)
      delay.connect(wet)
      wet.connect(this.#bus)
      echo = delay
    }

    for (const voice of tune.voices) {
      const instrument = INSTRUMENTS[voice.instrument]
      const level = this.#node(ctx.createGain())
      level.gain.value = voice.level
      level.connect(this.#bus)
      if (echo && voice.echo) level.connect(echo)
      let input: AudioNode = level
      if (instrument.cutoff) {
        const filter = this.#node(ctx.createBiquadFilter())
        filter.type = 'lowpass'
        filter.frequency.value = instrument.cutoff
        filter.connect(level)
        input = filter
      }
      this.#inputs.push(input)
      let vibrato: AudioNode | null = null
      if (instrument.vibrato) {
        // One slow wobble per part, shared by its notes.
        const lfo = ctx.createOscillator()
        lfo.frequency.value = 5.5
        const depth = this.#node(ctx.createGain())
        depth.gain.value = instrument.vibrato
        lfo.connect(depth)
        lfo.start(begin)
        this.#lfos.push(lfo)
        vibrato = depth
      }
      this.#vibratos.push(vibrato)
    }
    this.#drums = this.#node(ctx.createGain())
    this.#drums.gain.value = tune.drums.level
    this.#drums.connect(this.#bus)
  }

  /** The step sounding at `now` (0 before the tune begins). */
  positionAt(now: number): number {
    return Math.max(0, (now - this.#start) / this.#stepDuration)
  }

  finished(now: number): boolean {
    return now >= this.#closeAt
  }

  /** Book every note that starts before `horizon`. Silent: move on without sounding (muted). */
  book(now: number, horizon: number, silent: boolean): void {
    if (this.#closeAt !== Infinity) return
    const end = this.tune.spec.loop ? Infinity : this.tune.length
    if (this.#cursor < end) this.#start = catchUpStart(this.#cursor, this.#start, this.#stepDuration, now)
    const to = Math.min(end, (horizon - this.#start) / this.#stepDuration)
    if (to > this.#cursor) {
      if (!silent) this.#bookWindow(this.#cursor, to, end)
      this.#cursor = to
    }
    if (this.#cursor >= end) this.#closeAt = this.#timeOf(end) + TAIL
  }

  /** Change speed in place: what is booked stays, what follows moves. */
  setSpeed(speed: number): void {
    const duration = stepSeconds(this.tune.spec, speed)
    this.#start = retimeStart(this.#cursor, this.#start, this.#stepDuration, duration)
    this.#stepDuration = duration
  }

  /** Fade out and finish. */
  fade(now: number, seconds: number): void {
    const closeAt = Math.min(this.#closeAt, now + seconds)
    const level = this.#bus.gain
    level.cancelScheduledValues(now)
    level.setTargetAtTime(0, now, Math.max(0.005, seconds / 5))
    this.#closeAt = closeAt
    this.#cut(closeAt)
  }

  /** Stop every booked note at `at` (the music was muted). */
  hush(at: number): void {
    this.#cut(at)
  }

  close(): void {
    for (const voice of this.#live) {
      stopSource(voice.source)
      unhook(voice)
    }
    this.#live.clear()
    for (const lfo of this.#lfos) {
      stopSource(lfo)
      try { lfo.disconnect() } catch { /* already */ }
    }
    for (const node of this.#built) {
      try { node.disconnect() } catch { /* already */ }
    }
    this.#closeAt = -Infinity
  }

  #cut(at: number): void {
    for (const voice of this.#live) {
      if (at < voice.stopAt) stopSource(voice.source, at)
    }
  }

  #node<T extends AudioNode>(node: T): T {
    this.#built.push(node)
    return node
  }

  #timeOf(step: number): number {
    const spec = this.tune.spec
    return stepTime(step, this.#start, this.#stepDuration, spec.swing ?? 0, spec.stepsPerBeat)
  }

  #bookWindow(from: number, to: number, end: number): void {
    this.tune.voices.forEach((voice, index) => {
      for (const { at, event } of startsInWindow(voice.notes, voice.cycle, from, to, end)) {
        this.#playNote(voice, index, event.pitch, this.#timeOf(at), this.#timeOf(at + event.steps))
      }
    })
    const drums = this.tune.drums
    for (const { at, event } of startsInWindow(drums.hits, drums.cycle, from, to, end)) {
      this.#playHit(DRUMS[event.drum], this.#timeOf(at))
    }
  }

  #playNote(voice: CompiledVoice, index: number, pitch: number, begin: number, finish: number): void {
    const ctx = this.#ctx
    const instrument = INSTRUMENTS[voice.instrument]
    const osc = ctx.createOscillator()
    const wave = this.#sounds.waves.get(voice.instrument)
    if (wave) osc.setPeriodicWave(wave)
    else osc.type = instrument.wave
    osc.frequency.setValueAtTime(noteFrequency(pitch), begin)
    const gain = ctx.createGain()
    const level = gain.gain
    const peakAt = begin + instrument.attack
    const letGo = Math.max(peakAt, begin + (finish - begin) * (voice.gate ?? instrument.gate))
    level.setValueAtTime(0, begin)
    level.linearRampToValueAtTime(instrument.level, peakAt)
    level.setTargetAtTime(instrument.level * instrument.sustain, peakAt, instrument.decay)
    level.setTargetAtTime(0, letGo, instrument.release)
    osc.connect(gain)
    gain.connect(this.#inputs[index])
    const vibrato = this.#vibratos[index]
    if (vibrato) vibrato.connect(osc.detune)
    const stopAt = letGo + instrument.release * RELEASE_SPAN
    osc.start(begin)
    osc.stop(stopAt)
    this.#track({ source: osc, nodes: [osc, gain], vibrato, detune: vibrato ? osc.detune : null, stopAt })
  }

  #playHit(shape: DrumShape, at: number): void {
    const ctx = this.#ctx
    const gain = ctx.createGain()
    const level = gain.gain
    level.setValueAtTime(0, at)
    level.linearRampToValueAtTime(shape.peak, at + shape.attack)
    level.setTargetAtTime(0, at + shape.attack, shape.decay)
    gain.connect(this.#drums)
    const stopAt = at + shape.attack + shape.decay * 6
    if (shape.noise) {
      const source = ctx.createBufferSource()
      source.buffer = this.#sounds.noise
      const filter = ctx.createBiquadFilter()
      filter.type = shape.filter
      filter.frequency.value = shape.from
      filter.Q.value = shape.q
      source.connect(filter)
      filter.connect(gain)
      // A different stretch of the noise each hit, so no two sound the same.
      this.#hits = (this.#hits + 1) % 97
      source.start(at, (this.#hits * 0.0137) % (NOISE_SECONDS * 0.3))
      source.stop(stopAt)
      this.#track({ source, nodes: [source, filter, gain], vibrato: null, detune: null, stopAt })
      return
    }
    const osc = ctx.createOscillator()
    osc.type = shape.wave
    osc.frequency.setValueAtTime(shape.from, at)
    if (shape.to !== shape.from) osc.frequency.exponentialRampToValueAtTime(shape.to, at + shape.sweep)
    osc.connect(gain)
    osc.start(at)
    osc.stop(stopAt)
    this.#track({ source: osc, nodes: [osc, gain], vibrato: null, detune: null, stopAt })
  }

  #track(voice: Voice): void {
    this.#live.add(voice)
    voice.source.onended = (): void => {
      this.#live.delete(voice)
      unhook(voice)
    }
  }
}

/** The music: a backdrop tune that loops (or plays once), and jingles over it. */
export class MusicSequencer {
  readonly #ctx: AudioContext
  readonly #level: number
  readonly #limiter: DynamicsCompressorNode
  /** The music's level: zero while muted. */
  readonly #out: GainNode
  /** Dips the backdrop under a jingle or a lost life. */
  readonly #duck: GainNode
  readonly #sounds: Sounds
  #main: Playback | null = null
  #sting: Playback | null = null
  #leaving: Playback[] = []
  /** A looping tune stopped by silence, kept so it can pick up where it was. */
  #parked: { readonly tune: CompiledTune; readonly step: number } | null = null
  #muted = false
  #closed = false

  constructor(ctx: AudioContext, destination: AudioNode = ctx.destination, level = MUSIC_LEVEL) {
    this.#ctx = ctx
    this.#level = level
    this.#limiter = ctx.createDynamicsCompressor()
    this.#limiter.threshold.value = -16
    this.#limiter.ratio.value = 5
    this.#limiter.connect(destination)
    this.#out = ctx.createGain()
    this.#out.gain.value = level
    this.#out.connect(this.#limiter)
    this.#duck = ctx.createGain()
    this.#duck.connect(this.#out)
    this.#sounds = { noise: makeNoise(ctx), waves: makeWaves(ctx) }
  }

  /** The backdrop tune (null: none, or a one-shot that has ended). */
  get current(): CompiledTune | null { return this.#main?.tune ?? null }

  get muted(): boolean { return this.#muted }

  /** Play a tune as the backdrop. The one before fades out briefly; a looping
   *  tune that silence stopped picks up at the bar where it was. */
  play(tune: CompiledTune, speed = 1): void {
    if (this.#closed) return
    const now = this.#ctx.currentTime
    // A tune still fading out finishes before the next one comes in.
    const gap = this.#main || this.#leaving.length ? SCENE_GAP : FIRST_LEAD
    this.#retire(this.#main, now, SCENE_FADE)
    const from = this.#parked?.tune === tune ? this.#parked.step : 0
    this.#parked = null
    this.#main = new Playback(this.#ctx, tune, this.#duck, now + gap, speed, this.#sounds, from)
  }

  /** Change the backdrop's speed in place (a world's tune hurrying). */
  setSpeed(speed: number): void {
    if (!this.#closed) this.#main?.setSpeed(speed)
  }

  /** Fade the backdrop out. */
  stop(fade = SCENE_FADE): void {
    if (this.#closed || !this.#main) return
    const now = this.#ctx.currentTime
    const main = this.#main
    if (main.tune.spec.loop) {
      const bar = main.tune.barSteps
      const step = Math.floor((main.positionAt(now) % main.tune.length) / bar) * bar
      this.#parked = { tune: main.tune, step }
    }
    this.#retire(main, now, fade)
    this.#main = null
  }

  /** A jingle over the backdrop, which dips while it plays. Nothing while muted. */
  sting(tune: CompiledTune, delay = 0): void {
    if (this.#closed || this.#muted) return
    const now = this.#ctx.currentTime
    this.#retire(this.#sting, now, 0.08)
    const begin = now + Math.max(0, delay) + FIRST_LEAD
    this.#sting = new Playback(this.#ctx, tune, this.#out, begin, 1, this.#sounds)
    const duck = this.#duck.gain
    duck.cancelScheduledValues(now)
    duck.setTargetAtTime(STING_DUCK, Math.max(now, begin - 0.1), 0.04)
    duck.setTargetAtTime(1, begin + tune.length * stepSeconds(tune.spec), 0.3)
  }

  /** Dip the backdrop for a moment (a lost life). */
  dip(amount: number, seconds: number): void {
    if (this.#closed || this.#muted) return
    const now = this.#ctx.currentTime
    const duck = this.#duck.gain
    duck.cancelScheduledValues(now)
    duck.setTargetAtTime(Math.min(1, Math.max(0, 1 - amount)), now, 0.03)
    duck.setTargetAtTime(1, now + seconds * 0.4, Math.max(0.01, seconds * 0.25))
  }

  /** Muted: silent at once, every booked note taken back, and the tune keeps
   *  its place without sounding so it comes back in time. */
  setMuted(muted: boolean): void {
    if (this.#closed || muted === this.#muted) return
    this.#muted = muted
    const now = this.#ctx.currentTime
    const level = this.#out.gain
    level.cancelScheduledValues(now)
    if (!muted) {
      level.setTargetAtTime(this.#level, now, 0.02)
      return
    }
    level.setTargetAtTime(0, now, 0.005)
    const quiet = now + 0.03
    this.#main?.hush(quiet)
    for (const playback of this.#leaving) playback.hush(quiet)
    this.#retire(this.#sting, now, 0.03)
    this.#sting = null
    const duck = this.#duck.gain
    duck.cancelScheduledValues(now)
    duck.setTargetAtTime(1, now, 0.01)
  }

  /** Book the next stretch of music. Call every frame. */
  update(): void {
    if (this.#closed) return
    const now = this.#ctx.currentTime
    const horizon = now + LOOKAHEAD
    const main = this.#main
    if (main) {
      main.book(now, horizon, this.#muted)
      if (main.finished(now)) {
        main.close()
        this.#main = null
      }
    }
    const sting = this.#sting
    if (sting) {
      sting.book(now, horizon, this.#muted)
      if (sting.finished(now)) {
        sting.close()
        this.#sting = null
      }
    }
    if (this.#leaving.length) {
      this.#leaving = this.#leaving.filter(playback => {
        if (!playback.finished(now)) return true
        playback.close()
        return false
      })
    }
  }

  /** Stop everything and let go of every node. */
  dispose(): void {
    if (this.#closed) return
    this.#closed = true
    for (const playback of [this.#main, this.#sting, ...this.#leaving]) playback?.close()
    this.#main = null
    this.#sting = null
    this.#leaving = []
    this.#parked = null
    for (const node of [this.#duck, this.#out, this.#limiter]) {
      try { node.disconnect() } catch { /* already */ }
    }
  }

  #retire(playback: Playback | null, now: number, fade: number): void {
    if (!playback) return
    playback.fade(now, fade)
    this.#leaving.push(playback)
  }
}
