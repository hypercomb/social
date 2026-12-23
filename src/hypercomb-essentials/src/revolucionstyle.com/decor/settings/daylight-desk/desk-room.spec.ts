// revolucionstyle.com/decor/settings/daylight-desk/desk-room.spec.ts
//
// (And the stamp, the thing that posts: its card is too small to read where
// it stands, so while its card is up the room brings it near, over the
// sheet, as wide as it reads, by the stage's own `bring`; it is sent home
// when its card is turned down, on Escape, and when another stage is laid.)
//
// THE DESK AS THE LAYOUT SHOWS IT (W3-R10 fix round), on a stage that does
// what the real one does with seats (stage/decor-stage.ts): a guest a HAND
// takes out of its holder is set out and stays out; a guest whose seat WENT
// (a holder offering fewer places, or not back after the context was lost)
// is not set out, and the next laying puts it in whatever holder takes it;
// and the names beside what waits on the shelf are laid whole or not at
// all, never beside a thing that wears its own name (a seal's tag), never
// past the surface's edge, never over a neighbour. What a hand set out is
// kept on the journal's own `setting` tile, in the one document that keeps
// its room, and stands out again after a reload (a fresh layout module on a
// fresh stage, the tile read back from a small hive that commits as the real
// one does); a journal with no `setting` tile gets one when a hand sets a
// thing out, as it does when a room is chosen. A holder with nothing to hold
// where it is laid (the full desk, a narrow surface) is set aside where the
// stage can set a thing aside.

import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, TRAITS_IOC_KEY, resolveTrait, type TraitCandidate, type TraitResolution, type TraitSpec } from '@hypercomb/core'
import { DECOR_SETTINGS_SLOT } from '../../kit/decor.js'
import { DecorSettings, type DecorSettingsServices } from '../../kit/settings/decor-settings.js'
import { SETTING_RECORD, SETTING_WORD } from '../pick/setting-word.js'
import { DECOR_SHELF, type DecorAnchor, type DecorRole, type DecorSeat, type DecorSetting } from '../../kit/decor.js'
import { anchorPoint, type StageSeating, type StageStanding } from '../../stage/stage-room.js'
import type { DecorSpot } from '../../stage/decor-stage.js'
import { sceneLayout, type SceneArrangement, type SceneRoom } from '../../scene/seams/layout.js'
import { escapeTaken } from '../../scene/reach/reach-escape.js'
import { daylightDeskArranged } from './daylight-desk.js'

const WIDTH = 1440, HEIGHT = 900

/** Seats, as a holder offers them. */
const seats = (count: number, take: Pick<DecorSeat, 'words' | 'roles'> = {}): DecorSeat[] =>
  Array.from({ length: count }, (_, index) => ({ name: `place-${index + 1}`, at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, ...take }))

/** A surface on the page, measured as a browser would. */
function surface(width = WIDTH, height = HEIGHT): { host: HTMLElement; header: HTMLElement } {
  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: width })
  Object.defineProperty(host, 'clientHeight', { value: height })
  const header = document.createElement('h1')
  Object.defineProperty(header, 'offsetWidth', { value: 300 })
  document.body.appendChild(host)
  host.appendChild(header)
  return { host, header }
}

type Seated = (guest: string, host: string | null, seat: string | null, by?: 'hand' | 'gone') => void

/** A stage in a setting that seats as the real one does: a guest sits where
 *  it is seated while the seat is offered and takes it, and says nothing of
 *  it; a hand or a seat that went is told through `onSeated`. Where each
 *  thing falls is its anchor's place, a metre to 1500 px. */
function deskStage(setting: DecorSetting & { readonly held?: readonly DecorRole[]; readonly holds?: readonly (DecorRole | null)[] }, things: Record<string, DecorRole>, offered: Map<string, DecorSeat[]>) {
  const sits = new Map<string, StageSeating>()
  const stands = new Map<string, StageStanding>()
  const fall = (anchor: DecorAnchor, index: number): DecorSpot => {
    const at = anchorPoint(anchor, index)
    return { x: WIDTH / 2 + at.x * 1500, y: HEIGHT / 2 - at.y * 1500, width: Math.max(20, anchor.room.x * 1500 * 0.9) }
  }
  const stage = {
    names: Object.keys(things),
    shape: () => ({ x: 1, y: 1, z: 0.1 }),
    portable: () => true,
    spot: (name: string) => { sits.delete(name); stands.delete(name) },
    framing: 'room' as const,
    setting,
    stand: (name: string, anchor: StageStanding['anchor'], index = 0) => { sits.delete(name); stands.set(name, { anchor, index }) },
    foresee: (standings: ReadonlyMap<string, StageStanding>) =>
      new Map([...standings].map(([name, at]) => [name, fall(setting.anchors[at.anchor], at.index)])),
    seats: (name: string) => offered.get(name) ?? [],
    seat: (guest: string, host: string, seat: string) => {
      if (!(offered.get(host) ?? []).some(one => one.name === seat)) return false
      if ([...sits].some(([other, at]) => other !== guest && at.host === host && at.seat === seat)) return false
      stands.delete(guest)
      sits.set(guest, { host, seat })
      return true
    },
    seatOf: (name: string) => sits.get(name) ?? null,
    spotOf: () => null,
    onSeated: null as Seated | null,
  }
  return { stage, sits, stands }
}

function roomOf(stage: ReturnType<typeof deskStage>['stage'], things: Record<string, DecorRole>, labels: Record<string, string> = {}, size?: { width: number; height: number }): SceneRoom {
  const { host, header } = surface(size?.width, size?.height)
  return {
    host,
    header,
    stage: stage as unknown as SceneRoom['stage'],
    roleOf: name => things[name],
    named: name => ({ label: labels[name] ?? name }),
  }
}

const tick = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))
const placedOf = (arranged: SceneArrangement, name: string) => arranged.placements.find(placed => placed.name === name)

describe('what a hand sets out, and what only left a seat that went', () => {
  afterEach(() => { document.body.innerHTML = '' })

  const THINGS: Record<string, DecorRole> = {
    header: 'header', scroll: 'surface', pen: 'tool', stamp: 'press',
    wrapper: 'seal', burn: 'seal',
    ashtray: 'prop', cut: 'prop', light: 'prop', pairing: 'prop', moment: 'prop',
    box: 'prop', tray: 'prop', drawer: 'prop',
  }
  const holders = (): Map<string, DecorSeat[]> => new Map([
    ['box', seats(9, { roles: ['seal'] })],
    ['tray', seats(4, { words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] })],
    ['drawer', seats(6)],
  ])

  it('keeps a thing a hand took out of its holder set out, and puts back what left a seat that went', async () => {
    const offered = holders()
    const { stage, sits } = deskStage(daylightDeskArranged('composed'), THINGS, offered)
    const room = roomOf(stage, THINGS)
    const spots = new Map<string, DecorSpot>()
    sceneLayout.show(room, sceneLayout.arrange(room)!, spots)
    // What the journal keeps set out has been read (nothing, here).
    await tick()
    expect(sits.get('wrapper')?.host).toBe('box')
    expect(sits.get('pairing')).toEqual({ host: 'tray', seat: 'place-4' })
    expect(typeof stage.onSeated).toBe('function')

    // A hand lifts the wrapper seal out of the box, whose place is still there.
    sits.delete('wrapper')
    stage.onSeated!('wrapper', null, null)
    const after = sceneLayout.arrange(room)!
    expect(placedOf(after, 'wrapper')?.standing).toEqual({ anchor: 'seal', index: 0 })
    expect(placedOf(after, 'wrapper')?.sits).toBeUndefined()

    // The tray is made with three places now: the one the pairing sat in
    // went. It is not set out: laid again, the drawer takes it.
    offered.set('tray', seats(3, { words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] }))
    sits.delete('pairing')
    stage.onSeated!('pairing', null, null)
    await tick()
    expect(sits.get('pairing')?.host).toBe('drawer')
    expect(placedOf(sceneLayout.arrange(room)!, 'pairing')?.sits?.host).toBe('drawer')

    // A holder that did not come back (no longer offering any place): its
    // guests are not set out either.
    offered.set('box', [])
    sits.delete('burn')
    stage.onSeated!('burn', null, null)
    await tick()
    expect(placedOf(sceneLayout.arrange(room)!, 'burn')?.standing?.anchor).not.toBe('seal')

    // Where the stage says why, its word stands: "gone" sets nothing out,
    // though the seat is still there.
    offered.set('box', seats(9, { roles: ['seal'] }))
    sits.delete('light')
    stage.onSeated!('light', null, null, 'gone')
    await tick()
    expect(placedOf(sceneLayout.arrange(room)!, 'light')?.sits).toBeDefined()

    // The hand puts the wrapper back: it is no longer set out.
    stage.onSeated!('wrapper', 'box', 'place-2')
    expect(placedOf(sceneLayout.arrange(room)!, 'wrapper')?.sits?.host).toBe('box')
  })
})

describe('a holder with nothing to hold where it is laid is set aside', () => {
  afterEach(() => { document.body.innerHTML = '' })

  const THINGS: Record<string, DecorRole> = {
    header: 'header', scroll: 'surface', pen: 'tool', stamp: 'press', wrapper: 'seal', burn: 'seal',
    ashtray: 'prop', cut: 'prop', moment: 'prop', box: 'prop', tray: 'prop', drawer: 'prop',
  }
  const offered = (): Map<string, DecorSeat[]> => new Map([
    ['box', seats(9, { roles: ['seal'] })],
    ['tray', seats(4, { words: ['cut', 'ashtray'], roles: ['tool'] })],
    ['drawer', seats(6)],
    // The ashtray's rest takes a cigar by its word: it is no holder.
    ['ashtray', seats(1, { words: ['cigar'] })],
  ])
  /** The desk's stage, able to set a thing aside (or not), in an arrangement, at a size. */
  const laid = (arrangement: 'composed' | 'set-out', size?: { width: number; height: number }, setsAside = true) => {
    const { stage, sits, stands } = deskStage(daylightDeskArranged(arrangement), THINGS, offered())
    const aside = new Set<string>()
    const asideStage = setsAside
      ? Object.assign(stage, { aside: (name: string) => { aside.add(name); sits.delete(name); stands.delete(name) } })
      : stage
    const room = roomOf(asideStage, THINGS, {}, size)
    const arranged = sceneLayout.arrange(room)!
    sceneLayout.show(room, arranged, new Map())
    return { arranged, aside, sits, stands }
  }

  it('stands the holders at their places in the composition, even with nothing in them', () => {
    const { arranged, aside, stands } = laid('composed')
    expect(arranged.aside).toBeUndefined()
    expect(aside.size).toBe(0)
    for (const holder of ['box', 'tray', 'drawer']) expect(stands.get(holder)?.anchor).toBe('prop')
  })

  it('sets every holder aside on the full desk, where nothing waits in one, and stands the rest', () => {
    const { arranged, aside, stands } = laid('set-out')
    expect([...aside].sort()).toEqual(['box', 'drawer', 'tray'])
    expect([...(arranged.aside ?? [])].sort()).toEqual(['box', 'drawer', 'tray'])
    for (const holder of ['box', 'tray', 'drawer']) expect(arranged.placements.some(placed => placed.name === holder)).toBe(false)
    // The ashtray offers a rest, but it is no holder: it stands as a prop does.
    expect(aside.has('ashtray')).toBe(false)
    expect(stands.has('ashtray')).toBe(true)
  })

  it('sets every holder aside on a narrow surface, where nothing is seated', () => {
    const { arranged, aside, sits } = laid('composed', { width: 375, height: 812 })
    expect([...aside].sort()).toEqual(['box', 'drawer', 'tray'])
    expect(sits.size).toBe(0)
    expect(arranged.placements.some(placed => placed.name === 'box')).toBe(false)
  })

  it('never sets a holder aside at its own level, where it is shown alone, at any width (MS3, N6)', () => {
    for (const holder of ['box', 'tray', 'drawer']) {
      for (const size of [{ width: 375, height: 812 }, { width: 768, height: 1024 }, undefined]) {
        const only = { [holder]: THINGS[holder]! }
        const { stage, stands } = deskStage(daylightDeskArranged('composed'), only, offered())
        const aside = new Set<string>()
        const room = roomOf(Object.assign(stage, { aside: (name: string) => { aside.add(name) } }), only, {}, size)
        const arranged = sceneLayout.arrange(room)!
        sceneLayout.show(room, arranged, new Map())
        expect(arranged.aside, `${holder} at ${size?.width ?? 'the desk'}`).toBeUndefined()
        expect(aside.size, `${holder} at ${size?.width ?? 'the desk'}`).toBe(0)
        expect(arranged.placements.some(placed => placed.name === holder) || stands.has(holder), `${holder} at ${size?.width ?? 'the desk'}`).toBe(true)
      }
    }
  })

  it('stands an empty holder on the shelf, as before, where the stage cannot set a thing aside', () => {
    const { arranged, stands } = laid('set-out', undefined, false)
    expect(arranged.aside).toBeUndefined()
    expect(stands.get('box')?.anchor).toBe(DECOR_SHELF)
  })
})

describe('the names beside what waits on the shelf', () => {
  afterEach(() => { document.body.innerHTML = '' })

  /** A room of a sheet and a shelf column, the shelf where it is asked. */
  const shelfRoom = (shelfX: number, extra: Record<string, DecorRole> = {}, surfaceAt?: { x: number; y: number; width: number }) => {
    const setting: DecorSetting = {
      ...daylightDeskArranged('composed'),
      anchors: {
        ...daylightDeskArranged('composed').anchors,
        surface: { at: { x: 0, y: 0, z: 0 }, room: { x: 0.2, y: 0.2 } },
        [DECOR_SHELF]: { at: { x: 0, y: 0, z: 0 }, room: { x: 0.03, y: 0.03 }, step: { x: 0, y: -0.04, z: 0 } },
      },
    }
    const things: Record<string, DecorRole> = { scroll: 'surface', ashtray: 'prop', 'flavour-wheel': 'prop', moment: 'prop', ...extra }
    const { stage } = deskStage({ ...setting, held: ['prop', 'seal'], holds: [] }, things, new Map())
    // The shelf a column at `shelfX`, 60 px apart; the sheet where it is asked.
    stage.foresee = standings => new Map([...standings].map(([name, at]) => [name, at.anchor === DECOR_SHELF
      ? { x: shelfX, y: 120 + 60 * at.index, width: 40 }
      : surfaceAt ?? { x: 300, y: 450, width: 200 }]))
    const labels = { ashtray: 'An ashtray', 'flavour-wheel': 'The flavour wheel', moment: 'The moment', wrapper: 'Wrapper', burn: 'Burn' }
    return roomOf(stage, things, labels)
  }
  const labelled = (room: SceneRoom): string[] => sceneLayout.arrange(room)!.placements.filter(placed => placed.label).map(placed => placed.name)

  it('names every thing on the shelf where every name has room', () => {
    expect(labelled(shelfRoom(900))).toEqual(['ashtray', 'flavour-wheel', 'moment'])
  })

  it('names none where one name would run past the surface\'s edge', () => {
    // "The flavour wheel" at 12 px, from 30 px right of the shelf's middle,
    // ends past 1436 from a shelf at 1250; the shorter names would fit.
    expect(labelled(shelfRoom(1250))).toEqual([])
  })

  it('names none where one name would run over a neighbour standing on its side', () => {
    // The sheet stands just right of the second shelf place, level with it.
    expect(labelled(shelfRoom(900, {}, { x: 1010, y: 180, width: 60 }))).toEqual([])
  })

  it('gives a seal no name beside it: it wears its own tag', () => {
    expect(labelled(shelfRoom(900, { wrapper: 'seal', burn: 'seal' }))).toEqual(['ashtray', 'flavour-wheel', 'moment'])
  })

  it('shows the names it lays, and takes the ones it no longer lays away', () => {
    const room = shelfRoom(900, { wrapper: 'seal' })
    sceneLayout.show(room, sceneLayout.arrange(room)!, new Map())
    const shown = (): string[] => [...room.host.querySelectorAll('.hc-journal-scene-aspect')].map(label => label.textContent ?? '')
    expect(shown()).toEqual(['An ashtray', 'The flavour wheel', 'The moment'])
    const narrowed = shelfRoom(1250, { wrapper: 'seal' })
    Object.defineProperty(narrowed, 'host', { value: room.host })
    sceneLayout.show(narrowed, sceneLayout.arrange(narrowed)!, new Map())
    expect(shown()).toEqual([])
  })
})

// ── kept on the journal's tile, and there after a reload ─────────────

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const textOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsText(blob)
})
const settle = async (): Promise<void> => { for (let i = 0; i < 8; i++) await new Promise(done => setTimeout(done, 0)) }
const pathOf = (segments: readonly string[]): string => '/' + segments.join('/')
type Layer = Record<string, unknown>

/** A hive that commits leaf-only, as the real one does, whose journal view
 *  declares `setting` as its own trait; traits resolve by core's rule. */
class Hive {
  readonly heads = new Map<string, string>()
  readonly layers = new Map<string, Layer>()
  readonly resources = new Map<string, Blob>()
  readonly specs: TraitSpec[] = [{ word: SETTING_WORD, own: true }]

  tile(...segments: string[]): void {
    const sig = this.hold(segments, { name: segments.at(-1) ?? '' })
    const parent = segments.slice(0, -1)
    const held = this.layerAt(parent) ?? { name: parent.at(-1) ?? '' }
    const children = Array.isArray(held['children']) ? held['children'] as string[] : []
    this.hold(parent, { ...held, children: [...children, sig] })
  }
  hold(segments: readonly string[], layer: Layer): string {
    const sig = sha(JSON.stringify(layer))
    this.layers.set(sig, layer)
    this.heads.set(pathOf(segments), sig)
    return sig
  }
  layerAt(segments: readonly string[]): Layer | undefined { return this.layers.get(this.heads.get(pathOf(segments)) ?? '') }
  resolve(at: readonly string[]): TraitResolution[] {
    const listed = (this.layerAt(at)?.['children'] as string[] | undefined) ?? []
    const children = listed.map(sig => {
      const name = String(this.layers.get(sig)?.['name'] ?? '')
      return { name, sig, segments: [...at, name] }
    })
    const none: TraitCandidate[] = []
    return this.specs.map(spec => resolveTrait(spec, { fills: [], children, hive: none }))
  }
  readonly services: DecorSettingsServices = {
    traits: () => ({ resolveAt: async at => this.resolve(at) }),
    history: () => ({
      getLayerBySig: async sig => this.layers.get(sig) ?? null,
      sign: async lineage => pathOf(lineage.explorerSegments()),
      currentLayerAt: async location => {
        const head = this.heads.get(location)
        return head ? this.layers.get(head) ?? null : null
      },
    }),
    store: () => ({
      getResource: async sig => this.resources.get(sig) ?? null,
      putResource: async blob => {
        const sig = sha(await textOf(blob))
        this.resources.set(sig, blob)
        return sig
      },
    }),
    committer: () => ({
      update: async (segments, layer) => {
        const { name, ...slots } = layer
        return this.hold(segments, { ...this.layerAt(segments), name, ...slots })
      },
    }),
  }
  /** The props of the settings document the tile's own head names now. */
  async propsAt(segments: readonly string[]): Promise<Record<string, unknown> | undefined> {
    const held = this.layerAt(segments)?.[DECOR_SETTINGS_SLOT]
    if (!Array.isArray(held)) return undefined
    return (JSON.parse(await textOf(this.resources.get(held.at(-1) as string)!)) as { props: Record<string, unknown> }).props
  }
}

describe('what a hand set out is kept on the journal\'s setting tile, and stands out after a reload', () => {
  const JOURNAL = ['journal']
  const THINGS: Record<string, DecorRole> = { header: 'header', scroll: 'surface', pen: 'tool', stamp: 'press', wrapper: 'seal', burn: 'seal', box: 'prop', drawer: 'prop' }
  const holders = (): Map<string, DecorSeat[]> => new Map([['box', seats(9, { roles: ['seal'] })], ['drawer', seats(6)]])
  let hive: Hive

  beforeEach(() => {
    hive = new Hive()
    hive.tile(...JOURNAL)
    hive.tile(...JOURNAL, SETTING_WORD)
    const services = new Map<string, unknown>([
      ['@hypercomb.social/Lineage', Object.assign(new EventTarget(), { explorerSegments: () => JOURNAL })],
      [TRAITS_IOC_KEY, hive.services.traits()],
      ['@diamondcoreprocessor.com/HistoryService', hive.services.history()],
      ['@hypercomb.social/Store', hive.services.store()],
      ['@diamondcoreprocessor.com/LayerCommitter', hive.services.committer()],
    ])
    ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => services.get(key) }
  })
  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
    document.body.innerHTML = ''
  })

  /** A page loaded afresh: the layout's own module made again, on a stage
   *  made again, shown once and its reading of the tile let settle. */
  async function load() {
    vi.resetModules()
    const { sceneLayout: layout } = await import('../../scene/seams/layout.js')
    const { daylightDeskArranged: arranged } = await import('./daylight-desk.js')
    const offered = holders()
    const { stage, sits } = deskStage(arranged('composed'), THINGS, offered)
    const room = roomOf(stage, THINGS)
    layout.show(room, layout.arrange(room)!, new Map())
    await settle()
    return { layout, stage, sits, room }
  }

  it('keeps the seal a hand took out beside the room the journal keeps, and stands it out again on the next load', async () => {
    // The journal keeps the evening lounge, as the room chooser keeps it.
    expect((await new DecorSettings(hive.services).keep(JOURNAL, SETTING_RECORD, { room: 'evening-lounge' })).kept).toBe(true)

    const first = await load()
    expect(first.sits.get('wrapper')?.host).toBe('box')
    first.sits.delete('wrapper')
    first.stage.onSeated!('wrapper', null, null)
    await settle()
    // One document on the setting tile: the room it kept, and what was set out.
    expect(await hive.propsAt([...JOURNAL, SETTING_WORD])).toEqual({ room: 'evening-lounge', out: 'wrapper' })

    // Reloaded: the seal stands at its own place, not in the box.
    const again = await load()
    const placed = again.layout.arrange(again.room)!.placements.find(one => one.name === 'wrapper')
    expect(placed?.sits).toBeUndefined()
    expect(placed?.standing).toEqual({ anchor: 'seal', index: 0 })
    expect(again.sits.get('wrapper')).toBeUndefined()
    expect(again.sits.get('burn')?.host).toBe('box')

    // Put back by a hand, it is kept so; reloaded, it sits in the box again.
    again.stage.seat('wrapper', 'box', 'place-3')
    again.stage.onSeated!('wrapper', 'box', 'place-3')
    await settle()
    expect((await hive.propsAt([...JOURNAL, SETTING_WORD]))?.['out']).toBe('')
    const third = await load()
    expect(third.sits.get('wrapper')?.host).toBe('box')
  })

  it('keeps nothing for a seat that went: the guest is put back, and the tile is not written', async () => {
    const first = await load()
    const before = hive.heads.get(pathOf([...JOURNAL, SETTING_WORD]))
    first.stage.seats = (name: string) => (name === 'box' ? [] : holders().get(name) ?? [])
    first.sits.delete('wrapper')
    first.stage.onSeated!('wrapper', null, null)
    await settle()
    expect(hive.heads.get(pathOf([...JOURNAL, SETTING_WORD]))).toBe(before)
    expect(first.sits.get('wrapper')?.host).toBe('drawer')
  })

  // Choosing a room keeps what a hand set out: the room chooser keeps
  // through the setting's one schema (settings/pick/setting-word.ts), which
  // names `out` beside `room`.
  it('keeps what a hand set out when a room is chosen', async () => {
    const first = await load()
    first.sits.delete('wrapper')
    first.stage.onSeated!('wrapper', null, null)
    await settle()
    expect((await new DecorSettings(hive.services).keep(JOURNAL, SETTING_RECORD, { room: 'evening-lounge' })).kept).toBe(true)
    expect(await hive.propsAt([...JOURNAL, SETTING_WORD])).toEqual({ room: 'evening-lounge', out: 'wrapper' })
  })
})

describe('a journal with no setting tile gets one when a hand sets a thing out', () => {
  const JOURNAL = ['journal']
  const THINGS: Record<string, DecorRole> = { header: 'header', scroll: 'surface', stamp: 'press', wrapper: 'seal', burn: 'seal', box: 'prop' }
  let hive: Hive
  let made: string[]
  let stop: (() => void) | undefined

  beforeEach(() => {
    hive = new Hive()
    hive.tile(...JOURNAL)
    made = []
    // The shell's command line: it takes the create, makes the tile where
    // the participant stands, and says it is done.
    const heard = EffectBus.on<{ name: string; accept: () => void; complete: (error?: unknown) => void }>('command:create-cells', ask => {
      if (!ask || typeof ask.accept !== 'function') return
      ask.accept()
      made.push(ask.name)
      hive.tile(...JOURNAL, ask.name)
      ask.complete()
    })
    stop = typeof heard === 'function' ? heard : undefined
    const services = new Map<string, unknown>([
      ['@hypercomb.social/Lineage', Object.assign(new EventTarget(), { explorerSegments: () => JOURNAL })],
      [TRAITS_IOC_KEY, hive.services.traits()],
      ['@diamondcoreprocessor.com/HistoryService', hive.services.history()],
      ['@hypercomb.social/Store', hive.services.store()],
      ['@diamondcoreprocessor.com/LayerCommitter', hive.services.committer()],
    ])
    ;(window as unknown as { ioc: unknown }).ioc = { get: (key: string) => services.get(key) }
  })
  afterEach(() => {
    stop?.()
    Reflect.deleteProperty(window, 'ioc')
    document.body.innerHTML = ''
  })

  async function load() {
    vi.resetModules()
    const { sceneLayout: layout } = await import('../../scene/seams/layout.js')
    const { daylightDeskArranged: arranged } = await import('./daylight-desk.js')
    const { stage, sits } = deskStage(arranged('composed'), THINGS, new Map([['box', seats(9, { roles: ['seal'] })]]))
    const room = roomOf(stage, THINGS)
    layout.show(room, layout.arrange(room)!, new Map())
    await settle()
    return { layout, stage, sits, room }
  }

  it('makes the tile by the shell\'s own create, keeps what was set out on it, and stands it out after a reload', async () => {
    const first = await load()
    expect(made).toEqual([])
    first.sits.delete('wrapper')
    first.stage.onSeated!('wrapper', null, null)
    // The shell's create is asked by a module loaded when first needed: it
    // is waited for, not counted in turns.
    await vi.waitFor(async () => expect(await hive.propsAt([...JOURNAL, SETTING_WORD])).toEqual({ out: 'wrapper' }), { timeout: 5000, interval: 5 })
    expect(made).toEqual([SETTING_WORD])

    const again = await load()
    expect(again.layout.arrange(again.room)!.placements.find(one => one.name === 'wrapper')?.standing).toEqual({ anchor: 'seal', index: 0 })
    expect(again.sits.get('wrapper')).toBeUndefined()
    // The tile is there now: nothing more is made.
    again.stage.onSeated!('burn', null, null)
    await vi.waitFor(async () => expect(await hive.propsAt([...JOURNAL, SETTING_WORD])).toEqual({ out: 'burn wrapper' }), { timeout: 5000, interval: 5 })
    expect(made).toEqual([SETTING_WORD])
  })

  it('makes no tile for a thing put back, or for a seat that went', async () => {
    const first = await load()
    first.stage.onSeated!('wrapper', 'box', 'place-1')
    first.stage.seats = () => []
    first.sits.delete('burn')
    first.stage.onSeated!('burn', null, null)
    // Long enough for the shell's create to have been asked, were it asked.
    await new Promise(done => setTimeout(done, 250))
    await settle()
    expect(made).toEqual([])
    expect(hive.layerAt([...JOURNAL, SETTING_WORD])).toBeUndefined()
  })
})

describe('the press\'s card is brought near to be read', () => {
  const PRESS = 'journal:stamp:press'
  const THINGS: Record<string, DecorRole> = { header: 'header', scroll: 'surface', stamp: 'press', wrapper: 'seal' }
  const said = (kind: 'open' | 'shut' | 'post'): void =>
    EffectBus.emitTransient(PRESS, { stamp: 'stamp-1', seq: 0, kind, reach: 'me', entry: null })

  /** The desk laid on a surface, its sheet drawn at `sheet`, and what it was asked to bring. */
  function laid(size = { width: WIDTH, height: HEIGHT }, sheet: DecorSpot = { x: 700, y: 480, width: 260 }) {
    const { stage } = deskStage(daylightDeskArranged('composed'), THINGS, new Map())
    const brought: [string, DecorSpot | null][] = []
    const near = Object.assign(stage, {
      spotOf: (name: string) => (name === 'scroll' ? sheet : null),
      bring: (name: string, to: DecorSpot | null) => { brought.push([name, to && { ...to }]) },
    })
    const room = roomOf(near, THINGS, {}, size)
    sceneLayout.show(room, sceneLayout.arrange(room)!, new Map())
    return { room, brought, stage: near }
  }
  afterEach(() => {
    said('shut')
    document.body.innerHTML = ''
  })

  it('brings it over the sheet when its card is turned up, as wide as it reads, and sends it home when the card is turned down', () => {
    const { brought } = laid()
    said('open')
    expect(brought).toHaveLength(1)
    const [word, to] = brought[0]!
    expect(word).toBe('stamp')
    expect(to!.width).toBeGreaterThanOrEqual(320)
    expect(to!.width).toBeLessThanOrEqual(WIDTH * 0.9)
    expect(to!.x).toBe(700)
    expect(to!.y).toBe(480)
    // A post asks nothing of where it is drawn.
    said('post')
    expect(brought).toHaveLength(1)
    said('shut')
    expect(brought.at(-1)).toEqual(['stamp', null])
  })

  it('keeps it whole on a phone\'s surface', () => {
    const { brought } = laid({ width: 375, height: 812 }, { x: 60, y: 790, width: 200 })
    said('open')
    const to = brought[0]![1]!
    expect(to.width).toBeLessThanOrEqual(375 * 0.9)
    expect(to.x - to.width / 2).toBeGreaterThanOrEqual(8)
    expect(to.x + to.width / 2).toBeLessThanOrEqual(375 - 8)
    expect(to.y + to.width / 2).toBeLessThanOrEqual(812 - 8)
  })

  it('sends it home on Escape, before the scene steps back, and takes no Escape once nothing is near', () => {
    const { brought } = laid()
    said('open')
    expect(escapeTaken()).toBe(true)
    expect(brought.at(-1)).toEqual(['stamp', null])
    expect(escapeTaken()).toBe(false)
  })

  it('lets a stage laid since be: nothing is near on it, and Escape is not taken for the one before', () => {
    const first = laid()
    said('open')
    const second = laid()
    expect(escapeTaken()).toBe(false)
    expect(second.brought).toEqual([])
    expect(first.brought).toHaveLength(1)
  })

  it('brings nothing where the room shown has no press', () => {
    const { stage } = deskStage(daylightDeskArranged('composed'), { scroll: 'surface' }, new Map())
    const brought: unknown[] = []
    const room = roomOf(Object.assign(stage, { bring: (...args: unknown[]) => { brought.push(args) } }), { scroll: 'surface' })
    sceneLayout.show(room, sceneLayout.arrange(room)!, new Map())
    said('open')
    expect(brought).toEqual([])
  })
})
