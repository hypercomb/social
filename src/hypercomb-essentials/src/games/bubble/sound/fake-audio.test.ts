// games/bubble/sound/fake-audio.test.ts
//
// A STAND-IN FOR WEB AUDIO, for the sound's specs. Not a test itself: vitest
// collects only *.spec.ts, and the build leaves *.test.ts out of the package.
//
// It records what the code under test asks of it: every node made, every
// connection, every source's start and stop, every change booked on a
// parameter. Its clock moves only when a spec calls advance(), which also
// ends the sources whose stop time has passed (firing their onended). It is
// as strict as a browser where a browser would throw: a source started twice,
// a ramp to zero, a value that is not a number.

interface ParamEvent {
  readonly method: 'setValueAtTime' | 'linearRampToValueAtTime' | 'exponentialRampToValueAtTime' | 'setTargetAtTime' | 'cancelScheduledValues'
  readonly value: number
  readonly time: number
  readonly constant: number
}

function finite(...values: number[]): void {
  for (const value of values) {
    if (!Number.isFinite(value)) throw new TypeError(`not a finite number: ${value}`)
  }
}

class FakeParam {
  value: number
  readonly events: ParamEvent[] = []

  constructor(value: number) {
    this.value = value
  }

  setValueAtTime(value: number, time: number): this {
    finite(value, time)
    this.events.push({ method: 'setValueAtTime', value, time, constant: 0 })
    return this
  }

  linearRampToValueAtTime(value: number, time: number): this {
    finite(value, time)
    this.events.push({ method: 'linearRampToValueAtTime', value, time, constant: 0 })
    return this
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    finite(value, time)
    if (value === 0) throw new RangeError('an exponential ramp cannot reach zero')
    this.events.push({ method: 'exponentialRampToValueAtTime', value, time, constant: 0 })
    return this
  }

  setTargetAtTime(value: number, time: number, constant: number): this {
    finite(value, time, constant)
    if (constant < 0) throw new RangeError('a negative time constant')
    this.events.push({ method: 'setTargetAtTime', value, time, constant })
    return this
  }

  cancelScheduledValues(time: number): this {
    finite(time)
    this.events.push({ method: 'cancelScheduledValues', value: 0, time, constant: 0 })
    return this
  }

  /** The events booked since the last cancel. */
  get booked(): readonly ParamEvent[] {
    let from = 0
    this.events.forEach((event, index) => { if (event.method === 'cancelScheduledValues') from = index + 1 })
    return this.events.slice(from)
  }

  /** The level the param settles on: the last booked change, or its value. */
  get heading(): number {
    const booked = this.booked
    return booked.length ? booked[booked.length - 1].value : this.value
  }

  /** The level being headed for at `time`: the last booked change begun by then. */
  targetAt(time: number): number {
    const begun = this.booked.filter(event => event.time <= time)
    return begun.length ? begun[begun.length - 1].value : this.value
  }
}

type Target = FakeNode | FakeParam

class FakeNode {
  readonly context: FakeAudioContext
  readonly kind: string
  readonly outputs = new Set<Target>()
  /** Times disconnect() was called with no target. */
  cleared = 0

  constructor(context: FakeAudioContext, kind: string) {
    this.context = context
    this.kind = kind
    context.nodes.push(this)
  }

  connect<T extends Target>(target: T): T {
    if (target instanceof FakeNode && target.context !== this.context) throw new Error('InvalidAccessError: another context')
    this.outputs.add(target)
    return target
  }

  disconnect(target?: Target): void {
    if (target === undefined) {
      this.outputs.clear()
      this.cleared++
      return
    }
    if (!this.outputs.delete(target)) throw new Error('InvalidAccessError: not connected')
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1)
  constructor(context: FakeAudioContext) { super(context, 'gain') }
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = 'lowpass'
  readonly frequency = new FakeParam(350)
  readonly Q = new FakeParam(1)
  readonly gain = new FakeParam(0)
  constructor(context: FakeAudioContext) { super(context, 'filter') }
}

class FakeDelay extends FakeNode {
  readonly delayTime = new FakeParam(0)
  constructor(context: FakeAudioContext) { super(context, 'delay') }
}

export class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam(-24)
  readonly knee = new FakeParam(30)
  readonly ratio = new FakeParam(12)
  readonly attack = new FakeParam(0.003)
  readonly release = new FakeParam(0.25)
  constructor(context: FakeAudioContext) { super(context, 'compressor') }
}

class FakeSource extends FakeNode {
  startTime: number | null = null
  stopTime: number | null = null
  offset = 0
  ended = false
  onended: (() => void) | null = null

  constructor(context: FakeAudioContext, kind: string) {
    super(context, kind)
    context.sources.push(this)
  }

  start(when = 0, offset = 0): void {
    finite(when, offset)
    if (this.startTime !== null) throw new Error('InvalidStateError: started twice')
    this.startTime = when
    this.offset = offset
  }

  stop(when = 0): void {
    finite(when)
    if (this.startTime === null) throw new Error('InvalidStateError: stopped before it started')
    this.stopTime = when
  }

  /** Heard at `time`: started by then and not yet stopped (a stop before the start means never). */
  soundingAt(time: number): boolean {
    const start = this.startTime
    const stop = this.stopTime ?? Infinity
    return start !== null && stop > start && start <= time && time < stop
  }
}

export class FakeOscillator extends FakeSource {
  type: OscillatorType = 'sine'
  readonly frequency = new FakeParam(440)
  readonly detune = new FakeParam(0)
  periodicWave: unknown = null

  constructor(context: FakeAudioContext) { super(context, 'oscillator') }

  setPeriodicWave(wave: unknown): void {
    this.periodicWave = wave
    this.type = 'custom'
  }

  /** The pitch it was booked to start at. */
  get pitch(): number {
    return this.frequency.events.find(event => event.method === 'setValueAtTime')?.value ?? this.frequency.value
  }
}

class FakeBufferSource extends FakeSource {
  buffer: unknown = null
  loop = false
  readonly playbackRate = new FakeParam(1)
  constructor(context: FakeAudioContext) { super(context, 'buffer') }
}

export class FakeAudioContext {
  /** Every context made since the last reset, in order. */
  static made: FakeAudioContext[] = []
  /** Contexts start suspended, as a browser's do before a gesture. */
  static startSuspended = false

  currentTime = 0
  state: 'suspended' | 'running' | 'closed'
  readonly sampleRate = 1000
  readonly nodes: FakeNode[] = []
  readonly sources: FakeSource[] = []
  readonly destination: FakeNode
  resumes = 0
  closes = 0

  constructor() {
    this.state = FakeAudioContext.startSuspended ? 'suspended' : 'running'
    this.destination = new FakeNode(this, 'destination')
    FakeAudioContext.made.push(this)
  }

  static reset(): void {
    FakeAudioContext.made = []
    FakeAudioContext.startSuspended = false
  }

  createGain(): FakeGain { return new FakeGain(this) }
  createOscillator(): FakeOscillator { return new FakeOscillator(this) }
  createBufferSource(): FakeBufferSource { return new FakeBufferSource(this) }
  createBiquadFilter(): FakeFilter { return new FakeFilter(this) }
  createDelay(maxDelayTime = 1): FakeDelay {
    finite(maxDelayTime)
    return new FakeDelay(this)
  }
  createDynamicsCompressor(): FakeCompressor { return new FakeCompressor(this) }

  createBuffer(channels: number, length: number, sampleRate: number): { readonly length: number; readonly sampleRate: number; readonly numberOfChannels: number; getChannelData(channel: number): Float32Array } {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { length, sampleRate, numberOfChannels: channels, getChannelData: (channel: number) => data[channel] }
  }

  createPeriodicWave(real: Float32Array, imag: Float32Array): { readonly real: Float32Array; readonly imag: Float32Array } {
    if (real.length !== imag.length || real.length < 2) throw new Error('IndexSizeError')
    return { real, imag }
  }

  resume(): Promise<void> {
    this.resumes++
    if (this.state !== 'closed') this.state = 'running'
    return Promise.resolve()
  }

  close(): Promise<void> {
    this.closes++
    this.state = 'closed'
    return Promise.resolve()
  }

  /** Move the clock on, ending every source whose stop time has come. */
  advance(seconds: number): void {
    this.currentTime += seconds
    for (const source of this.sources) {
      if (source.ended || source.startTime === null || source.stopTime === null) continue
      if (Math.max(source.startTime, source.stopTime) <= this.currentTime) {
        source.ended = true
        source.onended?.()
      }
    }
  }

  get oscillators(): FakeOscillator[] {
    return this.sources.filter((source): source is FakeOscillator => source instanceof FakeOscillator)
  }

  /** Sources heard at a moment. */
  soundingAt(time: number): FakeSource[] {
    return this.sources.filter(source => source.soundingAt(time))
  }
}

/** A browser whose audio device refuses to open. */
export class FakeBrokenAudioContext {
  constructor() {
    throw new Error('NotSupportedError: no audio device')
  }
}
