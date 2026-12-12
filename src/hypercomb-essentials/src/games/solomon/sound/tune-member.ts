// games/solomon/sound/tune-member.ts
//
// A tune member: a tune written as text, read strictly into the shared
// sequencer's data shape, written back in its one canonical form, and drawn
// as a small strip of notes for the look view.
//
// A member is the Tower's member family text (parts/content-members.ts reads
// its frame): `solomon:tune 1`, then `id`, `name` and `for`, then the SCORE as
// lines that start with `| `, then `end`. The score is what this file reads:
// TuneMember.text holds it, its lines joined by LF. Score lines (no tabs,
// single spaces, no blank lines), fields first, in this order, each once; the
// two marked optional may be left out:
//
//   tempo <beats a minute>
//   metre <beats a bar> <steps a beat>
//   loop yes | no
//   swing <0..0.5>                optional; never 0
//   echo <delay> <feedback> <mix> optional
//
// Then the parts: melody, harmony (optional), bass, drums. A voice part's
// header is `<part> <instrument> [level <n>] [gate <n>] [echo]`, a level of 1
// is never written; the drums header is `drums [level <n>]`. Each part's bars
// follow as `bar <token> …` lines, and the score ends with the drums' last
// bar. Numbers are written in their shortest form (`0.15`, never `0.150`). A
// score that breaks any rule is refused whole, with one code and the line it
// stopped at; in a whole member that line counts the frame too.

import {
  compileTune, readBar, tuneProblems, TUNE_INSTRUMENTS, TUNE_LIMITS,
  type TuneBeat, type TuneEcho, type TuneInstrument, type TuneScore, type TuneSpec, type TuneVoice,
} from '../../kit/music.js'
import { memberMeaningOf, readMember, writeTuneMember, type TuneMember } from '../parts/content-members.js'
import { MEMBER_LIMITS, TUNE_MEANING, REFUSALS, type Refusal } from '../parts/content-words.js'

/** The first line of every tune member. */
export const TUNE_FIRST_LINE = `${TUNE_MEANING} 1`
/** The frame's lines before the score: the first line, `id`, `name`, `for`. */
const FRAME_LINES = 4
/** How many score readings are kept, so one text always gives one spec. */
const READINGS_KEPT = 64
const WHOLE = /^(0|[1-9][0-9]*)$/
const DECIMAL = /^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/

export type TuneReading =
  | { readonly ok: true; readonly member: TuneMember; readonly spec: TuneSpec }
  | { readonly ok: false; readonly code: Refusal; readonly line: number }

export type TuneScoreReading =
  | { readonly ok: true; readonly spec: TuneSpec }
  | { readonly ok: false; readonly code: Refusal; readonly line: number }

/** Thrown inside the reader to refuse; caught at its edge. */
class Refused {
  readonly code: Refusal
  readonly line: number
  constructor(code: Refusal, line: number) {
    this.code = code
    this.line = line
  }
}

/** UTF-8 bytes in a string, counted without the platform's encoder. */
function utf8Bytes(text: string): number {
  let bytes = 0
  for (const character of text) {
    const point = character.codePointAt(0)!
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4
  }
  return bytes
}

const FIELDS = ['tempo', 'metre', 'loop', 'swing', 'echo'] as const
const OPTIONAL_FIELDS: ReadonlySet<string> = new Set(['swing', 'echo'])
const PARTS = ['melody', 'harmony', 'bass', 'drums'] as const
const KNOWN_WORDS: ReadonlySet<string> = new Set([...FIELDS, ...PARTS, 'bar'])
/** The words a part's header may carry after its instrument, in this order. */
const KNOWN_OPTIONS: ReadonlySet<string> = new Set(['level', 'gate', 'echo'])

/** Reads a tune's score (TuneMember.text), or refuses it with one code and
 *  the score line it stopped at. */
export function readTuneScore(score: string): TuneScoreReading {
  try {
    return { ok: true, spec: read(score) }
  } catch (thrown) {
    if (thrown instanceof Refused) return { ok: false, code: thrown.code, line: thrown.line }
    throw thrown
  }
}

/** Reads a whole tune member: its frame by the member family's own reader,
 *  then its score. Refused whole, with the member line it stopped at. */
export function readTuneMember(text: string): TuneReading {
  // Another family's member is no tune, whatever its own reader would say.
  const meaning = memberMeaningOf(text)
  if (meaning !== null && meaning !== TUNE_MEANING) return { ok: false, code: 'wrong-key', line: 1 }
  const frame = readMember(text)
  if (!frame.ok) return { ok: false, code: refusalOf(frame.code), line: frame.line }
  if (frame.meaning !== TUNE_MEANING) return { ok: false, code: 'wrong-key', line: 1 }
  const member = frame.value as TuneMember
  const score = readTuneScore(member.text)
  if (!score.ok) return { ok: false, code: score.code, line: score.line + FRAME_LINES }
  return { ok: true, member, spec: score.spec }
}

const refusalOf = (code: string): Refusal => ((REFUSALS as readonly string[]).includes(code) ? code as Refusal : 'bad-text')

const readings = new Map<string, TuneSpec | null>()

/** A tune's score read into the sequencer's shape; null when it does not
 *  read. The same text always gives the same object, so asking a player for
 *  the tune it is already playing lets it carry on. */
export function readTune(score: string): TuneSpec | null {
  if (readings.has(score)) return readings.get(score)!
  const reading = readTuneScore(score)
  const spec = reading.ok ? reading.spec : null
  if (readings.size >= READINGS_KEPT) readings.delete(readings.keys().next().value!)
  readings.set(score, spec)
  return spec
}

/** The first whole member of `texts` that reads and plays for `cue`; null
 *  when none does. */
export function tuneFor(texts: readonly string[], cue: string): TuneSpec | null {
  for (const text of texts) {
    const reading = readTuneMember(text)
    if (reading.ok && reading.member.for === cue) return readTune(reading.member.text)
  }
  return null
}

function read(score: string): TuneSpec {
  if (utf8Bytes(score) > MEMBER_LIMITS[TUNE_MEANING]) throw new Refused('too-large', 1)
  const lines = score.split('\n')
  lines.forEach((line, index) => {
    if (line === '' || line.includes('\r') || line.includes('\t') || line.startsWith(' ') || line.endsWith(' ') || line.includes('  ')) {
      throw new Refused('bad-text', index + 1)
    }
  })

  let at = 0
  const lineNumber = (): number => at + 1
  const words = (): string[] => (at < lines.length ? lines[at].split(' ') : [])
  const keyHere = (): string | null => (at < lines.length ? lines[at].split(' ')[0] : null)
  const stray = (): never => {
    const key = keyHere()
    throw new Refused(key !== null && !KNOWN_WORDS.has(key) ? 'unknown-field' : 'bad-text', lineNumber())
  }

  const fields = new Map<string, { readonly values: readonly string[]; readonly line: number }>()
  for (const field of FIELDS) {
    if (keyHere() !== field) {
      if (OPTIONAL_FIELDS.has(field)) continue
      stray()
    }
    fields.set(field, { values: words().slice(1), line: lineNumber() })
    at++
  }
  const lineOf = (field: string): number => fields.get(field)!.line
  const valuesOf = (field: string): readonly string[] => fields.get(field)!.values
  const one = (field: string): string => {
    const values = valuesOf(field)
    if (values.length !== 1) throw new Refused('bad-text', lineOf(field))
    return values[0]
  }

  const tempo = whole(one('tempo'), TUNE_LIMITS.tempoMin, TUNE_LIMITS.tempoMax, lineOf('tempo'))
  const metre = valuesOf('metre')
  if (metre.length !== 2) throw new Refused('bad-text', lineOf('metre'))
  const beatsPerBar = whole(metre[0], 1, TUNE_LIMITS.beatsPerBarMax, lineOf('metre'))
  const stepsPerBeat = whole(metre[1], 1, TUNE_LIMITS.stepsPerBeatMax, lineOf('metre'))
  const loopWord = one('loop')
  if (loopWord !== 'yes' && loopWord !== 'no') throw new Refused('bad-word', lineOf('loop'))
  let swing: number | undefined
  if (fields.has('swing')) {
    swing = decimal(one('swing'), 0, TUNE_LIMITS.swingMax, lineOf('swing'))
    if (swing === 0) throw new Refused('bad-number', lineOf('swing'))
  }
  let echo: TuneEcho | undefined
  if (fields.has('echo')) {
    const value = valuesOf('echo')
    if (value.length !== 3) throw new Refused('bad-text', lineOf('echo'))
    echo = {
      delay: decimal(value[0], TUNE_LIMITS.echoDelayMin, TUNE_LIMITS.echoDelayMax, lineOf('echo')),
      feedback: decimal(value[1], 0, TUNE_LIMITS.echoFeedbackMax, lineOf('echo')),
      mix: decimal(value[2], 0, 1, lineOf('echo')),
    }
  }

  const barSteps = beatsPerBar * stepsPerBeat
  const partLines = new Map<string, number>()
  const readBars = (drums: boolean): string[] => {
    const bars: string[] = []
    while (keyHere() === 'bar') {
      const bar = lines[at].slice('bar '.length)
      const reading = readBar(bar, drums)
      if (!reading.ok) throw new Refused(reading.kind === 'number' ? 'bad-number' : 'bad-word', lineNumber())
      if (reading.steps !== barSteps) throw new Refused('bad-number', lineNumber())
      bars.push(bar)
      at++
      if (bars.length > TUNE_LIMITS.barsMax) throw new Refused('bad-number', lineNumber() - 1)
    }
    return bars
  }
  const voice = (part: 'melody' | 'harmony' | 'bass'): TuneVoice | undefined => {
    if (keyHere() !== part) {
      if (part === 'harmony') return undefined
      stray()
    }
    const header = words().slice(1)
    const headerLine = lineNumber()
    partLines.set(part, headerLine)
    at++
    const instrument = header.shift()
    if (instrument === undefined || !(TUNE_INSTRUMENTS as readonly string[]).includes(instrument)) throw new Refused('bad-word', headerLine)
    let level: number | undefined
    let gate: number | undefined
    let sends = false
    if (header[0] === 'level') { level = decimal(header[1] ?? '', 0, 1, headerLine); header.splice(0, 2); if (level === 0 || level === 1) throw new Refused('bad-number', headerLine) }
    if (header[0] === 'gate') { gate = decimal(header[1] ?? '', TUNE_LIMITS.gateMin, 1, headerLine); header.splice(0, 2) }
    if (header[0] === 'echo') { sends = true; header.shift() }
    if (header.length > 0) throw new Refused(KNOWN_OPTIONS.has(header[0]) ? 'bad-text' : 'unknown-field', headerLine)
    if (sends && !echo) throw new Refused('bad-text', headerLine)
    const bars = readBars(false)
    if (bars.length === 0) throw new Refused('bad-text', headerLine)
    return {
      instrument: instrument as TuneInstrument, bars,
      ...(level !== undefined ? { level } : {}), ...(gate !== undefined ? { gate } : {}), ...(sends ? { echo: true } : {}),
    }
  }

  const melody = voice('melody')!
  const harmony = voice('harmony')
  const bass = voice('bass')!
  if (keyHere() !== 'drums') stray()
  const drumsHeader = words().slice(1)
  const drumsLine = lineNumber()
  partLines.set('drums', drumsLine)
  at++
  let drumsLevel: number | undefined
  if (drumsHeader[0] === 'level') {
    drumsLevel = decimal(drumsHeader[1] ?? '', 0, 1, drumsLine)
    drumsHeader.splice(0, 2)
    if (drumsLevel === 0 || drumsLevel === 1) throw new Refused('bad-number', drumsLine)
  }
  if (drumsHeader.length > 0) throw new Refused(KNOWN_OPTIONS.has(drumsHeader[0]) ? 'bad-text' : 'unknown-field', drumsLine)
  const drumBars = readBars(true)
  if (drumBars.length === 0) throw new Refused('bad-text', drumsLine)
  const drums: TuneBeat = { bars: drumBars, ...(drumsLevel !== undefined ? { level: drumsLevel } : {}) }
  if (at !== lines.length) stray()
  if (echo && !melody.echo && !harmony?.echo && !bass.echo) throw new Refused('bad-text', lineOf('echo'))

  const spec: TuneSpec = {
    tempo, beatsPerBar, stepsPerBeat, loop: loopWord === 'yes',
    melody, ...(harmony ? { harmony } : {}), bass, drums,
    ...(echo ? { echo } : {}), ...(swing !== undefined ? { swing } : {}),
  }
  // The parts agree with the melody's length; the shared check says the rest.
  const problem = tuneProblems(spec)[0]
  if (problem) {
    const line = problem.part === 'tune' ? 1 : partLines.get(problem.part) ?? 1
    throw new Refused(problem.kind === 'number' ? 'bad-number' : 'bad-word', line)
  }
  return spec
}

function whole(token: string, min: number, max: number, line: number): number {
  if (!WHOLE.test(token)) throw new Refused('bad-number', line)
  const value = Number(token)
  if (value < min || value > max) throw new Refused('bad-number', line)
  return value
}

function decimal(token: string, min: number, max: number, line: number): number {
  if (!DECIMAL.test(token) || String(Number(token)) !== token) throw new Refused('bad-number', line)
  const value = Number(token)
  if (value < min || value > max) throw new Refused('bad-number', line)
  return value
}

/** What a tune member says about itself, besides its music. */
export interface TuneHead {
  readonly id: string
  readonly name: string
  readonly for: string
}

/** The one canonical whole member of a tune, written by the member family's
 *  own writer around the tune's canonical score. */
export function canonicalTuneMember(head: TuneHead, spec: TuneSpec): string {
  return writeTuneMember({ id: head.id, name: head.name, for: head.for, text: canonicalTuneScore(spec) })
}

/** The one canonical score of a tune. A level of 1 and a swing of 0 are left
 *  out, as the reader wants them. */
export function canonicalTuneScore(spec: TuneSpec): string {
  const lines = [`tempo ${spec.tempo}`, `metre ${spec.beatsPerBar} ${spec.stepsPerBeat}`, `loop ${spec.loop ? 'yes' : 'no'}`]
  if (spec.swing) lines.push(`swing ${spec.swing}`)
  if (spec.echo) lines.push(`echo ${spec.echo.delay} ${spec.echo.feedback} ${spec.echo.mix}`)
  const level = (value: number | undefined): string => (value === undefined || value === 1 ? '' : ` level ${value}`)
  const voice = (part: string, value: TuneVoice | undefined): void => {
    if (!value) return
    lines.push(`${part} ${value.instrument}${level(value.level)}${value.gate !== undefined ? ` gate ${value.gate}` : ''}${value.echo ? ' echo' : ''}`)
    for (const bar of value.bars) lines.push(`bar ${bar}`)
  }
  voice('melody', spec.melody)
  voice('harmony', spec.harmony)
  voice('bass', spec.bass)
  lines.push(`drums${level(spec.drums.level)}`)
  for (const bar of spec.drums.bars) lines.push(`bar ${bar}`)
  return lines.join('\n')
}

// ── The strip ───────────────────────────────────────────────────────────────

const STRIP_GROUND = '#1b2630'
const STRIP_RULE = '#2c3d4a'
const STRIP_MELODY = '#f2c46b'
const STRIP_HARMONY = '#9fd3c7'
const STRIP_BASS = '#6f9bd1'
const STRIP_DRUM = '#c98b6b'
const STRIP_HEAD = '#ffffff'
/** Where each band sits, as shares of the square from the top. */
const MELODY_TOP = 0.12
const MELODY_BOTTOM = 0.55
const BASS_TOP = 0.6
const BASS_BOTTOM = 0.82
const DRUM_TOP = 0.88
const DRUM_HEIGHT = 0.06
const NOTE_HEIGHT = 0.04
const HEAD_WIDTH = 0.01

const scores = new WeakMap<TuneSpec, TuneScore | null>()
const scoreOf = (spec: TuneSpec): TuneScore | null => {
  if (!scores.has(spec)) scores.set(spec, compileTune(spec))
  return scores.get(spec)!
}

/** A tune as a small strip of notes filling a `size` square: the melody and
 *  harmony above, the bass below, the drums as ticks, and a playhead that
 *  walks the pass with `time` (seconds). A tune that does not read is an
 *  empty strip with its rule. */
export function drawTuneStrip(ctx: CanvasRenderingContext2D, score: TuneSpec | null, size: number, time: number): void {
  ctx.fillStyle = STRIP_GROUND
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = STRIP_RULE
  ctx.fillRect(0, size * BASS_TOP - 1, size, 1)
  const laid = score ? scoreOf(score) : null
  if (!laid || laid.length === 0) return
  const across = size / laid.length
  const band = (voices: readonly string[], top: number, bottom: number): void => {
    const notes = laid.notes.filter(note => voices.includes(note.voice))
    if (notes.length === 0) return
    const low = Math.min(...notes.map(note => note.hz))
    const high = Math.max(...notes.map(note => note.hz))
    const span = Math.log2(high / low) || 1
    for (const note of notes) {
      const share = high === low ? 0.5 : Math.log2(note.hz / low) / span
      ctx.fillStyle = note.voice === 'melody' ? STRIP_MELODY : note.voice === 'harmony' ? STRIP_HARMONY : STRIP_BASS
      const y = size * (bottom - share * (bottom - top))
      ctx.fillRect(note.at * across, y, Math.max(1, note.steps * across - 1), Math.max(1, size * NOTE_HEIGHT))
    }
  }
  band(['melody', 'harmony'], MELODY_TOP, MELODY_BOTTOM)
  band(['bass'], BASS_TOP, BASS_BOTTOM)
  ctx.fillStyle = STRIP_DRUM
  for (const hit of laid.hits) ctx.fillRect(hit.at * across, size * DRUM_TOP, 1, size * DRUM_HEIGHT)
  const passSeconds = laid.length * laid.stepSeconds
  const into = Number.isFinite(time) && time > 0 ? (time % passSeconds) / passSeconds : 0
  ctx.fillStyle = STRIP_HEAD
  ctx.fillRect(into * size, 0, Math.max(1, size * HEAD_WIDTH), size)
}
