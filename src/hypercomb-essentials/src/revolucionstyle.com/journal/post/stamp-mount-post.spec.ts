// revolucionstyle.com/journal/post/stamp-mount-post.spec.ts
//
// POSTING FROM EACH SURFACE (W3-R17, the unit's proof). The flat page and the
// wall are opened as the hive opens them (their mounts), the stamp they set
// out is pressed as a hand presses it, and the room's own seam
// (decor/scene/seams/post-press.ts) answers, with only the hive's means stood
// in for. These cases hold:
//   - from the flat page: the card turned up, Everyone chosen, pressed, the
//     wax lands where it went; the wax takes it back;
//   - from the wall: the same, and every press that was carried makes the
//     wall read again, so the entry is seen among the others at once; the
//     stamp names the entry it posts (the cigar and the day), and its card
//     turns up as a layer, so the table is not laid out again;
//   - a page sets its stamp out only once the seam has told how ITS entry
//     stands: a record kept on the bus for another entry is never shown as
//     this one's, and where the seam tells nothing, no stamp is offered;
//   - the stamp wears the room's stamp's own still as its face, on both;
//   - the wall's words naming the entry are said in every language.
// Nothing here reaches a host. (The phone's post page posts through the same
// stamp in journal-post.drone.spec.ts.)

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { stampEnglish } from '../../decor/artifacts/stamp/stamp-words.js'
import { scenePostPress, type PostPressIo } from '../../decor/scene/seams/post-press.js'
import type { EntryKept, EntryRead } from '../entry/journal-store.js'
import { FlatJournalMount } from '../flat/flat-journal-mount.js'
import { FlatStills } from '../flat/flat-journal-stills.js'
import { flatEnglish } from '../flat/flat-journal-words.js'
import { JournalWallMount, type WallStampEntry } from '../wall/wall-mount.js'
import type { WallRead } from '../wall/wall-read.js'
import { sourcesState } from '../../../pools/pool-sources.js'
import { STAMP_PAGE_CLASS } from './stamp-page.js'
import { pageStamp, type PageStamp, type PageStampMade } from './stamp-page-press.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ENTRY = ['cigar-journal', 'padron-1964-2026-12-18-a1b2c3']
const ENTRY_SIG = 'e'.repeat(64)
const NEWS = 'journal:stamp:news'
const WAIT = { timeout: 3000, interval: 5 }
const WALL_WORDS = JSON.parse(readFileSync(join(HERE, '..', 'wall', 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const flush = async (): Promise<void> => { for (let turn = 0; turn < 6; turn++) await new Promise(done => setTimeout(done, 0)) }

afterEach(async () => {
  await scenePostPress.settled()
  scenePostPress.using(null)
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

/** A hive the seam works with, as the seam's own spec stands one in. */
class Hive {
  lit = false
  readonly calls: string[] = []
  io(): PostPressIo {
    return {
      visitor: async () => false,
      lit: async () => this.lit,
      light: async (_route, on) => { this.calls.push(on ? 'light' : 'unlight'); this.lit = on; return true },
      publish: async () => { this.calls.push('publish'); return { ok: true, pools: [{ meaning: 'journal:entry', count: this.lit ? 1 : 0 }] } },
      row: async () => ({ ok: true, sig: 'r'.repeat(64), journal: 'j'.repeat(64) }),
      circle: async () => ({ joined: false }),
      inCircle: async () => false,
      share: async () => false,
      wall: async () => ({ others: 0, pile: null }),
      holds: async () => null,
      nameCigar: async () => undefined,
      answers: async () => undefined,
    }
  }
}

const part = (root: ParentNode, key: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-key="${key}"]`)
const pressOf = (root: ParentNode): HTMLButtonElement => root.querySelector<HTMLButtonElement>('.hc-jstamp-press')!

/** Turn the card up, choose Everyone, press: the post. Answers when the wax has landed. */
async function post(root: HTMLElement): Promise<void> {
  pressOf(root).click()
  await vi.waitFor(() => expect(part(root, 'stamp-reach-published')).not.toBeNull(), WAIT)
  part(root, 'stamp-reach-published')!.click()
  expect(part(root, 'stamp-reach-published')!.getAttribute('aria-checked')).toBe('true')
  pressOf(root).click()
  await vi.waitFor(() => expect(part(root, 'stamp-seal-published')).not.toBeNull(), WAIT)
}

/** Press the wax: the post taken back. Answers when the wax has gone. */
async function takeBack(root: HTMLElement): Promise<void> {
  part(root, 'stamp-seal-published')!.click()
  await vi.waitFor(() => expect(root.querySelector('.hc-jstamp-seal')).toBeNull(), WAIT)
}

// ── the flat page ────────────────────────────────────────────────────────

interface FlatOver {
  stand?: (at: readonly string[]) => Promise<void>
  stills?: FlatStills
  roles?: Record<string, string>
}

const flatMount = (over: FlatOver = {}) => {
  const read = vi.fn(async (): Promise<EntryRead> =>
    ({ from: 'journal', sig: ENTRY_SIG, journal: { when: 1_797_600_000, salt: 's'.repeat(32), sig: ENTRY_SIG }, text: 'Even burn.', wordsHeld: true } as unknown as EntryRead))
  const stamps: PageStamp[] = []
  const roles = over.roles ?? {}
  const mount = new FlatJournalMount({
    store: () => ({ read, keep: async () => ({ ok: false, unkept: 'hive' }) as EntryKept }),
    registry: () => ({ names: () => Object.keys(roles), has: (word: string) => word in roles, roleOf: (word: string) => roles[word], load: async () => [] }) as never,
    resolve: { words: async () => Object.keys(roles), bring: async () => [] },
    choices: { answers: async () => [], offer: () => ({ close: () => undefined }) },
    catalog: () => undefined,
    ratingWords: async () => [],
    readOnly: () => false,
    say: flatEnglish,
    locale: () => 'en',
    ...(over.stand ? { post: { stand: over.stand } } : {}),
    ...(over.stills ? { stills: over.stills } : {}),
    stamp: (made: PageStampMade) => { const made1 = pageStamp({ ...made, name: 'flat', say: stampEnglish }); stamps.push(made1); return made1 },
  })
  return { mount, stamps }
}

const flatStamp = async (mount: FlatJournalMount): Promise<HTMLElement> =>
  vi.waitFor(() => {
    const root = mount.page?.element.querySelector<HTMLElement>(`.hc-jflat-stamp .${STAMP_PAGE_CLASS}`)
    expect(root).toBeTruthy()
    return root!
  }, WAIT)

describe('posting from the flat page', () => {
  it('the card turned up, Everyone chosen, pressed: the seam posts it and the wax lands; the wax takes it back', async () => {
    const hive = new Hive()
    scenePostPress.using(hive.io())
    const { mount } = flatMount()
    mount.open(ENTRY)
    const root = await flatStamp(mount)
    // Every entry starts where only its writer reads it.
    expect(root.querySelector('.hc-jstamp-stands')!.textContent).toBe(stampEnglish('journal.stamp.unposted'))
    await post(root)
    expect(hive.lit).toBe(true)
    expect(hive.calls).toEqual(['light', 'publish'])
    // The lit eyelet lies where the wax does, never on Only me.
    expect(part(root, 'stamp-reach-published')!.dataset['mark']).toBe('eyelet')
    expect(part(root, 'stamp-reach-me')!.dataset['mark']).toBe('hole')
    await takeBack(root)
    expect(hive.lit).toBe(false)
    mount.close()
    expect(root.isConnected).toBe(false)
  })

  it('never shows a record kept for another entry as this one\'s, and sets the stamp out only once its own is told', async () => {
    scenePostPress.using(new Hive().io())
    // What the room told last, for another tile, is kept on the bus and handed to every late listener.
    EffectBus.emit(NEWS, { posted: 'published', entry: 'cigar-journal/another-tile' })
    let tell: () => void = () => undefined
    const stand = vi.fn((at: readonly string[]) => new Promise<void>(done => {
      tell = () => { EffectBus.emit(NEWS, { posted: null, entry: at.join('/') }); done() }
    }))
    const { mount, stamps } = flatMount({ stand })
    mount.open(ENTRY)
    await flush()
    expect(stand).toHaveBeenCalledWith(ENTRY)
    const made = stamps[0]!
    // Made, listening, but not on the page: nothing it shows yet was told for this entry.
    expect(made.state.posted).toBeNull()
    expect(made.heard).toBe(false)
    expect(mount.page!.element.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    tell()
    const root = await flatStamp(mount)
    expect(made.state.posted).toBeNull()
    expect(made.state.entry).toBe(ENTRY.join('/'))
    expect(root.querySelector('.hc-jstamp-stands')!.textContent).toBe(stampEnglish('journal.stamp.unposted'))
    // Another entry's record told later still changes nothing here.
    EffectBus.emit(NEWS, { posted: 'published', entry: 'cigar-journal/another-tile' })
    expect(made.state.posted).toBeNull()
    mount.close()
  })

  it('offers no stamp where the seam could not tell how the entry stands', async () => {
    const { mount } = flatMount({ stand: async () => { throw new Error('no answer') } })
    mount.open(ENTRY)
    await flush()
    await flush()
    expect(mount.page!.element.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    mount.close()
  })

  it('wears the room\'s stamp\'s own still as its face, asked for in its role', async () => {
    const asked: string[] = []
    const stills = new FlatStills({
      can: () => true,
      parts: async (_registry, _at, wanted) => wanted.map(one => { asked.push(one.word); return { artifact: { name: one.word } } }) as never,
      setup: async () => ({ tier: 'high' }) as never,
      take: async () => ({ ok: true, still: { bytes: new Uint8Array([1]) } }) as never,
      url: () => 'blob:the-stamp',
      revoke: () => undefined,
    })
    const { mount } = flatMount({ stand: async at => { EffectBus.emit(NEWS, { posted: null, entry: at.join('/') }) }, stills, roles: { stamp: 'press' } })
    mount.open(ENTRY)
    const root = await flatStamp(mount)
    await vi.waitFor(() => expect(root.querySelector<HTMLImageElement>('img.hc-jstamp-face')?.getAttribute('src')).toBe('blob:the-stamp'), WAIT)
    expect(asked).toEqual(['stamp'])
    expect(root.hasAttribute('data-face')).toBe(true)
    mount.close()
  })
})

// ── the wall ─────────────────────────────────────────────────────────────

const enSay = (key: string, params?: Record<string, string | number>): string =>
  (WALL_WORDS['en']![key] ?? key).replace(/\{(\w+)\}/g, (hole, name: string) => (params && name in params ? String(params[name]) : hole))

interface WallOver {
  entry?: boolean | WallStampEntry
  stand?: (at: readonly string[]) => Promise<void>
  face?: string | null
}

const wallMount = (over: WallOver = {}) => {
  const read = vi.fn(async (): Promise<WallRead> => ({ cards: [], pools: 0 }))
  const stamps: PageStamp[] = []
  const mount = new JournalWallMount({
    say: enSay,
    locale: () => 'en',
    readOnly: () => false,
    sources: async () => sourcesState([], [], ''),
    read,
    entry: async () => over.entry ?? { cigar: 'Padrón 1964 Torpedo', when: 1_797_600_000 },
    post: over.stand ? { stand: over.stand } : scenePostPress,
    face: async () => over.face ?? null,
    stamp: (made: PageStampMade) => { const made1 = pageStamp({ ...made, name: 'wall', say: stampEnglish }); stamps.push(made1); return made1 },
  })
  return { mount, read, stamps }
}

const wallStamp = async (): Promise<HTMLElement> =>
  vi.waitFor(() => {
    const root = document.querySelector<HTMLElement>(`.hc-journal-wall-posting .${STAMP_PAGE_CLASS}`)
    expect(root).toBeTruthy()
    return root!
  }, WAIT)

describe('posting from the wall', () => {
  it('posts from the stamp in its head, and every press carried makes the wall read again, so the entry is seen there at once', async () => {
    const hive = new Hive()
    scenePostPress.using(hive.io())
    const { mount, read } = wallMount()
    mount.open(ENTRY)
    const root = await wallStamp()
    await vi.waitFor(() => expect(read).toHaveBeenCalled(), WAIT)
    await flush()
    const before = read.mock.calls.length
    // Its card turns up as a layer over the table: the table is not laid out again.
    expect(root.hasAttribute('data-float')).toBe(true)
    await post(root)
    expect(hive.lit).toBe(true)
    await vi.waitFor(() => expect(read.mock.calls.length).toBe(before + 1), WAIT)
    await takeBack(root)
    expect(hive.lit).toBe(false)
    await vi.waitFor(() => expect(read.mock.calls.length).toBe(before + 2), WAIT)
    mount.close()
    expect(root.isConnected).toBe(false)
    EffectBus.clear()
  })

  it('a press that changed nothing reads nothing again', async () => {
    const hive = new Hive()
    const io = hive.io()
    scenePostPress.using({ ...io, light: async () => false })
    const { mount, read } = wallMount()
    mount.open(ENTRY)
    const root = await wallStamp()
    await vi.waitFor(() => expect(read).toHaveBeenCalled(), WAIT)
    await flush()
    const before = read.mock.calls.length
    pressOf(root).click()
    part(root, 'stamp-reach-published')!.click()
    pressOf(root).click()
    await vi.waitFor(() => expect(root.querySelector('.hc-jstamp-status.is-alert')).not.toBeNull(), WAIT)
    await flush()
    expect(read.mock.calls.length).toBe(before)
    mount.close()
    EffectBus.clear()
  })

  it('names the entry it posts, its cigar and its day, on the card and beside the stamp', async () => {
    scenePostPress.using(new Hive().io())
    const { mount } = wallMount()
    mount.open(ENTRY)
    const root = await wallStamp()
    const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(1_797_600_000 * 1000))
    expect(root.querySelector('.hc-jstamp-about')!.textContent).toBe(`Your smoke of Padrón 1964 Torpedo, ${day}`)
    pressOf(root).click()
    expect(root.querySelector('.hc-jstamp-title')!.textContent).toBe(`Who can read your smoke of Padrón 1964 Torpedo, ${day}`)
    mount.close()
    const plain = wallMount({ entry: { cigar: '', when: 1_797_600_000 } })
    plain.mount.open(ENTRY)
    const bare = await wallStamp()
    expect(bare.querySelector('.hc-jstamp-about')!.textContent).toBe(`Your entry of ${day}`)
    plain.mount.close()
    EffectBus.clear()
  })

  it('never shows a record kept for another entry as this one\'s, and offers none where the seam tells nothing', async () => {
    scenePostPress.using(new Hive().io())
    EffectBus.emit(NEWS, { posted: 'published', entry: 'cigar-journal/another-tile' })
    const silent = wallMount({ stand: async () => undefined })
    silent.mount.open(ENTRY)
    await flush()
    await flush()
    expect(silent.stamps).toHaveLength(1)
    expect(silent.stamps[0]!.state.posted).toBeNull()
    expect(document.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    expect(document.querySelector<HTMLElement>('.hc-journal-wall-posting')!.hidden).toBe(true)
    silent.mount.close()
    const told = wallMount()
    told.mount.open(ENTRY)
    const root = await wallStamp()
    expect(told.stamps.at(-1)!.state.posted).toBeNull()
    expect(root.querySelector('.hc-jstamp-stands')!.textContent).toBe(stampEnglish('journal.stamp.unposted'))
    told.mount.close()
    EffectBus.clear()
  })

  it('wears the room\'s stamp\'s own still as its face', async () => {
    scenePostPress.using(new Hive().io())
    const { mount } = wallMount({ face: 'blob:the-stamp' })
    mount.open(ENTRY)
    const root = await wallStamp()
    await vi.waitFor(() => expect(root.querySelector<HTMLImageElement>('img.hc-jstamp-face')?.getAttribute('src')).toBe('blob:the-stamp'), WAIT)
    mount.close()
    EffectBus.clear()
  })
})

describe('the wall\'s words naming the entry', () => {
  it('are said in every language the wall speaks, each in its own words, with the cigar and the day kept', () => {
    const keys = ['title', 'title-day', 'about', 'about-day'].map(key => `journal.wall.stamp.${key}`)
    expect(Object.keys(WALL_WORDS)).toHaveLength(14)
    for (const [locale, said] of Object.entries(WALL_WORDS)) {
      for (const key of keys) {
        const text = said[key]
        expect(text, `${locale} ${key}`).toBeTruthy()
        if (locale !== 'en') expect(text, `${locale} ${key}`).not.toBe(WALL_WORDS['en']![key])
        expect(text, `${locale} ${key}`).toContain('{date}')
        if (!key.endsWith('-day')) expect(text, `${locale} ${key}`).toContain('{cigar}')
      }
    }
  })
})
