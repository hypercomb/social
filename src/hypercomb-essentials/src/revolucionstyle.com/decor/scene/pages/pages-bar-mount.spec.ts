// @vitest-environment jsdom
//
// AN ENTRY'S VIDEOS, VOICE NOTES AND PICTURES, MOUNTED IN THE PAGES (D-55, and the bar
// under the screen's rail). What is held here is the mount, not the bar
// (screen/journal-screen-bar.spec.ts holds that) and not the clips
// (clips/clips-shown.spec.ts, clips/clips-take.spec.ts): the pages hand the
// screen the entry's clips by the place of the smoke each is kept under, a
// clip alone making its point; each clip is one element for as long as the
// journal is up; the plus is told what may be added at a place and adds it,
// a voice note, a video or a picture on the clips' own sheet over the waiting
// screen, named by the entry before the sheet says "Kept."; a picture that is
// a clip is handed to the screen as its small copy for the bar and as the
// clip's own element to be seen large; and what plays stops when the reader
// leaves the page it plays on.
//
// The screen here is a stand-in that keeps what it was asked with: what the
// pages hand it and ask of it is the whole of this file. The sheet and the
// shown clip are the real ones.
import { SignatureService } from '@hypercomb/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClipRecord } from '../../../journal/clips/clip-record.js'
import { placeOfPoint } from '../../../journal/timeline/smoke-points.js'
import { wav } from './clips/clips-media.selftest.js'
import { CLIP_CLASS, TAKE_CLASS } from './clips/clips-sheet.js'
import { ClipsShown } from './clips/clips-shown.js'
import { JournalPages, type PagesEntries, type PagesRead, type PagesRoom, type PagesThing } from './journal-pages.js'
import { forgetStanding } from './pages-keep.js'
import type { PagesSmokeStage } from './pages-smoke.js'
import type { ThroughLies } from './pages-through.js'
import type { ScreenAsk } from './screen/journal-screen.js'
import BAR from './screen/screen-bar.json'
import type { ScreenEntry } from './screen/screen-told.js'

/** What the pages are held to: the screen as they ask it and as they hand it things, and nothing of how it draws. */
interface Standing {
  readonly ask: ScreenAsk & Required<Pick<ScreenAsk, 'clip' | 'clipSaid' | 'clipPress' | 'quiet' | 'uncovered' | 'takes' | 'take' | 'turn'>>
  readonly node: HTMLElement
  /** How often it was told to draw, and whether it was told to wait, in order. */
  draws: number
  readonly waiting: boolean[]
  up: boolean
  entry(): ScreenEntry
  draw(): void
  close(): void
}

const stood = vi.hoisted(() => ({ screens: [] as unknown[] }))
// A page here has no canvas: what draws a chosen picture again is stood in for, and answers what it is given to.
const drawing = vi.hoisted(() => ({ drawn: null as null | (() => unknown), files: [] as Blob[] }))
vi.mock('./clips/clips-picture.js', () => ({
  clipPictureDrawn: async (file: Blob) => { drawing.files.push(file); return drawing.drawn?.() ?? { ok: false, refusal: 'unreadable' } },
}))
vi.mock('./screen/journal-screen.js', () => ({
  JournalScreen: class {
    readonly node = document.createElement('div')
    readonly stage = document.createElement('div')
    readonly ask: ScreenAsk
    readonly waiting: boolean[] = []
    readonly point = null
    draws = 0
    up = true
    constructor(ask: ScreenAsk) {
      this.ask = ask
      this.node.className = 'hc-journal-screen'
      this.node.append(this.stage)
      ask.root.append(this.node)
      stood.screens.push(this)
      // As the screen does: it reads the entry while it is being made.
      ask.entry()
    }
    entry(): ScreenEntry { return this.ask.entry() }
    draw(): void { this.draws++; this.ask.entry() }
    waits(on: boolean): void { this.waiting.push(on) }
    about(): void {}
    back(): boolean { this.close(); return true }
    close(): void {
      if (!this.up) return
      this.up = false
      this.node.remove()
      this.ask.closed()
    }
  },
}))

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }
const later = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms))
const hex = (letter: string): string => letter.repeat(64)
const A = hex('a'), B = hex('b'), C = hex('c')
const WHOLE = placeOfPoint(null)

class Facing implements PagesSmokeStage {
  onLost: (() => void) | null = null
  sharp(): void {}
  spot(): void {}
  aside(): void {}
  rest(): void {}
  face(): boolean { return true }
  dispose(): void {}
}
const LIES: ThroughLies = { head: -5.4, foot: 5.4, thick: 1.98, whole: 12.4, rest: { yaw: 0.5, pitch: 0.2 }, places: {} }

let pages: JournalPages | null = null
const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL
beforeEach(() => {
  forgetStanding()
  stood.screens.length = 0
  drawing.drawn = null
  drawing.files.length = 0
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 135 : 0 })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.className === 'hc-journal-pages-smoke' ? 390 : 0 })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
  // A clip plays as far as a page without sound can tell: the press reaches `play()`.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(() => 'maybe')
  URL.createObjectURL = () => 'blob:clip'
  URL.revokeObjectURL = () => {}
})
afterEach(() => {
  pages?.drop(); pages = null
  document.body.replaceChildren()
  vi.restoreAllMocks(); vi.unstubAllGlobals()
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
})

const thing = (name: string, called: string, more: Partial<PagesThing> = {}): PagesThing => ({ name, called, ways: [called], tells: true, choices: async () => [], ...more })
const THINGS = [thing('cigar', 'Cigar', { names: true }), thing('wrapper', 'Wrapper'), thing('pairing', 'Pairing'), thing('photo', 'Photo', { tells: false })]

interface Given {
  /** The clips the entry being written names, by place. */
  readonly clips?: Record<string, string[]>
  /** The records there are to read, beside the two this file always has. */
  readonly records?: readonly ClipRecord[]
  readonly more?: Partial<PagesRoom>
  /** What keeps a clip and what lets one go, where a case stands its own in. */
  readonly keep?: NonNullable<PagesRoom['clips']>['keep']
  readonly forget?: NonNullable<PagesRoom['clips']>['forget']
}

function stand(words = '', given: Given = {}) {
  const host = document.createElement('div')
  // The scene's own surface, as the journal stands on it: a part's sheet goes there.
  host.id = 'hc-journal-scene-host'
  document.body.append(host)
  const at = { words, clips: { ...given.clips } as Record<string, string[]>, names: true }
  const calls = { read: [] as string[], keeps: [] as [string, string[]][], forgot: [] as string[][], opened: [] as string[], wrote: [] as string[], kept: [] as string[], took: [] as { clip: Record<string, unknown>; media: Blob }[], media: [] as string[], stills: [] as string[] }
  const records = new Map<string, ClipRecord>([
    [A, { sig: A, type: 'audio/mp4', seconds: 42, bytes: 4, media: hex('1') }],
    [B, { sig: B, type: 'video/mp4', seconds: 9, bytes: 4, media: hex('2') }],
    [C, { sig: C, type: 'audio/mpeg', seconds: 7, bytes: 4, media: hex('3') }],
    ...(given.records ?? []).map(one => [one.sig, one] as const),
  ])
  const medias = new Map<string, Blob>(), stills = new Map<string, Blob>()
  const clips: NonNullable<PagesRoom['clips']> = {
    read: async sig => { calls.read.push(sig); return records.get(sig) ?? null },
    media: async record => { calls.media.push(record.media); return medias.get(record.media) ?? null },
    still: async record => { if (record.still) calls.stills.push(record.still); return (record.still && stills.get(record.still)) || null },
    keep: given.keep ?? (async (clip, media) => {
      const sig = hex(String(calls.kept.length + 4))
      calls.kept.push(sig)
      calls.took.push({ clip: { ...clip }, media })
      records.set(sig, { sig, type: clip.type, ...(clip.seconds === undefined ? {} : { seconds: clip.seconds }), bytes: media.size, media: hex('9') } as ClipRecord)
      return sig
    }),
    // The entry names them, or does not: only then does what it holds change.
    keeps: async (place, sigs) => {
      calls.keeps.push([place, [...sigs]])
      if (!at.names) return false
      const next = { ...at.clips }
      if (sigs.length) next[place] = [...sigs]
      else delete next[place]
      at.clips = next
      return true
    },
    forget: given.forget ?? (sigs => { calls.forgot.push([...sigs]) }),
    stays: 'hive',
  }
  const room: PagesRoom = {
    host, ready: Promise.resolve(), things: () => THINGS, aids: () => [], words: () => at.words,
    write: next => { calls.wrote.push(next); at.words = next; pages?.changed() },
    open: (name, point) => { calls.opened.push(point ? `${name}@${point}` : name) }, choose: () => {}, writes: true, leaves: false,
    kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [] }, said: new Set<string>(), ...(Object.keys(at.clips).length ? { clips: at.clips } : {}) }),
    others: { near: true, read: async () => ({ entries: [], missing: false }) },
    smoke: async () => ({ stage: new Facing(), name: 'cigar', called: 'a lit cigar', lies: () => LIES }),
    clips,
    ...given.more,
  }
  pages = new JournalPages(room)
  return { host, at, calls, records, medias, stills }
}

const q = (part: string): HTMLElement | null => document.querySelector(`.hc-journal-pages-${part}`)
const open = (): void => { q('near')!.click() }
const screen = (): Standing => stood.screens.at(-1) as Standing
const sheet = (): HTMLElement | null => document.querySelector<HTMLElement>(`.${TAKE_CLASS}`)
const stage = (): string => sheet()?.dataset['stage'] ?? ''
const said = (): string => sheet()?.querySelector(`.${TAKE_CLASS}-say`)?.firstChild?.textContent ?? ''
const clipPart = (node: HTMLElement, name: string): HTMLElement => node.querySelector<HTMLElement>(`.${CLIP_CLASS}-${name}`)!
const state = (node: HTMLElement): string => node.dataset['state'] ?? ''
const drawn = (node: HTMLElement): Promise<void> => vi.waitFor(() => expect(state(node)).not.toBe('reading'))
/** Choose a recording from this device on the sheet that is up; or the file given. */
const choose = (file: Blob = new Blob([wav().bytes as BlobPart])): void => {
  const input = sheet()!.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  input.dispatchEvent(new Event('change'))
}
/** Some bytes, and the signature they are believed by. */
const signed = async (...bytes: number[]): Promise<{ readonly sig: string; readonly blob: Blob }> => {
  const held = new Uint8Array(bytes)
  return { sig: await SignatureService.sign(held.buffer), blob: new Blob([held]) }
}
const block = (entry: ScreenEntry, id: string) => entry.thirds?.find(one => one.third === id)
const tick = (entry: ScreenEntry, id: string): number => entry.timeline!.points.find(one => one.id === id)!.at

const entries = (reads: Record<string, PagesRead>): PagesEntries => ({
  list: async () => Object.keys(reads).map((name, at) => ({ entry: ['journal', name], title: name, when: 9 - at, posted: false, open: false })),
  read: async entry => reads[entry.at(-1)!]!,
  open: async () => undefined, remove: async () => null, restore: async () => true, stays: () => 'hive',
})
const read = (words: string, more: Partial<PagesRead> = {}): PagesRead => ({ words, marks: null, pictures: [], picture: async () => null, ...more })

const TOLD = 'Padron 1964\nWrapper: Maduro\n\nFirst third:\nPairing: Tea'
const AT_25 = 'Padron 1964\nWrapper: Maduro\n\n25 min:\nIt ran down one side.'

describe('the entry is handed to the screen with its clips, by place', () => {
  it('a clip kept at 25 minutes and one of the whole smoke: a block and a tick for the point the clip alone makes, and the whole smoke\u2019s own', async () => {
    stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] } }); await settle()
    open()
    const entry = screen().entry()
    expect(entry.clips, 'the whole smoke\u2019s').toEqual([A])
    // No heading says 25 minutes: the clip kept under that place is the point.
    const point = entry.timeline!.points.find(one => one.id === 'min-25')!
    expect([point.said, point.head]).toEqual(['25 min', -1])
    expect(block(entry, 'min-25')).toMatchObject({ third: 'min-25', said: '25 min', at: point.at, clips: [B] })
    // A point the words head and no clip is kept at has none.
    expect(entry.timeline!.points.map(one => one.id)).toEqual(['first', 'min-25'])
    expect(block(entry, 'first')!.clips).toBeUndefined()
  })

  it('one kept under a place nothing draws a point for is shown with the whole smoke\u2019s, after its own', async () => {
    stand(TOLD, { clips: { elsewhere: [C], [WHOLE]: [A] } }); await settle()
    open()
    const entry = screen().entry()
    expect(entry.clips).toEqual([A, C])
    expect(entry.timeline!.points.map(one => one.id)).toEqual(['first'])
  })

  it('an entry with no clip is handed over as it ever was, and nothing is read for it', async () => {
    const { calls } = stand(TOLD); await settle()
    open(); await settle()
    const entry = screen().entry()
    expect('clips' in entry).toBe(false)
    expect(entry.thirds!.every(one => !('clips' in one))).toBe(true)
    expect(calls.read).toEqual([])
    expect(screen().draws, 'and nothing draws it again').toBe(0)
  })

  it('a clip alone is an entry: its page is there to turn to', async () => {
    stand('', { clips: { [WHOLE]: [A] } }); await settle()
    expect([...q('strip')!.children].map(one => (one as HTMLElement).dataset['leaf'])).toContain('page')
  })
})

describe('a clip is one element, read once', () => {
  it('each record is read once, then the screen is drawn again once and is told what each clip is', async () => {
    const { calls, host } = stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] } }); await settle()
    open()
    expect(screen().ask.clipSaid(A), 'not before its record is read').toBeUndefined()
    await settle()
    expect([...calls.read].sort()).toEqual([A, B])
    expect(screen().draws).toBe(1)
    expect(screen().ask.clipSaid(A)).toEqual({ kind: 'voice', seconds: 42 })
    expect(screen().ask.clipSaid(B)).toEqual({ kind: 'video', seconds: 9 })
    // Drawn again and again, nothing more is read.
    screen().draw(); pages!.changed(); await settle()
    const node = screen().ask.clip(A, null)!
    await drawn(node)
    expect(calls.read).toHaveLength(2)
    // The clips' own sheet is in the page with it.
    expect(host.querySelector('style[data-journal-sheet="clips"]')).not.toBeNull()
  })

  it('the same clip is the same element across draws, and across the screen being opened again', async () => {
    stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] } }); await settle()
    open(); await settle()
    const voice = screen().ask.clip(A, null)!, video = screen().ask.clip(B, 'min-25')!
    expect(voice).not.toBe(video)
    await drawn(voice); await drawn(video)
    expect([voice.dataset['kind'], video.dataset['kind']]).toEqual(['voice', 'video'])
    screen().draw(); pages!.changed()
    expect(screen().ask.clip(A, null)).toBe(voice)
    expect(screen().ask.clip(B, 'min-25')).toBe(video)
    pages!.back()
    expect(pages!.near).toBe(false)
    open()
    expect(screen().ask.clip(A, null)).toBe(voice)
  })

  it('a press on its icon is a press on the clip, and the screen can ask for silence', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const media = await SignatureService.sign(bytes.buffer)
    const { medias } = stand(TOLD, { clips: { [WHOLE]: [A] }, records: [{ sig: A, type: 'audio/mp4', seconds: 5, bytes: 4, media }] }); await settle()
    medias.set(media, new Blob([bytes]))
    open(); await settle()
    // Pressed before the screen ever asked for its element: it is made, and pressed.
    screen().ask.clipPress(A)
    const node = screen().ask.clip(A, null)!
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    screen().ask.quiet()
    expect(state(node)).toBe('paused')
    screen().ask.clipPress(A)
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
  })
})

describe('what plays stops when the page it plays on is left', () => {
  async function playing(more: Partial<PagesRoom> = {}) {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const media = await SignatureService.sign(bytes.buffer)
    const made = stand(TOLD, { clips: { [WHOLE]: [A] }, records: [{ sig: A, type: 'audio/mp4', seconds: 5, bytes: 4, media }], more })
    made.medias.set(media, new Blob([bytes]))
    await settle(); await settle()
    open(); await settle()
    const node = screen().ask.clip(A, null)!
    await drawn(node)
    clipPart(node, 'play').click()
    await vi.waitFor(() => expect(state(node)).toBe('playing'))
    return { ...made, node }
  }

  it('turning to the entry beside it stops it', async () => {
    const { node } = await playing({ entries: entries({ one: read('One\nWrapper: Habano') }) })
    screen().ask.turn(1)
    expect(state(node)).toBe('paused')
  })

  it('a picker opened over the pages, another level laid over them, and the editor, each stop it', async () => {
    const { node, calls } = await playing()
    const again = async (): Promise<void> => { clipPart(node, 'play').click(); await vi.waitFor(() => expect(state(node)).toBe('playing')) }
    screen().entry().steps.find(step => step.kind === 'thing')!.press!()
    expect(calls.opened).toEqual(['wrapper'])
    expect(state(node)).toBe('paused')
    await again()
    pages!.rest()
    expect(state(node)).toBe('paused')
    await again()
    pages!.edit()
    expect(state(node)).toBe('paused')
  })

  it('closing the journal drops every clip', async () => {
    const { node } = await playing()
    const parent = document.createElement('div')
    document.body.append(parent)
    parent.append(node)
    const drop = vi.spyOn(ClipsShown.prototype, 'drop')
    pages!.drop(); pages = null
    expect(drop).toHaveBeenCalledTimes(1)
    expect(state(node)).toBe('paused')
    expect(node.parentElement, 'its element is let go').toBeNull()
  })
})

describe('what the plus may add at a place', () => {
  it('nothing where the room does not write', async () => {
    stand(TOLD, { clips: { [WHOLE]: [A] }, more: { writes: false } }); await settle()
    open()
    expect(screen().ask.takes(null)).toEqual([])
    expect(screen().ask.takes(0.4)).toEqual([])
    screen().ask.take('voice', 0.4)
    expect(sheet()).toBeNull()
  })

  it('a note, a voice note, a video and a picture: all of them at a place, and all of them for the whole smoke', async () => {
    stand(TOLD); await settle()
    open()
    expect(BAR.takes).toEqual(['note', 'voice', 'video', 'picture'])
    expect(screen().ask.takes(0.4)).toEqual(BAR.takes)
    expect(screen().ask.takes(null)).toEqual(BAR.takes)
  })

  it('only a note where the room keeps no clips; and a picture is offered with or without the photo frame', async () => {
    const unframed = (): PagesThing[] => THINGS.filter(one => one.name !== 'photo')
    stand(TOLD, { more: { clips: undefined, things: unframed } }); await settle()
    open()
    expect(screen().ask.takes(0.4)).toEqual(['note'])
    expect(screen().ask.takes(null)).toEqual(['note'])
    screen().ask.take('video', 0.4)
    screen().ask.take('picture', null)
    expect(sheet()).toBeNull()
    // Where the room keeps no clips, the frame it stands does not make a picture one of them.
    pages!.drop(); pages = null
    document.body.replaceChildren()
    stand(TOLD, { more: { clips: undefined } }); await settle()
    open()
    expect(screen().ask.takes(null)).toEqual(['note'])
    // A room that keeps clips offers a picture, at a place and at rest, though it stands no frame for one.
    pages!.drop(); pages = null
    document.body.replaceChildren()
    stand(TOLD, { more: { things: unframed } }); await settle()
    open()
    expect(screen().ask.takes(0.4)).toEqual(BAR.takes)
    expect(screen().ask.takes(null)).toEqual(BAR.takes)
    expect(screen().ask.takes(0.4)).toContain(BAR.tells.clips.picture)
  })

  it('a picture is taken on the clips\u2019 own sheet, at a place and for the whole smoke: never in the photo frame', async () => {
    const { calls } = stand(TOLD); await settle()
    open()
    const small = new Blob([new Uint8Array([7, 7])]), whole = new Blob([new Uint8Array([1, 2, 3, 4, 5])])
    drawing.drawn = () => ({ ok: true, media: whole, type: 'image/webp', still: small })
    screen().ask.take(BAR.tells.clips.picture, 0.4)
    // The sheet is up over the waiting screen, its chooser any picture the device offers (its library or its camera).
    expect(sheet(), 'the clips\u2019 sheet').not.toBeNull()
    expect(sheet()!.dataset['kind']).toBe('picture')
    expect(screen().waiting).toEqual([true])
    const input = sheet()!.querySelector<HTMLInputElement>('input[type="file"]')!
    expect([input.type, input.accept]).toEqual(['file', 'image/*'])
    expect(input.hasAttribute('capture'), 'the library is offered as well as the camera').toBe(false)
    expect(calls.opened, 'the room\u2019s frame is not opened').toEqual([])
    const chosen = new Blob([new Uint8Array([9, 9, 9])], { type: 'image/jpeg' })
    choose(chosen)
    await vi.waitFor(() => expect(calls.keeps).toHaveLength(1))
    // What is kept is the picture drawn again, never the file as it came; with its small copy, and no length.
    expect(drawing.files).toEqual([chosen])
    expect(calls.took).toHaveLength(1)
    expect(calls.took[0]!.clip).toEqual({ type: 'image/webp', still: small })
    expect('seconds' in calls.took[0]!.clip, 'a picture has no length').toBe(false)
    expect(calls.took[0]!.media).toBe(whole)
    const first = calls.kept[0]!
    // At the point a heading written there would be: the clip alone makes it.
    expect(calls.keeps).toEqual([['pct-40', [first]]])
    expect(calls.keeps[0]![0]).toBe(placeOfPoint('pct-40'))
    await vi.waitFor(() => expect(block(screen().entry(), 'pct-40')?.clips).toEqual([first]))
    expect(calls.wrote, 'and no line was written for it').toEqual([])
    expect(calls.opened).toEqual([])
    // The sheet is put away, and one is taken with the whole smoke in view.
    expect(pages!.back()).toBe(true)
    await vi.waitFor(() => expect(sheet()).toBeNull())
    expect(screen().waiting).toEqual([true, false])
    screen().ask.take(BAR.tells.clips.picture, null)
    expect(sheet()!.dataset['kind']).toBe('picture')
    choose(chosen)
    await vi.waitFor(() => expect(calls.keeps).toHaveLength(2))
    const second = calls.kept[1]!
    expect(calls.keeps[1]).toEqual([WHOLE, [second]])
    expect('seconds' in calls.took[1]!.clip).toBe(false)
    await vi.waitFor(() => expect(screen().entry().clips).toEqual([second]))
    expect(calls.opened, 'still never the frame').toEqual([])
  })

  it('the sheet reads from the side the screen reads from: it stands beside the screen, so it is told', async () => {
    stand(TOLD); await settle()
    open()
    // A screen that was told nothing: the sheet says nothing of its own either, and reads as the page does.
    screen().ask.take(BAR.tells.clips.picture, 0.4)
    expect(sheet()!.closest('[dir]')).toBeNull()
    expect(pages!.back()).toBe(true)
    await vi.waitFor(() => expect(sheet()).toBeNull())
    // A screen told its words read from the right (`comeNear`): the sheet over it leads from the right too.
    screen().node.dir = 'rtl'
    screen().ask.take(BAR.tells.clips.picture, null)
    expect(screen().node.contains(sheet()), 'beside the screen, never in it').toBe(false)
    expect(sheet()!.closest('[dir]')?.getAttribute('dir')).toBe('rtl')
  })

  it('the same picture chosen for a second place is the same clip: the sheet says the entry has it, and the entry is not asked', async () => {
    // What this room keeps next is named hex('4'): the entry already names that very clip for the whole smoke.
    const held = hex('4')
    const { calls } = stand(TOLD, { clips: { [WHOLE]: [held] }, records: [{ sig: held, type: 'image/webp', bytes: 5, media: hex('9') } as ClipRecord] }); await settle()
    open()
    drawing.drawn = () => ({ ok: true, media: new Blob([new Uint8Array([1, 2, 3, 4, 5])]), type: 'image/webp' })
    screen().ask.take(BAR.tells.clips.picture, 0.4)
    choose(new Blob([new Uint8Array([9, 9, 9])], { type: 'image/jpeg' }))
    await vi.waitFor(() => expect(said()).toBe('That one is already in this entry. Choose another.'))
    expect(calls.kept, 'it was held, as the same bytes are held once').toEqual([held])
    expect(calls.keeps, 'the entry was not asked to name it at a second place').toEqual([])
    expect(stage()).toBe('ways')
    // Put away, nothing of the entry's is let go: it still names it where it did.
    expect(pages!.back()).toBe(true)
    await vi.waitFor(() => expect(sheet()).toBeNull())
    expect(calls.forgot).toEqual([])
    expect(screen().entry().clips).toEqual([held])
  })

  it('a note is the writing it ever was', async () => {
    stand(AT_25); await settle()
    open()
    screen().ask.take('note', tick(screen().entry(), 'min-25'))
    expect(q('edit')!.querySelector('textarea')!.value).toBe(AT_25)
  })
})

describe('a picture that is a clip', () => {
  const P = hex('d'), Q = hex('e')
  /** An entry with two pictures at 25 minutes: one that names its small copy, one that names none. */
  async function pictured() {
    const whole = await signed(1, 2, 3, 4), small = await signed(5, 6, 7), bare = await signed(8, 9)
    const made = stand(TOLD, { clips: { 'min-25': [P, Q] }, records: [
      { sig: P, type: 'image/webp', bytes: 4, media: whole.sig, still: small.sig } as ClipRecord,
      { sig: Q, type: 'image/jpeg', bytes: 2, media: bare.sig } as ClipRecord,
    ] })
    made.medias.set(whole.sig, whole.blob); made.medias.set(bare.sig, bare.blob)
    made.stills.set(small.sig, small.blob)
    URL.createObjectURL = one => `blob:${(one as Blob).size}`
    await settle()
    open(); await settle()
    return { ...made, whole, small, bare }
  }

  it('a picture at a moment is told as a picture, with no length', async () => {
    await pictured()
    const told = screen().ask.clipSaid(P)!
    expect(told).toEqual({ kind: BAR.tells.clips.picture })
    expect('seconds' in told).toBe(false)
    expect(block(screen().entry(), 'min-25')!.clips).toEqual([P, Q])
  })

  it('asked for small, it is an image of its small copy (of the picture itself where it names none), a new one each time, read once', async () => {
    const { calls, whole, small, bare } = await pictured()
    const one = screen().ask.photo!(P, true) as HTMLImageElement, two = screen().ask.photo!(P, true) as HTMLImageElement
    expect([one.tagName, two.tagName]).toEqual(['IMG', 'IMG'])
    expect(one, 'a new element each time').not.toBe(two)
    expect(one.getAttribute('alt'), 'the bar\u2019s own button names it').toBe('')
    const row = document.createElement('span')
    row.append(one, two)
    await vi.waitFor(() => expect([one.getAttribute('src'), two.getAttribute('src')]).toEqual([`blob:${small.blob.size}`, `blob:${small.blob.size}`]))
    expect(calls.stills, 'its small copy was read once for the two').toEqual([small.sig])
    expect(calls.media.filter(sig => sig === whole.sig), 'and the whole picture not at all').toEqual([])
    // One that names no small copy is shown by the picture itself.
    const other = screen().ask.photo!(Q, true) as HTMLImageElement
    await vi.waitFor(() => expect(other.getAttribute('src')).toBe(`blob:${bare.blob.size}`))
    expect(calls.media.filter(sig => sig === bare.sig)).toHaveLength(1)
    expect(row.childElementCount).toBe(2)
  })

  it('asked for large, it is the clip\u2019s own element, shown whole: its picture read once however often it is asked for', async () => {
    const { calls, whole } = await pictured()
    const large = screen().ask.photo!(P)!
    expect(large).toBe(screen().ask.clip(P, 'min-25'))
    expect(large.classList.contains(CLIP_CLASS)).toBe(true)
    await vi.waitFor(() => expect(calls.media.filter(sig => sig === whole.sig)).toHaveLength(1))
    await drawn(large)
    expect(large.dataset['kind']).toBe('picture')
    // Asked for again (the cover opened once more, a draw): the same element, and nothing read again.
    expect(screen().ask.photo!(P)).toBe(large)
    screen().draw(); await settle()
    expect(screen().ask.photo!(P)).toBe(large)
    await settle()
    expect(calls.media.filter(sig => sig === whole.sig)).toHaveLength(1)
    // It is the entry's own clip there: taken off, the entry names the other alone at that place.
    clipPart(large, 'off').click()
    await vi.waitFor(() => expect(calls.keeps).toEqual([['min-25', [Q]]]))
  })

  it('a small copy that did not come takes itself out, and is asked for again by whoever asks next', async () => {
    const { calls, stills, medias, small } = await pictured()
    // The host that keeps it is away: neither its small copy nor the picture it could be shown by comes.
    const held = { stills: new Map(stills), medias: new Map(medias) }
    stills.clear(); medias.clear()
    const row = document.createElement('span')
    const first = screen().ask.photo!(P, true) as HTMLImageElement
    row.append(first)
    await settle()
    expect([first.getAttribute('src'), row.childElementCount], 'gone from where it was put').toEqual([null, 0])
    const asked = calls.stills.length + calls.media.length
    expect(asked).toBeGreaterThan(0)
    // Asked for again while it is still away: read again, never answered from the miss.
    const second = screen().ask.photo!(P, true) as HTMLImageElement
    row.append(second)
    await settle()
    expect(row.childElementCount).toBe(0)
    expect(calls.stills.length + calls.media.length).toBeGreaterThan(asked)
    // The host answers: the next asking has it, and then it is read no more.
    for (const [sig, blob] of held.stills) stills.set(sig, blob)
    for (const [sig, blob] of held.medias) medias.set(sig, blob)
    const third = screen().ask.photo!(P, true) as HTMLImageElement
    row.append(third)
    await vi.waitFor(() => expect(third.getAttribute('src')).toBe(`blob:${small.blob.size}`))
    expect(row.firstElementChild).toBe(third)
    const came = calls.stills.length + calls.media.length
    const fourth = screen().ask.photo!(P, true) as HTMLImageElement
    await vi.waitFor(() => expect(fourth.getAttribute('src')).toBe(`blob:${small.blob.size}`))
    expect(calls.stills.length + calls.media.length).toBe(came)
  })

  it('a clip that is no picture, or whose record has not come, is never read as a photograph', async () => {
    const asked: string[] = []
    const { records } = stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [P] }, more: { picture: async sig => { asked.push(sig); return new Blob([new Uint8Array([1])]) } } })
    records.delete(P)
    await settle()
    open(); await settle()
    expect(screen().ask.clipSaid(P)).toBeUndefined()
    expect([screen().ask.photo!(P, true), screen().ask.photo!(P), screen().ask.photo!(A, true)]).toEqual([null, null, null])
    expect(asked).toEqual([])
  })

  it('on an entry that is read, its small copy is read as that entry\u2019s clips are, never as the room reads its own', async () => {
    const small = await signed(5, 6, 7), whole = await signed(1, 2, 3, 4)
    const theirs: NonNullable<PagesRead['clip']> = {
      read: async sig => ({ sig, type: 'image/webp', bytes: 4, media: whole.sig, still: small.sig } as ClipRecord),
      media: async () => whole.blob,
      still: async () => small.blob,
    }
    const { calls } = stand('', { more: { entries: entries({ one: read('One\nWrapper: Habano', { clips: { [WHOLE]: [P] }, clip: theirs }) }) } }); await settle(); await settle()
    q('turn[data-by="1"]')?.click(); await settle(); await later(200)
    open(); await settle()
    URL.createObjectURL = one => `blob:${(one as Blob).size}`
    expect(screen().ask.clipSaid(P)).toEqual({ kind: BAR.tells.clips.picture })
    const image = screen().ask.photo!(P, true) as HTMLImageElement
    await vi.waitFor(() => expect(image.getAttribute('src')).toBe(`blob:${small.blob.size}`))
    expect([calls.read, calls.stills, calls.media]).toEqual([[], [], []])
    // Large, it is only looked at: nothing takes it off.
    const large = screen().ask.photo!(P)!
    await drawn(large)
    expect(clipPart(large, 'off').hidden).toBe(true)
    expect(calls.keeps).toEqual([])
  })
})

describe('a voice note or a video taken at a place', () => {
  it('opens the sheet over the waiting screen for the point on that tick, and the entry names the clip there before the sheet says so', async () => {
    const { calls, at } = stand(AT_25); await settle()
    open()
    const before = screen().draws
    screen().ask.take('voice', tick(screen().entry(), 'min-25'))
    expect(screen().waiting).toEqual([true])
    expect(sheet()!.getAttribute('aria-label')).toBe('Voice note, 25 min')
    expect(sheet()!.parentElement!.parentElement, 'in a host of its own over the screen').toBe(screen().node.parentElement)
    // A second one is not opened over the first.
    screen().ask.take('video', 0.9)
    expect(document.querySelectorAll(`.${TAKE_CLASS}`)).toHaveLength(1)
    choose()
    await vi.waitFor(() => expect(stage()).toBe('kept'))
    expect(said()).toBe('Kept.')
    const sig = calls.kept[0]!
    expect(calls.keeps).toEqual([['min-25', [sig]]])
    // The screen was drawn again, with the clip at its point.
    expect(screen().draws).toBeGreaterThan(before)
    expect(block(screen().entry(), 'min-25')!.clips).toEqual([sig])
    expect(at.words, 'and no line was written for it').toBe(AT_25)
    expect(calls.wrote).toEqual([])
    // Done puts the sheet away: the screen is the reader's again, and is drawn.
    const drawnBefore = screen().draws
    sheet()!.querySelector<HTMLElement>(`.${TAKE_CLASS}-done`)!.click()
    await vi.waitFor(() => expect(sheet()).toBeNull())
    expect(q('take')).toBeNull()
    expect(screen().waiting).toEqual([true, false])
    expect(screen().draws).toBeGreaterThan(drawnBefore)
    expect(calls.forgot, 'a clip the entry names is never let go').toEqual([])
  })

  it('where no tick is, the place is the point a heading written there would be, and the clip alone makes it', async () => {
    const { calls, at } = stand(TOLD); await settle()
    open()
    screen().ask.take('voice', 0.15)
    expect(sheet()!.getAttribute('aria-label')).toBe('Voice note, 15%')
    choose()
    await vi.waitFor(() => expect(stage()).toBe('kept'))
    expect(calls.keeps).toEqual([['pct-15', [calls.kept[0]!]]])
    const entry = screen().entry()
    expect(entry.timeline!.points.map(one => one.id)).toContain('pct-15')
    expect(block(entry, 'pct-15')!.clips).toEqual([calls.kept[0]!])
    expect(at.words).toBe(TOLD)
  })

  it('with the whole smoke in view it is the whole smoke\u2019s, after the ones already there, and the sheet says the entry', async () => {
    const { calls } = stand(TOLD, { clips: { [WHOLE]: [A] } }); await settle()
    open()
    screen().ask.take('voice', null)
    expect(sheet()!.getAttribute('aria-label')).toBe('Voice note, Padron 1964')
    choose()
    await vi.waitFor(() => expect(stage()).toBe('kept'))
    expect(calls.keeps).toEqual([[WHOLE, [A, calls.kept[0]!]]])
    expect(screen().entry().clips).toEqual([A, calls.kept[0]!])
  })

  it('an entry that does not come to name it leaves the sheet up, saying so; Back then puts it away and the take is let go', async () => {
    const { calls, at } = stand(AT_25); await settle()
    open()
    at.names = false
    screen().ask.take('voice', tick(screen().entry(), 'min-25'))
    choose()
    await vi.waitFor(() => expect(stage()).toBe('held'))
    expect(said()).not.toBe('Kept.')
    expect(sheet(), 'the sheet stays').not.toBeNull()
    expect(screen().waiting).toEqual([true])
    expect(block(screen().entry(), 'min-25')!.clips).toBeUndefined()
    // Back is the sheet's own Done: never the screen's step while the sheet is up.
    expect(pages!.back()).toBe(true)
    await vi.waitFor(() => expect(sheet()).toBeNull())
    expect(pages!.near, 'the screen is still up under it').toBe(true)
    expect(screen().waiting).toEqual([true, false])
    expect(calls.forgot).toEqual([[calls.kept[0]!]])
  })

  it('an entry that has eight is told so on the sheet, and nothing is kept', async () => {
    const eight = ['1', '2', '3', '4', '5', '6', '7', '8'].map(hex)
    const { calls } = stand(AT_25, { clips: { [WHOLE]: eight.slice(0, 5), first: eight.slice(5) } }); await settle()
    open()
    screen().ask.take('voice', tick(screen().entry(), 'min-25'))
    choose()
    await vi.waitFor(() => expect(said()).toContain('8'))
    expect(calls.kept).toEqual([])
    expect(calls.keeps).toEqual([])
  })

  it('the sheet goes with the screen it stood over, and with the journal', async () => {
    stand(AT_25); await settle()
    open()
    screen().ask.take('voice', null)
    expect(sheet()).not.toBeNull()
    screen().close()
    expect([sheet(), q('take')]).toEqual([null, null])
    open()
    screen().ask.take('video', null)
    expect(sheet()!.dataset['kind']).toBe('video')
    pages!.drop(); pages = null
    expect(sheet()).toBeNull()
  })
})

describe('a clip taken off the entry being written', () => {
  it('stays drawn where it was with its Undo, its point with it, until the page is left; then it is let go', async () => {
    const { calls, at } = stand(TOLD, { clips: { 'min-25': [B, C] } }); await settle()
    open(); await settle()
    const node = screen().ask.clip(B, 'min-25')!
    await drawn(node)
    clipPart(node, 'off').click()
    await vi.waitFor(() => expect(calls.keeps).toEqual([['min-25', [C]]]))
    await settle()
    expect(state(node)).toBe('off')
    expect(at.clips).toEqual({ 'min-25': [C] })
    expect(block(screen().entry(), 'min-25')!.clips, 'where it was').toEqual([B, C])
    expect(screen().ask.clip(B, 'min-25')).toBe(node)
    // Undo puts it back where it stood.
    clipPart(node, 'undo').click()
    await vi.waitFor(() => expect(calls.keeps.at(-1)).toEqual(['min-25', [B, C]]))
    await settle()
    expect(state(node)).not.toBe('off')
    expect(calls.forgot).toEqual([])
    // The last one at its place taken off: the point it made is still drawn, with it.
    clipPart(node, 'off').click()
    await settle()
    const other = screen().ask.clip(C, 'min-25')!
    await drawn(other)
    clipPart(other, 'off').click()
    await settle()
    expect(at.clips).toEqual({})
    const entry = screen().entry()
    expect(entry.timeline!.points.map(one => one.id)).toContain('min-25')
    expect(block(entry, 'min-25')!.clips).toEqual([B, C])
    // The page is left: nothing can put them back any more.
    pages!.back()
    expect(pages!.near).toBe(false)
    // (Told in turn, after whatever was still being kept or let go: `#inTurn`.)
    await settle()
    expect(calls.forgot.flat().sort()).toEqual([B, C])
    open()
    expect(block(screen().entry(), 'min-25')).toBeUndefined()
  })
})

describe('an entry that is read', () => {
  const turn = async (): Promise<void> => { q('turn[data-by="1"]')?.click(); await settle(); await later(200) }

  it('shows its clips at their places, and is never offered a take nor a way to take one off', async () => {
    const { calls } = stand('', { more: { entries: entries({ one: read('One\nWrapper: Habano', { clips: { 'min-25': [B], [WHOLE]: [A] } }) }) } }); await settle(); await settle()
    await turn()
    open(); await settle()
    const entry = screen().entry()
    expect(entry.whose).toBe('own')
    expect(entry.clips).toEqual([A])
    expect(block(entry, 'min-25')!.clips).toEqual([B])
    expect(entry.timeline!.points.map(one => one.id)).toEqual(['min-25'])
    expect(screen().ask.takes(null)).toEqual([])
    expect(screen().ask.takes(0.4)).toEqual([])
    screen().ask.take('voice', 0.4)
    screen().ask.take('picture', null)
    expect(sheet()).toBeNull()
    expect(calls.opened).toEqual([])
    const node = screen().ask.clip(B, 'min-25')!
    await drawn(node)
    expect(node.dataset['kind']).toBe('video')
    expect(clipPart(node, 'off').hidden, 'only played').toBe(true)
    expect(calls.keeps).toEqual([])
  })

  it('one read from the hosts that offered it reads its clips from them, never as the room reads its own', async () => {
    const asked: string[] = []
    const theirs: NonNullable<PagesRead['clip']> = {
      read: async sig => { asked.push(sig); return { sig, type: 'audio/mp4', seconds: 3, bytes: 4, media: hex('7') } },
      media: async () => null,
      still: async () => null,
    }
    const { calls } = stand('', { more: { entries: entries({ one: read('One\nWrapper: Habano', { clips: { [WHOLE]: [A] }, clip: theirs }) }) } }); await settle(); await settle()
    await turn()
    open(); await settle()
    expect(asked).toEqual([A])
    expect(calls.read).toEqual([])
    expect(screen().ask.clipSaid(A)).toEqual({ kind: 'voice', seconds: 3 })
  })
})

describe('what the reviewers found (2026-12-27)', () => {
  const turn = async (): Promise<void> => { q('turn[data-by="1"]')?.click(); await settle(); await later(200) }
  const kinds = BAR.kinds as Readonly<Record<string, { readonly placed: boolean }>>

  it('what the plus may add is said in the bar\u2019s own names, and where each may be kept is the bar\u2019s own rule: the pages keep no copy of either', async () => {
    stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] } }); await settle()
    open(); await settle()
    // Every kind there is a way to add, in the json's order; at a place, those the json says are kept at a place.
    expect(screen().ask.takes(null)).toEqual(BAR.takes)
    expect(screen().ask.takes(0.4)).toEqual(BAR.takes.filter(kind => kinds[kind]!.placed))
    for (const kind of screen().ask.takes(null)) expect(kinds[kind]!.placed, `every kind the plus offers has a place: ${kind}`).toBe(true)
    expect(screen().ask.takes(null).length, 'and it offers some').toBeGreaterThan(0)
    // What a clip is said to be is one of the bar's kinds, by the json's own word for each.
    expect([screen().ask.clipSaid(A)!.kind, screen().ask.clipSaid(B)!.kind]).toEqual([BAR.tells.clips.voice, BAR.tells.clips.video])
    for (const kind of [BAR.tells.words, BAR.tells.pictures, ...Object.values(BAR.tells.clips)]) expect(Object.keys(kinds), kind).toContain(kind)
    // No second list of the kinds, and no rule of place, is written in the pages.
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const { dirname, join } = await import('node:path')
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'journal-pages.ts'), 'utf8')
    expect(source).not.toMatch(/TAKE_(NOTE|VOICE|VIDEO|PICTURE)\b/)
    expect(source).not.toMatch(/at === null &&[^\n]*#pictured\(\)/)
    expect(source).toContain('screenBarTakes(')
  })

  it('the silence the screen asks for one clip is that clip\u2019s alone; asked with no name, it is everything\u2019s', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const media = await SignatureService.sign(bytes.buffer)
    const { medias } = stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] }, records: [{ sig: A, type: 'audio/mp4', seconds: 5, bytes: 4, media }] }); await settle()
    medias.set(media, new Blob([bytes]))
    open(); await settle()
    const voice = screen().ask.clip(A, null)!, video = screen().ask.clip(B, 'min-25')!
    await drawn(voice); await drawn(video)
    clipPart(voice, 'play').click()
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    // What covered the viewport for the video was closed: the voice note in the bar plays on.
    screen().ask.quiet(B)
    expect(state(voice)).toBe('playing')
    screen().ask.quiet(A)
    expect(state(voice)).toBe('paused')
    clipPart(voice, 'play').click()
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    // The bar itself went out of sight.
    screen().ask.quiet()
    expect(state(voice)).toBe('paused')
  })

  it('the clips of an entry that was turned from are let go, every one: its element, its media and what it was read from', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const media = await SignatureService.sign(bytes.buffer)
    const { medias } = stand(TOLD, {
      clips: { [WHOLE]: [A], 'min-25': [B] }, records: [{ sig: A, type: 'audio/mp4', seconds: 5, bytes: 4, media }],
      more: { entries: entries({ one: read('One\nWrapper: Habano', { clips: { [WHOLE]: [C] } }) }) },
    })
    medias.set(media, new Blob([bytes]))
    await settle(); await settle()
    open(); await settle()
    const voice = screen().ask.clip(A, null)!, video = screen().ask.clip(B, 'min-25')!
    const row = document.createElement('div')
    document.body.append(row)
    row.append(voice, video)
    await drawn(voice); await drawn(video)
    clipPart(voice, 'play').click()
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    const revoked: string[] = []
    URL.revokeObjectURL = url => { revoked.push(url) }
    // Drawn again on the same entry, nothing is let go.
    screen().draw()
    expect([voice.parentElement, video.parentElement, revoked]).toEqual([row, row, []])
    // The reader turns to the entry beside it.
    screen().ask.turn(1)
    expect(state(voice)).toBe('paused')
    expect([voice.parentElement, video.parentElement], 'neither is held').toEqual([null, null])
    expect(revoked, 'the played one\u2019s media is let go').toEqual(['blob:clip'])
    expect(voice.querySelector('audio,video'), 'and what played it').toBeNull()
    // The entry now in sight has its own, a new element.
    const theirs = screen().ask.clip(C, null)!
    expect(theirs.isConnected || theirs.parentElement === null).toBe(true)
    expect(theirs).not.toBe(voice)
    // Turned back, the first entry's clips are made anew: they were not kept behind the reader's back.
    screen().ask.turn(-1)
    const again = screen().ask.clip(A, null)!
    expect(again).not.toBe(voice)
    await drawn(again)
    expect(again.dataset['kind']).toBe('voice')
  })

  it('closed and opened again on the same entry, a clip is the element it was, and what played is silent', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const media = await SignatureService.sign(bytes.buffer)
    const { medias } = stand(TOLD, { clips: { [WHOLE]: [A] }, records: [{ sig: A, type: 'audio/mp4', seconds: 5, bytes: 4, media }] }); await settle()
    medias.set(media, new Blob([bytes]))
    open(); await settle()
    const voice = screen().ask.clip(A, null)!
    await drawn(voice)
    clipPart(voice, 'play').click()
    await vi.waitFor(() => expect(state(voice)).toBe('playing'))
    pages!.back()
    expect(state(voice)).toBe('paused')
    open()
    expect(screen().ask.clip(A, null)).toBe(voice)
  })

  it('a clip whose record did not come is asked for again the next time the entry is told, and the screen is drawn again only for one that came', async () => {
    const { calls, records } = stand(TOLD, { clips: { [WHOLE]: [A], 'min-25': [B] } })
    // The host that keeps the video's record is away. (The page itself reads nothing: only the screen asks.)
    const video = records.get(B)!
    records.delete(B)
    await settle()
    open(); await settle()
    const reads = (sig: string): number => calls.read.filter(one => one === sig).length
    expect(screen().ask.clipSaid(A)).toEqual({ kind: BAR.tells.clips.voice, seconds: 42 })
    expect(screen().ask.clipSaid(B)).toBeUndefined()
    // The voice note's record came, so the screen was drawn again, once; that telling asked for the video's once more, and nothing was drawn for nothing after it (no ring of draws).
    expect([reads(A), reads(B), screen().draws]).toEqual([1, 2, 1])
    // Told again while it is still away: asked once more, and still nothing drawn by itself.
    screen().draw(); await settle()
    expect([reads(A), reads(B), screen().draws]).toEqual([1, 3, 2])
    // The host answers a moment later: the next telling reads it, and the screen is drawn again so its icon says what it is.
    records.set(B, video)
    screen().draw(); await settle()
    expect(screen().ask.clipSaid(B)).toEqual({ kind: BAR.tells.clips.video, seconds: 9 })
    expect([reads(A), reads(B), screen().draws]).toEqual([1, 4, 4])
    // And then it is settled: told again, nothing more is read or drawn.
    screen().draw(); await settle()
    expect([reads(A), reads(B), screen().draws]).toEqual([1, 4, 5])
  })

  it('a record that comes by the clip\u2019s own asking, after it was missed, has the screen drawn again', async () => {
    const { calls, records } = stand(TOLD, { clips: { [WHOLE]: [A] } })
    const voice = records.get(A)!
    records.delete(A)
    await settle()
    open(); await settle()
    expect(screen().ask.clipSaid(A)).toBeUndefined()
    // The reader presses the icon: the clip's own element is made and reads its record itself.
    const node = screen().ask.clip(A, null)!
    await vi.waitFor(() => expect(state(node)).toBe('failed'))
    const before = screen().draws
    records.set(A, voice)
    // Its own "Try again".
    clipPart(node, 'play').click()
    await vi.waitFor(() => expect(state(node)).toBe('idle'))
    await settle()
    expect(screen().ask.clipSaid(A)).toEqual({ kind: BAR.tells.clips.voice, seconds: 42 })
    expect(screen().draws).toBe(before + 1)
    expect(calls.read.length).toBeGreaterThanOrEqual(3)
  })

  it('a photograph that did not come takes itself out, and is asked for again by whoever asks next', async () => {
    let away = true
    const asked: string[] = []
    const P = hex('d')
    stand(TOLD, { more: {
      kept: () => ({ marks: null, pictures: { name: 'photo', sigs: [P] }, said: new Set<string>() }),
      picture: async sig => { asked.push(sig); return away ? null : new Blob([new Uint8Array([1])]) },
    } }); await settle()
    open(); await settle()
    // The page under the screen showed it too, and its read came to nothing.
    expect(asked).toEqual([P])
    const first = screen().ask.photo!(P) as HTMLImageElement
    const thumb = document.createElement('span')
    thumb.append(first)
    await settle()
    // The screen's asking is not answered from that miss: it is read again, and what did not come is gone from where it was put.
    expect([asked.length, thumb.childElementCount]).toEqual([2, 0])
    const second = screen().ask.photo!(P) as HTMLImageElement
    thumb.append(second)
    await settle()
    expect([asked.length, thumb.childElementCount]).toEqual([3, 0])
    away = false
    const third = screen().ask.photo!(P) as HTMLImageElement
    thumb.append(third)
    await settle()
    expect([asked.length, thumb.firstElementChild, third.getAttribute('src')]).toEqual([4, third, 'blob:clip'])
    // Once it came it is read no more.
    const fourth = screen().ask.photo!(P) as HTMLImageElement
    await settle()
    expect([asked.length, fourth.getAttribute('src')]).toEqual([4, 'blob:clip'])
  })
})

describe('what the reviewers found (2026-12-28)', () => {
  // What this room keeps first is named hex('4'): a picture drawn again from the same file is the same bytes, so the same clip.
  const P = hex('4')
  const PICTURE = { sig: P, type: 'image/webp', bytes: 5, media: hex('9') } as ClipRecord
  const again = (): void => { drawing.drawn = () => ({ ok: true, media: new Blob([new Uint8Array([1, 2, 3, 4, 5])]), type: 'image/webp' }) }
  const file = (): Blob => new Blob([new Uint8Array([9, 9, 9])], { type: 'image/jpeg' })
  const pressWay = (word: string): void => {
    const way = [...sheet()!.querySelectorAll<HTMLElement>('button')].find(one => !one.hidden && one.textContent === word)
    if (!way) throw new Error(`nothing on the sheet called "${word}"`)
    way.click()
  }

  describe('a picture taken off on the page and chosen again from the same file', () => {
    it.each([
      ['at the same place', 25 / 70, 'min-25'],
      ['at another place', 0.8, 'pct-80'],
    ])('%s: it is the entry\'s again, its own element says "Taken off." no more, and a press shows it', async (_where, at, place) => {
      const { calls, at: held } = stand(AT_25, { clips: { 'min-25': [P] }, records: [PICTURE] }); await settle()
      open(); await settle()
      again()
      // Opened large from the bar (the clip's own element), and taken off with its bin.
      const node = screen().ask.photo!(P)!
      await drawn(node)
      clipPart(node, 'off').click()
      await vi.waitFor(() => expect(held.clips).toEqual({}))
      await settle()
      expect(state(node)).toBe('off')
      // The plus, Picture, the same file.
      screen().ask.take(BAR.tells.clips.picture, place === 'min-25' ? tick(screen().entry(), 'min-25') : at)
      choose(file())
      await vi.waitFor(() => expect(said()).toBe('Kept.'))
      expect(calls.kept, 'the same clip').toEqual([P])
      expect(held.clips).toEqual({ [place]: [P] })
      // Its element on the page is the one it was, and it is not taken off any more.
      expect(state(node)).not.toBe('off')
      expect(clipPart(node, 'gone-said').textContent).toBe('')
      expect(pages!.back()).toBe(true)
      await vi.waitFor(() => expect(sheet()).toBeNull())
      expect(block(screen().entry(), place)!.clips).toEqual([P])
      // Pressed from the bar again, the cover holds the picture, read as any press reads it: never a dead "Taken off. Undo".
      const before = calls.media.length
      expect(screen().ask.photo!(P)).toBe(node)
      await vi.waitFor(() => expect(calls.media.length).toBeGreaterThan(before))
      expect(state(node)).not.toBe('off')
      // The entry holds it: leaving the page lets nothing of it go.
      pages!.back()
      await settle()
      expect(calls.forgot.flat()).not.toContain(P)
    })
  })

  describe('the same file chosen again at the very place that holds it', () => {
    it('is said to be in the entry already, as it is at any other place: never "Kept." for nothing, and the sheet cannot take the first one off', async () => {
      const { calls, at: held } = stand(AT_25, { clips: { 'min-25': [P] }, records: [PICTURE] }); await settle()
      open(); await settle()
      again()
      screen().ask.take(BAR.tells.clips.picture, tick(screen().entry(), 'min-25'))
      choose(file())
      await vi.waitFor(() => expect(said()).toBe('That one is already in this entry. Choose another.'))
      expect(calls.kept).toEqual([P])
      expect(calls.keeps, 'the entry was asked for nothing').toEqual([])
      expect(stage()).toBe('ways')
      // The sheet did not make that clip its own: it offers nothing that takes it off.
      expect([...sheet()!.querySelectorAll('button')].map(one => one.textContent)).not.toContain('Take it off')
      expect(pages!.back()).toBe(true)
      await vi.waitFor(() => expect(sheet()).toBeNull())
      await settle()
      expect([held.clips, calls.forgot]).toEqual([{ 'min-25': [P] }, []])
    })
  })

  describe('a clip taken off in what covered the viewport', () => {
    const Q = hex('e')
    const two = () => stand(AT_25, { clips: { 'min-25': [P, Q] }, records: [PICTURE, { sig: Q, type: 'image/jpeg', bytes: 2, media: hex('8') } as ClipRecord] })

    it('goes with the cover: it is let go, and the screen is drawn again without it, so the bar and the tick stop showing a picture the entry no longer names', async () => {
      const { calls, at: held } = two(); await settle()
      open(); await settle()
      const node = screen().ask.photo!(P)!
      await drawn(node)
      clipPart(node, 'off').click()
      await vi.waitFor(() => expect(held.clips).toEqual({ 'min-25': [Q] }))
      await settle()
      // While the cover is up it is drawn where it was, with its "Undo".
      expect(block(screen().entry(), 'min-25')!.clips).toEqual([P, Q])
      expect(state(node)).toBe('off')
      const draws = screen().draws
      // The cover is closed: nothing is left that could put it back.
      screen().ask.uncovered(P)
      await settle()
      expect(calls.forgot).toEqual([[P]])
      expect(node.isConnected).toBe(false)
      expect(screen().draws).toBe(draws + 1)
      expect(block(screen().entry(), 'min-25')!.clips).toEqual([Q])
      // Asked for again it is made anew (it would be, were it kept again): never the element that said "Taken off."
      expect(screen().ask.clip(P, 'min-25')).not.toBe(node)
    })

    it('one put back with its "Undo" before the cover closed stays, and so does one that was never taken off', async () => {
      const { calls, at: held } = two(); await settle()
      open(); await settle()
      const node = screen().ask.photo!(P)!
      await drawn(node)
      clipPart(node, 'off').click()
      await vi.waitFor(() => expect(held.clips).toEqual({ 'min-25': [Q] }))
      clipPart(node, 'undo').click()
      await vi.waitFor(() => expect(held.clips).toEqual({ 'min-25': [P, Q] }))
      await settle()
      const draws = screen().draws
      screen().ask.uncovered(P)
      screen().ask.uncovered(Q)
      // And a photograph of the entry's flat list is no clip at all.
      screen().ask.uncovered(hex('f'))
      await settle()
      expect([calls.forgot, screen().draws]).toEqual([[], draws])
      expect(screen().ask.photo!(P)).toBe(node)
      expect(block(screen().entry(), 'min-25')!.clips).toEqual([P, Q])
    })
  })

  describe('a clip let go and a clip kept, on a device that holds both in one row', () => {
    it('are done one after the other: the picture taken off on the sheet is let go before the same file is kept again, however long letting go takes', async () => {
      // A visitor's device: letting a clip go reads every entry and then deletes its row, and answers when that is done.
      const order: string[] = []
      let letGo!: () => void
      const forget = (sigs: readonly string[]): Promise<void> => {
        order.push(`forget ${sigs.join()} begun`)
        return new Promise<void>(done => { letGo = () => { order.push('forget done'); done() } })
      }
      let kept = 0
      const { at: held } = stand(TOLD, {
        forget,
        // The same file drawn again is the same bytes: the same clip both times.
        keep: async () => { order.push(`keep ${++kept}`); return P },
        records: [PICTURE],
      }); await settle()
      open(); await settle()
      again()
      screen().ask.take(BAR.tells.clips.picture, 0.4)
      choose(file())
      await vi.waitFor(() => expect(said()).toBe('Kept.'))
      pressWay('Take it off')
      await vi.waitFor(() => expect(held.clips).toEqual({}))
      await vi.waitFor(() => expect(stage()).toBe('ways'))
      // The same photograph is chosen again: the sheet lets the one taken off go, and keeps what was chosen.
      choose(file())
      await vi.waitFor(() => expect(order).toContain(`forget ${P} begun`))
      await later(30)
      // Not kept while the row it would be written to is still being deleted.
      expect(order).toEqual(['keep 1', `forget ${P} begun`])
      letGo()
      await vi.waitFor(() => expect(said()).toBe('Kept.'))
      expect(order).toEqual(['keep 1', `forget ${P} begun`, 'forget done', 'keep 2'])
      expect(held.clips).toEqual({ 'pct-40': [P] })
    })

    it('letting go that fails holds nothing up', async () => {
      const { calls, at: held } = stand(TOLD, { forget: () => Promise.reject(new Error('no device')), records: [PICTURE] }); await settle()
      open(); await settle()
      again()
      screen().ask.take(BAR.tells.clips.picture, 0.4)
      choose(file())
      await vi.waitFor(() => expect(said()).toBe('Kept.'))
      pressWay('Take it off')
      await vi.waitFor(() => expect(stage()).toBe('ways'))
      choose(file())
      await vi.waitFor(() => expect(said()).toBe('Kept.'))
      expect(calls.kept).toHaveLength(2)
      expect(Object.values(held.clips).flat()).toEqual([calls.kept[1]])
    })
  })
})
