// games/kit/music.ts
//
// One sequencer for every game's tunes, written as data: a tempo, a bar
// shape and a few parts, each written one bar to a string of `pitch:steps`
// tokens. A stub until the sequencer is written: it plays nothing.

export type TuneInstrument = 'reed' | 'flute' | 'whistle' | 'pluck' | 'glass' | 'brass' | 'buzz' | 'round' | 'thump'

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
  /** 0..0.5: how late the second half of each beat falls. */
  readonly swing?: number
}

export class TunePlayer {
  #level = 1

  get playing(): boolean { return false }
  get levelNow(): number { return this.#level }
  play(_spec: TuneSpec): void {}
  stop(): void {}
  /** The music's level under the shared mute, 0..1. */
  level(value: number): void { this.#level = Math.max(0, Math.min(1, value)) }
}
