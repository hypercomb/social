// dub/dub-voice.ts
//
// THE AUDIO API: a sentence's words, spoken in your own voice (jwize,
// 2026-12-02: "use our audio API and be able to update the sounds to our new
// text changes as well or add our own recordings").
//
// A sentence whose words were edited no longer matches the voice the page was
// built with. This asks OpenRouter's speech endpoint to say the new words,
// cloned from a sample of your voice through Seed Audio: the same call
// scripts/presentation/voxtral.cjs makes from the build machine (Voxtral's
// route there has no cloning). What comes back is a take like any recorded
// one: heard first, and kept only when asked.
//
// The call goes from this browser with the participant's own OpenRouter key
// (the one the chat uses), and only when they press for it. It carries no
// referrer and no cookie. The key is read here and nowhere near a pool: this
// file writes nothing (doctrine.spec.ts, a credential is never read in a file
// that persists).

import { llmKeyStore } from '@hypercomb/core'

/** OpenRouter's speech endpoint (voxtral.cjs ENDPOINT). */
export const SPEECH_ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech'
/** Clones from up to three clips of a voice (voxtral.cjs MODELS.seed). */
export const CLONE_MODEL = 'bytedance-seed/seed-audio-1-0'
/** Whose key pays for the call: the chat's OpenRouter key. */
export const SPEECH_KEY_OWNER = 'openrouter'
/** At most three clips, each at most this long. */
export const SAMPLE_CLIPS = 3
export const SAMPLE_SECONDS = 30
/** The clip format the endpoint is sent: mono 16-bit WAV at the tour's rate. */
const SAMPLE_RATE = 24000

/** A rule the presentation's voice reads by: where `match` is written, `say`
 *  is spoken (scripts/presentation/pronunciations.json; each page carries the
 *  rules that change what is said, so the caption keeps the real spelling). */
export type SayRule = readonly [match: string, say: string]

const PAUSE = /\[pause(?::\d+)?\]/g

/** Rules read back from a page, dropping anything that is not one. */
export const asSayRules = (value: unknown): SayRule[] =>
  (Array.isArray(value) ? value : [])
    .filter((rule): rule is [string, string] => Array.isArray(rule) && typeof rule[0] === 'string' && !!rule[0] && typeof rule[1] === 'string')
    .map(([match, say]) => [match, say] as const)

/** The words as the voice is to say them: the rules applied, a pause marker dropped. */
export const spokenOf = (text: string, rules: readonly SayRule[] = []): string =>
  rules.reduce((said, [match, say]) => said.split(match).join(say), String(text ?? ''))
    .replace(PAUSE, ' ').replace(/\s+/g, ' ').trim()

/** What the endpoint is sent: the words, mp3 back, and the clips to clone from. */
export const speechBody = (text: string, clips: readonly string[], model = CLONE_MODEL) => ({
  model,
  input: text,
  response_format: 'mp3',
  input_references: clips.slice(0, SAMPLE_CLIPS).map(data => ({
    type: 'input_audio', input_audio: { data: `data:audio/wav;base64,${data}`, format: 'wav' },
  })),
})

export type SpeakResult = { readonly ok: true; readonly take: Blob } | { readonly ok: false; readonly error: string }

/** A voicing, or why it could not be asked for: no key, or no voice to clone. */
export type VoiceOutcome = SpeakResult | { readonly ok: false; readonly error: string; readonly missing: 'key' | 'sample' }

/** What voicing every changed sentence came to. */
export type VoicedAll = { readonly voiced: number; readonly of: number; readonly error?: string; readonly missing?: 'key' | 'sample' }

type Fetcher = (url: string, init: RequestInit) => Promise<Response>

/** How long a voice is waited for: a stalled request ends, and the editor's
 *  Done, waiting for it, goes. */
export const SPEECH_TIMEOUT_MS = 120_000

/** Ask the endpoint to say `text` in the voice of `clips` (base64 WAV). */
export const speak = async (text: string, clips: readonly string[], key: string, fetcher: Fetcher = (url, init) => fetch(url, init)): Promise<SpeakResult> => {
  if (!text.trim()) return { ok: false, error: 'there are no words to say' }
  if (!key) return { ok: false, error: 'no OpenRouter key' }
  if (!clips.length) return { ok: false, error: 'no sample of the voice' }
  let response: Response
  try {
    response = await fetcher(SPEECH_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(speechBody(text, clips)),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      ...(typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS) } : {}),
    })
  } catch (error) {
    return { ok: false, error: `OpenRouter did not answer (${error instanceof Error ? error.message : String(error)})` }
  }
  if (!response.ok) {
    const said = await response.text().catch(() => '')
    let message = said
    try { message = (JSON.parse(said) as { error?: { message?: string } }).error?.message || said } catch { /* plain text */ }
    return { ok: false, error: `OpenRouter ${response.status}: ${message.slice(0, 300) || response.statusText}` }
  }
  let bytes: ArrayBuffer
  try { bytes = await response.arrayBuffer() } catch (error) {
    return { ok: false, error: `OpenRouter did not finish (${error instanceof Error ? error.message : String(error)})` }
  }
  if (!bytes.byteLength) return { ok: false, error: 'OpenRouter answered with no sound' }
  const type = response.headers.get('content-type') ?? ''
  return { ok: true, take: new Blob([bytes], { type: type.startsWith('audio/') ? type : 'audio/mpeg' }) }
}

/** Whether the participant has an OpenRouter key to pay for a voicing. */
export const hasSpeechKey = (): boolean => llmKeyStore.has(SPEECH_KEY_OWNER)

/** Say `text` in the voice of `clips`, with the participant's own key. */
export const speakWithOwnKey = (text: string, clips: readonly string[]): Promise<SpeakResult> =>
  speak(text, clips, llmKeyStore.get(SPEECH_KEY_OWNER))

// ── a clip as the endpoint takes it ─────────────────────────────────────────

/** Mono 16-bit PCM WAV bytes of `pcm` at `rate`. */
export const wavBytes = (pcm: Float32Array, rate: number): Uint8Array => {
  const bytes = new Uint8Array(44 + pcm.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (at: number, word: string): void => { for (let i = 0; i < word.length; i++) bytes[at + i] = word.charCodeAt(i) }
  text(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVE')
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) {
    const sample = Math.max(-1, Math.min(1, pcm[i]!))
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
  }
  return bytes
}

const base64 = (bytes: Uint8Array): string => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

/** A recording as a clip the endpoint takes: decoded, mixed to mono at the
 *  tour's rate, at most SAMPLE_SECONDS long, as base64 WAV. Null when the
 *  browser cannot decode it. */
export const wavClip = async (recording: Blob): Promise<string | null> => {
  const Offline = (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext
  if (!Offline) return null
  try {
    // Decoding in a context at the tour's rate resamples on the way in.
    const decoded = await new Offline(1, 1, SAMPLE_RATE).decodeAudioData(await recording.arrayBuffer())
    const length = Math.min(decoded.length, SAMPLE_SECONDS * decoded.sampleRate)
    if (!length) return null
    const pcm = new Float32Array(length)
    for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
      const data = decoded.getChannelData(channel)
      for (let i = 0; i < length; i++) pcm[i] = (pcm[i] ?? 0) + (data[i] ?? 0) / decoded.numberOfChannels
    }
    return base64(wavBytes(pcm, decoded.sampleRate))
  } catch { return null }
}

/** How long a recording plays, in seconds (0 when the browser cannot tell). */
export const secondsOf = (recording: Blob): Promise<number> => new Promise(done => {
  if (typeof Audio === 'undefined') { done(0); return }
  const url = URL.createObjectURL(recording)
  const audio = new Audio()
  const finish = (seconds: number): void => { URL.revokeObjectURL(url); audio.removeAttribute('src'); done(Number.isFinite(seconds) && seconds > 0 ? seconds : 0) }
  audio.preload = 'metadata'
  audio.onloadedmetadata = () => finish(audio.duration)
  audio.onerror = () => finish(0)
  setTimeout(() => finish(audio.duration), 4000)
  audio.src = url
})
