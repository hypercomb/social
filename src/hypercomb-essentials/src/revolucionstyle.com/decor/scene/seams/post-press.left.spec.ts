// revolucionstyle.com/decor/scene/seams/post-press.left.spec.ts
//
// WHAT A PUBLISH LEFT BEHIND (D-55): an entry's videos and voice notes go
// after its row, and one that did not go is named by the publish. The seam
// keeps what the last publish of the journal's pool left, whoever published
// (its own press, or the pools bar on the bus), and answers which of an
// entry's clips those are. What a publish said goes with the page, so after
// a reload it asks the site itself, and only of an entry that is published.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIGHTS_PUBLISHED, type LightsPublished } from '../../../../pools/lights-contract.js'
import { JOURNAL_ENTRY_MEANING } from '../../../journal/entry/journal-row.js'
import { clipsRoomSaid } from '../../../journal/clips/clip-words.js'
import type { PostPressIo, PostPressPublished, PostPressRow, ScenePostPress } from './post-press.js'

const ENTRY = ['cigar-journal', 'padron-1964-2026-12-11-a1b2c3']
const OTHER = ['cigar-journal', 'another-2026-12-12-d4e5f6']
const sig = (letter: string): string => letter.repeat(64)
const VIDEO = { clip: sig('1'), media: sig('a') }
const VOICE = { clip: sig('2'), media: sig('b') }

type Bus = typeof import('@hypercomb/core').EffectBus

let bus: Bus
let seam: ScenePostPress
let lit: boolean
let next: PostPressPublished
let rows: Record<string, PostPressRow>
/** What the site holds, or null where it cannot be asked; and every question it was asked. */
let site: readonly string[] | null
let asked: string[][]

const published = (left?: readonly string[], count = 1): PostPressPublished => ({
  ok: true,
  pools: [{ meaning: JOURNAL_ENTRY_MEANING, count, ...(left ? { left } : {}) }, { meaning: 'recipe:card', count: 2 }],
  ...(left ? { left } : {}),
})

const io = (): Partial<PostPressIo> => ({
  visitor: async () => false,
  lit: async () => lit,
  light: async (_route, on) => { lit = on; return true },
  publish: async () => next,
  row: async route => rows[route.join('/')] ?? { ok: false },
  holds: async () => lit,
  circle: async () => ({ joined: false }),
  inCircle: async () => false,
  share: async () => false,
  wall: async () => ({ others: 0, pile: null }),
  nameCigar: async () => undefined,
  cover: async () => undefined,
  answers: async () => undefined,
  siteHolds: async sigs => { asked.push([...sigs]); return site ? sigs.filter(sig => site!.includes(sig)) : null },
})

beforeEach(async () => {
  vi.resetModules()
  Reflect.deleteProperty(globalThis, '__hypercombEffectBus')
  bus = (await import('@hypercomb/core')).EffectBus
  seam = (await import('./post-press.js')).scenePostPress
  lit = false
  site = null
  asked = []
  next = published()
  rows = {
    [ENTRY.join('/')]: { ok: true, sig: sig('r'), journal: sig('j'), clips: [VIDEO, VOICE] },
    [OTHER.join('/')]: { ok: true, sig: sig('s'), journal: sig('k') },
  }
  seam.using(io())
})

afterEach(() => { seam.using(null) })

describe('what a publish left behind reaches the page', () => {
  it('names the pools\' own effect as the pools name it', () => {
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'post-press.ts'), 'utf8')
    expect(source).toContain(`const PUBLISHED_EFFECT = '${LIGHTS_PUBLISHED}'`)
  })

  it('never reads as a module that must load at boot: it listens by a name it holds', () => {
    // The generator of the boot list (hypercomb-essentials/scripts/prepare.ts, SIDE_EFFECT_PATTERN) takes any line
    // that STARTS with one of these calls for a registration at load, wherever in the file it stands, and puts the
    // file in side-effects.ts. This seam is loaded with the scene and never before it.
    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'post-press.ts'), 'utf8')
    expect(source).not.toMatch(/^[ \t]*(register(?:<[^>]*>)?\(|window\.ioc\??\.register(?:\?\.)?\(|EffectBus\.on(?:<[^>]*>)?\()/m)
    const boot = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../side-effects.ts'), 'utf8')
    expect(boot).not.toContain('/scene/seams/')
  })

  it('nothing is left where nothing was published', async () => {
    expect(await seam.left(ENTRY)).toEqual([])
  })

  it('a publish from the page that left a clip behind: the entry is published, and the clip is named by its record', async () => {
    next = published([VIDEO.media])
    expect(await seam.publish(ENTRY)).toBe(true)
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
    // An entry with no clips, and one with no tile, have none left.
    expect(await seam.left(OTHER)).toEqual([])
    expect(await seam.left(['cigar-journal', 'nowhere'])).toEqual([])
  })

  it('publishing again and everything going clears it', async () => {
    next = published([VIDEO.media, VOICE.media])
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip, VOICE.clip])
    next = published()
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([])
  })

  it('the pools bar\'s own publish is heard too, on the bus', async () => {
    await seam.stand(ENTRY)
    const said: LightsPublished = { at: 1, ok: true, host: 'example.com', pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, left: [VOICE.media] }], left: [VOICE.media] }
    bus.emit(LIGHTS_PUBLISHED, said)
    expect(await seam.left(ENTRY)).toEqual([VOICE.clip])
  })

  it('a publish said before the room opened is heard when it opens: it is a last value', async () => {
    bus.emit(LIGHTS_PUBLISHED, { at: 1, ok: true, host: 'example.com', pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, left: [VIDEO.media] }] })
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
  })

  it('a publish that did not reach the journal\'s pool says nothing of its clips', async () => {
    next = published([VIDEO.media])
    await seam.publish(ENTRY)
    bus.emit(LIGHTS_PUBLISHED, { at: 2, ok: false, host: 'example.com', pools: [{ meaning: 'recipe:card', count: 2 }], reason: 'The host could not be reached.' })
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
    bus.emit(LIGHTS_PUBLISHED, { at: 3, ok: false, host: '', pools: [], reason: 'Name your home domain first.' })
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
  })

  it('taking the entry back leaves nothing behind', async () => {
    next = published([VIDEO.media])
    await seam.publish(ENTRY)
    next = published(undefined, 0)
    lit = true
    await seam.takeBack(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([])
  })

  it('what could not go from this device at all is left behind too', async () => {
    next = { ok: true, pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, left: [VIDEO.media], stayed: [VOICE.media] }], left: [VIDEO.media], stayed: [VOICE.media] }
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip, VOICE.clip])
    bus.emit(LIGHTS_PUBLISHED, { at: 2, ok: true, host: 'example.com', pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, stayed: [VOICE.media] }] })
    expect(await seam.left(ENTRY)).toEqual([VOICE.clip])
  })

  it('a publish heard in this visit is believed: the site is not asked', async () => {
    site = []
    next = published([VIDEO.media])
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
    next = published()
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([])
    expect(asked).toEqual([])
  })

  it('never rejects, whatever is said on the bus or the row cannot be read', async () => {
    await seam.stand(ENTRY)
    for (const said of [null, 7, 'published', { pools: 'all' }, { pools: [null, { meaning: JOURNAL_ENTRY_MEANING, left: 'everything' }] }]) bus.emit(LIGHTS_PUBLISHED, said)
    expect(await seam.left(ENTRY)).toEqual([])
    bus.emit(LIGHTS_PUBLISHED, { pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1, left: [VIDEO.media, 7, null] }] })
    seam.using({ ...io(), row: async () => { throw new Error('cold') } })
    expect(await seam.left(ENTRY)).toEqual([])
  })
})

describe('after a reload, when no publish was heard in this visit', () => {
  it('a published entry\'s clips are asked of the site, and the ones it does not hold are named', async () => {
    // Published before the page was loaded: the voice note went, the video did not, and nothing here remembers.
    lit = true
    site = [VOICE.media]
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
    expect(asked).toEqual([[VIDEO.media, VOICE.media]])
  })

  it('a tab closed while the film was on its way: the entry is on the site, the film is not, and that is said', async () => {
    lit = true
    site = []
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip, VOICE.clip])
  })

  it('each file is asked after once a visit', async () => {
    lit = true
    site = [VOICE.media]
    await seam.left(ENTRY)
    await seam.left(ENTRY)
    await seam.stand(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip])
    expect(asked).toHaveLength(1)
  })

  it('an entry that is not published is never asked after, and has nothing left', async () => {
    lit = false
    site = []
    expect(await seam.left(ENTRY)).toEqual([])
    expect(asked).toEqual([])
  })

  it('an entry with no clips asks nothing', async () => {
    lit = true
    site = []
    expect(await seam.left(OTHER)).toEqual([])
    expect(asked).toEqual([])
  })

  it('where the site cannot be asked nothing is said, and it is asked again the next time', async () => {
    lit = true
    site = null
    expect(await seam.left(ENTRY)).toEqual([])
    seam.using({ ...io(), siteHolds: async () => { throw new Error('offline') } })
    expect(await seam.left(ENTRY)).toEqual([])
    seam.using(io())
    site = [VIDEO.media]
    expect(await seam.left(ENTRY)).toEqual([VOICE.clip])
    expect(asked).toHaveLength(2)
  })

  it('a publish heard afterwards has the last word', async () => {
    lit = true
    site = []
    expect(await seam.left(ENTRY)).toEqual([VIDEO.clip, VOICE.clip])
    next = published([VOICE.media])
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([VOICE.clip])
    next = published()
    await seam.publish(ENTRY)
    expect(await seam.left(ENTRY)).toEqual([])
    expect(asked).toHaveLength(1)
  })

  it('a publish heard while the site was being asked wins over its answer', async () => {
    lit = true
    let answer: (held: readonly string[]) => void = () => undefined
    seam.using({ ...io(), siteHolds: () => new Promise(resolve => { answer = resolve }) })
    const looking = seam.left(ENTRY)
    await new Promise(resolve => setTimeout(resolve, 0))
    bus.emit(LIGHTS_PUBLISHED, { at: 2, ok: true, host: 'example.com', pools: [{ meaning: JOURNAL_ENTRY_MEANING, count: 1 }] })
    answer([])
    expect(await looking).toEqual([])
  })
})

describe('what a room is not sent', () => {
  const room = (joined: boolean, inRoom: boolean | null): Partial<PostPressIo> => ({
    ...io(),
    circle: async () => (joined ? { joined: true, room: 'the lounge' } : { joined: false }),
    inCircle: async () => inRoom,
  })

  it('names every video and voice note of an entry that is in the room, and has the sentence for it', async () => {
    seam.using(room(true, true))
    expect(await seam.roomLacks(ENTRY)).toEqual([VIDEO.clip, VOICE.clip])
    expect(clipsRoomSaid()).toBe('Videos and voice notes are not sent to a room. Everything else is.')
  })

  it('names none where the entry is not in the room, no room is joined, it has none, or it cannot be known', async () => {
    seam.using(room(true, false))
    expect(await seam.roomLacks(ENTRY)).toEqual([])
    seam.using(room(false, true))
    expect(await seam.roomLacks(ENTRY)).toEqual([])
    seam.using(room(true, true))
    expect(await seam.roomLacks(OTHER)).toEqual([])
    expect(await seam.roomLacks(['cigar-journal', 'nothing-here'])).toEqual([])
    seam.using(room(true, null))
    expect(await seam.roomLacks(ENTRY)).toEqual([])
    seam.using({ ...room(true, true), circle: async () => { throw new Error('the room is away') } })
    expect(await seam.roomLacks(ENTRY)).toEqual([])
  })

  it('asks nothing of the site, and publishes nothing', async () => {
    let publishes = 0
    seam.using({ ...room(true, true), publish: async () => { publishes++; return next } })
    await seam.roomLacks(ENTRY)
    expect(asked).toEqual([])
    expect(publishes).toBe(0)
  })
})
