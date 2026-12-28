// revolucionstyle.com/decor/scene/pages/clips/clips-record.spec.ts
//
// One recording, tried with no camera at all: the devices and the page are
// handed in, so every rule is asked of fakes that count what was done to
// them. What is held here: nothing is asked for before Start; MP4 is asked
// for first and WebM last; it stops by itself; stopping keeps it; and every
// way out gives the devices back, a permission that arrives too late
// included.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { released, rig } from './clips-devices.selftest.js'
import { clipLimits } from './clips-limits.js'
import {
  ClipRecording, MUTED_MS, RECORDING_TYPES, mayRecord, plainType, policyAllows, recordingType,
  type Recorded, type RecordingPage,
} from './clips-record.js'

const limits = clipLimits('hive')
/** Let what was promised happen, without moving the clock. */
const settle = async (): Promise<void> => { for (let at = 0; at < 6; at++) await Promise.resolve() }

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
})

describe('which type a recording is written as', () => {
  it('asks for every MP4 before any WebM', () => {
    for (const kind of ['video', 'voice'] as const) {
      const types = RECORDING_TYPES[kind]
      const lastMp4 = Math.max(...types.map((type, at) => (type.includes('/mp4') ? at : -1)))
      const firstWebm = types.findIndex(type => type.includes('/webm'))
      expect(firstWebm).toBeGreaterThan(lastMp4)
      expect(types[0]).toContain('/mp4')
      expect(types[types.length - 1]).toContain('/webm')
    }
  })

  it('takes the first one the browser can write', () => {
    expect(recordingType('video', () => true)).toBe(RECORDING_TYPES.video[0])
    expect(recordingType('video', type => type.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus')
    expect(recordingType('voice', type => type === 'audio/mp4')).toBe('audio/mp4')
    expect(recordingType('voice', () => false)).toBe('')
    expect(recordingType('voice', () => { throw new Error('no') })).toBe('')
  })

  it('says a type as a record says it', () => {
    expect(plainType('video/mp4;codecs="avc1.42E01E,mp4a.40.2"')).toBe('video/mp4')
    expect(plainType('Audio/WEBM; codecs=opus')).toBe('audio/webm')
    expect(plainType('')).toBe('')
    expect(plainType(undefined)).toBe('')
    expect(plainType('image/png')).toBe('')
  })
})

describe('whether the page may record', () => {
  const page = (over: Partial<RecordingPage> = {}): RecordingPage & { read: number } => {
    const made = {
      read: 0,
      devices: rig().devices,
      secure: true,
      allows: () => undefined,
      header: async () => { made.read++; return null },
      ...over,
    } as RecordingPage & { read: number }
    return made
  }

  it('reads a policy header', () => {
    const sent = 'camera=(), microphone=(self), geolocation=()'
    expect(policyAllows(sent, 'camera')).toBe(false)
    expect(policyAllows(sent, 'microphone')).toBe(true)
    expect(policyAllows('geolocation=()', 'camera')).toBe(true)
    expect(policyAllows("camera 'none'; microphone 'self'", 'camera')).toBe(false)
    expect(policyAllows("camera 'none'; microphone 'self'", 'microphone')).toBe(true)
    expect(policyAllows('camera=*', 'camera')).toBe(true)
  })

  it('says no where the browser cannot record, or the page is not served safely', async () => {
    expect(await mayRecord('voice', page({ devices: null }))).toBe(false)
    expect(await mayRecord('voice', page({ secure: false }))).toBe(false)
  })

  it('believes the browser, and reads no header when it answers', async () => {
    const yes = page({ allows: () => true })
    expect(await mayRecord('video', yes)).toBe(true)
    expect(yes.read).toBe(0)
    const no = page({ allows: feature => feature !== 'camera' })
    expect(await mayRecord('video', no)).toBe(false)
    expect(no.read).toBe(0)
    // A voice note never asks about the camera.
    expect(await mayRecord('voice', no)).toBe(true)
  })

  it('reads the header the page was served with where the browser cannot answer', async () => {
    const shut = page({ header: async () => 'camera=(), microphone=()' })
    expect(await mayRecord('video', shut)).toBe(false)
    expect(await mayRecord('voice', shut)).toBe(false)
    const voiceOnly = page({ header: async () => 'camera=()' })
    expect(await mayRecord('video', voiceOnly)).toBe(false)
    expect(await mayRecord('voice', voiceOnly)).toBe(true)
    expect(await mayRecord('video', page())).toBe(true)
    expect(await mayRecord('video', page({ header: async () => { throw new Error('offline') } }))).toBe(true)
  })
})

describe('one recording', () => {
  it('asks for nothing until it is started', async () => {
    const at = rig()
    const recording = new ClipRecording({ kind: 'video', limits, devices: at.devices })
    await settle()
    expect(at.asked).toHaveLength(0)
    expect(recording.state).toBe('idle')
    recording.stop()
    expect(at.asked).toHaveLength(0)
  })

  it('asks for the camera in front of the person and the microphone, at the height the limits give', async () => {
    const at = rig()
    void new ClipRecording({ kind: 'video', limits, devices: at.devices }).start()
    await settle()
    expect(at.asked).toEqual([{ audio: true, video: { facingMode: { ideal: 'environment' }, height: { ideal: limits.height } } }])
    const other = rig()
    void new ClipRecording({ kind: 'video', limits, devices: other.devices, facing: 'user' }).start()
    await settle()
    expect((other.asked[0]!.video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'user' })
  })

  it('asks a voice note for the microphone alone, as MP4, at the bits the limits give', async () => {
    const at = rig()
    void new ClipRecording({ kind: 'voice', limits, devices: at.devices }).start()
    await settle()
    expect(at.asked).toEqual([{ audio: true }])
    expect(at.recorders[0]!.options).toEqual({ mimeType: RECORDING_TYPES.voice[0], audioBitsPerSecond: limits.audioBitsPerSecond })
    expect(at.recorders[0]!.slice).toBe(1000)
  })

  it('keeps what was recorded when it is stopped, and gives the devices back', async () => {
    const at = rig()
    const live: MediaStream[] = []
    const recording = new ClipRecording({ kind: 'video', limits, devices: at.devices, live: stream => live.push(stream) })
    let recorded: Recorded | undefined
    void recording.start().then(answer => { recorded = answer })
    await settle()
    expect(recording.state).toBe('recording')
    expect(live).toHaveLength(1)
    at.recorders[0]!.give(1000)
    vi.advanceTimersByTime(5000)
    at.recorders[0]!.give(1000)
    expect(released(at.tracks)).toBe(false)
    recording.stop()
    await settle()
    expect(recorded).toMatchObject({ ok: true, type: 'video/mp4', seconds: 5 })
    expect(recorded!.ok && recorded!.media.size).toBe(2040)
    expect(recorded!.ok && recorded!.media.type).toBe('video/mp4')
    expect(released(at.tracks)).toBe(true)
    expect(recording.state).toBe('ended')
  })

  it('says how long is left while it runs', async () => {
    const at = rig()
    const said: [number, number][] = []
    const recording = new ClipRecording({ kind: 'video', limits, devices: at.devices, tick: (run, left) => said.push([Math.round(run), Math.round(left)]) })
    void recording.start()
    await settle()
    expect(said[0]).toEqual([0, limits.seconds.video])
    vi.advanceTimersByTime(10_000)
    expect(said[said.length - 1]).toEqual([10, limits.seconds.video - 10])
    recording.stop()
  })

  it('stops by itself when its time is up', async () => {
    for (const kind of ['video', 'voice'] as const) {
      const at = rig()
      let recorded: Recorded | undefined
      void new ClipRecording({ kind, limits, devices: at.devices }).start().then(answer => { recorded = answer })
      await settle()
      at.recorders[0]!.give(500)
      vi.advanceTimersByTime(limits.seconds[kind] * 1000 - 1000)
      await settle()
      expect(recorded).toBeUndefined()
      vi.advanceTimersByTime(1500)
      await settle()
      expect(recorded).toMatchObject({ ok: true, seconds: limits.seconds[kind] })
      expect(released(at.tracks)).toBe(true)
    }
  })

  it('stops by itself when it holds as much as a clip may', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    void new ClipRecording({ kind: 'video', limits: { ...limits, stopBytes: 5000 }, devices: at.devices }).start().then(answer => { recorded = answer })
    await settle()
    vi.advanceTimersByTime(2000)
    at.recorders[0]!.give(3000)
    await settle()
    expect(recorded).toBeUndefined()
    at.recorders[0]!.give(3000)
    await settle()
    expect(recorded).toMatchObject({ ok: true, seconds: 2 })
    expect(recorded!.ok && recorded!.media.size).toBe(6040)
    expect(released(at.tracks)).toBe(true)
  })

  it('gives the devices straight back when permission arrives after it was given up', async () => {
    const at = rig({ waits: true })
    const recording = new ClipRecording({ kind: 'video', limits, devices: at.devices })
    let recorded: Recorded | undefined
    void recording.start().then(answer => { recorded = answer })
    await settle()
    expect(recording.state).toBe('asking')
    // Back, before the person answered the browser.
    recording.stop()
    await settle()
    expect(recorded).toBeUndefined()
    at.allow()
    await settle()
    expect(recorded).toEqual({ ok: false, why: 'stopped' })
    expect(at.tracks).toHaveLength(2)
    expect(released(at.tracks)).toBe(true)
    expect(at.recorders).toHaveLength(0)
  })

  it('says why when the devices are not given', async () => {
    const whys: [string, string][] = [
      ['NotAllowedError', 'blocked'], ['SecurityError', 'blocked'],
      ['NotFoundError', 'missing'], ['OverconstrainedError', 'missing'],
      ['NotReadableError', 'inuse'], ['AbortError', 'inuse'],
    ]
    for (const [name, why] of whys) {
      const at = rig({ waits: true })
      let recorded: Recorded | undefined
      void new ClipRecording({ kind: 'voice', limits, devices: at.devices }).start().then(answer => { recorded = answer })
      await settle()
      at.refuse(name)
      await settle()
      expect(recorded).toEqual({ ok: false, why })
    }
  })

  it('stops and keeps when the device is taken away: a call, a cable', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    void new ClipRecording({ kind: 'voice', limits, devices: at.devices }).start().then(answer => { recorded = answer })
    await settle()
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(4000)
    at.tracks[0]!.dispatchEvent(new Event('ended'))
    await settle()
    expect(recorded).toMatchObject({ ok: true, type: 'audio/mp4', seconds: 4 })
    expect(released(at.tracks)).toBe(true)
  })

  it('stops and keeps when the microphone stays silent, and carries on when it comes back', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    void new ClipRecording({ kind: 'voice', limits, devices: at.devices }).start().then(answer => { recorded = answer })
    await settle()
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(2000)
    at.tracks[0]!.dispatchEvent(new Event('mute'))
    vi.advanceTimersByTime(MUTED_MS - 200)
    at.tracks[0]!.dispatchEvent(new Event('unmute'))
    vi.advanceTimersByTime(MUTED_MS)
    await settle()
    expect(recorded).toBeUndefined()
    at.tracks[0]!.dispatchEvent(new Event('mute'))
    vi.advanceTimersByTime(MUTED_MS + 10)
    await settle()
    expect(recorded).toMatchObject({ ok: true })
    expect(released(at.tracks)).toBe(true)
  })

  it('stops and keeps when the page is hidden, and when it is left', async () => {
    for (const leave of ['hidden', 'pagehide'] as const) {
      const at = rig()
      let recorded: Recorded | undefined
      void new ClipRecording({ kind: 'video', limits, devices: at.devices }).start().then(answer => { recorded = answer })
      await settle()
      at.recorders[0]!.give(800)
      vi.advanceTimersByTime(3000)
      if (leave === 'hidden') {
        // A tab that is still in sight changes nothing.
        document.dispatchEvent(new Event('visibilitychange'))
        await settle()
        expect(recorded).toBeUndefined()
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
        document.dispatchEvent(new Event('visibilitychange'))
      } else {
        window.dispatchEvent(new Event('pagehide'))
      }
      await settle()
      expect(recorded).toMatchObject({ ok: true, seconds: 3 })
      expect(released(at.tracks)).toBe(true)
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    }
  })

  it('stops and keeps when the recorder fails', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    void new ClipRecording({ kind: 'video', limits, devices: at.devices }).start().then(answer => { recorded = answer })
    await settle()
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(2000)
    at.recorders[0]!.onerror?.(new Event('error'))
    await settle()
    expect(recorded).toMatchObject({ ok: true, seconds: 2 })
    expect(released(at.tracks)).toBe(true)
  })

  it('does not wait long for a recorder that never says it stopped', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    const recording = new ClipRecording({ kind: 'voice', limits, devices: at.devices })
    void recording.start().then(answer => { recorded = answer })
    await settle()
    at.recorders[0]!.mute = true
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(6000)
    recording.stop()
    await settle()
    expect(recorded).toBeUndefined()
    vi.advanceTimersByTime(3100)
    await settle()
    expect(recorded).toMatchObject({ ok: true, seconds: 6 })
    expect(released(at.tracks)).toBe(true)
  })

  it('says nothing was recorded for a slip of the thumb, and still gives the devices back', async () => {
    const at = rig()
    let recorded: Recorded | undefined
    const recording = new ClipRecording({ kind: 'voice', limits, devices: at.devices })
    void recording.start().then(answer => { recorded = answer })
    await settle()
    vi.advanceTimersByTime(100)
    recording.stop()
    await settle()
    expect(recorded).toEqual({ ok: false, why: 'empty' })
    expect(released(at.tracks)).toBe(true)
  })

  it('leaves the listeners of the page as it found them', async () => {
    const at = rig()
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    const recording = new ClipRecording({ kind: 'voice', limits, devices: at.devices })
    void recording.start()
    await settle()
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(2000)
    recording.stop()
    await settle()
    expect(removed.mock.calls.length).toBe(added.mock.calls.length)
    expect(vi.getTimerCount()).toBe(0)
    added.mockRestore()
    removed.mockRestore()
  })

  it('answers once, and a second start records nothing', async () => {
    const at = rig()
    const recording = new ClipRecording({ kind: 'voice', limits, devices: at.devices })
    void recording.start()
    expect(await recording.start()).toEqual({ ok: false, why: 'stopped' })
    await settle()
    expect(at.asked).toHaveLength(1)
    recording.stop()
  })

  it('takes the type the recorder says over the one that was asked for', async () => {
    const at = rig({ says: 'video/webm;codecs=vp8,opus' })
    let recorded: Recorded | undefined
    const recording = new ClipRecording({ kind: 'video', limits, devices: at.devices })
    void recording.start().then(answer => { recorded = answer })
    await settle()
    at.recorders[0]!.give(800)
    vi.advanceTimersByTime(2000)
    recording.stop()
    await settle()
    expect(recorded).toMatchObject({ ok: true, type: 'video/webm' })
  })
})
