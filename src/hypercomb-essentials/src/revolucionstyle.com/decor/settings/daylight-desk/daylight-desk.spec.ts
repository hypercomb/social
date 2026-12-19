// revolucionstyle.com/decor/settings/daylight-desk/daylight-desk.spec.ts
//
// THE DAYLIGHT DESK (W1-19), ARRANGED WITH HOLDERS (W3-R10, Option A). It
// conforms in both arrangements (CT1 `conformSetting`), fitted to any number
// waiting on its shelf; its light is a window from the upper left, a warm
// fill, a faint rim, each a colour of the look by name; the composition is
// jwize's (D-27, as Option A amends it): the header in the middle of the
// picture, the cigar on its left on the line of its words, the sheet below,
// the pen and the stamp set out on the right, and three holders at their
// places (the seals' box on the left, the tools' tray on the right, the
// drawer under the sheet), none over anything else; every role keeps a
// place, so a thing a hand takes out of its holder has somewhere to stand;
// the shelf lays any number in rows inside its band, by the one row
// arithmetic; the full desk sets every role out in room of its own, off a
// grid; who sits where and who stands where is the layout's rule
// (scene/seams/layout.ts `sceneLayout.places`), measured here on the desk; the
// camera fitted to it keeps the header in the middle at every viewport. The
// stills (.tmp/W3-R10/) show it drawn.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DECOR_ANCHORS, DECOR_ROLES, DECOR_SHELF, conformSetting,
  type DecorAnchor, type DecorRole, type DecorSeat,
} from '../../kit/decor.js'
import { KEY_FROM, LOOK, lookWith, toNumber, type LookToken } from '../../look/journal-look.js'
import { lightRig } from '../../look/light.js'
import { WORLD_PER_METRE, anchorPoint, anchorWidth, onSurface, roomLens, stageStandings, type StageArrival, type StageBox } from '../../stage/stage-room.js'
import { penRoom } from '../../artifacts/pen/pen-shape.js'
import { CIGAR_DEFAULT_VITOLA, cigarExtent, cigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { sceneLayout, type RoomPlacesAsked } from '../../scene/seams/layout.js'
import { arrangedRoom } from '../pick/setting-rooms.js'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  DAYLIGHT_DESK_FRAMING, DAYLIGHT_DESK_LABEL_KEY, DAYLIGHT_DESK_NAME, DESK_ARRANGEMENTS, DESK_ARRANGEMENT_DEFAULT, DESK_ARRANGEMENT_NAMES,
  DESK_HELD, DESK_HOLDS, DESK_SHELF_LAID, HOLDER_ROOM, JOURNAL_NAME_HALF, SHELF_MOST,
  daylightDesk, daylightDeskArranged, deskWaiting, shelfIn,
  type DaylightDeskSetting,
} from './daylight-desk.js'
import { daylightDeskSetup } from './daylight-desk-setup.js'
import { DAYLIGHT_SHEET_READING, DESK_ROSTER_WAITING, daylightDeskFixtures, deskFixtureArrangement } from './daylight-desk.fixtures.js'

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
 *  of the default vitola lying down, the scroll, a seal, the pen bare
 *  (pen-shape.ts `penRoom`), the stamp at its place with its card
 *  (stamp-decor.ts), and the three holders as they come (W3-R09: the box of
 *  nine labelled places three by three with its lid's room, the tray of four
 *  tools, the drawer of two rows of three with the room it is pulled out
 *  into; box-decor.ts, tray-decor.ts, drawer-decor.ts `extent`, to the
 *  millimetre or so, from their layouts). */
const EXTENT = {
  header: { x: 17, y: 5 },
  cigar: cigarExtent(cigarMeasure(CIGAR_DEFAULT_VITOLA)),
  scroll: { x: 13, y: 13.6 },
  seal: { x: 2.2, y: 2.2 },
  pen: penRoom().extent,
  stamp: { x: 6.6, y: 11.4 },
  box: { x: 27.3, y: 31 },
  tray: { x: 35.4, y: 25 },
  drawer: { x: 32.8, y: 43.5 },
}
/** A seal's room in a labelled place of the box, in centimetres, and the
 *  box's own width outside its lid's room (box-shape.ts). */
const BOX_SEAL_ROOM = 4.2

/** A place on the desk, in metres. */
interface Place { readonly what: string; readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
const placeOf = (what: string, anchor: DecorAnchor, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  return { what, left: at.x - anchor.room.x / 2, right: at.x + anchor.room.x / 2, bottom: at.y - anchor.room.y / 2, top: at.y + anchor.room.y / 2 }
}
/** Where a thing of this shape is drawn at an anchor's place: as wide as the
 *  room allows it (stage-room.ts `anchorWidth`), as tall as its shape. */
const drawnAt = (what: string, anchor: DecorAnchor, extent: { x: number; y: number }, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  const wide = anchorWidth(anchor, extent), tall = wide * (extent.y / extent.x)
  return { what, left: at.x - wide / 2, right: at.x + wide / 2, bottom: at.y - tall / 2, top: at.y + tall / 2 }
}
const over = (a: Place, b: Place): boolean => a.left < b.right - 1e-9 && b.left < a.right - 1e-9 && a.bottom < b.top - 1e-9 && b.bottom < a.top - 1e-9
const inside = (a: Place, b: Place): boolean => a.left >= b.left - 1e-9 && a.right <= b.right + 1e-9 && a.bottom >= b.bottom - 1e-9 && a.top <= b.top + 1e-9
const stacked = (a: Place, b: Place): boolean => a.what.startsWith('stack#') && b.what.startsWith('stack#')

const span = (places: readonly Place[]) => ({
  left: Math.min(...places.map(place => place.left)),
  right: Math.max(...places.map(place => place.right)),
  bottom: Math.min(...places.map(place => place.bottom)),
  top: Math.max(...places.map(place => place.top)),
})

/** How wide a thing of this shape is drawn at an anchor, against its own size. */
const drawnShare = (anchor: DecorAnchor, extent: { x: number; y: number }): number => anchorWidth(anchor, extent) / (extent.x / 100)

/** Seats, as a holder offers them: its places, each taking what it takes. */
const seats = (count: number, take: Pick<DecorSeat, 'words' | 'roles'>): DecorSeat[] =>
  Array.from({ length: count }, (_, index) => ({ name: `place-${index + 1}`, at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, ...take }))
/** The three holders as they come (W3-R09): the box takes seals, nine; the
 *  tray takes tools and the cutter, the lighter, the ashtray and the glass,
 *  four; the drawer anything, twelve. */
const HOLDER_SEATS: Record<string, DecorSeat[]> = {
  box: seats(9, { roles: ['seal'] }),
  tray: seats(4, { words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] }),
  drawer: seats(12, {}),
  // The ashtray offers a rest for a cigar: a seat, but it is no holder.
  ashtray: seats(2, { words: ['cigar'] }),
}
const seatsOf = (name: string): readonly DecorSeat[] => HOLDER_SEATS[name] ?? []

/** The live roster (Milestone 2): twenty-two things and the three holders,
 *  in the order the registry lists them by role. */
const ROSTER: StageArrival[] = [
  { name: 'header', role: 'header' },
  { name: 'cigar', role: 'beside-header' },
  { name: 'scroll', role: 'surface' },
  { name: 'pen', role: 'tool' },
  ...['strength', 'wrapper', 'vitola', 'burn', 'draw'].map(name => ({ name, role: 'seal' as DecorRole })),
  ...['ashtray', 'brand', 'cut', 'flavour', 'humidor', 'light', 'moment', 'ratings', 'timepiece', 'pairing', 'box', 'tray', 'drawer'].map(name => ({ name, role: 'prop' as DecorRole })),
  { name: 'sheaf', role: 'stack' },
  { name: 'stamp', role: 'press' },
  { name: 'photo', role: 'frame' },
]

// ── the setting ───────────────────────────────────────────────────────

describe('the daylight desk, as a setting', () => {
  it('conforms in both arrangements through its fixtures (CT1), and fitted to the whole roster', () => {
    for (const setting of BOTH) {
      const own = daylightDeskFixtures.filter(fixture => deskFixtureArrangement(fixture.name) === setting.arrangement)
      expect(conformSetting(setting, own), setting.arrangement).toEqual([])
      const fitted = daylightDeskArranged(setting.arrangement, { waiting: DESK_ROSTER_WAITING })
      expect(conformSetting(fitted, own), `${setting.arrangement} fitted`).toEqual([])
    }
    expect(daylightDeskFixtures.map(fixture => fixture.name)).toEqual(['composed', 'composed-out', 'composed-roster', 'set-out', 'first', 'empty'])
  })

  it('opens in jwize\'s composition, and is the same setting asked for again', () => {
    expect(DESK_ARRANGEMENT_DEFAULT).toBe('composed')
    expect(daylightDesk.arrangement).toBe('composed')
    expect(daylightDeskArranged()).toBe(daylightDesk)
    expect(daylightDeskArranged('composed')).toBe(daylightDesk)
    expect(daylightDeskArranged('set-out')).toBe(daylightDeskArranged('set-out'))
    // Not told how many wait, told none, or told its own count, it is the
    // one setting; any other count is the same setting of its own each
    // time, its shelf laid for that many.
    expect(daylightDeskArranged('composed', { waiting: DESK_SHELF_LAID })).toBe(daylightDesk)
    expect(daylightDeskArranged('composed', { waiting: 0 })).toBe(daylightDesk)
    expect(daylightDeskArranged('composed', {})).toBe(daylightDesk)
    expect(daylightDesk.waiting).toBe(DESK_SHELF_LAID)
    for (const count of [3, 8, 17]) {
      expect(daylightDeskArranged('composed', { waiting: count }), `${count}`).toBe(daylightDeskArranged('composed', { waiting: count }))
      expect(daylightDeskArranged('composed', { waiting: count }), `${count}`).not.toBe(daylightDesk)
      expect(daylightDeskArranged('composed', { waiting: count }).waiting).toBe(count)
    }
    // A word it does not know is the composition, never a throw.
    expect(daylightDeskArranged('lounge' as never)).toBe(daylightDesk)
    expect(DAYLIGHT_DESK_FRAMING).toBe('room')
    // It draws nothing of itself: its box is the box artifact now.
    expect(daylightDesk.make).toBeUndefined()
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
    expect(composed!.look).toEqual({})
    expect(composed!.traits).toEqual([])
    expect(composed!.exposure).toBeGreaterThan(0)
  })

  it('has an anchor for every role of CT1 and the shelf, and no other, in both; the room the stage is handed keeps them all', () => {
    for (const setting of BOTH) {
      expect(Object.keys(setting.anchors).sort(), setting.arrangement).toEqual([...DECOR_ANCHORS].sort())
      expect(setting.anchors[DECOR_SHELF].step, setting.arrangement).toBeDefined()
      // Every role has a place, so a thing taken out of its holder has one.
      expect([...setting.setOut].sort()).toEqual([...DECOR_ROLES].sort())
      expect(Object.keys(arrangedRoom(setting).anchors).sort(), setting.arrangement).toEqual([...DECOR_ANCHORS].sort())
    }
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

// ── jwize's composition, arranged with holders ────────────────────────

describe('jwize\'s composition, arranged with holders (Option A)', () => {
  const setting = daylightDeskArranged('composed')
  const { header, surface, tool, press, prop } = setting.anchors
  const cigar = setting.anchors['beside-header']
  /** Everything the composition shows, drawn as large as its place allows. */
  const drawn = (): Place[] => [
    { ...placeOf('header', header), left: header.at.x - JOURNAL_NAME_HALF, right: header.at.x + JOURNAL_NAME_HALF },
    drawnAt('cigar', cigar, EXTENT.cigar),
    drawnAt('sheet', surface, EXTENT.scroll),
    drawnAt('pen', tool, EXTENT.pen),
    drawnAt('stamp', press, EXTENT.stamp),
    drawnAt('box', prop, EXTENT.box, 0),
    drawnAt('tray', prop, EXTENT.tray, 1),
    drawnAt('drawer', prop, EXTENT.drawer, 2),
  ]

  it('keeps the seals, the props, the stack and the frame in holders; a holder of each kind has its place', () => {
    expect([...setting.held].sort()).toEqual([...DESK_HELD].sort())
    expect([...DESK_HELD].sort()).toEqual(['frame', 'prop', 'seal', 'stack'])
    expect(setting.holds).toEqual(DESK_HOLDS)
    expect(DESK_HOLDS).toEqual(['seal', 'tool', null])
    expect(prop.places).toHaveLength(DESK_HOLDS.length)
    expect(prop.room).toEqual(HOLDER_ROOM)
  })

  it('centres the header; the cigar lies immediately on its left, on the line of its words', () => {
    expect(header.at.x).toBe(0)
    const h = placeOf('header', header), c = placeOf('cigar', cigar)
    expect(JOURNAL_NAME_HALF).toBeCloseTo(anchorWidth(header, EXTENT.header) / 2, 3)
    expect(c.right).toBeLessThanOrEqual(header.at.x - JOURNAL_NAME_HALF)
    expect(header.at.x - JOURNAL_NAME_HALF - c.right).toBeLessThan(0.01)
    expect(c.right).toBeGreaterThan(h.left)
    expect(cigar.at.y).toBeGreaterThan(h.bottom)
    expect(cigar.at.y).toBeLessThan(h.top)
    expect(cigar.room.x).toBeLessThanOrEqual(header.room.x * 0.6)
  })

  it('puts the sheet below them, in the middle, the box on its left, the tray on its right under the pen and the stamp, the drawer under it', () => {
    const [, c, sheet, pen, stamp, box, tray, drawer] = drawn()
    expect(surface.at.x).toBe(0)
    expect(sheet!.top).toBeLessThan(c!.bottom)
    expect(box!.right).toBeLessThan(sheet!.left)
    expect(tray!.left).toBeGreaterThan(sheet!.right)
    expect(drawer!.top).toBeLessThan(sheet!.bottom)
    expect(Math.abs((drawer!.left + drawer!.right) / 2)).toBeLessThan(1e-9)
    // The pen and the stamp on the right, over the tray, where the hand that
    // wrote reaches them; the stamp nearer the sheet.
    for (const one of [pen!, stamp!]) {
      expect(one.left, one.what).toBeGreaterThan(sheet!.right)
      expect(one.bottom, one.what).toBeGreaterThan(tray!.top)
    }
    expect(stamp!.right).toBeLessThan(pen!.left)
  })

  it('stands nothing it shows over anything else', () => {
    const shown = drawn()
    const found: string[] = []
    for (const a of shown) for (const b of shown) if (a.what < b.what && over(a, b)) found.push(`${a.what} over ${b.what}`)
    expect(found).toEqual([])
  })

  it('keeps every place a hand may set a thing out at clear of what it shows: the seals\' row, the sheaf, the photo, the shelf', () => {
    const shown = drawn()
    const room: Place[] = []
    for (let index = 0; index < 8; index++) room.push(placeOf(`seal#${index}`, setting.anchors.seal, index))
    for (let index = 0; index < 3; index++) room.push(placeOf(`stack#${index}`, setting.anchors.stack, index))
    room.push(placeOf('frame#0', setting.anchors.frame))
    for (let index = 0; index < DESK_ROSTER_WAITING; index++) room.push(placeOf(`shelf#${index}`, daylightDeskArranged('composed', { waiting: DESK_ROSTER_WAITING }).anchors.shelf, index))
    const found: string[] = []
    for (const a of room) {
      for (const b of shown) if (over(a, b)) found.push(`${a.what} over ${b.what}`)
      for (const b of room) if (a.what < b.what && !stacked(a, b) && over(a, b)) found.push(`${a.what} over ${b.what}`)
    }
    expect(found).toEqual([])
  })

  it('keeps the header in the middle of the picture: the tray on the right balances the box on the left', () => {
    const box = span(drawn())
    expect(Math.abs((box.left + box.right) / 2 - header.at.x)).toBeLessThan(0.002)
  })

  it('draws the stamp, the pen and the cigar at nine tenths of their own size and more, and a holder of nine seals near its own', () => {
    expect(drawnShare(press, EXTENT.stamp)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(tool, EXTENT.pen)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(cigar, EXTENT.cigar)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(prop, EXTENT.box)).toBeGreaterThanOrEqual(0.85)
    expect(drawnShare(prop, EXTENT.tray)).toBeGreaterThanOrEqual(0.8)
  })

  it('draws a seal in the box, and one a hand set out in the seals\' row, a finger\'s reach across and more at 1440 by 900 (2.75rem, 44 px)', () => {
    const boxes = drawn().filter(place => place.what !== 'header').map(place => ({
      x: ((place.left + place.right) / 2) * u, y: ((place.bottom + place.top) / 2) * u, width: (place.right - place.left) * u, height: (place.top - place.bottom) * u,
    }))
    const surface = { width: 1440, height: 900 }
    const lens = roomLens(boxes, surface)
    const a = onSurface(lens, surface, { x: 0, y: 0, z: 0 }), b = onSurface(lens, surface, { x: u, y: 0, z: 0 })
    const perMetre = Math.abs(b.x - a.x)
    const seal = drawnShare(prop, EXTENT.box) * (BOX_SEAL_ROOM / 100) * perMetre
    expect(seal).toBeGreaterThanOrEqual(44)
    expect(anchorWidth(setting.anchors.seal, EXTENT.seal) * perMetre).toBeGreaterThanOrEqual(44)
  })
})

// ── the shelf ─────────────────────────────────────────────────────────

describe('the shelf, however many wait', () => {
  const band = { at: { x: 0.1, y: -0.2, z: 0 }, across: 0.24, tall: 0.2 }
  const bandPlace: Place = { what: 'band', left: band.at.x - band.across / 2, right: band.at.x + band.across / 2, bottom: band.at.y - band.tall / 2, top: band.at.y + band.tall / 2 }

  it('lays any number in rows inside its band, none over another, never larger than a seal at twice its size', () => {
    for (const count of [1, 2, 5, 9, 16, 30]) {
      const shelf = shelfIn(band, count)
      expect(shelf.places, `${count}`).toHaveLength(count)
      expect(shelf.room.x, `${count}`).toBeLessThanOrEqual(SHELF_MOST + 1e-12)
      const places = Array.from({ length: count }, (_, index) => placeOf(`shelf#${index}`, shelf, index))
      for (const place of places) expect(inside(place, bandPlace), `${count} ${place.what}`).toBe(true)
      for (const a of places) for (const b of places) if (a.what < b.what) expect(over(a, b), `${count} ${a.what} ${b.what}`).toBe(false)
    }
  })

  it('adds rows before it draws anything smaller', () => {
    const one = shelfIn(band, 4).room.x, many = shelfIn(band, 16).room.x
    expect(many).toBeLessThan(one + 1e-12)
    const rows = new Set(shelfIn(band, 16).places!.map(place => place.y.toFixed(3)))
    expect(rows.size).toBeGreaterThan(1)
  })

  it('counts what may wait there: what waits in a holder, and what its own place has no room for', () => {
    expect(deskWaiting(ROSTER, 'composed')).toBe(ROSTER.filter(one => DESK_HELD.includes(one.role!)).length)
    expect(deskWaiting([{ name: 'pen', role: 'tool' }, { name: 'second-pen', role: 'tool' }], 'composed')).toBe(1)
    expect(deskWaiting([{ name: 'loose', role: undefined }], 'set-out')).toBe(1)
  })

  it('is fitted by how many the arrivals leave waiting, and the setup asks for it so', async () => {
    const setup = await daylightDeskSetup({} as never, { arrivals: ROSTER })
    expect((setup.setting as DaylightDeskSetting).waiting).toBe(deskWaiting(ROSTER))
    expect(setup.framing).toBe('room')
    const bare = await daylightDeskSetup({} as never)
    expect(bare.setting).toBe(daylightDesk)
  })
})

// ── the full desk ─────────────────────────────────────────────────────

describe('the desk set out', () => {
  const setting = daylightDeskArranged('set-out')
  const most = (role: string): number => Math.max(1, ...daylightDeskFixtures.filter(fixture => deskFixtureArrangement(fixture.name) === 'set-out').map(fixture => fixture.standing[role as DecorRole] ?? 0))
  const places = (): Place[] => {
    const out: Place[] = []
    for (const [name, anchor] of Object.entries(setting.anchors) as [string, DecorAnchor][]) {
      const count = !anchor.step && !anchor.places ? 1 : most(name)
      for (let index = 0; index < count; index++) {
        const place = placeOf(`${name}#${index}`, anchor, index)
        out.push(name === 'header' ? { ...place, left: anchor.at.x - JOURNAL_NAME_HALF, right: anchor.at.x + JOURNAL_NAME_HALF } : place)
      }
    }
    return out
  }

  it('sets every role out at its own anchor, and keeps nothing in a holder', () => {
    expect([...setting.setOut].sort()).toEqual([...DECOR_ROLES].sort())
    expect(setting.held).toEqual([])
    expect(setting.holds).toEqual([])
  })

  it('stands nothing over anything else, at the most each fixture stands', () => {
    const all = places()
    const found: string[] = []
    for (const a of all) for (const b of all) if (a.what < b.what && !stacked(a, b) && over(a, b)) found.push(`${a.what} over ${b.what}`)
    expect(found).toEqual([])
  })

  it('keeps the header in the middle, the sides balanced', () => {
    const box = span(places())
    expect(Math.abs((box.left + box.right) / 2)).toBeLessThan(0.005)
  })

  it('lays things off a grid: the seals in a loose line, the things down the right each off the line of the others', () => {
    const seals = Array.from({ length: most('seal') }, (_, index) => placeOf('seal', setting.anchors.seal, index))
    const xs = seals.map(place => (place.left + place.right) / 2)
    expect(new Set(xs.map(x => x.toFixed(6))).size).toBeGreaterThan(1)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(0.004 + 1e-9)
    for (let i = 1; i < xs.length; i++) {
      expect(Math.abs(xs[i]! - xs[i - 1]!), `${i}`).toBeGreaterThanOrEqual(0.002 - 1e-9)
      expect(Math.abs(xs[i]! - xs[i - 1]!), `${i}`).toBeLessThanOrEqual(0.004 + 1e-9)
    }
    const ys = seals.map(place => (place.bottom + place.top) / 2)
    const gaps = ys.slice(1).map((y, i) => ys[i]! - y)
    const pitch = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
    for (const gap of gaps) expect(Math.abs(gap / pitch - 1)).toBeGreaterThanOrEqual(0.03)
    for (const gap of gaps) expect(Math.abs(gap / pitch - 1)).toBeLessThanOrEqual(0.1)
    for (const gap of gaps) expect(gap).toBeGreaterThan(setting.anchors.seal.room.y)
    const right = (['press', 'stack', 'frame'] as const).map(role => setting.anchors[role].at.x)
    expect(new Set(right).size).toBe(right.length)
    expect(Math.max(...right) - Math.min(...right)).toBeGreaterThanOrEqual(0.005)
  })

  it('keeps the seals well clear of the sheet\'s rollers: four centimetres, a seal and more', () => {
    const sheet = placeOf('surface', setting.anchors.surface)
    const seals = Array.from({ length: most('seal') }, (_, index) => placeOf('seal', setting.anchors.seal, index))
    for (const seal of seals) expect(sheet.left - seal.right, seal.what).toBeGreaterThanOrEqual(0.04)
  })
})

// ── who sits and stands where ─────────────────────────────────────────

describe('who sits and stands where (the layout\'s rule, on the desk)', () => {
  const composed = daylightDeskArranged('composed')
  const placed = (input: Partial<RoomPlacesAsked> = {}) => sceneLayout.places({
    arrivals: ROSTER, anchors: composed.anchors, holding: composed, seatsOf, ...input,
  })

  it('seats the seals in the box, the tools in the tray, the rest in the drawer; sets out the header, cigar, sheet, pen and stamp; the holders at their places', () => {
    const { standings, seated, hosts } = placed()
    expect(hosts).toEqual(['box', 'tray', 'drawer'])
    expect(standings.get('box')).toEqual({ anchor: 'prop', index: 0 })
    expect(standings.get('tray')).toEqual({ anchor: 'prop', index: 1 })
    expect(standings.get('drawer')).toEqual({ anchor: 'prop', index: 2 })
    for (const [name, role] of [['header', 'header'], ['cigar', 'beside-header'], ['scroll', 'surface'], ['pen', 'tool'], ['stamp', 'press']] as const) {
      expect(standings.get(name), name).toEqual({ anchor: role, index: 0 })
    }
    const host = (name: string): string | undefined => seated.get(name)?.host
    for (const seal of ['strength', 'wrapper', 'vitola', 'burn', 'draw']) expect(host(seal), seal).toBe('box')
    for (const tool of ['ashtray', 'cut', 'light', 'pairing']) expect(host(tool), tool).toBe('tray')
    for (const rest of ['brand', 'flavour', 'humidor', 'moment', 'ratings', 'timepiece', 'sheaf', 'photo']) expect(host(rest), rest).toBe('drawer')
    // Nothing waits on the shelf, and nothing both sits and stands.
    expect([...standings.values()].filter(stand => stand.anchor === DECOR_SHELF)).toEqual([])
    for (const name of seated.keys()) expect(standings.has(name), name).toBe(false)
  })

  it('takes a thing whose seats all ask for their own guest for a guest: an open humidor, before the drawer, never takes the drawer\'s place', () => {
    // The humidor's seats each ask for a cigar of its own (humidor-decor.ts):
    // they lend no seat, so it is no holder, open or shut.
    const asking: DecorSeat[] = Array.from({ length: 5 }, (_, index) => ({
      name: `cigar-${index + 1}`, at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, asks: { word: 'cigar' },
    }))
    expect(ROSTER.findIndex(one => one.name === 'humidor')).toBeLessThan(ROSTER.findIndex(one => one.name === 'drawer'))
    const { hosts, standings, seated } = placed({ seatsOf: name => (name === 'humidor' ? asking : seatsOf(name)) })
    expect(hosts).toEqual(['box', 'tray', 'drawer'])
    expect(standings.get('drawer')).toEqual({ anchor: 'prop', index: 2 })
    expect(standings.has('humidor')).toBe(false)
    expect(seated.get('humidor')?.host).toBe('drawer')
    // A holder that also has seats that ask is a holder by the seats it lends.
    const mixed = placed({ seatsOf: name => (name === 'drawer' ? [...asking, ...seatsOf('drawer')] : seatsOf(name)) })
    expect(mixed.hosts).toEqual(['box', 'tray', 'drawer'])
    expect([...mixed.seated.values()].every(sits => !sits.seat.startsWith('cigar-'))).toBe(true)
  })

  it('where no holder has come, keeps what would sit in one on the shelf, in the order it came', () => {
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    const { standings, seated } = placed({ arrivals, seatsOf: () => [] })
    expect(seated.size).toBe(0)
    const waiting = arrivals.filter(one => DESK_HELD.includes(one.role!)).map(one => one.name)
    expect(waiting).toHaveLength(DESK_ROSTER_WAITING)
    expect(waiting.map(name => standings.get(name))).toEqual(waiting.map((_, index) => ({ anchor: DECOR_SHELF, index })))
  })

  it('stands a thing a hand set out at its own place: a seal in the seals\' row, a prop on the shelf; the rest sit as they sat', () => {
    const { seated: before } = placed()
    const { standings, seated } = placed({ out: new Set(['wrapper', 'cut']), sitting: name => before.get(name) ?? null })
    expect(standings.get('wrapper')).toEqual({ anchor: 'seal', index: 0 })
    expect(standings.get('cut')).toEqual({ anchor: DECOR_SHELF, index: 0 })
    // Nothing shuffles: each that sat keeps its seat.
    for (const [name, sits] of seated) expect(sits, name).toEqual(before.get(name))
  })

  it('seats nothing on a narrow surface: everything stands', () => {
    const { seated, standings } = placed({ unseated: true })
    expect(seated.size).toBe(0)
    expect(standings.size).toBe(ROSTER.length)
  })

  it('in the full desk, with no holders, is the contract\'s own rule', () => {
    const setting = daylightDeskArranged('set-out')
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    const { standings } = sceneLayout.places({ arrivals, anchors: setting.anchors, holding: setting, seatsOf: () => [] })
    expect(standings).toEqual(stageStandings(arrivals, setting.anchors))
  })

  it('fits the camera with the header in the middle of the surface, at every viewport; the three in the central 60% where the surface is wider than tall', () => {
    const extents: Record<string, { x: number; y: number }> = {
      header: EXTENT.header, cigar: EXTENT.cigar, scroll: EXTENT.scroll, pen: EXTENT.pen, stamp: EXTENT.stamp,
      box: EXTENT.box, tray: EXTENT.tray, drawer: EXTENT.drawer,
    }
    const { standings } = placed()
    const boxes = new Map<string, StageBox>([...standings].map(([name, stand]) => {
      const anchor = composed.anchors[stand.anchor]
      const at = anchorPoint(anchor, stand.index)
      const width = anchorWidth(anchor, extents[name]!) * u
      return [name, { x: at.x * u, y: at.y * u, width, height: width * (extents[name]!.y / extents[name]!.x) }]
    }))
    for (const surface of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 768, height: 1024 }, { width: 375, height: 812 }]) {
      const lens = roomLens([...boxes.values()], surface)
      const middle = onSurface(lens, surface, { x: composed.anchors.header.at.x * u, y: composed.anchors.header.at.y * u, z: 0 })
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
