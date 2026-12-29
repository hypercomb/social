// revolucionstyle.com/decor/scene/pages/clips/clips-shown.spec.ts
//
// A clip where it is read. What is held here: nothing calls `play()` without
// a press, and nothing is fetched without one; only one clip plays at a
// time; what plays is what the record names, as the type the record wrote
// down; `node(sig)` answers the same element for the same clip; the element
// keeps its own clicks; and it falls silent when it is told to, when the
// page is hidden, and when it is let go. A picture is looked at, never
// played: its small copy when it is drawn, the picture itself on a press.

import { SignatureService } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { clipOwnSmallBytes } from './clips-limits.js'
import { CLIP_CLASS } from './clips-sheet.js'
import { ClipsShown, clipSmallPicture, silenceClips, type ShownAsk, type ShownClip, type ShownMedia } from './clips-shown.js'
import { clipWord } from './clips-words.js'

const bytesOf = (text: string, length = 0): Uint8Array<ArrayBuffer> => {
  const said = new TextEncoder().encode(text)
  const out = new Uint8Array(Math.max(length, said.length))
  out.set(said)
  return out
}
const sign = (bytes: Uint8Array<ArrayBuffer>): Promise<string> => SignatureService.sign(bytes.buffer)

interface Made {
  readonly sig: string
  readonly record: ShownClip
  readonly media: Blob
  readonly still?: Blob
}

/** A clip as it is kept: its media, its record, and the name the entry gives it. */
async function clip(type: string, seconds: number, said: string, still?: string): Promise<Made> {
  const media = bytesOf(`media of ${said}`, 64)
  const picture = still ? bytesOf(still, 32) : undefined
  const record: ShownClip = {
    type, seconds, bytes: media.byteLength, media: await sign(media),
    ...(picture ? { still: await sign(picture) } : {}),
  }
  return {
    sig: await sign(bytesOf(JSON.stringify(record))),
    record,
    media: new Blob([media]),
    ...(picture ? { still: new Blob([picture], { type: 'image/jpeg' }) } : {}),
  }
}

interface Reader extends ShownAsk {
  reads: string[]
  fetched: ShownClip[]
  signals: AbortSignal[]
}

function reader(clips: readonly Made[], over: Partial<ShownAsk> & { answer?: (made: Made) => ShownMedia | Promise<ShownMedia> } = {}): Reader {
  const { answer, ...rest } = over
  const by = (record: ShownClip): Made => clips.find(one => one.record === record)!
  const made: Reader = {
    reads: [],
    fetched: [],
    signals: [],
    read: async sig => { made.reads.push(sig); return clips.find(one => one.sig === sig)?.record ?? null },
    media: async (record, options) => {
      made.fetched.push(record)
      if (options.signal) made.signals.push(options.signal)
      return answer ? answer(by(record)) : by(record).media
    },
    ...rest,
  }
  return made
}

const part = (node: HTMLElement, name: string): HTMLElement => node.querySelector<HTMLElement>(`.${CLIP_CLASS}-${name}`)!
const press = (node: HTMLElement, name = 'play'): void => part(node, name).click()
const state = (node: HTMLElement): string => node.dataset['state'] ?? ''
const drawn = (node: HTMLElement): Promise<void> => vi.waitFor(() => expect(state(node)).not.toBe('reading'))
const pause = (ms = 40): Promise<void> => new Promise(done => setTimeout(done, ms))

let play: MockInstance<() => Promise<void>>
let stopped: MockInstance<() => void>
let plays: MockInstance<(type: string) => CanPlayTypeResult>
let made: Blob[]
let revoked: string[]
const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL

beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  stopped = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  plays = vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(() => 'maybe')
  made = []
  revoked = []
  URL.createObjectURL = (blob: Blob | MediaSource) => { made.push(blob as Blob); return `blob:clip-${made.length}` }
  URL.revokeObjectURL = (url: string) => { revoked.push(url) }
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
  document.body.replaceChildren()
})

describe('how a clip is drawn', () => {
  it('a voice note is one line with its length', async () => {
    const note = await clip('audio/mp4', 42, 'the first third')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note]))
    await drawn(node)
    expect(node.dataset['kind']).toBe('voice')
    expect(part(node, 'name').textContent).toBe('Voice note')
    expect(part(node, 'time').textContent).toBe('0:42')
    expect(part(node, 'play').contains(part(node, 'line'))).toBe(true)
    expect(part(node, 'play').getAttribute('aria-label')).toBe('Voice note. Play, 0:42')
    shown.drop()
  })

  it('a video is its still with its length, and the still is the one its record names', async () => {
    const film = await clip('video/mp4', 12, 'the foot, lit', 'a picture of the foot')
    const shown = new ClipsShown()
    const stills: ShownClip[] = []
    const node = shown.node(film.sig, reader([film], { still: async record => { stills.push(record); return film.still } }))
    await drawn(node)
    expect(node.dataset['kind']).toBe('video')
    expect(part(node, 'time').textContent).toBe('0:12')
    expect(part(node, 'play').getAttribute('aria-label')).toBe('Video. Play, 0:12')
    await vi.waitFor(() => expect(part(node, 'still')).not.toBeNull())
    expect(stills).toEqual([film.record])
    expect(made).toEqual([film.still])

    // A picture that does not hash to the name is not shown.
    const other = await clip('video/mp4', 9, 'the band', 'a picture of the band')
    const lying = shown.node(other.sig, reader([other], { still: async () => new Blob([bytesOf('something else', 32)]) }))
    await drawn(lying)
    await pause()
    expect(part(lying, 'still')).toBeNull()
    shown.drop()
  })

  it('reads the record once, and not at all where it is handed in', async () => {
    const note = await clip('audio/mpeg', 7, 'handed in')
    const shown = new ClipsShown()
    const asks = reader([note], { record: note.record })
    const node = shown.node(note.sig, asks)
    await drawn(node)
    expect(asks.reads).toEqual([])
    expect(part(node, 'time').textContent).toBe('0:07')
    shown.drop()
  })

  it('says so when its record cannot be had, and a press asks again', async () => {
    const note = await clip('audio/mp4', 5, 'late')
    const shown = new ClipsShown()
    const held: Made[] = []
    const asks = reader(held)
    const node = shown.node(note.sig, asks)
    await drawn(node)
    expect(state(node)).toBe('failed')
    expect(part(node, 'say').textContent).toBe('This could not be reached. Try again in a moment.')
    expect(part(node, 'play').textContent).toBe('Try again')
    held.push(note)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(asks.reads).toEqual([note.sig, note.sig])
    expect(part(node, 'say').textContent).toBe('')
    expect(play).not.toHaveBeenCalled()
    shown.drop()
  })
})

describe('nothing plays, and nothing is fetched, without a press', () => {
  it('drawing a clip asks for no media and plays nothing', async () => {
    const note = await clip('audio/mp4', 42, 'quiet'), film = await clip('video/mp4', 12, 'still', 'its picture')
    const shown = new ClipsShown()
    const asks = reader([note, film], { still: async () => film.still })
    const nodes = [shown.node(note.sig, asks), shown.node(film.sig, asks)]
    document.body.append(...nodes)
    await Promise.all(nodes.map(drawn))
    await pause()
    expect(asks.fetched).toEqual([])
    expect(play).not.toHaveBeenCalled()
    // Not by being asked for again, by a redraw, by being hidden or by being told to stop either.
    shown.node(note.sig, asks)
    shown.stop()
    document.dispatchEvent(new Event('visibilitychange'))
    await pause()
    expect(asks.fetched).toEqual([])
    expect(play).not.toHaveBeenCalled()
    shown.drop()
  })

  it('a press fetches it, checks it, and plays it as the type its record wrote down', async () => {
    const note = await clip('audio/mp4', 42, 'pressed')
    const shown = new ClipsShown()
    const asks = reader([note])
    const node = shown.node(note.sig, asks)
    await drawn(node)
    press(node)
    expect(state(node)).toBe('getting')
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    expect(asks.fetched).toEqual([note.record])
    expect(play).toHaveBeenCalledTimes(1)
    // No host said what the bytes are: the record does.
    expect(made).toHaveLength(1)
    expect(made[0]!.type).toBe('audio/mp4')
    expect(made[0]!.size).toBe(note.record.bytes)
    expect((play.mock.contexts[0] as HTMLMediaElement).src).toBe('blob:clip-1')
    expect(part(node, 'play').getAttribute('aria-label')).toBe('Voice note. Pause')
    shown.drop()
  })

  it('takes what a reader answers with its reason', async () => {
    const note = await clip('audio/mp4', 4, 'answered in full')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { answer: one => ({ ok: true, blob: one.media }) }))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    expect(play).toHaveBeenCalledTimes(1)
    shown.drop()
  })

  it('a press on what plays pauses it, and the next plays on without fetching again', async () => {
    const film = await clip('video/mp4', 12, 'paused')
    const shown = new ClipsShown()
    const asks = reader([film])
    const node = shown.node(film.sig, asks)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    press(node)
    expect(state(node)).toBe('paused')
    expect(stopped).toHaveBeenCalledTimes(1)
    press(node)
    expect(state(node)).toBe('playing')
    expect(play).toHaveBeenCalledTimes(2)
    expect(asks.fetched).toHaveLength(1)
    expect(made).toHaveLength(1)
    shown.drop()
  })
})

describe('what plays is what the record names', () => {
  it.each([
    ['other bytes of the same length', (one: Made): Blob => new Blob([bytesOf('not what was recorded', one.record.bytes)])],
    ['more bytes than it says', (one: Made): Blob => new Blob([one.media, bytesOf('and a tail')])],
    ['nothing', (): null => null],
  ])('a host that sends %s is not played', async (_what, answer) => {
    const note = await clip('audio/mp4', 9, 'checked')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { answer }))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe('This could not be reached. Try again in a moment.')
    expect(play).not.toHaveBeenCalled()
    expect(made).toEqual([])
    shown.drop()
  })

  it('a clip that was never sent says so, and never to try again in a moment', async () => {
    const note = await clip('audio/mp4', 9, 'left behind')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { answer: () => ({ ok: false, why: 'absent' }) }))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe('This was not sent with the entry, so it cannot be played here.')
    expect(play).not.toHaveBeenCalled()
    shown.drop()
  })

  it('a device that cannot play the type is told so before anything is fetched', async () => {
    plays.mockImplementation(() => '')
    const film = await clip('video/webm', 12, 'on an iPhone')
    const shown = new ClipsShown()
    const asks = reader([film])
    const node = shown.node(film.sig, asks)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe('This device cannot play it.')
    expect(asks.fetched).toEqual([])
    expect(play).not.toHaveBeenCalled()
    shown.drop()
  })

  it('a film from a phone is tried as an MP4 where the browser does not know its own name for it', async () => {
    plays.mockImplementation(type => (type === 'video/quicktime' ? '' : 'maybe'))
    const film = await clip('video/quicktime', 12, 'from a phone')
    const shown = new ClipsShown()
    const node = shown.node(film.sig, reader([film]))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    expect(made[0]!.type).toBe('video/mp4')
    shown.drop()
  })

  it('says so when the device gives up on it', async () => {
    play.mockImplementation(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotSupportedError' })))
    const note = await clip('audio/mp4', 9, 'unplayable')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note]))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe('This device cannot play it.')
    shown.drop()
  })

  it('waits ready where the browser wants the press again, and that press plays it', async () => {
    play.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })))
    const note = await clip('audio/mp4', 9, 'ready')
    const shown = new ClipsShown()
    const asks = reader([note])
    const node = shown.node(note.sig, asks)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('paused'))
    expect(part(node, 'say').textContent).toBe('')
    press(node)
    expect(state(node)).toBe('playing')
    expect(play).toHaveBeenCalledTimes(2)
    expect(asks.fetched).toHaveLength(1)
    shown.drop()
  })

  it('gives a host 15 seconds and a second for every 100 KB, then stops asking', async () => {
    const note = await clip('audio/mp4', 9, 'slow')
    const record: ShownClip = { ...note.record, bytes: 250_000 }
    const shown = new ClipsShown()
    const asks = reader([], {
      record,
      media: (_record, options) => new Promise<ShownMedia>(done => {
        asks.signals.push(options.signal!)
        options.signal!.addEventListener('abort', () => done(null))
      }),
    })
    const node = shown.node(note.sig, asks)
    await drawn(node)
    vi.useFakeTimers()
    press(node)
    expect(state(node)).toBe('getting')
    expect(part(node, 'say').textContent).toBe('')
    await vi.advanceTimersByTimeAsync(400)
    expect(part(node, 'say').textContent).toBe('Getting it…')
    await vi.advanceTimersByTimeAsync(17_500)
    expect(asks.signals[0]!.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(asks.signals[0]!.aborted).toBe(true)
    expect(state(node)).toBe('failed')
    expect(part(node, 'say').textContent).toBe('This could not be reached. Try again in a moment.')
    shown.drop()
  })
})

describe('one clip plays at a time', () => {
  it('a press on another silences the one that was playing', async () => {
    const first = await clip('audio/mp4', 20, 'first'), second = await clip('video/mp4', 12, 'second')
    const shown = new ClipsShown()
    const asks = reader([first, second])
    const one = shown.node(first.sig, asks), two = shown.node(second.sig, asks)
    await Promise.all([drawn(one), drawn(two)])
    press(one)
    await vi.waitFor(() => expect(state(one)).toBe('playing'))
    press(two)
    expect(state(one)).toBe('paused')
    expect(stopped).toHaveBeenCalledTimes(1)
    expect(stopped.mock.contexts[0]).toBe(play.mock.contexts[0])
    await vi.waitFor(() => expect(state(two)).toBe('playing'))
    expect(shown.playing).toBe(true)
    expect([state(one), state(two)].filter(each => each === 'playing')).toHaveLength(1)
    shown.drop()
  })

  it('also across two journals on one page', async () => {
    const first = await clip('audio/mp4', 20, 'here'), second = await clip('audio/mp4', 12, 'there')
    const here = new ClipsShown(), there = new ClipsShown()
    const one = here.node(first.sig, reader([first])), two = there.node(second.sig, reader([second]))
    await Promise.all([drawn(one), drawn(two)])
    press(one)
    await vi.waitFor(() => expect(state(one)).toBe('playing'))
    press(two)
    await vi.waitFor(() => expect(state(two)).toBe('playing'))
    expect(state(one)).toBe('paused')
    here.drop()
    there.drop()
  })

  it('whichever plays is silenced from anywhere on the page: a recording asks for it before it starts', async () => {
    const first = await clip('audio/mp4', 20, 'heard')
    const shown = new ClipsShown()
    const one = shown.node(first.sig, reader([first]))
    await drawn(one)
    silenceClips()
    expect(stopped).not.toHaveBeenCalled()
    press(one)
    await vi.waitFor(() => expect(state(one)).toBe('playing'))
    silenceClips()
    expect(state(one)).toBe('paused')
    expect(shown.playing).toBe(false)
    silenceClips()
    expect(state(one)).toBe('paused')
    shown.drop()
  })

  it('a clip still on its way when another is pressed never starts', async () => {
    const first = await clip('audio/mp4', 20, 'slow'), second = await clip('audio/mp4', 12, 'quick')
    let arrive = (): void => {}
    const shown = new ClipsShown()
    const one = shown.node(first.sig, reader([first], { answer: made => new Promise<ShownMedia>(done => { arrive = () => done(made.media) }) }))
    const two = shown.node(second.sig, reader([second]))
    await Promise.all([drawn(one), drawn(two)])
    press(one)
    expect(state(one)).toBe('getting')
    press(two)
    await vi.waitFor(() => expect(state(two)).toBe('playing'))
    expect(state(one)).toBe('idle')
    arrive()
    await pause()
    expect(state(one)).toBe('idle')
    expect(play).toHaveBeenCalledTimes(1)
    expect(made).toHaveLength(1)
    shown.drop()
  })
})

describe('the same element for the same clip', () => {
  it('answers the element it answered before, playing as it was', async () => {
    const note = await clip('audio/mp4', 42, 'redrawn')
    const shown = new ClipsShown()
    const asks = reader([note])
    const node = shown.node(note.sig, asks)
    const page = document.createElement('div')
    document.body.appendChild(page)
    page.appendChild(node)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))

    // The page redraws: everything on it is taken out and put back.
    page.replaceChildren()
    const again = shown.node(note.sig, reader([note]))
    page.appendChild(again)
    expect(again).toBe(node)
    expect(state(again)).toBe('playing')
    expect(asks.reads).toEqual([note.sig])
    expect(stopped).not.toHaveBeenCalled()
    expect(play).toHaveBeenCalledTimes(1)
    shown.drop()
  })

  it('what is pressed is never taken out while the clip is drawn, so a key resting on it rests on it still', async () => {
    const voice = await clip('audio/mp4', 20, 'said'), film = await clip('video/mp4', 9, 'filmed')
    const shown = new ClipsShown()
    for (const made of [voice, film]) {
      const node = shown.node(made.sig, reader([made]))
      document.body.appendChild(node)
      const button = part(node, 'play')
      const taken: Node[] = []
      const watch = new MutationObserver(changes => { for (const change of changes) taken.push(...change.removedNodes) })
      watch.observe(node, { childList: true })
      button.focus()
      await drawn(node)
      await pause()
      watch.disconnect()
      expect(taken).not.toContain(button)
      expect(part(node, 'play')).toBe(button)
      expect(document.activeElement).toBe(button)
    }
    shown.drop()
  })

  it('follows what it is asked with the latest time', async () => {
    const note = await clip('audio/mp4', 42, 'asked again')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note]))
    await drawn(node)
    expect(part(node, 'off').hidden).toBe(true)
    const off = vi.fn()
    expect(shown.node(note.sig, reader([note], { off }))).toBe(node)
    expect(part(node, 'off').hidden).toBe(false)
    press(node, 'off')
    expect(off).toHaveBeenCalledWith(note.sig)
    shown.drop()
  })

  it('another clip is another element', async () => {
    const one = await clip('audio/mp4', 4, 'one'), two = await clip('audio/mp4', 4, 'two')
    const shown = new ClipsShown()
    const asks = reader([one, two])
    expect(shown.node(one.sig, asks)).not.toBe(shown.node(two.sig, asks))
    shown.drop()
  })
})

describe('the element keeps its own clicks', () => {
  it('a press on the clip, on its ×, on Undo or beside them never reaches the page under it', async () => {
    const note = await clip('audio/mp4', 42, 'its own'), film = await clip('video/mp4', 12, 'its own too')
    const shown = new ClipsShown()
    const asks = reader([note, film], { off: () => {}, back: () => {} })
    const page = document.createElement('div')
    const heard = vi.fn()
    page.addEventListener('click', heard)
    document.body.appendChild(page)
    const nodes = [shown.node(note.sig, asks), shown.node(film.sig, asks)]
    page.append(...nodes)
    await Promise.all(nodes.map(drawn))
    for (const node of nodes) {
      press(node)
      await vi.waitFor(() => expect(state(node)).toBe('playing'))
      press(node)
      node.click()
      part(node, 'say').click()
      press(node, 'off')
      await vi.waitFor(() => expect(state(node)).toBe('off'))
      press(node, 'undo')
      await vi.waitFor(() => expect(state(node)).not.toBe('off'))
    }
    expect(heard).not.toHaveBeenCalled()
    // The page still hears a press beside the clip.
    page.click()
    expect(heard).toHaveBeenCalledTimes(1)
    shown.drop()
  })
})

describe('it falls silent', () => {
  const playing = async (): Promise<{ shown: ClipsShown; node: HTMLElement; asks: Reader }> => {
    const note = await clip('audio/mp4', 42, 'silenced')
    const shown = new ClipsShown()
    const asks = reader([note])
    const node = shown.node(note.sig, asks)
    document.body.appendChild(node)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    return { shown, node, asks }
  }

  it('when it is told to stop', async () => {
    const { shown, node } = await playing()
    shown.stop()
    expect(state(node)).toBe('paused')
    expect(stopped).toHaveBeenCalledTimes(1)
    expect(shown.playing).toBe(false)
    shown.drop()
  })

  it('when the page is hidden, and when it is left', async () => {
    for (const leave of ['hidden', 'pagehide'] as const) {
      const { shown, node } = await playing()
      if (leave === 'hidden') {
        document.dispatchEvent(new Event('visibilitychange'))
        expect(state(node)).toBe('playing')
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
        document.dispatchEvent(new Event('visibilitychange'))
      } else {
        window.dispatchEvent(new Event('pagehide'))
      }
      expect(state(node)).toBe('paused')
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      shown.drop()
    }
  })

  it('a press that has not played yet is forgotten by a stop', async () => {
    const note = await clip('audio/mp4', 42, 'forgotten')
    let arrive = (): void => {}
    const shown = new ClipsShown()
    const asks = reader([note], { answer: made => new Promise<ShownMedia>(done => { arrive = () => done(made.media) }) })
    const node = shown.node(note.sig, asks)
    await drawn(node)
    press(node)
    expect(state(node)).toBe('getting')
    shown.stop()
    expect(state(node)).toBe('idle')
    expect(asks.signals[0]!.aborted).toBe(true)
    arrive()
    await pause()
    expect(play).not.toHaveBeenCalled()
    expect(state(node)).toBe('idle')
    shown.drop()
  })

  it('when something else pauses it, it shows as paused', async () => {
    const { shown, node } = await playing()
    const media = play.mock.contexts[0] as HTMLMediaElement
    media.dispatchEvent(new Event('pause'))
    expect(state(node)).toBe('paused')
    shown.drop()
  })

  it('fills its line as it plays, and is at its start again when it ends', async () => {
    const { shown, node } = await playing()
    const media = play.mock.contexts[0] as HTMLMediaElement
    Object.defineProperty(media, 'currentTime', { configurable: true, writable: true, value: 21 })
    media.dispatchEvent(new Event('timeupdate'))
    expect(node.style.getPropertyValue('--at')).toBe('0.5')
    media.dispatchEvent(new Event('ended'))
    expect(state(node)).toBe('idle')
    expect(node.style.getPropertyValue('--at')).toBe('0')
    expect(shown.playing).toBe(false)
    shown.drop()
  })

  it('lets everything go when it is dropped, and leaves the page as it found it', async () => {
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    const { shown, node } = await playing()
    shown.drop()
    expect(stopped).toHaveBeenCalledTimes(1)
    expect(revoked).toEqual(['blob:clip-1'])
    expect(node.isConnected).toBe(false)
    expect(removed.mock.calls.filter(call => call[0] === 'visibilitychange')).toHaveLength(added.mock.calls.filter(call => call[0] === 'visibilitychange').length)
    expect(added.mock.calls.filter(call => call[0] === 'visibilitychange')).toHaveLength(1)
    // And nothing of it answers any more.
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(stopped).toHaveBeenCalledTimes(1)
  })
})

describe('taking a clip off', () => {
  it('has no × where nothing takes it off', async () => {
    const note = await clip('audio/mp4', 42, 'read only')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note]))
    await drawn(node)
    expect(part(node, 'off').hidden).toBe(true)
    shown.drop()
  })

  it('says "Taken off." with Undo in its place, and Undo puts it back', async () => {
    const note = await clip('audio/mp4', 42, 'taken off')
    const shown = new ClipsShown()
    const off = vi.fn(), back = vi.fn()
    const node = shown.node(note.sig, reader([note], { off, back }))
    document.body.appendChild(node)
    await drawn(node)
    expect(part(node, 'off').getAttribute('aria-label')).toBe('Take it off: Voice note')
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    part(node, 'off').focus()
    press(node, 'off')
    // It is silent at once, and says so in its own place.
    expect(stopped).toHaveBeenCalledTimes(1)
    expect(state(node)).toBe('off')
    expect(off).toHaveBeenCalledWith(note.sig)
    expect(part(node, 'gone-said').textContent).toBe('Taken off.')
    expect(part(node, 'undo').textContent).toBe('Undo')
    expect(document.activeElement).toBe(part(node, 'undo'))
    expect(shown.gone()).toEqual([note.sig])
    // Redrawn, it is still the same line.
    expect(shown.node(note.sig, reader([note], { off, back }))).toBe(node)
    expect(state(node)).toBe('off')

    press(node, 'undo')
    await vi.waitFor(() => expect(state(node)).toBe('paused'))
    expect(back).toHaveBeenCalledWith(note.sig)
    expect(shown.gone()).toEqual([])
    expect(document.activeElement).toBe(part(node, 'play'))
    expect(play).toHaveBeenCalledTimes(1)
    shown.drop()
  })

  it('keeps the keys through the redraw a page makes when a clip is taken off, and when it is put back', async () => {
    const made = await clip('audio/mp4', 20, 'said')
    const shown = new ClipsShown()
    const page = document.createElement('div')
    document.body.appendChild(page)
    const other = document.createElement('button')
    document.body.appendChild(other)
    let asks: ShownAsk
    // A page that draws itself again the hard way: everything out, the keys lost, everything in again.
    const redraw = (): void => {
      const lost = page.contains(document.activeElement)
      page.replaceChildren()
      if (lost) (document.activeElement as HTMLElement | null)?.blur()
      page.appendChild(shown.node(made.sig, asks))
    }
    asks = reader([made], { off: () => { queueMicrotask(redraw) }, back: () => { redraw() } })
    const node = shown.node(made.sig, asks)
    page.appendChild(node)
    await drawn(node)
    part(node, 'off').focus()
    press(node, 'off')
    await vi.waitFor(() => expect(document.activeElement).toBe(part(node, 'undo')))
    await pause(200)
    expect(document.activeElement).toBe(part(node, 'undo'))
    press(node, 'undo')
    await vi.waitFor(() => expect(document.activeElement).toBe(part(node, 'play')))

    // Keys that went somewhere on purpose are never fetched back.
    part(node, 'off').focus()
    press(node, 'off')
    other.focus()
    await pause(200)
    expect(document.activeElement).toBe(other)
    shown.drop()
  })

  it('a page that puts the element back while keys rest on it finds them on it after', async () => {
    const made = await clip('audio/mp4', 20, 'said')
    const shown = new ClipsShown()
    const page = document.createElement('div')
    document.body.appendChild(page)
    const asks = reader([made])
    const node = shown.node(made.sig, asks)
    page.appendChild(node)
    await drawn(node)
    part(node, 'play').focus()
    const again = shown.node(made.sig, asks)
    page.replaceChildren()
    ;(document.activeElement as HTMLElement | null)?.blur()
    page.appendChild(again)
    expect(document.activeElement).not.toBe(part(node, 'play'))
    await vi.waitFor(() => expect(document.activeElement).toBe(part(node, 'play')))
    shown.drop()
  })

  it('on a published entry says the copies on the site stay there', async () => {
    const note = await clip('audio/mp4', 42, 'published')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { off: () => {}, posted: true }))
    await drawn(node)
    press(node, 'off')
    expect(part(node, 'gone-said').textContent).toBe('Taken off. Copies already on the site stay there.')
    // Nothing brings it back: no Undo is offered.
    expect(part(node, 'undo').hidden).toBe(true)
    shown.drop()
  })

  it('stays as it was where the entry could not let it go, or could not take it back', async () => {
    const note = await clip('audio/mp4', 42, 'stubborn')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { off: async () => false }))
    await drawn(node)
    press(node, 'off')
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(shown.gone()).toEqual([])

    shown.node(note.sig, reader([note], { off: () => {}, back: () => { throw new Error('no') } }))
    press(node, 'off')
    expect(state(node)).toBe('off')
    press(node, 'undo')
    await pause()
    expect(state(node)).toBe('off')
    shown.drop()
  })

  it('one clip let go is not shown any more, and the others are', async () => {
    const one = await clip('audio/mp4', 4, 'let go'), two = await clip('audio/mp4', 4, 'kept')
    const shown = new ClipsShown()
    const asks = reader([one, two])
    const first = shown.node(one.sig, asks), second = shown.node(two.sig, asks)
    document.body.append(first, second)
    await Promise.all([drawn(first), drawn(second)])
    shown.forget(one.sig)
    expect(first.isConnected).toBe(false)
    expect(second.isConnected).toBe(true)
    expect(shown.node(one.sig, asks)).not.toBe(first)
    shown.drop()
  })
})

describe('taken off is said, not only shown', () => {
  it('"Taken off." is a status written when the clip goes, and "Undo", where the keys land, is named for the clip and described by it', async () => {
    const note = await clip('audio/mp4', 42, 'heard')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { off: () => {}, back: () => {} }))
    document.body.appendChild(node)
    await drawn(node)
    const status = part(node, 'gone-said'), undo = part(node, 'undo')
    expect(status.getAttribute('role')).toBe('status')
    // Nothing is said while it is not so.
    expect(status.textContent).toBe('')
    part(node, 'off').focus()
    press(node, 'off')
    expect(status.textContent).toBe('Taken off.')
    // The keys land on "Undo": what is heard there is which clip, and what happened to it.
    expect(document.activeElement).toBe(undo)
    expect(undo.getAttribute('aria-label')).toBe('Undo: Voice note')
    expect(undo.textContent).toBe('Undo')
    const described = undo.getAttribute('aria-describedby')
    expect(described).toBeTruthy()
    expect(document.getElementById(described!)).toBe(status)
    // Put back, the status says nothing again, so the next time is a new saying.
    press(node, 'undo')
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(status.textContent).toBe('')
    press(node, 'off')
    expect(status.textContent).toBe('Taken off.')
    shown.drop()
  })

  it('each clip\'s "Undo" points at its own status, and a video says it is a video', async () => {
    const note = await clip('audio/mp4', 4, 'one'), film = await clip('video/mp4', 9, 'two')
    const shown = new ClipsShown()
    const asks = reader([note, film], { off: () => {}, back: () => {}, posted: true })
    const first = shown.node(note.sig, asks), second = shown.node(film.sig, asks)
    document.body.append(first, second)
    await Promise.all([drawn(first), drawn(second)])
    const ids = [first, second].map(node => part(node, 'undo').getAttribute('aria-describedby'))
    expect(new Set(ids).size).toBe(2)
    expect(ids.map(id => document.getElementById(id!))).toEqual([part(first, 'gone-said'), part(second, 'gone-said')])
    press(second, 'off')
    expect(part(second, 'undo').getAttribute('aria-label')).toBe('Undo: Video')
    expect(part(second, 'gone-said').textContent).toBe('Taken off. Copies already on the site stay there.')
    expect(part(first, 'gone-said').textContent).toBe('')
    shown.drop()
  })
})

describe('what can no longer be put back is let go', () => {
  it('a clip taken off is told when it is let go, with its "Undo": not before, and never one that was put back', async () => {
    const off = await clip('audio/mp4', 4, 'off'), back = await clip('audio/mp4', 4, 'back'), kept = await clip('audio/mp4', 4, 'kept')
    const shown = new ClipsShown()
    const gone: string[][] = []
    const asks = reader([off, back, kept], { off: () => {}, back: () => {}, gone: sigs => { gone.push([...sigs]) } })
    const nodes = [off, back, kept].map(one => shown.node(one.sig, asks))
    document.body.append(...nodes)
    await Promise.all(nodes.map(drawn))
    press(nodes[0]!, 'off')
    press(nodes[1]!, 'off')
    press(nodes[1]!, 'undo')
    await vi.waitFor(() => expect(state(nodes[1]!)).toBe('idle'))
    // Its "Undo" is still on the page: it is kept.
    expect(gone).toEqual([])
    shown.drop()
    expect(gone).toEqual([[off.sig]])
    shown.drop()
    expect(gone).toEqual([[off.sig]])
  })

  it('one clip let go by itself is told too, and whoever is told may fail', async () => {
    const note = await clip('audio/mp4', 4, 'one')
    const shown = new ClipsShown()
    const gone = vi.fn(() => { throw new Error('the store is away') })
    const node = shown.node(note.sig, reader([note], { off: () => {}, back: () => {}, gone }))
    document.body.appendChild(node)
    await drawn(node)
    press(node, 'off')
    shown.forget(note.sig)
    expect(gone).toHaveBeenCalledTimes(1)
    expect(gone).toHaveBeenCalledWith([note.sig])
    expect(node.isConnected).toBe(false)
    shown.drop()
    expect(gone).toHaveBeenCalledTimes(1)
  })

  it('a clip the entry would not let go is not told', async () => {
    const note = await clip('audio/mp4', 4, 'stays')
    const shown = new ClipsShown()
    const gone = vi.fn()
    const node = shown.node(note.sig, reader([note], { off: async () => false, back: () => {}, gone }))
    await drawn(node)
    press(node, 'off')
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    shown.drop()
    expect(gone).not.toHaveBeenCalled()
  })
})

// ── a press made elsewhere, and what a clip is said to be (the bar) ────────

describe('a press on the clip made elsewhere is the press of its own play button', () => {
  /** Everything of a clip that someone could see or hear change: its state, what it says, what its button is called, and whether a line shows. */
  const told = (node: HTMLElement): unknown => ({
    kind: node.dataset['kind'], state: state(node), say: part(node, 'say').textContent,
    called: part(node, 'play').getAttribute('aria-label'), busy: part(node, 'play').getAttribute('aria-busy'),
  })

  it('answers false for a clip nobody asked for, and for one let go: nothing is read, fetched or played', async () => {
    const note = await clip('audio/mp4', 42, 'never asked for')
    const shown = new ClipsShown()
    const asks = reader([note])
    expect(shown.press(note.sig)).toBe(false)
    expect(shown.press('not a clip at all')).toBe(false)
    const node = shown.node(note.sig, asks)
    await drawn(node)
    shown.forget(note.sig)
    expect(shown.press(note.sig)).toBe(false)
    await pause()
    expect(asks.fetched).toEqual([])
    expect(play).not.toHaveBeenCalled()
    expect(document.querySelectorAll(`.${CLIP_CLASS}`)).toHaveLength(0)
    shown.drop()
  })

  it.each([
    ['a voice note', 'audio/mp4'],
    ['a video', 'video/mp4'],
  ])('plays %s step for step as its own button does: fetched once, checked, played, pressed again to pause, and on again', async (_what, type) => {
    /** One clip pressed three times, one way: what is so in the very turn of each press, and what it comes to. */
    const walk = async (said: string, pressed: (shown: ClipsShown, one: Made, node: HTMLElement) => void) => {
      const one = await clip(type, 12, said)
      const shown = new ClipsShown()
      const asks = reader([one])
      const node = shown.node(one.sig, asks)
      await drawn(node)
      const steps: unknown[] = []
      for (const comes of ['playing', 'paused', 'playing']) {
        pressed(shown, one, node)
        steps.push(told(node))
        await vi.waitFor(() => expect(state(node)).toBe(comes))
        steps.push(told(node))
      }
      const seen = { steps, fetched: asks.fetched.length, record: asks.fetched[0] === one.record, plays: play.mock.calls.length, pauses: stopped.mock.calls.length, made: made.map(blob => blob.type) }
      shown.drop()
      play.mockClear(); stopped.mockClear(); made.length = 0
      return seen
    }
    const own = await walk('by its own button', (_shown, _one, node) => press(node))
    const handed = await walk('from its icon', (shown, one) => { expect(shown.press(one.sig)).toBe(true) })
    expect(handed).toEqual(own)
    // And that is: fetched once, believed by its record, played as the type the record wrote down, paused once, played on with nothing fetched again.
    expect(handed).toMatchObject({ fetched: 1, record: true, plays: 2, pauses: 1, made: [type] })
    expect(handed.steps).toHaveLength(6)
  })

  it('is one at a time like any press: it silences the clip that was playing, and a press on another silences it', async () => {
    const first = await clip('audio/mp4', 20, 'the note'), second = await clip('video/mp4', 12, 'the film')
    const shown = new ClipsShown()
    const asks = reader([first, second])
    const one = shown.node(first.sig, asks), two = shown.node(second.sig, asks)
    await Promise.all([drawn(one), drawn(two)])
    press(one)
    await vi.waitFor(() => expect(state(one)).toBe('playing'))
    expect(shown.press(second.sig)).toBe(true)
    expect(state(one)).toBe('paused')
    await vi.waitFor(() => expect(state(two)).toBe('playing'))
    expect(shown.press(first.sig)).toBe(true)
    expect([state(one), state(two)]).toEqual(['playing', 'paused'])
    // And `stop()` silences what such a press started, as it does any other.
    shown.stop()
    expect([state(one), state(two), shown.playing]).toEqual(['paused', 'paused', false])
    shown.drop()
  })

  it('silence asked of one clip by name leaves whatever else plays playing; let go, they can be asked for again', async () => {
    const first = await clip('audio/mp4', 20, 'the note'), second = await clip('video/mp4', 12, 'the film')
    const shown = new ClipsShown()
    const asks = reader([first, second])
    const one = shown.node(first.sig, asks), two = shown.node(second.sig, asks)
    await Promise.all([drawn(one), drawn(two)])
    press(one)
    await vi.waitFor(() => expect(state(one)).toBe('playing'))
    // The video was put out of sight (what covered the viewport was closed): the voice note is not its business.
    shown.stop(second.sig)
    expect([state(one), state(two), shown.playing]).toEqual(['playing', 'idle', true])
    // A name nobody was asked for silences nothing.
    shown.stop('f'.repeat(64))
    expect(state(one)).toBe('playing')
    shown.stop(first.sig)
    expect([state(one), shown.playing]).toEqual(['paused', false])
    // Let go (the entry they were shown in was turned from), each is made anew when asked for, and plays.
    shown.drop()
    const again = shown.node(first.sig, asks)
    expect(again).not.toBe(one)
    await drawn(again)
    press(again)
    await vi.waitFor(() => expect(state(again)).toBe('playing'))
    // And a hidden tab still silences it: what listens for that was put back.
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(state(again)).toBe('paused')
    delete (document as { visibilityState?: unknown }).visibilityState
    shown.drop()
  })

  it('changes nothing of the clip itself: the same element, the same parts, no click sent through the page, the keys where they were', async () => {
    const note = await clip('audio/mp4', 42, 'in the bar')
    const shown = new ClipsShown()
    const asks = reader([note])
    const node = shown.node(note.sig, asks)
    const holder = document.createElement('div'), icon = document.createElement('button')
    holder.append(node)
    document.body.append(icon, holder)
    await drawn(node)
    const parts = (): string[] => [...node.querySelectorAll('*')].map(each => `${each.tagName}.${each.getAttribute('class') ?? ''}`)
    const before = parts(), button = part(node, 'play')
    const clicks: EventTarget[] = []
    for (const where of [document, holder, node, button]) where.addEventListener('click', event => clicks.push(event.target!), true)
    icon.focus()
    expect(shown.press(note.sig)).toBe(true)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    expect(clicks, 'a press handed on is no click anywhere').toEqual([])
    expect(document.activeElement, 'the keys stay on the icon that was pressed').toBe(icon)
    expect(shown.node(note.sig, asks)).toBe(node)
    expect(node.matches(`span.${CLIP_CLASS}[data-kind="voice"][data-state="playing"]`)).toBe(true)
    expect(part(node, 'play')).toBe(button)
    expect(button.matches(`button.${CLIP_CLASS}-play`)).toBe(true)
    // An audio element is never put in the page; a voice note's parts are the ones it was drawn with.
    expect(parts()).toEqual(before)
    shown.drop()
  })

  it('on a clip whose record could not be had it asks again, as its button does, and plays nothing', async () => {
    const note = await clip('audio/mp4', 5, 'late again')
    const shown = new ClipsShown()
    const held: Made[] = []
    const asks = reader(held)
    const node = shown.node(note.sig, asks)
    await drawn(node)
    expect(state(node)).toBe('failed')
    held.push(note)
    expect(shown.press(note.sig)).toBe(true)
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(asks.reads).toEqual([note.sig, note.sig])
    expect(asks.fetched).toEqual([])
    expect(play).not.toHaveBeenCalled()
    shown.drop()
  })

  it('does nothing to a clip that is being read, is on its way, or was taken off', async () => {
    const note = await clip('audio/mp4', 9, 'not now')
    const shown = new ClipsShown()
    let send: (media: Blob) => void = () => {}
    const asks = reader([note], { answer: () => new Promise<Blob>(done => { send = done }), off: () => {}, back: () => {} })
    const node = shown.node(note.sig, asks)
    // Still being read: there is nothing to play yet.
    expect(state(node)).toBe('reading')
    expect(shown.press(note.sig)).toBe(true)
    await drawn(node)
    expect([state(node), asks.fetched.length]).toEqual(['idle', 0])
    // On its way: a second press asks for nothing more.
    shown.press(note.sig)
    expect(state(node)).toBe('getting')
    shown.press(note.sig)
    expect(asks.fetched).toHaveLength(1)
    send(note.media)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    // Taken off: it stays off and silent.
    press(node, 'off')
    expect(state(node)).toBe('off')
    const played = play.mock.calls.length
    expect(shown.press(note.sig)).toBe(true)
    await pause()
    expect(state(node)).toBe('off')
    expect(play).toHaveBeenCalledTimes(played)
    shown.drop()
  })
})

describe('what a clip is said to be', () => {
  it('is not known before its record is read, and then says which of the two it is and how long it runs', async () => {
    const note = await clip('audio/mpeg', 42, 'a note'), film = await clip('video/quicktime', 12, 'a film', 'its picture')
    const shown = new ClipsShown()
    let hand: () => void = () => {}
    const waits = new Promise<void>(done => { hand = done })
    const asks = reader([note, film])
    const read = asks.read
    asks.read = async sig => { await waits; return read(sig) }
    expect(shown.said(note.sig), 'never asked for').toBeUndefined()
    const one = shown.node(note.sig, asks), two = shown.node(film.sig, asks)
    expect([shown.said(note.sig), shown.said(film.sig)], 'asked for, not read yet').toEqual([undefined, undefined])
    hand()
    await Promise.all([drawn(one), drawn(two)])
    expect(shown.said(note.sig)).toEqual({ kind: 'voice', seconds: 42 })
    expect(shown.said(film.sig)).toEqual({ kind: 'video', seconds: 12 })
    // It is what the element itself says.
    expect([one.dataset['kind'], two.dataset['kind']]).toEqual(['voice', 'video'])
    expect(asks.fetched, 'saying it fetches nothing').toEqual([])
    shown.drop()
  })

  it('answers at once where the record is handed in, and nothing for one that could not be read', async () => {
    const note = await clip('audio/mp4', 7, 'handed in'), lost = await clip('audio/mp4', 3, 'lost')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { record: note.record }))
    const gone = shown.node(lost.sig, reader([]))
    await Promise.all([drawn(node), drawn(gone)])
    expect(shown.said(note.sig)).toEqual({ kind: 'voice', seconds: 7 })
    expect(state(gone)).toBe('failed')
    expect(shown.said(lost.sig)).toBeUndefined()
    shown.drop()
  })

  it('says the same whatever the clip is doing, and nothing once it is let go', async () => {
    const note = await clip('audio/mp4', 30, 'steady')
    const shown = new ClipsShown()
    const node = shown.node(note.sig, reader([note], { off: () => {}, back: () => {} }))
    await drawn(node)
    const said = { kind: 'voice', seconds: 30 }
    shown.press(note.sig)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    expect(shown.said(note.sig)).toEqual(said)
    shown.stop()
    expect(shown.said(note.sig)).toEqual(said)
    press(node, 'off')
    expect(state(node)).toBe('off')
    expect(shown.said(note.sig)).toEqual(said)
    shown.forget(note.sig)
    expect(shown.said(note.sig)).toBeUndefined()
    shown.drop()
    expect(shown.said(note.sig)).toBeUndefined()
  })
})

/** A picture as it is kept: no length, and a small copy where one is named. */
async function picture(said: string, small?: string): Promise<Made> {
  const media = bytesOf(`picture of ${said}`, 96)
  const copy = small ? bytesOf(small, 24) : undefined
  const record: ShownClip = {
    type: 'image/webp', bytes: media.byteLength, media: await sign(media),
    ...(copy ? { still: await sign(copy) } : {}),
  }
  return {
    sig: await sign(bytesOf(JSON.stringify(record))),
    record,
    media: new Blob([media]),
    ...(copy ? { still: new Blob([copy], { type: 'image/webp' }) } : {}),
  }
}

/** What a reader of small copies answers for these pictures, and what it was asked. */
const smalls = (clips: readonly Made[], asked: ShownClip[] = []): NonNullable<ShownAsk['still']> =>
  async record => { asked.push(record); return clips.find(one => one.record === record)?.still }
const image = (node: HTMLElement): HTMLImageElement | null => node.querySelector<HTMLImageElement>(`img.${CLIP_CLASS}-still`)
/** The browser has decoded it (nothing is loaded here): it is that wide and that tall. */
const loaded = (img: HTMLImageElement, width: number, height: number): void => {
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width })
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height })
  img.dispatchEvent(new Event('load'))
}
const LOOK = (): string => `${clipWord('picture')}. ${clipWord('picture.look')}`

describe('a picture', () => {
  it('is drawn with no time, no line and no mark, and is called what it is', async () => {
    const photo = await picture('the ash, long')
    const shown = new ClipsShown()
    const asks = reader([photo], { answer: () => null })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    expect(node.dataset['kind']).toBe('picture')
    expect(state(node)).toBe('idle')
    expect(part(node, 'time')).toBeNull()
    expect(part(node, 'line')).toBeNull()
    expect(part(node, 'mark')).toBeNull()
    expect(part(node, 'name').textContent).toBe(clipWord('picture'))
    expect(part(node, 'play').getAttribute('aria-label')).toBe(LOOK())
    expect(LOOK()).toBe('Picture. Look at the picture up close')
    // What is pressed, then the bin, what is said, and what stands in its place once it is off.
    expect([...node.children].map(one => one.className)).toEqual(['play', 'off', 'say', 'gone'].map(name => `${CLIP_CLASS}-${name}`))
    expect(part(node, 'play').parentElement).toBe(node)
    expect(node.querySelector('audio,video')).toBeNull()
    shown.drop()
  })

  it('shows its small copy only when it hashes to the name its record gives it, at its own shape', async () => {
    const photo = await picture('the band', 'the band, small')
    const shown = new ClipsShown()
    const asked: ShownClip[] = []
    const asks = reader([photo], { still: smalls([photo], asked) })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    await vi.waitFor(() => expect(image(node)).not.toBeNull())
    expect(asked).toEqual([photo.record])
    expect(made).toEqual([photo.still])
    // The picture itself was not read to draw it.
    expect(asks.fetched).toEqual([])
    const small = image(node)!
    expect(small.parentElement).toBe(part(node, 'play'))
    expect(small.alt).toBe('')
    expect('picture' in node.dataset).toBe(false)
    loaded(small, 480, 360)
    expect(node.style.getPropertyValue('--shape')).toBe('480/360')
    expect('picture' in node.dataset).toBe(true)
    expect('whole' in node.dataset).toBe(false)
    expect(part(node, 'play').getAttribute('aria-label')).toBe(LOOK())

    // One that does not hash to the name is not shown, and the picture is not read in its place.
    const other = await picture('the foot', 'the foot, small')
    const lies = reader([other], { still: async () => new Blob([bytesOf('something else', 24)]) })
    const lying = shown.node(other.sig, lies)
    await drawn(lying)
    await pause()
    expect(image(lying)).toBeNull()
    expect(lies.fetched).toEqual([])
    expect('picture' in lying.dataset).toBe(false)
    shown.drop()
  })

  it('one that names no small copy shows itself when it is drawn, and a press then reads nothing', async () => {
    const photo = await picture('a small one')
    const shown = new ClipsShown()
    const asks = reader([photo])
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    await vi.waitFor(() => expect(image(node)).not.toBeNull())
    expect(asks.fetched).toEqual([photo.record])
    // As the type its record wrote down.
    expect(made).toHaveLength(1)
    expect(made[0]!.type).toBe('image/webp')
    expect(made[0]!.size).toBe(photo.record.bytes)
    loaded(image(node)!, 300, 400)
    expect(node.style.getPropertyValue('--shape')).toBe('300/400')
    expect('picture' in node.dataset).toBe(true)
    expect('whole' in node.dataset).toBe(true)
    expect(part(node, 'play').getAttribute('aria-label')).toBe(clipWord('picture'))
    press(node)
    await pause()
    expect(asks.fetched).toHaveLength(1)
    expect(state(node)).toBe('idle')
    shown.drop()
  })

  it('one press reads it once and shows it as it was kept; a second reads nothing', async () => {
    const photo = await picture('the whole table', 'the table, small')
    const shown = new ClipsShown()
    const asks = reader([photo], { still: smalls([photo]) })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    await vi.waitFor(() => expect(image(node)).not.toBeNull())
    const small = image(node)!
    loaded(small, 480, 360)
    const button = part(node, 'play')

    press(node)
    await vi.waitFor(() => expect(image(node)).not.toBe(small))
    expect(asks.fetched).toEqual([photo.record])
    expect(state(node)).toBe('idle')
    const whole = image(node)!
    // One image, in the same button, which was never taken out.
    expect(node.querySelectorAll('img')).toHaveLength(1)
    expect(part(node, 'play')).toBe(button)
    expect(whole.parentElement).toBe(button)
    expect(made).toHaveLength(2)
    expect(made[1]!.type).toBe('image/webp')
    expect(made[1]!.size).toBe(photo.record.bytes)
    expect(whole.getAttribute('src')).toBe('blob:clip-2')
    // The small copy's bytes are let go once the picture stands in its place.
    expect(revoked).toEqual([])
    expect('whole' in node.dataset).toBe(false)
    loaded(whole, 2048, 1536)
    expect('whole' in node.dataset).toBe(true)
    expect('picture' in node.dataset).toBe(true)
    expect(node.style.getPropertyValue('--shape')).toBe('2048/1536')
    // Its name alone: there is nothing more to do with it, and it was never played.
    expect(button.getAttribute('aria-label')).toBe(clipWord('picture'))
    expect(button.getAttribute('aria-label')).not.toMatch(/0:\d\d/)

    press(node)
    shown.press(photo.sig)
    await pause()
    expect(asks.fetched).toHaveLength(1)
    expect(made).toHaveLength(2)
    expect(image(node)).toBe(whole)
    expect(state(node)).toBe('idle')
    // Nothing is played, and nothing that plays was made.
    expect(play).not.toHaveBeenCalled()
    expect(node.querySelector('audio,video')).toBeNull()
    shown.drop()
    expect(revoked.sort()).toEqual(['blob:clip-1', 'blob:clip-2'])
  })

  it('a press made elsewhere is the press of the picture itself', async () => {
    const photo = await picture('pressed in the bar', 'small')
    const shown = new ClipsShown()
    const asks = reader([photo], { still: smalls([photo]) })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    expect(shown.press(photo.sig)).toBe(true)
    await vi.waitFor(() => expect(asks.fetched).toEqual([photo.record]))
    await vi.waitFor(() => expect(image(node)?.getAttribute('src')).toBeTruthy())
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    loaded(image(node)!, 1000, 500)
    expect('whole' in node.dataset).toBe(true)
    // The small copy that arrives after is not drawn over the picture.
    await pause()
    expect(node.querySelectorAll('img')).toHaveLength(1)
    expect('whole' in node.dataset).toBe(true)
    shown.drop()
  })

  it('a voice note that plays is not stopped by it, nor by another picture', async () => {
    const note = await clip('audio/mp4', 42, 'playing on'), photo = await picture('looked at meanwhile', 'small')
    const shown = new ClipsShown()
    const asks = reader([note, photo], { still: smalls([photo]) })
    const voice = shown.node(note.sig, asks), node = shown.node(photo.sig, asks)
    await Promise.all([drawn(voice), drawn(node)])
    press(voice)
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    press(node)
    await vi.waitFor(() => expect(asks.fetched).toHaveLength(2))
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(state(voice)).toBe('playing')
    expect(stopped).not.toHaveBeenCalled()
    expect(shown.playing).toBe(true)
    // Nor does silence asked of everything that plays change what a picture shows.
    silenceClips()
    expect(state(voice)).toBe('paused')
    expect(state(node)).toBe('idle')
    // And a voice note pressed while a picture is read does not give the picture up.
    const second = await picture('read while it plays', 'small too')
    let hand: (blob: Blob) => void = () => {}
    const slow = reader([second], { answer: () => new Promise<ShownMedia>(done => { hand = done }) })
    const later = shown.node(second.sig, slow)
    await drawn(later)
    press(later)
    await vi.waitFor(() => expect(state(later)).toBe('getting'))
    press(voice)
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    expect(state(later)).toBe('getting')
    hand(second.media)
    await vi.waitFor(() => expect(state(later)).toBe('idle'))
    expect(image(later)).not.toBeNull()
    expect(state(voice)).toBe('playing')
    shown.drop()
  })

  it('says it is being got when it is slow, in the clips\' own word, and a stop gives the read up', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const photo = await picture('far away', 'small')
    const shown = new ClipsShown()
    const asks = reader([photo], { still: smalls([photo]), answer: () => new Promise<ShownMedia>(() => {}) })
    const node = shown.node(photo.sig, asks)
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('getting'))
    expect(part(node, 'play').getAttribute('aria-label')).toBe(`${clipWord('picture')}. ${clipWord('getting')}`)
    expect(part(node, 'play').getAttribute('aria-busy')).toBe('true')
    expect(part(node, 'say').textContent).toBe('')
    await vi.advanceTimersByTimeAsync(400)
    expect(part(node, 'say').textContent).toBe(clipWord('getting'))
    // Pressed while it is read: nothing more is asked.
    press(node)
    await vi.advanceTimersByTimeAsync(10)
    expect(asks.fetched).toHaveLength(1)
    shown.stop()
    expect(state(node)).toBe('idle')
    expect(part(node, 'say').textContent).toBe('')
    expect(asks.signals[0]!.aborted).toBe(true)
    expect(part(node, 'play').getAttribute('aria-label')).toBe(LOOK())
    shown.drop()
  })

  it('one that was never sent says so in a picture\'s words, and a press tries again', async () => {
    const photo = await picture('left behind', 'small')
    const shown = new ClipsShown()
    let sent = false
    const asks = reader([photo], { still: smalls([photo]), answer: one => (sent ? one.media : { ok: false, why: 'absent' }) })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe(clipWord('picture.unsent'))
    expect(part(node, 'say').textContent).not.toBe(clipWord('unsent'))
    sent = true
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(asks.fetched).toHaveLength(2)
    expect(part(node, 'say').textContent).toBe('')
    shown.drop()
  })

  it.each([
    ['other bytes of the same length', (one: Made): ShownMedia => new Blob([bytesOf('another picture', one.record.bytes)])],
    ['more than its record says', (one: Made): ShownMedia => new Blob([bytesOf('longer', one.record.bytes + 1)])],
    ['nothing', (): ShownMedia => null],
    ['a reason that is not that it was never sent', (): ShownMedia => ({ ok: false, why: 'offline' })],
  ])('answered with %s, it could not be reached, and nothing is shown', async (_what, answer) => {
    const photo = await picture('not what it names', 'small')
    const shown = new ClipsShown()
    const node = shown.node(photo.sig, reader([photo], { answer }))
    await drawn(node)
    press(node)
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    expect(part(node, 'say').textContent).toBe(clipWord('unreached'))
    expect(image(node)).toBeNull()
    expect(made).toEqual([])
    shown.drop()
  })

  it('one that will not decode says so, and a press reads it again', async () => {
    const photo = await picture('spoiled', 'small')
    const shown = new ClipsShown()
    const asks = reader([photo], { still: smalls([photo]) })
    const node = shown.node(photo.sig, asks)
    await drawn(node)
    await vi.waitFor(() => expect(image(node)).not.toBeNull())
    loaded(image(node)!, 480, 360)
    press(node)
    await vi.waitFor(() => expect(asks.fetched).toHaveLength(1))
    await vi.waitFor(() => expect(image(node)?.getAttribute('src')).toBe('blob:clip-2'))
    image(node)!.dispatchEvent(new Event('error'))
    expect(state(node)).toBe('failed')
    expect(part(node, 'say').textContent).toBe(clipWord('picture.unreadable'))
    expect(image(node)).toBeNull()
    expect('whole' in node.dataset).toBe(false)
    expect('picture' in node.dataset).toBe(false)
    press(node)
    await vi.waitFor(() => expect(asks.fetched).toHaveLength(2))
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(image(node)).not.toBeNull()

    // A small copy that will not decode is only left out: nothing is said, and a press still reads the picture.
    const other = await picture('its small copy spoiled', 'small and spoiled')
    const node2 = shown.node(other.sig, reader([other], { still: smalls([other]) }))
    await drawn(node2)
    await vi.waitFor(() => expect(image(node2)).not.toBeNull())
    image(node2)!.dispatchEvent(new Event('error'))
    expect(image(node2)).toBeNull()
    expect(state(node2)).toBe('idle')
    expect(part(node2, 'say').textContent).toBe('')
    shown.drop()
  })

  it('is said to be a picture, with no length at all', async () => {
    const photo = await picture('said')
    const shown = new ClipsShown()
    const node = shown.node(photo.sig, reader([photo]))
    expect(shown.said(photo.sig)).toBeUndefined()
    await drawn(node)
    const said = shown.said(photo.sig)!
    expect(said).toEqual({ kind: 'picture' })
    expect('seconds' in said).toBe(false)
    shown.drop()
  })

  it('is taken off and put back as any clip is', async () => {
    const photo = await picture('taken off', 'small')
    const shown = new ClipsShown()
    const off = vi.fn(), back = vi.fn(), gone = vi.fn()
    const asks = reader([photo], { still: smalls([photo]), off, back, gone })
    const node = shown.node(photo.sig, asks)
    document.body.appendChild(node)
    await drawn(node)
    expect(part(node, 'off').hidden).toBe(false)
    expect(part(node, 'off').getAttribute('aria-label')).toBe(`${clipWord('off')}: ${clipWord('picture')}`)
    press(node)
    await vi.waitFor(() => expect(asks.fetched).toHaveLength(1))
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    part(node, 'off').focus()
    press(node, 'off')
    expect(state(node)).toBe('off')
    expect(off).toHaveBeenCalledWith(photo.sig)
    expect(part(node, 'gone-said').textContent).toBe(clipWord('off.done'))
    expect(part(node, 'undo').getAttribute('aria-label')).toBe(`${clipWord('undo')}: ${clipWord('picture')}`)
    expect(shown.gone()).toEqual([photo.sig])
    await vi.waitFor(() => expect(document.activeElement).toBe(part(node, 'undo')))
    // While it is off a press does nothing.
    shown.press(photo.sig)
    await pause()
    expect(asks.fetched).toHaveLength(1)

    press(node, 'undo')
    // Back as it was: shown whole, never "paused", and nothing is read again.
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    expect(back).toHaveBeenCalledWith(photo.sig)
    expect(shown.gone()).toEqual([])
    press(node)
    await pause()
    expect(asks.fetched).toHaveLength(1)
    expect(gone).not.toHaveBeenCalled()

    // Taken off and let go with its "Undo": it is told, as any clip is.
    press(node, 'off')
    expect(state(node)).toBe('off')
    shown.drop()
    expect(gone).toHaveBeenCalledWith([photo.sig])
  })

  it('on a published entry says the copies on the site stay there', async () => {
    const photo = await picture('posted')
    const shown = new ClipsShown()
    const node = shown.node(photo.sig, reader([photo], { off: () => {}, back: () => {}, posted: true, answer: () => null }))
    await drawn(node)
    press(node, 'off')
    expect(part(node, 'gone-said').textContent).toBe(clipWord('off.posted'))
    shown.drop()
  })
})

describe('a clip\'s small picture', () => {
  it('is the still its record names, and the picture is not read for it', async () => {
    const photo = await picture('with a small copy', 'its small copy')
    const asks = reader([photo], { still: smalls([photo]) })
    expect(await clipSmallPicture(photo.record, asks)).toBe(photo.still)
    expect(asks.fetched).toEqual([])
    // A video's still is one as well.
    const film = await clip('video/mp4', 12, 'a film', 'its opening picture')
    expect(await clipSmallPicture(film.record, reader([film], { still: smalls([film]) }))).toBe(film.still)
  })

  it('is the picture itself where its record names no still, however the reader answers', async () => {
    const photo = await picture('small already')
    const plain = reader([photo])
    expect(await clipSmallPicture(photo.record, plain)).toBe(photo.media)
    expect(plain.fetched).toEqual([photo.record])
    expect(await clipSmallPicture(photo.record, reader([photo], { answer: one => ({ ok: true, blob: one.media }) }))).toBe(photo.media)
    // And where nothing reads stills.
    const named = await picture('named, and nothing reads it', 'a small copy')
    expect(await clipSmallPicture(named.record, reader([named]))).toBe(named.media)
  })

  it('is nothing where what is read is not what the record names', async () => {
    const photo = await picture('lied about', 'its small copy')
    const lying = reader([photo], { still: async () => new Blob([bytesOf('something else', 24)]) })
    expect(await clipSmallPicture(photo.record, lying)).toBeNull()
    // The picture is not read in a lying still's place.
    expect(lying.fetched).toEqual([])
    expect(await clipSmallPicture(photo.record, reader([photo], { still: async () => null }))).toBeNull()

    const bare = await picture('no small copy')
    expect(await clipSmallPicture(bare.record, reader([bare], { answer: one => new Blob([bytesOf('other bytes', one.record.bytes)]) }))).toBeNull()
    expect(await clipSmallPicture(bare.record, reader([bare], { answer: one => new Blob([bytesOf('longer', one.record.bytes + 3)]) }))).toBeNull()
    expect(await clipSmallPicture(bare.record, reader([bare], { answer: () => null }))).toBeNull()
    expect(await clipSmallPicture(bare.record, reader([bare], { answer: () => ({ ok: false, why: 'absent' }) }))).toBeNull()
  })

  it('is nothing for a video or a voice note that names no still: what plays is no picture', async () => {
    const film = await clip('video/mp4', 12, 'a film'), note = await clip('audio/mp4', 5, 'a note')
    const asks = reader([film, note])
    expect(await clipSmallPicture(film.record, asks)).toBeNull()
    expect(await clipSmallPicture(note.record, asks)).toBeNull()
    expect(asks.fetched).toEqual([])
  })

  it('never throws: a reader that fails answers nothing', async () => {
    const photo = await picture('unreadable', 'its small copy'), bare = await picture('unreadable too')
    const fails = async (): Promise<never> => { throw new Error('the store is away') }
    await expect(clipSmallPicture(photo.record, { media: fails, still: fails })).resolves.toBeNull()
    await expect(clipSmallPicture(bare.record, { media: fails })).resolves.toBeNull()
    await expect(clipSmallPicture(bare.record, { media: () => { throw new Error('at once') } })).resolves.toBeNull()
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  /** A promise, and what settles it: a reader that answers when the test says. */
  const held = <T>(): { readonly promise: Promise<T>; answer(value: T): void } => {
    let answer!: (value: T) => void
    const promise = new Promise<T>(done => { answer = done })
    return { promise, answer }
  }

  /** A picture whose record says a length, with no bytes to match: nothing here reads them. */
  const said = async (bytes: number, more: Partial<ShownClip> = {}): Promise<Made> => {
    const record: ShownClip = { type: 'image/webp', bytes, media: await sign(bytesOf(`media of ${bytes}`)), ...more }
    return { sig: await sign(bytesOf(JSON.stringify(record))), record, media: new Blob([]) }
  }

  describe('drawing a picture reads nothing heavier than a small copy', () => {
    it('the bound is data, and it is a small copy\'s size, far under what a record may say', () => {
      expect(clipOwnSmallBytes()).toBe(1024 * 1024)
      expect(clipOwnSmallBytes({ picture: { still: { ownBytes: 500 } } })).toBe(500)
      for (const from of [null, {}, { picture: 7 }, { picture: { still: { ownBytes: 'much' } } }, { picture: { still: { ownBytes: -1 } } }]) expect(clipOwnSmallBytes(from)).toBe(1024 * 1024)
    })

    it('a record that names no small copy and says more bytes than that is not read when it is drawn: only its name stands, until a press', async () => {
      // What anyone may publish: a record of a hundred megabytes with no still.
      const heavy = await said(100 * 1024 * 1024)
      const shown = new ClipsShown()
      const asks = reader([heavy], { answer: () => null })
      const node = shown.node(heavy.sig, asks)
      await drawn(node)
      await pause()
      expect(asks.fetched).toEqual([])
      expect(image(node)).toBeNull()
      expect(part(node, 'name').textContent).toBe(clipWord('picture'))
      // And nothing is read for its icon either.
      expect(await clipSmallPicture(heavy.record, asks)).toBeNull()
      expect(asks.fetched).toEqual([])
      // One byte over is over; a press is what reads it, with a way to give the read up.
      const over = await said(clipOwnSmallBytes() + 1)
      expect(await clipSmallPicture(over.record, reader([over], { answer: () => null }))).toBeNull()
      press(node)
      await vi.waitFor(() => expect(asks.fetched).toEqual([heavy.record]))
      expect(asks.signals).toHaveLength(1)
      shown.drop()
    })

    it('where nothing reads stills, a heavy picture that names one is not read in the still\'s place', async () => {
      const heavy = await said(8 * 1024 * 1024, { still: await sign(bytesOf('a small copy')) })
      const asks = reader([heavy], { answer: () => null })
      expect(await clipSmallPicture(heavy.record, asks)).toBeNull()
      expect(asks.fetched).toEqual([])
    })

    it('a light picture that names no small copy still shows itself, exactly at the bound too', async () => {
      const photo = await picture('a small one')
      const asks = reader([photo])
      expect(await clipSmallPicture(photo.record, asks)).toBe(photo.media)
      const edge = await said(clipOwnSmallBytes())
      const edged = reader([edge], { answer: () => null })
      await clipSmallPicture(edge.record, edged)
      expect(edged.fetched).toEqual([edge.record])
    })
  })

  describe('a small copy that arrives while the picture is on its way', () => {
    it('shows meanwhile, and stays where the picture was never sent: however often it is pressed', async () => {
      const photo = await picture('left behind', 'small')
      const small = held<Blob | undefined>()
      const shown = new ClipsShown()
      const asks = reader([photo], { still: () => small.promise, record: photo.record, answer: () => ({ ok: false, why: 'absent' }) })
      // As the cover does: made with its record and pressed in the same turn, so the press comes before the small copy.
      const media = held<ShownMedia>()
      asks.media = async record => { asks.fetched.push(record); return media.promise }
      const node = shown.node(photo.sig, asks)
      shown.press(photo.sig)
      await vi.waitFor(() => expect(state(node)).toBe('getting'))
      expect(image(node)).toBeNull()
      small.answer(photo.still)
      await vi.waitFor(() => expect(image(node)).not.toBeNull())
      expect(state(node)).toBe('getting')
      expect(made).toEqual([photo.still])
      loaded(image(node)!, 480, 360)
      expect('picture' in node.dataset).toBe(true)
      // The picture itself never comes: what is said is said over the small copy, not over an empty space.
      media.answer({ ok: false, why: 'absent' })
      await vi.waitFor(() => expect(state(node)).toBe('failed'))
      expect(part(node, 'say').textContent).toBe(clipWord('picture.unsent'))
      expect(image(node)).not.toBeNull()
      expect('whole' in node.dataset).toBe(false)
      shown.drop()
    })

    it('is the same whichever comes first: the small copy after the picture failed is shown too', async () => {
      const photo = await picture('left behind', 'small')
      const small = held<Blob | undefined>()
      const shown = new ClipsShown()
      const asks = reader([photo], { still: () => small.promise, record: photo.record, answer: () => ({ ok: false, why: 'absent' }) })
      const node = shown.node(photo.sig, asks)
      shown.press(photo.sig)
      await vi.waitFor(() => expect(state(node)).toBe('failed'))
      expect(image(node)).toBeNull()
      small.answer(photo.still)
      await vi.waitFor(() => expect(image(node)).not.toBeNull())
      expect(part(node, 'say').textContent).toBe(clipWord('picture.unsent'))
      shown.drop()
    })

    it('is never drawn over the picture itself: one that comes after the picture shows is let fall, and one that came before gives way to it', async () => {
      const photo = await picture('whole first', 'small')
      const small = held<Blob | undefined>()
      const shown = new ClipsShown()
      const asks = reader([photo], { still: () => small.promise, record: photo.record })
      const node = shown.node(photo.sig, asks)
      shown.press(photo.sig)
      await vi.waitFor(() => expect('whole' in node.dataset || image(node) !== null).toBe(true))
      const whole = image(node)!
      loaded(whole, 2048, 1536)
      expect('whole' in node.dataset).toBe(true)
      small.answer(photo.still)
      await pause()
      expect(image(node)).toBe(whole)
      expect(made.map(one => one.size)).toEqual([photo.record.bytes])
      shown.drop()

      // The other way round: the small copy shows while the picture comes, and the picture takes its place.
      const next = new ClipsShown()
      const media = held<ShownMedia>()
      const later = reader([photo], { still: smalls([photo]), record: photo.record })
      later.media = async () => media.promise
      const other = next.node(photo.sig, later)
      next.press(photo.sig)
      await vi.waitFor(() => expect(image(other)).not.toBeNull())
      const first = image(other)!
      expect(state(other)).toBe('getting')
      media.answer(photo.media)
      await vi.waitFor(() => expect(state(other)).toBe('idle'))
      expect(image(other)).not.toBe(first)
      expect(other.querySelectorAll('img')).toHaveLength(1)
      loaded(image(other)!, 2048, 1536)
      expect('whole' in other.dataset).toBe(true)
      next.drop()
    })
  })

  describe('a clip taken off that the entry comes to name again', () => {
    it('is taken off no more once it is said to be kept: it stands as it was, a press reads it, and it is not let go', async () => {
      const photo = await picture('chosen again', 'small')
      const shown = new ClipsShown()
      const off = vi.fn(), back = vi.fn(), gone = vi.fn()
      const asks = reader([photo], { still: smalls([photo]), off, back, gone })
      const node = shown.node(photo.sig, asks)
      await drawn(node)
      press(node, 'off')
      expect(state(node)).toBe('off')
      // While it is off a press does nothing: that is what left a picture the entry holds saying "Taken off."
      shown.press(photo.sig)
      await pause()
      expect(asks.fetched).toEqual([])
      // The same file was chosen again on the sheet, and the entry names it.
      shown.kept(photo.sig)
      expect(state(node)).toBe('idle')
      expect(shown.gone()).toEqual([])
      expect(part(node, 'gone-said').textContent).toBe('')
      expect(back).not.toHaveBeenCalled()
      shown.press(photo.sig)
      await vi.waitFor(() => expect(asks.fetched).toEqual([photo.record]))
      await vi.waitFor(() => expect('whole' in node.dataset || image(node) !== null).toBe(true))
      // Let go with what shows it, it is the entry's: nobody is told it is gone.
      shown.drop()
      expect(gone).not.toHaveBeenCalled()
    })

    it('a voice note that had begun to play is held where it was, and one that was never taken off is left as it is', async () => {
      const note = await clip('audio/mp4', 42, 'said twice')
      const shown = new ClipsShown()
      const asks = reader([note], { off: () => {}, back: () => {} })
      const node = shown.node(note.sig, asks)
      await drawn(node)
      press(node)
      await vi.waitFor(() => expect(state(node)).toBe('playing'))
      // Kept, of one that is playing: nothing changes.
      shown.kept(note.sig)
      expect(state(node)).toBe('playing')
      press(node, 'off')
      expect(state(node)).toBe('off')
      shown.kept(note.sig)
      expect(state(node)).toBe('paused')
      // And of one nobody asked for: nothing.
      expect(() => shown.kept('never-asked')).not.toThrow()
      shown.drop()
    })
  })
})
