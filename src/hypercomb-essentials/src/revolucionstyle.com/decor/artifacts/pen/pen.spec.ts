// revolucionstyle.com/decor/artifacts/pen/pen.spec.ts
//
// THE FOUNTAIN PEN, AS AN ARTIFACT DIRECTORY (plan 5.1, 9.2). It states what
// the contract asks (a role, a schema, a still, fixtures) and conforms; its
// inks are the look's; its shapes keep the budget and are the parts asked
// for (a nib with a breather hole and a slit, an ink window of glass between
// gilt bars, a cap that rests beside or posted, a tray made for the pen and
// its cap beside it); its words are a sound fragment in every locale; its bee
// offers the word with its role and brings the pen only when the registry is
// asked to; and nothing in the directory reaches into another artifact or
// holds a colour of its own.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down what
// it was asked (as the cigar's spec does): it conforms with a lent context;
// a press in the room asks to write and a second sets it down; one press
// deeper its ink, its nib and its cap each change and are kept on its tile,
// and those parts are listed with their words; a value its field refuses
// changes nothing; it is taken in the hand and let go; less motion makes
// every move arrive at once and drops the hop; a change of place makes it
// again; and letting it go twice is safe. What it looks like is proved by
// stills (the W1-24 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorAsk, type DecorContext, type DecorValue } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, KEY_FROM, LOOK, MATERIAL_TINT, MOTION, TIERS, contrast, mapData, toNumber } from '../../look/journal-look.js'
import { shadowFall } from '../../look/light.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { MATERIAL_MAP_SIZE } from '../../look/materials.js'
import {
  HELD_SHADOW, LACQUER, PEN_INK_TINT, PEN_PART_LABEL, PEN_REST, PEN_SCHEMA, STREAK_REACH, TRAY_TIER, WINDOW_MAP, WINDOW_SLOT,
  heldShadowAt, makePen, paintWindow, penDecor, penTones, windowSlotAt, writeStreak, type PenInstance, type PenProps,
} from './pen-decor.js'
import {
  BODY_RINGS, BREATHER, CAP, LIFT_HEIGHT, NIB, PEN, PEN_CAPS, PEN_INKS, PEN_NIBS, REST_TURN, RIM_REST, SLIT, TRAY, WINDOW,
  capBeside, capPose, capPosted, nibArrays, nibHalf, onDesk, paintNib, penPose, penRoom, penShapes, place, radiusAt, trayFootprint, triangles,
  CAP_SHELL,
} from './pen-shape.js'
import { penFixtures } from './pen.fixtures.js'
import { PEN_KEYS, penChangeKey, penChoiceKey, penDescribed, penEnglish, penWord } from './pen-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/PenDecorDrone'

/** CT10: what one artifact may draw. */
const TRIANGLE_BUDGET = 20_000

/** The hive's IoC as far as a bee asks of it: the first registration of a
 *  key wins, and `whenReady` waits for a key that is not there yet. */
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

/** The modules a source runs at load: every value `import`/`export … from`
 *  and every bare `import '…'`. Type-only imports are erased and left out. */
function loadedAtLoad(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const out: string[] = []
  for (const m of code.matchAll(/^\s*(import|export)\s+(type\s+)?([^'"]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[2]) continue
    const named = /^\{([^}]*)\}$/.exec(m[3]!.trim())
    const typesOnly = m[1] === 'import' && !!named
      && named[1]!.split(',').map(part => part.trim()).filter(Boolean).every(part => part.startsWith('type '))
    if (!typesOnly) out.push(m[4]!)
  }
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) out.push(m[1]!)
  return out
}

/** Every module a source names, at load or later. */
const named = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(m => m[1]!)

const sourcesHere = (): string[] =>
  (readdirSync(here, { recursive: true }) as string[]).filter(name => name.endsWith('.ts')).map(name => join(here, name))

const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words

// ── what it states ────────────────────────────────────────────────────

describe('the pen', () => {
  it('states its role, its schema, its depth and its still, and conforms with its fixtures', () => {
    expect(penDecor.name).toBe('pen')
    expect(penDecor.role).toBe('tool')
    expect(decorRole(penDecor)).toBe('tool')
    expect(Object.keys(penDecor.schema).sort()).toEqual(['cap', 'ink', 'nib'])
    expect(decorDefaults(PEN_SCHEMA)).toEqual({ ink: 'sepia', nib: 'medium', cap: 'beside' })
    // Its depth is its own word: one press deeper it is shown alone and whole.
    expect(penDecor.depth).toBe('pen')
    expect(penDecor.still).toEqual({ at: 2 })
    expect(penDecor.aspect).toBeUndefined()
    expect(conformDecor(penDecor, penFixtures)).toEqual([])
  })

  it('shows every ink, every nib and both places for its cap among its fixtures', () => {
    const shown = (field: 'ink' | 'nib' | 'cap'): string[] =>
      [...new Set(penFixtures.map(fixture => ({ ...decorDefaults(PEN_SCHEMA), ...fixture.props })[field]))].sort()
    expect(shown('ink')).toEqual([...PEN_INKS].sort())
    expect(shown('nib')).toEqual([...PEN_NIBS].sort())
    expect(shown('cap')).toEqual([...PEN_CAPS].sort())
  })

  it('never sways on its own, and faces the front from a little above', () => {
    expect(PEN_REST).toEqual({ yaw: 0, pitch: 0.22, sway: 0 })
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(penDecor.labelKey).toBe(PEN_KEYS.label)
    expect(penDecor.hintKey).toBe(PEN_KEYS.hint)
    expect(penDecor.label).toBe('a fountain pen')
    expect(penDecor.hint).toBe(penEnglish(PEN_KEYS.hint))
    expect(penDecor.hint).toMatch(/^Press the pen to write/)
  })
})

// ── its inks are the look's ───────────────────────────────────────────

describe('the pen\'s colours', () => {
  it('fills with the look\'s pen inks, each body text on paper', () => {
    expect(Object.keys(PEN_INK_TINT).sort()).toEqual([...PEN_INKS].sort())
    const inks = Object.values(MATERIAL_TINT.ink)
    for (const ink of PEN_INKS) {
      const tone = penTones(LOOK, ink).ink
      expect(inks).toContain(tone)
      expect(contrast(tone, LOOK.plate), ink).toBeGreaterThanOrEqual(4.5)
    }
    // As it comes, it writes in the hand's own loud ink.
    expect(penTones(LOOK, 'sepia').ink).toBe(LOOK.inkLoud)
  })

  it('is lacquered in the room\'s house red, so the evening paints its own', () => {
    const evening = { ...LOOK, nameRed: MATERIAL_TINT.ink.oxblood }
    expect(penTones(LOOK, 'sepia').lacquer).toBe(LOOK.nameRed)
    expect(penTones(evening, 'sepia').lacquer).toBe(evening.nameRed)
  })

  it('shows its ink through three long slots of glass between gilt bars, each with a glint along its lit edge', () => {
    const tones = penTones(LOOK, 'blue-black')
    const { albedo, metal } = paintWindow(tones)
    const { width, height } = WINDOW_MAP
    const at = (column: number, row: number): [number, number, number, number] => {
      const i = (row * width + column) * 4
      return [albedo[i]!, albedo[i + 1]!, albedo[i + 2]!, albedo[i + 3]!]
    }
    const hex = (tone: readonly number[]): string => '#' + tone.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')
    // Round the band, half way along it: the slots are glass (no metal), the bars gilt (all metal).
    const row = Math.floor(height / 2)
    let slots = 0
    for (let column = 0; column < width; column++) {
      const glass = metal[(row * width + column) * 4 + 2] === 0
      const before = metal[(row * width + ((column + width - 1) % width)) * 4 + 2] === 0
      if (glass && !before) slots++
    }
    expect(slots).toBe(WINDOW.slots)
    // The slot facing up shows the ink as it is at its middle, and the bar the brass.
    const facing = Math.floor(WINDOW.facing * width)
    expect(hex(at(facing, row))).toBe(MATERIAL_TINT.ink.blueBlack)
    const bar = Math.floor((WINDOW.facing + 0.5 / WINDOW.slots) * width)
    expect(hex(at(bar, row))).toBe(MATERIAL_TINT.brass.base)
    expect(metal[(row * width + bar) * 4 + 2]).toBe(255)
    // Every texel is opaque, and its finish is the metal map's (green: roughness, blue: metalness).
    for (let i = 3; i < albedo.length; i += 4) expect(albedo[i]).toBe(255)
    expect(hex([metal[(row * width + facing) * 4]!, metal[(row * width + facing) * 4 + 1]!, metal[(row * width + facing) * 4 + 2]!])).toBe(mapData(0, 0.08, 0))
    // A glint runs along the lit long edge of each slot, and never along the other.
    const glint = toNumber(tones.windowGlint)
    const near = (tone: readonly number[]): boolean => Math.hypot(tone[0]! - (glint >> 16 & 255), tone[1]! - (glint >> 8 & 255), tone[2]! - (glint & 255)) < 60
    const lit: number[] = [], unlit: number[] = []
    for (let column = 0; column < width; column++) {
      const across = ((column + 0.5) / width - WINDOW.facing) * 2 * Math.PI * WINDOW.radius
      const slot = windowSlotAt(across, 0)
      if (slot.distance >= 0) continue
      if (near(at(column, row))) (slot.side > 0 ? lit : unlit).push(column)
    }
    expect(lit.length).toBeGreaterThanOrEqual(WINDOW.slots)
    expect(unlit).toEqual([])
    expect(WINDOW_SLOT.glint.to).toBeLessThan(WINDOW_SLOT.wall)
  })

  it('tells each ink from the others through the window, and an oxblood fill from the lacquer by its gilt', () => {
    const middle = (ink: (typeof PEN_INKS)[number]): string => {
      const { albedo } = paintWindow(penTones(LOOK, ink))
      const i = (Math.floor(WINDOW_MAP.height / 2) * WINDOW_MAP.width + Math.floor(WINDOW.facing * WINDOW_MAP.width)) * 4
      return '#' + [albedo[i]!, albedo[i + 1]!, albedo[i + 2]!].map(v => v.toString(16).padStart(2, '0')).join('')
    }
    const seen = PEN_INKS.map(middle)
    expect(new Set(seen).size).toBe(PEN_INKS.length)
    // Oxblood is the house red the barrel is lacquered in: the gilt frame is what sets it off.
    expect(middle('oxblood')).toBe(penTones(LOOK, 'oxblood').lacquer)
    expect(contrast(penTones(LOOK, 'oxblood').windowFrame, penTones(LOOK, 'oxblood').lacquer)).toBeGreaterThan(3)
  })

  it('keeps its lacquer deep: smooth, a thin coat, and a weak reflection of the room in its colour', () => {
    expect(LACQUER.roughness).toBeLessThanOrEqual(0.25)
    expect(LACQUER.coat).toBeGreaterThanOrEqual(0.5)
    expect(LACQUER.coat).toBeLessThanOrEqual(0.6)
    expect(LACQUER.specular).toBeLessThan(1)
  })
})

// ── its shapes ────────────────────────────────────────────────────────

describe('the pen\'s shapes', () => {
  it('keeps within the triangle budget at every tier, in its tray and bare', () => {
    for (const tier of TIERS) {
      for (const nib of PEN_NIBS) {
        for (const trayed of [true, false]) {
          const shapes = penShapes(nib, tier, trayed)
          expect(triangles(shapes), `${tier} ${nib} ${trayed ? 'in its tray' : 'bare'}`).toBeLessThan(TRIANGLE_BUDGET)
          expect(!!shapes.tray).toBe(trayed)
        }
      }
    }
    // The finest it draws, for the record.
    expect(triangles(penShapes('medium', 'high', true))).toBeLessThan(12_000)
  })

  it('paints its tray\'s grain no finer than the middle size, so its making keeps to its time', () => {
    for (const tier of TIERS) expect(MATERIAL_MAP_SIZE[TRAY_TIER[tier]], tier).toBeLessThanOrEqual(MATERIAL_MAP_SIZE.mid)
    expect(TRAY_TIER.low).toBe('low')
  })

  it('has a nib whose face looks up out of the desk, narrowing to its tip', () => {
    const nib = nibArrays('medium', 20, 10)
    const cols = 11
    // The middle of the face, half way down: its normal points up (+z).
    const middle = (10 * cols + 5) * 3
    expect(nib.normals[middle + 2]!).toBeGreaterThan(0.9)
    for (const grade of PEN_NIBS) {
      expect(nibHalf(1, grade)).toBeLessThan(nibHalf(0.5, grade))
      expect(nibHalf(0.5, grade)).toBeLessThan(nibHalf(0.1, grade))
    }
    // The grades end wider in their order.
    const tips = PEN_NIBS.map(grade => nibHalf(1, grade))
    expect([...tips].sort((a, b) => a - b)).toEqual(tips)
  })

  it('cuts the breather hole and the slit clean through the nib, and nowhere else', () => {
    const size = 128
    const { albedo, relief } = paintNib('medium', size, { face: [200, 170, 100], line: [120, 90, 40], deep: [70, 50, 20] })
    const alphaAt = (x: number, y: number): number => {
      // x along the nib in cm, y across it in cm: the texel there.
      const u = x / NIB.length
      const row = Math.min(size - 1, Math.floor(u * size))
      const v = y / nibHalf(u, 'medium')
      const column = Math.min(size - 1, Math.floor(((v + 1) / 2) * size))
      return albedo[(row * size + column) * 4 + 3]!
    }
    const hole = BREATHER.at * NIB.length
    expect(alphaAt(hole, 0)).toBe(0)
    expect(alphaAt(hole + 0.6, 0)).toBe(0)
    expect(alphaAt(NIB.length - 0.1, 0)).toBe(0)
    // Beside the slit, and on the shoulders, it is solid gilt.
    expect(alphaAt(hole + 0.6, SLIT.half + 0.05)).toBe(255)
    expect(alphaAt(0.2, 0.3)).toBe(255)
    expect(alphaAt(hole - BREATHER.radius - 0.08, 0)).toBe(255)
    // Its engraving is cut into it.
    expect(Math.min(...relief)).toBeLessThan(0.4)
    expect(Math.max(...relief)).toBeGreaterThan(0.6)
  })

  it('lies in a tray made for it and its cap beside it, the pair in the middle, the same room left all round', () => {
    const tray = trayFootprint()
    /** Where a desk point is in the tray's own frame: along it and across it, from its middle. */
    const inTray = (point: { x: number; y: number }): { along: number; across: number } => {
      const dx = point.x - tray.centre.x, dy = point.y - tray.centre.y
      return { along: dx * Math.cos(-tray.turn) - dy * Math.sin(-tray.turn), across: dx * Math.sin(-tray.turn) + dy * Math.cos(-tray.turn) }
    }
    const lying = penPose(0, 0, 0)
    const end = inTray(onDesk(lying, { x: 0, y: 0, z: 0 })), tip = inTray(onDesk(lying, { x: PEN.length, y: 0, z: 0 }))
    const crown = inTray(place(capBeside(), { x: 0, y: 0, z: 0 })), mouth = inTray(place(capBeside(), { x: CAP.length, y: 0, z: 0 }))
    // Along: the pen spans it, with the same room at each end; the cap beside lies within.
    const room = (tray.length - PEN.length) / 2
    expect(room).toBeGreaterThan(TRAY.rim)
    for (const along of [Math.abs(end.along), Math.abs(tip.along)]) expect(along).toBeCloseTo(PEN.length / 2, 6)
    for (const along of [crown.along, mouth.along]) expect(Math.abs(along)).toBeLessThan(tray.length / 2 - room)
    // Across: the pen's side and the cap's side are as far from their rims.
    const penEdge = Math.abs(end.across) + PEN.radius, capEdge = Math.abs(crown.across) + CAP.radius
    expect(tray.width / 2 - penEdge).toBeCloseTo(tray.width / 2 - capEdge, 6)
    expect(Math.sign(end.across)).not.toBe(Math.sign(crown.across))
    // It is never made longer for a posted cap.
    expect(tray.length).toBeLessThan(PEN.length - CAP.posted)
  })

  it('posted in its tray, reaches its cap over the rim and lies tipped on it, as a real pen does', () => {
    const tray = trayFootprint()
    const posted = penPose(0, 0, 1, 0, true)
    expect(RIM_REST.tilt).toBeGreaterThan(0)
    expect(RIM_REST.tilt).toBeLessThan(0.1)
    expect(posted.tilt).toBeCloseTo(RIM_REST.tilt, 9)
    // It rests on the gilt ring where the barrel meets the section...
    const ring = BODY_RINGS[1]!, ringAt = (ring[0]!.x + ring[ring.length - 1]!.x) / 2
    const onRing = onDesk(posted, { x: ringAt, y: 0, z: 0 }).z
    expect(onRing).toBeCloseTo(Math.max(...ring.map(one => one.r)), 3)
    // ...and its cap's underside on the rim's top, where the cap reaches past the tray's end.
    const over = -(TRAY.margin + TRAY.rim) + 0.12
    const underside = onDesk(posted, { x: over, y: 0, z: 0 }).z - radiusAt(CAP_SHELL, over - CAP.posted)
    expect(underside).toBeCloseTo(TRAY.above, 3)
    const crown = place(capPosted(posted), { x: 0, y: 0, z: 0 })
    const dx = crown.x - tray.centre.x, dy = crown.y - tray.centre.y
    expect(Math.abs(dx * Math.cos(-tray.turn) - dy * Math.sin(-tray.turn))).toBeGreaterThan(tray.length / 2)
    // Bare, or taken up, it is never tipped on a rim.
    expect(penPose(0, 0, 1).tilt).toBe(0)
    expect(penPose(1, 1, 1, 0, true).tilt).toBeCloseTo(penPose(1, 1, 1).tilt, 9)
  })

  it('takes one room, whether the cap lies beside it or is posted, in its tray or bare', () => {
    const bare = penRoom(false), trayed = penRoom(true)
    for (const room of [bare, trayed]) for (const side of [room.extent.x, room.extent.y, room.extent.z]) expect(side).toBeGreaterThan(0)
    expect(trayed.extent.z).toBeGreaterThan(bare.extent.z)
    const within = (room: ReturnType<typeof penRoom>, point: { x: number; y: number }): boolean =>
      Math.abs(point.x - room.centre.x) <= room.extent.x / 2 && Math.abs(point.y - room.centre.y) <= room.extent.y / 2
    for (const [room, trayedNow] of [[bare, false], [trayed, true]] as const) {
      for (const posted of [0, 1]) {
        const pose = penPose(0, 0, posted, 0, trayedNow)
        for (const x of [0, PEN.length]) expect(within(room, onDesk(pose, { x, y: 0, z: 0 }))).toBe(true)
        const cap = capPose(pose, posted)
        for (const x of [0, CAP.length]) expect(within(room, place(cap, { x, y: 0, z: 0 }))).toBe(true)
      }
    }
  })

  it('lies with its nib to the lower left, and its cap beside it does not touch it', () => {
    const lying = penPose(0, 0, 0)
    const tip = onDesk(lying, { x: PEN.length, y: 0, z: 0 }), end = onDesk(lying, { x: 0, y: 0, z: 0 })
    expect(tip.x).toBeLessThan(end.x)
    expect(tip.y).toBeLessThan(end.y)
    // Its middle is the desk's middle.
    const middle = onDesk(lying, { x: PEN.middle, y: 0, z: 0 })
    expect(Math.hypot(middle.x, middle.y)).toBeLessThan(1e-9)
    expect(lying.z).toBeCloseTo(PEN.radius)
    // Beside: parallel, lying on the desk, clear of the barrel.
    const beside = capBeside()
    expect(beside.turn).toBe(lying.turn)
    expect(beside.z).toBeCloseTo(CAP.radius)
    expect(CAP.side - CAP.radius - PEN.radius).toBeGreaterThan(0.3)
  })

  it('posts its cap over the end of the barrel, and carries it there as it moves', () => {
    for (const pen of [penPose(0, 0, 1), penPose(1, 0, 1), penPose(1, 1, 1)]) {
      const crown = capPosted(pen)
      const expected = onDesk(pen, { x: CAP.posted, y: 0, z: 0 })
      expect(crown.x).toBeCloseTo(expected.x)
      expect(crown.y).toBeCloseTo(expected.y)
      expect(crown.z).toBeCloseTo(expected.z)
      // The cap's mouth is over the barrel, its crown past the end.
      const mouth = place(crown, { x: CAP.length, y: 0, z: 0 })
      const onBarrel = onDesk(pen, { x: CAP.posted + CAP.length, y: 0, z: 0 })
      expect(mouth.x).toBeCloseTo(onBarrel.x)
      expect(mouth.y).toBeCloseTo(onBarrel.y)
    }
    expect(CAP.posted).toBeLessThan(0)
    expect(CAP.posted + CAP.length).toBeGreaterThan(1.7)
    // On its way it rises over the pen, and arrives where it was sent.
    const halfway = capPose(penPose(0, 0, 0.5), 0.5)
    expect(halfway.z).toBeGreaterThan(Math.max(capBeside().z, capPosted(penPose(0, 0, 0.5)).z))
    const there = capPose(penPose(0, 0, 1), 1), posted = capPosted(penPose(0, 0, 1))
    expect(there.x).toBeCloseTo(posted.x)
    expect(there.z).toBeCloseTo(posted.z)
  })

  it('held to write, keeps its nib low over the page while its end rises toward the viewer', () => {
    const lying = penPose(0, 0, 0), writing = penPose(1, 1, 0)
    const tipLying = onDesk(lying, { x: PEN.length, y: 0, z: 0 }), tipWriting = onDesk(writing, { x: PEN.length, y: 0, z: 0 })
    const endLying = onDesk(lying, { x: 0, y: 0, z: 0 }), endWriting = onDesk(writing, { x: 0, y: 0, z: 0 })
    expect(writing.tilt).toBeGreaterThan(0)
    expect(endWriting.z - endLying.z).toBeGreaterThan(4)
    expect(tipWriting.z - tipLying.z).toBeLessThan(1)
    expect(Math.hypot(tipWriting.x - tipLying.x, tipWriting.y - tipLying.y)).toBeLessThan(0.6)
    // Steeper, as a right hand holds it.
    expect(Math.abs(Math.atan2(endWriting.y - tipWriting.y, endWriting.x - tipWriting.x)))
      .toBeGreaterThan(Math.abs(Math.atan2(endLying.y - tipLying.y, endLying.x - tipLying.x)))
    // In the hand, it is raised, turned a little toward the writing hand and its
    // end tipped up, about its middle, which stays where it lay.
    const lifted = penPose(1, 0, 0)
    expect(lifted.z).toBeGreaterThan(lying.z + 2)
    expect(lifted.tilt).toBeGreaterThan(0.05)
    expect(lifted.turn - REST_TURN).toBeGreaterThan(0.05)
    expect(lifted.turn).toBeLessThan(writing.turn)
    const middle = onDesk(lifted, { x: PEN.middle, y: 0, z: 0 })
    expect(Math.hypot(middle.x, middle.y)).toBeLessThan(1e-9)
    expect(onDesk(lifted, { x: 0, y: 0, z: 0 }).z).toBeGreaterThan(onDesk(lifted, { x: PEN.length, y: 0, z: 0 }).z)
  })

  it('in the hand, its shadow lets go of it and falls away from the key, lighter than lying', () => {
    const lying = heldShadowAt(0, 0, true), held = heldShadowAt(1, 0, true)
    const away = shadowFall(KEY_FROM, 1)
    const moved = { x: held.x - lying.x, y: held.y - lying.y }
    // It moves the way the key throws shadows, by more than the pen is wide.
    expect(moved.x * away.x + moved.y * away.y).toBeGreaterThan(0)
    expect(Math.hypot(moved.x, moved.y)).toBeGreaterThan(2 * PEN.radius)
    expect(held.turn).toBeCloseTo(penPose(1, 0, 0).turn, 9)
    expect(HELD_SHADOW.shade).toBeLessThan(1)
    expect(HELD_SHADOW.spread).toBeGreaterThan(1)
    expect(LIFT_HEIGHT).toBeGreaterThan(2)
  })

  it('held to write, throws a long thin stroke of shadow from under its nib, away from the key', () => {
    for (const posted of [0, 1]) {
      const streak = writeStreak(posted)
      const held = penPose(1, 1, posted)
      const tip = onDesk(held, { x: PEN.length, y: 0, z: 0 })
      const half = { x: (Math.cos(streak.turn) * streak.length) / 2, y: (Math.sin(streak.turn) * streak.length) / 2 }
      const nibEnd = { x: streak.centre.x + half.x, y: streak.centre.y + half.y }
      const farEnd = { x: streak.centre.x - half.x, y: streak.centre.y - half.y }
      // It starts near where the nib nearly touches the floor...
      expect(Math.hypot(nibEnd.x - tip.x, nibEnd.y - tip.y)).toBeLessThan(3)
      // ...and runs on away from the key (the key is upper left; shadows fall right and down).
      const away = shadowFall(KEY_FROM, 1)
      const runs = { x: farEnd.x - nibEnd.x, y: farEnd.y - nibEnd.y }
      const end = onDesk(held, { x: CAP.posted * posted, y: 0, z: 0 })
      const thrown = end.z * STREAK_REACH
      expect(Math.hypot(farEnd.x - end.x - away.x * thrown, farEnd.y - end.y - away.y * thrown)).toBeLessThan(1e-9)
      expect(STREAK_REACH).toBeGreaterThan(0)
      expect(STREAK_REACH).toBeLessThanOrEqual(0.55)
      expect(Math.hypot(runs.x, runs.y)).toBeGreaterThan(PEN.length * 0.8)
    }
    // Posted, the stroke is longer by the cap's length past the end.
    expect(writeStreak(1).length).toBeGreaterThan(writeStreak(0).length)
    expect(writeStreak(1).turn).toBeCloseTo(writeStreak(0).turn, 6)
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
  /** As the library's: it leaves its parent, and takes its children with it when asked. */
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    this.removeFromParent()
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
/** Everything a lent library made, so a test can ask whether it was let go. */
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) { madeThings.push(this) }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    for (const group of ['sheen', 'clearcoat', 'specular']) {
      if (options[group] !== undefined) (this as unknown as Record<string, unknown>)[group] = options[group]
    }
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    madeThings.push(this)
  }
  destroy(): void { this.destroyed++ }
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
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** A device that draws into float textures: every material takes its full road. */
const fullRoad = { ...lent, renderer: { name: 'webgpu' } } as unknown as DecorContext

/** The scene handle as far as the pen asks: where it stands, how deep, the
 *  tier, calm, the look, keeping its props, and being told of a change. */
function standInScene(over: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'tool', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const keep = vi.fn((_props: Readonly<Record<string, DecorValue>>) => undefined)
  const scene = {
    version: 2,
    word: 'pen',
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    t: (key: string) => key,
    ask: () => undefined,
    hold: () => undefined,
    enter: () => false,
    back: () => undefined,
    draft: { read: () => [], add: () => undefined, remove: () => undefined, set: () => undefined, watch: () => () => undefined },
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    keep,
    listeners,
    change(next: Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>>) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

const makeWith = (scene?: DecorScene, props?: Partial<PenProps>, context: DecorContext = lent): PenInstance =>
  makePen(scene ? { ...context, scene } : context, { ...decorDefaults(PEN_SCHEMA), ...props })

/** Every mesh under a node, depth first. */
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
/** The first of its meshes labelled as this part. */
const partOf = (made: PenInstance, part: string): Mesh3D =>
  meshesOf(made.node).find(mesh => mesh.label === `${PEN_PART_LABEL}${part}`)!
/** The node the pen hangs from (its pivot, placed and turned): the nib's grandparent's parent. */
const penNode = (made: PenInstance): Node3D => partOf(made, 'nib').parent!.parent!.parent!
/** A press on a part of the pen (the stand-in's meshes, as the library's). */
const press = (made: PenInstance, part: unknown): DecorAsk | void => made.tap!(part as P.Container3D)
/** What the pen draws, the node it was made into. */
const deskOf = (made: PenInstance): Node3D => (made.node as unknown as Node3D).children[0]!

describe('the pen, made', () => {
  beforeEach(() => {
    madeThings = []
    // jsdom has canvases and no WebGL: the device is asked, and has nothing optional.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(penDecor, penFixtures, { context: lent })).toEqual([])
    expect(conformDecor(penDecor, penFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(penDecor, penFixtures, { context: { ...fullRoad, scene: standInScene({ tier: 'high', anchor: 'shelf' }).scene } })).toEqual([])
  }, 120_000)

  it('in the room, a press anywhere asks to write and holds it to write; a second press sets it down; nothing is kept', () => {
    const { scene, keep } = standInScene()
    const pen = makeWith(scene)
    expect(pen.posture).toBe('rest')
    expect(press(pen, partOf(pen, 'barrel'))).toBe('write')
    expect(pen.posture).toBe('writing')
    expect(press(pen, partOf(pen, 'barrel'))).toBeUndefined()
    expect(pen.posture).toBe('rest')
    // In the room its ink, its nib and its cap are the pen: a press there writes too.
    for (const part of ['ink', 'nib', 'cap']) {
      expect(press(pen, partOf(pen, part)), part).toBe('write')
      expect(press(pen, partOf(pen, part)), part).toBeUndefined()
    }
    expect(keep).not.toHaveBeenCalled()
    expect(pen.parts).toEqual([])
    pen.dispose()
  }, 60_000)

  it('one press deeper, changes the ink, the nib and the cap a press lands on, and keeps exactly that on its tile', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const pen = makeWith(scene)
    const window = partOf(pen, 'ink'), firstGlass = window.material
    expect(press(pen, window)).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ ink: 'blue-black' })
    // A new ink is a new window, and the old one is let go; the shapes stay.
    expect(partOf(pen, 'ink')).toBe(window)
    expect(window.material).not.toBe(firstGlass)
    expect(firstGlass.destroyed).toBe(1)

    // A new nib is the pen made again, and what was made before is let go.
    const before = deskOf(pen)
    expect(press(pen, partOf(pen, 'nib'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ nib: 'broad' })
    expect(deskOf(pen)).not.toBe(before)
    expect(before.destroyed).toBeGreaterThan(0)
    expect((pen.node as unknown as Node3D).children).toEqual([deskOf(pen)])

    expect(press(pen, partOf(pen, 'cap'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ cap: 'posted' })
    expect(press(pen, partOf(pen, 'cap'))).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ cap: 'beside' })
    expect(keep).toHaveBeenCalledTimes(4)
    for (const call of keep.mock.calls) expect(Object.keys(call[0])).toHaveLength(1)

    // Its barrel there still writes, and keeps nothing.
    expect(press(pen, partOf(pen, 'barrel'))).toBe('write')
    expect(keep).toHaveBeenCalledTimes(4)
    pen.dispose()
  }, 60_000)

  it('one press deeper, lists its ink window, its nib and its cap, with the words that say what a press there does', () => {
    const { scene, keep, change } = standInScene({ level: 1 })
    const pen = makeWith(scene)
    expect(pen.parts.map(one => [one.field, one.key, one.part.label])).toEqual([
      ['ink', penChangeKey('ink'), `${PEN_PART_LABEL}ink`],
      ['nib', penChangeKey('nib'), `${PEN_PART_LABEL}nib`],
      ['cap', penChangeKey('cap'), `${PEN_PART_LABEL}cap`],
    ])
    for (const key of pen.parts.map(one => one.key)) expect(Object.keys(WORDS['en']!)).toContain(key)
    // A press on each listed part changes what it lists. A new nib makes the
    // pen again, so the list is read afresh after a change, never held.
    for (const field of ['ink', 'nib', 'cap'] as const) {
      expect(press(pen, pen.parts.find(one => one.field === field)!.part), field).toBeUndefined()
    }
    expect(keep.mock.calls.map(call => Object.keys(call[0])[0])).toEqual(['ink', 'nib', 'cap'])
    // Read afresh, every part listed is one the pen draws now.
    const drawn = meshesOf(pen.node)
    for (const one of pen.parts) {
      expect(drawn.includes(one.part as unknown as Mesh3D), one.field).toBe(true)
      expect(one.part.label).toBe(`${PEN_PART_LABEL}${one.field}`)
    }
    // Back in the room, it lists nothing.
    change({ level: 0 })
    expect(pen.parts).toEqual([])
    pen.dispose()
    expect(pen.parts).toEqual([])
  }, 60_000)

  it('ignores a value its field refuses, and changes only the fields given', () => {
    const { scene, keep } = standInScene()
    const pen = makeWith(scene)
    const desk = deskOf(pen), glass = partOf(pen, 'ink').material
    pen.set({ ink: 'purple' } as unknown as Partial<PenProps>)
    pen.set({ nib: 'quill', cap: 'under' } as unknown as Partial<PenProps>)
    pen.set(null as unknown as Partial<PenProps>)
    expect(deskOf(pen)).toBe(desk)
    expect(partOf(pen, 'ink').material).toBe(glass)
    // A good ink beside a refused nib: the ink changes, the nib does not.
    pen.set({ ink: 'forest', nib: 'quill' } as unknown as Partial<PenProps>)
    expect(deskOf(pen)).toBe(desk)
    expect(partOf(pen, 'ink').material).not.toBe(glass)
    expect(keep).not.toHaveBeenCalled()
    pen.dispose()
  }, 60_000)

  it('is taken in the hand and let go, and held to write it stays writing until it is let go', () => {
    const { scene } = standInScene()
    const pen = makeWith(scene)
    pen.carried(true)
    expect(pen.posture).toBe('lifted')
    pen.carried(false)
    expect(pen.posture).toBe('rest')
    press(pen, partOf(pen, 'barrel'))
    pen.carried(true)
    expect(pen.posture).toBe('writing')
    // Let go (the writing box closed, or it was set down), it lies down from any posture.
    pen.carried(false)
    expect(pen.posture).toBe('rest')
    pen.dispose()
  }, 60_000)

  it('moves over the depth time, and with less motion asked for every move arrives at once and nothing hops', () => {
    const settled = (pen: PenInstance): number => penNode(pen).position.z
    const lying = penPose(0, 0, 0, 0, true).z, writing = penPose(1, 1, 0, 0, true).z

    const moving = makeWith(standInScene().scene)
    press(moving, partOf(moving, 'barrel'))
    expect(settled(moving)).toBeCloseTo(lying, 9)
    // On its way it is taken up off the desk and brought down to the page.
    moving.update(0.016, MOTION.depth / 2000)
    expect(settled(moving)).toBeGreaterThan(lying)
    expect(settled(moving)).not.toBeCloseTo(writing, 3)
    moving.update(0.016, 2)
    expect(settled(moving)).toBeCloseTo(writing, 9)
    moving.dispose()

    const calm = makeWith(standInScene({ calm: true }).scene)
    press(calm, partOf(calm, 'barrel'))
    expect(settled(calm)).toBeCloseTo(writing, 9)
    calm.dispose()

    // A change one press deeper hops, and settles; with less motion it does not hop.
    const hopping = makeWith(standInScene({ level: 1 }).scene)
    hopping.update(0, 1)
    press(hopping, partOf(hopping, 'ink'))
    hopping.update(0.016, 1 + MOTION.settle / 2000)
    expect(settled(hopping)).toBeGreaterThan(lying + 0.1)
    hopping.update(0.016, 3)
    expect(settled(hopping)).toBeCloseTo(lying, 9)
    hopping.dispose()

    const still = makeWith(standInScene({ level: 1, calm: true }).scene)
    still.update(0, 1)
    press(still, partOf(still, 'ink'))
    still.update(0.016, 1 + MOTION.settle / 2000)
    expect(settled(still)).toBeCloseTo(lying, 9)
    still.dispose()
  }, 60_000)

  it('is made again when its place, its tier or its look changes: bare on the shelf, in its tray at its place', () => {
    const { scene, change, listeners } = standInScene()
    const pen = makeWith(scene)
    const trayed = meshesOf(pen.node).length, desk = deskOf(pen)
    expect(pen.extent).toEqual(penRoom(true).extent)
    change({ anchor: 'shelf' })
    expect(deskOf(pen)).not.toBe(desk)
    expect(desk.destroyed).toBeGreaterThan(0)
    expect(meshesOf(pen.node).length).toBeLessThan(trayed)
    expect(pen.extent).toEqual(penRoom(false).extent)
    // The same place again makes nothing new.
    const bare = deskOf(pen)
    change({ anchor: 'shelf' })
    expect(deskOf(pen)).toBe(bare)
    change({ look: EVENING_LOOK })
    expect(deskOf(pen)).not.toBe(bare)
    // Let go, it stops listening.
    pen.dispose()
    expect(listeners.size).toBe(0)
  }, 60_000)

  it('paints its lacquer in the room\'s house red, by the full road where the device can and the plain one where not', () => {
    const lacquerOf = (pen: PenInstance): Made => partOf(pen, 'barrel').material as unknown as Made
    const full = makeWith(standInScene({ tier: 'high', anchor: 'shelf' }).scene, {}, fullRoad)
    const body = lacquerOf(full)
    expect(body).toBeInstanceOf(Material3D)
    expect(body.options['baseColor']).toBe(toNumber(LOOK.nameRed))
    expect(body.options['roughness']).toBe(LACQUER.roughness)
    expect(body.options['clearcoat']).toEqual({ factor: LACQUER.coat, roughness: LACQUER.coatRoughness })
    expect(body.options['specular']).toEqual({ factor: LACQUER.specular })
    // The window: glass and gilt by a metal map, under the same coat.
    const glass = partOf(full, 'ink').material
    expect(glass).toBeInstanceOf(Material3D)
    expect(glass.options['metallicRoughnessTexture']).toBeInstanceOf(Texture)
    full.dispose()

    const plain = makeWith(standInScene({ tier: 'high', anchor: 'shelf', look: EVENING_LOOK }).scene)
    expect(lacquerOf(plain)).toBeInstanceOf(PhongMaterial)
    expect(lacquerOf(plain).options['baseColor']).toBe(toNumber(EVENING_LOOK.nameRed))
    expect(partOf(plain, 'ink').material).toBeInstanceOf(PhongMaterial)
    plain.dispose()
  }, 60_000)

  it('lets go of everything it made, once, however often it is told to', () => {
    const pen = makeWith(standInScene({ level: 1 }).scene)
    press(pen, partOf(pen, 'nib'))
    press(pen, partOf(pen, 'ink'))
    const node = pen.node as unknown as Node3D
    pen.dispose()
    pen.dispose()
    expect(node.destroyed).toBe(1)
    const kept = madeThings.filter(thing => thing.destroyed === 0)
    expect(kept).toEqual([])
    // Gone, it does nothing.
    expect(press(pen, partOf(pen, 'barrel'))).toBeUndefined()
    pen.update(0.016, 5)
    pen.carried(true)
    expect(pen.posture).toBe('rest')
  }, 60_000)
})

// ── its words ─────────────────────────────────────────────────────────

describe('the pen\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the pen uses, every value of every prop, and nothing more, all under journal.pen', () => {
    const used = [
      PEN_KEYS.label, PEN_KEYS.hint,
      ...PEN_INKS.map(ink => penChoiceKey('ink', ink)),
      ...PEN_NIBS.map(nib => penChoiceKey('nib', nib)),
      ...PEN_CAPS.map(cap => penChoiceKey('cap', cap)),
      ...(['ink', 'nib', 'cap'] as const).map(field => penChangeKey(field)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.pen.')).toBe(true)
    // Each locale says them in its own words, not in English.
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [PEN_KEYS.hint, penChangeKey('ink'), penChangeKey('nib'), penChangeKey('cap')]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('reads how it is set, in the participant\'s language where the scene has the words', () => {
    expect(penDescribed({ ink: 'blue-black', nib: 'fine', cap: 'posted' })).toBe('blue-black ink, fine nib, cap posted on the end')
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(penDescribed({ ink: 'sepia', nib: 'medium', cap: 'beside' }, japanese))
      .toBe([WORDS['ja']!['journal.pen.ink.sepia'], WORDS['ja']!['journal.pen.nib.medium'], WORDS['ja']!['journal.pen.cap.beside']].join(', '))
    // Never a bare key.
    expect(penWord(PEN_KEYS.label, key => key)).toBe('a fountain pen')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the pen\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the pen only when the registry is asked to', async () => {
    await import('./pen.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['pen'])
    expect(registry.has('pen')).toBe(true)
    expect(registry.roleOf('pen')).toBe('tool')
    expect(registry.named('pen')).toBeUndefined()

    const [brought] = await registry.load(['pen'])
    expect(brought?.name).toBe('pen')
    expect(brought?.label).toBe(penDecor.label)
    expect(decorRole(brought!)).toBe('tool')
    expect(registry.named('pen')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./pen.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.PenDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the pen\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['pen.drone.ts', 'pen-decor.ts', 'pen.fixtures.ts', 'pen.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the pen\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'pen.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./pen-decor.js\')')

    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact, and no renderer at load', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
    // The library is lent; the pen's code takes only its types.
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const loads = loadedAtLoad(readFileSync(path, 'utf8'))
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
    }
  })

  it('holds no colour of its own: every colour is the look\'s', () => {
    // The look spec's own test for a colour literal (look/journal-look.spec.ts).
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere()
      .filter(path => !path.endsWith('.spec.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })
})
