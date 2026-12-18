// @vitest-environment jsdom
//
// MANAGE IS OBVIOUS, AND IT NEVER THROWS WORK AWAY (jwize, 2026-12-08: "make
// it incredibly user friendly and obvious how to use when you're in manage
// mode"). The editor is driven here as a participant drives it: what is shown
// in each state, the one way out, the question a take not kept asks, Escape a
// level at a time, and the page moving under it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./dub-voice.js', async original => ({ ...(await original<typeof import('./dub-voice.js')>()), secondsOf: async () => 12 }))

import { closeDubRecorder, leaveDubRecorder, openDubRecorder, type DubRecorderAsk, type SoundNow } from './dub-recorder.js'
import type { VoiceOutcome } from './dub-voice.js'

const fill = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => name in params ? String(params[name]) : whole) : text

const KEY = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)

type Calls = { keep: unknown[][]; step: number[]; done: number; reword: string[] }

const makeAsk = (over: Partial<DubRecorderAsk> = {}, calls: Calls, sound: SoundNow = { sound: 'page', seconds: 0, stale: false }): DubRecorderAsk => ({
  key: KEY,
  say: 'Accessible means this is for everyone.',
  original: 'Accessible means this is for everyone.',
  at: 2,
  of: 9,
  kept: '',
  current: () => '',
  sound: () => sound,
  above: null,
  step: delta => { calls.step.push(delta) },
  done: () => { calls.done++ },
  canVoice: () => true,
  t: (_key, fallback, params) => fill(fallback, params),
  keep: async (...args) => { calls.keep.push(args); return true },
  reword: async text => { calls.reword.push(text); return true },
  originalVoice: async () => true,
  voice: async () => ({ ok: false, error: 'not here' }),
  setSample: async () => true,
  unvoiced: async () => 0,
  ...over,
})

const strip = (): HTMLElement => document.querySelector('.hc-dub') as HTMLElement
const shown = (): string[] => [...strip().querySelectorAll('button')]
  .filter(button => !button.closest('[hidden]'))
  .map(button => button.getAttribute('aria-label') || button.textContent || '')
const lead = (): HTMLButtonElement => strip().querySelector('.hc-dub-lead') as HTMLButtonElement
const byText = (text: string): HTMLButtonElement => {
  const found = [...strip().querySelectorAll('button')].find(button => !button.closest('[hidden]') && button.textContent === text)
  if (!found) throw new Error(`no "${text}" in ${JSON.stringify(shown())}`)
  return found as HTMLButtonElement
}
const status = (): string => strip().querySelector('.hc-dub-state')?.textContent ?? ''
const where = (): string => strip().querySelector('.hc-dub-where')?.textContent ?? ''
const textBox = (): HTMLTextAreaElement => strip().querySelector('textarea') as HTMLTextAreaElement
const soundLine = (): string => (strip().querySelector('.hc-dub-sound') as HTMLElement).textContent ?? ''
const press = (key: string, target: Element = lead()): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve() }

/** A take in hand, the way a participant adds one: a file of their own. */
const addTake = async (): Promise<void> => {
  const picker = strip().querySelector('input[type=file]') as HTMLInputElement
  Object.defineProperty(picker, 'files', { value: [new File([new Uint8Array(8)], 'mine.webm', { type: 'audio/webm' })], configurable: true })
  picker.dispatchEvent(new Event('change'))
  await settle()
}

let calls: Calls
beforeEach(() => {
  calls = { keep: [], step: [], done: 0, reword: [] }
  URL.createObjectURL = () => 'blob:take'
  URL.revokeObjectURL = () => undefined
  window.HTMLMediaElement.prototype.play = function () { return Promise.resolve() }
  window.HTMLMediaElement.prototype.pause = function () { /* nothing plays here */ }
})
afterEach(() => {
  closeDubRecorder()
  document.body.replaceChildren()
  delete (navigator as { mediaDevices?: unknown }).mediaDevices
  delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder
  delete (globalThis as { SpeechRecognition?: unknown }).SpeechRecognition
})

describe('the Manage editor says what it is', () => {
  it('opens on where you are, the words, what plays now, one next thing to do, and the way out', () => {
    openDubRecorder(makeAsk({}, calls))
    expect(strip().hasAttribute('data-escape-local')).toBe(true)
    expect(strip().querySelector('.hc-dub-where')?.textContent).toBe('Sentence 3 of 9')
    expect(soundLine()).toContain('Now plays')
    expect(soundLine()).toContain('The page\'s voice')
    // No microphone in this browser: the next thing is a recording of your own.
    expect(lead().textContent).toBe('Add a recording')
    expect(shown()).toEqual(['Previous sentence', 'Next sentence', 'Done', 'Edit words', 'Add a recording', 'Voice it with AI'])
    // Nothing is ever shown greyed out.
    expect(strip().querySelectorAll('button:disabled')).toHaveLength(0)
  })

  it('records when it can, and hides what cannot be done here', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({}) }, configurable: true })
    ;(globalThis as { MediaRecorder?: unknown }).MediaRecorder = class {}
    openDubRecorder(makeAsk({ canVoice: () => false }, calls))
    expect(lead().textContent).toBe('Record')
    expect(shown()).toEqual(['Previous sentence', 'Next sentence', 'Done', 'Edit words', 'Record', 'Add a recording'])
  })

  it('says when the sound is older than the words, and what a kept take is', () => {
    openDubRecorder(makeAsk({ kept: 'blob:kept' }, calls, { sound: 'yours', seconds: 4.2, stale: true }))
    expect(soundLine()).toContain('Your recording · 4.2 s')
    expect(soundLine()).toContain('says the earlier words')
    // Stale: the next thing is a new voice, never the next sentence.
    expect(lead().textContent).toBe('Add a recording')
    expect(shown()).toContain('Use the page\'s voice')
    expect(shown()).toContain('Play')
  })

  it('a sentence with a fresh take of yours moves you on', () => {
    openDubRecorder(makeAsk({ kept: 'blob:kept' }, calls, { sound: 'ai', seconds: 3, stale: false }))
    expect(soundLine()).toContain('AI, in your voice · 3.0 s')
    expect(lead().textContent).toBe('Next sentence')
    lead().click()
    expect(calls.step).toEqual([1])
  })

  it('on the last sentence the next thing is Done', () => {
    openDubRecorder(makeAsk({ at: 8, kept: 'blob:kept' }, calls, { sound: 'yours', seconds: 3, stale: false }))
    expect(lead().textContent).toBe('Done')
    expect(strip().querySelector('[data-role=next]')?.classList.contains('end')).toBe(true)
    lead().click()
    expect(calls.done).toBe(1)
  })
})

describe('a take in hand is never thrown away by accident', () => {
  it('a take in hand is kept and the editor moves on in one press', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    expect(soundLine()).toContain('New take')
    expect(soundLine()).toContain('mine.webm · 12.0 s')
    expect(soundLine()).toContain('not kept yet')
    expect(lead().textContent).toBe('Keep and next')
    // Twelve seconds of your own voice may become the voice the AI speaks in.
    expect(shown()).toEqual(expect.arrayContaining(['Play', 'Throw away', 'Use as my voice sample']))
    lead().click()
    await settle()
    expect(calls.keep).toHaveLength(1)
    expect(calls.step).toEqual([1])
  })

  it('Done holds a take not kept: it asks, Escape stays, and only Throw away discards', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    byText('Done').click()
    expect(calls.done).toBe(0)
    expect(status()).toBe('This take is not kept yet.')
    expect(lead().textContent).toBe('Keep this take')
    // Escape takes the question away; the take is still in hand.
    press('Escape')
    expect(status()).toBe('')
    expect(soundLine()).toContain('not kept yet')
    // A second Escape at a take in hand asks again — it never discards.
    press('Escape')
    expect(status()).toBe('This take is not kept yet.')
    byText('Throw away').click()
    expect(calls.done).toBe(1)
    expect(calls.keep).toHaveLength(0)
  })

  it('Keep answers the question and then leaves', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    byText('Done').click()
    lead().click()
    await settle()
    expect(calls.keep).toHaveLength(1)
    expect(calls.done).toBe(1)
  })

  it('turning Manage off from the page asks the open editor first', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    let left = 0
    expect(leaveDubRecorder(() => { left++ })).toBe(false)
    expect(status()).toBe('This take is not kept yet.')
    lead().click()
    await settle()
    expect(left).toBe(1)
    // Nothing in hand now: it leaves at once.
    expect(leaveDubRecorder(() => undefined)).toBe(true)
    expect(document.querySelector('.hc-dub')).toBeNull()
  })

  it('another sentence pressed while a take is in hand is asked about, and staying puts the page back', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    openDubRecorder(makeAsk({ key: OTHER, at: 5 }, calls))
    expect(status()).toBe('This take is not kept yet.')
    expect(strip().querySelector('.hc-dub-where')?.textContent).toBe('Sentence 3 of 9')
    press('Escape')
    expect(calls.step).toEqual([0])
    // Throw away goes on to the sentence asked for.
    openDubRecorder(makeAsk({ key: OTHER, at: 5 }, calls))
    byText('Throw away').click()
    expect(strip().querySelector('.hc-dub-where')?.textContent).toBe('Sentence 6 of 9')
  })

  it('the page\'s own arrows are followed: at once at rest, by asking with a take in hand', async () => {
    openDubRecorder(makeAsk({}, calls))
    openDubRecorder(makeAsk({ key: OTHER, at: 3, follow: true }, calls))
    expect(where()).toBe('Sentence 4 of 9')
    await addTake()
    openDubRecorder(makeAsk({ key: KEY, at: 4, follow: true }, calls))
    expect(where()).toBe('Sentence 4 of 9')
    expect(status()).toBe('This take is not kept yet.')
    // Cancel stays with the take, and the page comes back to the sentence the editor holds.
    byText('Cancel').click()
    expect(calls.step).toEqual([0])
    expect(status()).toBe('')
    expect(soundLine()).toContain('not kept yet')
  })

  it('Done asked for is never turned into a move by a press on another sentence', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    let left = 0
    expect(leaveDubRecorder(() => { left++ })).toBe(false)
    // An older page presses the sentence on screen right after its Done.
    openDubRecorder(makeAsk({ key: OTHER, at: 5 }, calls))
    expect(calls.step).toEqual([0])
    expect(where()).toBe('Sentence 3 of 9')
    byText('Throw away').click()
    expect(left).toBe(1)
    expect(where()).toBe('Sentence 3 of 9')
  })

  it('Done during a save waits for it, then leaves', async () => {
    let finish: (ok: boolean) => void = () => undefined
    openDubRecorder(makeAsk({ keep: () => new Promise<boolean>(resolve => { finish = resolve }) }, calls))
    await addTake()
    lead().click()
    // Nothing being kept can be thrown away meanwhile.
    expect(shown()).not.toContain('Throw away')
    byText('Done').click()
    expect(status()).not.toBe('This take is not kept yet.')
    finish(true)
    await settle()
    expect(calls.step).toEqual([1])
    expect(calls.done).toBe(1)
  })

  it('the sentence already open is asked for again without a change', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    openDubRecorder(makeAsk({}, calls))
    expect(status()).toBe('')
    expect(soundLine()).toContain('not kept yet')
  })
})

describe('the words', () => {
  it('pressing the words edits them; unsaved words are asked about too', async () => {
    openDubRecorder(makeAsk({}, calls))
    ;(strip().querySelector('.hc-dub-words') as HTMLElement).click()
    const edit = strip().querySelector('textarea') as HTMLTextAreaElement
    expect(edit.hidden).toBe(false)
    expect(lead().textContent).toBe('Save the words')
    // The way out stays; the arrows wait until the words are saved or put down.
    expect(shown()).toEqual(['Done', 'Save the words', 'Cancel'])
    edit.value = 'Accessible means this is for all of us.'
    edit.dispatchEvent(new Event('input'))
    expect(shown()).toContain('Use the page\'s words')
    byText('Done').click()
    expect(status()).toBe('Your new words are not saved yet.')
    lead().click()
    await settle()
    expect(calls.reword).toEqual(['Accessible means this is for all of us.'])
    expect(calls.done).toBe(1)
  })

  it('Cancel puts unchanged words away; new words are thrown away by name', () => {
    openDubRecorder(makeAsk({}, calls))
    byText('Edit words').click()
    expect(textBox().getAttribute('aria-label')).toBe('The words of sentence 3')
    expect(shown()).toContain('Cancel')
    textBox().value = 'New words.'
    textBox().dispatchEvent(new Event('input'))
    expect(shown()).not.toContain('Cancel')
    byText('Throw away').click()
    expect(textBox().hidden).toBe(true)
    expect(calls.reword).toEqual([])
  })

  it('dictation stops when the editor moves to another sentence, and its late words go nowhere', async () => {
    type Fake = { aborted: boolean; onresult: ((event: unknown) => void) | null; onend: (() => void) | null }
    const heard: Fake[] = []
    ;(globalThis as { SpeechRecognition?: unknown }).SpeechRecognition = class {
      continuous = false; interimResults = false; lang = ''; aborted = false
      onresult: ((event: unknown) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      onend: (() => void) | null = null
      constructor() { heard.push(this) }
      start(): void { /* listening */ }
      stop(): void { queueMicrotask(() => this.onend?.()) }
      abort(): void { this.aborted = true; queueMicrotask(() => this.onend?.()) }
    }
    openDubRecorder(makeAsk({}, calls))
    byText('Edit words').click()
    byText('Dictate').click()
    expect(lead().textContent).toBe('Stop dictating')
    openDubRecorder(makeAsk({ key: OTHER, at: 5 }, calls))
    expect(where()).toBe('Sentence 6 of 9')
    expect(heard[0]!.aborted).toBe(true)
    await settle()
    expect(shown()).toContain('Done')
    heard[0]!.onresult?.({ results: [Object.assign([{ transcript: 'old words' }], { isFinal: true })] })
    byText('Edit words').click()
    expect(textBox().value).toBe('Accessible means this is for everyone.')
  })

  it('Escape at rest is Done', () => {
    openDubRecorder(makeAsk({}, calls))
    press('Escape')
    expect(calls.done).toBe(1)
  })

  it('the arrows step sentences at rest', () => {
    openDubRecorder(makeAsk({}, calls))
    press('ArrowRight')
    press('ArrowLeft')
    expect(calls.step).toEqual([1, -1])
  })
})

describe('the microphone, the AI, and the page around the editor', () => {
  type Track = { stopped: boolean; stop: () => void }
  const tracks: Track[] = []
  const streamOf = (): { getTracks: () => Track[] } => {
    const track: Track = { stopped: false, stop() { this.stopped = true } }
    tracks.push(track)
    return { getTracks: () => [track] }
  }
  let asked: Array<(stream: unknown) => void> = []
  let made = 0
  beforeEach(() => {
    tracks.length = 0
    asked = []
    made = 0
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: () => new Promise(resolve => { asked.push(resolve) }) }, configurable: true })
    ;(globalThis as { MediaRecorder?: unknown }).MediaRecorder = class {
      static isTypeSupported(): boolean { return true }
      state = 'inactive'
      mimeType = 'audio/webm'
      ondataavailable: ((event: unknown) => void) | null = null
      onstop: (() => void) | null = null
      constructor() { made++ }
      start(): void { this.state = 'recording' }
      stop(): void { this.state = 'inactive'; this.onstop?.() }
    }
  })

  it('Record pressed twice while the microphone is asked for records once', async () => {
    openDubRecorder(makeAsk({}, calls))
    expect(lead().textContent).toBe('Record')
    lead().click()
    lead().click()
    expect(asked).toHaveLength(1)
    asked[0]!(streamOf())
    await settle()
    expect(made).toBe(1)
    expect(lead().textContent).toBe('Stop')
  })

  it('a microphone that arrives after the question was asked is given back, and the take stays', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    byText('Record again').click()
    byText('Done').click()
    expect(status()).toBe('This take is not kept yet.')
    asked[0]!(streamOf())
    await settle()
    expect(tracks[0]!.stopped).toBe(true)
    expect(made).toBe(0)
    expect(soundLine()).toContain('not kept yet')
    lead().click()
    await settle()
    expect(calls.keep).toHaveLength(1)
    expect(calls.done).toBe(1)
  })

  it('Escape while one voice is made finishes it; Done twice leaves at once', async () => {
    openDubRecorder(makeAsk({ voice: () => new Promise<VoiceOutcome>(() => undefined) }, calls))
    byText('Voice it with AI').click()
    press('Escape', byText('Done'))
    expect(status()).toBe('Finishing the voice it is making…')
    expect(calls.done).toBe(0)
    byText('Done').click()
    expect(calls.done).toBe(0)
    byText('Done').click()
    expect(calls.done).toBe(1)
  })

  it('a move made while a voice is made, then Done, then Cancel: the page comes back', async () => {
    let answer: (outcome: VoiceOutcome) => void = () => undefined
    openDubRecorder(makeAsk({ voice: () => new Promise<VoiceOutcome>(resolve => { answer = resolve }) }, calls))
    byText('Voice it with AI').click()
    openDubRecorder(makeAsk({ key: OTHER, at: 5 }, calls))
    byText('Done').click()
    answer({ ok: true, take: new Blob([new Uint8Array(4)], { type: 'audio/wav' }) } as VoiceOutcome)
    await settle()
    expect(status()).toBe('This take is not kept yet.')
    byText('Cancel').click()
    expect(calls.step).toEqual([0])
    expect(where()).toBe('Sentence 3 of 9')
    expect(calls.done).toBe(0)
  })

  it('a take heard while the browser asks for the microphone stops when recording starts', async () => {
    const paused: string[] = []
    window.HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement) { paused.push(this.src) }
    openDubRecorder(makeAsk({ kept: 'blob:kept' }, calls, { sound: 'yours', seconds: 3, stale: true }))
    byText('Record').click()
    byText('Play').click()
    asked[0]!(streamOf())
    await settle()
    expect(lead().textContent).toBe('Stop')
    expect(paused).toContain('blob:kept')
  })

  it('a bank that reads again while a take is in hand: Play after Throw away plays what plays now', async () => {
    let now = 'blob:A'
    const played: string[] = []
    window.HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { played.push(this.src); return Promise.resolve() }
    delete (navigator as { mediaDevices?: unknown }).mediaDevices
    openDubRecorder(makeAsk({ kept: 'blob:A', current: () => now }, calls, { sound: 'yours', seconds: 3, stale: true }))
    await addTake()
    now = 'blob:B'
    window.dispatchEvent(new CustomEvent('hc-dubs-changed'))
    byText('Throw away').click()
    byText('Play').click()
    expect(played.at(-1)).toBe('blob:B')
  })

  it('a microphone that arrives after the editor closed is given back at once', async () => {
    openDubRecorder(makeAsk({}, calls))
    lead().click()
    closeDubRecorder()
    asked[0]!(streamOf())
    await settle()
    expect(tracks[0]!.stopped).toBe(true)
    expect(made).toBe(0)
  })

  it('while a voice is made the focus stays in the strip, and Done finishes it, then asks', async () => {
    let answer: (outcome: VoiceOutcome) => void = () => undefined
    openDubRecorder(makeAsk({ voice: () => new Promise<VoiceOutcome>(resolve => { answer = resolve }) }, calls))
    const voiceIt = byText('Voice it with AI')
    voiceIt.focus()
    voiceIt.click()
    expect(status()).toBe('Voicing with AI…')
    const focused = document.activeElement as HTMLElement
    expect(strip().contains(focused) && !focused.hidden && !focused.closest('[hidden]')).toBe(true)
    byText('Done').click()
    expect(status()).toBe('Finishing the voice it is making…')
    answer({ ok: true, take: new Blob([new Uint8Array(4)], { type: 'audio/wav' }) } as VoiceOutcome)
    await settle()
    expect(status()).toBe('This take is not kept yet.')
    expect(calls.done).toBe(0)
  })

  it('with no microphone, Add a recording stays offered once the sentence has a voice of yours', () => {
    delete (navigator as { mediaDevices?: unknown }).mediaDevices
    openDubRecorder(makeAsk({ kept: 'blob:kept' }, calls, { sound: 'yours', seconds: 3, stale: false }))
    expect(lead().textContent).toBe('Next sentence')
    expect(shown()).toContain('Add a recording')
  })

  it('a sentence built with no voice: its take is removed, and nothing of it is stale', () => {
    openDubRecorder(makeAsk({ kept: 'blob:kept', voiced: false }, calls, { sound: 'yours', seconds: 3, stale: false }))
    expect(shown()).toContain('Remove this take')
    expect(shown()).not.toContain('Use the page\'s voice')
    closeDubRecorder()
    openDubRecorder(makeAsk({ voiced: false }, calls, { sound: 'none', seconds: 0, stale: true }))
    expect(soundLine()).toContain('No voice yet')
    expect(soundLine()).not.toContain('says the earlier words')
  })

  it('the page is told which sentence the editor holds, and Done gives the focus back to its switch', () => {
    const scene = document.createElement('div')
    const manage = document.createElement('button')
    manage.className = 'ib manage'
    scene.append(manage)
    document.body.append(scene)
    const told: number[] = []
    scene.addEventListener('hc-dub-open', event => { told.push((event as CustomEvent<{ at: number }>).detail.at) })
    openDubRecorder(makeAsk({ above: scene, done: () => { calls.done++; closeDubRecorder() } }, calls))
    const done = byText('Done')
    done.focus()
    done.click()
    expect(told).toEqual([2, -1])
    expect(document.activeElement).toBe(manage)
  })
})

describe('the answer to the question, and a page that comes back', () => {
  it('a page that comes back to the sentence withdraws the move it asked for', async () => {
    openDubRecorder(makeAsk({}, calls))
    await addTake()
    openDubRecorder(makeAsk({ key: OTHER, at: 3, follow: true }, calls))
    expect(status()).toBe('This take is not kept yet.')
    // The page's ‹: back on the sentence the editor holds.
    openDubRecorder(makeAsk({ follow: true }, calls))
    expect(status()).toBe('')
    lead().click()
    await settle()
    expect(calls.keep).toHaveLength(1)
    expect(where()).toBe('Sentence 3 of 9')
  })

  it('Done pressed while the question\'s Keep saves is the way out that goes', async () => {
    let finish: (ok: boolean) => void = () => undefined
    openDubRecorder(makeAsk({ keep: () => new Promise<boolean>(resolve => { finish = resolve }) }, calls))
    await addTake()
    openDubRecorder(makeAsk({ key: OTHER, at: 3, follow: true }, calls))
    lead().click()
    // Saving: Cancel waits for it, Done is taken.
    expect(shown()).not.toContain('Cancel')
    press('Escape')
    byText('Done').click()
    finish(true)
    await settle()
    expect(calls.done).toBe(1)
    expect(where()).toBe('Sentence 3 of 9')
  })
})
