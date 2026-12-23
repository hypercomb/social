// revolucionstyle.com/decor/settings/evening-lounge/evening-lounge.spec.ts
//
// THE EVENING LOUNGE AS A FULL SETTING (W1-20). It conforms through its
// fixtures (CT1 `conformSetting`); it has an anchor for every role and the
// shelf and none overlaps another; its mood is the old room's, number for
// number; every colour it lights with is the evening look's; its name is said
// through the journal's words in every locale; and a registry keeps it
// whole, while nothing here registers it (no setting starts with the hive).

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DECOR_ANCHORS, DECOR_SHELF, DecorRegistry, conformSetting, type DecorAnchor } from '../../kit/decor.js'
import { EVENING_LOOK, lookWith, toNumber, type LookToken } from '../../look/journal-look.js'
import { WORLD_PER_METRE, anchorPoint, pageLens } from '../../stage/stage-room.js'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import { eveningLoungeFixtures } from './evening-lounge.fixtures.js'
import { EVENING_LOUNGE_LABEL_KEY, eveningLounge, eveningLoungeRig } from './rig.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

/** The source files of this directory, specs left out. */
const sourcesHere = (): string[] => readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(here, name))
/** Code with its comments taken out. */
const code = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

describe('the evening lounge, as a setting', () => {
  it('conforms through its fixtures (CT1)', () => {
    expect(conformSetting(eveningLounge, eveningLoungeFixtures)).toEqual([])
    expect(eveningLoungeFixtures.map(fixture => fixture.name)).toEqual(['today', 'composed', 'set-out', 'empty'])
  })

  it('has an anchor for every role of CT1 and the shelf, and no other', () => {
    expect(Object.keys(eveningLounge.anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    expect(eveningLounge.anchors[DECOR_SHELF].step).toBeDefined()
  })

  it('keeps the old room\'s mood, number for number: its lamps, its air, its exposure, nothing it draws', () => {
    // The values the stage's own code held until 2026-12-09 (git show
    // 3b67b206f:…/settings/evening-lounge/rig.ts): the archived "before"
    // stills were lit by exactly these.
    expect(eveningLounge.light).toEqual({
      key: { color: 'lightKey', intensity: 3.1, from: { x: -0.0625, y: 0.109375, z: 0.125 } },
      rim: { color: 'lightRim', intensity: 1.5, from: { x: 0.078125, y: 0.046875, z: -0.125 } },
      air: { sky: 'lightSky', ground: 'lightBounce', intensity: 0.42 },
    })
    expect(eveningLounge.exposure).toBe(1.15)
    expect(eveningLounge.ground).toEqual({ color: 'ground' })
    expect(eveningLounge.make).toBeUndefined()
    expect(eveningLounge.traits).toEqual([])
  })

  it('lights with the evening look\'s values and no others', () => {
    expect(eveningLounge.look).toBe(EVENING_LOOK)
    const look = lookWith(eveningLounge.look)
    const light = eveningLounge.light
    const named: LookToken[] = [light.key.color, light.rim!.color, light.air!.sky, light.air!.ground, eveningLounge.ground.color]
    for (const token of named) {
      expect(Object.hasOwn(EVENING_LOOK, token), token).toBe(true)
      expect(look[token], token).toBe((EVENING_LOOK as Record<string, string>)[token])
    }
  })

  it('stands the page\'s five where today\'s page stands them', () => {
    const { header, surface, seal, shelf } = eveningLounge.anchors
    const beside = eveningLounge.anchors['beside-header']
    expect(header).toEqual({ at: { x: 0, y: 0.153, z: 0 }, room: { x: 0.32, y: 0.045 } })
    // The cigar's room is as wide as it was and no taller than a cigar lying
    // down needs, so it keeps clear of the sheet's top corner.
    expect(beside).toEqual({ at: { x: -0.232, y: 0.157, z: 0 }, room: { x: 0.108, y: 0.06 } })
    expect(surface).toEqual({ at: { x: -0.061, y: -0.046, z: 0 }, room: { x: 0.31, y: 0.325 } })
    expect(seal).toEqual({ at: { x: 0.126, y: 0.0955, z: 0 }, room: { x: 0.029, y: 0.029 }, step: { x: 0, y: -0.0405, z: 0 } })
    expect(shelf).toEqual({ at: { x: 0.168, y: 0.0955, z: 0 }, room: { x: 0.029, y: 0.029 }, step: { x: 0, y: -0.0405, z: 0 } })
    // The header is centred, and the cigar stands on its left.
    expect(header.at.x).toBe(0)
    expect(beside.at.x + beside.room.x / 2).toBeLessThan(header.at.x - header.room.x / 2)
  })

  it('gives the photo frame a photo frame\'s room, standing among the rest, as the daylight desk does', () => {
    // CT1's `frame` is a place a thing stands (the roster's photo frame),
    // and a thing is drawn as large as its anchor's room: a room the size of
    // the lounge would draw a picture the size of a wall.
    const frame = eveningLounge.anchors.frame
    expect(frame).toEqual({ at: { x: 0.235, y: -0.17, z: 0 }, room: { x: 0.07, y: 0.085 } })
    expect(frame.room.x).toBeLessThanOrEqual(0.1)
    expect(frame.room.y).toBeLessThanOrEqual(0.1)
    expect(frame.step).toBeUndefined()
  })

  it('sets every thing out in room of its own on the page: no anchor\'s place lies over another\'s, at the most each fixture stands', () => {
    // The most a fixture stands at each anchor (at least one).
    const most = new Map<string, number>()
    for (const fixture of eveningLoungeFixtures) {
      for (const [name, count] of Object.entries(fixture.standing)) most.set(name, Math.max(most.get(name) ?? 1, count ?? 0))
    }
    const boxes: { anchor: string; index: number; left: number; right: number; bottom: number; top: number }[] = []
    for (const [name, anchor] of Object.entries(eveningLounge.anchors) as [string, DecorAnchor][]) {
      const count = anchor.step ? most.get(name) ?? 1 : 1
      for (let index = 0; index < count; index++) {
        const at = anchorPoint(anchor, index)
        boxes.push({ anchor: name, index, left: at.x - anchor.room.x / 2, right: at.x + anchor.room.x / 2, bottom: at.y - anchor.room.y / 2, top: at.y + anchor.room.y / 2 })
      }
    }
    // No place lies over another's, the frame's included: the frame is a
    // thing standing in the room (CT1), never its backdrop.
    const over: string[] = []
    for (const a of boxes) {
      for (const b of boxes) {
        if (a.anchor >= b.anchor) continue
        if (a.left < b.right && b.left < a.right && a.bottom < b.top && b.bottom < a.top) over.push(`${a.anchor}#${a.index} over ${b.anchor}#${b.index}`)
      }
    }
    expect(over).toEqual([])

    // And all of it is on a 1440 by 900 page read straight on.
    const metresPerPixel = pageLens(900).unit / WORLD_PER_METRE
    const half = { x: (1440 / 2) * metresPerPixel, y: (900 / 2) * metresPerPixel }
    for (const box of boxes) {
      expect(box.left, `${box.anchor}#${box.index}`).toBeGreaterThan(-half.x)
      expect(box.right, `${box.anchor}#${box.index}`).toBeLessThan(half.x)
      expect(box.bottom, `${box.anchor}#${box.index}`).toBeGreaterThan(-half.y)
      expect(box.top, `${box.anchor}#${box.index}`).toBeLessThan(half.y)
    }
  })

  it('is called by a word, and said through the journal\'s words in every locale the shell ships', () => {
    expect(eveningLounge.name).toBe('evening-lounge')
    expect(eveningLounge.labelKey).toBe(EVENING_LOUNGE_LABEL_KEY)
    expect(eveningLounge.label).toBe(FRAGMENT['en']?.[EVENING_LOUNGE_LABEL_KEY])
    expect(Object.keys(FRAGMENT['en'] ?? {})).toEqual([EVENING_LOUNGE_LABEL_KEY])
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    // Translated, not copied: only English says it in English.
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale !== 'en') expect(words[EVENING_LOUNGE_LABEL_KEY], locale).not.toBe(FRAGMENT['en']?.[EVENING_LOUNGE_LABEL_KEY])
    }
  })

  it('holds no colour of its own in any of its files', () => {
    // The look's own test for a colour literal (look/journal-look.spec.ts).
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    for (const path of sourcesHere()) expect(code(path).match(COLOUR)?.[0], path).toBeUndefined()
  })
})

describe('the evening lounge\'s rig', () => {
  /** The 3D library, as far as the rig asks of it. */
  function lib() {
    const views: { options: Record<string, unknown>; root: object }[] = []
    const lamps: { options: Record<string, unknown>; at: number[]; looked: unknown }[] = []
    class View3D { root = {}; constructor(public options: Record<string, unknown>) { views.push(this) } }
    class DirectionalLight {
      at: number[] = []
      looked: unknown
      position = { set: (x: number, y: number, z: number) => { this.at = [x, y, z] } }
      constructor(public options: Record<string, unknown>) { lamps.push(this) }
      lookAt(point: unknown): void { this.looked = point }
    }
    return { views, lamps, lib: { View3D, DirectionalLight } as never }
  }

  it('develops the room as it always was, with the air in the evening look\'s colours', () => {
    const world = lib()
    const look = lookWith(eveningLounge.look)
    expect(eveningLoungeRig.canvas({ lib: world.lib, setting: eveningLounge, look })).toEqual({ backgroundAlpha: 0 })
    eveningLoungeRig.view({ lib: world.lib, setting: eveningLounge, look })
    expect(world.views[0]?.options).toEqual({
      autoResize: true,
      toneMapping: 'aces',
      exposure: 1.15,
      environment: { skyColor: toNumber(EVENING_LOOK.lightSky), groundColor: toNumber(EVENING_LOOK.lightBounce), intensity: 0.42 },
    })
  })

  it('hangs the warm key and the cool rim where they always hung, looking at the middle', () => {
    const world = lib()
    const look = lookWith(eveningLounge.look)
    const lit = { lib: world.lib, setting: eveningLounge, look }
    const view = eveningLoungeRig.view(lit)
    eveningLoungeRig.lamps(lit, view)
    expect(world.lamps.map(lamp => [lamp.options['color'], lamp.options['intensity'], lamp.options['castShadow']])).toEqual([
      [toNumber(EVENING_LOOK.lightKey), 3.1, false],
      [toNumber(EVENING_LOOK.lightRim), 1.5, false],
    ])
    // The points the lamps have always hung at, in the world's own unit.
    expect(world.lamps.map(lamp => lamp.at)).toEqual([[-8, 14, 16], [10, 6, -16]])
    for (const lamp of world.lamps) {
      expect(lamp.options['parent']).toBe(view.root)
      expect(lamp.looked).toEqual({ x: 0, y: 0, z: 0 })
    }
  })
})

describe('the evening lounge in a registry', () => {
  it('is a setting a registry keeps under its word, whole', () => {
    const registry = new DecorRegistry()
    registry.addSetting(eveningLounge)
    expect(registry.settings()).toEqual(['evening-lounge'])
    expect(registry.setting('evening-lounge')).toBe(eveningLounge)
    expect(registry.names()).toEqual([])
  })

  it('registers nothing itself: no setting is started with the hive (the startup barrel holds none)', () => {
    expect(readdirSync(here).filter(name => name.endsWith('.drone.ts'))).toEqual([])
    for (const path of sourcesHere()) {
      expect(code(path), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(|addSetting\s*\(/)
    }
  })
})
