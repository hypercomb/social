// revolucionstyle.com/decor/settings/pick/setting-pick.spec.ts
//
// W2-29: the journal's `setting` trait, filled by one of the registered
// rooms and kept per tile. Held here, against a small hive of tiles that
// commits leaf-only and resolves traits by core's own rule:
//
//   - two journals keep two rooms, each on its own `setting` tile, as that
//     tile's settings (kit/settings/decor-settings.ts), and read them back;
//   - a journal with no `setting` tile gets one on the press, and only then;
//   - the scene stages the room its journal keeps, found only in the
//     registry: its record, its rig (brought only then), its anchors, and
//     the frame painted in its look; a journal that keeps none, or a word
//     the registry holds no room for, stands in the daylight desk;
//   - the room card, pressed, brings the chooser out in the picker panel,
//     every room the scene can show at once dealt as a card carrying the
//     room's one picture; a room chosen is kept on the tile and the scene is
//     told, and the entry on the journal's other tiles is not touched; two
//     presses bring one chooser;
//   - the card is a named object: its stock the kit's paper, the room's name
//     written on its foot; it conforms to the contract within the budgets;
//   - the bee offers the word only once there is a second room, and holds
//     the evening lounge back (W1-20.11);
//   - its colours are the looks', and its words are in all fourteen languages.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, TRAITS_IOC_KEY, resolveTrait, type TraitCandidate, type TraitResolution, type TraitSpec } from '@hypercomb/core'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  DECOR_ANCHORS, DECOR_CONTRACT_VERSION, DECOR_REGISTRY_KEY, DECOR_SETTINGS_SLOT, DecorRegistry, conformDecor, decorRole,
  type DecorArtifact, type DecorContext, type DecorSetting,
} from '../../kit/decor.js'
import { DecorSettings, type DecorSettingsServices } from '../../kit/settings/decor-settings.js'
import { EVENING_LOOK, LOOK, deepen, lookWith, toNumber, type Look } from '../../look/journal-look.js'
import { daylightDesk } from '../daylight-desk/daylight-desk.js'
import { eveningLounge } from '../evening-lounge/rig.js'
import { SettingChoice } from './setting-choice.js'
import {
  ROOM_CARD_COLOURS, ROOM_PICTURE_PROPERTY, ROOM_WINDOW_PIXELS, SETTING_CHOOSER_CLASS, openSettingChooser, roomCardProperty, roomPictureUrl,
} from './setting-chooser.js'
import { CARD_PIXELS, makeRoomCard, settingPickDecor } from './setting-pick-decor.js'
import { CARD_FACE, ROOM_PICTURE, cardLayout, paintRoomCard, paintRoomWindow, roomColours } from './setting-picture.js'
import { settingPickFixtures } from './setting-pick.fixtures.js'
import { SETTING_CHOOSE, SETTING_KEYS, SETTING_RECORD, SETTING_WORD } from './setting-word.js'

// The scene asks for the 3D library when it stages a room. Nothing here
// draws, so the library is a token handed on to the stage stand-in.
vi.mock('@pixi/3d', () => ({ lentToTheStage: true }))

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const textOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsText(blob)
})
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 0)) }

/** CT10: what one artifact may draw. */
const TRIANGLE_BUDGET = 20_000
const TEXTURE_BUDGET = 8 * 1024 * 1024

// ── a small hive ──────────────────────────────────────────────────────

const pathOf = (segments: readonly string[]): string => '/' + segments.join('/')
type Layer = Record<string, unknown>

/** A hive that commits as the real one does, leaf-only: each route has its
 *  own bag head; making a tile is the parent's commit listing the child.
 *  The journal view declares `setting` as one of its own traits, as the
 *  registry makes it. Traits resolve by core's rule. */
class Hive {
  readonly heads = new Map<string, string>()
  readonly layers = new Map<string, Layer>()
  readonly resources = new Map<string, Blob>()
  readonly commits: string[] = []
  readonly specs: TraitSpec[] = [{ word: SETTING_WORD, own: true }, { word: 'scroll', own: true }]

  tile(...segments: string[]): string {
    const sig = this.hold(segments, { name: segments.at(-1) ?? '' })
    const parent = segments.slice(0, -1)
    const held = this.layerAt(parent) ?? { name: parent.at(-1) ?? '' }
    const children = Array.isArray(held['children']) ? held['children'] as string[] : []
    this.hold(parent, { ...held, children: [...children, sig] })
    return sig
  }

  hold(segments: readonly string[], layer: Layer): string {
    const sig = sha(JSON.stringify(layer))
    this.layers.set(sig, layer)
    this.heads.set(pathOf(segments), sig)
    return sig
  }

  sigAt(segments: readonly string[]): string { return this.heads.get(pathOf(segments)) ?? '' }
  layerAt(segments: readonly string[]): Layer | undefined { return this.layers.get(this.sigAt(segments)) }

  resolve(at: readonly string[]): TraitResolution[] {
    const listed = (this.layerAt(at)?.['children'] as string[] | undefined) ?? []
    const children = listed.map(sig => {
      const name = String(this.layers.get(sig)?.['name'] ?? '')
      return { name, sig, segments: [...at, name] }
    })
    const inside = pathOf(at) + '/'
    const offers = (word: string): TraitCandidate[] => [...this.heads]
      .filter(([path]) => path.split('/').at(-1) === word && !path.startsWith(inside))
      .map(([path, sig]) => ({ sig, route: path.slice(1).split('/') }))
    return this.specs.map(spec => resolveTrait(spec, { fills: [], children, hive: offers(spec.word) }))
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
        this.commits.push(pathOf(segments))
        return this.hold(segments, { ...this.layerAt(segments), name, ...slots })
      },
    }),
  }

  /** The settings document a tile's own head names now. */
  async documentAt(segments: readonly string[]): Promise<unknown> {
    const held = this.layerAt(segments)?.[DECOR_SETTINGS_SLOT]
    if (!Array.isArray(held)) return undefined
    return JSON.parse(await textOf(this.resources.get(held.at(-1) as string)!))
  }
}

/** Two journals, each with its page and its own `setting` tile. */
const twoJournals = (): Hive => {
  const hive = new Hive()
  for (const journal of ['a', 'b']) {
    hive.tile(journal)
    hive.tile(journal, 'scroll')
    hive.hold([journal, 'scroll'], { ...hive.layerAt([journal, 'scroll']), page: [sha(`${journal}'s entry`)] })
    hive.tile(journal, SETTING_WORD)
  }
  return hive
}

// ── kept per tile ─────────────────────────────────────────────────────

describe('a journal keeps its room on its own tile', () => {
  it('two journals, two rooms: each kept on its own setting tile, as that tile\'s settings, and read back', async () => {
    const hive = twoJournals()
    const pages = [hive.sigAt(['a', 'scroll']), hive.sigAt(['b', 'scroll'])]
    const choice = new SettingChoice({ settings: new DecorSettings(hive.services), makeTile: async () => false })

    // Neither keeps a room: both stand in the daylight desk (D-1).
    expect(await choice.read(['a'])).toBe('daylight-desk')
    expect(await choice.read(['b'])).toBe('daylight-desk')

    const kept = await choice.keep(['a'], 'evening-lounge')
    expect(kept).toEqual({ kept: true, room: 'evening-lounge', made: false, saying: null })
    expect(await choice.read(['a'])).toBe('evening-lounge')
    expect(await choice.read(['b'])).toBe('daylight-desk')
    // The document is the trait's settings, on the journal's own setting tile.
    expect(await hive.documentAt(['a', SETTING_WORD])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: SETTING_WORD, props: { room: 'evening-lounge' } })
    expect(await hive.documentAt(['b', SETTING_WORD])).toBeUndefined()

    // And the other way round.
    await choice.keep(['b'], 'evening-lounge')
    await choice.keep(['a'], 'daylight-desk')
    expect(await choice.read(['a'])).toBe('daylight-desk')
    expect(await choice.read(['b'])).toBe('evening-lounge')

    // Only the setting tiles were committed into: the entry on each page stands.
    expect(hive.commits).toEqual(['/a/setting', '/b/setting', '/a/setting'])
    expect([hive.sigAt(['a', 'scroll']), hive.sigAt(['b', 'scroll'])]).toEqual(pages)
  })

  it('a journal with no setting tile gets one on the participant\'s press, and the room is kept on it', async () => {
    const hive = new Hive()
    hive.tile('c')
    const made: string[] = []
    const choice = new SettingChoice({
      settings: new DecorSettings(hive.services),
      makeTile: async name => { made.push(name); hive.tile('c', name); return true },
    })
    // Reading makes nothing.
    expect(await choice.read(['c'])).toBe('daylight-desk')
    expect(made).toEqual([])

    expect(await choice.keep(['c'], 'evening-lounge')).toEqual({ kept: true, room: 'evening-lounge', made: true, saying: null })
    expect(made).toEqual([SETTING_WORD])
    expect(await choice.read(['c'])).toBe('evening-lounge')
    expect(await hive.documentAt(['c', SETTING_WORD])).toMatchObject({ artifact: SETTING_WORD, props: { room: 'evening-lounge' } })
  })

  it('where no tile can be made, nothing is kept, the scene is not told, and the reader\'s own words say why', async () => {
    const hive = new Hive()
    hive.tile('c')
    const choice = new SettingChoice({ settings: new DecorSettings(hive.services), makeTile: async () => false })
    const told = vi.fn()
    choice.watch(told)
    const kept = await choice.keep(['c'], 'evening-lounge')
    expect(kept.kept).toBe(false)
    expect(kept.room).toBe('daylight-desk')
    expect(kept.saying).toEqual({ key: 'journal.settings.no-tile', params: { word: SETTING_WORD } })
    expect(told).not.toHaveBeenCalled()
    expect(hive.commits).toEqual([])
  })

  it('watchers hear the journal whose room changed, and only when it changed', async () => {
    const hive = twoJournals()
    const choice = new SettingChoice({ settings: new DecorSettings(hive.services), makeTile: async () => false })
    const told = vi.fn()
    const stop = choice.watch(told)
    await choice.keep(['a'], 'evening-lounge')
    expect(told).toHaveBeenCalledTimes(1)
    expect(told).toHaveBeenLastCalledWith(['a'])
    // The tile already holds it: nothing changed, nobody is told.
    expect((await choice.keep(['a'], 'evening-lounge')).kept).toBe(false)
    expect(told).toHaveBeenCalledTimes(1)
    stop()
    await choice.keep(['a'], 'daylight-desk')
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('never throws: a reader that fails stands the journal in the daylight desk', async () => {
    const broken = { read: async () => { throw new Error('no') }, keep: async () => { throw new Error('no') } }
    const choice = new SettingChoice({ settings: broken as unknown as DecorSettings, makeTile: async () => false })
    expect(await choice.read(['a'])).toBe('daylight-desk')
    expect((await choice.keep(['a'], 'evening-lounge')).kept).toBe(false)
  })

  it('reads and keeps against the trait\'s record: its word and its one document, never drawn', () => {
    expect(SETTING_RECORD.name).toBe(SETTING_WORD)
    // The room, the arrangement it is laid in, and what a hand set out of
    // its holders (W3-R10): one document, so keeping one keeps the rest.
    expect(Object.keys(SETTING_RECORD.schema ?? {})).toEqual(['room', 'arrangement', 'out'])
    expect(decorRole(SETTING_RECORD)).toBe('prop')
    expect(() => SETTING_RECORD.make({} as DecorContext)).toThrow()
  })
})

// ── the scene stages the room ─────────────────────────────────────────

function standInIoc() {
  const services = new Map<string, unknown>()
  const waiting = new Map<string, ((value: unknown) => void)[]>()
  return {
    services,
    register(key: string, value: unknown): void {
      if (services.has(key)) return
      services.set(key, value)
      const ready = waiting.get(key) ?? []
      waiting.delete(key)
      for (const then of ready) then(value)
    },
    get: (key: string): unknown => services.get(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) then(services.get(key))
      else waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

/** A colour as the page's style reads it back. */
const rgbOf = (hex: string): string => {
  const n = toNumber(hex)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** A room a module adds whose look is the base look: shown truly in any scene. */
const study: DecorSetting = { ...eveningLounge, name: 'study', label: 'Study', labelKey: undefined, look: {} }

describe('the scene stages the room the journal keeps (scene/seams/setting.ts)', () => {
  let hive: Hive
  let standingAt: string[]
  let ioc: ReturnType<typeof standInIoc>
  let registry: DecorRegistry
  let hosts: HTMLElement[]
  let logged: string[]
  /** Whether the stand-in stage lends each artifact the room's look, as the
   *  scene will once W1-20.11 lands. */
  let lends: boolean

  /** What the stage was asked to stand in, each time. */
  const made = async () => {
    const { DecorStage } = await import('../../stage/decor-stage.js')
    return vi.mocked(DecorStage.create).mock.calls
  }

  /** The frame as the chrome paints it: in the look the scene knew. */
  const frame = async (look: Look): Promise<HTMLElement> => {
    const { chromeSheet, paintFrame } = await import('../../scene/chrome/chrome-sheet.js')
    const host = document.createElement('div')
    paintFrame(host, look)
    const sheet = document.createElement('style')
    sheet.dataset['journalSheet'] = 'chrome'
    sheet.textContent = chromeSheet(look)
    host.appendChild(sheet)
    document.body.appendChild(host)
    hosts.push(host)
    return host
  }

  /** The journal's page and its room card, as stand-ins whose making is written down. */
  const cast = (): DecorArtifact[] => [
    { name: 'scroll', label: 'scroll', role: 'surface', make: vi.fn() as unknown as DecorArtifact['make'] },
    { name: SETTING_WORD, label: 'room', role: 'prop', make: vi.fn() as unknown as DecorArtifact['make'] },
  ]

  /** Press the room card and wait for the rooms. */
  const press = async (host: HTMLElement): Promise<HTMLElement> => {
    EffectBus.emitTransient(SETTING_CHOOSE, { word: SETTING_WORD })
    await vi.waitFor(() => { if (!host.querySelector(`.${SETTING_CHOOSER_CLASS}`)) throw new Error('the chooser is not up yet') })
    return host.querySelector<HTMLElement>(`.${SETTING_CHOOSER_CLASS}`)!
  }
  const dealt = (panel: HTMLElement): string[] =>
    [...panel.querySelectorAll<HTMLButtonElement>(`.${SETTING_CHOOSER_CLASS}-room`)].map(card => card.dataset['room'] ?? '')

  beforeEach(async () => {
    vi.resetModules()
    EffectBus.clear()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    hive = twoJournals()
    standingAt = ['a']
    hosts = []
    logged = []
    lends = false
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    ioc.register('@hypercomb.social/Lineage', { explorerSegments: () => standingAt })
    ioc.register(TRAITS_IOC_KEY, hive.services.traits())
    ioc.register('@diamondcoreprocessor.com/HistoryService', hive.services.history())
    ioc.register('@hypercomb.social/Store', hive.services.store())
    ioc.register('@diamondcoreprocessor.com/LayerCommitter', hive.services.committer())
    registry = new DecorRegistry()
    registry.addSetting(daylightDesk)
    // A dark room a module adds (the evening lounge's record stands for it:
    // this package itself holds the lounge back, see the bee's spec).
    registry.addSetting(eveningLounge)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    EffectBus.on<{ message: string }>('activity:log', payload => { logged.push(payload.message) })
    const { DecorStage } = await import('../../stage/decor-stage.js')
    vi.spyOn(DecorStage, 'create').mockImplementation(async (setup, _host, artifacts) => {
      // The stage makes the room card as it stands; a scene that lends a
      // look lends the room's own.
      const card = artifacts.find(artifact => artifact.name === SETTING_WORD)
      card?.make((lends ? { scene: { look: lookWith(setup.setting.look) } } : {}) as DecorContext)
      return {
        ok: true,
        stage: { spotOf: () => ({ x: 120, y: 300, width: 64 }), dispose: () => undefined, count: 2 } as unknown as InstanceType<typeof DecorStage>,
      }
    })
  })

  afterEach(() => {
    for (const host of hosts) host.remove()
    document.body.replaceChildren()
    Reflect.deleteProperty(window, 'ioc')
    vi.restoreAllMocks()
  })

  it('a journal that keeps a registered room is staged in it, on its own ground, lit by its own rig; one that keeps none in the daylight desk', async () => {
    const { settingChoice } = await import('./setting-choice.js')
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    await settingChoice.keep(['a'], 'evening-lounge')

    // a: the lounge. The frame was painted in the daylight look before the
    // journal was read; the stage repaints it in the lounge's.
    const host = await frame(LOOK)
    const artifacts = cast()
    expect((await sceneSetting.stage(host, artifacts)).ok).toBe(true)
    const [setup, onto, standing] = (await made())[0]!
    expect(onto).toBe(host)
    expect(setup.setting.name).toBe('evening-lounge')
    // The lounge's own rig (W1-20.3), brought only now that it is staged.
    expect(setup.rig).toBe((await import('../evening-lounge/rig.js')).eveningLoungeRig)
    expect(setup.framing).toBe('room')
    // The lounge sets out every role: every anchor is a place.
    expect(Object.keys(setup.setting.anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    const evening = lookWith(EVENING_LOOK)
    expect(host.style.backgroundColor).toBe(rgbOf(evening.ground))
    const { chromeSheet } = await import('../../scene/chrome/chrome-sheet.js')
    expect(host.querySelector('style[data-journal-sheet="chrome"]')?.textContent).toBe(chromeSheet(evening))
    expect(sceneSetting.name).toBe('evening-lounge')
    expect(sceneSetting.look()).toEqual(evening)
    expect(await sceneSetting.chosen(['a'])).toBe('evening-lounge')
    // The room card is handed the room it stands in; nothing else is changed.
    expect(standing[0]).toBe(artifacts[0])
    expect(vi.mocked(artifacts[1]!.make)).toHaveBeenCalledWith({}, expect.objectContaining({ room: 'evening-lounge' }))

    // b: the daylight desk, in jwize's composition (D-1, D-27).
    standingAt = ['b']
    const other = await frame(LOOK)
    await sceneSetting.stage(other, cast())
    const [desk] = (await made())[1]!
    expect(desk.setting.name).toBe('daylight-desk')
    // jwize's composition keeps a place for every role (W3-R10).
    expect(Object.keys(desk.setting.anchors).sort()).toEqual(['beside-header', 'frame', 'header', 'press', 'prop', 'seal', 'shelf', 'stack', 'surface', 'tool'])
    expect(desk.framing).toBe('room')
    expect(other.style.backgroundColor).toBe(rgbOf(LOOK.ground))
    expect(sceneSetting.look()).toEqual(LOOK)
    expect(await sceneSetting.chosen(['b'])).toBe('daylight-desk')
  }, 30_000)

  it('a room is found only in the registry: a word it holds no room for, the lounge\'s included, stands the journal in the daylight desk', async () => {
    const bare = new DecorRegistry()
    bare.addSetting(daylightDesk)
    ioc.services.set(DECOR_REGISTRY_KEY, bare)
    const { settingChoice } = await import('./setting-choice.js')
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    for (const word of ['a-room-nobody-made', 'evening-lounge']) {
      await settingChoice.keep(['a'], word)
      expect(await sceneSetting.chosen(['a'])).toBe('daylight-desk')
      await sceneSetting.stage(await frame(LOOK), cast())
      expect((await made()).at(-1)![0].setting.name).toBe('daylight-desk')
    }
    // Nothing of the lounge's was brought to stage the desk.
    const rooms = readFileSync(join(here, 'setting-rooms.ts'), 'utf8')
    expect(rooms).not.toMatch(/^import\s[^'"]*['"][^'"]*evening-lounge/m)
  }, 30_000)

  it('the room card\'s press brings the rooms out in the picker panel; choosing one keeps it on the tile, tells the scene, and the scene stages it with the entry untouched', async () => {
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    lends = true
    standingAt = ['b']
    const page = hive.sigAt(['b', 'scroll'])
    const host = await frame(LOOK)
    const told = vi.fn()
    sceneSetting.watch(told)
    await sceneSetting.stage(host, cast())

    const panel = await press(host)
    expect(panel.getAttribute('role')).toBe('dialog')
    // Two rooms, one chosen, are all in sight: the blank card that searches is put away.
    expect(panel.hasAttribute('data-in-sight')).toBe(true)
    expect(host.querySelector('style[data-journal-sheet="setting-pick"]')?.textContent).toContain('[data-in-sight] .hc-journal-picker-write{display:none}')
    const cards = [...panel.querySelectorAll<HTMLButtonElement>(`.${SETTING_CHOOSER_CLASS}-room`)]
    expect(dealt(panel)).toEqual(['daylight-desk', 'evening-lounge'])
    // The room it stands in comes up chosen; each card's window is its room's picture.
    expect(cards.map(card => card.classList.contains('chosen'))).toEqual([true, false])
    const day = roomColours(LOOK), evening = roomColours(lookWith(EVENING_LOOK))
    for (const colour of ROOM_CARD_COLOURS) {
      expect(cards[0]!.style.getPropertyValue(roomCardProperty(colour))).toBe(day[colour])
      expect(cards[1]!.style.getPropertyValue(roomCardProperty(colour))).toBe(evening[colour])
    }

    cards[1]!.click()
    await vi.waitFor(() => { if (!told.mock.calls.length) throw new Error('the scene was not told yet') })
    expect(host.querySelector(`.${SETTING_CHOOSER_CLASS}`)).toBeNull()
    expect(await hive.documentAt(['b', SETTING_WORD])).toMatchObject({ artifact: SETTING_WORD, props: { room: 'evening-lounge' } })
    expect(logged.at(-1)).toBe('The journal now stands in: Evening lounge')

    // The scene, told, asks again and stands in the new room.
    expect(await sceneSetting.chosen(['b'])).toBe('evening-lounge')
    expect(sceneSetting.look()).toEqual(lookWith(EVENING_LOOK))
    const again = await frame(sceneSetting.look())
    await sceneSetting.stage(again, cast())
    expect((await made()).at(-1)![0].setting.name).toBe('evening-lounge')
    // The entry is on its own tile, and nothing touched it.
    expect(hive.sigAt(['b', 'scroll'])).toBe(page)
    expect(hive.commits).toEqual(['/b/setting'])
  }, 30_000)

  it('while nothing makes the scene again on a choice, only the room it stands in is dealt: nothing is kept that would not be seen, and nothing is said', async () => {
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    lends = true
    standingAt = ['b']
    const host = await frame(LOOK)
    await sceneSetting.stage(host, cast())
    const panel = await press(host)
    expect(dealt(panel)).toEqual(['daylight-desk'])
    panel.querySelector<HTMLButtonElement>(`.${SETTING_CHOOSER_CLASS}-room`)!.click()
    await settle()
    expect(hive.commits).toEqual([])
    expect(logged).toEqual([])
    // Once the scene watches, the others are dealt.
    const stop = sceneSetting.watch(() => undefined)
    expect(dealt(await press(host))).toEqual(['daylight-desk', 'evening-lounge'])
    stop()
  }, 30_000)

  it('a room in another look is dealt only where the scene lends each artifact its room\'s look; one in the base look is dealt in any scene', async () => {
    registry.addSetting(study)
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    standingAt = ['b']
    const host = await frame(LOOK)
    sceneSetting.watch(() => undefined)
    await sceneSetting.stage(host, cast())
    // No look lent (W1-20.11 open): the lounge would be painted in daylight ink.
    expect(dealt(await press(host))).toEqual(['daylight-desk', 'study'])
  }, 30_000)

  it('two presses while the rooms are coming bring one chooser', async () => {
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    lends = true
    const host = await frame(LOOK)
    sceneSetting.watch(() => undefined)
    await sceneSetting.stage(host, cast())
    EffectBus.emitTransient(SETTING_CHOOSE, { word: SETTING_WORD })
    EffectBus.emitTransient(SETTING_CHOOSE, { word: SETTING_WORD })
    await vi.waitFor(() => { if (!host.querySelector(`.${SETTING_CHOOSER_CLASS}`)) throw new Error('the chooser is not up yet') })
    await settle()
    expect(host.querySelectorAll(`.${SETTING_CHOOSER_CLASS}`)).toHaveLength(1)
    // And one Escape puts it away: nothing is left behind holding the key.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(host.querySelector(`.${SETTING_CHOOSER_CLASS}`)).toBeNull()
  }, 30_000)

  it('Escape puts the rooms away before it steps out of the scene', async () => {
    const { sceneSetting } = await import('../../scene/seams/setting.js')
    const host = await frame(LOOK)
    await sceneSetting.stage(host, cast())
    await press(host)
    const heardBeyond = vi.fn()
    window.addEventListener('keydown', heardBeyond)
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    window.dispatchEvent(escape)
    window.removeEventListener('keydown', heardBeyond)
    expect(host.querySelector(`.${SETTING_CHOOSER_CLASS}`)).toBeNull()
    expect(escape.defaultPrevented).toBe(true)
    expect(heardBeyond).not.toHaveBeenCalled()
    // Nothing was chosen, so nothing was kept.
    expect(hive.commits).toEqual([])
  }, 30_000)
})

// ── the picture ───────────────────────────────────────────────────────

/** A brush that writes down what is written and laid, measuring each letter 7 px. */
function fakeBrush() {
  const written: { text: string; font: string; fill: string }[] = []
  const laid: Uint8ClampedArray[] = []
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', direction: '', letterSpacing: '',
    save(): void {}, restore(): void {},
    measureText: (text: string) => ({ width: [...text].length * 7 }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (image: { data: Uint8ClampedArray }) => { laid.push(Uint8ClampedArray.from(image.data)) },
    fillText(text: string): void { written.push({ text, font: ctx.font, fill: ctx.fillStyle }) },
  }
  return { ctx, written, laid }
}

describe('a room\'s one picture', () => {
  const rgb = (bytes: Uint8Array, width: number, x: number, y: number): number => {
    const i = (y * width + x) * 4
    return (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!
  }
  const lum = (n: number): number => ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)

  it('shows a room you can read at a thumbnail: the lamp with its shade, a desk a clear step darker than the wall, a sheet on it, corners fallen', () => {
    const W = 120, H = 80
    for (const room of [LOOK, lookWith(EVENING_LOOK)]) {
      const bytes = paintRoomWindow(W, H, room)
      const c = roomColours(room)
      const p = ROOM_PICTURE
      const at = (u: number, v: number): number => rgb(bytes, W, Math.floor(u * W), Math.floor(v * H))
      expect(at(p.lamp.x, (p.lamp.top + p.lamp.rim) / 2)).toBe(toNumber(c.shade))
      expect(at((p.sheet.left + p.sheet.right) / 2, (p.sheet.top + p.sheet.bottom) / 2)).toBe(toNumber(c.sheet))
      expect(at(0.95, 0.85)).toBe(toNumber(c.desk))
      expect(lum(at(0.02, 0.03))).toBeLessThan(lum(at(p.pool.x, p.pool.y)))
    }
    // In the day the desk is a clear step under the wall, and the sheet a clear step over the desk.
    const day = roomColours(LOOK)
    expect(lum(toNumber(day.desk))).toBeLessThan(lum(toNumber(day.ground)) - 120)
    expect(lum(toNumber(day.sheet))).toBeGreaterThan(lum(toNumber(day.desk)) + 120)
    // A dark room is dark, and its sheet is still paper.
    const night = roomColours(lookWith(EVENING_LOOK))
    expect(lum(toNumber(night.ground))).toBeLessThan(lum(toNumber(day.ground)) / 4)
    expect(lum(toNumber(night.sheet))).toBeGreaterThan(lum(toNumber(night.desk)) * 3)
  })

  it('lays the room card\'s window in the room it shows and its mount, cut edge and rule in the room it stands in', () => {
    const [W, H] = CARD_PIXELS.high
    const evening = lookWith(EVENING_LOOK)
    const bytes = paintRoomCard(W, H, evening, LOOK)
    const { pane, caption } = cardLayout(W, H)
    expect(rgb(bytes, W, 0, H / 2)).toBe(toNumber(deepen(LOOK.plate, 0.22, LOOK)))
    expect(rgb(bytes, W, Math.round(W * (CARD_FACE.mount / 2 + CARD_FACE.bevel / 2)), H / 2)).toBe(toNumber(LOOK.plate))
    expect(rgb(bytes, W, pane.x - 1, H / 2)).toBe(toNumber(LOOK.gilt))
    expect(rgb(bytes, W, W / 2, caption.y + caption.h / 2)).toBe(toNumber(LOOK.plate))
    // The window holds the room's own picture, as the chooser shows it.
    const alone = paintRoomWindow(pane.w, pane.h, evening)
    expect(rgb(bytes, W, pane.x + 3, pane.y + 3)).toBe(rgb(alone, pane.w, 3, 3))
    expect(rgb(bytes, W, pane.x + pane.w - 4, pane.y + pane.h - 4)).toBe(rgb(alone, pane.w, pane.w - 4, pane.h - 4))
    // The caption's foot is deeper than the mount at the sides.
    expect(caption.h).toBeGreaterThan(pane.x * 2)
  })
})

// ── the room card ─────────────────────────────────────────────────────

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
class Node3D {
  label = ''
  eventMode = 'auto'
  visible = true
  parent: Node3D | null = null
  readonly children: Node3D[] = []
  readonly position = new Point3()
  readonly rotation = new Point3()
  readonly scale = new Point3().set(1, 1, 1)
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { return this.addChildAt(child, this.children.length) }
  addChildAt(child: Node3D, at: number): Node3D {
    child.removeFromParent()
    child.parent = this
    this.children.splice(at, 0, child)
    return child
  }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
class Geometry3D { destroy(): void {} }
class PlaneGeometry extends Geometry3D { readonly triangles = 2; constructor(readonly options: Record<string, unknown> = {}) { super() } }
class CubeGeometry extends Geometry3D { readonly triangles = 12; constructor(readonly options: Record<string, unknown> = {}) { super() } }
class Made {
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
  }
  destroy(): void {}
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D; eventMode?: string }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
    this.eventMode = options.eventMode ?? 'auto'
  }
}
class BufferImageSource {
  updated = 0
  constructor(readonly options: { width: number; height: number; resource: Uint8Array }) {}
  update(): void { this.updated++ }
}
class CanvasSource {
  updated = 0
  constructor(readonly options: { resource: HTMLCanvasElement }) {}
  update(): void { this.updated++ }
}
class Texture {
  readonly source: BufferImageSource | CanvasSource
  constructor(options: { source: BufferImageSource | CanvasSource }) { this.source = options.source }
  destroy(): void {}
}
class Matrix {
  a = 1; d = 1
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, CubeGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

const meshesOf = (node: Node3D): Mesh3D[] =>
  node.children.flatMap(child => [...(child instanceof Mesh3D ? [child] : []), ...meshesOf(child)])

/** What rises and sinks: the card itself, its stock and its face. */
const bodyOf = (card: { readonly node: unknown }): Node3D =>
  (card.node as Node3D).children.find(child => child.children.some(c => c instanceof Mesh3D && c.geometry instanceof CubeGeometry))!

/** The card's face: its picture's source. */
const faceOf = (card: { readonly node: unknown }): BufferImageSource | CanvasSource => {
  const face = meshesOf(card.node as unknown as Node3D).find(mesh => mesh.material.options['label'] === 'journal:setting:face')!
  return (face.material.options['baseColorTexture'] as Texture).source
}

/** Every picture a mesh of the card is drawn with, in bytes with its smaller copies. */
const textureBytesOf = (card: { readonly node: unknown }): number => meshesOf(card.node as unknown as Node3D)
  .flatMap(mesh => Object.values(mesh.material.options).filter((value): value is Texture => value instanceof Texture))
  .reduce((sum, texture) => {
    const source = texture.source.options as { width?: number; height?: number; resource?: { width: number; height: number } }
    const w = source.width ?? source.resource?.width ?? 0, h = source.height ?? source.resource?.height ?? 0
    return sum + w * h * 4 * (4 / 3)
  }, 0)

describe('the room card', () => {
  beforeEach(() => {
    EffectBus.clear()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
    vi.restoreAllMocks()
  })

  it('keeps the contract, made with a lent library, within the budgets', () => {
    expect(conformDecor(settingPickDecor, settingPickFixtures)).toEqual([])
    expect(conformDecor(settingPickDecor, settingPickFixtures, { context: lent })).toEqual([])
    const card = makeRoomCard(lent)
    const meshes = meshesOf(card.node as unknown as Node3D)
    const triangles = meshes.reduce((sum, mesh) => sum + ((mesh.geometry as { triangles?: number }).triangles ?? 0), 0)
    expect(triangles).toBeGreaterThan(0)
    expect(triangles).toBeLessThan(TRIANGLE_BUDGET)
    expect(textureBytesOf(card)).toBeGreaterThan(0)
    expect(textureBytesOf(card)).toBeLessThan(TEXTURE_BUDGET)
    card.dispose()
  })

  it('its stock is the kit\'s paper, cut edge and all, not a flat slab', () => {
    const card = makeRoomCard(lent)
    const stock = meshesOf(card.node as unknown as Node3D).find(mesh => mesh.geometry instanceof CubeGeometry)!
    expect(stock.material.label).toMatch(/^journal:paper:edge:/)
    card.dispose()
  })

  it('writes the room\'s name on its foot, in the participant\'s language, in the stock\'s loud ink, and shows the picture under it', () => {
    const brush = fakeBrush()
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(((kind: string) => (kind === '2d' ? brush.ctx : null)) as never)
    const ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    const registry = new DecorRegistry()
    registry.addSetting(daylightDesk)
    registry.addSetting(eveningLounge)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    const said = { 'journal.setting.daylight-desk': 'Scrivania alla luce del giorno', 'journal.setting.evening-lounge': 'Salotto serale' } as Record<string, string>
    const scene = { look: LOOK, tier: 'high', calm: false, t: (key: string) => said[key] ?? key } as unknown as DecorContext['scene']

    const card = makeRoomCard({ ...lent, scene }, { room: 'daylight-desk' })
    expect(card.caption).toBe('Scrivania alla luce del giorno')
    expect(brush.written.map(one => one.text).join(' ')).toBe('Scrivania alla luce del giorno')
    // Broken into lines no wider than the caption, whole words, in small capitals.
    expect(brush.written.length).toBeLessThanOrEqual(2)
    for (const one of brush.written) {
      expect(one.font).toMatch(/^small-caps /)
      expect(one.fill).toBe(LOOK.inkLoud)
    }
    // The picture laid under the caption is the card's own face.
    const [W, H] = CARD_PIXELS.high
    expect(brush.laid[0]).toEqual(Uint8ClampedArray.from(paintRoomCard(W, H, LOOK, LOOK)))
    expect(faceOf(card)).toBeInstanceOf(CanvasSource)

    // Shown another room, it writes that room's name and says so to the texture.
    card.set?.({ room: 'evening-lounge' })
    expect(card.caption).toBe('Salotto serale')
    expect((faceOf(card) as CanvasSource).updated).toBe(1)
    card.dispose()
  })

  it('a press, and its act, ask for the chooser and nothing of the frame', () => {
    const asked = vi.fn()
    EffectBus.on(SETTING_CHOOSE, asked)
    const card = makeRoomCard(lent)
    const part = meshesOf(card.node as unknown as Node3D)[0]!
    expect(card.tap?.(part as never)).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(1)
    expect(card.acts?.map(act => act.key)).toEqual([SETTING_KEYS.choose])
    expect(card.acts?.[0]?.run()).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(2)
    card.dispose()
    // Let go, it asks nothing.
    card.tap?.(part as never)
    expect(asked).toHaveBeenCalledTimes(2)
  })

  it('rises toward the hand and lies down again; with less motion it moves at once', () => {
    const card = makeRoomCard(lent)
    const body = bodyOf(card)
    card.hovered(true)
    card.update(1, 1)
    expect(card.hand).toBe('hover')
    expect(body.position.z).toBeGreaterThan(0)
    expect(body.scale.x).toBeGreaterThan(1)
    card.hovered(false)
    card.update(1, 2)
    expect(body.position.z).toBeCloseTo(0, 3)
    card.dispose()

    const calm = makeRoomCard({ ...lent, scene: { calm: true, look: LOOK, tier: 'low', t: (key: string) => key } as unknown as DecorContext['scene'] })
    const still = bodyOf(calm)
    calm.hovered(true)
    expect(still.position.z).toBeGreaterThan(0)
    calm.dispose()
  })

  it('shows the room it is handed, and another without being made again; a room the registry does not hold is shown as the daylight desk', () => {
    const ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    const registry = new DecorRegistry()
    registry.addSetting(eveningLounge)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    const card = makeRoomCard(lent, { room: 'daylight-desk' })
    const source = faceOf(card) as BufferImageSource
    const before = Uint8Array.from(source.options.resource)
    const [W, H] = CARD_PIXELS.high
    expect(before).toEqual(paintRoomCard(W, H, LOOK, LOOK))
    card.set?.({ room: 'evening-lounge' })
    expect(card.room).toBe('evening-lounge')
    expect(source.updated).toBe(1)
    expect(Uint8Array.from(source.options.resource)).toEqual(paintRoomCard(W, H, lookWith(EVENING_LOOK), LOOK))
    card.set?.({ room: 'a-room-nobody-made' })
    expect(Uint8Array.from(source.options.resource)).toEqual(before)
    card.dispose()
  })
})

// ── the chooser's window ──────────────────────────────────────────────

describe('the chooser\'s cards', () => {
  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
  })

  it('carry the room card\'s own picture where the page can lay one, and the same colours drawn by the sheet where it cannot', () => {
    const brush = fakeBrush()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) => (kind === '2d' ? brush.ctx : null)) as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,ROOM')
    const host = document.createElement('div')
    document.body.appendChild(host)
    const rooms = [
      { name: 'daylight-desk', label: 'Daylight desk', look: LOOK },
      { name: 'evening-lounge', label: 'Evening lounge', look: lookWith(EVENING_LOOK) },
    ]
    const panel = openSettingChooser({ host, rooms, current: 'daylight-desk', chose: () => undefined, away: () => undefined })
    const cards = [...host.querySelectorAll<HTMLElement>(`.${SETTING_CHOOSER_CLASS}-room`)]
    expect(cards).toHaveLength(2)
    for (const card of cards) expect(card.style.getPropertyValue(ROOM_PICTURE_PROPERTY)).toBe('url("data:image/png;base64,ROOM")')
    const { width, height } = ROOM_WINDOW_PIXELS
    expect(brush.laid[0]).toEqual(Uint8ClampedArray.from(paintRoomWindow(width, height, LOOK)))
    expect(brush.laid[1]).toEqual(Uint8ClampedArray.from(paintRoomWindow(width, height, lookWith(EVENING_LOOK))))
    // The sheet draws the same room under it: the picture first, then the
    // sheet on its desk, the desk and the pooled ground, from the room's colours.
    const sheet = host.querySelector('style[data-journal-sheet="setting-pick"]')!.textContent ?? ''
    expect(sheet).toContain(`background-image:var(${ROOM_PICTURE_PROPERTY},none),`)
    for (const colour of ['sheet', 'desk', 'corner'] as const) expect(sheet).toContain(`var(${roomCardProperty(colour)})`)
    panel.close()

    // A page that cannot turn numbers into a picture lays none.
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    expect(roomPictureUrl(LOOK)).toBeNull()
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the chooser\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('offers nothing while there is one room; offers the word as a prop the moment a second room comes, and brings the card only when asked', async () => {
    await import('./pick.drone.js')
    const registry = new DecorRegistry()
    registry.addSetting(daylightDesk)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    await settle()
    expect(registry.names()).toEqual([])
    expect(ioc.get('@revolucionstyle.com/SettingPickDrone')).toBeDefined()

    registry.addSetting(study)
    expect(registry.names()).toEqual([SETTING_WORD])
    expect(registry.roleOf(SETTING_WORD)).toBe('prop')
    expect(registry.named(SETTING_WORD)).toBeUndefined()
    const [card] = await registry.load([SETTING_WORD])
    expect(card?.name).toBe(SETTING_WORD)
    expect(decorRole(card!)).toBe('prop')
    // Offered once, however many rooms come after.
    registry.addSetting({ ...study, name: 'library' })
    expect(registry.names()).toEqual([SETTING_WORD])
  }, 30_000)

  it('holds the evening lounge back (W1-20.11): it adds no room of its own', async () => {
    await import('./pick.drone.js')
    const registry = new DecorRegistry()
    registry.addSetting(daylightDesk)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    await settle()
    expect(registry.settings()).toEqual(['daylight-desk'])
    const bee = readFileSync(join(here, 'pick.drone.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(bee).not.toMatch(/addSetting/)
  }, 30_000)

  it('brings none of the chooser\'s code when it loads', () => {
    const bee = readFileSync(join(here, 'pick.drone.ts'), 'utf8')
    const statics = [...bee.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map(match => match[1])
    expect(statics.filter(path => path!.startsWith('./'))).toEqual(['./setting-word.js'])
    expect(bee).toMatch(/import\('\.\/setting-pick-decor\.js'\)/)
  })
})

// ── words and colours ─────────────────────────────────────────────────

describe('its words and its colours', () => {
  it('says everything under journal. in all fourteen languages, translated', () => {
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    const english = FRAGMENT['en']!
    for (const key of Object.values(SETTING_KEYS)) expect(english[key], key).toBeTruthy()
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(english)) expect(words[key], `${locale} ${key}`).not.toBe(english[key])
    }
  })

  it('writes no colour of its own: every colour is a look\'s', () => {
    const files = [
      ...readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(here, name)),
      join(here, '..', '..', 'scene', 'seams', 'setting.ts'),
    ]
    for (const file of files) {
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      expect(code, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\btransparent\b/)
    }
  })
})
