// games/bubble/sound/music.spec.ts
//
// The sequencer: its pure timing (note names, bar math, the window a frame
// books, retiming and catching up), the notation's reader and checker, and
// the scheduler itself against a stand-in AudioContext whose clock moves
// only when the spec says.

import { describe, expect, it } from 'vitest'
import { FakeAudioContext, FakeCompressor, FakeGain } from './fake-audio.test.js'
import type { FakeOscillator } from './fake-audio.test.js'
import {
  barSteps, catchUpStart, compileTune, MusicSequencer, noteFrequency, noteNumber, retimeStart,
  startsInWindow, stepSeconds, stepTime, tuneProblems, tuneSeconds,
} from './music.js'
import type { TuneSpec } from './music.js'

/** 120 beats a minute, two steps a beat: a step is a quarter of a second, a bar two seconds. */
const STEP = 0.25
const UP = 'C5:1 D5:1 E5:1 F5:1 G5:1 A5:1 B5:1 C6:1'
const DOWN = 'C6:1 B5:1 A5:1 G5:1 F5:1 E5:1 D5:1 C5:1'
const SCALE: TuneSpec = {
  tempo: 120, beatsPerBar: 4, stepsPerBeat: 2, loop: true,
  melody: { instrument: 'brass', bars: [UP, DOWN] },
  bass: { instrument: 'round', bars: ['C3:8'] },
  drums: { bars: ['k:4 s:4'] },
}
/** A second backdrop, told apart by its lead (a square wave, where the scale's is a saw). */
const OTHER: TuneSpec = {
  tempo: 120, beatsPerBar: 4, stepsPerBeat: 2, loop: true,
  melody: { instrument: 'reed', bars: ['G5:2 E5:2 C5:2 E5:2'] },
  bass: { instrument: 'round', bars: ['C2:8'] },
  drums: { bars: ['k:8'] },
}
/** A one-bar jingle that plays once, its lead a glass. */
const JINGLE: TuneSpec = {
  tempo: 120, beatsPerBar: 2, stepsPerBeat: 2, loop: false,
  melody: { instrument: 'glass', bars: ['C6:1 E6:1 G6:2'] },
  bass: { instrument: 'round', bars: ['C3:4'] },
  drums: { bars: ['k:4'] },
}
/** The scale's first note, a short lead after the first play. */
const FIRST = 0.06

const hz = (name: string): number => noteFrequency(noteNumber(name) ?? NaN)
const SCALE_PITCHES = [...UP.split(' '), ...DOWN.split(' ')].map(token => hz(token.split(':')[0]))

/** Run the clock in sixtieths of a second, booking every frame as the game's loop does. */
function run(ctx: FakeAudioContext, music: MusicSequencer, seconds: number): void {
  const frames = Math.round(seconds * 60)
  for (let i = 0; i < frames; i++) {
    ctx.advance(1 / 60)
    music.update()
  }
}

/** The lead's notes for a wave: start, pitch, stop. */
function lead(ctx: FakeAudioContext, wave: OscillatorType): FakeOscillator[] {
  return ctx.oscillators.filter(osc => osc.type === wave)
}

/** The sequencer's output level: the gain that feeds its limiter. */
function outputGain(ctx: FakeAudioContext): FakeGain {
  const gain = ctx.nodes.find((node): node is FakeGain => node instanceof FakeGain && [...node.outputs].some(target => target instanceof FakeCompressor))
  if (!gain) throw new Error('no output gain')
  return gain
}

/** The gain that dips the backdrop: the one feeding the output. */
function duckGain(ctx: FakeAudioContext): FakeGain {
  const out = outputGain(ctx)
  const gain = ctx.nodes.find((node): node is FakeGain => node instanceof FakeGain && node.outputs.has(out))
  if (!gain) throw new Error('no duck gain')
  return gain
}

function setUp(): { ctx: FakeAudioContext; music: MusicSequencer } {
  const ctx = new FakeAudioContext()
  return { ctx, music: new MusicSequencer(ctx as unknown as AudioContext) }
}

describe('note names and bar math', () => {
  it('reads note names as MIDI numbers, C4 being middle C', () => {
    expect(noteNumber('C4')).toBe(60)
    expect(noteNumber('A4')).toBe(69)
    expect(noteNumber('C#4')).toBe(61)
    expect(noteNumber('Db4')).toBe(61)
    expect(noteNumber('Bb3')).toBe(58)
    expect(noteNumber('Cb4')).toBe(59)
    expect(noteNumber('B#3')).toBe(60)
    expect(noteNumber('G9')).toBe(127)
    for (const bad of ['H4', 'C', 'c4', 'C10', 'C#', '', '-', 'C4 ', 'E#b4']) expect(noteNumber(bad)).toBeNull()
  })

  it('tunes A4 to 440 and doubles with every octave', () => {
    expect(noteFrequency(69)).toBe(440)
    expect(noteFrequency(81)).toBe(880)
    expect(noteFrequency(57)).toBe(220)
    expect(noteFrequency(60)).toBeCloseTo(261.6256, 4)
  })

  it('works out bars, steps and a tune\'s length', () => {
    expect(barSteps({ beatsPerBar: 4, stepsPerBeat: 4 })).toBe(16)
    expect(barSteps({ beatsPerBar: 2, stepsPerBeat: 6 })).toBe(12)
    expect(stepSeconds({ tempo: 120, stepsPerBeat: 4 })).toBe(0.125)
    expect(stepSeconds({ tempo: 120, stepsPerBeat: 4 }, 2)).toBe(0.0625)
    expect(stepSeconds(SCALE)).toBe(STEP)
    expect(tuneSeconds(SCALE)).toBe(4)
    expect(tuneSeconds(SCALE, 1.25)).toBeCloseTo(3.2, 12)
  })

  it('places a step on the timeline, swinging only the second half of each beat', () => {
    expect(stepTime(0, 10, 0.25)).toBe(10)
    expect(stepTime(6, 10, 0.25)).toBe(11.5)
    // four steps a beat: step 2 of each beat is its second half
    expect(stepTime(2, 0, 0.1, 0.2, 4)).toBeCloseTo(0.2 + 0.2 * 2 * 0.1, 12)
    expect(stepTime(6, 0, 0.1, 0.2, 4)).toBeCloseTo(0.6 + 0.04, 12)
    expect(stepTime(1, 0, 0.1, 0.2, 4)).toBeCloseTo(0.1, 12)
    expect(stepTime(4, 0, 0.1, 0.2, 4)).toBeCloseTo(0.4, 12)
    // no half-beat to swing in an odd grid, nor between steps
    expect(stepTime(1, 0, 0.1, 0.2, 3)).toBeCloseTo(0.1, 12)
    expect(stepTime(2.5, 0, 0.1, 0.2, 4)).toBeCloseTo(0.25, 12)
  })
})

describe('the window a frame books', () => {
  const events = [{ step: 0 }, { step: 3 }]

  it('finds what starts inside [from, to), lap after lap, in order', () => {
    expect(startsInWindow(events, 4, 0, 8).map(found => found.at)).toEqual([0, 3, 4, 7])
    expect(startsInWindow(events, 4, 3, 5).map(found => found.at)).toEqual([3, 4])
    expect(startsInWindow(events, 4, 2.5, 3.5).map(found => found.at)).toEqual([3])
    expect(startsInWindow(events, 4, 7, 8.01).map(found => found.at)).toEqual([7, 8])
    expect(startsInWindow(events, 4, 9, 10)).toEqual([])
  })

  it('hands back each event with its step on the timeline', () => {
    const found = startsInWindow([{ step: 1, name: 'a' }], 2, 0, 6)
    expect(found.map(item => [item.at, item.event.name])).toEqual([[1, 'a'], [3, 'a'], [5, 'a']])
  })

  it('never reaches past the end of a tune that plays once', () => {
    expect(startsInWindow(events, 4, 0, 100, 6).map(found => found.at)).toEqual([0, 3, 4])
    expect(startsInWindow(events, 4, 6, 100, 6)).toEqual([])
  })

  it('books nothing for an empty window, an empty part or a broken cycle', () => {
    expect(startsInWindow(events, 4, 5, 5)).toEqual([])
    expect(startsInWindow(events, 4, 6, 2)).toEqual([])
    expect(startsInWindow([], 4, 0, 8)).toEqual([])
    expect(startsInWindow(events, 0, 0, 8)).toEqual([])
    expect(startsInWindow(events, Number.NaN, 0, 8)).toEqual([])
  })

  it('never walks more than 64 laps in one window, whatever the clock says', () => {
    expect(startsInWindow([{ step: 0 }], 1, 0, 1e12)).toHaveLength(64)
  })

  it('moves the timeline so a change of speed keeps the moment it happens at', () => {
    const start = 3, cursor = 10.5
    const moved = retimeStart(cursor, start, 0.25, 0.2)
    expect(moved + cursor * 0.2).toBeCloseTo(start + cursor * 0.25, 12)
  })

  it('picks up a stalled timeline just after now, at the step it stopped on', () => {
    // on time: left alone
    expect(catchUpStart(4, 0, 0.25, 0.9)).toBe(0)
    // behind: step 4 now falls just after now
    const start = catchUpStart(4, 0, 0.25, 10, 0.05)
    expect(start + 4 * 0.25).toBeCloseTo(10.05, 12)
  })
})

describe('reading and checking a tune', () => {
  it('lays the notes out on the grid, with each part repeating on its own cycle', () => {
    const tune = compileTune(SCALE)
    expect(tune.barSteps).toBe(8)
    expect(tune.length).toBe(16)
    const [melody, bass] = tune.voices
    expect(melody.notes.map(note => note.step)).toEqual([...Array(16).keys()])
    expect(melody.notes.map(note => noteFrequency(note.pitch))).toEqual(SCALE_PITCHES)
    expect(melody.cycle).toBe(16)
    expect(bass.cycle).toBe(8)
    expect(bass.notes).toEqual([{ step: 0, steps: 8, pitch: 48 }])
    expect(tune.drums).toEqual({ level: 1, cycle: 8, hits: [{ step: 0, drum: 'kick' }, { step: 4, drum: 'snare' }] })
  })

  it('keeps rests as silence and skips what it cannot read, without throwing', () => {
    const tune = compileTune({ ...SCALE, melody: { instrument: 'reed', bars: ['C5:2 -:2 Q5:2 E5:2', 'nonsense', 'C5:9'] } })
    expect(tune.voices[0].notes.map(note => note.step)).toEqual([0, 6])
  })

  it('finds nothing wrong with a well-made tune', () => {
    expect(tuneProblems(SCALE)).toEqual([])
    expect(tuneProblems(JINGLE)).toEqual([])
  })

  it('says what is wrong with a badly made one', () => {
    const problems = (spec: Partial<TuneSpec>): string => tuneProblems({ ...SCALE, ...spec }).join('\n')
    expect(problems({ melody: { instrument: 'brass', bars: ['C5:4 D5:4', 'C5:7'] } })).toMatch(/bar 2 adds up to 7 steps, not 8/)
    expect(problems({ melody: { instrument: 'brass', bars: ['X5:8', 'C5:8'] } })).toMatch(/"X5" is not a note/)
    expect(problems({ melody: { instrument: 'brass', bars: ['C8:8', 'C5:8'] } })).toMatch(/C8 is out of range/)
    expect(problems({ bass: { instrument: 'round', bars: ['C5:8'] } })).toMatch(/the bass, bar 1: C5 is out of range/)
    expect(problems({ drums: { bars: ['k:4 q:4'] } })).toMatch(/"q" is not a drum/)
    expect(problems({ melody: { instrument: 'brass', bars: [UP, DOWN, UP] }, bass: { instrument: 'round', bars: ['C3:8', 'C3:8'] } }))
      .toMatch(/the bass's 2 bars do not repeat evenly under 3/)
    expect(problems({ melody: { instrument: 'brass', bars: ['C5-8', 'C5:8'] } })).toMatch(/cannot read "C5-8"/)
    expect(problems({ melody: { instrument: 'brass', echo: true, bars: [UP, DOWN] } })).toMatch(/asks for an echo the tune does not have/)
    expect(problems({ tempo: 400 })).toMatch(/tempo 400/)
    expect(problems({ swing: 0.9 })).toMatch(/swing/)
    expect(problems({ melody: { instrument: 'brass', bars: [] } })).toMatch(/the melody has no bars/)
  })
})

describe('the scheduler', () => {
  it('books each note once, on its step, no further ahead than the lookahead', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    music.update()
    expect(lead(ctx, 'sawtooth').map(osc => osc.startTime)).toEqual([FIRST])
    run(ctx, music, 3)
    const notes = lead(ctx, 'sawtooth')
    // through a horizon of 3.2 s: steps 0 to 12
    expect(notes).toHaveLength(13)
    notes.forEach((osc, i) => {
      expect(osc.startTime).toBeCloseTo(FIRST + i * STEP, 9)
      expect(osc.pitch).toBeCloseTo(SCALE_PITCHES[i % 16], 6)
    })
  })

  it('loops back to the top when the tune ends', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 4.5)
    const pitches = lead(ctx, 'sawtooth').map(osc => osc.pitch)
    expect(pitches.slice(16, 18)).toEqual(SCALE_PITCHES.slice(0, 2))
  })

  it('plays the bass with its made wave and books the drums on their steps', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 1.5)
    const bass = ctx.oscillators.filter(osc => osc.type === 'custom')
    expect(bass.map(osc => osc.startTime)).toEqual([FIRST])
    expect(bass[0].pitch).toBeCloseTo(hz('C3'), 6)
    // the snare is filtered noise on step 4
    const noise = ctx.sources.filter(source => source.kind === 'buffer')
    expect(noise.map(source => source.startTime)).toEqual([FIRST + 4 * STEP])
  })

  it('falls back to the plain wave where the browser cannot make one', () => {
    const ctx = new FakeAudioContext()
    ctx.createPeriodicWave = (): never => { throw new Error('not here') }
    const music = new MusicSequencer(ctx as unknown as AudioContext)
    music.play(compileTune(SCALE))
    music.update()
    expect(ctx.oscillators.some(osc => osc.type === 'triangle' && Math.abs(osc.pitch - hz('C3')) < 1e-6)).toBe(true)
  })

  it('picks up where it stopped after the clock ran on without it', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 1)
    const before = lead(ctx, 'sawtooth')
    ctx.advance(5)
    const now = ctx.currentTime
    music.update()
    const fresh = lead(ctx, 'sawtooth').slice(before.length)
    expect(fresh.length).toBeGreaterThan(0)
    expect(fresh[0].startTime).toBeGreaterThanOrEqual(now)
    expect(fresh[0].startTime).toBeLessThan(now + 0.05 + STEP)
    // the next note of the tune, not a note skipped ahead to
    expect(fresh[0].pitch).toBeCloseTo(SCALE_PITCHES[before.length % 16], 6)
  })

  it('changes speed in place: what is booked stays, what follows moves', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 1)
    const booked = lead(ctx, 'sawtooth').map(osc => osc.startTime ?? NaN)
    music.setSpeed(2)
    run(ctx, music, 1)
    const after = lead(ctx, 'sawtooth')
    expect(after.slice(0, booked.length).map(osc => osc.startTime)).toEqual(booked)
    const fresh = after.slice(booked.length).map(osc => osc.startTime ?? NaN)
    expect(fresh.length).toBeGreaterThan(3)
    expect(fresh[0]).toBeGreaterThan(booked[booked.length - 1])
    for (let i = 1; i < fresh.length; i++) expect(fresh[i] - fresh[i - 1]).toBeCloseTo(STEP / 2, 9)
  })

  it('mutes at once, takes back what is booked, and comes back on the beat', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 1)
    const now = ctx.currentTime
    music.setMuted(true)
    expect(music.muted).toBe(true)
    const out = outputGain(ctx)
    expect(out.gain.heading).toBe(0)
    expect(out.gain.booked.at(-1)?.constant).toBeLessThanOrEqual(0.01)
    // anything booked to start after the cut never sounds
    for (const osc of lead(ctx, 'sawtooth')) {
      if ((osc.startTime ?? 0) > now + 0.03) expect(osc.soundingAt(osc.startTime ?? 0)).toBe(false)
    }
    const made = ctx.sources.length
    run(ctx, music, 2)
    expect(ctx.sources.length).toBe(made)
    music.setMuted(false)
    expect(out.gain.heading).toBeCloseTo(0.45, 9)
    run(ctx, music, 1)
    const fresh = lead(ctx, 'sawtooth').filter(osc => (osc.startTime ?? 0) > now + 2)
    expect(fresh.length).toBeGreaterThan(0)
    for (const osc of fresh) {
      const steps = ((osc.startTime ?? 0) - FIRST) / STEP
      // on the grid it had before the mute, as if it had played on
      expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6)
      expect(osc.pitch).toBeCloseTo(SCALE_PITCHES[Math.round(steps) % 16], 6)
    }
  })

  it('switches tunes with a short fade, the next one starting after a gap', () => {
    const { ctx, music } = setUp()
    const scale = compileTune(SCALE)
    music.play(scale)
    run(ctx, music, 1)
    const now = ctx.currentTime
    music.play(compileTune(OTHER))
    expect(music.current?.spec).toBe(OTHER)
    run(ctx, music, 1)
    // the old lead is heard no later than the fade
    for (const osc of lead(ctx, 'sawtooth')) {
      expect(osc.soundingAt(now + 0.3 + 1e-9)).toBe(false)
    }
    const next = lead(ctx, 'square')
    expect(next[0].startTime).toBeCloseTo(now + 0.35, 9)
    expect(next[0].pitch).toBeCloseTo(hz('G5'), 6)
  })

  it('stops with a fade and picks the same tune up at the bar it was in', () => {
    const { ctx, music } = setUp()
    const scale = compileTune(SCALE)
    music.play(scale)
    run(ctx, music, 2.5)
    music.stop()
    expect(music.current).toBeNull()
    run(ctx, music, 1)
    const made = lead(ctx, 'sawtooth').length
    const now = ctx.currentTime
    music.play(scale)
    music.update()
    const resumed = lead(ctx, 'sawtooth').slice(made)
    // bar 2 starts with C6, coming down
    expect(resumed[0].pitch).toBeCloseTo(hz('C6'), 6)
    expect(resumed[0].startTime).toBeCloseTo(now + FIRST, 9)
    // and it fades back in
    const fadeIn = ctx.nodes.find((node): node is FakeGain => node instanceof FakeGain
      && node.gain.events.some(event => event.method === 'linearRampToValueAtTime' && event.value === 1 && Math.abs(event.time - (now + FIRST + 0.25)) < 1e-9))
    expect(fadeIn).toBeDefined()
  })

  it('starts a different tune from its top, not from where the last one was', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 2.5)
    music.stop()
    run(ctx, music, 1)
    music.play(compileTune(OTHER))
    music.update()
    expect(lead(ctx, 'square')[0].pitch).toBeCloseTo(hz('G5'), 6)
  })

  it('plays a one-shot once and lets it go', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(JINGLE))
    run(ctx, music, 3)
    expect(music.current).toBeNull()
    const notes = ctx.oscillators.filter(osc => osc.type === 'custom' && osc.pitch > hz('B5'))
    expect(notes.map(osc => osc.pitch)).toEqual(['C6', 'E6', 'G6'].map(hz))
  })

  it('plays a jingle once over the backdrop, which dips under it and comes back', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 0.5)
    music.sting(compileTune(JINGLE))
    const duck = duckGain(ctx)
    expect(duck.gain.booked.some(event => event.method === 'setTargetAtTime' && event.value === 0.25)).toBe(true)
    expect(duck.gain.heading).toBe(1)
    run(ctx, music, 3)
    const jingle = ctx.oscillators.filter(osc => osc.type === 'custom' && osc.pitch > hz('B5'))
    expect(jingle).toHaveLength(3)
    // the backdrop played on underneath
    expect(lead(ctx, 'sawtooth').length).toBeGreaterThan(10)
  })

  it('hears no jingle and dips nothing while muted', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    music.setMuted(true)
    const made = ctx.nodes.length
    music.sting(compileTune(JINGLE))
    music.dip(0.6, 1)
    expect(ctx.nodes.length).toBe(made)
    expect(duckGain(ctx).gain.events.filter(event => event.method === 'setTargetAtTime' && event.value < 1)).toEqual([])
  })

  it('dips the backdrop for a lost life and brings it back', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    music.dip(0.65, 1.4)
    const booked = duckGain(ctx).gain.booked
    expect(booked[0].value).toBeCloseTo(0.35, 9)
    expect(booked.at(-1)?.value).toBe(1)
  })

  it('stops every sound and lets go of every node when disposed, and does nothing after', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 0.5)
    music.sting(compileTune(JINGLE))
    run(ctx, music, 0.3)
    music.play(compileTune(OTHER))
    music.update()
    music.dispose()
    for (const source of ctx.sources) expect(source.stopTime).not.toBeNull()
    for (const node of ctx.nodes) expect(node.outputs.size).toBe(0)
    const made = ctx.nodes.length
    music.play(compileTune(SCALE))
    music.sting(compileTune(JINGLE))
    music.update()
    music.setSpeed(2)
    music.setMuted(true)
    music.dip(0.5, 1)
    music.stop()
    music.dispose()
    expect(ctx.nodes.length).toBe(made)
    expect(music.current).toBeNull()
  })

  it('lets every finished note go as it ends', () => {
    const { ctx, music } = setUp()
    music.play(compileTune(SCALE))
    run(ctx, music, 3)
    ctx.advance(1)
    const ended = ctx.sources.filter(source => source.ended)
    expect(ended.length).toBeGreaterThan(10)
    for (const source of ended) expect(source.outputs.size).toBe(0)
  })
})
