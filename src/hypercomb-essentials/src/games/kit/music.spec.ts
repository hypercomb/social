// games/kit/music.spec.ts
//
// The shared sequencer: pitches, the checks, the laid-out score, and the
// player's timing against a fake audio clock and a hand-driven timer.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compileTune, echoTail, pitchHz, readBar, swingDelay, tuneProblems, tuneSeconds, TunePlayer, type TuneSpec, type TuneTimer } from './music.js'

// ── A fake audio graph: records every node, connection and scheduled start ──

class FakeParam {
  value = 0
  readonly calls: [string, ...number[]][] = []
  setValueAtTime(value: number, at: number): void { this.calls.push(['set', value, at]) }
  linearRampToValueAtTime(value: number, at: number): void { this.calls.push(['linear', value, at]) }
  exponentialRampToValueAtTime(value: number, at: number): void { this.calls.push(['exponential', value, at]) }
  setTargetAtTime(value: number, at: number, constant: number): void { this.calls.push(['target', value, at, constant]) }
  cancelScheduledValues(at: number): void { this.calls.push(['cancel', at]) }
}

class FakeNode {
  readonly kind: string
  readonly to: FakeNode[] = []
  disconnected = 0
  constructor(kind: string) { this.kind = kind }
  connect(node: FakeNode | FakeParam): void { if (node instanceof FakeNode) this.to.push(node) }
  disconnect(): void { this.disconnected++ }
}

class FakeSource extends FakeNode {
  startAt: number | null = null
  stopAt: number | null = null
  readonly frequency = new FakeParam()
  readonly detune = new FakeParam()
  type = ''
  buffer: unknown = null
  addEventListener(): void {}
  start(at = 0): void { this.startAt = at }
  stop(at = 0): void { this.stopAt = at }
}

class FakeContext {
  currentTime = 0
  readonly sampleRate = 100
  readonly destination = new FakeNode('destination')
  readonly made: FakeNode[] = []
  #add<T extends FakeNode>(node: T): T { this.made.push(node); return node }
  createGain(): FakeNode & { gain: FakeParam } { return this.#add(Object.assign(new FakeNode('gain'), { gain: new FakeParam() })) }
  createOscillator(): FakeSource { return this.#add(new FakeSource('oscillator')) }
  createBufferSource(): FakeSource { return this.#add(new FakeSource('noise')) }
  createBiquadFilter(): FakeNode { return this.#add(Object.assign(new FakeNode('filter'), { type: '', frequency: new FakeParam(), Q: new FakeParam() })) }
  createDelay(): FakeNode & { delayTime: FakeParam } { return this.#add(Object.assign(new FakeNode('delay'), { delayTime: new FakeParam() })) }
  createBuffer(_channels: number, length: number): { getChannelData(): Float32Array } {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  get oscillators(): FakeSource[] { return this.made.filter((node): node is FakeSource => node.kind === 'oscillator') }
  get noises(): FakeSource[] { return this.made.filter((node): node is FakeSource => node.kind === 'noise') }
}

/** A timer the test turns by hand. */
class HandTimer implements TuneTimer {
  readonly repeating = new Set<() => void>()
  readonly later: (() => void)[] = []
  every(_milliseconds: number, run: () => void): () => void { this.repeating.add(run); return () => this.repeating.delete(run) }
  after(_milliseconds: number, run: () => void): () => void { this.later.push(run); return () => {} }
  tick(): void { for (const run of [...this.repeating]) run() }
  flush(): void { for (const run of this.later.splice(0)) run() }
}

const rig = (): { context: FakeContext; timer: HandTimer; player: TunePlayer } => {
  const context = new FakeContext()
  const timer = new HandTimer()
  const player = new TunePlayer(() => ({ context: context as unknown as AudioContext, destination: context.destination as unknown as AudioNode }), timer)
  return { context, timer, player }
}

/** One bar of 4 beats of 2 steps at 120 a minute: each step is a quarter second. */
const SIMPLE: TuneSpec = {
  tempo: 120, beatsPerBar: 4, stepsPerBeat: 2, loop: true,
  melody: { instrument: 'whistle', bars: ['C5:2 -:2 E5:4', 'G5:8'] },
  bass: { instrument: 'round', bars: ['C3:8'] },
  drums: { bars: ['k:4 s:4'] },
}

describe('pitchHz', () => {
  it('names equal-tempered frequencies from A4 = 440', () => {
    expect(pitchHz('A4')).toBe(440)
    expect(pitchHz('A5')).toBe(880)
    expect(pitchHz('C4')).toBeCloseTo(261.626, 3)
    expect(pitchHz('Bb3')).toBeCloseTo(pitchHz('A#3')!, 9)
    expect(pitchHz('F#2')).toBeCloseTo(92.499, 3)
  })

  it('refuses words that are not pitches, and octaves out of bounds', () => {
    for (const word of ['H4', 'C', 'c4', 'C##4', 'C0', 'C8', 'Cb', '4C', '']) expect(pitchHz(word)).toBeNull()
  })
})

describe('readBar', () => {
  it('reads pitch and rest tokens and adds their steps', () => {
    expect(readBar('C5:2 -:1 F#4:5', false)).toEqual({ ok: true, steps: 8, tokens: [{ word: 'C5', steps: 2 }, { word: null, steps: 1 }, { word: 'F#4', steps: 5 }] })
  })

  it('reads drum letters only in a drum bar', () => {
    expect(readBar('k:2 x:2', true).ok).toBe(true)
    expect(readBar('k:2 x:2', false)).toMatchObject({ ok: false, kind: 'word' })
    expect(readBar('C5:2', true)).toMatchObject({ ok: false, kind: 'word' })
  })

  it('refuses malformed tokens', () => {
    expect(readBar('C5:0', false)).toMatchObject({ ok: false, kind: 'number' })
    expect(readBar('C5:02', false)).toMatchObject({ ok: false, kind: 'number' })
    expect(readBar('C5', false)).toMatchObject({ ok: false, kind: 'word' })
    expect(readBar('C5:2  D5:2', false).ok).toBe(false)
    expect(readBar('', false).ok).toBe(false)
  })
})

describe('tuneProblems', () => {
  it('finds nothing in a tune that plays', () => {
    expect(tuneProblems(SIMPLE)).toEqual([])
  })

  it('names a bar that does not fill its steps, by part and bar', () => {
    const problems = tuneProblems({ ...SIMPLE, melody: { ...SIMPLE.melody, bars: ['C5:2 -:2 E5:4', 'G5:7'] } })
    expect(problems).toEqual([{ part: 'melody', bar: 1, kind: 'number', what: '7 steps; a bar holds 8' }])
  })

  it('names a part whose bars do not divide the melody', () => {
    const problems = tuneProblems({ ...SIMPLE, melody: { ...SIMPLE.melody, bars: ['C5:8', 'C5:8', 'C5:8'] }, bass: { instrument: 'round', bars: ['C3:8', 'C3:8'] } })
    expect(problems.map(problem => problem.part)).toEqual(['bass'])
  })

  it('names bad words, bad numbers and an echo nobody gave', () => {
    const problems = tuneProblems({
      ...SIMPLE, tempo: 300, swing: 0.7,
      melody: { instrument: 'kazoo' as never, bars: ['Q5:8'], echo: true, gate: 2 },
      drums: { bars: ['z:8'], level: 3 },
    })
    expect(problems.map(problem => [problem.part, problem.kind])).toEqual([
      ['tune', 'number'], ['tune', 'number'],
      ['melody', 'word'], ['melody', 'number'], ['melody', 'word'], ['melody', 'word'],
      ['drums', 'number'], ['drums', 'word'],
    ])
  })
})

describe('compileTune', () => {
  it('lays notes on the step grid, repeats short parts and skips rests', () => {
    const score = compileTune(SIMPLE)!
    expect(score.barSteps).toBe(8)
    expect(score.length).toBe(16)
    expect(score.stepSeconds).toBe(0.25)
    expect(tuneSeconds(score)).toBe(4)
    expect(score.notes.map(note => [note.voice, note.at, note.steps, note.pitch])).toEqual([
      ['melody', 0, 2, 'C5'], ['bass', 0, 8, 'C3'], ['melody', 4, 4, 'E5'], ['melody', 8, 8, 'G5'], ['bass', 8, 8, 'C3'],
    ])
    expect(score.hits).toEqual([{ at: 0, drum: 'k' }, { at: 4, drum: 's' }, { at: 8, drum: 'k' }, { at: 12, drum: 's' }])
  })

  it('lays nothing out for a tune with a problem', () => {
    expect(compileTune({ ...SIMPLE, tempo: 10 })).toBeNull()
  })

  it('swings only the second half of a beat that splits evenly', () => {
    const swung = compileTune({ ...SIMPLE, swing: 0.2 })!
    expect([0, 1, 2, 3].map(at => swingDelay(swung, at))).toEqual([0, 0.2 * 0.25, 0, 0.2 * 0.25])
    const triple = compileTune({ ...SIMPLE, stepsPerBeat: 3, swing: 0.2, melody: { instrument: 'flute', bars: ['C5:12'] }, bass: { instrument: 'round', bars: ['C3:12'] }, drums: { bars: ['k:12'] } })!
    expect(swingDelay(triple, 1)).toBe(0)
  })

  it('swings by half-beats: with four steps a beat only the half-beat step is held back', () => {
    const swung = compileTune({ ...SIMPLE, stepsPerBeat: 4, swing: 0.2, melody: { instrument: 'flute', bars: ['C5:16'] }, bass: { instrument: 'round', bars: ['C3:16'] }, drums: { bars: ['k:16'] } })!
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(at => swingDelay(swung, at))).toEqual([0, 0, 0.2 * 2 * swung.stepSeconds, 0, 0, 0, 0.2 * 2 * swung.stepSeconds, 0])
    // 0.4 of a step at step 2
    expect(swingDelay(swung, 2) / swung.stepSeconds).toBeCloseTo(0.4, 12)
  })
})

describe('TunePlayer', () => {
  it('schedules only what falls inside its window, then tops up as the clock runs', () => {
    const { context, timer, player } = rig()
    player.play(SIMPLE)
    expect(player.playing).toBe(true)
    // Starts a moment after now (0.05 s); the window is a quarter second ahead.
    const startsAfterFirst = context.oscillators.map(node => node.startAt)
    expect(startsAfterFirst.length).toBeGreaterThan(0)
    expect(Math.max(...(startsAfterFirst as number[]))).toBeLessThanOrEqual(0.25)
    context.currentTime = 0.9
    timer.tick()
    const melodyStarts = new Set(context.oscillators.filter(node => node.type === 'sine' && node.frequency.value > 300).map(node => node.startAt))
    // C5 at step 0 and E5 at step 4 (1 s after the start).
    expect([...melodyStarts].sort()).toEqual([0.05, 1.05])
  })

  it('loops back to the top a pass later', () => {
    const { context, timer, player } = rig()
    player.play(SIMPLE)
    for (let time = 0; time <= 4.3; time += 0.05) { context.currentTime = time; timer.tick() }
    const kicks = context.oscillators.filter(node => node.frequency.calls.some(call => call[0] === 'set' && call[1] === 140))
    expect(kicks.map(node => node.startAt)).toEqual([0.05, 2.05, 4.05])
  })

  it('a tune that plays once stops itself after its last note', () => {
    const { context, timer, player } = rig()
    player.play({ ...SIMPLE, loop: false })
    for (let time = 0; time <= 3.9; time += 0.05) { context.currentTime = time; timer.tick() }
    expect(player.playing).toBe(true)
    context.currentTime = 4.1
    timer.tick()
    expect(player.playing).toBe(false)
    expect(timer.repeating.size).toBe(0)
  })

  it('a tune that plays once lets its closing note ring out before it fades', () => {
    const { context, timer, player } = rig()
    // glass: release 0.25, so the last note lets go 0.5 s after the step grid ends at 2.05
    player.play({ ...SIMPLE, loop: false, melody: { instrument: 'glass', bars: ['C5:8'] }, bass: { instrument: 'round', bars: ['C3:4 -:4'] }, drums: { bars: ['-:8'] } })
    for (let time = 0; time <= 2.5; time += 0.05) { context.currentTime = time; timer.tick() }
    expect(player.playing).toBe(true)
    const bus = context.made[0] as unknown as { gain: { calls: unknown[][] } }
    expect(bus.gain.calls.some(call => call[0] === 'target')).toBe(false)
    context.currentTime = 2.6
    timer.tick()
    expect(player.playing).toBe(false)
  })

  it('a tune that plays once waits for its echo to die away, never longer than the cap', () => {
    expect(echoTail(SIMPLE)).toBe(0)
    expect(echoTail({ ...SIMPLE, echo: { delay: 0.3, feedback: 0.1, mix: 0.2 } })).toBeCloseTo(0.6, 9)
    expect(echoTail({ ...SIMPLE, echo: { delay: 0.3, feedback: 0, mix: 0.2 } })).toBeCloseTo(0.3, 9)
    expect(echoTail({ ...SIMPLE, echo: { delay: 1.5, feedback: 0.9, mix: 0.2 } })).toBe(3)
    const { context, timer, player } = rig()
    player.play({ ...SIMPLE, loop: false, echo: { delay: 0.3, feedback: 0.1, mix: 0.2 }, melody: { ...SIMPLE.melody, echo: true } })
    for (let time = 0; time <= 4.6; time += 0.05) { context.currentTime = time; timer.tick() }
    expect(player.playing).toBe(true)
    context.currentTime = 4.7
    timer.tick()
    expect(player.playing).toBe(false)
  })

  it('applies swing to the onset of a note in the second half of a beat', () => {
    const { context, timer, player } = rig()
    player.play({ ...SIMPLE, swing: 0.4, melody: { instrument: 'whistle', bars: ['-:1 C5:7', 'C5:8'] } })
    context.currentTime = 0.2
    timer.tick()
    const onset = context.oscillators.find(node => node.type === 'sine' && Math.abs(node.frequency.value - pitchHz('C5')!) < 0.01)
    expect(onset?.startAt).toBeCloseTo(0.05 + 0.25 + 0.4 * 0.25, 9)
  })

  it('sounds a note found a little late at once', () => {
    const { context, timer, player } = rig()
    player.play(SIMPLE)
    context.currentTime = 1.2
    timer.tick()
    const melody = context.oscillators.filter(node => node.type === 'sine' && Math.abs(node.frequency.value - pitchHz('E5')!) < 0.01)
    expect(melody.map(node => node.startAt)).toEqual([1.2])
  })

  it('drops notes the clock has long passed instead of playing a burst', () => {
    const { context, timer, player } = rig()
    player.play(SIMPLE)
    const before = context.oscillators.length
    context.currentTime = 30.01
    timer.tick()
    const late = context.oscillators.slice(before)
    expect(late.length).toBeGreaterThan(0)
    // Every note before 29.51 is dropped (the passes run on, the eighth
    // starting at 28.05), so only the bar at 30.05 sounds, on time.
    for (const node of late) expect(node.startAt!).toBeCloseTo(30.05, 9)
  })

  it('carries on when the same tune is asked for again, and restarts for another', () => {
    const { context, player } = rig()
    player.play(SIMPLE)
    const made = context.made.length
    player.play(SIMPLE)
    expect(context.made.length).toBe(made)
    player.play({ ...SIMPLE })
    expect(context.made.length).toBeGreaterThan(made)
  })

  it('waits for an output, and starts when one appears', () => {
    const context = new FakeContext()
    const timer = new HandTimer()
    let ready = false
    const player = new TunePlayer(() => (ready ? { context: context as unknown as AudioContext, destination: context.destination as unknown as AudioNode } : null), timer)
    player.play(SIMPLE)
    timer.tick()
    expect(context.made.length).toBe(0)
    expect(player.playing).toBe(true)
    ready = true
    context.currentTime = 7
    timer.tick()
    expect(Math.min(...context.oscillators.map(node => node.startAt!))).toBeCloseTo(7.05, 9)
  })

  it('lets its bus go when the sound goes away, and starts again on the new sound', () => {
    let context: FakeContext | null = new FakeContext()
    const first = context
    const timer = new HandTimer()
    const player = new TunePlayer(() => (context ? { context: context as unknown as AudioContext, destination: context.destination as unknown as AudioNode } : null), timer)
    player.play(SIMPLE)
    const bus = first.made[0]
    context = null
    timer.tick()
    expect(bus.disconnected).toBe(1)
    expect(player.playing).toBe(true)
    context = new FakeContext()
    context.currentTime = 5
    timer.tick()
    expect(Math.min(...context.oscillators.map(node => node.startAt!))).toBeCloseTo(5.05, 9)
  })

  it('a tune that plays once and moves to a new sound ends by the new clock, not the old one', () => {
    let context = new FakeContext()
    const timer = new HandTimer()
    const player = new TunePlayer(() => ({ context: context as unknown as AudioContext, destination: context.destination as unknown as AudioNode }), timer)
    context.currentTime = 100
    player.play({ ...SIMPLE, loop: false })
    for (let time = 100; time <= 103.9; time += 0.05) { context.currentTime = time; timer.tick() }
    context = new FakeContext()
    for (let time = 0; time <= 3.9; time += 0.05) { context.currentTime = time; timer.tick() }
    expect(player.playing).toBe(true)
    context.currentTime = 4.1
    timer.tick()
    expect(player.playing).toBe(false)
  })

  it('plays nothing for a tune with a problem', () => {
    const { context, timer, player } = rig()
    player.play({ ...SIMPLE, tempo: 1000 })
    timer.tick()
    expect(player.playing).toBe(false)
    expect(context.made.length).toBe(0)
  })

  it('stop fades its bus, lets every node go and schedules no more', () => {
    const { context, timer, player } = rig()
    player.play({ ...SIMPLE, echo: { delay: 0.3, feedback: 0.4, mix: 0.2 }, melody: { ...SIMPLE.melody, echo: true } })
    const bus = context.made[0] as FakeNode & { gain: FakeParam }
    expect(bus.to).toEqual([context.destination])
    player.stop()
    expect(bus.gain.calls.at(-1)?.slice(0, 2)).toEqual(['target', 0])
    timer.flush()
    expect(bus.disconnected).toBe(1)
    const delay = context.made.find(node => node.kind === 'delay')!
    expect(delay.disconnected).toBe(1)
    const count = context.made.length
    context.currentTime = 2
    timer.tick()
    expect(context.made.length).toBe(count)
    expect(player.playing).toBe(false)
  })

  it('sends an echoing voice through the delay as well as straight out', () => {
    const { context, player } = rig()
    player.play({ ...SIMPLE, echo: { delay: 0.3, feedback: 0.4, mix: 0.2 }, melody: { ...SIMPLE.melody, echo: true } })
    const delay = context.made.find(node => node.kind === 'delay') as FakeNode & { delayTime: FakeParam }
    expect(delay.delayTime.value).toBe(0.3)
    const senders = context.made.filter(node => node.to.includes(delay))
    // The feedback loop, and the melody's level node.
    expect(senders.map(node => node.kind)).toEqual(['gain', 'gain'])
  })

  it('lets go of a note held shorter than its attack once it reaches the peak', () => {
    const { context, player } = rig()
    player.play({ ...SIMPLE, tempo: 240, melody: { instrument: 'brass', gate: 0.05, bars: ['C5:1 D5:1 E5:1 F5:1 G5:4'] } })
    const envelopes = context.made
      .filter((node): node is FakeNode & { gain: FakeParam } => node.kind === 'gain' && 'gain' in node)
      .filter(node => node.gain.calls.some(call => call[0] === 'linear'))
    expect(envelopes.length).toBeGreaterThan(0)
    for (const envelope of envelopes) {
      const ramp = envelope.gain.calls.find(call => call[0] === 'linear')!
      const last = envelope.gain.calls.at(-1)!
      // The last word is the release to silence, never before the ramp ends.
      expect(last.slice(0, 2)).toEqual(['target', 0])
      expect(last[2]).toBeGreaterThanOrEqual(ramp[2])
    }
  })
})

describe('the shared sequencer stays generic', () => {
  it('names no game, place or hero of any one game', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const text = readFileSync(join(here, 'music.ts'), 'utf8')
    expect(text).not.toMatch(/solomon|solomons-kingdom|wren|tower|bubble|keeper|candle|glint/i)
    expect(text).not.toMatch(/from '\.\.\//)
  })
})
