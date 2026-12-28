// revolucionstyle.com/decor/scene/pages/clips/clips-devices.selftest.ts
//
// A CAMERA AND A MICROPHONE THAT ARE NOT THERE, for the specs of this
// directory: devices that count what was asked of them and what was done to
// them, and a recorder that gives the bytes it is told to. Nothing here is
// shipped (a selftest file is left out of the build and of the barrels).

import type { ClipRecorder, RecordingDevices } from './clips-record.js'

export class Track extends EventTarget {
  stopped = 0
  constructor(readonly kind: string) { super() }
  stop(): void { this.stopped++ }
}

export class Recorder implements ClipRecorder {
  state = 'inactive'
  ondataavailable: ((event: { readonly data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  onstart: (() => void) | null = null
  slice: number | undefined
  /** A recorder that never says it stopped. */
  mute = false
  constructor(readonly mimeType: string, readonly options: MediaRecorderOptions) {}
  start(slice?: number): void { this.state = 'recording'; this.slice = slice; this.onstart?.() }
  stop(): void {
    this.state = 'inactive'
    if (this.mute) return
    // As a browser does: the last of it, then the word that it is over.
    this.give(40)
    this.onstop?.()
  }
  give(bytes: number): void { this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) }) }
}

export interface Rig {
  devices: RecordingDevices
  asked: MediaStreamConstraints[]
  tracks: Track[]
  recorders: Recorder[]
  /** Let the person answer the browser's question. */
  allow(): void
  refuse(name: string): void
}

export function rig(options: { writes?: (type: string) => boolean; waits?: boolean; says?: string } = {}): Rig {
  const asked: MediaStreamConstraints[] = []
  const tracks: Track[] = []
  const recorders: Recorder[] = []
  let allow = (): void => {}
  let refuse = (_name: string): void => {}
  const devices: RecordingDevices = {
    open: constraints => {
      asked.push(constraints)
      const made = [new Track('audio'), ...(constraints.video ? [new Track('video')] : [])]
      const stream = { getTracks: () => made } as unknown as MediaStream
      const open = (): MediaStream => { tracks.push(...made); return stream }
      if (!options.waits) return Promise.resolve(open())
      return new Promise<MediaStream>((yes, no) => {
        allow = () => yes(open())
        refuse = name => no(Object.assign(new Error(name), { name }))
      })
    },
    writes: options.writes ?? (() => true),
    recorder: (_stream, asks) => {
      const recorder = new Recorder(options.says ?? String(asks.mimeType ?? ''), asks)
      recorders.push(recorder)
      return recorder
    },
  }
  return { devices, asked, tracks, recorders, allow: () => allow(), refuse: name => refuse(name) }
}

/** Whether every device that was given out has been given back. */
export const released = (tracks: readonly Track[]): boolean => tracks.length > 0 && tracks.every(track => track.stopped > 0)
