// revolucionstyle.com/decor/scene/pages/clips/clips-record.ts
//
// ONE RECORDING, from the press on Start to the last byte (D-55).
//
//   THE BROWSER ASKS ON START, NEVER BEFORE. Nothing here touches a camera
//   or a microphone until `start()` is called, and nothing calls it but a
//   press. A sheet may be opened, read and closed with no question asked.
//
//   IT STOPS BY ITSELF when its time is up, when it holds as many bytes as a
//   clip may have, when the page is hidden or left, and when the device is
//   taken away (a call, a lid, a cable). However it stops, what was recorded
//   is what is answered: stopping keeps it.
//
//   THE DEVICES ARE ALWAYS GIVEN BACK. Every way out stops every track: a
//   stop, an error, and a permission that arrives after the sheet is gone.
//
// MP4 IS ASKED FOR FIRST AND WEBM LAST: an MP4 plays on every phone, a WebM
// does not play on an iPhone. (The dub recorder asks the other way round for
// a reason of its own; its list is not reused.)
//
// WHERE THE PAGE MAY NOT RECORD is asked of the browser's permissions policy,
// and where the browser cannot answer, of the header the page's own address
// is served with. Never of the site's name.
//
// The browser's parts are handed in (`RecordingDevices`, `RecordingPage`), so
// every rule above is tried in a spec with no camera at all.

import type { ClipLimits } from './clips-limits.js'

/** What is recorded here. A picture is chosen, never recorded. */
export type RecordedKind = 'video' | 'voice'

/** The recorder a browser gives, as far as it is used. */
export interface ClipRecorder {
  readonly state: string
  readonly mimeType?: string
  ondataavailable: ((event: { readonly data: Blob }) => void) | null
  onstop: (() => void) | null
  onerror: ((event: unknown) => void) | null
  onstart?: (() => void) | null
  start(timeslice?: number): void
  stop(): void
}

/** The camera, the microphone and the recorder, as the browser gives them. */
export interface RecordingDevices {
  /** Ask for the devices. This is where the browser asks the person. */
  open(constraints: MediaStreamConstraints): Promise<MediaStream>
  /** Whether a recorder can write this type. */
  writes(type: string): boolean
  recorder(stream: MediaStream, options: MediaRecorderOptions): ClipRecorder
}

/** This browser's devices; null where it cannot record at all. */
export function browserDevices(): RecordingDevices | null {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return null
  return {
    open: constraints => navigator.mediaDevices.getUserMedia(constraints),
    writes: type => { try { return MediaRecorder.isTypeSupported(type) } catch { return false } },
    recorder: (stream, options) => new MediaRecorder(stream, options) as unknown as ClipRecorder,
  }
}

// ── which type ────────────────────────────────────────────────────────

/** What a recording is asked to be written as, best first: MP4 with the codecs every phone plays, any MP4, and WebM last. */
export const RECORDING_TYPES: Readonly<Record<RecordedKind, readonly string[]>> = Object.freeze({
  video: Object.freeze(['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']),
  voice: Object.freeze(['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']),
})

/** The first type this browser can write; '' where it knows none of them, and its own choice stands. */
export const recordingType = (kind: RecordedKind, writes: (type: string) => boolean): string =>
  RECORDING_TYPES[kind].find(type => { try { return writes(type) } catch { return false } }) ?? ''

/** A type as a clip's record says it: no codec list, small letters; '' where it is not one. */
export function plainType(type: string | undefined | null): string {
  const plain = String(type ?? '').split(';')[0]!.trim().toLowerCase()
  return /^(video|audio)\/[a-z0-9.+-]{1,40}$/.test(plain) ? plain : ''
}

// ── may the page record ───────────────────────────────────────────────

type Feature = 'camera' | 'microphone'

/** What is asked about the page a sheet is on. */
export interface RecordingPage {
  readonly devices: RecordingDevices | null
  /** Whether the page is one a browser lets record at all (served safely). */
  readonly secure: boolean
  /** What the browser's permissions policy says of a feature; undefined where it cannot answer. */
  allows(feature: Feature): boolean | undefined
  /** The policy the page's own address is served with; null where there is none, or it cannot be read. */
  header(): Promise<string | null>
}

/**
 * Whether a policy header lets this page use a feature. A feature it does not
 * name is allowed, as the browser's own default has it; `()` and `'none'`
 * allow nobody.
 */
export function policyAllows(header: string, feature: Feature): boolean {
  for (const part of header.split(/[,;]/)) {
    const said = /^\s*([a-z-]+)\s*(?:=\s*(.*)|\s+(.*))?$/i.exec(part)
    if (!said || said[1]!.toLowerCase() !== feature) continue
    const list = (said[2] ?? said[3] ?? '').trim()
    return !(list === '()' || list === '' || /^'none'$/i.test(list))
  }
  return true
}

const HEADER_WAIT_MS = 1500

/** This page, as the browser knows it. */
export function browserPage(): RecordingPage {
  type Policy = { allowsFeature?(feature: string): boolean }
  const policy = (): Policy | undefined =>
    (document as { featurePolicy?: Policy; permissionsPolicy?: Policy }).permissionsPolicy ?? (document as { featurePolicy?: Policy }).featurePolicy
  return {
    devices: browserDevices(),
    secure: typeof isSecureContext === 'undefined' ? true : isSecureContext,
    allows: feature => { try { return policy()?.allowsFeature?.(feature) } catch { return undefined } },
    header: async () => {
      const stop = new AbortController()
      const timer = setTimeout(() => stop.abort(), HEADER_WAIT_MS)
      try {
        // The page's own address, and only its headers.
        const answer = await fetch(location.href.split('#')[0]!, { method: 'HEAD', signal: stop.signal })
        return answer.headers.get('permissions-policy') ?? answer.headers.get('feature-policy')
      } catch { return null } finally { clearTimeout(timer) }
    },
  }
}

/** Whether a recording of this kind may be made on this page. Where nothing says no, the browser is asked on Start. */
export async function mayRecord(kind: RecordedKind, page: RecordingPage = browserPage()): Promise<boolean> {
  if (!page.devices || !page.secure) return false
  const features: Feature[] = kind === 'video' ? ['camera', 'microphone'] : ['microphone']
  const answers = features.map(feature => page.allows(feature))
  if (answers.some(answer => answer === false)) return false
  if (answers.every(answer => answer === true)) return true
  const header = await page.header().catch(() => null)
  return header === null || features.every(feature => policyAllows(header, feature))
}

// ── one recording ─────────────────────────────────────────────────────

/** Why nothing was recorded. The sheet says each in words. */
export type RecordingRefusal =
  /** The person, the browser or the page said no. */
  | 'blocked'
  /** There is no camera or no microphone. */
  | 'missing'
  /** Something else has it. */
  | 'inuse'
  /** It ran, and there is nothing in it. */
  | 'empty'
  /** It was given up before the devices answered. */
  | 'stopped'

export type Recorded =
  | { readonly ok: true; readonly media: Blob; /** '' where the browser did not say. */ readonly type: string; readonly seconds: number }
  | { readonly ok: false; readonly why: RecordingRefusal }

export interface RecordingAsk {
  readonly kind: RecordedKind
  readonly limits: ClipLimits
  readonly devices: RecordingDevices
  /** Which way the camera looks: at what is in front of the person, or at them. */
  readonly facing?: 'environment' | 'user'
  /** The devices are live: what they see, to be shown while it records. */
  live?(stream: MediaStream): void
  /** How long it has run and how long is left, in seconds; several times a second. */
  tick?(run: number, left: number): void
}

const TICK_MS = 250
/** How long a device may be silent before it is taken as gone. */
export const MUTED_MS = 1500
/** How long a recorder is waited for after it was told to stop. */
const STOP_WAIT_MS = 3000
/** Less than this is a slip of the thumb, not a clip. */
const LEAST_SECONDS = 0.3

const refusalOf = (error: unknown): RecordingRefusal => {
  const name = String((error as { name?: unknown } | null)?.name ?? '')
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'missing'
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'inuse'
  return 'blocked'
}

export class ClipRecording {
  readonly #ask: RecordingAsk
  #state: 'idle' | 'asking' | 'recording' | 'ended' = 'idle'
  #stream: MediaStream | null = null
  #recorder: ClipRecorder | null = null
  #chunks: Blob[] = []
  #bytes = 0
  #since = 0
  #ran = 0
  #stopped = false
  #cleanups: (() => void)[] = []
  #done: ((recorded: Recorded) => void) | null = null

  constructor(ask: RecordingAsk) { this.#ask = ask }

  get state(): 'idle' | 'asking' | 'recording' | 'ended' { return this.#state }

  /** Ask for the devices and record. Answers once, when it is over, however it ended. */
  start(): Promise<Recorded> {
    if (this.#state !== 'idle') return Promise.resolve({ ok: false, why: 'stopped' })
    this.#state = 'asking'
    return new Promise<Recorded>(done => {
      this.#done = done
      void this.#open()
    })
  }

  /** Stop, and keep what there is. Safe at any moment, any number of times. */
  stop(): void {
    this.#stopped = true
    if (this.#state !== 'recording') return
    const recorder = this.#recorder
    this.#ran ||= this.#elapsed()
    let waiting = false
    try {
      if (recorder && recorder.state !== 'inactive') { recorder.stop(); waiting = true }
    } catch { /* it is already over */ }
    if (!waiting) { this.#finish(); return }
    // It said so at once: there is nothing left to wait for.
    if (this.#state !== 'recording') return
    // A recorder that never says it stopped is not waited for long.
    const timer = setTimeout(() => this.#finish(), STOP_WAIT_MS)
    this.#cleanups.push(() => clearTimeout(timer))
  }

  #elapsed(): number { return this.#since ? Math.max(0, (Date.now() - this.#since) / 1000) : 0 }

  async #open(): Promise<void> {
    const { kind, limits, devices } = this.#ask
    let stream: MediaStream
    try {
      stream = await devices.open(kind === 'video'
        ? { audio: true, video: { facingMode: { ideal: this.#ask.facing ?? 'environment' }, height: { ideal: limits.height } } }
        : { audio: true })
    } catch (error) {
      this.#end({ ok: false, why: this.#stopped ? 'stopped' : refusalOf(error) })
      return
    }
    this.#stream = stream
    // The answer came after the sheet was put away: the devices go straight back.
    if (this.#stopped) { this.#end({ ok: false, why: 'stopped' }); return }

    const type = recordingType(kind, devices.writes)
    const rates = { audioBitsPerSecond: limits.audioBitsPerSecond, ...(kind === 'video' ? { videoBitsPerSecond: limits.videoBitsPerSecond } : {}) }
    let recorder: ClipRecorder
    try {
      recorder = devices.recorder(stream, type ? { mimeType: type, ...rates } : rates)
    } catch {
      try { recorder = devices.recorder(stream, {}) } catch { this.#end({ ok: false, why: 'empty' }); return }
    }
    this.#recorder = recorder
    recorder.ondataavailable = event => {
      if (!event.data || !event.data.size) return
      this.#chunks.push(event.data)
      this.#bytes += event.data.size
      if (this.#bytes >= limits.stopBytes) this.stop()
    }
    recorder.onstop = () => this.#finish()
    recorder.onerror = () => this.stop()
    recorder.onstart = () => { this.#since = Date.now() }

    const tracks = stream.getTracks()
    for (const track of tracks) {
      let silent: ReturnType<typeof setTimeout> | null = null
      const ended = (): void => this.stop()
      const muted = (): void => { silent ??= setTimeout(() => this.stop(), MUTED_MS) }
      const heard = (): void => { if (silent) clearTimeout(silent); silent = null }
      track.addEventListener('ended', ended)
      track.addEventListener('mute', muted)
      track.addEventListener('unmute', heard)
      this.#cleanups.push(() => {
        heard()
        track.removeEventListener('ended', ended)
        track.removeEventListener('mute', muted)
        track.removeEventListener('unmute', heard)
      })
    }
    const hidden = (): void => { if (document.visibilityState === 'hidden') this.stop() }
    const left = (): void => this.stop()
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', left)
    this.#cleanups.push(() => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', left)
    })

    try { recorder.start(1000) } catch { this.#end({ ok: false, why: 'empty' }); return }
    this.#state = 'recording'
    this.#since = Date.now()
    const most = limits.seconds[kind]
    const tick = setInterval(() => {
      const run = this.#elapsed()
      this.#ask.tick?.(Math.min(run, most), Math.max(0, most - run))
      if (run >= most) this.stop()
    }, TICK_MS)
    this.#cleanups.push(() => clearInterval(tick))
    try { this.#ask.live?.(stream) } catch { /* showing it is not recording it */ }
    this.#ask.tick?.(0, most)
  }

  #finish(): void {
    if (this.#state !== 'recording') return
    const most = this.#ask.limits.seconds[this.#ask.kind]
    const ran = Math.min(most, this.#ran || this.#elapsed())
    const type = plainType(this.#recorder?.mimeType) || plainType(this.#chunks[0]?.type)
    const media = new Blob(this.#chunks, type ? { type } : {})
    if (!media.size || ran < LEAST_SECONDS) { this.#end({ ok: false, why: 'empty' }); return }
    this.#end({ ok: true, media, type, seconds: Math.max(1, Math.round(ran)) })
  }

  #end(recorded: Recorded): void {
    if (this.#state === 'ended') return
    this.#state = 'ended'
    for (const cleanup of this.#cleanups.splice(0)) { try { cleanup() } catch { /* each is its own */ } }
    for (const track of this.#stream?.getTracks() ?? []) { try { track.stop() } catch { /* already given back */ } }
    const recorder = this.#recorder
    if (recorder) { recorder.ondataavailable = null; recorder.onstop = null; recorder.onerror = null; recorder.onstart = null }
    this.#stream = null
    this.#recorder = null
    this.#chunks = []
    const done = this.#done
    this.#done = null
    done?.(recorded)
  }
}
