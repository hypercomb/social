// revolucionstyle.com/decor/scene/pages/clips/clips-take.spec.ts
//
// The sheet a clip is made on. What is held here: opening it asks the
// browser for nothing, Start does; stopping keeps it, and so do Back and
// putting the sheet away; "Kept." is said only when the entry names the
// clip; "Record it again" replaces only when the new one is stopped; the
// devices are always given back; a chosen file is cleaned first, refused
// where it cannot be, and its name is never read; and where the page may
// not record, only "Choose from this device" is offered. A picture is a clip
// like the others: chosen at once, drawn again, kept, named and let go.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OWN_WORDS from './words/words.json'
import { released, rig, type Rig } from './clips-devices.selftest.js'
import { clipBytes } from './clips-clean.js'
import { TOLD_ALL, box, holds, movie, mp3, recordedWebm, wav } from './clips-media.selftest.js'
import { CLIPS_CSS, CLIP_CLASS, TAKE_CLASS } from './clips-sheet.js'
import { ClipsShown, type ShownClip } from './clips-shown.js'
import { openClipTake, type ClipTake, type ClipTakeAsk, type ClipTakeKept, type ClipTaken } from './clips-take.js'
import type { RecordingPage } from './clips-record.js'
import type { ClipKind, ClipPictureRules } from './clips-limits.js'
import type { ClipPictureDrawn } from './clips-picture.js'
import { clipWord } from './clips-words.js'
import type { ShownAsk } from './clips-shown.js'
import type { ClipRecord } from '../../../../journal/clips/clip-record.js'
import type { clipMedia, clipMediaRead, clipStill, holdClip, keepClip, readClip } from '../../../../journal/clips/clip-store.js'

interface Desk {
  take: ClipTake
  into: HTMLElement
  at: Rig
  /** What was kept, in order: what was said of it and its media. */
  keeps: { clip: ClipTaken; media: Blob }[]
  /** What the entry was asked to name: `[sig, replaced]`. */
  names: [string, string | undefined][]
  offs: string[]
  /** What the sheet said can no longer be put back, a telling at a time. */
  gone: string[][]
  away: number
}

interface DeskAsk extends Partial<Omit<ClipTakeAsk, 'into' | 'page'>> {
  /** What the page says of recording: true, false, or a header it was served with. */
  may?: boolean | string
  waits?: boolean
  says?: string
}

function desk(kind: ClipKind, ask: DeskAsk = {}): Desk {
  const { may = true, waits, says, ...over } = ask
  const at = rig({ ...(waits ? { waits } : {}), ...(says ? { says } : {}) })
  const into = document.createElement('div')
  document.body.appendChild(into)
  const page: RecordingPage = {
    devices: at.devices,
    secure: true,
    allows: () => (typeof may === 'boolean' ? may : undefined),
    header: async () => (typeof may === 'string' ? may : null),
  }
  const records = new Map<string, ShownClip>()
  const made: Desk = { take: undefined as unknown as ClipTake, into, at, keeps: [], names: [], offs: [], gone: [], away: 0 }
  made.take = openClipTake({
    into, kind, called: 'Final third', stays: 'hive', page,
    keep: async (clip, media) => {
      made.keeps.push({ clip, media })
      const sig = `kept-${made.keeps.length}`
      records.set(sig, { type: clip.type, ...(clip.seconds !== undefined ? { seconds: clip.seconds } : {}), bytes: media.size, media: `media-${made.keeps.length}` })
      return sig
    },
    read: async sig => records.get(sig) ?? null,
    media: async () => null,
    kept: async (sig, replaced) => { made.names.push([sig, replaced]); return true },
    off: sig => { made.offs.push(sig) },
    gone: sigs => { made.gone.push([...sigs]) },
    away: () => { made.away++ },
    ...over,
  })
  return made
}

const root = (at: Desk): HTMLElement => at.into.querySelector<HTMLElement>(`.${TAKE_CLASS}`)!
const stage = (at: Desk): string => root(at)?.dataset['stage'] ?? ''
const said = (at: Desk): string => root(at).querySelector(`.${TAKE_CLASS}-say`)?.firstChild?.textContent ?? ''
const ways = (at: Desk): string[] => [...root(at).querySelectorAll<HTMLElement>(`.${TAKE_CLASS}-way`)].filter(way => !way.hidden).map(way => way.textContent ?? '')
const notes = (at: Desk): string[] => [...root(at).querySelectorAll(`.${TAKE_CLASS}-notes p`)].map(note => note.textContent ?? '')
const ring = (at: Desk): HTMLButtonElement => root(at).querySelector<HTMLButtonElement>(`.${TAKE_CLASS}-ring`)!
const pressWay = (at: Desk, word: string): void => {
  const way = [...root(at).querySelectorAll<HTMLElement>(`.${TAKE_CLASS}-way,.${TAKE_CLASS}-undo,.${TAKE_CLASS}-done`)].find(one => !one.hidden && one.textContent === word)
  if (!way) throw new Error(`nothing to press called "${word}": ${ways(at).join(' | ')}`)
  way.click()
}
/** A file as a phone hands one over, and what it is drawn again as: never the same bytes. */
const photo = (): Blob => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6])], { type: 'image/jpeg' })
interface Easel {
  /** What was handed to be drawn, with the rules it was handed with. */
  asked: { file: Blob; rules: ClipPictureRules }[]
  media: Blob
  still: Blob
  draws(file: Blob, rules: ClipPictureRules): Promise<ClipPictureDrawn>
}
function easel(answer?: ClipPictureDrawn): Easel {
  const made: Easel = {
    asked: [],
    media: new Blob([new Uint8Array(40)], { type: 'image/webp' }),
    still: new Blob([new Uint8Array(12)], { type: 'image/webp' }),
    draws: async (file, rules) => {
      made.asked.push({ file, rules })
      return answer ?? { ok: true, media: made.media, type: 'image/webp', still: made.still }
    },
  }
  return made
}
const settle = async (): Promise<void> => { for (let at = 0; at < 8; at++) await Promise.resolve() }
/** Only the clock is not real: a file is read and hashed as it is anywhere. */
const run = (seconds: number): void => { vi.setSystemTime(Date.now() + seconds * 1000) }
const choose = (at: Desk, file: Blob): void => {
  const input = root(at).querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  input.dispatchEvent(new Event('change'))
}

/** Record for some seconds, and press Stop. */
async function record(at: Desk, seconds: number, again = false): Promise<void> {
  pressWay(at, again ? 'Record it again' : at.into.querySelector(`[data-kind="video"]`) ? 'Film it now' : 'Record it now')
  ring(at).click()
  await vi.waitFor(() => expect(stage(at)).toBe('recording'))
  const recorder = at.at.recorders[at.at.recorders.length - 1]!
  recorder.give(900)
  run(seconds)
  ring(at).click()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

describe('what holds and reads a clip is handed in', () => {
  it('the journal\'s own keeping and reading fit as they are (the compiler checks this one)', () => {
    type Take = ClipTakeAsk<ClipRecord>
    type Shown = ShownAsk<ClipRecord>
    const fits = <Wanted>(_given: Wanted): void => {}
    const given = <Given>(): Given => undefined as unknown as Given
    fits<Take['keep']>(given<typeof keepClip>())
    fits<Take['keep']>(given<typeof holdClip>())
    fits<Take['read']>(given<typeof readClip>())
    fits<Take['media']>(given<typeof clipMedia>())
    fits<Take['media']>(given<typeof clipMediaRead>())
    fits<NonNullable<Take['still']>>(given<typeof clipStill>())
    fits<Shown['read']>(given<typeof readClip>())
    fits<Shown['media']>(given<typeof clipMediaRead>())
    fits<NonNullable<Shown['still']>>(given<typeof clipStill>())
    expect(true).toBe(true)
  })
})

describe('what the sheet offers', () => {
  it('is called by what is added and where, and says what happens to it', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toEqual(['Record it now', 'Choose from this device']))
    expect(root(at).getAttribute('aria-label')).toBe('Voice note, Final third')
    expect(root(at).querySelector(`.${TAKE_CLASS}-title`)?.textContent).toBe('Voice note')
    expect(root(at).querySelector(`.${TAKE_CLASS}-called`)?.textContent).toBe('Final third')
    expect(notes(at)).toEqual([
      'Up to 2 minutes.',
      'Where and when it was made is taken out before it is kept.',
      'It stays with you until you publish this entry. Then anyone can see and hear all of it, including other people in it.',
    ])
    expect(stage(at)).toBe('ways')
    at.take.close()
  })

  it('a video is filmed for seconds, and on a visitor\'s device it says it stays there', async () => {
    const at = desk('video', { stays: 'device' })
    await vi.waitFor(() => expect(ways(at)).toEqual(['Film it now', 'Choose from this device']))
    expect(notes(at)).toEqual([
      'Up to 30 seconds.',
      'Where and when it was made is taken out before it is kept.',
      'It stays on this device. It is not sent with your entry.',
    ])
    at.take.close()
  })

  it.each([
    ['the browser says the page may not', false],
    ['the page was served with a header that forbids it', 'camera=(), microphone=()'],
  ])('offers only "Choose from this device" where %s', async (_why, may) => {
    for (const kind of ['video', 'voice'] as const) {
      const at = desk(kind, { may })
      await settle()
      await settle()
      expect(ways(at)).toEqual(['Choose from this device'])
      // Nothing is said of a recording's length where none can be made.
      expect(notes(at)).toHaveLength(2)
      expect(at.at.asked).toEqual([])
      at.take.close()
    }
  })

  it('a picture is chosen, never recorded', async () => {
    const at = desk('picture')
    await settle()
    await settle()
    expect(ways(at)).toEqual(['Choose from this device'])
    // It has no length, so none is said; and nobody is heard in it.
    expect(notes(at)).toEqual([clipWord('cleaned'), clipWord('picture.note.hive')])
    expect(notes(at)).not.toContain(clipWord('note.hive'))
    const input = root(at).querySelector<HTMLInputElement>('input[type="file"]')!
    expect(input.accept).toBe('image/*')
    // A phone offers its library or its camera: the camera is never asked for by name.
    expect(input.hasAttribute('capture')).toBe(false)
    expect(root(at).querySelector('input[capture]')).toBeNull()
    // Nor is a camera or a microphone asked for.
    expect(at.at.asked).toEqual([])
    expect(ring(at)).toBeNull()
    at.take.close()

    const visitor = desk('picture', { stays: 'device' })
    await settle()
    expect(notes(visitor)).toEqual([clipWord('cleaned'), clipWord('note.device')])
    visitor.take.close()
  })

  it('a picture\'s chooser is opened inside the press that opened the sheet; a video\'s and a voice note\'s are not', () => {
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    const at = desk('picture')
    // Before `openClipTake` answered: nothing was waited for.
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(clicked.mock.instances[0]).toBe(root(at).querySelector('input[type="file"]'))
    const video = desk('video'), voice = desk('voice')
    expect(clicked).toHaveBeenCalledTimes(1)
    for (const one of [at, video, voice]) one.take.close()
  })

  it('asks for the kinds of file it can clean, and never for a WebM', () => {
    const video = desk('video'), voice = desk('voice')
    const accept = (at: Desk): string => root(at).querySelector<HTMLInputElement>('input[type="file"]')!.accept
    expect(accept(video)).toContain('video/mp4')
    expect(accept(video)).toContain('.mov')
    expect(accept(voice)).toContain('.m4a')
    expect(accept(voice)).toContain('audio/mpeg')
    expect(accept(voice)).toContain('.wav')
    expect(accept(video) + accept(voice)).not.toContain('webm')
    // The phone's own camera is not asked for by name.
    expect(root(video).querySelector('input[capture]')).toBeNull()
    video.take.close()
    voice.take.close()
  })
})

describe('the browser is asked on Start, never before', () => {
  it('opening the sheet, and choosing to record, ask for nothing', async () => {
    const at = desk('video')
    await vi.waitFor(() => expect(ways(at)).toContain('Film it now'))
    expect(at.at.asked).toEqual([])
    pressWay(at, 'Film it now')
    expect(stage(at)).toBe('ready')
    expect(ring(at).getAttribute('aria-label')).toBe('Start')
    expect(ways(at)).toEqual(['Turn the camera around', 'Choose from this device'])
    await settle()
    expect(at.at.asked).toEqual([])
    at.take.close()
    expect(at.at.asked).toEqual([])
  })

  it('Start silences what plays on the page, so that it is not heard into the take', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
    const page = new ClipsShown()
    const record: ShownClip = { type: 'audio/mp4', seconds: 9, bytes: 4, media: 'its-media' }
    const heard = page.node('on-the-page', { record, read: async () => record, media: () => new Promise(() => {}) })
    document.body.appendChild(heard)
    heard.querySelector<HTMLElement>(`.${CLIP_CLASS}-play`)!.click()
    expect(heard.dataset['state']).toBe('getting')
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    expect(heard.dataset['state']).toBe('getting')
    ring(at).click()
    expect(heard.dataset['state']).toBe('idle')
    at.take.close()
    page.drop()
  })

  it('Start asks, once, for the camera in front of the person; turned around, for the one facing them', async () => {
    const at = desk('video')
    await vi.waitFor(() => expect(ways(at)).toContain('Film it now'))
    pressWay(at, 'Film it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    expect(at.at.asked).toHaveLength(1)
    expect((at.at.asked[0]!.video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'environment' })
    // While it records there is Stop, and nothing else to press but Done.
    expect(ring(at).getAttribute('aria-label')).toBe('Stop')
    expect(ways(at)).toEqual([])
    await at.take.stop()
    at.take.close()

    const turned = desk('video')
    await vi.waitFor(() => expect(ways(turned)).toContain('Film it now'))
    pressWay(turned, 'Film it now')
    pressWay(turned, 'Turn the camera around')
    expect(root(turned).querySelector('[aria-pressed="true"]')?.textContent).toBe('Turn the camera around')
    ring(turned).click()
    await vi.waitFor(() => expect(stage(turned)).toBe('recording'))
    expect((turned.at.asked[0]!.video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'user' })
    await turned.take.stop()
    turned.take.close()
  })

  it('the ring is the same button from Start to Stop, so a key held on it stays on it', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    const button = ring(at)
    button.focus()
    button.click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    expect(ring(at)).toBe(button)
    expect(document.activeElement).toBe(button)
    await at.take.stop()
    at.take.close()
  })

  it('the keys wait on the sheet while it is kept, and are then on the clip that was made', async () => {
    let keep = (): void => {}
    const at = desk('voice', { keep: () => new Promise<ClipTakeKept>(done => { keep = () => done('kept-slowly') }) })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    const button = ring(at)
    button.focus()
    button.click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(900)
    run(3)
    button.click()
    await vi.waitFor(() => expect(stage(at)).toBe('busy'))
    expect(document.activeElement).toBe(root(at))
    keep()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(document.activeElement).toBe(root(at).querySelector(`.${CLIP_CLASS}-play`))
    at.take.close()
  })

  it('keys that went elsewhere while it was kept are left where they are', async () => {
    let keep = (): void => {}
    const at = desk('voice', { keep: () => new Promise<ClipTakeKept>(done => { keep = () => done('kept-slowly') }) })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    const button = ring(at)
    button.focus()
    button.click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(900)
    run(3)
    button.click()
    await vi.waitFor(() => expect(stage(at)).toBe('busy'))
    const done = root(at).querySelector<HTMLElement>(`.${TAKE_CLASS}-done`)!
    done.focus()
    keep()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(document.activeElement).toBe(done)
    at.take.close()
  })

  it('says why when the devices are not given, and the file is still offered', async () => {
    const whys: [string, string][] = [
      ['NotAllowedError', 'The camera or microphone is not allowed here. Allow it in your browser’s settings, or choose a file.'],
      ['NotFoundError', 'No camera or microphone was found. Choose a file instead.'],
      ['NotReadableError', 'Something else is using the camera or microphone. Close it and try again.'],
    ]
    for (const [name, words] of whys) {
      const at = desk('voice', { waits: true })
      await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
      pressWay(at, 'Record it now')
      ring(at).click()
      expect(stage(at)).toBe('asking')
      at.at.refuse(name)
      await vi.waitFor(() => expect(stage(at)).toBe('ways'))
      expect(said(at)).toBe(words)
      expect(ways(at)).toEqual(['Record it now', 'Choose from this device'])
      expect(at.keeps).toEqual([])
      at.take.close()
    }
  })
})

describe('stopping keeps it', () => {
  it('a press on Stop cleans it, keeps it, and says "Kept." once the entry names it', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.keeps).toHaveLength(1)
    expect(at.keeps[0]!.clip).toEqual({ type: 'audio/mp4', seconds: 5 })
    expect(at.keeps[0]!.media.type).toBe('audio/mp4')
    expect(at.keeps[0]!.media.size).toBe(940)
    expect(at.names).toEqual([['kept-1', undefined]])
    expect(said(at)).toBe('Kept.')
    expect(released(at.at.tracks)).toBe(true)
    // It is there to be played, and what may be done with it.
    expect(root(at).querySelector(`.${CLIP_CLASS}`)).not.toBeNull()
    // One sheet is one clip: a file chosen now takes its place, and the row says so.
    expect(ways(at)).toEqual(['Record it again', 'Choose another in its place', 'Take it off'])
    at.take.close()
  })

  it('says what the recorder wrote, as a video or as sound, and what it wrote where it does not say', async () => {
    const webm = desk('video', { says: 'video/webm;codecs=vp9,opus' })
    await vi.waitFor(() => expect(ways(webm)).toContain('Film it now'))
    await record(webm, 3)
    await vi.waitFor(() => expect(stage(webm)).toBe('kept'))
    expect(webm.keeps[0]!.clip).toEqual({ type: 'video/webm', seconds: 3 })
    webm.take.close()
  })

  it('"Kept." is not said until the entry names it: the take is held, and "Try again" asks the entry again', async () => {
    let names = false
    const asked: [string, string | undefined][] = []
    const at = desk('voice', { kept: async (sig, replaced) => { asked.push([sig, replaced]); return names } })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 4)
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    expect(said(at)).toBe('It is not in your entry yet.')
    expect(root(at).textContent).not.toContain('Kept.')
    expect(ways(at)).toEqual(['Try again'])
    // It can be heard while it waits.
    expect(root(at).querySelector(`.${CLIP_CLASS}`)).not.toBeNull()

    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(asked).toHaveLength(2))
    await settle()
    expect(stage(at)).toBe('held')
    names = true
    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(said(at)).toBe('Kept.')
    // The same take each time: nothing was recorded or kept twice for it.
    expect(asked).toEqual([['kept-1', undefined], ['kept-1', undefined], ['kept-1', undefined]])
    expect(at.keeps).toHaveLength(1)
    expect(at.at.asked).toHaveLength(1)
    at.take.close()
  })

  it('a take that could not be kept is still here: "Try again" keeps the same one', async () => {
    let room = false
    const tried: Blob[] = []
    const at = desk('voice', { keep: async (_clip, media) => { tried.push(media); return room ? 'kept-late' : null } })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 4)
    await vi.waitFor(() => expect(stage(at)).toBe('unkept'))
    expect(said(at)).toBe('It is not in your entry yet.')
    expect(at.names).toEqual([])
    room = true
    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(tried).toHaveLength(2)
    expect(tried[1]).toBe(tried[0])
    expect(at.names).toEqual([['kept-late', undefined]])
    at.take.close()
  })

  it.each([
    ['room', 'There is no room left on this device, so it was not kept.'],
    ['large', 'That one is too large to keep. Choose a shorter one.'],
    ['empty', 'Nothing was recorded. Try again.'],
  ])('says so when keeping answers "%s"', async (why, words) => {
    const at = desk('voice', { keep: async (): Promise<ClipTakeKept> => ({ ok: false, why }) })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 4)
    await vi.waitFor(() => expect(stage(at)).toBe('ways'))
    expect(said(at)).toBe(words)
    expect(at.names).toEqual([])
    at.take.close()
  })

  it('Back stops it and keeps it: `stop()` answers when the entry names it', async () => {
    const at = desk('video')
    await vi.waitFor(() => expect(ways(at)).toContain('Film it now'))
    pressWay(at, 'Film it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(1200)
    run(7)
    expect(released(at.at.tracks)).toBe(false)
    await at.take.stop()
    expect(released(at.at.tracks)).toBe(true)
    expect(at.keeps[0]!.clip).toEqual({ type: 'video/mp4', seconds: 7 })
    expect(at.names).toEqual([['kept-1', undefined]])
    expect(stage(at)).toBe('kept')
    at.take.close()
  })

  it('putting the sheet away while it records keeps it all the same', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(700)
    run(6)
    at.take.close()
    expect(at.into.querySelector(`.${TAKE_CLASS}`)).toBeNull()
    expect(released(at.at.tracks)).toBe(true)
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined]]))
    expect(at.keeps[0]!.clip).toEqual({ type: 'audio/mp4', seconds: 6 })
  })

  it('Done while it records stops it, keeps it, and then leaves', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(700)
    run(2)
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
    expect(at.names).toEqual([['kept-1', undefined]])
    expect(released(at.at.tracks)).toBe(true)
    expect(at.into.querySelector(`.${TAKE_CLASS}`)).toBeNull()
  })

  it('a slip of the thumb keeps nothing, says so, and Start is there again', async () => {
    const at = desk('voice', { waits: true })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    // The browser asked first; the thumb comes down again just as the recording begins.
    run(1)
    at.at.allow()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('ready'))
    expect(said(at)).toBe('Nothing was recorded. Try again.')
    expect(at.keeps).toEqual([])
    expect(released(at.at.tracks)).toBe(true)
    expect(ring(at).getAttribute('aria-label')).toBe('Start')
    at.take.close()
  })
})

describe('the devices are always given back', () => {
  it('a permission that arrives after Back is handed straight back, and Back does not wait for it', async () => {
    const at = desk('video', { waits: true })
    await vi.waitFor(() => expect(ways(at)).toContain('Film it now'))
    pressWay(at, 'Film it now')
    ring(at).click()
    expect(stage(at)).toBe('asking')
    expect(ring(at).getAttribute('aria-label')).toBe('One moment…')
    // The person has not answered the browser, and goes back.
    await at.take.stop()
    expect(stage(at)).toBe('ways')
    at.take.close()
    expect(at.at.tracks).toEqual([])
    at.at.allow()
    await settle()
    await settle()
    expect(at.at.tracks).toHaveLength(2)
    expect(released(at.at.tracks)).toBe(true)
    expect(at.at.recorders).toEqual([])
    expect(at.keeps).toEqual([])
    expect(at.names).toEqual([])
  })

  it('a second press on the ring before the browser was answered gives it up', async () => {
    const at = desk('voice', { waits: true })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    expect(stage(at)).toBe('asking')
    run(1)
    ring(at).click()
    expect(stage(at)).toBe('ready')
    at.at.allow()
    await settle()
    await settle()
    expect(released(at.at.tracks)).toBe(true)
    expect(stage(at)).toBe('ready')
    expect(at.keeps).toEqual([])
    at.take.close()
  })
})

describe('"Record it again" replaces only when the new one is stopped', () => {
  it('the first stays the entry\'s until a second is kept in its place', async () => {
    const at = desk('voice', { waits: true })
    /** Start, and the browser answered a moment later. */
    const begin = async (): Promise<void> => {
      ring(at).click()
      run(1)
      at.at.allow()
      await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    }
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    await begin()
    at.at.recorders[0]!.give(900)
    run(5)
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))

    // Chosen, and not started: nothing changes.
    pressWay(at, 'Record it again')
    expect(stage(at)).toBe('ready')
    expect(at.names).toEqual([['kept-1', undefined]])
    // Started, and nothing in it: nothing changes.
    await begin()
    expect(at.names).toHaveLength(1)
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('ready'))
    expect(at.names).toEqual([['kept-1', undefined]])
    expect(at.offs).toEqual([])
    expect(at.gone).toEqual([])

    // Started, recorded and stopped: now the second takes the first one's place.
    await begin()
    at.at.recorders[at.at.recorders.length - 1]!.give(800)
    run(3)
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.names).toEqual([['kept-1', undefined], ['kept-2', 'kept-1']])
    expect(at.keeps[1]!.clip.seconds).toBe(3)
    expect(at.offs).toEqual([])
    at.take.close()
  })

  it('given up with Done, the first is still the entry\'s', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    pressWay(at, 'Record it again')
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
    expect(at.names).toEqual([['kept-1', undefined]])
    expect(at.offs).toEqual([])
    expect(at.at.asked).toHaveLength(1)
  })

  it('a second one that the entry does not name leaves the first where it was', async () => {
    let names = true
    const asked: [string, string | undefined][] = []
    const at = desk('voice', { kept: async (sig, replaced) => { asked.push([sig, replaced]); return names } })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    names = false
    await record(at, 2, true)
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    expect(asked).toEqual([['kept-1', undefined], ['kept-2', 'kept-1']])
    names = true
    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(asked[2]).toEqual(['kept-2', 'kept-1'])
    at.take.close()
  })
})

describe('a file chosen from this device', () => {
  class Named extends File {
    read = 0
    override get name(): string { this.read++; return super.name }
  }

  it('is cleaned of where, when and with what it was made before it is kept, and its name is never read', async () => {
    const made = movie()
    expect(TOLD_ALL.filter(word => holds(made.bytes, word)).length).toBeGreaterThan(3)
    const file = new Named([made.bytes as BlobPart], 'Rue-de-Rivoli-with-Jules.mp4', { type: 'video/mp4' })
    const at = desk('video')
    choose(at, file)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.keeps).toHaveLength(1)
    const kept = await clipBytes(at.keeps[0]!.media)
    expect(kept.length).toBe(made.bytes.length)
    expect(TOLD_ALL.filter(word => holds(kept, word))).toEqual([])
    expect(at.keeps[0]!.clip.type).toBe('video/mp4')
    expect(at.keeps[0]!.media).not.toBe(file)
    expect((at.keeps[0]!.media as Partial<File>).name).toBeUndefined()
    expect(file.read).toBe(0)
    expect(said(at)).toBe('Kept.')
    expect(at.names).toEqual([['kept-1', undefined]])
    // Nothing was asked of any camera for it.
    expect(at.at.asked).toEqual([])
    at.take.close()
  })

  it('keeps a voice note from an MP3 and from a WAV', async () => {
    for (const [bytes, type] of [[mp3().bytes, 'audio/mpeg'], [wav().bytes, 'audio/wav']] as const) {
      const at = desk('voice', { may: false })
      choose(at, new Blob([bytes as BlobPart]))
      await vi.waitFor(() => expect(stage(at)).toBe('kept'))
      expect(at.keeps[0]!.clip.type).toBe(type)
      at.take.close()
    }
  })

  it.each([
    ['a WebM', (): Blob => new Blob([recordedWebm().bytes as BlobPart], { type: 'video/webm' }), 'That kind of file cannot be kept here. Choose an MP4 or MOV video.'],
    ['a recording where a video was asked for', (): Blob => new Blob([wav().bytes as BlobPart], { type: 'video/mp4' }), 'That kind of file cannot be kept here. Choose an MP4 or MOV video.'],
    ['a file packed so that it cannot be looked into', (): Blob => new Blob([movie({ more: [box('cmov', new Uint8Array(12))] }).bytes as BlobPart]), 'Where it was made could not be taken out of that file, so it was not kept. Choose another.'],
    ['a file whose samples are somewhere else', (): Blob => new Blob([movie({ elsewhere: true }).bytes as BlobPart]), 'That file could not be read. Choose another.'],
  ])('refuses %s, in words, and keeps nothing', async (_what, file, words) => {
    const at = desk('video')
    choose(at, file())
    await vi.waitFor(() => expect(said(at)).toBe(words))
    expect(stage(at)).toBe('ways')
    expect(at.keeps).toEqual([])
    expect(at.names).toEqual([])
    at.take.close()
  })

  it('refuses one that is too large without reading it, and never makes it smaller', async () => {
    const large = new Blob([new Uint8Array(8 * 1024 * 1024 + 1)])
    const read = vi.spyOn(FileReader.prototype, 'readAsArrayBuffer')
    const at = desk('video')
    choose(at, large)
    await vi.waitFor(() => expect(said(at)).toBe('That one is too large to keep. Choose a shorter one.'))
    expect(read).not.toHaveBeenCalled()
    expect(at.keeps).toEqual([])
    at.take.close()
  })

  it('chosen over one that is kept, it takes its place only once it is kept itself', async () => {
    const at = desk('voice', { may: false })
    choose(at, new Blob([mp3().bytes as BlobPart]))
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    choose(at, new Blob([recordedWebm().bytes as BlobPart]))
    // What to choose instead is said for the sheet it was chosen on.
    await vi.waitFor(() => expect(said(at)).toBe('That kind of file cannot be kept here. Choose an MP3, M4A or WAV recording.'))
    // The refused one changed nothing: the first is still shown as the entry's.
    expect(stage(at)).toBe('kept')
    expect(at.names).toEqual([['kept-1', undefined]])
    choose(at, new Blob([wav().bytes as BlobPart]))
    await vi.waitFor(() => expect(at.names).toHaveLength(2))
    expect(at.names[1]).toEqual(['kept-2', 'kept-1'])
    at.take.close()
  })

  it('an entry that can take no more says how many it has, and keeps nothing', async () => {
    const at = desk('voice', { full: () => 8 })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    choose(at, new Blob([mp3().bytes as BlobPart]))
    await vi.waitFor(() => expect(said(at)).toBe('This entry already has 8 pictures, videos and voice notes. Take one off first.'))
    expect(at.keeps).toEqual([])
    // Nor is there a ring to press, or the microphone asked, for one that could not be kept.
    pressWay(at, 'Record it now')
    await settle()
    expect(said(at)).toBe('This entry already has 8 pictures, videos and voice notes. Take one off first.')
    expect(stage(at)).toBe('ways')
    expect(ring(at)).toBeNull()
    expect(at.at.asked).toEqual([])
    at.take.close()
  })

  it('an entry that fills up after the ring is shown still asks for no microphone', async () => {
    let count = 0
    const at = desk('voice', { full: () => count })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    expect(stage(at)).toBe('ready')
    count = 8
    ring(at).click()
    await settle()
    expect(said(at)).toBe('This entry already has 8 pictures, videos and voice notes. Take one off first.')
    expect(at.at.asked).toEqual([])
    expect(stage(at)).toBe('ready')
    at.take.close()
  })

  it('a picture is drawn again and kept as a clip, and refused in the words pictures are refused in', async () => {
    const picture = photo(), drawn = easel()
    const at = desk('picture', { draws: drawn.draws })
    choose(at, picture)
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined]]))
    // What was chosen is handed to be drawn, with the clips' own rules for a picture.
    expect(drawn.asked).toHaveLength(1)
    expect(drawn.asked[0]!.file).toBe(picture)
    expect(drawn.asked[0]!.rules).toEqual({ edge: 2048, stillEdge: 480, droppedBytes: 32 * 1024 * 1024, bytes: 8 * 1024 * 1024 })
    // What is kept is what was drawn, never the chosen file; and a picture has no length.
    expect(at.keeps).toHaveLength(1)
    expect(at.keeps[0]!.clip).toEqual({ type: 'image/webp', still: drawn.still })
    expect('seconds' in at.keeps[0]!.clip).toBe(false)
    expect(at.keeps[0]!.clip.still).toBe(drawn.still)
    expect(at.keeps[0]!.media).toBe(drawn.media)
    expect(at.keeps[0]!.media).not.toBe(picture)
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    // It is shown as the clip that was kept, and there is nothing to record again.
    expect(ways(at)).toEqual(['Choose another in its place', 'Take it off'])
    const shown = root(at).querySelector<HTMLElement>(`.${TAKE_CLASS}-shown .${CLIP_CLASS}`)!
    await vi.waitFor(() => expect(shown.dataset['kind']).toBe('picture'))
    expect(root(at).querySelector(`.${TAKE_CLASS}-picture`)).toBeNull()
    at.take.close()

    // One with no small copy says nothing of one.
    const bare = easel({ ok: true, media: new Blob([new Uint8Array(9)]), type: 'image/jpeg' })
    const small = desk('picture', { draws: bare.draws })
    choose(small, picture)
    await vi.waitFor(() => expect(small.names).toHaveLength(1))
    expect(small.keeps[0]!.clip).toEqual({ type: 'image/jpeg' })
    expect(Object.keys(small.keeps[0]!.clip)).toEqual(['type'])
    small.take.close()

    for (const [refusal, word] of [['notPicture', 'picture.refused.kind'], ['tooLarge', 'picture.refused.large'], ['unreadable', 'picture.refused.unreadable']] as const) {
      const refused = desk('picture', { draws: easel({ ok: false, refusal }).draws })
      choose(refused, picture)
      await vi.waitFor(() => expect(said(refused)).toBe(clipWord(word)))
      expect(refused.keeps).toEqual([])
      expect(refused.names).toEqual([])
      expect(stage(refused)).toBe('ways')
      refused.take.close()
    }
    // Each says what to choose instead, as every other refusal on the sheet does.
    expect([clipWord('picture.refused.kind'), clipWord('picture.refused.large'), clipWord('picture.refused.unreadable')]).toEqual([
      'That kind of picture cannot be kept here. Choose a JPEG, PNG or WebP picture.',
      'That picture is too large to keep. Choose a smaller one.',
      'That picture could not be read. Choose another.',
    ])

    // Whoever keeps it finds it too large: said as a picture is, there is no shorter one to choose.
    const heavy = desk('picture', { draws: easel().draws, keep: async (): Promise<ClipTakeKept> => ({ ok: false, why: 'large' }) })
    choose(heavy, picture)
    await vi.waitFor(() => expect(said(heavy)).toBe(clipWord('picture.refused.large')))
    expect(said(heavy)).not.toBe(clipWord('refused.large'))
    expect(heavy.names).toEqual([])
    heavy.take.close()

    // And what draws may fail: that is unreadable, and nothing is kept.
    const broken = desk('picture', { draws: async () => { throw new Error('no canvas') } })
    choose(broken, picture)
    await vi.waitFor(() => expect(said(broken)).toBe(clipWord('picture.refused.unreadable')))
    expect(broken.keeps).toEqual([])
    broken.take.close()
  })

  it('an entry that is full refuses a picture before anything is drawn', async () => {
    const drawn = easel()
    const at = desk('picture', { draws: drawn.draws, full: () => 8 })
    choose(at, photo())
    await vi.waitFor(() => expect(said(at)).toBe(clipWord('refused.full', { count: 8 })))
    await settle()
    expect(drawn.asked).toEqual([])
    expect(at.keeps).toEqual([])
    expect(at.names).toEqual([])
    expect(stage(at)).toBe('ways')
    at.take.close()
  })

  it('a file the entry already names at another place is said to be in it: the entry is not asked, nothing is let go, and there is nothing to try again', async () => {
    const drawn = easel()
    const at = desk('picture', { draws: drawn.draws, named: sig => sig === 'kept-1' })
    choose(at, photo())
    await vi.waitFor(() => expect(said(at)).toBe(clipWord('refused.twice')))
    expect(clipWord('refused.twice')).toBe('That one is already in this entry. Choose another.')
    await settle()
    // It was held (the same bytes are the same clip, held once), and the entry was never asked to name it a second time.
    expect(at.keeps).toHaveLength(1)
    expect(at.names).toEqual([])
    expect(stage(at)).toBe('ways')
    expect(ways(at)).toEqual(['Choose from this device'])
    // Another file is another clip: kept and named as ever.
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['kept-2', undefined]]))
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    // The sheet goes: the one the entry names elsewhere is the entry's, and was never told gone.
    at.take.close()
    expect(at.gone).toEqual([])
  })

  it('the one this sheet itself kept, chosen again, is no second place: it is named as it was', async () => {
    let on = false
    const at = desk('picture', { draws: easel().draws, keep: async () => 'same', named: () => on })
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    // Whoever is asked now says the entry names it (it does, here): that is this sheet's own, not another place's.
    on = true
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['same', undefined], ['same', undefined]]))
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    expect(said(at)).not.toBe(clipWord('refused.twice'))
    at.take.close()
  })

  it('what answers whether the entry names it may fail: the entry is asked as ever', async () => {
    const at = desk('picture', { draws: easel().draws, named: () => { throw new Error('no entry') } })
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined]]))
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    at.take.close()
  })

  it('a picture chosen in the place of the one this sheet kept is drawn even where the entry is full', async () => {
    let count = 0
    const drawn = easel()
    const at = desk('picture', { draws: drawn.draws, full: () => count })
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    count = 8
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined], ['kept-2', 'kept-1']]))
    expect(drawn.asked).toHaveLength(2)
    at.take.close()
  })
})

describe('taking it off, and leaving', () => {
  it('"Take it off" says "Taken off." with Undo, and Undo has the entry name it again', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    pressWay(at, 'Take it off')
    await vi.waitFor(() => expect(said(at)).toBe('Taken off.'))
    expect(at.offs).toEqual(['kept-1'])
    expect(stage(at)).toBe('ways')
    expect(root(at).querySelector(`.${CLIP_CLASS}`)).toBeNull()
    pressWay(at, 'Undo')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.names).toEqual([['kept-1', undefined], ['kept-1', undefined]])
    expect(said(at)).toBe('Kept.')
    at.take.close()
  })

  it('on a published entry says the copies on the site stay, and stays as it is where the entry keeps it', async () => {
    const posted = desk('voice', { posted: true })
    await vi.waitFor(() => expect(ways(posted)).toContain('Record it now'))
    await record(posted, 5)
    await vi.waitFor(() => expect(stage(posted)).toBe('kept'))
    pressWay(posted, 'Take it off')
    await vi.waitFor(() => expect(said(posted)).toBe('Taken off. Copies already on the site stay there.'))
    posted.take.close()

    const stubborn = desk('voice', { off: async () => false })
    await vi.waitFor(() => expect(ways(stubborn)).toContain('Record it now'))
    await record(stubborn, 5)
    await vi.waitFor(() => expect(stage(stubborn)).toBe('kept'))
    pressWay(stubborn, 'Take it off')
    await settle()
    await settle()
    expect(stage(stubborn)).toBe('kept')
    expect(said(stubborn)).toBe('Kept.')
    stubborn.take.close()
  })

  it('Done closes the sheet and then says it is away, once; so does Escape', async () => {
    for (const leave of ['Done', 'Escape'] as const) {
      const opener = document.createElement('button')
      document.body.appendChild(opener)
      opener.focus()
      const at = desk('voice')
      // The sheet takes the keys when it opens.
      expect(document.activeElement).toBe(root(at))
      if (leave === 'Done') {
        pressWay(at, 'Done')
        pressWay(at, 'Done')
      } else {
        const key = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
        const heard = vi.fn()
        at.into.addEventListener('keydown', heard)
        root(at).dispatchEvent(key)
        expect(heard).not.toHaveBeenCalled()
        expect(key.defaultPrevented).toBe(true)
      }
      await vi.waitFor(() => expect(at.away).toBe(1))
      await settle()
      expect(at.away).toBe(1)
      expect(at.into.querySelector(`.${TAKE_CLASS}`)).toBeNull()
      // And the keys go back to what opened it.
      expect(document.activeElement).toBe(opener)
      expect(at.at.asked).toEqual([])
      at.take.close()
    }
  })

  it('keeps its own clicks: a press on the sheet is never a press on the page under it', async () => {
    const at = desk('voice')
    const heard = vi.fn()
    at.into.addEventListener('click', heard)
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    root(at).click()
    pressWay(at, 'Record it now')
    root(at).querySelector<HTMLElement>(`.${TAKE_CLASS}-title`)!.click()
    expect(heard).not.toHaveBeenCalled()
    at.take.close()
    at.take.close()
  })
})

describe('one press is one press', () => {
  /** A press as a mouse makes the second half of a double press: the same button, counted twice. */
  const second = (at: Desk): void => { ring(at).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })) }

  it('a double press on Start starts it once: it is not given up while the browser asks, and says nothing', async () => {
    const at = desk('voice', { waits: true })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    expect(stage(at)).toBe('asking')
    // The second half, as a mouse counts it, and as a finger makes it: at once.
    second(at)
    ring(at).click()
    expect(stage(at)).toBe('asking')
    expect(said(at)).toBe('')
    at.at.allow()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    expect(at.at.asked).toHaveLength(1)
    at.at.recorders[0]!.give(700)
    run(4)
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.keeps[0]!.clip.seconds).toBe(4)
    at.take.close()
  })

  it('nor does it stop a recording that had already begun', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    ring(at).click()
    second(at)
    // A mouse still counts it as the same press after the moment has passed.
    run(1)
    second(at)
    await settle()
    expect(stage(at)).toBe('recording')
    expect(released(at.at.tracks)).toBe(false)
    at.at.recorders[0]!.give(700)
    run(3)
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    at.take.close()
  })

  it('a press that does give it up, while the browser asks, says that nothing was recorded', async () => {
    const at = desk('voice', { waits: true })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    run(2)
    ring(at).click()
    expect(stage(at)).toBe('ready')
    expect(said(at)).toBe('Nothing was recorded. Try again.')
    expect(ring(at).getAttribute('aria-label')).toBe('Start')
    at.take.close()
  })
})

describe('the sheet does not go with a word unread', () => {
  const recording = async (at: Desk): Promise<void> => {
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(700)
    run(3)
  }
  const escape = (at: Desk): void => { root(at).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) }

  it.each(['Done', 'Escape'] as const)('%s while it records, and the entry does not name the take: the sheet stays and says so', async leave => {
    let names = false
    const at = desk('voice', { kept: async () => names })
    await recording(at)
    if (leave === 'Done') pressWay(at, 'Done')
    else escape(at)
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    await settle()
    expect(at.away).toBe(0)
    expect(at.into.querySelector(`.${TAKE_CLASS}`)).not.toBeNull()
    expect(said(at)).toBe('It is not in your entry yet.')
    expect(ways(at)).toEqual(['Try again'])
    expect(released(at.at.tracks)).toBe(true)
    // It can still be put in the entry from here.
    names = true
    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
    expect(at.gone).toEqual([])
  })

  it.each(['Done', 'Escape'] as const)('%s while it records, and it cannot be kept: the sheet stays and says so', async leave => {
    const at = desk('voice', { keep: async () => null })
    await recording(at)
    if (leave === 'Done') pressWay(at, 'Done')
    else escape(at)
    await vi.waitFor(() => expect(stage(at)).toBe('unkept'))
    await settle()
    expect(at.away).toBe(0)
    expect(said(at)).toBe('It is not in your entry yet.')
    expect(ways(at)).toEqual(['Try again'])
    // Asked again, with nothing under way, it goes.
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
    expect(at.into.querySelector(`.${TAKE_CLASS}`)).toBeNull()
  })

  it('there is no room for it on this device: the sheet stays and says that', async () => {
    const at = desk('voice', { keep: async (): Promise<ClipTakeKept> => ({ ok: false, why: 'room' }) })
    await recording(at)
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(said(at)).toBe('There is no room left on this device, so it was not kept.'))
    await settle()
    expect(at.away).toBe(0)
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
  })

  it('a file chosen and refused while the sheet is asked to go is read first as well', async () => {
    const at = desk('voice', { may: false })
    choose(at, new Blob([recordedWebm().bytes as BlobPart]))
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(said(at)).toBe('That kind of file cannot be kept here. Choose an MP3, M4A or WAV recording.'))
    await settle()
    expect(at.away).toBe(0)
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
  })

  it('`leave()` is what Done does, for a Back that is not the sheet\'s own: true once it is away, false while it stays', async () => {
    const stays = desk('voice', { kept: async () => false })
    await recording(stays)
    expect(await stays.take.leave()).toBe(false)
    expect(stays.away).toBe(0)
    expect(stage(stays)).toBe('held')
    expect(await stays.take.leave()).toBe(true)
    expect(stays.away).toBe(1)
    expect(await stays.take.leave()).toBe(true)
    expect(stays.away).toBe(1)

    const goes = desk('voice')
    await recording(goes)
    expect(await goes.take.leave()).toBe(true)
    expect(goes.names).toEqual([['kept-1', undefined]])
    expect(goes.away).toBe(1)
    expect(goes.into.querySelector(`.${TAKE_CLASS}`)).toBeNull()
  })

  it('what was said before it was asked to go does not hold it back', async () => {
    const at = desk('voice', { may: false })
    choose(at, new Blob([recordedWebm().bytes as BlobPart]))
    await vi.waitFor(() => expect(said(at)).toContain('That kind of file cannot be kept here.'))
    pressWay(at, 'Done')
    await vi.waitFor(() => expect(at.away).toBe(1))
  })
})

describe('what can no longer be put back is let go', () => {
  it('recorded again: the first is let go once the second is the entry\'s, not before', async () => {
    let names = true
    const at = desk('voice', { kept: async () => names })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    names = false
    await record(at, 2, true)
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    // The entry still names the first: nothing is let go.
    expect(at.gone).toEqual([])
    names = true
    pressWay(at, 'Try again')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(at.gone).toEqual([['kept-1']])
    at.take.close()
    expect(at.gone).toEqual([['kept-1']])
  })

  it('chosen over one that is kept: the same', async () => {
    const at = desk('voice', { may: false })
    choose(at, new Blob([mp3().bytes as BlobPart]))
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    choose(at, new Blob([wav().bytes as BlobPart]))
    await vi.waitFor(() => expect(at.names).toHaveLength(2))
    await vi.waitFor(() => expect(at.gone).toEqual([['kept-1']]))
    at.take.close()
  })

  it('taken off: it is kept while "Undo" is on the sheet, and never let go when Undo is pressed', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    pressWay(at, 'Take it off')
    await vi.waitFor(() => expect(said(at)).toBe('Taken off.'))
    await settle()
    expect(at.gone).toEqual([])
    pressWay(at, 'Undo')
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    at.take.close()
    expect(at.gone).toEqual([])
  })

  it('taken off, and the sheet put away with its "Undo": it is let go', async () => {
    for (const how of ['Done', 'close'] as const) {
      const at = desk('voice')
      await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
      await record(at, 5)
      await vi.waitFor(() => expect(stage(at)).toBe('kept'))
      pressWay(at, 'Take it off')
      await vi.waitFor(() => expect(said(at)).toBe('Taken off.'))
      if (how === 'Done') { pressWay(at, 'Done'); await vi.waitFor(() => expect(at.away).toBe(1)) }
      else at.take.close()
      expect(at.gone, how).toEqual([['kept-1']])
      at.take.close()
      expect(at.gone, how).toEqual([['kept-1']])
    }
  })

  it('taken off, and something else begun: the "Undo" has left the sheet, so it is let go', async () => {
    const at = desk('voice')
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    pressWay(at, 'Take it off')
    await vi.waitFor(() => expect(said(at)).toBe('Taken off.'))
    pressWay(at, 'Record it now')
    expect(root(at).querySelector(`.${TAKE_CLASS}-undo`)).toBeNull()
    expect(at.gone).toEqual([['kept-1']])
    at.take.close()
    expect(at.gone).toEqual([['kept-1']])
  })

  it('kept, and never named by the entry: it is let go when the sheet goes', async () => {
    const at = desk('voice', { kept: async () => false })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    expect(at.gone).toEqual([])
    at.take.close()
    expect(at.gone).toEqual([['kept-1']])
  })

  it('the sheet put away while it records, and the entry does not name the take: it is let go', async () => {
    const at = desk('voice', { kept: async () => false })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    pressWay(at, 'Record it now')
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    at.at.recorders[0]!.give(700)
    run(4)
    at.take.close()
    await vi.waitFor(() => expect(at.gone).toEqual([['kept-1']]))
    expect(at.keeps).toHaveLength(1)
  })

  it('a picture chosen over another is a clip like any: the one it replaced is let go', async () => {
    const at = desk('picture', { draws: easel().draws })
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toHaveLength(1))
    expect(at.gone).toEqual([])
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined], ['kept-2', 'kept-1']]))
    await vi.waitFor(() => expect(said(at)).toBe('Kept.'))
    expect(at.gone).toEqual([['kept-1']])
    at.take.close()
    // The one the entry names is not told.
    expect(at.gone).toEqual([['kept-1']])
  })

  it('a picture kept and never named by the entry is let go when the sheet goes', async () => {
    const at = desk('picture', { draws: easel().draws, kept: async () => false })
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('held'))
    expect(at.keeps).toHaveLength(1)
    expect(at.gone).toEqual([])
    at.take.close()
    expect(at.gone).toEqual([['kept-1']])
  })

  it('a picture taken off, and the sheet put away with its "Undo": it is let go', async () => {
    const at = desk('picture', { draws: easel().draws })
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    pressWay(at, 'Take it off')
    await vi.waitFor(() => expect(at.offs).toEqual(['kept-1']))
    await vi.waitFor(() => expect(stage(at)).toBe('ways'))
    expect(at.gone).toEqual([])
    at.take.close()
    expect(at.gone).toEqual([['kept-1']])
  })

  it('whoever is told may fail: the sheet goes on', async () => {
    const at = desk('voice', { gone: () => { throw new Error('the store is away') } })
    await vi.waitFor(() => expect(ways(at)).toContain('Record it now'))
    await record(at, 5)
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    await record(at, 2, true)
    await vi.waitFor(() => expect(at.names).toHaveLength(2))
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    at.take.close()
  })
})

describe('while it records, what stops it is in sight', () => {
  const seen: Element[] = []
  beforeEach(() => {
    seen.length = 0
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value(this: Element) { seen.push(this) } })
  })
  afterEach(() => { delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView })
  const recorder = (): boolean => seen.some(one => one.classList.contains(`${TAKE_CLASS}-rec`))

  it('the ring, its word and the time left are brought into sight from Start to Stop, clear of the foot', async () => {
    const at = desk('video')
    await vi.waitFor(() => expect(ways(at)).toContain('Film it now'))
    expect(recorder()).toBe(false)
    pressWay(at, 'Film it now')
    expect(recorder()).toBe(true)
    seen.length = 0
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('recording'))
    expect(recorder()).toBe(true)
    const rec = root(at).querySelector(`.${TAKE_CLASS}-rec`)!
    expect([...rec.children].map(one => one.className)).toEqual([`${TAKE_CLASS}-ring`, `${TAKE_CLASS}-ring-word`, `${TAKE_CLASS}-left`])
    // The sheet's foot stays at the bottom: what is scrolled to stops short of it.
    expect(CLIPS_CSS).toMatch(new RegExp(`\\.${TAKE_CLASS}-rec\\{[^}]*scroll-margin-block:[^;}]*6rem`))
    at.at.recorders[0]!.give(900)
    run(3)
    seen.length = 0
    ring(at).click()
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    // Once it is kept it is what the sheet says that is brought into sight.
    expect(seen.at(-1)?.classList.contains(`${TAKE_CLASS}-say`)).toBe(true)
    at.take.close()
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  it('an entry that is full opens no chooser for a picture: it says so at the press that opened the sheet, and again at the row', async () => {
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    const drawn = easel()
    const at = desk('picture', { draws: drawn.draws, full: () => 8 })
    // Nobody is sent to the camera for a photograph that would be thrown away.
    expect(clicked).not.toHaveBeenCalled()
    expect(said(at)).toBe(clipWord('refused.full', { count: 8 }))
    expect(stage(at)).toBe('ways')
    // The row is there, and says the same at its own press: still no chooser.
    pressWay(at, 'Choose from this device')
    expect(clicked).not.toHaveBeenCalled()
    expect(said(at)).toBe(clipWord('refused.full', { count: 8 }))
    await settle()
    expect([drawn.asked, at.keeps, at.names]).toEqual([[], [], []])
    at.take.close()
  })

  it('a video\'s and a voice note\'s row says a full entry is full at its press too, and opens no chooser', async () => {
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    for (const kind of ['video', 'voice'] as const) {
      const at = desk(kind, { full: () => 8 })
      await settle()
      pressWay(at, 'Choose from this device')
      expect(clicked).not.toHaveBeenCalled()
      expect(said(at)).toBe(clipWord('refused.full', { count: 8 }))
      at.take.close()
    }
  })

  it('with room in the entry the row opens the chooser, and the one in the place of a kept clip always does', async () => {
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    let count = 0
    const at = desk('picture', { draws: easel().draws, full: () => count })
    expect(clicked).toHaveBeenCalledTimes(1)
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    // The entry is full now, with this one in it: another in its place adds nothing.
    count = 8
    pressWay(at, 'Choose another in its place')
    expect(clicked).toHaveBeenCalledTimes(2)
    expect(said(at)).toBe('Kept.')
    at.take.close()
  })

  it('once a picture is kept, the row that would replace it does not say the words that added it', async () => {
    const at = desk('picture', { draws: easel().draws })
    expect(ways(at)).toEqual(['Choose from this device'])
    choose(at, photo())
    await vi.waitFor(() => expect(stage(at)).toBe('kept'))
    expect(ways(at)).toEqual([clipWord('choose.again'), 'Take it off'])
    expect(clipWord('choose.again')).toBe('Choose another in its place')
    // And that is what it does: the second is named in the place of the first, which is let go.
    choose(at, photo())
    await vi.waitFor(() => expect(at.names).toEqual([['kept-1', undefined], ['kept-2', 'kept-1']]))
    await vi.waitFor(() => expect(at.gone).toEqual([['kept-1']]))
    // Taken off, the sheet adds again: the row says what it said at first.
    pressWay(at, 'Take it off')
    await vi.waitFor(() => expect(stage(at)).toBe('ways'))
    expect(ways(at)).toEqual(['Choose from this device'])
    at.take.close()
  })

  it('what the sheet says of where a picture stays is what happens to it: it leaves with a publish AND with a room, and a video or a voice note only with a publish', async () => {
    // A picture's media goes in the entry's closure (journal/offer/journal-offer.ts `clipsOf`), and a room share sends the closure
    // (journal/circle/journal-circle.ts); a video's and a voice note's media is held back from a room ("journal.sent.clip.room").
    const picture = desk('picture')
    await settle()
    const note = clipWord('picture.note.hive')
    expect(notes(picture)).toEqual([clipWord('cleaned'), note])
    expect(note).toBe('It stays with you until you publish this entry or share it with a room. Then everyone who can read the entry can see it, including other people in it.')
    picture.take.close()
    // The other two keep the sentence that is true of them.
    expect(clipWord('note.hive')).toBe('It stays with you until you publish this entry. Then anyone can see and hear all of it, including other people in it.')
    expect(clipWord('note.hive')).not.toContain('room')
    // In every language the picture's sentence is its own, and not the one it had (which named only publishing).
    for (const [locale, words] of Object.entries(OWN_WORDS as Record<string, Record<string, string>>)) {
      expect(words['journal.clips.picture.note.hive'], locale).not.toBe(words['journal.clips.note.hive'])
      expect(words['journal.clips.picture.note.hive']!.length, locale).toBeGreaterThan(40)
    }
  })

  it('a file the entry already names is said to be in it wherever it is named: the sheet is told by whoever holds the entry, and says "Kept." for nothing', async () => {
    // `named` answers for the whole entry (the place this sheet adds to as much as any other); the sheet asks it of every clip that is not its own take.
    const asked: string[] = []
    const at = desk('picture', { draws: easel().draws, named: sig => { asked.push(sig); return true } })
    choose(at, photo())
    await vi.waitFor(() => expect(said(at)).toBe(clipWord('refused.twice')))
    await settle()
    expect(asked).toEqual(['kept-1'])
    expect(at.names).toEqual([])
    expect(stage(at)).toBe('ways')
    // Nothing of it became this sheet's: there is nothing here to take off, so the picture added before is safe from this sheet.
    expect(ways(at)).toEqual(['Choose from this device'])
    at.take.close()
    expect([at.offs, at.gone]).toEqual([[], []])
  })
})
