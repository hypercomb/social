// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.spec.ts
//
// THE DAYLIGHT DESK (W1-19). It conforms in both arrangements (CT1
// `conformSetting`), with and without a library to draw its box with, and
// fitted to any number waiting; its light is a window from the upper left, a
// warm fill, a faint rim, each a colour of the look by name; the composition
// is jwize's (D-27): the header in the middle of the picture, the cigar on
// its left on the line of its words, the sheet below, the pen beside the box
// at the foot of the page, everything else waiting in the box; the full desk
// sets every role out in room of its own, off a grid; the box holds the eight
// seals at full size and any number fitted, every one inside it; the pen, the
// cigar and a seal are drawn at their own size; the box is drawn where the
// shelf is, closed at its corners, and lets go of everything it made. The 3D
// library is stood in for by a few small classes that keep what they were
// made with; the stills (.tmp/W1-19/) show it drawn.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_ANCHORS, DECOR_REGISTRY_KEY, DECOR_ROLES, DECOR_SHELF, DecorRegistry, conformSetting,
  type DecorAnchor, type DecorContext, type DecorRole,
} from '../../kit/decor.js'
import { KEY_FROM, LOOK, lookWith, toNumber, type LookToken } from '../../look/journal-look.js'
import { SHADOW_STRONGEST, contactShadowLayers, lightRig } from '../../look/light.js'
import { WORLD_PER_METRE, anchorPoint, anchorWidth, onSurface, roomLens, stageStandings, type StageArrival, type StageBox } from '../../stage/stage-room.js'
import { penRoom } from '../../artifacts/pen/pen-shape.js'
import { CIGAR_DEFAULT_VITOLA, cigarExtent, cigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  DAYLIGHT_DESK_FRAMING, DAYLIGHT_DESK_LABEL_KEY, DAYLIGHT_DESK_NAME, DESK_ARRANGEMENTS, DESK_ARRANGEMENT_DEFAULT, DESK_ARRANGEMENT_NAMES,
  DESK_BOX, DESK_SHELF_HOLDS, SHELF_ROOM,
  daylightDesk, daylightDeskArranged, daylightDeskReady, deskStandings, deskWaiting, readyDaylightDesk, shelfRow, trayInside,
  type DaylightDeskSetting, type DeskArrangement,
} from './daylight-desk.js'
import { daylightDeskSetup } from './daylight-desk-setup.js'
import { DAYLIGHT_SHEET_READING, DESK_ROSTER_WAITING, daylightDeskFixtures } from './daylight-desk.fixtures.js'
import { TRAY_FLOOR_THICKNESS, TRAY_LINING_THICKNESS, trayPieces, trayShadowFootprint } from './desk-scenery.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

/** The source files of this directory, specs left out. */
const sourcesHere = (): string[] => readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(here, name))
/** Code with its comments taken out. */
const code = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const BOTH = DESK_ARRANGEMENT_NAMES.map(name => daylightDeskArranged(name))
const u = WORLD_PER_METRE

/** The shapes the artifacts state for themselves (`extent`), each in its own
 *  unit, the centimetre: the header a line of title over its date, the cigar
 *  of the default vitola lying down, the scroll, a seal (seal-decor.ts), the
 *  pen in its tray and bare (pen-shape.ts `penRoom`). */
const EXTENT = {
  header: { x: 17, y: 5 },
  cigar: cigarExtent(cigarMeasure(CIGAR_DEFAULT_VITOLA)),
  scroll: { x: 13, y: 13.6 },
  seal: { x: 2.2, y: 2.2 },
  penTrayed: penRoom(true).extent,
  penBare: penRoom(false).extent,
}

/** A place on the desk, in metres. */
interface Place { readonly what: string; readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
const placeOf = (what: string, anchor: DecorAnchor, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  return { what, left: at.x - anchor.room.x / 2, right: at.x + anchor.room.x / 2, bottom: at.y - anchor.room.y / 2, top: at.y + anchor.room.y / 2 }
}
const over = (a: Place, b: Place): boolean => a.left < b.right - 1e-9 && b.left < a.right - 1e-9 && a.bottom < b.top - 1e-9 && b.bottom < a.top - 1e-9
const inside = (a: Place, b: Place): boolean => a.left >= b.left - 1e-9 && a.right <= b.right + 1e-9 && a.bottom >= b.bottom - 1e-9 && a.top <= b.top + 1e-9

/** Two places that may lie over each other: sheets of one stack, which is
 *  what a stack is. */
const stacked = (a: Place, b: Place): boolean => a.what.startsWith('stack#') && b.what.startsWith('stack#')

/** The most any fixture stands at an anchor (at least one); on the shelf,
 *  as many as the arrangement's own fixture lays there. */
const most = (name: string, arrangement: string): number => name === DECOR_SHELF
  ? Math.max(1, daylightDeskFixtures.find(fixture => fixture.name === arrangement)?.standing[DECOR_SHELF] ?? 0)
  : Math.max(1, ...daylightDeskFixtures.map(fixture => fixture.standing[name as DecorRole] ?? 0))

/** Every place an arrangement may stand something, at the most each fixture stands. */
const placesIn = (setting: DaylightDeskSetting, only?: readonly string[], shelf?: number): Place[] => {
  const out: Place[] = []
  for (const [name, anchor] of Object.entries(setting.anchors) as [string, DecorAnchor][]) {
    if (only && !only.includes(name)) continue
    const count = !anchor.step ? 1 : name === DECOR_SHELF && shelf !== undefined ? shelf : most(name, setting.arrangement)
    for (let index = 0; index < count; index++) out.push(placeOf(`${name}#${index}`, anchor, index))
  }
  return out
}

/** The box's floor inside its walls, and the box outside them, as places. */
const boxInside = (arrangement: DeskArrangement): Place => ({ what: 'box', ...trayInside(arrangement.tray) })
const boxOutside = (arrangement: DeskArrangement): Place => {
  const { at, length, width } = arrangement.tray
  return { what: 'box', left: at.x - length / 2, right: at.x + length / 2, bottom: at.y - width / 2, top: at.y + width / 2 }
}

const span = (places: readonly Place[]) => ({
  left: Math.min(...places.map(place => place.left)),
  right: Math.max(...places.map(place => place.right)),
  bottom: Math.min(...places.map(place => place.bottom)),
  top: Math.max(...places.map(place => place.top)),
})

/** How wide a thing of this shape is drawn at an anchor, in metres, against
 *  its own size (its extent, in centimetres). */
const drawnShare = (anchor: DecorAnchor, extent: { x: number; y: number }): number => anchorWidth(anchor, extent) / (extent.x / 100)

// ── the setting ───────────────────────────────────────────────────────

describe('the daylight desk, as a setting', () => {
  it('conforms in both arrangements through its fixtures (CT1), and fitted to the whole roster', () => {
    for (const setting of BOTH) expect(conformSetting(setting, daylightDeskFixtures), setting.arrangement).toEqual([])
    for (const name of DESK_ARRANGEMENT_NAMES) {
      const fitted = daylightDeskArranged(name, { waiting: DESK_ROSTER_WAITING })
      expect(conformSetting(fitted, daylightDeskFixtures), `${name} fitted`).toEqual([])
    }
    expect(daylightDeskFixtures.map(fixture => fixture.name)).toEqual(['composed', 'composed-roster', 'set-out', 'first', 'empty'])
  })

  it('opens in jwize\'s composition, and is the same setting asked for again', () => {
    expect(DESK_ARRANGEMENT_DEFAULT).toBe('composed')
    expect(daylightDesk.arrangement).toBe('composed')
    expect(daylightDeskArranged()).toBe(daylightDesk)
    expect(daylightDeskArranged('composed')).toBe(daylightDesk)
    expect(daylightDeskArranged('set-out')).toBe(daylightDeskArranged('set-out'))
    // Up to what the box holds at full size it is the one setting; past it,
    // the same fitted one each time.
    expect(daylightDeskArranged('composed', { waiting: DESK_SHELF_HOLDS })).toBe(daylightDesk)
    expect(daylightDeskArranged('composed', { waiting: 3 })).toBe(daylightDesk)
    expect(daylightDeskArranged('composed', { waiting: 17 })).toBe(daylightDeskArranged('composed', { waiting: 17 }))
    expect(daylightDeskArranged('composed', { waiting: 17 })).not.toBe(daylightDesk)
    // A word it does not know is the composition, never a throw.
    expect(daylightDeskArranged('lounge' as never)).toBe(daylightDesk)
    expect(DAYLIGHT_DESK_FRAMING).toBe('room')
  })

  it('is one setting in two arrangements, fitted or not: the same word, light, ground, exposure, look and traits', () => {
    const [composed] = BOTH
    const others = [BOTH[1]!, daylightDeskArranged('composed', { waiting: 40 }), daylightDeskArranged('set-out', { waiting: 12 })]
    for (const other of others) {
      for (const key of ['name', 'label', 'labelKey', 'light', 'ground', 'exposure', 'look', 'traits'] as const) {
        expect(other[key], key).toEqual(composed![key])
      }
    }
    expect(composed!.name).toBe(DAYLIGHT_DESK_NAME)
    expect(composed!.ground).toEqual({ color: 'ground' })
    // The daylight look is the base look: nothing is laid over it.
    expect(composed!.look).toEqual({})
    expect(composed!.traits).toEqual([])
    expect(composed!.exposure).toBeGreaterThan(0)
  })

  it('has an anchor for every role of CT1 and the shelf, and no other, in both', () => {
    for (const setting of BOTH) {
      expect(Object.keys(setting.anchors).sort(), setting.arrangement).toEqual([...DECOR_ANCHORS].sort())
      expect(setting.anchors[DECOR_SHELF].step, setting.arrangement).toBeDefined()
    }
  })

  it('gives a role the same place in both arrangements, so setting a thing out moves it to the same place either way', () => {
    const [composed, setOut] = BOTH
    for (const role of DECOR_ROLES) expect(setOut!.anchors[role], role).toEqual(composed!.anchors[role])
    expect(setOut!.anchors.shelf).toEqual(composed!.anchors.shelf)
    expect(DESK_ARRANGEMENTS.composed.tray).toBe(DESK_ARRANGEMENTS['set-out'].tray)
  })

  it('is called by a word, and said through the journal\'s words in every locale the shell ships', () => {
    expect(daylightDesk.labelKey).toBe(DAYLIGHT_DESK_LABEL_KEY)
    expect(daylightDesk.label).toBe(FRAGMENT['en']?.[DAYLIGHT_DESK_LABEL_KEY])
    for (const name of DESK_ARRANGEMENT_NAMES) {
      const arrangement = DESK_ARRANGEMENTS[name]
      expect(arrangement.label, name).toBe(FRAGMENT['en']?.[arrangement.labelKey])
    }
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    // Translated, not copied: only English says it in English.
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(FRAGMENT['en']!)) expect(words[key], `${locale} ${key}`).not.toBe(FRAGMENT['en']![key])
    }
  })

  it('holds no colour of its own in any of its files', () => {
    // The look's own test for a colour literal (look/journal-look.spec.ts).
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    for (const path of sourcesHere()) expect(code(path).match(COLOUR)?.[0], path).toBeUndefined()
  })

  it('keeps the sheet it was tuned on inside the bounds it is held to', () => {
    const { luminance, warmth, bounds } = DAYLIGHT_SHEET_READING
    expect(luminance).toBeGreaterThanOrEqual(bounds.luminance.least)
    expect(luminance).toBeLessThanOrEqual(bounds.luminance.most)
    expect(warmth).toBeGreaterThanOrEqual(bounds.warmth.least)
    expect(warmth).toBeLessThanOrEqual(bounds.warmth.most)
  })
})

// ── the light ─────────────────────────────────────────────────────────

describe('the daylight desk\'s light', () => {
  const light = daylightDesk.light
  const look = lookWith(daylightDesk.look)
  const rgb = (token: LookToken): [number, number, number] => {
    const n = toNumber(look[token])
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }

  it('has a key from the upper left, like a window, from where the look says every key comes from', () => {
    expect(light.key.color).toBe('lightKey')
    expect(light.key.from).toEqual(KEY_FROM)
    expect(light.key.from.x).toBeLessThan(0)
    expect(light.key.from.y).toBeGreaterThan(0)
    expect(light.key.from.z).toBeGreaterThan(0)
    // So every shadow falls right and down.
    const fall = lightRig(daylightDesk).fall(1)
    expect(fall.x).toBeGreaterThan(0)
    expect(fall.y).toBeLessThan(0)
  })

  it('fills warm from the other side, well under the key', () => {
    const fill = light.fill!
    expect(fill.color).toBe('lightFill')
    const [r, , b] = rgb(fill.color)
    expect(r - b).toBeGreaterThan(0)
    expect(fill.from.x).toBeGreaterThan(0)
    expect(fill.from.y).toBeLessThan(0)
    expect(fill.intensity).toBeLessThan(light.key.intensity * 0.25)
  })

  it('has a faint rim from behind', () => {
    const rim = light.rim!
    expect(rim.color).toBe('lightRim')
    expect(rim.from.z).toBeLessThan(0)
    expect(rim.intensity).toBeLessThan(light.key.intensity / 3)
    expect(rim.intensity).toBeLessThan(1)
  })

  it('names every colour by the look; the air is the window\'s cool sky over the desk\'s own colour', () => {
    expect(light.air).toEqual({ sky: 'lightRim', ground: 'ground', intensity: expect.any(Number) })
    const named: LookToken[] = [light.key.color, light.fill!.color, light.rim!.color, light.air!.sky, light.air!.ground, daylightDesk.ground.color]
    for (const token of named) expect(Object.hasOwn(LOOK, token), token).toBe(true)
  })
})

// ── where things stand ────────────────────────────────────────────────

describe('jwize\'s composition', () => {
  const setting = daylightDeskArranged('composed')
  const arrangement = DESK_ARRANGEMENTS.composed
  const { header, surface, tool } = setting.anchors
  const cigar = setting.anchors['beside-header']

  it('sets out the header, the cigar, the sheet, and the pen beside the box; nothing else', () => {
    expect([...setting.setOut].sort()).toEqual(['beside-header', 'header', 'surface', 'tool'])
  })

  it('centres the header; the cigar lies immediately on its left, on the line of its words', () => {
    expect(header.at.x).toBe(0)
    const h = placeOf('header', header), c = placeOf('cigar', cigar)
    // Left of it, never over it, and no more than a centimetre short of it.
    expect(c.right).toBeLessThanOrEqual(h.left)
    expect(h.left - c.right).toBeLessThan(0.01)
    // On the header's line: its middle within the header's band, so the
    // smoke drifting from its lit end crosses the words.
    expect(cigar.at.y).toBeGreaterThan(h.bottom)
    expect(cigar.at.y).toBeLessThan(h.top)
    // A small cigar: it takes well under the header's room.
    expect(cigar.room.x).toBeLessThanOrEqual(header.room.x * 0.6)
  })

  it('puts the sheet below them, in the middle', () => {
    const s = placeOf('surface', surface)
    expect(surface.at.x).toBe(0)
    expect(s.top).toBeLessThan(placeOf('cigar', cigar).bottom)
    expect(s.top).toBeLessThan(placeOf('header', header).bottom)
  })

  it('lays the box along the foot of the page, under the sheet, with the pen beside it', () => {
    const box = boxOutside(arrangement), s = placeOf('surface', surface), pen = placeOf('tool', tool)
    expect(box.top).toBeLessThan(s.bottom)
    expect(pen.top).toBeLessThan(s.bottom)
    // Side by side, level, the pen on the right (a right hand's side).
    expect(pen.left).toBeGreaterThan(box.right)
    expect(Math.abs(arrangement.tray.at.y - tool.at.y)).toBeLessThan(1e-9)
    // The box reaches out to the cigar's left edge; the pen to its mirror.
    expect(box.left).toBeCloseTo(placeOf('cigar', cigar).left, 9)
    expect(pen.right).toBeCloseTo(-placeOf('cigar', cigar).left, 9)
  })

  it('keeps the header in the middle of the picture: the pen on the right balances the cigar on the left', () => {
    for (const shelf of [8, DESK_ROSTER_WAITING]) {
      const fitted = daylightDeskArranged('composed', { waiting: shelf })
      const shown = [...placesIn(fitted, fitted.setOut), ...placesIn(fitted, [DECOR_SHELF], shelf), boxOutside(arrangement)]
      const box = span(shown)
      expect(Math.abs((box.left + box.right) / 2 - header.at.x), `${shelf}`).toBeLessThan(1e-9)
    }
  })

  it('holds the eight seals in the box at full size, and the whole roster fitted, every one inside it', () => {
    const floor = boxInside(arrangement)
    expect(DESK_SHELF_HOLDS).toBeGreaterThanOrEqual(9)
    for (const place of placesIn(setting, [DECOR_SHELF], 8)) expect(inside(place, floor), place.what).toBe(true)
    expect(setting.anchors.shelf.room).toEqual({ x: SHELF_ROOM, y: SHELF_ROOM })
    const roster = daylightDeskArranged('composed', { waiting: DESK_ROSTER_WAITING })
    for (const place of placesIn(roster, [DECOR_SHELF], DESK_ROSTER_WAITING)) expect(inside(place, floor), place.what).toBe(true)
  })

  it('stands nothing over anything else, the roles that wait included, nor over the box but what lies in it', () => {
    for (const shelf of [8, DESK_ROSTER_WAITING]) {
      const fitted = daylightDeskArranged('composed', { waiting: shelf })
      const places = placesIn(fitted, undefined, shelf)
      const box = boxOutside(arrangement)
      const found: string[] = []
      for (const a of places) {
        if (!a.what.startsWith(DECOR_SHELF) && over(a, box)) found.push(`${a.what} over the box`)
        for (const b of places) if (a.what < b.what && !stacked(a, b) && over(a, b)) found.push(`${a.what} over ${b.what}`)
      }
      expect(found, `${shelf}`).toEqual([])
    }
  })
})

describe('the box, however many wait', () => {
  const floor = boxInside(DESK_ARRANGEMENTS.composed)

  it('fits its row to more than it holds: every one inside the box, none over another, none below it', () => {
    for (const count of [DESK_SHELF_HOLDS + 1, DESK_ROSTER_WAITING, 40, 120]) {
      const row = shelfRow(DESK_BOX, count)
      const places = Array.from({ length: count }, (_, index) => placeOf(`shelf#${index}`, row, index))
      for (const place of places) expect(inside(place, floor), `${count} ${place.what}`).toBe(true)
      for (let index = 1; index < count; index++) expect(over(places[index - 1]!, places[index]!), `${count} ${index}`).toBe(false)
      // As far out as the row at full size reaches, and in proportion.
      expect(places[0]!.left).toBeCloseTo(placeOf('first', shelfRow(DESK_BOX), 0).left, 9)
      expect(row.room.x).toBeLessThan(SHELF_ROOM)
    }
  })

  it('is fitted by how many the arrivals leave waiting, and the setup asks for it so', async () => {
    const arrivals: StageArrival[] = [
      { name: 'header', role: 'header' }, { name: 'cigar', role: 'beside-header' }, { name: 'scroll', role: 'surface' }, { name: 'pen', role: 'tool' },
      ...Array.from({ length: DESK_ROSTER_WAITING }, (_, index) => ({ name: `thing-${index}`, role: (index % 2 ? 'seal' : 'prop') as DecorRole })),
    ]
    expect(deskWaiting(arrivals, 'composed')).toBe(DESK_ROSTER_WAITING)
    // Set out, the seals stand at their own place and one prop at its own.
    expect(deskWaiting(arrivals, 'set-out')).toBe(Math.ceil(DESK_ROSTER_WAITING / 2) - 1)
    const { context } = standIn()
    const setup = await daylightDeskSetup(context.p3d, { arrivals })
    expect(setup.setting).toBe(daylightDeskArranged('composed', { waiting: DESK_ROSTER_WAITING }))
    const stood = deskStandings(arrivals, setup.setting as DaylightDeskSetting)
    for (const [name, stand] of stood) {
      if (stand.anchor !== DECOR_SHELF) continue
      expect(inside(placeOf(name, setup.setting.anchors.shelf, stand.index), floor), name).toBe(true)
    }
  })
})

describe('the desk set out', () => {
  const setting = daylightDeskArranged('set-out')
  const arrangement = DESK_ARRANGEMENTS['set-out']

  it('sets every role out at its own anchor', () => {
    expect([...setting.setOut].sort()).toEqual([...DECOR_ROLES].sort())
  })

  it('stands nothing over anything else, nor over the box but what lies in it, at the most each fixture stands', () => {
    const places = placesIn(setting)
    const box = boxOutside(arrangement)
    const found: string[] = []
    for (const a of places) {
      if (!a.what.startsWith(DECOR_SHELF) && over(a, box)) found.push(`${a.what} over the box`)
      for (const b of places) if (a.what < b.what && !stacked(a, b) && over(a, b)) found.push(`${a.what} over ${b.what}`)
    }
    expect(found).toEqual([])
  })

  it('keeps the header in the middle, the sides balanced', () => {
    const box = span([...placesIn(setting), boxOutside(arrangement)])
    expect(Math.abs((box.left + box.right) / 2)).toBeLessThan(0.005)
  })

  it('lays things off a grid: the seals in a slanting line, the things down the right each off the line of the others', () => {
    const seal = setting.anchors.seal.step!
    expect(Math.abs(seal.x)).toBeGreaterThan(0)
    const right = (['press', 'stack', 'frame'] as const).map(role => setting.anchors[role].at.x)
    expect(new Set(right).size).toBe(right.length)
    expect(Math.max(...right) - Math.min(...right)).toBeGreaterThanOrEqual(0.005)
  })

  it('lays what has no place of its own in the box', () => {
    const floor = boxInside(arrangement)
    for (const place of placesIn(setting, [DECOR_SHELF])) expect(inside(place, floor), place.what).toBe(true)
  })
})

describe('things at their own size', () => {
  it('draws the pen at nine tenths of its own size and more, in its tray or bare', () => {
    const tool = daylightDesk.anchors.tool
    expect(drawnShare(tool, EXTENT.penTrayed)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(tool, EXTENT.penBare)).toBeGreaterThanOrEqual(0.9)
  })

  it('draws the cigar of the default vitola at nine tenths of its own size and more', () => {
    expect(drawnShare(daylightDesk.anchors['beside-header'], EXTENT.cigar)).toBeGreaterThanOrEqual(0.9)
  })

  it('draws a seal at its own size and more, set out or in the box at full size', () => {
    expect(drawnShare(daylightDesk.anchors.seal, EXTENT.seal)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(daylightDesk.anchors.shelf, EXTENT.seal)).toBeGreaterThanOrEqual(0.9)
  })
})

describe('who stands where', () => {
  const arrivals: StageArrival[] = [
    { name: 'header', role: 'header' },
    { name: 'cigar', role: 'beside-header' },
    { name: 'scroll', role: 'surface' },
    { name: 'pen', role: 'tool' },
    { name: 'humidor', role: 'seal' },
    { name: 'flavour', role: 'seal' },
    { name: 'ashtray', role: 'prop' },
    { name: 'glass', role: 'prop' },
    { name: 'loose', role: undefined },
    { name: 'second-title', role: 'header' },
    { name: 'second-pen', role: 'tool' },
  ]

  it('in the composition, sets out the four and lays everything else in the box in the order it came', () => {
    const stood = deskStandings(arrivals, daylightDeskArranged('composed'))
    expect(stood.get('header')).toEqual({ anchor: 'header', index: 0 })
    expect(stood.get('cigar')).toEqual({ anchor: 'beside-header', index: 0 })
    expect(stood.get('scroll')).toEqual({ anchor: 'surface', index: 0 })
    expect(stood.get('pen')).toEqual({ anchor: 'tool', index: 0 })
    const shelf = ['humidor', 'flavour', 'ashtray', 'glass', 'loose', 'second-title', 'second-pen']
    expect(shelf.map(name => stood.get(name))).toEqual(shelf.map((_, index) => ({ anchor: DECOR_SHELF, index })))
  })

  it('in the full desk, is the contract\'s own rule', () => {
    const setting = daylightDeskArranged('set-out')
    expect(deskStandings(arrivals, setting)).toEqual(stageStandings(arrivals, setting.anchors))
    const stood = deskStandings(arrivals, setting)
    expect(stood.get('pen')).toEqual({ anchor: 'tool', index: 0 })
    expect(stood.get('flavour')).toEqual({ anchor: 'seal', index: 1 })
    expect(stood.get('glass')).toEqual({ anchor: DECOR_SHELF, index: 0 })
  })

  it('a setting that names nothing set out sets out every role, as the contract does', () => {
    const anchors = daylightDesk.anchors
    expect(deskStandings(arrivals, { anchors })).toEqual(stageStandings(arrivals, anchors))
  })

  it('fits the camera with the header in the middle of the surface, at every viewport; the three in the central 60% where the surface is wider than tall', () => {
    const extents: Record<string, { x: number; y: number }> = {
      header: EXTENT.header, cigar: EXTENT.cigar, scroll: EXTENT.scroll, pen: EXTENT.penTrayed,
      humidor: EXTENT.seal, flavour: EXTENT.seal, ashtray: { x: 3, y: 3 }, glass: { x: 2, y: 3 }, loose: { x: 2, y: 2 },
      'second-title': EXTENT.header, 'second-pen': EXTENT.penBare,
    }
    const setting = daylightDeskArranged('composed')
    const stood = deskStandings(arrivals, setting)
    const boxes = new Map<string, StageBox>([...stood].map(([name, stand]) => {
      const anchor = setting.anchors[stand.anchor]
      const at = anchorPoint(anchor, stand.index)
      const width = anchorWidth(anchor, extents[name]!) * u
      return [name, { x: at.x * u, y: at.y * u, width, height: width * (extents[name]!.y / extents[name]!.x) }]
    }))
    for (const surface of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 768, height: 1024 }, { width: 375, height: 812 }]) {
      const lens = roomLens([...boxes.values()], surface)
      const middle = onSurface(lens, surface, { x: setting.anchors.header.at.x * u, y: setting.anchors.header.at.y * u, z: 0 })
      expect(Math.abs(middle.x - surface.width / 2) / surface.width, `${surface.width}`).toBeLessThan(0.02)
      if (surface.width <= surface.height) continue
      for (const name of ['header', 'cigar', 'scroll']) {
        const box = boxes.get(name)!
        const left = onSurface(lens, surface, { x: box.x - box.width / 2, y: box.y, z: 0 }).x
        const right = onSurface(lens, surface, { x: box.x + box.width / 2, y: box.y, z: 0 }).x
        expect(left, `${surface.width} ${name}`).toBeGreaterThanOrEqual(surface.width * 0.2)
        expect(right, `${surface.width} ${name}`).toBeLessThanOrEqual(surface.width * 0.8)
      }
    }
  })
})

// ── what it draws of itself ───────────────────────────────────────────

/** A 3D library, as far as the box asks of it. */
function standIn() {
  const made: { kind: string; options: Record<string, unknown>; destroyed: number }[] = []
  class Node {
    children: Node[] = []
    parent: Node | null = null
    label = ''
    eventMode = 'auto'
    destroyed = 0
    position = { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z } }
    rotation = { x: 0, y: 0, z: 0 }
    addChild(child: Node): Node { child.parent = this; this.children.push(child); return child }
    destroy(options?: { children?: boolean }): void {
      this.destroyed++
      if (options?.children) for (const child of this.children) child.destroy(options)
    }
  }
  class Mesh3D extends Node {
    constructor(readonly options: { parent?: Node; geometry: { kind?: string; options?: Record<string, number> }; material: unknown }) { super(); options.parent?.addChild(this) }
  }
  const thing = (kind: string) => class {
    destroyed = 0
    readonly kind = kind
    constructor(readonly options: Record<string, unknown> = {}) {
      made.push(this)
      for (const group of ['sheen', 'clearcoat', 'specular']) if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
    destroy(): void { this.destroyed++ }
  }
  class Matrix { a = 1; d = 1; scale(x: number, y: number): this { this.a *= x; this.d *= y; return this } }
  const context = {
    pixi: { Texture: thing('Texture'), BufferImageSource: thing('BufferImageSource'), Matrix },
    p3d: {
      Container3D: Node, Mesh3D,
      CubeGeometry: thing('CubeGeometry'), CapsuleGeometry: thing('CapsuleGeometry'), PlaneGeometry: thing('PlaneGeometry'),
      FlatMaterial: thing('FlatMaterial'), Material3D: thing('Material3D'), PhongMaterial: thing('PhongMaterial'),
    },
  } as unknown as DecorContext
  return { context, made, Node, Mesh3D }
}

type Drawn = { label: string; position: { x: number; y: number; z: number }; rotation: { z: number }; children: Drawn[]; options?: { geometry: { kind: string; options: Record<string, number> } } }

describe('what the daylight desk draws of itself', () => {
  beforeAll(() => {
    // jsdom has no WebGL; the materials kit asks for it once and finds none.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  it('is brought once, when asked, and the setup brings it before a stage is made', async () => {
    const { p3d } = standIn().context
    const setup = await daylightDeskSetup(p3d, { arrangement: 'set-out', tier: 'mid' })
    expect(daylightDeskReady()).toBe(true)
    expect(setup.setting).toBe(daylightDeskArranged('set-out'))
    expect(setup.framing).toBe('room')
    expect(setup.tier).toBe('mid')
    expect((await daylightDeskSetup(p3d)).setting).toBe(daylightDesk)
  })

  it('conforms with something to draw it with: made, stepped, and let go twice', async () => {
    await readyDaylightDesk()
    for (const setting of [...BOTH, daylightDeskArranged('composed', { waiting: DESK_ROSTER_WAITING })]) {
      const { context } = standIn()
      expect(conformSetting(setting, daylightDeskFixtures, { context }), setting.arrangement).toEqual([])
    }
  })

  it('draws the box where the shelf is, walled, lined, with a shadow falling away from the key', async () => {
    await readyDaylightDesk()
    for (const name of DESK_ARRANGEMENT_NAMES) {
      const { context, made } = standIn()
      const setting = daylightDeskArranged(name)
      const tray = DESK_ARRANGEMENTS[name].tray
      const scenery = setting.make!(context)
      const node = scenery.node as unknown as Drawn
      const [shadow, body] = node.children
      expect(body!.label).toBe('daylight-desk:tray')
      expect(body!.position).toMatchObject({ x: tray.at.x * u, y: tray.at.y * u, z: tray.at.z * u })
      // A floor, a lining, four walls, four lips, and nothing else.
      const meshes = body!.children.filter(child => child.options?.geometry)
      expect(meshes).toHaveLength(10)
      expect(body!.children).toHaveLength(10)
      // The shadow lies behind the box, and is the look's shadow, never black, never stronger than the look paints.
      expect(shadow!.position.z).toBeLessThan(body!.position.z - (TRAY_LINING_THICKNESS + TRAY_FLOOR_THICKNESS) * u)
      const flats = made.filter(thing => thing.kind === 'FlatMaterial')
      expect(flats.length).toBe(shadow!.children.length)
      expect(flats.length).toBeGreaterThan(0)
      for (const flat of flats) {
        expect(flat.options.baseColor).toBe(toNumber(LOOK.shadow))
        expect(flat.options.alpha as number).toBeLessThanOrEqual(SHADOW_STRONGEST)
      }
      // Its layers move away from the key: right and down.
      expect(shadow!.children.some(layer => layer.position.x > 0 && layer.position.y < 0)).toBe(true)
      scenery.dispose()
    }
  })

  it('closes its corners: each lip, as drawn, reaches exactly the outside of the box', async () => {
    await readyDaylightDesk()
    const { context } = standIn()
    const tray = DESK_BOX
    const scenery = daylightDesk.make!(context)
    const body = (scenery.node as unknown as Drawn).children[1]!
    const lips = body.children.filter(child => child.options?.geometry.kind === 'CapsuleGeometry')
    expect(lips).toHaveLength(4)
    for (const lip of lips) {
      const { height, radius } = lip.options!.geometry.options as { height: number; radius: number }
      const alongX = lip.rotation.z !== 0
      const along = alongX ? lip.position.x : lip.position.y, across = alongX ? lip.position.y : lip.position.x
      const halfLong = (alongX ? tray.length : tray.width) / 2, halfAcross = (alongX ? tray.width : tray.length) / 2
      // Its whole length, rounded ends and all, reaches the box's outside, and no further.
      expect(Math.abs(along) / u + height / 2 / u).toBeCloseTo(halfLong, 9)
      expect(Math.abs(across) / u + radius / u).toBeCloseTo(halfAcross, 9)
    }
    // Two along it, two across it, each pair a mirror of the other.
    expect(lips.filter(lip => lip.rotation.z !== 0)).toHaveLength(2)
    scenery.dispose()
  })

  it('lines its floor inside its walls, the lining\'s top where what waits rests, and its walls standing above it', () => {
    const pieces = trayPieces(DESK_BOX)
    expect(pieces.map(piece => piece.kind)).toEqual(['floor', 'lining', 'wall', 'wall', 'wall', 'wall', 'lip', 'lip', 'lip', 'lip'])
    const lining = pieces.find(piece => piece.kind === 'lining')!
    expect(lining.z + lining.tall / 2).toBeCloseTo(0, 12)
    const inside = trayInside(DESK_BOX)
    expect(lining.long).toBeCloseTo(inside.right - inside.left, 12)
    expect(lining.across).toBeCloseTo(inside.top - inside.bottom, 12)
    for (const wall of pieces.filter(piece => piece.kind === 'wall')) {
      expect(wall.z + wall.tall / 2).toBeCloseTo(DESK_BOX.wall, 12)
      expect(wall.z - wall.tall / 2).toBeCloseTo(-(TRAY_LINING_THICKNESS + TRAY_FLOOR_THICKNESS), 12)
    }
    // The walls meet: the long ones the whole length, the short ones between them.
    const walls = pieces.filter(piece => piece.kind === 'wall')
    for (const wall of walls.filter(piece => !piece.crosswise)) expect(wall.long).toBeCloseTo(DESK_BOX.length, 12)
    for (const wall of walls.filter(piece => piece.crosswise)) expect(wall.across + 2 * DESK_BOX.thickness).toBeCloseTo(DESK_BOX.width, 12)
  })

  it('lets go of every geometry, material, picture and mask it made, once, however often it is asked', async () => {
    await readyDaylightDesk()
    const { context, made } = standIn()
    const scenery = daylightDesk.make!(context)
    expect((scenery as unknown as { textureBytes: number }).textureBytes).toBeGreaterThan(0)
    scenery.update?.(1 / 60, 1)
    scenery.dispose()
    scenery.dispose()
    const owned = made.filter(thing => ['CubeGeometry', 'CapsuleGeometry', 'PlaneGeometry', 'FlatMaterial', 'Texture'].includes(thing.kind))
    expect(owned.length).toBeGreaterThan(0)
    for (const thing of owned) expect(thing.destroyed, thing.kind).toBe(1)
    expect((scenery.node as unknown as { destroyed: number }).destroyed).toBe(1)
  })

  it('asks for a shadow that reaches past the box\'s ends as far as past its sides, and only lengthens', () => {
    const tray = DESK_BOX
    const rig = lightRig(daylightDesk)
    const wide = tray.length * u, tall = tray.width * u
    const lift = 0.02 * u
    const asked = trayShadowFootprint(rig, wide, tall, lift)
    expect(asked.width).toBeGreaterThanOrEqual(wide)
    expect(asked.depth).toBeGreaterThanOrEqual(tall)
    const layers = contactShadowLayers(rig, { width: asked.width, depth: asked.depth, lift, level: 'contact', round: false })
    const outer = { width: Math.max(...layers.map(layer => layer.width)), depth: Math.max(...layers.map(layer => layer.depth)) }
    const spill = { x: (outer.width - wide) / 2, y: (outer.depth - tall) / 2 }
    expect(spill.x).toBeGreaterThan(0)
    expect(spill.y).toBeGreaterThan(0)
    expect(Math.abs(spill.x - spill.y)).toBeLessThan(1e-6 * u)
    // Asked as it is, the kit's shadow reaches past a long box's ends less
    // far than past its sides: the box would rest on less at either end.
    const plain = contactShadowLayers(rig, { width: wide, depth: tall, lift, level: 'contact', round: false })
    const plainSpill = {
      x: (Math.max(...plain.map(layer => layer.width)) - wide) / 2,
      y: (Math.max(...plain.map(layer => layer.depth)) - tall) / 2,
    }
    expect(plainSpill.x).toBeLessThan(plainSpill.y)
    expect(asked.width).toBeGreaterThan(wide)
    // A square, or nothing, is asked for as it is.
    expect(trayShadowFootprint(rig, 5, 5, 1)).toEqual({ width: 5, depth: 5 })
    expect(trayShadowFootprint(rig, 0, 5, 1)).toEqual({ width: 0, depth: 5 })
  })
})

describe('the box asked for before it is here', () => {
  beforeEach(() => { vi.resetModules() })

  it('makes an empty room at once, and lays the box in it when it arrives', async () => {
    const fresh = await import('./daylight-desk.js')
    const { context } = standIn()
    const scenery = fresh.daylightDesk.make!(context)
    const node = scenery.node as unknown as { children: unknown[] }
    expect(node.children).toHaveLength(0)
    await fresh.readyDaylightDesk()
    await Promise.resolve()
    expect(node.children).toHaveLength(1)
    scenery.dispose()
    scenery.dispose()
  })

  it('lays nothing in a room let go before the box arrives', async () => {
    const fresh = await import('./daylight-desk.js')
    const { context, made } = standIn()
    const scenery = fresh.daylightDesk.make!(context)
    scenery.dispose()
    await fresh.readyDaylightDesk()
    await Promise.resolve()
    expect((scenery.node as unknown as { children: unknown[] }).children).toHaveLength(0)
    expect(made.filter(thing => thing.kind === 'CubeGeometry')).toHaveLength(0)
  })
})

// ── its bee ───────────────────────────────────────────────────────────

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
    has: (key: string): boolean => services.has(key),
    whenReady(key: string, then: (value: unknown) => void): void {
      if (services.has(key)) { then(services.get(key)); return }
      waiting.set(key, [...(waiting.get(key) ?? []), then])
    },
  }
}

describe('the daylight desk\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('adds the setting to the registry, in jwize\'s composition, whichever bee loads first', async () => {
    const bee = await import('./daylight-desk.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    const added = registry.setting(DAYLIGHT_DESK_NAME) as DaylightDeskSetting | undefined
    expect(added?.name).toBe(DAYLIGHT_DESK_NAME)
    expect(added?.arrangement).toBe('composed')
    expect(ioc.get('@revolucionstyle.com/DaylightDeskSettingDrone')).toBeInstanceOf(bee.DaylightDeskSettingDrone)
  }, 30_000)

  it('does nothing when pulsed', async () => {
    await import('./daylight-desk.drone.js')
    const drone = ioc.get('@revolucionstyle.com/DaylightDeskSettingDrone') as { pulse(grammar: string): Promise<void> }
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})
