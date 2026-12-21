// revolucionstyle.com/decor/settings/terrace/terrace.spec.ts
//
// THE AFTERNOON TERRACE (W3-02). It conforms (CT1 `conformSetting`) through
// its fixtures, and with the libraries lent it makes what it draws of
// itself and lets it go twice; its light is the low sun from where every key
// comes from, the sky filling the other side cool, a faint warm rim, each a
// colour of the look by name; it is arranged as the desk is (W3-R10, Option
// A): the header in the middle, the cigar on its left on the line of its
// words, the sheet below, the pen and the stamp on the right, the three
// holders at their places, none over anything else, and every role keeps a
// place; who sits where is the layout's rule (scene/seams/layout.ts); the
// camera fitted to it keeps the header in the middle at every viewport; the
// table covers everything laid on it and every view a narrow screen has, and
// shows the terrace past its ends on a wide one, its stone running on past
// the top and the bottom and a joint of the tiles in each side; it is drawn
// away from the camera's eye, so its stone lies well under anything in the
// room and every point of it is seen where it was made; a tree's shade lies
// on the table's lower left, on every view a narrow screen has, and never
// near the header, the cigar or the smoke over it; the stone is travertine
// as pale as the page's ground, and the clay tiles hold no near-black; both
// are painted lit as the screen shows them, a sunk joint dark on the side
// away from the sun; it paints after it is made, a picture a step, and once
// for the page; it is said in every locale the shell ships, and holds no
// colour of its own. The stills (.tmp/W3-02/) show it drawn.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_ANCHORS, DECOR_REGISTRY_KEY, DECOR_ROLES, DECOR_SHELF, DecorRegistry, conformSetting,
  type DecorAnchor, type DecorContext, type DecorRole, type DecorSeat,
} from '../../kit/decor.js'
import { KEY_FROM, LOOK, lookWith, luminance, toNumber, type LookToken } from '../../look/journal-look.js'
import { lightRig } from '../../look/light.js'
import {
  WORLD_PER_METRE, anchorPoint, anchorWidth, onSurface, pageLens, roomLens, stageStandings,
  type StageArrival, type StageBox, type StageLens,
} from '../../stage/stage-room.js'
import { penRoom } from '../../artifacts/pen/pen-shape.js'
import { CIGAR_DEFAULT_VITOLA, cigarExtent, cigarMeasure } from '../../artifacts/cigar/cigar-shapes.js'
import { sceneLayout, type RoomPlacesAsked } from '../../scene/seams/layout.js'
import { arrangedRoom } from '../pick/setting-rooms.js'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  TERRACE_HELD, TERRACE_HOLDER_ROOM, TERRACE_HOLDS, TERRACE_LABEL_KEY, TERRACE_LIGHT, TERRACE_NAME, TERRACE_NAME_HALF,
  TERRACE_SHELF_LAID, TERRACE_SHELF_MOST, terrace,
} from './terrace.js'
import {
  TERRACE_CANOPY, TERRACE_CLEAR, TERRACE_PAINT_STEP, TERRACE_PAVING, TERRACE_PICTURE_SIZE, TERRACE_STONE_SIZE, TERRACE_TABLE,
  bake, bakeOf, canopyBounds, canopyDepth, canopyStrips, makeTerraceScenery, paintCanopy, paintPaving, paintStone, pavingStrips, terraceAway,
  type TerracePicture,
} from './terrace-scenery.js'
import { TERRACE_ROSTER_WAITING, TERRACE_SHEET_READING, terraceFixtures } from './terrace.fixtures.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

/** The source files of this directory, specs left out. */
const sourcesHere = (): string[] => readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts')).map(name => join(here, name))
/** Code with its comments taken out. */
const code = (path: string): string => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const u = WORLD_PER_METRE

/** The shapes the artifacts state for themselves (`extent`), each in its own
 *  unit, the centimetre: the header, the cigar of the default vitola, the
 *  scroll, a seal, the pen bare, the stamp with its card, and the three
 *  holders as they come (W3-R09: box-decor.ts, tray-decor.ts, drawer-decor.ts). */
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
/** A seal's room in a labelled place of the box, in centimetres (box-shape.ts). */
const BOX_SEAL_ROOM = 4.2

/** A place on the table, in metres. */
interface Place { readonly what: string; readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
const placeOf = (what: string, anchor: DecorAnchor, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  return { what, left: at.x - anchor.room.x / 2, right: at.x + anchor.room.x / 2, bottom: at.y - anchor.room.y / 2, top: at.y + anchor.room.y / 2 }
}
const drawnAt = (what: string, anchor: DecorAnchor, extent: { x: number; y: number }, index = 0): Place => {
  const at = anchorPoint(anchor, index)
  const wide = anchorWidth(anchor, extent), tall = wide * (extent.y / extent.x)
  return { what, left: at.x - wide / 2, right: at.x + wide / 2, bottom: at.y - tall / 2, top: at.y + tall / 2 }
}
const over = (a: Place, b: Place): boolean => a.left < b.right - 1e-9 && b.left < a.right - 1e-9 && a.bottom < b.top - 1e-9 && b.bottom < a.top - 1e-9
const stacked = (a: Place, b: Place): boolean => a.what.startsWith('stack#') && b.what.startsWith('stack#')
const span = (places: readonly Place[]) => ({
  left: Math.min(...places.map(place => place.left)),
  right: Math.max(...places.map(place => place.right)),
  bottom: Math.min(...places.map(place => place.bottom)),
  top: Math.max(...places.map(place => place.top)),
})
const drawnShare = (anchor: DecorAnchor, extent: { x: number; y: number }): number => anchorWidth(anchor, extent) / (extent.x / 100)

/** Seats, as a holder offers them. */
const seats = (count: number, take: Pick<DecorSeat, 'words' | 'roles'>): DecorSeat[] =>
  Array.from({ length: count }, (_, index) => ({ name: `place-${index + 1}`, at: { x: 0, y: 0, z: 0 }, room: { x: 1, y: 1 }, ...take }))
/** The three holders as they come (W3-R09), and the ashtray's rest, which is no holder. */
const HOLDER_SEATS: Record<string, DecorSeat[]> = {
  box: seats(9, { roles: ['seal'] }),
  tray: seats(4, { words: ['cut', 'light', 'ashtray', 'pairing'], roles: ['tool'] }),
  drawer: seats(12, {}),
  ashtray: seats(2, { words: ['cigar'] }),
}
const seatsOf = (name: string): readonly DecorSeat[] => HOLDER_SEATS[name] ?? []

/** The live roster (Milestone 2): twenty-two things and the three holders. */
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

/** Everything the terrace shows, drawn as large as its place allows. */
const drawn = (): Place[] => {
  const { header, surface, tool, press, prop } = terrace.anchors
  return [
    { ...placeOf('header', header), left: header.at.x - TERRACE_NAME_HALF, right: header.at.x + TERRACE_NAME_HALF },
    drawnAt('cigar', terrace.anchors['beside-header'], EXTENT.cigar),
    drawnAt('sheet', surface, EXTENT.scroll),
    drawnAt('pen', tool, EXTENT.pen),
    drawnAt('stamp', press, EXTENT.stamp),
    drawnAt('box', prop, EXTENT.box, 0),
    drawnAt('tray', prop, EXTENT.tray, 1),
    drawnAt('drawer', prop, EXTENT.drawer, 2),
  ]
}
/** Every place a hand may set a thing out at: the seals' row, the stack,
 *  the frame, and the shelf as it is laid. */
const handPlaces = (): Place[] => {
  const room: Place[] = []
  for (let index = 0; index < 8; index++) room.push(placeOf(`seal#${index}`, terrace.anchors.seal, index))
  for (let index = 0; index < 3; index++) room.push(placeOf(`stack#${index}`, terrace.anchors.stack, index))
  room.push(placeOf('frame#0', terrace.anchors.frame))
  for (let index = 0; index < TERRACE_SHELF_LAID; index++) room.push(placeOf(`shelf#${index}`, terrace.anchors.shelf, index))
  return room
}
/** The room's boxes as the stage stands them, in world units, the header left out. */
const shownBoxes = (): StageBox[] => drawn().filter(place => place.what !== 'header').map(place => ({
  x: ((place.left + place.right) / 2) * u, y: ((place.bottom + place.top) / 2) * u, width: (place.right - place.left) * u, height: (place.top - place.bottom) * u,
}))

// ── the setting ───────────────────────────────────────────────────────

describe('the terrace, as a setting', () => {
  it('conforms through its fixtures (CT1)', () => {
    expect(conformSetting(terrace, terraceFixtures)).toEqual([])
    expect(terraceFixtures.map(fixture => fixture.name)).toEqual(['composed', 'composed-out', 'composed-roster', 'first', 'empty'])
  })

  it('is called by its word, stands in the day\'s own look, and keeps no traits yet', () => {
    expect(terrace.name).toBe(TERRACE_NAME)
    expect(TERRACE_NAME).toBe('terrace')
    expect(terrace.ground).toEqual({ color: 'ground' })
    expect(terrace.look).toEqual({})
    expect(terrace.traits).toEqual([])
    expect(terrace.exposure).toBeGreaterThan(0)
    expect(typeof terrace.make).toBe('function')
  })

  it('has an anchor for every role of CT1 and the shelf, and no other; the room the stage is handed keeps them all and what waits in a holder', () => {
    expect(Object.keys(terrace.anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    expect(terrace.anchors[DECOR_SHELF].step).toBeDefined()
    expect([...terrace.setOut].sort()).toEqual([...DECOR_ROLES].sort())
    const handed = arrangedRoom(terrace) as typeof terrace
    expect(Object.keys(handed.anchors).sort()).toEqual([...DECOR_ANCHORS].sort())
    expect(handed.held).toEqual(TERRACE_HELD)
    expect(handed.holds).toEqual(TERRACE_HOLDS)
    expect(handed.make).toBe(terrace.make)
  })

  it('is said through the journal\'s words in every locale the shell ships, translated', () => {
    expect(terrace.labelKey).toBe(TERRACE_LABEL_KEY)
    expect(TERRACE_LABEL_KEY).toBe(`journal.setting.${TERRACE_NAME}`)
    expect(terrace.label).toBe(FRAGMENT['en']?.[TERRACE_LABEL_KEY])
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    expect(Object.keys(FRAGMENT).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(FRAGMENT['en']!)) expect(words[key], `${locale} ${key}`).not.toBe(FRAGMENT['en']![key])
    }
  })

  it('holds no colour of its own in any of its files', () => {
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    for (const path of sourcesHere()) expect(code(path).match(COLOUR)?.[0], path).toBeUndefined()
  })

  it('imports no artifact and no other setting (D-38)', () => {
    for (const path of sourcesHere()) {
      const imports = [...code(path).matchAll(/from\s+'([^']+)'/g)].map(match => match[1]!)
      for (const from of imports) {
        expect(from, path).not.toMatch(/\/artifacts\//)
        expect(from, path).not.toMatch(/^\.\.\/(?!\.\.)/)
      }
    }
  })

  it('keeps the sheet it was tuned on inside the bounds it is held to', () => {
    const { luminance, warmth, bounds } = TERRACE_SHEET_READING
    expect(luminance).toBeGreaterThanOrEqual(bounds.luminance.least)
    expect(luminance).toBeLessThanOrEqual(bounds.luminance.most)
    expect(warmth).toBeGreaterThanOrEqual(bounds.warmth.least)
    expect(warmth).toBeLessThanOrEqual(bounds.warmth.most)
  })
})

// ── the light ─────────────────────────────────────────────────────────

describe('the terrace\'s light', () => {
  const light = TERRACE_LIGHT
  const look = lookWith(terrace.look)
  const rgb = (token: LookToken): [number, number, number] => {
    const n = toNumber(look[token])
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }

  it('is the setting\'s', () => {
    expect(terrace.light).toBe(TERRACE_LIGHT)
  })

  it('has the sun from where the look says every key comes from, low, so every shadow falls right and down and long', () => {
    expect(light.key.color).toBe('lightKey')
    expect(light.key.from).toEqual(KEY_FROM)
    const fall = lightRig(terrace).fall(1)
    expect(fall.x).toBeGreaterThan(0)
    expect(fall.y).toBeLessThan(0)
    expect(Math.hypot(fall.x, fall.y)).toBeGreaterThan(1)
  })

  it('fills from the open sky on the other side, cool, well under the sun', () => {
    const fill = light.fill!
    const [r, , b] = rgb(fill.color)
    expect(b - r).toBeGreaterThan(0)
    expect(fill.from.x).toBeGreaterThan(0)
    expect(fill.from.y).toBeLessThan(0)
    expect(fill.intensity).toBeLessThan(light.key.intensity * 0.25)
  })

  it('has a faint warm rim from behind', () => {
    const rim = light.rim!
    const [r, , b] = rgb(rim.color)
    expect(r - b).toBeGreaterThan(0)
    expect(rim.from.z).toBeLessThan(0)
    expect(rim.intensity).toBeLessThan(light.key.intensity / 3)
  })

  it('names every colour by the look; the air is the sky above the stone\'s warm bounce, softer than a room\'s', () => {
    expect(light.air).toEqual({ sky: 'lightRim', ground: 'lightBounce', intensity: expect.any(Number) })
    expect(light.air!.intensity).toBeGreaterThan(0.6)
    const named: LookToken[] = [light.key.color, light.fill!.color, light.rim!.color, light.air!.sky, light.air!.ground, terrace.ground.color]
    for (const token of named) expect(Object.hasOwn(LOOK, token), token).toBe(true)
  })
})

// ── arranged with holders ─────────────────────────────────────────────

describe('the terrace, arranged with holders (Option A, as the desk is)', () => {
  const { header, surface, tool, press, prop } = terrace.anchors
  const cigar = terrace.anchors['beside-header']

  it('keeps the seals, the props, the stack and the frame in holders; a holder of each kind has its place', () => {
    expect([...TERRACE_HELD].sort()).toEqual(['frame', 'prop', 'seal', 'stack'])
    expect(TERRACE_HOLDS).toEqual(['seal', 'tool', null])
    expect(prop.places).toHaveLength(TERRACE_HOLDS.length)
    expect(prop.room).toEqual(TERRACE_HOLDER_ROOM)
  })

  it('centres the header; the cigar lies immediately on its left, on the line of its words', () => {
    expect(header.at.x).toBe(0)
    expect(TERRACE_NAME_HALF).toBeCloseTo(anchorWidth(header, EXTENT.header) / 2, 3)
    const h = placeOf('header', header), c = drawnAt('cigar', cigar, EXTENT.cigar)
    expect(c.right).toBeLessThanOrEqual(header.at.x - TERRACE_NAME_HALF + 0.004)
    expect(header.at.x - TERRACE_NAME_HALF - c.right).toBeLessThan(0.01)
    expect(cigar.at.y).toBeGreaterThan(h.bottom)
    expect(cigar.at.y).toBeLessThan(h.top)
  })

  it('puts the sheet below them in the middle, the box on its left, the tray on its right under the pen and the stamp, the drawer under it', () => {
    const [, c, sheet, pen, stamp, box, tray, drawer] = drawn()
    expect(surface.at.x).toBe(0)
    expect(sheet!.top).toBeLessThan(c!.bottom)
    expect(box!.right).toBeLessThan(sheet!.left)
    expect(tray!.left).toBeGreaterThan(sheet!.right)
    expect(drawer!.top).toBeLessThan(sheet!.bottom)
    expect(Math.abs((drawer!.left + drawer!.right) / 2)).toBeLessThan(1e-9)
    for (const one of [pen!, stamp!]) {
      expect(one.left, one.what).toBeGreaterThan(sheet!.right)
      expect(one.bottom, one.what).toBeGreaterThan(tray!.top)
    }
    expect(stamp!.right).toBeLessThan(pen!.left)
  })

  it('stands nothing it shows over anything else, and keeps every place a hand may set a thing out at clear of it', () => {
    const shown = drawn(), room = handPlaces()
    const found: string[] = []
    for (const a of shown) for (const b of shown) if (a.what < b.what && over(a, b)) found.push(`${a.what} over ${b.what}`)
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

  it('draws the stamp, the pen and the cigar at nine tenths of their own size and more, and the holders near their own', () => {
    expect(drawnShare(press, EXTENT.stamp)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(tool, EXTENT.pen)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(cigar, EXTENT.cigar)).toBeGreaterThanOrEqual(0.9)
    expect(drawnShare(prop, EXTENT.box)).toBeGreaterThanOrEqual(0.85)
    expect(drawnShare(prop, EXTENT.tray)).toBeGreaterThanOrEqual(0.8)
  })

  it('draws a seal in the box, and one set out in the seals\' row, a finger\'s reach across and more at 1440 by 900 (44 px)', () => {
    const screen = { width: 1440, height: 900 }
    const lens = roomLens(shownBoxes(), screen)
    const a = onSurface(lens, screen, { x: 0, y: 0, z: 0 }), b = onSurface(lens, screen, { x: u, y: 0, z: 0 })
    const perMetre = Math.abs(b.x - a.x)
    expect(drawnShare(prop, EXTENT.box) * (BOX_SEAL_ROOM / 100) * perMetre).toBeGreaterThanOrEqual(44)
    expect(anchorWidth(terrace.anchors.seal, EXTENT.seal) * perMetre).toBeGreaterThanOrEqual(44)
  })

  it('lays its shelf for the whole roster where no holder has come, never larger than a seal at twice its size', () => {
    expect(TERRACE_SHELF_LAID).toBe(TERRACE_ROSTER_WAITING)
    const shelf = terrace.anchors.shelf
    expect(shelf.places).toHaveLength(TERRACE_SHELF_LAID)
    expect(shelf.room.x).toBeLessThanOrEqual(TERRACE_SHELF_MOST + 1e-12)
  })
})

// ── who sits and stands where ─────────────────────────────────────────

describe('who sits and stands where (the layout\'s rule, on the terrace)', () => {
  const header = terrace.anchors.header
  const placed = (input: Partial<RoomPlacesAsked> = {}) => sceneLayout.places({
    arrivals: ROSTER, anchors: terrace.anchors, holding: terrace, seatsOf, ...input,
  })

  it('seats the seals in the box, the tools in the tray, the rest in the drawer; sets out the header, cigar, sheet, pen and stamp', () => {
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
    for (const one of ['ashtray', 'cut', 'light', 'pairing']) expect(host(one), one).toBe('tray')
    for (const rest of ['brand', 'flavour', 'humidor', 'moment', 'ratings', 'timepiece', 'sheaf', 'photo']) expect(host(rest), rest).toBe('drawer')
    expect([...standings.values()].filter(stand => stand.anchor === DECOR_SHELF)).toEqual([])
  })

  it('where no holder has come, keeps what would sit in one on the shelf, every one at a place of its own', () => {
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    const { standings, seated } = placed({ arrivals, seatsOf: () => [] })
    expect(seated.size).toBe(0)
    const waiting = arrivals.filter(one => TERRACE_HELD.includes(one.role!)).map(one => one.name)
    expect(waiting).toHaveLength(TERRACE_ROSTER_WAITING)
    expect(waiting.map(name => standings.get(name))).toEqual(waiting.map((_, index) => ({ anchor: DECOR_SHELF, index })))
    expect(Math.max(...waiting.map(name => standings.get(name)!.index))).toBeLessThan(terrace.anchors.shelf.places!.length)
  })

  it('seats nothing on a narrow surface: everything stands', () => {
    const { seated, standings } = placed({ unseated: true })
    expect(seated.size).toBe(0)
    expect(standings.size).toBe(ROSTER.length)
  })

  it('where nothing is held, is the contract\'s own rule', () => {
    const arrivals = ROSTER.filter(one => !['box', 'tray', 'drawer'].includes(one.name))
    const bare = { ...terrace, held: [], holds: [] }
    const { standings } = sceneLayout.places({ arrivals, anchors: terrace.anchors, holding: bare, seatsOf: () => [] })
    expect(standings).toEqual(stageStandings(arrivals, terrace.anchors))
  })

  it('fits the camera with the header in the middle of the surface, at every viewport; the three in the central 60% where the surface is wider than tall', () => {
    const extents: Record<string, { x: number; y: number }> = {
      header: EXTENT.header, cigar: EXTENT.cigar, scroll: EXTENT.scroll, pen: EXTENT.pen, stamp: EXTENT.stamp,
      box: EXTENT.box, tray: EXTENT.tray, drawer: EXTENT.drawer,
    }
    const { standings } = placed()
    const byName = new Map([...standings].map(([name, stand]): [string, StageBox] => {
      const anchor = terrace.anchors[stand.anchor]
      const at = anchorPoint(anchor, stand.index)
      const width = anchorWidth(anchor, extents[name]!) * u
      return [name, { x: at.x * u, y: at.y * u, width, height: width * (extents[name]!.y / extents[name]!.x) }]
    }))
    for (const screen of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 768, height: 1024 }, { width: 375, height: 812 }]) {
      const lens = roomLens([...byName.values()], screen)
      const middle = onSurface(lens, screen, { x: 0, y: header.at.y * u, z: 0 })
      expect(Math.abs(middle.x - screen.width / 2) / screen.width, `${screen.width}`).toBeLessThan(0.02)
      if (screen.width <= screen.height) continue
      for (const name of ['header', 'cigar', 'scroll']) {
        const box = byName.get(name)!
        expect(onSurface(lens, screen, { x: box.x - box.width / 2, y: box.y, z: 0 }).x, `${screen.width} ${name}`).toBeGreaterThanOrEqual(screen.width * 0.2)
        expect(onSurface(lens, screen, { x: box.x + box.width / 2, y: box.y, z: 0 }).x, `${screen.width} ${name}`).toBeLessThanOrEqual(screen.width * 0.8)
      }
    }
  })
})

// ── the table and the terrace ─────────────────────────────────────────

describe('the table and the terrace', () => {
  const table = TERRACE_TABLE
  const tableLeft = table.x - table.wide / 2, tableRight = table.x + table.wide / 2
  const tableBottom = table.y - table.deep / 2, tableTop = table.y + table.deep / 2

  it('covers everything laid on it with a hand\'s breadth to spare all round', () => {
    const all = span([...drawn(), ...handPlaces()])
    const spare = 0.08
    expect(all.left - tableLeft).toBeGreaterThanOrEqual(spare)
    expect(tableRight - all.right).toBeGreaterThanOrEqual(spare)
    expect(all.bottom - tableBottom).toBeGreaterThanOrEqual(spare)
    expect(tableTop - all.top).toBeGreaterThanOrEqual(spare)
  })

  it('stands a low table\'s height over its tiles', () => {
    expect(table.tall).toBeGreaterThanOrEqual(0.35)
    expect(table.tall).toBeLessThanOrEqual(0.5)
  })

  /** The camera the stage stands for a screen: a reader's on a narrow one, the room's on a wide one. */
  const lensFor = (screen: { width: number; height: number }): StageLens =>
    screen.width <= screen.height ? pageLens(screen.height) : roomLens(shownBoxes(), screen)
  const SCREENS = [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 768, height: 1024 }, { width: 375, height: 812 }]

  it('is drawn away from the camera\'s eye at every viewport: its stone well under anything in the room, every point seen where it was made, its tiles short of the far plane', () => {
    // Anything in the room: an open drawer, a deep holder, a trait swapped in.
    expect(TERRACE_CLEAR).toBeGreaterThanOrEqual(0.3)
    for (const screen of SCREENS) {
      const lens = lensFor(screen)
      const eye = { x: lens.x, y: lens.y, z: lens.distance }, far = lens.distance * 4
      const k = terraceAway(eye.z, far)
      expect(k, `${screen.width}`).toBeGreaterThan(1)
      const away = (point: { x: number; y: number; z: number }) => ({
        x: eye.x + k * (point.x * u - eye.x), y: eye.y + k * (point.y * u - eye.y), z: eye.z + k * (point.z * u - eye.z),
      })
      expect(away({ x: 0, y: 0, z: table.top }).z, `${screen.width}`).toBeLessThanOrEqual(-TERRACE_CLEAR * u + 1e-6)
      expect(eye.z - away({ x: 0, y: 0, z: table.top - table.tall }).z, `${screen.width}`).toBeLessThan(far * 0.96)
      for (const point of [{ x: tableLeft, y: tableTop, z: table.top }, { x: tableRight, y: tableBottom, z: table.top }, { x: tableRight + 1, y: tableTop + 1, z: table.top - table.tall }]) {
        const was = onSurface(lens, screen, { x: point.x * u, y: point.y * u, z: point.z * u })
        const now = onSurface(lens, screen, away(point))
        expect(now.x, `${screen.width}`).toBeCloseTo(was.x, 6)
        expect(now.y, `${screen.width}`).toBeCloseTo(was.y, 6)
      }
    }
    // With no eye to stand away from, it stands where it was made.
    expect(terraceAway(0)).toBe(1)
  })

  const corners = (lens: StageLens, screen: { width: number; height: number }) => {
    const z = table.top * u
    const leftTop = onSurface(lens, screen, { x: tableLeft * u, y: tableTop * u, z })
    const rightBottom = onSurface(lens, screen, { x: tableRight * u, y: tableBottom * u, z })
    return { left: leftTop.x, top: leftTop.y, right: rightBottom.x, bottom: rightBottom.y }
  }

  it('fills every view a narrow screen has of it with stone', () => {
    for (const screen of [{ width: 375, height: 812 }, { width: 768, height: 1024 }]) {
      const edges = corners(pageLens(screen.height), screen)
      expect(edges.left, `${screen.width}`).toBeLessThan(0)
      expect(edges.right, `${screen.width}`).toBeGreaterThan(screen.width)
      expect(edges.top, `${screen.width}`).toBeLessThan(0)
      expect(edges.bottom, `${screen.width}`).toBeGreaterThan(screen.height)
    }
  })

  // Where the tree's shade may fall (its edge at its most ragged), and where
  // it surely does, full strength.
  const reach = TERRACE_CANOPY.soft + 1.25 * TERRACE_CANOPY.ragged
  const shadeBox = canopyBounds()
  const mayShade = (x: number, y: number): boolean =>
    canopyDepth(x, y) > -reach && x >= shadeBox.left && x <= shadeBox.right && y >= shadeBox.bottom && y <= shadeBox.top
  const shaded = (x: number, y: number): boolean =>
    canopyDepth(x, y) > reach && x >= shadeBox.left && x <= shadeBox.right - 0.05 && y >= shadeBox.bottom && y <= shadeBox.top - 0.05

  it('lays a tree\'s shade across the lower part of every view a narrow screen has, well under the header', () => {
    for (const screen of [{ width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      const lens = pageLens(screen.height)
      const headerY = onSurface(lens, screen, { x: 0, y: terrace.anchors.header.at.y * u, z: table.top * u }).y
      let seen = 0, full = 0, highest = Infinity
      for (let i = 0; i <= 240; i++) {
        for (let j = 0; j <= 240; j++) {
          const x = tableLeft + (i / 240) * table.wide, y = tableBottom + (j / 240) * table.deep
          const at = onSurface(lens, screen, { x: x * u, y: y * u, z: table.top * u })
          if (at.x < 0 || at.x > screen.width || at.y < 0 || at.y > screen.height) continue
          seen++
          if (shaded(x, y)) full++
          if (mayShade(x, y)) highest = Math.min(highest, at.y)
        }
      }
      expect(seen, `${screen.width}`).toBeGreaterThan(100)
      expect(full / seen, `${screen.width}`).toBeGreaterThan(0.08)
      expect(highest - headerY, `${screen.width}`).toBeGreaterThan(screen.height * 0.2)
    }
  })

  it('keeps the shade off the header, the cigar and the smoke that rises over it, five centimetres clear at its most ragged', () => {
    const header = drawn().find(place => place.what === 'header')!, cigar = drawn().find(place => place.what === 'cigar')!
    for (const place of [header, cigar]) {
      // The place, and everything over it to the table's far edge: the smoke's room.
      for (let x = place.left - 0.05; x <= place.right + 0.05; x += 0.005) {
        for (let y = place.bottom - 0.05; y <= tableTop; y += 0.005) expect(mayShade(x, y), `${place.what} ${x.toFixed(3)} ${y.toFixed(3)}`).toBe(false)
      }
    }
    // And no higher than the table's own top, the shade's picture kept clear of its edges.
    expect(shadeBox.top).toBeLessThanOrEqual(tableTop)
    expect(shadeBox.right).toBeLessThanOrEqual(tableRight)
  })

  it('fills a wide screen top to bottom, its stone past both edges, and shows the terrace past its ends, the tiles running on past every edge', () => {
    for (const screen of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
      const lens = roomLens(shownBoxes(), screen)
      const edges = corners(lens, screen)
      // Not a sliver of the frame at the top or the bottom: the stone runs on past both.
      const stone = (y: number) => onSurface(lens, screen, { x: 0, y: y * u, z: table.top * u }).y
      expect(stone(tableTop - table.frame), `${screen.width}`).toBeLessThan(-screen.height * 0.03)
      expect(stone(tableBottom + table.frame), `${screen.width}`).toBeGreaterThan(screen.height * 1.03)
      expect(edges.left, `${screen.width}`).toBeGreaterThan(screen.width * 0.03)
      expect(edges.right, `${screen.width}`).toBeLessThan(screen.width * 0.97)
      // Each side shows a joint running down it, clear of the table and the
      // screen's edge, so the clay reads as tiles and never as planks (the
      // tiles' joints lie on every tile's width, the picture held to the ground).
      const joints = Array.from({ length: 41 }, (_, n) => (n - 20) * TERRACE_PAVING.tile)
        .map(x => onSurface(lens, screen, { x: x * u, y: 0, z: (table.top - table.tall) * u }).x)
      expect(joints.some(x => x > 8 && x < edges.left - 8), `${screen.width} left`).toBe(true)
      expect(joints.some(x => x > edges.right + 8 && x < screen.width - 8), `${screen.width} right`).toBe(true)
      const floor = (table.top - table.tall) * u
      const half = TERRACE_PAVING.reach / 2
      const far = onSurface(lens, screen, { x: (table.x - half) * u, y: (table.y + half) * u, z: floor })
      const near = onSurface(lens, screen, { x: (table.x + half) * u, y: (table.y - half) * u, z: floor })
      expect(far.x).toBeLessThan(0)
      expect(far.y).toBeLessThan(0)
      expect(near.x).toBeGreaterThan(screen.width)
      expect(near.y).toBeGreaterThan(screen.height)
    }
  })
})

// ── the pictures ──────────────────────────────────────────────────────

/** Relative luminance of each texel (WCAG), from its sRGB bytes, each
 *  first scaled by `shown` (what the screen does to an unlit picture). */
const lumOfBytes = (bytes: Uint8Array, shown = 1): Float32Array => {
  const out = new Float32Array(bytes.length / 4)
  const lin = (c: number): number => { const s = Math.min(255, c * shown) / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  for (let i = 0; i < out.length; i++) out[i] = 0.2126 * lin(bytes[i * 4]!) + 0.7152 * lin(bytes[i * 4 + 1]!) + 0.0722 * lin(bytes[i * 4 + 2]!)
  return out
}
const lumOf = (picture: TerracePicture): Float32Array => lumOfBytes(picture.albedo)
const quantile = (values: Float32Array, q: number): number => {
  const sorted = Float32Array.from(values).sort()
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!
}

describe('the pictures the table and the terrace are painted with', () => {
  const look = lookWith(terrace.look)
  const stone = paintStone(look)
  const paving = paintPaving(look)
  const light = bakeOf(terrace.light, look, terrace.exposure)
  /** What the screen does to an unlit picture's bytes: the room's exposure, on the two-point-two curve. */
  const shown = terrace.exposure ** (1 / 2.2)

  it('are painted the same each time, opaque, at their size', () => {
    expect(stone.size).toBe(TERRACE_STONE_SIZE)
    expect(paving.size).toBe(TERRACE_PICTURE_SIZE)
    expect(Buffer.from(paintStone(lookWith(terrace.look)).albedo).equals(Buffer.from(stone.albedo))).toBe(true)
    expect(Buffer.from(paintPaving(lookWith(terrace.look)).albedo).equals(Buffer.from(paving.albedo))).toBe(true)
    for (const picture of [stone, paving]) {
      let opaque = true
      for (let i = 3; i < picture.albedo.length; i += 4) if (picture.albedo[i] !== 255) opaque = false
      expect(opaque).toBe(true)
      expect(picture.relief.every(level => level >= 0 && level <= 1)).toBe(true)
    }
  })

  it('make the stone as pale as the page\'s ground, so a quiet caption and the smoke read over it as on the desk, and short of the plate, painted and as the screen shows it', () => {
    for (const levels of [lumOf(stone), lumOfBytes(bake(stone, 0.6 / TERRACE_STONE_SIZE, 0.0015, light), shown)]) {
      expect(Math.abs(quantile(levels, 0.5) - luminance(LOOK.ground))).toBeLessThan(0.02)
      expect(quantile(levels, 0.02)).toBeGreaterThanOrEqual(0.8)
      expect(quantile(levels, 0.98)).toBeLessThan(luminance(LOOK.plate) - 0.03)
    }
  })

  it('make the stone travertine: its beds run across it, so a row is far more alike along itself than a column is down', () => {
    const levels = lumOf(stone), size = stone.size
    let along = 0, down = 0
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        along += Math.abs(levels[y * size + x]! - levels[y * size + ((x + 8) % size)]!)
        down += Math.abs(levels[y * size + x]! - levels[((y + 8) % size) * size + x]!)
      }
    }
    expect(down).toBeGreaterThan(along * 1.3)
  })

  it('make the tiles fired clay, well darker than the stone, their mortar paler than they are, and nothing near black', () => {
    const levels = lumOf(paving)
    expect(quantile(levels, 0.5)).toBeGreaterThanOrEqual(0.15)
    expect(quantile(levels, 0.5)).toBeLessThan(0.45)
    expect(quantile(levels, 0.995)).toBeGreaterThan(quantile(levels, 0.5) + 0.1)
    expect(quantile(levels, 0.5)).toBeLessThan(quantile(lumOf(stone), 0.5))
    expect(quantile(levels, 0)).toBeGreaterThan(0.08)
    let warmth = 0
    for (let i = 0; i < paving.albedo.length; i += 4) warmth += paving.albedo[i]! - paving.albedo[i + 2]!
    expect(warmth / (paving.albedo.length / 4)).toBeGreaterThan(10)
    // And as the screen shows them, lit.
    expect(quantile(lumOfBytes(bake(paving, (TERRACE_PAVING.tile * TERRACE_PAVING.across) / TERRACE_PICTURE_SIZE, 0.004, light), shown), 0)).toBeGreaterThan(0.08)
  })

  it('lay the tree\'s shade as a mask, its strength in the alpha alone, the same each time, with flecks of sun through it', () => {
    const fall = lightRig(terrace, look).fall(1)
    const mask = paintCanopy(fall, 2)
    expect(mask.length).toBe(TERRACE_PICTURE_SIZE * TERRACE_PICTURE_SIZE * 4)
    expect(Buffer.from(paintCanopy(fall, 2)).equals(Buffer.from(mask))).toBe(true)
    let strong = 0, flecks = 0
    const box = canopyBounds(), size = TERRACE_PICTURE_SIZE
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const at = (j * size + i) * 4
        expect(mask[at]! + mask[at + 1]! + mask[at + 2]!).toBe(765)
        const x = box.left + ((i + 0.5) / size) * (box.right - box.left), y = box.top - ((j + 0.5) / size) * (box.top - box.bottom)
        if (mask[at + 3]! > 200) strong++
        // Deep in the shade and nearly clear: the sun through a gap.
        if (canopyDepth(x, y) > 0.08 && x < box.right - 0.06 && mask[at + 3]! < 60) flecks++
      }
    }
    expect(strong / (size * size)).toBeGreaterThan(0.2)
    expect(flecks).toBeGreaterThan(40)
  })

  it('lay the shade only where a leaf\'s shade falls: every texel of it that shows lies in one of its strips, and the strips leave a fifth of its picture undrawn', () => {
    const mask = paintCanopy(lightRig(terrace, look).fall(1), 2)
    const strips = canopyStrips(), box = canopyBounds(), size = TERRACE_PICTURE_SIZE
    const within = (x: number, y: number) => strips.some(r => x >= r.x0 - 1e-9 && x <= r.x1 + 1e-9 && y >= r.y0 - 1e-9 && y <= r.y1 + 1e-9)
    let outside = 0
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        if (mask[(j * size + i) * 4 + 3]! === 0) continue
        const x = box.left + ((i + 0.5) / size) * (box.right - box.left), y = box.top - ((j + 0.5) / size) * (box.top - box.bottom)
        if (!within(x, y)) outside++
      }
    }
    expect(outside).toBe(0)
    let area = 0
    for (const r of strips) area += (r.x1 - r.x0) * (r.y1 - r.y0)
    expect(area / ((box.right - box.left) * (box.top - box.bottom))).toBeLessThan(0.82)
  })
})

describe('the light the stone and the tiles are painted lit by', () => {
  const look = lookWith(terrace.look)
  const light = bakeOf(terrace.light, look, terrace.exposure)
  const shown = terrace.exposure ** (1 / 2.2)
  /** A plain grey picture, flat, or with one joint sunk across it (`across`) or down it. */
  const plain = (joint?: 'across' | 'down'): TerracePicture => {
    const size = 32
    const albedo = new Uint8Array(size * size * 4).fill(200), relief = new Float32Array(size * size).fill(0.7)
    for (let i = 3; i < albedo.length; i += 4) albedo[i] = 255
    if (joint) for (let n = 0; n < size; n++) relief[joint === 'across' ? 16 * size + n : n * size + 16] = 0.1
    return { size, albedo, relief }
  }
  const green = (bytes: Uint8Array, x: number, y: number): number => bytes[(y * 32 + x) * 4 + 1]!

  it('shows a flat stretch at its own brightness, as the screen develops it', () => {
    const levels = lumOfBytes(bake(plain(), 0.002, 0.004, light), shown)
    const own = lumOfBytes(plain().albedo)[0]!
    expect(Math.abs(levels[0]! - own)).toBeLessThan(0.01)
  })

  it('darkens a sunk joint on the side away from the sun: a joint across on its upper edge, a joint down on its left (V4)', () => {
    const across = bake(plain('across'), 0.002, 0.004, light), flat = green(across, 8, 4)
    expect(green(across, 8, 15)).toBeLessThan(flat - 6)
    expect(green(across, 8, 17)).toBeGreaterThan(green(across, 8, 15) + 10)
    const down = bake(plain('down'), 0.002, 0.004, light)
    expect(green(down, 15, 8)).toBeLessThan(flat - 6)
    expect(green(down, 17, 8)).toBeGreaterThan(green(down, 15, 8) + 10)
  })
})

// ── made, with a lent library that only writes down what it was asked ─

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
  destroyed = 0
  constructor(options: { parent?: Node3D } = {}) { options.parent?.addChild(this) }
  addChild(child: Node3D): Node3D { child.removeFromParent(); child.parent = this; this.children.push(child); return child }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class CubeGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  constructor(readonly options: Record<string, unknown> = {}) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class Camera3D extends Node3D { far = 0 }
class Mesh3D extends Node3D {
  geometry: Geometry3D
  material: Made
  constructor(options: { geometry: Geometry3D; material: Made; parent?: Node3D }) {
    super(options)
    this.geometry = options.geometry
    this.material = options.material
  }
}
class Texture {
  destroyed = 0
  constructor(readonly options: { source: unknown }) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}
const lent = {
  pixi: { Texture, BufferImageSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, CubeGeometry, Material3D, PhongMaterial, FlatMaterial, Camera3D },
} as unknown as DecorContext

const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const named = (node: unknown, label: string): Mesh3D | undefined => meshesOf(node).find(mesh => mesh.label === label)
/** Whether a mesh shows its picture yet. */
const pictured = (mesh: Mesh3D | undefined): boolean => mesh?.material.options['baseColorTexture'] instanceof Texture

describe('the terrace, made', () => {
  // jsdom has canvases and no WebGL: the device is asked, and has nothing
  // optional (the materials kit's plain road).
  beforeEach(() => {
    madeThings = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('conforms with the libraries lent: it is made, and let go twice', () => {
    expect(conformSetting(terrace, terraceFixtures, { context: lent })).toEqual([])
  })

  it('is made in metres under a node scaled to the world, every mesh drawn and never picked, and lets everything go', () => {
    const made = makeTerraceScenery(lent, terrace)
    const node = made.node as unknown as Node3D
    expect(node.scale.x).toBe(WORLD_PER_METRE)
    const meshes = meshesOf(node)
    // The tiles, the layers of the shade under the table, its shadow, the stone and the four teak boards.
    expect(meshes.length).toBeGreaterThanOrEqual(7)
    for (const mesh of meshes) expect(mesh.eventMode).toBe('none')
    // The tiles first, the shade and the shadow on them, the table last.
    expect(node.children[0]).toBeInstanceOf(Mesh3D)
    expect(node.children.map(child => child.label)).toEqual(['terrace:paving', '', 'terrace:shadow', 'terrace:table'])
    // Every surface drawn as the screen shows it, lit as it was painted: no lamp is asked to light the stone or the tiles.
    for (const mesh of meshesOf(node)) if (mesh.label === 'terrace:stone' || mesh.label === 'terrace:paving') expect(mesh.material).toBeInstanceOf(FlatMaterial)
    expect(node.children[0]!.position.z).toBeCloseTo(TERRACE_TABLE.top - TERRACE_TABLE.tall, 9)
    expect(node.children[3]!.position.z).toBeCloseTo(TERRACE_TABLE.top, 9)
    made.dispose()
    made.dispose()
    expect(madeThings.length).toBeGreaterThan(0)
    for (const thing of madeThings) expect(thing.destroyed, thing.constructor.name).toBeGreaterThanOrEqual(1)
    expect(node.destroyed).toBe(1)
  })

  it('stays inside an artifact\'s budget: under 8 MB of pictures and 20,000 triangles', () => {
    const made = makeTerraceScenery(lent, terrace)
    expect(made.textureBytes).toBeGreaterThan(0)
    expect(made.textureBytes).toBeLessThan(8 * 1024 * 1024)
    expect(made.triangles).toBeLessThan(20_000)
    made.dispose()
  })

  it('draws no tile where the table hides it, and every tile it draws round it', () => {
    const t = TERRACE_TABLE
    const strips = pavingStrips()
    expect(strips).toHaveLength(4)
    const inside = (x: number, y: number) => strips.some(r => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)
    // Under the table, short of its edge: none.
    expect(inside(t.x, t.y)).toBe(false)
    expect(inside(t.x - t.wide / 2 + 0.03, t.y + t.deep / 2 - 0.03)).toBe(false)
    // Round it, to the reach: every one.
    for (const [x, y] of [[t.x - t.wide / 2 - 0.01, t.y], [t.x + t.wide / 2 + 0.01, t.y], [t.x, t.y + t.deep / 2 + 0.01], [t.x, t.y - t.deep / 2 - 0.01], [t.x - 3.5, t.y + 3.5], [t.x + 3.5, t.y - 3.5]] as const) {
      expect(inside(x, y), `${x} ${y}`).toBe(true)
    }
    // The strips do not lie over one another.
    let area = 0
    for (const r of strips) area += (r.x1 - r.x0) * (r.y1 - r.y0)
    const reach = TERRACE_PAVING.reach
    const hole = (t.wide - 0.04) * (t.deep - 0.04)
    expect(area).toBeCloseTo(reach * reach - hole, 6)
  })

  it('paints after it is made, a picture a step from its second, each surface its own colour lit until then; once painted, the page keeps the pictures', async () => {
    vi.resetModules()
    const fresh = await import('./terrace-scenery.js')
    const made = fresh.makeTerraceScenery(lent, terrace)
    const stone = named(made.node, 'terrace:stone')!, paving = named(made.node, 'terrace:paving')!
    const boards = meshesOf(made.node).filter(mesh => !mesh.label && mesh.parent?.label === 'terrace:table')
    expect(boards).toHaveLength(4)
    const plainTeak = boards[0]!.material
    expect(plainTeak).toBeInstanceOf(FlatMaterial)
    // Nothing painted while it is made but the shadows' small masks: no wood, no stone, no tiles.
    const widths = madeThings.filter(thing => thing instanceof Texture).map(texture => Number((texture as Texture).options.source instanceof BufferImageSource ? ((texture as Texture).options.source as BufferImageSource).options['width'] : Infinity))
    expect(Math.max(0, ...widths)).toBeLessThanOrEqual(64)
    const plainStone = stone.material
    expect(plainStone).toBeInstanceOf(FlatMaterial)
    expect(pictured(stone)).toBe(false)
    expect(pictured(paving)).toBe(false)
    expect(named(made.node, 'terrace:canopy')).toBeUndefined()
    // Nothing on the first step: the room's first frame is the room's.
    for (let step = 1; step < TERRACE_PAINT_STEP; step++) made.update!(1 / 60, step / 60)
    expect(pictured(paving)).toBe(false)
    let steps = TERRACE_PAINT_STEP - 1
    const teakIn = (): boolean => boards.every(board => board.material !== plainTeak)
    while (!(pictured(stone) && pictured(paving) && named(made.node, 'terrace:canopy') && teakIn()) && steps < 20) made.update!(1 / 60, ++steps / 60)
    expect(steps).toBeLessThan(20)
    expect(pictured(stone) && pictured(paving)).toBe(true)
    expect((plainStone as unknown as Made).destroyed).toBe(1)
    expect((plainTeak as unknown as Made).destroyed).toBe(1)
    expect(new Set(boards.map(board => board.material)).size).toBe(1)
    expect(named(made.node, 'terrace:canopy')!.material.options['alpha']).toBe(TERRACE_CANOPY.alpha)
    // A room made now is pictured at once.
    const again = fresh.makeTerraceScenery(lent, terrace)
    expect(pictured(named(again.node, 'terrace:stone'))).toBe(true)
    expect(named(again.node, 'terrace:canopy')).toBeDefined()
    made.dispose()
    again.dispose()
    for (const thing of madeThings) expect(thing.destroyed, thing.constructor.name).toBeGreaterThanOrEqual(1)
  }, 30_000)

  it('lets its own colours go when it is let go before it is painted', () => {
    const made = makeTerraceScenery(lent, terrace)
    made.dispose()
    for (const thing of madeThings) expect(thing.destroyed, thing.constructor.name).toBeGreaterThanOrEqual(1)
    // And a step after does nothing.
    expect(() => made.update!(1 / 60, 1)).not.toThrow()
  })

  it('stands itself away from the camera\'s eye each step, the stone `TERRACE_CLEAR` under the room\'s plane, every point where the camera saw it', () => {
    const made = makeTerraceScenery(lent, terrace)
    const node = made.node as unknown as Node3D
    // No camera beside it: it stands as it was made.
    made.update!(1 / 60, 0)
    expect(node.scale.x).toBe(WORLD_PER_METRE)
    const root = new Node3D(), camera = new Camera3D()
    root.addChild(camera)
    root.addChild(node)
    for (const screen of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
      const lens = screen.width < screen.height ? pageLens(screen.height) : roomLens(shownBoxes(), screen)
      camera.position.set(lens.x, lens.y, lens.distance)
      camera.far = lens.distance * 4
      made.update!(1 / 60, 1)
      const k = terraceAway(lens.distance, camera.far)
      expect(node.scale.x).toBeCloseTo(WORLD_PER_METRE * k, 9)
      expect(node.scale.z).toBeCloseTo(WORLD_PER_METRE * k, 9)
      const stoneZ = node.position.z + node.scale.z * TERRACE_TABLE.top
      expect(stoneZ).toBeCloseTo(-TERRACE_CLEAR * u, 6)
      const corner = { x: TERRACE_TABLE.x + TERRACE_TABLE.wide / 2, y: TERRACE_TABLE.y - TERRACE_TABLE.deep / 2 }
      const was = onSurface(lens, screen, { x: corner.x * u, y: corner.y * u, z: TERRACE_TABLE.top * u })
      const now = onSurface(lens, screen, { x: node.position.x + node.scale.x * corner.x, y: node.position.y + node.scale.y * corner.y, z: stoneZ })
      expect(now.x).toBeCloseTo(was.x, 6)
      expect(now.y).toBeCloseTo(was.y, 6)
    }
    made.dispose()
  })

  it('is made fresh each time a room is made', () => {
    const one = terrace.make!(lent), two = terrace.make!(lent)
    expect(one.node === two.node).toBe(false)
    one.dispose(); two.dispose()
  })
})

// ── its bee ───────────────────────────────────────────────────────────

/** The hive's IoC as far as a bee asks of it. */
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

describe('the terrace\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>
  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })
  afterEach(() => { Reflect.deleteProperty(window, 'ioc') })

  it('adds the terrace to the registry under its word, and registers itself', async () => {
    const bee = await import('./terrace.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    expect(registry.settings()).toEqual([TERRACE_NAME])
    expect(registry.setting(TERRACE_NAME)?.name).toBe(TERRACE_NAME)
    expect(ioc.get('@revolucionstyle.com/TerraceSettingDrone')).toBeInstanceOf(bee.TerraceSettingDrone)
  }, 30_000)
})
