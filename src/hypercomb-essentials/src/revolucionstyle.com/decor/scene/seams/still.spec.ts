// revolucionstyle.com/decor/scene/seams/still.spec.ts
//
// AN ENTRY'S COVER, TAKEN (seams/still.ts, W3-R08), as far as it can be held
// to its word without a GPU. The still-taker is the real one
// (kit/still.ts `takeStill`, `stillParts`, `keepStill`), the entry's store is
// the real one (journal/entry/journal-store.ts) over a hive of layers and
// resources, and the cover record and the post row are the real formats. What
// is stood in for is what kit/still.spec.ts stands in for: the 3D library and
// the Pixi application, whose "PNG" is a real PNG head (signature and IHDR:
// the card's size) followed by a note of what stood in view when it was drawn.
//
// The proof the package asks for is the first test: a posted fixture entry
// has a cover signature that resolves to a picture. That the picture is a
// real render needs a real renderer; it is not proven here.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PIXI from 'pixi.js'
import { SignatureService } from '@hypercomb/core'
import { entryTitle } from '../../../journal/entry/entry-create.js'
import { JOURNAL_COVER_SLOT, parseJournalCover } from '../../../journal/entry/journal-cover.js'
import { JOURNAL_SLOT } from '../../../journal/entry/journal-document.js'
import { makeJournalRow, parseJournalRow } from '../../../journal/entry/journal-row.js'
import { JournalStore, coverOfLayer, type EntryHive } from '../../../journal/entry/journal-store.js'
import type { DecorArtifact, DecorContext, DecorInstance, DecorPropsSchema, DecorRole } from '../../kit/decor.js'
import { PICTURE_HELD_BYTES, pictureKindOf } from '../../kit/pictures.js'
import { STILL_CARD, holdStills, keepStill, stillParts, takeStill, type WallStill, type WallStillResult } from '../../kit/still.js'
import type { TraitResolveServices } from '../../kit/trait-code/trait-code.js'
import { eveningLounge, eveningLoungeRig } from '../../settings/evening-lounge/rig.js'
import type { DecorStageOpener, DecorStageSetup } from '../../stage/decor-stage.js'
import { JOURNAL_FRAME_ID } from '../chrome/chrome-sheet.js'
import {
  COVER_TOKENS, STILL_FLAT_PAGE_ID, STILL_GIVE_UP, STILL_LOOK_MS, STILL_PRESS_WAIT_MS, STILL_QUIET_MS, coverHeading, coverWords, entryDraft, sceneStill,
  type SceneStillIo, type SceneStillRegistry,
} from './still.js'

// ── the stage, stood in for (as kit/still.spec.ts) ─────────────────────

const triple = (x = 0, y = 0, z = 0) => ({
  x, y, z,
  set(nx: number, ny: number, nz: number): void { this.x = nx; this.y = ny; this.z = nz },
})

class Node {
  parent: Node | null = null
  readonly children: Node[] = []
  visible = true
  destroyed = false
  readonly position = triple()
  readonly scale = triple(1, 1, 1)
  readonly rotation = triple()
  constructor(options: { parent?: Node } = {}) { options.parent?.addChild(this) }
  addChild(child: Node): Node {
    child.parent?.removeChild(child)
    child.parent = this
    this.children.push(child)
    return child
  }
  removeChild(child: Node): void {
    const at = this.children.indexOf(child)
    if (at >= 0) this.children.splice(at, 1)
    child.parent = null
  }
  lookAt(): void { /* aimed; nothing reads it */ }
  destroy(options?: { children?: boolean }): void {
    if (this.destroyed) return
    this.destroyed = true
    const children = [...this.children]
    for (const child of children) this.removeChild(child)
    this.parent?.removeChild(this)
    if (options?.children) for (const child of children) child.destroy(options)
  }
}

const HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** A PNG's head (its signature and IHDR: width, height) and a note after it. */
function png(width: number, height: number, note: string): string {
  const body = new TextEncoder().encode(note)
  const bytes = new Uint8Array(24 + body.length)
  bytes.set(HEAD)
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set([...'IHDR'].map(c => c.charCodeAt(0)), 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  bytes.set(body, 24)
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return `data:image/png;base64,${btoa(text)}`
}

type Drawn = { name: string; words: string | null }[]
const noteOf = (bytes: Uint8Array): Drawn => JSON.parse(new TextDecoder().decode(bytes.slice(24))) as Drawn

interface Made { readonly name: string; readonly node: Node; readonly props: unknown; readonly context: DecorContext; words: string | null }

function world() {
  const made: Made[] = []
  const apps: { destroyed: boolean }[] = []

  class Room extends Node {
    readonly root = new Node()
    readonly camera = { fov: 0, near: 0, far: 0, position: triple(), lookAt(): void { /* aimed */ } }
    raycast(): null { return null }
    override destroy(options?: { children?: boolean }): void {
      if (options?.children) this.root.destroy(options)
      super.destroy()
    }
  }
  const lib = { View3D: Room, Container3D: Node, DirectionalLight: Node } as unknown as typeof import('@pixi/3d')

  const open = vi.fn<DecorStageOpener>(async host => {
    const stage = new Node()
    const canvas = document.createElement('canvas')
    const record = { destroyed: false }
    apps.push(record)
    const note = (): Drawn => stage.children
      .filter((room): room is Room => room instanceof Room && room.visible)
      .flatMap(room => made
        .filter(one => one.node.parent?.parent?.parent === room.root)
        .map(one => ({ name: one.name, words: one.words })))
    let last: Drawn = []
    canvas.toDataURL = (): string => png(host.clientWidth, host.clientHeight, JSON.stringify(last))
    return {
      canvas, stage,
      renderer: { resize(): void { /* the surface is the host */ } },
      render: (): void => { last = note() },
      destroy(): void { record.destroyed = true },
    } as unknown as PIXI.Application
  })

  const artifact = (name: string, role: DecorRole, own: { schema?: DecorPropsSchema; aspect?: boolean } = {}): DecorArtifact => ({
    name, label: name, role,
    ...(own.schema ? { schema: own.schema } : {}),
    ...(own.aspect ? { aspect: { part: name } as never } : {}),
    make: (context, props): DecorInstance => {
      const one: Made = { name, node: new Node(), props, context, words: null }
      made.push(one)
      return {
        node: one.node as never,
        extent: { x: 2, y: 1, z: 1 },
        rest: { yaw: 0.5, pitch: 0.2, sway: 0.4 },
        update(): void { /* still */ },
        write(words: string): void { one.words = words },
        dispose(): void { one.node.destroy({ children: true }) },
      }
    },
  })

  const setup = (): DecorStageSetup => ({ p3d: lib, setting: eveningLounge, rig: eveningLoungeRig })
  return { made, apps, open, artifact, setup }
}

// ── the hive, stood in for (as journal/entry/journal-store.spec.ts) ────

const encoder = new TextEncoder()
const sha = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

/** A Blob that keeps its bytes, whatever it is made of; jsdom's reads neither way everywhere. */
class BytesBlob {
  readonly bytes: Uint8Array
  readonly type: string
  constructor(parts: readonly unknown[] = [], options: { type?: string } = {}) {
    const chunks = parts.map(part => typeof part === 'string' ? encoder.encode(part)
      : Object.prototype.toString.call(part) === '[object ArrayBuffer]' ? new Uint8Array(part as ArrayBuffer)
        : ArrayBuffer.isView(part) ? new Uint8Array(part.buffer, part.byteOffset, part.byteLength)
          : encoder.encode(String(part)))
    const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
    this.bytes = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) { this.bytes.set(chunk, at); at += chunk.byteLength }
    this.type = options.type ?? ''
  }
  get size(): number { return this.bytes.byteLength }
  async arrayBuffer(): Promise<ArrayBuffer> { return this.bytes.slice().buffer }
  async text(): Promise<string> { return new TextDecoder().decode(this.bytes) }
}

class Hive {
  readonly layers = new Map<string, Record<string, unknown>>()
  readonly resources = new Map<string, Uint8Array>()
  readonly kinds = new Map<string, string>()
  readonly locations = new Map<string, string>()
  commits = 0

  layer(segments: readonly string[]): Record<string, unknown> | undefined { return this.layers.get(segments.join('/')) }
  read = async (sig: string): Promise<Blob | null> => {
    const bytes = this.resources.get(sig)
    return bytes ? new BytesBlob([bytes]) as unknown as Blob : null
  }

  readonly services: EntryHive = {
    history: {
      sign: async lineage => {
        const path = lineage.explorerSegments().join('/')
        const sig = await sha(encoder.encode(`location:${path}`))
        this.locations.set(sig, path)
        return sig
      },
      currentLayerAt: async location => {
        const layer = this.layers.get(this.locations.get(location) ?? '')
        return layer ? { ...layer } : null
      },
    },
    store: {
      putResource: async blob => {
        const held = blob as unknown as BytesBlob
        const sig = await sha(held.bytes)
        this.resources.set(sig, held.bytes)
        this.kinds.set(sig, held.type)
        return sig
      },
      getResource: sig => this.read(sig),
    },
    committer: {
      update: async (segments, layer) => {
        this.commits++
        const path = segments.join('/')
        const target: Record<string, unknown> = { ...(this.layers.get(path) ?? { name: String(layer.name ?? '') }) }
        for (const [slot, given] of Object.entries(layer)) if (slot !== 'name' && given !== undefined) target[slot] = given
        this.layers.set(path, target)
        return 'f'.repeat(64)
      },
    },
  }
}

// ── the fixture ────────────────────────────────────────────────────────

const ENTRY = ['cigar-journal', 'padron-1964-2026-12-08-a1b2']
const WHEN = 1_765_152_000
const WORDS = 'Cedar first, then pepper. A long, sweet finish.'
const FIELDS = {
  when: WHEN,
  minutes: 55,
  aspects: { wrapper: ['maduro'], flavour: ['cedar', 'pepper'], light: ['match'] },
  ratings: { draw: 4 },
}

const HEADER_SCHEMA = {
  title: { kind: 'text', default: '', max: 240 },
  when: { kind: 'number', default: 0, min: 0 },
  flourish: { kind: 'flag', default: true },
} as const satisfies DecorPropsSchema

let w: ReturnType<typeof world>
let hive: Hive
let store: JournalStore
let artifacts: DecorArtifact[]
let title: string
let takes: number
let sceneUp: boolean
let quiet: Promise<void>
/** The flat page is up. */
let flatUp: boolean
/** Where the participant stands, as a path; '' for somewhere else. */
let stands: string
/** Whoever waits for the participant to walk on: called, they look again. */
let walks: (() => void)[]
/** The tier the room's setup answers; left out, its own (the top one). */
let tier: DecorStageSetup['tier']
/** The tile's own settings for an artifact, by word. */
let settings: Record<string, Record<string, unknown>>

const registry = (): SceneStillRegistry => ({
  names: () => artifacts.map(one => one.name),
  roleOf: (word: string) => artifacts.find(one => one.name === word)?.role,
  load: async (words?: readonly string[]) => artifacts.filter(one => !words || words.includes(one.name)),
  named: (word: string) => artifacts.find(one => one.name === word),
  module: async () => ({ why: 'nothing' as const }),
  setting: () => undefined,
}) as unknown as SceneStillRegistry

const lent = (): TraitResolveServices => ({
  settings: { read: async (_at: readonly string[], artifact: DecorArtifact) => ({ props: (settings[artifact.name] ?? {}) as never, refused: [], has: true }) },
  code: { bring: async () => ({ ok: false as const, why: 'held' as const }) },
}) as unknown as TraitResolveServices

/** The still-taker itself, on the stood-in stage. */
const really: SceneStillIo['take'] = (setup, parts, options) =>
  takeStill(setup, parts, { ...options, open: w.open, read: async () => null })

/** The means the seam works with here: everything real but the renderer, the room and the wait. */
const means = (over: Partial<SceneStillIo> = {}): Partial<SceneStillIo> => ({
  visitor: async () => false,
  store: () => store,
  registry,
  title: async () => title,
  locale: () => 'en',
  parts: (given, at, wanted) => stillParts(given, at, wanted, lent()),
  setup: async () => ({ ...w.setup(), ...(tier ? { tier } : {}) }),
  take: (setup, parts, options) => { takes++; return really(setup, parts, options) },
  hold: still => keepStill(still, hive.services.store),
  flatUp: () => flatUp,
  surfaceUp: () => sceneUp || flatUp,
  standing: at => stands === at.join('/'),
  moved: () => new Promise<void>(done => { walks.push(done) }),
  quiet: () => quiet,
  ...over,
})

/** The means with the seam's OWN waiting and looking (the hive's: the page,
 *  the lineage, the clock), and a still that needs no stage. */
const hiveWaits = (over: Partial<SceneStillIo> = {}): Partial<SceneStillIo> => {
  const { surfaceUp: _surface, flatUp: _flat, standing: _standing, moved: _moved, quiet: _quiet, ...rest } = means({
    take: async () => {
      takes++
      const bytes = Uint8Array.from([...HEAD, 1, 2, 3])
      return { ok: true, still: { bytes, signature: await sha(bytes), width: 1, height: 1, at: 0, spots: {} } }
    },
    ...over,
  })
  return rest
}

/** The participant walks to `to` ('' for somewhere that is no entry). */
const walk = (to = ''): void => {
  stands = to
  for (const look of walks.splice(0)) look()
}

/** The row the tile offers, by the rule handed to the row-maker
 *  (journal/offer/journal-offer.ts `journalRowOfTile`, integrator note of
 *  W3-R08): the entry's first photo held here, else the cover the tile names. */
const rowOf = async (): Promise<string> => {
  const read = await store.read(ENTRY)
  if (read.from !== 'journal') throw new Error('no entry')
  const photo = read.journal.photos?.find(one => hive.resources.has(one))
  const cover = photo ?? (await coverOfLayer(hive.layer(ENTRY), hive.read, read.sig))?.picture
  const row = await makeJournalRow({ name: title, journal: read.sig, ...(cover ? { cover } : {}) })
  if (!row.ok) throw new Error('no row')
  return row.sig
}

const keepFixture = async (fields: Record<string, unknown> = {}, text = WORDS): Promise<string> => {
  const kept = await store.keep(ENTRY, { fields: { ...FIELDS, ...fields }, text })
  if (!kept.ok) throw new Error('the fixture entry was not kept')
  return kept.sig
}

const later = (ms = 0): Promise<void> => new Promise(done => setTimeout(done, ms))

/** A post of the entry at `at` names the picture the background held for
 *  what it says now, at once: nothing is drawn. Answers the cover named. */
const postNamesHeld = async (at: readonly string[] = ENTRY): Promise<{ picture: string; journal: string }> => {
  const drawn = takes
  const read = await store.read(at)
  if (read.from !== 'journal') throw new Error('no entry')
  expect(await store.cover(at), 'named before the post').toBeNull()
  const answer = await sceneStill.cover(at)
  expect(answer, at.join('/')).toMatchObject({ ok: true, taken: true })
  expect(takes, 'drawn again').toBe(drawn)
  if (!answer.ok) throw new Error('no cover')
  expect(await store.cover(at)).toMatchObject({ journal: read.sig, picture: answer.picture })
  return { picture: answer.picture, journal: read.sig }
}

beforeEach(() => {
  vi.stubGlobal('Blob', BytesBlob)
  vi.stubGlobal('requestAnimationFrame', (): number => 1)
  vi.stubGlobal('cancelAnimationFrame', (): void => { /* nothing runs */ })
  // jsdom lays nothing out: a surface is as wide as its style says.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return parseFloat(this.style.width) || 0 } })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return parseFloat(this.style.height) || 0 } })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)

  w = world()
  hive = new Hive()
  let salt = 0
  store = new JournalStore(hive.services, { salt: () => (++salt).toString(16).padStart(32, '0') })
  title = entryTitle('Padron 1964 Exclusivo', WHEN, 'en')
  takes = 0
  sceneUp = false
  quiet = Promise.resolve()
  flatUp = false
  stands = ''
  walks = []
  tier = undefined
  settings = { header: { flourish: false } }
  // In the order a hive hears them, not the view's: the view's order is by role.
  artifacts = [
    w.artifact('strength', 'seal', { aspect: true }),
    w.artifact('wrapper', 'seal', { aspect: true }),
    w.artifact('scroll', 'surface'),
    w.artifact('flavour', 'tool', { aspect: true }),
    w.artifact('cigar', 'beside-header'),
    w.artifact('header', 'header', { schema: HEADER_SCHEMA }),
    w.artifact('light', 'prop', { aspect: true }),
    w.artifact('stamp', 'press'),
  ]
  sceneStill.using(means())
})

afterEach(async () => {
  vi.useRealTimers()
  // Nobody is left standing on an entry: whatever is owed is taken or let go.
  walk()
  await sceneStill.settled()
  sceneStill.using(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight
  document.body.innerHTML = ''
})

// ── the proof ──────────────────────────────────────────────────────────

describe('a posted fixture entry', () => {
  it('has a cover signature that resolves to a picture, and its row carries it', async () => {
    const journal = await keepFixture()

    // What a post asks before its row is made.
    const cover = await sceneStill.cover(ENTRY, { within: STILL_PRESS_WAIT_MS })
    expect(cover).toMatchObject({ ok: true, taken: true })
    if (!cover.ok) return

    // The entry names its cover by signature: the slot reaches a record, the record names the picture.
    const slot = hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT] as string[]
    expect(slot).toHaveLength(1)
    const record = await parseJournalCover(hive.resources.get(slot[0]!)!, slot[0])
    expect(record).toMatchObject({ ok: true, cover: { journal, picture: cover.picture } })
    expect(await store.cover(ENTRY)).toMatchObject({ journal, picture: cover.picture })
    expect(await coverOfLayer(hive.layer(ENTRY), hive.read, journal)).toMatchObject({ picture: cover.picture })

    // The signature resolves to a picture: a PNG of the card, held under the hash of its own bytes.
    const bytes = hive.resources.get(cover.picture)!
    expect(pictureKindOf(bytes)).toBe('image/png')
    expect(await sha(bytes)).toBe(cover.picture)
    expect(hive.kinds.get(cover.picture)).toBe('image/png')
    expect(bytes.byteLength).toBeLessThanOrEqual(PICTURE_HELD_BYTES)
    const head = new DataView(bytes.buffer, bytes.byteOffset)
    expect([head.getUint32(16), head.getUint32(20)]).toEqual([STILL_CARD.width, STILL_CARD.height])

    // A row carries it (CT4), and reads back with it.
    const row = await makeJournalRow({ name: title, journal, cover: cover.picture })
    if (!row.ok) throw new Error('no row')
    expect(await parseJournalRow(row.bytes, row.sig)).toMatchObject({ ok: true, row: { journal, cover: cover.picture } })

    // The entry itself is what it was: the cover is beside it, never in it.
    expect((hive.layer(ENTRY)?.[JOURNAL_SLOT] as string[]).at(-1)).toBe(journal)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: journal, text: WORDS })
    // Everything the still made is let go.
    expect(w.apps.length).toBeGreaterThan(0)
    expect(w.apps.every(app => app.destroyed)).toBe(true)
  })

  it('is pictured as the artifacts it answers under, with its words on the sheet and its title on the header', async () => {
    await keepFixture()
    const cover = await sceneStill.cover(ENTRY)
    if (!cover.ok) throw new Error(`no cover: ${cover.reason}`)
    const drawn = noteOf(hive.resources.get(cover.picture)!)
    // The header, the thing beside it, the sheet; then what the entry answers under.
    // `strength` has no answer and the stamp is nothing the entry says: neither is on the card.
    expect(drawn.map(one => one.name).sort()).toEqual(['cigar', 'flavour', 'header', 'light', 'scroll', 'wrapper'])
    expect(drawn.find(one => one.name === 'scroll')?.words).toBe(WORDS)

    // The header is handed the cigar alone (it says the day itself) and the entry's time; its other props stay the tile's.
    const header = w.made.find(one => one.name === 'header')!
    expect(header.props).toEqual({ title: 'Padron 1964 Exclusivo', when: WHEN, flourish: false })

    // Every part reads the entry, and cannot write it.
    const draft = w.made.find(one => one.name === 'wrapper')!.context.scene!.draft
    expect(draft.read('wrapper')).toEqual(['maduro'])
    expect(draft.read('flavour')).toEqual(['cedar', 'pepper'])
    expect(draft.read('rating:draw')).toEqual([4])
    expect(draft.read('minutes')).toEqual([55])
    expect(draft.read('strength')).toEqual([])
    draft.set('wrapper', ['claro'])
    expect(draft.read('wrapper')).toEqual(['maduro'])
  })
})

// ── once per version of the entry ──────────────────────────────────────

describe('a cover is of what the entry says now', () => {
  it('is not taken again while the entry says the same', async () => {
    await keepFixture()
    const first = await sceneStill.cover(ENTRY)
    const commits = hive.commits
    const again = await sceneStill.cover(ENTRY)
    expect(first).toMatchObject({ ok: true, taken: true })
    expect(again).toEqual({ ok: true, picture: first.ok && first.picture, taken: false })
    expect(takes).toBe(1)
    expect(hive.commits).toBe(commits)
  })

  it('is taken again once the entry says something else, and the old picture is no longer its cover', async () => {
    const first = await keepFixture()
    const before = await sceneStill.cover(ENTRY)
    const second = await keepFixture({}, 'Leather, in the last third.')
    expect(second).not.toBe(first)
    expect(await store.cover(ENTRY)).toBeNull()

    const after = await sceneStill.cover(ENTRY)
    expect(after).toMatchObject({ ok: true, taken: true })
    expect(after.ok && before.ok && after.picture).not.toBe(before.ok && before.picture)
    expect(await store.cover(ENTRY)).toMatchObject({ journal: second, picture: after.ok && after.picture })
    expect(takes).toBe(2)
  })

  it('is taken once when it is asked for twice at once', async () => {
    await keepFixture()
    const [one, two] = await Promise.all([sceneStill.cover(ENTRY), sceneStill.cover([...ENTRY])])
    expect(one).toMatchObject({ ok: true, taken: true })
    expect(two).toEqual(one)
    expect(takes).toBe(1)
  })

  it('is not named when the entry changed while its picture was taken', async () => {
    await keepFixture()
    let changed = ''
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        const taken = await really(setup, parts, options)
        changed = await keepFixture({ minutes: 70 })
        return taken
      },
    }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'stale' })
    expect(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]).toBeUndefined()
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: changed })
  })
})

// ── a post never waits long ────────────────────────────────────────────

describe('a post that asks for its cover', () => {
  it('goes on without one when it does not come in time, and its row is the same row after the picture lands', async () => {
    const journal = await keepFixture()
    let open!: () => void
    const gate = new Promise<void>(done => { open = done })
    sceneStill.using(means({
      take: async (setup, parts, options) => { takes++; await gate; return really(setup, parts, options) },
    }))
    expect(await sceneStill.cover(ENTRY, { within: 5 })).toEqual({ ok: false, reason: 'late' })
    // The row the post makes meanwhile has no cover, and is a row.
    const row = await rowOf()

    open()
    await sceneStill.settled()
    expect(takes).toBe(1)
    // The picture landed and is held, and is NOT named: the row that went out is still the tile's row.
    expect([...hive.kinds.values()]).toContain('image/png')
    expect(await store.cover(ENTRY)).toBeNull()
    expect(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]).toBeUndefined()
    expect(await rowOf()).toBe(row)

    // Nor does the background name one for that version, however often it is owed.
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(1)
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await rowOf()).toBe(row)

    // The next post names the picture that landed, before its own row is made. Nothing is drawn again.
    const next = await sceneStill.cover(ENTRY)
    expect(next).toMatchObject({ ok: true, taken: true })
    expect(takes).toBe(1)
    expect(await store.cover(ENTRY)).toMatchObject({ journal, picture: next.ok && next.picture })
    expect(await rowOf()).not.toBe(row)
    // And asked once more, it is the cover the entry carries.
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: true, picture: next.ok && next.picture, taken: false })
  })

  it('is named for a second post that asks while the first one\'s picture is still being taken', async () => {
    const journal = await keepFixture()
    let open!: () => void
    const gate = new Promise<void>(done => { open = done })
    sceneStill.using(means({
      take: async (setup, parts, options) => { takes++; await gate; return really(setup, parts, options) },
    }))
    expect(await sceneStill.cover(ENTRY, { within: 5 })).toEqual({ ok: false, reason: 'late' })
    // Someone is waiting again: the picture is theirs to carry.
    const second = sceneStill.cover(ENTRY)
    open()
    expect(await second).toMatchObject({ ok: true, taken: true })
    expect(takes).toBe(1)
    expect(await store.cover(ENTRY)).toMatchObject({ journal })
  })

  it('leaves a version without a cover when the post went on because its still could not be taken', async () => {
    await keepFixture()
    let failing = true
    sceneStill.using(means({
      take: async (setup, parts, options) => { takes++; return failing ? { ok: false, reason: 'renderer' } : really(setup, parts, options) },
    }))
    expect(await sceneStill.cover(ENTRY, { within: STILL_PRESS_WAIT_MS })).toEqual({ ok: false, reason: 'renderer' })
    const row = await rowOf()
    // The page can draw again, and the entry is owed: its picture is held, and that version stays as it went.
    failing = false
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await rowOf()).toBe(row)

    // A changed entry is owed its picture as any is, and only its post names it.
    const changed = await keepFixture({ minutes: 70 })
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(3)
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await postNamesHeld()).toMatchObject({ journal: changed })
  })

  it('leaves the version the tile holds now without one, where the entry changed under the post\'s picture', async () => {
    await keepFixture()
    let changed = ''
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        takes++
        const taken = await really(setup, parts, options)
        if (!changed) changed = await keepFixture({ minutes: 70 })
        return taken
      },
    }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'stale' })
    // The post goes on with what the entry says now, and no cover; the background names none behind it.
    const row = await rowOf()
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(await store.read(ENTRY)).toMatchObject({ sig: changed })
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await rowOf()).toBe(row)
  })

  it('waits its turn where a scene holds the stills, as every still does', async () => {
    const journal = await keepFixture()
    const release = holdStills()
    try {
      expect(await sceneStill.cover(ENTRY, { within: 20 })).toEqual({ ok: false, reason: 'late' })
      expect(w.open).not.toHaveBeenCalled()
    } finally { release() }
    await sceneStill.settled()
    // Taken once the scene let go, held, and left for the next post to name.
    expect(w.open).toHaveBeenCalledTimes(1)
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await sceneStill.cover(ENTRY)).toMatchObject({ ok: true, taken: true })
    expect(w.open).toHaveBeenCalledTimes(1)
    expect(await store.cover(ENTRY)).toMatchObject({ journal })
  })
})

// ── a row that is out is not changed behind its post ───────────────────

describe('only a post names a cover', () => {
  it('the background holds the picture and names nothing: no commit, no step in any history, the row as it was', async () => {
    const journal = await keepFixture()
    const row = await rowOf()
    const commits = hive.commits
    const layer = hive.layer(ENTRY)
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(1)
    // The picture is held, as a resource of its own.
    expect([...hive.kinds.values()]).toContain('image/png')
    // And named on nothing: the tile, and the page above it, are as the participant left them.
    expect(hive.commits).toBe(commits)
    expect(hive.layer(ENTRY)).toEqual(layer)
    expect(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]).toBeUndefined()
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await rowOf()).toBe(row)

    // Owed again with nothing changed: held already, nothing is drawn.
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(1)
    expect(hive.commits).toBe(commits)

    // The post names it, on its own press: one commit, and the row it makes carries it.
    const named = await postNamesHeld()
    expect(named.journal).toBe(journal)
    expect(hive.commits).toBe(commits + 1)
    expect(await rowOf()).not.toBe(row)
  })

  it('a post that comes while the background draws names that picture, drawn once', async () => {
    const journal = await keepFixture()
    let open!: () => void
    const gate = new Promise<void>(done => { open = done })
    let drawing!: () => void
    const begun = new Promise<void>(done => { drawing = done })
    sceneStill.using(means({
      take: async (setup, parts, options) => { takes++; drawing(); await gate; return really(setup, parts, options) },
    }))
    sceneStill.kept(ENTRY)
    await begun
    const post = sceneStill.cover(ENTRY)
    open()
    expect(await post).toMatchObject({ ok: true, taken: true })
    expect(takes).toBe(1)
    expect(await store.cover(ENTRY)).toMatchObject({ journal })
  })

  it('the background holds nothing of a version that changed while it drew, and is owed what it says now', async () => {
    await keepFixture()
    let changed = ''
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        takes++
        const taken = await really(setup, parts, options)
        if (!changed) changed = await keepFixture({ minutes: 70 })
        return taken
      },
    }))
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(await postNamesHeld()).toMatchObject({ journal: changed })
  })
})

// ── never load-bearing ─────────────────────────────────────────────────

describe('an entry whose cover cannot be taken', () => {
  const still = (bytes: Uint8Array, signature: string): WallStill =>
    ({ bytes, signature, width: STILL_CARD.width, height: STILL_CARD.height, at: 0, spots: {} })

  /** The entry is exactly what it was, has no cover, and still makes a row. */
  const untouched = async (journal: string): Promise<void> => {
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', sig: journal, text: WORDS })
    expect(await store.cover(ENTRY)).toBeNull()
    expect(hive.layer(ENTRY)?.[JOURNAL_COVER_SLOT]).toBeUndefined()
    expect(await makeJournalRow({ name: title, journal })).toMatchObject({ ok: true })
  }

  for (const reason of ['renderer', 'empty', 'capture'] as const) {
    it(`is left as it was when the still answers "${reason}"`, async () => {
      const journal = await keepFixture()
      sceneStill.using(means({ take: async (): Promise<WallStillResult> => ({ ok: false, reason }) }))
      expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason })
      await untouched(journal)
    })
  }

  it('is left as it was where the page cannot draw, and nothing more is tried this session', async () => {
    const journal = await keepFixture()
    const take = vi.fn(async (): Promise<WallStillResult> => ({ ok: false, reason: 'webgl' }))
    sceneStill.using(means({ take }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'webgl' })
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'webgl' })
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(take).toHaveBeenCalledTimes(1)
    await untouched(journal)
  })

  it('is left as it was when the still-taker throws, the room cannot be set up, or the parts cannot be brought', async () => {
    const journal = await keepFixture()
    sceneStill.using(means({ take: async () => { throw new Error('the renderer fell over') } }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'capture' })
    sceneStill.using(means({ setup: async () => { throw new Error('no room') } }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'capture' })
    sceneStill.using(means({ parts: async () => [] }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'parts' })
    sceneStill.using(means({ registry: () => undefined }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'parts' })
    artifacts = []
    sceneStill.using(means())
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'parts' })
    await untouched(journal)
  })

  it('is left as it was when the picture is too large to hold, or the store will not keep it', async () => {
    const journal = await keepFixture()
    const large = new Uint8Array(PICTURE_HELD_BYTES + 1)
    large.set(HEAD)
    const hold = vi.fn(async () => 'a'.repeat(64))
    sceneStill.using(means({ take: async () => ({ ok: true, still: still(large, 'a'.repeat(64)) }), hold }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'large' })
    expect(hold).not.toHaveBeenCalled()

    sceneStill.using(means({ hold: async () => null }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'store' })
    // A picture this hive does not hold is never named, whatever the keeper answered.
    sceneStill.using(means({ hold: async () => 'b'.repeat(64) }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'store' })
    sceneStill.using(means({ store: () => undefined }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'store' })
    await untouched(journal)
  })

  it('takes nothing on a shell that only reads', async () => {
    const journal = await keepFixture()
    const read = vi.spyOn(store, 'read')
    sceneStill.using(means({ visitor: async () => true }))
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'visitor' })
    expect(read).not.toHaveBeenCalled()
    expect(takes).toBe(0)
    read.mockRestore()
    await untouched(journal)
  })

  it('pictures nothing that is not a whole entry held here', async () => {
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'entry' })
    expect(await sceneStill.cover([])).toEqual({ ok: false, reason: 'entry' })
    expect(await sceneStill.cover(null as never)).toEqual({ ok: false, reason: 'entry' })
    expect(await sceneStill.cover(['cigar-journal', ''])).toEqual({ ok: false, reason: 'entry' })

    // Its words are named and not here yet: half an entry is not pictured.
    await keepFixture()
    const read = await store.read(ENTRY)
    if (read.from !== 'journal') throw new Error('unread')
    hive.resources.delete(read.journal.words!)
    expect(await store.read(ENTRY)).toMatchObject({ from: 'journal', wordsHeld: false })
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'entry' })
    expect(takes).toBe(0)
  })
})

// ── kept: owed, and taken when the page is quiet ───────────────────────

describe('an entry that was kept', () => {
  it('is owed one picture, of what it says last, taken when the page is quiet', async () => {
    let open!: () => void
    quiet = new Promise<void>(done => { open = done })
    await keepFixture()
    sceneStill.kept(ENTRY)
    const last = await keepFixture({ minutes: 70 })
    sceneStill.kept(ENTRY)
    sceneStill.kept([...ENTRY])
    await later(10)
    // Not while the participant is at it.
    expect(takes).toBe(0)
    expect(await store.cover(ENTRY)).toBeNull()

    open()
    await sceneStill.settled()
    expect(takes).toBe(1)
    const cover = await postNamesHeld()
    expect(cover).toMatchObject({ journal: last })
    expect(pictureKindOf(hive.resources.get(cover.picture)!)).toBe('image/png')
  })

  it('answers at once, and never throws', async () => {
    let open!: () => void
    quiet = new Promise<void>(done => { open = done })
    expect(sceneStill.kept(ENTRY)).toBeUndefined()
    expect(() => sceneStill.kept([])).not.toThrow()
    expect(() => sceneStill.kept(null as never)).not.toThrow()
    expect(() => sceneStill.kept(['cigar-journal', 7 as never])).not.toThrow()
    await later(5)
    expect(takes).toBe(0)
    // Nothing is kept there: what is owed finds no entry, and that is all.
    open()
    await sceneStill.settled()
    expect(takes).toBe(0)
  })

  it('is not pictured beside a scene: one that came up while it waited leaves it owed', async () => {
    await keepFixture()
    const turns: (() => void)[] = []
    sceneStill.using(means({ quiet: () => new Promise<void>(done => { turns.push(done) }) }))
    sceneStill.kept(ENTRY)
    await later()
    sceneUp = true
    turns.shift()!()
    await later(10)
    expect(takes).toBe(0)
    expect(turns).toHaveLength(1)

    sceneUp = false
    turns.shift()!()
    await sceneStill.settled()
    expect(takes).toBe(1)
    await postNamesHeld()
  })

  it('pictures each entry owed, one at a time', async () => {
    const OTHER = ['cigar-journal', 'another-night']
    await keepFixture()
    await store.keep(OTHER, { fields: { when: WHEN + 86_400 }, text: 'A short one.' })
    let together = 0, most = 0
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        takes++
        most = Math.max(most, ++together)
        await later(5)
        const taken = await really(setup, parts, options)
        together--
        return taken
      },
    }))
    sceneStill.kept(ENTRY)
    sceneStill.kept(OTHER)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(most).toBe(1)
    await postNamesHeld(ENTRY)
    await postNamesHeld(OTHER)
  })

  it('owes one picture a visit: none is taken while the participant stands on the entry, however often they pause', async () => {
    stands = ENTRY.join('/')
    await keepFixture()
    sceneStill.kept(ENTRY)
    await later(10)
    // A pause in the writing: the page is quiet, something moved, and they are still there.
    walk(ENTRY.join('/'))
    await later(10)
    const last = await keepFixture({ minutes: 70 })
    sceneStill.kept(ENTRY)
    await later(10)
    walk(ENTRY.join('/'))
    await later(10)
    expect(takes).toBe(0)
    expect(hive.commits).toBe(2)
    expect(await store.cover(ENTRY)).toBeNull()

    // They walk on: one picture, of what the entry says last, held, and NO commit: the page
    // they walked back to gains no step they did not make.
    walk('cigar-journal')
    await sceneStill.settled()
    expect(takes).toBe(1)
    expect(hive.commits).toBe(2)
    expect(await store.cover(ENTRY)).toBeNull()
    // Their post names it: the one commit, on their own press.
    expect(await postNamesHeld()).toMatchObject({ journal: last })
    expect(hive.commits).toBe(3)
  })

  it('pictures an entry they have walked on from while they stand on another', async () => {
    const OTHER = ['cigar-journal', 'another-night']
    await keepFixture()
    await store.keep(OTHER, { fields: { when: WHEN + 86_400 }, text: 'A short one.' })
    stands = ENTRY.join('/')
    sceneStill.kept(ENTRY)
    sceneStill.kept(OTHER)
    await later(20)
    expect(takes).toBe(1)
    await postNamesHeld(OTHER)
    expect(await store.cover(ENTRY)).toBeNull()

    walk()
    await sceneStill.settled()
    expect(takes).toBe(2)
    await postNamesHeld(ENTRY)
  })

  it('owes nothing for an entry kept on the flat page, and a post still takes its cover', async () => {
    await keepFixture()
    flatUp = true
    sceneStill.kept(ENTRY)
    flatUp = false
    await sceneStill.settled()
    expect(takes).toBe(0)
    expect(w.open).not.toHaveBeenCalled()
    expect(await store.cover(ENTRY)).toBeNull()
    expect(await sceneStill.cover(ENTRY)).toMatchObject({ ok: true, taken: true })
  })

  it('takes none in the background where the room answers the low tier, and a post still does', async () => {
    await keepFixture()
    tier = 'low'
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(0)
    expect(w.open).not.toHaveBeenCalled()
    expect(await store.cover(ENTRY)).toBeNull()
    // Not a failure to draw: the next one is still tried, and so is every one after it.
    for (let turn = 0; turn < STILL_GIVE_UP + 1; turn++) {
      sceneStill.kept(ENTRY)
      await sceneStill.settled()
    }
    tier = undefined
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(1)

    await keepFixture({ minutes: 70 })
    tier = 'low'
    expect(await sceneStill.cover(ENTRY)).toMatchObject({ ok: true, taken: true })
    expect(takes).toBe(2)
  })

  it('is owed again, once, where the entry changed under its picture and nobody here said so', async () => {
    await keepFixture()
    let second = ''
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        takes++
        const taken = await really(setup, parts, options)
        // Changed some other way: no bee here says it was kept.
        if (!second) second = await keepFixture({ minutes: 70 })
        return taken
      },
    }))
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(await postNamesHeld()).toMatchObject({ journal: second })
  })

  it('is owed again only once: an entry that changes under every picture is left to its next keep', async () => {
    await keepFixture()
    let minutes = 70
    sceneStill.using(means({
      take: async (setup, parts, options) => {
        takes++
        const taken = await really(setup, parts, options)
        await keepFixture({ minutes: minutes++ })
        return taken
      },
    }))
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(2)
    expect(await store.cover(ENTRY)).toBeNull()
  })

  it('is pictured whenever it comes to be owed, the last breath of the turn before it included', async () => {
    const OTHER = ['cigar-journal', 'another-night']
    // The other entry comes to be owed a few turns of the page after the first one's picture is
    // held (the entry read once more, to be sure it is still what was drawn): every such moment,
    // from "the taking is not yet answered" to "nothing is being done".
    for (let breaths = 0; breaths < 24; breaths++) {
      hive = new Hive()
      let salt = 0
      store = new JournalStore(hive.services, { salt: () => (++salt).toString(16).padStart(32, '0') })
      await keepFixture()
      await store.keep(OTHER, { fields: { when: WHEN + 86_400 }, text: 'A short one.' })
      const real = store
      let reads = 0
      const watched: SceneStillIo['store'] = () => ({
        read: async at => {
          const read = await real.read(at)
          if (at.join('/') === ENTRY.join('/') && ++reads === 2) {
            let left = breaths
            const breathe = (): void => { if (left-- > 0) queueMicrotask(breathe); else sceneStill.kept(OTHER) }
            queueMicrotask(breathe)
          }
          return read
        },
        cover: at => real.cover(at),
        keepCover: (at, cover) => real.keepCover(at, cover),
      })
      sceneStill.using(means({ store: watched }))
      const drawn = takes
      sceneStill.kept(ENTRY)
      await later(30)
      await sceneStill.settled()
      expect(takes - drawn, `both pictured, ${breaths} breaths after`).toBe(2)
      await postNamesHeld(ENTRY)
      await postNamesHeld(OTHER)
    }
  })

  it('stops owing after it failed in a row, so a page that cannot draw is left alone', async () => {
    await keepFixture()
    const take = vi.fn(async (): Promise<WallStillResult> => ({ ok: false, reason: 'renderer' }))
    sceneStill.using(means({ take }))
    for (let turn = 0; turn < STILL_GIVE_UP + 3; turn++) {
      sceneStill.kept(ENTRY)
      await sceneStill.settled()
    }
    expect(take).toHaveBeenCalledTimes(STILL_GIVE_UP)
    // A post still asks, on the participant's own press.
    expect(await sceneStill.cover(ENTRY)).toEqual({ ok: false, reason: 'renderer' })
    expect(take).toHaveBeenCalledTimes(STILL_GIVE_UP + 1)
  })

  it('goes on owing where nothing was drawn at all: a registry that has not come is no sign the page cannot draw', async () => {
    await keepFixture()
    let here = false
    sceneStill.using(means({ registry: () => here ? registry() : undefined }))
    for (let turn = 0; turn < STILL_GIVE_UP + 2; turn++) {
      sceneStill.kept(ENTRY)
      await sceneStill.settled()
    }
    expect(takes).toBe(0)
    // The registry is here now: the next keep is pictured, in the same session.
    here = true
    sceneStill.kept(ENTRY)
    await sceneStill.settled()
    expect(takes).toBe(1)
    await postNamesHeld()
  })

  it('by the hive\'s own wait: not while the scene\'s frame is up, and a moment after it has gone', async () => {
    await keepFixture()
    const picture = Uint8Array.from([...HEAD, 1, 2, 3])
    const signature = await sha(picture)
    sceneStill.using(hiveWaits({
      take: async () => { takes++; return { ok: true, still: { bytes: picture, signature, width: 1, height: 1, at: 0, spots: {} } } },
    }))
    const frame = document.createElement('div')
    frame.id = JOURNAL_FRAME_ID
    document.body.appendChild(frame)

    vi.useFakeTimers()
    sceneStill.kept(ENTRY)
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 20)
    expect(takes).toBe(0)

    frame.remove()
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS / 2)
    // The scene has only just gone.
    expect(takes).toBe(0)
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 4)
    vi.useRealTimers()
    await sceneStill.settled()
    expect(takes).toBe(1)
    expect(await postNamesHeld()).toMatchObject({ picture: signature })
  })

  it('by the hive\'s own wait: not while the flat page is up either, wherever it was laid', async () => {
    await keepFixture()
    sceneStill.using(hiveWaits())
    // Kept in the room; the flat page is put up before the picture's turn comes, inside something of the page's.
    sceneStill.kept(ENTRY)
    const holder = document.createElement('section')
    const page = document.createElement('div')
    page.id = STILL_FLAT_PAGE_ID
    holder.appendChild(page)
    document.body.appendChild(holder)

    vi.useFakeTimers()
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 20)
    expect(takes).toBe(0)

    page.remove()
    await vi.advanceTimersByTimeAsync(STILL_LOOK_MS + STILL_QUIET_MS * 4)
    vi.useRealTimers()
    await sceneStill.settled()
    expect(takes).toBe(1)
    await postNamesHeld()
  })

  it('by the hive\'s own eyes: an entry kept while the flat page is up owes nothing', async () => {
    await keepFixture()
    sceneStill.using(hiveWaits())
    const page = document.createElement('div')
    page.id = STILL_FLAT_PAGE_ID
    document.body.appendChild(page)
    vi.useFakeTimers()
    sceneStill.kept(ENTRY)
    page.remove()
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 20)
    vi.useRealTimers()
    await sceneStill.settled()
    expect(takes).toBe(0)
    expect(await store.cover(ENTRY)).toBeNull()
  })

  it('by the hive\'s own eyes: not while the participant stands on the entry, and once they have walked on', async () => {
    await keepFixture()
    sceneStill.using(hiveWaits())
    let here: readonly string[] = [' cigar-journal ', ENTRY[1]!]
    const lineage = Object.assign(new EventTarget(), { explorerSegments: () => here })
    vi.stubGlobal('ioc', { get: (key: string) => key === '@hypercomb.social/Lineage' ? lineage : undefined })

    vi.useFakeTimers()
    sceneStill.kept(ENTRY)
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 20)
    expect(takes).toBe(0)

    // They walk up to the journal, and the lineage says so.
    here = ['cigar-journal']
    lineage.dispatchEvent(new Event('change'))
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS)
    vi.useRealTimers()
    await sceneStill.settled()
    expect(takes).toBe(1)
    await postNamesHeld()
  })

  it('by the hive\'s own eyes: a lineage that says nothing when they walk is looked at again', async () => {
    await keepFixture()
    sceneStill.using(hiveWaits())
    let here: readonly string[] = [...ENTRY]
    vi.stubGlobal('ioc', { get: (key: string) => key === '@hypercomb.social/Lineage' ? { explorerSegments: () => here } : undefined })

    vi.useFakeTimers()
    sceneStill.kept(ENTRY)
    await vi.advanceTimersByTimeAsync(STILL_QUIET_MS * 4)
    expect(takes).toBe(0)
    here = []
    await vi.advanceTimersByTimeAsync(STILL_LOOK_MS + STILL_QUIET_MS)
    vi.useRealTimers()
    await sceneStill.settled()
    expect(takes).toBe(1)
  })

  it('knows the flat page by the id the flat page wears', () => {
    const flat = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'journal', 'flat', 'flat-journal-mount.ts'), 'utf8')
    expect(/export const FLAT_JOURNAL_HOST_ID = '([^']+)'/.exec(flat)?.[1]).toBe(STILL_FLAT_PAGE_ID)
    expect(flat).toContain('host.id = FLAT_JOURNAL_HOST_ID')
  })
})

// ── what is on the card ────────────────────────────────────────────────

describe('the words a cover stands', () => {
  const roles: Record<string, DecorRole> = {
    header: 'header', banner: 'header', cigar: 'beside-header', scroll: 'surface', page: 'surface',
    wrapper: 'seal', flavour: 'tool', light: 'prop', moment: 'seal', cut: 'seal', vitola: 'seal', draw: 'seal', burn: 'seal', stamp: 'press',
  }
  const roleOf = (word: string): DecorRole | undefined => roles[word]
  const view = ['header', 'banner', 'cigar', 'scroll', 'page', 'flavour', 'wrapper', 'moment', 'cut', 'vitola', 'draw', 'burn', 'light', 'stamp']

  it('are the first header, the first thing beside it and the first sheet, then what the entry answers under, in the view\'s order', () => {
    expect(coverWords(view, roleOf, { aspects: { wrapper: ['maduro'], light: ['match'], flavour: ['cedar'] } }))
      .toEqual(['header', 'cigar', 'scroll', 'flavour', 'wrapper', 'light'])
  })

  it('are the header, the cigar and the sheet alone for an entry that answers nothing', () => {
    expect(coverWords(view, roleOf, {})).toEqual(['header', 'cigar', 'scroll'])
    expect(coverWords(view, roleOf, { aspects: { wrapper: [] } })).toEqual(['header', 'cigar', 'scroll'])
  })

  it('carry a handful of the entry\'s answers at the most', () => {
    const aspects = Object.fromEntries(['flavour', 'wrapper', 'moment', 'cut', 'vitola', 'draw', 'burn', 'light'].map(word => [word, ['x']]))
    const words = coverWords(view, roleOf, { aspects })
    expect(words).toHaveLength(3 + COVER_TOKENS)
    expect(words.slice(3)).toEqual(['flavour', 'wrapper', 'moment', 'cut', 'vitola'])
  })

  it('find an answer under the artifact\'s word as a tile\'s name folds, and ignore an answer nothing shows', () => {
    expect(coverWords(['Wrapper'], word => word === 'Wrapper' ? 'seal' : undefined, { aspects: { wrapper: ['maduro'], pairing: ['rum'] } })).toEqual(['Wrapper'])
    expect(coverWords([], roleOf, { aspects: { wrapper: ['maduro'] } })).toEqual([])
    // An answer keyed by something every object carries is not an answer.
    expect(coverWords(['constructor', 'toString'], () => 'seal', { aspects: {} })).toEqual([])
  })
})

describe('what the header of a cover says', () => {
  it('is the cigar alone where the title is the one an entry is made with, in any language', () => {
    for (const locale of ['en', 'de', 'ja', 'ar', 'fr', 'hi', 'ru', 'zh', 'ko', 'tr', 'es', 'pt', 'it', 'id']) {
      for (const timed of [false, true]) {
        const made = entryTitle('Padron 1964 Exclusivo', WHEN, locale, timed)
        expect(coverHeading(made, WHEN, locale), `${locale} ${made}`).toEqual({ title: 'Padron 1964 Exclusivo', when: WHEN })
        expect(coverHeading(entryTitle('', WHEN, locale, timed), WHEN, locale), locale).toEqual({ title: '', when: WHEN })
      }
    }
  })

  it('is the writer\'s own title as it is, on one line', () => {
    expect(coverHeading('The night it rained', WHEN, 'en')).toEqual({ title: 'The night it rained', when: WHEN })
    expect(coverHeading('  A title\n over two lines ', WHEN, 'en')).toEqual({ title: 'A title over two lines', when: WHEN })
    expect(coverHeading('', WHEN, 'en')).toEqual({ title: '', when: WHEN })
    // A title made on another day is not this entry's made title: it is said whole.
    const other = entryTitle('Padron', WHEN - 86_400 * 3, 'en')
    expect(coverHeading(other, WHEN, 'en')).toEqual({ title: other, when: WHEN })
  })

  it('is never longer than a header takes, cut at a word', () => {
    const long = Array.from({ length: 80 }, (_, at) => `word${at}`).join(' ')
    const said = coverHeading(long, WHEN, 'en').title
    expect(said.length).toBeLessThanOrEqual(240)
    expect(said.endsWith('…')).toBe(true)
    expect(long.startsWith(said.slice(0, -1))).toBe(true)
  })

  it('answers for a language the platform does not know', () => {
    expect(() => coverHeading('A title', WHEN, 'not a locale')).not.toThrow()
    expect(coverHeading('A title', WHEN, 'not a locale').title).toBe('A title')
  })
})

describe('the entry as a still\'s parts read it', () => {
  it('holds its answers by word, its marks under rating:<word>, and its own fields under their names', () => {
    const cigar = 'c'.repeat(64), photo = 'd'.repeat(64)
    const draft = entryDraft({
      when: WHEN, cigar, minutes: 55, photos: [photo], setting: 'evening-lounge', words: 'e'.repeat(64), salt: '1'.repeat(32),
      aspects: { wrapper: ['maduro'], flavour: ['cedar', 'pepper'] }, ratings: { draw: 4, burn: 5 },
    })
    expect(draft.read('wrapper')).toEqual(['maduro'])
    expect(draft.read('flavour')).toEqual(['cedar', 'pepper'])
    expect(draft.read('rating:draw')).toEqual([4])
    expect(draft.read('rating:burn')).toEqual([5])
    expect(draft.read('cigar')).toEqual([cigar])
    expect(draft.read('minutes')).toEqual([55])
    expect(draft.read('photos')).toEqual([photo])
    expect(draft.read('when')).toEqual([WHEN])
    expect(draft.read('setting')).toEqual(['evening-lounge'])
    // What only names the document, and the sheet's words, are not answers.
    for (const word of ['salt', 'words', 'aspects', 'ratings', 'sig', 'draw', 'nothing', 'constructor']) expect(draft.read(word), word).toEqual([])
    expect(Object.keys(draft)).toEqual(['read'])
  })

  it('holds nothing for an entry that says nothing, and hands out no list it would let change', () => {
    const draft = entryDraft({ when: WHEN, salt: '1'.repeat(32), aspects: { wrapper: ['maduro'] } })
    expect(draft.read('cigar')).toEqual([])
    expect(draft.read('photos')).toEqual([])
    expect(() => { (draft.read('wrapper') as string[]).push('claro') }).toThrow()
    expect(draft.read('wrapper')).toEqual(['maduro'])
  })
})

// ── the binding rules ──────────────────────────────────────────────────

describe('what the seam never does', () => {
  const code = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'still.ts'), 'utf8')
  const body = code.split('\n')
    .filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join('\n')

  it('picks no artifact: it imports none, and names no word of one (D-38)', () => {
    expect(body).not.toMatch(/from\s+['"][^'"]*\/artifacts\//)
    expect(body).not.toMatch(/\.named\(\s*['"]|word:\s*['"]|\.load\(\s*\[\s*['"]/)
    expect(body).not.toMatch(/resolveTraitCode|sceneResolve/)
  })

  it('carries no colour and says nothing to the participant', () => {
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
    expect(body).not.toMatch(/journalWord|\.t\(|textContent|innerHTML|innerText/)
  })

  it('writes nothing but through the still-taker and the entry\'s store, and imports nothing from a shell', () => {
    expect(body).not.toMatch(/removeEntry\s*\(|createWritable\s*\(|localStorage|sessionStorage|indexedDB/)
    expect(body).not.toMatch(/putResource|putPoolDoc|committer/)
    expect(body).not.toMatch(/hypercomb-(shared|web|dev)|@hypercomb\/shared/)
    expect(body).not.toMatch(/dispatchEvent|synchronize/)
  })

  it('makes nothing as it is imported', () => {
    expect(body).not.toMatch(/window\.ioc\.register|addEventListener\(/)
    expect(takes).toBe(0)
    expect(w.open).not.toHaveBeenCalled()
  })
})
