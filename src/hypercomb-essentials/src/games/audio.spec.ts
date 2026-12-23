// games/audio.spec.ts
//
// The two channels under the master: every one-shot and the ambience go
// through 'effects', a sequencer plays into output('music'), each has a
// level kept in memory only, and the shared mute still silences both.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameAudio } from './audio.js'

class FakeParam {
  value = 0
  readonly targets: [number, number][] = []
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
  cancelScheduledValues(): void {}
  setTargetAtTime(value: number, at: number): void { this.targets.push([value, at]) }
}

class FakeNode {
  readonly kind: string
  readonly to: unknown[] = []
  constructor(kind: string) { this.kind = kind }
  connect(node: unknown): void { this.to.push(node) }
  disconnect(): void {}
}

class FakeSource extends FakeNode {
  readonly frequency = new FakeParam()
  readonly detune = new FakeParam()
  type = ''
  buffer: unknown = null
  loop = false
  onended: (() => void) | null = null
  start(): void {}
  stop(): void {}
}

const contexts: FakeContext[] = []

class FakeContext {
  currentTime = 3
  state = 'running'
  readonly sampleRate = 100
  readonly destination = new FakeNode('destination')
  readonly gains: (FakeNode & { gain: FakeParam })[] = []
  readonly sources: FakeSource[] = []
  constructor() { contexts.push(this) }
  createGain(): FakeNode & { gain: FakeParam } {
    const node = Object.assign(new FakeNode('gain'), { gain: new FakeParam() })
    this.gains.push(node)
    return node
  }
  createDynamicsCompressor(): FakeNode { return Object.assign(new FakeNode('compressor'), { threshold: new FakeParam(), ratio: new FakeParam() }) }
  createOscillator(): FakeSource { const node = new FakeSource('oscillator'); this.sources.push(node); return node }
  createBufferSource(): FakeSource { const node = new FakeSource('noise'); this.sources.push(node); return node }
  createBiquadFilter(): FakeNode { return Object.assign(new FakeNode('filter'), { type: '', frequency: new FakeParam(), Q: new FakeParam() }) }
  createBuffer(_channels: number, length: number): { getChannelData(): Float32Array } {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  resume(): Promise<void> { return Promise.resolve() }
  close(): Promise<void> { return Promise.resolve() }
}

/** The gain a tone's envelope connects to. */
const into = (context: FakeContext): unknown => {
  const envelope = context.gains.at(-1)!
  return envelope.to[0]
}

beforeEach(() => {
  contexts.length = 0
  vi.stubGlobal('AudioContext', FakeContext)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GameAudio channels', () => {
  it('has no output before the first gesture, and one per channel after', () => {
    const audio = new GameAudio('test:muted')
    expect(audio.output('music')).toBeNull()
    audio.unlock()
    const context = contexts[0]
    const music = audio.output('music')!
    const effects = audio.output('effects')!
    expect(music.context).toBe(context)
    expect(music.destination).not.toBe(effects.destination)
    // Both channels sit under the master (the gain made just before them).
    const master = context.gains[0]
    expect((music.destination as unknown as FakeNode).to).toEqual([master])
    expect((effects.destination as unknown as FakeNode).to).toEqual([master])
  })

  it('sends a tone, a noise burst and the ambience through the effects channel', () => {
    const audio = new GameAudio('test:muted')
    audio.unlock()
    const context = contexts[0]
    const effects = audio.output('effects')!.destination
    audio.tone({ freq: 440, dur: 0.1 })
    expect(into(context)).toBe(effects)
    audio.noise({ dur: 0.1 })
    expect(into(context)).toBe(effects)
    vi.stubGlobal('setTimeout', () => 0)
    audio.startAmbience()
    const bed = context.gains.find(node => node.to[0] === effects && node.gain.value === 0.05)
    expect(bed).toBeDefined()
    audio.stopAmbience()
  })

  it('takes a level before the gesture and applies it when the context is made', () => {
    const audio = new GameAudio('test:muted')
    audio.level('music', 0.4)
    audio.level('effects', 0.25)
    expect(audio.levelOf('music')).toBe(0.4)
    audio.unlock()
    const music = audio.output('music')!.destination as unknown as FakeNode & { gain: FakeParam }
    const effects = audio.output('effects')!.destination as unknown as FakeNode & { gain: FakeParam }
    expect(music.gain.value).toBe(0.4)
    expect(effects.gain.value).toBe(0.25)
  })

  it('glides a channel to a new level, clamped to 0..1, ignoring a number that is not one', () => {
    const audio = new GameAudio('test:muted')
    audio.unlock()
    const music = audio.output('music')!.destination as unknown as FakeNode & { gain: FakeParam }
    audio.level('music', 0.6)
    expect(music.gain.targets.at(-1)).toEqual([0.6, 3])
    audio.level('music', 7)
    expect(audio.levelOf('music')).toBe(1)
    audio.level('music', -2)
    expect(audio.levelOf('music')).toBe(0)
    audio.level('music', Number.NaN)
    expect(audio.levelOf('music')).toBe(0)
    expect(audio.levelOf('effects')).toBe(1)
  })

  it('keeps levels nowhere but in memory', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const audio = new GameAudio('test:muted')
    audio.level('music', 0.5)
    audio.unlock()
    audio.level('effects', 0.5)
    expect(setItem).not.toHaveBeenCalled()
  })

  it('the shared mute still silences both channels: they sit under the master', () => {
    const audio = new GameAudio('test:muted')
    audio.unlock()
    const master = contexts[0].gains[0]
    audio.toggleMuted()
    expect(master.gain.targets.at(-1)?.[0]).toBe(0)
    audio.toggleMuted()
  })

  it('lets the channels go on dispose', () => {
    const audio = new GameAudio('test:muted')
    audio.unlock()
    audio.dispose()
    expect(audio.output('music')).toBeNull()
    expect(audio.output('effects')).toBeNull()
  })
})
